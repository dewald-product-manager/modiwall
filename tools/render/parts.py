"""The moulded parts as the site carries them (src/static/img/system/parts.bin, written by tools/cad.py), read back for
the tracer: positions in metres, y up and z out of the wall, normals, triangles. No STL or STEP needed."""
import gzip, os, sys
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import mesh  # how it is packed

BIN = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'static', 'img', 'system', 'parts.bin')


def load():
    b = gzip.decompress(open(BIN, 'rb').read()); at = 0; out = {}
    for name in ('panel', 'grid', 'vessel'):
        p, o, _, f, at = mesh.read(b, at)                                       # the baked shade is left: the tracer makes its own
        p, o = p / 1000, o / 127
        z = 1 - np.abs(o).sum(1); x, y = o[:, 0].copy(), o[:, 1].copy(); m = z < 0
        x[m], y[m] = (1 - np.abs(o[m, 1])) * np.sign(o[m, 0]), (1 - np.abs(o[m, 0])) * np.sign(o[m, 1])
        N = np.stack([x, y, z], 1); N /= np.linalg.norm(N, axis=1, keepdims=True)
        out[name] = (p, f, N)
    return out


if __name__ == '__main__':
    for k, (p, f, N) in load().items(): print(k, len(p), len(f), p.min(0).round(4), p.max(0).round(4))
