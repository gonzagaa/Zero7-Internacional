#!/usr/bin/env node
/* =====================================================================
   Laboratório da campanha + hero — Playwright + http efêmero (127.0.0.1).

   node tools/screenshots.mjs           checagens + capturas + GIFs
   node tools/screenshots.mjs --so-cls  só o CLS (para comparar antes/depois)
   Z7_ROOT=<pasta>  serve outra cópia do site (ex.: export do commit anterior)
   Z7_OUT=<pasta>   saída (padrão: tools/screenshots-out, fora do git)

   Em /home e /home/v2, larguras 320, 390, 768, 1024, 1280 e 1920:
   - TEXTO COBERTO: elementsFromPoint em cada linha de texto da tarja, da
     faixa, das abas, do seletor de tamanho, do card (4 planos) e da hero,
     com pointer-events ligado em tudo (camadas pointer-events:none também
     contam). Falha se uma camada de efeito pintar por cima do texto.
   - TICKERS DA HERO: nenhum encosta (8px) no texto ou no botão da hero
     (geometria: eles ficam por baixo do texto na pintura).
   - ALTURA DO CARD: 4 abas × 5 tamanhos -> a mesma; seletores não se movem.
   - Faixa ≤ 82px (≥1080) e ≤ 112px (<1080); nada estoura na horizontal.
   - CONTRASTE AA no pior caso: o texto é escondido, o fundo real é
     fotografado e comparado com o tom mais claro e o mais escuro do texto
     (texto em gradiente = as paradas extremas do gradiente de verdade).
   - Tarja (link) abre Activation 50k. CLS do carregamento (topo e #plan).
   - Console: erros (separa os conhecidos de terceiros / pré-existentes).
   - prefers-reduced-motion = nada anima; card fora da tela = pausado.
   - EN e ES (1280 e 390): texto coberto, estouro da faixa, alturas.
   Saída: PNGs (390 e 1280), GIF do letreiro da tarja, vídeo de ~8s.
   ===================================================================== */
import { createServer } from 'node:http';
import { createReadStream, promises as fs } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.env.Z7_ROOT || path.join(AQUI, '..'));
const OUT = path.resolve(process.env.Z7_OUT || path.join(AQUI, 'screenshots-out'));
const SO_CLS = process.argv.includes('--so-cls');
await fs.mkdir(OUT, { recursive: true });

/* ---------- servidor estático efêmero ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.webm': 'video/webm', '.mp4': 'video/mp4',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.ico': 'image/x-icon',
};
const server = createServer(async (req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  let abs = path.normalize(path.join(ROOT, rel === '/' ? '/index.html' : rel));
  if (!abs.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
  try { if ((await fs.stat(abs)).isDirectory()) abs = path.join(abs, 'index.html'); }
  catch { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-cache');
  createReadStream(abs).on('error', () => { res.statusCode = 404; res.end(); }).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

const PAGINAS = [
  { slug: 'v1', url: (l = 'pt') => `${base}/index.html?lang=${l}` },
  { slug: 'v2', url: (l = 'pt') => `${base}/v2/index.html?lang=${l}` },
];
const LARGURAS = [320, 390, 768, 1024, 1280, 1920];
const COM_PNG = [390, 1280];
const ALTURA = (w) => (w < 768 ? 844 : w < 1280 ? 1024 : w >= 1920 ? 1080 : 900);
const contexto = (browser, w, extra = {}) => browser.newContext({
  viewport: { width: w, height: ALTURA(w) }, deviceScaleFactor: 2,
  isMobile: w < 768, hasTouch: w < 768, ...extra,
});

// Erros já existentes / de terceiros (não vêm da campanha)
const CONHECIDOS = [/Failed to load resource/i, /reclameaqui/i, /CORS/i, /getComputedStyle/i,
  /setting 'innerHTML'/i /* script/global.js anima .reveal-word, que não existe mais na página */];

// Camadas de efeito/decoração: nunca podem pintar por cima de texto
const EFEITOS = ['.zbk__fibra', '.zbk__luz', '.zbk-faixa__fibra', '.zbk-faixa__luz', '.mt-black__fibra', '.mt-black__ring',
  '.bc-fx', '.bc-ring', '.bc-lacre', '.bc-sweep', '.bc-impacto', '.bc-spec', '.hero-tickers', '#home .image'].join(',');
// Cópia do texto usada no brilho do "80% OFF" (fica por cima do próprio texto, de propósito)
const COPIAS = '.zbk-faixa__shine';

/* ---------- texto coberto ---------- */
async function textoCoberto(page, raizSel) {
  const total = { pontos: 0, falhas: [], avisos: [] };
  const passos = await page.evaluate((s) => {
    const r = document.querySelector(s);
    if (!r || !r.getClientRects().length) return [];
    if (getComputedStyle(r).position === 'fixed') return [-1];          // tarja: não rola
    const b = r.getBoundingClientRect(), top = b.top + scrollY, h = innerHeight * 0.7, ys = [];
    for (let y = top - 140; y < top + b.height; y += h) ys.push(Math.max(0, y));
    return ys;
  }, raizSel);
  for (const y of passos) {
    if (y >= 0) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(120); }
    const r = await page.evaluate(({ raizSel, EFEITOS, COPIAS }) => {
      const st = document.createElement('style');
      st.textContent = '*, *::before, *::after { pointer-events: auto !important; }';
      document.head.append(st);
      const cs = (e) => getComputedStyle(e);
      const invisivel = (n) => { for (let e = n; e && e.nodeType === 1; e = e.parentElement) { const c = cs(e); if (c.opacity === '0' || c.visibility === 'hidden' || c.display === 'none') return true; } return false; };
      const fixo = (n) => { for (let e = n; e && e.nodeType === 1; e = e.parentElement) if (cs(e).position === 'fixed') return true; return false; };
      const nome = (e) => (typeof e.className === 'string' ? e.className : e.className.baseVal || e.nodeName).trim().split(/\s+/).slice(0, 2).join('.') || e.nodeName;
      const out = { pontos: 0, falhas: [], avisos: [] };
      for (const raiz of document.querySelectorAll(raizSel)) {
        const tw = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.data.trim() ? 1 : 2) });
        for (let t; (t = tw.nextNode());) {
          const el = t.parentElement;
          if (el.closest('.zbk__sr, .camp-sr, .z7-defs, ' + COPIAS) || invisivel(el)) continue;
          if (el.closest('.zbk__grupo[aria-hidden="true"]')) continue;      // cópias do letreiro
          const rg = document.createRange(); rg.selectNodeContents(t);
          for (const q of rg.getClientRects()) {
            if (q.width < 2 || q.height < 2) continue;
            for (const fx of [0.15, 0.5, 0.85]) {
              const x = q.left + q.width * fx, y = q.top + q.height / 2;
              if (x < 1 || y < 1 || x > innerWidth - 1 || y > innerHeight - 1) continue;
              out.pontos++;
              for (const h of document.elementsFromPoint(x, y)) {
                if (h === el || el.contains(h)) break;                     // chegou no texto antes de tudo
                if (h.closest(COPIAS) || invisivel(h)) continue;
                if (fixo(h) && !fixo(el)) break;                            // tarja/menu fixos por cima na rolagem
                const efx = h.closest(EFEITOS);
                const item = `"${t.data.trim().slice(0, 28)}" sob ${nome(efx || h)}`;
                if (efx) out.falhas.push(item);
                else if (h.contains(el)) out.avisos.push(item + ' (pseudo do ancestral)');
                else out.avisos.push(item);
                break;
              }
            }
          }
        }
      }
      st.remove();
      return out;
    }, { raizSel, EFEITOS, COPIAS });
    total.pontos += r.pontos; total.falhas.push(...r.falhas); total.avisos.push(...r.avisos);
  }
  total.falhas = [...new Set(total.falhas)];
  total.avisos = [...new Set(total.avisos)];
  return total;
}

/* ---------- tickers da hero x texto (geometria, margem de 8px) ---------- */
async function tickersHero(page) {
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(150);
  return page.evaluate(() => {
    const tks = [...document.querySelectorAll('.hero-tk')].filter((e) => e.getClientRects().length);
    if (!tks.length) return null;
    const alvos = [];
    for (const e of document.querySelectorAll('#home .text .hero-badge, #home .text .hero-black, #home .text .z7-btnx, #home .text .hero-camp')) {
      const r = e.getBoundingClientRect();
      if (r.width && r.height) alvos.push([e.className.split(' ')[0], r]);
    }
    for (const e of document.querySelectorAll('#home .text h1, #home .text > p')) {
      const rg = document.createRange(); rg.selectNodeContents(e);
      for (const q of rg.getClientRects()) alvos.push([e.tagName.toLowerCase(), q]);
    }
    const M = 8, ruins = [];
    for (const tk of tks) {
      const a = tk.getBoundingClientRect();
      for (const [n, b] of alvos) {
        if (a.right + M > b.left && a.left - M < b.right && a.bottom + M > b.top && a.top - M < b.bottom) ruins.push(`${tk.className.split(' ')[1]} encosta em ${n}`);
      }
      if (a.left < 0 || a.right > innerWidth) ruins.push(`${tk.className.split(' ')[1]} sai da tela`);
    }
    return { n: tks.length, ruins: [...new Set(ruins)] };
  });
}

/* ---------- contraste AA (pior caso medido em pixels) ---------- */
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const razao = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const mistura = (fg, a, bg) => fg.map((v, i) => v * a + bg[i] * (1 - a));

async function contraste(page, sel, rotulo) {
  const loc = page.locator(sel).first();
  if (!(await loc.count())) return null;
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(150);
  const info = await page.evaluate(({ sel, COPIAS }) => {
    // o 1º que esteja inteiro na tela (o letreiro anda: as cópias ficam meio para fora)
    const dentro = (r) => r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && dentro(e.getBoundingClientRect()));
    if (!el) return null;
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.data.trim() ? 1 : 2) });
    const t = tw.nextNode(); if (!t) return null;
    const rg = document.createRange(); rg.selectNodeContents(t);
    const q = rg.getClientRects()[0]; if (!q || !dentro(q)) return null;
    const host = t.parentElement, c = getComputedStyle(host);
    // texto em gradiente: as cores do gradiente de verdade (paradas extremas)
    let cores = null;
    for (let e = host; e; e = e.parentElement) {
      const k = getComputedStyle(e);
      if (k.backgroundClip === 'text' || k.webkitBackgroundClip === 'text') {
        const cv = document.createElement('canvas').getContext('2d');
        cores = (k.backgroundImage.match(/(rgba?|color)\([^()]*\)/g) || []).map((s) => {
          cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1);
          return [...cv.getImageData(0, 0, 1, 1).data.slice(0, 3)];
        });
        break;
      }
      if (e === el) break;
    }
    el.setAttribute('data-sonda', '');
    const st = document.createElement('style'); st.id = 'sonda-css';
    st.textContent = `[data-sonda], [data-sonda] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }
      ${COPIAS} { visibility: hidden !important; }`;
    document.head.append(st);
    const limpa = (e) => { const k = getComputedStyle(e); if (k.backgroundClip === 'text' || k.webkitBackgroundClip === 'text') { e.style.setProperty('background-image', 'none', 'important'); e.setAttribute('data-sonda-bg', ''); } };
    [el, ...el.querySelectorAll('*')].forEach(limpa);
    for (let e = el.parentElement; e; e = e.parentElement) limpa(e);
    return {
      x: q.left + 1, y: q.top + 1, w: Math.max(2, q.width - 2), h: Math.max(2, q.height - 2),
      cor: (c.webkitTextFillColor && c.webkitTextFillColor !== c.color) ? c.webkitTextFillColor : c.color,
      cores, px: parseFloat(c.fontSize), peso: parseInt(c.fontWeight, 10) || 400,
    };
  }, { sel, COPIAS });
  if (!info) return null;
  await page.waitForTimeout(60);
  const buf = await page.screenshot({ clip: { x: info.x, y: info.y, width: info.w, height: info.h } });
  await page.evaluate(() => {
    document.getElementById('sonda-css')?.remove();
    document.querySelectorAll('[data-sonda-bg]').forEach((e) => { e.style.removeProperty('background-image'); e.removeAttribute('data-sonda-bg'); });
    document.querySelectorAll('[data-sonda]').forEach((e) => e.removeAttribute('data-sonda'));
  });
  const fundo = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height).data, px = [];
    const l = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    for (let i = 0; i < d.length; i += 4) px.push([0.2126 * l(d[i]) + 0.7152 * l(d[i + 1]) + 0.0722 * l(d[i + 2]), d[i], d[i + 1], d[i + 2]]);
    px.sort((a, b) => a[0] - b[0]);
    const p = (f) => px[Math.min(px.length - 1, Math.floor(px.length * f))].slice(1);
    return { escuro: p(0.02), claro: p(0.98) };
  }, buf.toString('base64'));
  const rgba = (s) => { const m = s.match(/[\d.]+/g).map(Number); return { c: m.slice(0, 3), a: m.length > 3 ? m[3] : 1 }; };
  let textos = [rgba(info.cor)];
  if (info.cores && info.cores.length) {
    const ord = [...info.cores].sort((a, b) => lum(a) - lum(b));
    textos = [{ c: ord[0], a: 1 }, { c: ord[ord.length - 1], a: 1 }];
  }
  let pior = Infinity;
  for (const t of textos) for (const bg of [fundo.escuro, fundo.claro]) pior = Math.min(pior, razao(mistura(t.c, t.a, bg), bg));
  const grande = info.px >= 24 || (info.px >= 18.66 && info.peso >= 700);
  const req = grande ? 3 : 4.5;
  return { rotulo, razao: +pior.toFixed(2), req, ok: pior >= req };
}

/* ---------- altura do card: 4 abas × 5 tamanhos ---------- */
async function alturasCard(page) {
  await page.evaluate(() => document.querySelector('#plan .mode-toggle').scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(300);
  const MODOS = ['com_ativacao', 'sem_ativacao', 'liberty', 'funding_pass'];
  const CAPS = ['25k', '50k', '100k', '150k', '250k'];
  const tabela = {}; const pos = new Set(); const rolagem = new Set();
  for (const m of MODOS) {
    await page.click(`#plan .mode-toggle [data-mode="${m}"]`); await page.waitForTimeout(550);
    tabela[m] = [];
    for (const c of CAPS) {
      const b = page.locator(`#plan .seg--capital [data-capital="${c}"]`);
      if (await b.isDisabled()) { tabela[m].push(null); continue; }
      await b.click(); await page.waitForTimeout(520);
      const r = await page.evaluate(() => {
        const y = (s) => Math.round(document.querySelector(s).getBoundingClientRect().top);
        return { h: Math.round(document.querySelector('#plan .plan-card').getBoundingClientRect().height), sel: `${y('#plan .mode-toggle')}/${y('#plan .seg--capital')}`, sy: Math.round(scrollY) };
      });
      tabela[m].push(r.h); pos.add(r.sel); rolagem.add(r.sy);
    }
  }
  const hs = Object.values(tabela).flat().filter((x) => x != null);
  return { tabela, min: Math.min(...hs), max: Math.max(...hs), pos: [...pos], rolagem: [...rolagem] };
}

/* ---------- CLS do carregamento (sem interação) ---------- */
async function medirCLS(browser, url, w) {
  const ctx = await contexto(browser, w);
  await ctx.addInitScript(() => {
    window.__cls = 0; window.__fontes = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        if (e.hadRecentInput) continue;
        window.__cls += e.value;
        window.__fontes.push(e.value.toFixed(4) + ' ' + (e.sources || []).map((s) => s.node && (s.node.className || s.node.nodeName)).filter(Boolean).map(String).map((n) => n.split(' ')[0]).join('+'));
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  await p.waitForTimeout(3500);
  const r = await p.evaluate(() => ({ cls: window.__cls, fontes: window.__fontes.slice(0, 4) }));
  await ctx.close();
  return r;
}

/* ---------- navegador (usa o chromium já baixado, se houver) ---------- */
let execPath = null;
if (process.env.LOCALAPPDATA) {
  const cache = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
  try {
    for (const d of (await fs.readdir(cache)).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
      const p = path.join(cache, d, 'chrome-win64', 'chrome.exe');
      try { await fs.access(p); execPath = p; break; } catch {}
    }
  } catch {}
}
const browser = await chromium.launch(execPath ? { executablePath: execPath } : {});
let falhou = false;
const marca = (ok) => { if (!ok) falhou = true; return ok ? '✓' : '✗'; };
const ff = (args) => spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });

// card com folga (o lacre vaza do card): recorte da página inteira em coordenadas do documento
async function fotoCard(page, arq) {
  const r = await page.evaluate(() => { const b = document.querySelector('#plan .plan-card').getBoundingClientRect(); return { x: b.left, y: b.top + scrollY, w: b.width, h: b.height, vw: innerWidth }; });
  const x = Math.max(0, r.x - 64), y = r.y - 64;
  await page.screenshot({ path: arq, fullPage: true, clip: { x, y, width: Math.min(r.vw - x, r.w + 128), height: r.h + 96 } });
}

try {
  /* ===== CLS ===== */
  console.log(`\n== CLS (carregamento, sem interação) — ${ROOT}`);
  for (const pg of PAGINAS) for (const w of LARGURAS) {
    const topo = await medirCLS(browser, pg.url(), w);
    const plan = await medirCLS(browser, pg.url() + '#plan', w);
    console.log(`  ${pg.slug} ${String(w).padStart(4)}  topo ${topo.cls.toFixed(4)}  #plan ${plan.cls.toFixed(4)}${plan.fontes.length ? '   (' + plan.fontes.join(' | ') + ')' : ''}`);
  }
  if (SO_CLS) throw 'fim';

  /* ===== checagens + capturas (pt) ===== */
  for (const pg of PAGINAS) for (const w of LARGURAS) {
    const ctx = await contexto(browser, w);
    const p = await ctx.newPage();
    const erros = [];
    p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    p.on('pageerror', (e) => erros.push(e.message));
    const tag = `${pg.slug}-${w}`, png = COM_PNG.includes(w);
    const foto = async (sel, nome) => {
      if (!png) return;
      const l = p.locator(sel).first();
      if (!(await l.count())) return;
      await l.scrollIntoViewIfNeeded().catch(() => {});
      await p.waitForTimeout(300);
      await l.screenshot({ path: path.join(OUT, `${tag}-${nome}.png`) });
    };
    const linhas = [];
    const texto = async (sel, nome) => {
      const r = await textoCoberto(p, sel);
      linhas.push(`  ${marca(!r.falhas.length)} texto livre de efeitos — ${nome} (${r.pontos} pontos)`);
      r.falhas.slice(0, 6).forEach((f) => linhas.push(`      ✗ ${f}`));
      r.avisos.slice(0, 3).forEach((f) => linhas.push(`      · ${f}`));
    };
    const contr = [];
    const sondar = async (lista) => { for (const [s, n] of lista) { const c = await contraste(p, s, n); if (c) contr.push(c); } };
    const modo = (m) => p.click(`#plan .mode-toggle [data-mode="${m}"]`).then(() => p.waitForTimeout(900));
    const centro = async () => { await p.evaluate(() => document.querySelector('#plan .plan-card').scrollIntoView({ block: 'center' })); await p.waitForTimeout(700); };

    await p.goto(pg.url(), { waitUntil: 'networkidle', timeout: 30000 });
    await p.waitForTimeout(2000);

    // hero + tarja
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200);
    if (png) await p.screenshot({ path: path.join(OUT, `${tag}-primeira-tela.png`) });
    const tk = await tickersHero(p);
    if (tk) linhas.push(`  ${marca(!tk.ruins.length)} tickers da hero (${tk.n}) longe do texto, do selo, do botão e da linha do cupom${tk.ruins.length ? ': ' + tk.ruins.join(', ') : ''}`);
    const heroGeo = await p.evaluate(() => {
      const b = (s) => document.querySelector(s)?.getBoundingClientRect();
      const linha = b('#home .hero-camp'), selo = b('#home .hero-black');
      return { fim: Math.round(Math.max(linha?.bottom || 0, b('#home .text .z7-btnx').bottom)), selo: Math.round(selo?.height || 0), vh: innerHeight };
    });
    linhas.push(`  ${marca(heroGeo.fim <= heroGeo.vh - 16)} hero: título, botão e linha do cupom terminam em ${heroGeo.fim}px (tela ${heroGeo.vh}px) · selo da Black ${heroGeo.selo}px`);
    await texto('#home .text', 'hero');
    const geo = await p.evaluate(() => {
      const f = document.querySelector('.zbk-faixa'), c = document.querySelector('#plan .plan-card');
      const rf = f.getBoundingClientRect(), rc = c.getBoundingClientRect();
      return {
        tarja: Math.round(document.querySelector('.zbk')?.getBoundingClientRect().height || 0),
        l1: Math.round(document.querySelector('.zbk__l1')?.getBoundingClientRect().height || 0),
        faixa: Math.round(rf.height),
        estouroFaixa: f.scrollWidth - f.clientWidth,
        largura: [Math.round(rf.left), Math.round(rf.width), Math.round(rc.left), Math.round(rc.width)],
        estouroPagina: document.documentElement.scrollWidth - innerWidth,
      };
    });
    const limFaixa = w >= 1080 ? 64 : 100;
    const [fl, fw, cl, cw] = geo.largura;
    linhas.push(`  ${marca(geo.faixa <= limFaixa && geo.estouroFaixa <= 1)} alturas: tarja ${geo.tarja}px (linha do timer ${geo.l1}px) · faixa ${geo.faixa}px (alvo ≤${limFaixa})${geo.estouroFaixa > 1 ? ` · faixa estoura ${geo.estouroFaixa}px` : ''}`);
    linhas.push(`  ${marca(Math.abs(fl - cl) <= 1 && Math.abs(fw - cw) <= 1)} faixa na largura do card: faixa ${fl}+${fw} · card ${cl}+${cw}`);
    linhas.push(`  ${marca(geo.estouroPagina <= 0)} sem rolagem horizontal${geo.estouroPagina > 0 ? ` (estoura ${geo.estouroPagina}px)` : ''}`);
    await foto('.zbk', 'tarja');
    await texto('.zbk', 'tarja');
    await sondar([
      ['.zbk .zbk__selo-txt', 'linha do timer: PLANOS BLACK (preto no ouro)'], ['.zbk .zbk__tlabel', 'linha do timer: a oferta termina em'],
      ['.zbk__l1 .zbk__timer', 'linha do timer: timer'],
      ['.zbk .zbk__ouro', 'letreiro: 80% OFF EM TODOS OS PLANOS'], ['.zbk .zbk__pilar > span', 'letreiro: sem colchão'],
      ['#home .hero-black__txt', 'hero: selo da Black'], ['#home .hero-camp > span', 'hero: linha do cupom'], ['#home .hero-camp__cupom', 'hero: BLACK07'],
    ]);

    // faixa (cabeçalho limpo sobre o fundo claro)
    await foto('.zbk-faixa', 'faixa');
    await texto('.zbk-faixa', 'faixa');
    await sondar([
      ['.zbk-faixa__gold', 'faixa: 80% OFF (ouro escuro)'], ['.zbk-faixa__todos', 'faixa: em todos os planos'],
      ['.zbk-faixa__rot', 'faixa: a oferta termina em'], ['.zbk-faixa__timer', 'faixa: dígitos'],
      ['.zbk-faixa .zbk__code', 'faixa: BLACK07'], ['.zbk-faixa .zbk__cupom-rot', 'faixa: Cupom'],
    ]);

    // abas + card black (Activation 50k)
    await foto('#plan .box', 'abas');
    await texto('#plan .mode-toggle', 'abas (Black ativo)');
    await sondar([
      ['.mt-black__rot', 'abas: BLACK • SEM COLCHÃO'],
      ['.mt-black .is-active .z7-btnx__label', 'abas: Black ativa'],
      ['.mt-black .z7-btnx--toggle:not(.is-active) .z7-btnx__label', 'abas: Black inativa'],
    ]);
    await centro();
    await p.waitForTimeout(900);                                    // carimbo do lacre
    if (w >= 768) {                                                 // reflexo + tilt ligados
      const b = await p.locator('#plan .plan-card').boundingBox();
      await p.mouse.move(b.x + b.width * 0.3, b.y + Math.min(b.height, 900) * 0.25, { steps: 6 });
      await p.waitForTimeout(700);
    }
    if (png) {
      await fotoCard(p, path.join(OUT, `${tag}-card-activation.png`));
      // seção inteira: faixa + abas + tamanhos + card
      const r = await p.evaluate(() => {
        const a = document.querySelector('.zbk-faixa').getBoundingClientRect(), c = document.querySelector('#plan .plan-card').getBoundingClientRect();
        return { y: a.top + scrollY - 32, h: c.bottom - a.top + 80, vw: innerWidth };
      });
      await p.screenshot({ path: path.join(OUT, `${tag}-secao-planos.png`), fullPage: true, clip: { x: 0, y: r.y, width: r.vw, height: r.h } });
    }
    await texto('#plan .plan-card', 'card Activation (black)');
    await texto('#plan .seg--capital', 'seletor de tamanho (lacre)');
    await sondar([
      ['#plan .plan-card__badge', 'card: título'], ['#plan .camp-card-selo.is-on', 'card: BLACK • 80%'],
      ['#plan .bc-lacre__txt', 'card: lacre'], ['#plan .plan-card__price', 'card: preço'],
      ['#plan .plan-card__price-from', 'card: preço de'], ['#plan .plan-card__cupom', 'card: use o cupom'],
      ['#plan .plan-card__cupom b', 'card: BLACK07'], ['#plan .plan-card__chead--reward', 'card: FUNDING'],
      ['#plan .plan-card__panel--reward .plan-card__panel-title', 'card: FUNDING (celular)'],
      ['#plan .plan-card__clabel', 'card: rótulo da tabela'], ['#plan .plan-card__cval--highlight', 'card: destaque da tabela'],
      ['#plan .plan-card__item--highlight .plan-card__item-label', 'card: destaque (celular)'],
      ['#plan .plan-card__cta .z7-btnx__label', 'card: Quero esse plano'],
    ]);
    if (w >= 768) await p.mouse.move(2, 2);

    // pausa fora da tela
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400);
    const pausa = await p.evaluate(() => {
      const st = (s, ps) => { const e = document.querySelector(s); return e ? getComputedStyle(e, ps).animationPlayState : '-'; };
      return [st('.bc-ring', '::before'), st('.mt-black__ring', '::before'), st('.bc-lacre__brilho', null)];
    });
    linhas.push(`  ${marca(pausa.every((x) => x === 'paused'))} fora da tela: anel do card ${pausa[0]}, moldura das abas ${pausa[1]}, brilho do lacre ${pausa[2]}`);

    // Challenge (black), Liberty e Funding Pass (normais)
    await modo('sem_ativacao'); await centro();
    if (png) await fotoCard(p, path.join(OUT, `${tag}-card-challenge.png`));
    await texto('#plan .plan-card', 'card Challenge (black)');
    await modo('liberty'); await centro();
    const libBlack = await p.evaluate(() => document.querySelector('#plan .plan-card').classList.contains('is-black'));
    linhas.push(`  ${marca(!libBlack)} Liberty volta ao card normal`);
    if (png) await fotoCard(p, path.join(OUT, `${tag}-card-liberty.png`));
    await foto('#plan .box', 'abas-liberty');
    await texto('#plan .plan-card', 'card Liberty');
    await texto('#plan .mode-toggle', 'abas (Liberty ativo)');
    await sondar([['#plan .camp-card-selo.is-on', 'card normal: BLACK • 80%'], ['#plan .plan-card__price', 'card normal: preço']]);
    await modo('funding_pass');
    await texto('#plan .plan-card', 'card Funding Pass');
    if (png) {                                                      // Challenge e Liberty lado a lado
      const a = path.join(OUT, `${tag}-card-challenge.png`), b = path.join(OUT, `${tag}-card-liberty.png`);
      ff(['-i', a, '-i', b, '-filter_complex', '[0][1]scale2ref=oh*mdar:ih[x][y];[y][x]hstack', path.join(OUT, `${tag}-cards-challenge-liberty.png`)]);
    }

    // altura do card: 4 abas × 5 tamanhos
    const al = await alturasCard(p);
    const fmt = (x) => (x == null ? '   —' : String(x).padStart(5));
    linhas.push(`  ${marca(al.min === al.max && al.pos.length === 1 && al.rolagem.length === 1)} altura do card: ${al.min === al.max ? 'sempre ' + al.max + 'px' : 'varia ' + al.min + '–' + al.max + 'px'} · seletores ${al.pos.length === 1 ? 'parados' : 'MEXEM ' + al.pos.join(' ')} · rolagem ${al.rolagem.length === 1 ? 'parada' : 'MEXE'}`);
    linhas.push('      ' + '              25k  50k  100k 150k 250k');
    for (const [m, hs] of Object.entries(al.tabela)) linhas.push(`      ${m.padEnd(13)}${hs.map(fmt).join('')}`);

    // tarja (link) -> Activation 50k
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
    await p.click('.zbk__link'); await p.waitForTimeout(1400);
    const cta = await p.evaluate(() => ({
      modo: document.querySelector('#plan .mode-toggle .is-active')?.dataset.mode,
      cap: document.querySelector('#plan .seg--capital .selecionado')?.dataset.capital,
      black: document.querySelector('#plan .plan-card').classList.contains('is-black'),
    }));
    linhas.push(`  ${marca(cta.modo === 'com_ativacao' && cta.cap === '50k' && cta.black)} tarja (link), vindo de Funding Pass 250k -> ${cta.modo} ${cta.cap}${cta.black ? ' black' : ''}`);

    const novos = erros.filter((e) => !CONHECIDOS.some((r) => r.test(e)));
    linhas.push(`  ${marca(!novos.length)} console: ${novos.length ? novos.length + ' erro(s) novo(s)' : 'sem erros novos'} (${erros.length - novos.length} conhecidos)`);
    novos.slice(0, 5).forEach((e) => linhas.push('      ✗ ' + e.slice(0, 160)));
    const ruins = contr.filter((c) => !c.ok);
    const minimo = contr.reduce((m, c) => (c.razao / c.req < m.razao / m.req ? c : m), contr[0]);
    linhas.push(`  ${marca(!ruins.length)} contraste AA: ${contr.length} textos medidos; mais justo = ${minimo.rotulo} ${minimo.razao}:1 (mín. ${minimo.req})`);
    ruins.forEach((c) => linhas.push(`      ✗ ${c.rotulo}: ${c.razao}:1 (mín. ${c.req})`));
    if (w === 1280 && pg.slug === 'v1') contr.forEach((c) => linhas.push(`      · ${c.rotulo}: ${c.razao}:1 (mín. ${c.req})`));

    console.log(`\n→ ${tag}`); linhas.forEach((l) => console.log(l));
    await ctx.close();
  }

  /* ===== EN e ES ===== */
  for (const lang of ['en', 'es']) for (const w of [390, 1280]) {
    const ctx = await contexto(browser, w);
    const p = await ctx.newPage();
    await p.goto(PAGINAS[0].url(lang), { waitUntil: 'networkidle' });
    await p.waitForTimeout(2000);
    const linhas = [];
    const geo = await p.evaluate(() => {
      const f = document.querySelector('.zbk-faixa');
      const fim = Math.max(document.querySelector('#home .hero-camp').getBoundingClientRect().bottom, document.querySelector('#home .text .z7-btnx').getBoundingClientRect().bottom);
      return { faixa: Math.round(f.getBoundingClientRect().height), estouro: f.scrollWidth - f.clientWidth, pagina: document.documentElement.scrollWidth - innerWidth, hero: Math.round(fim), vh: innerHeight };
    });
    linhas.push(`  ${marca(geo.faixa <= (w >= 1080 ? 64 : 100) && geo.estouro <= 1 && geo.pagina <= 0)} faixa ${geo.faixa}px${geo.estouro > 1 ? ', estoura ' + geo.estouro + 'px' : ''}${geo.pagina > 0 ? ', página estoura' : ''}`);
    linhas.push(`  ${marca(geo.hero <= geo.vh - 16)} hero cabe na 1ª tela (termina em ${geo.hero}px de ${geo.vh}px)`);
    const tk = await tickersHero(p);
    if (tk) linhas.push(`  ${marca(!tk.ruins.length)} tickers da hero longe do texto${tk.ruins.length ? ': ' + tk.ruins.join(', ') : ''}`);
    for (const [s, n] of [['.zbk', 'tarja'], ['.zbk-faixa', 'faixa'], ['#plan .mode-toggle', 'abas'], ['#plan .plan-card', 'card Activation'], ['#home .text', 'hero']]) {
      if (s === '#plan .plan-card') { await p.evaluate(() => document.querySelector('#plan .plan-card').scrollIntoView({ block: 'center' })); await p.waitForTimeout(1200); }
      const r = await textoCoberto(p, s);
      linhas.push(`  ${marca(!r.falhas.length)} texto livre — ${n}${r.falhas.length ? ': ' + r.falhas.slice(0, 3).join('; ') : ''}`);
    }
    await fotoCard(p, path.join(OUT, `${lang}-v1-${w}-card-activation.png`));
    await p.locator('.zbk-faixa').screenshot({ path: path.join(OUT, `${lang}-v1-${w}-faixa.png`) });
    const al = await alturasCard(p);
    linhas.push(`  ${marca(al.min === al.max)} altura do card ${al.min === al.max ? 'sempre ' + al.max + 'px' : 'varia ' + al.min + '–' + al.max}`);
    console.log(`\n→ ${lang} v1 ${w}`); linhas.forEach((l) => console.log(l));
    await ctx.close();
  }

  /* ===== prefers-reduced-motion ===== */
  {
    const ctx = await contexto(browser, 1280, { reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto(PAGINAS[0].url(), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.querySelector('#plan .plan-card').scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(1200);
    const anim = await p.evaluate(() => {
      const alvos = [['.mt-black__ring', '::before'], ['.bc-ring', '::before'], ['.bc-spec', null], ['.bc-sweep', null],
        ['.bc-lacre', null], ['.bc-lacre__brilho', null], ['.bc-lacre', '::before'], ['.zbk__luz', null],
        ['.zbk-faixa__shine', null], ['.zbk__pulse', null], ['.zbk__l1', '::before'], ['.zbk__trilho', null],
        ['.hero-black__shine', null], ['#home .image', '::before']];
      return alvos.map(([s, ps]) => {
        const e = document.querySelector(s); if (!e) return null;
        const c = getComputedStyle(e, ps);
        const nomes = c.animationName.split(',').map((x) => x.trim());
        const parado = c.display === 'none' || nomes.every((n) => n === 'none' || n === 'zbkMostra');
        return { s: s + (ps || ''), parado, a: c.animationName };
      }).filter(Boolean);
    });
    const mexendo = anim.filter((a) => !a.parado);
    const centrado = await p.evaluate(() => { const t = document.querySelector('.zbk__trilho'); return getComputedStyle(t).justifyContent; });
    console.log(`\n→ prefers-reduced-motion (v1 1280)\n  ${marca(!mexendo.length)} ${mexendo.length ? 'ainda animam: ' + mexendo.map((a) => a.s + ' (' + a.a + ')').join(', ') : 'nada anima (' + anim.length + ' camadas conferidas)'} · letreiro ${centrado === 'center' ? 'parado e centralizado' : centrado}`);
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
    await p.locator('.zbk').screenshot({ path: path.join(OUT, 'v1-1280-tarja-reduced-motion.png') });
    await ctx.close();
  }

  /* ===== campanha expirada: tudo some sem salto, a pílula volta ===== */
  for (const pg of PAGINAS) for (const w of [390, 1280]) {
    const ctx = await contexto(browser, w);
    await ctx.addInitScript(() => { const ag = Date.parse('2028-06-01T12:00:00Z'); Date.now = () => ag; });
    const p = await ctx.newPage();
    await p.goto(pg.url(), { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => {
      const vis = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; };
      const fim = document.querySelector('#home .text .z7-btnx').getBoundingClientRect().bottom;
      return { on: document.documentElement.classList.contains('camp-on'), pilula: vis('#home .hero-badge'), selo: vis('#home .hero-black'), linha: vis('#home .hero-camp'), tarja: vis('.zbk'), faixa: vis('.zbk-faixa'), fim: Math.round(fim), vh: innerHeight };
    });
    const ok = !r.on && r.pilula && !r.selo && !r.linha && !r.tarja && !r.faixa && r.fim <= r.vh - 16;
    console.log(`→ campanha expirada ${pg.slug} ${w}: ${marca(ok)} ${r.on ? 'camp-on AINDA LIGADO · ' : ''}pílula ${r.pilula ? 'PROP FIRM de volta' : 'sumiu'} · selo/linha/tarja/faixa ${[r.selo, r.linha, r.tarja, r.faixa].some(Boolean) ? 'AINDA APARECEM' : 'somem'} · botão termina em ${r.fim}px de ${r.vh}px`);
    if (w === 1280) await p.screenshot({ path: path.join(OUT, `${pg.slug}-1280-primeira-tela-sem-campanha.png`) });
    await ctx.close();
  }

  /* ===== GIFs da tarja (1280): linha do timer e letreiro ===== */
  {
    const dir = path.join(OUT, 'video-tmp');
    await fs.rm(dir, { recursive: true, force: true });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, recordVideo: { dir, size: { width: 2560, height: 1440 } } });
    const t0 = Date.now();
    const p = await ctx.newPage();
    await p.goto(PAGINAS[0].url(), { waitUntil: 'networkidle' });
    await p.waitForTimeout(1800);
    const ini = (Date.now() - t0) / 1000;
    await p.waitForTimeout(7600);
    const video = p.video();
    await ctx.close();
    const webm = path.join(OUT, 'tarja-1280.webm');
    await fs.copyFile(await video.path(), webm);
    await fs.rm(dir, { recursive: true, force: true });
    const pal = 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4';
    const g1 = ff(['-ss', ini.toFixed(2), '-i', webm, '-t', '7', '-vf', `crop=1280:60:640:0,fps=20,${pal}`, path.join(OUT, 'tarja-linha-timer.gif')]);
    const g2 = ff(['-ss', ini.toFixed(2), '-i', webm, '-t', '6', '-vf', `crop=2560:152:0:0,scale=1600:-1:flags=lanczos,fps=20,${pal}`, path.join(OUT, 'tarja-1280.gif')]);
    console.log(`\n→ GIFs: linha do timer ${g1.status === 0 ? '✓' : '✗ ' + g1.stderr} · tarja inteira ${g2.status === 0 ? '✓' : '✗ ' + g2.stderr}`);
  }

  /* ===== vídeo ~8s em 1280: tarja, faixa, abas Black → normal → Black, card com reflexo ===== */
  {
    const dir = path.join(OUT, 'video-tmp');
    await fs.rm(dir, { recursive: true, force: true });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, recordVideo: { dir, size: { width: 1280, height: 800 } } });
    const t0 = Date.now();
    const p = await ctx.newPage();
    await p.goto(PAGINAS[0].url(), { waitUntil: 'networkidle' });
    await p.waitForTimeout(400);
    const ini = (Date.now() - t0) / 1000;
    await p.waitForTimeout(1800);
    await p.evaluate(() => { const f = document.querySelector('.zbk-faixa'); scrollTo({ top: f.getBoundingClientRect().top + scrollY - 90, behavior: 'smooth' }); });
    await p.waitForTimeout(1900);
    await p.click('#plan .mode-toggle [data-mode="liberty"]'); await p.waitForTimeout(1200);
    await p.click('#plan .mode-toggle [data-mode="com_ativacao"]'); await p.waitForTimeout(900);
    const b = await p.locator('#plan .plan-card').boundingBox();
    const y0 = Math.max(b.y + 80, 160), y1 = Math.min(b.y + 520, 760);
    await p.mouse.move(b.x + b.width * 0.12, y0);
    for (let i = 0; i <= 40; i++) { await p.mouse.move(b.x + b.width * (0.12 + 0.76 * i / 40), y0 + (y1 - y0) * Math.sin(Math.PI * i / 40)); await p.waitForTimeout(40); }
    await p.waitForTimeout(500);
    const fim = (Date.now() - t0) / 1000;
    const video = p.video();
    await ctx.close();
    const webm = path.join(OUT, 'planos-black-1280.webm');
    await fs.copyFile(await video.path(), webm);
    await fs.rm(dir, { recursive: true, force: true });
    const dur = (fim - ini).toFixed(2);
    const mp4 = ff(['-ss', ini.toFixed(2), '-i', webm, '-t', dur, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', path.join(OUT, 'planos-black-1280.mp4')]);
    console.log(`→ vídeo 1280: ${dur}s  mp4 ${mp4.status === 0 ? '✓' : '✗ ' + (mp4.error?.code || mp4.stderr)}`);
  }
} catch (e) {
  if (e !== 'fim') throw e;
} finally {
  await browser.close();
  server.close();
}
if (!SO_CLS) console.log(`\n${falhou ? '✗ HÁ FALHAS (ver acima)' : '✓ tudo certo'} — saída em ${OUT}`);
process.exit(falhou ? 1 : 0);
