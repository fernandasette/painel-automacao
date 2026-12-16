// =====================================================================
// _shared/ig.ts
// Peças usadas por TODAS as funções: banco, token, chamadas à API do
// Instagram, envio de mensagem, a regra "link sempre em botão" (soBotao),
// tradução de erros pro português e proteções (admin / robô agendado).
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

/** Lê uma variável de ambiente (segredo) com valor padrão. */
export const env = (k: string, padrao = "") => (Deno.env.get(k) ?? padrao).trim();

/** Cliente do banco com a chave service_role (ignora o RLS). Só existe no servidor. */
export const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});

export const API_VERSION = env("GRAPH_API_VERSION", "v21.0");
export const ACCOUNT_ID = env("IG_ACCOUNT_ID");
/** O "dono" das chamadas: o id da conta (ou /me se não foi configurado). */
export const conta = () => ACCOUNT_ID || "me";

// ---------------------------------------------------------------------
// TOKEN: existem dois tipos e o sistema aceita os dois sozinho.
//  - IGAA... (apps antigos, "API com login do Instagram") -> graph.instagram.com
//  - EAA...  (apps novos, "login unificado")             -> graph.facebook.com
// O graph.instagram.com RECUSA token EAA. Nunca escreva a base fixa no código:
// use sempre graphBase().
// ---------------------------------------------------------------------
export function graphBase(token: string): string {
  return token.startsWith("EAA")
    ? `https://graph.facebook.com/${API_VERSION}`
    : `https://graph.instagram.com/${API_VERSION}`;
}

let tokenCache: { t: string; ate: number } | null = null;

/** Token atual: primeiro o renovado (tabela ig_token_status), depois a env IG_ACCESS_TOKEN. */
export async function getToken(): Promise<string> {
  if (tokenCache && tokenCache.ate > Date.now()) return tokenCache.t;
  let t = "";
  try {
    const { data } = await db.from("ig_token_status").select("token").eq("id", "main").maybeSingle();
    t = (data?.token ?? "").trim();
  } catch (_) { /* sem tabela ainda: usa a env */ }
  if (!t) t = env("IG_ACCESS_TOKEN");
  tokenCache = { t, ate: Date.now() + 5 * 60_000 };
  return t;
}
export function limparCacheToken() { tokenCache = null; }

export type GraphErro = { code?: number; subcode?: number; message: string };
export type GraphResp = { ok: boolean; status: number; data: any; error?: GraphErro };

/** Chamada genérica à API do Instagram (já escolhe a base certa pelo token). */
export async function graph(
  path: string,
  opts: { method?: "GET" | "POST" | "DELETE"; params?: Record<string, string>; body?: unknown } = {},
): Promise<GraphResp> {
  const token = await getToken();
  if (!token) {
    return { ok: false, status: 0, data: null, error: { code: 190, message: "Sem token do Instagram configurado (IG_ACCESS_TOKEN)." } };
  }
  const url = new URL(graphBase(token) + path);
  for (const [k, v] of Object.entries(opts.params ?? {})) url.searchParams.set(k, v);
  url.searchParams.set("access_token", token);

  const init: RequestInit = { method: opts.method ?? "GET" };
  if (opts.body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(opts.body);
  }
  try {
    const r = await fetch(url, init);
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data?.error) {
      const e = data?.error ?? {};
      return { ok: false, status: r.status, data, error: { code: e.code, subcode: e.error_subcode, message: e.message ?? `HTTP ${r.status}` } };
    }
    return { ok: true, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: null, error: { message: String(e) } };
  }
}

// ---------------------------------------------------------------------
// ERROS: o que é "duro" (bloqueio/limite) e a tradução pro português.
// ---------------------------------------------------------------------
export function erroDeLimite(e?: GraphErro): boolean {
  if (!e) return false;
  const m = (e.message || "").toLowerCase();
  return [4, 17, 32, 613].includes(e.code ?? -1) || m.includes("rate limit") || m.includes("too many");
}

/** Falha "dura" = o Instagram está freando a conta. Alimenta o disjuntor. */
export function erroDuro(e?: GraphErro): boolean {
  if (!e) return false;
  const m = (e.message || "").toLowerCase();
  return erroDeLimite(e) || e.code === 368 || m.includes("action is blocked") || m.includes("temporarily blocked");
}

/**
 * A DM não chegou por causa da PESSOA (conta que não aceita mensagens, indisponível etc.),
 * e não por limite, bloqueio, token ou permissão nossa.
 */
export function pessoaNaoRecebe(e?: GraphErro): boolean {
  if (!e) return false;
  if (erroDuro(e) || e.code === 190 || e.code === 200) return false;
  const m = (e.message || "").toLowerCase();
  return e.code === 551 || e.subcode === 2534014 ||
    m.includes("not available") || m.includes("isn't available") || m.includes("is unavailable") ||
    m.includes("cannot be messaged") || m.includes("can't be messaged") || m.includes("not accepting messages");
}

/** Motivo do erro em português (aparece no histórico do painel). */
export function motivoPt(e?: GraphErro): string {
  if (!e) return "erro desconhecido";
  const m = (e.message || "").toLowerCase();
  if (e.code === 190 || m.includes("access token")) return "token vencido ou inválido: gere um novo no Meta";
  if (erroDeLimite(e)) return "o Instagram limitou os envios, vai sair pela fila";
  if (e.code === 368 || m.includes("blocked")) return "o Instagram bloqueou a ação temporariamente (envios pausados)";
  if (e.code === 10 || e.subcode === 2534022 || m.includes("window")) return "fora da janela de 24h do Instagram";
  if (e.code === 551 || m.includes("not available")) return "essa pessoa não pode receber mensagens agora";
  if (e.code === 200 || m.includes("permission")) return "falta permissão no app do Meta (mensagens/comentários)";
  if (e.code === 100) return "o Instagram recusou o formato da mensagem (" + e.message + ")";
  return "erro do Instagram: " + e.message;
}

// ---------------------------------------------------------------------
// QUEM SOU EU (pra ignorar comentários e mensagens da própria conta).
// O id do comentário às vezes difere do id do /me, então guarda os dois + o @.
// ---------------------------------------------------------------------
let eu: { ids: Set<string>; username: string } | null = null;
export async function minhaConta() {
  if (eu) return eu;
  const ids = new Set<string>();
  if (ACCOUNT_ID) ids.add(ACCOUNT_ID);
  let username = "";
  let r = await graph(`/${conta()}`, { params: { fields: "id,username,user_id" } });
  if (!r.ok) r = await graph(`/${conta()}`, { params: { fields: "id,username" } });
  if (r.ok) {
    if (r.data?.id) ids.add(String(r.data.id));
    if (r.data?.user_id) ids.add(String(r.data.user_id));
    username = r.data?.username ?? "";
  }
  eu = { ids, username };
  return eu;
}

// ---------------------------------------------------------------------
// TEXTO: sem acento e sem maiúscula ("Edição" = "edicao").
// ---------------------------------------------------------------------
export const semAcento = (s: string) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** O texto contém a palavra INTEIRA? ("reedicao" não casa "edicao"). */
export function contemPalavra(texto: string, palavra: string): boolean {
  const t = semAcento(texto), p = semAcento(palavra);
  if (!p) return false;
  return new RegExp(`(^|[^a-z0-9])${escapar(p)}($|[^a-z0-9])`).test(t);
}

/** "quero, aula ,  link" -> ["quero","aula","link"] */
export const palavras = (keyword: string) =>
  (keyword ?? "").split(",").map((k) => k.trim()).filter(Boolean);

export function sorteia<T>(lista: T[]): T | undefined {
  return lista.length ? lista[Math.floor(Math.random() * lista.length)] : undefined;
}

/** Troca {nome} pelo primeiro nome. Sem nome: "Prontinho, {nome}!" vira "Prontinho!". */
export function aplicaNome(texto: string, nome?: string | null): string {
  const primeiro = (nome ?? "").trim().split(/\s+/)[0] ?? "";
  if (primeiro) return texto.replace(/\{nome\}/gi, primeiro);
  return texto.replace(/,?\s*\{nome\}/gi, "").replace(/\s+([!?.])/g, "$1").trim();
}

/** Contas de teste: ignoram as regras anti-repetição. */
export const contasTeste = () => new Set(env("TEST_IG_ACCOUNTS").split(/[,\s]+/).filter(Boolean));

// ---------------------------------------------------------------------
// A REGRA "LINK SEMPRE EM BOTÃO": soBotao()
// TODA mensagem passa por aqui antes de sair (webhook, scheduler, recado, teste).
// ---------------------------------------------------------------------
export type Botao =
  | { type: "web_url"; title: string; url: string }
  | { type: "postback"; title: string; payload: string };
export type Msg = { text: string; buttons?: Botao[]; quick_replies?: { title: string; payload: string }[] };

const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<>"']+)/gi;

/** Link sem https:// faz o Instagram descartar o botão calado: acrescenta. */
export function normalizaUrl(u: string): string {
  let s = (u ?? "").trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = "https://" + s.replace(/^\/+/, "");
  return s;
}

/** O Instagram corta o título do botão em 20 caracteres (conta emoji como 1 aqui). */
export const corta20 = (t: string) => Array.from((t ?? "").trim()).slice(0, 20).join("");

export function soBotao(m: Msg): { text: string; buttons: Botao[] } {
  let text = m.text ?? "";
  const buttons: Botao[] = [];
  for (const b of m.buttons ?? []) {
    if (b.type === "web_url") {
      const url = normalizaUrl(b.url);
      if (url) buttons.push({ type: "web_url", title: corta20(b.title || "Acessar"), url });
    } else if (b.payload) {
      buttons.push({ type: "postback", title: corta20(b.title || "Continuar"), payload: b.payload });
    }
  }
  // quick_reply vira botão postback com o mesmo payload
  for (const q of m.quick_replies ?? []) buttons.push({ type: "postback", title: corta20(q.title), payload: q.payload });
  // URL solta no texto vira botão
  for (const bruto of text.match(URL_RE) ?? []) {
    const limpo = bruto.replace(/[.,;:!?)\]]+$/, "");
    text = text.replace(limpo, "");
    buttons.push({ type: "web_url", title: "Acessar agora 👉", url: normalizaUrl(limpo) });
  }
  text = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  // sem duplicados
  const vistos = new Set<string>();
  const unicos = buttons.filter((b) => {
    const k = b.type === "web_url" ? "u:" + b.url : "p:" + b.payload;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  return { text: text || "👇", buttons: unicos.slice(0, 3) }; // máx 3 botões anexados
}

// Os três formatos (do melhor pro mais simples)
function comoTemplate(m: { text: string; buttons: Botao[] }) {
  if (!m.buttons.length) return { text: m.text };
  return { attachment: { type: "template", payload: { template_type: "button", text: m.text.slice(0, 640), buttons: m.buttons } } };
}
function comoPilula(m: { text: string; buttons: Botao[] }) {
  const links = m.buttons.filter((b) => b.type === "web_url") as { title: string; url: string }[];
  const pbs = m.buttons.filter((b) => b.type === "postback") as { title: string; payload: string }[];
  const text = [m.text, ...links.map((l) => `${l.title} ${l.url}`)].join("\n\n");
  return { text, quick_replies: pbs.slice(0, 13).map((b) => ({ content_type: "text", title: b.title, payload: b.payload })) };
}
function comoTexto(m: { text: string; buttons: Botao[] }) {
  const links = m.buttons.filter((b) => b.type === "web_url") as { title: string; url: string }[];
  return { text: [m.text, ...links.map((l) => l.url)].join("\n\n") };
}

// ---------------------------------------------------------------------
// ENVIO
// ---------------------------------------------------------------------
export type Recipient = { id?: string; comment_id?: string };
export type Envio = { ok: boolean; mid?: string; data?: any; error?: GraphErro; hard?: boolean };

/** Manda UMA mensagem crua. Grava o mid em ig_bot_sends ANTES de devolver (o eco chega em ms). */
export async function enviarMensagem(recipient: Recipient, message: unknown): Promise<Envio> {
  const r = await graph(`/${conta()}/messages`, { method: "POST", body: { recipient, message } });
  if (!r.ok) return { ok: false, error: r.error, hard: erroDuro(r.error) };
  const mid = r.data?.message_id ?? r.data?.mid;
  if (mid) {
    try { await db.from("ig_bot_sends").insert({ mid: String(mid) }); } catch (_) { /* ok */ }
  }
  return { ok: true, mid, data: r.data };
}

/**
 * Manda uma mensagem com botões ANEXADOS (button template).
 * Se o Instagram recusar o formato: tenta como pílula (quick_reply), depois texto puro.
 * Erro duro (bloqueio/limite), token ou janela: NÃO tenta de novo (nada de loop).
 */
export async function enviarComFallback(recipient: Recipient, m: Msg): Promise<Envio> {
  const msg = soBotao(m);
  if (!msg.buttons.length) return enviarMensagem(recipient, { text: msg.text });

  const r1 = await enviarMensagem(recipient, comoTemplate(msg));
  if (r1.ok || r1.hard || [190, 10, 551, 200].includes(r1.error?.code ?? -1)) return r1;
  console.warn("Button template recusado, tentando pílula:", r1.error?.message);

  if (msg.buttons.some((b) => b.type === "postback")) {
    const r2 = await enviarMensagem(recipient, comoPilula(msg));
    if (r2.ok || r2.hard) return r2;
  }
  return enviarMensagem(recipient, comoTexto(msg));
}

/** Perfil de quem recebe (nome e se segue a conta). Falhou? devolve vazio. */
export async function perfil(igsid: string): Promise<{ nome?: string; username?: string; segue: boolean | null }> {
  const r = await graph(`/${igsid}`, { params: { fields: "name,username,is_user_follow_business" } });
  if (!r.ok) {
    const r2 = await graph(`/${igsid}`, { params: { fields: "name,username" } });
    return { nome: r2.data?.name, username: r2.data?.username, segue: null };
  }
  const s = r.data?.is_user_follow_business;
  return { nome: r.data?.name, username: r.data?.username, segue: typeof s === "boolean" ? s : null };
}

// ---------------------------------------------------------------------
// HTTP: CORS, respostas e proteções
// ---------------------------------------------------------------------
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sched-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
export const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** Comparação em tempo constante (não vaza o segredo pelo tempo de resposta). */
export function iguais(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

/** Só a pessoa logada no painel (Supabase Auth). */
export async function exigeAdmin(req: Request): Promise<boolean> {
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return false;
  const { data, error } = await db.auth.getUser(jwt);
  return !error && !!data?.user;
}

/** Só o robô agendado (pg_cron) com o header x-sched-key = SCHED_SECRET. */
export function exigeSched(req: Request): boolean {
  const s = env("SCHED_SECRET");
  return !!s && iguais(req.headers.get("x-sched-key") ?? "", s);
}
