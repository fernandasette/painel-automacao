// =====================================================================
// Página Medir > TikTok: seguidores, curtidas, views de cada vídeo e os
// vídeos que mais performaram. Os números vêm da função "tiktok" (só
// leitura). O TikTok só informa os seguidores de hoje, então a evolução
// é montada a partir de um número guardado por dia.
//
// window.TikTok = { abrir, dados(forcar) }
// =====================================================================
(function () {
  "use strict";

  let A, esc, $;
  const CHAVE = "tiktok_cache_v1";
  const VALIDADE = 30 * 60e3;
  const SETA = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
  const num = (n) => (typeof n === "number" ? n.toLocaleString("pt-BR", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }) : "—");
  const pad = (n) => String(n).padStart(2, "0");
  const dataBR = (iso) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
  const ymd = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const mediana = (l) => { if (!l.length) return 0; const s = l.slice().sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const demo = () => A.MODO_LOCAL || !A.sb;
  const PERIODOS = [7, 15, 30];
  let periodo = Number(localStorage.getItem("tiktok_periodo")) || 15;
  if (!PERIODOS.includes(periodo)) periodo = 15;
  let ultimo = null; // últimos números lidos, pra trocar o período sem buscar de novo

  function dadosDemo() {
    const temas = ["5 cafés em BH que valem a visita", "Rotina da manhã real", "Diário de obra: o piso chegou", "Testei o hambúrguer mais famoso", "Compras do mês do casal",
      "Organizando a despensa", "Look da semana", "Meu skincare da noite", "Tour pela cozinha nova", "Lugares escondidos em BH", "Receita rápida de domingo", "Unboxing de recebidos"];
    const videos = temas.map((t, i) => {
      const views = Math.round([18000, 6200, 41000, 9800, 12500, 5400, 3900, 15200, 22800, 64000, 7100, 8800][i]);
      return { id: "v" + i, titulo: t, data: new Date(Date.now() - (i * 3 + 1) * 864e5).toISOString(), capa: "", link: "#", duracao: [42, 95, 28, 61, 74, 33, 120, 25, 58, 31, 88, 47][i], views, curtidas: Math.round(views * 0.08), comentarios: Math.round(views * 0.004), compart: Math.round(views * 0.01) };
    });
    const historico = Array.from({ length: 21 }, (_, i) => ({ dia: ymd(new Date(Date.now() - (20 - i) * 864e5)), seguidores: 12400 + i * 37 + (i > 14 ? 180 : 0), curtidas: 0, videos: 0 }));
    return { perfil: { nome: "fehsette", seguidores: historico[20].seguidores, seguindo: 310, curtidas: 482000, videos: 214 }, videos, historico, demo: true };
  }

  async function chamar(acao, extra = {}) {
    return A.chamarFuncao("tiktok", { acao, ...extra });
  }

  async function metricas(forcar) {
    if (demo()) return dadosDemo();
    if (!forcar) {
      try { const c = JSON.parse(localStorage.getItem(CHAVE)); if (c && Date.now() - c.em < VALIDADE) return { ...c.d, em: c.em }; } catch { /* busca */ }
    }
    const r = await chamar("metricas");
    if (!r || r.erro) return r || { erro: "falhou" };
    localStorage.setItem(CHAVE, JSON.stringify({ em: Date.now(), d: r }));
    return { ...r, em: Date.now() };
  }

  // ------------------------------------------------------------------
  async function abrir(pag) {
    A = window.App; esc = A.esc; $ = A.$;
    // volta do TikTok (?tiktok=ok|erro|cancelado)
    const params = new URLSearchParams(location.search);
    if (params.has("tiktok")) {
      const t = params.get("tiktok");
      A.toast(t === "ok" ? "TikTok conectado ✓" : t === "cancelado" ? "Conexão cancelada" : "Não deu pra conectar o TikTok. Tente de novo.");
      params.delete("tiktok");
      const q = params.toString();
      history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
      localStorage.removeItem(CHAVE);
    }
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Medir", titulo: "Seu <em>TikTok</em>", sub: "Seguidores, curtidas e o desempenho de cada vídeo.", acoes: `<span id="tt-acoes"></span>` })}
      <div id="tt-corpo"><p class="muted">Carregando...</p></div>`;

    pag.onclick = async (e) => {
      if (e.target.closest("[data-tt-conectar]")) {
        const b = e.target.closest("[data-tt-conectar]");
        b.disabled = true; b.textContent = "Abrindo o TikTok...";
        const u = new URL(location.href); u.search = "";
        const r = await chamar("conectar", { voltar: u.toString() });
        if (r && r.url) { location.href = r.url; return; }
        b.disabled = false; b.textContent = "Conectar TikTok";
        A.alerta("Não deu pra conectar", esc((r && r.erro) || "erro"));
        return;
      }
      const per = e.target.closest("[data-tt-periodo]");
      if (per && ultimo) {
        periodo = Number(per.dataset.ttPeriodo);
        localStorage.setItem("tiktok_periodo", String(periodo));
        $("#tt-corpo").innerHTML = htmlMetricas(ultimo);
        A.ativarGraficos($("#tt-corpo"));
        return;
      }
      if (e.target.closest("[data-tt-atualizar]")) return carregar(pag, true);
      if (e.target.closest("[data-tt-desconectar]")) {
        if (!(await A.confirmar("Desconectar o TikTok?", "O painel para de ler seus números. Dá pra conectar de novo quando quiser.", { sim: "Desconectar", perigo: true }))) return;
        await chamar("desconectar");
        localStorage.removeItem(CHAVE);
        return carregar(pag);
      }
      const q = e.target.closest("[data-tt-quadro]");
      if (q && window.Producao) {
        const ok = await Producao.criarDeIdeia(`Parte 2: ${q.dataset.ttQuadro}`, { formato: "TikTok", notas: `Sugestão do painel: um dos seus TikToks que mais teve views.${q.dataset.link && q.dataset.link !== "#" ? `\nVídeo: ${q.dataset.link}` : ""}` });
        if (ok) { A.toast("Foi pro quadro, na coluna Ideia ✓"); q.disabled = true; q.textContent = "No quadro ✓"; }
      }
    };
    carregar(pag);
  }

  async function carregar(pag, forcar = false) {
    const corpo = $("#tt-corpo"), acoes = $("#tt-acoes");
    if (!corpo) return;
    corpo.innerHTML = `<p class="muted">Lendo seus números do TikTok...</p>`;
    if (!demo()) {
      const st = await chamar("status");
      if (!st || st.erro || !st.configurado) { acoes.innerHTML = ""; corpo.innerHTML = htmlConfigurar(st); return; }
      if (!st.conectado) { acoes.innerHTML = ""; corpo.innerHTML = htmlConectar(); return; }
    }
    const d = await metricas(forcar);
    if (!$("#tt-corpo")) return;
    if (d.erro) {
      acoes.innerHTML = "";
      corpo.innerHTML = d.desconectado ? htmlConectar(d.erro) : `<div class="aviso amarelo"><span class="ico">!</span><div>Não deu pra ler o TikTok: ${esc(d.erro)}</div></div>`;
      return;
    }
    acoes.innerHTML = d.demo ? "" : `<button class="btn contorno" data-tt-atualizar>Atualizar</button><button class="btn fantasma pequeno" data-tt-desconectar>Desconectar</button>`;
    ultimo = d;
    corpo.innerHTML = htmlMetricas(d);
    A.ativarGraficos(corpo);
  }

  function htmlConfigurar(st) {
    return `<section class="pl-card tt-config">
      <div class="sec-tit"><span class="sobre">Falta configurar</span><h2 class="tit-serif">Ligar o <em>TikTok</em></h2></div>
      <p class="pl-txt">${st && st.erro ? `Não consegui falar com a função do TikTok (${esc(st.erro)}). ` : ""}Pra conectar, o painel precisa das chaves do seu app no TikTok for Developers (TIKTOK_CLIENT_KEY e TIKTOK_CLIENT_SECRET nos segredos do Supabase). Siga o passo a passo que o Claude te mandou.</p>
    </section>`;
  }
  function htmlConectar(msg) {
    return `<section class="pl-card tt-config">
      <div class="sec-tit"><span class="sobre">TikTok</span><h2 class="tit-serif">Conectar sua <em>conta</em></h2></div>
      <p class="pl-txt">${msg ? esc(msg) + " " : ""}O painel só LÊ: seguidores, curtidas e os números dos seus vídeos públicos. Ele não posta nem mexe em nada.</p>
      <button class="btn primario" data-tt-conectar>Conectar TikTok</button>
    </section>`;
  }

  function htmlMetricas(d) {
    const p = d.perfil || {};
    const N = periodo;
    const todos = (d.videos || []).filter((v) => typeof v.views === "number");
    const corte = Date.now() - N * 864e5;
    const vids = todos.filter((v) => new Date(v.data).getTime() >= corte); // postados no período
    const hist = d.historico || [];

    // seguidores ganhos no período: hoje menos o registro mais antigo dentro dos N dias
    let ganho = null, diasCobertos = 0, comecou = "";
    if (hist.length >= 2) {
      const ult = hist[hist.length - 1];
      const ref = hist.find((h) => (new Date(ult.dia) - new Date(h.dia)) / 864e5 <= N) || hist[0];
      diasCobertos = Math.round((new Date(ult.dia) - new Date(ref.dia)) / 864e5);
      if (diasCobertos > 0) ganho = ult.seguidores - ref.seguidores;
      if (diasCobertos < N) comecou = hist[0].dia;
    }
    const diaBR = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
    const notaHist = comecou ? `o painel guarda os números desde ${diaBR(comecou)}` : "";

    // views dos vídeos postados no período
    const somaViews = vids.reduce((t, v) => t + v.views, 0);
    const medPer = mediana(vids.map((v) => v.views));
    const medGeral = mediana(todos.map((v) => v.views));
    const varViews = vids.length && medGeral ? Math.round(((medPer - medGeral) / medGeral) * 100) : null;
    const top = vids.slice().sort((a, b) => b.views - a.views).slice(0, 5);
    const engaj = (v) => (v.views ? ((v.curtidas + v.comentarios + v.compart) / v.views) * 100 : 0);
    const serieViews = vids.slice().reverse().map((v) => ({ dia: ymd(v.data), valor: v.views }));
    // ganhos por dia (diferença de um dia pro outro; dia sem registro não entra)
    const serieSeg = hist.slice(1).map((h, i) => ({ dia: h.dia, valor: Math.max(0, h.seguidores - hist[i].seguidores) }))
      .filter((x) => (new Date(hist[hist.length - 1].dia) - new Date(x.dia)) / 864e5 < N);
    const quando = d.demo ? "Exemplo (modo de teste)" : d.em ? `Atualizado ${Date.now() - d.em < 120000 ? "agora" : `há ${Math.round((Date.now() - d.em) / 60000)} min`}` : "";
    const nVideos = (n) => `${n} vídeo${n === 1 ? "" : "s"}`;

    return `
      <div class="mt-topo tt-topo">
        <p class="pequeno tt-quando">${esc(quando)}${p.nome ? ` · @${esc(p.nome)}` : ""}</p>
        <div class="segmentos" role="group" aria-label="Período">
          ${PERIODOS.map((n) => `<button type="button" data-tt-periodo="${n}" class="${n === N ? "ativo" : ""}" aria-pressed="${n === N}">${n} dias</button>`).join("")}
        </div>
      </div>
      <div class="pl-kpis tt-kpis">
        <section class="pl-card pl-kpi"><span class="sobre">Seguidores</span><span class="pl-kpi-num">${num(p.seguidores)}</span><span class="pequeno">${num(p.seguindo)} seguindo</span></section>
        <section class="pl-card pl-kpi"><span class="sobre">Ganhos · ${N} dias</span>${ganho !== null
          ? `<span class="pl-kpi-num">${ganho >= 0 ? "+" : ""}${num(ganho)}</span><span class="pequeno">${diasCobertos < N ? `em ${diasCobertos} dia${diasCobertos > 1 ? "s" : ""} (${notaHist})` : `seguidores nos últimos ${N} dias`}</span>`
          : `<span class="pl-kpi-num">—</span><span class="pequeno">Aparece a partir de amanhã: o painel guarda um número por dia.</span>`}</section>
        <section class="pl-card pl-kpi"><span class="sobre">Views · ${N} dias</span><span class="pl-kpi-num">${vids.length ? num(somaViews) : "—"}</span>${vids.length
          ? (varViews !== null && todos.length > vids.length ? `<span class="pl-pilula ${varViews < 0 ? "baixa" : ""}">${varViews >= 0 ? "+" : ""}${varViews}% por vídeo vs sua mediana</span>` : "") + `<span class="pequeno">somando ${nVideos(vids.length)} postado${vids.length === 1 ? "" : "s"} no período</span>`
          : `<span class="pequeno">Nenhum vídeo postado nos últimos ${N} dias.</span>`}</section>
        <section class="pl-card pl-kpi"><span class="sobre">Curtidas no perfil</span><span class="pl-kpi-num">${num(p.curtidas)}</span><span class="pequeno">${num(p.videos)} vídeos publicados</span></section>
      </div>
      <div class="tt-grade">
        <section class="pl-card">
          <div class="sec-tit"><span class="sobre">Vídeos</span><h2 class="tit-serif">Views por <em>vídeo</em></h2></div>
          ${serieViews.length ? `<p class="pequeno">Os ${nVideos(serieViews.length)} dos últimos ${N} dias, do mais antigo pro mais novo.</p>${A.graficoBarras(serieViews, "views")}` : `<p class="pl-txt">Nenhum vídeo postado nos últimos ${N} dias.</p>`}
        </section>
        <section class="pl-card">
          <div class="sec-tit"><span class="sobre">Crescimento</span><h2 class="tit-serif">Seguidores <em>ganhos</em></h2></div>
          ${serieSeg.length >= 1 ? `<p class="pequeno">Quantos seguidores entraram em cada dia nos últimos ${N} dias (conta só os dias em que o painel foi aberto${notaHist ? "; " + notaHist : ""}).</p>${A.graficoBarras(serieSeg, "novos seguidores")}` : `<p class="pl-txt">O TikTok só informa o número de hoje. O painel guarda um por dia, toda vez que você abre esta página, e o gráfico aparece a partir de amanhã.</p>`}
        </section>
      </div>
      <section class="pl-card tt-top">
        <div class="sec-tit"><span class="sobre">Deu certo · ${N} dias</span><h2 class="tit-serif">Vídeos que mais <em>performaram</em></h2></div>
        ${top.length ? `<div class="tt-lista">${top.map((v, i) => `
          <div class="tt-video">
            <span class="tt-pos">${i + 1}</span>
            ${v.capa ? `<img class="tt-capa" src="${esc(v.capa)}" alt="" loading="lazy">` : `<span class="tt-capa vazia"></span>`}
            <div class="tt-info">
              <b>${esc(v.titulo || "(sem legenda)")}</b>
              <span class="pequeno">${dataBR(v.data)} · <b>${num(v.views)}</b> views${medGeral ? ` (${(v.views / medGeral).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}× a sua mediana)` : ""} · ${num(v.curtidas)} curtidas · ${num(v.comentarios)} coment. · ${num(v.compart)} compart. · ${engaj(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% engaj.</span>
            </div>
            <div class="tt-acoes">
              <button type="button" class="btn contorno pequeno" data-tt-quadro="${esc(v.titulo || "vídeo")}" data-link="${esc(v.link)}">Pro quadro ${SETA}</button>
              ${v.link && v.link !== "#" ? `<a class="link-btn pequeno" href="${esc(v.link)}" target="_blank" rel="noopener">Ver</a>` : ""}
            </div>
          </div>`).join("")}</div>` : `<p class="pl-txt">${todos.length ? `Nenhum vídeo postado nos últimos ${N} dias. Troque pra um período maior pra ver os melhores.` : "Nenhum vídeo público encontrado."}</p>`}
      </section>`;
  }

  /** Os mesmos números da página, pra outras telas (Ideias). */
  function dados(forcar = false) { A = window.App; esc = A.esc; $ = A.$; return metricas(forcar); }

  window.TikTok = { abrir, dados };
})();
