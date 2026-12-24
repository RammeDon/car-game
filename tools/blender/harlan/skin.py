"""The outer skin of a Harlan: one smooth spline sheet for the left half of the car, with everything pressed into it by formulas (creases,
arches, the fold in the bonnet), cut into panels afterwards. Made after number 6, but the sheet starts dense everywhere and is thinned out
once it is cut, which is quicker. Car axes: X forward, Y left, Z up, origin on the ground midway between the axles."""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from carlib import Soup, bspline_basis, cat, fix, grid, smooth, wall
from numba import njit

@njit(cache=True)
def _thin(P, N, F, bd, line, cosA, cosB, dev, longest, seed, first):
    """Walks over the points and moves each one into a neighbour where nobody sees it: faces keep facing the true way, outlines keep their line, the light at the old point stays."""
    np.random.seed(seed); n, m = len(P), len(F); head = np.full(n, -1); nxt = np.full(3 * m, -1); alive = np.ones(m, np.bool_); drift = np.zeros(n)
    for f in range(m):
        for k in range(3): c = 3 * f + k; v = F[f, k]; nxt[c] = head[v]; head[v] = c
    off = 0.; nb, cn, fs = np.empty(96, np.int64), np.empty(96, np.int64), np.empty(96, np.int64); lim = first
    for it in range(60):
        done = 0; order = np.random.permutation(n)
        for v in order:
            if head[v] < 0 or line[v] == -2 or (line[v] >= 0 and bd[v]): continue
            nn = nf = 0; c = head[v]; ok = True; prev = -1
            while c >= 0:   # faces and neighbours round v
                f = c // 3; nx = nxt[c]
                if not alive[f]: # drop dead corners from the list
                    if prev < 0: head[v] = nx
                    else: nxt[prev] = nx
                    c = nx; continue
                if nf >= 90: ok = False; break
                fs[nf] = f; nf += 1
                for k in range(3):
                    q = F[f, k]
                    if q == v: continue
                    hit = False
                    for j in range(nn):
                        if nb[j] == q: cn[j] += 1; hit = True; break
                    if not hit: nb[nn] = q; cn[nn] = 1; nn += 1
                    if nn >= 94: ok = False; break
                prev = c; c = nx
            if not ok or nf == 0: continue
            onb, onl = bd[v], line[v] >= 0; a = b = -1; cnt = 0
            if onb or onl:
                for j in range(nn):
                    if (onb and cn[j] == 1) or (onl and line[nb[j]] == line[v]):
                        cnt += 1
                        if a < 0: a = nb[j]
                        else: b = nb[j]
                if cnt != 2: continue
            else:
                if any_one(cn, nn): continue
            worst, slim = 1., 1.
            for i in range(nf): i0, i1, i2 = F[fs[i], 0], F[fs[i], 1], F[fs[i], 2]; gx, gy, gz, A0, l0 = normal(P, i0, i1, i2); worst = min(worst, gx * N[i0, 0] + gy * N[i0, 1] + gz * N[i0, 2], gx * N[i1, 0] + gy * N[i1, 1] + gz * N[i1, 2], gx * N[i2, 0] + gy * N[i2, 1] + gz * N[i2, 2]); slim = min(slim, A0 / (l0 * l0 + 1e-15))
            least = max(.2, min(cosA, worst - (2e-3 if onl else 1e-4)))
            # try the neighbours, nearest first
            used = 0
            while used < min(nn, 7):
                best, bl = -1, 1e9
                for j in range(nn):
                    if cn[j] > 0:
                        q = nb[j]; l = (P[v, 0] - P[q, 0]) ** 2 + (P[v, 1] - P[q, 1]) ** 2 + (P[v, 2] - P[q, 2]) ** 2
                        if l < bl: bl = l; best = j
                if best < 0 or bl > lim * lim: break
                w = nb[best]; shared = cn[best]; cn[best] = -shared; used += 1
                if (onb or onl) and w != a and w != b: continue
                if onb and not bd[w]: continue
                if onb or onl:
                    o = b if w == a else a; dx, dy, dz = P[o, 0] - P[w, 0], P[o, 1] - P[w, 1], P[o, 2] - P[w, 2]; l2 = dx * dx + dy * dy + dz * dz + 1e-18; ex, ey, ez = P[v, 0] - P[w, 0], P[v, 1] - P[w, 1], P[v, 2] - P[w, 2]; t = (ex * dx + ey * dy + ez * dz) / l2
                    if t < 0 or t > 1: continue
                    off = math.sqrt((ex - t * dx) ** 2 + (ey - t * dy) ** 2 + (ez - t * dz) ** 2)
                    if off + drift[v] > dev: continue
                    if abs(P[v, 1]) < 1e-6 and abs(P[w, 1]) > 1e-6: continue
                    if abs(P[v, 1]) < 1e-6 and abs(P[o, 1]) > 1e-6: continue
                # neighbours in common: exactly the corners of the faces that vanish
                com = 0; c = head[w]; seen = 0
                for j in range(nn):
                    q = nb[j]
                    if q == w: continue
                    c = head[w]; hit = False
                    while c >= 0:
                        f = c // 3
                        if alive[f] and (F[f, 0] == q or F[f, 1] == q or F[f, 2] == q): hit = True; break
                        c = nxt[c]
                    if hit: com += 1
                if com != shared: continue
                good, inside = True, False
                for i in range(nf):
                    f = fs[i]; i0, i1, i2 = F[f, 0], F[f, 1], F[f, 2]
                    if i0 == w or i1 == w or i2 == w: continue
                    j0 = w if i0 == v else i0; j1 = w if i1 == v else i1; j2 = w if i2 == v else i2; hx, hy, hz, A1, l1 = normal(P, j0, j1, j2)
                    d1 = min(hx * N[j0, 0] + hy * N[j0, 1] + hz * N[j0, 2], hx * N[j1, 0] + hy * N[j1, 1] + hz * N[j1, 2], hx * N[j2, 0] + hy * N[j2, 1] + hz * N[j2, 2])
                    lean = min(.42, .0018 / (A1 / (l1 + 1e-9) + 1e-9)); lean = max(1 - cosA, .5 * lean * lean)   # narrow faces along a crease may lean further: what counts is the distance
                    if l1 > longest or d1 < min(least, 1 - lean) or A1 / (l1 * l1 + 1e-15) < min(.05, slim * .9): good = False; break
                    # where the old point comes to lie on the new faces
                    if not inside:
                        ax, ay, az = P[j1, 0] - P[j0, 0], P[j1, 1] - P[j0, 1], P[j1, 2] - P[j0, 2]; bx, by, bz = P[j2, 0] - P[j0, 0], P[j2, 1] - P[j0, 1], P[j2, 2] - P[j0, 2]; cx, cy, cz = P[v, 0] - P[j0, 0], P[v, 1] - P[j0, 1], P[v, 2] - P[j0, 2]
                        d00, d01, d11, d20, d21 = ax * ax + ay * ay + az * az, ax * bx + ay * by + az * bz, bx * bx + by * by + bz * bz, cx * ax + cy * ay + cz * az, cx * bx + cy * by + cz * bz; den = d00 * d11 - d01 * d01 + 1e-20; s = (d11 * d20 - d01 * d21) / den; t = (d00 * d21 - d01 * d20) / den
                        if s > -.02 and t > -.02 and s + t < 1.02:
                            inside = True; r = 1 - s - t; nx_, ny_, nz_ = N[j0, 0] * r + N[j1, 0] * s + N[j2, 0] * t, N[j0, 1] * r + N[j1, 1] * s + N[j2, 1] * t, N[j0, 2] * r + N[j1, 2] * s + N[j2, 2] * t; nl = math.sqrt(nx_ * nx_ + ny_ * ny_ + nz_ * nz_) + 1e-12
                            if (nx_ * N[v, 0] + ny_ * N[v, 1] + nz_ * N[v, 2]) / nl < cosB or abs(cx * hx + cy * hy + cz * hz) > dev: good = False; break
                if not good or (not inside and not onb): continue
                for i in range(nf): # do it
                    f = fs[i]
                    if F[f, 0] == w or F[f, 1] == w or F[f, 2] == w: alive[f] = False; continue
                    for k in range(3):
                        if F[f, k] == v: F[f, k] = w; c = 3 * f + k; nxt[c] = head[w]; head[w] = c
                head[v] = -1; drift[w] = max(drift[w], drift[v] + off + 1e-6) if (onb or onl) else drift[w]; done += 1; break
        if lim >= longest and done < max(3, n * .0004): break
        lim = min(longest, lim * 1.3)
    return F, alive
@njit(cache=True)
def any_one(cn, nn):
    for j in range(nn):
        if cn[j] != 2: return True
    return False
@njit(cache=True)
def normal(P, a, b, c):
    ux, uy, uz = P[b, 0] - P[a, 0], P[b, 1] - P[a, 1], P[b, 2] - P[a, 2]; vx, vy, vz = P[c, 0] - P[a, 0], P[c, 1] - P[a, 1], P[c, 2] - P[a, 2]; x, y, z = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx; A = math.sqrt(x * x + y * y + z * z); wx, wy, wz = vx - ux, vy - uy, vz - uz; l = math.sqrt(max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz)); k = 1 / (A + 1e-15); return x * k, y * k, z * k, A, l

def fewer(s, angle=4., dev=.0004, light=1.6, longest=.16, line_of=None, seams=False, uv=None, line_at=None):
    """Same surface with far fewer triangles. angle: how far a face may lean from the true normals at its corners. dev: how far an outline may move. seams: jumps in uv are kept."""
    if uv is not None: s = Soup(s.P, s.N, uv(s.P.reshape(-1, 3), s.N.reshape(-1, 3), s.U.reshape(-1, 2)).reshape(-1, 3, 2)); seams = True
    if len(s) < 8: return s
    pk = np.round(s.P.reshape(-1, 3) / 2e-6).astype(np.int64); nk = np.round(s.N.reshape(-1, 3) * 40).astype(np.int64); key = np.c_[pk, np.round(s.U.reshape(-1, 2) * 1e5).astype(np.int64)] if seams else pk
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P, N, U = s.P.reshape(-1, 3)[first].copy(), s.N.reshape(-1, 3)[first].copy(), s.U.reshape(-1, 2)[first]; F = inv.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])].copy(); n = len(P)
    E, c = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0, return_counts=True); bd = np.zeros(n, bool); bd[E[c == 1].ravel()] = True; line = np.asarray(line_of(U) if line_of else line_at(P), np.int64).copy() if line_of or line_at else np.full(n, -1); line[np.unique(E[c > 2].ravel())] = -2
    if seams: _, i, c = np.unique(pk[first], axis=0, return_inverse=True, return_counts=True); line[c[i.ravel()] > 1] = -2
    F, alive = _thin(P, N, F.astype(np.int64), bd, line, math.cos(math.radians(angle)), math.cos(math.radians(light)), dev, longest, 1, .006); F = F[alive]; return fix(Soup(P[F], N[F], U[F]))

class Skin:
    """ctrl: control points (ribs, rows, 3), ribs from the front centre round the left side to the rear centre, rows from the lower edge to the centre line on top."""
    def __init__(s, ctrl, swell=lambda P: P, creases=()):
        s.K, s.NV = ctrl.shape[:2]; m = np.array([1, -1, 1.]); c = np.concatenate([ctrl[2:3] * m, ctrl[1:2] * m, ctrl, ctrl[-2:-1] * m, ctrl[-3:-2] * m]); s.c = np.concatenate([2 * c[:, :1] - c[:, 1:2], c, c[:, -2:-1] * m], 1); s.swell, s.creases, s.lines, s.poles = swell, creases, [], []
        U, V = np.meshgrid(np.linspace(0, s.K - 1, 233), np.linspace(s.NV - 7, s.NV - 1, 61), indexing='ij'); G = swell(s.spline(U, V)).reshape(-1, 3)
        for u in (0, s.K - 1): # the first and the last rib end on the centre line itself: there the normal comes from a smooth patch of the roof
            q = float(s.spline(np.array([u * 1.]), np.array([s.NV - 1.]))[0, 0]); a, b = G[:, 0] - q, G[:, 1]; k = np.hypot(a, b) < .27; a, b = a[k], b[k]; s.poles.append((q, np.linalg.lstsq(np.stack([a * 0 + 1, a, a * a, a ** 3, b * b, a * b * b], 1), G[k, 2], rcond=None)[0]))
    def spline(s, u, v):
        def w(t, n): i = np.clip(np.floor(t).astype(int), 1, n - 3); f = t - i; return i, np.stack([(1 - f) ** 3, 3 * f ** 3 - 6 * f ** 2 + 4, -3 * f ** 3 + 3 * f ** 2 + 3 * f + 1, f ** 3], -1) / 6
        i, a = w(u + 2, s.c.shape[0]); j, b = w(v + 1, s.c.shape[1]); out = 0.
        for p in range(4):
            for q in range(4): out = out + (a[..., p] * b[..., q])[..., None] * s.c[i + p - 1, j + q - 1]
        return out
    def __call__(s, u, v):
        """Points and true normals of the finished skin."""
        f = lambda a, b: s.swell(s.spline(a, b)); e = .010; P = f(u, v); N = np.cross(f(u + e, v) - f(u - e, v), f(u, v + e) - f(u, v - e)); mid = (u <= 0) | (u >= s.K - 1) | (v >= s.NV - 1); N[mid, 1] = 0; P[mid, 1] = 0; N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
        for c, q in s.poles:
            d = np.hypot(P[:, 0] - c, P[:, 1]); m = (d < .24) & (v > s.NV - 7)
            if m.any(): a, b = P[m, 0] - c, P[m, 1]; n = np.stack([-(q[1] + 2 * q[2] * a + 3 * q[3] * a * a + q[5] * b * b), -(2 * q[4] * b + 2 * q[5] * a * b), np.ones(len(a))], 1); w = smooth(.24, .12, d[m])[:, None]; n = n / np.linalg.norm(n, axis=1, keepdims=True) * w + N[m] * (1 - w); N[m] = n / np.linalg.norm(n, axis=1, keepdims=True)
        apex = v >= s.NV - 1; N[apex] = np.where(N[apex][..., 2:] < 0, -1, 1) * N[apex]; return P, N
    def sheet(s, step=.010, cuts=()):
        """The skin as triangles about `step` wide, with edges exactly on every crease and every line in cuts(p, u)."""
        n = 4; G = s.swell(s.spline(*np.meshgrid(np.arange(0, s.K - .9, 1 / n), np.arange(0, s.NV - .9, 1 / n), indexing='ij'))); du = np.linalg.norm(np.diff(G, axis=0), axis=-1); dv = np.linalg.norm(np.diff(G, axis=1), axis=-1); tick = lambda d: np.concatenate([[0.], *[np.linspace(i, i + 1, max(1, math.ceil(q / step)) + 1)[1:] for i, q in enumerate(d)]])
        tu = tick([np.percentile(du[n * i:n * i + n].sum(0), 60) for i in range(s.K - 1)]); tv = tick([np.percentile(dv[:, n * i:n * i + n].sum(1), 60) for i in range(s.NV - 1)]); T = np.stack(np.meshgrid(tu, tv, indexing='ij'), -1); P, N = s(T[..., 0].ravel(), T[..., 1].ravel()); out = grid(P.reshape(len(tu), len(tv), 3), N.reshape(len(tu), len(tv), 3), T)
        s.lines.clear(); key = lambda q: np.unique(np.round(q.U.reshape(-1, 2) * 1e6).astype(np.int64) @ np.array([1 << 28, 1]))
        for f in s.creases: a, b = out.split(f); s.lines.append(np.intersect1d(key(a), key(b)) if len(a) and len(b) else np.zeros(0, np.int64)); out = a + b
        for f in cuts: a, b = out.split(f); out = a + b
        return s.again(out) if len(s.creases) or len(cuts) else fix(out)
    def again(s, q):
        """Put every point back onto the true skin (cuts run along straight chords)."""
        u = q.U.reshape(-1, 2); k, i = np.unique(np.round(u * 1e6).astype(np.int64) @ np.array([1 << 28, 1]), return_index=True); j = np.searchsorted(k, np.round(u * 1e6).astype(np.int64) @ np.array([1 << 28, 1])); P, N = s(u[i, 0], u[i, 1]); return fix(Soup(P[j], N[j], q.U))
    def line_of(s, U):
        k = np.round(U * 1e6).astype(np.int64) @ np.array([1 << 28, 1]); out = np.full(len(k), -1)
        for i, q in enumerate(s.lines): m = np.isin(k, q); out[m & (out >= 0)] = -2; out[m & (out == -1)] = i
        return out
    def fewer(s, q, angle=4., dev=.0004, light=1.6, **k): return fewer(q, angle, dev, light, line_of=s.line_of, **k)

class Caster:
    """Finds points on the uncut skin."""
    def __init__(s, soup):
        from mathutils.bvhtree import BVHTree
        P = soup.P.reshape(-1, 3); s.t = BVHTree.FromPolygons([tuple(q) for q in P], np.arange(len(P)).reshape(-1, 3).tolist()); s.N = soup.N
    def __call__(s, o, d):
        from mathutils import Vector
        h = s.t.ray_cast(Vector(o), Vector(d))
        if h[0] is None: raise ValueError(f'nothing at {o}')
        # smooth normal of the skin, not of the triangle
        n = s.N[h[2]].mean(0); n /= np.linalg.norm(n); return np.array(h[0]), n * (-np.sign(n @ np.array(d)) or 1)
    side = lambda s, x, z: s((x, 2, z), (0, -1, 0)); top = lambda s, x, y: s((x, abs(y), 3), (0, 0, -1)); front = lambda s, y, z: s((4, abs(y), z), (-1, 0, 0)); back = lambda s, y, z: s((-4, abs(y), z), (1, 0, 0))
    def near(s, p):
        from mathutils import Vector
        h = s.t.find_nearest(Vector(p)); return np.array(h[0]), np.array(h[1])

def net(plan, side, front, rear, shoulder, foot, head, roof, crown, fold, wf, wr, bow, belly, pw, top_row, knee=.6):
    """Control points from drawings: plan line; profiles of side, nose and tail as (height, inset); height of the shoulder; foot and head of the glass; roof line; where the ribs meet the middle of the roof."""
    K = len(plan); at = lambda k, t: np.interp(k, *t) if isinstance(t, tuple) else t; d = np.gradient(plan, axis=0); d[0] = (0, 1); d[-1] = (0, -1); nr = np.stack([d[:, 1], -d[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True); C = []
    for k in range(K):
        x, y = plan[k]; f_, r_ = at(k, wf), at(k, wr); ws = 1 - f_ - r_; zs = np.interp(x, *shoulder); rib = []
        for (zS, iS), (zF, iF), (zR, iR) in zip(side, front, rear):
            if zS > knee: zS = knee + (zS - knee) * (zs - knee) / (top_row - knee)
            z, i = zS * ws + zF * f_ + zR * r_, iS * ws + iF * f_ + iR * r_; rib.append(np.array([x - nr[k, 0] * i, y - nr[k, 1] * i, z]))
        a, e, t = rib[-1], foot[k], head[k]; b = at(k, bow); shelf = lambda f: np.array([a[0] + (e[0] - a[0]) * f, a[1] + (e[1] - a[1]) * f, a[2] + (e[2] - a[2]) * (f + b * f * (1 - f) * (1.35 - .7 * f))])
        L = np.linalg.norm(e - a); fo = at(k, fold); s = min(fo, .30 * L) / L
        for f in (.16, .36, .58, .80): rib.append(shelf(f * (1 - s)))
        rib += [shelf(1 - s), e.copy()]
        o = np.array([e[0] - t[0], e[1] - t[1], 0.]); o[0] *= .55; o /= np.linalg.norm(o) + 1e-9; o[2] = .35; be = at(k, belly); glass = lambda f: e + (t - e) * f + o * be * math.sin(math.pi * f); s = fo / np.linalg.norm(t - e)
        for f in (s, .24, .46, .68, .87, 1.0): rib.append(glass(f))
        cx = at(k, crown); c = np.array([cx, 0, np.interp(cx, *roof)]); p = at(k, pw)
        for f in (.13, .32, .55, .78, 1.0): g = 1 - (1 - f) ** p; rib.append(np.array([t[0] + (c[0] - t[0]) * f, t[1] + (c[1] - t[1]) * f, t[2] + (c[2] - t[2]) * g]))
        C.append(rib)
    return np.array(C)
smax = lambda a, b, k: np.maximum(a, b) + np.clip(1 - np.abs(a - b) / k, 0, 1) ** 2 * k / 4   # larger of the two with a rounded inner corner

# ---- How the 31 ribs of every Harlan spread round the car: outline of the body, foot and head of the glass. A car moves and stretches them ----
_PLAN = np.array([(2.172, 0), (2.166, .18), (2.144, .355), (2.096, .520), (2.008, .652), (1.882, .738), (1.740, .786), (1.585, .809), (1.440, .819), (1.315, .823), (1.15, .826), (.97, .828), (.78, .829), (.55, .830), (.30, .831), (.02, .832), (-.26, .833), (-.52, .834), (-.77, .834), (-.98, .834), (-1.16, .833), (-1.315, .831), (-1.47, .827), (-1.63, .818), (-1.79, .800), (-1.935, .762), (-2.050, .685), (-2.122, .560), (-2.160, .38), (-2.178, .19), (-2.183, 0)])
_FOOT = np.array([(.865, 0), (.862, .12), (.850, .25), (.829, .38), (.791, .50), (.727, .605), (.636, .68), (.525, .72), (.408, .735), (.291, .742), (.173, .745), (.049, .747), (-.079, .748), (-.214, .748), (-.349, .748), (-.484, .747), (-.619, .746), (-.754, .744), (-.889, .741), (-1.020, .737), (-1.141, .731), (-1.252, .721), (-1.358, .703), (-1.459, .669), (-1.538, .607), (-1.591, .52), (-1.622, .42), (-1.640, .315), (-1.651, .21), (-1.656, .105), (-1.657, 0)])
_HEAD = np.array([(.090, 0, 0), (.089, .10, -.001), (.0835, .205, -.003), (.0705, .305, -.007), (.0445, .395, -.014), (.0012, .465, -.023), (-.056, .515, -.033), (-.121, .545, -.040), (-.192, .560, -.043), (-.262, .568, -.043), (-.332, .573, -.042), (-.408, .577, -.041), (-.483, .579, -.040), (-.558, .580, -.041), (-.633, .579, -.043), (-.709, .577, -.046), (-.784, .574, -.050), (-.853, .569, -.054), (-.917, .562, -.059), (-.976, .552, -.063), (-1.030, .538, -.067), (-1.073, .517, -.069), (-1.107, .487, -.068), (-1.132, .445, -.065), (-1.150, .390, -.059), (-1.163, .325, -.053), (-1.171, .255, -.047), (-1.177, .190, -.043), (-1.180, .125, -.040), (-1.181, .062, -.038), (-1.182, 0, -.038)])
def ribs(base, x, y, z=None):
    """x: (old, new) places along the car; y: (new x, factor for the width); z: (new x, height). All of them smooth lines through the given points."""
    from scipy.interpolate import PchipInterpolator as Line
    f = lambda t: (lambda a: Line(np.array(t[0], float)[a], np.array(t[1], float)[a]))(np.argsort(t[0])); X = f(x)(base[:, 0]); out = [X, base[:, 1] * f(y)(np.clip(X, min(y[0]), max(y[0])))]; return np.stack(out + ([f(z)(np.clip(X, min(z[0]), max(z[0]))) + (base[:, 2] if base.shape[1] > 2 else 0)] if z else []), 1)
def plan(x, y): return ribs(_PLAN, x, y)
def foot(x, y, z): return ribs(_FOOT, x, y, z)
def head(x, y, z): return ribs(_HEAD, x, y, z)
