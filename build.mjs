/* Zero-dependency static build: src/ -> public/.   Run: node build.mjs
   Pages are plain HTML with a JSON header comment and a few {{tags}}:
     {{> partial}}                 include src/partials/partial.html
     {{img name | sizes | class}}  responsive <picture> from images.manifest.json
     {{eager name | sizes | class}} same, but high priority (above the fold)
     {{tall name | sizes | class | its width there}}   same, but upright screens are given its upright sibling, name-tall
     {{phone name | sizes | class | its width there}}  same, but phones are given the crop cut for them, name-phone
     {{js:expression}}             helper output, see `helpers` below            */
import { minCss, slim } from './tools/css.mjs';
import { minJs, said } from './tools/js.mjs';
import { checkLinks } from './tools/links.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const SITE = 'https://www.modiwall.com';
const OUT = 'public';
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n'); // same hashes on Windows and elsewhere
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 8);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const images = JSON.parse(read('src/images.manifest.json'));

mkdirSync(OUT, { recursive: true });
cpSync('src/static', OUT, { recursive: true });

/* ---- css + js ---- */
const whole = minCss(['base', 'layout', 'home', 'pages', 'lux', 'lux2', 'lux3', 'lux4', 'cta', 'edit', 'actions', 'ui', 'fit', 'move', 'phone', 'app', 'hand'].map((f) => `src/css/${f}.css`).map(read).join('\n'));
// one bracket too few and everything after it is lost to some visitors, without a word
for (const f of readdirSync('src/css')) {
  const t = read(`src/css/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"|'[^']*'/g, '');
  if (t.split('{').length !== t.split('}').length) throw new Error(`src/css/${f}: its brackets do not match`);
}
mkdirSync(`${OUT}/css`, { recursive: true });
mkdirSync(`${OUT}/js`, { recursive: true });
const ver = {};
// A script's version is the hash of its output, which names the versions of what it imports,
// so a change to wall.js also renews main.js and no cached copy keeps loading the old one.
const built = new Set();
function buildJs(f, chain = []) {
  if (built.has(f)) return;
  if (chain.includes(f)) throw new Error(`Import cycle: ${[...chain, f].join(' > ')}`);
  const body = minJs(read(`src/js/${f}`)).replace(/(['"])\.\/([a-z-]+\.js)\1/g, (_, q, n) => {
    buildJs(n, [...chain, f]);
    return `${q}./${n}?v=${ver[`js/${n}`]}${q}`;
  });
  ver[`js/${f}`] = hash(body);
  writeFileSync(`${OUT}/js/${f}`, body);
  built.add(f);
}
// only what a page can come to load: these two, and whatever they import
['boot.js', 'main.js'].forEach((f) => buildJs(f));
// and not one of them with a slip in it: a script that cannot be read takes its whole scene with it
for (const f of built) execFileSync(process.execPath, ['--check', `${OUT}/js/${f}`], { stdio: 'inherit' });

/* ---- what a page asks for at once: the typefaces on its first screen, and the scripts main.js cannot start without ---- */
// a typeface is kept by the browser for good, so its address carries the hash of what is in it
const faces = Object.fromEntries(readdirSync('src/static/fonts').filter((f) => f.endsWith('.woff2')).map((f) => [f, hash(readFileSync(`src/static/fonts/${f}`))]));
const dated = (s) => s.replace(/\bfonts\/([\w-]+\.woff2)(?!\?)/g, (m, f) => `${m}?v=${faces[f]}`);
const UPRIGHT = ['projects-artificial-walls', 'plants', 'journal', 'privacy-policy', 'thank-you', '404']; // nothing on their first screen is in italics
const FIRST = { 'get-a-quote': ['form', 'elevation'] }; // what a page is for should not wait for main.js to ask
const early = (page) => [
  ...['montserrat-var', 'cormorant-500-normal', ...(UPRIGHT.includes(page) ? [] : ['cormorant-400-italic'])].map((f) => dated(`<link rel="preload" href="/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`)),
  ...['html', 'frame', ...(FIRST[page] ?? [])].map((f) => `<link rel="modulepreload" href="/js/${f}.js?v=${ver[`js/${f}.js`]}">`),
].join('\n');

/* ---- helpers ---- */
// a width, or a list of them by width of screen, as dense screens are given it: the last pixels cost more than they show
const dense = (list) => [[2.5, .62], [1.5, .8], [0, 1]].flatMap(([d, k]) => list.split(/,\s*/).map((x) => {
  const [, when = '', size] = x.match(/^(\(.*\))?\s*(\S+)$/);
  return [[when, d && `(min-resolution: ${d}dppx)`].filter(Boolean).join(' and '), k === 1 ? size : `calc(${size} * ${String(k).replace('0.', '.')})`].filter(Boolean).join(' ');
})).join(', ');
// use: "img", or "eager" on the first screen, or "tall" or "phone" where it is shown as an upright picture on an upright screen
// (as: how wide it is drawn there)
function picture(name, sizes = '100vw', cls = '', use = 'img', as = '') {
  const eager = use === 'eager';
  const im = images[name];
  if (!im) throw new Error(`Unknown image: ${name}`);
  const fb = im.widths.includes(im.fallback) ? im.fallback : im.widths[0];
  const h = Math.round((im.h * fb) / im.w);
  // no wider than 2048: on a dense laptop screen the 2880 versions cost twice the bytes for detail a photograph does not show
  const ws = im.widths.filter((w) => w <= 2048).length ? im.widths.filter((w) => w <= 2048) : im.widths;
  const set = ws.map((w) => `/img/${name}-${w}.avif ${w}w`).join(', ');
  const load = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  // on a phone the last pixels cost more to fetch than they show: dense screens are given about one and a half to the point
  const phone = sizes.split(',').at(-1).trim();
  const sz = `(max-width: 800px) and (min-resolution: 2.5dppx) calc(${phone} * .62), (max-width: 800px) and (min-resolution: 1.5dppx) calc(${phone} * .8), ${sizes}`;
  // an upright screen is given an upright picture, where there is one, rather than a slice of the wide one; only where it
  // is shown upright there, or it would be fetched as well as the wide one shown elsewhere on the page
  const kin = use === 'phone' ? 'phone' : 'tall';
  const t = use === 'img' ? null : images[`${name}-${kin}`];
  if (!t && (use === 'phone' || use === 'tall')) throw new Error(`No ${name}-${kin} to show`);
  // an opening is drawn as tall as the screen (or as the vh the sizes give tall screens), so as wide as its own shape makes that
  const tv = as || `${Math.round((+(sizes.match(/max-aspect-ratio:\s*4\/5\)\s*(\d+)vh/)?.[1] ?? 100) * (t?.w ?? 0)) / (t?.h || 1))}vh`;
  const on = kin === 'phone' ? '(max-width: 600px) and (orientation: portrait)' : '(max-aspect-ratio: 4/5)';
  const tall = t ? `<source type="image/avif" media="${on}" srcset="${t.widths.map((w) => `/img/${name}-${kin}-${w}.avif ${w}w`).join(', ')}" sizes="${dense(tv)}">` : '';
  const tone = !im.kind && im.avg ? ` data-tone="${im.avg}"` : '';
  return `<picture${cls ? ` class="${cls}"` : ''}${tone}>${tall}<source type="image/avif" srcset="${set}" sizes="${sz}"><img src="/img/${name}-${fb}.jpg" width="${fb}" height="${h}" alt="${esc(im.alt)}" ${load} decoding="async"></picture>`;
}
const full = (name) => { const im = images[name]; return `/img/${name}-${im.widths.at(-1)}.avif`; };

// a tile's real width (see .tiles in layout.css), so small tiles fetch small files and wide ones stay sharp
const tileSizes = (span, i) => {
  const cols = Number(span.match(/\bw(\d+)\b/)?.[1] ?? 4) / 12;
  return `(min-width:1100px) min(${(cols * 100).toFixed(1)}vw, ${(cols * 90).toFixed(1)}rem), (min-width:801px) ${/\bwide\b/.test(span) ? 100 : 50}vw, 78vw`;
};
const gallery = (items) => items.map(([name, place, title, span = ''], i) => `<li class="tile ${span}" data-place="${place}"><a href="${full(name)}" data-lightbox data-w="${images[name].w}" data-h="${images[name].h}">${picture(name, tileSizes(span, i))}<span class="tile__cap">${title}</span></a></li>`).join('\n');

/* ---- journal: pages named journal-*.html carry a "post" in their header ---- */
const metaOf = (raw) => JSON.parse(raw.match(/^<!--\s*(\{[\s\S]*?\})\s*-->/)[1]);
const words = (raw) => raw.replace(/^<!--[\s\S]*?-->/, '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
const posts = readdirSync('src/pages').filter((f) => /^journal-.+\.html$/.test(f)).map((f) => {
  const raw = read(`src/pages/${f}`);
  const m = metaOf(raw);
  return { slug: f.slice(8, -5), url: `/${f}`, words: words(raw), minutes: Math.max(1, Math.ceil(words(raw) / 220)), description: m.description, ...m.post };
});
const postOf = Object.fromEntries(posts.map((p) => [p.slug, p]));
const longDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const storyCard = (p, sizes, big = false) => `<a class="story${big ? ' story--lead' : ''}" href="${p.url}" data-cursor="Read"><span class="story__p">${picture(p.image, sizes)}</span><span class="story__t"><small><span>${p.topic} · ${p.minutes} min<span> read</span></span></small><b>${p.head}</b><span>${p.stand}</span></span></a>`;

// the journal in chapters: what each is called, what it is for, and its stories in order
const CHAPTERS = [
  ['rooms', 'The rooms', 'Where a wall belongs, and what it does there.', ['feature-wall-ideas', 'double-volume-living-wall', 'entrance-hall-living-wall', 'living-wall-bathroom', 'patio-vertical-garden', 'pool-and-boundary-wall-garden', 'office-reception-living-wall', 'hotel-restaurant-living-wall']],
  ['plants', 'Plants', 'What grows, where, and in which light.', ['best-indoor-living-wall-plants', 'best-outdoor-living-wall-plants', 'vertical-garden-plants-by-province', 'indoor-living-wall-light', 'living-wall-grow-lights', 'pet-safe-living-wall', 'herb-living-wall']],
  ['keeping', 'Living with one', 'Water, power, insects and the years.', ['how-to-water-a-living-wall', 'living-wall-lifespan', 'why-living-walls-fail', 'living-wall-load-shedding', 'living-wall-mosquitoes']],
  ['before', 'Before you build', 'What to ask, and what to draw first.', ['what-is-a-living-wall', 'living-wall-cost-south-africa', 'is-a-living-wall-worth-it', 'living-wall-installation', 'living-wall-damp', 'living-wall-weight', 'living-or-artificial-wall', 'moss-wall-or-living-wall', 'estate-living-wall-approval', 'living-wall-architects-brief']],
  ['evidence', 'The evidence', 'What has been measured, and what has been won.', ['vertical-garden-health-benefits', 'do-plants-clean-the-air', 'two-gold-walls']],
];
const ORDER = CHAPTERS.flatMap((c) => c[3]);
posts.sort((a, c) => ORDER.indexOf(a.slug) - ORDER.indexOf(c.slug));
posts.forEach((p) => { if (!ORDER.includes(p.slug)) throw new Error(`Story in no chapter: ${p.slug}`); });
// the first words of an article, as plain text
const opening = (slug) => {
  const raw = read(`src/pages/journal-${slug}.html`).replace(/^<!--[\s\S]*?-->/, '');
  const paras = [...raw.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()).filter((t) => t.length > 60);
  return paras.slice(0, 6).join(' ').split(' ').slice(0, 210).join(' ');
};
const pulled = (slug) => (read(`src/pages/journal-${slug}.html`).match(/<blockquote>([\s\S]*?)<\/blockquote>/)?.[1] ?? '').replace(/<[^>]+>/g, '').trim();
// the closing invitation (src/partials/cta.html): a page's "cta" header is [what we say, second action, its link, role];
// journal stories take theirs from their chapter
const CTA = {
  page: ['Tell us where the wall will stand and how the light falls. We will tell you what could live there.', 'See it on your wall', '/plants.html#try'],
  rooms: ['Every room asks for a different wall. Tell us about yours, and we will design one for it.', 'See it on your wall', '/plants.html#try'],
  plants: ['We choose every plant for the light it will live in, and the province it will grow in.', 'See the plantings', '/plants.html'],
  keeping: ['We made it, so we stay. Our own team returns weekly or monthly.', 'What a care visit covers', '/how-it-works.html#care'],
  before: ['Bring us in while the drawings are open, when every decision still costs least.', 'Speak to us first', '/get-a-quote.html#contact'],
  evidence: ['Tell us about the room, and we will say plainly what a wall can do there, and what it cannot.', 'Clients and awards', '/journey.html#clients'],
};
const CTA_ROLE = { 'office-reception-living-wall': 'business', 'hotel-restaurant-living-wall': 'business', 'living-wall-architects-brief': 'architect', 'estate-living-wall-approval': 'estate' };
const ctaOf = (data) => {
  const slug = data.post && posts.find((p) => p.head === data.post.head)?.slug;
  const [say, alt, href, role = CTA_ROLE[slug]] = data.cta ?? (slug ? CTA[CHAPTERS.find((c) => c[3].includes(slug))[0]] : CTA.page);
  return { say, alt, href, q: role ? `?role=${role}` : '' };
};
// a page's first heading, a span to each word, so its words can come up one after another with no script at all (see
// move.css); it is still read out as one line
const spelled = (inner) => {
  const all = [];
  let word = [], it = false;
  for (const bit of inner.split(/(<\/?em>|\s+)/)) {
    if (!bit) continue;
    if (/^</.test(bit)) it = bit === '<em>';
    else if (/^\s+$/.test(bit)) { if (word.length) all.push(word); word = []; } else word.push(it ? `<em>${bit}</em>` : bit);
  }
  if (word.length) all.push(word);
  return all.map((w) => `<span class="w" aria-hidden="true"><span>${w.join('')}</span></span>`).join(' ');
};
const spell = (html) => html.replace(/(<section class="(?:ph|vis-top|wrap lost|open)\b[^"]*"[^>]*>(?:(?!<\/section>)[\s\S])*?)<h1((?: id="[^"]*")?)>([\s\S]*?)<\/h1>/, (_, before, at, inner) => `${before}<h1${at} class="words in" aria-label="${inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()}">${spelled(inner.trim())}</h1>`);

// the plants on their own are shown small: each is offered at half the size as well
const small = (html) => html.replace(/<img src="\/img\/plants\/(\w+)\.avif" width="720" height="720"/g, (_, n) => `<img src="/img/plants/${n}.avif" srcset="/img/plants/${n}-360.avif 360w, /img/plants/${n}.avif 720w" sizes="(max-width: 800px) 30vw, 14vw" width="720" height="720"`);

const helpers = {
  cta: ctaOf,
  // the small arrow at the foot of a page's opening, on to what follows it
  onward: (id) => `<a class="mat__next page__next" href="#${id}" aria-label="On to the next section"><svg class="ico" viewBox="0 0 256 256" aria-hidden="true"><path d="M205.66,149.66l-72,72a8,8,0,0,1-11.32,0l-72-72a8,8,0,0,1,11.32-11.32L120,196.69V40a8,8,0,0,1,16,0V196.69l58.34-58.35a8,8,0,0,1,11.32,11.32Z"/></svg></a>`,
  // the stories in their chapters, each carrying what the book sets on its pages
  index: () => CHAPTERS.map(([id, name, sub, slugs]) => `<section class="jg" id="${id}" aria-labelledby="${id}-h"><div class="jg__h"><h3 id="${id}-h">${name}</h3><p>${sub}</p>${id === 'plants' ? `<a class="link" href="/plants.html">Our plants</a><div class="jg__sp" aria-hidden="true">${['marble', 'bulb', 'fern', 'setc'].map((k) => `<img src="/img/plants/${k}.avif" width="720" height="720" alt="" loading="lazy" decoding="async">`).join('')}</div>` : ''}</div><ul class="jg__l" data-swipe="pics">${slugs.map((slug, n) => {
    const p = postOf[slug];
    const im = images[p.image];
    const at = (w) => `/img/${p.image}-${im.widths.find((x) => x >= w) ?? im.widths.at(-1)}.avif`;
    return `<li${n ? '' : ' class="jg__one"'}><a class="jc" href="${p.url}" data-story data-cursor="Read" data-group="${id}" data-group-name="${name}" data-group-say="${sub}" data-head="${esc(p.head)}" data-stand="${esc(p.stand)}" data-alt="${esc(im.alt)}" data-minutes="${p.minutes}" data-img="${at(1280)}" data-quote="${esc(pulled(slug))}" data-open="${esc(opening(slug))}"><span class="jc__p">${picture(p.image, `(min-width:901px) ${n ? 32 : 66}vw, (min-width:801px) ${n ? 29 : 92}vw, 78vw`)}</span><span class="jc__t"><b>${p.head}</b><span>${p.stand}</span><small>${p.minutes} minute read</small></span></a></li>`;
  }).join('')}</ul></section>`).join('\n'),
  chapters: () => `<button type="button" value="all" aria-pressed="true">All</button>${CHAPTERS.map(([id, name]) => `<button type="button" value="${id}" aria-pressed="false">${name}</button>`).join('')}`,
  // who lives with a wall, one name to each clearing in the leaves
  names: () => helpers.clientList.map(([f, name, h, w, hh, note]) => `<li class="nm" data-name><img src="/img/clients/${f}.svg" width="${w}" height="${hh}" alt="${name}" style-h="${h}" class="nm--${f}" decoding="async">${note ? `<p>${note}</p>` : ''}</li>`).join('\n').replace(/ style-h="[^"]*"/g, ''),
  nameMarks: () => helpers.clientList.map(([, name]) => `<li><button type="button" data-mark-at>${name}</button></li>`).join(''),
  clientList: [['netcare', 'Netcare', 4.9, 600, 479, 'An atrium at Pinehaven Hospital that lives on daylight alone. SALI gold, 2016.'], ['sun-city', 'Sun City', 3.9, 600, 237, 'A steel tree under a skylight, clad in planted panels. SALI gold, 2017.'], ['hollard', 'Hollard', 2.9, 600, 159], ['virgin-active', 'Virgin Active', 4.2, 600, 286], ['old-mutual', 'Old Mutual', 2.35, 600, 132], ['bidvest', 'Bidvest TopTurf', 4.1, 600, 313, 'Built both of our gold award walls with us.'], ['nedbank-golf', 'Nedbank Golf Challenge', 5.6, 600, 600], ['torrecid', 'Torrecid', 2.9, 600, 176]],
  stories: (slugs) => `<ul class="stories stories--3" data-swipe="pics">${slugs.map((x, n) => `<li>${storyCard(postOf[x], `(min-width:901px) 30vw, (min-width:801px) ${n ? 31 : 92}vw, 78vw`)}</li>`).join('')}</ul>`,
  gallery,
  // optical heights, so every client carries the same weight on the page
  clients: () => [['netcare', 'Netcare', 4.9, 600, 479], ['hollard', 'Hollard', 2.9, 600, 159], ['sun-city', 'Sun City', 3.9, 600, 237], ['virgin-active', 'Virgin Active', 4.2, 600, 286], ['old-mutual', 'Old Mutual', 2.35, 600, 132], ['bidvest', 'Bidvest TopTurf', 4.1, 600, 313], ['nedbank-golf', 'Nedbank Golf Challenge', 5.6, 600, 600], ['torrecid', 'Torrecid', 2.9, 600, 176]]
    .map(([f, name, h, w, hh]) => `<li class="cl cl--${f}"><img src="/img/clients/${f}.svg" width="${w}" height="${hh}" alt="${name}" loading="lazy" decoding="async"><span class="cl__k" aria-hidden="true">${{ netcare: 'Hospitals', hollard: 'Insurance', 'sun-city': 'Resort', 'virgin-active': 'Health clubs', 'old-mutual': 'Financial services', bidvest: 'Landscape partner', 'nedbank-golf': 'Golf', torrecid: 'Ceramics' }[f]}</span></li>`).join(''),
  // every wall, as a card on the living walls page
  cards: (items) => items.map(([name, place, title], i) => {
    const where = { home: 'Private home', health: 'Healthcare', work: 'Office', hospitality: 'Hospitality and retail', artificial: 'Artificial green wall' }[place];
    return `<li data-place="${place}"><a href="${full(name)}" data-lightbox data-cursor="View" data-title="${esc(title)}"><span class="cards__p">${picture(name, `(min-width:1000px) 30vw, (min-width:801px) 46vw, 56vw`)}</span><span class="tile__cap2"><b>${title}</b><span>${where}</span></span></a></li>`;
  }).join('\n'),
  // the phone's own opening to the work: a wall to a card, each with all its photographs for the viewer (src/js/viewer.js)
  walls: () => [
    ['Private homes', 'Twelve rooms', 'From a marble bathroom to the view from the dining table.', 'phone', 'bathroom', [['bathroom', 'The bathroom'], ['pendants', 'The double volume'], ['pool', 'The pool'], ['sofa', 'The living room'], ['urns', 'The garden'], ['stairs', 'The staircase'], ['patterned-floor', 'The stairwell'], ['lounge-art', 'The lounge'], ['skylight', 'The courtyard'], ['piano', 'The music room'], ['glass-doors', 'The view from the table'], ['home-table', 'The dining room']]],
    ['Hospital · SALI gold, 2016', 'Netcare Pinehaven', 'An atrium wall that lives on daylight alone, in a room where people wait.', 'img', 'pinehaven-tall', [['pinehaven-tall', 'The waiting area'], ['pinehaven', 'The atrium'], ['pinehaven-chairs', 'Below the wall'], ['pinehaven-lounge', 'The seating']]],
    ['Resort · SALI gold, 2017', 'Sun City', 'A steel tree under a skylight, clad in living panels.', 'img', 'sun-city', [['sun-city', 'The steel tree']]],
    ['Office · Planted in 2019', 'Hollard', 'One wall, photographed for nearly six years.', 'phone', 'year-2023-04', [['year-2019-05', 'May 2019, planted'], ['year-2019-08', 'August 2019'], ['year-2022-01', 'January 2022'], ['year-2023-04', 'April 2023'], ['year-2025-02', 'February 2025']]],
    ['Hospitality', 'Zanzibar', 'Double height: fern, philodendron and begonia.', 'img', 'zanzibar', [['zanzibar', 'The whole wall'], ['zanzibar-detail', 'Closer']]],
  ].map(([where, name, say, use, cover, shots], i) => {
    const set = shots.map(([n, t]) => { const im = images[n]; return { s: `/img/${n}-${im.widths.find((w) => w >= 1440) ?? im.widths.at(-1)}.avif`, f: full(n), w: im.w, h: im.h, a: im.alt, t, p: name, c: im.avg }; });
    const n = shots.length;
    return `<li class="mw__i mw__i--${i}"><a class="mw__c" href="${set[0].f}" data-shots="${esc(JSON.stringify(set))}" aria-label="${name}: open ${n > 1 ? `${n} photographs` : 'the photograph'}"><span class="mw__p">${picture(cover, '92vw', '', use, use === 'phone' ? '92vw' : '')}</span><span class="mw__t"><small>${where}</small><b>${name}</b><span>${say}</span></span><span class="mw__n" aria-hidden="true">${n > 1 ? `${n} photographs` : 'Look closer'}</span></a></li>`;
  }).join('\n'),
  faq: (list) => list.map(([q, a]) => `<details class="faq"><summary>${q}</summary><div class="faq__a"><div><p>${a}</p></div></div></details>`).join('\n'),
};

const ORG = {
  '@type': 'HomeAndConstructionBusiness', '@id': `${SITE}/#business`, name: 'Modiwall Vertical Gardens', alternateName: 'Modiwall', url: `${SITE}/`,
  logo: { '@type': 'ImageObject', '@id': `${SITE}/#logo`, url: `${SITE}/img/icon-maskable-512.png`, width: 512, height: 512, caption: 'Modiwall' },
  image: `${SITE}/img/og.jpg`, telephone: '+27768740299', email: 'info@modiwall.com', foundingDate: '2012',
  founder: { '@type': 'Person', '@id': `${SITE}/#founder`, name: 'Charl Baker', jobTitle: 'Founder and MD', worksFor: { '@id': `${SITE}/#business` }, url: `${SITE}/journey.html` },
  award: ['South African Landscapers Institute gold, 2016: Netcare Pinehaven Hospital, built with Modiwall by Bidvest TopTurf', 'South African Landscapers Institute gold, 2017: Sun City, built with Modiwall by Bidvest TopTurf'],
  contactPoint: { '@type': 'ContactPoint', contactType: 'sales', telephone: '+27768740299', email: 'info@modiwall.com', areaServed: 'ZA', url: `${SITE}/get-a-quote.html` },
  description: 'Modiwall designs, makes, installs and maintains living vertical gardens and artificial green walls across South Africa.',
  address: { '@type': 'PostalAddress', addressLocality: 'Centurion', addressRegion: 'Gauteng', addressCountry: 'ZA' },
  areaServed: [{ '@type': 'Country', name: 'South Africa' }, { '@type': 'Continent', name: 'Africa' }],
  knowsAbout: ['vertical gardens', 'living walls', 'green walls', 'artificial green walls', 'biophilic design'],
  sameAs: ['https://www.facebook.com/modiwall', 'https://www.instagram.com/modiwall_gardens/', 'https://www.linkedin.com/company/modiwall-vertical-gardens/', 'https://www.youtube.com/@modiwallverticalgardens3531'],
};

const expand = (html, ctx) => html
  .replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, n) => expand(read(`src/partials/${n}.html`), ctx))
  .replace(/\{\{(img|eager|tall|phone)\s+([\w-]+)((?:\s*\|[^|}]*)*)\}\}/g, (_, use, n, rest) => {
    const [s, c, as] = rest.split('|').slice(1).map((x) => x.trim());
    return picture(n, s || '100vw', c || '', use, as || '');
  })
  .replace(/\{\{js:([\s\S]*?)\}\}/g, (_, code) => new Function(...Object.keys(helpers), 'data', `return ${code}`)(...Object.values(helpers), ctx.data || {}))
  .replace(/\{\{(\w+)\}\}/g, (_, k) => ctx[k] ?? '');

/* ---- pages ---- */
// the date a page last changed: a story carries its own; any other page's is the day its source last changed in git
// (today, if it is changed and not yet committed). Search engines only trust the date when it is honest
const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const lastmod = (file) => {
  const src = `src/pages/${file}`;
  const d = git('status', '--porcelain', '--', src) ? today() : git('log', '-1', '--format=%cs', '--', src);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
};
// the sitemap, most important first: the pages, then the stories in their chapters, then the small print
const RANK = ['index', 'vertical-garden', 'how-it-works', 'plants', 'projects-artificial-walls', 'journey', 'get-a-quote', 'journal'];
const rank = (file) => { const n = file.slice(0, -5); const k = RANK.indexOf(n); return k >= 0 ? k : n.startsWith('journal-') ? 100 + ORDER.indexOf(n.slice(8)) : 900; };
const pages = readdirSync('src/pages').filter((f) => f.endsWith('.html'));
const sitemap = [];
const made = [];
for (const file of pages) {
  const raw = read(`src/pages/${file}`);
  const m = raw.match(/^<!--\s*(\{[\s\S]*?\})\s*-->/);
  const meta = JSON.parse(m[1]);
  const path = file === 'index.html' ? '/' : `/${file}`;
  const url = SITE + path;
  // share card: the page's opening photo when tools/images.py has cut one, else the courtyard
  const lead = meta.post?.image ?? raw.match(/\{\{eager\s+([\w-]+)/)?.[1];
  const share = lead && existsSync(`${OUT}/img/share-${lead}.jpg`)
    ? { src: `${SITE}/img/share-${lead}.jpg`, alt: images[lead].alt }
    : { src: `${SITE}/img/og.jpg`, alt: 'Courtyard living wall planted in bands of fern, lime and burgundy foliage' };
  const graph = [ORG, { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: 'Modiwall', alternateName: 'Modiwall Vertical Gardens', inLanguage: 'en-ZA', publisher: { '@id': `${SITE}/#business` } },
    { '@type': meta.pageType || 'WebPage', '@id': `${url}#page`, url, name: meta.title, description: meta.description, inLanguage: 'en-ZA', isPartOf: { '@id': `${SITE}/#site` }, about: { '@id': `${SITE}/#business` },
      primaryImageOfPage: { '@type': 'ImageObject', url: share.src, width: 1200, height: 630, caption: share.alt } }];
  if (path !== '/') {
    const trail = [['Home', `${SITE}/`], ...(meta.post ? [['Journal', `${SITE}/journal.html`]] : []), [meta.crumb || meta.title, url]];
    graph.push({ '@type': 'BreadcrumbList', itemListElement: trail.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
  }
  if (meta.post) {
    const p = postOf[file.slice(8, -5)];
    graph.push({ '@type': 'BlogPosting', '@id': `${url}#post`, headline: p.head, description: meta.description, articleSection: p.topic, inLanguage: 'en-ZA', wordCount: p.words, datePublished: p.date, dateModified: p.mod, mainEntityOfPage: { '@id': `${url}#page` },
      image: { '@type': 'ImageObject', url: share.src, width: 1200, height: 630 }, publisher: { '@id': `${SITE}/#business` }, isPartOf: { '@type': 'Blog', '@id': `${SITE}/journal.html#page`, name: 'Modiwall Journal' },
      author: p.author === 'Modiwall' ? { '@id': `${SITE}/#business` } : { '@id': `${SITE}/#founder` },
      ...(p.sources.length ? { citation: p.sources.map(([name, u]) => ({ '@type': 'CreativeWork', name, url: u })) } : {}) });
  }
  if (path === '/journal.html') graph.push({ '@type': 'ItemList', itemListElement: posts.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + p.url, name: p.head })) });
  if (meta.service) graph.push({ '@type': 'Service', serviceType: meta.service, name: meta.service, provider: { '@id': `${SITE}/#business` }, areaServed: 'South Africa', url });
  if (meta.faq) graph.push({ '@type': 'FAQPage', mainEntity: meta.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });
  const ctx = {
    data: meta, title: esc(meta.title), description: esc(meta.description), url, crumb: meta.crumb || '', bodyClass: meta.bodyClass || '',
    robots: meta.noindex ? 'noindex' : 'index, follow, max-image-preview:large',
    shareImg: share.src, shareAlt: esc(share.alt),
    ogType: meta.post ? [['og:type', 'article'], ['article:published_time', meta.post.date], ['article:modified_time', meta.post.mod], ['article:section', meta.post.topic]].map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('\n') : '<meta property="og:type" content="website">',
    iconv: hash(read('src/static/favicon.svg')), cssv: '%CSS%', jsv: ver['js/main.js'], early: early(file.slice(0, -5)), bootv: ver['js/boot.js'],
    jsonld: JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c'),
    year: '2026',
  };
  let source = raw.slice(m[0].length);
  if (meta.post) {
    const p = postOf[file.slice(8, -5)];
    const by = `${p.author === 'Modiwall' ? 'By Modiwall' : `Words by ${p.author}, edited for this journal`}. <time datetime="${p.date}">${longDate(p.date)}</time>. <span>${p.minutes} minute read.</span>`;
    const refs = p.sources.length ? `<aside class="art__src" aria-label="Sources"><h2>Sources</h2><ol>${p.sources.map(([n, u]) => `<li><a href="${u}" rel="noopener">${n}</a></li>`).join('')}</ol></aside>` : '';
    const parts = { no: String(ORDER.indexOf(p.slug) + 1).padStart(2, '0'), topic: p.topic, head: p.head, stand: p.stand, by, lead: picture(p.image, '(min-width:900px) 50vw, 100vw', '', 'eager', images[`${p.image}-tall`] ? '100vw' : ''), sources: refs, more: helpers.stories(p.related) };
    source = read('src/partials/article.html').replace(/\{\{(no|topic|head|stand|by|lead|sources|more)\}\}/g, (_, k) => parts[k]).replace('{{BODY}}', () => source.trim().replace('<p>', '<p class="art__first">'));
  }
  let body = small(spell(expand(source, ctx))).replace(/\/img\/([\w-]+)-full\.avif/g, (_, n) => full(n));
  let html = expand(read('src/partials/shell.html'), ctx).replace('<!--BODY-->', () => body);
  // each drawing of the mark on a page gets masks of its own
  let marks = 0;
  html = html.replace(/<svg class="[^"]*\blg\b[^"]*"[\s\S]*?<\/svg>/g, (m) => { marks++; return m.replace(/\blgm-/g, `lgm${marks}-`); });
  html = html.replace(new RegExp(`(<a[^>]*href="${path}")(?=[^>]*data-nav)`, 'g'), '$1 aria-current="page"').replace(/\n\s*\n+/g, '\n');
  // Every page sits in one folder, so relative links work on modiwall.com, GitHub Pages or any subfolder.
  // 404.html can be served from any depth and stays absolute.
  if (file !== '404.html') {
    html = html.replace(/\b(href|src|action|poster|data-peek|data-img|data-poster)=(["'])\/(?!\/)(.*?)\2/g, (_, k, q, v) => `${k}=${q}${v || './'}${q}`)
      .replace(/\bsrcset="([^"]+)"/g, (_, v) => `srcset="${v.replace(/(^|, )\//g, '$1')}"`);
  }
  made.push([file, html]);
  if (!meta.noindex) {
    const imgs = [...new Set([...body.matchAll(/<img src="(\/img\/(?!plant|client|part)[^"]+)"[^>]*alt="([^"]*)"/g)].map((x) => `<image:image><image:loc>${SITE}${x[1]}</image:loc></image:image>`))];
    const on = meta.post ? postOf[file.slice(8, -5)].mod : path === '/journal.html' ? [lastmod(file), ...posts.map((p) => p.mod)].sort().at(-1) : lastmod(file);
    sitemap.push([rank(file), `<url><loc>${url}</loc>${on ? `<lastmod>${on}</lastmod>` : ''}${imgs.join('')}</url>`]);
  }
}
// the stylesheet, once every page is known: only what they use of it (see tools/css.mjs)
const css = dated(slim(whole, made.map(([, html]) => html), [...built].map((f) => read(`src/js/${f}`))).css);
writeFileSync(`${OUT}/css/site.css`, css);
for (const [file, html] of made) writeFileSync(`${OUT}/${file}`, html.replace('%CSS%', hash(css)));

const feed = [...posts].sort((a, b) => b.mod.localeCompare(a.mod));
writeFileSync(`${OUT}/feed.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Modiwall Journal</title><link>${SITE}/journal.html</link><atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/><description>Short reads on living walls and vertical gardens in South Africa.</description><language>en-za</language><lastBuildDate>${new Date(`${feed[0].mod}T08:00:00Z`).toUTCString()}</lastBuildDate><image><url>${SITE}/img/icon-192.png</url><title>Modiwall Journal</title><link>${SITE}/journal.html</link></image>${feed.map((p) => `<item><title>${esc(p.head)}</title><link>${SITE}${p.url}</link><guid>${SITE}${p.url}</guid><pubDate>${new Date(`${p.date}T08:00:00Z`).toUTCString()}</pubDate><category>${esc(p.topic)}</category><description>${esc(p.description)}</description></item>`).join('')}</channel></rss>\n`);
writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${sitemap.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('\n')}\n</urlset>\n`);

/* ---- GitHub Pages serves the repository root: send visitors to the built site ---- */
writeFileSync('index.html', `<!doctype html>
<html lang="en-ZA">
<head>
<meta charset="utf-8">
<title>Modiwall</title>
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=public/">
<link rel="icon" href="public/favicon.ico?v=${hash(read('src/static/favicon.svg'))}" sizes="32x32">
<link rel="icon" href="public/favicon.svg?v=${hash(read('src/static/favicon.svg'))}" type="image/svg+xml">
<link rel="apple-touch-icon" href="public/apple-touch-icon.png">
<link rel="canonical" href="${SITE}/">
</head>
<body><p><a href="public/">Open the Modiwall website</a></p></body>
</html>
`);
/* ---- and a page that is not there gets ours, its links pointing into the built site's folder ---- */
const PAGES = '/modiwall/public/';
writeFileSync('404.html', read(`${OUT}/404.html`)
  .replace(/\b(href|src|action|poster|data-img)=(["'])\/(?!\/)(.*?)\2/g, (_, k, q, v) => `${k}=${q}${PAGES}${v}${q}`)
  .replace(/\bsrcset="([^"]+)"/g, (_, v) => `srcset="${v.replace(/(^|, )\//g, `$1${PAGES}`)}"`));
writeFileSync('.nojekyll', '');
console.log(`${pages.length} pages, css ${(css.length / 1024).toFixed(1)} KB of ${(whole.length / 1024).toFixed(1)}`);

/* ---- nothing leaves here with a broken link ---- */
const { n: checked, bad } = checkLinks(OUT);
console.log(bad.length ? `Broken links:\n  ${bad.join('\n  ')}` : `${checked} links and files checked, none broken`);
if (bad.length) process.exitCode = 1;
