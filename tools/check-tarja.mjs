#!/usr/bin/env node
/* =====================================================================
   Checagem da campanha em /home e /home/v2 (o site não tem build, então
   o HTML existe em duas cópias: index.html e v2/index.html).

   1. Os blocos TARJA e FAIXA são IDÊNTICOS nas duas páginas:
        <!-- TARJA: manter idêntico em /home e /home/v2 --> ... <!-- /TARJA -->
        <!-- FAIXA: manter idêntico em /home e /home/v2 --> ... <!-- /FAIXA -->
   2. O número escrito no HTML (data-camp-num="ate") é o mesmo de
      js/campanha.js (pct.ate) — o 1º paint não pode mostrar outro número.
   3. A copy é verdade: "ATÉ X% OFF" -> X é o MAIOR desconto real do
      data/planos.json; "X% OFF em todos os planos" -> TODOS estão em X;
      com pct.modos ("X% OFF no Activation, Challenge e Liberty") -> todos
      os planos desses modos estão em X.

   4. A TARJA e a FAIXA não trazem cupom nem percentual escritos: só os ganchos
      (data-camp-code / data-camp-pct), e cada um existe em js/campanha.js.
      pct.<modo> (ex.: pct.funding_pass) = desconto real desse plano.

   Uso:   node tools/check-tarja.mjs
   Saída: 0 = tudo certo · 1 = algo diverge (diferença só de CRLF/LF é ignorada)
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGINAS = ['index.html', 'v2/index.html'];
const BLOCOS = ['TARJA', 'FAIXA'];
let falhou = false;
const erro = (m) => { console.error('✗ ' + m); falhou = true; };

function extrair(rel, nome) {
  const linhas = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
  const INICIO = `<!-- ${nome}: manter idêntico em /home e /home/v2 -->`, FIM = `<!-- /${nome} -->`;
  const ini = linhas.findIndex((l) => l.includes(INICIO));
  const fim = linhas.findIndex((l, i) => i > ini && l.includes(FIM));
  const dup = linhas.filter((l) => l.includes(INICIO)).length;
  if (ini < 0 || fim < 0) throw new Error(`${rel}: marcadores ${nome} não encontrados`);
  if (dup > 1) throw new Error(`${rel}: marcador ${nome} aparece ${dup} vezes`);
  return { rel, linha: ini + 1, bloco: linhas.slice(ini, fim + 1) };
}

// 1. blocos idênticos
const html = {};
for (const nome of BLOCOS) {
  try {
    const [a, b] = PAGINAS.map((p) => extrair(p, nome));
    html[nome] = a.bloco.join('\n');
    const n = Math.max(a.bloco.length, b.bloco.length);
    let ok = true;
    for (let i = 0; i < n; i++) {
      if (a.bloco[i] !== b.bloco[i]) {
        erro(`${nome} DIVERGE entre as páginas.\n  ${a.rel}:${a.linha + i}\n    ${a.bloco[i] ?? '(fim do bloco)'}\n  ${b.rel}:${b.linha + i}\n    ${b.bloco[i] ?? '(fim do bloco)'}\n  Edite uma e copie o bloco inteiro para a outra.`);
        ok = false; break;
      }
    }
    if (ok) console.log(`✓ ${nome} idêntica em ${PAGINAS.join(' e ')} (${a.bloco.length} linhas).`);
  } catch (e) { erro(e.message); }
}

// 2. número do HTML = objeto da campanha
const ctx = { window: {}, document: { documentElement: { classList: { add() {} }, style: { setProperty() {} } } }, Date };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/campanha.js'), 'utf8'), ctx);
const C = ctx.window.Z7_CAMPANHA;
const nums = PAGINAS.map((p) => fs.readFileSync(path.join(ROOT, p), 'utf8')).join('\n').match(/data-camp-num="ate">(\d+)</g) || [];
const diferentes = nums.map((m) => +m.match(/>(\d+)</)[1]).filter((n) => n !== C.pct.ate);
if (!nums.length) erro('nenhum data-camp-num="ate" nas páginas');
else if (diferentes.length) erro(`HTML mostra ${diferentes.join(', ')}% mas js/campanha.js diz pct.ate = ${C.pct.ate}`);
else console.log(`✓ HTML e js/campanha.js dizem o mesmo número: ${C.pct.ate}% (${nums.length} ocorrências).`);

// 3. A copy é verdade frente ao data/planos.json:
//    - com "Até" (data-i18n="camp.ate" nos blocos): X = MAIOR desconto real
//    - sem "Até" ("X% OFF em todos os planos"): TODOS os planos estão em X
//    - com pct.modos ("X% OFF no Activation, Challenge e Liberty"): TODOS os
//      planos desses modos estão em X, e a copy "em todos os planos" não aparece
const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/planos.json'), 'utf8'));
const num = (x) => parseFloat(String(x).replace(/[^0-9,]/g, '').replace(',', '.'));
const CHAVE = { com_ativacao: 'comAtivacao', sem_ativacao: 'semAtivacao', funding_pass: 'fundingPass', liberty: 'liberty' };
const MODOS_PCT = Array.isArray(C.pct.modos) && C.pct.modos.length ? C.pct.modos.map((m) => CHAVE[m]) : Object.values(CHAVE);
const blocosTxt = Object.values(html).join('\n');
if (C.pct.modos && blocosTxt.includes('data-i18n="camp.todos"')) erro('pct.modos definido, mas os blocos ainda dizem "em todos os planos" (camp.todos).');
let max = 0, min = 100, onde = '', ondeMin = '';
for (const [cap, c] of Object.entries(P.capitais))
  for (const k of MODOS_PCT) {
    if (!c.precos[k]) continue;
    const p = Math.round((1 - num(c.precos[k]) / num(c.precos[k + 'De'])) * 100);
    if (p > max) { max = p; onde = `${k} ${cap}`; }
    if (p < min) { min = p; ondeMin = `${k} ${cap}`; }
  }
const comAte = Object.values(html).some((b) => b.includes('data-i18n="camp.ate"'));
if (comAte) {
  if (max !== C.pct.ate) erro(`"ATÉ ${C.pct.ate}% OFF" não bate com o planos.json: o maior desconto real é ${max}% (${onde}).`);
  else console.log(`✓ "ATÉ ${C.pct.ate}% OFF" confere: maior desconto real do planos.json = ${max}% (${onde}).`);
} else if (min !== C.pct.ate || max !== C.pct.ate) {
  erro(`"${C.pct.ate}% OFF ${C.pct.modos ? 'em ' + MODOS_PCT.join(', ') : 'em todos os planos'}" não é verdade: o desconto real vai de ${min}% (${ondeMin}) a ${max}% (${onde}).`);
} else if (C.pct.modos) {
  console.log(`✓ "${C.pct.ate}% OFF" em ${MODOS_PCT.join(', ')} confere: todos esses planos do planos.json estão em ${C.pct.ate}%.`);
} else {
  console.log(`✓ "${C.pct.ate}% OFF em todos os planos" confere: todos os planos do planos.json estão em ${C.pct.ate}%.`);
}

// 4. tarja e faixa: nada escrito à mão, e todo gancho tem valor na campanha
const pctDe = (k) => {
  const ps = Object.values(P.capitais).filter((c) => c.precos[CHAVE[k]]).map((c) => Math.round((1 - num(c.precos[CHAVE[k]]) / num(c.precos[CHAVE[k] + 'De'])) * 100));
  return [...new Set(ps)];
};
for (const k of Object.keys(CHAVE)) if (C.pct[k] != null) {
  const r = pctDe(k);
  if (r.length !== 1 || r[0] !== C.pct[k]) erro(`pct.${k} = ${C.pct[k]}% não bate com o planos.json (${r.join(', ')}%).`);
  else console.log(`✓ pct.${k} = ${C.pct[k]}% confere com o planos.json.`);
}
const cupons = [C.cupom, ...Object.values(C.cupons || {})];
for (const nome of BLOCOS) {
  const b = (html[nome] || '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const fixos = [...new Set(cupons.filter((c) => b.includes(c)))].concat(b.match(/\d+\s*%/g) || []);
  const semPct = [...b.matchAll(/data-camp-pct="([^"]+)"/g)].map((m) => m[1]).filter((k) => C.pct[k] == null);
  const semCupom = [...b.matchAll(/data-camp-c(?:ode|upom)="([^"]+)"/g)].map((m) => m[1]).filter((k) => !(C.cupons || {})[k]);
  if (fixos.length) erro(`${nome} com cupom ou percentual escrito no HTML: ${fixos.join(', ')}`);
  if (semPct.length) erro(`${nome} pede pct sem valor em js/campanha.js: ${semPct.join(', ')}`);
  if (semCupom.length) erro(`${nome} pede cupom sem valor em js/campanha.js: ${semCupom.join(', ')}`);
  if (!fixos.length && !semPct.length && !semCupom.length) console.log(`✓ ${nome} sem cupom nem percentual escritos à mão.`);
}

const fim = C.fim ? Date.parse(C.fim) : NaN;
const ate = isFinite(fim) ? `até ${new Date(fim).toISOString()}` : 'sem data de fim';
console.log(`  campanha "${C.nome}" ${ate} (${C.ativa ? 'no ar' : 'EXPIRADA'})`);
process.exit(falhou ? 1 : 0);
