// =====================================================================
// portfolio-videos.js: Portfólio > "Enviar vídeo" e Portfólio > "Meus vídeos".
// Pensado pra usar no celular.
//
// ENVIAR VÍDEO: escolhe o vídeo da galeria, nicho, marca e título.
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
  // ENVIAR VÍDEO
  // ==================================================================
  let envio = null; // { arquivo, urlLocal, capaBlob }

  function enviar(pag) {
    envio = null;
    pag.innerHTML = `
      <div class="cabecalho"><div><h1>Enviar vídeo</h1><p class="sub">Direto da galeria. O aparelho deixa o vídeo leve (720p) antes de enviar, então ele carrega rápido no site e ocupa pouco espaço.</p></div></div>
      <div class="ev">
        <label class="ev-escolher" id="ev-escolher">
          <span class="ev-escolher-ico">🎬</span>
          <b>Escolher vídeo</b>
          <span>da galeria ou dos arquivos</span>
          <input type="file" accept="video/*" hidden id="ev-arq">
        </label>
        <div class="ev-form" id="ev-form" hidden>
          <div class="ev-previa">
            <video id="ev-video" playsinline muted controls preload="auto"></video>
            <button type="button" class="btn pequeno" id="ev-trocar">Trocar vídeo</button>
          </div>
          <div class="ev-campos">
            <div class="grupo"><label>Capa</label>
              <div class="ev-capa"><img id="ev-capa" alt=""><div>
                <p class="pequeno">Pause o vídeo no momento que quiser e toque no botão. Sem escolher, usa o 1º segundo.</p>
                <button type="button" class="btn pequeno" id="ev-usar-capa">Usar este momento como capa</button>
              </div></div>
            </div>
            <div class="grupo"><label for="ev-nicho">Nicho (categoria)</label>
              <select class="campo" id="ev-nicho">
                <option value="">Escolha...</option>
                ${nichosDisponiveis().map((n) => `<option>${esc(n)}</option>`).join("")}
                <option value="__outro">Outro...</option>
              </select>
              <input class="campo" id="ev-nicho-outro" placeholder="Nome da categoria" hidden style="margin-top:6px">
            </div>
            <div class="grupo"><label for="ev-marca">Marca</label><input class="campo" id="ev-marca" placeholder="Ex: Seda" autocomplete="off"></div>
            <div class="grupo"><label for="ev-titulo">Título <span class="pequeno">(opcional)</span></label><input class="campo" id="ev-titulo" placeholder="Ex: Review · Shampoo antifrizz" autocomplete="off"></div>
            <button type="button" class="btn primario ev-enviar" id="ev-enviar">Enviar pro portfólio</button>
            <div class="ev-progresso" id="ev-progresso" hidden><div class="ev-barra"><i></i></div><p></p></div>
          </div>
        </div>
        <div class="ev-pronto" id="ev-pronto" hidden></div>
      </div>`;

    const $ = (s) => pag.querySelector(s);
    const arq = $("#ev-arq"), video = $("#ev-video");
    arq.addEventListener("change", () => {
      const f = arq.files[0];
      if (!f) return;
      if (envio && envio.urlLocal) URL.revokeObjectURL(envio.urlLocal);
      envio = { arquivo: f, urlLocal: URL.createObjectURL(f), capaBlob: null };
      video.src = envio.urlLocal;
      $("#ev-capa").removeAttribute("src");
      $("#ev-escolher").hidden = true;
      $("#ev-form").hidden = false;
      $("#ev-pronto").hidden = true;
      video.addEventListener("loadeddata", async () => {
        if (envio.capaBlob) return;
        try { await irPara(video, Math.min(1, (video.duration || 3) / 3)); await pegarCapa(video, $("#ev-capa")); } catch { /* escolhe depois */ }
      }, { once: true });
    });
    $("#ev-trocar").addEventListener("click", () => arq.click());
    $("#ev-usar-capa").addEventListener("click", async () => {
      video.pause();
      try { await pegarCapa(video, $("#ev-capa")); A().toast("Capa escolhida ✓"); }
      catch { A().toast("Não deu pra pegar esse momento. Tente outro."); }
    });
    $("#ev-nicho").addEventListener("change", (e) => { $("#ev-nicho-outro").hidden = e.target.value !== "__outro"; });
    $("#ev-enviar").addEventListener("click", () => fazerEnvio(pag));
  }

  const irPara = (video, t) => new Promise((ok, falha) => {
    const fim = () => { video.removeEventListener("seeked", fim); ok(); };
    video.addEventListener("seeked", fim);
    setTimeout(() => falha(new Error("tempo")), 8000);
    video.currentTime = t;
  });

  /** Tira a foto do momento atual do vídeo (720 no lado menor). */
  async function pegarCapa(video, img) {
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) throw new Error("sem imagem");
    const k = Math.min(1, 720 / Math.min(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.86));
    if (!blob) throw new Error("sem imagem");
    envio.capaBlob = blob;
    img.src = URL.createObjectURL(blob);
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

  async function fazerEnvio(pag) {
    const $ = (s) => pag.querySelector(s);
    if (!envio) return;
    let nicho = $("#ev-nicho").value;
    if (nicho === "__outro") nicho = $("#ev-nicho-outro").value.trim();
    const marca = $("#ev-marca").value.trim(), titulo = $("#ev-titulo").value.trim();
    if (!nicho) { A().toast("Escolha o nicho do vídeo."); return $("#ev-nicho").focus(); }
    if (!marca) { A().toast("Coloque o nome da marca."); return $("#ev-marca").focus(); }

    const bt = $("#ev-enviar"), prog = $("#ev-progresso");
    const passo = (txt, p) => { prog.hidden = false; prog.querySelector("p").textContent = txt; prog.querySelector("i").style.width = Math.round((p || 0) * 100) + "%"; };
    bt.disabled = true;
    pag.querySelectorAll(".ev-campos input, .ev-campos select, #ev-trocar, #ev-usar-capa").forEach((x) => (x.disabled = true));
    const destravar = () => { bt.disabled = false; pag.querySelectorAll(".ev-campos input, .ev-campos select, #ev-trocar, #ev-usar-capa").forEach((x) => (x.disabled = false)); };

    try {
      // 1. capa (pela tela; se o aparelho não deixar, tira direto do arquivo)
      if (!envio.capaBlob) {
        try { const v = $("#ev-video"); await irPara(v, Math.min(1, (v.duration || 3) / 3)); await pegarCapa(v, $("#ev-capa")); }
        catch { envio.capaBlob = await capaDoArquivo(envio.arquivo, 1); }
      }
      // 2. cópia leve
      passo("Deixando o vídeo leve... mantenha esta tela aberta", 0);
      let leve;
      try {
        leve = await deixarLeve(envio.arquivo, (p) => passo(`Deixando o vídeo leve... ${Math.round(p * 100)}% (mantenha esta tela aberta)`, p * 0.85));
      } catch (e) {
        console.warn(e);
        // sem compressão: só serve se já for mp4 pequeno (toca em qualquer navegador)
        if (envio.arquivo.type === "video/mp4" && envio.arquivo.size <= 49 * 1048576) leve = envio.arquivo;
        else throw new Error((e && e.message ? e.message + " " : "") + "Tente pelo computador ou envie um vídeo mais curto.");
      }
      // 3. envio
      passo(`Enviando (${mb(leve.size)} MB)...`, 0.88);
      const rv = await P().enviarArquivo(leve);
      if (!rv) throw new Error("O envio do vídeo falhou. Confira a internet e tente de novo.");
      passo("Enviando a capa...", 0.96);
      const rc = await P().enviarArquivo(new File([envio.capaBlob], "capa.jpg", { type: "image/jpeg" }), 1280);
      // 4. entra no portfólio
      const D = P().dados();
      D.trabalhos = D.trabalhos || [];
      const item = Object.assign(P().novoTrabalho(nicho, marca, titulo), { url: rv.url, tipo: "video", capa: rc ? rc.url : "" });
      // logo depois do último da mesma categoria (fica junto no editor)
      let pos = -1;
      D.trabalhos.forEach((x, i) => { if ((x.categoria || "").trim() === nicho) pos = i; });
      if (pos < 0) D.trabalhos.push(item); else D.trabalhos.splice(pos + 1, 0, item);
      P().mudou();
      passo("Pronto!", 1);
      mostrarPronto(pag, nicho, leve.size);
    } catch (e) {
      prog.hidden = true;
      destravar();
      A().alerta("Não deu pra enviar", esc(e.message || String(e)));
    }
  }

  function mostrarPronto(pag, nicho, tamanho) {
    const D = P().dados();
    const qtd = (D.trabalhos || []).filter((x) => (x.categoria || "").trim() === nicho).length;
    const lim = Number(D.limitePorCategoria) || 0;
    const el = pag.querySelector("#ev-pronto");
    pag.querySelector("#ev-form").hidden = true;
    el.hidden = false;
    el.innerHTML = `
      <div class="ev-ok">✓</div>
      <h2>Vídeo no portfólio!</h2>
      <p class="sub">Entrou em <b>${esc(nicho)}</b> (${qtd} ${qtd === 1 ? "vídeo" : "vídeos"}), ocupando ${mb(tamanho)} MB. Pra aparecer no site, toque em <b>Salvar e atualizar o site</b>.</p>
      ${lim && qtd > lim ? `<div class="aviso amarelo" style="margin:12px 0"><span class="ico">!</span><div><b>${esc(nicho)}</b> passou do seu limite de ${lim}. <a href="#/portfolio/videos/${encodeURIComponent(nicho)}">Escolher qual sai</a></div></div>` : ""}
      <div class="ev-acoes">
        <button type="button" class="btn primario" id="ev-salvar">Salvar e atualizar o site</button>
        <button type="button" class="btn" id="ev-outro">Enviar outro</button>
        <a class="btn fantasma" href="#/portfolio/videos/${encodeURIComponent(nicho)}">Ver em Meus vídeos</a>
      </div>`;
    el.querySelector("#ev-salvar").addEventListener("click", async (e) => {
      e.target.disabled = true;
      if (await P().salvar({ forcar: true })) {
        e.target.textContent = P().publicado() ? "Salvo ✓ o site já está atualizado" : "Salvo ✓ (o portfólio ainda não está publicado)";
      } else e.target.disabled = false;
    });
    el.querySelector("#ev-outro").addEventListener("click", () => enviar(pag));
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
      <div class="cabecalho"><div><h1>Meus vídeos</h1><p class="sub">Tudo que está no portfólio. Toque em “Selecionar” pra excluir, esconder ou mudar vários de categoria.</p></div></div>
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
