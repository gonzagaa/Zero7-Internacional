/* =====================================================================
   PLANOS — versão B ("Plano primeiro"), a seção de planos padrão do site.
   SPEC: _lab/planos-v2/SPEC-B-final.md. Visual: css/sectionPlanosV2.css
   (entra pelo css/index.css). Referências: _lab/planos-v2/ref-B-*.html.

   Ativação (trecho inline do <head> de index.html e v2/index.html):
   - põe html.planos-v2, a menos que a URL tenha ?planos=antigo;
   - define window.Z7PlanosV2Desfazer (tira a classe e a B; a seção antiga
     volta) e um prazo de 10 s para a B montar.
   Sem JavaScript a classe não existe e a seção antiga aparece.

   - Textos: só chaves de lang/*.json (via window.Z7Planos.tr).
   - Números, preços e links: data/planos.json, pelas MESMAS regras da seção
     antiga, expostas por js/sectionPlanos.js em window.Z7Planos (preço,
     riscado, selo, "2 contas", capitais permitidos, linhas com "—",
     checkout com cupom de afiliado e UTMs). Nenhuma regra
     reescrita aqui.
   - A seção antiga continua no HTML e o JS dela roda por baixo, escondida.
   - Se algo falhar ao iniciar, chama Z7PlanosV2Desfazer: #plan nunca fica
     vazia.
   ===================================================================== */
(function () {
  'use strict';
  var html = document.documentElement;
  var desfazer = function () { if (window.Z7PlanosV2Desfazer) window.Z7PlanosV2Desfazer(); };

  var A, CAMP, FEAT, CAPS, MODOS, ICONE, root, live, corpo, trilho, explicaFaixa, celular;
  // ganchos de campanha, lidos das chaves que o objeto já tem (js/campanha.js);
  // o desenho é do tema (css/campanha-<tema>.css). Sem campanha: tudo vazio.
  var SELO = null;
  var mq = window.matchMedia('(max-width: 767.98px)');
  var reduz = window.matchMedia('(prefers-reduced-motion: reduce)');
  var st = { modo: null, aberto: null, cap: null };   // cap: capital à vista no carrossel do celular

  var TOOLTIP = { com_ativacao: 'plan.tooltip_com', sem_ativacao: 'plan.tooltip_sem', liberty: 'plan.tooltip_liberty', funding_pass: 'plan.tooltip_funding' };
  var LINHA = {
    contratos: 'plan.linha_contratos', metaLucro: 'plan.linha_meta_lucro', perdaTotal: 'plan.linha_perda_total',
    drawdown: 'plan.linha_drawdown', regraConsistencia: 'plan.linha_regra_consistencia',
    recompensa: 'plan.linha_recompensa', taxaAtivacao: 'plan.linha_taxa_ativacao',
  };
  /* SPEC 6.3: o Challenge à vista, seis linhas (sem dias nem consistência).
     SPEC 6.5: o Funding (no clique; à vista no Funding Pass), seis linhas na
     mesma ordem do Challenge, para comparar linha a linha: sai a taxa de
     ativação e entra a regra de consistência, que só existe nele. As linhas de
     dias não aparecem na B. Meta de lucro não existe no Funding: "—". */
  var VIS = ['contratos', 'metaLucro', 'drawdown', 'perdaTotal', 'taxaAtivacao', 'recompensa'];
  var FUN = ['contratos', 'metaLucro', 'drawdown', 'perdaTotal', 'regraConsistencia', 'recompensa'];
  var SEM_FUNDING = { metaLucro: 1 };

  /* ---------- utilidades ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function t(k) { return A.tr(k); }
  function anunciar(txt) { if (live) live.textContent = txt; }

  /* tudo o que um card (modo × capital) mostra, pelas regras da seção antiga */
  function info(m, c) {
    var ok = A.capitalCompativelComModo(m, c);
    var fp = m === 'funding_pass';
    var cel = function (k, col) { var v = A.celula(k, col, m, c); return (v && v.valor != null) ? v.valor : '—'; };
    var ov = ((A.dados().overridesPorModo || {})[m]) || {};
    var difere = function (k) { return !!(ov[k] && ov[k].incubadora != null); };
    var taxa = cel('taxaAtivacao', 'desafio');
    var permitidos = A.capitaisPermitidos(m) || CAPS;
    return {
      m: m, c: c, ok: ok, fp: fp, temTaxa: taxa !== '—',
      nome: A.modoNome(m), rotulo: A.modoLabel(m), desc: t(TOOLTIP[m]),
      contr: cel('contratos', fp ? 'incubadora' : 'desafio'),
      preco: ok ? A.preco(m, c) : '—', de: ok ? A.precoDe(m, c) : '', selo: ok ? A.selo(m, c) : null,
      contas: ok ? A.contas(m, c) : null, href: ok ? A.checkout(m, c) : null,
      // com campanha: o cupom do plano (CAMP.cupomDe; null = sem cupom) e a linha "Restart incluso" (CAMP.restart)
      camp: !!(CAMP && CAMP.ativa),
      cupom: (CAMP && CAMP.ativa) ? A.cupom(m, c) : null,
      restart: (CAMP && CAMP.ativa && A.restart) ? A.restart(m) : null,
      ch: VIS.map(function (k) {
        var v = k === 'taxaAtivacao' ? taxa : cel(k, 'desafio');
        return { k: t(LINHA[k]), v: v, cls: v === '—' ? 'is-traco' : (k === 'taxaAtivacao' ? 'is-taxa' : '') };
      }),
      fu: FUN.map(function (k) {
        var v = SEM_FUNDING[k] ? '—' : cel(k, 'incubadora');
        return { k: t(LINHA[k]), v: v, cls: v === '—' ? 'is-traco' : (difere(k) ? 'is-forte' : '') };
      }),
      aviso: A.modoNome(m) + ': ' + permitidos.map(function (x) { return String(x).toUpperCase(); }).join(' · '),
    };
  }

  /* ---------- pedaços ---------- */
  // SPEC 5.2.4: as pílulas do caminho só quando há mais de um passo (no Funding Pass, só "Funding": somem)
  function caminhoHtml(o) {
    if (o.fp && !o.temTaxa) return '';
    var s = '<div class="pv2-caminho">';
    if (!o.fp) s += '<span class="pv2-pilula">' + esc(t('plan.card_desafio_titulo')) + '</span><span class="pv2-seta" aria-hidden="true">›</span>';
    if (o.temTaxa) s += '<span class="pv2-pilula is-taxa">' + esc(t('plan.linha_taxa_ativacao')) + '</span><span class="pv2-seta" aria-hidden="true">›</span>';
    return s + '<span class="pv2-pilula">' + esc(t('plan.card_incubadora_titulo')) + '</span></div>';
  }
  /* bloco à vista (SPEC 6.3): título da fase + linhas. Funding Pass não tem
     Challenge: mostra a lista do Funding inteira e não tem nada para abrir. */
  function faseHtml(o) {
    var L = o.fp ? o.fu : o.ch;
    return '<div class="pv2-k"><span class="pv2-k__t">' + esc(t(o.fp ? 'plan.card_incubadora_titulo' : 'plan.card_desafio_titulo')) + '</span>' +
      L.map(function (l) { return '<div class="pv2-k__i"><span>' + esc(l.k) + '</span><b class="' + l.cls + '">' + esc(l.v) + '</b></div>'; }).join('') +
      '</div>';
  }
  /* campanha no card: "Use o cupom: X" (o cupom do plano) ou, no plano sem
     cupom, "Desconto já aplicado, sem cupom"; nos planos com CAMP.restart,
     a linha discreta "Restart incluso" com o ícone de presente */
  function ofertaHtml(o) {
    if (!o.camp || !o.ok) return '';
    var s = '<div class="pv2-oferta">' + (o.cupom
      ? '<span class="pv2-oferta__cupom">' + esc(t('plan.cupom_prefixo')) + ' <b>' + esc(o.cupom) + '</b></span>'
      : '<span class="pv2-oferta__sem"><svg class="pv2-oferta__ok" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.2 4.2L19 7"/></svg><span>' + esc(A.semCupom()) + '</span></span>');
    if (o.restart) {
      s += '<span class="pv2-oferta__restart">' +
        (ICONE ? '<svg class="pv2-oferta__ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="' + esc(ICONE) + '"/></svg>' : '') +
        '<span>' + esc(o.restart) + '</span></span>';
    }
    return s + '</div>';
  }
  /* Funding no clique (SPEC 6.5): direto a lista, sem abas nem etiqueta */
  function detalhesHtml(o, aberto) {
    return '<div class="pv2-det" id="pv2-det-' + esc(o.c) + '"' + (aberto ? '' : ' inert') + '><div class="pv2-det__in"><div class="pv2-det__linhas">' +
      o.fu.map(function (l, i) {
        return '<div class="pv2-det__linha" style="--d:' + (i * 35) + 'ms"><span>' + esc(l.k) + '</span><b class="' + l.cls + '">' + esc(l.v) + '</b></div>';
      }).join('') + '</div></div></div>';
  }

  /* Botão de compra com a classe plan-card__cta (SPEC 8: gatilhos do GTM que
     usem a classe do botão antigo continuam contando o clique).
     DEPENDÊNCIA DE ORDEM: o init() de js/sectionPlanos.js guarda
     refs.cardCta = $('.plan-card__cta', secao) (o PRIMEIRO da seção) e depois
     escreve nele o href do card antigo. Duas garantias de que ele nunca pega
     um botão da B: (1) a B só monta depois de Z7Planos.pronto, que resolve no
     fim desse init(); (2) a B entra no DOM depois do card antigo (iniciar()),
     então mesmo que o init() seja refeito o primeiro .plan-card__cta continua
     sendo o antigo. Se alguma das duas mudar, a B passa a ter um link trocado:
     o teste dos 18 links (_lab, SPEC 10.7) confere os 18 hrefs e que o
     primeiro .plan-card__cta de #plan é o antigo. A classe não tem estilo no
     CSS atual (o botão antigo usa z7-btnx). */
  function cardHtml(o, i, capD, anim) {
    var dest = !!capD && o.c === capD;
    var cheio = o.ok && (dest || !capD);
    var aberto = o.ok && st.aberto === o.c;
    var cls = 'pv2-card' + (dest ? ' is-destaque' : '') + (o.ok ? '' : ' is-na') + (o.ok && o.camp && !o.cupom ? ' is-oferta' : '') + (o.fp ? ' is-fp' : '') + (aberto ? ' is-aberto' : '') + anim;
    var cta = o.ok
      ? '<a class="pv2-cta plan-card__cta ' + (cheio ? 'is-cheio' : 'is-cinza') + '" href="' + esc(o.href) + '" target="_blank" rel="noopener noreferrer"' +
        ' data-plan-capital="' + esc(o.c) + '" data-plan-modo="' + esc(o.m) + '" aria-label="' + esc(t('plan.bar_cta_aria') + ' — ' + o.nome + ' ' + o.c.toUpperCase()) + '">' + esc(t('plan.bar_cta')) + '</a>'
      : '<span class="pv2-cta is-cinza">' + esc(t('plan.bar_cta')) + '</span>';
    var mais = o.fp ? '' :
      '<button type="button" class="pv2-mais" data-acao="det" data-capital="' + esc(o.c) + '" aria-expanded="' + aberto + '" aria-controls="pv2-det-' + esc(o.c) + '">' +
      '<span class="pv2-mais__txt">' + esc(t('plan.card_incubadora_titulo')) + '</span><span class="pv2-mais__ic" aria-hidden="true">+</span></button>';
    var contas = o.contas
      ? '<div class="pv2-contas">' + (ICONE ? '<svg class="pv2-contas__ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="' + esc(ICONE) + '"/></svg>' : '') +
        '<span class="pv2-contas__n">' + esc(o.contas.n) + '</span><span class="pv2-contas__por">' + esc(o.contas.porConta) + '</span></div>'
      : '';
    var precoAria = o.de ? String(t('plan.valor_promo_aria')).replace('{de}', o.de).replace('{por}', o.preco) : o.preco;
    var precos =
      '<div class="pv2-precos"><span class="pv2-preco"' + (o.ok ? ' aria-label="' + esc(precoAria) + '"' : '') + '>' + esc(o.preco) + '</span>' +
        (o.de ? '<span class="pv2-precos__lado" aria-hidden="true"><span class="pv2-de">' + esc(o.de) + '</span>' + (o.selo ? '<span class="pv2-selo">' + esc(o.selo) + '</span>' : '') + '</span>' : '') +
      '</div>' + contas + ofertaHtml(o);
    var conteudo =
      '<div class="pv2-card__conteudo"' + (o.ok ? '' : ' inert aria-hidden="true"') + '>' +
        // bloco do preço (preço, riscado/selo, cupom e linha da campanha), na
        // linguagem da barra de título; capital indisponível fica sem o bloco
        (o.ok ? '<div class="pv2-bloco-preco">' + precos + '</div>' : precos) +
        faseHtml(o) +
        '<div class="pv2-acoes">' + cta + mais + '</div>' +
        (o.fp ? '' : detalhesHtml(o, aberto)) +
      '</div>';
    var na = o.ok ? '' :
      '<div class="pv2-na"><svg class="pv2-na__ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>' +
      '<span class="pv2-na__t">' + esc(t('plan.indisponivel')) + '</span><span class="pv2-na__sub">' + esc(o.aviso) + '</span></div>';
    return '<article class="' + cls + '" data-capital="' + esc(o.c) + '" style="--d:' + (i * 45) + 'ms">' +
      // <div>, não <header>: o CSS da seção antiga estiliza todo header dentro de #plan
      '<div class="pv2-card__barra"><span class="pv2-cap">' + esc(o.c) + '</span><span class="pv2-contr">' + esc(o.contr) + '</span></div>' +
      '<div class="pv2-card__corpo">' + conteudo + na + '</div></article>';
  }

  /* selo extra da campanha (seloExtra { chave, modos }) sobre os modos listados:
     --i0 = primeiro modo, --n = quantos; o tema posiciona e desenha. */
  function seloExtraHtml() {
    if (!SELO) return '';
    var idx = (SELO.modos || []).map(function (m) { return MODOS.indexOf(m); }).filter(function (x) { return x >= 0; });
    if (!idx.length) return '';
    var i0 = Math.min.apply(null, idx), n = Math.max.apply(null, idx) - i0 + 1;
    return '<span class="pv2-selo-extra" style="--i0:' + i0 + ';--n:' + n + '">' +
      (ICONE ? '<svg class="pv2-selo-extra__ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="' + esc(ICONE) + '"/></svg>' : '') +
      esc(t(SELO.chave)) + '</span>';
  }

  /* ---------- cena da campanha (gancho: neve.alvos com sel "#plan") ----------
     Camada decorativa vazia atrás do conteúdo (aria-hidden, sem clique):
     partículas de neve (quantas o alvo pede no desktop/celular), brilhos,
     trechos do festão (um por 160 px, refeito quando a largura muda) e o
     chão. Posição, tempo e deriva de cada partícula vão em variáveis CSS;
     forma, cor e animação são do tema. Fora da tela: #plan.pv2-fora (o tema
     pausa as animações). Não ocupa espaço no fluxo. */
  var cena = null, festao = null, ioCena = null;
  function montarCena() {
    var alvo = CAMP && CAMP.ativa && CAMP.neve && (CAMP.neve.alvos || []).filter(function (a) { return a.sel === '#plan'; })[0];
    var sec = document.getElementById('plan');
    if (!alvo || !sec) return;
    var n = (celular ? alvo.celular : alvo.desktop) || 0, s = '';
    for (var i = 0; i < n; i++) {
      var r = Math.random;
      s += '<i style="--x:' + (r() * 100).toFixed(1) + '%;--y:' + (r() * 96).toFixed(1) + '%;--s:' + (2 + Math.round(r() * 3)) + 'px;--o:' + (0.35 + r() * 0.5).toFixed(2) +
        ';--t:' + (10 + r() * 12).toFixed(1) + 's;--a:-' + (r() * 20).toFixed(1) + 's;--dx:' + Math.round(r() * 80 - 40) + 'px"></i>';
    }
    cena = document.createElement('div');
    cena.className = 'pv2-cena';
    cena.setAttribute('aria-hidden', 'true');
    cena.innerHTML = '<div class="pv2-cena__brilhos"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="pv2-cena__neve">' + s + '</div><div class="pv2-cena__festao"></div><div class="pv2-cena__chao"></div>';
    festao = cena.querySelector('.pv2-cena__festao');
    sec.insertBefore(cena, sec.firstChild);
    medirFestao();
    if ('IntersectionObserver' in window) {
      ioCena = new IntersectionObserver(function (es) { sec.classList.toggle('pv2-fora', !es[0].isIntersecting); });
      ioCena.observe(sec);
    }
  }
  function medirFestao() {
    if (!festao) return;
    var q = Math.ceil(cena.clientWidth / 160) + 1;
    if (festao.children.length !== q) festao.innerHTML = new Array(q + 1).join('<i></i>');
  }

  /* ---------- montagem ---------- */
  function montarB() {
    root.innerHTML = '';
    var grupo = document.createElement('div');
    grupo.className = 'pv2-grupo';
    if (celular) grupo.innerHTML = '<span class="pv2-rotulo-grupo">' + esc(t('plan.aria_modo')) + '</span>';
    trilho = document.createElement('div');
    trilho.className = 'pv2-trilho';
    trilho.setAttribute('role', 'group');
    trilho.setAttribute('aria-label', t('plan.aria_modo'));
    trilho.innerHTML = '<span class="pv2-trilho__pilula" aria-hidden="true"></span>' + MODOS.map(function (m) {
      // is-oferta: modos do selo extra (o tema marca cada um quando o grupo não cabe numa moldura só)
      var of = SELO && (SELO.modos || []).indexOf(m) >= 0 ? ' is-oferta' : '';
      return '<button type="button" class="pv2-trilho__item' + of + '" data-modo="' + esc(m) + '" aria-pressed="' + (m === st.modo) + '">' + esc(A.modoNome(m)) + '</button>';
    }).join('') + seloExtraHtml();
    // os mesmos --i0/--n no trilho: o tema pode marcar o grupo de modos do selo extra
    var se = trilho.querySelector('.pv2-selo-extra');
    if (se) { trilho.classList.add('tem-selo-extra'); trilho.style.cssText = se.style.cssText; }
    // SPEC 5.3: seletor e explicação num painel só (uma moldura, duas faixas)
    var painel = document.createElement('div');
    painel.className = 'pv2-painel';
    explicaFaixa = document.createElement('div');
    explicaFaixa.className = 'pv2-painel__exp';
    painel.appendChild(trilho);
    painel.appendChild(explicaFaixa);
    grupo.appendChild(painel);
    root.appendChild(grupo);
    corpo = document.createElement('div');
    corpo.className = 'pv2-corpo';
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
  // destaque.destacarCard: false (objeto da campanha) = nenhum card em destaque, todos os botões verdes
  function capDestaque() { return (FEAT && FEAT.destacarCard !== false) ? FEAT.capital : null; }
  function explicaHtml(ref, anim) {
    return '<div class="pv2-explica' + anim + '"><p class="pv2-explica__txt"><b>' + esc(ref.rotulo) + '</b><span class="pv2-barra" aria-hidden="true">|</span>' + esc(ref.desc) + '</p>' + caminhoHtml(ref) + '</div>';
  }
  function renderB(animar) {
    var m = st.modo, capD = capDestaque();
    var blocos = CAPS.map(function (c) { return info(m, c); });
    var ref = blocos[0];
    var anim = animar && !reduz.matches ? ' is-anim' : '';
    // faixa 2 do painel: só o texto troca (com a animação); painel e faixa ficam parados
    explicaFaixa.innerHTML = explicaHtml(ref, anim);
    var s = '';
    var cards = blocos.map(function (o, i) { return cardHtml(o, i, capD, anim); }).join('');
    if (celular) {
      // SPEC 6.7: carrossel com scroll-snap nativo + linha de capitais acima da trilha
      s += '<span class="pv2-rotulo-grupo">' + esc(t('plan.aria_capital')) + '</span>' +
        '<div class="pv2-carr"><div class="pv2-caps" role="group" aria-label="' + esc(t('plan.aria_capital')) + '">' +
        CAPS.map(function (c) { return '<button type="button" class="pv2-caps__item" data-cap="' + esc(c) + '" aria-pressed="' + (c === st.cap) + '">' + esc(c) + '</button>'; }).join('') +
        '</div><div class="pv2-cards pv2-trilha">' + cards + '</div></div>';
    } else {
      s += '<div class="pv2-cards">' + cards + '</div>';
    }
    corpo.innerHTML = s;
    trilha = null;
    igualarAltura(capD);
    if (celular) ligarCarrossel();
  }

  /* Mesma altura de card em todas as abas (como travarAltura da seção
     antiga): monta os cards de cada plano numa cópia invisível da grade,
     com a mesma largura, mede o mais alto e trava como min-height
     (--pv2-card-h). Antes, do mesmo jeito, o bloco do preço mais alto
     (--pv2-bloco-h): com ou sem cupom, as linhas do Challenge começam na
     mesma altura em todos os cards. Refeito só quando muda a largura ou o idioma. */
  var alturaChave = '';
  function igualarAltura(capD) {
    var cont = corpo && corpo.querySelector('.pv2-cards');
    if (!cont) return;
    var chave = cont.clientWidth + '|' + (document.documentElement.lang || '') + '|' + celular;
    if (chave === alturaChave) return;
    var med = cont.cloneNode(false);
    med.classList.add('pv2-medida');
    med.setAttribute('aria-hidden', 'true');
    med.style.boxSizing = 'border-box';
    med.style.width = cont.offsetWidth + 'px';
    corpo.appendChild(med);
    var aberto = st.aberto, max = 0, maxBloco = 0;
    var antes = [root.style.getPropertyValue('--pv2-bloco-h'), root.style.getPropertyValue('--pv2-card-h')];
    st.aberto = null;
    root.style.removeProperty('--pv2-bloco-h');
    root.style.removeProperty('--pv2-card-h');
    try {
      // faixa 2 do painel (SPEC 5.3): a altura do maior texto dos quatro planos nesta largura
      if (explicaFaixa) {
        var medE = document.createElement('div'), maxE = 0;
        medE.className = 'pv2-painel__exp pv2-medida';
        medE.setAttribute('aria-hidden', 'true');
        medE.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;box-sizing:border-box;--pv2-exp-h:0px;width:' + explicaFaixa.offsetWidth + 'px';
        root.appendChild(medE);
        MODOS.forEach(function (m) {
          medE.innerHTML = explicaHtml(info(m, CAPS[0]), '');
          maxE = Math.max(maxE, medE.firstChild.getBoundingClientRect().height);
        });
        root.removeChild(medE);
        if (maxE > 0) root.style.setProperty('--pv2-exp-h', Math.ceil(maxE) + 'px');
      }
      var htmls = MODOS.map(function (m) { return CAPS.map(function (c, i) { return cardHtml(info(m, c), i, capD, ''); }).join(''); });
      htmls.forEach(function (h) {
        med.innerHTML = h;
        [].forEach.call(med.querySelectorAll('.pv2-bloco-preco'), function (b) { maxBloco = Math.max(maxBloco, b.getBoundingClientRect().height); });
      });
      if (maxBloco > 0) root.style.setProperty('--pv2-bloco-h', Math.ceil(maxBloco) + 'px');
      htmls.forEach(function (h) {
        med.innerHTML = h;
        [].forEach.call(med.children, function (card) { max = Math.max(max, card.offsetHeight); });
      });
    } finally { st.aberto = aberto; corpo.removeChild(med); }
    if (max > 0) { root.style.setProperty('--pv2-card-h', max + 'px'); alturaChave = chave; }
    else {                                                  // nada medido (seção oculta): volta como estava
      if (antes[0]) root.style.setProperty('--pv2-bloco-h', antes[0]);
      if (antes[1]) root.style.setProperty('--pv2-card-h', antes[1]);
    }
  }

  /* ---------- carrossel do celular (SPEC 6.7): sem biblioteca ----------
     A trilha rola com scroll-snap; um listener passivo (1 por quadro) acha o
     card mais perto do centro e marca a linha de capitais. Tocar num capital rola até o card. */
  var trilha = null, quadro = 0;
  function cardNaTrilha(c) { return trilha && trilha.querySelector('.pv2-card[data-capital="' + c + '"]'); }
  function centrar(c, suave) {
    var card = cardNaTrilha(c);
    if (!card) return;
    var alvo = card.offsetLeft - (trilha.clientWidth - card.offsetWidth) / 2;
    if (suave && !reduz.matches && trilha.scrollTo) trilha.scrollTo({ left: alvo, behavior: 'smooth' });
    else trilha.scrollLeft = alvo;
  }
  function marcarAba(c) {
    if (c === st.cap) return;
    st.cap = c;
    corpo.querySelectorAll('.pv2-caps__item').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.cap === c ? 'true' : 'false'); });
  }
  function aoRolar() {
    if (quadro) return;
    quadro = requestAnimationFrame(function () {
      quadro = 0;
      if (!trilha) return;
      var meio = trilha.scrollLeft + trilha.clientWidth / 2, melhor = null, dist = Infinity;
      trilha.querySelectorAll('.pv2-card').forEach(function (card) {
        var d = Math.abs(card.offsetLeft + card.offsetWidth / 2 - meio);
        if (d < dist) { dist = d; melhor = card; }
      });
      if (melhor) marcarAba(melhor.dataset.capital);
    });
  }
  function ligarCarrossel() {
    trilha = corpo.querySelector('.pv2-trilha');
    trilha.addEventListener('scroll', aoRolar, { passive: true });
    centrar(st.cap, false);                   // já no capital certo, sem animação, antes do paint
  }
  function irParaCapital(c, foco) {
    marcarAba(c);
    centrar(c, true);
    anunciar(String(t('plan.badge')).replace('{capital}', c.toUpperCase()));
    if (foco) { var b = corpo.querySelector('.pv2-caps__item[data-cap="' + c + '"]'); if (b) b.focus({ preventScroll: true }); }
  }
  function escolherModo(m, foco) {
    if (m === st.modo) return;
    st.modo = m;
    st.aberto = null;                         // trocar de plano fecha tudo
    trilho.querySelectorAll('.pv2-trilho__item').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.modo === m ? 'true' : 'false'); });
    moverPilula(!reduz.matches);
    renderB(true);
    anunciar(A.modoNome(m) + ' — ' + A.modoLabel(m));
    if (foco) { var b = trilho.querySelector('[data-modo="' + m + '"]'); if (b) b.focus(); }
  }

  /* ---------- detalhes: abre/fecha no lugar (sem refazer o card, para animar) ---------- */
  function cardDe(c) { return corpo.querySelector('.pv2-card [data-acao="det"][data-capital="' + c + '"]'); }
  function fecharCard(btn) {
    var card = btn.closest('.pv2-card'), det = card.querySelector('.pv2-det');
    card.classList.remove('is-aberto');
    btn.setAttribute('aria-expanded', 'false');
    det.setAttribute('inert', '');
  }
  function alternarDetalhes(c) {
    if (st.aberto) { var antes = cardDe(st.aberto); if (antes) fecharCard(antes); }
    if (st.aberto === c) { st.aberto = null; return; }
    st.aberto = c;
    var btn = cardDe(c);
    if (!btn) return;
    var card = btn.closest('.pv2-card'), det = card.querySelector('.pv2-det');
    det.removeAttribute('inert');
    btn.setAttribute('aria-expanded', 'true');
    card.classList.add('is-aberto');           // as linhas entram em cascata pelo CSS (.is-aberto)
  }

  /* ---------- eventos ---------- */
  function montar() {
    celular = mq.matches;
    root.classList.toggle('is-celular', celular);
    montarB();
  }
  function aoClicar(e) {
    var el = e.target.closest('button');
    if (!el || !root.contains(el)) return;
    if (el.classList.contains('pv2-trilho__item')) return escolherModo(el.dataset.modo, false);
    if (el.classList.contains('pv2-caps__item')) return irParaCapital(el.dataset.cap, false);
    if (el.dataset.acao === 'det') return alternarDetalhes(el.dataset.capital);
  }
  function aoTeclar(e) {
    var b = e.target;
    var dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir || !b.closest) return;
    var grupo = b.closest('.pv2-trilho') || b.closest('.pv2-caps');
    if (!grupo) return;
    var itens = [].slice.call(grupo.querySelectorAll('button'));
    var i = itens.indexOf(b);
    if (i < 0) return;
    e.preventDefault();
    var alvo = itens[(i + dir + itens.length) % itens.length];
    if (grupo.classList.contains('pv2-trilho')) return escolherModo(alvo.dataset.modo, true);
    if (grupo.classList.contains('pv2-caps')) return irParaCapital(alvo.dataset.cap, true);
    alvo.click();
    alvo.focus();
  }
  // tarja e faixa da campanha: cada bloco abre o plano dele (data-camp-ir="<modo>"; vazio = o do destaque). Na tarja, o <a href="#plan"> rola sozinho
  function aoIrDaTarja(e) {
    var m = e.currentTarget.getAttribute('data-camp-ir') || (FEAT && FEAT.modo);
    if (m && MODOS.indexOf(m) >= 0) escolherModo(m, false);
  }

  /* ---------- topo (SPEC 5.1): título à esquerda e a faixa da campanha à
     direita. Reaproveita a PRÓPRIA faixa (.zbk-faixa): o elemento é só
     reposicionado para dentro do cabeçalho do título, então o timer e o
     copiar continuam sendo os de js/campanhaTarja.js (que guarda referências
     aos elementos, não à posição). Z7PlanosV2Restaurar (chamado pelo desfazer
     do <head>) devolve tudo. ---------- */
  var topo = null;
  function montarTopo() {
    var sec = document.getElementById('plan');
    var cab = sec && sec.querySelector('.wrapper > header');
    var faixa = sec && sec.querySelector('.zbk-faixa');
    if (!cab) return;
    cab.classList.add('pv2-topo');
    topo = { cab: cab, faixa: null };
    if (!faixa || !(CAMP && CAMP.ativa)) return;   // sem campanha: só o título
    topo.faixa = faixa;
    topo.casa = faixa.parentNode;
    topo.depois = faixa.nextSibling;
    cab.appendChild(faixa);
  }
  window.Z7PlanosV2Restaurar = function () {
    if (ioCena) { ioCena.disconnect(); ioCena = null; }
    if (cena && cena.parentNode) { cena.parentNode.classList.remove('pv2-fora'); cena.parentNode.removeChild(cena); }
    cena = festao = null;
    if (!topo) return;
    topo.cab.classList.remove('pv2-topo');
    if (topo.faixa && topo.casa) topo.casa.insertBefore(topo.faixa, topo.depois && topo.depois.parentNode === topo.casa ? topo.depois : null);
    topo = null;
  };

  function iniciar(ok) {
    try {
      if (window.Z7PlanosV2Falhou) return;            // o <head> já desfez (tempo esgotado)
      if (!ok) return desfazer();
      A = window.Z7Planos;
      CAMP = A.campanha();
      FEAT = (CAMP && CAMP.ativa && CAMP.destaque) ? CAMP.destaque : null;
      ICONE = (CAMP && (CAMP.icone || (CAMP.contas && CAMP.contas.icone))) || null;
      var on = !!(CAMP && CAMP.ativa);
      SELO = (on && CAMP.seloExtra && CAMP.seloExtra.chave) ? CAMP.seloExtra : null;
      CAPS = A.capitais();
      MODOS = A.modos();
      if (!CAPS.length || !MODOS.length) return desfazer();
      var ini = A.inicial() || {};
      st.modo = MODOS.indexOf(ini.modo) >= 0 ? ini.modo : MODOS[0];
      st.cap = CAPS.indexOf(ini.capital) >= 0 ? ini.capital : CAPS[0];   // carrossel abre no capital inicial do site

      var stack = document.querySelector('#plan .plan-stack');
      if (!stack) return desfazer();
      root = document.createElement('div');
      root.className = 'pv2';
      // A B entra DEPOIS do card antigo (escondido; na tela nada muda): assim o
      // primeiro .plan-card__cta de #plan é sempre o botão antigo, seja quando
      // for que o sectionPlanos.js o procure (ver o comentário em cardHtml).
      var velho = stack.querySelector('.plan-card');
      stack.insertBefore(root, velho ? velho.nextSibling : stack.firstChild);
      // o CSS da B veio? (marcador em css/sectionPlanosV2.css) — sem ele, a B não aparece crua
      if (getComputedStyle(root).getPropertyValue('--pv2-css').trim() !== '1') return desfazer();
      live = document.createElement('p');
      live.className = 'pv2-sr';
      live.setAttribute('aria-live', 'polite');
      stack.insertBefore(live, root);
      montar();
      montarTopo();
      montarCena();
      root.addEventListener('click', aoClicar);
      root.addEventListener('keydown', aoTeclar);
      var trocar = function () { try { montar(); } catch (e) { console.error('[planos B]', e); } };
      if (mq.addEventListener) mq.addEventListener('change', trocar); else mq.addListener(trocar);
      document.addEventListener('i18n:change', trocar);
      window.addEventListener('resize', function () { moverPilula(false); medirFestao(); igualarAltura(capDestaque()); });
      // as fontes mudam a altura das linhas: mede de novo quando chegam
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { alturaChave = ''; igualarAltura(capDestaque()); });
      document.querySelectorAll('[data-camp-ir]').forEach(function (a) { a.addEventListener('click', aoIrDaTarja); });
      html.classList.add('pv2-pronto');               // some o esqueleto
      window.Z7PlanosV2Montado = true;
    } catch (e) {
      console.error('[planos B]', e);
      desfazer();
    }
  }

  function comecar() {
    if (window.Z7PlanosV2Falhou || !html.classList.contains('planos-v2')) return;   // ?planos=antigo ou já desfeito
    if (!window.Z7Planos || !window.Z7Planos.pronto) return desfazer();
    window.Z7Planos.pronto.then(iniciar, function () { desfazer(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', comecar); else comecar();
})();
