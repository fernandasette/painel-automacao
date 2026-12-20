// =====================================================================
// portfolio-videos.js: Portfólio > "Enviar vídeo" e Portfólio > "Meus vídeos".
// Pensado pra usar no celular.
//
// ENVIAR VÍDEO: escolhe um ou vários vídeos da galeria; nicho, marca e título de cada um.
//   O próprio aparelho faz a cópia leve (720p, H.264) com a biblioteca
//   Mediabunny (usa o chip de vídeo do celular), tira a capa e envia.
//   O vídeo original (pesado) nunca sobe: fica só a cópia leve + capa.
//
// MEUS VÍDEOS: tudo que está no portfólio, por categoria. Seleciona vários
//   pra excluir (sai do portfólio E apaga o arquivo, liberando espaço),
//   esconder, mover de categoria; muda a ordem; edita marca/título.
//   Mostra o espaço usado e limpa arquivos que não são usados em lugar nenhum.
// =====================================================================
(function () {
  "use strict";
  const A = () => window.App;
  const P = () => window.PortfolioAdmin.api;
  const esc = (s) => A().esc(s);
  const MEDIABUNNY = "https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs";
  const LIMITE_MB = 44;           // o Storage aceita até 50 MB por arquivo
  const TAXA_PADRAO = 2_500_000;  // 2,5 Mbps em 720p: bonito e leve (~19 MB por minuto)
  const ESPACO_TOTAL_MB = 1024;   // plano grátis do Supabase
  const BALDE = "portfolio";
  const NICHOS = ["Cabelo", "Maquiagem", "Skincare", "Bodycare", "Moda", "Acessórios", "Casa", "Gastronomia", "Saúde", "Fitness", "Tech e Apps", "Serviços e Experiências", "E-commerce e Marketplace", "TikTok Shop"];

  const mb = (bytes) => (bytes / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: bytes < 10485760 ? 1 : 0 });
  const ehVideo = (x) => x.tipo === "video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(x.url || "");
  /** Caminho do arquivo dentro do balde (só pros arquivos que estão no nosso Storage). */
  const caminhoDe = (u) => { const m = String(u || "").match(/\/storage\/v1\/object\/public\/portfolio\/([^?#]+)/); return m ? decodeURIComponent(m[1]) : ""; };
  const nichosDisponiveis = () => [...new Set([...P().categorias(), ...NICHOS])];

  // ==================================================================
  // ENVIAR VÍDEO (vários de uma vez)
  // ==================================================================
  // fila = [{ arquivo, capaBlob, capaUrl, nicho, marca, titulo, estado, msg }]
  let fila = [], enviando = false;

  function enviar(pag) {
    if (enviando) return desenharEnvio(pag); // voltou pra tela no meio do envio
    fila.forEach((x) => x.capaUrl && URL.revokeObjectURL(x.capaUrl));
    fila = [];
    desenharEnvio(pag);
  }

  const opcoesNicho = (sel) => `<option value="">Nicho...</option>${nichosDisponiveis().map((n) => `<option ${n === sel ? "selected" : ""}>${esc(n)}</option>`).join("")}${sel && !nichosDisponiveis().includes(sel) ? `<option selected>${esc(sel)}</option>` : ""}<option value="__outro">Outro...</option>`;

  function desenharEnvio(pag) {
    const prontos = fila.filter((x) => x.estado === "ok").length;
    const temFila = fila.length > 0;
    pag.innerHTML = `
      <div class="cabecalho"><div><span class="sobre">Portfólio</span><h1>Enviar <em>vídeos</em></h1><p class="sub">Escolha um ou vários vídeos da galeria. O aparelho deixa cada um leve (720p) antes de enviar.</p></div></div>
      <div class="ev">
        <label class="ev-escolher ${temFila ? "compacto" : ""}" ${enviando ? "hidden" : ""}>
          <span class="ev-escolher-ico">🎬</span>
          <b>${temFila ? "Adicionar mais vídeos" : "Escolher vídeos"}</b>
          <span>pode selecionar vários de uma vez</span>
          <input type="file" accept="video/*" multiple hidden id="ev-arq">
        </label>
        ${temFila && !enviando && fila.some((x) => x.estado !== "ok") ? `
        <div class="ev-todos">
          <b>Preencher todos de uma vez</b>
          <div class="ev-todos-linha">
            <select class="campo" id="ev-todos-nicho">${opcoesNicho("")}</select>
            <input class="campo" id="ev-todos-marca" placeholder="Marca" autocomplete="off">
            <button type="button" class="btn pequeno" id="ev-aplicar">Aplicar em todos</button>
          </div>
          <p class="pequeno">Depois ajuste o que for diferente em cada vídeo.</p>
        </div>` : ""}
        <div class="ev-lista" id="ev-lista">${fila.map(cartaoEnvio).join("")}</div>
        ${temFila ? `<div class="ev-rodape" id="ev-rodape">${rodapeEnvio(prontos)}</div>` : ""}
      </div>`;
    ligarEnvio(pag);
  }

  function cartaoEnvio(x, i) {
    const travado = enviando || x.estado === "ok";
    const st = x.estado === "ok" ? `<span class="vt-st ok">✓ enviado · ${mb(x.tamanho)} MB</span>`
      : x.estado === "erro" ? `<span class="vt-st erro">⚠ ${esc(x.msg)}</span>`
      : x.estado === "indo" ? `<span class="vt-st fila">${esc(x.msg || "preparando...")}</span>`
      : "";
    return `<article class="ev-item ${x.estado || ""}" data-i="${i}">
      <button type="button" class="ev-thumb" data-capa="${i}" title="Escolher a capa" ${travado ? "disabled" : ""}>
        ${x.capaUrl ? `<img src="${x.capaUrl}" alt="">` : `<span>capa...</span>`}
        ${travado ? "" : `<small>trocar capa</small>`}
      </button>
      <div class="ev-item-campos">
        <div class="ev-item-topo"><span class="ev-num">${i + 1}</span><span class="ev-nome">${esc(x.arquivo.name)} · ${mb(x.arquivo.size)} MB</span>
          ${travado ? "" : `<button type="button" class="btn pequeno fantasma perigo" data-tirar="${i}" title="Tirar da lista">✕</button>`}</div>
        <select class="campo" data-campo="nicho" ${travado ? "disabled" : ""}>${opcoesNicho(x.nicho)}</select>
        <input class="campo" data-campo="marca" value="${esc(x.marca)}" placeholder="Marca" autocomplete="off" ${travado ? "disabled" : ""}>
        <input class="campo" data-campo="titulo" value="${esc(x.titulo)}" placeholder="Título (opcional)" autocomplete="off" ${travado ? "disabled" : ""}>
        ${st ? `<div class="ev-st">${st}</div>` : ""}
        ${x.estado === "indo" ? `<div class="ev-barra"><i style="width:${Math.round((x.p || 0) * 100)}%"></i></div>` : ""}
      </div>
    </article>`;
  }

  function rodapeEnvio(prontos) {
    const faltam = fila.filter((x) => x.estado !== "ok").length;
    if (enviando) return `<p><b>Enviando ${prontos + 1} de ${fila.length}...</b> Mantenha esta tela aberta.</p>`;
    if (!faltam) {
      const D = P().dados(), lim = Number(D.limitePorCategoria) || 0;
      const cheias = lim ? [...new Set(fila.map((x) => x.nicho))].filter((c) => (D.trabalhos || []).filter((t) => (t.categoria || "").trim() === c).length > lim) : [];
      return `<div class="ev-ok">✓</div>
        <p><b>${prontos} ${prontos === 1 ? "vídeo enviado" : "vídeos enviados"}!</b> Pra aparecer no site, toque em salvar.</p>
        ${cheias.map((c) => `<div class="aviso amarelo"><span class="ico">!</span><div><b>${esc(c)}</b> passou do seu limite de ${lim}. <a href="#/portfolio/videos/${encodeURIComponent(c)}">Escolher qual sai</a></div></div>`).join("")}
        <div class="ev-acoes">
          <button type="button" class="btn primario" id="ev-salvar">Salvar e atualizar o site</button>
          <button type="button" class="btn" id="ev-limpar">Enviar outros</button>
          <a class="btn fantasma" href="#/portfolio/videos">Ver em Meus vídeos</a>
        </div>`;
    }
    return `<button type="button" class="btn primario ev-enviar" id="ev-enviar">Enviar ${faltam} ${faltam === 1 ? "vídeo" : "vídeos"} pro portfólio</button>`;
  }

  function ligarEnvio(pag) {
    const $ = (s) => pag.querySelector(s);
    const arq = $("#ev-arq");
    if (arq) arq.addEventListener("change", async () => {
      const novos = [...arq.files].filter((f) => f.type.startsWith("video/") || /\.(mov|mp4|m4v|webm)$/i.test(f.name));
      if (!novos.length) return;
      const ultimo = fila[fila.length - 1] || {};
      const itens = novos.map((f) => ({ arquivo: f, capaBlob: null, capaUrl: "", nicho: ultimo.nicho || "", marca: "", titulo: "", estado: "", t: 1 }));
      fila.push(...itens);
      desenharEnvio(pag);
      // capas automáticas (1º segundo), uma de cada vez pra não pesar o celular
      for (const x of itens) {
        if (x.capaBlob || !fila.includes(x)) continue;
        try { await definirCapa(x, 1); } catch { continue; }
        const img = document.querySelector(`.ev-item[data-i="${fila.indexOf(x)}"] .ev-thumb`);
        if (img && !img.disabled) img.innerHTML = `<img src="${x.capaUrl}" alt=""><small>trocar capa</small>`;
      }
    });
    const lista = $("#ev-lista");
    lista.addEventListener("change", (e) => {
      const it = e.target.closest(".ev-item");
      if (!it || !e.target.dataset.campo) return;
      const x = fila[Number(it.dataset.i)];
      if (e.target.value === "__outro") {
        const n = prompt("Nome da categoria:");
        if (n && n.trim()) { x.nicho = n.trim(); it.querySelector("select").innerHTML = opcoesNicho(x.nicho); }
        else e.target.value = x.nicho || "";
        return;
      }
      x[e.target.dataset.campo] = e.target.value.trim();
    });
    lista.addEventListener("input", (e) => {
      const it = e.target.closest(".ev-item");
      if (it && e.target.dataset.campo && e.target.tagName === "INPUT") fila[Number(it.dataset.i)][e.target.dataset.campo] = e.target.value.trim();
    });
    lista.addEventListener("click", async (e) => {
      const tirar = e.target.closest("[data-tirar]");
      if (tirar) { fila.splice(Number(tirar.dataset.tirar), 1); return desenharEnvio(pag); }
      const capa = e.target.closest("[data-capa]");
      if (capa) return escolherCapa(pag, Number(capa.dataset.capa));
    });
    const aplicar = $("#ev-aplicar");
    if (aplicar) aplicar.addEventListener("click", () => {
      let nicho = $("#ev-todos-nicho").value;
      if (nicho === "__outro") nicho = (prompt("Nome da categoria:") || "").trim();
      const marca = $("#ev-todos-marca").value.trim();
      if (!nicho && !marca) return A().toast("Escolha um nicho ou escreva uma marca.");
      fila.forEach((x) => { if (x.estado === "ok") return; if (nicho) x.nicho = nicho; if (marca) x.marca = marca; });
      desenharEnvio(pag);
      A().toast("Aplicado em todos ✓");
    });
    const bt = $("#ev-enviar");
    if (bt) bt.addEventListener("click", () => enviarTodos(pag));
    const salvar = $("#ev-salvar");
    if (salvar) salvar.addEventListener("click", async (e) => {
      e.target.disabled = true;
      if (await P().salvar({ forcar: true })) e.target.textContent = P().publicado() ? "Salvo ✓ o site já está atualizado" : "Salvo ✓ (o portfólio ainda não está publicado)";
      else e.target.disabled = false;
    });
    const limpar = $("#ev-limpar");
    if (limpar) limpar.addEventListener("click", () => enviar(pag));
  }

  async function definirCapa(x, t) {
    const blob = await capaDoArquivo(x.arquivo, t);
    if (x.capaUrl) URL.revokeObjectURL(x.capaUrl);
    x.capaBlob = blob; x.capaUrl = URL.createObjectURL(blob); x.t = t;
  }

  /** Abre o vídeo pra escolher o momento da capa. */
  async function escolherCapa(pag, i) {
    const x = fila[i];
    if (!x) return;
    const url = URL.createObjectURL(x.arquivo);
    let tempo = null;
    await A().modal(`<h2>Escolher a capa</h2>
      <p class="sub" style="margin-top:6px">Pause no momento que quiser e toque em “Usar este momento”.</p>
      <video class="ev-modal-video" src="${url}" controls playsinline muted preload="auto"></video>
      <div class="acoes"><button class="btn" data-acao="fim:nao">Cancelar</button><button class="btn primario" data-acao="fim:ok" id="ev-usar">Usar este momento</button></div>`, {
      aoAbrir: (m) => {
        const v = m.querySelector("video");
        v.addEventListener("loadedmetadata", () => { if (x.t) v.currentTime = Math.min(x.t, v.duration || x.t); }, { once: true });
        m.querySelector("#ev-usar").addEventListener("click", () => { tempo = v.currentTime; v.pause(); });
      },
    });
    URL.revokeObjectURL(url);
    if (tempo === null) return;
    try { await definirCapa(x, tempo); A().toast("Capa escolhida ✓"); }
    catch { A().toast("Não deu pra pegar esse momento. Tente outro."); }
    desenharEnvio(pag);
  }

  async function enviarTodos(pag) {
    const pendentes = fila.filter((x) => x.estado !== "ok");
    const semNicho = pendentes.findIndex((x) => !x.nicho), semMarca = pendentes.findIndex((x) => !x.marca);
    if (semNicho >= 0) return A().toast(`Falta o nicho do vídeo ${fila.indexOf(pendentes[semNicho]) + 1}.`);
    if (semMarca >= 0) return A().toast(`Falta a marca do vídeo ${fila.indexOf(pendentes[semMarca]) + 1}.`);
    enviando = true;
    let trava = null;
    try { trava = await navigator.wakeLock?.request("screen"); } catch { /* tudo bem */ }
    const atualizar = (i) => {
      const el = document.querySelector(`.ev-item[data-i="${i}"]`);
      if (el) el.outerHTML = cartaoEnvio(fila[i], i);
      const r = document.querySelector("#ev-rodape");
      if (r) r.innerHTML = rodapeEnvio(fila.filter((x) => x.estado === "ok").length);
    };
    desenharEnvio(pag);
    for (let i = 0; i < fila.length; i++) {
      const x = fila[i];
      if (x.estado === "ok") continue;
      x.estado = "indo"; x.msg = "Deixando leve... 0%"; x.p = 0; atualizar(i);
      try {
        if (!x.capaBlob) await definirCapa(x, 1);
        let leve;
        try {
          leve = await deixarLeve(x.arquivo, (p) => {
            x.msg = `Deixando leve... ${Math.round(p * 100)}%`; x.p = p * 0.85;
            const el = document.querySelector(`.ev-item[data-i="${i}"]`);
            if (el) { el.querySelector(".vt-st").textContent = x.msg; el.querySelector(".ev-barra i").style.width = Math.round(x.p * 100) + "%"; }
          });
        } catch (e) {
          if (x.arquivo.type === "video/mp4" && x.arquivo.size <= 49 * 1048576) leve = x.arquivo;
          else throw e;
        }
        x.msg = `Enviando ${mb(leve.size)} MB...`; x.p = 0.9; atualizar(i);
        const rv = await P().enviarArquivo(leve);
        if (!rv) throw new Error("o envio falhou (internet?)");
        const rc = await P().enviarArquivo(new File([x.capaBlob], "capa.jpg", { type: "image/jpeg" }), 1280);
        const D = P().dados();
        D.trabalhos = D.trabalhos || [];
        const item = Object.assign(P().novoTrabalho(x.nicho, x.marca, x.titulo), { url: rv.url, tipo: "video", capa: rc ? rc.url : "" });
        let pos = -1;
        D.trabalhos.forEach((t, k) => { if ((t.categoria || "").trim() === x.nicho) pos = k; });
        if (pos < 0) D.trabalhos.push(item); else D.trabalhos.splice(pos + 1, 0, item);
        P().mudou();
        x.estado = "ok"; x.tamanho = leve.size;
      } catch (e) {
        console.warn(e);
        x.estado = "erro"; x.msg = (e && e.message) || "não deu pra enviar";
      }
      atualizar(i);
    }
    enviando = false;
    try { await trava?.release(); } catch { /* ok */ }
    if (document.body.contains(pag)) desenharEnvio(pag);
    const erros = fila.filter((x) => x.estado === "erro").length;
    if (erros) A().toast(`${erros} vídeo(s) não foram. Você pode tentar de novo.`, 5000);
  }

  /** Capa tirada direto do arquivo (plano B quando o navegador não deixa pegar da tela). */
  async function capaDoArquivo(arquivo, t) {
    const M = await import(MEDIABUNNY);
    const input = new M.Input({ source: new M.BlobSource(arquivo), formats: M.ALL_FORMATS });
    const trilha = await input.getPrimaryVideoTrack();
    const w = trilha.displayWidth, h = trilha.displayHeight, k = Math.min(1, 720 / Math.min(w, h));
    const sink = new M.CanvasSink(trilha, { width: Math.round(w * k), height: Math.round(h * k), fit: "fill" });
    const q = (await sink.getCanvas(t)) || (await sink.getCanvas(0));
    if (!q) throw new Error("Não consegui tirar a capa do vídeo.");
    const c = q.canvas;
    return c.convertToBlob ? c.convertToBlob({ type: "image/jpeg", quality: 0.86 }) : new Promise((r) => c.toBlob(r, "image/jpeg", 0.86));
  }

  /** Cópia leve 720p no próprio aparelho. Devolve um File mp4. */
  async function deixarLeve(arquivo, aoProgredir) {
    const M = await import(MEDIABUNNY);
    const input = new M.Input({ source: new M.BlobSource(arquivo), formats: M.ALL_FORMATS });
    const trilha = await input.getPrimaryVideoTrack();
    if (!trilha) throw new Error("Esse arquivo não tem vídeo.");
    const dur = Math.max(1, await input.computeDuration());
    const w = trilha.displayWidth, h = trilha.displayHeight;
    // taxa que cabe no limite, sem passar da padrão
    const taxa = Math.max(600_000, Math.min(TAXA_PADRAO, Math.floor((LIMITE_MB * 8 * 1048576) / dur) - 160_000));
    const opVideo = { codec: "avc", bitrate: taxa, forceTranscode: true };
    if (Math.min(w, h) > 720) { if (h >= w) opVideo.width = 720; else opVideo.height = 720; }
    const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: "in-memory" }), target: new M.BufferTarget() });
    const conv = await M.Conversion.init({ input, output, video: opVideo, audio: { codec: "aac" }, showWarnings: false });
    const perdeu = (tipo) => conv.discardedTracks.some((d) => d.track.type === tipo && d.reason !== "discarded_by_user" && d.reason !== "max_track_count_of_type_reached");
    if (!conv.isValid || perdeu("video")) throw new Error("Este aparelho não consegue comprimir vídeo no navegador.");
    if (perdeu("audio")) throw new Error("Não consegui manter o som do vídeo neste aparelho.");
    conv.onProgress = (p) => aoProgredir(p);
    await conv.execute();
    const buf = output.target.buffer;
    if (!buf || buf.byteLength / 1048576 > 49) throw new Error("O vídeo ficou grande demais mesmo comprimido. Corte um pedaço e tente de novo.");
    return new File([buf], "video.mp4", { type: "video/mp4" });
  }

  // ==================================================================
  // MEUS VÍDEOS
  // ==================================================================
  let filtroCat = "", selecionando = false, selecionados = new Set(), arquivos = null;

  async function meus(pag, catInicial = "") {
    filtroCat = catInicial ? decodeURIComponent(catInicial) : "";
    selecionando = !!catInicial && pareceCheia(filtroCat);
    selecionados = new Set();
    pag.innerHTML = `
      <div class="cabecalho"><div><span class="sobre">Portfólio</span><h1>Meus <em>vídeos</em></h1><p class="sub">Tudo que está no portfólio. Toque em “Selecionar” pra excluir, esconder ou mudar vários de categoria.</p></div></div>
      <div id="mv"></div>`;
    desenharMeus(pag);
    arquivos = await listarArquivos();
    if (document.body.contains(pag)) desenharEspaco(pag);
  }

  function pareceCheia(cat) {
    const D = P().dados(), lim = Number(D.limitePorCategoria) || 0;
    return lim > 0 && (D.trabalhos || []).filter((x) => (x.categoria || "").trim() === cat).length > lim;
  }

  /** Lista os arquivos do Storage (vídeos e fotos) com o tamanho. null se não tiver permissão. */
  async function listarArquivos() {
    const sb = A().sb;
    if (!sb) return null;
    const todos = [];
    for (const pasta of ["videos", "fotos"]) {
      for (let pg = 0; pg < 20; pg++) {
        const { data, error } = await sb.storage.from(BALDE).list(pasta, { limit: 1000, offset: pg * 1000 });
        if (error) return null;
        const arq = (data || []).filter((x) => x.id && x.metadata);
        todos.push(...arq.map((x) => ({ caminho: `${pasta}/${x.name}`, bytes: Number(x.metadata.size) || 0 })));
        if ((data || []).length < 1000) break;
      }
    }
    return todos;
  }

  function desenharEspaco(pag) {
    const el = pag.querySelector("#mv-espaco");
    if (!el) return;
    const D = P().dados();
    const usaStorage = (D.trabalhos || []).some((x) => caminhoDe(x.url));
    if (!arquivos || (!arquivos.length && usaStorage)) {
      el.innerHTML = `<span class="pequeno">Pra ver o espaço usado e apagar arquivos, falta uma permissão no Supabase (sql/06_portfolio_arquivos.sql).</span>`;
      return;
    }
    const total = arquivos.reduce((s, x) => s + x.bytes, 0);
    const pct = Math.min(100, (total / 1048576 / ESPACO_TOTAL_MB) * 100);
    el.innerHTML = `
      <div class="mv-espaco-txt"><b>${mb(total)} MB</b> de ${ESPACO_TOTAL_MB / 1024} GB usados · ${arquivos.length} arquivos</div>
      <div class="mv-espaco-barra ${pct > 85 ? "cheio" : ""}"><i style="width:${pct}%"></i></div>
      <button type="button" class="btn pequeno fantasma" id="mv-limpar">Limpar arquivos sem uso</button>`;
    el.querySelector("#mv-limpar").addEventListener("click", () => limparSemUso(pag));
  }

  function desenharMeus(pag) {
    const el = document.createElement("div");
    el.id = "mv";
    pag.querySelector("#mv").replaceWith(el);
    const D = P().dados();
    const trabs = (D.trabalhos || []).map((x, i) => ({ x, i }));
    const cats = P().categorias();
    const semCat = trabs.some(({ x }) => !(x.categoria || "").trim());
    const lista = [...cats, ...(semCat ? [""] : [])];
    const contar = (c) => trabs.filter(({ x }) => (x.categoria || "").trim() === c).length;
    const lim = Number(D.limitePorCategoria) || 0;
    if (filtroCat && !lista.includes(filtroCat)) filtroCat = "";
    const visiveis = lista.filter((c) => !filtroCat || c === filtroCat);

    el.innerHTML = `
      <div class="mv-topo">
        <div class="mv-espaco" id="mv-espaco"><span class="pequeno">Calculando espaço usado...</span></div>
        <label class="mv-limite">Limite por categoria
          <input class="campo" type="number" min="0" max="99" id="mv-limite" value="${lim || ""}" placeholder="sem"></label>
      </div>
      <div class="mv-chips">
        <button type="button" class="mv-chip ${filtroCat ? "" : "ativo"}" data-cat="">Todas <small>${trabs.length}</small></button>
        ${lista.map((c) => `<button type="button" class="mv-chip ${filtroCat === c ? "ativo" : ""} ${lim && contar(c) > lim ? "acima" : ""}" data-cat="${esc(c)}">${esc(c || "Sem categoria")} <small>${contar(c)}</small></button>`).join("")}
      </div>
      <div class="mv-barra-sel">
        <button type="button" class="btn pequeno ${selecionando ? "primario" : ""}" id="mv-selecionar">${selecionando ? "Pronto" : "Selecionar"}</button>
        ${selecionando ? `<span class="pequeno">Toque nos vídeos pra marcar.</span>` : ""}
      </div>
      ${trabs.length ? visiveis.map((c) => {
        const itens = trabs.filter(({ x }) => (x.categoria || "").trim() === c);
        return `<section class="mv-grupo">
          <h2 class="mv-grupo-tit">${esc(c || "Sem categoria")} <span class="${lim && itens.length > lim ? "acima" : ""}">${itens.length}${lim ? ` de ${lim}` : ""}</span></h2>
          <div class="mv-grade">${itens.map(({ x, i }, n) => cartao(x, i, n, itens.length)).join("")}</div>
        </section>`;
      }).join("") : `<p class="muted">Nenhum vídeo no portfólio ainda. <a href="#/portfolio/enviar">Enviar o primeiro</a></p>`}
      <div class="mv-acoes" id="mv-acoes" ${selecionando && selecionados.size ? "" : "hidden"}>
        <b id="mv-qtd">${selecionados.size} selecionado(s)</b>
        <select class="campo" id="mv-mover"><option value="">Mover para...</option>${[...new Set([...cats, ...NICHOS])].map((c) => `<option>${esc(c)}</option>`).join("")}</select>
        <button type="button" class="btn pequeno" id="mv-esconder">Esconder / mostrar</button>
        <button type="button" class="btn pequeno perigo" id="mv-excluir">Excluir</button>
      </div>
      <div class="mv-salvar" id="mv-salvar" hidden>
        <span>Você tem mudanças não salvas.</span>
        <button type="button" class="btn primario pequeno" id="mv-salvar-bt">Salvar e atualizar o site</button>
      </div>`;
    if (arquivos) desenharEspaco(pag);
    ligarMeus(pag);
    mostrarSalvar(pag);
  }

  function cartao(x, i, n, total) {
    const sel = selecionados.has(i);
    const capa = x.capa || (!ehVideo(x) ? x.url : "");
    const midia = capa
      ? `<img src="${esc(capa)}" alt="" loading="lazy">`
      : ehVideo(x) ? `<video src="${esc(x.url)}#t=0.5" muted playsinline preload="metadata"></video>` : `<span class="mv-link">link</span>`;
    return `<article class="mv-card ${sel ? "sel" : ""} ${x.oculto ? "oculto" : ""}" data-i="${i}">
      <div class="mv-midia">
        ${midia}
        ${ehVideo(x) && !selecionando ? `<button type="button" class="mv-play" data-tocar="${i}" title="Assistir">▶</button>` : ""}
        ${selecionando ? `<span class="mv-check">${sel ? "✓" : ""}</span>` : ""}
        <div class="mv-selos">${x.oculto ? `<span>escondido</span>` : ""}${x.destaque ? `<span>destaque</span>` : ""}</div>
      </div>
      <div class="mv-info">
        <b>${esc(x.marca || "Sem marca")}</b>
        <span>${esc(x.titulo || "")}</span>
      </div>
      ${selecionando ? "" : `<div class="mv-botoes">
        <button type="button" class="btn pequeno fantasma" data-ordem="${i}" data-dir="-1" title="Mais pra frente" ${n ? "" : "disabled"}>←</button>
        <button type="button" class="btn pequeno fantasma" data-ordem="${i}" data-dir="1" title="Mais pra trás" ${n < total - 1 ? "" : "disabled"}>→</button>
        <button type="button" class="btn pequeno fantasma" data-editar="${i}">Editar</button>
      </div>`}
    </article>`;
  }

  function mostrarSalvar(pag) {
    const el = pag.querySelector("#mv-salvar");
    if (el) el.hidden = !window.PortfolioAdmin.sujo();
  }

  function ligarMeus(pag) {
    const el = pag.querySelector("#mv");
    const D = P().dados();
    const redesenhar = () => desenharMeus(pag);
    const alterou = () => { P().mudou(); redesenhar(); };

    el.querySelector("#mv-limite").addEventListener("change", (e) => {
      D.limitePorCategoria = Math.max(0, Number(e.target.value) || 0);
      alterou();
    });
    el.querySelector("#mv-selecionar").addEventListener("click", () => { selecionando = !selecionando; selecionados.clear(); redesenhar(); });
    el.querySelectorAll(".mv-chip").forEach((b) => b.addEventListener("click", () => { filtroCat = b.dataset.cat; redesenhar(); }));
    el.querySelector("#mv-salvar-bt").addEventListener("click", async (e) => {
      e.target.disabled = true;
      if (await P().salvar({ forcar: true })) redesenhar(); else e.target.disabled = false;
    });

    el.addEventListener("click", async (e) => {
      const card = e.target.closest(".mv-card");
      const tocar = e.target.closest("[data-tocar]");
      if (tocar) {
        const x = D.trabalhos[Number(tocar.dataset.tocar)];
        el.querySelectorAll(".mv-midia video.tocando").forEach((v) => v.remove());
        const m = tocar.closest(".mv-midia");
        m.insertAdjacentHTML("beforeend", `<video class="tocando" src="${esc(x.url)}" controls autoplay playsinline></video>`);
        return;
      }
      const ord = e.target.closest("[data-ordem]");
      if (ord) {
        const i = Number(ord.dataset.ordem), cat = (D.trabalhos[i].categoria || "").trim();
        const mesmos = D.trabalhos.map((x, k) => ((x.categoria || "").trim() === cat ? k : -1)).filter((k) => k >= 0);
        const pos = mesmos.indexOf(i), j = mesmos[pos + Number(ord.dataset.dir)];
        if (j === undefined) return;
        [D.trabalhos[i], D.trabalhos[j]] = [D.trabalhos[j], D.trabalhos[i]];
        return alterou();
      }
      const ed = e.target.closest("[data-editar]");
      if (ed) return editar(pag, Number(ed.dataset.editar));
      if (card && selecionando) {
        const i = Number(card.dataset.i);
        if (selecionados.has(i)) selecionados.delete(i); else selecionados.add(i);
        card.classList.toggle("sel", selecionados.has(i));
        card.querySelector(".mv-check").textContent = selecionados.has(i) ? "✓" : "";
        el.querySelector("#mv-acoes").hidden = !selecionados.size;
        el.querySelector("#mv-qtd").textContent = `${selecionados.size} selecionado(s)`;
      }
    });

    el.querySelector("#mv-mover").addEventListener("change", (e) => {
      const c = e.target.value;
      if (!c) return;
      selecionados.forEach((i) => { D.trabalhos[i].categoria = c; });
      A().toast(`${selecionados.size} movido(s) pra ${c}.`);
      selecionados.clear(); selecionando = false;
      alterou();
    });
    el.querySelector("#mv-esconder").addEventListener("click", () => {
      const lista = [...selecionados].map((i) => D.trabalhos[i]);
      const esconder = lista.some((x) => !x.oculto); // se algum aparece, esconde todos; senão mostra todos
      lista.forEach((x) => { x.oculto = esconder; });
      A().toast(esconder ? "Escondidos: somem do site, mas continuam guardados." : "Voltam a aparecer no site.");
      selecionados.clear(); selecionando = false;
      alterou();
    });
    el.querySelector("#mv-excluir").addEventListener("click", () => excluir(pag));
  }

  async function editar(pag, i) {
    const D = P().dados(), x = D.trabalhos[i];
    const r = await A().modal(`<h2>Editar</h2>
      <div class="grupo" style="margin-top:12px"><label>Marca</label><input class="campo" id="me-marca" value="${esc(x.marca || "")}"></div>
      <div class="grupo"><label>Título</label><input class="campo" id="me-titulo" value="${esc(x.titulo || "")}"></div>
      <div class="grupo"><label>Nicho (categoria)</label><input class="campo" id="me-cat" value="${esc(x.categoria || "")}" list="me-cats">
        <datalist id="me-cats">${nichosDisponiveis().map((c) => `<option value="${esc(c)}">`).join("")}</datalist></div>
      <div class="grupo"><label class="interruptor"><input type="checkbox" id="me-dest" ${x.destaque ? "checked" : ""}><span class="trilho"></span><span class="txt"><b>Mostrar nos destaques</b></span></label></div>
      <div class="acoes"><button class="btn" data-acao="fim:nao">Cancelar</button><button class="btn primario" data-acao="fim:ok" id="me-ok">Pronto</button></div>`, {
      aoAbrir: (m) => {
        // guarda os valores antes do modal fechar
        m.querySelector("#me-ok").addEventListener("click", () => {
          x._ed = { marca: m.querySelector("#me-marca").value.trim(), titulo: m.querySelector("#me-titulo").value.trim(), categoria: m.querySelector("#me-cat").value.trim(), destaque: m.querySelector("#me-dest").checked };
        });
      },
    });
    const novo = x._ed; delete x._ed;
    if (r !== "ok" || !novo) return;
    Object.assign(x, novo);
    P().mudou();
    desenharMeus(pag);
  }

  /** Exclui de verdade: sai do portfólio, salva, e apaga os arquivos (vídeo + capa) do Storage. */
  async function excluir(pag) {
    const D = P().dados();
    const idx = [...selecionados].sort((a, b) => b - a);
    const itens = idx.map((i) => D.trabalhos[i]);
    const restante = (D.trabalhos || []).filter((_, i) => !selecionados.has(i));
    // só apaga o arquivo se nada mais usa ele (ex: a mesma capa em dois lugares)
    const resto = JSON.stringify({ ...D, trabalhos: restante });
    const caminhos = [...new Set(itens.flatMap((x) => [caminhoDe(x.url), caminhoDe(x.capa)]).filter((c) => c && !resto.includes(c)))];
    const tamanho = (arquivos || []).filter((a) => caminhos.includes(a.caminho)).reduce((s, a) => s + a.bytes, 0);
    const ok = await A().confirmar(
      `Excluir ${itens.length} ${itens.length === 1 ? "vídeo" : "vídeos"}?`,
      `${itens.map((x) => x.marca || "sem marca").join(", ")}. Eles saem do portfólio, o site é atualizado na hora e os arquivos são apagados de vez${tamanho ? ` (libera ${mb(tamanho)} MB)` : ""}. O original no seu celular ou no Drive não é afetado.`,
      { sim: "Excluir de vez", perigo: true });
    if (!ok) return;
    for (const x of itens) if (x.driveId && window.Vitrine) await window.Vitrine.definirVoto(x.driveId, "nao");
    D.trabalhos = restante;
    P().mudou();
    if (!(await P().salvar({ forcar: true }))) { A().toast("Não salvou, então nenhum arquivo foi apagado. Tente de novo."); return desenharMeus(pag); }
    selecionados.clear(); selecionando = false;
    if (caminhos.length) {
      const { error } = await A().sb.storage.from(BALDE).remove(caminhos);
      if (error) A().toast("Saíram do portfólio, mas não consegui apagar os arquivos (falta a permissão do sql/06).", 6000);
      else A().toast(`Excluído ✓${tamanho ? ` ${mb(tamanho)} MB liberados.` : ""}`);
    } else A().toast("Excluído ✓");
    arquivos = await listarArquivos();
    desenharMeus(pag);
  }

  /** Apaga arquivos do Storage que não aparecem em lugar nenhum (portfólio salvo, rascunho, vitrine). */
  async function limparSemUso(pag) {
    if (window.PortfolioAdmin.sujo()) { A().toast("Salve as mudanças antes de limpar."); return; }
    const sb = A().sb;
    const { data, error } = await sb.from("portfolio").select("dados");
    if (error) { A().toast("Não deu pra conferir agora. Tente de novo."); return; }
    let usado = JSON.stringify(data.map((r) => r.dados)) + JSON.stringify(P().dados());
    try { usado += localStorage.getItem("portfolio_rascunho") || ""; } catch { /* ok */ }
    arquivos = await listarArquivos();
    if (!arquivos) return desenharEspaco(pag);
    const sobras = arquivos.filter((a) => !usado.includes(a.caminho));
    if (!sobras.length) { A().toast("Nenhum arquivo sobrando ✓"); return; }
    const tam = sobras.reduce((s, a) => s + a.bytes, 0);
    const ok = await A().confirmar(`Apagar ${sobras.length} arquivo(s) sem uso?`,
      `São arquivos guardados que não aparecem em lugar nenhum do portfólio (ex: logos antigas que você trocou). Libera ${mb(tam)} MB. Não dá pra desfazer.`,
      { sim: "Apagar", perigo: true });
    if (!ok) return;
    const { error: e2 } = await sb.storage.from(BALDE).remove(sobras.map((a) => a.caminho));
    A().toast(e2 ? "Não consegui apagar: " + e2.message : `Pronto ✓ ${mb(tam)} MB liberados.`, 5000);
    arquivos = await listarArquivos();
    desenharEspaco(pag);
  }

  window.PortfolioVideos = { enviar, meus };
})();
