"""Three pieces, photographed as objects: each part from the CAD on a block of green concrete, against a deep green wall,
in low sun that comes through the leaves of a delicious monster standing at the edge of the frame, so every shadow on
the wall has the plant that throws it in view. 17:12, for the three pieces on the system page.

    python pieces2.py 1700 260 panel,grid,vessel
"""
import sys, os
import numpy as np, rt, plants2, parts
from scenelib import *
from potted import rock, stone, stone_n
from PIL import Image
from export import denoise

W, SPP = int(sys.argv[1]), int(sys.argv[2]); which = sys.argv[3].split(',') if len(sys.argv) > 3 else ['panel', 'grid', 'vessel']
H = round(W * 12 / 17)
PARTS = parts.load()


def stage(name):
    s = Scene(name, tex=1024); K, M = plants2.kit(s, ['sche'])
    s.texture('conc', stone(21, (.034, .062, .045), .7, banding=.006)); s.texture('concn', stone_n(21, .7))
    s.texture('wallg', stone(22, (.030, .062, .045), .03)); s.texture('walln', stone_n(22, .03))
    conc = s.mat('conc', (1, 1, 1), .86, spec=.12, tBase='conc', tNorm='concn', nStr=1.2, scale=(2.4, 2.4))
    wall = s.mat('wallg', (1, 1, 1), .92, spec=.08, tBase='wallg', tNorm='walln', nStr=.35, scale=(.8, .8))
    s.box((-4, -1.6, -.62), (4, 3, -.56), wall)                                 # the wall
    s.box((-4, -1.42, -.62), (4, -1.4, 3), conc)                                 # the floor, far below the frame
    P, F = rock((-.31, -1.4, -.27), (.31, .0, .27), 31, round_=.025); s.add(s.mesh(P, F, conc, UV=np.stack([P[:, 0] + .7 * P[:, 2], P[:, 1] + .7 * P[:, 2]], 1) * 2.4))
    # the plant: a dwarf umbrella in front and to the left, its leaflets just inside the top corner; through them the sun falls dappled
    r = np.random.default_rng(4)
    for j in range(7):
        th = -.9 + j * .45 + r.uniform(-.2, .2)
        s.add(K['sche'][j % len(K['sche'])][0], xf(roty(th) @ rotx(-r.uniform(.6, 1.1)), (-.36 + r.uniform(-.05, .05), .15 + r.uniform(-.03, .04), -.42 + r.uniform(-.06, .06)), 2.4), seed=r.random())
    pp = s.mat('pp', (.016, .0175, .017), .40, spec=.5)
    s.sun = dict(dir=[-.62, .55, .56], size=.035, e=[6.8, 6.0, 4.7], group=0)   # low and warm, from behind the leaves
    s.sky = dict(up=[.10, .14, .12], hor=[.08, .11, .10], down=[.03, .03, .03], e=1., group=0)
    # the sheen across the parts' faces, as in the first photographs of them
    s.spot((.75, .4, -.3), (-.92, -.22, .34), .15, (6, 6.6, 6.4), 0, 1)
    s.spot((-.26, .74, -.2), (.22, -.62, .75), .2, (4.5, 4.6, 4.4), 0, 1)
    return s, pp


def put(s, name, mat, R, x=0., z=0.):
    p, f, n = PARTS[name]; c = (p.min(0) + p.max(0)) / 2; p = p - c; q = p @ R.T
    M = np.zeros((3, 4)); M[:, :3] = R; M[:, 3] = [x, -q[:, 1].min() + .001, z]
    s.add(s.mesh(p, f, mat, N=n), M)


def shoot(name, eye, at, fov):
    rt.render(name, [(name, dict(eye=list(eye), at=list(at), fov=fov, w=W, h=H, spp=SPP, aov=True, tile=96, bg=1, bounces=7, clamp=3, maxv=20))], False)
    a, _, _ = rt.load(name)
    img = rt.srgb(rt.film(denoise(a.sum(2), rt.aov(name), kl=2.2, keep=.12), 1.1))
    img += np.random.default_rng(1).normal(0, .004, img.shape[:2])[..., None]
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype('u1')); im.save(f'out/{name}.png'); return im


FLAT = rotx(-np.pi / 2)
for k in which:
    s, pp = stage(f'p2_{k}')
    if k == 'panel': put(s, 'panel', pp, roty(.55) @ FLAT)
    if k == 'grid': put(s, 'grid', pp, roty(-.5) @ FLAT)
    if k == 'vessel':
        put(s, 'vessel', pp, roty(np.pi + .5), -.07, .06); put(s, 'vessel', pp, roty(np.pi - .55), .08, .07); put(s, 'vessel', pp, roty(np.pi + .1), .0, -.08)
    s.save()
    im = shoot(f'p2_{k}', *(((.10, .22, .62), (.0, .05, 0), 33) if k == 'vessel' else ((.12, .36, .86), (.0, -.03, 0), 37)))
    print(k, im.size)
