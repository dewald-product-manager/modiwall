/* The walk: a private gallery of our walls, in real time. A long dark hall of warm charcoal limewash, our photographs hung
   on both sides in turn, each floated off the wall in a slim bronze frame under its own spot, drifting slowly inside it.
   A polished stone floor reflects them. Scroll walks you through; the camera slows and turns to each piece as you
   reach it, and at the end a last piece hangs beside the way out. */
import { page, scene as onScreen, follow, clamp, smooth } from './frame.js';
import { programs, picture, texture, sized } from './gl.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GAP = 3.6; // metres between stops
const HALF = 2.15; // half width of the hall
const FLOOR = -1.35;
const ROOF = 1.75;
const NEAR = 0.05;
const FAR = 44;
// the end of the hall: a last, larger piece on the left, and on the right, in the plaster, the way out
const HERO = [-1.02, 0.2, 1.8, 1.26]; // centre x, centre y, width, height
const DX0 = 0.62; // the door leaf, a metre wide and 2.2 high, hung on its left
const DX1 = 1.62;
const DTOP = FLOOR + 2.2;
const SX = (DX0 + DX1) / 2; // the lit sign above it
const SY = DTOP + 0.27;
const n2 = (v) => v.toFixed(3);

const WALL_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec2 aUv;
uniform mat4 uVP; uniform float uFlip;
out vec3 vP; out vec2 vUv;
void main(){ vP = aP; vUv = aUv; vec3 p = aP; if (uFlip > .5) p.y = ${(FLOOR * 2).toFixed(2)} - p.y; gl_Position = uVP * vec4(p, 1.); }`;

const COMMON = `
precision highp float;
const vec3 FOG = vec3(.020, .033, .027);
uniform vec3 uCam; uniform float uT, uFlip;
// a fine line drawn the width the screen can show: soft over one pixel, and fading rather than crawling once it is
// thinner than a pixel (d: distance to the line, w: its half width, both in the same units)
float aline(float d, float w){ float fw = max(fwidth(d), 1e-6); return smoothstep(w + fw, w - fw, d) * clamp(w * 2. / fw, 0., 1.); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
// mist that lies along the floor and drifts
vec3 mist(vec3 p){ float d = distance(p, uCam); float n = soft(p.xz * vec2(.9, .55) + vec2(uT * .05, uT * .11)) * .6 + soft(p.xz * 2.1 - vec2(uT * .09, uT * .04)) * .4; return vec3(.050, .066, .054) * smoothstep(.25, .85, n) * exp(-(p.y - (-1.35)) * 2.3) * (1. - exp(-d * .16)) * smoothstep(26., 6., d); }
float fogOf(vec3 p){ return 1. - exp(-pow(distance(p, uCam) * .046, 1.6)); }
vec3 film(vec3 c){ c *= vec3(1.26, 1.24, 1.22); c = c * (c * 2.51 + .03) / (c * (c * 2.43 + .59) + .14); return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 lin(vec3 c, float s){ return pow(c, vec3(2.4)) * s; }
`;

/* kind 0 side wall, 1 ceiling, 2 end wall, 7 the door leaf, 9 its frame, pull and threshold, 10 the exit sign */
const WALL_FS = `#version 300 es
${COMMON}
in vec3 vP; in vec2 vUv;
uniform int uKind; uniform float uStops, uSide; uniform vec4 uPic[64], uHero;
out vec4 o;
float sbox(vec2 p, vec2 a, vec2 b){ vec2 d = abs(p - (a + b) * .5) - (b - a) * .5; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float sseg(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
// deep warm charcoal limewash: soft clouds of the brush, a fine tooth, never flat
vec3 plaster(vec2 p){
  float n = soft(p * vec2(1.7, 2.3)) * .5 + soft(p * vec2(6.1, 7.3)) * .3 + soft(p * vec2(23., 29.)) * .2;
  return vec3(.034, .029, .025) * (.80 + .34 * n);
}
// what a framing spot does to the wall round one piece: a soft pool the size of the frame, its scallop above, and the
// deep, soft shadow the piece throws down onto the wall it floats off
vec3 spot(vec2 q, vec2 hs, vec3 base, inout float shade){
  float d = length(max(abs(q) - hs - vec2(.10, .12), 0.));
  float pool = exp(-d * d * 30.) * (.85 + .15 * smoothstep(-hs.y, hs.y, q.y));
  float up = q.y - hs.y;
  float scal = exp(-pow(q.x / (hs.x * .55 + .12 + max(up, 0.) * .45), 2.) * 1.6) * smoothstep(1.4, .1, up) * smoothstep(-.05, .15, up);
  vec2 sq = q - vec2(0., -.065);
  float sd = length(max(abs(sq) - hs, 0.));
  shade = max(shade, exp(-sd * 18.) * .72 * step(0., -q.y + hs.y + .02));
  return base * vec3(1.32, 1.12, .86) * (pool * 2.2 + scal * .9);
}
void main(){
  vec3 col; float fog = fogOf(vP);
  if (uKind == 1) {
    // the ceiling: dark plaster, one fine line of light recessed down its middle, a shadow gap where it meets the walls,
    // and above each piece the small bronze-trimmed spot that lights it
    float x = vP.x;
    col = vec3(.011, .010, .009) * (.85 + .3 * soft(vP.xz * 1.3));
    col += vec3(1.0, .90, .72) * 2.2 * aline(abs(x), .013);
    col += vec3(1.0, .88, .68) * .05 * exp(-abs(x) * 9.);
    col *= 1. - .85 * smoothstep(${n2(HALF - 0.05)}, ${n2(HALF - 0.035)}, abs(x));
    float i = floor(-vP.z / ${n2(GAP)} + .5);
    for (int k = -1; k <= 1; k++) {
      float n = i + float(k); if (n < 0. || n > uStops - .5) continue;
      float sd = mod(n, 2.) > .5 ? 1. : -1.;
      float r = length(vec2(x - sd * ${n2(HALF - 0.75)}, vP.z + n * ${n2(GAP)}));
      col = mix(col, vec3(.06, .045, .03), smoothstep(.052, .048, r));
      col = mix(col, vec3(1.1, .95, .74) * 1.4, smoothstep(.026, .022, r));
    }
  } else if (uKind == 2) {
    // the end wall: the same plaster, the hero piece under its spot, and the soft light of the sign over the door
    col = plaster(vP.xy);
    float shade = 0.;
    col += spot(vP.xy - uHero.xy, uHero.zw * .5, col, shade);
    col *= 1. - shade;
    vec2 sd = (vP.xy - vec2(${n2(SX)}, ${n2(SY)})) / vec2(.6, .32); col += vec3(.30, .42, .28) * .04 * exp(-dot(sd, sd));
    col *= .45 + .4 * smoothstep(${n2(FLOOR)}, ${n2(ROOF)}, vP.y);
    float sk = vP.y - ${n2(FLOOR)};
    col = mix(col, vec3(.006, .006, .006), aline(abs(sk - .077), .007));
    col = mix(col, vec3(.020, .018, .016), step(sk, .07));
  } else if (uKind == 7) {
    // the way out: a leaf of dark bronze, set back in its frame and hung on the left, two hinges, a fine shadow gap all
    // round, and the light of the room beyond in the line beneath it
    vec2 q = vUv;
    float brush = hash(vec2(floor(vP.x * 1800.), 5.)) * .08 + soft(vec2(vP.x * 70., vP.y * 1.2)) * .10 + .88;
    float low = smoothstep(.55, 1., q.y);
    float slide = exp(-pow(q.x - .5 - (uCam.x - vP.x) * .3, 2.) * 7.);
    vec3 bronze = vec3(.058, .043, .028) * brush * (.82 + .4 * low) * (.75 + .5 * slide);
    float gap = max(max(smoothstep(.012, .0, q.x), smoothstep(.988, 1., q.x)), smoothstep(.007, .0, q.y));
    col = bronze * (1. - gap * .85);
    float hk = smoothstep(.02, .008, q.x) * (step(abs(q.y - .11), .032) + step(abs(q.y - .84), .032));
    col = mix(col, vec3(.15, .115, .075), hk);
    col *= 1. - .32 * smoothstep(.07, .0, abs(q.x - .87)) * smoothstep(.28, .34, q.y) * smoothstep(.72, .66, q.y);
    col += vec3(.85, .80, .58) * .55 * smoothstep(.986, 1., q.y);
  } else if (uKind == 9) {
    // the door's frame, its pull and threshold: satin dark bronze, the edges catching the light
    float brush = hash(vec2(floor((vP.x + vP.z) * 900.), floor(vP.y * 3.))) * .1 + .9;
    col = vec3(.070, .052, .034) * brush * (.7 + .6 * smoothstep(${n2(FLOOR)}, ${n2(ROOF)}, vP.y));
    float edge = max(smoothstep(.09, 0., min(vUv.x, 1. - vUv.x)), smoothstep(.09, 0., min(vUv.y, 1. - vUv.y)));
    col += vec3(.09, .07, .045) * edge * .55;
    vec2 sd = (vP.xy - vec2(${n2(SX)}, ${n2(SY)})) / vec2(.5, .3); col += vec3(.25, .35, .22) * .07 * exp(-dot(sd, sd));
  } else if (uKind == 10) {
    // EXIT, in a slim lit sign: soft white-green letters on dark glass, quiet enough for a gallery
    vec2 c = vUv * vec2(32., 11.);
    float d = sbox(c, vec2(6.8, 3.), vec2(7.5, 8.));
    d = min(d, sbox(c, vec2(6.8, 3.), vec2(10.2, 3.7)));
    d = min(d, sbox(c, vec2(6.8, 5.15), vec2(9.6, 5.85)));
    d = min(d, sbox(c, vec2(6.8, 7.3), vec2(10.2, 8.)));
    d = min(d, sseg(c, vec2(12.15, 3.35), vec2(14.85, 7.65), .36));
    d = min(d, sseg(c, vec2(14.85, 3.35), vec2(12.15, 7.65), .36));
    d = min(d, sbox(c, vec2(18.15, 3.), vec2(18.85, 8.)));
    d = min(d, sbox(c, vec2(21.8, 3.), vec2(25.2, 3.7)));
    d = min(d, sbox(c, vec2(23.15, 3.), vec2(23.85, 8.)));
    float aa = max(fwidth(d), .05);
    float g = smoothstep(aa, -aa, d);
    float frame = max(smoothstep(.6, .3, min(c.x, 32. - c.x)), smoothstep(.6, .3, min(c.y, 11. - c.y)));
    col = vec3(.006, .008, .007) + vec3(.62, .80, .58) * g + vec3(.10, .16, .10) * exp(-max(d, 0.) * .9) * .5;
    col = mix(col, vec3(.07, .055, .035), frame);
  } else {
    // a side wall: plaster, each piece in its own pool of light, dim between; a fine bronze reveal halfway between stops,
    // and a shadow-gap skirting
    col = plaster(vec2(vP.z, vP.y));
    float i = floor(-vP.z / ${n2(GAP)} + .5), shade = 0.;
    vec3 lit = vec3(0.);
    for (int k = -1; k <= 1; k++) {
      float n = i + float(k);
      if (n < 0. || n > uStops - .5) continue;
      float sd = mod(n, 2.) > .5 ? 1. : -1.;
      if (sd != uSide) continue;
      vec4 P = uPic[int(min(n, 63.))];
      vec2 q = vec2((-vP.z - n * ${n2(GAP)}) * -uSide, vP.y - P.z);
      lit += spot(q, P.xy * .5, col, shade);
    }
    col = (col * (.30 + .28 * smoothstep(${n2(FLOOR)}, ${n2(ROOF)}, vP.y)) + lit * 1.1) * (1. - shade);   // dim between the pieces
    float t = mod(-vP.z - ${n2(GAP / 2)}, ${n2(GAP)}), rv = min(t, ${n2(GAP)} - t);
    col = mix(col, vec3(.004, .004, .004), aline(rv, .0045));
    col += vec3(.05, .037, .024) * aline(abs(rv - .0075), .0016) * (.5 + .5 * smoothstep(${n2(FLOOR)}, ${n2(ROOF)}, vP.y));
    float sk = vP.y - ${n2(FLOOR)};
    col = mix(col, vec3(.004, .004, .004), aline(abs(sk - .077), .007));
    col = mix(col, vec3(.020, .018, .016) + vec3(.03, .022, .014) * aline(abs(sk - .062), .003), step(sk, .07));
    col *= 1. + .25 * pow(1. - abs(normalize(vP - uCam).x), 3.);
  }
  vec3 c = mix(film(col), FOG, fog) + mist(vP);
  o = vec4(c + (hash(gl_FragCoord.xy) - .5) / 220., 1.);
}`;

const PIC_FS = `#version 300 es
${COMMON}
in vec3 vP; in vec2 vUv;
uniform sampler2D uTex; uniform float uOn, uHot, uK; uniform vec4 uCrop;
out vec4 o;
void main(){
  if (uOn < -.5) {                                       // the frame: slim satin dark bronze, its edge catching the spot
    float sh = .5 + .5 * sin(vP.z * 3.1 + vP.y * 2.3 + uCam.z * 1.4 + vP.x * 2.);
    vec3 b = mix(vec3(.040, .030, .020), vec3(.26, .19, .12), sh * sh * .55) * (.85 + uHot * .6);
    b = mix(b, FOG, fogOf(vP)); o = vec4(b, 1.); return;
  }
  // a slow drift inside the frame, each piece on its own course: never still, never hurried
  float s = 1.05 + .015 * sin(uT * .06 + uK * 1.7);
  vec2 pan = vec2(sin(uT * .041 + uK * 2.3), cos(uT * .033 + uK * 1.1)) * (1. - 1. / s) * .44;
  vec2 uv = uCrop.xy + uCrop.zw * .5 + (vUv - .5) * uCrop.zw / s + pan * uCrop.zw;
  vec3 col = uOn > 0. ? texture(uTex, uv, uFlip > .5 ? 1.5 : -.35).rgb : vec3(.030, .030, .028);
  col = mix(vec3(.030, .030, .028), col, uOn);
  // lit by its own spot: warm, even, the faintest fall-off to the corners and a touch brighter at the top
  vec2 c = vUv - .5;
  float l = 1.04 - .22 * dot(c, c) + .06 * (.5 - vUv.y);
  col *= vec3(1.03, 1.0, .95) * l * (.97 + uHot * .14);
  col = mix(col, FOG, fogOf(vP) * .9);
  o = vec4(col, 1.);
}`;

const FLOOR_FS = `#version 300 es
${COMMON}
in vec3 vP; in vec2 vUv;
uniform sampler2D uMirror; uniform vec2 uView; uniform float uStops; uniform vec4 uPic[64];
out vec4 o;
void main(){
  // polished dark stone in large slabs, a faint warm vein, the joints hairline
  vec2 fp = vec2(vP.z, vP.x);
  vec2 tile = vec2(1.2, .72), ti = floor(fp / tile), tf = fract(fp / tile);
  float seam = max(aline(min(tf.x, 1. - tf.x) * tile.x, .0016), aline(min(tf.y, 1. - tf.y) * tile.y, .0016));
  float r = hash(ti);
  float vn = soft(fp * vec2(1.1, 2.3) + r * 40.) + .5 * soft(fp * vec2(3.7, 5.1) - r * 17.);
  float vein = smoothstep(.02, .0, abs(vn - .78)) * .6 + smoothstep(.008, .0, abs(vn - .66)) * .3;
  vec3 base = vec3(.017, .016, .014) * (.9 + .2 * r) + vec3(.07, .058, .045) * vein * .07;
  base *= 1. - seam * .55;
  // the light of each piece's spot, spilling onto the floor at the foot of its wall
  float i = floor(-vP.z / ${n2(GAP)} + .5); float pool = 0.;
  for (int k = -1; k <= 1; k++) {
    float n = i + float(k); if (n < 0. || n > uStops - .5) continue;
    float sd = mod(n, 2.) > .5 ? 1. : -1.;
    vec4 P = uPic[int(min(n, 63.))];
    vec2 q = vec2(vP.x - sd * ${n2(HALF - 0.35)}, vP.z + n * ${n2(GAP)});
    pool += exp(-q.x * q.x * 5. - q.y * q.y / (P.x * P.x * .35 + .1));
  }
  base += vec3(.16, .12, .08) * pool * .35;
  vec3 v = normalize(uCam - vP);
  float dist = distance(uCam, vP);
  float grain = soft(fp * 9.) - .5;
  vec2 st = gl_FragCoord.xy / uView + vec2(grain * .006, grain * .012);
  float lod = clamp(.4 + dist * .18, .4, 3.);
  vec3 m = textureLod(uMirror, st, lod).rgb * .6 + textureLod(uMirror, st + vec2(0., .008), lod + .9).rgb * .26 + textureLod(uMirror, st - vec2(0., .012), lod + 1.6).rgb * .14;
  float f = .14 + .70 * pow(1. - max(v.y, 0.), 2.6);
  f *= 1. - seam * .4;
  vec3 c = film(base) * (1. - f * .4) + m * f * .78;
  c = mix(c, FOG, fogOf(vP)) + mist(vP) * .8;
  o = vec4(c + (hash(gl_FragCoord.xy) - .5) / 220., 1.);
}`;

const GLOW_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aU; uniform mat4 uVP; out vec3 vP, vU;
void main(){ vP = aP; vU = aU; gl_Position = uVP * vec4(aP, 1.); }`;
/* light hanging in the air: 0 a spot's beam, 2 about the line in the ceiling, 3 the light under the way out */
const GLOW_FS = `#version 300 es
${COMMON}
in vec3 vP, vU; out vec4 o;
void main(){
  float x = abs(vU.x * 2. - 1.), y = vU.y, a; vec3 c = vec3(1., .86, .64);
  if (vU.z < .5) { a = pow(1. - x, 1.6) * smoothstep(.0, .3, y) * smoothstep(1., .5, y) * .05; }
  else if (vU.z < 2.5) { a = pow(1. - x, 2.6) * .07; c = vec3(1., .92, .78); }
  else { a = smoothstep(1., .25, x) * pow(1. - y, 2.6) * .30; c = vec3(.85, .82, .62); }   // the light from under the way out, along the floor
  float n = soft(vec2(vP.z * 1.3, vP.y * 2.)) * .6 + soft(vec2(vP.z * 4., vP.y * 5.)) * .4;   // the air has grain, but is still
  a *= .55 + .9 * n;                                                     // air is never still
  float d = distance(vP, uCam); a *= smoothstep(.35, 1.5, d) * (1. - fogOf(vP));
  o = vec4(c * a, 0.);
}`;
const DUST_VS = `#version 300 es
layout(location=0) in vec4 aD;
uniform mat4 uVP; uniform vec3 uCam; uniform float uT, uPx;
out float vA;
void main(){
  vec3 p = aD.xyz;
  p.x += sin(uT * .13 + aD.w * 31.) * .4; p.y += sin(uT * .11 + aD.w * 17.) * .3;
  p.z = uCam.z - mod(aD.z + uT * .05 + uCam.z * -1., 9.) ;
  gl_Position = uVP * vec4(p, 1.);
  float d = distance(p, uCam);
  gl_PointSize = clamp((2. + aD.w * 5.) * uPx / d, 1., 16. * uPx);
  vA = smoothstep(.3, 1.4, d) * smoothstep(8.5, 3., d) * (.05 + .13 * aD.w) * (.6 + .4 * sin(uT * .7 + aD.w * 50.));
}`;
const DUST_FS = `#version 300 es
precision mediump float; in float vA; out vec4 o;
void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = exp(-r*r*3.4) * vA; o = vec4(vec3(1., .93, .78) * a, a); }`;

/* ---- small matrix helpers, column major ---- */
const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const persp = (fov, asp) => {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (FAR + NEAR) / (NEAR - FAR), -1, 0, 0, (2 * FAR * NEAR) / (NEAR - FAR), 0]);
};
const viewM = (x, y, z, yaw, pitch) => {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  // view = pitch * yaw * translate; positive yaw looks right, positive pitch looks up
  const r = new Float32Array([cy, -sp * sy, -cp * sy, 0, 0, cp, -sp, 0, sy, sp * cy, cp * cy, 0, 0, 0, 0, 1]);
  const t = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1]);
  return mul(r, t);
};

export async function initCorridor(sec, frames, open) {
  const stage = sec.querySelector('[data-hall]');
  const canvas = sec.querySelector('[data-hall-canvas]');
  const words = sec.querySelector('[data-hall-words]');
  const spare = [...words.children];
  const meter = sec.querySelector('[data-hall-meter]');
  const last = sec.querySelector('[data-hall-end]');
  const out = sec.querySelector('[data-hall-out]');
  const soon = sec.querySelector('[data-hall-soon]');
  const fail = () => {
    sec.classList.add('is-flat');
    return { filter() {} };
  };
  if (reduced) return fail();
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return fail();

  let wallP;
  let picP;
  let floorP;
  let dustP;
  let glowP;
  try {
    const making = programs(gl, [[WALL_VS, WALL_FS], [WALL_VS, PIC_FS], [WALL_VS, FLOOR_FS], [DUST_VS, DUST_FS], [GLOW_VS, GLOW_FS]], 'hall');
    [wallP, picP, floorP, dustP, glowP] = await making;
  } catch {
    return fail();
  }
  // what the floor sees
  const mirror = { t: gl.createTexture(), f: gl.createFramebuffer(), d: gl.createRenderbuffer(), w: 0, h: 0 };
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
  const glowVao = gl.createVertexArray();
  gl.bindVertexArray(glowVao);
  const glowB = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, glowB);
  for (const k of [0, 1]) {
    gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 24, k * 12);
  }
  let glowN = 0;
  const dustVao = gl.createVertexArray();
  gl.bindVertexArray(dustVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const N = 150;
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...Array(N)].flatMap(() => [(Math.random() - 0.5) * 3.6, FLOOR + Math.random() * 2.8, Math.random() * 9, Math.random()])), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const all = frames.map((a, i) => ({ a, i, place: a.closest('[data-place]').dataset.place, title: a.dataset.title, where: a.dataset.where, ratio: Number(a.dataset.ratio), src: innerWidth * Math.min(2, devicePixelRatio || 1) > 1700 ? a.dataset.hangL : a.dataset.hang, tex: null, on: 0, hot: 0 }));
  let list = all;
  let dirty = true;
  const quads = {}; // name -> [first vertex, count]
  const picData = new Float32Array(256); // each piece's width, height and centre height, for the light on the walls and floor
  // the last piece, kept whichever pieces the filter shows
  const hero = { ...all[0], tex: null, on: 0, hot: 0, busy: false };

  function geometry() {
    const v = [];
    const quad = (name, a, b, c, d, uv = [0, 0, 1, 0, 0, 1, 1, 1]) => {
      quads[name] = v.length / 5;
      [a, b, c, d].forEach((p, i) => v.push(...p, uv[i * 2], uv[i * 2 + 1]));
    };
    const z0 = GAP * 1.5;
    const z1 = -(list.length * GAP + 3.0);
    quad('left', [-HALF, ROOF, z0], [-HALF, ROOF, z1], [-HALF, FLOOR, z0], [-HALF, FLOOR, z1]);
    quad('right', [HALF, ROOF, z0], [HALF, ROOF, z1], [HALF, FLOOR, z0], [HALF, FLOOR, z1]);
    quad('roof', [-HALF, ROOF, z0], [HALF, ROOF, z0], [-HALF, ROOF, z1], [HALF, ROOF, z1]);
    quad('floor', [-HALF, FLOOR, z0], [HALF, FLOOR, z0], [-HALF, FLOOR, z1], [HALF, FLOOR, z1]);
    // the end wall, the last piece on it, and the way out
    quad('end', [-HALF, ROOF, z1], [HALF, ROOF, z1], [-HALF, FLOOR, z1], [HALF, FLOOR, z1]);
    quads.endZ = z1;
    quads.frame = [];
    quads.rims = [];
    // a piece floated 45 mm off its wall in a slim bronze frame: the face, its border, and the four returns to the wall
    const hangPiece = (nm, c, u, w, h, wallAt, out) => {
      // c: centre on the wall plane; u: the wall's left-to-right direction as seen; out: the wall's normal into the hall
      const P = (a, b, d) => [c[0] + u[0] * a + out[0] * d, c[1] + b, c[2] + u[2] * a + out[2] * d];
      const g = 0.016;
      const df = 0.045;
      quad(`${nm}p`, P(-w / 2, h / 2, df), P(w / 2, h / 2, df), P(-w / 2, -h / 2, df), P(w / 2, -h / 2, df));
      quad(`${nm}b`, P(-w / 2 - g, h / 2 + g, df - 0.006), P(w / 2 + g, h / 2 + g, df - 0.006), P(-w / 2 - g, -h / 2 - g, df - 0.006), P(w / 2 + g, -h / 2 - g, df - 0.006));
      const e = [[-w / 2 - g, h / 2 + g], [w / 2 + g, h / 2 + g], [w / 2 + g, -h / 2 - g], [-w / 2 - g, -h / 2 - g]];
      for (let k = 0; k < 4; k++) {
        const [a0, b0] = e[k];
        const [a1, b1] = e[(k + 1) % 4];
        quad(`${nm}r${k}`, P(a0, b0, df - 0.006), P(a1, b1, df - 0.006), P(a0, b0, 0.001), P(a1, b1, 0.001));
        quads.rims.push([quads[`${nm}r${k}`], nm]);
      }
      return [P(-w / 2, h / 2, df), P(w / 2, h / 2, df), P(-w / 2, -h / 2, df), P(w / 2, -h / 2, df)];
    };
    hangPiece('hero', [HERO[0], HERO[1], z1], [1, 0, 0], HERO[2], HERO[3], z1, [0, 0, 1]);
    {
      const cover = hero.ratio / (HERO[2] / HERO[3]);
      const du = cover > 1 ? (1 - 1 / cover) / 2 : 0;
      const dv = cover < 1 ? (1 - cover) / 2 : 0;
      hero.crop = [du, dv, 1 - 2 * du, 1 - 2 * dv];
    }
    {
      const zd = z1 + 0.004;
      const zA = z1 + 0.04;
      const fw = 0.06;
      quad('door', [DX0, DTOP, zd], [DX1, DTOP, zd], [DX0, FLOOR, zd], [DX1, FLOOR, zd]);
      const fr = (nm, ...q) => {
        quad(nm, ...q);
        quads.frame.push(quads[nm]);
      };
      fr('daL', [DX0 - fw, DTOP + fw, zA], [DX0, DTOP + fw, zA], [DX0 - fw, FLOOR, zA], [DX0, FLOOR, zA]);
      fr('daR', [DX1, DTOP + fw, zA], [DX1 + fw, DTOP + fw, zA], [DX1, FLOOR, zA], [DX1 + fw, FLOOR, zA]);
      fr('daT', [DX0, DTOP + fw, zA], [DX1, DTOP + fw, zA], [DX0, DTOP, zA], [DX1, DTOP, zA]);
      fr('drL', [DX0, DTOP, zA], [DX0, DTOP, zd], [DX0, FLOOR, zA], [DX0, FLOOR, zd]);
      fr('drR', [DX1, DTOP, zd], [DX1, DTOP, zA], [DX1, FLOOR, zd], [DX1, FLOOR, zA]);
      fr('drT', [DX0, DTOP, zd], [DX1, DTOP, zd], [DX0, DTOP, zA], [DX1, DTOP, zA]);
      fr('doL', [DX0 - fw, DTOP + fw, z1], [DX0 - fw, DTOP + fw, zA], [DX0 - fw, FLOOR, z1], [DX0 - fw, FLOOR, zA]);
      fr('doR', [DX1 + fw, DTOP + fw, zA], [DX1 + fw, DTOP + fw, z1], [DX1 + fw, FLOOR, zA], [DX1 + fw, FLOOR, z1]);
      fr('dth', [DX0 - 0.02, FLOOR + 0.004, zA + 0.03], [DX1 + 0.02, FLOOR + 0.004, zA + 0.03], [DX0 - 0.02, FLOOR + 0.004, z1], [DX1 + 0.02, FLOOR + 0.004, z1]);
      const px = DX1 - 0.135;
      const pz = zd + 0.055;
      fr('dpF', [px - 0.014, FLOOR + 1.47, pz], [px + 0.014, FLOOR + 1.47, pz], [px - 0.014, FLOOR + 0.7, pz], [px + 0.014, FLOOR + 0.7, pz]);
      fr('dpL', [px - 0.014, FLOOR + 1.47, zd], [px - 0.014, FLOOR + 1.47, pz], [px - 0.014, FLOOR + 0.7, zd], [px - 0.014, FLOOR + 0.7, pz]);
      fr('dpR', [px + 0.014, FLOOR + 1.47, pz], [px + 0.014, FLOOR + 1.47, zd], [px + 0.014, FLOOR + 0.7, pz], [px + 0.014, FLOOR + 0.7, zd]);
      quad('sign', [SX - 0.16, SY + 0.055, z1 + 0.03], [SX + 0.16, SY + 0.055, z1 + 0.03], [SX - 0.16, SY - 0.055, z1 + 0.03], [SX + 0.16, SY - 0.055, z1 + 0.03]);
      fr('sgB', [SX - 0.16, SY - 0.055, z1 + 0.03], [SX + 0.16, SY - 0.055, z1 + 0.03], [SX - 0.16, SY - 0.055, z1], [SX + 0.16, SY - 0.055, z1]);
      quads.doorAt = [SX, FLOOR + 1.0, zA];
      quads.soonAt = [HERO[0], HERO[1] + HERO[3] / 2 + 0.24, z1 + 0.05];
    }
    // the pieces, in turn on the left and the right, generous, each cropped to its frame and never stretched
    picData.fill(0);
    list.forEach((f, n) => {
      const side = n % 2 ? 1 : -1;
      const h = f.ratio > 1 ? 1.5 : 1.86;
      const w = Math.min(2.55, h * Math.min(1.6, Math.max(0.66, f.ratio)));
      const z = -n * GAP;
      const y = 0.16;
      const cover = f.ratio / (w / h);
      const du = cover > 1 ? (1 - 1 / cover) / 2 : 0;
      const dv = cover < 1 ? (1 - cover) / 2 : 0;
      f.crop = [du, dv, 1 - 2 * du, 1 - 2 * dv];
      // seen from inside the hall, left to right: on the left wall that runs toward -z, on the right toward +z
      f.box = hangPiece(`f${n}`, [side * HALF, y, z], [0, 0, side < 0 ? -1 : 1], w, h, side * HALF, [-side, 0, 0]);
      if (n < 64) picData.set([w, h, y, 0], n * 4);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const g = [];
    const sheet = (kind, a, b, c, d) => {
      for (const [p, x, y] of [[a, 0, 0], [b, 1, 0], [c, 0, 1], [c, 0, 1], [b, 1, 0], [d, 1, 1]]) g.push(...p, x, y, kind);
    };
    list.forEach((f, n) => {
      const z = -n * GAP;
      const sd = n % 2 ? 1 : -1;
      const [w, h, y] = [picData[n * 4] || 2, picData[n * 4 + 1] || 1.6, 0.16];
      const fx = sd * (HALF - 0.75);
      const px = sd * (HALF - 0.08);
      sheet(0, [fx, ROOF, z - 0.05], [fx, ROOF, z + 0.05], [px, y - h * 0.5, z - w * 0.5 - 0.12], [px, y - h * 0.5, z + w * 0.5 + 0.12]);
      sheet(0, [fx - 0.05 * sd, ROOF, z], [fx + 0.05 * sd, ROOF, z], [px - 0.5 * sd, y - h * 0.5, z], [px, y - h * 0.5, z]);
    });
    sheet(0, [HERO[0] - 0.05, ROOF, z1 + 0.75], [HERO[0] + 0.05, ROOF, z1 + 0.75], [HERO[0] - HERO[2] / 2 - 0.12, HERO[1] - HERO[3] / 2, z1 + 0.08], [HERO[0] + HERO[2] / 2 + 0.12, HERO[1] - HERO[3] / 2, z1 + 0.08]);
    sheet(2, [-0.5, ROOF - 0.004, z0], [0.5, ROOF - 0.004, z0], [-0.5, ROOF - 0.004, z1], [0.5, ROOF - 0.004, z1]);
    if (list.length) sheet(3, [DX0 + 0.04, FLOOR + 0.004, z1 + 0.05], [DX1 - 0.04, FLOOR + 0.004, z1 + 0.05], [DX0 + 0.04, FLOOR + 0.004, z1 + 1.0], [DX1 - 0.04, FLOOR + 0.004, z1 + 1.0]);
    gl.bindBuffer(gl.ARRAY_BUFFER, glowB);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.STATIC_DRAW);
    glowN = g.length / 6;
    sec.style.setProperty('--len', list.length);
    dirty = false;
  }

  async function hang(f) {
    if (f.busy || f.tex) return;
    f.busy = true;
    try {
      const img = await picture(f.src);
      f.tex = await texture(gl, img, { mip: true, sharp: 8 });
      img.close();
    } catch { /* stays a dark panel */ }
    f.busy = false;
  }

  let vp;
  const cam = { x: 0, y: 0, z: 2, yaw: 0, pitch: 0 };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, sx: { x: 0, v: 0 }, sy: { x: 0, v: 0 } };
  let hover = -1;
  let doorK = 0; // how far through the doorway: until it is crossed, the photos beyond cannot be reached
  const size = sized(stage, 2);
  const set = {}; // what the page has been told, so it is only told of changes

  function draw(t, walk, dt = 16) {
    if (dirty) geometry();
    size.w = size.w || stage.clientWidth;
    const { w, h } = size;
    const dpr = Math.min(2, devicePixelRatio || 1) * page.sharp;
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (!cw || !ch) return;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const asp = w / h;
    const tall = asp < 0.8;
    const stop = Math.min(list.length - 1, Math.max(0, walk));

    // walk: ease in and out of every stop
    const i = Math.floor(walk);
    const f = walk - i;
    const e = f * f * f * (f * (f * 6 - 15) + 10); // smootherstep: a longer, softer hold at each wall
    const s = i + e * 0.86 + f * 0.14;
    const back = tall ? 2.5 : 2.35; // how far before a wall we pause
    cam.z = -s * GAP + back + Math.max(0, walk - (list.length - 1)) * 0.4;
    // turn toward the wall we are passing, weighted by how near its stop we are
    let yaw = 0;
    for (let k = Math.max(0, i - 1); k <= Math.min(list.length - 1, i + 2); k++) {
      const side = k % 2 ? 1 : -1;
      yaw += side * Math.exp(-((s - k - 0.06) ** 2) * 5.2) * (tall ? 0.72 : 0.36);
    }
    const endK = Math.min(1, Math.max(0, walk - (list.length - 1.05)));
    // seen through the doorway the hall runs straight ahead, level, from eye height: the turns toward the walls, the
    // drift and the step come in only once the threshold is crossed
    const inK = smooth(clamp((doorK - 0.3) / 0.7));
    yaw *= (1 - endK) * inK;
    cam.x = (Math.sin(s * 1.3) * 0.05) * inK - yaw * (tall ? 1.15 : 0.5);
    cam.y = 0.12 + Math.sin(s * Math.PI * 2) * 0.008 * inK;
    cam.yaw = yaw + mouse.x * 0.1 * inK;
    cam.pitch = mouse.y * 0.05 * inK;
    // a little wider at the door, so the hall framed by it matches the room's own lens; then the walking lens
    const fov = (tall ? 1.18 : 0.98) + (1 - inK) * (tall ? 0.06 : 0.09);
    // at the end the walk carries on, slowly, to the last wall and stands square to it: the planting on the left, and the
    // way out in the plaster on the right under its sign
    if (quads.endZ !== undefined && endK > 0) {
      const ek = smooth(endK);
      cam.z += (quads.endZ + (tall ? 5.4 : 4.3) - cam.z) * ek;
      cam.x += ((tall ? 0.5 : 0.05) - cam.x) * ek;
    }

    vp = mul(persp(fov, asp), viewM(cam.x, cam.y, cam.z, cam.yaw, cam.pitch));
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0.01, 0.02, 0.016, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);

    const bind = (i, t) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    };
    const common = (P, flip) => {
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uVP, false, vp);
      gl.uniform3f(P.u.uCam, cam.x, cam.y, cam.z);
      gl.uniform1f(P.u.uT, t);
      gl.uniform1f(P.u.uFlip, flip);
      for (const [n, i] of [['uTex', 0], ['uMirror', 5]]) if (P.u[n]) gl.uniform1i(P.u[n], i);
      if (P.u.uStops) gl.uniform1f(P.u.uStops, list.length);
      if (P.u.uPic) gl.uniform4fv(P.u.uPic, picData);
      if (P.u.uHero) gl.uniform4f(P.u.uHero, ...HERO);
    };
    const seen = list.map((p, n) => ({ p, n })).filter(({ n }) => Math.abs(n - s) < 8.5);
    const scene = (flip) => {
      gl.bindVertexArray(vao);
      common(wallP, flip);
      const part = (kind, at, side = 0) => {
        gl.uniform1i(wallP.u.uKind, kind);
        gl.uniform1f(wallP.u.uSide, side);
        gl.drawArrays(gl.TRIANGLE_STRIP, at, 4);
      };
      part(0, quads.left, -1);
      part(0, quads.right, 1);
      part(2, quads.end);
      const nearEnd = s > list.length - 4;
      if (nearEnd) {
        part(7, quads.door);
        part(10, quads.sign);
        for (const at of quads.frame) part(9, at);
      }
      part(1, quads.roof);
      common(picP, flip);
      const piece = (p, nm, k, dim = 0) => {
        gl.uniform1f(picP.u.uOn, -1);
        gl.uniform1f(picP.u.uHot, p.hot);
        gl.drawArrays(gl.TRIANGLE_STRIP, quads[`${nm}b`], 4);
        for (let r = 0; r < 4; r++) gl.drawArrays(gl.TRIANGLE_STRIP, quads[`${nm}r${r}`], 4);
        if (!p.tex) return;
        p.on += flip ? 0 : (1 - p.on) * (1 - Math.exp(-dt / 420));
        bind(0, p.tex);
        gl.uniform1f(picP.u.uOn, p.on * (1 - dim));
        gl.uniform1f(picP.u.uK, k);
        gl.uniform4f(picP.u.uCrop, ...(p.crop || [0, 0, 1, 1]));
        gl.drawArrays(gl.TRIANGLE_STRIP, quads[`${nm}p`], 4);
      };
      for (const { p, n } of seen) piece(p, `f${n}`, n * 1.618 + 0.4);
      if (nearEnd) piece(hero, 'hero', 7.3, 0.62 * smooth(clamp((endK - 0.55) / 0.4))); // its light lowers as the last words come up
    };
    const mw = cw >> 1;
    const mh = ch >> 1;
    if (mirror.w !== mw || mirror.h !== mh) {
      mirror.w = mw;
      mirror.h = mh;
      bind(5, mirror.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirror.t, 0);
      gl.bindRenderbuffer(gl.RENDERBUFFER, mirror.d);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, mw, mh);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, mirror.d);
    }
    bind(5, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.f);
    gl.viewport(0, 0, mw, mh);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    scene(1); // what the floor reflects, small, then softened
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    bind(5, mirror.t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.viewport(0, 0, cw, ch);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    scene(0);
    gl.bindVertexArray(vao);
    common(floorP, 0);
    gl.uniform2f(floorP.u.uView, cw, ch);
    gl.drawArrays(gl.TRIANGLE_STRIP, quads.floor, 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(glowVao);
    common(glowP, 0);
    gl.drawArrays(gl.TRIANGLES, 0, glowN);
    gl.bindVertexArray(dustVao);
    common(dustP, 0);
    gl.uniform1f(dustP.u.uPx, dpr);
    gl.drawArrays(gl.POINTS, 0, N);
    gl.depthMask(true);

    // photos: load ahead, release behind; the last piece once the end is near
    if (s > list.length - 4) hang(hero);
    list.forEach((p, n) => {
      if (n > s - 2.5 && n < s + 5) hang(p);
      else if (p.tex && Math.abs(n - s) > 9) {
        gl.deleteTexture(p.tex);
        p.tex = null;
        p.on = 0;
      }
      p.hot += ((n === hover ? 1 : 0) - p.hot) * (1 - Math.exp(-dt / 170));
    });

    // words: one wall's name softens away as the next comes into focus
    const near = Math.round(stop);
    if (sec.dataset.n !== `${near}`) {
      sec.dataset.n = near;
      const old = words.querySelector('.on');
      const neu = spare[0] === old ? spare[1] : spare[0];
      old?.classList.remove('on');
      old?.classList.add('gone');
      neu.classList.remove('gone');
      neu.firstElementChild.textContent = list[near].title;
      neu.lastElementChild.textContent = list[near].where;
      void neu.offsetWidth;
      neu.classList.add('on');
    }
    const e2 = endK.toFixed(3);
    if (set.end !== e2) {
      set.end = e2;
      last.style.setProperty('--end', e2);
      last.classList.toggle('on', endK > 0.72);
      sec.classList.toggle('at-end', endK > 0.5);
    }
    // the sign on the way out stays on its door
    if (soon && quads.soonAt) {
      const q = endK > 0.2 ? project(quads.soonAt) : null;
      const on = !!q && Math.abs(q[0]) < 0.8 && Math.abs(q[1]) < 0.9;
      if (on) soon.style.transform = `translate3d(${((q[0] * 0.5 + 0.5) * w).toFixed(1)}px,${((0.5 - q[1] * 0.5) * h).toFixed(1)}px,0) translate(-50%,-100%)`;
      if (set.soon !== on) soon.classList.toggle('on', (set.soon = on));
    }
    if (out && quads.doorAt) {
      const q = endK > 0.2 ? project(quads.doorAt) : null;
      const on = !!q && Math.abs(q[0]) < 1.1 && Math.abs(q[1]) < 1.1;
      if (on) out.style.transform = `translate3d(${((q[0] * 0.5 + 0.5) * w).toFixed(1)}px,${((0.5 - q[1] * 0.5) * h).toFixed(1)}px,0) translate(-50%,-50%)`;
      if (set.out !== on) out.classList.toggle('on', (set.out = on));
    }
    const m2 = (Math.min(list.length, walk + 0.4) / list.length).toFixed(4);
    if (set.meter !== m2) meter.style.transform = `scaleX(${(set.meter = m2)})`;
  }

  const project = ([x, y, z]) => {
    const o = [0, 1, 3].map((r) => vp[r] * x + vp[4 + r] * y + vp[8 + r] * z + vp[12 + r]);
    return o[2] > 0.05 ? [o[0] / o[2], o[1] / o[2]] : null;
  };
  function hit(e) {
    const r = stage.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = 1 - ((e.clientY - r.top) / r.height) * 2;
    let best = -1;
    let bd = 1e9;
    list.forEach((f, n) => {
      const d = cam.z + n * GAP;
      if (d < 0.3 || d > 10 || !f.box) return;
      const q = [0, 1, 3, 2].map((k) => project(f.box[k]));
      if (q.some((p) => !p)) return;
      let inside = false;
      for (let a = 0, b = 3; a < 4; b = a++) if ((q[a][1] > y) !== (q[b][1] > y) && x < ((q[b][0] - q[a][0]) * (y - q[a][1])) / (q[b][1] - q[a][1]) + q[a][0]) inside = !inside;
      if (inside && d < bd) {
        bd = d;
        best = n;
      }
    });
    return best;
  }
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.tx = e.clientX / page.w - 0.5;
    mouse.ty = e.clientY / page.h - 0.5;
    hover = e.target.closest('button, a') || !vp || doorK < 0.9 ? -1 : hit(e);
    if (hover >= 0) stage.dataset.cursor = 'View';
    else delete stage.dataset.cursor;
  }, { passive: true });
  stage.addEventListener('click', (e) => {
    if (e.target.closest('button, a') || !vp || doorK < 0.9) return;
    const n = hit(e);
    if (n >= 0) open(list[n].a);
  });

  let lost = false;
  const cur = { x: -1, v: 0 };
  const t0 = performance.now();
  geometry();
  draw(0, 0);
  sec.classList.add('is-ready');
  // first the door: the room is crossed and the walk begins on the other side of its opening
  const doorway = () => page.h * 1.25;
  const dz = { x: 0, v: 0 };
  let doorSet = '';
  sec.querySelector('[data-hall-enter]')?.addEventListener('click', () => {
    scrollTo({ top: sec.offsetTop + doorway() + 2, behavior: 'smooth' });
  });
  onScreen(sec, (dt, t, top, h) => {
    if (lost) return;
    mouse.x = follow(mouse.sx, mouse.tx, dt, 300);
    mouse.y = follow(mouse.sy, mouse.ty, dt, 300);
    const d = follow(dz, clamp(-top / doorway()), dt, 160);
    doorK = d;
    if (d < 0.9) { hover = -1; if (stage.dataset.cursor) delete stage.dataset.cursor; }   // the facade is up: nothing in the hall is in reach
    const d3 = d.toFixed(3);
    if (d3 !== doorSet) {
      doorSet = d3;
      sec.style.setProperty('--door', d3);
      sec.classList.toggle('is-in', d > 0.92);
    }
    const to = clamp((-top - doorway()) / Math.max(1, h - page.h - doorway())) * list.length;
    if (cur.x < 0) cur.x = to;
    draw((t - t0) / 1000, follow(cur, to, dt, 210), dt);
  });
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    sec.classList.add('is-flat');
  });

  return {
    filter(where) {
      list = all.filter((f) => where === 'all' || f.place === where);
      dirty = true;
      cur.x = cur.v = 0;
      delete sec.dataset.n;
      scrollTo({ top: sec.offsetTop + doorway() + 2, behavior: 'instant' });
    },
  };
}

/* ---- the sound of the place: air, leaves and a little water, made here, off until asked for ---- */
export function ambience() {
  let ctx;
  let out;
  const build = () => {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    const buf = ctx.createBuffer(2, ctx.sampleRate * 6, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let b = 0;
      for (let i = 0; i < d.length; i++) {
        b = 0.985 * b + 0.015 * (Math.random() * 2 - 1);
        d[i] = b * 6;
      }
    }
    const layer = (type, freq, q, gain, rate, depth) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.playbackRate.value = rate;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gain;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + Math.random() * 0.09;
      const lg = ctx.createGain();
      lg.gain.value = gain * depth;
      lfo.connect(lg).connect(g.gain);
      s.connect(f).connect(g).connect(out);
      s.start();
      lfo.start();
    };
    layer('lowpass', 260, 0.3, 0.5, 0.7, 0.4); // the room
    layer('bandpass', 2400, 0.7, 0.34, 1.6, 0.8); // leaves
    layer('bandpass', 900, 3.5, 0.16, 1.1, 0.9); // water behind the wall
    const drop = () => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const n = ctx.currentTime;
      const hz = 700 + Math.random() * 900;
      o.frequency.setValueAtTime(hz, n);
      o.frequency.exponentialRampToValueAtTime(hz * 1.7, n + 0.06);
      g.gain.setValueAtTime(0.0001, n);
      g.gain.exponentialRampToValueAtTime(0.05, n + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, n + 0.22);
      o.connect(g).connect(out);
      o.start();
      o.stop(n + 0.25);
      setTimeout(drop, 1600 + Math.random() * 4200);
    };
    drop();
  };
  return (on) => {
    if (!ctx) build();
    ctx.resume();
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.7);
  };
}
