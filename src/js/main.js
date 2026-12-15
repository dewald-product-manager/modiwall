/* Modiwall site behaviour. No dependencies, no third-party requests. */
import { html } from './html.js';
import { page, box, scene, quiet, follow, clamp, smooth, weak, ready } from './frame.js';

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

/* ---- one ear for the scroll. The header settles into its compact bar once the page moves, the floating buttons come in
   once the opening is behind, the way back to the top once the first screen is. Read once a frame; how long the page is,
   and where the header changes, are measured only when the page changes shape ---- */
const top = $('[data-top]');
const fab = $('.reach-fab');
const totop = $('.totop');
// on a phone the journal's opening keeps the bar clear (the menu alone, top right) until it is passed
const clearOver = $('main > .book');
const phone = matchMedia('(max-width: 1020px)');
const clear = () => !!clearOver && phone.matches;
let turns = 40;
let length = 1;
let tall = innerHeight;
let asked = false;
let lastY = scrollY;
let drift = 0;
let sunk = 0;
const onScroll = () => {
  asked = false;
  const y = page.y = scrollY;
  top.classList.toggle('is-stuck', y > turns);
  top.classList.toggle('is-clear', clear() && y <= turns);
  // the bar steps up out of the way while reading down, and comes back the moment the reader turns up
  const dy = y - lastY; lastY = y;
  if (y < tall * 0.6 || root.classList.contains('menu-open') || root.classList.contains('in-book')) { drift = 0; top.classList.remove('is-away'); }
  else if (Math.sign(dy) !== Math.sign(drift)) drift = dy; else drift += dy;
  if (drift > 48) top.classList.add('is-away'); else if (drift < -24) top.classList.remove('is-away');
  fab?.classList.toggle('is-in', y > tall * 0.5);
  // the WhatsApp button does the same on a phone, so it never sits on the words being read
  sunk = Math.sign(dy) === Math.sign(sunk) ? sunk + dy : dy;
  if (sunk > 28) fab?.classList.add('is-down'); else if (sunk < -10) fab?.classList.remove('is-down');
  if (!totop) return;
  // the way back up only once past the middle of the page
  totop.classList.toggle('on', y > length * 0.5);
  if (y > length * 0.5) totop.style.setProperty('--p', Math.min(1, y / length).toFixed(3));
};
const gauge = () => {
  tall = innerHeight;
  length = Math.max(1, root.scrollHeight - tall);
  turns = clear() ? clearOver.offsetTop + clearOver.offsetHeight - top.offsetHeight : 40;
  onScroll();
};
if (clear()) top.classList.add('is-clear');
addEventListener('scroll', () => { if (!asked) { asked = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener('resize', gauge, { passive: true });
new ResizeObserver(gauge).observe(document.body);
// while a section's arrow on to the next is on the screen, it keeps the corner
{
  const skips = new Set();
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const shown = e.isIntersecting && getComputedStyle(e.target).visibility !== 'hidden' && e.target.offsetParent !== null;
      if (shown) skips.add(e.target); else skips.delete(e.target);
    }
    root.classList.toggle('has-skip', skips.size > 0);
  });
  $$('.page__next, .mat__next, .rooms2__next').forEach((a) => io.observe(a));
}
// the mark at the top: on the home page it takes the reader back up rather than loading the page again
$('.top__logo')?.addEventListener('click', (e) => {
  if (location.pathname.replace(/index\.html$/, '') !== new URL(e.currentTarget.href).pathname || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
});
totop?.addEventListener('click', () => {
  scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  $('a, button', top)?.focus({ preventScroll: true });
});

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
// on a phone the place it names may be a card further along a row: the row is drawn to it
const bring = (el) => {
  const row = el?.closest('[data-swipe]');
  const card = row && [...row.children].find((c) => c.contains(el));
  if (!card || row.scrollWidth <= row.clientWidth) return;
  const pad = parseFloat(getComputedStyle(row).scrollPaddingLeft) || 0;
  row.scrollTo({ left: row.scrollLeft + card.getBoundingClientRect().left - row.getBoundingClientRect().left - pad, behavior: 'instant' });
};
// on a fresh visit only: going back, or reloading, returns to where the visitor was
const fresh = performance.getEntriesByType('navigation')[0]?.type === 'navigate';
if (fresh && named(location.hash) && !$('[data-filters=j]')) { bring(named(location.hash)); settle(named(location.hash)); }
else if (fresh && location.hash === '#ix-h') settle(named('#ix-h'));

/* ---- mobile menu ---- */
const burger = $('[data-burger]');
const menu = $('[data-menu]');
let back = null; // a phone's own Back closes the menu, where the browser offers it, before it leaves the page
function setMenu(open, stay = true) {
  menu.hidden = !open;
  root.classList.toggle('menu-open', open);
  burger.setAttribute('aria-expanded', open);
  for (const under of [$('#main'), $('.foot')]) if (under) under.inert = open;
  back?.destroy();
  back = open && 'CloseWatcher' in window ? new CloseWatcher() : null;
  if (back) back.onclose = () => { back = null; setMenu(false); };
  if (!open && stay) burger.focus({ preventScroll: true });
}
burger.addEventListener('click', () => setMenu(menu.hidden));
// a link that stays on this page (Contact us on the quote page) still closes the menu behind it
menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false, false); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !menu.hidden) setMenu(false);
});
matchMedia('(min-width: 1021px)').addEventListener('change', (e) => {
  if (e.matches && !menu.hidden) setMenu(false);
});

/* ---- things come in once, as they are reached. What is on the screen when the page opens is simply there: nothing is
   hidden in order to be shown again. Where things are is asked of the browser's own watch, never measured ---- */
const io = new IntersectionObserver((es) => {
  for (const e of es) {
    if (!e.isIntersecting) continue;
    e.target.classList.add('in');
    io.unobserve(e.target);
  }
}, { rootMargin: '0px 0px 2% 0px', threshold: 0 });
$$('[data-watchall]').forEach((g) => [...g.children].forEach((c) => io.observe(c)));

// a heading taken apart into its words, each a run of pieces that keep their italics: "one <em>wall</em>." is two words,
// the second partly italic. (A page's first heading is taken apart by the build, so it needs no script: see build.mjs)
const apart = (h) => {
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
  const made = document.createDocumentFragment();
  words.forEach((w, i) => {
    const o = document.createElement('span');
    const n = document.createElement('span');
    o.className = 'w';
    o.setAttribute('aria-hidden', 'true');
    w.forEach(([t, it]) => { if (!it) { n.append(t); return; } const e = document.createElement('em'); e.textContent = t; n.append(e); });
    n.style.setProperty('--i', i);
    o.append(n);
    made.append(o, ' ');
  });
  h.setAttribute('aria-label', words.map((w) => w.map(([t]) => t).join('')).join(' '));
  h.replaceChildren(made);
  h.classList.add('words');
};
if (!reduced) {
  // set out of sight a little before it is reached, so a heading is never seen whole and then taken away
  const near = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      const n = e.target;
      near.unobserve(n);
      if (e.boundingClientRect.top < tall) continue; // seen already, or passed
      if (n.tagName === 'H2') apart(n); else n.dataset.slot = '';
      io.observe(n);
    }
  }, { rootMargin: '0px 0px 60% 0px' });
  $$('main h2').forEach((h) => { if (!h.matches('.vh') && !h.closest('[data-visit-t]')) near.observe(h); });
  $$('[data-slots]').forEach((g) => [...g.children].forEach((c, i) => { c.style.setProperty('--i', i % 4); near.observe(c); }));
}

/* ---- the journey's line: it fills to where the reader is (46% down the screen), each stage it passes fills its ring,
   and the one being read glows. Measured when the page changes shape; while it scrolls nothing is measured ---- */
const jyl = $('.jy__l');
if (jyl && matchMedia('(min-width: 801px)').matches) { // on a phone its stages are swiped through, and none is dimmed
  const steps = [...jyl.children];
  let raf = 0, on = false, lastP = -1, lastK = -2, from = 0, size = 1, rings = [];
  const draw = () => {
    raf = 0;
    const eye = scrollY + tall * 0.46 - from;
    const p = clamp(eye / size);
    if (Math.abs(p - lastP) > 0.0002) { jyl.style.setProperty('--jy-p', p.toFixed(5)); lastP = p; }
    jyl.classList.toggle('is-done', p <= 0 || p >= 1);
    let k = -1;
    rings.forEach((y, i) => { if (y <= eye || p >= 1) k = i; });
    if (k === lastK) return;
    lastK = k;
    steps.forEach((s, i) => { s.classList.toggle('is-past', i <= k); s.classList.toggle('is-on', i === k); });
  };
  const ask = () => { if (on && !raf) raf = requestAnimationFrame(draw); };
  const measure = () => {
    from = jyl.getBoundingClientRect().top + scrollY;
    size = Math.max(1, jyl.offsetHeight);
    jyl.style.setProperty('--jy-h', `${size}px`);
    rings = steps.map((s) => s.offsetTop + parseFloat(getComputedStyle(s).paddingTop) + 22); // its ring, 1.7rem down its year
    ask();
  };
  jyl.classList.add('is-live');
  new ResizeObserver(measure).observe(document.body);
  new IntersectionObserver(([e]) => { on = e.isIntersecting; ask(); }, { rootMargin: '20% 0px' }).observe(jyl);
  addEventListener('scroll', ask, { passive: true });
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
    near.observe(vis.firstElementChild);
  }
}

/* ---- scroll scenes ---- */
const system = $('[data-system]');
if (system) {
  const small = matchMedia('(max-width: 900px)').matches;
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    // on a phone its parts (over a megabyte) wait until the page itself has arrived
    const here = small && document.readyState !== 'complete' ? new Promise((r) => addEventListener('load', () => setTimeout(r, 600), { once: true })) : Promise.resolve();
    here.then(() => quiet(system, 1.1)).then(() => import('./system.js')).then((m) => m.initSystem(system));
  }, { rootMargin: small ? '120% 0px' : '220% 0px' });
  near.observe(system);
  // where the scene follows the opening picture, its parts start on their way once the page itself has loaded:
  // only on a large screen and a quick line, never on a phone or a slow connection
  if (!small && !weak && !navigator.connection?.saveData && !/2g|3g/.test(navigator.connection?.effectiveType ?? '')) {
    const first = new IntersectionObserver(([e]) => {
      first.disconnect();
      if (!e.isIntersecting) return;
      const go = () => import('./system.js').then((m) => m.prime().catch(() => {}));
      if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
    }, { rootMargin: '120% 0px' });
    first.observe(system);
  }
}

/* ---- the rooms, the record, who it is for ---- */
for (const [sel, fn] of [['[data-rooms]', 'rooms'], ['[data-record]', 'record'], ['[data-who]', 'who']]) {
  const el = $(sel);
  if (el) import('./home.js').then((m) => m[fn](el));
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

/* ---- depth: page openings answer the pointer in layers ---- */
if (!reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) $$('.ph').forEach((sec) => {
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
    return { c, inn: c.firstElementChild, par: $('.ch__par', c), shade, k: '', at: { x: -1, v: 0 } };
  });
  const track = chapters[0].parentElement;
  box(track);
  chapters.forEach(box);
  root.classList.add('has-ch');
  ready($('[data-chapters]'));
  scene($('[data-chapters]'), (dt) => {
    // on every screen each chapter is held in place and the next is laid over it, the one beneath falling back a little
    // (how far each has come is followed, not copied, so a jolt of the thumb is not a jolt of the picture)
    const tops = list.map(({ c, at }, i) => {
      const to = Math.max(0, box(track).top + i * box(c).height - page.y) / page.h;
      if (at.x < 0 || Math.abs(at.x - to) > 1.5) { at.x = to; at.v = 0; }
      return follow(at, to, dt, 130) * page.h;
    });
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
      bring(to);
      scrollTo({ top: mark(), behavior: 'instant' });
      history.pushState(null, '', url.hash);
      if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1');
      to.focus({ preventScroll: true });
      settle(to, 900); // what it passed may have grown on the way
    };
    if (reduced) return arrive();
    // out of a pinned scene the glide would drag its stage loose on the way: there the page dissolves instead
    const pinned = a.matches('.mat__next, .page__next') && a.closest('.sys, .visit, .book, .years, .rooms2');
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
  const show = (b) => {
    rows.forEach((r) => { r.hidden = b.value !== 'all' && keyOf(r) !== b.value; });
  };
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
  const more = () => bar.classList.toggle('has-more', bar.scrollWidth - bar.clientWidth - bar.scrollLeft > 6);
  bar.addEventListener('scroll', more, { passive: true });
  new ResizeObserver(() => { mark($('[aria-pressed=true]', bar), true); more(); }).observe(bar);
  document.fonts?.ready.then(() => mark($('[aria-pressed=true]', bar), true));
  const h = location.hash.slice(1);
  if (hashes.includes(h)) {
    pick($(`[value=${h}]`, bar), true);
    if (fresh) settle(bar.closest('section'));
  } else mark($('[aria-pressed=true]', bar), true);
  // the bar lifts off the page once it is carried down over what it sorts (0 as well as 1: a page can open with it carried already)
  new IntersectionObserver(([e]) => bar.classList.toggle('is-stuck', e.intersectionRatio < 1 && e.boundingClientRect.top < innerHeight / 2), { rootMargin: `-${(parseFloat(getComputedStyle(bar).top) || 0) + 2}px 0px 0px 0px`, threshold: [0, 1] }).observe(bar);
};
const wallBar = $('[data-filters=w]');
if (wallBar) sieve(wallBar, $$('.cards li'), (li) => li.dataset.place, 'walls', ['health', 'work', 'hospitality', 'home']);
const storyBar = $('[data-filters=j]');
if (storyBar) {
  const groups = $$('.jg');
  groups.forEach((g) => { g.dataset.n = $$('.jg__l > li', g).length; });
  sieve(storyBar, groups, (g) => g.id, 'stories', groups.map((g) => g.id));
}

/* ---- on a phone a photograph opens in the hand's own viewer: swiped, tapped, drawn down to close (viewer.js) ---- */
{
  const palm = matchMedia('(max-width: 800px)');
  const opens = $$('a[data-lightbox], a[data-shots]');
  let mod = null;
  const get = () => (mod ||= import('./viewer.js'));
  if (opens.length) {
    addEventListener('click', (e) => {
      const a = e.target.closest?.('a[data-lightbox], a[data-shots]');
      if (!a || !palm.matches || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      get().then((m) => m.view(a, opens)).catch(() => { location.href = a.href; });
    }, true);
    // it is on its way before the first of them is touched
    const near = new IntersectionObserver((es) => {
      if (!palm.matches || !es.some((e) => e.isIntersecting)) return;
      near.disconnect();
      get().catch(() => {});
    }, { rootMargin: '40% 0px' });
    opens.slice(0, 8).forEach((a) => near.observe(a));
  }
}

/* ---- lightbox ---- */
const shots = $$('a[data-lightbox]');
if (shots.length) {
  const icon = (d) => `<svg class="ico" viewBox="0 0 256 256" aria-hidden="true"><path d="${d}"/></svg>`;
  const box = document.createElement('dialog');
  box.className = 'lightbox';
  box.setAttribute('aria-label', 'Project photo');
  box.innerHTML = html(`<img class="lightbox__img" alt=""><p class="lightbox__n"></p><div class="lightbox__bar"><p class="lightbox__cap" aria-live="polite"></p><button class="round" type="button" data-step="-1" aria-label="Previous photo">${icon('M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z')}</button><button class="round" type="button" data-step="1" aria-label="Next photo">${icon('M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z')}</button></div><button class="round lightbox__x" type="button" data-close aria-label="Close photo">${icon('M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z')}</button>`);
  document.body.append(box);
  const img = $('img', box);
  const cap = $('.lightbox__cap', box);
  const nth = $('.lightbox__n', box);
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
    nth.textContent = `${at + 1} / ${list.length}`;
    box.classList.toggle('is-one', list.length < 2);
    if (list.length > 1 && !weak) new Image().src = list[(at + 1) % list.length].href; // the next one, before it is asked for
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
    if (p.length === 1) { g = { x: p[0].x, y: p[0].y, vx: v.x, vy: v.y, sx: p[0].x, sy: p[0].y }; moved = false; }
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
      else { img.style.transition = 'none'; img.style.transform = dy > Math.abs(dx) ? `translate3d(0,${dy * 0.7}px,0)` : `translate3d(${dx * 0.6}px,0,0)`; }
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size) { const p = [...pts.values()][0]; g = { x: p.x, y: p.y, vx: v.x, vy: v.y, sx: p.x }; return; }
    const dx = e.clientX - (g?.sx ?? e.clientX);
    const dy = e.clientY - (g?.sy ?? e.clientY);
    g = null;
    if (v.s <= 1.02 && moved && dy > 90 && dy > Math.abs(dx) * 1.4) { box.close(); return; } // drawn down and let go, it closes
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
  if (reduced || matchMedia('(max-width: 800px), (max-height: 520px)').matches) book.classList.add('is-flat');
  else import('./book.js').then((m) => m.initBook(book)).catch(() => book.classList.add('is-flat'));
}

/* ---- on a phone: the rows that are swiped through; and a touch lights what it touches (older iPhones ask for this) ---- */
// a long article in a row shows its opening, and the rest when it is asked for
$$('.ads .ad__t').forEach((t) => {
  if (t.closest('.ad--text') || !$(':scope > p:not([class])', t)) return; // without a picture there is room for all of it
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ad__more';
  b.textContent = 'Read on';
  b.setAttribute('aria-expanded', 'false');
  b.addEventListener('click', () => {
    const on = t.classList.toggle('is-whole');
    b.textContent = on ? 'Less' : 'Read on';
    b.setAttribute('aria-expanded', on);
  });
  t.classList.add('is-long');
  const link = $(':scope > .link', t);
  if (link) link.before(b); else t.append(b);
});
const runs = $$('[data-swipe]');
const hand = matchMedia('(max-width: 800px)');
const run = () => {
  if (!hand.matches) return;
  hand.removeEventListener('change', run);
  import('./swipe.js').then((m) => runs.forEach((r) => m.swipe(r, [...r.children], false)));
};
if (runs.length) { hand.addEventListener('change', run); run(); }
document.addEventListener('touchstart', () => {}, { passive: true });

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

/* ---- a choice of two or three: on a phone a mark slides to the one chosen ---- */
$$('.seg').forEach((seg) => {
  const ink = document.createElement('i');
  ink.className = 'seg__ink';
  ink.setAttribute('aria-hidden', 'true');
  seg.prepend(ink);
  const mark = () => {
    const b = $('[aria-pressed=true]', seg);
    if (!b) return;
    seg.style.setProperty('--x', `${b.offsetLeft}px`);
    seg.style.setProperty('--w', `${b.offsetWidth}px`);
    if (seg.scrollWidth > seg.clientWidth + 4) seg.scrollTo({ left: b.offsetLeft - (seg.clientWidth - b.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
  };
  new MutationObserver(mark).observe(seg, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  new ResizeObserver(mark).observe(seg);
  document.fonts?.ready.then(mark);
});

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

/* ---- one wall through the years ---- */
const yrs = $('[data-years]');
if (yrs) import('./reel.js').then((m) => m.years(yrs));

/* ---- quote form ---- */
const form = $('[data-form]');
if (form) import('./form.js').then((m) => m.initForm(form));

/* ---- the floating buttons stand aside: for the footer, which lists every way to reach us, and for the scenes that hold
   the foot of the screen themselves (the journal's book, the three pieces, the rows of rooms and of years) ---- */
const seen = (el, part, fn) => { if (el) new IntersectionObserver((es) => { const e = es[es.length - 1]; fn(e.isIntersecting && e.intersectionRatio >= part); }, { threshold: part ? [0, part, 0.9] : 0 }).observe(el); };
if (fab) seen($('footer'), 0, (on) => fab.classList.toggle('away', on));
seen($('.book__pin') || $('[data-book]'), 0.25, (on) => root.classList.toggle('in-book', on));
seen($('.sys__stage'), 0.6, (on) => root.classList.toggle('in-scene', on));
for (const s of $$('.sect')) seen(s, 0, (on) => s.classList.toggle('is-off', !on));
for (const pin of $$('.rooms2__pin, .years__pin')) seen(pin, 0.6, (on) => root.classList.toggle('in-row', on && getComputedStyle(pin).position === 'sticky'));

/* ---- fetch the next page while the visitor is still hovering the link, where the browser is not doing so itself (see
   the speculation rules in shell.html) ---- */
if (!HTMLScriptElement.supports?.('speculationrules')) {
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
}

/* ---- pictures come in once, as they are reached: the frame drifts up a little as it comes clear and the photograph in it
   settles (.plate), or a photograph simply comes clear (.rv). Each waits until it is decoded, so nothing pops; those that
   are reached together open one after another. What is on the screen as the page opens is left alone, unless it is
   still on its way ---- */
// each photo's own colour, held in its place until it arrives (set from script: the page's policy allows no inline style)
$$('picture[data-tone]').forEach((p) => p.style.setProperty('--tone', p.dataset.tone));
if (!reduced) {
  const PLATES = '.pieces article > picture, .story__p, .record .ad__i picture, .case__i, .sp__i, .art__img, .cards__p, .prov li > picture, section[aria-labelledby="all-h"] a > picture';
  const OWN = '[data-slot], .book, .ph, .vis, .sys, .top, .rooms2, .doors, .rcd';
  const here = (img) => !img || (img.complete && img.naturalWidth > 0);
  const whenHere = (img, f, most) => {
    if (here(img)) return f();
    let done = false;
    const once = () => { if (!done) { done = true; f(); } };
    img.addEventListener('load', () => img.decode().then(once, once), { once: true });
    img.addEventListener('error', once, { once: true });
    if (most) setTimeout(once, most);
  };
  // the opening photograph, where it has not come yet
  const lead = $('.ph__img');
  const photo = lead && $('img', lead);
  if (photo && !here(photo)) {
    lead.classList.add('is-late');
    whenHere(photo, () => requestAnimationFrame(() => lead.classList.remove('is-late')));
  }
  const arrive = (el, how) => requestAnimationFrame(() => {
    el.classList.add(how === 'plate' ? 'plate--in' : 'rv-in');
    setTimeout(() => el.classList.remove(how), 2200); // then it is handed back to its own styles (hover zooms and the like)
  });
  const met = new WeakSet();
  const watch = new IntersectionObserver((es) => {
    let k = 0;
    for (const e of es) {
      const el = e.target;
      const img = el.tagName === 'IMG' ? el : $('img', el);
      const how = el === img ? 'rv' : 'plate';
      if (!met.has(el)) {
        met.add(el);
        if (!e.isIntersecting && e.boundingClientRect.bottom >= 0) { el.classList.add(how); continue; }
        watch.unobserve(el);
        if (e.isIntersecting && !here(img)) { img.classList.add('rv'); whenHere(img, () => arrive(img, "rv"), 1400); }
      } else if (e.isIntersecting) {
        watch.unobserve(el);
        if (how === 'plate') el.style.setProperty('--pd', `${Math.min(k++, 5) * 0.08}s`);
        whenHere(img, () => arrive(el, how), 1400);
      }
    }
  }, { rootMargin: '0px 0px 10% 0px' }); // a breath before it arrives, so it is already opening as it is seen
  $$(PLATES).forEach((p) => watch.observe(p));
  $$('main picture > img[loading=lazy]').forEach((img) => { if (!img.closest(OWN) && !img.closest(PLATES)) watch.observe(img); });
}

/* ---- on a slow or metered connection, or when the page is still arriving after twelve seconds, once a visit: a quiet
   offer of the light page (no pictures, one small file). The slowest lines are sent there before this runs (boot.js) ---- */
{
  const net = navigator.connection;
  const asked = () => { try { return sessionStorage.getItem('lite') === '1' || sessionStorage.getItem('full') === '1'; } catch { return false; } };
  const offer = () => {
    if (asked() || location.pathname.endsWith('lite.html') || $('.lite-offer')) return;
    try { sessionStorage.setItem('lite', '1'); } catch {}
    const box = document.createElement('p');
    box.className = 'lite-offer';
    box.setAttribute('role', 'status');
    const a = document.createElement('a');
    a.href = 'lite.html'; // every page sits in the one folder, beside it
    a.textContent = 'Open the light version';
    const x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.textContent = '×';
    x.addEventListener('click', () => box.remove());
    box.append('Slow connection? ', a, x);
    document.body.append(box);
    setTimeout(() => box.remove(), 14000);
  };
  if (net && (net.saveData || /^(slow-2g|2g|3g)$/.test(net.effectiveType || ''))) offer();
  else if (document.readyState !== 'complete') {
    const late = setTimeout(() => { if (document.readyState !== 'complete') offer(); }, Math.max(0, 12000 - performance.now()));
    addEventListener('load', () => clearTimeout(late), { once: true });
  }
}
