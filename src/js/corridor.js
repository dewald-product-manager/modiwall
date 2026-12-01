/* The walk: a dark hall, path traced one bay at a time, and walked through in real time. Photos hang on one side of
   each bay under their own lights; the other side is planted, with true depth. The polished floor reflects all of it. Scroll walks you through; the camera slows and turns to each wall as you reach it. */
import { ROOM } from './roomdata.js';
import { page, scene as onScreen, follow, clamp, smooth } from './frame.js';
import { programs, picture, texture, sized } from './gl.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GAP = 3.6; // metres between stops
const HALF = 2.15; // half width of the hall
const FLOOR = -1.35;
const ROOF = 1.75;
const NEAR = 0.05;
const FAR = 44;
const JAMB = 0.1; // how far the stone portals stand out
const LEAF = 0.27; // how far the planting stands out
// the end of the hall: its last wall planted from the left to END_XP, then plaster, and in it the way out
const END_XP = 0.12;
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
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
// mist that lies along the floor and drifts
vec3 mist(vec3 p){ float d = distance(p, uCam); float n = soft(p.xz * vec2(.9, .55) + vec2(uT * .05, uT * .11)) * .6 + soft(p.xz * 2.1 - vec2(uT * .09, uT * .04)) * .4; return vec3(.050, .066, .054) * smoothstep(.25, .85, n) * exp(-(p.y - (-1.35)) * 2.3) * (1. - exp(-d * .16)) * smoothstep(26., 6., d); }
float fogOf(vec3 p){ return 1. - exp(-pow(distance(p, uCam) * .046, 1.6)); }
vec3 film(vec3 c){ c *= vec3(1.26, 1.24, 1.22); c = c * (c * 2.51 + .03) / (c * (c * 2.43 + .59) + .14); return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 lin(vec3 c, float s){ return pow(c, vec3(2.4)) * s; }
`;

/* kind 0 side wall, 1 ceiling, 2 end wall, 3 planted bay in relief, 4 stone portal, 5 the charcoal steel reservoir under a planted bay,
   6 the dark head above it, 7 the door leaf, 9 its frame, pull and threshold, 10 the exit sign, 11 a reservoir's pebbled top, 12 the end wall's planting */
const WALL_FS = `#version 300 es
${COMMON}
in vec3 vP; in vec2 vUv;
uniform sampler2D uElev, uDepth, uCeil; uniform int uKind; uniform float uStops, uSide, uQ, uEnd; uniform vec4 uS;
out vec4 o;
float along(float z){ return (${n2(GAP / 2)} - z - (uSide > 0. ? ${n2(GAP)} : 0.)) / ${n2(GAP * 2)}; }
float up(float y){ return (${n2(ROOF)} - y) / ${n2(ROOF - FLOOR)}; }
vec3 elev(vec2 uv, float b){ return lin(texture(uElev, vec2(uv.x, clamp(uv.y, .002, .998)), b).rgb, uS.x); }
// planting in relief, on a side bay or on the end wall: where its depth is read, and where the volume ends
vec2 rmap(vec3 p, bool e){ return e ? vec2(.53 + (p.x + ${n2(HALF)}) / ${n2(GAP * 2)}, up(p.y)) : vec2(along(p.z), up(p.y)); }
bool rout(vec3 p, bool e, float bay){ return (e ? (p.x < -${n2(HALF)} + .03 || p.x > ${n2(END_XP)}) : abs(p.z - bay) > 1.61) || p.y > ${n2(ROOF)} - .03; }
float ign(vec2 c){ return fract(52.9829189 * fract(dot(c, vec2(.06711056, .00583715)))); }   // a fixed dither: the same every frame
vec3 relief(bool e){
  vec3 v = normalize(vP - uCam);
  vec3 N0 = e ? vec3(0., 0., 1.) : vec3(-uSide, 0., 0.);
  vec3 U = e ? vec3(1., 0., 0.) : vec3(0., 0., -1.);
  float inX = max(-dot(v, N0), .035);
  // seen very obliquely the relief is laid a little flatter, so no leaf is drawn out into a smear
  float graze = smoothstep(.05, .34, inX);
  vec3 st = v * (${n2(LEAF + 0.15)} / inX);
  float K = (.36 / ${n2(LEAF + 0.15)}) * mix(.45, 1., graze);
  float bay = floor(-vP.z / ${n2(GAP)} + .5) * -${n2(GAP)};
  int N = int(mix(44., 128., smoothstep(.75, .08, inX)) * uQ);
  float hit = -1., last = 0., jit = ign(gl_FragCoord.xy);
  for (int i = 0; i < 128; i++) {
    if (i > N) break;
    float f = (float(i) + jit) / float(N); vec3 p = vP + st * f;
    if (rout(p, e, bay)) break;
    if (textureLod(uDepth, rmap(p, e), 1.1).r * K >= 1. - f) { hit = f; break; }
    last = f;
  }
  if (hit < 0.) discard;                                               // through a gap, past the last leaf: the wall shows
  float a = last, b = hit;
  for (int i = 0; i < 10; i++) { float m = (a + b) * .5; if (textureLod(uDepth, rmap(vP + st * m, e), 1.).r * K >= 1. - m) b = m; else a = m; }
  vec3 p = vP + st * b; vec2 uv = rmap(p, e);
  float d0 = textureLod(uDepth, uv, .5).r;
  // the level of detail from distance and angle alone, so it never jumps between neighbouring pixels or frames
  float lodE = clamp(log2(distance(p, uCam) * .0011 / (.25 + .75 * inX) / .0024) - .2, 0., 6.);
  vec3 c = lin(textureLod(uElev, vec2(uv.x, clamp(uv.y, .002, .998)), lodE).rgb, uS.x);
  // each leaf's shape, from the depth, in metres: a soft normal, so leaves model without looking cut out
  const float H = .36;
  vec2 tx = vec2(2.4 / 2016., 2.4 / 868.);
  float dl = textureLod(uDepth, uv - vec2(tx.x, 0.), 1.5).r, dr = textureLod(uDepth, uv + vec2(tx.x, 0.), 1.5).r;
  float dd = textureLod(uDepth, uv - vec2(0., tx.y), 1.5).r, du = textureLod(uDepth, uv + vec2(0., tx.y), 1.5).r;
  float su = clamp((dr - dl) * H / (2. * tx.x * ${n2(GAP * 2)}), -2., 2.);
  float sv = clamp((du - dd) * H / (2. * tx.y * ${n2(ROOF - FLOOR)}), -2., 2.);
  vec3 n = normalize(N0 - su * U + vec3(0., sv, 0.));
  // the light of the planting: a slot in the head above the front of the leaves
  vec3 Ls = e ? vec3(p.x, ${n2(ROOF)} - .08, uEnd + ${n2(LEAF)} - .06) : vec3(uSide * (${n2(HALF)} - ${n2(LEAF)} - .06), ${n2(ROOF)} - .08, p.z);
  vec3 l = normalize(Ls - p);
  // the shade one leaf throws on the next, found through the depth toward the light, with a soft edge
  float vis = 1., t = .014, hp = d0 * H;
  for (int k = 0; k < 9; k++) {
    vec3 q = p + l * t;
    float dq = textureLod(uDepth, rmap(q, e), 1.5).r * H;
    vis = min(vis, clamp(8. * (hp + t * dot(l, N0) - dq) / t + .5, 0., 1.));
    t *= 1.5; if (t > .34) break;
  }
  vis = mix(.5, 1., smoothstep(0., 1., vis));
  // the hollows fall away into shade, and less light reaches the leaves deep in
  float ao = clamp(1. - max(textureLod(uDepth, uv, 4.5).r - d0, 0.) * 2.2, .4, 1.);
  float deep = mix(.45, 1.05, smoothstep(.0, .85, d0));
  float wrap = clamp((dot(n, l) + .5) / 1.5, 0., 1.), wrap0 = clamp((dot(N0, l) + .5) / 1.5, .2, 1.);
  c *= mix(1., wrap / wrap0, .45) * vis * ao * deep;
  c *= 1. - smoothstep(1., 1.9, length(vec2(su, sv * .6))) * (.3 + .35 * (1. - graze));   // into the gap between two layers of leaves
  // some leaves a little younger and warmer, some deeper
  float cv = soft(uv * vec2(90., 39.)) - .5;
  c *= vec3(1. + cv * .10, 1. + cv * .05, 1. - cv * .08);
  // a soft rim where a leaf's edge turns from the eye and takes the light, and a quiet waxy sheen on the faces
  float lf = smoothstep(.25, .75, d0) * vis;
  c += c * vec3(.35, .45, .22) * pow(1. - clamp(dot(n, -v), 0., 1.), 3.) * lf * .55;
  c += vec3(.75, .82, .68) * pow(max(dot(n, normalize(l - v)), 0.), 26.) * .045 * lf;
  return c;
}
float sbox(vec2 p, vec2 a, vec2 b){ vec2 d = abs(p - (a + b) * .5) - (b - a) * .5; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float sseg(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
void main(){
  vec3 col; float fog = fogOf(vP);
  if (uKind == 1) {
    col = lin(texture(uCeil, vec2((${n2(GAP / 2)} - vP.z) / ${n2(GAP * 2)}, (${n2(HALF)} - clamp(vP.x, -1.64, 1.64)) / ${n2(HALF * 2)})).rgb, uS.y);
    col *= 1. + 1.6 * smoothstep(.3, 1.2, col.g);                // the line of light itself
  } else if (uKind == 2) {
    // the end wall: charcoal plaster, the ceiling's line of light fading down it, and the soft light of the sign
    float n = soft(vP.xy * vec2(9., 7.)) * .5 + soft(vP.xy * 31.) * .3 + hash(floor(vP.xy * 500.)) * .2;
    float top = smoothstep(${n2(FLOOR)}, ${n2(ROOF)}, vP.y);
    col = vec3(.022, .024, .023) * (.85 + .3 * n) * (.55 + .8 * top * top);
    vec2 sd = (vP.xy - vec2(${n2(SX)}, ${n2(SY)})) / vec2(.6, .32); col += vec3(.30, .42, .28) * .045 * exp(-dot(sd, sd));
  } else if (uKind == 12) {
    col = relief(true);
  } else if (uKind == 3) {
    col = relief(false);
    vec3 v = normalize(vP - uCam);
    col *= 1. + .30 * pow(1. - abs(v.x), 3.);
  } else if (uKind == 11) {
    // the reservoir's top: a folded steel lip at its front, and inside it white river pebbles laid on the grid over the
    // water, rounded and of every size, in the light that falls past the leaves
    float W = .45, acr = vUv.y * W;                                     // 0 at the wall, W at the front lip
    vec2 w = vP.xz / .04;                                              // cells of the pebble bed, fixed in the world
    vec2 ci = floor(w); float best = 9., bh = 0.; vec2 bl = vec2(0.);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = ci + vec2(i, j), r2 = vec2(hash(c), hash(c + 7.1));
      vec2 o = c + .5 + (r2 - .5) * .55;
      float rad = .52 + .16 * hash(c + 3.3), an = hash(c + 9.7) * 6.283;
      vec2 q = w - o; q = mat2(cos(an), -sin(an), sin(an), cos(an)) * q; q /= vec2(rad, rad * (.68 + .25 * hash(c + 5.9)));
      float d = length(q);
      if (d < best) { best = d; bl = q; bh = hash(c + 1.3); }
    }
    float aa = max(fwidth(best), .02);
    float peb = smoothstep(1., 1. - aa * 1.5, best);
    float hz = sqrt(max(1. - best * best, 0.));
    vec3 nn = normalize(vec3(bl.x * .9, hz + .25, bl.y * .9));
    vec3 pc = vec3(.80, .78, .73) * (.80 + .28 * bh);                   // off-white, each its own
    vec3 hv = normalize(vec3(0., 1., 0.) - normalize(vP - uCam));
    float light = .40 + .55 * clamp(nn.y, 0., 1.) + .16 * pow(max(dot(nn, hv), 0.), 12.);
    vec3 pebc = pc * light * (.55 + .45 * smoothstep(1., .55, best));  // rounder at the crown, shaded where it meets the next
    col = mix(pc * .16, pebc, peb);                                       // between the stones, their own shade, never black
    float dist = distance(vP, uCam);
    col = mix(col, vec3(.80, .78, .73) * .62, smoothstep(5., 13., dist));   // far off, the bed reads as one tone
    // under the leaves the bed is in their shade; at the lip, a fold of charcoal steel with a fine lit edge
    col *= mix(.62, 1., smoothstep(.20, .31, acr));
    float lip = smoothstep(W - .018, W - .016, acr);
    col = mix(col * (1. - .5 * smoothstep(W - .04, W - .018, acr)), vec3(.030, .032, .036) + vec3(.05, .05, .045) * smoothstep(W - .004, W, acr), lip);
  } else if (uKind == 5 || uKind == 6) {
    // charcoal powder-coated steel, grey and never black: a soft sheen that takes a little of the leaves above it and of the light line
    vec3 v = normalize(vP - uCam);
    float br = hash(vec2(floor(vP.y * 1400.), 7.)) * .5 + soft(vec2(vP.z * 3., vP.y * 900.)) * .5;
    vec3 near = elev(vec2(along(vP.z), .70 + .1 * vUv.y), 5.);
    float rim = smoothstep(.10, .0, vUv.y) , foot = smoothstep(.55, 1., vUv.y);
    float sheen = exp(-pow((vUv.y - .30) * 3.2, 2.)) * .6 + .25;
    vec3 steel = vec3(.026, .028, .032) * (.95 + .1 * br);
    col = uKind == 6 ? vec3(.012, .013, .012) + near * .10 : steel * .95 + (near * vec3(.9, .95, .9) + vec3(.012, .013, .014)) * (.08 + sheen * .22);
    col += (vec3(.05, .048, .044) + near * .3) * rim * float(uKind == 5) * .7; col *= 1. - foot * .6;
    col *= 1. + .5 * pow(1. - abs(v.x), 4.);
  } else if (uKind == 7) {
    // the way out: a leaf of dark bronze, set back in its frame and hung on the left, two hinges, a fine shadow gap all
    // round, and the light of the room beyond in the line beneath it
    vec2 q = vUv;                                                       // x: hinge to latch, y: head to floor
    float brush = hash(vec2(floor(vP.x * 1800.), 5.)) * .08 + soft(vec2(vP.x * 70., vP.y * 1.2)) * .10 + .88;
    float low = smoothstep(.55, 1., q.y);
    float slide = exp(-pow(q.x - .5 - (uCam.x - vP.x) * .3, 2.) * 7.);  // the hall's light, sliding across the metal
    vec3 bronze = vec3(.058, .043, .028) * brush * (.82 + .4 * low) * (.75 + .5 * slide);
    float gap = max(max(smoothstep(.012, .0, q.x), smoothstep(.988, 1., q.x)), smoothstep(.007, .0, q.y));
    col = bronze * (1. - gap * .85);
    float hk = smoothstep(.02, .008, q.x) * (step(abs(q.y - .11), .032) + step(abs(q.y - .84), .032));
    col = mix(col, vec3(.15, .115, .075), hk);
    col *= 1. - .32 * smoothstep(.07, .0, abs(q.x - .87)) * smoothstep(.28, .34, q.y) * smoothstep(.72, .66, q.y);   // the pull's shade
    col += vec3(.85, .80, .58) * .55 * smoothstep(.986, 1., q.y);
  } else if (uKind == 9) {
    // the frame, the pull and the threshold: satin dark bronze, its edges catching the light
    float brush = hash(vec2(floor((vP.x + vP.z) * 900.), floor(vP.y * 3.))) * .1 + .9;
    float top = smoothstep(${n2(FLOOR)}, ${n2(ROOF)}, vP.y);
    col = vec3(.070, .052, .034) * brush * (.7 + .6 * top);
    float edge = max(smoothstep(.09, 0., min(vUv.x, 1. - vUv.x)), smoothstep(.09, 0., min(vUv.y, 1. - vUv.y)));
    col += vec3(.09, .07, .045) * edge * .55;
    vec2 sd = (vP.xy - vec2(${n2(SX)}, ${n2(SY)})) / vec2(.5, .3); col += vec3(.25, .35, .22) * .07 * exp(-dot(sd, sd));
  } else if (uKind == 10) {
    // EXIT, in a slim lit sign: soft white-green letters on dark glass, quiet enough for a gallery
    vec2 c = vUv * vec2(32., 11.);                                     // centimetres across the sign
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
  } else if (uKind == 4) {
    // a slim bronze fin: dark metal that takes the light of whatever is beside it
    vec3 v = normalize(vP - uCam);
    float face = abs(vUv.x - .5);
    vec3 near = elev(vec2(along(vP.z + (v.z < 0. ? -.34 : .34)), up(vP.y)), 4.5);
    near = mix(vec3(dot(near, vec3(.3, .55, .15))), near, .2);
    float brush = hash(vec2(floor(vP.y * 900.), 3.)) * .12 + .94;
    col = (vec3(.030, .021, .013) + near * vec3(.62, .46, .31) * .9) * brush * mix(.75, 1.25, smoothstep(0., 1., up(vP.y)) * -.5 + 1.);
  } else {
    vec2 uv = vec2(along(vP.z), up(vP.y));
    col = elev(uv, 0.);
    float z = -vP.z, i = floor(z / ${n2(GAP)} + .5), dz = z - i * ${n2(GAP)};
    float mine = step(.5, 1. - abs(mod(i, 2.) - (uSide > 0. ? 1. : 0.))) * step(-.4, i) * step(i, uStops - .5);
    float photo = step(.5, 1. - abs(mod(i, 2.) - (uSide > 0. ? 1. : 0.)));
    col = mix(col, mix(vec3(dot(col, vec3(.3, .55, .15))) * vec3(1.03, 1., .95), col, .3), photo);   // charcoal, whatever the leaves throw on it
    // three small lights in the ceiling wash each photo
    float drop = ${n2(ROOF)} - vP.y, wide = .20 + drop * .30; float pool = 0.;
    for (int k = -1; k < 2; k++) { float q = (dz - float(k) * .80) / wide; pool += exp(-q * q * 1.7) * smoothstep(.02, .34, drop) * exp(-drop * .66); }
    col += col * vec3(1.3, 1.12, .84) * pool * mine * .9;
    vec2 fr = abs(vec2(dz, vP.y - .14)) - vec2(1.06, .80);       // the frame's soft shadow, thrown down
    col *= 1. - mine * .5 * exp(-length(max(fr, 0.)) * 6.);
  }
  vec3 c = mix(film(col), FOG, fog) + mist(vP);
  o = vec4(c + (hash(gl_FragCoord.xy) - .5) / 220., 1.);
}`;

const PIC_FS = `#version 300 es
${COMMON}
in vec3 vP; in vec2 vUv;
uniform sampler2D uTex; uniform float uOn, uHot;
out vec4 o;
void main(){
  if (uOn < -.5) {                                       // brass
    float sh = .5 + .5 * sin(vP.z * 3.1 + vP.y * 2.3 + uCam.z * 1.4);
    vec3 b = mix(vec3(.030, .024, .017), vec3(.30, .225, .14), sh * sh * .8) * (.8 + uHot * .9);
    b = mix(b, FOG, fogOf(vP)); o = vec4(b, 1.); return;
  }
  vec3 col = uOn > 0. ? texture(uTex, vUv, uFlip > .5 ? 1.5 : -.35).rgb : vec3(.030, .034, .030);
  col = mix(vec3(.030, .034, .030), col, uOn);
  float l = 1.06 - .26 * vUv.y;                        // lit from above
  col *= vec3(1.02, .99, .95) * l * (.97 + uHot * .16);
  float fog = fogOf(vP);
  col = mix(col, FOG, fog * .9);
  o = vec4(col, 1.);
}`;

const FLOOR_FS = `#version 300 es
${COMMON}
in vec3 vP; in vec2 vUv;
uniform sampler2D uFloor, uMirror; uniform vec2 uView; uniform vec4 uS;
out vec4 o;
void main(){
  vec2 uv = vec2((vP.z + ${n2(GAP * 1.5)}) / ${n2(GAP * 2)}, (${n2(HALF)} - clamp(vP.x, -1.46, 1.46)) / ${n2(HALF * 2)});
  vec3 t = texture(uFloor, uv, -.3).rgb;
  vec3 base = lin(t, uS.z) * (1. - smoothstep(1.5, 2.1, abs(vP.x)) * .5);
  vec3 v = normalize(uCam - vP);
  float dist = distance(uCam, vP);
  // polished stone: a clear reflection close to, softening as it runs away
  float grain = textureLod(uFloor, uv * 5.3, 1.).r - textureLod(uFloor, uv * 5.3, 5.).r;
  vec2 st = gl_FragCoord.xy / uView + vec2(grain * .010, grain * .022);
  float lod = clamp(.5 + dist * .20, .5, 3.1);
  vec3 m = textureLod(uMirror, st, lod).rgb * .58 + textureLod(uMirror, st + vec2(0., .010), lod + .9).rgb * .27 + textureLod(uMirror, st - vec2(0., .014), lod + 1.6).rgb * .15;
  float f = .16 + .74 * pow(1. - max(v.y, 0.), 2.6);
  vec3 c = film(base * .8) * (1. - f * .5) + m * f * (.82 + grain * 1.6);
  c = mix(c, FOG, fogOf(vP)) + mist(vP) * 1.25;
  o = vec4(c + (hash(gl_FragCoord.xy) - .5) / 220., 1.);
}`;

const GLOW_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aU; uniform mat4 uVP; out vec3 vP, vU;
void main(){ vP = aP; vU = aU; gl_Position = uVP * vec4(aP, 1.); }`;
/* light hanging in the air: 0 under a lamp, 1 over the planting, 2 about the line in the ceiling */
const GLOW_FS = `#version 300 es
${COMMON}
in vec3 vP, vU; out vec4 o;
void main(){
  float x = abs(vU.x * 2. - 1.), y = vU.y, a; vec3 c = vec3(1., .86, .64);
  if (vU.z < .5) { a = pow(1. - x, 1.8) * smoothstep(.0, .42, y) * smoothstep(1., .35, y) * .085; }
  else if (vU.z < 1.5) { a = smoothstep(1., .55, x) * pow(1. - y, 2.2) * .13; c = vec3(1., .93, .74); }
  else if (vU.z < 2.5) { a = pow(1. - x, 2.6) * .10; c = vec3(1., .92, .78); }
  else { a = smoothstep(1., .25, x) * pow(1. - y, 2.6) * .30; c = vec3(.78, .92, .62); }   // the light from under the way out, along the floor
  float n = soft(vec2(vP.z * 1.3 + uT * .06, vP.y * 2. - uT * .16)) * .6 + soft(vec2(vP.z * 4. - uT * .1, vP.y * 5. + uT * .07)) * .4;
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

async function depth16(gl, url) {
  const img = await picture(url, true);
  const { width: w, height: h } = img;
  const c = new OffscreenCanvas(w, h);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  img.close();
  const px = x.getImageData(0, 0, w, h).data;
  const f = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) f[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / 65535;
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  // half floats filter but cannot have their mipmaps made by the GPU everywhere: each level is halved here instead
  let lw = w, lh = h, lv = f, level = 0;
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, lw, lh, 0, gl.RED, gl.FLOAT, lv);
  while (lw > 1 || lh > 1) {
    const nw = Math.max(1, lw >> 1), nh = Math.max(1, lh >> 1), nv = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const x0 = Math.min(lw - 1, x * 2), x1 = Math.min(lw - 1, x * 2 + 1), y0 = Math.min(lh - 1, y * 2), y1 = Math.min(lh - 1, y * 2 + 1);
      nv[y * nw + x] = (lv[y0 * lw + x0] + lv[y0 * lw + x1] + lv[y1 * lw + x0] + lv[y1 * lw + x1]) / 4;
    }
    lw = nw; lh = nh; lv = nv;
    gl.texImage2D(gl.TEXTURE_2D, ++level, gl.R16F, lw, lh, 0, gl.RED, gl.FLOAT, lv);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (gl.getError() !== gl.NO_ERROR) throw new Error('depth16');
  return t;
}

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
  let T;
  try {
    const making = programs(gl, [[WALL_VS, WALL_FS], [WALL_VS, PIC_FS], [WALL_VS, FLOOR_FS], [DUST_VS, DUST_FS], [GLOW_VS, GLOW_FS]], 'hall');
    making.catch(() => {});
    const pics = await Promise.all(['elev', 'depth', 'ceil', 'floor'].map((f) => picture(new URL(`../img/room/hall-${f}.avif`, import.meta.url).href)));
    [wallP, picP, floorP, dustP, glowP] = await making;
    T = [];
    for (const p of pics) {
      T.push(await texture(gl, p, { mip: true, wrap: 's', sharp: 8 }));
      p.close();
    }
    // the planting's relief at sixteen bits, unpacked to a half-float texture, so the leaves have no eight-bit steps;
    // if it cannot be had, the eight-bit relief above stays
    try {
      const d16 = await depth16(gl, new URL('../img/room/hall-depth16.webp', import.meta.url).href);
      gl.deleteTexture(T[1]);
      T[1] = d16;
    } catch { /* keeps the eight-bit relief */ }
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
    quads.bays = [];
    quads.tanks = [];
    quads.jambs = [];
    // the end of the hall: a planted wall on the left in its own reservoir, and on the right, in the plaster, the way out
    quad('end', [-HALF, ROOF, z1], [HALF, ROOF, z1], [-HALF, FLOOR, z1], [HALF, FLOOR, z1]);
    quads.endZ = z1;
    {
      const nEnd = list.length - 1;
      const zE = z1 + LEAF;
      quad('endp', [-HALF, ROOF, zE], [END_XP, ROOF, zE], [-HALF, FLOOR, zE], [END_XP, FLOOR, zE]);
      const T = FLOOR + 0.33;
      const K = ROOF - 0.075;
      const zf = zE + 0.16;
      const xl = -HALF + 0.03;
      const xr = END_XP + 0.03;
      const at = (nm, kind, ...q) => {
        quad(nm, ...q);
        quads.tanks.push([quads[nm], kind, 0, nEnd]);
      };
      at('teF', 5, [xl, T, zf], [xr, T, zf], [xl, FLOOR, zf], [xr, FLOOR, zf]);
      at('teU', 11, [xl, T, z1], [xr, T, z1], [xl, T, zf], [xr, T, zf]);
      at('teR', 5, [xr, T, zf], [xr, T, z1], [xr, FLOOR, zf], [xr, FLOOR, z1]);
      at('ehF', 6, [-HALF, ROOF, zE + 0.03], [xr, ROOF, zE + 0.03], [-HALF, K, zE + 0.03], [xr, K, zE + 0.03]);
      at('ehU', 6, [-HALF, K, zE + 0.03], [xr, K, zE + 0.03], [-HALF, K, z1], [xr, K, z1]);
      at('ehR', 6, [xr, ROOF, zE + 0.03], [xr, ROOF, z1], [xr, K, zE + 0.03], [xr, K, z1]);
      // the door: its leaf set back 35 mm in a bronze frame 60 mm wide, a long pull on the latch side, a threshold, and
      // a slim lit sign above
      const zd = z1 + 0.004;
      const zA = z1 + 0.04;
      const fw = 0.06;
      quad('door', [DX0, DTOP, zd], [DX1, DTOP, zd], [DX0, FLOOR, zd], [DX1, FLOOR, zd]);
      const fr = (nm, ...q) => {
        quad(nm, ...q);
        quads.frame.push(quads[nm]);
      };
      quads.frame = [];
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
      quads.soonAt = [(-HALF + END_XP) / 2, ROOF - 0.22, zE];
    }
    // planted bays opposite each photo, and the stone portal between one stop and the next
    for (let n = -1; n <= list.length; n++) {
      const z = -n * GAP;
      const side = n % 2 ? -1 : 1;
      const x = side * (HALF - LEAF);
      const zb = z - 1.72;
      const name = `g${n}`;
      quad(name, [x, ROOF, z + 1.72], [x, ROOF, zb], [x, FLOOR, z + 1.72], [x, FLOOR, zb]);
      quads.bays.push([quads[name], side, n]);
      // under each planted bay its reservoir, and over it a slim head: the planting begins and ends on something
      const tf = side * (HALF - LEAF - 0.16);
      const tb = side * (HALF + 0.02);
      const T = FLOOR + 0.33;
      const K = ROOF - 0.075;
      const at = (nm, kind, ...q) => {
        quad(nm, ...q);
        quads.tanks.push([quads[nm], kind, side, n]);
      };
      at(`t${n}f`, 5, [tf, T, z + 1.72], [tf, T, zb], [tf, FLOOR, z + 1.72], [tf, FLOOR, zb]);
      at(`t${n}u`, 11, [tb, T, z + 1.72], [tb, T, zb], [tf, T, z + 1.72], [tf, T, zb]);
      at(`t${n}a`, 5, [tf, T, z + 1.72], [tb, T, z + 1.72], [tf, FLOOR, z + 1.72], [tb, FLOOR, z + 1.72]);
      at(`t${n}b`, 5, [tf, T, zb], [tb, T, zb], [tf, FLOOR, zb], [tb, FLOOR, zb]);
      const hf = side * (HALF - LEAF - 0.03);
      at(`t${n}h`, 6, [hf, ROOF, z + 1.72], [hf, ROOF, zb], [hf, K, z + 1.72], [hf, K, zb]);
      at(`t${n}k`, 6, [hf, K, z + 1.72], [hf, K, zb], [tb, K, z + 1.72], [tb, K, zb]);
      const zp = z - GAP / 2;
      const box = (nm, a, b, c, d) => {
        quad(nm, a, b, c, d);
        quads.jambs.push([quads[nm], n]);
      };
      for (const sd of [-1, 1]) {
        const xi = sd * (HALF - JAMB);
        const xo = sd * (HALF + 0.1);
        box(`j${n}a${sd}`, [xi, ROOF, zp + 0.02], [xo, ROOF, zp + 0.02], [xi, FLOOR, zp + 0.02], [xo, FLOOR, zp + 0.02]);
        box(`j${n}b${sd}`, [xi, ROOF, zp - 0.02], [xo, ROOF, zp - 0.02], [xi, FLOOR, zp - 0.02], [xo, FLOOR, zp - 0.02]);
        box(`j${n}c${sd}`, [xi, ROOF, zp + 0.02], [xi, ROOF, zp - 0.02], [xi, FLOOR, zp + 0.02], [xi, FLOOR, zp - 0.02]);
      }
    }
    list.forEach((f, n) => {
      const side = n % 2 ? 1 : -1;
      const h = f.ratio > 1 ? 1.62 : 2.06;
      const w = Math.min(2.5, h * Math.min(1.5, Math.max(0.66, f.ratio)));
      const z = -n * GAP;
      const x = side * (HALF - 0.045);
      const y = 0.16;
      const cover = f.ratio / (w / h); // crop, never stretch
      const du = cover > 1 ? (1 - 1 / cover) / 2 : 0;
      const dv = cover < 1 ? (1 - cover) / 2 : 0;
      // seen from inside the corridor, left to right
      const zl = z + (side < 0 ? w / 2 : -w / 2);
      const zr = z - (side < 0 ? w / 2 : -w / 2);
      f.box = [[x, y + h / 2, zl], [x, y + h / 2, zr], [x, y - h / 2, zl], [x, y - h / 2, zr]];
      const g = 0.022;
      const bx = side * (HALF - 0.02);
      const s = side < 0 ? 1 : -1;
      quad(`b${n}`, [bx, y + h / 2 + g, zl + g * s], [bx, y + h / 2 + g, zr - g * s], [bx, y - h / 2 - g, zl + g * s], [bx, y - h / 2 - g, zr - g * s]);
      quad(`p${n}`, ...f.box, [du, dv, 1 - du, dv, du, 1 - dv, 1 - du, 1 - dv]);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const g = [];
    const sheet = (kind, a, b, c, d) => {
      for (const [p, x, y] of [[a, 0, 0], [b, 1, 0], [c, 0, 1], [c, 0, 1], [b, 1, 0], [d, 1, 1]]) g.push(...p, x, y, kind);
    };
    for (let n = -1; n <= list.length; n++) {
      const z = -n * GAP;
      const sd = n % 2 ? 1 : -1; // the side the photo hangs on
      if (n >= 0 && n < list.length) for (const dz of [-0.8, 0, 0.8]) {
        const x0 = sd * (HALF - 0.72);
        const x1 = sd * (HALF - 0.06);
        sheet(0, [x0, ROOF, z + dz - 0.04], [x0, ROOF, z + dz + 0.04], [x1, 0.1, z + dz - 0.46], [x1, 0.1, z + dz + 0.46]);
        sheet(0, [x0 - 0.04, ROOF, z + dz], [x0 + 0.04, ROOF, z + dz], [x1 - 0.4 * sd, 0.1, z + dz], [x1, 0.1, z + dz]);
      }
      for (const off of [0.26, 0.4]) sheet(1, [-sd * (HALF - off), ROOF + 0.06, z - 1.6], [-sd * (HALF - off), ROOF + 0.06, z + 1.6], [-sd * (HALF - off - 0.1), -0.4, z - 1.6], [-sd * (HALF - off - 0.1), -0.4, z + 1.6]);
    }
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
      for (const [n, i] of [['uTex', 0], ['uElev', 1], ['uDepth', 2], ['uCeil', 3], ['uFloor', 4], ['uMirror', 5]]) if (P.u[n]) gl.uniform1i(P.u[n], i);
      if (P.u.uS) gl.uniform4f(P.u.uS, ROOM.hall.elev, ROOM.hall.ceil, ROOM.hall.floor, 0);
      if (P.u.uQ) gl.uniform1f(P.u.uQ, page.w < 800 ? 0.62 : 1);
      if (P.u.uEnd) gl.uniform1f(P.u.uEnd, quads.endZ ?? -999);
    };
    T.forEach((x, i) => bind(i + 1, x));
    const seen = list.map((p, n) => ({ p, n })).filter(({ n }) => Math.abs(n - s) < 8.5);
    const scene = (flip) => {
      gl.bindVertexArray(vao);
      common(wallP, flip);
      gl.uniform1f(wallP.u.uStops, list.length);
      const part = (kind, at, side = 0) => {
        gl.uniform1i(wallP.u.uKind, kind);
        gl.uniform1f(wallP.u.uSide, side);
        gl.drawArrays(gl.TRIANGLE_STRIP, at, 4);
      };
      for (const [at, n] of quads.jambs) if (n > s - 1.6 && n < s + 9) part(4, at);
      for (const [at, kind, side, n] of quads.tanks) if (n > s - 1.6 && n < s + 9) part(kind, at, side);
      if (!flip) for (const [at, side, n] of quads.bays) if (n > s - 1.4 && n < s + 4.2) part(3, at, side);
      part(0, quads.left, -1);
      part(0, quads.right, 1);
      part(2, quads.end);
      if (s > list.length - 4) {
        if (!flip) part(12, quads.endp);
        part(7, quads.door);
        part(10, quads.sign);
        for (const at of quads.frame) part(9, at);
      }
      if (!flip || true) part(1, quads.roof);
      common(picP, flip);
      for (const { p, n } of seen) {
        gl.uniform1f(picP.u.uOn, -1);
        gl.uniform1f(picP.u.uHot, p.hot);
        gl.drawArrays(gl.TRIANGLE_STRIP, quads[`b${n}`], 4);
        if (!p.tex) continue;
        p.on += flip ? 0 : (1 - p.on) * (1 - Math.exp(-dt / 420));
        bind(0, p.tex);
        gl.uniform1f(picP.u.uOn, p.on);
        gl.uniform1f(picP.u.uHot, p.hot);
        gl.drawArrays(gl.TRIANGLE_STRIP, quads[`p${n}`], 4);
      }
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

    // photos: load ahead, release behind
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
