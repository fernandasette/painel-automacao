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

  let modo = "", dias = 30;
  try {
    const corpo = await req.json();
    modo = String(corpo?.modo ?? "");
    dias = Number(corpo?.dias) === 7 ? 7 : 30;
  } catch (_) { /* sem corpo */ }

  const perfil = await graph(`/${conta()}`, { params: { fields: "username,followers_count,media_count" } });
  if (!perfil.ok) return json({ conectado: false, erro: motivoPt(perfil.error) });
  if (modo === "alcance") return json({ conectado: true, username: perfil.data.username, ...(await dadosAlcance(dias)) });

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

/**
 * Planner > Hoje: alcance dos últimos 7 ou 30 dias.
 *  - serie: alcance por dia (contas únicas de cada dia)
 *  - total: contas únicas no período inteiro (não é a soma dos dias)
 *  - posts: publicações do período, cada uma com o próprio alcance
 */
async function dadosAlcance(dias: number) {
  const ate = Math.floor(Date.now() / 1000);
  const desde = ate - dias * 86400 + 60; // a API aceita no máximo 30 dias
  const periodo = { period: "day", since: String(desde), until: String(ate) };

  const [rSerie, rTotal, rMidia] = await Promise.all([
    graph(`/${conta()}/insights`, { params: { metric: "reach", ...periodo } }),
    graph(`/${conta()}/insights`, { params: { metric: "reach", metric_type: "total_value", ...periodo } }),
    graph(`/${conta()}/media`, { params: { fields: "id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp", limit: "40" } }),
  ]);

  const serie = (rSerie.ok ? rSerie.data?.data?.[0]?.values ?? [] : [])
    .map((v: any) => ({ dia: String(v.end_time).slice(0, 10), valor: Number(v.value) || 0 }));
  const t = rTotal.ok ? rTotal.data?.data?.[0]?.total_value?.value : undefined;
  const total = typeof t === "number" ? t : serie.reduce((s: number, x: any) => s + x.valor, 0);

  const limite = Date.now() - dias * 864e5;
  const doPeriodo = (rMidia.ok ? rMidia.data?.data ?? [] : []).filter((m: any) => new Date(m.timestamp).getTime() >= limite);
  // alcance de cada post (no máximo 15 chamadas, as mais recentes)
  const alcances = await Promise.all(doPeriodo.slice(0, 15).map(async (m: any) => {
    const r = await graph(`/${m.id}/insights`, { params: { metric: "reach" } });
    if (!r.ok) return null;
    const d = r.data?.data?.[0];
    const v = d?.values?.[0]?.value ?? d?.total_value?.value;
    return typeof v === "number" ? v : null;
  }));
  const posts = doPeriodo.map((m: any, i: number) => ({
    id: m.id,
    tipo: m.media_product_type === "REELS" ? "Reels" : m.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : m.media_type === "VIDEO" ? "Vídeo" : "Foto",
    legenda: (m.caption ?? "").slice(0, 90),
    miniatura: m.thumbnail_url ?? m.media_url ?? "",
    link: m.permalink,
    data: m.timestamp,
    alcance: i < alcances.length ? alcances[i] : null,
  }));

  const avisos = [rSerie, rTotal, rMidia].filter((r) => !r.ok).map((r) => motivoPt(r.error));
  return { dias, serie, total, posts, avisos };
}
