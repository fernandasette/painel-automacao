// =====================================================================
// ig-insights: MÉTRICAS pro dashboard (seguidores, novos por dia, alcance).
// Só pra quem está logado no painel.
//
// Com o corpo { modo: "portfolio" } devolve também, pro portfólio:
//  - totais dos últimos 30 dias (alcance, visualizações, interações, contas engajadas)
//  - público dos seguidores (gênero, idade e cidades)
// Cada parte é opcional: se a API recusar uma, as outras continuam.
// =====================================================================
import { conta, CORS, exigeAdmin, graph, json, motivoPt } from "../_shared/ig.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);

  let modo = "";
  try { modo = String((await req.json())?.modo ?? ""); } catch (_) { /* sem corpo */ }

  const perfil = await graph(`/${conta()}`, { params: { fields: "username,followers_count,media_count" } });
  if (!perfil.ok) return json({ conectado: false, erro: motivoPt(perfil.error) });

  const ate = Math.floor(Date.now() / 1000);
  const desde = ate - 15 * 86400;
  const serie = async (metric: string) => {
    const r = await graph(`/${conta()}/insights`, { params: { metric, period: "day", since: String(desde), until: String(ate) } });
    if (!r.ok) return [];
    const valores = r.data?.data?.[0]?.values ?? [];
    return valores.map((v: any) => ({ dia: String(v.end_time).slice(0, 10), valor: Number(v.value) || 0 }));
  };
  const [novos, alcance] = await Promise.all([serie("follower_count"), serie("reach")]);

  const resposta: Record<string, unknown> = {
    conectado: true,
    conta: { username: perfil.data.username, seguidores: perfil.data.followers_count ?? 0, posts: perfil.data.media_count ?? 0 },
    novos_seguidores: novos,
    alcance,
  };
  if (modo === "portfolio") resposta.portfolio = await dadosPortfolio();
  return json(resposta);
});

/** Totais de 30 dias + público dos seguidores. */
async function dadosPortfolio() {
  const ate = Math.floor(Date.now() / 1000);
  const desde = ate - 30 * 86400 + 60; // a API aceita no máximo 30 dias
  const totais: Record<string, number> = {};
  const avisos: string[] = [];

  // uma métrica por vez: se uma não existir nessa conta, as outras seguem
  for (const metric of ["reach", "views", "total_interactions", "accounts_engaged"]) {
    const r = await graph(`/${conta()}/insights`, {
      params: { metric, period: "day", metric_type: "total_value", since: String(desde), until: String(ate) },
    });
    if (!r.ok) { avisos.push(`${metric}: ${r.error?.message ?? "erro"}`); continue; }
    const v = r.data?.data?.[0]?.total_value?.value;
    if (typeof v === "number") totais[metric] = v;
  }

  const publico = async (breakdown: string) => {
    const base = { metric: "follower_demographics", period: "lifetime", metric_type: "total_value", breakdown };
    let r = await graph(`/${conta()}/insights`, { params: base });
    if (!r.ok) r = await graph(`/${conta()}/insights`, { params: { ...base, timeframe: "this_month" } });
    if (!r.ok) { avisos.push(`público (${breakdown}): ${r.error?.message ?? "erro"}`); return []; }
    const res = r.data?.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? [];
    return res.map((x: any) => ({ chave: String(x.dimension_values?.[0] ?? ""), valor: Number(x.value) || 0 }));
  };
  const [genero, idade, cidade] = await Promise.all([publico("gender"), publico("age"), publico("city")]);

  return { dias: 30, totais, genero, idade, cidade, avisos };
}
