/* A row that a finger swipes, taken hold of with a mouse as well: a browser scrolls for a finger and never for a drag, so in a
   narrow window on a computer the row would not move. It follows the hand, and settles on the next as a swipe does. */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 800px)');

/* where each thing in the row would come to rest */
export const stops = (row) => {
  const max = row.scrollWidth - row.clientWidth;
  const from = row.getBoundingClientRect().left - row.scrollLeft + (parseFloat(getComputedStyle(row).scrollPaddingLeft) || 0);
  return [...row.children].filter((c) => !c.hidden && c.offsetWidth).map((c) => Math.min(max, Math.max(0, c.getBoundingClientRect().left - from)));
};

/* on or back by as many as fit on the screen, for the arrows beneath a row: a tap does all that a swipe does */
export const step = (row, d) => {
  const at = row.scrollLeft;
  const far = row.clientWidth * 0.9;
  const s = stops(row);
  const to = d > 0 ? Math.max(0, ...s.filter((x) => x > at + 4 && x <= at + far)) : Math.min(...s.filter((x) => x < at - 4 && x >= at - far), at);
  row.scrollTo({ left: to || (d > 0 ? at : 0), behavior: reduced ? 'instant' : 'smooth' });
};

export function hold(row, busy = () => false) {
  let g = null;
  let rest = 0;
  const free = () => { clearTimeout(rest); row.style.scrollSnapType = ''; };
  row.addEventListener('dragstart', (e) => { if (narrow.matches) e.preventDefault(); }); // not the browser's own picture-drag
  row.addEventListener('pointerdown', (e) => {
    g = null;
    if (e.pointerType !== 'mouse') return free();
    if (e.button || !narrow.matches || busy() || row.scrollWidth - row.clientWidth < 8) return;
    g = { x: e.clientX, y: e.clientY, left: row.scrollLeft, on: false, px: e.clientX, pt: e.timeStamp, v: 0 };
  });
  row.addEventListener('pointermove', (e) => {
    if (!g) return;
    const dx = e.clientX - g.x;
    if (!g.on) {
      if (busy() || !(e.buttons & 1)) { g = null; return; }
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return;
      g.on = true;
      clearTimeout(rest);
      row.setPointerCapture(e.pointerId);
      row.classList.add('is-held');
      row.style.scrollSnapType = 'none';
      getSelection()?.removeAllRanges();
    }
    g.v = g.v * 0.5 + ((e.clientX - g.px) / Math.max(1, e.timeStamp - g.pt)) * 0.5;
    g.px = e.clientX;
    g.pt = e.timeStamp;
    row.scrollTo({ left: g.left - dx, behavior: 'instant' });
  });
  const end = (e) => {
    const was = g;
    g = null;
    if (!was?.on) return;
    row.classList.remove('is-held');
    // the click that ends a drag opens nothing
    const no = (c) => { c.preventDefault(); c.stopPropagation(); };
    row.addEventListener('click', no, { capture: true, once: true });
    setTimeout(() => row.removeEventListener('click', no, true), 0);
    // where each would come to rest, and the one this is nearest to; a quick flick, or a fifth of the way, goes on to the next
    const max = row.scrollWidth - row.clientWidth;
    const all = stops(row);
    const near = (x) => all.reduce((b, s) => (Math.abs(s - x) < Math.abs(b - x) ? s : b), all[0] ?? 0);
    const now = row.scrollLeft;
    const began = near(was.left);
    const speed = e.type === 'pointerup' && e.timeStamp - was.pt < 80 ? -was.v : 0;
    let to = near(now);
    const way = Math.sign(now - was.left);
    if (Math.abs(to - began) < 2 && way && speed * way > -0.1 && (speed * way > 0.35 || Math.abs(now - was.left) > row.clientWidth * 0.2)) {
      to = way > 0 ? Math.min(...all.filter((s) => s > began + 2), max) : Math.max(...all.filter((s) => s < began - 2), 0);
    }
    row.scrollTo({ left: to, behavior: reduced ? 'instant' : 'smooth' });
    row.addEventListener('scrollend', free, { once: true });
    rest = setTimeout(free, 900); // where a browser does not say that it has stopped
  };
  row.addEventListener('pointerup', end);
  row.addEventListener('pointercancel', end);
}
