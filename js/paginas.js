// =====================================================================
// paginas.js: as páginas novas do painel.
//   #/tarefas    Tarefas (prévia)          #/roteiros   Roteiros (funciona)
//   #/producao   Quadro de produção (prévia) #/carrossel Carrossel Studio (js/carrossel.js)
//   #/ideias     Banco de ideias (anotar funciona) #/publis  Publis (prévia)
//   #/marca      Marca: cores, fontes, palavras e prompt pro Claude
//
// Por enquanto o que você escreve aqui fica guardado só neste navegador
// (localStorage). Quando cada página ganhar a versão final, os dados
// passam pro Supabase e aparecem no celular e no computador.
// =====================================================================
(function () {
  "use strict";

  let A, esc, $, $$;
  const SETA = "→";

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------
  const ler = (chave, padrao) => { try { const v = JSON.parse(localStorage.getItem(chave)); return v ?? padrao; } catch { return padrao; } };
  const gravar = (chave, valor) => localStorage.setItem(chave, JSON.stringify(valor));
  const titulo = (sobre, html) => `<div class="sec-tit"><span class="sobre">${esc(sobre)}</span><h2 class="tit-serif">${html}</h2></div>`;
  const exemplo = `<div class="pg-exemplo" aria-hidden="true">Dados de exemplo</div>`;
  const breve = (txt) => `<div class="pg-breve"><b>Em construção</b><span>${txt}</span></div>`;

  async function copiar(texto, msg = "Copiado ✓") {
    try { await navigator.clipboard.writeText(texto); A.toast(msg); }
    catch {
      const t = document.createElement("textarea");
      t.value = texto; document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); A.toast(msg); } catch { A.toast("Não deu pra copiar"); }
      t.remove();
    }
  }

  const check = (feito, txt) => `<li class="${feito ? "feito" : ""}"><span class="pg-check" aria-hidden="true"></span>${esc(txt)}</li>`;

  // ------------------------------------------------------------------
  // TAREFAS (prévia)
  // ------------------------------------------------------------------
  function telaTarefas(pag) {
    const comp = (cor, quando, nome, cat, itens) => {
      const feitos = itens.filter((i) => i[0]).length;
      return `
        <section class="pl-card pg-tarefa">
          <div class="pg-tarefa-topo"><span class="pg-tag" style="--cor:${cor}">${esc(cat)}</span><span class="pequeno">${esc(quando)}</span></div>
          <h3 class="pg-tarefa-tit">${esc(nome)}</h3>
          <div class="pg-tarefa-prog"><div class="pl-progresso"><i style="width:${Math.round((feitos / itens.length) * 100)}%"></i></div><span>${feitos} de ${itens.length}</span></div>
          <ul class="pg-lista">${itens.map(([f, t]) => check(f, t)).join("")}</ul>
          <span class="pg-add">+ Adicionar tarefa</span>
        </section>`;
    };
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Planejar", titulo: "Suas <em>tarefas</em>", sub: "Tudo o que precisa ficar pronto antes de cada compromisso." })}
      ${breve("Cada compromisso da agenda vai ter a lista do que fazer antes (ex.: pedir o buquê, escrever o roteiro), com prazo e lembrete aparecendo no Início.")}
      <div class="pg-tarefas">
        <section class="pl-card pg-prioridades">
          ${titulo("Essa semana", "Prioridades")}
          <ul class="pg-lista">${check(true, "Responder as marcas")}${check(false, "Gravar 3 reels em lote")}${check(false, "Fechar o planejamento de janeiro")}</ul>
          <span class="pg-add">+ Adicionar prioridade</span>
        </section>
        ${comp("#E67C73", "qui · 14:00", "Gravar vídeo · Eudora", "Publicidade", [[true, "Fazer o pedido do buquê"], [false, "Escrever o roteiro"], [false, "Separar look e cenário"]])}
        ${comp("#D81B60", "sex · 19:00", "Postar o reels do café", "Gravar conteúdos", [[true, "Editar o vídeo"], [false, "Escrever a legenda"], [false, "Escolher a capa"]])}
        ${comp("#8E24AA", "seg · dia todo", "Entregar arte do cliente", "Design (Freelancer)", [[true, "Ler o briefing"], [true, "Primeira versão"], [false, "Ajustes finais"]])}
      </div>
      ${exemplo}`;
  }

  // ------------------------------------------------------------------
  // PRODUÇÃO (prévia do quadro)
  // ------------------------------------------------------------------
  function telaProducao(pag) {
    const card = (t, tipo, data, prog) => `
      <div class="pg-kcard">
        <span class="pg-tag ${tipo === "Publi" ? "publi" : ""}">${tipo}</span>
        <b>${esc(t)}</b>
        <div class="pg-kcard-rodape"><span>${esc(data)}</span>${prog ? `<span>${prog}</span>` : ""}</div>
      </div>`;
    const colunas = [
      ["Ideia", "lavanda", [card("Rotina de skincare da noite", "Orgânico", "sem data"), card("Tour pela cozinha nova", "Orgânico", "sem data")]],
      ["Roteiro", "manteiga", [card("Eudora: buquê de presente", "Publi", "qui 14h", "1/3")]],
      ["Gravar", "rosinha", [card("5 cafés em BH", "Orgânico", "sex 9h30", "2/4"), card("Unboxing da marca", "Publi", "sáb", "0/2")]],
      ["Editar", "pessego", [card("Compras do mês", "Orgânico", "dom")]],
      ["Postado", "salvia", [card("Look do dia", "Orgânico", "ter")]],
    ];
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Planejar", titulo: "Quadro de <em>produção</em>", sub: "Do roteiro ao post: cada conteúdo e cada publi num lugar só.", acoes: `<button class="btn primario" disabled title="Em breve">+ Novo conteúdo</button>` })}
      ${breve("Arraste os cartões entre as colunas. Cada publi vai ter briefing, valor, prazo e pagamento, e os prazos entram no Início e na agenda.")}
      <div class="pg-kanban">
        ${colunas.map(([n, cor, cards]) => `
          <section class="pg-kcol" style="--bg:var(--${cor})">
            <div class="pg-kcol-topo"><b>${n}</b><span>${cards.length}</span></div>
            ${cards.join("")}
            <span class="pg-add">+ Adicionar</span>
          </section>`).join("")}
      </div>
      ${exemplo}`;
  }

  // ------------------------------------------------------------------
  // IDEIAS (anotar funciona; sugestões são exemplo)
  // ------------------------------------------------------------------
  function telaIdeias(pag) {
    const desenhar = () => {
      const lista = ler("ideias_v1", []);
      $("#pg-ideias-lista").innerHTML = lista.length
        ? lista.map((i, k) => `<li><span>${esc(i.t)}</span><button class="btn fantasma pequeno" data-apagar="${k}" aria-label="Apagar ideia">✕</button></li>`).join("")
        : `<li class="pg-vazio">Nenhuma ideia anotada ainda. Escreva acima e aperte Enter.</li>`;
    };
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Planejar", titulo: "Banco de <em>ideias</em>", sub: "Anote na hora que a ideia aparecer. Depois ela vira conteúdo no quadro." })}
      <div class="pg-duas">
        <section class="pl-card">
          ${titulo("Anotar", "Ideia <em>rápida</em>")}
          <form class="linha" id="pg-ideia-form"><input class="campo" id="pg-ideia" placeholder="Ex.: mostrar a rotina de domingo" autocomplete="off"><button class="btn primario">Anotar</button></form>
          <ul class="pg-ideias" id="pg-ideias-lista"></ul>
        </section>
        <section class="pl-card pg-sugestoes">
          ${titulo("Sugestões", "O que <em>gravar</em>")}
          <p class="pl-txt">Em breve, a partir dos seus posts que mais alcançaram e das perguntas dos comentários:</p>
          <div class="pg-sug" style="--bg:var(--pessego)"><span class="sobre">Deu certo</span><b>“5 lugares em BH” alcançou 3× a sua média</b><span>Faça a parte 2 com cafés.</span></div>
          <div class="pg-sug" style="--bg:var(--lavanda)"><span class="sobre">Perguntaram</span><b>“Qual a base que você usa?”</b><span>Apareceu em 14 comentários.</span></div>
          <div class="pg-sug" style="--bg:var(--salvia)"><span class="sobre">Série</span><b>Diário da casa nova</b><span>Seus posts da obra têm mais salvamentos.</span></div>
        </section>
      </div>`;
    desenhar();
    $("#pg-ideia-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const i = $("#pg-ideia");
      const t = i.value.trim();
      if (!t) return;
      gravar("ideias_v1", [{ t, em: Date.now() }, ...ler("ideias_v1", [])]);
      i.value = "";
      desenhar();
    });
    pag.onclick = (e) => {
      const b = e.target.closest("[data-apagar]");
      if (!b) return;
      const l = ler("ideias_v1", []);
      l.splice(Number(b.dataset.apagar), 1);
      gravar("ideias_v1", l);
      desenhar();
    };
  }

  // ------------------------------------------------------------------
  // ROTEIROS (funciona: escreve, calcula o tempo de fala, copia)
  // ------------------------------------------------------------------
  const novoRoteiro = () => ({ id: "r" + Date.now(), titulo: "Roteiro sem nome", gancho: "", corpo: "", cta: "", em: Date.now() });

  function telaRoteiros(pag) {
    let lista = ler("roteiros_v1", []);
    if (!lista.length) lista = [{ ...novoRoteiro(), titulo: "5 cafés pra conhecer em BH", gancho: "Se você mora em BH e ainda não foi nesses cafés, salva esse vídeo.", corpo: "Primeiro: ...\nSegundo: ...\nTerceiro: ...", cta: "Qual eu esqueci? Me conta nos comentários." }];
    let atual = lista[0].id;
    const salvar = () => gravar("roteiros_v1", lista);
    const r = () => lista.find((x) => x.id === atual) || lista[0];
    const palavras = (x) => [x.gancho, x.corpo, x.cta].join(" ").trim().split(/\s+/).filter(Boolean).length;
    const tempo = (x) => Math.round(palavras(x) / 2.5); // ~150 palavras por minuto

    const desenharLista = () => {
      $("#pg-rot-lista").innerHTML = lista.map((x) => `
        <button class="pg-rot-item ${x.id === atual ? "ativo" : ""}" data-rot="${x.id}"><b>${esc(x.titulo || "Sem nome")}</b><span>${tempo(x)}s de fala</span></button>`).join("");
    };
    const desenharTempo = () => {
      const x = r();
      const s = tempo(x);
      $("#pg-rot-tempo").innerHTML = `<b>${s < 60 ? s + "s" : Math.floor(s / 60) + "min " + (s % 60) + "s"}</b> de fala · ${palavras(x)} palavras${s > 90 ? ' · <span class="pg-alerta">longo pra reels</span>' : ""}`;
    };
    const desenharEditor = () => {
      const x = r();
      $("#pg-rot-editor").innerHTML = `
        <input class="campo pg-rot-nome" data-campo="titulo" value="${esc(x.titulo)}" aria-label="Nome do roteiro">
        <div class="grupo"><label>Gancho <span class="pequeno">(os 3 primeiros segundos)</span></label><textarea class="campo" data-campo="gancho" rows="2">${esc(x.gancho)}</textarea></div>
        <div class="grupo"><label>Desenvolvimento</label><textarea class="campo alto" data-campo="corpo" rows="8">${esc(x.corpo)}</textarea></div>
        <div class="grupo"><label>Chamada final</label><textarea class="campo" data-campo="cta" rows="2">${esc(x.cta)}</textarea></div>
        <p class="pg-rot-tempo" id="pg-rot-tempo"></p>
        <div class="pg-rot-acoes">
          <button class="btn primario" data-copiar-rot>Copiar roteiro</button>
          <button class="btn contorno" data-prompt-rot title="Cola no app do Claude e ele melhora o roteiro com a sua voz">Copiar prompt pro Claude</button>
          <button class="btn fantasma perigo" data-apagar-rot>Apagar</button>
        </div>`;
      desenharTempo();
    };

    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Criar", titulo: "Seus <em>roteiros</em>", sub: "Gancho, desenvolvimento e chamada final, com o tempo de fala calculado.", acoes: `<button class="btn primario" data-novo-rot>+ Novo roteiro</button>` })}
      <div class="pg-rot">
        <section class="pl-card pg-rot-lado">${titulo("Seus", "Roteiros")}<div id="pg-rot-lista" class="pg-rot-lista"></div></section>
        <section class="pl-card" id="pg-rot-editor"></section>
      </div>
      <p class="pequeno pg-nota">Por enquanto os roteiros ficam guardados só neste navegador.</p>`;
    desenharLista(); desenharEditor();

    pag.oninput = (e) => {
      const c = e.target.dataset.campo;
      if (!c) return;
      r()[c] = e.target.value;
      r().em = Date.now();
      salvar(); desenharTempo(); desenharLista();
    };
    pag.onclick = async (e) => {
      const it = e.target.closest("[data-rot]");
      if (it) { atual = it.dataset.rot; desenharLista(); desenharEditor(); return; }
      if (e.target.closest("[data-novo-rot]")) { const n = novoRoteiro(); lista.unshift(n); atual = n.id; salvar(); desenharLista(); desenharEditor(); $("[data-campo=titulo]").select(); return; }
      const x = r();
      const texto = `${x.titulo}\n\nGANCHO\n${x.gancho}\n\nDESENVOLVIMENTO\n${x.corpo}\n\nCHAMADA FINAL\n${x.cta}`;
      if (e.target.closest("[data-copiar-rot]")) return copiar(texto, "Roteiro copiado ✓");
      if (e.target.closest("[data-prompt-rot]")) {
        return copiar(`Melhore este roteiro de vídeo curto (Reels/TikTok) mantendo o meu jeito de falar. Deixe o gancho mais forte nos 3 primeiros segundos, corte o que não for essencial e mantenha até 60 segundos de fala. Me devolva no mesmo formato (GANCHO, DESENVOLVIMENTO, CHAMADA FINAL).\n\n${texto}`, "Prompt copiado ✓ Cole no app do Claude");
      }
      if (e.target.closest("[data-apagar-rot]")) {
        if (!(await A.confirmar("Apagar roteiro?", `"${x.titulo}" será apagado deste navegador.`, { sim: "Apagar", perigo: true }))) return;
        lista = lista.filter((y) => y.id !== x.id);
        if (!lista.length) lista = [novoRoteiro()];
        atual = lista[0].id; salvar(); desenharLista(); desenharEditor();
      }
    };
  }

  // ------------------------------------------------------------------
  // PUBLIS (prévia)
  // ------------------------------------------------------------------
  function telaPublis(pag) {
    const publi = (marca, campanha, status, cls, valor, prazo, pagos, entregas) => {
      const feitas = entregas.filter((x) => x[0]).length;
      return `
        <section class="pl-card pg-publi">
          <div class="pg-publi-topo"><div><h3 class="tit-serif">${esc(marca)}</h3><span class="pequeno">${esc(campanha)}</span></div><span class="pg-status ${cls}">${esc(status)}</span></div>
          <div class="pg-publi-nums"><div><span>Valor</span><b>${valor}</b></div><div><span>Prazo</span><b>${prazo}</b></div><div><span>A receber</span><b>${pagos}</b></div></div>
          <span class="sobre">Entregas · ${Math.round((feitas / entregas.length) * 100)}%</span>
          <div class="pl-progresso"><i style="width:${Math.round((feitas / entregas.length) * 100)}%"></i></div>
          <ul class="pg-lista">${entregas.map(([f, t, d]) => check(f, `${t} · ${d}`)).join("")}</ul>
        </section>`;
    };
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Medir", titulo: "Suas <em>publis</em>", sub: "Cada campanha com entregas, prazos e onde está o dinheiro.", acoes: `<button class="btn primario" disabled title="Em breve">+ Nova publi</button>` })}
      ${breve("Cada publi vai ter briefing, valor, prazo, entregas e pagamentos. Os prazos aparecem no Início e na agenda, e dá pra ver quanto falta receber no mês.")}
      <div class="pg-publis">
        ${publi("Marca de beleza", "Lançamento de batom", "Em andamento", "andamento", "R$ X.XXX", "12/jan", "R$ X.XXX", [[true, "Roteiro aprovado", "05/jan"], [false, "1 reels", "12/jan"], [false, "3 stories", "12/jan"]])}
        ${publi("Floricultura", "Dia dos namorados", "Aguardando pagamento", "pagamento", "R$ X.XXX", "entregue", "R$ X.XXX", [[true, "1 reels", "02/jan"], [true, "Stories com link", "02/jan"]])}
        ${publi("App de delivery", "Verão", "Planejando", "planejando", "R$ X.XXX", "30/jan", "R$ X.XXX", [[false, "Briefing", "15/jan"], [false, "2 TikToks", "30/jan"]])}
      </div>
      ${exemplo}`;
  }

  // ------------------------------------------------------------------
  // MARCA (cores, fontes, palavras e prompt pro Claude)
  // ------------------------------------------------------------------
  const CORES_MARCA = [
    ["Rosa vivo", "#E0457F", "#fff"], ["Rosa claro", "#FF649D", "#fff"], ["Manteiga", "#FCE96A", "#231F20"], ["Creme", "#FBF2EB", "#231F20"],
    ["Pêssego", "#F9DCCB", "#231F20"], ["Sálvia", "#DDE7CF", "#231F20"], ["Tinta", "#231F20", "#fff"],
  ];
  const PROMPT_PADRAO = `Use a minha marca em tudo que fizer pra mim (carrosséis, roteiros, legendas, artes, páginas).

QUEM SOU
Fernanda Sette (@fehsette), criadora de conteúdo UGC em Belo Horizonte.

CORES
Rosa vivo #E0457F · Rosa claro #FF649D · Amarelo manteiga #FCE96A · Creme #FBF2EB · Texto #231F20

FONTES
Títulos: Fraunces (serifa, com uma palavra em itálico rosa). Texto: Outfit.

REGRAS DE DESIGN
Carrossel 1080×1350 (4:5), margem de 80px, título nunca colado no topo.

TOM DE VOZ
(escreva aqui como você fala: expressões, gírias, o que evita)`;

  function telaMarca(pag) {
    const pal = ler("marca_v1", {});
    const salvar = () => gravar("marca_v1", pal);
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Marca", titulo: "Tudo que faz ser <em>seu</em>", sub: "Cores, fontes, palavras e o prompt que ensina o Claude a usar a sua marca.", acoes: `<button class="btn primario" data-copiar-prompt>Copiar prompt da marca</button>` })}
      <section class="pl-card pg-marca-cores">
        ${titulo("Paleta", "Suas <em>cores</em>")}
        <div class="pg-cores">${CORES_MARCA.map(([n, hex, tx]) => `<button class="pg-cor" data-hex="${hex}" style="--bg:${hex};--tx:${tx}" title="Copiar ${hex}"><b>${n}</b><span>${hex}</span></button>`).join("")}</div>
        <p class="pequeno">Toque numa cor pra copiar o código.</p>
      </section>
      <div class="pg-duas">
        <section class="pl-card pg-prompt">
          ${titulo("Cole em qualquer chat de IA", "Prompt da <em>marca</em>")}
          <textarea class="campo pg-prompt-texto" id="pg-prompt" rows="12">${esc(pal.prompt || PROMPT_PADRAO)}</textarea>
          <div class="pg-rot-acoes"><button class="btn primario" data-copiar-prompt>Copiar</button><button class="btn fantasma" data-restaurar>Voltar ao modelo</button></div>
        </section>
        <section class="pl-card">
          ${titulo("Toque pra editar", "As <em>palavras</em>")}
          <div class="grupo"><label for="pg-tagline">Frase da marca</label><input class="campo" id="pg-tagline" data-marca="tagline" value="${esc(pal.tagline || "")}" placeholder="Ex.: conteúdo de verdade, do jeitinho mineiro"></div>
          <div class="grupo"><label for="pg-bio">Bio</label><textarea class="campo" id="pg-bio" data-marca="bio" rows="3" placeholder="A bio do seu Instagram">${esc(pal.bio || "")}</textarea></div>
          <div class="grupo"><label for="pg-midia">Pra marcas</label><textarea class="campo" id="pg-midia" data-marca="midia" rows="3" placeholder="Seu texto de apresentação pro mídia kit">${esc(pal.midia || "")}</textarea></div>
          <p class="pequeno">Salva sozinho, neste navegador.</p>
        </section>
      </div>
      <section class="pl-card pg-fontes">
        ${titulo("Tipografia", "Suas <em>fontes</em>")}
        <div class="pg-fontes-grade">
          <div class="pg-fonte" style="--bg:var(--creme)"><span class="sobre">Títulos · Fraunces</span><p class="pg-fonte-titulo">Bom dia, <em>Fernanda</em></p></div>
          <div class="pg-fonte" style="--bg:var(--creme)"><span class="sobre">Texto · Outfit</span><p class="pg-fonte-texto">Conteúdo que conversa com quem assiste. Aa Bb Cc 123</p></div>
        </div>
      </section>`;

    pag.oninput = (e) => {
      const k = e.target.dataset.marca || (e.target.id === "pg-prompt" ? "prompt" : null);
      if (!k) return;
      pal[k] = e.target.value; salvar();
    };
    pag.onclick = async (e) => {
      const c = e.target.closest("[data-hex]");
      if (c) return copiar(c.dataset.hex, `${c.dataset.hex} copiado ✓`);
      if (e.target.closest("[data-copiar-prompt]")) return copiar($("#pg-prompt").value, "Prompt copiado ✓ Cole no app do Claude");
      if (e.target.closest("[data-restaurar]")) {
        if (!(await A.confirmar("Voltar ao modelo?", "O texto do prompt volta pro modelo original.", { sim: "Voltar" }))) return;
        delete pal.prompt; salvar(); $("#pg-prompt").value = PROMPT_PADRAO;
      }
    };
  }

  // ------------------------------------------------------------------
  // Entrada
  // ------------------------------------------------------------------
  const TELAS = { tarefas: telaTarefas, producao: telaProducao, ideias: telaIdeias, roteiros: telaRoteiros, carrossel: (pag) => (window.Carrossel ? Carrossel.abrir(pag) : null), publis: telaPublis, marca: telaMarca };

  function abrir(pag, qual) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    (TELAS[qual] || telaTarefas)(pag);
  }

  window.Paginas = { abrir };
})();
