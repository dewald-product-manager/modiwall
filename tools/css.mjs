/* The stylesheet, cut down to what the pages use. The source stylesheets were written in layers, each refining the last,
   so much of what they say is said again later, or about things that are no longer on any page. Nothing a visitor could
   ever see changes here; three kinds of thing are left out:
     1. a rule whose classes and ids never meet on one page (counting whatever the scripts add to it);
     2. a declaration that the same selector always overrules further on;
     3. animations nothing calls for.
   Used by build.mjs; tools/csscheck.mjs compares the result with the whole stylesheet, element by element. */

import { said } from './js.mjs';

// spaces taken out, except from what is in quotes
export const minCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split(/("[^"]*"|'[^']*')/)
  .map((x, i) => (i % 2 ? x : x.replace(/\s+/g, ' ').replace(/\s*([{};,>])\s*/g, '$1').replace(/:\s+/g, ':').replace(/;}/g, '}'))).join('').trim();

/* ---- reading a stylesheet: comments are already gone ---- */
const cutAt = (s, i, stop) => { // the next of the characters in `stop`, outside quotes and brackets
  let q = '', d = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c;
    else if (!d && stop.includes(c)) return i;
    else if (c === '(' || c === '[') d++;
    else if (c === ')' || c === ']') d--;
  }
  return -1;
};
export const splitAt = (s, ch) => { const out = []; let i = 0; for (;;) { const j = cutAt(s, i, ch); if (j < 0) break; out.push(s.slice(i, j)); i = j + 1; } out.push(s.slice(i)); return out; };
const closing = (s, i) => { // i is just past a {; where its } is
  let d = 1, q = '';
  for (; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '{') d++;
    else if (c === '}' && !--d) return i;
  }
  throw new Error('the stylesheet has a bracket too few');
};
const decls = (s) => splitAt(s, ';').map((x) => x.trim()).filter(Boolean).map((x) => {
  const k = x.indexOf(':');
  let v = x.slice(k + 1).trim();
  const imp = /!\s*important$/.test(v);
  if (imp) v = v.replace(/\s*!\s*important$/, '');
  const p = x.slice(0, k).trim();
  return { p: p.startsWith('--') ? p : p.toLowerCase(), v, imp };
});
const read = (s) => {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const j = cutAt(s, i, '{;');
    if (j < 0) { if (s.slice(i).trim()) throw new Error(`stray: ${s.slice(i, i + 60)}`); break; }
    const head = s.slice(i, j).trim();
    if (s[j] === ';') { if (head) out.push({ kind: 'line', head }); i = j + 1; continue; }
    const k = closing(s, j + 1);
    const inner = s.slice(j + 1, k);
    i = k + 1;
    if (/^@(media|supports|layer|container)\b/.test(head)) out.push({ kind: 'group', head, nodes: read(inner) });
    else if (head.startsWith('@')) out.push({ kind: 'block', head, inner });
    else out.push({ kind: 'rule', sels: splitAt(head, ',').map((x) => x.trim()), decls: decls(inner) });
  }
  return out;
};

/* ---- what a selector asks of a page: names that must all be there, and groups of which one must be ---- */
const reach = (s, i) => { let d = 1, q = ''; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')' && !--d) return i; } return s.length; };
const asks = (sel) => {
  const all = [];
  const any = [];
  for (let i = 0; i < sel.length;) {
    const c = sel[i];
    const name = () => sel.slice(i + 1).match(/^-?[_a-zA-Z][\w-]*/)?.[0] ?? '';
    if (c === '.' || c === '#') { const n = name(); all.push(n); i += 1 + n.length; }
    else if (c === '[') {
      const j = sel.indexOf(']', i);
      const n = sel.slice(i + 1, j).match(/^[\w-]+/)[0];
      if (n.startsWith('data-')) all.push(`[${n}`);
      i = j + 1;
    } else if (c === ':') {
      const m = sel.slice(i).match(/^::?([\w-]+)/);
      i += m[0].length;
      if (sel[i] !== '(') continue;
      const j = reach(sel, i + 1);
      const inner = sel.slice(i + 1, j);
      if (['is', 'where', 'has'].includes(m[1])) any.push(splitAt(inner, ',').map(asks));
      i = j + 1;
    } else if (/[a-zA-Z]/.test(c) && (i === 0 || /[\s>+~]/.test(sel[i - 1]))) {
      const n = sel.slice(i).match(/^[a-zA-Z][\w-]*/)[0];
      all.push(`<${n.toLowerCase()}`);
      i += n.length;
    } else i++;
  }
  return { all, any };
};
const alive = (a, has) => a.all.every(has) && a.any.every((g) => g.some((x) => alive(x, has)));

/* ---- how strong a selector is ---- */
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const more = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
export const weight = (sel) => {
  let w = [0, 0, 0];
  for (let i = 0; i < sel.length;) {
    const c = sel[i];
    if (c === '#' || c === '.') { const n = sel.slice(i + 1).match(/^-?[_a-zA-Z][\w-]*/)[0]; w = plus(w, c === '#' ? [1, 0, 0] : [0, 1, 0]); i += 1 + n.length; }
    else if (c === '[') { w = plus(w, [0, 1, 0]); i = sel.indexOf(']', i) + 1; }
    else if (c === ':') {
      const m = sel.slice(i).match(/^(::?)([\w-]+)/);
      i += m[0].length;
      const el = m[1] === '::' || ['before', 'after', 'first-line', 'first-letter'].includes(m[2]);
      if (sel[i] === '(') {
        const j = reach(sel, i + 1);
        const inner = sel.slice(i + 1, j);
        i = j + 1;
        if (['is', 'not', 'has'].includes(m[2])) w = plus(w, splitAt(inner, ',').map((x) => weight(x.trim())).sort((a, b) => more(b, a))[0]);
        else if (m[2] !== 'where') w = plus(w, el ? [0, 0, 1] : [0, 1, 0]);
      } else w = plus(w, el ? [0, 0, 1] : [0, 1, 0]);
    } else if (/[a-zA-Z]/.test(c) && (i === 0 || /[\s>+~]/.test(sel[i - 1]))) { const n = sel.slice(i).match(/^[a-zA-Z][\w-]*/)[0]; w = plus(w, [0, 0, 1]); i += n.length; }
    else i++;
  }
  return w;
};
/* the same thing said more plainly: what matches exactly the same elements, whatever its strength */
const plain = (sel, known) => {
  let s = sel.replace(/\s*([>+~])\s*/g, '$1').replace(/\s+/g, ' ').trim();
  let was;
  do {
    was = s;
    s = s.replace(/:not\(([.#])([\w-]+)\)/g, (m, k, n) => (known(n) ? m : '')); // not something that nothing is
    s = s.replace(/^:root (?=\S)/, '').replace(/^html (?=\S)/, ''); // everything is inside the root
    s = s.replace(/(\.[\w-]+)((?:\.[\w-]+)*?)\1(?![\w-])/g, '$1$2'); // .a.a
  } while (s !== was);
  return s;
};

/* ---- shorthands, and what each one sets ---- */
const sides = (p, t = '') => ['top', 'right', 'bottom', 'left'].map((x) => `${p}-${x}${t}`);
const logical = (p, t = '') => ['block', 'inline', 'block-start', 'block-end', 'inline-start', 'inline-end'].map((x) => `${p}-${x}${t}`);
const SHORT = {
  margin: [...sides('margin'), ...logical('margin')], padding: [...sides('padding'), ...logical('padding')],
  inset: ['top', 'right', 'bottom', 'left', ...logical('inset')],
  'margin-block': ['margin-block-start', 'margin-block-end'], 'margin-inline': ['margin-inline-start', 'margin-inline-end'],
  'padding-block': ['padding-block-start', 'padding-block-end'], 'padding-inline': ['padding-inline-start', 'padding-inline-end'],
  background: ['background-color', 'background-image', 'background-position', 'background-position-x', 'background-position-y', 'background-size', 'background-repeat', 'background-origin', 'background-clip', 'background-attachment'],
  font: ['font-style', 'font-variant', 'font-weight', 'font-stretch', 'font-size', 'line-height', 'font-family', 'font-variant-numeric', 'font-variant-ligatures', 'font-variant-caps'],
  border: [...sides('border'), ...sides('border', '-width'), ...sides('border', '-style'), ...sides('border', '-color'), 'border-width', 'border-style', 'border-color'],
  ...Object.fromEntries(['top', 'right', 'bottom', 'left'].map((x) => [`border-${x}`, [`border-${x}-width`, `border-${x}-style`, `border-${x}-color`]])),
  'border-color': sides('border', '-color'), 'border-width': sides('border', '-width'), 'border-style': sides('border', '-style'),
  'border-radius': ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius'],
  gap: ['row-gap', 'column-gap', 'grid-gap', 'grid-row-gap', 'grid-column-gap'],
  overflow: ['overflow-x', 'overflow-y'], flex: ['flex-grow', 'flex-shrink', 'flex-basis'], 'flex-flow': ['flex-direction', 'flex-wrap'],
  'place-items': ['align-items', 'justify-items'], 'place-content': ['align-content', 'justify-content'], 'place-self': ['align-self', 'justify-self'],
  'list-style': ['list-style-type', 'list-style-position', 'list-style-image'], outline: ['outline-width', 'outline-style', 'outline-color'],
  transition: ['transition-property', 'transition-duration', 'transition-timing-function', 'transition-delay'],
  animation: ['animation-name', 'animation-duration', 'animation-timing-function', 'animation-delay', 'animation-iteration-count', 'animation-direction', 'animation-fill-mode', 'animation-play-state'],
  'grid-template': ['grid-template-rows', 'grid-template-columns', 'grid-template-areas'], 'grid-area': ['grid-row', 'grid-column', 'grid-row-start', 'grid-row-end', 'grid-column-start', 'grid-column-end'],
  'grid-row': ['grid-row-start', 'grid-row-end'], 'grid-column': ['grid-column-start', 'grid-column-end'],
  'text-decoration': ['text-decoration-line', 'text-decoration-style', 'text-decoration-color', 'text-decoration-thickness'],
};
const covers = (a, b) => a === b || (SHORT[a]?.includes(b) ?? false);
// a value a browser of a few years ago may not know: what it would have fallen back on is kept
const NEW = /svh|dvh|lvh|svw|dvw|color-mix|okl|\bclip\b|balance|pretty|subgrid|scroll\(|view\(|fit-content|revert|-webkit-|calc-size/;
const NEWP = /^(-webkit-|-moz-|animation-timeline|animation-range|view-timeline|timeline-scope|text-wrap|overflow|aspect-ratio|field-sizing|interpolate-size|scrollbar|mask)/;

/* ---- when one set of conditions always holds where another does ---- */
const conds = (head) => {
  const m = head.match(/^@media\s*(.+)$/);
  if (!m || /,|\bnot\b|\bor\b/.test(m[1])) return [head.replace(/\s+/g, ' ')];
  return m[1].split(/\s+and\s+/).map((x) => x.replace(/\s+/g, '').toLowerCase());
};
const holds = (c, set) => set.some((d) => {
  if (c === d) return true;
  const [a, b] = [c, d].map((x) => x.match(/^\((max|min)-(width|height):([\d.]+)px\)$/));
  return !!a && !!b && a[1] === b[1] && a[2] === b[2] && (a[1] === 'max' ? +b[3] <= +a[3] : +b[3] >= +a[3]);
});
const within = (inner, outer) => outer.every((c) => holds(c, inner)); // wherever `inner` holds, `outer` does too

export function slim(css, pages, scripts) {
  const code = scripts.join('\n');
  const jsWords = new Set(scripts.flatMap(said).join('\n').match(/[\w-]+/g)); // a class can only be handed out in quotes
  const stems = [...jsWords].filter((x) => /\w--?$/.test(x));
  const data = new Set([...code.matchAll(/\bdataset\.(\w+)/g)].map((m) => `data-${m[1].replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`));
  const inJs = (n) => jsWords.has(n) || stems.some((p) => n.startsWith(p));
  const sets = pages.map((html) => {
    const s = new Set();
    for (const [, v] of html.matchAll(/\sclass="([^"]*)"/g)) for (const x of v.split(/\s+/)) s.add(x);
    for (const [, v] of html.matchAll(/\sid="([^"]*)"/g)) s.add(v);
    for (const [, v] of html.matchAll(/<([a-zA-Z][\w-]*)/g)) s.add(`<${v.toLowerCase()}`);
    for (const [, v] of html.matchAll(/\s(data-[\w-]+)/g)) s.add(`[${v}`);
    return s;
  });
  const every = new Set(sets.flatMap((s) => [...s]));
  const js = new Map(); // what the scripts could add, whatever the page
  const added = (n) => {
    if (!js.has(n)) js.set(n, n[0] === '[' ? jsWords.has(n.slice(1)) || data.has(n.slice(1)) : n[0] === '<' ? n === '<html' || jsWords.has(n.slice(1)) : inJs(n));
    return js.get(n);
  };
  const known = (n) => every.has(n) || added(n);
  const seen = new Map();
  const lives = (sel) => {
    if (!seen.has(sel)) { const a = asks(sel); seen.set(sel, sets.some((s) => alive(a, (n) => s.has(n) || added(n)))); }
    return seen.get(sel);
  };

  const tree = read(css);
  /* 1: the selectors that meet nothing */
  const prune = (nodes) => nodes.filter((n) => {
    if (n.kind === 'group') { n.nodes = prune(n.nodes); return n.nodes.length; }
    if (n.kind !== 'rule') return true;
    n.sels = n.sels.filter(lives);
    return n.sels.length;
  });
  const kept = prune(tree);

  /* 2: the declarations that are always overruled */
  const flat = [];
  const walk = (nodes, ctx) => nodes.forEach((n) => {
    if (n.kind === 'group') walk(n.nodes, [...ctx, ...conds(n.head)]);
    else if (n.kind === 'rule') { n.ctx = ctx; n.at = flat.length; n.keys = n.sels.map((x) => ({ k: plain(x, known), w: weight(x) })); flat.push(n); }
  });
  walk(kept, []);
  const by = new Map();
  flat.forEach((n) => n.keys.forEach(({ k, w }) => { if (!by.has(k)) by.set(k, []); by.get(k).push({ n, w }); }));
  const beaten = (n, d, { k, w }) => by.get(k).some(({ n: o, w: ow }) => o !== n && within(n.ctx, o.ctx) && o.decls.some((e) => {
    if (!covers(e.p, d.p) || NEW.test(e.v) || (NEWP.test(e.p) && e.p !== d.p)) return false;
    if (e.imp !== d.imp) return e.imp;
    const c = more(ow, w);
    return c > 0 || (c === 0 && o.at > n.at);
  }));
  let gone = 0;
  const dead = [];
  flat.forEach((n) => n.decls.forEach((d) => { if (n.keys.every((key) => beaten(n, d, key))) dead.push(d); }));
  dead.forEach((d) => { d.dead = true; gone++; });
  const sweep = (nodes) => nodes.filter((n) => {
    if (n.kind === 'group') { n.nodes = sweep(n.nodes); return n.nodes.length; }
    if (n.kind !== 'rule') return true;
    n.decls = n.decls.filter((d) => !d.dead);
    return n.decls.length;
  });
  const lean = sweep(kept);

  /* 3: animations nothing calls for, and all but the last of those with one name */
  const say = (n) => n.decls.map((d) => `${d.p}:${d.v}${d.imp ? '!important' : ''}`).join(';');
  const told = [];
  const listen = (nodes) => nodes.forEach((n) => { if (n.kind === 'group') listen(n.nodes); else if (n.kind === 'rule') n.decls.forEach((d) => { if (/^(animation|animation-name)$/.test(d.p) || d.p.startsWith('--')) told.push(d.v); }); });
  listen(lean);
  const called = new Set(told.join(' ').match(/[\w-]+/g));
  const frames = new Map();
  const order = [];
  const list = (nodes, ctx) => nodes.forEach((n) => {
    if (n.kind === 'group') list(n.nodes, [...ctx, ...conds(n.head)]);
    else if (n.kind === 'block' && /^@keyframes\s/.test(n.head)) { n.name = n.head.split(/\s+/)[1]; n.ctx = ctx; order.push(n); }
  });
  list(lean, []);
  order.forEach((n, i) => { n.out = !(called.has(n.name) || jsWords.has(n.name)) || order.slice(i + 1).some((o) => o.name === n.name && within(n.ctx, o.ctx)); frames.set(n.name, n); });
  const last = (nodes) => nodes.filter((n) => { if (n.kind === 'group') { n.nodes = last(n.nodes); return n.nodes.length; } return !n.out; });

  const write = (nodes) => {
    let out = '';
    let open = '';
    const shut = () => { if (open) { out += '}'; open = ''; } };
    for (const n of nodes) {
      if (n.kind === 'group') {
        const head = n.head.replace(/:\s+/g, ':');
        // neighbours under the same conditions share one bracket
        if (open !== head) { shut(); out += `${head}{`; open = head; }
        out += write(n.nodes);
        continue;
      }
      shut();
      if (n.kind === 'line') out += `${n.head};`;
      else if (n.kind === 'block') out += `${n.head}{${n.inner}}`;
      else out += `${n.sels.join(',')}{${say(n)}}`;
    }
    shut();
    return out;
  };
  const out = write(last(lean));
  return { css: out, gone, was: css.length };
}
