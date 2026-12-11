/* Three scenes on the home page: the rooms, the record, and who it is for. */
import { page, scene as onScreen, box, follow, clamp, span, smooth } from './frame.js';
import { html } from './html.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---- on a phone a row of pictures is swiped through, side to side: the browser's own scroll and snap, so it carries
   and settles as a finger expects. Beneath it, where you are (01 / 12 on a fine line), and once, a quiet word that it
   can be swiped. Each picture drifts a little inside its frame as it passes ---- */
const narrow = matchMedia('(max-width: 800px)');
function swipe(row, items, after, label) {
  const n = items.length;
  const pad = (v) => String(v).padStart(2, '0');
  const bar = document.createElement('div');
  bar.className = 'swipe';
  bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = html(`<span class="swipe__n">01</span><i class="swipe__l"><i></i></i><span class="swipe__t">${pad(n)}</span><span class="swipe__hint">${label}<svg class="ico" viewBox="0 0 256 256"><path d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z"/></svg></span>`);
  after.after(bar);
  const num = bar.querySelector('.swipe__n');
  const fill = bar.querySelector('.swipe__l i');
  let shown = -1;
  let raf = 0;
  const pics = items.map((it) => it.querySelector('picture, img'));
  // the picture on show and the two after it are fetched before the hand reaches them
  const ahead = (k) => items.slice(k, k + 3).forEach((it) => it.querySelectorAll('img[loading=lazy]').forEach((im) => { im.loading = 'eager'; }));
  new IntersectionObserver(([e], o) => { if (e.isIntersecting && narrow.matches) { o.disconnect(); ahead(0); } }, { rootMargin: '60% 0px' }).observe(row);
  // where each picture sits in the row: measured when the row changes shape, never while it is being swiped
  let max = 1;
  let wide = 1;
  let mids = [];
  const measure = () => {
    if (!narrow.matches) return;
    wide = Math.max(1, row.clientWidth);
    max = Math.max(1, row.scrollWidth - wide);
    mids = items.map((it) => it.offsetLeft + it.offsetWidth / 2);
  };
  const paint = () => {
    raf = 0;
    if (!narrow.matches) return;
    const left = row.scrollLeft;
    const p = clamp(left / max);
    fill.style.transform = `scaleX(${((1 + p * (n - 1)) / n).toFixed(4)})`;
    const k = Math.round(p * (n - 1));
    if (k !== shown) {
      if (shown >= 0) ahead(k);
      num.textContent = pad((shown = k) + 1);
    }
    if (p > 0.02) bar.classList.add('used');
    if (reduced) return;
    const mid = left + wide / 2;
    items.forEach((it, i) => {
      const off = (mids[i] - mid) / wide;
      if (Math.abs(off) > 1.4 || !pics[i]) return;
      pics[i].style.transform = `translate3d(${(off * -7).toFixed(2)}%,0,0) scale(1.14)`;
    });
  };
  row.addEventListener('scroll', () => { raf ||= requestAnimationFrame(paint); }, { passive: true });
  const reset = () => {
    if (!narrow.matches) pics.forEach((pc) => pc && (pc.style.transform = ''));
    measure();
    paint();
  };
  narrow.addEventListener('change', reset);
  new ResizeObserver(reset).observe(row);
  // the word goes once the row has been moved, or after a while on its own
  setTimeout(() => bar.classList.add('used'), 9000);
}

/* ---- at home: one long room. The page scrolls down, the house moves past; its rooms can be named and gone to ---- */
export function rooms(sec) {
  const track = sec.querySelector('[data-track]');
  const list = [...sec.querySelectorAll('[data-room-at]')];
  const marks = [...sec.querySelectorAll('[data-room-go]')];
  const names = [...sec.querySelectorAll('[data-room-name]')];
  const line = sec.querySelector('[data-room-line]');
  const head = sec.querySelector('[data-room-intro]');
  const end = sec.querySelector('[data-room-end]');
  const wide = () => page.w > 800;
  swipe(track, list, track, 'Swipe');
  // the title lies over the first room and is held for the first stretch of the scroll, so it can be read; it then
  // fades where it stands and the house moves past. The last words are laid over the last rooms the same way.
  const hold = () => Math.min(0.24, (page.h * 1.5) / Math.max(1, box(sec).height - page.h));
  const last = () => Math.min(0.16, (page.h * 1.1) / Math.max(1, box(sec).height - page.h));
  const walk = () => Math.max(0.2, 1 - hold() - last());
  // and the house sets off slowly: a gentle start, then its own pace (continuous, and the same speed once going)
  const ease = (p) => (p < 0.15 ? (p * p) / 0.3 : p - 0.075) / 0.925;
  const unease = (f) => { const g = f * 0.925; return g < 0.075 ? Math.sqrt(g * 0.3) : g + 0.075; };
  let span0 = 0;
  let at = [];
  let now = -2;
  let nowMark = -2;
  const measure = () => {
    if (!wide()) {
      track.style.transform = '';
      list.forEach((l) => { l.firstElementChild.style.transform = ''; l.style.removeProperty('--in'); });
      return;
    }
    span0 = Math.max(1, track.scrollWidth - page.w);
    at = list.map((l) => ({ x: l.offsetLeft, w: l.offsetWidth }));
  };
  new ResizeObserver(measure).observe(track);
  measure();
  const go = (k) => {
    const b = box(sec);
    const f = clamp((at[k].x + at[k].w / 2 - page.w / 2) / span0);
    const hd = reduced ? 0 : hold();
    scrollTo({ top: b.top + (hd + unease(f) * (reduced ? 1 : walk())) * (b.height - page.h), behavior: reduced ? 'instant' : 'smooth' });
  };
  marks.forEach((m, k) => m.addEventListener('click', () => go(k)));
  track.addEventListener('focusin', (e) => {
    const k = list.indexOf(e.target.closest('[data-room-at]'));
    if (k >= 0 && wide() && e.target.matches(':focus-visible')) go(k);
  });
  // a keyboard that reaches the last words is taken to them
  end.addEventListener('focusin', (e) => {
    if (!wide() || reduced || !e.target.matches(':focus-visible')) return;
    const b = box(sec);
    scrollTo({ top: b.top + (b.height - page.h) - 2, behavior: 'smooth' });
  });
  // it can also be pulled along
  let from = null;
  if (fine) {
    track.addEventListener('pointerdown', (e) => { if (e.button === 0) from = { x: e.clientX, y: scrollY, moved: 0 }; });
    addEventListener('pointermove', (e) => {
      if (!from) return;
      const b = box(sec);
      from.moved = Math.max(from.moved, Math.abs(e.clientX - from.x));
      if (from.moved > 5) scrollTo({ top: from.y - ((e.clientX - from.x) / span0) * (b.height - page.h) * walk() * 1.1, behavior: 'instant' });
    });
    addEventListener('pointerup', () => setTimeout(() => { from = null; }, 0));
    track.addEventListener('click', (e) => {
      if (from && from.moved > 5) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    track.addEventListener('dragstart', (e) => e.preventDefault());
  }
  if (reduced) return;
  sec.classList.add('is-live');
  const cur = { x: -1, v: 0 };
  // a number is written only where it is used, and only when it has changed
  const told = new Map();
  const put = (el, k, v) => {
    let m = told.get(el);
    if (!m) told.set(el, (m = {}));
    if (m[k] !== v) el.style.setProperty(k, (m[k] = v));
  };
  onScreen(sec, (dt, t, top, h) => {
    if (!wide()) return;
    const hd = hold();
    const he = last();
    const f = clamp(-top / Math.max(1, h - page.h));
    const to = ease(clamp((f - hd) / walk()));
    // the title is read, then fades where it stands as the house sets off; its shade lifts a little later
    const open = 1 - span(f, hd * 0.42, hd * 0.96);
    const shade = 1 - span(f, hd * 0.55, hd + walk() * 0.06);
    // the last words come in as the house slows to its end, and stay
    const fin = span(f, 1 - he * 1.5, 1 - he * 0.45);
    const finS = span(f, 1 - he * 1.9, 1 - he * 0.6);
    put(head, '--open', open.toFixed(3));
    put(head, '--open-s', shade.toFixed(3));
    put(end, '--end', fin.toFixed(3));
    put(end, '--end-s', finS.toFixed(3));
    end.classList.toggle('on', fin > 0.5);
    if (cur.x < 0) cur.x = to;
    const p = follow(cur, to, dt, 170);
    const x = p * span0;
    track.style.transform = `translate3d(${(-x).toFixed(2)}px,0,0)`;
    const mid = x + page.w / 2;
    let best = -1;
    let near = 1e9;
    for (let k = 0; k < list.length; k++) {
      const a = at[k];
      const off = (a.x + a.w / 2 - mid) / page.w; // how far from the middle of the window
      if (Math.abs(off) > 1.3) continue;
      if (Math.abs(off) * page.w < near) {
        near = Math.abs(off) * page.w;
        best = k;
      }
      list[k].firstElementChild.style.transform = `translate3d(${(off * -7).toFixed(3)}%,0,0) scale(1.16)`; // the room behind its frame
      put(list[k], '--in', clamp(1.25 - Math.abs(off) * 1.5).toFixed(3));
    }
    line.style.transform = `scaleX(${p.toFixed(4)})`;
    // the room's name is not laid over the title or the last words; the list below still marks where you are
    const shown = open > 0.2 || fin > 0.25 ? -1 : best;
    const mark = open > 0.2 ? -1 : best;
    if (shown !== now || mark !== nowMark) {
      now = shown;
      nowMark = mark;
      names.forEach((n, k) => n.classList.toggle('on', k === now));
      marks.forEach((m, k) => (k === mark ? m.setAttribute('aria-current', 'true') : m.removeAttribute('aria-current')));
    }
  });
}

/* ---- on the record: each photograph comes clear once it is decoded, settles, and its caption is set beside it line by
   line; once shown, it stays ---- */
export function record(sec) {
  if (reduced) return;
  const pieces = [...sec.querySelectorAll('.rcd, .rec')];
  pieces.forEach((p) => p.classList.add('is-set'));
  const io = new IntersectionObserver((seen) => {
    for (const e of seen) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const show = () => e.target.classList.add('is-in');
      const img = e.target.querySelector('img');
      if (!img || img.complete) { show(); continue; }
      img.addEventListener('load', show, { once: true });
      setTimeout(show, 1800);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
  pieces.forEach((p) => io.observe(p));
}

/* ---- who it is for: three doors, one open ---- */
export function who(sec) {
  const doors = [...sec.querySelectorAll('[data-door]')];
  const row = sec.querySelector('.doors__l');
  swipe(row, doors, row, 'Swipe');
  const open = (k) => {
    sec.style.setProperty('--open', k);
    doors.forEach((d, i) => d.classList.toggle('on', i === k));
  };
  doors.forEach((d, k) => {
    d.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && open(k));
    d.addEventListener('focusin', () => open(k));
    d.addEventListener('click', (e) => {
      if (page.w <= 800 || d.classList.contains('on') || e.target.closest('a')) return;
      open(k);
    });
  });
  open(0);
  if (reduced) return;
  const x = { x: 0, v: 0 };
  let tx = 0;
  sec.addEventListener('pointermove', (e) => { tx = e.clientX / page.w - 0.5; }, { passive: true });
  let was = '';
  onScreen(sec, (dt) => {
    const v = follow(x, tx, dt, 380).toFixed(4);
    if (v !== was) sec.style.setProperty('--px', (was = v));
  });
}
