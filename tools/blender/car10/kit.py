"""Tools for bodies of folded steel: ribs with straight legs and small bends, panels with real gaps, box arches with a screwed flange,
round lamp eyes. Used by number 10 and number 63. Car axes as in carlib: X forward, Y left, Z up, origin on the ground midway between the axles.
The method is the one of number 30 (car30/shape.py, car30/body.py); here every function gets the surfaces it works on."""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import math
import numpy as np
from scipy.interpolate import CubicSpline, LinearNDInterpolator, NearestNDInterpolator, RegularGridInterpolator
import carlib
from carlib import *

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
SCREW = lathe([(0, .0030), (.0030, .0030), (.0050, .0016), (.0056, 0)], 8).rot('x', 90); BOLT = lathe([(0, .0052), (.0046, .0052), (.0054, .0044), (.0054, .0010), (.0090, .0010), (.0096, 0)], 6).rot('x', 90)
