"""Number 2, Skarv Rev: the surfaces of the body for the left half. Short, wide and square: seen from above a rectangle, because the shoulder runs
straight from lamp to lamp like the rail of a boat, and only below it the doors draw in between the wheel boxes. Roof and engine lid are one long
fall to a chopped tail. Car axes: X forward, Y left, Z up, origin on the ground midway between the axles."""
import os, sys; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.append(os.path.join(HERE, '../car41'))
from kit import *

WB, TF, TR, RW, TW = 1.265, 1.54, 1.54, .320, .225   # half wheelbase, tracks, tyre radius and width

# ---- Lower body ----
PLAN = np.array([(2.035, 0), (2.032, .25), (2.020, .48), (1.992, .67), (1.925, .805), (1.80, .876), (1.60, .895), (1.30, .898), (.90, .898), (.50, .897), (.10, .896), (-.30, .896), (-.70, .898), (-1.10, .899), (-1.45, .898), (-1.68, .888), (-1.825, .845), (-1.900, .740), (-1.926, .560), (-1.932, .36), (-1.934, .18), (-1.934, 0)])
CENTRE = spl((2.06, .716), (1.8, .764), (1.5, .814), (1.2, .855), (.95, .883), (.6, .910), (0, .934), (-.6, .944), (-1.2, .944), (-1.7, .934), (-1.95, .926)); CROWN = .030
top = lambda x, y: CENTRE(x) - CROWN * np.abs(y) ** 2.0
CREASE = lambda x: .690 + (2.0 - np.asarray(x, float)) * .0430     # a ruler, lamp to lamp
XC = [1.68, 1.67, 1.65, 1.61, 1.54, 1.45, 1.32, 1.14, .90, .60, .26, -.10, -.44, -.76, -1.02, -1.22, -1.38, -1.48, -1.55, -1.59, -1.61, -1.62]
draw = lambda x: .088 * smooth(.800, .560, x) * smooth(-.800, -.540, x)     # how far the doors lie inside the rail
# Corner points of a rib: inset from the plan line, height (two of them counted from the crease), length of the fillet along the legs, share of the drawn-in door
SIDE = [(.17, .230, 0, 0), (.030, .206, .010, .35), (.012, .330, .030, .85), (.004, .56, .100, 1.0), (.012, -.050, .020, .82), (0, 0, .0045, 0), (.075, None, .016, 0)]
NOSE = [(.20, .250, 0), (.100, .226, .010), (.070, .320, .050), (.030, .500, .030), (.009, .684, .008), (0, .704, .0060), (.034, None, .012)]
TAIL = [(.18, .330, 0), (.060, .310, .010), (.030, .420, .040), (.008, .600, .040), (.004, .846, .008), (0, .864, .0050), (.030, None, .012)]
def body_pt(s, w):
    p, n = plan(PLAN, s); wf, wr = smooth(.22, .92, n[:, 0]), smooth(.22, .92, -n[:, 0]); ws = 1 - wf - wr; V, D = [], []; dr = draw(p[:, 0])
    for k, (a, f, r) in enumerate(zip(SIDE, NOSE, TAIL)):
        i = (a[0] + a[3] * dr) * ws + f[0] * wf + r[0] * wr; xy_ = p - n * i[:, None]; za = CREASE(p[:, 0]) + a[1] if k in (4, 5) else a[1]; z = top(xy_[:, 0], xy_[:, 1]) if a[1] is None else za * ws + f[1] * wf + r[1] * wr; V.append(np.c_[xy_, z]); D.append(a[2] * ws + f[2] * wf + r[2] * wr)
    xc = bspline_basis(len(PLAN), s) @ np.array(XC, float); V.append(np.c_[xc, 0 * xc, top(xc, 0 * xc)]); D.append(0 * xc); return ribs(np.stack(V, 1), np.stack(D, 1), w, top)

# ---- Lower lip of the nose, one deep plate in front of the radiator ----
BPF = np.array([(2.066, 0), (2.063, .25), (2.051, .48), (2.022, .68), (1.950, .824), (1.82, .892), (1.62, .904), (1.45, .904), (1.265, .904)])
BUMPF = [(.090, .522, 0), (.010, .512, .010), (0, .496, .010), (.012, .330, .060), (.030, .232, .012), (.050, .206, .010), (.20, .224, 0)]
def bump_pt(ctrl, prof):
    def f(s, w): p, n = plan(ctrl, s); V = np.stack([np.c_[p - n * i, np.full(len(p), z)] for i, z, _ in prof], 1); return ribs(V, np.tile([d for *_, d in prof], (len(p), 1)), w)
    return f

# ---- Glasshouse: upright screen, square roof, engine lid falling to the tail ----
GB = np.array([(.985, 0), (.978, .25), (.950, .47), (.890, .640), (.790, .728), (.60, .762), (.32, .772), (0, .775), (-.34, .774), (-.70, .770), (-1.10, .764), (-1.48, .745), (-1.70, .640), (-1.765, .36), (-1.775, 0)])
GT = np.array([(.565, 0), (.560, .20), (.542, .38), (.500, .515), (.420, .572), (.29, .590), (.10, .597), (-.10, .599), (-.28, .598), (-.44, .594), (-.58, .584), (-.690, .540), (-.735, .40), (-.750, .20), (-.752, 0)])
RXC = [.32, .315, .30, .27, .21, .14, .05, -.05, -.14, -.23, -.31, -.38, -.43, -.45, -.46]
ROOF = spl((.58, 1.2590), (.42, 1.2850), (.22, 1.3030), (0, 1.3150), (-.20, 1.3190), (-.42, 1.3150), (-.62, 1.3020), (-.77, 1.2850)); roof = lambda x, y: ROOF(x) - .070 * np.abs(y) ** 2.0
def green_pt(s, w):
    B = bspline_basis(len(GB), s); b, t, xc = B @ GB, B @ GT, B @ np.array(RXC); zb = top(b[:, 0], b[:, 1]) - .004; b3 = np.c_[b, zb]; t3 = np.c_[t, roof(t[:, 0], t[:, 1])]
    _, n = plan(GB, s); m = (b3 + t3) / 2 + np.c_[n * .009, 0 * zb]; lo = b3 + (b3 - m) * .20
    V = np.stack([lo, m, t3, np.c_[xc, 0 * xc, roof(xc, 0 * xc)]], 1); wf = smooth(.5, .95, np.abs(n[:, 0])); D = np.stack([0 * xc, 0 * xc + .17, .020 + .014 * wf, 0 * xc], 1); return ribs(V, D, w, roof)

NP, NG = len(PLAN) - 1, len(GB) - 1
def body_sheet(fine=1.0):
    s = dense(PLAN, [(0, 3, .022 * fine), (3, 6, .013 * fine), (6, 8, .032 * fine), (8, 9.4, .016 * fine), (9.4, 11.4, .030 * fine), (11.4, 13, .016 * fine), (13, 15, .028 * fine), (15, 18.2, .013 * fine), (18.2, NP, .022 * fine)])
    w = rows([2, 3, 6, 6, 3, 3, 1], [2, 2, 4, 4, 3, 4]); tail = 12 + np.array([.03, .08, .15, .24, .35, .48, .64, .82, 1 - 1e-9]); return skin(body_pt, s, np.unique(np.r_[w[w < 12.0001], tail]))
def green_sheet(fine=1.0):
    s = dense(GB, [(0, 2.6, .035 * fine), (2.6, 6, .014 * fine), (6, 10.6, .030 * fine), (10.6, 13, .014 * fine), (13, NG, .035 * fine)]); f = np.linspace(0, 1, 10)[1:]; return skin(green_pt, s, np.r_[np.linspace(0, .97, 7), np.linspace(1, 1.96, 6), np.linspace(2, 2.95, 7), np.linspace(3, 3.95, 6), 4 + f ** 1.15 * (1 - 1e-9)])

def _side(): s = np.linspace(4.4, 17, 420); w = np.linspace(2, 11, 140); P = body_pt(s, w).reshape(-1, 3); return filled(P[:, [0, 2]], P[:, 1])
_S = None
def sidey(x, z):
    """Half width of the body side at (x, z)."""
    global _S; _S = _S or _side(); return _S(np.asarray(x, float), np.asarray(z, float))
def _greens():
    P = green_pt(np.linspace(0, NG, 281), np.linspace(.2, 3, 90)); a, b, c = P[:80].reshape(-1, 3), P[75:240].reshape(-1, 3), P[228:].reshape(-1, 3); m = lambda q: np.concatenate([q, q * [1, -1, 1]]); return filled(m(a)[:, 1:], m(a)[:, 0]), filled(b[:, [0, 2]], b[:, 1]), filled(m(c)[:, :2], m(c)[:, 2])
_G = None
def windx(y, z): global _G; _G = _G or _greens(); return _G[0](np.asarray(y, float), np.asarray(z, float))
def glassy(x, z): global _G; _G = _G or _greens(); return _G[1](np.asarray(x, float), np.asarray(z, float))
def lidz(x, y):
    """Height of the engine lid."""
    global _G; _G = _G or _greens(); return _G[2](np.asarray(x, float), np.asarray(y, float))
