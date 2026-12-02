"""The furniture standing in front of the wall in the bare rooms "See it on your wall" begins in (img/room/{in,out}-0),
cut out of those pictures along their own geometry, so the wall and its reservoir can be laid between the room and its
furniture. No rendering: the rooms are built as for bare.py and only projected, through the same camera.
Writes img/room/{k}-fg.webp: the band of the picture from Y0 to Y1 metres on the wall plane, opaque only where furniture
stands in front of the wall.
    python fgmask.py in,out
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scenelib import Scene
import roomlib, rooma
from rooma import D, F

EY, CY = 1.5, 2.6
Y0, Y1 = -0.2, 1.6                          # the band kept: the wall's foot and what stands before it
SS = 3


def build(kind):
    s = Scene(f'fg_{kind}', tex=64); m = roomlib.std(s)
    {'in': rooma.indoor, 'out': rooma.outdoor}[kind](s, m)
    return s


def mask(kind, px):
    s = build(kind)
    V = np.concatenate(s.V)[:, :3].astype(float); T = np.concatenate(s.T)
    k = px / F; top = (CY + F / 2 - Y1) * k; hb = int(round((Y1 - Y0) * k))
    im = Image.new('L', (px * SS, hb * SS), 0); dr = ImageDraw.Draw(im)
    for row in s.inst:
        M = row[:12].reshape(3, 4); mi = int(row[12]); me = s.meshes[mi]
        tris = T[me['t0']:me['t0'] + me['nt']]
        idx = np.unique(tris[:, :3]); P = V[idx] @ M[:, :3].T + M[:, 3]
        lo, hi = P.min(0), P.max(0)
        if lo[2] < .45 or (hi - lo).max() > 4.5 or hi[1] < .03: continue   # the wall and its plinth, floors, rugs, the room
        if any(s.mats[int(t)]['alpha'] for t in np.unique(tris[:, 3])): continue           # leaves cut by their texture
        W = np.zeros((V.shape[0], 3)); W[idx] = P
        z = W[:, 2]; f = D / (D - z)
        X = W[:, 0] * f; Y = EY + (W[:, 1] - EY) * f
        u = (X + F / 2) * k * SS; v = ((CY + F / 2 - Y) * k - top) * SS
        for a, b, c in tris[:, :3]:
            if max(v[a], v[b], v[c]) < 0 or min(v[a], v[b], v[c]) > hb * SS: continue
            dr.polygon([(u[a], v[a]), (u[b], v[b]), (u[c], v[c])], fill=255)
    a = np.asarray(im.resize((px, hb), Image.BOX), float) / 255
    return a, int(round(top)), hb


if __name__ == '__main__':
    import os
    OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/static/img/room')
    for kind in sys.argv[1].split(','):
        bg = Image.open(f'{OUT}/{kind}-0.avif').convert('RGB'); px = bg.width
        a, top, hb = mask(kind, px)
        rgb = np.asarray(bg.crop((0, top, px, top + hb)))
        ys, xs = np.nonzero(a > 0.002)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        out = np.dstack([rgb, (a * 255 + .5).astype('u1')])[y0:y1, x0:x1]
        Image.fromarray(out, 'RGBA').save(f'{OUT}/{kind}-fg.webp', quality=90, method=6)
        # where the cut-out sits, in metres on the wall plane: left, top, width, height
        k = px / F
        print(kind, dict(x=round(x0 / k - F / 2, 4), y=round(CY + F / 2 - (top + y0) / k, 4), w=round((x1 - x0) / k, 4), h=round((y1 - y0) / k, 4)), out.shape)
