// =====================================================================
// planner.js: Início e Calendário do painel.
//   #/inicio              -> Início (dia de hoje + próximo compromisso,
//                            alcance 7/30 dias, metas, prévias)
//   #/planner/calendario  -> Calendário ligado à Google Agenda
//                            (ver, criar, editar e apagar)
//
// A agenda passa pela Edge Function google-agenda. No modo de teste local
// (ou sem Supabase) tudo funciona com compromissos de exemplo guardados
// só neste navegador.
// =====================================================================
(function () {
  "use strict";

  let A; // window.App (preenchido em abrir)
  let esc, $, $$;
  let relogio = null; // atualiza o "próximo compromisso" a cada minuto

  // Cores dos eventos: as mesmas 11 do Google Agenda (colorId) + a padrão
  const CORES = {
    "": ["Padrão", "#FF649D"],
    "4": ["Flamingo", "#E67C73"], "11": ["Tomate", "#D50000"], "6": ["Tangerina", "#F4511E"],
    "5": ["Banana", "#F6BF26"], "2": ["Sálvia", "#33B679"], "10": ["Manjericão", "#0B8043"],
    "7": ["Pavão", "#039BE5"], "9": ["Mirtilo", "#3F51B5"], "1": ["Lavanda", "#7986CB"],
    "3": ["Uva", "#8E24AA"], "8": ["Grafite", "#616161"],
  };
  // agendas (categorias) da conta e as que estão escondidas no filtro
  let AGENDAS = [];
  const ocultas = new Set(JSON.parse(localStorage.getItem("planner_ocultas") || "[]"));
  const agendaDe = (id) => AGENDAS.find((a) => a.id === id) || null;
  const corDe = (ev) => (ev.cor && CORES[ev.cor] ? CORES[ev.cor][1] : (agendaDe(ev.agenda) || {}).cor || CORES[""][1]);
  const uid = (ev) => `${ev.agenda || ""}|${ev.id}`;
  const visiveis = (l) => l.filter((ev) => !ocultas.has(ev.agenda));
  const editavel = (ev) => { const a = agendaDe(ev.agenda); return !a || a.editavel; };
  /** Compromisso no formato que as Tarefas usam pra ligar uma tarefa a ele. */
  const ligadoDe = (ev) => ({
    tipo: "evento", id: uid(ev), titulo: ev.titulo, quando: periodo(ev).ini.toISOString(), cor: corDe(ev),
    agenda: ev.agenda, agendaNome: (agendaDe(ev.agenda) || {}).nome || "",
  });
  // tons alegres pros gráficos e cartões
  const TONS = ["#FF649D", "#F6BF26", "#A78BFA", "#34C38F", "#FF8A5B", "#4FA3F7"];

  const SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  // ------------------------------------------------------------------
  // Datas
  // ------------------------------------------------------------------
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dia0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const maisDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const deYmd = (s) => { const [a, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(a, m - 1, d); };
  const mesmoDia = (a, b) => ymd(a) === ymd(b);
  const diaLongo = (d) => `${SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  const inicioSemana = () => { const d = dia0(new Date()); return maisDias(d, -((d.getDay() + 6) % 7)); }; // segunda

  /** Início e fim de um compromisso. No dia inteiro o fim é exclusivo (dia seguinte). */
  function periodo(ev) {
    if (ev.diaInteiro) return { ini: deYmd(ev.inicio), fim: deYmd(ev.fim || ev.inicio) };
    return { ini: new Date(ev.inicio), fim: new Date(ev.fim || ev.inicio) };
  }
  const tocaODia = (ev, d) => { const p = periodo(ev); return p.ini < maisDias(dia0(d), 1) && p.fim > dia0(d); };
  const ordenar = (l) => l.slice().sort((a, b) => (!!b.diaInteiro - !!a.diaInteiro) || (periodo(a).ini - periodo(b).ini));
  function horario(ev, d) {
    if (ev.diaInteiro) return "Dia todo";
    const p = periodo(ev);
    const a = d && !mesmoDia(p.ini, d) ? "antes" : hm(p.ini);
    const b = d && !mesmoDia(new Date(p.fim - 1), d) ? "depois" : hm(p.fim);
    return `${a} – ${b}`;
  }
  const numCurto = (n) => Number(n || 0).toLocaleString("pt-BR", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 });

  // ------------------------------------------------------------------
  // Agenda: Google (produção) ou exemplo (modo local)
  // ------------------------------------------------------------------
  const demo = () => A.MODO_LOCAL || !A.sb;
  const CHAVE_DEMO = "planner_demo_agenda";

  function eventosDemo() {
    const hoje = dia0(new Date());
    try {
      const s = JSON.parse(localStorage.getItem(CHAVE_DEMO) || "null");
      if (s && s.dia === ymd(hoje) && Array.isArray(s.lista)) return s.lista;
    } catch { /* recria */ }
    const em = (d, h, m) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).toISOString();
    const am = maisDias(hoje, 1);
    const lista = [
      { id: "d1", agenda: "pub", titulo: "Gravar unboxing da publi", inicio: em(hoje, 10, 0), fim: em(hoje, 11, 30), local: "Em casa" },
      { id: "d2", agenda: "sau", titulo: "Academia", inicio: em(hoje, 12, 0), fim: em(hoje, 14, 30), local: "" },
      { id: "d3", agenda: "pub", titulo: "Call com a marca", inicio: em(hoje, 16, 0), fim: em(hoje, 16, 30), local: "Google Meet" },
      { id: "d4", agenda: "gra", titulo: "Postar o reels", inicio: em(hoje, 19, 0), fim: em(hoje, 19, 30), local: "" },
      { id: "d5", agenda: "gra", titulo: "Lugares em BH: gravar o café", inicio: em(am, 9, 30), fim: em(am, 11, 0), local: "Savassi" },
      { id: "d6", agenda: "des", titulo: "Entregar arte do cliente", diaInteiro: true, inicio: ymd(maisDias(hoje, 3)), fim: ymd(maisDias(hoje, 4)) },
      { id: "d7", agenda: "cas", titulo: "Compras do mês (vlog)", inicio: em(maisDias(hoje, 5), 15, 0), fim: em(maisDias(hoje, 5), 17, 0), local: "Atacadão" },
      { id: "d8", agenda: "bel", titulo: "Unha", inicio: em(maisDias(hoje, 2), 14, 0), fim: em(maisDias(hoje, 2), 15, 0), local: "" },
    ];
    guardarDemo(lista);
    return lista;
  }
  const AGENDAS_DEMO = [
    { id: "pes", nome: "Compromissos Pessoais", cor: "#F6BF26", principal: true, editavel: true },
    { id: "ani", nome: "Aniversários", cor: "#33B679", principal: false, editavel: false },
    { id: "bel", nome: "Beleza", cor: "#AD1457", principal: false, editavel: true },
    { id: "des", nome: "Design (Freelancer)", cor: "#8E24AA", principal: false, editavel: true },
    { id: "est", nome: "Estudo", cor: "#039BE5", principal: false, editavel: true },
    { id: "gra", nome: "Gravar conteúdos", cor: "#D81B60", principal: false, editavel: true },
    { id: "pub", nome: "Publicidade", cor: "#E67C73", principal: false, editavel: true },
    { id: "sau", nome: "Saúde", cor: "#009688", principal: false, editavel: true },
    { id: "cas", nome: "Tarefas de Casa", cor: "#B39DDB", principal: false, editavel: true },
  ];
  const guardarDemo = (lista) => localStorage.setItem(CHAVE_DEMO, JSON.stringify({ dia: ymd(dia0(new Date())), lista }));

  /** Formulário -> evento (mesma regra da função do servidor). */
  function dadosParaEvento(d) {
    const base = { id: d.id || "d" + Date.now() + Math.random().toString(36).slice(2, 6), agenda: d.agenda, titulo: d.titulo, local: d.local, descricao: d.descricao };
    if (d.diaInteiro) return { ...base, diaInteiro: true, inicio: d.data, fim: ymd(maisDias(deYmd(d.dataFim >= d.data ? d.dataFim : d.data), 1)) };
    const ini = new Date(`${d.data}T${d.inicio}:00`);
    let fim = new Date(`${d.data}T${d.fim}:00`);
    if (fim <= ini) fim = new Date(fim.getTime() + 864e5);
    return { ...base, diaInteiro: false, inicio: ini.toISOString(), fim: fim.toISOString() };
  }

  const Agenda = {
    async status() {
      if (demo()) return { demo: true, configurado: true, conectado: true };
      return A.chamarFuncao("google-agenda", { acao: "status" });
    },
    /** Carrega as agendas (categorias) em AGENDAS. Devolve a resposta (pode ter erro/reconectar). */
    async agendas() {
      const r = demo() ? { agendas: AGENDAS_DEMO } : await A.chamarFuncao("google-agenda", { acao: "agendas" });
      if (r && Array.isArray(r.agendas)) AGENDAS = r.agendas;
      return r || {};
    },
    async eventos(de, ate) {
      if (demo()) return { eventos: eventosDemo().filter((ev) => { const p = periodo(ev); return p.ini < ate && p.fim > de; }) };
      return A.chamarFuncao("google-agenda", { acao: "eventos", de: de.toISOString(), ate: ate.toISOString() });
    },
    async salvar(dados) {
      if (demo()) {
        const lista = eventosDemo().filter((e) => e.id !== dados.id);
        dados = { ...dados, agenda: dados.agenda || "pes" };
        const evento = dadosParaEvento(dados);
        lista.push(evento);
        guardarDemo(lista);
        return { ok: true, evento };
      }
      return A.chamarFuncao("google-agenda", { acao: "salvar", evento: dados });
    },
    async apagar(ev) {
      if (demo()) { guardarDemo(eventosDemo().filter((e) => e.id !== ev.id)); return { ok: true }; }
      return A.chamarFuncao("google-agenda", { acao: "apagar", id: ev.id, agenda: ev.agenda });
    },
  };

  // ------------------------------------------------------------------
  // Formulário de compromisso (novo / editar)
  // ------------------------------------------------------------------
  async function formEvento(ev, diaPadrao, horaPadrao) {
    const novo = !ev;
    const p = ev ? periodo(ev) : null;
    const d0 = p ? p.ini : diaPadrao || new Date();
    let ini = "09:00", fim = "10:00";
    if (p && !ev.diaInteiro) { ini = hm(p.ini); fim = hm(p.fim); }
    else if (!p && typeof horaPadrao === "number") { const h = Math.min(horaPadrao, 22); ini = `${pad(h)}:00`; fim = `${pad(h + 1)}:00`; }
    else if (!p && mesmoDia(d0, new Date())) {
      const h = Math.min(new Date().getHours() + 1, 22);
      ini = `${pad(h)}:00`; fim = `${pad(h + 1)}:00`;
    }
    const ate = ev && ev.diaInteiro ? ymd(maisDias(p.fim, -1)) : ymd(d0);
    // categoria = agenda do Google. Nova: a última usada (ou a principal)
    const opcoes = AGENDAS.filter((a) => a.editavel);
    const ultima = localStorage.getItem("planner_ultima_agenda");
    const agendaSel = ev ? ev.agenda : (opcoes.find((a) => a.id === ultima) || opcoes.find((a) => a.principal) || opcoes[0] || {}).id;

    return A.modal(`
      <form class="pl-form ${ev && ev.diaInteiro ? "dia-todo" : ""}" id="pl-form" novalidate>
        <h2>${novo ? "Novo compromisso" : "Editar compromisso"}</h2>
        ${demo() ? `<p class="pequeno" style="margin:4px 0 0">Modo de exemplo: fica só neste navegador.</p>` : ""}
        <div class="grupo" style="margin-top:16px"><label for="pl-tit">O quê</label>
          <input class="campo" id="pl-tit" maxlength="300" value="${esc(ev ? ev.titulo : "")}" placeholder="Ex.: Gravar o reels da publi" autocomplete="off"></div>
        <div class="grupo"><label class="interruptor"><input type="checkbox" id="pl-todo" ${ev && ev.diaInteiro ? "checked" : ""}><span class="trilho"></span><span class="txt"><b>Dia todo</b></span></label></div>
        <div class="pl-form-linha">
          <div class="grupo"><label for="pl-data">Dia</label><input class="campo" type="date" id="pl-data" value="${ymd(d0)}"></div>
          <div class="grupo pl-so-hora"><label for="pl-ini">Começa</label><input class="campo" type="time" id="pl-ini" value="${ini}"></div>
          <div class="grupo pl-so-hora"><label for="pl-fim">Termina</label><input class="campo" type="time" id="pl-fim" value="${fim}"></div>
          <div class="grupo pl-so-dia"><label for="pl-ate">Até</label><input class="campo" type="date" id="pl-ate" value="${ate}"></div>
        </div>
        <div class="grupo"><label for="pl-local">Onde <span class="muted">(opcional)</span></label>
          <input class="campo" id="pl-local" maxlength="500" value="${esc(ev ? ev.local : "")}" placeholder="Endereço, loja, link da call..."></div>
        <div class="grupo"><label for="pl-desc">Anotações <span class="muted">(opcional)</span></label>
          <textarea class="campo" id="pl-desc" maxlength="5000">${esc(ev ? ev.descricao : "")}</textarea></div>
        ${opcoes.length ? `<div class="grupo"><span class="rotulo">Categoria</span>
          <div class="pl-categorias">${opcoes.map((a) => `
            <label class="pl-categoria" style="--cor:${esc(a.cor)}"><input type="radio" name="pl-agenda" value="${esc(a.id)}" ${a.id === agendaSel ? "checked" : ""}><span><i></i>${esc(a.nome)}</span></label>`).join("")}
          </div></div>` : ""}
        ${!novo && window.Tarefas ? `<div class="tf-bloco" id="pl-tarefas"></div>` : ""}
        <p class="erro-login" id="pl-erro" role="alert"></p>
        <div class="acoes">
          ${novo ? "" : `<button type="button" class="btn fantasma perigo" data-apagar style="margin-right:auto">Apagar</button>`}
          <button type="button" class="btn" data-acao="fim:cancelar">Cancelar</button>
          <button type="submit" class="btn primario" id="pl-salvar">Salvar</button>
        </div>
      </form>`, {
      aoAbrir: (el, fechar) => {
        const form = $("#pl-form", el);
        const erro = $("#pl-erro", el);
        if (novo) setTimeout(() => $("#pl-tit", el).focus(), 30);
        if (!novo && window.Tarefas) Tarefas.blocoLigado($("#pl-tarefas", el), ligadoDe(ev));
        $("#pl-todo", el).addEventListener("change", (e) => form.classList.toggle("dia-todo", e.target.checked));
        $("#pl-data", el).addEventListener("change", (e) => { if ($("#pl-ate", el).value < e.target.value) $("#pl-ate", el).value = e.target.value; });

        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          erro.textContent = "";
          const dados = {
            id: ev ? ev.id : undefined,
            titulo: $("#pl-tit", el).value.trim(),
            diaInteiro: $("#pl-todo", el).checked,
            data: $("#pl-data", el).value,
            dataFim: $("#pl-ate", el).value,
            inicio: $("#pl-ini", el).value,
            fim: $("#pl-fim", el).value,
            local: $("#pl-local", el).value.trim(),
            descricao: $("#pl-desc", el).value.trim(),
            agenda: (form.querySelector("input[name=pl-agenda]:checked") || {}).value || (ev && ev.agenda) || "",
            agendaOriginal: ev ? ev.agenda : undefined,
          };
          if (!dados.titulo) { erro.textContent = "Dê um nome pro compromisso."; $("#pl-tit", el).focus(); return; }
          if (!dados.data) { erro.textContent = "Escolha o dia."; return; }
          if (!dados.diaInteiro && (!dados.inicio || !dados.fim)) { erro.textContent = "Preencha o horário."; return; }
          const btn = $("#pl-salvar", el);
          btn.disabled = true; btn.textContent = "Salvando...";
          const r = await Agenda.salvar(dados);
          btn.disabled = false; btn.textContent = "Salvar";
          if (dados.agenda) localStorage.setItem("planner_ultima_agenda", dados.agenda);
          if (!r || r.erro) { erro.textContent = "Não deu pra salvar: " + ((r && r.erro) || "erro"); return; }
          A.toast(novo ? "Compromisso criado ✓" : "Compromisso atualizado ✓");
          fechar("salvo");
          if (novo && r.evento && window.Tarefas) setTimeout(() => Tarefas.sugerirLista(ligadoDe({ ...r.evento, agenda: r.evento.agenda || dados.agenda })), 250);
        });

        const bApagar = $("[data-apagar]", el);
        if (bApagar) bApagar.addEventListener("click", async () => {
          if (!(await A.confirmar("Apagar compromisso?", `"${ev.titulo}" sai da sua agenda (e do app do celular também).`, { sim: "Apagar", perigo: true }))) return;
          const r = await Agenda.apagar(ev);
          if (!r || r.erro) { erro.textContent = "Não deu pra apagar: " + ((r && r.erro) || "erro"); return; }
          A.toast("Compromisso apagado");
          fechar("apagado");
        });
      },
    });
  }

  /** Abre um compromisso: edita, ou só mostra se a agenda não deixa editar (ex.: Aniversários). */
  async function abrirEvento(ev) {
    if (editavel(ev)) return formEvento(ev);
    const a = agendaDe(ev.agenda);
    const p = periodo(ev);
    await A.modal(`
      <span class="pl-categoria-tag" style="--cor:${esc(corDe(ev))}"><i></i>${esc(a ? a.nome : "Agenda")}</span>
      <h2 style="margin-top:10px">${esc(ev.titulo)}</h2>
      <p class="sub">${diaLongo(p.ini)} · ${horario(ev, p.ini)}</p>
      ${ev.local ? `<p class="sub">📍 ${esc(ev.local)}</p>` : ""}
      ${ev.descricao ? `<p style="white-space:pre-wrap">${esc(ev.descricao)}</p>` : ""}
      <p class="pequeno">Essa agenda é só de leitura (o Google cria sozinho), então não dá pra editar por aqui.</p>
      <div class="acoes">${ev.link ? `<a class="btn" href="${esc(ev.link)}" target="_blank" rel="noopener">Abrir no Google</a>` : ""}<button class="btn primario" data-acao="fim:ok">Fechar</button></div>`);
    return null;
  }

  /** Aviso/CTA de conexão com o Google. */
  function htmlConexao(st, compacto) {
    if (st.demo) {
      return compacto ? "" : `<div class="aviso info"><span class="ico">i</span><div>Modo de exemplo: esses compromissos são de mentirinha e ficam só neste navegador. No painel no ar, aqui aparece a sua Google Agenda de verdade.</div></div>`;
    }
    if (st.reconectar) {
      return `
        <div class="pl-conectar ${compacto ? "compacto" : ""}">
          <div class="pl-conectar-ico">${ICONE_GOOGLE}</div>
          <div class="pl-conectar-txt"><b>Atualize a conexão com o Google</b><span>Agora o painel mostra todas as suas agendas (categorias). Conecte de novo uma vez pra liberar.</span></div>
          <button class="btn primario" data-conectar>Atualizar</button>
        </div>`;
    }
    if (st.erro && !st.desconectado) return `<div class="aviso amarelo"><span class="ico">!</span><div>Não deu pra falar com a agenda agora: ${esc(st.erro)}</div></div>`;
    if (st.configurado === false) {
      return `<div class="aviso amarelo"><span class="ico">!</span><div>A conexão com o Google ainda não foi configurada (faltam as chaves <b>GOOGLE_CLIENT_ID</b> e <b>GOOGLE_CLIENT_SECRET</b>). O passo a passo está no LEIA-ME, na seção <b>Google Agenda</b>.</div></div>`;
    }
    if (!st.conectado) {
      return `
        <div class="pl-conectar ${compacto ? "compacto" : ""}">
          <div class="pl-conectar-ico">${ICONE_GOOGLE}</div>
          <div class="pl-conectar-txt"><b>Conecte sua Google Agenda</b><span>Você vê, cria e edita compromissos por aqui, e tudo aparece no app do celular também.</span></div>
          <button class="btn primario" data-conectar>Conectar</button>
        </div>`;
    }
    return "";
  }
  const ICONE_GOOGLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="3" fill="#fff" stroke="#E0D6D1"/><path d="M3 8.5h18" stroke="#E0D6D1"/><rect x="7" y="2.5" width="2" height="4" rx="1" fill="#9A9093"/><rect x="15" y="2.5" width="2" height="4" rx="1" fill="#9A9093"/><text x="12" y="18.2" text-anchor="middle" font-size="8.5" font-weight="700" fill="#4285F4" font-family="Arial">31</text></svg>';

  async function conectarGoogle(btn) {
    if (btn) { btn.disabled = true; btn.textContent = "Abrindo o Google..."; }
    const u = new URL(location.href);
    u.searchParams.delete("google");
    u.hash = "#/planner/calendario";
    const r = await A.chamarFuncao("google-agenda", { acao: "conectar", voltar: u.toString() });
    if (r && r.url) { location.href = r.url; return; }
    if (btn) { btn.disabled = false; btn.textContent = "Conectar"; }
    A.toast("Não deu pra conectar: " + ((r && r.erro) || "erro"));
  }

  function ligarConexao(box, aoMudar) {
    box.addEventListener("click", async (e) => {
      const c = e.target.closest("[data-conectar]");
      if (c) return conectarGoogle(c);
      if (e.target.closest("[data-desconectar]")) {
        if (!(await A.confirmar("Desconectar a Google Agenda?", "Seus compromissos continuam no Google. O painel só para de mostrar e editar.", { sim: "Desconectar", perigo: true }))) return;
        const r = await A.chamarFuncao("google-agenda", { acao: "desconectar" });
        A.toast(r && r.ok ? "Agenda desconectada" : "Não deu pra desconectar: " + ((r && r.erro) || "erro"));
        if (aoMudar) aoMudar();
      }
    });
  }

  // ------------------------------------------------------------------
  // HOJE
  // ------------------------------------------------------------------
  const hojeEstado = { eventos: [], diaTodo: [], amanha: null, idx: 0, manual: false };

  function saudacao() {
    const h = new Date().getHours();
    return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  }

  const nomeDela = () => localStorage.getItem("painel_nome") || "Fernanda";
  const SETA = "→";

  function telaHoje(pag) {
    const hoje = new Date();
    const tile = (cor, href, nome, txt) => `<a class="pl-tile" style="--bg:var(--${cor})" href="${href}"><b>${nome}</b><span>${txt}</span><em>Abrir ${SETA}</em></a>`;
    pag.innerHTML = `
      ${A.avisoLocalHtml()}
      ${A.cabecalho({ sobre: diaLongo(hoje), titulo: `${saudacao()}, <em>${esc(nomeDela())}</em>`, acoes: `<button class="btn fantasma" data-arrumar title="Escolher a ordem dos blocos">Arrumar</button><button class="btn primario" data-novo>+ Compromisso</button>` })}
      <div class="pl-arrumando" id="pl-arrumando" hidden></div>
      <div id="pl-topo"></div>
      <div class="pl-kpis" data-bloco="numeros">
        <section class="pl-card pl-kpi" aria-label="Alcance dos últimos 7 dias">
          <span class="sobre">Alcance · 7 dias</span>
          <div id="kpi-alcance"><span class="pl-kpi-num">…</span></div>
        </section>
        <section class="pl-card pl-kpi" aria-label="Posts da semana">
          <div class="pl-kpi-topo"><span class="sobre">Posts da semana</span><button class="link-btn pequeno" data-meta>mudar meta</button></div>
          <div id="pl-metas"><span class="pl-kpi-num">…</span></div>
        </section>
        <section class="pl-card pl-kpi" aria-label="Automação nos últimos 7 dias">
          <span class="sobre">Automação · 7 dias</span>
          <div id="kpi-auto"><span class="pl-kpi-num">…</span></div>
        </section>
      </div>

      <div class="pl-grade"><div class="pl-coluna" id="pl-col-a"></div><div class="pl-coluna" id="pl-col-b"></div></div>
      <div id="pl-blocos" hidden>
        <section class="pl-card pl-hoje" data-bloco="dia" aria-label="Hoje">
          <div class="sec-tit"><span class="sobre">Agenda</span><h2 class="tit-serif">Seu <em>dia</em></h2></div>
          <div class="pl-hoje-corpo">
            <div class="pl-data">
              <span class="pl-data-semana">${SEMANA[hoje.getDay()].replace("-feira", "")}</span>
              <span class="pl-data-num">${hoje.getDate()}</span>
              <span class="pl-data-mes">${MESES[hoje.getMonth()]}</span>
            </div>
            <div class="pl-prox" id="pl-prox"><p class="muted">Carregando sua agenda...</p></div>
            <div class="pl-linha" id="pl-linha"></div>
          </div>
        </section>

        <section class="pl-card pl-atalhos" data-bloco="atalhos" aria-label="Atalhos">
          <div class="sec-tit"><span class="sobre">Atalhos</span><h2 class="tit-serif">Ir <em>direto</em></h2></div>
          <div class="pl-tiles">
            ${tile("pessego", "#/planner/calendario", "Calendário", "Sua agenda do mês")}
            ${tile("manteiga", "#/producao", "Kanban", "Quadro de conteúdos")}
            ${tile("salvia", "#/carrossel", "Carrossel Studio", "Monte um carrossel")}
            ${tile("rosinha", "#/roteiros", "Roteiros", "Escreva o próximo vídeo")}
          </div>
        </section>

        <section class="pl-card pl-alcance" data-bloco="alcance" aria-label="Alcance">
          <div class="pl-card-topo">
            <div class="sec-tit"><span class="sobre">Instagram</span><h2 class="tit-serif">Alcance dos <em>posts</em></h2></div>
            <div class="segmentos" role="group" aria-label="Período">
              ${[7, 30].map((d) => `<button type="button" data-dias="${d}" class="${d === diasAlcance() ? "ativo" : ""}">${d} dias</button>`).join("")}
            </div>
          </div>
          <div id="pl-alcance"><p class="muted">Carregando...</p></div>
        </section>

          <section class="pl-card pl-afazer" data-bloco="afazer" aria-label="Pra fazer">
            <div class="sec-tit"><span class="sobre">Tarefas</span><h2 class="tit-serif">Pra <em>fazer</em></h2></div>
            <div id="pl-afazer"><p class="muted">Carregando...</p></div>
          </section>
          <section class="pl-card pl-ideias" data-bloco="ideias" aria-label="O que gravar essa semana">
            <div class="sec-tit"><span class="sobre">Ideias</span><h2 class="tit-serif">O que <em>gravar</em></h2></div>
            <p class="pl-txt">Ideias a partir dos posts que mais deram certo e das perguntas que aparecem nos seus comentários.</p>
            <a class="pl-link" href="#/ideias">Ver ideias ${SETA}</a>
          </section>
          <section class="pl-card pl-producao" data-bloco="kanban" aria-label="Kanban">
            <div class="sec-tit"><span class="sobre">Kanban</span><h2 class="tit-serif">Quadro de <em>conteúdo</em></h2></div>
            <div id="pl-producao"><p class="muted">Carregando...</p></div>
          </section>
      </div>`;

    arrumarInicio();
    pag.onclick = aoClicarHoje;
    carregarAgendaHoje();
    carregarAlcance();
    carregarAutomacao();
    if (window.Tarefas) Tarefas.miniInicio($("#pl-afazer"));
    if (window.Producao) Producao.miniInicio($("#pl-producao"));
    clearInterval(relogio);
    relogio = setInterval(() => {
      if (!$("#pl-prox")) { clearInterval(relogio); return; }
      if (!hojeEstado.manual) desenharProx();
    }, 60_000);
  }

  // ------------------------------------------------------------------
  // Arrumar o Início: ordem dos blocos, uma pro computador e outra pro celular
  // ------------------------------------------------------------------
  const BLOCOS = { numeros: "Números", dia: "Seu dia", atalhos: "Atalhos", alcance: "Alcance dos posts", afazer: "Pra fazer", ideias: "O que gravar", kanban: "Kanban" };
  const LAYOUT_PADRAO = {
    pc: { a: ["dia", "atalhos", "alcance"], b: ["afazer", "ideias", "kanban"], topo: ["numeros"], ocultos: [] },
    cel: { lista: ["dia", "numeros", "afazer", "atalhos", "alcance", "ideias", "kanban"], ocultos: [] },
  };
  const ehCel = () => window.innerWidth < 760;
  let editandoInicio = false;
  function lerLayout() {
    let l; try { l = JSON.parse(localStorage.getItem("inicio_layout_v1")) || {}; } catch { l = {}; }
    const pc = { ...LAYOUT_PADRAO.pc, ...(l.pc || {}) }, cel = { ...LAYOUT_PADRAO.cel, ...(l.cel || {}) };
    // bloco novo (de uma versão futura) entra no fim
    const todosPc = [...pc.topo, ...pc.a, ...pc.b];
    Object.keys(BLOCOS).forEach((k) => { if (!todosPc.includes(k)) pc.b.push(k); if (!cel.lista.includes(k)) cel.lista.push(k); });
    return { pc, cel };
  }
  const gravarLayout = (l) => localStorage.setItem("inicio_layout_v1", JSON.stringify(l));

  /** Põe cada bloco no lugar (sem recarregar nada). */
  function arrumarInicio() {
    const a = $("#pl-col-a"), b = $("#pl-col-b"), topo = $("#pl-topo"), guarda = $("#pl-blocos");
    if (!a) return;
    const L = lerLayout(), cel = ehCel();
    const bloco = (k) => document.querySelector(`[data-bloco="${k}"]`);
    const ocultos = cel ? L.cel.ocultos : L.pc.ocultos;
    const por = (lista, onde) => lista.forEach((k) => { const el = bloco(k); if (!el) return; el.hidden = ocultos.includes(k) && !editandoInicio; el.classList.toggle("pl-oculto", ocultos.includes(k)); onde.appendChild(el); });
    if (cel) { por(L.cel.lista, a); }
    else { por(L.pc.topo, topo); por(L.pc.a, a); por(L.pc.b, b); }
    guarda.hidden = true;
    $(".pl-grade").classList.toggle("uma-coluna", cel || !b.children.length);
    document.querySelectorAll("[data-bloco]").forEach((el) => {
      let barra = el.querySelector(":scope > .pl-bloco-barra");
      if (!editandoInicio) { if (barra) barra.remove(); return; }
      if (!barra) { barra = document.createElement("div"); barra.className = "pl-bloco-barra"; el.prepend(barra); }
      const k = el.dataset.bloco, oculto = ocultos.includes(k);
      barra.innerHTML = `<span>${BLOCOS[k]}</span>
        <button type="button" data-bl="sobe" data-k="${k}" aria-label="Subir ${BLOCOS[k]}" title="Subir">↑</button>
        <button type="button" data-bl="desce" data-k="${k}" aria-label="Descer ${BLOCOS[k]}" title="Descer">↓</button>
        ${cel ? "" : `<button type="button" data-bl="lado" data-k="${k}" aria-label="Mudar ${BLOCOS[k]} de lado" title="Mudar de coluna">⇄</button>`}
        <button type="button" data-bl="ver" data-k="${k}" aria-pressed="${!oculto}" title="${oculto ? "Mostrar" : "Esconder"}">${oculto ? "Mostrar" : "Esconder"}</button>`;
    });
    const aviso = $("#pl-arrumando");
    aviso.hidden = !editandoInicio;
    if (editandoInicio) aviso.innerHTML = `<div><b>Arrumando o Início do ${cel ? "celular" : "computador"}.</b> Use as setinhas pra mudar a ordem${cel ? "" : " e ⇄ pra trocar de coluna"}. O ${cel ? "computador" : "celular"} tem a arrumação dele.</div><button type="button" class="btn pequeno" data-bl="padrao">Voltar ao padrão</button><button type="button" class="btn primario pequeno" data-arrumar>Pronto</button>`;
    const bt = document.querySelector(".cabecalho [data-arrumar]");
    if (bt) bt.textContent = editandoInicio ? "Pronto" : "Arrumar";
  }

  function mexerBloco(acao, k) {
    const L = lerLayout(), cel = ehCel();
    if (acao === "padrao") { if (cel) L.cel = { ...LAYOUT_PADRAO.cel, lista: [...LAYOUT_PADRAO.cel.lista], ocultos: [] }; else L.pc = JSON.parse(JSON.stringify(LAYOUT_PADRAO.pc)); }
    else if (acao === "ver") {
      const o = cel ? L.cel.ocultos : L.pc.ocultos, i = o.indexOf(k);
      i >= 0 ? o.splice(i, 1) : o.push(k);
    } else if (cel) {
      const l = L.cel.lista, i = l.indexOf(k), j = acao === "sobe" ? i - 1 : i + 1;
      if (j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]];
    } else {
      const col = ["topo", "a", "b"].find((c) => L.pc[c].includes(k)), l = L.pc[col], i = l.indexOf(k);
      if (acao === "lado") { l.splice(i, 1); (col === "a" ? L.pc.b : L.pc.a).unshift(k); }
      else {
        const j = acao === "sobe" ? i - 1 : i + 1;
        if (j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]];
        else if (acao === "sobe" && col !== "topo" && i === 0) { l.splice(i, 1); L.pc.topo.push(k); }      // sobe pro topo (largura toda)
        else if (acao === "desce" && col === "topo" && i === l.length - 1) { l.splice(i, 1); L.pc.a.unshift(k); }
      }
    }
    gravarLayout(L);
    arrumarInicio();
  }
  let larguraAntes = ehCel();
  window.addEventListener("resize", () => { if (ehCel() !== larguraAntes) { larguraAntes = ehCel(); if (A) arrumarInicio(); } });

  /** Barrinhas do cartão de número (a última fica em rosa forte). */
  function miniBarras(valores) {
    if (!valores.length) return "";
    const max = Math.max(1, ...valores);
    return `<div class="pl-mini-barras" aria-hidden="true">${valores.map((v, k) => `<i class="${k === valores.length - 1 ? "ult" : ""}" style="height:${Math.max(10, Math.round((v / max) * 100))}%"></i>`).join("")}</div>`;
  }

  function desenharKpiAlcance(serie) {
    const box = $("#kpi-alcance");
    if (!box) return;
    if (!serie || !serie.length) { box.innerHTML = `<span class="pl-kpi-num">—</span><p class="pequeno">Conecte o Instagram pra ver.</p>`; return; }
    const ult = serie.slice(-7), ant = serie.slice(-14, -7);
    const soma = (l) => l.reduce((t, x) => t + (x.valor || 0), 0);
    const agora = soma(ult), antes = soma(ant);
    const pct = ant.length === 7 && antes > 0 ? Math.round(((agora - antes) / antes) * 100) : null;
    box.innerHTML = `
      <span class="pl-kpi-num">${numCurto(agora)}</span>
      ${pct === null ? `<span class="pl-pilula">contas alcançadas</span>` : `<span class="pl-pilula ${pct < 0 ? "baixa" : ""}">${pct >= 0 ? "+" : ""}${pct}% vs semana anterior</span>`}
      ${miniBarras(ult.map((x) => x.valor || 0))}`;
  }

  async function carregarAutomacao() {
    const box = $("#kpi-auto");
    if (!box) return;
    const desde = A.seteDiasAtras();
    const [dms, leads, ativas] = await Promise.all([
      A.contar("ig_deliveries", (q) => q.eq("status", "ok").in("canal", ["private_reply", "dm"]).in("tipo", ["flow", "link", "recado"]).gte("ts", desde)),
      A.contar("ig_leads"),
      A.contar("ig_automations", (q) => q.eq("active", true)),
    ]);
    if (!box.isConnected) return;
    box.innerHTML = `
      <span class="pl-kpi-num">${A.fmt(dms)}</span>
      <span class="pl-pilula">DMs enviadas</span>
      <p class="pl-kpi-rodape">${A.fmt(leads)} lead${leads === 1 ? "" : "s"} no total · ${A.fmt(ativas)} automaç${ativas === 1 ? "ão ligada" : "ões ligadas"}</p>
      <a class="pl-link" href="#/instagram/automacoes">Ver automações ${SETA}</a>`;
  }

  async function aoClicarHoje(e) {
    const pag = e.currentTarget;
    if (e.target.closest("[data-arrumar]")) { editandoInicio = !editandoInicio; arrumarInicio(); if (editandoInicio) window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    const bl = e.target.closest("[data-bl]");
    if (bl) { mexerBloco(bl.dataset.bl, bl.dataset.k); return; }
    if (editandoInicio && e.target.closest("[data-bloco] a, [data-bloco] button")) { e.preventDefault(); return; } // arrumando: não navega
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      const max = maxIdx();
      hojeEstado.idx = Math.max(0, Math.min(max, hojeEstado.idx + Number(nav.dataset.nav)));
      hojeEstado.manual = true;
      return desenharProx();
    }
    if (e.target.closest("[data-voltar-agora]")) { hojeEstado.manual = false; return desenharProx(); }
    const evBtn = e.target.closest("[data-ev]");
    if (evBtn) {
      const ev = [...hojeEstado.eventos, ...hojeEstado.diaTodo, hojeEstado.amanha].find((x) => x && uid(x) === evBtn.dataset.ev);
      if (ev && (await abrirEvento(ev))) carregarAgendaHoje();
      return;
    }
    if (e.target.closest("[data-novo]")) { if (await formEvento(null)) carregarAgendaHoje(); return; }
    const d = e.target.closest("[data-dias]");
    if (d) {
      localStorage.setItem("planner_dias", d.dataset.dias);
      $$("[data-dias]", pag).forEach((b) => b.classList.toggle("ativo", b === d));
      return carregarAlcance();
    }
    if (e.target.closest("[data-meta]")) return mudarMeta();
  }

  async function carregarAgendaHoje() {
    const box = $("#pl-prox");
    if (!box) return;
    const st = await Agenda.status();
    if (!box.isConnected) return;
    if (!st || !st.conectado) {
      box.innerHTML = htmlConexao(st || {}, true) || `<p class="muted">Agenda indisponível.</p>`;
      ligarConexaoUmaVez(box, carregarAgendaHoje);
      return;
    }
    const ra = await Agenda.agendas();
    const de = dia0(new Date());
    const r = ra.erro ? ra : await Agenda.eventos(de, maisDias(de, 2));
    if (!box.isConnected) return;
    if (!r || r.erro) {
      box.innerHTML = r && r.reconectar ? htmlConexao({ reconectar: true }, true) : r && r.desconectado ? htmlConexao({ configurado: true, conectado: false }, true) : `<div class="aviso amarelo"><span class="ico">!</span><div>Não deu pra ler a agenda: ${esc((r && r.erro) || "erro")}</div></div>`;
      ligarConexaoUmaVez(box, carregarAgendaHoje);
      return;
    }
    // lembretes de tarefa ("✅ ...") já aparecem no "Pra fazer", então não repetem aqui
    const lista = ordenar(visiveis(r.eventos || []).filter((ev) => !/^✅/.test(ev.titulo || "")));
    const doDia = lista.filter((ev) => tocaODia(ev, de));
    hojeEstado.eventos = doDia.filter((ev) => !ev.diaInteiro);
    hojeEstado.diaTodo = doDia.filter((ev) => ev.diaInteiro);
    hojeEstado.amanha = lista.find((ev) => !ev.diaInteiro && !tocaODia(ev, de) && tocaODia(ev, maisDias(de, 1))) || null;
    hojeEstado.manual = false;
    desenharProx();
  }
  function ligarConexaoUmaVez(box, aoMudar) {
    if (box.dataset.ligado) return;
    box.dataset.ligado = "1";
    ligarConexao(box, aoMudar);
  }

  /** Índice do próximo compromisso (ou -1 se o dia já acabou). */
  const idxAgora = () => hojeEstado.eventos.findIndex((ev) => periodo(ev).fim > new Date());
  // depois do último compromisso existe a "tela" de fim do dia (quando ele já acabou)
  const maxIdx = () => (idxAgora() === -1 ? hojeEstado.eventos.length : hojeEstado.eventos.length - 1);

  function desenharProx() {
    const box = $("#pl-prox");
    if (!box) return;
    const l = hojeEstado.eventos;
    const agora = new Date();
    if (!hojeEstado.manual) { const i = idxAgora(); hojeEstado.idx = i === -1 ? l.length : i; }
    const i = hojeEstado.idx;
    const ev = l[i];

    const diaTodo = hojeEstado.diaTodo.length
      ? `<div class="pl-dia-todo">${hojeEstado.diaTodo.map((x) => `<button class="pl-tag-ev" data-ev="${esc(uid(x))}" style="--cor:${corDe(x)}">${esc(x.titulo)}</button>`).join("")}</div>`
      : "";
    const amanha = hojeEstado.amanha
      ? `<button class="pl-amanha" data-ev="${esc(uid(hojeEstado.amanha))}"><span>Amanhã</span> ${hm(periodo(hojeEstado.amanha).ini)} · ${esc(hojeEstado.amanha.titulo)}</button>`
      : "";
    const acoes = `
      <div class="pl-prox-acoes">
        <button class="btn primario pequeno" data-novo>+ Compromisso</button>
        <a class="btn pequeno" href="#/planner/calendario">Ver calendário</a>
      </div>`;

    if (!l.length) {
      desenharLinha(null);
      box.innerHTML = `
        <span class="rotulo">Hoje</span>
        ${diaTodo}
        <div class="pl-livre"><b>Dia livre por aqui 🌿</b><span>Nenhum compromisso com horário hoje.</span></div>
        ${amanha}${acoes}`;
      return;
    }

    let rotulo, corpo;
    if (!ev) {
      rotulo = "Hoje";
      corpo = `<div class="pl-livre"><b>Nada mais por hoje ✨</b><span>Você passou por ${l.length} compromisso${l.length > 1 ? "s" : ""}.</span></div>${amanha}`;
    } else {
      const p = periodo(ev);
      rotulo = p.ini <= agora && p.fim > agora ? "Acontecendo agora" : p.fim <= agora ? "Já passou" : i === idxAgora() ? "Próximo compromisso" : "Mais tarde";
      corpo = `
        <button class="pl-ev" data-ev="${esc(uid(ev))}" style="--cor:${corDe(ev)}" title="Abrir compromisso">
          <span class="pl-ev-hora">${horario(ev, agora)}</span>
          <b class="pl-ev-tit">${esc(ev.titulo)}</b>
          ${ev.local ? `<span class="pl-ev-local">📍 ${esc(ev.local)}</span>` : ""}
        </button>`;
    }
    desenharLinha(ev);
    const pos = ev ? `${i + 1} de ${l.length} hoje` : `${l.length} hoje`;
    box.innerHTML = `
      <div class="pl-prox-topo">
        <span class="rotulo ${rotulo === "Acontecendo agora" ? "pl-ao-vivo" : ""}">${rotulo}</span>
        <div class="pl-nav">
          ${hojeEstado.manual ? `<button class="btn fantasma pequeno" data-voltar-agora>Agora</button>` : ""}
          <button class="pl-seta" data-nav="-1" aria-label="Compromisso anterior" ${i <= 0 ? "disabled" : ""}>‹</button>
          <span class="pl-pos">${pos}</span>
          <button class="pl-seta" data-nav="1" aria-label="Próximo compromisso" ${i >= maxIdx() ? "disabled" : ""}>›</button>
        </div>
      </div>
      ${diaTodo}${corpo}${acoes}`;
  }

  /** Todos os compromissos de hoje, em lista (o que está em destaque fica marcado). */
  function desenharLinha(atual) {
    const box = $("#pl-linha");
    if (!box) return;
    const l = hojeEstado.eventos;
    if (l.length < 2) { box.innerHTML = ""; return; }
    const agora = new Date();
    box.innerHTML = `
      <span class="rotulo">Agenda de hoje</span>
      ${l.map((ev) => {
        const p = periodo(ev);
        const cls = [ev === atual && "atual", p.fim <= agora && "passou"].filter(Boolean).join(" ");
        return `<button class="pl-linha-ev ${cls}" data-ev="${esc(uid(ev))}" style="--cor:${corDe(ev)}">
          <span class="pl-linha-hora">${mesmoDia(p.ini, agora) ? hm(p.ini) : "antes"}</span><i></i><span class="pl-linha-tit">${esc(ev.titulo)}</span></button>`;
      }).join("")}`;
  }

  // ---------- Alcance ----------
  const diasAlcance = () => (localStorage.getItem("planner_dias") === "7" ? 7 : 30);

  function alcanceDemo(dias) {
    const serie = [], hoje = dia0(new Date());
    for (let k = dias - 1; k >= 0; k--) {
      const d = maisDias(hoje, -k);
      const v = Math.round(9000 + 7000 * Math.sin(k / 2.3) ** 2 + (k % 5 === 0 ? 22000 : 0) + (k * 37) % 4000);
      serie.push({ dia: ymd(d), valor: v });
    }
    const tipos = ["Reels", "Carrossel", "Reels", "Foto", "Reels", "Carrossel", "Reels"];
    const legendas = ["Diário de obra: o piso chegou!", "5 lugares pra conhecer em BH", "Compras do mês do casal", "Look do dia", "Minha rotina de skincare", "Organizando a cozinha", "Unboxing da publi"];
    const posts = tipos.map((t, k) => ({ id: "p" + k, tipo: t, legenda: legendas[k], miniatura: "", link: "", data: maisDias(hoje, -k * Math.max(1, Math.floor(dias / 8))).toISOString(), alcance: Math.round(60000 / (k + 1.4) + (k % 2) * 5000) }))
      .filter((p) => new Date(p.data) >= maisDias(hoje, -dias));
    return { conectado: true, demo: true, dias, serie, total: Math.round(serie.reduce((s, x) => s + x.valor, 0) * 0.7), posts };
  }

  async function carregarAlcance() {
    const box = $("#pl-alcance");
    if (!box) return;
    const dias = diasAlcance();
    box.innerHTML = `<p class="muted">Carregando...</p>`;
    const d = demo() ? alcanceDemo(dias) : await A.chamarFuncao("ig-insights", { modo: "alcance", dias });
    if (!box.isConnected || dias !== diasAlcance()) return;
    if (!d || d.erro || !d.conectado) {
      box.innerHTML = `<div class="pl-vazio-mini"><span class="pl-emoji">📊</span><p>${esc(d && d.erro && d.erro !== "sem_supabase" ? "Ainda não deu pra ler o Instagram: " + d.erro : "Conecte o Instagram (veja o LEIA-ME) pra ver o alcance aqui.")}</p></div>`;
      desenharMetas(null);
      desenharKpiAlcance(null);
      return;
    }
    // a função antiga (antes de publicar a nova) devolve só "alcance" de 15 dias
    const serie = d.serie || d.alcance || [];
    const total = typeof d.total === "number" ? d.total : serie.reduce((s, x) => s + (x.valor || 0), 0);
    const posts = (d.posts || []).filter((p) => typeof p.alcance === "number");
    const top = posts.slice().sort((a, b) => b.alcance - a.alcance).slice(0, 5);
    const maxP = Math.max(1, ...top.map((p) => p.alcance));
    const dataBR = (iso) => { const x = new Date(iso); return `${pad(x.getDate())}/${pad(x.getMonth() + 1)}`; };

    box.innerHTML = `
      ${d.demo ? `<p class="pequeno pl-demo">Números de exemplo (modo de teste)</p>` : ""}
      <div class="pl-alcance-num">
        <span class="pl-grande">${A.fmt(total)}</span>
        <span class="pequeno">contas alcançadas nos últimos ${dias} dias${d.posts ? ` · ${d.posts.length} publicaç${d.posts.length === 1 ? "ão" : "ões"}` : ""}</span>
      </div>
      ${A.graficoBarras(serie, "contas alcançadas")}
      ${top.length ? `
        <div class="pl-posts">
          <div class="rotulo">Publicações que mais alcançaram</div>
          ${top.map((p, k) => `
            <${p.link ? `a href="${esc(p.link)}" target="_blank" rel="noopener"` : "div"} class="pl-post">
              <span class="pl-post-mini" style="--tom:${TONS[k % TONS.length]}">${p.miniatura ? `<img src="${esc(p.miniatura)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc(p.tipo.slice(0, 1))}</span>
              <span class="pl-post-info">
                <span class="pl-post-tit"><b>${esc(p.tipo)}</b> · ${dataBR(p.data)}${p.legenda ? ` · ${esc(p.legenda)}` : ""}</span>
                <span class="pl-barra"><i style="width:${Math.max(4, Math.round((p.alcance / maxP) * 100))}%;background:${TONS[k % TONS.length]}"></i></span>
              </span>
              <span class="pl-post-num">${numCurto(p.alcance)}</span>
            </${p.link ? "a" : "div"}>`).join("")}
        </div>` : ""}`;
    A.ativarGraficos(box);
    desenharMetas(d.posts || null);
    desenharKpiAlcance(serie);
  }

  // ---------- Metas ----------
  const metaIG = () => Math.max(1, Number(localStorage.getItem("planner_meta_ig")) || 5);

  function desenharMetas(posts) {
    const box = $("#pl-metas");
    if (!box) return;
    if (!posts) { box.innerHTML = `<span class="pl-kpi-num">—</span><p class="pequeno">Aparece quando o Instagram estiver conectado.</p>`; return; }
    const meta = metaIG();
    const feitos = posts.filter((p) => new Date(p.data) >= inicioSemana()).length;
    const pct = Math.min(1, feitos / meta);
    const falta = Math.max(0, meta - feitos);
    box.innerHTML = `
      <span class="pl-kpi-num">${feitos}<small> de ${meta}</small></span>
      <span class="pl-pilula ${falta ? "" : "ok"}">${falta ? `faltam ${falta}` : "meta batida! 🎉"}</span>
      <div class="pl-progresso" role="img" aria-label="${feitos} de ${meta} posts"><i style="width:${Math.round(pct * 100)}%"></i></div>
      <p class="pl-kpi-rodape">Posts no Instagram desde segunda.</p>`;
  }

  async function mudarMeta() {
    let valor = metaIG();
    const r = await A.modal(`
      <h2>Meta de posts por semana</h2>
      <p class="sub" style="margin-top:6px">Quantos posts no Instagram você quer fazer por semana?</p>
      <div class="grupo" style="margin-top:14px"><input class="campo" type="number" id="pl-meta-n" min="1" max="50" value="${valor}" style="max-width:120px"></div>
      <div class="acoes"><button class="btn" data-acao="fim:cancelar">Cancelar</button><button class="btn primario" data-acao="fim:ok">Salvar</button></div>`, {
      aoAbrir: (el, fechar) => {
        const i = $("#pl-meta-n", el);
        i.focus(); i.select();
        i.addEventListener("input", () => { valor = i.value; });
        i.addEventListener("keydown", (e) => { if (e.key === "Enter") { valor = i.value; fechar("ok"); } });
      },
    });
    const n = Math.round(Number(valor));
    if (r === "ok" && n >= 1 && n <= 50) { localStorage.setItem("planner_meta_ig", String(n)); carregarAlcance(); }
  }

  // ------------------------------------------------------------------
  // CALENDÁRIO
  // ------------------------------------------------------------------
  const cal = { mes: null, sel: null, eventos: [], st: null, modo: localStorage.getItem("cal_modo") === "mes" ? "mes" : "semana" };
  const domingoDe = (d) => maisDias(dia0(d), -d.getDay()); // a semana começa no domingo, igual à Google Agenda
  const ALTURA_HORA = 48; // px por hora na visão da semana
  /** No celular a semana começa às 5h (madrugada some, os compromissos ficam mais pra cima). */
  const horaIni = () => (matchMedia("(max-width: 760px)").matches ? 5 : 0);

  async function telaCalendario(pag) {
    const hoje = dia0(new Date());
    cal.mes = cal.mes || new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    cal.sel = cal.sel || hoje;
    cal.eventos = [];
    pag.innerHTML = `
      ${A.avisoLocalHtml()}
      ${A.cabecalho({ sobre: "Planejar", titulo: "Sua <em>agenda</em>", sub: "O que você muda aqui muda no app do celular também.", acoes: `<button class="btn primario" data-novo>+ Novo compromisso</button>` })}
      <div id="pl-conexao"></div>
      <div class="pl-legenda" id="pl-legenda"></div>
      <div class="pl-cal-layout">
        <section class="pl-card pl-cal">
          <div class="pl-cal-topo">
            <h2 id="pl-mes-tit"></h2>
            <div class="pl-cal-nav">
              <div class="segmentos pl-modo" role="group" aria-label="Ver por">
                <button type="button" data-modo="semana">Semana</button><button type="button" data-modo="mes">Mês</button>
              </div>
              <button class="btn pequeno" data-hoje>Hoje</button>
              <button class="pl-seta" data-mes="-1" aria-label="Anterior">‹</button>
              <button class="pl-seta" data-mes="1" aria-label="Próximo">›</button>
            </div>
          </div>
          <div id="pl-vista-mes">
            <div class="pl-cal-semana">${SEMANA_CURTA.map((s) => `<span>${s}</span>`).join("")}</div>
            <div class="pl-cal-grade" id="pl-grade"></div>
          </div>
          <div id="pl-vista-semana" class="pl-sem"></div>
        </section>
        <section class="pl-card pl-dia" id="pl-dia" aria-live="polite"></section>
      </div>
      <p class="pequeno pl-conectado" id="pl-conectado"></p>`;

    ligarConexao($("#pl-conexao"), () => telaCalendario(pag));
    ligarConexao($("#pl-conectado"), () => telaCalendario(pag));
    pag.onclick = async (e) => {
      const mo = e.target.closest("[data-modo]");
      if (mo) {
        if (mo.dataset.modo === cal.modo) return;
        cal.modo = mo.dataset.modo;
        localStorage.setItem("cal_modo", cal.modo);
        cal.mes = new Date(cal.sel.getFullYear(), cal.sel.getMonth(), 1);
        aplicarModo();
        return carregarMes();
      }
      const m = e.target.closest("[data-mes]");
      if (m) {
        if (cal.modo === "semana") {
          cal.sel = maisDias(domingoDe(cal.sel), 7 * Number(m.dataset.mes));
          cal.mes = new Date(cal.sel.getFullYear(), cal.sel.getMonth(), 1);
        } else cal.mes = new Date(cal.mes.getFullYear(), cal.mes.getMonth() + Number(m.dataset.mes), 1);
        return carregarMes();
      }
      const slot = e.target.closest("[data-slot]");
      if (slot && !e.target.closest("[data-ev]")) {
        if (cal.st && !cal.st.conectado) { A.toast("Conecte a Google Agenda primeiro"); return; }
        const r = slot.getBoundingClientRect();
        const hora = Math.max(0, Math.min(23, horaIni() + Math.floor((e.clientY - r.top) / ALTURA_HORA)));
        if (await formEvento(null, deYmd(slot.dataset.slot), hora)) carregarMes();
        return;
      }
      if (e.target.closest("[data-hoje]")) {
        const h = dia0(new Date());
        cal.sel = h;
        if (cal.modo === "semana") { cal.mes = new Date(h.getFullYear(), h.getMonth(), 1); await carregarMes(); rolarProAgora(); return; }
        const mudou = cal.mes.getMonth() !== h.getMonth() || cal.mes.getFullYear() !== h.getFullYear();
        cal.mes = new Date(h.getFullYear(), h.getMonth(), 1);
        return mudou ? carregarMes() : (desenharGrade(), desenharDia());
      }
      const ds = e.target.closest("[data-dia-sem]");
      if (ds) {
        cal.sel = deYmd(ds.dataset.diaSem);
        cal.modo = "mes"; localStorage.setItem("cal_modo", "mes");
        cal.mes = new Date(cal.sel.getFullYear(), cal.sel.getMonth(), 1);
        aplicarModo();
        return carregarMes();
      }
      const cel = e.target.closest("[data-dia]");
      if (cel) {
        cal.sel = deYmd(cel.dataset.dia);
        if (cal.sel.getMonth() !== cal.mes.getMonth()) { cal.mes = new Date(cal.sel.getFullYear(), cal.sel.getMonth(), 1); return carregarMes(); }
        desenharGrade(); desenharDia();
        if (window.innerWidth < 760) $("#pl-dia").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const evb = e.target.closest("[data-ev]");
      if (evb) {
        const ev = cal.eventos.find((x) => uid(x) === evb.dataset.ev);
        if (ev && (await abrirEvento(ev))) carregarMes();
        return;
      }
      const lg = e.target.closest("[data-legenda]");
      if (lg) {
        const id = lg.dataset.legenda;
        ocultas.has(id) ? ocultas.delete(id) : ocultas.add(id);
        localStorage.setItem("planner_ocultas", JSON.stringify([...ocultas]));
        desenharLegenda(); desenharGrade(); desenharDia();
        return;
      }
      if (e.target.closest("[data-novo]")) {
        if (cal.st && !cal.st.conectado) { A.toast("Conecte a Google Agenda primeiro"); return; }
        const noDia = e.target.closest("[data-novo-dia]");
        if (await formEvento(null, noDia ? cal.sel : undefined)) carregarMes();
      }
    };

    aplicarModo();
    desenharGrade(); desenharDia();
    cal.st = await Agenda.status();
    if (!$("#pl-grade")) return;
    $("#pl-conexao").innerHTML = htmlConexao(cal.st || {}, false);
    if (cal.st && cal.st.conectado) {
      const ra = await Agenda.agendas();
      if (ra.reconectar) { $("#pl-conexao").innerHTML = htmlConexao({ reconectar: true }, false); cal.st = { ...cal.st, conectado: false }; desenharDia(); return; }
      desenharLegenda();
      if (!cal.st.demo && cal.st.email) $("#pl-conectado").innerHTML = `Conectado como <b>${esc(cal.st.email)}</b> · <button class="link-btn" data-desconectar>Desconectar</button>`;
      carregarMes();
    }
  }

  /** Legenda das categorias: toca pra esconder/mostrar. */
  function desenharLegenda() {
    const box = $("#pl-legenda");
    if (!box) return;
    box.innerHTML = AGENDAS.length < 2 ? "" : AGENDAS.map((a) => `
      <button class="pl-leg ${ocultas.has(a.id) ? "off" : ""}" data-legenda="${esc(a.id)}" style="--cor:${esc(a.cor)}" aria-pressed="${!ocultas.has(a.id)}" title="${ocultas.has(a.id) ? "Mostrar" : "Esconder"}${a.principal ? " · agenda principal" : ""}">
        <i></i>${esc(a.nome)}${a.principal ? ' <small>principal</small>' : ""}</button>`).join("");
  }

  /** Semana ou mês: troca o que aparece e destaca o botão. */
  function aplicarModo() {
    const sem = cal.modo === "semana";
    $$("[data-modo]").forEach((b) => { b.classList.toggle("ativo", b.dataset.modo === cal.modo); b.setAttribute("aria-pressed", String(b.dataset.modo === cal.modo)); });
    const vm = $("#pl-vista-mes"), vs = $("#pl-vista-semana");
    if (vm) vm.hidden = sem;
    if (vs) vs.hidden = !sem;
    const lay = $(".pl-cal-layout");
    if (lay) lay.classList.toggle("semana", sem);
    const dia = $("#pl-dia");
    if (dia) dia.hidden = sem;
    $$("[data-mes]").forEach((b) => b.setAttribute("aria-label", (b.dataset.mes === "-1" ? "Anterior" : "Próxima") + (sem ? " semana" : " mês")));
  }

  /** O que carregar da agenda: a semana ou as semanas do mês. */
  function faixa() {
    if (cal.modo === "semana") { const ini = domingoDe(cal.sel); return { ini, fim: maisDias(ini, 7) }; }
    return faixaDoMes();
  }

  function faixaDoMes() {
    const prim = cal.mes;
    const ini = maisDias(prim, -prim.getDay());
    const diasNoMes = new Date(prim.getFullYear(), prim.getMonth() + 1, 0).getDate();
    const semanas = Math.ceil((prim.getDay() + diasNoMes) / 7);
    return { ini, fim: maisDias(ini, semanas * 7), semanas };
  }

  async function carregarMes() {
    desenharGrade();
    if (!cal.st || !cal.st.conectado) return;
    const { ini, fim } = faixa();
    const pedido = cal.modo + ymd(ini);
    $("#pl-grade").classList.add("carregando");
    const r = await Agenda.eventos(ini, fim);
    const grade = $("#pl-grade");
    if (!grade || pedido !== cal.modo + ymd(faixa().ini)) return; // trocou de mês/semana no meio
    grade.classList.remove("carregando");
    if (!r || r.erro) {
      if (r && r.desconectado) { cal.st = { configurado: true, conectado: false }; $("#pl-conexao").innerHTML = htmlConexao(cal.st, false); $("#pl-conectado").innerHTML = ""; }
      else A.toast("Não deu pra ler a agenda: " + ((r && r.erro) || "erro"));
      cal.eventos = [];
    } else cal.eventos = ordenar(r.eventos || []);
    if (r && r.reconectar) { $("#pl-conexao").innerHTML = htmlConexao({ reconectar: true }, false); }
    desenharGrade(); desenharDia();
  }

  function desenharGrade() {
    const grade = $("#pl-grade");
    if (!grade) return;
    if (cal.modo === "semana") return desenharSemana();
    $("#pl-mes-tit").textContent = `${MESES[cal.mes.getMonth()]} ${cal.mes.getFullYear()}`;
    const { ini, semanas } = faixaDoMes();
    const hoje = dia0(new Date());
    let html = "";
    for (let k = 0; k < semanas * 7; k++) {
      const d = maisDias(ini, k);
      const evs = visiveis(cal.eventos).filter((ev) => tocaODia(ev, d));
      const cls = [d.getMonth() !== cal.mes.getMonth() && "fora", mesmoDia(d, hoje) && "hoje", mesmoDia(d, cal.sel) && "sel", d < hoje && "passou"].filter(Boolean).join(" ");
      html += `
        <button class="pl-cel ${cls}" data-dia="${ymd(d)}" aria-label="${diaLongo(d)}${evs.length ? `, ${evs.length} compromisso${evs.length > 1 ? "s" : ""}` : ""}">
          <span class="pl-cel-num">${d.getDate()}</span>
          <span class="pl-cel-evs">${evs.slice(0, 3).map((ev) => `<span class="pl-chip" style="--cor:${corDe(ev)}">${ev.diaInteiro ? "" : `<em>${hm(periodo(ev).ini)}</em> `}${esc(ev.titulo)}</span>`).join("")}${evs.length > 3 ? `<span class="pl-mais">+${evs.length - 3}</span>` : ""}</span>
          <span class="pl-cel-pontos">${evs.slice(0, 4).map((ev) => `<i style="background:${corDe(ev)}"></i>`).join("")}</span>
        </button>`;
    }
    grade.innerHTML = html;
  }

  // ------------------------------------------------------------------
  // Visão da semana (estilo Google Agenda: dias lado a lado, horas na esquerda)
  // ------------------------------------------------------------------
  /** Distribui os compromissos que se cruzam lado a lado (colunas). */
  function arrumarColunas(evs) {
    const itens = evs.map((ev) => ({ ev, ini: periodo(ev).ini.getTime(), fim: Math.max(periodo(ev).fim.getTime(), periodo(ev).ini.getTime() + 20 * 60e3) }))
      .sort((a, b) => a.ini - b.ini || b.fim - a.fim);
    let grupo = [], fimGrupo = 0;
    const fechar = () => { const n = Math.max(...grupo.map((x) => x.col)) + 1; grupo.forEach((x) => (x.cols = n)); grupo = []; };
    for (const it of itens) {
      if (grupo.length && it.ini >= fimGrupo) fechar(), (fimGrupo = 0);
      const usadas = new Set(grupo.filter((x) => x.fim > it.ini).map((x) => x.col));
      it.col = 0; while (usadas.has(it.col)) it.col++;
      grupo.push(it); fimGrupo = Math.max(fimGrupo, it.fim);
    }
    if (grupo.length) fechar();
    return itens;
  }

  function desenharSemana() {
    const box = $("#pl-vista-semana");
    if (!box) return;
    const ini = domingoDe(cal.sel);
    const dias = Array.from({ length: 7 }, (_, i) => maisDias(ini, i));
    const fim = dias[6];
    $("#pl-mes-tit").textContent = ini.getMonth() === fim.getMonth()
      ? `${MESES[ini.getMonth()]} ${ini.getFullYear()}`
      : `${MESES[ini.getMonth()].slice(0, 3)} – ${MESES[fim.getMonth()].slice(0, 3)} ${fim.getFullYear()}`;
    const hoje = dia0(new Date());
    const evs = visiveis(cal.eventos);
    const rolagemAntes = box.querySelector(".pl-sem-corpo") ? box.querySelector(".pl-sem-corpo").scrollTop : null;
    const todoDia = dias.map((d) => evs.filter((ev) => ev.diaInteiro && tocaODia(ev, d)));
    const temTodoDia = todoDia.some((l) => l.length);
    const agora = new Date();
    const hi = horaIni(), nHoras = 24 - hi;
    box.innerHTML = `
      <div class="pl-sem-cab">
        <span class="pl-sem-gutter"></span>
        ${dias.map((d) => `<button type="button" class="pl-sem-dia ${mesmoDia(d, hoje) ? "hoje" : ""} ${d < hoje ? "passou" : ""}" data-dia-sem="${ymd(d)}" aria-label="${diaLongo(d)}"><small>${SEMANA_CURTA[d.getDay()].slice(0, 1).toUpperCase()}</small><b>${d.getDate()}</b></button>`).join("")}
      </div>
      ${temTodoDia ? `<div class="pl-sem-todo">
        <span class="pl-sem-gutter pequeno">dia todo</span>
        ${todoDia.map((l) => `<div>${l.map((ev) => `<button type="button" class="pl-sem-chip" data-ev="${esc(uid(ev))}" style="--cor:${corDe(ev)}">${esc(ev.titulo)}</button>`).join("")}</div>`).join("")}
      </div>` : ""}
      <div class="pl-sem-corpo">
        <div class="pl-sem-grade" style="--h:${ALTURA_HORA}px;--n:${nHoras}">
          <div class="pl-sem-horas">${Array.from({ length: nHoras }, (_, i) => `<span>${i || hi ? `${pad(i + hi)}:00` : ""}</span>`).join("")}</div>
          ${dias.map((d) => {
            const doDia = evs.filter((ev) => !ev.diaInteiro && tocaODia(ev, d));
            const base = dia0(d).getTime() + hi * 3600e3, fimDia = maisDias(d, 1).getTime();
            return `<div class="pl-sem-col ${mesmoDia(d, hoje) ? "hoje" : ""}" data-slot="${ymd(d)}">
              ${arrumarColunas(doDia).map((it) => {
                const a = Math.max(it.ini, base), b = Math.max(a + 15 * 60e3, Math.min(it.fim, fimDia));
                const top = ((a - base) / 3600e3) * ALTURA_HORA, alt = Math.max(18, ((b - a) / 3600e3) * ALTURA_HORA - 2);
                const larg = 100 / it.cols;
                return `<button type="button" class="pl-sem-ev ${alt < 34 ? "curto" : ""}" data-ev="${esc(uid(it.ev))}" style="--cor:${corDe(it.ev)};top:${top}px;height:${alt}px;left:calc(${it.col * larg}% + 1px);width:calc(${larg}% - 3px)" title="${esc(it.ev.titulo)} · ${horario(it.ev, d)}">
                  <b>${esc(it.ev.titulo)}</b>${alt >= 34 ? `<span>${horario(it.ev, d)}</span>` : ""}
                </button>`;
              }).join("")}
              ${mesmoDia(d, hoje) && agora >= base ? `<i class="pl-sem-agora" style="top:${((agora - base) / 3600e3) * ALTURA_HORA}px"></i>` : ""}
            </div>`;
          }).join("")}
        </div>
      </div>
      ${!cal.st || cal.st.conectado ? "" : `<p class="pequeno" style="margin-top:10px">Conecte a agenda pra ver seus compromissos.</p>`}`;
    const corpo = box.querySelector(".pl-sem-corpo");
    if (rolagemAntes !== null) corpo.scrollTop = rolagemAntes;
    else rolarProAgora();
  }

  /** Rola a semana pra mostrar a partir de 1h antes de agora (ou das 7h). */
  function rolarProAgora() {
    const corpo = $(".pl-sem-corpo");
    if (!corpo) return;
    const h = new Date().getHours();
    corpo.scrollTop = Math.max(0, ((h >= 7 && h <= 20 ? h - 1 : 7) - horaIni()) * ALTURA_HORA);
  }

  function desenharDia() {
    const box = $("#pl-dia");
    if (!box) return;
    const d = cal.sel;
    const evs = ordenar(visiveis(cal.eventos).filter((ev) => tocaODia(ev, d)));
    const conectado = cal.st && cal.st.conectado;
    box.innerHTML = `
      <div class="pl-dia-topo">
        <div><span class="rotulo">${mesmoDia(d, new Date()) ? "Hoje" : SEMANA[d.getDay()]}</span><h3>${d.getDate()} de ${MESES[d.getMonth()]}</h3></div>
        ${conectado ? `<button class="btn pequeno" data-novo data-novo-dia>+ Adicionar</button>` : ""}
      </div>
      ${evs.length ? `<div class="pl-dia-lista">${evs.map((ev) => `
        <button class="pl-item-ev" data-ev="${esc(uid(ev))}" style="--cor:${corDe(ev)}">
          <span class="pl-item-hora">${horario(ev, d)}</span>
          <b>${esc(ev.titulo)}</b>
          ${ev.local ? `<span class="pl-item-local">📍 ${esc(ev.local)}</span>` : ""}
        </button>`).join("")}</div>`
        : `<div class="pl-dia-vazio"><span class="pl-emoji">🗓️</span><p>${cal.st === null ? "Carregando..." : conectado ? "Nada marcado nesse dia." : "Conecte a agenda pra ver seus compromissos."}</p></div>`}`;
  }

  // ------------------------------------------------------------------
  // Entrada
  // ------------------------------------------------------------------
  function abrir(pag, sub) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    clearInterval(relogio);
    pag.onclick = null;
    // volta do Google (?google=ok|erro|cancelado)
    const params = new URLSearchParams(location.search);
    if (params.has("google")) {
      const g = params.get("google");
      A.toast(g === "ok" ? "Google Agenda conectada ✓" : g === "cancelado" ? "Conexão cancelada" : "Não deu pra conectar o Google. Tente de novo.");
      params.delete("google");
      const q = params.toString();
      history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
    }
    if (sub === "calendario") return telaCalendario(pag);
    return telaHoje(pag);
  }

  window.Planner = {
    abrir,
    // usado pelas Tarefas (lembretes e compromissos chegando)
    api: () => {
      if (!A) { A = window.App; esc = A.esc; $ = A.$; $$ = A.$$; } // Tarefas pode abrir antes do Planner
      return { Agenda, agendas: () => AGENDAS, editavel, ligadoDe };
    },
  };
})();
