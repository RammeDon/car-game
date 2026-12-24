"""
Car bodies. x to the car's left, y up, z towards the nose.

A `Tub` is a band that runs from the middle of the nose round the corner, along the side and round to the middle of the tail, with rounded
corners, and a deck over it. Its rows say at every height how far the side, the nose and the tail stand back. The lower body, the
greenhouse, the box of a van and the hood of a tractor are all tubs. Windows and wheel arches are cut out by distance functions; lamps,
seams and trims are laid onto the finished body by looking at it from outside (`Body.put`, `Body.line`).
"""
import math
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from kit import *
from contextlib import contextmanager

FLIP = vec(-1, 1, 1)
def mirror(P): return (P * FLIP)[:, ::-1]
HALF = [0]
def both(P): return np.concatenate([P, mirror(P)]) if not HALF[0] else P if HALF[0] > 0 else mirror(P)
@contextmanager
def half(T, side):
    """Inside of this only the left (1) or the right (-1) half of a car is made: for a door that stands open on one side."""
    HALF[0] = side; yield; HALF[0] = 0
def tri(q):
    """Quads (n, 4, k) to triangles."""
    q = np.asarray(q, float); return q[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3, q.shape[-1])
def grid(X): X = np.asarray(X, float); return tri(np.stack([X[:-1, :-1], X[1:, :-1], X[1:, 1:], X[:-1, 1:]], 2).reshape(-1, 4, X.shape[-1]))
def within(poly, p):
    """Which points lie in a closed outline."""
    v, hit = np.asarray(poly, float), np.zeros(len(p), bool)
    for a, b in zip(v, np.roll(v, -1, 0)): c = (a[1] > p[:, 1]) != (b[1] > p[:, 1]); hit ^= c & (p[:, 0] < (b[0] - a[0]) * (p[:, 1] - a[1]) / (b[1] - a[1] + 1e-15) + a[0])
    return hit
def inset(poly, d):
    """A convex outline, every side moved inwards by d."""
    v = np.asarray(poly, float); v = v if .5 * np.sum(v[:, 0] * np.roll(v[:, 1], -1) - np.roll(v[:, 0], -1) * v[:, 1]) > 0 else v[::-1]; e = unit(np.roll(v, -1, 0) - v); off = v + np.stack([-e[:, 1], e[:, 0]], 1) * d; out = []
    for i in range(len(v)): M = np.array([e[i - 1], -e[i]]).T; out.append(off[i] if abs(np.linalg.det(M)) < 1e-6 else off[i - 1] + e[i - 1] * np.linalg.solve(M, off[i] - off[i - 1])[0])
    return np.array(out)
def triangulate(points, edges, outlines):
    """Fills the plane between points, edges and closed outlines with triangles that keep to all of them."""
    V, E = [tuple(p) for p in points], [tuple(e) for e in edges]
    for o in outlines: n = len(V); V += [tuple(p) for p in o]; E += [(n + i, n + (i + 1) % len(o)) for i in range(len(o))]
    v, _, f, *_ = delaunay_2d_cdt([Vector((float(x), float(y))) for x, y in V], E, [], 0, 1e-5, False); v, f = np.array([(q.x, q.y) for q in v]), np.array(f); t = v[f]; area = (t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0]); f[area < 0] = f[area < 0][:, ::-1]; return v, f[np.abs(area) > 1e-9]
def border(f):
    """The edges of a set of triangles that belong to one of them only."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); _, i, c = np.unique(np.sort(e, 1), axis=0, return_index=True, return_counts=True); return e[i[c == 1]]

class Tub:
    def __init__(s, W, nose, tail, rows, rf=.16, rr=.14, bf=.06, br=.03, xs=(0, .5, 1), zs=(), nc=3, middle=0.0, taper=(0, 0), lift=None, crown=.03):
        """`W`: half width, `nose`, `tail`: z. `rows`: (height, side, nose, tail) set back. `rf`, `rr`: corner radius, `bf`, `br`: bow of nose and tail, `xs`: columns over the nose from the middle (0) to the corner (1), `zs`: columns along the side.
        `middle`: columns before it lean with the nose, those behind it with the tail. `taper`: how much narrower nose and tail are. `lift`: bends the heights, (y, z) -> y."""
        s.W, s.nose, s.tail, s.rows, s.rf, s.rr, s.bf, s.br, s.xs, s.zs, s.nc, s.middle, s.taper, s.crown = W, nose, tail, [tuple(r) for r in rows], rf, rr, bf, br, np.array(xs, float), None, nc, middle, taper, crown
        xm = 1 - rf / W; a_, b_ = s.ends = nose - bf * xm ** 2 - rf, tail + br * (1 - rr / W) ** 2 + rr   # where the corners end and the sides begin
        assert max(r[2] for r in rows) < a_ - middle and max(r[3] for r in rows) < middle - b_, 'a row is set back beyond the middle: the band would fold over'
        s.zs = np.array([a_] + sorted([z for z in zs if b_ + .03 < z < a_ - .03], reverse=True) + [b_]); s.zs_ = tuple(zs); s.lift = lift or (lambda y, z: y); a = np.arange(1, nc) / nc * math.pi / 2; s.ang = a; m = len(s.xs); s.nf, s.ns = m + nc - 1, len(s.zs); s.P = np.array([s.ring(r) for r in range(len(rows))]).transpose(1, 0, 2)   # columns, rows, xyz
        w = s.P[:, int(np.argmin([sum(r[1:]) for r in s.rows]))]; s.A = np.r_[0, np.cumsum(np.maximum(np.linalg.norm(np.diff(w[:, [0, 2]], axis=0), axis=1), .002))]; s.Y = np.array([r[0] for r in s.rows], float)
    def simple(s, rows, zs=()):
        """The same band with fewer rows and columns, for what is seen only through glass."""
        t = Tub(s.W, s.nose, s.tail, [s.rows[i] for i in rows], s.rf, s.rr, s.bf, s.br, (0, 1), zs, 2, s.middle, s.taper, s.lift, s.crown); key = lambda u: u.A[[0, len(u.xs) - 1, u.nf, u.nf + u.ns - 1, len(u.A) - len(u.xs), len(u.A) - 1]]; t.same = lambda o: [(float(np.interp(a, key(s), key(t))), y) for a, y in o]; return t
    def narrow(s, z): f, t = s.taper; c = s.middle; return f * max(0, (z - c) / (s.nose - c)) ** 2.2 + t * max(0, (c - z) / (c - s.tail)) ** 2.2
    def at(s, y): r = np.array(s.rows, float); return [np.interp(y, r[:, 0], r[:, k]) for k in (1, 2, 3)]
    def ring(s, k):
        y, dS, dF, dR = s.rows[k]; out, base = [], []
        def add(x, z, bx, bz): out.append((x, s.lift(y, z), z)); base.append((bx, bz))
        for sg, end, d, r, bow, tap in ((1, s.nose, dF, s.rf, s.bf, s.taper[0]), (-1, s.tail, dR, s.rr, s.br, s.taper[1])):
            E = end - sg * d; W = s.W - dS - tap; xm = W - r; part = []
            for t in s.xs: part.append((t * xm, E - sg * bow * (t * xm / s.W) ** 2, t * (s.W - tap - r), end))
            z0 = E - sg * bow * (xm / s.W) ** 2
            for a in s.ang: part.append((xm + r * math.sin(a), z0 - sg * r * (1 - math.cos(a)), s.W, end - sg * r * (1 - math.cos(a)) * .5))
            if sg > 0: [add(*p) for p in part]
            else: back = part
            if sg > 0:
                for z in s.zs: f, t = np.clip((z - s.middle) / (s.ends[0] - s.middle), 0, 1), np.clip((s.middle - z) / (s.middle - s.ends[1]), 0, 1); add(s.W - dS - s.narrow(z), z - dF * f + dR * t, s.W, z)
        [add(*p) for p in back[::-1]]; s.base = base; return out
    # The band as a plane: `a` runs from the middle of the nose round to the middle of the tail, y is the height
    def side(s, poly, fine=False):
        """An outline in (z, y) as one sees it on the finished side. `fine`: with a corner at every row, for tall edges that have to be straight."""
        out = []
        if fine: poly = [p for a, b in zip(poly, [*poly[1:], poly[0]]) for p in [a] + [(a[0] + (b[0] - a[0]) * t, y) for t, y in sorted(((y - a[1]) / (b[1] - a[1]), y) for y in s.Y if min(a[1], b[1]) + .02 < y < max(a[1], b[1]) - .02)]]
        for z, y in poly:
            dS, dF, dR = s.at(y); m = s.middle; z = (z - m) / (1 - dF / (s.ends[0] - m)) + m if z > m else m - (m - z) / (1 - dR / (m - s.ends[1])); j = np.searchsorted(-s.zs, -z).clip(1, s.ns - 1); u = (s.zs[j - 1] - z) / (s.zs[j - 1] - s.zs[j]); out.append((s.A[s.nf + j - 1] * (1 - u) + s.A[s.nf + j] * u, y))
        return out
    def rows_at(s, a): i = int(np.clip(np.searchsorted(s.A, a), 0, len(s.A) - 1)); return [s.lift(y, s.P[i, k, 2]) for k, y in enumerate(s.Y)]
    def front(s, poly): return [(a, float(np.interp(y, s.rows_at(abs(a)), s.Y))) for a, y in poly]
    def back(s, poly):
        """An outline on the tail or, with `front`, on the nose. The first number is the way from the middle, measured along the skin and round the corner."""
        return [(s.A[-1] - a, float(np.interp(y, s.rows_at(s.A[-1] - abs(a)), s.Y))) for a, y in poly]
    def point(s, q):
        i, j = np.clip(np.searchsorted(s.A, q[:, 0], 'right') - 1, 0, len(s.A) - 2), np.clip(np.searchsorted(s.Y, q[:, 1], 'right') - 1, 0, len(s.Y) - 2); t, u = ((q[:, 0] - s.A[i]) / (s.A[i + 1] - s.A[i]))[:, None], ((q[:, 1] - s.Y[j]) / (s.Y[j + 1] - s.Y[j]))[:, None]; P = s.P; return (P[i, j] * (1 - t) + P[i + 1, j] * t) * (1 - u) + (P[i, j + 1] * (1 - t) + P[i + 1, j + 1] * t) * u
    def skin(s, cuts={}, keep=None):
        """The band as triangles, cut along outlines given in its plane. Returns {name: (triangles, border as segments)}, what lies in none of them as 'skin'. The first that fits counts."""
        hi = (s.A[-1], s.Y[-1]); A, Y = np.meshgrid(s.A, s.Y, indexing='ij'); n, m = A.shape; k = np.arange(n * m).reshape(n, m); E = np.concatenate([np.stack([k[:-1].ravel(), k[1:].ravel()], 1), np.stack([k[:, :-1].ravel(), k[:, 1:].ravel()], 1)]); C = {}
        for name, o in cuts.items():
            o = [tuple(p) for p in np.asarray(o, float)]; o = o if .5 * sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(o, o[1:] + o[:1])) > 0 else o[::-1]
            for a, b in (((0, 9), (0, -9)), ((hi[0], -9), (hi[0], 9)), ((-9, s.Y[0]), (99, s.Y[0])), ((99, hi[1]), (-9, hi[1]))): o = cut(o, a, b)
            C[name] = o
        v, f = triangulate(np.stack([A.ravel(), Y.ravel()], 1), E, C.values()); c = v[f].mean(1); left = np.ones(len(f), bool); out = {}; P = s.point(v); mid = lambda e: (np.abs(v[e][..., 0]) < 1e-5).all(1) | (np.abs(v[e][..., 0] - hi[0]) < 1e-5).all(1)
        for name, o in C.items(): i = left & within(o, c); left &= ~i; e = border(f[i]) if i.any() else np.zeros((0, 2), int); e = e[~mid(e)] if len(e) else e; out[name] = (P[f[i]], P[e], v[f[i]])
        out['skin'] = (P[f[left]], None); return out
    def deck(s, crown=None, upto=None, frm=None):
        """The lid over the top row: a grid that follows the columns, with a fan in each rounded corner. `upto`: only forward of that z, `frm`: only behind it."""
        crown = s.crown if crown is None else crown; R = s.P[:, -1]; m = len(s.xs); xs, zs = R[:m, 0], R[s.nf:s.nf + s.ns, 2]; side = R[s.nf:s.nf + s.ns]; ytop = lambda z: s.lift(s.rows[-1][0], z); n = s.ns; out = []; soft = np.ones(n); d_ = np.abs(side[:, 2] - R[0, 2]), np.abs(side[:, 2] - R[-1, 2]); soft = (1 - np.exp(-d_[0] / .30) if upto is not None or frm is None else soft) * (1 - np.exp(-d_[1] / .30) if frm is not None or upto is None else soft)
        g = np.array([[(x * side[j, 0] / (side[0, 0] + 1e-9) if side[0, 0] else x, side[j, 1] + crown * soft[j] * (1 - (x / max(side[j, 0], .01)) ** 2), side[j, 2]) for j in range(n)] for x in xs]); use = [j for j in range(n) if (upto is None or side[j, 2] >= upto - 1e-6) and (frm is None or side[j, 2] <= frm + 1e-6)]
        a, b = use[0], use[-1]; edge = np.concatenate([g, side[None]], 0)[:, a:b + 1]; out.append(grid(edge))
        for sg, on, j, ring, arc in ((1, upto is not None or frm is None, 0, R[:m], R[m - 1:s.nf + 1]), (-1, frm is not None or upto is None, n - 1, R[::-1][:m], R[::-1][m - 1:s.nf + 1])):
            if not on: continue
            q = np.stack([ring, g[:, j]], 1); out.append(grid(q if sg > 0 else q[:, ::-1])); c = np.repeat(g[-1, j][None], len(arc) - 1, 0); f = np.stack([c, arc[:-1], arc[1:]], 1); out.append(f if sg > 0 else f[:, ::-1])
        out = np.concatenate(out); n_ = np.cross(out[:, 1] - out[:, 0], out[:, 2] - out[:, 0]); bad = n_[:, 1] < 0; out[bad] = out[bad][:, ::-1]; return out

def thin(p, tol, far):
    """Which points of a line in space are needed to stay within `tol` of it, none further apart than `far`."""
    keep = {0, len(p) - 1}; todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        e = p[b] - p[a]; l = np.linalg.norm(e); q = p[a + 1:b] - p[a]; d = np.linalg.norm(q - np.outer(q @ e, e) / max(l * l, 1e-12), axis=1); m = int(d.argmax())
        if d[m] > tol or l > far: m = m if d[m] > tol else (b - a) // 2 - 1; keep.add(a + 1 + m); todo += [(a, a + 1 + m), (a + 1 + m, b)]
    return sorted(keep)
class Body:
    """Collects the skin of a car and lays parts onto it."""
    def __init__(s, T, dust=0.0): s.T, s.skin, s.tree, s.dust = T, [], None, dust; T.body = s
    def uv(s, P):
        """Paint: the texture runs along the car, its height is the height above the ground, so that dirt lies low."""
        R = Reg('paint'); return R.uv(P[..., 2] * .9 + P[..., 0] * .8 + 3, P[..., 1] - s.dust)
    def paint(s, P, key=None, two=True, smooth=34, show=True):
        """Adds skin. `key` None: car paint in the colour of the copy; otherwise a region of the atlas."""
        P = both(P) if two else P
        if key is None: s.T.add('tint', P, s.uv(P), None, smooth)
        else: s.T.add('things', P, plan_uv(key, P), None, smooth)
        if show: s.skin.append(P); s.tree = None
        return P
    def cast(s, o, d):
        if s.tree is None: P = np.concatenate(s.skin).reshape(-1, 3); s.tree = BVHTree.FromPolygons(P.tolist(), [(i, i + 1, i + 2) for i in range(0, len(P), 3)])
        q, n, _, _ = s.tree.ray_cast(Vector(o), Vector(d)); return (None, None) if q is None else (np.array(q), np.array(n) * (1 if np.dot(n, d) < 0 else -1))
    VIEW = dict(side=((0, 1), 0, -1), left=((0, 1), 0, -1), right=((0, 1), 0, 1), front=((1, 2), 2, -1), back=((1, 2), 2, 1), top=((0, 2), 1, -1))
    def drop(s, view, p, off=0.0, frame=None):
        """Points of a picture plane to the skin. Planes: side (z, y), front and back (x, y), top (x, z)."""
        p = np.asarray(p, float).reshape(-1, 2); out, nor = [], []
        for a, b in p:
            o, d = {'side': ((3, b, a), (-1, 0, 0)), 'right': ((-3, b, a), (1, 0, 0)), 'front': ((a, b, 6), (0, 0, -1)), 'back': ((a, b, -6), (0, 0, 1)), 'top': ((a, 5, b), (0, -1, 0))}[view]; q, n = s.cast(o, d)
            if q is None: q, n = (out[-1], nor[-1]) if out else (np.array(o, float) + 5 * np.array(d), -np.array(d, float))
            out.append(q); nor.append(n)
        q, n = np.array(out), np.array(nor); return q + n * off, n
    def line(s, view, pts, w=.006, key='ink', off=.0022, step=.03, two=True, closed=False, r=0, height=0.0):
        """A seam or a trim: a strip of width w along a line drawn on the skin. `height` > 0 gives it sides."""
        if s.T.far and w < .06: return
        p = np.asarray(rounded(pts, r, 3) if r else pts, float); p = np.vstack([p, p[:1]]) if closed else p; q = [p[0]]
        for a, b in zip(p, p[1:]): k = max(1, math.ceil(np.linalg.norm(b - a) / (step if not s.T.far else .8))); q += [a + (b - a) * i / k for i in range(1, k + 1)]
        q = np.array(q); d = np.gradient(q, axis=0)
        if closed: d[0] = d[-1] = q[1] - q[-2]
        d = unit(d); n = np.stack([-d[:, 1], d[:, 0]], 1); M, N = s.drop(view, q, 0); k = thin(M, .0008 if not s.T.far else .01, .5); M, N = M[k], N[k]; D = unit(np.gradient(M, axis=0) if not closed else np.vstack([[M[1] - M[-2]], np.gradient(M, axis=0)[1:-1], [M[1] - M[-2]]])); side = unit(np.cross(N, D)); L = M + side * w / 2 + N * (off + height); K = M - side * w / 2 + N * (off + height); rows = [K, L] if not height else [K - N * (height + off), K, L, L - N * (height + off)]
        P = grid(np.array(rows)); g = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); f = P if (g @ N.mean(0)).sum() > 0 else P[:, ::-1]; f = both(f) if two else f
        if key is None: s.T.add('tint', f, s.uv(f), None, 30)
        else: s.T.add('things', f, plan_uv(key, f), None, 30)
    def put(s, view, key, outline, off=.004, n=(4, 3), two=True, rim='ink', mat='things', back=0.02, colour=None, whole=True, r=0, flip=False, edge=.0):
        """A lamp, a grille, a plate: a piece laid over the skin, cut to an outline, its texture shown whole over the box round it. `rim`: what its edge is made of."""
        T = s.T; o = np.asarray(rounded(outline, r, T.n(3, 1)) if r else outline, float); o = o if .5 * np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]) > 0 else o[::-1]; lo, hi = o.min(0), o.max(0); n = (1, 1) if T.far else n
        g = np.stack(np.meshgrid(np.linspace(lo[0], hi[0], n[0] + 1)[1:-1], np.linspace(lo[1], hi[1], n[1] + 1)[1:-1], indexing='ij'), -1).reshape(-1, 2); g = g[within(o, g)] if len(g) else g; fine = [o[i] + (o[(i + 1) % len(o)] - o[i]) * t for i in range(len(o)) for t in np.linspace(0, 1, max(1, round(np.linalg.norm(o[(i + 1) % len(o)] - o[i]) / max((hi - lo) / n))) + 1)[:-1]]; v, f = triangulate(g, [], [fine]); f = f[within(fine, v[f].mean(1))]; M, N = s.drop(view, v, off)
        uv = (v - lo) / (hi - lo); u = 1 - uv[:, 0] if (view in ('back', 'side')) != flip else uv[:, 0]; U = Reg(key).full(u, uv[:, 1]) if key else np.stack([u, 1 - uv[:, 1]], -1); P, U = M[f], U[f]; bad = (np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]) * N[f][:, 0]).sum(1) < 0; P[bad], U[bad] = P[bad][:, ::-1], U[bad][:, ::-1]; T.add(mat, P, U, None, 40, colour)
        if two: T.add(mat, mirror(P), U[:, ::-1], None, 40, colour)
        if rim and not s.T.far:
            i = border(f); a, b, na, nb = M[i[:, 0]], M[i[:, 1]], N[i[:, 0]], N[i[:, 1]]; w = np.stack([a, b, b - nb * (off + back), a - na * (off + back)], 1); c = M.mean(0); m = np.cross(w[:, 1] - w[:, 0], w[:, 3] - w[:, 0]); f = ((w.mean(1) - c) * m).sum(1) < 0; w[f] = w[f][:, ::-1]; w = tri(w); w = both(w) if two else w; s.T.add('things', w, plan_uv(rim, w), None, 30)
def plan_uv(key, P):
    """Texture coordinates from the place in space, by the side each triangle faces."""
    R = Reg(key); n = np.abs(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])); k = n.argmax(1)[:, None]; a = np.where(k == 2, P[..., 0], P[..., 2]); b = np.where(k == 1, P[..., 0], P[..., 1])
    if R.strip: return R.uv(a + 4, np.abs((b / R.mh + 40) % 2 - 1) * R.mh)
    lo = np.array([a.min(), b.min()]); w = max(np.ptp(a), np.ptp(b), 1e-3); m = min(R.mw, R.mh); k_ = .8 * min(1, m / w); return R.uv((a - lo[0]) * k_ + .1 * m, (b - lo[1]) * k_ + .1 * m)

def facing(w, c):
    """Quads turned so that they look at the point c."""
    m = np.cross(w[:, 1] - w[:, 0], w[:, 3] - w[:, 0]); bad = ((c - w.mean(1)) * m).sum(1) < 0; w[bad] = w[bad][:, ::-1]; return w
def panes(T, tub, windows, depth=.010, seal=.016, key='ink', mat='glass', extra={}):
    """Cuts windows into a band and fills them: a rubber seal, then the pane. `windows`: outlines (convex, in the plane of the band) with a corner radius. Returns the skin and what `extra` cut out."""
    cuts = {}; T.glazing = windows
    for i, (o, r, *q) in enumerate(windows):
        if T.far: cuts[f'g{i}'] = np.asarray(o, float); continue
        d = q[0] if q else seal; k = 2 if r > .045 else 1; cuts[f'g{i}'] = rounded(inset(o, d), max(r - d, .004), k); cuts[f's{i}'] = rounded(inset(o, 0), r, k)
    R = tub.skin({**cuts, **extra})
    for i, w in enumerate(windows):
        g = R[f'g{i}'][0]; n = unit(np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]).sum(0)) * (0 if T.far else depth); m = w[3] if len(w) > 3 else mat; q = both(g - n); T.body.skin.append(q); T.body.tree = None; T.add(m, q, np.zeros((*q.shape[:2], 2)) if m == 'glass' else plan_uv(m if m in atlas.REGIONS else 'white', q), None, 60) if m == 'glass' else T.add('things', q, plan_uv(m, q), None, 40)
        if T.far: continue
        p = R[f's{i}'][0]; p2 = both(p - n); T.add('things', p2, plan_uv(key, p2), None, 40); e = border_of(np.concatenate([g, p])); e = e[~(np.abs(e[..., 0]) < 1e-4).all(1)]; w_ = facing(np.stack([e[:, 0], e[:, 1], e[:, 1] - n, e[:, 0] - n], 1), g.reshape(-1, 3).mean(0)); w_ = both(tri(w_)); T.add('things', w_, plan_uv(key, w_), None, 20)
    return (R['skin'][0], *[(*R[k], C) for k, C in extra.items()])
def inlay(T, B, piece, key, off=.008, rim='ink', centre=False, back=.02, smooth=40, tail=False, mat='things', colour=None):
    """A lamp, a grille, a bumper: a piece that was cut out of the skin, moved outwards, its texture shown whole over the box round its outline. `centre`: it reaches over the middle of the car. `tail`: it sits behind."""
    P, _, v, o = piece
    if not len(P): return
    o = np.asarray(o, float); lo, hi = o.min(0), o.max(0); top = max(abs(lo[0]), abs(hi[0])); u, w = (v[..., 0] - lo[0]) / (hi[0] - lo[0]), (v[..., 1] - lo[1]) / (hi[1] - lo[1]); n = normals(P, np.full(len(P), .2), np.full(P.shape, np.nan)); P = P + n * off
    if centre: u = (v[..., 0] - (lo[0] + hi[0]) / 2) / (hi[0] - lo[0]) + .5
    R_ = Reg(key); full = not (R_.strip or R_.flat); U = R_.full(u, w) if full else plan_uv(key, P) if key else None
    for sg in (1, -1):
        if HALF[0] == -sg: continue
        q = P if sg > 0 else mirror(P); t = U if not full else R_.full(u if sg > 0 or not centre else 1 - u, w); t = t if sg > 0 else (t[:, ::-1] if full else plan_uv(key, q)); T.add(mat, q, t, None, smooth, colour)
    if rim and not T.far: e, m = border_of(P), None; k = ~(np.abs(e[..., 0]) < 1e-4).all(1); e = e[k]; d = unit(n.reshape(-1, 3).mean(0)) * (off + back); r = both(tri(np.stack([e[:, 1], e[:, 0], e[:, 0] - d, e[:, 1] - d], 1))); T.add('things', r, plan_uv(rim, r), None, 30)
def lining(T, tub, windows, key='lining', deck=True, by=.032):
    """The inside of a band with the same windows left open: what one sees of roof and pillars through the glass on the other side."""
    if T.far: return
    R = tub.skin({f'g{i}': tub.same(o) for i, (o, *_) in enumerate(windows)}); P = both(np.concatenate([R['skin'][0]] + ([tub.deck()] if deck else []))); lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); c = np.clip(P, [-.05, (lo[1] + hi[1]) / 2, lo[2] + .6], [.05, (lo[1] + hi[1]) / 2, max(lo[2] + .6, hi[2] - 1.0)]); q = (P - unit(P - c) * by * 1.3)[:, ::-1]; T.add('things', q, plan_uv(key, q), None, 40); T.single.add(('things', len(T.parts['things']) - 1))   # where it pokes through the roof nobody should see it
def border_of(P):
    """The open edges of loose triangles, as segments."""
    k = np.unique(np.round(P.reshape(-1, 3), 5), axis=0, return_inverse=True)[1].reshape(-1, 3); e = np.concatenate([k[:, [0, 1]], k[:, [1, 2]], k[:, [2, 0]]]); q = np.concatenate([P[:, [0, 1]], P[:, [1, 2]], P[:, [2, 0]]]); _, i, c = np.unique(np.sort(e, 1), axis=0, return_index=True, return_counts=True); return q[i[c == 1]]
def arc(z, y, r, n=10, low=-.1, square=0.0):
    """The outline of a wheel arch: a half circle that goes on straight down. `square`: how much its top is flattened."""
    a = np.linspace(0, math.pi, n + 1); return [(z + r, low)] + [(z + math.cos(t) * r, min(y + math.sin(t) * r, y + r * (1 - square))) for t in a] + [(z - r, low)]
def wells(T, cut_, spots, r, deep=.28, y=None, floor=.2):
    """Folds the edges of the wheel arches inwards and lines the wells. `cut_`: what `skin` gave for each of them."""
    if T.far: return
    for (z, yc), (p, e, *_) in zip(spots, cut_):
        if not len(p): continue
        e = e[~(e[..., 1] < floor + .012).all(1)]; x = p[..., 0].max(); w = np.stack([e[:, 0], e[:, 1], e[:, 1] - vec(deep, 0, 0), e[:, 0] - vec(deep, 0, 0)], 1); w = facing(w, vec(x - deep / 2, yc - .1, z)); w = both(tri(w)); T.add('things', w, plan_uv('under', w), None, 40)
        a = np.linspace(-.35, math.pi + .35, T.n(9, 5)); q = np.c_[np.full(len(a), x - deep + .002), yc + np.sin(a) * (r + .03), z + np.cos(a) * (r + .03)]; t = np.stack([np.repeat(q[:1], len(a) - 2, 0), q[1:-1], q[2:]], 1); t = t if np.cross(t[0, 1] - t[0, 0], t[0, 2] - t[0, 0])[0] > 0 else t[:, ::-1]; t = both(t); T.add('things', t, plan_uv('under', t), None, 5)

# ---- Parts every car has ----
def wheel(T, x, z, r, w, face, rim=.62, n=18, steer=0, side=1, dish=.03, key='tyre'):
    """Tyre and wheel, outer side towards +x (side 1) or -x. `face`: region with the whole wheel, painted; `rim`: rim radius as a share of r."""
    n = T.n(n, 8); q = r * rim
    with T.at(x, r, z, yaw=(90 if side > 0 else -90) + steer):
        h = w / 2; k = r - q; prof = T.n([(q * .98, h * .72), (q + k * .35, h), (r - k * .20, h * .97), (r, h * .66), (r, -h * .66), (r - k * .3, -h)], [(0, h * .8), (r, h * .8), (r, -h * .8)]); a = np.linspace(0, TAU, n + 1); R = Reg(face); K = Reg(key); P = np.array([[(math.sin(t) * d, math.cos(t) * d, zz) for d, zz in prof] for t in a])
        cut_ = T.n(3, 1); half = P[:, :cut_ + 1]; U = R.full(.5 + half[..., 0] / (2 * r) * .985, .5 + half[..., 1] / (2 * r) * .985); T.sheet_raw('things', half, U, None, 50, flip=False); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(prof[cut_:]), axis=0), axis=1))]; t = P[:, cut_:]; T.sheet_raw('things', t, K.uv(np.repeat((a * r)[:, None], t.shape[1], 1), np.interp(L, [0, L[1] if len(L) > 1 else 1, 9], [0, K.mh, K.mh])[None] + 0 * t[..., 0]), None, 50, flip=False)
        if T.far: return
        rings = [(q * .985, h * .72), (q * .90, h * .62 - dish), (q * .32, h * .72 - dish * .4), (0, h * .74 - dish * .4)]; F = np.array([[(math.sin(t) * d, math.cos(t) * d, zz) for d, zz in rings] for t in a]); T.sheet_raw('things', F, R.full(.5 + F[..., 0] / (2 * r) * .985, .5 + F[..., 1] / (2 * r) * .985), None, 50, flip=True)
def seat(T, x, y, z, key='seat', w=.50, back=.62, lean=14, head=True):
    """A front seat: cushion, back, headrest."""
    if T.far: return
    with T.at(x, y, z):
        T.prism(key, rounded([(-.24, .0), (.26, .04), (.25, .17), (-.24, .12)], .04, 1), -w / 2, w / 2, .03, plane='zy')
        with T.at(0, .10, -.20, pitch=lean): T.prism(key, rounded([(-.07, 0), (.06, 0), (.055, back), (-.05, back)], .035, 1), -w / 2 + .01, w / 2 - .01, .03, plane='zy'); head and T.prism(key, rounded([(-.03, back + .05), (.05, back + .05), (.045, back + .22), (-.03, back + .21)], .03, 1), -.13, .13, .02, plane='zy')
def bench(T, y, z, w, key='seat', back=.58, lean=14):
    if T.far: return
    with T.at(0, y, z): T.prism(key, rounded([(-.24, 0), (.24, .02), (.25, .15), (-.24, .13)], .04, 1), -w / 2, w / 2, .03, plane='zy'); m = T.at(0, .10, -.20, pitch=lean); m.__enter__(); T.prism(key, rounded([(-.07, 0), (.05, 0), (.05, back), (-.05, back)], .035, 1), -w / 2, w / 2, .03, plane='zy'); m.__exit__(None, None, None)
def steering(T, x, y, z, r=.19, tilt=62, key='ink'):
    if T.far: return
    with T.at(x, y, z, pitch=90 - tilt, yaw=180): a = np.linspace(0, TAU, 13); T.tube(key, np.c_[np.sin(a) * r, np.cos(a) * r, 0 * a], .014, 4, closed=True); T.lathe(key, [(.06, 0), (.05, .02), (0, .03)], 6, axis='z'); [T.box(key, (sx * .04, sx * r), (-.018, .018), (.0, .012)) for sx in (-1, 1)]; T.box(key, (-.016, .016), (-r, -.04), (0, .012)); T.tube(key, [(0, 0, 0), (0, 0, -.35)], .025, 5)
def mirror_pair(T, x, y, z, w=.17, h=.11, key=None, arm=.05, body=None):
    """Door mirrors: a shell with the glass looking back."""
    for sg in (-1, 1):
        with T.at(sg * x, y, z, scale=(sg, 1, 1)):
            if T.far: T.box(key or 'ink', (arm, arm + w), (0, h), (-.04, .04), keep=True); continue
            P = rounded([(arm, 0), (arm + w, .012), (arm + w - .015, h), (arm + .012, h - .008)], .035, 2); m = 'tint' if key is None else 'things'
            if key is None: c = P.mean(0); rings = [np.c_[c + (P - c) * k, np.full(len(P), zz)] for k, zz in ((.62, .070), (.90, .048), (1, .005), (.99, -.036))]; R = np.array(rings)[:, list(range(len(P))) + [0]]; T.sheet_raw('tint', R, body.uv(T.world(R)), None, 75, flip=False); q = R[0][:-1]; f = np.array([[0, i, i + 1] for i in range(1, len(q) - 1)]); T.add('tint', q[f], body.uv(T.world(q[f])), None, 5)
            else: T.prism(key, P, -.035, .055, .022)
            T.prism('ink', P * 1.0, -.036, -.034, 0, ends='z', rim=False); c = P.mean(0); T.prism('mirror', c + (P - c) * .86, -.038, -.0365, 0, ends='z'); T.box('ink', (-.03, arm + .02), (.012, .050), (-.015, .025), .006)
def plate(T, x, y, z, region, back=False, w=.52, h=.11, tilt=0):
    """A number plate on its black holder."""
    with T.at(x, y, z, yaw=180 if back else 0, pitch=tilt): T.box('ink', (-w / 2 - .008, w / 2 + .008), (-h / 2 - .008, h / 2 + .008), (-.012, .004), skip='z', keep=not T.far); T.sign('things', (-w / 2, -h / 2, .0062), (1, 0, 0), (0, 1, 0), w, h, region)
def wiper(T, body, view, a, b, c):
    """Arm from a to b, blade through b towards c and as far to the other side."""
    if T.far: return
    p, n = body.drop(view, [a, b], .022); T.tube('ink', [p[0] - n[0] * .015, p[0], p[1]], .006, 4); d = np.asarray(c, float) - np.asarray(b, float); q = [np.asarray(b) - d * t for t in (1, .33, -.33, -1)]; m, _ = body.drop(view, q, .010); T.tube('ink', m, .006, 4)
def handles(T, body, spots, w=.16, h=.026, key='ink'):
    for z, y in spots: body.put('side', key, rect(z - w / 2, y - h / 2, z + w / 2, y + h / 2), off=.022, n=(1, 1), rim=key)
