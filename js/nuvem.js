// =====================================================================
// Sincroniza com a nuvem (tabela painel_dados, sql/11) o que as páginas
// guardam no navegador: publis, banco de ideias, roteiros, a marca e a arrumação do Início. Assim o
// computador e o celular mostram a mesma coisa.
//
// Como funciona: toda vez que uma página grava uma dessas chaves no
// localStorage, a mudança sobe pra nuvem (1 s depois). Ao abrir o painel
// e ao voltar pra aba, baixa o que mudou em outro aparelho.
// Um aparelho que nunca sincronizou nunca apaga o que já está na nuvem.
//
// window.Nuvem = { iniciar(sb), estado() }
// =====================================================================
(function () {
  "use strict";

  const CHAVES = ["publis_v1", "ideias_v1", "roteiros_v1", "marca_v1", "inicio_layout_v1", "tom_v1"];
  const META = "nuvem_meta";
  const TABELA = "painel_dados";
  const gravarOrig = Storage.prototype.setItem;
  let sb = null, situacao = "parado", puxando = false;
  const pendentes = new Set();
  let timer = null;

  const lerMeta = () => { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch { return {}; } };
  const salvarMeta = (m) => gravarOrig.call(localStorage, META, JSON.stringify(m));

  // marca a chave como mudada sempre que alguma página grava nela
  Storage.prototype.setItem = function (k, v) {
    gravarOrig.call(this, k, v);
    if (this === localStorage && CHAVES.includes(k) && !puxando) {
      const m = lerMeta();
      m[k] = { ...(m[k] || {}), em: Date.now() };
      salvarMeta(m);
      agendarEnvio(k);
    }
  };

  function agendarEnvio(k) {
    if (!sb) return;
    pendentes.add(k);
    clearTimeout(timer);
    timer = setTimeout(enviar, 1000);
  }

  async function enviar() {
    if (!sb || situacao === "sem_tabela") return;
    const ks = [...pendentes]; pendentes.clear();
    const m = lerMeta();
    const linhas = ks.map((k) => {
      const bruto = localStorage.getItem(k);
      let valor; try { valor = JSON.parse(bruto); } catch { valor = bruto; }
      return { chave: k, valor, em: (m[k] && m[k].em) || Date.now(), atualizado_em: new Date().toISOString() };
    }).filter((l) => l.valor !== null && l.valor !== undefined);
    if (!linhas.length) return;
    const { error } = await sb.from(TABELA).upsert(linhas, { onConflict: "chave" });
    if (error) { falhou(error); ks.forEach((k) => pendentes.add(k)); return; }
    const m2 = lerMeta();
    linhas.forEach((l) => { m2[l.chave] = { ...(m2[l.chave] || {}), sync: l.em }; });
    salvarMeta(m2);
    situacao = "ok";
  }

  function falhou(error) {
    const semTabela = error && (error.code === "PGRST205" || error.code === "42P01" || /painel_dados/.test(error.message || ""));
    situacao = semTabela ? "sem_tabela" : "erro";
    console.warn("Nuvem:", semTabela ? "rode o sql/11_sincronizar.sql no Supabase" : error.message);
  }

  /** Baixa o que mudou em outro aparelho; sobe o que mudou aqui. Devolve true se algo local mudou. */
  async function puxar() {
    if (!sb) return false;
    const { data, error } = await sb.from(TABELA).select("chave, valor, em").in("chave", CHAVES);
    if (error) { falhou(error); return false; }
    situacao = "ok";
    const remoto = Object.fromEntries((data || []).map((r) => [r.chave, r]));
    const m = lerMeta();
    let mudou = false;
    for (const k of CHAVES) {
      const r = remoto[k], meta = m[k] || {};
      const local = localStorage.getItem(k);
      const sujo = (meta.em || 0) > (meta.sync || 0);
      let baixar = false, subir = false;
      if (!r) subir = local !== null;                          // primeira vez: sobe o que tem aqui
      else if (!meta.sync) baixar = true;                      // aparelho novo: a nuvem manda
      else if (Number(r.em) > meta.sync) baixar = !sujo || Number(r.em) >= (meta.em || 0); // mudou lá
      else subir = sujo;                                       // só mudou aqui
      if (baixar) {
        const novo = typeof r.valor === "string" ? r.valor : JSON.stringify(r.valor);
        if (novo !== local) {
          puxando = true;
          try { localStorage.setItem(k, novo); } finally { puxando = false; }
          mudou = true;
        }
        m[k] = { em: Number(r.em), sync: Number(r.em) };
      } else if (subir) {
        if (!meta.em) m[k] = { ...meta, em: Date.now() };
        pendentes.add(k);
      }
    }
    salvarMeta(m);
    if (pendentes.size) await enviar();
    return mudou;
  }

  async function puxarERedesenhar() {
    const mudou = await puxar();
    // redesenha a página aberta (se não tiver nenhuma janela aberta por cima)
    const usa = /^#\/(inicio|publis|producao|ideias|roteiros|tarefas|marca)\b/.test(location.hash);
    if (mudou && usa && !document.querySelector(".modal, [role=dialog]")) {
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
  }

  function iniciar(cliente) {
    if (!cliente || sb) return;
    sb = cliente;
    puxarERedesenhar();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") puxarERedesenhar(); });
  }

  window.Nuvem = { iniciar, estado: () => situacao };
})();
