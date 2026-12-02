/* =====================================================================
   MENU (nav#navigation.z7m) — comportamento. Visual: css/menu.css.

   Celular (< 1080px), como o MenuMovel do blog: o ☰ abre a própria barra
   (a lista aparece dentro dela); o X fica na mesma casa. Aberto: o foco
   entra e circula dentro do menu, Esc fecha, a página atrás não rola, o
   fundo escurecido fecha no toque, e o foco volta ao ☰ ao fechar. Clicar
   num link fecha. Chegando no desktop, fecha.

   Idioma: a pílula abre/fecha o menu de idiomas no clique (no desktop o
   hover também abre, pelo CSS). Fora dele ou Esc, fecha. A troca em si é
   do js/i18n.js (.lang-item[data-lang]).
   ===================================================================== */
(function () {
  'use strict';
  var nav = document.getElementById('navigation');
  if (!nav || !nav.classList.contains('z7m')) return;

  var gatilho = nav.querySelector('.z7m__gatilho');
  var painel = document.getElementById('z7m-painel');
  var fundo = document.querySelector('.z7m-fundo');
  var desktop = window.matchMedia('(min-width: 1080px)');
  var aberto = false, rolagem = '';

  function t(chave, padrao) {
    try { var v = window.i18n && window.i18n.t && window.i18n.t(chave); return v && v !== chave ? v : padrao; }
    catch (_) { return padrao; }
  }
  function rotular() {
    if (gatilho) gatilho.setAttribute('aria-label', aberto ? t('header.fechar_menu', 'Fechar menu') : t('header.abrir_menu', 'Abrir menu'));
  }
  function focaveis() {
    return Array.prototype.filter.call(nav.querySelectorAll('a[href], button:not([disabled])'), function (el) {
      return el.offsetParent !== null || el === gatilho;
    });
  }

  function abrir() {
    if (aberto || !painel) return;
    aberto = true;
    painel.hidden = false;
    if (fundo) fundo.hidden = false;
    nav.classList.add('is-aberto');
    gatilho.setAttribute('aria-expanded', 'true');
    rotular();
    rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (window.lenis && typeof window.lenis.stop === 'function') window.lenis.stop();
  }
  function fechar(devolverFoco) {
    if (!aberto) return;
    aberto = false;
    painel.hidden = true;
    if (fundo) fundo.hidden = true;
    nav.classList.remove('is-aberto');
    gatilho.setAttribute('aria-expanded', 'false');
    rotular();
    document.body.style.overflow = rolagem;
    if (window.lenis && typeof window.lenis.start === 'function') window.lenis.start();
    if (devolverFoco) gatilho.focus();
  }

  if (gatilho && painel) {
    gatilho.addEventListener('click', function () { if (aberto) fechar(true); else abrir(); });
    painel.addEventListener('click', function (e) { if (e.target.closest('a')) fechar(false); });
    if (fundo) fundo.addEventListener('click', function () { fechar(true); });
    var aoMudar = function () { if (desktop.matches) fechar(false); };
    if (desktop.addEventListener) desktop.addEventListener('change', aoMudar); else if (desktop.addListener) desktop.addListener(aoMudar);
  }

  /* ---------- idioma ---------- */
  var sw = nav.querySelector('.lang-switch');
  var btnIdioma = sw && sw.querySelector('.lang-current');
  function idioma(abre) {
    if (!sw) return;
    sw.classList.toggle('open', abre);
    if (btnIdioma) btnIdioma.setAttribute('aria-expanded', abre ? 'true' : 'false');
  }
  if (btnIdioma) {
    btnIdioma.addEventListener('click', function (e) { e.stopPropagation(); idioma(!sw.classList.contains('open')); });
    sw.querySelectorAll('.lang-item').forEach(function (it) { it.addEventListener('click', function () { idioma(false); }); });
    document.addEventListener('click', function (e) { if (!sw.contains(e.target)) idioma(false); });
  }

  /* ---------- teclado: Esc fecha; Tab circula dentro do menu aberto ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (sw && sw.classList.contains('open')) { idioma(false); if (btnIdioma) btnIdioma.focus(); return; }
      if (aberto) { e.stopPropagation(); fechar(true); }
      return;
    }
    if (e.key !== 'Tab' || !aberto) return;
    var f = focaveis();
    if (!f.length) return;
    var primeiro = f[0], ultimo = f[f.length - 1], dentro = nav.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === primeiro || !dentro)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && (document.activeElement === ultimo || !dentro)) { e.preventDefault(); primeiro.focus(); }
  });

  document.addEventListener('i18n:change', rotular);
})();
