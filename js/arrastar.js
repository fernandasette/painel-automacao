// =====================================================================
// Arrastar cartões entre colunas (quadros kanban), no mouse e no dedo.
//  - mouse: clica e arrasta
//  - celular: segura o cartão um instante e arrasta (rolar continua normal)
// Um clique simples continua abrindo o cartão.
//
// Arrastar.ligar(quadro, {
//   item: "[data-card]",          // o que arrasta
//   coluna: "[data-col]",         // onde solta
//   ignorar: "button.mini",       // dentro do cartão, o que NÃO começa arraste
//   aoSoltar(item, coluna, antesDe) // antesDe = cartão que fica embaixo, ou null
// })
// =====================================================================
(function () {
  "use strict";

  function ligar(quadro, op) {
    if (!quadro || quadro.dataset.arrastar) return;
    quadro.dataset.arrastar = "1";
    let ini = null, ativo = null, timer = null, colAtual = null, rolar = null, ultimoXY = null;

    const limpar = () => {
      clearTimeout(timer); timer = null;
      cancelAnimationFrame(rolar); rolar = null;
      if (ativo) { ativo.fantasma.remove(); ativo.item.classList.remove("arrastando"); }
      quadro.querySelectorAll(".arr-sobre").forEach((c) => c.classList.remove("arr-sobre"));
      quadro.querySelectorAll(".arr-marca").forEach((m) => m.remove());
      document.body.classList.remove("arrastando-algo");
      ativo = null; ini = null; colAtual = null;
    };

    const comecar = (e) => {
      const item = ini.item, r = item.getBoundingClientRect();
      const fantasma = item.cloneNode(true);
      fantasma.classList.add("arr-fantasma");
      Object.assign(fantasma.style, { width: r.width + "px", left: r.left + "px", top: r.top + "px" });
      document.body.appendChild(fantasma);
      item.classList.add("arrastando");
      document.body.classList.add("arrastando-algo");
      ativo = { item, fantasma, dx: ini.x - r.left, dy: ini.y - r.top };
      if (navigator.vibrate && ini.toque) navigator.vibrate(12);
      mover(e.clientX, e.clientY);
      autoRolar();
    };

    const antesDe = (col, y) => {
      const cards = [...col.querySelectorAll(op.item)].filter((c) => c !== ativo.item);
      return cards.find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; }) || null;
    };

    function mover(x, y) {
      ultimoXY = [x, y];
      ativo.fantasma.style.left = x - ativo.dx + "px";
      ativo.fantasma.style.top = y - ativo.dy + "px";
      ativo.fantasma.style.visibility = "hidden";
      const sob = document.elementFromPoint(x, y);
      ativo.fantasma.style.visibility = "";
      const col = sob && sob.closest(op.coluna);
      if (col !== colAtual) {
        if (colAtual) colAtual.classList.remove("arr-sobre");
        colAtual = col && quadro.contains(col) ? col : null;
        if (colAtual) colAtual.classList.add("arr-sobre");
      }
      quadro.querySelectorAll(".arr-marca").forEach((m) => m.remove());
      if (colAtual) {
        const marca = document.createElement("div");
        marca.className = "arr-marca";
        const a = antesDe(colAtual, y);
        if (a) a.before(marca);
        else { const fim = colAtual.querySelector(op.fim || ".pg-add"); fim ? fim.before(marca) : colAtual.appendChild(marca); }
      }
    }

    // perto da borda: rola o quadro pro lado e a página pra cima/baixo
    function autoRolar() {
      rolar = requestAnimationFrame(() => {
        if (!ativo || !ultimoXY) return;
        const [x, y] = ultimoXY, r = quadro.getBoundingClientRect(), m = 48;
        let dx = 0, dy = 0;
        if (x < r.left + m) dx = -12; else if (x > r.right - m) dx = 12;
        if (y < 70) dy = -12; else if (y > innerHeight - 70) dy = 12;
        if (dx) quadro.scrollLeft += dx;
        if (dy) scrollBy(0, dy);
        if (dx || dy) mover(x, y);
        autoRolar();
      });
    }

    quadro.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const item = e.target.closest(op.item);
      if (!item || !quadro.contains(item) || (op.ignorar && e.target.closest(op.ignorar))) return;
      const toque = e.pointerType !== "mouse";
      ini = { item, x: e.clientX, y: e.clientY, toque, id: e.pointerId };
      // no dedo: segura um instante pra pegar o cartão (senão é rolagem)
      if (toque) timer = setTimeout(() => { if (ini) comecar({ clientX: ini.x, clientY: ini.y }); }, 320);
    });

    window.addEventListener("pointermove", (e) => {
      if (!ini || e.pointerId !== ini.id) return;
      if (ativo) { mover(e.clientX, e.clientY); return; }
      const dist = Math.hypot(e.clientX - ini.x, e.clientY - ini.y);
      if (ini.toque) { if (dist > 10) limpar(); return; }   // mexeu antes de segurar: é rolagem
      if (dist > 6) comecar(e);
    });

    // enquanto arrasta no dedo, a página não rola
    quadro.addEventListener("touchmove", (e) => { if (ativo) e.preventDefault(); }, { passive: false });
    quadro.addEventListener("contextmenu", (e) => { if (ativo || timer) e.preventDefault(); });

    const soltar = async (e) => {
      if (!ini || (e && e.pointerId !== ini.id)) return;
      if (!ativo) { limpar(); return; }
      const item = ativo.item, col = colAtual;
      const antes = col ? antesDe(col, ultimoXY[1]) : null;
      limpar();
      // o clique que vem depois de soltar não abre o cartão
      const engolir = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener("click", engolir, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", engolir, { capture: true }), 50);
      if (col) await op.aoSoltar(item, col, antes);
    };
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", (e) => { if (ini && e.pointerId === ini.id) limpar(); });
  }

  window.Arrastar = { ligar };
})();
