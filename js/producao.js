// =====================================================================
// Quadro de produção: cada conteúdo orgânico da ideia até o post.
//
// - Conteúdos guardados no Supabase (tabela "conteudos", sql/09_producao.sql).
//   Sem a tabela (ou no modo de teste) ficam neste navegador e sobem pro
//   banco quando ela existir.
// - As publis em andamento (página Publis, deste navegador) aparecem no
//   quadro com a etiqueta "Publi". Arrastar muda a etapa delas lá também.
// - Dia de gravar e dia de postar viram compromisso na Google Agenda
//   automaticamente (agenda "Gravar conteúdos", ou a principal).
// - Cada conteúdo pode ter tarefas (as mesmas da página Tarefas).
//
// window.Producao = { abrir, miniInicio, criarDeIdeia }
// =====================================================================
(function () {
  "use strict";

  let A, esc, $, $$;
  const CHAVE = "producao_v1";
  const CAMPOS = ["id", "titulo", "formato", "etapa", "data_gravar", "hora_gravar", "data_postar", "hora_postar", "legenda", "hashtags", "notas", "roteiro_id", "roteiro_titulo", "evento_gravar", "evento_postar", "ordem", "criado_em", "atualizado_em"];

  const COLS = [
    ["ideia", "Ideia", "lavanda"], ["roteiro", "Roteiro", "manteiga"], ["gravar", "Gravar", "rosinha"],
    ["editar", "Editar", "pessego"], ["pronto", "Pronto pra postar", "salvia"], ["postado", "Postado", "creme"],
  ];
  const NOME_COL = Object.fromEntries(COLS.map(([id, n]) => [id, n]));
  const FORMATOS = [["Reels", "#E0457F"], ["Carrossel", "#8E6CEF"], ["Foto", "#F39C4B"], ["Stories", "#2EA8A0"], ["TikTok", "#231F20"], ["YouTube", "#D63A3A"]];
  const COR_FORMATO = Object.fromEntries(FORMATOS);
  // etapa da publi (página Publis) <-> coluna do quadro
  const PUBLI_COL = { esperando: "ideia", roteiro: "roteiro", gravar: "gravar", editando: "editar", pronto: "pronto", postado: "postado" };
  const COL_PUBLI = { ideia: "esperando", roteiro: "roteiro", gravar: "gravar", editar: "editando", pronto: "pronto", postado: "postado" };

  const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const SETA = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const deYmd = (s) => { const [a, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(a, m - 1, d); };
  const hoje0 = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const difDias = (s) => Math.round((deYmd(s) - hoje0()) / 864e5);
  const dataCurta = (s) => { const n = difDias(s), d = deYmd(s); return n === 0 ? "hoje" : n === 1 ? "amanhã" : n === -1 ? "ontem" : `${SEMANA_CURTA[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
  const somaMin = (hm, min) => { const [h, m] = hm.split(":").map(Number); const t = (h * 60 + m + min) % 1440; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
  const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => ((Math.random() * 16) | 0).toString(16)));
  const lerJSON = (k, padrao) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? padrao : v; } catch { return padrao; } };

  // ------------------------------------------------------------------
  // Banco
  // ------------------------------------------------------------------
  let modo = null, problema = "", cache = null, iniciando = null;

  function limpar(c) {
    const o = {};
    for (const k of CAMPOS) o[k] = c[k] === undefined ? null : c[k];
    o.formato = o.formato || "Reels";
    o.etapa = COLS.some(([id]) => id === o.etapa) ? o.etapa : "ideia";
    for (const k of ["data_gravar", "hora_gravar", "data_postar", "hora_postar", "roteiro_id", "roteiro_titulo"]) if (!o[k]) o[k] = null;
    for (const k of ["legenda", "hashtags", "notas"]) o[k] = o[k] || "";
    o.ordem = Number(o.ordem) || 0;
    return o;
  }

  function iniciar() {
    if (modo) return Promise.resolve();
    if (!iniciando) iniciando = (async () => {
      if (A.MODO_LOCAL || !A.sb) { modo = "local"; return; }
      const { error } = await A.sb.from("conteudos").select("id").limit(1);
      if (error) {
        console.warn("conteudos:", error);
        modo = "local";
        problema = /PGRST205|42P01|does not exist|schema cache|Could not find/i.test(`${error.code} ${error.message}`) ? "sem_tabela" : "erro";
        return;
      }
      modo = "banco";
      const locais = lerJSON(CHAVE, []);
      if (locais.length) {
        const { error: e } = await A.sb.from("conteudos").upsert(locais.map(limpar));
        if (!e) { localStorage.removeItem(CHAVE); A.toast(`${locais.length} conteúdos deste navegador foram pro banco ✓`); }
      }
    })();
    return iniciando;
  }

  async function listar(forcar) {
    await iniciar();
    if (cache && !forcar) return cache;
    if (modo === "local") cache = lerJSON(CHAVE, []);
    else {
      const { data, error } = await A.sb.from("conteudos").select("*").limit(2000);
      if (error) { A.toast("Não deu pra carregar o quadro"); cache = cache || []; } else cache = data || [];
    }
    return cache;
  }

  async function gravar(c) {
    await iniciar();
    const linha = limpar({ ...c, id: c.id || novoId(), criado_em: c.criado_em || new Date().toISOString(), atualizado_em: new Date().toISOString() });
    if (modo === "local") localStorage.setItem(CHAVE, JSON.stringify([...lerJSON(CHAVE, []).filter((x) => x.id !== linha.id), linha]));
    else {
      const { error } = await A.sb.from("conteudos").upsert(linha);
      if (error) { A.toast("Não deu pra salvar: " + error.message); return null; }
    }
    if (cache) cache = [...cache.filter((x) => x.id !== linha.id), linha];
    return linha;
  }

  async function remover(c) {
    await iniciar();
    if (modo === "local") localStorage.setItem(CHAVE, JSON.stringify(lerJSON(CHAVE, []).filter((x) => x.id !== c.id)));
    else {
      const { error } = await A.sb.from("conteudos").delete().eq("id", c.id);
      if (error) { A.toast("Não deu pra apagar: " + error.message); return false; }
    }
    if (cache) cache = cache.filter((x) => x.id !== c.id);
    return true;
  }

  // ------------------------------------------------------------------
  // Google Agenda (automático)
  // ------------------------------------------------------------------
  const api = () => (window.Planner && Planner.api ? Planner.api() : null);
  let googleOk = null;
  async function googleConectada() {
    if (googleOk !== null) return googleOk;
    const p = api();
    if (!p) return (googleOk = false);
    const st = await p.Agenda.status();
    return (googleOk = !!(st && st.conectado));
  }
  async function agendaDeGravar() {
    const p = api();
    if (!p.agendas().length) await p.Agenda.agendas();
    const ags = p.agendas().filter((a) => a.editavel);
    return (ags.find((a) => /gravar/i.test(a.nome)) || ags.find((a) => a.principal) || ags[0] || {}).id || "primary";
  }

  /** Deixa o compromisso de gravar/postar na agenda igual ao conteúdo. */
  async function sincEvento(c, tipo) {
    const campo = `evento_${tipo}`, data = c[`data_${tipo}`], hora = c[`hora_${tipo}`];
    const ev = c[campo];
    const p = api();
    if (!p || !(await googleConectada())) return;
    if (!data) {
      if (ev && ev.id) { await p.Agenda.apagar({ id: ev.id, agenda: ev.agenda }); }
      c[campo] = null;
      return;
    }
    const agenda = (ev && ev.agenda) || (await agendaDeGravar());
    const dados = {
      titulo: `${tipo === "gravar" ? "🎬 Gravar" : "📲 Postar"}: ${c.titulo}`,
      diaInteiro: !hora, data, dataFim: data,
      inicio: hora || "09:00", fim: hora ? somaMin(hora, tipo === "gravar" ? 60 : 15) : "10:00",
      local: "", descricao: `Do Kanban do painel (${c.formato}).`, agenda,
    };
    let r = await p.Agenda.salvar(ev && ev.id ? { ...dados, id: ev.id, agendaOriginal: ev.agenda } : dados);
    if (r && r.erro && ev && ev.id) r = await p.Agenda.salvar(dados); // apagado no Google: cria de novo
    if (r && r.erro) { A.toast("Não foi pra agenda: " + r.erro, 4200); return; }
    c[campo] = { agenda, id: (r && r.evento && r.evento.id) || (ev && ev.id) || null };
  }

  async function salvarConteudo(c, antes) {
    for (const tipo of ["gravar", "postar"]) {
      const mudou = !antes || ["data_", "hora_"].some((k) => (antes[k + tipo] || null) !== (c[k + tipo] || null)) || antes.titulo !== c.titulo || antes.formato !== c.formato;
      if (mudou && (c[`data_${tipo}`] || (c[`evento_${tipo}`] && c[`evento_${tipo}`].id))) await sincEvento(c, tipo);
    }
    return gravar(c);
  }

  async function apagarConteudo(c) {
    const p = api();
    if (p && (await googleConectada())) {
      for (const tipo of ["gravar", "postar"]) { const ev = c[`evento_${tipo}`]; if (ev && ev.id) await p.Agenda.apagar({ id: ev.id, agenda: ev.agenda }); }
    }
    return remover(c);
  }

  // ------------------------------------------------------------------
  // Publis (deste navegador)
  // ------------------------------------------------------------------
  function publisNoQuadro() {
    const d = lerJSON("publis_v1", null);
    return (d && d.publis ? d.publis : []).filter((p) => PUBLI_COL[p.etapa]);
  }
  function moverPubli(id, col) {
    const d = lerJSON("publis_v1", null);
    if (!d || !d.publis) return;
    const p = d.publis.find((x) => x.id === id || x.idAntigo === id);
    if (!p) return;
    p.etapa = COL_PUBLI[col];
    localStorage.setItem("publis_v1", JSON.stringify(d));
  }
  const tituloPubli = (p) => String(p.titulo || "Publi").replace(/\S+🏷️/g, "").trim();

  // ------------------------------------------------------------------
  // Ligação com as Tarefas
  // ------------------------------------------------------------------
  const ligadoDe = (c) => ({
    tipo: "conteudo", id: c.id, titulo: c.titulo, cor: COR_FORMATO[c.formato] || "#E0457F", agendaNome: "Gravar conteúdos",
    quando: c.data_gravar ? deYmd(c.data_gravar).toISOString() : c.data_postar ? deYmd(c.data_postar).toISOString() : null,
  });

  // ------------------------------------------------------------------
  // Tela
  // ------------------------------------------------------------------
  const ABAS = [["quadro", "Quadro"], ["mensais", "Mensais"], ["cupons", "Cupons"], ["outras", "Outras listas"], ["finalizadas", "Finalizadas"]];
  const abaSalva = localStorage.getItem("kanban_aba");
  const ui = { filtro: localStorage.getItem("producao_filtro") || "tudo", postadosTodos: false, aba: ABAS.some(([id]) => id === abaSalva) ? abaSalva : "quadro" };

  /** Quadro de conteúdo ou uma das listas das publis (mensais, cupons...), que vêm do Financeiro. */
  function mostrarAba() {
    $$("[data-pd-aba]").forEach((b) => { b.classList.toggle("ativo", b.dataset.pdAba === ui.aba); b.setAttribute("aria-selected", String(b.dataset.pdAba === ui.aba)); });
    const quadro = ui.aba === "quadro";
    $("#pd-area-quadro").hidden = !quadro;
    const sec = $("#pd-secao");
    sec.hidden = quadro;
    const novo = $("[data-novo]"); if (novo) novo.hidden = !quadro;
    if (!quadro && window.Publis && Publis.mostrarAba) Publis.mostrarAba(sec, ui.aba);
  }
  let resumoTarefas = new Map();

  function avisoHtml() {
    if (problema === "sem_tabela") return `<div class="aviso amarelo"><span class="ico">!</span><div><b>Falta um passo pra sincronizar.</b> Por enquanto o quadro fica só neste navegador. Rode o arquivo <code>sql/09_producao.sql</code> no SQL Editor do Supabase e recarregue a página: o que estiver aqui vai junto pro banco.</div></div>`;
    if (problema === "erro") return `<div class="aviso amarelo"><span class="ico">!</span><div>Não consegui falar com o banco agora, então estou guardando neste navegador. Recarregue a página mais tarde.</div></div>`;
    return "";
  }

  function datasHtml(c) {
    const partes = [];
    const passou = (s, etapaLimite) => s && difDias(s) < 0 && COLS.findIndex(([id]) => id === c.etapa) <= COLS.findIndex(([id]) => id === etapaLimite);
    if (c.data_gravar) partes.push(`<span class="${passou(c.data_gravar, "gravar") ? "pd-atraso" : ""}" title="Gravar">🎬 ${dataCurta(c.data_gravar)}${c.hora_gravar ? ` ${c.hora_gravar}` : ""}</span>`);
    if (c.data_postar) partes.push(`<span class="${passou(c.data_postar, "pronto") ? "pd-atraso" : ""}" title="Postar">📲 ${dataCurta(c.data_postar)}${c.hora_postar ? ` ${c.hora_postar}` : ""}</span>`);
    return partes.length ? `<div class="pd-datas">${partes.join("")}</div>` : "";
  }

  function cardHtml(item) {
    if (item.publi) {
      const p = item.publi;
      return `<article class="pd-card publi" data-card="p:${esc(p.id)}">
        <div class="pd-card-topo"><span class="pd-tag publi">Publi</span>${p.tipo ? `<span class="pd-tag">${esc(p.tipo)}</span>` : ""}</div>
        <b>${esc(tituloPubli(p))}</b>
        ${p.prazo ? `<div class="pd-datas"><span class="${difDias(p.prazo) < 0 && p.etapa !== "postado" ? "pd-atraso" : ""}">📅 ${dataCurta(p.prazo)}</span></div>` : ""}
        ${avancarHtml(item.col)}
      </article>`;
    }
    const c = item.c;
    const r = resumoTarefas.get(`conteudo:${c.id}`);
    return `<article class="pd-card" data-card="c:${esc(c.id)}">
      <div class="pd-card-topo"><span class="pd-tag" style="--cor:${COR_FORMATO[c.formato] || "#E0457F"}">${esc(c.formato)}</span>${c.roteiro_titulo ? `<span class="pd-tag claro" title="Tem roteiro">📝 roteiro</span>` : ""}</div>
      <b>${esc(c.titulo)}</b>
      ${datasHtml(c)}
      ${r && r.n ? `<div class="pd-tarefas"><div class="pl-progresso"><i style="width:${Math.round((r.f / r.n) * 100)}%"></i></div><span>${r.f}/${r.n}</span></div>` : ""}
      ${avancarHtml(item.col)}
    </article>`;
  }
  function avancarHtml(col) {
    const i = COLS.findIndex(([id]) => id === col);
    if (i >= COLS.length - 1) return "";
    return `<button type="button" class="pd-avancar" data-avancar title="Mover pra ${esc(COLS[i + 1][1])}" aria-label="Mover pra ${esc(COLS[i + 1][1])}">${SETA}</button>`;
  }

  function itensDoQuadro() {
    const itens = [];
    if (ui.filtro !== "publis") (cache || []).forEach((c) => itens.push({ col: c.etapa, ordem: c.ordem, quando: c.atualizado_em, c }));
    if (ui.filtro !== "organicos") publisNoQuadro().forEach((p, i) => itens.push({ col: PUBLI_COL[p.etapa], ordem: 1e9 + i, quando: p.atividade || "", publi: p }));
    return itens;
  }

  async function abrir(pag) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    pag.classList.add("larga");
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Planejar", titulo: "Seu <em>kanban</em>", sub: "Do roteiro ao post: cada conteúdo e cada publi num quadro só, igual ao Trello.", acoes: `<button class="btn primario" data-novo>+ Conteúdo</button>` })}
      <div id="pd-aviso"></div>
      <div class="segmentos pd-abas" role="tablist" aria-label="Partes do Kanban">
        ${ABAS.map(([id, n]) => `<button type="button" role="tab" data-pd-aba="${id}" class="${ui.aba === id ? "ativo" : ""}" aria-selected="${ui.aba === id}">${n}</button>`).join("")}
      </div>
      <div id="pd-secao" hidden></div>
      <div id="pd-area-quadro">
      <div class="pd-barra">
        <div class="segmentos" role="group" aria-label="Mostrar">
          ${[["tudo", "Tudo"], ["organicos", "Orgânicos"], ["publis", "Publis"]].map(([id, n]) => `<button type="button" data-filtro="${id}" class="${ui.filtro === id ? "ativo" : ""}">${n}</button>`).join("")}
        </div>
        <span class="pequeno" id="pd-dica">Arraste os cartões entre as colunas (no celular, segure o cartão um instante), ou toque na setinha.</span>
      </div>
      <div class="pg-kanban pd-kanban" id="pd-quadro"><p class="muted">Carregando...</p></div>
      </div>`;

    pag.onclick = async (e) => {
      const ab = e.target.closest("[data-pd-aba]");
      if (ab) { ui.aba = ab.dataset.pdAba; localStorage.setItem("kanban_aba", ui.aba); mostrarAba(); return; }
      const f = e.target.closest("[data-filtro]");
      if (f) { ui.filtro = f.dataset.filtro; localStorage.setItem("producao_filtro", ui.filtro); $$("[data-filtro]", pag).forEach((b) => b.classList.toggle("ativo", b === f)); return desenhar(); }
      if (e.target.closest("[data-novo]")) { if (await formConteudo(null)) desenhar(); return; }
      const nc = e.target.closest("[data-novo-col]");
      if (nc) { if (await formConteudo(null, { etapa: nc.dataset.novoCol })) desenhar(); return; }
      if (e.target.closest("[data-postados]")) { ui.postadosTodos = !ui.postadosTodos; return desenhar(); }
      const card = e.target.closest("[data-card]");
      if (!card) return;
      const [tipo, id] = [card.dataset.card.slice(0, 1), card.dataset.card.slice(2)];
      if (e.target.closest("[data-avancar]")) {
        const col = card.closest("[data-col]").dataset.col;
        const prox = COLS[COLS.findIndex(([c]) => c === col) + 1][0];
        await mover(tipo, id, prox, null);
        A.toast(`Foi pra ${NOME_COL[prox]} ✓`);
        return desenhar();
      }
      if (tipo === "p") { if (window.Publis && Publis.editar && (await Publis.editar(id))) desenhar(); return; }
      const c = (cache || []).find((x) => x.id === id);
      if (c && (await formConteudo(c))) desenhar();
    };
    ligarArrastar($("#pd-quadro", pag));
    mostrarAba();

    await listar(true);
    $("#pd-aviso", pag).innerHTML = avisoHtml();
    desenhar();
  }

  async function desenhar() {
    const box = $("#pd-quadro");
    if (!box) return;
    if (window.Tarefas && Tarefas.resumo) resumoTarefas = await Tarefas.resumo();
    const itens = itensDoQuadro();
    box.innerHTML = COLS.map(([id, nome, cor]) => {
      let doCol = itens.filter((it) => it.col === id).sort((a, b) => a.ordem - b.ordem);
      let escondidos = 0;
      if (id === "postado") {
        doCol.sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
        if (!ui.postadosTodos && doCol.length > 8) { escondidos = doCol.length - 8; doCol = doCol.slice(0, 8); }
      }
      return `<section class="pg-kcol pd-col" data-col="${id}" style="--bg:var(--${cor})">
        <div class="pg-kcol-topo"><b>${nome}</b><span>${doCol.length + escondidos}</span></div>
        ${doCol.map(cardHtml).join("")}
        ${escondidos || (id === "postado" && ui.postadosTodos && doCol.length > 8) ? `<button type="button" class="pg-add" data-postados>${ui.postadosTodos ? "Mostrar menos" : `Ver mais ${escondidos}`}</button>` : ""}
        ${id !== "postado" ? `<button type="button" class="pg-add" data-novo-col="${id}">+ Adicionar</button>` : ""}
      </section>`;
    }).join("");
  }

  /** Move um cartão pra outra coluna. antesDe = id do cartão que fica embaixo (ou null = fim). */
  async function mover(tipo, id, col, antesDe) {
    if (tipo === "p") { moverPubli(id, col); return; }
    const c = (cache || []).find((x) => x.id === id);
    if (!c) return;
    const noCol = (cache || []).filter((x) => x.etapa === col && x.id !== id).sort((a, b) => a.ordem - b.ordem);
    let ordem;
    const i = antesDe ? noCol.findIndex((x) => x.id === antesDe) : -1;
    if (i === -1) ordem = (noCol.length ? noCol[noCol.length - 1].ordem : 0) + 1;
    else ordem = i === 0 ? noCol[0].ordem - 1 : (noCol[i - 1].ordem + noCol[i].ordem) / 2;
    if (c.etapa === col && c.ordem === ordem) return;
    await gravar({ ...c, etapa: col, ordem });
  }

  function ligarArrastar(box) {
    if (!window.Arrastar) return;
    Arrastar.ligar(box, {
      item: "[data-card]", coluna: "[data-col]", ignorar: "[data-avancar]",
      aoSoltar: async (card, col, antesEl) => {
        const k = card.dataset.card, [tipo, id] = [k.slice(0, 1), k.slice(2)];
        const antes = antesEl && antesEl.dataset.card.startsWith("c:") ? antesEl.dataset.card.slice(2) : null;
        await mover(tipo, id, col.dataset.col, antes);
        desenhar();
      },
    });
  }

  // ------------------------------------------------------------------
  // Formulário do conteúdo
  // ------------------------------------------------------------------
  async function formConteudo(c, padrao = {}) {
    const novo = !c;
    const antes = c ? { ...c } : null;
    c = c ? { ...c } : { titulo: "", formato: "Reels", etapa: "ideia", legenda: "", hashtags: "", notas: "", ...padrao };
    const roteiros = lerJSON("roteiros_v1", []);
    const gOk = await googleConectada();
    const r = await A.modal(`
      <form class="pd-form" id="pd-form" novalidate>
        <span class="sobre">${novo ? "Novo conteúdo" : NOME_COL[c.etapa]}</span>
        <input class="campo pd-form-tit" id="pd-tit" maxlength="300" value="${esc(c.titulo)}" placeholder="Sobre o que é? Ex.: 5 cafés em BH" autocomplete="off">
        <div class="pd-formatos" role="radiogroup" aria-label="Formato">
          ${FORMATOS.map(([f, cor]) => `<label class="pd-formato" style="--cor:${cor}"><input type="radio" name="pd-formato" value="${f}" ${c.formato === f ? "checked" : ""}><span>${f}</span></label>`).join("")}
        </div>
        <div class="pd-form-grade">
          <div class="grupo"><label for="pd-etapa">Etapa</label><select class="campo" id="pd-etapa">${COLS.map(([id, n]) => `<option value="${id}" ${c.etapa === id ? "selected" : ""}>${n}</option>`).join("")}</select></div>
          <div class="grupo"><label for="pd-dg">🎬 Gravar</label><div class="linha"><input class="campo" type="date" id="pd-dg" value="${esc(c.data_gravar || "")}"><input class="campo pd-hora" type="time" id="pd-hg" value="${esc(c.hora_gravar || "")}" title="Hora (opcional)"></div></div>
          <div class="grupo"><label for="pd-dp">📲 Postar</label><div class="linha"><input class="campo" type="date" id="pd-dp" value="${esc(c.data_postar || "")}"><input class="campo pd-hora" type="time" id="pd-hp" value="${esc(c.hora_postar || "")}" title="Hora (opcional)"></div></div>
        </div>
        <p class="pequeno pd-agenda-nota">${gOk ? "📅 Os dias de gravar e postar vão sozinhos pra sua Google Agenda." : "Conecte a Google Agenda no Calendário e os dias de gravar e postar vão pra lá sozinhos."}</p>
        <div class="grupo"><label for="pd-rot">Roteiro</label>
          <div class="linha">
            <select class="campo" id="pd-rot">
              <option value="">Sem roteiro</option>
              ${roteiros.map((x) => `<option value="${esc(x.id)}" ${x.id === c.roteiro_id ? "selected" : ""}>${esc(x.titulo || "(sem título)")}</option>`).join("")}
              ${c.roteiro_id && !roteiros.some((x) => x.id === c.roteiro_id) ? `<option value="${esc(c.roteiro_id)}" selected>${esc(c.roteiro_titulo || "Roteiro")} (em outro aparelho)</option>` : ""}
            </select>
            <a class="btn contorno pequeno" href="#/roteiros" data-acao="fim:cancelar">Roteiros</a>
          </div>
        </div>
        ${!novo && window.Tarefas ? `<div class="tf-bloco" id="pd-tarefas"></div>` : ""}
        <div class="grupo"><div class="pd-rotulo"><label for="pd-leg">Legenda</label><span class="pequeno" id="pd-leg-n"></span></div>
          <textarea class="campo" id="pd-leg" rows="5" maxlength="2200" placeholder="A legenda do post">${esc(c.legenda)}</textarea></div>
        <div class="grupo"><div class="pd-rotulo"><label for="pd-hash">Hashtags</label><button type="button" class="link-btn pequeno" data-copiar-leg>Copiar legenda + hashtags</button></div>
          <textarea class="campo" id="pd-hash" rows="2" placeholder="#bh #rotina ...">${esc(c.hashtags)}</textarea></div>
        <div class="grupo"><label for="pd-notas">Anotações</label><textarea class="campo" id="pd-notas" rows="3" placeholder="Ideias de cena, referências, links...">${esc(c.notas)}</textarea></div>
        <p class="erro-login" id="pd-erro" role="alert"></p>
        <div class="acoes">
          ${novo ? "" : `<button type="button" class="btn fantasma perigo" data-acao="fim:apagar" style="margin-right:auto">Apagar</button>`}
          <button type="button" class="btn" data-acao="fim:cancelar">Cancelar</button>
          <button type="submit" class="btn primario" id="pd-salvar">Salvar</button>
        </div>
      </form>`, {
      largo: true,
      aoAbrir: (el, fechar) => {
        if (novo) setTimeout(() => $("#pd-tit", el).focus(), 30);
        if (!novo && window.Tarefas) Tarefas.blocoLigado($("#pd-tarefas", el), ligadoDe(c));
        const contar = () => { $("#pd-leg-n", el).textContent = `${$("#pd-leg", el).value.length}/2200`; };
        contar();
        $("#pd-leg", el).addEventListener("input", contar);
        $("[data-copiar-leg]", el).addEventListener("click", async () => {
          const txt = [$("#pd-leg", el).value.trim(), $("#pd-hash", el).value.trim()].filter(Boolean).join("\n\n");
          if (!txt) { A.toast("Escreva a legenda primeiro"); return; }
          try { await navigator.clipboard.writeText(txt); A.toast("Copiado ✓"); } catch { A.toast("Não deu pra copiar"); }
        });
        $("#pd-form", el).addEventListener("submit", async (e) => {
          e.preventDefault();
          const titulo = $("#pd-tit", el).value.trim();
          if (!titulo) { $("#pd-erro", el).textContent = "Dê um nome pro conteúdo."; $("#pd-tit", el).focus(); return; }
          const rot = $("#pd-rot", el).value;
          Object.assign(c, {
            titulo,
            formato: (el.querySelector("input[name=pd-formato]:checked") || {}).value || "Reels",
            etapa: $("#pd-etapa", el).value,
            data_gravar: $("#pd-dg", el).value || null, hora_gravar: $("#pd-hg", el).value || null,
            data_postar: $("#pd-dp", el).value || null, hora_postar: $("#pd-hp", el).value || null,
            roteiro_id: rot || null,
            roteiro_titulo: rot ? ((roteiros.find((x) => x.id === rot) || {}).titulo || c.roteiro_titulo || "Roteiro") : null,
            legenda: $("#pd-leg", el).value, hashtags: $("#pd-hash", el).value, notas: $("#pd-notas", el).value,
          });
          if (novo) {
            const noCol = (cache || []).filter((x) => x.etapa === c.etapa);
            c.ordem = (noCol.length ? Math.max(...noCol.map((x) => x.ordem)) : 0) + 1;
          }
          const b = $("#pd-salvar", el);
          b.disabled = true; b.textContent = "Salvando...";
          const ok = await salvarConteudo(c, antes);
          b.disabled = false; b.textContent = "Salvar";
          if (!ok) return;
          A.toast(novo ? "Conteúdo criado ✓" : "Conteúdo salvo ✓");
          fechar("salvo");
        });
      },
    });
    if (r === "apagar") {
      if (!(await A.confirmar("Apagar conteúdo?", `"${c.titulo}" sai do quadro${c.evento_gravar || c.evento_postar ? " e da sua agenda" : ""}.`, { sim: "Apagar", perigo: true }))) return false;
      return apagarConteudo(c);
    }
    return r === "salvo";
  }

  // ------------------------------------------------------------------
  // Início e Ideias
  // ------------------------------------------------------------------
  async function miniInicio(el) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    if (!el) return;
    await listar(true);
    if (!el.isConnected) return;
    const contagem = {};
    (cache || []).forEach((c) => (contagem[c.etapa] = (contagem[c.etapa] || 0) + 1));
    publisNoQuadro().forEach((p) => { const col = PUBLI_COL[p.etapa]; contagem[col] = (contagem[col] || 0) + 1; });
    // próximos 3 dias: o que gravar e o que postar
    const prox = [];
    (cache || []).forEach((c) => {
      if (c.data_gravar && ["ideia", "roteiro", "gravar"].includes(c.etapa) && difDias(c.data_gravar) <= 2) prox.push(["🎬", c.data_gravar, c.titulo]);
      if (c.data_postar && c.etapa !== "postado" && difDias(c.data_postar) <= 2) prox.push(["📲", c.data_postar, c.titulo]);
    });
    prox.sort((a, b) => a[1].localeCompare(b[1]));
    el.innerHTML = `
      <div class="pl-kanban-mini">${COLS.filter(([id]) => id !== "postado").map(([id, n, cor]) => `<a class="pl-col" href="#/producao" style="--bg:var(--${cor})"><b>${n.replace(" pra postar", "")}</b><span>${contagem[id] || 0}</span></a>`).join("")}</div>
      ${prox.length ? `<ul class="pd-mini-prox">${prox.slice(0, 4).map(([ic, d, t]) => `<li class="${difDias(d) < 0 ? "pd-atraso" : ""}"><span>${ic}</span><b>${esc(t)}</b><em>${dataCurta(d)}</em></li>`).join("")}</ul>` : ""}
      <a class="pl-link" href="#/producao">Abrir quadro ${SETA}</a>`;
  }

  async function criarDeIdeia(texto, extra = {}) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    await listar();
    const noCol = (cache || []).filter((x) => x.etapa === "ideia");
    const formato = FORMATOS.some(([f]) => f === extra.formato) ? extra.formato : "Reels";
    return !!(await gravar({ titulo: String(texto).slice(0, 300), formato, notas: String(extra.notas || ""), etapa: "ideia", ordem: (noCol.length ? Math.max(...noCol.map((x) => x.ordem)) : 0) + 1 }));
  }

  window.Producao = { abrir, miniInicio, criarDeIdeia };
})();
