"""Number 21, Causse Solitaire, the last evolution of 1986: the whole outer skin of the left half as one smooth sheet. Straight boxes over the wheels
with one hard upper edge from the lamp to the tail, a deep bib, one large intake in each flank, the engine across behind the seats."""
import math, os, sys
sys.path[:0] = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'causse')]
import numpy as np
from skin import Skin, net, smax
from carlib import poly_sdf, smooth

WB, RW, TF, TR, TYRE = 1.270, .318, 1.48, 1.48, .225     # half wheelbase, tyre radius, tracks, width of the tyre
ARCH = ((WB, .352, .402), (-WB, .352, .386)); FACE = (.880, .882)     # wheel openings: x, height of the centre, radius; outside of the boxes
PLAN = np.array([(1.948, 0), (1.944, .184), (1.931, .363), (1.898, .523), (1.828, .646), (1.727, .721), (1.597, .750), (1.467, .754), (1.353, .757), (1.254, .760), (1.108, .762), (.941, .764), (.753, .767), (.544, .769), (.314, .771), (.063, .772), (-.188, .773), (-.439, .774), (-.669, .775), (-.878, .776), (-1.066, .776), (-1.233, .775), (-1.379, .772), (-1.514, .771), (-1.638, .762), (-1.740, .726), (-1.814, .646), (-1.858, .523), (-1.879, .363), (-1.886, .184), (-1.888, 0)])
SIDE = [(.195, .110), (.205, .036), (.26, .012), (.37, .003), (.49, .000), (.60, .001), (.70, .006), (.775, .015), (.835, .029), (.880, .047), (.905, .072)]
FRONT = [(.195, .070), (.203, .024), (.250, .006), (.32, .000), (.41, .001), (.500, .006), (.565, .013), (.620, .022), (.662, .034), (.700, .056), (.724, .104)]
REAR = [(.330, .110), (.342, .036), (.39, .008), (.46, .000), (.54, .001), (.62, .006), (.70, .014), (.78, .022), (.86, .030), (.930, .040), (.968, .060)]
SHOULDER = ([-1.95, -1.65, -1.27, -.8, -.4, 0, .4, .8, 1.27, 1.52, 1.72, 1.93], [.968, .966, .958, .940, .921, .906, .894, .884, .854, .828, .797, .752])
K = len(PLAN); i_ = np.arange(K)
FOOT = np.array([(.815, 0, .896), (.811, .129, .895), (.797, .258, .893), (.771, .382, .889), (.727, .493, .884), (.664, .586, .878), (.581, .638, .874), (.487, .677, .873), (.382, .698, .875), (.270, .706, .879), (.148, .712, .883), (.026, .714, .888), (-.095, .716, .894), (-.215, .717, .900), (-.335, .718, .906), (-.455, .718, .914), (-.581, .717, .924), (-.720, .716, .932), (-.865, .714, .940), (-1.016, .710, .948), (-1.167, .702, .956), (-1.312, .691, .963), (-1.447, .668, .969), (-1.564, .634, .974), (-1.654, .593, .978), (-1.715, .521, .981), (-1.754, .429, .983), (-1.777, .321, .985), (-1.789, .214, .986), (-1.794, .107, .986), (-1.796, 0, .986)])
HEAD = np.array([(.235, 0, 1.329), (.234, .104, 1.328), (.227, .212, 1.326), (.212, .314, 1.322), (.182, .404, 1.314), (.133, .475, 1.303), (.069, .523, 1.293), (0, .548, 1.286), (-.076, .560, 1.284), (-.155, .566, 1.284), (-.232, .569, 1.285), (-.311, .571, 1.286), (-.397, .572, 1.287), (-.485, .572, 1.287), (-.571, .572, 1.286), (-.658, .571, 1.285), (-.744, .569, 1.283), (-.832, .566, 1.281), (-.918, .562, 1.278), (-1.005, .557, 1.275), (-1.091, .550, 1.273), (-1.176, .540, 1.271), (-1.256, .526, 1.270), (-1.327, .503, 1.269), (-1.385, .470, 1.268), (-1.429, .424, 1.268), (-1.460, .363, 1.270), (-1.479, .289, 1.273), (-1.491, .202, 1.276), (-1.498, .104, 1.279), (-1.500, 0, 1.281)])
ROOF = ([-1.500, -1.37, -1.12, -.74, -.30, 0, .235], [1.281, 1.312, 1.341, 1.358, 1.360, 1.351, 1.329])
CTRL = net(PLAN, SIDE, FRONT, REAR, SHOULDER, FOOT, HEAD, ROOF, ([0, 4, 8, 12, 16, 20, 25, 30], [.08, .03, -.10, -.27, -.47, -.76, -1.12, -1.30]), ([0, 7, 9, 19, 22, 24, 26, 30], [.009, .009, .008, .008, .012, .016, .014, .010]),
           ([2, 3, 4, 5, 6, 7.5], [1, .97, .84, .56, .24, 0]), ([22, 23, 24, 25, 26, 27, 28], [0, .06, .22, .50, .80, .95, 1]), ([0, 4, 8, 22, 26, 30], [.14, .14, .13, .10, .07, .05]), ([0, 6, 10, 20, 25, 30], [.012, .016, .020, .020, .012, .008]), ([0, 5, 9, 20, 24, 30], [1.8, 2.0, 2.3, 2.3, 2.0, 1.8]), .905)
V_FOOT = 16; LP = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PLAN, axis=0), axis=1))]; LEN = LP[-1]
way = lambda u: np.interp(u[:, 0], np.arange(K), LP); back = lambda u: LEN - way(u)     # way round the car from the middle of the nose, or from the middle of the tail
big = 9.; when = lambda c, d: np.where(c, d, big)

# ---- What is pressed into the sheet ----
ridge = lambda x: .300 + (1.90 - x) * .16                   # half width of the raised middle of the bonnet
sill = lambda x: .345 - .012 * x
FULL = (.106, .106); EDGE, FALL = .052, 4.0                 # how far the boxes stand out; width of their sloping upper side and how it falls towards the lamp
edge = lambda x: .792 - .030 * np.clip(x - 1.27, 0, None) * FALL * .5 - .010 * x                 # upper edge of the boxes
MOUTH_X = lambda z: -.560 + .10 * (z - .60)                 # where the rear box begins, behind the door: leaning forward at the top
END_X = lambda z: .690 + .16 * (z - .55)                    # where the front box ends, in front of the door
def boxes(x, z):
    up = smooth(edge(x) + EDGE, edge(x), z); return up * (FULL[0] * smooth(END_X(z), END_X(z) + .070, x) + FULL[1] * smooth(MOUTH_X(z), MOUTH_X(z) - .150, x))
def collar(i, x, z): cx, cz, R = ARCH[i]; r = np.hypot(x - cx, np.maximum(z - cz, 0)) - R; return .009 * smooth(.050, .036, r)     # flange round the opening of the wheel
def swell(P):
    Q = P.copy(); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ay = np.abs(y); sg = np.where(y < 0, -1., 1.); Y = ay.copy(); out = smooth(.42, .64, ay)
    add = boxes(x, z); add = add + collar(0, x, z) * (x > 0) + collar(1, x, z) * (x < 0) + (1 - add / FULL[0]) * smooth(.012, -.012, z - sill(x)) * .050 * (np.abs(x) < 1)     # with the box of the sill between the wheels
    Q[..., 1] = sg * (Y + add * out)
    Q[..., 2] += .030 * smooth(.84, 1.20, x) * smooth(1.80, 1.40, x) * smooth(.40, .62, ay) * smooth(.60, .75, z)     # humps over the front wheels, room for the travel
    e = ridge(x); on = smooth(.90, 1.01, x) * smooth(1.93, 1.80, x) * (z > .60); Q[..., 2] += on * .014 * smooth(e + .022, e - .022, ay)     # raised middle of the bonnet
    d = np.stack([x + 1.15, .8 * y], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; k = .014 * smooth(-1.50, -1.68, x) * smooth(.610, .622, z) * smooth(.80, .68, z); Q[..., :2] -= d * k[..., None]     # step over the rear bumper
    return Q
def raw(u, k=[None, None]):
    """Where a point of the sheet lay before anything was pressed into it."""
    key = (len(u), u[0, 0], u[-1, 1], u[:, 0].sum()); k[:] = [key, SKIN.spline(u[:, 0], u[:, 1])] if k[0] != key else k; return k[1]
def creases():
    """Lines where the skin turns sharply. The mesh gets edges exactly there, else the light shows steps."""
    out = []; away = lambda q: 2 * np.maximum(0, q); X, Y, Z = (lambda u: raw(u)[:, 0]), (lambda u: np.abs(raw(u)[:, 1])), (lambda u: raw(u)[:, 2])     # away bends a line out of the way where the crease has ended
    out += [lambda p, u, d=d: when(p[:, 1] > .42, Z(u) - edge(X(u)) - d + away(np.minimum(X(u) + .56, .69 - X(u)))) for d in (0, .013, .026, .039, .052)]
    out += [lambda p, u, d=d: when(p[:, 1] > .42, X(u) - MOUTH_X(Z(u)) + d + away(Z(u) - .88)) for d in (0, .038, .075, .112, .150)]
    out += [lambda p, u, d=d: when(p[:, 1] > .42, END_X(Z(u)) - X(u) + d + away(Z(u) - .88)) for d in (0, .018, .035, .052, .070)]
    out += [lambda p, u, i=i, d=d: when(p[:, 1] > .45, np.hypot(X(u) - ARCH[i][0], np.maximum(Z(u) - ARCH[i][1], 0)) - ARCH[i][2] - d) for i in (0, 1) for d in (.036, .043, .050)]
    out += [lambda p, u, d=d: Z(u) - sill(X(u)) - d + away(np.abs(X(u) - .04) - .70) for d in (-.012, 0, .012)]
    out += [lambda p, u, d=d: u[:, 1] - d for d in (15, 15.5, 16, 16.5, 17)]     # foot of the glass
    out += [lambda p, u, d=d: Y(u) - ridge(X(u)) - d + 2 * away(.94 - X(u)) + away(X(u) - 1.90) for d in (-.022, -.012, 0, .012, .022)]
    return out + [lambda p, u, d=d: Z(u) - d + away(X(u) + 1.54) for d in (.610, .616, .622)]
SKIN = Skin(CTRL, swell, creases())

# ---- Outlines ----
xz, yz, xy = (lambda p: p[:, [0, 2]]), (lambda p: np.c_[np.abs(p[:, 1]), p[:, 2]]), (lambda p: np.c_[p[:, 0], np.abs(p[:, 1])]); lz = lambda p, u: np.c_[way(u), p[:, 2]]; bz = lambda p, u: np.c_[back(u), p[:, 2]]
# Lamps like tusks: low and pointed inside, rising outwards, cut off steeply at the box over the wheel
LAMP = [(.395, .560), (.420, .622), (.600, .656), (.780, .704), (.950, .760), (1.010, .748), (.985, .672), (.870, .612), (.720, .556), (.560, .530), (.430, .530)]; f_lamp = lambda p, u: when(p[:, 0] > 1.2, poly_sdf(lz(p, u), LAMP, .010))
MOUTH = [(-.40, .290), (-.40, .446), (.440, .446), (.462, .418), (.368, .290)]; f_mouth = lambda p, u: when(p[:, 0] > 1.5, poly_sdf(lz(p, u), MOUTH, .010))
DUCT = [(.540, .290), (.780, .300), (.840, .440), (.610, .424)]; f_duct = lambda p, u: when(p[:, 0] > 1.4, poly_sdf(lz(p, u), DUCT, .010))
OUTLET = [(1.640, .030), (1.640, .235), (1.330, .315), (1.330, .030)]; f_outlet = lambda p, u: when((p[:, 2] > .60) & (p[:, 0] > 1), poly_sdf(xy(p), OUTLET, .012))
FLANK = [(-.592, .425), (-.560, .778), (-.850, .778), (-.806, .640), (-.806, .425)]; f_flank = lambda p, u: when((p[:, 1] > .70), poly_sdf(xz(p), FLANK, .016))
GILL = lambda p, u: when((p[:, 1] > .70) & (p[:, 0] > .5), np.min([np.maximum(np.abs((p[:, 0] - .800 + .046 * k) - (p[:, 2] - .55) * .16) - .0100, np.abs(p[:, 2] - .570) - .095) for k in range(2)], 0))     # slots behind the front wheel
GF = [(.400, .898), (-.455, .938), (-.455, 1.264), (-.070, 1.266), (.020, 1.220), (.210, 1.062)]; f_gF = lambda p, u: when((p[:, 1] > .40) & (u[:, 1] > 16.2), poly_sdf(xz(p), GF, .018))
# Rear side window: its lower edge comes up behind in a hook
GR = [(-.610, .948), (-1.090, .966), (-1.240, 1.000), (-1.325, 1.074), (-1.352, 1.186), (-1.270, 1.112), (-1.185, 1.092), (-1.120, 1.130), (-1.090, 1.250), (-.610, 1.262)]; f_gR = lambda p, u: when((p[:, 1] > .40) & (u[:, 1] > 16.2), poly_sdf(xz(p), GR, .012))
WIND = [(-.9, .910), (.625, .890), (.606, .945), (.545, 1.130), (.462, 1.292), (.30, 1.312), (-.9, 1.320)]; f_wind = lambda p, u: when((p[:, 0] > 0) & (u[:, 1] > 16.2), poly_sdf(yz(p), WIND, .02))
REARW = [(-.9, 1.010), (.500, 1.010), (.440, 1.236), (-.9, 1.250)]; f_rear = lambda p, u: when((p[:, 0] < -1.35) & (u[:, 1] > 16.1), poly_sdf(yz(p), REARW, .025))
TAIL = [(.440, .664), (.432, .742), (.640, .758), (.830, .782), (.985, .812), (1.020, .800), (.985, .742), (.860, .700), (.690, .674)]; f_tail = lambda p, u: when(p[:, 0] < -1.3, poly_sdf(bz(p, u), TAIL, .010))
VAL = [(-.4, .10), (.560, .10), (.560, .440), (.500, .530), (-.4, .530)]; f_val = lambda p, u: when(p[:, 0] < -1.5, poly_sdf(bz(p, u), VAL, .012)); PLATE = [(-.4, .672), (.262, .672), (.262, .796), (-.4, .796)]; f_plate = lambda p, u: when(p[:, 0] < -1.5, poly_sdf(bz(p, u), PLATE, .008))
VENTR = [(.690, .404), (.838, .414), (.858, .548), (.680, .534)]; f_ventr = lambda p, u: when(p[:, 0] < -1.4, poly_sdf(bz(p, u), VENTR, .010))
DOOR = [(.560, .378), (.585, .620), (.580, .810), (.510, .888), (.412, .972), (.215, 1.106), (.030, 1.240), (-.050, 1.290), (-.470, 1.290), (-.500, 1.020), (-.515, .800), (-.515, .378)]; f_door = lambda p, u: when(p[:, 1] > .40, poly_sdf(xz(p), DOOR, .02))
def f_arch(i): cx, cz, R = ARCH[i]; return lambda p, u: np.where((p[:, 1] > .66) & (p[:, 2] < .84), np.hypot(p[:, 0] - cx, p[:, 2] - cz) - R, big)
f_cowl = lambda p, u: when((u[:, 1] > 13.5) & (u[:, 1] < 18), np.maximum(np.maximum(u[:, 1] - 16.6, 14.5 - u[:, 1]) * .05, (u[:, 0] - 6.6) * .09)); f_lip = lambda p, u: np.where(p[:, 0] > 1.50, p[:, 2] - (.228 - .006 * smooth(1.75, 1.50, p[:, 0])), big)
# The nose in front of the doors and the whole tail behind them come off in one piece
f_clamF = lambda p, u: when((p[:, 0] > .5) & (p[:, 2] > .30), np.maximum(np.maximum(.640 - p[:, 0] + .02 * p[:, 2], (u[:, 1] - 14.4) * .10), .345 - p[:, 2])); f_clamR = lambda p, u: when(p[:, 0] < -.4, np.maximum(p[:, 0] + .545 + .02 * (p[:, 2] - .60), sill(p[:, 0]) + .016 - p[:, 2]))
line = lambda f, w=.0026: (lambda p, u: np.abs(f(p, u)) - w)
PAINTED = {'a0': (f_arch(0), None), 'a1': (f_arch(1), None), 'flank': (f_flank, 'black_plastic'), 'gill': (GILL, 'black_plastic'), 'lamp': (f_lamp, 'glassy'), 'mouth': (f_mouth, 'black_plastic'), 'duct': (f_duct, 'black_plastic'), 'outlet': (f_outlet, 'black_plastic'), 'gf': (f_gF, 'glassy'), 'gr': (f_gR, 'glassy'), 'wind': (f_wind, 'glassy'), 'rear': (f_rear, 'glassy'), 'tail': (f_tail, 'emit_brake'), 'val': (f_val, 'black_plastic'), 'plate': (f_plate, 'white'), 'ventr': (f_ventr, 'black_plastic'),
    'l1': (line(f_door), 'black_plastic'), 'l3': (line(f_clamF), 'black_plastic'), 'l4': (line(f_clamR), 'black_plastic')}
# ---- For livery and crew: free places of the atlas in pixels, colours of this car ----
ATLAS = {'L': (20, 10, 1040, 360), 'R': (2540, 1064, 1040, 360), 'tagL': (3600, 1960, 440, 90), 'tagR': (3600, 2056, 440, 90), 'page': (3600, 2520, 250, 170)}
MATERIALS = {'mark_white': {'color': [.60, .60, .58], 'roughness': .72, 'metalness': 0}, 'rim_orange': {'color': [.40, .100, .014], 'roughness': .40, 'metalness': 0}, 'suit': {'color': [.030, .030, .032], 'roughness': .94, 'metalness': 0}, 'seat_orange': {'color': [.230, .055, .010], 'roughness': .96, 'metalness': 0}}
STEERING = {'at': [.345, .835, .352], 'tilt': .34}
E_ = (-.245, .345, 1.105)
VIEWS = {'eye': (E_, (1.35, .25, .870), 17), 'doorin': (E_, (.45, .78, .73), 24), 'head': (E_, (.20, .10, 1.310), 24), 'headR': (E_, (.10, -.42, 1.290), 24), 'dial': ((-.28, .345, 1.06), (.40, .25, .85), 32), 'over': ((-3.4, .3, 2.2), (-1.3, 0, .95), 46), 'flankin': ((.9, 2.4, .95), (-.75, .8, .62), 55), 'pipe21': ((-3.1, .55, .75), (-1.80, 0, .42), 50)}
