// =====================================================================
// vitrine-admin.js: sub-aba "Vitrine de vídeos" dentro da aba Portfólio.
//
// Mostra os vídeos da pasta "Portfólio" do Google Drive em grade, pra
// escolher rápido (👍 entra / 👎 não entra) sem abrir um por um.
// Os vídeos passam direto do Drive (nada é baixado).
//
// Tudo fica na linha "curadoria" da tabela portfolio (nunca é publicada):
//   dados = { videos: [{ id, nome, mb, pasta }], votos: { [id]: { voto, marca, nicho } } }
// =====================================================================
(function () {
  "use strict";
  const A = () => window.App;
  const esc = (s) => A().esc(s);
  const CHAVE_LOCAL = "vitrine_votos";
  const NICHO_DA_PASTA = { "Cabelo": "Cabelo", "Maquiagem": "Maquiagem", "Skincare & Bodycare": "Skincare", "Saúde": "Saúde", "Serviço/Local físico)": "Serviços e Experiências", "TikTok Shop": "TikTok Shop" };
  const NICHOS = ["Cabelo", "Maquiagem", "Skincare", "Bodycare", "Moda", "Acessórios", "Casa", "Gastronomia", "Saúde", "Fitness", "Tech e Apps", "Serviços e Experiências", "E-commerce e Marketplace", "TikTok Shop"];

  let videos = [], votos = {}, filtro = "todos", timer = null, carregado = false, erro = "";
  let conta = localStorage.getItem("vitrine_conta") || "1";
  let raiz = null;

  async function carregar() {
    erro = "";
    const sb = A().sb;
    if (!sb) { erro = "A vitrine precisa do Supabase ligado."; return; }
    const { data, error } = await sb.from("portfolio").select("dados").eq("id", "curadoria").maybeSingle();
    if (error) { erro = "Não deu pra carregar a vitrine: " + error.message; return; }
    if (!data) { erro = "A lista de vídeos ainda não foi carregada. Peça pro Claude carregar a pasta do Drive."; return; }
    videos = data.dados.videos || [];
    votos = data.dados.votos || {};
    // se ficou algo só no navegador (ex: internet caiu), recupera
    try {
      const local = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || "null");
      if (local && local.em > (data.dados._salvoEm || 0)) votos = local.votos;
    } catch { /* ignora */ }
    for (const v of videos) votos[v.id] = Object.assign({ voto: "", marca: "", nicho: NICHO_DA_PASTA[v.pasta] || "" }, votos[v.id] || {});
    carregado = true;
  }

  async function abrir(el) {
    raiz = el;
    if (!carregado) {
      el.innerHTML = `<p class="muted">Carregando vitrine...</p>`;
      await carregar();
    }
    if (!document.body.contains(el)) return;
    if (erro) { el.innerHTML = `<div class="aviso amarelo"><span class="ico">!</span><div>${esc(erro)}</div></div>`; return; }
    desenhar();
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
        <button class="btn pequeno" type="button" id="vt-baixar">Baixar os 👍</button>
        <span class="vt-salvo" id="vt-salvo">tudo salvo</span>
        <div class="vt-barra"><i id="vt-barra"></i></div>
      </div>
      <p class="vt-dica">Clique no vídeo pra assistir aqui mesmo. <b>👍</b> entra no portfólio, <b>👎</b> não entra (brutos, sem legenda, 16x9...). Clicar de novo desmarca. Salva sozinho. Quando terminar, diga <b>“terminei”</b> pro Claude: ele faz as cópias leves e as capas e te mostra o que vai entrar antes de subir.</p>
      <datalist id="vt-nichos">${NICHOS.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
      <div class="vt-grade" id="vt-grade">${videos.map(cartao).join("")}</div>`;
    aplicarFiltro();
    placar();
    ligar();
  }

  function cartao(v, i) {
    const d = votos[v.id];
    return `<article class="vt-card ${d.voto}" data-id="${esc(v.id)}">
      <div class="vt-video">
        <span class="vt-num">#${i + 1}</span>
        <span class="vt-sem-capa">carregando capa…</span>
        <img src="https://drive.google.com/thumbnail?id=${encodeURIComponent(v.id)}&sz=w480&authuser=${conta}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">
        <button class="vt-tocar" type="button" title="Assistir"><span>▶</span></button>
      </div>
      <div class="vt-info">
        <div class="vt-pasta"><span>📁 ${esc(v.pasta)} · ${esc(v.mb)} MB</span><a href="https://drive.google.com/file/d/${encodeURIComponent(v.id)}/view?authuser=${conta}" target="_blank" rel="noopener">abrir ↗</a></div>
        <label>Marca<input class="campo" data-campo="marca" value="${esc(d.marca)}" placeholder="Nome da marca"></label>
        <label>Nicho<input class="campo" data-campo="nicho" value="${esc(d.nicho)}" list="vt-nichos" placeholder="Cabelo, Casa, Moda..."></label>
        <div class="vt-votos">
          <button type="button" class="sim ${d.voto === "sim" ? "ativo" : ""}" data-voto="sim" title="Entra no portfólio">👍</button>
          <button type="button" class="nao ${d.voto === "nao" ? "ativo" : ""}" data-voto="nao" title="Não entra">👎</button>
        </div>
      </div>
    </article>`;
  }

  function aplicarFiltro() {
    raiz.querySelectorAll(".vt-card").forEach((c) => {
      const v = votos[c.dataset.id].voto;
      c.hidden = !(filtro === "todos" || (filtro === "pendentes" && !v) || filtro === v);
    });
  }

  function placar() {
    const l = videos.map((v) => votos[v.id]);
    const sim = l.filter((x) => x.voto === "sim").length, nao = l.filter((x) => x.voto === "nao").length;
    raiz.querySelector("#vt-marcados").textContent = `${sim + nao} de ${videos.length} marcados`;
    raiz.querySelector("#vt-sim").textContent = `👍 ${sim}`;
    raiz.querySelector("#vt-nao").textContent = `👎 ${nao}`;
    raiz.querySelector("#vt-barra").style.width = ((sim + nao) / (videos.length || 1)) * 100 + "%";
  }

  function salvar() {
    const em = Date.now();
    try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ em, votos })); } catch { /* ok */ }
    const st = raiz.querySelector("#vt-salvo");
    st.textContent = "salvando…";
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const { error } = await A().sb.from("portfolio")
        .update({ dados: { videos, votos, _salvoEm: em }, updated_at: new Date().toISOString() })
        .eq("id", "curadoria");
      if (!document.body.contains(st)) return;
      st.textContent = error ? "⚠ não salvou na nuvem (ficou neste navegador)" : "✓ salvo " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    }, 600);
  }

  function ligar() {
    const grade = raiz.querySelector("#vt-grade");
    grade.addEventListener("click", (e) => {
      const card = e.target.closest(".vt-card");
      if (!card) return;
      const id = card.dataset.id;
      const tocar = e.target.closest(".vt-tocar");
      if (tocar) {
        // só um vídeo tocando por vez
        grade.querySelectorAll(".vt-video iframe").forEach((f) => f.remove());
        grade.querySelectorAll(".vt-tocar").forEach((b) => (b.hidden = false));
        tocar.hidden = true;
        tocar.insertAdjacentHTML("afterend", `<iframe src="https://drive.google.com/file/d/${encodeURIComponent(id)}/preview?authuser=${conta}" allow="autoplay; fullscreen" allowfullscreen></iframe>`);
        return;
      }
      const b = e.target.closest("[data-voto]");
      if (!b) return;
      const d = votos[id];
      d.voto = d.voto === b.dataset.voto ? "" : b.dataset.voto;
      card.className = "vt-card " + d.voto;
      card.querySelectorAll("[data-voto]").forEach((x) => x.classList.toggle("ativo", x.dataset.voto === d.voto));
      placar(); salvar();
    });
    grade.addEventListener("input", (e) => {
      const card = e.target.closest(".vt-card");
      if (!card || !e.target.dataset.campo) return;
      votos[card.dataset.id][e.target.dataset.campo] = e.target.value;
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
    raiz.querySelector("#vt-baixar").addEventListener("click", () => {
      const sim = videos.filter((v) => votos[v.id].voto === "sim");
      if (!sim.length) return A().toast("Nenhum vídeo com 👍 ainda.");
      A().modal(`<h2>Baixar os ${sim.length} vídeos com 👍</h2>
        <p class="sub" style="margin-top:8px">Clique em cada um: o Drive baixa pra sua pasta Downloads. Os originais no Drive continuam intactos.</p>
        <ol class="vt-links">${sim.map((v) => `<li><a href="https://drive.google.com/uc?export=download&id=${encodeURIComponent(v.id)}&authuser=${conta}" target="_blank" rel="noopener">${esc(votos[v.id].marca || v.nome)}</a> <span class="pequeno">${esc(votos[v.id].nicho || "sem nicho")} · ${esc(v.mb)} MB</span></li>`).join("")}</ol>
        <div class="acoes"><button class="btn primario" data-acao="fim:ok">Fechar</button></div>`, { largo: true });
    });
  }

  window.Vitrine = { abrir };
})();
