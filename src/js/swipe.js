/* On a phone a row of things is swiped through, side to side: the browser's own scroll and snap, so it carries and
   settles as a finger expects. Beneath it, where you are (01 / 12 on a fine line), and once, a quiet word that it can be
   swiped. Where the row asks for it, each picture drifts a little inside its frame as it passes. */
import { clamp } from './frame.js';
import { html } from './html.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const narrow = matchMedia('(max-width: 800px)');

export function swipe(row, items, drift = true, label = 'Swipe') {
  const n = items.length;
  const pad = (v) => String(v).padStart(2, '0');
  const bar = document.createElement('div');
  bar.className = 'swipe';
  bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = html(`<span class="swipe__n">01</span><i class="swipe__l"><i></i></i><span class="swipe__t">${pad(n)}</span><span class="swipe__hint">${label}<svg class="ico" viewBox="0 0 256 256"><path d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z"/></svg></span>`);
  row.after(bar);
  const num = bar.querySelector('.swipe__n');
  const fill = bar.querySelector('.swipe__l i');
  let shown = -1;
  let raf = 0;
  const pics = drift && !reduced ? items.map((it) => it.querySelector('picture, img')) : [];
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
    const mid = left + wide / 2;
    pics.forEach((pic, i) => {
      const off = (mids[i] - mid) / wide;
      if (Math.abs(off) > 1.4 || !pic) return;
      pic.style.transform = `translate3d(${(off * -7).toFixed(2)}%,0,0) scale(1.14)`;
    });
  };
  row.addEventListener('scroll', () => { raf ||= requestAnimationFrame(paint); }, { passive: true });
  const reset = () => {
    if (!narrow.matches) pics.forEach((pic) => pic && (pic.style.transform = ''));
    measure();
    paint();
  };
  narrow.addEventListener('change', reset);
  new ResizeObserver(reset).observe(row);
  // the word goes once the row has been moved, or after a while on its own
  setTimeout(() => bar.classList.add('used'), 9000);
}
