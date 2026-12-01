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


def stone(seed, base, pores=.5, banding=.08):
    """Honed travertine: soft banding, a little cloud, and the small open pores of the stone."""
    r = np.random.default_rng(seed); n = 1024; y, x = np.mgrid[0:n, 0:n] / n
    band = gaussian_filter(r.normal(0, 1, n), 18)[(y * n * .999).astype(int) % n] * .5
    cloud = gaussian_filter(r.normal(0, 1, (n, n)), 26); cloud /= np.abs(cloud).max()
    fine = gaussian_filter(r.normal(0, 1, (n, n)), 1.2); fine /= np.abs(fine).max()
    pore = gaussian_filter((r.random((n, n)) > 1 - .0016 * pores).astype(float), 1.3); pore = np.clip(pore * 9, 0, 1)
    holes = gaussian_filter((r.random((n, n)) > 1 - .00012 * pores).astype(float), 3.2); pore = np.maximum(pore, np.clip(holes * 60, 0, 1))
    v = 1 + banding * band / (np.abs(band).max() + 1e-9) + .09 * cloud + .03 * fine - .42 * pore
    c = np.clip(np.array(base)[None, None] * v[..., None], 0, 1)
    return (c ** (1 / 2.2) * 255).astype('u1')


def stone_n(seed, pores=.5):
    """The relief of the same stone: its pores sunk, its face softly uneven, as a normal map."""
    import plants
    r = np.random.default_rng(seed); n = 1024
    pore = gaussian_filter((r.random((n, n)) > 1 - .0016 * pores).astype(float), 1.3); pore = np.clip(pore * 9, 0, 1)
    holes = gaussian_filter((r.random((n, n)) > 1 - .00012 * pores).astype(float), 3.2); pore = np.maximum(pore, np.clip(holes * 60, 0, 1))
    h = gaussian_filter(r.normal(0, 1, (n, n)), 3) * .6 + gaussian_filter(r.normal(0, 1, (n, n)), 14) * 2 - pore * 2.5
    return plants.tonormal(h, 2.2)


def rock(lo, hi, seed, n=110, round_=.018):
    """A block of natural stone, not a box: softly rounded, its faces gently undulating, its arrises worn and chipped,
    pitted with the open pores of travertine. A cube grid pushed out to a rounded block, then moved along its normals."""
    from scipy.ndimage import map_coordinates
    lo, hi = np.array(lo, float), np.array(hi, float); c = (lo + hi) / 2; h = (hi - lo) / 2; r_ = min(round_, h.min() * .9)
    g = np.linspace(-1, 1, n); u, v = np.meshgrid(g, g, indexing='ij'); P, F = [], []
    for ax in range(3):
        for sg in (-1, 1):
            a1, a2 = (ax + 1) % 3, (ax + 2) % 3; q = np.zeros((n, n, 3)); q[..., ax] = sg; q[..., a1] = u; q[..., a2] = v
            f = grid_faces(n, n)
            if sg < 0: f = f[:, ::-1]
            F.append(f + len(P) * n * n); P.append(q.reshape(-1, 3))
    P = np.concatenate(P) * h; F = np.concatenate(F)
    inner = h - r_; cl = np.clip(P, -inner, inner); d = P - cl; nd = np.linalg.norm(d, axis=1, keepdims=True)
    P = cl + d / np.maximum(nd, 1e-9) * r_
    rn = np.random.default_rng(seed); G = 40
    def noise(scale, oct=4):
        out = np.zeros(len(P)); amp = 1.
        for o in range(oct):
            grid = gaussian_filter(rn.normal(0, 1, (G, G, G)), 1.2, mode='wrap'); k = scale * 2 ** o
            co = ((P / k) % G).T; out += amp * map_coordinates(grid, co, order=1, mode='grid-wrap'); amp *= .5
        return out
    N = normals(P, F)
    edge = np.clip(1 - (np.abs(P) / np.maximum(h - r_ * .2, 1e-6)).min(1), 0, 1)          # nearer an arris, more worn
    near_edge = np.clip(1 - np.sort(np.abs(np.abs(P) - h) / (r_ * 3), 1)[:, 1], 0, 1)
    disp = .006 * noise(.4, 2) + .003 * noise(.08, 3) + .0012 * noise(.012, 2) - .045 * np.clip(noise(.05, 3) - .2, 0, 1) * near_edge ** .7
    P = P + N * disp[:, None] + c
    return P, F


# the stone the pot stands on, its top height, and how far it reaches (for the trailing vines)
LAYOUT = {
    'plinth': dict(lo=(-.27, -.6, -.27), hi=(.27, .9, .27), pot=(0, 0)),
    'ledge': dict(lo=(-.9, -.9, -.30), hi=(.95, .28, .22), pot=(-.05, -.04)),
    'stand': dict(lo=(-.29, -.6, -.27), hi=(.29, .9, .27), pot=(0, 0)),           # the plinth whole, with room on both sides
}
WALL_Z = -.34


def scene(name, kind, layout, plant=True, wall=True):
    L = LAYOUT[layout]; T = L['hi'][1]; px, pz = L['pot']
    s = Scene(name, tex=1024); K, M = plants2.kit(s, [kind])
    s.texture('trav', stone(3, (.70, .64, .54), 5.0)); s.texture('potst', stone(5, (.76, .72, .64), 1.6))
    s.texture('travn', stone_n(3, 5.0)); s.texture('potn', stone_n(5, 1.6))
    trav = s.mat('trav', (1, 1, 1), .8, spec=.16, tBase='trav', tNorm='travn', nStr=1.4, scale=(1.6, 1.6))
    potm = s.mat('potstone', (1, 1, 1), .84, spec=.14, tBase='potst', tNorm='potn', nStr=1.1, scale=(2.2, 2.2))
    soil = s.mat('soil', (.055, .042, .032), .95, spec=.05)
    plaster = s.mat('plaster', (.80, .78, .74), .95, spec=.08)
    if wall: s.box((-3, -1, WALL_Z - .05), (3, 3.5, WALL_Z), plaster)
    if plant:
        P, F = rock(L['lo'], L['hi'], 12 if layout == 'ledge' else 11)
        i = s.mesh(P, F, trav, UV=np.stack([P[:, 0] + P[:, 2], P[:, 1]], 1) * 1.6); s.add(i, id=1)
        R0, H = {'monstera': (.21, .30), 'sche': (.16, .25), 'pep': (.15, .235)}.get(kind, (.150, .245))
        prof = [(R0 * .80, T), (R0 * .93, T + .02), (R0, T + H * .5), (R0 * 1.005, T + H - .012), (R0 * .99, T + H), (R0 * .86, T + H), (R0 * .84, T + H - .03)]
        P, F, UV = lathe(prof, 96); P = P + [px, 0, pz]; i = s.mesh(P, F, potm, UV=UV * [3, 1]); s.add(i, id=1)
        P, F, UV = lathe([(0, T + H - .03), (R0 * .845, T + H - .03)], 64); P = P + [px, 0, pz]; i = s.mesh(P, F, soil, UV=UV); s.add(i, id=1)
        r = np.random.default_rng(7); n = {'heart': 12, 'monstera': 7, 'fern': 9, 'sche': 9, 'pep': 13}.get(kind, 8); soil_y = T + H - .02
        for j in range(n):
            th = 2 * np.pi * j / n + r.uniform(-.25, .25)
            if kind == 'monstera' and np.sin(th) < -.5: th += np.pi * .6            # its leaves face the room, not the wall
            tilt = {'heart': r.uniform(-.05, .3), 'fern': r.uniform(.25, .55), 'monstera': r.uniform(.95, 1.2), 'sche': r.uniform(.8, 1.15), 'pep': r.uniform(.45, .95)}.get(kind, r.uniform(.2, .5))
            s.add(K[kind][j % len(K[kind])][0], xf(roty(th) @ rotx(-tilt), (px + r.uniform(-.03, .03), soil_y, pz + r.uniform(-.03, .03)), {'monstera': 1.12, 'fern': 1.15, 'sche': 1.25, 'pep': 1.45}.get(kind, 1.0)), seed=j * .37 + .2, id=1)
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
    s.sun = dict(dir=[-.86, .44, .26], size=.085, e=[3.6, 3.15, 2.5], group=0)
    s.sky = dict(up=[1.0, 1.05, 1.10], hor=[.78, .77, .74], down=[.36, .34, .31], e=.55, group=0)
    s.save(); return s


CAM = {
    'plinth': dict(eye=[.22, 1.22, 2.25], at=[.22, 1.0, 0], fov=31),
    'ledge': dict(eye=[.30, .78, 2.7], at=[.30, .70, 0], fov=36),
    'stand': dict(eye=[.17, 1.16, 2.3], at=[.17, 1.02, 0], fov=36),
}

if __name__ == '__main__':
    jobs = [j.split(':') for j in sys.argv[1].split(',')]; w, h, spp = int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/static/img/potted'); os.makedirs(O, exist_ok=True)
    for kind, layout in jobs:
        cam = dict(CAM[layout], w=w, h=h, spp=spp, aov=True); out = {}
        if (kind, layout) == ('monstera', 'stand'): cam.update(eye=[.12, 1.2, 2.85], at=[.12, 1.08, 0])   # its leaves reach wider
        for part, kw in (('cut', dict(wall=False)), ('full', {}), ('bare', dict(plant=False))):
            nm = f'pot_{kind}_{layout}_{part}'
            if not os.environ.get('COMPOSE'): scene(nm, kind, layout, **kw); rt.render(nm, [(nm, cam)], False)   # COMPOSE=1: reuse the renders
            a, al, _ = rt.load(nm); out[part] = (denoise(a.sum(2), rt.aov(nm), kl=2.0, keep=.15), al)
        x, al = out['cut']; al = np.clip(al, 0, 1); x = x / np.maximum(al, 1e-3)[..., None]
        rgb = np.clip(rt.srgb(rt.film(x, .78)), 0, 1)
        # the shadow: how much darker the wall is with the plant than without it, softened to its own noise
        lum = lambda v: (v * [.2126, .7152, .0722]).sum(-1)
        ratio = gaussian_filter(lum(out['full'][0]), 1.2) / np.maximum(gaussian_filter(lum(out['bare'][0]), 1.2), 1e-4)
        sh = np.clip(1 - ratio, 0, 1) * .62
        # the shade thins out before the picture's own edges, right and top, so it never stops on a line; the left and
        # the foot run off the page anyway
        hh, ww = sh.shape; yy, xx = np.mgrid[0:hh, 0:ww]; ss = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
        sh = sh * ss((ww - 1 - xx) / (ww * .22)) * ss(yy / (hh * .15))
        if layout == 'stand': sh = sh * ss(xx / (ww * .1))                   # free-standing: the shade fades at the left too
        A = al + (1 - al) * sh; C = (rgb * al[..., None]) / np.maximum(A, 1e-4)[..., None]   # the shadow is black, held in alpha
        im = Image.fromarray((np.dstack([np.clip(C, 0, 1), np.clip(A, 0, 1)]) * 255 + .5).astype('u1'), 'RGBA')
        im.save(f'{O}/{kind}-{layout}.webp', quality=88, method=6); im.save(f'out/pot_{kind}_{layout}.png')
        print(kind, layout, im.size)
