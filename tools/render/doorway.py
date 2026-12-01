"""The doorway into the walk: a sunlit room whose far wall is one Modiwall, floor to ceiling, with a door cut through it
in a slim charcoal steel portal. The wall stands on its charcoal steel reservoirs, white pebbles on a grid over the
water, one each side of the door. Photographed level, at eye height, straight at the door, so the hall drawn live in
the page behind (src/js/corridor.js, eye 1.47 m, looking straight down it) is seen through the opening in the same
perspective. The opening itself is left clear in the picture's alpha.

    python doorway.py 1024 571 40          a quick look
    python doorway.py 4096 2286 300        for img/hall-door.webp
"""
import sys, os
import numpy as np, rt, plants
from roomc import *
from wall import layout, drop, plantwall, STY
from PIL import Image
from export import denoise

W, H, SPP = (int(v) for v in sys.argv[1:4])
EYE, D, FOV = 1.47, 4.2, 52.           # eye height, distance to the wall, vertical field (the hall's at the door)
XL, XR, CE = -3.95, 3.95, 3.4         # the room: side walls and ceiling
DW, DH = .66, 2.25                    # half the door's clear width, its clear height
DEEP = .07                            # the portal runs back this far into the wall
PF = .055                             # the portal's face, round the opening
TY, TZ = .30, .48                     # the reservoirs: height, and how far they stand out


def pebbles(x0, x1, z0, z1, y, seed):
    """White river pebbles laid two deep on the grid over the water: flattened, every one its own size and turn."""
    r = np.random.default_rng(seed); pts = []
    for layer, (n_per, lift) in enumerate(((520, 0.), (300, .02))):
        n = int(n_per * (x1 - x0) * (z1 - z0))
        c = np.stack([r.uniform(x0 + .02, x1 - .02, n), np.full(n, y + lift), r.uniform(z0 + .02, z1 - .02, n)], 1)
        pts.append(c)
    c = np.concatenate(pts)
    # a unit sphere, squashed and turned for each stone
    u, v = np.meshgrid(np.linspace(0, np.pi, 7), np.linspace(0, 2 * np.pi, 11), indexing='ij')
    S = np.stack([np.sin(u) * np.cos(v), np.cos(u), np.sin(u) * np.sin(v)], -1).reshape(-1, 3)
    nu, nv = u.shape
    F0 = np.array([[a * nv + b, (a + 1) * nv + b, (a + 1) * nv + (b + 1) % nv, a * nv + (b + 1) % nv] for a in range(nu - 1) for b in range(nv)])
    F0 = np.concatenate([F0[:, [0, 1, 2]], F0[:, [0, 2, 3]]])
    P, F = [], []
    for k, p in enumerate(c):
        a = r.uniform(.024, .040); e = np.array([a * r.uniform(1., 1.5), a * r.uniform(.45, .62), a])
        th = r.uniform(0, np.pi); R = np.array([[np.cos(th), 0, np.sin(th)], [0, 1, 0], [-np.sin(th), 0, np.cos(th)]])
        q = (S * e) @ R.T + p + [0, e[1] * .85, 0]
        F.append(F0 + len(P) * len(S)); P.append(q)
    return np.concatenate(P), np.concatenate(F)


def build(name):
    s = Scene(name, tex=2048)
    m = darks(s)
    conc = s.mat('conc', (.70, .68, .64), .34, spec=.42, tBase='ptex/cem_d.png', tNorm='ptex/cem_n.png', tRough='ptex/cem_r.png', scale=1 / 3.4, box=True, nStr=.25)
    char = s.mat('char', (.058, .060, .062), .46, spec=.38)                    # charcoal steel, a satin powder coat
    peb = s.mat('peb', (.80, .78, .74), .62, spec=.25)
    peb2 = s.mat('peb2', (.66, .65, .62), .6, spec=.25)
    gap = s.mat('gap', (.006, .006, .006), .9)
    dark = s.mat('hallin', (.012, .018, .015), .9)
    plaster = m['lime']
    # floor, ceiling, side walls; the left wall opens in tall windows to the sun
    s.box((XL - .3, -.2, -1.), (XR + .3, 0, 9.), conc)
    s.box((XL - .3, CE, -1.), (XR + .3, CE + .3, 9.), plaster)
    s.box((XR, 0, -1.), (XR + .3, CE, 9.), plaster)
    piers = [-.6, 1.6, 3.8, 6.0]
    for z in piers: s.box((XL - .3, 0, z - .22), (XL, CE, z + .22), plaster)
    s.box((XL - .3, 0, -1.), (XL, CE, -.6), plaster)
    s.box((XL - .3, CE - .32, -1.), (XL, CE, 9.), plaster)                     # the head over the windows
    for z in piers[:-1]:
        s.box((XL - .2, 0, z + .22), (XL - .17, CE - .32, z + .24), m['bz'], .002)
    # the back wall: the backing, the planting, and the door through both
    s.box((XL, TY, -.34), (-DW - PF, CE, -.06), m['black']); s.box((DW + PF, TY, -.34), (XR, CE, -.06), m['black'])
    s.box((-DW - PF, DH + PF, -.34), (DW + PF, CE, -.06), m['black'])
    K, M = plants.kit(s)
    L, _, _ = layout(XR - XL, CE - TY - .02, dict(STY['forest'], density=2.3), 29, px=.105, py=.12)
    keep = []
    for k, x, y in L:
        gx, gy = x + XL, y + TY
        if abs(gx) < DW + PF + .14 and gy < DH + PF + .13: continue           # nothing grows across the opening
        keep.append((k, x, y))
    keep = drop(keep, None, dict(monstera=.8, lily=.22))
    plantwall(s, K, keep, 13, 1, frame=xf(t=(XL, TY, -.06)), scale=1.0)
    # the portal: a slim charcoal steel frame lining the opening through the wall, its face proud of the leaves
    zf = .24
    bz = s.mat('portal', (.20, .155, .11), .32, metal=1, spec=.5)               # dark bronze, softly brushed
    s.box((-DW - PF, 0, -DEEP), (-DW, DH + PF, zf), bz, .004)
    s.box((DW, 0, -DEEP), (DW + PF, DH + PF, zf), bz, .004)
    s.box((-DW, DH, zf - .035), (DW, DH + PF, zf), bz, .003)                      # the head, in two, a slot between
    s.box((-DW, DH, -DEEP), (DW, DH + PF, zf - .055), bz, .003)
    s.box((-DW, DH + .02, zf - .055), (DW, DH + PF, zf - .035), gap)
    # in the slot, a fine line of light washing down the reveals and onto the threshold
    s.quad((-DW + .01, DH + .019, zf - .041), (2 * DW - .02, 0, 0), (0, 0, -.008), (150, 132, 100), 0)
    # a shadow gap all round the frame, between the bronze and the planting
    G = .018
    s.box((-DW - PF - G, 0, -.06), (-DW - PF, DH + PF + G, zf - .02), gap); s.box((DW + PF, 0, -.06), (DW + PF + G, DH + PF + G, zf - .02), gap)
    s.box((-DW - PF - G, DH + PF, -.06), (DW + PF + G, DH + PF + G, zf - .02), gap)
    # a threshold of travertine, one block, running out a little into the room
    s.box((-DW - PF - .04, 0, -DEEP), (DW + PF + .04, .014, zf + .30), m['tvb'], .004)
    # beyond it, the hall: dark, so the reveal is lit only from this side (the page draws the hall itself there)
    s.box((-1.6, -.2, -9.), (1.6, 0, -DEEP), dark); s.box((-1.6, DH + PF, -9.), (1.6, 3.2, -DEEP), dark)
    s.box((-1.7, 0, -9.), (-DW - PF, 3.2, -DEEP - .01), dark); s.box((DW + PF, 0, -9.), (1.7, 3.2, -DEEP - .01), dark)
    # the reservoirs, one each side, charcoal steel with a folded lip; pebbles on the grid over the water
    for x0, x1 in ((XL, -DW - PF - .02), (DW + PF + .02, XR)):
        s.box((x0 + .02, 0, -.30), (x1 - .02, .03, TZ - .025), gap)                        # set back on a dark toe: it floats
        s.box((x0, .03, -.30), (x1, TY - .02, TZ), char, .003)                           # the tank
        s.box((x0, TY - .02, TZ - .012), (x1, TY + .004, TZ + .006), char, .0025)      # the folded lip, crisp, a little proud
        s.box((x0, TY - .02, -.30), (x0 + .012, TY + .004, TZ + .006), char, .0025); s.box((x1 - .012, TY - .02, -.30), (x1, TY + .004, TZ + .006), char, .0025)
        s.box((x0 + .012, TY - .06, -.28), (x1 - .012, TY - .045, TZ - .012), m['black'])      # the grid, in shadow
        for k, (mt, lift) in enumerate(((peb, 0.), (peb2, .004))):
            P, F = pebbles(x0 + .02, x1 - .02, -.25, TZ - .02, TY - .045 + lift, int(abs(x0) * 100) + k * 7)
            s.add(s.mesh(P, F, mt))
    # the room: a long low bench of walnut at the left with two vessels; two tall stone jars at the right
    # a long block of travertine for a bench, a dark vessel and a pale one on it
    s.box((-2.85, 0, .95), (-1.30, .40, 1.40), m['tvb'], .012)
    gltf(s, 'ceramic_vase_04', place((-2.45, .40, 1.15), .4), height=.30, tint=(.22, .21, .19))
    gltf(s, 'ceramic_vase_01', place((-2.05, .40, 1.20), 1.3), height=.22)
    gltf(s, 'ceramic_vase_02', place((2.05, 0, .95), .3), height=.74)
    gltf(s, 'ceramic_vase_01', place((2.5, 0, 1.15), 2.0), height=.5)
    # low sun through the windows, from the left and a little behind the camera, and the sky beyond
    s.sun = dict(dir=[-.80, .42, .43], size=.06, e=[13.0, 11.4, 8.9], group=0)
    s.sky = dict(up=[.42, .55, .78], hor=[.92, .88, .80], down=[.18, .17, .15], e=1.3, group=0)
    # a rooflight the length of the wall, a little in front of it, so the planting is washed from above as it is grown
    s.quad((XL, CE - .004, .02), (XR - XL, 0, 0), (0, 0, .42), (12, 11.2, 10), 0)
    # and the room behind the camera, open to the garden: its light fills the room softly from the front
    s.quad((XL, .2, 6.2), (XR - XL, 0, 0), (0, 2.9, 0), (1.0, 1.04, 1.08), 0)
    s.save()
    return s


def opening(w, h, ss=4):
    """The clear opening as the camera sees it: the inside of the portal at its back edge, the hall's own mouth."""
    k = np.tan(np.radians(FOV / 2)); kw = k * w / h
    zc = D + DEEP                                                                # camera to the portal's back
    x0, x1 = -DW / (zc * kw), DW / (zc * kw)                                     # in NDC
    y0, y1 = (0 - EYE) / (zc * k), (DH - EYE) / (zc * k)
    yy, xx = np.mgrid[0:h * ss, 0:w * ss]
    nx = (xx + .5) / (w * ss) * 2 - 1; ny = 1 - (yy + .5) / (h * ss) * 2
    inside = ((nx > x0) & (nx < x1) & (ny > y0) & (ny < y1)).astype(float)
    return inside.reshape(h, ss, w, ss).mean((1, 3))


if __name__ == '__main__':
    name = 'doorway'
    build(name)
    cam = dict(eye=[0, EYE, D], at=[0, EYE, 0], fov=FOV, w=W, h=H, spp=SPP, aov=True, tile=96, bg=1, bounces=7, clamp=4, maxv=24)
    rt.render(name, [(name, cam)], False)
    a, al, _ = rt.load(name)
    img = rt.srgb(rt.film(denoise(a.sum(2), rt.aov(name), kl=2.2, keep=.12), 1.0))
    img += np.random.default_rng(1).normal(0, .003, img.shape[:2])[..., None]
    A = 1 - opening(W, H)
    rgba = np.dstack([np.clip(img, 0, 1), A])
    im = Image.fromarray((rgba * 255 + .5).astype('u1'), 'RGBA'); im.save(f'out/{name}.png')
    if W >= 2048:
        O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/static/img')
        im.save(f'{O}/hall-door.webp', quality=86, method=6)
        im.resize((W // 2, H // 2), Image.LANCZOS).save(f'{O}/hall-door-s.webp', quality=84, method=6)
    print(im.size)
