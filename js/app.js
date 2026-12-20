// =====================================================================
// app.js: login, menu, Início, Instagram (Métricas + lista
// de automações + histórico). O editor de automação está em editor.js.
//
// DOIS MODOS, escolhidos sozinhos pelo endereço:
//  - MODO TESTE LOCAL (localhost, 127.0.0.1, file://): não usa Supabase.
//    Qualquer e-mail + senha de 5 dígitos entra. Nada é gravado.
//  - MODO PRODUÇÃO (qualquer outro endereço): login pelo Supabase Auth.
// Dica: em localhost, abra com ?supabase=1 pra testar o modo produção.
// =====================================================================
(function () {
  "use strict";

  // ------------------------------------------------------------------
  // Configuração e modo
  // ------------------------------------------------------------------
  const CFG = window.APP_CONFIG || {};
  const HOSTS_LOCAIS = ["localhost", "127.0.0.1", "::1", "[::1]", ""];
  const MODO_LOCAL =
    (location.protocol === "file:" || HOSTS_LOCAIS.includes(location.hostname)) &&
    !new URLSearchParams(location.search).has("supabase");
  const SUPA_CONFIGURADO =
    /^https:\/\//.test(CFG.SUPABASE_URL || "") && !!CFG.SUPABASE_ANON_KEY && !/SUA_/.test(CFG.SUPABASE_ANON_KEY);

  let sb = null; // cliente do Supabase (só no modo produção)
  if (!MODO_LOCAL && SUPA_CONFIGURADO && window.supabase) {
    try { sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY); } catch (e) { console.error(e); }
  }

  const raiz = document.getElementById("raiz");
  let usuarioEmail = "";

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
  const dataHora = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
  const seteDiasAtras = () => new Date(Date.now() - 7 * 864e5).toISOString();

  const ICONES = {
    inicio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    calendario: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>',
    sair: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
    grafico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    lista: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h.01M6 12h.01M6 18h.01"/><path d="M10 6h10M10 12h10M10 18h10"/></svg>',
    portfolio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    automacao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    planner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7z"/><path d="M4 7h3M4 12h3M4 17h3M11 8h5M11 12h5"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/></svg>',
  };

  function toast(msg, ms = 2800) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  /** Abre um modal. conteudoHtml pode ter botões com data-acao="..." */
  function modal(conteudoHtml, { largo = false, aoAbrir } = {}) {
    return new Promise((resolve) => {
      const s = document.createElement("div");
      s.className = "sobreposicao";
      s.innerHTML = `<div class="modal ${largo ? "largo" : ""}" role="dialog" aria-modal="true">${conteudoHtml}</div>`;
      const fechar = (v) => { s.remove(); document.removeEventListener("keydown", tecla); resolve(v); };
      const tecla = (e) => { if (e.key === "Escape") fechar(null); };
      s.addEventListener("click", (e) => {
        if (e.target === s) fechar(null);
        const b = e.target.closest("[data-acao]");
        if (b && b.dataset.acao.startsWith("fim:")) fechar(b.dataset.acao.slice(4));
      });
      document.addEventListener("keydown", tecla);
      document.body.appendChild(s);
      if (aoAbrir) aoAbrir(s.firstElementChild, fechar);
    });
  }

  /** Pergunta sim/não. Resolve true/false. */
  async function confirmar(titulo, texto, { sim = "Confirmar", nao = "Cancelar", perigo = false } = {}) {
    const r = await modal(`
      <h2>${esc(titulo)}</h2><p class="sub" style="margin-top:8px">${esc(texto)}</p>
      <div class="acoes">
        <button class="btn" data-acao="fim:nao">${esc(nao)}</button>
        <button class="btn ${perigo ? "perigo" : "primario"}" data-acao="fim:sim">${esc(sim)}</button>
      </div>`);
    return r === "sim";
  }

  async function alerta(titulo, html) {
    await modal(`<h2>${esc(titulo)}</h2><div class="sub" style="margin-top:8px">${html}</div>
      <div class="acoes"><button class="btn primario" data-acao="fim:ok">Entendi</button></div>`);
  }

  /** Chama uma Edge Function. Nunca quebra: devolve {erro} se falhar. */
  async function chamarFuncao(nome, body) {
    if (!sb) return { erro: "sem_supabase" };
    try {
      const { data, error } = await sb.functions.invoke(nome, { body: body || {} });
      if (error) return { erro: error.message || "falhou" };
      return data || {};
    } catch (e) {
      return { erro: String(e) };
    }
  }

  /** Conta linhas de uma tabela (zero se não tiver banco ou der erro). */
  async function contar(tabela, filtro) {
    if (!sb) return 0;
    try {
      let q = sb.from(tabela).select("*", { count: "exact", head: true });
      if (filtro) q = filtro(q);
      const { count, error } = await q;
      return error ? 0 : count || 0;
    } catch { return 0; }
  }

  const avisoLocalHtml = () =>
    MODO_LOCAL
      ? `<div class="faixa-local">Você está no modo de teste local. Pra colocar no ar de verdade (com login e dados salvos), siga o LEIA-ME.</div>`
      : !sb
      ? `<div class="aviso amarelo"><span class="ico">!</span><div>O Supabase ainda não está configurado. Preencha o arquivo <b>js/config.js</b> (veja o LEIA-ME).</div></div>`
      : "";

  // ------------------------------------------------------------------
  // LOGIN
  // ------------------------------------------------------------------
  function telaLogin() {
    raiz.innerHTML = `
      <div class="tela-login">
        <form class="caixa-login" id="form-login" novalidate>
          <div class="nome-marca login"><span>fernanda</span><span>sette</span></div>
          <h1>Entrar</h1>
          <p class="sub" style="margin-bottom:20px">Acesse seu painel.</p>
          <div class="grupo"><label for="email">E-mail</label>
            <input class="campo" id="email" type="email" autocomplete="username" placeholder="voce@exemplo.com" required></div>
          <div class="grupo"><label for="senha">Senha</label>
            <input class="campo" id="senha" type="password" autocomplete="current-password" ${MODO_LOCAL ? 'inputmode="numeric" maxlength="5" placeholder="5 dígitos"' : 'placeholder="Sua senha"'} required></div>
          <div class="erro-login" id="erro-login" role="alert"></div>
          <button class="btn primario bloco" type="submit" id="btn-entrar">Entrar</button>
          ${MODO_LOCAL ? `<div class="nota-local">Modo de teste local: qualquer e-mail e uma senha de 5 dígitos entram. No ar (produção), o login será pelo Supabase.</div>` : ""}
        </form>
      </div>`;
    $("#email").focus();

    $("#form-login").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("#email").value.trim();
      const senha = $("#senha").value;
      const erro = $("#erro-login");
      erro.textContent = "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { erro.textContent = "Digite um e-mail válido."; return; }

      if (MODO_LOCAL) {
        if (!/^\d{5}$/.test(senha)) { erro.textContent = "No modo de teste local, a senha tem 5 dígitos (só números)."; return; }
        localStorage.setItem("login_local", JSON.stringify({ email, em: Date.now() }));
        usuarioEmail = email;
        return abrirApp();
      }

      if (!sb) { erro.textContent = "O login ainda não está configurado (preencha o js/config.js)."; return; }
      const btn = $("#btn-entrar");
      btn.disabled = true; btn.textContent = "Entrando...";
      try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error || !data?.session) { erro.textContent = "E-mail ou senha incorretos."; return; }
        usuarioEmail = data.session.user.email || email;
        abrirApp();
      } catch {
        erro.textContent = "Não foi possível conectar agora. Tente de novo em instantes.";
      } finally {
        btn.disabled = false; btn.textContent = "Entrar";
      }
    });
  }

  async function sair() {
    if (window.Editor && Editor.aberto() && !(await Editor.fechar())) return;
    if (window.PortfolioAdmin && PortfolioAdmin.sujo()) {
      if (!(await confirmar("Sair sem salvar o portfólio?", "Você tem alterações no portfólio que não foram salvas.", { sim: "Sair sem salvar", perigo: true }))) return;
      PortfolioAdmin.descartar();
    }
    if (MODO_LOCAL) localStorage.removeItem("login_local");
    else if (sb) { try { await sb.auth.signOut(); } catch { /* ok */ } }
    location.hash = "";
    telaLogin();
  }

  // ------------------------------------------------------------------
  // SHELL (menu + conteúdo)
  // ------------------------------------------------------------------
  // Menu lateral: seções e páginas. "pag" é a chave que o rotear() acende.
  const MENU = [
    [null, [["inicio", "#/inicio", "Início"]]],
    ["Planejar", [["calendario", "#/planner/calendario", "Calendário"], ["tarefas", "#/tarefas", "Tarefas"], ["producao", "#/producao", "Produção"], ["ideias", "#/ideias", "Ideias"]]],
    ["Criar", [["roteiros", "#/roteiros", "Roteiros"], ["carrossel", "#/carrossel", "Carrossel Studio"]]],
    ["Medir", [["metricas", "#/instagram/metricas", "Instagram"], ["tiktok", "#/tiktok", "TikTok"], ["publis", "#/publis", "Publis"]]],
    ["Marca", [["marca", "#/marca", "Marca"], ["portfolio", "#/portfolio", "Portfólio"]]],
    ["Automação", [["automacoes", "#/instagram/automacoes", "Automações"], ["listas", "#/listas", "Listas"]]],
  ];
  // sub-abas que aparecem em pílulas no topo da página
  const SUBABAS = {
    portfolio: [["", "#/portfolio", "Editar"], ["enviar", "#/portfolio/enviar", "Enviar vídeo"], ["videos", "#/portfolio/videos", "Meus vídeos"], ["vitrine", "#/portfolio/vitrine", "Vitrine (Drive)"]],
  };
  const PAGINAS_NOVAS = ["tarefas", "producao", "ideias", "roteiros", "carrossel", "publis", "marca", "tiktok"];
  const NOME_MARCA = `<span>fernanda</span><span>sette</span>`;

  function abrirApp() {
    raiz.innerHTML = `
      <div class="app" id="app">
        <header class="topo-cel">
          <button class="btn-menu" id="btn-menu" aria-label="Abrir menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
          <a class="nome-marca" href="#/inicio">${NOME_MARCA}</a>
        </header>
        <div class="menu-fundo" id="menu-fundo"></div>
        <aside class="menu" id="menu">
          <a class="nome-marca" href="#/inicio" aria-label="Início">${NOME_MARCA}</a>
          <nav>
            ${MENU.map(([sec, itens]) => `${sec ? `<div class="menu-sec">${sec}</div>` : ""}${itens.map(([k, href, nome]) => `<a class="item-menu" href="${href}" data-pag="${k}">${nome}</a>`).join("")}`).join("")}
          </nav>
          <div class="rodape">
            <div class="quem" title="${esc(usuarioEmail)}">${esc(usuarioEmail)}</div>
            <button class="item-menu" id="btn-sair">${ICONES.sair}Sair</button>
          </div>
        </aside>
        <main class="conteudo"><nav class="subnav" id="subnav" hidden></nav><div class="pagina" id="pagina"></div></main>
      </div>`;
    $("#btn-sair").addEventListener("click", sair);
    const app = $("#app");
    const menuAberto = (sim) => { app.classList.toggle("menu-aberto", sim); $("#btn-menu").setAttribute("aria-expanded", String(sim)); };
    $("#btn-menu").addEventListener("click", () => menuAberto(!app.classList.contains("menu-aberto")));
    $("#menu-fundo").addEventListener("click", () => menuAberto(false));
    $("#menu").addEventListener("click", (e) => { if (e.target.closest("a")) menuAberto(false); });
    if (!location.hash || location.hash === "#") location.hash = "#/inicio";
    else rotear();
    if (sb && window.Nuvem) Nuvem.iniciar(sb); // publis, ideias e roteiros iguais no computador e no celular
  }

  function rotear() {
    if (!$("#pagina")) return;
    // endereços antigos
    if (/^#\/calendario\b/.test(location.hash)) { location.replace("#/planner/calendario"); return; }
    if (/^#\/planner\/?$/.test(location.hash)) { location.replace("#/inicio"); return; }
    const partes = location.hash.replace(/^#\/?/, "").split("/");
    const rota = partes[0] || "inicio";
    const pag =
      rota === "planner" ? "calendario" :
      rota === "instagram" ? (partes[1] === "metricas" ? "metricas" : "automacoes") :
      rota;
    $$(".item-menu[data-pag]").forEach((a) => a.classList.toggle("ativo", a.dataset.pag === pag));
    // sub-abas em pílulas (só no Portfólio, por enquanto)
    const nav = $("#subnav");
    const subs = SUBABAS[pag] || [];
    const sub = partes[1] || "";
    nav.hidden = !subs.length;
    nav.innerHTML = subs.map(([k, href, nome]) => `<a href="${href}" class="${k === sub ? "ativo" : ""}">${esc(nome)}</a>`).join("");
    const atual = nav.querySelector(".ativo");
    if (atual) nav.scrollLeft = Math.max(0, atual.offsetLeft - 16);
    $("#pagina").classList.remove("larga");
    $("#pagina").onclick = null; // cada aba liga os próprios cliques
    $("#pagina").oninput = null;
    window.scrollTo(0, 0);
    if (rota === "inicio") return window.Planner ? Planner.abrir($("#pagina"), "") : null;
    if (rota === "planner") return window.Planner ? Planner.abrir($("#pagina"), "calendario") : null;
    if (rota === "portfolio") return window.PortfolioAdmin ? PortfolioAdmin.abrir($("#pagina"), partes[1] || "", partes[2] || "") : null;
    if (rota === "listas") return window.ListasAdmin ? ListasAdmin.abrir($("#pagina"), partes[1] || "") : null;
    if (rota === "instagram") return telaInstagram(pag);
    if (PAGINAS_NOVAS.includes(rota)) return window.Paginas ? Paginas.abrir($("#pagina"), rota) : null;
    location.replace("#/inicio");
  }

  /** Cabeçalho padrão: rótulo pequeno + título em serifa (use <em> na palavra em rosa). */
  function cabecalho({ sobre = "", titulo = "", sub = "", acoes = "" }) {
    return `<div class="cabecalho"><div>${sobre ? `<span class="sobre">${esc(sobre)}</span>` : ""}<h1>${titulo}</h1>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${acoes ? `<div class="cabecalho-acoes">${acoes}</div>` : ""}</div>`;
  }

  let voltandoHash = false;
  window.addEventListener("hashchange", async () => {
    if (voltandoHash) { voltandoHash = false; return; }
    if (window.Editor && Editor.aberto()) {
      if (!(await Editor.fechar())) return;
    }
    // saindo de uma lista com alteração não salva
    if (window.ListasAdmin && ListasAdmin.sujo() && !location.hash.startsWith("#/listas/")) {
      if (!(await confirmar("Sair sem salvar?", "Você tem alterações na lista que não foram salvas.", { sim: "Sair sem salvar", nao: "Voltar e salvar", perigo: true }))) {
        voltandoHash = true;
        history.back();
        return;
      }
      ListasAdmin.descartar();
    }
    // saindo do portfólio com alteração não salva
    if (window.PortfolioAdmin && PortfolioAdmin.sujo() && !location.hash.startsWith("#/portfolio")) {
      if (!(await confirmar("Sair sem salvar?", "Você tem alterações no portfólio que não foram salvas.", { sim: "Sair sem salvar", nao: "Voltar e salvar", perigo: true }))) {
        voltandoHash = true;
        location.hash = "#/portfolio";
        return;
      }
      PortfolioAdmin.descartar();
    }
    rotear();
  });

  // ------------------------------------------------------------------
  // INSTAGRAM (abas Métricas e Automações)
  // ------------------------------------------------------------------
  function telaInstagram(aba) {
    $("#pagina").innerHTML = `
      ${avisoLocalHtml()}
      ${aba === "metricas"
        ? cabecalho({ sobre: "Medir", titulo: "Suas <em>métricas</em>", sub: "Como está a sua conta do Instagram." })
        : cabecalho({ sobre: "Automação", titulo: "Respostas <em>automáticas</em>", sub: "Mensagens que chegam sozinhas no direct do Instagram.", acoes: `<button class="btn primario" id="btn-nova">+ Nova automação</button>` })}
      <div id="avisos"></div>
      <div id="aba-conteudo"></div>`;
    if ($("#btn-nova")) $("#btn-nova").addEventListener("click", () => Editor.abrir(null));
    carregarAvisos();
    if (aba === "metricas") telaMetricas();
    else telaAutomacoes();
  }

  /** Avisos do sistema: trava da assinatura, bloqueio, token, armadas vencidas. */
  async function carregarAvisos() {
    const box = $("#avisos");
    if (!sb || !box) return;
    const avisos = [];
    try {
      const [{ data: status }, { data: budget }, { data: token }, { data: vencidas }] = await Promise.all([
        sb.from("ig_status").select("id, valor"),
        sb.from("ig_send_budget").select("paused_until, last_hard_error").eq("id", "private_reply").maybeSingle(),
        sb.from("ig_token_status").select("expires_at, last_ok, last_error").eq("id", "main").maybeSingle(),
        sb.from("ig_automations").select("id, nome").eq("pending_next", false).not("pending_expired_at", "is", null).eq("media_ids", "{}"),
      ]);
      const ass = (status || []).find((s) => s.id === "assinatura");
      if (ass && ass.valor && ass.valor.enforce === false) {
        avisos.push(["vermelho", "A trava da assinatura está DESLIGADA (APP_SECRET_ENFORCE=false). Qualquer pessoa que descobrir a URL do webhook consegue mandar DM em nome da conta. Apague essa variável assim que terminar o teste."]);
      }
      if (budget && budget.paused_until && new Date(budget.paused_until) > new Date()) {
        avisos.push(["vermelho", `O Instagram freou os envios (${esc(budget.last_hard_error || "bloqueio temporário")}). Os envios estão pausados até ${dataHora(budget.paused_until)}. Não precisa fazer nada: a fila volta a andar sozinha.`]);
      }
      if (token) {
        if (token.expires_at) {
          const dias = Math.floor((new Date(token.expires_at) - Date.now()) / 864e5);
          if (dias < 0) avisos.push(["vermelho", "Seu token do Instagram VENCEU. As automações pararam. Gere um novo no Meta e atualize o segredo IG_ACCESS_TOKEN."]);
          else if (dias <= 10) avisos.push(["amarelo", `Seu token vence em ${dias} dia${dias === 1 ? "" : "s"}, gere um novo no Meta. <button class="btn pequeno" data-token-agora style="margin-left:6px">Tentar renovar agora</button>`]);
        }
        if (token.last_ok === false && token.last_error) avisos.push(["amarelo", `Última renovação do token falhou: ${esc(token.last_error)}`]);
      }
      for (const a of vencidas || []) {
        avisos.push(["amarelo", `A automação "${esc(a.nome)}" ficou armada esperando o próximo post, mas nenhum post novo saiu no prazo. Ela foi desarmada.`]);
      }
    } catch { /* sem tabelas ainda: sem avisos */ }

    box.innerHTML = avisos.map(([cor, txt]) => `<div class="aviso ${cor}"><span class="ico">!</span><div>${txt}</div></div>`).join("");
    const b = $("[data-token-agora]", box);
    if (b) b.addEventListener("click", async () => {
      b.disabled = true;
      const r = await chamarFuncao("ig-token-refresh");
      toast(r.ok ? "Token renovado ✓" : "Não deu pra renovar: " + (r.last_error || r.erro || "erro"));
      carregarAvisos();
    });
  }

  // ------------------------------------------------------------------
  // MÉTRICAS
  // ------------------------------------------------------------------
  async function telaMetricas() {
    const box = $("#aba-conteudo");
    const vazio = (detalhe) => `
      <div class="cartao vazio">
        <div class="ico-grande">${ICONES.grafico}</div>
        <h2>Conecte seu Instagram pra ver as métricas</h2>
        <p>${detalhe}</p>
      </div>`;

    if (!sb) { box.innerHTML = vazio("Quando o Supabase e o Instagram estiverem ligados (veja o LEIA-ME), aqui aparecem seguidores, novos seguidores por dia, alcance e leads."); return; }
    let periodo = Number(localStorage.getItem("metricas_periodo")) || 15;
    if (![7, 15, 30].includes(periodo)) periodo = 15;
    const memo = {}; // período → resposta, pra trocar de botão sem esperar de novo
    box.innerHTML = `<p class="muted">Carregando métricas...</p>`;
    const leads = await contar("ig_leads");

    const desenhar = async () => {
      if (!memo[periodo]) {
        const segs = box.querySelector(".mt-periodo");
        if (segs) segs.classList.add("carregando");
        const pedido = periodo;
        const r = await chamarFuncao("ig-insights", { periodo: pedido });
        memo[pedido] = r;
        if (pedido !== periodo) return; // trocou de botão enquanto carregava
      }
      const dados = memo[periodo];
      if (!dados || dados.erro || !dados.conectado) { delete memo[periodo]; falhou(dados); return; }
      montar(dados);
    };
    const falhou = (dados) => {
      box.innerHTML = vazio(esc(dados?.erro && dados.erro !== "sem_supabase" ? "Ainda não deu pra ler o Instagram: " + dados.erro : "Configure o token e o id da conta nas Edge Functions (veja o LEIA-ME)."));
    };
    const montar = (dados) => {
      const novos = dados.novos_seguidores || [];
      const alcance = dados.alcance || [];
      const soma = (s) => s.reduce((t, x) => t + (x.valor || 0), 0);
      const n = dados.periodo || periodo;

      box.innerHTML = `
        <div class="mt-topo">
          <span class="pequeno">Período</span>
          <div class="segmentos mt-periodo" role="group" aria-label="Período">
            ${[7, 15, 30].map((d) => `<button type="button" data-dias="${d}" class="${d === periodo ? "ativo" : ""}" aria-pressed="${d === periodo}">${d} dias</button>`).join("")}
          </div>
        </div>
        <div class="grade c4">
          <div class="cartao"><div class="rotulo">Seguidores</div><div class="numero">${fmt(dados.conta?.seguidores)}</div><div class="pequeno">@${esc(dados.conta?.username || "")}</div></div>
          <div class="cartao"><div class="rotulo">Novos seguidores</div><div class="numero">${fmt(soma(novos))}</div><div class="pequeno">últimos ${n} dias</div></div>
          <div class="cartao"><div class="rotulo">Alcance</div><div class="numero">${fmt(soma(alcance))}</div><div class="pequeno">soma dos últimos ${n} dias</div></div>
          <div class="cartao"><div class="rotulo">Leads captados</div><div class="numero">${fmt(leads)}</div><div class="pequeno">no total</div></div>
        </div>
        <div class="grade c2" style="margin-top:14px">
          <div class="cartao"><h3>Novos seguidores por dia</h3><p class="pequeno">Passe o mouse nas barras pra ver o número do dia.</p>${graficoBarras(novos, "novos seguidores")}</div>
          <div class="cartao"><h3>Alcance por dia</h3><p class="pequeno">Contas únicas alcançadas em cada dia.</p>${graficoBarras(alcance, "contas alcançadas")}</div>
        </div>`;
      ativarGraficos(box);
      box.querySelectorAll(".mt-periodo button").forEach((bt) => bt.addEventListener("click", () => {
        const d = Number(bt.dataset.dias);
        if (d === periodo) return;
        periodo = d;
        localStorage.setItem("metricas_periodo", String(d));
        box.querySelectorAll(".mt-periodo button").forEach((x) => { x.classList.toggle("ativo", x === bt); x.setAttribute("aria-pressed", String(x === bt)); });
        desenhar();
      }));
    };
    await desenhar();
  }

  /** Gráfico de barras simples em SVG, com dica (hover) por barra e tabela acessível. */
  function graficoBarras(serie, unidade) {
    if (!serie.length) return `<p class="pequeno" style="margin-top:14px">Sem dados nesse período.</p>`;
    const W = 600, H = 150, base = 128, topo = 12;
    const max = Math.max(1, ...serie.map((d) => d.valor));
    const passo = W / serie.length;
    const larg = Math.max(4, Math.min(28, passo - 2)); // 2px de respiro entre barras
    const diaBR = (d) => d.slice(8, 10) + "/" + d.slice(5, 7);
    const barras = serie.map((d, i) => {
      const h = Math.max(d.valor > 0 ? 2 : 0, ((base - topo) * d.valor) / max);
      const x = i * passo + (passo - larg) / 2, y = base - h, r = Math.min(4, larg / 2, h);
      const path = h ? `M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + larg - r} Q${x + larg},${y} ${x + larg},${y + r} V${base} Z` : "";
      return `<rect class="alvo" x="${i * passo}" y="0" width="${passo}" height="${base}" fill="transparent" data-dica="${diaBR(d.dia)}: ${fmt(d.valor)} ${unidade}"/>` +
        (path ? `<path class="barra" d="${path}"/>` : "");
    }).join("");
    return `
      <div class="grafico">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Gráfico de ${unidade} por dia">
          <line class="eixo" x1="0" x2="${W}" y1="${base}" y2="${base}"/>
          ${barras}
        </svg>
        <div class="linha" style="justify-content:space-between"><span class="pequeno">${diaBR(serie[0].dia)}</span><span class="pequeno">máx ${fmt(max)}</span><span class="pequeno">${diaBR(serie[serie.length - 1].dia)}</span></div>
        <details class="ver-tabela"><summary>Ver em tabela</summary>
          <table class="tabela-mini"><tr><th>Dia</th><th>Valor</th></tr>${serie.map((d) => `<tr><td>${diaBR(d.dia)}</td><td>${fmt(d.valor)}</td></tr>`).join("")}</table>
        </details>
      </div>`;
  }

  function ativarGraficos(box) {
    $$(".grafico", box).forEach((g) => {
      const dica = document.createElement("div");
      dica.className = "dica-grafico";
      dica.hidden = true;
      g.appendChild(dica);
      g.addEventListener("mousemove", (e) => {
        const alvo = e.target.closest(".alvo");
        $$(".barra.hover", g).forEach((b) => b.classList.remove("hover"));
        if (!alvo) { dica.hidden = true; return; }
        const barra = alvo.nextElementSibling;
        if (barra && barra.classList.contains("barra")) barra.classList.add("hover");
        const rg = g.getBoundingClientRect();
        dica.textContent = alvo.dataset.dica;
        dica.hidden = false;
        dica.style.left = e.clientX - rg.left + "px";
        dica.style.top = e.clientY - rg.top + "px";
      });
      g.addEventListener("mouseleave", () => { dica.hidden = true; $$(".barra.hover", g).forEach((b) => b.classList.remove("hover")); });
    });
  }

  // ------------------------------------------------------------------
  // AUTOMAÇÕES (lista com números)
  // ------------------------------------------------------------------
  const NOME_GATILHO = { comment: "Comentário em post", story_reply: "Resposta de story", dm: "Mensagem no direct" };

  const busca = { texto: "", filtro: "todas" }; // fica guardada ao voltar do editor

  async function telaAutomacoes() {
    const box = $("#aba-conteudo");
    let lista = [];
    if (sb) {
      box.innerHTML = `<p class="muted">Carregando...</p>`;
      try {
        const { data, error } = await sb.from("ig_automations").select("*").order("updated_at", { ascending: false });
        if (!error) lista = data || [];
      } catch { /* mostra vazio */ }
    }

    if (!lista.length) {
      box.innerHTML = `
        <div class="cartao vazio">
          <div class="ico-grande">${ICONES.chat}</div>
          <h2>Nenhuma automação ainda</h2>
          <p>Crie a primeira: quando alguém comentar uma palavra no seu post, a pessoa recebe uma DM com botão, na hora.${MODO_LOCAL ? " No modo de teste local você pode abrir o editor e ver a prévia funcionando." : ""}</p>
          <button class="btn primario" data-nova>+ Nova automação</button>
        </div>`;
      $("[data-nova]", box).addEventListener("click", () => Editor.abrir(null));
      return;
    }

    box.innerHTML = `
      <div class="busca-auto">
        <input class="campo" id="busca-auto" type="search" placeholder="🔎 Pesquisar automação: nome, palavra, produto..." value="${esc(busca.texto)}" autocomplete="off">
        <div class="segmentos" role="group" aria-label="Filtrar">
          ${[["todas", "Todas"], ["ligadas", "Ligadas"], ["desligadas", "Desligadas"]].map(([v, r]) => `<button type="button" class="${busca.filtro === v ? "ativo" : ""}" data-filtro="${v}">${r}</button>`).join("")}
        </div>
      </div>
      <p class="pequeno" id="busca-info"></p>
      <div class="lista-auto">${lista.map(cartaoAutomacao).join("")}</div>
      <div class="cartao vazio" id="busca-vazio" hidden><p>Nenhuma automação encontrada. Tente outra palavra.</p></div>`;
    lista.forEach((a) => carregarNumeros(a));

    // texto pesquisável de cada automação: nome, palavras, mensagens, botões e produtos
    const semAc = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const textoDe = (a) => semAc([a.nome, a.keyword, a.public_reply, ...(a.public_reply_variants || []),
      ...((a.flow && a.flow.steps) || []).flatMap((s) => [s.message, s.rodape, ...(s.buttons || []).map((b) => b.title),
        ...[...((s.carrossel && s.carrossel.secoes) || []), ...((s.lista_botoes && s.lista_botoes.secoes) || [])].flatMap((x) => [x.titulo, ...(x.produtos || []).map((p) => p.nome)])]),
    ].join(" "));
    const indice = Object.fromEntries(lista.map((a) => [a.id, textoDe(a)]));
    const aplicarBusca = () => {
      const termos = semAc(busca.texto).split(/\s+/).filter(Boolean);
      let n = 0;
      for (const a of lista) {
        const passa = termos.every((w) => indice[a.id].includes(w)) &&
          (busca.filtro === "todas" || (busca.filtro === "ligadas") === !!a.active);
        const card = box.querySelector(`[data-auto="${a.id}"]`);
        if (card) card.hidden = !passa;
        if (passa) n++;
      }
      $("#busca-vazio", box).hidden = n > 0;
      $("#busca-info", box).textContent = termos.length || busca.filtro !== "todas" ? `${n} de ${lista.length} automações` : `${lista.length} automações`;
    };
    aplicarBusca();
    $("#busca-auto", box).addEventListener("input", (e) => { busca.texto = e.target.value; aplicarBusca(); });
    $$("[data-filtro]", box).forEach((b) => b.addEventListener("click", () => {
      busca.filtro = b.dataset.filtro;
      $$("[data-filtro]", box).forEach((x) => x.classList.toggle("ativo", x === b));
      aplicarBusca();
    }));
    if (busca.texto) { const i = $("#busca-auto", box); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }

    box.onclick = async (e) => {
      const card = e.target.closest("[data-auto]");
      if (!card) return;
      const id = card.dataset.auto;
      const auto = lista.find((x) => x.id === id);
      if (e.target.closest("[data-editar]")) { e.stopPropagation(); return Editor.abrir(auto); }
      if (e.target.closest("[data-apagar]")) {
        e.stopPropagation();
        if (await confirmar("Apagar automação?", `"${auto.nome}" será apagada. O histórico de envios continua guardado.`, { sim: "Apagar", perigo: true })) {
          const { error } = await sb.from("ig_automations").delete().eq("id", id);
          toast(error ? "Não deu pra apagar: " + error.message : "Automação apagada");
          telaAutomacoes();
        }
        return;
      }
      if (e.target.closest(".interruptor")) {
        const inp = e.target.closest(".interruptor").querySelector("input");
        if (e.target !== inp) return; // o clique no label dispara de novo no input
        const { error } = await sb.from("ig_automations").update({ active: inp.checked, updated_at: new Date().toISOString() }).eq("id", id);
        if (error) { inp.checked = !inp.checked; toast("Não deu pra salvar: " + error.message); }
        else { auto.active = inp.checked; toast(inp.checked ? "Automação ligada" : "Automação desligada"); carregarNumeros(auto); aplicarBusca(); }
        return;
      }
      abrirHistorico(auto);
    };
  }

  function cartaoAutomacao(a) {
    const palavras = (a.keyword || "").split(",").map((s) => s.trim()).filter(Boolean);
    const armada = a.pending_next && !(a.media_ids || []).length;
    const chips = [
      NOME_GATILHO[a.trigger_type] || "Comentário em post",
      a.match_any && a.trigger_type === "comment" ? "Qualquer palavra" : palavras.length ? "Palavras: " + palavras.join(", ") : "Sem palavra",
      a.trigger_type === "comment" ? (armada ? "Armada: esperando o próximo post" : (a.media_ids || []).length ? `${a.media_ids.length} post(s)` : "Todos os posts") : null,
      a.bio_mode ? "Modo link na bio" : null,
    ].filter(Boolean);
    return `
      <div class="cartao cartao-auto" data-auto="${a.id}" title="Clique pra ver o histórico">
        <div>
          <div class="titulo"><span class="ponto cinza" data-ponto></span><h3 style="margin:0">${esc(a.nome)}</h3></div>
          <div class="chips">${chips.map((c) => `<span class="chip">${esc(c)}</span>`).join("")}</div>
          <div class="stats" data-stats>
            <div><b>...</b><span>comentaram</span></div><div><b>...</b><span>receberam a DM</span></div>
            <div><b>...</b><span>tocaram no botão</span></div><div><b>...</b><span>erros</span></div>
          </div>
          <div class="pequeno" style="margin-top:6px">Últimos 7 dias</div>
        </div>
        <div class="acoes-auto">
          <label class="interruptor" title="Ligar ou desligar"><input type="checkbox" ${a.active ? "checked" : ""}><span class="trilho"></span></label>
          <button class="btn pequeno" data-editar>Editar</button>
          <button class="btn pequeno fantasma perigo" data-apagar title="Apagar">Apagar</button>
        </div>
      </div>`;
  }

  /** Números dos últimos 7 dias + ponto colorido de cada automação. */
  async function carregarNumeros(a) {
    const desde = seteDiasAtras();
    const f = (fn) => (q) => fn(q.eq("automation_id", a.id).gte("ts", desde));
    const [comentaram, receberam, tocaram, erros, naFila, ultimo] = await Promise.all([
      contar("ig_deliveries", f((q) => q.eq("tipo", "gatilho"))),
      contar("ig_deliveries", f((q) => q.eq("passo", "inicio").eq("status", "ok"))),
      contar("ig_deliveries", f((q) => q.eq("tipo", "toque"))),
      contar("ig_deliveries", f((q) => q.eq("status", "erro"))),
      contar("ig_send_queue", (q) => q.eq("automation_id", a.id).eq("status", "pendente")),
      sb.from("ig_deliveries").select("status").eq("automation_id", a.id).in("status", ["ok", "erro"]).neq("tipo", "gatilho")
        .order("ts", { ascending: false }).limit(1).then((r) => r.data?.[0]?.status, () => null),
    ]);
    const card = document.querySelector(`[data-auto="${a.id}"]`);
    if (!card) return;
    const pct = receberam ? Math.round((tocaram / receberam) * 100) : 0;
    $("[data-stats]", card).innerHTML = `
      <div><b>${fmt(comentaram)}</b><span>comentaram</span></div>
      <div><b>${fmt(receberam)}</b><span>receberam a DM</span></div>
      <div><b>${fmt(tocaram)}${receberam ? ` <small class="muted" style="font-size:12px">(${pct}%)</small>` : ""}</b><span>tocaram no botão</span></div>
      <div><b style="${erros ? "color:var(--erro)" : ""}">${fmt(erros)}</b><span>erros</span></div>`;
    const armada = a.pending_next && !(a.media_ids || []).length;
    let cor = "verde", titulo = "Funcionando";
    if (!a.active || armada) { cor = "cinza"; titulo = armada ? "Armada esperando post" : "Desligada"; }
    else if (ultimo === "erro") { cor = "vermelho"; titulo = "O último envio deu erro"; }
    else if (naFila > 0) { cor = "amarelo"; titulo = `${naFila} envio(s) na fila`; }
    const p = $("[data-ponto]", card);
    p.className = "ponto " + cor;
    p.title = titulo;
  }

  const NOME_TIPO = { gatilho: "Comentou", flow: "Mensagem", link: "Link enviado", toque: "Tocou no botão", recado: "Recado (comentou de novo)", bio: "Resposta link na bio", plano_b: "DM não chegou: pediu um oi no comentário", text: "Texto" };
  const NOME_STATUS = { ok: "ok", erro: "erro", na_fila: "na fila", ignorado: "ignorado" };

  async function abrirHistorico(a) {
    let linhas = [];
    try {
      const { data } = await sb.from("ig_deliveries").select("*").eq("automation_id", a.id).order("ts", { ascending: false }).limit(60);
      linhas = data || [];
    } catch { /* vazio */ }
    await modal(`
      <h2>Histórico: ${esc(a.nome)}</h2>
      <p class="sub" style="margin-bottom:14px">As últimas entregas, com o motivo de cada erro.</p>
      ${linhas.length ? `
      <div style="overflow:auto"><table class="hist">
        <tr><th>Quem</th><th>Quando</th><th>O quê</th><th>Status</th><th>Motivo</th></tr>
        ${linhas.map((l) => `<tr>
          <td>${l.username ? "@" + esc(l.username) : `<span class="muted">${esc(l.ig_user_id || "")}</span>`}</td>
          <td style="white-space:nowrap">${dataHora(l.ts)}</td>
          <td>${esc(NOME_TIPO[l.tipo] || l.tipo)}${l.passo === "inicio" ? ' <span class="chip">Mensagem 1</span>' : ""}</td>
          <td><span class="selo ${esc(l.status)}">${esc(NOME_STATUS[l.status] || l.status)}</span></td>
          <td class="muted">${esc(l.motivo || "")}</td></tr>`).join("")}
      </table></div>` : `<div class="aviso dica"><span class="ico">i</span><div>Ainda não aconteceu nada com essa automação.</div></div>`}
      <div class="acoes"><button class="btn" data-acao="fim:ok">Fechar</button></div>`, { largo: true });
  }

  // ------------------------------------------------------------------
  // BIBLIOTECA DE ARQUIVOS (usada pelo editor)
  // ------------------------------------------------------------------
  const tipoDoArquivo = (mime) => (mime.startsWith("image/") ? "image" : mime.startsWith("audio/") ? "audio" : mime.startsWith("video/") ? "video" : "file");
  const NOME_ARQ = { image: "Foto", audio: "Áudio", video: "Vídeo", file: "Arquivo" };

  /** Abre a biblioteca e devolve a lista de ids escolhidos (ou null se cancelar). */
  async function abrirBiblioteca(selecionados) {
    let itens = [];
    if (sb) {
      try { itens = (await sb.from("ig_assets").select("*").order("created_at", { ascending: false })).data || []; } catch { /* vazio */ }
    }
    const escolhidos = new Set(selecionados || []);
    const lista = () => itens.length
      ? itens.map((a) => `<label class="interruptor" style="padding:8px 0;border-bottom:1px solid var(--borda)">
          <input type="checkbox" value="${a.id}" ${escolhidos.has(a.id) ? "checked" : ""}><span class="trilho"></span>
          <span class="txt"><b>${esc(a.nome)}</b><span>${NOME_ARQ[a.tipo] || a.tipo}${a.size_bytes ? " · " + Math.ceil(a.size_bytes / 1024) + " KB" : ""}</span></span></label>`).join("")
      : `<p class="muted">Nenhum arquivo ainda.</p>`;

    const r = await modal(`
      <h2>Biblioteca de arquivos</h2>
      <p class="sub" style="margin-bottom:12px">PDF, áudio, foto ou vídeo pra mandar junto na conversa.</p>
      ${sb ? `<div class="grupo"><input type="file" id="arq-up" accept="image/*,audio/*,video/*,application/pdf"><div class="ajuda">Limite do Instagram: até 25 MB (vídeo e áudio), 8 MB (foto).</div></div>`
           : `<div class="aviso info"><span class="ico">i</span><div>No modo de teste local não dá pra enviar arquivos. Depois de ligar o Supabase, a biblioteca funciona aqui.</div></div>`}
      <div id="arq-lista">${lista()}</div>
      <div class="acoes"><button class="btn" data-acao="fim:cancelar">Cancelar</button><button class="btn primario" data-acao="fim:ok">Usar selecionados</button></div>`,
    {
      aoAbrir: (el) => {
        el.addEventListener("change", async (e) => {
          if (e.target.type === "checkbox") { e.target.checked ? escolhidos.add(e.target.value) : escolhidos.delete(e.target.value); return; }
          if (e.target.id !== "arq-up" || !e.target.files[0]) return;
          const f = e.target.files[0];
          toast("Enviando arquivo...");
          const caminho = `${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
          const up = await sb.storage.from("ig-assets").upload(caminho, f, { contentType: f.type });
          if (up.error) { toast("Não deu pra enviar: " + up.error.message); return; }
          const url = sb.storage.from("ig-assets").getPublicUrl(caminho).data.publicUrl;
          const ins = await sb.from("ig_assets").insert({ nome: f.name, tipo: tipoDoArquivo(f.type || ""), public_url: url, size_bytes: f.size }).select().single();
          if (ins.error) { toast("Não deu pra salvar: " + ins.error.message); return; }
          itens.unshift(ins.data);
          escolhidos.add(ins.data.id);
          $("#arq-lista", el).innerHTML = lista();
          toast("Arquivo adicionado ✓");
        });
      },
    });
    if (r !== "ok") return null;
    return { ids: [...escolhidos], itens: itens.filter((i) => escolhidos.has(i.id)) };
  }

  async function nomesDosArquivos(ids) {
    if (!sb || !ids?.length) return [];
    try { return (await sb.from("ig_assets").select("id, nome, tipo").in("id", ids)).data || []; } catch { return []; }
  }

  // ------------------------------------------------------------------
  // Exporta o que o editor precisa
  // ------------------------------------------------------------------
  window.App = {
    get sb() { return sb; }, MODO_LOCAL, esc, $, $$, fmt, toast, modal, confirmar, alerta, chamarFuncao,
    avisoLocalHtml, graficoBarras, ativarGraficos, ICONES, cabecalho, contar, seteDiasAtras,
    abrirBiblioteca, nomesDosArquivos, NOME_ARQ,
    recarregarLista: () => { if (location.hash.startsWith("#/instagram")) rotear(); },
  };

  // ------------------------------------------------------------------
  // INÍCIO DO APP: decide se mostra login ou o sistema
  // ------------------------------------------------------------------
  async function iniciar() {
    if (MODO_LOCAL) {
      try {
        const l = JSON.parse(localStorage.getItem("login_local") || "null");
        if (l && l.email) { usuarioEmail = l.email; return abrirApp(); }
      } catch { /* ignora */ }
      return telaLogin();
    }
    if (!sb) return telaLogin();
    try {
      const { data } = await sb.auth.getSession();
      if (data?.session) { usuarioEmail = data.session.user.email || ""; abrirApp(); }
      else telaLogin();
    } catch { telaLogin(); }
    // sessão expirou ou saiu em outra aba: volta pro login
    sb.auth.onAuthStateChange((evento, sessao) => {
      if (evento === "SIGNED_OUT" || (!sessao && evento !== "INITIAL_SESSION")) telaLogin();
    });
  }

  window.addEventListener("DOMContentLoaded", iniciar);
})();
