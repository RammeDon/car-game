"""Geometry helpers for the car. Car axes: X forward, Y left, Z up, origin on the ground midway between the axles."""
import bpy, math, os
import numpy as np

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def bspline_basis(n, t):
    """Clamped-ended uniform cubic B-spline weights: (len(t), n). t in [0, n-1], end points interpolated by reflection."""
    W = np.zeros((len(t), n + 2)); i = np.clip(np.floor(t).astype(int), 0, n - 2); f = t - i
    b = np.stack([(1 - f) ** 3, 3 * f ** 3 - 6 * f ** 2 + 4, -3 * f ** 3 + 3 * f ** 2 + 3 * f + 1, f ** 3], 1) / 6
    for k in range(4): W[np.arange(len(t)), i + k] += b[:, k]
    out = W[:, 1:-1].copy(); out[:, 0] += 2 * W[:, 0]; out[:, 1] -= W[:, 0]; out[:, -1] += 2 * W[:, -1]; out[:, -2] -= W[:, -1]; return out

def surface(ctrl, tu, tv):
    """Tensor B-spline surface. ctrl (nu, nv, 3) -> points and unit normals on the grid tu x tv."""
    ctrl = np.asarray(ctrl, float); nu, nv = ctrl.shape[:2]; e = 1e-3
    ev = lambda a, b: np.einsum('ui,vj,ijk->uvk', bspline_basis(nu, np.clip(a, 0, nu - 1)), bspline_basis(nv, np.clip(b, 0, nv - 1)), ctrl)
    P = ev(tu, tv); du = ev(tu + e, tv) - ev(tu - e, tv); dv = ev(tu, tv + e) - ev(tu, tv - e); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
    return P, N

class Soup:
    """Triangle soup with normals and uv, so that surfaces can be cut by distance functions."""
    def __init__(s, P, N, U): s.P, s.N, s.U = np.asarray(P, float).reshape(-1, 3, 3), np.asarray(N, float).reshape(-1, 3, 3), np.asarray(U, float).reshape(-1, 3, 2)
    def __len__(s): return len(s.P)
    def __add__(s, o): return Soup(np.concatenate([s.P, o.P]), np.concatenate([s.N, o.N]), np.concatenate([s.U, o.U]))
    def split(s, f):
        """Cut along f = 0. Returns (inside f < 0, outside f >= 0)."""
        d = f(s.P.reshape(-1, 3), s.U.reshape(-1, 2)).reshape(-1, 3); d = np.where(np.abs(d) < 1e-7, 1e-7, d); neg = d < 0; c = neg.sum(1); A, B = [], []
        A.append((s.P[c == 3], s.N[c == 3], s.U[c == 3])); B.append((s.P[c == 0], s.N[c == 0], s.U[c == 0]))
        for want, one, two in ((1, A, B), (2, B, A)): # rotate so the odd vertex comes first
            m = c == want
            if not m.any(): continue
            P, N, U, D = s.P[m], s.N[m], s.U[m], d[m]; odd = np.argmax(neg[m] if want == 1 else ~neg[m], 1); r = np.arange(len(P)); idx = np.stack([odd, (odd + 1) % 3, (odd + 2) % 3], 1)
            P, N, U, D = P[r[:, None], idx], N[r[:, None], idx], U[r[:, None], idx], D[r[:, None], idx]
            t1 = (D[:, 0] / (D[:, 0] - D[:, 1]))[:, None]; t2 = (D[:, 0] / (D[:, 0] - D[:, 2]))[:, None]
            def cut(X): a = X[:, 0] + (X[:, 1] - X[:, 0]) * t1; b = X[:, 0] + (X[:, 2] - X[:, 0]) * t2; return np.stack([X[:, 0], a, b], 1), np.concatenate([np.stack([a, X[:, 1], X[:, 2]], 1), np.stack([a, X[:, 2], b], 1)])
            (p1, p2), (n1, n2), (u1, u2) = cut(P), cut(N), cut(U); one.append((p1, n1, u1)); two.append((p2, n2, u2))
        return tuple(Soup(*[np.concatenate(z) for z in zip(*q)]) for q in (A, B))
    def map(s, f): p, n = f(s.P.reshape(-1, 3), s.N.reshape(-1, 3)); return Soup(p, n, s.U)
    def offset(s, d): return Soup(s.P + s.N * d, s.N, s.U)
    def flip(s): return Soup(s.P[:, ::-1], -s.N[:, ::-1], s.U[:, ::-1])
    def mirror(s): m = np.array([1, -1, 1.0]); return Soup((s.P * m)[:, ::-1], (s.N * m)[:, ::-1], s.U[:, ::-1])
    def both(s): return s + s.mirror()
    def move(s, x=0, y=0, z=0): return Soup(s.P + np.array([x, y, z]), s.N, s.U)
    def scale(s, x, y=None, z=None):
        v = np.array([x, x if y is None else y, x if z is None else z], float); n = s.N / v; n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12; r = Soup(s.P * v, n, s.U); return r if np.prod(v) > 0 else Soup(r.P[:, ::-1], r.N[:, ::-1], r.U[:, ::-1])
    def rot(s, axis, deg):
        a = math.radians(deg); c, k = math.cos(a), math.sin(a); R = {'x': [[1, 0, 0], [0, c, -k], [0, k, c]], 'y': [[c, 0, k], [0, 1, 0], [-k, 0, c]], 'z': [[c, -k, 0], [k, c, 0], [0, 0, 1]]}[axis]; R = np.array(R); return Soup(s.P @ R.T, s.N @ R.T, s.U)
    def edges(s, tol=1e-5):
        """Boundary edges as (n, 2, 3) points with (n, 2, 3) normals, oriented like the faces."""
        key = np.round(s.P.reshape(-1, 3) / tol).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); f = inv.reshape(-1, 3)
        e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); P = np.concatenate([s.P[:, [0, 1]], s.P[:, [1, 2]], s.P[:, [2, 0]]]); N = np.concatenate([s.N[:, [0, 1]], s.N[:, [1, 2]], s.N[:, [2, 0]]]); U = np.concatenate([s.U[:, [0, 1]], s.U[:, [1, 2]], s.U[:, [2, 0]]])
        ok = e[:, 0] != e[:, 1]; e, P, N, U = e[ok], P[ok], N[ok], U[ok]; k = np.sort(e, 1); _, i, c = np.unique(k, axis=0, return_index=True, return_counts=True); b = i[c == 1]; return P[b], N[b], U[b]

def cat(*a): a = [x for x in a if x is not None and len(x)]; r = a[0]; [r := r + x for x in a[1:]]; return r

def grid(P, N=None, U=None, close_u=False, flip=False):
    """Grid of points (nu, nv, 3) to a soup. Computes smooth normals when none are given."""
    P = np.asarray(P, float); nu, nv = P.shape[:2]
    if N is None:
        du = np.gradient(P, axis=0) if not close_u else np.roll(P, -1, 0) - np.roll(P, 1, 0); dv = np.gradient(P, axis=1); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
        if close_u and np.allclose(P[0], P[-1]): N[0] = N[-1] = (N[0] + N[-1]) / 2
    if U is None: U = np.stack(np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij'), -1)
    q = lambda X: np.concatenate([np.stack([X[:-1, :-1], X[1:, :-1], X[1:, 1:]], 2).reshape(-1, 3, X.shape[-1]), np.stack([X[:-1, :-1], X[1:, 1:], X[:-1, 1:]], 2).reshape(-1, 3, X.shape[-1])])
    s = Soup(q(P), q(N), q(U)); return s.flip() if flip else s

def wall(edges, vec=None, along=0.0, inset=0.0):
    """Strip from boundary edges: moved by vec, or inwards along the normal."""
    P, N, U = edges; Q = P + (np.asarray(vec) if vec is not None else -N * along)
    t = P[:, 1] - P[:, 0]; w = (Q - P).mean(1); n = np.cross(w, t); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; n = np.repeat(n[:, None], 3, 1)
    return Soup(np.concatenate([np.stack([P[:, 1], P[:, 0], Q[:, 0]], 1), np.stack([P[:, 1], Q[:, 0], Q[:, 1]], 1)]), np.concatenate([n, n]), np.concatenate([np.stack([U[:, 1], U[:, 0], U[:, 0]], 1), np.stack([U[:, 1], U[:, 0], U[:, 1]], 1)]))

def tube(path, r, n=10, caps=True, closed=False):
    """Round tube along a polyline, optionally smoothed beforehand."""
    p = np.asarray(path, float); m = len(p); r = np.broadcast_to(np.asarray(r, float), (m,)); T = np.gradient(p, axis=0) if not closed else np.roll(p, -1, 0) - np.roll(p, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    up = np.array([0, 0, 1.0]) if abs(T[0, 2]) < .9 else np.array([1.0, 0, 0]); a = np.cross(T[0], up); a /= np.linalg.norm(a); A = [a]
    for i in range(1, m): a = A[-1] - T[i] * (A[-1] @ T[i]); A.append(a / (np.linalg.norm(a) + 1e-12))
    A = np.array(A); B = np.cross(T, A); th = np.linspace(0, 2 * math.pi, n + 1); N = A[:, None] * np.cos(th)[None, :, None] + B[:, None] * np.sin(th)[None, :, None]; P = p[:, None] + N * r[:, None, None]
    if closed: P = np.concatenate([P, P[:1]]); N = np.concatenate([N, N[:1]])
    s = fix(grid(P, N))
    if caps and not closed:
        for i, sg in ((0, -1), (-1, 1)):
            c = p[i]; ring = P[i]; nn = np.tile(T[i] * sg, (n, 3, 1)); t = np.stack([np.tile(c, (n, 1)), ring[:-1], ring[1:]], 1); q = Soup(t, nn, np.zeros((n, 3, 2))); s = s + fix(q)
    return s

def curve(pts, n=24):
    """Smooth interpolating curve through points (centripetal Catmull-Rom)."""
    p = np.asarray(pts, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(len(p) - 1):
        P0, P1, P2, P3 = q[i:i + 4]; k = max(2, n // (len(p) - 1)); t = np.linspace(0, 1, k, endpoint=False)[:, None]
        out.append(.5 * (2 * P1 + (P2 - P0) * t + (2 * P0 - 5 * P1 + 4 * P2 - P3) * t ** 2 + (3 * P1 - P0 - 3 * P2 + P3) * t ** 3))
    return np.vstack(out + [p[-1:]])

def lathe(prof, n=32, axis='y', arc=(0, 360), inward=False):
    """Revolve (radius, along) points. Splits normals at sharp corners when a point is repeated. Normals point away from the middle of the profile, or to the axis when inward."""
    p = np.asarray(prof, float); th = np.radians(np.linspace(arc[0], arc[1], n + 1)); out = None; seg = [[p[0]]]
    for a, b in zip(p[:-1], p[1:]):
        if np.allclose(a, b): seg.append([b])
        else: seg[-1].append(b)
    for sg in seg:
        s = np.array(sg)
        if len(s) < 2: continue
        d = np.gradient(s, axis=0); nr = np.stack([d[:, 1], -d[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-12; c, k = np.cos(th)[:, None], np.sin(th)[:, None]
        P = np.stack([c * s[:, 0], np.broadcast_to(s[:, 1], (n + 1, len(s))), k * s[:, 0]], -1); N = np.stack([c * nr[:, 0], np.broadcast_to(nr[:, 1], (n + 1, len(s))), k * nr[:, 0]], -1); g = grid(P, N); out = g if out is None else out + g
    mid = p.mean(0); rad = np.hypot(out.P[..., 0], out.P[..., 2]); nr2 = (out.N[..., 0] * out.P[..., 0] + out.N[..., 2] * out.P[..., 2]) / np.maximum(rad, 1e-9); area = np.linalg.norm(np.cross(out.P[:, 1] - out.P[:, 0], out.P[:, 2] - out.P[:, 0]), axis=1)[:, None]
    sg = (nr2 * area).sum() * -1 if inward else ((nr2 * (rad - mid[0]) + out.N[..., 1] * (out.P[..., 1] - mid[1])) * area).sum()
    if sg < 0: out = Soup(out.P, -out.N, out.U)
    return fix(out if axis == 'y' else out.rot('z', -90) if axis == 'x' else out.rot('x', 90))

def fix(s):
    """Make the winding agree with the normals."""
    g = np.cross(s.P[:, 1] - s.P[:, 0], s.P[:, 2] - s.P[:, 0]); bad = (g * s.N.sum(1)).sum(1) < 0; P, N, U = s.P.copy(), s.N.copy(), s.U.copy()
    for X in (P, N, U): X[bad] = X[bad][:, ::-1]
    return Soup(P, N, U)

def box(cx, cy, cz, sx, sy, sz, bevel=0.0, seg=2):
    """Box with rounded edges."""
    if bevel <= 0:
        out = None
        for ax in range(3):
            for sg in (-1, 1):
                a, b = [(1, 2), (2, 0), (0, 1)][ax]; c = np.zeros((2, 2, 3)); c[..., ax] = sg; c[..., a] = [[-1, -1], [1, 1]]; c[..., b] = [[-1, 1], [-1, 1]]; n = np.zeros((2, 2, 3)); n[..., ax] = sg; g = grid(c * np.array([sx, sy, sz]) / 2, n); out = g if out is None else out + g
        return fix(out).move(cx, cy, cz)
    # A cube sphere pushed out to the box: rounded everywhere
    out = None; m = seg * 2 + 2; t = np.r_[-1.0, np.tan(np.linspace(-math.pi / 4, math.pi / 4, m)[1:-1]), 1.0]; h = np.array([sx, sy, sz]) / 2 - bevel; h = np.maximum(h, 0)
    for ax in range(3):
        for sg in (-1, 1):
            a, b = [(1, 2), (2, 0), (0, 1)][ax]; A, B = np.meshgrid(t, t, indexing='ij'); d = np.zeros((m, m, 3)); d[..., ax] = sg; d[..., a] = A; d[..., b] = B; n = d / np.linalg.norm(d, axis=-1, keepdims=True); P = np.sign(np.where(np.abs(n) < 1e-9, 0, n)) * h + n * bevel
            # keep the seam on the centre of flat faces
            g = grid(P, n); out = g if out is None else out + g
    return fix(out).move(cx, cy, cz)

def extrude(poly, y0, y1, bevel=0.0, plane='xz'):
    """Extrude a closed 2D outline (counter-clockwise) from y0 to y1, with a flat bevel."""
    from mathutils.geometry import tessellate_polygon
    p = np.asarray(poly, float); area = .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]); p = p if area > 0 else p[::-1]
    d = np.roll(p, -1, 0) - np.roll(p, 1, 0); nr = np.stack([d[:, 1], -d[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-12; inner = p - nr * bevel; tri = np.array(tessellate_polygon([[(*q, 0) for q in inner]])); n = len(p); out = None
    mk = lambda q, y: np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], 1)
    for y, sg in ((y0, -1), (y1, 1)): t = mk(inner, y)[tri]; nn = np.zeros_like(t); nn[..., 1] = sg; s = Soup(t, nn, inner[tri]); out = s if out is None else out + s
    b = min(bevel, abs(y1 - y0) / 2) * np.sign(y1 - y0); rings = [(inner, y0), (p, y0 + b), (p, y1 - b), (inner, y1)] if bevel else [(p, y0), (p, y1)]
    for (a, ya), (c, yc) in zip(rings[:-1], rings[1:]):
        A, C = mk(a, ya), mk(c, yc); A, C = np.vstack([A, A[:1]]), np.vstack([C, C[:1]]); fd = np.roll(p, -1, 0) - p; fn = np.stack([fd[:, 1], np.zeros(n), -fd[:, 0]], 1); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
        if bevel and ya != yc and a is not c: fn[:, 1] = np.sign(yc - ya) * (-1 if a is inner else 1); fn /= np.linalg.norm(fn, axis=1, keepdims=True)
        q = np.concatenate([np.stack([A[:-1], A[1:], C[1:]], 1), np.stack([A[:-1], C[1:], C[:-1]], 1)]); out = out + Soup(q, np.repeat(np.concatenate([fn, fn])[:, None], 3, 1), np.zeros((len(q), 3, 2)))
    out = fix(out)
    if plane == 'xy': out = Soup(np.stack([out.P[..., 0], out.P[..., 2], -out.P[..., 1]], -1), np.stack([out.N[..., 0], out.N[..., 2], -out.N[..., 1]], -1), out.U); out = fix(out)
    if plane == 'yz': out = Soup(np.stack([out.P[..., 1], out.P[..., 0], out.P[..., 2]], -1), np.stack([out.N[..., 1], out.N[..., 0], out.N[..., 2]], -1), out.U); out = fix(out)
    return out

def capsule_sdf(p, a, b): a, b = np.asarray(a), np.asarray(b); t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a) + 1e-12), 0, 1); return np.linalg.norm(p - a - t[:, None] * (b - a), axis=1)
def poly_sdf(p, poly, r=0.0):
    """Signed distance to a closed 2D polygon, negative inside. r rounds the corners."""
    v = np.asarray(poly, float)
    if r:
        c = v.mean(0); d = np.roll(v, -1, 0) - v; d /= np.linalg.norm(d, axis=1, keepdims=True); ar = .5 * np.sum(v[:, 0] * np.roll(v[:, 1], -1) - np.roll(v[:, 0], -1) * v[:, 1]); s = 1 if ar > 0 else -1; nI = np.stack([-d[:, 1], d[:, 0]], 1) * s; off = v + nI * r; w = []
        for i in range(len(v)): # intersect neighbouring offset edges
            j = i - 1; A = np.array([d[j], -d[i]]).T
            w.append(off[i] if abs(np.linalg.det(A)) < 1e-6 else off[j] + d[j] * np.linalg.solve(A, off[i] - off[j])[0])
        return poly_sdf(p, w) - r
    D = np.full(len(p), 1e9); inside = np.zeros(len(p), bool)
    for a, b in zip(v, np.roll(v, -1, 0)):
        D = np.minimum(D, capsule_sdf(p, a, b)); c = (a[1] > p[:, 1]) != (b[1] > p[:, 1]); inside ^= c & (p[:, 0] < (b[0] - a[0]) * (p[:, 1] - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    return np.where(inside, -D, D)

OBJ = {}
def add(name, soup, mat, uv=None, parent=None, tol=1e-4):
    """Weld a soup into a Blender object in Blender axes, so glTF export gives X left, Y up, Z forward."""
    P, N, U = soup.P.reshape(-1, 3), soup.N.reshape(-1, 3), soup.U.reshape(-1, 2) if uv is None else uv(soup.P.reshape(-1, 3), soup.N.reshape(-1, 3), soup.U.reshape(-1, 2)); N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
    key = np.concatenate([np.round(P / tol), np.round(N * 60), np.round(U * 8192)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); f = inv.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    B = np.stack([P[first, 1], -P[first, 0], P[first, 2]], 1); NB = np.stack([N[first, 1], -N[first, 0], N[first, 2]], 1); me = bpy.data.meshes.new(name); me.from_pydata(B.tolist(), [], f.tolist()); uvl = me.uv_layers.new(name='UVMap'); vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi); uvl.data.foreach_set('uv', U[first][vi].astype('f').ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices(NB.tolist()); m = bpy.data.materials.get(mat) or bpy.data.materials.new(mat); me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); OBJ[name] = o
    if parent: o.parent = parent
    return o
