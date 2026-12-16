// =====================================================================
// editor.js: o EDITOR VISUAL de automação ("o ManyChat").
//  Bloco 1: o gatilho (palavras, posts, onde dispara, resposta pública...)
//  Bloco 2: a resposta (Mensagem 1, botão, link ou conversa, arquivos...)
//  + construtor de conversa (Mensagem 2, 3...) + prévia ao vivo no celular.
//
// Tudo o que a pessoa edita mora no objeto E (o rascunho). Ao salvar, E vira
// o "flow" (formato da seção 7 do prompt), JUNTANDO com o que já existia no
// banco, pra nunca apagar configuração avançada que o editor não mostra.
// =====================================================================
(function () {
  "use strict";
  const A = window.App;
  const esc = A.esc;

  const EMOJIS = ["🫶", "👀", "😍", "🥰", "😂", "😮", "🔥", "✨", "💌", "👉", "🙌", "💕"];
  const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<>"']+)/i;
  const chars = (s) => Array.from(s || "").length; // emoji conta como 1
  const normUrl = (u) => {
    u = (u || "").trim();
    if (!u) return "";
    return /^https?:\/\//i.test(u) ? u : "https://" + u.replace(/^\/+/, "");
  };
  const limpaUrl = (u) => u.replace(/[.,;:!?)\]]+$/, "");
  const aplicaNome = (t, nome) =>
    nome ? t.replace(/\{nome\}/gi, nome) : t.replace(/,?\s*\{nome\}/gi, "").replace(/\s+([!?.])/g, "$1");

  let E = null;          // o rascunho em edição
  let original = null;   // a linha como veio do banco (null = nova)
  let sujo = false;      // tem alteração não salva?
  let raiz = null;       // elemento .editor
  let postsCache = null; // posts da conta (ig-media)
  const TEXTO_PLANO_B = "Tentei te mandar no direct, mas não consegui 🥺 Sua conta pode estar privada ou não aceitar mensagens de quem você não segue. Me manda um \"oi\" no direct que eu te envio na hora 💌";
  let topoPosts = [];    // posts escolhidos ao abrir: aparecem primeiro na grade
  let nomesArq = {};     // id do arquivo -> { nome, tipo }
  const linksIgnorados = new Set();

  // ------------------------------------------------------------------
  // Modelo
  // ------------------------------------------------------------------
  function novoRascunho() {
    return {
      id: null, nome: "Nova automação", active: true,
      trigger_type: "comment", keywords: [], match_any: false, media_ids: [],
      pending_next: false, pending_caption: "", pending_days: 3,
      bio_mode: false,
      // 3 variações: a mesma frase em todo comentário parece robô pro Instagram
      public_replies: ["Te chamei no direct 💌", "Corre no direct que te mandei 👀", "Enviado! Olha seu direct ✨"],
      message: "Oi, {nome}! Que bom que você quer 🥰 Toca no botão aqui embaixo que eu te mando agora 👇",
      message_variants: [],
      has_button: true,              // botão LIGADO por padrão
      button_title: "Quero! 👉",
      action: "conversa",            // "link" | "conversa"
      link_url: "",
      assets: [],
      follow_gate: false,
      follow_no_text: "Ainda não apareceu aqui, segue e toca de novo 👇",
      link_step_text: "Prontinho, {nome}! Aqui está 👇",
      repeat_on: false, repeat_message: "Já te mandei, tá aqui de novo 👇", repeat_title: "Acessar", repeat_url: "",
      fallback_on: true, fallback_reply: TEXTO_PLANO_B,
      steps: [{ id: 2, message: "Aqui está, {nome}! 💌 Toca no botão pra acessar 👇", collect: "", collect_next: "",
        buttons: [{ title: "Acessar 👉", kind: "link", url: "", next: null }] }],
      _firstId: 1,
      _flow: null,
    };
  }

  /** Linha do banco -> rascunho do editor. */
  function deLinha(a) {
    const R = novoRascunho();
    Object.assign(R, {
      id: a.id, nome: a.nome || "", active: !!a.active, trigger_type: a.trigger_type || "comment",
      keywords: (a.keyword || "").split(",").map((s) => s.trim()).filter(Boolean),
      match_any: !!a.match_any, media_ids: a.media_ids || [], pending_next: !!a.pending_next,
      pending_caption: a.pending_caption || "", bio_mode: !!a.bio_mode,
    });
    if (a.pending_since && a.pending_until) R.pending_days = Math.max(1, Math.round((new Date(a.pending_until) - new Date(a.pending_since)) / 864e5));
    R.public_replies = [a.public_reply, ...(a.public_reply_variants || [])].filter((s) => s && s.trim());
    if (!R.public_replies.length) R.public_replies = [""];

    const flow = a.flow || {};
    const steps = Array.isArray(flow.steps) ? flow.steps : [];
    const meta = flow.editor || {};
    const first = steps[0];
    const b0 = first?.buttons?.[0];
    R._firstId = first?.id ?? 1;
    R.message = first?.message ?? "";
    R.message_variants = first?.message_variants ?? [];
    R.has_button = meta.has_button ?? !!b0;
    R.button_title = meta.button_title ?? (b0 && !b0.check_follow ? b0.title : "Quero! 👉");
    R.follow_gate = meta.follow_gate ?? !!b0?.check_follow;
    R.assets = meta.assets ?? (a.asset_ids || []);
    R.action = meta.mode ?? (b0?.url ? "link" : "conversa");
    const linkAuto = steps.find((s) => s.auto && (s.buttons || []).some((b) => b.url));
    R.link_url = meta.link_url ?? (b0?.url || linkAuto?.buttons.find((b) => b.url)?.url || "");
    if (meta.follow_no_text) R.follow_no_text = meta.follow_no_text;
    if (meta.link_step_text) R.link_step_text = meta.link_step_text;
    R.repeat_on = !!(flow.repeat_message || "").trim();
    if (R.repeat_on) R.repeat_message = flow.repeat_message;
    R.repeat_url = flow.repeat_button?.url || "";
    R.repeat_title = flow.repeat_button?.title || "Acessar";
    // sem o campo (automações antigas/importadas) = ligado com o texto padrão; "" = desligado
    R.fallback_on = flow.fallback_reply !== "";
    R.fallback_reply = flow.fallback_reply || TEXTO_PLANO_B;
    R.steps = steps.slice(1).filter((s) => !s.auto).map((s) => ({
      id: s.id, message: s.message || "",
      collect: s.collect?.field || "", collect_next: s.collect?.next ?? "",
      formato: s.lista_botoes?.secoes?.length ? "botoes" : "carrossel",
      secoes: (s.lista_botoes?.secoes || s.carrossel?.secoes || []).map((x) => ({
        titulo: x.titulo || "",
        produtos: (x.produtos || []).map((p) => ({ nome: p.nome || "", detalhe: p.detalhe || "", foto: p.foto || "", link: p.link || "" })),
      })),
      rodape: s.rodape || "",
      pagina: s.pagina?.slug ? { slug: s.pagina.slug, titulo: s.pagina.titulo || TITULO_LISTA } : null,
      buttons: (s.pagina?.slug ? (s.buttons || []).filter((b) => slugDaUrl(b.url) !== s.pagina.slug) : (s.buttons || [])).map((b) => ({
        title: b.title || "", url: b.url || "", next: b.next ?? null,
        kind: b.url ? "link" : b.next !== undefined && b.next !== null && b.next !== "" ? "next" : "end",
      })),
    }));
    R._flow = flow;
    return R;
  }

  const secoesLimpas = (secoes) => secoes.map((x) => ({
    titulo: x.titulo.trim(),
    produtos: x.produtos.map((p) => ({ nome: p.nome.trim(), detalhe: (p.detalhe || "").trim(), foto: (p.foto || "").trim(), link: normUrl(p.link) })),
  }));

  /** Rascunho -> flow (formato da seção 7). A Mensagem 1 é sempre o PRIMEIRO passo. */
  function montarFlow(R) {
    const url = normUrl(R.link_url);
    const userSteps = (R.has_button && R.action === "conversa" ? R.steps : []).map((s) => ({
      id: s.id, message: s.message, message_variants: [], assets: [],
      buttons: [
        // "Um botão só": o botão que abre a lista de produtos vem primeiro
        ...(s.pagina?.slug ? [{ title: s.pagina.titulo || TITULO_LISTA, url: urlLista(s.pagina.slug) }] : []),
        ...s.buttons.map((b) =>
          b.kind === "link" ? { title: b.title || "Acessar", url: normUrl(b.url) }
          : b.kind === "next" && b.next !== null && b.next !== "" ? { title: b.title, next: b.next }
          : { title: b.title }), // sem destino = encerra (não é enviado)
      ].slice(0, 3),
      pagina: s.pagina?.slug ? { slug: s.pagina.slug, titulo: s.pagina.titulo || TITULO_LISTA } : undefined,
      collect: s.collect ? { field: s.collect, next: s.collect_next === "" ? null : s.collect_next } : undefined,
      carrossel: !s.pagina && s.secoes?.length && s.formato !== "botoes" ? { secoes: secoesLimpas(s.secoes) } : undefined,
      lista_botoes: !s.pagina && s.secoes?.length && s.formato === "botoes" ? { secoes: secoesLimpas(s.secoes) } : undefined,
      rodape: !s.pagina && s.secoes?.length ? s.rodape : undefined,
    }));
    const first = { id: R._firstId, message: R.message, message_variants: R.message_variants.filter((t) => t.trim()), assets: [], buttons: [] };
    const extras = []; // passos automáticos (o editor gera e esconde do construtor)

    if (R.has_button) {
      let destino = null;
      if (R.action === "link") {
        // Arquivo ou "pedir pra seguir": o link vai num passo DEPOIS do toque
        if (R.follow_gate || R.assets.length) {
          extras.push({ id: 901, auto: true, message: R.link_step_text, message_variants: [], assets: [...R.assets],
            buttons: url ? [{ title: "Acessar 👉", url }] : [] });
          destino = 901;
        } else {
          first.buttons = [{ title: R.button_title, url }];
        }
      } else {
        destino = userSteps[0]?.id ?? null;
        if (userSteps[0]) userSteps[0].assets = [...R.assets]; // arquivo vai depois do toque
      }
      if (destino !== null) {
        if (R.follow_gate) {
          extras.push({ id: 902, auto: true, message: R.follow_no_text, message_variants: [], assets: [],
            buttons: [{ title: "Já segui ✅", check_follow: { yes: destino, no: 902 } }] });
          first.buttons = [{ title: "Já segui ✅", check_follow: { yes: destino, no: 902, ja_segue: destino } }];
        } else {
          first.buttons = [{ title: R.button_title, next: destino }];
        }
      }
    }

    const repUrl = normUrl(R.repeat_url || R.link_url);
    return {
      steps: [first, ...userSteps, ...extras],
      repeat_message: R.repeat_on && R.trigger_type === "comment" ? R.repeat_message : "",
      repeat_button: R.repeat_on && repUrl ? { title: R.repeat_title || "Acessar", url: repUrl } : null,
      fallback_reply: R.fallback_on ? (R.fallback_reply || "").trim() || TEXTO_PLANO_B : "",
      editor: {
        mode: R.action, has_button: R.has_button, button_title: R.button_title, link_url: url,
        follow_gate: R.follow_gate, assets: R.assets, follow_no_text: R.follow_no_text, link_step_text: R.link_step_text,
      },
    };
  }

  /** Junta o flow novo com o que JÁ existia (preserva campos que o editor não mostra). */
  function juntarFlow(antigo, novo) {
    antigo = antigo || {};
    const velhos = Object.fromEntries((antigo.steps || []).map((s) => [String(s.id), s]));
    const steps = novo.steps.map((s, i) => {
      const velho = i === 0 ? (antigo.steps || [])[0] || {} : velhos[String(s.id)] || {};
      return { ...velho, ...s };
    });
    return { ...antigo, ...novo, steps };
  }

  function montarLinha(R, flow) {
    const respostas = R.public_replies.map((s) => s.trim()).filter(Boolean);
    const comentario = R.trigger_type === "comment";
    const armar = comentario && R.pending_next;
    let since = original?.pending_since || null;
    if (armar && (!original?.pending_next || !since)) since = new Date().toISOString();
    return {
      nome: R.nome.trim() || "Automação sem nome",
      keyword: R.keywords.join(", "),
      match_any: comentario && R.match_any,
      active: R.active,
      media_ids: comentario && !armar ? R.media_ids : [],
      public_reply: respostas[0] || "",
      public_reply_variants: respostas.slice(1),
      flow,
      asset_ids: R.assets,
      trigger_type: R.trigger_type,
      bio_mode: comentario && R.bio_mode,
      pending_next: armar,
      pending_caption: armar ? R.pending_caption.trim() || null : null,
      pending_since: armar ? since : null,
      pending_until: armar ? new Date(new Date(since).getTime() + Math.max(1, Number(R.pending_days) || 3) * 864e5).toISOString() : null,
      pending_expired_at: null,
      updated_at: new Date().toISOString(),
    };
  }

  /** Validação amigável. Devolve a lista de problemas (vazia = ok). */
  function validar(R) {
    const p = [];
    if (R.trigger_type === "comment") {
      if (!R.keywords.length && !R.match_any) p.push('Adicione pelo menos uma palavra que ativa, ou ligue "qualquer palavra ativa".');
    } else if (!R.keywords.length) p.push("No direct e na resposta de story, a automação precisa de pelo menos uma palavra.");
    if (R.trigger_type === "comment" && R.bio_mode) {
      if (!R.public_replies.some((s) => s.trim())) p.push("No modo link na bio, escreva a resposta no comentário.");
      return p;
    }
    if (!R.message.trim()) p.push("Escreva a sua mensagem (Mensagem 1).");
    if (R.has_button) {
      if (!R.follow_gate && !R.button_title.trim()) p.push("Dê um nome pro botão.");
      if (chars(R.button_title) > 20) p.push("O texto do botão passa de 20 caracteres (o Instagram corta).");
      if (R.action === "link" && !R.link_url.trim()) p.push("Cole o link que o botão abre.");
      if (R.action === "conversa" && !R.steps.length) p.push("Monte a Mensagem 2 (o que chega depois do toque).");
    }
    if (R.assets.length && !R.has_button) p.push('Arquivo só pode ir depois de um toque: ligue o "Botão na mensagem".');
    // Mensagem 2 em diante só existe (e só aparece) com botão + "Continua a conversa"
    const temConstrutor = R.has_button && R.action === "conversa";
    (temConstrutor ? R.steps : []).forEach((s, i) => {
      const n = i + 2;
      if (!s.message.trim()) p.push(`A Mensagem ${n} está vazia.`);
      s.buttons.forEach((b, j) => {
        const nome = b.title || `botão ${j + 1}`;
        if (b.kind !== "end" && !b.title.trim()) p.push(`Mensagem ${n}: dê nome ao botão ${j + 1}.`);
        if (chars(b.title) > 20) p.push(`Mensagem ${n}: o botão "${nome}" passa de 20 caracteres.`);
        if (b.kind === "link" && !b.url.trim()) p.push(`Mensagem ${n}: cole o link do botão "${nome}".`);
        if (b.kind === "next" && (b.next === null || b.next === "")) p.push(`Mensagem ${n}: escolha pra qual mensagem o botão "${nome}" leva.`);
      });
      if (s.secoes?.length) {
        const todos = s.secoes.flatMap((x) => x.produtos);
        if (!todos.length) p.push(`Mensagem ${n}: o carrossel está sem produtos.`);
        todos.forEach((pr, k) => {
          const qual = pr.nome.trim() || `produto ${k + 1}`;
          if (!pr.nome.trim()) p.push(`Mensagem ${n}: dê nome ao produto ${k + 1}.`);
          if (s.formato !== "botoes" && chars(pr.nome) > 80) p.push(`Mensagem ${n}: o nome "${qual.slice(0, 30)}..." passa de 80 caracteres.`);
          if (chars(pr.detalhe) > 80) p.push(`Mensagem ${n}: o detalhe de "${qual.slice(0, 30)}" passa de 80 caracteres.`);
          if (!pr.link.trim()) p.push(`Mensagem ${n}: cole o link de "${qual.slice(0, 40)}".`);
          else if (/\s/.test(pr.link.trim()) || !/\./.test(pr.link)) p.push(`Mensagem ${n}: o link de "${qual.slice(0, 40)}" parece errado.`);
          if (pr.foto.trim() && !/^https:\/\//i.test(pr.foto.trim())) p.push(`Mensagem ${n}: a foto de "${qual.slice(0, 40)}" tem que ser um link https://.`);
        });
        if (s.formato === "botoes" && s.secoes.some((x) => URL_RE.test(x.titulo))) p.push(`Mensagem ${n}: tem link escrito no título de um grupo. Link vai sempre em botão.`);
        if (URL_RE.test(s.message) || URL_RE.test(s.rodape || "")) p.push(`Mensagem ${n}: tem link escrito no texto. Link vai sempre em botão.`);
      }
    });
    (temConstrutor ? R.steps : []).forEach((s, i) => {
      if (!s.pagina) return;
      const n = i + 2;
      if (!s.pagina.slug) p.push(`Mensagem ${n}: escolha a lista de produtos que o botão abre.`);
      if (!s.pagina.titulo.trim()) p.push(`Mensagem ${n}: dê nome ao botão da lista.`);
      if (chars(s.pagina.titulo) > 20) p.push(`Mensagem ${n}: o botão "${s.pagina.titulo}" passa de 20 caracteres.`);
      if (s.buttons.filter((b) => b.kind !== "end").length > 2) p.push(`Mensagem ${n}: com a lista, sobram só 2 botões (máximo de 3 por mensagem).`);
      if (URL_RE.test(s.message)) p.push(`Mensagem ${n}: tem link escrito no texto. Link vai sempre em botão.`);
    });
    if (R.repeat_on && R.trigger_type === "comment" && !R.repeat_message.trim()) p.push('Escreva o recado do "Se comentar de novo" ou desligue essa opção.');
    return p;
  }

  // ------------------------------------------------------------------
  // Abrir / fechar
  // ------------------------------------------------------------------
  async function abrir(linha) {
    if (raiz && !(await fechar())) return;
    original = linha || null;
    E = linha ? deLinha(linha) : novoRascunho();
    topoPosts = [...E.media_ids];
    sujo = false;
    buscarEscolhidos();
    carregarListas(true);
    nomesArq = {};
    raiz = document.createElement("div");
    raiz.className = "editor";
    raiz.innerHTML = `
      <div class="editor-topo">
        <button class="btn fantasma" data-act="voltar" title="Voltar">← Voltar</button>
        <input class="nome" data-path="nome" value="${esc(E.nome)}" aria-label="Nome da automação" maxlength="80">
        <label class="interruptor" title="Ligar ou desligar"><input type="checkbox" data-path="active" ${E.active ? "checked" : ""}><span class="trilho"></span><span class="txt"><b style="font-weight:500">Ligada</b></span></label>
        <span class="espaco"></span>
        <button class="btn" data-act="teste">Mandar teste</button>
        <button class="btn primario" data-act="salvar">Salvar</button>
      </div>
      <div class="editor-corpo">
        <div class="editor-form" id="ed-form"></div>
        <aside class="editor-previa" id="ed-previa"></aside>
      </div>`;
    document.body.appendChild(raiz);
    document.body.style.overflow = "hidden";
    ligarEventos();
    renderForm();
    renderPrevia();
    const arq = await A.nomesDosArquivos(E.assets);
    arq.forEach((a) => (nomesArq[a.id] = a));
    if (arq.length) { renderForm(); renderPrevia(); }
  }

  /** Fecha o editor. Se tiver algo não salvo, pergunta antes. Resolve true se fechou. */
  async function fechar(forcar) {
    if (!raiz) return true;
    if (sujo && !forcar) {
      const ok = await A.confirmar("Sair sem salvar?", "Você tem alterações que ainda não foram salvas. Se sair agora, elas se perdem.", { sim: "Sair sem salvar", nao: "Continuar editando", perigo: true });
      if (!ok) return false;
    }
    raiz.remove();
    raiz = null;
    E = null;
    sujo = false;
    document.body.style.overflow = "";
    return true;
  }

  window.addEventListener("beforeunload", (e) => {
    if (raiz && sujo) { e.preventDefault(); e.returnValue = ""; }
  });

  const marcarSujo = () => { sujo = true; };

  // ------------------------------------------------------------------
  // Caminhos (data-path="steps.0.buttons.1.title") -> lê/escreve no E
  // ------------------------------------------------------------------
  function setPath(path, valor) {
    const partes = path.split(".");
    let o = E;
    for (let i = 0; i < partes.length - 1; i++) o = o[partes[i]];
    o[partes[partes.length - 1]] = valor;
  }
  function getPath(path) {
    return path.split(".").reduce((o, k) => (o == null ? o : o[k]), E);
  }

  // ------------------------------------------------------------------
  // Eventos (delegação: um ouvinte só pra tudo)
  // ------------------------------------------------------------------
  function ligarEventos() {
    raiz.addEventListener("input", (e) => {
      const t = e.target;
      const path = t.dataset.path;
      if (!path) return;
      let v = t.type === "checkbox" ? t.checked : t.type === "number" ? Number(t.value) : t.value;
      setPath(path, v);
      marcarSujo();

      // Título de botão com link colado: se o botão já é de link, move o link pro campo certo
      if (/\.title$|^button_title$/.test(path) && URL_RE.test(v)) moverLinkDoTitulo(path);

      const cont = raiz.querySelector(`[data-contador="${path}"]`);
      if (cont) {
        const n = chars(getPath(path));
        const max = Number(cont.dataset.max || 20);
        cont.textContent = `${n}/${max}`;
        cont.classList.toggle("estourou", n > max);
      }
      if (t.dataset.render) renderForm();
      renderPrevia();
    });

    // Link colado no texto: avisa ao sair do campo
    raiz.addEventListener("focusout", (e) => {
      const t = e.target;
      if (t.dataset && t.dataset.checalink !== undefined) checarLinkNoTexto(t.dataset.path);
    });

    // Tags: Enter ou vírgula adiciona; Backspace no vazio remove a última
    raiz.addEventListener("keydown", (e) => {
      if (e.target.id !== "tag-input") return;
      const inp = e.target;
      if ((e.key === "Enter" || e.key === ",") && inp.value.trim()) {
        e.preventDefault();
        adicionarTags(inp.value);
        inp.value = "";
      } else if (e.key === "Backspace" && !inp.value && E.keywords.length) {
        E.keywords.pop();
        marcarSujo(); renderForm(); renderPrevia();
        raiz.querySelector("#tag-input")?.focus();
      }
    });
    raiz.addEventListener("focusout", (e) => {
      if (e.target.id === "tag-input" && e.target.value.trim()) {
        const v = e.target.value;
        e.target.value = "";
        // espera o clique (ex: em "Salvar") acontecer antes de redesenhar
        setTimeout(() => { if (raiz) adicionarTags(v, false); }, 150);
      }
    });

    raiz.addEventListener("click", async (e) => {
      const emo = e.target.closest("[data-emoji]");
      if (emo) return inserirNoCursor(emo.dataset.alvo, emo.dataset.emoji);
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const act = b.dataset.act;
      const i = b.dataset.i !== undefined ? Number(b.dataset.i) : null;
      const j = b.dataset.j !== undefined ? Number(b.dataset.j) : null;
      const acoes = {
        voltar: () => fechar().then((ok) => ok && A.recarregarLista()),
        salvar: salvar,
        teste: mandarTeste,
        set: () => { setPath(b.dataset.path, b.dataset.val); },
        "tag-del": () => { E.keywords.splice(i, 1); },
        "lista-add": () => { getPath(b.dataset.path).push(""); },
        "lista-del": () => { getPath(b.dataset.path).splice(i, 1); },
        "post": () => {
          const id = b.dataset.id;
          E.media_ids = E.media_ids.includes(id) ? E.media_ids.filter((x) => x !== id) : [...E.media_ids, id];
        },
        "posts-carregar": () => carregarPosts(true),
        "passo-add": () => { novoPasso(); },
        "passo-del": () => apagarPasso(i),
        "botao-add": () => { E.steps[i].buttons.push({ title: "", kind: "end", url: "", next: null }); },
        "botao-del": () => { E.steps[i].buttons.splice(j, 1); },
        "arquivos": escolherArquivos,
        "links-modo": () => mudarModoLinks(i, b.dataset.modo || ""),
        "listas-recarregar": () => carregarListas(true),
        "carrossel-on": () => {
          const s = E.steps[i];
          s.formato = b.dataset.formato || "carrossel";
          s.secoes = [{ titulo: "", produtos: [{ nome: "", detalhe: "", foto: "", link: "" }] }];
          if (!s.message.trim()) s.message = "Separei tudo aqui pra você 🎄";
          s.rodape = s.rodape || "";
        },
        "carrossel-off": async () => {
          if (!(await A.confirmar("Tirar o carrossel?", "Os produtos desta mensagem serão apagados.", { sim: "Tirar", perigo: true }))) return;
          E.steps[i].secoes = [];
        },
        "secao-add": () => { E.steps[i].secoes.push({ titulo: "", produtos: [{ nome: "", detalhe: "", foto: "", link: "" }] }); },
        "secao-del": () => { E.steps[i].secoes.splice(Number(b.dataset.k), 1); },
        "produto-add": () => { E.steps[i].secoes[Number(b.dataset.k)].produtos.push({ nome: "", detalhe: "", foto: "", link: "" }); },
        "produto-del": () => { E.steps[i].secoes[Number(b.dataset.k)].produtos.splice(Number(b.dataset.p), 1); },
        "produto-sobe": () => {
          const ps = E.steps[i].secoes[Number(b.dataset.k)].produtos, p = Number(b.dataset.p);
          if (p > 0) [ps[p - 1], ps[p]] = [ps[p], ps[p - 1]];
        },
        "colar-lista": () => colarLista(i),
        "formato": () => { E.steps[i].formato = b.dataset.formato; },
        "fotos-buscar": () => buscarFotos(i),
        "foto-biblioteca": () => fotoDaBiblioteca(i, Number(b.dataset.k), Number(b.dataset.p)),
        "arquivo-del": () => { E.assets = E.assets.filter((x) => x !== b.dataset.id); },
      };
      if (!acoes[act]) return;
      const r = acoes[act]();
      if (r && r.then) await r;
      if (!["voltar", "salvar", "teste", "arquivos"].includes(act)) { marcarSujo(); renderForm(); renderPrevia(); }
    });

    // Selects (destino do botão, tipo do botão, coleta de dado)
    raiz.addEventListener("change", (e) => {
      const t = e.target;
      if (t.dataset.kind !== undefined) {
        const [i, j] = t.dataset.kind.split(".").map(Number);
        mudarTipoBotao(i, j, t.value);
      } else if (t.dataset.next !== undefined) {
        const [i, j] = t.dataset.next.split(".").map(Number);
        if (t.value === "__nova") {
          const nova = novoPasso();
          E.steps[i].buttons[j].next = nova.id;
        } else {
          E.steps[i].buttons[j].next = t.value === "" ? null : Number(t.value);
        }
      } else if (t.dataset.pagina !== undefined) {
        E.steps[Number(t.dataset.pagina)].pagina.slug = t.value;
      } else if (t.dataset.listaLink !== undefined) {
        if (!t.value) return;
        E.link_url = urlLista(t.value);
        if (!E.button_title.trim() || /^(quero|acessar)/i.test(E.button_title.trim())) E.button_title = TITULO_LISTA;
      } else if (t.dataset.collect !== undefined) {
        E.steps[Number(t.dataset.collect)].collect = t.value;
      } else if (t.dataset.collectnext !== undefined) {
        E.steps[Number(t.dataset.collectnext)].collect_next = t.value === "" ? "" : Number(t.value);
      } else return;
      marcarSujo(); renderForm(); renderPrevia();
    });

    raiz.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.querySelector(".sobreposicao")) {
        fechar().then((ok) => ok && A.recarregarLista());
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); salvar(); }
    });
  }

  function adicionarTags(texto, focar = true) {
    const novas = texto.split(",").map((s) => s.trim()).filter(Boolean);
    for (const n of novas) if (!E.keywords.some((k) => k.toLowerCase() === n.toLowerCase())) E.keywords.push(n);
    marcarSujo(); renderForm(); renderPrevia();
    if (focar) raiz.querySelector("#tag-input")?.focus();
  }

  function proximoId() {
    const ids = [E._firstId, ...E.steps.map((s) => s.id)].map(Number).filter((n) => n < 900);
    return Math.max(1, ...ids) + 1;
  }
  function novoPasso() {
    const p = { id: proximoId(), message: "", collect: "", collect_next: "", buttons: [], secoes: [], rodape: "", formato: "carrossel", pagina: null };
    E.steps.push(p);
    return p;
  }
  async function apagarPasso(i) {
    const p = E.steps[i];
    if (p.message.trim() && !(await A.confirmar("Apagar mensagem?", `A Mensagem ${i + 2} e os botões dela serão apagados.`, { sim: "Apagar", perigo: true }))) return;
    E.steps.splice(i, 1);
    // botões que apontavam pra ela viram "encerrar"
    for (const s of E.steps) {
      for (const b of s.buttons) if (b.kind === "next" && String(b.next) === String(p.id)) { b.next = null; }
      if (String(s.collect_next) === String(p.id)) s.collect_next = "";
    }
  }

  /** Troca o tipo do botão. "Link" vale NA HORA, mesmo com a URL vazia. */
  function mudarTipoBotao(i, j, tipo) {
    const b = E.steps[i].buttons[j];
    b.kind = tipo; // a escolha mora num estado próprio: não reverte pra "encerrar" se a URL estiver vazia
    if (tipo === "link") {
      const m = (b.title || "").match(URL_RE);
      if (m) { b.url = limpaUrl(m[1]); b.title = "Acessar"; A.toast('Movi o link pro campo certo e o botão ficou "Acessar".'); }
    }
    if (tipo !== "next") b.next = null;
  }

  /** Link colado no NOME do botão: move pro campo do link. */
  function moverLinkDoTitulo(path) {
    if (path === "button_title") {
      const m = E.button_title.match(URL_RE);
      if (!m) return;
      if (!E.link_url) E.link_url = limpaUrl(m[1]);
      E.button_title = "Acessar";
      if (E.action !== "link" && !E.steps.length) E.action = "link";
      A.toast('O link vai no campo do link, não no nome do botão. Já movi pra você.');
      renderForm();
      return;
    }
    const [, i, , j] = path.split(".");
    const b = E.steps[Number(i)].buttons[Number(j)];
    if (b.kind !== "link") return; // ainda não escolheu "abrir um link": move quando escolher
    const m = b.title.match(URL_RE);
    if (!m) return;
    b.url = b.url || limpaUrl(m[1]);
    b.title = "Acessar";
    A.toast('O link vai no campo do link, não no nome do botão. Já movi pra você.');
    renderForm();
  }

  /** Link solto no texto da mensagem: oferece virar botão. */
  async function checarLinkNoTexto(path) {
    const texto = getPath(path) || "";
    const m = texto.match(URL_RE);
    if (!m) return;
    const url = limpaUrl(m[1]);
    if (linksIgnorados.has(url)) return;
    const ok = await A.confirmar("Link no texto?", "Link no texto chega como texto azul feio e às vezes nem abre. Quer virar botão?", { sim: "Virar botão", nao: "Deixar assim" });
    if (!ok) { linksIgnorados.add(url); return; }
    setPath(path, texto.replace(url, "").replace(/[ \t]{2,}/g, " ").trim());

    if (path === "repeat_message") {
      E.repeat_url = E.repeat_url || url;
    } else if (path.startsWith("steps.")) {
      const s = E.steps[Number(path.split(".")[1])];
      if (s.buttons.length < 3) s.buttons.push({ title: "Acessar", kind: "link", url, next: null });
      else A.toast("Essa mensagem já tem 3 botões (o máximo).");
    } else {
      // Mensagem 1 (ou variação dela)
      E.has_button = true;
      if (E.action === "conversa" && E.steps.length) {
        const s = E.steps[0];
        if (s.buttons.length < 3) s.buttons.push({ title: "Acessar", kind: "link", url, next: null });
        A.toast("Coloquei o link num botão da Mensagem 2 (depois do toque).");
      } else {
        E.action = "link";
        E.link_url = E.link_url || url;
        if (!E.button_title.trim()) E.button_title = "Acessar";
      }
    }
    marcarSujo(); renderForm(); renderPrevia();
  }

  function inserirNoCursor(path, texto) {
    const el = raiz.querySelector(`[data-path="${path}"]`);
    if (!el) return;
    const ini = el.selectionStart ?? el.value.length, fim = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, ini) + texto + el.value.slice(fim);
    el.focus();
    el.selectionStart = el.selectionEnd = ini + texto.length;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // ------------------------------------------------------------------
  // Carrossel de produtos
  // ------------------------------------------------------------------
  const MAX_CARTOES = 10;
  const TITULO_LISTA = "Ver a lista completa";
  const urlLista = (slug) => new URL("lista/?" + slug, location.href.split("#")[0]).href;
  const slugDaUrl = (u) => (String(u || "").match(/\/lista\/\?(?:l=)?([a-z0-9][a-z0-9-]*)/) || [])[1] || "";
  let listas = null; // [{slug, titulo}] das páginas de produtos (menu Listas)
  async function carregarListas(forcar) {
    if (listas && !forcar) return;
    try {
      const { data } = A.sb ? await A.sb.from("listas").select("slug,titulo").order("updated_at", { ascending: false }) : { data: [] };
      listas = data || [];
    } catch { listas = []; }
    if (raiz && E && (E.action === "link" || E.steps.some((s) => s.pagina))) renderForm();
  }
  const lojaDoLink = (u) => (/shopee|collshp/i.test(u) ? "Shopee" : /meli\.la|mercadoli[bv]re/i.test(u) ? "Mercado Livre" : /amazon|amzn/i.test(u) ? "Amazon" : "");
  const tiraEmoji = (s) => s.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/\s+/g, " ").trim();
  const frase = (s) => { s = tiraEmoji(s).replace(/[:\-–]+$/, "").trim(); return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s; };

  /**
   * Lê a lista do jeito que ela é escrita no dia a dia:
   *   TÍTULO DA SEÇÃO            (linha sem link)
   *   Nome do produto (detalhe): link
   *   Nome do produto:           (link na linha de baixo)
   *   https://...
   * Link de grupo do WhatsApp vira botão da mensagem final.
   */
  function lerLista(texto) {
    const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const secoes = []; let atual = null; const extras = [];
    for (let k = 0; k < linhas.length; k++) {
      let l = linhas[k].replace(/^[-•*–]\s+/, "");
      let m = l.match(URL_RE);
      let nomeLinha = l;
      if (!m && linhas[k + 1] && /^(https?:\/\/|www\.)\S+$/i.test(linhas[k + 1])) { m = linhas[k + 1].match(URL_RE); k++; }
      else if (!m) { atual = { titulo: frase(l), produtos: [] }; secoes.push(atual); continue; }
      const url = limpaUrl(m[1]);
      nomeLinha = nomeLinha.replace(m[1], "").replace(/[:\s]+$/, "").trim();
      if (/chat\.whatsapp\.com|wa\.me\//i.test(url)) { extras.push({ texto: tiraEmoji(nomeLinha) || "Entra no nosso grupo 👇", url }); continue; }
      let nome = nomeLinha, detalhe = "";
      const par = nome.match(/\(([^)]*)\)/);
      if (par) { detalhe = par[1].trim(); nome = nome.replace(par[0], "").replace(/\s{2,}/g, " ").trim(); }
      detalhe = detalhe ? detalhe.charAt(0).toUpperCase() + detalhe.slice(1) : "";
      if (!atual) { atual = { titulo: "", produtos: [] }; secoes.push(atual); }
      atual.produtos.push({ nome: tiraEmoji(nome).replace(/[:\s]+$/, ""), detalhe: Array.from(detalhe).slice(0, 80).join(""), foto: "", link: url });
    }
    return { secoes: secoes.filter((s) => s.produtos.length), extras };
  }

  async function colarLista(i) {
    const caixa = raiz.querySelector(`[data-colar="${i}"]`);
    const texto = caixa?.value || "";
    const { secoes, extras } = lerLista(texto);
    if (!secoes.length) { A.toast("Não achei produtos com link nessa lista."); return; }
    const s = E.steps[i];
    const temAlgo = s.secoes.some((x) => x.produtos.some((p) => p.nome.trim() || p.link.trim()));
    if (temAlgo && !(await A.confirmar("Trocar os produtos?", "Os produtos que já estão aqui serão substituídos pela lista colada.", { sim: "Trocar" }))) return;
    s.secoes = secoes;
    if (s.formato === "botoes") {
      // grupo VIP/WhatsApp vira um grupo próprio no começo (cada link num botão)
      for (const x of extras.reverse()) s.secoes.unshift({ titulo: "📲 " + (frase(x.texto) || "Grupo VIP"), produtos: [{ nome: "Entrar no grupo", detalhe: "", foto: "", link: x.url }] });
      extras.length = 0;
    }
    for (const x of extras) {
      if (s.buttons.length >= 3) break;
      if (!s.buttons.some((b) => b.url === x.url)) s.buttons.push({ title: "Grupo de PROMOS ⭐", kind: "link", url: x.url, next: null });
      if (!s.rodape.trim()) s.rodape = x.texto;
    }
    const n = secoes.reduce((t, x) => t + x.produtos.length, 0);
    A.toast(`${n} produtos em ${secoes.length} seções. Agora busque as fotos.`);
  }

  async function buscarFotos(i) {
    const ps = E.steps[i].secoes.flatMap((x) => x.produtos).filter((p) => p.link.trim() && !p.foto.trim());
    if (!ps.length) { A.toast("Todos os produtos com link já têm foto."); return; }
    A.toast("Buscando fotos...");
    const r = await A.chamarFuncao("ig-produto", { links: ps.map((p) => normUrl(p.link)) });
    if (!r || r.erro) { A.toast("Não deu pra buscar: " + (r?.erro || "erro")); return; }
    let achou = 0;
    for (const p of ps) {
      const it = (r.itens || []).find((x) => x.link === normUrl(p.link));
      if (it?.foto) { p.foto = it.foto; achou++; }
    }
    const faltam = ps.length - achou;
    A.toast(`${achou} foto(s) encontrada(s).${faltam ? ` ${faltam} sem foto (a Shopee não deixa buscar): cole o link da foto ou use a biblioteca.` : ""}`);
  }

  async function fotoDaBiblioteca(i, k, p) {
    const r = await A.abrirBiblioteca([]);
    const img = r?.itens?.find((a) => a.tipo === "image");
    if (!img) { if (r) A.toast("Escolha uma foto (imagem)."); return; }
    E.steps[i].secoes[k].produtos[p].foto = img.public_url;
  }

  /** Mesma conta do servidor: grupos -> mensagens de até 3 botões, no máx. 5 mensagens no total. */
  function planoLista(s) {
    const extras = (s.message.trim() ? 1 : 0) + (s.buttons.some((b) => b.kind !== "end") ? 1 : 0);
    const limite = Math.max(0, 5 - extras);
    const msgs = [], fora = [];
    for (const x of s.secoes) {
      const ps = x.produtos.filter((p) => p.nome.trim() && p.link.trim());
      for (let k = 0; k < ps.length; k += 3) {
        const pedaco = ps.slice(k, k + 3);
        if (msgs.length >= limite) { fora.push(...pedaco); continue; }
        msgs.push({ titulo: x.titulo.trim() || "👇", ps: pedaco });
      }
    }
    return { msgs, fora, extras, limite };
  }
  const tituloBotao = (nome) => { const a = Array.from((nome || "").replace(/\s+/g, " ").trim()); return a.length <= 20 ? a.join("") : a.slice(0, 19).join("").trimEnd() + "…"; };

  function renderListaBotoes(s, i) {
    const pl = planoLista(s);
    return `
      <div class="carrossel-edit">
        <details class="colar"><summary>📋 Colar uma lista pronta</summary>
          <textarea class="campo" rows="6" data-colar="${i}" placeholder="BOLINHAS&#10;- Kit 24 bolinhas: https://...&#10;- Bolinhas peroladas: https://...&#10;&#10;GUIRLANDA E ENFEITES&#10;- Guirlanda 45cm: https://..."></textarea>
          <div class="ajuda">Linha sem link = nome do grupo. "Nome: link" = um botão. Link do WhatsApp vira um grupo próprio no começo.</div>
          <button type="button" class="btn pequeno" data-act="colar-lista" data-i="${i}">Transformar em botões</button>
        </details>
        <div class="pequeno" style="margin:10px 0">Vai em <b>${pl.msgs.length + pl.extras}</b> mensagem(ns) seguidas (máximo 5${pl.extras ? ", contando a abertura" + (pl.extras > 1 ? " e a final" : "") : ""}), com 1 segundo entre elas.</div>
        ${pl.fora.length ? `<div class="aviso alerta"><span class="ico">!</span><div><b>Não coube tudo em 5 mensagens. Ficaram de fora:</b> ${pl.fora.map((p) => esc(p.nome)).join(", ")}. Junte grupos (até 3 por mensagem) ou tire produtos.</div></div>` : ""}
        ${s.secoes.map((x, k) => `
          <div class="secao-edit">
            <label class="pequeno">Título da mensagem (o nome do grupo)</label>
            <div class="linha">
              <input class="campo" data-path="steps.${i}.secoes.${k}.titulo" value="${esc(x.titulo)}" placeholder="Ex.: 🎄 Bolinhas">
              ${s.secoes.length > 1 ? `<button type="button" class="btn fantasma pequeno perigo" data-act="secao-del" data-i="${i}" data-k="${k}" title="Apagar grupo">×</button>` : ""}
            </div>
            ${x.produtos.length > 3 ? `<div class="ajuda">Mais de 3 produtos: esse grupo vai em ${Math.ceil(x.produtos.length / 3)} mensagens.</div>` : ""}
            ${x.produtos.map((p, j) => `
              <div class="linha botao-lista">
                <input class="campo" data-path="steps.${i}.secoes.${k}.produtos.${j}.nome" value="${esc(p.nome)}" placeholder="Nome (vira o botão)" style="max-width:220px">
                ${contador(`steps.${i}.secoes.${k}.produtos.${j}.nome`)}
                <input class="campo" data-path="steps.${i}.secoes.${k}.produtos.${j}.link" value="${esc(p.link)}" placeholder="Link: https://...">
                ${j > 0 ? `<button type="button" class="btn fantasma pequeno" data-act="produto-sobe" data-i="${i}" data-k="${k}" data-p="${j}" title="Subir">↑</button>` : ""}
                <button type="button" class="btn fantasma pequeno perigo" data-act="produto-del" data-i="${i}" data-k="${k}" data-p="${j}" title="Apagar">×</button>
              </div>
              ${chars(p.nome) > 20 ? `<div class="ajuda">Vai aparecer: "${esc(tituloBotao(p.nome))}"</div>` : ""}`).join("")}
            <button type="button" class="btn pequeno" data-act="produto-add" data-i="${i}" data-k="${k}">+ Produto</button>
          </div>`).join("")}
        <button type="button" class="btn pequeno" data-act="secao-add" data-i="${i}">+ Grupo</button>
        <div class="ajuda">Cada grupo vira uma mensagem com o título e até 3 botões (um por produto). Texto do botão: até 20 caracteres; se passar, o painel encurta.</div>
        <label class="pequeno" style="display:block;margin-top:12px">Mensagem final (opcional, leva os botões abaixo)</label>
        <textarea class="campo" rows="2" data-path="steps.${i}.rodape" data-checalink placeholder="Mais links 👇">${esc(s.rodape || "")}</textarea>
      </div>`;
  }

  // ------------------------------------------------------------------
  // Muitos links? Carrossel / Várias mensagens / Um botão só (lista)
  // ------------------------------------------------------------------
  const modoLinks = (s) => (s.pagina ? "pagina" : s.secoes?.length ? (s.formato === "botoes" ? "botoes" : "carrossel") : "");
  const MODOS_LINKS = [["carrossel", "Carrossel"], ["botoes", "Várias mensagens"], ["pagina", "Um botão só"]];

  function seletorLinks(s, i) {
    const m = modoLinks(s);
    return `
      <div class="varios-links">
        <span class="rotulo">Muitos links? Escolha como mandar</span>
        <div class="segmentos pilulas" role="group" aria-label="Como mandar vários links">
          ${MODOS_LINKS.map(([v, r]) => `<button type="button" class="${m === v ? "ativo" : ""}" aria-pressed="${m === v}" data-act="links-modo" data-modo="${v}" data-i="${i}">${r}</button>`).join("")}
        </div>
        ${m ? `<button type="button" class="btn fantasma pequeno" data-act="links-modo" data-modo="" data-i="${i}">Voltar pro normal</button>` : ""}
      </div>
      ${m ? "" : `<div class="ajuda">Carrossel = cartões com foto. Várias mensagens = até 5 mensagens seguidas com 3 botões cada. Um botão só = 1 mensagem com o botão que abre a sua lista de produtos (menu Listas). Sem escolher, a mensagem vai normal.</div>`}
      ${m === "pagina" ? renderPagina(s, i) : m ? renderCarrossel(s, i) : ""}`;
  }

  async function mudarModoLinks(i, novo) {
    const s = E.steps[i];
    if (novo === modoLinks(s)) return;
    const temProdutos = (s.secoes || []).some((x) => x.produtos.some((p) => p.nome.trim() || p.link.trim()));
    if ((novo === "" || novo === "pagina") && temProdutos &&
      !(await A.confirmar(novo ? "Trocar pra Um botão só?" : "Voltar pro normal?", "Os produtos desta mensagem saem dela. Se quiser guardar, coloque-os numa lista no menu Listas.", { sim: "Trocar", perigo: true }))) return;
    if (novo === "pagina") {
      s.secoes = [];
      s.pagina = { slug: listas?.length === 1 ? listas[0].slug : "", titulo: TITULO_LISTA };
      if (!s.message.trim()) s.message = "Separei tudo numa lista com foto e link de cada um 👇";
      if (s.buttons.filter((b) => b.kind !== "end").length > 2) A.toast("Com a lista, cabem só mais 2 botões nesta mensagem.");
    } else if (novo === "") {
      s.secoes = []; s.pagina = null;
    } else {
      s.pagina = null;
      if (!s.secoes?.length) {
        s.secoes = [{ titulo: "", produtos: [{ nome: "", detalhe: "", foto: "", link: "" }] }];
        if (!s.message.trim()) s.message = "Separei tudo aqui pra você 👇";
      }
      s.formato = novo;
    }
  }

  function opcoesListas(sel) {
    if (listas === null) return `<option value="">Carregando listas...</option>`;
    const achou = !sel || listas.some((l) => l.slug === sel);
    return `<option value="">Escolha a lista...</option>` +
      (achou ? "" : `<option value="${esc(sel)}" selected>${esc(sel)} (não encontrada)</option>`) +
      listas.map((l) => `<option value="${esc(l.slug)}" ${l.slug === sel ? "selected" : ""}>${esc(l.titulo || l.slug)}</option>`).join("");
  }

  function renderPagina(s, i) {
    const p = s.pagina;
    return `
      <div class="carrossel-edit">
        <label class="pequeno">Lista de produtos que o botão abre</label>
        <div class="linha">
          <select class="campo" data-pagina="${i}" aria-label="Lista de produtos">${opcoesListas(p.slug)}</select>
          <button type="button" class="btn fantasma pequeno" data-act="listas-recarregar" data-i="${i}" title="Atualizar as listas">↻</button>
        </div>
        ${listas && !listas.length ? `<div class="aviso amarelo" style="margin-top:8px"><span class="ico">!</span><div>Você ainda não tem nenhuma lista. Crie uma no menu <b>Listas</b> e depois toque em ↻.</div></div>` : ""}
        <div class="ajuda">${p.slug ? `O botão abre: ${esc(urlLista(p.slug))}. ` : ""}<a href="#/listas" target="_blank" rel="noopener">Criar ou editar listas</a> (abre em outra aba).</div>
        <label class="pequeno" style="display:block;margin-top:10px">Texto do botão ${contador(`steps.${i}.pagina.titulo`)}</label>
        <input class="campo" data-path="steps.${i}.pagina.titulo" value="${esc(p.titulo)}" placeholder="${TITULO_LISTA}">
        <div class="ajuda">Vai 1 mensagem só: o texto acima e este botão. Pra mudar os produtos, edite a lista no menu Listas: a automação continua igual.</div>
      </div>`;
  }

  function renderCarrossel(s, i) {
    if (s.formato === "botoes") return renderListaBotoes(s, i);
    const total = s.secoes.reduce((t, x) => t + x.produtos.length, 0);
    const carrosseis = s.secoes.reduce((t, x) => t + Math.max(1, Math.ceil(x.produtos.length / MAX_CARTOES)), 0);
    const semFoto = s.secoes.flatMap((x) => x.produtos).filter((p) => p.link.trim() && !p.foto.trim()).length;
    return `
      <div class="carrossel-edit">
        <details class="colar"><summary>📋 Colar uma lista pronta</summary>
          <textarea class="campo" rows="6" data-colar="${i}" placeholder="ÁRVORE E ENFEITES&#10;Árvore de Natal: https://...&#10;Pisca pisca (peguei branco quente): https://...&#10;&#10;GUIRLANDA&#10;Guirlanda 45cm: https://..."></textarea>
          <div class="ajuda">Linha sem link = nome da seção. "Nome (detalhe): link" = um produto. O que está entre parênteses vira o detalhe do cartão. Link de grupo do WhatsApp vira botão no final.</div>
          <button type="button" class="btn pequeno" data-act="colar-lista" data-i="${i}">Transformar em cartões</button>
        </details>
        <div class="linha" style="margin:10px 0;flex-wrap:wrap">
          <span class="pequeno"><b>${total}</b> produto(s), <b>${carrosseis}</b> carrossel(éis) de até 10 cartões${semFoto ? `, <b>${semFoto}</b> sem foto` : ""}.</span>
          ${semFoto ? `<button type="button" class="btn pequeno" data-act="fotos-buscar" data-i="${i}">📷 Buscar fotos</button>` : ""}
        </div>
        ${s.secoes.map((x, k) => `
          <div class="secao-edit">
            <div class="linha">
              <input class="campo" data-path="steps.${i}.secoes.${k}.titulo" value="${esc(x.titulo)}" placeholder="Nome da seção (ex.: Bolinhas e flocos)">
              ${s.secoes.length > 1 ? `<button type="button" class="btn fantasma pequeno perigo" data-act="secao-del" data-i="${i}" data-k="${k}" title="Apagar seção">×</button>` : ""}
            </div>
            ${x.produtos.length > MAX_CARTOES ? `<div class="ajuda">Mais de 10 produtos: vai em ${Math.ceil(x.produtos.length / MAX_CARTOES)} carrosséis seguidos.</div>` : ""}
            ${x.produtos.map((p, j) => `
              <div class="produto-edit">
                <div class="produto-foto">${/^https:/i.test(p.foto) ? `<img src="${esc(p.foto)}" alt="">` : "<span>sem foto</span>"}</div>
                <div class="produto-campos">
                  <div class="linha"><input class="campo" data-path="steps.${i}.secoes.${k}.produtos.${j}.nome" value="${esc(p.nome)}" placeholder="Nome do produto">${contador(`steps.${i}.secoes.${k}.produtos.${j}.nome`, 80)}</div>
                  <div class="linha"><input class="campo" data-path="steps.${i}.secoes.${k}.produtos.${j}.detalhe" value="${esc(p.detalhe)}" placeholder="Detalhe curto (opcional). Vazio = nome da loja">${contador(`steps.${i}.secoes.${k}.produtos.${j}.detalhe`, 80)}</div>
                  <input class="campo" data-path="steps.${i}.secoes.${k}.produtos.${j}.link" value="${esc(p.link)}" placeholder="Link do produto: https://...">
                  <div class="linha"><input class="campo" data-path="steps.${i}.secoes.${k}.produtos.${j}.foto" value="${esc(p.foto)}" placeholder="Link da foto: https://... (opcional)">
                    <button type="button" class="btn fantasma pequeno" data-act="foto-biblioteca" data-i="${i}" data-k="${k}" data-p="${j}" title="Escolher foto da biblioteca">📷</button></div>
                </div>
                <div class="produto-acoes">
                  ${j > 0 ? `<button type="button" class="btn fantasma pequeno" data-act="produto-sobe" data-i="${i}" data-k="${k}" data-p="${j}" title="Subir">↑</button>` : ""}
                  <button type="button" class="btn fantasma pequeno perigo" data-act="produto-del" data-i="${i}" data-k="${k}" data-p="${j}" title="Apagar produto">×</button>
                </div>
              </div>`).join("")}
            <button type="button" class="btn pequeno" data-act="produto-add" data-i="${i}" data-k="${k}">+ Produto</button>
          </div>`).join("")}
        <button type="button" class="btn pequeno" data-act="secao-add" data-i="${i}">+ Seção (outro carrossel)</button>
        <div class="ajuda">Cada cartão: foto, nome (até 80), detalhe (até 80) e o botão "Comprar 🛒" com o link. No máximo 10 cartões por carrossel; seção maior vira 2 carrosséis seguidos. Com mais de uma seção, o nome da seção chega antes de cada carrossel.</div>
        <label class="pequeno" style="display:block;margin-top:12px">Mensagem final (leva os botões abaixo, ex.: grupo de promos)</label>
        <textarea class="campo" rows="2" data-path="steps.${i}.rodape" data-checalink placeholder="Entra no nosso grupo de promos 👇">${esc(s.rodape || "")}</textarea>
      </div>`;
  }

  // ------------------------------------------------------------------
  // Posts e arquivos
  // ------------------------------------------------------------------
  async function carregarPosts(forcar) {
    if (postsCache && !forcar) return;
    if (!A.sb) { postsCache = { erro: "local" }; renderForm(); return; }
    postsCache = { carregando: true };
    renderForm();
    const r = await A.chamarFuncao("ig-media");
    postsCache = r && r.conectado ? { posts: r.posts || [] } : { erro: r?.erro || "Não deu pra ler os posts." };
    if (raiz) renderForm();
    buscarEscolhidos();
  }

  // Posts escolhidos que não estão entre os 30 mais recentes (ex.: post antigo): busca um por um
  const jaPedidos = new Set();
  const naoAchados = new Set(); // escolhidos que o Instagram não devolveu (post apagado?)
  async function buscarEscolhidos() {
    if (!postsCache?.posts || !E) return;
    const tem = new Set(postsCache.posts.map((p) => p.id));
    const faltam = E.media_ids.filter((id) => !tem.has(id) && !jaPedidos.has(id));
    if (!faltam.length) return;
    faltam.forEach((id) => jaPedidos.add(id));
    const r = await A.chamarFuncao("ig-media", { ids: faltam });
    const veio = new Set((r?.posts || []).map((p) => p.id));
    faltam.filter((id) => !veio.has(id)).forEach((id) => naoAchados.add(id));
    if (!postsCache?.posts) return;
    if (!r?.posts?.length) { if (raiz) renderForm(); return; }
    const ja = new Set(postsCache.posts.map((p) => p.id));
    postsCache.posts.push(...r.posts.filter((p) => !ja.has(p.id)));
    if (raiz) renderForm();
  }

  async function escolherArquivos() {
    const r = await A.abrirBiblioteca(E.assets);
    if (!r) return;
    E.assets = r.ids;
    r.itens.forEach((a) => (nomesArq[a.id] = a));
    marcarSujo(); renderForm(); renderPrevia();
  }

  // ------------------------------------------------------------------
  // Salvar e testar
  // ------------------------------------------------------------------
  async function salvar() {
    const problemas = validar(E);
    if (problemas.length) {
      await A.alerta("Falta pouco", `<ul style="padding-left:18px;margin:0">${problemas.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`);
      return;
    }
    if (!A.sb) {
      await A.alerta("Ainda não dá pra salvar", A.MODO_LOCAL
        ? "Você está no modo de teste local: o editor e a prévia funcionam, mas nada é gravado. Pra salvar de verdade, configure o Supabase e coloque o painel no ar (veja o LEIA-ME)."
        : "O Supabase ainda não está configurado. Preencha o js/config.js (veja o LEIA-ME).");
      return;
    }
    const btn = raiz.querySelector('[data-act="salvar"]');
    btn.disabled = true; btn.textContent = "Salvando...";
    try {
      // Lê o flow ATUAL do banco pra juntar (nunca apaga o que o editor não mostra)
      let flowAntigo = E._flow;
      if (E.id) {
        const { data } = await A.sb.from("ig_automations").select("flow").eq("id", E.id).maybeSingle();
        if (data) flowAntigo = data.flow;
      }
      const flow = juntarFlow(flowAntigo, montarFlow(E));
      const linha = montarLinha(E, flow);
      const q = E.id
        ? A.sb.from("ig_automations").update(linha).eq("id", E.id).select().single()
        : A.sb.from("ig_automations").insert(linha).select().single();
      const { data, error } = await q;
      if (error) throw error;
      original = data;
      E.id = data.id;
      E._flow = data.flow;
      sujo = false;
      A.toast("Automação salva ✓");
    } catch (e) {
      A.alerta("Não deu pra salvar", esc(e.message || String(e)));
    } finally {
      if (raiz) { btn.disabled = false; btn.textContent = "Salvar"; }
    }
  }

  async function mandarTeste() {
    if (!A.sb) {
      return A.alerta("Mandar teste", "O teste manda a Mensagem 1 de verdade pra sua conta de teste, então só funciona com o Supabase e o Instagram ligados (veja o LEIA-ME).");
    }
    if (!E.id || sujo) return A.alerta("Salve antes", "Salve a automação antes de mandar o teste: o teste usa a versão salva.");
    const ok = await A.confirmar("Mandar teste", "Vou mandar a Mensagem 1 pra conta de teste (o primeiro id de TEST_IG_ACCOUNTS). Só funciona se essa conta mandou algo no seu direct nas últimas 24h.", { sim: "Mandar agora" });
    if (!ok) return;
    const r = await A.chamarFuncao("ig-test-send", { automation_id: E.id });
    if (r.ok) A.toast("Teste enviado ✓ Confira o direct da conta de teste.");
    else A.alerta("O teste não saiu", esc(r.erro || "erro desconhecido"));
  }

  // ------------------------------------------------------------------
  // RENDER: formulário
  // ------------------------------------------------------------------
  const interruptor = (path, titulo, desc, { render = true, checked } = {}) => `
    <label class="interruptor"><input type="checkbox" data-path="${path}" ${render ? 'data-render="1"' : ""} ${(checked ?? getPath(path)) ? "checked" : ""}>
      <span class="trilho"></span><span class="txt"><b>${titulo}</b>${desc ? `<span>${desc}</span>` : ""}</span></label>`;

  const barraEmojis = (alvo) => `
    <div class="emojis">${EMOJIS.map((x) => `<button type="button" data-emoji="${x}" data-alvo="${alvo}" title="Inserir ${x}">${x}</button>`).join("")}
      <button type="button" class="inserir-nome" data-emoji="{nome}" data-alvo="${alvo}" title="Troca pelo primeiro nome de quem recebe">Inserir nome</button></div>`;

  const contador = (path, max = 20) => {
    const n = chars(getPath(path));
    return `<span class="contador ${n > max ? "estourou" : ""}" data-contador="${path}" data-max="${max}">${n}/${max}</span>`;
  };

  function renderForm() {
    const form = raiz && raiz.querySelector("#ed-form");
    if (!form) return;
    const scroll = form.scrollTop;
    const ativo = document.activeElement;
    const focoPath = ativo && ativo.dataset ? ativo.dataset.path : null;
    const focoPos = ativo && "selectionStart" in ativo ? ativo.selectionStart : null;
    const comentario = E.trigger_type === "comment";

    form.innerHTML = `
      ${A.MODO_LOCAL ? `<div class="bloco"><div class="faixa-local" style="margin:0">Modo de teste local: monte à vontade e veja a prévia. Salvar de verdade só depois de configurar o Supabase.</div></div>` : ""}

      <section class="bloco cartao">
        <div class="bloco-titulo"><span class="num">1</span><div><h2>O gatilho</h2><p class="sub">O que faz a DM disparar.</p></div></div>

        <div class="grupo"><span class="rotulo">Onde dispara</span>
          <div class="segmentos">
            ${[["comment", "Comentário em post"], ["story_reply", "Resposta de story"], ["dm", "Mensagem no direct"]].map(([v, t]) =>
              `<button type="button" class="${E.trigger_type === v ? "ativo" : ""}" data-act="set" data-path="trigger_type" data-val="${v}">${t}</button>`).join("")}
          </div>
        </div>

        <div class="grupo"><label for="tag-input">Palavras que ativam</label>
          <div class="tags ${comentario && E.match_any ? "desligado" : ""}" onclick="this.querySelector('input').focus()">
            ${E.keywords.map((k, i) => `<span class="tag">${esc(k)}<button type="button" data-act="tag-del" data-i="${i}" aria-label="Remover ${esc(k)}">×</button></span>`).join("")}
            <input id="tag-input" placeholder="${E.keywords.length ? "" : "Digite uma palavra e aperte Enter"}">
          </div>
          <div class="ajuda">${comentario
            ? 'Não diferencia acento nem maiúscula: "Eu quero" = "eu quero", "edição" = "edicao".'
            : 'Aqui a regra é mais rígida: só dispara quando a pessoa PEDE a palavra (ex: "aula", "quero a aula", "me manda a aula pfv"). Conversa como "amei a aula de ontem" não dispara: fica pra você responder.'}</div>
        </div>

        ${comentario ? `
          <div class="grupo">${interruptor("match_any", "Qualquer palavra ativa", "Qualquer comentário no post dispara, ignorando as palavras.")}</div>

          <div class="grupo">${interruptor("pending_next", "Esperar o próximo post", "Deixa tudo pronto antes de postar: a automação gruda sozinha no primeiro post NOVO.")}
            ${E.pending_next ? `
              <div class="grade c2" style="margin-top:10px">
                <div><label class="pequeno">Palavra que a legenda precisa ter (opcional)</label><input class="campo" data-path="pending_caption" value="${esc(E.pending_caption)}" placeholder="ex: aula"></div>
                <div><label class="pequeno">Validade (dias)</label><input class="campo" type="number" min="1" max="30" data-path="pending_days" value="${E.pending_days}"></div>
              </div>
              <div class="ajuda">Armada e sem post grudado nunca vale pra posts antigos.</div>` : ""}
          </div>

          ${!E.pending_next ? `
          <div class="grupo"><span class="rotulo">Em quais posts</span>${renderPosts()}</div>` : ""}

          <div class="grupo">${interruptor("bio_mode", "Modo link na bio", 'Só responde no comentário (ex: "o link tá na bio 💛"), sem mandar DM. Zero risco de bloqueio de DM.')}</div>

          <div class="grupo"><label>Resposta no comentário</label>
            ${E.public_replies.map((r, i) => `
              <div class="linha" style="margin-bottom:6px">
                <input class="campo" data-path="public_replies.${i}" value="${esc(r)}" placeholder="${E.bio_mode ? "o link tá na bio 💛" : "te chamei no direct 💌"}">
                ${E.public_replies.length > 1 ? `<button type="button" class="btn fantasma pequeno" data-act="lista-del" data-path="public_replies" data-i="${i}" title="Remover">×</button>` : ""}
              </div>`).join("")}
            <button type="button" class="btn pequeno" data-act="lista-add" data-path="public_replies">+ Adicionar variação</button>
            <div class="ajuda">O sistema alterna entre as variações. Use pelo menos 3: a mesma frase repetida em todo comentário parece robô pro Instagram. ${E.bio_mode ? "" : "Só responde aqui depois que a DM saiu (ou ficou garantida na fila)."}</div>
          </div>
          ${E.bio_mode ? "" : `
          <div class="grupo">${interruptor("fallback_on", "Se a DM não chegar", "Responde no comentário pedindo um oi quando o Instagram recusa a DM (conta que não aceita mensagens) ou quando a pessoa comenta que não chegou (\"não chegou\", \"não recebi\", \"cadê\"). Quando ela chamar no direct, em até 7 dias, recebe esta automação.")}
            ${E.fallback_on ? `<textarea class="campo" rows="3" style="margin-top:10px" data-path="fallback_reply">${esc(E.fallback_reply)}</textarea>
            <div class="ajuda">No máximo 1 vez por pessoa a cada 7 dias.</div>` : ""}
          </div>`}` : ""}
      </section>

      <section class="bloco cartao">
        <div class="bloco-titulo"><span class="num">2</span><div><h2>A resposta</h2><p class="sub">O que a pessoa recebe na DM.</p></div></div>
        ${comentario && E.bio_mode ? `<div class="aviso info"><span class="ico">i</span><div>No modo link na bio ninguém recebe DM: só a resposta no comentário (acima). Desligue o modo pra montar a conversa.</div></div>` : renderResposta()}
      </section>`;

    form.scrollTop = scroll;
    if (focoPath) {
      const novo = form.querySelector(`[data-path="${CSS.escape(focoPath)}"]`) || raiz.querySelector(`[data-path="${CSS.escape(focoPath)}"]`);
      if (novo && novo !== document.activeElement) {
        novo.focus();
        if (focoPos !== null && "setSelectionRange" in novo && novo.type !== "checkbox" && novo.type !== "number") { try { novo.setSelectionRange(focoPos, focoPos); } catch { /* ok */ } }
      }
    } else if (ativo && ativo.id === "tag-input") {
      form.querySelector("#tag-input")?.focus();
    }
    if (comentario && !E.pending_next && !postsCache) carregarPosts();
  }

  function renderPosts() {
    if (!postsCache || postsCache.carregando) return `<p class="pequeno">Carregando posts...</p>`;
    if (postsCache.erro) {
      return `<div class="aviso dica"><span class="ico">i</span><div>${postsCache.erro === "local"
        ? "Conecte seu Instagram pra escolher os posts. Sem escolher nada, a automação vale pra todos os posts."
        : "Não deu pra listar os posts agora (" + esc(postsCache.erro) + "). Sem escolher nada, vale pra todos."}
        ${postsCache.erro !== "local" ? ' <button type="button" class="btn pequeno" data-act="posts-carregar">Tentar de novo</button>' : ""}</div></div>`;
    }
    if (!postsCache.posts.length) return `<p class="pequeno">Nenhum post encontrado. Vazio = vale pra todos os posts.</p>`;
    // os que já vinham escolhidos ao abrir ficam primeiro (ordem fixa: clicar não faz o post pular)
    const ordem = (p) => { const i = topoPosts.indexOf(p.id); return i < 0 ? Infinity : i; };
    const lista = postsCache.posts.map((p, i) => [p, i]).sort((a, b) => ordem(a[0]) - ordem(b[0]) || a[1] - b[1]).map((x) => x[0]);
    const fora = E.media_ids.filter((id) => !postsCache.posts.some((p) => p.id === id));
    const sumidos = fora.filter((id) => naoAchados.has(id)).length;
    const carregandoEscolhidos = fora.length > sumidos;
    return `
      ${E.media_ids.length ? `<div class="ajuda" style="margin:0 0 8px"><b>${E.media_ids.length} post(s) escolhido(s)</b>, aparecem primeiro, com borda azul.${carregandoEscolhidos ? " Buscando post antigo..." : ""}${sumidos ? ` ${sumidos} não foi encontrado no Instagram (post apagado ou arquivado?).` : ""}</div>` : ""}
      <div class="posts">${lista.map((p) => `
        <button type="button" class="post ${E.media_ids.includes(p.id) ? "ativo" : ""}" data-act="post" data-id="${esc(p.id)}" title="${esc(p.legenda)}">
          ${p.miniatura ? `<img src="${esc(p.miniatura)}" alt="" loading="lazy">` : ""}<span class="tipo">${esc(p.tipo)}</span></button>`).join("")}
      </div>
      ${E.media_ids.length ? "" : `<div class="ajuda">Nenhum escolhido = vale pra todos os posts.</div>`}`;
  }

  function renderResposta() {
    const comentario = E.trigger_type === "comment";
    return `
      <div class="grupo"><label>Sua mensagem <span class="pequeno">(Mensagem 1)</span></label>
        <textarea class="campo" data-path="message" data-checalink rows="4" placeholder="Oi, {nome}! Toca no botão que eu te mando 👇">${esc(E.message)}</textarea>
        ${barraEmojis("message")}
        <div class="ajuda">Escreva {nome} e o sistema troca pelo primeiro nome de quem recebe. Sem nome, some sozinho ("Prontinho, {nome}!" vira "Prontinho!").</div>
      </div>

      <div class="grupo"><span class="rotulo">Variações da mensagem (opcional)</span>
        ${E.message_variants.map((v, i) => `
          <div class="linha" style="margin-bottom:6px;align-items:flex-start">
            <textarea class="campo" rows="2" data-path="message_variants.${i}" data-checalink placeholder="Outra versão da Mensagem 1">${esc(v)}</textarea>
            <button type="button" class="btn fantasma pequeno" data-act="lista-del" data-path="message_variants" data-i="${i}" title="Remover">×</button>
          </div>`).join("")}
        <button type="button" class="btn pequeno" data-act="lista-add" data-path="message_variants">+ Adicionar variação</button>
        <div class="ajuda">Uma versão é sorteada a cada envio.</div>
      </div>

      <div class="grupo">${interruptor("has_button", "Botão na mensagem", "O botão fica colado no balão da mensagem.")}</div>

      ${E.has_button ? `
        <div class="grupo"><label>Texto do botão ${contador("button_title")}</label>
          <input class="campo" data-path="button_title" value="${esc(E.button_title)}" placeholder="Quero! 👉" ${E.follow_gate ? "disabled" : ""}>
          <div class="ajuda">${E.follow_gate ? 'Com "pedir pra seguir" ligado, o botão da Mensagem 1 vira "Já segui ✅".' : "Até 20 caracteres (o Instagram corta o resto). Nunca cole link aqui."}</div>
        </div>

        <div class="grupo"><span class="rotulo">O que o botão faz quando ela toca</span>
          <div class="escolhas">
            <button type="button" class="escolha ${E.action === "link" ? "ativo" : ""}" data-act="set" data-path="action" data-val="link"><b>🔗 Um link</b><span>Ao tocar, a pessoa vai pra um site.</span></button>
            <button type="button" class="escolha ${E.action === "conversa" ? "ativo" : ""}" data-act="set" data-path="action" data-val="conversa"><b>💬 Continua a conversa</b><span>Ao tocar, chega a próxima mensagem.</span></button>
          </div>
        </div>

        ${E.action === "link" ? `
          <div class="grupo"><label>Link completo</label>
            <textarea class="campo link" data-path="link_url" rows="3" placeholder="https://seusite.com/pagina">${esc(E.link_url)}</textarea>
            <div class="ajuda">Regra de ouro: o link vai NESSE campo, nunca no nome do botão. A pessoa vê só o nome bonito do botão.</div>
          </div>
          <div class="aviso dica"><span class="ico">i</span><div><b>Dica:</b> o padrão que mais funciona é Mensagem 1 curta + botão ("Quero! 👉") e o link ou o arquivo só depois do toque (escolha "Continua a conversa"). O toque abre a janela de 24h e mostra pro Instagram que a pessoa quis a conversa.</div></div>
          <div class="grupo varios-links-link"><span class="rotulo">Muitos links? Use uma lista de produtos (Um botão só)</span>
            <div class="linha">
              <select class="campo" data-lista-link aria-label="Usar uma lista como link">${opcoesListas(slugDaUrl(E.link_url))}</select>
              <button type="button" class="btn fantasma pequeno" data-act="listas-recarregar" title="Atualizar as listas">↻</button>
            </div>
            <div class="ajuda">Escolher uma lista coloca o link dela no campo acima. <a href="#/listas" target="_blank" rel="noopener">Criar ou editar listas</a> (abre em outra aba). Carrossel e Várias mensagens só vão depois do toque: pra eles, escolha "Continua a conversa".</div>
          </div>`
        : renderConstrutor()}
      ` : `<div class="aviso dica"><span class="ico">i</span><div>Sem botão, a pessoa recebe só o texto. Sem toque, a janela de 24h não abre (arquivo e próximas mensagens não podem ir).</div></div>`}

      <div class="grupo" style="margin-top:18px"><span class="rotulo">Anexar um arquivo (opcional)</span>
        ${E.assets.map((id) => `<span class="chip" style="display:inline-flex;gap:4px;align-items:center;margin:0 6px 6px 0">📎 ${esc(nomesArq[id]?.nome || "arquivo")}
          <button type="button" class="btn fantasma pequeno" style="height:20px;padding:0 4px" data-act="arquivo-del" data-id="${esc(id)}" title="Remover">×</button></span>`).join("")}
        <div><button type="button" class="btn pequeno" data-act="arquivos">Escolher da biblioteca</button></div>
        <div class="ajuda">PDF, áudio, foto ou vídeo. Regra do Instagram: arquivo só vai DEPOIS do toque no botão (nunca na primeira resposta ao comentário). O sistema já cuida disso.</div>
      </div>

      <div class="grupo">${interruptor("follow_gate", "Pedir pra seguir antes do link", 'A Mensagem 1 vai com o botão "Já segui ✅". No toque, o sistema confere se a pessoa segue de verdade.')}
        ${E.follow_gate ? `
          <div style="margin-top:10px">
            <label class="pequeno">Se ainda não segue, a resposta é:</label>
            <textarea class="campo" rows="2" data-path="follow_no_text">${esc(E.follow_no_text)}</textarea>
            ${E.action === "link" ? `<label class="pequeno" style="display:block;margin-top:8px">Se segue, chega o link com o texto:</label>
            <textarea class="campo" rows="2" data-path="link_step_text">${esc(E.link_step_text)}</textarea>` : ""}
            <div class="ajuda">Só o toque confere (texto solto nunca reenvia nada). No máximo 5 toques por pessoa. Se o Instagram não responder, o link é liberado (ninguém fica travado por erro do sistema). Quem já seguia quando comentou vai direto pro link.</div>
          </div>` : ""}
      </div>

      ${comentario ? `
      <div class="grupo">${interruptor("repeat_on", "Se comentar de novo", "Recado curto pra quem JÁ recebeu o link e comentou outra vez, em vez de repetir a conversa.")}
        ${E.repeat_on ? `
          <div style="margin-top:10px">
            <textarea class="campo" rows="2" data-path="repeat_message" data-checalink>${esc(E.repeat_message)}</textarea>
            <div class="grade c2" style="margin-top:8px">
              <div><label class="pequeno">Texto do botão ${contador("repeat_title")}</label><input class="campo" data-path="repeat_title" value="${esc(E.repeat_title)}"></div>
              <div><label class="pequeno">Link do botão</label><input class="campo" data-path="repeat_url" value="${esc(E.repeat_url)}" placeholder="${esc(E.link_url || "https://...")}"></div>
            </div>
            <div class="ajuda">Vazio = usa o mesmo link da automação.</div>
          </div>` : ""}
      </div>` : ""}`;
  }

  /** O construtor de sequência (mini-chat). */
  function renderConstrutor() {
    const opcoesDestino = (atualId, selecionado) => {
      const outras = E.steps.map((s, k) => ({ id: s.id, nome: `Mensagem ${k + 2}` })).filter((o) => String(o.id) !== String(atualId));
      return `<option value="" ${selecionado == null || selecionado === "" ? "selected" : ""}>Escolha a mensagem...</option>` +
        outras.map((o) => `<option value="${o.id}" ${String(o.id) === String(selecionado) ? "selected" : ""}>${o.nome}</option>`).join("") +
        `<option value="__nova">+ Nova mensagem</option>`;
    };

    const ref = `
      <div class="passo referencia">
        <div class="passo-topo"><span class="rotulo">Mensagem 1 (referência)</span><span class="pequeno">Edite lá em cima</span></div>
        <div style="white-space:pre-wrap">${esc(E.message) || '<span class="muted">(vazia)</span>'}</div>
        <div class="chips"><span class="chip">Botão: ${esc(E.follow_gate ? "Já segui ✅" : E.button_title || "(sem nome)")}</span>
          <span class="chip">${E.steps.length ? "leva pra Mensagem 2" : "falta a Mensagem 2"}</span></div>
      </div>`;

    const passos = E.steps.map((s, i) => `
      <div class="passo">
        <div class="passo-topo"><span class="rotulo">Mensagem ${i + 2}</span>
          <button type="button" class="btn fantasma pequeno perigo" data-act="passo-del" data-i="${i}">Apagar</button></div>
        ${s.secoes?.length ? `<label class="pequeno">Mensagem curta antes do carrossel</label>` : ""}
        <textarea class="campo" rows="${s.secoes?.length ? 2 : 3}" data-path="steps.${i}.message" data-checalink placeholder="${s.secoes?.length ? "Separei tudo aqui pra você 🎄" : "O que chega depois do toque"}">${esc(s.message)}</textarea>
        ${barraEmojis(`steps.${i}.message`)}
        ${seletorLinks(s, i)}

        ${s.buttons.map((b, j) => `
          <div class="botao-edit">
            <div class="linha">
              <input class="campo" data-path="steps.${i}.buttons.${j}.title" value="${esc(b.title)}" placeholder="Nome do botão">
              <select class="campo" data-kind="${i}.${j}" aria-label="Destino do botão">
                <option value="next" ${b.kind === "next" ? "selected" : ""}>Ir pra outra mensagem</option>
                <option value="link" ${b.kind === "link" ? "selected" : ""}>Abrir um link</option>
                <option value="end" ${b.kind === "end" ? "selected" : ""}>Encerrar</option>
              </select>
              <button type="button" class="btn fantasma pequeno" data-act="botao-del" data-i="${i}" data-j="${j}" title="Remover botão">×</button>
            </div>
            <div>${contador(`steps.${i}.buttons.${j}.title`)}</div>
            ${b.kind === "next" ? `<select class="campo" data-next="${i}.${j}">${opcoesDestino(s.id, b.next)}</select>` : ""}
            ${b.kind === "link" ? `<textarea class="campo link" rows="2" data-path="steps.${i}.buttons.${j}.url" placeholder="Cole o link completo: https://...">${esc(b.url)}</textarea>` : ""}
            ${b.kind === "end" ? `<div class="fim-conversa">Fim da conversa: esse botão não aparece pra pessoa. A conversa acaba aqui.</div>` : ""}
          </div>`).join("")}
        <div class="linha" style="margin-top:10px;flex-wrap:wrap">
          <button type="button" class="btn pequeno" data-act="botao-add" data-i="${i}" ${s.buttons.length >= (s.pagina ? 2 : 3) ? "disabled" : ""}>+ Adicionar botão</button>
          ${s.buttons.length >= (s.pagina ? 2 : 3) ? `<span class="pequeno">Máximo de 3 botões por mensagem${s.pagina ? " (um é o da lista)" : ""}.</span>` : ""}
          ${!s.buttons.length && !s.pagina ? `<span class="pequeno">Sem botão: a conversa termina nesta mensagem.</span>` : ""}
        </div>
        <div class="linha" style="margin-top:10px;flex-wrap:wrap">
          <span class="pequeno">Depois desta mensagem, pedir:</span>
          <select class="campo" style="width:auto" data-collect="${i}">
            <option value="" ${!s.collect ? "selected" : ""}>nada</option>
            <option value="email" ${s.collect === "email" ? "selected" : ""}>e-mail</option>
            <option value="telefone" ${s.collect === "telefone" ? "selected" : ""}>telefone</option>
          </select>
          ${s.collect ? `<span class="pequeno">e depois ir pra</span><select class="campo" style="width:auto" data-collectnext="${i}">
            <option value="">encerrar</option>
            ${E.steps.filter((o) => o.id !== s.id).map((o) => `<option value="${o.id}" ${String(o.id) === String(s.collect_next) ? "selected" : ""}>Mensagem ${E.steps.indexOf(o) + 2}</option>`).join("")}
          </select>` : ""}
        </div>
      </div>`).join("");

    return `
      <div class="grupo"><span class="rotulo">A conversa depois do toque</span>
        ${ref}${passos}
        <button type="button" class="btn" data-act="passo-add">+ Adicionar mensagem</button>
        <div class="ajuda">Cada botão leva pra outra mensagem (ramifica a conversa), abre um link, ou encerra.</div>
      </div>`;
  }

  // ------------------------------------------------------------------
  // RENDER: prévia ao vivo (mockup de celular)
  // ------------------------------------------------------------------
  function bolha(passo) {
    if (passo.carrossel?.secoes?.length) return bolhaCarrossel(passo);
    if (passo.lista_botoes?.secoes?.length) return bolhaLista(passo);
    const texto = aplicaNome(passo.message || "", "Ana") || "(mensagem vazia)";
    // Botão sem destino (nem link nem próxima mensagem) NÃO aparece, igual não é enviado
    const botoes = (passo.buttons || []).filter((b) => (b.url && b.url.trim()) || b.check_follow || (b.next !== undefined && b.next !== null && b.next !== "")).slice(0, 3);
    let h = `<div class="balao-grupo ${botoes.length ? "com-botoes" : ""}"><div class="balao">${esc(texto)}</div>`;
    if (botoes.length) h += `<div class="botoes-anexados">${botoes.map((b) => `<div class="${b.url ? "lnk" : ""}">${esc(b.title || "Acessar")}</div>`).join("")}</div>`;
    h += `</div>`;
    for (const id of passo.assets || []) h += `<div class="anexo">📎 ${esc(nomesArq[id]?.nome || "arquivo anexado")}</div>`;
    return h;
  }

  function bolhaLista(passo) {
    let h = passo.message?.trim() ? `<div class="balao-grupo"><div class="balao">${esc(aplicaNome(passo.message, "Ana"))}</div></div>` : "";
    const finais = (passo.buttons || []).filter((b) => (b.url && b.url.trim()) || (b.next !== undefined && b.next !== null && b.next !== ""));
    const pl = planoLista({ message: passo.message || "", buttons: finais.map(() => ({ kind: "link" })), secoes: passo.lista_botoes.secoes.map((x) => ({ titulo: x.titulo, produtos: x.produtos.map((p) => ({ nome: p.nome || "", link: p.link || "" })) })) });
    for (const m of pl.msgs) h += bolha({ message: m.titulo, buttons: m.ps.map((p) => ({ title: tituloBotao(p.nome), url: p.link })) });
    if (finais.length) h += bolha({ message: passo.rodape || "Mais links 👇", buttons: finais });
    return h;
  }

  function bolhaCarrossel(passo) {
    let h = passo.message?.trim() ? `<div class="balao-grupo"><div class="balao">${esc(aplicaNome(passo.message, "Ana"))}</div></div>` : "";
    const secoes = passo.carrossel.secoes;
    const carrosseis = [];
    for (const s of secoes) {
      const ps = s.produtos.filter((p) => p.nome || p.link);
      for (let i = 0; i < ps.length; i += MAX_CARTOES) carrosseis.push({ titulo: s.titulo + (i ? ` (parte ${i / MAX_CARTOES + 1})` : ""), ps: ps.slice(i, i + MAX_CARTOES) });
    }
    for (const c of carrosseis) {
      if (carrosseis.length > 1 && c.titulo) h += `<div class="balao-grupo"><div class="balao">${esc(c.titulo)}</div></div>`;
      h += `<div class="cel-cartoes">${c.ps.map((p) => `
        <div class="cel-cartao">
          <div class="foto">${/^https:/i.test(p.foto) ? `<img src="${esc(p.foto)}" alt="">` : ""}</div>
          <b>${esc(Array.from(p.nome || "(sem nome)").slice(0, 80).join(""))}</b>
          <span>${esc(Array.from(p.detalhe || lojaDoLink(p.link)).slice(0, 80).join(""))}</span>
          <div class="cel-cartao-btn">Comprar 🛒</div>
        </div>`).join("")}</div>`;
    }
    const botoes = (passo.buttons || []).filter((b) => (b.url && b.url.trim()) || (b.next !== undefined && b.next !== null && b.next !== ""));
    if (botoes.length) h += bolha({ message: passo.rodape || "Mais links 👇", buttons: botoes });
    return h;
  }

  function renderPrevia() {
    const box = raiz && raiz.querySelector("#ed-previa");
    if (!box) return;
    const flow = montarFlow(E);
    const kw = E.keywords[0] || (E.match_any ? "amei 😍" : "quero");
    const resp = E.public_replies.find((s) => s.trim()) || "";
    let h = "";

    if (E.trigger_type === "comment") {
      h += `<div class="cel-coment"><b>pessoa_exemplo</b> ${esc(kw)}${resp ? `<div class="resp"><b>sua_conta</b> ${esc(resp)}</div>` : ""}</div>`;
    } else if (E.trigger_type === "story_reply") {
      h += `<div class="cel-sep">Respondeu ao seu story</div><div class="balao-eu">${esc(kw)}</div>`;
    } else {
      h += `<div class="balao-eu">${esc(kw)}</div>`;
    }

    if (E.trigger_type === "comment" && E.bio_mode) {
      h += `<div class="cel-sep">Modo link na bio: só a resposta no comentário, sem DM.</div>`;
    } else {
      if (E.trigger_type === "comment") h += `<div class="cel-sep">No direct</div>`;
      // Segue o caminho do primeiro botão que avança em cada mensagem
      let passo = flow.steps[0];
      const vistos = new Set();
      while (passo && vistos.size < 8) {
        vistos.add(String(passo.id));
        h += bolha(passo);
        const avanca = (passo.buttons || []).find((b) => b.check_follow || (b.next !== undefined && b.next !== null && b.next !== ""));
        if (!avanca) break;
        h += `<div class="balao-eu">${esc(avanca.title)}</div>`;
        const prox = avanca.check_follow ? avanca.check_follow.yes : avanca.next;
        passo = flow.steps.find((s) => String(s.id) === String(prox));
        if (!passo || vistos.has(String(passo.id))) break;
      }
    }

    box.innerHTML = `
      <div class="rotulo" style="margin-bottom:12px">Prévia ao vivo</div>
      <div class="celular">
        <div class="cel-topo"><div class="av"></div><div><b>sua_conta</b><span>Instagram</span></div></div>
        <div class="cel-chat">${h}</div>
        <div class="cel-rodape"><div>Mensagem...</div></div>
      </div>
      <p class="previa-legenda">A prévia segue o primeiro botão de cada mensagem. Botão aparece quando tem destino (um link ou a próxima mensagem). {nome} aparece como "Ana".</p>`;
    const chat = box.querySelector(".cel-chat");
    chat.scrollTop = chat.scrollHeight;
  }

  window.Editor = { abrir, fechar, aberto: () => !!raiz, _montarFlow: montarFlow, _validar: validar, _lerLista: lerLista, _estado: () => E };
})();
