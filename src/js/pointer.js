/* The pointer: a fine point that is always exactly where the hand is, and a hairline ring that follows. The ring opens
   over anything that can be pressed, closes when it is, and holds one word over a picture. Over the journal it becomes what
   the hand would do: turn a page, go back to the contents, follow a line, take the ribbon. */
export function initPointer() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dot = document.createElement('div');
  const ring = document.createElement('div');
  const line = document.createElement('i');
  const word = document.createElement('b');
  dot.className = 'pt';
  ring.className = 'pt-ring';
  const shapes = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  shapes.setAttribute('viewBox', '0 0 256 256');
  shapes.setAttribute('class', 'ico');
  const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  shapes.append(glyph);
  ring.append(line, shapes, word);
  for (const n of [dot, ring]) {
    n.setAttribute('aria-hidden', 'true');
    document.body.append(n);
  }
  const GLYPH = { next: 'M181.66,133.66l-80,80A8,8,0,0,1,88,208V48a8,8,0,0,1,13.66-5.66l80,80A8,8,0,0,1,181.66,133.66Z', back: 'M168,48V208a8,8,0,0,1-13.66,5.66l-80-80a8,8,0,0,1,0-11.32l80-80A8,8,0,0,1,168,48Z', list: 'M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z', ribbon: 'M184,32H72A16,16,0,0,0,56,48V224a8,8,0,0,0,12.24,6.78L128,193.43l59.77,37.35A8,8,0,0,0,200,224V48A16,16,0,0,0,184,32Z', line: '' };  // Phosphor, fill
  let lag = 70;
  let tx = -100;
  let ty = -100;
  let x = tx;
  let y = ty;
  let raf = 0;
  let then = 0;
  let seen = false;
  const run = (t) => {
    const k = 1 - Math.exp(-Math.min(50, t - then || 16) / lag);
    then = t;
    x += (tx - x) * k;
    y += (ty - y) * k;
    ring.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.08 ? requestAnimationFrame(run) : 0;
  };
  const state = (s) => {
    if (ring.dataset.s === s) return;
    ring.dataset.s = s;
    dot.dataset.s = s;
  };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    tx = e.clientX;
    ty = e.clientY;
    if (!seen) {
      seen = true;
      x = tx;
      y = ty;
      document.documentElement.classList.add('has-pt');
    }
    dot.style.transform = `translate3d(${tx}px,${ty}px,0)`;
    const t = e.target;
    const named = t.closest?.('[data-cursor]');
    if (t.closest?.('dialog[open], input:not([type=radio],[type=checkbox],[type=range],[type=file]), textarea, select')) state('away');
    else if (named?.dataset.kind && !t.closest('button, a')) {
      const k = named.dataset.kind;
      lag = 26;
      if (k in GLYPH) glyph.setAttribute('d', GLYPH[k]);
      word.textContent = named.dataset.cursor ?? '';
      state(k);
    } else if (named && !t.closest('button')) {
      lag = 70;
      word.textContent = named.dataset.cursor;
      state('word');
    } else {
      lag = 70;
      state(t.closest?.('a, button, label, summary, [role=button], input[type=range]') ? 'open' : '');
    }
    if (!raf) {
      then = 0;
      raf = requestAnimationFrame(run);
    }
  }, { passive: true });
  addEventListener('pointerdown', () => ring.classList.add('down'), { passive: true });
  addEventListener('pointerup', () => ring.classList.remove('down'), { passive: true });
  document.addEventListener('pointerleave', () => state('away'));
}
