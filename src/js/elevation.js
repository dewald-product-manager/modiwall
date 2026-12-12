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
      photo.src = photo.dataset.src.replace('{w}', [480, 960, 1440].find((x) => x >= need) ?? 2048);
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
      // a little closer than the frame, so no edge of the room in the photograph shows at the wall's sides
      const k = Math.max(cw / photo.naturalWidth, ch / photo.naturalHeight) * 1.12;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(photo, (cw - photo.naturalWidth * k) / 2, (ch - photo.naturalHeight * k) * 0.45, photo.naturalWidth * k, photo.naturalHeight * k);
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
