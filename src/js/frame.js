/* One heartbeat for every moving thing on the page. Each frame: the page scrolls, positions are read once, every scene
   on screen draws. Nothing else asks the browser to lay the page out while it is moving; and when nothing moves, it
   rests, and the machine with it. */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;

/* a modest machine, or a visitor saving data: fewer pixels from the start, and the browser's own scrolling */
const nav = navigator;
export const weak = (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 4 || !!nav.connection?.saveData;
export const page = { y: scrollY, w: innerWidth, h: innerHeight, v: 0, sharp: weak ? 0.75 : 1, hz: 60, busy: false, still: false, slow: false, cap: weak ? 1 : 1.5 };
if (weak) root.classList.add('is-weak');
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/* starts and ends with no speed and no jolt */
export const smooth = (v) => v * v * v * (v * (v * 6 - 15) + 10);
export const span = (p, a, b) => smooth(clamp((p - a) / (b - a)));
/* a follow that has weight: it gathers speed, and arrives without overshoot. lag is in milliseconds */
export function follow(s, to, dt, lag) {
  const w = 2 / lag;
  const d = s.x - to;
  const n = (s.v + w * d) * dt;
  const e = Math.exp(-w * dt);
  s.x = to + (d + n) * e;
  s.v = (s.v - w * n) * e;
  if (Math.abs(s.x - to) < 1e-5 && Math.abs(s.v) < 1e-7) {
    s.x = to;
    s.v = 0;
  }
  return s.x;
}

/* how long the scenes take to come to rest behind the page: a thumb lets go in jolts, so on a phone they glide longer */
export const glide = fine ? 230 : 290;

/* the photographs of a scene are fetched and made ready while it is still a screen or two away, so that none has to be
   opened in the middle of a movement */
export function ready(el, near = 1.5) {
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    [...el.querySelectorAll('img')].reduce((p, im) => p.then(() => { im.loading = 'eager'; return im.decode(); }).catch(() => {}), Promise.resolve());
  }, { rootMargin: `${near * 100}% 0px` });
  io.observe(el);
}

/* where things sit on the page, measured only when the page changes shape */
const boxes = new Map();
const SETTLE = 1700; // how long after the last hand, wheel or key everything has come to rest
let stale = false;
let until = 0;
let end = 0; // the furthest the page scrolls
function measure(el, b) {
  const r = el.getBoundingClientRect();
  b.top = r.top + scrollY;
  b.left = r.left;
  b.width = r.width;
  b.height = r.height;
}
export function box(el) {
  let b = boxes.get(el);
  if (!b) {
    b = {};
    boxes.set(el, b);
    measure(el, b);
  }
  return b;
}
const changed = () => {
  stale = true;
  until = performance.now() + SETTLE;
  wake();
};
new ResizeObserver(changed).observe(document.body);
addEventListener('resize', changed);

const scenes = new Set();
let raf = 0;
let then = 0;
/* draws while `el` is on screen: fn(dt, t, how far el's top is below the top of the window, its height). A scene whose
   fn returns true is moving of itself (water, leaves, a page being printed) and is given the next frame; the rest are
   drawn while something is being moved, and for as long after as they need to settle */
export function scene(el, fn) {
  const s = { el, fn, on: false };
  box(el);
  scenes.add(s);
  new IntersectionObserver((es) => {
    s.on = es[es.length - 1].isIntersecting;
    if (s.on) stir();
  }).observe(el);
}
export function wake() {
  if (!raf) raf = requestAnimationFrame(beat);
}
function stir() {
  until = performance.now() + SETTLE;
  for (const s of scenes) if (s.on) return wake();
}
for (const k of ['scroll', 'pointermove', 'pointerdown', 'pointerup', 'touchmove', 'keydown']) addEventListener(k, stir, { passive: true });

/* ---- a mouse's wheel moves the page with weight; a trackpad is smooth of itself and is left to the browser ---- */
const wheel = { x: scrollY, v: 0 };
let goal = null;
let held = false;
/* the wheel is held still (and its glide dropped) while the page is carried somewhere under a veil */
export function hush(on) { held = on; goal = null; }
if (!reduced && !weak) { // a finger never sends a wheel, so a phone is not touched by this
  let at = 0;
  let pad = false; // this run of the wheel is a trackpad's: its steps are fine, never whole notches
  let over = null; // what the pointer was last over, and the panes round it that scroll by themselves
  let panes = [];
  addEventListener('wheel', (e) => {
    if (e.timeStamp - at > 180) pad = false;
    at = e.timeStamp;
    if (e.deltaMode === 0 && e.wheelDeltaY && e.wheelDeltaY % 120) pad = true;
    if (pad && !held) { goal = null; return; }
    if (page.slow && goal === null) return; // a machine that cannot keep up scrolls the browser's own way
    if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (held) return e.preventDefault();
    if (e.target.closest('dialog[open], textarea, select, .menu, [data-native-scroll]')) return;
    // a pane of its own under the pointer (the quote form's column) scrolls itself while it still can
    if (e.target !== over) {
      over = e.target;
      panes = [];
      for (let n = over; n && n !== document.body && n !== root; n = n.parentElement) if (/auto|scroll/.test(getComputedStyle(n).overflowY)) panes.push(n);
    }
    for (const n of panes) if (e.deltaY > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0) { goal = null; return; }
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
    if (goal === null) {
      wheel.x = goal = scrollY;
      wheel.v = 0;
    }
    goal = clamp(goal + e.deltaY * unit, 0, end ||= root.scrollHeight - innerHeight);
    wake();
  }, { passive: false });
  // anything else that scrolls (keyboard, scrollbar, anchors) takes over at once
  for (const k of ['keydown', 'pointerdown']) addEventListener(k, () => { goal = null; });
}

/* ---- resolution follows the machine: lowered only if frames are late, and only if that helps ---- */
const times = [];
let trial = 0;
let fixed = false;
function watch(dt) {
  if (dt > 400) return; // a pause (a tab put away), not a slow frame
  times.push(dt);
  if (times.length < 40) return;
  const d = times.splice(0).sort((a, b) => a - b);
  const mid = d[20];
  // still slow at the fewest pixels: the scenes stop following the hand and the wind, and draw only what changes
  if (mid > 30 && (page.sharp <= 0.5 || fixed) && !page.slow) {
    page.slow = true;
    root.classList.add('is-slow');
  }
  page.hz = Math.min(240, 1000 / Math.max(4, d[7]));
  if (fixed) return;
  if (trial) {
    if (mid > trial * 0.93) {
      page.sharp = Math.min(1, page.sharp / 0.84); // fewer pixels changed nothing, so keep them
      fixed = true;
    }
    trial = 0;
  } else if (mid > 19 && page.sharp > 0.5) {
    trial = mid;
    page.sharp = Math.max(0.5, page.sharp * (mid > 40 ? 0.6 : 0.8));
  }
}

/* heavy preparation waits for a pause in the scrolling, unless `el` is about to be seen */
export function quiet(el, near = 1) {
  return new Promise((done) => {
    let y = scrollY;
    let still = 0;
    const look = () => {
      still = Math.abs(scrollY - y) < 1 ? still + 60 : 0;
      y = scrollY;
      const b = box(el);
      if (still >= 180 || (b.top - y < page.h * (1 + near) && b.top + b.height - y > -page.h * near)) done();
      else setTimeout(look, 60);
    };
    look();
  });
}

function beat(t) {
  raf = 0;
  const real = then ? t - then : 16;
  const dt = Math.min(50, Math.max(1, real));
  then = t;
  if (goal !== null) {
    follow(wheel, goal, dt, 175);
    if (Math.abs(wheel.x - goal) < 0.35 && Math.abs(wheel.v) < 0.02) wheel.x = goal;
    scrollTo({ top: wheel.x, behavior: 'instant' });
    if (wheel.x === goal) goal = null;
  }
  const y = page.y = scrollY;
  if (stale) {
    stale = false;
    page.w = innerWidth;
    page.h = innerHeight;
    end = root.scrollHeight - innerHeight;
    boxes.forEach((b, el) => measure(el, b));
  }
  page.still = goal === null && t > until;
  let on = goal !== null;
  let more = on;
  for (const s of scenes) {
    if (!s.on) continue;
    on = true;
    const b = boxes.get(s.el);
    if (s.fn(dt, t, b.top - y, b.height) === true) more = true;
  }
  page.busy = more || (on && !page.still);
  if (page.busy) {
    watch(real);
    wake();
  } else then = 0;
}
