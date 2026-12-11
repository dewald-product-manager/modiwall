/* See it on your wall. The photo is drawn to a canvas in this page and never leaves the device. */
import { frameWall } from './wall.js';
import { picture } from './gl.js';
import { page } from './frame.js';

const STEP = 0.5; // metres per panel
// the reservoir: charcoal steel, standing proud of the panels, white pebbles on a grid over the water
const TANK = { h: 0.3, d: 0.3, over: 0.03 }; // height, depth out from the wall, and how far it runs past the wall each side
const EYE = 1.5; // the eye height the rooms were photographed at
const PLINTH = 0.12; // the stone ledge along the rooms' wall the reservoir stands on
// where the furniture before the wall sits in img/room/{k}-fg.webp, in metres on the wall plane (tools/render/fgmask.py)
const FG = { in: { x: -6.6862, y: 1.5985, w: 13.2022, h: 1.8 }, out: { x: -5.04, y: 0.7345, w: 11.7, h: 0.936 } };

/* CSS matrix3d that maps a w x h box onto four points */
function quadMatrix(w, h, [a, b, c, d]) { // a top left, b top right, c bottom right, d bottom left
  const dx1 = b.x - c.x;
  const dx2 = d.x - c.x;
  const sx = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y;
  const dy2 = d.y - c.y;
  const sy = a.y - b.y + c.y - d.y;
  const den = dx1 * dy2 - dx2 * dy1 || 1e-6;
  const g = (sx * dy2 - dx2 * sy) / den;
  const k = (dx1 * sy - sx * dy1) / den;
  const m = [
    (b.x - a.x + g * b.x) / w, (b.y - a.y + g * b.y) / w, 0, g / w,
    (d.x - a.x + k * d.x) / h, (d.y - a.y + k * d.y) / h, 0, k / h,
    0, 0, 1, 0,
    a.x, a.y, 0, 1,
  ];
  return `matrix3d(${m.map((v) => v.toFixed(7)).join(',')})`;
}

export async function initVisualiser(root) {
  const $ = (s) => root.querySelector(s);
  const stage = $('[data-vis-stage]');
  const photo = $('[data-vis-photo]');
  const plane = $('[data-vis-plane]');
  const wallC = $('[data-vis-wall]');
  const pebC = $('[data-vis-peb]');
  const tankC = $('[data-vis-trough]');
  const fgC = $('[data-vis-fg]');
  const line = $('[data-vis-line]');
  const handles = [...root.querySelectorAll('[data-corner]')];
  const out = $('[data-vis-out]');
  const cta = $('[data-vis-cta]');
  const msg = $('[data-vis-msg]');
  const ctx = photo.getContext('2d', { willReadFrequently: true });
  const state = { cols: 5, rows: 4, style: 0, touched: false, pts: [{ x: 0.3, y: 0.16 }, { x: 0.7, y: 0.16 }, { x: 0.7, y: 0.74 }, { x: 0.3, y: 0.74 }], source: null };
  let frame;
  let box = { w: 1, h: 1 };
  let m = 100;
  let pad = 40;
  let mood = [1, 1, 1];

  try {
    frame = await frameWall(wallC, stage);
  } catch {
    root.classList.add('is-off');
    msg.textContent = 'This browser cannot draw the wall. Send us a photo instead and we will show you.';
    return;
  }

  /* a room, or a terrace, to begin with: rendered bare, and known to the centimetre, so the wall stands in it to scale */
  const F = 14.4;
  const CY = 2.6;
  const D_ROOM = 16; // the rooms' camera, this far from the wall
  const scenes = {};
  const scene = (f) => (scenes[f] ??= picture(new URL(`../img/room/${f}.avif`, import.meta.url).href));
  const fronts = {};
  const front = (k) => (fronts[k] ??= picture(new URL(`../img/room/${k}-fg.webp`, import.meta.url).href).catch(() => null));
  let fg = null;
  let seen = { x: -4.4, y: -1.3, w: 8.8, h: 5 }; // metres of the scene on show
  let place = 'in';
  const view = (b) => {
    const asp = b.w / b.h;
    const w = Math.min(13.6, Math.max(state.cols * STEP + 3.4, (state.rows * STEP + 2.2) * asp, 4.6));
    const h = w / asp;
    return { x: -w / 2, y: Math.max(-4.4, -h * 0.2), w, h };
  };
  const look = () => { seen = view(box); };
  let bg = null;
  // each room is kept in three sizes: the one sent for is the first with a pixel for (nearly) every pixel it will be shown in
  const CUTS = [['-s', 1320], ['-m', 2200], ['', 4400]];
  const fitting = () => {
    const r = stage.getBoundingClientRect();
    const b = { w: r.width || 1, h: r.height || 1 };
    const need = (b.w * Math.min(page.cap, devicePixelRatio || 1) * F) / view(b).w;
    return CUTS.find(([, px]) => px > need * 0.88) ?? CUTS[2];
  };
  async function stand(k) {
    place = k;
    try {
      const [img, f] = await Promise.all([scene(`${k}-0${fitting()[0]}`), front(k)]);
      if (place !== k || state.source) return;
      bg = img;
      fg = f;
      if (state.touched) paint(); // (size() paints the room itself, as long as the wall stands where it was put)
      size();
    } catch { /* the plain wall stays */ }
  }

  function paint() {
    const r = stage.getBoundingClientRect();
    box = { w: r.width, h: r.height };
    const dpr = Math.min(page.cap, devicePixelRatio || 1);
    photo.width = Math.round(r.width * dpr);
    photo.height = Math.round(r.height * dpr);
    const w = photo.width;
    const h = photo.height;
    if (state.source) {
      const s = Math.max(w / state.source.width, h / state.source.height);
      const sw = state.source.width * s;
      const sh = state.source.height * s;
      ctx.drawImage(state.source, (w - sw) / 2, (h - sh) / 2, sw, sh);
    } else if (bg) {
      look();
      const k = bg.width / F;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bg, (seen.x + F / 2) * k, (CY - seen.y - seen.h + F / 2) * k, seen.w * k, seen.h * k, 0, 0, w, h);
    }
    // the furniture in front of the wall, laid back over the wall and its reservoir
    fgC.width = w;
    fgC.height = h;
    const g = FG[place];
    if (!state.source && bg && fg && g) {
      const fc = fgC.getContext('2d');
      fc.imageSmoothingQuality = 'high';
      fc.drawImage(fg, ((g.x - seen.x) / seen.w) * w, ((seen.y + seen.h - g.y) / seen.h) * h, (g.w / seen.w) * w, (g.h / seen.h) * h);
    }
    light();
  }

  /* match the planting to the light in the photo */
  function light() {
    const xs = state.pts.map((p) => p.x);
    const ys = state.pts.map((p) => p.y);
    const x = Math.max(0, Math.min(...xs)) * photo.width;
    const y = Math.max(0, Math.min(...ys)) * photo.height;
    const w = Math.max(2, (Math.min(1, Math.max(...xs)) * photo.width) - x);
    const h = Math.max(2, (Math.min(1, Math.max(...ys)) * photo.height) - y);
    const d = ctx.getImageData(x, y, w, h).data;
    const sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < d.length; i += 4 * 97) {
      sum[0] += d[i];
      sum[1] += d[i + 1];
      sum[2] += d[i + 2];
      n++;
    }
    const avg = sum.map((v) => v / n / 255);
    const l = (avg[0] + avg[1] + avg[2]) / 3;
    const gain = Math.min(1.1, 0.42 + l * 0.9);
    mood = avg.map((v) => gain * (1 + (v / Math.max(0.05, l) - 1) * 0.35));
    evening();
  }

  /* until a corner is moved, the wall keeps its true proportions */
  function centre() {
    if (state.touched) return;
    if (!state.source && bg) { // to scale, standing on its reservoir
      const X = (x) => (x - seen.x) / seen.w;
      const Y = (y) => 1 - (y - seen.y) / seen.h;
      const hw = (state.cols * STEP) / 2;
      const foot = PLINTH + TANK.h;
      state.pts = [{ x: X(-hw), y: Y(foot + state.rows * STEP) }, { x: X(hw), y: Y(foot + state.rows * STEP) }, { x: X(hw), y: Y(foot) }, { x: X(-hw), y: Y(foot) }];
      return;
    }
    const ratio = state.cols / state.rows;
    const w = Math.min(box.w * 0.66, box.h * 0.6 * ratio);
    const hx = w / 2 / box.w;
    const hy = w / ratio / 2 / box.h;
    const cy = 0.45;
    state.pts = [{ x: 0.5 - hx, y: cy - hy }, { x: 0.5 + hx, y: cy - hy }, { x: 0.5 + hx, y: cy + hy }, { x: 0.5 - hx, y: cy + hy }];
  }

  function size() {
    if (!state.source && bg && !state.touched) paint();
    if (!state.source && bg && bg.width < fitting()[1]) stand(place); // the window has grown, or the wall has shrunk: the next size up
    centre();
    const target = Math.min(1000, Math.max(560, box.w * 0.8));
    m = Math.round(Math.min(150, Math.max(70, target / Math.max(state.cols, state.rows))));
    pad = Math.round(m * 0.95);
    wallC.style.width = `${state.cols * m + pad * 2}px`;
    wallC.style.height = `${state.rows * m + pad * 2}px`;
    wallC.style.left = wallC.style.top = `${-pad}px`;
    tank();
    evening();
    frame.set({ cols: state.cols, rows: state.rows, m, pad, style: state.style });
    const area = state.cols * state.rows * STEP * STEP;
    const text = (v) => (v * STEP).toFixed(1);
    out.textContent = `${text(state.cols)} × ${text(state.rows)} m`;
    root.querySelector('[data-vis-area]').textContent = `${area % 1 ? area : area.toFixed(0)} m²`;
    cta.href = `get-a-quote.html?area=${area}`;
    fit();
  }

  /* the reservoir, drawn in the wall's own plane so it takes the wall's perspective. Its front face stands TANK.d out from
     the panels, so it is seen a little larger and lower than the wall's foot; between its lip and the panels lie the
     pebbles on its top, as much of them as the eye height allows. The pebbles lie under the planting, the front face
     before it */
  function tank() {
    const q = m / STEP; // pixels to the metre on the wall plane
    const dist = !state.source && bg ? D_ROOM : 4; // how far off the wall the picture was taken: the room's camera, or a phone's
    const foot = PLINTH + TANK.h;
    const f = dist / (dist - TANK.d); // the front face, nearer, is seen this much larger
    const hw = (state.cols * STEP) / 2 + TANK.over;
    const top = Math.max(0.8, (EYE - foot) * (f - 1) * q); // the top of the front face, below the wall's foot
    const bot = (EYE - foot + TANK.h) * f * q - (EYE - foot) * q;
    const x0 = (state.cols * m) / 2 - hw * f * q;
    const W = hw * 2 * f * q;
    const dpr = Math.min(page.cap, devicePixelRatio || 1);
    const tuck = 0.04 * q; // the bed runs in under the panels' foot
    const rows = state.rows * m;
    const hold = (cv, x, y, w, h) => {
      Object.assign(cv.style, { left: `${x.toFixed(2)}px`, top: `${y.toFixed(2)}px`, width: `${w.toFixed(2)}px`, height: `${h.toFixed(2)}px` });
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      return c;
    };
    // the pebbles: white river stones, each its own size and tone, foreshortened as the top is seen from above
    {
      const h = top + tuck;
      const c = hold(pebC, x0, rows - tuck, W, h);
      c.fillStyle = '#3a3b3a';
      c.fillRect(0, 0, W, h);
      const squash = Math.min(1, top / q / TANK.d); // how much of the top's depth the eye sees
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const bands = 9;
      const per = Math.round((W / q) * 34);
      for (let b = 0; b < bands; b++) {
        const y = tuck + top * ((b + 0.5) / bands); // back to front
        for (let i = 0; i < per; i++) {
          const r = (0.014 + rnd() * 0.012) * q;
          const ry = Math.max(0.5, r * squash * (0.7 + rnd() * 0.35));
          const x = rnd() * W;
          const t = 212 + rnd() * 32;
          const g = c.createRadialGradient(x - r * 0.3, y - ry * 0.5, 0, x, y, r * 1.1);
          g.addColorStop(0, `rgb(${t + 8},${t + 6},${t})`);
          g.addColorStop(1, `rgb(${t - 56},${t - 58},${t - 62})`);
          c.fillStyle = g;
          c.beginPath();
          c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
      // the planting's shade over the back of the bed
      const sh = c.createLinearGradient(0, 0, 0, h);
      sh.addColorStop(0, 'rgba(16,18,16,.85)');
      sh.addColorStop(Math.min(0.95, (tuck + top * 0.3) / h), 'rgba(16,18,16,.3)');
      sh.addColorStop(1, 'rgba(16,18,16,0)');
      c.fillStyle = sh;
      c.fillRect(0, 0, W, h);
    }
    // the front face: satin powder-coated steel, an off-black charcoal, a folded lip catching the light along its top
    {
      const h = bot - top;
      const c = hold(tankC, x0, rows + top, W, h);
      const v = c.createLinearGradient(0, 0, 0, h);
      v.addColorStop(0, '#4b5056');
      v.addColorStop(0.18, '#45494f');
      v.addColorStop(0.7, '#3e4146');
      v.addColorStop(1, '#33363a');
      c.fillStyle = v;
      c.fillRect(0, 0, W, h);
      const a = c.createLinearGradient(0, 0, W, 0);
      a.addColorStop(0, 'rgba(0,0,0,.16)');
      a.addColorStop(0.28, 'rgba(255,255,255,.035)');
      a.addColorStop(0.55, 'rgba(0,0,0,0)');
      a.addColorStop(0.8, 'rgba(255,255,255,.03)');
      a.addColorStop(1, 'rgba(0,0,0,.18)');
      c.fillStyle = a;
      c.fillRect(0, 0, W, h);
      const lip = Math.max(1.5, 0.014 * q);
      const l = c.createLinearGradient(0, 0, 0, lip);
      l.addColorStop(0, 'rgba(255,255,255,.34)');
      l.addColorStop(0.25, 'rgba(255,255,255,.12)');
      l.addColorStop(1, 'rgba(255,255,255,.05)');
      c.fillStyle = l;
      c.fillRect(0, 0, W, lip);
      c.fillStyle = 'rgba(0,0,0,.28)';
      c.fillRect(0, lip, W, Math.max(0.6, lip * 0.18));
      const e = Math.max(0.8, 0.004 * q); // the folded ends
      c.fillStyle = 'rgba(255,255,255,.07)';
      c.fillRect(0, 0, e, h);
      c.fillStyle = 'rgba(0,0,0,.2)';
      c.fillRect(W - e, 0, e, h);
      c.fillStyle = 'rgba(0,0,0,.4)'; // where it meets the ledge
      c.fillRect(0, h - Math.max(0.8, 0.006 * q), W, Math.max(0.8, 0.006 * q));
      // and the colour of the room's light on the steel, as the planting takes it
      const mx = Math.max(...mood);
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = `rgb(${mood.map((v) => Math.round(255 * (0.55 + 0.45 * v / mx))).join(',')})`;
      c.fillRect(0, 0, W, h);
      c.globalCompositeOperation = 'source-over';
    }
  }

  function fit() {
    const px = state.pts.map((p) => ({ x: p.x * box.w, y: p.y * box.h }));
    root.style.setProperty('--hx', `${(((state.pts[0].x + state.pts[1].x) / 2) * 100).toFixed(1)}%`);
    root.style.setProperty('--hy', `${(((state.pts[0].y + state.pts[1].y) / 2) * 100).toFixed(1)}%`);
    plane.style.transform = quadMatrix(state.cols * m, state.rows * m, px);
    line.setAttribute('points', px.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
    handles.forEach((h, i) => { h.style.transform = `translate(${px[i].x.toFixed(1)}px,${px[i].y.toFixed(1)}px)`; });
  }

  /* the hour: low and warm, high and plain, or lamps. It changes the light, never the planting */
  let hour = 1;
  const HOUR = [{ amb: 0.98, tint: [1.07, 1.0, 0.86] }, { amb: 1, tint: [1, 1, 1] }, { amb: 0.16, tint: [1, 1, 1] }];
  function evening() {
    const { W } = frame;
    W.amb = HOUR[hour].amb;
    W.tint = mood.map((v, i) => v * HOUR[hour].tint[i]);
    W.lamp = { x: (state.cols * m) / 2 + pad, y: pad - m * 0.2, r: Math.max(state.cols, state.rows) * m * 0.42, on: hour === 2 ? 1.1 : 0 };
  }
  const hours = [...root.querySelectorAll('[data-vis-light]')];
  hours.forEach((b) => b.addEventListener('click', () => {
    hour = Number(b.dataset.visLight);
    hours.forEach((x) => x.setAttribute('aria-pressed', x === b));
    root.classList.toggle('is-morning', hour === 0);
    root.classList.toggle('is-evening', hour === 2);
    evening();
    frame.W.draw();
  }));
  /* before and after: a divider across the picture, the wall as it is on its left and with the planting on its right */
  const cmpGo = root.querySelector('[data-vis-cmp-go]');
  const cmp = $('[data-vis-cmp]');
  const knob = $('[data-vis-cmp-h]');
  let cmpDrag = false;
  const cut = (v, ease = false) => {
    const c = Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
    root.classList.toggle('is-sweep', ease);
    root.style.setProperty('--cut', `${c}%`);
    knob.setAttribute('aria-valuenow', Math.round(c));
    knob.setAttribute('aria-valuetext', `${Math.round(c)}% shown before`);
  };
  const compare = (on) => {
    cmpGo.setAttribute('aria-pressed', on);
    cmp.hidden = !on;
    root.classList.toggle('is-cmp', on);
    cut(0);
    if (on) requestAnimationFrame(() => requestAnimationFrame(() => cut(50, true))); // the divider sweeps in, so it is seen to move
  };
  cmpGo.addEventListener('click', () => compare(cmpGo.getAttribute('aria-pressed') !== 'true'));
  const slide = (e) => {
    const r = stage.getBoundingClientRect();
    cut(((e.clientX - r.left) / r.width) * 100);
  };
  cmp.addEventListener('pointerdown', (e) => {
    cmpDrag = true;
    cmp.setPointerCapture(e.pointerId);
    slide(e);
    e.preventDefault();
  });
  cmp.addEventListener('pointermove', (e) => cmpDrag && slide(e));
  for (const n of ['pointerup', 'pointercancel']) cmp.addEventListener(n, () => { cmpDrag = false; });
  knob.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, Home: -100, End: 100 }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    cut(Number(knob.getAttribute('aria-valuenow')) + d);
  });

  /* save: the wall is laid into the photo as a fine mesh of triangles */
  root.querySelector('[data-vis-save]').addEventListener('click', async () => {
    const bmp = await frame.W.snapshot();
    const cv = document.createElement('canvas');
    cv.width = photo.width;
    cv.height = photo.height;
    const x = cv.getContext('2d');
    if (hour === 2) x.filter = 'brightness(.3) saturate(.72)';
    if (hour === 0) x.filter = 'sepia(.14) saturate(1.08) brightness(1.02)';
    x.drawImage(photo, 0, 0);
    x.filter = 'none';
    // the wall with its reservoir: the pebbles under the planting, the front face before it
    const k1 = bmp.width / (state.cols * m + pad * 2);
    const all = document.createElement('canvas');
    all.width = bmp.width;
    all.height = bmp.height;
    const ac = all.getContext('2d');
    const lay = (cv) => {
      ac.filter = hour === 2 ? 'brightness(.42)' : 'none';
      ac.drawImage(cv, (parseFloat(cv.style.left) + pad) * k1, (parseFloat(cv.style.top) + pad) * k1, parseFloat(cv.style.width) * k1, parseFloat(cv.style.height) * k1);
      ac.filter = 'none';
    };
    lay(pebC);
    ac.drawImage(bmp, 0, 0);
    lay(tankC);
    const M = new DOMMatrix(quadMatrix(state.cols * m, state.rows * m, state.pts.map((p) => ({ x: p.x * cv.width, y: p.y * cv.height }))));
    const W0 = state.cols * m + pad * 2;
    const H0 = state.rows * m + pad * 2;
    const sx = bmp.width / W0;
    const sy = bmp.height / H0;
    const at = (u, v) => {
      const p = M.transformPoint(new DOMPoint(u - pad, v - pad, 0, 1));
      return { x: p.x / p.w, y: p.y / p.w };
    };
    const N = 26;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const u0 = (c / N) * W0;
      const v0 = (r / N) * H0;
      const du = W0 / N;
      const dv = H0 / N;
      const a = at(u0, v0);
      const b = at(u0 + du, v0);
      const d = at(u0, v0 + dv);
      x.save();
      x.setTransform((b.x - a.x) / du, (b.y - a.y) / du, (d.x - a.x) / dv, (d.y - a.y) / dv, a.x, a.y);
      x.drawImage(all, u0 * sx, v0 * sy, du * sx, dv * sy, 0, 0, du + 0.8, dv + 0.8);
      x.restore();
    }
    // and the furniture in front of it, as on screen
    if (hour === 2) x.filter = 'brightness(.3) saturate(.72)';
    if (hour === 0) x.filter = 'sepia(.14) saturate(1.08) brightness(1.02)';
    x.drawImage(fgC, 0, 0);
    x.filter = 'none';
    cv.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'my-modiwall.jpg';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/jpeg', 0.92);
  });

  /* drag a corner, or drag the wall itself */
  let drag = null;
  const convex = (pts) => {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const [a, b, c] = [pts[i], pts[(i + 1) % 4], pts[(i + 2) % 4]];
      const z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(z) < 0.0012) return false;
      if (sign && Math.sign(z) !== sign) return false;
      sign = Math.sign(z);
    }
    return true;
  };
  const move = (pts) => {
    const next = pts.map((p) => ({ x: Math.min(1.04, Math.max(-0.04, p.x)), y: Math.min(1.04, Math.max(-0.04, p.y)) }));
    if (!convex(next)) return;
    state.pts = next;
    state.touched = true;
    fit();
  };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.vis__tools, .vis__cmp')) return;
    const corner = e.target.closest('[data-corner]');
    const onWall = e.target.closest('[data-vis-plane], [data-vis-line]');
    if (!corner && !onWall) return;
    drag = { i: corner ? handles.indexOf(corner) : -1, x: e.clientX, y: e.clientY, pts: state.pts };
    stage.setPointerCapture(e.pointerId);
    root.classList.add('is-drag');
    e.preventDefault();
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / box.w;
    const dy = (e.clientY - drag.y) / box.h;
    move(drag.pts.map((p, i) => (drag.i < 0 || drag.i === i ? { x: p.x + dx, y: p.y + dy } : p)));
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    root.classList.remove('is-drag');
    light();
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  handles.forEach((h, i) => h.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    move(state.pts.map((p, k) => (k === i ? { x: p.x + d[0] * 0.01, y: p.y + d[1] * 0.01 } : p)));
  }));

  root.querySelectorAll('[data-vis-file]').forEach((input) => input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    msg.textContent = '';
    if (!/^image\//.test(file.type) || file.size > 40e6) {
      msg.textContent = 'Choose a photo in JPEG, PNG or WebP format, up to 40 MB.';
      return;
    }
    try {
      const big = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const s = Math.min(1, 2400 / Math.max(big.width, big.height));
      state.source?.close?.();
      state.source = s < 1 ? await createImageBitmap(big, { resizeWidth: Math.round(big.width * s), resizeHeight: Math.round(big.height * s), resizeQuality: 'high' }) : big;
      root.classList.add('has-photo');
      state.touched = false;
      requestAnimationFrame(() => {
        paint();
        size();
        stage.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    } catch {
      msg.textContent = 'That photo could not be opened. Try another one, or take a new photo.';
    }
  }));
  root.querySelectorAll('[data-vis-step]').forEach((b) => b.addEventListener('click', () => {
    const [axis, by] = b.dataset.visStep.split(',');
    const max = axis === 'cols' ? 20 : 10;
    state[axis] = Math.min(max, Math.max(2, state[axis] + Number(by)));
    while (state.cols * state.rows > 200) state[axis === 'cols' ? 'rows' : 'cols']--;
    size();
  }));
  const styles = [...root.querySelectorAll('[data-vis-style]')];
  styles.forEach((i) => i.addEventListener('change', () => {
    state.style = Number(i.value);
    size();
  }));
  // plants for a room, or for the open air: the mix of the same temper in either
  const OTHER = [4, 3, 5, 1, 0, 2]; // the mix of the same temper
  const places = [...root.querySelectorAll('[data-vis-place]')];
  places.forEach((b) => b.addEventListener('click', () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    places.forEach((x) => x.setAttribute('aria-pressed', x === b));
    styles.forEach((i) => { i.closest('label').hidden = i.closest('label').dataset.area !== b.dataset.visPlace; });
    state.style = OTHER[state.style];
    if (!state.source) stand(b.dataset.visPlace === 'in' ? 'in' : 'out');
    styles.find((i) => Number(i.value) === state.style).checked = true;
    size();
  }));

  await stand('in');
  if (!bg) {
    paint();
    size();
  }
  let timer;
  new ResizeObserver(([e]) => {
    if (Math.abs(e.contentRect.width - box.w) < 1 && Math.abs(e.contentRect.height - box.h) < 1) return; // the size it was drawn at
    clearTimeout(timer);
    timer = setTimeout(() => {
      paint();
      size();
    }, 120);
  }).observe(stage);
  root.classList.add('is-ready');
}
