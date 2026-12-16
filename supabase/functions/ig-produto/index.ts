// =====================================================================
// ig-produto: busca a FOTO (e o nome) dos produtos pelos links, pro carrossel.
// Funciona com Mercado Livre e Amazon (a página traz a foto).
// Shopee não entrega a foto pra leitura automática: lá a foto é colada à mão.
// Só pra quem está logado no painel.
// =====================================================================
import { CORS, exigeAdmin, json } from "../_shared/ig.ts";

const NAVEGADOR = {
  "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  "Accept-Language": "pt-BR,pt;q=0.9",
};

const meta = (h: string, prop: string) =>
  (h.match(new RegExp(`property="${prop}"\\s+content="([^"]+)"`, "i")) ?? h.match(new RegExp(`content="([^"]+)"\\s+property="${prop}"`, "i")) ?? [])[1];
const DESKTOP = { ...NAVEGADOR, "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" };
/** Foto do Mercado Livre vem em .webp: a versão -F.jpg é a mesma foto em JPG (o Instagram aceita melhor). */
const emJpg = (u?: string) => (u && /mlstatic\.com/.test(u) ? u.replace(/-[A-Z]\.webp$/i, "-F.jpg") : u);
const desfaz = (s?: string) => s?.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');

async function ler(link: string): Promise<{ link: string; foto?: string; titulo?: string }> {
  if (!/meli\.la|mercadoli[bv]re|amazon|amzn/i.test(link)) return { link };
  try {
    let r = await fetch(link, { headers: /amazon|amzn/i.test(link) ? DESKTOP : NAVEGADOR, redirect: "follow", signal: AbortSignal.timeout(12000) });
    let h = await r.text();
    // link.amazon / amzlinks: a página só redireciona por script
    const js = h.match(/location\.replace\("([^"]+)"\)/);
    if (js && /amazon\./i.test(js[1])) {
      r = await fetch(js[1], { headers: DESKTOP, redirect: "follow", signal: AbortSignal.timeout(12000) });
      h = await r.text();
    }
    let foto = meta(h, "og:image");
    if (!foto || /amazon/i.test(r.url)) foto = (h.match(/"hiRes":"(https:[^"]+)"/) ?? h.match(/id="landingImage"[^>]+src="(https:[^"]+)"/) ?? [])[1] ?? foto;
    const titulo = meta(h, "og:title") ?? (h.match(/<title[^>]*>([^<]+)/) ?? [])[1];
    // foto genérica da loja não serve
    if (foto && (/homepagefe|logo|sprite/i.test(foto) || !/^https:\/\//.test(foto))) foto = undefined;
    return { link, foto: emJpg(desfaz(foto)), titulo: desfaz(titulo)?.trim() };
  } catch {
    return { link };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);
  const corpo = await req.json().catch(() => ({}));
  const links: string[] = (Array.isArray(corpo?.links) ? corpo.links : []).map(String).filter((u: string) => /^https:\/\//i.test(u)).slice(0, 40);
  const itens = [];
  for (let i = 0; i < links.length; i += 5) itens.push(...(await Promise.all(links.slice(i, i + 5).map(ler))));
  return json({ itens });
});
