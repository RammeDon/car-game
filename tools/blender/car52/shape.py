"""Number 52, Harlan Diamondback, 2006 looking back at 1969: an upright nose that hangs over its own mouth, a belt line at the height of a fence, a roof that
runs down to the tail in one go and arches bolted on because the wheels no longer fit: the whole outer skin of the left half as one smooth sheet."""
import math, os, sys
sys.path[:0] = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'harlan')]
import numpy as np
from skin import Skin, foot, head, net, plan, smax
from carlib import poly_sdf, smooth

WB, RW, TF, TR, TYRE = 1.360, .335, 1.63, 1.66, .262     # half wheelbase, tyre radius, tracks, width of the tyre
ARCH = ((WB, .368, .420), (-WB, .366, .404)); FACE = (.985, .995)     # wheel openings: x, height of the centre, radius; outside of the flares
PLAN = plan(([-2.183, -1.315, 0, 1.315, 2.172], [-2.470, -1.360, 0, 1.360, 2.350]), ([-2.47, -2.1, -1.36, -.6, 0, .6, 1.36, 1.9, 2.35], [1.130, 1.120, 1.118, 1.072, 1.056, 1.060, 1.090, 1.110, 1.150]))
SIDE = [(.205, .150), (.215, .050), (.27, .020), (.38, .008), (.49, .002), (.60, .000), (.70, .003), (.775, .010), (.835, .022), (.880, .042), (.905, .074)]
FRONT = [(.200, .16), (.210, .070), (.255, .040), (.33, .028), (.42, .022), (.520, .014), (.610, .004), (.690, .000), (.752, .012), (.796, .046), (.826, .110)]
REAR = [(.300, .150), (.312, .060), (.37, .022), (.46, .006), (.54, .004), (.625, .012), (.700, .020), (.80, .018), (.91, .010), (1.010, .010), (1.062, .022)]
SHOULDER = ([-2.47, -2.0, -1.6, -1.36, -.9, -.5, 0, .6, 1.0, 1.36, 1.65, 1.95, 2.25], [1.066, 1.062, 1.050, 1.036, 1.004, .984, .970, .958, .948, .936, .912, .874, .836])
K = len(PLAN)
FOOT = foot(([-1.657, -1.358, -.484, .049, .525, .865], [-1.900, -1.500, -.500, .010, .450, .800]), ([-1.9, -1.5, -.5, .4, .8], [1.02, 1.055, 1.070, 1.075, 1.07]), ([-1.9, -1.5, -1.0, -.5, 0, .4, .58, .8], [1.092, 1.056, 1.018, .994, .978, .970, .976, .996]))
HEAD = head(([-1.182, -1.073, -.483, -.121, .090], [-1.130, -1.010, -.470, -.150, .050]), ([-1.13, -.5, .05], [.99, .99, .99]), ([-1.13, -.9, -.5, -.15, .05], [1.334, 1.342, 1.344, 1.340, 1.330]))
ROOF = ([-1.130, -.96, -.72, -.45, -.27, -.10, .05], [1.296, 1.328, 1.356, 1.371, 1.372, 1.358, 1.330])
CTRL = net(PLAN, SIDE, FRONT, REAR, SHOULDER, FOOT, HEAD, ROOF, ([0, 4, 8, 12, 16, 20, 25, 30], [-.11, -.14, -.25, -.41, -.58, -.75, -.87, -.93]), ([0, 7, 9, 19, 22, 24, 26, 30], [.010, .010, .008, .009, .020, .024, .018, .012]),
           ([2, 3, 4, 5, 6, 7.5], [1, .97, .84, .56, .24, 0]), ([22, 23, 24, 25, 26, 27, 28], [0, .06, .22, .50, .80, .95, 1]), ([0, 4, 8, 22, 26, 30], [.16, .16, .15, .13, .08, .06]), ([0, 6, 10, 20, 25, 30], [.018, .024, .030, .028, .018, .012]), ([0, 5, 9, 20, 24, 30], [1.9, 2.1, 2.3, 2.3, 2.1, 1.9]), .905)
V_FOOT = 16; LP = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PLAN, axis=0), axis=1))]; LEN = LP[-1]
way = lambda u: np.interp(u[:, 0], np.arange(K), LP); back = lambda u: LEN - way(u)     # way round the car from the middle of the nose, or from the middle of the tail
big = 9.; when = lambda c, d: np.where(c, d, big)

# ---- What is pressed into the sheet ----
ridge = lambda x: .300 + (2.20 - x) * .085                    # half width of the raised middle of the bonnet
crease = lambda x: .848 - .030 * x                            # upper line: from the lamp over the door into the hip
low = lambda x: .455 - .020 * x                               # lower line of the door
sill = lambda x: .345 - .012 * x
def flare(i, x, z):
    """Outer face of one bolted arch: how far out it stands, distance over its edge."""
    cx, cz, R = ARCH[i]; dx, dz = x - cx, z - cz; r = np.hypot(dx, dz) + 1e-9; c = (np.clip(dx * np.sign(cx), 0, None) / r) ** 2; t = r - R - .070 - .012 * c; drop = .5 * (t + np.sqrt(t * t + .008 ** 2)); return FACE[i] - .016 * np.clip((r - R) / .07, 0, 1) - drop * 2.6, dx, t
def swell(P):
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.52, .68, ay)
    under = crease(x) - z; Y -= out * .024 * smooth(-.006, .022, under) * smooth(.40, .06, under) * smooth(1.86, 1.66, x) * smooth(-1.95, -1.70, x)     # the flank falls in under the line
    lo = low(x) - z; Y += out * .012 * smooth(.040, -.006, lo) * smooth(-.16, -.03, lo) * 0
    Y += out * smooth(-.90, -.74, x) * smooth(.90, .74, x) * smooth(.016, -.016, z - sill(x)) * .046     # sill box
    hump = lambda a, c, w: np.exp(-((a - c) / w) ** 2); Y += out * .034 * hump(x, -1.46, .50) * smooth(.80, .95, z) * smooth(1.16, 1.02, z)     # the hip stands out over the rear wheel
    for i in (0, 1): plate, dx, _ = flare(i, x, z); Y = np.where(np.abs(dx) < .85, smax(Y, plate, .026), Y) * out + Y * (1 - out)
    Q[..., 1] = sg * Y
    e = ridge(x); on = smooth(.84, 1.00, x) * smooth(2.30, 2.12, x) * (z > .70); Q[..., 2] += on * .030 * smooth(e + .022, e - .022, ay)     # raised middle of the bonnet
    Q[..., 2] += smooth(.78, .95, z) * .018 * smooth(.90, 1.20, x) * smooth(2.20, 1.80, x) * hump(ay, .800, .10) + smooth(.90, 1.02, z) * .030 * hump(x, -1.50, .50) * hump(ay, .840, .10)
    Q[..., 2] += .034 * smooth(-2.16, -2.44, x) * (z > .98) * smooth(.98, .76, ay)     # upturned edge of the tail
    d = np.stack([x + 1.70, .8 * y], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; k = .014 * smooth(-1.92, -2.10, x) * smooth(.672, .684, z) * smooth(.84, .72, z); Q[..., :2] -= d * k[..., None]     # step over the rear bumper
    return Q
def raw(u, k=[None, None]):
    """Where a point of the sheet lay before anything was pressed into it."""
    key = (len(u), u[0, 0], u[-1, 1], u[:, 0].sum()); k[:] = [key, SKIN.spline(u[:, 0], u[:, 1])] if k[0] != key else k; return k[1]
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q); X, Y, Z = (lambda u: raw(u)[:, 0]), (lambda u: np.abs(raw(u)[:, 1])), (lambda u: raw(u)[:, 2])     # away bends a line out of the way where the crease has ended
    for i in (0, 1):
        out += [lambda p, u, i=i, d=d: when(p[:, 1] > .5, flare(i, X(u), Z(u))[2] - d) for d in (-.008, .0, .008)]
        def g(p, u, d, i=i): pl, dx, t = flare(i, X(u), Z(u)); return when((p[:, 1] > .5) & (np.abs(dx) < .8), pl - Y(u) - d * .026)
        out += [lambda p, u, g=g, d=d: g(p, u, d) for d in (-1, 0, 1)]
    out += [lambda p, u, d=d: when(p[:, 1] > .5, Z(u) - sill(X(u)) - d + away(np.abs(X(u)) - .82)) for d in (-.016, 0, .016)]
    out += [lambda p, u, d=d: when(p[:, 1] > .5, Z(u) - crease(X(u)) + d + away(X(u) - 1.80) + away(-1.90 - X(u))) for d in (-.006, .008, .022)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    out += [lambda p, u, d=d: Y(u) - ridge(X(u)) - d + 2 * away(.86 - X(u)) + away(X(u) - 2.27) for d in (-.022, 0, .022)]
    return out + [lambda p, u, d=d: Z(u) - d + away(X(u) + 1.94) for d in (.672, .678, .684)]
SKIN = Skin(CTRL, swell, creases())

# ---- Outlines ----
xz, yz, xy = (lambda p: p[:, [0, 2]]), (lambda p: np.c_[np.abs(p[:, 1]), p[:, 2]]), (lambda p: np.c_[p[:, 0], np.abs(p[:, 1])]); lz = lambda p, u: np.c_[way(u), p[:, 2]]; bz = lambda p, u: np.c_[back(u), p[:, 2]]
BAND = [(-.40, .752), (.40, .752), (.70, .762), (.985, .800), (1.010, .770), (.965, .640), (.84, .588), (.56, .574), (-.40, .574)]; f_band = lambda p, u: when(p[:, 0] > 1.5, poly_sdf(lz(p, u), BAND, .014))
MOUTH = [(-.40, .470), (.580, .470), (.610, .430), (.540, .285), (-.40, .285)]; f_mouth = lambda p, u: when(p[:, 0] > 1.7, poly_sdf(lz(p, u), MOUTH, .016)); DUCT = [(.700, .290), (.690, .470), (.900, .490), (.960, .470), (.930, .310)]; f_duct = lambda p, u: when(p[:, 0] > 1.6, poly_sdf(lz(p, u), DUCT, .016))
OUTLET = [(1.700, .030), (1.700, .250), (1.360, .285), (1.360, .030)]; f_outlet = lambda p, u: when((p[:, 2] > .70) & (p[:, 0] > 1), poly_sdf(xy(p), OUTLET, .014))
def f_gill(p, u):
    """Three upright slots behind the front wheel, stepped like the bars of the tail lamp."""
    d = np.full(len(p), big)
    for k in range(3): x0, h = .842 - .050 * k, .098 - .014 * k; q = (p[:, 0] - x0) - (p[:, 2] - .610) * .12; d = np.minimum(d, np.maximum(np.abs(q) - .0125, np.abs(p[:, 2] - .610) - h))
    return when((p[:, 1] > .5) & (p[:, 0] > .5), d)
GF = [(.370, .986), (-.640, 1.022), (-.700, 1.090), (-.660, 1.240), (-.560, 1.286), (-.240, 1.288), (-.120, 1.262), (.080, 1.160), (.250, 1.064)]; GR = [(-.740, 1.034), (-1.190, 1.062), (-1.090, 1.180), (-.980, 1.240), (-.760, 1.270), (-.712, 1.200), (-.752, 1.100)]
f_gF = lambda p, u: when((p[:, 1] > .42) & (u[:, 1] > 16.2), poly_sdf(xz(p), GF, .018)); f_gR = lambda p, u: when((p[:, 1] > .42) & (u[:, 1] > 16.2), poly_sdf(xz(p), GR, .014))
WIND = [(-.9, 1.014), (.712, .994), (.682, 1.050), (.606, 1.200), (.520, 1.300), (.30, 1.316), (-.9, 1.322)]; f_wind = lambda p, u: when((p[:, 0] > -.05) & (u[:, 1] > 16.2), poly_sdf(yz(p), WIND, .022))
REARW = [(-.9, 1.112), (.560, 1.108), (.540, 1.150), (.450, 1.274), (-.9, 1.282)]; f_rear = lambda p, u: when((p[:, 0] < -1.03) & (u[:, 1] > 16.2), poly_sdf(yz(p), REARW, .028))
TAIL = [(-.4, .800), (.930, .800), (1.080, .850), (1.075, .950), (.940, .988), (-.4, .988)]; f_tail = lambda p, u: when(p[:, 0] < -1.7, poly_sdf(bz(p, u), TAIL, .014))
VAL = [(-.4, .10), (.900, .10), (.870, .380), (.780, .452), (-.4, .462)]; f_val = lambda p, u: when(p[:, 0] < -1.8, poly_sdf(bz(p, u), VAL, .020)); VENTR = [(.985, .44), (1.130, .46), (1.150, .62), (1.010, .60)]; f_ventr = lambda p, u: when(p[:, 0] < -1.6, poly_sdf(bz(p, u), VENTR, .014))
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u: np.where((p[:, 1] > .68) & (p[:, 2] < .85), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
DOOR = [(.590, .366), (.615, .640), (.600, .860), (.520, .970), (.390, 1.018), (.200, 1.122), (.0, 1.236), (-.110, 1.308), (-.640, 1.308), (-.700, 1.240), (-.752, 1.090), (-.775, .840), (-.750, .366)]; f_door = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), DOOR, .024))
f_bonnet = lambda p, u: when((p[:, 0] > .55) & (p[:, 2] > .70), np.maximum(np.maximum((9.7 - u[:, 1]) * .042, np.abs(p[:, 1]) - np.interp(p[:, 0], [.8, 1.36, 1.8, 2.05, 2.2], [.716, .716, .690, .64, .56])), (u[:, 1] - 14.4) * .10))
f_bumpF = lambda p, u: np.where((p[:, 0] > 1.5) & (p[:, 2] < .90), np.maximum(1.862 + .20 * (p[:, 2] - .60) - p[:, 0], p[:, 2] - .560), big); f_bumpR = lambda p, u: np.where((p[:, 0] < -1.5) & (p[:, 2] < .78), p[:, 2] - .678 - .02 * smooth(-2.1, -1.8, p[:, 0]), big)
f_boot = lambda p, u: when((p[:, 0] < -1.6) & (p[:, 2] > .95), np.maximum(np.maximum(1.022 - p[:, 2], (u[:, 1] - 14.6) * .10), np.abs(p[:, 1]) - .700))
f_cowl = lambda p, u: when((u[:, 1] > 13.5) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.6, 14.5 - u[:, 1]) * .05, (u[:, 0] - 7.3) * .09)); f_lip = lambda p, u: np.where(p[:, 0] > 1.72, p[:, 2] - (.246 - .006 * smooth(2.0, 1.72, p[:, 0])), big)
f_fuel = lambda p, u: when(p[:, 1] < -.5, np.hypot(p[:, 0] + 1.830, p[:, 2] - .930) - .062)
line = lambda f, w=.0026: (lambda p, u: np.abs(f(p, u)) - w)
PAINTED = {'a0': (f_arch(0), None), 'a1': (f_arch(1), None), 'band': (f_band, 'black_gloss'), 'mouth': (f_mouth, 'black_plastic'), 'duct': (f_duct, 'black_plastic'), 'outlet': (f_outlet, 'black_plastic'), 'gill': (f_gill, 'black_plastic'), 'gf': (f_gF, 'black_gloss'), 'gr': (f_gR, 'black_gloss'), 'wind': (f_wind, 'black_gloss'), 'rear': (f_rear, 'black_gloss'), 'tail': (f_tail, 'emit_brake'), 'val': (f_val, 'black_plastic'), 'ventr': (f_ventr, 'black_plastic'),
    'l1': (line(f_door), 'black_plastic'), 'l3': (line(f_bonnet), 'black_plastic'), 'l4': (line(f_bumpF), 'black_plastic'), 'l5': (line(f_bumpR), 'black_plastic'), 'l6': (line(f_boot), 'black_plastic')}
# ---- For livery and crew: free places of the atlas in pixels, colours of this car ----
ATLAS = {'L': (3062, 3420, 1024, 330), 'R': (3062, 3756, 1024, 330), 'tagL': (16, 3830, 440, 90), 'tagR': (16, 3930, 440, 90), 'page': (470, 3830, 250, 170)}
MATERIALS = {'mark_white': {'color': [.60, .60, .58], 'roughness': .72, 'metalness': 0}, 'rim_coal': {'color': [.060, .062, .066], 'roughness': .34, 'metalness': .70}, 'suit': {'color': [.018, .062, .042], 'roughness': .94, 'metalness': 0}, 'seat_green': {'color': [.022, .072, .048], 'roughness': .95, 'metalness': 0}, 'panel_brushed': {'color': [.300, .305, .312], 'roughness': .42, 'metalness': .85}}
STEERING = {'at': [.37, .872, .335], 'tilt': .38}
E_ = (-.250, .37, 1.162)
VIEWS = {'eye': (E_, (1.35, .26, .915), 17), 'doorin': (E_, (.45, .80, .79), 24), 'head': (E_, (.07, .10, 1.330), 24), 'headR': (E_, (.05, -.42, 1.320), 24), 'dial': ((-.28, .37, 1.10), (.40, .16, .90), 28), 'wide': ((-.75, 0, 1.20), (.45, 0, .88), 20)}
