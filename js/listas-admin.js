// =====================================================================
// listas-admin.js: a aba LISTAS do painel.
// Cada lista vira uma página pública de produtos (/lista/?endereco), aberta
// pelo botão "Ver a lista completa" da automação. Mudar a lista aqui muda a
// página na hora, sem mexer na automação.
//  - Esquerda: o formulário (grupos e produtos).
//  - Direita: a prévia ao vivo (a própria página pública dentro de um iframe).
// Precisa do sql/06_listas.sql rodado no Supabase.
// =====================================================================
(function () {
  "use strict";
  const A = () => window.App;
  const esc = (s) => A().esc(s);
  const ENDERECO_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
  const linkPublico = (slug) => new URL("lista/?" + slug, location.href.split("#")[0]).href;
  const normUrl = (u) => { u = String(u || "").trim(); if (!u) return ""; return /^https?:\/\//i.test(u) ? u : "https://" + u.replace(/^\/+/, ""); };
  const lojaDoLink = (u) => (/shopee|collshp/i.test(u) ? "Shopee" : /meli\.la|mercadoli[bv]re/i.test(u) ? "Mercado Livre" : /amazon|amzn/i.test(u) ? "Amazon" : "");
  const vazioProduto = () => ({ nome: "", detalhe: "", foto: "", link: "" });

  let raiz = null;
  let L = null;        // a lista em edição
  let novo = false;
  let sujo = false;
  let iframe = null;
  let timer = null;

  const total = () => L.secoes.reduce((t, s) => t + s.produtos.filter((p) => p.nome.trim() && p.link.trim()).length, 0);

  // ------------------------------------------------------------------
  // Tela 1: todas as listas
  // ------------------------------------------------------------------
  async function abrir(pag, slug) {
    raiz = pag;
    if (slug) return editar(slug);
    pag.innerHTML = `<p class="muted">Carregando listas...</p>`;
    const { data, error } = await A().sb.from("listas").select("slug,titulo,secoes,publicado,updated_at").order("updated_at", { ascending: false });
    if (error) {
      pag.innerHTML = `<div class="aviso vermelho"><span class="ico">!</span><div>Não deu pra abrir as listas: ${esc(error.message)}. Rode o arquivo sql/06_listas.sql no Supabase.</div></div>`;
      return;
    }
    const n = (l) => (l.secoes || []).reduce((t, s) => t + (s.produtos || []).length, 0);
    pag.innerHTML = `
      <div class="cabecalho">
        <div><span class="sobre">Automação</span><h1>Listas de <em>produtos</em></h1><p class="sub">Páginas com todos os produtos de um post. Na automação, use o modo "Um link" com o botão "Ver a lista completa" apontando pro link da lista.</p></div>
        <button class="btn primario" data-nova>+ Nova lista</button>
      </div>
      ${data.length ? `<div class="lista-auto">${data.map((l) => `
        <div class="cartao cartao-auto" data-slug="${esc(l.slug)}">
          <div>
            <div class="titulo"><span class="ponto ${l.publicado ? "verde" : "cinza"}"></span><h3 style="margin:0">${esc(l.titulo || l.slug)}</h3></div>
            <div class="chips"><span class="chip">${n(l)} produtos</span><span class="chip">${l.publicado ? "No ar" : "Fora do ar"}</span></div>
            <div class="pequeno" style="margin-top:6px;word-break:break-all">${esc(linkPublico(l.slug))}</div>
          </div>
          <div class="acoes-auto">
            <button class="btn pequeno" data-copiar="${esc(l.slug)}">Copiar link</button>
            <a class="btn pequeno" href="${esc(linkPublico(l.slug))}" target="_blank" rel="noopener">Abrir</a>
            <a class="btn pequeno primario" href="#/listas/${esc(l.slug)}">Editar</a>
          </div>
        </div>`).join("")}</div>`
        : `<div class="cartao vazio"><h2>Nenhuma lista ainda</h2><p>Crie uma lista quando um post tiver produtos demais pra caber no direct.</p></div>`}`;
    pag.querySelector("[data-nova]").addEventListener("click", criar);
    pag.querySelectorAll("[data-copiar]").forEach((b) => b.addEventListener("click", () => copiar(linkPublico(b.dataset.copiar))));
  }

  async function copiar(t) {
    try { await navigator.clipboard.writeText(t); A().toast("Link copiado"); }
    catch { A().alerta("Copie o link", esc(t)); }
  }

  async function criar() {
    let dados = null;
    const r = await A().modal(`
      <h2>Nova lista</h2>
      <div class="grupo" style="margin-top:14px"><label for="nl-titulo">Nome da lista</label><input class="campo" id="nl-titulo" placeholder="Ex.: Acessórios pro carro"></div>
      <div class="grupo"><label for="nl-slug">Endereço da página</label><input class="campo" id="nl-slug" placeholder="ex.: carro">
        <div class="pequeno" style="margin-top:4px">Só letras minúsculas, números e hífen. Vai ficar assim: ${esc(linkPublico("carro"))}</div></div>
      <div class="acoes"><button class="btn" data-acao="fim:nao">Cancelar</button><button class="btn primario" data-criar>Criar</button></div>`, {
      aoAbrir: (m, fechar) => {
        const t = m.querySelector("#nl-titulo"), s = m.querySelector("#nl-slug");
        t.addEventListener("input", () => { if (!s.dataset.mexeu) s.value = paraEndereco(t.value); });
        s.addEventListener("input", () => { s.dataset.mexeu = "1"; });
        m.querySelector("[data-criar]").addEventListener("click", () => {
          dados = { titulo: t.value.trim(), slug: paraEndereco(s.value) };
          fechar("sim");
        });
        t.focus();
      },
    });
    if (r !== "sim" || !dados) return;
    const r2 = dados;
    if (!ENDERECO_RE.test(r2.slug)) { A().toast("Escolha um endereço com pelo menos 2 letras ou números."); return; }
    const { data: existe } = await A().sb.from("listas").select("slug").eq("slug", r2.slug).maybeSingle();
    if (existe) { A().toast("Já existe uma lista com esse endereço."); return; }
    L = { slug: r2.slug, titulo: r2.titulo || "Meus produtos", intro: "Toque em Comprar pra abrir na loja.", aviso: "", publicado: true, secoes: [{ titulo: "", produtos: [vazioProduto()] }] };
    novo = true; sujo = true;
    location.hash = "#/listas/" + r2.slug;
  }

  const paraEndereco = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

  // ------------------------------------------------------------------
  // Tela 2: editar uma lista
  // ------------------------------------------------------------------
  async function editar(slug) {
    if (!(L && L.slug === slug && (novo || sujo))) {
      raiz.innerHTML = `<p class="muted">Carregando lista...</p>`;
      const { data, error } = await A().sb.from("listas").select("*").eq("slug", slug).maybeSingle();
      if (error || !data) { raiz.innerHTML = `<div class="cartao vazio"><h2>Lista não encontrada</h2><p><a href="#/listas">Voltar pras listas</a></p></div>`; return; }
      L = {
        slug: data.slug, titulo: data.titulo || "", intro: data.intro || "", aviso: data.aviso || "", publicado: !!data.publicado,
        secoes: (data.secoes || []).map((s) => ({ titulo: s.titulo || "", produtos: (s.produtos || []).map((p) => Object.assign(vazioProduto(), p)) })),
      };
      if (!L.secoes.length) L.secoes.push({ titulo: "", produtos: [vazioProduto()] });
      novo = false; sujo = false;
    }
    raiz.classList.add("larga");
    raiz.innerHTML = `
      <div class="cabecalho pf-cabecalho">
        <div><h1>${esc(L.titulo || L.slug)}</h1><p class="sub" style="word-break:break-all">Link da página: <b>${esc(linkPublico(L.slug))}</b>
          <button class="btn fantasma pequeno" data-act="copiar">Copiar</button></p></div>
        <div class="pf-topo-acoes">
          <label class="interruptor pf-publicar"><input type="checkbox" data-campo="publicado" ${L.publicado ? "checked" : ""}><span class="trilho"></span><span class="txt"><b>Página no ar</b></span></label>
          <a class="btn" href="#/listas">Voltar</a>
          <button class="btn primario" data-act="salvar">Salvar</button>
        </div>
      </div>
      <div class="pf-layout">
        <div class="pf-form" id="lf-form"></div>
        <div class="pf-previa">
          <div class="pf-previa-topo"><b>Prévia no celular</b><a class="btn pequeno" href="${esc(linkPublico(L.slug))}" target="_blank" rel="noopener">Abrir a página</a></div>
          <div class="pf-moldura celular"><iframe title="Prévia da lista" src="lista/?previa=1"></iframe></div>
        </div>
      </div>`;
    iframe = raiz.querySelector("iframe");
    iframe.addEventListener("load", previa);
    desenharForm();
    raiz.onclick = clique;
    raiz.oninput = digitou;
    raiz.onchange = (e) => { if (e.target.dataset.campo === "publicado") { L.publicado = e.target.checked; marcar(); } };
  }

  function desenharForm() {
    const f = raiz.querySelector("#lf-form");
    if (!f) return;
    const semFoto = L.secoes.flatMap((s) => s.produtos).filter((p) => p.link.trim() && !p.foto.trim()).length;
    f.innerHTML = `
      <div class="pf-sec" style="padding:16px">
        <div class="grupo"><label>Título da página</label><input class="campo" data-campo="titulo" value="${esc(L.titulo)}" placeholder="Ex.: Acessórios pro carro 🚘"></div>
        <div class="grupo"><label>Texto de abertura (opcional)</label><textarea class="campo" rows="2" data-campo="intro" placeholder="Ex.: Tudo o que eu uso no meu carro, num lugar só.">${esc(L.intro)}</textarea></div>
        <div class="grupo" style="margin-bottom:0"><label>Aviso no final (opcional)</label><textarea class="campo" rows="3" data-campo="aviso" placeholder="Ex.: Os links são para o modelo do meu carro...">${esc(L.aviso)}</textarea></div>
      </div>
      <div class="pf-sec carrossel-edit" style="padding:16px">
        <details class="colar"><summary>📋 Colar uma lista pronta (troca tudo de uma vez)</summary>
          <textarea class="campo" rows="7" id="lf-colar" placeholder="BOLINHAS&#10;Bolinha vermelha 6cm: https://...&#10;Bolinha dourada (kit com 12): https://...&#10;&#10;FLOCOS E SAIA&#10;Saia de árvore: https://..."></textarea>
          <div class="ajuda">Linha sem link = nome do grupo. "Nome (detalhe): link" = um produto. O que está entre parênteses vira o detalhe embaixo do nome.</div>
          <button type="button" class="btn pequeno" data-act="colar">Montar a lista</button>
        </details>
        <div class="linha" style="margin:10px 0;flex-wrap:wrap">
          <span class="pequeno"><b>${total()}</b> produto(s) em <b>${L.secoes.length}</b> grupo(s)${semFoto ? `, <b>${semFoto}</b> sem foto` : ""}.</span>
          ${semFoto ? `<button type="button" class="btn pequeno" data-act="fotos">📷 Buscar fotos</button>` : ""}
        </div>
        ${L.secoes.map((s, k) => `
          <div class="secao-edit">
            <div class="linha">
              <input class="campo" data-path="${k}.titulo" value="${esc(s.titulo)}" placeholder="Nome do grupo (ex.: Bolinhas)">
              ${k > 0 ? `<button type="button" class="btn fantasma pequeno" data-act="secao-sobe" data-k="${k}" title="Subir grupo">↑</button>` : ""}
              ${L.secoes.length > 1 ? `<button type="button" class="btn fantasma pequeno perigo" data-act="secao-del" data-k="${k}" title="Apagar grupo">×</button>` : ""}
            </div>
            ${s.produtos.map((p, j) => `
              <div class="produto-edit">
                <div class="produto-foto">${/^https:/i.test(p.foto) ? `<img src="${esc(p.foto)}" alt="" referrerpolicy="no-referrer">` : "<span>sem foto</span>"}</div>
                <div class="produto-campos">
                  <input class="campo" data-path="${k}.produtos.${j}.nome" value="${esc(p.nome)}" placeholder="Nome do produto">
                  <input class="campo" data-path="${k}.produtos.${j}.detalhe" value="${esc(p.detalhe)}" placeholder="Detalhe curto (opcional)">
                  <input class="campo" data-path="${k}.produtos.${j}.link" value="${esc(p.link)}" placeholder="Link do produto: https://...">
                  <div class="linha"><input class="campo" data-path="${k}.produtos.${j}.foto" value="${esc(p.foto)}" placeholder="Link da foto: https://... (opcional)">
                    <button type="button" class="btn fantasma pequeno" data-act="foto-biblioteca" data-k="${k}" data-p="${j}" title="Escolher foto da biblioteca">📷</button></div>
                </div>
                <div class="produto-acoes">
                  ${j > 0 ? `<button type="button" class="btn fantasma pequeno" data-act="produto-sobe" data-k="${k}" data-p="${j}" title="Subir">↑</button>` : ""}
                  <button type="button" class="btn fantasma pequeno perigo" data-act="produto-del" data-k="${k}" data-p="${j}" title="Apagar produto">×</button>
                </div>
              </div>`).join("")}
            <button type="button" class="btn pequeno" data-act="produto-add" data-k="${k}">+ Produto</button>
          </div>`).join("")}
        <button type="button" class="btn pequeno" data-act="secao-add">+ Grupo</button>
        <div class="ajuda">A página mostra a foto, o nome, o detalhe e o botão "Comprar 🛒" de cada produto. Sem foto aparece uma sacolinha 🛍️. Produto sem nome ou sem link não aparece.</div>
      </div>
      <button class="btn primario bloco" data-act="salvar" style="margin-bottom:20px">Salvar</button>`;
  }

  function marcar() { sujo = true; clearTimeout(timer); timer = setTimeout(previa, 250); }

  function previa() {
    if (!iframe || !iframe.contentWindow || !L) return;
    iframe.contentWindow.postMessage({ tipo: "lista", dados: limpa(true) }, location.origin);
  }

  /** a lista do jeito que vai pro banco: sem grupo vazio, links com https:// */
  function limpa(paraPrevia) {
    return {
      titulo: L.titulo.trim(), intro: L.intro.trim(), aviso: L.aviso.trim(),
      updated_at: paraPrevia ? new Date().toISOString() : undefined,
      secoes: L.secoes.map((s) => ({
        titulo: s.titulo.trim(),
        produtos: s.produtos.filter((p) => p.nome.trim() || p.link.trim())
          .map((p) => ({ nome: p.nome.trim(), detalhe: p.detalhe.trim(), foto: normUrl(p.foto), link: normUrl(p.link) })),
      })).filter((s) => s.produtos.length),
    };
  }

  function digitou(e) {
    const el = e.target;
    if (el.dataset.campo && el.dataset.campo !== "publicado") { L[el.dataset.campo] = el.value; marcar(); return; }
    if (el.dataset.path) {
      const [k, a, j, campo] = el.dataset.path.split(".");
      if (a === "titulo") L.secoes[k].titulo = el.value;
      else L.secoes[k].produtos[j][campo] = el.value;
      marcar();
    }
  }

  async function clique(e) {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const k = Number(b.dataset.k), j = Number(b.dataset.p);
    const acoes = {
      copiar: () => copiar(linkPublico(L.slug)),
      salvar: salvar,
      colar: colar,
      fotos: buscarFotos,
      "secao-add": () => L.secoes.push({ titulo: "", produtos: [vazioProduto()] }),
      "secao-del": async () => {
        if (L.secoes[k].produtos.some((p) => p.nome.trim() || p.link.trim()) &&
          !(await A().confirmar("Apagar grupo?", `O grupo "${L.secoes[k].titulo || "sem nome"}" e os produtos dele saem da lista.`, { sim: "Apagar", perigo: true }))) return false;
        L.secoes.splice(k, 1);
      },
      "secao-sobe": () => { const [x] = L.secoes.splice(k, 1); L.secoes.splice(k - 1, 0, x); },
      "produto-add": () => L.secoes[k].produtos.push(vazioProduto()),
      "produto-del": () => { L.secoes[k].produtos.splice(j, 1); if (!L.secoes[k].produtos.length) L.secoes[k].produtos.push(vazioProduto()); },
      "produto-sobe": () => { const ps = L.secoes[k].produtos; const [x] = ps.splice(j, 1); ps.splice(j - 1, 0, x); },
      "foto-biblioteca": async () => {
        const r = await A().abrirBiblioteca([]);
        const img = r?.itens?.find((a) => a.tipo === "image");
        if (!img) { if (r) A().toast("Escolha uma foto (imagem)."); return false; }
        L.secoes[k].produtos[j].foto = img.public_url;
      },
    };
    const f = acoes[b.dataset.act];
    if (!f) return;
    const r = await f();
    if (r === false || ["copiar", "salvar"].includes(b.dataset.act)) return;
    desenharForm(); marcar();
  }

  async function colar() {
    const texto = raiz.querySelector("#lf-colar")?.value || "";
    if (!window.Editor || !Editor._lerLista) return false;
    const { secoes, extras } = Editor._lerLista(texto);
    if (!secoes.length) { A().toast("Não achei produtos com link nessa lista."); return false; }
    if (total() && !(await A().confirmar("Trocar os produtos?", "Os produtos que já estão aqui serão substituídos pela lista colada.", { sim: "Trocar" }))) return false;
    L.secoes = secoes.map((s) => ({ titulo: s.titulo, produtos: s.produtos.map((p) => Object.assign(vazioProduto(), p)) }));
    for (const x of extras) L.secoes.unshift({ titulo: "📲 Grupo de promos", produtos: [{ nome: x.texto || "Entrar no grupo", detalhe: "", foto: "", link: x.url }] });
    A().toast(`${total()} produtos em ${L.secoes.length} grupos. Agora busque as fotos.`);
  }

  async function buscarFotos() {
    const ps = L.secoes.flatMap((s) => s.produtos).filter((p) => p.link.trim() && !p.foto.trim());
    if (!ps.length) { A().toast("Todos os produtos com link já têm foto."); return false; }
    A().toast("Buscando fotos...");
    const r = await A().chamarFuncao("ig-produto", { links: ps.map((p) => normUrl(p.link)) });
    if (!r || r.erro) { A().toast("Não deu pra buscar: " + (r?.erro || "erro")); return false; }
    let achou = 0;
    for (const p of ps) {
      const it = (r.itens || []).find((x) => x.link === normUrl(p.link));
      if (it?.foto) { p.foto = it.foto; achou++; }
    }
    const faltam = ps.length - achou;
    A().toast(`${achou} foto(s) encontrada(s).${faltam ? ` ${faltam} sem foto${ps.some((p) => lojaDoLink(p.link) === "Shopee") ? " (a Shopee não deixa buscar)" : ""}: cole o link da foto ou use a biblioteca 📷.` : ""}`);
  }

  async function salvar() {
    const d = limpa(false);
    const ruins = d.secoes.flatMap((s) => s.produtos).filter((p) => !p.nome || !/^https:\/\/\S+\.\S+/.test(p.link));
    if (ruins.length) { A().alerta("Falta pouco", `Confira ${ruins.length} produto(s): todo produto precisa de nome e de um link começando com https://.`); return; }
    if (!d.titulo) { A().alerta("Falta pouco", "Dê um título pra página."); return; }
    const { error } = await A().sb.from("listas").upsert({
      slug: L.slug, titulo: d.titulo, intro: d.intro, aviso: d.aviso, secoes: d.secoes, publicado: L.publicado, updated_at: new Date().toISOString(),
    });
    if (error) { A().toast("Não deu pra salvar: " + error.message); return; }
    sujo = false; novo = false;
    A().toast(L.publicado ? "Salvo! A página já mostra a lista nova." : "Salvo. A página está fora do ar.");
  }

  window.ListasAdmin = {
    abrir,
    sujo: () => sujo,
    descartar: () => { sujo = false; novo = false; L = null; },
  };
})();
