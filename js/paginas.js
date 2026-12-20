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
  // ROTEIROS: um texto só por roteiro, briefing opcional (só o resumo fica
  // guardado) e o Claude pra gerar, discutir e reescrever no tom dela.
  // Roteiros "com a cara dela" (tom_v1) viram exemplo pro Claude.
  // ------------------------------------------------------------------
  const REDES_ROT = ["Reels", "TikTok", "Stories"];
  const novoRoteiro = () => ({ id: "r" + Date.now(), titulo: "Roteiro sem nome", rede: "Reels", texto: "", briefing: "", briefingNome: "", conversa: [], em: Date.now() });
  /** Roteiro antigo (gancho, corpo, cta separados) vira um texto só. */
  const migrarRoteiro = (x) => {
    if (x.texto === undefined) { x.texto = [x.gancho, x.corpo, x.cta].map((t) => (t || "").trim()).filter(Boolean).join("\n\n"); delete x.gancho; delete x.corpo; delete x.cta; }
    if (!Array.isArray(x.conversa)) x.conversa = [];
    if (!x.rede) x.rede = "Reels";
    return x;
  };
  /** Separa a resposta do Claude em falas e roteiros (<roteiro>...</roteiro>). */
  const partesResposta = (t) => {
    const out = []; const re = /<roteiro>\s*([\s\S]*?)\s*<\/roteiro>/gi; let ult = 0, m;
    while ((m = re.exec(t))) { if (m.index > ult) out.push({ fala: t.slice(ult, m.index).trim() }); out.push({ roteiro: m[1].trim() }); ult = re.lastIndex; }
    if (ult < t.length) out.push({ fala: t.slice(ult).trim() });
    return out.filter((p) => p.fala || p.roteiro);
  };
  const lerTom = () => { const t = ler("tom_v1", {}); return { exemplos: Array.isArray(t.exemplos) ? t.exemplos : [] }; };
  // "gratis": o painel monta o pedido, ela cola no app do Claude e traz a resposta.
  // "api": o painel fala direto com o Claude (precisa da ANTHROPIC_API_KEY no Supabase).
  let modoIA = "gratis";
  /** Pedido completo pra colar no app do Claude (mesmas regras da função roteiro-ia). */
  function pedidoParaClaude(x, pedido) {
    const M = window.Marca;
    const marca = M ? M.dados().prompt || M.PROMPT_PADRAO : "";
    const exemplos = lerTom().exemplos.slice(0, 8);
    const descartados = x.conversa.filter((m) => m.papel === "ia").flatMap((m) => (m.descartados || []).map((n) => partesResposta(m.texto).filter((q) => q.roteiro)[n]?.roteiro).filter(Boolean));
    return [
      `Você vai escrever roteiros de vídeo curto pra mim e conversar comigo sobre as ideias. Eu sou a Fernanda Sette (@fehsette), criadora de conteúdo UGC em Belo Horizonte.`,
      `COMO ESCREVER
- Português do Brasil, falado, do meu jeito: natural, próximo, sem cara de propaganda.
- Gancho forte nos 3 primeiros segundos. Roteiro completo num texto só (gancho, desenvolvimento e chamada final juntos, sem títulos de seção), com indicações curtas de cena entre colchetes quando ajudar, tipo [mostra o produto].
- Até uns 60 segundos de fala, a não ser que eu peça outra coisa.
- Se tiver briefing, cumpra tudo que é obrigatório e nada do que é proibido.`,
      `COMO RESPONDER (importante, eu copio a resposta pro meu painel)
- Cada roteiro vai entre uma linha <roteiro> e uma linha </roteiro>. Nada de markdown dentro do roteiro.
- Fora dos roteiros, fale pouco.
- Continue usando <roteiro> e </roteiro> se a gente seguir conversando.`,
      `SOBRE A MINHA MARCA (use só o que for sobre quem eu sou e como eu falo)\n${marca || "(nada preenchido)"}`,
      exemplos.length ? `ROTEIROS MEUS QUE EU APROVEI (é assim que eu falo; copie o jeito, não o assunto)\n${exemplos.map((e, i) => `--- exemplo ${i + 1} ---\n${e.t}`).join("\n")}` : "",
      `O ROTEIRO\nTítulo: ${x.titulo || "(sem nome)"}\nOnde vai ser postado: ${x.rede || "Reels"}`,
      x.briefing ? `BRIEFING DA MARCA\n${x.briefing}` : x.briefingAnexo ? `BRIEFING DA MARCA\nEstá no arquivo que anexei${x.briefingNome ? ` (${x.briefingNome})` : ""}. Leia antes de escrever.` : "Sem briefing: é conteúdo meu.",
      x.texto.trim() ? `O QUE JÁ ESTÁ ESCRITO\n${x.texto.trim()}` : "",
      descartados.length ? `IDEIAS QUE EU JÁ DESCARTEI (não repita)\n${descartados.map((t) => "- " + t.split("\n")[0]).join("\n")}` : "",
      `O QUE EU QUERO AGORA\n${pedido || "Me manda 2 opções de roteiro bem diferentes uma da outra."}`,
    ].filter(Boolean).join("\n\n");
  }
  const paraBase64 = (arq) => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = erro; r.readAsDataURL(arq); });

  function telaRoteiros(pag) {
    let lista = ler("roteiros_v1", []).map(migrarRoteiro);
    if (!lista.length) lista = [novoRoteiro()];
    let atual = lista[0].id;
    let ocupado = false;
    const salvar = () => gravar("roteiros_v1", lista);
    const r = () => lista.find((x) => x.id === atual) || lista[0];
    const palavras = (x) => (x.texto || "").replace(/\[[^\]]*\]/g, " ").trim().split(/\s+/).filter(Boolean).length;
    const tempo = (x) => Math.round(palavras(x) / 2.5); // ~150 palavras por minuto (sem contar as [cenas])
    const fmtTempo = (s) => (s < 60 ? s + "s" : Math.floor(s / 60) + "min " + (s % 60) + "s");

    const desenharLista = () => {
      $("#pg-rot-lista").innerHTML = lista.map((x) => `
        <button class="pg-rot-item ${x.id === atual ? "ativo" : ""}" data-rot="${x.id}"><b>${esc(x.titulo || "Sem nome")}</b><span>${esc(x.rede || "Reels")} · ${tempo(x)}s de fala${x.briefing || x.briefingAnexo ? " · com briefing" : ""}</span></button>`).join("");
    };
    const desenharTempo = () => {
      const x = r(), s = tempo(x);
      $("#pg-rot-tempo").innerHTML = `<b>${fmtTempo(s)}</b> de fala · ${palavras(x)} palavras${s > 90 && x.rede !== "Stories" ? ' · <span class="pg-alerta">longo pra vídeo curto</span>' : ""}`;
    };
    const desenharBriefing = () => {
      const x = r();
      const gratis = modoIA === "gratis";
      $("#pg-rot-brief").innerHTML = !x.briefing && x.briefingAnexo
        ? `<div class="pg-rot-brief-cab"><span><b>Briefing em arquivo</b>${x.briefingNome ? ` · <span class="pequeno">${esc(x.briefingNome)}</span>` : ""}<br><span class="pequeno">No modo grátis o painel não lê o arquivo: anexe ele no app do Claude junto com o pedido.</span></span><button class="btn fantasma pequeno" data-tirar-brief>Tirar briefing</button></div>`
        : x.briefing
        ? `<div class="pg-rot-brief-cab"><b>Briefing${x.briefingNome ? ` · <span class="pequeno">${esc(x.briefingNome)}</span>` : ""}</b><button class="btn fantasma pequeno" data-tirar-brief>Tirar briefing</button></div>
           <textarea class="campo" data-campo="briefing" rows="6" aria-label="Resumo do briefing">${esc(x.briefing)}</textarea>
           <p class="pequeno">${x.briefingNome === "texto colado" && gratis ? "Esse texto vai junto no pedido pro Claude." : "Só esse resumo fica guardado. O arquivo não ocupa espaço em lugar nenhum."}</p>`
        : `<div class="pg-rot-brief-vazio">
             <span><b>Briefing</b> <span class="pequeno">(opcional)</span><br><span class="pequeno">Se a marca mandou um, sobe aqui que o Claude segue o que ela pediu.</span></span>
             <span class="pg-rot-brief-bts"><label class="btn contorno pequeno">Subir PDF ou foto<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp,text/plain" data-brief-arq hidden></label><button class="btn fantasma pequeno" data-brief-colar>Colar texto</button></span>
           </div>`;
    };
    const desenharConversa = () => {
      const x = r(), box = $("#pg-rot-chat");
      if (!x.conversa.length) {
        box.innerHTML = `<p class="pequeno pg-rot-chat-vazio">Sem ideia? Aperte <b>${modoIA === "gratis" ? "Copiar pedido pro Claude" : "Gerar"}</b> que o Claude manda opções${x.briefing ? " seguindo o briefing" : ""}. Também dá pra pedir do seu jeito: “mais engraçado”, “gancho com pergunta”, “versão de 30s”.</p>`;
        return;
      }
      box.innerHTML = x.conversa.map((m, i) => {
        if (m.papel === "eu") return `<div class="pg-rot-msg eu">${esc(m.texto)}</div>`;
        let n = -1;
        return `<div class="pg-rot-msg ia">${partesResposta(m.texto).map((p) => {
          if (p.fala) return `<p>${esc(p.fala)}</p>`;
          n++;
          if ((m.descartados || []).includes(n)) return `<div class="pg-rot-op descartado"><span class="pequeno">Opção descartada</span><button class="btn fantasma pequeno" data-voltar-op="${i}:${n}">Desfazer</button></div>`;
          return `<div class="pg-rot-op"><div class="pg-rot-op-txt">${esc(p.roteiro)}</div>
            <div class="pg-rot-op-bts"><button class="btn primario pequeno" data-usar-op="${i}:${n}">Usar este</button><button class="btn fantasma pequeno" data-copiar-op="${i}:${n}">Copiar</button><button class="btn fantasma pequeno" data-descartar-op="${i}:${n}">Descartar</button></div></div>`;
        }).join("")}</div>`;
      }).join("") + (ocupado ? `<div class="pg-rot-msg ia pg-rot-pensando">O Claude está escrevendo…</div>` : "");
      box.scrollTop = box.scrollHeight;
    };
    const roteiroDa = (ref) => { const [i, n] = ref.split(":").map(Number); return partesResposta(r().conversa[i]?.texto || "").filter((p) => p.roteiro)[n]?.roteiro || ""; };
    const desenharEditor = () => {
      const x = r();
      $("#pg-rot-editor").innerHTML = `
        <input class="campo pg-rot-nome" data-campo="titulo" value="${esc(x.titulo)}" aria-label="Nome do roteiro">
        <div class="segmentos pg-rot-rede" role="group" aria-label="Onde vai postar">${REDES_ROT.map((n) => `<button type="button" data-rede-rot="${n}" class="${x.rede === n ? "ativo" : ""}">${n}</button>`).join("")}</div>
        <div class="pg-rot-brief" id="pg-rot-brief"></div>
        <div class="grupo"><label for="pg-rot-texto">Roteiro</label>
          <textarea class="campo alto pg-rot-texto" id="pg-rot-texto" data-campo="texto" rows="12" placeholder="Escreve aqui se já tiver uma ideia (gancho, desenvolvimento e chamada, tudo junto). Ou deixa em branco e pede pro Claude aí embaixo.">${esc(x.texto)}</textarea></div>
        <p class="pg-rot-tempo" id="pg-rot-tempo"></p>
        <div class="pg-rot-acoes">
          <button class="btn primario" data-copiar-rot>Copiar roteiro</button>
          <button class="btn contorno" data-reescrever title="Manda o que está escrito pro Claude ajustar pro seu tom">Reescrever no meu tom</button>
          <button class="btn contorno" data-minha-cara title="Guarda como exemplo: o Claude aprende seu jeito de falar">⭐ Tem a minha cara</button>
          <button class="btn fantasma perigo" data-apagar-rot>Apagar</button>
        </div>
        <section class="pg-rot-ia">
          <div class="pg-rot-ia-cab"><h3 class="tit-serif">Criar com o <em>Claude</em></h3>${x.conversa.length ? `<button class="btn fantasma pequeno" data-limpar-chat>Limpar conversa</button>` : ""}</div>
          <div class="pg-rot-chat" id="pg-rot-chat" aria-live="polite"></div>
          ${modoIA === "gratis" ? `<p class="pequeno pg-rot-gratis"><b>Modo grátis:</b> o painel monta o pedido completo (com briefing, seu tom e seus exemplos), você cola no app do Claude e depois traz a resposta pra cá.</p>` : ""}
          <form class="pg-rot-pedir" id="pg-rot-pedir">
            <textarea class="campo" id="pg-rot-pedido" rows="2" placeholder="Opcional: diga o que quer (ou só aperte ${modoIA === "gratis" ? "o botão" : "Gerar"})"></textarea>
            <button class="btn primario" ${ocupado ? "disabled" : ""}>${ocupado ? "Gerando…" : modoIA === "gratis" ? "Copiar pedido pro Claude" : "Gerar"}</button>
          </form>
          ${modoIA === "gratis" ? `${x.briefingAnexo && !x.briefing ? `<p class="pequeno pg-rot-lembrete">📎 Lembre de anexar o briefing${x.briefingNome ? ` (${esc(x.briefingNome)})` : ""} lá no Claude.</p>` : ""}
          <div class="pg-rot-volta">
            <textarea class="campo" id="pg-rot-resposta" rows="3" placeholder="Cole aqui a resposta do Claude"></textarea>
            <button class="btn contorno" data-colar-resp>Trazer resposta</button>
          </div>` : ""}
        </section>`;
      desenharTempo(); desenharBriefing(); desenharConversa();
    };

    const tomInfo = () => { const n = lerTom().exemplos.length; return n ? `O Claude já tem ${n} roteiro${n > 1 ? "s" : ""} seu${n > 1 ? "s" : ""} de exemplo pra pegar o seu tom.` : "Marque ⭐ nos roteiros que têm a sua cara: o Claude usa eles pra pegar o seu jeito de falar."; };
    pag.innerHTML = `
      ${A.cabecalho({ sobre: "Criar", titulo: "Seus <em>roteiros</em>", sub: "Escreva, suba o briefing da marca (se tiver) e peça ideias pro Claude. Ele aprende o seu tom com os roteiros que você aprova.", acoes: `<button class="btn primario" data-novo-rot>+ Novo roteiro</button>` })}
      <div class="pg-rot">
        <section class="pl-card pg-rot-lado">${titulo("Seus", "Roteiros")}<div id="pg-rot-lista" class="pg-rot-lista"></div><p class="pequeno pg-rot-tom" id="pg-rot-tom"></p></section>
        <section class="pl-card" id="pg-rot-editor"></section>
      </div>`;
    const desenharTom = () => { $("#pg-rot-tom").textContent = tomInfo(); };
    desenharLista(); desenharEditor(); desenharTom();
    if (A.sb) A.chamarFuncao("roteiro-ia", { acao: "status" }).then((res) => {
      const novo = res && res.configurado ? "api" : "gratis";
      if (novo !== modoIA && document.body.contains($("#pg-rot-editor"))) { modoIA = novo; desenharEditor(); }
      else modoIA = novo;
    });

    /** Fala com a função roteiro-ia e trata a falta de chave / modo local. */
    async function ia(body) {
      if (!A.sb) { A.alerta("Só no painel no ar", "O Claude funciona no painel publicado (com login). Aqui é o modo de teste local."); return null; }
      const res = await A.chamarFuncao("roteiro-ia", body);
      if (res.erro === "sem_chave") { A.alerta("Falta ligar o Claude", "Coloque a chave ANTHROPIC_API_KEY em Supabase > Edge Functions > Secrets. Depois é só voltar aqui."); return null; }
      if (res.erro) { A.toast(res.erro === "sem_supabase" ? "Sem conexão com o painel" : res.erro); return null; }
      return res;
    }
    async function gerar(pedido, mostrar) {
      if (ocupado) return;
      const x = r();
      if (modoIA === "gratis") {
        await copiar(pedidoParaClaude(x, pedido), "Pedido copiado ✓ Cole no Claude e depois traga a resposta");
        x.conversa.push({ papel: "eu", texto: mostrar || pedido || "Pedi opções pro Claude", em: Date.now() });
        salvar(); desenharEditor();
        window.open("https://claude.ai/new", "_blank", "noopener");
        return;
      }
      const conversa = x.conversa.map((m) => ({ papel: m.papel, texto: m.papel === "ia" && (m.descartados || []).length ? `${m.texto}\n\n(Ela descartou a(s) opção(ões) ${m.descartados.map((d) => d + 1).join(", ")}.)` : m.texto }));
      x.conversa.push({ papel: "eu", texto: mostrar || pedido || "Gerar", em: Date.now() });
      ocupado = true; salvar(); desenharEditor();
      const M = window.Marca;
      const res = await ia({ acao: "gerar", roteiro: { titulo: x.titulo, rede: x.rede, briefing: x.briefing, texto: x.texto }, conversa, pedido, exemplos: lerTom().exemplos.slice(0, 8).map((e) => e.t), marca: M ? M.dados().prompt || M.PROMPT_PADRAO : "" });
      ocupado = false;
      const y = lista.find((z) => z.id === x.id);
      if (res && y) { y.conversa.push({ papel: "ia", texto: res.texto, em: Date.now() }); y.conversa = y.conversa.slice(-30); }
      else if (y) y.conversa.pop();
      salvar();
      if (r().id === x.id) desenharEditor();
    }
    async function lerBriefing(body, nome) {
      if (ocupado) return;
      ocupado = true; A.toast("Lendo o briefing…");
      const x = r();
      const res = await ia({ acao: "briefing", ...body });
      ocupado = false;
      if (!res) return;
      x.briefing = res.resumo; x.briefingNome = nome || ""; x.em = Date.now();
      salvar(); desenharLista();
      if (r().id === x.id) desenharEditor();
      A.toast("Briefing lido ✓");
    }

    pag.oninput = (e) => {
      const c = e.target.dataset.campo;
      if (!c) return;
      r()[c] = e.target.value;
      r().em = Date.now();
      salvar();
      if (c !== "briefing") { desenharTempo(); desenharLista(); }
    };
    pag.onchange = async (e) => {
      const inp = e.target.closest("[data-brief-arq]");
      if (!inp || !inp.files[0]) return;
      const arq = inp.files[0]; inp.value = "";
      if (modoIA === "gratis") {
        const x = r();
        if (arq.type === "text/plain") { x.briefing = await arq.text(); x.briefingNome = "texto colado"; x.briefingAnexo = false; }
        else { x.briefingAnexo = true; x.briefingNome = arq.name; x.briefing = ""; }
        x.em = Date.now(); salvar(); desenharLista(); desenharEditor();
        return;
      }
      if (arq.size > 10 * 1024 * 1024) { A.toast("Arquivo grande demais (máximo 10 MB)"); return; }
      if (arq.type === "text/plain") return lerBriefing({ texto: await arq.text() }, arq.name);
      lerBriefing({ arquivo: { tipo: arq.type, nome: arq.name, base64: await paraBase64(arq) } }, arq.name);
    };
    pag.onsubmit = (e) => {
      if (e.target.id !== "pg-rot-pedir") return;
      e.preventDefault();
      gerar($("#pg-rot-pedido").value.trim());
    };
    pag.onkeydown = (e) => {
      if (e.target.id === "pg-rot-pedido" && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); gerar(e.target.value.trim()); }
    };
    pag.onclick = async (e) => {
      const it = e.target.closest("[data-rot]");
      if (it) { atual = it.dataset.rot; desenharLista(); desenharEditor(); return; }
      if (e.target.closest("[data-novo-rot]")) { const n = novoRoteiro(); lista.unshift(n); atual = n.id; salvar(); desenharLista(); desenharEditor(); $("[data-campo=titulo]").select(); return; }
      const x = r();
      const rd = e.target.closest("[data-rede-rot]");
      if (rd) { x.rede = rd.dataset.redeRot; salvar(); $$("[data-rede-rot]", pag).forEach((b) => b.classList.toggle("ativo", b === rd)); desenharLista(); desenharTempo(); return; }
      if (e.target.closest("[data-copiar-rot]")) return copiar(x.texto, "Roteiro copiado ✓");
      if (e.target.closest("[data-reescrever]")) {
        if (!x.texto.trim()) { A.toast("Escreva alguma coisa no roteiro primeiro"); return; }
        return gerar(`Reescreva este roteiro no meu tom, mantendo a ideia:\n\n${x.texto}`, "Reescreve no meu tom o que eu escrevi");
      }
      if (e.target.closest("[data-minha-cara]")) {
        if (!x.texto.trim()) { A.toast("O roteiro está vazio"); return; }
        const t = lerTom();
        if (t.exemplos.some((ex) => ex.t === x.texto.trim())) { A.toast("Esse já está nos exemplos ✓"); return; }
        t.exemplos = [{ t: x.texto.trim(), titulo: x.titulo, em: Date.now() }, ...t.exemplos].slice(0, 12);
        gravar("tom_v1", t); desenharTom();
        A.toast("Guardado ✓ O Claude vai usar como exemplo do seu tom");
        return;
      }
      if (e.target.closest("[data-brief-colar]")) {
        let t = "";
        const ok = await A.modal(`<h2>Colar briefing</h2><div class="grupo"><textarea class="campo" id="pg-brief-txt" rows="10" placeholder="Cole aqui o texto que a marca mandou"></textarea></div>
          <div class="acoes"><button class="btn fantasma" data-acao="fim:nao">Cancelar</button><button class="btn primario" data-acao="fim:ok">${modoIA === "gratis" ? "Guardar" : "Ler briefing"}</button></div>`,
          { aoAbrir: (el) => { const ta = el.querySelector("#pg-brief-txt"); ta.focus(); ta.addEventListener("input", () => { t = ta.value; }); } });
        if (ok !== "ok" || !t.trim()) return;
        if (modoIA === "gratis") { x.briefing = t.trim(); x.briefingNome = "texto colado"; x.briefingAnexo = false; salvar(); desenharLista(); desenharEditor(); return; }
        lerBriefing({ texto: t }, "texto colado");
        return;
      }
      if (e.target.closest("[data-colar-resp]")) {
        let t = $("#pg-rot-resposta").value.trim();
        if (!t) { A.toast("Cole a resposta do Claude no campo primeiro"); $("#pg-rot-resposta").focus(); return; }
        if (!/<roteiro>/i.test(t)) t = `<roteiro>\n${t}\n</roteiro>`;
        x.conversa.push({ papel: "ia", texto: t, em: Date.now() }); x.conversa = x.conversa.slice(-30);
        salvar(); desenharEditor();
        return;
      }
      if (e.target.closest("[data-tirar-brief]")) { x.briefingAnexo = false; x.briefing = ""; x.briefingNome = ""; salvar(); desenharBriefing(); desenharLista(); return; }
      if (e.target.closest("[data-limpar-chat]")) { x.conversa = []; salvar(); desenharEditor(); return; }
      const op = e.target.closest("[data-usar-op],[data-copiar-op],[data-descartar-op],[data-voltar-op]");
      if (op) {
        const ref = op.dataset.usarOp || op.dataset.copiarOp || op.dataset.descartarOp || op.dataset.voltarOp;
        const [i, n] = ref.split(":").map(Number), m = x.conversa[i];
        if (op.dataset.copiarOp) return copiar(roteiroDa(ref), "Copiado ✓");
        if (op.dataset.usarOp) {
          if (x.texto.trim() && !(await A.confirmar("Trocar o roteiro?", "O que está escrito agora vai ser substituído por essa opção.", { sim: "Trocar" }))) return;
          x.texto = roteiroDa(ref); x.em = Date.now(); salvar(); desenharLista();
          const ta = $("#pg-rot-texto"); ta.value = x.texto; desenharTempo(); ta.scrollIntoView({ behavior: "smooth", block: "center" });
          A.toast("Foi pro roteiro ✓ Edite à vontade");
          return;
        }
        m.descartados = m.descartados || [];
        if (op.dataset.descartarOp) m.descartados.push(n); else m.descartados = m.descartados.filter((d) => d !== n);
        salvar(); desenharConversa();
        return;
      }
      if (e.target.closest("[data-apagar-rot]")) {
        if (!(await A.confirmar("Apagar roteiro?", `"${x.titulo}" será apagado.`, { sim: "Apagar", perigo: true }))) return;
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
