// =====================================================================
// _shared/motor.ts
// O motor da conversa: monta e envia os passos do fluxo, passa pelo freio,
// registra tudo no histórico e atualiza o lead.
// Usado pelo webhook, pelo scheduler e pelo "Mandar teste".
// =====================================================================
import {
  aplicaNome, Botao, contemPalavra, db, enviarComFallback, enviarMensagem, Envio, env,
  erroDeLimite, graph, GraphErro, motivoPt, Msg, normalizaUrl, perfil, pessoaNaoRecebe, Recipient, semAcento, sorteia,
} from "./ig.ts";

// ---------- O formato do flow (seção 7 do prompt) ----------
export type BotaoFlow = {
  title: string;
  next?: number | string | null;   // vai pra outro passo
  url?: string;                    // abre um link
  check_follow?: { yes: number | string; no: number | string; ja_segue?: number | string | null };
};
export type Passo = {
  id: number | string;
  message: string;
  buttons?: BotaoFlow[];
  assets?: string[];
  collect?: { field: string; next?: number | string | null };
  delay?: { seconds: number; next: number | string };
  message_variants?: string[];
  auto?: boolean;
  /** Carrossel de produtos (generic template). Só vai DENTRO da janela (depois de um toque). */
  carrossel?: { secoes: Secao[] };
  /** Lista em várias mensagens seguidas: cada grupo vira mensagem(ns) com até 3 botões de link. */
  lista_botoes?: { secoes: Secao[] };
  /** Texto da mensagem que leva os botões do passo, mandada DEPOIS do carrossel / da lista. */
  rodape?: string;
};

const MAX_MSGS_LISTA = 5;
/** Nome do produto -> texto de botão (até 20; se passar, corta e põe "…"). */
export const tituloBotao = (nome: string) => {
  const a = Array.from((nome ?? "").replace(/\s+/g, " ").trim());
  return a.length <= 20 ? a.join("") : a.slice(0, 19).join("").trimEnd() + "…";
};

/**
 * Grupos -> mensagens de até 3 botões. No máximo 5 mensagens NO TOTAL
 * (contando a mensagem de abertura e a final, se tiver). O que não couber volta em "fora".
 */
export function montarListaBotoes(secoes: Secao[], extras = 0) {
  const limite = Math.max(0, MAX_MSGS_LISTA - extras);
  const mensagens: { titulo: string; botoes: { title: string; url: string }[] }[] = [];
  const fora: Produto[] = [];
  for (const s of secoes ?? []) {
    const ps = (s.produtos ?? []).filter((p) => p?.link?.trim() && p?.nome?.trim());
    for (let i = 0; i < ps.length; i += 3) {
      const pedaco = ps.slice(i, i + 3);
      if (mensagens.length >= limite) { fora.push(...pedaco); continue; }
      mensagens.push({
        titulo: (s.titulo ?? "").trim() || "👇",
        botoes: pedaco.map((p) => ({ title: tituloBotao(p.nome), url: normalizaUrl(p.link) })),
      });
    }
  }
  return { mensagens, fora };
}
export type Produto = { nome: string; detalhe?: string; foto?: string; link: string };
export type Secao = { titulo?: string; produtos: Produto[] };

const MAX_CARTOES = 10;
const corta = (t: string | undefined, n: number) => Array.from((t ?? "").replace(/\s+/g, " ").trim()).slice(0, n).join("");
const lojaDoLink = (u: string) =>
  /shopee|collshp/i.test(u) ? "Shopee" : /meli\.la|mercadoli[bv]re/i.test(u) ? "Mercado Livre" : /amazon|amzn/i.test(u) ? "Amazon" : "";

/** Seções -> carrosséis de até 10 cartões (seção grande vira "parte 2"). Produto sem link fica de fora. */
export function montarCarrosseis(secoes: Secao[]): { titulo: string; cartoes: Produto[] }[] {
  const out: { titulo: string; cartoes: Produto[] }[] = [];
  for (const s of secoes ?? []) {
    const ps = (s.produtos ?? []).filter((p) => p?.link?.trim() && p?.nome?.trim());
    for (let i = 0; i < ps.length; i += MAX_CARTOES) {
      const parte = Math.floor(i / MAX_CARTOES) + 1;
      out.push({ titulo: (s.titulo ?? "").trim() + (parte > 1 ? ` (parte ${parte})` : ""), cartoes: ps.slice(i, i + MAX_CARTOES) });
    }
  }
  return out;
}

/** Um carrossel no formato do Instagram (generic template). */
export function cartoesDoInstagram(cartoes: Produto[]) {
  return {
    attachment: {
      type: "template",
      payload: {
        template_type: "generic",
        elements: cartoes.map((p) => {
          const url = normalizaUrl(p.link);
          const el: Record<string, unknown> = {
            title: corta(p.nome, 80),
            subtitle: corta(p.detalhe || lojaDoLink(url), 80) || " ",
            buttons: [{ type: "web_url", url, title: "Comprar 🛒" }],
          };
          if (/^https:\/\//i.test(p.foto ?? "")) el.image_url = p.foto!.trim();
          return el;
        }),
      },
    },
  };
}

const pausa = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
export type Automacao = {
  id: string; nome: string; keyword: string; match_any: boolean; active: boolean;
  media_ids: string[]; public_reply: string; public_reply_variants: string[];
  flow: { steps?: Passo[]; repeat_message?: string; repeat_button?: { title: string; url: string }; fallback_reply?: string | null; [k: string]: unknown };
  trigger_type: "comment" | "story_reply" | "dm"; bio_mode: boolean;
  pending_next: boolean; pending_caption: string | null; pending_since: string | null; pending_until: string | null;
};

export const passos = (a: Automacao): Passo[] => (Array.isArray(a?.flow?.steps) ? a.flow.steps! : []);
/** A Mensagem 1 é SEMPRE o primeiro item do array (não procura id 0). */
export const primeiroPasso = (a: Automacao) => passos(a)[0] ?? null;
export const acharPasso = (a: Automacao, id: unknown) => passos(a).find((s) => String(s.id) === String(id)) ?? null;
const temValor = (v: unknown) => v !== undefined && v !== null && v !== "";

/** Transforma um passo do fluxo numa mensagem com botões (sem enviar). */
export function montarMensagem(autoId: string, passo: Passo, nome?: string | null): Msg {
  const textos = [passo.message, ...(passo.message_variants ?? [])].filter((t) => t && t.trim());
  const text = aplicaNome(sorteia(textos) ?? "", nome);
  const buttons: Botao[] = [];
  for (const b of passo.buttons ?? []) {
    const title = b.title || "Acessar";
    if (b.url && b.url.trim()) buttons.push({ type: "web_url", title, url: normalizaUrl(b.url) });
    else if (b.check_follow) buttons.push({ type: "postback", title, payload: `FOLLOW:${autoId}:${b.check_follow.yes}:${b.check_follow.no}` });
    else if (temValor(b.next)) buttons.push({ type: "postback", title, payload: `STEP:${autoId}:${b.next}` });
    // botão sem destino = "encerra": é DESCARTADO (não manda pílula morta)
  }
  return { text, buttons };
}

const precisaNome = (p: Passo) => [p.message, ...(p.message_variants ?? [])].some((t) => /\{nome\}/i.test(t ?? ""));

/** Manda um arquivo da biblioteca (só funciona DENTRO da janela de 24h). */
export async function enviarArquivo(userId: string, assetId: string): Promise<Envio | null> {
  const { data: a } = await db.from("ig_assets").select("*").eq("id", assetId).maybeSingle();
  if (!a) return null;
  const payload = a.attachment_id ? { attachment_id: a.attachment_id } : { url: a.public_url, is_reusable: true };
  const r = await enviarMensagem({ id: userId }, { attachment: { type: a.tipo, payload } });
  const novoId = r.data?.attachment_id;
  if (r.ok && novoId && !a.attachment_id) await db.from("ig_assets").update({ attachment_id: novoId }).eq("id", a.id);
  return r;
}

/**
 * Envia UM passo do fluxo. Cuida de: {nome}, botões anexados com fallback,
 * arquivos (só dentro da janela), coleta de dado e passo com atraso.
 */
export async function enviarPasso(
  recipient: Recipient, auto: Pick<Automacao, "id">, passo: Passo, ctx: { userId: string; nome?: string | null },
): Promise<Envio & { temLink: boolean }> {
  let nome = ctx.nome;
  if (nome === undefined && precisaNome(passo)) nome = (await nomeDoLead(ctx.userId)) ?? null;
  const msg = montarMensagem(auto.id, passo, nome);
  const naJanela = !!recipient.id; // resposta a comentário NÃO abre a janela
  const carrosseis = naJanela ? montarCarrosseis(passo.carrossel?.secoes ?? []) : [];

  if (carrosseis.length) {
    // texto curto -> (título) carrossel -> ... -> mensagem final com os botões do passo
    let r: Envio = { ok: true };
    if (msg.text.trim()) r = await enviarMensagem(recipient, { text: msg.text });
    if (!r.ok) return { ...r, temLink: false };
    for (const c of carrosseis) {
      await pausa(700);
      if (carrosseis.length > 1 && c.titulo) await enviarMensagem(recipient, { text: c.titulo });
      const rc = await enviarMensagem(recipient, cartoesDoInstagram(c.cartoes));
      if (!rc.ok) return { ...rc, temLink: false };
    }
    if (msg.buttons?.length) {
      await pausa(700);
      await enviarComFallback(recipient, { text: aplicaNome(passo.rodape?.trim() || "Mais links 👇", nome), buttons: msg.buttons });
    }
    if (passo.delay && temValor(passo.delay.next)) {
      await db.from("ig_scheduled").insert({
        ig_user_id: ctx.userId, automation_id: auto.id, step_id: String(passo.delay.next),
        send_at: new Date(Date.now() + Math.max(5, Number(passo.delay.seconds) || 60) * 1000).toISOString(),
      });
    }
    return { ...r, ok: true, temLink: true };
  }

  if (naJanela && passo.lista_botoes?.secoes?.length) {
    // abertura -> grupo 1 (até 3 botões) -> grupo 2 -> ... -> final com os botões do passo. 1 s entre cada.
    const temAbertura = !!msg.text.trim(), temFinal = !!msg.buttons?.length;
    const { mensagens } = montarListaBotoes(passo.lista_botoes.secoes, (temAbertura ? 1 : 0) + (temFinal ? 1 : 0));
    let r: Envio = { ok: true };
    let primeira = true;
    if (temAbertura) { r = await enviarMensagem(recipient, { text: msg.text }); primeira = false; }
    if (!r.ok) return { ...r, temLink: false };
    for (const m of mensagens) {
      if (!primeira) await pausa(1000);
      primeira = false;
      const rm = await enviarComFallback(recipient, { text: aplicaNome(m.titulo, nome), buttons: m.botoes.map((b) => ({ type: "web_url" as const, ...b })) });
      if (!rm.ok) return { ...rm, temLink: false };
    }
    if (temFinal) {
      await pausa(1000);
      await enviarComFallback(recipient, { text: aplicaNome(passo.rodape?.trim() || "Mais links 👇", nome), buttons: msg.buttons });
    }
    if (passo.delay && temValor(passo.delay.next)) {
      await db.from("ig_scheduled").insert({
        ig_user_id: ctx.userId, automation_id: auto.id, step_id: String(passo.delay.next),
        send_at: new Date(Date.now() + Math.max(5, Number(passo.delay.seconds) || 60) * 1000).toISOString(),
      });
    }
    return { ...r, ok: true, temLink: true };
  }

  const temLink = (msg.buttons ?? []).some((b) => b.type === "web_url");
  const r = await enviarComFallback(recipient, msg);
  if (!r.ok) return { ...r, temLink };

  if (naJanela) {
    for (const assetId of passo.assets ?? []) {
      await new Promise((ok) => setTimeout(ok, 800));
      await enviarArquivo(recipient.id!, assetId);
    }
    if (passo.delay && temValor(passo.delay.next)) {
      await db.from("ig_scheduled").insert({
        ig_user_id: ctx.userId, automation_id: auto.id, step_id: String(passo.delay.next),
        send_at: new Date(Date.now() + Math.max(5, Number(passo.delay.seconds) || 60) * 1000).toISOString(),
      });
    }
  }
  if (passo.collect?.field) {
    await salvarLead(ctx.userId, { expecting: { field: passo.collect.field, next: passo.collect.next ?? null, automation_id: auto.id, tentativas: 0 } });
  }
  return { ...r, temLink };
}

// ---------- Banco: lead, histórico, fila ----------
async function nomeDoLead(userId: string): Promise<string | undefined> {
  const { data } = await db.from("ig_leads").select("nome").eq("ig_user_id", userId).maybeSingle();
  if (data?.nome) return data.nome;
  const p = await perfil(userId);
  if (p.nome) await salvarLead(userId, { nome: p.nome });
  return p.nome;
}

export async function salvarLead(userId: string, campos: Record<string, unknown>) {
  try {
    await db.from("ig_leads").upsert({ ig_user_id: userId, ...campos, updated_at: new Date().toISOString() }, { onConflict: "ig_user_id" });
  } catch (e) { console.error("salvarLead", e); }
}

export async function registrar(d: {
  ig_user_id?: string; username?: string; automation_id?: string | null; canal: string; tipo: string;
  status: string; motivo?: string; passo?: string; media_id?: string; comment_id?: string;
}) {
  try { await db.from("ig_deliveries").insert(d); } catch (e) { console.error("registrar", e); }
}

export async function enfileirar(c: { commentId: string; autoId: string; userId: string; username?: string; mediaId?: string }) {
  await db.from("ig_send_queue").upsert({
    comment_id: c.commentId, automation_id: c.autoId, ig_user_id: c.userId, username: c.username, media_id: c.mediaId, status: "pendente",
  }, { onConflict: "comment_id", ignoreDuplicates: true });
}

// ---------- O FREIO ----------
/** Tenta pegar uma ficha. Sem as funções do 02_freio.sql: falha FECHADO (nada sai). */
export async function pegarFicha(): Promise<boolean> {
  const { data, error } = await db.rpc("take_send_slot", { p_key: "private_reply" });
  if (error) {
    console.error("FREIO INDISPONÍVEL: rode o sql/02_freio.sql. Sem ele NENHUMA DM por comentário sai.", error.message);
    return false;
  }
  return data === true;
}

export async function registrarResultado(ok: boolean, hard: boolean, erro?: GraphErro) {
  try {
    await db.rpc("record_send_result", { p_key: "private_reply", p_ok: ok, p_hard: hard });
    if (hard) {
      const motivo = motivoPt(erro);
      await db.from("ig_send_budget").update({ last_hard_error: motivo }).eq("id", "private_reply");
      await db.from("ig_status").upsert({ id: "bloqueio", valor: { at: new Date().toISOString(), motivo }, updated_at: new Date().toISOString() });
    }
  } catch (e) { console.error("registrarResultado", e); }
}

// ---------- ENTREGA DA AUTOMAÇÃO (a Mensagem 1) ----------
export type Contexto = {
  userId: string; username?: string; commentId?: string; mediaId?: string; keyword?: string;
  origem: "comment" | "dm" | "story_reply";
};

/**
 * Entrega a Mensagem 1.
 *  - Por comentário (resposta privada): passa pelo FREIO. Sem ficha -> fila ("throttled").
 *  - Por direct/story: a janela já está aberta, vai direto.
 * Retorna "ok" | "throttled" | "erro".
 */
export async function entregarAutomacao(
  auto: Automacao, c: Contexto, opts: { daFila?: boolean } = {},
): Promise<{ status: "ok" | "throttled" | "erro"; motivo?: string; naoRecebe?: boolean }> {
  const porComentario = c.origem === "comment" && !!c.commentId;
  const canal = porComentario ? "private_reply" : "dm";
  const base = { ig_user_id: c.userId, username: c.username, automation_id: auto.id, canal, passo: "inicio", media_id: c.mediaId, comment_id: c.commentId };

  let passo = primeiroPasso(auto);
  if (!passo) {
    await registrar({ ...base, tipo: "flow", status: "erro", motivo: "automação sem mensagem (fluxo vazio)" });
    return { status: "erro", motivo: "fluxo vazio" };
  }

  if (porComentario && !opts.daFila && !(await pegarFicha())) {
    await enfileirar({ commentId: c.commentId!, autoId: auto.id, userId: c.userId, username: c.username, mediaId: c.mediaId });
    await registrar({ ...base, tipo: "flow", status: "na_fila", motivo: "o freio segurou o envio, vai sair pela fila" });
    return { status: "throttled" };
  }

  // Nome e "já segue?" só quando precisa (cada consulta gasta limite da API)
  const gate = (passo.buttons ?? []).find((b) => b.check_follow)?.check_follow;
  let nome: string | null | undefined = undefined;
  if (gate || precisaNome(passo)) {
    const p = await perfil(c.userId);
    nome = p.nome ?? null;
    if (p.nome) await salvarLead(c.userId, { nome: p.nome });
    // quem JÁ seguia no momento do comentário pode ir direto pro link
    if (gate && temValor(gate.ja_segue) && p.segue === true) passo = acharPasso(auto, gate.ja_segue) ?? passo;
  }

  const recipient: Recipient = porComentario ? { comment_id: c.commentId } : { id: c.userId };
  const r = await enviarPasso(recipient, auto, passo, { userId: c.userId, nome });
  if (porComentario) await registrarResultado(r.ok, !!r.hard, r.error);

  if (r.ok) {
    await registrar({ ...base, tipo: r.temLink ? "link" : "flow", status: "ok" });
    const lead: Record<string, unknown> = {
      username: c.username, last_source: c.origem, last_keyword: c.keyword, automation_id: auto.id,
      flow_step: String(passo.id), last_dm_at: new Date().toISOString(),
    };
    if (r.temLink) lead.link_sent = true;
    await salvarLead(c.userId, lead);
    return { status: "ok" };
  }

  const motivo = motivoPt(r.error);
  if (porComentario && !opts.daFila && erroDeLimite(r.error)) {
    await enfileirar({ commentId: c.commentId!, autoId: auto.id, userId: c.userId, username: c.username, mediaId: c.mediaId });
    await registrar({ ...base, tipo: "flow", status: "na_fila", motivo });
    return { status: "throttled", motivo };
  }
  await registrar({ ...base, tipo: "flow", status: "erro", motivo });
  return { status: "erro", motivo, naoRecebe: pessoaNaoRecebe(r.error) };
}

// ---------- PLANO B: a DM não chegou ----------
export const TEXTO_PLANO_B =
  'Tentei te mandar no direct, mas não consegui 🥺 Sua conta pode estar privada ou não aceitar mensagens de quem você não segue. Me manda um "oi" no direct que eu te envio na hora 💌';

/**
 * A DM não chegou por causa da conta da pessoa: responde no comentário pedindo um "oi"
 * e deixa a automação guardada. Quando ela mandar qualquer mensagem no direct (até 7 dias),
 * recebe a automação normalmente. No máximo 1 aviso por pessoa por automação a cada 7 dias.
 */
export async function planoB(
  auto: Automacao, c: { userId: string; username?: string; commentId: string; mediaId?: string },
  motivo = "a DM não chegou: respondi no comentário pedindo um oi",
) {
  const bruto = auto.flow?.fallback_reply;
  const texto = bruto === undefined || bruto === null ? TEXTO_PLANO_B : String(bruto).trim();
  if (!texto) return false; // desligado na automação
  const desde = new Date(Date.now() - 7 * 864e5).toISOString();
  const { count } = await db.from("ig_deliveries").select("id", { count: "exact", head: true })
    .eq("ig_user_id", c.userId).eq("automation_id", auto.id).eq("tipo", "plano_b").gte("ts", desde);
  if ((count ?? 0) > 0) return false;

  await responderComentario(c.commentId, auto, texto);
  await registrar({
    ig_user_id: c.userId, username: c.username, automation_id: auto.id, canal: "comentario", tipo: "plano_b",
    status: "ok", motivo, media_id: c.mediaId, comment_id: c.commentId,
  });
  const { data: lead } = await db.from("ig_leads").select("extra").eq("ig_user_id", c.userId).maybeSingle();
  await salvarLead(c.userId, {
    username: c.username,
    extra: { ...(lead?.extra ?? {}), pendente: { automation_id: auto.id, ate: new Date(Date.now() + 7 * 864e5).toISOString() } },
  });
  return true;
}

/** Responde publicamente no comentário, sorteando entre as variações A/B. */
export async function responderComentario(commentId: string, auto: Automacao, textoFixo?: string) {
  const opcoes = textoFixo ? [textoFixo] : [auto.public_reply, ...(auto.public_reply_variants ?? [])].filter((t) => t && t.trim());
  const texto = sorteia(opcoes);
  if (!texto) return;
  const r = await graph(`/${commentId}/replies`, { method: "POST", params: { message: texto } });
  if (!r.ok) console.warn("Resposta pública falhou:", r.error?.message);
}

// ---------- Automações "armadas" (esperando o próximo post) ----------
/** O post serve pra automação armada? (publicado DEPOIS de armar + legenda com a palavra). */
export function postServeNaArmada(a: Automacao, media: { timestamp?: string; caption?: string }): boolean {
  if (!a.pending_since || !media?.timestamp) return false;
  if (new Date(media.timestamp).getTime() < new Date(a.pending_since).getTime()) return false; // post antigo: NUNCA
  if (a.pending_until && new Date(a.pending_until).getTime() < Date.now()) return false;
  if (a.pending_caption && a.pending_caption.trim()) return contemPalavra(media.caption ?? "", a.pending_caption);
  return true;
}

// ---------- Regras anti-repetição ----------
export async function bloqueioAntiRepeticao(userId: string, autoId: string): Promise<string | null> {
  const dias = Number(env("SAME_AUTO_DAYS", "7")) || 7;
  const min = Number(env("DM_COOLDOWN_MIN", "10")) || 10;
  const desde = new Date(Date.now() - dias * 864e5).toISOString();
  const { count } = await db.from("ig_deliveries").select("id", { count: "exact", head: true })
    .eq("ig_user_id", userId).eq("automation_id", autoId).eq("passo", "inicio")
    .in("status", ["ok", "na_fila"]).gte("ts", desde);
  if ((count ?? 0) > 0) return `já recebeu essa automação nos últimos ${dias} dias`;
  const { data: lead } = await db.from("ig_leads").select("last_dm_at").eq("ig_user_id", userId).maybeSingle();
  if (lead?.last_dm_at && Date.now() - new Date(lead.last_dm_at).getTime() < min * 60_000) {
    return `respiro de ${min} minutos entre DMs pra mesma pessoa`;
  }
  return null;
}

export { semAcento };
