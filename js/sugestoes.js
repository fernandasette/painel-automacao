// =====================================================================
// Sugestões "O que gravar" (página Ideias), a partir dos SEUS dados:
//  - posts dos últimos 90 dias que alcançaram bem acima da sua média
//  - os mais salvos e os mais compartilhados
//  - o formato e o dia da semana que mais alcançam
//  - as perguntas que se repetem nos comentários
// Os dados vêm da função ig-insights (modo "ideias") e ficam guardados
// por 6 horas neste navegador, pra não gastar o limite da API do Instagram.
//
// Com rede "tiktok", as sugestões saem dos seus vídeos do TikTok (views,
// comentários, compartilhamentos, duração e dia da semana).
//
// window.Sugestoes = { desenhar(el, forcar, rede) }
// =====================================================================
(function () {
  "use strict";

  let A, esc;
  const CHAVE = "sugestoes_v1";
  const VALIDADE = 6 * 3600e3;
  const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const PARADAS = new Set(("qual quais onde aonde como quanto quantos quantas quando voce voces vcs isso esse essa este esta aqui pra para porque porq "
    + "pode poderia queria quero saber tambem mais muito muita tudo nada voces sobre ainda entao assim tipo cade gente amiga amei lindo linda "
    + "esse essa desse dessa nesse nessa usou usa usando tem teria seria fica ficou fazer faz feito comprar compra comprou link manda passa "
    + "obrigada obrigado alguem algum alguma nome endereco fica ficam lugar coisa").split(" "));
  const SETA = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;

  const semAcento = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const primeiraLinha = (s) => {
    const l = String(s || "").split("\n").map((x) => x.trim()).find((x) => x.replace(/[^\p{L}\p{N}]/gu, "").length > 3) || "";
    const t = l.replace(/#\S+/g, "").replace(/\s+/g, " ").trim();
    return t.length > 70 ? t.slice(0, 67).trim() + "…" : t;
  };
  const mediana = (l) => { const s = l.slice().sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const vezes = (x) => x.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const num = (n) => Number(n || 0).toLocaleString("pt-BR", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 });
  const dataBR = (iso) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`; };

  // ------------------------------------------------------------------
  // Dados
  // ------------------------------------------------------------------
  function demo() {
    const d = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
    const posts = [
      ["Reels", "5 lugares pra conhecer em BH neste fim de semana", 38814, 820, 410, 2],
      ["Carrossel", "Organizando a cozinha: o antes e depois", 14400, 960, 120, 5],
      ["Reels", "Diário de obra: o piso chegou!", 42900, 300, 260, 1],
      ["Foto", "Look do dia", 6200, 40, 8, 9],
      ["Reels", "Compras do mês do casal", 17600, 210, 90, 12],
      ["Carrossel", "Meus 3 cremes preferidos pra pele oleosa", 12100, 1300, 230, 15],
      ["Foto", "Domingo em casa", 5400, 22, 3, 20],
      ["Reels", "Rotina da manhã real", 11800, 180, 60, 23],
      ["Reels", "Testei o café mais famoso de BH", 26400, 520, 300, 30],
      ["Foto", "Pôr do sol na Pampulha", 7100, 35, 12, 34],
      ["Carrossel", "Lista de enxoval: o que valeu a pena", 15800, 1500, 340, 41],
      ["Reels", "Diário de obra: escolhendo o porcelanato", 31200, 410, 200, 48],
    ].map(([tipo, legenda, alcance, salvos, compart, dias], i) => ({ id: "p" + i, tipo, legenda, alcance, salvos, compart, data: d(dias), link: "#" }));
    const perguntas = ["Qual a base que você usa?", "qual base é essa??", "Que base é essa amiga", "Qual o nome do porcelanato?", "Onde comprou o porcelanato?",
      "Qual o endereço desse café?", "Onde fica esse café?", "Qual creme você usa no cabelo?", "Qual o protetor solar?", "qual o protetor que vc usa?", "Qual o nome da loja do enxoval?"]
      .map((texto, i) => ({ texto, post: "p" + (i % 5), curtidas: i % 3 }));
    return { posts, perguntas, avisos: [], demo: true };
  }

  async function buscar(forcar) {
    if (A.MODO_LOCAL || !A.sb) return demo();
    if (!forcar) {
      try { const c = JSON.parse(localStorage.getItem(CHAVE)); if (c && Date.now() - c.em < VALIDADE) return { ...c.dados, em: c.em }; } catch { /* busca */ }
    }
    const r = await A.chamarFuncao("ig-insights", { modo: "ideias" });
    if (!r || r.erro || r.conectado === false) return { erro: (r && r.erro) || "Instagram não conectado" };
    const dados = { posts: r.posts || [], perguntas: r.perguntas || [], avisos: r.avisos || [] };
    localStorage.setItem(CHAVE, JSON.stringify({ em: Date.now(), dados }));
    return { ...dados, em: Date.now() };
  }

  async function buscarTikTok(forcar) {
    if (!window.TikTok || !TikTok.dados) return { erro: "página do TikTok não carregou" };
    const r = await TikTok.dados(forcar);
    if (!r || r.erro) return { erro: (r && r.erro) || "TikTok não conectado", desconectado: !!(r && r.desconectado) };
    return { videos: r.videos || [], demo: !!r.demo, em: r.em };
  }

  // ------------------------------------------------------------------
  // Análise
  // ------------------------------------------------------------------
  function analisarTikTok(d) {
    const sug = [];
    const vids = (d.videos || []).filter((v) => typeof v.views === "number" && v.views > 0);
    if (vids.length < 3) return sug;
    const med = mediana(vids.map((v) => v.views));
    const tema = (v) => primeiraLinha(v.titulo) || `vídeo de ${dataBR(v.data)}`;
    // 1) deu certo: bem acima da sua mediana de views
    vids.filter((v) => v.views >= med * 1.5).sort((a, b) => b.views - a.views).slice(0, 3).forEach((v) => {
      sug.push({ cor: "pessego", sobre: "Deu certo", titulo: `“${tema(v)}” teve ${vezes(v.views / med)}× as suas views normais`,
        texto: `${dataBR(v.data)} · ${num(v.views)} views. Que tal uma parte 2 ou outro do mesmo tema?`, ideia: `Parte 2: ${tema(v)}`, link: v.link });
    });
    // 2) mais compartilhado (proporcional às views)
    const comp = vids.filter((v) => (v.compart || 0) >= 5).sort((a, b) => b.compart / b.views - a.compart / a.views)[0];
    if (comp) sug.push({ cor: "rosinha", sobre: "Mandaram pros amigos", titulo: `“${tema(comp)}” foi o mais compartilhado`, texto: `${num(comp.compart)} compartilhamentos. Assunto que as pessoas mandam umas pras outras leva o vídeo pra gente nova.`, ideia: `Continuação de: ${tema(comp)}`, link: comp.link });
    // 3) mais comentado
    const coment = vids.filter((v) => (v.comentarios || 0) >= 5 && v !== comp).sort((a, b) => b.comentarios / b.views - a.comentarios / a.views)[0];
    if (coment) sug.push({ cor: "lavanda", sobre: "Gerou conversa", titulo: `“${tema(coment)}” foi o que mais rendeu comentários`, texto: `${num(coment.comentarios)} comentários. Volte nele, veja o que perguntaram e responda num vídeo novo.`, ideia: `Respondendo os comentários de: ${tema(coment)}`, link: coment.link });
    // 4) duração que mais funciona
    const faixa = (s) => (s < 30 ? "curtos (até 30s)" : s <= 60 ? "de 30s a 1 min" : "com mais de 1 min");
    const porFaixa = {};
    vids.filter((v) => typeof v.duracao === "number" && v.duracao > 0).forEach((v) => (porFaixa[faixa(v.duracao)] = porFaixa[faixa(v.duracao)] || []).push(v.views));
    const faixas = Object.entries(porFaixa).filter(([, l]) => l.length >= 2).map(([f, l]) => [f, mediana(l)]).sort((a, b) => b[1] - a[1]);
    if (faixas.length >= 2 && faixas[0][1] >= faixas[faixas.length - 1][1] * 1.3) {
      sug.push({ cor: "salvia", sobre: "Duração", titulo: `Seus vídeos ${faixas[0][0]} têm ${vezes(faixas[0][1] / faixas[faixas.length - 1][1])}× mais views que os ${faixas[faixas.length - 1][0]}`, texto: `Na mediana dos seus últimos ${vids.length} vídeos. Vale testar mais nesse tamanho.` });
    }
    // 5) melhor dia da semana
    const porDia = {};
    vids.forEach((v) => { const k = new Date(v.data).getDay(); (porDia[k] = porDia[k] || []).push(v.views); });
    const dias = Object.entries(porDia).filter(([, l]) => l.length >= 2).map(([k, l]) => [Number(k), mediana(l)]).sort((a, b) => b[1] - a[1]);
    if (vids.length >= 8 && dias.length >= 3 && dias[0][1] >= med * 1.2) {
      sug.push({ cor: "manteiga", sobre: "Melhor dia", titulo: `Vídeos postados ${["no domingo", "na segunda", "na terça", "na quarta", "na quinta", "na sexta", "no sábado"][dias[0][0]]} têm mais views`, texto: `${vezes(dias[0][1] / med)}× a sua mediana. Bom dia pra postar o que você mais quer que veja.` });
    }
    return sug.map((s) => ({ ...s, formato: "TikTok" }));
  }

  function agruparPerguntas(perguntas) {
    const itens = perguntas.map((p) => ({
      ...p,
      palavras: [...new Set(semAcento(p.texto).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !PARADAS.has(w)))],
    }));
    const grupos = [];
    let resto = itens.slice();
    for (let i = 0; i < 4 && resto.length; i++) {
      const freq = new Map();
      resto.forEach((p) => p.palavras.forEach((w) => freq.set(w, (freq.get(w) || 0) + 1)));
      const [palavra, n] = [...freq.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0] || []; // empate: a palavra mais específica
      if (!palavra || n < 2) break;
      const doGrupo = resto.filter((p) => p.palavras.includes(palavra));
      resto = resto.filter((p) => !p.palavras.includes(palavra));
      // a pergunta que representa o grupo: a mais curtida, depois a mais curta
      const rep = doGrupo.slice().sort((a, b) => (b.curtidas || 0) - (a.curtidas || 0) || a.texto.length - b.texto.length)[0];
      grupos.push({ palavra, n: doGrupo.length, pergunta: rep.texto.trim() });
    }
    return grupos;
  }

  function analisar(d) {
    const sug = [];
    const comAlcance = (d.posts || []).filter((p) => typeof p.alcance === "number" && p.alcance > 0);
    if (comAlcance.length >= 3) {
      const med = mediana(comAlcance.map((p) => p.alcance));
      // 1) deu certo: bem acima da média
      comAlcance.filter((p) => p.alcance >= med * 1.5).sort((a, b) => b.alcance - a.alcance).slice(0, 3).forEach((p) => {
        const tema = primeiraLinha(p.legenda) || `${p.tipo} de ${dataBR(p.data)}`;
        sug.push({
          cor: "pessego", sobre: "Deu certo",
          titulo: `“${tema}” alcançou ${vezes(p.alcance / med)}× a sua média`,
          texto: `${p.tipo} de ${dataBR(p.data)} · ${num(p.alcance)} contas. Que tal uma parte 2 ou outro do mesmo tema?`,
          ideia: `Parte 2: ${tema}`, formato: p.tipo, link: p.link,
        });
      });
      // 2) mais salvo (proporcional ao alcance)
      const salvo = comAlcance.filter((p) => (p.salvos || 0) >= 5).sort((a, b) => b.salvos / b.alcance - a.salvos / a.alcance)[0];
      if (salvo) {
        const tema = primeiraLinha(salvo.legenda) || salvo.tipo;
        sug.push({ cor: "lavanda", sobre: "Guardaram pra depois", titulo: `“${tema}” foi o mais salvo`, texto: `${num(salvo.salvos)} salvamentos. Conteúdo útil (lista, passo a passo, indicação) é o que faz salvar: faça outro assim.`, ideia: `Outro no estilo de: ${tema}`, formato: salvo.tipo, link: salvo.link });
      }
      // 3) mais compartilhado
      const comp = comAlcance.filter((p) => (p.compart || 0) >= 5 && p !== salvo).sort((a, b) => b.compart / b.alcance - a.compart / a.alcance)[0];
      if (comp) {
        const tema = primeiraLinha(comp.legenda) || comp.tipo;
        sug.push({ cor: "rosinha", sobre: "Mandaram pros amigos", titulo: `“${tema}” foi o mais compartilhado`, texto: `${num(comp.compart)} envios. Assunto que as pessoas mandam umas pras outras traz gente nova.`, ideia: `Continuação de: ${tema}`, formato: comp.tipo, link: comp.link });
      }
      // 4) formato que mais alcança
      const porTipo = {};
      comAlcance.forEach((p) => (porTipo[p.tipo] = porTipo[p.tipo] || []).push(p.alcance));
      const tipos = Object.entries(porTipo).filter(([, l]) => l.length >= 2).map(([t, l]) => [t, mediana(l)]).sort((a, b) => b[1] - a[1]);
      if (tipos.length >= 2 && tipos[0][1] >= tipos[tipos.length - 1][1] * 1.3) {
        const [melhor, vm] = tipos[0], [pior, vp] = tipos[tipos.length - 1];
        sug.push({ cor: "salvia", sobre: "Formato", titulo: `Seus ${melhor === "Foto" ? "posts de foto" : melhor} alcançam ${vezes(vm / vp)}× mais que ${pior === "Foto" ? "as fotos" : `os ${pior}`}`, texto: `Na média dos últimos 90 dias. Quando der, prefira ${melhor} pros assuntos mais importantes.` });
      }
      // 5) melhor dia da semana
      const porDia = {};
      comAlcance.forEach((p) => { const k = new Date(p.data).getDay(); (porDia[k] = porDia[k] || []).push(p.alcance); });
      const dias = Object.entries(porDia).filter(([, l]) => l.length >= 2).map(([k, l]) => [Number(k), mediana(l)]).sort((a, b) => b[1] - a[1]);
      if (comAlcance.length >= 8 && dias.length >= 3 && dias[0][1] >= med * 1.2) {
        sug.push({ cor: "manteiga", sobre: "Melhor dia", titulo: `Posts de ${SEMANA[dias[0][0]]} alcançam mais`, texto: `${vezes(dias[0][1] / med)}× a sua média. Bom dia pra postar o que você mais quer que veja.` });
      }
    }
    // 6) perguntas que se repetem
    agruparPerguntas(d.perguntas || []).forEach((g) => {
      sug.push({ cor: "rosinha", sobre: "Perguntaram", titulo: `“${g.pergunta.length > 80 ? g.pergunta.slice(0, 77) + "…" : g.pergunta}”`, texto: `Apareceu em ${g.n} comentários (sobre “${g.palavra}”). Um vídeo respondendo vira conteúdo e ainda engaja.`, ideia: `Respondendo: ${g.pergunta}`, formato: "Reels" });
    });
    return sug;
  }

  // ------------------------------------------------------------------
  // Tela
  // ------------------------------------------------------------------
  async function desenhar(el, forcar = false, rede = "instagram") {
    A = window.App; esc = A.esc;
    if (!el) return;
    const tt = rede === "tiktok";
    el.dataset.rede = rede;
    el.innerHTML = `<p class="muted">${tt ? "Lendo seus vídeos do TikTok..." : "Lendo seus posts e comentários..."}</p>`;
    const d = tt ? await buscarTikTok(forcar) : await buscar(forcar);
    if (!el.isConnected || el.dataset.rede !== rede) return; // trocou de rede enquanto carregava
    if (d.erro) {
      el.innerHTML = tt
        ? `<p class="pl-txt">${d.desconectado ? "O TikTok não está conectado." : `Não consegui ler o TikTok agora (${esc(d.erro)}).`} Confira em <a href="#/tiktok">TikTok</a>.</p>`
        : `<p class="pl-txt">Não consegui ler o Instagram agora (${esc(d.erro)}). Confira a conexão em <a href="#/instagram/metricas">Métricas</a>.</p>`;
      return;
    }
    const sug = tt ? analisarTikTok(d) : analisar(d);
    const quando = d.demo ? "Exemplo (modo de teste)" : d.em ? `Atualizado ${Math.round((Date.now() - d.em) / 60000) < 2 ? "agora" : `há ${Math.round((Date.now() - d.em) / 60000) < 60 ? Math.round((Date.now() - d.em) / 60000) + " min" : Math.round((Date.now() - d.em) / 3600000) + " h"}`}` : "";
    el.innerHTML = `
      <div class="sg-topo"><span class="pequeno">${esc(quando)} · ${tt ? `${(d.videos || []).length} vídeos mais recentes` : `${(d.posts || []).length} posts dos últimos 90 dias`}</span>${d.demo ? "" : `<button type="button" class="link-btn pequeno" data-sg-atualizar>Atualizar</button>`}</div>
      ${(d.avisos || []).map((a) => `<p class="pequeno sg-aviso">${esc(a)}</p>`).join("")}
      ${sug.length ? sug.map((s, i) => `
        <div class="pg-sug sg" style="--bg:var(--${s.cor})">
          <span class="sobre">${esc(s.sobre)}</span>
          <b>${esc(s.titulo)}</b>
          <span>${esc(s.texto)}</span>
          ${s.ideia || (s.link && s.link !== "#") ? `<div class="sg-acoes">
            ${s.ideia ? `<button type="button" class="btn contorno pequeno" data-sg-quadro="${i}">Pro quadro ${SETA}</button>` : ""}
            ${s.link && s.link !== "#" ? `<a class="link-btn pequeno" href="${esc(s.link)}" target="_blank" rel="noopener">${tt ? "Ver o vídeo" : "Ver o post"}</a>` : ""}
          </div>` : ""}
        </div>`).join("") : `<p class="pl-txt">Ainda não tem ${tt ? "vídeos" : "posts"} suficientes pra comparar. Volte depois de postar mais um pouco.</p>`}`;
    el.onclick = async (e) => {
      if (e.target.closest("[data-sg-atualizar]")) { e.stopPropagation(); return desenhar(el, true, rede); }
      const b = e.target.closest("[data-sg-quadro]");
      if (!b) return;
      e.stopPropagation();
      const s = sug[Number(b.dataset.sgQuadro)];
      if (!s || !window.Producao) return;
      const formato = s.formato === "Vídeo" ? "Reels" : s.formato || "Reels";
      const ok = await Producao.criarDeIdeia(s.ideia, { formato, notas: `Sugestão do painel (${tt ? "TikTok" : "Instagram"}): ${s.titulo}${s.link && s.link !== "#" ? `\n${tt ? "Vídeo" : "Post"}: ${s.link}` : ""}` });
      if (ok) { A.toast("Foi pro quadro, na coluna Ideia ✓"); b.disabled = true; b.textContent = "No quadro ✓"; }
    };
  }

  window.Sugestoes = { desenhar };
})();
