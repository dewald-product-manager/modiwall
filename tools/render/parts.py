"""The moulded parts as the site carries them (src/static/img/system/parts.bin, written by tools/cad.py), read back for
the tracer: positions in metres, y up and z out of the wall, normals, triangles. No STL or STEP needed."""
import gzip, os
import numpy as np

BIN = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'static', 'img', 'system', 'parts.bin')


def load():
    b = gzip.decompress(open(BIN, 'rb').read()); at = 0; out = {}
    def column(t, n):
        nonlocal at
        n = int(n); a = np.frombuffer(b, t, n, at); at += (n * np.dtype(t).itemsize + 3) & ~3
        return np.cumsum(a.astype(np.int64)).astype(t).astype(np.int64)      # summed in the column's own width, as the page does
    for name in ('panel', 'grid', 'vessel'):
        n, ni = (int(v) for v in np.frombuffer(b, '<u4', 2, at)); at += 8
        p = np.stack([column('<i2', n) for _ in range(3)], 1) / 50 / 1000
        o = np.stack([column('i1', n) for _ in range(2)], 1).astype(float) / 127
        column('u1', n)                                                         # the baked shade: the tracer makes its own
        f = column('<u2', ni).reshape(-1, 3)
        z = 1 - np.abs(o).sum(1); x, y = o[:, 0].copy(), o[:, 1].copy(); m = z < 0
        x[m], y[m] = (1 - np.abs(o[m, 1])) * np.sign(o[m, 0]), (1 - np.abs(o[m, 0])) * np.sign(o[m, 1])
        N = np.stack([x, y, z], 1); N /= np.linalg.norm(N, axis=1, keepdims=True)
        out[name] = (p, f, N)
    return out


if __name__ == '__main__':
    for k, (p, f, N) in load().items(): print(k, len(p), len(f), p.min(0).round(4), p.max(0).round(4))
