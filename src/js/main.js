/* Modiwall site behaviour. No dependencies, no third-party requests. */
import { html } from './html.js';
import { page, box, scene, quiet, follow, clamp, smooth, hush, weak } from './frame.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
root.classList.add('js');

/* the GitHub Pages copy is a preview: keep it out of search results */
if (location.hostname.endsWith('.github.io')) {
  const tag = document.querySelector('meta[name=robots]');
  if (tag) tag.content = 'noindex';
}

/* ---- header: always there, settling into its compact bar once the page moves ---- */
const top = $('[data-top]');
// the commission scrolls inside its own column, so moving that column settles the header as well
const pane = $('.com__main');
// on a phone, the plants' and the journal's scenes keep the bar clear (the menu alone, top right) until they are passed
const clearOver = $('main > :is(.pl, .book)');
const phone = matchMedia('(max-width: 1020px)');
let ticking = false;
function onScroll() {
  const y = page.y = scrollY;
  const past = clearOver && phone.matches ? clearOver.offsetTop + clearOver.offsetHeight - top.offsetHeight : 40;
  top.classList.toggle('is-stuck', y > past || (pane?.scrollTop ?? 0) > 40);
  top.classList.toggle('is-clear', !!clearOver && phone.matches && y <= past);
  // the header stays: fixed at the top of every page, whichever way the page is moving
  ticking = false;
}
addEventListener('scroll', () => {
  if (!ticking) {
    ticking = true;
    requestAnimationFrame(onScroll);
  }
}, { passive: true });
pane?.addEventListener('scroll', () => {
  if (!ticking) {
    ticking = true;
    requestAnimationFrame(onScroll);
  }
}, { passive: true });
onScroll();

/* ---- an address that names a section lands on it: scenes above go on growing while the page loads, so the page is put
   back on its mark until it holds still, or until the visitor moves it ---- */
const stopPad = () => parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
const settle = (el, ms = 4500) => {
  const until = performance.now() + ms;
  const stops = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  let raf = 0;
  const end = () => { cancelAnimationFrame(raf); stops.forEach((k) => removeEventListener(k, end, true)); };
  stops.forEach((k) => addEventListener(k, end, { capture: true, passive: true }));
  const put = () => {
    const to = Math.min(Math.max(0, el.getBoundingClientRect().top + scrollY - stopPad()), root.scrollHeight - innerHeight);
    if (Math.abs(to - scrollY) > 2) scrollTo({ top: to, behavior: 'instant' });
    if (performance.now() < until) raf = requestAnimationFrame(put); else end();
  };
  put();
};
const named = (hash) => { try { return hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null; } catch { return null; } };
// on a fresh visit only: going back, or reloading, returns to where the visitor was
const fresh = performance.getEntriesByType('navigation')[0]?.type === 'navigate';
if (fresh && named(location.hash) && !$('[data-filters=j]')) settle(named(location.hash));
else if (fresh && location.hash === '#ix-h') settle(named('#ix-h'));

/* ---- mobile menu ---- */
const burger = $('[data-burger]');
const menu = $('[data-menu]');
function setMenu(open) {
  menu.hidden = !open;
  root.classList.toggle('menu-open', open);
  burger.setAttribute('aria-expanded', open);
  $('#main').inert = open;
  if (!open) burger.focus({ preventScroll: true });
}
burger.addEventListener('click', () => setMenu(menu.hidden));
// a link that stays on this page (Contact us on the quote page) still closes the menu behind it
menu.addEventListener('click', (e) => { if (e.target.closest('a')) { menu.hidden = true; root.classList.remove('menu-open'); burger.setAttribute('aria-expanded', false); $('#main').inert = false; } });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !menu.hidden) setMenu(false);
});
matchMedia('(min-width: 1021px)').addEventListener('change', (e) => {
  if (e.matches && !menu.hidden) setMenu(false);
});

/* ---- headings: words come into focus one after another ---- */
if (!reduced) $$('h2, .open h1, .ph h1, .vis-top h1, .quote h1, .lost h1').forEach((h) => {
  if (h.closest('.foot, .lightbox') || h.matches('.vh')) return;
  // words, each a run of pieces that keep their italics: "one <em>wall</em>." is two words, the second partly italic
  const words = [];
  let word = [];
  h.childNodes.forEach((c) => {
    const it = c.nodeName === 'EM';
    for (const bit of c.textContent.split(/(\s+)/)) {
      if (!bit) continue;
      if (/^\s+$/.test(bit)) { if (word.length) words.push(word); word = []; } else word.push([bit, it]);
    }
  });
  if (word.length) words.push(word);
  h.setAttribute('aria-label', words.map((w) => w.map(([t]) => t).join('')).join(' '));
  h.textContent = '';
  words.forEach((w, i) => {
    const o = document.createElement('span');
    const n = document.createElement('span');
    o.className = 'w';
    o.setAttribute('aria-hidden', 'true');
    w.forEach(([t, it]) => { if (!it) { n.append(t); return; } const e = document.createElement('em'); e.textContent = t; n.append(e); });
    n.style.setProperty('--i', i);
    o.append(n);
    h.append(o, ' ');
  });
  h.classList.add('words');
  h.dataset.watch = '';
});

/* ---- slot-in reveals ---- */
const io = new IntersectionObserver((es) => {
  for (const e of es) {
    if (!e.isIntersecting) continue;
    e.target.classList.add('in');
    io.unobserve(e.target);
  }
}, { rootMargin: '0px 0px 2% 0px', threshold: 0 });
$$('[data-watchall]').forEach((g) => [...g.children].forEach((c) => { c.dataset.watch = ''; }));
$$('[data-slots]').forEach((g) => [...g.children].forEach((c, i) => {
  c.dataset.slot = '';
  c.style.setProperty('--i', i % 4);
}));
$$('[data-slot], [data-watch]').forEach((el) => io.observe(el));

$$('.lume').forEach((l) => l.addEventListener('transitionend', (e) => {
  if (e.target.matches('picture') && l.classList.contains('in')) l.classList.add('done');
}));

/* ---- the journey's line: it fills to where the reader is (46% down the screen), each stage it passes fills its ring,
   and the one being read glows. Works the same in every browser; nothing is drawn while it is off screen ---- */
const jyl = $('.jy__l');
if (jyl) {
  const steps = [...jyl.children];
  let raf = 0, on = false, lastP = -1, lastK = -2;
  const draw = () => {
    raf = 0;
    const r = jyl.getBoundingClientRect();
    const at = innerHeight * 0.46;
    const p = Math.max(0, Math.min(1, (at - r.top) / r.height));
    if (Math.abs(p - lastP) > 0.0004) { jyl.style.setProperty('--jy-p', p.toFixed(4)); lastP = p; }
    jyl.classList.toggle('is-done', p <= 0 || p >= 1);
    let k = -1;
    steps.forEach((s, i) => {
      const y = s.querySelector('.jy__y');
      const past = (y || s).getBoundingClientRect().top + 22 <= at || p >= 1; // its ring, 1.7rem down its year
      s.classList.toggle('is-past', past);
      if (past) k = i;
    });
    if (k !== lastK) { steps.forEach((s, i) => s.classList.toggle('is-on', i === k)); lastK = k; }
  };
  const ask = () => { if (on && !raf) raf = requestAnimationFrame(draw); };
  new IntersectionObserver(([e]) => { on = e.isIntersecting; ask(); }, { rootMargin: '20% 0px' }).observe(jyl);
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask, { passive: true });
  jyl.classList.add('is-live');
  on = true;
  draw();
}

/* ---- visualiser ---- */
const vis = $('[data-vis]');
if (vis) {
  // the species below follow the planting chosen: a room's, or the open air's
  const area = (a) => {
    $$('.sp').forEach((c) => { c.hidden = c.dataset.area !== a; });
    $$('[data-area-note]').forEach((n) => { n.hidden = n.dataset.areaNote !== a; });
  };
  vis.addEventListener('click', (e) => { const b = e.target.closest('[data-vis-place]'); if (b) area(b.dataset.visPlace); });
  area('in');
  // its pictures (well over a megabyte) are fetched only as it comes near, unless the link points straight at it
  let opened = false;
  const open = () => {
    if (opened) return;
    opened = true;
    // it waits for the page to finish loading and for a quiet moment, so the first paint and the first taps are not held
    const go = () => import('./visualise.js').then((m) => m.initVisualiser(vis)).then(() => {
      if (/^#exterior/.test(location.hash)) $('[data-vis-place="ex"]')?.click();
    });
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 800 }) : setTimeout(go, 120));
    if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
  };
  if (/^#(try|exterior)/.test(location.hash)) open();
  else {
    const near = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      open();
    }, { rootMargin: '60% 0px' });
    near.observe(vis);
  }
}

/* ---- scroll scenes ---- */
const system = $('[data-system]');
if (system) {
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    // on a phone its parts (over a megabyte) wait until the page itself has arrived
    const here = matchMedia('(max-width: 900px)').matches && document.readyState !== 'complete' ? new Promise((r) => addEventListener('load', () => setTimeout(r, 600), { once: true })) : Promise.resolve();
    here.then(() => quiet(system, 1.1)).then(() => import('./system.js')).then((m) => m.initSystem(system));
  }, { rootMargin: matchMedia('(max-width: 900px)').matches ? '120% 0px' : '220% 0px' });
  near.observe(system);
  // where the scene follows the opening picture, its parts start on their way once the page itself has loaded:
  // only on a large screen and a quick line, never on a phone or a slow connection
  const quick = !weak && !navigator.connection?.saveData && !/2g|3g/.test(navigator.connection?.effectiveType ?? '') && matchMedia('(min-width: 900px)').matches;
  if (quick && system.getBoundingClientRect().top < innerHeight * 2.2) {
    const go = () => import('./system.js').then((m) => m.prime().catch(() => {}));
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  }
}

/* ---- the rooms, the record, who it is for ---- */
for (const [sel, fn] of [['[data-rooms]', 'rooms'], ['[data-record]', 'record'], ['[data-who]', 'who']]) {
  const el = $(sel);
  if (el) import('./home.js').then((m) => m[fn](el));
}

/* ---- lists that show a photo beside the pointer ---- */
const peek = $('[data-peeks]');
if (peek && !reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const card = document.createElement('div');
  card.className = 'peek';
  card.setAttribute('aria-hidden', 'true');
  const pics = $$('[data-peek]', peek).map((a) => {
    const i = new Image();
    i.alt = '';
    i.dataset.src = a.dataset.peek;
    card.append(i);
    return i;
  });
  document.body.append(card);
  let x = 0;
  let y = 0;
  let tx = 0;
  let ty = 0;
  let raf = 0;
  let then = 0;
  const run = (t) => {
    const k = 1 - Math.exp(-Math.min(50, t - then || 16) / 120);
    then = t;
    const vx = (tx - x) * k;
    x += vx;
    y += (ty - y) * k;
    card.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${Math.max(-6, Math.min(6, vx * 0.35)).toFixed(2)}deg)`;
    raf = card.classList.contains('on') || Math.abs(tx - x) > 0.3 ? requestAnimationFrame(run) : 0;
  };
  peek.addEventListener('pointerenter', (e) => {
    pics.forEach((p) => { p.src ||= p.dataset.src; });
    x = tx = e.clientX;
    y = ty = e.clientY;
  });
  peek.addEventListener('pointermove', (e) => {
    tx = Math.max(e.clientX, innerWidth * 0.62); // never over the words
    ty = e.clientY;
    const a = e.target.closest('[data-peek]');
    card.classList.toggle('on', !!a);
    if (a) pics.forEach((p, i) => p.classList.toggle('on', i === [...$$('[data-peek]', peek)].indexOf(a)));
    if (!raf) {
      then = 0;
      raf = requestAnimationFrame(run);
    }
  }, { passive: true });
  peek.addEventListener('pointerleave', () => card.classList.remove('on'));
}

/* ---- the mark draws itself whenever it arrives ---- */
$$('[data-mark]').forEach((m) => new IntersectionObserver(([e]) => {
  m.classList.toggle('in', e.isIntersecting);
  m.classList.toggle('lg-go', e.isIntersecting && !reduced);
}, { threshold: 0.35 }).observe(m));

/* ---- the pointer ---- */
if (!reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  import('./pointer.js').then((m) => m.initPointer());
}

/* ---- stone, timber, light ---- */
const mat = $('[data-mat]');
if (mat) {
  let begun = false;
  const begin = () => {
    if (begun) return;
    begun = true;
    import('./materials.js').then((m) => m.initMaterials(mat)).catch(() => mat.classList.add('is-flat'));
  };
  // fetched ahead only where it costs nothing: a large screen on a fast line; phones fetch it on the way down
  if (!navigator.connection?.saveData && !/2g|3g/.test(navigator.connection?.effectiveType ?? '') && matchMedia('(min-width: 900px) and (hover: hover)').matches) addEventListener('load', () => setTimeout(() => (window.requestIdleCallback ?? setTimeout)(begin), 3600));
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    begin();
  }, { rootMargin: '120% 0px' });
  near.observe(mat);
}

/* ---- depth: page openings answer the pointer in layers ---- */
if (!reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) $$('[data-depth], .ph').forEach((sec) => {
  const x = { x: 0, v: 0 };
  const y = { x: 0, v: 0 };
  let tx = 0;
  let ty = 0;
  let was = '';
  sec.addEventListener('pointermove', (e) => {
    tx = e.clientX / page.w - 0.5;
    ty = e.clientY / page.h - 0.5;
  }, { passive: true });
  scene(sec, (dt) => {
    const k = `${follow(x, tx, dt, 340).toFixed(4)} ${follow(y, ty, dt, 340).toFixed(4)}`;
    if (k === was) return;
    was = k;
    sec.style.setProperty('--px', x.x.toFixed(4));
    sec.style.setProperty('--py', y.x.toFixed(4));
  });
});

/* ---- one house: chapters laid over one another, the one beneath falling back ---- */
const chapters = $$('[data-ch]');
if (chapters.length && !reduced) {
  const list = chapters.map((c) => {
    const shade = document.createElement('i');
    shade.className = 'ch__shade';
    c.firstElementChild.append(shade);
    return { c, inn: c.firstElementChild, par: $('.ch__par', c), shade, k: '' };
  });
  const track = chapters[0].parentElement;
  box(track);
  chapters.forEach(box);
  root.classList.add('has-ch');
  scene($('[data-chapters]'), () => {
    // on every screen each chapter is held in place and the next is laid over it, the one beneath falling back a little
    const tops = list.map(({ c }, i) => Math.max(0, box(track).top + i * box(c).height - page.y));
    list.forEach((o, i) => {
      const over = i + 1 < list.length ? smooth(clamp(1 - tops[i + 1] / page.h)) : 0;
      const come = clamp(1 - tops[i] / page.h);
      const key = `${over.toFixed(4)} ${come.toFixed(4)}`;
      if (o.k === key) return;
      o.k = key;
      o.inn.style.transform = `translate3d(0,${(over * -2.5).toFixed(3)}vh,0) scale(${(1 - over * 0.06).toFixed(5)})`;
      o.shade.style.opacity = (over * 0.66).toFixed(3);
      o.par.style.transform = `translate3d(0,${((1 - come) * 13 - over * 5).toFixed(3)}%,0) scale(${(1.14 - come * 0.1).toFixed(5)})`;
    });
  });
}

/* ---- client names: set in quietly, one after another across the grid, as a list of patrons is printed ---- */
$$('[data-lit]').forEach((sec) => {
  const wall = $('[data-lit-wall]', sec);
  $('.lit__on', wall)?.remove();
  $('[data-lit-glow]', sec)?.remove();
  if (reduced) { sec.classList.add('is-bright'); return; }
  $$('.logos li', wall).forEach((li, i) => li.style.setProperty('--i', (i % 4) + Math.floor(i / 4)));
  wall.classList.add('is-set');
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    wall.classList.add('is-in');
    io.disconnect();
  }, { rootMargin: '0px 0px -20% 0px', threshold: 0.1 });
  io.observe(wall);
});

/* ---- leaving a scene: a link that would scroll a long way down the page, through a book, a walk or a wall, never runs
   the scene through on the way. The page dissolves into the colour of where it is going, is there, and clears ---- */
{
  const paint = (el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage !== 'none' && n === el) return cs.backgroundImage;
      if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') return cs.backgroundColor;
    }
    return getComputedStyle(document.body).backgroundColor;
  };
  let busy = false;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href*="#"]');
    if (!a || busy || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = new URL(a.href, location.href);
    if (url.pathname !== location.pathname || url.search !== location.search || url.hash.length < 2) return;
    const to = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!to) return;
    const pad = stopPad();
    const mark = () => Math.max(0, to.getBoundingClientRect().top + scrollY - pad);
    const y = mark();
    e.preventDefault();
    const arrive = () => {
      scrollTo({ top: mark(), behavior: 'instant' });
      history.pushState(null, '', url.hash);
      if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1');
      to.focus({ preventScroll: true });
      settle(to, 900); // what it passed may have grown on the way
    };
    if (reduced) return arrive();
    // out of a pinned scene the glide would drag its stage loose on the way: there the page dissolves instead
    const pinned = a.matches('.mat__next, .page__next') && a.closest('.cut, .sys, .mat, .visit, .book, .years, .rooms2, .names');
    if (!pinned && Math.abs(y - scrollY) < innerHeight * 1.6) {
      // near: the page glides there on one long, even curve, slow to leave and slow to settle, and a hand on the wheel
      // or the screen takes it back at once
      const y0 = scrollY, d0 = y - y0, T = Math.min(1500, 700 + Math.abs(d0) * .45), t0 = performance.now(), html = document.documentElement;
      let live = true;
      const stop = () => { live = false; html.style.scrollBehavior = ''; };
      addEventListener('wheel', stop, { once: true, passive: true });
      addEventListener('touchstart', stop, { once: true, passive: true });
      html.style.scrollBehavior = 'auto';
      busy = true;
      const step = (now) => {
        if (!live) { busy = false; return; }
        const k = Math.min(1, (now - t0) / T);
        scrollTo(0, y0 + (mark() - y0) * (k < .5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2));
        if (k < 1) return requestAnimationFrame(step);
        stop(); busy = false; arrive();
      };
      return requestAnimationFrame(step);
    }
    busy = true;
    const veil = document.createElement('div');
    veil.className = 'hop';
    veil.setAttribute('aria-hidden', 'true');
    veil.style.background = paint(to);
    document.body.append(veil);
    void veil.offsetWidth;
    veil.classList.add('on');
    setTimeout(() => {
      arrive();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        veil.classList.add('off');
        veil.classList.remove('on');
        setTimeout(() => { veil.remove(); busy = false; }, 1200);
      }));
    }, 560);
  });
}


/* ---- every photograph is uncovered the same way, on its own time once it is in view (see .plate in edit.css). Those
   that come into view together open one after another, a breath apart; pictures the page draws later are found too ---- */
if (!reduced && 'IntersectionObserver' in window) {
  const PLATES = '.im figure > a, .pieces article > picture, .jy-yr__l picture, .story__p, .record .ad__i picture, .case__i, .sp__i, .rcd__i, .art__img, .cards__p, .prov li > picture, section[aria-labelledby="all-h"] a > picture';
  const io = new IntersectionObserver((es) => {
    let k = 0;
    for (const e of es) {
      if (!e.isIntersecting) continue;
      const p = e.target, img = p.querySelector('img');
      p.style.setProperty('--pd', `${Math.min(k++, 5) * 0.09}s`);
      io.unobserve(p);
      // it opens only once its photograph is decoded, so a picture never pops in after its frame has opened
      const go = () => requestAnimationFrame(() => p.classList.add('plate--in'));
      if (!img || (img.complete && img.naturalWidth)) { go(); continue; }
      let done = false; const once = () => { if (!done) { done = true; go(); } };
      img.addEventListener('load', () => img.decode().then(once, once), { once: true });
      img.addEventListener('error', once, { once: true });
      setTimeout(once, 2500);
    }
  }, { rootMargin: '0px 0px 12% 0px', threshold: 0 }); // a breath before it arrives, so it is already opening as it is seen
  const seen = new WeakSet();
  const take = (p) => {
    if (seen.has(p)) return;
    seen.add(p);
    // already on screen as the page opens: it is simply there
    if (p.getBoundingClientRect().top < innerHeight * 0.85 && document.readyState !== 'complete') return p.classList.add('plate--in');
    p.classList.add('plate');
    io.observe(p);
  };
  $$(PLATES).forEach(take);
  const main = $('main');
  if (main) new MutationObserver(() => $$(PLATES, main).forEach(take)).observe(main, { childList: true, subtree: true });
}

/* ---- every page's opening has a small arrow on to what follows it; a pinned opening keeps it on its pinned frame ---- */
{
  const first = $('main > section:first-of-type:is(.ph, .names, .visit, .book, .pl, .vis-top)');
  let next = first?.nextElementSibling;
  while (next && next.tagName !== 'SECTION') next = next.nextElementSibling;
  if (first && next && !$('.mat__next', first)) {
    if (!next.id) next.id = 'next';
    const host = first.querySelector(':scope > [class$="__pin"], :scope > [data-names-pin]') || first;
    const a = document.createElement('a');
    a.className = 'mat__next page__next';
    a.href = `#${next.id}`;
    a.setAttribute('aria-label', 'On to the next section');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 256 256');
    svg.setAttribute('class', 'ico');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M205.66,149.66l-72,72a8,8,0,0,1-11.32,0l-72-72a8,8,0,0,1,11.32-11.32L120,196.69V40a8,8,0,0,1,16,0V196.69l58.34-58.35a8,8,0,0,1,11.32,11.32Z');
    svg.append(path);
    a.append(svg);
    if (getComputedStyle(host).position === 'static') host.classList.add('has-next');
    host.append(a);
  }
}

/* ---- questions: animated open and close ---- */
$$('details.faq').forEach((d) => {
  const body = $('.faq__a', d);
  const ease = { duration: reduced ? 0 : 380, easing: 'cubic-bezier(.2,.8,.2,1)' };
  $('summary', d).addEventListener('click', (e) => {
    e.preventDefault();
    if (d.open) {
      body.animate({ height: [`${body.offsetHeight}px`, '0px'] }, ease).onfinish = () => { d.open = false; };
    } else {
      d.open = true;
      body.animate({ height: ['0px', `${body.offsetHeight}px`] }, ease);
    }
  });
});

/* ---- one filter, for the walls by place and the journal by chapter: a green mark slides to the choice, each choice
   says how many it holds, and what stays glides to its new place ---- */
const sieve = (bar, rows, keyOf, word, hashes) => {
  const status = $('[data-filter-status]', bar.parentNode);
  const ink = document.createElement('span');
  ink.className = 'filters__ink';
  ink.setAttribute('aria-hidden', 'true');
  bar.prepend(ink);
  const count = (v) => (v === 'all' ? rows : rows.filter((r) => keyOf(r) === v)).reduce((n, r) => n + (r.dataset.n ? +r.dataset.n : 1), 0);
  $$('button', bar).forEach((b) => {
    const c = document.createElement('span');
    c.className = 'filters__n';
    c.setAttribute('aria-hidden', 'true');
    c.textContent = count(b.value);
    b.append(c);
  });
  const mark = (b, now) => {
    if (now) ink.style.transition = 'none';
    ink.style.width = `${b.offsetWidth}px`;
    ink.style.transform = `translateX(${b.offsetLeft}px)`;
    if (now) { void ink.offsetWidth; ink.style.transition = ''; }
  };
  const tag = bar.dataset.filters || 'w';
  rows.forEach((r, i) => { r.dataset.vt = `${tag}${i}`; });
  const near = (r) => { const q = r.getBoundingClientRect(); return q.bottom > -200 && q.top < innerHeight + 200; };
  const show = (b) => rows.forEach((r) => { r.hidden = b.value !== 'all' && keyOf(r) !== b.value; });
  const pick = (b, now) => {
    $$('button', bar).forEach((x) => x.setAttribute('aria-pressed', x === b));
    mark(b, now);
    bar.scrollTo({ left: b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2, behavior: now || reduced ? 'auto' : 'smooth' }); // sideways only
    if (!now && !reduced && document.startViewTransition) {
      // only what is on screen is named, so the browser moves a few dozen pictures and not every one
      rows.filter((r) => !r.hidden && near(r)).forEach((r) => { r.style.viewTransitionName = r.dataset.vt; });
      document.documentElement.classList.add('sift');
      const t = document.startViewTransition(() => {
        show(b);
        rows.forEach((r) => { if (!r.hidden && !r.style.viewTransitionName && near(r)) r.style.viewTransitionName = r.dataset.vt; });
      });
      t.finished.finally(() => { document.documentElement.classList.remove('sift'); rows.forEach((r) => { r.style.viewTransitionName = ''; }); });
    } else show(b);
    if (status) status.textContent = `${count(b.value)} ${word} shown`;
  };
  bar.addEventListener('click', (e) => e.target.closest('button') && pick(e.target.closest('button')));
  new ResizeObserver(() => mark($('[aria-pressed=true]', bar), true)).observe(bar);
  document.fonts?.ready.then(() => mark($('[aria-pressed=true]', bar), true));
  const h = location.hash.slice(1);
  if (hashes.includes(h)) {
    pick($(`[value=${h}]`, bar), true);
    if (fresh) settle(bar.closest('section'));
  } else mark($('[aria-pressed=true]', bar), true);
  // the bar lifts off the page once it is carried down over what it sorts
  new IntersectionObserver(([e]) => bar.classList.toggle('is-stuck', e.intersectionRatio < 1 && e.boundingClientRect.top < innerHeight / 2), { rootMargin: `-${parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top')) * 16 + 14}px 0px 0px 0px`, threshold: 1 }).observe(bar);
};
const wallBar = $('[data-filters=w]');
if (wallBar) sieve(wallBar, $$('.cards li'), (li) => li.dataset.place, 'walls', ['health', 'work', 'hospitality', 'home']);
const storyBar = $('[data-filters=j]');
if (storyBar) {
  const groups = $$('.jg');
  groups.forEach((g) => { g.dataset.n = $$('.jg__l > li', g).length; });
  sieve(storyBar, groups, (g) => g.id, 'stories', groups.map((g) => g.id));
}

/* ---- lightbox ---- */
const shots = $$('a[data-lightbox]');
if (shots.length) {
  const icon = (d) => `<svg class="ico" viewBox="0 0 256 256" aria-hidden="true"><path d="${d}"/></svg>`;
  const box = document.createElement('dialog');
  box.className = 'lightbox';
  box.setAttribute('aria-label', 'Project photo');
  box.innerHTML = html(`<img class="lightbox__img" alt=""><div class="lightbox__bar"><p class="lightbox__cap" aria-live="polite"></p><button class="round" type="button" data-step="-1" aria-label="Previous photo">${icon('M168,48V208a8,8,0,0,1-13.66,5.66l-80-80a8,8,0,0,1,0-11.32l80-80A8,8,0,0,1,168,48Z')}</button><button class="round" type="button" data-step="1" aria-label="Next photo">${icon('M181.66,133.66l-80,80A8,8,0,0,1,88,208V48a8,8,0,0,1,13.66-5.66l80,80A8,8,0,0,1,181.66,133.66Z')}</button></div><button class="round lightbox__x" type="button" data-close aria-label="Close photo">${icon('M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM181.66,170.34a8,8,0,0,1-11.32,11.32L128,139.31,85.66,181.66a8,8,0,0,1-11.32-11.32L116.69,128,74.34,85.66A8,8,0,0,1,85.66,74.34L128,116.69l42.34-42.35a8,8,0,0,1,11.32,11.32L139.31,128Z')}</button>`);
  document.body.append(box);
  const img = $('img', box);
  const cap = $('.lightbox__cap', box);
  let list = shots;
  let at = 0;
  // the caption is the picture's own short title where it has one (the name beside it on the page), otherwise its
  // description cut to its first phrase; the full description stays on the image, for screen readers only
  const title = (a) => {
    const near = a.dataset.title ?? $('.tile__cap', a)?.textContent ?? a.closest('figure')?.querySelector('figcaption span')?.textContent
      ?? a.closest('li')?.querySelector('.rm__cap b, figcaption b')?.textContent;
    if (near?.trim()) return near.trim();
    const t = ($('img', a)?.alt ?? '').replace(/^(illustration|photo(graph)?|render(ing)?)\s*:\s*/i, '').split(/,|;| with | where | beside | behind | under | below | beneath | above | around | at | in front of | in the | in a | in an | on the | of the /i)[0].trim();
    return t ? t[0].toUpperCase() + t.slice(1) : '';
  };
  const show = (i) => {
    at = (i + list.length) % list.length;
    const a = list[at];
    img.src = a.href;
    img.alt = $('img', a)?.alt ?? a.dataset.title ?? '';
    cap.textContent = title(a);
    v.s = 1; v.x = 0; v.y = 0; img.style.transition = 'none'; img.style.transform = '';
    img.classList.remove('swap');
    void img.offsetWidth;
    img.classList.add('swap');
  };
  shots.forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    list = shots.filter((s) => !s.closest('[hidden]'));
    const thumb = $('img', a);
    const open = () => {
      show(list.indexOf(a));
      img.classList.remove('swap');
      box.showModal();
    };
    if (!thumb || !document.startViewTransition || reduced) return open();
    // the photo you clicked grows into the full-screen one
    root.classList.add('morph');
    thumb.style.viewTransitionName = 'shot';
    const full = new Image();
    full.src = a.href;
    Promise.race([full.decode().catch(() => {}), new Promise((r) => { setTimeout(r, 350); })]).then(() => {
      const vt = document.startViewTransition(() => {
        thumb.style.viewTransitionName = '';
        img.style.viewTransitionName = 'shot';
        open();
      });
      vt.finished.finally(() => {
        img.style.viewTransitionName = '';
        root.classList.remove('morph');
      });
    });
  }));
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.step) show(at + Number(b.dataset.step));
    else if (b || e.target === box) box.close();
    else if (e.target === img && !moved && v.s <= 1.02) {
      if (matchMedia('(pointer: coarse)').matches) setTimeout(() => { if (!lastTap || performance.now() - lastTap < 330) return; if (v.s <= 1.02) box.close(); }, 340);
      else box.close();
    }
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') show(at + 1);
    if (e.key === 'ArrowLeft') show(at - 1);
  });
  // by hand: pinch to come closer or stand back, drag to look around once close, double tap to go in and out again;
  // at its own size a swipe turns to the next photo and a tap closes it
  const v = { s: 1, x: 0, y: 0 };
  const pts = new Map();
  let g = null;
  let moved = false;
  let lastTap = 0;
  const put = (ease) => {
    img.style.transition = ease ? 'transform .45s cubic-bezier(.22, 1, .36, 1)' : 'none';
    img.style.transform = v.s === 1 && !v.x && !v.y ? '' : `translate3d(${v.x}px,${v.y}px,0) scale(${v.s})`;
  };
  const home = (ease) => { v.s = 1; v.x = 0; v.y = 0; put(ease); };
  const keep = () => {
    // never let the photo drift off: its edges stay at or beyond the screen's while it is larger than the screen
    const w = img.offsetWidth * v.s;
    const h = img.offsetHeight * v.s;
    const bx = img.offsetLeft;
    const by = img.offsetTop;
    if (v.s <= 1) return home(true);
    v.x = w <= innerWidth ? (innerWidth - w) / 2 - bx : Math.min(-bx, Math.max(innerWidth - w - bx, v.x));
    v.y = h <= innerHeight ? (innerHeight - h) / 2 - by : Math.min(-by, Math.max(innerHeight - h - by, v.y));
    put(true);
  };
  const zoomAt = (s2, cx, cy) => {
    const ox = img.offsetLeft;
    const oy = img.offsetTop;
    const lx = (cx - ox - v.x) / v.s;
    const ly = (cy - oy - v.y) / v.s;
    v.s = Math.min(5, Math.max(0.7, s2));
    v.x = cx - ox - lx * v.s;
    v.y = cy - oy - ly * v.s;
  };
  img.style.transformOrigin = '0 0';
  img.style.touchAction = 'none';
  img.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    img.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.values()];
    if (p.length === 1) { g = { x: p[0].x, y: p[0].y, vx: v.x, vy: v.y, sx: p[0].x }; moved = false; }
    if (p.length === 2) g = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), s: v.s };
  });
  img.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.values()];
    if (p.length >= 2 && g.d) {
      moved = true;
      zoomAt(g.s * (Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / g.d), (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
      put(false);
    } else if (p.length === 1 && g.vx !== undefined) {
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (Math.hypot(dx, dy) > 6) moved = true;
      if (v.s > 1) { v.x = g.vx + dx; v.y = g.vy + dy; put(false); }
      else { img.style.transition = 'none'; img.style.transform = `translate3d(${dx * 0.6}px,0,0)`; }
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size) { const p = [...pts.values()][0]; g = { x: p.x, y: p.y, vx: v.x, vy: v.y, sx: p.x }; return; }
    const dx = e.clientX - (g?.sx ?? e.clientX);
    g = null;
    if (v.s <= 1.02 && moved && Math.abs(dx) > 50) { home(false); show(at + (dx < 0 ? 1 : -1)); return; }
    if (!moved && e.type === 'pointerup') {
      const t = performance.now();
      if (t - lastTap < 320) {
        lastTap = 0;
        if (v.s > 1.05) home(true);
        else { zoomAt(2.5, e.clientX, e.clientY); keep(); }
        return;
      }
      lastTap = t;
    }
    keep();
  };
  img.addEventListener('pointerup', up);
  img.addEventListener('pointercancel', up);
  box.addEventListener('close', () => home(false));
}

/* ---- the journal as a book ---- */
const book = $('[data-book]');
if (book) {
  // on a phone the journal opens on a picture instead (see ui.css): the book is a large screen's pleasure, and heavy
  if (reduced || matchMedia('(max-width: 800px)').matches) book.classList.add('is-flat');
  else import('./book.js').then((m) => m.initBook(book)).catch(() => book.classList.add('is-flat'));
}

/* ---- a film's poster is fetched as it comes near, not with the page ---- */
$$('video[data-poster]').forEach((v) => new IntersectionObserver(([e], o) => {
  if (!e.isIntersecting) return;
  o.disconnect();
  v.poster = v.dataset.poster;
}, { rootMargin: '180% 0px' }).observe(v.closest('section') ?? v));

/* ---- a visit, and the plants ---- */
const visit = $('[data-visit]');
if (visit) import('./visit.js').then((x) => x.initVisit(visit));
// its words run to the foot of the screen, so the contact circles stand aside while it plays
if (visit) new IntersectionObserver(([e]) => root.classList.toggle('in-visit', e.isIntersecting), { rootMargin: '-45% 0px -45% 0px' }).observe(visit);

/* ---- the artificial palette: every range at once, or one at a time ---- */
const pals = $('[data-pals]');
if (pals) {
  const show = (b) => {
    $$('button', pals).forEach((x) => x.setAttribute('aria-pressed', x === b));
    let n = 0;
    $$('[data-pal]').forEach((c) => {
      const hide = b.dataset.palAt !== 'all' && c.dataset.pal !== b.dataset.palAt;
      const came = c.hidden && !hide;
      c.hidden = hide;
      if (came && !reduced) c.animate([{ opacity: 0, transform: 'translateY(1.4rem)' }, { opacity: 1, transform: 'none' }], { duration: 850, delay: (n++ % 4) * 70, easing: 'cubic-bezier(.19,.8,.22,1)', fill: 'backwards' });
    });
  };
  pals.addEventListener('click', (e) => e.target.closest('button') && show(e.target.closest('button')));
  show($('button', pals));
}

/* ---- what lives outdoors, province by province ---- */
const provs = $('[data-provs]');
if (provs) provs.addEventListener('click', (e) => {
  const b = e.target.closest('[data-prov-at]');
  if (!b) return;
  $$('[data-prov-at]', provs).forEach((x) => x.setAttribute('aria-pressed', x === b));
  $$('[data-prov]', provs).forEach((x) => x.classList.toggle('on', x.dataset.prov === b.dataset.provAt));
});

/* ---- the film, and one wall through the years ---- */
for (const [sel, fn] of [['[data-reel]', 'reel'], ['[data-years]', 'years'], ['[data-timelapse]', 'timelapse']]) {
  const el = $(sel);
  if (el) import('./reel.js').then((m) => m[fn](el));
}

/* ---- quote form ---- */
const form = $('[data-form]');
if (form) import('./form.js').then((m) => m.initForm(form));

/* ---- phones: a quiet way to act, once the hero has passed ---- */
// call and WhatsApp step aside while the footer, which lists every way to reach us, is on screen
const fab = $('.reach-fab'), foot = $('footer');
if (fab && foot) new IntersectionObserver(([e]) => fab.classList.toggle('away', e.isIntersecting)).observe(foot);
const dock = $('[data-dock]');
if (dock && ($('[data-form]') || vis)) {
  dock.remove(); // these pages already end in an action
} else if (dock) {
  addEventListener('scroll', () => dock.classList.toggle('on', scrollY > 320), { passive: true });
}
const end = $('.cta');
if (dock && end) new IntersectionObserver(([e]) => dock.classList.toggle('away', e.isIntersecting)).observe(end);
// read downward, the dock steps aside; turn up the page and it comes back
if (dock) {
  let last = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Math.abs(y - last) < 8) return;
    dock.classList.toggle('down', y > last && y > 320);
    last = y;
  }, { passive: true });
}

/* ---- fetch the next page while the visitor is still hovering the link ---- */
const fetched = new Set([location.pathname]);
const warm = (e) => {
  const a = e.target.closest?.('a[href*=".html"]:not([href^="http"])');
  if (!a || a.matches('[data-lightbox]') || navigator.connection?.saveData) return;
  const path = new URL(a.href).pathname;
  if (fetched.has(path)) return;
  fetched.add(path);
  const l = document.createElement('link');
  l.rel = 'prefetch';
  l.href = path;
  document.head.append(l);
};
document.addEventListener('pointerover', warm, { passive: true });
document.addEventListener('touchstart', warm, { passive: true });

/* ---- pictures arrive: while one loads its place holds the photo's own average colour; once it is decoded and near
   the screen it fades in and settles from a slight zoom. Pictures already on screen at load, and those another effect
   already brings in, are left alone ---- */
// each photo's own colour, held in its place until it arrives (set from script: the page's policy allows no inline style)
$$('picture[data-tone]').forEach((p) => p.style.setProperty('--tone', p.dataset.tone));
if (!reduced) {
  const own = '[data-slot], .lume, .hall, .book, .tl, .el, .ph, .hero, .vis, .sys, .top';
  const rise = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      rise.unobserve(e.target);
      const img = e.target;
      // once in, the picture is handed back to its own styles (hover zooms and the like)
      const done = () => setTimeout(() => img.classList.remove('rv', 'rv-in'), 2800);
      const go = () => requestAnimationFrame(() => { img.classList.add('rv-in'); done(); });
      (img.complete ? img.decode().catch(() => {}) : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); })).then(go);
    }
  }, { rootMargin: '0px 0px 8% 0px' });
  const later = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  later(() => $$('main picture > img[loading=lazy]').forEach((img) => {
    if (img.closest(own)) return;
    const r = img.getBoundingClientRect();
    if (img.complete && r.top < innerHeight && r.bottom > 0) return;
    const pic = img.parentElement;
    if (getComputedStyle(pic).display !== 'inline') pic.classList.add('rv-box');
    img.classList.add('rv');
    rise.observe(img);
  }), { timeout: 600 });
}

/* ---- back to the top: it comes in once the first screen is behind, its ring filling as the page is read ---- */
const totop = $('.totop');
if (totop) {
  let tick = 0;
  const upd = () => {
    tick = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    totop.classList.toggle('on', scrollY > innerHeight * 0.9);
    totop.style.setProperty('--p', max > 0 ? Math.min(1, scrollY / max).toFixed(4) : 0);
  };
  addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(upd); }, { passive: true });
  upd();
  totop.addEventListener('click', () => {
    scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    $('a, button', $('.top'))?.focus({ preventScroll: true });
  });
}

/* ---- the floating buttons give way: on desktop WhatsApp and email come in once the opening is behind (so they never
   sit on a page's first words), and every floating button stands aside while the journal's book is on screen, where
   the book's own controls hold the foot of the screen. ---- */
{
  const fab = $('.reach-fab');
  const book = $('.book__pin') || $('[data-book]');
  let inBook = false;
  // the three pieces, pinned: on a phone its scene holds the screen, so the floating buttons stand aside there too
  const scene = $('.sys__stage');
  if (scene) new IntersectionObserver(([e]) => document.documentElement.classList.toggle('in-scene', e.isIntersecting && e.intersectionRatio > 0.6), { threshold: [0, 0.6, 0.9] }).observe(scene);
  if (book) new IntersectionObserver(([e]) => { inBook = e.isIntersecting && e.intersectionRatio > 0.25; document.documentElement.classList.toggle('in-book', inBook); }, { threshold: [0, 0.25, 0.5] }).observe(book);
  let t = 0;
  const upd = () => {
    t = 0;
    fab?.classList.toggle('is-in', scrollY > innerHeight * 0.5);
  };
  addEventListener('scroll', () => { if (!t) t = requestAnimationFrame(upd); }, { passive: true });
  upd();
}
