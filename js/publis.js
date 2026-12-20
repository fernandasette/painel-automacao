// =====================================================================
// publis.js: página Publis (#/publis)
//
// Importa o CSV exportado do Trello (o arquivo é lido aqui no navegador,
// não vai pra lugar nenhum) e guarda tudo neste navegador (localStorage).
// Abas: Andamento (quadro), Mensais, Cupons, Outras listas, Finalizadas.
// =====================================================================
(function () {
  "use strict";

  let A, esc, $, $$;
  const CHAVE = "publis_v1";
  const SETA = "→";

  // Etapas conhecidas (casadas pelo começo do nome da lista no Trello)
  const ETAPAS = [
    ["esperando", "Esperando produto", "esperando chegar", "andamento"],
    ["roteiro", "Roteiro", "triagem", "andamento"],
    ["gravar", "Gravar", "gravar", "andamento"],
    ["editando", "Editando", "em andamento", "andamento"],
    ["pronto", "Pronto pra postar", "pronto pra postar", "andamento"],
    ["postado", "Postado · a receber", "postado", "andamento"],
    ["recebidos", "Recebidos", "recebidos", "outras"],
    ["tiktok", "TikTok Shop", "tiktok shop", "outras"],
    ["edicao", "Demandas de edição", "demandas edi", "outras"],
    ["organicos", "Conteúdos orgânicos", "conteúdos orgânicos", "outras"],
    ["afazer", "A fazer", "", "outras"],
    ["mensal", "Mensais", "mensal", "mensais"],
    ["cupons", "Cupons e comissões", "comissionamentos", "cupons"],
    ["finalizado", "Finalizado (pago)", "finalizado", "finalizadas"],
  ];
  const ETAPA = Object.fromEntries(ETAPAS.map(([id, nome, , aba]) => [id, { id, nome, aba }]));
  const CORES_ETAPA = { esperando: "lavanda", roteiro: "manteiga", gravar: "rosinha", editando: "pessego", pronto: "salvia", postado: "salvia" };
  const AGENCIAS = ["MIS", "MIStery", "Moxy", "Agência Allfluence", "The Insiders", "DANILO"];
  const TIPOS = ["Paga", "Permuta", "Permuta/Comissão"];

  // ------------------------------------------------------------------
  // Dados
  // ------------------------------------------------------------------
  const ler = () => {
    try {
      const d = JSON.parse(localStorage.getItem(CHAVE)) || null;
      // importações antigas tinham id aleatório: troca pelo id fixo do cartão
      if (d && d.publis) d.publis.forEach((p) => { const t = p.origem === "trello" && idTrello(p.link); if (t && p.id !== t) p.id = t; });
      return d;
    } catch { return null; }
  };
  let dados = null; // { importadoEm, publis: [...] }
  const salvar = () => localStorage.setItem(CHAVE, JSON.stringify(dados));
  const nid = () => "p" + Math.random().toString(36).slice(2, 10);
  const semAc = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  /** CSV com ; e aspas (aceita quebra de linha dentro das aspas). */
  function lerCSV(txt) {
    txt = txt.replace(/^﻿/, "");
    const linhas = []; let campo = "", linha = [], aspas = false;
    const sep = (txt.split("\n")[0].match(/;/g) || []).length >= (txt.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (aspas) {
        if (c === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
        else campo += c;
      } else if (c === '"') aspas = true;
      else if (c === sep) { linha.push(campo); campo = ""; }
      else if (c === "\n") { linha.push(campo.replace(/\r$/, "")); linhas.push(linha); linha = []; campo = ""; }
      else campo += c;
    }
    if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
    const [cab, ...resto] = linhas;
    return resto.filter((l) => l.some((x) => x.trim())).map((l) => Object.fromEntries(cab.map((h, k) => [h.trim(), l[k] || ""])));
  }

  function etapaDaLista(nome) {
    const n = semAc(nome).trim();
    if (!n) return "afazer";
    const e = ETAPAS.find(([, , chave]) => chave && n.startsWith(semAc(chave)));
    return e ? e[0] : "afazer";
  }

  /** "Mês Outubro: [ ] Vídeo; [x] Carrossel | Mês Novembro: ..." */
  function lerChecklists(txt) {
    return String(txt || "").split(" | ").map((g) => {
      const i = g.indexOf(":");
      if (i < 0) return null;
      const itens = g.slice(i + 1).split(";").map((x) => x.trim()).filter(Boolean).map((x) => ({ t: x.replace(/^\[[ x]\]\s*/i, ""), ok: /^\[x\]/i.test(x) }));
      return itens.length ? { nome: g.slice(0, i).trim(), itens } : null;
    }).filter(Boolean);
  }

  /** Valor a partir da descrição: R$360, $240, "350" numa linha sozinha. */
  function lerValor(desc, etiquetas) {
    const d = String(desc || "");
    let m = d.match(/(R\$|US\$|\$)\s?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/);
    let moeda = null, num = null;
    if (m) { moeda = m[1] === "R$" ? "BRL" : "USD"; num = Number(m[2].replace(/\./g, "").replace(",", ".")); }
    else if ((m = d.match(/^\s*(\d{2,5})\s*$/m))) { moeda = "BRL"; num = Number(m[1]); }
    if (num !== null && etiquetas.includes("Dólar $$") && !/R\$/.test(m[0])) moeda = "USD";
    return { valor: num, moeda };
  }
  const dataBR = (s) => { const m = String(s || "").match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };

  function cupomDoTitulo(titulo, desc) {
    const codigos = [...titulo.matchAll(/(\S+)🏷️/g)].map((m) => m[1]);
    const marca = titulo.replace(/\S+🏷️/g, "").replace(/[:\s]+$/, "").trim();
    const link = (String(desc).match(/https?:\/\/\S+/) || [""])[0];
    return { marca, codigos, link };
  }

  const idTrello = (link) => { const m = String(link || "").match(/trello\.com\/c\/([A-Za-z0-9]+)/); return m ? "t" + m[1] : ""; };

  function importar(linhas) {
    const publis = linhas.map((r) => {
      const etiquetas = String(r["Etiquetas"] || "").split(",").map((x) => x.trim()).filter(Boolean);
      const titulo = String(r["Cartão"] || "").trim();
      const desc = String(r["Descrição"] || "").trim();
      const etapa = etapaDaLista(r["Lista"]);
      const { valor, moeda } = lerValor(desc, etiquetas);
      const p = {
        // id fixo pelo link do cartão: importar de novo não desliga as tarefas da publi
        id: idTrello(r["Link"]) || nid(), titulo, etapa, lista: r["Lista"] || "",
        descricao: desc, prazo: dataBR(r["Prazo"]), concluido: /^sim$/i.test(r["Concluído"] || ""),
        tipo: TIPOS.slice().reverse().find((t) => etiquetas.includes(t)) || (etiquetas.includes("Orgânico") ? "Orgânico" : ""),
        agencia: AGENCIAS.filter((a) => etiquetas.includes(a)).join(", "),
        etiquetas: etiquetas.filter((e) => !TIPOS.includes(e) && !AGENCIAS.includes(e)),
        valor, moeda, entregas: lerChecklists(r["Checklists"]),
        atividade: dataBR(r["Última atividade"]), link: r["Link"] || "", origem: "trello",
      };
      if (etapa === "cupons") p.cupom = cupomDoTitulo(titulo, desc);
      return p;
    }).filter((p) => p.titulo);
    return publis;
  }

  /** Copia os roteiros longos pra página Roteiros (sem repetir). */
  function copiarRoteiros(publis) {
    let lista; try { lista = JSON.parse(localStorage.getItem("roteiros_v1")) || []; } catch { lista = []; }
    const ja = new Set(lista.map((r) => r.origemId || semAc(r.titulo)));
    let n = 0;
    publis.filter((p) => p.descricao.length > 400 && /(roteiro|gancho|take|cena|fala|frase|cta)/i.test(p.descricao)).forEach((p) => {
      const chave = "trello:" + p.link;
      if (ja.has(chave) || ja.has(semAc(p.titulo))) return;
      const limpo = p.descricao.replace(/\*\*|__|^#+\s*/gm, "").replace(/‌/g, "").replace(/\n{3,}/g, "\n\n").trim();
      lista.push({ id: "r" + Math.random().toString(36).slice(2, 10), titulo: p.titulo, gancho: "", corpo: limpo, cta: "", em: Date.now(), origemId: chave, origem: "Trello" });
      n++;
    });
    localStorage.setItem("roteiros_v1", JSON.stringify(lista));
    return n;
  }

  // ------------------------------------------------------------------
  // Formatação
  // ------------------------------------------------------------------
  const dinheiro = (v, moeda) => (v === null || v === undefined ? "" : (moeda === "USD" ? "US$ " : "R$ ") + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }));
  const dataCurta = (iso) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(2, 4) : "");
  const progresso = (p) => {
    const itens = (p.entregas || []).flatMap((g) => g.itens);
    return itens.length ? { feitos: itens.filter((i) => i.ok).length, total: itens.length } : null;
  };
  const vencido = (p) => p.prazo && !p.concluido && p.prazo < new Date().toISOString().slice(0, 10);

  // ------------------------------------------------------------------
  // Tela
  // ------------------------------------------------------------------
  const ui = { aba: "andamento", busca: "" };

  function cartao(p) {
    const pr = progresso(p);
    return `
      <button class="pb-card ${p.concluido ? "feito" : ""}" data-publi="${p.id}">
        <div class="pb-card-topo">${p.tipo ? `<span class="pg-tag ${p.tipo === "Paga" ? "publi" : ""}">${esc(p.tipo)}</span>` : ""}${p.agencia ? `<span class="pg-tag">${esc(p.agencia)}</span>` : ""}${p.concluido ? '<span class="pb-ok" title="Concluído">✓</span>' : ""}</div>
        <b>${esc(p.titulo)}</b>
        <div class="pb-card-rodape">
          <span class="${vencido(p) ? "pb-vencido" : ""}">${p.prazo ? "📅 " + dataCurta(p.prazo) : ""}</span>
          <span>${pr ? `${pr.feitos}/${pr.total}` : ""}${p.valor !== null && p.valor !== undefined ? ` <b>${dinheiro(p.valor, p.moeda)}</b>` : ""}</span>
        </div>
      </button>`;
  }

  function totais(lista) {
    const soma = (m) => lista.filter((p) => p.moeda === m && typeof p.valor === "number").reduce((s, p) => s + p.valor, 0);
    const brl = soma("BRL"), usd = soma("USD");
    return [brl ? dinheiro(brl, "BRL") : "", usd ? dinheiro(usd, "USD") : ""].filter(Boolean).join(" + ") || "—";
  }

  function telaVazia(pag) {
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Medir", titulo: "Suas <em>publis</em>", sub: "Cada campanha com entregas, prazos e onde está o dinheiro." })}
      <section class="pl-card pb-importar">
        <span class="sobre">Começar</span>
        <h2 class="tit-serif">Trazer do <em>Trello</em></h2>
        <p class="pl-txt">No Trello: abra o quadro → <b>Menu (⋯)</b> → <b>Imprimir, exportar e compartilhar</b> → <b>Exportar como CSV</b>. Depois escolha o arquivo aqui.</p>
        <p class="pequeno">O arquivo é lido aqui no seu navegador e não é enviado pra lugar nenhum. Por enquanto as publis ficam guardadas só neste aparelho.</p>
        <label class="btn primario pb-arquivo">Escolher arquivo do Trello<input type="file" accept=".csv,text/csv" data-csv hidden></label>
        <button class="btn fantasma" data-nova>Começar do zero</button>
      </section>`;
  }

  function tela(pag) {
    if (!dados || !dados.publis) return telaVazia(pag);
    const P = dados.publis;
    const n = (aba) => P.filter((p) => ETAPA[p.etapa].aba === aba).length;
    const abas = [["andamento", "Andamento"], ["mensais", "Mensais"], ["cupons", "Cupons"], ["outras", "Outras listas"], ["finalizadas", "Finalizadas"]];
    const aReceber = P.filter((p) => p.etapa === "postado");
    const ano = String(new Date().getFullYear());
    const doAno = P.filter((p) => p.etapa === "finalizado" && (p.prazo || p.atividade || "").startsWith(ano));
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Medir", titulo: "Suas <em>publis</em>", sub: "Cada campanha com entregas, prazos e onde está o dinheiro.",
        acoes: `<label class="btn" title="Importar de novo (substitui o que veio do Trello)">Importar CSV<input type="file" accept=".csv,text/csv" data-csv hidden></label><button class="btn" data-backup>Baixar cópia</button><button class="btn primario" data-nova>+ Nova publi</button>` })}
      <div class="pl-kpis pb-kpis">
        <section class="pl-card pl-kpi"><span class="sobre">Em andamento</span><span class="pl-kpi-num">${n("andamento") - aReceber.length}</span><p class="pl-kpi-rodape">do roteiro até pronto pra postar</p></section>
        <section class="pl-card pl-kpi"><span class="sobre">A receber</span><span class="pl-kpi-num pb-dinheiro">${totais(aReceber)}</span><p class="pl-kpi-rodape">${aReceber.length} postada${aReceber.length === 1 ? "" : "s"} esperando pagamento</p></section>
        <section class="pl-card pl-kpi"><span class="sobre">Finalizadas em ${ano}</span><span class="pl-kpi-num pb-dinheiro">${totais(doAno)}</span><p class="pl-kpi-rodape">${doAno.length} publi${doAno.length === 1 ? "" : "s"} · só as que têm valor anotado</p></section>
      </div>
      <div class="pb-barra">
        <div class="segmentos" role="tablist">${abas.map(([id, nome]) => `<button type="button" data-aba="${id}" class="${ui.aba === id ? "ativo" : ""}">${nome} <small>${n(id)}</small></button>`).join("")}</div>
        <input class="campo pb-busca" id="pb-busca" type="search" placeholder="Pesquisar marca, briefing, cupom..." value="${esc(ui.busca)}">
      </div>
      <div id="pb-conteudo"></div>
      <p class="pequeno pg-nota">Guardado só neste navegador${dados.importadoEm ? ` · importado do Trello em ${new Date(dados.importadoEm).toLocaleDateString("pt-BR")}` : ""}. Use "Baixar cópia" de vez em quando pra ter um backup.</p>`;
    desenharConteudo();
  }

  function filtrar(lista) {
    const termos = semAc(ui.busca).split(/\s+/).filter(Boolean);
    if (!termos.length) return lista;
    return lista.filter((p) => { const t = semAc([p.titulo, p.descricao, p.agencia, p.tipo, ...(p.etiquetas || [])].join(" ")); return termos.every((w) => t.includes(w)); });
  }

  function desenharConteudo() {
    const box = $("#pb-conteudo");
    if (!box) return;
    const P = filtrar(dados.publis);
    const daEtapa = (id) => P.filter((p) => p.etapa === id);
    if (ui.aba === "andamento") {
      const cols = ETAPAS.filter(([, , , aba]) => aba === "andamento");
      box.innerHTML = `<div class="pg-kanban pb-kanban">${cols.map(([id, nome]) => {
        const l = daEtapa(id);
        return `<section class="pg-kcol" style="--bg:var(--${CORES_ETAPA[id]})"><div class="pg-kcol-topo"><b>${nome}</b><span>${l.length}</span></div>${l.map(cartao).join("")}<button class="pg-add pb-add" data-nova="${id}">+ Adicionar</button></section>`;
      }).join("")}</div>`;
      return;
    }
    if (ui.aba === "cupons") {
      const l = daEtapa("cupons");
      box.innerHTML = l.length ? `<div class="pb-cupons">${l.map((p) => {
        const c = p.cupom || { marca: p.titulo, codigos: [], link: "" };
        return `<section class="pl-card pb-cupom">
          <div class="pb-cupom-topo"><h3 class="tit-serif">${esc(c.marca || p.titulo)}</h3><button class="btn fantasma pequeno" data-publi="${p.id}">Editar</button></div>
          <div class="pb-codigos">${c.codigos.map((k) => `<button class="pb-codigo" data-copiar="${esc(k)}" title="Copiar">${esc(k)}<span>copiar</span></button>`).join("")}
          ${c.link ? `<button class="pb-codigo link" data-copiar="${esc(c.link)}" title="Copiar link">link<span>copiar</span></button>` : ""}</div>
          ${p.tipo ? `<span class="pg-tag">${esc(p.tipo)}</span>` : ""}
        </section>`;
      }).join("")}</div>` : vazio("Nenhum cupom por aqui.");
      return;
    }
    if (ui.aba === "mensais") {
      const l = daEtapa("mensal");
      box.innerHTML = l.length ? `<div class="pg-publis">${l.map((p) => {
        const pr = progresso(p);
        return `<section class="pl-card pg-publi pb-mensal" data-publi="${p.id}">
          <div class="pg-publi-topo"><div><h3 class="tit-serif">${esc(p.titulo)}</h3><span class="pequeno">${esc([p.tipo, p.agencia].filter(Boolean).join(" · "))}</span></div>${p.valor !== null && p.valor !== undefined ? `<b>${dinheiro(p.valor, p.moeda)}</b>` : ""}</div>
          ${p.descricao ? `<p class="pb-resumo">${esc(p.descricao.slice(0, 140))}${p.descricao.length > 140 ? "…" : ""}</p>` : ""}
          ${pr ? `<span class="sobre">Entregas · ${pr.feitos} de ${pr.total}</span><div class="pl-progresso"><i style="width:${Math.round((pr.feitos / pr.total) * 100)}%"></i></div>` : ""}
        </section>`;
      }).join("")}</div>` : vazio("Nenhum contrato mensal.");
      return;
    }
    if (ui.aba === "outras") {
      const grupos = ETAPAS.filter(([, , , aba]) => aba === "outras");
      box.innerHTML = grupos.map(([id, nome]) => {
        const l = daEtapa(id);
        if (!l.length) return "";
        return `<h3 class="pb-grupo">${nome} <span>${l.length}</span></h3><div class="pb-grade">${l.map(cartao).join("")}</div>`;
      }).join("") || vazio("Nada por aqui.");
      return;
    }
    // finalizadas: lista em tabela
    const l = daEtapa("finalizado").sort((a, b) => (b.prazo || b.atividade || "").localeCompare(a.prazo || a.atividade || ""));
    box.innerHTML = l.length ? `
      <section class="pl-card pb-tabela-card">
        <div class="pb-tabela-topo"><span class="sobre">${l.length} publis · total anotado ${totais(l)}</span></div>
        <div class="pb-tabela">
          <div class="pb-linha pb-cab"><span>Publi</span><span>Tipo</span><span>Data</span><span>Valor</span></div>
          ${l.map((p) => `<button class="pb-linha" data-publi="${p.id}"><span><b>${esc(p.titulo)}</b>${p.agencia ? ` <small>${esc(p.agencia)}</small>` : ""}</span><span>${esc(p.tipo)}</span><span>${dataCurta(p.prazo || p.atividade)}</span><span>${dinheiro(p.valor, p.moeda)}</span></button>`).join("")}
        </div>
      </section>` : vazio("Nenhuma publi finalizada.");
  }
  const vazio = (t) => `<div class="pl-card pg-vazio">${t}</div>`;

  // ------------------------------------------------------------------
  // Detalhe / edição
  // ------------------------------------------------------------------
  async function abrirPubli(p, nova = false) {
    const copia = JSON.parse(JSON.stringify(p));
    const r = await A.modal(`
      <div class="pb-modal">
        <span class="sobre">${nova ? "Nova publi" : esc(ETAPA[p.etapa].nome)}${p.origem === "trello" ? " · veio do Trello" : ""}</span>
        <input class="campo pb-modal-tit" data-c="titulo" value="${esc(p.titulo)}" placeholder="Marca / campanha">
        <div class="pb-modal-grade">
          <div class="grupo"><label>Etapa</label><select class="campo" data-c="etapa">${ETAPAS.map(([id, nome]) => `<option value="${id}" ${id === p.etapa ? "selected" : ""}>${nome}</option>`).join("")}</select></div>
          <div class="grupo"><label>Tipo</label><select class="campo" data-c="tipo">${["", ...TIPOS, "Orgânico"].map((t) => `<option ${t === p.tipo ? "selected" : ""}>${t}</option>`).join("")}</select></div>
          <div class="grupo"><label>Valor</label><div class="linha"><select class="campo pb-moeda" data-c="moeda"><option value="BRL" ${p.moeda !== "USD" ? "selected" : ""}>R$</option><option value="USD" ${p.moeda === "USD" ? "selected" : ""}>US$</option></select><input class="campo" type="number" step="0.01" min="0" data-c="valor" value="${p.valor ?? ""}"></div></div>
          <div class="grupo"><label>Prazo</label><input class="campo" type="date" data-c="prazo" value="${esc(p.prazo || "")}"></div>
          <div class="grupo"><label>Agência / parceiro</label><input class="campo" data-c="agencia" value="${esc(p.agencia || "")}" placeholder="MIS, Moxy..."></div>
          <div class="grupo pb-modal-check"><label class="interruptor"><input type="checkbox" data-c="concluido" ${p.concluido ? "checked" : ""}><span class="trilho"></span><span class="txt"><b>Concluído</b></span></label></div>
        </div>
        ${(p.entregas || []).length ? `<div class="pb-entregas">${p.entregas.map((g, gi) => `
          <div class="pb-entrega-grupo"><span class="sobre">${esc(g.nome)}</span>${g.itens.map((it, ii) => `
            <label class="pb-item"><input type="checkbox" data-item="${gi}.${ii}" ${it.ok ? "checked" : ""}><span>${esc(it.t)}</span></label>`).join("")}</div>`).join("")}</div>` : ""}
        ${!nova && window.Tarefas ? `<div class="tf-bloco" id="pb-tarefas"></div>` : ""}
        <div class="grupo"><label>Briefing / anotações</label><textarea class="campo pb-desc" data-c="descricao" rows="8">${esc(p.descricao || "")}</textarea></div>
        ${p.link ? `<a class="pl-link" href="${esc(p.link)}" target="_blank" rel="noopener">Abrir no Trello ${SETA}</a>` : ""}
      </div>
      <div class="acoes">
        ${nova ? "" : `<button class="btn fantasma perigo" data-acao="fim:apagar" style="margin-right:auto">Apagar</button>`}
        <button class="btn" data-acao="fim:cancelar">Cancelar</button><button class="btn primario" data-acao="fim:ok">Salvar</button>
      </div>`, {
      largo: true,
      aoAbrir: (el) => {
        if (!nova && window.Tarefas) Tarefas.blocoLigado(A.$("#pb-tarefas", el), Tarefas.dePubli(p));
        el.addEventListener("input", (e) => {
          const c = e.target.dataset.c, it = e.target.dataset.item;
          if (it) { const [g, i] = it.split(".").map(Number); copia.entregas[g].itens[i].ok = e.target.checked; return; }
          if (!c) return;
          copia[c] = e.target.type === "checkbox" ? e.target.checked : c === "valor" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value;
        });
        el.addEventListener("change", (e) => { if (e.target.dataset.c === "etapa" || e.target.dataset.c === "tipo" || e.target.dataset.c === "moeda") copia[e.target.dataset.c] = e.target.value; });
      },
    });
    if (r === "apagar") {
      if (!(await A.confirmar("Apagar publi?", `"${p.titulo}" será apagada deste navegador.`, { sim: "Apagar", perigo: true }))) return false;
      dados.publis = dados.publis.filter((x) => x.id !== p.id); salvar(); return true;
    }
    if (r !== "ok") return false;
    if (!copia.titulo.trim()) { A.toast("Dê um nome pra publi"); return false; }
    if (copia.etapa === "cupons" && !copia.cupom) copia.cupom = cupomDoTitulo(copia.titulo, copia.descricao);
    if (nova) dados.publis.unshift(copia);
    else dados.publis = dados.publis.map((x) => (x.id === p.id ? copia : x));
    salvar(); return true;
  }

  async function lerArquivo(arq, pag) {
    try {
      const linhas = lerCSV(await arq.text());
      if (!linhas.length || !("Cartão" in linhas[0])) { A.alerta("Esse arquivo não parece do Trello", "Exporte o quadro como <b>CSV</b> pelo menu do Trello e escolha o arquivo de novo."); return; }
      const novas = importar(linhas);
      const manuais = dados && dados.publis ? dados.publis.filter((p) => p.origem !== "trello") : [];
      if (dados && dados.publis && dados.publis.some((p) => p.origem === "trello")) {
        if (!(await A.confirmar("Importar de novo?", "O que veio do Trello antes será trocado por este arquivo. As publis que você criou aqui ficam.", { sim: "Importar" }))) return;
      }
      dados = { importadoEm: Date.now(), publis: [...manuais, ...novas] };
      salvar();
      const nr = copiarRoteiros(novas);
      A.toast(`${novas.length} cartões importados ✓${nr ? ` · ${nr} roteiros copiados` : ""}`, 4200);
      tela(pag);
    } catch (e) {
      console.error(e);
      A.toast("Não deu pra ler esse arquivo");
    }
  }

  function ligar(pag) {
    pag.onchange = (e) => { if (e.target.matches("[data-csv]") && e.target.files[0]) lerArquivo(e.target.files[0], pag); };
    pag.oninput = (e) => { if (e.target.id === "pb-busca") { ui.busca = e.target.value; desenharConteudo(); } };
    pag.onclick = async (e) => {
      const b = (q) => e.target.closest(q);
      let x;
      if ((x = b("[data-aba]"))) { ui.aba = x.dataset.aba; $$("[data-aba]").forEach((y) => y.classList.toggle("ativo", y === x)); desenharConteudo(); return; }
      if ((x = b("[data-copiar]"))) {
        try { await navigator.clipboard.writeText(x.dataset.copiar); A.toast(`${x.dataset.copiar.length > 30 ? "Link" : x.dataset.copiar} copiado ✓`); } catch { A.toast("Não deu pra copiar"); }
        return;
      }
      if ((x = b("[data-nova]"))) {
        if (!dados) dados = { importadoEm: null, publis: [] };
        const etapa = x.dataset.nova && ETAPA[x.dataset.nova] ? x.dataset.nova : "roteiro";
        const p = { id: nid(), titulo: "", etapa, descricao: "", prazo: "", concluido: false, tipo: "Paga", agencia: "", etiquetas: [], valor: null, moeda: "BRL", entregas: [], link: "", origem: "painel" };
        if (await abrirPubli(p, true)) tela(pag);
        else if (!dados.publis.length) { dados = null; }
        return;
      }
      if ((x = b("[data-publi]"))) {
        const p = dados.publis.find((y) => y.id === x.dataset.publi);
        if (p && (await abrirPubli(p))) tela(pag);
        return;
      }
      if (b("[data-backup]")) {
        const blob = new Blob([JSON.stringify(dados, null, 1)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = `publis-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    };
  }

  function abrir(pag) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    dados = ler();
    pag.classList.add("larga");
    tela(pag);
    ligar(pag);
  }

  /** Abre uma publi pelo id (usado pelo Quadro de produção). Devolve true se mudou. */
  async function editar(id) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    dados = ler();
    const p = dados && dados.publis ? dados.publis.find((x) => x.id === id) : null;
    if (!p) { A.toast("Essa publi não está neste navegador"); return false; }
    return abrirPubli(p);
  }

  window.Publis = { abrir, editar };
})();
