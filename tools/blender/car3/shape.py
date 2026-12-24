"""Number 3, Oroshi Kogarashi, a short mid-engined wedge of 1985 with two air boxes behind the cabin: the whole outer skin of the left half as one
smooth sheet. The air boxes are solids of their own (body.py)."""
import math, os, sys
sys.path[:0] = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'oroshi')]
import numpy as np
from skin import Skin, net, smax
from carlib import poly_sdf, smooth

WB, RW, TF, TR, TYRE = 1.220, .320, 1.50, 1.52, .230     # half wheelbase, tyre radius, tracks, width of the tyre
ARCH = ((WB, .350, .398), (-WB, .350, .382)); FACE = .898     # wheel openings: x, height of the centre, radius; outside of the wide arches
PLAN = np.array([(1.985, 0), (1.980, .19), (1.962, .375), (1.925, .545), (1.852, .680), (1.735, .752), (1.590, .782), (1.450, .792), (1.330, .797), (1.220, .799), (1.07, .801), (.90, .803), (.72, .805), (.52, .807), (.30, .809), (.06, .811), (-.18, .813), (-.42, .815), (-.64, .817), (-.84, .819), (-1.03, .820), (-1.22, .820), (-1.38, .818), (-1.53, .812), (-1.68, .798), (-1.81, .764), (-1.905, .690), (-1.955, .565), (-1.978, .385), (-1.988, .19), (-1.990, 0)])
SIDE = [(.195, .140), (.205, .045), (.26, .016), (.37, .004), (.49, .000), (.60, .001), (.70, .006), (.775, .016), (.835, .032), (.880, .056), (.905, .092)]
FRONT = [(.205, .150), (.215, .040), (.255, .010), (.32, .000), (.40, .004), (.470, .014), (.520, .026), (.562, .042), (.598, .070), (.630, .130), (.655, .215)]
REAR = [(.330, .130), (.342, .040), (.39, .010), (.46, .000), (.54, .000), (.62, .004), (.70, .010), (.78, .018), (.87, .026), (.955, .034), (1.000, .056)]
SHOULDER = ([-2.0, -1.7, -1.4, -1.0, -.5, 0, .5, .9, 1.22, 1.5, 1.75, 1.95], [1.002, .998, .985, .957, .921, .892, .866, .850, .832, .785, .716, .658])
K = len(PLAN); i_ = np.arange(K)
# Foot of the glass: a screen far forward and lying flat, side windows that rise to the back, and behind the crew a long slatted window over the engine
FOOT = np.array([(.905, 0, .870), (.900, .125, .869), (.885, .255, .866), (.856, .385, .861), (.808, .505, .854), (.735, .600, .846), (.640, .664, .840), (.530, .699, .840), (.410, .715, .845), (.290, .722, .851), (.165, .726, .858), (.040, .729, .866), (-.085, .731, .874), (-.210, .732, .883), (-.335, .733, .893), (-.460, .733, .903), (-.590, .732, .914), (-.730, .731, .926), (-.880, .728, .939), (-1.035, .723, .952), (-1.190, .715, .965), (-1.340, .702, .977), (-1.480, .680, .988), (-1.600, .645, .997), (-1.690, .590, 1.003), (-1.745, .515, 1.007), (-1.780, .42, 1.010), (-1.800, .315, 1.012), (-1.811, .21, 1.013), (-1.817, .105, 1.014), (-1.819, 0, 1.014)])
HEAD = np.array([(.085, 0, 1.318), (.084, .10, 1.317), (.079, .205, 1.315), (.067, .305, 1.311), (.043, .392, 1.304), (.003, .458, 1.295), (-.050, .504, 1.286), (-.108, .530, 1.280), (-.168, .543, 1.278), (-.228, .550, 1.279), (-.288, .554, 1.280), (-.346, .556, 1.281), (-.402, .557, 1.281), (-.456, .556, 1.280), (-.506, .554, 1.279), (-.553, .550, 1.277), (-.597, .545, 1.275), (-.638, .538, 1.273), (-.675, .529, 1.271), (-.708, .517, 1.270), (-.737, .502, 1.270), (-.762, .483, 1.270), (-.783, .459, 1.271), (-.800, .428, 1.273), (-.813, .388, 1.276), (-.823, .338, 1.279), (-.830, .28, 1.282), (-.835, .213, 1.285), (-.838, .143, 1.287), (-.840, .071, 1.288), (-.841, 0, 1.289)])
ROOF = ([-.841, -.72, -.56, -.38, -.2, -.05, .085], [1.289, 1.318, 1.341, 1.350, 1.346, 1.337, 1.318])
CTRL = net(PLAN, SIDE, FRONT, REAR, SHOULDER, FOOT, HEAD, ROOF, ([0, 4, 8, 12, 16, 20, 25, 30], [-.09, -.12, -.21, -.33, -.46, -.58, -.66, -.70]), ([0, 7, 9, 19, 22, 24, 26, 30], [.010, .010, .008, .009, .020, .022, .016, .012]),
           ([2, 3, 4, 5, 6, 7.5], [1, .94, .72, .40, .14, 0]), ([22, 23, 24, 25, 26, 27, 28], [0, .06, .22, .50, .80, .95, 1]), ([0, 4, 8, 22, 26, 30], [.16, .16, .15, .12, .08, .06]), ([0, 6, 10, 20, 25, 30], [.014, .018, .024, .024, .012, .008]), ([0, 5, 9, 20, 24, 30], [1.7, 1.9, 2.2, 2.2, 1.9, 1.7]), .905)
V_FOOT = 16; LP = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PLAN, axis=0), axis=1))]; LEN = LP[-1]
way = lambda u: np.interp(u[:, 0], np.arange(K), LP); back = lambda u: LEN - way(u)     # way round the car from the middle of the nose, or from the middle of the tail

# ---- What is pressed into the sheet ----
ridge = lambda x: .075 + (1.93 - x) * .400                    # half width of the raised middle of the bonnet, runs out at the badge
crease = lambda x: .712 + (1.62 - x) * .0530                  # shoulder line from lamp to lamp
sill = lambda x: .345 - .020 * x
def blister(i, x, z):
    """Outer face of one wide arch, 1985: a flat box with straight upper edges, cut from the round of the wheel."""
    cx, cz, R = ARCH[i]; dx, dz = x - cx, z - cz; r = np.hypot(dx, dz) + 1e-9; c = (np.clip(dx * np.sign(cx), 0, None) / r) ** 2; q = np.maximum(np.maximum(np.abs(dx) * .80 + dz * .62, dz), np.abs(dx) * .985); t = .55 * r + .45 * q - R - .040 - .030 * c; drop = .5 * (t + np.sqrt(t * t + .005 ** 2)); return FACE - drop * (1.00 * (1 - c) + .46 * c) - drop ** 2 * 1.2 * c, .008 + .045 * c, dx, t
def swell(P):
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.48, .64, ay)
    under = crease(x) - z; Y -= out * .014 * smooth(-.005, .013, under) * smooth(.42, .06, under) * smooth(1.66, 1.42, x) * smooth(-1.86, -1.66, x)     # shoulder line
    Y += out * smooth(-.84, -.72, x) * smooth(.84, .72, x) * smooth(.015, -.015, z - sill(x)) * .040     # sill box between the wheels
    for i in (0, 1): plate, k, dx, _ = blister(i, x, z); Y = np.where(np.abs(dx) < .85, smax(Y, plate, k), Y) * out + Y * (1 - out)
    Q[..., 1] = sg * Y
    Q[..., 2] += .054 * smooth(.84, 1.17, x) * smooth(1.78, 1.40, x) * smooth(.43, .655, ay) * smooth(.60, .75, z)     # humps over the front wheels, room for the travel
    # Bonnet: raised wedge with a fold along its middle
    e = ridge(x); on = smooth(.945, 1.06, x) * smooth(2.02, 1.95, x) * (z > .50); a = np.sqrt(ay * ay + .007 ** 2) - .007; Q[..., 2] += on * (.013 * smooth(e + .011, e - .011, ay) + .026 * np.clip(1 - a / e, 0, 1) * smooth(1.97, 1.62, x) ** .5)
    d = np.stack([x + 1.30, .8 * y], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; k = .012 * smooth(-1.50, -1.66, x) * smooth(.628, .640, z) * smooth(.80, .68, z); Q[..., :2] -= d * k[..., None]     # step over the rear bumper
    return Q
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q)     # bends a line out of the way where the crease has ended
    for i in (0, 1):
        out += [lambda p, u, i=i, d=d: blister(i, p[:, 0], p[:, 2])[3] - d for d in (-.005, .0, .005)]
        def g(p, u, d, i=i): q = SKIN.spline(u[:, 0], u[:, 1]); pl, k, dx, t = blister(i, q[:, 0], q[:, 2]); return pl - q[:, 1] - d * k
        out += [lambda p, u, g=g, d=d: g(p, u, d) for d in (-1, 0, 1)]
    X = lambda p: p[:, 0]; Z = lambda p: p[:, 2]; Y = lambda p: np.abs(p[:, 1])
    out += [lambda p, u, d=d: Z(p) - sill(X(p)) - d + away(np.abs(X(p)) - .78) for d in (-.015, 0, .015)]
    out += [lambda p, u, d=d: Z(p) - crease(X(p)) + d + away(X(p) - 1.62) + away(-1.80 - X(p)) for d in (-.005, .004, .013)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    out += [lambda p, u, d=d: Y(p) - ridge(X(p)) - d + 2 * away(.99 - X(p)) + away(X(p) - 2.0) for d in (-.011, 0, .011)]
    return out + [lambda p, u, d=d: Z(p) - d + away(X(p) + 1.52) for d in (.628, .634, .640)]
SKIN = Skin(CTRL, swell, creases())

# ---- Outlines ----
xz, yz, xy = (lambda p: p[:, [0, 2]]), (lambda p: np.c_[np.abs(p[:, 1]), p[:, 2]]), (lambda p: np.c_[p[:, 0], np.abs(p[:, 1])]); big = 9.; when = lambda c, d: np.where(c, d, big); lz = lambda p, u: np.c_[way(u), p[:, 2]]; bz = lambda p, u: np.c_[back(u), p[:, 2]]
# Lamps in two steps, drawn with a ruler: a slim blade above, two square eyes in a deep box below and further in
SLIM = [(.330, .578), (.66, .588), (.930, .634), (1.130, .704), (1.110, .711), (.930, .673), (.66, .622), (.330, .608)]; DEEP = [(.245, .455), (.225, .545), (.560, .556), (.590, .470)]; MOUTH = [(-.40, .270), (-.40, .398), (.500, .398), (.560, .345), (.500, .270)]
DUCT = [(.660, .290), (.820, .312), (.850, .430), (.690, .418)]
f_slim = lambda p, u: when(p[:, 0] > 1.2, poly_sdf(lz(p, u), SLIM, .005)); f_deep = lambda p, u: when(p[:, 0] > 1.5, poly_sdf(lz(p, u), DEEP, .008)); f_mouth = lambda p, u: when(p[:, 0] > 1.5, poly_sdf(lz(p, u), MOUTH, .010)); f_duct = lambda p, u: when(p[:, 0] > 1.4, poly_sdf(lz(p, u), DUCT, .010))
OUTLET = [(1.590, .034), (1.590, .170), (1.235, .305), (1.235, .034)]; f_outlet = lambda p, u: when((p[:, 2] > .60) & (p[:, 0] > 1), poly_sdf(xy(p), OUTLET, .010))
def slots(p, x0, z0, n, pitch, lean, half, high, step=0.):
    d = np.full(len(p), big)
    for k in range(n): q = (p[:, 0] - x0 + pitch * k) - (p[:, 2] - z0) * lean; d = np.minimum(d, np.maximum(np.abs(q) - half, np.abs(p[:, 2] - z0 - step * k) - high * (1 - .10 * k)))
    return d
f_gill = lambda p, u: when((p[:, 1] > .5) & (p[:, 0] > .5), slots(p, .795, .560, 4, .034, .42, .0085, .085))
GF = [(.520, .866), (-.560, .932), (-.560, 1.030), (-.440, 1.262), (-.100, 1.268), (.030, 1.210), (.230, 1.085), (.400, .965)]; f_gF = lambda p, u: when((p[:, 1] > .42) & (u[:, 1] > 16.2), poly_sdf(xz(p), GF, .016))
WIND = [(-.9, .882), (.655, .856), (.620, .930), (.545, 1.130), (.465, 1.288), (.30, 1.306), (-.9, 1.314)]; f_wind = lambda p, u: when((p[:, 0] > 0) & (u[:, 1] > 16.2), poly_sdf(yz(p), WIND, .02))
REARW = [(-.9, 1.020), (.440, 1.020), (.400, 1.262), (-.9, 1.268)]; f_rear = lambda p, u: when((p[:, 0] < -.80) & (u[:, 1] > 16.1), poly_sdf(yz(p), REARW, .02))
TAIL = [(.300, .840), (.70, .834), (.960, .868), (1.130, .893), (.960, .902), (.70, .908), (.300, .904)]; f_tail = lambda p, u: when(p[:, 0] < -1.3, poly_sdf(bz(p, u), TAIL, .005))
VAL = [(-.4, .10), (.660, .10), (.640, .430), (.560, .505), (-.4, .505)]; f_val = lambda p, u: when(p[:, 0] < -1.5, poly_sdf(bz(p, u), VAL, .012)); PLATE = [(-.4, .660), (.250, .660), (.250, .775), (-.4, .775)]; f_plate = lambda p, u: when(p[:, 0] < -1.5, poly_sdf(bz(p, u), PLATE, .008))
VENTR = [(.72, .520), (.980, .520), (.980, .605), (.72, .605)]; f_ventr = lambda p, u: when(p[:, 0] < -1.4, poly_sdf(bz(p, u), VENTR, .008))
DOOR = [(.570, .372), (.592, .620), (.570, .800), (.500, .866), (.390, .960), (.215, 1.090), (.020, 1.214), (-.100, 1.292), (-.425, 1.288), (-.590, 1.020), (-.610, .800), (-.610, .398)]; f_door = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), DOOR, .02))
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u: np.where((p[:, 1] > .66) & (p[:, 2] < .82), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
f_cowl = lambda p, u: when((u[:, 1] > 13.5) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.6, 14.5 - u[:, 1]) * .05, (u[:, 0] - 7.2) * .09)); f_lip = lambda p, u: np.where(p[:, 0] > 1.50, p[:, 2] - (.236 - .006 * smooth(1.75, 1.50, p[:, 0])), big)
# Two clamshells: the whole nose comes off in front of the doors, the whole tail behind them
f_clamF = lambda p, u: when((p[:, 0] > .5) & (p[:, 2] > sill(p[:, 0]) + .0), np.maximum(.632 - .08 * (p[:, 2] - .60) - p[:, 0], (u[:, 1] - 14.4) * .10)); f_clamR = lambda p, u: when(p[:, 0] < -.5, np.maximum(p[:, 0] + .705 + .06 * (p[:, 2] - .60) + .0 * p[:, 0], sill(p[:, 0]) + .012 - p[:, 2]))
line = lambda f, w=.0026: (lambda p, u: np.abs(f(p, u)) - w)
PAINTED = {'a0': (f_arch(0), None), 'a1': (f_arch(1), None), 'deep': (f_deep, 'glassy'), 'mouth': (f_mouth, 'black_plastic'), 'duct': (f_duct, 'black_plastic'), 'slim': (f_slim, 'glassy'), 'outlet': (f_outlet, 'black_plastic'), 'gill': (f_gill, 'black_plastic'), 'gf': (f_gF, 'glassy'), 'wind': (f_wind, 'glassy'), 'rear': (f_rear, 'glassy'), 'tail': (f_tail, 'emit_brake'), 'val': (f_val, 'black_plastic'), 'plate': (f_plate, 'white'), 'ventr': (f_ventr, 'black_plastic'),
    'l1': (line(f_door), 'black_plastic'), 'l3': (line(f_clamF), 'black_plastic'), 'l4': (line(f_clamR), 'black_plastic')}
# ---- For livery and crew: free places of the atlas in pixels, colours of this car ----
ATLAS = {'L': (20, 10, 1040, 360), 'R': (2420, 1070, 1040, 360), 'tagL': (3500, 1740, 440, 90), 'tagR': (3500, 1836, 440, 90), 'page': (3500, 2420, 250, 170)}
MATERIALS = {'mark_white': {'color': [.60, .60, .58], 'roughness': .72, 'metalness': 0}, 'rim_bronze': {'color': [.36, .235, .115], 'roughness': .38, 'metalness': .88}, 'suit': {'color': [.030, .032, .038], 'roughness': .94, 'metalness': 0}, 'seat_red': {'color': [.20, .012, .014], 'roughness': .96, 'metalness': 0}}
STEERING = {'at': [.35, .828, .352], 'tilt': .34}
VIEWS = {'doorin': ((-.245, .35, 1.098), (.45, .80, .72), 42), 'foot': ((-.245, .35, 1.098), (.45, -.35, .60), 42), 'head': ((-.245, .35, 1.098), (.06, .10, 1.295), 40), 'headR': ((-.245, .35, 1.098), (.02, -.42, 1.285), 40), 'pillar': ((-.245, .35, 1.098), (.10, .50, 1.22), 40), 'eyes3': ((-.250, .35, 1.098), (1.35, .25, .863), 17), 'dials3': ((-.28, .35, 1.05), (.40, .30, .84), 32), 'mate3': ((-.250, .35, 1.098), (.05, -.60, .87), 21), 'tail3': ((-3.6, 1.9, 1.75), (-1.2, .2, .95), 45), 'over': ((-3.4, .3, 2.4), (-1.1, 0, 1.0), 45)}
