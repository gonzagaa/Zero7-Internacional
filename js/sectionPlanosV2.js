/* =====================================================================
   PLANOS v2 — teste das versões B ("Plano primeiro") e C ("Lista
   comparativa") da seção #plan. Só existe com ?planos=b|c na URL: quem
   carrega este arquivo é o trecho inline do <head> (index.html e
   v2/index.html), que também põe html.planos-v2 + planos-b|planos-c.
   Visual: css/sectionPlanosV2.css. SPEC: _lab/planos-v2/SPEC.md.

   - Textos: só chaves de lang/*.json (via window.Z7Planos.tr).
   - Números, preços, links: só data/planos.json, pelas MESMAS regras da
     seção atual, expostas por js/sectionPlanos.js em window.Z7Planos
     (preço, preço riscado, desconto, linhas com "—" e "Sem limite de
     dias", checkout com cupom de afiliado e UTMs, cupom, "2 contas",
     capitais permitidos). Nada de regra reescrita aqui.
   - A seção atual continua rodando por baixo, escondida pelo CSS.
   - Se algo falhar ao iniciar, desfaz tudo (window.Z7PlanosV2Desfazer, do
     trecho do <head>) e a seção atual volta: #plan nunca fica vazia.
   ===================================================================== */
(function () {
  'use strict';
  var html = document.documentElement;
  var VAR = html.classList.contains('planos-c') ? 'c' : 'b';
  var desfazer = function () { if (window.Z7PlanosV2Desfazer) window.Z7PlanosV2Desfazer(); };

  var A, CAMP, FEAT, CAPS, MODOS, root, live, corpo, trilho, celular;
  var mq = window.matchMedia('(max-width: 767.98px)');
  var reduz = window.matchMedia('(prefers-reduced-motion: reduce)');
  var st = { modo: null, capital: null, fund: false, exp: null, abertos: {} };

  var TOOLTIP = { com_ativacao: 'plan.tooltip_com', sem_ativacao: 'plan.tooltip_sem', liberty: 'plan.tooltip_liberty', funding_pass: 'plan.tooltip_funding' };
  var LINHA = {
    contratos: 'plan.linha_contratos', metaLucro: 'plan.linha_meta_lucro', perdaTotal: 'plan.linha_perda_total',
    drawdown: 'plan.linha_drawdown', minimoDias: 'plan.linha_minimo_dias', maximoDias: 'plan.linha_maximo_dias',
    regraConsistencia: 'plan.linha_regra_consistencia', recompensa: 'plan.linha_recompensa', taxaAtivacao: 'plan.linha_taxa_ativacao',
  };
  var CH_KEYS = ['contratos', 'metaLucro', 'perdaTotal', 'drawdown', 'minimoDias', 'maximoDias', 'regraConsistencia', 'recompensa'];
  var FU_KEYS = ['contratos', 'perdaTotal', 'drawdown', 'regraConsistencia', 'minimoDias', 'maximoDias', 'recompensa'];

  /* ---------- utilidades ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function t(k) { return A.tr(k); }
  function badge(cap) { return String(t('plan.badge')).replace('{capital}', cap); }

  /* tudo o que um bloco (modo × capital) mostra, pelas regras da seção atual */
  function info(m, c) {
    var ok = A.capitalCompativelComModo(m, c);
    var fp = m === 'funding_pass';
    var cel = function (k, col) { return A.celula(k, col, m, c) || { valor: '—' }; };
    var ov = ((A.dados().overridesPorModo || {})[m]) || {};
    var difere = function (k) { return !!(ov[k] && ov[k].incubadora != null); };
    var linha = function (k, col) { var v = cel(k, col); return { k: t(LINHA[k]), v: v.valor, forte: col === 'incubadora' && difere(k) }; };
    var permitidos = A.capitaisPermitidos(m) || CAPS;
    var taxa = cel('taxaAtivacao', 'desafio').valor;
    var o = {
      m: m, c: c, ok: ok, fp: fp, temTaxa: taxa !== '—',
      nome: A.modoNome(m), rotulo: A.modoLabel(m), desc: t(TOOLTIP[m]),
      contr: cel('contratos', 'desafio').valor,
      preco: ok ? A.preco(m, c) : '', de: ok ? A.precoDe(m, c) : '', selo: ok ? A.selo(m, c) : null,
      contas: ok ? A.contas(m, c) : null, cupom: A.cupom(m), href: ok ? A.checkout(m, c) : null,
      meta: fp ? '—' : cel('metaLucro', 'desafio').valor,           // Funding Pass pula o Challenge
      perda: cel('perdaTotal', 'incubadora').valor,
      taxa: taxa,
      ddCh: cel('drawdown', 'desafio').valor, ddFu: cel('drawdown', 'incubadora').valor,
      ch: CH_KEYS.map(function (k) { return linha(k, 'desafio'); }),
      fu: FU_KEYS.map(function (k) { return linha(k, 'incubadora'); }),
      aviso: o_aviso(m, permitidos), maiorCap: permitidos[permitidos.length - 1],
    };
    o.ddPath = fp ? o.ddFu : (o.ddCh + ' → ' + o.ddFu);
    return o;
  }
  function o_aviso(m, permitidos) { return A.modoNome(m) + ': ' + permitidos.join(' · '); }
  function linhaCh(o, k) { return o.ch[CH_KEYS.indexOf(k)]; }
  function linhaFu(o, k) { return o.fu[FU_KEYS.indexOf(k)]; }

  /* destaque (verde): B = capital; C = modo. Sem destaque, todos os botões cheios. */
  function destaqueCapital() { return FEAT ? FEAT.capital : null; }
  function destaqueModo() { return FEAT ? FEAT.modo : null; }

  /* ---------- pedaços comuns ---------- */
  function precoHtml(o, cls) {
    var topo = '';
    if (o.de) topo = '<span class="pv2-de">' + esc(o.de) + '</span>' + (o.selo ? '<span class="pv2-selo">' + esc(o.selo) + '</span>' : '');
    return '<div class="pv2-topo-preco ' + (cls || '') + '">' + topo + '</div>' +
      '<div class="pv2-preco" aria-label="' + esc(o.de ? String(t('plan.valor_promo_aria')).replace('{de}', o.de).replace('{por}', o.preco) : o.preco) + '">' + esc(o.preco) + '</div>';
  }
  function cupomHtml(o) { return '<div class="pv2-cupom">' + esc(t('plan.cupom_prefixo')) + ' <b>' + esc(o.cupom) + '</b></div>'; }
  function contasHtml(o, umaLinha) {
    if (!o.contas) return '';
    return umaLinha
      ? '<span class="pv2-contas">' + esc(o.contas.n + ' · ' + o.contas.porConta) + '</span>'
      : '<span class="pv2-contas"><b>' + esc(o.contas.n) + '</b><span>' + esc(o.contas.porConta) + '</span></span>';
  }
  function ctaHtml(o, cheio, cls) {
    return '<a class="pv2-cta ' + (cheio ? 'is-cheio' : 'is-contorno') + ' ' + (cls || '') + '" href="' + esc(o.href) + '" target="_blank" rel="noopener noreferrer"' +
      ' data-plan-capital="' + esc(o.c) + '" data-plan-modo="' + esc(o.m) + '" aria-label="' + esc(t('plan.bar_cta_aria') + ' — ' + o.nome + ' ' + o.c) + '">' +
      esc(t('plan.bar_cta')) + '<span aria-hidden="true">→</span></a>';
  }
  function caminhoHtml(o) {
    var s = '<div class="pv2-caminho">';
    if (!o.fp) s += '<span class="pv2-pilula">' + esc(t('plan.card_desafio_titulo')) + '</span><span class="pv2-seta" aria-hidden="true">›</span>';
    if (o.temTaxa) s += '<span class="pv2-pilula is-taxa">' + esc(t('plan.linha_taxa_ativacao')) + '</span><span class="pv2-seta" aria-hidden="true">›</span>';
    return s + '<span class="pv2-pilula">' + esc(t('plan.card_incubadora_titulo')) + '</span></div>';
  }
  function celulaHtml(l) { return '<div class="pv2-cel"><span class="pv2-cel__k">' + esc(l.k) + '</span><span class="pv2-cel__v' + (l.forte ? ' is-forte' : '') + '">' + esc(l.v) + '</span></div>'; }
  function faixaHtml(titulo, linhas, extra, cls) {
    return '<div class="pv2-faixa ' + (cls || '') + '"><span class="pv2-etiqueta">' + esc(titulo) + '</span>' +
      '<div class="pv2-faixa__cels">' + linhas.map(celulaHtml).join('') + '</div>' + (extra || '') + '</div>';
  }
  function toggleHtml(rotulo, aberto, acao, cls) {
    return '<button type="button" class="pv2-toggle ' + (cls || '') + '" aria-expanded="' + aberto + '" data-acao="' + acao + '"><span>' + esc(rotulo) + '</span><span class="pv2-toggle__ic" aria-hidden="true">' + (aberto ? '−' : '+') + '</span></button>';
  }
  function anunciar(txt) { if (live) live.textContent = txt; }

  /* =====================================================================
     VERSÃO B · Plano primeiro
     ===================================================================== */
  function montarB() {
    root.innerHTML = '';
    var grupo = document.createElement('div');
    grupo.className = 'pv2-b-grupo';
    if (celular) grupo.innerHTML = '<span class="pv2-rotulo-grupo">' + esc(t('plan.aria_modo')) + '</span>';
    trilho = document.createElement('div');
    trilho.className = 'pv2-trilho';
    trilho.setAttribute('role', 'group');
    trilho.setAttribute('aria-label', t('plan.aria_modo'));
    trilho.innerHTML = '<span class="pv2-trilho__pilula" aria-hidden="true"></span>' + MODOS.map(function (m) {
      return '<button type="button" class="pv2-trilho__item" data-modo="' + esc(m) + '" aria-pressed="' + (m === st.modo) + '">' + esc(A.modoNome(m)) + '</button>';
    }).join('');
    grupo.appendChild(trilho);
    root.appendChild(grupo);
    corpo = document.createElement('div');
    corpo.className = 'pv2-b-corpo';
    root.appendChild(corpo);
    renderB(false);
    moverPilula(false);
  }
  function moverPilula(animar) {
    if (!trilho) return;
    var sel = trilho.querySelector('[aria-pressed="true"]'), p = trilho.querySelector('.pv2-trilho__pilula');
    if (!sel || !p) return;
    p.classList.toggle('is-sem-transicao', !animar);
    p.style.width = sel.offsetWidth + 'px';
    p.style.height = sel.offsetHeight + 'px';
    p.style.transform = 'translate(' + sel.offsetLeft + 'px, ' + sel.offsetTop + 'px)';
  }
  function renderB(animar) {
    var m = st.modo, fp = m === 'funding_pass', capD = destaqueCapital();
    var blocos = CAPS.map(function (c) { return info(m, c); });
    var ref = blocos[0];
    var cls = animar && !reduz.matches ? ' is-anim' : '';
    var s = '';
    // linha de explicação do plano
    s += '<div class="pv2-explica' + cls + '"><p class="pv2-explica__txt"><b>' + esc(ref.rotulo) + '</b><span class="pv2-barra" aria-hidden="true">|</span>' + esc(ref.desc) + '</p>' + caminhoHtml(ref) + '</div>';
    // cards de capital
    if (celular) s += '<span class="pv2-rotulo-grupo">' + esc(t('plan.aria_capital')) + '</span>';
    s += '<div class="pv2-b-cards">';
    blocos.forEach(function (o, i) {
      var dest = !!capD && o.c === capD, cheio = dest || !capD;
      var estilo = ' style="--d:' + (i * 45) + 'ms"';
      var base = 'pv2-card' + (dest ? ' is-destaque' : '') + cls;
      if (!o.ok) {
        s += '<div class="' + base + ' is-na"' + estilo + '>' +
          (celular ? '<span class="pv2-cap">' + esc(o.c) + '</span><span class="pv2-na__txt">' + esc(o.aviso) + '</span>'
                   : '<span class="pv2-cap">' + esc(o.c) + '</span><span class="pv2-contr">' + esc(o.contr) + '</span><span class="pv2-div" aria-hidden="true"></span><div class="pv2-na">' + esc(o.aviso) + '</div>') +
          '</div>';
        return;
      }
      var linhas = '<div class="pv2-linhas">' +
        '<div class="pv2-linha"><span>' + esc(t('plan.linha_meta_lucro')) + '</span><b>' + esc(o.meta) + '</b></div>' +
        '<div class="pv2-linha"><span>' + esc(t('plan.linha_perda_total')) + '</span><b>' + esc(o.perda) + '</b></div>' +
        '<div class="pv2-linha"><span>' + esc(t('plan.linha_taxa_ativacao')) + '</span><b class="' + (o.temTaxa ? 'is-taxa' : 'is-sem') + '">' + esc(o.taxa) + '</b></div></div>';
      if (celular) {
        // card inteiro é o link de compra
        s += '<a class="' + base + ' pv2-cta-card" href="' + esc(o.href) + '" target="_blank" rel="noopener noreferrer" data-plan-capital="' + esc(o.c) + '" data-plan-modo="' + esc(o.m) + '"' + estilo +
          ' aria-label="' + esc(t('plan.bar_cta_aria') + ' — ' + o.nome + ' ' + o.c + ' · ' + o.preco) + '">' +
          '<span class="pv2-card__topo"><span class="pv2-card__cap"><span class="pv2-cap">' + esc(o.c) + '</span><span class="pv2-contr">' + esc(o.contr) + '</span></span>' +
          '<span class="pv2-card__compra"><span class="pv2-card__precos">' + precoHtml(o) + '</span><span class="pv2-seta-btn ' + (cheio ? 'is-cheio' : 'is-contorno') + '" aria-hidden="true">→</span></span></span>' +
          contasHtml(o, true) +
          '<span class="pv2-numeros">' +
          '<span class="pv2-num"><span>' + esc(t('plan.linha_meta_lucro')) + '</span><b>' + esc(o.meta) + '</b></span>' +
          '<span class="pv2-num"><span>' + esc(t('plan.linha_perda_total')) + '</span><b>' + esc(o.perda) + '</b></span>' +
          '<span class="pv2-num"><span>' + esc(t('plan.linha_taxa_ativacao')) + '</span><b class="' + (o.temTaxa ? 'is-taxa' : 'is-sem') + '">' + esc(o.taxa) + '</b></span></span>' +
          '</a>';
      } else {
        s += '<article class="' + base + '"' + estilo + '><span class="pv2-cap">' + esc(o.c) + '</span><span class="pv2-contr">' + esc(o.contr) + '</span><span class="pv2-div" aria-hidden="true"></span>' +
          precoHtml(o) + cupomHtml(o) + '<div class="pv2-contas-slot">' + contasHtml(o, false) + '</div>' + linhas +
          '<span class="pv2-grow" aria-hidden="true"></span>' + ctaHtml(o, cheio) + '</article>';
      }
    });
    s += '</div>';
    // faixa da fase (+ Funding)
    var fase = fp ? ref.fu.slice(2) : ref.ch.slice(3);   // B: Drawdown, Mín., Máx., Regra, Recompensa
    if (fp) fase = [linhaFu(ref, 'drawdown'), linhaFu(ref, 'regraConsistencia'), linhaFu(ref, 'minimoDias'), linhaFu(ref, 'maximoDias'), linhaFu(ref, 'recompensa')];
    var fundB = [linhaFu(ref, 'drawdown'), linhaFu(ref, 'regraConsistencia'), linhaFu(ref, 'minimoDias'), linhaFu(ref, 'maximoDias'), linhaFu(ref, 'recompensa')];
    s += '<div class="pv2-fases">' +
      faixaHtml(fp ? t('plan.card_incubadora_titulo') : t('plan.card_desafio_titulo'), fase, fp ? '' : toggleHtml(t('plan.card_incubadora_titulo'), st.fund, 'fund')) +
      (!fp && st.fund ? faixaHtml(t('plan.card_incubadora_titulo'), fundB, '', 'is-b') : '') + '</div>';
    corpo.innerHTML = s;
  }
  function escolherModo(m, foco) {
    if (m === st.modo) return;
    st.modo = m;
    trilho.querySelectorAll('.pv2-trilho__item').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.modo === m ? 'true' : 'false'); });
    moverPilula(!reduz.matches);
    travar(function () { renderB(true); });
    anunciar(A.modoNome(m) + ' — ' + A.modoLabel(m));
    if (foco) { var b = trilho.querySelector('[data-modo="' + m + '"]'); if (b) b.focus(); }
  }

  /* =====================================================================
     VERSÃO C · Lista comparativa
     ===================================================================== */
  function montarC() {
    root.innerHTML = '';
    corpo = document.createElement('div');
    corpo.className = 'pv2-c-corpo';
    root.appendChild(corpo);
    renderC();
  }
  function renderC() {
    var c = st.capital, modoD = destaqueModo(), s = '';
    var dados = A.dados().capitais;
    // seletor de capital
    s += '<div class="pv2-c-caps-wrap">' + (celular ? '<span class="pv2-rotulo-grupo">' + esc(t('plan.aria_capital')) + '</span>' : '') +
      '<div class="pv2-c-caps" role="group" aria-label="' + esc(t('plan.aria_capital')) + '">' + CAPS.map(function (k) {
        var contr = A.celula('contratos', 'desafio', 'com_ativacao', k);
        return '<button type="button" class="pv2-cap-btn" data-capital="' + esc(k) + '" aria-pressed="' + (k === c) + '"><span class="pv2-cap-btn__id">' + esc(k) + '</span>' +
          (celular ? '' : '<span class="pv2-cap-btn__sub">' + esc(contr ? contr.valor : '') + '</span>') + '</button>';
      }).join('') + '</div>' +
      (celular ? '<span class="pv2-c-contr">' + esc(t('plan.linha_contratos')) + ' <b>' + esc((A.celula('contratos', 'desafio', 'com_ativacao', c) || {}).valor) + '</b></span>' : '') + '</div>';
    if (!celular) {
      s += '<div class="pv2-c-barra"><span class="pv2-c-barra__plano">' + esc(badge(c)) + '</span>' + toggleHtml(t('plan.card_incubadora_titulo'), st.fund, 'fund', 'is-largo') + '</div>';
    }
    s += '<div class="pv2-c-lista">';
    MODOS.forEach(function (m) {
      var o = info(m, c), dest = !!modoD && m === modoD, cheio = dest || !modoD;
      var cls = 'pv2-c-card' + (dest ? ' is-destaque' : '');
      if (celular) {
        var aberto = st.exp === m, ab = st.abertos[m] || {};
        s += '<article class="' + cls + '"><button type="button" class="pv2-c-acc" aria-expanded="' + aberto + '" data-acao="exp" data-modo="' + esc(m) + '">' +
          '<span class="pv2-c-acc__nome"><span class="pv2-c-nome">' + esc(o.nome) + '</span><span class="pv2-c-rotulo">' + esc(o.rotulo) + '</span></span>' +
          (o.ok ? '<span class="pv2-c-acc__preco">' + precoHtml(o) + '</span>' : '') + '</button>';
        if (aberto) {
          s += '<div class="pv2-c-acc__corpo"><p class="pv2-c-desc">' + esc(o.desc) + '</p>' + caminhoHtml(o);
          if (o.ok) {
            var S = o.fp ? [{ k: t('plan.linha_perda_total'), v: o.perda }, { k: t('plan.linha_drawdown'), v: o.ddFu }, { k: t('plan.linha_regra_consistencia'), v: linhaFu(o, 'regraConsistencia').v }]
                         : [{ k: t('plan.linha_meta_lucro'), v: o.meta }, { k: t('plan.linha_perda_total'), v: o.perda }, { k: t('plan.linha_drawdown'), v: o.ddCh }];
            s += contasHtml(o, true) +
              '<div class="pv2-numeros">' + S.map(function (x) { return '<span class="pv2-num"><span>' + esc(x.k) + '</span><b>' + esc(x.v) + '</b></span>'; }).join('') + '</div>' +
              '<div class="pv2-taxa-box' + (o.temTaxa ? ' is-taxa' : '') + '"><span>' + esc(t('plan.linha_taxa_ativacao')) + '</span><b>' + esc(o.taxa) + '</b></div>' +
              ctaHtml(o, cheio) +
              '<div class="pv2-c-fases-btns">' + (o.fp ? '' : toggleHtml(t('plan.card_desafio_titulo'), !!ab.ch, 'ch:' + m)) + toggleHtml(t('plan.card_incubadora_titulo'), !!ab.fu, 'fu:' + m) + '</div>';
            if (!o.fp && ab.ch) s += listaHtml(t('plan.card_desafio_titulo'), o.ch);
            if (ab.fu) s += listaHtml(t('plan.card_incubadora_titulo'), o.fu);
          } else {
            s += '<div class="pv2-c-na"><span>' + esc(o.aviso) + '</span><button type="button" class="pv2-cta is-contorno pv2-c-ir" data-acao="cap" data-capital="' + esc(o.maiorCap) + '">' + esc(badge(o.maiorCap)) + '</button></div>';
          }
          s += '</div>';
        }
        s += '</article>';
        return;
      }
      // desktop / tablet
      s += '<article class="' + cls + '"><div class="pv2-c-linha"><div class="pv2-c-plano"><h3 class="pv2-c-nome">' + esc(o.nome) + '</h3><span class="pv2-c-rotulo">' + esc(o.rotulo) + '</span></div>';
      if (o.ok) {
        s += '<div class="pv2-c-dados">' +
          '<div class="pv2-c-num"><span>' + esc(t('plan.linha_meta_lucro')) + '</span><b>' + esc(o.meta) + '</b></div>' +
          '<div class="pv2-c-num"><span>' + esc(t('plan.linha_perda_total')) + '</span><b>' + esc(o.perda) + '</b></div>' +
          '<div class="pv2-c-num"><span>' + esc(t('plan.linha_drawdown')) + '</span><b>' + esc(o.ddPath) + '</b></div>' +
          '<div class="pv2-c-num"><span>' + esc(t('plan.linha_taxa_ativacao')) + '</span><b class="' + (o.temTaxa ? 'is-taxa' : 'is-sem') + '">' + esc(o.taxa) + '</b></div>' +
          '<div class="pv2-c-compra">' + precoHtml(o) + contasHtml(o, false) + '</div>' +
          '<div class="pv2-c-acao">' + ctaHtml(o, cheio) + '</div></div></div>';
        var X = o.fp ? [linhaFu(o, 'contratos'), linhaFu(o, 'regraConsistencia'), linhaFu(o, 'minimoDias'), linhaFu(o, 'maximoDias'), linhaFu(o, 'recompensa')]
                     : [linhaCh(o, 'contratos'), linhaCh(o, 'minimoDias'), linhaCh(o, 'maximoDias'), linhaCh(o, 'regraConsistencia'), linhaCh(o, 'recompensa')];
        s += faixaHtml(o.fp ? t('plan.card_incubadora_titulo') : t('plan.card_desafio_titulo'), X, '', 'is-c');
        if (st.fund && !o.fp) s += faixaHtml(t('plan.card_incubadora_titulo'), o.fu, '', 'is-c is-b is-7');
      } else {
        s += '<div class="pv2-c-dados is-na"><span class="pv2-c-na__txt">' + esc(o.aviso) + '</span>' +
          '<button type="button" class="pv2-cta is-contorno pv2-c-ir" data-acao="cap" data-capital="' + esc(o.maiorCap) + '">' + esc(badge(o.maiorCap)) + '</button></div></div>';
      }
      s += '</article>';
    });
    s += '</div>';
    corpo.innerHTML = s;
  }
  function listaHtml(titulo, linhas) {
    return '<div class="pv2-lista"><span class="pv2-lista__t">' + esc(titulo) + '</span>' + linhas.map(function (l) {
      return '<div class="pv2-linha"><span>' + esc(l.k) + '</span><b class="' + (l.forte ? 'is-forte' : '') + '">' + esc(l.v) + '</b></div>';
    }).join('') + '</div>';
  }
  function escolherCapital(c) {
    if (c === st.capital) return;
    st.capital = c;
    travar(renderC);
    anunciar(badge(c));
    var b = root.querySelector('.pv2-cap-btn[data-capital="' + c + '"]');
    if (b) b.focus({ preventScroll: true });
  }

  /* ---------- altura estável ao trocar plano/capital ----------
     A altura nunca encolhe numa troca de plano ou capital (o que vem
     embaixo não sobe e desce); abrir/fechar as faixas e trocar de
     layout/idioma soltam a trava. */
  function travar(fn) {
    var h = root.offsetHeight;
    root.style.minHeight = '';
    fn();
    if (root.offsetHeight < h) root.style.minHeight = h + 'px';
  }
  function soltar() { root.style.minHeight = ''; }

  /* ---------- montagem / eventos ---------- */
  function montar() {
    celular = mq.matches;
    soltar();
    root.classList.toggle('is-celular', celular);
    if (VAR === 'b') montarB(); else montarC();
  }
  function aoClicar(e) {
    var el = e.target.closest('button');
    if (!el || !root.contains(el)) return;
    if (el.classList.contains('pv2-trilho__item')) return escolherModo(el.dataset.modo, false);
    if (el.classList.contains('pv2-cap-btn')) return escolherCapital(el.dataset.capital);
    var acao = el.dataset.acao || '';
    if (acao === 'fund') { st.fund = !st.fund; soltar(); VAR === 'b' ? renderB(false) : renderC(); focar('[data-acao="fund"]'); return; }
    if (acao === 'cap') { st.capital = el.dataset.capital; soltar(); renderC(); anunciar(badge(st.capital)); focar('.pv2-cap-btn[data-capital="' + st.capital + '"]'); return; }
    if (acao === 'exp') { var m = el.dataset.modo; st.exp = st.exp === m ? null : m; soltar(); renderC(); focar('[data-acao="exp"][data-modo="' + m + '"]'); return; }
    var p = acao.split(':');
    if (p[0] === 'ch' || p[0] === 'fu') {
      var ab = st.abertos[p[1]] = st.abertos[p[1]] || {};
      ab[p[0]] = !ab[p[0]]; soltar(); renderC(); focar('[data-acao="' + acao + '"]');
    }
  }
  function focar(sel) { var b = root.querySelector(sel); if (b) b.focus({ preventScroll: true }); }
  function aoTeclar(e) {
    var b = e.target;
    var grupo = b.closest && (b.closest('.pv2-trilho') || b.closest('.pv2-c-caps'));
    if (!grupo) return;
    var itens = [].slice.call(grupo.querySelectorAll('button'));
    var i = itens.indexOf(b), dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (i < 0 || !dir) return;
    e.preventDefault();
    var alvo = itens[(i + dir + itens.length) % itens.length];
    if (grupo.classList.contains('pv2-trilho')) escolherModo(alvo.dataset.modo, true);
    else { escolherCapital(alvo.dataset.capital); alvo = root.querySelector('.pv2-cap-btn[data-capital="' + alvo.dataset.capital + '"]'); if (alvo) alvo.focus(); }
  }
  // tarja da campanha ([data-camp-ir]): aplica o destaque no estado novo (o <a href="#plan"> rola sozinho)
  function aoIrDaTarja() {
    if (!FEAT) return;
    if (VAR === 'b') { if (FEAT.modo && MODOS.indexOf(FEAT.modo) >= 0 && st.modo !== FEAT.modo) escolherModo(FEAT.modo, false); }
    else {
      if (FEAT.capital && st.capital !== FEAT.capital) { st.capital = FEAT.capital; }
      if (celular && FEAT.modo) st.exp = FEAT.modo;
      soltar(); renderC();
    }
  }

  function iniciar(ok) {
    try {
      if (window.Z7PlanosV2Falhou) return;            // o <head> já desfez (tempo esgotado)
      if (!ok) return desfazer();
      A = window.Z7Planos;
      CAMP = A.campanha();
      FEAT = (CAMP && CAMP.ativa && CAMP.destaque) ? CAMP.destaque : null;
      CAPS = A.capitais();
      MODOS = A.modos();
      if (!CAPS.length || !MODOS.length) return desfazer();
      var ini = A.inicial() || {};
      st.modo = MODOS.indexOf(ini.modo) >= 0 ? ini.modo : MODOS[0];
      st.capital = CAPS.indexOf(ini.capital) >= 0 ? ini.capital : CAPS[0];
      st.exp = (FEAT && FEAT.modo) || st.modo;

      var stack = document.querySelector('#plan .plan-stack');
      if (!stack) return desfazer();
      root = document.createElement('div');
      root.className = 'pv2 pv2--' + VAR;
      live = document.createElement('p');
      live.className = 'pv2-sr';
      live.setAttribute('aria-live', 'polite');
      stack.insertBefore(root, stack.firstChild);
      stack.insertBefore(live, root);
      montar();
      root.addEventListener('click', aoClicar);
      root.addEventListener('keydown', aoTeclar);
      var trocar = function () { montar(); };
      if (mq.addEventListener) mq.addEventListener('change', trocar); else mq.addListener(trocar);
      document.addEventListener('i18n:change', function () { try { montar(); } catch (e) { console.error('[planos v2]', e); } });
      window.addEventListener('resize', function () { if (VAR === 'b') moverPilula(false); });
      document.querySelectorAll('[data-camp-ir]').forEach(function (a) { a.addEventListener('click', aoIrDaTarja); });
      window.Z7PlanosV2Montado = true;
    } catch (e) {
      console.error('[planos v2]', e);
      desfazer();
    }
  }

  function comecar() {
    if (!window.Z7Planos || !window.Z7Planos.pronto) return desfazer();
    window.Z7Planos.pronto.then(iniciar, function () { desfazer(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', comecar); else comecar();
})();
