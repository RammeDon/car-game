"""Number 2, outside skin: clamshells front and rear, doors drawn in below the rail, the nose with its line of light, upright tail lamps, air intakes in
front of the rear wheels, a square air box on the roof and a slatted lid over the engine."""
from shape import *
from exhaust import System, notched
from thin import lighter, plain
from atlas import ATLAS

# One wide oval pipe on the right, straight out of a short silencer behind the rear axle
EX = System(tips=[(-1.962, -.430, .318)], r=.050, oval=(1.45, .82), slash=0, gap=.018, collar=.0, can=((-1.760, -.420, .330), (-1.480, -.360, .330), (.110, .068)),
            run=[(-1.400, -.270, .318), (-1.290, -.190, .308), (-1.120, -.150, .300), (-.980, -.150, .300)], flange_at=.45, hang=[((-1.700, -.330, .325), .420)], shields=((.10, .92),), ring=.050)
paint_uv, round_uv, top_uv, side_uv, patch_uv = ATLAS.paint_uv, ATLAS.round_uv, ATLAS.top_uv, ATLAS.side_uv, ATLAS.patch
body_uv = ATLAS.sheet_uv(4.35, 16.75, 11.5)
def green_uv(P, N, U): m = U.reshape(-1, 3, 2).mean(1); return ATLAS.pick(P, N, U, ((m[:, 0] > 3.8) & (m[:, 0] < 11.85) & (m[:, 1] < 2.95)).repeat(3), np.zeros(len(P), bool))

# ---- Flat coordinates on nose, tail and lip ----
LP = arclen(PLAN); LTOT = float(LP(NP)); _t = np.linspace(0, NP, 3000); _l = LP(_t)
def _insets(): s = np.linspace(0, NP, 420); w = np.linspace(2, 11.6, 170); P = body_pt(s, w); p, n = plan(PLAN, s); i = ((p[:, None] - P[..., :2]) * n[:, None]).sum(-1); z = np.linspace(.36, .94, 150); return RegularGridInterpolator((s, z), np.stack([np.interp(z, P[k, :, 2], i[k]) for k in range(len(s))]), bounds_error=False, fill_value=None)
_ins = _insets()
def on_plan(q, l): s = np.interp(l, _l, _t); p, n = plan(PLAN, s); r = p + n * (q[:, 2] - _ins(np.c_[s, np.clip(q[:, 1], .36, .94)]))[:, None]; r[:, 1] *= np.where(q[:, 0] < 0, -1, 1); return np.c_[r, q[:, 1]]
on_nose = lambda q: on_plan(q, np.abs(q[:, 0])); on_tail = lambda q: on_plan(q, LTOT - np.abs(q[:, 0]))
_bl = arclen(BPF); _bt = np.linspace(0, len(BPF) - 1, 1500); _bll = _bl(_bt)
def on_bump(q): s = np.interp(np.abs(q[:, 0]), _bll, _bt); p, n = plan(BPF, s); prof = np.array(BUMPF); o = np.argsort(prof[1:-1, 1]); i = np.interp(q[:, 1], prof[1:-1, 1][o], prof[1:-1, 0][o]); r = p + n * (q[:, 2] - i)[:, None]; r[:, 1] *= np.where(q[:, 0] < 0, -1, 1); return np.c_[r, q[:, 1]]

# ---- Shut lines ----
B0, B1, MID = .5260, .6740, .6000     # the band across the nose, and the height of the line of light
NOSE_P = [(-1, B0), (.808, B0), (.800, B1), (-1, B1)]; T0, T1 = .5650, .8460; TAIL_P = [(.655, T0), (.862, T0), (.862, T1), (.655, T1)]; V0, V1 = .5850, .7700; VENT_P = [(-1, V0), (.622, V0), (.622, V1), (-1, V1)]
f_nose = lambda p, u: when((p[:, 0] > 1.5) & (p[:, 2] < .70), poly_sdf(np.c_[LP(u[:, 0]), p[:, 2]], NOSE_P, .008))
f_tail = lambda p, u: when((p[:, 0] < -1.4) & (p[:, 2] < .90), poly_sdf(np.c_[LTOT - LP(u[:, 0]), p[:, 2]], TAIL_P, .010)); f_vent = lambda p, u: when((p[:, 0] < -1.4) & (p[:, 2] < .90), poly_sdf(np.c_[LTOT - LP(u[:, 0]), p[:, 2]], VENT_P, .010))
DOOR = rounded([(.640, .350), (.650, .62), (.632, .90), (.585, 1.00), (-.470, 1.00), (-.470, .60), (-.470, .350)], [.030, .08, .06, .01, .01, .05, .030]); f_door = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), DOOR))
_xc = lambda y: np.interp(np.abs(y), [0, .20, .44, .62, .74, .80, .84], [1.092, 1.086, 1.052, .985, .880, .775, .740])
def f_front(p, u): x = np.where(p[:, 2] < CREASE(p[:, 0]) + .012, .740, _xc(p[:, 1])); return when(p[:, 0] > .5, (x - p[:, 0]) * np.where(p[:, 2] < CREASE(p[:, 0]) + .012, 1, .86))
f_rearclam = lambda p, u: when(p[:, 0] < .2, p[:, 0] + .560)
SCOOP = rounded([(-.598, .425), (-.775, .425), (-.775, .665), (-.598, .665)], .014); f_scoop = lambda p, u: when(p[:, 1] > .5, poly_sdf(xz(p), SCOOP))
_h = plan(GB, np.linspace(0, NG, 120))[0]; HULL = np.concatenate([_h, (_h * [1, -1])[::-1]])
f_cowl = lambda p, u: when((p[:, 2] > .84) & (p[:, 0] > .62), np.maximum(p[:, 0] - _xc(p[:, 1]) + .009, np.abs(p[:, 1]) - .752))
f_fuel = lambda p, u: when(p[:, 1] < -.5, poly_sdf(xz(p), rounded([(-1.720, .690), (-1.590, .690), (-1.590, .815), (-1.720, .815)], .016)))

# ---- Wheel openings: nearly square like those of the Fyr, with a flat screwed ring round the edge ----
AF = dict(cx=WB, a=.374, zc=.350, b=.402, lip=.018, e=2.7, z0=.5135, z1=.206); AR = dict(cx=-WB, a=.370, zc=.350, b=.390, lip=.022, e=2.7, z0=.206, z1=.340); FLANK, BROW = .9015, .030
def f_open(A, grow=0.0):
    def f(p, u=None): x, z = np.abs(p[:, 0] - A['cx']), p[:, 2] - A['zc']; a, b = A['a'] + grow, A['b'] + grow; q = (np.abs(x / a) ** A['e'] + np.abs(np.maximum(z, 0) / b) ** A['e']) ** (1 / A['e']); return np.where((p[:, 1] > .40) & (np.abs(p[:, 0] - A['cx']) < .7), np.where(z < 0, x - a, (q - 1) * min(a, b)), big)
    return f
def flank(x, z): return np.minimum(FLANK, sidey(x, np.clip(z, .345, .86)) + .0050)
def arch_path(A, n=64):
    """Edge of the opening from the front, over the top, to the rear, and the directions outwards."""
    ph = np.linspace(0, math.pi, 600); c, s = np.cos(ph), np.sin(ph); k = 2 / A['e']; O = np.c_[A['a'] * np.sign(c) * np.abs(c) ** k, A['b'] * np.abs(s) ** k]; z = np.linspace(-.16, 0, 60)[:-1]; O = np.concatenate([np.c_[np.full(59, A['a']), z], O, np.c_[np.full(59, -A['a']), z[::-1]]]) + [A['cx'], A['zc']]
    f = O[:, 0] > A['cx']; X = O[np.where(f, O[:, 1] >= A['z0'], O[:, 1] >= A['z1'])].copy(); X[0, 1], X[-1, 1] = A['z0'], A['z1']; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; t = np.linspace(0, l[-1], n); X = np.c_[np.interp(t, l, X[:, 0]), np.interp(t, l, X[:, 1])]
    T = np.gradient(X, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.c_[T[:, 1], -T[:, 0]]; N *= np.sign((N * (X - [A['cx'], A['zc']])).sum(1).mean()); N[0], N[-1] = (1, 0), (-1, 0); return X, N
def ring_(A):
    """Flat ring on the edge of the opening, held by small screws."""
    O, N = arch_path(A); c3 = lambda q, y: np.c_[q[:, 0], y, q[:, 1]]; at = lambda d: O + N * d; sy = lambda q: sidey(q[:, 0], np.clip(q[:, 1], .215, .86)); V = np.stack([c3(O, flank(*O.T) - A['lip']), c3(O, flank(*O.T)), c3(at(BROW), sy(at(BROW)) + .0035), c3(at(BROW + .0008), sy(at(BROW)) - .004)], 1)
    s = loft(V, np.tile([0, .0040, .0012, 0], (len(O), 1)), rows([1, 2, 1], [3, 2]), (0, 1, 0)); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(O, axis=0), axis=1))]; scr = []
    for t in np.linspace(.040, l[-1] - .040, 15): i = np.array([np.interp(t, l, O[:, k]) for k in (0, 1)]); m = np.array([np.interp(t, l, N[:, k]) for k in (0, 1)]); q = i + m * .0170; scr.append(lathe([(0, .0036), (.0052, .0030), (.0058, 0)], 7).move(q[0], float(flank(*q)) - .0004, q[1]))
    return s, c3(O, flank(*O.T)), cat(*scr)

def nose():
    """The face of the maker, lower than on the Fyr: thin bars, a lamp of two chambers at each end, the line of light through all of it."""
    zs = [MID + k * .0185 for k in (-3, -2, -1, 1, 2, 3)]; add('nose_slats', slats(on_nose, 0, .508, zs, .024, .0056, .003, -.004, .064).both(), 'black_gloss')
    core = cat(bend(plate(0, .520, B0 - .004, B1 + .004, -.034, 24, 2), on_nose), bend(plate(.752, .808, B0 - .004, B1 + .004, -.030, 8, 2), on_nose)); up = [boxb(on_nose, a, MID, -.024, .004, B1 - B0, .010) for a in (.0, .125, .250, .375)]; add('nose_core', cat(core, *up).both(), 'black_plastic'); add('nose_mesh', bend(honeyflat([(0, B0), (.508, B0), (.508, B1), (0, B1)], .0135, .0017), lambda q: on_nose(q + [0, 0, -.030])).both(), 'steel')
    rod = slats(on_nose, 0, .7475, [MID], .0095, .0088, 0, .0010, .022); rail = cat(*[slats(on_nose, 0, .7475, [MID + s * .0074], .020, .0036, 0, -.0020, .05) for s in (1, -1)]); m, h, hb, dz = .6325, .1050, .0275, .0405; cells = [(m, MID + dz, h, hb), (m, MID - dz, h, hb)]; hole = lambda q: np.min([np.power(np.abs((q[:, 0] - a) / ha) ** 7 + np.abs((q[:, 1] - b) / hh) ** 7, 1 / 7) - 1 for a, b, ha, hh in cells], 0) * .03
    face = bend(plate(.510, .752, B0, B1, -.016, 64, 30, hole), on_nose); fr = [slats(on_nose, .510, .754, (B0 + .0022, B1 - .0022), .018, .0044, 0, -.0005, .04), boxb(on_nose, .5120, MID, -.010, .006, B1 - B0, .018, .0015), boxb(on_nose, .7510, MID, -.010, .0055, B1 - B0, .018, .0015)]
    ref = [bend(dish(a, b, ha, hh, .046, -.017, e=7, hole=.16), on_nose) for a, b, ha, hh in cells]; rims = [bend(rim(a, b, ha, hh, -.020, -.0135, e=7, t=.0024), on_nose) for a, b, ha, hh in cells]; bulb, hood = [], []
    for a, b, ha, hh in cells: c = on_nose(np.array([[a, b, -.047]]))[0]; d = on_nose(np.array([[a, b, 0.]]))[0] - c; d /= np.linalg.norm(d); yaw = math.degrees(math.atan2(d[1], d[0])); bulb.append(ball(0, 0, 0, .0140, 16, 10, 1.4, 1).move(*(c + d * .013))); hood.append(lathe([(0, .0290), (.0095, .0280), (.0125, .023), (.0130, .016), (.0124, .016), (.0115, .022), (0, .0270)], 18).scale(1.6, 1, 1).rot('z', yaw - 90).move(*c))
    add('head_reflector', cat(*ref, *rims).both(), 'chrome'); add('head_bulb', cat(rod, *bulb).both(), 'emit_head'); add('head_hood', cat(*hood).both(), 'chrome'); add('head_house', plain(cat(face, *fr, rail)).both(), 'lamp_black'); add('head_lens', bend(fluted(.5150, .7485, B0 + .003, B1 - .003, -.0025, .0130, .20, 3), on_nose).both(), 'lens')
    amber = bend(plate(.7550, .7980, B0 + .002, B1 - .002, -.002, 10, 24), on_nose); e = amber.edges(); add('head_indicator', cat(amber, wall(e, along=.014), *[boxb(on_nose, .7762, b, -.0008, .0415, .0016, .003) for b in np.linspace(B0 + .018, B1 - .018, 5)]).both(), 'lens_orange')
    e, mt = badge(.078); go = lambda q: q.move(.255, MID, .0045); add('badge_nose', bend(go(e), on_nose), 'paint', patch_uv('petrol')); add('badge_nose_m', cat(bend(go(mt), on_nose), boxb(on_nose, .255, MID, -.008, .020, .030, .020)), 'chrome')

def tail():
    """Upright lamps at the corners, between them an open grid that lets the heat of the engine out; badge and name on the strip above it."""
    a0, a1 = .6585, .8585; m, ha = (a0 + a1) / 2, (a1 - a0) / 2; cells = {'rev': (.5710, .6290), 'red': (.6350, .7760), 'amb': (.7820, .8400)}
    walls = [boxb(on_tail, a, (T0 + T1) / 2, -.016, .005, T1 - T0, .032) for a in (a0 + .001, a1 - .001)] + [slats(on_tail, a0, a1, (T0 + .0028, .6320, .7790, T1 - .0028), .032, .0055, 0, -.001, .03)]; add('tail_frame', cat(*walls, bend(plate(a0, a1, T0, T1, -.036, 12, 2), on_tail)).both(), 'lamp_black')
    add('tail_house', cat(*[bend(dish(m, (b + c) / 2, ha - .003, (c - b) / 2 - .001, .020, -.013, e=9, m=6), on_tail) for b, c in cells.values()]).both(), 'chrome')
    b, c = cells['red']; q = (b + c) / 2; rr = rounded([(a0 + .014, b + .010), (a1 - .014, b + .010), (a1 - .014, c - .010), (a0 + .014, c - .010)], .012, 5); add('tail_light', tubeb(np.c_[rr, np.full(20, -.0165)], .0060, 8, on_tail, True).both(), 'emit_tail'); add('brake_light', cat(*[bend(box(m, q + k, -.017, 2 * ha - .062, .036, .014, .005), on_tail) for k in (-.0235, .0235)]).both(), 'emit_brake')
    def pane(b, c, mat, nm): r = plate(a0 + .003, a1 - .003, b - .001, c + .001, -.003, 16, max(6, int((c - b) / .0032))); n_ = r.N.copy(); n_[..., 1] = .30 * np.sin((r.P[..., 1] - b) / .0125 * 2 * math.pi); s = bend(Soup(r.P, n_ / np.linalg.norm(n_, axis=-1, keepdims=True), r.U), on_tail); add(nm, s.both(), mat)
    pane(*cells['red'], 'lens_red', 'tail_lens'); pane(*cells['amb'], 'lens_orange', 'tail_lens_o'); pane(*cells['rev'], 'lens', 'tail_lens_w'); add('tail_bulbs', cat(*[ball(0, 0, 0, .014).move(*on_tail(np.array([[m, sum(cells[k]) / 2, -.020]]))[0]) for k in ('rev', 'amb')]).both(), 'chrome')
    zs = np.linspace(V0 + .020, V1 - .020, 6); add('tail_slats', cat(slats(on_tail, 0, .620, zs, .026, .0070, .004, -.004, .062), *[boxb(on_tail, a, (V0 + V1) / 2, -.024, .004, V1 - V0, .012) for a in (0., .155, .310, .465)]).both(), 'black_gloss'); add('tail_mesh', bend(honeyflat([(0, V0), (.620, V0), (.620, V1), (0, V1)], .0155, .0019), lambda q: on_tail(q + [0, 0, -.034])).both(), 'steel')
    e, mt = badge(.066); go = lambda q: flip_a(q).move(.500, .8120, .004); add('badge_tail', bend(go(e), on_tail), 'paint', patch_uv('petrol')); add('badge_tail_m', bend(go(mt), on_tail), 'chrome'); add('name_tail', bend(flip_a(word('REV', .040, -.001, .0036, .014, bevel=.0004)).move(-.500, .8120, 0), on_tail), 'black_gloss')

def lip():
    """Lower half of the nose: one deep plate with a wide mouth for the radiator, a flat board under it, held by two stays."""
    dark = []; f = outward(skin(bump_pt(BPF, BUMPF), dense(BPF, [(0, 3, .030), (3, 6, .018), (6, 8, .024)]), rows([1, 1, 6, 4, 1, 1], [3, 3, 4, 3, 2])), (1.2, 0, .4)); L = lambda u: _bl(u[:, 0]); INT = rounded([(-1, .262), (.600, .262), (.600, .444), (-1, .444)], .012); SLOT = rounded([(.690, .300), (.790, .300), (.790, .425), (.690, .425)], .010)
    for poly in (INT, SLOT): g = lambda p, u, q=poly: when((p[:, 2] > .235) & (p[:, 2] < .47), poly_sdf(np.c_[L(u), p[:, 2]], q)); a, f, w = opening(f, g, vec=(-.050, 0, 0)); dark.append(w)
    dark += [bend(plate(0, .83, .240, .465, -.060, 30, 3), on_bump), boxb(on_bump, .645, .354, -.034, .070, .19, .03)]; add('intake_slats', cat(slats(on_bump, 0, .608, np.linspace(.290, .416, 5), .024, .0062, .003, -.010, .064), *[boxb(on_bump, a, .353, -.030, .005, .19, .014) for a in (.200, .400)], slats(on_bump, .684, .796, (.330, .362, .394), .020, .0060, .003, -.008, .03)).both(), 'black_gloss')
    add('intake_mesh', bend(honeyflat([(0, .258), (.608, .258), (.608, .448), (0, .448)], .0145, .0018), lambda q: on_bump(q + [0, 0, -.040])).both(), 'steel'); low, f = f.split(lambda p, u: p[:, 2] - .2285); dark.append(low)
    g = f_open(AF); _, f, w = opening(f, g, vec=(0, -AF['lip'], 0)); _, f = f.split(lambda p, u: np.max([f_open(AF, .040)(p), p[:, 1] - .880, .49 - p[:, 2]], 0)); add('lip', lighter(cat(f, w).both(), round_uv, 3), 'paint'); return [d.split(f_open(AF))[1] for d in dark]

def cover():
    """Air box: from the middle of the roof over the cabin down onto the engine lid. Straight sides, square mouth with two dividers."""
    base = lambda x, y: np.where(x > -.742, roof(x, y), np.minimum(lidz(x, np.abs(y)), roof(-.742, y))); x = np.r_[np.linspace(.235, -.34, 11), np.linspace(-.37, -.868, 18)]; n = len(x); H = .098 * (1 - .10 * smooth(.20, -.42, x)) * smooth(-.872, -.36, x); w = .300 - .016 * smooth(-.36, -.87, x); f0, f1 = base(x, w + .012), base(x, 0 * x)
    V = np.stack([np.c_[x, w + .014, f0 - .010], np.c_[x, w, f0 + H], np.c_[x, 0 * x, f1 * .6 + f0 * .4 + H + .003]], 1); fil = np.minimum(.020, H * .45 + .0005); D = np.stack([0 * x, fil, 0 * x], 1); s = loft(V, D, rows([3, 4], [5]), (0, .4, 1)); e = V[0]; P = ribs(V[:1], D[:1], rows([3, 4], [5]))[0]; inn = P - [0, 0, .008]; inn[:, 1] = P[:, 1] * (.300 - .009) / .300; inn[:, 2] = np.maximum(inn[:, 2], roof(.235, inn[:, 1]) + .003); fr = fix(grid(np.stack([P, inn], 0), np.tile([1.0, 0, 0], (2, len(P), 1)))); deep = inn + [-.150, 0, 0]
    tun = grid(np.stack([inn, deep], 0)); tun = outward(tun, (.15, .12, 1.34), -1); add('airbox', lighter(cat(s, fr).both(), side_top_uv, 3), 'paint'); z0 = float(roof(.2, 0)); bars = [box(.180, y, z0 + .046, .080, .005, .084) for y in (.098, -.098)]; floor_ = [box(.155, 0, z0 + .001, .150, .60, .008)]; add('airbox_in', cat(tun.both(), box(.090, 0, z0 + .047, .006, .57, .080), *bars, *floor_), 'black_plastic'); Y, Z = np.arange(-.285, .286, .0135), np.arange(z0 + .006, z0 + .092, .0135); add('airbox_mesh', cat(*[box(.125, y, z0 + .047, .0018, .0018, .092) for y in Y], *[box(.1245, 0, z, .0018, .578, .0018) for z in Z]), 'steel')
def side_top_uv(P, N, U): side = np.abs(N.reshape(-1, 3, 3).mean(1)[:, 1]).repeat(3) > .7; r = top_uv(P, N, U); r[side] = patch_uv('petrol')(P, N, U)[side]; return r

LID = rounded([(-.865, -.505), (-.865, .505), (-1.640, .505), (-1.640, -.505)], .02); f_lid = lambda p, u: when(u[:, 0] > 9.8, poly_sdf(xy(p), LID))
def corner(s, z): w = np.linspace(0, 3, 80); P = green_pt(np.array([float(s)]), w)[0]; return np.interp(z, P[:, 2], P[:, 0]), np.interp(z, P[:, 2], P[:, 1])     # x and y of rib s of the glasshouse at height z
ax_ = lambda z: float(corner(4.05, z)[0]); GF = rounded([(ax_(.905) - .054, .905), (-.418, .930), (-.418, 1.248), (ax_(1.248) - .044, 1.248)], [.014, .012, .012, .024])
WIND = rounded([(-.700, .888), (.700, .888), (.528, 1.246), (-.528, 1.246)], [.025, .025, .035, .035]); f_gF = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), GF)); f_wind = lambda p, u: when(u[:, 0] < 4.6, poly_sdf(yz(p), WIND))

def glasshouse():
    g = fix(green_sheet(1.2)); black, gl, seal, lines = [], {}, [], {}
    for nm, f, wd in (('wind', f_wind, .020), ('sideF', f_gF, .010)):
        a, g = g.split(f); lp, ln, cl = chain(near(g.edges(), f)); q = lp + ln * .0008; q = slim(even(np.vstack([q, q[:1]]) if cl else q, .010)); lines[nm] = (q[:-1] if cl else q, cl); c, b = a.split(lambda p, u: f(p, u) + wd); gl[nm] = c.offset(-.0030); black += [b.offset(-.0030), wall(inner(near(g.edges(), f)), along=.0175)]
    a, g, w = opening(g, f_lid, vec=(0, 0, -.034)); black.append(w); c, g = panel(g, lambda p, u: when((p[:, 2] > .85), p[:, 0] + .560)); add('pillars', lighter(cat(g, c).both(), green_uv, 3), 'paint')
    for k, v in gl.items(): add('glass_' + k, v.both(), 'glass_front' if k == 'wind' else 'glass')
    # Slats over the engine, each a step lower than the last; under them a dark tray with the mesh of the plenum
    lou = []; y = np.linspace(-.503, .503, 13)
    for x in np.linspace(-.892, -1.602, 10): z = lidz(np.full(13, x), np.abs(y)); pr = [(.034, -.010), (.030, -.0010), (-.030, .0060), (-.040, .0040), (-.040, -.0010), (-.030, -.0010), (.028, -.0105), (.034, -.010)]; sl = float(lidz(x, .2) - lidz(x - .04, .2)) / .04; G = np.stack([np.stack([np.full(13, x + a), y, z + a * sl * .35 + b], 1) for a, b in pr], 1); s = grid(G); lou.append(fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)))
    rails = [tube(np.stack([np.linspace(-.866, -1.640, 9), np.full(9, s * .165), lidz(np.linspace(-.866, -1.640, 9), .165) - .012], 1), .0060, 6) for s in (1, -1)]; add('lid_slats', cat(*lou, *rails), 'black_gloss'); X, Y = np.meshgrid(np.linspace(-.80, -1.68, 10), np.linspace(-.56, .56, 7), indexing='ij'); add('lid_tray', fix_up_(grid(np.stack([X, Y, lidz(X, np.abs(Y)) - .066], -1))), 'black_plastic')
    for nm in lines: q, cl = lines[nm]; q[[0, -1], 1] = q[[0, -1], 1] if cl else 0; seal.append(tube(q, .0050 if cl else .0060, 6, closed=cl, caps=cl).both())
    add('seals', cat(*seal), 'black_plastic'); p, nr = plan(GB, np.linspace(0, 9.0, 70)); z = top(p[:, 0], p[:, 1]); q = np.c_[p + nr * .0025, z + .003]; q[0, 1] = 0; add('belt', tube(slim(q), .0070, 8, caps=False).both(), 'black_plastic')
    s = np.r_[np.full(16, 4.35), np.linspace(4.35, 9.1, 30)[1:]]; w = np.r_[np.linspace(.20, 2.86, 16), np.full(29, 2.90)]; P = np.stack([green_pt(np.array([a]), np.array([b]))[0, 0] for a, b in zip(s, w)]); _, nr = plan(GB, s); P = P + np.c_[nr * .0035, np.zeros(len(P))]; add('gutter', tube(slim(curve(P, 140)), .0055, 7).both(), 'black_gloss')
    sl = []   # five upright slots behind the door
    for k in range(5): x = -.632 - k * .034; z = np.linspace(.975, 1.180 - k * .012, 6); xx = x - (z - .975) * .10; yy = glassy(xx, z); sl.append(band(np.stack([xx, yy - .0003, z], 1), np.array([.0085, 0, 0]), .0024))
    add('pillar_slots', cat(*sl).both(), 'black_plastic'); return black
def fix_up_(s): N = s.N * np.sign(s.N[..., 2:3] + 1e-9); return fix(Soup(s.P, N, s.U))

def outlets():
    """Two square outlets for the radiator in the front clamshell, with flat blades."""
    lou, tray, w_ = [], [], []; R = rounded([(1.330, .110), (1.330, .455), (1.560, .455), (1.560, .110)], .012); f = lambda p, u: when((p[:, 0] > 1.0) & (p[:, 2] > .7), poly_sdf(np.c_[p[:, 0], np.abs(p[:, 1])], R))
    for x in np.linspace(1.352, 1.542, 7):
        y = np.linspace(.1115, .4535, 7); z = top(np.full(7, x), y); pr = [(.013, -.0015), (-.002, .0035), (-.026, -.011), (-.026, -.0135), (-.003, 0.), (.013, -.0045), (.013, -.0015)]; G = np.stack([np.stack([np.full(7, x + a), y, z + c], 1) for a, c in pr], 1); s = grid(G); lou.append(fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)))
    zc = float(top(1.445, .28)); add('bonnet_slats', cat(*lou).both(), 'black_gloss'); add('vent_tray', box(1.445, .2825, zc - .036, .25, .36, .004).both(), 'black_plastic'); return f

def sills():
    """A straight board below the doors, as wide as the rail above them."""
    x = np.linspace(.884, -.888, 25); n = len(x); y = sidey(x, np.full(n, .33)); V = np.stack([np.c_[x, y - .030, np.full(n, .330)], np.c_[x, y + .0005, np.full(n, .322)], np.c_[x, np.full(n, .8880), np.full(n, .3060)], np.c_[x, np.full(n, .8920), np.full(n, .2160)], np.c_[x, np.full(n, .8800), np.full(n, .2040)], np.c_[x, np.full(n, .70), np.full(n, .214)]], 1); return loft(V, np.tile([0, .003, .006, .006, .006, 0], (n, 1)), rows([1, 1, 4, 1, 1], [3, 4, 3, 3]), (0, 1, 0))

def build():
    paint, dark, gloss, side, scr = [], [], [], [], []; body = fix(body_sheet(1.25)); _, body = body.split(lambda p, u: np.where(p[:, 2] > .82, poly_sdf(xy(p), HULL) + .030, big)); _, body = body.split(lambda p, u: np.where((p[:, 0] > 1.62) & (p[:, 2] < .60), p[:, 2] - .485, big))
    for A in (AF, AR):
        _, body = body.split(f_open(A, .022)); b, O, sc = ring_(A); side.append(b); scr.append(sc); Oh = arch_path({**A, 'z0': .206, 'z1': .206})[0]; O = np.c_[Oh[:, 0], flank(*Oh.T), Oh[:, 1]]; c0 = np.array([A['cx'], 0, A['zc']])
        e = O - [0, A['lip'], 0]; gr = np.where(e[:, 2] > A['zc'], .050 if A is AF else .072, .020 + 0 * e[:, 0]); d = (e - c0) * [1, 0, 1]; d /= np.linalg.norm(d, axis=1, keepdims=True); h1 = e + d * gr[:, None] * .5; h1[:, 1] = np.minimum(.862, e[:, 1] - .010); h = e + d * gr[:, None]; h[:, 1] = np.minimum(.80, e[:, 1] - .05); ins = h.copy(); ins[:, 1] = .45; lo = ins.copy(); lo[:, 2] = np.minimum(lo[:, 2], .21); hub = c0 + [0, .64, 0]
        dark += [outward(grid(np.stack([e, h1], 1)), (0, .5, 0), -1), outward(grid(np.stack([h1, h], 1)), hub, -1), outward(grid(np.stack([h, ins], 1)), hub, -1), fix(grid(np.stack([ins, lo], 1), np.tile([0, 1.0, 0], (len(e), 2, 1))))]
    side.append(sills()); dark += lip(); add('brow_screws', cat(*scr).both(), 'alu'); a, body, w = opening(body, f_nose, .036); gloss.append(w); nose()
    a, body, w = opening(body, f_tail, .038); gloss.append(w); a, body, w = opening(body, f_vent, vec=(.040, 0, 0)); gloss.append(w); tail()
    # Intake in front of the rear wheel: the skin is cut where it swings out, behind it a duct with three upright vanes
    a, body, w = opening(body, f_scoop, vec=(-.012, -.075, 0)); gloss.append(w); q = a.move(-.012, -.075); dark.append(q); va = []
    for x in (-.642, -.686, -.730): z = np.linspace(.427, .663, 5); y = sidey(np.full(5, x), z); P0 = np.stack([np.full(5, x), y - .004, z], 1); va.append(band(np.stack([np.full(5, x) - .004, y - .034, z], 1), np.array([.006, .030, 0]), .0016))
    add('scoop_vanes', cat(*va).both(), 'black_gloss')
    # Valance behind the rear wheels: dark, set back a little
    v, body = body.split(lambda p, u: np.where((p[:, 0] < -1.60) & (p[:, 2] < .50), p[:, 2] - .4050, big)); EX.around(v.both()); dark += [v, v.move(.004).flip()]
    a, body, w = opening(body, f_cowl, vec=(0, 0, -.012)); dark += [w, a.move(0, 0, -.012)]; f = outlets(); a, body, w = opening(body, f, vec=(0, 0, -.032)); gloss.append(w)
    for f in (f_door, f_front, f_rearclam): a, body = panel(body, f); paint.append(a)
    paint.append(body); whole = cat(*paint).both(); a, whole = panel(whole, f_fuel); add('body', lighter(whole + a, body_uv, 3), 'paint'); add('brows', lighter(cat(*side).both(), side_uv, 3), 'paint'); cover()
    black = glasshouse(); add('surrounds', lighter(cat(*black, *gloss), None, 4, .0003, 1.2).both(), 'black_gloss'); add('dark', plain(EX.pierce(cat(*dark, *BACKING).both())), 'black_plastic'); return OBJ
