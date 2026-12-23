"""Number 6, a small three-door hatchback: the whole outer skin of the left half as ONE smooth spline sheet.

Every rib starts under the car, climbs the bumper or the door, crosses the bonnet or the window sill, goes up the glass and ends on the
centre line of the roof. So bonnet, pillars and tailgate flow into each other. Car axes: X forward, Y left, Z up, origin on the ground
midway between the axles.
"""
import math
import numpy as np
from carlib import *

WB, RW = 1.2225, 0.305              # half wheelbase, tyre radius
TF, TR = 1.48, 1.48                 # track front and rear
ARCH = ((WB, .340, .4010), (-WB, .337, .366))   # wheel openings: x, height of the centre, radius. The front wheel needs the room at full lock and bump
lerp = np.interp

# ---- Lines around the car, one entry per rib, from the front centre to the rear centre ----
PLAN = np.array([(2.034, 0), (2.030, .17), (2.012, .335), (1.972, .490), (1.900, .622), (1.795, .716), (1.665, .770), (1.520, .797), (1.370, .810), (1.2225, .817), (1.07, .821), (.92, .823), (.76, .824), (.58, .825), (.36, .826), (.12, .827), (-.14, .828), (-.40, .829), (-.64, .829), (-.86, .828), (-1.05, .826), (-1.2225, .822), (-1.38, .813), (-1.52, .793), (-1.645, .748), (-1.738, .668), (-1.795, .548), (-1.826, .390), (-1.840, .200), (-1.843, 0)])
K = len(PLAN)
# Height above the road and how far the skin lies inside the plan line
SIDE = [(.185, .150), (.196, .050), (.25, .020), (.36, .008), (.48, .002), (.60, .000), (.70, .003), (.775, .012), (.835, .028), (.878, .052), (.902, .084)]
FRONT = [(.200, .200), (.212, .060), (.265, .014), (.345, .000), (.430, .002), (.500, .010), (.546, .026), (.592, .058), (.640, .104), (.685, .166), (.718, .240)]
REAR = [(.262, .170), (.274, .050), (.335, .010), (.420, .000), (.500, .003), (.562, .020), (.606, .052), (.680, .064), (.775, .072), (.875, .086), (.945, .104)]
SHOULDER = ([-1.8, -1.5, -1.2, -.8, -.3, .2, .6, .9, 1.22, 1.5, 1.75, 1.9], [.985, .985, .975, .955, .930, .912, .898, .880, .846, .800, .758, .735])
# Foot of the glass, and its upper edge
GB = np.array([(.905, 0, .958), (.902, .115, .957), (.892, .235, .955), (.874, .355, .951), (.842, .470, .945), (.790, .570, .937), (.715, .648, .928), (.620, .696, .920), (.515, .720, .916), (.405, .732, .916), (.290, .739, .918), (.165, .744, .922), (.035, .747, .927), (-.105, .749, .933), (-.255, .749, .941), (-.410, .748, .950), (-.565, .746, .960), (-.720, .742, .971), (-.875, .736, .983), (-1.025, .732, .993), (-1.165, .728, 1.000), (-1.300, .720, 1.004), (-1.425, .700, 1.005), (-1.535, .656, 1.004), (-1.618, .580, 1.002), (-1.670, .480, 1.000), (-1.700, .365, .999), (-1.716, .240, .998), (-1.724, .120, .998), (-1.727, 0, .998)])
GT = np.array([(.098, 0, 1.352), (.097, .10, 1.3515), (.092, .20, 1.350), (.081, .295, 1.346), (.060, .380, 1.339), (.025, .450, 1.330), (-.025, .502, 1.320), (-.085, .536, 1.312), (-.150, .556, 1.308), (-.218, .567, 1.307), (-.288, .574, 1.308), (-.360, .578, 1.309), (-.435, .581, 1.310), (-.512, .583, 1.310), (-.592, .583, 1.309), (-.674, .582, 1.307), (-.757, .580, 1.304), (-.840, .576, 1.300), (-.922, .570, 1.296), (-1.002, .562, 1.291), (-1.080, .551, 1.287), (-1.155, .536, 1.283), (-1.225, .515, 1.281), (-1.288, .484, 1.281), (-1.340, .440, 1.284), (-1.380, .380, 1.290), (-1.408, .300, 1.297), (-1.425, .205, 1.303), (-1.434, .100, 1.306), (-1.437, 0, 1.307)])
ROOF = ([-1.437, -1.25, -1.0, -.75, -.5, -.3, -.1, .0, .098], [1.307, 1.345, 1.383, 1.404, 1.411, 1.409, 1.395, 1.380, 1.352])
RC = np.interp(np.arange(K), [0, 4, 8, 12, 16, 20, 24, 29], [-.10, -.13, -.25, -.44, -.66, -.88, -1.03, -1.09])
# How soft the fold at the foot of the glass is: a crisp sill at the doors, no fold at all where the pillar runs into the rear quarter
FOLD = np.interp(np.arange(K), [0, 7, 9, 17, 20, 23, 26, 29], [.010, .010, .008, .009, .030, .055, .045, .040])

def control():
    d = np.gradient(PLAN, axis=0); d[0] = (0, 1); d[-1] = (0, -1); nr = np.stack([d[:, 1], -d[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True); C = []
    for k in range(K):
        x, y = PLAN[k]; wf = lerp(k, [2, 3, 4, 5, 6, 7.5], [1, .94, .72, .42, .16, 0]); wr = lerp(k, [21, 22, 23, 24, 25, 26, 27], [0, .06, .22, .50, .80, .95, 1]); ws = 1 - wf - wr; zs = lerp(x, *SHOULDER); rib = []
        for (zS, iS), (zF, iF), (zR, iR) in zip(SIDE, FRONT, REAR):
            if zS > .6: zS = .6 + (zS - .6) * (zs - .6) / (.902 - .6)
            z, i = zS * ws + zF * wf + zR * wr, iS * ws + iF * wf + iR * wr; rib.append(np.array([x - nr[k, 0] * i, y - nr[k, 1] * i, z]))
        a, e, t = rib[-1], GB[k], GT[k]; bow = lerp(k, [0, 4, 8, 22, 26], [.40, .36, .22, .15, .10])
        shelf = lambda f: np.array([a[0] + (e[0] - a[0]) * f, a[1] + (e[1] - a[1]) * f, a[2] + (e[2] - a[2]) * (f + bow * f * (1 - f) * (1.35 - .7 * f))])
        L = np.linalg.norm(e - a); s = min(FOLD[k], .30 * L) / L
        for f in (.16, .36, .58, .80): rib.append(shelf(f * (1 - s)))
        rib += [shelf(1 - s), e.copy()]
        o = np.array([e[0] - t[0], e[1] - t[1], 0.]); o[0] *= .55; o /= np.linalg.norm(o) + 1e-9; o[2] = .35; belly = lerp(k, [0, 6, 10, 20, 25, 29], [.016, .022, .030, .030, .022, .018])
        glass = lambda f: e + (t - e) * f + o * belly * math.sin(math.pi * f); s = FOLD[k] / np.linalg.norm(t - e)
        for f in (s, .24, .46, .68, .87, 1.0): rib.append(glass(f))
        c = np.array([RC[k], 0, lerp(RC[k], *ROOF)]); pw = lerp(k, [0, 5, 9, 20, 24, 29], [1.8, 2.0, 2.2, 2.2, 2.0, 1.7])
        for f in (.13, .32, .55, .78, 1.0): g = 1 - (1 - f) ** pw; rib.append(np.array([t[0] + (c[0] - t[0]) * f, t[1] + (c[1] - t[1]) * f, t[2] + (c[2] - t[2]) * g]))
        C.append(rib)
    return np.array(C)

CTRL = control(); NV = CTRL.shape[1]; V_SILL = 16   # v = 16 is the foot of the glass
smax = lambda a, b, k: np.maximum(a, b) + np.clip(1 - np.abs(a - b) / k, 0, 1) ** 2 * k / 4   # larger of the two with a rounded inner corner
FACE = .884                         # outside of the wide arches

def blister(i, x, z):
    """Outer face of one wide arch: how far out it stands, how softly it meets the body, distance along the car, distance over its edge."""
    cx, cz, R = ARCH[i]; dx, dz = x - cx, z - cz; r = np.hypot(dx, dz) + 1e-9; c = (np.clip(dx * np.sign(cx), 0, None) / r) ** 2; t = r - R - .060 - .020 * c; drop = .5 * (t + np.sqrt(t * t + .009 ** 2)); return FACE - drop * (1.25 * (1 - c) + .50 * c) - drop ** 2 * 1.2 * c, .010 + .060 * c, dx, t

def swell(P):
    """Everything that is pressed, glued or blistered onto the plain skin."""
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.50, .66, ay)
    # Crease from the front arch to the tail lamp: the skin under it falls in
    zc = .705 + .075 * smooth(.9, -1.5, x); under = zc - z; Y -= out * .011 * smooth(-.010, .022, under) * smooth(.36, .08, under) * smooth(.98, .70, x) * smooth(-1.75, -1.45, x)
    # Skirt between the wheels
    Y += out * smooth(-.92, -.80, x) * smooth(.90, .80, x) * smooth(.352, .318, z + .030 * (x + .2)) * .034
    # Wide arches: a flat face round each wheel with a clear edge, steep towards door and shoulder, long towards the bumpers
    for i in (0, 1):
        plate, k, dx, _ = blister(i, x, z); Y = np.where(np.abs(dx) < .80, smax(Y, plate, k), Y) * out + Y * (1 - out)
    Q[..., 1] = sg * Y
    # Bonnet: raised centre with a soft edge that runs from the lamps to the pillars
    top = smooth(.88, 1.0, x) * smooth(1.86, 1.66, x) * (z > .60); edge = .33 + (1.95 - x) * .17; Q[..., 2] += top * .014 * smooth(edge + .026, edge - .026, ay)
    return Q

_m = np.array([1, -1, 1.]); _c = np.concatenate([CTRL[2:3] * _m, CTRL[1:2] * _m, CTRL, CTRL[-2:-1] * _m, CTRL[-3:-2] * _m]); _c = np.concatenate([2 * _c[:, :1] - _c[:, 1:2], _c, _c[:, -2:-1] * _m], 1)
def spline(u, v):
    """Points of the plain spline at parameters u, v (same shape). Continued past the centre line by mirroring."""
    def w(t, n): i = np.clip(np.floor(t).astype(int), 1, n - 3); f = t - i; return i, np.stack([(1 - f) ** 3, 3 * f ** 3 - 6 * f ** 2 + 4, -3 * f ** 3 + 3 * f ** 2 + 3 * f + 1, f ** 3], -1) / 6
    i, a = w(u + 2, _c.shape[0]); j, b = w(v + 1, _c.shape[1]); k = np.arange(4) - 1; return np.einsum('...i,...j,...ijk->...k', a, b, _c[i[..., None, None] + k[:, None], j[..., None, None] + k])
_ROOF = []
def _roof():
    U, V = np.meshgrid(np.linspace(0, K - 1, 233), np.linspace(NV - 7, NV - 1, 61), indexing='ij'); G = swell(spline(U, V)).reshape(-1, 3)
    for u in (0, K - 1): c = float(spline(np.array([u * 1.]), np.array([NV - 1.]))[0, 0]); a, b = G[:, 0] - c, G[:, 1]; m = np.hypot(a, b) < .27; a, b = a[m], b[m]; _ROOF.append((c, np.linalg.lstsq(np.stack([a * 0 + 1, a, a * a, a ** 3, b * b, a * b * b], 1), G[m, 2], rcond=None)[0]))

def skin(u, v):
    """Points and true normals of the finished skin."""
    f = lambda a, b: swell(spline(a, b)); e = .012; P = f(u, v); N = np.cross(f(u + e, v) - f(u - e, v), f(u, v + e) - f(u, v - e)); mid = (u <= 0) | (u >= K - 1) | (v >= NV - 1); N[mid, 1] = 0; P[mid, 1] = 0; N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
    for c, q in _ROOF: # the first and the last rib end on the centre line itself: there the normal comes from a smooth patch of the roof
        d = np.hypot(P[:, 0] - c, P[:, 1]); m = (d < .24) & (P[:, 2] > 1.2)
        if m.any(): a, b = P[m, 0] - c, P[m, 1]; n = np.stack([-(q[1] + 2 * q[2] * a + 3 * q[3] * a * a + q[5] * b * b), -(2 * q[4] * b + 2 * q[5] * a * b), np.ones(len(a))], 1); w = smooth(.24, .12, d[m])[:, None]; n = n / np.linalg.norm(n, axis=1, keepdims=True) * w + N[m] * (1 - w); N[m] = n / np.linalg.norm(n, axis=1, keepdims=True)
    apex = v >= NV - 1; N[apex] = np.where(N[apex][..., 2:] < 0, -1, 1) * N[apex]; return P, N

LINES = []   # the points that lie on each crease
def line_of(U):
    k = np.round(U * 1e6).astype(np.int64) @ np.array([1 << 28, 1]); out = np.full(len(k), -1)
    for i, q in enumerate(LINES): m = np.isin(k, q); out[m & (out >= 0)] = -2; out[m & (out == -1)] = i
    return out

_roof()
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q)     # bends a line out of the way where the crease has ended
    for i in (0, 1):
        f = lambda p, u, d, i=i: blister(i, p[:, 0], p[:, 2])[3] - d
        def g(p, u, d, i=i): q = spline(u[:, 0], u[:, 1]); pl, k, dx, t = blister(i, q[:, 0], q[:, 2]); return pl - q[:, 1] - d * k
        out += [lambda p, u, f=f, d=d: f(p, u, d) for d in (-.009, .0, .009)] + [lambda p, u, g=g, d=d: g(p, u, d) for d in (-1, 0, 1)]
    out += [lambda p, u, d=d: p[:, 2] + .030 * (p[:, 0] + .2) - d + away(np.abs(p[:, 0]) - .85) for d in (.318, .335, .352)]
    out += [lambda p, u, d=d: p[:, 2] - .705 - .075 * smooth(.9, -1.5, p[:, 0]) + d + away(p[:, 0] - .95) + away(-1.45 - p[:, 0]) for d in (-.010, .006, .022)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    return out + [lambda p, u, d=d: p[:, 1] - .33 - (1.95 - p[:, 0]) * .17 - d - 1.5 * away(.90 - p[:, 0]) + away(p[:, 0] - 1.86) for d in (-.026, 0, .026)]

def sheet(features=(), coarse=.075, size=.0085, tol=.0008, turn=6, cut=.0005, levels=9):
    """The skin as triangles, fine where it bends and along the lines where it will be cut."""
    c = lambda n, d: np.concatenate([[0.], *[np.linspace(i, i + 1, max(1, math.ceil(q / coarse)) + 1)[1:] for i, q in enumerate(d)]]); G = swell(spline(*np.meshgrid(np.arange(0, K - .9, .25), np.arange(0, NV - .9, .25), indexing='ij'))); du = np.linalg.norm(np.diff(G, axis=0), axis=-1); dv = np.linalg.norm(np.diff(G, axis=1), axis=-1)
    tu = c(K, [np.median(du[4 * i:4 * i + 4].sum(0)) for i in range(K - 1)]); tv = c(NV, [np.median(dv[:, 4 * i:4 * i + 4].sum(1)) for i in range(NV - 1)]); nu, nv = len(tu), len(tv); T = np.stack(np.meshgrid(tu, tv, indexing='ij'), -1).reshape(-1, 2); q = np.arange(nu * nv).reshape(nu, nv)
    F = np.concatenate([np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 3)]); P, N = skin(T[:, 0], T[:, 1])
    for _ in range(levels):
        E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); E, inv = np.unique(E, axis=0, return_inverse=True); FE = inv.reshape(3, -1).T; A, B = P[E[:, 0]], P[E[:, 1]]; L = np.linalg.norm(A - B, axis=1); TM = T[E].mean(1); M, NM = skin(TM[:, 0], TM[:, 1]); ni = N[E].sum(1); ni /= np.linalg.norm(ni, axis=1, keepdims=True) + 1e-9
        bad = ((np.linalg.norm(M - (A + B) / 2, axis=1) > tol) | (((ni * NM).sum(1) < math.cos(math.radians(turn))) & (L > .012))) & (L > size * .8) & (M[:, 2] > .206)
        for f in features: # an edge near a cut is split only while the cut is bent there
            fv = f(P, T); q = np.flatnonzero((L > size) & ~bad & (np.abs(fv[E]).min(1) < L * 1.1)); m = f(M[q], TM[q]); a, b = fv[E[q, 0]], fv[E[q, 1]]; bent = np.abs(m - (a + b) / 2) > np.where(np.maximum(np.abs(a), np.abs(b)) > 5, 9, cut); bad[q[(np.abs(m) < L[q] * .6) & (bent | (np.maximum(np.abs(a), np.abs(b)) > 5))]] = True
        if not bad.any(): break
        longest = FE[np.arange(len(FE)), np.argmax(L[FE], 1)]
        while True:
            need = longest[bad[FE].any(1)]; new = need[~bad[need]]
            if not len(new): break
            bad[new] = True
        ix = np.full(len(E), -1); ix[bad] = len(P) + np.arange(bad.sum()); T, P, N = np.concatenate([T, TM[bad]]), np.concatenate([P, M[bad]]), np.concatenate([N, NM[bad]]); out = []
        # Turn every triangle so that its longest edge comes first; that edge is split first
        s = np.argmax(L[FE], 1); r = np.arange(len(F))[:, None]; o = np.stack([s, (s + 1) % 3, (s + 2) % 3], 1); V, m = F[r, o], ix[FE[r, o]]; none = m[:, 0] < 0; out.append(V[none]); V, m = V[~none], m[~none]; a, b, c3 = V.T; ab, bc, ca = m.T
        for (p, q1, r1, e) in ((ab, b, c3, bc), (c3, a, ab, ca)): # halves: (mid, b, c) with edge bc, (c, a, mid) with edge ca
            h = e < 0; out.append(np.stack([p, q1, r1], 1)[h]); g = ~h
            if p is ab: out += [np.stack([p, q1, e], 1)[g], np.stack([p, e, r1], 1)[g]]
            else: out += [np.stack([p, e, r1], 1)[g], np.stack([e, q1, r1], 1)[g]]
        F = np.concatenate(out)
    out = Soup(P[F], N[F], T[F])
    if not len(features): return fix(out)
    key = lambda q: np.unique(np.round(q.U.reshape(-1, 2) * 1e6).astype(np.int64) @ np.array([1 << 28, 1])); LINES.clear()
    for f in creases(): a, b = out.split(f); LINES.append(np.intersect1d(key(a), key(b)) if len(a) and len(b) else np.zeros(0, np.int64)); out = a + b
    P, N = skin(out.U[..., 0].ravel(), out.U[..., 1].ravel()); return fix(Soup(P, N, out.U))
