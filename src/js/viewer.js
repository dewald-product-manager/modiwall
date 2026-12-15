/* A photograph on a phone, as large as the screen. The row of them is scrolled by the browser itself, so a swipe carries and
   settles as a finger expects. A tap at either edge turns one on, a tap in the middle puts the words away, two taps (or the
   button) come closer and one stands back, and a pull downwards, the cross or the phone's own Back closes it. Nothing moves by itself. */
import { html } from './html.js';
import { clamp } from './frame.js';
import { hold } from './hold.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const ico = (d) => `<svg class="ico" viewBox="0 0 256 256" aria-hidden="true"><path d="${d}"/></svg>`;
const LEFT = 'M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z';
const RIGHT = 'M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z';
const CROSS = 'M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z';
const CLOSER = 'M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Zm112,0a8,8,0,0,1-8,8H120v24a8,8,0,0,1-16,0V120H80a8,8,0,0,1,0-16h24V80a8,8,0,0,1,16,0v24h24A8,8,0,0,1,152,112Z';

let box;
let row;
let list = [];
let cells = [];
let at = -1;
let from = null; // what was touched to open it: the photograph goes back there
let pushed = false;
let ui = {};

/* what a link on the page shows: its own photograph at a size a phone can use, and its name */
const read = (a) => {
  const im = a.querySelector('img');
  const set = [...a.querySelectorAll('source')].at(-1)?.srcset.split(/,\s*/).map((x) => x.split(' ')).map(([s, w]) => [s, parseInt(w, 10)]) ?? [];
  const li = a.closest('li, figure');
  const t = a.dataset.title ?? li?.querySelector('.tile__cap, .rm__cap b, figcaption b, figcaption')?.textContent ?? '';
  return {
    s: (set.find(([, w]) => w >= 1440) ?? set.at(-1))?.[0] ?? a.href, f: a.href, a: im?.alt ?? '', t: t.trim(),
    p: li?.querySelector('.tile__cap2 > span')?.textContent ?? '', c: a.querySelector('picture')?.dataset.tone,
    w: +a.dataset.w || +im?.getAttribute('width') || 3, h: +a.dataset.h || +im?.getAttribute('height') || 4,
  };
};

function make() {
  box = document.createElement('dialog');
  box.className = 'vw';
  box.setAttribute('aria-label', 'Photographs');
  box.innerHTML = html(`<div class="vw__r" tabindex="-1"></div><div class="vw__top"><i class="vw__line" aria-hidden="true"><i></i></i><p class="vw__n"></p><button type="button" class="vw__b" data-vw="zoom" aria-pressed="false" aria-label="Look closer">${ico(CLOSER)}</button><button type="button" class="vw__b" data-vw="close" aria-label="Close">${ico(CROSS)}</button></div><div class="vw__foot"><p class="vw__cap" aria-live="polite"><small></small><b></b></p><div class="vw__go"><button type="button" class="vw__b" data-vw="-1" aria-label="Previous photograph">${ico(LEFT)}</button><button type="button" class="vw__b" data-vw="1" aria-label="Next photograph">${ico(RIGHT)}</button></div></div>`);
  document.body.append(box);
  row = box.querySelector('.vw__r');
  ui = { n: box.querySelector('.vw__n'), line: box.querySelector('.vw__line i'), p: box.querySelector('.vw__cap small'), t: box.querySelector('.vw__cap b'), zoom: box.querySelector('[data-vw=zoom]') };

  let ask = 0;
  row.addEventListener('scroll', () => { ask ||= requestAnimationFrame(() => { ask = 0; if (box.open) tell(Math.round(row.scrollLeft / Math.max(1, row.clientWidth))); }); }, { passive: true });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vw]');
    if (!b) return;
    if (b.dataset.vw === 'close') shut();
    else if (b.dataset.vw === 'zoom') closer(!box.classList.contains('is-close'), innerWidth / 2, innerHeight / 2);
    else turn(+b.dataset.vw);
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); turn(e.key === 'ArrowRight' ? 1 : -1); }
  });
  box.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
  addEventListener('popstate', () => { if (box.open && pushed) { pushed = false; shut(); } });
  addEventListener('resize', () => { if (box.open) { closer(false); row.scrollTo({ left: at * row.clientWidth, behavior: 'instant' }); } });
  hands();
}

const turn = (d) => {
  closer(false);
  const k = clamp(at + d, 0, list.length - 1);
  row.scrollTo({ left: k * row.clientWidth, behavior: reduced ? 'instant' : 'smooth' });
};

/* a photograph is fetched when it is next, never all of them at once: a phone has little room for them opened */
const fetch1 = (k) => {
  const im = cells[k]?.firstElementChild;
  if (im && !im.src) im.src = list[k].s;
};
function tell(k) {
  k = clamp(k, 0, list.length - 1);
  if (k === at) return;
  at = k;
  fetch1(k); fetch1(k + 1); fetch1(k - 1);
  const it = list[k];
  ui.n.textContent = list.length > 1 ? `${k + 1} / ${list.length}` : '';
  ui.line.style.transform = `scaleX(${((k + 1) / list.length).toFixed(4)})`;
  ui.p.textContent = it.p;
  ui.t.textContent = it.t;
  box.querySelector('[data-vw="-1"]').disabled = k === 0;
  box.querySelector('[data-vw="1"]').disabled = k === list.length - 1;
}

/* closer: the photograph is given more room than the screen, and the browser pans it */
function closer(on, x = 0, y = 0) {
  if (on === box.classList.contains('is-close')) return;
  const cell = cells[at];
  const im = cell?.firstElementChild;
  if (!im) return;
  box.classList.toggle('is-close', on);
  ui.zoom.setAttribute('aria-pressed', on);
  if (!on) { cells.forEach((c) => { c.classList.remove('is-close'); c.firstElementChild.style.width = ''; }); return; }
  const r = im.getBoundingClientRect();
  const it = list[at];
  // where in the photograph the finger was, whether it is shown whole or cut to the screen
  const cover = cell.classList.contains('is-full');
  const k = (cover ? Math.max : Math.min)(r.width / it.w, r.height / it.h);
  const fx = clamp((x - r.left - (r.width - it.w * k) / 2) / (it.w * k));
  const fy = clamp((y - r.top - (r.height - it.h * k) / 2) / (it.h * k));
  const w = it.w * k * 2.3;
  im.style.width = `${w}px`;
  cell.classList.add('is-close');
  cell.scrollTo({ left: fx * w - innerWidth / 2, top: fy * ((w * it.h) / it.w) - innerHeight / 2, behavior: 'instant' });
  // the finest there is, once it has arrived
  if (!cell.dataset.fine) {
    cell.dataset.fine = '1';
    const fine = new Image();
    fine.src = it.f;
    fine.decode().then(() => { im.src = it.f; }).catch(() => {});
  }
}

/* ---- by hand ---- */
function hands() {
  hold(row, () => box.classList.contains('is-drawn') || box.classList.contains('is-close')); // a mouse may draw it aside too
  let g = null;
  let tap = 0;
  let wait = 0;
  row.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) { g = null; return; }
    const c = cells[at];
    g = { x: e.clientX, y: e.clientY, t: e.timeStamp, down: false, dy: 0, left: row.scrollLeft, cx: c?.scrollLeft, cy: c?.scrollTop };
  });
  row.addEventListener('pointermove', (e) => {
    if (!g || !e.isPrimary || row.classList.contains('is-held')) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (box.classList.contains('is-close')) { // a finger pans it by the browser's own scroll, a mouse by this
      if (e.pointerType === 'mouse' && e.buttons & 1) cells[at].scrollTo({ left: g.cx - dx, top: g.cy - dy, behavior: 'instant' });
      return;
    }
    if (!g.down) {
      if (dy < 14 || dy < Math.abs(dx) * 1.6) return;
      g.down = true;
      row.setPointerCapture(e.pointerId);
      box.classList.add('is-drawn');
    }
    g.dy = Math.max(0, dy);
    const p = clamp(g.dy / innerHeight);
    row.style.transform = `translate3d(${(dx * 0.5).toFixed(1)}px,${g.dy.toFixed(1)}px,0) scale(${(1 - p * 0.35).toFixed(4)})`;
    box.style.setProperty('--away', clamp(p * 1.9).toFixed(3));
  });
  const up = (e) => {
    if (!g || !e.isPrimary) return;
    const was = g;
    g = null;
    const aside = e.clientX - was.x;
    // a swipe that set off at a slant is still a swipe: it turns the photograph, and never closes it
    const across = e.type === 'pointerup' && list.length > 1 && Math.abs(aside) > 48 && Math.abs(aside) > Math.abs(e.clientY - was.y);
    if (was.down) {
      box.classList.remove('is-drawn');
      if (!across && e.type === 'pointerup' && (was.dy > 110 || was.dy / Math.max(1, e.timeStamp - was.t) > 0.55)) return shut(true);
      row.style.transform = '';
      box.style.setProperty('--away', 0);
      if (across) turn(aside < 0 ? 1 : -1);
      return;
    }
    if (across && e.pointerType !== 'mouse' && !box.classList.contains('is-close') && Math.abs(row.scrollLeft - was.left) < 4) return turn(aside < 0 ? 1 : -1);
    if (e.type !== 'pointerup' || e.timeStamp - was.t > 500 || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 9 || Math.abs(row.scrollLeft - was.left) > 4) return;
    if (box.classList.contains('is-close')) return closer(false); // a tap stands back again
    const edge = e.clientX / innerWidth;
    if (list.length > 1 && edge > 0.76) return turn(1);
    if (list.length > 1 && edge < 0.24) return turn(-1);
    clearTimeout(wait);
    if (e.timeStamp - tap < 360) { tap = 0; closer(true, e.clientX, e.clientY); return; }
    tap = e.timeStamp;
    wait = setTimeout(() => box.classList.toggle('is-bare'), 370);
  };
  row.addEventListener('pointerup', up);
  row.addEventListener('pointercancel', up);
}

/* ---- open and close: the photograph grows out of the card that was touched, and goes back into it ---- */
const grow = (one, other, change) => {
  if (reduced || !document.startViewTransition || !one) { change(); return Promise.resolve(); }
  root.classList.add('morph');
  one.style.viewTransitionName = 'shot';
  const t = document.startViewTransition(() => {
    one.style.viewTransitionName = '';
    change();
    const to = other();
    if (to) to.style.viewTransitionName = 'shot';
  });
  return t.finished.catch(() => {}).then(() => {
    const to = other();
    if (to) to.style.viewTransitionName = '';
    root.classList.remove('morph');
  });
};

export function view(a, all) {
  if (!box) make();
  if (box.open) return;
  from = a;
  let k = 0;
  if (a.dataset.shots) {
    const base = a.href.slice(0, a.href.lastIndexOf('/img/')); // wherever the site itself stands
    list = JSON.parse(a.dataset.shots).map((x) => ({ ...x, s: base + x.s, f: base + x.f }));
  }
  else {
    const links = all.filter((x) => !x.dataset.shots && !x.closest('[hidden]') && x.getClientRects().length);
    k = Math.max(0, links.indexOf(a));
    list = links.map(read);
  }
  cells = list.map((it) => {
    const c = document.createElement('div');
    c.className = it.w / it.h < 0.86 ? 'vw__s is-full' : 'vw__s'; // an upright one fills the screen, a wide one is shown whole
    const im = document.createElement('img');
    im.alt = it.a;
    im.decoding = 'async';
    im.draggable = false;
    if (it.c) c.style.backgroundColor = `color-mix(in srgb, ${it.c} 26%, #050b08)`;
    c.append(im);
    return c;
  });
  row.replaceChildren(...cells);
  at = -1;
  box.classList.remove('is-bare', 'is-close', 'is-drawn');
  box.classList.toggle('is-one', list.length < 2);
  row.style.transform = '';
  box.style.setProperty('--away', 0);
  fetch1(k);
  const im = cells[k].firstElementChild;
  Promise.race([im.decode().catch(() => {}), new Promise((r) => { setTimeout(r, 320); })]).then(() => {
    grow(a.querySelector('img'), () => im, () => {
      box.showModal();
      root.classList.add('in-view');
      row.scrollTo({ left: k * row.clientWidth, behavior: 'instant' });
      tell(k);
      row.focus({ preventScroll: true });
    });
    history.pushState({ vw: 1 }, '');
    pushed = true;
  });
}

function shut(drawn = false) {
  if (!box.open) return;
  closer(false);
  const done = () => {
    box.close();
    root.classList.remove('in-view');
    row.replaceChildren(); // the photographs are let go of
    cells = [];
    from?.focus({ preventScroll: true });
  };
  if (pushed) { pushed = false; history.back(); }
  const here = from?.dataset.shots ? at === 0 || list.length === 1 : true;
  const back = from?.querySelector('img');
  const seen = back && here && back.getBoundingClientRect().height > 0 && !drawn && list[at]?.f === from.href;
  if (seen) return grow(cells[at].firstElementChild, () => back, done);
  if (reduced) return done();
  row.animate([{ transform: row.style.transform || 'none', opacity: 1 }, { transform: `translate3d(0, ${drawn ? 70 : 8}vh, 0) scale(.8)`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4, 0, 1, 1)' }).onfinish = done;
}
