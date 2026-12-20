// =====================================================================
// Tarefas: o que fazer antes de cada compromisso, de cada publi, ou soltas.
//
// - Guardadas no Supabase (tabela "tarefas", sql/08_tarefas.sql), então
//   aparecem iguais no celular e no computador. Sem a tabela (ou no modo
//   de teste) ficam neste navegador e sobem pro banco quando ele existir.
// - Listas prontas ("modelos"): ao montar a lista de um compromisso, o
//   painel sugere os itens do tipo (Publicidade, Gravar conteúdos...),
//   cada um com "quantos dias antes".
// - Lembrete opcional na Google Agenda: vira um compromisso curto no dia
//   do prazo (o celular avisa pelo próprio Google). Some quando a tarefa
//   é marcada como feita.
//
// window.Tarefas = { abrir, miniInicio, blocoLigado, montarLista, dePubli }
// =====================================================================
(function () {
  "use strict";

  let A, esc, $, $$;
  const CH_T = "tarefas_v1";
  const CH_M = "tarefa_modelos_v1";
  const CAMPOS = ["id", "titulo", "feito", "feito_em", "prazo", "hora", "ligado_tipo", "ligado_id", "ligado_titulo", "ligado_quando", "ligado_cor", "lembrete", "ordem", "criado_em"];

  const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const MESES_C = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const SETA = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;

  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const deYmd = (s) => { const [a, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(a, m - 1, d); };
  const dia0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const hoje0 = () => dia0(new Date());
  const maisDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const difDias = (s) => Math.round((deYmd(s) - hoje0()) / 864e5);
  const dataCurta = (d) => `${SEMANA_CURTA[d.getDay()]}, ${d.getDate()} ${MESES_C[d.getMonth()]}`;
  const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => ((Math.random() * 16) | 0).toString(16)));
  const somaMin = (hm, min) => { const [h, m] = hm.split(":").map(Number); const t = (h * 60 + m + min) % 1440; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
  const lerLocal = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const gravarLocal = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  // ------------------------------------------------------------------
  // Listas prontas que já vêm no painel (dá pra mudar em "Listas prontas")
  // ------------------------------------------------------------------
  const MODELOS_PADRAO = [
    { nome: "Publi (gravação)", categoria: "Publicidade", itens: [
      ["Confirmar briefing, prazos e entregas com a marca", 5], ["Conferir se o produto chegou", 4],
      ["Comprar ou pedir o que falta (ex.: buquê, objetos de cena)", 3], ["Escrever o roteiro", 3],
      ["Mandar o roteiro pra aprovação", 2], ["Separar look e cenário", 1], ["Carregar celular e ring light, limpar a lente", 1] ] },
    { nome: "Gravar conteúdo", categoria: "Gravar conteúdos", itens: [
      ["Definir a ideia e o gancho", 2], ["Escrever o roteiro", 1], ["Separar look e cenário", 1], ["Carregar celular e ring light", 1] ] },
    { nome: "Postar", categoria: "", itens: [
      ["Editar o vídeo", 1], ["Escrever a legenda e as hashtags", 1], ["Escolher a capa", 0], ["Responder os comentários na primeira hora", 0] ] },
    { nome: "Freela de design", categoria: "Design (Freelancer)", itens: [
      ["Ler o briefing e tirar dúvidas", 5], ["Primeira versão", 3], ["Ajustes", 1], ["Entregar os arquivos finais", 0] ] },
    { nome: "Compromisso fora", categoria: "Compromissos Pessoais", itens: [
      ["Separar a roupa", 1], ["Ver o trajeto e a que horas sair", 0], ["Carregar o celular", 0] ] },
  ].map((m, i) => ({ id: novoId(), nome: m.nome, categoria: m.categoria, itens: m.itens.map(([t, dias]) => ({ t, dias })), ordem: i }));

  // ------------------------------------------------------------------
  // Banco: Supabase quando dá; senão, este navegador
  // ------------------------------------------------------------------
  let modo = null;        // "banco" | "local"
  let problema = "";      // "" | "sem_tabela" | "erro"
  let cache = null;       // tarefas
  let modelos = null;
  let iniciando = null;

  function limpar(t) {
    const o = {};
    for (const c of CAMPOS) o[c] = t[c] === undefined ? null : t[c];
    o.feito = !!o.feito;
    o.ordem = Number(o.ordem) || 0;
    if (!o.prazo) o.prazo = null;
    if (!o.hora) o.hora = null;
    if (!o.ligado_tipo) { o.ligado_tipo = null; o.ligado_id = null; o.ligado_titulo = null; o.ligado_quando = null; o.ligado_cor = null; }
    return o;
  }

  function iniciar() {
    if (modo) return Promise.resolve();
    if (!iniciando) iniciando = (async () => {
      if (A.MODO_LOCAL || !A.sb) { modo = "local"; return; }
      const { error } = await A.sb.from("tarefas").select("id").limit(1);
      if (error) {
        console.warn("tarefas:", error);
        modo = "local";
        problema = /PGRST205|42P01|does not exist|schema cache|Could not find/i.test(`${error.code} ${error.message}`) ? "sem_tabela" : "erro";
        return;
      }
      modo = "banco";
      // o que foi anotado só neste navegador (antes da tabela existir) sobe pro banco
      const locais = lerLocal(CH_T);
      if (locais.length) {
        const { error: e } = await A.sb.from("tarefas").upsert(locais.map(limpar));
        if (!e) { localStorage.removeItem(CH_T); A.toast(`${locais.length} tarefas deste navegador foram pro banco ✓`); }
      }
      const ml = lerLocal(CH_M);
      if (ml.length) {
        const { count } = await A.sb.from("tarefa_modelos").select("id", { count: "exact", head: true });
        if (!count) await A.sb.from("tarefa_modelos").upsert(ml);
        localStorage.removeItem(CH_M);
      }
    })();
    return iniciando;
  }

  const ordenar = (l) => l.slice().sort((a, b) =>
    (a.prazo || "9999").localeCompare(b.prazo || "9999") || (a.hora || "99").localeCompare(b.hora || "99") ||
    (a.ordem - b.ordem) || String(a.criado_em).localeCompare(String(b.criado_em)));

  async function listar(forcar) {
    await iniciar();
    if (cache && !forcar) return cache;
    if (modo === "local") cache = lerLocal(CH_T);
    else {
      const { data, error } = await A.sb.from("tarefas").select("*").limit(2000);
      if (error) { A.toast("Não deu pra carregar as tarefas"); cache = cache || []; } else cache = data || [];
    }
    return cache;
  }

  async function gravar(lista) {
    await iniciar();
    const linhas = lista.map((t) => limpar({ ...t, id: t.id || novoId(), criado_em: t.criado_em || new Date().toISOString() }));
    if (modo === "local") {
      const ids = new Set(linhas.map((t) => t.id));
      gravarLocal(CH_T, [...lerLocal(CH_T).filter((x) => !ids.has(x.id)), ...linhas]);
    } else {
      const { error } = await A.sb.from("tarefas").upsert(linhas);
      if (error) { A.toast("Não deu pra salvar: " + error.message); return null; }
    }
    if (cache) { const ids = new Set(linhas.map((t) => t.id)); cache = [...cache.filter((x) => !ids.has(x.id)), ...linhas]; }
    return linhas;
  }

  async function remover(t) {
    await iniciar();
    if (modo === "local") gravarLocal(CH_T, lerLocal(CH_T).filter((x) => x.id !== t.id));
    else {
      const { error } = await A.sb.from("tarefas").delete().eq("id", t.id);
      if (error) { A.toast("Não deu pra apagar: " + error.message); return false; }
    }
    if (cache) cache = cache.filter((x) => x.id !== t.id);
    return true;
  }

  async function listarModelos() {
    await iniciar();
    if (modelos) return modelos;
    if (modo === "local") {
      modelos = lerLocal(CH_M);
      if (!modelos.length) { modelos = MODELOS_PADRAO; gravarLocal(CH_M, modelos); }
    } else {
      const { data, error } = await A.sb.from("tarefa_modelos").select("*").order("ordem");
      modelos = error ? MODELOS_PADRAO : data || [];
      if (!error && !modelos.length) { modelos = MODELOS_PADRAO; await A.sb.from("tarefa_modelos").insert(modelos); }
    }
    return modelos;
  }

  async function gravarModelos(lista, apagados) {
    await iniciar();
    lista = lista.map((m, i) => ({ id: m.id || novoId(), nome: m.nome, categoria: m.categoria || "", itens: m.itens, ordem: i }));
    if (modo === "local") gravarLocal(CH_M, lista);
    else {
      if (apagados.length) await A.sb.from("tarefa_modelos").delete().in("id", apagados);
      const { error } = await A.sb.from("tarefa_modelos").upsert(lista);
      if (error) { A.toast("Não deu pra salvar: " + error.message); return false; }
    }
    modelos = lista;
    return true;
  }

  // ------------------------------------------------------------------
  // Agenda (via Planner) e Publis (deste navegador)
  // ------------------------------------------------------------------
  const api = () => (window.Planner && Planner.api ? Planner.api() : null);
  let googleOk = null;
  let eventosCache = { em: 0, lista: [] };

  async function googleConectada() {
    if (googleOk !== null) return googleOk;
    const p = api();
    if (!p) return (googleOk = false);
    const st = await p.Agenda.status();
    googleOk = !!(st && st.conectado);
    return googleOk;
  }

  /** Compromissos dos próximos dias (sem os lembretes de tarefa e sem agendas só de leitura). */
  async function proximosEventos(dias = 30) {
    const p = api();
    if (!p || !(await googleConectada())) return [];
    if (Date.now() - eventosCache.em < 60_000 && eventosCache.dias >= dias) return eventosCache.lista.filter((x) => new Date(x.quando) < maisDias(hoje0(), dias));
    if (!p.agendas().length) await p.Agenda.agendas();
    const r = await p.Agenda.eventos(hoje0(), maisDias(hoje0(), dias));
    const lista = (r && r.eventos ? r.eventos : [])
      .filter((ev) => !/^✅/.test(ev.titulo || "") && p.editavel(ev))
      .map((ev) => p.ligadoDe(ev))
      .sort((a, b) => new Date(a.quando) - new Date(b.quando));
    eventosCache = { em: Date.now(), dias, lista };
    return lista;
  }

  const ETAPAS_ATIVAS = ["afazer", "esperando", "roteiro", "gravar", "editando", "pronto", "mensal", "edicao", "tiktok"];
  function publisAtivas() {
    try {
      const d = JSON.parse(localStorage.getItem("publis_v1") || "null");
      return (d && d.publis ? d.publis : []).filter((p) => ETAPAS_ATIVAS.includes(p.etapa)).map(dePubli);
    } catch { return []; }
  }
  function dePubli(p) {
    return { tipo: "publi", id: p.id, titulo: String(p.titulo || "Publi").replace(/\S+🏷️/g, "").trim(), quando: p.prazo ? deYmd(p.prazo).toISOString() : null, cor: "#E0457F", agendaNome: "Publicidade" };
  }
  const chaveLig = (l) => `${l.tipo}:${l.id}`;
  const chaveT = (t) => (t.ligado_tipo ? `${t.ligado_tipo}:${t.ligado_id}` : "");
  const ligarCampos = (l) => (l
    ? { ligado_tipo: l.tipo, ligado_id: l.id, ligado_titulo: l.titulo, ligado_quando: l.quando || null, ligado_cor: l.cor || null }
    : { ligado_tipo: null, ligado_id: null, ligado_titulo: null, ligado_quando: null, ligado_cor: null });
  const ligadoDaTarefa = (t) => (t.ligado_tipo ? { tipo: t.ligado_tipo, id: t.ligado_id, titulo: t.ligado_titulo, quando: t.ligado_quando, cor: t.ligado_cor } : null);

  // ------------------------------------------------------------------
  // Lembrete na Google Agenda
  // ------------------------------------------------------------------
  async function agendaDoLembrete(ligado) {
    const p = api();
    if (!p.agendas().length) await p.Agenda.agendas();
    const ags = p.agendas();
    const daLigada = ligado && ligado.agenda && ags.find((a) => a.id === ligado.agenda && a.editavel);
    return (daLigada || ags.find((a) => a.principal) || ags.find((a) => a.editavel) || {}).id || "primary";
  }

  /** Deixa o lembrete do Google igual à tarefa (cria, muda ou apaga). */
  async function sincLembrete(t) {
    const L = t.lembrete;
    if (!L) return;
    const p = api();
    if (!p) return;
    const deve = !t.feito && t.prazo;
    if (!deve) {
      if (L.id) { await p.Agenda.apagar({ id: L.id, agenda: L.agenda }); t.lembrete = { agenda: L.agenda, id: null }; }
      return;
    }
    let hora = t.hora || "09:00";
    if (!t.hora && difDias(t.prazo) === 0) {
      // pra hoje e já passou das 9h: avisa na próxima hora cheia
      const agora = new Date();
      if (agora.getHours() >= 9) hora = `${pad(Math.min(agora.getHours() + 1, 23))}:00`;
    }
    const dados = {
      titulo: `✅ ${t.titulo}${t.ligado_titulo ? ` · ${t.ligado_titulo}` : ""}`, diaInteiro: false, data: t.prazo,
      inicio: hora, fim: somaMin(hora, 15), local: "",
      descricao: "Lembrete de tarefa criado pelo painel. Marque a tarefa como feita no painel que ele some da agenda.",
      agenda: L.agenda,
    };
    let r = await p.Agenda.salvar(L.id ? { ...dados, id: L.id, agendaOriginal: L.agenda } : dados);
    if (r && r.erro && L.id) r = await p.Agenda.salvar(dados); // apagaram no Google: cria de novo
    if (r && r.erro) { A.toast("O lembrete no Google não foi criado: " + r.erro, 4200); return; }
    t.lembrete = { agenda: L.agenda, id: (r && r.evento && r.evento.id) || L.id || null };
  }

  async function salvarTarefa(t) {
    await sincLembrete(t);
    const r = await gravar([t]);
    return r ? r[0] : null;
  }

  async function marcar(id, feito) {
    const t = (cache || []).find((x) => x.id === id);
    if (!t) return;
    const c = { ...t, feito, feito_em: feito ? new Date().toISOString() : null };
    await salvarTarefa(c);
  }

  async function apagarTarefa(t) {
    if (t.lembrete && t.lembrete.id && api()) await api().Agenda.apagar({ id: t.lembrete.id, agenda: t.lembrete.agenda });
    return remover(t);
  }

  // ------------------------------------------------------------------
  // Pedacinhos de tela
  // ------------------------------------------------------------------
  function quandoTxt(t) {
    if (!t.prazo) return "";
    const n = difDias(t.prazo), d = deYmd(t.prazo);
    let s = n === 0 ? "hoje" : n === 1 ? "amanhã" : n === -1 ? "ontem" : n < 0 ? `${-n} dias atrás` : n < 7 ? SEMANA_CURTA[d.getDay()] : `${d.getDate()} ${MESES_C[d.getMonth()]}`;
    if (t.hora) s += ` · ${t.hora}`;
    return s;
  }
  const atrasada = (t) => !t.feito && t.prazo && difDias(t.prazo) < 0;

  function linhaHtml(t, { semLigado = false } = {}) {
    const lig = !semLigado && t.ligado_titulo
      ? `<span class="tf-chip" style="--cor:${esc(t.ligado_cor || "#E0457F")}">${t.ligado_tipo === "publi" ? "Publi · " : t.ligado_tipo === "conteudo" ? "Conteúdo · " : ""}${esc(t.ligado_titulo)}</span>` : "";
    return `
      <div class="tf-linha ${t.feito ? "feito" : ""} ${atrasada(t) ? "atrasada" : ""}">
        <label class="tf-check" title="${t.feito ? "Desmarcar" : "Marcar como feita"}"><input type="checkbox" data-marcar="${esc(t.id)}" ${t.feito ? "checked" : ""}><span></span></label>
        <button type="button" class="tf-txt" data-editar="${esc(t.id)}">
          <b>${esc(t.titulo)}</b>
          ${t.prazo || lig || t.lembrete ? `<span class="tf-meta">${t.prazo ? `<span class="tf-quando">${esc(quandoTxt(t))}</span>` : ""}${lig}${t.lembrete ? `<span class="tf-sino" title="Com lembrete na Google Agenda">🔔</span>` : ""}</span>` : ""}
        </button>
      </div>`;
  }

  function progressoHtml(lista) {
    const f = lista.filter((t) => t.feito).length;
    return `<div class="tf-prog"><div class="pl-progresso"><i style="width:${lista.length ? Math.round((f / lista.length) * 100) : 0}%"></i></div><span>${f} de ${lista.length}</span></div>`;
  }

  /** Cliques comuns (marcar / editar). Devolve true se tratou. */
  async function cliqueComum(e, aoMudar) {
    const m = e.target.closest("input[data-marcar]");
    if (m && e.target === m) { await marcar(m.dataset.marcar, m.checked); aoMudar(); return true; }
    const ed = e.target.closest("[data-editar]");
    if (ed) {
      const t = (cache || []).find((x) => x.id === ed.dataset.editar);
      if (t && (await formTarefa(t))) aoMudar();
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------
  // Formulário de uma tarefa
  // ------------------------------------------------------------------
  async function formTarefa(t, padrao = {}) {
    const nova = !t;
    t = t ? { ...t } : { titulo: "", prazo: "", hora: "", lembrete: null, ...padrao };
    const [eventos, publis, gOk] = await Promise.all([proximosEventos(45), Promise.resolve(publisAtivas()), googleConectada()]);
    const atual = ligadoDaTarefa(t);
    const opcoes = new Map();
    eventos.forEach((l) => opcoes.set(chaveLig(l), l));
    publis.forEach((l) => opcoes.set(chaveLig(l), l));
    if (atual && !opcoes.has(chaveLig(atual))) opcoes.set(chaveLig(atual), atual);
    const sel = atual ? chaveLig(atual) : "";
    const optEv = [...opcoes.values()].filter((l) => l.tipo === "evento");
    const optPb = [...opcoes.values()].filter((l) => l.tipo === "publi");
    const op = (l) => `<option value="${esc(chaveLig(l))}" ${chaveLig(l) === sel ? "selected" : ""}>${esc(l.titulo)}${l.quando ? ` · ${dataCurta(new Date(l.quando))}` : ""}</option>`;

    const r = await A.modal(`
      <form class="tf-form" id="tf-form" novalidate>
        <span class="sobre">${nova ? "Nova tarefa" : "Tarefa"}</span>
        <input class="campo tf-form-tit" id="tf-tit" maxlength="300" value="${esc(t.titulo)}" placeholder="O que precisa fazer? Ex.: pedir o buquê" autocomplete="off">
        <div class="tf-form-linha">
          <div class="grupo"><label for="tf-prazo">Até quando</label><input class="campo" type="date" id="tf-prazo" value="${esc(t.prazo || "")}"></div>
          <div class="grupo"><label for="tf-hora">Hora <span class="muted">(opcional)</span></label><input class="campo" type="time" id="tf-hora" value="${esc(t.hora || "")}"></div>
        </div>
        <div class="grupo"><label for="tf-lig">É pra qual compromisso?</label>
          <select class="campo" id="tf-lig">
            <option value="">Nenhum (tarefa solta)</option>
            ${optEv.length ? `<optgroup label="Compromissos da agenda">${optEv.map(op).join("")}</optgroup>` : ""}
            ${optPb.length ? `<optgroup label="Publis">${optPb.map(op).join("")}</optgroup>` : ""}
          </select>
        </div>
        <div class="grupo">
          <label class="interruptor ${gOk ? "" : "desligado"}"><input type="checkbox" id="tf-lembrete" ${t.lembrete ? "checked" : ""} ${gOk ? "" : "disabled"}><span class="trilho"></span><span class="txt"><b>Lembrar na Google Agenda</b><br><span class="pequeno">${gOk ? "Cria um aviso no dia do prazo (às 9h, ou na hora escolhida). Some quando você marcar como feita." : "Conecte a Google Agenda no Calendário pra usar."}</span></span></label>
        </div>
        <p class="erro-login" id="tf-erro" role="alert"></p>
        <div class="acoes">
          ${nova ? "" : `<button type="button" class="btn fantasma perigo" data-acao="fim:apagar" style="margin-right:auto">Apagar</button>`}
          <button type="button" class="btn" data-acao="fim:cancelar">Cancelar</button>
          <button type="submit" class="btn primario">Salvar</button>
        </div>
      </form>`, {
      aoAbrir: (el, fechar) => {
        if (nova) setTimeout(() => $("#tf-tit", el).focus(), 30);
        // escolheu um compromisso e não tem prazo: sugere a véspera
        $("#tf-lig", el).addEventListener("change", (e) => {
          const l = opcoes.get(e.target.value);
          if (l && l.quando && !$("#tf-prazo", el).value) {
            const d = dia0(new Date(l.quando));
            $("#tf-prazo", el).value = ymd(d > hoje0() ? maisDias(d, -1) : d);
          }
        });
        $("#tf-form", el).addEventListener("submit", (e) => {
          e.preventDefault();
          t.titulo = $("#tf-tit", el).value.trim();
          if (!t.titulo) { $("#tf-erro", el).textContent = "Escreva o que precisa fazer."; return; }
          t.prazo = $("#tf-prazo", el).value || null;
          t.hora = $("#tf-hora", el).value || null;
          Object.assign(t, ligarCampos(opcoes.get($("#tf-lig", el).value) || null));
          t._ligado = opcoes.get($("#tf-lig", el).value) || null;
          t._querLembrete = $("#tf-lembrete", el).checked;
          fechar("ok");
        });
      },
    });
    if (r === "apagar") {
      if (!(await A.confirmar("Apagar tarefa?", `"${t.titulo}" sai da lista.`, { sim: "Apagar", perigo: true }))) return false;
      return apagarTarefa(t);
    }
    if (r !== "ok") return false;
    const querLembrete = t._querLembrete, lig = t._ligado;
    delete t._querLembrete; delete t._ligado;
    if (querLembrete && !t.prazo) A.toast("Sem prazo não tem lembrete: escolha um dia");
    if (querLembrete && !t.lembrete) t.lembrete = { agenda: await agendaDoLembrete(lig), id: null };
    if (!querLembrete && t.lembrete) {
      if (t.lembrete.id) await api().Agenda.apagar({ id: t.lembrete.id, agenda: t.lembrete.agenda });
      t.lembrete = null;
    }
    const ok = await salvarTarefa(t);
    if (ok) A.toast(nova ? "Tarefa criada ✓" : "Tarefa salva ✓");
    return !!ok;
  }

  // ------------------------------------------------------------------
  // Montar a lista de preparação de um compromisso / publi
  // ------------------------------------------------------------------
  async function montarLista(ligado) {
    const [mods, gOk] = await Promise.all([listarModelos(), googleConectada()]);
    const base = ligado.quando ? dia0(new Date(ligado.quando)) : null;
    let escolhido = mods.find((m) => m.categoria && m.categoria === ligado.agendaNome) || (ligado.tipo === "publi" ? mods.find((m) => /publi/i.test(m.nome)) : null) || null;
    let itens = escolhido ? escolhido.itens.map((i) => ({ ...i, ok: true })) : [{ t: "", dias: 1, ok: true }];
    const prazoDe = (dias) => { if (!base) return null; const d = maisDias(base, -dias); return d < hoje0() ? hoje0() : d; };
    const OPC_DIAS = [0, 1, 2, 3, 4, 5, 7, 10, 14];
    let chkLembrar = null;

    const desenharItens = (el) => {
      $("#tf-itens", el).innerHTML = itens.map((it, i) => {
        const d = prazoDe(it.dias);
        return `<div class="tf-item">
          <label class="tf-check"><input type="checkbox" data-i-ok="${i}" ${it.ok ? "checked" : ""}><span></span></label>
          <input class="campo" data-i-t="${i}" value="${esc(it.t)}" placeholder="Tarefa">
          <select class="campo" data-i-d="${i}">${OPC_DIAS.concat(OPC_DIAS.includes(it.dias) ? [] : [it.dias]).map((n) => `<option value="${n}" ${n === it.dias ? "selected" : ""}>${n === 0 ? "no dia" : n === 1 ? "1 dia antes" : `${n} dias antes`}</option>`).join("")}</select>
          <span class="tf-item-data">${d ? dataCurta(d) : "sem prazo"}</span>
        </div>`;
      }).join("");
      const n = itens.filter((it) => it.ok && it.t.trim()).length;
      $("#tf-criar", el).textContent = n ? `Criar ${n} tarefa${n > 1 ? "s" : ""}` : "Criar tarefas";
      $("#tf-criar", el).disabled = !n;
    };

    const r = await A.modal(`
      <div class="tf-montar">
        <span class="sobre">${ligado.tipo === "publi" ? "Publi" : ligado.tipo === "conteudo" ? "Conteúdo · gravar" : "Compromisso"}${base ? ` · ${dataCurta(base)}` : ""}</span>
        <h2 class="tit-serif">O que fazer antes de <em>${esc(ligado.titulo)}</em></h2>
        <div class="tf-modelos">
          <span class="pequeno">Começar com:</span>
          ${mods.map((m) => `<button type="button" class="tf-modelo ${escolhido && m.id === escolhido.id ? "ativo" : ""}" data-modelo="${esc(m.id)}">${esc(m.nome)}</button>`).join("")}
          <button type="button" class="tf-modelo ${escolhido ? "" : "ativo"}" data-modelo="">Lista vazia</button>
        </div>
        <div id="tf-itens" class="tf-itens"></div>
        <button type="button" class="pg-add tf-mais" data-mais>+ Mais uma tarefa</button>
        ${base ? "" : `<p class="pequeno">Essa publi não tem prazo, então as tarefas ficam sem data (dá pra pôr depois).</p>`}
        <label class="interruptor ${gOk && base ? "" : "desligado"}" style="margin-top:12px"><input type="checkbox" id="tf-lembrar" ${gOk && base ? "" : "disabled"}><span class="trilho"></span><span class="txt"><b>Lembrar na Google Agenda</b><br><span class="pequeno">${gOk ? "Um aviso pra cada tarefa, no dia do prazo, às 9h." : "Conecte a Google Agenda no Calendário pra usar."}</span></span></label>
      </div>
      <div class="acoes">
        <button class="btn" data-acao="fim:cancelar">Cancelar</button>
        <button class="btn primario" id="tf-criar" data-acao="fim:ok">Criar tarefas</button>
      </div>`, {
      largo: true,
      aoAbrir: (el) => {
        desenharItens(el);
        el.addEventListener("click", (e) => {
          const mb = e.target.closest("[data-modelo]");
          if (mb) {
            escolhido = mods.find((m) => m.id === mb.dataset.modelo) || null;
            itens = escolhido ? escolhido.itens.map((i) => ({ ...i, ok: true })) : [{ t: "", dias: 1, ok: true }];
            $$("[data-modelo]", el).forEach((b) => b.classList.toggle("ativo", b === mb));
            return desenharItens(el);
          }
          if (e.target.closest("[data-mais]")) {
            itens.push({ t: "", dias: 1, ok: true });
            desenharItens(el);
            const ult = $$("[data-i-t]", el).pop(); if (ult) ult.focus();
          }
        });
        el.addEventListener("input", (e) => {
          const d = e.target.dataset;
          if (d.iT !== undefined) { itens[+d.iT].t = e.target.value; const n = itens.filter((it) => it.ok && it.t.trim()).length; $("#tf-criar", el).textContent = n ? `Criar ${n} tarefa${n > 1 ? "s" : ""}` : "Criar tarefas"; $("#tf-criar", el).disabled = !n; }
        });
        el.addEventListener("change", (e) => {
          const d = e.target.dataset;
          if (d.iOk !== undefined) { itens[+d.iOk].ok = e.target.checked; desenharItens(el); }
          if (d.iD !== undefined) { itens[+d.iD].dias = Number(e.target.value); desenharItens(el); }
        });
        el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset.iT !== undefined) { e.preventDefault(); $("[data-mais]", el).click(); } });
        chkLembrar = $("#tf-lembrar", el); // continua legível depois que o modal fecha
      },
    });
    if (r !== "ok") return false;
    const escolhidos = itens.filter((it) => it.ok && it.t.trim());
    if (!escolhidos.length) return false;
    const comLembrete = !!(chkLembrar && chkLembrar.checked);
    const agendaL = comLembrete ? await agendaDoLembrete(ligado) : null;
    const novas = escolhidos.map((it, i) => {
      const d = prazoDe(it.dias);
      return { id: novoId(), titulo: it.t.trim(), feito: false, prazo: d ? ymd(d) : null, hora: null, ordem: i, ...ligarCampos(ligado), lembrete: comLembrete && d ? { agenda: agendaL, id: null } : null, criado_em: new Date(Date.now() + i).toISOString() };
    });
    if (comLembrete) for (const t of novas) await sincLembrete(t);
    const ok = await gravar(novas);
    if (ok) A.toast(`${novas.length} tarefa${novas.length > 1 ? "s" : ""} criada${novas.length > 1 ? "s" : ""} ✓`);
    return !!ok;
  }

  // ------------------------------------------------------------------
  // Editar as listas prontas
  // ------------------------------------------------------------------
  const linhaDoItem = (it) => `${it.t}${it.dias ? ` (${it.dias} dia${it.dias > 1 ? "s" : ""} antes)` : " (no dia)"}`;
  function itensDoTexto(txt) {
    return txt.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const m = l.match(/\((\d+)\s*dias?\s*antes\)\s*$/i);
      if (m) return { t: l.slice(0, m.index).trim(), dias: Number(m[1]) };
      if (/\(no dia\)\s*$/i.test(l)) return { t: l.replace(/\(no dia\)\s*$/i, "").trim(), dias: 0 };
      return { t: l, dias: 1 };
    }).filter((i) => i.t);
  }

  async function editarModelos() {
    const mods = JSON.parse(JSON.stringify(await listarModelos()));
    const apagados = [];
    const p = api();
    if (p && (await googleConectada()) && !p.agendas().length) await p.Agenda.agendas();
    const cats = p ? p.agendas().filter((a) => a.editavel).map((a) => a.nome) : [];

    const card = (m, i) => `
      <section class="tf-mod" data-mod="${i}">
        <div class="tf-mod-topo">
          <input class="campo" data-m-nome="${i}" value="${esc(m.nome)}" placeholder="Nome da lista">
          <select class="campo" data-m-cat="${i}" title="Sugerir quando o compromisso for desta categoria">
            <option value="">Sem categoria</option>
            ${[...new Set([...cats, m.categoria].filter(Boolean))].map((c) => `<option ${c === m.categoria ? "selected" : ""}>${esc(c)}</option>`).join("")}
          </select>
          <button type="button" class="btn fantasma perigo pequeno" data-m-apagar="${i}">Apagar</button>
        </div>
        <textarea class="campo" data-m-itens="${i}" rows="${Math.max(3, m.itens.length + 1)}">${esc(m.itens.map(linhaDoItem).join("\n"))}</textarea>
      </section>`;
    const r = await A.modal(`
      <span class="sobre">Tarefas</span>
      <h2 class="tit-serif">Listas <em>prontas</em></h2>
      <p class="sub">Uma tarefa por linha. No fim, diga quando: <b>(2 dias antes)</b>, <b>(1 dia antes)</b> ou <b>(no dia)</b>. A categoria faz a lista aparecer sozinha quando o compromisso é dela.</p>
      <div id="tf-mods" class="tf-mods">${mods.map(card).join("")}</div>
      <button type="button" class="pg-add" data-m-nova>+ Nova lista</button>
      <div class="acoes"><button class="btn" data-acao="fim:cancelar">Cancelar</button><button class="btn primario" data-acao="fim:ok">Salvar</button></div>`, {
      largo: true,
      aoAbrir: (el) => {
        el.addEventListener("input", (e) => {
          const d = e.target.dataset;
          if (d.mNome !== undefined) mods[+d.mNome].nome = e.target.value;
          if (d.mItens !== undefined) mods[+d.mItens].itens = itensDoTexto(e.target.value);
        });
        el.addEventListener("change", (e) => { const d = e.target.dataset; if (d.mCat !== undefined) mods[+d.mCat].categoria = e.target.value; });
        el.addEventListener("click", (e) => {
          const ap = e.target.closest("[data-m-apagar]");
          if (ap) {
            const i = +ap.dataset.mApagar;
            if (mods[i].id) apagados.push(mods[i].id);
            mods[i] = null;
            ap.closest(".tf-mod").remove();
            return;
          }
          if (e.target.closest("[data-m-nova]")) {
            mods.push({ nome: "Nova lista", categoria: "", itens: [] });
            $("#tf-mods", el).insertAdjacentHTML("beforeend", card(mods[mods.length - 1], mods.length - 1));
            $(`[data-m-nome="${mods.length - 1}"]`, el).select();
          }
        });
      },
    });
    if (r !== "ok") return false;
    const finais = mods.filter((m) => m && m.nome.trim()).map((m) => ({ ...m, nome: m.nome.trim().slice(0, 80) }));
    const ok = await gravarModelos(finais, apagados);
    if (ok) A.toast("Listas salvas ✓");
    return ok;
  }

  // ------------------------------------------------------------------
  // Página Tarefas
  // ------------------------------------------------------------------
  const ui = { vista: localStorage.getItem("tarefas_vista") === "comp" ? "comp" : "data", feitas: false };

  function avisoHtml() {
    if (problema === "sem_tabela") return `<div class="aviso amarelo tf-aviso"><span class="ico">!</span><div><b>Falta um passo pra sincronizar.</b> Por enquanto as tarefas ficam só neste navegador. Rode o arquivo <code>sql/08_tarefas.sql</code> no SQL Editor do Supabase e recarregue a página: o que você anotou aqui vai junto pro banco.</div></div>`;
    if (problema === "erro") return `<div class="aviso amarelo tf-aviso"><span class="ico">!</span><div>Não consegui falar com o banco agora, então estou guardando neste navegador. Recarregue a página mais tarde.</div></div>`;
    return "";
  }

  async function abrir(pag) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Planejar", titulo: "Suas <em>tarefas</em>", sub: "Tudo o que precisa ficar pronto antes de cada compromisso.",
        acoes: `<button class="btn contorno" data-modelos>Listas prontas</button><button class="btn primario" data-nova>+ Tarefa</button>` })}
      <div id="tf-aviso"></div>
      <form class="tf-rapida" id="tf-rapida" autocomplete="off">
        <input class="campo" id="tf-rapida-txt" maxlength="300" placeholder="Anote rapidinho e aperte Enter (ex.: responder a Eudora)">
        <button class="btn primario" type="submit">Anotar</button>
      </form>
      <div class="tf-grade">
        <section class="pl-card tf-principal">
          <div class="pl-card-topo">
            <div class="segmentos" role="group" aria-label="Ver por">
              <button type="button" data-vista="data" class="${ui.vista === "data" ? "ativo" : ""}">Por data</button>
              <button type="button" data-vista="comp" class="${ui.vista === "comp" ? "ativo" : ""}">Por compromisso</button>
            </div>
            <span class="pequeno" id="tf-resumo"></span>
          </div>
          <div id="tf-lista"><p class="muted">Carregando...</p></div>
        </section>
        <aside class="tf-lado">
          <section class="pl-card tf-chegando">
            <div class="sec-tit"><span class="sobre">Próximos 14 dias</span><h2 class="tit-serif">Compromissos <em>chegando</em></h2></div>
            <div id="tf-chegando"><p class="muted">Carregando a agenda...</p></div>
          </section>
        </aside>
      </div>`;

    const redesenhar = () => { desenharLista(); desenharChegando(); };
    pag.onclick = async (e) => {
      if (await cliqueComum(e, redesenhar)) return;
      const v = e.target.closest("[data-vista]");
      if (v) {
        ui.vista = v.dataset.vista; localStorage.setItem("tarefas_vista", ui.vista);
        $$("[data-vista]", pag).forEach((b) => b.classList.toggle("ativo", b === v));
        return desenharLista();
      }
      if (e.target.closest("[data-feitas]")) { ui.feitas = !ui.feitas; return desenharLista(); }
      if (e.target.closest("[data-nova]")) { if (await formTarefa(null)) redesenhar(); return; }
      if (e.target.closest("[data-modelos]")) { await editarModelos(); return; }
      const ml = e.target.closest("[data-montar]");
      if (ml) {
        const l = JSON.parse(ml.dataset.montar);
        if (await montarLista(l)) redesenhar();
        return;
      }
      const add = e.target.closest("[data-add-lig]");
      if (add) {
        const l = JSON.parse(add.dataset.addLig);
        if (await formTarefa(null, ligarCampos(l))) redesenhar();
      }
    };
    $("#tf-rapida", pag).addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = $("#tf-rapida-txt", pag);
      const titulo = inp.value.trim();
      if (!titulo) return;
      inp.value = "";
      await gravar([{ id: novoId(), titulo, feito: false, prazo: null, hora: null, lembrete: null, ordem: 0 }]);
      desenharLista();
      inp.focus();
    });

    await listar(true);
    $("#tf-aviso", pag) && ($("#tf-aviso", pag).innerHTML = avisoHtml());
    redesenhar();
  }

  function grupoHtml(nome, lista, classe = "", opts) {
    if (!lista.length) return "";
    return `<div class="tf-grupo ${classe}"><h3>${nome} <span>${lista.length}</span></h3>${ordenar(lista).map((t) => linhaHtml(t, opts)).join("")}</div>`;
  }

  function desenharLista() {
    const box = $("#tf-lista");
    if (!box) return;
    const todas = cache || [];
    const abertas = todas.filter((t) => !t.feito);
    const feitas = todas.filter((t) => t.feito).sort((a, b) => String(b.feito_em).localeCompare(String(a.feito_em)));
    const atr = abertas.filter(atrasada).length;
    $("#tf-resumo").textContent = abertas.length ? `${abertas.length} pra fazer${atr ? ` · ${atr} atrasada${atr > 1 ? "s" : ""}` : ""}` : "";

    let html = "";
    if (!todas.length) {
      html = `<div class="tf-vazio"><b>Nenhuma tarefa ainda.</b><p>Anote no campo lá em cima, ou escolha um compromisso em <em>Compromissos chegando</em> pra montar a lista do que fazer antes.</p></div>`;
    } else if (ui.vista === "data") {
      const n = (t) => (t.prazo ? difDias(t.prazo) : null);
      html =
        grupoHtml("Atrasadas", abertas.filter((t) => n(t) !== null && n(t) < 0), "vermelho") +
        grupoHtml("Hoje", abertas.filter((t) => n(t) === 0), "rosa") +
        grupoHtml("Amanhã", abertas.filter((t) => n(t) === 1)) +
        grupoHtml("Próximos dias", abertas.filter((t) => n(t) !== null && n(t) > 1 && n(t) <= 7)) +
        grupoHtml("Mais pra frente", abertas.filter((t) => n(t) !== null && n(t) > 7)) +
        grupoHtml("Sem prazo", abertas.filter((t) => n(t) === null));
      if (!abertas.length) html = `<div class="tf-vazio"><b>Tudo feito 🎉</b><p>Nada pendente por aqui.</p></div>`;
    } else {
      const grupos = new Map();
      todas.forEach((t) => { const k = chaveT(t); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(t); });
      const ligados = [...grupos.entries()].filter(([k, l]) => k && l.some((t) => !t.feito || ui.feitas))
        .sort(([, a], [, b]) => String(a[0].ligado_quando || "9").localeCompare(String(b[0].ligado_quando || "9")));
      html = ligados.map(([, l]) => {
        const lig = ligadoDaTarefa(l[0]);
        const passou = lig.quando && new Date(lig.quando) < hoje0();
        const mostrar = ui.feitas ? l : l.filter((t) => !t.feito);
        return `<section class="tf-comp ${passou ? "passou" : ""}" style="--cor:${esc(lig.cor || "#E0457F")}">
          <div class="tf-comp-topo">
            <div><span class="tf-chip" style="--cor:${esc(lig.cor || "#E0457F")}">${lig.tipo === "publi" ? "Publi" : lig.tipo === "conteudo" ? "Conteúdo" : lig.quando ? esc(dataCurta(new Date(lig.quando))) : "Compromisso"}</span><h3>${esc(lig.titulo)}</h3></div>
            ${progressoHtml(l)}
          </div>
          ${ordenar(mostrar).map((t) => linhaHtml(t, { semLigado: true })).join("")}
          <button type="button" class="pg-add" data-add-lig='${esc(JSON.stringify(lig))}'>+ Adicionar tarefa</button>
        </section>`;
      }).join("");
      const soltas = (grupos.get("") || []).filter((t) => !t.feito || ui.feitas);
      if (soltas.length) html += `<section class="tf-comp soltas"><div class="tf-comp-topo"><div><h3>Soltas</h3></div></div>${ordenar(soltas).map((t) => linhaHtml(t)).join("")}</section>`;
      if (!html) html = `<div class="tf-vazio"><b>Tudo feito 🎉</b><p>Nada pendente por aqui.</p></div>`;
    }
    if (feitas.length) {
      html += `<button type="button" class="link-btn tf-ver-feitas" data-feitas>${ui.feitas ? "Esconder as feitas" : `Mostrar as feitas (${feitas.length})`}</button>`;
      if (ui.feitas && ui.vista === "data") html += grupoHtml("Feitas", feitas.slice(0, 40), "feitas");
    }
    box.innerHTML = html;
  }

  async function desenharChegando() {
    const box = $("#tf-chegando");
    if (!box) return;
    const p = api();
    if (!p || !(await googleConectada())) {
      box.innerHTML = `<p class="pl-txt">Conecte a Google Agenda no <a href="#/planner/calendario">Calendário</a> e seus próximos compromissos aparecem aqui, pra você montar a lista do que fazer antes.</p>`;
      return;
    }
    const evs = await proximosEventos(14);
    if (!$("#tf-chegando")) return;
    const por = new Map();
    (cache || []).forEach((t) => { const k = chaveT(t); if (k) { if (!por.has(k)) por.set(k, []); por.get(k).push(t); } });
    if (!evs.length) { box.innerHTML = `<p class="pl-txt">Nenhum compromisso nos próximos 14 dias.</p>`; return; }
    box.innerHTML = `<div class="tf-chegando-lista">${evs.slice(0, 14).map((l) => {
      const ts = por.get(chaveLig(l)) || [];
      const d = new Date(l.quando);
      return `<div class="tf-ev" style="--cor:${esc(l.cor)}">
        <div class="tf-ev-data"><b>${d.getDate()}</b><span>${SEMANA_CURTA[d.getDay()]}</span></div>
        <div class="tf-ev-txt"><b>${esc(l.titulo)}</b>${ts.length ? progressoHtml(ts) : `<span class="pequeno">sem lista ainda</span>`}</div>
        <button type="button" class="btn ${ts.length ? "fantasma" : "contorno"} pequeno" data-${ts.length ? "add-lig" : "montar"}='${esc(JSON.stringify(l))}'>${ts.length ? "+ tarefa" : "Montar lista"}</button>
      </div>`;
    }).join("")}</div>`;
  }

  // ------------------------------------------------------------------
  // No Início: "Pra fazer"
  // ------------------------------------------------------------------
  async function miniInicio(el) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    if (!el) return;
    await listar(true);
    const desenhar = async () => {
      if (!el.isConnected) return;
      const abertas = (cache || []).filter((t) => !t.feito);
      const urgentes = ordenar(abertas.filter((t) => t.prazo && difDias(t.prazo) <= 1));
      const atr = urgentes.filter(atrasada).length;
      let html = urgentes.length
        ? `${atr ? `<p class="tf-mini-alerta">${atr} atrasada${atr > 1 ? "s" : ""}</p>` : ""}<div class="tf-mini-lista">${urgentes.slice(0, 6).map((t) => linhaHtml(t)).join("")}</div>${urgentes.length > 6 ? `<p class="pequeno">+ ${urgentes.length - 6} outras</p>` : ""}`
        : `<p class="pl-txt">${abertas.length ? `Nada pra hoje nem amanhã. Você tem ${abertas.length} tarefa${abertas.length > 1 ? "s" : ""} pra depois.` : "Nada pendente 🎉"}</p>`;
      el.innerHTML = html + `<p class="pequeno tf-mini-sem" id="tf-mini-sem"></p><a class="pl-link" href="#/tarefas">Ver todas ${SETA}</a>`;
      // compromissos da semana sem lista
      const evs = await proximosEventos(7);
      const comLista = new Set((cache || []).map(chaveT).filter(Boolean));
      const sem = evs.filter((l) => !comLista.has(chaveLig(l)));
      const s = el.querySelector("#tf-mini-sem");
      if (s && sem.length) s.innerHTML = `📌 ${sem.length} compromisso${sem.length > 1 ? "s" : ""} nos próximos 7 dias sem lista do que fazer antes.`;
    };
    el.onclick = async (e) => { e.stopPropagation(); await cliqueComum(e, desenhar); };
    desenhar();
  }

  // ------------------------------------------------------------------
  // Dentro de um compromisso ou de uma publi
  // ------------------------------------------------------------------
  async function blocoLigado(el, ligado) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    if (!el || !ligado) return;
    el.innerHTML = `<p class="muted pequeno">Carregando tarefas...</p>`;
    await listar();
    const prazoPadrao = () => {
      if (!ligado.quando) return null;
      const d = dia0(new Date(ligado.quando));
      return ymd(d > hoje0() ? maisDias(d, -1) : d);
    };
    const desenhar = () => {
      const l = (cache || []).filter((t) => chaveT(t) === chaveLig(ligado));
      el.innerHTML = `
        <div class="tf-bloco-topo"><span class="sobre">${ligado.tipo === "publi" ? "Preparação" : ligado.tipo === "conteudo" ? "Tarefas deste conteúdo" : "O que fazer antes"}</span>${l.length ? progressoHtml(l) : ""}</div>
        ${ordenar(l).map((t) => linhaHtml(t, { semLigado: true })).join("")}
        <div class="tf-bloco-add">
          <input class="campo" data-bloco-novo placeholder="Nova tarefa e Enter (ex.: pedir o buquê)" maxlength="300">
          ${l.length ? "" : `<button type="button" class="btn contorno pequeno" data-bloco-lista>Usar lista pronta</button>`}
        </div>`;
    };
    const adicionar = async () => {
      const inp = el.querySelector("[data-bloco-novo]");
      const titulo = inp.value.trim();
      if (!titulo) return;
      inp.value = "";
      await gravar([{ id: novoId(), titulo, feito: false, prazo: prazoPadrao(), hora: null, lembrete: null, ordem: 0, ...ligarCampos(ligado) }]);
      desenhar();
      el.querySelector("[data-bloco-novo]").focus();
    };
    el.onclick = async (e) => {
      if (await cliqueComum(e, desenhar)) return;
      if (e.target.closest("[data-bloco-lista]")) { if (await montarLista(ligado)) desenhar(); }
    };
    // Enter no campo não pode enviar o formulário do compromisso
    el.onkeydown = (e) => { if (e.key === "Enter" && e.target.matches("[data-bloco-novo]")) { e.preventDefault(); e.stopPropagation(); adicionar(); } };
    desenhar();
  }

  /** Logo depois de criar um compromisso: oferece a lista pronta da categoria. */
  async function sugerirLista(ligado) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    const mods = await listarModelos();
    const m = mods.find((x) => x.categoria && x.categoria === ligado.agendaNome);
    if (!m) return false;
    if (!(await A.confirmar("Montar a lista do que fazer antes?", `"${ligado.titulo}" é de ${ligado.agendaNome}. Quer usar a lista pronta "${m.nome}"? Você escolhe o que fica.`, { sim: "Montar lista", nao: "Agora não" }))) return false;
    eventosCache.em = 0;
    return montarLista(ligado);
  }

  /** Quantas tarefas (feitas / total) cada compromisso, publi ou conteúdo tem. */
  async function resumo() {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    await listar();
    const m = new Map();
    (cache || []).forEach((t) => { const k = chaveT(t); if (!k) return; const r = m.get(k) || { f: 0, n: 0 }; r.n++; if (t.feito) r.f++; m.set(k, r); });
    return m;
  }

  window.Tarefas = { abrir, miniInicio, blocoLigado, montarLista, sugerirLista, dePubli, resumo };
})();
