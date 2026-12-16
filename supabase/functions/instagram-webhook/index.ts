// =====================================================================
// instagram-webhook: O CÉREBRO.
// Recebe os eventos do Instagram (comentários, mensagens, toques em botão)
// e responde sozinho.
//
// PUBLICAR SEMPRE COM:  supabase functions deploy instagram-webhook --no-verify-jwt
// (senão o Meta não consegue chamar).
// =====================================================================
import {
  contasTeste, contemPalavra, db, enviarMensagem, env, graph, iguais, minhaConta, motivoPt, palavras, perfil, semAcento,
} from "../_shared/ig.ts";
import {
  acharPasso, Automacao, bloqueioAntiRepeticao, entregarAutomacao, enviarPasso, pegarFicha, planoB,
  postServeNaArmada, registrar, registrarResultado, responderComentario, salvarLead,
} from "../_shared/motor.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

// ---------------------------------------------------------------------
// Entrada HTTP
// ---------------------------------------------------------------------
Deno.serve(async (req) => {
  const url = new URL(req.url);

  // a) VERIFICAÇÃO (o aperto de mão do Meta)
  if (req.method === "GET") {
    const vt = env("VERIFY_TOKEN");
    if (url.searchParams.get("hub.mode") === "subscribe" && vt && iguais(url.searchParams.get("hub.verify_token") ?? "", vt)) {
      return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
    }
    return new Response("forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("ok");

  // b) RECEBIMENTO: confere a assinatura
  const raw = await req.text();
  const valida = await assinaturaValida(raw, req.headers.get("x-hub-signature-256"));
  const trava = env("APP_SECRET_ENFORCE").toLowerCase() !== "false";
  EdgeRuntime.waitUntil(statusAssinatura(trava, valida));
  if (!valida) {
    if (trava) return new Response("assinatura inválida", { status: 401 });
    console.warn("AVISO: assinatura inválida, mas APP_SECRET_ENFORCE=false. Ligue a trava assim que testar!");
  }

  let body: any;
  try { body = JSON.parse(raw); } catch { return new Response("ok"); }

  // Responde 200 NA HORA e processa em segundo plano (senão o Meta reenvia e a DM duplica)
  EdgeRuntime.waitUntil(processar(body).catch((e) => console.error("processar", e)));
  return new Response("EVENT_RECEIVED", { status: 200 });
});

/** HMAC SHA-256 com o APP_SECRET, comparação em tempo constante. */
async function assinaturaValida(raw: string, header: string | null): Promise<boolean> {
  const secret = env("APP_SECRET");
  if (!secret || !header) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = Array.from(sig).map((b) => b.toString(16).padStart(2, "0")).join("");
  return iguais(header, "sha256=" + hex);
}

/** Guarda no banco se a trava está ligada (o painel mostra aviso vermelho se não). */
async function statusAssinatura(trava: boolean, valida: boolean) {
  const valor: Record<string, unknown> = { enforce: trava, ultima_checagem: new Date().toISOString(), ultima_valida: valida };
  try { await db.from("ig_status").upsert({ id: "assinatura", valor, updated_at: new Date().toISOString() }); } catch (_) { /* ok */ }
}

/** Já processei esse evento? (no BANCO, porque a função reinicia toda hora) */
async function primeiraVez(id: string): Promise<boolean> {
  const { error } = await db.from("ig_events_seen").insert({ id });
  if (!error) return true;
  if (error.code === "23505") return false; // conflito = já vi
  console.error("ig_events_seen", error.message);
  return true; // na dúvida processa (a fila/anti-repetição ainda protegem)
}

async function processar(body: any) {
  if (body?.object !== "instagram") return;
  for (const entry of body.entry ?? []) {
    for (const ch of entry.changes ?? []) {
      if (ch.field === "comments" && ch.value) await tratarComentario(ch.value);
    }
    for (const ev of entry.messaging ?? []) await tratarMensagem(ev);
  }
}

// =====================================================================
// COMENTÁRIO
// =====================================================================
async function tratarComentario(v: any) {
  const commentId: string = v.id;
  const userId: string = v.from?.id;
  const username: string = v.from?.username ?? "";
  const mediaId: string = v.media?.id ?? "";
  const texto: string = v.text ?? "";
  if (!commentId || !userId) return;

  // 1. duplicado?
  if (!(await primeiraVez(`c:${commentId}`))) return;

  // 2. comentário da PRÓPRIA conta? (por id E por @)
  const eu = await minhaConta();
  if (eu.ids.has(String(userId)) || (eu.username && semAcento(username) === semAcento(eu.username))) return;

  // 2b. "não chegou nada": quem recebeu a DM por comentário há pouco e reclama no comentário
  if (reclamouQueNaoChegou(texto) && (await tratarReclamacao({ userId, username, commentId, mediaId }))) return;

  // 3. acha a automação
  const auto = await acharAutomacaoComentario(texto, mediaId);
  if (!auto) return;
  const keyword = palavras(auto.keyword).find((k) => contemPalavra(texto, k)) ?? (auto.match_any ? "*" : "");
  const base = { ig_user_id: userId, username, automation_id: auto.id, media_id: mediaId, comment_id: commentId };
  await registrar({ ...base, canal: "comentario", tipo: "gatilho", status: "ok" });
  const teste = contasTeste().has(String(userId));

  // 4. modo link na bio: só responde no comentário (1x por pessoa por post), sem DM
  if (auto.bio_mode) {
    const { count } = await db.from("ig_deliveries").select("id", { count: "exact", head: true })
      .eq("ig_user_id", userId).eq("automation_id", auto.id).eq("media_id", mediaId).eq("tipo", "bio");
    if ((count ?? 0) === 0 || teste) {
      await responderComentario(commentId, auto);
      await registrar({ ...base, canal: "comentario", tipo: "bio", status: "ok" });
    }
    await salvarLead(userId, { username, last_source: "comment", last_keyword: keyword, automation_id: auto.id });
    return;
  }

  // 5. já recebeu o link e tem "Se comentar de novo"? Só o recado curto.
  const recado = (auto.flow?.repeat_message ?? "").trim();
  if (recado && (await jaRecebeuLink(userId, auto.id))) {
    await mandarRecado(auto, { userId, username, commentId, mediaId }, teste);
    return;
  }

  // 6. regras anti-repetição (contas de teste ignoram)
  if (!teste) {
    const motivo = await bloqueioAntiRepeticao(userId, auto.id);
    if (motivo) {
      await registrar({ ...base, canal: "private_reply", tipo: "flow", status: "ignorado", motivo });
      return;
    }
  }

  // 7. DM PRIMEIRO. Só depois, se saiu ou está garantida na fila, responde no comentário.
  const res = await entregarAutomacao(auto, { userId, username, commentId, mediaId, keyword, origem: "comment" });
  if (res.status === "ok" || res.status === "throttled") await responderComentario(commentId, auto);
  else {
    await salvarLead(userId, { username, last_source: "comment", last_keyword: keyword }); // sem marcar: permite tentar de novo
    // a conta da pessoa não recebe DM: pede um "oi" no comentário e guarda a automação pra quando ela chamar
    if (res.naoRecebe) await planoB(auto, { userId, username, commentId, mediaId });
  }
}

/** "não chegou", "não recebi", "cadê", "chegou nada"... */
export function reclamouQueNaoChegou(texto: string): boolean {
  const t = " " + semAcento(texto).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim() + " ";
  return /\bn(ao|n|um)\b (me )?(chegou|chego|recebi|recebeu|veio|apareceu|apareceu nada|caiu|mandou|enviou|mandaram|enviaram|vi|ta (chegando|aparecendo|vindo))\b/.test(t) ||
    /\b(chegou|recebi|veio|apareceu|caiu) (nada|nao)\b/.test(t) ||
    /\bnada (chegou|veio|apareceu)\b/.test(t) ||
    /\bcade\b/.test(t);
}

/**
 * A pessoa recebeu a DM de uma automação por comentário nos últimos 7 dias, não tocou em nenhum botão
 * e agora comentou que não chegou: responde com o texto do "Se a DM não chegar" e guarda a automação
 * pra quando ela chamar no direct. Retorna true se tratou (aí o comentário não dispara mais nada).
 */
async function tratarReclamacao(c: { userId: string; username: string; commentId: string; mediaId: string }): Promise<boolean> {
  const desde = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data } = await db.from("ig_deliveries").select("automation_id, media_id, ts")
    .eq("ig_user_id", c.userId).eq("canal", "private_reply").eq("passo", "inicio").eq("status", "ok").gte("ts", desde);
  const lista = ((data ?? []) as any[]).sort((a, b) => (a.media_id === c.mediaId ? 0 : 1) - (b.media_id === c.mediaId ? 0 : 1) || String(b.ts).localeCompare(String(a.ts)));
  const ultima = lista[0];
  if (!ultima?.automation_id) return false; // não recebeu nada nosso: segue o fluxo normal

  // tocou em botão depois? Então a DM chegou: não insiste
  const { count } = await db.from("ig_deliveries").select("id", { count: "exact", head: true })
    .eq("ig_user_id", c.userId).eq("automation_id", ultima.automation_id).eq("tipo", "toque").gte("ts", ultima.ts);
  if ((count ?? 0) > 0) return false;

  const auto = await carregarAuto(ultima.automation_id);
  if (!auto?.active) return false;
  await planoB(auto, c, "a pessoa comentou que não chegou: respondi pedindo um oi"); // já faz no máx. 1x a cada 7 dias
  return true;
}

/** Acha a automação certa (palavra + post). Se nenhuma, tenta as ARMADAS. */
async function acharAutomacaoComentario(texto: string, mediaId: string): Promise<Automacao | null> {
  const { data } = await db.from("ig_automations").select("*").eq("active", true).eq("trigger_type", "comment");
  const lista = (data ?? []) as Automacao[];
  const casaPalavra = (a: Automacao) => a.match_any || palavras(a.keyword).some((k) => contemPalavra(texto, k));
  const casaPost = (a: Automacao) => !(a.media_ids?.length) || a.media_ids.includes(mediaId);
  const armadaSemPost = (a: Automacao) => a.pending_next && !(a.media_ids?.length);

  // Armada sem post grudado NUNCA vale pra posts antigos: fica fora da busca normal
  const candidatos = lista.filter((a) => !armadaSemPost(a) && casaPost(a) && casaPalavra(a));
  // Prioridade: post específico > todos os posts; palavra > "qualquer palavra"
  const pontos = (a: Automacao) => (a.media_ids?.length ? 2 : 0) + (a.match_any ? 0 : 1);
  candidatos.sort((a, b) => pontos(b) - pontos(a));
  if (candidatos[0]) return candidatos[0];

  const armadas = lista.filter((a) => armadaSemPost(a) && casaPalavra(a));
  if (!armadas.length || !mediaId) return null;
  const m = await graph(`/${mediaId}`, { params: { fields: "id,caption,timestamp" } });
  if (!m.ok) return null;
  for (const a of armadas) {
    if (postServeNaArmada(a, m.data)) {
      // gruda o post na automação e desarma (o .eq evita corrida com o scheduler)
      await db.from("ig_automations").update({ media_ids: [mediaId], pending_next: false, updated_at: new Date().toISOString() })
        .eq("id", a.id).eq("pending_next", true);
      return { ...a, media_ids: [mediaId], pending_next: false };
    }
  }
  return null;
}

async function jaRecebeuLink(userId: string, autoId: string): Promise<boolean> {
  const { count } = await db.from("ig_deliveries").select("id", { count: "exact", head: true })
    .eq("ig_user_id", userId).eq("automation_id", autoId).eq("tipo", "link").eq("status", "ok");
  return (count ?? 0) > 0;
}

/** "Se comentar de novo": recado curto + botão do link (por resposta privada, passa pelo freio). */
async function mandarRecado(auto: Automacao, c: { userId: string; username: string; commentId: string; mediaId: string }, teste: boolean) {
  const base = { ig_user_id: c.userId, username: c.username, automation_id: auto.id, canal: "private_reply", tipo: "recado", media_id: c.mediaId, comment_id: c.commentId };
  if (!teste) {
    const { data: lead } = await db.from("ig_leads").select("last_dm_at").eq("ig_user_id", c.userId).maybeSingle();
    const min = Number(env("DM_COOLDOWN_MIN", "10")) || 10;
    if (lead?.last_dm_at && Date.now() - new Date(lead.last_dm_at).getTime() < min * 60_000) {
      await registrar({ ...base, status: "ignorado", motivo: `respiro de ${min} minutos entre DMs pra mesma pessoa` });
      return;
    }
  }
  if (!(await pegarFicha())) {
    await registrar({ ...base, status: "ignorado", motivo: "o freio segurou o recado (limite de envios)" });
    return;
  }
  const btn = auto.flow?.repeat_button;
  const passo = { id: "recado", message: auto.flow.repeat_message ?? "", buttons: btn?.url ? [btn] : [] };
  const r = await enviarPasso({ comment_id: c.commentId }, auto, passo, { userId: c.userId });
  await registrarResultado(r.ok, !!r.hard, r.error);
  await registrar({ ...base, status: r.ok ? "ok" : "erro", motivo: r.ok ? undefined : motivoPt(r.error) });
  if (r.ok) {
    await salvarLead(c.userId, { last_dm_at: new Date().toISOString() });
    await responderComentario(c.commentId, auto);
  }
}

// =====================================================================
// MENSAGENS DO DIRECT (texto, toque em botão, resposta de story)
// =====================================================================
async function tratarMensagem(ev: any) {
  const msg = ev.message;
  const pb = ev.postback;
  const senderId: string = ev.sender?.id;

  // Eco = mensagem enviada pela própria conta
  if (msg?.is_echo) { await tratarEco(msg.mid, ev.recipient?.id); return; }
  if (!msg && !pb) return; // leitura, reação etc.
  if (!senderId) return;

  const mid = pb?.mid ?? msg?.mid;
  if (mid && !(await primeiraVez(`m:${mid}`))) return;

  const eu = await minhaConta();
  if (eu.ids.has(String(senderId))) return;

  // Toque em botão: chega como postback OU quick_reply. Trata os DOIS.
  const payload: string = pb?.payload ?? msg?.quick_reply?.payload ?? "";
  if (payload.startsWith("STEP:")) return await tocouPasso(senderId, payload);
  if (payload.startsWith("FOLLOW:")) return await tocouJaSegui(senderId, payload);

  const texto = (msg?.text ?? "").trim();
  if (!texto) return;

  const { data: lead } = await db.from("ig_leads").select("*").eq("ig_user_id", senderId).maybeSingle();
  if (lead?.expecting) { await coletarDado(senderId, lead, texto); return; }

  const origem = msg?.reply_to?.story ? "story_reply" : "dm";
  await gatilhoDireto(senderId, texto, origem, lead);
}

/** Eco: se o mid NÃO é nosso, foi a dona da conta respondendo à mão. */
async function tratarEco(mid: string, pessoaId: string) {
  if (!mid || !pessoaId) return;
  const nosso = async () => !!(await db.from("ig_bot_sends").select("mid").eq("mid", mid).maybeSingle()).data;
  if (await nosso()) return;
  await new Promise((ok) => setTimeout(ok, 2000)); // o eco às vezes chega antes da gravação
  if (await nosso()) return;
  await salvarLead(pessoaId, { manual_at: new Date().toISOString() });
}

/** Payload STEP:idDaAutomacao:proximoPasso -> manda o próximo passo. */
async function tocouPasso(userId: string, payload: string) {
  const [, autoId, stepId] = payload.split(":");
  const auto = await carregarAuto(autoId);
  if (!auto) return;
  const passo = acharPasso(auto, stepId);
  if (!passo) return;
  await registrar({ ig_user_id: userId, automation_id: auto.id, canal: "dm", tipo: "toque", status: "ok", passo: String(stepId) });
  await mandarPassoDm(auto, userId, passo);
}

/** Envia um passo pela DM (janela aberta) e registra. */
async function mandarPassoDm(auto: Automacao, userId: string, passo: any) {
  const r = await enviarPasso({ id: userId }, auto, passo, { userId });
  await registrar({
    ig_user_id: userId, automation_id: auto.id, canal: "dm", tipo: r.temLink ? "link" : "flow",
    status: r.ok ? "ok" : "erro", motivo: r.ok ? undefined : motivoPt(r.error), passo: String(passo.id),
  });
  if (r.hard) await registrarResultado(false, true, r.error); // bloqueio: aciona o disjuntor
  if (r.ok) {
    const lead: Record<string, unknown> = { automation_id: auto.id, flow_step: String(passo.id) };
    if (r.temLink) lead.link_sent = true;
    await salvarLead(userId, lead);
  }
  return r;
}

/** Botão "Já segui ✅": confere se segue. Máx 5 toques. API muda? Libera o link. */
async function tocouJaSegui(userId: string, payload: string) {
  const [, autoId, sim, nao] = payload.split(":");
  const auto = await carregarAuto(autoId);
  if (!auto) return;
  const { data: lead } = await db.from("ig_leads").select("follow_taps").eq("ig_user_id", userId).maybeSingle();
  const toques = lead?.follow_taps ?? 0;
  if (toques >= 5) return; // depois de 5 toques: silêncio
  await salvarLead(userId, { follow_taps: toques + 1 });
  await registrar({ ig_user_id: userId, automation_id: auto.id, canal: "dm", tipo: "toque", status: "ok", passo: "ja_segui" });

  const p = await perfil(userId);
  const segue = p.segue !== false; // null (API sem resposta) = libera, não trava a pessoa por erro nosso
  const passo = acharPasso(auto, segue ? sim : nao);
  if (!passo) return;
  if (segue) await salvarLead(userId, { follow_taps: 0 });
  await mandarPassoDm(auto, userId, passo);
}

/** Um passo pediu um dado (email/telefone): a próxima mensagem vira o dado salvo. */
async function coletarDado(userId: string, lead: any, texto: string) {
  const exp = lead.expecting as { field: string; next?: string | number | null; automation_id: string; tentativas?: number };
  const campo = (exp.field || "").toLowerCase();
  let valor = texto.trim();
  let ok = true;
  if (campo === "email") ok = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(valor);
  if (campo === "telefone") { valor = valor.replace(/\D/g, ""); ok = valor.length >= 10 && valor.length <= 13; }

  if (!ok) {
    const tent = (exp.tentativas ?? 0) + 1;
    if (tent >= 3) { await salvarLead(userId, { expecting: null }); return; } // desiste quieto
    await salvarLead(userId, { expecting: { ...exp, tentativas: tent } });
    await enviarMensagem({ id: userId }, {
      text: campo === "email" ? "Hmm, esse e-mail parece estranho 🤔 Pode mandar de novo?" : "Hmm, esse número parece incompleto 🤔 Manda com DDD?",
    });
    return;
  }

  const campos: Record<string, unknown> = { expecting: null };
  if (campo === "email" || campo === "telefone") campos[campo] = valor;
  else campos.extra = { ...(lead.extra ?? {}), [campo]: valor };
  await salvarLead(userId, campos);

  if (exp.next !== null && exp.next !== undefined && exp.next !== "") {
    const auto = await carregarAuto(exp.automation_id);
    const passo = auto && acharPasso(auto, exp.next);
    if (auto && passo) await mandarPassoDm(auto, userId, passo);
  }
}

// ---------------------------------------------------------------------
// Gatilho no DIRECT e na RESPOSTA DE STORY: regra rígida.
// Só dispara quando a pessoa PEDE a palavra (palavra inteira). Conversa = silêncio.
// ---------------------------------------------------------------------
const PALAVRAS_DE_PEDIDO = new Set((
  "eu quero queria quer me manda mande manda envia envie enviar ai oi ola oie oii oiee pfv pf pfvr porfa por favor " +
  "link o a os as um uma pra para pro mim sim aqui pode please plz pls obrigada obrigado brigada vlw valeu " +
  "bom boa dia tarde noite e de do da tb tambem ja agora"
).split(" "));

const tokens = (s: string) => semAcento(s).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);

/** "oi, me manda a aula pfv" dispara "aula". "amei a aula de ontem" não. */
export function pedidoExato(texto: string, palavra: string): boolean {
  const t = tokens(texto), k = tokens(palavra);
  if (!k.length) return false;
  for (let i = 0; i + k.length <= t.length; i++) {
    if (k.every((w, j) => t[i + j] === w)) {
      const resto = [...t.slice(0, i), ...t.slice(i + k.length)];
      return resto.every((w) => PALAVRAS_DE_PEDIDO.has(w));
    }
  }
  return false;
}

async function gatilhoDireto(userId: string, texto: string, origem: "dm" | "story_reply", lead: any) {
  // A dona da conta está conversando à mão nas últimas 12h? Não atropela.
  if (lead?.manual_at && Date.now() - new Date(lead.manual_at).getTime() < 12 * 3600_000) return;

  // Plano B: a DM não tinha chegado e a pessoa agora chamou no direct ("oi"). Manda o que ela pediu.
  const pend = lead?.extra?.pendente;
  if (pend?.automation_id) {
    await salvarLead(userId, { extra: { ...(lead.extra ?? {}), pendente: null } });
    const auto = new Date(pend.ate).getTime() > Date.now() ? await carregarAuto(pend.automation_id) : null;
    if (auto?.active) {
      await registrar({ ig_user_id: userId, automation_id: auto.id, canal: "dm", tipo: "gatilho", status: "ok", motivo: "chamou no direct depois do aviso no comentário" });
      await entregarAutomacao(auto, { userId, keyword: "(plano B)", origem: "dm" });
      return;
    }
  }

  const { data } = await db.from("ig_automations").select("*").eq("active", true).eq("trigger_type", origem);
  const auto = ((data ?? []) as Automacao[]).find((a) => palavras(a.keyword).some((k) => pedidoExato(texto, k)));
  if (!auto) return; // mensagem solta: silêncio

  const keyword = palavras(auto.keyword).find((k) => pedidoExato(texto, k));
  await registrar({ ig_user_id: userId, automation_id: auto.id, canal: "dm", tipo: "gatilho", status: "ok" });

  const teste = contasTeste().has(String(userId));
  if (!teste) {
    const motivo = await bloqueioAntiRepeticao(userId, auto.id);
    if (motivo) {
      await registrar({ ig_user_id: userId, automation_id: auto.id, canal: "dm", tipo: "flow", status: "ignorado", motivo, passo: "inicio" });
      return;
    }
  }
  await entregarAutomacao(auto, { userId, keyword, origem });
}

async function carregarAuto(id: string): Promise<Automacao | null> {
  if (!id) return null;
  const { data } = await db.from("ig_automations").select("*").eq("id", id).maybeSingle();
  return (data as Automacao) ?? null;
}
