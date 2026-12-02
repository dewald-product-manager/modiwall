/* The wall cut through the middle of a channel, drawn as a section: the building, two panels, the grid, the wicks, the
   feed at the head and the reservoir at the foot. No plants and no vessels, only the parts and the water. The page goes
   down the drawing with the water, from the feed to the reservoir, naming each part as it is reached. */
import { page, scene as onScreen, follow, clamp, span, smooth } from './frame.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* the drawing's frame, in its own units: 1 = 100 mm (see the section's maker) */
const Z0 = -1.0;
const Z1 = 1.85;
const Y0 = -6.75;
const Y1 = 6.05;
const STOPS = [5.2, 3.1, 0.2, -1.6, -5.6]; // the height looked at, for each thing said

export async function initCut(sec) {
  const draw = sec.querySelector('[data-cut-draw]');
  const svg = draw.querySelector('svg');
  const flow = svg.querySelector('.sect__flow');
  const beats = [...sec.querySelectorAll('[data-cut-say]')];
  const marks = [...sec.querySelectorAll('[data-cut-at]')];
  const pins = [...sec.querySelectorAll('[data-cut-pin]')].map((el) => ({ el, y: Number(el.dataset.y), z: Number(el.dataset.z), a: Number(el.dataset.from), b: Number(el.dataset.to) }));
  let now = -1;
  const show = (p) => {
    const h = page.h;
    const tall = page.w < 820;
    const dh = draw.offsetHeight;
    const dw = draw.offsetWidth;
    const n = STOPS.length;
    const k = clamp(p * n - 0.5, 0, n - 1);
    const i = Math.min(n - 2, Math.floor(k));
    const look = STOPS[i] + (STOPS[i + 1] - STOPS[i]) * smooth(clamp((k - i - 0.14) / 0.72));
    const at = ((Y1 - look) / (Y1 - Y0)) * dh;
    // on a phone, the middle of the space above the words; and the foot of the drawing may rise clear of them
    const y0 = Math.min(0, Math.max(h - dh - (tall ? h * 0.3 : 0), h * (tall ? 0.38 : 0.5) - at));
    draw.style.transform = `translate3d(0,${y0.toFixed(1)}px,0)`;
    // the water has come as far as the eye has
    const front = clamp(span(p, 0.02, 0.08) * 0.08 + ((Y1 - look) / (Y1 - Y0)) * 1.02 + (p > 0.85 ? 0.2 : 0));
    flow.style.strokeDashoffset = (1 - front).toFixed(4);
    const b = Math.min(n - 1, Math.round(k));
    if (b !== now) {
      now = b;
      beats.forEach((e, j) => e.classList.toggle('on', j === b));
      marks.forEach((e, j) => (j === b ? e.setAttribute('aria-current', 'step') : e.removeAttribute('aria-current')));
      // on a narrow screen the row of names runs on past the edge: the one you are at is brought into it
      const row = marks[b]?.closest('ol');
      if (row && row.scrollWidth > row.clientWidth + 1) {
        const li = marks[b].parentElement;
        row.scrollTo({ left: Math.max(0, li.offsetLeft - (row.clientWidth - li.offsetWidth) / 2), behavior: reduced ? 'instant' : 'smooth' });
      }
    }
    const x0 = draw.offsetLeft;
    for (const q of pins) {
      const on = span(p, q.a, q.a + 0.04) * (1 - span(p, q.b, q.b + 0.04));
      q.el.style.opacity = on.toFixed(3);
      q.el.style.visibility = on > 0.01 ? 'visible' : 'hidden';
      const x = x0 + ((q.z - Z0) / (Z1 - Z0)) * dw;
      const y = y0 + ((Y1 - q.y) / (Y1 - Y0)) * dh;
      q.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
  };
  marks.forEach((m, j) => m.addEventListener('click', () => {
    const r = sec.getBoundingClientRect();
    scrollTo({ top: r.top + scrollY + ((j + 0.5) / STOPS.length) * (r.height - innerHeight), behavior: reduced ? 'instant' : 'smooth' });
  }));
  sec.classList.add('is-ready');
  if (reduced) {
    const still = () => {
      const r = sec.getBoundingClientRect();
      show(clamp(-r.top / Math.max(1, r.height - innerHeight)));
    };
    still();
    addEventListener('scroll', still, { passive: true });
    new ResizeObserver(still).observe(draw);
    return;
  }
  const cur = { x: -1, v: 0 };
  onScreen(sec, (dt, t, top, h) => {
    const to = clamp(-top / Math.max(1, h - page.h));
    if (cur.x < 0) cur.x = to;
    show(follow(cur, to, dt, 220));
  });
}
