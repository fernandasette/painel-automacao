// =====================================================================
// ig-media: lista os POSTS da conta (com miniatura) pro seletor do editor.
// Só pra quem está logado no painel.
// =====================================================================
import { conta, CORS, exigeAdmin, graph, json, motivoPt } from "../_shared/ig.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);

  const r = await graph(`/${conta()}/media`, {
    params: { fields: "id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp", limit: "30" },
  });
  if (!r.ok) return json({ conectado: false, erro: motivoPt(r.error), posts: [] });

  const posts = (r.data?.data ?? []).map((m: any) => ({
    id: m.id,
    legenda: (m.caption ?? "").slice(0, 120),
    tipo: m.media_product_type === "REELS" ? "Reels" : m.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : m.media_type === "VIDEO" ? "Vídeo" : "Foto",
    miniatura: m.thumbnail_url ?? m.media_url ?? "",
    link: m.permalink,
    data: m.timestamp,
  }));
  return json({ conectado: true, posts });
});
