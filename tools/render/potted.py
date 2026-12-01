"""A plant we grow, potted in stone, for the light sections: cut out on its own with the shadow it casts on the wall.

The plants are the wall species, grown out of a vessel with gravity pulling them down. A pot is several of them turned
about the upright, so each reaches out its own way and the leaves still hang as they would: heart-leaf trails over
the rim, ferns arch, monstera rises on its stems.

Each picture is three renders of one scene: the plant and its stone alone (a clean cut-out), the same against a plaster
wall, and the wall alone. The second over the third is the shadow the plant throws, kept as a soft dark layer, so the
page's own ground shows through it. Layouts follow the pages they stand in:
  plinth  a tall block running out of the foot of the frame (the species)
  ledge   a long low shelf of stone, its end in view (asked about plants)
Usage: python potted.py heart:plinth,monstera:ledge,fern:plinth 1100 1500 160"""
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


# the stone the pot stands on, its top height, and how far it reaches (for the trailing vines)
LAYOUT = {
    'plinth': dict(lo=(-.27, -.6, -.27), hi=(.27, .9, .27), pot=(0, 0)),
    'ledge': dict(lo=(-.9, -.9, -.30), hi=(.95, .28, .22), pot=(-.05, -.04)),
}
WALL_Z = -.34


def scene(name, kind, layout, plant=True, wall=True):
    L = LAYOUT[layout]; T = L['hi'][1]; px, pz = L['pot']
    s = Scene(name, tex=1024); K, M = plants2.kit(s, [kind])
    s.texture('trav', stone(3, (.71, .65, .55), 2.4)); s.texture('potst', stone(5, (.76, .72, .64), 1.0))
    trav = s.mat('trav', (1, 1, 1), .78, spec=.18, tBase='trav', scale=(1.6, 1.6))
    potm = s.mat('potstone', (1, 1, 1), .82, spec=.15, tBase='potst', scale=(2.2, 2.2))
    soil = s.mat('soil', (.055, .042, .032), .95, spec=.05)
    plaster = s.mat('plaster', (.80, .78, .74), .95, spec=.08)
    if wall: s.box((-3, -1, WALL_Z - .05), (3, 3.5, WALL_Z), plaster)
    if plant:
        i = s.box(L['lo'], L['hi'], trav, .010); s.inst[-1][14] = 1          # the stone counts as the picture's own
        R0, H = .150, .245
        prof = [(R0 * .80, T), (R0 * .93, T + .02), (R0, T + H * .5), (R0 * 1.005, T + H - .012), (R0 * .99, T + H), (R0 * .86, T + H), (R0 * .84, T + H - .03)]
        P, F, UV = lathe(prof, 96); P = P + [px, 0, pz]; i = s.mesh(P, F, potm, UV=UV * [3, 1]); s.add(i, id=1)
        P, F, UV = lathe([(0, T + H - .03), (R0 * .845, T + H - .03)], 64); P = P + [px, 0, pz]; i = s.mesh(P, F, soil, UV=UV); s.add(i, id=1)
        r = np.random.default_rng(7); n = {'heart': 12, 'monstera': 6, 'fern': 9}.get(kind, 8); soil_y = T + H - .02
        for j in range(n):
            th = 2 * np.pi * j / n + r.uniform(-.25, .25)
            if kind == 'monstera' and np.sin(th) < -.5: th += np.pi * .6            # its leaves face the room, not the wall
            tilt = {'heart': r.uniform(-.05, .3), 'fern': r.uniform(.25, .55), 'monstera': r.uniform(1.0, 1.3)}.get(kind, r.uniform(.2, .5))
            s.add(K[kind][j % len(K[kind])][0], xf(roty(th) @ rotx(-tilt), (px + r.uniform(-.03, .03), soil_y, pz + r.uniform(-.03, .03)), {'monstera': 1.5, 'fern': 1.15}.get(kind, 1.0)), seed=j * .37 + .2, id=1)
        if kind == 'heart':
            # trailing vines: from the soil over the rim, along the stone to its edge and over it, leaves at the true size
            from plants import tube
            for j in range(9):
                th = 2 * np.pi * (j + r.uniform(-.3, .3)) / 9 + .4
                if np.cos(th) < -.35 and r.random() < .6: continue
                d = np.array([np.cos(th), 0, np.sin(th)])
                ex = np.where(d[[0, 2]] > 0, np.array(L['hi'])[[0, 2]] - [px, pz], np.array(L['lo'])[[0, 2]] - [px, pz]) / np.where(np.abs(d[[0, 2]]) > 1e-6, d[[0, 2]], 1e-6)
                edge = min(ex[ex > 0].min(), .5) + .012
                drop = r.uniform(.22, .42) if np.sin(th) > .1 else r.uniform(.08, .2)
                o = np.array([px, 0, pz])
                pts = [o + [0, soil_y, 0] + d * .04, o + [0, soil_y + .03, 0] + d * (R0 + .01), o + [0, soil_y - .02, 0] + d * (R0 + .035)]
                pts += [o + [0, T + .006, 0] + d * (R0 + (edge - R0) * k / 3) for k in range(1, 4)]
                pts += [o + [0, T - drop * k / 5, 0] + d * (edge + .006 + .01 * k / 5) + [r.uniform(-.008, .008), 0, r.uniform(-.008, .008)] for k in range(1, 6)]
                pts = np.array(pts); P, F = tube(pts, .0026, .0016, 5); i = s.mesh(P, F, M['stem']); s.add(i, id=1)
                for k in range(2, len(pts)):
                    if r.random() < .25: continue
                    s.add(K[kind][r.integers(len(K[kind]))][0], xf(roty(th + r.uniform(-.5, .5)) @ rotx(r.uniform(-.35, .05)), pts[k], r.uniform(.45, .7)), seed=r.random(), id=1)
    # low sun from the left and a little in front, as through a window: the shadows fall right, across the wall
    s.sun = dict(dir=[-.72, .58, .48], size=.16, e=[3.4, 3.0, 2.4], group=0)
    s.sky = dict(up=[1.0, 1.05, 1.10], hor=[.78, .77, .74], down=[.36, .34, .31], e=.55, group=0)
    s.save(); return s


CAM = {
    'plinth': dict(eye=[.22, 1.22, 2.25], at=[.22, 1.0, 0], fov=31),
    'ledge': dict(eye=[.45, .74, 2.7], at=[.45, .66, 0], fov=36),
}

if __name__ == '__main__':
    jobs = [j.split(':') for j in sys.argv[1].split(',')]; w, h, spp = int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/static/img/potted'); os.makedirs(O, exist_ok=True)
    for kind, layout in jobs:
        cam = dict(CAM[layout], w=w, h=h, spp=spp, aov=True); out = {}
        for part, kw in (('cut', dict(wall=False)), ('full', {}), ('bare', dict(plant=False))):
            nm = f'pot_{kind}_{layout}_{part}'
            if not os.environ.get('COMPOSE'): scene(nm, kind, layout, **kw); rt.render(nm, [(nm, cam)], False)   # COMPOSE=1: reuse the renders
            a, al, _ = rt.load(nm); out[part] = (denoise(a.sum(2), rt.aov(nm), kl=2.0, keep=.15), al)
        x, al = out['cut']; al = np.clip(al, 0, 1); x = x / np.maximum(al, 1e-3)[..., None]
        rgb = np.clip(rt.srgb(rt.film(x, .78)), 0, 1)
        # the shadow: how much darker the wall is with the plant than without it, softened to its own noise
        lum = lambda v: (v * [.2126, .7152, .0722]).sum(-1)
        ratio = gaussian_filter(lum(out['full'][0]), 1.2) / np.maximum(gaussian_filter(lum(out['bare'][0]), 1.2), 1e-4)
        sh = np.clip(1 - ratio, 0, 1) * .5
        # the shade thins out before the picture's own edges, right and top, so it never stops on a line; the left and
        # the foot run off the page anyway
        hh, ww = sh.shape; yy, xx = np.mgrid[0:hh, 0:ww]; ss = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
        sh = sh * ss((ww - 1 - xx) / (ww * .22)) * ss(yy / (hh * .15))
        A = al + (1 - al) * sh; C = (rgb * al[..., None]) / np.maximum(A, 1e-4)[..., None]   # the shadow is black, held in alpha
        im = Image.fromarray((np.dstack([np.clip(C, 0, 1), np.clip(A, 0, 1)]) * 255 + .5).astype('u1'), 'RGBA')
        im.save(f'{O}/{kind}-{layout}.webp', quality=88, method=6); im.save(f'out/pot_{kind}_{layout}.png')
        print(kind, layout, im.size)
