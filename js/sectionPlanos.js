(() => {
  const SECTION_SELECTOR = '#plan';
  // Resolve relativo ao proprio script, para funcionar em paginas de subpastas (ex: /v2)
  const JSON_PATH = (document.currentScript && document.currentScript.src)
    ? new URL('../data/planos.json', document.currentScript.src).href
    : './data/planos.json';

  // Tópicos do card — cada linha lê os DOIS valores (.desafio e .incubadora).
  // Desafio e Conta Remunerada exibem exatamente os mesmos tópicos, na mesma ordem.
  const LINHAS = [
    { key: 'contratos',         i18nKey: 'plan.linha_contratos',           fonte: 'capital' },
    { key: 'minimoDias',        i18nKey: 'plan.linha_minimo_dias',         fonte: 'fixa' },
    { key: 'maximoDias',        i18nKey: 'plan.linha_maximo_dias',         fonte: 'fixa' },
    { key: 'metaLucro',         i18nKey: 'plan.linha_meta_lucro',          fonte: 'capital' },
    { key: 'drawdown',          i18nKey: 'plan.linha_drawdown',            fonte: 'fixa' },
    { key: 'perdaTotal',        i18nKey: 'plan.linha_perda_total',         fonte: 'capital' },
    { key: 'taxaAtivacao',      i18nKey: 'plan.linha_taxa_ativacao',       fonte: 'capital' },
    { key: 'regraConsistencia', i18nKey: 'plan.linha_regra_consistencia',  fonte: 'fixa' },
    { key: 'recompensa',        i18nKey: 'plan.linha_recompensa',          fonte: 'fixa' },
  ];

  // Modos de compra → chaves de preço/checkout no JSON
  const MODO_PRECO    = { com_ativacao: 'comAtivacao',   sem_ativacao: 'semAtivacao',   funding_pass: 'fundingPass',   liberty: 'liberty' };
  const MODO_PRECO_DE = { com_ativacao: 'comAtivacaoDe', sem_ativacao: 'semAtivacaoDe', funding_pass: 'fundingPassDe', liberty: 'libertyDe' };
  const MODO_LABEL    = { com_ativacao: 'plan.modo_label_com', sem_ativacao: 'plan.modo_label_sem', funding_pass: 'plan.modo_label_funding', liberty: 'plan.modo_label_liberty' };
  // Modos em que a taxa de ativação NÃO se aplica (vira "—")
  const MODOS_SEM_TAXA = new Set(['sem_ativacao', 'funding_pass', 'liberty']);
  // Capitais disponíveis por modo. Omissão = todos os capitais servem.
  const CAPITAIS_POR_MODO = {
    liberty: ['25k', '50k', '100k'],
  };

  // Valores de placeholder no JSON que nunca devem aparecer crus
  const PLACEHOLDERS = new Set(['---', '—', '']);

  /* ============================================================
     Afiliação 4selet — cupom por URL propagado ao checkout
     - Chega em: ?coupon_code=XXX (também aceita coupon/cupom/cupon)
     - Persiste em sessionStorage (dura enquanto a aba está aberta)
     - Sai no checkout com nome traduzido por idioma:
         pt → ?cupom=  |  en → ?coupon=  |  es → ?cupon=
     ============================================================ */
  const COUPON_STORAGE_KEY = 'z7_affiliate_coupon';
  const COUPON_URL_KEYS = ['coupon_code', 'coupon', 'cupom', 'cupon'];
  const COUPON_PARAM_BY_LANG = { pt: 'cupom', en: 'coupon', es: 'cupon' };

  function captureAffiliateCoupon() {
    try {
      const params = new URLSearchParams(window.location.search);
      for (const key of COUPON_URL_KEYS) {
        const raw = params.get(key);
        const value = raw && raw.trim();
        if (value) {
          sessionStorage.setItem(COUPON_STORAGE_KEY, value);
          return value;
        }
      }
      return sessionStorage.getItem(COUPON_STORAGE_KEY) || null;
    } catch (_) {
      return null;
    }
  }

  function getAffiliateCoupon() {
    try { return sessionStorage.getItem(COUPON_STORAGE_KEY); }
    catch (_) { return null; }
  }

  function couponParamName() {
    return COUPON_PARAM_BY_LANG[getCurrentLang()] || 'coupon';
  }

  function appendCoupon(href) {
    const coupon = getAffiliateCoupon();
    if (!coupon || !href) return href;
    const sep = href.includes('?') ? '&' : '?';
    return `${href}${sep}${encodeURIComponent(couponParamName())}=${encodeURIComponent(coupon)}`;
  }

  // Parâmetros de campanha (UTMs, fbclid, sck...) — ver js/utmForward.js.
  // Roda depois do cupom e nunca sobrescreve parâmetro já presente no link.
  function appendTracking(href) {
    if (!href) return href;
    try {
      return (window.Z7Tracking && window.Z7Tracking.decorate)
        ? window.Z7Tracking.decorate(href)
        : href;
    } catch (_) {
      return href;
    }
  }

  function getCurrentLang() {
    return (window.i18n && window.i18n.getLang && window.i18n.getLang()) || 'pt';
  }
  function tr(key) {
    return (window.i18n && window.i18n.t) ? window.i18n.t(key) : key;
  }
  function pick(value) {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'object') {
      const lang = getCurrentLang();
      return value[lang] || value.pt || value.en || value.es || '';
    }
    return String(value);
  }

  const EASE_OUT = 'cubic-bezier(0.4, 0, 0.2, 1)';
  const ROW_STAGGER_MS = 40;

  const state = {
    dados: null,
    capital: '25k',
    modo: 'com_ativacao',
  };

  const refs = {};
  const swapAnims = new WeakMap();
  let cardAnim = null;
  let prefersReducedMotion = false;
  let resizeRaf = null;

  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  async function carregarDados() {
    const resp = await fetch(JSON_PATH, { cache: 'no-cache' });
    if (!resp.ok) throw new Error(`Falha ao carregar planos.json (${resp.status})`);
    return resp.json();
  }

  function obterCelula(key, fonte) {
    // Fonte da célula: condicoesFixas (compartilhada) ou capitais[capital].
    const base = fonte === 'fixa'
      ? state.dados.condicoesFixas[key]
      : state.dados.capitais[state.capital][key];

    // Override por modo — aplica-se a QUALQUER célula, independente da
    // fonte. Ex.: Liberty muda drawdown/regra na incubadora (célula fixa)
    // E também limita perdaTotal.incubadora a $1.497 (célula por capital).
    // Merge superficial: só substitui as colunas listadas no override.
    // Nome antigo `condicoesFixasPorModo` é aceito como fallback pra não
    // quebrar caso o JSON esteja em transição.
    const overridesMap = state.dados.overridesPorModo
      || state.dados.condicoesFixasPorModo
      || null;
    const blocoMode = overridesMap && overridesMap[state.modo];
    const override = blocoMode && blocoMode[key];

    return override ? Object.assign({}, base, override) : base;
  }

  // Retorna a lista de capitais aceitos para o modo atual, ou null quando
  // todos servem (modo sem restrição).
  function capitaisPermitidos(modo) {
    return CAPITAIS_POR_MODO[modo] || null;
  }

  function capitalCompativelComModo(modo, capital) {
    const permitidos = capitaisPermitidos(modo);
    return !permitidos || permitidos.includes(capital);
  }

  function modoLabelTexto() {
    return tr(MODO_LABEL[state.modo] || 'plan.modo_label_com');
  }

  function precoTexto() {
    const { precos } = state.dados.capitais[state.capital];
    return precos[MODO_PRECO[state.modo]] || precos.comAtivacao;
  }

  function precoOriginalTexto() {
    const { precos } = state.dados.capitais[state.capital];
    return precos[MODO_PRECO_DE[state.modo]] || '';
  }

  // Nome do plano (fixo — vem do rótulo do toggle, sem as tags) + capital → "Funding Pass 25k"
  function modoNome() {
    const map = {
      com_ativacao: 'plan.modo_com.html',
      sem_ativacao: 'plan.modo_sem.html',
      funding_pass: 'plan.modo_funding.html',
      liberty:      'plan.modo_liberty.html',
    };
    return String(tr(map[state.modo] || 'plan.modo_com.html')).replace(/<[^>]*>/g, '').trim();
  }

  function badgeTexto() {
    return `${modoNome()} ${state.capital}`;
  }

  function checkoutHref() {
    const capital = state.dados?.capitais?.[state.capital];
    if (!capital?.checkout) return null;
    const base = capital.checkout[MODO_PRECO[state.modo]] || capital.checkout.comAtivacao;
    return appendTracking(appendCoupon(base));
  }

  /* ============================================================
     Desconto dinâmico (pill) — parse de valores BR "$1.497,00"
     ============================================================ */
  function parseBRL(str) {
    if (typeof str !== 'string') return NaN;
    const limpo = str.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.');
    return parseFloat(limpo);
  }

  function descontoPct() {
    const de = parseBRL(precoOriginalTexto());
    const por = parseBRL(precoTexto());
    if (!isFinite(de) || !isFinite(por) || de <= 0 || por <= 0 || por >= de) return null;
    return Math.round((1 - por / de) * 100);
  }

  /* ============================================================
     Segmented control — blob deslizante
     ============================================================ */
  function posicionarBlob(seg) {
    if (!seg) return;
    const blob = $('.seg__blob', seg);
    const ativo = $('.seg__option.selecionado', seg);
    if (!blob || !ativo) return;
    const x = ativo.offsetLeft;
    const w = ativo.offsetWidth;
    blob.style.transform = `translate3d(${x}px, 0, 0)`;
    blob.style.width = `${w}px`;
  }

  function ativarSeg(seg) {
    if (!seg) return;
    posicionarBlob(seg);
    requestAnimationFrame(() => {
      seg.dataset.ready = 'true';
    });
  }

  function atualizarSelecionado(opcoes, alvo, classeAtiva = 'selecionado') {
    opcoes.forEach((opt) => {
      const ativo = opt === alvo;
      opt.classList.toggle(classeAtiva, ativo);
      opt.setAttribute('aria-checked', ativo ? 'true' : 'false');
      opt.tabIndex = ativo ? 0 : -1;
    });
  }

  /* ============================================================
     Animações utilitárias
     ============================================================ */
  function safeCancel(animation) {
    if (!animation) return;
    try { animation.commitStyles(); } catch (_) {}
    try { animation.cancel(); } catch (_) {}
  }

  async function fadeScaleSwap(el, novoTexto, opts = {}) {
    if (!el) return;
    if (el.textContent === novoTexto) return;

    const outDur = opts.outDur ?? 150;
    const inDur = opts.inDur ?? 180;
    const scale = opts.scale ?? 0.94;

    safeCancel(swapAnims.get(el));
    swapAnims.delete(el);

    if (prefersReducedMotion) {
      el.textContent = novoTexto;
      return;
    }

    const out = el.animate(
      [
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: `scale(${scale})` },
      ],
      { duration: outDur, easing: EASE_OUT, fill: 'forwards' }
    );
    swapAnims.set(el, out);

    try { await out.finished; } catch (_) { return; }

    el.textContent = novoTexto;

    const inAnim = el.animate(
      [
        { opacity: 0, transform: `scale(${scale})` },
        { opacity: 1, transform: 'scale(1)' },
      ],
      { duration: inDur, easing: EASE_OUT, fill: 'forwards' }
    );
    swapAnims.set(el, inAnim);

    try {
      await inAnim.finished;
      try { inAnim.commitStyles(); } catch (_) {}
      inAnim.cancel();
    } catch (_) { return; }

    if (swapAnims.get(el) === inAnim) swapAnims.delete(el);
  }

  /* ============================================================
     Card — valores por tópico + montagem (desktop e mobile)
     ============================================================ */
  function valorMonetario(v) {
    return typeof v === 'string' && v.trim().startsWith('$');
  }

  // Resolve texto/tratamento de uma célula (por tópico e coluna).
  // Sem esconder linha — a paridade dos 8 tópicos é obrigatória.
  function valorCelula(key, cel, coluna) {
    let valor = pick(cel[coluna]);
    let highlight = false;
    let sublabel = '';
    const ehPlaceholder = PLACEHOLDERS.has(String(valor).trim());

    if (coluna === 'desafio') {
      // Taxa de ativação não se aplica em "sem taxa" nem no Funding Pass
      if (key === 'taxaAtivacao' && MODOS_SEM_TAXA.has(state.modo)) {
        valor = '—';
      } else if (ehPlaceholder) {
        valor = '—';   // ex.: Regra de consistência no Desafio
      }
    } else {
      // Coluna Incubadora — nunca mostrar "---" cru
      if (key === 'maximoDias' && ehPlaceholder) {
        valor = tr('plan.valor_sem_limite');          // "Sem limite de dias"
        highlight = true;
      } else if (key === 'recompensa') {
        highlight = true;                              // 90% em destaque verde (só o número)
      } else if (ehPlaceholder) {
        valor = '—';   // ex.: Meta de lucro / Taxa de ativação na Incubadora
      }
    }

    // No modo Funding Pass, a fase de challenge é pulada — todos os itens ficam riscados
    const strike = coluna === 'desafio' && state.modo === 'funding_pass';

    // Valor promocional: se a célula tiver "<coluna>De" (ex.: taxaAtivacao.desafioDe),
    // mostra o antigo riscado ao lado do novo. Não vale para "—" nem no modo riscado.
    const deRaw = cel[coluna + 'De'];
    const antes = (deRaw != null && !strike && valor !== '—' && !PLACEHOLDERS.has(String(valor).trim()))
      ? pick(deRaw) : '';

    return { valor, highlight, sublabel, strike, antes, currency: valorMonetario(valor) };
  }

  // Conteúdo "de/por" de uma célula promocional:
  // <span .plan-card__promo-val><s>antigo</s><span>novo</span></span>
  // (o invólucro alinha os dois pela linha de base; a caixa só o centraliza)
  function preencherPromo(el, antes, valor) {
    el.textContent = '';
    const par = document.createElement('span');
    par.className = 'plan-card__promo-val';
    par.setAttribute('aria-hidden', 'true');
    const de = document.createElement('s');
    de.className = 'plan-card__antes';
    de.textContent = antes;
    const por = document.createElement('span');
    por.className = 'plan-card__novo';
    por.textContent = valor;
    par.append(de, por);
    el.append(par);
    el.setAttribute('aria-label',
      String(tr('plan.valor_promo_aria')).replace('{de}', antes).replace('{por}', valor));
  }

  // ---- Mobile: dois painéis, cada um com seus próprios rótulos ----
  function montarLista(ul, coluna) {
    if (!ul) return;
    ul.innerHTML = '';

    LINHAS.forEach(({ key, i18nKey, fonte }, i) => {
      const cel = obterCelula(key, fonte);
      const { valor, highlight, sublabel, strike, antes, currency } = valorCelula(key, cel, coluna);

      const li = document.createElement('li');
      li.className = 'plan-card__item'
        + (highlight ? ' plan-card__item--highlight' : '')
        + (strike ? ' plan-card__item--strike' : '')
        + (antes ? ' plan-card__item--promo' : '');
      li.style.setProperty('--row-index', i);

      const labelEl = document.createElement('span');
      labelEl.className = 'plan-card__item-label';
      labelEl.textContent = tr(i18nKey);

      const valueEl = document.createElement('span');
      valueEl.className = 'plan-card__item-value' + (currency ? ' plan-card__item-value--currency' : '');
      if (antes) preencherPromo(valueEl, antes, valor);
      else valueEl.append(valor);
      if (sublabel) {
        const sub = document.createElement('small');
        sub.className = 'plan-card__item-sub';
        sub.textContent = sublabel;
        valueEl.appendChild(sub);
      }

      li.appendChild(labelEl);
      li.appendChild(valueEl);
      ul.appendChild(li);
    });
  }

  // ---- Desktop: comparação de 3 colunas [Desafio · rótulo · Incubadora] ----
  function compareRotulo(texto) {
    const el = document.createElement('span');
    el.className = 'plan-card__clabel';
    el.textContent = texto;
    return el;
  }

  function compareValor(side, data) {
    // Valores longos ganham fonte menor p/ caber em UMA linha no box de largura fixa
    const longo = String(data.valor).length > 14;
    const el = document.createElement('span');
    el.className = `plan-card__cval plan-card__cval--${side}`
      + (data.highlight ? ' plan-card__cval--highlight' : '')
      + (data.currency ? ' plan-card__cval--currency' : '')
      + (longo ? ' plan-card__cval--long' : '')
      + (data.strike ? ' plan-card__cval--strike' : '')
      + (data.antes ? ' plan-card__cval--promo' : '');
    if (data.antes) preencherPromo(el, data.antes, data.valor);
    else el.textContent = data.valor;
    return el;
  }

  function compareCabecalho(cls, texto, decorativo) {
    const el = document.createElement('span');
    el.className = 'plan-card__chead ' + cls;
    if (decorativo) el.setAttribute('aria-hidden', 'true');
    el.textContent = texto;
    return el;
  }

  function montarCompare() {
    const grid = refs.compareGrid;
    if (!grid) return;
    grid.innerHTML = '';

    // Cabeçalhos sobre as colunas de valor + seta ao centro
    grid.appendChild(compareCabecalho('plan-card__chead--challenge', tr('plan.card_desafio_titulo')));
    grid.appendChild(compareCabecalho('plan-card__chead--flow', '→', true));
    grid.appendChild(compareCabecalho('plan-card__chead--reward', tr('plan.card_incubadora_titulo')));

    LINHAS.forEach(({ key, i18nKey, fonte }) => {
      const cel = obterCelula(key, fonte);
      grid.appendChild(compareValor('challenge', valorCelula(key, cel, 'desafio')));
      grid.appendChild(compareRotulo(tr(i18nKey)));
      grid.appendChild(compareValor('reward', valorCelula(key, cel, 'incubadora')));
    });
  }

  async function renderCard({ animar = true } = {}) {
    const rebuild = () => {
      montarCompare();
      montarLista(refs.listaDesafio, 'desafio');
      montarLista(refs.listaIncubadora, 'incubadora');
      if (refs.card) {
        refs.card.dataset.capital = state.capital;
        refs.card.dataset.mode = state.modo;
      }
    };

    const wrapper = refs.comparison;

    if (!animar || prefersReducedMotion || !wrapper) {
      safeCancel(cardAnim);
      cardAnim = null;
      rebuild();
      return;
    }

    safeCancel(cardAnim);
    cardAnim = null;

    const out = wrapper.animate(
      [
        { opacity: 1, transform: 'translateY(0)' },
        { opacity: 0, transform: 'translateY(8px)' },
      ],
      { duration: 200, easing: EASE_OUT, fill: 'forwards' }
    );
    cardAnim = out;

    try { await out.finished; } catch (_) { return; }

    rebuild();

    try { out.commitStyles(); } catch (_) {}
    out.cancel();

    const inWrapper = wrapper.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 240, easing: EASE_OUT, fill: 'forwards' }
    );
    cardAnim = inWrapper;

    try {
      await inWrapper.finished;
      try { inWrapper.commitStyles(); } catch (_) {}
      inWrapper.cancel();
    } catch (_) { return; }

    if (cardAnim === inWrapper) cardAnim = null;
  }

  /* ============================================================
     Render do card
     ============================================================ */
  function renderPreco({ animar = true } = {}) {
    if (!refs.cardPrice) return;
    const texto = precoTexto();
    if (animar) fadeScaleSwap(refs.cardPrice, texto, { scale: 0.95 });
    else refs.cardPrice.textContent = texto;
  }

  function renderLabel({ animar = true } = {}) {
    if (!refs.cardMode) return;
    const texto = modoLabelTexto();
    if (animar) fadeScaleSwap(refs.cardMode, texto, { outDur: 100, inDur: 120, scale: 0.98 });
    else refs.cardMode.textContent = texto;
  }

  function renderPrecoOriginal({ animar = true } = {}) {
    if (!refs.cardPriceFrom) return;
    const texto = precoOriginalTexto();
    if (!texto) {
      // Sem preço "de": esconde riscado + pill (a linha inteira some)
      refs.cardPriceFrom.textContent = '';
      refs.cardPriceFrom.hidden = true;
      if (refs.cardPriceLine) refs.cardPriceLine.hidden = true;
      return;
    }
    if (refs.cardPriceLine) refs.cardPriceLine.hidden = false;
    refs.cardPriceFrom.hidden = false;
    if (animar) fadeScaleSwap(refs.cardPriceFrom, texto, { outDur: 130, inDur: 160, scale: 0.96 });
    else refs.cardPriceFrom.textContent = texto;
  }

  function renderBadge({ animar = true } = {}) {
    if (!refs.cardBadge) return;
    const texto = badgeTexto();
    if (animar) fadeScaleSwap(refs.cardBadge, texto, { outDur: 100, inDur: 120, scale: 0.98 });
    else refs.cardBadge.textContent = texto;
  }

  function renderCheckoutHref() {
    if (!refs.cardCta) return;
    const href = checkoutHref();
    if (href) refs.cardCta.setAttribute('href', href);
  }

  // Cupom exibido no card fora de campanha (com campanha no ar, vale o
  // código do objeto da campanha: js/campanha.js).
  // Mantenho o mapa por modo pra facilitar quando voltar a ter cupom
  // diferente por produto.
  const PLAN_CUPOM = {
    com_ativacao: 'BLACK07',
    sem_ativacao: 'BLACK07',
    funding_pass: 'BLACK07',
    liberty:      'BLACK07',
  };
  // com campanha no ar, o código vem do objeto da campanha (js/campanha.js):
  // CAMP.cupomDe(modo, capital) = o cupom desse plano, ou null = plano SEM
  // cupom (o preço do planos.json já é o da oferta)
  function cupomDo(modo, capital) {
    if (CAMP) return CAMP.cupomDe ? CAMP.cupomDe(modo, capital) : (CAMP.cupom || null);
    return PLAN_CUPOM[modo] || 'BLACK07';
  }
  function renderCupom() {
    if (!refs.cardCupom) return;
    const code = cupomDo(state.modo, state.capital);
    // plano sem cupom: "Desconto já aplicado, sem cupom" no lugar do cupom
    refs.cardCupom.classList.toggle('is-sem', !code);
    refs.card.classList.toggle('is-oferta', !!CAMP && !code);
    if (!code) {
      refs.cardCupom.textContent = tr(TXT.semCupom || 'oferta.sem_cupom');
    } else {
      const t = tr('plan.cupom_prefixo');
      const prefixo = t && t !== 'plan.cupom_prefixo' ? t : 'Use o cupom:';
      refs.cardCupom.innerHTML = `${prefixo} <b>${code}</b>`;
    }
    renderRestart();
  }
  // linha discreta "Restart incluso" (CAMP.restart { chave, modos }), logo
  // abaixo do cupom. Fora dos modos ela fica vazia mas ocupa o lugar (a
  // altura do card é travada na maior combinação: travarAltura).
  function renderRestart() {
    if (!refs.cardRestart) return;
    const on = RESTART.modos.includes(state.modo);
    refs.cardRestart.classList.toggle('is-on', on);
    refs.cardRestart.setAttribute('aria-hidden', on ? 'false' : 'true');
    refs.cardRestart.textContent = tr(RESTART.chave);
  }

  /* ============================================================
     Campanha (js/campanha.js) — selos do card + destaque opcional.
     Os selos mostram SEMPRE o desconto real calculado do planos.json.
     Duas flags independentes no objeto de campanha:
       - selecionarPorPadrao: abre a seção no capital (e modo, se
         definido) alvo + CTA da tarja força esse capital em #plan.
       - destacarVisualmente: liga o anel âmbar, selo "-XX%" flutuante
         e o card dourado do capital destacado.
     E os planos "black" (CAMP.black.modos): ver montarBlack().
     Sem campanha ativa, nada disto roda e nada é criado.
     ============================================================ */
  const CAMP = (window.Z7_CAMPANHA && window.Z7_CAMPANHA.ativa) ? window.Z7_CAMPANHA : null;
  const BLACK = (CAMP && CAMP.black && Array.isArray(CAMP.black.modos)) ? CAMP.black.modos : [];
  const ehModoBlack = (modo) => BLACK.includes(modo);
  // card especial (fibra, fio, selo vazando): desligável por CAMP.black.card = false;
  // o grupo de abas destacado continua valendo para BLACK.
  const CARD_ESPECIAL = BLACK.length > 0 && !(CAMP && CAMP.black && CAMP.black.card === false);
  // 2º selo ao lado do nome do plano (ex.: "COMPRE 1, LEVE 2")
  const SELO_EXTRA = (CAMP && CAMP.seloExtra && Array.isArray(CAMP.seloExtra.modos)) ? CAMP.seloExtra : null;
  // card embrulhado para presente (CAMP.presente): fita na moldura + laço
  const PRESENTE = (CAMP && CAMP.presente && Array.isArray(CAMP.presente.modos)) ? CAMP.presente : null;
  // textos do card especial (chaves de i18n no objeto; padrão = Planos Black)
  const TXT = Object.assign({
    grupo: ['camp.card_label', 'camp.sem_colchao'], lacre: 'camp.sem_colchao', sr: 'camp.sem_colchao',
  }, (CAMP && CAMP.textos) || {});
  const LACRE = Object.assign({ svg: '#z7-lacre', marca: '' }, (CAMP && CAMP.lacre) || {});
  // "Compre 1, leve 2": n contas ao lado do preço + preço por conta
  const CONTAS = (CAMP && CAMP.contas && Array.isArray(CAMP.contas.modos)) ? CAMP.contas : null;
  // "Restart incluso": linha discreta no card nesses modos
  const RESTART = (CAMP && CAMP.restart && Array.isArray(CAMP.restart.modos) && CAMP.restart.chave) ? CAMP.restart : null;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // <svg viewBox="0 0 120 120"><use href="#z7-lacre"/></svg> (símbolo definido na tarja)
  function lacreSvg(cls) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', '0 0 120 120');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', LACRE.svg);
    svg.appendChild(use);
    return svg;
  }
  function el(tag, cls, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  /* ============================================================
     PLANOS BLACK — monta tudo a partir de CAMP.black.modos (1x, antes do
     1º render). Nada aqui entra no fluxo do layout além do grupo de abas,
     cujo espaço o CSS já reservou desde o 1º frame (html.camp-black).
     ============================================================ */
  function montarBlack() {
    // 1. Seletor: agrupa as abas black num container com moldura + rótulo
    const itens = refs.botoesModo
      .filter((b) => ehModoBlack(b.dataset.mode))
      .map((b) => b.closest('.mode-toggle__item'))
      .filter(Boolean);
    if (itens.length) {
      const grupo = el('div', 'mt-black', { role: 'group' });
      const rot = el('span', 'mt-black__rot', { 'aria-hidden': 'true' });
      grupo.append(el('i', 'mt-black__fibra', { 'aria-hidden': 'true' }), el('i', 'mt-black__ring', { 'aria-hidden': 'true' }), rot);
      itens[0].before(grupo);
      itens.forEach((it) => grupo.appendChild(it));
      refs.mtGrupo = grupo;
      refs.mtRot = rot;
    }

    // 2. Card: camadas de efeito (atrás do conteúdo), borda e o lacre "SEM COLCHÃO"
    if (!CARD_ESPECIAL) return;
    const fx = el('div', 'bc-fx', { 'aria-hidden': 'true' });
    refs.bcSpec = el('i', 'bc-spec');
    fx.append(el('i', 'bc-fibra'), refs.bcSpec, el('i', 'bc-sweep'), el('i', 'bc-impacto'));
    const ring = el('div', 'bc-ring', { 'aria-hidden': 'true' });

    // Lacre visual; para o leitor de tela a condição vai no nome do card (textosBlack).
    const lacre = el('div', 'bc-lacre', { 'aria-hidden': 'true' });
    refs.bcLacreTxt = el('span', 'bc-lacre__txt');
    lacre.append(lacreSvg('bc-lacre__svg'), el('i', 'bc-lacre__brilho'), refs.bcLacreTxt);
    refs.bcSr = el('span', 'camp-sr');
    refs.card.append(fx, ring, lacre);
    if (refs.cardBadge) refs.cardBadge.after(refs.bcSr);
  }

  // Textos do card especial (rodam a cada render, inclusive na troca de idioma).
  // Chaves em CAMP.textos: Planos Black = "BLACK • SEM COLCHÃO"; Em Dobro = "COMPRE 1, LEVE 2".
  function textosBlack() {
    const grupo = [].concat(TXT.grupo).map((k) => tr(k));
    const lacre = tr(TXT.lacre);
    if (refs.mtGrupo) {
      refs.mtGrupo.setAttribute('aria-label', grupo.join(' · '));
      const partes = [];
      grupo.forEach((t, i) => {
        if (i) partes.push(el('i', 'mt-black__dot', { 'aria-hidden': 'true' }));
        partes.push(document.createTextNode(t));
      });
      refs.mtRot.replaceChildren(...partes);
    }
    if (refs.bcLacreTxt) {
      if (LACRE.marca) {
        const marca = el('b', 'bc-lacre__marca');
        marca.textContent = LACRE.marca;
        const txt = el('span', 'bc-lacre__sub');
        txt.textContent = lacre;
        refs.bcLacreTxt.replaceChildren(marca, txt);
      } else refs.bcLacreTxt.textContent = lacre;
    }
    if (refs.bcSr) refs.bcSr.textContent = ehModoBlack(state.modo) ? ` (${tr(TXT.sr)})` : '';
  }

  /* ---------- n contas + preço por conta (CAMP.contas) ----------
     O preço ganha um invólucro com o bloco "2 contas / $X por conta" ao
     lado (mais baixo que o preço: a altura do card não muda). Fora dos
     modos da oferta o bloco fica invisível mas OCUPA o lugar: o preço não
     anda e a largura do card não muda ao trocar de aba. */
  function formatarUSD(v) {
    const [int, dec] = v.toFixed(2).split('.');
    return '$' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec;
  }
  function montarContas() {
    if (!CONTAS || !refs.cardPrice) return;
    const valor = el('span', 'bc-valor');
    refs.cardPrice.before(valor);
    valor.appendChild(refs.cardPrice);
    refs.bcContas = el('span', 'bc-contas');
    refs.bcContasN = el('span', 'bc-contas__n');
    refs.bcContasPor = el('span', 'bc-contas__por');
    refs.bcContas.append(refs.bcContasN, el('span', 'bc-contas__sep', { 'aria-hidden': 'true' }), refs.bcContasPor);
    if (CONTAS.icone) refs.bcContas.prepend(svgUse('bc-contas__ic', '0 0 24 24', CONTAS.icone));
    valor.appendChild(refs.bcContas);
  }
  /* ---------- card embrulhado (CAMP.presente) ----------
     Só camadas absolutas dentro do card, sem eventos (não ocupam layout):
     moldura de papel de presente (dentro do padding), quatro pedaços de fita
     cruzando a moldura, montinhos de neve na borda de cima, o laço vazando
     para cima com a etiqueta pendurada e o confete de abertura. Nada disso
     fica sobre texto (o lab confere os retângulos). Liga/desliga por classe
     (.is-presente); o visual é do tema (css/campanha-<tema>.css). */
  function svgUse(cls, viewBox, href) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', href);
    svg.appendChild(use);
    return svg;
  }
  // montinho de neve irregular (branco, com sombra azulada embaixo)
  function montinho(cls) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'pz-neve ' + cls);
    svg.setAttribute('viewBox', '0 0 220 20');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<path d="M0 20C8 13 16 11 26 12C34 6 48 4 58 9C68 3 86 2 98 8C110 4 126 4 136 10C148 5 166 6 176 12C188 9 204 12 220 20Z" fill="#b9c8dc" opacity=".55" transform="translate(0 1.5)"/>'
      + '<path d="M0 20C8 13 16 11 26 12C34 6 48 4 58 9C68 3 86 2 98 8C110 4 126 4 136 10C148 5 166 6 176 12C188 9 204 12 220 20Z" fill="#ffffff"/>'
      + '<path d="M30 11C40 8 50 7 57 10M100 9C110 6 122 6 132 10" fill="none" stroke="#e6eef8" stroke-width="1.4" stroke-linecap="round"/>';
    return svg;
  }
  function montarPresente() {
    const pz = el('div', 'pz', { 'aria-hidden': 'true' });
    pz.appendChild(el('i', 'pz-moldura'));
    ['t', 'b', 'l', 'r'].forEach((lado) => pz.appendChild(el('i', 'pz-fita pz-fita--' + lado)));
    pz.append(montinho('pz-neve--1'), montinho('pz-neve--2'));
    pz.appendChild(svgUse('pz-laco', '0 0 120 84', PRESENTE.laco || '#z7-laco'));
    refs.pzEtiqueta = el('span', 'pz-etiqueta');
    pz.appendChild(refs.pzEtiqueta);
    refs.pzConfete = el('span', 'pz-confete');
    pz.appendChild(refs.pzConfete);
    refs.card.appendChild(pz);
  }
  // abre o presente: flocos e estrelinhas saindo do laço, uma vez (~800ms)
  function confete() {
    const box = refs.pzConfete;
    if (!box || prefersReducedMotion || !box.animate) return;
    box.replaceChildren();
    for (let i = 0; i < 18; i++) {
      const p = el('i', i % 3 === 0 ? 'estrela' : '');
      box.appendChild(p);
      const ang = (-170 + Math.random() * 160) * Math.PI / 180;     // para cima e para os lados
      const dist = 40 + Math.random() * 70;
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
      const esc = 0.5 + Math.random() * 0.8;
      p.animate([
        { transform: 'translate(0,0) scale(' + esc + ') rotate(0deg)', opacity: 0 },
        { offset: 0.15, opacity: 1 },
        { transform: 'translate(' + dx.toFixed(1) + 'px,' + (dy + 18).toFixed(1) + 'px) scale(' + (esc * 0.6).toFixed(2) + ') rotate(' + (Math.random() * 300 - 150).toFixed(0) + 'deg)', opacity: 0 },
      ], { duration: 650 + Math.random() * 200, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' });
    }
    clearTimeout(confete._t);
    confete._t = setTimeout(() => box.replaceChildren(), 950);
  }
  let presenteAtual = null;
  function aplicarPresente({ animar = false } = {}) {
    if (!PRESENTE || !refs.card) return;
    const quer = PRESENTE.modos.includes(state.modo);
    if (refs.pzEtiqueta) refs.pzEtiqueta.textContent = String(tr(PRESENTE.etiqueta || 'natal.etiqueta')).replace('{n}', (CONTAS && CONTAS.n) || 2);
    if (quer === presenteAtual) return;
    const abriu = presenteAtual === false && quer;
    presenteAtual = quer;
    refs.card.classList.toggle('is-presente', quer);
    if (abriu && animar) confete();
  }

  function pintarSeloExtra() {
    const s = refs.campSeloExtra;
    if (!s) return;
    const on = SELO_EXTRA.modos.includes(state.modo);
    s.classList.toggle('is-on', on);
    s.textContent = on ? tr(SELO_EXTRA.chave) : '';
  }

  function renderContas() {
    if (!refs.bcContas) return;
    const n = Number(CONTAS.n) || 2;
    const on = CONTAS.modos.includes(state.modo);
    const preco = parseBRL(precoTexto());
    refs.bcContas.classList.toggle('is-on', on);
    refs.bcContas.setAttribute('aria-hidden', on ? 'false' : 'true');
    refs.bcContasN.textContent = String(tr(TXT.contas || 'dobro.contas')).replace('{n}', n);
    refs.bcContasPor.textContent = isFinite(preco)
      ? String(tr(TXT.porConta || 'dobro.por_conta')).replace('{v}', formatarUSD(preco / n)) : '';
  }

  // Liga/desliga o modo black do card. Na troca com animação, o topo do card
  // (preço, CTA) faz um fade curto e a classe vira no ponto invisível: o
  // dourado nunca "pisca" sobre o preço antigo. Entrando no black: varredura.
  let blackAtual = null;
  let trocaBlack = null;
  function aplicarBlack({ animar }) {
    const quer = ehModoBlack(state.modo);
    if (quer === blackAtual) return;
    const primeira = blackAtual === null;
    blackAtual = quer;
    safeCancel(trocaBlack);
    const topo = refs.card.querySelector('.plan-card__topbar');
    const virar = () => {
      refs.card.classList.toggle('is-black', quer);
      if (quer && !primeira) varrer();
    };
    if (!animar || primeira || prefersReducedMotion || !topo) { virar(); return; }
    const out = topo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: EASE_OUT, fill: 'forwards' });
    trocaBlack = out;
    out.finished.then(() => {
      virar();
      out.cancel();
      trocaBlack = topo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: EASE_OUT });
    }, () => {});
  }

  function varrer() {
    if (prefersReducedMotion) return;
    const c = refs.card;
    c.classList.remove('is-varrendo');
    void c.offsetWidth;                // reinicia a animação se trocar rápido
    c.classList.add('is-varrendo');
    clearTimeout(varrer._t);
    varrer._t = setTimeout(() => c.classList.remove('is-varrendo'), 800);
  }

  // Elemento surpresa: na 1ª vez que o card black entra na tela, o lacre é
  // carimbado (cai, bate, assenta) junto com a varredura. Uma vez por visita.
  // O mesmo observador pausa os loops quando o card/grupo sai da tela.
  function observarBlack() {
    if (!('IntersectionObserver' in window)) return;
    let carimbou = false;
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        e.target.classList.toggle('is-fora', !e.isIntersecting);
        if (e.target !== refs.card || !e.isIntersecting || carimbou) return;
        if (!refs.card.classList.contains('is-black') || prefersReducedMotion) return;
        carimbou = true;
        refs.card.classList.add('is-carimbo');
        varrer();
        setTimeout(() => refs.card.classList.remove('is-carimbo'), 1300);
      });
    }, { threshold: 0.3 });
    io.observe(refs.card);
    if (refs.mtGrupo) io.observe(refs.mtGrupo);
  }

  // Reflexo especular + tilt 3D (máx. 3,5°) seguindo o mouse — só com mouse
  // de verdade e sem reduced-motion. Só transform (propriedades translate e
  // rotate), suavizado por lerp num rAF que para sozinho ao assentar.
  function ligarReflexo() {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;   // toque: CSS anima sozinho
    const card = refs.card, spec = refs.bcSpec;
    const TILT = 3.5;
    const alvo = { x: 0, y: 0, nx: 0, ny: 0 }, atual = { x: 0, y: 0, nx: 0, ny: 0 };
    let raf = null, iniciado = false;
    const pintar = () => {
      raf = null;
      let mexendo = false;
      for (const k of ['x', 'y', 'nx', 'ny']) {
        const d = alvo[k] - atual[k];
        atual[k] += d * 0.14;
        if (Math.abs(d) > (k.length === 1 ? 0.5 : 0.002)) mexendo = true;
      }
      spec.style.translate = `${atual.x.toFixed(1)}px ${atual.y.toFixed(1)}px`;
      const mag = Math.min(1, Math.hypot(atual.nx, atual.ny));
      card.style.rotate = mag > 0.004
        ? `${(-atual.ny).toFixed(3)} ${atual.nx.toFixed(3)} 0 ${(mag * TILT).toFixed(2)}deg`
        : '';
      if (mexendo) raf = requestAnimationFrame(pintar);
    };
    const pedir = () => { if (!raf) raf = requestAnimationFrame(pintar); };
    card.addEventListener('pointermove', (e) => {
      if (prefersReducedMotion || !card.classList.contains('is-black')) return;
      const r = card.getBoundingClientRect();
      alvo.x = e.clientX - r.left;
      alvo.y = e.clientY - r.top;
      alvo.nx = Math.max(-1, Math.min(1, (alvo.x / r.width) * 2 - 1));
      alvo.ny = Math.max(-1, Math.min(1, (alvo.y / r.height) * 2 - 1));
      if (!iniciado) { atual.x = alvo.x; atual.y = alvo.y; iniciado = true; }
      pedir();
    });
    card.addEventListener('pointerleave', () => { alvo.nx = 0; alvo.ny = 0; pedir(); });
  }

  function descontoReal(capital, modo) {
    const c = state.dados && state.dados.capitais[capital];
    if (!c || !capitalCompativelComModo(modo, capital)) return null;
    const num = (x) => parseFloat(String(x || '').replace(/[^0-9,]/g, '').replace(',', '.'));
    const por = num(pick(c.precos[MODO_PRECO[modo]])), de = num(pick(c.precos[MODO_PRECO_DE[modo]]));
    return por && de && de > por ? Math.round((1 - por / de) * 100) : null;
  }

  // antes do 1º render e antes de medir o blob:
  //   - sempre cria o selo "PRÉ-BLACK · -XX%" no cabeçalho do card
  //   - se selecionarPorPadrao: troca de modo/capital iniciais
  //   - se destacarVisualmente: cria selos flutuantes no seletor
  //     + borda dourada em volta do card do capital destacado
  function prepararCampanha() {
    if (!CAMP) return;
    const preSelecao = !!CAMP.destaque.selecionarPorPadrao;
    const visual = !!CAMP.destaque.destacarVisualmente;

    if (preSelecao) {
      // aba pré-selecionada só se o objeto definir um modo (null = mantém
      // o modo padrão do HTML, que é Activation Challenge)
      const modoCamp = CAMP.destaque.modo;
      const btnModo = modoCamp && refs.botoesModo.find((b) => b.dataset.mode === modoCamp);
      if (btnModo) {
        atualizarSelecionado(refs.botoesModo, btnModo, 'is-active');
        state.modo = modoCamp;
      }
      // capital pré-selecionado
      const dest = refs.botoesCapital.find((b) => b.dataset.capital === CAMP.destaque.capital);
      if (dest && capitalCompativelComModo(state.modo, dest.dataset.capital)) {
        atualizarSelecionado(refs.botoesCapital, dest);
        state.capital = dest.dataset.capital;
      }
    }

    if (visual) {
      // selo + anel em todo botão de capital (aparecem só onde a aba atual
      // atinge o desconto máximo da campanha)
      refs.campSeg = refs.botoesCapital.map((btn) => {
        const selo = document.createElement('span');
        selo.className = 'camp-seg-selo';
        selo.setAttribute('aria-hidden', 'true');
        const sr = document.createElement('span');
        sr.className = 'camp-sr';
        btn.append(selo, sr);
        return { btn, selo, sr };
      });
      // borda dourada em volta do card do capital destacado
      const borda = document.createElement('i');
      borda.className = 'camp-card-borda';
      borda.setAttribute('aria-hidden', 'true');
      refs.card.appendChild(borda);
    }

    // selo "BLACK • XX%" vale para TODOS os cards (independente do destaque visual)
    const header = refs.cardBadge && refs.cardBadge.parentElement;
    if (header) {
      refs.campCardSelo = document.createElement('span');
      refs.campCardSelo.className = 'camp-card-selo';
      header.appendChild(refs.campCardSelo);
      if (SELO_EXTRA) {
        refs.campSeloExtra = el('span', 'camp-card-selo camp-card-selo--extra');
        header.appendChild(refs.campSeloExtra);
      }
    }

    if (BLACK.length) montarBlack();
    if (CONTAS) montarContas();
    if (RESTART && refs.cardCupom) {
      refs.cardRestart = el('span', 'plan-card__restart', { 'aria-hidden': 'true' });
      refs.cardCupom.after(refs.cardRestart);
    }
    if (PRESENTE) montarPresente();
  }

  function renderCampanha({ animar = true } = {}) {
    if (!CAMP) return;
    if (BLACK.length) { textosBlack(); if (CARD_ESPECIAL) aplicarBlack({ animar }); }
    pintarSeloExtra();
    aplicarPresente({ animar });
    renderContas();
    const visual = !!CAMP.destaque.destacarVisualmente;
    const naCamp = CAMP.modos.includes(state.modo);

    // Selos flutuantes no seletor de capital + card dourado: só com o
    // destaque visual ligado (refs.campSeg só foi criado neste caso).
    if (visual) {
      (refs.campSeg || []).forEach(({ btn, selo, sr }) => {
        const cap = btn.dataset.capital;
        const pc = naCamp ? descontoReal(cap, state.modo) : null;
        const mostra = !!pc && pc >= CAMP.pct.ate;
        btn.classList.toggle('camp-dest', mostra);
        selo.textContent = mostra ? `-${pc}%` : '';
        sr.textContent = mostra ? ` (${tr('camp.seg_selo_aria').replace('{p}', pc)})` : '';
      });
    }

    const p = naCamp ? descontoReal(state.capital, state.modo) : null;
    // Selo preenchido de ouro ("topo"): nos planos black, quando a campanha os
    // define; sem planos black, no card que atinge o % máximo da campanha.
    // Os demais ficam em contorno (ex.: Liberty e Funding Pass no Planos Black).
    const topo = CARD_ESPECIAL ? ehModoBlack(state.modo) : (!BLACK.length && !!p && p >= CAMP.pct.ate);
    // card inteiro dourado — SÓ com destaque visual + topo
    refs.card.classList.toggle('camp-card-dest', visual && topo);
    if (refs.campCardSelo) {
      pintarCardSelo(refs.campCardSelo, p, topo);
    }
  }

  // Monta "BLACK • 80%" no selo do card com uma bolinha real
  // (span, em currentColor) e aria-label dedicado ("80% de desconto"
  // / "80% off" / "80% de descuento") para o leitor de tela.
  function pintarCardSelo(el, pct, topo) {
    el.classList.toggle('is-on', !!pct);
    el.classList.toggle('is-dest', !!topo);
    el.innerHTML = '';
    if (!pct) { el.removeAttribute('aria-label'); return; }

    const label = document.createElement('span');
    label.className = 'camp-card-selo__label';
    label.setAttribute('aria-hidden', 'true');
    // modelo do objeto (ex.: "{p}% OFF"): selo de um texto só, sem bolinha
    if (TXT.seloCard) {
      label.textContent = String(tr(TXT.seloCard)).replace('{p}', pct);
      el.append(label);
      el.setAttribute('aria-label', String(tr('camp.seg_selo_aria')).replace('{p}', pct));
      return;
    }
    label.textContent = tr('camp.card_label');

    const dot = document.createElement('span');
    dot.className = 'camp-card-selo__dot';
    dot.setAttribute('aria-hidden', 'true');

    const num = document.createElement('span');
    num.className = 'camp-card-selo__p';
    num.setAttribute('aria-hidden', 'true');
    num.textContent = `${pct}%`;

    el.append(label, dot, num);
    el.setAttribute('aria-label', String(tr('camp.seg_selo_aria')).replace('{p}', pct));
  }

  function renderTudo({ animar = true } = {}) {
    renderCard({ animar });
    renderPreco({ animar });
    renderPrecoOriginal({ animar });
    renderLabel({ animar });
    renderBadge({ animar });
    renderCupom();
    renderCampanha({ animar });
    renderCheckoutHref();
  }

  /* ============================================================
     Altura fixa do card: pinta TODAS as combinações modo × capital
     (síncrono, sem animação, dentro de um único frame — nada aparece),
     mede cada uma e trava a maior como min-height. Assim trocar de
     plano ou de tamanho nunca muda a altura do card nem empurra o que
     vem embaixo. Refaz quando a largura do card muda, quando as fontes
     chegam e na troca de idioma.
     ============================================================ */
  function pintarConteudo() {
    montarCompare();
    montarLista(refs.listaDesafio, 'desafio');
    montarLista(refs.listaIncubadora, 'incubadora');
    renderPreco({ animar: false });
    renderPrecoOriginal({ animar: false });
    renderLabel({ animar: false });
    renderBadge({ animar: false });
    renderCupom();
    renderContas();
    if (CAMP && refs.campCardSelo) {
      const p = CAMP.modos.includes(state.modo) ? descontoReal(state.capital, state.modo) : null;
      pintarCardSelo(refs.campCardSelo, p, CARD_ESPECIAL ? ehModoBlack(state.modo) : (!BLACK.length && !!p && p >= CAMP.pct.ate));
    }
    pintarSeloExtra();
  }
  let larguraTravada = 0;
  function travarAltura() {
    const card = refs.card;
    if (!card || !state.dados) return;
    const salvo = { modo: state.modo, capital: state.capital };
    const combos = [];
    for (const modo of refs.botoesModo.map((b) => b.dataset.mode)) {
      for (const capital of Object.keys(state.dados.capitais)) {
        if (capitalCompativelComModo(modo, capital)) combos.push([modo, capital]);
      }
    }
    const medir = (fn) => combos.reduce((m, [modo, capital]) => {
      state.modo = modo; state.capital = capital; pintarConteudo(); return Math.max(m, fn());
    }, 0);
    card.style.minHeight = '';
    // Com campanha, a LARGURA também fica travada na maior combinação (o
    // texto "2 contas · $X por conta" alarga o topo do card em alguns
    // planos): trocar de aba não estreita/alarga o card. Cada largura
    // medida já cabe na tela atual; a trava é refeita no resize.
    if (CAMP) {
      card.style.minWidth = '';
      card.style.minWidth = Math.ceil(medir(() => card.getBoundingClientRect().width)) + 'px';
    }
    const max = medir(() => card.offsetHeight);
    state.modo = salvo.modo;
    state.capital = salvo.capital;
    pintarConteudo();
    card.style.minHeight = max + 'px';
    larguraTravada = card.offsetWidth;
    // a faixa da campanha (acima das abas) usa a mesma largura do card
    refs.secao.style.setProperty('--plan-card-w', larguraTravada + 'px');
  }
  function vigiarAltura() {
    let raf = null;
    const pedir = () => { if (!raf) raf = requestAnimationFrame(() => { raf = null; travarAltura(); }); };
    // largura travada: a tela mudou de tamanho -> mede de novo
    if (CAMP) {
      let ultimaW = window.innerWidth;
      window.addEventListener('resize', () => { if (window.innerWidth !== ultimaW) { ultimaW = window.innerWidth; pedir(); } });
    }
    if ('ResizeObserver' in window) {
      new ResizeObserver(() => {
        if (Math.abs(refs.card.offsetWidth - larguraTravada) > 1) pedir();
      }).observe(refs.card);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(pedir);
  }

  /* ============================================================
     Eventos dos segmented controls
     ============================================================ */
  function bindSeg(seg, opcoes, dataKey, onChange, classeAtiva = 'selecionado') {
    if (!seg) return;
    opcoes.forEach((opt, idx) => {
      opt.addEventListener('click', () => {
        const valor = opt.dataset[dataKey];
        if (!valor || opt.classList.contains(classeAtiva)) return;
        atualizarSelecionado(opcoes, opt, classeAtiva);
        posicionarBlob(seg);
        onChange(valor);
      });

      opt.addEventListener('keydown', (e) => {
        const isNext = e.key === 'ArrowRight' || e.key === 'ArrowDown';
        const isPrev = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
        if (!isNext && !isPrev) return;
        e.preventDefault();
        const next = isNext
          ? opcoes[(idx + 1) % opcoes.length]
          : opcoes[(idx - 1 + opcoes.length) % opcoes.length];
        next.focus();
        next.click();
      });
    });
  }

  /* ============================================================
     Restrições de capital por modo (usado pelo Liberty)
     - Desabilita botões de capital não disponíveis para o modo atual
     - Se o capital selecionado não é compatível, força troca para o
       primeiro capital permitido e reposiciona o blob
     ============================================================ */
  function aplicarRestricaoCapitais() {
    if (!refs.botoesCapital || !refs.botoesCapital.length) return;

    // 1) marca cada botão como habilitado/desabilitado conforme o modo
    refs.botoesCapital.forEach((btn) => {
      const capital = btn.dataset.capital;
      const permitido = capitalCompativelComModo(state.modo, capital);
      btn.disabled = !permitido;
      btn.classList.toggle('is-disabled', !permitido);
      if (!permitido) btn.setAttribute('aria-disabled', 'true');
      else btn.removeAttribute('aria-disabled');
    });

    // 2) se o capital atual ficou fora, migra para o primeiro permitido
    if (!capitalCompativelComModo(state.modo, state.capital)) {
      const permitidos = capitaisPermitidos(state.modo) || [];
      const novoCap = permitidos[0];
      if (novoCap) {
        state.capital = novoCap;
        // sincroniza classe/aria/tabindex nos botões
        const alvo = refs.botoesCapital.find((b) => b.dataset.capital === novoCap);
        if (alvo) atualizarSelecionado(refs.botoesCapital, alvo, 'selecionado');
        // reposiciona o blob depois que o layout confirmou o novo botão ativo
        requestAnimationFrame(() => posicionarBlob(refs.segCapital));
      }
    }
  }

  function bindEventos() {
    bindSeg(refs.segMode, refs.botoesModo, 'mode', (modo) => {
      state.modo = modo;
      aplicarRestricaoCapitais();
      renderTudo({ animar: true });
    }, 'is-active');

    bindSeg(refs.segCapital, refs.botoesCapital, 'capital', (capital) => {
      state.capital = capital;
      renderTudo({ animar: true });
    });

    window.addEventListener('resize', () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        const prev = refs.segMode?.dataset.ready;
        const prev2 = refs.segCapital?.dataset.ready;
        if (refs.segMode) refs.segMode.dataset.ready = 'false';
        if (refs.segCapital) refs.segCapital.dataset.ready = 'false';
        posicionarBlob(refs.segMode);
        posicionarBlob(refs.segCapital);
        requestAnimationFrame(() => {
          if (refs.segMode && prev) refs.segMode.dataset.ready = prev;
          if (refs.segCapital && prev2) refs.segCapital.dataset.ready = prev2;
        });
      });
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        posicionarBlob(refs.segMode);
        posicionarBlob(refs.segCapital);
      });
    }
  }

  /* ============================================================
     Init
     ============================================================ */
  function inicializarRefs(secao) {
    refs.secao = secao;
    refs.segMode = $('.mode-toggle', secao);
    refs.segCapital = $('.seg--capital', secao);
    refs.botoesModo = $$('.mode-toggle .mode-toggle__btn[data-mode]', secao);
    refs.botoesCapital = $$('.seg--capital .seg__option[data-capital]', secao);

    refs.card = $('.plan-card', secao);
    refs.comparison = $('.plan-card__comparison', secao);
    refs.compareGrid = $('.plan-card__compare', secao);
    refs.cardBadge = $('.plan-card__badge', secao);
    refs.cardPriceLine = $('.plan-card__price-line', secao);
    refs.cardPriceFrom = $('.plan-card__price-from', secao);
    refs.cardPrice = $('.plan-card__price', secao);
    refs.cardMode = $('.plan-card__mode', secao);
    refs.cardCupom = $('.plan-card__cupom', secao);
    refs.cardCta = $('.plan-card__cta', secao);
    refs.listaDesafio = $('.plan-card__list[data-block="desafio"]', secao);
    refs.listaIncubadora = $('.plan-card__list[data-block="incubadora"]', secao);
  }

  function sincronizarEstadoComDOM() {
    const modoAtivo = refs.botoesModo.find((b) => b.classList.contains('is-active'));
    if (modoAtivo?.dataset.mode) state.modo = modoAtivo.dataset.mode;
    const capitalAtivo = refs.botoesCapital.find((b) => b.classList.contains('selecionado'));
    if (capitalAtivo?.dataset.capital) state.capital = capitalAtivo.dataset.capital;
  }

  function definirAriaInicial() {
    refs.botoesModo.forEach((btn) => {
      const ativo = btn.classList.contains('is-active');
      btn.setAttribute('aria-checked', ativo ? 'true' : 'false');
      btn.tabIndex = ativo ? 0 : -1;
    });
    refs.botoesCapital.forEach((btn) => {
      const ativo = btn.classList.contains('selecionado');
      btn.setAttribute('aria-checked', ativo ? 'true' : 'false');
      btn.tabIndex = ativo ? 0 : -1;
    });
  }

  async function init() {
    const secao = $(SECTION_SELECTOR);
    if (!secao) return;

    inicializarRefs(secao);
    if (!refs.card) return;

    prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.addEventListener) {
      mq.addEventListener('change', (e) => { prefersReducedMotion = e.matches; });
    }

    captureAffiliateCoupon();

    sincronizarEstadoComDOM();
    prepararCampanha();
    definirAriaInicial();

    try {
      state.dados = await carregarDados();
    } catch (err) {
      console.error('[sectionPlanos]', err);
      avisarApi(false);
      return;
    }

    if (!state.dados.capitais[state.capital]) {
      state.capital = Object.keys(state.dados.capitais)[0];
    }

    // Garante que os botões de capital refletem as restrições do modo
    // inicial antes do primeiro render (evita flicker no Liberty).
    aplicarRestricaoCapitais();
    avisarApi(true);                   // dados e estado inicial prontos (API abaixo)

    renderTudo({ animar: false });
    travarAltura();
    vigiarAltura();

    ativarSeg(refs.segMode);
    ativarSeg(refs.segCapital);

    bindEventos();

    if (CAMP && BLACK.length) {
      observarBlack();                 // pausa o grupo de abas (e o card especial) fora da tela
      if (CARD_ESPECIAL) ligarReflexo();
      // aba oculta: pausa os loops do black (mesma classe que a tarja usa)
      document.addEventListener('visibilitychange', () => {
        document.documentElement.classList.toggle('camp-pausa', document.hidden);
      });
    }

    document.addEventListener('i18n:change', () => {
      if (!state.dados) return;
      renderTudo({ animar: false });
      travarAltura();
    });
  }

  /* ============================================================
     API SOMENTE LEITURA — window.Z7Planos
     Para js/sectionPlanosV2.js (versão B, a seção de planos padrão;
     ?planos=antigo mostra esta seção). Reaproveita as MESMAS regras desta seção.
     Só chama funções SÍNCRONAS DE LEITURA (nada de render*, nada
     assíncrono, nada que escreva no DOM). Onde a função já recebe modo e
     capital (descontoReal, capitaisPermitidos, capitalCompativelComModo),
     os argumentos vão direto. As que leem o estado (preço, linha,
     checkout) recebem o modo/capital pedido por um instante e o estado é
     restaurado em try/finally. Nada aqui roda sem alguém chamar.
     ============================================================ */
  let resolverApi = null;
  let inicial = null;
  const apiPronta = new Promise((ok) => { resolverApi = ok; });
  function avisarApi(ok) {
    inicial = { modo: state.modo, capital: state.capital };
    if (resolverApi) resolverApi(!!ok);
  }
  function comEstado(modo, capital, fn) {
    const salvo = { modo: state.modo, capital: state.capital };
    state.modo = modo;
    state.capital = capital;
    try { return fn(); } finally { state.modo = salvo.modo; state.capital = salvo.capital; }
  }
  window.Z7Planos = Object.freeze({
    pronto: apiPronta,                                  // resolve true (dados ok) ou false (falhou)
    dados: () => state.dados,
    tr,
    pick,
    campanha: () => CAMP,
    inicial: () => (inicial ? Object.assign({}, inicial) : null),
    modos: () => (refs.botoesModo || []).map((b) => b.dataset.mode),      // ordem das abas do site
    capitais: () => Object.keys((state.dados && state.dados.capitais) || {}),
    capitaisPermitidos: (modo) => capitaisPermitidos(modo),
    capitalCompativelComModo: (modo, capital) => capitalCompativelComModo(modo, capital),
    modoNome: (modo) => comEstado(modo, state.capital, modoNome),
    modoLabel: (modo) => tr(MODO_LABEL[modo] || 'plan.modo_label_com'),
    preco: (modo, capital) => comEstado(modo, capital, precoTexto),
    precoDe: (modo, capital) => comEstado(modo, capital, precoOriginalTexto),
    descontoReal: (modo, capital) => descontoReal(capital, modo),
    // valor de uma linha, pela regra do card: { valor, highlight, strike, antes, currency }
    celula: (key, coluna, modo, capital) => comEstado(modo, capital, () => {
      const linha = LINHAS.find((l) => l.key === key);
      return linha ? valorCelula(key, obterCelula(key, linha.fonte), coluna) : null;
    }),
    checkout: (modo, capital) => comEstado(modo, capital, checkoutHref),
    // cupom do plano, ou null = sem cupom (o card mostra semCupom())
    cupom: (modo, capital) => cupomDo(modo, capital),
    semCupom: () => tr(TXT.semCupom || 'oferta.sem_cupom'),
    // linha "Restart incluso" do card (CAMP.restart), ou null fora dos modos
    restart: (modo) => (RESTART && RESTART.modos.includes(modo)) ? tr(RESTART.chave) : null,
    // selo de desconto do card (só nos modos da campanha, como renderCampanha)
    selo: (modo, capital) => {
      if (!CAMP || !CAMP.modos.includes(modo)) return null;
      const p = descontoReal(capital, modo);
      if (!p) return null;
      return TXT.seloCard ? String(tr(TXT.seloCard)).replace('{p}', p) : `${tr('camp.card_label')} • ${p}%`;
    },
    // "2 contas" + preço por conta (como renderContas)
    contas: (modo, capital) => {
      if (!CONTAS || !CONTAS.modos.includes(modo)) return null;
      const n = Number(CONTAS.n) || 2;
      const preco = parseBRL(comEstado(modo, capital, precoTexto));
      return {
        n: String(tr(TXT.contas || 'dobro.contas')).replace('{n}', n),
        porConta: isFinite(preco) ? String(tr(TXT.porConta || 'dobro.por_conta')).replace('{v}', formatarUSD(preco / n)) : '',
      };
    },
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
