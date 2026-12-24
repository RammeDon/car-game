"""Number 12, Oroshi Nowaki, a compact four-door saloon with wide arches: the whole outer skin of the left half as one smooth sheet."""
import math, os, sys
sys.path[:0] = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'oroshi')]
import numpy as np
from skin import Skin, net, smax
from carlib import smooth

WB, RW, TF, TR = 1.315, .322, 1.55, 1.55     # half wheelbase, tyre radius, tracks
ARCH = ((WB, .352, .398), (-WB, .350, .382)); FACE = .893     # wheel openings: x, height of the centre, radius; outside of the wide arches
PLAN = np.array([(2.172, 0), (2.166, .18), (2.144, .355), (2.096, .520), (2.008, .652), (1.882, .738), (1.740, .786), (1.585, .809), (1.440, .819), (1.315, .823), (1.15, .826), (.97, .828), (.78, .829), (.55, .830), (.30, .831), (.02, .832), (-.26, .833), (-.52, .834), (-.77, .834), (-.98, .834), (-1.16, .833), (-1.315, .831), (-1.47, .827), (-1.63, .818), (-1.79, .800), (-1.935, .762), (-2.050, .685), (-2.122, .560), (-2.160, .38), (-2.178, .19), (-2.183, 0)])
SIDE = [(.195, .150), (.205, .050), (.26, .020), (.37, .008), (.49, .002), (.60, .000), (.70, .004), (.775, .014), (.835, .030), (.880, .054), (.905, .090)]
FRONT = [(.190, .16), (.200, .045), (.245, .008), (.33, .000), (.42, .002), (.500, .006), (.560, .012), (.610, .022), (.652, .046), (.688, .105), (.715, .190)]
REAR = [(.300, .150), (.312, .050), (.37, .012), (.46, .000), (.54, .002), (.605, .014), (.665, .030), (.76, .042), (.87, .050), (.980, .050), (1.030, .040)]
SHOULDER = ([-2.1, -1.8, -1.5, -1.0, -.5, 0, .6, 1.0, 1.315, 1.5, 1.75, 2.0], [1.022, 1.012, .990, .957, .931, .909, .887, .864, .832, .805, .764, .716])
FOOT = np.array([(0.865, 0, 0.938), (0.8618, 0.12, 0.937), (0.8501, 0.25, 0.934), (0.8288, 0.38, 0.929), (0.7906, 0.5, 0.921), (0.7267, 0.605, 0.911), (0.6364, 0.68, 0.9), (0.5247, 0.72, 0.894), (0.4077, 0.735, 0.893), (0.2914, 0.742, 0.895), (0.173, 0.745, 0.898), (0.0494, 0.747, 0.902), (-0.0794, 0.748, 0.907), (-0.2141, 0.748, 0.912), (-0.349, 0.748, 0.918), (-0.4839, 0.747, 0.924), (-0.6188, 0.746, 0.931), (-0.7536, 0.744, 0.938), (-0.8885, 0.741, 0.946), (-1.02, 0.737, 0.955), (-1.141, 0.731, 0.964), (-1.252, 0.721, 0.974), (-1.358, 0.703, 0.985), (-1.459, 0.669, 0.996), (-1.538, 0.607, 1.007), (-1.591, 0.52, 1.016), (-1.622, 0.42, 1.023), (-1.64, 0.315, 1.028), (-1.651, 0.21, 1.032), (-1.656, 0.105, 1.034), (-1.657, 0, 1.035)])
HEAD = np.array([(0.09, 0, 1.358), (0.0889, 0.1, 1.357), (0.0835, 0.205, 1.355), (0.0705, 0.305, 1.351), (0.0445, 0.395, 1.344), (0.0012, 0.465, 1.335), (-0.0562, 0.515, 1.325), (-0.1212, 0.545, 1.318), (-0.1917, 0.56, 1.315), (-0.2621, 0.568, 1.315), (-0.3323, 0.573, 1.316), (-0.4075, 0.577, 1.317), (-0.4828, 0.579, 1.318), (-0.558, 0.58, 1.317), (-0.6332, 0.579, 1.315), (-0.7085, 0.577, 1.312), (-0.7836, 0.574, 1.308), (-0.8532, 0.569, 1.304), (-0.9174, 0.562, 1.299), (-0.9764, 0.552, 1.295), (-1.03, 0.538, 1.291), (-1.073, 0.517, 1.289), (-1.107, 0.487, 1.29), (-1.132, 0.445, 1.293), (-1.15, 0.39, 1.299), (-1.163, 0.325, 1.305), (-1.171, 0.255, 1.311), (-1.177, 0.19, 1.315), (-1.18, 0.125, 1.318), (-1.181, 0.062, 1.32), (-1.182, 0, 1.32)])
ROOF = ([-1.182, -1.0, -.78, -.5, -.3, -.1, .09], [1.320, 1.359, 1.390, 1.408, 1.410, 1.397, 1.358]); K = len(PLAN)
CTRL = net(PLAN, SIDE, FRONT, REAR, SHOULDER, FOOT, HEAD, ROOF, ([0, 4, 8, 12, 16, 20, 25, 30], [-.10, -.14, -.26, -.42, -.61, -.79, -.92, -.98]), ([0, 7, 9, 19, 22, 24, 26, 30], [.010, .010, .008, .009, .026, .030, .018, .012]),
           ([2, 3, 4, 5, 6, 7.5], [1, .94, .72, .42, .16, 0]), ([22, 23, 24, 25, 26, 27, 28], [0, .06, .22, .50, .80, .95, 1]), ([0, 4, 8, 22, 26, 30], [.34, .32, .22, .15, .10, .08]), ([0, 6, 10, 20, 25, 30], [.016, .022, .030, .030, .020, .014]), ([0, 5, 9, 20, 24, 30], [1.8, 2.0, 2.2, 2.2, 2.0, 1.8]), .905)
V_FOOT = 16; LP = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PLAN, axis=0), axis=1))]; LEN = LP[-1]
way = lambda u: np.interp(u[:, 0], np.arange(K), LP); back = lambda u: LEN - way(u)     # way round the car from the middle of the nose, or from the middle of the tail

# ---- What is pressed into the sheet ----
ridge = lambda x: .080 + (2.08 - x) * .385                    # half width of the raised middle of the bonnet: a wedge that runs out at the badge
crease = lambda x: .772 + (1.60 - x) * .0445                  # shoulder line from lamp to lamp
sill = lambda x: .338 - .022 * x
def blister(i, x, z):
    """Outer face of one wide arch: how far out it stands, how softly it meets the body, distance along the car, distance over its edge."""
    cx, cz, R = ARCH[i]; dx, dz = x - cx, z - cz; r = np.hypot(dx, dz) + 1e-9; c = (np.clip(dx * np.sign(cx), 0, None) / r) ** 2; t = r - R - .052 - .030 * c; drop = .5 * (t + np.sqrt(t * t + .007 ** 2)); return FACE - drop * (.80 * (1 - c) + .42 * c) - drop ** 2 * 1.6 * c, .012 + .050 * c, dx, t
def swell(P):
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.50, .66, ay)
    # Shoulder line: the side falls in under it
    under = crease(x) - z; Y -= out * .015 * smooth(-.006, .016, under) * smooth(.46, .06, under) * smooth(1.72, 1.45, x) * smooth(-2.02, -1.80, x)
    # Sill box between the wheels
    Y += out * smooth(-.93, -.80, x) * smooth(.93, .80, x) * smooth(.018, -.018, z - sill(x)) * .036
    # A second line rises from the front wheel to the rear one; under it the door falls away again
    low = .455 - .075 * x - z; Y -= out * .010 * smooth(-.005, .014, low) * smooth(.16, .02, low) * smooth(.88, .70, x) * smooth(-.95, -.80, x)
    for i in (0, 1): plate, k, dx, _ = blister(i, x, z); Y = np.where(np.abs(dx) < .85, smax(Y, plate, k), Y) * out + Y * (1 - out)
    Q[..., 1] = sg * Y
    # Bonnet: raised wedge with a fold along its middle, like the ridge of a mountain
    e = ridge(x); on = smooth(.905, 1.05, x) * smooth(2.165, 2.10, x) * (z > .60); a = np.sqrt(ay * ay + .008 ** 2) - .008; Q[..., 2] += on * (.015 * smooth(e + .014, e - .014, ay) + .034 * np.clip(1 - a / e, 0, 1) * smooth(2.12, 1.75, x) ** .5)
    # The same wedge, smaller, on the boot lid, and a step where the rear bumper begins
    e = .075 + (x + 2.16) * .70; on = smooth(-1.66, -1.78, x) * (z > .99); Q[..., 2] += on * (.009 * smooth(e + .012, e - .012, ay) + .016 * np.clip(1 - a / np.maximum(e, .02), 0, 1))
    d = np.stack([x + 1.45, .8 * y], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; k = .012 * smooth(-1.62, -1.80, x) * smooth(.648, .662, z) * smooth(.80, .69, z); Q[..., :2] -= d * k[..., None]
    return Q
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q)     # bends a line out of the way where the crease has ended
    for i in (0, 1):
        out += [lambda p, u, i=i, d=d: blister(i, p[:, 0], p[:, 2])[3] - d for d in (-.007, .0, .007)]
        def g(p, u, d, i=i): q = SKIN.spline(u[:, 0], u[:, 1]); pl, k, dx, t = blister(i, q[:, 0], q[:, 2]); return pl - q[:, 1] - d * k
        out += [lambda p, u, g=g, d=d: g(p, u, d) for d in (-1, 0, 1)]
    X = lambda p: p[:, 0]; Z = lambda p: p[:, 2]; Y = lambda p: np.abs(p[:, 1])
    out += [lambda p, u, d=d: Z(p) - sill(X(p)) - d + away(np.abs(X(p)) - .86) for d in (-.018, 0, .018)]
    out += [lambda p, u, d=d: Z(p) - crease(X(p)) + d + away(X(p) - 1.66) + away(-1.96 - X(p)) for d in (-.006, .005, .016)]
    out += [lambda p, u, d=d: Z(p) - .455 + .075 * X(p) + d + away(X(p) - .84) + away(-.92 - X(p)) for d in (-.005, .0045, .014)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    out += [lambda p, u, d=d: Y(p) - ridge(X(p)) - d + 2 * away(.92 - X(p)) + away(X(p) - 2.15) for d in (-.014, 0, .014)]
    out += [lambda p, u, d=d: Y(p) - .075 - (X(p) + 2.16) * .70 - d + 2 * away(X(p) + 1.67) for d in (-.012, 0, .012)]
    return out + [lambda p, u, d=d: Z(p) - d + away(X(p) + 1.64) for d in (.648, .655, .662)]
SKIN = Skin(CTRL, swell, creases())

# ---- Outlines ----
from carlib import poly_sdf
xz, yz, xy = (lambda p: p[:, [0, 2]]), (lambda p: np.c_[np.abs(p[:, 1]), p[:, 2]]), (lambda p: np.c_[p[:, 0], np.abs(p[:, 1])]); big = 9.; when = lambda c, d: np.where(c, d, big); lz = lambda p, u: np.c_[way(u), p[:, 2]]; bz = lambda p, u: np.c_[back(u), p[:, 2]]
SLIM = [(.350, .644), (.68, .660), (.98, .707), (1.215, .771), (1.200, .776), (.98, .748), (.68, .699), (.350, .678)]; SLOT = [(.085, .622), (.325, .641), (.325, .663), (.085, .640)]
BAND = [(-.40, .570), (.09, .570), (.33, .584), (.630, .616), (.662, .566), (.596, .474), (.420, .456), (.348, .250), (-.40, .250)]; DEEP = [(.398, .488), (.388, .575), (.612, .600), (.638, .566), (.582, .488)]; MOUTH = [(-.40, .558), (.09, .558), (.362, .574), (.376, .480), (.334, .262), (-.40, .262)]; DUCT = [(.52, .262), (.76, .285), (.80, .405), (.70, .432), (.555, .400)]
f_slim = lambda p, u: when(p[:, 0] > 1.3, poly_sdf(lz(p, u), SLIM, .006)); f_slot = lambda p, u: when(p[:, 0] > 1.8, poly_sdf(lz(p, u), SLOT, .006)); f_band = lambda p, u: when(p[:, 0] > 1.7, poly_sdf(lz(p, u), BAND, .012)); f_deep = lambda p, u: when(p[:, 0] > 1.7, poly_sdf(lz(p, u), DEEP, .012)); f_mouth = lambda p, u: when(p[:, 0] > 1.7, poly_sdf(lz(p, u), MOUTH, .012)); f_duct = lambda p, u: when(p[:, 0] > 1.6, poly_sdf(lz(p, u), DUCT, .018))
OUTLET = [(1.640, .040), (1.640, .200), (1.300, .330), (1.300, .040)]; f_outlet = lambda p, u: when((p[:, 2] > .65) & (p[:, 0] > 1), poly_sdf(xy(p), OUTLET, .012))
def f_gill(p, u):
    d = np.full(len(p), big)
    for k in range(3): x0, z0, h = .885 - .047 * k, .600 + .010 * k, .078 - .014 * k; q = (p[:, 0] - x0) - (p[:, 2] - z0) * .42; d = np.minimum(d, np.maximum(np.abs(q) - .0105, np.abs(p[:, 2] - z0) - h))
    return when((p[:, 1] > .5) & (p[:, 0] > .5), d)
GF = [(.515, .920), (-.335, .943), (-.350, 1.298), (-.085, 1.298), (.035, 1.240), (.230, 1.118), (.410, .996)]; GR = [(-.375, .944), (-1.275, 1.012), (-1.190, 1.064), (-1.010, 1.212), (-.885, 1.276), (-.390, 1.298)]
f_gF = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), GF, .016)); f_gR = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), GR, .014))
WIND = [(-.9, .948), (.665, .912), (.630, .990), (.560, 1.185), (.485, 1.328), (.30, 1.347), (-.9, 1.355)]; f_wind = lambda p, u: when((p[:, 0] > 0) & (u[:, 1] > 16.2), poly_sdf(yz(p), WIND, .02))
REARW = [(-.9, 1.062), (.565, 1.052), (.520, 1.165), (.430, 1.297), (-.9, 1.303)]; f_rear = lambda p, u: when((p[:, 0] < -1.08) & (u[:, 1] > 16.2), poly_sdf(yz(p), REARW, .03))
TAIL = [(.330, .885), (.70, .876), (1.02, .918), (1.23, .950), (1.02, .956), (.70, .962), (.355, .950)]; f_tail = lambda p, u: when(p[:, 0] < -1.5, poly_sdf(bz(p, u), TAIL, .005))
VAL = [(-.4, .10), (.640, .10), (.620, .335), (.530, .402), (-.4, .414)]; f_val = lambda p, u: when(p[:, 0] < -1.7, poly_sdf(bz(p, u), VAL, .02)); PLATE = [(-.4, .690), (.272, .690), (.300, .825), (-.4, .825)]; f_plate = lambda p, u: when(p[:, 0] < -1.7, poly_sdf(bz(p, u), PLATE, .012)); VENTR = [(.84, .47), (.99, .47), (1.03, .60), (.86, .575)]; f_ventr = lambda p, u: when(p[:, 0] < -1.6, poly_sdf(bz(p, u), VENTR, .015))
DOOR = [(.655, .354), (.683, .640), (.660, .845), (.590, .918), (.468, .980), (.225, 1.152), (.045, 1.266), (-.075, 1.320), (-.352, 1.320), (-.352, .376)]; DOORR = [(-.358, .376), (-.358, 1.320), (-.905, 1.300), (-1.025, 1.238), (-1.135, 1.110), (-1.120, .900), (-.985, .750), (-.885, .560), (-.870, .390)]
f_door = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), DOOR, .03)); f_doorr = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), DOORR, .03))
f_bonnet = lambda p, u: when((p[:, 0] > .55) & (p[:, 2] > .62), np.maximum(np.maximum((10.05 - u[:, 1]) * .042, np.abs(p[:, 1]) - np.interp(p[:, 0], [.8, 1.3, 1.7, 1.95], [.690, .718, .700, .62])), (u[:, 1] - 14.4) * .10))
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u: np.where((p[:, 1] > .42) & (p[:, 2] < .82), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
f_bumpF = lambda p, u: np.where((p[:, 0] > 1.3) & (p[:, 2] < .80), np.maximum(1.615 + .55 * (p[:, 2] - .60) - p[:, 0], u[:, 1] - 8.0), big); f_bumpR = lambda p, u: np.where((p[:, 0] < -1.4) & (p[:, 2] < .74), p[:, 2] - .655 - .03 * smooth(-1.9, -1.5, p[:, 0]), big)
f_boot = lambda p, u: when((p[:, 0] < -1.4) & (p[:, 2] > .6), np.maximum(np.maximum(.672 - p[:, 2], (u[:, 1] - 14.6) * .10), np.where(p[:, 0] < -2.02, back(u) - np.interp(p[:, 2], [.66, .87, .90, .97, 1.0], [.60, .60, .60, .66, .67]), np.abs(p[:, 1]) - .665)))
f_skirt = lambda p, u: when((np.abs(p[:, 0]) < .95) & (p[:, 1] > .5), np.maximum(p[:, 2] - sill(p[:, 0]) - .020, np.maximum(p[:, 0] - .842, -.862 - p[:, 0])))
f_cowl = lambda p, u: when((u[:, 1] > 13.5) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.6, 14.5 - u[:, 1]) * .05, (u[:, 0] - 7.3) * .09))
f_fuel = lambda p, u: when(p[:, 1] < -.5, poly_sdf(xz(p), [(-1.705, .800), (-1.572, .806), (-1.588, .918), (-1.721, .912)], .022))
line = lambda f, w=.0026: (lambda p, u: np.abs(f(p, u)) - w)
PAINTED = {'a0': (f_arch(0), None), 'a1': (f_arch(1), None), 'band': (f_band, 'black_gloss'), 'duct': (f_duct, 'black_plastic'), 'slot': (f_slot, 'black_plastic'), 'slim': (f_slim, 'glassy'), 'outlet': (f_outlet, 'black_plastic'), 'gill': (f_gill, 'black_plastic'), 'gf': (f_gF, 'glassy'), 'gr': (f_gR, 'glassy'), 'wind': (f_wind, 'glassy'), 'rear': (f_rear, 'glassy'), 'tail': (f_tail, 'emit_brake'), 'val': (f_val, 'black_plastic'), 'plate': (f_plate, 'white'), 'ventr': (f_ventr, 'black_plastic'),
    'l1': (line(f_door), 'black_plastic'), 'l2': (line(f_doorr), 'black_plastic'), 'l3': (line(f_bonnet), 'black_plastic'), 'l4': (line(f_bumpF), 'black_plastic'), 'l5': (line(f_bumpR), 'black_plastic'), 'l6': (line(f_boot), 'black_plastic')}
# ---- For livery and crew: free places of the atlas in pixels, colours of this car ----
ATLAS = {'L': (20, 10, 1080, 380), 'R': (2672, 1090, 1080, 380), 'tagL': (3300, 12, 440, 90), 'tagR': (3300, 108, 440, 90), 'page': (3780, 2620, 250, 170)}
MATERIALS = {'mark_white': {'color': [.60, .60, .58], 'roughness': .72, 'metalness': 0}, 'rim_titan': {'color': [.235, .240, .250], 'roughness': .34, 'metalness': .85}, 'suit': {'color': [.52, .52, .50], 'roughness': .94, 'metalness': 0}}
STEERING = {'at': [.37, .880, .340], 'tilt': .38}
VIEWS = {'doorin': ((-.255, .37, 1.150), (.45, .80, .78), 42), 'foot': ((-.255, .37, 1.150), (.45, -.35, .64), 42), 'head': ((-.255, .37, 1.150), (.06, .10, 1.335), 40), 'headR': ((-.255, .37, 1.150), (.02, -.42, 1.325), 40), 'pillar': ((-.255, .37, 1.150), (.10, .50, 1.27), 40)}
