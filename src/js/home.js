/* Three scenes on the home page: the rooms, the record, and who it is for. */
import { page, scene as onScreen, box, follow, clamp, span, smooth } from './frame.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---- at home: one long room. The page scrolls down, the house moves past; its rooms can be named and gone to ---- */
export function rooms(sec) {
  const track = sec.querySelector('[data-track]');
  const list = [...sec.querySelectorAll('[data-room-at]')];
  const marks = [...sec.querySelectorAll('[data-room-go]')];
  const names = [...sec.querySelectorAll('[data-room-name]')];
  const line = sec.querySelector('[data-room-line]');
  const intro = sec.querySelector('[data-room-intro]');
  const wide = () => page.w > 800;
  // the title is held still for the first stretch of the scroll, so it can be read before the house moves past
  const hold = () => Math.min(0.24, (page.h * 1.5) / Math.max(1, box(sec).height - page.h));
  // and the house sets off slowly: a gentle start, then its own pace (continuous, and the same speed once going)
  const ease = (p) => (p < 0.15 ? (p * p) / 0.3 : p - 0.075) / 0.925;
  const unease = (f) => { const g = f * 0.925; return g < 0.075 ? Math.sqrt(g * 0.3) : g + 0.075; };
  let span0 = 0;
  let at = [];
  let now = -2;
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
    scrollTo({ top: b.top + (hd + unease(f) * (1 - hd)) * (b.height - page.h), behavior: reduced ? 'instant' : 'smooth' });
  };
  marks.forEach((m, k) => m.addEventListener('click', () => go(k)));
  track.addEventListener('focusin', (e) => {
    const k = list.indexOf(e.target.closest('[data-room-at]'));
    if (k >= 0 && wide() && e.target.matches(':focus-visible')) go(k);
  });
  // it can also be pulled along
  let from = null;
  if (fine) {
    track.addEventListener('pointerdown', (e) => { if (e.button === 0) from = { x: e.clientX, y: scrollY, moved: 0 }; });
    addEventListener('pointermove', (e) => {
      if (!from) return;
      const b = box(sec);
      from.moved = Math.max(from.moved, Math.abs(e.clientX - from.x));
      if (from.moved > 5) scrollTo({ top: from.y - ((e.clientX - from.x) / span0) * (b.height - page.h) * 1.15, behavior: 'instant' });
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
  onScreen(sec, (dt, t, top, h) => {
    if (!wide()) return;
    const hd = hold();
    const to = ease(clamp((clamp(-top / Math.max(1, h - page.h)) - hd) / (1 - hd)));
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
      list[k].style.setProperty('--in', clamp(1.25 - Math.abs(off) * 1.5).toFixed(3));
    }
    line.style.transform = `scaleX(${p.toFixed(4)})`;
    const open = 1 - span(x, page.w * 0.12, page.w * 0.5);
    intro.style.opacity = open.toFixed(3);
    const shown = open > 0.35 ? -1 : best;
    if (shown !== now) {
      now = shown;
      names.forEach((n, k) => n.classList.toggle('on', k === now));
      marks.forEach((m, k) => (k === now ? m.setAttribute('aria-current', 'true') : m.removeAttribute('aria-current')));
    }
  });
}

/* ---- on the record: each plate is uncovered from its foot as a page is turned, settles, and its caption is set
   beside it line by line; once shown, it stays ---- */
export function record(sec) {
  if (reduced) return;
  const pieces = [...sec.querySelectorAll('.rcd, .rec')];
  pieces.forEach((p) => p.classList.add('is-set'));
  const io = new IntersectionObserver((seen) => {
    for (const e of seen) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -18% 0px', threshold: 0.12 });
  pieces.forEach((p) => io.observe(p));
}

/* ---- who it is for: three doors, one open ---- */
export function who(sec) {
  const doors = [...sec.querySelectorAll('[data-door]')];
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
