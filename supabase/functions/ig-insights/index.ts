// =====================================================================
// ig-insights: MÉTRICAS pro dashboard (seguidores, novos por dia, alcance).
// Só pra quem está logado no painel.
// =====================================================================
import { conta, CORS, exigeAdmin, graph, json, motivoPt } from "../_shared/ig.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);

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

  return json({
    conectado: true,
    conta: { username: perfil.data.username, seguidores: perfil.data.followers_count ?? 0, posts: perfil.data.media_count ?? 0 },
    novos_seguidores: novos,
    alcance,
  });
});
