"""Number 33, Oroshi Nagi, a long low front-drive coupe of 2000 with very wide, very smooth arches: the whole outer skin of the left half as one
smooth sheet. Nagi is the calm when the wind drops: every line that can be level is level, nothing is sharp but the light."""
import math, os, sys
sys.path[:0] = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'oroshi')]
import numpy as np
from skin import Skin, net, smax
from carlib import poly_sdf, smooth

WB, RW, TF, TR, TYRE = 1.300, .312, 1.60, 1.57, .206     # half wheelbase, tyre radius, tracks, width of the tyre
ARCH = ((WB, .348, .394), (-WB, .344, .376)); FACE = .907     # wheel openings: x, height of the centre, radius; outside of the wide arches
PLAN = np.array([(2.150, 0), (2.139, .18), (2.103, .355), (2.036, .515), (1.935, .640), (1.812, .722), (1.680, .766), (1.545, .787), (1.415, .797), (1.30, .801), (1.14, .804), (.96, .806), (.77, .807), (.54, .808), (.29, .809), (.01, .810), (-.27, .811), (-.53, .812), (-.77, .812), (-.97, .811), (-1.15, .809), (-1.30, .806), (-1.455, .800), (-1.61, .789), (-1.77, .768), (-1.915, .727), (-2.035, .650), (-2.112, .530), (-2.152, .365), (-2.170, .19), (-2.175, 0)])
SIDE = [(.180, .150), (.190, .050), (.245, .018), (.36, .006), (.48, .001), (.59, .000), (.69, .005), (.765, .017), (.828, .037), (.875, .064), (.905, .104)]
FRONT = [(.165, .16), (.175, .045), (.220, .008), (.31, .000), (.40, .002), (.475, .008), (.535, .018), (.585, .034), (.628, .064), (.664, .125), (.692, .215)]
REAR = [(.290, .15), (.302, .05), (.36, .012), (.45, .000), (.53, .002), (.60, .012), (.66, .026), (.75, .040), (.86, .050), (.950, .044), (.992, .026)]
SHOULDER = ([-2.1, -1.8, -1.5, -1.0, -.5, 0, .6, 1.0, 1.30, 1.5, 1.75, 2.0], [.985, .978, .960, .925, .898, .876, .855, .840, .820, .794, .748, .694])
K = len(PLAN)
FOOT = np.array([(.815, 0, .898), (.811, .12, .897), (.798, .25, .894), (.773, .38, .889), (.729, .50, .881), (.660, .605, .871), (.568, .675, .861), (.460, .712, .856), (.350, .725, .856), (.235, .731, .859), (.115, .734, .863), (-.010, .736, .867), (-.140, .737, .872), (-.275, .737, .877), (-.410, .736, .883), (-.545, .735, .889), (-.680, .733, .896), (-.815, .730, .903), (-.950, .726, .911), (-1.080, .720, .920), (-1.205, .711, .929), (-1.325, .697, .939), (-1.440, .676, .949), (-1.550, .640, .958), (-1.640, .583, .966), (-1.700, .505, .972), (-1.735, .41, .977), (-1.755, .31, .980), (-1.767, .207, .982), (-1.773, .103, .983), (-1.775, 0, .984)])
HEAD = np.array([(.100, 0, 1.238), (.099, .10, 1.237), (.093, .20, 1.235), (.079, .30, 1.231), (.052, .388, 1.224), (.008, .456, 1.215), (-.050, .505, 1.206), (-.116, .533, 1.200), (-.188, .548, 1.198), (-.258, .556, 1.199), (-.328, .561, 1.200), (-.400, .565, 1.201), (-.472, .567, 1.201), (-.544, .567, 1.200), (-.614, .566, 1.198), (-.682, .563, 1.195), (-.748, .559, 1.191), (-.812, .553, 1.187), (-.872, .545, 1.183), (-.928, .535, 1.179), (-.978, .521, 1.176), (-1.020, .501, 1.175), (-1.055, .474, 1.177), (-1.083, .436, 1.181), (-1.104, .386, 1.186), (-1.119, .322, 1.192), (-1.129, .252, 1.197), (-1.136, .188, 1.201), (-1.140, .124, 1.204), (-1.142, .062, 1.205), (-1.143, 0, 1.205)])
ROOF = ([-1.143, -1.0, -.78, -.5, -.3, -.1, .10], [1.205, 1.234, 1.262, 1.279, 1.281, 1.270, 1.238])
CTRL = net(PLAN, SIDE, FRONT, REAR, SHOULDER, FOOT, HEAD, ROOF, ([0, 4, 8, 12, 16, 20, 25, 30], [-.09, -.13, -.25, -.41, -.58, -.75, -.87, -.93]), ([0, 7, 9, 19, 22, 24, 26, 30], [.010, .010, .008, .009, .024, .028, .018, .012]),
           ([2, 3, 4, 5, 6, 7.5], [1, .94, .74, .46, .18, 0]), ([22, 23, 24, 25, 26, 27, 28], [0, .06, .22, .50, .80, .95, 1]), ([0, 4, 8, 22, 26, 30], [.36, .34, .24, .15, .08, .06]), ([0, 6, 10, 20, 25, 30], [.018, .024, .032, .030, .020, .014]), ([0, 5, 9, 20, 24, 30], [1.8, 2.0, 2.2, 2.2, 2.0, 1.8]), .905)
V_FOOT = 16; LP = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PLAN, axis=0), axis=1))]; LEN = LP[-1]
way = lambda u: np.interp(u[:, 0], np.arange(K), LP); back = lambda u: LEN - way(u)     # way round the car from the middle of the nose, or from the middle of the tail

# ---- What is pressed into the sheet ----
ridge = lambda x: .062 + (2.05 - x) * .300                    # half width of the raised middle of the bonnet, runs out at the badge
LEVEL = .738; crease = lambda x: LEVEL + 0 * x                # the horizon: one level line from lamp to lamp
sill = lambda x: .325 - .016 * x
def blister(i, x, z):
    """One wide arch: no edge anywhere, the sheet swells out of the door, over the wheel and back in."""
    cx, cz, R = ARCH[i]; dx, dz = x - cx, z - cz; r = np.hypot(dx, dz) + 1e-9; c = (np.clip(dx * np.sign(cx), 0, None) / r) ** 2; b = (np.clip(-dx * np.sign(cx), 0, None) / r) ** 2; t = r - R - .030 - .030 * c; drop = .5 * (t + np.sqrt(t * t + .042 ** 2)); a = np.clip(1 - b - c, 0, 1); return FACE + .015 - drop * (.98 * a + .34 * b + .30 * c) - drop ** 2 * (.8 * a + .9 * b + 1.3 * c), .050 + .030 * (b + c), dx, t
def swell(P):
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.50, .66, ay)
    under = LEVEL - z; Y -= out * .013 * smooth(-.004, .012, under) * smooth(.34, .05, under) * smooth(1.55, 1.25, x) * smooth(-1.95, -1.70, x)     # the horizon
    Y += out * smooth(-.92, -.70, x) * smooth(.92, .70, x) * smooth(.030, -.030, z - sill(x)) * .044     # skirt between the wheels
    for i in (0, 1): plate, k, dx, _ = blister(i, x, z); Y = np.where(np.abs(dx) < .95, smax(Y, plate, k), Y) * out + Y * (1 - out)
    Q[..., 1] = sg * Y
    # Bonnet: the raised wedge and the fold of the brand, softer here
    e = ridge(x); on = smooth(.855, 1.02, x) * smooth(2.14, 2.05, x) * (z > .56); a = np.sqrt(ay * ay + .010 ** 2) - .010; Q[..., 2] += on * (.010 * smooth(e + .018, e - .018, ay) + .024 * np.clip(1 - a / e, 0, 1) * smooth(2.10, 1.72, x) ** .5)
    # Upturned edge of the tail, step over the rear bumper
    Q[..., 2] += .020 * smooth(-1.86, -2.08, x) * (z > .90) * smooth(.80, .62, ay)
    d = np.stack([x + 1.45, .8 * y], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; k = .011 * smooth(-1.70, -1.88, x) * smooth(.608, .620, z) * smooth(.76, .65, z); Q[..., :2] -= d * k[..., None]
    return Q
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q)     # bends a line out of the way where the crease has ended
    X = lambda p: p[:, 0]; Z = lambda p: p[:, 2]; Y = lambda p: np.abs(p[:, 1])
    out += [lambda p, u, d=d: Z(p) - sill(X(p)) - d + away(np.abs(X(p)) - .80) for d in (-.030, 0, .030)]
    out += [lambda p, u, d=d: Z(p) - LEVEL + d + away(X(p) - 1.50) + away(-1.90 - X(p)) for d in (-.004, .004, .012)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    out += [lambda p, u, d=d: Y(p) - ridge(X(p)) - d + 2 * away(.90 - X(p)) + away(X(p) - 2.12) for d in (-.018, 0, .018)]
    return out + [lambda p, u, d=d: Z(p) - d + away(X(p) + 1.72) for d in (.608, .614, .620)]
SKIN = Skin(CTRL, swell, creases())

# ---- Outlines ----
xz, yz, xy = (lambda p: p[:, [0, 2]]), (lambda p: np.c_[np.abs(p[:, 1]), p[:, 2]]), (lambda p: np.c_[p[:, 0], np.abs(p[:, 1])]); big = 9.; when = lambda c, d: np.where(c, d, big); lz = lambda p, u: np.c_[way(u), p[:, 2]]; bz = lambda p, u: np.c_[back(u), p[:, 2]]
# Lamps in two steps: a long thin leaf above that ends at the horizon, one clear drop below and further in
SLIM = [(.395, .606), (.70, .630), (.98, .678), (1.200, .736), (1.180, .741), (.98, .714), (.70, .664), (.395, .632)]; DEEP = [(.335, .484), (.322, .528), (.345, .550), (.640, .588), (.720, .588), (.655, .528), (.560, .492)]
MOUTH = [(-.40, .446), (.290, .446), (.350, .418), (.560, .272), (.535, .224), (-.40, .224)]; DUCT = [(.700, .256), (.850, .276), (.905, .350), (.930, .500), (.880, .492), (.725, .330)]
f_slim = lambda p, u: when(p[:, 0] > 1.2, poly_sdf(lz(p, u), SLIM, .008)); f_deep = lambda p, u: when(p[:, 0] > 1.6, poly_sdf(lz(p, u), DEEP, .016)); f_mouth = lambda p, u: when(p[:, 0] > 1.7, poly_sdf(lz(p, u), MOUTH, .016)); f_duct = lambda p, u: when(p[:, 0] > 1.5, poly_sdf(lz(p, u), DUCT, .014))
OUTLET = [(1.640, .172), (1.560, .230), (1.250, .330), (1.200, .310), (1.230, .262)]; f_outlet = lambda p, u: when((p[:, 2] > .60) & (p[:, 0] > 1), poly_sdf(xy(p), OUTLET, .016))
def f_gill(p, u):
    """Behind the front wheel the arch stands open: one tall slot that follows the wheel."""
    cx, cz, R = ARCH[0]; r = np.hypot(p[:, 0] - cx, p[:, 2] - cz); x = p[:, 0]; z = p[:, 2]; mid = R + .088 + .35 * (z - .44) ** 2; return when((p[:, 1] > .5) & (x > .5) & (x < cx), np.maximum(np.abs(r - mid) - .024 * np.clip(1.15 - ((z - .485) / .20) ** 2 * .75, .2, 1), np.abs(z - .485) - .160))
GF = [(.480, .876), (-.545, .905), (-.590, 1.186), (-.190, 1.187), (-.020, 1.142), (.165, 1.052), (.350, .950)]; GR = [(-.590, .906), (-1.330, .958), (-1.255, 1.000), (-1.080, 1.095), (-.915, 1.158), (-.635, 1.184)]
f_gF = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), GF, .020)); f_gR = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), GR, .020))
WIND = [(-.9, .908), (.640, .878), (.612, .940), (.548, 1.095), (.475, 1.205), (.30, 1.226), (-.9, 1.234)]; f_wind = lambda p, u: when((p[:, 0] > 0) & (u[:, 1] > 16.2), poly_sdf(yz(p), WIND, .024))
REARW = [(-.9, 1.003), (.500, .997), (.470, 1.060), (.400, 1.174), (-.9, 1.182)]; f_rear = lambda p, u: when((p[:, 0] < -1.05) & (u[:, 1] > 16.2), poly_sdf(yz(p), REARW, .030))
TAIL = [(.200, .848), (.70, .840), (1.02, .854), (1.260, .882), (1.02, .894), (.70, .902), (.200, .906)]; f_tail = lambda p, u: when(p[:, 0] < -1.4, poly_sdf(bz(p, u), TAIL, .008))
VAL = [(-.4, .10), (.720, .10), (.690, .330), (.610, .405), (-.4, .428)]; f_val = lambda p, u: when(p[:, 0] < -1.6, poly_sdf(bz(p, u), VAL, .024)); PLATE = [(-.4, .650), (.262, .650), (.284, .785), (-.4, .785)]; f_plate = lambda p, u: when(p[:, 0] < -1.7, poly_sdf(bz(p, u), PLATE, .014)); VENTR = [(.86, .33), (1.00, .36), (1.04, .55), (.985, .56), (.90, .47)]; f_ventr = lambda p, u: when(p[:, 0] < -1.5, poly_sdf(bz(p, u), VENTR, .018))
DOOR = [(.545, .342), (.575, .600), (.560, .790), (.520, .866), (.375, .955), (.180, 1.068), (.000, 1.158), (-.165, 1.206), (-.612, 1.206), (-.640, 1.000), (-.655, .760), (-.625, .342)]
f_door = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), DOOR, .035))
f_bonnet = lambda p, u: when((p[:, 0] > .55) & (p[:, 2] > .56), np.maximum(np.maximum((9.6 - u[:, 1]) * .042, np.abs(p[:, 1]) - np.interp(p[:, 0], [.8, 1.3, 1.6, 1.80, 1.95], [.668, .690, .655, .56, .40])), (u[:, 1] - 14.4) * .10))
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u: np.where((p[:, 1] > .66) & (p[:, 2] < .82), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
f_bumpF = lambda p, u: np.where((p[:, 0] > 1.3) & (p[:, 2] < .80), np.maximum(1.600 + .55 * (p[:, 2] - .60) - p[:, 0], u[:, 1] - 7.6), big); f_bumpR = lambda p, u: np.where((p[:, 0] < -1.4) & (p[:, 2] < .74), p[:, 2] - .614 - .03 * smooth(-1.9, -1.5, p[:, 0]), big)
# Rear hatch: glass and lid come up as one
f_hatch = lambda p, u: when((p[:, 0] < -1.10) & (p[:, 2] > .6), np.maximum(np.maximum(.632 - p[:, 2], p[:, 0] + 1.128), np.where(u[:, 1] < 10.8, back(u) - np.interp(p[:, 2], [.62, .84, .91, .96], [.585, .585, .640, .660]), np.abs(p[:, 1]) - np.interp(p[:, 0], [-2.08, -1.95, -1.70, -1.30, -1.10], [.585, .625, .610, .530, .470]))))
f_cowl = lambda p, u: when((u[:, 1] > 13.5) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.6, 14.5 - u[:, 1]) * .05, (u[:, 0] - 7.3) * .09)); f_lip = lambda p, u: np.where(p[:, 0] > 1.60, p[:, 2] - (.204 - .006 * smooth(1.9, 1.6, p[:, 0])), big)
f_fuel = lambda p, u: when(p[:, 1] < -.5, np.hypot(p[:, 0] + 1.590, p[:, 2] - .835) - .062)
line = lambda f, w=.0026: (lambda p, u: np.abs(f(p, u)) - w)
PAINTED = {'a0': (f_arch(0), None), 'a1': (f_arch(1), None), 'deep': (f_deep, 'glassy'), 'mouth': (f_mouth, 'black_plastic'), 'duct': (f_duct, 'black_plastic'), 'slim': (f_slim, 'glassy'), 'outlet': (f_outlet, 'black_plastic'), 'gill': (f_gill, 'black_plastic'), 'gf': (f_gF, 'glassy'), 'gr': (f_gR, 'glassy'), 'wind': (f_wind, 'glassy'), 'rear': (f_rear, 'glassy'), 'tail': (f_tail, 'emit_brake'), 'val': (f_val, 'black_plastic'), 'plate': (f_plate, 'white'), 'ventr': (f_ventr, 'black_plastic'),
    'l1': (line(f_door), 'black_plastic'), 'l3': (line(f_bonnet), 'black_plastic'), 'l4': (line(f_bumpF), 'black_plastic'), 'l5': (line(f_bumpR), 'black_plastic'), 'l6': (line(f_hatch), 'black_plastic')}
# ---- For livery and crew: free places of the atlas in pixels, colours of this car ----
ATLAS = {'L': (20, 10, 1040, 360), 'R': (2680, 992, 1040, 360), 'tagL': (3200, 3600, 440, 90), 'tagR': (3200, 3700, 440, 90), 'page': (3200, 3800, 250, 170)}
MATERIALS = {'rim_white': {'color': [.62, .62, .60], 'roughness': .40, 'metalness': .10}, 'suit': {'color': [.27, .018, .022], 'roughness': .94, 'metalness': 0}, 'seat_grey': {'color': [.115, .120, .128], 'roughness': .97, 'metalness': 0}}
STEERING = {'at': [.37, .792, .326], 'tilt': .34}
VIEWS = {'doorin': ((-.267, .37, 1.058), (.45, .80, .70), 42), 'foot': ((-.267, .37, 1.058), (.45, -.35, .56), 42), 'head': ((-.267, .37, 1.058), (.07, .10, 1.215), 40), 'headR': ((-.267, .37, 1.058), (.03, -.42, 1.205), 40), 'pillar': ((-.267, .37, 1.058), (.10, .50, 1.13), 40), 'eyes3': ((-.265, .37, 1.058), (1.35, .27, .823), 17), 'dials3': ((-.28, .37, 1.01), (.38, .30, .80), 32), 'mate3': ((-.265, .37, 1.058), (.05, -.60, .83), 21), 'tail3': ((-3.9, 1.9, 1.75), (-1.4, .2, .85), 45), 'over': ((-3.8, .3, 2.4), (-1.3, 0, .9), 45), 'over2': ((3.6, .5, 2.3), (1.1, 0, .7), 45)}
