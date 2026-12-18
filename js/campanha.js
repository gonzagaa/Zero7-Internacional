/* =====================================================================
   CAMPANHAS — uma lista de objetos; vai ao ar a PRIMEIRA que não estiver
   desligada (desligada: true). Campanha nova = objeto novo no topo (e as
   chaves de copy em lang/*.json). Campanha antiga fica aqui, desligada,
   para reaproveitar.

   Carregado SÍNCRONO no <head> (arquivo minúsculo): decide antes do 1º
   paint se a campanha está no ar. Se estiver, liga <html class="camp-on">,
   o tema (html.camp-tema-<tema>) e as cores. Todo o CSS da campanha
   (css/campanha.css = estrutura; css/campanha-<tema>.css = identidade) só
   existe sob .camp-on. Depois do fim: nada aparece, nada é reservado,
   nada pula.

   Comportamento: js/campanhaTarja.js (tarja/faixa) e js/sectionPlanos.js
   (pré-seleção, selos do card, card especial). Conferir: node tools/check-tarja.mjs

   Chaves:
     fim         fim da campanha, horário de Brasília (-03:00); null = sem fim
                 (a campanha só sai do ar com desligada: true)
     timerFim    (opcional) fim fixo do cronômetro; sem ela (ou depois dela)
                 o cronômetro conta até a meia-noite local de cada dia
     cupom       cupom padrão: vale para todo plano que "cupons" não muda
     cupons      (opcional) exceções por tipo de plano E capital:
                   { <modo>: 'CODIGO' }          o modo inteiro usa esse cupom
                   { <modo>: null }              o modo inteiro SEM cupom
                   { <modo>: { <capital>: 'CODIGO' | null, '*': ... } }
                                                 por capital; capital fora
                                                 da lista = '*' (ou o cupom
                                                 padrão, sem '*')
                 Ex.: { com_ativacao: null, sem_ativacao: { '25k': null, '50k': null } }
                 = Activation inteiro e Challenge 25K/50K sem cupom; o resto
                 com o cupom padrão. Sem cupom, o card mostra "sem cupom"
                 (textos.semCupom) no lugar do cupom.
                 Leia SEMPRE por Z7_CAMPANHA.cupomDe(modo, capital) (definida
                 aqui embaixo): devolve o código ou null.
     ofertas     (opcional) { <id>: { modo, capitais } }: planos com preço de
                 oferta. A tarja mostra o preço do 1º capital (data-camp-v="<id>",
                 lido do data/planos.json) e tools/check-tarja.mjs confere que
                 todos esses capitais têm o mesmo preço e não têm cupom.
     pct.ate     número da copy "X% OFF ..." (conferido contra o
                 data/planos.json por tools/check-tarja.mjs)
     pct.modos   (opcional) os planos em que vale pct.ate ("X% OFF no
                 Activation, Challenge e Liberty"); sem ela, todos os planos
     pct.<modo>  (opcional) desconto próprio de um plano, fora de pct.modos (a
                 tarja usa pct.funding_pass; também conferido)
     icone       (opcional) símbolo do ícone de presente (selo das abas, card)
     restart     (opcional) { chave, modos }: linha discreta no card desses planos
     destaque    selecionarPorPadrao: abre a seção no capital/modo alvo (e o
                 clique na tarja garante esse capital em #plan; o modo é o
                 do bloco clicado);
                 destacarVisualmente: anel + selo "-XX%" no seletor de capital
                 (seção antiga);
                 destacarCard (padrão: ligado): na seção de planos B, o card
                 do capital alvo fica em destaque (brilho, borda e o único
                 botão verde). false = os cinco cards iguais, botões verdes
     modos       modos que exibem o selo de desconto no card
     black.modos planos da oferta especial: grupo de abas destacado e, com
                 black.card (padrão: ligado), o CARD ESPECIAL (fibra, fio,
                 selo vazando do canto). black.card: false = card padrão do
                 site. Nome "black" mantido por compatibilidade: é o
                 mecanismo, o tema decide o visual.
     seloExtra   (opcional) { chave, modos }: 2º selo ao lado do nome do
                 plano nesses modos (ex.: "COMPRE 1, LEVE 2")
     contas      (opcional) { modos, n, icone }: "n contas" ao lado do preço e o
                 preço por conta (preço ÷ n) nesses modos
     textos      chaves de i18n do card especial: grupo (rótulo das abas,
                 lista), lacre (texto do selo vazando), sr (complemento do
                 nome do card p/ leitor de tela), seloCard (modelo do selo
                 do card, "{p}"; sem ele: "<card_label> • {p}%"),
                 copiadoSr (aviso de cupom copiado), contas ("{n} contas") e
                 porConta ("{v} por conta")
     lacre       { svg: símbolo do selo vazando (definido na TARJA), marca:
                 texto grande no selo (opcional) }
     presente    (opcional) { modos, laco, etiqueta }: card embrulhado para
                 presente nesses modos (moldura de papel, fita, laço com a
                 etiqueta, neve acumulada, confete ao abrir)
     neve        (opcional) { alvos: [{ sel, desktop, celular, tom, bokeh,
                 luzes, guirlanda }] }:
                 neve em <canvas> atrás do conteúdo. Só com ela o
                 js/campanhaNeve.js é carregado (injetado aqui embaixo, com
                 o mesmo ?v= deste arquivo).
     cores       viram --camp-* no :root antes do 1º paint. Os tons
                 "ouro-1..6" são os tokens ESTRUTURAIS do css/campanha.css
                 (1 = brilho ... 6 = sombra funda); cada tema os define.
   ===================================================================== */
(function () {
  var CAMPANHAS = [
    {
      id: 'ofertas-2026-12-28',
      nome: 'Ofertas Zero7',              // só para quem lê o código: a tarja não mostra nome
      tema: 'zero7',                      // css/campanha-zero7.css

      // SEM data de fim; o cronômetro conta até a meia-noite e reinicia todo dia.
      fim: null,
      // Oferta de 28/12/2026: preço já com desconto, SEM cupom, no Activation
      // Challenge inteiro e no Challenge 25K/50K. O resto (Challenge
      // 100K/150K/250K, Liberty e Funding Pass) segue com o preço do
      // planos.json e o cupom ZERO7.
      cupom: 'ZERO7',
      cupons: { com_ativacao: null, sem_ativacao: { '25k': null, '50k': null } },
      ofertas: {
        ativ: { modo: 'com_ativacao', capitais: ['25k', '50k', '100k', '150k', '250k'] },
        chal: { modo: 'sem_ativacao', capitais: ['25k', '50k'] },
      },
      pct: {},                            // nenhum percentual na copy (o selo do card vem do planos.json)

      destaque: {
        capital: '50k',
        modo: 'com_ativacao',
        selecionarPorPadrao: true,
        destacarVisualmente: false,
        destacarCard: false,
      },

      modos: ['com_ativacao', 'sem_ativacao', 'liberty', 'funding_pass'],

      textos: {
        seloCard: 'dobro.selo_card',      // "{p}% OFF"
        copiadoSr: 'oferta.copiado_sr',   // "{c}" = cupom copiado
        cupomAria: 'oferta.cupom_aria',   // "{c}" = cupom do botão
        semCupom: 'oferta.sem_cupom',     // card de plano sem cupom
      },

      // Identidade da Zero7: preto, prata e o verde da marca só no preço.
      // Os "ouro-*" (tokens estruturais do css/campanha.css) viram PRATA.
      cores: {
        'ouro-1': '#ffffff',        /* brilho      */
        'ouro-2': '#d9d9d9',        /* tom médio   */
        'ouro-3': '#bdbdbd',        /* meio-tom    */
        'ouro-4': '#a6a6a6',        /* prata       */
        'ouro-5': '#6b6b6b',        /* sombra      */
        'ouro-6': '#3a3a3a',        /* sombra funda (só superfície e borda) */
        'menta':  '#34d399',
        'base':   '#000000',
      },
    },

    {
      id: 'natal-2026',
      nome: 'Natal Zero7',
      tema: 'natal',
      desligada: true,                    // substituída pelas Ofertas Zero7 (28/12/2026)
      // Para religar: o HTML da tarja, da faixa e da hero e os símbolos
      // #z7-presente, #z7-azevinho e #z7-laco estão no commit bcad3cc.

      // SEM data de fim: fica no ar até ser desligada à mão (desligada: true)
      // quando entrar a próxima oferta. O timer conta até a meia-noite e
      // reinicia todo dia (sem timerFim).
      fim: null,
      // Oferta Restart (14/12/2026): 80% OFF + 1 Restart grátis no Activation,
      // Challenge e Liberty com RESTART07; o Funding Pass tem desconto próprio
      // (o selo é sempre calculado do planos.json) com ZERO7, sem Restart.
      cupom: 'RESTART07',                 // cupom principal (hero)
      cupons: { com_ativacao: 'RESTART07', sem_ativacao: 'RESTART07', liberty: 'RESTART07', funding_pass: 'ZERO7' },
      pct: { ate: 80, modos: ['com_ativacao', 'sem_ativacao', 'liberty'], funding_pass: 77 },
      icone: '#z7-presente',

      destaque: {
        capital: '50k',
        modo: 'com_ativacao',
        selecionarPorPadrao: true,
        destacarVisualmente: false,
        destacarCard: false,              // a promoção vale para todos os capitais: nenhum card em destaque
      },

      modos: ['com_ativacao', 'sem_ativacao', 'liberty', 'funding_pass'],

      // O Restart é o presente de Natal da Zero7: uma segunda chance.
      black: { modos: ['com_ativacao', 'sem_ativacao', 'liberty'], card: false },
      seloExtra: { chave: 'natal.restart', modos: ['com_ativacao', 'sem_ativacao', 'liberty'] },
      // linha discreta no card desses planos
      restart: { chave: 'natal.restart_linha', modos: ['com_ativacao', 'sem_ativacao', 'liberty'] },
      // 2x1 desligado (oferta anterior). Para reaproveitar, volte com:
      // contas: { modos: ['com_ativacao', 'sem_ativacao'], n: 2, icone: '#z7-presente' },
      // card = presente (moldura de papel, fita, laço com etiqueta, neve no topo)
      presente: { modos: ['com_ativacao', 'sem_ativacao', 'liberty'], laco: '#z7-laco', etiqueta: 'natal.etiqueta_restart' },
      // neve (canvas) — js/campanhaNeve.js. Máx. ~60 flocos no desktop e ~25
      // no celular, somando as áreas. tom: "escuro" = flocos brancos;
      // "claro" = flocos brancos com contorno (fundo claro da seção).
      neve: {
        alvos: [
          { sel: '#plan', desktop: 40, celular: 17, tom: 'claro', bokeh: true, guirlanda: true },
        ],
      },

      textos: {
        grupo: ['natal.restart'],
        lacre: 'natal.restart',
        sr: 'natal.restart',
        seloCard: 'dobro.selo_card',
        copiadoSr: 'natal.copiado_sr',    // "{c}" = cupom copiado
        cupomAria: 'natal.cupom_aria',    // "{c}" = cupom do botão
      },

      // VERMELHO natalino é a cor principal; verde-pinheiro escuro secundário
      // (não confunde com o verde da marca nos botões); branco-neve nos detalhes.
      cores: {
        'vermelho':        '#c8102e',
        'vermelho-claro':  '#e63946',
        'pinheiro':        '#0f3d2e',
        'pinheiro-claro':  '#1b5e3f',
        'neve':            '#f5f7fa',
        'ouro-1': '#ff8a8f',        /* brilho (vermelho claro) */
        'ouro-2': '#e63946',        /* tom médio               */
        'ouro-3': '#d62839',        /* meio-tom                */
        'ouro-4': '#c8102e',        /* vermelho natalino       */
        'ouro-5': '#9b0c24',        /* sombra                  */
        'ouro-6': '#6e081a',        /* sombra funda (só superfície e borda) */
        'menta':  '#3fe3a6',
        'base':   '#000000',
      },
    },

    {
      id: 'em-dobro-2026',
      nome: 'Em Dobro',
      tema: 'dobro',
      desligada: true,                    // substituída pela Natal Zero7 (07/12/2026)

      fim: '2027-12-31T23:59:00-03:00',
      cupom: 'ZERO7',
      pct: { ate: 80 },

      destaque: {
        capital: '50k',
        modo: 'com_ativacao',
        selecionarPorPadrao: true,
        destacarVisualmente: false,
      },

      modos: ['com_ativacao', 'sem_ativacao', 'liberty', 'funding_pass'],

      // Compre 1, leve 2: Activation e Challenge — grupo de abas destacado,
      // card PADRÃO (card especial desligado: card: false), selo extra e
      // "2 contas · $X por conta" ao lado do preço.
      black: { modos: ['com_ativacao', 'sem_ativacao'], card: false },
      contas: { modos: ['com_ativacao', 'sem_ativacao'], n: 2 },
      seloExtra: { chave: 'dobro.compre', modos: ['com_ativacao', 'sem_ativacao'] },

      textos: {
        grupo: ['dobro.compre'],
        lacre: 'dobro.lacre',
        sr: 'dobro.compre',
        seloCard: 'dobro.selo_card',
        copiadoSr: 'dobro.copiado_sr',
        contas: 'dobro.contas',
        porConta: 'dobro.por_conta',
      },
      lacre: { svg: '#z7-fichas', marca: 'x2' },

      // DUOTONE: ciano elétrico + violeta, sobre o preto do site. Sem dourado.
      // Os "ouro-*" são os tokens estruturais, aqui em ciano -> violeta.
      cores: {
        'ciano':       '#22e5ff',
        'violeta':     '#7c5cff',
        'ciano-esc':   '#006f80',   /* ciano para texto em fundo claro (AA)   */
        'violeta-esc': '#5b3fe0',   /* violeta para texto em fundo claro (AA) */
        'ouro-1': '#a5f6ff',        /* brilho (ciano claro)  */
        'ouro-2': '#22e5ff',        /* tom médio (ciano)     */
        'ouro-3': '#4aa8ff',        /* meio-tom (azul)       */
        'ouro-4': '#7c5cff',        /* violeta               */
        'ouro-5': '#5b3fe0',        /* sombra (violeta escuro) */
        'ouro-6': '#3a2899',        /* sombra funda (só superfície e borda) */
        'menta':  '#3fe3a6',
        'base':   '#000000',
      },
    },

    {
      id: 'planos-black-2026',
      nome: 'Planos Black',
      tema: 'black',
      desligada: true,                    // Black Friday acabou (01/12/2026)

      fim: '2027-12-31T23:59:00-03:00',
      timerFim: '2026-11-28T12:32:00-03:00',
      cupom: 'BLACK07',
      pct: { ate: 80 },

      // Off: com 80% em tudo, destacar um capital sugeriria uma vantagem que não existe.
      destaque: {
        capital: '50k',
        modo: 'com_ativacao',
        selecionarPorPadrao: true,
        destacarVisualmente: false,
      },

      modos: ['com_ativacao', 'sem_ativacao', 'liberty', 'funding_pass'],

      // "Black card": Activation e Challenge sem colchão
      black: { modos: ['com_ativacao', 'sem_ativacao'] },

      textos: {
        grupo: ['camp.card_label', 'camp.sem_colchao'],
        lacre: 'camp.sem_colchao',
        sr: 'camp.sem_colchao',
        copiadoSr: 'camp.copiado_sr',
      },
      lacre: { svg: '#z7-lacre' },

      // Ouro METÁLICO: o que faz parecer ouro é o contraste sombra/brilho
      // dentro do gradiente, não a saturação.
      cores: {
        'ouro-1': '#f3dc8a',   /* brilho quente                  */
        'ouro-2': '#d4af37',   /* ouro clássico (tom médio)      */
        'ouro-3': '#c9a033',   /* meio-tom                       */
        'ouro-4': '#a8812a',   /* ouro escuro                    */
        'ouro-5': '#7a5a16',   /* sombra                         */
        'ouro-6': '#6b4e12',   /* sombra funda (só em superfície e borda, nunca em texto) */
        'menta':  '#3fe3a6',
        'base':   '#000000',
      },
    },
  ];

  var C = null;
  for (var i = 0; i < CAMPANHAS.length; i++) if (!CAMPANHAS[i].desligada) { C = CAMPANHAS[i]; break; }
  window.Z7_CAMPANHAS = CAMPANHAS;
  if (!C) { window.Z7_CAMPANHA = { ativa: false }; return; }
  window.Z7_CAMPANHA = C;

  // cupom de um plano (modo × capital): o código, ou null = plano sem cupom
  C.cupomDe = function (modo, capital) {
    var v = C.cupons ? C.cupons[modo] : undefined;
    if (v && typeof v === 'object') v = (capital in v) ? v[capital] : v['*'];
    return v === undefined ? (C.cupom || null) : v;
  };

  // fim null/ausente = nunca expira sozinha
  var fim = C.fim ? Date.parse(C.fim) : NaN;
  C.ativa = !(isFinite(fim) && Date.now() >= fim);
  if (!C.ativa) return;

  var h = document.documentElement;
  h.classList.add('camp-on');
  if (C.tema) h.classList.add('camp-tema-' + C.tema);
  // planos com card especial: o CSS reserva o espaço do grupo de abas desde o 1º frame
  if (C.black && C.black.modos && C.black.modos.length) {
    h.classList.add('camp-black');
    // card especial ligado: reserva o espaço do selo que vaza do canto
    if (C.black.card !== false) h.classList.add('camp-black-card');
  }
  // card embrulhado: reserva o espaço do laço que vaza do canto
  if (C.presente && C.presente.modos && C.presente.modos.length) h.classList.add('camp-presente');
  for (var k in C.cores) h.style.setProperty('--camp-' + k, C.cores[k]);

  // neve só quando a campanha pede: carrega o js/campanhaNeve.js ao lado deste
  // arquivo (mesmo ?v=). Ele espera o DOM sozinho.
  var eu = document.currentScript && document.currentScript.src;
  if (C.neve && eu) {
    var sc = document.createElement('script');
    sc.src = eu.replace(/campanha\.js(\?|$)/, 'campanhaNeve.js$1');
    sc.async = true;
    document.head.appendChild(sc);
  }
})();
