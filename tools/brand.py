"""Draws every version of the Modiwall logo and icon from one master, so they can never disagree:  python tools/brand.py
Masters (kept out of git, like all raw artwork): "Modiwall mark.png" and "Modiwall logo.png" in material/design
(December 2026: the logo with one even weight of word; the earlier masters are in material/design/previous logo).
Writes the animated mark, header and footer word in src/partials, the logos in src/brand and src/static/img, and the
icons for browsers, phones, installed apps and search. Run node build.mjs afterwards."""
import os, re, struct, io, sys
import numpy as np
import cv2
import potrace
from PIL import Image

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
Image.MAX_IMAGE_PIXELS = None
FOREST, LIME, PAPER, CREAM = '#155141', '#a1e815', '#f7f7f5', '#f3eee4'
W, H = 776, 578  # the mark's own box, which the site's animations are timed to


def masks(f):
    a = np.asarray(Image.open(f).convert('RGBA')).astype(np.int32)
    on = a[..., 3] > 127
    lime = on & (a[..., 0] > 91)
    dark = on & ~lime
    def clean(m):  # drop specks left by the export
        n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype('u1'))
        keep = np.isin(lab, [i for i in range(1, n) if st[i, 4] > 900])
        return keep
    return clean(dark), clean(lime)


def box(m):
    y, x = np.where(m.any(1))[0], np.where(m.any(0))[0]
    return x[0], y[0], x[-1] + 1, y[-1] + 1


def trace(m, sx, sy, dx, dy):
    """mask -> list of closed curves [(start), [(c1, c2, end) | (corner, end)]...] in drawing units"""
    cs = potrace.Bitmap(~m).trace(turdsize=200, alphamax=1.1, opttolerance=1.2)
    p = lambda q: (q.x * sx + dx, q.y * sy + dy)
    out = []
    for c in cs:
        segs = []
        for s in c.segments:
            segs.append((p(s.c), p(s.end_point)) if s.is_corner else (p(s.c1), p(s.c2), p(s.end_point)))
        out.append((p(c.start_point), segs))
    return out


def d(curves):
    n = lambda q: f'{q[0]:.1f} {q[1]:.1f}'
    return ''.join('M' + n(st) + ''.join(('L' + n(s[0]) + 'L' + n(s[1])) if len(s) == 2 else 'C' + ' '.join(n(q) for q in s) for s in segs) + 'Z' for st, segs in curves)


# ---- the mark, in three parts that move on their own: the m, the w and the plant ----
MASTERS = 'material/design/'
dark, lime = masks(MASTERS + 'Modiwall mark.png')
x0, y0, x1, y1 = box(dark | lime)
k = W / (x1 - x0)
px = lambda x, y: ((x / k + x0), (y / k + y0))
plant_top = np.zeros_like(lime, 'u1')
# the bowl's inner edge carried on under the stem: everything above it, inside the bowl, is the plant
edge = np.array([(540, 466), (551.5, 474.6), (563, 479.6), (577, 482.8), (590, 483.2), (602.5, 481.8), (613, 478.5)])
xs = np.linspace(540, 613, 60)
curve = [px(x, np.interp(x, edge[:, 0], edge[:, 1])) for x in xs]
poly = np.array(curve + [px(674, 440), px(674, 180), px(492, 180), px(492, 400)], np.float32).round().astype(np.int32)
inside = cv2.fillPoly(np.zeros(lime.shape, 'u1'), [poly], 1).astype(bool)
# only what is joined up as the plant: the w's own arms also cross this box
n, lab = cv2.connectedComponents((lime & inside).astype('u1'))
cx, cy = px(580, 460)
plant = lab == lab[int(cy), int(cx)]
# the 2026 drawing leaves a hair between the top leaf and its stem: the leaf is the plant's all the same
tx, ty = px(578, 245)
if lab[int(ty), int(tx)]:
    plant |= lab == lab[int(ty), int(tx)]
w = lime & ~plant
# the plant's foot runs on into the w, so no line shows between them
foot = cv2.dilate(plant.astype('u1'), np.ones((int(14 / k), 1), 'u1')).astype(bool)
yy = np.mgrid[0:lime.shape[0], 0:lime.shape[1]][0]
plant |= foot & lime & (yy > px(0, 470)[1])
T = (k, k, -x0 * k, -y0 * k)
M, WW, P = trace(dark, *T), trace(w, *T), trace(plant, *T)
assert len(M) == 1 and len(WW) == 1 and 1 <= len(P) <= 2, (len(M), len(WW), len(P))

# ---- the word ----
ld, ll = masks(MASTERS + 'Modiwall logo.png')
lx0, ly0, lx1, ly1 = box(ld | ll)
rows = (ld | ll).any(1)
gap = np.where(~rows[ly0 + 1200:ly1])[0]
split = ly0 + 1200 + gap[len(gap) // 2]
word = ld.copy(); word[:split] = False
mark_l = (ld | ll).copy(); mark_l[split:] = False
wx0, wy0, wx1, wy1 = box(word)
mx0, my0, mx1, my1 = box(mark_l)
ks = W / (mx1 - mx0)  # stacked logo in the mark's units
STACK_WORD = trace(word, ks, ks, -mx0 * ks, -my0 * ks)
# side by side, as the horizontal master sets it: the word from x 851.6, from 160.1 to 432.6 in the mark's units
SX, SY0, SY1 = 851.6, 160.1, 432.6
kw = (SY1 - SY0) / (wy1 - wy0)
SIDE_WORD = trace(word, kw, kw, SX - wx0 * kw, SY0 - wy0 * kw)
side_w = SX + (wx1 - wx0) * kw
sb = [(v - o) * ks for v, o in ((wx0, mx0), (wx1, mx0), (wy1, my0))]
print('word side by side ends at', round(side_w, 1), '| stacked', [round(v) for v in sb])

put = lambda f, t: open(f, 'w', encoding='utf-8', newline='\n').write(t)
get = lambda f: open(f, encoding='utf-8').read()

# partials: new outlines in the same animated parts
s = get('src/partials/mark-paths.html')
s = re.sub(r'(<path id="lgm-p"[^>]*? d=")[^"]*', lambda m: m.group(1) + d(WW), s)
s = re.sub(r'(<path id="lgm-q"[^>]*? d=")[^"]*', lambda m: m.group(1) + d(M), s)
s = re.sub(r'(<g class="lg-spr"><path[^>]*? d=")[^"]*', lambda m: m.group(1) + d(P), s)
put('src/partials/mark-paths.html', s)
wp = f'<path fill-rule="evenodd" d="{d(SIDE_WORD)}"/>'
s = get('src/partials/logo.html')
s = re.sub(r'(<g class="lg-name">).*?(</g>)', lambda m: m.group(1) + wp + m.group(2), s, flags=re.S)
s = re.sub(r'(<svg class="logo lg" viewBox=")[^"]*', lambda m: m.group(1) + f'-8 -8 {side_w + 16:.0f} 594', s)
print('header logo box', f'-8 -8 {side_w + 16:.0f} 594', '| mark centred when the word folds away: translateX', f'{(.5 - 396 / (side_w + 16)) * 100:.2f}%')
put('src/partials/logo.html', s)
s = get('src/partials/footer.html')
s = re.sub(r'(<svg class="foot__word[^>]*>).*?(</svg>)', lambda m: m.group(1) + wp + m.group(2), s, flags=re.S)
s = re.sub(r'(<svg class="foot__word[^"]*" viewBox=")[^"]*', lambda m: m.group(1) + f'{SX - 4:.0f} {SY0 - 8:.0f} {side_w - SX + 8:.0f} {SY1 - SY0 + 76:.0f}', s)
put('src/partials/footer.html', s)

# stand-alone logos
mark_svg = f'<path fill="{LIME}" d="{d(WW)}"/><path fill="{LIME}" d="{d(P)}"/><path fill="{FOREST}" d="{d(M)}"/>'
svg = lambda vb, body: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{body}</svg>\n'
pad = 40
stacked = svg(f'{sb[0] - pad:.0f} {-pad} {sb[1] - sb[0] + 2 * pad:.0f} {sb[2] + 2 * pad:.0f}', mark_svg + f'<path fill="{FOREST}" fill-rule="evenodd" d="{d(STACK_WORD)}"/>')
side = svg(f'-8 -8 {side_w + 16:.0f} 594', mark_svg + wp.replace('<path', f'<path fill="{FOREST}"'))
put('src/brand/modiwall-logo-stacked.svg', stacked)
put('src/static/img/modiwall-logo.svg', stacked)
put('src/brand/modiwall-logo.svg', side)
put('src/brand/modiwall-mark.svg', svg(f'0 0 {W} {H}', mark_svg))

# ---- icons ----
def flat(curves):
    out = []
    for st, segs in curves:
        pts, at = [st], np.array(st)
        for g in segs:
            if len(g) == 2: pts += [g[0], g[1]]
            else:
                t = np.linspace(0, 1, 25)[1:, None]
                a, b, c, e = at, *(np.array(q) for q in g)
                pts += list((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * e)
            at = np.array(g[-1])
        out.append(np.array(pts, float))
    return out

rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
FW, FM, FP = flat(WW), flat(M), flat(P)


def icon(size, width, radius):
    """the mark on paper: `width` is the mark's share of the tile, `radius` the corner's (0: the phone rounds its own)"""
    ss = 16 if size < 64 else 8
    N = size * ss
    c = width * N / W
    ox, oy = (N - W * c) / 2, (N - (y1 - y0) * k * c) / 2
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
