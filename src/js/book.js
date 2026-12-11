/* The journal as a book. Cloth boards with the mark pressed into them, sheets that bend as they turn, real thickness,
   light that falls across the paper. Scrolling turns the pages; so do a click, a swipe and the arrow keys. Every page is
   set in the site's own type, and every story can also be reached as an ordinary link below the book. The desk is a traced
   render, laid back down on the plane it was seen on. A ribbon keeps your place. */
import { page, scene, follow, clamp, smooth, box, hush } from './frame.js';
import { programs, picture, texture, sized, slot } from './gl.js';

const PW = 1; // page width
const PH = 1.36;
const TH = 0.0075; // one sheet
const BOARD = 0.018;
const NX = 44;
const PXW = 1000;
const PXH = 1360;

const HEAD = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform float uTurn, uCurl, uBaseR, uBaseL, uThick, uW, uH, uRest;
`;
/* aV: along the page 0..1, up the page -1..1, face (0 top, 1 underside, 2 head and foot, 3 the fore-edge), side of the edge */
const PAGE_VS = `${HEAD}
layout(location=0) in vec4 aV;
out vec2 vUv; out vec3 vP, vN; out float vU; flat out float vFace;
void main(){
  float th = uTurn * 3.14159265;
  float u = aV.x, n = 24.;
  vec2 p = vec2(0.); float a = th;
  // walk out from the spine along the bent sheet
  float du = u / n;
  for (float i = 0.; i < n; i++) {
    float s = (i + .5) * du;
    a = th + uCurl * sin(th) * (.34 - s) + uRest * exp(-s * 7.5) * cos(th);
    p += vec2(cos(a), sin(a)) * du * uW;
  }
  vec2 nrm = vec2(-sin(a), cos(a));
  float base = mix(uBaseR, uBaseL, smoothstep(0., 1., uTurn));
  vec2 q = p + nrm * (aV.z < .5 ? uThick : aV.z < 1.5 ? 0. : aV.w * uThick);
  vP = vec3(q.x, aV.y * uH * .5, q.y + base);
  vN = aV.z < .5 ? vec3(nrm.x, 0., nrm.y) : aV.z < 1.5 ? -vec3(nrm.x, 0., nrm.y) : aV.z < 2.5 ? vec3(0., aV.y, 0.) : vec3(cos(a), 0., sin(a)); // the foot of a stack faces the reader and stands in its own shade
  vU = u; vFace = aV.z;
  vUv = vec2(aV.z > .5 && aV.z < 1.5 ? 1. - u : u, .5 - aV.y * .5);
  gl_Position = uVP * vec4(vP, 1.);
}`;
const PAGE_FS = `#version 300 es
precision highp float;
in vec2 vUv; in vec3 vP, vN; in float vU; flat in float vFace;
uniform sampler2D uA, uB; uniform vec3 uEye, uLight; uniform float uBoard, uOnA, uOnB, uShade, uTip, uLamp; uniform vec2 uGl; uniform vec4 uHl; uniform vec2 uHf;
out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec3 N = normalize(vN), V = normalize(uEye - vP);
  vec3 L = normalize(uLight - vP);
  vec3 col; float spec = .04, rough = 40.; float foil = 0.;
  if (vFace > 1.5) {
    if (uBoard > .5) col = vec3(.006, .022, .017);
    else { float s = noise(vec2(vP.y * 3., vP.z * 1400.)) * .5 + noise(vec2(vP.y * 60., vP.z * 2600.)) * .5; col = mix(vec3(.60, .56, .49), vec3(.80, .77, .71), s); }
  } else {
    bool top = vFace < .5;
    vec4 t = top ? texture(uA, vUv, -.35) : texture(uB, vUv, -.35);
    float on = top ? uOnA : uOnB;
    if (uBoard > .5 && t.a > 0. && ((top && uBoard < 1.5) || (!top && uBoard > 1.5))) {
      // cloth, and the mark pressed into it
      vec2 w = vUv * vec2(1., 1.36);
      float fine = 1. - smoothstep(.0007, .0022, length(fwidth(w)));
      float wx = sin(w.x * 2300.) * fine, wy = sin(w.y * 2300.) * fine;
      float weave = wx * wy * .5 + .5; float slub = noise(w * vec2(26., 240.)) * .5 + noise(w * vec2(240., 26.)) * .5;
      vec3 cloth = mix(vec3(.0035, .0165, .0125), vec3(.0095, .036, .0275), weave * .5 + slub * .5);
      float e = .0022;
      float h = t.a, hx = texture(uA, vUv + vec2(e, 0.)).a * float(top) + texture(uB, vUv + vec2(e, 0.)).a * float(!top), hy = texture(uA, vUv + vec2(0., e)).a * float(top) + texture(uB, vUv + vec2(0., e)).a * float(!top);
      foil = smoothstep(.45, .75, h) * on;
      float press = (1. - foil) * smoothstep(.02, .45, h) * on;
      N = normalize(N + vec3((h - hx) * 1.3, (hy - h) * 1.3, 0.) * on + vec3(wx * .05, wy * .05, 0.) * (1. - foil));
      col = mix(cloth * (1. - press * .55), pow(t.rgb, vec3(2.2)) * .85, foil);
      spec = mix(.03, .9, foil); rough = mix(12., 30., foil);
    } else {
      col = mix(vec3(.86, .835, .785), pow(max(t.rgb, 0.), vec3(2.2)), on);
      if (uHf.x > .001 && (uHf.y < .5) == top) { vec2 q = smoothstep(uHl.xy - .004, uHl.xy + .004, vUv) * (1. - smoothstep(uHl.zw - .004, uHl.zw + .004, vUv)); col = mix(col, col * vec3(.80, .97, .50), q.x * q.y * uHf.x * .75); }
      float g = noise(vUv * vec2(900., 1220.)) * .5 + noise(vUv * vec2(210., 280.)) * .5;
      col *= .972 + g * .045;                                              // uncoated paper
      float gut = exp(-vU * 15.); col *= 1. - gut * .52;                    // the fall of the page into the spine
    }
  }
  float nl = dot(N, L);
  float d2 = dot(uLight - vP, uLight - vP);
  float lit = max(nl, 0.) * .92 + max(-nl, 0.) * .16;                      // a little light comes through a sheet
  vec3 H = normalize(L + V);
  float sp = pow(max(dot(N, H), 0.), rough) * spec;
  if (foil > 0.) { vec3 R = reflect(-V, N); float band = smoothstep(-.2, .7, sin(R.x * 5. + R.y * 3. + uGl.x * 4.)) * .7 + .35; col *= mix(1., band * 1.5, foil); sp *= 1.2; }
  float fall = 1. / (1. + d2 * .055);
  // what the sheet in the air throws on the pages beneath it
  float sh = 1.;
  if (uShade > .001) { float x = vP.x; float under = uTip > 0. ? smoothstep(uTip + .34, uTip - .25, x) * smoothstep(-.25, .10, x) : smoothstep(uTip - .34, uTip + .25, x) * smoothstep(.25, -.10, x); sh = 1. - uShade * .50 * under; }
  vec3 amb = mix(vec3(.13, .115, .095), vec3(.27, .245, .205), N.z * .5 + .5);
  vec3 c = col * (amb + vec3(1.30, 1.09, .80) * lit * fall * 1.66 * sh) + vec3(1.2, 1.0, .72) * sp * fall * sh;
  if (vFace > 1.5 && vFace < 2.5 && uBoard < .5) c *= .5; // the foot of the block, in its own shade: thickness as an edge, never as more page
  c *= uLamp;
  c = c * (c * 2.51 + .03) / (c * (c * 2.43 + .59) + .14);
  o = vec4(pow(c, vec3(1. / 2.2)) + (hash(gl_FragCoord.xy) - .5) / 200., 1.);
}`;
const DESK_VS = `#version 300 es
layout(location=0) in vec2 aP; uniform mat4 uVP, uBake; out vec2 vP; out vec4 vB; void main(){ vP = aP * 9.; vB = uBake * vec4(vP, 0., 1.); gl_Position = uVP * vec4(vP, -.004, 1.); }`;
const DESK_FS = `#version 300 es
precision highp float; in vec2 vP; in vec4 vB; uniform sampler2D uTex; uniform float uOpenL, uOpenR, uLamp; out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float edge(vec2 p, vec2 lo, vec2 hi){ vec2 c = (lo + hi) * .5, h = (hi - lo) * .5; vec2 d = abs(p - c) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
void main(){
  vec2 uv = vec2(.5 + .5 * vB.x / vB.w, .5 - .5 * vB.y / vB.w);
  vec3 c = texture(uTex, clamp(uv, .002, .998)).rgb;
  vec2 off = max(abs(uv - .5) - .5, 0.); c *= exp(-length(off) * 5.);
  float d = edge(vP, vec2(-1.02 * uOpenL, -.70), vec2(1.02 * uOpenR, .70));
  // the light comes from the upper left: the book stands in its own shade to the lower right
  float con = exp(-max(d, 0.) * 17.) * .62 + exp(-max(edge(vP + vec2(-.11, .10), vec2(-1.02 * uOpenL, -.70), vec2(1.02 * uOpenR, .70)), 0.) * 6.) * .62;
  c *= (1. - clamp(con, 0., .9)) * uLamp;
  o = vec4(c + (hash(gl_FragCoord.xy + 2.) - .5) / 200., 1.);
}`;
/* a satin ribbon from the head of the spine, through the pages, over the foot and down on to the desk, where it turns once */
const RIB_L = 1.36 + 0.2;
const RIB_VS = `#version 300 es
layout(location=0) in vec2 aR; uniform mat4 uVP; uniform vec3 uAt; uniform float uDy, uCast, uT; out vec2 vR; out vec3 vP, vN; out float vDrop;
vec3 path(float s, float side){
  float y = .68 - s * ${RIB_L.toFixed(3)} - uDy; float past = max(0., -.68 - y), sg = sign(uAt.x + .0001);
  float drop = smoothstep(.0, .09, past), lie = smoothstep(.07, .2, past);
  float hw = .043 * (1. - .10 * lie);
  // it lies a little slack, leans as it leaves the book, and one edge lifts from the wood
  float x = uAt.x + sin(y * 2.1 + .6) * .006 + sg * (.02 * drop + .075 * lie * lie) + side * hw * cos(lie * .5);
  float yy = y + (1. - cos(drop * 1.57)) * .018 + side * hw * lie * .32 * sg;
  float z = mix(uAt.z, .0105, drop) + .0016 + lie * (.016 * (sin(past * 21. - 1.2) * .5 + .5) + side * .013 * sin(past * 13. + .5)) + .0035 * (1. - side * side) * (1. - drop);
  return vec3(x, yy, z);
}
void main(){
  vP = path(aR.x, aR.y); vR = aR; vDrop = max(0., -.68 - vP.y);
  vec3 a = path(aR.x + .004, aR.y) - path(aR.x - .004, aR.y), b = path(aR.x, min(1., aR.y + .5)) - path(aR.x, max(-1., aR.y - .5)); vN = normalize(cross(b, -a)); if (vN.z < 0.) vN = -vN;
  gl_Position = uVP * vec4(vP + vec3(.017, -.017, -.0011) * uCast, 1.);
}`;
const RIB_FS = `#version 300 es
precision highp float; in vec2 vR; in vec3 vP, vN; in float vDrop; uniform sampler2D uTex; uniform vec3 uLight, uEye; uniform float uCast, uLamp, uFade; out vec4 o;
void main(){
  float e = (1. - vR.x) * ${RIB_L.toFixed(3)} - .052 * (1. - abs(vR.y)); float aa = fwidth(e); float cut = smoothstep(-aa, aa, e);
  if (cut < .02) discard;
  if (uCast > .5) { float a = (1. - smoothstep(.35, 1., abs(vR.y))) * .42 * uLamp * cut; o = vec4(0., 0., 0., a * uFade); return; }
  vec3 col = pow(texture(uTex, vec2(vR.y * .5 + .5, vR.x), -.4).rgb, vec3(2.2));
  vec3 N = normalize(vN + vec3(vR.y * .16, 0., 0.)), L = normalize(uLight - vP), V = normalize(uEye - vP), H = normalize(L + V);
  // satin: the threads run along it, so the shine lies across
  vec3 T = normalize(vec3(0., 1., 0.) - N * N.y); float th = dot(T, H); float satin = pow(max(0., 1. - th * th), 26.) * .34 + pow(max(0., 1. - th * th), 5.) * .10;
  float warp = .965 + .035 * sin(vR.y * 260.) * (1. - smoothstep(.0, .05, fwidth(vR.y) * 8.));
  float edge = smoothstep(1., .93, abs(vR.y));
  vec3 c = col * warp * (vec3(.24, .22, .18) + vec3(1.32, 1.1, .8) * max(dot(N, L), 0.)) * mix(.62, 1., edge) + (col * .7 + .05) * vec3(1.25, 1.05, .78) * satin;
  c *= uLamp; c = c * (c * 2.51 + .03) / (c * (c * 2.43 + .59) + .14);
  o = vec4(pow(c, vec3(1. / 2.2)) * uFade, uFade);   // premultiplied: as it is lifted out or laid in, it fades as itself, never to black
}`;
/* how the desk was seen when it was rendered (tools/render/desk.py) */
const BAKE_EYE = [0.12, -3.89 * Math.sin(0.22), 3.89 * Math.cos(0.22)];

const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const persp = (fov, asp, n, f) => {
  const k = 1 / Math.tan(fov / 2);
  return new Float32Array([k / asp, 0, 0, 0, 0, k, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
};
const look = (e, t) => {
  const nz = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = nz([e[0] - t[0], e[1] - t[1], e[2] - t[2]]);
  const x = nz(cr([0, 1, 0], z));
  const y = cr(z, x);
  const d = (v) => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]);
};

export async function initBook(sec) {
  const canvas = sec.querySelector('[data-book-canvas]');
  const stories = [...document.querySelectorAll('[data-story]')].map((a) => ({ a, url: a.href, ...a.dataset }));
  const open = sec.querySelector('[data-book-open]');
  const at = sec.querySelector('[data-book-at]');
  const intro = sec.querySelector('[data-book-intro]');
  const toList = sec.querySelector('[data-book-list]');
  const prog = sec.querySelector('[data-book-prog]');
  const keep = sec.querySelector('[data-book-keep]');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');
  const making = programs(gl, [[PAGE_VS, PAGE_FS], [DESK_VS, DESK_FS], [RIB_VS, RIB_FS]], 'book');
  making.catch(() => {});
  const css = getComputedStyle(document.documentElement);
  const fam = (v, d) => css.getPropertyValue(v).trim() || d;
  const DISP = fam('--disp', 'serif');
  const STRONG = fam('--strong', 'serif');
  const TEXT = fam('--font', 'sans-serif');
  const small = innerWidth * Math.min(2, devicePixelRatio || 1) < 1500;
  const deskPic = picture(new URL(`../img/book/desk${small ? '-s' : ''}.avif`, import.meta.url).href);
  // the stories' photographs, fetched once and kept for the pages near the reader: a page set again, or turned back
  // to, never fetches its photograph twice; on a phone the page is a thousand pixels across, so the 960 will do
  const blobs = new Map();
  const pic = (url) => {
    const u = small ? url.replace(/-\d+\.avif$/, '-960.avif') : url;
    let b = blobs.get(u);
    if (!b) {
      b = fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.blob(); });
      b.catch(() => blobs.delete(u));
      blobs.set(u, b);
      if (blobs.size > 32) blobs.delete(blobs.keys().next().value);
    }
    return b.then((x) => createImageBitmap(x));
  };
  deskPic.catch(() => {});
  await Promise.allSettled([document.fonts.load(`400 80px ${DISP}`), document.fonts.load(`400 60px ${STRONG}`), document.fonts.load(`450 30px ${TEXT}`)]);

  /* ---- setting the pages ---- */
  const INK = '#12372c';
  const sheet = () => {
    const c = new OffscreenCanvas(PXW, PXH);
    const x = c.getContext('2d');
    x.fillStyle = '#f3efe6';
    x.fillRect(0, 0, PXW, PXH);
    x.fillStyle = INK;
    x.textBaseline = 'alphabetic';
    return x;
  };
  const wrap = (x, text, w) => {
    const out = [];
    let line = '';
    for (const word of text.split(' ')) {
      const t = line ? `${line} ${word}` : word;
      if (x.measureText(t).width > w && line) {
        out.push(line);
        line = word;
      } else line = t;
    }
    if (line) out.push(line);
    return out;
  };
  const block = (x, text, font, size, lead, left, top, w, most = 99) => {
    x.font = font.replace('$', size);
    const lines = wrap(x, text, w).slice(0, most);
    lines.forEach((l, i) => x.fillText(l, left, top + size * 0.8 + i * lead));
    return top + lines.length * lead;
  };
  const mark = (x, cx, cy, w, fills) => {
    x.save();
    const k = w / 776;
    x.translate(cx - w / 2, cy - (578 * k) / 2);
    x.scale(k, k);
    // the w and its plant in the second colour, the m in the first
    const d = (sel) => document.querySelector(`.foot__mark ${sel}`)?.getAttribute('d');
    [['defs path[id$="-p"]', 1], ['.lg-spr path', 1], ['defs path[id$="-q"]', 0]].forEach(([sel, f]) => {
      const path = d(sel);
      if (!path) return;
      x.fillStyle = fills[f];
      x.fill(new Path2D(path), 'evenodd');
    });
    x.restore();
  };
  const cover = (back) => {
    const c = new OffscreenCanvas(PXW, PXH);
    const x = c.getContext('2d');
    x.clearRect(0, 0, PXW, PXH);
    x.fillStyle = 'rgba(0,0,0,.004)';
    x.fillRect(0, 0, PXW, PXH);
    if (back) mark(x, PXW / 2, PXH * 0.86, 120, ['#e9e6dc', '#a1e815']);
    else {
      x.shadowBlur = 5;
      x.shadowColor = 'rgba(255,255,255,.9)';
      mark(x, PXW / 2, PXH * 0.4, 470, ['#f1eee4', '#a1e815']);
      x.fillStyle = '#f1eee4';
      x.textAlign = 'center';
      x.font = `400 118px ${DISP}`;
      x.fillText('Journal', PXW / 2, PXH * 0.735);
    }
    return c;
  };
  // pasted down inside a board: the board is a little larger than a page, so the cloth turns in round a paper the
  // size of a page, and the endpaper faces its page at exactly that size. Its outer edge lies to the left on the front board
  const endpaper = (back) => {
    const x = sheet();
    x.fillStyle = '#1a312b';
    x.fillRect(0, 0, PXW, PXH);
    const mx = PXW * (1 - 1 / 1.022);
    const my = (PXH * (1 - 1 / 1.026)) / 2;
    x.beginPath();
    x.rect(back ? 0 : mx, my, PXW - mx, PXH - my * 2);
    x.clip();
    x.fillStyle = '#08251c';
    x.fillRect(0, 0, PXW, PXH);
    x.globalAlpha = 0.16;
    for (let r = 0; r < 12; r++) for (let q = 0; q < 8; q++) mark(x, 70 + q * 128 + (r % 2) * 64, 62 + r * 116, 62, ['#f1eee4', '#f1eee4']);
    return x.canvas;
  };
  const GREEN = '#3a6a1a';
  const groups = [];
  stories.forEach((s) => {
    let g = groups.find((x) => x.id === s.group);
    if (!g) groups.push((g = { id: s.group, name: s.groupName, say: s.groupSay, list: [] }));
    g.list.push(s);
  });
  // text with a little air between its letters
  const line = (x, text, font, px, left, base, align = 'left') => {
    x.font = font.replace('$', px);
    x.textAlign = align;
    x.fillText(text, left, base);
    x.textAlign = 'left';
  };
  const head = (x, text, left, base, align = 'left') => {
    x.font = `500 21px ${TEXT}`;
    x.letterSpacing = '4.5px';
    x.textAlign = align;
    x.fillText(text.toUpperCase(), left, base);
    x.textAlign = 'left';
    x.letterSpacing = '0px';
  };
  const rule = (x, left, top, w, a = 0.2) => {
    x.globalAlpha = a;
    x.fillRect(left, top, w, 1.5);
    x.globalAlpha = 1;
  };
  const arrow = (x, cx, cy, r, dir) => {
    x.save();
    x.lineWidth = 2.4;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.strokeStyle = INK;
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.globalAlpha = 0.4;
    x.stroke();
    x.globalAlpha = 1;
    x.beginPath();
    x.moveTo(cx + dir * r * 0.4, cy);
    x.lineTo(cx - dir * r * 0.4, cy);
    x.moveTo(cx - dir * r * 0.06, cy - r * 0.36);
    x.lineTo(cx - dir * r * 0.4, cy);
    x.lineTo(cx - dir * r * 0.06, cy + r * 0.36);
    x.stroke();
    x.restore();
  };
  const BACK = { x: 690, y: 62, w: 220, h: 74, list: true };
  const backTo = (x) => {
    arrow(x, 880, 99, 22, 1);
    line(x, 'Contents', `450 $px ${TEXT}`, 25, 846, 108, 'right');
  };
  const title = (pg) => {
    const x = sheet();
    mark(x, 172, 168, 150, [INK, '#8fcb17']);
    block(x, 'Journal', `400 $px ${DISP}`, 190, 190, 92, 520, 850);
    block(x, 'Walls, rooms, and the plants that share them.', `400 $px ${DISP}`, 50, 62, 100, 740, 700);
    rule(x, 100, 1150, 800);
    line(x, 'Modiwall, Pretoria', `450 $px ${TEXT}`, 26, 100, 1216);
    line(x, 'Turn the page', `450 $px ${TEXT}`, 26, 838, 1216, 'right');
    arrow(x, 880, 1207, 22, -1);
    pg.hits = [{ x: 560, y: 1160, w: 360, h: 100, by: 1 }];
    return x.canvas;
  };
  // contents: the chapters on one page, then a page to each of them
  const overview = (pg) => {
    const x = sheet();
    block(x, 'Contents', `400 $px ${DISP}`, 148, 148, 92, 120, 820);
    pg.hits = [];
    let y = 420;
    groups.forEach((g, k) => {
      rule(x, 96, y, 808, 0.2);
      x.font = `400 64px ${DISP}`;
      x.fillText(g.name, 94, y + 92);
      head(x, `${g.list.length} stories`, 904, y + 86, 'right');
      pg.hits.push({ x: 76, y: y + 4, w: 848, h: 132, to: 2 + Math.floor((k + 1) / 2) });
      y += 140;
    });
    rule(x, 96, y, 808, 0.2);
    mark(x, 140, PXH - 108, 88, [INK, '#8fcb17']);
    return x.canvas;
  };
  const chapter = (g) => async (pg) => {
    const x = sheet();
    const L = 112;
    const E = 904;
    const img = await pic(g.list[0].img);
    const k = Math.max((E - L) / img.width, 400 / img.height);
    x.save();
    x.beginPath();
    x.rect(L, 96, E - L, 400);
    x.clip();
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, L + (E - L - img.width * k) / 2, 96 + (400 - img.height * k) / 2, img.width * k, img.height * k);
    x.restore();
    img.close();
    block(x, g.name, `400 $px ${DISP}`, 84, 84, L - 4, 530, E - L);
    block(x, g.say, `italic 500 $px ${DISP}`, 34, 42, L, 634, E - L);
    pg.hits = [];
    const rows = g.list.length + (g.id === 'plants' ? 1 : 0);
    const step = Math.min(64, (PXH - 92 - 716) / rows);
    let y = 716;
    const row = (text, to) => {
      rule(x, L, y, E - L, 0.16);
      let px = 37;
      x.font = `500 ${px}px ${STRONG}`;
      while (x.measureText(text).width > 700 && px > 27) x.font = `500 ${--px}px ${STRONG}`;
      x.fillText(text, L, y + step * 0.67);
      line(x, String(to * 2 + 1), `400 $px ${STRONG}`, 28, E, y + step * 0.67, 'right');
      pg.hits.push({ x: L - 20, y: y + 2, w: E - L + 40, h: step - 3, to });
      y += step;
    };
    g.list.forEach((s) => row(s.head, spreadOf(stories.indexOf(s))));
    if (g.id === 'plants') row('A plate of our plants', plate);
    rule(x, L, y, E - L, 0.16);
    return x.canvas;
  };
  const layoutOf = (i) => {
    const g = groups.find((q) => q.id === stories[i].group);
    const n = g.list.indexOf(stories[i]);
    return n === 0 ? 'opener' : stories[i].quote ? ['framed', 'quote', 'full'][(n - 1) % 3] : 'framed';
  };
  const text = (s, i) => (pg) => {
    const x = sheet();
    const L = 96;
    const E = 904;
    const C = 318; // where the words begin
    const g = groups.find((q) => q.id === s.group);
    const n = g.list.indexOf(s);
    x.fillStyle = GREEN;
    head(x, s.groupName, L, 104);
    x.fillStyle = INK;
    backTo(x);
    let px = 108;
    x.font = `400 ${px}px ${DISP}`;
    const fits = () => { const w = wrap(x, s.head, E - L); return w.length <= 3 && w.every((l) => x.measureText(l).width <= E - L); };
    while (px > 66 && !fits()) x.font = `400 ${(px -= 3)}px ${DISP}`;
    let y = block(x, s.head, `400 $px ${DISP}`, px, px * 0.99, L - px * 0.04, 186, E - L + 6);
    // the line worth keeping stands at the foot, unless the facing page already carries it
    const quoteHere = s.quote && layoutOf(i) !== 'quote';
    let floor = PXH - 168;
    if (quoteHere) {
      // measured at the measure it is set in, so its last line always ends clear of the rule at the foot
      let qs = 46;
      x.font = `400 ${qs}px ${DISP}`;
      while (qs > 36 && wrap(x, s.quote, E - C).length > 3) x.font = `400 ${(qs -= 2)}px ${DISP}`;
      const ql = Math.round(qs * 1.17);
      const q = Math.min(4, wrap(x, s.quote, E - C).length);
      floor -= q * ql + 46;
      x.fillStyle = GREEN;
      x.fillRect(C, floor + 22, 64, 3);
      x.fillStyle = INK;
      block(x, s.quote, `400 $px ${DISP}`, qs, ql, C, floor + 46, E - C, 4);
    }
    // margin: what it is, how long it takes
    const top = Math.max(y + 50, 452);
    rule(x, L, top, E - L, 0.22);
    block(x, s.stand, `italic 500 $px ${DISP}`, 31, 37, L, top + 28, C - L - 30, 9);
    // the words, ragged, the opening ones a shade larger and darker
    const lead = 49;
    const body = s.open ?? '';
    const W = E - C;
    const room = Math.floor((floor - top - 34) / lead);
    const bits = body.split(' ').flatMap((w) => w.split(/(?<=[a-z]{2}-)(?=[a-z]{2})/).map((q, k) => [q, k > 0]));
    let row = 0;
    let xx = C;
    const space = 9.6;
    for (let k = 0; k < bits.length; k++) {
      const [word, joined] = bits[k];
      const strong = k < 5;
      x.font = strong ? `500 40px ${STRONG}` : `500 31px ${TEXT}`;
      const w = x.measureText(word).width;
      const gap = xx > C && !joined ? space : 0;
      if (xx + gap + w > C + W) {
        row++;
        xx = C;
        if (row >= room) break;
      }
      const last = row === room - 1 && bits[k + 1] && xx + (xx > C ? gap : 0) + w + space + x.measureText(`${bits[k + 1][0]} …`).width > C + W;
      x.fillText(last ? `${word.replace(/[,.;:]$/, '')} …` : word, xx + (xx > C ? gap : 0), top + 52 + row * lead);
      xx += (xx > C ? gap : 0) + w;
      if (last) break;
    }
    rule(x, L, PXH - 138, E - L, 0.22);
    line(x, 'Read the whole story', `500 $px ${TEXT}`, 27, L, PXH - 84);
    const w = x.measureText('Read the whole story').width;
    x.fillStyle = GREEN;
    x.fillRect(L, PXH - 70, w, 3);
    x.fillStyle = INK;
    head(x, `${s.minutes} minute read`, L + w + 40, PXH - 86);
    line(x, String(spreadOf(i) * 2 + 1), `400 $px ${STRONG}`, 28, E, PXH - 84, 'right');
    void n;
    pg.hits = [BACK, { x: L - 24, y: PXH - 136, w: w + 48, h: 90, url: s.url }, { x: L, y: 170, w: E - L, h: y - 170, url: s.url }];
    return x.canvas;
  };
  // a plate from the plant pages
  const plants = (list, name, href, right) => async (pg) => {
    const x = sheet();
    x.fillStyle = GREEN;
    head(x, right ? 'Exterior' : 'Interior', 100, 104);
    x.fillStyle = INK;
    if (right) backTo(x);
    block(x, name, `400 $px ${DISP}`, 78, 80, 96, 170, 800);
    const pics = await Promise.all(list.map(([k]) => picture(new URL(`../img/plants/${k}.avif`, import.meta.url).href).catch(() => null)));
    const cw = 256;
    list.forEach(([, common, latin], i) => {
      const xx = 100 + (i % 3) * (cw + 16);
      const yy = 300 + Math.floor(i / 3) * 452;
      if (pics[i]) x.drawImage(pics[i], xx, yy, cw, cw);
      pics[i]?.close();
      block(x, common, `500 $px ${STRONG}`, 31, 33, xx, yy + cw + 20, cw, 2);
      block(x, latin, `italic 500 $px ${DISP}`, 25, 29, xx, yy + cw + 92, cw, 2);
    });
    rule(x, 100, PXH - 138, 800, 0.18);
    line(x, 'See them grown on a wall', `500 $px ${TEXT}`, 27, 100, PXH - 84);
    const w = x.measureText('See them grown on a wall').width;
    x.fillStyle = GREEN;
    x.fillRect(100, PXH - 70, w, 3);
    x.fillStyle = INK;
    line(x, String(plate * 2 + (right ? 1 : 0)), `400 $px ${STRONG}`, 27, 900, PXH - 84, 'right');
    pg.hits = [{ x: 84, y: PXH - 130, w: w + 32, h: 76, url: href }, ...(right ? [BACK] : [])];
    return x.canvas;
  };
  const photo = (s, i) => async (pg) => {
    const x = sheet();
    const img = await pic(s.img);
    const how = layoutOf(i);
    const lay = (l, t, w, h, fy = 0.5) => {
      const k = Math.max(w / img.width, h / img.height);
      x.save();
      x.beginPath();
      x.rect(l, t, w, h);
      x.clip();
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, l + (w - img.width * k) / 2, t + (h - img.height * k) * fy, img.width * k, img.height * k);
      x.restore();
    };
    pg.hits = [{ x: 0, y: 0, w: PXW, h: PXH, url: s.url, pic: true }];
    if (how === 'opener') {
      lay(0, 0, PXW, PXH);
      const d = x.createLinearGradient(0, PXH * 0.42, 0, PXH);
      d.addColorStop(0, 'rgba(4,16,11,0)');
      d.addColorStop(1, 'rgba(4,16,11,.86)');
      x.fillStyle = d;
      x.fillRect(0, 0, PXW, PXH);
      x.fillStyle = '#fbf8f0';
      // the title rises with its own length, so a second line never runs into the words under it
      x.font = `400 148px ${DISP}`;
      const n = wrap(x, s.groupName, 840).length;
      block(x, s.groupName, `400 $px ${DISP}`, 148, 138, 84, PXH - 196 - n * 138, 840);
      block(x, s.groupSay, `400 $px ${DISP}`, 40, 48, 92, PXH - 172, 760);
    } else if (how === 'quote') {
      lay(0, 0, PXW, 820);
      x.fillStyle = '#0c3328';
      x.fillRect(0, 820, PXW, PXH - 820);
      x.fillStyle = '#a1e815';
      x.fillRect(96, 884, 64, 4);
      x.fillStyle = '#f6f2e8';
      let q = 66;
      x.font = `400 ${q}px ${DISP}`;
      while (q > 44 && wrap(x, s.quote, 800).length > 4) x.font = `400 ${(q -= 2)}px ${DISP}`;
      block(x, s.quote, `400 $px ${DISP}`, q, q * 1.12, 94, 922, 806);
    } else if (how === 'framed') {
      lay(96, 96, 808, 1010);
      block(x, s.alt ?? '', `italic 500 $px ${DISP}`, 28, 34, 96, 1140, 600, 2);
      line(x, String(spreadOf(i) * 2), `400 $px ${STRONG}`, 28, 96, PXH - 84);
    } else lay(0, 0, PXW, PXH);
    img.close();
    return x.canvas;
  };
  const last = () => {
    const x = sheet();
    mark(x, PXW / 2, PXH * 0.4, 150, [INK, '#7fb512']);
    x.textAlign = 'center';
    x.font = `400 62px ${DISP}`;
    x.fillText('Grown for one address.', PXW / 2, PXH * 0.55);
    return x.canvas;
  };
  const M = stories.length;
  // spreads: what faces you once so many sheets are over. 1 the title, 2 to 4 the contents, then the stories; the plants stand after their chapter
  const spreads = [null, { kind: 'title' }, { kind: 'contents' }, { kind: 'contents2' }, { kind: 'contents3' }];
  stories.forEach((st, i) => {
    spreads.push({ kind: 'story', i });
    if (st.group === 'plants' && stories[i + 1]?.group !== 'plants') spreads.push({ kind: 'plate' });
  });
  function spreadOf(i) { return spreads.findIndex((q) => q?.kind === 'story' && q.i === i); }
  const plate = spreads.findIndex((q) => q?.kind === 'plate');
  const page1 = new URL('./plants.html', document.baseURI).href;
  const INP = [['heart', 'Heart-leaf philodendron', 'Philodendron hederaceum'], ['marble', 'Marble queen', 'Epipremnum aureum'], ['sche', 'Dwarf umbrella', 'Heptapleurum arboricola'], ['spider', 'Spider plant', 'Chlorophytum comosum'], ['fern', 'Boston fern', 'Nephrolepis, sterile'], ['lily', 'Peace lily', 'Spathiphyllum']];
  const EXP = [['bulb', 'Bulbine', 'Bulbine frutescens'], ['spek', 'Spekboom', 'Portulacaria afra'], ['crass', 'Campfire crassula', 'Crassula capitella'], ['helich', 'Silver helichrysum', 'Helichrysum petiolare'], ['fescue', 'Blue fescue', 'Festuca glauca'], ['setc', 'Purple heart', 'Tradescantia pallida']];
  const leaves = { title: [endpaper, title], contents: [overview, chapter(groups[0])], contents2: [chapter(groups[1]), chapter(groups[2])], contents3: [chapter(groups[3]), chapter(groups[4])], plate: [plants(INP, 'For a room', page1, false), plants(EXP, 'For the open air', `${page1}#exterior`, true)] };
  const faces = (q) => (q.kind === 'story' ? [photo(stories[q.i], q.i), text(stories[q.i], q.i)] : leaves[q.kind]);
  // each sheet: what is on its upper face, then on its back
  const sheets = [{ board: 1, a: () => cover(false), b: () => endpaper(false) }];
  for (let k = 1; k < spreads.length; k++) sheets.push({ a: faces(spreads[k])[1], b: spreads[k + 1] ? faces(spreads[k + 1])[0] : last });
  sheets.push({ board: 2, a: () => endpaper(true), b: () => cover(true) });
  sheets.forEach((q) => { q.aPg = {}; q.bPg = {}; });
  const N = sheets.length;
  const ENDS = N - 1; // the back board stays where it is
  /* One block of paper, one depth. Open, the two faces you read lie on one level, so the camera never shows one page
     larger than the other: each stack hangs down from that level by as many sheets as it holds, the left growing as
     you read and the right falling away, and the board under each rises to meet the foot of its stack. The thickness
     is in the edges, paper over cloth; shut, the block stands at its full depth between the boards. */
  const DEPTH = 0.14;
  const SH = Math.min(TH, DEPTH / Math.max(1, N - 2)); // one sheet of this block
  const LEVEL = BOARD * 1.02 + DEPTH;
  // whole sheets, the next counted in over a fifth of the turn, beginning `lo` of the way through it
  const settle = (d, lo) => { const w = Math.floor(d); return w + smooth(clamp((d - w - lo) / 0.2)); };
  const boardR = (x) => Math.max(BOARD, LEVEL - settle(Math.max(0, N - 1 - x), 0.65) * SH); // top of the back board
  const boardL = (x) => Math.max(BOARD * 1.02, LEVEL - settle(Math.max(0, x - 1), 0.6) * SH); // the front endpaper
  // the upper face of sheet k while it lies on the right, and its underside once it lies on the left
  const topR = (k, x) => {
    const level = Math.max(boardR(x) + SH, LEVEL - settle(Math.max(0, k - x), 0.65) * SH);
    return level + (BOARD + (N - 1 - k) * SH - level) * (1 - smooth(clamp(x)));
  };
  const faceL = (k, x) => Math.max(boardL(x) + SH, LEVEL - settle(Math.max(0, x - 1 - k), 0.6) * SH);

  const blank = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, blank);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([243, 239, 230, 0]));
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  async function print(s, k) {
    if (s[`${k}T`] || s[`${k}B`]) return;
    s[`${k}B`] = true;
    await slot();
    let c;
    try {
      c = await s[k](s[`${k}Pg`]);
    } catch {
      s[`${k}F`] = true;
      return;
    }
    await slot();
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    await slot();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    s[`${k}T`] = t;
    s[`${k}On`] = 0;
  }

  /* ---- the mesh of one sheet: two faces and four thin edges ---- */
  const v = [];
  const idx = [];
  for (const face of [0, 1]) {
    const o = v.length / 4;
    for (let i = 0; i <= NX; i++) for (const y of [-1, 1]) v.push(i / NX, y, face, 0);
    for (let i = 0; i < NX; i++) {
      const a = o + i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  for (const y of [-1, 1]) {
    const o = v.length / 4;
    for (let i = 0; i <= NX; i++) for (const w of [0, 1]) v.push(i / NX, y, 2, w);
    for (let i = 0; i < NX; i++) {
      const a = o + i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  {
    const o = v.length / 4;
    for (const y of [-1, 1]) for (const w of [0, 1]) v.push(1, y, 3, w);
    idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const desk = gl.createVertexArray();
  gl.bindVertexArray(desk);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const [pageP, deskP, ribP] = await making;
  const wood = await texture(gl, await deskPic, { mip: true, sharp: 8 });
  const bake = mul(persp(0.95, 2, 0.1, 30), look(BAKE_EYE, [0.12, 0, 0]));
  const rib = ribbon();
  await Promise.all([print(sheets[0], 'a'), print(sheets[0], 'b'), print(sheets[1], 'a'), print(sheets[N - 1], 'a'), print(sheets[N - 1], 'b')]);
  const size = sized(canvas, 2);
  const turn = { x: -1, v: 0 };
  const eye = { x: { x: 0.5, v: 0 }, y: { x: 0, v: 0 }, d: { x: 3, v: 0 }, t: { x: 0, v: 0 } };
  const mouse = { tx: 0, ty: 0, x: { x: 0, v: 0 }, y: { x: 0, v: 0 } };
  let VP = null;
  let shown = -1;
  let lamp = 0;

  /* ---- the ribbon ---- */
  function ribbon() {
    const pts = [];
    const ix = [];
    const NS = 150; // along it
    const NW = 6; // across
    for (let i = 0; i <= NS; i++) {
      // most of the detail where it turns over the foot
      const f = i / NS;
      const u = f < 0.3 ? (f / 0.3) * 0.74 : 0.74 + ((f - 0.3) / 0.7) * 0.26;
      for (let k = 0; k <= NW; k++) pts.push(u, (k / NW) * 2 - 1);
    }
    for (let i = 0; i < NS; i++) for (let k = 0; k < NW; k++) {
      const a0 = i * (NW + 1) + k;
      ix.push(a0, a0 + 1, a0 + NW + 1, a0 + 1, a0 + NW + 2, a0 + NW + 1);
    }
    const a = gl.createVertexArray();
    gl.bindVertexArray(a);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const RW = 192;
    const c = new OffscreenCanvas(RW, Math.round((RW * RIB_L) / 0.086));
    const x = c.getContext('2d');
    const sh = x.createLinearGradient(0, 0, RW, 0);
    sh.addColorStop(0, '#0d3a2e');
    sh.addColorStop(0.5, '#17604b');
    sh.addColorStop(1, '#0d3a2e');
    x.fillStyle = sh;
    x.fillRect(0, 0, RW, c.height);
    // a fine lime cord along each edge, stitched
    x.fillStyle = '#a1e815';
    x.fillRect(13, 0, 5, c.height);
    x.fillRect(RW - 18, 0, 5, c.height);
    x.fillStyle = 'rgba(8,40,30,.55)';
    for (let y = 0; y < c.height; y += 9) {
      x.fillRect(12, y, 7, 2);
      x.fillRect(RW - 19, y, 7, 2);
    }
    // the mark, embroidered once where the ribbon shows, and the name up its length
    const tail = Math.round(c.height * ((1.36 + 0.12) / RIB_L));
    mark(x, RW / 2, tail, 112, ['#f6f2e8', '#b4f23a']);
    mark(x, RW / 2, Math.round(c.height * 0.055), 112, ['#f6f2e8', '#b4f23a']);
    x.globalAlpha = 0.5;
    x.strokeStyle = 'rgba(8,40,30,.6)';
    x.lineWidth = 1;
    for (const cy of [tail, c.height * 0.055]) for (let q = -60; q < 60; q += 3) {
      x.beginPath();
      x.moveTo(RW / 2 - 62, cy + q);
      x.lineTo(RW / 2 + 62, cy + q + 14);
      x.stroke();
    }
    x.globalAlpha = 1;
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { a, t, n: ix.length };
  }
  // the place that was kept, by name, so that a new story never moves it
  const KEY = 'mw-ribbon';
  const nameOf = (k) => { const q = spreads[k]; return q?.kind === 'story' ? new URL(stories[q.i].url).pathname.split('/').pop() : q?.kind ?? null; };
  let kept = null;
  try { kept = localStorage.getItem(KEY); } catch { /* not allowed: the ribbon simply stays in the contents */ }
  const placeOf = () => { const k = kept ? spreads.findIndex((q, i) => q && nameOf(i) === kept) : -1; return k > 0 ? k : 2; };
  let ribAt = placeOf();
  let ribTo = ribAt;
  // the ribbon moved to a new page: lifted out, sliding a little down the page as it fades, then laid in at the new page,
  // drawn up into place as it appears. Timed, on long soft curves, and reversible at any moment
  const RIB_OUT = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 700;
  const RIB_IN = RIB_OUT > 1 ? 1000 : 1;
  const rib2 = { dir: 0, t: 0, dy: 0, fade: 1 };
  const peel = { r: { x: 0, v: 0 }, l: { x: 0, v: 0 }, tr: 0, tl: 0 };
  const hl = { x: 0, v: 0, rect: [0, 0, 0, 0], face: 0, sheet: -1, on: 0 };

  /* one turn per step: a pause on every spread, then the sheet goes over */
  const tall = () => size.w < size.h * 0.86;
  const REST = 0.42;
  // on a phone the eye crosses from one page to the other within the pause, so the pause is longer and the eye has
  // arrived and come to rest before the sheet lifts
  function place(p) {
    const steps = ENDS;
    const rest = tall() ? 0.6 : REST;
    const x = clamp(p) * steps;
    const i = Math.min(steps - 1, Math.floor(x));
    const f = x - i;
    return { x: i + smooth(clamp((f - rest * 0.5) / (1 - rest))), i, f };
  }
  function draw(t, dt, p) {
    if (!size.fit()) return;
    const { cw, ch } = size;
    const asp = cw / ch;
    const narrow = tall();
    const q = place(p);
    const x = q.x;
    for (const [k, s] of sheets.entries()) {
      const near = k > x - 2.6 && k < x + 3.4 && Math.abs(turn.v) < 0.0009; // pages that fly past are not set
      if (near) {
        print(s, 'a');
        print(s, 'b');
      } else if (Math.abs(k - x) > 6 && !s.board) for (const f of ['a', 'b']) if (s[`${f}T`]) {
        gl.deleteTexture(s[`${f}T`]);
        s[`${f}T`] = null;
        s[`${f}B`] = false;
      }
      for (const f of ['a', 'b']) if (s[`${f}T`]) s[`${f}On`] += (1 - s[`${f}On`]) * (1 - Math.exp(-dt / 260));
    }
    // where the reader's eye is: over the cover, over the spread, or on phones over one page and then the other
    const opened = smooth(clamp(x));
    let cx = 0.5 * (1 - opened);
    if (narrow) {
      const f = q.f;
      const after = q.i + (f > 0.5 ? 1 : 0); // how many sheets are over once this turn has been made
      const side = after < 1 ? 0.5 : smooth(clamp((f - 0.03) / 0.17)) - 0.5;
      cx = q.i < 1 && f <= 0.5 ? 0.5 : f > 0.5 ? -0.5 : side;
    }
    const mx = follow(mouse.x, mouse.tx, dt, 240);
    const my = follow(mouse.y, mouse.ty, dt, 240);
    const wide = narrow ? 1.2 - 0.14 * opened : 1.12 + opened * 1.06; // on a phone the open page fills the width, to be read
    const fov = 0.5;
    const need = Math.max((PH * (narrow ? 1.28 + 0.2 * (1 - opened) : 1.55)) / (2 * Math.tan(fov / 2)), wide / (2 * Math.tan(fov / 2) * asp)); // on a phone the shut book stands a little smaller, its ribbon clear of the controls
    const d = follow(eye.d, need, dt, 420);
    const ex = follow(eye.x, cx, dt, narrow ? 230 : 380);
    const lift = 0.22 + 0.10 * (1 - opened);
    const e = [ex + mx * 0.16, -d * Math.sin(lift) + my * -0.12, d * Math.cos(lift)];
    VP = mul(persp(fov, asp, 0.1, 30), look(e, [ex + mx * 0.16, (narrow ? -0.03 * (1 - opened) - 0.11 * opened : -0.012) + my * -0.12, 0])); // and stands a little high, clear of the controls under it // the pointer pans the eye, it never turns it, so one page is never nearer than the other
    lamp += (1 - lamp) * (1 - Math.exp(-dt / 900));
    const light = [-1.35 + mx * 0.5, 1.3 - my * 0.4, 2.0];
    gl.viewport(0, 0, cw, ch);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(deskP.p);
    gl.uniformMatrix4fv(deskP.u.uVP, false, VP);
    gl.uniformMatrix4fv(deskP.u.uBake, false, bake);
    gl.uniform1i(deskP.u.uTex, 2);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, wood);
    gl.uniform1f(deskP.u.uOpenL, clamp(x * 1.2));
    gl.uniform1f(deskP.u.uOpenR, 1);
    gl.uniform1f(deskP.u.uLamp, lamp);
    gl.bindVertexArray(desk);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const { u } = pageP;
    gl.useProgram(pageP.p);
    gl.uniformMatrix4fv(u.uVP, false, VP);
    gl.uniform3fv(u.uEye, e);
    gl.uniform3fv(u.uLight, light);
    gl.uniform1i(u.uA, 0);
    gl.uniform1i(u.uB, 1);
    gl.uniform1f(u.uLamp, lamp);
    gl.uniform2f(u.uGl, mx, my);
    follow(hl, hl.on, dt, 80);
    gl.uniform4fv(u.uHl, hl.rect);
    follow(peel.r, peel.tr, dt, 210);
    follow(peel.l, peel.tl, dt, 210);
    // the sheet in the air, and the shade it throws
    const inAir = Math.floor(x);
    const a = x - inAir;
    const th = a * Math.PI;
    gl.uniform1f(u.uTip, Math.cos(th) + (Math.abs(Math.cos(th)) < 0.001 ? 0.001 : 0));
    gl.bindVertexArray(vao);
    const under = BOARD; // the back board lies beneath everything
    for (const [k, s] of sheets.entries()) {
      let g = k === N - 1 ? 0 : clamp(x - k);
      const still = Math.abs(x - Math.round(x)) < 0.02;
      if (still && k === Math.round(x) && k < N - 1) g = Math.max(g, peel.r.x);
      if (still && k === Math.round(x) - 1) g = Math.min(g, 1 - peel.l.x);
      const moving = g > 0 && g < 1;
      gl.uniform1f(u.uTurn, g);
      gl.uniform1f(u.uCurl, s.board ? 0.0 : 1.55);
      gl.uniform1f(u.uRest, s.board ? 0.0 : 0.42 * clamp((x - 1) * 1.6) * clamp((ENDS - x) * 1.6)); // flat where a page faces a board, so the two stay one size
      gl.uniform1f(u.uThick, k === N - 1 ? boardR(x) : k === 0 ? BOARD + (boardL(x) - BOARD * 1.02) * g : SH); // a board under a thin side stands up to the level
      gl.uniform1f(u.uW, s.board ? PW * 1.022 : PW);
      gl.uniform1f(u.uH, s.board ? PH * 1.026 : PH);
      gl.uniform1f(u.uBaseR, k === N - 1 ? 0 : k === 0 ? under + (N - 2) * SH + SH : topR(k, x) - SH);
      gl.uniform1f(u.uBaseL, k === 0 ? boardL(x) : faceL(k, x));
      gl.uniform1f(u.uBoard, s.board ?? 0);
      gl.uniform1f(u.uShade, moving ? 0 : Math.sin(th));
      gl.uniform2f(u.uHf, k === hl.sheet ? hl.x : 0, hl.face);
      gl.uniform1f(u.uOnA, s.aT ? s.aOn : 0);
      gl.uniform1f(u.uOnB, s.bT ? s.bOn : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, s.aT ?? blank);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, s.bT ?? blank);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    }
    // the ribbon lies on top of the sheet that was kept, and goes over with it
    {
      const r = rib2;
      if (r.dir === 0 && ribTo !== ribAt) { r.dir = 1; r.t = 0; }
      else if (r.dir === 1 && ribTo === ribAt) { r.dir = -1; r.t = RIB_IN * (1 - clamp(r.t / RIB_OUT)); r.back = true; } // changed its mind: back in where it was
      else if (r.dir === -1 && ribTo !== ribAt) { r.dir = 1; r.t = RIB_OUT * (1 - clamp(r.t / RIB_IN)); }
      r.t += dt;
      if (r.dir === 1) {
        const k = smooth(clamp(r.t / RIB_OUT));
        r.fade = 1 - k;
        r.dy = 0.42 * k;
        if (r.t >= RIB_OUT) { ribAt = ribTo; r.dir = -1; r.t = 0; r.back = false; }
      } else if (r.dir === -1) {
        const k = smooth(clamp(r.t / RIB_IN));
        r.fade = k;
        r.dy = (r.back ? 0.42 : -0.16) * (1 - k); // laid in from above, the way a ribbon is drawn down into a book
        if (r.t >= RIB_IN) { r.dir = 0; r.dy = 0; r.fade = 1; }
      }
    }
    {
      const g = clamp(x - ribAt);
      const ang = g * Math.PI;
      const out = 0.05;
      const right = topR(ribAt, x);
      const left = faceL(ribAt, x);
      const lift = Math.sin(ang) * out;
      const bow = 0.028 * (1 - g) * clamp((x - ribAt + 1) * 2 - 1); // a leaf at rest stands up a little beside the spine
      gl.useProgram(ribP.p);
      gl.uniformMatrix4fv(ribP.u.uVP, false, VP);
      gl.uniform3f(ribP.u.uAt, Math.cos(ang) * out, 0, right + (left - right) * smooth(g) + lift + (g < 0.5 ? bow : 0));
      gl.uniform1f(ribP.u.uDy, rib2.dy);
      gl.uniform1f(ribP.u.uLamp, lamp);
      gl.uniform1f(ribP.u.uFade, rib2.fade);
      gl.uniform3fv(ribP.u.uLight, light);
      gl.uniform3fv(ribP.u.uEye, e);
      gl.uniform1i(ribP.u.uTex, 2);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, rib.t);
      gl.bindVertexArray(rib.a);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(ribP.u.uCast, 1);
      gl.drawElements(gl.TRIANGLES, rib.n, gl.UNSIGNED_SHORT, 0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.uniform1f(ribP.u.uCast, 0);
      const ghost = rib2.fade < 0.999;
      if (ghost) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
      }
      gl.drawElements(gl.TRIANGLES, rib.n, gl.UNSIGNED_SHORT, 0);
      if (ghost) {
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }
    // which story is open
    const spread = Math.round(x);
    if (spread !== shown) {
      shown = spread;
      hl.on = 0;
      const q = spreads[spread];
      const s = q?.kind === 'story' ? stories[q.i] : null;
      sec.classList.toggle('has-story', !!s || spread === plate);
      sec.classList.toggle('is-open', spread > 0);
      const said = at.textContent;
      const gi = s ? groups.find((g) => g.id === s.group) : null;
      at.textContent = s ? `${s.groupName} · ${gi.list.indexOf(s) + 1} of ${gi.list.length}` : spread === 0 ? 'Scroll to open' : spread === 1 ? 'Journal' : spread >= 2 && spread <= 4 ? 'Contents' : spread === plate ? 'Plants' : '';
      if (!calm && said !== at.textContent) at.animate([{ opacity: 0, transform: 'translate3d(0,.35em,0)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' });
      if (s) {
        open.href = s.url;
        open.textContent = 'Read this story';
        open.setAttribute('aria-label', `Read: ${s.head}`);
      } else if (spread === plate) {
        open.href = page1;
        open.textContent = 'See the plants';
        open.removeAttribute('aria-label');
      }
      keepLabel();
    }
    const pr = (clamp(x / Math.max(1, ENDS - 1))).toFixed(4);
    if (prog && prog.dataset.p !== pr) { prog.dataset.p = pr; prog.style.transform = `scaleX(${pr})`; }
    const k = (1 - clamp(x * 2.4)).toFixed(3);
    if (intro.dataset.k !== k) {
      intro.dataset.k = k;
      intro.style.opacity = k;
      intro.style.visibility = k > 0.01 ? '' : 'hidden';
      intro.style.transform = `translate3d(0,${((1 - k) * -1.6).toFixed(2)}rem,0)`;
    }
  }

  /* ---- turning by hand ---- */
  // a turn asked for by hand is walked, not jumped: the page is carried there at an even pace with soft ends, so each
  // sheet lifts, crosses and settles on its own curve (see place()); a hand on the wheel or the glass takes over at once
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gliding = 0;
  let aim = null;
  const letGo = () => {
    cancelAnimationFrame(gliding);
    gliding = 0;
    aim = null;
    hush(false);
    removeEventListener('wheel', letGo, true);
    removeEventListener('touchstart', letGo, true);
  };
  const glide = (to) => {
    const b = box(sec);
    const len = b.height - page.h;
    const top = b.top + (to / ENDS) * len;
    if (gliding) letGo();
    const y0 = scrollY;
    const d = top - y0;
    if (Math.abs(d) < 1) return;
    if (calm) return scrollTo({ top, behavior: 'instant' });
    const steps = Math.abs(d) / (len / ENDS);
    const T = Math.min(2600, (tall() ? 1100 : 1300) * (steps < 0.5 ? 0.72 : 1) + Math.max(0, steps - 1) * 340); // across a phone's spread, a shorter walk
    const t0 = performance.now();
    aim = to;
    hush(true);
    addEventListener('wheel', letGo, { capture: true, passive: true });
    addEventListener('touchstart', letGo, { capture: true, passive: true });
    const step = (now) => {
      const k = Math.min(1, (now - t0) / T);
      scrollTo({ top: y0 + d * (0.5 * k + 0.25 * (1 - Math.cos(Math.PI * k))), behavior: 'instant' });
      if (k < 1) gliding = requestAnimationFrame(step);
      else letGo();
    };
    gliding = requestAnimationFrame(step);
  };
  const goTo = (k) => glide(clamp(k, 0, ENDS));
  function keepLabel() {
    const here = Math.max(0, shown);
    const mine = kept && placeOf() === here;
    const back = kept && here < 1;
    sec.classList.toggle('is-kept', !!mine);
    keep.hidden = !spreads[here] && !back;
    const word = back ? 'Back to your page' : mine ? 'Take the bookmark out' : 'Bookmark this page';
    if (keep.lastElementChild.textContent !== word) {
      keep.lastElementChild.textContent = word;
      if (!calm && !keep.hidden) keep.lastElementChild.animate([{ opacity: 0, transform: 'translate3d(.3em,0,0)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    keep.setAttribute('aria-pressed', !!mine);
    toList.hidden = here < 1 || here === 2; // the way back, from anywhere
  }
  keep.addEventListener('click', () => {
    if (kept && shown < 1) return goTo(placeOf());
    kept = kept && placeOf() === shown ? null : nameOf(shown);
    try {
      if (kept) localStorage.setItem(KEY, kept);
      else localStorage.removeItem(KEY);
    } catch { /* kept for this visit only */ }
    ribTo = placeOf();
    keepLabel();
  });
  /* ---- on a phone the contents come up as a sheet: every chapter and story in type that can be read and rows that
     can be touched, each one carrying the book to its page ---- */
  let sheetEl = null;
  const sheetOf = () => {
    if (sheetEl) return sheetEl;
    const d = document.createElement('dialog');
    d.className = 'book__sheet';
    d.setAttribute('aria-label', 'Contents');
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const top = el('div', 'book__sheet-top');
    top.append(el('p', 'book__sheet-k', 'Contents'));
    const x = el('button', 'book__sheet-x');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close contents');
    x.append(el('span', '', '×'));
    top.append(x);
    d.append(top);
    const body = el('div', 'book__sheet-b');
    const to = (k) => { d.close(); goTo(k); };
    groups.forEach((g) => {
      const sec2 = el('section', 'book__sheet-g');
      sec2.append(el('h3', '', g.name), el('p', 'book__sheet-say', g.say));
      const ol = el('ol');
      g.list.forEach((st) => {
        const li = el('li');
        const b = el('button', '', '');
        b.type = 'button';
        b.append(el('span', 'book__sheet-h', st.head), el('small', '', `${st.minutes} min`));
        b.addEventListener('click', () => to(spreadOf(stories.indexOf(st))));
        li.append(b);
        ol.append(li);
      });
      if (g.id === 'plants' && plate > 0) {
        const li = el('li');
        const b = el('button', '', '');
        b.type = 'button';
        b.append(el('span', 'book__sheet-h', 'A plate of our plants'), el('small', '', 'Plate'));
        b.addEventListener('click', () => to(plate));
        li.append(b);
        ol.append(li);
      }
      sec2.append(ol);
      body.append(sec2);
    });
    d.append(body);
    x.addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d);
    return (sheetEl = d);
  };
  toList.addEventListener('click', () => {
    if (!tall()) return goTo(2);
    const d = sheetOf();
    d.showModal();
    d.querySelector('.book__sheet-b').scrollTop = 0;
  });
  const go = (by) => {
    const b = box(sec);
    const len = b.height - page.h;
    const now = aim ?? clamp((page.y - b.top) / len) * ENDS;
    let to;
    if (tall()) {
      // on a phone one page is read at a time, so each spread has two stops: its left page, then its right page (a
      // little way into the spread, where the eye has crossed and the sheet has not yet lifted; see place())
      const RIGHT = 0.22;
      let i = Math.floor(now + 0.04);
      const f = now - i;
      let right = f > 0.11 && f < 0.6;
      if (f >= 0.6) { i += 1; right = false; }
      if (i < 1) right = false;
      // the inside of the front board is plain cloth: the book opens straight to its title page, and closes from it
      if (by > 0) to = i < 1 ? 1 + RIGHT : right ? i + 1 : i + RIGHT;
      else to = right ? (i <= 1 ? 0 : i) : i <= 1 ? 0 : i - 1 + RIGHT;
    } else to = Math.round(now) + by;
    glide(clamp(to, 0, ENDS));
  };
  sec.querySelectorAll('[data-book-go]').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.bookGo))));
  addEventListener('keydown', (e) => {
    const r = sec.getBoundingClientRect();
    if (r.top > innerHeight * 0.4 || r.bottom < innerHeight * 0.6 || e.target.closest('input, textarea, select, dialog')) return;
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
  });
  // where on the book a hand is: which page, and where on the page
  const spot = (e) => {
    const r = canvas.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = 1 - ((e.clientY - r.top) / r.height) * 2;
    const onto = (z) => {
      const [a, b, c] = [VP[0] - nx * VP[3], VP[4] - nx * VP[7], -(VP[8] * z + VP[12] - nx * (VP[11] * z + VP[15]))];
      const [d, f, g] = [VP[1] - ny * VP[3], VP[5] - ny * VP[7], -(VP[9] * z + VP[13] - ny * (VP[11] * z + VP[15]))];
      const k = a * f - b * d;
      return [(c * f - b * g) / k, (a * g - c * d) / k];
    };
    let p = onto(topR(Math.max(0, shown), Math.max(0, shown)));
    if (p[0] < 0 && shown > 0) p = onto(faceL(shown - 1, shown));
    const [x, y] = p;
    // the tail of the ribbon, below the book
    const side0 = turn.x * ENDS > ribAt + 0.5 ? -0.076 : 0.076;
    if (Math.abs(x - side0) < 0.06 && y < -PH / 2 - 0.01 && y > -PH / 2 - 0.22) return { s: 0, tail: true };
    if (Math.abs(y) > PH / 2 || Math.abs(x) > 1.02 || (shown === 0 && x < 0)) return { s: 0 };
    const s = x > 0 ? 1 : -1;
    const sh = s > 0 ? shown : shown - 1;
    const px = (s > 0 ? x : 1 + x) * PXW;
    const py = (0.5 - y / PH) * PXH;
    const pg = sheets[sh]?.[s > 0 ? 'aPg' : 'bPg'];
    const hit = pg?.hits?.find((h) => px > h.x && px < h.x + h.w && py > h.y && py < h.y + h.h);
    return { s: shown === 0 ? 1 : s, hit, sh, face: s > 0 ? 0 : 1, px, py };
  };
  let down = null;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return; // a finger turns pages; only a mouse pans the eye
    mouse.tx = e.clientX / page.w - 0.5;
    mouse.ty = e.clientY / page.h - 0.5;
    if (!VP) return;
    const { s, hit, sh, face, tail, px } = spot(e);
    const kind = tail ? 'ribbon' : hit?.list ? 'list' : hit?.url ? (hit.pic ? 'read' : 'read') : hit?.by ? 'next' : hit?.to ? 'line' : s ? (shown === 0 ? 'open' : s > 0 && shown < ENDS ? 'next' : s < 0 ? 'back' : '') : '';
    const outer = px > PXW * 0.8 && s > 0 ? 1 : px < PXW * 0.2 && s < 0 ? -1 : 0;
    const k2 = outer && kind !== 'list' && kind !== 'line' ? (outer > 0 ? 'next' : 'back') : kind;
    if (k2) {
      canvas.dataset.kind = k2;
      canvas.dataset.cursor = { ribbon: kept ? 'Your page' : 'Contents', list: 'Contents', read: 'Read', open: 'Open' }[k2] ?? '';
    } else {
      delete canvas.dataset.kind;
      delete canvas.dataset.cursor;
    }
    // the corner under the hand lifts, the further out the more
    peel.tr = s > 0 && shown > 0 && shown < ENDS ? 0.012 + 0.05 * clamp((px / PXW - 0.45) / 0.55) : 0;
    peel.tl = s < 0 && shown > 0 ? 0.012 + 0.05 * clamp((0.55 - px / PXW) / 0.55) : 0;
    if (hit && !hit.url && !hit.list && !hit.by) {
      hl.on = 1;
      hl.rect = [hit.x / PXW, hit.y / PXH, (hit.x + hit.w) / PXW, (hit.y + hit.h) / PXH];
      hl.sheet = sh;
      hl.face = face;
    } else hl.on = 0;
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !VP) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    down = null;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
    else if (Math.hypot(dx, dy) < 8) {
      const { s, hit, tail, px } = spot(e);
      const outer = (px > PXW * 0.8 && s > 0) || (px < PXW * 0.2 && s < 0);
      if (tail) goTo(placeOf());
      else if (hit?.list) goTo(2);
      else if (hit?.to) goTo(hit.to);
      else if (tall()) go(hit?.by ?? (e.clientX > page.w / 2 ? 1 : -1)); // on a phone: the right of the screen turns on, the left back
      else if (outer && s && shown > 0) go(s);
      else if (hit?.url) location.href = hit.url;
      else if (hit?.by) go(hit.by);
      else if (s) go(s);
    }
  });
  let lost = false;
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    sec.classList.add('is-flat');
  });
  canvas.addEventListener('pointerleave', () => {
    hl.on = 0;
    peel.tr = peel.tl = 0;
  });
  sec.style.setProperty('--turns', ENDS);
  sec.classList.add('is-ready');
  scene(sec, (dt, t, top, h) => {
    if (lost) return;
    const to = clamp(-top / Math.max(1, h - page.h));
    if (turn.x < 0) turn.x = to;
    draw(t, dt, follow(turn, to, dt, 200));
    // still coming up: the lamp, the ribbon, or a page being printed
    return lamp < 0.995 || rib2.dir !== 0 || ribTo !== ribAt || sheets.some((s) => ['a', 'b'].some((f) => (s[`${f}T`] ? s[`${f}On`] < 0.995 : s[`${f}B`] && !s[`${f}F`])));
  });
}
