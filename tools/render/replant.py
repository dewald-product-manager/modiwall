"""One vessel out, one in: three of our vessels on a stone bench, each newly planted with a young plant from the house
list, in the light of the three pieces. For the care visit's replant step (2:3, the visit's frame).

    python replant.py 1080 1620 260
"""
import sys, os
import numpy as np, rt, plants2, parts
from scenelib import *
from potted import stone
from PIL import Image
from scipy.spatial import ConvexHull
from export import denoise

W, H, SPP = (int(v) for v in sys.argv[1:4])
s = Scene('replant', tex=1024); K, M = plants2.kit(s, ['pep', 'heart', 'fern'])

# the sweep and the light of the three pieces, at a tenth of their size (they were set out in tenths of a metre)
sw = s.mat('sweep', (.0065, .027, .0205), .7, spec=.16)
pts = [(1.8, 0.), (-.65, 0.)] + [(-.65 - .4 * np.sin(t), .4 - .4 * np.cos(t)) for t in np.linspace(.08, np.pi / 2, 24)] + [(-1.05, 2.2)]
P, F = [], []
for z, y in pts: P += [(-4, y - .30, z), (4, y - .30, z)]
for k in range(len(pts) - 1): F += [(2 * k, 2 * k + 1, 2 * k + 3), (2 * k, 2 * k + 3, 2 * k + 2)]
s.add(s.mesh(np.array(P), np.array(F), sw))
s.spot((-.55, .85, .5), (.5, -.85, -.5), .26, (13, 12.4, 11.6), 0, 1)
s.spot((.75, .4, -.3), (-.92, -.22, .34), .15, (15, 16.5, 16.), 0, 1)
s.spot((0., 1.05, -.2), (0, -1, .1), .22, (7, 7, 7), 0, 1)
s.sky = dict(up=[.02, .03, .028], hor=[.015, .025, .022], down=[.01, .01, .01], e=1., group=0)

# a bench of pale honed stone, its front running out of the frame
s.texture('bench', stone(9, (.74, .70, .62), 1.4))
bench = s.mat('bench', (1, 1, 1), .74, spec=.2, tBase='bench', scale=(2.2, 2.2))
s.box((-.6, -.30, -.30), (.6, 0, .26), bench, .004)

# the vessel as drawn, charcoal, and the soil in it
vp, vf, vn = parts.load()['vessel']
pp = s.mat('pp', (.016, .0175, .017), .40, spec=.5)
soil = s.mat('soil', (.05, .038, .028), .95, spec=.05)
top = vp[vp[:, 1] > -.004][:, [0, 2]]; hull = top[ConvexHull(top).vertices]; c = hull.mean(0); hull = c + (hull - c) * .93
ring = np.array([[x, -.014, z] for x, z in hull]); sp = np.vstack([[c[0], -.013, c[1]], ring])
sf = np.array([[0, 1 + k, 1 + (k + 1) % len(hull)] for k in range(len(hull))])
vm = s.mesh(vp, vf, pp, N=vn); sm = s.mesh(sp, sf, soil)
r = np.random.default_rng(5)
for (x, z, yaw, kind, n, sc) in ((-.072, -.075, np.pi + .45, 'fern', 4, .28), (.078, -.05, np.pi - .5, 'heart', 4, .33), (.0, .06, np.pi + .12, 'pep', 4, .42)):   # their backs to us: the hooks show, the lettering does not
    R = roty(yaw); t = np.array([x, .095, z])                                   # its foot set down on the stone
    s.add(vm, xf(R, t), id=1); s.add(sm, xf(R, t), id=1)
    for j in range(n):
        th = yaw + 2 * np.pi * j / n + r.uniform(-.3, .3)
        o = R @ np.array([c[0] + r.uniform(-.008, .008), -.013, c[1] + r.uniform(-.008, .008)]) + t
        s.add(K[kind][j % len(K[kind])][0], xf(roty(th) @ rotx(-r.uniform(.55, .95)), o, sc), seed=r.random(), id=1)
s.save()

cam = dict(eye=[.0, .28, .84], at=[.0, .105, 0], fov=27, up=[0, 1, 0], w=W, h=H, spp=SPP, aov=True, tile=96, bg=1, bounces=7, clamp=3, maxv=20)
rt.render('replant', [('replant', cam)], False)
a, _, _ = rt.load('replant')
img = rt.srgb(rt.film(denoise(a.sum(2), rt.aov('replant'), kl=2.2, keep=.12), 1.25))
img += np.random.default_rng(1).normal(0, .004, img.shape[:2])[..., None]          # a little grain, so the sweep does not band
im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype('u1')); im.save('out/replant.png')
O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/static/img/system'); im.save(f'{O}/replant.avif', quality=62, speed=4)
print(im.size)
