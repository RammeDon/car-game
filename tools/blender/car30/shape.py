"""Number 30: the surfaces of the body for the left half. Boxy three-box saloon, so the skin is not a free spline
sheet but ribs with straight legs and small fillets: every crease keeps its own radius from nose to tail.
Car axes as in carlib: X forward, Y left, Z up, origin on the ground midway between the axles."""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np, math
from scipy.interpolate import CubicSpline
from carlib import *

WB, TF, TR, RW, TW = 1.2825, 1.45, 1.46, .310, .215   # half wheelbase, tracks, tyre radius and width

def spl(*p):
    """Smooth curve through (x, value) points, straight on beyond the ends."""
    p = np.array(sorted(p), float); c = CubicSpline(p[:, 0], p[:, 1], bc_type='natural'); a, b = p[0, 0], p[-1, 0]
    return lambda x: np.where(x < a, p[0, 1] + c(a, 1) * (np.asarray(x) - a), np.where(x > b, p[-1, 1] + c(b, 1) * (np.asarray(x) - b), c(np.clip(x, a, b))))

# ---- Lower body ----
PLAN = np.array([(2.105, 0), (2.103, .20), (2.091, .42), (2.058, .605), (1.985, .725), (1.86, .785), (1.68, .806), (1.45, .813), (1.10, .817), (.70, .820), (.30, .821), (-.10, .821), (-.50, .821), (-.90, .820), (-1.28, .817), (-1.58, .811), (-1.82, .797), (-1.98, .755), (-2.062, .655), (-2.092, .47), (-2.10, .24), (-2.10, 0)])
CENTRE = spl((2.12, .7365), (2.0, .763), (1.8, .806), (1.55, .841), (1.28, .8675), (1.0, .891), (.75, .912), (.40, .936), (0, .957), (-.5, .972), (-1.0, .984), (-1.45, .9935), (-1.8, .9965), (-2.12, .9945)); CROWN = .036
top = lambda x, y: CENTRE(x) - CROWN * np.abs(y) ** 2.0
CREASE = spl((2.06, .708), (1.90, .734), (1.60, .772), (1.28, .800), (.70, .836), (0, .859), (-.70, .872), (-1.28, .880), (-1.80, .885), (-2.10, .886))
XC = [1.72, 1.71, 1.69, 1.65, 1.58, 1.50, 1.38, 1.22, .98, .66, .30, -.08, -.46, -.82, -1.12, -1.34, -1.50, -1.60, -1.68, -1.73, -1.76, -1.77]
# Corner points of a rib: inset from the plan line, height, length of the fillet along the legs
SIDE = [(.17, .232, 0), (.030, .206, .010), (.011, .345, .070), (.0015, .58, .090), (.0060, -.017, .007), (0, 0, .0030), (.0335, None, .013)]
NOSE = [(.20, .232, 0), (.110, .206, .010), (.070, .345, .050), (.040, .515, .030), (.006, .688, .010), (0, .708, .0055), (.013, None, .0085)]
TAIL = [(.18, .322, 0), (.075, .300, .010), (.045, .420, .040), (.022, .600, .040), (.008, .866, .008), (0, .886, .0045), (.015, None, .0065)]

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

def body_pt(s, w):
    p, n = plan(PLAN, s); wf, wr = smooth(.22, .92, n[:, 0]), smooth(.22, .92, -n[:, 0]); ws = 1 - wf - wr; V, D = [], []
    for k, (a, f, r) in enumerate(zip(SIDE, NOSE, TAIL)):
        i = a[0] * ws + f[0] * wf + r[0] * wr; xy = p - n * i[:, None]; za = CREASE(p[:, 0]) + a[1] if k in (4, 5) else a[1]; z = top(xy[:, 0], xy[:, 1]) if a[1] is None else za * ws + f[1] * wf + r[1] * wr; V.append(np.c_[xy, z]); D.append(a[2] * ws + f[2] * wf + r[2] * wr)
    xc = bspline_basis(len(PLAN), s) @ np.array(XC, float); V.append(np.c_[xc, 0 * xc, top(xc, 0 * xc)]); D.append(0 * xc); return ribs(np.stack(V, 1), np.stack(D, 1), w, top)

# ---- Bumpers: deeper boxes around both ends, from the centre to the wheel arch ----
BPF = np.array([(2.173, 0), (2.171, .22), (2.158, .44), (2.122, .625), (2.035, .765), (1.90, .834), (1.75, .860), (1.60, .8675), (1.45, .868), (1.28, .868)])
BPR = np.array([(-2.173, 0), (-2.172, .24), (-2.161, .46), (-2.126, .645), (-2.035, .772), (-1.89, .838), (-1.74, .861), (-1.58, .8675), (-1.43, .868), (-1.28, .868)])
BUMPF = [(.125, .554, 0), (.012, .534, .012), (0, .502, .012), (0, .415, .030), (.013, .300, .030), (.034, .216, .008), (.060, .206, .010), (.20, .226, 0)]
BUMPR = [(.120, .624, 0), (.012, .606, .012), (0, .574, .012), (0, .455, .030), (.020, .345, .020), (.050, .320, .010), (.20, .326, 0)]
def bump_pt(ctrl, prof):
    def f(s, w):
        p, n = plan(ctrl, s)
        if ctrl[0, 0] < 0: n = -n
        V = np.stack([np.c_[p - n * i, np.full(len(p), z)] for i, z, _ in prof], 1); return ribs(V, np.tile([d for *_, d in prof], (len(p), 1)), w)
    return f

# ---- Glasshouse ----
GB = np.array([(.715, 0), (.709, .24), (.684, .45), (.630, .620), (.552, .712), (.425, .750), (.18, .762), (-.18, .766), (-.55, .764), (-.90, .756), (-1.16, .738), (-1.325, .690), (-1.410, .560), (-1.44, .33), (-1.45, 0)])
GT = np.array([(.182, 0), (.178, .21), (.160, .40), (.118, .530), (.045, .582), (-.08, .599), (-.27, .605), (-.46, .606), (-.64, .603), (-.79, .592), (-.905, .555), (-.980, .455), (-1.010, .30), (-1.022, .15), (-1.025, 0)])
RXC = [-.02, -.025, -.04, -.07, -.12, -.20, -.32, -.45, -.57, -.67, -.74, -.785, -.805, -.815, -.82]
ROOF = spl((.19, 1.3265), (.05, 1.3485), (-.10, 1.3620), (-.30, 1.3690), (-.50, 1.3675), (-.72, 1.3580), (-.90, 1.3430), (-1.04, 1.3275)); roof = lambda x, y: ROOF(x) - .094 * np.abs(y) ** 2.0
def green_pt(s, w):
    B = bspline_basis(len(GB), s); b, t, xc = B @ GB, B @ GT, B @ np.array(RXC); zb = top(b[:, 0], b[:, 1]) - .004; b3 = np.c_[b, zb]; t3 = np.c_[t, roof(t[:, 0], t[:, 1])]
    _, n = plan(GB, s); m = (b3 + t3) / 2 + np.c_[n * .013, 0 * zb]; lo = b3 + (b3 - m) * .20
    V = np.stack([lo, m, t3, np.c_[xc, 0 * xc, roof(xc, 0 * xc)]], 1); wf = smooth(.5, .95, np.abs(n[:, 0])); D = np.stack([0 * xc, 0 * xc + .17, .030 + .018 * wf, 0 * xc], 1); return ribs(V, D, w, roof)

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

def body_sheet(fine=1.0):
    n = len(PLAN) - 1; s = dense(PLAN, [(0, 3, .020 * fine), (3, 6, .014 * fine), (6, 9.2, .030 * fine), (9.2, 13.4, .024 * fine), (13.4, 16, .030 * fine), (16, 19, .013 * fine), (19, n, .020 * fine)])
    w = rows([2, 4, 6, 10, 1, 3, 1], [2, 2, 3, 3, 3, 4]); tail = 12 + np.array([.03, .08, .15, .24, .35, .48, .64, .82, 1 - 1e-9]); return skin(body_pt, s, np.unique(np.r_[w[w < 12.0001], tail]))
def green_sheet(fine=1.0):
    s = dense(GB, [(0, 2.6, .035 * fine), (2.6, 6, .014 * fine), (6, 9.6, .030 * fine), (9.6, 13, .016 * fine), (13, 14, .035 * fine)]); f = np.linspace(0, 1, 10)[1:]; return skin(green_pt, s, np.r_[np.linspace(0, .97, 7), np.linspace(1, 1.96, 5), np.linspace(2, 2.95, 7), np.linspace(3, 3.95, 6), 4 + f ** 1.15 * (1 - 1e-9)])

from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
_add = add
def add(name, soup, mat, uv=None, **k):
    bad = np.isnan(soup.P).any((1, 2)) | np.isnan(soup.N).any((1, 2))
    if bad.any(): print('NAN', name, bad.sum(), 'of', len(soup))
    if mat not in ('paint', 'gauge', 'trip') and name != 'tyre': uv = lambda P, N, U: np.zeros((len(P), 2))   # nobody reads these: fewer split corners
    return _add(name, soup, mat, uv, **k)
def filled(P, v): a, b = LinearNDInterpolator(P, v), NearestNDInterpolator(P, v); return lambda *q: (lambda r: np.where(np.isnan(r), b(*q), r))(a(*q))
def _side():
    s = np.linspace(4.6, 18, 420); w = np.linspace(2, 11, 140); P = body_pt(s, w).reshape(-1, 3); return filled(P[:, [0, 2]], P[:, 1])
_S = None
def sidey(x, z):
    """Half width of the plain body side at (x, z), without blisters."""
    global _S; _S = _S or _side(); return _S(np.asarray(x, float), np.asarray(z, float))
def _greens():
    P = green_pt(np.linspace(0, 14, 281), np.linspace(.2, 3, 90)); a, b = P[:80].reshape(-1, 3), P[75:215].reshape(-1, 3); c = P[210:].reshape(-1, 3); m = lambda q: np.concatenate([q, q * [1, -1, 1]]); return filled(m(a)[:, 1:], m(a)[:, 0]), filled(b[:, [0, 2]], b[:, 1]), filled(m(c)[:, 1:], m(c)[:, 0])
_G = None
def windx(y, z): global _G; _G = _G or _greens(); return _G[0](np.asarray(y, float), np.asarray(z, float))
def glassy(x, z): global _G; _G = _G or _greens(); return _G[1](np.asarray(x, float), np.asarray(z, float))
def rearx(y, z): global _G; _G = _G or _greens(); return _G[2](np.asarray(y, float), np.asarray(z, float))
