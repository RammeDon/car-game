"""Number 41, Skarv Fyr: the surfaces of the body for the left half. An upright three-box saloon: long flat bonnet, tall cabin set far back,
short boot, one straight shoulder crease from the head lamps to the tail lamps. Car axes: X forward, Y left, Z up, origin on the ground midway between the axles."""
from kit import *

WB, TF, TR, RW, TW = 1.32, 1.48, 1.47, .315, .215   # half wheelbase, tracks, tyre radius and width

# ---- Lower body ----
PLAN = np.array([(2.125, 0), (2.123, .22), (2.112, .44), (2.088, .62), (2.035, .748), (1.93, .814), (1.75, .837), (1.50, .844), (1.10, .847), (.70, .848), (.30, .849), (-.10, .849), (-.50, .849), (-.90, .848), (-1.32, .846), (-1.62, .841), (-1.90, .830), (-2.12, .804), (-2.265, .735), (-2.325, .59), (-2.342, .40), (-2.345, .20), (-2.345, 0)])
CENTRE = spl((2.14, .802), (1.9, .823), (1.6, .848), (1.3, .872), (1.0, .895), (.75, .914), (.4, .937), (0, .954), (-.5, .967), (-1.0, .9745), (-1.5, .9735), (-1.9, .963), (-2.36, .943)); CROWN = .030
top = lambda x, y: CENTRE(x) - CROWN * np.abs(y) ** 2.0
CREASE = lambda x: .772 + (2.1 - np.asarray(x, float)) * .0300     # a ruler, lamp to lamp
XC = [1.72, 1.71, 1.69, 1.65, 1.58, 1.50, 1.38, 1.22, .98, .66, .30, -.08, -.46, -.84, -1.20, -1.46, -1.66, -1.79, -1.88, -1.94, -1.98, -2.0, -2.01]
# Corner points of a rib: inset from the plan line, height (two of them counted from the crease), length of the fillet along the legs
SIDE = [(.17, .225, 0), (.030, .205, .010), (.013, .345, .070), (.002, .60, .110), (.0105, -.036, .012), (0, 0, .0040), (.052, None, .018)]
NOSE = [(.20, .240, 0), (.115, .220, .010), (.080, .345, .050), (.036, .505, .030), (.010, .752, .008), (0, .772, .0060), (.030, None, .010)]
TAIL = [(.18, .330, 0), (.075, .310, .010), (.045, .420, .040), (.010, .590, .040), (.004, .884, .008), (0, .902, .0050), (.024, None, .010)]
def body_pt(s, w):
    p, n = plan(PLAN, s); wf, wr = smooth(.22, .92, n[:, 0]), smooth(.22, .92, -n[:, 0]); ws = 1 - wf - wr; V, D = [], []
    for k, (a, f, r) in enumerate(zip(SIDE, NOSE, TAIL)):
        i = a[0] * ws + f[0] * wf + r[0] * wr; xy_ = p - n * i[:, None]; za = CREASE(p[:, 0]) + a[1] if k in (4, 5) else a[1]; z = top(xy_[:, 0], xy_[:, 1]) if a[1] is None else za * ws + f[1] * wf + r[1] * wr; V.append(np.c_[xy_, z]); D.append(a[2] * ws + f[2] * wf + r[2] * wr)
    xc = bspline_basis(len(PLAN), s) @ np.array(XC, float); V.append(np.c_[xc, 0 * xc, top(xc, 0 * xc)]); D.append(0 * xc); return ribs(np.stack(V, 1), np.stack(D, 1), w, top)

# ---- Bumpers: a straight beam bolted in front of nose and tail, with an air dam and a valance set back below it ----
BPF = np.array([(2.203, 0), (2.201, .24), (2.191, .48), (2.163, .670), (2.090, .800), (1.955, .862), (1.80, .879), (1.62, .8825), (1.47, .883), (1.32, .883)])
BPR = np.array([(-2.420, 0), (-2.419, .24), (-2.409, .48), (-2.380, .665), (-2.300, .795), (-2.150, .858), (-1.96, .878), (-1.76, .8825), (-1.53, .883), (-1.32, .883)])
BUMPF = [(.125, .528, 0), (.012, .520, .012), (0, .506, .010), (0, .384, .010), (.010, .372, .008), (.046, .366, .008), (.038, .226, .014), (.060, .204, .010), (.20, .226, 0)]
BUMPR = [(.120, .585, 0), (.012, .577, .012), (0, .563, .010), (0, .441, .010), (.010, .429, .008), (.046, .423, .008), (.052, .336, .014), (.075, .316, .010), (.20, .326, 0)]
def bump_pt(ctrl, prof):
    def f(s, w):
        p, n = plan(ctrl, s)
        if ctrl[0, 0] < 0: n = -n
        V = np.stack([np.c_[p - n * i, np.full(len(p), z)] for i, z, _ in prof], 1); return ribs(V, np.tile([d for *_, d in prof], (len(p), 1)), w)
    return f

# ---- Glasshouse: upright screen, tall sides, steep rear window ----
GB = np.array([(.725, 0), (.719, .25), (.695, .47), (.645, .642), (.565, .724), (.42, .754), (.15, .764), (-.25, .768), (-.65, .766), (-1.02, .758), (-1.32, .742), (-1.520, .698), (-1.625, .570), (-1.665, .33), (-1.675, 0)])
GT = np.array([(.375, 0), (.370, .22), (.350, .42), (.305, .555), (.225, .606), (.08, .622), (-.15, .629), (-.42, .631), (-.70, .629), (-.95, .621), (-1.15, .596), (-1.285, .505), (-1.332, .33), (-1.345, .16), (-1.348, 0)])
RXC = [.16, .155, .14, .11, .05, -.04, -.18, -.36, -.54, -.70, -.84, -.94, -1.00, -1.03, -1.04]
ROOF = spl((.385, 1.3490), (.24, 1.3735), (.05, 1.3890), (-.20, 1.3980), (-.50, 1.4000), (-.80, 1.3940), (-1.10, 1.3790), (-1.36, 1.3530)); roof = lambda x, y: ROOF(x) - .078 * np.abs(y) ** 2.0
def green_pt(s, w):
    B = bspline_basis(len(GB), s); b, t, xc = B @ GB, B @ GT, B @ np.array(RXC); zb = top(b[:, 0], b[:, 1]) - .004; b3 = np.c_[b, zb]; t3 = np.c_[t, roof(t[:, 0], t[:, 1])]
    _, n = plan(GB, s); m = (b3 + t3) / 2 + np.c_[n * .011, 0 * zb]; lo = b3 + (b3 - m) * .20
    V = np.stack([lo, m, t3, np.c_[xc, 0 * xc, roof(xc, 0 * xc)]], 1); wf = smooth(.5, .95, np.abs(n[:, 0])); D = np.stack([0 * xc, 0 * xc + .17, .024 + .014 * wf, 0 * xc], 1); return ribs(V, D, w, roof)

NP, NG = len(PLAN) - 1, len(GB) - 1
def body_sheet(fine=1.0):
    s = dense(PLAN, [(0, 3, .022 * fine), (3, 6, .013 * fine), (6, 10, .032 * fine), (10, 14, .024 * fine), (14, 16.4, .030 * fine), (16.4, 19.4, .013 * fine), (19.4, NP, .022 * fine)])
    w = rows([2, 4, 6, 10, 2, 3, 1], [2, 2, 3, 3, 3, 4]); tail = 12 + np.array([.03, .08, .15, .24, .35, .48, .64, .82, 1 - 1e-9]); return skin(body_pt, s, np.unique(np.r_[w[w < 12.0001], tail]))
def green_sheet(fine=1.0):
    s = dense(GB, [(0, 2.6, .035 * fine), (2.6, 6, .014 * fine), (6, 9.6, .030 * fine), (9.6, 13, .016 * fine), (13, NG, .035 * fine)]); f = np.linspace(0, 1, 10)[1:]; return skin(green_pt, s, np.r_[np.linspace(0, .97, 7), np.linspace(1, 1.96, 5), np.linspace(2, 2.95, 7), np.linspace(3, 3.95, 6), 4 + f ** 1.15 * (1 - 1e-9)])

def _side(): s = np.linspace(4.6, 18.6, 420); w = np.linspace(2, 11, 140); P = body_pt(s, w).reshape(-1, 3); return filled(P[:, [0, 2]], P[:, 1])
_S = None
def sidey(x, z):
    """Half width of the plain body side at (x, z), without arches."""
    global _S; _S = _S or _side(); return _S(np.asarray(x, float), np.asarray(z, float))
def _greens():
    P = green_pt(np.linspace(0, NG, 281), np.linspace(.2, 3, 90)); a, b, c = P[:80].reshape(-1, 3), P[75:215].reshape(-1, 3), P[205:].reshape(-1, 3); m = lambda q: np.concatenate([q, q * [1, -1, 1]]); return filled(m(a)[:, 1:], m(a)[:, 0]), filled(b[:, [0, 2]], b[:, 1]), filled(m(c)[:, 1:], m(c)[:, 0])
_G = None
def windx(y, z): global _G; _G = _G or _greens(); return _G[0](np.asarray(y, float), np.asarray(z, float))
def glassy(x, z): global _G; _G = _G or _greens(); return _G[1](np.asarray(x, float), np.asarray(z, float))
def rearx(y, z): global _G; _G = _G or _greens(); return _G[2](np.asarray(y, float), np.asarray(z, float))
