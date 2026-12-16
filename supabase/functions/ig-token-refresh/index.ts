// =====================================================================
// ig-token-refresh: RENOVA O TOKEN (pg_cron 1x por semana).
// Token vencido é a causa nº 1 de "a automação parou do nada".
//  - IGAA: graph.instagram.com/refresh_access_token (SEM versão no caminho)
//  - EAA:  graph.facebook.com/vXX/oauth/access_token (fb_exchange_token)
// Se falhar, NÃO apaga o token que funciona: só grava o erro.
// Aceita o robô (x-sched-key) OU a pessoa logada no painel ("Verificar agora").
// Publicar com: supabase functions deploy ig-token-refresh --no-verify-jwt
// =====================================================================
import { API_VERSION, CORS, db, env, exigeAdmin, exigeSched, getToken, json, limparCacheToken } from "../_shared/ig.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!exigeSched(req) && !(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);

  const atual = await getToken();
  if (!atual) return salvar({ last_ok: false, last_error: "Sem token configurado (IG_ACCESS_TOKEN)." });

  try {
    let novo = "", expiraEm: number | null = null;

    if (atual.startsWith("EAA")) {
      const u = new URL(`https://graph.facebook.com/${API_VERSION}/oauth/access_token`);
      u.searchParams.set("grant_type", "fb_exchange_token");
      u.searchParams.set("client_id", env("APP_ID"));
      u.searchParams.set("client_secret", env("APP_SECRET"));
      u.searchParams.set("fb_exchange_token", atual);
      const d = await (await fetch(u)).json();
      if (d.error) throw new Error(d.error.message);
      novo = d.access_token;
      expiraEm = d.expires_in ?? null;
      if (!expiraEm) {
        // sem validade na resposta: pergunta pro debug_token
        const dbg = new URL(`https://graph.facebook.com/${API_VERSION}/debug_token`);
        dbg.searchParams.set("input_token", novo);
        dbg.searchParams.set("access_token", `${env("APP_ID")}|${env("APP_SECRET")}`);
        const info = await (await fetch(dbg)).json();
        const exp = info?.data?.expires_at;
        if (exp) expiraEm = exp - Math.floor(Date.now() / 1000);
        if (exp === 0) expiraEm = null; // 0 = não vence
      }
    } else {
      const u = new URL("https://graph.instagram.com/refresh_access_token");
      u.searchParams.set("grant_type", "ig_refresh_token");
      u.searchParams.set("access_token", atual);
      const d = await (await fetch(u)).json();
      if (d.error) throw new Error(d.error.message);
      novo = d.access_token;
      expiraEm = d.expires_in ?? null;
    }

    if (!novo) throw new Error("O Meta não devolveu um token novo.");
    limparCacheToken();
    return salvar({
      token: novo, last_ok: true, last_error: null, last_refreshed_at: new Date().toISOString(),
      expires_at: expiraEm ? new Date(Date.now() + expiraEm * 1000).toISOString() : null,
    });
  } catch (e) {
    // mantém o token atual; o painel avisa em amarelo perto de vencer
    return salvar({ last_ok: false, last_error: "Falha ao renovar: " + (e as Error).message });
  }
});

async function salvar(campos: Record<string, unknown>) {
  await db.from("ig_token_status").upsert({ id: "main", ...campos, updated_at: new Date().toISOString() });
  const { token: _t, ...semToken } = campos; // nunca devolve o token
  return json({ ok: campos.last_ok, ...semToken });
}
