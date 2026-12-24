"""Number 8, Causse Ragot, a shopping car of 1981 with its engine where the back seat was: the whole outer skin of the left half as one smooth
sheet. Round arches that swell out of a narrow body, the rear ones with an air intake in front."""
import math, os, sys
sys.path[:0] = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'causse')]
import numpy as np
from skin import Skin, net, smax
from carlib import poly_sdf, smooth

WB, RW, TF, TR, TYRE = 1.215, .308, 1.38, 1.50, .205     # half wheelbase, tyre radius, tracks, width of the tyre
ARCH = ((WB, .345, .388), (-WB, .345, .374)); FACE = (.826, .900)     # wheel openings: x, height of the centre, radius; outside of the arches
PLAN = np.array([(1.868, 0), (1.864, .180), (1.850, .355), (1.816, .512), (1.752, .632), (1.655, .705), (1.530, .733), (1.405, .737), (1.295, .740), (1.200, .743), (1.060, .746), (.900, .748), (.720, .750), (.520, .752), (.300, .754), (.060, .755), (-.180, .756), (-.420, .757), (-.640, .758), (-.840, .759), (-1.020, .759), (-1.180, .758), (-1.320, .755), (-1.450, .754), (-1.570, .746), (-1.668, .710), (-1.740, .632), (-1.782, .512), (-1.802, .355), (-1.809, .180), (-1.811, 0)])
SIDE = [(.195, .130), (.205, .045), (.26, .016), (.37, .004), (.49, .000), (.60, .000), (.70, .005), (.775, .013), (.835, .026), (.880, .045), (.905, .073)]
FRONT = [(.205, .130), (.215, .038), (.255, .010), (.32, .000), (.40, .000), (.475, .003), (.540, .008), (.595, .015), (.640, .025), (.684, .046), (.714, .094)]
REAR = [(.300, .120), (.312, .038), (.36, .009), (.43, .000), (.52, .000), (.60, .004), (.68, .012), (.76, .022), (.84, .034), (.905, .048), (.945, .070)]
SHOULDER = ([-1.9, -1.6, -1.2, -.8, -.4, 0, .4, .8, 1.215, 1.45, 1.65, 1.85], [.930, .930, .926, .917, .905, .892, .880, .868, .842, .817, .784, .744])
K = len(PLAN); i_ = np.arange(K)
FOOT = np.array([(.770, 0, .884), (.766, .125, .883), (.753, .250, .881), (.728, .370, .877), (.687, .478, .872), (.627, .568, .866), (.549, .618, .862), (.460, .656, .861), (.361, .676, .863), (.255, .685, .867), (.140, .690, .871), (.025, .692, .876), (-.095, .694, .882), (-.215, .695, .888), (-.335, .696, .894), (-.455, .696, .901), (-.575, .695, .908), (-.706, .694, .913), (-.842, .692, .918), (-.983, .688, .923), (-1.124, .681, .927), (-1.260, .669, .931), (-1.386, .648, .934), (-1.495, .615, .937), (-1.579, .575, .939), (-1.637, .505, .940), (-1.673, .415, .942), (-1.694, .312, .943), (-1.705, .208, .944), (-1.710, .104, .944), (-1.712, 0, .944)])
HEAD = np.array([(.280, 0, 1.289), (.279, .105, 1.288), (.271, .215, 1.286), (.254, .318, 1.282), (.220, .410, 1.274), (.164, .482, 1.263), (.090, .530, 1.253), (.011, .556, 1.246), (-.071, .568, 1.244), (-.155, .574, 1.244), (-.238, .577, 1.245), (-.321, .579, 1.246), (-.404, .580, 1.247), (-.488, .580, 1.247), (-.571, .580, 1.246), (-.654, .579, 1.245), (-.737, .577, 1.243), (-.821, .574, 1.241), (-.904, .570, 1.238), (-.987, .565, 1.235), (-1.070, .558, 1.233), (-1.151, .548, 1.231), (-1.227, .533, 1.230), (-1.296, .510, 1.229), (-1.352, .477, 1.228), (-1.393, .430, 1.228), (-1.423, .368, 1.230), (-1.442, .293, 1.233), (-1.453, .205, 1.236), (-1.460, .105, 1.239), (-1.462, 0, 1.241)])
ROOF = ([-1.462, -1.32, -1.05, -.68, -.30, 0, .280], [1.241, 1.270, 1.301, 1.318, 1.320, 1.312, 1.289])
CTRL = net(PLAN, SIDE, FRONT, REAR, SHOULDER, FOOT, HEAD, ROOF, ([0, 4, 8, 12, 16, 20, 25, 30], [.12, .07, -.07, -.26, -.48, -.74, -1.08, -1.26]), ([0, 7, 9, 19, 22, 24, 26, 30], [.012, .012, .010, .010, .018, .022, .020, .016]),
           ([2, 3, 4, 5, 6, 7.5], [1, .96, .80, .50, .18, 0]), ([22, 23, 24, 25, 26, 27, 28], [0, .06, .22, .50, .80, .95, 1]), ([0, 4, 8, 22, 26, 30], [.20, .20, .17, .14, .10, .08]), ([0, 6, 10, 20, 25, 30], [.014, .018, .024, .024, .014, .010]), ([0, 5, 9, 20, 24, 30], [1.7, 1.9, 2.2, 2.2, 1.9, 1.7]), .905)
V_FOOT = 16; LP = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PLAN, axis=0), axis=1))]; LEN = LP[-1]
way = lambda u: np.interp(u[:, 0], np.arange(K), LP); back = lambda u: LEN - way(u)     # way round the car from the middle of the nose, or from the middle of the tail

# ---- What is pressed into the sheet ----
ridge = lambda x: .235 + (1.80 - x) * .22                    # half width of the raised middle of the bonnet
crease = lambda x: .640 - .010 * x                          # soft line along the door, from arch to intake
sill = lambda x: .335 - .015 * x
FULL, STEEP = (.074, .133), (3.9, 3.6)                      # how far the arches stand out, how quickly they fall off
FRONT_X = lambda z: -.545 - .10 * (z - .55)                 # front face of the box with the intake
def bulge(i, x, z):
    """How far an arch stands out from the body at a place. The front one is round; the rear one runs forward as a box until the intake behind the door."""
    cx, cz, R = ARCH[i]; dx, dz = x - cx, np.maximum(z - cz, 0); dx = np.minimum(dx, 0) if i else dx; t = np.hypot(dx, dz) - R - .022; q = .5 * (t + np.sqrt(t * t + .010 ** 2)); return FULL[i] - STEEP[i] * q * q, t
def collar(i, x, z): cx, cz, R = ARCH[i]; r = np.hypot(x - cx, np.maximum(z - cz, 0)) - R; return .011 * smooth(.052, .034, r)     # flange round the opening of the wheel
def swell(P):
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.40, .62, ay)
    under = crease(x) - z; Y -= out * .011 * smooth(-.010, .016, under) * smooth(.40, .05, under) * smooth(.74, .60, x) * smooth(-.66, -.56, x)
    a, _ = bulge(0, x, z); b, _ = bulge(1, x, z); add = smax(a, 0 * a, .030) + smax(b, 0 * a, .030) * smooth(FRONT_X(z), FRONT_X(z) - .050, x) + collar(0, x, z) * (x > 0) + collar(1, x, z) * (x < 0)
    add = smax(add, smooth(-.62, -.52, x) * smooth(.80, .70, x) * smooth(.014, -.014, z - sill(x)) * .044, .006)     # sill box between the wheels
    Q[..., 1] = sg * (Y + add * out)
    Q[..., 2] += .030 * smooth(.80, 1.16, x) * smooth(1.72, 1.32, x) * smooth(.40, .62, ay) * smooth(.60, .75, z)     # humps over the front wheels, room for the travel
    e = ridge(x); on = smooth(.86, .97, x) * smooth(1.86, 1.72, x) * (z > .60); Q[..., 2] += on * .013 * smooth(e + .024, e - .024, ay)     # raised middle of the bonnet
    d = np.stack([x + 1.10, .8 * y], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; k = .014 * smooth(-1.42, -1.60, x) * smooth(.596, .610, z) * smooth(.80, .68, z); Q[..., :2] -= d * k[..., None]     # step over the rear bumper
    return Q
def raw(u, k=[None, None]):
    """Where a point of the sheet lay before anything was pressed into it."""
    key = (len(u), u[0, 0], u[-1, 1], u[:, 0].sum()); k[:] = [key, SKIN.spline(u[:, 0], u[:, 1])] if k[0] != key else k; return k[1]
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q); X, Y, Z = (lambda u: raw(u)[:, 0]), (lambda u: np.abs(raw(u)[:, 1])), (lambda u: raw(u)[:, 2])     # away bends a line out of the way where the crease has ended
    for i, w in ((0, (-.012, .012, .110, .138, .160)), (1, (-.012, .012, .170, .1922, .212))): out += [lambda p, u, i=i, d=d: when(p[:, 1] > .45, bulge(i, X(u), Z(u))[1] - d) for d in w]
    out += [lambda p, u, d=d: X(u) - FRONT_X(Z(u)) + d + away(Z(u) - .92) for d in (0, .016, .033, .050)]
    out += [lambda p, u, i=i, d=d: when(p[:, 1] > .45, np.hypot(X(u) - ARCH[i][0], np.maximum(Z(u) - ARCH[i][1], 0)) - ARCH[i][2] - d) for i in (0, 1) for d in (.034, .043, .052)]
    out += [lambda p, u, d=d: Z(u) - sill(X(u)) - d + away(np.abs(X(u) - .09) - .66) for d in (-.014, 0, .014)]
    out += [lambda p, u, d=d: Z(u) - crease(X(u)) + d + away(X(u) - .62) + away(-.58 - X(u)) for d in (-.010, .003, .016)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    out += [lambda p, u, d=d: Y(u) - ridge(X(u)) - d + 2 * away(.90 - X(u)) + away(X(u) - 1.82) for d in (-.024, -.013, 0, .013, .024)]
    return out + [lambda p, u, d=d: Z(u) - d + away(X(u) + 1.46) for d in (.596, .603, .610)]
big = 9.; when = lambda c, d: np.where(c, d, big)
SKIN = Skin(CTRL, swell, creases())

# ---- Outlines ----
xz, yz, xy = (lambda p: p[:, [0, 2]]), (lambda p: np.c_[np.abs(p[:, 1]), p[:, 2]]), (lambda p: np.c_[p[:, 0], np.abs(p[:, 1])]); lz = lambda p, u: np.c_[way(u), p[:, 2]]; bz = lambda p, u: np.c_[back(u), p[:, 2]]
# Lamps like tusks: they come up out of the mouth, slant outwards and end in a hook on the arch
LAMP = [(.400, .512), (.386, .610), (.560, .656), (.740, .708), (.890, .764), (.950, .782), (.938, .728), (.862, .655), (.740, .585), (.570, .525)]; f_lamp = lambda p, u: when(p[:, 0] > 1.2, poly_sdf(lz(p, u), LAMP, .014))
MOUTH = [(-.40, .258), (-.40, .436), (.425, .436), (.452, .404), (.345, .258)]; f_mouth = lambda p, u: when(p[:, 0] > 1.5, poly_sdf(lz(p, u), MOUTH, .012))
DUCT = [(.560, .285), (.700, .300), (.740, .418), (.600, .400)]; f_duct = lambda p, u: when(p[:, 0] > 1.4, poly_sdf(lz(p, u), DUCT, .010))
OUTLET = [(1.500, .060), (1.500, .205), (1.255, .262), (1.255, .060)]; f_outlet = lambda p, u: when((p[:, 2] > .60) & (p[:, 0] > 1), poly_sdf(xy(p), OUTLET, .012))
SCOOP = [(.778, .425), (.778, .772), (.840, .784), (.876, .740), (.876, .425)]; f_scoop = lambda p, u: when((p[:, 0] < -.50) & (p[:, 0] > -.75) & (p[:, 1] > .70), poly_sdf(yz(p), SCOOP, .012))
GF = [(.352, .884), (-.455, .924), (-.455, 1.224), (-.052, 1.227), (.045, 1.180), (.212, 1.036)]; f_gF = lambda p, u: when((p[:, 1] > .40) & (u[:, 1] > 16.2), poly_sdf(xz(p), GF, .018))
# Rear side window: slats for the engine, its lower edge comes up behind in a hook
GR = [(-.530, .928), (-1.010, .944), (-1.170, .976), (-1.262, 1.050), (-1.292, 1.160), (-1.205, 1.086), (-1.115, 1.064), (-1.050, 1.104), (-1.026, 1.216), (-.530, 1.224)]; f_gR = lambda p, u: when((p[:, 1] > .40) & (u[:, 1] > 16.2), poly_sdf(xz(p), GR, .012))
WIND = [(-.9, .896), (.590, .876), (.572, .930), (.520, 1.100), (.452, 1.252), (.30, 1.272), (-.9, 1.280)]; f_wind = lambda p, u: when((p[:, 0] > 0) & (u[:, 1] > 16.2), poly_sdf(yz(p), WIND, .02))
REARW = [(-.9, .970), (.480, .970), (.436, 1.196), (-.9, 1.210)]; f_rear = lambda p, u: when((p[:, 0] < -1.30) & (u[:, 1] > 16.1), poly_sdf(yz(p), REARW, .025))
TAIL = [(.385, .676), (.376, .752), (.560, .790), (.740, .846), (.880, .908), (.925, .905), (.900, .830), (.780, .752), (.600, .694)]; f_tail = lambda p, u: when(p[:, 0] < -1.3, poly_sdf(bz(p, u), TAIL, .010))
VAL = [(-.4, .10), (.400, .10), (.360, .462), (.320, .492), (-.4, .492)]; f_val = lambda p, u: when(p[:, 0] < -1.5, poly_sdf(bz(p, u), VAL, .012)); PLATE = [(-.4, .652), (.262, .652), (.262, .776), (-.4, .776)]; f_plate = lambda p, u: when(p[:, 0] < -1.5, poly_sdf(bz(p, u), PLATE, .008))
VENTR = [(.520, .370), (.700, .386), (.735, .520), (.500, .500)]; f_ventr = lambda p, u: when(p[:, 0] < -1.4, poly_sdf(bz(p, u), VENTR, .010))
DOOR = [(.520, .366), (.548, .620), (.545, .800), (.462, .873), (.362, .955), (.208, 1.082), (.052, 1.200), (-.032, 1.247), (-.470, 1.246), (-.492, 1.020), (-.500, .800), (-.500, .366)]; f_door = lambda p, u: when(p[:, 1] > .40, poly_sdf(xz(p), DOOR, .02))
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u: np.where((p[:, 1] > .62) & (p[:, 2] < .82), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
f_cowl = lambda p, u: when((u[:, 1] > 13.5) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.6, 14.5 - u[:, 1]) * .05, (u[:, 0] - 6.6) * .09)); f_lip = lambda p, u: np.where(p[:, 0] > 1.40, p[:, 2] - (.236 - .006 * smooth(1.65, 1.40, p[:, 0])), big)
BONNET = [(1.690, -.9), (1.690, .420), (1.560, .560), (.900, .610), (.900, -.9)]; f_bonnet = lambda p, u: when((p[:, 2] > .60) & (p[:, 0] > .5), np.maximum(poly_sdf(np.c_[p[:, 0], np.abs(p[:, 1])], BONNET, .05), (u[:, 1] - 14.4) * .10))
HATCH = [(-.9, .626), (.600, .626), (.640, .700), (.640, .880), (.560, .960), (.512, 1.236), (.45, 1.30), (-.9, 1.30)]; f_hatch = lambda p, u: when(p[:, 0] < -1.05, np.maximum(poly_sdf(yz(p), HATCH, .03), p[:, 0] + 1.430))
line = lambda f, w=.0026: (lambda p, u: np.abs(f(p, u)) - w)
PAINTED = {'a0': (f_arch(0), None), 'a1': (f_arch(1), None), 'scoop': (f_scoop, 'black_plastic'), 'lamp': (f_lamp, 'glassy'), 'mouth': (f_mouth, 'black_plastic'), 'duct': (f_duct, 'black_plastic'), 'outlet': (f_outlet, 'black_plastic'), 'gf': (f_gF, 'glassy'), 'gr': (f_gR, 'black_plastic'), 'wind': (f_wind, 'glassy'), 'rear': (f_rear, 'glassy'), 'tail': (f_tail, 'emit_brake'), 'val': (f_val, 'black_plastic'), 'plate': (f_plate, 'white'), 'ventr': (f_ventr, 'black_plastic'),
    'l1': (line(f_door), 'black_plastic'), 'l3': (line(f_bonnet), 'black_plastic'), 'l4': (line(f_hatch), 'black_plastic')}
# ---- For livery and crew: free places of the atlas in pixels, colours of this car ----
ATLAS = {'L': (20, 10, 1040, 360), 'R': (2420, 1070, 1040, 360), 'tagL': (3500, 1740, 440, 90), 'tagR': (3500, 1836, 440, 90), 'page': (3500, 2420, 250, 170)}
MATERIALS = {'mark_white': {'color': [.60, .60, .58], 'roughness': .72, 'metalness': 0}, 'rim_chalk': {'color': [.62, .60, .54], 'roughness': .42, 'metalness': 0}, 'suit': {'color': [.42, .36, .27], 'roughness': .94, 'metalness': 0}, 'seat_brown': {'color': [.075, .038, .020], 'roughness': .96, 'metalness': 0}}
STEERING = {'at': [.335, .806, .352], 'tilt': .34}
E_ = (-.245, .335, 1.076)
VIEWS = {'eye': (E_, (1.35, .24, .845), 17), 'doorin': (E_, (.45, .78, .70), 24), 'head': (E_, (.20, .10, 1.275), 24), 'headR': (E_, (.10, -.42, 1.255), 24), 'mateR': (E_, (.05, -.60, .85), 20), 'dial': ((-.28, .335, 1.03), (.40, .28, .82), 32), 'tail3': ((-3.4, 1.9, 1.65), (-1.2, .2, .85), 48), 'over': ((-3.2, .3, 2.2), (-1.3, 0, .95), 48), 'scoop': ((.9, 2.4, .95), (-.75, .8, .62), 55), 'pipe8': ((-3.0, .55, .70), (-1.75, 0, .38), 60), 'behind_e': ((-.2, .1, 1.05), (-1.6, 0, .95), 24)}
