// =====================================================================
// portfolio-admin.js: a aba PORTFÓLIO do painel.
//  - Esquerda: o formulário (seções que abrem e fecham).
//  - Direita: a prévia ao vivo (a própria página pública dentro de um iframe).
//  - Salvar grava na tabela "portfolio" (linha "principal") do Supabase.
//  - "Publicado" liga/desliga o link público pras marcas.
//  - "Editando em: Português | English" troca os campos pra versão em inglês
//    (cada texto ganha um irmão "<campo>_en"; vazio = usa o português).
// Fotos e vídeos vão pro bucket "portfolio" do Supabase Storage.
// Precisa do sql/05_portfolio.sql rodado no Supabase.
// =====================================================================
(function () {
  "use strict";
  const A = () => window.App;
  const esc = (s) => A().esc(s);
  const CHAVE_LOCAL = "portfolio_local";
  const RASCUNHO_LOCAL = "portfolio_rascunho"; // cópia de segurança do que ainda não foi salvo
  const VERSAO = 2;

  let D = null;            // os dados em edição
  let publicado = false;
  let sujo = false;
  let carregado = false;
  let tabelaOk = true;
  let raiz = null;
  let iframe = null;
  let modo = "computador";
  let idiomaEd = "pt";     // "pt" ou "en": qual versão os campos editam
  let timerPrevia = null;
  let secAberta = "capa";

  // ------------------------------------------------------------------
  // Conteúdo inicial (vindo dos portfólios do Canva). Tudo editável.
  // ------------------------------------------------------------------
  const T = (categoria, titulo, marca = "", titulo_en = "") => ({ url: "", capa: "", tipo: "", categoria, marca, titulo, titulo_en, resultado: "", resultadoRotulo: "", destaque: false });
  const P = (grupo, n, preco, tipo, tipo_en, itens, itens_en, economia = "", selo = "") => ({
    grupo, nome: `Pacote ${n}`, nome_en: `Package ${n}`, preco, tipo, tipo_en, itens, itens_en,
    economia, economia_en: economia.replace("Você economiza", "You save"), selo, selo_en: selo ? "Most popular" : "",
  });
  const M = (rede, rotulo, rotulo_en) => ({ rede, valor: "", rotulo, rotulo_en });
  const NOVO_DEP = () => ({ logo: "", arroba: "", tipo: "", tipo_en: "", texto: "", texto_en: "", resultado: "", resultadoRotulo: "", resultadoRotulo_en: "", autor: "" });

  function padrao() {
    return {
      _versao: VERSAO,
      tema: "feh", fonte: "feh", cor: "#FF649D", corFundo: "",
      capa: {
        foto: "", nome: "Fernanda Sette", arroba: "@feh7",
        titulo: "UGC Creator & Influenciadora", titulo_en: "UGC Creator & Influencer",
        cidade: "Belo Horizonte, MG · Brasil", cidade_en: "Belo Horizonte, MG · Brazil",
        disponibilidade: "Agenda aberta para 2027", disponibilidade_en: "Booking for 2027",
        chamada: "Conteúdos que *conectam de verdade*", chamada_en: "Content that *truly connects*",
        frase: "Vídeos estratégicos que fazem as pessoas se identificarem, despertam desejo e mostram, de forma natural, como a sua marca faz parte do dia a dia.",
        frase_en: "Strategic videos that make people relate, spark desire and show, naturally, how your brand fits into everyday life.",
        nichos: "Beleza & Moda, Rotina & Saúde, Casa & Decoração, Experiências & Serviços",
        nichos_en: "Beauty & Fashion, Routine & Health, Home & Decor, Experiences & Services",
        botao: "Quero criar com você", botao_en: "Let's create together",
        botaoTopo: "Trabalhe comigo", botaoTopo_en: "Work with me",
      },
      numeros: [
        { valor: "100+", rotulo: "vídeos gravados", rotulo_en: "videos recorded" },
        { valor: "80+", rotulo: "marcas parceiras", rotulo_en: "brand partners" },
        { valor: "", rotulo: "views acumuladas", rotulo_en: "total views" },
        { valor: "", rotulo: "anos de experiência", rotulo_en: "years of experience" },
      ],
      destaquesTitulo: "", destaquesTexto: "",
      sobreTitulo: "Oie! Eu sou a *Fernanda*", sobreTitulo_en: "Hi! I'm *Fernanda*",
      sobreSubtitulo: "mas pode me chamar de Feh :)", sobreSubtitulo_en: "but you can call me Feh :)",
      sobre: "Tenho 21 anos, sou cristã, recém-casada e mãe de pet. Meu foco são *vídeos estratégicos* que *conectam de verdade com o público*.\n\nAcredito que os melhores conteúdos são aqueles que fazem as pessoas se identificarem, despertam desejos e mostram de forma natural como uma marca pode fazer parte do dia a dia delas.\n\nSe a sua marca busca conteúdos que vão além da divulgação e que conquistam a *atenção do público* de forma *leve e verdadeira*, vai ser um prazer construirmos essa conexão juntos!",
      sobre_en: "I'm 21, Christian, newly married and a pet mom. My focus is *strategic videos* that *truly connect with the audience*.\n\nI believe the best content is the kind that makes people relate, sparks desire and naturally shows how a brand can be part of their everyday life.\n\nIf your brand is looking for content that goes beyond promotion and wins the *audience's attention* in a *light and genuine* way, it will be a pleasure to build this connection together!",
      sobreMarcas: "+80 marcas trabalhadas", sobreMarcas_en: "80+ brands worked with",
      sobreResultados: "Case TikTok Shop: um vídeo simples e espontâneo testando um mini mixer portátil passou de 1,3 milhão de visualizações orgânicas, vendeu mais de 550 unidades e gerou mais de R$ 17 mil em vendas para a loja.",
      sobreResultados_en: "TikTok Shop case: a simple, spontaneous video testing a portable mini mixer passed 1.3 million organic views, sold over 550 units and generated more than R$ 17k in sales for the store.",
      sobreFoto: "",
      marcasTitulo: "",
      marcas: ["Magazine Luiza", "Mercado Livre", "Samsung", "99Food", "99Pay", "Americanas", "Ruby Rose", "Seda", "Dove", "Prohall", "Rituária", "Principia", "Creamy", "Hada Labo", "Melu", "Shein", "Lay's", "Eskimó", "Color Wow", "Gillette Venus", "Secret", "Webmotors"].map((nome) => ({ nome, logo: "" })),
      trabalhosTitulo: "", trabalhosTexto: "",
      trabalhos: [
        Object.assign(T("TikTok Shop", "Mini mixer portátil", "TikTok Shop", "Portable mini mixer"), { resultado: "+1,3M views", resultado_en: "+1.3M views", resultadoRotulo: "550+ vendas e R$ 17 mil gerados", resultadoRotulo_en: "550+ sales and R$ 17k generated", destaque: true }),
        T("TikTok Shop", "Gel de limpeza GL-01", "Principia", "Cleansing gel GL-01"), T("TikTok Shop", "Ventilador portátil", "Bettdow", "Portable fan"),
        T("Casa", "Review · Colchão com vibromassagem", "", "Review · Massage mattress"), T("Casa", "Problema x Solução · Robô limpa-vidros", "", "Problem x Solution · Window-cleaning robot"), T("Casa", "Review · Robô aspirador", "", "Review · Robot vacuum"), T("Casa", "Depoimento · Vistoria de apê", "", "Testimonial · Apartment inspection"),
        T("Gastronomia", "Depoimento + Review · Hamburgueria", "", "Testimonial + Review · Burger place"), T("Gastronomia", "Promoção", "99Food", "Promotion"), T("Gastronomia", "Novos sabores", "Lay's", "New flavors"), T("Gastronomia", "Relançamento", "Eskimó", "Relaunch"),
        T("Cabelo", "Educativo · Spray anti-frizz", "Color Wow", "Educational · Anti-frizz spray"), T("Cabelo", "Perfume capilar", "Prohall", "Hair perfume"), T("Cabelo", "Óleo + sérum", "Seda", "Oil + serum"), T("Cabelo", "Problema x Solução · Lançamento óleo", "", "Problem x Solution · Oil launch"),
        T("Maquiagem", "Review · Blush cremoso", "Ruby Rose", "Review · Cream blush"), T("Maquiagem", "Review · Lip oil", "Ruby Rose", "Review · Lip oil"), T("Maquiagem", "Máscara de cílios", "Melu", "Mascara"), T("Maquiagem", "Problema x Solução · Batom que dura o dia todo", "", "Problem x Solution · All-day lipstick"),
        T("Skincare", "Problema x Solução · Sérum para manchas", "", "Problem x Solution · Dark spot serum"), T("Skincare", "Review", "Creamy", "Review"), T("Skincare", "Cleansing oil", "Hada Labo", "Cleansing oil"),
        T("Bodycare", "Review · Desodorante", "Secret", "Review · Deodorant"), T("Bodycare", "Óleo de banho", "Dove", "Shower oil"), T("Bodycare", "Dicas de Carnaval · Lançamento", "Gillette Venus", "Carnival tips · Launch"),
        T("Moda", "Provador", "Shein", "Try-on haul"), T("Moda", "Review · Sandália anatômica", "", "Review · Comfort sandals"), T("Moda", "GRWM · Look perfumado", "", "GRWM · Scented look"),
        T("Acessórios", "Unboxing · Óticas Prevent", "", "Unboxing · Óticas Prevent"), T("Acessórios", "Depoimento · Óculos clip-on", "", "Testimonial · Clip-on glasses"), T("Acessórios", "Unboxing · Relógio minimalista", "", "Unboxing · Minimalist watch"),
        T("Fitness", "Inauguração · Pilates Pratique", "", "Opening · Pilates Pratique"), T("Fitness", "Problema x Solução · Lançamento WheyDrink", "", "Problem x Solution · WheyDrink launch"), T("Fitness", "Problema x Solução · Marmitas práticas", "", "Problem x Solution · Ready meals"),
        T("Saúde", "4 MAG", "Rituária", "4 MAG"), T("Saúde", "Gummy própolis", "Rituária", "Propolis gummy"), T("Saúde", "Storytelling · App para manipulados", "", "Storytelling · Compounding pharmacy app"),
        T("Serviços e Experiências", "Lifestyle / Vlog · Alongamento de unha", "", "Lifestyle / Vlog · Nail extensions"), T("Serviços e Experiências", "Trend do narrador · Alongamento de unha", "", "Narrator trend · Nail extensions"), T("Serviços e Experiências", "Review · Day use", "", "Review · Day pass"),
        T("Tech e Apps", "Gemini", "Samsung", "Gemini"), T("Tech e Apps", "Gastar ganhando cashback", "99Pay", "Spend and earn cashback"), T("Tech e Apps", "React · Moda BBB", "Mercado Livre", "React · BBB fashion"),
        T("E-commerce e Marketplace", "Achadinhos", "Magazine Luiza", "Finds"), T("E-commerce e Marketplace", "Achadinhos Mondelez", "Americanas", "Mondelez finds"), T("E-commerce e Marketplace", "Odorizante pra carro", "Coala x Webmotors", "Car air freshener"),
      ],
      termosEn: {
        "Casa": "Home", "Gastronomia": "Food", "Cabelo": "Hair", "Maquiagem": "Makeup", "Skincare": "Skincare", "Bodycare": "Bodycare",
        "Moda": "Fashion", "Acessórios": "Accessories", "Fitness": "Fitness", "Saúde": "Health", "Serviços e Experiências": "Services & Experiences",
        "Tech e Apps": "Tech & Apps", "E-commerce e Marketplace": "E-commerce & Marketplace", "TikTok Shop": "TikTok Shop",
        "UGC": "UGC", "Publicidade": "Sponsored posts", "Outros": "Other",
      },
      servicosTitulo: "O que faz *sentido pra você?*", servicosTitulo_en: "What makes *sense for you?*",
      servicos: [
        { titulo: "Conteúdo UGC", titulo_en: "UGC content", selo: "Mais pedido", selo_en: "Most requested", preco: "",
          descricao: "Vídeos e fotos autênticos e criativos pra sua marca usar nos próprios canais: redes, anúncios, site e e-commerce.",
          descricao_en: "Authentic, creative videos and photos for your brand to use on its own channels: social media, ads, website and e-commerce.",
          itens: "Orgânico, ADS, Site e e-commerce", itens_en: "Organic, Ads, Website & e-commerce" },
        { titulo: "TikTok Shop Creator", titulo_en: "TikTok Shop Creator", selo: "", preco: "",
          descricao: "Vídeos pro TikTok Shop, com demonstração do produto e foco em conversão e vendas.",
          descricao_en: "Videos for TikTok Shop, with product demos and a focus on conversion and sales.",
          itens: "Gancho + CTA, Demonstração, Foco em vendas", itens_en: "Hook + CTA, Product demo, Sales-focused" },
        { titulo: "Publicidade", titulo_en: "Sponsored posts", selo: "", preco: "",
          descricao: "Divulgação da sua marca no meu Instagram, TikTok e/ou YouTube, conectando você ao meu público.",
          descricao_en: "Your brand featured on my Instagram, TikTok and/or YouTube, connecting you with my audience.",
          itens: "Reels, Stories, Feed, TikTok", itens_en: "Reels, Stories, Feed, TikTok" },
        { titulo: "Provador", titulo_en: "Try-on", selo: "", preco: "",
          descricao: "Apresentação de peças e looks, gravando na loja física ou em casa, a partir do recebimento dos produtos.",
          descricao_en: "Showcasing pieces and outfits, filmed in your store or at home once I receive the products.",
          itens: "Na loja, Em casa, Looks e peças", itens_en: "In store, At home, Outfits & pieces" },
        { titulo: "Modelo comercial", titulo_en: "Commercial model", selo: "", preco: "",
          descricao: "Participação em campanhas publicitárias, ensaios fotográficos, catálogos e produções de imagem para marcas.",
          descricao_en: "Taking part in ad campaigns, photo shoots, catalogs and image productions for brands.",
          itens: "Campanhas, Ensaios, Catálogos", itens_en: "Campaigns, Photo shoots, Catalogs" },
        { titulo: "Presença em eventos", titulo_en: "Event appearances", selo: "", preco: "",
          descricao: "Participação em inaugurações, lançamentos e eventos, com possibilidade de cobertura e criação de conteúdo.",
          descricao_en: "Appearing at openings, launches and events, with optional coverage and content creation.",
          itens: "Inaugurações, Lançamentos, Cobertura", itens_en: "Openings, Launches, Coverage" },
      ],
      mostrarPrecos: false, servicosNota: "",
      metricasTitulo: "", metricasTexto: "", metricasFonte: "",
      metricas: [
        M("Instagram", "seguidores", "followers"), M("Instagram", "alcance (30 dias)", "reach (30 days)"),
        M("Instagram", "visualizações (30 dias)", "views (30 days)"), M("Instagram", "interações (30 dias)", "interactions (30 days)"),
        M("TikTok", "seguidores", "followers"), M("TikTok", "curtidas", "likes"),
        M("YouTube", "inscritos", "subscribers"),
      ],
      publico: {
        texto: "Meu público no Instagram e no TikTok é formado principalmente por mulheres entre 18 e 34 anos, interessadas em beleza, autocuidado, moda e estilo de vida.",
        texto_en: "My audience on Instagram and TikTok is mostly women aged 18 to 34, interested in beauty, self-care, fashion and lifestyle.",
        mulheres: "", homens: "", idades: [{ faixa: "18-24", pct: "" }, { faixa: "25-34", pct: "" }, { faixa: "35-44", pct: "" }], cidades: "",
      },
      investimentoTitulo: "",
      investimentoGrupos: {
        "UGC": "Vídeos de 30 seg a 1:30 min. Avulso: 1 vídeo R$ 350 · 1 foto R$ 39 (orgânico + ADS).",
        "Publicidade": "Avulso: Reels R$ 579 · Foto no feed R$ 97 · Carrossel R$ 279.",
        "TikTok Shop": "Pra TikTok Shop eu trabalho com pacotes mais acessíveis: são vídeos simples, rápidos de gravar e focados na demonstração e na fala direta sobre o produto.",
      },
      investimentoGruposEn: {
        "UGC": "Videos from 30 sec to 1:30 min. Single: 1 video R$ 350 · 1 photo R$ 39 (organic + ads).",
        "Publicidade": "Single: Reels R$ 579 · Feed photo R$ 97 · Carousel R$ 279.",
        "TikTok Shop": "For TikTok Shop I work with more affordable packages: simple videos, quick to film and focused on demonstrating and talking directly about the product.",
      },
      pacotes: [
        P("UGC", 1, "349", "Orgânico", "Organic", "1 vídeo, 1 foto", "1 video, 1 photo", "Você economiza R$ 40"),
        P("UGC", 2, "597", "Orgânico + ADS", "Organic + Ads", "2 vídeos, 2 fotos", "2 videos, 2 photos", "Você economiza R$ 181", "Mais popular"),
        P("UGC", 3, "897", "Orgânico + ADS", "Organic + Ads", "3 vídeos, 3 fotos", "3 videos, 3 photos", "Você economiza R$ 270"),
        P("Publicidade", 1, "697", "Orgânico", "Organic", "1 vídeo Insta (repost TikTok), 1 foto (de capa), Stories (3 telas)", "1 Insta video (TikTok repost), 1 photo (cover), Stories (3 frames)", "Você economiza R$ 157"),
        P("Publicidade", 2, "1.259", "Orgânico + ADS", "Organic + Ads", "2 vídeos Insta (repost TikTok), 1 foto no feed, Stories (3 telas)", "2 Insta videos (TikTok repost), 1 feed photo, Stories (3 frames)", "Você economiza R$ 176", "Mais popular"),
        P("Publicidade", 3, "1.797", "Orgânico + ADS", "Organic + Ads", "3 vídeos Insta (repost TikTok), 2 fotos no feed, 2 combos de stories (3 telas cada)", "3 Insta videos (TikTok repost), 2 feed photos, 2 story sets (3 frames each)", "Você economiza R$ 492"),
        P("TikTok Shop", 1, "397", "Gancho + CTA", "Hook + CTA", "3 vídeos simples", "3 simple videos"),
        P("TikTok Shop", 2, "547", "Gancho + CTA", "Hook + CTA", "5 vídeos simples", "5 simple videos", "", "Mais popular"),
        P("TikTok Shop", 3, "890", "Gancho + CTA", "Hook + CTA", "10 vídeos simples", "10 simple videos"),
        P("TikTok Shop", 4, "1.250", "Gancho + CTA", "Hook + CTA", "15 vídeos simples", "15 simple videos"),
        P("TikTok Shop", 5, "1.590", "Gancho + CTA", "Hook + CTA", "20 vídeos simples", "20 simple videos"),
      ],
      investimentoNota: "",
      etapasTitulo: "",
      etapas: [
        { titulo: "Briefing", titulo_en: "Briefing", descricao: "Faço um estudo da marca e alinhamos todos os detalhes. Recebo o briefing e o(s) produto(s).", descricao_en: "I study your brand and we align every detail. I receive the brief and the product(s)." },
        { titulo: "Roteiro", titulo_en: "Script", descricao: "Crio e envio o roteiro para aprovação. Ajusto o que precisar.", descricao_en: "I write the script and send it for approval, adjusting whatever is needed." },
        { titulo: "Produção", titulo_en: "Production", descricao: "Gravo com cuidado em cada detalhe: luz, ângulo, fala. Edito e envio para aprovação final.", descricao_en: "I film with care for every detail: light, angle, speech. Then I edit and send it for final approval." },
        { titulo: "Entrega", titulo_en: "Delivery", descricao: "Arquivos organizados em alta qualidade, prontos pra usar onde quiser.", descricao_en: "Organized, high-quality files, ready to use wherever you want." },
      ],
      depoimentosTitulo: "", depoimentosTexto: "",
      depoimentos: [NOVO_DEP()],
      faqTitulo: "",
      faq: [
        { pergunta: "Como usar o conteúdo UGC?", pergunta_en: "How can I use UGC content?", resposta: "Os conteúdos podem ser usados de forma orgânica nas redes sociais, no site e em catálogos, e também como criativo nos seus anúncios (ADS).", resposta_en: "The content can be used organically on social media, your website and catalogs, and also as creatives in your ads." },
        { pergunta: "Por quanto tempo posso usar?", pergunta_en: "How long can I use it?", resposta: "Uso vitalício pra redes sociais, site, catálogos e similares. Direito de uso de imagem em anúncios de tráfego pago por 4 meses.", resposta_en: "Lifetime use for social media, website, catalogs and similar. Image rights for paid ads for 4 months." },
        { pergunta: "Tem exclusividade?", pergunta_en: "Is there exclusivity?", resposta: "Pra garantir exclusividade no seu nicho, a gente conversa sobre um investimento extra.", resposta_en: "To guarantee exclusivity in your niche, we can talk about an additional fee." },
        { pergunta: "Qual o prazo de entrega?", pergunta_en: "What's the delivery time?", resposta: "Os conteúdos são entregues em até 10 dias depois que eu recebo o(s) produto(s). Em caso de urgência, tem uma taxa de 30% sobre o valor do conteúdo.", resposta_en: "Content is delivered within 10 days after I receive the product(s). For rush orders, there's a 30% fee on the content price." },
      ],
      contato: {
        disponibilidade: "Agenda aberta para 2027", disponibilidade_en: "Booking open for 2027",
        chamada: "Vamos trabalhar *juntos?*", chamada_en: "Shall we work *together?*",
        texto: "Se você chegou até aqui, já sabe que a gente combina! Me conta sobre o seu projeto e vamos montar algo que funcione de verdade.",
        texto_en: "If you made it this far, you already know we're a match! Tell me about your project and let's build something that really works.",
        whatsapp: "", email: "", instagram: "@feh7", tiktok: "", youtube: "", site: "", formulario: true,
      },
      ocultar: {},
    };
  }

  /** Copia as traduções do padrão pros textos que continuam iguais ao padrão (dados salvos antes do inglês existir). */
  function completarIngles(salvo, base) {
    if (Array.isArray(salvo) && Array.isArray(base)) {
      for (const item of salvo) {
        if (!item || typeof item !== "object") continue;
        const par = base.find((b) => b && typeof b === "object" && Object.keys(b).some((k) => k.endsWith("_en") && tem(b[k.slice(0, -3)]) && b[k.slice(0, -3)] === item[k.slice(0, -3)]));
        if (par) completarIngles(item, par);
      }
      return;
    }
    if (!salvo || !base || typeof salvo !== "object" || typeof base !== "object") return;
    for (const k of Object.keys(base)) {
      if (k.endsWith("_en")) {
        const pt = k.slice(0, -3);
        if (!tem(salvo[k]) && salvo[pt] === base[pt]) salvo[k] = base[k];
      } else if (salvo[k] && typeof salvo[k] === "object") completarIngles(salvo[k], base[k]);
    }
  }
  const tem = (s) => String(s ?? "").trim() !== "";

  /** Ajustes pra quem salvou na versão 1 (sem mexer no que você já tinha mudado). */
  function migrar(s, p) {
    if ((s._versao || 1) >= VERSAO) return;
    const cap = s.capa || (s.capa = {});
    const con = s.contato || (s.contato = {});
    if (cap.nome === "Feh Sette") cap.nome = p.capa.nome;
    if (cap.titulo === "UGC e Influenciadora") cap.titulo = p.capa.titulo;
    if (!tem(cap.cidade)) cap.cidade = p.capa.cidade;
    if (!tem(cap.arroba)) cap.arroba = p.capa.arroba;
    if (cap.nichos === "Beleza & Moda, Rotina & Saúde, Casa & Decoração, Hospedagens & Experiências") cap.nichos = p.capa.nichos;
    if (s.cor === "#F2A0A6" && (s.tema || "feh") === "feh") s.cor = p.cor;
    if ((s.numeros || []).some((x) => x.rotulo === "views em um único vídeo")) s.numeros = p.numeros;
    if (s.sobreTitulo === "Prazer, eu sou a *Feh*") s.sobreTitulo = p.sobreTitulo;
    if (String(s.sobre || "").startsWith("Tenho 21 anos, sou cristã, recém-casada e mãe de pet (2 gatinhas).")) s.sobre = p.sobre;
    if (s.trabalhosTexto === "Clique na categoria pra ver os conteúdos.") s.trabalhosTexto = "";
    if ((s.servicos || []).map((x) => x.titulo).join("|") === "Conteúdo UGC|TikTok Shop|Publicidade") s.servicos = p.servicos;
    if ((s.etapas || []).map((x) => x.titulo).join("|") === "Alinhamento|Roteiro|Gravação + edição|Entrega") s.etapas = p.etapas;
    if (Array.isArray(s.depoimentos)) {
      s.depoimentos = s.depoimentos.map((d) => ({ ...NOVO_DEP(), ...d, tipo: d.tipo || d.cargo || "" }));
      if (!s.depoimentos.length) s.depoimentos = [NOVO_DEP()];
    }
    if (con.disponibilidade === "Respondo em até 24h") con.disponibilidade = p.contato.disponibilidade;
    if (con.texto === "Me conta sobre a sua marca e o objetivo da campanha que eu te mando uma proposta.") con.texto = p.contato.texto;
    if (!tem(con.instagram)) con.instagram = p.contato.instagram;
    // o público agora mora na seção Métricas
    if (s.ocultar && s.ocultar.publico) { delete s.ocultar.publico; }
    delete s.palavras;
  }

  /** Junta o que veio do banco com o padrão (campo novo que não existia ganha o valor padrão). */
  function juntar(salvo) {
    const p = padrao();
    if (!salvo || typeof salvo !== "object") return p;
    salvo = JSON.parse(JSON.stringify(salvo));
    migrar(salvo, p);
    const out = { ...p, ...salvo };
    for (const k of ["capa", "publico", "contato", "ocultar", "investimentoGrupos", "investimentoGruposEn", "termosEn"]) out[k] = { ...p[k], ...(salvo[k] || {}) };
    completarIngles(out, p);
    out._versao = VERSAO;
    return out;
  }

  // ------------------------------------------------------------------
  // Caminhos tipo "capa.nome" ou "trabalhos.3.url"
  // ------------------------------------------------------------------
  function pegar(caminho) { return caminho.split(".").reduce((o, k) => (o == null ? o : o[k]), D); }
  function por(caminho, valor) {
    const partes = caminho.split(".");
    let o = D;
    for (let i = 0; i < partes.length - 1; i++) {
      if (o[partes[i]] == null) o[partes[i]] = /^\d+$/.test(partes[i + 1]) ? [] : {};
      o = o[partes[i]];
    }
    o[partes[partes.length - 1]] = valor;
  }

  // ------------------------------------------------------------------
  // ESQUEMA DO FORMULÁRIO
  //  fixo: true = não tem versão em inglês (nome, @, números, links...)
  // ------------------------------------------------------------------
  const DICA_DESTAQUE = "Escreva *palavra* entre asteriscos pra ela sair em destaque (itálico rosa).";
  const SECOES = [
    { id: "aparencia", titulo: "Aparência", ir: "inicio", desc: "Cores, fundo e letras.", custom: () => htmlAparencia() },
    { id: "capa", titulo: "Capa", ir: "inicio", desc: "A primeira coisa que a marca vê.", campos: [
      { k: "capa.foto", r: "Sua foto", t: "img", a: "De preferência vertical, bem iluminada." },
      { k: "capa.nome", r: "Nome", t: "txt", ph: "Fernanda Sette", fixo: true, a: "O sobrenome aparece em letra cursiva no topo e no rodapé." },
      { k: "capa.titulo", r: "O que você é", t: "txt", ph: "UGC Creator & Influenciadora" },
      { k: "capa.arroba", r: "@ do Instagram", t: "txt", ph: "@feh7", fixo: true },
      { k: "capa.disponibilidade", r: "Selo de disponibilidade", t: "txt", ph: "Agenda aberta para 2027", a: "Aparece no selinho do topo, junto do “O que você é”, com uma bolinha verde piscando." },
      { k: "capa.chamada", r: "Frase grande (título)", t: "txt", ph: "Conteúdos que *conectam de verdade*", a: DICA_DESTAQUE },
      { k: "capa.frase", r: "Frase de apoio", t: "area" },
      { k: "capa.nichos", r: "Nichos", t: "txt", a: "Separe por vírgula." },
      { k: "capa.botao", r: "Texto do botão principal", t: "txt", ph: "Quero criar com você" },
      { k: "capa.botaoTopo", r: "Texto do botão do menu", t: "txt", ph: "Trabalhe comigo" },
    ] },
    { id: "numeros", titulo: "Números (contadores)", ir: "inicio", ocultavel: true, desc: "As caixinhas embaixo da capa. Os números contam do zero quando a página abre. Use o botãozinho de cada uma pra mostrar ou esconder.",
      lista: { k: "numeros", alternavel: true, item: "número", rotulo: (x) => [x.valor, x.rotulo].filter(Boolean).join(" ") || "Novo número", status: (x) => (x.valor ? "" : "sem número"), novo: () => ({ valor: "", rotulo: "", rotulo_en: "" }), campos: [
        { k: "valor", r: "Número", t: "txt", ph: "100+, 1,3M, 3...", fixo: true, meia: true, a: "Sem número, a caixinha não aparece na página." }, { k: "rotulo", r: "O que é", t: "txt", ph: "vídeos gravados", meia: true },
      ] } },
    { id: "sobre", titulo: "Sobre mim", ir: "sobre", ocultavel: true, campos: [
      { k: "sobreFoto", r: "Foto da seção (opcional)", t: "img", a: "Se ficar vazio, usa a foto da capa." },
      { k: "sobreTitulo", r: "Título", t: "txt", ph: "Oie! Eu sou a *Fernanda*", a: "A palavra entre *asteriscos* sai em letra cursiva rosa." },
      { k: "sobreSubtitulo", r: "Frasezinha embaixo do título", t: "txt", ph: "mas pode me chamar de Feh :)" },
      { k: "sobre", r: "Texto", t: "area", alto: true, a: "Deixe uma linha em branco pra separar parágrafos. *Entre asteriscos* fica em negrito." },
      { k: "sobreMarcas", r: "Destaque 1 (marcas)", t: "txt", ph: "+80 marcas trabalhadas" },
      { k: "capa.cidade", r: "Destaque 2 (onde você mora)", t: "txt", ph: "Belo Horizonte, MG · Brasil" },
      { k: "sobreResultados", r: "Caixa de resultado (opcional)", t: "area", a: "Um resultado forte em destaque (case, números de venda...)." },
    ] },
    { id: "marcas", titulo: "Marcas (faixa de logos)", ir: "marcas", ocultavel: true, desc: "A faixa que corre de lado, com as logos em círculo. Sem logo, aparece o nome.", custom: () => htmlLogosEmLote(), campos: [
      { k: "marcasTitulo", r: "Título", t: "txt", ph: "Marcas que confiam no meu trabalho" },
    ], lista: { k: "marcas", item: "marca", rotulo: (x) => x.nome || "Nova marca", status: (x) => (x.logo ? "" : "sem logo"), novo: () => ({ nome: "", logo: "" }), campos: [
      { k: "nome", r: "Nome", t: "txt", fixo: true }, { k: "logo", r: "Logo", t: "img", a: "Ao enviar, você corta no círculo. Fica 1080×1080." },
    ] } },
    { id: "destaques", titulo: "Destaques", ir: "destaques", ocultavel: true, desc: "Mostra os conteúdos marcados com “Mostrar nos destaques”, com o resultado em letra grande.", campos: [
      { k: "destaquesTitulo", r: "Título", t: "txt", ph: "Conteúdos que *performaram*", a: DICA_DESTAQUE },
      { k: "destaquesTexto", r: "Texto de apoio", t: "txt" },
    ] },
    { id: "trabalhos", titulo: "Conteúdos (categorias)", ir: "trabalhos", ocultavel: true, desc: "Seus vídeos e fotos, separados por categoria. Só aparecem na página os que têm vídeo, foto ou link.", custom: () => (idiomaEd === "en" ? htmlTermos(categoriasOrdenadas(), "Nome das categorias em inglês") : htmlOrdemCategorias() + htmlEnvioEmLote()), campos: [
      { k: "trabalhosTitulo", r: "Título", t: "txt", ph: "Que tipo de conteúdo *você precisa?*", a: DICA_DESTAQUE },
      { k: "trabalhosTexto", r: "Dica embaixo das categorias", t: "txt", ph: "Clique na categoria para ver os conteúdos. Deslize para o lado ou use as setinhas para ver mais." },
    ], lista: { k: "trabalhos", item: "conteúdo", agrupar: "categoria", rotulo: (x) => [x.marca, x.titulo].filter(Boolean).join(" · ") || (x.driveId ? "Vídeo da vitrine" : "Novo conteúdo"), status: (x) => (x.url || x.capa ? (x.driveId ? "da vitrine" : "") : "sem vídeo"), novo: () => T(ultimaCategoria(), ""), campos: [
      { k: "url", r: "Vídeo ou foto", t: "midia", a: "Envie o arquivo ou cole o link de um Reels, TikTok ou YouTube." },
      { k: "capa", r: "Capa (opcional)", t: "img", a: "Com capa, os links de Instagram/TikTok viram um cartão com a imagem." },
      { k: "categoria", r: "Categoria", t: "txt", meia: true, lista: "categorias", fixo: true }, { k: "marca", r: "Marca", t: "txt", meia: true, fixo: true },
      { k: "titulo", r: "Formato / descrição curta", t: "txt", ph: "Review · Robô aspirador" },
      { k: "resultado", r: "Resultado", t: "txt", meia: true, ph: "+1,3M views" }, { k: "resultadoRotulo", r: "Detalhe do resultado", t: "txt", meia: true, ph: "550+ vendas" },
      { k: "destaque", r: "Mostrar nos destaques", t: "check" },
    ] } },
    { id: "servicos", titulo: "Serviços", ir: "servicos", ocultavel: true, campos: [
      { k: "servicosTitulo", r: "Título", t: "txt", ph: "O que faz *sentido pra você?*", a: DICA_DESTAQUE },
    ], lista: { k: "servicos", item: "serviço", rotulo: (x) => x.titulo || "Novo serviço", novo: () => ({ titulo: "", descricao: "", itens: "", selo: "", preco: "" }), campos: [
      { k: "titulo", r: "Nome", t: "txt" }, { k: "descricao", r: "Descrição", t: "area" },
      { k: "itens", r: "Etiquetas", t: "txt", a: "Separe por vírgula." }, { k: "selo", r: "Selo", t: "txt", ph: "Mais pedido", a: "Deixe vazio pra não ter selo." },
    ] } },
    { id: "metricas", titulo: "Métricas e público", ir: "metricas", ocultavel: true, desc: "Seus números nas redes. O botão puxa do Instagram; TikTok e YouTube você preenche.",
      custom: () => htmlRedesLigadas(),
      extra: () => `<button class="btn pequeno primario" type="button" data-puxar-ig>Puxar do Instagram</button>
        <div class="ajuda" style="margin-top:6px">Atualiza seguidores, alcance, visualizações e interações dos últimos 30 dias e o público (gênero, idade e cidades).</div>`,
      campos: [
        { k: "metricasTitulo", r: "Título", t: "txt", ph: "Minhas *métricas*", a: DICA_DESTAQUE },
        { k: "metricasTexto", r: "Texto de apoio", t: "txt", ph: "Números reais das minhas redes, direto dos insights." },
        { k: "metricasFonte", r: "Fonte / data dos dados", t: "txt", ph: "Instagram Insights, dez/2026" },
        { k: "publico.texto", r: "Resumo do público", t: "area" },
        { k: "publico.mulheres", r: "% mulheres", t: "num", meia: true }, { k: "publico.homens", r: "% homens", t: "num", meia: true },
        { k: "publico.cidades", r: "Principais cidades", t: "txt", fixo: true, a: "Separe por vírgula, da maior pra menor." },
      ],
      lista: { k: "metricas", item: "métrica", agrupar: "rede", rotulo: (x) => [x.valor, x.rotulo].filter(Boolean).join(" ") || "Nova métrica", status: (x) => (x.valor ? "" : "vazio"), novo: () => M(ultimaRede(), "", ""), campos: [
        { k: "rede", r: "Rede", t: "txt", meia: true, ph: "Instagram", lista: "redes", fixo: true }, { k: "valor", r: "Número", t: "txt", meia: true, ph: "12,3 mil", fixo: true },
        { k: "rotulo", r: "O que é", t: "txt", ph: "seguidores" },
      ] },
      lista2: { k: "publico.idades", titulo: "Faixas de idade", item: "faixa de idade", rotulo: (x) => x.faixa ? `${x.faixa}${x.pct ? ": " + x.pct + "%" : ""}` : "Nova faixa", novo: () => ({ faixa: "", pct: "" }), campos: [
        { k: "faixa", r: "Faixa", t: "txt", ph: "18-24", meia: true, fixo: true }, { k: "pct", r: "%", t: "num", meia: true },
      ] } },
    { id: "investimento", titulo: "Investimento (pacotes)", ir: "investimento", ocultavel: true, desc: "Os pacotes aparecem em abas pelo campo “Tipo”. Pra não mostrar preços, desligue a seção.", custom: () => htmlGruposPacotes(), campos: [
      { k: "investimentoTitulo", r: "Título", t: "txt", ph: "Pacotes pensados *pra sua marca*", a: DICA_DESTAQUE },
      { k: "investimentoNota", r: "Observação geral (embaixo)", t: "area" },
    ], lista: { k: "pacotes", item: "pacote", agrupar: "grupo", rotulo: (x) => [x.nome, x.preco && "R$ " + x.preco].filter(Boolean).join(" · ") || "Novo pacote", novo: () => ({ grupo: ultimoGrupo(), nome: "", preco: "", tipo: "", itens: "", economia: "", selo: "" }), campos: [
      { k: "grupo", r: "Tipo (aba)", t: "txt", meia: true, ph: "UGC", lista: "grupos", fixo: true }, { k: "nome", r: "Nome", t: "txt", meia: true, ph: "Pacote 1" },
      { k: "preco", r: "Preço (R$)", t: "txt", meia: true, ph: "597", fixo: true }, { k: "tipo", r: "Uso", t: "txt", meia: true, ph: "Orgânico + ADS" },
      { k: "itens", r: "O que inclui", t: "txt", a: "Separe por vírgula." },
      { k: "economia", r: "Economia", t: "txt", meia: true, ph: "Você economiza R$ 181" }, { k: "selo", r: "Selo", t: "txt", meia: true, ph: "Mais popular" },
    ] } },
    { id: "etapas", titulo: "Como funciona", ir: "etapas", ocultavel: true, campos: [
      { k: "etapasTitulo", r: "Título", t: "txt", ph: "Do briefing à entrega, *sem dor de cabeça*", a: DICA_DESTAQUE },
    ], lista: { k: "etapas", item: "etapa", rotulo: (x) => x.titulo || "Nova etapa", novo: () => ({ titulo: "", descricao: "" }), campos: [
      { k: "titulo", r: "Etapa", t: "txt" }, { k: "descricao", r: "Descrição", t: "area" },
    ] } },
    { id: "depoimentos", titulo: "Feedbacks das marcas", ir: "depoimentos", ocultavel: true, desc: "Com 3 ou mais, os cards deslizam sozinhos de um lado pro outro. Os 2 primeiros com resultado também flutuam na foto da capa.", campos: [
      { k: "depoimentosTitulo", r: "Título", t: "txt", ph: "O que as marcas *dizem*", a: DICA_DESTAQUE },
      { k: "depoimentosTexto", r: "Texto de apoio", t: "txt", ph: "Feedback de marcas que confiaram no meu trabalho." },
    ], lista: { k: "depoimentos", item: "feedback", rotulo: (x) => (x.arroba ? "@" + String(x.arroba).replace(/^@/, "") : "") || (x.texto || "").slice(0, 40) || "Novo feedback", status: (x) => (x.texto ? "" : "sem comentário"), novo: NOVO_DEP, campos: [
      { k: "logo", r: "Logo da marca", t: "img" },
      { k: "arroba", r: "@ da marca", t: "txt", ph: "@marca", meia: true, fixo: true },
      { k: "tipo", r: "Tipo de conteúdo", t: "txt", ph: "Combo de vídeos · TikTok Shop", meia: true },
      { k: "texto", r: "Comentário da marca", t: "area" },
      { k: "resultado", r: "Resultado (opcional)", t: "txt", ph: "+550", meia: true }, { k: "resultadoRotulo", r: "Detalhe do resultado", t: "txt", ph: "vendas", meia: true },
    ] } },
    { id: "faq", titulo: "Perguntas frequentes", ir: "faq", ocultavel: true, campos: [
      { k: "faqTitulo", r: "Título", t: "txt", ph: "Perguntas que *eu sempre recebo*", a: DICA_DESTAQUE },
    ], lista: { k: "faq", item: "pergunta", rotulo: (x) => x.pergunta || "Nova pergunta", novo: () => ({ pergunta: "", resposta: "" }), campos: [
      { k: "pergunta", r: "Pergunta", t: "txt" }, { k: "resposta", r: "Resposta", t: "area" },
    ] } },
    { id: "contato", titulo: "Contato", ir: "contato", desc: "Os botões só aparecem pro que estiver preenchido.", campos: [
      { k: "contato.disponibilidade", r: "Selo", t: "txt", ph: "Agenda aberta para 2027" },
      { k: "contato.chamada", r: "Chamada final", t: "txt", ph: "Vamos trabalhar *juntos?*", a: "A palavra entre *asteriscos* sai em letra cursiva." },
      { k: "contato.texto", r: "Texto", t: "area" },
      { k: "contato.whatsapp", r: "WhatsApp (com DDD)", t: "txt", ph: "(31) 99999-9999", meia: true, fixo: true },
      { k: "contato.email", r: "E-mail", t: "txt", ph: "contato@...", meia: true, fixo: true },
      { k: "contato.instagram", r: "Instagram", t: "txt", ph: "@feh7", meia: true, fixo: true },
      { k: "contato.tiktok", r: "TikTok", t: "txt", ph: "@seuarroba", meia: true, fixo: true },
      { k: "contato.youtube", r: "YouTube", t: "txt", ph: "@seucanal ou o link", meia: true, fixo: true },
      { k: "contato.site", r: "Site / outro link", t: "txt", meia: true, fixo: true },
      { k: "contato.formulario", r: "Mostrar formulário (nome, e-mail, marca, formato, prazo, quantidade)", t: "check" },
    ] },
  ];

  const ultimaCategoria = () => { const l = D.trabalhos || []; return l.length ? l[l.length - 1].categoria || "" : ""; };
  const ultimoGrupo = () => { const l = D.pacotes || []; return l.length ? l[l.length - 1].grupo || "" : ""; };
  const ultimaRede = () => { const l = D.metricas || []; return l.length ? l[l.length - 1].rede || "Instagram" : "Instagram"; };
  const distintos = (lista, k) => [...new Set((lista || []).map((x) => (x[k] || "").trim()).filter(Boolean))];
  const traduzivel = (c) => (c.t === "txt" || c.t === "area") && !c.fixo;
  const todasListas = () => SECOES.flatMap((s) => [s.lista, s.lista2].filter(Boolean));

  // ------------------------------------------------------------------
  // HTML dos campos
  // ------------------------------------------------------------------
  function htmlCampo(c, base) {
    let k = base ? `${base}.${c.k}` : c.k;
    const EN = idiomaEd === "en";
    if (EN && !traduzivel(c)) return "";
    const pt = EN ? pegar(k) : "";
    if (EN) k += "_en";
    const v = pegar(k);
    const id = "pf-" + k.replace(/\./g, "-");
    const ajuda = EN ? (tem(pt) ? `<div class="ajuda pf-pt">PT: ${esc(String(pt).slice(0, 220))}${String(pt).length > 220 ? "…" : ""}</div>` : "") : c.a ? `<div class="ajuda">${esc(c.a)}</div>` : "";
    const classe = `grupo ${c.meia ? "meia" : ""}`;
    const rotulo = esc(c.r) + (EN ? ` <span class="pf-en">EN</span>` : "");
    if (c.t === "check") {
      return `<div class="grupo"><label class="interruptor"><input type="checkbox" data-k="${k}" ${v !== false && v ? "checked" : ""}><span class="trilho"></span><span class="txt"><b>${esc(c.r)}</b></span></label></div>`;
    }
    if (c.t === "img" || c.t === "midia") {
      const u = String(v || "");
      const ehVideo = c.t === "midia" && (pegar(base + ".tipo") === "video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u));
      const ehImg = u && !ehVideo && (/^data:image/.test(u) || /\.(jpe?g|png|webp|gif|avif|svg)(\?|$)/i.test(u) || c.t === "img");
      const mini = !u ? `<div class="pf-mini vazio">${c.t === "img" ? "sem foto" : "vazio"}</div>`
        : ehVideo ? `<video class="pf-mini" src="${esc(u)}#t=0.1" muted preload="metadata"></video>`
        : ehImg ? `<img class="pf-mini" src="${esc(u)}" alt="">`
        : `<div class="pf-mini vazio">link</div>`;
      return `<div class="${classe}">
        <label for="${id}">${esc(c.r)}</label>
        <div class="pf-arquivo">
          ${mini}
          <div class="pf-arquivo-acoes">
            <label class="btn pequeno">${c.t === "img" ? "Enviar foto" : "Enviar vídeo ou foto"}
              <input type="file" hidden data-up="${k}" data-tipo="${c.t}" accept="${c.t === "img" ? "image/*" : "video/*,image/*"}"></label>
            ${u && /\.logo$/.test(k) ? `<button class="btn pequeno" type="button" data-cortar="${k}">Cortar</button>` : ""}
            ${u ? `<button class="btn pequeno fantasma perigo" type="button" data-limpar="${k}">Remover</button>` : ""}
            <input class="campo" id="${id}" data-k="${k}" data-redesenhar value="${/^data:/.test(u) ? "" : esc(u)}" placeholder="${c.t === "img" ? "ou cole o link da imagem" : "ou cole o link (Reels, TikTok, YouTube)"}">
          </div>
        </div>${ajuda}</div>`;
    }
    const ph = EN ? ` placeholder="${esc("In English…")}"` : c.ph ? ` placeholder="${esc(c.ph)}"` : "";
    const lista = c.lista ? ` list="pf-dl-${c.lista}"` : "";
    if (c.t === "area") return `<div class="${classe}"><label for="${id}">${rotulo}</label><textarea class="campo ${c.alto ? "alto" : ""}" id="${id}" data-k="${k}"${ph}>${esc(v || "")}</textarea>${ajuda}</div>`;
    if (c.t === "num") return `<div class="${classe}"><label for="${id}">${rotulo}</label><input class="campo" type="number" min="0" max="100" id="${id}" data-k="${k}" value="${esc(v ?? "")}"${ph}>${ajuda}</div>`;
    return `<div class="${classe}"><label for="${id}">${rotulo}</label><input class="campo" id="${id}" data-k="${k}" value="${esc(v ?? "")}"${ph}${lista}>${ajuda}</div>`;
  }

  function htmlItem(L, x, i, aberto) {
    const base = `${L.k}.${i}`;
    const st = L.status ? L.status(x) : "";
    const corpo = L.campos.map((c) => htmlCampo(c, base)).join("");
    if (idiomaEd === "en" && !corpo) return "";
    const alterna = L.alternavel && idiomaEd !== "en";
    return `<details class="pf-item ${alterna && x.oculto ? "oculta" : ""}" data-item="${base}" ${aberto ? "open" : ""}>
      <summary><span class="pf-item-nome">${esc(L.rotulo(x))}</span>${st && idiomaEd !== "en" ? `<span class="chip">${esc(st)}</span>` : ""}
        ${alterna ? `<label class="interruptor pf-mostrar" title="Mostrar na página"><input type="checkbox" data-ocultar-item="${base}" ${x.oculto ? "" : "checked"}><span class="trilho"></span></label>` : ""}
        ${idiomaEd === "en" ? "" : `<span class="pf-item-acoes">
          <button type="button" class="btn pequeno fantasma" data-mover="${base}" data-dir="-1" title="Subir">↑</button>
          <button type="button" class="btn pequeno fantasma" data-mover="${base}" data-dir="1" title="Descer">↓</button>
          <button type="button" class="btn pequeno fantasma perigo" data-apagar-item="${base}" title="Apagar">✕</button>
        </span>`}
      </summary>
      <div class="pf-item-corpo">${corpo}</div>
    </details>`;
  }

  function htmlLista(L, abrirIndice = -1) {
    const itens = pegar(L.k) || [];
    let corpo;
    if (L.agrupar) {
      const grupos = {};
      itens.forEach((x, i) => { const g = (x[L.agrupar] || "").trim() || "Sem categoria"; (grupos[g] = grupos[g] || []).push([x, i]); });
      const ordem = L.k === "trabalhos" ? categoriasOrdenadas() : [];
      const pos = (g) => { const i = ordem.indexOf(g); return i < 0 ? 1e6 : i; };
      corpo = Object.entries(grupos).sort((a, b) => pos(a[0]) - pos(b[0])).map(([g, xs]) => {
        const h = xs.map(([x, i]) => htmlItem(L, x, i, i === abrirIndice)).join("");
        return h ? `<div class="pf-grupo-lista"><div class="pf-grupo-nome">${esc(g)} <span>${xs.length}</span></div>${h}</div>` : "";
      }).join("");
    } else corpo = itens.map((x, i) => htmlItem(L, x, i, i === abrirIndice)).join("");
    if (idiomaEd === "en") return corpo || `<p class="pequeno">Nada pra traduzir aqui.</p>`;
    return `${corpo || `<p class="pequeno">Nenhum ${esc(L.item)} ainda.</p>`}
      <button class="btn pequeno" type="button" data-novo="${L.k}">+ Adicionar ${esc(L.item)}</button>`;
  }

  function htmlSecao(S) {
    const oculta = !!(D.ocultar || {})[S.id];
    const EN = idiomaEd === "en";
    const campos = (S.campos || []).map((c) => htmlCampo(c)).join("");
    const custom = S.custom && !(EN && S.id === "aparencia") ? S.custom() : "";
    const vazioEn = EN && !campos && !custom && !S.lista;
    return `<details class="pf-sec ${oculta ? "oculta" : ""}" data-sec="${S.id}" ${secAberta === S.id ? "open" : ""}>
      <summary>
        <span class="pf-sec-tit"><b>${esc(S.titulo)}</b>${S.desc && !EN ? `<span>${esc(S.desc)}</span>` : ""}</span>
        ${S.ocultavel ? `<label class="interruptor pf-mostrar" title="Mostrar esta seção na página"><input type="checkbox" data-ocultar="${S.id}" ${oculta ? "" : "checked"}><span class="trilho"></span></label>` : ""}
      </summary>
      <div class="pf-sec-corpo">
        ${vazioEn ? `<p class="pequeno">Nada pra traduzir aqui: é igual nos dois idiomas.</p>` : ""}
        ${S.extra && !EN ? `<div style="margin-bottom:14px">${S.extra()}</div>` : ""}
        ${custom}
        <div class="pf-campos">${campos}</div>
        ${S.lista ? `<div class="pf-lista" data-lista="${S.lista.k}">${htmlLista(S.lista)}</div>` : ""}
        ${S.lista2 ? `<div class="pf-grupo-nome" style="margin-top:16px">${esc(S.lista2.titulo)}</div><div class="pf-lista" data-lista="${S.lista2.k}">${htmlLista(S.lista2)}</div>` : ""}
      </div>
    </details>`;
  }

  function htmlAparencia() {
    const temas = [["feh", "Feh", "#F8F7F4", "#FF649D"], ["rosa", "Rosé", "#FBEFEE", "#D9707A"], ["areia", "Areia", "#F4EEE6", "#B4532A"], ["branco", "Branco", "#FFFFFF", "#111111"], ["noite", "Noite", "#13110F", "#E8B4A0"]];
    const fontes = [["feh", "Feh (Playfair + cursiva)"], ["serifa", "Editorial"], ["classica", "Clássica"], ["moderna", "Moderna"]];
    const cores = ["#FF649D", "#F2A0A6", "#E87F8B", "#D9707A", "#C2577A", "#8B5CF6", "#2F6F5E", "#111111"];
    return `
      <div class="grupo"><label>Tema</label><div class="pf-temas">${temas.map(([id, nome, bg, ac]) =>
        `<button type="button" class="pf-tema ${D.tema === id ? "ativo" : ""}" data-tema="${id}" data-cor="${ac}"><span style="background:${bg}"><i style="background:${ac}"></i></span>${nome}</button>`).join("")}</div></div>
      <div class="grupo"><label>Letras dos títulos</label><div class="segmentos">${fontes.map(([id, nome]) => `<button type="button" class="${D.fonte === id ? "ativo" : ""}" data-fonte="${id}">${nome}</button>`).join("")}</div></div>
      <div class="grupo"><label>Cor de destaque</label><div class="pf-cores">
        ${cores.map((c) => `<button type="button" class="pf-cor ${D.cor === c ? "ativo" : ""}" data-cor-pronta="${c}" style="background:${c}" title="${c}"></button>`).join("")}
        <input type="color" data-k="cor" value="${esc(D.cor || "#FF649D")}" title="Escolher outra cor">
        <input class="campo pf-hex" data-k="cor" data-hex value="${esc(D.cor || "")}" maxlength="7" placeholder="#FF649D">
      </div><div class="ajuda">Botões, selos e palavras destacadas usam essa cor. O amarelo dos detalhes acompanha o tema Feh.</div></div>
      <div class="grupo"><label>Fundo personalizado (opcional)</label><div class="pf-cores">
        <input type="color" data-k="corFundo" value="${esc(D.corFundo || "#F8F7F4")}">
        <input class="campo pf-hex" data-k="corFundo" data-hex value="${esc(D.corFundo || "")}" maxlength="7" placeholder="usa o do tema">
        ${D.corFundo ? `<button class="btn pequeno fantasma" type="button" data-limpar="corFundo">Usar o do tema</button>` : ""}
      </div></div>`;
  }

  function htmlEnvioEmLote() {
    return `<div class="pf-lote">
      <b>Enviar vários vídeos de uma vez</b>
      <div class="linha" style="margin-top:8px">
        <input class="campo" id="pf-lote-cat" placeholder="Categoria (ex: Casa)" list="pf-dl-categorias">
        <label class="btn pequeno primario">Escolher vídeos<input type="file" hidden multiple accept="video/*,image/*" id="pf-lote-arq"></label>
      </div>
      <div class="ajuda">Cada arquivo vira um conteúdo novo nessa categoria. Depois é só preencher a marca.</div>
    </div>`;
  }

  function htmlLogosEmLote() {
    if (idiomaEd === "en") return "";
    const comLogo = (D.marcas || []).filter((m) => m.logo).length;
    return `<div class="pf-lote">
      <b>Enviar várias logos de uma vez</b>
      <div class="linha" style="margin-top:8px">
        <label class="btn pequeno primario">Escolher logos<input type="file" hidden multiple accept="image/*" id="pf-logos-arq"></label>
        ${comLogo ? `<button class="btn pequeno" type="button" data-ajustar-logos>Ajustar as ${comLogo} logos no círculo</button>` : ""}
      </div>
      <div class="ajuda">Dê às imagens o nome da marca (ex: <b>Ruby Rose.png</b>). Se a marca já está na lista, a logo vai pra ela; se não, vira uma marca nova. Cada logo abre pra você cortar no círculo (1080×1080).</div>
    </div>`;
  }

  /** Categorias na ordem escolhida (as novas vão pro fim). */
  function categoriasOrdenadas() {
    const existentes = distintos(D.trabalhos, "categoria");
    const ordem = (D.ordemCategorias || []).filter((c) => existentes.includes(c));
    return [...ordem, ...existentes.filter((c) => !ordem.includes(c))];
  }

  function htmlOrdemCategorias() {
    const cats = categoriasOrdenadas();
    if (cats.length < 2) return "";
    return `<div class="pf-lote">
      <b>Ordem das categorias na página</b>
      <div class="pf-ordem">${cats.map((c, i) => `<div class="pf-ordem-item"><span>${i + 1}. ${esc(c)}</span>
        <button type="button" class="btn pequeno fantasma" data-ordem-cat="${i}" data-dir="-1" title="Subir" ${i ? "" : "disabled"}>↑</button>
        <button type="button" class="btn pequeno fantasma" data-ordem-cat="${i}" data-dir="1" title="Descer" ${i < cats.length - 1 ? "" : "disabled"}>↓</button></div>`).join("")}</div>
    </div>`;
  }

  function htmlRedesLigadas() {
    if (idiomaEd === "en") return "";
    const redes = [...new Set((D.metricas || []).map((x) => (x.rede || "").trim() || "Instagram"))];
    if (!redes.length) return "";
    const off = D.redesOcultas || {};
    return `<div class="pf-lote"><b>Redes que aparecem na página</b>
      <div class="pf-redes-on">${redes.map((r) => `<label class="interruptor"><input type="checkbox" data-rede-on="${esc(r)}" ${off[r] ? "" : "checked"}><span class="trilho"></span><span class="txt"><b>${esc(r)}</b></span></label>`).join("")}</div>
      <div class="ajuda">Desligada, a rede some da página, mas os números continuam guardados aqui.</div></div>`;
  }

  /** Dicionário de tradução (categorias, abas de pacotes). */
  function htmlTermos(nomes, titulo) {
    if (!nomes.length) return "";
    const tEn = D.termosEn || {};
    return `<div class="grupo pf-termos"><label>${esc(titulo)}</label>${nomes.map((n) => `
      <div class="linha" style="margin-bottom:6px"><span class="pequeno" style="min-width:42%">${esc(n)}</span>
      <input class="campo" data-termo="${esc(n)}" value="${esc(tEn[n] || "")}" placeholder="${esc(n)}"></div>`).join("")}</div>`;
  }

  function htmlGruposPacotes() {
    const grupos = distintos(D.pacotes, "grupo");
    if (!grupos.length) return "";
    if (idiomaEd === "en") {
      return htmlTermos(grupos, "Nome das abas em inglês") + `<div class="grupo"><label>Texto de cada aba <span class="pf-en">EN</span></label>${grupos.map((g) => `
        <div class="grupo" style="margin-bottom:10px"><div class="pequeno" style="margin-bottom:4px"><b>${esc(g)}</b></div>
        <textarea class="campo" data-k="investimentoGruposEn.${esc(g)}" placeholder="In English…">${esc((D.investimentoGruposEn || {})[g] || "")}</textarea>
        ${tem((D.investimentoGrupos || {})[g]) ? `<div class="ajuda pf-pt">PT: ${esc(D.investimentoGrupos[g])}</div>` : ""}</div>`).join("")}</div>`;
    }
    return `<div class="grupo"><label>Texto de cada aba</label>${grupos.map((g) => `
      <div class="grupo" style="margin-bottom:10px"><div class="pequeno" style="margin-bottom:4px"><b>${esc(g)}</b></div>
      <textarea class="campo" data-k="investimentoGrupos.${esc(g)}" placeholder="Ex: valores avulsos, duração dos vídeos...">${esc((D.investimentoGrupos || {})[g] || "")}</textarea></div>`).join("")}</div>`;
  }

  function datalists() {
    return `<datalist id="pf-dl-categorias">${distintos(D.trabalhos, "categoria").map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
      <datalist id="pf-dl-grupos">${distintos(D.pacotes, "grupo").map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
      <datalist id="pf-dl-redes">${[...new Set(["Instagram", "TikTok", "YouTube", ...distintos(D.metricas, "rede")])].map((c) => `<option value="${esc(c)}">`).join("")}</datalist>`;
  }

  function htmlIdiomaEd() {
    return `<div class="pf-idioma">
      <span>Editando em:</span>
      <div class="segmentos" id="pf-idioma">
        <button type="button" data-idioma="pt" class="${idiomaEd === "pt" ? "ativo" : ""}">Português</button>
        <button type="button" data-idioma="en" class="${idiomaEd === "en" ? "ativo" : ""}">English</button>
      </div>
      ${idiomaEd === "en" ? `<div class="ajuda">Você está editando a versão em <b>inglês</b> (botão EN da página). Campo vazio usa o texto em português. Fotos, vídeos, números e links são iguais nos dois idiomas.</div>` : ""}
    </div>`;
  }

  // ------------------------------------------------------------------
  // TELA
  // ------------------------------------------------------------------
  // No ar, o link bonito é fernandasette.github.io/portfolio/ (repo "portfolio", que só carrega esta página)
  const linkPublico = () => location.hostname === "fernandasette.github.io"
    ? "https://fernandasette.github.io/portfolio/"
    : new URL("portfolio/", location.href.split("#")[0]).href;

  async function abrir(pag, sub = "", extra = "") {
    if (sub === "enviar" || sub === "videos") {
      raiz = null; iframe = null;
      pag.classList.add("larga");
      pag.innerHTML = `<p class="muted">Carregando...</p>`;
      if (!carregado) await carregar();
      if (!document.body.contains(pag)) return;
      return sub === "enviar" ? window.PortfolioVideos.enviar(pag) : window.PortfolioVideos.meus(pag, extra);
    }
    if (sub === "vitrine") {
      pag.classList.add("larga");
      pag.innerHTML = `<div class="cabecalho"><div><span class="sobre">Portfólio</span><h1>Vitrine de <em>vídeos</em></h1><p class="sub">Os vídeos da pasta do Drive, pra escolher quais entram no portfólio.</p></div></div><div id="pf-vitrine"></div>`;
      raiz = null; iframe = null;
      return window.Vitrine.abrir(pag.querySelector("#pf-vitrine"));
    }
    pag.classList.add("larga");
    pag.innerHTML = `<p class="muted">Carregando portfólio...</p>`;
    if (!carregado) await carregar();
    if (!document.body.contains(pag)) return;
    desenharTela(pag);
  }

  async function carregar() {
    const sb = A().sb;
    let salvo = null;
    if (sb) {
      try {
        const { data, error } = await sb.from("portfolio").select("*").eq("id", "principal").maybeSingle();
        if (error) throw error;
        tabelaOk = true;
        if (data) { salvo = data.dados; publicado = !!data.publicado; }
      } catch (e) {
        console.error(e);
        tabelaOk = false;
      }
    } else {
      try { salvo = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || "null"); } catch { /* vazio */ }
      publicado = !!(salvo && salvo._publicado);
    }
    D = juntar(salvo);
    delete D._publicado;
    // recupera alterações não salvas (ex: a aba fechou sem querer)
    try {
      const r = JSON.parse(localStorage.getItem(RASCUNHO_LOCAL) || "null");
      if (r && r.dados && (!salvo || r.em > (salvo._salvoEm || 0))) {
        const ok = await A().confirmar("Recuperar alterações?", "Encontrei mudanças no portfólio que não foram salvas. Quer continuar de onde parou?", { sim: "Recuperar", nao: "Descartar" });
        if (ok) { D = juntar(r.dados); sujo = true; } else localStorage.removeItem(RASCUNHO_LOCAL);
      }
    } catch { /* ignora */ }
    carregado = true;
  }

  function desenharTela(pag) {
    pag.innerHTML = `
      ${A().MODO_LOCAL ? `<div class="faixa-local">Modo de teste local: o portfólio fica salvo só neste navegador. Fotos funcionam; vídeos precisam do Supabase (ou use links do Reels/TikTok).</div>` : ""}
      ${!tabelaOk ? `<div class="aviso amarelo"><span class="ico">!</span><div>A tabela do portfólio ainda não existe no Supabase. Abra o <b>SQL Editor</b> e rode o arquivo <b>sql/05_portfolio.sql</b> (uma vez só). Até lá dá pra editar, mas não dá pra salvar.</div></div>` : ""}
      <div class="cabecalho pf-cabecalho">
        <div><span class="sobre">Marca</span><h1>Seu <em>portfólio</em></h1><p class="sub">Edite aqui e mande o link pras marcas.</p></div>
        <div class="pf-topo-acoes">
          <label class="interruptor pf-publicar" title="Quando ligado, qualquer pessoa com o link vê o portfólio">
            <input type="checkbox" id="pf-publicado" ${publicado ? "checked" : ""}><span class="trilho"></span>
            <span class="txt"><b id="pf-pub-txt">${publicado ? "Publicado" : "Não publicado"}</b><span>${publicado ? "as marcas conseguem abrir" : "só você vê"}</span></span>
          </label>
          <button class="btn" id="pf-copiar" type="button">Copiar link</button>
          <a class="btn" id="pf-abrir" href="${esc(linkPublico())}" target="_blank" rel="noopener">Abrir</a>
          <button class="btn" id="pf-pdf" type="button" title="Abre a página e a janela de Salvar como PDF">PDF</button>
          <button class="btn primario" id="pf-salvar" type="button">Salvar</button>
        </div>
      </div>
      <div class="pf-layout">
        <div class="pf-form" id="pf-form">${htmlIdiomaEd()}${datalists()}${SECOES.map(htmlSecao).join("")}</div>
        <div class="pf-previa">
          <div class="pf-previa-topo">
            <div class="segmentos" id="pf-modo">
              <button type="button" data-modo="computador" class="${modo === "computador" ? "ativo" : ""}">Computador</button>
              <button type="button" data-modo="celular" class="${modo === "celular" ? "ativo" : ""}">Celular</button>
            </div>
            <span class="pequeno">Prévia ao vivo${idiomaEd === "en" ? " · em inglês" : ""}</span>
          </div>
          <div class="pf-moldura ${modo}" id="pf-moldura"><iframe id="pf-iframe" title="Prévia do portfólio" src="portfolio/?previa=1&v=8"></iframe></div>
        </div>
      </div>`;
    raiz = pag;
    iframe = A().$("#pf-iframe", pag);
    atualizarBotaoSalvar();
    ligarEventos();
    ajustarEscala();
  }

  /** Redesenha só o formulário (ao trocar o idioma de edição). */
  function redesenharForm() {
    const form = A().$("#pf-form", raiz);
    const rolagem = form.scrollTop;
    form.innerHTML = `${htmlIdiomaEd()}${datalists()}${SECOES.map(htmlSecao).join("")}`;
    form.scrollTop = rolagem;
    const rot = raiz.querySelector(".pf-previa-topo .pequeno");
    if (rot) rot.textContent = "Prévia ao vivo" + (idiomaEd === "en" ? " · em inglês" : "");
  }

  // ------------------------------------------------------------------
  // PRÉVIA
  // ------------------------------------------------------------------
  function enviarPrevia(irPara) {
    if (!iframe || !iframe.contentWindow) return;
    iframe.contentWindow.postMessage({ tipo: "portfolio-dados", dados: D, irPara, lang: idiomaEd }, location.origin);
  }
  function agendarPrevia() { clearTimeout(timerPrevia); timerPrevia = setTimeout(() => enviarPrevia(), 120); }

  function ajustarEscala() {
    const m = raiz && A().$("#pf-moldura", raiz);
    if (!m || !iframe) return;
    if (modo === "celular") { iframe.style.cssText = ""; return; }
    const larg = 1280, esc2 = m.clientWidth / larg;
    iframe.style.width = larg + "px";
    iframe.style.height = m.clientHeight / esc2 + "px";
    iframe.style.transform = `scale(${esc2})`;
    iframe.style.transformOrigin = "0 0";
  }

  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.tipo !== "portfolio-pronto") return;
    if (iframe && e.source === iframe.contentWindow) enviarPrevia();
  });
  window.addEventListener("resize", () => ajustarEscala());
  window.addEventListener("beforeunload", (e) => { if (sujo) { e.preventDefault(); e.returnValue = ""; } });

  // ------------------------------------------------------------------
  // MUDANÇAS
  // ------------------------------------------------------------------
  function mudou() {
    sujo = true;
    atualizarBotaoSalvar();
    agendarPrevia();
    try { localStorage.setItem(RASCUNHO_LOCAL, JSON.stringify({ em: Date.now(), dados: D })); } catch { /* cheio: tudo bem */ }
  }
  function atualizarBotaoSalvar() {
    const b = raiz && A().$("#pf-salvar", raiz);
    if (b) { b.textContent = sujo ? "Salvar alterações" : "Salvo ✓"; b.disabled = !sujo; }
  }
  function redesenharSecao(id, abrirIndice, listaK) {
    const S = SECOES.find((s) => s.id === id);
    const el = raiz.querySelector(`[data-sec="${id}"]`);
    if (!S || !el) return;
    const rolagem = raiz.querySelector("#pf-form").scrollTop;
    const abertos = new Set([...el.querySelectorAll(".pf-item[open]")].map((x) => x.dataset.item));
    secAberta = id;
    const novo = document.createElement("div");
    novo.innerHTML = htmlSecao(S);
    const sec = novo.firstElementChild;
    const L = listaK ? [S.lista, S.lista2].find((l) => l && l.k === listaK) : S.lista;
    if (L && abrirIndice !== undefined) {
      sec.querySelector(`[data-lista="${L.k}"]`).innerHTML = htmlLista(L, abrirIndice);
    }
    sec.querySelectorAll(".pf-item").forEach((x) => { if (abertos.has(x.dataset.item)) x.open = true; });
    el.replaceWith(sec);
    raiz.querySelector("#pf-form").scrollTop = rolagem;
    // datalists acompanham categorias/tipos novos
    raiz.querySelectorAll("#pf-form datalist").forEach((d) => d.remove());
    raiz.querySelector("#pf-idioma").closest(".pf-idioma").insertAdjacentHTML("afterend", datalists());
  }
  const secaoDe = (el) => el.closest("[data-sec]")?.dataset.sec;
  const listaDe = (caminho) => { const p = caminho.split("."); const i = Number(p.pop()); return { k: p.join("."), i }; };
  const schemaLista = (k) => todasListas().find((l) => l.k === k);
  const secaoDaLista = (k) => SECOES.find((s) => (s.lista && s.lista.k === k) || (s.lista2 && s.lista2.k === k))?.id;

  function ligarEventos() {
    const form = A().$("#pf-form", raiz);

    form.addEventListener("input", (e) => {
      const el = e.target;
      if (el.dataset.termo !== undefined) {
        D.termosEn = D.termosEn || {};
        D.termosEn[el.dataset.termo] = el.value;
        return mudou();
      }
      if (!el.dataset.k) return;
      let v = el.type === "checkbox" ? el.checked : el.value;
      if (el.dataset.hex) { if (!/^#[0-9a-f]{6}$/i.test(v) && v !== "") return; }
      por(el.dataset.k, v);
      if (el.type === "color") { const h = el.parentElement.querySelector(`[data-hex][data-k="${el.dataset.k}"]`); if (h) h.value = v; }
      if (el.dataset.hex && v) { const c = el.parentElement.querySelector(`input[type=color][data-k="${el.dataset.k}"]`); if (c) c.value = v; }
      // atualiza o nome do item na lista sem redesenhar tudo
      const item = el.closest(".pf-item");
      if (item) {
        const { k, i } = listaDe(item.dataset.item);
        const L = schemaLista(k);
        if (L) item.querySelector(".pf-item-nome").textContent = L.rotulo(pegar(k)[i]);
      }
      mudou();
    });
    form.addEventListener("change", async (e) => {
      const el = e.target;
      if (el.dataset.ocultar) {
        D.ocultar = D.ocultar || {};
        if (el.checked) delete D.ocultar[el.dataset.ocultar]; else D.ocultar[el.dataset.ocultar] = true;
        el.closest(".pf-sec").classList.toggle("oculta", !el.checked);
        mudou();
        return;
      }
      if (el.dataset.ocultarItem) {
        por(el.dataset.ocultarItem + ".oculto", !el.checked);
        el.closest(".pf-item").classList.toggle("oculta", !el.checked);
        return mudou();
      }
      if (el.dataset.redeOn !== undefined) {
        D.redesOcultas = D.redesOcultas || {};
        if (el.checked) delete D.redesOcultas[el.dataset.redeOn]; else D.redesOcultas[el.dataset.redeOn] = true;
        return mudou();
      }
      if (el.dataset.up) return enviarCampo(el);
      if (el.id === "pf-lote-arq") return enviarLote(el);
      if (el.id === "pf-logos-arq") return enviarLogos(el);
      // campos que mudam o agrupamento/miniatura: redesenha a seção
      if (el.dataset.k && (el.dataset.redesenhar !== undefined || /\.(categoria|grupo|rede)$/.test(el.dataset.k) || el.dataset.k.startsWith("pacotes."))) {
        const id = secaoDe(el);
        if (id) redesenharSecao(id);
        if (/^pacotes\.\d+\.grupo$/.test(el.dataset.k)) redesenharSecao("investimento");
      }
    });
    form.addEventListener("click", async (e) => {
      const mostrar = e.target.closest(".pf-mostrar");
      if (mostrar) {
        // o interruptor mora no título da seção: liga/desliga sem abrir/fechar a seção
        e.preventDefault();
        const cb = mostrar.querySelector("input");
        cb.checked = !cb.checked;
        cb.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
      const b = e.target.closest("button");
      if (!b) return;
      if (b.closest("summary")) e.preventDefault();
      if (b.dataset.idioma) {
        if (b.dataset.idioma === idiomaEd) return;
        idiomaEd = b.dataset.idioma;
        redesenharForm();
        return enviarPrevia();
      }
      if (b.dataset.tema) {
        D.tema = b.dataset.tema;
        D.cor = b.dataset.cor;
        if (b.dataset.tema === "feh" && D.fonte !== "feh") D.fonte = "feh";
        if (b.dataset.tema !== "feh" && D.fonte === "feh") D.fonte = "serifa";
        D.corFundo = "";
        redesenharSecao("aparencia"); return mudou();
      }
      if (b.dataset.fonte) { D.fonte = b.dataset.fonte; redesenharSecao("aparencia"); return mudou(); }
      if (b.dataset.corPronta) { D.cor = b.dataset.corPronta; redesenharSecao("aparencia"); return mudou(); }
      if (b.dataset.limpar) {
        por(b.dataset.limpar, "");
        redesenharSecao(secaoDe(b)); return mudou();
      }
      if (b.dataset.novo) {
        const L = schemaLista(b.dataset.novo);
        const arr = pegar(L.k) || [];
        arr.push(L.novo());
        por(L.k, arr);
        redesenharSecao(secaoDe(b), arr.length - 1, L.k);
        return mudou();
      }
      if (b.dataset.apagarItem) {
        const { k, i } = listaDe(b.dataset.apagarItem);
        const arr = pegar(k);
        const L = schemaLista(k);
        if (!(await A().confirmar("Apagar?", `"${L.rotulo(arr[i])}" sai do portfólio.${arr[i] && arr[i].driveId ? " Na Vitrine ele fica marcado com 👎." : ""}`, { sim: "Apagar", perigo: true }))) return;
        if (arr[i] && arr[i].driveId && window.Vitrine) await window.Vitrine.definirVoto(arr[i].driveId, "nao");
        arr.splice(i, 1);
        redesenharSecao(secaoDe(b) || secaoDaLista(k));
        return mudou();
      }
      if (b.dataset.mover) {
        const { k, i } = listaDe(b.dataset.mover);
        const arr = pegar(k), j = i + Number(b.dataset.dir);
        if (j < 0 || j >= arr.length) return;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        redesenharSecao(secaoDe(b));
        return mudou();
      }
      if (b.hasAttribute("data-puxar-ig")) return puxarInstagram(b);
      if (b.dataset.ordemCat !== undefined) {
        const cats = categoriasOrdenadas(), i = Number(b.dataset.ordemCat), j = i + Number(b.dataset.dir);
        if (j < 0 || j >= cats.length) return;
        [cats[i], cats[j]] = [cats[j], cats[i]];
        D.ordemCategorias = cats;
        redesenharSecao("trabalhos");
        return mudou();
      }
      if (b.dataset.cortar) return cortarExistente(b.dataset.cortar);
      if (b.hasAttribute("data-ajustar-logos")) return ajustarTodasLogos();
    });
    // abrir uma seção rola a prévia até ela
    form.addEventListener("toggle", (e) => {
      const d = e.target;
      if (!d.classList || !d.classList.contains("pf-sec") || !d.open) return;
      secAberta = d.dataset.sec;
      const S = SECOES.find((s) => s.id === d.dataset.sec);
      if (S && S.ir) enviarPrevia(S.ir);
    }, true);

    A().$("#pf-salvar", raiz).addEventListener("click", () => salvar());
    A().$("#pf-publicado", raiz).addEventListener("change", async (e) => {
      const quer = e.target.checked;
      if (quer && !(await A().confirmar("Publicar o portfólio?", "Qualquer pessoa com o link vai conseguir ver. As alterações também serão salvas.", { sim: "Publicar" }))) { e.target.checked = false; return; }
      const antes = publicado;
      publicado = quer;
      if (!(await salvar({ forcar: true }))) { publicado = antes; e.target.checked = antes; }
      A().$("#pf-pub-txt", raiz).textContent = publicado ? "Publicado" : "Não publicado";
      A().$("#pf-pub-txt", raiz).nextElementSibling.textContent = publicado ? "as marcas conseguem abrir" : "só você vê";
    });
    A().$("#pf-copiar", raiz).addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(linkPublico()); A().toast(publicado ? "Link copiado ✓ (em inglês: o mesmo link com ?lang=en)" : "Link copiado ✓ (publique pra as marcas conseguirem abrir)"); }
      catch { A().alerta("Seu link", `<code>${esc(linkPublico())}</code>`); }
    });
    A().$("#pf-abrir", raiz).addEventListener("click", (e) => { if (sujo) { e.preventDefault(); avisarNaoSalvo(linkPublico()); } });
    A().$("#pf-pdf", raiz).addEventListener("click", () => { const u = linkPublico() + "?imprimir=1" + (idiomaEd === "en" ? "&lang=en" : ""); if (sujo) avisarNaoSalvo(u); else window.open(u, "_blank", "noopener"); });
    A().$("#pf-modo", raiz).addEventListener("click", (e) => {
      const b = e.target.closest("[data-modo]");
      if (!b) return;
      modo = b.dataset.modo;
      A().$$("#pf-modo button", raiz).forEach((x) => x.classList.toggle("ativo", x === b));
      A().$("#pf-moldura", raiz).className = "pf-moldura " + modo;
      ajustarEscala();
    });
  }

  async function avisarNaoSalvo(u) {
    const r = await A().modal(`<h2>Salvar antes?</h2><p class="sub" style="margin-top:8px">A página aberta mostra só o que já foi salvo.</p>
      <div class="acoes"><button class="btn" data-acao="fim:abrir">Abrir assim mesmo</button><button class="btn primario" data-acao="fim:salvar">Salvar e abrir</button></div>`);
    if (r === "salvar" && !(await salvar())) return;
    if (r) window.open(u, "_blank", "noopener");
  }

  // ------------------------------------------------------------------
  // SALVAR
  // ------------------------------------------------------------------
  /**
   * Os vídeos aprovados na Vitrine são colocados no portfólio pelo robô (GitHub Actions).
   * Antes de salvar, junta o que ele colocou e tira o que você desmarcou, pra um não apagar o outro.
   * Quem manda é o voto: 👍 fica, sem 👍 sai.
   */
  async function juntarVitrine() {
    const sb = A().sb;
    if (!sb) return;
    try {
      const [srv, cur] = await Promise.all([
        sb.from("portfolio").select("dados").eq("id", "principal").maybeSingle(),
        sb.from("portfolio").select("dados").eq("id", "curadoria").maybeSingle(),
      ]);
      if (srv.error || cur.error || !cur.data) return;
      const votos = (cur.data.dados && cur.data.dados.votos) || {};
      const aprovado = (id) => votos[id] && votos[id].voto === "sim";
      const antes = (D.trabalhos || []).length;
      D.trabalhos = (D.trabalhos || []).filter((x) => !x.driveId || aprovado(x.driveId));
      const ja = new Set(D.trabalhos.map((x) => x.driveId).filter(Boolean));
      let novos = 0;
      for (const x of ((srv.data && srv.data.dados && srv.data.dados.trabalhos) || [])) {
        if (x.driveId && aprovado(x.driveId) && !ja.has(x.driveId)) { D.trabalhos.push(x); ja.add(x.driveId); novos++; }
      }
      if (novos || D.trabalhos.length !== antes) { if (raiz) redesenharSecao("trabalhos"); }
    } catch (e) { console.error(e); }
  }

  async function salvar({ forcar = false } = {}) {
    if (!sujo && !forcar) return true;
    const b = raiz && A().$("#pf-salvar", raiz);
    if (b) { b.disabled = true; b.textContent = "Salvando..."; }
    await juntarVitrine();
    const agora = Date.now();
    let ok = false;
    if (A().sb) {
      const { error } = await A().sb.from("portfolio").upsert({ id: "principal", dados: { ...D, _salvoEm: agora }, publicado, updated_at: new Date().toISOString() });
      if (error) {
        A().toast(/relation|does not exist|schema cache/i.test(error.message) ? "Rode o sql/05_portfolio.sql no Supabase antes de salvar." : "Não deu pra salvar: " + error.message, 5000);
      } else ok = true;
    } else if (A().MODO_LOCAL) {
      try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ ...D, _salvoEm: agora, _publicado: publicado })); ok = true; }
      catch { A().toast("O navegador não tem espaço pra guardar tantas fotos no modo local. Use links ou ligue o Supabase.", 5000); }
    } else A().toast("O Supabase não está configurado.");
    if (ok) {
      sujo = false;
      localStorage.removeItem(RASCUNHO_LOCAL);
      A().toast("Portfólio salvo ✓");
    }
    atualizarBotaoSalvar();
    return ok;
  }

  // ------------------------------------------------------------------
  // ARQUIVOS
  // ------------------------------------------------------------------
  /** Reduz a foto (lado maior = max) e devolve um Blob webp (mantém transparência). GIF e SVG passam direto. */
  async function reduzir(file, max) {
    if (!/^image\/(jpe?g|png|webp|heic|heif|avif)$/i.test(file.type)) return file;
    try {
      const bmp = await createImageBitmap(file);
      const f = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * f); c.height = Math.round(bmp.height * f);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      return await new Promise((r) => c.toBlob((b) => r(b || file), "image/webp", 0.86));
    } catch { return file; }
  }
  const paraDataUrl = (blob) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });

  /** Envia um arquivo e devolve { url, tipo } (ou null). */
  async function enviarArquivo(file, max = 1800) {
    const ehImg = file.type.startsWith("image/");
    const ehVideo = file.type.startsWith("video/");
    if (!ehImg && !ehVideo) { A().toast("Esse arquivo não é foto nem vídeo."); return null; }
    const sb = A().sb;
    if (!sb) {
      if (ehVideo) { A().toast("No modo local, vídeos não ficam salvos. Cole o link do Reels/TikTok ou ligue o Supabase.", 5000); return null; }
      return { url: await paraDataUrl(await reduzir(file, Math.min(max, 900))), tipo: "imagem" };
    }
    if (ehVideo && file.size > 50 * 1024 * 1024) { A().toast("Esse vídeo passa de 50 MB. Exporte em 1080p (ou menor) e tente de novo.", 5000); return null; }
    const corpo = ehImg ? await reduzir(file, max) : file;
    const ext = ehImg ? (corpo.type === "image/webp" ? "webp" : (file.name.split(".").pop() || "jpg")) : (file.name.split(".").pop() || "mp4").toLowerCase();
    const caminho = `${ehVideo ? "videos" : "fotos"}/${crypto.randomUUID()}.${ext.replace(/[^\w]/g, "")}`;
    const up = await sb.storage.from("portfolio").upload(caminho, corpo, { contentType: corpo.type || file.type, cacheControl: "31536000" });
    if (up.error) {
      A().toast(/bucket/i.test(up.error.message) ? "Rode o sql/05_portfolio.sql no Supabase (falta o espaço de arquivos)." : "Não deu pra enviar: " + up.error.message, 5000);
      return null;
    }
    return { url: sb.storage.from("portfolio").getPublicUrl(caminho).data.publicUrl, tipo: ehVideo ? "video" : "imagem" };
  }

  async function enviarCampo(input) {
    const file = input.files[0];
    if (!file) return;
    const k = input.dataset.up;
    let arquivo = file;
    if (/\.logo$/.test(k)) {
      arquivo = await recortarRedondo(file, "Cortar a logo");
      input.value = "";
      if (!arquivo) return;
    }
    const btn = input.closest(".btn");
    btn.classList.add("enviando");
    A().toast(file.type.startsWith("video/") ? "Enviando vídeo... pode levar um minutinho" : "Enviando foto...");
    const r = await enviarArquivo(arquivo, /\.logo$/.test(k) ? LADO_LOGO : 1800);
    btn.classList.remove("enviando");
    if (!r) return;
    por(k, r.url);
    if (input.dataset.tipo === "midia") por(k.replace(/\.url$/, ".tipo"), r.tipo);
    redesenharSecao(secaoDe(input));
    mudou();
    A().toast("Enviado ✓");
  }

  async function enviarLote(input) {
    const arquivos = [...input.files];
    if (!arquivos.length) return;
    const cat = (A().$("#pf-lote-cat", raiz).value || "").trim();
    let feitos = 0;
    for (const f of arquivos) {
      A().toast(`Enviando ${++feitos} de ${arquivos.length}...`, 60000);
      const r = await enviarArquivo(f);
      if (!r) continue;
      D.trabalhos.push(Object.assign(T(cat, f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")), { url: r.url, tipo: r.tipo }));
      mudou();
    }
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    redesenharSecao("trabalhos");
    A().toast("Pronto ✓ Agora preencha a marca de cada um e salve.");
  }

  /** Várias logos: o nome do arquivo diz de qual marca é. */
  async function enviarLogos(input) {
    const arquivos = [...input.files];
    if (!arquivos.length) return;
    const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    let feitos = 0, novas = 0;
    input.value = "";
    for (const [n, f] of arquivos.entries()) {
      const cortada = await recortarRedondo(f, `Logo ${n + 1} de ${arquivos.length}: ${f.name.replace(/\.[^.]+$/, "")}`, { lote: arquivos.length > 1 });
      if (cortada === "parar") break;
      if (!cortada) continue;
      A().toast(`Enviando logo ${++feitos} de ${arquivos.length}...`, 60000);
      const r = await enviarArquivo(cortada, LADO_LOGO);
      if (!r) { feitos--; continue; }
      const nome = f.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s*[-(]?\s*logo\s*\)?\s*/i, " ").trim();
      const existente = (D.marcas || []).find((m) => norm(m.nome) && norm(m.nome) === norm(nome));
      if (existente) existente.logo = r.url;
      else { (D.marcas = D.marcas || []).push({ nome, logo: r.url }); novas++; }
      mudou();
    }
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    redesenharSecao("marcas");
    A().toast(`Pronto ✓ ${feitos - novas} logo(s) em marcas que já estavam na lista${novas ? `, ${novas} marca(s) nova(s)` : ""}.`, 5000);
  }

  // ------------------------------------------------------------------
  // LOGOS REDONDAS (corte 1080×1080)
  // ------------------------------------------------------------------
  const LADO_LOGO = 1080;

  function carregarImagem(fonte) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      if (fonte instanceof Blob) img.src = URL.createObjectURL(fonte);
      else if (/^data:/.test(fonte)) img.src = fonte;
      else { img.crossOrigin = "anonymous"; img.src = fonte + (fonte.includes("?") ? "&" : "?") + "corte=" + Date.now(); }
    });
  }

  /** Cor do cantinho da imagem (pra prints com fundo colorido); transparente vira branco. */
  function corDoCanto(img) {
    try {
      const c = document.createElement("canvas"); c.width = c.height = 1;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 4, 4, 0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return a < 250 ? "#ffffff" : "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
    } catch { return "#ffffff"; }
  }

  /**
   * Abre o corte redondo. Devolve um File jpeg 1080×1080, null (cancelou/pulou)
   * ou "parar" (no lote, quando ela quer parar tudo).
   */
  async function recortarRedondo(fonte, titulo, { lote = false } = {}) {
    let img;
    try { img = await carregarImagem(fonte); }
    catch { A().toast("Não deu pra abrir essa imagem pra cortar. Envie o arquivo de novo.", 4500); return null; }
    const S = LADO_LOGO, W = img.naturalWidth, H = img.naturalHeight;
    const caber = S / Math.hypot(W, H);        // logo inteira dentro do círculo
    const cobrir = Math.max(S / W, S / H);     // preenche o círculo todo
    const zoomMax = Math.max(6, (cobrir / caber) * 2);
    let zoom = 1, dx = 0, dy = 0, fundo = corDoCanto(img);
    const pintar = (ctx, guia) => {
      ctx.fillStyle = fundo; ctx.fillRect(0, 0, S, S);
      const k = caber * zoom, w = W * k, h = H * k;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, S / 2 - w / 2 + dx, S / 2 - h / 2 + dy, w, h);
      if (!guia) return;
      ctx.save();
      ctx.fillStyle = "rgba(25, 20, 21, .6)";
      ctx.beginPath(); ctx.rect(0, 0, S, S); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.fill("evenodd");
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    };
    const r = await A().modal(`<h2>${esc(titulo)}</h2>
      <p class="sub" style="margin-top:6px">Arraste a imagem pra posicionar e use o zoom. O que fica dentro do círculo é o que aparece no site.</p>
      <div class="pf-corte"><canvas width="${S}" height="${S}"></canvas></div>
      <div class="pf-corte-ctrl">
        <label class="pf-corte-zoom"><span>Zoom</span><input type="range" min="0.3" max="${zoomMax.toFixed(2)}" step="0.01" value="1"></label>
        <div class="linha">
          <button class="btn pequeno" type="button" data-encaixe="caber">Logo inteira</button>
          <button class="btn pequeno" type="button" data-encaixe="cobrir">Preencher o círculo</button>
          <label class="pf-corte-fundo">Fundo <input type="color" value="${fundo}"></label>
        </div>
      </div>
      <div class="acoes">
        ${lote ? `<button class="btn fantasma" data-acao="fim:parar">Parar</button><button class="btn" data-acao="fim:pular">Pular esta</button>` : `<button class="btn" data-acao="fim:nao">Cancelar</button>`}
        <button class="btn primario" data-acao="fim:ok">Usar assim</button>
      </div>`, {
      aoAbrir: (el) => {
        const cv = el.querySelector("canvas"), ctx = cv.getContext("2d");
        const faixa = el.querySelector("input[type=range]");
        const redesenhar = () => pintar(ctx, true);
        const porZoom = (z) => { zoom = Math.min(zoomMax, Math.max(0.3, z)); faixa.value = zoom; redesenhar(); };
        faixa.addEventListener("input", () => porZoom(Number(faixa.value)));
        el.querySelector("input[type=color]").addEventListener("input", (e) => { fundo = e.target.value; redesenhar(); });
        el.querySelectorAll("[data-encaixe]").forEach((b) => b.addEventListener("click", () => {
          dx = dy = 0; porZoom(b.dataset.encaixe === "cobrir" ? cobrir / caber : 1);
        }));
        let arrasto = null;
        cv.addEventListener("pointerdown", (e) => { arrasto = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
        cv.addEventListener("pointermove", (e) => {
          if (!arrasto) return;
          const f = S / cv.getBoundingClientRect().width;
          dx += (e.clientX - arrasto.x) * f; dy += (e.clientY - arrasto.y) * f;
          arrasto = { x: e.clientX, y: e.clientY };
          redesenhar();
        });
        const soltar = (e) => { arrasto = null; e.stopPropagation(); };
        cv.addEventListener("pointerup", soltar);
        cv.addEventListener("pointercancel", soltar);
        cv.addEventListener("click", (e) => e.stopPropagation());
        cv.addEventListener("wheel", (e) => { e.preventDefault(); porZoom(zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06)); }, { passive: false });
        redesenhar();
      },
    });
    if (r === "parar") return "parar";
    if (r !== "ok") return null;
    const out = document.createElement("canvas");
    out.width = out.height = S;
    pintar(out.getContext("2d"), false);
    const blob = await new Promise((res) => out.toBlob(res, "image/jpeg", 0.92));
    return blob ? new File([blob], "logo.jpg", { type: "image/jpeg" }) : null;
  }

  /** "Cortar" numa logo que já está no portfólio. */
  async function cortarExistente(k) {
    const u = pegar(k);
    if (!u) return;
    const f = await recortarRedondo(u, "Cortar a logo");
    if (!f || f === "parar") return;
    A().toast("Enviando logo...", 60000);
    const r = await enviarArquivo(f, LADO_LOGO);
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    if (!r) return;
    por(k, r.url);
    redesenharSecao(secaoDaLista(k.split(".")[0]));
    mudou();
    A().toast("Logo ajustada ✓ (salve pra valer na página)");
  }

  /** Passa por todas as logos das marcas, uma por uma, pra deixar todas no mesmo padrão. */
  async function ajustarTodasLogos() {
    const lista = (D.marcas || []).filter((m) => m.logo);
    let feitas = 0;
    for (const [n, m] of lista.entries()) {
      const f = await recortarRedondo(m.logo, `Logo ${n + 1} de ${lista.length}: ${m.nome || "sem nome"}`, { lote: true });
      if (f === "parar") break;
      if (!f) continue;
      A().toast("Enviando logo...", 60000);
      const r = await enviarArquivo(f, LADO_LOGO);
      document.querySelectorAll(".toast").forEach((t) => t.remove());
      if (!r) continue;
      m.logo = r.url;
      feitas++;
      mudou();
    }
    redesenharSecao("marcas");
    if (feitas) A().toast(`${feitas} logo(s) ajustada(s) ✓ Salve pra valer na página.`, 5000);
  }

  // ------------------------------------------------------------------
  // INSTAGRAM
  // ------------------------------------------------------------------
  const compacto = (n) => new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(Number(n) || 0).replace(/\s?mil/, " mil").replace(/\s?mi\b/, "M");

  /** Acha (ou cria) a linha da métrica do Instagram cujo rótulo bate com o padrão. */
  function metrica(padraoRegex, rotulo, rotulo_en) {
    D.metricas = D.metricas || [];
    let m = D.metricas.find((x) => /insta/i.test(x.rede || "") && padraoRegex.test(x.rotulo || ""));
    if (!m) {
      m = M("Instagram", rotulo, rotulo_en);
      const ultimoIg = D.metricas.map((x) => /insta/i.test(x.rede || "")).lastIndexOf(true);
      D.metricas.splice(ultimoIg + 1, 0, m);
    }
    return m;
  }

  async function puxarInstagram(b) {
    if (!A().sb) return A().toast("Precisa do Supabase e do Instagram ligados.");
    b.disabled = true; b.textContent = "Buscando...";
    const r = await A().chamarFuncao("ig-insights", { modo: "portfolio" });
    b.disabled = false; b.textContent = "Puxar do Instagram";
    if (!r || r.erro || !r.conta) return A().toast("Não deu pra ler o Instagram agora." + (r && r.erro ? " (" + r.erro + ")" : ""), 5000);

    metrica(/seguidor/i, "seguidores", "followers").valor = compacto(r.conta.seguidores);
    if (r.conta.username) {
      if (!D.capa.arroba) D.capa.arroba = "@" + r.conta.username;
      if (!D.contato.instagram) D.contato.instagram = "@" + r.conta.username;
    }
    const pf = r.portfolio;
    const mes = new Date().toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "").replace(" de ", "/");
    const mesEn = new Date().toLocaleDateString("en-US", { month: "short", year: "numeric" });
    let extras = 0;
    if (pf && pf.totais) {
      const tot = pf.totais;
      if (tot.reach != null) { metrica(/alcance/i, "alcance (30 dias)", "reach (30 days)").valor = compacto(tot.reach); extras++; }
      if (tot.views != null) { metrica(/visualiza/i, "visualizações (30 dias)", "views (30 days)").valor = compacto(tot.views); extras++; }
      if (tot.total_interactions != null) { metrica(/intera/i, "interações (30 dias)", "interactions (30 days)").valor = compacto(tot.total_interactions); extras++; }
      // público
      const soma = (l) => l.reduce((s, x) => s + x.valor, 0);
      if (pf.genero && pf.genero.length) {
        const tot2 = soma(pf.genero) || 1;
        const v = (k) => Math.round((pf.genero.filter((x) => x.chave === k).reduce((s, x) => s + x.valor, 0) / tot2) * 100);
        D.publico.mulheres = String(v("F")); D.publico.homens = String(v("M")); extras++;
      }
      if (pf.idade && pf.idade.length) {
        const tot3 = soma(pf.idade) || 1;
        D.publico.idades = pf.idade.slice().sort((a, b2) => a.chave.localeCompare(b2.chave))
          .map((x) => ({ faixa: x.chave, pct: String(Math.round((x.valor / tot3) * 100)) })).filter((x) => Number(x.pct) > 0);
        extras++;
      }
      if (pf.cidade && pf.cidade.length) {
        D.publico.cidades = pf.cidade.slice().sort((a, b2) => b2.valor - a.valor).slice(0, 5).map((x) => x.chave.split(",")[0].trim()).join(", ");
        extras++;
      }
      D.metricasFonte = `Instagram Insights, ${mes}`;
      D.metricasFonte_en = `Instagram Insights, ${mesEn}`;
    }
    redesenharSecao("metricas");
    mudou();
    if (!pf) A().toast(`Seguidores: ${compacto(r.conta.seguidores)} ✓ (alcance e público aparecem depois que a função nova do Instagram for publicada)`, 7000);
    else A().toast(`Instagram atualizado ✓ ${extras ? "" : "(o Instagram não liberou alcance/público pra essa conta)"}`, 5000);
  }

  // ------------------------------------------------------------------
  window.PortfolioAdmin = {
    abrir,
    // usado pelas abas "Enviar vídeo" e "Meus vídeos" (js/portfolio-videos.js)
    api: {
      dados: () => D,
      publicado: () => publicado,
      mudou,
      salvar,
      enviarArquivo,
      categorias: () => categoriasOrdenadas(),
      novoTrabalho: (categoria, marca, titulo) => T(categoria, titulo, marca),
    },
    sujo: () => sujo,
    descartar: () => { sujo = false; carregado = false; localStorage.removeItem(RASCUNHO_LOCAL); },
  };
})();
