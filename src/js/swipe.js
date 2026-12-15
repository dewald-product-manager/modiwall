/* On a phone a row of things is swiped through, side to side: the browser's own scroll and snap, so it carries and
   settles as a finger expects. Beneath it, where you are (01 / 12 on a fine line), and once on a page, a quiet word that
   it can be swiped. Where the row asks for it, each picture drifts a little inside its frame as it passes.
   A row may also stand two deep (data-swipe="grid"); there the count says how many have been seen. */
import { clamp } from './frame.js';
import { html } from './html.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const narrow = matchMedia('(max-width: 800px)');
let told = false; // the word is said under the first row on a page, and not again

export function swipe(row, items, drift = true, label = 'Swipe') {
  const grid = row.dataset.swipe === 'grid';
  const pad = (v) => String(v).padStart(2, '0');
  const bar = document.createElement('div');
  bar.className = told ? 'swipe used' : 'swipe';
  told = true;
  bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = html(`<span class="swipe__n">01</span><i class="swipe__l"><i></i></i><span class="swipe__t">${pad(items.length)}</span><span class="swipe__hint">${label}<svg class="ico" viewBox="0 0 256 256"><path d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z"/></svg></span>`);
  row.after(bar);
  const num = bar.querySelector('.swipe__n');
  const all = bar.querySelector('.swipe__t');
  const fill = bar.querySelector('.swipe__l i');
  let live = items; // those on show: a choice above the row may put some away
  let shown = -1;
  let raf = 0;
  const pics = drift && !reduced ? items.map((it) => it.querySelector('picture, img')) : [];
  // the pictures on show and the next few are fetched before the hand reaches them
  const ahead = (k) => live.slice(k, k + (grid ? 8 : 3)).forEach((it) => it.querySelectorAll('img[loading=lazy]').forEach((im) => { im.loading = 'eager'; }));
  new IntersectionObserver(([e], o) => { if (e.isIntersecting && narrow.matches) { o.disconnect(); ahead(0); } }, { rootMargin: '60% 0px' }).observe(row);
  // where each one sits in the row: measured when the row changes shape, never while it is being swiped
  let max = 1;
  let wide = 1;
  let mids = [];
  const measure = () => {
    if (!narrow.matches) return;
    live = items.filter((it) => !it.hidden);
    wide = Math.max(1, row.clientWidth);
    const over = row.scrollWidth - wide;
    max = Math.max(1, over);
    const from = row.getBoundingClientRect().left - row.scrollLeft;
    mids = live.map((it) => { const r = it.getBoundingClientRect(); return r.left - from + r.width / 2; });
    all.textContent = pad(live.length);
    bar.classList.toggle('is-whole', over < 8);
  };
  const paint = () => {
    raf = 0;
    if (!narrow.matches) return;
    const n = Math.max(1, live.length);
    const left = row.scrollLeft;
    const p = clamp(left / max);
    const k = grid ? Math.max(0, (p > 0.99 ? n : mids.filter((m) => m < left + wide).length) - 1) : Math.round(p * (n - 1));
    fill.style.transform = `scaleX(${(grid ? (k + 1) / n : (1 + p * (n - 1)) / n).toFixed(4)})`;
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
  // when some are put away or brought back, the row goes to its start and counts again
  new MutationObserver((seen) => {
    if (!narrow.matches || !seen.some((m) => items.includes(m.target))) return;
    row.scrollTo({ left: 0, behavior: 'instant' });
    reset();
    ahead(0);
  }).observe(row, { attributes: true, attributeFilter: ['hidden'], subtree: true });
  // the word goes once the row has been moved, or after a while on its own
  setTimeout(() => bar.classList.add('used'), 9000);
}
