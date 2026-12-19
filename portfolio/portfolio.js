// =====================================================================
// portfolio.js: a PÁGINA PÚBLICA do portfólio (o link que vai pras marcas).
//
// De onde vêm os dados:
//  - No ar: tabela "portfolio" do Supabase (linha "principal").
//    Quem não está logado só vê se estiver PUBLICADO (regra do RLS).
//    Quem está logado no painel vê mesmo antes de publicar.
//  - Modo teste local (localhost / file://): o rascunho salvo no navegador.
//  - Prévia dentro do painel (?previa=1): o painel manda os dados ao vivo.
// Extras: ?imprimir=1 abre a janela de "Salvar como PDF" depois de desenhar.
//         ?lang=en abre direto em inglês (o padrão é português).
//
// IDIOMA: cada texto pode ter uma versão em inglês no campo "<nome>_en"
// (ex: "frase" e "frase_en"). Sem a versão em inglês, aparece o português.
// Categorias e abas de pacotes são traduzidas pelo dicionário D.termosEn.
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
  // Idioma
  // ------------------------------------------------------------------
  let L = (() => {
    const p = (params.get("lang") || "").toLowerCase();
    if (p === "en" || p === "pt") return p;
    try { return localStorage.getItem("portfolio_idioma") === "en" && !PREVIA ? "en" : "pt"; } catch { return "pt"; }
  })();
  let ultimoD = null;
  let primeiroDesenho = true;

  const UI = {
    pt: {
      sobre: "Sobre", conteudos: "Conteúdos", servicos: "Serviços", metricas: "Métricas", investimento: "Investimento", contato: "Contato", inicio: "Início",
      trabalheComigo: "Trabalhe comigo", queroCriar: "Quero criar com você", verConteudos: "Ver conteúdos",
      sobreMim: "Sobre mim", faleComigo: "Fale comigo", oie: (n) => `Oie! Eu sou a *${n}*`,
      marcasTit: "Marcas que confiam no meu trabalho",
      destaques: "Destaques", destaquesTit: "Conteúdos que *performaram*",
      categorias: "Categorias", trabTit: "Que tipo de conteúdo *você precisa?*",
      trabDica: "Clique na categoria para ver os conteúdos. Deslize para o lado ou use as setinhas para ver mais.",
      todos: "Todos", nConteudos: (n) => (n === 1 ? "1 conteúdo" : `${n} conteúdos`), deslize: "Deslize para o lado",
      servTit: "O que podemos *criar juntos?*", queroEsse: "Quero esse",
      metTit: "Minhas *métricas*", metSub: "Números reais das minhas redes, direto dos insights.",
      publico: "Meu público", genero: "Gênero", mulheres: "mulheres", homens: "homens", idade: "Idade", cidades: "Principais cidades", fonte: "Fonte",
      invTit: "Pacotes pensados *pra sua marca*",
      comoFunciona: "Como funciona", etapasTit: "Do briefing à entrega, *sem dor de cabeça*",
      feedbacks: "Feedbacks", depTit: "O que as marcas *dizem*", depSub: "Feedback de marcas que confiaram no meu trabalho.",
      duvidas: "Dúvidas", faqTit: "Perguntas que *eu sempre recebo*",
      contTit: "Vamos trabalhar *juntos?*",
      formTit: "Prefere mandar os detalhes por aqui?", fNome: "Seu nome", fEmail: "Seu e-mail", fMarca: "Marca / empresa",
      fFormato: "Formato", fFormatoOp: "Que tipo de conteúdo?", fPrazo: "Prazo", fPrazoPh: "Ex: até 20/01", fQtd: "Quantidade", fQtdPh: "Ex: 3 vídeos",
      fMsg: "Conta um pouco da campanha (produto, objetivo...)", fZap: "Enviar pelo WhatsApp", fEmailBtn: "Enviar por e-mail", fNaoSei: "Ainda não sei",
      fFalta: "Preencha seu nome e o que você precisa 🙂",
      oiZap: (n) => `Oi${n ? ", " + n : ""}! Vim pelo seu portfólio`, sobreAssunto: (x) => ` e quero falar sobre: ${x}`, parceria: " e quero falar sobre uma parceria",
      mNome: "Nome", mEmail: "E-mail", mMarca: "Marca", mFormato: "Formato", mPrazo: "Prazo", mQtd: "Quantidade", assunto: "Parceria pelo portfólio",
      rascunho: "Só você está vendo: este portfólio ainda não foi publicado.",
      verNo: (x) => `Ver no ${x}`, verTrabalho: "Ver trabalho", assistir: "Assistir", exemplo: "Exemplo",
      vazioFoto: "Sua foto aqui", vazioMidia: "Envie um vídeo<br>ou cole um link",
      tocar: "Tocar vídeo", velocidade: "Velocidade", anterior: "Anterior", proximo: "Próximo",
      emBreve: "Em breve", naoPublicado: "Este portfólio ainda não foi publicado.", indisponivel: "Portfólio indisponível", tenteDeNovo: "Não foi possível carregar agora. Tente de novo em instantes.",
      tituloPagina: (n) => `${n} · Portfólio UGC`,
    },
    en: {
      sobre: "About", conteudos: "Content", servicos: "Services", metricas: "Metrics", investimento: "Pricing", contato: "Contact", inicio: "Home",
      trabalheComigo: "Work with me", queroCriar: "Let's create together", verConteudos: "See my work",
      sobreMim: "About me", faleComigo: "Talk to me", oie: (n) => `Hi! I'm *${n}*`,
      marcasTit: "Brands that trust my work",
      destaques: "Highlights", destaquesTit: "Content that *performed*",
      categorias: "Categories", trabTit: "What kind of content *do you need?*",
      trabDica: "Click a category to see the content. Swipe sideways or use the arrows to see more.",
      todos: "All", nConteudos: (n) => (n === 1 ? "1 video" : `${n} videos`), deslize: "Swipe sideways",
      servTit: "What can we *create together?*", queroEsse: "I want this",
      metTit: "My *metrics*", metSub: "Real numbers from my social media, straight from the insights.",
      publico: "My audience", genero: "Gender", mulheres: "women", homens: "men", idade: "Age", cidades: "Top cities", fonte: "Source",
      invTit: "Packages designed *for your brand*",
      comoFunciona: "How it works", etapasTit: "From brief to delivery, *hassle-free*",
      feedbacks: "Feedback", depTit: "What brands *say*", depSub: "Feedback from brands that trusted my work.",
      duvidas: "FAQ", faqTit: "Questions *I always get*",
      contTit: "Let's work *together?*",
      formTit: "Prefer to send the details here?", fNome: "Your name", fEmail: "Your e-mail", fMarca: "Brand / company",
      fFormato: "Format", fFormatoOp: "What kind of content?", fPrazo: "Deadline", fPrazoPh: "E.g. by Jan 20", fQtd: "Quantity", fQtdPh: "E.g. 3 videos",
      fMsg: "Tell me a bit about the campaign (product, goal...)", fZap: "Send via WhatsApp", fEmailBtn: "Send via e-mail", fNaoSei: "Not sure yet",
      fFalta: "Please fill in your name and what you need 🙂",
      oiZap: (n) => `Hi${n ? " " + n : ""}! I found your portfolio`, sobreAssunto: (x) => ` and I'd like to talk about: ${x}`, parceria: " and I'd like to talk about a partnership",
      mNome: "Name", mEmail: "E-mail", mMarca: "Brand", mFormato: "Format", mPrazo: "Deadline", mQtd: "Quantity", assunto: "Partnership via portfolio",
      rascunho: "Only you can see this: this portfolio hasn't been published yet.",
      verNo: (x) => `Watch on ${x}`, verTrabalho: "See work", assistir: "Watch", exemplo: "Example",
      vazioFoto: "Your photo here", vazioMidia: "Upload a video<br>or paste a link",
      tocar: "Play video", velocidade: "Speed", anterior: "Previous", proximo: "Next",
      emBreve: "Coming soon", naoPublicado: "This portfolio hasn't been published yet.", indisponivel: "Portfolio unavailable", tenteDeNovo: "Couldn't load right now. Please try again in a moment.",
      tituloPagina: (n) => `${n} · UGC Portfolio`,
    },
  };
  const ui = (k, ...a) => { const v = UI[L][k] ?? UI.pt[k]; return typeof v === "function" ? v(...a) : v; };

  // ------------------------------------------------------------------
  // Utilidades (tudo que vem do usuário passa por esc / url)
  // ------------------------------------------------------------------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tem = (s) => String(s ?? "").trim() !== "";
  /** Só deixa passar http(s); imagens também podem ser data:image (modo local). */
  function url(u, { imagem = false } = {}) {
    u = String(u ?? "").trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (imagem && /^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml);base64,[\w+/=]+$/i.test(u)) return u;
    if (/^www\./i.test(u) || /^[\w-]+\.[a-z]{2,}([./?#]|$)/i.test(u)) return "https://" + u;
    return "";
  }
  const cor = (c, padrao) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : padrao);
  function luminancia(hex) {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  /** Texto em cima da cor de destaque: branco ou quase-preto, o que tiver mais contraste. */
  const textoSobre = (hex) => { const L2 = luminancia(hex); return 1.05 / (L2 + 0.05) >= (L2 + 0.05) / 0.05 ? "#FFFFFF" : "#1E1A1B"; };
  /** Texto de um campo no idioma atual (cai no português se não tiver tradução). */
  const tr = (o, k) => (o ? (L === "en" && tem(o[k + "_en"]) ? o[k + "_en"] : o[k]) : "");
  /** Termo de dicionário (categorias, abas de pacotes). */
  let termos = {};
  const termo = (s) => (L === "en" && tem(termos[s]) ? termos[s] : s);
  /** Números: em inglês, troca vírgula por ponto (1,3M -> 1.3M) e "mil" por K. */
  const numero = (v) => (L === "en" ? String(v ?? "").replace(/[.,]/g, (c) => (c === "," ? "." : ",")).replace(/\s?mil\b/gi, "K") : String(v ?? ""));
  /** Campo com número dentro (resultado, economia): a tradução vale como está; sem ela, converte o português. */
  const trn = (o, k) => (o ? (L === "en" && tem(o[k + "_en"]) ? o[k + "_en"] : numero(o[k])) : "");
  /** Texto curto: o valor, ou (só na prévia) o exemplo apagadinho. */
  const t = (valor, exemplo) => (tem(valor) ? esc(valor) : PREVIA && exemplo ? `<span class="exemplo">${esc(exemplo)}</span>` : "");
  /** Título: *palavra* entre asteriscos sai em destaque (itálico rosa). */
  const dest = (s) => esc(s).replace(/\*(.+?)\*/g, "<em>$1</em>");
  const paragrafos = (s) => String(s || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, "<br>").replace(/\*(.+?)\*/g, "<b>$1</b>")}</p>`).join("");
  const virgulas = (s) => String(s || "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
  const soDigitos = (s) => String(s || "").replace(/\D/g, "");
  const semArroba = (s) => String(s || "").trim().replace(/^https?:\/\/(www\.)?(instagram|tiktok|youtube)\.com\/@?/i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  const slug = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "outros";
  const num2 = (i) => String(i).padStart(2, "0");

  const ICO = {
    email: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    whats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.5-4.3A8.5 8.5 0 1 1 20.5 11.6z"/><path d="M9 8.6c.2 2.6 2.6 5.2 5.4 5.6l1-1.2-1.8-.9-.8.7c-.9-.4-1.8-1.3-2.2-2.2l.7-.8-.9-1.8z"/></svg>',
    insta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.6 2.2 4.4 5 4.6"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9.2 5 2.8-5 2.8z" fill="currentColor"/></svg>',
    site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    seta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
    estrela: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10z"/></svg>',
    local: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    coracao: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5s-8-4.9-8-10.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/></svg>',
    esq: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg>',
    dir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    aspas: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 18v-5.5C4 8.4 6.1 6 10 5l.6 1.6C8.3 7.4 7.4 8.8 7.3 11H10v7zm10 0v-5.5c0-4.1 2.1-6.5 6-7.5l.6 1.6c-2.3.8-3.2 2.2-3.3 4.4H20v7z"/></svg>',
  };
  const icoRede = (rede) => (/insta/i.test(rede) ? ICO.insta : /tik/i.test(rede) ? ICO.tiktok : /you/i.test(rede) ? ICO.youtube : ICO.estrela);

  /** Estrela "explosão" (como no Canva) atrás da foto. */
  function explosao(pontas = 14, r1 = 50, r2 = 31) {
    const pts = [];
    for (let i = 0; i < pontas * 2; i++) {
      const r = i % 2 ? r2 : r1, a = (Math.PI * i) / pontas - Math.PI / 2;
      pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`);
    }
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="${pts.join(" ")}"/></svg>`;
  }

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
      return PREVIA ? `<div class="midia vazia"><span>${ui("vazioMidia")}</span></div>` : "";
    }
    const imprimir = `<a class="so-impressao" href="${esc(u)}">${ui("assistir")}: ${esc(u)}</a>`;

    let m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i);
    if (m) {
      if (capa) return `<div class="midia">${linkExterno(ui("verNo", "YouTube"))}</div>`;
      return `<div class="midia"><iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" title="Vídeo" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen></iframe>${imprimir}</div>`;
    }
    m = u.match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/i);
    if (m) {
      if (capa) return `<div class="midia">${linkExterno(ui("verNo", "Instagram"))}</div>`;
      const tipo = m[1].toLowerCase() === "p" ? "p" : "reel";
      return `<div class="midia insta"><iframe src="https://www.instagram.com/${tipo}/${m[2]}/embed/" title="Instagram" loading="lazy" scrolling="no"></iframe>${imprimir}</div>`;
    }
    m = u.match(/tiktok\.com\/.*\/video\/(\d+)/i);
    if (m) {
      if (capa) return `<div class="midia">${linkExterno(ui("verNo", "TikTok"))}</div>`;
      return `<div class="midia tiktok"><iframe src="https://www.tiktok.com/embed/v2/${m[1]}" title="TikTok" loading="lazy" allow="encrypted-media" allowfullscreen></iframe>${imprimir}</div>`;
    }
    if (item.tipo === "video" || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u)) {
      return `<div class="midia video">
        <video src="${esc(u)}#t=0.1" ${capa ? `poster="${esc(capa)}"` : ""} playsinline preload="metadata" loop></video>
        <button class="play" type="button" aria-label="${ui("tocar")}">${ICO.play}</button>
        <button class="velocidade" type="button" aria-label="${ui("velocidade")}">1x</button>
        ${imprimir}
      </div>`;
    }
    if (item.tipo === "imagem" || /^data:image/i.test(u) || /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(u)) {
      return `<div class="midia"><img src="${esc(u)}" alt="${esc(item.titulo || item.marca || "")}" loading="lazy"></div>`;
    }
    return `<div class="midia">${linkExterno(ui("verTrabalho"))}</div>`;
  }

  /** Faixa que corre sozinha (o conteúdo é duplicado pra emendar sem buraco). */
  const faixaCorrendo = (itensHtml, classe = "", segundos = 40) => `
    <div class="faixa ${classe}" style="--dur:${segundos}s"><div class="faixa-trilho">
      <div class="faixa-grupo">${itensHtml}</div><div class="faixa-grupo" aria-hidden="true">${itensHtml}</div>
    </div></div>`;

  /** Carrossel horizontal com setinhas. */
  const carrossel = (itensHtml, classe = "") => `
    <div class="carrossel ${classe}">
      <button class="carrossel-seta esq" type="button" aria-label="${ui("anterior")}">${ICO.esq}</button>
      <div class="carrossel-trilho">${itensHtml}</div>
      <button class="carrossel-seta dir" type="button" aria-label="${ui("proximo")}">${ICO.dir}</button>
    </div>`;

  // ------------------------------------------------------------------
  // DESENHO
  // ------------------------------------------------------------------
  function desenhar(D) {
    D = D || {};
    ultimoD = D;
    termos = D.termosEn || {};
    const cap = D.capa || {};
    const oc = D.ocultar || {};
    const con = D.contato || {};
    const pub = D.publico || {};
    const lista = (k) => (Array.isArray(D[k]) ? D[k] : []);
    const visivel = (k) => !oc[k];
    const nomeCompleto = String(cap.nome || "").trim();
    const partesNome = nomeCompleto.split(/\s+/).filter(Boolean);
    const primeiroNome = partesNome[0] || "";
    const sobrenome = partesNome.slice(1).join(" ");
    const nomeBonito = partesNome.length > 1 ? `${esc(primeiroNome)} <em>${esc(sobrenome)}</em>` : t(nomeCompleto, "Seu nome");

    // --- tema e cores ---
    const temas = ["feh", "areia", "branco", "noite", "rosa"];
    const acento = cor(D.cor, "#FF649D");
    const html = document.documentElement;
    html.className = "t-" + (temas.includes(D.tema) ? D.tema : "feh") + " f-" + (["feh", "serifa", "moderna", "classica"].includes(D.fonte) ? D.fonte : "feh");
    html.lang = L === "en" ? "en" : "pt-BR";
    html.style.setProperty("--acento", acento);
    html.style.setProperty("--acento-tx", textoSobre(acento));
    const fundoPersonalizado = cor(D.corFundo, "");
    if (fundoPersonalizado) {
      html.style.setProperty("--bg", fundoPersonalizado);
      html.classList.toggle("fundo-escuro", luminancia(fundoPersonalizado) < 0.2);
    } else html.style.removeProperty("--bg");
    if (tem(nomeCompleto)) document.title = ui("tituloPagina", nomeCompleto);

    /** Cabeçalho de seção: sobrelinha + título (+ texto de apoio). */
    const titulo = (sobre, rotulo, sub) => `
      <div class="sec-topo">
        <p class="sobrelinha"><i>${ICO.estrela}</i>${esc(sobre)}</p>
        <h2>${rotulo}</h2>${sub ? `<p class="sec-sub">${sub}</p>` : ""}
      </div>`;
    /** Título editável (com tradução) ou o padrão do idioma. */
    const tituloDe = (k, padraoUi) => (tem(tr(D, k)) ? dest(tr(D, k)) : dest(ui(padraoUi)));

    // --- contatos ---
    const insta = semArroba(con.instagram || cap.arroba);
    const tiktok = semArroba(con.tiktok);
    const youtube = String(con.youtube || "").trim();
    const linkYoutube = /^https?:/i.test(youtube) ? url(youtube) : youtube ? "https://www.youtube.com/@" + semArroba(youtube) : "";
    const zap = soDigitos(con.whatsapp);
    const zapNum = zap.length >= 10 ? (zap.length <= 11 ? "55" + zap : zap) : "";
    const email = String(con.email || "").trim();
    const msgZap = (extra) => encodeURIComponent(ui("oiZap", primeiroNome) + (extra ? ui("sobreAssunto", extra) : ui("parceria")) + ".");
    const linkZap = (extra) => (zapNum ? `https://wa.me/${zapNum}?text=${msgZap(extra)}` : "");
    const contatos = [
      zapNum && { ico: ICO.whats, rot: "WhatsApp", val: con.whatsapp, href: linkZap(), principal: true },
      tem(email) && { ico: ICO.email, rot: "E-mail", val: email, href: "mailto:" + email },
      insta && { ico: ICO.insta, rot: "Instagram", val: "@" + insta, href: "https://instagram.com/" + insta },
      tiktok && { ico: ICO.tiktok, rot: "TikTok", val: "@" + tiktok, href: "https://www.tiktok.com/@" + tiktok },
      linkYoutube && { ico: ICO.youtube, rot: "YouTube", val: /^https?:/i.test(youtube) ? "YouTube" : "@" + semArroba(youtube), href: linkYoutube },
      url(con.site) && { ico: ICO.site, rot: "Site", val: con.site.replace(/^https?:\/\//, "").replace(/\/$/, ""), href: url(con.site) },
    ].filter(Boolean);
    const externo = (h) => (/^https?:/.test(h) ? ' target="_blank" rel="noopener"' : "");

    // --- dados de cada seção ---
    const trabs = lista("trabalhos").filter((x) => !x.oculto && (tem(x.url) || tem(x.capa) || PREVIA));
    const destaques = trabs.filter((x) => x.destaque);
    const servs = lista("servicos").filter((x) => tem(x.titulo) || PREVIA);
    const deps = lista("depoimentos").filter((x) => tem(x.texto));
    const faqs = lista("faq").filter((x) => tem(x.pergunta));
    const etapas = lista("etapas").filter((x) => tem(x.titulo));
    const marcas = lista("marcas").filter((x) => tem(x.nome) || tem(x.logo));
    const pacotes = lista("pacotes").filter((x) => tem(x.nome) || tem(x.preco));
    const redesOff = D.redesOcultas || {};
    const mets = lista("metricas").filter((x) => (tem(x.valor) || (PREVIA && tem(x.rotulo))) && !redesOff[tem(x.rede) ? x.rede.trim() : "Instagram"]);
    const idades = (pub.idades || []).filter((x) => tem(x.faixa) && Number(x.pct) > 0);
    const mulheres = Number(pub.mulheres) || 0, homens = Number(pub.homens) || 0;
    const temPublico = mulheres || homens || idades.length || tem(pub.cidades) || tem(tr(pub, "texto"));
    const mostra = {
      destaques: visivel("destaques") && (destaques.length || PREVIA),
      sobre: visivel("sobre") && (tem(D.sobre) || PREVIA),
      trabalhos: visivel("trabalhos") && trabs.length,
      servicos: visivel("servicos") && servs.length,
      metricas: visivel("metricas") && (mets.length || temPublico || PREVIA),
      etapas: visivel("etapas") && (etapas.length || PREVIA),
      depoimentos: visivel("depoimentos") && (deps.length || PREVIA),
      faq: visivel("faq") && (faqs.length || PREVIA),
      investimento: visivel("investimento") && pacotes.length,
    };

    // --- topo fixo ---
    const idiomaHtml = `<div class="idioma" role="group" aria-label="Idioma / Language">
      <button type="button" data-lang="pt" class="${L === "pt" ? "ativo" : ""}" aria-pressed="${L === "pt"}">PT</button>
      <button type="button" data-lang="en" class="${L === "en" ? "ativo" : ""}" aria-pressed="${L === "en"}">EN</button>
    </div>`;
    const topoHtml = `
      <header class="topo" id="topo">
        <a class="topo-nome" href="#inicio">${nomeBonito}</a>
        <nav class="topo-links">
          ${mostra.sobre ? `<a href="#sobre">${ui("sobre")}</a>` : ""}
          ${mostra.trabalhos ? `<a href="#trabalhos">${ui("conteudos")}</a>` : ""}
          ${mostra.servicos ? `<a href="#servicos">${ui("servicos")}</a>` : ""}
          ${mostra.investimento ? `<a href="#investimento">${ui("investimento")}</a>` : ""}
          <a href="#contato">${ui("contato")}</a>
        </nav>
        ${idiomaHtml}
        <a class="botao pequeno topo-cta" href="#contato">${esc(tr(cap, "botaoTopo") || ui("trabalheComigo"))}</a>
      </header>`;

    // --- capa (hero) ---
    const foto = url(cap.foto, { imagem: true });
    const nichos = virgulas(tr(cap, "nichos"));
    const chips = deps.filter((d) => tem(d.resultado)).slice(0, 2);
    const selo = [tr(cap, "titulo"), tr(cap, "disponibilidade")].filter(tem).join(" · ");
    const heroHtml = `
      <section class="hero ${foto || PREVIA ? "" : "sem-foto-hero"}" id="inicio">
        <div class="hero-texto">
          ${tem(selo) || PREVIA ? `<p class="selo-disp"><i></i>${t(selo, "UGC Creator & Influenciadora · Agenda aberta 2027")}</p>` : ""}
          <h1>${tem(tr(cap, "chamada")) ? dest(tr(cap, "chamada")) : t("", "Conteúdo de verdade que faz a sua marca vender")}</h1>
          <p class="hero-sub">${t(tr(cap, "frase"), "Sou criadora UGC e influenciadora. Crio vídeos naturais, que parecem de cliente real e convertem.")}</p>
          ${nichos.length ? `<ul class="nichos">${nichos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
          <div class="hero-acoes">
            <a class="botao" href="#contato">${esc(tr(cap, "botao") || ui("queroCriar"))} ${ICO.seta}</a>
            ${mostra.trabalhos ? `<a class="botao linha" href="#trabalhos">${ui("verConteudos")}</a>` : ""}
          </div>
        </div>
        <div class="hero-foto-area">
          <span class="deco-explosao">${explosao()}</span>
          <span class="deco-bola"></span>
          <div class="hero-foto ${foto ? "" : "sem-foto"}">
            ${foto ? `<img src="${esc(foto)}" alt="${esc(nomeCompleto)}">` : PREVIA ? `<span>${ui("vazioFoto")}</span>` : ""}
          </div>
          ${insta ? `<span class="hero-arroba">${ICO.insta}@${esc(insta)}</span>` : ""}
          ${chips.map((d, i) => `<div class="chip-flutuante c${i}">
            <b>${esc(trn(d, "resultado"))}</b><span>${esc(tr(d, "resultadoRotulo") || (tem(d.arroba) ? "@" + semArroba(d.arroba) : d.autor || ""))}</span>
          </div>`).join("")}
        </div>
      </section>`;

    // --- números (contadores logo abaixo da capa) ---
    const nums = lista("numeros").filter((x) => !x.oculto && (tem(x.valor) || (PREVIA && tem(x.rotulo))));
    const numerosHtml = visivel("numeros") && nums.length ? `
      <section class="numeros" aria-label="Números">
        ${nums.map((x) => `<div class="numero"><b data-contar="${esc(numero(x.valor))}">${t(numero(x.valor), "00")}</b><span>${esc(tr(x, "rotulo"))}</span></div>`).join("")}
      </section>` : "";

    // --- sobre ---
    const fotoSobre = url(D.sobreFoto, { imagem: true }) || foto;
    const caixinhas = [
      tem(tr(D, "sobreMarcas")) && { ico: ICO.coracao, txt: tr(D, "sobreMarcas") },
      tem(tr(cap, "cidade")) && { ico: ICO.local, txt: tr(cap, "cidade") },
    ].filter(Boolean);
    const sobreHtml = mostra.sobre ? `
      <section class="sec sobre ${fotoSobre ? "" : "sem-foto"}" id="sobre">
        <div class="sobre-foto">
          ${fotoSobre ? `<img src="${esc(fotoSobre)}" alt="" loading="lazy">` : ""}
          <span class="deco-explosao pequena">${explosao(12, 50, 28)}</span>
        </div>
        <div class="sobre-texto">
          <div class="sec-topo">
            <p class="sobrelinha"><i>${ICO.estrela}</i>${ui("sobreMim")}</p>
            <h2>${tem(tr(D, "sobreTitulo")) ? dest(tr(D, "sobreTitulo")) : dest(ui("oie", primeiroNome || "..."))}</h2>
            ${tem(tr(D, "sobreSubtitulo")) ? `<p class="sobre-apelido">${esc(tr(D, "sobreSubtitulo"))}</p>` : ""}
          </div>
          <div class="sobre-corpo">${tem(tr(D, "sobre")) ? paragrafos(tr(D, "sobre")) : `<p>${t("", "Conte quem você é, sobre o que fala e por que as pessoas confiam nas suas indicações.")}</p>`}</div>
          ${caixinhas.length ? `<div class="sobre-caixinhas">${caixinhas.map((c) => `<div class="caixinha"><i>${c.ico}</i><span>${esc(c.txt)}</span></div>`).join("")}</div>` : ""}
          ${tem(tr(D, "sobreResultados")) ? `<div class="sobre-resultados">${paragrafos(tr(D, "sobreResultados"))}</div>` : ""}
          ${zapNum ? `<a class="botao" href="${esc(linkZap())}" target="_blank" rel="noopener">${ICO.whats} ${ui("faleComigo")}</a>` : ""}
        </div>
      </section>` : "";

    // --- marcas (faixa de logos: a ÚNICA coisa que corre de lado) ---
    const marcasHtml = visivel("marcas") && (marcas.length || PREVIA) ? `
      <section class="marcas" id="marcas">
        <p class="marcas-titulo">${tem(tr(D, "marcasTitulo")) ? dest(tr(D, "marcasTitulo")) : ui("marcasTit")}</p>
        ${marcas.length ? faixaCorrendo(marcas.map((m) => {
          const logo = url(m.logo, { imagem: true });
          return `<span class="marca-item ${logo ? "com-logo" : ""}">${logo ? `<img src="${esc(logo)}" alt="${esc(m.nome || "")}" title="${esc(m.nome || "")}" loading="lazy">` : esc(m.nome)}</span>`;
        }).join(""), "faixa-marcas", Math.max(30, marcas.length * 3.2)) : `<p class="marcas-titulo">${t("", "Adicione as marcas (nome ou logo).")}</p>`}
      </section>` : "";

    // --- destaques (conteúdos que performaram) ---
    const destaquesHtml = mostra.destaques ? `
      <section class="sec destaques" id="destaques">
        ${titulo(ui("destaques"), tituloDe("destaquesTitulo", "destaquesTit"), tem(tr(D, "destaquesTexto")) ? esc(tr(D, "destaquesTexto")) : "")}
        ${destaques.length ? carrossel(destaques.map((x) => `
          <article class="destaque">
            ${midia(x)}
            <div class="destaque-info">
              ${tem(x.marca) ? `<p class="destaque-marca">${esc(x.marca)}</p>` : ""}
              ${tem(tr(x, "resultado")) ? `<p class="destaque-metrica">${esc(trn(x, "resultado"))}</p>` : ""}
              ${tem(tr(x, "resultadoRotulo")) ? `<p class="destaque-rot">${esc(tr(x, "resultadoRotulo"))}</p>` : ""}
            </div>
          </article>`).join("")) : `<p>${t("", "Marque “Mostrar nos destaques” nos trabalhos que tiveram os melhores resultados.")}</p>`}
      </section>` : "";

    // --- trabalhos por categoria ---
    const cats = [];
    for (const x of trabs) {
      const c = tem(x.categoria) ? x.categoria.trim() : "Outros";
      let g = cats.find((k) => k.nome === c);
      if (!g) cats.push((g = { nome: c, id: "cat-" + slug(c), itens: [] }));
      g.itens.push(x);
    }
    // ordem escolhida no painel; as que não estão na lista vão pro fim
    const ordemCat = (D.ordemCategorias || []).map((s) => String(s).trim());
    const posCat = (n) => { const i = ordemCat.indexOf(n); return i < 0 ? 1e6 : i; };
    cats.sort((a, b) => posCat(a.nome) - posCat(b.nome));
    const cartaoTrabalho = (x) => `
      <article class="trabalho">
        ${midia(x)}
        <div class="trabalho-info">
          <p class="trabalho-marca">${t(x.marca, "Marca")}</p>
          ${tem(tr(x, "titulo")) ? `<p class="trabalho-tit">${esc(tr(x, "titulo"))}</p>` : ""}
          ${tem(tr(x, "resultado")) ? `<p class="trabalho-res">${esc(trn(x, "resultado"))}${tem(tr(x, "resultadoRotulo")) ? ` <span>${esc(tr(x, "resultadoRotulo"))}</span>` : ""}</p>` : ""}
        </div>
      </article>`;
    const trabalhosHtml = mostra.trabalhos ? `
      <section class="sec trabalhos" id="trabalhos">
        ${titulo(ui("categorias"), tituloDe("trabalhosTitulo", "trabTit"))}
        ${cats.length > 1 ? `<div class="cat-abas" role="tablist">
          <button class="cat-aba ativo" type="button" data-cat="todas">${ui("todos")} <small>${trabs.length}</small></button>
          ${cats.map((c) => `<button class="cat-aba" type="button" data-cat="${c.id}">${esc(termo(c.nome))} <small>${c.itens.length}</small></button>`).join("")}
        </div>` : ""}
        <p class="cat-dica"><span class="mao">👉</span> ${esc(tr(D, "trabalhosTexto") || ui("trabDica"))}</p>
        <div class="cat-grupos">
          ${cats.map((c) => `<div class="cat-grupo" data-grupo="${c.id}" id="${c.id}">
            <div class="cat-cabeca">
              <h3 class="cat-nome">${esc(termo(c.nome))}</h3>
              <span class="cat-qtd">${ui("nConteudos", c.itens.length)}</span>
            </div>
            ${carrossel(c.itens.map(cartaoTrabalho).join(""))}
          </div>`).join("")}
        </div>
      </section>` : "";

    // --- serviços ---
    const servicosHtml = mostra.servicos ? `
      <section class="sec servicos" id="servicos">
        ${titulo(ui("servicos"), tituloDe("servicosTitulo", "servTit"))}
        <div class="servicos-grade">
          ${servs.map((s) => `<article class="servico ${tem(s.selo) ? "com-selo" : ""}">
            ${tem(tr(s, "selo")) ? `<span class="servico-selo">${esc(tr(s, "selo"))}</span>` : ""}
            <i class="servico-ico">${ICO.estrela}</i>
            <h3>${t(tr(s, "titulo"), "Nome do serviço")}</h3>
            <p>${t(tr(s, "descricao"), "A promessa desse serviço em uma frase.")}</p>
            ${virgulas(tr(s, "itens")).length ? `<ul>${virgulas(tr(s, "itens")).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
            ${D.mostrarPrecos && tem(s.preco) ? `<p class="preco">${esc(numero(s.preco))}</p>` : ""}
            <a class="botao ${tem(s.selo) ? "" : "linha"}" href="${esc(linkZap(tr(s, "titulo")) || "#contato")}"${externo(linkZap(s.titulo))}>${ui("queroEsse")} ${ICO.seta}</a>
          </article>`).join("")}
        </div>
        ${tem(tr(D, "servicosNota")) ? `<p class="nota">${esc(tr(D, "servicosNota"))}</p>` : ""}
      </section>` : "";

    // --- métricas (redes + público) ---
    const redes = [];
    for (const x of mets) {
      const r = tem(x.rede) ? x.rede.trim() : "Instagram";
      let g = redes.find((k) => k.nome === r);
      if (!g) redes.push((g = { nome: r, itens: [] }));
      g.itens.push(x);
    }
    const arrobaDaRede = (r) => (/insta/i.test(r) ? (insta ? "@" + insta : "") : /tik/i.test(r) ? (tiktok ? "@" + tiktok : "") : /you/i.test(r) && youtube && !/^https?:/i.test(youtube) ? "@" + semArroba(youtube) : "");
    const linkDaRede = (r) => (/insta/i.test(r) && insta ? "https://instagram.com/" + insta : /tik/i.test(r) && tiktok ? "https://www.tiktok.com/@" + tiktok : /you/i.test(r) ? linkYoutube : "");
    const maxIdade = Math.max(1, ...idades.map((x) => Number(x.pct)));
    const metricasHtml = mostra.metricas ? `
      <section class="sec metricas" id="metricas">
        ${titulo(ui("metricas"), tituloDe("metricasTitulo", "metTit"), esc(tr(D, "metricasTexto") || ui("metSub")))}
        ${redes.length ? `<div class="redes-grade">${redes.map((g) => `
          <article class="rede">
            <header class="rede-topo">
              <i>${icoRede(g.nome)}</i>
              <div><b>${esc(g.nome)}</b>${arrobaDaRede(g.nome) ? `<a href="${esc(linkDaRede(g.nome))}" target="_blank" rel="noopener">${esc(arrobaDaRede(g.nome))}</a>` : ""}</div>
            </header>
            <div class="rede-numeros">${g.itens.map((x) => `<div><b data-contar="${esc(numero(x.valor))}">${t(numero(x.valor), "—")}</b><span>${esc(tr(x, "rotulo"))}</span></div>`).join("")}</div>
          </article>`).join("")}</div>` : PREVIA ? `<p>${t("", "Preencha as métricas no painel (ou clique em “Puxar do Instagram”).")}</p>` : ""}
        ${temPublico ? `<div class="publico">
          <p class="publico-tit">${ui("publico")}</p>
          ${tem(tr(pub, "texto")) ? `<p class="publico-texto">${esc(tr(pub, "texto"))}</p>` : ""}
          <div class="publico-grade">
            ${mulheres || homens ? `<div class="cartao-p"><h3>${ui("genero")}</h3>
              <div class="genero-barra"><span data-barra="${(mulheres / (mulheres + homens || 1)) * 100}%" style="width:${(mulheres / (mulheres + homens || 1)) * 100}%"></span></div>
              <div class="genero-leg"><div><b data-contar="${numero(mulheres)}%">${numero(mulheres)}%</b> ${ui("mulheres")}</div><div><b data-contar="${numero(homens)}%">${numero(homens)}%</b> ${ui("homens")}</div></div></div>` : ""}
            ${idades.length ? `<div class="cartao-p"><h3>${ui("idade")}</h3><div class="idades">${idades.map((x) =>
              `<div class="idade"><span>${esc(x.faixa)}</span><div class="idade-trilho"><i data-barra="${(Number(x.pct) / maxIdade) * 100}%" style="width:${(Number(x.pct) / maxIdade) * 100}%"></i></div><b data-contar="${numero(Number(x.pct))}%">${numero(Number(x.pct))}%</b></div>`).join("")}</div></div>` : ""}
            ${tem(pub.cidades) ? `<div class="cartao-p"><h3>${ui("cidades")}</h3><ol class="cidades">${virgulas(pub.cidades).map((c) => `<li>${esc(c)}</li>`).join("")}</ol></div>` : ""}
          </div>
        </div>` : ""}
        ${tem(tr(D, "metricasFonte")) ? `<p class="nota">${ui("fonte")}: ${esc(tr(D, "metricasFonte"))}</p>` : ""}
      </section>` : "";

    // --- investimento (pacotes em abas por tipo) ---
    const grupos = [];
    for (const p of pacotes) {
      const g0 = tem(p.grupo) ? p.grupo.trim() : "Pacotes";
      let g = grupos.find((k) => k.nome === g0);
      if (!g) grupos.push((g = { nome: g0, id: "pac-" + slug(g0), itens: [] }));
      g.itens.push(p);
    }
    const descGrupo = (nome) => (L === "en" && tem((D.investimentoGruposEn || {})[nome]) ? D.investimentoGruposEn[nome] : (D.investimentoGrupos || {})[nome]);
    const precoHtml = (v) => {
      const m = numero(v).trim().match(/^(R\$\s*)?(.*)$/i);
      return /^\d/.test(m[2]) ? `<small>R$</small>${esc(m[2])}` : esc(numero(v));
    };
    const investimentoHtml = mostra.investimento ? `
      <section class="sec investimento" id="investimento">
        ${titulo(ui("investimento"), tituloDe("investimentoTitulo", "invTit"))}
        ${grupos.length > 1 ? `<div class="pac-abas" role="tablist">${grupos.map((g, i) => `<button class="pac-aba ${i ? "" : "ativo"}" type="button" data-pac="${g.id}">${esc(termo(g.nome))}</button>`).join("")}</div>` : ""}
        ${grupos.map((g, i) => `<div class="pac-grupo" data-pgrupo="${g.id}" ${i ? "hidden" : ""}>
          ${grupos.length > 1 ? `<h3 class="so-impressao">${esc(termo(g.nome))}</h3>` : ""}
          ${tem(descGrupo(g.nome)) ? `<p class="pac-grupo-desc">${esc(descGrupo(g.nome))}</p>` : ""}
          <div class="pac-grade">${g.itens.map((p) => `<article class="pacote ${tem(p.selo) ? "com-selo" : ""}">
            ${tem(tr(p, "selo")) ? `<span class="servico-selo">${esc(tr(p, "selo"))}</span>` : ""}
            <p class="pacote-nome">${esc(tr(p, "nome") || "")}</p>
            ${tem(p.preco) ? `<p class="pacote-preco">${precoHtml(p.preco)}</p>` : ""}
            ${tem(tr(p, "tipo")) ? `<p class="pacote-tipo">${esc(tr(p, "tipo"))}</p>` : ""}
            ${virgulas(tr(p, "itens")).length ? `<ul>${virgulas(tr(p, "itens")).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<ul></ul>"}
            ${tem(tr(p, "economia")) ? `<p class="pacote-economia">${esc(trn(p, "economia"))}</p>` : ""}
            <a class="botao ${tem(p.selo) ? "" : "linha"}" href="${esc(linkZap(`${termo(g.nome)}: ${tr(p, "nome")}`) || "#contato")}"${externo(linkZap("x"))}>${ui("queroEsse")} ${ICO.seta}</a>
          </article>`).join("")}</div>
        </div>`).join("")}
        ${tem(tr(D, "investimentoNota")) ? `<div class="pac-nota">${paragrafos(tr(D, "investimentoNota"))}</div>` : ""}
      </section>` : "";

    // --- etapas ---
    const etapasHtml = mostra.etapas ? `
      <section class="sec etapas" id="etapas">
        ${titulo(ui("comoFunciona"), tituloDe("etapasTitulo", "etapasTit"))}
        ${etapas.length ? `<ol class="etapas-lista">${etapas.map((e, i) => `<li>
          <span class="etapa-num">${num2(i + 1)}</span>
          <div><h3>${esc(tr(e, "titulo"))}</h3>${tem(tr(e, "descricao")) ? `<p>${esc(tr(e, "descricao"))}</p>` : ""}</div>
        </li>`).join("")}</ol>` : `<p>${t("", "Descreva as etapas: briefing, roteiro, gravação, entrega.")}</p>`}
      </section>` : "";

    // --- feedbacks das marcas (faixa que desliza sozinha) ---
    const cartaoDep = (d, exemplo) => {
      const logo = url(d.logo, { imagem: true });
      const arroba = semArroba(d.arroba);
      const nome = arroba ? "@" + arroba : d.autor || "";
      return `<figure class="depoimento ${exemplo ? "eh-exemplo" : ""}">
        ${exemplo ? `<span class="exemplo-selo">${ui("exemplo")}</span>` : ""}
        <div class="dep-topo">
          <span class="dep-logo">${logo ? `<img src="${esc(logo)}" alt="" loading="lazy">` : esc((arroba || d.autor || "?").slice(0, 1).toUpperCase())}</span>
          <div>${arroba ? `<a href="https://instagram.com/${esc(arroba)}" target="_blank" rel="noopener">${esc(nome)}</a>` : `<b>${esc(nome)}</b>`}
          ${tem(tr(d, "tipo")) ? `<span>${esc(tr(d, "tipo"))}</span>` : ""}</div>
        </div>
        <i class="dep-aspas">${ICO.aspas}</i>
        <blockquote>${esc(tr(d, "texto"))}</blockquote>
        ${tem(tr(d, "resultado")) ? `<p class="dep-res"><b>${esc(trn(d, "resultado"))}</b> ${esc(tr(d, "resultadoRotulo") || "")}</p>` : ""}
      </figure>`;
    };
    const exemplosDep = [
      { arroba: "suamarca", tipo: "Combo de vídeos · TikTok Shop", texto: "Aqui vai o comentário que a marca te mandou sobre o trabalho.", resultado: "+550", resultadoRotulo: "vendas" },
      { arroba: "outramarca", tipo: "Vídeo UGC para anúncio", texto: "Preencha no painel: logo, @ da marca, tipo de conteúdo e o comentário.", resultado: "1,3M", resultadoRotulo: "views" },
      { arroba: "marca3", tipo: "Publi no Reels + Stories", texto: "Os cards deslizam sozinhos de um lado pro outro, igual a faixa de marcas." },
    ];
    const depoimentosHtml = mostra.depoimentos ? `
      <section class="sec depoimentos" id="depoimentos">
        ${titulo(ui("feedbacks"), tituloDe("depoimentosTitulo", "depTit"), esc(tr(D, "depoimentosTexto") || ui("depSub")))}
      </section>
      <div class="dep-faixa-area">
        ${deps.length >= 3 ? faixaCorrendo(deps.map((d) => cartaoDep(d)).join(""), "faixa-dep", Math.max(35, deps.length * 9))
          : `<div class="dep-fixos">${(deps.length ? deps.map((d) => cartaoDep(d)) : exemplosDep.map((d) => cartaoDep(d, true))).join("")}</div>`}
      </div>` : "";

    // --- perguntas frequentes ---
    const faqHtml = mostra.faq ? `
      <section class="sec faq" id="faq">
        ${titulo(ui("duvidas"), tituloDe("faqTitulo", "faqTit"))}
        ${faqs.length ? `<div class="faq-lista">${faqs.map((f, i) => `<details class="faq-item" ${i === 0 ? "open" : ""}>
          <summary>${esc(tr(f, "pergunta"))}<i></i></summary>
          <div class="faq-resp">${paragrafos(tr(f, "resposta"))}</div>
        </details>`).join("")}</div>` : `<p>${t("", "Adicione as perguntas que as marcas mais fazem.")}</p>`}
      </section>` : "";

    // --- contato final ---
    const temForm = (zapNum || tem(email)) && con.formulario !== false;
    const contatoHtml = `
      <section class="contato" id="contato">
        <div class="contato-esq">
          ${tem(tr(con, "disponibilidade")) || PREVIA ? `<p class="selo-disp"><i></i>${t(tr(con, "disponibilidade"), "Agenda aberta para 2027")}</p>` : ""}
          <h2>${tem(tr(con, "chamada")) ? dest(tr(con, "chamada")) : dest(ui("contTit"))}</h2>
          ${tem(tr(con, "texto")) || PREVIA ? `<p class="contato-texto">${t(tr(con, "texto"), "Me conta sobre a sua marca e o objetivo da campanha.")}</p>` : ""}
          <div class="contatos">
            ${contatos.length ? contatos.map((c) => `<a class="contato-item ${c.principal ? "principal" : ""}" href="${esc(c.href)}"${externo(c.href)}>${c.ico}<span><small>${c.rot}</small>${esc(c.val)}</span></a>`).join("")
              : PREVIA ? `<p>${t("", "Preencha WhatsApp, e-mail e redes na seção Contato.")}</p>` : ""}
          </div>
        </div>
        ${temForm ? `
        <form class="form-contato" novalidate>
          <p class="form-tit">${ui("formTit")}</p>
          <div class="form-grade">
            <label><span>${ui("fNome")}</span><input name="nome" autocomplete="name" required></label>
            <label><span>${ui("fEmail")}</span><input name="email" type="email" autocomplete="email"></label>
            <label class="inteira"><span>${ui("fMarca")}</span><input name="marca" autocomplete="organization"></label>
            <label class="inteira"><span>${ui("fFormato")}</span><select name="formato"><option value="">${ui("fFormatoOp")}</option>${servs.filter((s) => tem(s.titulo)).map((s) => `<option>${esc(tr(s, "titulo"))}</option>`).join("")}<option>${ui("fNaoSei")}</option></select></label>
            <label><span>${ui("fPrazo")}</span><input name="prazo" placeholder="${esc(ui("fPrazoPh"))}"></label>
            <label><span>${ui("fQtd")}</span><input name="quantidade" placeholder="${esc(ui("fQtdPh"))}"></label>
            <label class="inteira"><span>${ui("fMsg")}</span><textarea name="msg" rows="3"></textarea></label>
          </div>
          <p class="form-erro" hidden>${ui("fFalta")}</p>
          <div class="form-botoes">
            ${zapNum ? `<button class="botao" type="submit" data-via="zap">${ICO.whats} ${ui("fZap")}</button>` : ""}
            ${tem(email) ? `<button class="botao ${zapNum ? "linha" : ""}" type="submit" data-via="email">${ICO.email} ${ui("fEmailBtn")}</button>` : ""}
          </div>
        </form>` : ""}
      </section>
      <footer class="rodape">
        <p class="rodape-nome">${nomeBonito}</p>
        ${tem(tr(cap, "titulo")) ? `<p class="rodape-titulo">${esc(tr(cap, "titulo"))}</p>` : ""}
        <p class="rodape-linha">
          ${[tem(email) && `<a href="mailto:${esc(email)}">${esc(email)}</a>`,
            insta && `<a href="https://instagram.com/${esc(insta)}" target="_blank" rel="noopener">Instagram</a>`,
            tiktok && `<a href="https://www.tiktok.com/@${esc(tiktok)}" target="_blank" rel="noopener">TikTok</a>`,
            linkYoutube && `<a href="${esc(linkYoutube)}" target="_blank" rel="noopener">YouTube</a>`,
            `© ${new Date().getFullYear()}`].filter(Boolean).join(" · ")}
        </p>
        <nav class="rodape-nav">
          <a href="#inicio">${ui("inicio")}</a>
          ${mostra.sobre ? `<a href="#sobre">${ui("sobre")}</a>` : ""}
          ${mostra.trabalhos ? `<a href="#trabalhos">${ui("conteudos")}</a>` : ""}
          ${mostra.servicos ? `<a href="#servicos">${ui("servicos")}</a>` : ""}
          <a href="#contato">${ui("contato")}</a>
        </nav>
      </footer>`;

    raiz.innerHTML = `
      ${D._rascunho ? `<div class="faixa-rascunho">${ui("rascunho")}</div>` : ""}
      ${topoHtml}${heroHtml}${numerosHtml}
      <main>${sobreHtml}${marcasHtml}${destaquesHtml}${trabalhosHtml}${servicosHtml}${metricasHtml}${investimentoHtml}${etapasHtml}${depoimentosHtml}${faqHtml}</main>
      ${contatoHtml}`;

    ativar({ zapNum, primeiroNome, email });
  }

  // ------------------------------------------------------------------
  // INTERAÇÕES (refeitas a cada desenho)
  // ------------------------------------------------------------------
  function ativar({ zapNum, primeiroNome, email }) {
    // idioma
    raiz.querySelectorAll(".idioma [data-lang]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.lang === L) return;
      L = b.dataset.lang;
      if (!PREVIA) {
        try { localStorage.setItem("portfolio_idioma", L); } catch { /* ok */ }
        const u = new URL(location.href);
        if (L === "en") u.searchParams.set("lang", "en"); else u.searchParams.delete("lang");
        history.replaceState(null, "", u);
      }
      const y = window.scrollY;
      desenhar(ultimoD);
      raiz.querySelectorAll(".surge").forEach((s) => s.classList.add("visto"));
      window.scrollTo(0, y);
    }));

    // abas de categoria
    const abas = raiz.querySelectorAll(".cat-aba");
    abas.forEach((b) => b.addEventListener("click", () => {
      abas.forEach((x) => x.classList.toggle("ativo", x === b));
      raiz.querySelectorAll(".cat-grupo").forEach((g) => { g.hidden = b.dataset.cat !== "todas" && g.dataset.grupo !== b.dataset.cat; });
      raiz.querySelectorAll(".carrossel").forEach((c) => c._atualizar && c._atualizar());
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
      c._atualizar = atualizar;
      c.querySelectorAll(".carrossel-seta").forEach((s) => s.addEventListener("click", () => {
        const item = trilho.firstElementChild;
        const passo = item ? item.getBoundingClientRect().width + 18 : 280;
        const quantos = Math.max(1, Math.floor(trilho.clientWidth / passo));
        trilho.scrollBy({ left: (s.classList.contains("esq") ? -1 : 1) * passo * quantos, behavior: "smooth" });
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

    // formulário vira mensagem pronta (WhatsApp ou e-mail)
    const form = raiz.querySelector(".form-contato");
    if (form) form.addEventListener("submit", (e) => {
      e.preventDefault();
      const via = (e.submitter && e.submitter.dataset.via) || (zapNum ? "zap" : "email");
      const f = Object.fromEntries(new FormData(form));
      const erro = form.querySelector(".form-erro");
      if (!tem(f.nome) || !(tem(f.formato) || tem(f.msg) || tem(f.quantidade))) { erro.hidden = false; return; }
      erro.hidden = true;
      const linhas = [
        ui("oiZap", primeiroNome) + ".",
        "",
        `${ui("mNome")}: ${f.nome}`,
        tem(f.email) && `${ui("mEmail")}: ${f.email}`,
        tem(f.marca) && `${ui("mMarca")}: ${f.marca}`,
        tem(f.formato) && `${ui("mFormato")}: ${f.formato}`,
        tem(f.prazo) && `${ui("mPrazo")}: ${f.prazo}`,
        tem(f.quantidade) && `${ui("mQtd")}: ${f.quantidade}`,
        tem(f.msg) && `\n${f.msg}`,
      ].filter((x) => x !== false && x !== undefined);
      const texto = linhas.join("\n");
      if (via === "email" && email) {
        location.href = `mailto:${email}?subject=${encodeURIComponent(ui("assunto") + (tem(f.marca) ? " · " + f.marca : ""))}&body=${encodeURIComponent(texto)}`;
      } else if (zapNum) {
        window.open(`https://wa.me/${zapNum}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
      }
    });

    // topo ganha fundo ao rolar
    const topo = raiz.querySelector(".topo");
    const rolou = () => topo && topo.classList.toggle("rolou", window.scrollY > 20);
    window.onscroll = rolou; rolou();

    // contadores: contam do zero quando aparecem na tela
    // (na prévia do painel só no primeiro desenho, pra não ficar piscando enquanto você digita)
    const animar = (!PREVIA || primeiroDesenho) && !IMPRIMIR && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (animar) {
      const obs = new IntersectionObserver((ents) => ents.forEach((en) => {
        if (!en.isIntersecting) return;
        obs.unobserve(en.target);
        const barra = en.target._barra;
        if (barra) { void barra.offsetWidth; barra.style.width = barra.dataset.barra; }
        else contar(en.target);
      }), { threshold: 0.4 });
      raiz.querySelectorAll("[data-contar]").forEach((el) => { if (/\d/.test(el.dataset.contar)) { el.textContent = zerado(el.dataset.contar); obs.observe(el); } });
      // barrinhas crescem do zero, no mesmo ritmo dos números
      raiz.querySelectorAll("[data-barra]").forEach((el) => { el.style.width = "0"; el.classList.add("cresce"); el.parentElement._barra = el; obs.observe(el.parentElement); });
    }
    primeiroDesenho = false;
    // entrada suave das seções
    if (!PREVIA && "IntersectionObserver" in window) {
      const obs2 = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("visto"); obs2.unobserve(en.target); } }), { threshold: 0.08 });
      raiz.querySelectorAll(".sec, .contato, .dep-faixa-area").forEach((s) => { s.classList.add("surge"); obs2.observe(s); });
    }
  }

  /** Separa "R$ 1,3M+" em antes / número / depois, conforme o idioma. */
  function partesNumero(txt) {
    const m = String(txt).match(/^(\D*)([\d.,]+)(.*)$/);
    if (!m) return null;
    const dec = L === "en" ? "." : ",", mil = L === "en" ? "," : ".";
    const temDecimal = new RegExp(`\\${dec}\\d{1,2}$`).test(m[2]);
    const alvo = parseFloat(m[2].split(mil).join("").replace(dec, "."));
    if (!isFinite(alvo) || alvo <= 0) return null;
    return { antes: m[1], alvo, depois: m[3], casas: temDecimal ? m[2].split(dec)[1].length : 0 };
  }
  const formatar = (v, casas) => v.toLocaleString(L === "en" ? "en-US" : "pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const zerado = (txt) => { const p = partesNumero(txt); return p ? p.antes + formatar(0, p.casas) + p.depois : txt; };

  /** "140M+" conta de 0 até 140 e mantém o que vem antes/depois do número. */
  function contar(el) {
    const txt = el.dataset.contar;
    const p = partesNumero(txt);
    if (!p) { el.textContent = txt; return; }
    const inicio = performance.now(), dur = 1800;
    const passo = (agora) => {
      const k = Math.min(1, (agora - inicio) / dur);
      const v = p.alvo * (1 - Math.pow(1 - k, 3));
      el.textContent = k < 1 ? p.antes + formatar(v, p.casas) + p.depois : txt;
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  function mensagem(chaveTitulo, chaveTexto) {
    document.documentElement.className = "t-feh f-feh";
    raiz.innerHTML = `<div class="aviso-pagina"><h1>${esc(ui(chaveTitulo))}</h1><p>${esc(ui(chaveTexto))}</p></div>`;
  }

  // ------------------------------------------------------------------
  // CARREGAR
  // ------------------------------------------------------------------
  async function carregar() {
    if (PREVIA) {
      window.addEventListener("message", (e) => {
        if (e.origin !== location.origin || !e.data || e.data.tipo !== "portfolio-dados") return;
        if (e.data.lang === "en" || e.data.lang === "pt") L = e.data.lang;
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
      if (!dados) return mensagem("emBreve", "naoPublicado");
    } else {
      const ok = /^https:\/\//.test(CFG.SUPABASE_URL || "") && CFG.SUPABASE_ANON_KEY && window.supabase;
      if (!ok) return mensagem("indisponivel", "tenteDeNovo");
      try {
        const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
        const { data, error } = await sb.from("portfolio").select("dados, publicado, updated_at").eq("id", "principal").maybeSingle();
        if (error) throw error;
        if (!data) return mensagem("emBreve", "naoPublicado");
        dados = { ...(data.dados || {}), atualizado: data.updated_at, _rascunho: !data.publicado };
      } catch (e) {
        console.error(e);
        return mensagem("indisponivel", "tenteDeNovo");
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
