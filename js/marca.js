// =====================================================================
// marca.js: a identidade da criadora num lugar só (chave marca_v1,
// sincronizada pelo js/nuvem.js).
//  - cores editáveis da paleta
//  - fontes dos títulos e do texto (as do painel ou uma fonte enviada)
//  - o prompt da marca se atualiza sozinho quando as cores/fontes mudam
// Usado pela página Marca e pelo Carrossel Studio.
//
// window.Marca = { dados, salvar, cores, paletaCarrossel, fontes, fontesDisponiveis,
//                  carregarFontes, enviarFonte, apagarFonte, atualizarPrompt, PROMPT_PADRAO, corTexto }
// =====================================================================
(function () {
  "use strict";

  const CHAVE = "marca_v1";
  const CORES_PADRAO = [
    ["Rosa vivo", "#E0457F"], ["Rosa claro", "#FF649D"], ["Manteiga", "#FCE96A"], ["Creme", "#FBF2EB"],
    ["Pêssego", "#F9DCCB"], ["Sálvia", "#DDE7CF"], ["Tinta", "#231F20"],
  ];
  // fontes que o painel já carrega (Google Fonts no index.html)
  const FONTES_PAINEL = ["Fraunces", "Outfit", "Bricolage Grotesque", "Caveat", "Space Mono"];
  const FONTE_PADRAO = { titulo: "Fraunces", texto: "Outfit" };

  const PROMPT_PADRAO = `Use a minha marca em tudo que fizer pra mim (carrosséis, roteiros, legendas, artes, páginas).

QUEM SOU
Fernanda Sette (@fehsette), criadora de conteúdo UGC em Belo Horizonte.

CORES
Rosa vivo #E0457F · Rosa claro #FF649D · Manteiga #FCE96A · Creme #FBF2EB · Pêssego #F9DCCB · Sálvia #DDE7CF · Tinta #231F20

FONTES
Títulos: Fraunces. Texto: Outfit.

REGRAS DE DESIGN
Carrossel 1080×1350 (4:5), margem de 80px, título nunca colado no topo. Uma palavra do título em itálico, na cor de destaque.

TOM DE VOZ
(escreva aqui como você fala: expressões, gírias, o que evita)`;

  const dados = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { return {}; } };
  const salvar = (d) => localStorage.setItem(CHAVE, JSON.stringify(d));
  const cores = (d = dados()) => (Array.isArray(d.cores) && d.cores.length ? d.cores : CORES_PADRAO.map((c) => [...c]));
  const fontes = (d = dados()) => ({ titulo: d.fonteTitulo || FONTE_PADRAO.titulo, texto: d.fonteTexto || FONTE_PADRAO.texto });
  const enviadas = (d = dados()) => (Array.isArray(d.fontesEnviadas) ? d.fontesEnviadas : []);
  const fontesDisponiveis = (d = dados()) => [...FONTES_PAINEL, ...enviadas(d).map((f) => f.nome)];

  /** Texto escuro ou branco, o que ler melhor em cima da cor. */
  function corTexto(hex) {
    const m = String(hex).replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (!m) return "#231F20";
    const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#231F20" : "#FFFFFF";
  }

  /** Troca as linhas de CORES e FONTES do prompt pelas atuais (o resto do texto fica como ela escreveu). */
  function atualizarPrompt(texto, d = dados()) {
    const linhaCores = cores(d).map(([n, h]) => `${n} ${h.toUpperCase()}`).join(" · ");
    const f = fontes(d);
    const linhaFontes = `Títulos: ${f.titulo}. Texto: ${f.texto}.`;
    let t = texto || PROMPT_PADRAO;
    t = /(^|\n)CORES\n[^\n]*/.test(t) ? t.replace(/(^|\n)CORES\n[^\n]*/, `$1CORES\n${linhaCores}`) : `${t}\n\nCORES\n${linhaCores}`;
    t = /(^|\n)FONTES\n[^\n]*/.test(t) ? t.replace(/(^|\n)FONTES\n[^\n]*/, `$1FONTES\n${linhaFontes}`) : `${t}\n\nFONTES\n${linhaFontes}`;
    return t;
  }

  /** Paleta "Minha marca" do Carrossel, tirada das cores da marca. */
  function paletaCarrossel(d = dados()) {
    const c = cores(d).map((x) => x[1]);
    const claras = c.filter((h) => corTexto(h) !== "#FFFFFF"), escuras = c.filter((h) => corTexto(h) === "#FFFFFF");
    const claro = claras.slice().sort((a, b) => lum(b) - lum(a))[0] || "#FBF2EB";
    const escuro = escuras.slice().sort((a, b) => lum(a) - lum(b))[0] || "#231F20";
    const vivas = c.filter((h) => h !== claro && h !== escuro);
    return { nome: "Minha marca", d1: vivas.find((h) => corTexto(h) !== "#FFFFFF") || vivas[2] || "#FCE96A", d2: vivas[0] || "#E0457F", d3: vivas[1] || "#FF649D", claro, escuro };
  }
  function lum(hex) { const n = parseInt(String(hex).slice(1), 16); return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114; }

  /** Registra as fontes enviadas no navegador (FontFace). */
  const carregadas = new Set();
  async function carregarFontes(d = dados()) {
    await Promise.all(enviadas(d).map(async (f) => {
      if (carregadas.has(f.nome) || !f.url) return;
      try { const ff = new FontFace(f.nome, `url(${JSON.stringify(f.url)})`); await ff.load(); document.fonts.add(ff); carregadas.add(f.nome); }
      catch (e) { console.warn("fonte", f.nome, e); }
    }));
  }

  /** Envia um arquivo de fonte (.ttf, .otf, .woff, .woff2). Devolve o nome da fonte ou lança erro. */
  async function enviarFonte(arquivo) {
    const A = window.App;
    if (!/\.(ttf|otf|woff2?)$/i.test(arquivo.name)) throw new Error("Use um arquivo .ttf, .otf, .woff ou .woff2");
    if (arquivo.size > 4 * 1024 * 1024) throw new Error("Arquivo grande demais (máx. 4 MB)");
    const nome = arquivo.name.replace(/\.(ttf|otf|woff2?)$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Minha fonte";
    let url;
    if (A.sb) {
      const caminho = `marca/fontes/${Date.now()}-${arquivo.name.replace(/[^\w.-]+/g, "_")}`;
      const up = await A.sb.storage.from("portfolio").upload(caminho, arquivo, { contentType: arquivo.type || "font/" + arquivo.name.split(".").pop(), cacheControl: "31536000" });
      if (up.error) throw new Error(up.error.message);
      url = A.sb.storage.from("portfolio").getPublicUrl(caminho).data.publicUrl;
    } else {
      // modo de teste: guarda no navegador
      url = await new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = erro; r.readAsDataURL(arquivo); });
    }
    const d = dados();
    const lista = enviadas(d).filter((f) => f.nome !== nome);
    lista.push({ nome, url, arquivo: arquivo.name });
    d.fontesEnviadas = lista;
    salvar(d);
    carregadas.delete(nome);
    await carregarFontes(d);
    return nome;
  }

  function apagarFonte(nome) {
    const d = dados();
    d.fontesEnviadas = enviadas(d).filter((f) => f.nome !== nome);
    if (d.fonteTitulo === nome) delete d.fonteTitulo;
    if (d.fonteTexto === nome) delete d.fonteTexto;
    if (d.prompt) d.prompt = atualizarPrompt(d.prompt, d);
    salvar(d);
  }

  window.Marca = { dados, salvar, cores, paletaCarrossel, fontes, fontesDisponiveis, enviadas, carregarFontes, enviarFonte, apagarFonte, atualizarPrompt, PROMPT_PADRAO, CORES_PADRAO, FONTES_PAINEL, corTexto };
})();
