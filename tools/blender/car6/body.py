"""Number 6: panels, glass, lamps and openings, all cut out of the one skin sheet."""
import math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from carlib import *
from car_body import honey, inner, near
import shape as S
from exhaust import System, notched
from thin import add, lighter, plain, simplify, soften
from shape import WB, ARCH, K, NV

# ---- Livery atlas: left, right, top, front and rear view of the car side by side, metres to uv ----
PX = 4096; SC = 850 / PX; X0, Z0, Y0 = 2.06, 1.425, .895
CHART = {'left': (.004, .0020), 'right': (.004, .2640), 'top': (.004, .5262), 'front': (.004, .8975), 'rear': (.385, .8975), 'plateL': (.850, .010), 'plateR': (.850, .080), 'blade': (.850, .150)}; SQF, SQR = .80, .425
def chart_uv(kind, p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; u0, v0 = CHART[kind]
    u, v = {'left': ((X0 - x) * SC, (Z0 - z) * SC), 'right': ((X0 + x - .16) * SC, (Z0 - z) * SC), 'top': ((X0 - x) * SC, (Y0 - .02 - y) * SC), 'front': ((y + Y0) * SC, (.735 - z) * SC * SQF), 'rear': ((Y0 - y) * SC, (1.30 - z) * SC * SQR), 'plateL': ((-1.32 - x) * SC, (1.45 - z) * SC), 'plateR': ((x + 1.78) * SC, (1.45 - z) * SC), 'blade': ((-1.44 - x) * SC, (.53 - y) * SC)}[kind]
    return np.stack([u0 + u, 1 - (v0 + v)], -1)
def charted(s):
    """Lay a painted surface out on the atlas. It is cut exactly where the view changes, so graphics have clean edges."""
    out = []; W = lambda n, p: (np.abs(n[..., 1]) * 1.12, np.abs(n[..., 2]), np.abs(n[..., 0]) * 1.02 * (np.abs(p[..., 0]) > 1.42))
    def part(q, g): d = g(q.N, q.P); t = Soup(q.P, q.N, np.stack([d, d * 0], -1)); return t.split(lambda p, u: u[:, 0])
    side, rest = part(s, lambda n, p: np.maximum(W(n, p)[1], W(n, p)[2]) - W(n, p)[0]); top, end = part(rest, lambda n, p: W(n, p)[2] - W(n, p)[1])
    for q, a, b, ax in ((side, 'left', 'right', 1), (top, 'top', 'top', 2), (end, 'front', 'rear', 0)):
        pos = q.N[..., ax].mean(1) > 0
        for m, k in ((pos, a), (~pos, b)):
            if m.any(): out.append(Soup(q.P[m], q.N[m], chart_uv(k, q.P[m])))
    return cat(*out)
PLAIN = lambda P, N, U: np.tile([[.985, .20]], (len(P), 1)); PLAIN2 = lambda P, N, U: np.tile([[.985, .16]], (len(P), 1))  # patches of base colour and of signal colour

# ---- Outlines ----
xz = lambda p: p[:, [0, 2]]; yz = lambda p: p[:, [1, 2]]; xy = lambda p: p[:, [0, 1]]; big = 9.
when = lambda c, d: np.where(c, d, big)
class Facet:
    """A flat drawing board held in front of a corner of the car. Outlines are given by points on the car."""
    def __init__(s, o, n): s.o, n = np.array(o, float), np.array(n, float); s.n = n / np.linalg.norm(n); a = np.cross([0, 0, 1], s.n); s.a = a / np.linalg.norm(a); s.b = np.cross(s.n, s.a)
    def __call__(s, p): q = np.asarray(p, float) - s.o; return np.stack([q @ s.a, q @ s.b], -1)
LAMP = Facet((1.76, .66, .68), (.60, .42, .68)); LAMPR = Facet((-1.66, .66, .82), (-.78, .60, .16)); CORNER = Facet((1.83, .74, .37), (.80, .60, 0)); CORNERR = Facet((-1.70, .76, .42), (-.72, .69, 0))
HEAD = [(1.905, .428, .598), (1.868, .600, .600), (1.775, .748, .634), (1.665, .805, .690), (1.560, .822, .752), (1.440, .815, .806), (1.560, .752, .787), (1.690, .640, .748), (1.785, .520, .708), (1.842, .432, .678)]
TAIL = [(-1.692, .568, .672), (-1.640, .745, .690), (-1.592, .775, .762), (-1.572, .735, .860), (-1.560, .655, .985), (-1.545, .605, 1.075), (-1.600, .578, 1.020), (-1.668, .568, .900)]
INTAKE = [(-.430, .238), (.430, .238), (.525, .395), (.485, .478), (-.485, .478), (-.525, .395)]; SLOT = [(-.392, .588), (.392, .588), (.386, .634), (.10, .628), (-.10, .628), (-.386, .634)]
DUCT = [(1.89, .625, .262), (1.72, .860, .285), (1.72, .860, .372), (1.80, .800, .498), (1.88, .690, .452)]; RCUT = [(-1.745, .640, .370), (-1.655, .860, .385), (-1.655, .860, .500), (-1.735, .690, .492)]
f_head = lambda p, u=None: when((p[:, 0] > 1.30) & (p[:, 1] > .2), poly_sdf(LAMP(p), LAMP(HEAD), .016)); f_tail = lambda p, u=None: when((p[:, 0] < -1.35) & (p[:, 1] > .2), poly_sdf(LAMPR(p), LAMPR(TAIL), .018))
f_intake = lambda p, u=None: when(p[:, 0] > 1.7, poly_sdf(yz(p), INTAKE, .030)); f_slot = lambda p, u=None: when(p[:, 0] > 1.7, poly_sdf(yz(p), SLOT, .012))
f_duct = lambda p, u=None: when((p[:, 0] > 1.55) & (p[:, 1] > .2), poly_sdf(CORNER(p), CORNER(DUCT), .024)); f_rcut = lambda p, u=None: when((p[:, 0] < -1.5) & (p[:, 1] > .2), poly_sdf(CORNERR(p), CORNERR(RCUT), .024))
VAL = [(-.62, .10), (.62, .10), (.60, .318), (.52, .372), (.24, .392), (-.24, .392), (-.52, .372), (-.60, .318)]
f_val = lambda p, u=None: when(p[:, 0] < -1.55, poly_sdf(yz(p), VAL, .024)); f_plate = lambda p, u=None: when(p[:, 0] < -1.6, poly_sdf(yz(p), [(-.272, .690), (.272, .690), (.272, .815), (-.272, .815)], .012))
DOOR = [(.648, .360), (.664, .620), (.648, .850), (.590, .912), (.485, .954), (.185, 1.150), (.020, 1.253), (-.105, 1.305), (-.300, 1.312), (-.520, 1.306), (-.528, .960), (-.500, .640), (-.505, .382)]
f_door = lambda p, u=None: when(p[:, 1] > .42, poly_sdf(xz(p), DOOR, .030)); sill = lambda x: .356 - .030 * (x + .2)
f_skirt = lambda p, u=None: when((np.abs(p[:, 0]) < .95) & (p[:, 1] > .5), np.maximum(p[:, 2] - sill(p[:, 0]), np.maximum(p[:, 0] - .772, -.784 - p[:, 0])))
BONNET = [(1.845, -.40), (1.853, 0), (1.845, .40), (1.80, .505), (1.70, .612), (1.56, .700), (1.38, .742), (1.10, .728), (.84, .712), (.695, .694), (.80, .600), (.882, .470), (.930, .235), (.944, 0), (.930, -.235), (.882, -.470), (.80, -.600), (.695, -.694), (.84, -.712), (1.10, -.728), (1.38, -.742), (1.56, -.700), (1.70, -.612), (1.80, -.505)]
f_bonnet = lambda p, u=None: when((p[:, 2] > .655) & (p[:, 0] > .5), poly_sdf(xy(p), BONNET, .012))
f_cowl = lambda p, u: when((u[:, 1] > 14) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.45, 14.6 - u[:, 1]) * .05, (u[:, 0] - 7.55) * .09))
GATE = [(-.500, .60), (.500, .60), (.538, .72), (.528, .90), (.500, 1.02), (.428, 1.262), (.395, 1.292), (-.395, 1.292), (-.428, 1.262), (-.500, 1.02), (-.528, .90), (-.538, .72)]
f_gate = lambda p, u=None: when(p[:, 0] < -1.30, poly_sdf(yz(p), GATE, .03))
xl = lambda z: 1.530 + .92 * (z - .555)
f_bumpF = lambda p, u=None: np.where((p[:, 0] > 1.3) & (p[:, 2] < .84), np.maximum(-(p[:, 0] - xl(p[:, 2])), p[:, 2] - .80), big)
f_bumpR = lambda p, u=None: np.where((p[:, 0] < -1.40) & (p[:, 2] < .74), p[:, 2] - (.622 + .020 * smooth(-1.62, -1.46, p[:, 0])), big)
f_fuel = lambda p, u=None: when(p[:, 1] < -.5, np.hypot(p[:, 0] + 1.330, (p[:, 2] - .888) * 1.08) - .068)
WIND = [(-.640, .930), (-.36, .955), (0, .962), (.36, .955), (.640, .930), (.615, 1.000), (.553, 1.180), (.478, 1.322), (.30, 1.341), (0, 1.350), (-.30, 1.341), (-.478, 1.322), (-.553, 1.180), (-.615, 1.000)]
f_wind = lambda p, u=None: when((p[:, 0] > -.03) & (np.abs(p[:, 1]) < .70), poly_sdf(yz(p), WIND, .028)); f_rear = lambda p, u=None: when(p[:, 0] < -1.36, poly_sdf(yz(p), [(-.478, 1.030), (.478, 1.030), (.440, 1.150), (.392, 1.258), (-.392, 1.258), (-.440, 1.150)], .040))
GLASS_D = [(.432, .952), (-.480, .988), (-.492, 1.284), (-.142, 1.282), (-.020, 1.218), (.150, 1.112), (.310, 1.012)]; GLASS_Q = [(-.562, .992), (-1.050, 1.022), (-1.150, 1.078), (-1.040, 1.258), (-.562, 1.284)]
f_gD = lambda p, u=None: when(p[:, 1] > .42, poly_sdf(xz(p), GLASS_D, .024)); f_gQ = lambda p, u=None: when(p[:, 1] > .42, poly_sdf(xz(p), GLASS_Q, .026))
f_slide = lambda p, u=None: when(p[:, 1] > .42, poly_sdf(xz(p), [(-.385, 1.032), (-.030, 1.022), (-.030, 1.170), (-.385, 1.180)], .022))   # sliding pane in the door window
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u=None: np.where((p[:, 1] > .42) & (p[:, 2] < .80), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
def f_gill(i):
    """Slots in the slanted back of the front arch and in the front of the rear one."""
    cx, cz, R = ARCH[i]; sg = 1 if i else -1
    def f(p, u=None):
        dx, dz = (p[:, 0] - cx) * sg, p[:, 2] - cz; r = np.hypot(dx, dz) - R - .0835; a = np.arctan2(dz, dx) * (R + .08); d = np.full(len(p), big)
        for k in range(4): c = -.012 + k * .062; qx, qy = np.abs(r) - .0135, np.abs(a - c) - .024; d = np.minimum(d, np.hypot(np.maximum(qx + .006, 0), np.maximum(qy + .006, 0)) + np.minimum(np.maximum(qx, qy) + .006, 0) - .006)
        return when((p[:, 1] > .5) & (dx > 0), d)
    return f

# A single pipe low on the right, through the dark valance; the silencer sits right behind it
EX = System(tips=[(-1.838, -.395, .306)], r=.045, slash=0, gap=.0195, collar=.0095, can=((-1.724, -.392, .312), (-1.525, -.345, .308), (.106, .070)),
            run=[(-1.462, -.262, .285), (-1.350, -.195, .263), (-1.200, -.180, .254), (-1.000, -.125, .249), (-.860, -.045, .246), (-.640, 0, .245), (-.250, 0, .245), (.100, 0, .245)], run_r=.032, flange_at=.42,
            hang=[((-1.690, -.310, .310), .399), ((-1.060, -.150, .280), .334)], shields=((.10, .32), (.46, .99)), ring=.070)
GAP = .0030; BACKING = []
def backing(e, depth=.011, half=.012):
    """Dark ribbon under a shut line, so that nobody looks through the car."""
    P, N, U = e; n = N.mean(1); t = P[:, 1] - P[:, 0]; c = np.cross(n, t); c = (c / (np.linalg.norm(c, axis=1, keepdims=True) + 1e-9) * half)[:, None]; B = P - N * depth; q = [B[:, 0] - c[:, 0], B[:, 1] - c[:, 0], B[:, 1] + c[:, 0], B[:, 0] + c[:, 0]]
    return fix(Soup(np.concatenate([np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)]), np.concatenate([np.repeat(n[:, None], 3, 1)] * 2), np.zeros((len(P) * 2, 3, 2))))
def turned(e, depth=.013, r=.0022):
    """Edge of a panel: a small rounded roll, then a flange going in."""
    P, N, U = e; t = P[:, 1] - P[:, 0]; t = t / (np.linalg.norm(t, axis=1, keepdims=True) + 1e-12); n = N.mean(1); o = np.cross(t, n); o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-12; o = np.repeat(o[:, None], 2, 1); out = []
    C = P + o * r * .45 - N * r; D = P + o * r * .45 - N * depth
    for (p, m), (q, k) in (((P, N), (C, o)), ((C, o), (D, o))): out.append((np.concatenate([np.stack([p[:, 1], p[:, 0], q[:, 0]], 1), np.stack([p[:, 1], q[:, 0], q[:, 1]], 1)]), np.concatenate([np.stack([m[:, 1], m[:, 0], k[:, 0]], 1), np.stack([m[:, 1], k[:, 0], k[:, 1]], 1)]), np.concatenate([np.stack([U[:, 1], U[:, 0], U[:, 0]], 1), np.stack([U[:, 1], U[:, 0], U[:, 1]], 1)])))
    return fix(Soup(*[np.concatenate(z) for z in zip(*out)]))
def take(rest, f, gap=GAP):
    """Cut a panel out of `rest` with a gap between the two."""
    a, rest = rest.split(lambda p, u: f(p, u) + gap); _, rest = rest.split(lambda p, u: f(p, u) - gap * .4); return a, rest
class Rim:
    """Hands out the open edges of a finished panel: every edge belongs to the first outline it lies on."""
    def __init__(s, soup): s.e = inner(soup.edges())
    def on(s, f, tol=.0046): P, N, U = s.e; k = (np.abs(f(P[:, 0], U[:, 0])) < tol) & (np.abs(f(P[:, 1], U[:, 1])) < tol); s.e = tuple(q[~k] for q in s.e); return P[k], N[k], U[k]

FEATURES = [f_head, f_tail, f_intake, f_slot, f_duct, f_rcut, f_val, f_plate, f_door, f_skirt, f_bonnet, f_cowl, f_gate, f_bumpF, f_bumpR, f_wind, f_rear, f_gD, f_gQ, f_arch(0), f_arch(1), f_gill(0), f_gill(1), lambda p, u: f_fuel(p * [1, -1, 1]), lambda p, u: f_lip(p), lambda p, u: f_slide(p) - .0055, lambda p, u: f_slide(p) + .0055, lambda p, u: f_wind(p) + .024, lambda p, u: f_rear(p) + .026, lambda p, u: f_gD(p) + .014, lambda p, u: f_gQ(p) + .016]

class Caster:
    """Finds points on the uncut skin."""
    def __init__(s, soup): P = soup.P.reshape(-1, 3); s.t = BVHTree.FromPolygons([tuple(q) for q in P], np.arange(len(P)).reshape(-1, 3).tolist())
    def __call__(s, o, d):
        h = s.t.ray_cast(Vector(o), Vector(d)); 
        if h[0] is None: raise ValueError(f'nothing at {o}')
        n = np.array(h[1]); return np.array(h[0]), n * (-np.sign(n @ np.array(d)))
    side = lambda s, x, z: s((x, 2, z), (0, -1, 0)); top = lambda s, x, y: s((x, abs(y), 3), (0, 0, -1)); front = lambda s, y, z: s((4, abs(y), z), (-1, 0, 0)); back = lambda s, y, z: s((-4, abs(y), z), (1, 0, 0))
    def near(s, p): h = s.t.find_nearest(Vector(p)); return np.array(h[0]), np.array(h[1])
SKIN = None
def skin():
    global SKIN
    if SKIN is None: SKIN = Caster(S.sheet((), coarse=.05, size=.02))
    return SKIN

def bowl(r, depth, seg=30): return lathe([(.0, -depth), (r * .30, -depth * .95), (r * .62, -depth * .70), (r * .86, -depth * .35), (r, 0)], seg).flip().rot('z', -90)   # opens towards +x
def ring(x, y, z, r, w, n=40, m=8, sg=1): return tube([(x, y + math.cos(a) * r, z + math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, n + 1)[:-1]], w, m, closed=True)
def dome(x, y, z, r, h, sg=1, n=28): return lathe([(0, h), (r * .45, h * .90), (r * .78, h * .55), (r * .95, h * .20), (r, 0)], n).rot('z', -90 * sg).move(x, y, z)

def headlamp(a, lens_edge):
    """Behind the clear cover: a dark panel that follows the cover, two deep pots looking ahead and the indicator in the tail of the lamp."""
    e = a.offset(-.003).edges(); bez = a.offset(-.034); parts, chrome, bulb, amber = [wall(e, along=.033).flip()], [], [], []
    for (y, z, r, kind) in ((.532, .643, .0430, 'lens'), (.654, .676, .0415, 'pot')):
        f = lambda p, u=None: np.hypot(p[:, 1] - y, p[:, 2] - z) - r; hole, bez = bez.split(f); rim = near(bez.edges(), lambda p: f(p)); xb = hole.P[..., 0].mean() - .014; P = rim[0].copy(); P[..., 0] = xb; w = wall(rim, vec=(-.001, 0, 0)); n = len(rim[0]); w.P[:n, 2, 0] = xb; w.P[n:, 1:, 0] = xb; parts.append(fix_in(w, y, z)); chrome.append(ring(xb + .004, y, z, r - .0025, .0028)); HEADLAMPS.append((xb, y, z))
        if kind == 'lens': # projector: a thick glass lens in a machined collar
            parts.append(bowl(r, .012).move(xb, y, z)); chrome += [lathe([(.0355, -.004), (.0355, .014), (.0355, .014), (.0310, .017), (.0290, .012), (.0290, .012), (.0290, -.004)], 36).rot('z', -90).move(xb, y, z)]; bulb.append(dome(xb + .008, y, z, .0290, .014))
        else: chrome += [bowl(r - .001, .034, 36).move(xb + .002, y, z), lathe([(0, .012), (.009, .010), (.011, .004), (.011, -.024)], 20).rot('z', -90).move(xb - .012, y, z)]; bulb.append(dome(xb - .030, y, z, .0245, .010))
    f = lambda p, u=None: when(p[:, 0] < 1.76, poly_sdf(LAMP(p), LAMP([(1.700, .776, .672), (1.602, .806, .730), (1.520, .806, .772), (1.600, .742, .762), (1.690, .690, .722)]), .010)); hole, bez = bez.split(f); w = wall(near(bez.edges(), lambda p: f(p)), along=.012); parts.append(w); amber.append(hole.offset(-.006)); chrome.append(hole.offset(-.012))
    # Steps in the dark panel, as in a moulded part: thin bright ribs along the lower edge
    parts.append(bez); return parts, chrome, bulb, amber
HEADLAMPS = []
def fix_in(s, y, z):
    """Turn a tube around the x axis so that its inside is the visible side."""
    n = -s.P + np.array([0, y, z]); n[..., 0] = 0; n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12; return fix(Soup(s.P, n, s.U))

TAILS = [(.655, .748, .0520), (.638, .868, .0400)]
def taillamp(a):
    q = -np.array(LAMPR.n); e = a.move(*(q * .003)).edges(); bez = a.move(*(q * .030)); parts, chrome, tail, stop = [wall(e, vec=q * .027).flip()], [], [], []; tip, bez = bez.split(lambda p, u: .930 + (p[:, 0] + 1.6) * .3 - p[:, 2]); chrome.append(simplify(tip, 5))
    for i, (y, z, r) in enumerate(TAILS):
        f = lambda p, u=None: np.hypot(p[:, 1] - y, p[:, 2] - z) - r; hole, bez = bez.split(f); rim = near(bez.edges(), lambda p: f(p)); xb = hole.P[..., 0].mean() + .012; w = wall(rim, vec=(.001, 0, 0)); n = len(rim[0]); w.P[:n, 2, 0] = xb; w.P[n:, 1:, 0] = xb; parts.append(fix_in(w, y, z)); chrome.append(bowl(r, .020, 36).rot('z', 180).move(xb, y, z)); tail.append(ring(xb - .010, y, z, r * .80, .0070)); 
        stop.append(dome(xb - .004, y, z, r * (.52 if i == 0 else .50), .012, -1)); chrome.append(ring(xb - .008, y, z, r * .60, .0028))
    parts.append(bez); return parts, chrome, tail, stop

def build():
    paint, dark, gloss, frit = [], [], [], []; body = S.sheet(FEATURES, tol=.0008, turn=6); mir = lambda *a: cat(*a).both(); thin = lambda s, a=4.0, d=.0005: simplify(s, a, d, light=1.7, line_of=S.line_of)
    # ---- Cut everything out of the raw skin first ----
    hole, part = {}, {}
    for i in (0, 1): _, body = body.split(f_arch(i))
    for nm, f in (('gillF', f_gill(0)), ('gillR', f_gill(1)), ('intake', f_intake), ('slot', f_slot), ('duct', f_duct), ('head', f_head), ('tail', f_tail), ('plate', f_plate), ('val', f_val), ('rcut', f_rcut), ('lip', f_lip)): hole[nm], body = body.split(f)
    for nm, f in (('skirt', f_skirt), ('bonnet', f_bonnet), ('bumpF', f_bumpF), ('bumpR', f_bumpR), ('gate', f_gate), ('door', f_door)): part[nm], body = take(body, f)
    part['rest'] = body; panes = {k: None for k in PANES}; cowl = None
    for nm in part:
        if nm != 'bonnet': a, part[nm] = part[nm].split(f_cowl); cowl = a if cowl is None else cowl + a
        for k, (f, wd) in PANES.items(): a, part[nm] = part[nm].split(f); panes[k] = a if panes[k] is None else panes[k] + a
    right = part['rest'].mirror(); flapf, right = take(right, f_fuel); left = part.pop('rest')
    # ---- Then thin out the triangles and fold every edge in ----
    done = []
    for nm, s in [(k, q) for k, q in part.items()] + [('left', left), ('right', right), ('fuel', flapf)]:
        s = thin(s); one = nm in ('right', 'fuel'); q = s.mirror() if one else s; rim = Rim(q); walls, black = [], []
        for f, kw in OPEN: e = rim.on(f); black.append(wall(e, **kw)) if len(e[0]) else None
        for i in (0, 1): e = rim.on(f_arch(i)); walls.append(turned(e, .011, .0040)) if len(e[0]) else None
        e = rim.e; e = tuple(x[e[0][..., 2].min(1) > .19] for x in e)   # the lower hem of the car stays open
        if len(e[0]): walls.append(turned(e)); BACKING.append(backing(e)) if nm not in ('left', 'right') else None
        w = cat(q, *walls); k = cat(*black) if any(len(x) for x in black) else None
        if one: done.append(w.mirror()); gloss_one.append(k.mirror()) if k is not None else None
        elif nm == 'left': done.append(w); gloss_one.append(k)
        else: done.append(w.both()); gloss.append(k) if k is not None else None
    back1 = []; BACKING[:] = BACKING
    add('body', lighter(charted(cat(*done)), None, 4, .0003, 1.2, seams=True), 'paint')
    # ---- Glass with a black printed border ----
    for k, (f, wd) in PANES.items():
        strip = lambda p, u: 1.3065 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2]; c, b = panes[k].split(lambda p, u: f(p) + wd); frit.append(thin(b, 3, .0003).offset(-.0018))
        if k == 'wind': band, c = c.split(strip); add('sunstrip_in', thin(panes[k].split(lambda p, u: f(p) + .003)[0].split(strip)[0]).offset(-.0062).flip().both(), 'lining'); add('sunstrip', (lambda q: Soup(q.P, q.N, chart_uv('top', q.P)))(thin(band).offset(-.0022).both()), 'paint')
        if k == 'door': fr, c = c.split(lambda p, u: np.abs(f_slide(p)) - .0055); frit.append(thin(fr, 3, .0003).offset(-.0016))
        c = thin(c, 3, .0003); add('glass_' + k, c.offset(-.0028).both(), 'glass_front' if k == 'wind' else 'glass'); e = near(c.edges(), lambda p: f(p) + wd); frit.append(wall(e, along=.004))
    dark.append(thin(cowl).offset(-.0030)); dark.append(thin(hole['lip']).offset(-.0020))
    # ---- What is behind the openings ----
    for i, (cx, cz, R) in enumerate(ARCH):
        th = np.radians(np.linspace(-22, 202, 57)); Ri = R + .058; m = np.stack([cx + np.cos(th) * Ri, cz + np.sin(th) * Ri], 1); y0 = S.FACE - .011
        yy = [y0, .60, .46]; g = np.stack([np.stack([m[:, 0], np.full(57, y), m[:, 1]], 1) for y in yy], 1); n = np.stack([-np.cos(th), 0 * th, -np.sin(th)], 1)[:, None].repeat(3, 1); dark.append(fix(grid(g, n))); face = np.stack([np.stack([cx + np.cos(th) * q, np.full(57, y0), cz + np.sin(th) * q], 1) for q in (R + .003, Ri)], 1); dark.append(fix(grid(face, np.tile([0, -1., 0], (57, 2, 1))))); disc = np.stack([np.stack([cx + np.cos(th) * q, np.full(57, .46), cz + np.sin(th) * q], 1) for q in (0, Ri)], 1); dark.append(fix(grid(disc, np.tile([0, 1., 0], (57, 2, 1)))))
    h = {k: thin(v) for k, v in hole.items()}; EX.around(h['val'].move(.045).both()); dark += [h['gillF'].offset(-.015), h['gillR'].offset(-.015), h['duct'].move(-.050, -.010), h['val'].move(.045), h['val'].move(.049).flip(), h['rcut'].move(.050, -.012), h['plate'].move(.014)]; dark += fins(h['duct']) + fins(h['rcut'], -1)
    add('mesh_low', honey(INTAKE, 1.945, .036, .0038), 'black_plastic'); dark.append(box(1.86, 0, .36, .02, 1.02, .28).split(lambda p, u: -p[:, 1])[0]); yb = np.linspace(0, .512, 26); C = skin(); path = np.array([C.front(y, .365)[0] - [.040, 0, 0] for y in yb]); path[:, 1] = yb; add('blade', vane(path).both(), 'paint', PLAIN2)
    add('mesh_up', cat(*[extrude([(q, z - .0022), (q + .012, z + .0004), (q, z + .0030)], -.392, .392, 0) for q, z in ((1.905, .600), (1.900, .611), (1.895, .622))]), 'black_plastic'); dark.append(box(1.862, 0, .612, .02, .80, .06))
    # ---- Lamps ----
    a = simplify(hole['head'], 2.5, .0003); add('head_lens', a.offset(-.0012).both(), 'lens'); p, c, b, o = headlamp(hole['head'], None); add('head_house', mir(*[thin(q, 5) for q in p]), 'lamp_black'); add('head_reflector', mir(*c), 'chrome'); add('head_bulb', mir(*b), 'emit_head'); add('head_indicator', mir(*[thin(q, 5) for q in o]), 'lens_orange')
    a = simplify(hole['tail'], 2.5, .0003); t, r = a.offset(-.0012).split(lambda p, u: .935 + (p[:, 0] + 1.6) * .3 - p[:, 2]); add('tail_lens', r.both(), 'lens_red'); add('tail_amber', t.both(), 'lens_orange'); p, c, tl, br = taillamp(hole['tail']); add('tail_house', mir(*[thin(q, 5) for q in p]), 'lamp_black'); add('tail_reflector', mir(*c), 'chrome'); add('tail_light', mir(*tl), 'emit_tail'); add('brake_light', mir(*br), 'emit_brake')
    flat = lambda s: Soup(s.P, s.N, s.U * 0); add('surrounds', lighter(soften(flat(cat(cat(*frit, *gloss).both(), *[g for g in gloss_one if g is not None]))), None, 4, .0003, 1.2), 'black_gloss'); add('dark', plain(EX.pierce(soften(flat(cat(*dark, under_skin(cat(*BACKING))).both())))), 'black_plastic'); return OBJ
gloss_one = []
def under_skin(s):
    """Only those faces of the dark ribbons that really lie under the skin; at tight folds a ribbon could come out again."""
    t = skin().t; ok = np.array([(lambda h, p: (np.array(p) - np.array(h[0])) @ np.array(h[1]) < -.003)(t.find_nearest(Vector(p)), p) for p in s.P.reshape(-1, 3)]).reshape(-1, 3).all(1); return Soup(s.P[ok], s.N[ok], s.U[ok])
f_lip = lambda p, u=None: np.where((p[:, 0] > 1.55), p[:, 2] - (.236 - .006 * smooth(1.9, 1.6, p[:, 0])), big)
PANES = {'wind': (f_wind, .024), 'rearw': (f_rear, .026), 'door': (f_gD, .014), 'quarter': (f_gQ, .016)}
OPEN = [(f_gill(0), dict(along=.016)), (f_gill(1), dict(along=.016)), (f_intake, dict(vec=(-.055, 0, 0))), (f_slot, dict(vec=(-.030, 0, 0))), (f_duct, dict(vec=(-.050, -.010, 0))), (f_head, dict(along=.010)), (f_tail, dict(along=.010)), (f_plate, dict(vec=(.014, 0, 0))), (f_val, dict(vec=(.045, 0, 0))), (f_rcut, dict(vec=(.050, -.012, 0))), (f_lip, dict(along=.004)), (lambda p, u: f_cowl(p, u), dict(along=.005))] + [(f, dict(along=.007)) for f, _ in PANES.values()]

def vane(path, deep=.026, high=.0140):
    """Wing-shaped slat across the nose, along a path that follows the bumper."""
    t = np.linspace(0, 2 * math.pi, 25); ox, oz = deep * np.cos(t), high * np.sin(t) * (.75 - .35 * np.cos(t)) + .004 * np.cos(t); P = path[:, None] + np.stack([ox, 0 * t, oz], -1)[None]; g = grid(P); c = path[:, None].repeat(25, 1); q = grid(c); s = np.sign(((g.P - q.P) * g.N).sum(-1).mean()); return fix(Soup(g.P, g.N * s, g.U))

def fins(a, sg=1):
    """Slanted vanes across a corner opening: rounded noses, a little behind the skin."""
    out = []; zz = a.P[..., 2]; lo, hi = zz.min(), zz.max(); mx = a.P[..., 0].mean(); lie = lambda p: p[:, 2] + sg * (p[:, 0] - mx) * .16
    for q in ((.30, .55, .78) if sg > 0 else (.36, .68)):
        z = lo + (hi - lo) * q; s, _ = a.split(lambda p, u: lie(p) - z - .0050); s, _ = s.split(lambda p, u: z - .0050 - lie(p)) if len(s) else (s, s)
        if not len(s): continue
        s = s.move(-.012 * sg, -.004); t = lie(s.P.reshape(-1, 3)).reshape(-1, 3) - z; N = s.N.copy(); N[..., 2] += t / .0050 * 1.1; N /= np.linalg.norm(N, axis=-1, keepdims=True); s = Soup(s.P, N, s.U); out += [s, wall(s.edges(), vec=(-.042 * sg, -.010, 0))]
    return out
