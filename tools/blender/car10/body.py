"""Number 10, "Heuler", outside skin: panels with real gaps, screwed box arches, the mask with the two round eyes, bumpers, tail band, glass."""
from shape import *
from exhaust import System
from thin import lighter, plain
sys.path.insert(1, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'car30')); import isegrim as I
sys.path.pop(1)

# One fat pipe low on the right; everything the five cylinders leave behind goes along the tunnel
EX = System(tips=[(-2.083, -.500, .342)], r=.0500, slash=9, gap=.0200, collar=.0110, can=((-1.945, -.488, .350), (-1.640, -.425, .346), (.112, .070)),
            run=[(-1.565, -.330, .318), (-1.470, -.225, .284), (-1.320, -.185, .266), (-1.040, -.170, .262), (-.860, -.075, .262), (-.700, -.005, .262), (-.400, 0, .262), (.100, 0, .262)], flange_at=.40,
            hang=[((-1.900, -.400, .345), .437), ((-1.080, -.172, .292), .328)], shields=((.10, .30), (.44, .99)), ring=.075)

# ---- Livery atlas: 820 pixels per metre on every side of the car; left, right, top one below the other, front and rear side by side ----
PX = 1 / 4096; PM = 820; S0 = PM * PX; XM, ZM, YM, EM = 2.16, 1.385, .81, .935
LAY = {'left': (12, 8), 'right': (12, 1000), 'top': (12, 1985), 'front': (12, 3325), 'rear': (1560, 3325)}; ZF, ZR = .80, 1.03
def sgn_side_uv(P, N, U): q = P.reshape(-1, 3, 3).mean(1)[:, 1].repeat(3) >= 0; return np.stack([np.where(q, XM - P[:, 0], XM + P[:, 0]) * S0 + LAY['left'][0] * PX, 1 - ((ZM - P[:, 2]) * S0 + np.where(q, LAY['left'][1], LAY['right'][1]) * PX)], 1)
def end_uv(P, N, U): f = P[:, 0] > 0; return np.stack([np.where(f, (P[:, 1] + EM) * S0 + LAY['front'][0] * PX, (EM - P[:, 1]) * S0 + LAY['rear'][0] * PX), 1 - (np.where(f, ZF - P[:, 2], ZR - P[:, 2]) * S0 + LAY['front'][1] * PX)], 1)
def top_uv(P, N, U): return np.stack([(XM - P[:, 0]) * S0 + LAY['top'][0] * PX, 1 - ((YM - P[:, 1]) * S0 + LAY['top'][1] * PX)], 1)
def pick(P, N, U, side, end): r = top_uv(P, N, U); a, b = sgn_side_uv(P, N, U), end_uv(P, N, U); r[side] = a[side]; r[end] = b[end]; return r
def paint_uv(P, N, U):
    """Left, right, top, front or rear of the atlas, by the direction every triangle faces."""
    side, end = facing(N.reshape(-1, 3, 3).mean(1)); side, end = side.repeat(3), end.repeat(3); t = U[:, 0] > 90; side, end = np.where(t, U[:, 0] < 150, side), np.where(t, (U[:, 0] > 150) & (U[:, 0] < 250), end); return pick(P, N, U, side, end)
def sheet_uv(s0, s1, w0):
    """For the big skins: the borders between the sides of the atlas follow the ribs and rows of the sheet, so they are straight lines."""
    def f(P, N, U):
        m = U.reshape(-1, 3, 2).mean(1); t = m[:, 0] > 90; front = m[:, 0] < s0 if s0 else np.zeros(len(m), bool); rear = m[:, 0] > s1; tp = m[:, 1] > w0; side = np.where(t, m[:, 0] < 150, ~front & ~rear & ~tp); end = np.where(t, (m[:, 0] > 150) & (m[:, 0] < 250), (front | rear) & ~tp); return pick(P, N, U, side.repeat(3), end.repeat(3))
    return f
body_uv = sheet_uv(4.35, 17.45, 11.5)
def green_uv(P, N, U): m = U.reshape(-1, 3, 2).mean(1); side = ((m[:, 0] > 3.8) & (m[:, 0] < 11.6) & (m[:, 1] < 2.95)).repeat(3); return pick(P, N, U, side, np.zeros(len(P), bool))
def round_uv(P, N, U):
    """For bumpers and other things that go round the corner: never the top."""
    a = np.abs(N.reshape(-1, 3, 3).mean(1)); c = np.abs(P.reshape(-1, 3, 3).mean(1)); end = np.where(a[:, 2] > .8, c[:, 0] - 1.10 > c[:, 1], a[:, 0] > a[:, 1]).repeat(3); return pick(P, N, U, ~end, end)
PATCH = {'base': 60, 'accent': 180, 'dark': 300, 'light': 420}
def patch_uv(name): y = PATCH[name]; return lambda P, N, U: np.tile([[3825 * PX, 1 - y * PX]], (len(P), 1))     # plain colours in the right-hand column

# ---- Outlines on nose and tail, in (way along the plan line, height) ----
on_nose, on_tail, on_bump, on_bumpR = BODY.nose, BODY.tail, BUMPF.on, BUMPR.on; LP, LTOT = BODY.L, BODY.total
B0, T0, RISE = .574, .722, .060            # the mask: lower edge, upper edge in the middle, how much the upper edge climbs per metre towards the eyes
EYE = (.636, .6655, .0820)                 # middle of the round eye and its radius in the mask
upper = lambda a: T0 + RISE * np.minimum(np.abs(a), .64)
NOSE_P = [(-1, B0), (.770, B0), (.838, .612), (.846, .706), (.812, upper(.8) - .002), (.64, upper(.64)), (-1, T0 - RISE)]; TAIL_P = [(-1, .714), (.838, .714), (.858, .735), (.858, .892), (.835, .905), (-1, .905)]
f_nose = lambda p, u: when((p[:, 0] > 1.5) & (p[:, 2] < .79), poly_sdf(np.c_[LP(u[:, 0]), p[:, 2]], NOSE_P, .006)); f_tail = lambda p, u: when((p[:, 0] < -1.5) & (p[:, 2] < .99), poly_sdf(np.c_[LTOT - LP(u[:, 0]), p[:, 2]], TAIL_P, .010))
DOOR = rounded([(.566, .386), (.578, .62), (.560, .90), (.500, 1.06), (-.482, 1.06), (-.484, .60), (-.480, .386)], [.040, .08, .10, .01, .01, .05, .040])
f_door = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), DOOR)); f_fuel = lambda p, u: when(p[:, 1] < -.5, poly_sdf(xz(p), rounded([(-.735, .795), (-.600, .795), (-.600, .900), (-.735, .900)], .016)))
def boot_v(p): return np.where((p[:, 0] < -1.93) & (p[:, 2] < 1.004), p[:, 2], 1.010 + (p[:, 0] + 1.998))
BOOT = rounded([(-.640, 1.505), (.640, 1.505), (.672, 1.06), (.672, .9250), (-.672, .9250), (-.672, 1.06)], [.03, .03, .05, .02, .02, .05]); f_boot = lambda p, u: when(p[:, 0] < -1.36, poly_sdf(np.c_[p[:, 1], boot_v(p)], BOOT))
_s = np.linspace(0, 6.6, 70); _p, _n = plan(BODY.line, _s); _f = _p - _n * (.024 + .024 * smooth(3.5, 5.2, _s))[:, None]; _r = curve([(.745, .742), (.776, .62), (.802, .42), (.816, .20), (.820, 0)], 30); _f = np.vstack([_f, [(1.2, float(BODY.sidey(1.2, .80)) - .048), (.90, .744)]])
BONNET = np.concatenate([_f, _r]); BONNET = np.concatenate([BONNET, (BONNET * [1, -1])[::-1][1:-1]]); f_bonnet = lambda p, u: when((p[:, 2] > .72) & (p[:, 0] > .5), poly_sdf(xy(p), BONNET))
_g = plan(GREEN.B, np.linspace(0, 14, 110))[0]; HULL = np.concatenate([_g, (_g * [1, -1])[::-1]]); f_cowl = lambda p, u: when((p[:, 2] > .88) & (p[:, 0] > .5), np.maximum(np.maximum(-poly_sdf(xy(p), BONNET) + .008, p[:, 0] - .95), np.abs(p[:, 1]) - .640))
DECK = rounded([(-1.245, .0), (-1.262, .30), (-1.335, .470), (-1.430, .470), (-1.430, 0)], [0, .01, .012, .012, 0]); DECK = np.concatenate([DECK, (DECK * [1, -1])[::-1]]); f_deck = lambda p, u: when((p[:, 2] > .92) & (p[:, 0] < -1.1), poly_sdf(xy(p), DECK))

def flat(poly, c0, c1, bevel=0.):
    """Plate in (a, b) from depth c0 to c1."""
    s = extrude(poly, c0, c1, bevel); return fix(Soup(s.P[..., [0, 2, 1]], s.N[..., [0, 2, 1]], s.U))

def eye(on, a, b, r, yaw, sink=.044):
    """One round eye: a stepped black funnel leads down to the glass; a deep polished bowl with a shielded bulb behind it. All of it looks the way `yaw` says."""
    c = on(np.array([[a, b, 0.]]))[0]; R = np.radians(yaw); d = np.array([math.cos(R), math.sin(R), 0]); s = np.array([-math.sin(R), math.cos(R), 0]); o = c - d * sink; rl = r - .0055; th = np.linspace(0, 2 * math.pi, 61); mouth = on(np.stack([a + np.cos(th) * r, b + np.sin(th) * r, 0 * th - .0135], 1)); at = lambda q, x: o + d * x + (np.cos(th)[:, None] * s + np.sin(th)[:, None] * np.array([0, 0, 1.])) * q
    base = at(rl, .004); rows_ = [mouth]
    for k in range(1, 5): f = k / 5; g = mouth * (1 - f) + base * f; m = g.mean(0); rows_ += [g, m + (g - m) * .975 - d * .001]     # little steps against stray light
    rows_.append(base); G = np.stack(rows_, 1); out = []
    for i in range(len(rows_) - 1): q = grid(G[:, i:i + 2]); mid = G[:, i:i + 2].mean((0, 1)); q = Soup(q.P, q.N * np.sign(((mid - q.P) * q.N).sum(-1).mean()), q.U); out.append(fix(q))
    bezel = tube(on(np.stack([a + np.cos(th[:-1]) * (r + .0004), b + np.sin(th[:-1]) * (r + .0004), 0 * th[:-1] - .0118], 1)), .0026, 8, closed=True)
    turn = lambda q: q.rot('z', yaw).move(*o); bowl = lathe([(r * .13, -.0700), (r * .30, -.0655), (r * .55, -.0500), (r * .78, -.0270), (rl - .0045, -.001)], 48).flip().rot('z', -90); rim = lathe([(rl - .0050, -.002), (rl - .0045, .0045), (rl - .0015, .0062), (rl + .0008, .0040), (rl + .0008, -.002)], 48).rot('z', -90)
    bulb = ball(-.040, 0, 0, .0200, 16, 10); hood = cat(lathe([(0, -.0130), (.0135, -.0142), (.0185, -.0200), (.0195, -.0300), (.0188, -.0300), (.0172, -.0205), (0, -.0150)], 22).rot('z', -90), lathe([(.012, -.0690), (.0225, -.0640), (.0235, -.0560), (.0180, -.0540)], 22).rot('z', -90), *[tube([(-.018, .0185 * math.cos(q), .0185 * math.sin(q)), (-.058, .0215 * math.cos(q), .0215 * math.sin(q))], .0016, 5) for q in (.5, 2.6, 4.71)])
    q = fluted(-rl + .005, rl - .005, -rl + .005, rl - .005, 0, .0125, .20, 17); q = q.split(lambda p, u: np.hypot(p[:, 0], p[:, 1]) - rl + .0050)[0]; k = 1.5; P = np.stack([q.P[..., 2] + .0125 - k * (q.P[..., 0] ** 2 + q.P[..., 1] ** 2), q.P[..., 0], q.P[..., 1]], -1); w = smooth(rl * .30, rl * .42, np.hypot(q.P[..., 0], q.P[..., 1])); N = np.stack([q.N[..., 2], q.N[..., 0] * w + 2 * k * q.P[..., 0], q.N[..., 1] + 2 * k * q.P[..., 1]], -1); glass = fix(Soup(P, N / np.linalg.norm(N, axis=-1, keepdims=True), q.U))
    return cat(*out), cat(turn(cat(bowl, rim, hood)), bezel), turn(bulb), turn(glass), o + d * .03

def eye_front(): return eye(on_nose, *EYE, 5.0)[4]
def nose():
    """The mask: dark from corner to corner, five slats that climb towards the brows, the wolf in the middle, one round eye on each side, amber at the ends."""
    a, b, r = EYE; n = 5; zl = [(B0 + .0145 + f * (T0 - .0100 - B0 - .0145), f * RISE) for f in np.linspace(0, 1, n)]; GE = .524
    add('nose_slats', cat(*[slats(on_nose, 0, GE, (z,), .028, .0088, .005, -.006, .045, k) for z, k in zl]).both(), 'black_gloss'); mesh = meshflat([(0, B0), (GE, B0), (GE, .757), (0, .757)], .0125, .0016); add('nose_mesh', bend(mesh.split(lambda p, u: p[:, 1] - upper(p[:, 0]) + .002)[0], lambda q: on_nose(q + [0, 0, -.034])).both(), 'steel')
    ribs_ = [boxb(on_nose, q, .650, -.028, .004, .140, .012) for q in (.125, .250, .375)]; add('nose_core', cat(bend(plate(0, .545, B0 - .004, .766, -.042, 24, 3), on_nose), bend(plate(.765, .855, B0 - .004, .775, -.032, 12, 3), on_nose), *ribs_).both(), 'black_plastic')
    # Lamp housing with the round hole, a frame along its edges, and the lid that cuts the eye off at the top: this is where the frown sits
    face = plate(GE, .768, B0, .768, -.0135, 60, 46, lambda q: np.hypot(q[:, 0] - a, q[:, 1] - b) - r); face = face.split(lambda p, u: p[:, 1] - upper(p[:, 0]) + .001)[0]; frame = [slats(on_nose, GE, .770, (B0 + .0022,), .018, .0046, 0, -.0005, .04), boxb(on_nose, GE + .002, .652, -.010, .0050, .160, .020, .0015), boxb(on_nose, .7685, .660, -.010, .0050, .166, .020, .0015)]
    lid = flat([(GE, upper(GE) - .0235), (.768, upper(.768) - .0060), (.768, upper(.768) + .001), (GE, upper(GE) + .001)], -.030, .0050, .0016); A, B = lid.split(lambda p, u: p[:, 0] - .61); C, D = B.split(lambda p, u: p[:, 0] - .69); funnel, chrome, bulb, glass, at = eye(on_nose, a, b, r, 5.0)
    add('head_house', cat(bend(face, on_nose), *frame, funnel).both(), 'lamp_black'); add('head_lid', cat(*[bend(q, on_nose) for q in (A, C, D)]).both(), 'black_gloss'); add('head_reflector', chrome.both(), 'chrome'); add('head_bulb', bulb.both(), 'emit_head'); add('head_lens', glass.both(), 'lens')
    # Amber corner lamp with ribs
    a0 = .7765; hi_ = lambda q: upper(q) - .0050; end = lambda z: np.interp(z, [B0, .612, .700, .765], [.782, .8330, .8400, .815]); q = plate(0, 1, 0, 1, -.0030, 16, 9); P = q.P.copy(); z = B0 + .003 + P[..., 1] * (hi_(.79) - B0 - .003); P[..., 0], P[..., 1] = a0 + P[..., 0] * (end(z) - a0), z; amber = bend(Soup(P, q.N, q.U), on_nose); ribs3 = [bend(box((a0 + end(z)) / 2, z, -.0014, end(z) - a0, .0016, .0032), on_nose) for z in np.linspace(B0 + .026, hi_(.79) - .022, 6)]; add('head_indicator', cat(amber, wall(amber.edges(), along=.014), *ribs3).both(), 'lens_orange')
    # The badge on its own dark shield
    sh = rounded([(-.056, .586), (.056, .586), (.060, .640), (.060, upper(.06) - .004), (-.060, upper(.06) - .004), (-.060, .640)], [.02, .02, .01, .008, .008, .01], 5); add('nose_shield', bend(flat(sh, -.030, .0010, .0020), on_nose), 'black_gloss'); e = I.emblem(.096, .0032, .0007); c = on_nose(np.array([[0, .6500, .0008]]))[0]; up = on_nose(np.array([[0, .70, .0008]]))[0] - on_nose(np.array([[0, .60, .0008]]))[0]; add('badge_nose', I.place(e, c, np.cross([0, 1, 0], up) * -1 if np.cross([0, 1, 0], up)[0] < 0 else np.cross([0, 1, 0], up), up), 'alu')
    return at

def tail():
    """Dark band from lamp to lamp, closed by slats; every lamp has an outer red cell with an upright pair of brake lights and a clear and amber cell inside."""
    T, H = .714, .905; m = (T + H) / 2; h = (H - T) / 2; zs = np.linspace(T + .0165, H - .0120, 6); e0, e1 = .432, .843
    add('tail_slats', slats(on_tail, 0, e0 - .010, zs, .020, .0095, .004, -.005).both(), 'black_gloss'); add('tail_core', cat(bend(plate(0, .866, T - .006, H + .006, -.036, 40, 2), on_tail), boxb(on_tail, e0 - .006, m, -.012, .008, 2 * h, .022, .001)).both(), 'black_plastic')
    cells = {'rev': (.4875, .0445), 'amb': (.5845, .0445), 'main': (.7385, .1000)}; walls = [boxb(on_tail, a, m, -.018, .006, 2 * h, .032) for a in (.4395, .5360, .6330, .8420)] + [slats(on_tail, .436, .848, (z,), .032, .004, 0, -.002, .035) for z in (T + .002, H - .002)]
    bars = [slats(on_tail, .436, .846, (z,), .012, .0060, 0, .0050, .035) for z in (T + .066, T + .128)]; add('tail_frame', cat(*walls, *bars).both(), 'lamp_black'); add('tail_house', cat(*[bend(dish(a, m, ha, h - .006, .020, -.013, e=9, m=6), on_tail) for a, ha in cells.values()]).both(), 'chrome')
    a, ha = cells['main']; up = [bend(box(a + q, m, -.0165, .030, .146, .013, .005), on_tail) for q in (-.036, .036)]; tl = [tubeb([(a + q, m - .072, -.0165), (a + q, m + .072, -.0165)], .0075, 8, on_tail) for q in (-.082, .082)]; add('tail_light', cat(*tl).both(), 'emit_tail'); add('brake_light', cat(*up).both(), 'emit_brake')
    r = plate(e0 + .004, .8400, T + .003, H - .003, -.003, 26, 53); n_ = r.N.copy(); n_[..., 1] = .30 * np.sin((r.P[..., 1] - T) / .012 * 2 * math.pi); r = Soup(r.P, n_ / np.linalg.norm(n_, axis=-1, keepdims=True), r.U); red, rest = r.split(lambda p, u: .6330 - p[:, 0]); amb, rev = rest.split(lambda p, u: .5360 - p[:, 0])
    add('tail_lens', cat(bend(red, on_tail), wall(near(bend(red, on_tail).edges(), lambda p, u: when(p[:, 1] > .74, 0 * p[:, 0])), along=.012)).both(), 'lens_red'); add('tail_lens_o', bend(amb, on_tail).both(), 'lens_orange'); add('tail_lens_w', bend(rev, on_tail).both(), 'lens'); add('tail_bulbs', cat(*[ball(0, 0, 0, .014).move(*on_tail(np.array([[a, m, -.020]]))[0]) for a in (cells['rev'][0], cells['amb'][0])]).both(), 'chrome')
    sh = rounded([(-.054, .752), (.054, .752), (.058, .80), (.058, .872), (-.058, .872), (-.058, .80)], [.02, .02, .01, .008, .008, .01], 5); add('tail_shield', bend(flat(sh, -.030, .0010, .0020), on_tail), 'black_gloss'); w = [on_tail(np.array([[0, z, .0008]]))[0] for z in (.76, .8130, .86)]; up = w[2] - w[0]; n = np.cross(up, [0, 1, 0]); n = n * np.sign(-n[0]); add('badge_tail', I.place(I.emblem(.092, .0032, .0007), w[1], n, up), 'alu')

def bumpers():
    """In front a deep dam with a ledge for the six lamps, a slatted mouth and brake ducts; behind a box with two outlets for the hot air of the coolers."""
    dark = []; sF = dense(BUMPF.line, [(0, 3, .028), (3, 6, .018), (6, 9, .022)]); f = BUMPF.sheet(sF, [1, 1, 3, 1, 1, 4, 4, 1, 1], [3, 3, 3, 3, 3, 3, 3, 2]); L = lambda u: BUMPF.L(u[:, 0])
    INT = rounded([(-1, .236), (.520, .236), (.575, .300), (.560, .362), (-1, .362)], [.01, .012, .012, .010, .01]); DUCT = rounded([(.640, .262), (.830, .262), (.838, .352), (.652, .352)], .010)
    for poly in (INT, DUCT): g = lambda p, u, q=poly: when((p[:, 2] > .215) & (p[:, 2] < .39), poly_sdf(np.c_[L(u), p[:, 2]], q)); a, f, w = opening(f, g, vec=(-.048, 0, 0)); dark.append(w)
    dark += [bend(plate(0, .88, .215, .378, -.050, 34, 3), on_bump), boxb(on_bump, .607, .305, -.030, .055, .130, .03)]
    add('intake_slats', cat(slats(on_bump, 0, .556, np.linspace(.262, .338, 3), .026, .0100, .005, -.012)).both(), 'black_gloss'); add('intake_mesh', bend(meshflat([(0, .232), (.572, .232), (.572, .366), (0, .366)], .0125, .0016), lambda q: on_bump(q + [0, 0, -.038])).both(), 'steel')
    c = on_bump(np.array([[.745, .307, -.012]]))[0]; hose = [lathe([(.037, 0), (.040, .004), (.043, 0), (.043, 0), (.041, -.05)], 26).rot('z', -90).rot('z', 26).move(*(c + [0, q * .046 - .002, 0])) for q in (0,)] + [lathe([(.037, 0), (.035, -.044)], 26, inward=True).rot('z', -90).rot('z', 26).move(*(c + [0, -.002, 0]))]; add('ducts', cat(*hose).both(), 'black_gloss')
    lip, f = f.split(lambda p, u: p[:, 2] - .2275); dark.append(lip.split(AF.f_open())[1]); prof = [(.060, .2290, 0), (-.022, .2280, .003), (-.034, .2225, .003), (-.032, .2140, .003), (.060, .2090, 0)]; k = BUMPF.sheet(dense(BUMPF.line, [(0, 3, .04), (3, 7.4, .02)]), [1, 1, 1, 1], [2, 2, 2], prof); dark.append(k.split(lambda p, u: AF.f_open(.012)(p * [1, 1, 0] + [0, 0, .3]))[1])
    r = BUMPR.sheet(dense(BUMPR.line, [(0, 3, .030), (3, 6, .018), (6, 9, .022)]), [1, 1, 4, 4, 1, 1], [3, 3, 3, 3, 2])
    VAL = rounded([(-1, .20), (.640, .20), (.610, .420), (-1, .420)], .014); g = lambda p, u: when(p[:, 0] < -1.9, poly_sdf(np.c_[BUMPR.L(u[:, 0]), p[:, 2]], VAL)); a, r, w = opening(r, g, vec=(.030, 0, 0)); a = a.move(.030); EX.around(a.both()); dark += [w, a, a.move(.004).flip()]
    OUT = rounded([(.700, .440), (.905, .440), (.960, .625), (.715, .625)], .012); g = lambda p, u: when((p[:, 0] < -1.6) & (p[:, 2] > .425), poly_sdf(np.c_[BUMPR.L(u[:, 0]), p[:, 2]], OUT)); a, r, w = opening(r, g, .030); dark += [w, a.offset(-.030)]; add('outlet_slats', slats(on_bumpR, .690, .972, np.linspace(.468, .604, 5), .022, .0085, .005, -.004, .03).split(lambda p, u: poly_sdf(np.c_[BUMPR.L(5.) * 0 + arc_of(p), p[:, 2]], OUT) - .004)[0].both(), 'black_gloss')
    out = []
    for q, A in ((f, AF), (r, AR)): g = A.f_open(); _, q, w = opening(q, g, vec=(0, -A.lip, 0)); big_ = A.f_open(.040 if A is AF else .075); _, q = q.split(lambda p, u: np.max([big_(p), p[:, 1] - (FLANK - A.lip), (.505 if A is AF else .585) - p[:, 2]], 0)); out += [q, w]
    add('bumpers', cat(*out).both(), 'paint', round_uv); return dark
def arc_of(p):
    """Way along the plan line of the rear bumper for points close to it."""
    q = plan(BUMPR.line, BUMPR._t)[0]; from scipy.spatial import cKDTree; return BUMPR._l[cKDTree(q).query(np.c_[p[:, 0], np.abs(p[:, 1])])[1]]

VENTS = [rounded([(1.255, -.075), (1.255, -.330), (1.800, -.365), (1.800, -.075)], .010), rounded([(1.255, .075), (1.255, .330), (1.455, .343), (1.455, .075)], .010)]   # the radiator lies beside the engine on the right, the turbo further back on the left
def bonnet():
    """Lid with a raised middle that widens towards the eyes, and two slatted outlets of different length."""
    yd = lambda x: np.interp(x, [.74, 2.06], [.375, .485]); fade = lambda x: smooth(2.035, 1.93, x) * smooth(.80, .86, x); wd = .026; H = .0155
    xs = np.unique(np.r_[np.linspace(.735, .87, 7), np.linspace(.87, 1.86, 24), np.linspace(1.86, 2.068, 14)]); vs = np.unique(np.r_[np.linspace(0, 1, 14), 1 + np.linspace(0, 1, 9), 2 + np.linspace(0, 1, 13)])
    def ramp(t): e = .16; t = np.clip(t, -e, 1 + e); return np.where(t < e, (t + e) ** 2 / (4 * e), np.where(t > 1 - e, 1 - (1 + e - t) ** 2 / (4 * e), t))
    W = .80
    def pt(x, v): y0 = yd(x); y = np.where(v < 1, v * (y0 - wd / 2 - .005), np.where(v < 2, y0 - wd / 2 - .005 + (v - 1) * (wd + .010), y0 + wd / 2 + .005 + (v - 2) * (W - y0 - wd / 2 - .005))); h = H * fade(x) * (1 - ramp((y - y0 + wd / 2) / wd)); return np.stack([x, y, top(x, y) + h], -1)
    X, V = np.meshgrid(xs, vs, indexing='ij'); P = pt(X, V); e = 1e-4; du = pt(X + e, V) - pt(X - e, V); dv = pt(X, V + e) - pt(X, V - e); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True); N[:, 0, 1] = 0; N[:, 0] /= np.linalg.norm(N[:, 0], axis=-1, keepdims=True); b = fix(grid(P, N))
    def v_of(x, y): y0 = yd(x); a, c = y0 - wd / 2 - .005, wd + .010; y = np.abs(y); return np.where(y < a, y / a, np.where(y < a + c, 1 + (y - a) / c, 2 + (y - a - c) / (W - a - c)))
    hz = lambda x, y: pt(np.asarray(x, float), v_of(x, y))[..., 2]; g = lambda p, u: f_bonnet(p, u) + GAP; b, _ = b.split(g); ed = inner(near(b.edges(), g)); edge = wall(ed, along=.016).both(); BACKING.append(backing(ed, .014, .016)); b = b.both(); lou, tray = [], []
    for k, V_ in enumerate(VENTS):
        sg = -1 if k == 0 else 1; fv = lambda p, u: poly_sdf(xy(p), V_); _, b, w = opening(b, fv, vec=(0, 0, -.030)); edge = edge + w; x0, x1 = V_[:, 0].min(), V_[:, 0].max(); n = int((x1 - x0) / .0365)
        for x in np.linspace(x0 + .024, x1 - .020, n):
            y1 = float(np.interp(x, [1.255, 1.800], [.330, .365])) - .002; y = sg * np.linspace(.0765, y1, 7); z = hz(np.full(7, x), y); pr = [(.013, -.0015), (-.002, .0010), (-.024, -.013), (-.024, -.0155), (-.003, -.0025), (.013, -.0045), (.013, -.0015)]; s = grid(np.stack([np.stack([np.full(7, x + a), y, z + c], 1) for a, c in pr], 1)); lou.append(fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)))
        G = np.stack(np.meshgrid(np.linspace(x0 - .02, x1 + .02, 9), sg * np.linspace(.055, .385, 4), indexing='ij'), -1); tray.append(fix_up(grid(np.concatenate([G, (top(G[..., 0], G[..., 1]) - .034)[..., None]], -1))))
    add('bonnet', cat(b, edge), 'paint', paint_uv); add('bonnet_slats', cat(*lou), 'black_gloss'); add('vent_tray', cat(*tray), 'black_plastic'); return hz

def sills():
    """Straight box between the arches, with a sharp upper edge and its own screwed flange."""
    x = np.linspace(.640, -.625, 21); y = sidey(x, np.full(21, .385)); c = lambda yy, z: np.c_[x, np.broadcast_to(yy, x.shape), np.full(21, z)]
    V = np.stack([c(y - .004, .394), c(y + .0030, .3935), c(sidey(x, np.full(21, .372)) + .0032, .374), c(.8900, .344), c(.8960, .224), c(.872, .204), c(.70, .214)], 1); return loft(V, np.tile([0, .0012, .003, .004, .006, .006, 0], (21, 1)), rows([1, 1, 2, 3, 1, 1], [2, 2, 3, 3, 3]), (0, 1, 0)), np.c_[x, sidey(x, np.full(21, .384)) + .0034, np.full(21, .384)]

rib = GREEN.rib; ax_ = lambda z: float(rib(4.05, z)[0]); cx_ = lambda z: float(rib(10.95, z)[0])
GF = rounded([(ax_(.965) - .050, .962), (-.440, .985), (-.448, 1.283), (ax_(1.283) - .046, 1.283)], [.016, .014, .014, .028]); GR = rounded([(-.520, .990), (cx_(1.005) + .150, 1.004), (cx_(1.270) + .105, 1.270), (-.528, 1.284)], [.012, .014, .020, .012])
WIND = rounded([(-.660, .920), (.660, .920), (.522, 1.290), (-.522, 1.290)], [.03, .03, .035, .035]); REARW = rounded([(-.545, 1.040), (.545, 1.040), (.455, 1.283), (-.455, 1.283)], [.025, .025, .035, .035])
f_gF = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), GF)); f_gR = lambda p, u: when((p[:, 1] > .40) & (p[:, 0] < -.4), poly_sdf(xz(p), GR)); f_wind = lambda p, u: when(u[:, 0] < 4.6, poly_sdf(yz(p), WIND)); f_rear = lambda p, u: when(u[:, 0] > 9.8, poly_sdf(yz(p), REARW))

def glasshouse():
    """Pillars and glass. The rear side window is closed by the maker's slats: behind them the air for the coolers in the boot goes in."""
    g = fix(green_sheet(1.2)); black, gl, seal, lines = [], {}, [], {}
    for nm, f, wd in (('wind', f_wind, .020), ('rearw', f_rear, .022), ('sideF', f_gF, .010), ('gill', f_gR, .0)):
        a, g = g.split(f); lp, ln, cl = chain(near(g.edges(), f)); q = lp + ln * .0008; q = slim(even(np.vstack([q, q[:1]]) if cl else q, .010)); lines[nm] = (q[:-1] if cl else q, cl)
        if nm == 'gill': black += [wall(inner(near(g.edges(), f)), along=.030), a.offset(-.032)]; continue
        c, b = a.split(lambda p, u: f(p, u) + wd); gl[nm] = c.offset(-.0030); black += [b.offset(-.0030), wall(inner(near(g.edges(), f)), along=.0175)]
    bp, g = g.split(lambda p, u: when((p[:, 1] > .5) & (p[:, 2] > .97), poly_sdf(xz(p), [(-.434, .90), (-.528, .90), (-.534, 1.290), (-.442, 1.290)]))); black.append(bp.offset(-.0015))
    add('pillars', lighter(g.both(), green_uv), 'paint')
    for k, v in gl.items(): add('glass_' + k, v.both(), 'glass_front' if k == 'wind' else 'glass')
    gill = []
    for z in np.linspace(1.018, 1.258, 7): # slats that lean outwards at the bottom, each cut to the outline
        x0, x1 = -.524, float(np.interp(z, [1.004, 1.270], [cx_(1.005) + .150, cx_(1.270) + .105])) + .004; x = np.linspace(x0, x1, 8); pr = [(-.0035, .017), (-.0010, .015), (-.0010, .012), (-.022, -.012), (-.0245, -.012), (-.0245, -.009), (-.0035, .017)]; s = grid(np.stack([np.stack([x, glassy(x, np.full(8, z)) + o, np.full(8, z - h)], 1) for o, h in pr], 1)); gill.append(fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)))
    add('gill_slats', cat(*gill).both(), 'black_gloss')
    for nm in ('sideF', 'gill'): q, cl = lines[nm]; seal.append(tube(q, .0046, 6, closed=cl).both())
    for nm in ('wind', 'rearw'): q, cl = lines[nm]; q[[0, -1], 1] = 0; seal.append(tube(q, .0060, 6, caps=False).both())
    add('seals', cat(*seal), 'black_plastic')
    s = np.r_[np.full(16, 4.35), np.linspace(4.35, 10.6, 34)[1:-1], np.full(14, 10.6)]; w = np.r_[np.linspace(.20, 2.86, 16), np.full(32, 2.90), np.linspace(2.86, .20, 14)]; P = np.stack([GREEN.pt(np.array([a]), np.array([b]))[0, 0] for a, b in zip(s, w)]); _, nr = plan(GREEN.B, s); P = P + np.c_[nr * .0035, np.zeros(len(P))]; P = slim(curve(P, 160)); add('gutter', tube(P, .0052, 7).both(), 'black_gloss')
    p, nr = plan(GREEN.B, np.linspace(0, 14, 90)); z = top(p[:, 0], p[:, 1]); q = np.c_[p + nr * .0025, z + .003]; q[0, 1] = q[-1, 1] = 0; add('belt', cat(tube(slim(q), .0070, 8, caps=False)).both(), 'black_plastic'); return black

def louvres(A, soup, sg):
    """Slots through the outer face of an arch beside the wheel, sg = -1 behind it, 1 in front of it. Gives the soup and what is dark in them."""
    dark = []; O, G = A.path(400); k = (G[:, 0] - A.cx) * sg > .3; gx = lambda z: np.interp(z, *[q[np.argsort(G[k][:, 1])] for q in (G[k][:, 1], G[k][:, 0])]); k2 = (O[:, 0] - A.cx) * sg > .2; ox = lambda z: np.interp(z, *[q[np.argsort(O[k2][:, 1])] for q in (O[k2][:, 1], O[k2][:, 0])])
    for z in np.arange(.286, .740, .0560):
        z1 = z + .030; a0, a1, b0, b1 = ox(z) + sg * .019, ox(z1) + sg * .019, gx(z) - sg * .030, gx(z1) - sg * .030
        if (b0 - a0) * sg < .034 or z1 > .745: continue
        poly = rounded([(a0, z), (b0, z + .010), (b1, z1 + .010), (a1, z1)], .006, 4); hole, soup, w = punch(soup, poly, xz, lambda m: m[:, 1] > .84, vec=(sg * .004, -.022, .004)); dark += [hole.move(sg * .004, -.022, .004), w]
    return soup, dark

def build():
    paint, dark, gloss, side, screws = [], [], [], [], []; body = fix(body_sheet(1.25)); _, body = body.split(lambda p, u: np.where(p[:, 2] > .89, poly_sdf(xy(p), HULL) + .030, big)); _, body = body.split(lambda p, u: np.where((p[:, 0] > 1.62) & (p[:, 2] < .60), p[:, 2] - .53, big)); _, body = body.split(lambda p, u: np.where((p[:, 0] < -1.60) & (p[:, 2] < .72), p[:, 2] - .64, big))
    # Box arches replace the plain side round the wheels
    for A in (AF, AR):
        _, body = body.split(A.f_box()); b, O, line_ = A.build(sidey); screws.append(line_); e = b.edges(); zz = A.z0 if A is AF else A.z1; k = (np.abs(e[0][..., 2] - zz) < 1e-4).all(1); side.append(wall((e[0][k], e[1][k], e[2][k]), along=.030)); b, dk = louvres(A, b, -1 if A is AF else 1); side.append(b); dark += dk
        Oh = A.path(60, z0=.275 if A is AF else .206, z1=.206 if A is AF else .365)[0]; O = np.c_[Oh[:, 0], flank(*Oh.T), Oh[:, 1]]; c0 = np.array([A.cx, 0, A.zc]); e = O - [0, A.lip, 0]; gr = np.where(e[:, 2] > A.zc, .050 if A is AF else .075, .020 + 0 * e[:, 0]); d = (e - c0) * [1, 0, 1]; d /= np.linalg.norm(d, axis=1, keepdims=True); h1 = e + d * (.012 if A is AF else gr[:, None] * .72); h1[:, 1] = .884; h = e + d * gr[:, None]; h[:, 1] = .790; ins = h.copy(); ins[:, 1] = .45; lo = ins.copy(); lo[:, 2] = np.minimum(lo[:, 2], .21); hub = c0 + [0, .64, 0]
        dark += [outward(grid(np.stack([e, h1], 1)), (0, .5, 0), -1), outward(grid(np.stack([h1, h], 1)), hub, -1), outward(grid(np.stack([h, ins], 1)), hub, -1), fix(grid(np.stack([ins, lo], 1), np.tile([0, 1.0, 0], (len(e), 2, 1)))), tube(slim(O + [0, -.0015, 0]), .0042, 6)]
    s, line_ = sills(); side.append(s); screws.append(line_[1:-1]); dark += bumpers()
    a, body, w = opening(body, f_nose, .042); gloss.append(w); a, body, w = opening(body, f_tail, .038); gloss.append(w); eye_at = nose(); tail()
    _, body = body.split(lambda p, u: f_bonnet(p, u) - GAP); paint.append(wall(inner(near(body.edges(), lambda p, u: f_bonnet(p, u) - GAP)), along=.016)); a, body, w = opening(body, f_cowl, vec=(0, 0, -.012)); dark += [w, a.move(0, 0, -.012)]; a, body, w = opening(body, f_deck, vec=(0, 0, -.030)); dark += [w, a.move(0, 0, -.030)]; decks(); bonnet()
    for f in (f_door, f_boot): a, body = panel(body, f); paint.append(a)
    paint.append(body); whole = cat(*paint).both(); a, whole = panel(whole, f_fuel); add('body', whole + a, 'paint', body_uv); add('blisters', lighter(cat(*side), None, 3, .0002, 1.0).both(), 'paint', sgn_side_uv); fasten(screws)
    black = glasshouse(); add('surrounds', lighter(cat(*black, *gloss), None, 4, .0003, 1.2).both(), 'black_gloss'); add('dark', plain(EX.pierce(cat(*dark, *BACKING).both())), 'black_plastic'); return eye_at

def decks():
    """Slats across the deck behind the rear window."""
    out = []
    for x in np.linspace(-1.272, -1.412, 5):
        y = np.linspace(0, .464 if x < -1.335 else float(np.interp(-x, [1.262, 1.335], [.300, .466])), 9); z = top(np.full(9, x), y); pr = [(.012, -.0050), (-.002, -.0010), (-.020, -.014), (-.020, -.0165), (-.003, -.0045), (.012, -.0080), (.012, -.0050)]; s = grid(np.stack([np.stack([x + a + 0 * y, y, z + c], 1) for a, c in pr], 1)); out.append(fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)))
    add('deck_slats', cat(*out).both(), 'black_gloss')
def fasten(lines):
    """Screws in the flanges of arches and sills, every ten centimetres."""
    out = []
    for q in lines:
        p = even(q, .098); p = [c for c in p[1:-1] if not (c[0] > WB and c[2] < .640) and not (c[0] < -WB and c[2] < .745)]
        for c in p: e = .004; n = np.array([-(sidey(c[0] + e, c[2]) - sidey(c[0] - e, c[2])) / (2 * e), 1, -(sidey(c[0], c[2] + e) - sidey(c[0], c[2] - e)) / (2 * e)]); out.append(turnto(BOLT, n).move(*c))
    add('arch_screws', cat(*out).both(), 'steel')
