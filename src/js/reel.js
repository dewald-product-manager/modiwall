/* One wall, photographed from the same spot over the years: each photograph dissolves into the next as the section is
   scrolled through. */
import { page, scene as onScreen, follow, clamp, span, glide, ready } from './frame.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function years(sec) {
  const shots = [...sec.querySelectorAll('[data-year]')];
  const marks = [...sec.querySelectorAll('[data-year-at]')];
  const said = [...sec.querySelectorAll('[data-year-say]')];
  const line = sec.querySelector('.years__m');
  const n = shots.length;
  sec.classList.add('is-live');
  ready(sec);
  const key = shots.map(() => '');
  let now = -1;
  const tell = (i) => {
    if (i === now) return;
    now = i;
    said.forEach((s, k) => s.classList.toggle('on', k === i));
    marks.forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  };
  marks.forEach((b, k) => b.addEventListener('click', () => {
    const r = sec.getBoundingClientRect();
    scrollTo({ top: r.top + scrollY + (k / (n - 0.6)) * (r.height - innerHeight), behavior: reduced ? 'instant' : 'smooth' });
  }));
  tell(0);
  const cur = { x: -1, v: 0 };
  onScreen(sec, (dt, t, top, h) => {
    const to = clamp(-top / Math.max(1, h - page.h));
    if (cur.x < 0) cur.x = to;
    const at = Math.min(n - 1, follow(cur, to, dt, reduced ? 1 : glide) * (n - 0.6)); // the last year is held a while
    // one long dissolve into each year, never a cut, while the frame is drawn slowly and evenly closer the whole way
    const z = `scale(${(1.06 - 0.06 * (at / (n - 1))).toFixed(4)})`;
    for (let k = 0; k < n; k++) {
      const on = k === 0 ? 1 : span(at, k - 0.7, k - 0.05);
      const gone = k < n - 1 ? span(at, k + 0.95, k + 1) : 0; // covered, so not drawn
      // the year about to come is kept ready beneath, unseen; the rest are put away
      const away = gone >= 1 || k - at > 1.4;
      const q = away ? 'away' : `${on.toFixed(4)} ${z}`;
      if (key[k] === q) continue;
      key[k] = q;
      shots[k].style.visibility = away ? 'hidden' : '';
      if (away) continue;
      shots[k].style.opacity = on.toFixed(4);
      shots[k].style.transform = z;
    }
    if (line) line.style.setProperty('--p', (at / (n - 1)).toFixed(4));
    tell(Math.min(n - 1, Math.max(0, Math.floor(at + 0.15))));
  });
}
