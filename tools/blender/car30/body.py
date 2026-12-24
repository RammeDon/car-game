"""Number 30, outside skin: panels with real gaps, blistered arches, bumpers, slatted nose and tail panels, lamps, glass."""
from shape import *
from exhaust import System, notched
from thin import lighter, plain
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'car10'))
import isegrim as I; from foldkit import eye, framed   # what the cars of the maker have in common

# Twin pipes under the left end of the rear bumper, which has an arch cut into its lower edge for them
EX = System(tips=[(-2.178, .487, .336), (-2.178, .403, .336)], r=.0355, slash=0, gap=.0185, collar=.0, can=((-2.035, .445, .344), (-1.745, .372, .338), (.112, .070)),
            run=[(-1.660, .272, .306), (-1.560, .195, .274), (-1.400, .166, .262), (-1.120, .150, .262), (-.930, .060, .262), (-.780, .005, .262), (-.400, 0, .262), (.100, 0, .262)], flange_at=.38,
            hang=[((-1.985, .340, .330), .437), ((-1.150, .155, .292), .328)], shields=((.10, .30), (.42, .99)), ring=.070)

# ---- Livery atlas: 850 pixels per metre on every side of the car ----
S0 = 850 / 4096; PX = 1 / 4096
def side_uv(P, N, U): p = P; l = N.reshape(-1, 3, 3).mean(1)[:, 1].repeat(3) >= 0; return np.stack([np.where(l, 2.18 - p[:, 0], 2.18 + p[:, 0]) * S0 + 16 * PX, 1 - ((1.385 - p[:, 2]) * S0 + np.where(l, 8, 1040) * PX)], 1)
def sgn_side_uv(P, N, U): q = P.reshape(-1, 3, 3).mean(1)[:, 1].repeat(3) >= 0; return np.stack([np.where(q, 2.18 - P[:, 0], 2.18 + P[:, 0]) * S0 + 16 * PX, 1 - ((1.385 - P[:, 2]) * S0 + np.where(q, 8, 1040) * PX)], 1)
def end_uv(P, N, U): f = P[:, 0] > 0; return np.stack([np.where(f, (P[:, 1] + .89) * S0 + 16 * PX, (.89 - P[:, 1]) * S0 + 1560 * PX), 1 - (np.where(f, .80 - P[:, 2], 1.005 - P[:, 2]) * S0 + 3456 * PX)], 1)
def top_uv(P, N, U): return np.stack([(2.18 - P[:, 0]) * S0 + 16 * PX, 1 - ((.80 - P[:, 1]) * S0 + 2072 * PX)], 1)
def pick(P, N, U, side, end): r = top_uv(P, N, U); a, b = sgn_side_uv(P, N, U), end_uv(P, N, U); r[side] = a[side]; r[end] = b[end]; return r
def facing(n): a = np.abs(n); side = (a[:, 1] > .60) & (a[:, 0] < .76); return side, ~side & (a[:, 0] > .70)
def tagged(w, e):
    """Turned-in edges keep the colours of the panel they belong to: the side of the atlas is written into their uv."""
    s, f = facing(e[1].mean(1)); U = w.U.copy(); U[..., 0] = np.tile(np.where(s, 100, np.where(f, 200, 300)), 2)[:, None]; return Soup(w.P, w.N, U)
def paint_uv(P, N, U):
    """Left, right, top, front or rear of the atlas, by the direction every triangle faces."""
    side, end = facing(N.reshape(-1, 3, 3).mean(1)); side, end = side.repeat(3), end.repeat(3); t = U[:, 0] > 90; side, end = np.where(t, U[:, 0] < 150, side), np.where(t, (U[:, 0] > 150) & (U[:, 0] < 250), end); return pick(P, N, U, side, end)
def sheet_uv(s0, s1, w0):
    """For the big skins: the borders between the sides of the atlas follow the ribs and rows of the sheet, so they are straight lines."""
    def f(P, N, U):
        m = U.reshape(-1, 3, 2).mean(1); t = m[:, 0] > 90; front = m[:, 0] < s0 if s0 else np.zeros(len(m), bool); rear = m[:, 0] > s1; tp = m[:, 1] > w0; side = np.where(t, m[:, 0] < 150, ~front & ~rear & ~tp); end = np.where(t, (m[:, 0] > 150) & (m[:, 0] < 250), (front | rear) & ~tp); return pick(P, N, U, side.repeat(3), end.repeat(3))
    return f
body_uv = sheet_uv(4.35, 17.45, 11.5)
def green_uv(P, N, U): m = U.reshape(-1, 3, 2).mean(1); side = ((m[:, 0] > 3.8) & (m[:, 0] < 11.35) & (m[:, 1] < 2.95)).repeat(3); return pick(P, N, U, side, np.zeros(len(P), bool))
def round_uv(P, N, U):
    """For bumpers and other things that go round the corner: never the top."""
    a = np.abs(N.reshape(-1, 3, 3).mean(1)); c = np.abs(P.reshape(-1, 3, 3).mean(1)); end = np.where(a[:, 2] > .8, c[:, 0] - 1.27 > c[:, 1], a[:, 0] > a[:, 1]).repeat(3); return pick(P, N, U, ~end, end)
def patch_uv(name):
    """Plain colour patches in the right-hand column."""
    y = {'white': 60, 'red': 180, 'black': 300, 'grey': 420}[name]; return lambda P, N, U: np.tile([[3910 * PX, 1 - y * PX]], (len(P), 1))

# ---- Helpers for cutting ----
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

# ---- Flat coordinates on nose and tail: a = way along the plan line from the middle, b = height, c = outwards from the skin ----
LP = arclen(PLAN); LTOT = float(LP(len(PLAN) - 1)); _t = np.linspace(0, len(PLAN) - 1, 3000); _l = LP(_t)
def _insets():
    """How far the skin lies inside the plan line, over way round the car and height."""
    s = np.linspace(0, len(PLAN) - 1, 420); w = np.linspace(2, 11.6, 170); P = body_pt(s, w); p, n = plan(PLAN, s); i = ((p[:, None] - P[..., :2]) * n[:, None]).sum(-1); z = np.linspace(.40, .985, 150); from scipy.interpolate import RegularGridInterpolator; return RegularGridInterpolator((s, z), np.stack([np.interp(z, P[k, :, 2], i[k]) for k in range(len(s))]), bounds_error=False, fill_value=None)
_ins = _insets()
def on_plan(q, l): s = np.interp(l, _l, _t); p, n = plan(PLAN, s); r = p + n * (q[:, 2] - _ins(np.c_[s, np.clip(q[:, 1], .40, .985)]))[:, None]; r[:, 1] *= np.where(q[:, 0] < 0, -1, 1); return np.c_[r, q[:, 1]]
on_nose = lambda q: on_plan(q, np.abs(q[:, 0])); on_tail = lambda q: on_plan(q, LTOT - np.abs(q[:, 0]))
_bl = arclen(BPF); _bt = np.linspace(0, len(BPF) - 1, 1500); _bll = _bl(_bt); _br = arclen(BPR); _brl = _br(_bt)
def on_bump(q, ctrl=BPF, l=_bll):
    s = np.interp(np.abs(q[:, 0]), l, _bt); p, n = plan(ctrl, s); n = n if ctrl is BPF else -n; prof = np.array(BUMPF if ctrl is BPF else BUMPR); o = np.argsort(prof[1:-1, 1]); i = np.interp(q[:, 1], prof[1:-1, 1][o], prof[1:-1, 0][o]); r = p + n * (q[:, 2] - i)[:, None]; r[:, 1] *= np.where(q[:, 0] < 0, -1, 1); return np.c_[r, q[:, 1]]
on_bumpR = lambda q: on_bump(q, BPR, _brl)

NOSE_P = [(-1, .546), (.816, .546), (.778, .692), (-1, .692)]; TAIL_P = [(-1, .660), (.772, .660), (.800, .846), (-1, .846)]
f_nose = lambda p, u: when((p[:, 0] > 1.5) & (p[:, 2] < .73), poly_sdf(np.c_[LP(u[:, 0]), p[:, 2]], NOSE_P, .010))
f_tail = lambda p, u: when((p[:, 0] < -1.5) & (p[:, 2] < .95), poly_sdf(np.c_[LTOT - LP(u[:, 0]), p[:, 2]], TAIL_P, .012))
DOOR = rounded([(.716, .364), (.724, .62), (.672, .90), (.600, 1.06), (-.532, 1.06), (-.528, .60), (-.520, .364)], [.045, .08, .10, .01, .01, .05, .045])
f_door = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), DOOR))
f_fuel = lambda p, u: when(p[:, 1] < -.5, poly_sdf(xz(p), rounded([(-1.735, .690), (-1.600, .690), (-1.600, .825), (-1.735, .825)], .022)))
def boot_v(p): return np.where((p[:, 0] < -2.0) & (p[:, 2] < .984), p[:, 2], .990 + (p[:, 0] + 2.083))
BOOT = rounded([(-.655, 1.66), (.655, 1.66), (.690, 1.05), (.690, .857), (.352, .857), (.352, .640), (-.352, .640), (-.352, .857), (-.690, .857), (-.690, 1.05)], [.03, .03, .05, .02, .02, .015, .015, .02, .02, .05])
f_boot = lambda p, u: when(p[:, 0] < -1.36, poly_sdf(np.c_[p[:, 1], boot_v(p)], BOOT))
_f = curve([(2.052, 0), (2.050, .22), (2.037, .43), (2.005, .590), (1.945, .690), (1.84, .738), (1.62, .758), (1.25, .766), (.86, .768)], 64); _r = curve([(.742, .752), (.775, .62), (.803, .42), (.818, .20), (.822, 0)], 30)
BONNET = np.concatenate([rounded(np.concatenate([_f, _r]), 0, 1), (np.concatenate([_f, _r]) * [1, -1])[::-1][1:-1]]); f_bonnet = lambda p, u: when((p[:, 2] > .69) & (p[:, 0] > .5), poly_sdf(xy(p), BONNET))
HULL = np.concatenate([plan(GB, np.linspace(0, 14, 90))[0], (plan(GB, np.linspace(0, 14, 90))[0] * [1, -1])[::-1]])
f_cowl = lambda p, u: when((p[:, 2] > .85) & (p[:, 0] > .5), np.maximum(np.maximum(-poly_sdf(xy(p), BONNET) + .008, p[:, 0] - .95), np.abs(p[:, 1]) - .665))

# ---- Wheel arches ----
AF = dict(cx=WB, a=.358, zc=.350, b=.403, lip=.016, e=2.25, poly=[(.500, .10), (.486, .53), (.408, .7490), (.200, .7760), (0, .7960), (-.200, .8112), (-.408, .8230), (-.484, .62), (-.500, .10)], r=[0, .06, .060, .05, .05, .05, .060, .08, 0], z0=.5365, z1=.206)
AR = dict(cx=-WB, a=.350, zc=.345, b=.362, lip=.022, e=2.25, poly=[(.496, .10), (.474, .62), (.398, .840), (-.360, .846), (-.446, .64), (-.470, .10)], r=[0, .08, .060, .060, .06, 0], z0=.206, z1=.6085)
FLANK = .868
def f_open(A, grow=0.0):
    def f(p, u=None): x, z = np.abs(p[:, 0] - A['cx']), p[:, 2] - A['zc']; a, b = A['a'] + grow, A['b'] + grow; q = (np.abs(x / a) ** A['e'] + np.abs(np.maximum(z, 0) / b) ** A['e']) ** (1 / A['e']); return np.where((p[:, 1] > .40) & (np.abs(p[:, 0] - A['cx']) < .7), np.where(z < 0, x - a, (q - 1) * min(a, b)), big)
    return f
def outline(A): return rounded(A['poly'], A['r'], 10) + [A['cx'], 0]
def f_blister(A): poly = outline(A); return lambda p, u=None: when(p[:, 1] > .40, poly_sdf(xz(p), poly) - .0015)
def flank(x, z): return FLANK - .14 * np.maximum(0, z - .58) ** 2 - .10 * np.maximum(0, .42 - z) ** 2
def arch_path(A, n=60):
    """Edge of the opening from the front, over the top, to the rear, and the matching points on the outline of the blister, both by way along the line."""
    ph = np.linspace(0, math.pi, 400); c, s = np.cos(ph), np.sin(ph); k = 2 / A['e']; O = np.c_[A['a'] * np.sign(c) * np.abs(c) ** k, A['b'] * np.abs(s) ** k]; z = np.linspace(-.16, 0, 60)[:-1]; O = np.concatenate([np.c_[np.full(59, A['a']), z], O, np.c_[np.full(59, -A['a']), z[::-1]]]) + [A['cx'], A['zc']]
    G = outline(A); G = np.concatenate([np.linspace(G[i], G[i + 1], 40, endpoint=False) for i in range(len(G) - 1)] + [G[-1:]])
    def run(X):
        f = X[:, 0] > A['cx']; X = X[np.where(f, X[:, 1] >= A['z0'], X[:, 1] >= A['z1'])].copy(); X[0, 1], X[-1, 1] = A['z0'], A['z1']; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; t = np.linspace(0, l[-1], n); return np.c_[np.interp(t, l, X[:, 0]), np.interp(t, l, X[:, 1])]
    return run(O), run(G)
def loft(V, D, w, ref):
    P = ribs(V, D, w); e = 1e-3; ds = np.gradient(P, axis=0); dw = ribs(V, D, np.minimum(w + e, w[-1])) - ribs(V, D, np.maximum(w - e, 0)); N = np.cross(ds, dw); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12; N *= np.sign((N @ np.array(ref, float)).mean()); return fix(grid(P, N))
def blister(A):
    O, Q = arch_path(A); d = Q - O; L = np.linalg.norm(d, axis=1, keepdims=True); d /= L; w = np.clip(L * .55, .020, .030); R = Q - d * w; T = np.gradient(Q, axis=0); nq = np.c_[T[:, 1], -T[:, 0]]; nq /= np.linalg.norm(nq, axis=1, keepdims=True); nq *= np.sign((nq * d).sum(1, keepdims=True)); E = Q + nq * .0045; c3 = lambda q, y: np.c_[q[:, 0], y, q[:, 1]]; sy = lambda q: sidey(q[:, 0], np.clip(q[:, 1], .215, .86))
    V = np.stack([c3(O, flank(*O.T) - A['lip']), c3(O, flank(*O.T)), c3(R, flank(*R.T)), c3(Q, sy(Q)), c3(E, sy(E) - .0010)], 1); D = np.tile([0, .0045, .010, .006, 0], (len(O), 1)); return loft(V, D, rows([1, 2, 2, 1], [3, 3, 3]), (0, 1, 0)), c3(O, flank(*O.T))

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

def nose():
    """Full-width dark panel: slats in the middle, a lamp with two round eyes and an amber corner on each side."""
    B0, B1 = .5475, .6905; zs = np.linspace(B0 + .018, B1 - .013, 5); add('nose_slats', slats(on_nose, 0, .410, zs, .026, .0095, .005, -.011).both(), 'black_gloss')
    ribsv = [boxb(on_nose, a, .619, -.026, .004, .140, .012) for a in (.0, .1367, .2733)]; core = cat(bend(plate(0, .420, B0 - .004, B1 + .004, -.046, 24, 2), on_nose), bend(plate(.745, .822, B0 - .004, B1 + .004, -.030, 12, 2), on_nose)); mesh = honeyflat([(0, B0), (.41, B0), (.41, B1), (0, B1)], .0125, .0016); add('nose_core', cat(core, *ribsv).both(), 'black_plastic'); add('nose_mesh', bend(mesh, lambda q: on_nose(q + [0, 0, -.038])).both(), 'black_plastic')
    # Lamp unit behind one flat glass: a big round eye outside, a smaller one beside it, both deep in a black face
    face, ref, bulb = [], [], []
    for a, r, a0, a1 in ((.5050, .0450, .4160, .5735), (.6620, .0655, .5735, .7470)):
        m = .619; n = on_nose(np.array([[a, m, 0.]]))[0] - on_nose(np.array([[a, m, -.05]]))[0]; funnel, chrome, b, _, _ = eye(on_nose, a, m, r, math.degrees(math.atan2(n[1], n[0])), .032); face += [bend(framed([(a0, B0), (a1, B0), (a1, B1), (a0, B1)], a, m, r, -.0135, 56), on_nose), funnel]; ref.append(chrome); bulb.append(b)
    bars = [slats(on_nose, .416, .748, (B0 + .0025, B1 - .0025), .018, .005, 0, -.0005, .04), boxb(on_nose, .4185, .619, -.010, .006, .143, .018, .0015), boxb(on_nose, .7470, .619, -.010, .006, .143, .018, .0015)]
    add('head_reflector', cat(*ref).both(), 'chrome'); add('head_bulb', cat(*bulb).both(), 'emit_head'); add('head_house', cat(*face, *bars).both(), 'lamp_black')
    add('head_lens', bend(fluted(.419, .7445, B0 + .003, B1 - .003, -.0035, .0105, .11), on_nose).both(), 'lens')
    # Amber corner lamp, slanted like the end of the panel
    end = lambda b: .816 - .038 * (b - .546) / .146 - .0035; q = plate(.7525, .816, B0 + .002, B1 - .002, -.003, 22, 6); P = q.P.copy(); f = (P[..., 0] - .7525) / (.816 - .7525); P[..., 0] = .7525 + f * (end(P[..., 1]) - .7525); amber = bend(Soup(P, q.N, q.U), on_nose); e = amber.edges(); add('head_indicator', cat(amber, wall(e, along=.014)).both(), 'lens_orange')
    ribs3 = [bend(box((.7525 + end(b)) / 2, b, -.0015, end(b) - .7525, .0016, .003), on_nose) for b in np.linspace(B0 + .022, B1 - .022, 5)]; add('corner_ribs', cat(*ribs3).both(), 'lens_orange')

def badges():
    """The wolf on a dark shield in the middle of mask and boot, maker and model in raised letters beside the one behind."""
    for nm, on, z, h, sg in (('nose', on_nose, .619, .064, 1), ('tail', on_tail, .9205, .040, -1)):
        k = h / .064; sh = rounded([(-.050 * k, z - .062 * k), (.050 * k, z - .062 * k), (.062 * k, z), (.062 * k, z + h), (-.062 * k, z + h), (-.062 * k, z)], [.020 * k, .020 * k, .010, .006, .006, .010], 5); add(nm + '_shield', bend(I.raised([[sh]], -.012 if sg > 0 else -.004, .0022, .0014), on), 'black_gloss')
        q = on(np.array([[0, z - .02, .0020], [0, z + .02, .0020]])); up = q[1] - q[0]; n = np.cross(up, [0, 1, 0]); add('badge_' + nm, I.place(I.emblem(.098 * k, .0032, .0007), q.mean(0) + [0, 0, .002 * k], n * np.sign(n[0]) * sg, up), 'alu')
    out = []
    for t, a in (('ISEGRIM', .560), ('RUDEL', -.560)): g, w = I.letters(t, .0380, .0034, .0006, track=18); out.append(bend(fix(Soup(g.P * [-1, 1, 1] + np.array([a, .9205, 0]), g.N * [-1, 1, 1], g.U)), on_tail))
    add('name_plate', cat(*out), 'black_gloss')

def honeyflat(poly, cell, bar):
    """Fine square mesh, flat in (a, b, 0)."""
    v = np.array(poly); (a0, b0), (a1, b1) = v.min(0), v.max(0); out = []
    for a in np.arange(a0 + cell / 2, a1, cell): out.append(plate(a - bar / 2, a + bar / 2, b0, b1, 0, 2, 2))
    for b in np.arange(b0 + cell / 2, b1, cell): out.append(plate(a0, a1, b - bar / 2, b + bar / 2, .0004, 14, 2))
    return cat(*out)

def tail():
    """The nose again: slats with the number plate between three-cell lamps behind black bars."""
    B0, B1 = .6615, .8445; zs = np.linspace(B0 + .017, B1 - .012, 6); add('tail_slats', slats(on_tail, 0, .345, zs, .020, .0095, .004, -.005).both(), 'black_gloss'); add('tail_core', cat(bend(plate(0, .840, B0 - .006, B1 + .006, -.036, 40, 2), on_tail), boxb(on_tail, .347, .753, -.012, .008, .183, .022, .001), boxb(on_tail, .357, .753, -.012, .008, .183, .022, .001)).both(), 'black_plastic')
    m = (B0 + B1) / 2; h = (B1 - B0) / 2; cells = {'rev': (.4125, .046), 'main': (.5615, .096), 'amb': (.7180, .056)}; walls = [boxb(on_tail, a, m, -.018, .006, 2 * h, .032) for a in (.3635, .462, .6605)] + [slats(on_tail, .362, .776, (B0 + .002,), .032, .004, 0, -.002, .035), slats(on_tail, .362, .797, (B1 - .002,), .032, .004, 0, -.002, .035)]
    bars = [slats(on_tail, .362, .772 + .010 * i, (z,), .010, .0056, 0, .0045, .035) for i, z in enumerate((B0 + .061, B0 + .122))]; add('tail_frame', cat(*walls, *bars).both(), 'lamp_black')
    back = [bend(dish(a, m, ha, h - .006, .020, -.013, e=9, m=6), on_tail) for a, ha in cells.values()]; add('tail_house', cat(*back).both(), 'chrome')
    # Tail light: a square ring round the brake lamp
    a, ha = cells['main']; ring = lambda x, z, r: rounded([(a - x, m - z), (a + x, m - z), (a + x, m + z), (a - x, m + z)], r, 5); tl = tubeb(np.c_[ring(.080, .072, .016), np.full(20, -.0165)], .0070, 8, on_tail, True); add('tail_light', cat(tl).both(), 'emit_tail'); add('brake_light', cat(*[bend(box(a + q, m, -.017, .052, .100, .014, .006), on_tail) for q in (-.031, .031)]).both(), 'emit_brake')
    r = plate(.366, .7690, B0 + .003, B1 - .003, -.003, 22, 53); n_ = r.N.copy(); n_[..., 1] = .30 * np.sin((r.P[..., 1] - B0) / .012 * 2 * math.pi); r = Soup(r.P, n_ / np.linalg.norm(n_, axis=-1, keepdims=True), r.U); P = r.P.copy(); P[..., 0] += .028 * (P[..., 1] - B0) / .186 * smooth(.64, .7690, P[..., 0]); r = Soup(P, r.N, r.U); red, rest = r.split(lambda p, u: np.maximum(.461 - p[:, 0], p[:, 0] - .6605)); inn, out = rest.split(lambda p, u: p[:, 0] - .5)
    add('tail_lens', bend(red, on_tail).both(), 'lens_red'); add('tail_lens_o', cat(bend(out, on_tail), wall(near(bend(out, on_tail).edges(), lambda p, u: when(p[:, 0] > -2.02, 0 * p[:, 0])), along=.012)).both(), 'lens_orange'); add('tail_lens_w', bend(inn, on_tail).both(), 'lens')
    add('tail_bulbs', cat(*[ball(0, 0, 0, .014).move(*on_tail(np.array([[a, m, -.020]]))[0]) for a in (cells['rev'][0], cells['amb'][0])]).both(), 'chrome')

def bumpers():
    """Boxes with a rubber strip, a deep front dam with slatted intake and brake ducts, a dark valance at the rear."""
    paint, dark = [], []; sF = dense(BPF, [(0, 3, .028), (3, 6, .020), (6, 9, .022)]); f = outward(skin(bump_pt(BPF, BUMPF), sF, rows([1, 1, 4, 6, 4, 1, 1], [3, 3, 3, 3, 3, 2])), (1.2, 0, .4)); L = lambda u: _bl(u[:, 0])
    INT = rounded([(-1, .262), (.405, .262), (.432, .392), (-1, .392)], .014); DUCT = rounded([(.535, .268), (.690, .268), (.700, .372), (.555, .372)], .014)
    for poly, nm in ((INT, 'int'), (DUCT, 'duct')): g = lambda p, u, q=poly: when(p[:, 2] > .23, poly_sdf(np.c_[L(u), p[:, 2]], q)); a, f, w = opening(f, g, vec=(-.045, 0, 0)); dark.append(w)
    dark += [bend(plate(0, .72, .235, .41, -.046, 30, 3), on_bump), boxb(on_bump, .475, .327, -.030, .07, .14, .03)]
    add('intake_slats', cat(slats(on_bump, 0, .418, np.linspace(.284, .372, 4), .022, .0080, .004, -.010)).both(), 'black_gloss'); add('intake_mesh', bend(honeyflat([(0, .258), (.425, .258), (.425, .396), (0, .396)], .0125, .0016), lambda q: on_bump(q + [0, 0, -.036])).both(), 'steel')
    # Brake ducts: a hose mouth in each
    hose = []
    for y in (1,): c = on_bump(np.array([[.618, .320, -.012]]))[0]; hose += [lathe([(.043, 0), (.046, .004), (.049, 0), (.049, 0), (.047, -.05)], 26).rot('z', -90).rot('z', 16).move(*c), lathe([(.043, 0), (.041, -.044)], 26, inward=True).rot('z', -90).rot('z', 16).move(*c)]
    add('ducts', cat(*hose).both(), 'black_gloss')
    # Black lip under the dam
    lip, f = f.split(lambda p, u: p[:, 2] - .2285); dark.append(lip.split(f_open(AF))[1]); prof = [(.050, .229, 0), (-.010, .2285, .003), (-.016, .224, .003), (-.014, .2175, .003), (.055, .2125, 0)]; dark.append(outward(skin(bump_pt(BPF, prof), dense(BPF, [(0, 3, .04), (3, 7.6, .02)]), rows([1, 1, 1, 1], [2, 2, 2])), (1.2, 0, .222)).split(lambda p, u: f_open(AF, .012)(p * [1, 1, 0] + [0, 0, .3]))[1])
    r = outward(skin(bump_pt(BPR, BUMPR), dense(BPR, [(0, 3, .030), (3, 6, .020), (6, 9, .022)]), rows([1, 1, 4, 4, 1, 1], [3, 3, 3, 3, 2])), (-1.2, 0, .45))
    VAL = rounded([(-1, .20), (.560, .20), (.535, .392), (-1, .392)], .02); g = lambda p, u: when(p[:, 0] < -1.9, poly_sdf(np.c_[_br(u[:, 0]), p[:, 2]], VAL)); a, r, w = opening(r, g, vec=(.030, 0, 0)); a = a.move(.030); EX.around(a.both()); dark += [w, a, a.move(.004).flip()]
    out = []
    for q, A in ((f, AF), (r, AR)): g = f_open(A); _, q, w = opening(q, g, vec=(0, -A['lip'], 0)); big_ = f_open(A, .040 if A is AF else .075); _, q = q.split(lambda p, u: np.max([big_(p), p[:, 1] - (FLANK - A['lip']), (.505 if A is AF else .585) - p[:, 2]], 0)); out += [q, w]
    add('bumpers', cat(*out).both(), 'paint', round_uv)
    band = []
    for on, l, l1 in ((on_bump, _bll, 1.02), (on_bumpR, _brl, 1.02)):
        s = slats(on, 0, l1, [.4635 if on is on_bump else .5200], .012, .0360, 0, .0065, .042); band += [s]; band.append(boxb(on, l1, .4635 if on is on_bump else .52, .0005, .003, .036, .012, .001))
    add('rub_strip', cat(*band).both(), 'black_plastic'); return dark

def bonnet():
    """Flat lid with a raised middle whose edges run together towards the nose, and two slatted outlets."""
    yd = lambda x: np.interp(x, [.74, 2.06], [.405, .300]); fade = lambda x: smooth(2.0, 1.86, x) * smooth(.80, .86, x); wd = .030; H = .0125
    xs = np.unique(np.r_[np.linspace(.735, .87, 7), np.linspace(.87, 1.84, 26), np.linspace(1.84, 2.062, 13)]); vs = np.unique(np.r_[np.linspace(0, 1, 12), 1 + np.linspace(0, 1, 9), 2 + np.linspace(0, 1, 14)])
    def ramp(t): e = .22; t = np.clip(t, -e, 1 + e); return np.where(t < e, (t + e) ** 2 / (4 * e), np.where(t > 1 - e, 1 - (1 + e - t) ** 2 / (4 * e), t))
    def pt(x, v): y0 = yd(x); y = np.where(v < 1, v * (y0 - wd / 2 - .008), np.where(v < 2, y0 - wd / 2 - .008 + (v - 1) * (wd + .016), y0 + wd / 2 + .008 + (v - 2) * (.80 - y0 - wd / 2 - .008))); h = H * fade(x) * (1 - ramp((y - y0 + wd / 2) / wd)); return np.stack([x, y, top(x, y) + h], -1)
    X, V = np.meshgrid(xs, vs, indexing='ij'); P = pt(X, V); e = 1e-4; du = pt(X + e, V) - pt(X - e, V); dv = pt(X, V + e) - pt(X, V - e); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True); N[:, 0, 1] = 0; b = fix(grid(P, N)); hz = lambda x, y: pt(np.asarray(x, float), v_of(x, y))[..., 2]
    def v_of(x, y): y0 = yd(x); a, c = y0 - wd / 2 - .008, wd + .016; y = np.abs(y); return np.where(y < a, y / a, np.where(y < a + c, 1 + (y - a) / c, 2 + (y - a - c) / (.80 - a - c)))
    g = lambda p, u: f_bonnet(p, u) + GAP; b, _ = b.split(g); edge = wall(inner(near(b.edges(), g)), along=.016); BACKING.append(backing(inner(near(b.edges(), g)), .014, .016))
    VENT = rounded([(1.300, .085), (1.300, .285), (1.545, .262), (1.545, .085)], .014); fv = lambda p, u: poly_sdf(np.c_[p[:, 0], np.abs(p[:, 1])], VENT); _, b, w = opening(b, fv, vec=(0, 0, -.030)); lou = []
    for x in np.linspace(1.322, 1.528, 7):
        y = np.linspace(.0865, .2825 - (x - 1.3) * .094, 7); z = hz(np.full(7, x), y); pr = [(.012, -.0015), (-.002, .0008), (-.022, -.012), (-.022, -.0145), (-.003, -.0025), (.012, -.0045), (.012, -.0015)]; G = np.stack([np.stack([np.full(7, x + a), y, z + c], 1) for a, c in pr], 1); s = grid(G); s = fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)); lou.append(s)
    zc = float(top(1.42, .18)); add('bonnet', cat(b, edge, w).both(), 'paint', paint_uv); add('bonnet_slats', cat(*lou).both(), 'black_gloss'); add('vent_tray', fix(box(1.42, .185, zc - .032, .27, .23, .004)).both(), 'black_plastic'); return hz

SILLZ = .355
def sills():
    """Skirt between the blisters."""
    x = np.linspace(.90, -.90, 19); y = sidey(x, np.full(19, .36)); V = np.stack([np.c_[x, y - .030, np.full(19, .357)], np.c_[x, y + .0005, np.full(19, .3475)], np.c_[x, np.full(19, .8505), np.full(19, .322)], np.c_[x, np.full(19, .853), np.full(19, .222)], np.c_[x, np.full(19, .838), np.full(19, .204)], np.c_[x, np.full(19, .70), np.full(19, .214)]], 1); return loft(V, np.tile([0, .004, .010, .010, .008, 0], (19, 1)), rows([1, 2, 4, 1, 1], [3, 4, 3, 3]), (0, 1, 0))

def corner(s, z):
    """x and y of rib s of the glasshouse at height z."""
    w = np.linspace(0, 3, 80); P = green_pt(np.array([float(s)]), w)[0]; return np.interp(z, P[:, 2], P[:, 0]), np.interp(z, P[:, 2], P[:, 1])
ax_ = lambda z: float(corner(4.05, z)[0]); cx_ = lambda z: float(corner(10.75, z)[0])
GF = rounded([(ax_(.935) - .050, .935), (-.496, .967), (-.502, 1.303), (ax_(1.303) - .046, 1.303)], [.018, .018, .018, .030]); GR = rounded([(-.566, .969), (cx_(.985) + .135, .985), (cx_(1.300) + .105, 1.300), (-.572, 1.304)], [.018, .022, .030, .018])
WIND = rounded([(-.692, .902), (.692, .902), (.536, 1.306), (-.536, 1.306)], [.03, .03, .045, .045]); REARW = rounded([(-.640, 1.004), (.640, 1.004), (.492, 1.302), (-.492, 1.302)], [.03, .03, .045, .045])
f_gF = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), GF)); f_gR = lambda p, u: when((p[:, 1] > .40) & (p[:, 0] < -.4), poly_sdf(xz(p), GR))
f_wind = lambda p, u: when(u[:, 0] < 4.6, poly_sdf(yz(p), WIND)); f_rear = lambda p, u: when(u[:, 0] > 9.8, poly_sdf(yz(p), REARW))

def glasshouse():
    g = fix(green_sheet(1.2)); black, gl, seal, lines = [], {}, [], {}
    for nm, f, wd in (('wind', f_wind, .020), ('rearw', f_rear, .022), ('sideF', f_gF, .010), ('sideR', f_gR, .012)):
        a, g = g.split(f); lp, ln, cl = chain(near(g.edges(), f)); q = lp + ln * .0008; q = slim(even(np.vstack([q, q[:1]]) if cl else q, .010)); lines[nm] = (q[:-1] if cl else q, cl); c, b = a.split(lambda p, u: f(p, u) + wd); gl[nm] = c.offset(-.0030); black += [b.offset(-.0030), wall(inner(near(g.edges(), f)), along=.0175)]
    bp, g = g.split(lambda p, u: when((p[:, 1] > .5) & (p[:, 2] > .955), poly_sdf(xz(p), [(-.488, .90), (-.574, .90), (-.580, 1.311), (-.494, 1.311)]))); black.append(bp.offset(-.0015))
    add('pillars', lighter(g.both(), green_uv), 'paint')
    for k, v in gl.items(): add('glass_' + k, v.both(), 'glass_front' if k == 'wind' else 'glass')
    # Rubber round every pane, gutter along the roof
    for nm in ('sideF', 'sideR'): q, cl = lines[nm]; seal.append(tube(q, .0050, 6, closed=cl).both())
    for nm in ('wind', 'rearw'): q, cl = lines[nm]; q[[0, -1], 1] = 0; seal.append(tube(q, .0060, 6, caps=False).both())
    add('seals', cat(*seal), 'black_plastic')
    s = np.r_[np.full(16, 4.35), np.linspace(4.35, 10.4, 34)[1:-1], np.full(14, 10.4)]; w = np.r_[np.linspace(.20, 2.86, 16), np.full(32, 2.90), np.linspace(2.86, .20, 14)]; P = np.stack([green_pt(np.array([a]), np.array([b]))[0, 0] for a, b in zip(s, w)]); _, nr = plan(GB, s); P = P + np.c_[nr * .0035, np.zeros(len(P))]; P = slim(curve(P, 160)); add('gutter', tube(P, .0056, 7).both(), 'black_gloss')
    p, nr = plan(GB, np.linspace(0, 14, 90)); z = top(p[:, 0], p[:, 1]); q = np.c_[p + nr * .0025, z + .003]; q[0, 1] = q[-1, 1] = 0; add('belt', cat(tube(slim(q), .0075, 8, caps=False)).both(), 'black_plastic'); return black

def build():
    paint, dark, gloss, side = [], [], [], []; body = fix(body_sheet(1.25)); _, body = body.split(lambda p, u: np.where(p[:, 2] > .86, poly_sdf(xy(p), HULL) + .030, big)); _, body = body.split(lambda p, u: np.where((p[:, 0] > 1.70) & (p[:, 2] < .60), p[:, 2] - .50, big)); _, body = body.split(lambda p, u: np.where((p[:, 0] < -1.68) & (p[:, 2] < .66), p[:, 2] - .58, big))
    # Blisters replace the plain side round the wheels
    for A in (AF, AR):
        _, body = body.split(f_blister(A)); b, O = blister(A); side.append(b); e = b.edges(); zz = A['z0'] if A is AF else A['z1']; k = (np.abs(e[0][..., 2] - zz) < 1e-4).all(1); side.append(wall((e[0][k], e[1][k], e[2][k]), along=.030)); Oh = arch_path({**A, 'z0': .275 if A is AF else .206, 'z1': .206 if A is AF else .365})[0]; O = np.c_[Oh[:, 0], flank(*Oh.T), Oh[:, 1]]; c0 = np.array([A['cx'], 0, A['zc']]); e = O - [0, A['lip'], 0]; gr = np.where(e[:, 2] > A['zc'], .046 if A is AF else .080, .020 + 0 * e[:, 0]); d = (e - c0) * [1, 0, 1]; d /= np.linalg.norm(d, axis=1, keepdims=True); h1 = e + d * (.012 if A is AF else gr[:, None] * .72); h1[:, 1] = .842; h = e + d * gr[:, None]; h[:, 1] = .785; ins = h.copy(); ins[:, 1] = .43; lo = ins.copy(); lo[:, 2] = np.minimum(lo[:, 2], .21); hub = c0 + [0, .62, 0]
        dark += [outward(grid(np.stack([e, h1], 1)), (0, .5, 0), -1) , outward(grid(np.stack([h1, h], 1)), hub, -1), outward(grid(np.stack([h, ins], 1)), hub, -1), fix(grid(np.stack([ins, lo], 1), np.tile([0, 1.0, 0], (len(e), 2, 1)))), tube(slim(O + [0, -.0015, 0]), .0042, 6)]
    side.append(sills()); dark += bumpers() + [box(1.662, .775, .2210, .016, .170, .0165), box(-1.636, .775, .3230, .016, .150, .0120)]
    a, body, w = opening(body, f_nose, .036); gloss.append(w); a, body, w = opening(body, f_tail, .038); gloss.append(w); nose(); tail(); badges()
    _, body = body.split(lambda p, u: f_bonnet(p, u) - GAP); paint.append(wall(inner(near(body.edges(), lambda p, u: f_bonnet(p, u) - GAP)), along=.016)); a, body, w = opening(body, f_cowl, vec=(0, 0, -.012)); dark += [w, a.move(0, 0, -.012)]
    bonnet()
    for f in (f_door, f_boot): a, body = panel(body, f); paint.append(a)
    paint.append(body); whole = cat(*paint).both(); a, whole = panel(whole, f_fuel); add('body', whole + a, 'paint', body_uv); add('blisters', cat(*side).both(), 'paint', sgn_side_uv)
    black = glasshouse(); add('surrounds', lighter(cat(*black, *gloss), None, 4, .0003, 1.2).both(), 'black_gloss'); add('dark', plain(EX.pierce(cat(*dark, *BACKING).both())), 'black_plastic'); return OBJ
