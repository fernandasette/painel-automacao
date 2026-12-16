// =====================================================================
// ig-scheduler: O CARTEIRO. Roda a cada 1 minuto pelo pg_cron.
//  1) esvazia a fila (DMs seguradas pelo freio), com respiro entre envios
//  2) manda os passos com atraso que já venceram
//  3) gruda as automações ARMADAS no post novo (ou desarma as vencidas)
// Protegido pelo header x-sched-key = SCHED_SECRET.
// Publicar com: supabase functions deploy ig-scheduler --no-verify-jwt
// =====================================================================
import { conta, CORS, db, exigeSched, graph, json, motivoPt } from "../_shared/ig.ts";
import {
  acharPasso, Automacao, enviarPasso, entregarAutomacao, pegarFicha, planoB, postServeNaArmada, registrar, salvarLead,
} from "../_shared/motor.ts";

const MAX_POR_RODADA = 3;              // o cron roda a cada minuto; poucos por vez
const SETE_DIAS = 7 * 864e5;           // comentário mais velho que isso: fora da janela do Instagram
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const respiro = () => espera(10_000 + Math.random() * 10_000); // 10 a 20 s: nada de rajada

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!exigeSched(req)) return json({ erro: "não autorizado" }, 401);

  const resumo = { fila: await esvaziarFila(), atrasados: await passosAtrasados(), armadas: await grudarArmadas() };
  return json(resumo);
});

// ---------------------------------------------------------------------
async function esvaziarFila() {
  const { data: itens } = await db.from("ig_send_queue").select("*").eq("status", "pendente")
    .order("created_at", { ascending: true }).limit(MAX_POR_RODADA);
  let enviados = 0;
  for (const [i, item] of (itens ?? []).entries()) {
    // velho demais: o Instagram não aceita mais resposta privada
    if (Date.now() - new Date(item.created_at).getTime() > SETE_DIAS) {
      await db.from("ig_send_queue").update({ status: "expirado", last_error: "comentário com mais de 7 dias" }).eq("id", item.id);
      continue;
    }
    if (!(await pegarFicha())) break; // sem ficha: tenta no próximo minuto
    if (i > 0) await respiro();

    const { data: auto } = await db.from("ig_automations").select("*").eq("id", item.automation_id).maybeSingle();
    if (!auto) {
      await db.from("ig_send_queue").update({ status: "erro", last_error: "automação apagada" }).eq("id", item.id);
      continue;
    }
    const res = await entregarAutomacao(auto as Automacao, {
      userId: item.ig_user_id, username: item.username, commentId: item.comment_id, mediaId: item.media_id, origem: "comment",
    }, { daFila: true });

    if (res.status === "ok") {
      enviados++;
      await db.from("ig_send_queue").update({ status: "enviado", sent_at: new Date().toISOString() }).eq("id", item.id);
    } else if (res.naoRecebe) {
      // a conta da pessoa não recebe DM: tentar de novo não adianta. Pede um "oi" no comentário.
      await db.from("ig_send_queue").update({ status: "erro", last_error: res.motivo ?? "a pessoa não recebe DM" }).eq("id", item.id);
      await planoB(auto as Automacao, { userId: item.ig_user_id, username: item.username, commentId: item.comment_id, mediaId: item.media_id });
    } else {
      const tentativas = (item.tentativas ?? 0) + 1;
      await db.from("ig_send_queue").update({
        tentativas, last_error: res.motivo ?? "erro", status: tentativas >= 5 ? "erro" : "pendente",
      }).eq("id", item.id);
    }
  }
  return { processados: itens?.length ?? 0, enviados };
}

// ---------------------------------------------------------------------
async function passosAtrasados() {
  const { data: itens } = await db.from("ig_scheduled").select("*").eq("sent", false)
    .lte("send_at", new Date().toISOString()).order("send_at").limit(20);
  let enviados = 0;
  for (const it of itens ?? []) {
    // marca antes de mandar (se a função cair no meio, não manda 2x)
    await db.from("ig_scheduled").update({ sent: true }).eq("id", it.id);
    const { data: auto } = await db.from("ig_automations").select("*").eq("id", it.automation_id).maybeSingle();
    const passo = auto && acharPasso(auto as Automacao, it.step_id);
    if (!auto || !passo) continue;
    const r = await enviarPasso({ id: it.ig_user_id }, auto as Automacao, passo, { userId: it.ig_user_id });
    await registrar({
      ig_user_id: it.ig_user_id, automation_id: auto.id, canal: "dm", tipo: r.temLink ? "link" : "flow",
      status: r.ok ? "ok" : "erro", motivo: r.ok ? undefined : motivoPt(r.error), passo: String(passo.id),
    });
    if (r.ok) {
      enviados++;
      const lead: Record<string, unknown> = { flow_step: String(passo.id) };
      if (r.temLink) lead.link_sent = true;
      await salvarLead(it.ig_user_id, lead);
    }
  }
  return { enviados };
}

// ---------------------------------------------------------------------
async function grudarArmadas() {
  const { data } = await db.from("ig_automations").select("*").eq("active", true).eq("pending_next", true);
  const armadas = ((data ?? []) as Automacao[]).filter((a) => !(a.media_ids?.length));
  if (!armadas.length) return { armadas: 0 }; // sem armada: NÃO gasta chamada da API

  const agora = Date.now();
  const vencidas = armadas.filter((a) => a.pending_until && new Date(a.pending_until).getTime() < agora);
  for (const a of vencidas) {
    await db.from("ig_automations").update({ pending_next: false, pending_expired_at: new Date().toISOString() }).eq("id", a.id);
  }
  const vivas = armadas.filter((a) => !vencidas.includes(a));
  if (!vivas.length) return { armadas: 0, vencidas: vencidas.length };

  const r = await graph(`/${conta()}/media`, { params: { fields: "id,caption,timestamp", limit: "10" } });
  if (!r.ok) return { erro: r.error?.message };
  // do mais antigo pro mais novo: gruda no PRIMEIRO post novo depois de armar
  const posts = [...(r.data?.data ?? [])].sort((x: any, y: any) => +new Date(x.timestamp) - +new Date(y.timestamp));
  let grudadas = 0;
  for (const a of vivas) {
    const post = posts.find((p: any) => postServeNaArmada(a, p));
    if (post) {
      await db.from("ig_automations").update({ media_ids: [post.id], pending_next: false, updated_at: new Date().toISOString() })
        .eq("id", a.id).eq("pending_next", true);
      grudadas++;
    }
  }
  return { armadas: vivas.length, grudadas, vencidas: vencidas.length };
}
