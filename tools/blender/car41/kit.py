"""Workshop of the maker Skarv: what its cars 41 and 2 have in common. Geometry helpers after number 30 (ribs with straight legs and small
fillets, real panel gaps, things bent onto the bodywork), and the marks of the brand: emblem, raised lettering, the thin line of light.
Car axes as in carlib: X forward, Y left, Z up."""
import os, sys, math, json; HERE = os.path.dirname(os.path.abspath(__file__)); TOP = os.path.dirname(HERE); sys.path.insert(0, TOP)
import numpy as np
from scipy.interpolate import CubicSpline, LinearNDInterpolator, NearestNDInterpolator, RegularGridInterpolator
from carlib import *
import carlib
FONTS = '.cache/fonts/'; SAIRA, SAIRA5 = FONTS + 'saira-condensed-latin-800-normal.ttf', FONTS + 'saira-condensed-latin-500-normal.ttf'

def box(cx, cy, cz, sx, sy, sz, bevel=0.0, seg=2): return carlib.box(cx, cy, cz, sx, sy, sz, bevel, 1 if bevel < .0035 else seg)     # small edges need no more than one step

# ---- Lines and ribs ----
def spl(*p):
    """Smooth curve through (x, value) points, straight on beyond the ends."""
    p = np.array(sorted(p), float); c = CubicSpline(p[:, 0], p[:, 1], bc_type='natural'); a, b = p[0, 0], p[-1, 0]
    return lambda x: np.where(x < a, p[0, 1] + c(a, 1) * (np.asarray(x) - a), np.where(x > b, p[-1, 1] + c(b, 1) * (np.asarray(x) - b), c(np.clip(x, a, b))))

def ribs(V, D, w, top=None):
    """Points on ribs. V (ns, nk, 3) corner points, D (ns, nk) fillet lengths, w row parameters: whole part = leg, arc, leg, arc, ..., rest = way along it. The last leg follows top(x, y)."""
    ns, nk = V.shape[:2]; leg = V[:, 1:] - V[:, :-1]; L = np.linalg.norm(leg, axis=2); u = leg / L[..., None]; d = np.zeros((ns, nk)); d[:, 1:-1] = np.minimum(D[:, 1:-1], .48 * np.minimum(L[:, :-1], L[:, 1:]))
    out, inn = V.copy(), V.copy(); out[:, :-1] += u * d[:, :-1, None]; inn[:, 1:] -= u * d[:, 1:, None]
    if top is not None: out[:, -2, 2] = top(out[:, -2, 0], out[:, -2, 1])
    P = np.empty((ns, len(w), 3)); n = 2 * (nk - 1) - 2
    for i, q in enumerate(w):
        j = min(int(math.floor(q)), n); f = q - j
        if j % 2 == 0:
            m = j // 2; P[:, i] = out[:, m] + (inn[:, m + 1] - out[:, m]) * f
            if top is not None and m == nk - 2: P[:, i, 2] = top(P[:, i, 0], P[:, i, 1])
        else: m = (j + 1) // 2; P[:, i] = (1 - f) ** 2 * inn[:, m] + 2 * f * (1 - f) * V[:, m] + f * f * out[:, m]
    return P

def plan(ctrl, s):
    """Plan line and its outward normal."""
    n = len(ctrl); e = 1e-3; ev = lambda t: bspline_basis(n, np.clip(t, 0, n - 1)) @ ctrl; p = ev(s); d = ev(s + e) - ev(s - e); d /= np.linalg.norm(d, axis=1, keepdims=True); return p, np.stack([d[:, 1], -d[:, 0]], 1)

def skin(fn, s, w, e=1e-3):
    """Grid of points, normals from the shape itself (not from the mesh), uv = (s, w)."""
    s, w = np.asarray(s, float), np.asarray(w, float); P = fn(s, w); hi, lo = s[-1], s[0]; ds = fn(np.minimum(s + e, hi), w) - fn(np.maximum(s - e, lo), w); dw = fn(s, w + e) - fn(s, np.maximum(w - e, 0)); N = np.cross(ds, dw); l = np.linalg.norm(N, axis=-1, keepdims=True); bad = l[..., 0] < 1e-13; N = N / np.maximum(l, 1e-13)
    if bad.any(): N[bad] = (0, 0, 1)
    return grid(P, N, np.stack(np.meshgrid(s, w, indexing='ij'), -1))

def rows(legs, arcs):
    """Row parameters: number of steps on every leg and arc."""
    out = []
    for j in range(len(legs) + len(arcs)): n = legs[j // 2] if j % 2 == 0 else arcs[j // 2]; out += list(j + np.arange(n) / n)
    return np.array(out + [len(legs) + len(arcs) - 1e-9])

def dense(ctrl, spans):
    """Column parameters from a list of (from, to, step in metres), measured in s."""
    t = np.linspace(0, len(ctrl) - 1, 4000); p, _ = plan(ctrl, t); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; out = []
    for a, b, h in spans: la, lb = np.interp([a, b], t, l); n = max(1, int(round((lb - la) / h))); out += list(np.interp(np.linspace(la, lb, n + 1), l, t))
    return np.unique(np.round(out, 9))
def arclen(ctrl, k=None):
    t = np.linspace(0, len(ctrl) - 1, 4000); p, _ = plan(ctrl, t); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; return lambda s: np.interp(s, t, l)
_add = add
def add(name, soup, mat, uv=None, **k):
    bad = np.isnan(soup.P).any((1, 2)) | np.isnan(soup.N).any((1, 2))
    if bad.any(): print('NAN', name, bad.sum(), 'of', len(soup))
    if mat not in ('paint', 'gauge', 'trip') and name != 'tyre': uv = lambda P, N, U: np.zeros((len(P), 2))   # nobody reads these: fewer split corners
    return _add(name, soup, mat, uv, **k)
def filled(P, v): a, b = LinearNDInterpolator(P, v), NearestNDInterpolator(P, v); return lambda *q: (lambda r: np.where(np.isnan(r), b(*q), r))(a(*q))

# ---- Cutting ----
xz = lambda p: p[:, [0, 2]]; xy = lambda p: p[:, [0, 1]]; yz = lambda p: p[:, [1, 2]]; big = 9.0
def when(cond, d): return np.where(cond, d, big)
def inner(e): P, N, U = e; k = ~((np.abs(P[:, 0, 1]) < 1e-5) & (np.abs(P[:, 1, 1]) < 1e-5)); return P[k], N[k], U[k]
def near(e, f, tol=.010): P, N, U = e; k = (np.abs(f(P[:, 0], U[:, 0])) < tol) & (np.abs(f(P[:, 1], U[:, 1])) < tol); return P[k], N[k], U[k]
def chain(e):
    """Boundary edges put in order: the longest line of points and its normals."""
    P, N, _ = e; key = lambda p: tuple(np.round(p / 2e-5).astype(int)); nb = {}; pos = {}
    for i in range(len(P)):
        a, b = key(P[i, 0]), key(P[i, 1]); pos[a], pos[b] = (P[i, 0], N[i, 0]), (P[i, 1], N[i, 1]); nb.setdefault(a, set()).add(b); nb.setdefault(b, set()).add(a)
    best = []; left = set(nb)
    while left:
        ends = [k for k in left if len(nb[k]) == 1]; k = ends[0] if ends else next(iter(left)); run = [k]; left.discard(k)
        while True:
            n = [q for q in nb[run[-1]] if q in left]
            if not n: break
            run.append(n[0]); left.discard(n[0])
        if len(run) > len(best): best = run
    return np.array([pos[k][0] for k in best]), np.array([pos[k][1] for k in best]), len(nb[best[0]]) > 1
def even(p, step, closed=False):
    """Points at equal steps along a line."""
    q = np.vstack([p, p[:1]]) if closed else p; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; n = max(4, int(l[-1] / step)); t = np.linspace(0, l[-1], n + 1); t = t[:-1] if closed else t; return np.stack([np.interp(t, l, q[:, k]) for k in range(3)], 1)
def slim(p, tol=.0005):
    """Leave out points that lie on the straight line between their neighbours."""
    if len(p) < 3: return p
    d = p[-1] - p[0]; l = np.linalg.norm(d); v = p - p[0]; h = np.linalg.norm(v - np.outer(v @ d / (l * l + 1e-15), d), axis=1) if l > 1e-6 else np.linalg.norm(v, axis=1); i = int(h.argmax()); return np.vstack([slim(p[:i + 1], tol)[:-1], slim(p[i:], tol)]) if h[i] > tol else p[[0, -1]]
GAP = .0026; BACKING = []
def backing(e, depth=.011, half=.013):
    """Dark ribbon under a shut line, so that nobody looks through the car."""
    P, N, U = e; n = N.mean(1); t = P[:, 1] - P[:, 0]; c = np.cross(n, t); c = (c / (np.linalg.norm(c, axis=1, keepdims=True) + 1e-9) * half)[:, None]; B = P - N * depth; q = [B[:, 0] - c[:, 0], B[:, 1] - c[:, 0], B[:, 1] + c[:, 0], B[:, 0] + c[:, 0]]
    return fix(Soup(np.concatenate([np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)]), np.concatenate([np.repeat(n[:, None], 3, 1)] * 2), np.zeros((len(P) * 2, 3, 2))))
def panel(rest, f, depth=.013):
    """Take a panel out of `rest`, leaving a real gap with turned-in edges. f(p, uv)."""
    for k in (-.010, .010): q = rest.split(lambda p, u: f(p, u) + k); rest = q[0] + q[1]   # shorter triangles along the line keep the corners round
    a, rest = rest.split(lambda p, u: f(p, u) + GAP); _, rest = rest.split(lambda p, u: f(p, u) - GAP); BACKING.append(backing(inner(near(a.edges(), f)))); e, r = inner(near(a.edges(), f)), inner(near(rest.edges(), f)); return a + tagged(wall(e, along=depth), e), rest + tagged(wall(r, along=depth), r)
def opening(rest, f, lip=.02, vec=None):
    """Cut a hole and turn the edge in. Returns the removed patch, the rest and the edge."""
    a, rest = rest.split(f); return a, rest, wall(inner(near(rest.edges(), f)), vec=vec, along=lip)
def outward(s, c, sg=1):
    """Turn a skin so that it faces away from the point c (or towards it with sg = -1)."""
    k = np.sign((s.N.mean(1) * (s.P.mean(1) - np.array(c, float))).sum(-1).mean()) * sg; return fix(Soup(s.P, s.N * k, s.U))
def rounded(poly, r, n=6):
    """Closed polygon with rounded corners as dense points."""
    p = np.array(poly, float); r = np.broadcast_to(r, len(p)); out = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]; u, v = a - b, c - b; d = min(r[i], .49 * np.linalg.norm(u), .49 * np.linalg.norm(v)); A, C = b + u / np.linalg.norm(u) * d, b + v / np.linalg.norm(v) * d
        for t in np.linspace(0, 1, n): out.append((1 - t) ** 2 * A + 2 * t * (1 - t) * b + t * t * C)
    return np.array(out)
def bend(s, f, e=1e-4):
    """Wrap a soup built flat in (a, b, c) onto a curved surface f(points) -> points, normals included."""
    P = s.P.reshape(-1, 3); Q = f(P); J = np.stack([(f(P + np.eye(3)[k] * e) - f(P - np.eye(3)[k] * e)) / (2 * e) for k in range(3)], -1); C = np.transpose(np.linalg.inv(J), (0, 2, 1)); N = np.einsum('nij,nj->ni', C, s.N.reshape(-1, 3)); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; return fix(Soup(Q, N, s.U))


def loft(V, D, w, ref):
    P = ribs(V, D, w); e = 1e-3; ds = np.gradient(P, axis=0); dw = ribs(V, D, np.minimum(w + e, w[-1])) - ribs(V, D, np.maximum(w - e, 0)); N = np.cross(ds, dw); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12; N *= np.sign((N @ np.array(ref, float)).mean()); return fix(grid(P, N))

# ---- Parts built flat in (a, b, c) and bent onto the bodywork ----
def slats(on, a0, a1, zs, deep=.024, thick=.0085, lean=.004, c0=-.004, step=.045):
    """Horizontal bars with rounded noses that follow the bodywork, built flat and bent on."""
    out = []; a = np.linspace(a0, a1, max(2, int((a1 - a0) / step)) + 1); pr = rounded([(c0, -thick / 2), (c0, thick / 2), (c0 - deep, thick / 2 + lean), (c0 - deep, -thick / 2 + lean)], [.0035, .0035, .001, .001], 4); pr = np.vstack([pr, pr[:1]])
    d = np.gradient(pr, axis=0); d[0] = d[-1] = pr[1] - pr[-2]; nr = np.stack([d[:, 1], -d[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-12; nr *= np.sign((nr * (pr - pr.mean(0))).sum())
    for z in zs:
        P = np.stack([np.repeat(a[:, None], len(pr), 1), np.tile(z + pr[:, 1], (len(a), 1)), np.tile(pr[:, 0], (len(a), 1))], -1); N = np.stack([np.zeros(P.shape[:2]), np.tile(nr[:, 1], (len(a), 1)), np.tile(nr[:, 0], (len(a), 1))], -1); out.append(bend(fix(grid(P, N)), on))
    return cat(*out)
def plate(a0, a1, b0, b1, c, na=24, nb=8, hole=None, nc=1):
    """Flat patch in (a, b, c) facing outwards, optionally with holes given by a distance function of (a, b)."""
    A, B = np.meshgrid(np.linspace(a0, a1, na), np.linspace(b0, b1, nb), indexing='ij'); s = fix(grid(np.stack([A, B, np.full(A.shape, c)], -1), np.tile([0, 0, float(nc)], (*A.shape, 1)))); return s if hole is None else s.split(lambda p, u: hole(p[:, :2]))[1]
def dish(a, b, ha, hb, depth, c, e=5.0, n=36, m=9, hole=.0):
    """Reflector with a squarish mouth, open outwards."""
    th = np.linspace(0, 2 * math.pi, n + 1); r = np.linspace(hole, 1, m); k = 2 / e; X = np.sign(np.cos(th)) * np.abs(np.cos(th)) ** k; Y = np.sign(np.sin(th)) * np.abs(np.sin(th)) ** k; T, R = np.meshgrid(np.arange(n + 1), r, indexing='ij'); mix = R ** 2; cx = np.cos(th)[T] * (1 - mix) + X[T] * mix; cy = np.sin(th)[T] * (1 - mix) + Y[T] * mix
    P = np.stack([a + ha * R * cx, b + hb * R * cy, c - depth * (1 - R ** 2)], -1); g = grid(P); return fix(Soup(g.P, g.N * np.sign(g.N[..., 2:3] + 1e-9), g.U))
def rim(a, b, ha, hb, c0, c1, e=5.0, n=36, t=.004):
    """Raised frame round a dish."""
    th = np.linspace(0, 2 * math.pi, n + 1); k = 2 / e; X = np.stack([np.sign(np.cos(th)) * np.abs(np.cos(th)) ** k * ha, np.sign(np.sin(th)) * np.abs(np.sin(th)) ** k * hb], 1); d = np.gradient(X, axis=0); d[0] = d[-1] = X[1] - X[-2]; o = np.stack([d[:, 1], -d[:, 0]], 1); o /= np.linalg.norm(o, axis=1, keepdims=True); q = [(X, c0), (X, c1), (X + o * t, c1), (X + o * t, c0)]; out = None
    for (x0, k0), (x1, k1) in zip(q[:-1], q[1:]):
        P = np.stack([np.c_[x0, np.full(n + 1, k0)], np.c_[x1, np.full(n + 1, k1)]], 1) + [a, b, 0]; fl = (1 if k0 == k1 else 0); nn = np.stack([np.c_[-o, 0 * th], np.c_[-o, 0 * th]], 1) if x0 is x1 and k1 > k0 else np.stack([np.c_[o, 0 * th], np.c_[o, 0 * th]], 1) if not fl else np.tile([0, 0, 1.0], (n + 1, 2, 1)); g = fix(grid(P, nn)); out = g if out is None else out + g
    return out
def tubeb(pts, r, n, on, closed=False): return bend(tube(np.array(pts, float), r, n, closed=closed), on)
def boxb(on, a, b, c, sa, sb, sc, bevel=0.0): return bend(box(a, b, c, sa, sb, sc, bevel), on)
def ball(x, y, z, r, n=14, m=8, sy=1.0, sz=1.0):
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, n + 1), np.linspace(-math.pi / 2, math.pi / 2, m + 1), indexing='ij'); N = np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], -1); return fix(grid(N * r * np.array([1, sy, sz]), N)).move(x, y, z)

def fluted(a0, a1, b0, b1, c, pitch=.0105, amp=.32, nb=2):
    """Lamp glass with upright flutes: they live in the normals only."""
    n = int((a1 - a0) / pitch * 4) + 1; a = np.linspace(a0, a1, n); b = np.linspace(b0, b1, nb); A, B = np.meshgrid(a, b, indexing='ij'); N = np.stack([np.tile((amp * np.sin((a - a0) / pitch * 2 * math.pi))[:, None], (1, nb)), 0 * A, 1 + 0 * A], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); return fix(grid(np.stack([A, B, np.full(A.shape, c)], -1), N))

def honeyflat(poly, cell, bar):
    """Fine square mesh, flat in (a, b, 0)."""
    v = np.array(poly); (a0, b0), (a1, b1) = v.min(0), v.max(0); out = []
    for a in np.arange(a0 + cell / 2, a1, cell): out.append(plate(a - bar / 2, a + bar / 2, b0, b1, 0, 2, 2))
    for b in np.arange(b0 + cell / 2, b1, cell): out.append(plate(a0, a1, b - bar / 2, b + bar / 2, .0004, 14, 2))
    return cat(*out)

# ---- Turned parts ----
def ring(items, n, axis='y', start=0.0): return cat(*[items.rot(axis, start + 360 * k / n) for k in range(n)])
def disk(r, y, n=8):
    """Round plate facing +y."""
    s = lathe([(0, y), (r, y)], n); return fix(Soup(s.P, np.tile([0, 1.0, 0], (len(s), 3, 1)), s.U))
def slab(poly, y, t, bevel=0.0): return extrude(poly, y - t / 2, y + t / 2, bevel)
def band(c, w, t):
    """Flat webbing along a curve: half width vector w, half thickness t."""
    T = np.gradient(c, axis=0); n = np.cross(T, w); n /= np.linalg.norm(n, axis=1, keepdims=True); q = [c - w - n * t, c + w - n * t, c + w + n * t, c - w + n * t]; u = w / np.linalg.norm(w); N = [-n, 0 * n + u, n, 0 * n - u]; return cat(*[fix(grid(np.stack([q[i], q[(i + 1) % 4]], 1), np.stack([N[i], N[i]], 1))) for i in range(4)])
def fix_up(s): N = s.N * np.sign(s.N[..., 2:3] + 1e-9); return fix(Soup(s.P, N, s.U))
def lamp(r, depth, seg=28): return lathe([(r * .16, -depth * .99), (r * .30, -depth * .95), (r * .62, -depth * .70), (r * .86, -depth * .35), (r, 0)], seg).flip().rot('z', -90)   # opens towards +x

def tubering(r, y, t, n):
    a = np.linspace(0, 2 * math.pi, n + 1)[:-1]; return tube(np.stack([np.cos(a) * r, np.full(n, y), np.sin(a) * r], 1), t, 5, closed=True)
def spring(p0, p1, r=.054, turns=7, wire=.0060):
    t = np.linspace(0, 1, 98); a = t * turns * 2 * math.pi; p0, p1 = np.array(p0, float), np.array(p1, float); ax = p1 - p0; e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); e2 /= np.linalg.norm(e2); return tube(p0 + ax * t[:, None] + r * (np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2), wire, 6)
def aerofoil(chord, thick, camber, n=18):
    t = (1 - np.cos(np.linspace(0, math.pi, n))) / 2; yt = 5 * thick * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); yc = -camber * 4 * t * (1 - t); return np.concatenate([np.stack([-t, yc + yt], 1), np.stack([-t, yc - yt], 1)[-2:0:-1]]) * chord
def wing_plane(x, z, chord, thick, camber, deg, half):
    """Aerofoil across the car; uv carries (across, along the chord) for the lettering."""
    a = aerofoil(chord, thick, camber); a = np.vstack([a, a[:1]]); d = np.gradient(a, axis=0); d[0] = d[-1] = a[1] - a[-2]; n = np.stack([d[:, 1], -d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign((n * (a - a.mean(0))).sum(1).mean()); y = np.linspace(-half, half, 5)
    P = np.stack([np.tile(a[:, 0], (5, 1)), np.repeat(y[:, None], len(a), 1), np.tile(a[:, 1], (5, 1))], -1); N = np.stack([np.tile(n[:, 0], (5, 1)), 0 * P[..., 1], np.tile(n[:, 1], (5, 1))], -1); s = fix(grid(P, N)); U = np.stack([s.P[..., 1], -s.P[..., 0] / chord], -1); up = s.N.mean(1)[:, 2] > 0; U[~up] = (9, 9); return Soup(s.P, s.N, U).rot('y', deg).move(x, 0, z)
def block(R, y, w, l, tw, r0, r1, skew=0.0, tilt=0.0, r_shrink=.93):
    """Tread block round the axle: middle across y, width, length along the way round, angle, foot and top radius."""
    a = l / R / 2; c = [(-a, y - w / 2 + skew), (a, y - w / 2 - skew), (a, y + w / 2 - skew), (-a, y + w / 2 + skew)]; q = lambda k: (c[k][1] - y) / w * 2 * (1 if y >= 0 else -1)
    pt = lambda r, k, f=1.0: np.array([math.sin(c[k][0] * f + tw) * (r - tilt * max(0, q(k))), y + (c[k][1] - y) * f, math.cos(c[k][0] * f + tw) * (r - tilt * max(0, q(k)))]); T, B = [pt(r1, k, r_shrink) for k in range(4)], [pt(r0, k) for k in range(4)]; tri = []
    for g in ([T[0], T[1], T[2], T[3]], *[[B[k], B[(k + 1) % 4], T[(k + 1) % 4], T[k]] for k in range(4)]): tri += [[g[0], g[1], g[2]], [g[0], g[2], g[3]]]
    P = np.array(tri); n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True); mid = np.array([math.sin(tw), 0, math.cos(tw)]) * (r0 - .01) + [0, y, 0]; fl = ((P.mean(1) - mid) * n).sum(1) < 0; P[fl] = P[fl][:, ::-1]; n[fl] *= -1; return Soup(P, np.repeat(n[:, None], 3, 1), np.zeros((len(P), 3, 2)))
def hexhead(r, h, x=0., y=0., z=0.): return lathe([(0, h), (r * .8, h), (r, h * .84), (r, 0)], 6).move(x, y, z)     # facing +y

# ---- Flat drawings with thickness: emblem and lettering ----
def solid(loops, c0, c1, bevel=0.0):
    """Outlines (first the outer ones, holes turn the other way) to a plate from c0 to c1 in (a, b, c): face and walls, with a small bevel."""
    from mathutils.geometry import tessellate_polygon
    out = []; F = [np.asarray(l, float) for l in loops]; area = lambda p: .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]); big_ = max(F, key=lambda p: abs(area(p))); inside = lambda q: poly_sdf(q[:1], big_)[0] < 0
    F = [p if (area(p) > 0) == (p is big_ or not inside(p)) else p[::-1] for p in F]; inn = []
    for p in F: d = np.roll(p, -1, 0) - np.roll(p, 1, 0); n = np.stack([d[:, 1], -d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; inn.append(p - n * bevel)
    flat = np.concatenate(inn); tri = np.array(tessellate_polygon([[(*v, 0) for v in p] for p in inn])); T = np.concatenate([flat, np.full((len(flat), 1), c1)], 1)[tri]; out.append(fix(Soup(T, np.tile([0, 0, 1.], (len(T), 3, 1)), T[..., :2] * 0)))
    for p, i in zip(F, inn):
        d = np.roll(p, -1, 0) - p; n = np.stack([d[:, 1], -d[:, 0], 0 * d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; k = lambda q, c: np.c_[q, np.full(len(q), c)]; steps = [(k(p, c0), k(p, c1 - bevel), n)] + ([(k(p, c1 - bevel), k(i, c1), (n + [0, 0, 1]) / math.sqrt(2))] if bevel else [])
        for A, B, m in steps: A2, B2 = np.roll(A, -1, 0), np.roll(B, -1, 0); out.append(fix(Soup(np.concatenate([np.stack([A, A2, B2], 1), np.stack([A, B2, B], 1)]), np.concatenate([np.repeat(m[:, None], 3, 1)] * 2), np.zeros((2 * len(p), 3, 2)))))
    return cat(*out)
def thinned(p, tol):
    """The same outline with fewer points."""
    p = np.asarray(p, float); i = int(np.argmax(((p - p[0]) ** 2).sum(1))); q = lambda s: slim(np.c_[s, 0 * s[:, 0]], tol)[:, :2]; return np.vstack([q(p[:i + 1])[:-1], q(np.vstack([p[i:], p[:1]]))[:-1]])
_BIRD = json.load(open(os.path.join(os.path.dirname(TOP), 'brands', 'emblems.json')))['skarv']
def bird(size, c0, c1, bevel=0.0, tol=.004):
    """The cormorant, `size` across, as a raised plate in (a, b, c); a to the right as one looks at it."""
    return cat(*[solid([thinned(np.array(l), tol) * size / 2 for l in [q['out'], *q['holes']]], c0, c1, bevel) for q in _BIRD])
def badge(size=.076, mirror=False):
    """Enamel plate in a metal frame with the bird on it: (enamel, metal), flat in (a, b, c)."""
    sq = lambda h, r: rounded([(-h, -h), (h, -h), (h, h), (-h, h)], r, 5); h = size / 2; return solid([sq(h - .003, .008)], -.003, .0028), cat(solid([sq(h, .011), sq(h - .0036, .008)[::-1]], -.004, .0046, .0009), bird(size * .80, .002, .0052, .0004))
def glyphs(t, font, cap, track=0.0):
    """Outlines of a word, capital height `cap`, centred: list of letters, each a list of loops."""
    from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen; f = TTFont(font); gs = f.getGlyphSet(); cm = f.getBestCmap(); k = cap / f['OS/2'].sCapHeight; x = 0; out = []
    for ch in t:
        g = cm[ord(ch)]; pen = DecomposingRecordingPen(gs); gs[g].draw(pen); loops, cur = [], []
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'qCurveTo': pts = [cur[-1]] + list(a); c = pts[1:-1]; q = [pts[0]] + [v for i in range(len(c)) for v in (c[i], tuple((np.array(c[i]) + c[i + 1]) / 2) if i < len(c) - 1 else pts[-1])]; cur += [tuple((1 - s) ** 2 * np.array(q[i]) + 2 * s * (1 - s) * np.array(q[i + 1]) + s * s * np.array(q[i + 2])) for i in range(0, len(q) - 2, 2) for s in (.5, 1)]
            elif op == 'curveTo': b = [np.array(v) for v in (cur[-1], *a)]; cur += [tuple((1 - s) ** 3 * b[0] + 3 * s * (1 - s) ** 2 * b[1] + 3 * s * s * (1 - s) * b[2] + s ** 3 * b[3]) for s in (.33, .67, 1)]
            elif op in ('closePath', 'endPath'): l = [v for i, v in enumerate(cur) if i == 0 or np.hypot(*(np.array(v) - cur[i - 1])) > 1]; l = l[:-1] if np.hypot(*(np.array(l[0]) - l[-1])) < 1 else l; loops.append((np.array(l, float) + [x, 0]) * k)
        out.append(loops); x += gs[g].width + track / k
    w = x * k - track; return [[l - [w / 2, cap / 2] for l in q] for q in out if q], w
def word(t, cap, c0, c1, track=.004, font=SAIRA, bevel=0.0):
    """Raised letters, flat in (a, b, c), centred; wide-set as the maker writes them."""
    return cat(*[solid([l for l in q], c0, c1, bevel) for q in glyphs(t, font, cap, track)[0]])
def flip_a(s): return Soup(s.P * [-1, 1, 1], s.N * [-1, 1, 1], s.U)      # for things on the nose, where +a is to the left of the car and the reader stands in front
def turned(s): return fix(s)

class Atlas:
    """Where every side of the car lies in the livery: 850 pixels per metre. x0 = nose, x1 = tail, z0 = top of the side view, rows and columns in pixels."""
    M = 850; W = 4096
    def __init__(s, x0, z0, right, topy, topz, front, rear, endy, zf, zr, patches, half=.90, x1=None):
        s.x1 = x1 or x0
        s.x0, s.z0, s.right, s.topy, s.topz, s.front, s.rear, s.endy, s.zf, s.zr, s.patches, s.half = x0, z0, right, topy, topz, front, rear, endy, zf, zr, patches, half; s.k = s.M / s.W
    # pixel positions, also used by the livery script
    def side(s, x, z, right=False): return ((s.x1 + x if right else s.x0 - x) * s.M + 16, (s.z0 - z) * s.M + (s.right if right else 8))
    def top(s, x, y): return (s.x0 - x) * s.M + 16, (s.topy - y) * s.M + s.topz
    def nose(s, y, z): return (y + s.half) * s.M + s.front, (s.zf - z) * s.M + s.endy
    def tail(s, y, z): return (s.half - y) * s.M + s.rear, (s.zr - z) * s.M + s.endy
    def uv(s, p): return np.stack([p[0] / s.W, 1 - p[1] / s.W], 1)
    def side_uv(s, P, N, U): l = P.reshape(-1, 3, 3).mean(1)[:, 1].repeat(3) >= 0; a, b = s.uv(s.side(P[:, 0], P[:, 2])), s.uv(s.side(P[:, 0], P[:, 2], True)); return np.where(l[:, None], a, b)
    def end_uv(s, P, N, U): f = P[:, 0] > 0; return np.where(f[:, None], s.uv(s.nose(P[:, 1], P[:, 2])), s.uv(s.tail(P[:, 1], P[:, 2])))
    def top_uv(s, P, N, U): return s.uv(s.top(P[:, 0], P[:, 1]))
    def pick(s, P, N, U, side, end): r = s.top_uv(P, N, U); r[side] = s.side_uv(P, N, U)[side]; r[end] = s.end_uv(P, N, U)[end]; return r
    def paint_uv(s, P, N, U):
        """Left, right, top, front or rear, by the direction every triangle faces."""
        side, end = facing(N.reshape(-1, 3, 3).mean(1)); side, end = side.repeat(3), end.repeat(3); t = U[:, 0] > 90; side, end = np.where(t, U[:, 0] < 150, side), np.where(t, (U[:, 0] > 150) & (U[:, 0] < 250), end); return s.pick(P, N, U, side, end)
    def sheet_uv(s, s0, s1, w0):
        """For the big skins: the borders between the sides of the atlas follow the ribs and rows of the sheet, so they are straight lines."""
        def f(P, N, U): m = U.reshape(-1, 3, 2).mean(1); t = m[:, 0] > 90; front = m[:, 0] < s0; rear = m[:, 0] > s1; tp = m[:, 1] > w0; side = np.where(t, m[:, 0] < 150, ~front & ~rear & ~tp); end = np.where(t, (m[:, 0] > 150) & (m[:, 0] < 250), (front | rear) & ~tp); return s.pick(P, N, U, side.repeat(3), end.repeat(3))
        return f
    def round_uv(s, P, N, U):
        """For bumpers and other things that go round the corner: never the top."""
        a = np.abs(N.reshape(-1, 3, 3).mean(1)); c = np.abs(P.reshape(-1, 3, 3).mean(1)); end = np.where(a[:, 2] > .8, c[:, 0] - 1.27 > c[:, 1], a[:, 0] > a[:, 1]).repeat(3); return s.pick(P, N, U, ~end, end)
    def patch(s, name): x, y = s.patches[name]; return lambda P, N, U: np.tile([[x / s.W, 1 - y / s.W]], (len(P), 1))
def facing(n): a = np.abs(n); side = (a[:, 1] > .60) & (a[:, 0] < .76); return side, ~side & (a[:, 0] > .70)
def tagged(w, e):
    """Turned-in edges keep the colours of the panel they belong to: the side of the atlas is written into their uv."""
    s, f = facing(e[1].mean(1)); U = w.U.copy(); U[..., 0] = np.tile(np.where(s, 100, np.where(f, 200, 300)), 2)[:, None]; return Soup(w.P, w.N, U)
