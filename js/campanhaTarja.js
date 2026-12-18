/* =====================================================================
   CAMPANHA — tarja + faixa dos planos (defer). Lê window.Z7_CAMPANHA
   (js/campanha.js). Sem campanha ativa, não faz nada.

   - Timers (tarja e faixa): contam até a meia-noite local e reiniciam
     (comportamento de sempre). Só o dígito que muda entra de baixo
     (translateY 40% -> 0 + opacidade, 250ms). Última hora: âmbar.
     Leitor de tela recebe o tempo por MINUTO, nunca por segundo.
   - Tarja, faixa e linha da hero: textos por modelo (data-camp-tpl = chave
     de i18n) com marcadores: {v} = preço da oferta data-camp-v="<id>"
     (C.ofertas[id], 1º capital, lido do data/planos.json pela API
     window.Z7Planos, formatado como o card); {c} = cupom padrão (C.cupom);
     {pct} = C.pct[data-camp-pct]. Um filho com data-camp-slot="<nome>"
     (ex.: o chip do cupom) entra no lugar do marcador. Tudo aparece junto
     quando o idioma, as fontes e os preços chegam (sem troca à vista).
   - Cupom: o chip copia data-camp-cupom (vazio = C.cupom; "<modo>" =
     C.cupomDe(modo)) e mostra "Copiado!" por 2 s.
   - Animações pausam com a aba oculta e quando a tarja/faixa sai da tela.
   - Cada bloco abre o plano dele (data-camp-ir="<modo>"): na tarja é um link
     para #plan; na faixa, que já está na seção, um botão. Aqui, a seção antiga; na seção B,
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

  /* ---------- números, preços e códigos vindos da campanha ----------
     data-camp-code=""        cupom padrão (C.cupom)
     data-camp-code="<modo>"  cupom desse plano (C.cupomDe) */
  function cupomDo(modo) {
    var c = modo && C.cupomDe ? C.cupomDe(modo) : C.cupom;
    return c || C.cupom || '';
  }
  function codigoHtml(code) {
    return String(code).replace(/[^A-Za-z0-9_-]/g, '').replace(/0/g, '<span class="z0">0</span>');
  }
  // preço da oferta (data-camp-v="<id>"): o do 1º capital, como o card mostra
  function precoDa(id) {
    var o = id && C.ofertas && C.ofertas[id], P = window.Z7Planos;
    if (!o || !P || !P.dados || !P.dados()) return null;
    try { return P.preco(o.modo, o.capitais[0]) || null; } catch (_) { return null; }
  }
  function preencher(el) {
    var txt = tr(el.getAttribute('data-camp-tpl'), '');
    if (!el._slots) {
      el._slots = {};
      $$('[data-camp-slot]', el).forEach(function (n) { el._slots[n.getAttribute('data-camp-slot')] = n; });
    }
    var vals = { v: precoDa(el.getAttribute('data-camp-v')), c: C.cupom || null, pct: C.pct ? C.pct[el.getAttribute('data-camp-pct')] : null };
    var chave = txt + '|' + vals.v + '|' + vals.c + '|' + vals.pct;
    if (el._chave === chave) return;
    el._chave = chave;
    var nos = [], falta = !txt;
    txt.split(/(\{(?:v|c|pct)\})/).forEach(function (p) {
      var m = /^\{(\w+)\}$/.exec(p);
      if (!m) { if (p) nos.push(document.createTextNode(p)); return; }
      if (el._slots[m[1]]) { nos.push(el._slots[m[1]]); return; }
      if (vals[m[1]] == null) { falta = true; return; }
      var b = document.createElement('b');
      b.className = 'camp-' + m[1];
      if (m[1] === 'c') b.innerHTML = codigoHtml(vals.c); else b.textContent = vals[m[1]];
      nos.push(b);
    });
    // sem o valor (preço ainda não chegou): vazio, nunca "por {v}"
    if (falta) el.replaceChildren(); else el.replaceChildren.apply(el, nos);
  }
  function sincronizar() {
    $$('[data-camp-num]').forEach(function (el) {
      var v = C.pct && C.pct[el.getAttribute('data-camp-num')];
      if (v != null && el.textContent !== String(v)) el.textContent = v;
    });
    $$('[data-camp-tpl]').forEach(preencher);
    $$('[data-camp-code]').forEach(function (el) {
      var code = cupomDo(el.getAttribute('data-camp-code'));
      if (el.textContent !== code) el.innerHTML = codigoHtml(code);
    });
    $$('[data-camp-cupom]').forEach(function (btn) {
      btn.setAttribute('aria-label', String(tr((C.textos && C.textos.cupomAria) || 'oferta.cupom_aria', 'Copiar o cupom {c}')).replace('{c}', cupomDo(btn.getAttribute('data-camp-cupom'))));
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
  // delegado no documento: o chip mora dentro do texto (data-camp-slot) e sai
  // do DOM enquanto o idioma não chega, então não dá pra ligar nele direto
  function ligarCupom() {
    document.addEventListener('click', function (ev) {
      var btn = ev.target.closest && ev.target.closest('[data-camp-cupom]');
      if (!btn) return;
      var caixa = btn.closest('.zbk-faixa, .zbk') || btn.parentNode;
      var sr = caixa.querySelector('.zbk__sr');
      var code = cupomDo(btn.getAttribute('data-camp-cupom'));
      copiar(code).then(function (ok) {
        if (!ok) return;
        btn.classList.add('is-copied');
        if (sr) sr.textContent = String(tr((C.textos && C.textos.copiadoSr) || 'camp.copiado_sr', 'Cupom {c} copiado')).replace('{c}', code);
        clearTimeout(btn._t);
        btn._t = setTimeout(function () { btn.classList.remove('is-copied'); if (sr) sr.textContent = ''; }, 2000);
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

  /* ---------- bloco = abre #plan no plano dele (e, vindo da tarja, no capital destacado) ---------- */
  function ligarCta() {
    var D = C.destaque || {}, pre = !!D.selecionarPorPadrao;
    $$('[data-camp-ir]').forEach(function (a) {
      a.addEventListener('click', function () {
        // modo primeiro (ele pode habilitar/desabilitar capitais), depois o capital
        var modo = a.getAttribute('data-camp-ir') || (pre && D.modo);
        var m = modo && $('#plan .mode-toggle [data-mode="' + modo + '"]');
        if (m && !m.classList.contains('is-active')) m.click();
        var b = pre && !a.closest('.zbk-faixa') && $('#plan .seg--capital [data-capital="' + D.capital + '"]');
        if (b && !b.disabled && !b.classList.contains('selecionado')) b.click();
      });
    });
  }

  /* ---------- textos: aparecem com o idioma carregado e os preços lidos ---------- */
  function planosProntos() {
    var P = window.Z7Planos;
    return P && P.pronto ? P.pronto.then(function () {}, function () {}) : Promise.resolve();
  }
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
    function liberar() {                                   // idioma, fontes e preços prontos (ou 2,5s): mostra os textos
      if (liberado) return; liberado = true;
      sincronizar();
      $$('.zbk, .zbk-faixa, .hero-camp').forEach(function (z) { z.classList.add('is-textos'); });
    }
    // pede explicitamente as faces da tarja (fonts.ready resolve antes de o 800 ser pedido)
    var faces = ['800 16px "Zalando Sans Expanded"', '600 12px "TT Fors Trial"', '800 12px "TT Fors Trial"'];
    if (document.fonts && document.fonts.load) {
      Promise.all(faces.map(function (f) { return document.fonts.load(f).catch(function () {}); }))
        .then(function () { return document.fonts.ready; }).then(idiomaPronto).then(planosProntos).then(liberar, liberar);
    } else idiomaPronto().then(planosProntos).then(liberar);
    planosProntos().then(sincronizar);                     // os preços chegaram: preenche (mesmo depois dos 2,5 s)
    setTimeout(liberar, 2500);
    ligarCupom();
    ligarPausas();
    ligarCta();
    document.addEventListener('i18n:change', function () {
      sincronizar();
      timers.forEach(function (el) { el._min = null; });
      rodar(true);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
