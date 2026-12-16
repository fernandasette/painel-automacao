// =====================================================================
// ig-media: lista os POSTS da conta (com miniatura) pro seletor do editor.
// Só pra quem está logado no painel.
//  - sem corpo: os 30 posts mais recentes
//  - corpo { ids: [...] }: esses posts específicos (ex.: escolhidos e antigos)
// =====================================================================
import { conta, CORS, exigeAdmin, graph, json, motivoPt } from "../_shared/ig.ts";

const CAMPOS = "id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp";

const formatar = (m: any) => ({
  id: m.id,
  legenda: (m.caption ?? "").slice(0, 120),
  tipo: m.media_product_type === "REELS" ? "Reels" : m.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : m.media_type === "VIDEO" ? "Vídeo" : "Foto",
  miniatura: m.thumbnail_url ?? m.media_url ?? "",
  link: m.permalink,
  data: m.timestamp,
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);

  let ids: string[] = [];
  try {
    const corpo = await req.json();
    if (Array.isArray(corpo?.ids)) ids = corpo.ids.map(String).filter((s: string) => /^\d+$/.test(s)).slice(0, 50);
  } catch { /* sem corpo */ }

  if (ids.length) {
    const rs = await Promise.all(ids.map((id) => graph(`/${id}`, { params: { fields: CAMPOS } })));
    const posts = rs.filter((r) => r.ok && r.data?.id).map((r) => formatar(r.data));
    return json({ conectado: true, posts });
  }

  const r = await graph(`/${conta()}/media`, { params: { fields: CAMPOS, limit: "30" } });
  if (!r.ok) return json({ conectado: false, erro: motivoPt(r.error), posts: [] });
  return json({ conectado: true, posts: (r.data?.data ?? []).map(formatar) });
});
