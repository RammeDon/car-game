"""Number 57, Harlan Sidewinder, around 1998: a very long, very low wedge with a screen that lies almost flat, a wide dark mouth of a nose and hips like
a prize fighter's: the whole outer skin of the left half as one smooth sheet."""
import math, os, sys
sys.path[:0] = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'harlan')]
import numpy as np
from skin import Skin, foot, head, net, plan, smax
from carlib import poly_sdf, smooth

WB, RW, TF, TR, TYRE = 1.285, .325, 1.55, 1.57, .246     # half wheelbase, tyre radius, tracks, width of the tyre
ARCH = ((WB, .356, .408), (-WB, .354, .392)); FACE = (.936, .950)     # wheel openings: x, height of the centre, radius; outside of the wide arches
PLAN = plan(([-2.183, -1.315, 0, 1.315, 2.172], [-2.440, -1.285, 0, 1.285, 2.440]), ([-2.44, -2.0, -1.285, -.6, 0, .6, 1.285, 1.9, 2.44], [1.075, 1.085, 1.092, 1.050, 1.036, 1.040, 1.062, 1.060, 1.00]))
SIDE = [(.195, .150), (.205, .050), (.26, .020), (.37, .008), (.49, .002), (.60, .000), (.70, .004), (.775, .014), (.835, .030), (.880, .056), (.905, .095)]
FRONT = [(.195, .16), (.205, .050), (.250, .012), (.33, .000), (.42, .000), (.480, .006), (.530, .018), (.572, .042), (.604, .088), (.630, .165), (.652, .275)]
REAR = [(.290, .150), (.302, .050), (.36, .012), (.45, .000), (.53, .001), (.605, .010), (.665, .024), (.76, .036), (.87, .040), (.965, .028), (1.006, .024)]
SHOULDER = ([-2.44, -2.0, -1.6, -1.285, -.9, -.5, 0, .6, 1.0, 1.285, 1.55, 1.85, 2.2], [1.010, 1.014, 1.012, 1.000, .962, .930, .910, .896, .884, .864, .820, .748, .676])
K = len(PLAN)
FOOT = foot(([-1.657, -1.358, -.484, .049, .525, .865], [-1.860, -1.430, -.480, .040, .490, .880]), ([-1.86, -1.43, -.5, .4, .88], [.96, 1.010, 1.022, 1.030, 1.03]), ([-1.86, -1.4, -1.0, -.5, 0, .4, .62, .88], [1.022, .992, .960, .930, .908, .898, .904, .930]))
HEAD = head(([-1.182, -1.073, -.483, -.121, .090], [-1.180, -1.060, -.500, -.205, -.005]), ([-1.18, -.5, -.005], [.97, .965, .97]), ([-1.18, -.9, -.5, -.2, -.005], [1.262, 1.270, 1.272, 1.270, 1.262]))
ROOF = ([-1.180, -1.0, -.76, -.48, -.30, -.14, -.005], [1.224, 1.256, 1.286, 1.307, 1.309, 1.292, 1.262])
CTRL = net(PLAN, SIDE, FRONT, REAR, SHOULDER, FOOT, HEAD, ROOF, ([0, 4, 8, 12, 16, 20, 25, 30], [-.16, -.19, -.29, -.44, -.62, -.79, -.92, -.98]), ([0, 7, 9, 19, 22, 24, 26, 30], [.010, .010, .008, .009, .022, .026, .018, .012]),
           ([2, 3, 4, 5, 6, 7.5], [1, .95, .76, .48, .20, 0]), ([22, 23, 24, 25, 26, 27, 28], [0, .06, .22, .50, .80, .95, 1]), ([0, 4, 8, 22, 26, 30], [.30, .28, .22, .15, .08, .06]), ([0, 6, 10, 20, 25, 30], [.018, .024, .032, .030, .020, .014]), ([0, 5, 9, 20, 24, 30], [1.8, 2.0, 2.2, 2.2, 2.0, 1.8]), .905)
V_FOOT = 16; LP = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PLAN, axis=0), axis=1))]; LEN = LP[-1]
way = lambda u: np.interp(u[:, 0], np.arange(K), LP); back = lambda u: LEN - way(u)     # way round the car from the middle of the nose, or from the middle of the tail

# ---- What is pressed into the sheet ----
ridge = lambda x: .245 + (2.30 - x) * .115                    # half width of the raised middle of the bonnet
crease = lambda x: .742 - .030 * (x - 0) + .030 * np.clip(-x - .4, 0, None)     # one line over both wheels, it climbs onto the hip
sill = lambda x: .330 - .016 * x
def blister(i, x, z):
    """One wide arch without an edge: the sheet swells out of the door, over the wheel and back in; behind it climbs higher and becomes the hip."""
    cx, cz, R = ARCH[i]; dx, dz = x - cx, z - cz; r = np.hypot(dx, dz) + 1e-9; c = (np.clip(dx * np.sign(cx), 0, None) / r) ** 2; b = (np.clip(-dx * np.sign(cx), 0, None) / r) ** 2; t = r - R - .034 - .030 * c; drop = .5 * (t + np.sqrt(t * t + .040 ** 2)); a = np.clip(1 - b - c, 0, 1); return FACE[i] + .014 - drop * ((.72, .50)[i] * a + .30 * b + .26 * c) - drop ** 2 * ((1.3, .9)[i] * a + .9 * b + 1.2 * c), .050 + .030 * (b + c), dx, t
def swell(P):
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.52, .68, ay)
    under = crease(x) - z; Y -= out * .020 * smooth(-.005, .020, under) * smooth(.36, .05, under) * smooth(1.02, .80, x) * smooth(-1.36, -1.00, x)     # the flank falls in under the line
    Y += out * smooth(-.92, -.70, x) * smooth(.92, .70, x) * smooth(.030, -.030, z - sill(x)) * .050     # skirt between the wheels
    for i in (0, 1): plate, k, dx, _ = blister(i, x, z); Y = np.where(np.abs(dx) < .95, smax(Y, plate, k), Y) * out + Y * (1 - out)
    Q[..., 1] = sg * Y
    e = ridge(x); on = smooth(.90, 1.10, x) * smooth(2.36, 2.20, x) * (z > .60); Q[..., 2] += on * .020 * smooth(e + .030, e - .030, ay)     # raised middle of the bonnet
    hump = lambda a, c, w: np.exp(-((a - c) / w) ** 2); Q[..., 2] += smooth(.64, .82, z) * .030 * smooth(.86, 1.22, x) * smooth(2.15, 1.55, x) * hump(ay, .715, .115) + smooth(.78, .98, z) * .034 * hump(x, -1.36, .44) * hump(ay, .800, .105)     # a peak over each front wheel, muscle over each rear one
    Q[..., 2] += .026 * smooth(-2.12, -2.40, x) * (z > .92) * smooth(.92, .70, ay)     # upturned edge of the tail
    d = np.stack([x + 1.70, .8 * y], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; k = .013 * smooth(-1.90, -2.10, x) * smooth(.640, .652, z) * smooth(.80, .69, z); Q[..., :2] -= d * k[..., None]     # step over the rear bumper
    return Q
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q); X = lambda p: p[:, 0]; Z = lambda p: p[:, 2]; Y = lambda p: np.abs(p[:, 1])     # away bends a line out of the way where the crease has ended
    out += [lambda p, u, d=d: Z(p) - sill(X(p)) - d + away(np.abs(X(p)) - .80) for d in (-.030, 0, .030)]
    out += [lambda p, u, d=d: Z(p) - crease(X(p)) + d + away(X(p) - .98) + away(-1.32 - X(p)) for d in (-.005, .0075, .020)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    out += [lambda p, u, d=d: Y(p) - ridge(X(p)) - d + 2 * away(.94 - X(p)) + away(X(p) - 2.33) for d in (-.030, 0, .030)]
    return out + [lambda p, u, d=d: Z(p) - d + away(X(p) + 1.93) for d in (.640, .646, .652)]
SKIN = Skin(CTRL, swell, creases())

# ---- Outlines ----
xz, yz, xy = (lambda p: p[:, [0, 2]]), (lambda p: np.c_[np.abs(p[:, 1]), p[:, 2]]), (lambda p: np.c_[p[:, 0], np.abs(p[:, 1])]); big = 9.; when = lambda c, d: np.where(c, d, big); lz = lambda p, u: np.c_[way(u), p[:, 2]]; bz = lambda p, u: np.c_[back(u), p[:, 2]]
BAND = [(-.40, .590), (.34, .590), (.66, .604), (.94, .636), (1.120, .668), (1.100, .626), (.97, .548), (.80, .496), (.52, .470), (-.40, .462)]; f_band = lambda p, u: when(p[:, 0] > 1.6, poly_sdf(lz(p, u), BAND, .012))
MOUTH = [(-.40, .400), (.520, .400), (.560, .365), (.470, .262), (-.40, .262)]; f_mouth = lambda p, u: when(p[:, 0] > 1.7, poly_sdf(lz(p, u), MOUTH, .016)); DUCT = [(.660, .270), (.640, .392), (.880, .424), (.975, .412), (.930, .290)]; f_duct = lambda p, u: when(p[:, 0] > 1.6, poly_sdf(lz(p, u), DUCT, .018))
def f_gill(p, u):
    """Two leaning slots behind the front wheel, where the arch lets the air out."""
    d = np.full(len(p), big)
    for k in range(2): x0, z0, h = .838 - .062 * k, .560 + .008 * k, .086 - .012 * k; q = (p[:, 0] - x0) - (p[:, 2] - z0) * .55; d = np.minimum(d, np.maximum(np.abs(q) - .0150, np.abs(p[:, 2] - z0) - h))
    return when((p[:, 1] > .5) & (p[:, 0] > .5), d)
GF = [(.405, .916), (-.640, .960), (-.690, 1.030), (-.610, 1.190), (-.300, 1.212), (-.180, 1.194), (.060, 1.098), (.260, .992)]; GR = [(-.700, .968), (-1.390, 1.014), (-1.300, 1.052), (-1.110, 1.130), (-.950, 1.176), (-.670, 1.192), (-.740, 1.050)]
f_gF = lambda p, u: when((p[:, 1] > .42) & (u[:, 1] > 16.2), poly_sdf(xz(p), GF, .020)); f_gR = lambda p, u: when((p[:, 1] > .42) & (u[:, 1] > 16.2), poly_sdf(xz(p), GR, .018))
WIND = [(-.9, .946), (.690, .922), (.660, .975), (.585, 1.120), (.500, 1.226), (.30, 1.246), (-.9, 1.254)]; f_wind = lambda p, u: when((p[:, 0] > -.1) & (u[:, 1] > 16.2), poly_sdf(yz(p), WIND, .024))
REARW = [(-.9, 1.040), (.560, 1.036), (.530, 1.090), (.440, 1.200), (-.9, 1.208)]; f_rear = lambda p, u: when((p[:, 0] < -1.08) & (u[:, 1] > 16.2), poly_sdf(yz(p), REARW, .030))
TAIL = [(-.4, .742), (.880, .742), (1.060, .796), (1.050, .884), (.890, .920), (-.4, .920)]; f_tail = lambda p, u: when(p[:, 0] < -1.7, poly_sdf(bz(p, u), TAIL, .016))
VAL = [(-.4, .10), (.880, .10), (.850, .345), (.760, .408), (-.4, .418)]; f_val = lambda p, u: when(p[:, 0] < -1.8, poly_sdf(bz(p, u), VAL, .024)); VENTR = [(.950, .40), (1.120, .42), (1.150, .56), (.985, .55)]; f_ventr = lambda p, u: when(p[:, 0] < -1.6, poly_sdf(bz(p, u), VENTR, .018))
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u: np.where((p[:, 1] > .66) & (p[:, 2] < .82), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
DOOR = [(.655, .342), (.686, .600), (.670, .800), (.600, .895), (.420, .962), (.225, 1.062), (.010, 1.166), (-.150, 1.232), (-.640, 1.232), (-.722, 1.050), (-.742, .780), (-.705, .342)]; f_door = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), DOOR, .035))
f_bonnet = lambda p, u: when((p[:, 0] > .55) & (p[:, 2] > .56), np.maximum(np.maximum((9.4 - u[:, 1]) * .042, np.abs(p[:, 1]) - np.interp(p[:, 0], [.8, 1.3, 1.7, 2.0, 2.2], [.664, .640, .590, .52, .42])), (u[:, 1] - 14.4) * .10))
f_bumpF = lambda p, u: np.where((p[:, 0] > 1.4) & (p[:, 2] < .80), np.maximum(1.742 + .55 * (p[:, 2] - .60) - p[:, 0], u[:, 1] - 7.2), big); f_bumpR = lambda p, u: np.where((p[:, 0] < -1.5) & (p[:, 2] < .74), p[:, 2] - .646 - .02 * smooth(-2.1, -1.7, p[:, 0]), big)
# Glass and lid of the tail come up as one
f_hatch = lambda p, u: when((p[:, 0] < -1.12) & (p[:, 2] > .9), np.maximum(np.maximum(.958 - p[:, 2], p[:, 0] + 1.158), np.abs(p[:, 1]) - np.interp(p[:, 0], [-2.42, -2.2, -1.88, -1.5, -1.16], [.700, .700, .655, .575, .500])))
f_cowl = lambda p, u: when((u[:, 1] > 13.5) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.6, 14.5 - u[:, 1]) * .05, (u[:, 0] - 7.3) * .09)); f_lip = lambda p, u: np.where(p[:, 0] > 1.62, p[:, 2] - (.232 - .006 * smooth(1.9, 1.62, p[:, 0])), big)
f_fuel = lambda p, u: when(p[:, 1] < -.5, np.hypot(p[:, 0] + 1.660, p[:, 2] - .884) - .060)
line = lambda f, w=.0026: (lambda p, u: np.abs(f(p, u)) - w)
PAINTED = {'a0': (f_arch(0), None), 'a1': (f_arch(1), None), 'band': (f_band, 'black_gloss'), 'mouth': (f_mouth, 'black_plastic'), 'duct': (f_duct, 'black_plastic'), 'gf': (f_gF, 'black_gloss'), 'gr': (f_gR, 'black_gloss'), 'wind': (f_wind, 'black_gloss'), 'rear': (f_rear, 'black_gloss'), 'tail': (f_tail, 'emit_brake'), 'val': (f_val, 'black_plastic'), 'ventr': (f_ventr, 'black_plastic'),
    'gill': (f_gill, 'black_plastic'), 'l1': (line(f_door), 'black_plastic'), 'l3': (line(f_bonnet), 'black_plastic'), 'l4': (line(f_bumpF), 'black_plastic'), 'l5': (line(f_bumpR), 'black_plastic'), 'l6': (line(f_hatch), 'black_plastic')}
# ---- For livery and crew: free places of the atlas in pixels, colours of this car ----
ATLAS = {'L': (16, 3704, 1040, 380), 'R': (1070, 3704, 1040, 380), 'tagL': (2130, 3704, 440, 90), 'tagR': (2130, 3804, 440, 90), 'page': (2130, 3904, 250, 170)}
MATERIALS = {'mark_white': {'color': [.60, .60, .58], 'roughness': .72, 'metalness': 0}, 'rim_steel': {'color': [.52, .52, .54], 'roughness': .30, 'metalness': .90}, 'suit': {'color': [.040, .040, .043], 'roughness': .94, 'metalness': 0}, 'seat_tan': {'color': [.215, .120, .055], 'roughness': .90, 'metalness': 0}}
STEERING = {'at': [.37, .832, .320], 'tilt': .34}
E_ = (-.265, .37, 1.105)
VIEWS = {'eye': (E_, (1.35, .26, .850), 17), 'doorin': (E_, (.45, .80, .73), 24), 'head': (E_, (.05, .10, 1.250), 24), 'headR': (E_, (.05, -.42, 1.230), 24), 'dial': ((-.28, .37, 1.04), (.40, .20, .84), 30), 'wide': ((-.75, 0, 1.15), (.45, 0, .82), 20)}
