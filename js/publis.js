// =====================================================================
// publis.js: página Financeiro (#/publis)
//
// Importa o CSV exportado do Trello (o arquivo é lido aqui no navegador,
// não vai pra lugar nenhum). Os dados ficam no localStorage e o js/nuvem.js
// sincroniza com a conta. Abas: Andamento (quadro com Pago), Mensais (um
// checklist e um pagamento por mês), Cupons, Outras listas (quadro), Finalizadas.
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
    ["finalizado", "Pago", "finalizado", "finalizadas"],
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
      // e GRAVA a troca (senão o Quadro de produção continua com o id velho)
      let trocou = false;
      if (d && d.publis) d.publis.forEach((p) => { const t = p.origem === "trello" && idTrello(p.link); if (t && p.id !== t) { p.idAntigo = p.id; p.id = t; trocou = true; } });
      if (d && d.publis && migrar(d)) trocou = true;
      if (trocou) localStorage.setItem(CHAVE, JSON.stringify(d));
      return d;
    } catch { return null; }
  };
  /** Ajustes de uma vez só nos dados (cada um roda uma única vez, marcado em d.migracoes). */
  function migrar(d) {
    d.migracoes = d.migracoes || [];
    let mudou = false;
    if (!d.migracoes.includes("piccal-2027")) {
      // mensal nova pedida por ela: igual ao iPad Free Notes, de jan a dez/2027, valor de cada mês em branco
      const ipad = d.publis.find((p) => p.etapa === "mensal" && /ipad/i.test(p.titulo || ""));
      if (!d.publis.some((p) => p.id === "piccal2027")) {
        let modelo = [];
        if (ipad) {
          const c = JSON.parse(JSON.stringify(ipad));
          garantirMeses(c);
          const ult = c.meses.filter((x) => x.itens.length).pop();
          modelo = ult ? ult.itens.map((x) => ({ t: x.t, ok: false })) : [];
        }
        const meses = [];
        for (let m = 1; m <= 12; m++) meses.push({ m: `2027-${String(m).padStart(2, "0")}`, ok: false, itens: modelo.map((x) => ({ ...x })), fixo: null, bonus: null });
        const i = ipad ? d.publis.indexOf(ipad) + 1 : 0;
        d.publis.splice(i, 0, {
          id: "piccal2027", titulo: "PicCal", etapa: "mensal", tipo: "Paga", moeda: "USD", valor: null,
          agencia: ipad ? ipad.agencia || "" : "", etiquetas: [], descricao: "", prazo: "", concluido: false,
          entregas: [], link: "", origem: "painel", meses,
        });
      }
      d.migracoes.push("piccal-2027");
      mudou = true;
    }
    return mudou;
  }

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
      lista.push({ id: "r" + Math.random().toString(36).slice(2, 10), titulo: p.titulo, rede: "Reels", texto: limpo, briefing: "", conversa: [], em: Date.now(), origemId: chave, origem: "Trello" });
      n++;
    });
    localStorage.setItem("roteiros_v1", JSON.stringify(lista));
    return n;
  }

  // ------------------------------------------------------------------
  // Formatação
  // ------------------------------------------------------------------
  const dinheiro = (v, moeda) => (v === null || v === undefined || v === "" ? "" : (moeda === "USD" ? "US$ " : "R$ ") + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }));
  const dataCurta = (iso) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(2, 4) : "");
  const hojeYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const progresso = (p) => {
    const itens = (p.entregas || []).flatMap((g) => g.itens);
    return itens.length ? { feitos: itens.filter((i) => i.ok).length, total: itens.length } : null;
  };
  const vencido = (p) => p.prazo && !p.concluido && p.prazo < hojeYmd();
  const ehPaga = (p) => p.tipo === "Paga";

  // ------------------------------------------------------------------
  // Mensais: um checklist e um pagamento por mês
  // ------------------------------------------------------------------
  const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const mesNome = (m) => `${NOMES_MES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
  const MES_INICIO = "2026-10", MES_FIM_MIN = "2027-12";
  const somaMes = (x) => (Number(x.fixo) || 0) + (Number(x.bonus) || 0);
  const proxMes = (m) => { let [a, n] = m.split("-").map(Number); n++; if (n > 12) { n = 1; a++; } return `${a}-${String(n).padStart(2, "0")}`; };

  /** Garante a lista de meses (out/26 até dez/27, e sempre 3 meses à frente de hoje). */
  function garantirMeses(p) {
    if (!p.meses) {
      // checklists que vieram do Trello ("Mês Outubro", "Novembro"...) viram os meses
      const grupos = (p.entregas || []).map((g) => {
        const n = semAc(g.nome);
        const i = NOMES_MES.findIndex((x) => n.includes(semAc(x)));
        return i < 0 ? null : { m: `${i >= 9 ? 2026 : 2027}-${String(i + 1).padStart(2, "0")}`, itens: g.itens.map((x) => ({ ...x })) };
      }).filter(Boolean);
      const modelo = grupos.length ? grupos[grupos.length - 1].itens.map((x) => ({ t: x.t, ok: false })) : (p.entregas && p.entregas[0] ? p.entregas[0].itens.map((x) => ({ t: x.t, ok: false })) : []);
      p.meses = [];
      for (let m = MES_INICIO; m <= MES_FIM_MIN; m = proxMes(m)) {
        const g = grupos.find((x) => x.m === m);
        const itens = g ? g.itens : modelo.map((x) => ({ ...x }));
        const ok = !!g && itens.length > 0 && itens.every((x) => x.ok);
        p.meses.push({ m, ok, itens, fixo: ehPaga(p) && typeof p.valor === "number" ? p.valor : null, bonus: null });
      }
    }
    const d = new Date(); let alvo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    for (let i = 0; i < 3; i++) alvo = proxMes(alvo);
    if (alvo < MES_FIM_MIN) alvo = MES_FIM_MIN;
    let ult = p.meses.length ? p.meses[p.meses.length - 1].m : proxMes("2026-09");
    const modelo = p.meses.length ? p.meses[p.meses.length - 1].itens.map((x) => ({ t: x.t, ok: false })) : [];
    while (ult < alvo) { ult = proxMes(ult); p.meses.push({ m: ult, ok: false, itens: modelo.map((x) => ({ ...x })), fixo: ehPaga(p) && typeof p.valor === "number" ? p.valor : null, bonus: null }); }
    return p.meses;
  }

  /** Meses prontos e pagos de cada mensal, como "linhas" das finalizadas. */
  function mesesRecebidos(lista) {
    return lista.filter((p) => p.etapa === "mensal" && ehPaga(p)).flatMap((p) => garantirMeses(p).filter((x) => x.ok && somaMes(x) > 0)
      .map((x) => ({ id: p.id, mensal: true, titulo: `${p.titulo} · ${mesNome(x.m)}`, tipo: p.tipo, agencia: p.agencia, data: `${x.m}-28`, valor: somaMes(x), moeda: p.moeda || "BRL", bonus: Number(x.bonus) || 0 })));
  }

  // ------------------------------------------------------------------
  // Tela
  // ------------------------------------------------------------------
  const ui = { aba: "andamento", busca: "" };
  const COLS_ANDAMENTO = ["esperando", "roteiro", "gravar", "editando", "pronto", "postado", "finalizado"];
  const COLS_OUTRAS = ["recebidos", "tiktok", "edicao", "organicos", "afazer"];
  const CORES_COL = { ...CORES_ETAPA, finalizado: "salvia", recebidos: "lavanda", tiktok: "rosinha", edicao: "pessego", organicos: "manteiga", afazer: "salvia" };
  const DIAS_PAGO_NO_QUADRO = 30;

  function cartao(p) {
    const pr = progresso(p);
    return `
      <article class="pb-card ${p.concluido ? "feito" : ""}" data-publi="${p.id}" tabindex="0" role="button">
        <div class="pb-card-topo">${p.tipo ? `<span class="pg-tag ${p.tipo === "Paga" ? "publi" : ""}">${esc(p.tipo)}</span>` : ""}${p.agencia ? `<span class="pg-tag">${esc(p.agencia)}</span>` : ""}${p.concluido || p.etapa === "finalizado" ? '<span class="pb-ok" title="Concluído">✓</span>' : ""}</div>
        <b>${esc(p.titulo)}</b>
        <div class="pb-card-rodape">
          <span class="${vencido(p) ? "pb-vencido" : ""}">${p.etapa === "finalizado" && p.pagoEm ? "💰 " + dataCurta(p.pagoEm) : p.prazo ? "📅 " + dataCurta(p.prazo) : ""}</span>
          <span>${pr ? `${pr.feitos}/${pr.total}` : ""}${p.valor !== null && p.valor !== undefined ? ` <b>${dinheiro(p.valor, p.moeda)}</b>` : ""}</span>
        </div>
        ${p.etapa === "postado" ? `<button type="button" class="pb-pagar" data-pagar="${p.id}">✓ Recebi</button>` : ""}
      </article>`;
  }

  function totais(lista) {
    const soma = (m) => lista.filter((p) => (p.moeda || "BRL") === m && typeof p.valor === "number").reduce((s, p) => s + p.valor, 0);
    const brl = soma("BRL"), usd = soma("USD");
    return [brl ? dinheiro(brl, "BRL") : "", usd ? dinheiro(usd, "USD") : ""].filter(Boolean).join(" + ") || "—";
  }

  const CABECALHO = (acoes = "") => A.cabecalho({ sobre: "Medir", titulo: "Seu <em>financeiro</em>", sub: "Publis, pagamentos, mensais e cupons: onde está cada trabalho e cada dinheiro.", acoes });

  function telaVazia(pag) {
    pag.innerHTML = `
      ${CABECALHO()}
      <section class="pl-card pb-importar">
        <span class="sobre">Começar</span>
        <h2 class="tit-serif">Trazer do <em>Trello</em></h2>
        <p class="pl-txt">No Trello: abra o quadro → <b>Menu (⋯)</b> → <b>Imprimir, exportar e compartilhar</b> → <b>Exportar como CSV</b>. Depois escolha o arquivo aqui.</p>
        <p class="pequeno">O arquivo é lido aqui no seu navegador. As publis ficam guardadas na sua conta e aparecem no computador e no celular.</p>
        <label class="btn primario pb-arquivo">Escolher arquivo do Trello<input type="file" accept=".csv,text/csv" data-csv hidden></label>
        <button class="btn fantasma" data-nova>Começar do zero</button>
      </section>`;
  }

  function contagem(P, aba) {
    if (aba === "andamento") return P.filter((p) => COLS_ANDAMENTO.includes(p.etapa) && p.etapa !== "finalizado").length;
    if (aba === "outras") return P.filter((p) => COLS_OUTRAS.includes(p.etapa)).length;
    if (aba === "mensais") return P.filter((p) => p.etapa === "mensal").length;
    if (aba === "cupons") return P.filter((p) => p.etapa === "cupons").length;
    return P.filter((p) => p.etapa === "finalizado").length + mesesRecebidos(P).length;
  }

  function tela(pag) {
    if (!dados || !dados.publis) return telaVazia(pag);
    const P = dados.publis;
    const abas = [["andamento", "Andamento"], ["finalizadas", "Finalizadas"]];
    const aReceber = P.filter((p) => p.etapa === "postado");
    const ano = String(new Date().getFullYear());
    const doAno = [...P.filter((p) => p.etapa === "finalizado" && (p.pagoEm || p.prazo || p.atividade || "").startsWith(ano)), ...mesesRecebidos(P).filter((x) => x.data.startsWith(ano))];
    pag.innerHTML = `
      ${CABECALHO(`<label class="btn" title="Importar de novo (substitui o que veio do Trello)">Importar CSV<input type="file" accept=".csv,text/csv" data-csv hidden></label><button class="btn" data-backup>Baixar cópia</button><button class="btn primario" data-nova>+ Nova publi</button>`)}
      <div class="pl-kpis pb-kpis">
        <section class="pl-card pl-kpi"><span class="sobre">Em andamento</span><span class="pl-kpi-num">${P.filter((p) => COLS_ANDAMENTO.slice(0, 5).includes(p.etapa)).length}</span><p class="pl-kpi-rodape">do esperando produto até pronto pra postar</p></section>
        <section class="pl-card pl-kpi"><span class="sobre">A receber</span><span class="pl-kpi-num pb-dinheiro">${totais(aReceber)}</span><p class="pl-kpi-rodape">${aReceber.length} postada${aReceber.length === 1 ? "" : "s"} esperando pagamento</p></section>
        <section class="pl-card pl-kpi"><span class="sobre">Recebido em ${ano}</span><span class="pl-kpi-num pb-dinheiro">${totais(doAno)}</span><p class="pl-kpi-rodape">publis pagas + meses das mensais · só o que tem valor anotado</p></section>
      </div>
      <div class="pb-barra">
        <div class="segmentos" role="tablist">${abas.map(([id, nome]) => `<button type="button" data-aba="${id}" class="${ui.aba === id ? "ativo" : ""}">${nome} <small>${contagem(P, id)}</small></button>`).join("")}</div>
        <input class="campo pb-busca" id="pb-busca" type="search" placeholder="Pesquisar marca, briefing, cupom..." value="${esc(ui.busca)}">
      </div>
      <div id="pb-conteudo"></div>
      <p class="pequeno pg-nota">Mensais, cupons e outras listas ficam no <a href="#/producao">Kanban</a>. Guardado na sua conta (computador e celular)${dados.importadoEm ? ` · importado do Trello em ${new Date(dados.importadoEm).toLocaleDateString("pt-BR")}` : ""}. "Baixar cópia" guarda um backup no aparelho.</p>`;
    desenharConteudo();
  }

  function filtrar(lista) {
    const termos = semAc(ui.busca).split(/\s+/).filter(Boolean);
    if (!termos.length) return lista;
    return lista.filter((p) => { const t = semAc([p.titulo, p.descricao, p.agencia, p.tipo, ...(p.etiquetas || []), ...((p.cupom && p.cupom.codigos) || [])].join(" ")); return termos.every((w) => t.includes(w)); });
  }

  function kanbanHtml(cols, P) {
    return `<div class="pg-kanban pb-kanban ${cols.length === 5 ? "c5" : ""}" id="pb-quadro">${cols.map((id) => {
      let l = P.filter((p) => p.etapa === id);
      let extra = "";
      if (id === "finalizado") {
        const limite = new Date(Date.now() - DIAS_PAGO_NO_QUADRO * 864e5).toISOString().slice(0, 10);
        const total = l.length;
        l = l.filter((p) => p.pagoEm && p.pagoEm >= limite).sort((a, b) => b.pagoEm.localeCompare(a.pagoEm));
        extra = `<button type="button" class="pg-add pb-add" data-aba="finalizadas">${total > l.length ? `Ver todas as ${total} em Finalizadas` : "Ver em Finalizadas"} ${SETA}</button>`;
      }
      const nome = id === "finalizado" ? "Pago" : ETAPA[id].nome;
      return `<section class="pg-kcol" data-col="${id}" style="--bg:var(--${CORES_COL[id] || "salvia"})">
        <div class="pg-kcol-topo"><b>${nome}</b><span>${l.length}</span></div>
        ${id === "postado" && l.length ? `<button type="button" class="pb-recebi-todos" data-recebi-varios>✓ Marcar recebidos…</button>` : ""}
        ${l.map(cartao).join("")}
        ${id === "finalizado" ? `<p class="pb-dica-pago">Arraste pra cá o que já caiu na conta.</p>${extra}` : `<button class="pg-add pb-add" data-nova="${id}">+ Adicionar</button>`}
      </section>`;
    }).join("")}</div>`;
  }

  function desenharConteudo() {
    const box = secao || $("#pb-conteudo");
    if (!box) return;
    const P = filtrar(dados.publis);
    const daEtapa = (id) => P.filter((p) => p.etapa === id);
    if (ui.aba === "andamento" || ui.aba === "outras") {
      box.innerHTML = kanbanHtml(ui.aba === "andamento" ? COLS_ANDAMENTO : COLS_OUTRAS, P) + `<p class="pequeno pb-dica">Arraste os cartões entre as colunas (no celular, segure o cartão um instante).</p>`;
      ligarArrastar($("#pb-quadro"));
      return;
    }
    if (ui.aba === "cupons") {
      const l = daEtapa("cupons");
      box.innerHTML = `<div class="pb-cupons">${l.map((p) => {
        const c = p.cupom || { marca: p.titulo, codigos: [], link: "" };
        return `<section class="pl-card pb-cupom">
          <div class="pb-cupom-topo"><h3 class="tit-serif">${esc(c.marca || p.titulo)}</h3><button class="btn fantasma pequeno" data-cupom="${p.id}">Editar</button></div>
          <div class="pb-codigos">${(c.codigos || []).map((k) => `<button class="pb-codigo" data-copiar="${esc(k)}" title="Copiar">${esc(k)}<span>copiar</span></button>`).join("")}
          ${c.link ? `<button class="pb-codigo link" data-copiar="${esc(c.link)}" title="Copiar link">link<span>copiar</span></button>` : ""}</div>
          ${p.tipo ? `<span class="pg-tag">${esc(p.tipo)}</span>` : ""}
        </section>`;
      }).join("")}
        <button type="button" class="pl-card pb-cupom pb-novo-cupom" data-cupom="novo"><span>+</span>Novo cupom</button>
      </div>`;
      return;
    }
    if (ui.aba === "mensais") {
      const l = daEtapa("mensal");
      const mesAtual = hojeYmd().slice(0, 7);
      box.innerHTML = `<div class="pg-publis">${l.map((p) => {
        const meses = garantirMeses(p);
        const prontos = meses.filter((x) => x.ok).length;
        const atual = meses.find((x) => x.m === mesAtual);
        const recebido = meses.filter((x) => x.ok).reduce((s, x) => s + somaMes(x), 0);
        const feitosAtual = atual ? atual.itens.filter((i) => i.ok).length : 0;
        return `<section class="pl-card pg-publi pb-mensal" data-publi="${p.id}" tabindex="0" role="button">
          <div class="pg-publi-topo"><div><h3 class="tit-serif">${esc(p.titulo)}</h3><span class="pequeno">${esc([p.tipo, p.agencia].filter(Boolean).join(" · "))}</span></div>${ehPaga(p) && p.valor != null ? `<b>${dinheiro(p.valor, p.moeda)}<small>/mês</small></b>` : ""}</div>
          ${atual ? `<span class="sobre">${mesNome(atual.m)} · ${atual.ok ? "pronto ✓" : `${feitosAtual} de ${atual.itens.length} entregas`}</span><div class="pl-progresso"><i style="width:${atual.ok ? 100 : atual.itens.length ? Math.round((feitosAtual / atual.itens.length) * 100) : 0}%"></i></div>` : ""}
          <div class="pb-mensal-rodape"><span>${prontos} de ${meses.length} meses prontos</span>${ehPaga(p) ? `<span>Recebido: <b>${dinheiro(recebido, p.moeda) || "R$ 0"}</b></span>` : `<span>Permuta</span>`}</div>
        </section>`;
      }).join("")}</div>
      <button class="btn contorno" data-nova="mensal" style="margin-top:14px">+ Nova mensal</button>`;
      return;
    }
    // finalizadas: publis pagas + meses recebidos das mensais
    const linhas = [
      ...daEtapa("finalizado").map((p) => ({ id: p.id, titulo: p.titulo, tipo: p.tipo, agencia: p.agencia, data: p.pagoEm || p.prazo || p.atividade || "", valor: p.valor, moeda: p.moeda })),
      ...mesesRecebidos(P),
    ].sort((a, b) => (b.data || "").localeCompare(a.data || ""));
    box.innerHTML = linhas.length ? `
      <section class="pl-card pb-tabela-card">
        <div class="pb-tabela-topo"><span class="sobre">${linhas.length} itens · total ${totais(linhas)}</span></div>
        <div class="pb-tabela">
          <div class="pb-linha pb-cab"><span>Publi</span><span>Tipo</span><span>Data</span><span>Valor</span></div>
          ${linhas.map((x) => `<button class="pb-linha" data-publi="${x.id}"><span><b>${esc(x.titulo)}</b>${x.agencia ? ` <small>${esc(x.agencia)}</small>` : ""}${x.mensal ? ` <small class="pb-mensal-tag">mensal${x.bonus ? ` · bônus ${dinheiro(x.bonus, x.moeda)}` : ""}</small>` : ""}</span><span>${esc(x.tipo || "")}</span><span>${x.mensal ? mesNome(x.data.slice(0, 7)) : dataCurta(x.data)}</span><span>${dinheiro(x.valor, x.moeda)}</span></button>`).join("")}
        </div>
      </section>` : vazio("Nada finalizado ainda.");
  }
  const vazio = (t) => `<div class="pl-card pg-vazio">${t}</div>`;

  // ------------------------------------------------------------------
  // Arrastar e mover
  // ------------------------------------------------------------------
  function moverPara(p, etapa) {
    if (etapa === "finalizado" && p.etapa !== "finalizado") { p.pagoEm = p.pagoEm || hojeYmd(); p.concluido = true; }
    if (etapa !== "finalizado" && p.etapa === "finalizado") p.pagoEm = null;
    if (etapa === "cupons" && !p.cupom) p.cupom = cupomDoTitulo(p.titulo, p.descricao || "");
    p.etapa = etapa;
  }

  function ligarArrastar(box) {
    if (!box || !window.Arrastar) return;
    Arrastar.ligar(box, {
      item: "[data-publi]", coluna: "[data-col]", ignorar: "[data-pagar]", fim: ".pg-add, .pb-dica-pago",
      aoSoltar: (card, col, antesEl) => {
        const p = dados.publis.find((x) => x.id === card.dataset.publi);
        if (!p) return;
        const destino = col.dataset.col;
        const eraPago = p.etapa === "finalizado";
        moverPara(p, destino);
        // posição: coloca antes do cartão de baixo (a ordem é a da lista)
        dados.publis = dados.publis.filter((x) => x !== p);
        const i = antesEl ? dados.publis.findIndex((x) => x.id === antesEl.dataset.publi) : -1;
        if (i >= 0) dados.publis.splice(i, 0, p);
        else {
          const ultimo = dados.publis.map((x) => x.etapa).lastIndexOf(destino);
          dados.publis.splice(ultimo + 1, 0, p);
        }
        salvar();
        if (destino === "finalizado" && !eraPago) A.toast(`Pago ✓ ${p.valor != null ? dinheiro(p.valor, p.moeda) : ""}`);
        redesenhar();
      },
    });
  }

  async function marcarVarios() {
    const l = dados.publis.filter((p) => p.etapa === "postado");
    let marcadas = new Set();
    const r = await A.modal(`
      <h2>O que já caiu na conta?</h2>
      <p class="pequeno">Marque as publis que já foram pagas. Elas vão pra coluna Pago e entram no total recebido.</p>
      <div class="pb-recebi-lista">${l.map((p) => `<label class="pb-item"><input type="checkbox" data-rec="${p.id}"><span>${esc(p.titulo)}</span><b>${dinheiro(p.valor, p.moeda)}</b></label>`).join("")}</div>
      <div class="grupo"><label>Data do pagamento</label><input class="campo" type="date" id="pb-rec-data" value="${hojeYmd()}"></div>
      <div class="acoes"><button class="btn" data-acao="fim:cancelar">Cancelar</button><button class="btn primario" data-acao="fim:ok">Marcar como pago</button></div>`, {
      aoAbrir: (el) => el.addEventListener("change", (e) => {
        if (e.target.dataset.rec) e.target.checked ? marcadas.add(e.target.dataset.rec) : marcadas.delete(e.target.dataset.rec);
        if (e.target.id === "pb-rec-data") marcadas.data = e.target.value;
      }),
    });
    if (r !== "ok" || !marcadas.size) return;
    const data = marcadas.data || hojeYmd();
    dados.publis.forEach((p) => { if (marcadas.has(p.id)) { moverPara(p, "finalizado"); p.pagoEm = data; } });
    salvar();
    A.toast(`${marcadas.size} marcada${marcadas.size > 1 ? "s" : ""} como paga${marcadas.size > 1 ? "s" : ""} ✓`);
  }

  // ------------------------------------------------------------------
  // Checklist editável (entregas)
  // ------------------------------------------------------------------
  /** Lista com caixinhas, texto editável, apagar e "+ item". chave = "g0" etc. */
  function checklistHtml(itens, chave) {
    return `<div class="pb-check" data-check="${chave}">
      ${itens.map((it, i) => `<div class="pb-check-item"><input type="checkbox" data-ck="${chave}.${i}" ${it.ok ? "checked" : ""} aria-label="Feito"><input class="pb-check-txt" data-ckt="${chave}.${i}" value="${esc(it.t)}" aria-label="Entrega"><button type="button" class="pb-check-x" data-ckx="${chave}.${i}" aria-label="Apagar item">✕</button></div>`).join("")}
      <div class="pb-check-novo"><input class="campo" data-ckn="${chave}" placeholder="+ Adicionar entrega (Enter)" autocomplete="off"></div>
    </div>`;
  }

  /** Liga os eventos do checklist. pegar(chave) devolve o array de itens; redesenhar(chave) atualiza o bloco. */
  function ligarChecklist(el, pegar, redesenhar, aoMudar = () => {}) {
    el.addEventListener("change", (e) => {
      const k = e.target.dataset.ck;
      if (!k) return;
      const [c, i] = k.split("."); pegar(c)[Number(i)].ok = e.target.checked; aoMudar(c);
    });
    el.addEventListener("input", (e) => {
      const k = e.target.dataset.ckt;
      if (!k) return;
      const [c, i] = k.split("."); pegar(c)[Number(i)].t = e.target.value;
    });
    el.addEventListener("keydown", (e) => {
      const c = e.target.dataset.ckn;
      if (!c || e.key !== "Enter") return;
      e.preventDefault();
      const t = e.target.value.trim();
      if (!t) return;
      pegar(c).push({ t, ok: false });
      redesenhar(c); aoMudar(c);
      const novo = el.querySelector(`[data-ckn="${c}"]`); if (novo) novo.focus();
    });
    el.addEventListener("click", (e) => {
      const k = e.target.dataset.ckx;
      if (!k) return;
      const [c, i] = k.split("."); pegar(c).splice(Number(i), 1); redesenhar(c); aoMudar(c);
    });
  }

  // ------------------------------------------------------------------
  // Detalhe / edição da publi
  // ------------------------------------------------------------------
  async function abrirPubli(p, nova = false) {
    if (p.etapa === "mensal") return abrirMensal(p, nova);
    if (p.etapa === "cupons" && !nova) return abrirCupom(p);
    const copia = JSON.parse(JSON.stringify(p));
    copia.entregas = copia.entregas || [];
    const entregasHtml = () => `
      ${copia.entregas.map((g, gi) => `<div class="pb-entrega-grupo"><input class="pb-grupo-nome" data-gnome="${gi}" value="${esc(g.nome)}" aria-label="Nome da lista">${checklistHtml(g.itens, "g" + gi)}</div>`).join("")}
      <button type="button" class="link-btn pequeno" data-novo-grupo>+ ${copia.entregas.length ? "Outra lista de entregas" : "Lista de entregas (checklist)"}</button>`;
    const pagoHtml = () => copia.etapa === "finalizado"
      ? `<div class="grupo"><label>Pago em</label><input class="campo" type="date" data-c="pagoEm" value="${esc(copia.pagoEm || "")}"></div>`
      : `<button type="button" class="btn contorno pb-btn-pago" data-marcar-pago>💰 Marcar como pago</button>`;
    const r = await A.modal(`
      <div class="pb-modal">
        <span class="sobre">${nova ? "Nova publi" : esc(copia.etapa === "finalizado" ? "Pago" : ETAPA[p.etapa].nome)}${p.origem === "trello" ? " · veio do Trello" : ""}</span>
        <input class="campo pb-modal-tit" data-c="titulo" value="${esc(p.titulo)}" placeholder="Marca / campanha">
        <div class="pb-modal-grade">
          <div class="grupo"><label>Etapa</label><select class="campo" data-c="etapa">${ETAPAS.map(([id, nome]) => `<option value="${id}" ${id === p.etapa ? "selected" : ""}>${id === "finalizado" ? "Pago (finalizada)" : nome}</option>`).join("")}</select></div>
          <div class="grupo"><label>Tipo</label><select class="campo" data-c="tipo">${["", ...TIPOS, "Orgânico"].map((t) => `<option ${t === p.tipo ? "selected" : ""}>${t}</option>`).join("")}</select></div>
          <div class="grupo"><label>Valor</label><div class="linha"><select class="campo pb-moeda" data-c="moeda"><option value="BRL" ${p.moeda !== "USD" ? "selected" : ""}>R$</option><option value="USD" ${p.moeda === "USD" ? "selected" : ""}>US$</option></select><input class="campo" type="number" step="0.01" min="0" data-c="valor" value="${p.valor ?? ""}"></div></div>
          <div class="grupo"><label>Prazo</label><input class="campo" type="date" data-c="prazo" value="${esc(p.prazo || "")}"></div>
          <div class="grupo"><label>Agência / parceiro</label><input class="campo" data-c="agencia" value="${esc(p.agencia || "")}" placeholder="MIS, Moxy..."></div>
          <div class="grupo pb-modal-check"><label class="interruptor"><input type="checkbox" data-c="concluido" ${p.concluido ? "checked" : ""}><span class="trilho"></span><span class="txt"><b>Concluído</b></span></label></div>
        </div>
        <div id="pb-pago">${pagoHtml()}</div>
        <div class="pb-entregas" id="pb-entregas">${entregasHtml()}</div>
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
        const box = A.$("#pb-entregas", el);
        ligarChecklist(box, (c) => copia.entregas[Number(c.slice(1))].itens, () => { box.innerHTML = entregasHtml(); });
        box.addEventListener("input", (e) => { if (e.target.dataset.gnome) copia.entregas[Number(e.target.dataset.gnome)].nome = e.target.value; });
        box.addEventListener("click", (e) => { if (e.target.closest("[data-novo-grupo]")) { copia.entregas.push({ nome: "Entregas", itens: [] }); box.innerHTML = entregasHtml(); const n = box.querySelectorAll("[data-ckn]"); if (n.length) n[n.length - 1].focus(); } });
        el.addEventListener("input", (e) => {
          const c = e.target.dataset.c;
          if (!c || e.target.tagName === "SELECT") return; // selects: no "change"
          copia[c] = e.target.type === "checkbox" ? e.target.checked : c === "valor" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value;
        });
        el.addEventListener("change", (e) => {
          const c = e.target.dataset.c;
          if (c === "etapa") { moverPara(copia, e.target.value); A.$("#pb-pago", el).innerHTML = pagoHtml(); }
          else if (c === "tipo" || c === "moeda") copia[c] = e.target.value;
        });
        el.addEventListener("click", (e) => {
          if (!e.target.closest("[data-marcar-pago]")) return;
          moverPara(copia, "finalizado");
          A.$("[data-c=etapa]", el).value = "finalizado";
          A.$("#pb-pago", el).innerHTML = pagoHtml();
          A.toast("Vai pra Pago quando você salvar");
        });
      },
    });
    if (r === "apagar") return apagar(p);
    if (r !== "ok") return false;
    if (!copia.titulo.trim()) { A.toast("Dê um nome pra publi"); return false; }
    copia.entregas = copia.entregas.filter((g) => g.itens.length || g.nome.trim() !== "Entregas");
    if (copia.etapa === "cupons" && !copia.cupom) copia.cupom = cupomDoTitulo(copia.titulo, copia.descricao);
    if (nova) dados.publis.unshift(copia);
    else dados.publis = dados.publis.map((x) => (x.id === p.id ? copia : x));
    salvar(); return true;
  }

  async function apagar(p) {
    if (!(await A.confirmar("Apagar?", `"${p.titulo}" será apagada.`, { sim: "Apagar", perigo: true }))) return false;
    dados.publis = dados.publis.filter((x) => x.id !== p.id); salvar(); return true;
  }

  // ------------------------------------------------------------------
  // Mensal: meses com checklist, pronto e quanto recebeu
  // ------------------------------------------------------------------
  async function abrirMensal(p, nova = false) {
    const copia = JSON.parse(JSON.stringify(p));
    garantirMeses(copia);
    const mesAtual = hojeYmd().slice(0, 7);
    const abertos = new Set([mesAtual]);
    const resumoMes = (x) => {
      const f = x.itens.filter((i) => i.ok).length;
      return `${x.itens.length ? `${f}/${x.itens.length}` : ""}${ehPaga(copia) && x.ok && somaMes(x) ? ` · ${dinheiro(somaMes(x), copia.moeda)}` : ""}`;
    };
    const mesHtml = (x, i) => `
      <details class="pb-mes ${x.ok ? "ok" : ""} ${x.m === mesAtual ? "atual" : ""}" data-mes="${i}" ${abertos.has(x.m) ? "open" : ""}>
        <summary><label class="pb-mes-ok" title="Mês pronto"><input type="checkbox" data-mok="${i}" ${x.ok ? "checked" : ""}><span></span></label><b>${mesNome(x.m)}</b>${x.m === mesAtual ? `<small class="pb-agora">este mês</small>` : ""}<span class="pb-mes-res" data-mres="${i}">${resumoMes(x)}</span></summary>
        <div class="pb-mes-corpo">
          ${checklistHtml(x.itens, "m" + i)}
          ${ehPaga(copia) ? `<div class="pb-mes-valores">
            <div class="grupo"><label>Fixo</label><input class="campo" type="number" step="0.01" min="0" data-mv="${i}.fixo" value="${x.fixo ?? ""}"></div>
            <div class="grupo"><label>Bônus</label><input class="campo" type="number" step="0.01" min="0" data-mv="${i}.bonus" value="${x.bonus ?? ""}" placeholder="0"></div>
            <div class="pb-mes-total"><span>Recebido no mês</span><b data-mtot="${i}">${dinheiro(somaMes(x), copia.moeda) || "—"}</b></div>
          </div>` : ""}
          <button type="button" class="link-btn pequeno" data-copiar-lista="${i}">Usar esta lista de entregas nos meses seguintes</button>
        </div>
      </details>`;
    const totalHtml = () => {
      const prontos = copia.meses.filter((x) => x.ok);
      return ehPaga(copia) ? `<b>${dinheiro(prontos.reduce((s, x) => s + somaMes(x), 0), copia.moeda) || "R$ 0"}</b> recebido em ${prontos.length} ${prontos.length === 1 ? "mês pronto" : "meses prontos"}` : `${prontos.length} de ${copia.meses.length} meses prontos · permuta (sem pagamento)`;
    };
    const mesesHtml = () => copia.meses.map(mesHtml).join("");
    const r = await A.modal(`
      <div class="pb-modal">
        <span class="sobre">${nova ? "Nova mensal" : "Campanha mensal"}</span>
        <input class="campo pb-modal-tit" data-c="titulo" value="${esc(copia.titulo)}" placeholder="Marca / campanha">
        <div class="pb-modal-grade">
          <div class="grupo"><label>Tipo</label><select class="campo" data-c="tipo">${TIPOS.map((t) => `<option ${t === copia.tipo ? "selected" : ""}>${t}</option>`).join("")}</select></div>
          <div class="grupo pb-so-paga"><label>Valor fixo por mês</label><div class="linha"><select class="campo pb-moeda" data-c="moeda"><option value="BRL" ${copia.moeda !== "USD" ? "selected" : ""}>R$</option><option value="USD" ${copia.moeda === "USD" ? "selected" : ""}>US$</option></select><input class="campo" type="number" step="0.01" min="0" data-c="valor" value="${copia.valor ?? ""}"></div></div>
          <div class="grupo"><label>Agência / parceiro</label><input class="campo" data-c="agencia" value="${esc(copia.agencia || "")}"></div>
        </div>
        <p class="pb-mensal-total" id="pb-mtotal">${totalHtml()}</p>
        <p class="pequeno">Marque o mês como pronto quando entregar tudo${ehPaga(copia) ? " e anote quanto recebeu (fixo + bônus). Os meses prontos entram no total recebido e nas Finalizadas" : ""}. Dá pra editar qualquer mês depois.</p>
        <div class="pb-meses" id="pb-meses">${mesesHtml()}</div>
        <div class="grupo"><label>Briefing / anotações</label><textarea class="campo pb-desc" data-c="descricao" rows="5">${esc(copia.descricao || "")}</textarea></div>
        ${copia.link ? `<a class="pl-link" href="${esc(copia.link)}" target="_blank" rel="noopener">Abrir no Trello ${SETA}</a>` : ""}
      </div>
      <div class="acoes">
        ${nova ? "" : `<button class="btn fantasma perigo" data-acao="fim:apagar" style="margin-right:auto">Apagar</button>`}
        <button class="btn" data-acao="fim:cancelar">Cancelar</button><button class="btn primario" data-acao="fim:ok">Salvar</button>
      </div>`, {
      largo: true,
      aoAbrir: (el) => {
        const box = A.$("#pb-meses", el);
        const pagaVis = () => { el.classList.toggle("pb-permuta", !ehPaga(copia)); };
        pagaVis();
        const atualizar = (i) => {
          const x = copia.meses[i];
          const res = A.$(`[data-mres="${i}"]`, el); if (res) res.textContent = resumoMes(x);
          const tot = A.$(`[data-mtot="${i}"]`, el); if (tot) tot.textContent = dinheiro(somaMes(x), copia.moeda) || "—";
          A.$(`[data-mes="${i}"]`, el).classList.toggle("ok", x.ok);
          A.$("#pb-mtotal", el).innerHTML = totalHtml();
        };
        const redesenharMeses = () => {
          box.querySelectorAll("details[open]").forEach((d) => abertos.add(copia.meses[Number(d.dataset.mes)].m));
          box.querySelectorAll("details:not([open])").forEach((d) => abertos.delete(copia.meses[Number(d.dataset.mes)].m));
          box.innerHTML = mesesHtml();
        };
        ligarChecklist(box, (c) => copia.meses[Number(c.slice(1))].itens, redesenharMeses, (c) => {
          const i = Number(c.slice(1)), x = copia.meses[i];
          // tudo entregue: marca o mês como pronto sozinho
          if (x.itens.length && x.itens.every((it) => it.ok) && !x.ok) { x.ok = true; const cb = A.$(`[data-mok="${i}"]`, el); if (cb) cb.checked = true; }
          atualizar(i);
        });
        box.addEventListener("click", (e) => {
          const ok = e.target.closest(".pb-mes-ok");
          if (ok && e.target.tagName !== "INPUT") { // marcar o mês não abre/fecha o mês
            e.preventDefault();
            const cb = ok.querySelector("input");
            cb.checked = !cb.checked;
            cb.dispatchEvent(new Event("change", { bubbles: true }));
            return;
          }
          const cp = e.target.closest("[data-copiar-lista]");
          if (cp) {
            const i = Number(cp.dataset.copiarLista), modelo = copia.meses[i].itens.map((it) => ({ t: it.t, ok: false }));
            copia.meses.forEach((x, k) => { if (k > i && !x.ok) x.itens = modelo.map((it) => ({ ...it })); });
            redesenharMeses();
            A.toast("Lista copiada pros meses seguintes que ainda não estão prontos ✓");
          }
        });
        box.addEventListener("change", (e) => {
          const k = e.target.dataset.mok;
          if (k === undefined) return;
          const i = Number(k), x = copia.meses[i];
          x.ok = e.target.checked;
          if (x.ok && ehPaga(copia) && (x.fixo === null || x.fixo === "") && copia.valor != null) {
            x.fixo = copia.valor; const f = A.$(`[data-mv="${i}.fixo"]`, el); if (f) f.value = x.fixo;
          }
          atualizar(i);
        });
        box.addEventListener("input", (e) => {
          const k = e.target.dataset.mv;
          if (!k) return;
          const [i, campo] = k.split(".");
          copia.meses[Number(i)][campo] = e.target.value === "" ? null : Number(e.target.value);
          atualizar(Number(i));
        });
        el.addEventListener("input", (e) => {
          const c = e.target.dataset.c;
          if (!c || e.target.tagName === "SELECT") return;
          copia[c] = c === "valor" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value;
        });
        el.addEventListener("change", (e) => {
          const c = e.target.dataset.c;
          if (c === "tipo" || c === "moeda") {
            copia[c] = e.target.value;
            if (c === "tipo") { pagaVis(); redesenharMeses(); }
            A.$("#pb-mtotal", el).innerHTML = totalHtml();
          }
          if (c === "valor") {
            // valor novo vale pros meses que ainda não estão prontos
            copia.meses.forEach((x) => { if (!x.ok) x.fixo = copia.valor; });
            redesenharMeses();
          }
        });
      },
    });
    if (r === "apagar") return apagar(p);
    if (r !== "ok") return false;
    if (!copia.titulo.trim()) { A.toast("Dê um nome pra mensal"); return false; }
    if (nova) dados.publis.unshift(copia);
    else dados.publis = dados.publis.map((x) => (x.id === p.id ? copia : x));
    salvar(); return true;
  }

  // ------------------------------------------------------------------
  // Cupom
  // ------------------------------------------------------------------
  async function abrirCupom(p, nova = false) {
    const c = p.cupom || cupomDoTitulo(p.titulo, p.descricao || "");
    const r = await A.modal(`
      <form class="pb-modal" id="pb-cupom-form" novalidate>
        <span class="sobre">${nova ? "Novo cupom" : "Cupom"}</span>
        <input class="campo pb-modal-tit" id="pb-c-marca" value="${esc(c.marca || p.titulo || "")}" placeholder="Marca">
        <div class="grupo"><label for="pb-c-cod">Códigos</label><input class="campo" id="pb-c-cod" value="${esc((c.codigos || []).join(", "))}" placeholder="FEH10, FERNANDA15" autocomplete="off"><span class="pequeno">Separe por vírgula se tiver mais de um.</span></div>
        <div class="grupo"><label for="pb-c-link">Link (opcional)</label><input class="campo" id="pb-c-link" type="url" value="${esc(c.link || "")}" placeholder="https://..."></div>
        <div class="grupo"><label for="pb-c-tipo">Tipo</label><select class="campo" id="pb-c-tipo">${["", ...TIPOS].map((t) => `<option ${t === p.tipo ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div class="grupo"><label for="pb-c-notas">Anotações (comissão, validade...)</label><textarea class="campo" id="pb-c-notas" rows="4">${esc(p.descricao || "")}</textarea></div>
      </form>
      <div class="acoes">
        ${nova ? "" : `<button class="btn fantasma perigo" data-acao="fim:apagar" style="margin-right:auto">Apagar</button>`}
        <button class="btn" data-acao="fim:cancelar">Cancelar</button><button class="btn primario" data-acao="fim:ok">Salvar</button>
      </div>`, {
      aoAbrir: (el, fechar) => {
        A.$("#pb-c-marca", el).focus();
        A.$("#pb-cupom-form", el).addEventListener("submit", (e) => { e.preventDefault(); });
        el.addEventListener("click", (e) => {
          if (e.target.closest('[data-acao="fim:ok"]')) {
            p._form = { marca: A.$("#pb-c-marca", el).value.trim(), cod: A.$("#pb-c-cod", el).value, link: A.$("#pb-c-link", el).value.trim(), tipo: A.$("#pb-c-tipo", el).value, notas: A.$("#pb-c-notas", el).value };
          }
        }, true);
      },
    });
    const f = p._form; delete p._form;
    if (r === "apagar") return apagar(p);
    if (r !== "ok" || !f) return false;
    if (!f.marca) { A.toast("Escreva o nome da marca"); return false; }
    const codigos = f.cod.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
    const novo = { ...p, titulo: f.marca, tipo: f.tipo, descricao: f.notas, etapa: "cupons", cupom: { marca: f.marca, codigos, link: f.link } };
    if (nova) dados.publis.unshift(novo);
    else dados.publis = dados.publis.map((x) => (x.id === p.id ? novo : x));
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

  let paginaAtual = null;
  let secao = null; // quando a aba é mostrada dentro do Kanban
  const redesenhar = () => (secao ? desenharConteudo() : tela(paginaAtual));
  const ABAS_FIN = ["andamento", "finalizadas"];
  function ligar(pag) {
    pag.onchange = (e) => { if (e.target.matches("[data-csv]") && e.target.files[0]) lerArquivo(e.target.files[0], pag); };
    pag.oninput = (e) => { if (e.target.id === "pb-busca") { ui.busca = e.target.value; desenharConteudo(); } };
    pag.onkeydown = (e) => { if (e.key === "Enter" && e.target.matches("article[data-publi], section[data-publi]")) { e.preventDefault(); e.target.click(); } };
    pag.onclick = async (e) => {
      const b = (q) => e.target.closest(q);
      let x;
      if ((x = b("[data-aba]"))) { ui.aba = x.dataset.aba; $$(".pb-barra [data-aba]").forEach((y) => y.classList.toggle("ativo", y.dataset.aba === ui.aba)); desenharConteudo(); return; }
      if ((x = b("[data-copiar]"))) {
        try { await navigator.clipboard.writeText(x.dataset.copiar); A.toast(`${x.dataset.copiar.length > 30 ? "Link" : x.dataset.copiar} copiado ✓`); } catch { A.toast("Não deu pra copiar"); }
        return;
      }
      if ((x = b("[data-pagar]"))) {
        const p = dados.publis.find((y) => y.id === x.dataset.pagar);
        if (p) { moverPara(p, "finalizado"); salvar(); A.toast(`Pago ✓ ${p.valor != null ? dinheiro(p.valor, p.moeda) : ""}`); redesenhar(); }
        return;
      }
      if (b("[data-recebi-varios]")) { await marcarVarios(); redesenhar(); return; }
      if ((x = b("[data-cupom]"))) {
        if (!dados) dados = { importadoEm: null, publis: [] };
        const nova = x.dataset.cupom === "novo";
        const p = nova ? { id: nid(), titulo: "", etapa: "cupons", descricao: "", tipo: "Permuta/Comissão", agencia: "", etiquetas: [], valor: null, moeda: "BRL", entregas: [], link: "", origem: "painel", cupom: { marca: "", codigos: [], link: "" } } : dados.publis.find((y) => y.id === x.dataset.cupom);
        if (p && (await abrirCupom(p, nova))) redesenhar();
        return;
      }
      if ((x = b("[data-nova]"))) {
        if (!dados) dados = { importadoEm: null, publis: [] };
        const etapa = x.dataset.nova && ETAPA[x.dataset.nova] ? x.dataset.nova : "roteiro";
        const p = { id: nid(), titulo: "", etapa, descricao: "", prazo: "", concluido: false, tipo: "Paga", agencia: "", etiquetas: [], valor: null, moeda: "BRL", entregas: [], link: "", origem: "painel" };
        if (etapa === "finalizado") p.pagoEm = hojeYmd();
        if (await abrirPubli(p, true)) redesenhar();
        else if (!dados.publis.length) { dados = null; }
        return;
      }
      if ((x = b("[data-publi]"))) {
        const p = dados.publis.find((y) => y.id === x.dataset.publi);
        if (p && (await abrirPubli(p))) redesenhar();
        return;
      }
      if (b("[data-backup]")) {
        const blob = new Blob([JSON.stringify(dados, null, 1)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = `financeiro-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    };
  }

  function abrir(pag) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    dados = ler();
    paginaAtual = pag; secao = null;
    if (!ABAS_FIN.includes(ui.aba)) ui.aba = "andamento";
    pag.classList.add("larga");
    tela(pag);
    ligar(pag);
  }

  /** Abre uma publi pelo id (usado pelo Kanban de conteúdo e pelas Tarefas). Devolve true se mudou. */
  async function editar(id) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    dados = ler();
    const p = dados && dados.publis ? dados.publis.find((x) => x.id === id || x.idAntigo === id) : null;
    if (!p) { A.toast("Não achei essa publi. Abra a página Financeiro uma vez e tente de novo."); return false; }
    return abrirPubli(p);
  }

  /** Mostra uma aba (mensais, cupons, outras, finalizadas) dentro de outra página (o Kanban). */
  function mostrarAba(box, aba) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    dados = ler() || { importadoEm: null, publis: [] };
    secao = box; ui.aba = aba; ui.busca = "";
    ligar(box);
    if (!box.dataset.isolado) { box.addEventListener("click", (e) => e.stopPropagation()); box.dataset.isolado = "1"; } // não deixa o clique chegar no Kanban
    desenharConteudo();
  }

  window.Publis = { abrir, editar, mostrarAba };
})();
