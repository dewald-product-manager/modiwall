/* On a phone a row of things is swiped through, side to side: the browser's own scroll and snap, so it carries and
   settles as a finger expects. Beneath it, where you are (01 / 12 on a fine line) with an arrow back and an arrow on, and
   once on a page, a quiet word that it can be swiped. A row of years (data-swipe="years") is taller than the screen, so its
   line stands above it instead and stays there as the year is read: every year by name, filling to the one on show. Where the row asks for it, each picture drifts a little inside its frame as it passes.
   A row may also stand two deep (data-swipe="grid"); there the count says how many have been seen. */
import { clamp } from './frame.js';
import { html } from './html.js';
import { hold, step, stops } from './hold.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const narrow = matchMedia('(max-width: 800px)');
let told = false; // the word is said under the first row on a page, and not again

export function swipe(row, items, drift = true, label = 'Swipe') {
  const grid = row.dataset.swipe === 'grid';
  const pad = (v) => String(v).padStart(2, '0');
  const bar = document.createElement('div');
  bar.className = told ? 'swipe used' : 'swipe';
  told = true;
  const ico = (d) => `<svg class="ico" viewBox="0 0 256 256" aria-hidden="true"><path d="${d}"/></svg>`;
  bar.innerHTML = html(`<span class="swipe__n" aria-hidden="true">01</span><i class="swipe__l" aria-hidden="true"><i></i></i><span class="swipe__t" aria-hidden="true">${pad(items.length)}</span><span class="swipe__hint" aria-hidden="true">${label}</span><span class="swipe__go"><button type="button" aria-label="Back">${ico('M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z')}</button><button type="button" aria-label="On">${ico('M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z')}</button></span>`);
  const [prev, next] = bar.querySelectorAll('button');
  prev.addEventListener('click', () => step(row, -1));
  next.addEventListener('click', () => step(row, 1));
  row.after(bar);
  hold(row);
  // the years by name, above the row
  let years = [];
  if (row.dataset.swipe === 'years') {
    const rail = document.createElement('div');
    rail.className = 'rail';
    rail.setAttribute('role', 'group');
    rail.setAttribute('aria-label', 'Go to a year');
    years = items.map((it, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = it.querySelector('.jy__y span').textContent;
      b.addEventListener('click', () => row.scrollTo({ left: stops(row)[i], behavior: reduced ? 'instant' : 'smooth' }));
      rail.append(b);
      return b;
    });
    row.before(rail);
    rail.style.setProperty('--n', items.length);
    // it takes a ground of its own only while it is held under the header, with the words passing beneath it
    new IntersectionObserver(([e]) => rail.classList.toggle('is-stuck', e.intersectionRatio < 1 && e.boundingClientRect.top < innerHeight / 2), { rootMargin: `-${(parseFloat(getComputedStyle(rail).top) || 0) + 2}px 0px 0px 0px`, threshold: [0, 1] }).observe(rail);
  }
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
    prev.disabled = left < 4;
    next.disabled = left > max - 4;
    if (years.length) years[0].parentNode.style.setProperty('--p', p.toFixed(4));
    if (k !== shown) {
      years.forEach((b, i) => { b.classList.toggle('is-past', i <= k); if (i === k) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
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
  // the row leans a little to the side, once, as it is first seen: there is more that way
  if (!reduced && row.animate) new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return;
    o.disconnect();
    if (narrow.matches && row.scrollLeft < 4 && row.scrollWidth - row.clientWidth > 8) row.animate([{ transform: 'none' }, { transform: 'translate3d(-2.6rem, 0, 0)', offset: 0.42 }, { transform: 'none' }], { duration: 1300, delay: 350, easing: 'cubic-bezier(.45, 0, .2, 1)' });
  }, { rootMargin: '0px 0px -35% 0px' }).observe(row);
  // the word goes once the row has been moved, or after a while on its own
  setTimeout(() => bar.classList.add('used'), 9000);
}
