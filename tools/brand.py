"""Draws every version of the Modiwall logo and icon from one master, so they can never disagree:  python tools/brand.py
Masters (kept out of git, like all raw artwork): the designer's vector files in material/design/vector,
"Modiwall logo horizontal.svg" (mark and word side by side) and "Modiwall logo stacked.svg" (word under the mark).
Their outlines are used exactly as drawn: nothing is traced. The earlier traced masters are in material/design.
Writes the animated mark, header and footer word in src/partials, the logos in src/brand and src/static/img, and the
icons for browsers, phones, installed apps and search. Run node build.mjs afterwards."""
import os, re, struct, io
import numpy as np
import cv2
from PIL import Image

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
FOREST, LIME, PAPER, CREAM = '#155141', '#a1e815', '#f7f7f5', '#f3eee4'
MASTERS = 'material/design/vector/'


def parse(d):
    """an SVG path of absolute M L H V C Z -> closed curves [(start, [('L', p) | ('C', c1, c2, p)...])]"""
    out, at = [], None
    for cmd, args in re.findall(r'([MLHVCZ])([^MLHVCZ]*)', d):
        n = [float(v) for v in re.findall(r'-?\d*\.?\d+(?:e-?\d+)?', args)]
        if cmd == 'M': at = (n[0], n[1]); out.append((at, [])); n = n[2:]; cmd = 'L'
        if cmd == 'Z': continue
        step = {'L': 2, 'H': 1, 'V': 1, 'C': 6}[cmd]
        for i in range(0, len(n), step):
            v = n[i:i + step]
            if cmd == 'H': at = (v[0], at[1]); out[-1][1].append(('L', at))
            elif cmd == 'V': at = (at[0], v[0]); out[-1][1].append(('L', at))
            elif cmd == 'L': at = (v[0], v[1]); out[-1][1].append(('L', at))
            else: at = (v[4], v[5]); out[-1][1].append(('C', (v[0], v[1]), (v[2], v[3]), at))
    return out


def paths(f):
    """every filled path of a master, by colour, in drawing order"""
    t = open(f, encoding='utf-8').read()
    t = re.sub(r'<mask.*?</mask>|<defs>.*?</defs>', '', t, flags=re.S)
    return [(c.upper(), parse(dd)) for dd, c in re.findall(r'<path d="([^"]+)" fill="(#[0-9A-Fa-f]{6})"', t)]


def move(curves, k, dx, dy):
    f = lambda q: (q[0] * k + dx, q[1] * k + dy)
    return [(f(st), [(g[0],) + tuple(f(q) for q in g[1:]) for g in segs]) for st, segs in curves]


def d(curves):
    n = lambda q: f'{q[0]:.2f}'.rstrip('0').rstrip('.') + ' ' + f'{q[1]:.2f}'.rstrip('0').rstrip('.')
    return ''.join('M' + n(st) + ''.join(('L' + n(g[1])) if g[0] == 'L' else 'C' + ' '.join(n(q) for q in g[1:]) for g in segs) + 'Z' for st, segs in curves)


def flat(curves):
    out = []
    for st, segs in curves:
        pts, at = [st], np.array(st)
        for g in segs:
            if g[0] == 'L': pts.append(g[1])
            else:
                t = np.linspace(0, 1, 25)[1:, None]
                a, b, c, e = at, *(np.array(q) for q in g[1:])
                pts += list((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * e)
            at = np.array(g[-1])
        out.append(np.array(pts, float))
    return out


def bounds(curves):
    a = np.vstack(flat(curves))
    return a[:, 0].min(), a[:, 1].min(), a[:, 0].max(), a[:, 1].max()


# ---- the mark, in three parts that move on their own: the m, the w and the plant ----
side = paths(MASTERS + 'Modiwall logo horizontal.svg')
dark = [c for col, c in side if col == '#175343'][0]
lime = [c for col, c in side if col == '#B2EA25'][0]
SRC = 2120  # the mark is drawn 2120 wide (and 1604 high, its foot cut level by the master's clip) from 0 0
W = 776     # the site's mark box, which its animations are timed to
k = W / SRC
H = round(1604.03 * k)
lime.sort(key=lambda c: -len(c[1]))
w_src, sprig = lime[0], lime[1:]
# the stem and its two leaves are one outline with the w: cut them off where the stem stands on the bowl's inner edge
st, segs = w_src
near = lambda q, p: abs(q[0] - p[0]) < .05 and abs(q[1] - p[1]) < .05
foot_l = next(i for i, g in enumerate(segs) if near(g[-1], (1543.12, 1345.98)))
foot_r = next(i for i, g in enumerate(segs) if near(g[-1], (1647.7, 1345.98)))
F = 14 / k  # the plant's foot runs on down into the w, so no line shows between them
stem = ((1543.12, 1345.98), segs[foot_l + 1:foot_r + 1] + [('L', (1647.7, 1345.98 + F)), ('L', (1543.12, 1345.98 + F))])
w_cut = (st, segs[:foot_l + 1] + [('L', (1647.7, 1345.98))] + segs[foot_r + 1:])
M, WW, P = move(dark, k, 0, 0), move([w_cut], k, 0, 0), move([stem] + sprig, k, 0, 0)
print('mark', W, 'x', H, '| plant foot at', round(1595.4 * k, 1), round(1345.98 * k, 1))

# ---- the word ----
words = [c for col, c in side if col == '#155141']
SIDE_WORD = move([c for w_ in words for c in w_], k, 0, 0)
SX, SY0, side_w, SY1 = bounds(SIDE_WORD)
stacked_src = paths(MASTERS + 'Modiwall logo stacked.svg')
STACK_WORD = move([c for col, w_ in stacked_src if col == '#155141' for c in w_], k, -56.6621 * k, 0)  # the mark there starts at x 56.66
sb = [bounds(STACK_WORD)[i] for i in (0, 2, 3)]
print('word side by side', [round(v, 1) for v in (SX, SY0, side_w, SY1)], '| stacked', [round(v) for v in sb])

put = lambda f, t: open(f, 'w', encoding='utf-8', newline='\n').write(t)
get = lambda f: open(f, encoding='utf-8').read()

# partials: new outlines in the same animated parts
s = get('src/partials/mark-paths.html')
s = re.sub(r'(<path id="lgm-p"[^>]*? d=")[^"]*', lambda m: m.group(1) + d(WW), s)
s = re.sub(r'(<path id="lgm-q"[^>]*? d=")[^"]*', lambda m: m.group(1) + d(M), s)
s = re.sub(r'(<g class="lg-spr"><path[^>]*? d=")[^"]*', lambda m: m.group(1) + d(P), s)
put('src/partials/mark-paths.html', s)
wp = f'<path d="{d(SIDE_WORD)}"/>'
s = get('src/partials/logo.html')
s = re.sub(r'(<g class="lg-name">).*?(</g>)', lambda m: m.group(1) + wp + m.group(2), s, flags=re.S)
s = re.sub(r'(<svg class="logo lg" viewBox=")[^"]*', lambda m: m.group(1) + f'-8 -8 {side_w + 16:.0f} {H + 16}', s)
print('header logo box', f'-8 -8 {side_w + 16:.0f} {H + 16}', '| mark centred when the word folds away: translateX', f'{(.5 - 396 / (side_w + 16)) * 100:.2f}%')
put('src/partials/logo.html', s)
s = get('src/partials/footer.html')
s = re.sub(r'(<svg class="foot__word[^>]*>).*?(</svg>)', lambda m: m.group(1) + wp + m.group(2), s, flags=re.S)
s = re.sub(r'(<svg class="foot__word[^"]*" viewBox=")[^"]*', lambda m: m.group(1) + f'{SX - 4:.0f} {SY0 - 8:.0f} {side_w - SX + 8:.0f} {SY1 - SY0 + 76:.0f}', s)
put('src/partials/footer.html', s)

# stand-alone logos
mark_svg = f'<path fill="{LIME}" d="{d(WW)}"/><path fill="{LIME}" d="{d(P)}"/><path fill="{FOREST}" d="{d(M)}"/>'
svg = lambda vb, body: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{body}</svg>\n'
pad = 40
stacked = svg(f'{sb[0] - pad:.0f} {-pad} {sb[1] - sb[0] + 2 * pad:.0f} {sb[2] + 2 * pad:.0f}', mark_svg + f'<path fill="{FOREST}" d="{d(STACK_WORD)}"/>')
side = svg(f'-8 -8 {side_w + 16:.0f} {H + 16}', mark_svg + wp.replace('<path', f'<path fill="{FOREST}"'))
put('src/brand/modiwall-logo-stacked.svg', stacked)
put('src/static/img/modiwall-logo.svg', stacked)
put('src/brand/modiwall-logo.svg', side)
put('src/brand/modiwall-mark.svg', svg(f'0 0 {W} {H}', mark_svg))

# ---- icons ----
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
FW, FM, FP = flat(WW), flat(M), flat(P)


def icon(size, width, radius):
    """the mark on paper: `width` is the mark's share of the tile, `radius` the corner's (0: the phone rounds its own)"""
    ss = 16 if size < 64 else 8
    N = size * ss
    c = width * N / W
    ox, oy = (N - W * c) / 2, (N - H * c) / 2
    bg = np.zeros((N, N, 3), 'u1'); bg[:] = rgb(PAPER)
    for shapes, col in ((FW, LIME), (FP, LIME), (FM, FOREST)):
        cv2.fillPoly(bg, [((q * c + (ox, oy)) * 256).round().astype(np.int32) for q in shapes], rgb(col), shift=8)
    im = Image.fromarray(bg)
    if radius:
        a = Image.fromarray(cv2.resize(rounded(N, radius), (N, N)))
        im.putalpha(a)
        al = a.resize((size, size), Image.BOX)
        im = im.convert('RGB').resize((size, size), Image.BOX)
        im.putalpha(al)
        return im
    return im.resize((size, size), Image.BOX)


def rounded(N, r):
    m = np.zeros((N, N), 'u1'); q = int(N * r)
    cv2.rectangle(m, (q, 0), (N - q - 1, N), 255, -1); cv2.rectangle(m, (0, q), (N, N - q - 1), 255, -1)
    for x in (q, N - q - 1):
        for y in (q, N - q - 1): cv2.circle(m, (x, y), q, 255, -1)
    return m


S = 'src/static/'
TAB, R = .86, .2  # a browser tab: as large as it goes
for n in (48, 96):
    icon(n, TAB, R).save(f'{S}img/icon-{n}.png', optimize=True)
for n in (192, 512):
    icon(n, .72, R).save(f'{S}img/icon-{n}.png', optimize=True)
    icon(n, .6, 0).save(f'{S}img/icon-maskable-{n}.png', optimize=True)  # Android cuts its own shape: all inside the middle 80%
for f in ('apple-touch-icon.png', 'img/icon-180.png'):  # the second is the old address, still saved on some phones
    icon(180, .72, 0).save(S + f, optimize=True)

ico = []
for n in (16, 32, 48):
    b = io.BytesIO(); icon(n, TAB + (.11 if n == 16 else 0), R).save(b, 'PNG'); ico.append((n, b.getvalue()))
off = 6 + 16 * len(ico)
head, body = struct.pack('<HHH', 0, 1, len(ico)), b''
for n, b in ico:
    head += struct.pack('<BBBBHHII', n, n, 0, 0, 1, 32, len(b), off + len(body)); body += b
open(S + 'favicon.ico', 'wb').write(head + body)

c = TAB * 100 / W
put(S + 'favicon.svg', svg('0 0 100 100', f'<rect width="100" height="100" rx="{R * 100:g}" fill="{PAPER}"/><g transform="translate({50 - W * c / 2:.3f} {50 - H * c / 2:.3f}) scale({c:.5f})">{mark_svg}</g>'))
print('drawn')
