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
  // ------------------------------------------------------------------
  // IDEIAS (anotar funciona; sugestões são exemplo)
  // ------------------------------------------------------------------
  const SETA_P = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
  const REDES = { instagram: "Instagram", tiktok: "TikTok" };
  function telaIdeias(pag) {
    let rede = localStorage.getItem("ideias_rede") === "tiktok" ? "tiktok" : "instagram";
    // ideia antiga (sem rede) aparece nas duas
    const daRede = (i) => !i.r || i.r === rede;
    const desenhar = () => {
      const lista = ler("ideias_v1", []).map((i, k) => ({ ...i, k })).filter(daRede);
      $("#pg-ideias-lista").innerHTML = lista.length
        ? lista.map((i) => `<li><span>${esc(i.t)}</span><button class="btn contorno pequeno" data-quadro="${i.k}" title="Levar pro Kanban">Pro quadro ${SETA_P}</button><button class="btn fantasma pequeno" data-apagar="${i.k}" aria-label="Apagar ideia">✕</button></li>`).join("")
        : `<li class="pg-vazio">Nenhuma ideia pro ${REDES[rede]} ainda. Escreva acima e aperte Enter.</li>`;
    };
    const montar = () => {
      $$("[data-rede]", pag).forEach((b) => { b.classList.toggle("ativo", b.dataset.rede === rede); b.setAttribute("aria-pressed", String(b.dataset.rede === rede)); });
      $("#pg-ideia").placeholder = rede === "tiktok" ? "Ex.: trend do momento com a obra" : "Ex.: mostrar a rotina de domingo";
      $("#pg-ideias-tit").innerHTML = `Ideias pro <em>${REDES[rede]}</em>`;
      $("#pg-sug-tit").innerHTML = `O que gravar no <em>${REDES[rede]}</em>`;
      desenhar();
      if (window.Sugestoes) Sugestoes.desenhar($("#pg-sugestoes"), false, rede);
    };
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Planejar", titulo: "Banco de <em>ideias</em>", sub: "Anote na hora que a ideia aparecer. Depois é só mandar pro Kanban.",
        acoes: `<div class="segmentos" role="group" aria-label="Rede">${Object.entries(REDES).map(([k, n]) => `<button type="button" data-rede="${k}">${n}</button>`).join("")}</div>` })}
      <div class="pg-duas">
        <section class="pl-card">
          <div class="sec-tit"><span class="sobre">Anotar</span><h2 class="tit-serif" id="pg-ideias-tit"></h2></div>
          <form class="linha" id="pg-ideia-form"><input class="campo" id="pg-ideia" autocomplete="off"><button class="btn primario">Anotar</button></form>
          <ul class="pg-ideias" id="pg-ideias-lista"></ul>
        </section>
        <section class="pl-card pg-sugestoes">
          <div class="sec-tit"><span class="sobre">Sugestões</span><h2 class="tit-serif" id="pg-sug-tit"></h2></div>
          <div id="pg-sugestoes"></div>
        </section>
      </div>`;
    montar();
    $("#pg-ideia-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const i = $("#pg-ideia");
      const t = i.value.trim();
      if (!t) return;
      gravar("ideias_v1", [{ t, r: rede, em: Date.now() }, ...ler("ideias_v1", [])]);
      i.value = "";
      desenhar();
    });
    pag.onclick = async (e) => {
      const r = e.target.closest("[data-rede]");
      if (r) {
        if (r.dataset.rede === rede) return;
        rede = r.dataset.rede;
        localStorage.setItem("ideias_rede", rede);
        montar();
        return;
      }
      const q = e.target.closest("[data-quadro]");
      if (q && window.Producao) {
        const l = ler("ideias_v1", []);
        const ideia = l[Number(q.dataset.quadro)];
        if (!ideia || !(await Producao.criarDeIdeia(ideia.t, ideia.r === "tiktok" || (!ideia.r && rede === "tiktok") ? { formato: "TikTok" } : {}))) return;
        l.splice(Number(q.dataset.quadro), 1);
        gravar("ideias_v1", l);
        desenhar();
        A.toast("Foi pro quadro, na coluna Ideia ✓");
        return;
      }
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
  // MARCA (cores, fontes, palavras e prompt pro Claude)
  // ------------------------------------------------------------------
  function telaMarca(pag) {
    const M = window.Marca;
    let pal = M.dados();
    const salvar = () => M.salvar(pal);
    const prompt = () => M.atualizarPrompt(pal.prompt, pal);
    const opcoesFonte = (sel) => M.fontesDisponiveis(pal).map((f) => `<option value="${esc(f)}" ${f === sel ? "selected" : ""}>${esc(f)}${M.FONTES_PAINEL.includes(f) ? "" : " (enviada)"}</option>`).join("");
    const coresHtml = () => `${M.cores(pal).map(([n, hex], i) => `
      <div class="pg-cor" style="--bg:${esc(hex)};--tx:${M.corTexto(hex)}">
        <button type="button" class="pg-cor-x" data-cor-x="${i}" aria-label="Tirar ${esc(n)} da paleta" title="Tirar da paleta">✕</button>
        <label class="pg-cor-troca" title="Trocar a cor"><input type="color" value="${esc(hex)}" data-cor-hex="${i}" aria-label="Cor ${esc(n)}"><span>trocar</span></label>
        <input class="pg-cor-nome" value="${esc(n)}" data-cor-nome="${i}" aria-label="Nome da cor">
        <button type="button" class="pg-cor-cod" data-hex="${esc(hex)}" title="Copiar ${esc(hex)}">${esc(hex.toUpperCase())}</button>
      </div>`).join("")}
      ${M.cores(pal).length < 12 ? `<button type="button" class="pg-cor pg-cor-nova" data-cor-nova><span>+</span>Nova cor</button>` : ""}`;
    const fontesHtml = () => {
      const f = M.fontes(pal);
      return `
        <div class="pg-fontes-grade">
          <div class="pg-fonte" style="--bg:var(--creme)">
            <div class="grupo"><label for="pg-f-tit">Fonte dos títulos</label><select class="campo" id="pg-f-tit" data-fonte="fonteTitulo">${opcoesFonte(f.titulo)}</select></div>
            <p class="pg-fonte-titulo" style="font-family:'${esc(f.titulo)}', serif">Bom dia, <em>Fernanda</em></p>
          </div>
          <div class="pg-fonte" style="--bg:var(--creme)">
            <div class="grupo"><label for="pg-f-txt">Fonte do texto</label><select class="campo" id="pg-f-txt" data-fonte="fonteTexto">${opcoesFonte(f.texto)}</select></div>
            <p class="pg-fonte-texto" style="font-family:'${esc(f.texto)}', sans-serif">Conteúdo que conversa com quem assiste. Aa Bb Cc 123</p>
          </div>
        </div>
        <div class="pg-fonte-enviar">
          <label class="btn contorno">Enviar uma fonte<input type="file" accept=".ttf,.otf,.woff,.woff2" data-fonte-arquivo hidden></label>
          <span class="pequeno">Arquivo .ttf, .otf, .woff ou .woff2. Ela vira opção aqui e, escolhida, passa a ser a fonte do Carrossel Studio.</span>
        </div>
        ${M.enviadas(pal).length ? `<div class="pg-fontes-enviadas">${M.enviadas(pal).map((x) => `<span class="pg-tag" style="font-family:'${esc(x.nome)}'">${esc(x.nome)} <button type="button" class="link-btn" data-fonte-x="${esc(x.nome)}" aria-label="Apagar ${esc(x.nome)}">✕</button></span>`).join("")}</div>` : ""}`;
    };
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Marca", titulo: "Tudo que faz ser <em>seu</em>", sub: "Cores, fontes, palavras e o prompt que ensina o Claude a usar a sua marca.", acoes: `<button class="btn primario" data-copiar-prompt>Copiar prompt da marca</button>` })}
      <section class="pl-card pg-marca-cores">
        ${titulo("Paleta", "Suas <em>cores</em>")}
        <div class="pg-cores" id="pg-cores">${coresHtml()}</div>
        <p class="pequeno">Toque em "trocar" pra escolher outra cor, no nome pra renomear e no código pra copiar. O prompt e a paleta "Minha marca" do Carrossel mudam juntos.</p>
      </section>
      <div class="pg-duas">
        <section class="pl-card pg-prompt">
          ${titulo("Cole em qualquer chat de IA", "Prompt da <em>marca</em>")}
          <textarea class="campo pg-prompt-texto" id="pg-prompt" rows="14">${esc(prompt())}</textarea>
          <p class="pequeno">As linhas de CORES e FONTES se atualizam sozinhas. O resto você escreve do seu jeito.</p>
          <div class="pg-rot-acoes"><button class="btn primario" data-copiar-prompt>Copiar</button><button class="btn fantasma" data-restaurar>Voltar ao modelo</button></div>
        </section>
        <section class="pl-card">
          ${titulo("Toque pra editar", "As <em>palavras</em>")}
          <div class="grupo"><label for="pg-tagline">Frase da marca</label><input class="campo" id="pg-tagline" data-marca="tagline" value="${esc(pal.tagline || "")}" placeholder="Ex.: conteúdo de verdade, do jeitinho mineiro"></div>
          <div class="grupo"><label for="pg-bio">Bio</label><textarea class="campo" id="pg-bio" data-marca="bio" rows="3" placeholder="A bio do seu Instagram">${esc(pal.bio || "")}</textarea></div>
          <div class="grupo"><label for="pg-midia">Pra marcas</label><textarea class="campo" id="pg-midia" data-marca="midia" rows="3" placeholder="Seu texto de apresentação pro mídia kit">${esc(pal.midia || "")}</textarea></div>
          <p class="pequeno">Salva sozinho, na sua conta.</p>
        </section>
      </div>
      <section class="pl-card pg-fontes">
        ${titulo("Tipografia", "Suas <em>fontes</em>")}
        <div id="pg-fontes">${fontesHtml()}</div>
      </section>`;

    const mudouMarca = (redesenharCores = true) => {
      if (pal.prompt) pal.prompt = prompt();
      salvar();
      $("#pg-prompt").value = prompt();
      if (redesenharCores) $("#pg-cores").innerHTML = coresHtml();
    };
    M.carregarFontes(pal).then(() => { if ($("#pg-fontes")) $("#pg-fontes").innerHTML = fontesHtml(); });

    let timerCor = null;
    pag.oninput = (e) => {
      const t = e.target;
      if (t.dataset.corHex !== undefined) {
        const l = M.cores(pal); l[Number(t.dataset.corHex)][1] = t.value.toUpperCase(); pal.cores = l;
        const card = t.closest(".pg-cor"); card.style.setProperty("--bg", t.value); card.style.setProperty("--tx", M.corTexto(t.value));
        card.querySelector(".pg-cor-cod").textContent = t.value.toUpperCase(); card.querySelector(".pg-cor-cod").dataset.hex = t.value.toUpperCase();
        clearTimeout(timerCor); timerCor = setTimeout(() => mudouMarca(false), 250);
        return;
      }
      if (t.dataset.corNome !== undefined) { const l = M.cores(pal); l[Number(t.dataset.corNome)][0] = t.value; pal.cores = l; mudouMarca(false); return; }
      const k = t.dataset.marca || (t.id === "pg-prompt" ? "prompt" : null);
      if (!k) return;
      pal[k] = t.value; salvar();
    };
    pag.onchange = async (e) => {
      const t = e.target;
      if (t.dataset.fonte) { pal[t.dataset.fonte] = t.value; mudouMarca(false); $("#pg-fontes").innerHTML = fontesHtml(); A.toast(`${t.value} ${t.dataset.fonte === "fonteTitulo" ? "nos títulos" : "no texto"} ✓`); return; }
      if (t.matches("[data-fonte-arquivo]") && t.files[0]) {
        A.toast("Enviando a fonte...");
        try {
          const nome = await M.enviarFonte(t.files[0]);
          pal = M.dados();
          if (!pal.fonteTitulo || M.FONTES_PAINEL.includes(pal.fonteTitulo)) pal.fonteTitulo = nome; // a fonte nova vira a dos títulos
          mudouMarca(false);
          $("#pg-fontes").innerHTML = fontesHtml();
          A.toast(`${nome} enviada ✓ Agora é a fonte dos títulos (e do Carrossel)`, 4200);
        } catch (err) { A.alerta("Não deu pra enviar a fonte", esc(err.message || "erro")); }
      }
    };
    pag.onclick = async (e) => {
      const c = e.target.closest("[data-hex]");
      if (c) return copiar(c.dataset.hex, `${c.dataset.hex} copiado ✓`);
      if (e.target.closest("[data-cor-nova]")) { const l = M.cores(pal); l.push(["Nova cor", "#B8A1E3"]); pal.cores = l; mudouMarca(); return; }
      const x = e.target.closest("[data-cor-x]");
      if (x) {
        const l = M.cores(pal);
        if (l.length <= 2) { A.toast("A paleta precisa de pelo menos 2 cores"); return; }
        if (!(await A.confirmar("Tirar essa cor?", `${esc(l[Number(x.dataset.corX)][0])} sai da paleta.`, { sim: "Tirar" }))) return;
        l.splice(Number(x.dataset.corX), 1); pal.cores = l; mudouMarca(); return;
      }
      const fx = e.target.closest("[data-fonte-x]");
      if (fx) {
        if (!(await A.confirmar("Apagar a fonte?", `${esc(fx.dataset.fonteX)} sai das opções.`, { sim: "Apagar", perigo: true }))) return;
        M.apagarFonte(fx.dataset.fonteX); pal = M.dados(); $("#pg-fontes").innerHTML = fontesHtml(); $("#pg-prompt").value = prompt(); return;
      }
      if (e.target.closest("[data-copiar-prompt]")) return copiar($("#pg-prompt").value, "Prompt copiado ✓ Cole no app do Claude");
      if (e.target.closest("[data-restaurar]")) {
        if (!(await A.confirmar("Voltar ao modelo?", "O texto do prompt volta pro modelo (com as suas cores e fontes atuais).", { sim: "Voltar" }))) return;
        delete pal.prompt; salvar(); $("#pg-prompt").value = prompt();
      }
    };
  }

  // ------------------------------------------------------------------
  // Entrada
  // ------------------------------------------------------------------
  const TELAS = { tarefas: (pag) => (window.Tarefas ? Tarefas.abrir(pag) : null), producao: (pag) => (window.Producao ? Producao.abrir(pag) : null), ideias: telaIdeias, roteiros: telaRoteiros, carrossel: (pag) => (window.Carrossel ? Carrossel.abrir(pag) : null), publis: (pag) => (window.Publis ? Publis.abrir(pag) : null), tiktok: (pag) => (window.TikTok ? TikTok.abrir(pag) : null), marca: telaMarca };

  function abrir(pag, qual) {
    A = window.App; esc = A.esc; $ = A.$; $$ = A.$$;
    (TELAS[qual] || TELAS.tarefas)(pag);
  }

  window.Paginas = { abrir };
})();
