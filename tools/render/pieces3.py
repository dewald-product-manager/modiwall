"""The parts as product photographs, from the CAD the site carries (parts.bin): light, not dark. A pale warm sweep of
studio paper, one large soft box overhead and in front, a broad fill from the right, so the black polypropylene reads as
a charcoal satin with every channel, rib and hook drawn by its highlight.

    python pieces3.py 1600 200 panel,grid,vessel,set,six,tray

panel, grid, vessel   the three pieces on their own (4:3), for the system page
set                   one panel, its grid and twenty vessels, hung on the paper (4:3)
six                   six panels, two across and three high, every vessel in (3:4)
tray                  a panel and its vessels lying on the paper, seen from above at an angle (4:3)
Writes out/p3_<name>.png; tools/images.json takes them from there."""
import sys
import numpy as np, rt, parts
from scenelib import *
from PIL import Image
from export import denoise

W, SPP = int(sys.argv[1]), int(sys.argv[2]); which = sys.argv[3].split(',')
P = parts.load()
PITCH = .52                                                       # one panel to the next, as hung
POTS = [(-.195 + (i % 5) * .0975, .21275 - (i // 5) * .116) for i in range(20)]   # as the system page sets them


def stage(name, wall_z=-.03, floor_y=-.75):
    s = Scene(name, tex=512)
    paper = s.mat('paper', (.80, .775, .735), .9, spec=.06)
    s.box((-6, floor_y - .02, -4), (6, floor_y, 6), paper)                    # the floor of the sweep
    s.box((-6, floor_y, wall_z - .02), (6, 4, wall_z), paper)                  # and its wall
    pp = s.mat('pp', (.062, .065, .068), .35, spec=.55)                        # moulded polypropylene, charcoal satin
    # the soft box: large, overhead and a little in front, its long sheen across every face
    s.quad((-.9, 1.5, .1), (1.8, 0, 0), (0, 0, 1.3), (6.2, 6.0, 5.7), 0)
    # a broad fill from the right and front, a little cooler
    s.quad((1.6, -.4, 1.4), (0, 1.6, 0), (-.9, 0, .9), (2.0, 2.1, 2.2), 0)
    s.sky = dict(up=[1.0, 1.0, .98], hor=[.92, .9, .86], down=[.6, .58, .55], e=.5, group=0)
    return s, pp


def meshes(s, pp):
    return {k: s.mesh(p, f, pp, N=n) for k, (p, f, n) in P.items()}


def hung(s, M, R, at):
    """one panel with its grid and twenty vessels, the panel's back at 'at', turned by R"""
    T = lambda t: xf(R, R @ np.array(t, float) + at)
    s.add(M['panel'], T((0, 0, 0))); s.add(M['grid'], T((0, 0, .04)))
    for x, y in POTS: s.add(M['vessel'], T((x, y, .05)))


def lone(s, M, name, R, x=0., z=0., floor=-.75):
    p = P[name][0]; c = (p.min(0) + p.max(0)) / 2; q = (p - c) @ R.T
    s.add(M[name], xf(R, R @ -c + [x, floor - q[:, 1].min() + .001, z]))


def shoot(name, eye, at, fov, w, h):
    rt.render(name, [(name, dict(eye=list(eye), at=list(at), fov=fov, w=w, h=h, spp=SPP, aov=True, tile=96, bg=1, bounces=7, clamp=3, maxv=20))], False)
    a, _, _ = rt.load(name)
    img = rt.srgb(rt.film(denoise(a.sum(2), rt.aov(name), kl=2.2, keep=.12), 1.18))
    yy, xx = np.mgrid[0:h, 0:w]; v = ((xx / w - .5) / .85) ** 2 + ((yy / h - .5) / .85) ** 2
    img = img * (1 - .12 * np.clip(v, 0, 1) ** 1.6)[..., None]                # a gentle fall-off to the corners
    img += np.random.default_rng(1).normal(0, .003, img.shape[:2])[..., None]
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype('u1')); im.save(f'out/{name}.png'); return im


FLAT = rotx(-np.pi / 2)
H43, H34 = round(W * 3 / 4), round(W * 4 / 3)
for k in which:
    nm = f'p3_{k}'
    if k in ('panel', 'grid'):
        s, pp = stage(nm, wall_z=-2.5); M = meshes(s, pp)
        lone(s, M, k, roty(.5 if k == 'panel' else -.45) @ FLAT)
        s.save(); im = shoot(nm, (.12, -.28, .9), (.02, -.71, 0), 33, W, H43)
    elif k == 'vessel':
        s, pp = stage(nm, wall_z=-2.5); M = meshes(s, pp)
        for R, x, z in ((roty(np.pi + .5), -.075, .05), (roty(np.pi - .55), .085, .06), (roty(np.pi + .1), .0, -.07)):
            lone(s, M, 'vessel', R, x, z)
        s.save(); im = shoot(nm, (.04, -.5, .5), (.0, -.68, 0), 36, W, H43)
    elif k == 'set':
        s, pp = stage(nm, wall_z=0, floor_y=-1.2); M = meshes(s, pp)
        hung(s, M, roty(-.2), np.array([0., 0, .002]))
        s.save(); im = shoot(nm, (.3, .06, 1.15), (.0, .0, .04), 34, W, H43)
    elif k == 'front':
        s, pp = stage(nm, wall_z=0, floor_y=-1.2); M = meshes(s, pp)
        hung(s, M, np.eye(3), np.array([0., 0, .002]))
        s.save(); im = shoot(nm, (0, 0, 1.3), (0, 0, 0), 30, W, H43)
    elif k == 'side':                                     # from the side: each vessel leans back to the wall
        s, pp = stage(nm, wall_z=0, floor_y=-1.2); M = meshes(s, pp)
        hung(s, M, np.eye(3), np.array([0., 0, .002]))
        s.save(); im = shoot(nm, (.95, .02, .55), (.0, .0, .06), 30, W, H43)
    elif k == 'one':                                      # a single vessel, close
        s, pp = stage(nm, wall_z=-2.5); M = meshes(s, pp)
        lone(s, M, 'vessel', roty(np.pi + .62))
        s.save(); im = shoot(nm, (.05, -.6, .36), (0, -.69, 0), 30, W, H43)
    elif k == 'six':
        s, pp = stage(nm, wall_z=0, floor_y=-1.4); M = meshes(s, pp)
        # flat on the wall (turning them would sink one column into it); the camera stands to the side instead
        for c in (-.5, .5):
            for r in (-1, 0, 1):
                hung(s, M, np.eye(3), np.array([c * PITCH, r * PITCH, .002]))
        s.save(); im = shoot(nm, (1.7, .1, 2.35), (.06, .0, .05), 47, W, H34)
    elif k == 'tray':
        s, pp = stage(nm, wall_z=-2.5, floor_y=-.75); M = meshes(s, pp)
        R = roty(.6) @ FLAT
        hung(s, M, R, np.array([0, -.75 + .002, 0]))
        s.save(); im = shoot(nm, (.15, -.05, .78), (0, -.68, 0), 40, W, H43)
    print(k, im.size)
