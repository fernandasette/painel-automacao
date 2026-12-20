// =====================================================================
// carrossel.js: Carrossel Studio (#/carrossel)
//
// Templates próprios no estilo "foto + título gigante + detalhes"
// (estrelinhas, etiquetas, barra de busca, letra manuscrita...).
// Tudo é desenhado num <canvas> de 1080 px de largura, então o que você
// vê é exatamente o que baixa em PNG/JPEG.
//
// Guardado neste navegador: o texto e as escolhas ficam no localStorage,
// as fotos no IndexedDB (cabem bem mais).
// =====================================================================
(function () {
  "use strict";

  let A, esc, $, $$;
  const W = 1080, M = 80; // largura e margem (regra: 80 px)
  const CHAVE = "carrossel_v2";

  const FORMATOS = { post: ["Post", "1080 × 1350", 1350], quadrado: ["Quadrado", "1080 × 1080", 1080], story: ["Story", "1080 × 1920", 1920] };

  const PALETAS = {
    referencia: { nome: "Das referências", d1: "#EEF36A", d2: "#FF5AA8", d3: "#4E8DF5", claro: "#FFFDF6", escuro: "#1F1B1C" },
    marca: { nome: "Minha marca", d1: "#FCE96A", d2: "#E0457F", d3: "#FF649D", claro: "#FBF2EB", escuro: "#2A2526" },
    cafe: { nome: "Café", d1: "#F3D9A4", d2: "#C8553D", d3: "#7A9E7E", claro: "#FFF8EE", escuro: "#2B2320" },
  };
  const NOMES_COR = { d1: "Destaque", d2: "Destaque 2", d3: "Etiqueta", claro: "Claro", escuro: "Escuro" };

  // Templates de capa. "campos" diz o que aparece no formulário.
  const TEMPLATES = {
    estrelas: { nome: "Lista estrelada", campos: ["titulo", "rodape"], exemplo: { titulo: "eu tenho\nvários\ndefeitos", rodape: "mas\n*nenhum*\ndeles é..." } },
    gigante: { nome: "Palavra gigante", campos: ["sobre", "etiqueta", "titulo"], exemplo: { sobre: "sua profissão", etiqueta: "hehe", titulo: "guardam\n*segredos*" } },
    busca: { nome: "Barra de busca", campos: ["titulo", "script", "busca"], exemplo: { titulo: "coisas\nque me", script: "fizeram feliz", busca: "versão livro" } },
    etiquetas: { nome: "Sobre mim", campos: ["etiqueta", "titulo", "chips"], exemplo: { etiqueta: "oi!", titulo: "sobre *mim*", chips: "criadora de conteúdo\namo cafezinho\nmãe de pet\nde BH" } },
    vertical: { nome: "Mês empilhado", campos: ["titulo", "script"], exemplo: { titulo: "fe-ve-rei-ro", script: "o que eu\nvivi em" } },
    recap: { nome: "Daily recap", campos: ["script", "titulo"], exemplo: { script: "um dia comigo", titulo: "daily\n*recap*" } },
  };
  const TIPOS = {
    capa: { nome: "Capa" },
    foto: { nome: "Foto", campos: ["etiqueta", "titulo"], exemplo: { etiqueta: "dica 1", titulo: "o pão de queijo *mais crocante* da Savassi" } },
    texto: { nome: "Texto", campos: ["etiqueta", "titulo", "corpo"], exemplo: { etiqueta: "por que", titulo: "o segredo é *a rotina*", corpo: "Não é sobre fazer tudo perfeito. É sobre aparecer todo dia, um pouquinho." } },
    lista: { nome: "Lista", campos: ["titulo", "corpo"], exemplo: { titulo: "minha *lista*", corpo: "Acordar sem celular\nCafé com calma\nTreino curtinho\nPlanejar o dia" } },
    final: { nome: "Final", campos: ["titulo", "corpo"], exemplo: { titulo: "comenta *EU QUERO*", corpo: "que eu te mando tudo no direct" } },
  };
  const ROTULOS = {
    titulo: ["Título", "Use *asteriscos* na palavra de destaque. Enter quebra a linha."],
    rodape: ["Frase de baixo", "Fica no canto de baixo. *Asteriscos* destacam."],
    sobre: ["Texto pequeno", "Aparece entre colchetes acima do título."],
    etiqueta: ["Etiqueta", "Aquela plaquinha colorida."],
    script: ["Texto manuscrito", "Letra de mão por cima."],
    busca: ["Barra de busca", "O texto dentro da barrinha."],
    chips: ["Etiquetas", "Uma por linha (até 5)."],
    corpo: ["Texto", "Na lista: um item por linha."],
  };

  // ------------------------------------------------------------------
  // Estado
  // ------------------------------------------------------------------
  let st = null;
  const fotos = new Map(); // id -> HTMLImageElement
  const nid = () => Math.random().toString(36).slice(2, 10);
  const H = () => FORMATOS[st.formato][2];

  function novoSlide(tipo, base = {}) {
    const ex = tipo === "capa" ? TEMPLATES[st ? st.template : "estrelas"].exemplo : TIPOS[tipo].exemplo;
    return { id: nid(), tipo, ...ex, ...base, fotoId: base.fotoId || null, zoom: 1, px: 0, py: 0 };
  }
  function estadoNovo() {
    st = { template: "estrelas", paleta: "referencia", pal: { ...PALETAS.referencia }, formato: "post", arroba: "@fehsette", slides: [], sel: 0 };
    st.slides = [novoSlide("capa"), novoSlide("foto"), novoSlide("texto"), novoSlide("lista"), novoSlide("final")];
    return st;
  }
  function carregar() {
    try {
      const s = JSON.parse(localStorage.getItem(CHAVE) || "null");
      if (s && Array.isArray(s.slides) && s.slides.length) { st = { ...estadoNovo(), ...s }; st.pal = { ...PALETAS.referencia, ...s.pal }; return; }
    } catch { /* recomeça */ }
    estadoNovo();
  }
  let salvarT = null;
  const salvar = () => { clearTimeout(salvarT); salvarT = setTimeout(() => localStorage.setItem(CHAVE, JSON.stringify(st)), 250); };

  // ------------------------------------------------------------------
  // Fotos no IndexedDB
  // ------------------------------------------------------------------
  let dbP = null;
  function db() {
    if (!dbP) dbP = new Promise((ok, erro) => {
      const r = indexedDB.open("carrossel", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("fotos");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    });
    return dbP;
  }
  async function guardarFoto(id, blob) {
    const d = await db();
    await new Promise((ok, erro) => { const t = d.transaction("fotos", "readwrite"); t.objectStore("fotos").put(blob, id); t.oncomplete = ok; t.onerror = () => erro(t.error); });
  }
  async function lerFoto(id) {
    try {
      const d = await db();
      return await new Promise((ok) => { const r = d.transaction("fotos").objectStore("fotos").get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); });
    } catch { return null; }
  }
  const imgDeBlob = (blob) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = URL.createObjectURL(blob); });

  /** Diminui a foto pra no máximo 1800 px (fica leve e com qualidade de sobra). */
  async function prepararFoto(arquivo) {
    const img = await imgDeBlob(arquivo);
    const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92));
  }
  async function carregarFotos() {
    const ids = [...new Set(st.slides.map((s) => s.fotoId).filter(Boolean))].filter((id) => !fotos.has(id));
    await Promise.all(ids.map(async (id) => { const b = await lerFoto(id); if (b) fotos.set(id, await imgDeBlob(b)); }));
  }

  // ------------------------------------------------------------------
  // Desenho
  // ------------------------------------------------------------------
  // fontes da marca (página Marca): se ela escolheu uma, o Carrossel usa
  const fonteMarca = (campo) => { const d = window.Marca ? Marca.dados() : {}; return d[campo] ? `"${String(d[campo]).replace(/"/g, "")}", ` : ""; };
  const F = {
    forte: (px) => `800 ${px}px ${fonteMarca("fonteTitulo")}"Bricolage Grotesque", "Outfit", sans-serif`,
    medio: (px) => `600 ${px}px ${fonteMarca("fonteTexto")}"Outfit", sans-serif`,
    leve: (px) => `400 ${px}px ${fonteMarca("fonteTexto")}"Outfit", sans-serif`,
    script: (px) => `700 ${px}px "Caveat", cursive`,
    mono: (px) => `400 ${px}px "Space Mono", ui-monospace, monospace`,
  };

  /** "mas *nenhum* deles" -> linhas de palavras com marca de destaque. */
  function linhas(ctx, texto, maxW) {
    const res = [];
    for (const bruta of String(texto || "").split("\n")) {
      const palavras = [];
      String(bruta).split(/(\*[^*]+\*)/).forEach((parte) => {
        if (!parte) return;
        const acc = /^\*.*\*$/.test(parte);
        parte.replace(/^\*|\*$/g, "").split(/\s+/).filter(Boolean).forEach((t) => palavras.push({ t, acc }));
      });
      let linha = [];
      for (const p of palavras) {
        const teste = [...linha, p].map((x) => x.t).join(" ");
        if (linha.length && ctx.measureText(teste).width > maxW) { res.push(linha); linha = [p]; }
        else linha.push(p);
      }
      res.push(linha);
    }
    return res;
  }

  /**
   * Texto com destaque. y = topo do bloco. Devolve { h, w } do bloco.
   * modo "cor": a palavra destacada muda de cor; "marca": ganha marca-texto.
   */
  function texto(ctx, t, o) {
    const { x, y, size, fonte = F.forte, maxW = W - 2 * M, alinhar = "left", lh = 0.94, cor, acc = cor, modo = "cor", contorno = null, sombra = false, medir = false } = o;
    ctx.save();
    ctx.font = fonte(size);
    if ("letterSpacing" in ctx) ctx.letterSpacing = fonte === F.forte ? `${-size * 0.03}px` : "0px";
    ctx.textBaseline = "alphabetic";
    const ls = linhas(ctx, t, maxW);
    const esp = ctx.measureText(" ").width;
    let largura = 0;
    ls.forEach((linha, i) => {
      const larg = linha.reduce((s, p, k) => s + ctx.measureText(p.t).width + (k ? esp : 0), 0);
      largura = Math.max(largura, larg);
      if (medir) return;
      let cx = alinhar === "center" ? x - larg / 2 : alinhar === "right" ? x - larg : x;
      const by = y + size * 0.82 + i * size * lh;
      linha.forEach((p, k) => {
        if (k) cx += esp;
        const pw = ctx.measureText(p.t).width;
        if (p.acc && modo === "marca") {
          ctx.fillStyle = acc;
          ctx.fillRect(cx - size * 0.08, by - size * 0.7, pw + size * 0.16 + (k < linha.length - 1 && linha[k + 1].acc ? esp : 0), size * 0.86);
        }
        if (sombra) { ctx.shadowColor = "rgba(0,0,0,.28)"; ctx.shadowBlur = size * 0.25; ctx.shadowOffsetY = size * 0.04; }
        if (contorno) { ctx.lineJoin = "round"; ctx.lineWidth = size * 0.09; ctx.strokeStyle = contorno; ctx.strokeText(p.t, cx, by); }
        ctx.fillStyle = p.acc && modo === "cor" ? acc : cor;
        ctx.fillText(p.t, cx, by);
        ctx.shadowColor = "transparent";
        cx += pw;
      });
    });
    ctx.restore();
    return { h: size * 0.82 + (ls.length - 1) * size * lh + size * 0.22, w: largura, n: ls.length };
  }

  function retArred(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else { ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  }

  /** Plaquinha arredondada. Devolve a largura. */
  function pilula(ctx, t, x, y, { size = 34, bg, cor, alinhar = "left", rot = 0, fonte = F.medio, ponto = null } = {}) {
    if (!t) return 0;
    ctx.save();
    ctx.font = fonte(size);
    const padX = size * 0.62, h = size * 1.6, extra = ponto ? size * 0.75 : 0;
    const w = ctx.measureText(t).width + padX * 2 + extra;
    const x0 = alinhar === "center" ? x - w / 2 : alinhar === "right" ? x - w : x;
    ctx.translate(x0 + w / 2, y + h / 2); ctx.rotate((rot * Math.PI) / 180); ctx.translate(-w / 2, -h / 2);
    ctx.shadowColor = "rgba(0,0,0,.18)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    ctx.fillStyle = bg; retArred(ctx, 0, 0, w, h, h / 2); ctx.fill();
    ctx.shadowColor = "transparent";
    if (ponto) { ctx.fillStyle = ponto; ctx.beginPath(); ctx.arc(padX + size * 0.22, h / 2, size * 0.22, 0, 7); ctx.fill(); }
    ctx.fillStyle = cor; ctx.textBaseline = "middle"; ctx.fillText(t, padX + extra, h / 2 + size * 0.04);
    ctx.restore();
    return w;
  }

  function estrela(ctx, x, y, r, cor, pontas = 5) {
    ctx.save(); ctx.fillStyle = cor; ctx.beginPath();
    for (let i = 0; i < pontas * 2; i++) {
      const rr = i % 2 ? r * 0.45 : r, a = (Math.PI / pontas) * i - Math.PI / 2;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.shadowColor = "rgba(0,0,0,.15)"; ctx.shadowBlur = 8; ctx.fill(); ctx.restore();
  }
  function brilho(ctx, x, y, r, cor) {
    ctx.save(); ctx.fillStyle = cor; ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill(); ctx.restore();
  }

  function foto(ctx, s, h, comAviso) {
    const img = s.fotoId && fotos.get(s.fotoId);
    if (img) {
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const k = Math.max(W / iw, h / ih) * (s.zoom || 1);
      const dw = iw * k, dh = ih * k;
      ctx.drawImage(img, (W - dw) / 2 + ((s.px || 0) * (dw - W)) / 2, (h - dh) / 2 + ((s.py || 0) * (dh - h)) / 2, dw, dh);
      return;
    }
    const g = ctx.createLinearGradient(0, 0, W, h);
    g.addColorStop(0, "#D8CEC7"); g.addColorStop(1, "#9F938C");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
    if (comAviso) {
      ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = "#fff"; ctx.font = F.medio(36); ctx.textAlign = "center";
      ctx.fillText("sua foto aqui", W / 2, h * 0.5); ctx.restore();
    }
  }
  function sombraFaixa(ctx, h, de, ate, alfa, deCima = true) {
    const g = ctx.createLinearGradient(0, de, 0, ate);
    g.addColorStop(0, `rgba(0,0,0,${deCima ? alfa : 0})`); g.addColorStop(1, `rgba(0,0,0,${deCima ? 0 : alfa})`);
    ctx.fillStyle = g; ctx.fillRect(0, Math.min(de, ate), W, Math.abs(ate - de));
  }
  function rodapeArroba(ctx, h, k, n, cor) {
    ctx.save(); ctx.globalAlpha = 0.6; ctx.fillStyle = cor; ctx.font = F.medio(28);
    ctx.fillText(st.arroba || "", M, h - 52);
    ctx.textAlign = "right"; ctx.fillText(`${k + 1}/${n}`, W - M, h - 52);
    ctx.restore();
  }

  // ---------- capas ----------
  const CAPAS = {
    estrelas(ctx, s, h, P) {
      foto(ctx, s, h, true);
      sombraFaixa(ctx, h, 0, h * 0.55, 0.45);
      sombraFaixa(ctx, h, h * 0.55, h, 0.4, false);
      const y = h * 0.11;
      const t = texto(ctx, s.titulo, { x: M, y, size: 120, cor: P.claro, acc: P.d1, maxW: W - 2 * M - 120, sombra: true });
      estrela(ctx, Math.min(W - M - 30, M + t.w + 70), y + 50, 34, P.d1);
      estrela(ctx, M + 40, y + t.h + 70, 24, P.d1);
      brilho(ctx, Math.min(W - M - 60, M + t.w + 20), y + t.h - 20, 26, P.claro);
      estrela(ctx, W - 150, h * 0.42, 20, P.d2);
      const r = texto(ctx, s.rodape, { x: W - M, y: 0, size: 104, alinhar: "right", medir: true });
      texto(ctx, s.rodape, { x: W - M, y: h - h * 0.09 - r.h, size: 104, cor: P.claro, acc: P.d1, alinhar: "right", sombra: true });
    },
    gigante(ctx, s, h, P) {
      foto(ctx, s, h, true);
      ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(0, 0, W, h);
      const size = 170;
      const m = texto(ctx, s.titulo, { x: W / 2, y: 0, size, alinhar: "center", medir: true });
      const top = h * 0.5 - m.h / 2;
      if (s.sobre) {
        ctx.save(); ctx.font = F.mono(38); ctx.fillStyle = P.claro; ctx.textAlign = "center"; ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = 10;
        ctx.fillText(`[ ${s.sobre} ]`, W / 2, top - 34); ctx.restore();
      }
      pilula(ctx, s.etiqueta, W / 2 - m.w / 2 - 10, top - 150, { size: 34, bg: P.d3, cor: "#fff", rot: -6 });
      texto(ctx, s.titulo, { x: W / 2, y: top, size, alinhar: "center", cor: P.d1, acc: P.d2, sombra: true });
      estrela(ctx, W / 2 + m.w / 2 + 10, top + m.h - 30, 30, P.d1);
      ctx.save(); ctx.globalAlpha = 0.7; ctx.fillStyle = P.claro; ctx.font = F.medio(28); ctx.textAlign = "center"; ctx.fillText(st.arroba || "", W / 2, h - 70); ctx.restore();
    },
    busca(ctx, s, h, P) {
      foto(ctx, s, h, true);
      sombraFaixa(ctx, h, 0, h * 0.5, 0.42);
      const t = texto(ctx, s.titulo, { x: W / 2, y: h * 0.1, size: 116, alinhar: "center", cor: P.claro, acc: P.d1, sombra: true });
      if (s.script) {
        ctx.save(); ctx.translate(W / 2, h * 0.1 + t.h + 20); ctx.rotate(-0.12);
        texto(ctx, s.script, { x: 0, y: -60, size: 118, fonte: F.script, alinhar: "center", cor: P.d1, lh: 0.8, sombra: true });
        ctx.restore();
      }
      if (s.busca) {
        ctx.save(); ctx.font = F.medio(40);
        const bw = Math.max(480, ctx.measureText(s.busca).width + 190), bh = 96, bx = W / 2 - bw / 2, by = h - h * 0.13 - bh;
        ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
        ctx.fillStyle = "#fff"; retArred(ctx, bx, by, bw, bh, bh / 2); ctx.fill(); ctx.shadowColor = "transparent";
        ctx.fillStyle = P.escuro; ctx.textBaseline = "middle"; ctx.fillText(s.busca, bx + 46, by + bh / 2 + 2);
        ctx.strokeStyle = P.escuro; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(bx + bw - 62, by + bh / 2 - 4, 16, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx + bw - 50, by + bh / 2 + 8); ctx.lineTo(bx + bw - 38, by + bh / 2 + 20); ctx.stroke();
        ctx.restore();
      }
    },
    etiquetas(ctx, s, h, P) {
      foto(ctx, s, h, true);
      sombraFaixa(ctx, h, 0, h * 0.42, 0.45);
      const y0 = h * 0.08;
      pilula(ctx, s.etiqueta, M, y0, { size: 34, bg: P.d2, cor: "#fff", rot: -4 });
      texto(ctx, s.titulo, { x: M, y: y0 + 80, size: 132, cor: P.claro, acc: P.d1, sombra: true });
      const lugares = [[0.1, 0.48, -3], [0.52, 0.58, 3], [0.07, 0.69, 2], [0.5, 0.8, -3], [0.16, 0.9, 2]];
      const pontos = [P.d2, P.d3, P.d1, P.d2, P.d3];
      String(s.chips || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 5).forEach((c, i) => {
        const [lx, ly, rot] = lugares[i];
        pilula(ctx, c, W * lx, h * ly, { size: 36, bg: "#fff", cor: P.escuro, rot, ponto: pontos[i] });
      });
    },
    vertical(ctx, s, h, P) {
      foto(ctx, s, h, true);
      const g = ctx.createLinearGradient(0, 0, W * 0.75, 0);
      g.addColorStop(0, "rgba(0,0,0,.45)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
      const pedacos = String(s.titulo || "").split(/[-\n]/).map((x) => x.trim()).filter(Boolean);
      const size = Math.min(250, (h * 0.74) / Math.max(1, pedacos.length) / 0.86);
      texto(ctx, pedacos.join("\n"), { x: M, y: h * 0.11, size, lh: 0.86, cor: P.d1, acc: P.d2, maxW: W, sombra: true });
      if (s.script) {
        ctx.save(); ctx.translate(W * 0.6, h * 0.44); ctx.rotate(-0.1);
        texto(ctx, s.script, { x: 0, y: 0, size: 76, fonte: F.script, cor: P.claro, lh: 0.9, maxW: W * 0.4, sombra: true });
        ctx.restore();
      }
      ctx.save(); ctx.translate(W * 0.74, h * 0.62); ctx.rotate(0.12); ctx.fillStyle = P.d2; retArred(ctx, 0, 0, 120, 88, 14); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(W * 0.8, h * 0.72); ctx.rotate(-0.1); ctx.fillStyle = P.d1; retArred(ctx, 0, 0, 104, 78, 12); ctx.fill(); ctx.restore();
    },
    recap(ctx, s, h, P) {
      foto(ctx, s, h, true);
      sombraFaixa(ctx, h, h * 0.45, h, 0.5, false);
      const size = 196;
      const m = texto(ctx, s.titulo, { x: W / 2, y: 0, size, alinhar: "center", lh: 0.84, medir: true });
      const top = h - h * 0.09 - m.h;
      if (s.script) {
        ctx.save(); ctx.translate(W / 2, top - 40); ctx.rotate(-0.08);
        texto(ctx, s.script, { x: 0, y: -70, size: 84, fonte: F.script, alinhar: "center", cor: P.claro, sombra: true });
        ctx.restore();
      }
      texto(ctx, s.titulo, { x: W / 2, y: top, size, alinhar: "center", lh: 0.84, cor: P.claro, acc: P.d1, contorno: P.escuro });
      brilho(ctx, W / 2 - m.w / 2 - 20, top + 30, 34, P.claro);
      estrela(ctx, W / 2 + m.w / 2 + 16, top + m.h * 0.55, 28, P.d1);
      brilho(ctx, W * 0.86, top - 90, 22, P.d1);
    },
  };

  // ---------- miolo ----------
  const MIOLO = {
    foto(ctx, s, h, P, k, n) {
      foto(ctx, s, h, true);
      sombraFaixa(ctx, h, h * 0.45, h, 0.55, false);
      const m = texto(ctx, s.titulo, { x: M, y: 0, size: 76, lh: 1.02, medir: true });
      const y = h - h * 0.11 - m.h;
      pilula(ctx, s.etiqueta, M, y - 82, { size: 32, bg: P.d2, cor: "#fff" });
      texto(ctx, s.titulo, { x: M, y, size: 76, lh: 1.02, cor: P.claro, acc: P.d1, sombra: true });
      rodapeArroba(ctx, h, k, n, P.claro);
    },
    texto(ctx, s, h, P, k, n) {
      ctx.fillStyle = P.claro; ctx.fillRect(0, 0, W, h);
      let y = h * 0.13;
      if (s.etiqueta) { pilula(ctx, s.etiqueta, M, y, { size: 32, bg: P.d2, cor: "#fff" }); y += 100; }
      const t = texto(ctx, s.titulo, { x: M, y, size: 112, lh: 1.02, cor: P.escuro, acc: P.d1, modo: "marca" });
      y += t.h + 46;
      texto(ctx, s.corpo, { x: M, y, size: 52, fonte: F.leve, lh: 1.4, cor: P.escuro, acc: P.d2 });
      brilho(ctx, W - M - 30, h * 0.13 + 20, 30, P.d2);
      rodapeArroba(ctx, h, k, n, P.escuro);
    },
    lista(ctx, s, h, P, k, n) {
      ctx.fillStyle = P.escuro; ctx.fillRect(0, 0, W, h);
      let y = h * 0.12;
      const t = texto(ctx, s.titulo, { x: M, y, size: 100, cor: P.claro, acc: P.d1 });
      y += t.h + 60;
      const itens = String(s.corpo || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 7);
      const passo = Math.min(130, (h * 0.8 - y) / Math.max(1, itens.length));
      itens.forEach((it, i) => {
        ctx.save();
        ctx.fillStyle = i % 2 ? P.d2 : P.d1; ctx.beginPath(); ctx.arc(M + 34, y + 34, 34, 0, 7); ctx.fill();
        ctx.fillStyle = i % 2 ? "#fff" : P.escuro; ctx.font = F.forte(38); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(i + 1), M + 34, y + 36);
        ctx.restore();
        texto(ctx, it, { x: M + 100, y: y + 8, size: 46, fonte: F.medio, cor: P.claro, acc: P.d1, maxW: W - 2 * M - 100, lh: 1.15 });
        y += passo;
      });
      rodapeArroba(ctx, h, k, n, P.claro);
    },
    final(ctx, s, h, P, k, n) {
      ctx.fillStyle = P.d2; ctx.fillRect(0, 0, W, h);
      const m = texto(ctx, s.titulo, { x: W / 2, y: 0, size: 132, alinhar: "center", medir: true });
      const top = h * 0.46 - m.h / 2;
      texto(ctx, s.titulo, { x: W / 2, y: top, size: 132, alinhar: "center", cor: P.claro, acc: P.d1 });
      texto(ctx, s.corpo, { x: W / 2, y: top + m.h + 40, size: 48, fonte: F.leve, alinhar: "center", cor: P.claro, lh: 1.3, maxW: W - 4 * M });
      estrela(ctx, W / 2 - m.w / 2 - 10, top - 30, 30, P.d1);
      brilho(ctx, W / 2 + m.w / 2, top + m.h + 10, 30, P.claro);
      rodapeArroba(ctx, h, k, n, P.claro);
    },
  };

  /** Desenha um slide num canvas na escala pedida (1 = tamanho real). */
  function desenhar(canvas, s, k, n, escala = 1, templateId = st.template) {
    const h = H();
    canvas.width = Math.round(W * escala); canvas.height = Math.round(h * escala);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    ctx.clearRect(0, 0, W, h);
    const P = st.pal;
    if (s.tipo === "capa") CAPAS[templateId](ctx, s, h, P);
    else MIOLO[s.tipo](ctx, s, h, P, k, n);
  }

  // ------------------------------------------------------------------
  // Tela
  // ------------------------------------------------------------------
  const sel = () => st.slides[Math.min(st.sel, st.slides.length - 1)];

  function tela(pag) {
    pag.classList.add("larga");
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Criar", titulo: "Carrossel <em>studio</em>", sub: "Escolha um template, coloque suas fotos e escreva. O que você vê é o que baixa.",
        acoes: `<button class="btn" data-colar>Colar texto</button><button class="btn contorno" data-baixar="png">Baixar este slide</button><button class="btn primario" data-baixar-todos>Baixar todos</button>` })}
      <div class="cs">
        <aside class="pl-card cs-lado">
          <span class="sobre">Template da capa</span>
          <div class="cs-templates" id="cs-templates"></div>
          <span class="sobre cs-sec">Paleta</span>
          <div class="cs-paletas" id="cs-paletas"></div>
          <div class="cs-cores" id="cs-cores"></div>
          <span class="sobre cs-sec">Formato</span>
          <div class="pg-opcoes" id="cs-formatos"></div>
          <span class="sobre cs-sec">Assinatura</span>
          <input class="campo" id="cs-arroba" value="${esc(st.arroba)}">
          <span class="sobre cs-sec">Exportar como</span>
          <div class="segmentos" id="cs-tipo-arq"><button type="button" data-arq="png" class="ativo">PNG</button><button type="button" data-arq="jpeg">JPEG</button></div>
        </aside>
        <section class="cs-meio">
          <div class="cs-tira" id="cs-tira"></div>
          <div class="cs-add">
            <span class="pequeno">Adicionar:</span>
            ${["foto", "texto", "lista", "final", "capa"].map((t) => `<button class="btn pequeno" data-add="${t}">+ ${TIPOS[t].nome}</button>`).join("")}
          </div>
          <div class="cs-palco"><canvas id="cs-grande" aria-label="Slide selecionado"></canvas></div>
        </section>
        <aside class="pl-card cs-form" id="cs-form"></aside>
      </div>
      <p class="pequeno pg-nota">Fica guardado neste navegador (texto e fotos). Os templates são próprios, no estilo das suas referências.</p>`;

    desenharLado();
    desenharTudo();
    ligar(pag);
  }

  let tipoArq = "png";

  function desenharLado() {
    const c = $("#cs-templates");
    c.innerHTML = Object.entries(TEMPLATES).map(([id, t]) => `
      <button class="cs-tpl ${id === st.template ? "ativo" : ""}" data-tpl="${id}" title="${esc(t.nome)}"><canvas></canvas><span>${esc(t.nome)}</span></button>`).join("");
    $$(".cs-tpl", c).forEach((b) => {
      const id = b.dataset.tpl;
      const capa = st.slides.find((s) => s.tipo === "capa");
      desenhar(b.querySelector("canvas"), { tipo: "capa", ...TEMPLATES[id].exemplo, fotoId: capa && capa.fotoId, zoom: capa ? capa.zoom : 1, px: capa ? capa.px : 0, py: capa ? capa.py : 0 }, 0, 1, 0.16, id);
    });
    $("#cs-paletas").innerHTML = Object.entries(PALETAS).map(([id, p]) => `
      <button class="cs-paleta ${id === st.paleta ? "ativo" : ""}" data-paleta="${id}"><span>${["d1", "d2", "d3", "claro", "escuro"].map((k) => `<i style="background:${p[k]}"></i>`).join("")}</span>${esc(p.nome)}</button>`).join("");
    $("#cs-cores").innerHTML = Object.entries(NOMES_COR).map(([k, n]) => `
      <label class="cs-cor"><input type="color" data-cor="${k}" value="${st.pal[k]}"><span>${n}</span></label>`).join("");
    $("#cs-formatos").innerHTML = Object.entries(FORMATOS).map(([k, [n, t]]) => `<button type="button" class="pg-opcao ${k === st.formato ? "ativo" : ""}" data-formato="${k}"><b>${n}</b><span>${t}</span></button>`).join("");
  }

  function desenharTira() {
    const n = st.slides.length;
    $("#cs-tira").innerHTML = st.slides.map((s, k) => `
      <button class="cs-mini ${k === st.sel ? "ativo" : ""}" data-sel="${k}" aria-label="Slide ${k + 1}"><canvas></canvas><span>${k + 1} · ${TIPOS[s.tipo].nome}</span></button>`).join("");
    $$(".cs-mini canvas").forEach((c, k) => desenhar(c, st.slides[k], k, n, 0.18));
  }
  function desenharGrande() {
    const c = $("#cs-grande");
    if (c) desenhar(c, sel(), st.sel, st.slides.length, 1);
  }
  function desenharMini(k) {
    const c = $$(".cs-mini canvas")[k];
    if (c) desenhar(c, st.slides[k], k, st.slides.length, 0.18);
  }

  function desenharForm() {
    const s = sel();
    const campos = s.tipo === "capa" ? TEMPLATES[st.template].campos : TIPOS[s.tipo].campos;
    const temFoto = s.tipo === "capa" || s.tipo === "foto";
    $("#cs-form").innerHTML = `
      <div class="cs-form-topo"><span class="sobre">Slide ${st.sel + 1} de ${st.slides.length} · ${TIPOS[s.tipo].nome}${s.tipo === "capa" ? " · " + esc(TEMPLATES[st.template].nome) : ""}</span></div>
      ${temFoto ? `
        <div class="cs-foto">
          <label class="btn ${s.fotoId ? "" : "primario"} bloco cs-enviar">${s.fotoId ? "Trocar foto" : "Colocar foto"}<input type="file" accept="image/*" data-foto hidden></label>
          ${s.fotoId ? `
            <label class="cs-faixa"><span>Zoom</span><input type="range" min="1" max="2.5" step="0.01" data-ajuste="zoom" value="${s.zoom || 1}"></label>
            <label class="cs-faixa"><span>Lado</span><input type="range" min="-1" max="1" step="0.01" data-ajuste="px" value="${s.px || 0}"></label>
            <label class="cs-faixa"><span>Altura</span><input type="range" min="-1" max="1" step="0.01" data-ajuste="py" value="${s.py || 0}"></label>
            <button class="link-btn pequeno" data-tirar-foto>Tirar a foto</button>` : ""}
        </div>` : ""}
      ${campos.map((c) => {
        const [rot, ajuda] = ROTULOS[c];
        const multi = ["titulo", "rodape", "chips", "corpo", "script"].includes(c);
        return `<div class="grupo"><label>${rot}</label>${multi
          ? `<textarea class="campo" rows="${c === "corpo" || c === "chips" ? 4 : 3}" data-campo="${c}">${esc(s[c] || "")}</textarea>`
          : `<input class="campo" data-campo="${c}" value="${esc(s[c] || "")}">`}<div class="ajuda">${ajuda}</div></div>`;
      }).join("")}
      <div class="cs-acoes-slide">
        <button class="btn pequeno" data-mover="-1" ${st.sel === 0 ? "disabled" : ""} aria-label="Mover pra esquerda">←</button>
        <button class="btn pequeno" data-mover="1" ${st.sel === st.slides.length - 1 ? "disabled" : ""} aria-label="Mover pra direita">→</button>
        <button class="btn pequeno" data-duplicar>Duplicar</button>
        <button class="btn pequeno fantasma perigo" data-apagar-slide ${st.slides.length < 2 ? "disabled" : ""}>Apagar</button>
      </div>`;
  }

  function desenharTudo() { desenharTira(); desenharGrande(); desenharForm(); }

  let quadro = 0;
  function redesenharSel() {
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => { desenharGrande(); desenharMini(st.sel); });
  }

  function ligar(pag) {
    pag.oninput = (e) => {
      const s = sel();
      const c = e.target.dataset.campo, aj = e.target.dataset.ajuste, cor = e.target.dataset.cor;
      if (c) { s[c] = e.target.value; salvar(); redesenharSel(); return; }
      if (aj) { s[aj] = Number(e.target.value); salvar(); redesenharSel(); return; }
      if (cor) {
        st.pal[cor] = e.target.value; st.paleta = "personalizada";
        $$(".cs-paleta").forEach((b) => b.classList.remove("ativo"));
        salvar(); cancelAnimationFrame(quadro); quadro = requestAnimationFrame(() => { desenharTira(); desenharGrande(); });
        return;
      }
      if (e.target.id === "cs-arroba") { st.arroba = e.target.value; salvar(); cancelAnimationFrame(quadro); quadro = requestAnimationFrame(() => { desenharTira(); desenharGrande(); }); }
    };
    pag.onchange = async (e) => {
      if (!e.target.matches("[data-foto]") || !e.target.files[0]) return;
      const s = sel();
      A.toast("Preparando a foto...");
      try {
        const blob = await prepararFoto(e.target.files[0]);
        const id = nid();
        await guardarFoto(id, blob);
        fotos.set(id, await imgDeBlob(blob));
        Object.assign(s, { fotoId: id, zoom: 1, px: 0, py: 0 });
        salvar(); desenharTudo();
        if (s.tipo === "capa") desenharLado();
      } catch { A.toast("Não deu pra abrir essa foto"); }
    };
    pag.onclick = async (e) => {
      const b = (q) => e.target.closest(q);
      let x;
      if ((x = b("[data-sel]"))) { st.sel = Number(x.dataset.sel); salvar(); desenharTudo(); return; }
      if ((x = b("[data-tpl]"))) {
        st.template = x.dataset.tpl;
        const ex = TEMPLATES[st.template].exemplo;
        // troca só o que ainda é texto de exemplo (de qualquer template); o que você escreveu fica
        const ehExemplo = (k, v) => Object.values(TEMPLATES).some((t) => t.exemplo[k] === v);
        st.slides.filter((s) => s.tipo === "capa").forEach((s) => {
          Object.keys(ex).forEach((k) => { if (!s[k] || ehExemplo(k, s[k])) s[k] = ex[k]; });
        });
        salvar(); $$(".cs-tpl").forEach((t) => t.classList.toggle("ativo", t === x)); desenharTudo(); return;
      }
      if ((x = b("[data-paleta]"))) { st.paleta = x.dataset.paleta; st.pal = { ...PALETAS[st.paleta] }; salvar(); desenharLado(); desenharTudo(); return; }
      if ((x = b("[data-formato]"))) { st.formato = x.dataset.formato; salvar(); desenharLado(); desenharTudo(); return; }
      if ((x = b("[data-arq]"))) { tipoArq = x.dataset.arq; $$("[data-arq]").forEach((y) => y.classList.toggle("ativo", y === x)); return; }
      if ((x = b("[data-add]"))) { st.slides.splice(st.sel + 1, 0, novoSlide(x.dataset.add)); st.sel++; salvar(); desenharTudo(); return; }
      if ((x = b("[data-mover]"))) {
        const d = Number(x.dataset.mover), i = st.sel, j = i + d;
        if (j < 0 || j >= st.slides.length) return;
        [st.slides[i], st.slides[j]] = [st.slides[j], st.slides[i]]; st.sel = j; salvar(); desenharTudo(); return;
      }
      if (b("[data-duplicar]")) { st.slides.splice(st.sel + 1, 0, { ...sel(), id: nid() }); st.sel++; salvar(); desenharTudo(); return; }
      if (b("[data-apagar-slide]")) {
        if (st.slides.length < 2) return;
        st.slides.splice(st.sel, 1); st.sel = Math.max(0, st.sel - 1); salvar(); desenharTudo(); return;
      }
      if (b("[data-tirar-foto]")) { sel().fotoId = null; salvar(); desenharTudo(); return; }
      if (b("[data-baixar]")) return baixar([st.sel]);
      if (b("[data-baixar-todos]")) return baixar(st.slides.map((_, k) => k));
      if (b("[data-colar]")) return colarTexto();
    };
  }

  async function baixar(indices) {
    const c = document.createElement("canvas");
    const ext = tipoArq === "jpeg" ? "jpg" : "png";
    for (const k of indices) {
      desenhar(c, st.slides[k], k, st.slides.length, 1);
      const blob = await new Promise((ok) => c.toBlob(ok, tipoArq === "jpeg" ? "image/jpeg" : "image/png", 0.95));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `carrossel-${String(k + 1).padStart(2, "0")}.${ext}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (indices.length > 1) await new Promise((r) => setTimeout(r, 350));
    }
    A.toast(indices.length > 1 ? `${indices.length} slides baixados ✓` : "Slide baixado ✓");
  }

  /** Cola um texto (ex.: do app do Claude) e vira slides: --- separa cada um. */
  async function colarTexto() {
    let valor = "";
    const r = await A.modal(`
      <h2>Colar texto</h2>
      <p class="sub" style="margin-top:6px">Separe os slides com uma linha só com <b>---</b>. O primeiro vira a capa. Nos outros, a primeira linha é o título e o resto o texto.</p>
      <textarea class="campo" id="cs-colar" rows="12" style="margin-top:12px" placeholder="eu tenho vários defeitos&#10;---&#10;sou ansiosa&#10;mas organizo tudo..."></textarea>
      <div class="acoes"><button class="btn" data-acao="fim:cancelar">Cancelar</button><button class="btn primario" data-acao="fim:ok">Criar slides</button></div>`, {
      largo: true,
      aoAbrir: (el) => { const t = $("#cs-colar", el); t.focus(); t.addEventListener("input", () => { valor = t.value; }); },
    });
    if (r !== "ok" || !valor.trim()) return;
    const partes = ("\n" + valor + "\n").split(/\n\s*-{3,}\s*\n/).map((p) => p.trim()).filter(Boolean);
    if (!partes.length) return;
    const capaAntiga = st.slides.find((s) => s.tipo === "capa");
    const novos = partes.map((p, i) => {
      if (i === 0) return { ...novoSlide("capa", { fotoId: capaAntiga && capaAntiga.fotoId }), titulo: p, rodape: "", etiqueta: "", sobre: "", script: "", busca: "", chips: "" };
      const [tit, ...resto] = p.split("\n");
      const ultimo = i === partes.length - 1 && partes.length > 2;
      return { ...novoSlide(ultimo ? "final" : "texto"), titulo: tit.trim(), corpo: resto.join(" ").trim(), etiqueta: "" };
    });
    st.slides = novos; st.sel = 0; salvar(); desenharTudo(); desenharLado();
    A.toast(`${novos.length} slides criados ✓`);
  }

  // ------------------------------------------------------------------
  // Entrada
  // ------------------------------------------------------------------
  async function abrir(pag) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    if (!st) carregar();
    // "Minha marca" sempre com as cores atuais da página Marca
    if (window.Marca) {
      PALETAS.marca = Marca.paletaCarrossel();
      if (st.paleta === "marca") st.pal = { ...PALETAS.marca };
    }
    pag.innerHTML = `<p class="muted">Abrindo o studio...</p>`;
    try {
      if (window.Marca) await Marca.carregarFontes();
      await Promise.all([F.forte(100), F.medio(40), F.leve(40), F.script(80), F.mono(30)].map((f) => document.fonts.load(f)));
    } catch { /* desenha com a fonte reserva */ }
    await carregarFotos();
    if (!pag.isConnected) return;
    tela(pag);
  }

  window.Carrossel = { abrir };
})();
