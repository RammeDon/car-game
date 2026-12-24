"""Number 38, Harlan Copperhead, around 1995: the short round one, a coupe with a notch behind the roof, one scoop in the bonnet, one in each flank and a
tail that turns up: the whole outer skin of the left half as one smooth sheet."""
import math, os, sys
sys.path[:0] = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'harlan')]
import numpy as np
from skin import Skin, foot, head, net, plan, smax
from carlib import poly_sdf, smooth

WB, RW, TF, TR, TYRE = 1.285, .320, 1.53, 1.55, .236     # half wheelbase, tyre radius, tracks, width of the tyre
ARCH = ((WB, .352, .402), (-WB, .350, .386)); FACE = (.914, .930)     # wheel openings: x, height of the centre, radius; outside of the wide arches
PLAN = plan(([-2.183, -1.315, 0, 1.315, 2.172], [-2.390, -1.285, 0, 1.285, 2.262]), ([-2.39, -2.0, -1.285, -.6, 0, .6, 1.285, 1.8, 2.262], [1.04, 1.050, 1.064, 1.028, 1.014, 1.018, 1.036, 1.030, .98]))
SIDE = [(.195, .150), (.205, .050), (.26, .020), (.37, .008), (.49, .002), (.60, .000), (.70, .005), (.775, .017), (.835, .037), (.880, .066), (.905, .106)]
FRONT = [(.195, .16), (.205, .050), (.250, .012), (.33, .000), (.42, .000), (.505, .004), (.580, .014), (.640, .036), (.688, .078), (.722, .150), (.746, .245)]
REAR = [(.290, .150), (.302, .050), (.36, .012), (.45, .000), (.53, .001), (.610, .010), (.675, .022), (.77, .032), (.88, .040), (.982, .036), (1.028, .044)]
SHOULDER = ([-2.39, -2.0, -1.6, -1.285, -.9, -.5, 0, .6, 1.0, 1.285, 1.55, 1.80, 2.1], [1.030, 1.036, 1.030, 1.016, .984, .956, .934, .918, .906, .888, .856, .808, .758])
K = len(PLAN)
FOOT = foot(([-1.657, -1.358, -.484, .049, .525, .865], [-1.600, -1.290, -.470, .030, .470, .800]), ([-1.6, -1.29, -.5, .4, .8], [.96, .995, 1.004, 1.010, 1.01]), ([-1.6, -1.29, -1.0, -.5, 0, .4, .58, .8], [1.060, 1.022, .992, .960, .938, .926, .930, .952]))
HEAD = head(([-1.182, -1.073, -.483, -.121, .090], [-1.080, -.975, -.450, -.140, .060]), ([-1.08, -.5, .06], [.97, .97, .97]), ([-1.08, -.9, -.5, -.14, .06], [1.304, 1.314, 1.318, 1.316, 1.308]))
ROOF = ([-1.080, -.92, -.70, -.44, -.27, -.10, .06], [1.266, 1.301, 1.330, 1.347, 1.348, 1.335, 1.308])
CTRL = net(PLAN, SIDE, FRONT, REAR, SHOULDER, FOOT, HEAD, ROOF, ([0, 4, 8, 12, 16, 20, 25, 30], [-.10, -.13, -.24, -.40, -.56, -.72, -.84, -.89]), ([0, 7, 9, 19, 22, 24, 26, 30], [.010, .010, .008, .009, .024, .028, .018, .012]),
           ([2, 3, 4, 5, 6, 7.5], [1, .94, .73, .44, .17, 0]), ([22, 23, 24, 25, 26, 27, 28], [0, .06, .22, .50, .80, .95, 1]), ([0, 4, 8, 22, 26, 30], [.34, .32, .24, .15, .12, .10]), ([0, 6, 10, 20, 25, 30], [.018, .024, .034, .032, .020, .014]), ([0, 5, 9, 20, 24, 30], [1.8, 2.0, 2.2, 2.2, 2.0, 1.8]), .905)
V_FOOT = 16; LP = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PLAN, axis=0), axis=1))]; LEN = LP[-1]
way = lambda u: np.interp(u[:, 0], np.arange(K), LP); back = lambda u: LEN - way(u)     # way round the car from the middle of the nose, or from the middle of the tail

# ---- What is pressed into the sheet ----
ridge = lambda x: .250 + (2.10 - x) * .060                    # half width of the raised middle of the bonnet
crease = lambda x: .772 - .012 * x                            # the line that runs from the front wheel into the scoop of the flank
sill = lambda x: .328 - .014 * x
def blister(i, x, z):
    """One wide arch without an edge: the sheet swells out of the door, over the wheel and back in; behind it climbs higher and becomes the hip."""
    cx, cz, R = ARCH[i]; dx, dz = x - cx, z - cz; r = np.hypot(dx, dz) + 1e-9; c = (np.clip(dx * np.sign(cx), 0, None) / r) ** 2; b = (np.clip(-dx * np.sign(cx), 0, None) / r) ** 2; t = r - R - .032 - .030 * c; drop = .5 * (t + np.sqrt(t * t + .034 ** 2)); a = np.clip(1 - b - c, 0, 1); return FACE[i] + .013 - drop * ((.74, .50)[i] * a + .32 * b + .27 * c) - drop ** 2 * ((1.2, .8)[i] * a + .9 * b + 1.2 * c), .045 + .030 * (b + c), dx, t
def swell(P):
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.52, .68, ay)
    under = crease(x) - z; Y -= out * .026 * smooth(-.006, .024, under) * smooth(.30, .04, under) * smooth(.98, .60, x) * smooth(-1.05, -.80, x)     # a hollow in the flank under the line, deepest in front of the scoop
    Y += out * smooth(-.90, -.70, x) * smooth(.90, .70, x) * smooth(.026, -.026, z - sill(x)) * .044     # skirt between the wheels
    for i in (0, 1): plate, k, dx, _ = blister(i, x, z); Y = np.where(np.abs(dx) < .95, smax(Y, plate, k), Y) * out + Y * (1 - out)
    Q[..., 1] = sg * Y; hump = lambda a, c, w: np.exp(-((a - c) / w) ** 2)
    e = ridge(x); on = smooth(.86, 1.04, x) * smooth(2.18, 2.02, x) * (z > .64); Q[..., 2] += on * .018 * smooth(e + .034, e - .034, ay)     # raised middle of the bonnet
    Q[..., 2] += smooth(.68, .86, z) * .020 * smooth(.86, 1.20, x) * smooth(2.0, 1.50, x) * hump(ay, .700, .110) + smooth(.82, 1.0, z) * .044 * hump(x, -1.36, .46) * hump(ay, .790, .105)     # a peak over each front wheel, muscle over each rear one
    Q[..., 2] += .030 * smooth(-2.06, -2.34, x) * (z > .95) * smooth(.92, .70, ay)     # upturned edge of the tail
    d = np.stack([x + 1.60, .8 * y], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; k = .012 * smooth(-1.84, -2.02, x) * smooth(.650, .662, z) * smooth(.80, .70, z); Q[..., :2] -= d * k[..., None]     # step over the rear bumper
    return Q
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q); X = lambda p: p[:, 0]; Z = lambda p: p[:, 2]; Y = lambda p: np.abs(p[:, 1])     # away bends a line out of the way where the crease has ended
    out += [lambda p, u, d=d: Z(p) - sill(X(p)) - d + away(np.abs(X(p)) - .79) for d in (-.026, 0, .026)]
    out += [lambda p, u, d=d: Z(p) - crease(X(p)) + d + away(X(p) - .92) + away(-1.0 - X(p)) for d in (-.006, .009, .024)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    out += [lambda p, u, d=d: Y(p) - ridge(X(p)) - d + 2 * away(.90 - X(p)) + away(X(p) - 2.15) for d in (-.034, 0, .034)]
    return out + [lambda p, u, d=d: Z(p) - d + away(X(p) + 1.86) for d in (.650, .656, .662)]
SKIN = Skin(CTRL, swell, creases())

# ---- Outlines ----
xz, yz, xy = (lambda p: p[:, [0, 2]]), (lambda p: np.c_[np.abs(p[:, 1]), p[:, 2]]), (lambda p: np.c_[p[:, 0], np.abs(p[:, 1])]); big = 9.; when = lambda c, d: np.where(c, d, big); lz = lambda p, u: np.c_[way(u), p[:, 2]]; bz = lambda p, u: np.c_[back(u), p[:, 2]]
BAND = [(-.40, .674), (.30, .674), (.62, .688), (.90, .722), (1.040, .752), (1.050, .700), (.94, .610), (.76, .556), (.50, .536), (-.40, .530)]; f_band = lambda p, u: when(p[:, 0] > 1.4, poly_sdf(lz(p, u), BAND, .026))
MOUTH = [(-.40, .438), (.460, .438), (.520, .390), (.440, .270), (-.40, .270)]; f_mouth = lambda p, u: when(p[:, 0] > 1.6, poly_sdf(lz(p, u), MOUTH, .030)); DUCT = [(.640, .290), (.630, .420), (.760, .446), (.850, .430), (.830, .310)]; f_duct = lambda p, u: when(p[:, 0] > 1.5, poly_sdf(lz(p, u), DUCT, .034))
GF = [(.385, .944), (-.540, .980), (-.585, 1.060), (-.550, 1.200), (-.470, 1.256), (-.230, 1.262), (-.120, 1.238), (.070, 1.136), (.250, 1.022)]; GR = [(-.620, .988), (-1.100, 1.018), (-1.045, 1.096), (-.940, 1.178), (-.800, 1.226), (-.600, 1.240), (-.592, 1.200), (-.632, 1.070)]
f_gF = lambda p, u: when((p[:, 1] > .42) & (u[:, 1] > 16.2), poly_sdf(xz(p), GF, .026)); f_gR = lambda p, u: when((p[:, 1] > .42) & (u[:, 1] > 16.2), poly_sdf(xz(p), GR, .022))
WIND = [(-.9, .968), (.672, .946), (.642, 1.000), (.570, 1.150), (.488, 1.268), (.30, 1.288), (-.9, 1.296)]; f_wind = lambda p, u: when((p[:, 0] > -.05) & (u[:, 1] > 16.2), poly_sdf(yz(p), WIND, .026))
REARW = [(-.9, 1.080), (.520, 1.074), (.500, 1.120), (.420, 1.238), (-.9, 1.248)]; f_rear = lambda p, u: when((p[:, 0] < -.98) & (u[:, 1] > 16.2), poly_sdf(yz(p), REARW, .032))
TAIL = [(.330, .776), (.830, .776), (.985, .820), (.980, .912), (.830, .950), (.330, .950)]; f_tail = lambda p, u: when(p[:, 0] < -1.6, poly_sdf(bz(p, u), TAIL, .022))
VAL = [(-.4, .10), (.840, .10), (.810, .345), (.700, .410), (-.4, .422)]; f_val = lambda p, u: when(p[:, 0] < -1.7, poly_sdf(bz(p, u), VAL, .026))
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u: np.where((p[:, 1] > .66) & (p[:, 2] < .82), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
DOOR = [(.650, .340), (.680, .600), (.664, .820), (.590, .922), (.420, .980), (.220, 1.090), (.010, 1.210), (-.090, 1.276), (-.500, 1.276), (-.590, 1.210), (-.622, 1.060), (-.632, .820), (-.605, .340)]; f_door = lambda p, u: when(p[:, 1] > .42, poly_sdf(xz(p), DOOR, .035))
f_bonnet = lambda p, u: when((p[:, 0] > .55) & (p[:, 2] > .60), np.maximum(np.maximum((9.5 - u[:, 1]) * .042, np.abs(p[:, 1]) - np.interp(p[:, 0], [.8, 1.3, 1.6, 1.85, 2.05], [.668, .650, .610, .54, .43])), (u[:, 1] - 14.4) * .10))
f_bumpF = lambda p, u: np.where((p[:, 0] > 1.3) & (p[:, 2] < .82), np.maximum(1.700 + .45 * (p[:, 2] - .60) - p[:, 0], u[:, 1] - 7.3), big); f_bumpR = lambda p, u: np.where((p[:, 0] < -1.4) & (p[:, 2] < .75), p[:, 2] - .656 - .02 * smooth(-2.05, -1.7, p[:, 0]), big)
f_boot = lambda p, u: when((p[:, 0] < -1.4) & (p[:, 2] > .66), np.maximum(np.maximum(.690 - p[:, 2], (u[:, 1] - 14.6) * .10), np.where(p[:, 2] < .985, back(u) - .290, np.abs(p[:, 1]) - np.interp(p[:, 0], [-2.38, -2.32, -2.2, -1.5], [.290, .560, .620, .610]))))
f_cowl = lambda p, u: when((u[:, 1] > 13.5) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.6, 14.5 - u[:, 1]) * .05, (u[:, 0] - 7.3) * .09)); f_lip = lambda p, u: np.where(p[:, 0] > 1.58, p[:, 2] - (.232 - .006 * smooth(1.85, 1.58, p[:, 0])), big)
f_fuel = lambda p, u: when(p[:, 1] < -.5, np.hypot(p[:, 0] + 1.640, p[:, 2] - .896) - .060)
line = lambda f, w=.0026: (lambda p, u: np.abs(f(p, u)) - w)
PAINTED = {'a0': (f_arch(0), None), 'a1': (f_arch(1), None), 'band': (f_band, 'black_gloss'), 'mouth': (f_mouth, 'black_plastic'), 'duct': (f_duct, 'black_plastic'), 'gf': (f_gF, 'black_gloss'), 'gr': (f_gR, 'black_gloss'), 'wind': (f_wind, 'black_gloss'), 'rear': (f_rear, 'black_gloss'), 'tail': (f_tail, 'emit_brake'), 'val': (f_val, 'black_plastic'),
    'l1': (line(f_door), 'black_plastic'), 'l3': (line(f_bonnet), 'black_plastic'), 'l4': (line(f_bumpF), 'black_plastic'), 'l5': (line(f_bumpR), 'black_plastic'), 'l6': (line(f_boot), 'black_plastic')}
# ---- For livery and crew: free places of the atlas in pixels, colours of this car ----
ATLAS = {'L': (16, 3704, 1040, 380), 'R': (1070, 3704, 1040, 380), 'tagL': (2130, 3704, 440, 90), 'tagR': (2130, 3804, 440, 90), 'page': (2130, 3904, 250, 170)}
MATERIALS = {'mark_white': {'color': [.60, .60, .58], 'roughness': .72, 'metalness': 0}, 'rim_cream': {'color': [.56, .50, .38], 'roughness': .42, 'metalness': .10}, 'suit': {'color': [.190, .062, .020], 'roughness': .94, 'metalness': 0}, 'seat_rust': {'color': [.165, .055, .020], 'roughness': .95, 'metalness': 0}, 'trim_cream': {'color': [.330, .285, .205], 'roughness': .80, 'metalness': 0}}
STEERING = {'at': [.37, .856, .330], 'tilt': .36}
E_ = (-.258, .37, 1.130)
VIEWS = {'eye': (E_, (1.35, .26, .880), 17), 'doorin': (E_, (.45, .80, .75), 24), 'head': (E_, (.07, .10, 1.295), 24), 'headR': (E_, (.05, -.42, 1.285), 24), 'dial': ((-.28, .37, 1.07), (.40, .14, .87), 28), 'wide': ((-.75, 0, 1.17), (.45, 0, .85), 20), 'scoopv': ((.45, 2.0, .95), (-.80, .85, .66), 60)}
