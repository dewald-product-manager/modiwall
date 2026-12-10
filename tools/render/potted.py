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
    # a floating shelf: a slab of the same stone, 60 mm thick, fixed into the wall on hidden rods; it meets the wall with
    # no gap, so its own shadow and the plant's fall on the plaster beneath it, as they would in a room
    'shelf': dict(lo=(-.31, .84, -.34), hi=(.31, .9, .06), pot=(0, -.15)),
}
WALL_Z = -.34


def peperomia(s, M, soil_y, px, pz, r, R0):
    """Round-leaf peperomia as it grows: a dome. Short fleshy stems rise from the crown and arch outward, each carrying
    a few thick, rounded, glossy leaves on stout petioles; the leaves lie on the dome's surface facing out and up, the
    outer ones overhanging the rim, the young ones small and upright at the top."""
    import plants
    b = plants.Build(); U = r.uniform; lm, st = M['pep'], M['stem']; up = np.array([0, 1., 0]); o = np.array([px, soil_y, pz])
    D = R0 * 1.5; Hd = R0 * 2.0                                               # the dome's radius and height
    n = 96; ga = 2.39996
    for i in range(n):
        q = (i + .5) / n                                                       # 0 the crown's top .. 1 the dome's rim
        th = np.arccos(1 - q * 1.05) if q < .95 else np.pi / 2 * U(.95, 1.08)  # polar angle on the dome
        az = i * ga + U(-.2, .2); rad = np.array([np.cos(az), 0, np.sin(az)])
        if rad[2] < -.6: rad = rad + np.array([0, 0, .8]); rad /= np.linalg.norm(rad)
        pos = o + rad * D * np.sin(th) * U(.85, 1.02) + up * (Hd * np.cos(th) * U(.88, 1.04) + .012)
        base = o + rad * R0 * .25 * U(0, 1) + up * .005
        mid = base + (pos - base) * .55 + up * .03
        pp = plants.bez(base, mid, pos, 10); P, F = plants.tube(pp, .0036, .0024, 5)
        lid = b.leafid(base); b.part(P, F, np.zeros((len(P), 2)), np.linspace(0, .3, len(pp)).repeat(6), lid, st)
        nrm = rad * np.sin(th) + up * np.cos(th) * 1.15 + up * .2; nrm /= np.linalg.norm(nrm)
        tdir = rad * np.cos(th) * .6 + rad * .5 - up * np.sin(th) * .35 + U(-.15, .15, 3); tdir /= np.linalg.norm(tdir)
        L = (.062 + .03 * q) * U(.85, 1.1)
        P, F, UV, t = plants.blade(plants.o_round, L, L * U(.82, .92), 13, 9, bend=U(.15, .4), fold=U(.04, .12), cup=U(.12, .3), twist=U(-.15, .15))
        b.part(P @ plants.frame(tdir, nrm).T + pos, F, UV, .4 + .6 * t, lid, lm, U(-.12, .12) - .14 * (1 - q))
    P = np.concatenate(b.P); F = np.concatenate(b.F); m = np.concatenate(b.mat)
    i = s.mesh(P, F, 0, UV=np.concatenate(b.UV), t=np.concatenate(b.t), leaf=np.concatenate(b.leaf), tint=np.concatenate(b.tint))
    s.T[-1][:, 3] = m.astype(np.uint32); s.add(i, seed=.53, id=1)


def schefflera(s, M, soil_y, px, pz, r, R0):
    """Dwarf umbrella tree as it grows in a pot: several woody canes of different heights leaning out a little from the
    soil, each carrying its umbrellas on long petioles in loose tiers up its upper part, the youngest at the top smaller
    and more upright. Each umbrella is seven to nine glossy leaflets radiating from the petiole's tip."""
    import plants
    from scipy.interpolate import CubicSpline
    b = plants.Build(); U = r.uniform; lm, st = M['sche'], M['stem']; up = np.array([0, 1., 0]); o = np.array([px, soil_y, pz])
    canes = [(.46, 0, .5), (.4, 2.0, .9), (.33, 3.9, .85), (.29, 1.1, 1.0), (.43, 5.1, .7), (.24, 3.0, 1.1), (.36, 2.7, .55), (.3, 4.6, 1.0), (.38, .6, .8)]
    for ci, (h, az, lean) in enumerate(canes):
        h *= U(.9, 1.08); d = np.array([np.cos(az), 0, np.sin(az)]); base = o + d * R0 * .35 * lean
        top = base + up * h + d * h * .32 * lean + np.array([U(-.02, .02), 0, U(-.02, .02)])
        mid = base + up * h * .5 + d * h * .12 * lean
        cp = np.array([base - up * .01, mid, top]); seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(cp, axis=0), axis=1))]
        cs = CubicSpline(seg, cp, bc_type='natural'); S = np.linspace(0, seg[-1], 24); pts = cs(S)
        pid = b.leafid(base); P, F = plants.tube(pts, .0062 * (h / .4) ** .5, .0026, 6)
        b.part(P, F, np.zeros((len(P), 2)), np.linspace(0, .3, len(pts)).repeat(7), pid, st)
        n = int(4 + h * 11); ph = U(0, 6)
        for k in range(n):
            q = (k + 1) / n                                                    # 0 low on the cane .. 1 at its tip
            sk = seg[-1] * (.3 + .7 * q) - U(0, .015); c = cs(min(sk, seg[-1])); tg = cs(min(sk, seg[-1]), 1); tg /= np.linalg.norm(tg)
            a = ph + k * 2.39996; rad = np.array([np.cos(a), 0, np.sin(a)])
            if rad[2] < -.55: rad = (rad + np.array([0, 0, .9])); rad /= np.linalg.norm(rad)   # few umbrellas hide against the wall
            el = np.radians(U(8, 30) + 40 * q)                                 # older petioles spread, young ones rise
            pd = rad * np.cos(el) + up * np.sin(el); pl = U(.09, .16) * (1 - .45 * q)
            tip = c + pd * pl; tip[1] -= pl * .12 * (1 - q)
            pp = plants.bez(c, c + pd * pl * .55 + up * pl * .12, tip, 8); P, F = plants.tube(pp, .0021, .0013, 4)
            lid = b.leafid(c); b.part(P, F, np.zeros((len(P), 2)), np.linspace(.3, .45, len(pp)).repeat(5), lid, st)
            # the umbrella faces the light: up and out along its petiole, tipped a little by its own weight
            nrm = up * (1.2 + .6 * q) + rad * U(.3, .7) + np.array([0, 0, .25]); nrm /= np.linalg.norm(nrm)
            Fr = plants.frame(np.cross(nrm, [0, 0, 1.]) + 1e-6, nrm); m = int(U(7, 9.9)); rot = U(0, 6); L = U(.07, .1) * (1 - .3 * q)
            for j in range(m):
                t_ = rot + j / m * 2 * np.pi; dd = (np.cos(t_) * Fr[:, 0] + np.sin(t_) * Fr[:, 1]) * .97 + nrm * U(-.18, .12); l = L * U(.82, 1.1)
                P, F, UV, t = plants.blade(plants2.o_obov, l, l * U(.36, .44), 12, 7, bend=U(.2, .6), fold=U(.12, .32), wave=.015, twist=U(-.15, .15), cup=U(.05, .15))
                b.part(P @ plants.frame(dd, nrm + U(-.15, .15, 3)).T + tip + dd * .006, F, UV, .45 + .55 * t, lid, lm, U(-.12, .14) - .12 * (1 - q))
    P = np.concatenate(b.P); F = np.concatenate(b.F); m = np.concatenate(b.mat)
    i = s.mesh(P, F, 0, UV=np.concatenate(b.UV), t=np.concatenate(b.t), leaf=np.concatenate(b.leaf), tint=np.concatenate(b.tint))
    s.T[-1][:, 3] = m.astype(np.uint32); s.add(i, seed=.37, id=1)


def trailing_vines(s, M, L, T, R0, H, soil_y, px, pz, r):
    """Heart-leaf trailing as it really grows: each vine one smooth stem from the soil, arching over the rim, lying on
    the stone, rolling over its front edge and hanging with a slight sway. Single leaves alternate along it on short
    petioles, every few centimetres, smaller towards the growing tip; hanging leaves turn their faces out into the light
    and their tips down, those on the stone lie open to the sky."""
    import plants
    from scipy.interpolate import CubicSpline
    b = plants.Build(); U = r.uniform; lm, st = M['heart'], M['stem']; up = np.array([0, 1., 0])
    hi, lo = np.array(L['hi']), np.array(L['lo']); o = np.array([px, 0, pz]); rim_y = T + H
    # (bearing from the pot, in degrees from straight at us; how far it hangs below the stone's top)
    vines = [(-40, .2), (-19, .47), (1, .29), (19, .56), (38, .24)]
    for vi, (ang, drop) in enumerate(vines):
        a = np.radians(ang + U(-6, 6)); d = np.array([np.sin(a), 0, np.cos(a)]); side = np.cross(up, d)
        # where this bearing meets the stone's front (or right) edge
        tz = (hi[2] - pz) / max(d[2], 1e-6); tx = (hi[0] - px) / d[0] if d[0] > 1e-6 else (lo[0] - px) / d[0] if d[0] < -1e-6 else 9
        tt = min(tz, tx); out = np.array([0, 0, 1.]) if tz <= tx else np.array([np.sign(d[0]), 0, 0])
        edge = o + d * tt
        drop = drop * U(.85, 1.15)
        cp = [o + d * .05 + [0, soil_y, 0], o + d * (R0 * .8) + [0, rim_y + .016, 0], o + d * (R0 + .012) + [0, rim_y - .02, 0],
              o + d * (R0 + .03) + [0, T + .03, 0], o + d * (R0 + .06) + [0, T + .007, 0]]
        n_top = max(1, int((tt - R0 - .06) / .06))
        for k in range(1, n_top + 1):
            q = k / (n_top + 1); cp.append(o + d * (R0 + .06 + (tt - R0 - .06) * q) + side * .012 * np.sin(q * 5 + vi) + [0, T + .006, 0])
        cp += [edge - out * .004 + [0, T + .006, 0], edge + out * .009 + [0, T - .006, 0], edge + out * .014 + [0, T - .026, 0]]
        n_h = max(2, int(drop / .05)); sway = U(.015, .035); ph = U(0, 6)
        for k in range(1, n_h + 1):
            q = k / n_h; cp.append(edge + out * (.014 + .012 * q) + side * sway * np.sin(q * 4 + ph) + [0, T - .026 - (drop - .026) * q, 0])
        cp = np.array(cp); seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(cp, axis=0), axis=1))]
        cs = CubicSpline(seg, cp, bc_type='natural'); S = np.arange(0, seg[-1], .004); pts = cs(S)
        pid = b.leafid(pts[0]); P, F = plants.tube(pts, .0028, .0015, 5)
        b.part(P, F, np.zeros((len(P), 2)), np.linspace(0, 1, len(pts)).repeat(6), pid, st)
        # the leaves: alternate, at nodes 5 to 7.5 cm apart, from where the vine lies down on the stone
        s0 = seg[4]; sk = s0 + U(0, .03); alt = 1 if U() < .5 else -1; total = seg[-1]
        while sk < total - .006:
            c = cs(sk); tg = cs(sk, 1); tg /= np.linalg.norm(tg); q = (sk - s0) / max(total - s0, 1e-6)
            hanging = c[1] < T - .01
            sd = np.cross(up, tg) if not hanging else np.cross(out, up)
            sd /= np.linalg.norm(sd) + 1e-9
            Lf = .082 * (1 - .45 * q ** 1.2) * U(.8, 1.1)
            if hanging:
                # each leaf turns its own way about the vine: most face out, some swing to show their edge
                yaw = U(-.75, .75); fo = out * np.cos(yaw) + sd * np.sin(yaw)
                pet = sd * alt * .7 + out * .6 + up * U(-.1, .3)
                dirv = -up * U(.55, .95) + out * U(.2, .55) + sd * alt * U(.2, .6)
                face = fo * U(.75, 1.) + up * U(.1, .5)
            else:
                pet = sd * alt * .85 + up * .45
                dirv = sd * alt * U(.6, .9) + tg * U(.2, .6) + up * U(.05, .3)
                face = up * 1. + sd * alt * U(-.25, .25) + out * U(0, .3)
            pet /= np.linalg.norm(pet); pl = U(.018, .032) * (1 - .4 * q)
            base = c + pet * pl; pp = plants.bez(c, c + pet * pl * .55 + up * pl * .25, base, 6)
            lid = b.leafid(c); P, F = plants.tube(pp, .0015, .0011, 4)
            b.part(P, F, np.zeros((len(P), 2)), np.linspace(.3, .4, len(pp)).repeat(5), lid, st)
            P, F, UV, t = plants.blade(plants.o_heart, Lf, Lf * U(.58, .66), 15, 9, bend=U(.3, .8), fold=U(.14, .34), wave=U(.02, .07),
                                       wf=U(1, 2.5), twist=U(-.45, .45), ph=U(0, 6), curl=U(.1, .4), cup=U(.05, .2))
            b.part(P @ plants.frame(dirv, face).T + base, F, UV, .35 + .65 * t, lid, lm, U(-.14, .14) + (.3 if q > .85 else 0))
            alt = -alt; sk += U(.05, .075) * (1 - .2 * q)
    P = np.concatenate(b.P); F = np.concatenate(b.F); m = np.concatenate(b.mat)
    i = s.mesh(P, F, 0, UV=np.concatenate(b.UV), t=np.concatenate(b.t), leaf=np.concatenate(b.leaf), tint=np.concatenate(b.tint))
    s.T[-1][:, 3] = m.astype(np.uint32); s.add(i, seed=.61, id=1)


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
        for j in range(n if kind not in ('sche', 'pep') else 0):
            th = 2 * np.pi * j / n + r.uniform(-.25, .25)
            if kind == 'monstera' and np.sin(th) < -.5: th += np.pi * .6            # its leaves face the room, not the wall
            tilt = {'heart': r.uniform(-.05, .3), 'fern': r.uniform(.25, .55), 'monstera': r.uniform(.95, 1.2), 'sche': r.uniform(.8, 1.15), 'pep': r.uniform(.45, .95)}.get(kind, r.uniform(.2, .5))
            s.add(K[kind][j % len(K[kind])][0], xf(roty(th) @ rotx(-tilt), (px + r.uniform(-.03, .03), soil_y, pz + r.uniform(-.03, .03)), {'monstera': 1.12, 'fern': 1.15, 'sche': 1.25, 'pep': 1.45}.get(kind, 1.0)), seed=j * .37 + .2, id=1)
        if kind == 'heart': trailing_vines(s, M, L, T, R0, H, soil_y, px, pz, r)
        if kind == 'sche': schefflera(s, M, soil_y, px, pz, r, R0)
        if kind == 'pep': peperomia(s, M, soil_y, px, pz, r, R0)
    # low sun from the left and a little in front, as through a window: the shadows fall right, across the wall
    s.sun = dict(dir=[-.86, .44, .26], size=.085, e=[3.6, 3.15, 2.5], group=0)
    s.sky = dict(up=[1.0, 1.05, 1.10], hor=[.78, .77, .74], down=[.36, .34, .31], e=.55, group=0)
    s.save(); return s


CAM = {
    'plinth': dict(eye=[.22, 1.22, 2.25], at=[.22, 1.0, 0], fov=31),
    'ledge': dict(eye=[.30, .78, 2.7], at=[.30, .70, 0], fov=36),
    'stand': dict(eye=[.17, 1.16, 2.3], at=[.17, 1.02, 0], fov=36),
    'shelf': dict(eye=[.17, 1.2, 2.3], at=[.17, 1.0, 0], fov=33),
}

if __name__ == '__main__':
    jobs = [j.split(':') for j in sys.argv[1].split(',')]; w, h, spp = int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/static/img/potted'); os.makedirs(O, exist_ok=True)
    for kind, layout in jobs:
        cam = dict(CAM[layout], w=w, h=h, spp=spp, aov=True); out = {}
        if kind == 'monstera' and layout in ('stand', 'shelf'): cam.update(eye=[.12, 1.2, 2.85], at=[.12, 1.08, 0])   # its leaves reach wider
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
        if layout in ('stand', 'shelf'): sh = sh * ss(xx / (ww * .1))        # free-standing: the shade fades at the left too
        if layout == 'shelf': sh = sh * ss((hh - 1 - yy) / (hh * .14))        # and below the shelf, before the picture ends
        A = al + (1 - al) * sh; C = (rgb * al[..., None]) / np.maximum(A, 1e-4)[..., None]   # the shadow is black, held in alpha
        im = Image.fromarray((np.dstack([np.clip(C, 0, 1), np.clip(A, 0, 1)]) * 255 + .5).astype('u1'), 'RGBA')
        im.save(f'{O}/{kind}-{layout}.webp', quality=88, method=6); im.save(f'out/pot_{kind}_{layout}.png')
        print(kind, layout, im.size)
