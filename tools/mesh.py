"""How the moulded parts are packed for the web (img/system/parts.bin): written by cad.py, read back by render/parts.py,
and by the page itself (moulded() in src/js/system.js, which must be changed with this).

The triangles are put in an order where each one nearly always shares an edge with one just drawn. One byte then says
which of the last fifteen edges it stands on and which corner completes it: a new one, one of the last fourteen, or one
from further back. The corners follow in the order they are first used, each as a small step from the one it grew from.
It is the idea of the usual mesh codecs, kept short enough to read in the page without a library; gzip does the rest.

A part:  u32 corners, u32 triangles, u32 bytes of corners from further back
         i16 x, y, z  (tenths of a millimetre)    i8 n1, n2  (the normal, folded)    i8 shade (0 to 63)
         u8 a code to each triangle               u8 corners from further back, as steps
Every column is padded to four bytes. A code is edge << 4 | corner, where corner 0 is new, 1 to 14 the last ones used and
15 one from further back; 0xF0 | bits is a triangle that stands on nothing, the bits saying which of its corners are new."""
import numpy as np

EDGES, CORNERS = 15, 14
UNITS = 10  # to the millimetre
SHADES = 63


def order(F):
    F = [tuple(int(x) for x in f) for f in F]
    where = {}
    for t, (a, b, c) in enumerate(F):
        for e in ((a, b), (b, c), (c, a)):
            where.setdefault(e, []).append(t)
    n = len(F)
    done = bytearray(n)
    new, back = {}, []          # where each old corner went; the corner each new one grew from
    edges, recent = [], []      # newest first
    codes, far = bytearray(), []
    after = 0

    def use(c, root):
        """0 new, 1 to 14 used lately, 15 further back"""
        if c in new and c in recent:
            return recent.index(c) + 1
        v = 15
        if c not in new:
            new[c] = len(new)
            back.append(root)
            v = 0
        recent.insert(0, c)
        del recent[CORNERS:]
        if v:
            far.append(new[c])
        return v

    for _ in range(n):
        best = None
        for k, (a, b) in enumerate(edges):  # one that closes on corners just used first, then any that grows
            for t in where.get((a, b), ()):
                if not done[t]:
                    f = F[t]
                    c = f[(f.index(a) + 2) % 3]
                    s = k + (1.5 if c not in new else 0 if c in recent else 9)
                    if best is None or s < best[0]:
                        best = s, k, t, a, b, c
        if best:
            _, k, t, a, b, c = best
            codes.append(k << 4 | use(c, new[a]))
            edges[:0] = [(a, c), (c, b)]
        else:
            while done[after]:
                after += 1
            t = after
            a, b, c = F[t]
            bits = 0
            for j, x in enumerate((a, b, c)):
                if x not in new:
                    bits |= 1 << j
                    use(x, new[a] if j else len(new) - 1)
                else:
                    far.append(new[x])
                    recent.insert(0, x)
                    del recent[CORNERS:]
            codes.append(0xF0 | bits)
            edges[:0] = [(a, c), (c, b), (b, a)]
        del edges[EDGES:]
        done[t] = 1
    at = np.empty(len(new), int)
    for k, v in new.items():
        at[v] = k
    return bytes(codes), far, at, np.array(back)


def part(P, N, S, F):
    """corners in millimetres, normals folded to a byte each (n, 2), shade 0 to 1, triangles"""
    Q = np.rint(P * UNITS).astype(np.int64)
    A = Q[F]
    F = F[np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) > 0]
    codes, far, at, back = order(F)
    d = np.diff(np.array(far, np.int64), prepend=0)
    d = np.where(d < 0, -2 * d - 1, 2 * d)
    steps = bytearray()
    for x in d.tolist():
        while x > 127:
            steps.append(x & 127 | 128)
            x >>= 7
        steps.append(x)
    grew = lambda c, kind: (c - np.where(back < 0, 0, c[np.maximum(back, 0)])).astype(kind).tobytes()
    pad = lambda b: b + b'\0' * (-len(b) % 4)
    out = [np.array([len(at), len(codes), len(steps)], '<u4').tobytes()]
    out += [pad(grew(Q[at, k], '<i2')) for k in range(3)] + [pad(grew(np.asarray(N)[at, k].astype(np.int64), 'i1')) for k in range(2)]
    out += [pad(grew(np.rint(np.clip(S[at], 0, 1) * SHADES).astype(np.int64), 'i1')), pad(codes), pad(bytes(steps))]
    return b''.join(out)


def read(b, at):
    """a part back again: (corners in millimetres, folded normals, shade, triangles, where the next thing starts)"""
    n, nt, nf = (int(v) for v in np.frombuffer(b, '<u4', 3, at))
    at += 12

    def column(kind, count):
        nonlocal at
        a = np.frombuffer(b, kind, count, at)
        at += (a.nbytes + 3) & ~3
        return a
    raw = [column('<i2', n) for _ in range(3)] + [column('i1', n) for _ in range(3)]
    codes, steps = column('u1', nt).tolist(), column('u1', nf).tolist()
    edges, recent, T, back = [], [], [], []
    last = p = 0
    for k in codes:
        def far():
            nonlocal last, p
            x = s = 0
            while True:
                y = steps[p]; p += 1
                x |= (y & 127) << s; s += 7
                if y < 128:
                    break
            last += -(x + 1 >> 1) if x & 1 else x >> 1
            return last
        if k < 0xF0:
            a, b_ = edges[k >> 4]
            v = k & 15
            if not v:
                c = len(back); back.append(a)
            else:
                c = recent[v - 1] if v < 15 else far()
            if v in (0, 15):
                recent.insert(0, c)
            edges[:0] = [(a, c), (c, b_)]
            T.append((a, b_, c))
        else:
            t = []
            for j in range(3):
                if k >> j & 1:
                    t.append(len(back)); back.append(t[0] if j else len(back) - 1)
                else:
                    t.append(far())
                recent.insert(0, t[j])
            a, b_, c = t
            edges[:0] = [(a, c), (c, b_), (b_, a)]
            T.append(tuple(t))
        del edges[EDGES:], recent[CORNERS:]
    full = []
    for c in raw:
        c = c.astype(np.int64)
        top = 65536 if c is not None and len(full) < 3 else 256
        for i in range(1, n):
            c[i] = (c[i] + c[back[i]] + top // 2) % top - top // 2
        full.append(c)
    return np.stack(full[:3], 1) / UNITS, np.stack(full[3:5], 1), full[5] / SHADES, np.array(T), at
