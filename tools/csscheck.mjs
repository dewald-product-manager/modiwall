/* Does the cut-down stylesheet (see css.mjs) look the same as the whole one? Every element of every page, and what is
   drawn before and after it, is measured under both, at several screen sizes: as it stands, with everything hovered,
   focused and pressed, and with the classes the scripts hand out put on everything at once. Any difference is listed.

   Needs the preview (node tools/serve.mjs) and a Chrome of your own that listens:
     chrome --headless=new --remote-debugging-port=9333 --user-data-dir=<an empty folder> about:blank
   Run: node tools/csscheck.mjs [page,page|main|all] [390x844m,1440x900]   (m: a phone)                               */
import { readFileSync, readdirSync } from 'node:fs';
import { minCss } from './css.mjs';

const [which = 'main', sizes = '390x844m,820x1180m,1280x800,1920x1080'] = process.argv.slice(2);
const BASE = process.env.BASE || 'http://127.0.0.1:4188/';
const CHROME = process.env.CHROME || 'http://127.0.0.1:9333';
const every = readdirSync('public').filter((f) => f.endsWith('.html'));
const MAIN = ['index', 'vertical-garden', 'projects-artificial-walls', 'how-it-works', 'plants', 'journey', 'journal', 'get-a-quote', 'journal-herb-living-wall', 'journal-two-gold-walls', '404'].map((f) => `${f}.html`);
const pages = which === 'all' ? every : which === 'main' ? MAIN.filter((f) => every.includes(f)) : which.split(',').map((f) => `${f}.html`);

// hovering, focus and pressing become classes, so all of it can be tried at once
const plainly = (s) => s.replace(/:(hover|focus-visible|focus-within|focus|active)(?![\w-])/g, '.x-$1');
const files = readFileSync('build.mjs', 'utf8').match(/minCss\(\[([^\]]+)\]/)[1].match(/[\w]+/g);
const whole = minCss(files.map((f) => readFileSync(`src/css/${f}.css`, 'utf8').replace(/\r\n/g, '\n')).join('\n'));
const cut = readFileSync('public/css/site.css', 'utf8');
const scripts = new Set(readdirSync('public/js').map((f) => readFileSync(`public/js/${f}`, 'utf8')).join('\n').match(/[\w-]+/g));
const states = [...new Set([...whole.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]))].filter((c) => scripts.has(c) && !/^(x|avif|jpg|webp|svg|html)$/.test(c));
const pick = (n, of) => states.filter((_, i) => i % of === n);
const STATES = [['as it stands', []], ['hovered, focused and pressed', ['x-hover', 'x-focus-visible', 'x-focus', 'x-focus-within', 'x-active']],
  ['half of what the scripts set', pick(0, 2)], ['all of it, hovered', [...states, 'x-hover']]];

const t = await (await fetch(`${CHROME}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const wait = new Map();
let loaded = () => {};
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Page.loadEventFired') loaded(); });
const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'evaluation failed'); return r.result?.result?.value; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable');
await send('Page.setBypassCSP', { enabled: true });
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

// what runs in the page: put each stylesheet on in turn and write down every element's style
const inPage = `(async (A, B, states, still) => {
  const make = (s) => { const x = new CSSStyleSheet(); x.replaceSync(s); return x; };
  const a = make(A), b = make(B), rest = make('*,*::before,*::after{transition:none!important;animation:none!important}');
  for (const s of document.styleSheets) s.disabled = true;
  const els = [...document.querySelectorAll('html, body, body *')].filter((e) => !e.closest('script,template,noscript,defs'));
  const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.getAttribute('class') ? '.' + e.getAttribute('class').trim().split(/\\s+/).filter((c) => !states.some((s) => s[1].includes(c))).join('.') : '');
  const shot = () => els.map((e) => ['', '::before', '::after'].map((p) => { const s = getComputedStyle(e, p || null); return p && (s.content === 'none' || s.content === 'normal') ? '' : s.cssText; }));
  const out = [];
  for (const [label, classes] of states) {
    const own = els.map((e) => e.getAttribute('class'));
    if (classes.length) els.forEach((e) => e.classList.add(...classes));
    document.adoptedStyleSheets = still ? [a, rest] : [a];
    const x = shot();
    document.adoptedStyleSheets = still ? [b, rest] : [b];
    const y = shot();
    els.forEach((e, i) => { if (own[i] === null) e.removeAttribute('class'); else e.setAttribute('class', own[i]); });
    const seen = new Map();
    x.forEach((v, i) => v.forEach((s, j) => {
      if (s === y[i][j]) return;
      const cut = (q) => new Map(q.split(/;\\s*(?=[a-z-]+:\\s)/).map((d) => { const k = d.indexOf(':'); return [d.slice(0, k), d.slice(k + 1).trim()]; }));
      const p = cut(s), q = cut(y[i][j]);
      const diff = [...new Set([...p.keys(), ...q.keys()])].filter((k) => p.get(k) !== q.get(k) && (still || /^(animation|transition)/.test(k)));
      if (!diff.length) return;
      const key = name(els[i]) + ['', '::before', '::after'][j] + '  ' + diff.slice(0, 5).map((k) => k + ': ' + String(p.get(k)).slice(0, 60) + ' > ' + String(q.get(k)).slice(0, 60)).join('; ') + (diff.length > 5 ? ' +' + (diff.length - 5) : '');
      seen.set(key, (seen.get(key) || 0) + 1);
    }));
    out.push([label, els.length, [...seen].slice(0, 12), seen.size]);
  }
  document.adoptedStyleSheets = [];
  for (const s of document.styleSheets) s.disabled = false;
  return out;
})`;

let bad = 0;
let measured = 0;
for (const page of pages) {
  for (const wh of sizes.split(',')) {
    const phone = wh.endsWith('m');
    const [width, height] = wh.replace('m', '').split('x').map(Number);
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone });
    await send('Emulation.setTouchEmulationEnabled', { enabled: phone });
    const here = new Promise((r) => { loaded = r; });
    await send('Page.navigate', { url: BASE + page });
    await Promise.race([here, sleep(15000)]);
    await sleep(900);
    for (const [media, still] of [['', true], ['', false], ['reduce', true]]) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: media }] });
      const list = media || !still ? [STATES[0], STATES.at(-1)] : STATES;
      const r = await ev(`${inPage}(${JSON.stringify(plainly(whole))}, ${JSON.stringify(plainly(cut))}, ${JSON.stringify(list)}, ${still})`);
      for (const [label, n, diffs, all] of r) {
        measured += n;
        if (!all) continue;
        bad += all;
        console.log(`${page} ${wh} ${label}${media ? ', less motion' : ''}${still ? '' : ', timings'}: ${all} differ`);
        diffs.forEach(([k, c]) => console.log(`    ${c}x ${k}`));
      }
    }
    await send('Emulation.setEmulatedMedia', { features: [] });
  }
  console.log(`${page} done`);
}
console.log(bad ? `${bad} differences` : `no difference: ${measured} elements measured under both`);
await fetch(`${CHROME}/json/close/${t.id}`);
process.exit(bad ? 1 : 0);
