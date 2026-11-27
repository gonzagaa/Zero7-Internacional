/* =====================================================================
   CAMPANHA ATUAL — objeto único. Na próxima promoção, trocar ESTE objeto
   (e as chaves "camp.*" em lang/*.json, se a copy mudar) deve bastar.

   Carregado SÍNCRONO no <head> (arquivo minúsculo): decide antes do 1º
   paint se a campanha está no ar. Se estiver, liga <html class="camp-on">
   e as cores. Todo o CSS da campanha (tarja, faixa dos planos, selos e
   destaque do 50k — css/campanha.css) só existe sob .camp-on.
   Depois do fim: nada aparece, nada é reservado, nada pula.

   Comportamento: js/campanhaTarja.js (tarja/faixa) e js/sectionPlanos.js
   (pré-seleção, selos do card, "black card"). Conferir: node tools/check-tarja.mjs
   ===================================================================== */
(function () {
  var C = window.Z7_CAMPANHA = {
    id: 'planos-black-2026',
    nome: 'Planos Black',

    // Fim da campanha, horário de Brasília (-03:00). Depois disso tudo some junto.
    fim: '2027-12-31T23:59:00-03:00',

    // Fim do cronômetro da tarja/faixa (horário de Brasília): 24 h a partir de
    // 27/11 12:32. Ao zerar, fica em 00:00:00 (a campanha segue até "fim").
    // Sem esta chave, o cronômetro conta até a meia-noite local de cada dia.
    timerFim: '2026-11-28T12:32:00-03:00',

    cupom: 'BLACK07',                     // um código só (tarja; o card usa PLAN_CUPOM em sectionPlanos.js)

    // número da copy "80% OFF em todos os planos" (chave "ate" mantida por
    // compatibilidade com data-camp-num="ate" e tools/check-tarja.mjs).
    // Os selos do card NÃO usam este número: calculam o desconto real de
    // cada plano a partir do data/planos.json.
    pct: { ate: 80 },

    // Pré-seleção e destaque visual do plano são flags independentes:
    //   - selecionarPorPadrao: abre a seção já no capital/modo alvo, e o CTA
    //     "Ver planos" da tarja garante esse capital/modo ao chegar em #plan.
    //   - destacarVisualmente: liga o anel âmbar pulsante, o selo "-XX%"
    //     flutuante e a borda/card dourado do capital destacado. Off: com
    //     80% em tudo, destacar um capital sugeriria uma vantagem que não existe.
    destaque: {
      capital: '50k',
      modo: 'com_ativacao',
      selecionarPorPadrao: true,
      destacarVisualmente: false,
    },

    // modos que exibem o selo "BLACK • 80%" no card
    modos: ['com_ativacao', 'sem_ativacao', 'liberty', 'funding_pass'],

    // "Black card": planos com a condição especial da campanha. Ligam, no
    // seletor, o grupo "BLACK • SEM COLCHÃO"; no card, a fibra de carbono +
    // borda de ouro, o lacre "SEM COLCHÃO" e o selo do card preenchido.
    // Lista vazia (ou sem a chave) = nenhum plano black.
    black: {
      modos: ['com_ativacao', 'sem_ativacao'],
    },

    // cores (viram --camp-* no :root, antes do 1º paint). Ouro METÁLICO: o que
    // faz parecer ouro é o contraste sombra/brilho dentro do gradiente, não a
    // saturação. 1 = brilho ... 6 = sombra funda. Os gradientes que usam estes
    // tons ficam em css/campanha.css (--camp-grad-ouro e variantes).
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
  };

  var fim = Date.parse(C.fim);
  C.ativa = !(fim && Date.now() >= fim);
  if (!C.ativa) return;

  var h = document.documentElement;
  h.classList.add('camp-on');
  // planos black configurados: o CSS reserva o espaço do grupo de abas desde o 1º frame
  if (C.black && C.black.modos && C.black.modos.length) h.classList.add('camp-black');
  for (var k in C.cores) h.style.setProperty('--camp-' + k, C.cores[k]);
})();
