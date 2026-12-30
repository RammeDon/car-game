"""Number 63, "Fang", outside skin: the maker's mask on a low nose, three cooler mouths, screwed arches, windows like a long tooth, slatted engine lid,
and a dark band with one round lamp at each end across the tail."""
from shape import *
from exhaust import System
from thin import lighter, plain

# Two pipes side by side on the right; the silencer lies behind the engine, where there is hardly any way left
EX = System(tips=[(-2.176, -.372, .338), (-2.176, -.462, .338)], r=.0385, slash=0, gap=.0185, collar=.0100, can=((-2.035, -.415, .346), (-1.735, -.350, .342), (.118, .070)),
            run=[(-1.660, -.260, .318), (-1.570, -.190, .292), (-1.450, -.160, .282), (-1.300, -.150, .282), (-1.180, -.150, .290)], flange_at=.52, hang=[((-1.985, -.330, .340), .437)], shields=((.12, .40),), ring=.072)
body_uv = sheet_uv(4.35, 17.45, 11.5)
def green_uv(P, N, U): m = U.reshape(-1, 3, 2).mean(1); side = ((m[:, 0] > 3.8) & (m[:, 0] < 11.0) & (m[:, 1] < 2.95)).repeat(3); return pick(P, N, U, side, np.zeros(len(P), bool))

# ---- Outlines on nose and tail, in (way along the plan line, height) ----
on_nose, on_tail, on_bump, on_bumpR = BODY.nose, BODY.tail, BUMPF.on, BUMPR.on; LP, LTOT = BODY.L, BODY.total
B0, T0, RISE = .474, .612, .058; EYE = (.602, .5580, .0765); upper = lambda a: T0 + RISE * np.minimum(np.abs(a), .62)
NOSE_P = [(-1, B0), (.735, B0), (.790, .505), (.800, .585), (.765, upper(.8) - .006), (.62, upper(.62)), (-1, T0 - RISE)]; T1, T2 = .686, .820; TAIL_P = [(-1, T1), (.800, T1), (.822, .706), (.822, .800), (.800, T2), (-1, T2)]
f_nose = lambda p, u: when((p[:, 0] > 1.5) & (p[:, 2] < .68), poly_sdf(np.c_[LP(u[:, 0]), p[:, 2]], NOSE_P, .008)); f_tail = lambda p, u: when((p[:, 0] < -1.5) & (p[:, 2] < .90), poly_sdf(np.c_[LTOT - LP(u[:, 0]), p[:, 2]], TAIL_P, .012))
DOOR = rounded([(.606, .386), (.620, .62), (.600, .88), (.535, 1.06), (-.506, 1.06), (-.506, .60), (-.500, .386)], [.045, .09, .10, .01, .01, .05, .045])
f_door = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), DOOR))
_s = np.linspace(0, 6.6, 70); _p, _n = plan(BODY.line, _s); _f = _p - _n * (.030 + .020 * smooth(3.5, 5.2, _s))[:, None]; _r = curve([(1.020, .716), (1.055, .60), (1.085, .42), (1.105, .20), (1.110, 0)], 30); _f = np.vstack([_f, [(1.30, float(BODY.sidey(1.30, .78)) - .046), (1.14, .722)]])
BONNET = np.concatenate([_f, _r]); BONNET = np.concatenate([BONNET, (BONNET * [1, -1])[::-1][1:-1]]); f_bonnet = lambda p, u: when((p[:, 2] > .60) & (p[:, 0] > .7), poly_sdf(xy(p), BONNET))
_g = plan(GREEN.B, np.linspace(0, 14, 110))[0]; HULL = np.concatenate([_g, (_g * [1, -1])[::-1]]); f_cowl = lambda p, u: when((p[:, 2] > .84) & (p[:, 0] > .7), np.maximum(np.maximum(-poly_sdf(xy(p), BONNET) + .008, p[:, 0] - 1.20), np.abs(p[:, 1]) - .620))
def lid_v(p): return np.where((p[:, 0] < -2.02) & (p[:, 2] < .876), p[:, 2], .884 + (p[:, 0] + 2.098))     # the lid goes over the edge of the tail
_l = [(-.560, 1.445), (-.500, 1.395), (.500, 1.395), (.560, 1.445), (.640, 1.15), (.655, .8340), (-.655, .8340), (-.640, 1.15)]; LID = rounded(_l, [.03, .04, .04, .03, .05, .02, .02, .05]); f_lid = lambda p, u: when((p[:, 0] < -1.5) & (p[:, 2] < .99), poly_sdf(np.c_[p[:, 1], lid_v(p)], LID))
GRID = [rounded([(-1.745, sg * .045), (-1.745, sg * .480), (-1.965, sg * .500), (-1.965, sg * .045)], .010) for sg in (1, -1)]     # two fields of slats in the engine lid

def eye_front(): return eye(on_nose, *EYE, 4.0, .034)[4]
def nose():
    """The mask: four slats that climb towards the brows, the wolf in the middle, one round eye on each side, a smoked slit of an indicator at the ends."""
    a, b, r = EYE; n = 4; zl = [(B0 + .0170 + f * (T0 - .0110 - B0 - .0170), f * RISE) for f in np.linspace(0, 1, n)]; GE, HE = .498, .7215
    add('nose_slats', cat(*[slats(on_nose, 0, GE, (z,), .030, .0105, .006, -.006, .045, k) for z, k in zl]).both(), 'black_gloss'); mesh = meshflat([(0, B0), (GE, B0), (GE, .645), (0, .645)], .0125, .0016); add('nose_mesh', bend(mesh.split(lambda p, u: p[:, 1] - upper(p[:, 0]) + .002)[0], lambda q: on_nose(q + [0, 0, -.036])).both(), 'steel')
    add('nose_core', cat(bend(plate(0, .520, B0 - .004, .652, -.044, 24, 3), on_nose), bend(plate(.715, .810, B0 - .004, .660, -.032, 12, 3), on_nose), *[boxb(on_nose, q, .550, -.030, .004, .150, .012) for q in (.165, .330)]).both(), 'black_plastic')
    face = framed([(GE, B0), (HE, B0), (HE, upper(HE) - .001), (.62, upper(.62) - .001), (GE, upper(GE) - .001)], a, b, r, -.0135, 60); frame = [slats(on_nose, GE, HE, (B0 + .0022,), .018, .0046, 0, -.0005, .04), boxb(on_nose, GE + .002, .558, -.010, .0050, .162, .020, .0015), boxb(on_nose, HE, .563, -.010, .0050, .164, .020, .0015)]
    lid = flat([(GE, upper(GE) - .0230), (HE, upper(HE) - .0050), (HE, upper(HE) + .001), (GE, upper(GE) + .001)], -.030, .0050, .0016); A, B = lid.split(lambda p, u: p[:, 0] - .575); C, D = B.split(lambda p, u: p[:, 0] - .65); funnel, chrome, bulb, glass, at = eye(on_nose, a, b, r, 4.0, .034)
    add('head_house', cat(bend(face, on_nose), *frame, funnel).both(), 'lamp_black'); add('head_lid', cat(*[bend(q, on_nose) for q in (A, C, D)]).both(), 'black_gloss'); add('head_reflector', chrome.both(), 'chrome'); add('head_bulb', bulb.both(), 'emit_head'); add('head_lens', glass.both(), 'lens')
    a0 = .7300; hi_ = lambda q: upper(q) - .0060; end = lambda z: np.interp(z, [B0, .505, .585, .645], [.742, .7850, .7930, .772]); q = plate(0, 1, 0, 1, -.0030, 12, 9); P = q.P.copy(); z = B0 + .004 + P[..., 1] * (hi_(.75) - B0 - .004); P[..., 0], P[..., 1] = a0 + P[..., 0] * (end(z) - a0), z; amber = bend(Soup(P, q.N, q.U), on_nose); add('head_indicator', cat(amber, wall(amber.edges(), along=.014)).both(), 'lens_orange'); add('corner_ribs', cat(*[bend(box((a0 + end(z)) / 2, z, .0002, end(z) - a0 + .006, .0050, .0060), on_nose) for z in np.linspace(B0 + .036, hi_(.75) - .034, 4)]).both(), 'black_gloss')
    sh = rounded([(-.058, .484), (.058, .484), (.062, .54), (.062, upper(.06) - .004), (-.062, upper(.06) - .004), (-.062, .54)], [.02, .02, .01, .008, .008, .01], 5); add('nose_shield', bend(flat(sh, -.030, .0010, .0020), on_nose), 'black_gloss'); w = [on_nose(np.array([[0, z, .0008]]))[0] for z in (.51, .5470, .59)]; up = w[2] - w[0]; n_ = np.cross(up, [0, 1, 0]); add('badge_nose', I.place(I.emblem(.094, .0032, .0007), w[1], n_ * np.sign(n_[0]), up), 'alu')
    return at

LAMPS = [(.7540, .0520, 'red'), (.6410, .0400, 'amber'), (.5470, .0400, 'white')]
def tail():
    """The band goes on round the corner and holds the lamps like the mask holds the eyes: one big red one outside, two small ones beside it. Between them the hot air of the engine leaves through slats."""
    m = (T1 + T2) / 2; e0 = .4950; zs = np.linspace(T1 + .0160, T2 - .0130, 5); add('tail_slats', slats(on_tail, 0, e0 - .004, zs, .022, .0100, .005, -.005).both(), 'black_gloss'); add('tail_core', bend(plate(0, .826, T1 - .006, T2 + .006, -.040, 40, 2), on_tail).both(), 'black_plastic')
    cuts = [e0] + [(LAMPS[i][0] - LAMPS[i][1] + LAMPS[i + 1][0] + LAMPS[i + 1][1]) / 2 for i in (1, 0)] + [.8210]; face, chrome, tl, br = [], [], [], []; add('tail_frame', cat(*[slats(on_tail, e0 - .004, .824, (z,), .032, .0040, 0, -.002, .035) for z in (T1 + .002, T2 - .002)], boxb(on_tail, e0 - .003, m, -.012, .006, T2 - T1, .026)).both(), 'lamp_black'); lens = {}
    for (a, r, kind), a0, a1 in zip(LAMPS[::-1], cuts[:-1], cuts[1:]):
        poly = [(a0, T1 + .001), (a1, T1 + .001), (a1, T2 - .001), (a0, T2 - .001)]; f = framed(poly, a, m, r, -.0070, 40); e = bend(f, on_tail); face.append(e); th = np.linspace(0, 2 * math.pi, 41); X = lambda q, c: on_tail(np.stack([a + np.cos(th) * q, m + np.sin(th) * q, 0 * th + c], 1)); G = np.stack([X(r, -.0070), X(r - .0015, -.0110), X(r - .0030, -.0240)], 1); g = grid(G); c = G.mean((0, 1)); g = Soup(g.P, g.N * np.sign(((c - g.P) * g.N).sum(-1).mean()), g.U); face.append(fix(g))
        chrome += [bend(dish(a, m, r - .003, r - .003, .018, -.0235, n=36, m=5), on_tail), tube(X(r + .0006, -.0055)[:-1], .0022, 7, closed=True)]
        rr = np.array([0, .25, .5, .72, .88, 1.]) * (r - .0032); D = np.stack([X(q, -.0090 + .0065 * math.sqrt(max(0, 1 - (q / r) ** 2))) for q in rr], 1); g = grid(D); g = fix(Soup(g.P, g.N * np.sign(-g.N[..., :1].mean()), g.U)); k = np.stack([np.sin(g.P[..., 2] / .0065 * 2 * math.pi) * .22] * 3, -1) * [0, 0, 1.]; g = Soup(g.P, (g.N + k) / np.linalg.norm(g.N + k, axis=-1, keepdims=True), g.U); lens[kind] = g
        if kind == 'red': tl.append(tubeb([(a + math.cos(t) * r * .76, m + math.sin(t) * r * .76, -.0170) for t in th[:-1]], .0060, 8, on_tail, True)); br += [bend(ball(a, m, 0, r * .46, 22, 10).split(lambda p, u: -p[:, 2] + .004)[0].scale(1, 1, .42).move(0, 0, -.0230), on_tail)]; chrome.append(tubeb([(a + math.cos(t) * r * .56, m + math.sin(t) * r * .56, -.0190) for t in th[:-1:2]], .0022, 6, on_tail, True))
        else: chrome.append(ball(0, 0, 0, .0120).move(*on_tail(np.array([[a, m, -.028]]))[0]))
    add('tail_house', cat(*face).both(), 'lamp_black'); add('tail_reflector', cat(*chrome).both(), 'chrome'); add('tail_light', cat(*tl).both(), 'emit_tail'); add('brake_light', cat(*br).both(), 'emit_brake'); add('tail_lens', lens['red'].both(), 'lens_red'); add('tail_lens_o', lens['amber'].both(), 'lens_orange'); add('tail_lens_w', lens['white'].both(), 'lens')
    sh = rounded([(-.054, T1 + .010), (.054, T1 + .010), (.058, .74), (.058, T2 - .010), (-.058, T2 - .010), (-.058, .74)], [.02, .02, .01, .008, .008, .01], 5); add('tail_shield', bend(flat(sh, -.030, .0010, .0020), on_tail), 'black_gloss'); w = [on_tail(np.array([[0, z, .0008]]))[0] for z in (.71, .7520, .80)]; up = w[2] - w[0]; n_ = np.cross(up, [0, 1, 0]); add('badge_tail', I.place(I.emblem(.090, .0032, .0007), w[1], n_ * -np.sign(n_[0]), up), 'alu')

def mouth(on, L, soup, poly, x0, deep, name, zs, cells=.0125, lim=.45):
    """An opening in a bumper with turned-in edges, slats and a mesh behind them. Returns the bumper, dark parts, slats, mesh."""
    lo, hi = np.min(poly, 0), np.max(poly, 0); g = lambda p, u: when((p[:, 0] * x0 > 1.5) & (p[:, 2] < lim), poly_sdf(np.c_[L(u[:, 0]), p[:, 2]], poly)); _, soup, w = opening(soup, g, vec=(-deep * x0, 0, 0)); a0 = max(lo[0], 0) if lo[0] < 0 else lo[0]
    inside = lambda s, k=.0: s.split(lambda p, u: poly_sdf(p[:, :2], poly) - .004 + k)[0]; bars = bend(inside(slats(lambda q: q, a0, hi[0], zs, .026, .0095, .005, -.012, .03)), on); mesh = bend(inside(meshflat([(a0, lo[1]), (hi[0], lo[1]), (hi[0], hi[1]), (a0, hi[1])], cells, .0016)), lambda q: on(q + [0, 0, -.038])); return soup, [w], bars, mesh
def bumpers():
    """In front three mouths for the coolers that a car with its engine behind keeps in its cheeks; behind a box with outlets beside the wheels and a dark lower edge."""
    dark = []; f = BUMPF.sheet(dense(BUMPF.line, [(0, 3, .026), (3, 6, .018), (6, 9, .022)]), [1, 1, 1, 4, 4, 1, 1], [3, 3, 3, 3, 3, 2]); L = BUMPF.L; bars, mesh = [], []
    MID = rounded([(-1, .238), (.330, .238), (.388, .300), (.372, .384), (-1, .384)], [.01, .014, .014, .014, .01]); CHEEK = rounded([(.452, .300), (.500, .238), (.800, .238), (.842, .300), (.790, .392), (.468, .384)], .014)
    for poly, zs in ((MID, np.linspace(.268, .354, 3)), (CHEEK, np.linspace(.268, .358, 3))): f, w, b, m = mouth(on_bump, L, f, poly, 1, .048, 'x', zs); dark += w; bars.append(b); mesh.append(m)
    dark += [bend(plate(0, .90, .216, .402, -.050, 34, 3), on_bump), boxb(on_bump, .418, .312, -.030, .040, .150, .03)]; add('intake_slats', cat(*bars).both(), 'black_gloss'); add('intake_mesh', cat(*mesh).both(), 'steel')
    lip, f = f.split(lambda p, u: p[:, 2] - .2275); dark.append(lip.split(AF.f_open())[1]); prof = [(.060, .2290, 0), (-.012, .2280, .003), (-.026, .2225, .003), (-.024, .2140, .003), (.060, .2090, 0)]; k = BUMPF.sheet(dense(BUMPF.line, [(0, 3, .04), (3, 7.4, .02)]), [1, 1, 1, 1], [2, 2, 2], prof); dark.append(k.split(lambda p, u: AF.f_open(.012)(p * [1, 1, 0] + [0, 0, .3]))[1])
    r = BUMPR.sheet(dense(BUMPR.line, [(0, 3, .028), (3, 6, .018), (6, 9, .022)]), [1, 1, 1, 4, 3, 1, 1], [3, 3, 3, 3, 3, 2])
    VAL = rounded([(-1, .20), (.660, .20), (.620, .425), (-1, .425)], .016); g = lambda p, u: when(p[:, 0] < -1.9, poly_sdf(np.c_[BUMPR.L(u[:, 0]), p[:, 2]], VAL)); a, r, w = opening(r, g, vec=(.030, 0, 0)); a = a.move(.030); EX.around(a.both()); dark += [w, a, a.move(.004).flip()]
    OUT = rounded([(.745, .430), (.930, .430), (.975, .560), (.760, .575)], .014); r, w, b, m = mouth(on_bumpR, BUMPR.L, r, OUT, -1, .040, 'x', np.linspace(.458, .548, 4), lim=.62); dark += w + [bend(plate(.735, .985, .415, .59, -.044, 10, 3), on_bumpR)]; add('outlet_slats', b.both(), 'black_gloss'); add('outlet_mesh', m.both(), 'steel')
    out = []
    for q, A in ((f, AF), (r, AR)): g = A.f_open(); _, q, w = opening(q, g, vec=(0, -A.lip, 0)); big_ = A.f_open(.040 if A is AF else .075); _, q = q.split(lambda p, u: np.max([big_(p), p[:, 1] - (FLANK - A.lip), (.440 if A is AF else .575) - p[:, 2]], 0)); out += [q, w]
    add('bumpers', lighter(cat(*out).both(), round_uv), 'paint'); return dark

VENT = rounded([(1.500, 0), (1.420, .300), (1.560, .318), (1.655, .180), (1.655, -.180), (1.560, -.318), (1.420, -.300)], .010)
def bonnet():
    """Lid of the front boot: its middle lies lower than the wings, two folds run from the eyes to the pillars; one broad outlet for the middle cooler."""
    yd = lambda x: np.interp(x, [1.00, 2.08], [.585, .400]); fade = lambda x: smooth(2.050, 1.93, x) * smooth(1.10, 1.17, x); wd = .030; H = .0150
    xs = np.unique(np.r_[np.linspace(1.010, 1.18, 8), np.linspace(1.18, 1.88, 18), np.linspace(1.88, 2.090, 14)]); vs = np.unique(np.r_[np.linspace(0, 1, 15), 1 + np.linspace(0, 1, 9), 2 + np.linspace(0, 1, 11)]); W = .775
    def ramp(t): e = .16; t = np.clip(t, -e, 1 + e); return np.where(t < e, (t + e) ** 2 / (4 * e), np.where(t > 1 - e, 1 - (1 + e - t) ** 2 / (4 * e), t))
    def pt(x, v): y0 = yd(x); y = np.where(v < 1, v * (y0 - wd / 2 - .005), np.where(v < 2, y0 - wd / 2 - .005 + (v - 1) * (wd + .010), y0 + wd / 2 + .005 + (v - 2) * (W - y0 - wd / 2 - .005))); h = -H * fade(x) * (1 - ramp((y - y0 + wd / 2) / wd)); return np.stack([x, y, top(x, y) + h], -1)
    X, V = np.meshgrid(xs, vs, indexing='ij'); P = pt(X, V); e = 1e-4; du = pt(X + e, V) - pt(X - e, V); dv = pt(X, V + e) - pt(X, V - e); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True); N[:, 0, 1] = 0; N[:, 0] /= np.linalg.norm(N[:, 0], axis=-1, keepdims=True); b = fix(grid(P, N))
    def v_of(x, y): y0 = yd(x); a, c = y0 - wd / 2 - .005, wd + .010; y = np.abs(y); return np.where(y < a, y / a, np.where(y < a + c, 1 + (y - a) / c, 2 + (y - a - c) / (W - a - c)))
    hz = lambda x, y: pt(np.asarray(x, float), v_of(x, y))[..., 2]; g = lambda p, u: f_bonnet(p, u) + GAP; b, _ = b.split(g); ed = inner(near(b.edges(), g)); edge = wall(ed, along=.016).both(); BACKING.append(backing(ed, .014, .016)); b = b.both(); fv = lambda p, u: poly_sdf(xy(p), VENT); _, b, w = opening(b, fv, vec=(0, 0, -.028)); lou = []
    for x in np.linspace(1.452, 1.640, 6): # slats that follow the shape of the outlet
        y = np.linspace(-.330, .330, 15); xx = x - .10 * np.maximum(0, np.abs(y) - .02) * (1.655 - x) / .2; z = hz(xx, y); pr = [(.015, -.0015), (-.002, .0010), (-.028, -.013), (-.028, -.0155), (-.003, -.0025), (.015, -.0045), (.015, -.0015)]; s = grid(np.stack([np.stack([xx + a, y, z + c], 1) for a, c in pr], 1)); s = fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)); lou.append(s.split(lambda p, u: poly_sdf(xy(p), VENT) - .0005)[0])
    G = np.stack(np.meshgrid(np.linspace(1.40, 1.68, 6), np.linspace(-.34, .34, 9), indexing='ij'), -1); add('bonnet', lighter(cat(b, edge, w), paint_uv), 'paint'); add('bonnet_slats', cat(*lou), 'black_gloss'); add('vent_tray', fix_up(grid(np.concatenate([G, (top(G[..., 0], G[..., 1]) - .044)[..., None]], -1))), 'black_plastic'); return hz

def sills():
    """Box between the arches with its own screwed flange, rising towards the rear wheel."""
    x = np.linspace(.655, -.625, 21); up = .012 * smooth(.2, -.6, x); y = sidey(x, .385 + up); c = lambda yy, z: np.c_[x, np.broadcast_to(yy, x.shape), np.broadcast_to(z, x.shape)]
    V = np.stack([c(y - .004, .394 + up), c(y + .0030, .3935 + up), c(sidey(x, .374 + up) + .0032, .374 + up), c(.8720, .340 + up), c(.8800, .226), c(.856, .204), c(.70, .214)], 1); return loft(V, np.tile([0, .0012, .003, .004, .010, .006, 0], (21, 1)), rows([1, 1, 2, 3, 1, 1], [2, 2, 3, 3, 3]), (0, 1, 0)), np.c_[x, sidey(x, .384 + up) + .0034, .384 + up]

rib = GREEN.rib; ax_ = lambda z: float(rib(4.05, z)[0])
GF = rounded([(ax_(.950) - .055, .944), (-.462, .964), (-.470, 1.258), (ax_(1.258) - .050, 1.258)], [.016, .014, .014, .045]); GQ = rounded([(-.550, .967), (-.838, .984), (-.826, 1.196), (-.556, 1.249)], [.014, .014, .014, .014]); GILL = rounded([(-.876, .987), (-1.330, 1.016), (-1.318, 1.030), (-.866, 1.186)], [.012, .006, .006, .014])
WIND = rounded([(-.655, .888), (.655, .888), (.500, 1.266), (-.500, 1.266)], [.03, .03, .040, .040]); REARW = rounded([(-.420, 1.010), (.420, 1.010), (.395, 1.205), (-.395, 1.205)], [.030, .030, .040, .040])
f_gF = lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), GF)); f_gQ = lambda p, u: when((p[:, 1] > .40) & (p[:, 0] < -.4), poly_sdf(xz(p), GQ)); f_gR = lambda p, u: when((p[:, 1] > .30) & (p[:, 0] < -.7), poly_sdf(xz(p), GILL)); f_wind = lambda p, u: when(u[:, 0] < 4.6, poly_sdf(yz(p), WIND)); f_rear = lambda p, u: when(u[:, 0] > 10.4, poly_sdf(yz(p), REARW))

def glasshouse():
    """Screen, door and quarter windows, and behind them a slatted tip: the breath of the engine goes in where the tooth gets thin."""
    g = fix(green_sheet(1.2)); black, gl, seal, lines = [], {}, [], {}
    for nm, f, wd in (('wind', f_wind, .020), ('rearw', f_rear, .022), ('sideF', f_gF, .010), ('quarter', f_gQ, .012), ('gill', f_gR, .0)):
        a, g = g.split(f); lp, ln, cl = chain(near(g.edges(), f)); q = lp + ln * .0008; q = slim(even(np.vstack([q, q[:1]]) if cl else q, .010)); lines[nm] = (q[:-1] if cl else q, cl)
        if nm == 'gill': black += [wall(inner(near(g.edges(), f)), along=.030), a.offset(-.032)]; continue
        c, b = a.split(lambda p, u: f(p, u) + wd); gl[nm] = c.offset(-.0030); black += [b.offset(-.0030), wall(inner(near(g.edges(), f)), along=.0175)]
    for bar in ([(-.456, .90), (-.558, .90), (-.562, 1.262), (-.464, 1.268)], [(-.832, .90), (-.882, .90), (-.872, 1.196), (-.820, 1.204)]): bp, g = g.split(lambda p, u, q=bar: when((p[:, 1] > .40) & (p[:, 2] > .962), poly_sdf(xz(p), q))); black.append(bp.offset(-.0015))
    add('pillars', lighter(g.both(), green_uv), 'paint')
    for k, v in gl.items(): add('glass_' + k, lighter(v, None, 3, .0002, 1).both(), 'glass_front' if k == 'wind' else 'glass')
    gill = []; e0 = GILL
    for z in np.linspace(1.004, 1.158, 6):
        x = np.linspace(-.868, float(np.interp(z, [1.018, 1.186], [-1.326, -.880])), 9); pr = [(-.0035, .016), (-.0010, .014), (-.0010, .011), (-.022, -.012), (-.0245, -.012), (-.0245, -.009), (-.0035, .016)]; s = grid(np.stack([np.stack([x, glassy(x, np.full(9, z)) + o, np.full(9, z - h)], 1) for o, h in pr], 1)); s = fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)); gill.append(s.split(lambda p, u: poly_sdf(xz(p), GILL) - .001)[0])
    add('gill_slats', cat(*gill).both(), 'black_gloss')
    for nm in ('sideF', 'quarter', 'gill'): q, cl = lines[nm]; seal.append(tube(q, .0046, 6, closed=cl).both())
    for nm in ('wind', 'rearw'): q, cl = lines[nm]; q[[0, -1], 1] = 0; seal.append(tube(q, .0058, 6, caps=False).both())
    add('seals', cat(*seal), 'black_plastic'); p, nr = plan(GREEN.B, np.linspace(0, 14, 90)); z = top(p[:, 0], p[:, 1]); q = np.c_[p + nr * .0020, z + .002]; q[0, 1] = q[-1, 1] = 0; add('belt', cat(tube(slim(q), .0056, 7, caps=False)).both(), 'black_plastic'); return black

def engine_lid():
    """Slats in the two fields of the lid."""
    out = []
    for x in np.linspace(-1.768, -1.948, 7):
        y = np.linspace(.0465, float(np.interp(-x, [1.745, 1.965], [.480, .500])) - .002, 9); z = top(np.full(9, x), y); pr = [(.015, -.0040), (-.002, .0020), (-.022, .0045), (-.022, .0020), (-.003, -.0008), (.013, -.0075), (.015, -.0040)]; s = grid(np.stack([np.stack([x + a + 0 * y, y, z + c], 1) for a, c in pr], 1)); out.append(fix(Soup(s.P, s.N * np.sign(((s.N * (s.P - s.P.mean((0, 1)))).sum(-1)).mean()), s.U)))
    add('lid_slats', cat(*out).both(), 'black_gloss')
def fasten(lines):
    """Screws in the flanges of arches and sills."""
    out = []
    for q in lines:
        for c in even(q, .115)[1:-1]:
            if (c[0] > WB and c[2] < .530) or (c[0] < -WB and c[2] < .705): continue
            e = .004; n = np.array([-(sidey(c[0] + e, c[2]) - sidey(c[0] - e, c[2])) / (2 * e), 1, -(sidey(c[0], c[2] + e) - sidey(c[0], c[2] - e)) / (2 * e)]); out.append(turnto(BOLT, n).move(*c))
    add('arch_screws', cat(*out).both(), 'steel')

def build():
    paint, dark, gloss, side, screws = [], [], [], [], []; body = fix(body_sheet(1.25)); _, body = body.split(lambda p, u: np.where(p[:, 2] > .86, poly_sdf(xy(p), HULL) + .030, big)); _, body = body.split(lambda p, u: np.where((p[:, 0] > 1.62) & (p[:, 2] < .50), p[:, 2] - .440, big)); _, body = body.split(lambda p, u: np.where((p[:, 0] < -1.66) & (p[:, 2] < .69), p[:, 2] - .615, big))
    for A in (AF, AR): # box arches replace the plain side round the wheels
        _, body = body.split(A.f_box()); b, O, line_ = A.build(sidey); screws.append(line_); e = b.edges(); zz = A.z0 if A is AF else A.z1; k = (np.abs(e[0][..., 2] - zz) < 1e-4).all(1); side.append(wall((e[0][k], e[1][k], e[2][k]), along=.030)); b, dk = louvres(A, b, -1 if A is AF else 1); side.append(b); dark += dk
        Oh = A.path(60, z0=.275 if A is AF else .206, z1=.206 if A is AF else .365)[0]; O = np.c_[Oh[:, 0], flank(*Oh.T), Oh[:, 1]]; c0 = np.array([A.cx, 0, A.zc]); e = O - [0, A.lip, 0]; gr = np.where(e[:, 2] > A.zc, .046 if A is AF else .070, .020 + 0 * e[:, 0]); d = (e - c0) * [1, 0, 1]; d /= np.linalg.norm(d, axis=1, keepdims=True); h1 = e + d * (.012 if A is AF else gr[:, None] * .72); h1[:, 1] = .872; h = e + d * gr[:, None]; h[:, 1] = .772; ins = h.copy(); ins[:, 1] = .45; lo = ins.copy(); lo[:, 2] = np.minimum(lo[:, 2], .21); hub = c0 + [0, .64, 0]
        dark += [outward(grid(np.stack([e, h1], 1)), (0, .5, 0), -1), outward(grid(np.stack([h1, h], 1)), hub, -1), outward(grid(np.stack([h, ins], 1)), hub, -1), fix(grid(np.stack([ins, lo], 1), np.tile([0, 1.0, 0], (len(e), 2, 1)))), tube(slim(O + [0, -.0015, 0]), .0042, 6)]
    s, line_ = sills(); side.append(s); screws.append(line_[1:-1]); dark += bumpers()
    a, body, w = opening(body, f_nose, .042); gloss.append(w); a, body, w = opening(body, f_tail, .040); gloss.append(w); eye_at = nose(); tail()
    _, body = body.split(lambda p, u: f_bonnet(p, u) - GAP); paint.append(wall(inner(near(body.edges(), lambda p, u: f_bonnet(p, u) - GAP)), along=.016)); a, body, w = opening(body, f_cowl, vec=(0, 0, -.012)); dark += [w, a.move(0, 0, -.012)]; bonnet(); hole, body, w = opening(body, lambda p, u: when((p[:, 2] > .85) & (p[:, 0] < -1.6), poly_sdf(xy(p), GRID[0])), vec=(0, 0, -.026)); dark += [w, hole.move(0, 0, -.026)]; engine_lid()
    for f in (f_door, f_lid): a, body = panel(body, f); paint.append(a)
    paint.append(body); add('body', lighter(cat(*paint).both(), body_uv, 4.5, .0004, 1.6), 'paint'); add('blisters', lighter(cat(*side), None, 4, .0003, 1.4).both(), 'paint', sgn_side_uv); fasten(screws)
    black = glasshouse(); add('surrounds', lighter(cat(*black, *gloss), None, 4, .0003, 1.2).both(), 'black_gloss'); add('dark', plain(EX.pierce(cat(*dark, *BACKING).both())), 'black_plastic'); return eye_at
