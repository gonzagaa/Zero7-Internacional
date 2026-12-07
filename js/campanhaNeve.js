/* =====================================================================
   NEVE da campanha — <canvas> leve atrás do conteúdo, configurada no objeto
   da campanha (js/campanha.js > neve.alvos):
     { sel, desktop, celular, tom: 'escuro' | 'claro', bokeh }
   - flocos de tamanhos e velocidades diferentes, caindo devagar, com um
     leve balanço; requestAnimationFrame só enquanto a área está na tela e a
     aba visível (IntersectionObserver + visibilitychange);
   - pointer-events: none, z-index abaixo do conteúdo (css do tema);
   - prefers-reduced-motion: sem neve (nem canvas é criado);
   - bokeh: luzinhas desfocadas (só CSS, css do tema) atrás do conteúdo.
   ===================================================================== */
(function () {
  'use strict';
  var C = window.Z7_CAMPANHA;
  if (!C || !C.ativa || !C.neve || !C.neve.alvos) return;
  var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var celular = window.matchMedia && matchMedia('(max-width: 767.98px)').matches;
  var DPR = Math.min(window.devicePixelRatio || 1, 2);

  function criar(alvo) {
    var box = document.querySelector(alvo.sel);
    if (!box) return;
    // depois da camada de fundo da área (fibra da tarja / imagem da seção)
    var ref = box.querySelector(':scope > .zbk__fibra, :scope > img.bgsection');
    var antes = ref ? ref.nextSibling : box.firstChild;
    if (alvo.bokeh) {
      var bk = document.createElement('div');
      bk.className = 'camp-bokeh';
      bk.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 7; i++) bk.appendChild(document.createElement('i'));
      box.insertBefore(bk, antes);
    }
    if (reduz) return;
    var cv = document.createElement('canvas');
    cv.className = 'camp-neve';
    cv.setAttribute('aria-hidden', 'true');
    box.insertBefore(cv, antes);
    box.classList.add('camp-neve-alvo');
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var n = celular ? alvo.celular : alvo.desktop, W = 0, H = 0, flocos = [];
    var claro = alvo.tom === 'claro';
    function novo(topo) {
      var r = 0.8 + Math.pow(Math.random(), 1.6) * 2.2;            // muitos pequenos, poucos grandes
      return { x: Math.random() * W, y: topo ? -r * 2 : Math.random() * H, r: r,
        vy: 10 + r * 9 + Math.random() * 8, fase: Math.random() * 6.28, amp: 6 + Math.random() * 14,
        a: 0.55 + Math.random() * 0.4 };
    }
    function medir() {
      var b = cv.getBoundingClientRect();
      W = Math.max(1, b.width); H = Math.max(1, b.height);
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (!flocos.length) for (var i = 0; i < n; i++) flocos.push(novo(false));
    }
    var visivel = false, raf = 0, t0 = 0;
    function quadro(t) {
      raf = 0;
      var dt = t0 ? Math.min(0.05, (t - t0) / 1000) : 0; t0 = t;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flocos.length; i++) {
        var f = flocos[i];
        f.y += f.vy * dt; f.fase += dt * 0.8;
        if (f.y - f.r > H) { flocos[i] = f = novo(true); }
        var x = f.x + Math.sin(f.fase) * f.amp;
        ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.2832);
        ctx.fillStyle = 'rgba(245,247,250,' + f.a.toFixed(2) + ')';
        ctx.fill();
        if (claro) { ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(120,135,155,' + (f.a * 0.55).toFixed(2) + ')'; ctx.stroke(); }
      }
      pedir();
    }
    function pedir() { if (!raf && visivel && !document.hidden) raf = requestAnimationFrame(quadro); }
    function parar() { if (raf) cancelAnimationFrame(raf); raf = 0; t0 = 0; }

    medir();
    if ('ResizeObserver' in window) new ResizeObserver(medir).observe(cv);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visivel = es[0].isIntersecting;
        if (visivel) pedir(); else parar();
      }).observe(box);
    } else { visivel = true; pedir(); }
    document.addEventListener('visibilitychange', function () { if (document.hidden) parar(); else pedir(); });
  }

  function init() { C.neve.alvos.forEach(criar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
