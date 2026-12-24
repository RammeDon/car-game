"""Tools for bodies of folded steel: ribs with straight legs and small bends, panels with real gaps, box arches with a screwed flange,
round lamp eyes. Used by number 10 and number 63. Car axes as in carlib: X forward, Y left, Z up, origin on the ground midway between the axles.
The method is the one of number 30 (car30/shape.py, car30/body.py); here every function gets the surfaces it works on."""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import math
import numpy as np
from scipy.interpolate import CubicSpline, LinearNDInterpolator, NearestNDInterpolator, RegularGridInterpolator
import carlib
from carlib import *
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'car30')); import isegrim as I

def spl(*p):
    """Smooth curve through (x, value) points, straight on beyond the ends."""
    p = np.array(sorted(p), float); c = CubicSpline(p[:, 0], p[:, 1], bc_type='natural'); a, b = p[0, 0], p[-1, 0]
    return lambda x: np.where(x < a, p[0, 1] + c(a, 1) * (np.asarray(x) - a), np.where(x > b, p[-1, 1] + c(b, 1) * (np.asarray(x) - b), c(np.clip(x, a, b))))
def ribs(V, D, w, top=None):
    """Points on ribs. V (ns, nk, 3) corner points, D (ns, nk) fillet lengths, w row parameters: whole part = leg, arc, leg, arc, ..., rest = way along it. The last leg follows top(x, y)."""
    ns, nk = V.shape[:2]; leg = V[:, 1:] - V[:, :-1]; L = np.linalg.norm(leg, axis=2); u = leg / (L[..., None] + 1e-12); d = np.zeros((ns, nk)); d[:, 1:-1] = np.minimum(D[:, 1:-1], .48 * np.minimum(L[:, :-1], L[:, 1:]))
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
def arclen(ctrl): t = np.linspace(0, len(ctrl) - 1, 4000); p, _ = plan(ctrl, t); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; return lambda s: np.interp(s, t, l)
def filled(P, v): a, b = LinearNDInterpolator(P, v), NearestNDInterpolator(P, v); return lambda *q: (lambda r: np.where(np.isnan(r), b(*q), r))(a(*q))
def add(name, soup, mat, uv=None, **k):
    bad = np.isnan(soup.P).any((1, 2)) | np.isnan(soup.N).any((1, 2))
    if bad.any(): print('NAN', name, bad.sum(), 'of', len(soup)); soup = Soup(soup.P[~bad], soup.N[~bad], soup.U[~bad])
    if mat not in ('paint', 'gauge', 'trip') and name != 'tyre': uv = lambda P, N, U: np.zeros((len(P), 2))   # nobody reads these: fewer split corners
    return carlib.add(name, soup, mat, uv, **k)

class Shell:
    """Lower body, left half. A rib every few centimetres round the car, each of them bent at the same corner points.
    side, nose, tail: (inset from the plan line, height, length of the bend); a height may be a number, ('c', dz) = over the crease, or None = on the top surface."""
    def __init__(s, line, side, nose, tail, crease, top, xc, sharp=(.22, .92)):
        s.line, s.prof, s.crease, s.top, s.xc, s.sharp = np.array(line, float), (side, nose, tail), crease, top, np.array(xc, float), sharp; s.n = len(line) - 1; s.last = 2 * len(side) - 2   # rows from here on lie on the top surface
        s.L = arclen(s.line); s.total = float(s.L(s.n)); s._t = np.linspace(0, s.n, 3000); s._l = s.L(s._t); s._side = s._ins = None
    def pt(s, S, w):
        S = np.asarray(S, float); p, n = plan(s.line, S); wf, wr = smooth(*s.sharp, n[:, 0]), smooth(*s.sharp, -n[:, 0]); W = (1 - wf - wr, wf, wr); V, D = [], []
        for rows_ in zip(*s.prof):
            i = sum(r[0] * q for r, q in zip(rows_, W)); xy = p - n * i[:, None]; z = 0
            for r, q in zip(rows_, W): z = z + q * (s.top(xy[:, 0], xy[:, 1]) if r[1] is None else s.crease(p[:, 0], p[:, 1]) + r[1][1] if isinstance(r[1], tuple) else r[1])
            V.append(np.c_[xy, z]); D.append(sum(r[2] * q for r, q in zip(rows_, W)))
        xc = bspline_basis(len(s.line), S) @ s.xc; V.append(np.c_[xc, 0 * xc, s.top(xc, 0 * xc)]); D.append(0 * xc); return ribs(np.stack(V, 1), np.stack(D, 1), w, s.top)
    def sheet(s, spans, legs, arcs, fine=1.0):
        w = rows(legs, arcs); tail = s.last + np.array([.03, .08, .15, .24, .35, .48, .64, .82, 1 - 1e-9]); return skin(s.pt, dense(s.line, [(a, b, h * fine) for a, b, h in spans]), np.unique(np.r_[w[w < s.last + .0001], tail]))
    def sidey(s, x, z):
        """Half width of the plain side at (x, z), without arches."""
        if s._side is None: S = np.linspace(s.n * .22, s.n * .86, 420); w = np.linspace(2, s.last - 1, 150); P = s.pt(S, w).reshape(-1, 3); s._side = filled(P[:, [0, 2]], P[:, 1])
        return s._side(np.asarray(x, float), np.asarray(z, float))
    # Flat coordinates on nose and tail: a = way along the plan line from the middle, b = height, c = outwards from the skin
    def _insets(s, lo=.30):
        S = np.linspace(0, s.n, 420); w = np.linspace(1, s.last - .4, 190); P = s.pt(S, w); p, n = plan(s.line, S); i = ((p[:, None] - P[..., :2]) * n[:, None]).sum(-1); z = np.linspace(lo, 1.02, 170); return RegularGridInterpolator((S, z), np.stack([np.interp(z, P[k, :, 2], i[k]) for k in range(len(S))]), bounds_error=False, fill_value=None)
    def on(s, q, l):
        if s._ins is None: s._ins = s._insets()
        S = np.interp(l, s._l, s._t); p, n = plan(s.line, S); r = p + n * (q[:, 2] - s._ins(np.c_[S, np.clip(q[:, 1], .30, 1.02)]))[:, None]; r[:, 1] *= np.where(q[:, 0] < 0, -1, 1); return np.c_[r, q[:, 1]]
    def nose(s, q): return s.on(q, np.abs(q[:, 0]))
    def tail(s, q): return s.on(q, s.total - np.abs(q[:, 0]))
class Box:
    """Bumper: a profile (inset, height, bend) drawn along a plan line from the middle of the car to the wheel arch. side: another profile
    with as many corners for the flanks, blended in between the plan numbers of `mix`."""
    def __init__(s, line, prof, side=None, mix=(4, 6)): s.line, s.prof, s.side, s.mix = np.array(line, float), np.array(prof, float), np.array(side or prof, float), mix; s.sg = 1 if line[0][0] > 0 else -1; s.L = arclen(s.line); s._t = np.linspace(0, len(line) - 1, 1500); s._l = s.L(s._t)
    def normal(s, S): p, n = plan(s.line, S); return p, n * s.sg
    def at(s, S): k = smooth(*s.mix, np.asarray(S, float))[:, None, None]; return s.prof[None] * (1 - k) + s.side[None] * k
    def pt(s, S, w, prof=None): q = s.at(S) if prof is None else np.tile(np.array(prof, float)[None], (len(S), 1, 1)); p, n = s.normal(S); V = np.concatenate([p[:, None] - n[:, None] * q[..., :1], q[..., 1:2]], -1); return ribs(V, q[..., 2], w)
    def sheet(s, S, legs, arcs, prof=None): return outward(skin(lambda a, b: s.pt(a, b, prof), S, rows(legs, arcs)), (s.sg * 1.2, 0, .42))
    def on(s, q):
        S = np.interp(np.abs(q[:, 0]), s._l, s._t); p, n = s.normal(S); pr = s.at(S)[:, 1:-1][:, ::-1 if s.prof[1, 1] > s.prof[-2, 1] else 1]; z = np.clip(q[:, 1], pr[:, 0, 1], pr[:, -1, 1]); k = np.clip((pr[:, :, 1] <= z[:, None]).sum(1) - 1, 0, pr.shape[1] - 2); r = np.arange(len(q)); a, b = pr[r, k], pr[r, k + 1]; i = a[:, 0] + (b[:, 0] - a[:, 0]) * np.clip((z - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-9), 0, 1)
        r = p + n * (q[:, 2] - i)[:, None]; r[:, 1] *= np.where(q[:, 0] < 0, -1, 1); return np.c_[r, q[:, 1]]
class Green:
    """Glasshouse: foot and roof line in plan, point by point, a slight belly between them. foot(x, y), roof(x, y): heights."""
    def __init__(s, base, head, xc, foot, roof, belly=.013, bend=(.030, .018), low=.20): s.B, s.T, s.xc, s.foot, s.roof, s.belly, s.bend, s.low = np.array(base, float), np.array(head, float), np.array(xc, float), foot, roof, belly, bend, low; s.n = len(base) - 1; s._m = None
    def pt(s, S, w):
        S = np.asarray(S, float); K = bspline_basis(s.n + 1, S); b, t, xc = K @ s.B, K @ s.T, K @ s.xc; zb = s.foot(b[:, 0], b[:, 1]) - .004; b3 = np.c_[b, zb]; t3 = np.c_[t, s.roof(t[:, 0], t[:, 1])]; _, n = plan(s.B, S); m = (b3 + t3) / 2 + np.c_[n * s.belly, 0 * zb]; lo = b3 + (b3 - m) * s.low
        V = np.stack([lo, m, t3, np.c_[xc, 0 * xc, s.roof(xc, 0 * xc)]], 1); wf = smooth(.5, .95, np.abs(n[:, 0])); D = np.stack([0 * xc, 0 * xc + .17, s.bend[0] + s.bend[1] * wf, 0 * xc], 1); return ribs(V, D, w, s.roof)
    def sheet(s, spans, fine=1.0): f = np.linspace(0, 1, 10)[1:]; return skin(s.pt, dense(s.B, [(a, b, h * fine) for a, b, h in spans]), np.r_[np.linspace(0, .97, 7), np.linspace(1, 1.96, 5), np.linspace(2, 2.95, 7), np.linspace(3, 3.95, 6), 4 + f ** 1.15 * (1 - 1e-9)])
    def maps(s):
        if s._m is None:
            P = s.pt(np.linspace(0, s.n, 281), np.linspace(.2, 3, 90)); a, b, c = P[:80].reshape(-1, 3), P[70:215].reshape(-1, 3), P[205:].reshape(-1, 3); m = lambda q: np.concatenate([q, q * [1, -1, 1]]); s._m = filled(m(a)[:, 1:], m(a)[:, 0]), filled(b[:, [0, 2]], b[:, 1]), filled(m(c)[:, 1:], m(c)[:, 0])
        return s._m
    def windx(s, y, z): return s.maps()[0](np.asarray(y, float), np.asarray(z, float))
    def sidey(s, x, z): return s.maps()[1](np.asarray(x, float), np.asarray(z, float))
    def rearx(s, y, z): return s.maps()[2](np.asarray(y, float), np.asarray(z, float))
    def rib(s, S, z): P = s.pt(np.array([float(S)]), np.linspace(0, 3, 80))[0]; return np.interp(z, P[:, 2], P[:, 0]), np.interp(z, P[:, 2], P[:, 1])

# ---- Helpers for cutting ----
xz = lambda p: p[:, [0, 2]]; xy = lambda p: p[:, [0, 1]]; yz = lambda p: p[:, [1, 2]]; big = 9.0
def when(cond, d): return np.where(cond, d, big)
def inner(e): P, N, U = e; k = ~((np.abs(P[:, 0, 1]) < 1e-5) & (np.abs(P[:, 1, 1]) < 1e-5)); return P[k], N[k], U[k]
def near(e, f, tol=.010): P, N, U = e; k = (np.abs(f(P[:, 0], U[:, 0])) < tol) & (np.abs(f(P[:, 1], U[:, 1])) < tol); return P[k], N[k], U[k]
def facing(n): a = np.abs(n); side = (a[:, 1] > .60) & (a[:, 0] < .76); return side, ~side & (a[:, 0] > .70)
def tagged(w, e):
    """Walls of a cut get the side of the atlas of the panel they belong to, written into their uv."""
    s, f = facing(e[1].mean(1)); U = w.U.copy(); U[..., 0] = np.tile(np.where(s, 100, np.where(f, 200, 300)), 2)[:, None]; return Soup(w.P, w.N, U)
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
    q = np.vstack([p, p[:1]]) if closed else p; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; n = max(4, int(l[-1] / step)); t = np.linspace(0, l[-1], n + 1); t = t[:-1] if closed else t; return np.stack([np.interp(t, l, q[:, k]) for k in range(q.shape[1])], 1)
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
def punch(soup, poly, proj=xz, where=None, vec=None, lip=.02):
    """Hole with the exact shape of a small convex outline, however large the triangles are: the surface is first cut along every edge of it. Returns the removed patch, the rest and the turned-in edge."""
    q = np.asarray(poly, float); m = q.mean(0); lo, hi = q.min(0) - .002, q.max(0) + .002; T = proj(soup.P.reshape(-1, 3)).reshape(-1, 3, 2); k = ((T.min(1) < hi) & (T.max(1) > lo)).all(1)
    if where is not None: k &= where(soup.P.mean(1))
    a, far = Soup(soup.P[k], soup.N[k], soup.U[k]), Soup(soup.P[~k], soup.N[~k], soup.U[~k]); ed = [(u, v) for u, v in zip(q, np.roll(q, -1, 0)) if np.hypot(*(v - u)) > 1e-6]
    def side(u, v): d = v - u; n = np.array([d[1], -d[0]]) / np.hypot(*d); return u, n * np.sign((u - m) @ n + 1e-15)
    ed = [side(u, v) for u, v in ed]
    for u, n in ed: x, y = a.split(lambda p, uv: (proj(p) - u) @ n); a = x + y
    c = proj(a.P.mean(1)); inside = np.max([(c - u) @ n for u, n in ed], 0) < 0; hole, rest = Soup(a.P[inside], a.N[inside], a.U[inside]), Soup(a.P[~inside], a.N[~inside], a.U[~inside])
    if not len(hole): return hole, soup, hole
    return hole, far + rest, wall(hole.flip().edges(), vec=vec, along=-lip).flip() if vec is None else wall(tuple(w[:, ::-1] for w in hole.edges()), vec=vec)
def pocket(poly, at, vec, up):
    """Walls and floor of a small hole: outline in two coordinates, at(q) puts it on the surface, vec leads to the floor, up is the way the floor faces."""
    P = at(np.asarray(poly, float)); Q = P + np.asarray(vec, float); m = P.mean(0); A, B, C, D = P, np.roll(P, -1, 0), np.roll(Q, -1, 0), Q; n = np.cross(B - A, D - A); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; n *= np.sign(((m - A) * n).sum(1, keepdims=True)); W = Soup(np.concatenate([np.stack([A, B, C], 1), np.stack([A, C, D], 1)]), np.repeat(np.concatenate([n, n])[:, None], 3, 1), np.zeros((2 * len(P), 3, 2))); c = Q.mean(0); F = Soup(np.stack([np.tile(c, (len(P), 1)), D, C], 1), np.tile(np.asarray(up, float), (len(P), 3, 1)), np.zeros((len(P), 3, 2))); return fix(W + F)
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

# ---- Box arches ----
class Arch:
    """Wheel opening (superellipse with straight sides below its centre) and the separate box over it: outline poly round (cx, 0), corner bends r,
    the outer face stands at flank(x, z). z0, z1: where the box ends in front and behind (on the bumper or on the sill)."""
    def __init__(s, cx, a, zc, b, poly, r, z0, z1, flank, lip=.018, e=2.25, slope=.022, flange=.020):
        s.cx, s.a, s.zc, s.b, s.poly, s.r, s.z0, s.z1, s.flank, s.lip, s.e, s.slope, s.flange = cx, a, zc, b, poly, r, z0, z1, flank, lip, e, slope, flange
    def f_open(s, grow=0.0):
        def f(p, u=None): x, z = np.abs(p[:, 0] - s.cx), p[:, 2] - s.zc; a, b = s.a + grow, s.b + grow; q = (np.abs(x / a) ** s.e + np.abs(np.maximum(z, 0) / b) ** s.e) ** (1 / s.e); return np.where((p[:, 1] > .40) & (np.abs(p[:, 0] - s.cx) < .75), np.where(z < 0, x - a, (q - 1) * min(a, b)), big)
        return f
    def outline(s): return rounded(s.poly, s.r, 8) + [s.cx, 0]
    def f_box(s): poly = s.outline(); return lambda p, u=None: when(p[:, 1] > .40, poly_sdf(xz(p), poly) + .004)
    def path(s, n=64, z0=None, z1=None):
        """Edge of the opening from the front over the top to the rear, and the matching points on the outline of the box."""
        z0, z1 = s.z0 if z0 is None else z0, s.z1 if z1 is None else z1; ph = np.linspace(0, math.pi, 400); c, k_ = np.cos(ph), np.sin(ph); k = 2 / s.e; O = np.c_[s.a * np.sign(c) * np.abs(c) ** k, s.b * np.abs(k_) ** k]; z = np.linspace(-.18, 0, 60)[:-1]; O = np.concatenate([np.c_[np.full(59, s.a), z], O, np.c_[np.full(59, -s.a), z[::-1]]]) + [s.cx, s.zc]
        G = s.outline(); G = np.concatenate([np.linspace(G[i], G[i + 1], 40, endpoint=False) for i in range(len(G) - 1)] + [G[-1:]])
        def run(X):
            f = X[:, 0] > s.cx; X = X[np.where(f, X[:, 1] >= z0, X[:, 1] >= z1)].copy(); X[0, 1], X[-1, 1] = z0, z1; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; t = np.linspace(0, l[-1], n); return np.c_[np.interp(t, l, X[:, 0]), np.interp(t, l, X[:, 1])]
        def match(G, O):
            """Outline points straight out from the opening: the same direction from the middle of the wheel."""
            c0 = np.array([s.cx, s.zc - .05]); ag = np.unwrap(np.arctan2(G[:, 1] - c0[1], G[:, 0] - c0[0])); ao = np.unwrap(np.arctan2(O[:, 1] - c0[1], O[:, 0] - c0[0])); m = np.maximum.accumulate(ag); ao = ag[0] + (ao - ao[0]) / (ao[-1] - ao[0]) * (ag[-1] - ag[0]); return np.c_[np.interp(ao, m, G[:, 0]), np.interp(ao, m, G[:, 1])]
        O = run(O); return O, match(run(G), O) if n != 400 else run(G)
    def build(s, sidey, n=72):
        """The box: rolled lip, flat outer face, steep side, and a flange that lies on the body for the screws. Also gives the line of the screws."""
        O, Q = s.path(n); d = Q - O; L = np.linalg.norm(d, axis=1, keepdims=True); d /= L; T = np.gradient(Q, axis=0); nq = np.c_[T[:, 1], -T[:, 0]]; nq /= np.linalg.norm(nq, axis=1, keepdims=True); nq *= np.sign((nq * d).sum(1, keepdims=True)); R = Q - nq * np.minimum(s.slope, L * .45); c3 = lambda q, y: np.c_[q[:, 0], y, q[:, 1]]; sy = lambda q: sidey(q[:, 0], np.clip(q[:, 1], .215, None)); E = Q + nq * s.flange; fl = s.flank
        V = np.stack([c3(O, fl(*O.T) - s.lip), c3(O, fl(*O.T)), c3(R, fl(*R.T)), c3(Q, sy(Q) + .0035), c3(E, sy(E) + .0030), c3(E, sy(E) - .004)], 1); D = np.tile([0, .0045, .0045, .0035, .0012, 0], (len(O), 1)); return loft(V, D, rows([1, 2, 2, 1, 1], [3, 3, 2, 2]), (0, 1, 0)), c3(O, fl(*O.T)), c3(Q + nq * s.flange * .55, sy(Q + nq * s.flange * .55) + .0032)

# ---- Small parts built flat and bent on ----
def slats(on, a0, a1, zs, deep=.024, thick=.0085, lean=.004, c0=-.004, step=.045, rise=0.0):
    """Horizontal bars with rounded noses that follow the bodywork, built flat and bent on. rise: how much they climb outwards per metre."""
    out = []; a = np.linspace(a0, a1, max(2, int((a1 - a0) / step)) + 1); pr = rounded([(c0, -thick / 2), (c0, thick / 2), (c0 - deep, thick / 2 + lean), (c0 - deep, -thick / 2 + lean)], [.0035, .0035, .001, .001], 4); pr = np.vstack([pr, pr[:1]])
    d = np.gradient(pr, axis=0); d[0] = d[-1] = pr[1] - pr[-2]; nr = np.stack([d[:, 1], -d[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-12; nr *= np.sign((nr * (pr - pr.mean(0))).sum())
    for z in zs:
        P = np.stack([np.repeat(a[:, None], len(pr), 1), z + rise * np.abs(a)[:, None] + np.tile(pr[:, 1], (len(a), 1)), np.tile(pr[:, 0], (len(a), 1))], -1); N = np.stack([np.zeros(P.shape[:2]), np.tile(nr[:, 1], (len(a), 1)), np.tile(nr[:, 0], (len(a), 1))], -1); out.append(bend(fix(grid(P, N)), on))
    return cat(*out)
def plate(a0, a1, b0, b1, c, na=24, nb=8, hole=None, nc=1):
    """Flat patch in (a, b, c) facing outwards, optionally with holes given by a distance function of (a, b)."""
    A, B = np.meshgrid(np.linspace(a0, a1, na), np.linspace(b0, b1, nb), indexing='ij'); s = fix(grid(np.stack([A, B, np.full(A.shape, c)], -1), np.tile([0, 0, float(nc)], (*A.shape, 1)))); return s if hole is None else s.split(lambda p, u: hole(p[:, :2]))[1]
def framed(poly, a, b, r, c, n=48, m=3):
    """Flat plate with the outline poly and one round hole at (a, b), as few triangles as possible."""
    p = np.asarray(poly, float) - [a, b]; k = np.arctan2(p[:, 1], p[:, 0]); th = np.sort(np.r_[np.linspace(-math.pi, math.pi, n + 1)[:-1], k]); th = np.r_[th, th[0] + 2 * math.pi]; d = np.stack([np.cos(th), np.sin(th)], 1); q = np.roll(p, -1, 0) - p; t = np.full(len(th), 9.)
    for u, v in zip(p, q): den = d[:, 0] * v[1] - d[:, 1] * v[0]; s_ = (u[0] * v[1] - u[1] * v[0]) / np.where(np.abs(den) < 1e-12, 1e-12, den); w = (u[0] * d[:, 1] - u[1] * d[:, 0]) / np.where(np.abs(den) < 1e-12, 1e-12, den); ok = (s_ > 0) & (w > -1e-9) & (w < 1 + 1e-9); t = np.where(ok, np.minimum(t, s_), t)
    P = np.stack([np.c_[d * (r + (t - r) * f)[:, None] + [a, b], np.full(len(th), c)] for f in np.linspace(0, 1, m)], 1); return fix(grid(P, np.tile([0, 0, 1.], (len(th), m, 1))))
def dish(a, b, ha, hb, depth, c, e=2.0, n=36, m=9, hole=.0):
    """Reflector, open outwards; e = 2 is round, larger is squarish."""
    th = np.linspace(0, 2 * math.pi, n + 1); r = np.linspace(hole, 1, m); k = 2 / e; X = np.sign(np.cos(th)) * np.abs(np.cos(th)) ** k; Y = np.sign(np.sin(th)) * np.abs(np.sin(th)) ** k; T, R = np.meshgrid(np.arange(n + 1), r, indexing='ij'); mix = R ** 2; cx = np.cos(th)[T] * (1 - mix) + X[T] * mix; cy = np.sin(th)[T] * (1 - mix) + Y[T] * mix
    P = np.stack([a + ha * R * cx, b + hb * R * cy, c - depth * (1 - R ** 2)], -1); g = grid(P); return fix(Soup(g.P, g.N * np.sign(g.N[..., 2:3] + 1e-9), g.U))
def meshflat(poly, cell, bar):
    """Fine square mesh, flat in (a, b, 0)."""
    v = np.array(poly); (a0, b0), (a1, b1) = v.min(0), v.max(0); out = []
    for a in np.arange(a0 + cell / 2, a1, cell): out.append(plate(a - bar / 2, a + bar / 2, b0, b1, 0, 2, 2))
    for b in np.arange(b0 + cell / 2, b1, cell): out.append(plate(a0, a1, b - bar / 2, b + bar / 2, .0004, 14, 2))
    return cat(*out)
def tubeb(pts, r, n, on, closed=False): return bend(tube(np.array(pts, float), r, n, closed=closed), on)
def boxb(on, a, b, c, sa, sb, sc, bevel=0.0): return bend(box(a, b, c, sa, sb, sc, bevel), on)
def ball(x, y, z, r, n=14, m=8, sy=1.0, sz=1.0):
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, n + 1), np.linspace(-math.pi / 2, math.pi / 2, m + 1), indexing='ij'); N = np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], -1); return fix(grid(N * r * np.array([1, sy, sz]), N)).move(x, y, z)
def fluted(a0, a1, b0, b1, c, pitch=.0105, amp=.32, nb=2):
    """Lamp glass with upright flutes: they live in the normals only."""
    n = int((a1 - a0) / pitch * 4) + 1; a = np.linspace(a0, a1, n); b = np.linspace(b0, b1, nb); A, B = np.meshgrid(a, b, indexing='ij'); N = np.stack([np.tile((amp * np.sin((a - a0) / pitch * 2 * math.pi))[:, None], (1, nb)), 0 * A, 1 + 0 * A], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); return fix(grid(np.stack([A, B, np.full(A.shape, c)], -1), N))
def ring(items, n, axis='y', start=0.0): return cat(*[items.rot(axis, start + 360 * k / n) for k in range(n)])
def disk(r, y, n=8):
    """Round plate facing +y."""
    s = lathe([(0, y), (r, y)], n); return fix(Soup(s.P, np.tile([0, 1.0, 0], (len(s), 3, 1)), s.U))
def slab(poly, y, t, bevel=0.0): return extrude(poly, y - t / 2, y + t / 2, bevel)
def fix_up(s): N = s.N * np.sign(s.N[..., 2:3] + 1e-9); return fix(Soup(s.P, N, s.U))
def turnto(s, n, up=(0, 0, 1)):
    """Turn a part made along +z so that it stands on a surface with normal n."""
    n = np.asarray(n, float) / np.linalg.norm(n); a = np.cross(up, n); a = a if np.linalg.norm(a) > 1e-6 else np.cross((1, 0, 0), n); a /= np.linalg.norm(a); b = np.cross(n, a); M = np.stack([a, b, n], 1); return Soup(s.P @ M.T, s.N @ M.T, s.U)
def sheet_of(P, t):
    """Closed sheet of thickness t around a grid of points."""
    a = fix_up(grid(P)); return cat(a, a.offset(-t).flip(), wall(a.edges(), along=t))
SCREW = lathe([(0, .0030), (.0030, .0030), (.0050, .0016), (.0056, 0)], 8).rot('x', 90); BOLT = lathe([(0, .0052), (.0046, .0052), (.0054, .0044), (.0054, .0010), (.0092, .0006)], 6).rot('x', 90)

# ---- The round eye ----
def flat(poly, c0, c1, bevel=0.):
    """Plate in (a, b) from depth c0 to c1."""
    s = extrude(poly, c0, c1, bevel); return fix(Soup(s.P[..., [0, 2, 1]], s.N[..., [0, 2, 1]], s.U))

def eye(on, a, b, r, yaw, sink=.036):
    """One round eye: a stepped black funnel leads down to the glass; a deep polished bowl with a shielded bulb behind it. All of it looks the way `yaw` says."""
    c = on(np.array([[a, b, 0.]]))[0]; R = np.radians(yaw); d = np.array([math.cos(R), math.sin(R), 0]); s = np.array([-math.sin(R), math.cos(R), 0]); o = c - d * sink; rl = r - .0055; th = np.linspace(0, 2 * math.pi, 61); mouth = on(np.stack([a + np.cos(th) * r, b + np.sin(th) * r, 0 * th - .0135], 1)); at = lambda q, x: o + d * x + (np.cos(th)[:, None] * s + np.sin(th)[:, None] * np.array([0, 0, 1.])) * q
    base = at(rl, .004); rows_ = [mouth]
    for k in range(1, 5): f = k / 5; g = mouth * (1 - f) + base * f; m = g.mean(0); rows_ += [g, m + (g - m) * .975 - d * .001]     # little steps against stray light
    rows_.append(base); G = np.stack(rows_, 1); out = []
    for i in range(len(rows_) - 1): q = grid(G[:, i:i + 2]); mid = G[:, i:i + 2].mean((0, 1)); q = Soup(q.P, q.N * np.sign(((mid - q.P) * q.N).sum(-1).mean()), q.U); out.append(fix(q))
    bezel = tube(on(np.stack([a + np.cos(th[:-1]) * (r + .0004), b + np.sin(th[:-1]) * (r + .0004), 0 * th[:-1] - .0118], 1)), .0026, 8, closed=True)
    turn = lambda q: q.rot('z', yaw).move(*o); bowl = lathe([(r * .15, -.0610), (r * .28, -.0586), (r * .45, -.0510), (r * .62, -.0405), (r * .80, -.0240), (rl - .0045, -.001)], 40).flip().rot('z', -90); rim = lathe([(rl - .0050, -.002), (rl - .0045, .0045), (rl - .0015, .0062), (rl + .0008, .0040), (rl + .0008, -.002)], 48).rot('z', -90)
    bulb = ball(-.034, 0, 0, .0190, 16, 10); hood = cat(lathe([(0, -.0130), (.0135, -.0142), (.0185, -.0200), (.0195, -.0300), (.0188, -.0300), (.0172, -.0205), (0, -.0150)], 22).rot('z', -90), lathe([(.012, -.0690), (.0225, -.0640), (.0235, -.0560), (.0180, -.0540)], 22).rot('z', -90), *[tube([(-.018, .0185 * math.cos(q), .0185 * math.sin(q)), (-.058, .0215 * math.cos(q), .0215 * math.sin(q))], .0016, 5) for q in (.5, 2.6, 4.71)])
    q = fluted(-rl + .005, rl - .005, -rl + .005, rl - .005, 0, .0125, .20, 11); q = q.split(lambda p, u: np.hypot(p[:, 0], p[:, 1]) - rl + .0050)[0]; k = 1.5; P = np.stack([q.P[..., 2] + .0125 - k * (q.P[..., 0] ** 2 + q.P[..., 1] ** 2), q.P[..., 0], q.P[..., 1]], -1); w = smooth(rl * .30, rl * .42, np.hypot(q.P[..., 0], q.P[..., 1])); N = np.stack([q.N[..., 2], q.N[..., 0] * w + 2 * k * q.P[..., 0], q.N[..., 1] + 2 * k * q.P[..., 1]], -1); glass = fix(Soup(P, N / np.linalg.norm(N, axis=-1, keepdims=True), q.U))
    return cat(*out), cat(turn(cat(bowl, rim, hood)), bezel), turn(bulb), turn(glass), o + d * .03


# ---- Slots in the arches ----
def louvres(A, soup, sg):
    """Slots through the outer face of an arch beside the wheel, sg = -1 behind it, 1 in front of it. Gives the soup and what is dark in them."""
    dark = []; O, G = A.path(400); k = (G[:, 0] - A.cx) * sg > .3; gx = lambda z: np.interp(z, *[q[np.argsort(G[k][:, 1])] for q in (G[k][:, 1], G[k][:, 0])]); k2 = (O[:, 0] - A.cx) * sg > .2; ox = lambda z: np.interp(z, *[q[np.argsort(O[k2][:, 1])] for q in (O[k2][:, 1], O[k2][:, 0])])
    for z in np.arange(.286, .740, .0560):
        z1 = z + .030; a0, a1, b0, b1 = ox(z) + sg * .019, ox(z1) + sg * .019, gx(z) - sg * .030, gx(z1) - sg * .030
        if (b0 - a0) * sg < .034 or z1 > .745: continue
        poly = rounded([(a0, z), (b0, z + .010), (b1, z1 + .010), (a1, z1)], .006, 3); _, soup, _ = punch(soup, poly, xz, lambda m: m[:, 1] > .84); dark.append(pocket(poly, lambda q: np.c_[q[:, 0], A.flank(q[:, 0], q[:, 1]), q[:, 1]], (sg * .004, -.022, .004), (0, 1, 0)))
    return soup, dark

# ---- Wheels, suspension, wings ----
def band(c, w, t):
    """Flat webbing along a curve: half width vector w, half thickness t."""
    T = np.gradient(c, axis=0); n = np.cross(T, w); n /= np.linalg.norm(n, axis=1, keepdims=True); q = [c - w - n * t, c + w - n * t, c + w + n * t, c - w + n * t]; u = w / np.linalg.norm(w); N = [-n, 0 * n + u, n, 0 * n - u]; return cat(*[fix(grid(np.stack([q[i], q[(i + 1) % 4]], 1), np.stack([N[i], N[i]], 1))) for i in range(4)])
def lamp(r, depth, seg=28): return lathe([(r * .16, -depth * .99), (r * .30, -depth * .95), (r * .62, -depth * .70), (r * .86, -depth * .35), (r, 0)], seg).flip().rot('z', -90)   # opens towards +x
def tubering(r, y, t, n): a = np.linspace(0, 2 * math.pi, n + 1)[:-1]; return tube(np.stack([np.cos(a) * r, np.full(n, y), np.sin(a) * r], 1), t, 5, closed=True)
def wall_letters(t, size, r0, y, start, walls):
    """Raised letters on the tyre wall, bent round the axle. walls: radii and the height of the wall there."""
    s, _ = I.letters(t, size, .0012, .0003, font='.cache/fonts/saira-condensed-latin-800-normal.ttf', track=60); r = r0 + s.P[..., 1]; a = start + s.P[..., 0] / r0; P = np.stack([np.cos(a) * r, np.interp(r, *walls) + y + s.P[..., 2], np.sin(a) * r], -1); N = np.stack([np.cos(a) * s.N[..., 1] - np.sin(a) * s.N[..., 0], s.N[..., 2], np.sin(a) * s.N[..., 1] + np.cos(a) * s.N[..., 0]], -1); return fix(Soup(P, N, s.U))
def block(R, y, w, l, tw, r0, r1, skew=0.0, tilt=0.0):
    """One tread block: foot at r0, face at r1, turned by the angle tw."""
    a = l / R / 2; c = [(-a, y - w / 2 + skew), (a, y - w / 2 - skew), (a, y + w / 2 - skew), (-a, y + w / 2 + skew)]; q = lambda k: (c[k][1] - y) / w * 2
    pt = lambda r, k, f=1.0: np.array([math.sin(c[k][0] * f + tw) * (r - tilt * max(0, q(k))), y + (c[k][1] - y) * f, math.cos(c[k][0] * f + tw) * (r - tilt * max(0, q(k)))]); T, B = [pt(r1, k, .93) for k in range(4)], [pt(r0, k) for k in range(4)]; tri = []
    for g in ([T[0], T[1], T[2], T[3]], *[[B[k], B[(k + 1) % 4], T[(k + 1) % 4], T[k]] for k in range(4)]): tri += [[g[0], g[1], g[2]], [g[0], g[2], g[3]]]
    P = np.array(tri); n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True); mid = np.array([math.sin(tw), 0, math.cos(tw)]) * (r0 - .01) + [0, y, 0]; fl = ((P.mean(1) - mid) * n).sum(1) < 0; P[fl] = P[fl][:, ::-1]; n[fl] *= -1; return Soup(P, np.repeat(n[:, None], 3, 1), np.zeros((len(P), 3, 2)))
def tyre(R, W, rib, tread, text):
    """Gravel tyre of radius R and width W on a 16 inch rim. rib: radii of thin rings on the wall, tread(R): the blocks."""
    k, q = (R - .203) / (.310 - .203), W / .215; prof = [(.2030, -.096), (.2100, -.1035), (.228, -.1075), (.252, -.1070), (.275, -.1035), (.290, -.0975), (.2985, -.0875), (.3000, -.070), (.3010, 0)]; prof = prof + [(r, -y) for r, y in prof[-2::-1]]; prof = np.array([(.203 + (r - .203) * k, y * q) for r, y in prof]); t = np.linspace(0, 1, len(prof)); prof = np.stack([np.interp(np.linspace(0, 1, 31), t, prof[:, j]) for j in (0, 1)], 1)
    s = lathe(prof, 60); o = prof[prof[:, 1] > .08]; o = o[np.argsort(o[:, 0])]; walls = (o[:, 0], o[:, 1]); side = [tubering(r, float(np.interp(r, *walls)) * sg, .0013, 60) for r in rib for sg in (1, -1)]; mid = .203 + (.2395 - .203) * k; words = [wall_letters(t_, h_, mid, .0002, a, walls) for t_, h_, a in text]
    add('tyre', cat(s, *side, *tread), 'rubber', lambda P, N, U: np.stack([np.arctan2(P[:, 2], P[:, 0]) / (2 * np.pi) + .5, np.clip((np.hypot(P[:, 0], P[:, 2]) - .19) / .13, 0, 1)], 1)); return words
def spring(p0, p1, r=.054, turns=7, wire=.0060):
    t = np.linspace(0, 1, 98); a = t * turns * 2 * math.pi; p0, p1 = np.array(p0, float), np.array(p1, float); ax = p1 - p0; e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); e2 /= np.linalg.norm(e2); return tube(p0 + ax * t[:, None] + r * (np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2), wire, 6)
def suspension(colour='yellow'):
    top_ = (-.018, -.205, .475); add('damper', cat(tube([(0, -.105, .01), (-.006, -.140, .17)], .029, 16), tube([(-.006, -.140, .17), top_], .013, 10), lathe([(0, .004), (.050, .004), (.058, 0), (.050, -.006), (0, -.006)], 20).rot('x', 90).rot('x', 12).move(-.0045, -.132, .135)), 'alu'); add('spring', spring((-.005, -.135, .142), top_), colour)
    add('arms', cat(tube([(0, -.07, -.085), (.03, -.40, -.050)], .017, 8), tube([(.01, -.09, -.085), (-.26, -.38, -.050)], .015, 8), tube([(0, -.07, 0), (0, -.44, .018)], .015, 10), tube([(-.10, -.08, .02), (-.11, -.42, .03)], .010, 8), lathe([(.0, -.115), (.036, -.12), (.043, -.16), (.034, -.20), (.017, -.22)], 16)), 'black_plastic')
def aerofoil(chord, thick, camber, n=18):
    t = (1 - np.cos(np.linspace(0, math.pi, n))) / 2; yt = 5 * thick * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); yc = -camber * 4 * t * (1 - t); return np.concatenate([np.stack([-t, yc + yt], 1), np.stack([-t, yc - yt], 1)[-2:0:-1]]) * chord
def wing_plane(x, z, chord, thick, camber, deg, half):
    """Aerofoil across the car; uv carries (across, along the chord) for the lettering, 9 on the lower side."""
    a = aerofoil(chord, thick, camber); a = np.vstack([a, a[:1]]); d = np.gradient(a, axis=0); d[0] = d[-1] = a[1] - a[-2]; n = np.stack([d[:, 1], -d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign((n * (a - a.mean(0))).sum(1).mean()); y = np.linspace(-half, half, 5)
    P = np.stack([np.tile(a[:, 0], (5, 1)), np.repeat(y[:, None], len(a), 1), np.tile(a[:, 1], (5, 1))], -1); N = np.stack([np.tile(n[:, 0], (5, 1)), 0 * P[..., 1], np.tile(n[:, 1], (5, 1))], -1); s = fix(grid(P, N)); U = np.stack([s.P[..., 1], -s.P[..., 0] / chord], -1); up = s.N.mean(1)[:, 2] > 0; U[~up] = (9, 9); return Soup(s.P, s.N, U).rot('y', deg).move(x, 0, z)

# ---- Panels in the cockpit ----
class Face:
    """A sloping panel facing the driver: foot and head in (x, z), points on it by y and height."""
    def __init__(s, a, b): s.a, s.b = np.array(a, float), np.array(b, float); d = s.b - s.a; d /= np.linalg.norm(d); s.up = np.array([d[0], 0, d[1]]); s.n = np.array([-d[1], 0, d[0]]); s.deg = math.degrees(math.atan2(d[0], d[1]))
    def __call__(s, y, z, out=0.): t = (z - s.a[1]) / (s.b[1] - s.a[1]); return np.array([s.a[0] + (s.b[0] - s.a[0]) * t, y, z]) + s.n * out
    def put(s, soup, y, z, out=0.): """A part made along +z, x to the driver's right."""; M = np.stack([[0, -1., 0], s.up, s.n], 1); return fix(Soup(soup.P @ M.T + s(y, z, out), soup.N @ M.T, soup.U))
def round_(prof, n=36): return lathe(prof, n).rot('x', 90)      # (radius, height) round the z axis

# ---- Livery atlas: 820 pixels per metre on every side of the car; left, right, top one below the other, front and rear side by side ----
PX = 1 / 4096; PM = 820; S0 = PM * PX; XM, ZM, YM, EM = 2.16, 1.385, .81, .935
LAY = {'left': (12, 8), 'right': (12, 1000), 'top': (12, 1985), 'front': (12, 3325), 'rear': (1560, 3325)}; ZF, ZR = .80, 1.03
def sgn_side_uv(P, N, U): q = P.reshape(-1, 3, 3).mean(1)[:, 1].repeat(3) >= 0; return np.stack([np.where(q, XM - P[:, 0], XM + P[:, 0]) * S0 + LAY['left'][0] * PX, 1 - ((ZM - P[:, 2]) * S0 + np.where(q, LAY['left'][1], LAY['right'][1]) * PX)], 1)
def end_uv(P, N, U): f = P[:, 0] > 0; return np.stack([np.where(f, (P[:, 1] + EM) * S0 + LAY['front'][0] * PX, (EM - P[:, 1]) * S0 + LAY['rear'][0] * PX), 1 - (np.where(f, ZF - P[:, 2], ZR - P[:, 2]) * S0 + LAY['front'][1] * PX)], 1)
def top_uv(P, N, U): return np.stack([(XM - P[:, 0]) * S0 + LAY['top'][0] * PX, 1 - ((YM - P[:, 1]) * S0 + LAY['top'][1] * PX)], 1)
def pick(P, N, U, side, end): r = top_uv(P, N, U); a, b = sgn_side_uv(P, N, U), end_uv(P, N, U); r[side] = a[side]; r[end] = b[end]; return r
def paint_uv(P, N, U):
    """Left, right, top, front or rear of the atlas, by the direction every triangle faces."""
    side, end = facing(N.reshape(-1, 3, 3).mean(1)); side, end = side.repeat(3), end.repeat(3); t = U[:, 0] > 90; side, end = np.where(t, U[:, 0] < 150, side), np.where(t, (U[:, 0] > 150) & (U[:, 0] < 250), end); return pick(P, N, U, side, end)
def sheet_uv(s0, s1, w0):
    """For the big skins: the borders between the sides of the atlas follow the ribs and rows of the sheet, so they are straight lines."""
    def f(P, N, U):
        m = U.reshape(-1, 3, 2).mean(1); t = m[:, 0] > 90; front = m[:, 0] < s0 if s0 else np.zeros(len(m), bool); rear = m[:, 0] > s1; tp = m[:, 1] > w0; side = np.where(t, m[:, 0] < 150, ~front & ~rear & ~tp); end = np.where(t, (m[:, 0] > 150) & (m[:, 0] < 250), (front | rear) & ~tp); return pick(P, N, U, side.repeat(3), end.repeat(3))
    return f
def round_uv(P, N, U):
    """For bumpers and other things that go round the corner: never the top."""
    a = np.abs(N.reshape(-1, 3, 3).mean(1)); c = np.abs(P.reshape(-1, 3, 3).mean(1)); end = np.where(a[:, 2] > .8, c[:, 0] - 1.10 > c[:, 1], a[:, 0] > a[:, 1]).repeat(3); return pick(P, N, U, ~end, end)
PATCH = {'base': 60, 'accent': 180, 'dark': 300, 'light': 420}
def patch_uv(name): y = PATCH[name]; return lambda P, N, U: np.tile([[3825 * PX, 1 - y * PX]], (len(P), 1))     # plain colours in the right-hand column
