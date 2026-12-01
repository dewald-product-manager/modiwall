"""A plant we grow, potted on a stone plinth, for the light sections: cut out on its own, lit by low warm sun.

The plants are the wall species, grown out of a vessel with gravity pulling them down. A pot is several of them turned
about the upright, so each reaches out its own way and the leaves still hang as they would: heart-leaf trails over
the rim, ferns arch, monstera leans out. Usage: python potted.py heart,monstera,fern 1400 1750 360"""
import numpy as np, sys, os, rt, plants2
from scenelib import *
from PIL import Image
from scipy.ndimage import gaussian_filter
from export import denoise


def stone(seed, base, pores=.5):
    """Honed travertine: soft banding, a little cloud, and the small open pores of the stone."""
    r = np.random.default_rng(seed); n = 1024; y, x = np.mgrid[0:n, 0:n] / n
    band = gaussian_filter(r.normal(0, 1, n), 18)[(y * n * .999).astype(int) % n] * .5
    cloud = gaussian_filter(r.normal(0, 1, (n, n)), 26); cloud /= np.abs(cloud).max()
    fine = gaussian_filter(r.normal(0, 1, (n, n)), 1.2); fine /= np.abs(fine).max()
    pore = gaussian_filter((r.random((n, n)) > 1 - .0016 * pores).astype(float), 1.3); pore = np.clip(pore * 9, 0, 1)
    v = 1 + .035 * band / (np.abs(band).max() + 1e-9) + .05 * cloud + .018 * fine - .16 * pore
    c = np.clip(np.array(base)[None, None] * v[..., None], 0, 1)
    return (c ** (1 / 2.2) * 255).astype('u1')


def scene(kind):
    s = Scene(f'pot_{kind}', tex=1024); K, M = plants2.kit(s, [kind])
    s.texture('trav', stone(3, (.71, .65, .55), 2.4)); s.texture('potst', stone(5, (.76, .72, .64), 1.0))
    trav = s.mat('trav', (1, 1, 1), .78, spec=.18, tBase='trav', scale=(1.6, 1.6))
    potm = s.mat('potstone', (1, 1, 1), .82, spec=.15, tBase='potst', scale=(2.2, 2.2))
    soil = s.mat('soil', (.055, .042, .032), .95, spec=.05)
    # the plinth, and the pot on it: a softly rounded stone cylinder, thick at the lip
    s.box((-.27, 0, -.27), (.27, .44, .27), trav, .010)
    R0, H = .150, .245
    prof = [(R0 * .80, .44), (R0 * .93, .44 + .02), (R0, .44 + H * .5), (R0 * 1.005, .44 + H - .012), (R0 * .99, .44 + H), (R0 * .86, .44 + H), (R0 * .84, .44 + H - .03)]
    P, F, UV = lathe(prof, 96); i = s.mesh(P, F, potm, UV=UV * [3, 1]); s.add(i, id=1)
    P, F, UV = lathe([(0, .44 + H - .03), (R0 * .845, .44 + H - .03)], 64); i = s.mesh(P, F, soil, UV=UV); s.add(i, id=1)
    # the plant: wall plants turned about the upright, rising a little as they leave the soil
    r = np.random.default_rng(7); n = {'heart': 12, 'lime': 12, 'monstera': 5, 'fern': 9, 'lily': 7}.get(kind, 8)
    soil_y = .44 + H - .02
    for j in range(n):
        th = 2 * np.pi * j / n + r.uniform(-.25, .25); tilt = {'heart': r.uniform(-.05, .3), 'lime': r.uniform(-.05, .3), 'lily': r.uniform(.6, .9), 'fern': r.uniform(.25, .55)}.get(kind, r.uniform(.2, .5))
        m = K[kind][j % len(K[kind])][0]
        Rm = roty(th) @ rotx(-tilt)
        s.add(m, xf(Rm, (r.uniform(-.03, .03), soil_y, r.uniform(-.03, .03)), {'monstera': 1.15, 'fern': 1.15, 'lily': 1.1}.get(kind, 1.0)), seed=j * .37 + .2, id=1)
    if kind in ('heart', 'lime'):
        # trailing vines: from the soil over the rim and down the stone, leaves set along them at the true size
        st = M['stem']
        for j in range(9):
            th = 2 * np.pi * (j + r.uniform(-.3, .3)) / 9 + .4
            if np.cos(th) < -.35 and r.random() < .6: continue        # fewer behind, where they would not be seen
            drop = r.uniform(.22, .38) if np.sin(th) > .1 else r.uniform(.08, .2)
            d = np.array([np.cos(th), 0, np.sin(th)])
            pts = [np.array([0, soil_y, 0]) + d * .04, np.array([0, soil_y + .03, 0]) + d * (R0 + .01), np.array([0, soil_y - .02, 0]) + d * (R0 + .035)]
            # along the stone to its edge, then over it: the vine never passes through the plinth
            edge = .27 / max(abs(d[0]), abs(d[2])) + .012
            for k in range(1, 4):
                pts.append(np.array([0, .44 + .006, 0]) + d * (R0 + (edge - R0) * k / 3))
            for k in range(1, 6):
                pts.append(np.array([0, .44 - drop * k / 5, 0]) + d * (edge + .006 + .01 * k / 5) + np.array([r.uniform(-.008, .008), 0, r.uniform(-.008, .008)]))
            pts = np.array(pts); from plants import tube
            P, F = tube(pts, .0026, .0016, 5); i = s.mesh(P, F, st); s.add(i, id=1)
            for k in range(2, len(pts), 1):
                if r.random() < .25: continue
                q = pts[k]; Rm = roty(th + r.uniform(-.5, .5)) @ rotx(r.uniform(-.35, .05))
                s.add(K[kind][r.integers(len(K[kind]))][0], xf(Rm, (q[0], q[1], q[2]), r.uniform(.45, .7)), seed=r.random(), id=1)
    s.sun = dict(dir=[-.78, .48, .40], size=.06, e=[3.4, 3.0, 2.4], group=0)
    s.sky = dict(up=[1.0, 1.05, 1.10], hor=[.78, .77, .74], down=[.36, .34, .31], e=.6, group=0)
    s.save(); return s


if __name__ == '__main__':
    kinds = sys.argv[1].split(','); w, h, spp = int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/static/img/potted'); os.makedirs(O, exist_ok=True)
    for kind in kinds:
        scene(kind)
        cam = dict(eye=[.62, .84, 2.75], at=[0, .52, 0], fov=27, w=w, h=h, spp=spp, aov=True)
        rt.render(f'pot_{kind}', [(f'pot_{kind}', cam)], False)
        a, al, _ = rt.load(f'pot_{kind}'); x = denoise(a.sum(2), rt.aov(f'pot_{kind}'), kl=2.0, keep=.15)
        al = np.clip(al, 0, 1); x = x / np.maximum(al, 1e-3)[..., None]        # the colour was gathered against black: lift it back
        rgb = np.clip(rt.srgb(rt.film(x, .78)), 0, 1)
        im = Image.fromarray((np.dstack([rgb, al]) * 255 + .5).astype('u1'), 'RGBA')
        bb = im.getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox(); im = im.crop(bb)
        im.save(f'{O}/{kind}.webp', quality=88, method=6); im.save(f'out/pot_{kind}.png')
        print(kind, im.size)
