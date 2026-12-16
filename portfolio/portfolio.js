// =====================================================================
// portfolio.js: a PÁGINA PÚBLICA do portfólio (o link que vai pras marcas).
//
// De onde vêm os dados:
//  - No ar: tabela "portfolio" do Supabase (linha "principal").
//    Quem não está logado só vê se estiver PUBLICADO (regra do RLS).
//    Quem está logado no painel vê mesmo antes de publicar.
//  - Modo teste local (localhost / file://): o rascunho salvo no navegador.
//  - Prévia dentro do painel (?previa=1): o painel manda os dados ao vivo.
// Extra: ?imprimir=1 abre a janela de "Salvar como PDF" depois de desenhar.
// =====================================================================
(function () {
  "use strict";

  const CFG = window.APP_CONFIG || {};
  const params = new URLSearchParams(location.search);
  const PREVIA = params.has("previa");
  const IMPRIMIR = params.has("imprimir");
  const HOSTS_LOCAIS = ["localhost", "127.0.0.1", "::1", "[::1]", ""];
  const MODO_LOCAL = (location.protocol === "file:" || HOSTS_LOCAIS.includes(location.hostname)) && !params.has("supabase");
  const raiz = document.getElementById("portfolio");

  // ------------------------------------------------------------------
  // Utilidades (tudo que vem do usuário passa por esc / url)
  // ------------------------------------------------------------------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tem = (s) => String(s ?? "").trim() !== "";
  /** Só deixa passar http(s); imagens também podem ser data:image (modo local). */
  function url(u, { imagem = false } = {}) {
    u = String(u ?? "").trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (imagem && /^data:image\/(png|jpe?g|webp|gif|avif);base64,[\w+/=]+$/i.test(u)) return u;
    if (/^www\./i.test(u) || /^[\w-]+\.[a-z]{2,}([./?#]|$)/i.test(u)) return "https://" + u;
    return "";
  }
  const cor = (c, padrao) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : padrao);
  function luminancia(hex) {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  /** Texto em cima da cor de destaque: branco ou quase-preto, o que tiver mais contraste. */
  const textoSobre = (hex) => { const L = luminancia(hex); return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? "#FFFFFF" : "#16120F"; };
  /** Texto curto: o valor, ou (só na prévia) o exemplo apagadinho. */
  const t = (valor, exemplo) => (tem(valor) ? esc(valor) : PREVIA && exemplo ? `<span class="exemplo">${esc(exemplo)}</span>` : "");
  /** Título: *palavra* entre asteriscos sai na cor de destaque (e cursiva no tema Feh). */
  const dest = (s) => esc(s).replace(/\*(.+?)\*/g, "<em>$1</em>");
  const paragrafos = (s) => String(s || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const virgulas = (s) => String(s || "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
  const soDigitos = (s) => String(s || "").replace(/\D/g, "");
  const semArroba = (s) => String(s || "").trim().replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\/@?/i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  const slug = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "outros";
  const num2 = (i) => String(i).padStart(2, "0");

  const ICO = {
    email: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    whats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.5-4.3A8.5 8.5 0 1 1 20.5 11.6z"/><path d="M9 8.6c.2 2.6 2.6 5.2 5.4 5.6l1-1.2-1.8-.9-.8.7c-.9-.4-1.8-1.3-2.2-2.2l.7-.8-.9-1.8z"/></svg>',
    insta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.6 2.2 4.4 5 4.6"/></svg>',
    site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    seta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
    estrela: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10z"/></svg>',
    esq: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg>',
    dir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
  };

  // ------------------------------------------------------------------
  // Mídia dos trabalhos: vídeo enviado, foto, YouTube, Instagram, TikTok
  // ------------------------------------------------------------------
  function midia(item) {
    const u = url(item.url, { imagem: true });
    const capa = url(item.capa, { imagem: true });
    const linkExterno = (rotulo) => `
      <a class="midia-link" href="${esc(u)}" target="_blank" rel="noopener">
        ${capa ? `<img src="${esc(capa)}" alt="" loading="lazy">` : `<span class="midia-vazia">${ICO.play}</span>`}
        <span class="midia-selo">${esc(rotulo)} ${ICO.seta}</span>
      </a>`;
    if (!u) {
      if (capa) return `<div class="midia"><img src="${esc(capa)}" alt="" loading="lazy"></div>`;
      return PREVIA ? `<div class="midia vazia"><span>Envie um vídeo<br>ou cole um link</span></div>` : "";
    }
    const imprimir = `<a class="so-impressao" href="${esc(u)}">Assistir: ${esc(u)}</a>`;

    let m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i);
    if (m) {
      if (capa) return `<div class="midia">${linkExterno("Ver no YouTube")}</div>`;
      return `<div class="midia"><iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" title="Vídeo" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen></iframe>${imprimir}</div>`;
    }
    m = u.match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/i);
    if (m) {
      if (capa) return `<div class="midia">${linkExterno("Ver no Instagram")}</div>`;
      const tipo = m[1].toLowerCase() === "p" ? "p" : "reel";
      return `<div class="midia insta"><iframe src="https://www.instagram.com/${tipo}/${m[2]}/embed/" title="Post do Instagram" loading="lazy" scrolling="no"></iframe>${imprimir}</div>`;
    }
    m = u.match(/tiktok\.com\/.*\/video\/(\d+)/i);
    if (m) {
      if (capa) return `<div class="midia">${linkExterno("Ver no TikTok")}</div>`;
      return `<div class="midia tiktok"><iframe src="https://www.tiktok.com/embed/v2/${m[1]}" title="Vídeo do TikTok" loading="lazy" allow="encrypted-media" allowfullscreen></iframe>${imprimir}</div>`;
    }
    if (item.tipo === "video" || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u)) {
      return `<div class="midia video">
        <video src="${esc(u)}#t=0.1" ${capa ? `poster="${esc(capa)}"` : ""} playsinline preload="metadata" loop></video>
        <button class="play" type="button" aria-label="Tocar vídeo">${ICO.play}</button>
        <button class="velocidade" type="button" aria-label="Velocidade">1x</button>
        ${imprimir}
      </div>`;
    }
    if (item.tipo === "imagem" || /^data:image/i.test(u) || /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(u)) {
      return `<div class="midia"><img src="${esc(u)}" alt="${esc(item.titulo || item.marca || "")}" loading="lazy"></div>`;
    }
    return `<div class="midia">${linkExterno("Ver trabalho")}</div>`;
  }

  /** Faixa que corre sozinha (o conteúdo é duplicado pra emendar sem buraco). */
  const faixaCorrendo = (itensHtml, classe = "") => `
    <div class="faixa ${classe}"><div class="faixa-trilho">
      <div class="faixa-grupo">${itensHtml}</div><div class="faixa-grupo" aria-hidden="true">${itensHtml}</div>
    </div></div>`;

  /** Carrossel horizontal com setinhas. */
  const carrossel = (itensHtml, classe = "") => `
    <div class="carrossel ${classe}">
      <button class="carrossel-seta esq" type="button" aria-label="Anterior">${ICO.esq}</button>
      <div class="carrossel-trilho">${itensHtml}</div>
      <button class="carrossel-seta dir" type="button" aria-label="Próximo">${ICO.dir}</button>
    </div>`;

  // ------------------------------------------------------------------
  // DESENHO
  // ------------------------------------------------------------------
  function desenhar(D) {
    D = D || {};
    const cap = D.capa || {};
    const oc = D.ocultar || {};
    const con = D.contato || {};
    const pub = D.publico || {};
    const lista = (k) => (Array.isArray(D[k]) ? D[k] : []);
    const visivel = (k) => !oc[k];
    const primeiroNome = tem(cap.nome) ? cap.nome.trim().split(/\s+/)[0] : "";

    // --- tema e cores ---
    const temas = ["feh", "areia", "branco", "noite", "rosa"];
    const acento = cor(D.cor, "#F2A0A6");
    const html = document.documentElement;
    html.className = "t-" + (temas.includes(D.tema) ? D.tema : "feh") + " f-" + (["feh", "serifa", "moderna", "classica"].includes(D.fonte) ? D.fonte : "feh");
    html.style.setProperty("--acento", acento);
    html.style.setProperty("--acento-tx", textoSobre(acento));
    const fundoPersonalizado = cor(D.corFundo, "");
    if (fundoPersonalizado) {
      html.style.setProperty("--bg", fundoPersonalizado);
      html.classList.toggle("fundo-escuro", luminancia(fundoPersonalizado) < 0.2);
    } else html.style.removeProperty("--bg");
    if (tem(cap.nome)) document.title = `${cap.nome} · Portfólio UGC`;

    let n = 0;
    const titulo = (sobre, rotulo, sub) => `
      <div class="sec-topo">
        <p class="sobrelinha"><span class="sec-num">${num2(++n)}</span> ${esc(sobre)}</p>
        <h2>${rotulo}</h2>${sub ? `<p class="sec-sub">${sub}</p>` : ""}
      </div>`;

    // --- contatos ---
    const insta = semArroba(con.instagram || cap.arroba);
    const tiktok = semArroba(con.tiktok);
    const zap = soDigitos(con.whatsapp);
    const zapNum = zap.length >= 10 ? (zap.length <= 11 ? "55" + zap : zap) : "";
    const msgZap = (extra) => encodeURIComponent(`Oi${primeiroNome ? ", " + primeiroNome : ""}! Vim pelo seu portfólio${extra ? " e quero falar sobre: " + extra : " e quero falar sobre uma parceria"}.`);
    const linkZap = (extra) => (zapNum ? `https://wa.me/${zapNum}?text=${msgZap(extra)}` : "");
    const contatos = [
      zapNum && { ico: ICO.whats, rot: "WhatsApp", val: con.whatsapp, href: linkZap(), principal: true },
      tem(con.email) && { ico: ICO.email, rot: "E-mail", val: con.email.trim(), href: "mailto:" + con.email.trim() },
      insta && { ico: ICO.insta, rot: "Instagram", val: "@" + insta, href: "https://instagram.com/" + insta },
      tiktok && { ico: ICO.tiktok, rot: "TikTok", val: "@" + tiktok, href: "https://www.tiktok.com/@" + tiktok },
      url(con.site) && { ico: ICO.site, rot: "Site", val: con.site.replace(/^https?:\/\//, "").replace(/\/$/, ""), href: url(con.site) },
    ].filter(Boolean);
    const externo = (h) => (/^https?:/.test(h) ? ' target="_blank" rel="noopener"' : "");

    // --- dados de cada seção ---
    const trabs = lista("trabalhos").filter((x) => tem(x.url) || tem(x.capa) || PREVIA);
    const destaques = trabs.filter((x) => x.destaque);
    const servs = lista("servicos").filter((x) => tem(x.titulo) || PREVIA);
    const deps = lista("depoimentos").filter((x) => tem(x.texto));
    const faqs = lista("faq").filter((x) => tem(x.pergunta));
    const etapas = lista("etapas").filter((x) => tem(x.titulo));
    const marcas = lista("marcas").filter((x) => tem(x.nome) || tem(x.logo));
    const pacotes = lista("pacotes").filter((x) => tem(x.nome) || tem(x.preco));
    const mostra = {
      destaques: visivel("destaques") && (destaques.length || PREVIA),
      sobre: visivel("sobre") && (tem(D.sobre) || PREVIA),
      trabalhos: visivel("trabalhos") && trabs.length,
      servicos: visivel("servicos") && servs.length,
      etapas: visivel("etapas") && (etapas.length || PREVIA),
      depoimentos: visivel("depoimentos") && (deps.length || PREVIA),
      faq: visivel("faq") && (faqs.length || PREVIA),
      investimento: visivel("investimento") && pacotes.length,
    };

    // --- topo fixo ---
    const topoHtml = `
      <header class="topo" id="topo">
        <a class="topo-nome" href="#inicio">${t(cap.nome, "Seu nome")}</a>
        <nav class="topo-links">
          ${mostra.sobre ? `<a href="#sobre">Sobre</a>` : ""}
          ${mostra.trabalhos ? `<a href="#trabalhos">Conteúdos</a>` : ""}
          ${mostra.servicos ? `<a href="#servicos">Serviços</a>` : ""}
          ${mostra.investimento ? `<a href="#investimento">Investimento</a>` : ""}
          <a href="#contato">Contato</a>
        </nav>
        <a class="botao pequeno" href="#contato">${esc(cap.botaoTopo || "Trabalhe comigo")}</a>
      </header>`;

    // --- capa (hero) ---
    const foto = url(cap.foto, { imagem: true });
    const nichos = virgulas(cap.nichos);
    const chips = lista("depoimentos").filter((d) => tem(d.resultado) || tem(d.autor)).slice(0, 2);
    const heroHtml = `
      <section class="hero ${foto || PREVIA ? "" : "sem-foto-hero"}" id="inicio">
        <div class="hero-texto">
          ${tem(cap.disponibilidade) || PREVIA ? `<p class="selo-disp"><i></i>${t(cap.disponibilidade, "Agenda aberta para 2027")}</p>` : ""}
          <h1>${tem(cap.chamada) ? dest(cap.chamada) : t("", "Conteúdo de verdade que faz a sua marca vender")}</h1>
          <p class="hero-sub">${t(cap.frase, "Sou criadora UGC e influenciadora. Crio vídeos naturais, que parecem de cliente real e convertem em anúncio e no orgânico.")}</p>
          ${nichos.length ? `<ul class="nichos">${nichos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
          <div class="hero-acoes">
            <a class="botao" href="#contato">${esc(cap.botao || "Quero criar com você")} ${ICO.seta}</a>
            ${mostra.trabalhos ? `<a class="botao linha" href="#trabalhos">Ver conteúdos</a>` : ""}
          </div>
        </div>
        <div class="hero-foto ${foto ? "" : "sem-foto"}">
          ${foto ? `<img src="${esc(foto)}" alt="${esc(cap.nome || "")}">` : PREVIA ? `<span>Sua foto aqui</span>` : ""}
          ${tem(cap.arroba) ? `<span class="hero-arroba">@${esc(semArroba(cap.arroba))}</span>` : ""}
          ${chips.map((d, i) => `<div class="chip-flutuante c${i}">
            ${tem(d.resultado) ? `<b>${esc(d.resultado)}</b>` : ""}<span>${esc(d.autor || "")}</span>
          </div>`).join("")}
        </div>
      </section>`;

    // --- faixa de palavras ---
    const palavras = virgulas(D.palavras);
    const palavrasHtml = visivel("palavras") && palavras.length
      ? faixaCorrendo(palavras.map((p) => `<span>${esc(p)}</span><i>${ICO.estrela}</i>`).join(""), "faixa-palavras") : "";

    // --- números (contadores) ---
    const nums = lista("numeros").filter((x) => tem(x.valor) || (PREVIA && tem(x.rotulo)));
    const numerosHtml = visivel("numeros") && nums.length ? `
      <section class="numeros">
        ${nums.map((x) => `<div class="numero"><b data-contar="${esc(x.valor || "")}">${t(x.valor, "00 mil")}</b><span>${esc(x.rotulo || "")}</span></div>`).join("")}
      </section>` : "";

    // --- destaques (conteúdos que performaram) ---
    const destaquesHtml = mostra.destaques ? `
      <section class="sec destaques" id="destaques">
        ${titulo("Destaques", tem(D.destaquesTitulo) ? dest(D.destaquesTitulo) : "Conteúdos que <em>performaram</em>", tem(D.destaquesTexto) ? esc(D.destaquesTexto) : "")}
        ${destaques.length ? carrossel(destaques.map((x) => `
          <article class="destaque">
            ${midia(x)}
            <div class="destaque-info">
              ${tem(x.marca) ? `<p class="destaque-marca">${esc(x.marca)}</p>` : ""}
              ${tem(x.resultado) ? `<p class="destaque-metrica">${esc(x.resultado)}</p>` : ""}
              ${tem(x.resultadoRotulo) ? `<p class="destaque-rot">${esc(x.resultadoRotulo)}</p>` : ""}
            </div>
          </article>`).join("")) : `<p>${t("", "Marque “Mostrar nos destaques” nos trabalhos que tiveram os melhores resultados.")}</p>`}
      </section>` : "";

    // --- sobre (+ público) ---
    const idades = (pub.idades || []).filter((x) => tem(x.faixa) && Number(x.pct) > 0);
    const mulheres = Number(pub.mulheres) || 0, homens = Number(pub.homens) || 0;
    const temPublico = visivel("publico") && (mulheres || homens || idades.length || tem(pub.cidades) || tem(pub.texto));
    const maxIdade = Math.max(1, ...idades.map((x) => Number(x.pct)));
    const fotoSobre = url(D.sobreFoto, { imagem: true }) || foto;
    const sobreHtml = mostra.sobre ? `
      <section class="sec sobre ${fotoSobre ? "" : "sem-foto"}" id="sobre">
        <div class="sobre-foto">${fotoSobre ? `<img src="${esc(fotoSobre)}" alt="" loading="lazy">` : ""}</div>
        <div class="sobre-texto">
          ${titulo("Sobre mim", tem(D.sobreTitulo) ? dest(D.sobreTitulo) : `Prazer, eu sou ${tem(primeiroNome) ? esc(primeiroNome) : t("", "Seu nome")}`)}
          <div class="sobre-corpo">${tem(D.sobre) ? paragrafos(D.sobre) : `<p>${t("", "Conte quem você é, sobre o que fala, como é a sua comunidade e por que as pessoas confiam nas suas indicações.")}</p>`}</div>
          ${tem(D.sobreResultados) ? `<div class="sobre-resultados">${paragrafos(D.sobreResultados)}</div>` : ""}
          ${tem(cap.cidade) ? `<p class="sobre-cidade">📍 ${esc(cap.cidade)}</p>` : ""}
          ${zapNum ? `<a class="botao" href="${esc(linkZap())}" target="_blank" rel="noopener">${ICO.whats} Fale comigo</a>` : ""}
        </div>
        ${temPublico ? `<div class="publico">
          <p class="sobrelinha">Meu público${tem(pub.fonte) ? ` <span class="fonte">· ${esc(pub.fonte)}</span>` : ""}</p>
          ${tem(pub.texto) ? `<p class="publico-texto">${esc(pub.texto)}</p>` : ""}
          <div class="publico-grade">
            ${mulheres || homens ? `<div class="cartao-p"><h3>Gênero</h3>
              <div class="genero-barra"><span style="width:${(mulheres / (mulheres + homens || 1)) * 100}%"></span></div>
              <div class="genero-leg"><div><b>${mulheres}%</b> mulheres</div><div><b>${homens}%</b> homens</div></div></div>` : ""}
            ${idades.length ? `<div class="cartao-p"><h3>Idade</h3><div class="idades">${idades.map((x) =>
              `<div class="idade"><span>${esc(x.faixa)}</span><div class="idade-trilho"><i style="width:${(Number(x.pct) / maxIdade) * 100}%"></i></div><b>${Number(x.pct)}%</b></div>`).join("")}</div></div>` : ""}
            ${tem(pub.cidades) ? `<div class="cartao-p"><h3>Principais cidades</h3><ol class="cidades">${virgulas(pub.cidades).map((c) => `<li>${esc(c)}</li>`).join("")}</ol></div>` : ""}
          </div>
        </div>` : ""}
      </section>` : "";

    // --- marcas (faixa de logos) ---
    const marcasHtml = visivel("marcas") && (marcas.length || PREVIA) ? `
      <section class="marcas" id="marcas">
        <p class="marcas-titulo">${tem(D.marcasTitulo) ? dest(D.marcasTitulo) : "Marcas que já confiaram no meu trabalho"}</p>
        ${marcas.length ? faixaCorrendo(marcas.map((m) => {
          const logo = url(m.logo, { imagem: true });
          return `<span class="marca-item">${logo ? `<img src="${esc(logo)}" alt="${esc(m.nome || "")}" title="${esc(m.nome || "")}" loading="lazy">` : esc(m.nome)}</span>`;
        }).join(""), "faixa-marcas") : `<p class="marcas-titulo">${t("", "Adicione as marcas (nome ou logo).")}</p>`}
      </section>` : "";

    // --- trabalhos por categoria ---
    const cats = [];
    for (const x of trabs) {
      const c = tem(x.categoria) ? x.categoria.trim() : "Outros";
      let g = cats.find((k) => k.nome === c);
      if (!g) cats.push((g = { nome: c, id: "cat-" + slug(c), itens: [] }));
      g.itens.push(x);
    }
    const cartaoTrabalho = (x) => `
      <article class="trabalho">
        ${midia(x)}
        <div class="trabalho-info">
          <p class="trabalho-marca">${t(x.marca, "Marca")}</p>
          ${tem(x.titulo) ? `<p class="trabalho-tit">${esc(x.titulo)}</p>` : ""}
          ${tem(x.resultado) ? `<p class="trabalho-res">${esc(x.resultado)}${tem(x.resultadoRotulo) ? ` <span>${esc(x.resultadoRotulo)}</span>` : ""}</p>` : ""}
        </div>
      </article>`;
    const trabalhosHtml = mostra.trabalhos ? `
      <section class="sec trabalhos" id="trabalhos">
        ${titulo("Portfólio", tem(D.trabalhosTitulo) ? dest(D.trabalhosTitulo) : "Que tipo de conteúdo <em>você precisa?</em>", tem(D.trabalhosTexto) ? esc(D.trabalhosTexto) : "")}
        ${cats.length > 1 ? `<div class="cat-abas" role="tablist">
          <button class="cat-aba ativo" type="button" data-cat="todas">Todos <small>${trabs.length}</small></button>
          ${cats.map((c) => `<button class="cat-aba" type="button" data-cat="${c.id}">${esc(c.nome)} <small>${c.itens.length}</small></button>`).join("")}
        </div>` : ""}
        <div class="cat-grupos">
          ${cats.map((c) => `<div class="cat-grupo" data-grupo="${c.id}" id="${c.id}">
            ${cats.length > 1 ? `<h3 class="cat-nome">${esc(c.nome)} <span>Deslize pro lado →</span></h3>` : ""}
            ${carrossel(c.itens.map(cartaoTrabalho).join(""))}
          </div>`).join("")}
        </div>
      </section>` : "";

    // --- serviços ---
    const servicosHtml = mostra.servicos ? `
      <section class="sec servicos" id="servicos">
        ${titulo("Serviços", tem(D.servicosTitulo) ? dest(D.servicosTitulo) : "Como eu posso <em>te ajudar</em>")}
        <div class="servicos-grade">
          ${servs.map((s, i) => `<article class="servico ${tem(s.selo) ? "com-selo" : ""}">
            ${tem(s.selo) ? `<span class="servico-selo">${esc(s.selo)}</span>` : ""}
            <span class="servico-num">${num2(i + 1)}</span>
            <h3>${t(s.titulo, "Nome do serviço")}</h3>
            <p>${t(s.descricao, "A promessa desse serviço em uma frase.")}</p>
            ${virgulas(s.itens).length ? `<ul>${virgulas(s.itens).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
            ${D.mostrarPrecos && tem(s.preco) ? `<p class="preco">${esc(s.preco)}</p>` : ""}
            <a class="botao ${tem(s.selo) ? "" : "linha"}" href="${esc(linkZap(s.titulo) || "#contato")}"${externo(linkZap(s.titulo))}>Quero esse ${ICO.seta}</a>
          </article>`).join("")}
        </div>
        ${tem(D.servicosNota) ? `<p class="nota">${esc(D.servicosNota)}</p>` : ""}
      </section>` : "";

    // --- investimento (pacotes em abas por tipo) ---
    const grupos = [];
    for (const p of pacotes) {
      const g0 = tem(p.grupo) ? p.grupo.trim() : "Pacotes";
      let g = grupos.find((k) => k.nome === g0);
      if (!g) grupos.push((g = { nome: g0, id: "pac-" + slug(g0), itens: [] }));
      g.itens.push(p);
    }
    const descGrupo = (D.investimentoGrupos || {});
    const precoHtml = (v) => {
      const m = String(v).trim().match(/^(R\$\s*)?(.*)$/i);
      return /^\d/.test(m[2]) ? `<small>R$</small>${esc(m[2])}` : esc(v);
    };
    const investimentoHtml = mostra.investimento ? `
      <section class="sec investimento" id="investimento">
        ${titulo("Investimento", tem(D.investimentoTitulo) ? dest(D.investimentoTitulo) : "Pacotes pensados <em>pra sua marca</em>")}
        ${grupos.length > 1 ? `<div class="pac-abas" role="tablist">${grupos.map((g, i) => `<button class="pac-aba ${i ? "" : "ativo"}" type="button" data-pac="${g.id}">${esc(g.nome)}</button>`).join("")}</div>` : ""}
        ${grupos.map((g, i) => `<div class="pac-grupo" data-pgrupo="${g.id}" ${i ? "hidden" : ""}>
          ${grupos.length > 1 ? `<h3 class="so-impressao">${esc(g.nome)}</h3>` : ""}
          ${tem(descGrupo[g.nome]) ? `<p class="pac-grupo-desc">${esc(descGrupo[g.nome])}</p>` : ""}
          <div class="pac-grade">${g.itens.map((p) => `<article class="pacote ${tem(p.selo) ? "com-selo" : ""}">
            ${tem(p.selo) ? `<span class="servico-selo">${esc(p.selo)}</span>` : ""}
            <p class="pacote-nome">${esc(p.nome || "")}</p>
            ${tem(p.preco) ? `<p class="pacote-preco">${precoHtml(p.preco)}</p>` : ""}
            ${tem(p.tipo) ? `<p class="pacote-tipo">${esc(p.tipo)}</p>` : ""}
            ${virgulas(p.itens).length ? `<ul>${virgulas(p.itens).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<ul></ul>"}
            ${tem(p.economia) ? `<p class="pacote-economia">${esc(p.economia)}</p>` : ""}
            <a class="botao ${tem(p.selo) ? "" : "linha"}" href="${esc(linkZap(`${g.nome}: ${p.nome}`) || "#contato")}"${externo(linkZap("x"))}>Quero esse ${ICO.seta}</a>
          </article>`).join("")}</div>
        </div>`).join("")}
        ${tem(D.investimentoNota) ? `<div class="pac-nota">${paragrafos(D.investimentoNota)}</div>` : ""}
      </section>` : "";

    // --- etapas ---
    const etapasHtml = mostra.etapas ? `
      <section class="sec etapas" id="etapas">
        ${titulo("Como funciona", tem(D.etapasTitulo) ? dest(D.etapasTitulo) : "Do briefing à entrega, <em>sem dor de cabeça</em>")}
        ${etapas.length ? `<ol class="etapas-lista">${etapas.map((e, i) => `<li>
          <span class="etapa-num">${num2(i + 1)}</span>
          <div><h3>${esc(e.titulo)}</h3>${tem(e.descricao) ? `<p>${esc(e.descricao)}</p>` : ""}</div>
        </li>`).join("")}</ol>` : `<p>${t("", "Descreva as etapas: briefing, roteiro, gravação, ajustes, entrega.")}</p>`}
      </section>` : "";

    // --- depoimentos ---
    const depoimentosHtml = mostra.depoimentos ? `
      <section class="sec depoimentos" id="depoimentos">
        ${titulo("Depoimentos", tem(D.depoimentosTitulo) ? dest(D.depoimentosTitulo) : "O que as marcas <em>dizem</em>")}
        ${deps.length ? carrossel(deps.map((d) => {
          const logo = url(d.logo, { imagem: true });
          return `<figure class="depoimento">
            ${logo ? `<img class="depoimento-logo" src="${esc(logo)}" alt="" loading="lazy">` : ""}
            ${tem(d.resultado) ? `<p class="depoimento-res">${esc(d.resultado)}</p>` : ""}
            <blockquote>“${esc(d.texto)}”</blockquote>
            <figcaption>${tem(d.autor) ? `<b>${esc(d.autor)}</b>` : ""}${tem(d.cargo) ? `<span>${esc(d.cargo)}</span>` : ""}</figcaption>
          </figure>`;
        }).join(""), "carrossel-dep") : `<p>${t("", "Cole aqui elogios que marcas e agências já te mandaram.")}</p>`}
      </section>` : "";

    // --- perguntas frequentes ---
    const faqHtml = mostra.faq ? `
      <section class="sec faq" id="faq">
        ${titulo("Dúvidas", tem(D.faqTitulo) ? dest(D.faqTitulo) : "Perguntas que <em>eu sempre recebo</em>")}
        ${faqs.length ? `<div class="faq-lista">${faqs.map((f, i) => `<details class="faq-item" ${i === 0 ? "open" : ""}>
          <summary>${esc(f.pergunta)}<i></i></summary>
          <div class="faq-resp">${paragrafos(f.resposta)}</div>
        </details>`).join("")}</div>` : `<p>${t("", "Adicione as perguntas que as marcas mais fazem (prazos, direitos de uso, pagamento...).")}</p>`}
      </section>` : "";

    // --- contato final ---
    const contatoHtml = `
      <section class="contato" id="contato">
        ${tem(con.disponibilidade) || PREVIA ? `<p class="selo-disp"><i></i>${t(con.disponibilidade, "Respondo em até 24h")}</p>` : ""}
        <h2>${tem(con.chamada) ? dest(con.chamada) : t("", "Bora criar o seu próximo conteúdo?")}</h2>
        ${tem(con.texto) || PREVIA ? `<p class="contato-texto">${t(con.texto, "Me conta sobre a sua marca e o objetivo da campanha.")}</p>` : ""}
        <div class="contatos">
          ${contatos.length ? contatos.map((c) => `<a class="contato-item ${c.principal ? "principal" : ""}" href="${esc(c.href)}"${externo(c.href)}>${c.ico}<span><small>${c.rot}</small>${esc(c.val)}</span></a>`).join("")
            : PREVIA ? `<p>${t("", "Preencha WhatsApp, e-mail e redes na seção Contato.")}</p>` : ""}
        </div>
        ${zapNum && con.formulario !== false ? `
        <form class="form-contato" novalidate>
          <p class="form-tit">Ou me manda os detalhes por aqui:</p>
          <div class="form-grade">
            <input name="nome" placeholder="Seu nome" autocomplete="name">
            <input name="marca" placeholder="Marca / empresa" autocomplete="organization">
            <select name="interesse"><option value="">O que você procura?</option>${servs.filter((s) => tem(s.titulo)).map((s) => `<option>${esc(s.titulo)}</option>`).join("")}<option>Ainda não sei</option></select>
            <textarea name="msg" rows="3" placeholder="Conta um pouco da campanha (produto, prazo, objetivo)"></textarea>
          </div>
          <button class="botao" type="submit">${ICO.whats} Enviar pelo WhatsApp</button>
        </form>` : ""}
      </section>
      <footer class="rodape">
        <div><b>${t(cap.nome, "Seu nome")}</b>${tem(cap.titulo) ? `<span>${esc(cap.titulo)}</span>` : ""}</div>
        <nav>
          <a href="#inicio">Início</a>
          ${mostra.trabalhos ? `<a href="#trabalhos">Conteúdos</a>` : ""}
          ${mostra.servicos ? `<a href="#servicos">Serviços</a>` : ""}
          <a href="#contato">Contato</a>
        </nav>
        <span>Atualizado em ${new Date(D.atualizado || Date.now()).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</span>
      </footer>`;

    raiz.innerHTML = `
      ${D._rascunho ? `<div class="faixa-rascunho">Só você está vendo: este portfólio ainda não foi publicado.</div>` : ""}
      ${topoHtml}${heroHtml}${palavrasHtml}${numerosHtml}
      <main>${destaquesHtml}${sobreHtml}${marcasHtml}${trabalhosHtml}${servicosHtml}${investimentoHtml}${etapasHtml}${depoimentosHtml}${faqHtml}</main>
      ${contatoHtml}`;

    ativar({ zapNum, primeiroNome });
  }

  // ------------------------------------------------------------------
  // INTERAÇÕES (refeitas a cada desenho)
  // ------------------------------------------------------------------
  function ativar({ zapNum, primeiroNome }) {
    // abas de categoria
    const abas = raiz.querySelectorAll(".cat-aba");
    abas.forEach((b) => b.addEventListener("click", () => {
      abas.forEach((x) => x.classList.toggle("ativo", x === b));
      raiz.querySelectorAll(".cat-grupo").forEach((g) => { g.hidden = b.dataset.cat !== "todas" && g.dataset.grupo !== b.dataset.cat; });
    }));

    // abas de pacotes
    const pabas = raiz.querySelectorAll(".pac-aba");
    pabas.forEach((b) => b.addEventListener("click", () => {
      pabas.forEach((x) => x.classList.toggle("ativo", x === b));
      raiz.querySelectorAll(".pac-grupo").forEach((g) => { g.hidden = g.dataset.pgrupo !== b.dataset.pac; });
    }));

    // setinhas dos carrosséis
    raiz.querySelectorAll(".carrossel").forEach((c) => {
      const trilho = c.querySelector(".carrossel-trilho");
      const atualizar = () => {
        c.classList.toggle("no-inicio", trilho.scrollLeft < 8);
        c.classList.toggle("no-fim", trilho.scrollLeft + trilho.clientWidth > trilho.scrollWidth - 8);
      };
      c.querySelectorAll(".carrossel-seta").forEach((s) => s.addEventListener("click", () => {
        trilho.scrollBy({ left: (s.classList.contains("esq") ? -1 : 1) * trilho.clientWidth * 0.85, behavior: "smooth" });
      }));
      trilho.addEventListener("scroll", atualizar, { passive: true });
      requestAnimationFrame(atualizar);
    });

    // vídeos: tocar/pausar e velocidade
    raiz.querySelectorAll(".midia.video").forEach((m) => {
      const v = m.querySelector("video");
      const alternar = () => {
        if (v.paused) {
          raiz.querySelectorAll(".midia.video video").forEach((o) => { if (o !== v) o.pause(); });
          v.play();
        } else v.pause();
      };
      m.querySelector(".play").addEventListener("click", alternar);
      v.addEventListener("click", alternar);
      v.addEventListener("play", () => m.classList.add("tocando"));
      v.addEventListener("pause", () => m.classList.remove("tocando"));
      const vel = m.querySelector(".velocidade");
      vel.addEventListener("click", () => {
        v.playbackRate = v.playbackRate === 1 ? 1.5 : v.playbackRate === 1.5 ? 2 : 1;
        vel.textContent = v.playbackRate + "x";
      });
    });

    // formulário vira mensagem pronta no WhatsApp
    const form = raiz.querySelector(".form-contato");
    if (form) form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      const linhas = [
        `Oi${primeiroNome ? ", " + primeiroNome : ""}! Vim pelo seu portfólio.`,
        f.nome && `Sou ${f.nome}${f.marca ? ", da " + f.marca : ""}.`,
        !f.nome && f.marca && `Sou da ${f.marca}.`,
        f.interesse && `Tenho interesse em: ${f.interesse}.`,
        f.msg && `\n${f.msg}`,
      ].filter(Boolean);
      window.open(`https://wa.me/${zapNum}?text=${encodeURIComponent(linhas.join(" "))}`, "_blank", "noopener");
    });

    // topo ganha fundo ao rolar
    const topo = raiz.querySelector(".topo");
    const rolou = () => topo && topo.classList.toggle("rolou", window.scrollY > 20);
    window.onscroll = rolou; rolou();

    // contadores (só na página pública; na prévia fica o número final)
    if (!PREVIA && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const obs = new IntersectionObserver((ents) => ents.forEach((en) => {
        if (!en.isIntersecting) return;
        obs.unobserve(en.target);
        contar(en.target);
      }), { threshold: 0.5 });
      raiz.querySelectorAll("[data-contar]").forEach((el) => { if (/\d/.test(el.dataset.contar)) obs.observe(el); });
    }
    // entrada suave das seções
    if (!PREVIA && "IntersectionObserver" in window) {
      const obs2 = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("visto"); obs2.unobserve(en.target); } }), { threshold: 0.08 });
      raiz.querySelectorAll(".sec, .numeros, .contato").forEach((s) => { s.classList.add("surge"); obs2.observe(s); });
    }
  }

  /** "140M+" conta de 0 até 140 e mantém o que vem antes/depois do número. */
  function contar(el) {
    const txt = el.dataset.contar;
    const m = txt.match(/^(\D*)([\d.,]+)(.*)$/);
    if (!m) return;
    const usaVirgulaDecimal = /,\d{1,2}$/.test(m[2]);
    const alvo = parseFloat(usaVirgulaDecimal ? m[2].replace(/\./g, "").replace(",", ".") : m[2].replace(/[.,](?=\d{3}\b)/g, ""));
    if (!isFinite(alvo) || alvo <= 0) return;
    const casas = usaVirgulaDecimal ? m[2].split(",")[1].length : 0;
    const inicio = performance.now(), dur = 1400;
    const passo = (agora) => {
      const p = Math.min(1, (agora - inicio) / dur);
      const v = alvo * (1 - Math.pow(1 - p, 3));
      el.textContent = p < 1 ? m[1] + v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }) + m[3] : txt;
      if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  function mensagem(titulo, texto) {
    document.documentElement.className = "t-feh f-feh";
    raiz.innerHTML = `<div class="aviso-pagina"><h1>${esc(titulo)}</h1><p>${esc(texto)}</p></div>`;
  }

  // ------------------------------------------------------------------
  // CARREGAR
  // ------------------------------------------------------------------
  async function carregar() {
    if (PREVIA) {
      window.addEventListener("message", (e) => {
        if (e.origin !== location.origin || !e.data || e.data.tipo !== "portfolio-dados") return;
        const y = window.scrollY;
        desenhar(e.data.dados);
        window.scrollTo(0, y);
        if (e.data.irPara) document.getElementById(e.data.irPara)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      if (window.parent !== window) window.parent.postMessage({ tipo: "portfolio-pronto" }, location.origin);
      return;
    }

    let dados = null;
    if (MODO_LOCAL) {
      try { dados = JSON.parse(localStorage.getItem("portfolio_local") || "null"); } catch { /* vazio */ }
      if (!dados) return mensagem("Portfólio vazio", "Monte o seu portfólio na aba Portfólio do painel e clique em Salvar.");
    } else {
      const ok = /^https:\/\//.test(CFG.SUPABASE_URL || "") && CFG.SUPABASE_ANON_KEY && window.supabase;
      if (!ok) return mensagem("Portfólio indisponível", "Não foi possível carregar agora. Tente de novo em instantes.");
      try {
        const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
        const { data, error } = await sb.from("portfolio").select("dados, publicado, updated_at").eq("id", "principal").maybeSingle();
        if (error) throw error;
        if (!data) return mensagem("Em breve", "Este portfólio ainda não foi publicado.");
        dados = { ...(data.dados || {}), atualizado: data.updated_at, _rascunho: !data.publicado };
      } catch (e) {
        console.error(e);
        return mensagem("Portfólio indisponível", "Não foi possível carregar agora. Tente de novo em instantes.");
      }
    }
    desenhar(dados);
    if (location.hash.length > 1) { try { document.querySelector(location.hash)?.scrollIntoView(); } catch { /* ok */ } }
    if (IMPRIMIR) {
      raiz.querySelectorAll(".surge").forEach((s) => s.classList.add("visto"));
      await Promise.all([...document.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
      setTimeout(() => window.print(), 500);
    }
  }

  carregar();
})();
