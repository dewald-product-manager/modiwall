/* The size of the wall, as an architect would draw it: to scale, beside a person, with its measure written on it.
   What fills it is a photograph of one of our own walls. */
import { follow } from './frame.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createElevation(host) {
  const canvas = host.querySelector('[data-el-wall]');
  const photo = host.querySelector('[data-el-photo]');
  const sum = host.parentElement.querySelector('.com__sum');
  const tank = host.querySelector('[data-el-tank]');
  const person = host.querySelector('[data-el-person]');
  const dimW = host.querySelector('[data-el-w]');
  const dimH = host.querySelector('[data-el-h]');
  const grip = host.querySelector('[data-grip]');
  const floor = host.querySelector('[data-el-floor]');
  const plug = host.querySelector('[data-el-plug]');
  const foot = host.querySelector('[data-el-foot]');
  const ctx = canvas.getContext('2d');
  const want = { w: 3, h: 2.5 };
  const now = { w: { x: 3, v: 0 }, h: { x: 2.5, v: 0 }, s: { x: 0, v: 0 } };
  let W = 1;
  let H = 1;
  let s = 100; // px to a metre
  let cx = 0;
  let fy = 0;
  let head = 44; // what the drawing keeps clear above it: the summary, where there is one, and the measure across the top
  let beside = 40; // and to its right: the measure up the side
  let raf = 0;
  let then = 0;
  let scratch = null;
  const seam = (w, h) => {
    scratch ??= document.createElement('canvas');
    if (scratch.width < w) scratch.width = Math.ceil(w);
    if (scratch.height !== h) scratch.height = h;
    return scratch;
  };
  const text = (v) => `${(Math.round(v * 10) / 10).toString()} m`;
  const fit = () => {
    const r = host.getBoundingClientRect();
    W = r.width;
    H = r.height;
    const inside = innerWidth <= 1000; // on phones the height is written on the wall itself
    beside = inside ? 40 : 108;
    head = inside || !sum?.offsetHeight ? 44 : sum.offsetTop + sum.offsetHeight + 82;
    // the photo is only ever drawn into the wall, so it is fetched no larger than the wall can be drawn
    if (!photo.getAttribute('src') && photo.dataset.src && W > 1) {
      const need = W * Math.min(devicePixelRatio || 1, 2) * 0.9;
      photo.src = photo.dataset.src.replace('{w}', need > 1100 ? 2048 : 1440); // the planted part is under two thirds of the photograph
    }
    go();
  };
  function draw(dt) {
    if (W < 2) return false;
    const narrow = W < 620;
    const phone = beside === 40;
    cx = W * (phone ? 0.56 : narrow ? 0.5 : 0.57);
    fy = H * (narrow ? 0.80 : 0.75); // on a desk, room under the floor line for the size and the plants it holds
    // as large as it can be with the person whole on the left, the measure whole on the right and the top clear
    const to = Math.min((cx - 10) / (want.w / 2 + 1.25), (W - beside - cx) / (want.w / 2), (fy - head) / Math.max(want.h + 0.2, 1.9), (H * (narrow ? 0.66 : 0.62)) / (Math.max(want.h, 2) + 0.25), narrow ? Infinity : (W * 0.86) / (want.w + 2.6));
    if (reduced || !now.s.x) {
      now.w.x = want.w;
      now.h.x = want.h;
      now.s.x = to;
    }
    follow(now.w, want.w, dt, 190);
    follow(now.h, want.h, dt, 190);
    s = follow(now.s, to, dt, 420);
    const w = now.w.x * s;
    const h = now.h.x * s;
    const left = cx - w / 2;
    const top = fy - h - 0.2 * s;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = Math.max(2, Math.round(w * dpr));
    const ch = Math.max(2, Math.round(h * dpr));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    canvas.style.width = `${w.toFixed(1)}px`;
    canvas.style.height = `${h.toFixed(1)}px`;
    canvas.style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0)`;
    tank.style.transform = `translate3d(${(left - 0.02 * s).toFixed(1)}px,${(fy - 0.21 * s).toFixed(1)}px,0)`; // the reservoir, as wide as the wall
    tank.style.width = `${(w + 0.04 * s).toFixed(1)}px`;
    tank.style.height = `${(0.21 * s).toFixed(1)}px`;
    host.classList.add('is-drawn');
    if (photo.complete && photo.naturalWidth) {
      host.classList.add('is-grown');
      // the planted face of one of our walls, drawn at its true size, so the leaves keep their scale
      // beside the person. A wider wall is made of metre-wide strips, each taken from a different part of the photograph,
      // as the planting runs in blocks on a real wall; a taller one draws it larger
      const sx = photo.naturalWidth * 0.29, sy = photo.naturalHeight * 0.16;
      const sw = photo.naturalWidth * 0.5, sh = photo.naturalHeight * 0.665;
      const k = Math.max((s * dpr * 1.62) / sw, ch / sh); // the crop is about 1.6 m of planting across
      const strip = s * dpr; // a metre
      const across = [0.5, 0.95, 0.25, 0.75, 0.4, 0.85, 0.6];
      const down = [0.6, 0.1, 0.9, 0.35, 0.75, 0, 0.5];
      const n = Math.max(1, Math.ceil(cw / strip - 0.001));
      ctx.imageSmoothingQuality = 'high';
      for (let j = 0; j < n; j++) {
        const dx = n === 1 ? 0 : Math.round((j * cw) / n);
        const dw = n === 1 ? cw : Math.round(((j + 1) * cw) / n) - dx;
        const uw = Math.min(sw, dw / k), uh = Math.min(sh, ch / k);
        const ux = sx + (sw - uw) * (n === 1 ? 0.5 : across[j % 7]);
        const uy = sy + (sh - uh) * (n === 1 ? 0.7 : down[j % 7]);
        if (!j) { ctx.drawImage(photo, ux, uy, uw, uh, dx, 0, dw, ch); continue; }
        // each strip after the first fades in over the one before, so no hard seam shows
        const o = Math.min(Math.round(strip * 0.12), dx), uo = o / k;
        const t = seam(dw + o, ch);
        const tc = t.getContext('2d');
        tc.globalCompositeOperation = 'source-over';
        tc.clearRect(0, 0, t.width, t.height);
        tc.drawImage(photo, Math.max(sx, ux - uo), uy, uw + uo, uh, 0, 0, dw + o, ch);
        const fade = tc.createLinearGradient(0, 0, o, 0);
        fade.addColorStop(0, 'rgba(0,0,0,0)');
        fade.addColorStop(1, 'rgba(0,0,0,1)');
        tc.globalCompositeOperation = 'destination-in';
        tc.fillStyle = fade;
        tc.fillRect(0, 0, dw + o, ch); // the whole strip: outside the fill, this mode would clear it
        ctx.drawImage(t, 0, 0, dw + o, ch, dx - o, 0, dw + o, ch);
      }
      // shade where the leaves meet the reservoir, and a breath of it at the top, so it reads as planting and not a print
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, 'rgba(4, 17, 12, .26)');
      g.addColorStop(0.1, 'rgba(4, 17, 12, 0)');
      g.addColorStop(0.84, 'rgba(4, 17, 12, 0)');
      g.addColorStop(1, 'rgba(4, 17, 12, .42)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    }
    person.style.transform = `translate3d(${(left - 0.95 * s).toFixed(1)}px,${fy.toFixed(1)}px,0) scale(${(s / 100).toFixed(4)})`;
    floor.style.transform = `translate3d(0,${fy.toFixed(1)}px,0)`;
    // the timer, plugged in on the wall beside the reservoir, its cable running down into the tank
    plug.style.transform = `translate3d(${(left - 0.3 * s).toFixed(1)}px,${(fy - 0.5 * s).toFixed(1)}px,0) scale(${(s / 100).toFixed(4)})`;
    foot.style.transform = `translate3d(${left.toFixed(1)}px,${(fy + 18).toFixed(1)}px,0)`;
    foot.style.width = `${w.toFixed(1)}px`;
    dimW.style.transform = `translate3d(${left.toFixed(1)}px,${(top - 34).toFixed(1)}px,0)`;
    dimW.style.width = `${w.toFixed(1)}px`;
    dimH.style.transform = `translate3d(${(left + w + 34).toFixed(1)}px,${top.toFixed(1)}px,0)`;
    dimH.style.height = `${h.toFixed(1)}px`;
    grip.style.transform = `translate3d(${(left + w).toFixed(1)}px,${top.toFixed(1)}px,0)`;
    return Math.abs(now.w.x - want.w) + Math.abs(now.h.x - want.h) + Math.abs(s - to) / 100 > 0.003;
  }
  const loop = (t) => {
    const dt = Math.min(60, t - then || 16);
    then = t;
    raf = draw(dt) ? requestAnimationFrame(loop) : 0;
  };
  function go() {
    if (raf) return;
    then = 0;
    raf = requestAnimationFrame(loop);
  }
  photo.addEventListener('load', () => {
    go();
  });
  new ResizeObserver(fit).observe(host);
  fit();
  return {
    grip,
    size(w, h) {
      want.w = w;
      want.h = h;
      dimW.firstElementChild.textContent = text(w);
      dimH.firstElementChild.textContent = text(h);
      go();
    },
    /* a point in the window, as the size of a wall whose corner is there */
    metres(x, y) {
      const r = host.getBoundingClientRect();
      return [(2 * (x - r.left - cx)) / s, (fy - 0.16 * s - (y - r.top)) / s];
    },
  };
}
