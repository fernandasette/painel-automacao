// =====================================================================
// google-agenda: liga o painel à Google Agenda (ver, criar, editar, apagar).
//
// É PÚBLICA (verify_jwt = false) por causa de um único caso: o Google
// devolve a pessoa pra cá (GET ?code=...&state=...) depois que ela autoriza.
// Esse retorno é protegido pelo "state" assinado (HMAC) e com validade.
// Todo o resto (POST) exige o login do painel (exigeAdmin).
//
// POST { acao }:
//   status                          -> { configurado, conectado, email }
//   conectar   { voltar }           -> { url }   (link de autorização do Google)
//   desconectar                     -> { ok }
//   agendas                         -> { agendas: [...] }  (todas as agendas da conta)
//   eventos    { de, ate, agendas? }-> { eventos: [...] }  (de todas as agendas, ou das ids pedidas)
//   salvar     { evento }           -> { ok, evento }   (cria, edita ou muda de agenda)
//   apagar     { id, agenda }       -> { ok }
//
// Segredos: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET.
// Tabela:   public.google_conexao (sql/07_google_agenda.sql).
// =====================================================================
import { CORS, db, env, exigeAdmin, iguais, json } from "../_shared/ig.ts";

const CLIENT_ID = env("GOOGLE_CLIENT_ID");
const CLIENT_SECRET = env("GOOGLE_CLIENT_SECRET");
const FUSO = "America/Sao_Paulo";
// "calendar" (completo): ler todas as agendas, mover compromissos entre elas e,
// no futuro, criar/apagar agendas pelo painel.
const ESCOPOS = "openid email https://www.googleapis.com/auth/calendar";
const REDIRECT = `${env("SUPABASE_URL")}/functions/v1/google-agenda`;
const BASE = "https://www.googleapis.com/calendar/v3";
const eventosDe = (agenda: string) => `${BASE}/calendars/${encodeURIComponent(agenda || "primary")}/events`;
const configurado = () => !!CLIENT_ID && !!CLIENT_SECRET;

// ---------------------------------------------------------------------
// "state" assinado: leva o endereço de volta do painel e expira em 15 min
// ---------------------------------------------------------------------
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function assinar(texto: string): Promise<string> {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(texto))));
}
async function criarState(voltar: string): Promise<string> {
  const corpo = b64url(new TextEncoder().encode(JSON.stringify({ v: voltar, t: Date.now(), n: crypto.randomUUID() })));
  return `${corpo}.${await assinar(corpo)}`;
}
async function lerState(state: string): Promise<{ v: string } | null> {
  const [corpo, sig] = state.split(".");
  if (!corpo || !sig || !iguais(sig, await assinar(corpo))) return null;
  try {
    const d = JSON.parse(new TextDecoder().decode(deB64url(corpo)));
    if (typeof d.v !== "string" || !/^https?:\/\//.test(d.v) || Date.now() - Number(d.t) > 15 * 60_000) return null;
    return d;
  } catch { return null; }
}

/** Endereço do painel + ?google=ok|erro, mantendo o #/planner/calendario. */
function voltarCom(voltar: string, resultado: string): string {
  const u = new URL(voltar);
  u.searchParams.set("google", resultado);
  return u.toString();
}
const redirecionar = (url: string) => new Response(null, { status: 302, headers: { Location: url } });

// ---------------------------------------------------------------------
// Tokens do Google
// ---------------------------------------------------------------------
async function pedirToken(params: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }),
  });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}

async function conexao() {
  const { data } = await db.from("google_conexao").select("*").eq("id", "main").maybeSingle();
  return data as null | { email: string | null; refresh_token: string; access_token: string | null; expira_em: string | null };
}

class Desconectado extends Error {}
/** A conexão é antiga (só a agenda principal): precisa conectar de novo pra ver todas. */
class FaltaPermissao extends Error {}

/** Token de acesso válido (renova sozinho com o refresh_token). */
async function tokenDeAcesso(): Promise<string> {
  const c = await conexao();
  if (!c) throw new Desconectado("A Google Agenda não está conectada.");
  if (c.access_token && c.expira_em && new Date(c.expira_em).getTime() - Date.now() > 60_000) return c.access_token;
  const r = await pedirToken({ grant_type: "refresh_token", refresh_token: c.refresh_token });
  if (!r.ok || !r.data.access_token) {
    if (r.data?.error === "invalid_grant") {
      // a autorização foi revogada ou expirou: precisa conectar de novo
      await db.from("google_conexao").delete().eq("id", "main");
      throw new Desconectado("A conexão com o Google expirou. Conecte de novo.");
    }
    throw new Error(r.data?.error_description || r.data?.error || "Não deu pra renovar o acesso ao Google.");
  }
  const expira = new Date(Date.now() + (Number(r.data.expires_in) || 3600) * 1000).toISOString();
  await db.from("google_conexao").update({ access_token: r.data.access_token, expira_em: expira, atualizado_em: new Date().toISOString() }).eq("id", "main");
  return r.data.access_token;
}

async function google(url: string, init: RequestInit = {}) {
  const token = await tokenDeAcesso();
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (r.status === 204) return { ok: true, data: null };
  const data = await r.json().catch(() => ({}));
  if (r.status === 403 && /insufficient|scope/i.test(JSON.stringify(data?.error ?? ""))) {
    throw new FaltaPermissao("Atualize a conexão com o Google pra ver todas as suas agendas.");
  }
  if (!r.ok) throw new Error(data?.error?.message || `Google respondeu ${r.status}`);
  return { ok: true, data };
}

// ---------------------------------------------------------------------
// Conversão: evento do Google <-> formato do painel
// ---------------------------------------------------------------------
function paraPainel(e: any, agenda: string) {
  const diaInteiro = !!e.start?.date;
  return {
    id: e.id,
    agenda,
    titulo: e.summary || "(sem título)",
    diaInteiro,
    inicio: diaInteiro ? e.start.date : e.start?.dateTime,
    fim: diaInteiro ? e.end?.date : e.end?.dateTime,
    local: e.location || "",
    descricao: e.description || "",
    cor: e.colorId || "",
    link: e.htmlLink || "",
  };
}

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/, RE_HORA = /^\d{2}:\d{2}$/;
function diaSeguinte(ymd: string): string {
  const [a, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Monta o corpo do Google a partir do formulário do painel. Devolve string se tiver erro. */
function paraGoogle(ev: any): Record<string, unknown> | string {
  const titulo = String(ev?.titulo ?? "").trim().slice(0, 300);
  if (!titulo) return "Dê um nome pro compromisso.";
  if (!RE_DATA.test(ev?.data ?? "")) return "Data inválida.";
  const corpo: Record<string, unknown> = {
    summary: titulo,
    location: String(ev.local ?? "").slice(0, 500),
    description: String(ev.descricao ?? "").slice(0, 5000),
  };
  // cor própria do compromisso: só mexe se o painel mandar (senão vale a cor da agenda)
  if ("cor" in (ev ?? {})) {
    const cor = String(ev.cor ?? "");
    corpo.colorId = /^(?:[1-9]|1[01])$/.test(cor) ? cor : null;
  }
  if (ev.diaInteiro) {
    const ate = RE_DATA.test(ev.dataFim ?? "") && ev.dataFim >= ev.data ? ev.dataFim : ev.data;
    corpo.start = { date: ev.data, dateTime: null, timeZone: null };
    corpo.end = { date: diaSeguinte(ate), dateTime: null, timeZone: null }; // no Google o fim do dia inteiro é exclusivo
  } else {
    if (!RE_HORA.test(ev.inicio ?? "") || !RE_HORA.test(ev.fim ?? "")) return "Horário inválido.";
    const dataFim = ev.fim <= ev.inicio ? diaSeguinte(ev.data) : ev.data; // termina depois da meia-noite
    corpo.start = { dateTime: `${ev.data}T${ev.inicio}:00`, timeZone: FUSO, date: null };
    corpo.end = { dateTime: `${dataFim}T${ev.fim}:00`, timeZone: FUSO, date: null };
  }
  return corpo;
}

// ---------------------------------------------------------------------
// Ações
// ---------------------------------------------------------------------
async function listarAgendas() {
  const r = await google(`${BASE}/users/me/calendarList?maxResults=250`);
  return (r.data?.items ?? [])
    .filter((c: any) => !c.deleted)
    .map((c: any) => ({
      id: c.id,
      nome: c.summaryOverride || c.summary || c.id,
      cor: c.backgroundColor || "#FF649D",
      principal: !!c.primary,
      editavel: c.accessRole === "owner" || c.accessRole === "writer",
      visivel: c.selected !== false,
    }))
    .sort((a: any, b: any) => (b.principal - a.principal) || a.nome.localeCompare(b.nome, "pt-BR"));
}

async function eventosDaAgenda(agenda: string, ini: Date, fim: Date) {
  const lista: unknown[] = [];
  let pagina = "";
  for (let i = 0; i < 5; i++) {
    const q = new URLSearchParams({
      timeMin: ini.toISOString(), timeMax: fim.toISOString(), singleEvents: "true", orderBy: "startTime",
      maxResults: "250", timeZone: FUSO,
    });
    if (pagina) q.set("pageToken", pagina);
    const r = await google(`${eventosDe(agenda)}?${q}`);
    for (const e of r.data?.items ?? []) if (e.status !== "cancelled") lista.push(paraPainel(e, agenda));
    pagina = r.data?.nextPageToken ?? "";
    if (!pagina) break;
  }
  return lista;
}

async function acaoEventos(de: string, ate: string, pedidas: unknown) {
  const ini = new Date(de), fim = new Date(ate);
  if (isNaN(+ini) || isNaN(+fim) || fim <= ini || +fim - +ini > 70 * 864e5) return json({ erro: "Período inválido." }, 400);
  let ids: string[] = Array.isArray(pedidas) ? pedidas.map(String).filter(Boolean).slice(0, 30) : [];
  if (!ids.length) ids = (await listarAgendas()).map((a: any) => a.id).slice(0, 30);
  const resultados = await Promise.allSettled(ids.map((id) => eventosDaAgenda(id, ini, fim)));
  const falta = resultados.find((r) => r.status === "rejected" && r.reason instanceof FaltaPermissao);
  if (falta) throw (falta as PromiseRejectedResult).reason;
  const eventos = resultados.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const falhas = resultados.filter((r) => r.status === "rejected").length;
  return json({ eventos, falhas });
}

async function acaoSalvar(ev: any) {
  const corpo = paraGoogle(ev);
  if (typeof corpo === "string") return json({ erro: corpo }, 400);
  const id = String(ev?.id ?? "");
  const agenda = String(ev?.agenda || "primary");
  const original = String(ev?.agendaOriginal || agenda);
  if (!id) {
    // POST: os nulls saem (no PATCH eles servem pra limpar campo, ex.: virou "dia todo")
    const r = await google(eventosDe(agenda), { method: "POST", body: JSON.stringify(corpo, (_k, v) => (v === null ? undefined : v)) });
    return json({ ok: true, evento: paraPainel(r.data, agenda) });
  }
  let r = await google(`${eventosDe(original)}/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(corpo) });
  if (original !== agenda) {
    // mudou de categoria: move o compromisso pra outra agenda
    r = await google(`${eventosDe(original)}/${encodeURIComponent(id)}/move?destination=${encodeURIComponent(agenda)}`, { method: "POST" });
  }
  return json({ ok: true, evento: paraPainel(r.data, agenda) });
}

async function acaoApagar(id: string, agenda: string) {
  if (!id) return json({ erro: "Sem id." }, 400);
  await google(`${eventosDe(agenda)}/${encodeURIComponent(id)}`, { method: "DELETE" });
  return json({ ok: true });
}

async function acaoDesconectar() {
  const c = await conexao();
  if (c?.refresh_token) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(c.refresh_token)}`, { method: "POST" }).catch(() => null);
  }
  await db.from("google_conexao").delete().eq("id", "main");
  return json({ ok: true });
}

/** Volta do Google com ?code=... : troca pelo token e guarda. */
async function retornoDoGoogle(url: URL): Promise<Response> {
  const st = await lerState(url.searchParams.get("state") ?? "");
  if (!st) return new Response("Link de conexão inválido ou vencido. Volte ao painel e clique em Conectar de novo.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const code = url.searchParams.get("code");
  if (!code) return redirecionar(voltarCom(st.v, "cancelado"));

  const r = await pedirToken({ grant_type: "authorization_code", code, redirect_uri: REDIRECT });
  if (!r.ok || !r.data.refresh_token) {
    console.error("google token", r.data?.error, r.data?.error_description);
    return redirecionar(voltarCom(st.v, "erro"));
  }
  // o e-mail vem dentro do id_token (que acabou de chegar direto do Google, por HTTPS)
  let email: string | null = null;
  try { email = JSON.parse(new TextDecoder().decode(deB64url(String(r.data.id_token).split(".")[1]))).email ?? null; } catch { /* sem e-mail */ }

  const { error } = await db.from("google_conexao").upsert({
    id: "main", email, refresh_token: r.data.refresh_token, access_token: r.data.access_token,
    expira_em: new Date(Date.now() + (Number(r.data.expires_in) || 3600) * 1000).toISOString(),
    atualizado_em: new Date().toISOString(),
  });
  if (error) { console.error("google_conexao", error.message); return redirecionar(voltarCom(st.v, "erro")); }
  return redirecionar(voltarCom(st.v, "ok"));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  if (req.method === "GET") {
    const url = new URL(req.url);
    if (!configurado() || !url.searchParams.has("state")) return new Response("ok");
    return retornoDoGoogle(url);
  }

  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);
  let corpo: any = {};
  try { corpo = await req.json(); } catch { /* sem corpo */ }

  try {
    switch (corpo.acao) {
      case "status": {
        if (!configurado()) return json({ configurado: false, conectado: false });
        const c = await conexao();
        return json({ configurado: true, conectado: !!c, email: c?.email ?? null });
      }
      case "conectar": {
        if (!configurado()) return json({ erro: "Faltam os segredos GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET." }, 400);
        const voltar = String(corpo.voltar ?? "");
        if (!/^https?:\/\//.test(voltar)) return json({ erro: "Endereço de volta inválido." }, 400);
        const q = new URLSearchParams({
          client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: "code", scope: ESCOPOS,
          access_type: "offline", prompt: "consent", include_granted_scopes: "true", state: await criarState(voltar),
        });
        return json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` });
      }
      case "desconectar": return await acaoDesconectar();
      case "agendas": return json({ agendas: await listarAgendas() });
      case "eventos": return await acaoEventos(String(corpo.de ?? ""), String(corpo.ate ?? ""), corpo.agendas);
      case "salvar": return await acaoSalvar(corpo.evento);
      case "apagar": return await acaoApagar(String(corpo.id ?? ""), String(corpo.agenda || "primary"));
      default: return json({ erro: "Ação desconhecida." }, 400);
    }
  } catch (e) {
    if (e instanceof Desconectado) return json({ erro: e.message, desconectado: true });
    if (e instanceof FaltaPermissao) return json({ erro: e.message, reconectar: true });
    console.error("google-agenda", e);
    return json({ erro: String((e as Error)?.message ?? e) });
  }
});
