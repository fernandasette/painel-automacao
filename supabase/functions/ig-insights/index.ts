// =====================================================================
// ig-insights: MÉTRICAS pro dashboard (seguidores, novos por dia, alcance).
// Só pra quem está logado no painel.
//
// Corpo { periodo: 7 | 15 | 30 }: novos seguidores e alcance por dia nesse período (padrão 15).
// Com o corpo { modo: "portfolio" } devolve também, pro portfólio:
//  - totais dos últimos 30 dias (alcance, visualizações, interações, contas engajadas)
//  - público dos seguidores (gênero, idade e cidades)
// Cada parte é opcional: se a API recusar uma, as outras continuam.
//
// Com { modo: "ideias" } devolve, pra página Ideias ("O que gravar"):
//  - os posts dos últimos 90 dias com alcance, salvamentos e compartilhamentos
//  - as PERGUNTAS dos comentários dos posts recentes (só o texto, sem quem
//    comentou, e sem as respostas da própria conta)
// =====================================================================
import { conta, CORS, exigeAdmin, graph, json, motivoPt } from "../_shared/ig.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);

  let modo = "", dias = 30, periodo = 15;
  try {
    const corpo = await req.json();
    modo = String(corpo?.modo ?? "");
    dias = Number(corpo?.dias) === 7 ? 7 : 30;
    // período da página Métricas: 7, 15 ou 30 dias (a API vai até 30)
    if ([7, 15, 30].includes(Number(corpo?.periodo))) periodo = Number(corpo.periodo);
  } catch (_) { /* sem corpo */ }

  const perfil = await graph(`/${conta()}`, { params: { fields: "username,followers_count,media_count" } });
  if (!perfil.ok) return json({ conectado: false, erro: motivoPt(perfil.error) });
  if (modo === "alcance") return json({ conectado: true, username: perfil.data.username, ...(await dadosAlcance(dias)) });
  if (modo === "ideias") return json({ conectado: true, username: perfil.data.username, ...(await dadosIdeias(perfil.data.username)) });

  const ate = Math.floor(Date.now() / 1000);
  const desde = ate - periodo * 86400 + (periodo === 30 ? 60 : 0);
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
    periodo,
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

// ---------------------------------------------------------------------
// Ideias: o que deu certo e o que o público pergunta
// ---------------------------------------------------------------------
const RE_PERGUNTA = /\?|^(qual|quais|onde|aonde|como|quanto|quantos|quantas|quando|que|o que|tem|vc|voce|você|vcs|me passa|manda|link)\b/i;

async function dadosIdeias(usuario: string) {
  const rMidia = await graph(`/${conta()}/media`, {
    params: { fields: "id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count", limit: "50" },
  });
  if (!rMidia.ok) return { posts: [], perguntas: [], avisos: [motivoPt(rMidia.error)] };
  const limite = Date.now() - 90 * 864e5;
  const midias = (rMidia.data?.data ?? []).filter((m: any) => new Date(m.timestamp).getTime() >= limite);

  // números de cada post (no máximo 25 chamadas)
  const numeros = await Promise.all(midias.slice(0, 25).map(async (m: any) => {
    let r = await graph(`/${m.id}/insights`, { params: { metric: "reach,saved,shares" } });
    if (!r.ok) r = await graph(`/${m.id}/insights`, { params: { metric: "reach" } });
    if (!r.ok) return {};
    const o: Record<string, number> = {};
    for (const d of r.data?.data ?? []) {
      const v = d?.values?.[0]?.value ?? d?.total_value?.value;
      if (typeof v === "number") o[d.name] = v;
    }
    return o;
  }));
  const posts = midias.map((m: any, i: number) => {
    const n: Record<string, number> = numeros[i] ?? {};
    return {
      id: m.id,
      tipo: m.media_product_type === "REELS" ? "Reels" : m.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : m.media_type === "VIDEO" ? "Reels" : "Foto",
      legenda: (m.caption ?? "").slice(0, 200),
      link: m.permalink,
      data: m.timestamp,
      curtidas: m.like_count ?? null,
      comentarios: m.comments_count ?? null,
      alcance: n.reach ?? null,
      salvos: n.saved ?? null,
      compart: n.shares ?? null,
    };
  });

  // perguntas nos comentários dos 15 posts mais recentes que têm comentário
  const comComentario = midias.filter((m: any) => (m.comments_count ?? 0) > 0).slice(0, 15);
  let falhouComentarios = false;
  const listas = await Promise.all(comComentario.map(async (m: any) => {
    const r = await graph(`/${m.id}/comments`, { params: { fields: "text,timestamp,username,like_count", limit: "50" } });
    if (!r.ok) { falhouComentarios = true; return []; }
    return (r.data?.data ?? [])
      .filter((c: any) => c.username !== usuario && RE_PERGUNTA.test(String(c.text ?? "").trim()))
      .map((c: any) => ({ texto: String(c.text).slice(0, 200), post: m.id, data: c.timestamp, curtidas: c.like_count ?? 0 }));
  }));
  const perguntas = listas.flat();

  const avisos: string[] = [];
  if (falhouComentarios && !perguntas.length) avisos.push("Não consegui ler os comentários dos posts.");
  return { posts, perguntas, avisos };
}
