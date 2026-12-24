"""Number 41, outside skin: panels with real gaps, bolted eyebrows over the wheels, straight beams for bumpers, the nose with its line of light,
upright tail lamps, glass."""
from shape import *
from exhaust import System, notched
from thin import lighter, plain

# One pipe on the right under the rear beam
EX = System(tips=[(-2.432, -.470, .322)], r=.047, slash=14, gap=.018, collar=.0, can=((-2.255, -.440, .335), (-1.900, -.405, .335), (.112, .070)),
            run=[(-1.800, -.300, .304), (-1.660, -.200, .274), (-1.450, -.166, .262), (-1.160, -.150, .262), (-.930, -.060, .262), (-.780, -.005, .262), (-.400, 0, .262), (.100, 0, .262)], flange_at=.40,
            hang=[((-2.200, -.355, .325), .428), ((-1.190, -.155, .292), .328)], shields=((.10, .30), (.44, .99)), ring=.060)

ATLAS = Atlas(2.25, 1.41, 1041, .82, 2082, 16, 1560, 3484, .805, .960, {'base': (4022, 2140), 'sand': (4022, 2260), 'yellow': (4022, 2380), 'black': (4022, 2500), 'white': (4022, 2620), 'grey': (4022, 2740)})
paint_uv, round_uv, top_uv, side_uv, patch_uv = ATLAS.paint_uv, ATLAS.round_uv, ATLAS.top_uv, ATLAS.side_uv, ATLAS.patch
body_uv = ATLAS.sheet_uv(4.35, 18.35, 11.5)
def green_uv(P, N, U): m = U.reshape(-1, 3, 2).mean(1); return ATLAS.pick(P, N, U, ((m[:, 0] > 3.8) & (m[:, 0] < 11.35) & (m[:, 1] < 2.95)).repeat(3), np.zeros(len(P), bool))

# ---- Flat coordinates on nose, tail and beams: a = way along the plan line from the middle, b = height, c = outwards from the skin ----
LP = arclen(PLAN); LTOT = float(LP(NP)); _t = np.linspace(0, NP, 3000); _l = LP(_t)
def _insets():
    """How far the skin lies inside the plan line, over way round the car and height."""
    s = np.linspace(0, NP, 420); w = np.linspace(2, 11.6, 170); P = body_pt(s, w); p, n = plan(PLAN, s); i = ((p[:, None] - P[..., :2]) * n[:, None]).sum(-1); z = np.linspace(.40, .985, 150); return RegularGridInterpolator((s, z), np.stack([np.interp(z, P[k, :, 2], i[k]) for k in range(len(s))]), bounds_error=False, fill_value=None)
_ins = _insets()
def on_plan(q, l): s = np.interp(l, _l, _t); p, n = plan(PLAN, s); r = p + n * (q[:, 2] - _ins(np.c_[s, np.clip(q[:, 1], .40, .985)]))[:, None]; r[:, 1] *= np.where(q[:, 0] < 0, -1, 1); return np.c_[r, q[:, 1]]
on_nose = lambda q: on_plan(q, np.abs(q[:, 0])); on_tail = lambda q: on_plan(q, LTOT - np.abs(q[:, 0]))
_bl = arclen(BPF); _bt = np.linspace(0, len(BPF) - 1, 1500); _bll = _bl(_bt); _br = arclen(BPR); _brl = _br(_bt)
def on_bump(q, ctrl=BPF, l=_bll):
    s = np.interp(np.abs(q[:, 0]), l, _bt); p, n = plan(ctrl, s); n = n if ctrl is BPF else -n; prof = np.array(BUMPF if ctrl is BPF else BUMPR); o = np.argsort(prof[1:-1, 1]); i = np.interp(q[:, 1], prof[1:-1, 1][o], prof[1:-1, 0][o]); r = p + n * (q[:, 2] - i)[:, None]; r[:, 1] *= np.where(q[:, 0] < 0, -1, 1); return np.c_[r, q[:, 1]]
on_bumpR = lambda q: on_bump(q, BPR, _brl)

# ---- Shut lines ----
B0, B1, MID = .5285, .7465, .6375     # the band across the nose, and the height of the line of light
NOSE_P = [(-1, B0), (.806, B0), (.797, B1), (-1, B1)]; T0, T1 = .5985, .8840; TAIL_P = [(.640, T0), (.858, T0), (.858, T1), (.640, T1)]
f_nose = lambda p, u: when((p[:, 0] > 1.5) & (p[:, 2] < .768), poly_sdf(np.c_[LP(u[:, 0]), p[:, 2]], NOSE_P, .008))
f_tail = lambda p, u: when((p[:, 0] < -1.5) & (p[:, 2] < .95), poly_sdf(np.c_[LTOT - LP(u[:, 0]), p[:, 2]], TAIL_P, .010))
DOOR = rounded([(.640, .364), (.652, .62), (.610, .92), (.545, 1.06), (-.418, 1.06), (-.414, .60), (-.406, .364)], [.040, .08, .10, .01, .01, .05, .010])
DOOR_R = rounded([(-.30, .364), (-.30, .60), (-.30, 1.06), (-1.275, 1.06), (-1.262, .90), (-1.120, .775), (-.955, .640), (-.905, .50), (-.895, .364)], [.040, .05, .01, .01, .12, .10, .12, .06, .04])
f_door = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), DOOR)); f_doorR = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), DOOR_R))
f_fuel = lambda p, u: when(p[:, 1] < -.5, poly_sdf(xz(p), rounded([(-1.985, .700), (-1.840, .700), (-1.840, .838), (-1.985, .838)], .018)))
def boot_v(p): return np.where((p[:, 0] < -2.24) & (p[:, 2] < .945), p[:, 2], .952 + (p[:, 0] + 2.325))
BOOT = rounded([(-.690, 1.562), (.690, 1.562), (.722, 1.05), (.722, .893), (.6315, .893), (.6315, .5915), (-.6315, .5915), (-.6315, .893), (-.722, .893), (-.722, 1.05)], [.03, .03, .05, .012, .006, .015, .015, .006, .012, .05])
f_boot = lambda p, u: when(p[:, 0] < -1.6, poly_sdf(np.c_[p[:, 1], boot_v(p)], BOOT))
_f = curve([(2.078, 0), (2.076, .22), (2.064, .44), (2.036, .604), (1.968, .712), (1.86, .757), (1.62, .774), (1.25, .781), (.86, .783)], 64); _r = curve([(.755, .766), (.786, .64), (.812, .44), (.826, .20), (.829, 0)], 30)
BONNET = np.concatenate([rounded(np.concatenate([_f, _r]), 0, 1), (np.concatenate([_f, _r]) * [1, -1])[::-1][1:-1]]); f_bonnet = lambda p, u: when((p[:, 2] > .70) & (p[:, 0] > .5), poly_sdf(xy(p), BONNET))
_h = plan(GB, np.linspace(0, NG, 90))[0]; HULL = np.concatenate([_h, (_h * [1, -1])[::-1]])
f_cowl = lambda p, u: when((p[:, 2] > .82) & (p[:, 0] > .5), np.maximum(np.maximum(-poly_sdf(xy(p), BONNET) + .008, p[:, 0] - .95), np.abs(p[:, 1]) - .672))

# ---- Wheel openings: nearly square, with a bolted eyebrow of even width ----
AF = dict(cx=WB, a=.366, zc=.350, b=.392, lip=.017, e=2.7, z0=.5195, z1=.206); AR = dict(cx=-WB, a=.360, zc=.345, b=.372, lip=.022, e=2.7, z0=.206, z1=.5765)
FLANK, BROW = .888, .058
def f_open(A, grow=0.0):
    def f(p, u=None): x, z = np.abs(p[:, 0] - A['cx']), p[:, 2] - A['zc']; a, b = A['a'] + grow, A['b'] + grow; q = (np.abs(x / a) ** A['e'] + np.abs(np.maximum(z, 0) / b) ** A['e']) ** (1 / A['e']); return np.where((p[:, 1] > .40) & (np.abs(p[:, 0] - A['cx']) < .7), np.where(z < 0, x - a, (q - 1) * min(a, b)), big)
    return f
def flank(x, z): return FLANK - .14 * np.maximum(0, z - .58) ** 2 - .10 * np.maximum(0, .42 - z) ** 2
def arch_path(A, n=64):
    """Edge of the opening from the front, over the top, to the rear, and the outer edge of the eyebrow."""
    ph = np.linspace(0, math.pi, 600); c, s = np.cos(ph), np.sin(ph); k = 2 / A['e']; O = np.c_[A['a'] * np.sign(c) * np.abs(c) ** k, A['b'] * np.abs(s) ** k]; z = np.linspace(-.16, 0, 60)[:-1]; O = np.concatenate([np.c_[np.full(59, A['a']), z], O, np.c_[np.full(59, -A['a']), z[::-1]]]) + [A['cx'], A['zc']]
    f = O[:, 0] > A['cx']; X = O[np.where(f, O[:, 1] >= A['z0'], O[:, 1] >= A['z1'])].copy(); X[0, 1], X[-1, 1] = A['z0'], A['z1']; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; t = np.linspace(0, l[-1], n); X = np.c_[np.interp(t, l, X[:, 0]), np.interp(t, l, X[:, 1])]
    T = np.gradient(X, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.c_[T[:, 1], -T[:, 0]]; N *= np.sign((N * (X - [A['cx'], A['zc']])).sum(1).mean()); N[0], N[-1] = (1, 0), (-1, 0); return X, N
def f_brow(A):
    X, N = arch_path(A); Q = X + N * (BROW - .012); Q = np.concatenate([[[Q[0, 0], .05]], Q, [[Q[-1, 0], .05]]]); return lambda p, u=None: when(p[:, 1] > .40, poly_sdf(xz(p), Q))
def brow(A):
    """Eyebrow: rolled edge, a flat, a slope down to the flank, and a flange lying on it; the screws sit on the slope."""
    O, N = arch_path(A); c3 = lambda q, y: np.c_[q[:, 0], y, q[:, 1]]; at = lambda d: O + N * d; sy = lambda q: sidey(q[:, 0], np.clip(q[:, 1], .215, .86)); V = np.stack([c3(O, flank(*O.T) - A['lip']), c3(O, flank(*O.T)), c3(at(.020), flank(*at(.020).T) - .0005), c3(at(.044), sy(at(.044)) + .0060), c3(at(BROW), sy(at(BROW)) + .0045), c3(at(BROW + .0005), sy(at(BROW)) - .004)], 1)
    s = loft(V, np.tile([0, .0045, .006, .006, .0012, 0], (len(O), 1)), rows([1, 1, 2, 1, 1], [3, 3, 2, 2]), (0, 1, 0)); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(O, axis=0), axis=1))]; scr = []
    for t in np.linspace(.045, l[-1] - .045, 13): i = np.array([np.interp(t, l, O[:, k]) for k in (0, 1)]); m = np.array([np.interp(t, l, N[:, k]) for k in (0, 1)]); q = i + m * .0515; scr.append(cat(lathe([(0, .0042), (.0052, .0040), (.0062, .0022), (.0062, 0)], 6), lathe([(.0095, 0), (.0095, .0012), (.0060, .0012)], 12)).move(q[0], float(sidey(q[0], np.clip(q[1], .215, .86))) + .0052, q[1]))
    return s, c3(O, flank(*O.T)), cat(*scr)

def nose():
    """One dark band from corner to corner: thin bars, a lamp of two chambers at each end, and the line of light that runs through all of it."""
    zs = [MID + k * .0222 for k in (-4, -3, -2, -1, 1, 2, 3, 4)]; add('nose_slats', slats(on_nose, 0, .508, zs, .024, .0058, .003, -.004, .05).both(), 'black_gloss')
    core = cat(bend(plate(0, .520, B0 - .004, B1 + .004, -.034, 24, 2), on_nose), bend(plate(.752, .806, B0 - .004, B1 + .004, -.030, 8, 2), on_nose)); up = [boxb(on_nose, a, MID, -.024, .004, B1 - B0, .010) for a in (.0, .125, .250, .375)]; add('nose_core', cat(core, *up).both(), 'black_plastic'); add('nose_mesh', bend(honeyflat([(0, B0), (.508, B0), (.508, B1), (0, B1)], .0135, .0017), lambda q: on_nose(q + [0, 0, -.030])).both(), 'steel')
    # The line of light: a glass rod in a slim rail
    rod = slats(on_nose, 0, .7475, [MID], .0095, .0088, 0, .0010, .022); rail = cat(*[slats(on_nose, 0, .7475, [MID + s * .0074], .020, .0036, 0, -.0020, .05) for s in (1, -1)])
    # Lamp: black frame, two wide reflectors one above the other
    m, h, hb = .6325, .1050, .0425; cells = [(m, MID + .0575, h, hb), (m, MID - .0575, h, hb)]; hole = lambda q: np.min([np.power(np.abs((q[:, 0] - a) / ha) ** 7 + np.abs((q[:, 1] - b) / hh) ** 7, 1 / 7) - 1 for a, b, ha, hh in cells], 0) * .04
    face = bend(plate(.510, .752, B0, B1, -.016, 64, 34, hole), on_nose); fr = [slats(on_nose, .510, .754, (B0 + .0022, B1 - .0022), .018, .0044, 0, -.0005, .04), boxb(on_nose, .5120, MID, -.010, .006, B1 - B0, .018, .0015), boxb(on_nose, .7510, MID, -.010, .0055, B1 - B0, .018, .0015)]
    ref = [bend(dish(a, b, ha, hh, .055, -.017, e=7, hole=.16), on_nose) for a, b, ha, hh in cells]; ring_ = [bend(rim(a, b, ha, hh, -.020, -.0135, e=7, t=.0024), on_nose) for a, b, ha, hh in cells]; bulb, hood = [], []
    for a, b, ha, hh in cells: c = on_nose(np.array([[a, b, -.056]]))[0]; d = on_nose(np.array([[a, b, 0.]]))[0] - c; d /= np.linalg.norm(d); yaw = math.degrees(math.atan2(d[1], d[0])); bulb.append(ball(0, 0, 0, .0165, 16, 10, 1.25, 1).move(*(c + d * .016))); hood.append(cat(lathe([(0, .0345), (.0105, .0335), (.0140, .028), (.0148, .020), (.0141, .020), (.0130, .027), (0, .0325)], 18).scale(1.5, 1, 1).rot('z', yaw - 90), *[box(0, .018, k * .016, .010, .034, .0016) .rot('z', yaw - 90) for k in (1, -1)]).move(*c))
    add('head_reflector', cat(*ref, *ring_).both(), 'chrome'); add('head_bulb', cat(rod, *bulb).both(), 'emit_head'); add('head_hood', cat(*hood).both(), 'chrome'); add('head_house', cat(face, *fr, rail).both(), 'lamp_black'); add('head_lens', bend(fluted(.5150, .7485, B0 + .003, B1 - .003, -.0025, .0130, .20, 3), on_nose).both(), 'lens')
    # Amber strip on the corner
    amber = bend(plate(.7550, .7955, B0 + .002, B1 - .002, -.002, 10, 24), on_nose); e = amber.edges(); add('head_indicator', cat(amber, wall(e, along=.014), *[boxb(on_nose, .7752, b, -.0008, .0395, .0016, .003) for b in np.linspace(B0 + .022, B1 - .022, 8)]).both(), 'lens_orange')
    # Badge in front of the bars, on the driver's side
    e, m = badge(.082); go = lambda q: q.move(.255, MID, .0045); add('badge_nose', bend(go(e), on_nose), 'paint', patch_uv('base')); add('badge_nose_m', cat(bend(go(m), on_nose), boxb(on_nose, .255, MID, -.008, .020, .030, .020)), 'chrome')

def tail():
    """Two upright lamps at the corners, three chambers one above the other; the painted panel between them carries plate, badge and name."""
    a0, a1 = .6435, .8545; m, ha = (a0 + a1) / 2, (a1 - a0) / 2; cells = {'rev': (.6045, .6640), 'red': (.6700, .8125), 'amb': (.8185, .8780)}
    walls = [boxb(on_tail, a, (T0 + T1) / 2, -.016, .005, T1 - T0, .032) for a in (a0 + .001, a1 - .001)] + [slats(on_tail, a0, a1, (T0 + .0028, .6670, .8155, T1 - .0028), .032, .0055, 0, -.001, .03)]; add('tail_frame', cat(*walls, bend(plate(a0, a1, T0, T1, -.036, 12, 2), on_tail)).both(), 'lamp_black')
    add('tail_house', cat(*[bend(dish(m, (b + c) / 2, ha - .003, (c - b) / 2 - .001, .020, -.013, e=9, m=6), on_tail) for b, c in cells.values()]).both(), 'chrome')
    b, c = cells['red']; q = (b + c) / 2; ring_ = rounded([(a0 + .014, b + .010), (a1 - .014, b + .010), (a1 - .014, c - .010), (a0 + .014, c - .010)], .012, 5); add('tail_light', tubeb(np.c_[ring_, np.full(20, -.0165)], .0060, 8, on_tail, True).both(), 'emit_tail'); add('brake_light', cat(*[bend(box(m, q + k, -.017, 2 * ha - .062, .036, .014, .005), on_tail) for k in (-.0235, .0235)]).both(), 'emit_brake')
    def pane(b, c, mat, nm):   # ribbed across, lives in the normals
        r = plate(a0 + .003, a1 - .003, b - .001, c + .001, -.003, 16, max(6, int((c - b) / .0032))); n_ = r.N.copy(); n_[..., 1] = .30 * np.sin((r.P[..., 1] - b) / .0125 * 2 * math.pi); s = bend(Soup(r.P, n_ / np.linalg.norm(n_, axis=-1, keepdims=True), r.U), on_tail); add(nm, s.both(), mat)
    pane(*cells['red'], 'lens_red', 'tail_lens'); pane(*cells['amb'], 'lens_orange', 'tail_lens_o'); pane(*cells['rev'], 'lens', 'tail_lens_w')
    add('tail_bulbs', cat(*[ball(0, 0, 0, .014).move(*on_tail(np.array([[m, sum(cells[k]) / 2, -.020]]))[0]) for k in ('rev', 'amb')]).both(), 'chrome')
    # Badge left, name right, both on the boot lid
    e, mt = badge(.074); go = lambda q: flip_a(q).move(.500, .826, .004); add('badge_tail', bend(go(e), on_tail), 'paint', patch_uv('base')); add('badge_tail_m', bend(go(mt), on_tail), 'chrome')
    add('name_tail', cat(bend(flip_a(word('FYR', .036, -.001, .0035, .012, bevel=.0004)).move(-.495, .826, 0), on_tail), bend(flip_a(word('SKARV', .017, -.001, .0025, .008)).move(.500, .772, 0), on_tail)), 'chrome')

def bumpers():
    """A box beam with a rubber strip and visible bolts on both ends; dam and valance below it."""
    dark = []; sF = dense(BPF, [(0, 3, .030), (3, 6, .018), (6, 9, .024)]); W8 = rows([1, 1, 4, 1, 1, 5, 1, 1], [3, 3, 3, 2, 2, 3, 2]); f = outward(skin(bump_pt(BPF, BUMPF), sF, W8), (1.2, 0, .4)); L = lambda u: _bl(u[:, 0])
    INT = rounded([(-1, .238), (.462, .238), (.462, .352), (-1, .352)], .010); DUCT = rounded([(.560, .244), (.735, .244), (.735, .346), (.560, .346)], .010)
    for poly in (INT, DUCT): g = lambda p, u, q=poly: when((p[:, 2] > .22) & (p[:, 2] < .362), poly_sdf(np.c_[L(u), p[:, 2]], q)); a, f, w = opening(f, g, vec=(-.045, 0, 0)); dark.append(w)
    dark += [bend(plate(0, .77, .222, .37, -.052, 30, 3), on_bump), boxb(on_bump, .511, .296, -.034, .080, .13, .03)]
    add('intake_slats', slats(on_bump, 0, .470, (.267, .295, .323), .022, .0060, .003, -.010).both(), 'black_gloss'); add('intake_mesh', bend(honeyflat([(0, .234), (.470, .234), (.470, .356), (0, .356)], .0135, .0017), lambda q: on_bump(q + [0, 0, -.038])).both(), 'steel')
    c = on_bump(np.array([[.648, .295, -.014]]))[0]; hose = [lathe([(.042, 0), (.045, .004), (.048, 0), (.048, 0), (.046, -.05)], 26).rot('z', -90).rot('z', 14).move(*c), lathe([(.042, 0), (.040, -.044)], 26, inward=True).rot('z', -90).rot('z', 14).move(*c)]; add('ducts', cat(*hose).both(), 'black_gloss')
    r = outward(skin(bump_pt(BPR, BUMPR), dense(BPR, [(0, 3, .030), (3, 6, .018), (6, 9, .024)]), W8), (-1.2, 0, .45)); r, v = r.split(lambda p, u: .4245 - p[:, 2]); EX.around(v.both()); dark += [v, v.move(.004).flip()]
    lip, f = f.split(lambda p, u: p[:, 2] - .2235); dark.append(lip)
    out = []
    for q, A in ((f, AF), (r, AR)): g = f_open(A); _, q, w = opening(q, g, vec=(0, -A['lip'], 0)); big_ = f_open(A, .060); _, q = q.split(lambda p, u: np.max([big_(p), p[:, 1] - (FLANK - .022), (.505 if A is AF else .560) - p[:, 2]], 0)); out += [q, w]
    # the valance ends at the wheel opening as well
    dark = [d.split(f_open(AR))[1] if (d.P[..., 0].min() < -1.2) else d.split(f_open(AF))[1] for d in dark]
    add('bumpers', cat(*out).both(), 'paint', round_uv); strip, scr = [], []
    for on, z in ((on_bump, .4450), (on_bumpR, .5020)):
        strip += [slats(on, 0, 1.055, [z], .012, .0460, 0, .0070, .042), boxb(on, 1.0565, z, .0010, .003, .046, .012, .001)]
        for a in (.10, .36, .60, .90): p = on(np.array([[a, z, .0068]]))[0]; d = on(np.array([[a, z, .1]]))[0] - p; yaw = math.degrees(math.atan2(d[1], d[0])); scr.append(cat(hexhead(.0085, .0065), lathe([(.0135, 0), (.0135, .0016), (.008, .0016)], 14)).rot('z', yaw - 90).move(*p))
    add('rub_strip', cat(*strip).both(), 'black_plastic'); add('beam_bolts', cat(*scr).both(), 'alu'); return dark

YS, SINK = .430, .0125
def bonnet():
    """Long flat lid whose middle lies a finger lower than its edges, from the nose to the screen; louvres on the right, over the turbo."""
    fade = lambda x: smooth(2.052, 1.965, x) * smooth(.838, .905, x); wd = .026; xs = np.unique(np.r_[np.linspace(.745, .92, 10), np.linspace(.92, 1.95, 24), np.linspace(1.95, 2.082, 13)]); vs = np.unique(np.r_[np.linspace(0, 1, 12), 1 + np.linspace(0, 1, 9), 2 + np.linspace(0, 1, 11)]); a0, b0 = YS - wd / 2 - .008, wd + .016
    def ramp(t): e = .22; t = np.clip(t, -e, 1 + e); return np.where(t < e, (t + e) ** 2 / (4 * e), np.where(t > 1 - e, 1 - (1 + e - t) ** 2 / (4 * e), t))
    hz = lambda x, y: top(x, y) - SINK * fade(x) * (1 - ramp((np.abs(y) - YS + wd / 2) / wd))
    def pt(x, v): y = np.where(v < 1, v * a0, np.where(v < 2, a0 + (v - 1) * b0, a0 + b0 + (v - 2) * (.81 - a0 - b0))); return np.stack([x, y, hz(x, y)], -1)
    X, V = np.meshgrid(xs, vs, indexing='ij'); P = pt(X, V); e = 1e-4; du = pt(X + e, V) - pt(X - e, V); dv = pt(X, V + e) - pt(X, V - e); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True); N[:, 0, 1] = 0; b = fix(grid(P, N))
    g = lambda p, u: f_bonnet(p, u) + GAP; b, _ = b.split(g); edge = wall(inner(near(b.edges(), g)), along=.016); BACKING.append(backing(inner(near(b.edges(), g)), .014, .016)); b, edge = b.both(), edge.both()
    VENT = rounded([(1.230, -.375), (1.230, -.090), (1.640, -.090), (1.640, -.375)], .012); _, b, w = opening(b, lambda p, u: poly_sdf(xy(p), VENT), vec=(0, 0, -.030)); lou = []
    for x in np.linspace(1.256, 1.620, 11):
        y = np.linspace(-.3735, -.0915, 7); z = hz(np.full(7, x), y); pr = [(.012, -.0015), (-.002, .0030), (-.024, -.010), (-.024, -.0125), (-.003, -.0003), (.012, -.0045), (.012, -.0015)]; G = np.stack([np.stack([np.full(7, x + a), y, z + c], 1) for a, c in pr], 1); s = grid(G); lou.append(fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)))
    zc = float(hz(1.435, -.23)); add('bonnet', cat(b, edge, w), 'paint', paint_uv); add('bonnet_slats', cat(*lou, *[box(1.435, y, zc - .012, .405, .004, .018) for y in (-.186, -.279)]), 'black_gloss'); add('vent_tray', box(1.435, -.2325, zc - .034, .425, .30, .004), 'black_plastic')

def sills():
    """Plain box between the wheels."""
    x = np.linspace(.8965, -.9025, 21); n = len(x); y = sidey(x, np.full(n, .35)); V = np.stack([np.c_[x, y - .030, np.full(n, .357)], np.c_[x, y + .0005, np.full(n, .3475)], np.c_[x, np.full(n, .8670), np.full(n, .3370)], np.c_[x, np.full(n, .8690), np.full(n, .2160)], np.c_[x, np.full(n, .8580), np.full(n, .2040)], np.c_[x, np.full(n, .70), np.full(n, .214)]], 1); return loft(V, np.tile([0, .003, .006, .006, .006, 0], (n, 1)), rows([1, 1, 4, 1, 1], [3, 4, 3, 3]), (0, 1, 0))

def corner(s, z):
    """x and y of rib s of the glasshouse at height z."""
    w = np.linspace(0, 3, 80); P = green_pt(np.array([float(s)]), w)[0]; return np.interp(z, P[:, 2], P[:, 0]), np.interp(z, P[:, 2], P[:, 1])
ax_ = lambda z: float(corner(4.05, z)[0]); cx_ = lambda z: float(corner(10.75, z)[0])
GF = rounded([(ax_(.952) - .050, .952), (-.378, .964), (-.382, 1.330), (ax_(1.330) - .046, 1.330)], [.014, .014, .014, .026]); GR = rounded([(-.462, .966), (-1.205, .976), (-1.092, 1.320), (-.466, 1.331)], [.014, .016, .030, .014])
WIND = rounded([(-.690, .922), (.690, .922), (.560, 1.334), (-.560, 1.334)], [.025, .025, .04, .04]); REARW = rounded([(-.625, 1.000), (.625, 1.000), (.515, 1.318), (-.515, 1.318)], [.025, .025, .04, .04])
f_gF = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), GF)); f_gR = lambda p, u: when((p[:, 1] > .40) & (p[:, 0] < -.4), poly_sdf(xz(p), GR))
f_wind = lambda p, u: when(u[:, 0] < 4.6, poly_sdf(yz(p), WIND)); f_rear = lambda p, u: when(u[:, 0] > 9.8, poly_sdf(yz(p), REARW))

def glasshouse():
    g = fix(green_sheet(1.2)); black, gl, seal, lines = [], {}, [], {}
    for nm, f, wd in (('wind', f_wind, .020), ('rearw', f_rear, .022), ('sideF', f_gF, .010), ('sideR', f_gR, .012)):
        a, g = g.split(f); lp, ln, cl = chain(near(g.edges(), f)); q = lp + ln * .0008; q = slim(even(np.vstack([q, q[:1]]) if cl else q, .010)); lines[nm] = (q[:-1] if cl else q, cl); c, b = a.split(lambda p, u: f(p, u) + wd); gl[nm] = c.offset(-.0030); black += [b.offset(-.0030), wall(inner(near(g.edges(), f)), along=.0175)]
    bp, g = g.split(lambda p, u: when((p[:, 1] > .5) & (p[:, 2] > .955), poly_sdf(xz(p), [(-.370, .90), (-.470, .90), (-.474, 1.338), (-.374, 1.338)]))); black.append(bp.offset(-.0015))
    add('pillars', lighter(g.both(), green_uv), 'paint')
    for k, v in gl.items(): add('glass_' + k, v.both(), 'glass_front' if k == 'wind' else 'glass')
    # Rubber round every pane, gutter along the roof, a rubber strip along the belt
    for nm in ('sideF', 'sideR'): q, cl = lines[nm]; seal.append(tube(q, .0050, 6, closed=cl).both())
    for nm in ('wind', 'rearw'): q, cl = lines[nm]; q[[0, -1], 1] = 0; seal.append(tube(q, .0060, 6, caps=False).both())
    add('seals', cat(*seal), 'black_plastic')
    s = np.r_[np.full(16, 4.35), np.linspace(4.35, 10.4, 34)[1:-1], np.full(14, 10.4)]; w = np.r_[np.linspace(.20, 2.86, 16), np.full(32, 2.90), np.linspace(2.86, .20, 14)]; P = np.stack([green_pt(np.array([a]), np.array([b]))[0, 0] for a, b in zip(s, w)]); _, nr = plan(GB, s); P = P + np.c_[nr * .0035, np.zeros(len(P))]; P = slim(curve(P, 160)); add('gutter', tube(P, .0062, 7).both(), 'black_gloss')
    p, nr = plan(GB, np.linspace(0, NG, 90)); z = top(p[:, 0], p[:, 1]); q = np.c_[p + nr * .0025, z + .003]; q[0, 1] = q[-1, 1] = 0; add('belt', tube(slim(q), .0075, 8, caps=False).both(), 'black_plastic')
    # Cabin air leaves through three upright slots in the wide rear pillar
    sl = []
    for k in range(4): x = -1.300 - k * .0225; z = np.linspace(1.02, 1.19, 6); xx = x + (z - 1.02) * .33; y = glassy(xx, z); sl.append(band(np.stack([xx, y - .0005, z], 1), np.array([.0055, -.0004, 0]), .0022))
    add('pillar_slots', cat(*sl).both(), 'black_plastic'); return black

def build():
    paint, dark, gloss, side, scr = [], [], [], [], []; body = fix(body_sheet(1.25)); _, body = body.split(lambda p, u: np.where(p[:, 2] > .86, poly_sdf(xy(p), HULL) + .030, big))
    for f in (lambda p, u: np.where((p[:, 0] > 1.70) & (p[:, 2] < .60), p[:, 2] - .49, big), lambda p, u: np.where((p[:, 0] < -1.70) & (p[:, 2] < .62), p[:, 2] - .54, big)): _, body = body.split(f)
    for A in (AF, AR):
        _, body = body.split(f_brow(A)); b, O, sc = brow(A); side.append(b); scr.append(sc); e = b.edges(); zz = A['z0'] if A is AF else A['z1']; k = (np.abs(e[0][..., 2] - zz) < 1e-4).all(1); side.append(wall((e[0][k], e[1][k], e[2][k]), along=.030)); Oh = arch_path({**A, 'z0': .206, 'z1': .206})[0]; O = np.c_[Oh[:, 0], flank(*Oh.T), Oh[:, 1]]; c0 = np.array([A['cx'], 0, A['zc']])
        # Dark tub behind the edge: a step outwards, then in to the frame
        e = O - [0, A['lip'], 0]; gr = np.where(e[:, 2] > A['zc'], .050 if A is AF else .080, .020 + 0 * e[:, 0]); d = (e - c0) * [1, 0, 1]; d /= np.linalg.norm(d, axis=1, keepdims=True); h1 = e + d * gr[:, None] * (.30 if A is AF else .72); h1[:, 1] = .824; h = e + d * gr[:, None]; h[:, 1] = .795; ins = h.copy(); ins[:, 1] = .43; lo = ins.copy(); lo[:, 2] = np.minimum(lo[:, 2], .21); hub = c0 + [0, .62, 0]
        dark += [outward(grid(np.stack([e, h1], 1)), (0, .5, 0), -1), outward(grid(np.stack([h1, h], 1)), hub, -1), outward(grid(np.stack([h, ins], 1)), hub, -1), fix(grid(np.stack([ins, lo], 1), np.tile([0, 1.0, 0], (len(e), 2, 1))))]
    side.append(sills()); dark += bumpers(); add('brow_screws', cat(*scr).both(), 'alu')
    a, body, w = opening(body, f_nose, .036); gloss.append(w); a, body, w = opening(body, f_tail, .038); gloss.append(w); nose(); tail()
    _, body = body.split(lambda p, u: f_bonnet(p, u) - GAP); paint.append(wall(inner(near(body.edges(), lambda p, u: f_bonnet(p, u) - GAP)), along=.016)); a, body, w = opening(body, f_cowl, vec=(0, 0, -.012)); dark += [w, a.move(0, 0, -.012)]
    bonnet()
    for f in (f_door, f_doorR, f_boot): a, body = panel(body, f); paint.append(a)
    paint.append(body); whole = cat(*paint).both(); a, whole = panel(whole, f_fuel); add('body', whole + a, 'paint', body_uv); add('brows', cat(*side).both(), 'paint', side_uv)
    black = glasshouse(); add('surrounds', lighter(cat(*black, *gloss), None, 4, .0003, 1.2).both(), 'black_gloss'); add('dark', plain(EX.pierce(cat(*dark, *BACKING).both())), 'black_plastic'); return OBJ
