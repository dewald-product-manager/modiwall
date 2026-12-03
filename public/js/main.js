
import { html } from './html.js?v=fd61fe77';
import { page, box, scene, quiet, follow, clamp, smooth, hush } from './frame.js?v=842166cd';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
root.classList.add('js');
if (location.hostname.endsWith('.github.io')) {
const tag = document.querySelector('meta[name=robots]');
if (tag) tag.content = 'noindex';
}
const top = $('[data-top]');
const pane = $('.com__main');
const clearOver = $('main > :is(.pl, .book)');
const phone = matchMedia('(max-width: 1020px)');
let ticking = false;
function onScroll() {
const y = page.y = scrollY;
const past = clearOver && phone.matches ? clearOver.offsetTop + clearOver.offsetHeight - top.offsetHeight : 40;
top.classList.toggle('is-stuck', y > past || (pane?.scrollTop ?? 0) > 40);
top.classList.toggle('is-clear', !!clearOver && phone.matches && y <= past);
ticking = false;
}
addEventListener('scroll', () => {
if (!ticking) {
ticking = true;
requestAnimationFrame(onScroll);
}
}, { passive: true });
pane?.addEventListener('scroll', () => {
if (!ticking) {
ticking = true;
requestAnimationFrame(onScroll);
}
}, { passive: true });
onScroll();
const burger = $('[data-burger]');
const menu = $('[data-menu]');
function setMenu(open) {
menu.hidden = !open;
root.classList.toggle('menu-open', open);
burger.setAttribute('aria-expanded', open);
$('#main').inert = open;
if (!open) burger.focus({ preventScroll: true });
}
burger.addEventListener('click', () => setMenu(menu.hidden));
addEventListener('keydown', (e) => {
if (e.key === 'Escape' && !menu.hidden) setMenu(false);
});
matchMedia('(min-width: 1021px)').addEventListener('change', (e) => {
if (e.matches && !menu.hidden) setMenu(false);
});
if (!reduced) $$('h2, .open h1, .ph h1, .vis-top h1, .quote h1, .lost h1').forEach((h) => {
if (h.closest('.foot, .lightbox') || h.matches('.vh')) return;
const words = [];
let word = [];
h.childNodes.forEach((c) => {
const it = c.nodeName === 'EM';
for (const bit of c.textContent.split(/(\s+)/)) {
if (!bit) continue;
if (/^\s+$/.test(bit)) { if (word.length) words.push(word); word = []; } else word.push([bit, it]);
}
});
if (word.length) words.push(word);
h.setAttribute('aria-label', words.map((w) => w.map(([t]) => t).join('')).join(' '));
h.textContent = '';
words.forEach((w, i) => {
const o = document.createElement('span');
const n = document.createElement('span');
o.className = 'w';
o.setAttribute('aria-hidden', 'true');
w.forEach(([t, it]) => { if (!it) { n.append(t); return; } const e = document.createElement('em'); e.textContent = t; n.append(e); });
n.style.setProperty('--i', i);
o.append(n);
h.append(o, ' ');
});
h.classList.add('words');
h.dataset.watch = '';
});
const io = new IntersectionObserver((es) => {
for (const e of es) {
if (!e.isIntersecting) continue;
e.target.classList.add('in');
io.unobserve(e.target);
}
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
$$('[data-watchall]').forEach((g) => [...g.children].forEach((c) => { c.dataset.watch = ''; }));
$$('[data-slots]').forEach((g) => [...g.children].forEach((c, i) => {
c.dataset.slot = '';
c.style.setProperty('--i', i % 4);
}));
$$('[data-slot], [data-watch]').forEach((el) => io.observe(el));
$$('.lume').forEach((l) => l.addEventListener('transitionend', (e) => {
if (e.target.matches('picture') && l.classList.contains('in')) l.classList.add('done');
}));
const hero = $('[data-hero]');
if (hero) {
const wall = import('./wall.js?v=a2ea931e');
wall.then((m) => m.loadPlate('in-midday')).catch(() => {});
const start = () => wall.then((m) => m.heroWall(hero)).catch(() => hero.classList.add('no-webgl'));
if (document.readyState === 'complete') start();
else requestAnimationFrame(() => setTimeout(start, 0));
}
const jyl = $('.jy__l');
if (jyl) {
const steps = [...jyl.children];
let raf = 0, on = false, lastP = -1, lastK = -2;
const draw = () => {
raf = 0;
const r = jyl.getBoundingClientRect();
const at = innerHeight * 0.46;
const p = Math.max(0, Math.min(1, (at - r.top) / r.height));
if (Math.abs(p - lastP) > 0.0004) { jyl.style.setProperty('--jy-p', p.toFixed(4)); lastP = p; }
jyl.classList.toggle('is-done', p <= 0 || p >= 1);
let k = -1;
steps.forEach((s, i) => {
const y = s.querySelector('.jy__y');
const past = (y || s).getBoundingClientRect().top + 22 <= at || p >= 1; // its ring, 1.7rem down its year
s.classList.toggle('is-past', past);
if (past) k = i;
});
if (k !== lastK) { steps.forEach((s, i) => s.classList.toggle('is-on', i === k)); lastK = k; }
};
const ask = () => { if (on && !raf) raf = requestAnimationFrame(draw); };
new IntersectionObserver(([e]) => { on = e.isIntersecting; ask(); }, { rootMargin: '20% 0px' }).observe(jyl);
addEventListener('scroll', ask, { passive: true });
addEventListener('resize', ask, { passive: true });
jyl.classList.add('is-live');
on = true;
draw();
}
const vis = $('[data-vis]');
if (vis) import('./visualise.js?v=e78bdf77').then((m) => m.initVisualiser(vis));
const system = $('[data-system]');
if (system) {
const near = new IntersectionObserver(([e]) => {
if (!e.isIntersecting) return;
near.disconnect();
quiet(system, 1.1).then(() => import('./system.js?v=33087bf5')).then((m) => m.initSystem(system));
}, { rootMargin: '260% 0px' });
near.observe(system);
if (system.getBoundingClientRect().top < innerHeight * 2.2) import('./system.js?v=33087bf5').then((m) => m.prime().catch(() => {}));
}
for (const [sel, fn] of [['[data-rooms]', 'rooms'], ['[data-record]', 'record'], ['[data-who]', 'who']]) {
const el = $(sel);
if (el) import('./home.js?v=550a81d9').then((m) => m[fn](el));
}
const peek = $('[data-peeks]');
if (peek && !reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) {
const card = document.createElement('div');
card.className = 'peek';
card.setAttribute('aria-hidden', 'true');
const pics = $$('[data-peek]', peek).map((a) => {
const i = new Image();
i.alt = '';
i.dataset.src = a.dataset.peek;
card.append(i);
return i;
});
document.body.append(card);
let x = 0;
let y = 0;
let tx = 0;
let ty = 0;
let raf = 0;
let then = 0;
const run = (t) => {
const k = 1 - Math.exp(-Math.min(50, t - then || 16) / 120);
then = t;
const vx = (tx - x) * k;
x += vx;
y += (ty - y) * k;
card.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${Math.max(-6, Math.min(6, vx * 0.35)).toFixed(2)}deg)`;
raf = card.classList.contains('on') || Math.abs(tx - x) > 0.3 ? requestAnimationFrame(run) : 0;
};
peek.addEventListener('pointerenter', (e) => {
pics.forEach((p) => { p.src ||= p.dataset.src; });
x = tx = e.clientX;
y = ty = e.clientY;
});
peek.addEventListener('pointermove', (e) => {
tx = Math.max(e.clientX, innerWidth * 0.62); // never over the words
ty = e.clientY;
const a = e.target.closest('[data-peek]');
card.classList.toggle('on', !!a);
if (a) pics.forEach((p, i) => p.classList.toggle('on', i === [...$$('[data-peek]', peek)].indexOf(a)));
if (!raf) {
then = 0;
raf = requestAnimationFrame(run);
}
}, { passive: true });
peek.addEventListener('pointerleave', () => card.classList.remove('on'));
}
const night = $('[data-night]');
if (night) {
const near = new IntersectionObserver(([e]) => {
if (!e.isIntersecting) return;
near.disconnect();
quiet(night, 1).then(() => import('./room.js?v=d478cdc6')).then((m) => m.nightRoom(night)).catch(() => night.classList.add('no-webgl'));
}, { rootMargin: '220% 0px' });
near.observe(night);
}
$$('[data-mark]').forEach((m) => new IntersectionObserver(([e]) => {
m.classList.toggle('in', e.isIntersecting);
m.classList.toggle('lg-go', e.isIntersecting && !reduced);
}, { threshold: 0.35 }).observe(m));
if (!reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) {
import('./pointer.js?v=1bb8fb63').then((m) => m.initPointer());
}
const mat = $('[data-mat]');
if (mat) {
let begun = false;
const begin = () => {
if (begun) return;
begun = true;
import('./materials.js?v=d905c9fb').then((m) => m.initMaterials(mat)).catch(() => mat.classList.add('is-flat'));
};
if (!navigator.connection?.saveData) addEventListener('load', () => setTimeout(() => (window.requestIdleCallback ?? setTimeout)(begin), 3600));
const near = new IntersectionObserver(([e]) => {
if (!e.isIntersecting) return;
near.disconnect();
begin();
}, { rootMargin: '120% 0px' });
near.observe(mat);
}
if (!reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) $$('[data-depth], .ph').forEach((sec) => {
const x = { x: 0, v: 0 };
const y = { x: 0, v: 0 };
let tx = 0;
let ty = 0;
let was = '';
sec.addEventListener('pointermove', (e) => {
tx = e.clientX / page.w - 0.5;
ty = e.clientY / page.h - 0.5;
}, { passive: true });
scene(sec, (dt) => {
const k = `${follow(x, tx, dt, 340).toFixed(4)} ${follow(y, ty, dt, 340).toFixed(4)}`;
if (k === was) return;
was = k;
sec.style.setProperty('--px', x.x.toFixed(4));
sec.style.setProperty('--py', y.x.toFixed(4));
});
});
const chapters = $$('[data-ch]');
if (chapters.length && !reduced) {
const list = chapters.map((c) => {
const shade = document.createElement('i');
shade.className = 'ch__shade';
c.firstElementChild.append(shade);
return { c, inn: c.firstElementChild, par: $('.ch__par', c), shade, k: '' };
});
const track = chapters[0].parentElement;
box(track);
chapters.forEach(box);
root.classList.add('has-ch');
scene($('[data-chapters]'), () => {
const tops = list.map(({ c }, i) => Math.max(0, box(track).top + i * box(c).height - page.y));
list.forEach((o, i) => {
const over = i + 1 < list.length ? smooth(clamp(1 - tops[i + 1] / page.h)) : 0;
const come = clamp(1 - tops[i] / page.h);
const key = `${over.toFixed(4)} ${come.toFixed(4)}`;
if (o.k === key) return;
o.k = key;
o.inn.style.transform = `translate3d(0,${(over * -2.5).toFixed(3)}vh,0) scale(${(1 - over * 0.06).toFixed(5)})`;
o.shade.style.opacity = (over * 0.66).toFixed(3);
o.par.style.transform = `translate3d(0,${((1 - come) * 13 - over * 5).toFixed(3)}%,0) scale(${(1.14 - come * 0.1).toFixed(5)})`;
});
});
}
$$('[data-lit]').forEach((sec) => {
const wall = $('[data-lit-wall]', sec);
$('.lit__on', wall)?.remove();
$('[data-lit-glow]', sec)?.remove();
if (reduced) { sec.classList.add('is-bright'); return; }
$$('.logos li', wall).forEach((li, i) => li.style.setProperty('--i', (i % 4) + Math.floor(i / 4)));
wall.classList.add('is-set');
const io = new IntersectionObserver(([e]) => {
if (!e.isIntersecting) return;
wall.classList.add('is-in');
io.disconnect();
}, { rootMargin: '0px 0px -20% 0px', threshold: 0.1 });
io.observe(wall);
});
{
const paint = (el) => {
for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
const cs = getComputedStyle(n);
if (cs.backgroundImage !== 'none' && n === el) return cs.backgroundImage;
if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') return cs.backgroundColor;
}
return getComputedStyle(document.body).backgroundColor;
};
const pad = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
let busy = false;
document.addEventListener('click', (e) => {
const a = e.target.closest('a[href*="#"]');
if (!a || busy || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
const url = new URL(a.href, location.href);
if (url.pathname !== location.pathname || url.search !== location.search || url.hash.length < 2) return;
const to = document.getElementById(decodeURIComponent(url.hash.slice(1)));
if (!to) return;
const y = Math.max(0, to.getBoundingClientRect().top + scrollY - pad());
e.preventDefault();
const arrive = () => {
scrollTo({ top: y, behavior: 'instant' });
history.pushState(null, '', url.hash);
if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1');
to.focus({ preventScroll: true });
};
if (reduced) return arrive();
const pinned = a.matches('.mat__next, .page__next') && a.closest('.cut, .sys, .mat, .visit, .book, .years, .rooms2, .names');
if (!pinned && Math.abs(y - scrollY) < innerHeight * 1.6) {
const y0 = scrollY, d = y - y0, T = Math.min(1500, 700 + Math.abs(d) * .45), t0 = performance.now(), html = document.documentElement;
let live = true;
const stop = () => { live = false; html.style.scrollBehavior = ''; };
addEventListener('wheel', stop, { once: true, passive: true });
addEventListener('touchstart', stop, { once: true, passive: true });
html.style.scrollBehavior = 'auto';
busy = true;
const step = (now) => {
if (!live) { busy = false; return; }
const k = Math.min(1, (now - t0) / T);
scrollTo(0, y0 + d * (k < .5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2));
if (k < 1) return requestAnimationFrame(step);
stop(); busy = false; arrive();
};
return requestAnimationFrame(step);
}
busy = true;
const veil = document.createElement('div');
veil.className = 'hop';
veil.setAttribute('aria-hidden', 'true');
veil.style.background = paint(to);
document.body.append(veil);
void veil.offsetWidth;
veil.classList.add('on');
setTimeout(() => {
arrive();
requestAnimationFrame(() => requestAnimationFrame(() => {
veil.classList.add('off');
veil.classList.remove('on');
setTimeout(() => { veil.remove(); busy = false; }, 1200);
}));
}, 560);
});
}
const hallSec = $('.hall[data-hall-page]');
if (hallSec && !reduced) {
let skipped = false;
let lastY = scrollY;
let going = false;
$$('.hall__exit, .hall__out', hallSec).forEach((a) => a.addEventListener('click', () => { skipped = true; }));
if (hallSec.getBoundingClientRect().bottom < 0) skipped = true;          // the page was opened below the walk
addEventListener('scroll', () => {
const y = scrollY;
const up = y < lastY;
lastY = y;
if (!up || !skipped || going) return;
const r = hallSec.getBoundingClientRect();
if (r.top > -innerHeight || r.bottom < innerHeight * 0.2 || r.bottom > innerHeight * 1.02) return;
going = true;
hush(true);
const veil = document.createElement('div');
veil.className = 'hop';
veil.setAttribute('aria-hidden', 'true');
veil.style.background = '#030906';
document.body.append(veil);
void veil.offsetWidth;
veil.classList.add('on');
const to = () => { scrollTo({ top: hallSec.offsetTop, behavior: 'instant' }); lastY = scrollY; };
setTimeout(() => {
to();
skipped = false;
setTimeout(() => requestAnimationFrame(() => {
to();
veil.classList.add('off');
veil.classList.remove('on');
setTimeout(() => hush(false), 500);
setTimeout(() => { veil.remove(); going = false; }, 1200);
}), 380);
}, 560);
}, { passive: true });
}
if (!reduced && 'IntersectionObserver' in window) {
const PLATES = '.im figure > a, .pieces article > picture, .jy-yr__l picture, .story__p, .record .ad__i picture, .case__i, .sp__i, .rcd__i, .art__img, .cards__p, .prov li > picture, section[aria-labelledby="all-h"] a > picture';
const io = new IntersectionObserver((es) => {
let k = 0;
for (const e of es) {
if (!e.isIntersecting) continue;
e.target.style.setProperty('--pd', `${Math.min(k++, 5) * 0.11}s`);
e.target.classList.add('plate--in');
io.unobserve(e.target);
}
}, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
const seen = new WeakSet();
const take = (p) => {
if (seen.has(p)) return;
seen.add(p);
if (p.getBoundingClientRect().top < innerHeight * 0.85 && document.readyState !== 'complete') return p.classList.add('plate--in');
p.classList.add('plate');
io.observe(p);
};
$$(PLATES).forEach(take);
const main = $('main');
if (main) new MutationObserver(() => $$(PLATES, main).forEach(take)).observe(main, { childList: true, subtree: true });
}
{
const first = $('main > section:first-of-type:is(.ph, .names, .visit, .book, .pl, .vis-top)');
let next = first?.nextElementSibling;
while (next && next.tagName !== 'SECTION') next = next.nextElementSibling;
if (first && next && !$('.mat__next', first)) {
if (!next.id) next.id = 'next';
const host = first.querySelector(':scope > [class$="__pin"], :scope > [data-names-pin]') || first;
const a = document.createElement('a');
a.className = 'mat__next page__next';
a.href = `#${next.id}`;
a.setAttribute('aria-label', 'On to the next section');
const ns = 'http://www.w3.org/2000/svg';
const svg = document.createElementNS(ns, 'svg');
svg.setAttribute('viewBox', '0 0 24 24');
svg.setAttribute('aria-hidden', 'true');
const path = document.createElementNS(ns, 'path');
path.setAttribute('d', 'M12 4v15M6 13l6 6 6-6');
svg.append(path);
a.append(svg);
if (getComputedStyle(host).position === 'static') host.classList.add('has-next');
host.append(a);
}
}
$$('details.faq').forEach((d) => {
const body = $('.faq__a', d);
const ease = { duration: reduced ? 0 : 380, easing: 'cubic-bezier(.2,.8,.2,1)' };
$('summary', d).addEventListener('click', (e) => {
e.preventDefault();
if (d.open) {
body.animate({ height: [`${body.offsetHeight}px`, '0px'] }, ease).onfinish = () => { d.open = false; };
} else {
d.open = true;
body.animate({ height: ['0px', `${body.offsetHeight}px`] }, ease);
}
});
});
const filters = $('[data-filters]');
const hall = $('[data-hall-page]');
if (hall) import('./corridor.js?v=1a5db643').then(async (m) => {
const frames = $$('[data-frame]');
const rows = $$('.cards li');
const status = $('[data-filter-status]');
const walk = await m.initCorridor(hall, frames, (a) => a.click());
const pick = (b) => {
$$('button', filters).forEach((x) => x.setAttribute('aria-pressed', x === b));
rows.forEach((li) => { li.hidden = b.value !== 'all' && li.dataset.place !== b.value; });
walk.filter(b.value);
status.textContent = `${rows.filter((li) => !li.hidden).length} walls shown`;
};
filters.addEventListener('click', (e) => e.target.closest('button') && pick(e.target.closest('button')));
if (/^#(health|work|hospitality|home)$/.test(location.hash)) pick($(`[value=${location.hash.slice(1)}]`, filters));
const sound = $('[data-sound]');
let play;
sound.addEventListener('click', () => {
play ??= m.ambience();
const on = sound.getAttribute('aria-pressed') !== 'true';
sound.setAttribute('aria-pressed', on);
play(on);
});
const mute = () => {
if (sound.getAttribute('aria-pressed') !== 'true') return;
sound.setAttribute('aria-pressed', 'false');
play?.(false);
};
$$('.hall__exit, .hall__out', hall).forEach((a) => a.addEventListener('click', mute));
addEventListener('scroll', () => {
const r = hall.getBoundingClientRect();
if (r.bottom < innerHeight * 0.6 || r.top > innerHeight * 0.4) mute();
}, { passive: true });
document.addEventListener('visibilitychange', () => document.hidden && mute());
});
const shots = $$('a[data-lightbox]');
if (shots.length) {
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const box = document.createElement('dialog');
box.className = 'lightbox';
box.setAttribute('aria-label', 'Project photo');
box.innerHTML = html(`<img class="lightbox__img" alt=""><div class="lightbox__bar"><p class="lightbox__cap" aria-live="polite"></p><button class="round" type="button" data-step="-1" aria-label="Previous photo">${icon('M15 5l-7 7 7 7')}</button><button class="round" type="button" data-step="1" aria-label="Next photo">${icon('M9 5l7 7-7 7')}</button></div><button class="round lightbox__x" type="button" data-close aria-label="Close photo">${icon('M6 6l12 12M18 6L6 18')}</button>`);
document.body.append(box);
const img = $('img', box);
const cap = $('.lightbox__cap', box);
let list = shots;
let at = 0;
const title = (a) => {
const near = a.dataset.title ?? $('.tile__cap', a)?.textContent ?? a.closest('figure')?.querySelector('figcaption span')?.textContent
?? a.closest('li')?.querySelector('.rm__cap b, figcaption b')?.textContent;
if (near?.trim()) return near.trim();
const t = ($('img', a)?.alt ?? '').replace(/^(illustration|photo(graph)?|render(ing)?)\s*:\s*/i, '').split(/,|;| with | where | beside | behind | under | below | beneath | above | around | at | in front of | in the | in a | in an | on the | of the /i)[0].trim();
return t ? t[0].toUpperCase() + t.slice(1) : '';
};
const show = (i) => {
at = (i + list.length) % list.length;
const a = list[at];
img.src = a.href;
img.alt = $('img', a)?.alt ?? a.dataset.title ?? '';
cap.textContent = title(a);
v.s = 1; v.x = 0; v.y = 0; img.style.transition = 'none'; img.style.transform = '';
img.classList.remove('swap');
void img.offsetWidth;
img.classList.add('swap');
};
shots.forEach((a) => a.addEventListener('click', (e) => {
if (e.metaKey || e.ctrlKey) return;
e.preventDefault();
list = shots.filter((s) => !s.closest('[hidden]'));
const thumb = $('img', a);
const open = () => {
show(list.indexOf(a));
img.classList.remove('swap');
box.showModal();
};
if (!thumb || !document.startViewTransition || reduced) return open();
root.classList.add('morph');
thumb.style.viewTransitionName = 'shot';
const full = new Image();
full.src = a.href;
Promise.race([full.decode().catch(() => {}), new Promise((r) => { setTimeout(r, 350); })]).then(() => {
const vt = document.startViewTransition(() => {
thumb.style.viewTransitionName = '';
img.style.viewTransitionName = 'shot';
open();
});
vt.finished.finally(() => {
img.style.viewTransitionName = '';
root.classList.remove('morph');
});
});
}));
box.addEventListener('click', (e) => {
const b = e.target.closest('button');
if (b?.dataset.step) show(at + Number(b.dataset.step));
else if (b || e.target === box) box.close();
else if (e.target === img && !moved && v.s <= 1.02) {
if (matchMedia('(pointer: coarse)').matches) setTimeout(() => { if (!lastTap || performance.now() - lastTap < 330) return; if (v.s <= 1.02) box.close(); }, 340);
else box.close();
}
});
box.addEventListener('keydown', (e) => {
if (e.key === 'ArrowRight') show(at + 1);
if (e.key === 'ArrowLeft') show(at - 1);
});
const v = { s: 1, x: 0, y: 0 };
const pts = new Map();
let g = null;
let moved = false;
let lastTap = 0;
const put = (ease) => {
img.style.transition = ease ? 'transform .45s cubic-bezier(.22, 1, .36, 1)' : 'none';
img.style.transform = v.s === 1 && !v.x && !v.y ? '' : `translate3d(${v.x}px,${v.y}px,0) scale(${v.s})`;
};
const home = (ease) => { v.s = 1; v.x = 0; v.y = 0; put(ease); };
const keep = () => {
const w = img.offsetWidth * v.s;
const h = img.offsetHeight * v.s;
const bx = img.offsetLeft;
const by = img.offsetTop;
if (v.s <= 1) return home(true);
v.x = w <= innerWidth ? (innerWidth - w) / 2 - bx : Math.min(-bx, Math.max(innerWidth - w - bx, v.x));
v.y = h <= innerHeight ? (innerHeight - h) / 2 - by : Math.min(-by, Math.max(innerHeight - h - by, v.y));
put(true);
};
const zoomAt = (s2, cx, cy) => {
const ox = img.offsetLeft;
const oy = img.offsetTop;
const lx = (cx - ox - v.x) / v.s;
const ly = (cy - oy - v.y) / v.s;
v.s = Math.min(5, Math.max(0.7, s2));
v.x = cx - ox - lx * v.s;
v.y = cy - oy - ly * v.s;
};
img.style.transformOrigin = '0 0';
img.style.touchAction = 'none';
img.addEventListener('pointerdown', (e) => {
if (e.pointerType === 'mouse') return;
img.setPointerCapture(e.pointerId);
pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
const p = [...pts.values()];
if (p.length === 1) { g = { x: p[0].x, y: p[0].y, vx: v.x, vy: v.y, sx: p[0].x }; moved = false; }
if (p.length === 2) g = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), s: v.s };
});
img.addEventListener('pointermove', (e) => {
if (!pts.has(e.pointerId) || !g) return;
pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
const p = [...pts.values()];
if (p.length >= 2 && g.d) {
moved = true;
zoomAt(g.s * (Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / g.d), (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
put(false);
} else if (p.length === 1 && g.vx !== undefined) {
const dx = e.clientX - g.x;
const dy = e.clientY - g.y;
if (Math.hypot(dx, dy) > 6) moved = true;
if (v.s > 1) { v.x = g.vx + dx; v.y = g.vy + dy; put(false); }
else { img.style.transition = 'none'; img.style.transform = `translate3d(${dx * 0.6}px,0,0)`; }
}
});
const up = (e) => {
if (!pts.has(e.pointerId)) return;
pts.delete(e.pointerId);
if (pts.size) { const p = [...pts.values()][0]; g = { x: p.x, y: p.y, vx: v.x, vy: v.y, sx: p.x }; return; }
const dx = e.clientX - (g?.sx ?? e.clientX);
g = null;
if (v.s <= 1.02 && moved && Math.abs(dx) > 50) { home(false); show(at + (dx < 0 ? 1 : -1)); return; }
if (!moved && e.type === 'pointerup') {
const t = performance.now();
if (t - lastTap < 320) {
lastTap = 0;
if (v.s > 1.05) home(true);
else { zoomAt(2.5, e.clientX, e.clientY); keep(); }
return;
}
lastTap = t;
}
keep();
};
img.addEventListener('pointerup', up);
img.addEventListener('pointercancel', up);
box.addEventListener('close', () => home(false));
}
for (const [sel, file, fn] of [['[data-book]', './book.js?v=439592c8', 'initBook'], ['[data-names]', './tale.js?v=61eade04', 'clearing']]) {
const el = $(sel);
if (!el) continue;
if (reduced) el.classList.add('is-flat');
else (file === './book.js?v=439592c8' ? import('./book.js?v=439592c8') : import('./tale.js?v=61eade04')).then((m) => m[fn](el)).catch(() => el.classList.add('is-flat'));
}
const visit = $('[data-visit]');
if (visit) import('./visit.js?v=a3d6b872').then((x) => x.initVisit(visit));
const plants = $('[data-plants]');
if (plants) import('./plants.js?v=b73b61dc').then((x) => x.initPlants(plants));
const cut = $('[data-cut]');
if (cut) {
const near = new IntersectionObserver(([e]) => {
if (!e.isIntersecting) return;
near.disconnect();
quiet(cut, 1).then(() => import('./cut.js?v=942f1a85')).then((x) => x.initCut(cut)).catch(() => cut.classList.add('is-flat'));
}, { rootMargin: '200% 0px' });
near.observe(cut);
}
const pals = $('[data-pals]');
if (pals) {
const show = (b) => {
$$('button', pals).forEach((x) => x.setAttribute('aria-pressed', x === b));
let n = 0;
$$('[data-pal]').forEach((c) => {
const hide = c.dataset.pal !== b.dataset.palAt;
const came = c.hidden && !hide;
c.hidden = hide;
if (came && !reduced) c.animate([{ opacity: 0, transform: 'translateY(1.4rem)' }, { opacity: 1, transform: 'none' }], { duration: 850, delay: (n++ % 4) * 70, easing: 'cubic-bezier(.19,.8,.22,1)', fill: 'backwards' });
});
};
pals.addEventListener('click', (e) => e.target.closest('button') && show(e.target.closest('button')));
show($('button', pals));
}
const provs = $('[data-provs]');
if (provs) provs.addEventListener('click', (e) => {
const b = e.target.closest('[data-prov-at]');
if (!b) return;
$$('[data-prov-at]', provs).forEach((x) => x.setAttribute('aria-pressed', x === b));
$$('[data-prov]', provs).forEach((x) => x.classList.toggle('on', x.dataset.prov === b.dataset.provAt));
});
for (const [sel, fn] of [['[data-reel]', 'reel'], ['[data-years]', 'years'], ['[data-timelapse]', 'timelapse']]) {
const el = $(sel);
if (el) import('./reel.js?v=30772de6').then((m) => m[fn](el));
}
const form = $('[data-form]');
if (form) import('./form.js?v=c2f091d7').then((m) => m.initForm(form));
const dock = $('[data-dock]');
if (dock && hero) {
new IntersectionObserver(([e]) => dock.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0)).observe(hero.closest('[data-pin]'));
} else if (dock && ($('[data-form]') || vis)) {
dock.remove(); // these pages already end in an action
} else if (dock) {
addEventListener('scroll', () => dock.classList.toggle('on', scrollY > 320), { passive: true });
}
const end = $('.cta');
if (dock && end) new IntersectionObserver(([e]) => dock.classList.toggle('away', e.isIntersecting)).observe(end);
if (dock) {
let last = scrollY;
addEventListener('scroll', () => {
const y = scrollY;
if (Math.abs(y - last) < 8) return;
dock.classList.toggle('down', y > last && y > 320);
last = y;
}, { passive: true });
}
const fetched = new Set([location.pathname]);
const warm = (e) => {
const a = e.target.closest?.('a[href*=".html"]:not([href^="http"])');
if (!a || a.matches('[data-lightbox]') || navigator.connection?.saveData) return;
const path = new URL(a.href).pathname;
if (fetched.has(path)) return;
fetched.add(path);
const l = document.createElement('link');
l.rel = 'prefetch';
l.href = path;
document.head.append(l);
};
document.addEventListener('pointerover', warm, { passive: true });
document.addEventListener('touchstart', warm, { passive: true });
