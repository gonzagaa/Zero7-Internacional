/* =====================================================================
   CAMPANHA — tarja + faixa dos planos (defer). Lê window.Z7_CAMPANHA
   (js/campanha.js). Sem campanha ativa, não faz nada.

   - Timers (tarja e faixa): contam até a meia-noite local e reiniciam
     (comportamento de sempre). Só o dígito que muda entra de baixo
     (translateY 40% -> 0 + opacidade, 250ms). Última hora: âmbar.
     Leitor de tela recebe o tempo por MINUTO, nunca por segundo.
   - O número da faixa ("80% OFF") conta de 0 ao alvo uma vez (largura
     travada: nada se mexe). O alvo vem de C.pct.ate.
   - Tarja: dois blocos fixos, um por oferta. Os textos com "{pct}"
     (data-camp-tpl) e os cupons saem do objeto da campanha; aparecem
     juntos quando o idioma e as fontes chegam (sem troca à vista).
   - Cupom: o da faixa é o do plano que está na tela em #plan
     (C.cupons[modo], ou C.cupom); o de cada bloco da tarja é o do plano
     em data-camp-cupom="<modo>". Os dois mostram "Copiado!" por 2 s.
   - Animações pausam com a aba oculta e quando a tarja/faixa sai da tela.
   - Cada bloco da tarja é um link para #plan que abre com o plano dele
     selecionado (data-camp-ir="<modo>"). Aqui, a seção antiga; na seção B,
     js/sectionPlanosV2.js.
   - O fim da campanha durante a visita não remove nada (sem salto de
     layout); na próxima carga, js/campanha.js já não liga a campanha.
   ===================================================================== */
(function () {
  'use strict';
  var C = window.Z7_CAMPANHA;
  if (!C || !C.ativa) return;

  var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function tr(key, fb) {
    try { var v = window.i18n && window.i18n.t && window.i18n.t(key); return v && v !== key ? v : fb; }
    catch (_) { return fb; }
  }

  /* ---------- números e código vindos do objeto da campanha ----------
     data-camp-code           cupom principal (C.cupom)
     data-camp-code="<modo>"  cupom desse plano (C.cupons[modo])
     data-camp-code="plano"   cupom do plano que está na tela em #plan */
  function cupomDo(modo) { return (modo && C.cupons && C.cupons[modo]) || C.cupom; }
  // plano selecionado em #plan: seção B (aba pressionada) ou seção antiga (aba ativa)
  function modoNaTela() {
    var b = document.documentElement.classList.contains('pv2-pronto') && $('#plan .pv2-trilho__item[aria-pressed="true"]');
    if (b) return b.getAttribute('data-modo');
    var a = $('#plan .mode-toggle [data-mode].is-active');
    return a ? a.getAttribute('data-mode') : null;
  }
  function cupomNaTela() { return cupomDo(modoNaTela()); }
  // data-camp-cupom="<modo>" = cupom desse plano (tarja); vazio = o do plano na tela (faixa)
  function cupomDoBotao(btn) { var m = btn.getAttribute('data-camp-cupom'); return m ? cupomDo(m) : cupomNaTela(); }
  function sincronizar() {
    $$('[data-camp-num]').forEach(function (el) {
      if (el._contando) return;
      var v = C.pct[el.getAttribute('data-camp-num')];
      if (v != null && el.textContent !== String(v)) el.textContent = v;
    });
    $$('[data-camp-tpl]').forEach(function (el) {
      var txt = tr(el.getAttribute('data-camp-tpl'), ''), p = C.pct[el.getAttribute('data-camp-pct')];
      txt = p == null ? '' : txt.replace('{pct}', p);
      if (el.textContent !== txt) el.textContent = txt;
    });
    var naTela = cupomNaTela();
    $$('[data-camp-code]').forEach(function (el) {
      var q = el.getAttribute('data-camp-code');
      var code = q === 'plano' ? naTela : (q ? cupomDo(q) : C.cupom);
      if (el.textContent !== code) el.innerHTML = String(code).replace(/0/g, '<span class="z0">0</span>');
    });
    $$('[data-camp-cupom]').forEach(function (btn) {
      btn.setAttribute('aria-label', String(tr((C.textos && C.textos.cupomAria) || 'natal.cupom_aria', 'Copiar o cupom {c}')).replace('{c}', cupomDoBotao(btn)));
    });
  }

  /* ---------- timers ---------- */
  var timers = [], tick = null;
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function restante() {
    var agora = new Date(), alvo = new Date(agora);
    var fixo = C.timerFim && Date.parse(C.timerFim);
    if (fixo && fixo > agora) alvo = new Date(fixo);
    else alvo.setHours(24, 0, 0, 0);
    return Math.max(0, alvo - agora);
  }
  function pintar(el, d, animar) {
    var s = Math.floor(d / 1000);
    var txt = pad(Math.floor(s / 3600)) + pad(Math.floor(s % 3600 / 60)) + pad(s % 60);
    var cel = el._cel || (el._cel = $$('.zbk__d', el));
    for (var i = 0; i < cel.length; i++) {
      var atual = cel[i].firstElementChild;
      if (atual && atual.textContent === txt[i]) continue;
      var novo = document.createElement('i');
      novo.textContent = txt[i];
      cel[i].replaceChildren(novo);
      if (animar && !reduz && novo.animate) {
        novo.animate([{ transform: 'translateY(40%)', opacity: 0 }, { transform: 'none', opacity: 1 }],
          { duration: 250, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      }
    }
    el.classList.toggle('is-final', d < 3600000);
    el.classList.add('is-pronto');
    var min = Math.floor(d / 60000);
    if (el._min !== min) {
      el._min = min;
      el.setAttribute('aria-label', tr('camp.timer_aria', 'Tempo restante: {h} h e {m} min')
        .replace('{h}', Math.floor(min / 60)).replace('{m}', min % 60));
    }
  }
  function rodar(primeira) { var d = restante(); timers.forEach(function (el) { pintar(el, d, !primeira); }); }
  function ligar() { desligar(); rodar(true); tick = setInterval(function () { rodar(false); }, 1000); }
  function desligar() { if (tick) { clearInterval(tick); tick = null; } }

  /* ---------- conta de 0 até C.pct.ate uma vez (número da faixa) ---------- */
  function contar() {
    var els = $$('.zbk-faixa .zbk__count');
    if (!els.length || reduz) return;
    var alvo = C.pct.ate;
    var w = els.map(function (el) { return el.getBoundingClientRect().width; });
    els.forEach(function (el, i) { el.style.minWidth = w[i] + 'px'; el._contando = true; });
    var t0 = performance.now(), dur = 900;
    (function passo(t) {
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3), v = Math.round(alvo * e);
      els.forEach(function (el) { el.textContent = v; if (p >= 1) el._contando = false; });
      if (p < 1) requestAnimationFrame(passo);
    })(t0);
  }

  /* ---------- cupom ---------- */
  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(texto).then(function () { return true; }, function () { return copiarAntigo(texto); });
    }
    return Promise.resolve(copiarAntigo(texto));
  }
  function copiarAntigo(texto) {
    var ta = document.createElement('textarea');
    ta.value = texto; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
    document.body.removeChild(ta); return ok;
  }
  function ligarCupom() {
    $$('[data-camp-cupom]').forEach(function (btn) {
      var caixa = btn.closest('.zbk-faixa, .zbk') || btn.parentNode;
      var sr = caixa.querySelector('.zbk__sr'), t = null;
      btn.addEventListener('click', function () {
        var code = cupomDoBotao(btn);
        copiar(code).then(function (ok) {
          if (!ok) return;
          btn.classList.add('is-copied');
          if (sr) sr.textContent = String(tr((C.textos && C.textos.copiadoSr) || 'camp.copiado_sr', 'Cupom {c} copiado')).replace('{c}', code);
          clearTimeout(t);
          t = setTimeout(function () { btn.classList.remove('is-copied'); if (sr) sr.textContent = ''; }, 2000);
        });
      });
    });
  }

  /* ---------- pausas ---------- */
  function ligarPausas() {
    document.addEventListener('visibilitychange', function () {
      document.documentElement.classList.toggle('camp-pausa', document.hidden);
      if (document.hidden) desligar(); else ligar();
    });
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle('is-fora', !e.isIntersecting); });
    });
    $$('.zbk, .zbk-faixa, .hero-black').forEach(function (el) { io.observe(el); });
  }

  /* ---------- bloco da tarja = link: abre #plan no plano do bloco e no capital destacado ---------- */
  function ligarCta() {
    var D = C.destaque || {}, pre = !!D.selecionarPorPadrao;
    $$('[data-camp-ir]').forEach(function (a) {
      a.addEventListener('click', function () {
        // modo primeiro (ele pode habilitar/desabilitar capitais), depois o capital
        var modo = a.getAttribute('data-camp-ir') || (pre && D.modo);
        var m = modo && $('#plan .mode-toggle [data-mode="' + modo + '"]');
        if (m && !m.classList.contains('is-active')) m.click();
        var b = pre && $('#plan .seg--capital [data-capital="' + D.capital + '"]');
        if (b && !b.disabled && !b.classList.contains('selecionado')) b.click();
      });
    });
  }

  /* ---------- textos da tarja: aparecem com o idioma carregado ---------- */
  function idiomaPronto() {
    return new Promise(function (ok) {
      if (!window.i18n || window.i18n.getLang()) return ok();
      document.addEventListener('i18n:change', function () { ok(); }, { once: true });
    });
  }

  function init() {
    sincronizar();
    timers = $$('.zbk__timer');
    ligar();
    var liberado = false;
    function liberar() {                                   // idioma e fontes prontos (ou 2,5s): mostra os textos
      if (liberado) return; liberado = true;
      sincronizar();
      $$('.zbk').forEach(function (z) { z.classList.add('is-textos'); });
      contar();
    }
    // pede explicitamente as faces da tarja (fonts.ready resolve antes de o 800 ser pedido)
    var faces = ['800 16px "Zalando Sans Expanded"', '600 12px "TT Fors Trial"', '800 12px "TT Fors Trial"'];
    if (document.fonts && document.fonts.load) {
      Promise.all(faces.map(function (f) { return document.fonts.load(f).catch(function () {}); }))
        .then(function () { return document.fonts.ready; }).then(idiomaPronto).then(liberar, liberar);
    } else idiomaPronto().then(liberar);
    setTimeout(liberar, 2500);
    ligarCupom();
    ligarPausas();
    ligarCta();
    // trocar de plano em #plan (clique ou setas) troca o cupom da faixa
    var plan = $('#plan');
    if (plan && C.cupons) {
      var depois = function () { setTimeout(sincronizar, 0); };
      plan.addEventListener('click', depois);
      plan.addEventListener('keydown', depois);
    }
    document.addEventListener('i18n:change', function () {
      sincronizar();
      timers.forEach(function (el) { el._min = null; });
      rodar(true);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
