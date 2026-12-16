// =====================================================================
// portfolio-admin.js: a aba PORTFÓLIO do painel.
//  - Esquerda: o formulário (seções que abrem e fecham).
//  - Direita: a prévia ao vivo (a própria página pública dentro de um iframe).
//  - Salvar grava na tabela "portfolio" (linha "principal") do Supabase.
//  - "Publicado" liga/desliga o link público pras marcas.
// Fotos e vídeos vão pro bucket "portfolio" do Supabase Storage.
// Precisa do sql/05_portfolio.sql rodado no Supabase.
// =====================================================================
(function () {
  "use strict";
  const A = () => window.App;
  const esc = (s) => A().esc(s);
  const CHAVE_LOCAL = "portfolio_local";
  const RASCUNHO_LOCAL = "portfolio_rascunho"; // cópia de segurança do que ainda não foi salvo

  let D = null;            // os dados em edição
  let publicado = false;
  let sujo = false;
  let carregado = false;
  let tabelaOk = true;
  let raiz = null;
  let iframe = null;
  let modo = "computador";
  let timerPrevia = null;
  let secAberta = "capa";

  // ------------------------------------------------------------------
  // Conteúdo inicial (vindo do portfólio do Canva). Tudo editável.
  // ------------------------------------------------------------------
  const T = (categoria, titulo, marca = "") => ({ url: "", capa: "", tipo: "", categoria, marca, titulo, resultado: "", resultadoRotulo: "", destaque: false });
  function padrao() {
    return {
      tema: "feh", fonte: "feh", cor: "#F2A0A6", corFundo: "",
      capa: {
        foto: "", nome: "Feh Sette", arroba: "", titulo: "UGC e Influenciadora", cidade: "",
        disponibilidade: "Agenda aberta para 2027",
        chamada: "Conteúdos que *conectam de verdade*",
        frase: "Vídeos estratégicos que fazem as pessoas se identificarem, despertam desejo e mostram, de forma natural, como a sua marca faz parte do dia a dia.",
        nichos: "Beleza & Moda, Rotina & Saúde, Casa & Decoração, Hospedagens & Experiências",
        botao: "Quero criar com você", botaoTopo: "Trabalhe comigo",
      },
      palavras: "UGC, Review, Unboxing, Problema x Solução, GRWM, Lifestyle, Vlog, Trends, TikTok Shop, Depoimento",
      numeros: [
        { valor: "70+", rotulo: "marcas trabalhadas" },
        { valor: "1,3M", rotulo: "views em um único vídeo" },
        { valor: "550+", rotulo: "vendas geradas por um vídeo" },
        { valor: "", rotulo: "seguidores no Instagram" },
      ],
      destaquesTitulo: "", destaquesTexto: "",
      sobreTitulo: "Prazer, eu sou a *Feh*",
      sobre: "Tenho 21 anos, sou cristã, recém-casada e mãe de pet (2 gatinhas). Trabalho como influenciadora e criadora de conteúdo UGC, com foco em vídeos estratégicos que conectam de verdade com o público.\n\nAcredito que os melhores conteúdos são aqueles que fazem as pessoas se identificarem, despertam desejos e mostram de forma natural como uma marca pode fazer parte do dia a dia delas.\n\nSe a sua marca busca conteúdos que vão além da divulgação e que conquistam a atenção do público de forma leve e verdadeira, vai ser um prazer construirmos essa conexão juntos!",
      sobreResultados: "Case TikTok Shop: um vídeo simples e espontâneo testando um mini mixer portátil passou de 1,3 milhão de visualizações orgânicas, vendeu mais de 550 unidades e gerou mais de R$ 17 mil em vendas para a loja.",
      sobreFoto: "",
      publico: {
        texto: "Meu público no Instagram e no TikTok é formado principalmente por mulheres entre 18 e 34 anos, interessadas em beleza, autocuidado, moda e estilo de vida.",
        mulheres: "", homens: "", idades: [{ faixa: "18-24", pct: "" }, { faixa: "25-34", pct: "" }, { faixa: "35-44", pct: "" }], cidades: "", fonte: "",
      },
      marcasTitulo: "",
      marcas: ["Magazine Luiza", "Mercado Livre", "Samsung", "99Food", "99Pay", "Americanas", "Ruby Rose", "Seda", "Dove", "Prohall", "Rituária", "Principia", "Creamy", "Hada Labo", "Melu", "Shein", "Lay's", "Eskimó", "Color Wow", "Gillette Venus", "Secret", "Webmotors"].map((nome) => ({ nome, logo: "" })),
      trabalhosTitulo: "", trabalhosTexto: "Clique na categoria pra ver os conteúdos.",
      trabalhos: [
        Object.assign(T("TikTok Shop", "Mini mixer portátil", "TikTok Shop"), { resultado: "+1,3M views", resultadoRotulo: "550+ vendas e R$ 17 mil gerados", destaque: true }),
        T("TikTok Shop", "Gel de limpeza GL-01", "Principia"), T("TikTok Shop", "Ventilador portátil", "Bettdow"),
        T("Casa", "Review · Colchão com vibromassagem"), T("Casa", "Problema x Solução · Robô limpa-vidros"), T("Casa", "Review · Robô aspirador"), T("Casa", "Depoimento · Vistoria de apê"),
        T("Gastronomia", "Depoimento + Review · Hamburgueria"), T("Gastronomia", "Promoção", "99Food"), T("Gastronomia", "Novos sabores", "Lay's"), T("Gastronomia", "Relançamento", "Eskimó"),
        T("Cabelo", "Educativo · Spray anti-frizz", "Color Wow"), T("Cabelo", "Perfume capilar", "Prohall"), T("Cabelo", "Óleo + sérum", "Seda"), T("Cabelo", "Problema x Solução · Lançamento óleo"),
        T("Maquiagem", "Review · Blush cremoso", "Ruby Rose"), T("Maquiagem", "Review · Lip oil", "Ruby Rose"), T("Maquiagem", "Máscara de cílios", "Melu"), T("Maquiagem", "Problema x Solução · Batom que dura o dia todo"),
        T("Skincare", "Problema x Solução · Sérum para manchas"), T("Skincare", "Review", "Creamy"), T("Skincare", "Cleansing oil", "Hada Labo"),
        T("Bodycare", "Review · Desodorante", "Secret"), T("Bodycare", "Óleo de banho", "Dove"), T("Bodycare", "Dicas de Carnaval · Lançamento", "Gillette Venus"),
        T("Moda", "Provador", "Shein"), T("Moda", "Review · Sandália anatômica"), T("Moda", "GRWM · Look perfumado"),
        T("Acessórios", "Unboxing · Óticas Prevent"), T("Acessórios", "Depoimento · Óculos clip-on"), T("Acessórios", "Unboxing · Relógio minimalista"),
        T("Fitness", "Inauguração · Pilates Pratique"), T("Fitness", "Problema x Solução · Lançamento WheyDrink"), T("Fitness", "Problema x Solução · Marmitas práticas"),
        T("Saúde", "4 MAG", "Rituária"), T("Saúde", "Gummy própolis", "Rituária"), T("Saúde", "Storytelling · App para manipulados"),
        T("Serviços e Experiências", "Lifestyle / Vlog · Alongamento de unha"), T("Serviços e Experiências", "Trend do narrador · Alongamento de unha"), T("Serviços e Experiências", "Review · Day use"),
        T("Tech e Apps", "Gemini", "Samsung"), T("Tech e Apps", "Gastar ganhando cashback", "99Pay"), T("Tech e Apps", "React · Moda BBB", "Mercado Livre"),
        T("E-commerce e Marketplace", "Achadinhos", "Magazine Luiza"), T("E-commerce e Marketplace", "Achadinhos Mondelez", "Americanas"), T("E-commerce e Marketplace", "Odorizante pra carro", "Coala x Webmotors"),
      ],
      servicosTitulo: "O que faz *sentido pra você?*",
      servicos: [
        { titulo: "Conteúdo UGC", descricao: "Conteúdo pra marca usar nas próprias redes, anúncios, site e e-commerce. Não tem postagem no meu perfil.", itens: "Orgânico, ADS, Site e e-commerce", selo: "Mais pedido", preco: "" },
        { titulo: "TikTok Shop", descricao: "Vídeos rápidos e diretos, feitos pra mostrar o produto, explicar os benefícios e estimular a compra na plataforma.", itens: "Gancho + CTA, Demonstração, Foco em conversão", selo: "", preco: "" },
        { titulo: "Publicidade", descricao: "O seu produto ou serviço divulgado nas minhas redes, pra minha audiência, em stories, feed ou reels.", itens: "Reels, Stories, Feed, Carrossel", selo: "", preco: "" },
      ],
      mostrarPrecos: false, servicosNota: "",
      investimentoTitulo: "",
      investimentoGrupos: {
        "UGC": "Vídeos de 30 seg a 1:30 min. Avulso: 1 vídeo R$ 350 · 1 foto R$ 39 (orgânico + ADS).",
        "Publicidade": "Avulso: Reels R$ 579 · Foto no feed R$ 97 · Carrossel R$ 279.",
        "TikTok Shop": "Pra TikTok Shop eu trabalho com pacotes mais acessíveis: são vídeos simples, rápidos de gravar e focados na demonstração e na fala direta sobre o produto.",
      },
      pacotes: [
        { grupo: "UGC", nome: "Pacote 1", preco: "349", tipo: "Orgânico", itens: "1 vídeo, 1 foto", economia: "Você economiza R$ 40", selo: "" },
        { grupo: "UGC", nome: "Pacote 2", preco: "597", tipo: "Orgânico + ADS", itens: "2 vídeos, 2 fotos", economia: "Você economiza R$ 181", selo: "Mais popular" },
        { grupo: "UGC", nome: "Pacote 3", preco: "897", tipo: "Orgânico + ADS", itens: "3 vídeos, 3 fotos", economia: "Você economiza R$ 270", selo: "" },
        { grupo: "Publicidade", nome: "Pacote 1", preco: "697", tipo: "Orgânico", itens: "1 vídeo Insta (repost TikTok), 1 foto (de capa), Stories (3 telas)", economia: "Você economiza R$ 157", selo: "" },
        { grupo: "Publicidade", nome: "Pacote 2", preco: "1.259", tipo: "Orgânico + ADS", itens: "2 vídeos Insta (repost TikTok), 1 foto no feed, Stories (3 telas)", economia: "Você economiza R$ 176", selo: "Mais popular" },
        { grupo: "Publicidade", nome: "Pacote 3", preco: "1.797", tipo: "Orgânico + ADS", itens: "3 vídeos Insta (repost TikTok), 2 fotos no feed, 2 combos de stories (3 telas cada)", economia: "Você economiza R$ 492", selo: "" },
        { grupo: "TikTok Shop", nome: "Pacote 1", preco: "397", tipo: "Gancho + CTA", itens: "3 vídeos simples", economia: "", selo: "" },
        { grupo: "TikTok Shop", nome: "Pacote 2", preco: "547", tipo: "Gancho + CTA", itens: "5 vídeos simples", economia: "", selo: "Mais popular" },
        { grupo: "TikTok Shop", nome: "Pacote 3", preco: "890", tipo: "Gancho + CTA", itens: "10 vídeos simples", economia: "", selo: "" },
        { grupo: "TikTok Shop", nome: "Pacote 4", preco: "1.250", tipo: "Gancho + CTA", itens: "15 vídeos simples", economia: "", selo: "" },
        { grupo: "TikTok Shop", nome: "Pacote 5", preco: "1.590", tipo: "Gancho + CTA", itens: "20 vídeos simples", economia: "", selo: "" },
      ],
      investimentoNota: "",
      etapasTitulo: "",
      etapas: [
        { titulo: "Alinhamento", descricao: "Faço um estudo da marca e alinhamos todos os detalhes. Recebo o briefing e o(s) produto(s)." },
        { titulo: "Roteiro", descricao: "Crio e envio o projeto com o roteiro pra sua aprovação." },
        { titulo: "Gravação + edição", descricao: "Gravo e edito o conteúdo com a cara da sua marca." },
        { titulo: "Entrega", descricao: "Envio pra aprovação e faço ajustes se precisar. Depois da aprovação final, entrego em alta qualidade." },
      ],
      depoimentosTitulo: "",
      depoimentos: [],
      faqTitulo: "",
      faq: [
        { pergunta: "Como usar o conteúdo UGC?", resposta: "Os conteúdos podem ser usados de forma orgânica nas redes sociais, no site e em catálogos, e também como criativo nos seus anúncios (ADS)." },
        { pergunta: "Por quanto tempo posso usar?", resposta: "Uso vitalício pra redes sociais, site, catálogos e similares. Direito de uso de imagem em anúncios de tráfego pago por 4 meses." },
        { pergunta: "Tem exclusividade?", resposta: "Pra garantir exclusividade no seu nicho, a gente conversa sobre um investimento extra." },
        { pergunta: "Qual o prazo de entrega?", resposta: "Os conteúdos são entregues em até 10 dias depois que eu recebo o(s) produto(s). Em caso de urgência, tem uma taxa de 30% sobre o valor do conteúdo." },
      ],
      contato: {
        disponibilidade: "Respondo em até 24h", chamada: "Vamos trabalhar *juntos?*",
        texto: "Me conta sobre a sua marca e o objetivo da campanha que eu te mando uma proposta.",
        whatsapp: "", email: "", instagram: "", tiktok: "", site: "", formulario: true,
      },
      ocultar: {},
    };
  }

  /** Junta o que veio do banco com o padrão (campo novo que não existia ganha o valor padrão). */
  function juntar(salvo) {
    const p = padrao();
    if (!salvo || typeof salvo !== "object") return p;
    const out = { ...p, ...salvo };
    for (const k of ["capa", "publico", "contato", "ocultar", "investimentoGrupos"]) out[k] = { ...p[k], ...(salvo[k] || {}) };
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
  // ------------------------------------------------------------------
  const DICA_DESTAQUE = "Escreva *palavra* entre asteriscos pra ela sair na cor de destaque (e em letra cursiva no tema Feh).";
  const SECOES = [
    { id: "aparencia", titulo: "Aparência", ir: "inicio", desc: "Cores, fundo e letras.", custom: () => htmlAparencia() },
    { id: "capa", titulo: "Capa", ir: "inicio", desc: "A primeira coisa que a marca vê.", campos: [
      { k: "capa.foto", r: "Sua foto", t: "img", a: "De preferência vertical, bem iluminada." },
      { k: "capa.nome", r: "Nome", t: "txt", ph: "Feh Sette" },
      { k: "capa.titulo", r: "O que você é", t: "txt", ph: "UGC e Influenciadora" },
      { k: "capa.arroba", r: "@ do Instagram", t: "txt", ph: "@seuarroba" },
      { k: "capa.cidade", r: "Cidade", t: "txt", ph: "São Paulo, SP" },
      { k: "capa.disponibilidade", r: "Selo de disponibilidade", t: "txt", ph: "Agenda aberta para 2027", a: "Aparece com uma bolinha verde piscando. Deixe vazio pra esconder." },
      { k: "capa.chamada", r: "Frase grande (título)", t: "txt", ph: "Conteúdos que *conectam de verdade*", a: DICA_DESTAQUE },
      { k: "capa.frase", r: "Frase de apoio", t: "area" },
      { k: "capa.nichos", r: "Nichos", t: "txt", a: "Separe por vírgula." },
      { k: "capa.botao", r: "Texto do botão principal", t: "txt", ph: "Quero criar com você" },
      { k: "capa.botaoTopo", r: "Texto do botão do menu", t: "txt", ph: "Trabalhe comigo" },
    ] },
    { id: "palavras", titulo: "Faixa de palavras", ir: "inicio", ocultavel: true, desc: "A faixa colorida que corre embaixo da capa.", campos: [
      { k: "palavras", r: "Palavras", t: "area", a: "Separe por vírgula. Ex: UGC, Review, Unboxing..." },
    ] },
    { id: "numeros", titulo: "Números", ir: "inicio", ocultavel: true, desc: "Os números contam do zero quando a marca rola a página.", extra: () => `<button class="btn pequeno" type="button" data-puxar-ig>Puxar seguidores do Instagram</button>`,
      lista: { k: "numeros", item: "número", rotulo: (x) => [x.valor, x.rotulo].filter(Boolean).join(" ") || "Novo número", novo: () => ({ valor: "", rotulo: "" }), campos: [
        { k: "valor", r: "Número", t: "txt", ph: "70+, 1,3M, 48 mil..." }, { k: "rotulo", r: "O que é", t: "txt", ph: "marcas trabalhadas" },
      ] } },
    { id: "destaques", titulo: "Destaques", ir: "destaques", ocultavel: true, desc: "Mostra os trabalhos marcados com “Mostrar nos destaques”, com o resultado em letra grande.", campos: [
      { k: "destaquesTitulo", r: "Título", t: "txt", ph: "Conteúdos que *performaram*", a: DICA_DESTAQUE },
      { k: "destaquesTexto", r: "Texto de apoio", t: "txt" },
    ] },
    { id: "sobre", titulo: "Sobre mim", ir: "sobre", ocultavel: true, campos: [
      { k: "sobreFoto", r: "Foto da seção (opcional)", t: "img", a: "Se ficar vazio, usa a foto da capa." },
      { k: "sobreTitulo", r: "Título", t: "txt", ph: "Prazer, eu sou a *Feh*", a: DICA_DESTAQUE },
      { k: "sobre", r: "Texto", t: "area", alto: true, a: "Deixe uma linha em branco pra separar parágrafos." },
      { k: "sobreResultados", r: "Caixa de resultados", t: "area", a: "Um resultado forte em destaque (case, números de venda...)." },
    ] },
    { id: "publico", titulo: "Meu público", ir: "sobre", ocultavel: true, desc: "Instagram > Painel profissional > Público.", campos: [
      { k: "publico.texto", r: "Resumo do público", t: "area" },
      { k: "publico.mulheres", r: "% mulheres", t: "num", meia: true }, { k: "publico.homens", r: "% homens", t: "num", meia: true },
      { k: "publico.cidades", r: "Principais cidades", t: "txt", a: "Separe por vírgula, da maior pra menor." },
      { k: "publico.fonte", r: "Fonte dos dados", t: "txt", ph: "Instagram, dez/2026" },
    ], lista: { k: "publico.idades", item: "faixa de idade", rotulo: (x) => x.faixa ? `${x.faixa}${x.pct ? ": " + x.pct + "%" : ""}` : "Nova faixa", novo: () => ({ faixa: "", pct: "" }), campos: [
      { k: "faixa", r: "Faixa", t: "txt", ph: "18-24", meia: true }, { k: "pct", r: "%", t: "num", meia: true },
    ] } },
    { id: "marcas", titulo: "Marcas", ir: "marcas", ocultavel: true, desc: "A faixa de logos que corre. Sem logo, aparece o nome.", campos: [
      { k: "marcasTitulo", r: "Título", t: "txt", ph: "Marcas que já confiaram no meu trabalho" },
    ], lista: { k: "marcas", item: "marca", rotulo: (x) => x.nome || "Nova marca", novo: () => ({ nome: "", logo: "" }), campos: [
      { k: "nome", r: "Nome", t: "txt" }, { k: "logo", r: "Logo (PNG sem fundo fica melhor)", t: "img" },
    ] } },
    { id: "trabalhos", titulo: "Conteúdos (portfólio)", ir: "trabalhos", ocultavel: true, desc: "Seus vídeos e fotos, separados por categoria. Só aparecem na página os que têm vídeo, foto ou link.", custom: () => htmlEnvioEmLote(), campos: [
      { k: "trabalhosTitulo", r: "Título", t: "txt", ph: "Que tipo de conteúdo *você precisa?*", a: DICA_DESTAQUE },
      { k: "trabalhosTexto", r: "Texto de apoio", t: "txt" },
    ], lista: { k: "trabalhos", item: "conteúdo", agrupar: "categoria", rotulo: (x) => [x.marca, x.titulo].filter(Boolean).join(" · ") || "Novo conteúdo", status: (x) => (x.url || x.capa ? "" : "sem vídeo"), novo: () => T(ultimaCategoria(), ""), campos: [
      { k: "url", r: "Vídeo ou foto", t: "midia", a: "Envie o arquivo ou cole o link de um Reels, TikTok ou YouTube." },
      { k: "capa", r: "Capa (opcional)", t: "img", a: "Com capa, os links de Instagram/TikTok viram um cartão com a imagem." },
      { k: "categoria", r: "Categoria", t: "txt", meia: true, lista: "categorias" }, { k: "marca", r: "Marca", t: "txt", meia: true },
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
    { id: "investimento", titulo: "Investimento (pacotes)", ir: "investimento", ocultavel: true, desc: "Os pacotes aparecem em abas pelo campo “Tipo”. Pra não mostrar preços, desligue a seção.", custom: () => htmlGruposPacotes(), campos: [
      { k: "investimentoTitulo", r: "Título", t: "txt", ph: "Pacotes pensados *pra sua marca*", a: DICA_DESTAQUE },
      { k: "investimentoNota", r: "Observação geral (embaixo)", t: "area" },
    ], lista: { k: "pacotes", item: "pacote", agrupar: "grupo", rotulo: (x) => [x.nome, x.preco && "R$ " + x.preco].filter(Boolean).join(" · ") || "Novo pacote", novo: () => ({ grupo: ultimoGrupo(), nome: "", preco: "", tipo: "", itens: "", economia: "", selo: "" }), campos: [
      { k: "grupo", r: "Tipo (aba)", t: "txt", meia: true, ph: "UGC", lista: "grupos" }, { k: "nome", r: "Nome", t: "txt", meia: true, ph: "Pacote 1" },
      { k: "preco", r: "Preço (R$)", t: "txt", meia: true, ph: "597" }, { k: "tipo", r: "Uso", t: "txt", meia: true, ph: "Orgânico + ADS" },
      { k: "itens", r: "O que inclui", t: "txt", a: "Separe por vírgula." },
      { k: "economia", r: "Economia", t: "txt", meia: true, ph: "Você economiza R$ 181" }, { k: "selo", r: "Selo", t: "txt", meia: true, ph: "Mais popular" },
    ] } },
    { id: "etapas", titulo: "Como funciona", ir: "etapas", ocultavel: true, campos: [
      { k: "etapasTitulo", r: "Título", t: "txt", ph: "Do briefing à entrega, *sem dor de cabeça*", a: DICA_DESTAQUE },
    ], lista: { k: "etapas", item: "etapa", rotulo: (x) => x.titulo || "Nova etapa", novo: () => ({ titulo: "", descricao: "" }), campos: [
      { k: "titulo", r: "Etapa", t: "txt" }, { k: "descricao", r: "Descrição", t: "area" },
    ] } },
    { id: "depoimentos", titulo: "Depoimentos", ir: "depoimentos", ocultavel: true, desc: "Os 2 primeiros também aparecem flutuando na foto da capa.", campos: [
      { k: "depoimentosTitulo", r: "Título", t: "txt", ph: "O que as marcas *dizem*", a: DICA_DESTAQUE },
    ], lista: { k: "depoimentos", item: "depoimento", rotulo: (x) => x.autor || (x.texto || "").slice(0, 40) || "Novo depoimento", novo: () => ({ texto: "", autor: "", cargo: "", resultado: "", logo: "" }), campos: [
      { k: "texto", r: "O que disseram", t: "area" }, { k: "autor", r: "Quem / marca", t: "txt", meia: true }, { k: "cargo", r: "Cargo", t: "txt", meia: true },
      { k: "resultado", r: "Resultado (opcional)", t: "txt", ph: "ROAS 2,4x" }, { k: "logo", r: "Logo da marca (opcional)", t: "img" },
    ] } },
    { id: "faq", titulo: "Perguntas frequentes", ir: "faq", ocultavel: true, campos: [
      { k: "faqTitulo", r: "Título", t: "txt", ph: "Perguntas que *eu sempre recebo*", a: DICA_DESTAQUE },
    ], lista: { k: "faq", item: "pergunta", rotulo: (x) => x.pergunta || "Nova pergunta", novo: () => ({ pergunta: "", resposta: "" }), campos: [
      { k: "pergunta", r: "Pergunta", t: "txt" }, { k: "resposta", r: "Resposta", t: "area" },
    ] } },
    { id: "contato", titulo: "Contato", ir: "contato", desc: "Os botões só aparecem pro que estiver preenchido.", campos: [
      { k: "contato.disponibilidade", r: "Selo", t: "txt", ph: "Respondo em até 24h" },
      { k: "contato.chamada", r: "Chamada final", t: "txt", ph: "Vamos trabalhar *juntos?*", a: DICA_DESTAQUE },
      { k: "contato.texto", r: "Texto", t: "area" },
      { k: "contato.whatsapp", r: "WhatsApp (com DDD)", t: "txt", ph: "(11) 99999-9999", meia: true },
      { k: "contato.email", r: "E-mail", t: "txt", ph: "contato@...", meia: true },
      { k: "contato.instagram", r: "Instagram", t: "txt", ph: "@seuarroba", meia: true },
      { k: "contato.tiktok", r: "TikTok", t: "txt", ph: "@seuarroba", meia: true },
      { k: "contato.site", r: "Site / outro link", t: "txt" },
      { k: "contato.formulario", r: "Mostrar formulário que manda a mensagem pronta no WhatsApp", t: "check" },
    ] },
  ];

  const ultimaCategoria = () => { const l = D.trabalhos || []; return l.length ? l[l.length - 1].categoria || "" : ""; };
  const ultimoGrupo = () => { const l = D.pacotes || []; return l.length ? l[l.length - 1].grupo || "" : ""; };
  const distintos = (lista, k) => [...new Set((lista || []).map((x) => (x[k] || "").trim()).filter(Boolean))];

  // ------------------------------------------------------------------
  // HTML dos campos
  // ------------------------------------------------------------------
  function htmlCampo(c, base) {
    const k = base ? `${base}.${c.k}` : c.k;
    const v = pegar(k);
    const id = "pf-" + k.replace(/\./g, "-");
    const ajuda = c.a ? `<div class="ajuda">${esc(c.a)}</div>` : "";
    const classe = `grupo ${c.meia ? "meia" : ""}`;
    if (c.t === "check") {
      return `<div class="grupo"><label class="interruptor"><input type="checkbox" data-k="${k}" ${v !== false && v ? "checked" : ""}><span class="trilho"></span><span class="txt"><b>${esc(c.r)}</b></span></label></div>`;
    }
    if (c.t === "img" || c.t === "midia") {
      const u = String(v || "");
      const ehVideo = c.t === "midia" && (pegar(base + ".tipo") === "video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u));
      const ehImg = u && !ehVideo && (/^data:image/.test(u) || /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(u) || c.t === "img");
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
            ${u ? `<button class="btn pequeno fantasma perigo" type="button" data-limpar="${k}">Remover</button>` : ""}
            <input class="campo" id="${id}" data-k="${k}" data-redesenhar value="${/^data:/.test(u) ? "" : esc(u)}" placeholder="${c.t === "img" ? "ou cole o link da imagem" : "ou cole o link (Reels, TikTok, YouTube)"}">
          </div>
        </div>${ajuda}</div>`;
    }
    const ph = c.ph ? ` placeholder="${esc(c.ph)}"` : "";
    const lista = c.lista ? ` list="pf-dl-${c.lista}"` : "";
    if (c.t === "area") return `<div class="${classe}"><label for="${id}">${esc(c.r)}</label><textarea class="campo ${c.alto ? "alto" : ""}" id="${id}" data-k="${k}"${ph}>${esc(v || "")}</textarea>${ajuda}</div>`;
    if (c.t === "num") return `<div class="${classe}"><label for="${id}">${esc(c.r)}</label><input class="campo" type="number" min="0" max="100" id="${id}" data-k="${k}" value="${esc(v ?? "")}"${ph}>${ajuda}</div>`;
    return `<div class="${classe}"><label for="${id}">${esc(c.r)}</label><input class="campo" id="${id}" data-k="${k}" value="${esc(v ?? "")}"${ph}${lista}>${ajuda}</div>`;
  }

  function htmlItem(L, x, i, aberto) {
    const base = `${L.k}.${i}`;
    const st = L.status ? L.status(x) : "";
    return `<details class="pf-item" data-item="${base}" ${aberto ? "open" : ""}>
      <summary><span class="pf-item-nome">${esc(L.rotulo(x))}</span>${st ? `<span class="chip">${esc(st)}</span>` : ""}
        <span class="pf-item-acoes">
          <button type="button" class="btn pequeno fantasma" data-mover="${base}" data-dir="-1" title="Subir">↑</button>
          <button type="button" class="btn pequeno fantasma" data-mover="${base}" data-dir="1" title="Descer">↓</button>
          <button type="button" class="btn pequeno fantasma perigo" data-apagar-item="${base}" title="Apagar">✕</button>
        </span>
      </summary>
      <div class="pf-item-corpo">${L.campos.map((c) => htmlCampo(c, base)).join("")}</div>
    </details>`;
  }

  function htmlLista(L, abrirIndice = -1) {
    const itens = pegar(L.k) || [];
    let corpo;
    if (L.agrupar) {
      const grupos = {};
      itens.forEach((x, i) => { const g = (x[L.agrupar] || "").trim() || "Sem categoria"; (grupos[g] = grupos[g] || []).push([x, i]); });
      corpo = Object.entries(grupos).map(([g, xs]) => `
        <div class="pf-grupo-lista"><div class="pf-grupo-nome">${esc(g)} <span>${xs.length}</span></div>
        ${xs.map(([x, i]) => htmlItem(L, x, i, i === abrirIndice)).join("")}</div>`).join("");
    } else corpo = itens.map((x, i) => htmlItem(L, x, i, i === abrirIndice)).join("");
    return `${corpo || `<p class="pequeno">Nenhum ${esc(L.item)} ainda.</p>`}
      <button class="btn pequeno" type="button" data-novo="${L.k}">+ Adicionar ${esc(L.item)}</button>`;
  }

  function htmlSecao(S) {
    const oculta = !!(D.ocultar || {})[S.id];
    return `<details class="pf-sec ${oculta ? "oculta" : ""}" data-sec="${S.id}" ${secAberta === S.id ? "open" : ""}>
      <summary>
        <span class="pf-sec-tit"><b>${esc(S.titulo)}</b>${S.desc ? `<span>${esc(S.desc)}</span>` : ""}</span>
        ${S.ocultavel ? `<label class="interruptor pf-mostrar" title="Mostrar esta seção na página"><input type="checkbox" data-ocultar="${S.id}" ${oculta ? "" : "checked"}><span class="trilho"></span></label>` : ""}
      </summary>
      <div class="pf-sec-corpo">
        ${S.extra ? `<div style="margin-bottom:14px">${S.extra()}</div>` : ""}
        ${S.custom ? S.custom() : ""}
        <div class="pf-campos">${(S.campos || []).map((c) => htmlCampo(c)).join("")}</div>
        ${S.lista ? `<div class="pf-lista" data-lista="${S.lista.k}">${htmlLista(S.lista)}</div>` : ""}
      </div>
    </details>`;
  }

  function htmlAparencia() {
    const temas = [["feh", "Feh", "#FFF3E6", "#F2A0A6"], ["rosa", "Rosé", "#FBEFEE", "#D9707A"], ["areia", "Areia", "#F4EEE6", "#B4532A"], ["branco", "Branco", "#FFFFFF", "#111111"], ["noite", "Noite", "#13110F", "#E8B4A0"]];
    const fontes = [["feh", "Poppins + cursiva"], ["serifa", "Editorial"], ["classica", "Clássica"], ["moderna", "Moderna"]];
    const cores = ["#F2A0A6", "#E87F8B", "#D9707A", "#C2577A", "#B4532A", "#8B5CF6", "#2F6F5E", "#111111"];
    return `
      <div class="grupo"><label>Tema</label><div class="pf-temas">${temas.map(([id, nome, bg, ac]) =>
        `<button type="button" class="pf-tema ${D.tema === id ? "ativo" : ""}" data-tema="${id}" data-cor="${ac}"><span style="background:${bg}"><i style="background:${ac}"></i></span>${nome}</button>`).join("")}</div></div>
      <div class="grupo"><label>Letras dos títulos</label><div class="segmentos">${fontes.map(([id, nome]) => `<button type="button" class="${D.fonte === id ? "ativo" : ""}" data-fonte="${id}">${nome}</button>`).join("")}</div></div>
      <div class="grupo"><label>Cor de destaque</label><div class="pf-cores">
        ${cores.map((c) => `<button type="button" class="pf-cor ${D.cor === c ? "ativo" : ""}" data-cor-pronta="${c}" style="background:${c}" title="${c}"></button>`).join("")}
        <input type="color" data-k="cor" value="${esc(D.cor || "#F2A0A6")}" title="Escolher outra cor">
        <input class="campo pf-hex" data-k="cor" data-hex value="${esc(D.cor || "")}" maxlength="7" placeholder="#F2A0A6">
      </div><div class="ajuda">Botões, selos e palavras destacadas usam essa cor.</div></div>
      <div class="grupo"><label>Fundo personalizado (opcional)</label><div class="pf-cores">
        <input type="color" data-k="corFundo" value="${esc(D.corFundo || "#FFF3E6")}">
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

  function htmlGruposPacotes() {
    const grupos = distintos(D.pacotes, "grupo");
    if (!grupos.length) return "";
    return `<div class="grupo"><label>Texto de cada aba</label>${grupos.map((g) => `
      <div class="grupo" style="margin-bottom:10px"><div class="pequeno" style="margin-bottom:4px"><b>${esc(g)}</b></div>
      <textarea class="campo" data-k="investimentoGrupos.${esc(g)}" placeholder="Ex: valores avulsos, duração dos vídeos...">${esc((D.investimentoGrupos || {})[g] || "")}</textarea></div>`).join("")}</div>`;
  }

  function datalists() {
    return `<datalist id="pf-dl-categorias">${distintos(D.trabalhos, "categoria").map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
      <datalist id="pf-dl-grupos">${distintos(D.pacotes, "grupo").map((c) => `<option value="${esc(c)}">`).join("")}</datalist>`;
  }

  // ------------------------------------------------------------------
  // TELA
  // ------------------------------------------------------------------
  // No ar, o link bonito é fernandasette.github.io/portfolio/ (repo "portfolio", que só carrega esta página)
  const linkPublico = () => location.hostname === "fernandasette.github.io"
    ? "https://fernandasette.github.io/portfolio/"
    : new URL("portfolio/", location.href.split("#")[0]).href;

  async function abrir(pag) {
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
        <div><h1>Portfólio</h1><p class="sub">Edite aqui e mande o link pras marcas.</p></div>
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
        <div class="pf-form" id="pf-form">${datalists()}${SECOES.map(htmlSecao).join("")}</div>
        <div class="pf-previa">
          <div class="pf-previa-topo">
            <div class="segmentos" id="pf-modo">
              <button type="button" data-modo="computador" class="${modo === "computador" ? "ativo" : ""}">Computador</button>
              <button type="button" data-modo="celular" class="${modo === "celular" ? "ativo" : ""}">Celular</button>
            </div>
            <span class="pequeno">Prévia ao vivo</span>
          </div>
          <div class="pf-moldura ${modo}" id="pf-moldura"><iframe id="pf-iframe" title="Prévia do portfólio" src="portfolio/?previa=1&v=1"></iframe></div>
        </div>
      </div>`;
    raiz = pag;
    iframe = A().$("#pf-iframe", pag);
    atualizarBotaoSalvar();
    ligarEventos();
    ajustarEscala();
  }

  // ------------------------------------------------------------------
  // PRÉVIA
  // ------------------------------------------------------------------
  function enviarPrevia(irPara) {
    if (!iframe || !iframe.contentWindow) return;
    iframe.contentWindow.postMessage({ tipo: "portfolio-dados", dados: D, irPara }, location.origin);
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
  function redesenharSecao(id, abrirIndice) {
    const S = SECOES.find((s) => s.id === id);
    const el = raiz.querySelector(`[data-sec="${id}"]`);
    if (!S || !el) return;
    const rolagem = raiz.querySelector("#pf-form").scrollTop;
    const abertos = new Set([...el.querySelectorAll(".pf-item[open]")].map((x) => x.dataset.item));
    secAberta = id;
    const novo = document.createElement("div");
    novo.innerHTML = htmlSecao(S);
    const sec = novo.firstElementChild;
    if (S.lista && abrirIndice !== undefined) {
      sec.querySelector(`[data-lista]`).innerHTML = htmlLista(S.lista, abrirIndice);
    }
    sec.querySelectorAll(".pf-item").forEach((x) => { if (abertos.has(x.dataset.item)) x.open = true; });
    el.replaceWith(sec);
    raiz.querySelector("#pf-form").scrollTop = rolagem;
    // datalists acompanham categorias/tipos novos
    const dl = raiz.querySelector("#pf-dl-categorias");
    if (dl) { dl.outerHTML = ""; raiz.querySelector("#pf-dl-grupos").outerHTML = ""; raiz.querySelector("#pf-form").insertAdjacentHTML("afterbegin", datalists()); }
  }
  const secaoDe = (el) => el.closest("[data-sec]")?.dataset.sec;
  const listaDe = (caminho) => { const p = caminho.split("."); const i = Number(p.pop()); return { k: p.join("."), i }; };
  const schemaLista = (k) => SECOES.find((s) => s.lista && s.lista.k === k)?.lista;

  function ligarEventos() {
    const form = A().$("#pf-form", raiz);

    form.addEventListener("input", (e) => {
      const el = e.target;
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
      if (el.dataset.up) return enviarCampo(el);
      if (el.id === "pf-lote-arq") return enviarLote(el);
      // campos que mudam o agrupamento/miniatura: redesenha a seção
      if (el.dataset.k && (el.dataset.redesenhar !== undefined || /\.(categoria|grupo)$/.test(el.dataset.k) || el.dataset.k.startsWith("pacotes."))) {
        const id = secaoDe(el);
        if (id) redesenharSecao(id);
        if (/^pacotes\.\d+\.grupo$/.test(el.dataset.k)) redesenharSecao("investimento");
      }
    });
    // impede que o clique no interruptor do título abra/feche a seção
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
        redesenharSecao(secaoDe(b), arr.length - 1);
        return mudou();
      }
      if (b.dataset.apagarItem) {
        const { k, i } = listaDe(b.dataset.apagarItem);
        const arr = pegar(k);
        const L = schemaLista(k);
        if (!(await A().confirmar("Apagar?", `"${L.rotulo(arr[i])}" sai do portfólio.`, { sim: "Apagar", perigo: true }))) return;
        arr.splice(i, 1);
        redesenharSecao(secaoDe(b) || SECOES.find((s) => s.lista && s.lista.k === k).id);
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
      try { await navigator.clipboard.writeText(linkPublico()); A().toast(publicado ? "Link copiado ✓" : "Link copiado ✓ (publique pra as marcas conseguirem abrir)"); }
      catch { A().alerta("Seu link", `<code>${esc(linkPublico())}</code>`); }
    });
    A().$("#pf-abrir", raiz).addEventListener("click", (e) => { if (sujo) { e.preventDefault(); avisarNaoSalvo(linkPublico()); } });
    A().$("#pf-pdf", raiz).addEventListener("click", () => { const u = linkPublico() + "?imprimir=1"; if (sujo) avisarNaoSalvo(u); else window.open(u, "_blank", "noopener"); });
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
  async function salvar({ forcar = false } = {}) {
    if (!sujo && !forcar) return true;
    const b = A().$("#pf-salvar", raiz);
    if (b) { b.disabled = true; b.textContent = "Salvando..."; }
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
  /** Reduz a foto (lado maior = max) e devolve um Blob webp. GIF e SVG passam direto. */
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
  async function enviarArquivo(file) {
    const ehImg = file.type.startsWith("image/");
    const ehVideo = file.type.startsWith("video/");
    if (!ehImg && !ehVideo) { A().toast("Esse arquivo não é foto nem vídeo."); return null; }
    const sb = A().sb;
    if (!sb) {
      if (ehVideo) { A().toast("No modo local, vídeos não ficam salvos. Cole o link do Reels/TikTok ou ligue o Supabase.", 5000); return null; }
      return { url: await paraDataUrl(await reduzir(file, 900)), tipo: "imagem" };
    }
    if (ehVideo && file.size > 50 * 1024 * 1024) { A().toast("Esse vídeo passa de 50 MB. Exporte em 1080p (ou menor) e tente de novo.", 5000); return null; }
    const corpo = ehImg ? await reduzir(file, 1800) : file;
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
    const btn = input.closest(".btn");
    btn.classList.add("enviando");
    A().toast(file.type.startsWith("video/") ? "Enviando vídeo... pode levar um minutinho" : "Enviando foto...");
    const r = await enviarArquivo(file);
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

  async function puxarInstagram(b) {
    if (!A().sb) return A().toast("Precisa do Supabase e do Instagram ligados.");
    b.disabled = true; b.textContent = "Buscando...";
    const r = await A().chamarFuncao("ig-insights");
    b.disabled = false; b.textContent = "Puxar seguidores do Instagram";
    if (!r || r.erro || !r.conta) return A().toast("Não deu pra ler o Instagram agora.");
    const valor = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(r.conta.seguidores || 0).replace(/\s?mil/, " mil");
    const item = D.numeros.find((x) => /seguidor/i.test(x.rotulo || ""));
    if (item) item.valor = valor; else D.numeros.unshift({ valor, rotulo: "seguidores no Instagram" });
    if (!D.capa.arroba && r.conta.username) D.capa.arroba = "@" + r.conta.username;
    if (!D.contato.instagram && r.conta.username) D.contato.instagram = "@" + r.conta.username;
    redesenharSecao("numeros");
    mudou();
    A().toast(`Seguidores: ${valor} ✓`);
  }

  // ------------------------------------------------------------------
  window.PortfolioAdmin = {
    abrir,
    sujo: () => sujo,
    descartar: () => { sujo = false; carregado = false; localStorage.removeItem(RASCUNHO_LOCAL); },
  };
})();
