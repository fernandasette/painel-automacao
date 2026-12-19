// =====================================================================
// vitrine-admin.js: Portfólio > Vitrine de vídeos (sub-item do menu).
//
// Mostra os vídeos da pasta "Portfólio" do Google Drive em grade, pra
// escolher rápido sem abrir um por um. Os vídeos passam direto do Drive.
//
// Duas linhas na tabela portfolio (nenhuma é publicada):
//   "curadoria"       -> escrita AQUI: { votos: { [id]: { voto, marca, nicho } } }
//   "curadoria_drive" -> escrita pelo robô (scripts/vitrine-sync.mjs, GitHub Actions):
//        { videos: [{ id, nome, mb, pasta, criado }], processados: { [id]: { url, capa } },
//          erros: { [id]: "..." }, sincronizadoEm }
//
// O robô, a cada ~15 min: lê a pasta do Drive (vídeos novos aparecem aqui),
// faz a cópia leve (720p) + capa dos vídeos com 👍 e coloca no portfólio;
// tira do portfólio o que perdeu o 👍. Se o vídeo some do Drive mas já está
// no portfólio, ele continua no portfólio.
// =====================================================================
(function () {
  "use strict";
  const A = () => window.App;
  const esc = (s) => A().esc(s);
  const CHAVE_LOCAL = "vitrine_votos";
  const NICHO_DA_PASTA = { "Cabelo": "Cabelo", "Maquiagem": "Maquiagem", "Skincare & Bodycare": "Skincare", "Saúde": "Saúde", "Serviço/Local físico)": "Serviços e Experiências", "TikTok Shop": "TikTok Shop" };
  const NICHOS = ["Cabelo", "Maquiagem", "Skincare", "Bodycare", "Moda", "Acessórios", "Casa", "Gastronomia", "Saúde", "Fitness", "Tech e Apps", "Serviços e Experiências", "E-commerce e Marketplace", "TikTok Shop"];

  let videos = [], votos = {}, drive = {}, filtro = "todos", timer = null, erro = "";
  let conta = localStorage.getItem("vitrine_conta") || "1";
  let raiz = null;

  const voto = (id) => (votos[id] = votos[id] || { voto: "", marca: "", nicho: "" });

  async function carregar() {
    erro = "";
    const sb = A().sb;
    if (!sb) { erro = "A vitrine precisa do Supabase ligado."; return false; }
    const [d, c] = await Promise.all([
      sb.from("portfolio").select("dados").eq("id", "curadoria_drive").maybeSingle(),
      sb.from("portfolio").select("dados").eq("id", "curadoria").maybeSingle(),
    ]);
    if (d.error || c.error) { erro = "Não deu pra carregar a vitrine: " + (d.error || c.error).message; return false; }
    drive = (d.data && d.data.dados) || {};
    votos = (c.data && c.data.dados && c.data.dados.votos) || {};
    // algo que ficou só no navegador (internet caiu na hora de salvar)
    try {
      const local = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || "null");
      if (local && local.em > ((c.data && c.data.dados && c.data.dados._salvoEm) || 0)) { votos = local.votos; salvarNuvem(); }
    } catch { /* ignora */ }
    const doDrive = drive.videos || [];
    const ids = new Set(doDrive.map((v) => v.id));
    // vídeos que saíram do Drive mas estão no portfólio continuam aparecendo (marcados)
    const fora = Object.entries(drive.processados || {})
      .filter(([id]) => !ids.has(id) && votos[id] && votos[id].voto === "sim")
      .map(([id, p]) => ({ id, nome: p.nome || "", mb: "", pasta: p.pasta || "", foraDoDrive: true }));
    videos = [...doDrive, ...fora];
    for (const v of videos) { const x = voto(v.id); if (!x.nicho && !x.voto) x.nicho = NICHO_DA_PASTA[v.pasta] || ""; }
    return true;
  }

  async function abrir(el) {
    raiz = el;
    el.innerHTML = `<p class="muted">Carregando vitrine...</p>`;
    await carregar();
    if (!document.body.contains(el)) return;
    if (erro) { el.innerHTML = `<div class="aviso amarelo"><span class="ico">!</span><div>${esc(erro)}</div></div>`; return; }
    if (!videos.length) {
      el.innerHTML = `<div class="aviso amarelo"><span class="ico">!</span><div>Ainda não tem vídeos aqui. ${drive.sincronizadoEm
        ? "A pasta do Drive está vazia (ou só tem brutos e versões 16x9/1x1)."
        : "A lista dos vídeos do Drive ainda não foi carregada. Peça pro Claude carregar."}</div></div>`;
      return;
    }
    desenhar();
  }

  const quando = (t) => {
    if (!t) return "ainda não";
    const min = Math.round((Date.now() - t) / 60000);
    return min < 1 ? "agora há pouco" : min < 60 ? `há ${min} min` : min < 1440 ? `há ${Math.round(min / 60)} h` : new Date(t).toLocaleDateString("pt-BR");
  };

  function situacao(v) {
    const x = votos[v.id] || {};
    if (x.voto !== "sim") return "";
    const p = (drive.processados || {})[v.id];
    if (p) return v.foraDoDrive ? `<span class="vt-st ok">✓ no portfólio · não está mais no Drive</span>` : `<span class="vt-st ok">✓ no portfólio</span>`;
    if ((drive.erros || {})[v.id]) return `<span class="vt-st erro" title="${esc(drive.erros[v.id])}">⚠ não consegui preparar este vídeo</span>`;
    return `<span class="vt-st fila">👍 escolhido · sobe quando você disser “terminei” pro Claude</span>`;
  }

  function desenhar() {
    raiz.innerHTML = `
      <div class="vt-topo">
        <div class="vt-placar">
          <span id="vt-marcados"></span><span class="sim" id="vt-sim"></span><span class="nao" id="vt-nao"></span>
        </div>
        <div class="segmentos" id="vt-filtros">
          ${[["todos", "Todos"], ["pendentes", "Sem voto"], ["sim", "👍"], ["nao", "👎"]].map(([f, n]) => `<button type="button" data-f="${f}" class="${filtro === f ? "ativo" : ""}">${n}</button>`).join("")}
        </div>
        <label class="vt-conta">Conta do Google
          <select id="vt-conta" title="Se os vídeos não abrirem, troque a conta (a mesma do número /u/ no link do Drive)">
            ${["1ª conta", "2ª conta", "3ª conta"].map((n, i) => `<option value="${i}" ${String(i) === conta ? "selected" : ""}>${n}</option>`).join("")}
          </select></label>
        <span class="vt-salvo" id="vt-salvo">tudo salvo</span>
        <div class="vt-barra"><i id="vt-barra"></i></div>
      </div>
      <p class="vt-dica">Clique no vídeo pra assistir aqui mesmo. <b>👍</b> entra no portfólio, <b>👎</b> não entra. Clicar de novo desmarca. Salva sozinho. Quando terminar, diga <b>“terminei”</b> pro Claude: ele faz as cópias leves (720p) e as capas, te mostra o que vai entrar e só sobe com o seu ok. Os originais do Drive nunca são alterados. Pra vídeos novos, use <a href="#/portfolio/enviar">Enviar vídeo</a>.</p>
      <datalist id="vt-nichos">${NICHOS.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
      <div class="vt-grade" id="vt-grade">${videos.map(cartao).join("")}</div>`;
    aplicarFiltro();
    placar();
    ligar();
  }

  function cartao(v, i) {
    const d = voto(v.id);
    const p = (drive.processados || {})[v.id];
    const capa = v.foraDoDrive && p ? p.capa : `https://drive.google.com/thumbnail?id=${encodeURIComponent(v.id)}&sz=w480&authuser=${conta}`;
    return `<article class="vt-card ${d.voto}" data-id="${esc(v.id)}">
      <div class="vt-video">
        <span class="vt-num">#${i + 1}</span>
        <span class="vt-sem-capa">carregando capa…</span>
        <img src="${esc(capa)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">
        <button class="vt-tocar" type="button" title="Assistir"><span>▶</span></button>
      </div>
      <div class="vt-info">
        <div class="vt-pasta"><span>📁 ${esc(v.pasta || "—")}${v.mb ? ` · ${esc(v.mb)} MB` : ""}</span>${v.foraDoDrive ? "" : `<a href="https://drive.google.com/file/d/${encodeURIComponent(v.id)}/view?authuser=${conta}" target="_blank" rel="noopener">abrir ↗</a>`}</div>
        <label>Marca<input class="campo" data-campo="marca" value="${esc(d.marca)}" placeholder="Nome da marca"></label>
        <label>Nicho<input class="campo" data-campo="nicho" value="${esc(d.nicho)}" list="vt-nichos" placeholder="Cabelo, Casa, Moda..."></label>
        <div class="vt-votos">
          <button type="button" class="sim ${d.voto === "sim" ? "ativo" : ""}" data-voto="sim" title="Entra no portfólio">👍</button>
          <button type="button" class="nao ${d.voto === "nao" ? "ativo" : ""}" data-voto="nao" title="Não entra">👎</button>
        </div>
        <div class="vt-situacao">${situacao(v)}</div>
      </div>
    </article>`;
  }

  function aplicarFiltro() {
    raiz.querySelectorAll(".vt-card").forEach((c) => {
      const v = voto(c.dataset.id).voto;
      c.hidden = !(filtro === "todos" || (filtro === "pendentes" && !v) || filtro === v);
    });
  }

  function placar() {
    const l = videos.map((v) => voto(v.id));
    const sim = l.filter((x) => x.voto === "sim").length, nao = l.filter((x) => x.voto === "nao").length;
    raiz.querySelector("#vt-marcados").textContent = `${sim + nao} de ${videos.length} marcados`;
    raiz.querySelector("#vt-sim").textContent = `👍 ${sim}`;
    raiz.querySelector("#vt-nao").textContent = `👎 ${nao}`;
    raiz.querySelector("#vt-barra").style.width = ((sim + nao) / (videos.length || 1)) * 100 + "%";
  }

  async function salvarNuvem() {
    const em = Date.now();
    try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ em, votos })); } catch { /* ok */ }
    const { error } = await A().sb.from("portfolio")
      .upsert({ id: "curadoria", dados: { votos, _salvoEm: em }, publicado: false, updated_at: new Date().toISOString() });
    return !error;
  }

  function salvar() {
    try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ em: Date.now(), votos })); } catch { /* ok */ }
    const st = raiz && raiz.querySelector("#vt-salvo");
    if (st) st.textContent = "salvando…";
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const ok = await salvarNuvem();
      if (st && document.body.contains(st)) st.textContent = ok ? "✓ salvo " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "⚠ não salvou na nuvem (ficou neste navegador)";
    }, 600);
  }

  /** Usado pelo editor: apagar lá um vídeo que veio da vitrine = 👎 aqui. */
  async function definirVoto(id, v) {
    if (!videos.length && !Object.keys(votos).length) await carregar();
    voto(id).voto = v;
    clearTimeout(timer);
    return salvarNuvem();
  }

  function ligar() {
    const grade = raiz.querySelector("#vt-grade");
    grade.addEventListener("click", (e) => {
      const card = e.target.closest(".vt-card");
      if (!card) return;
      const id = card.dataset.id;
      const tocar = e.target.closest(".vt-tocar");
      if (tocar) {
        grade.querySelectorAll(".vt-video iframe, .vt-video video").forEach((f) => f.remove());
        grade.querySelectorAll(".vt-tocar").forEach((b) => (b.hidden = false));
        tocar.hidden = true;
        const v = videos.find((x) => x.id === id);
        const p = (drive.processados || {})[id];
        tocar.insertAdjacentHTML("afterend", v && v.foraDoDrive && p
          ? `<video src="${esc(p.url)}" controls autoplay playsinline></video>`
          : `<iframe src="https://drive.google.com/file/d/${encodeURIComponent(id)}/preview?authuser=${conta}" allow="autoplay; fullscreen" allowfullscreen></iframe>`);
        return;
      }
      const b = e.target.closest("[data-voto]");
      if (!b) return;
      const d = voto(id);
      d.voto = d.voto === b.dataset.voto ? "" : b.dataset.voto;
      card.className = "vt-card " + d.voto;
      card.querySelectorAll("[data-voto]").forEach((x) => x.classList.toggle("ativo", x.dataset.voto === d.voto));
      card.querySelector(".vt-situacao").innerHTML = situacao(videos.find((x) => x.id === id) || { id });
      placar(); salvar();
    });
    grade.addEventListener("input", (e) => {
      const card = e.target.closest(".vt-card");
      if (!card || !e.target.dataset.campo) return;
      voto(card.dataset.id)[e.target.dataset.campo] = e.target.value;
      salvar();
    });
    raiz.querySelector("#vt-filtros").addEventListener("click", (e) => {
      const b = e.target.closest("[data-f]");
      if (!b) return;
      filtro = b.dataset.f;
      raiz.querySelectorAll("#vt-filtros button").forEach((x) => x.classList.toggle("ativo", x === b));
      aplicarFiltro();
    });
    raiz.querySelector("#vt-conta").addEventListener("change", (e) => {
      conta = e.target.value;
      localStorage.setItem("vitrine_conta", conta);
      desenhar();
    });
  }

  window.Vitrine = { abrir, definirVoto };
})();
