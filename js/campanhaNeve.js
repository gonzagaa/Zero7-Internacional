/* =====================================================================
   NEVE da campanha — <canvas> leve atrás do conteúdo, configurada no objeto
   da campanha (js/campanha.js > neve.alvos):
     { sel, desktop, celular, tom: 'escuro' | 'claro', bokeh, luzes, guirlanda }
   - flocos de tamanhos e velocidades diferentes, caindo devagar, com um
     leve balanço; requestAnimationFrame só enquanto a área está na tela e a
     aba visível (IntersectionObserver + visibilitychange);
   - pointer-events: none, z-index abaixo do conteúdo (css do tema);
   - prefers-reduced-motion: sem neve (nem canvas é criado);
   - bokeh: luzinhas desfocadas (só CSS, css do tema) atrás do conteúdo;
   - luzes: fio de luzinhas na base da área (bolinhas acendendo em sequência,
     só CSS/opacity);
   - guirlanda: guirlanda de pinheiro em SVG no topo da área, com bolas
     vermelhas e luzinhas piscando devagar (o espaço dela é reservado no CSS).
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
    if (alvo.luzes) {
      var lz = document.createElement('span');
      lz.className = 'natal-luzes';
      lz.setAttribute('aria-hidden', 'true');
      for (var k = 0; k < 3; k++) lz.appendChild(document.createElement('i'));
      box.insertBefore(lz, antes);
    }
    if (alvo.guirlanda) guirlanda(box, antes);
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
      var r = (claro ? 1.3 : 0.8) + Math.pow(Math.random(), 1.6) * (claro ? 2.6 : 2.2);   // muitos pequenos, poucos grandes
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
        if (claro) {                                  // fundo claro: sombra azulada para o floco aparecer
          ctx.beginPath(); ctx.arc(x + 0.6, f.y + 1, f.r + 0.7, 0, 6.2832);
          ctx.fillStyle = 'rgba(120,150,195,' + (f.a * 0.42).toFixed(2) + ')';
          ctx.fill();
        }
        ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.2832);
        ctx.fillStyle = 'rgba(255,255,255,' + (claro ? 1 : f.a).toFixed(2) + ')';
        ctx.fill();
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
        box.classList.toggle('is-fora', !visivel);
        if (visivel) pedir(); else parar();
      }).observe(box);
    } else { visivel = true; pedir(); }
    document.addEventListener('visibilitychange', function () { if (document.hidden) parar(); else pedir(); });
  }

  /* guirlanda: festões de pinheiro lado a lado na largura da área; em cada
     festão, agulhas (traço tracejado), uma bola vermelha pendurada e cinco
     luzinhas (vermelha/dourada/verde) que piscam devagar (opacity, CSS).
     Refaz quando a largura muda. */
  function guirlanda(box, antes) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'natal-guirlanda');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    box.insertBefore(svg, antes);
    var CORES = ['#ff4d5e', '#ffd34d', '#8cf0a9'], CLS = ['gl gl-a', 'gl gl-b', 'gl gl-c'];
    var larguraFeita = 0;
    function desenhar() {
      var W = Math.round(box.getBoundingClientRect().width), H = svg.getBoundingClientRect().height || 76;
      if (!W || Math.abs(W - larguraFeita) < 2) return;
      larguraFeita = W;
      var S = W < 768 ? 150 : 230, n = Math.ceil(W / S), y0 = 8, fundo = H * 0.62, html = '';
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      for (var i = 0; i < n; i++) {
        var x0 = i * S, x1 = x0 + S, cx = x0 + S / 2, d = 'M' + x0 + ' ' + y0 + 'Q' + cx + ' ' + (fundo * 1.55) + ' ' + x1 + ' ' + y0;
        html += '<path d="' + d + '" fill="none" stroke="#0f3d2e" stroke-width="15" stroke-linecap="round"/>'
          + '<path d="' + d + '" fill="none" stroke="#1e7b45" stroke-width="12" stroke-dasharray="2 3" stroke-linecap="round"/>'
          + '<path d="' + d + '" fill="none" stroke="#2f9a5a" stroke-width="6" stroke-dasharray="1.5 4" stroke-linecap="round"/>';
        // bola vermelha pendurada no meio do festão
        var by = fundo + 12;
        html += '<line x1="' + cx + '" y1="' + (fundo - 2) + '" x2="' + cx + '" y2="' + (by - 8) + '" stroke="#c9971f" stroke-width="1.2"/>'
          + '<rect x="' + (cx - 3) + '" y="' + (by - 10) + '" width="6" height="4" rx="1" fill="#c9971f"/>'
          + '<circle cx="' + cx + '" cy="' + by + '" r="7.5" fill="#c8102e"/>'
          + '<circle cx="' + (cx - 2.4) + '" cy="' + (by - 2.6) + '" r="2.2" fill="#fff" opacity=".55"/>';
        // laço vermelho na emenda dos festões
        html += '<path d="M' + x0 + ' ' + (y0 + 2) + 'l-7-5v10zM' + x0 + ' ' + (y0 + 2) + 'l7-5v10z" fill="#c8102e"/><circle cx="' + x0 + '" cy="' + (y0 + 2) + '" r="2.6" fill="#a50d26"/>';
        // luzinhas ao longo do festão (curva quadrática)
        for (var k = 1; k <= 5; k++) {
          var t = k / 6, mt = 1 - t;
          var lx = mt * mt * x0 + 2 * mt * t * cx + t * t * x1, ly = mt * mt * y0 + 2 * mt * t * (fundo * 1.55) + t * t * y0;
          if (k === 3) continue;                          // o meio é da bola
          var c = (i + k) % 3;
          html += '<circle class="' + CLS[c] + '" cx="' + lx.toFixed(1) + '" cy="' + (ly + 5).toFixed(1) + '" r="3.2" fill="' + CORES[c] + '"/>';
        }
      }
      svg.innerHTML = html;
    }
    desenhar();
    if ('ResizeObserver' in window) new ResizeObserver(desenhar).observe(box);
  }

  function init() { C.neve.alvos.forEach(criar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
