// =====================================================================
// tiktok: liga o painel ao TikTok (só leitura: perfil e vídeos públicos).
//
// É PÚBLICA (verify_jwt = false) por causa de um único caso: o TikTok
// devolve a pessoa pra cá (GET ?code=...&state=...) depois que ela autoriza.
// Esse retorno é protegido pelo "state" assinado (HMAC) e com validade.
// Todo o resto (POST) exige o login do painel (exigeAdmin).
//
// POST { acao }:
//   status                 -> { configurado, conectado, nome }
//   conectar   { voltar }  -> { url }   (link de autorização do TikTok)
//   desconectar            -> { ok }
//   metricas               -> { perfil, videos, historico }
//
// Segredos: TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET.
// Tabelas:  public.tiktok_conexao, public.tiktok_historico (sql/10_tiktok.sql).
// =====================================================================
import { CORS, db, env, exigeAdmin, iguais, json } from "../_shared/ig.ts";

const CLIENT_KEY = env("TIKTOK_CLIENT_KEY");
const CLIENT_SECRET = env("TIKTOK_CLIENT_SECRET");
const ESCOPOS = "user.info.basic,user.info.stats,video.list";
const REDIRECT = `${env("SUPABASE_URL")}/functions/v1/tiktok`;
const API = "https://open.tiktokapis.com/v2";
const configurado = () => !!CLIENT_KEY && !!CLIENT_SECRET;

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
function voltarCom(voltar: string, resultado: string): string {
  const u = new URL(voltar);
  u.searchParams.set("tiktok", resultado);
  return u.toString();
}
const redirecionar = (url: string) => new Response(null, { status: 302, headers: { Location: url } });

// ---------------------------------------------------------------------
// Tokens (o de acesso vale 2 h; o de renovação troca a cada renovação)
// ---------------------------------------------------------------------
async function pedirToken(params: Record<string, string>) {
  const r = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: new URLSearchParams({ client_key: CLIENT_KEY, client_secret: CLIENT_SECRET, ...params }),
  });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}

type Conexao = { nome: string | null; refresh_token: string; access_token: string | null; expira_em: string | null };
async function conexao(): Promise<Conexao | null> {
  const { data } = await db.from("tiktok_conexao").select("*").eq("id", "main").maybeSingle();
  return data as Conexao | null;
}

class Desconectado extends Error {}

async function guardarTokens(d: any, extra: Record<string, unknown> = {}) {
  const agora = Date.now();
  return db.from("tiktok_conexao").upsert({
    id: "main",
    open_id: d.open_id ?? null,
    refresh_token: d.refresh_token,
    access_token: d.access_token,
    expira_em: new Date(agora + (Number(d.expires_in) || 7200) * 1000).toISOString(),
    refresh_expira_em: new Date(agora + (Number(d.refresh_expires_in) || 180 * 86400) * 1000).toISOString(),
    atualizado_em: new Date(agora).toISOString(),
    ...extra,
  });
}

async function tokenDeAcesso(): Promise<string> {
  const c = await conexao();
  if (!c) throw new Desconectado("O TikTok não está conectado.");
  if (c.access_token && c.expira_em && new Date(c.expira_em).getTime() - Date.now() > 120_000) return c.access_token;
  const r = await pedirToken({ grant_type: "refresh_token", refresh_token: c.refresh_token });
  if (!r.ok || !r.data.access_token) {
    if (r.data?.error === "invalid_grant") {
      await db.from("tiktok_conexao").delete().eq("id", "main");
      throw new Desconectado("A conexão com o TikTok expirou. Conecte de novo.");
    }
    throw new Error(r.data?.error_description || r.data?.error || "Não deu pra renovar o acesso ao TikTok.");
  }
  await guardarTokens(r.data, { nome: c.nome });
  return r.data.access_token;
}

async function tiktok(caminho: string, init: RequestInit = {}) {
  const token = await tokenDeAcesso();
  const r = await fetch(`${API}${caminho}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  const data = await r.json().catch(() => ({}));
  const codigo = data?.error?.code;
  if (!r.ok || (codigo && codigo !== "ok")) {
    if (codigo === "access_token_invalid") throw new Desconectado("A conexão com o TikTok expirou. Conecte de novo.");
    if (codigo === "scope_not_authorized") throw new Desconectado("Falta permissão: conecte o TikTok de novo e aceite tudo.");
    throw new Error(data?.error?.message || `TikTok respondeu ${r.status}`);
  }
  return data?.data ?? {};
}

// ---------------------------------------------------------------------
// Ações
// ---------------------------------------------------------------------
const CAMPOS_PERFIL = "open_id,display_name,avatar_url,follower_count,following_count,likes_count,video_count";
const CAMPOS_VIDEO = "id,title,video_description,create_time,cover_image_url,share_url,duration,view_count,like_count,comment_count,share_count";

async function acaoMetricas() {
  const u = (await tiktok(`/user/info/?fields=${CAMPOS_PERFIL}`)).user ?? {};
  const perfil = {
    nome: u.display_name ?? "", avatar: u.avatar_url ?? "",
    seguidores: u.follower_count ?? null, seguindo: u.following_count ?? null,
    curtidas: u.likes_count ?? null, videos: u.video_count ?? null,
  };

  // até 60 vídeos mais recentes (3 páginas de 20)
  const videos: unknown[] = [];
  let cursor: number | undefined;
  for (let i = 0; i < 3; i++) {
    const d = await tiktok(`/video/list/?fields=${CAMPOS_VIDEO}`, { method: "POST", body: JSON.stringify(cursor ? { max_count: 20, cursor } : { max_count: 20 }) });
    for (const v of d.videos ?? []) {
      videos.push({
        id: v.id, titulo: String(v.title || v.video_description || "").slice(0, 150),
        data: v.create_time ? new Date(Number(v.create_time) * 1000).toISOString() : null,
        capa: v.cover_image_url ?? "", link: v.share_url ?? "", duracao: v.duration ?? null,
        views: v.view_count ?? 0, curtidas: v.like_count ?? 0, comentarios: v.comment_count ?? 0, compart: v.share_count ?? 0,
      });
    }
    if (!d.has_more || !d.cursor) break;
    cursor = d.cursor;
  }

  // guarda o número do dia pra mostrar a evolução (o TikTok só dá o de hoje)
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  if (typeof perfil.seguidores === "number") {
    await db.from("tiktok_historico").upsert({ dia: hoje, seguidores: perfil.seguidores, curtidas: perfil.curtidas ?? 0, videos: perfil.videos ?? 0 });
  }
  const { data: historico } = await db.from("tiktok_historico").select("dia,seguidores,curtidas,videos").order("dia", { ascending: false }).limit(120);
  if (perfil.nome) await db.from("tiktok_conexao").update({ nome: perfil.nome }).eq("id", "main");

  return json({ perfil, videos, historico: (historico ?? []).reverse() });
}

async function acaoDesconectar() {
  const c = await conexao();
  if (c?.access_token) {
    await fetch(`${API}/oauth/revoke/`, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_key: CLIENT_KEY, client_secret: CLIENT_SECRET, token: c.access_token }),
    }).catch(() => null);
  }
  await db.from("tiktok_conexao").delete().eq("id", "main");
  return json({ ok: true });
}

/** Volta do TikTok com ?code=... : troca pelo token e guarda. */
async function retornoDoTikTok(url: URL): Promise<Response> {
  const st = await lerState(url.searchParams.get("state") ?? "");
  if (!st) return new Response("Link de conexão inválido ou vencido. Volte ao painel e clique em Conectar de novo.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const code = url.searchParams.get("code");
  if (!code) return redirecionar(voltarCom(st.v, "cancelado"));
  const r = await pedirToken({ grant_type: "authorization_code", code, redirect_uri: REDIRECT });
  if (!r.ok || !r.data.refresh_token) {
    console.error("tiktok token", r.data?.error, r.data?.error_description);
    return redirecionar(voltarCom(st.v, "erro"));
  }
  const { error } = await guardarTokens(r.data, { nome: null });
  if (error) { console.error("tiktok_conexao", error.message); return redirecionar(voltarCom(st.v, "erro")); }
  return redirecionar(voltarCom(st.v, "ok"));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  if (req.method === "GET") {
    const url = new URL(req.url);
    if (!configurado() || !url.searchParams.has("state")) return new Response("ok");
    return retornoDoTikTok(url);
  }

  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);
  let corpo: any = {};
  try { corpo = await req.json(); } catch { /* sem corpo */ }

  try {
    switch (corpo.acao) {
      case "status": {
        if (!configurado()) return json({ configurado: false, conectado: false });
        const c = await conexao();
        return json({ configurado: true, conectado: !!c, nome: c?.nome ?? null });
      }
      case "conectar": {
        if (!configurado()) return json({ erro: "Faltam os segredos TIKTOK_CLIENT_KEY e TIKTOK_CLIENT_SECRET." }, 400);
        const voltar = String(corpo.voltar ?? "");
        if (!/^https?:\/\//.test(voltar)) return json({ erro: "Endereço de volta inválido." }, 400);
        const q = new URLSearchParams({ client_key: CLIENT_KEY, scope: ESCOPOS, response_type: "code", redirect_uri: REDIRECT, state: await criarState(voltar) });
        return json({ url: `https://www.tiktok.com/v2/auth/authorize/?${q}` });
      }
      case "desconectar": return await acaoDesconectar();
      case "metricas": return await acaoMetricas();
      default: return json({ erro: "Ação desconhecida." }, 400);
    }
  } catch (e) {
    if (e instanceof Desconectado) return json({ erro: e.message, desconectado: true });
    console.error("tiktok", e);
    return json({ erro: String((e as Error)?.message ?? e) });
  }
});
