"""Number 3: two clamshells, doors, glass, lamps and openings cut out of the skin; air boxes, slats over the engine, and what is seen through them."""
import shape as S
from kit import *
from exhaust import System
from shape import ARCH, FACE, WB, way, back, sill, when
A = Atlas(2.030, 1.400, .912, front=.690, rear=1.050, sqf=.80, sqr=.62)
A.place('plateL', .8560, .012, lambda x, y, z: (-1.40 - x, 1.46 - z)); A.place('plateR', .8560, .100, lambda x, y, z: (x + 2.08, 1.46 - z)); A.place('blade', .8560, .190, lambda x, y, z: (-1.46 - x, .50 - y))
BASE, SIGNAL, DARK, TITAN = patch(.9945, .490), patch(.9945, .470), patch(.9945, .450), patch(.9945, .430)     # flat patches of the atlas
# One pipe high in the dark tail panel; the engine sits right in front of it
EX = System(tips=[(-1.985, .235, .425)], r=.052, slash=0, gap=.018, collar=.009, can=((-1.850, .200, .420), (-1.600, .120, .410), (.112, .080)), run=[(-1.520, .080, .400), (-1.440, .040, .380), (-1.360, 0, .360)], flange_at=.55, hang=[((-1.800, .110, .420), .545)], shields=((.05, .98),))
fine = lambda q, a=4., d=.0004: S.SKIN.fewer(q, a, d, 1.6)
def frac(q, lo, hi): a, b = np.interp(q[:, 0], *np.array(lo).T), np.interp(q[:, 0], *np.array(hi).T); return (q[:, 1] - a) / np.maximum(b - a, 1e-4)     # 0 at the lower edge of a lamp, 1 at the upper one
def strip(q, l0, l1, t0, t1, high): return np.maximum(np.maximum(l0 - q[0], q[0] - l1), np.maximum(t0 - q[1], q[1] - t1) * high)
LAMPS = []
def slim_lamp(a):
    """Upper step: a blade of light, over it narrow ribbed mirrors, the outer third amber."""
    lo, hi = S.SLIM[:4], S.SLIM[:3:-1]; Q = lambda p, u: (way(u), frac(S.lz(p, u), lo, hi)); house = [wall(fine(a).offset(-.003).edges(), along=.019).flip(), fine(a, 6).offset(-.022)]; blade = raised(a, lambda p, u: strip(Q(p, u), .345, .985, .14, .40, .034), .0080, .010); chrome, amber = [raised(a, lambda p, u: strip(Q(p, u), .340, 1.000, .10, .44, .034), .0125, .005)], []; n = 15
    for k in range(n):
        l0 = .345 + k * .0435; r = raised(a, lambda p, u: strip(Q(p, u), l0, l0 + .0405, .54, .86, .034), .0110, .010)
        if r is not None: (amber if k >= n - 5 else chrome).append(r)
    return house, chrome, blade, amber
def dish(x, y, z, w, h, deep):
    """Square lamp of the eighties: a rectangular mirror with rounded corners, a bright rim, a small capped bulb."""
    t = np.linspace(-1, 1, 13); a, b = np.meshgrid(t, t, indexing='ij'); s = lambda v: np.sin(v * math.pi / 2); X = x - deep * (1 - np.maximum(np.abs(a), np.abs(b)) ** 2 * .35 - .65 * np.clip((a * a + b * b) / 1.45, 0, 1)); g = grid(np.stack([X, y + s(a) * w, z + s(b) * h], -1)); g = fix(Soup(g.P, g.N * np.where(g.N[..., :1] < 0, -1, 1), g.U)); r = rounded([(-w, -h), (w, -h), (w, h), (-w, h)], .010, 4); rim = np.array([[x + .002, y + p[0], z + p[1]] for p in r])
    return cat(g, tube(rim, .0032, 6, closed=True)), dome(x - deep * .62, y, z, .0165, .010)
def deep_lamp(a):
    """Lower step, further in: a dark box behind a clear cover with two square eyes."""
    out = fine(a); house = [wall(out.offset(-.003).edges(), vec=(-.070, 0, 0)).flip(), out.move(-.072)]; chrome, bulb = [], []
    for y, w in ((.318, .066), (.468, .066)): z = .506; x = float(caster(S).front(y + w * .8, z)[0][0]) - .020; m, b = dish(x, y, z, w, .0360, .046); chrome.append(m); bulb.append(b); LAMPS.append((x + .06, y, z)); house.append(wall(m.edges(), vec=(-.045, 0, 0)))
    return house, chrome, bulb
def tail_lamp(a):
    """Double bar, longer and thinner than on the younger cars."""
    lo, hi = S.TAIL[:4], S.TAIL[:2:-1]; Q = lambda p, u: (back(u), frac(S.bz(p, u), lo, hi)); house = [wall(fine(a).offset(-.003).edges(), along=.024).flip(), fine(a, 6).offset(-.027)]; b = lambda l0, l1, t0, t1, d=.0095, h=.012: raised(a, lambda p, u: strip(Q(p, u), l0, l1, t0, t1, .062), d, h)
    return house, [b(.320, 1.00, .10, .44, .0145, .006), b(.320, 1.00, .56, .90, .0145, .006)], b(.395, .985, .62, .84), b(.395, .985, .16, .38), [b(.322, .388, .60, .86)], [b(.322, .388, .14, .40)]
def slats(a, n, sink, thick=.0050, deep=.040):
    zz = a.P[..., 2]; lo, hi = zz.min(), zz.max(); out = []; sg = np.sign(sink)
    for k in range(n):
        z = lo + (hi - lo) * (k + 1) / (n + 1); s, _ = a.split(lambda p, u: np.abs(p[:, 2] - z) - thick)
        if len(s): s = s.move(sink, -.004); out += [s, wall(s.edges(), vec=(sg * deep, -.010, 0))]
    return cat(*out)

# ---- Air boxes: one for the intercooler, one for the compressor, tall behind the doors ----
#          x,   inner y, outer y, bottom, top, corner radius
BOX = [(-.640, .500, .752, .945, 1.312, .034), (-.740, .488, .758, .945, 1.342, .036), (-.930, .476, .760, .950, 1.352, .040), (-1.170, .467, .758, .955, 1.334, .042), (-1.410, .462, .750, .960, 1.294, .042), (-1.620, .460, .736, .965, 1.240, .040), (-1.800, .462, .716, .970, 1.176, .034)]
def section(q, n=6):
    x, a, b, lo, hi, r = q; return np.array([[x, *p] for p in rounded([(b, lo), (b - .004, lo + (hi - lo) * .46), (b - .046, hi - .004), (a + .012, hi), (a, lo)], [.012, .030, r, r * .8, .012], n)])
def airbox():
    """Left box as (outer skin, inner side, dark duct and rear grille, slats)."""
    B = np.array(BOX); t = np.linspace(0, 1, 27); st = np.stack([np.interp(t, np.linspace(0, 1, len(B)), B[:, k]) for k in range(6)], 1); from scipy.interpolate import CubicSpline; c = CubicSpline(np.linspace(0, 1, len(B)), B); st = c(t); G = np.array([section(q) for q in st])
    # The mouth leans forward at the top
    lean = lambda P, w: np.stack([P[..., 0] + w * .42 * (P[..., 2] - 1.12), P[..., 1], P[..., 2]], -1); w = np.clip(1 - np.arange(27) / 9., 0, 1); G = np.array([lean(g, k) for g, k in zip(G, w)]); G2 = np.concatenate([G, G[:, :1]], 1); g = grid(G2, None, None); mid = G2.mean(1)[:, None].repeat(G2.shape[1], 1); m = grid(mid); s = fix(Soup(g.P, g.N * np.sign(((g.P - m.P) * g.N).sum(-1).mean()), g.U)); s = fewer(s, 6, .0006, 2.5)
    n = s.N.mean(1); inner_ = n[:, 1] < -.5; pick = lambda k: Soup(s.P[k], s.N[k], s.U[k]); mouth = G[0]; c = mouth.mean(0); ins = lambda P, d: P + (c - P) / (np.linalg.norm((c - P) * [0, 1, 1], axis=1, keepdims=True) + 1e-9) * d * [0, 1, 1]; P = np.vstack([mouth, mouth[:1]]); rows = [P, ins(P, .008) + [.004, 0, 0], ins(P, .016) + [-.004, 0, 0], ins(P, .018) + [-.150, 0, 0]]
    lip = grid(np.array(rows[:3])); lip = fix(Soup(lip.P, lip.N * np.where(lip.N[..., :1] < 0, -1, 1), lip.U)); duct = outward(grid(np.array(rows[2:])), c).flip(); f = rows[3][:-1]; end = fix(Soup(np.stack([np.tile(f.mean(0), (len(f), 1)), f, np.roll(f, -1, 0)], 1), np.tile([1., 0, 0], (len(f), 3, 1)), np.zeros((len(f), 3, 2))))
    r = G[-1]; rm = r.mean(0); r1 = rm + (r - rm) * [1, .90, .90]; r2 = r1 + [.030, 0, 0]; cl = lambda a: np.vstack([a, a[:1]]); rim = grid(np.array([cl(r), cl(r1) + [-.002, 0, 0]])); rim = fix(Soup(rim.P, np.tile([-1., 0, 0], (len(rim), 3, 1)), rim.U)); well = outward(grid(np.array([cl(r1), cl(r2)])), rm).flip(); bk = fix(Soup(np.stack([np.tile(r2.mean(0), (len(r2), 1)), r2, np.roll(r2, -1, 0)], 1), np.tile([-1., 0, 0], (len(r2), 3, 1)), np.zeros((len(r2), 3, 2))))
    lo, hi = r1[:, 2].min(), r1[:, 2].max(); vanes = []
    for z in np.linspace(lo + .026, hi - .022, 6): # as wide as the opening is at that height
        p, q = r1, np.roll(r1, -1, 0); k = (p[:, 2] - z) * (q[:, 2] - z) < 0; ys = p[k, 1] + (q[k, 1] - p[k, 1]) * (z - p[k, 2]) / (q[k, 2] - p[k, 2]); vanes.append(box(-1.795, (ys.min() + ys.max()) / 2, z, .030, np.ptp(ys) - .002, .0045))
    # Coarse mesh in the mouth keeps the leaves out
    from car_body import honey; q = mouth[:, 1:]; hm = honey([tuple(v) for v in c[1:] + (q - c[1:]) * .95], 0, .034, .0032, .010); hm = Soup(np.stack([hm.P[..., 0] + c[0] - .030 + .42 * (hm.P[..., 2] - 1.12), hm.P[..., 1], hm.P[..., 2]], -1), hm.N, hm.U)
    return cat(pick(~inner_), lip, rim), pick(inner_), [duct, end, well, bk], cat(*vanes, hm)

def chevron(z, half, deep, high, sag, n=15, x_in=.030):
    y = np.linspace(0, half, n); C = caster(S); return bar(np.array([[C.front(max(v, .004), .34)[0][0] - x_in, v, z - sag * (1 - v / half)] for v in y]), deep, high, .55, 12, up=(0, 0, 1)).both()

def build():
    W = Shop(S, fine=(S.f_gill, S.f_slim, S.f_tail)); C = caster(S)
    for i in (0, 1): W.cut('arch', S.f_arch(i), False)
    for nm, f in (('gill', S.f_gill), ('slim', S.f_slim), ('deep', S.f_deep), ('mouth', S.f_mouth), ('duct', S.f_duct), ('tail', S.f_tail), ('plate', S.f_plate), ('val', S.f_val), ('ventr', S.f_ventr), ('lip', S.f_lip), ('outlet', S.f_outlet), ('rearw', S.f_rear)): W.cut(nm, f)
    for nm, f in (('clamF', S.f_clamF), ('clamR', S.f_clamR), ('door', S.f_door)): W.take(nm, f)
    cowl = W.out_of_all('cowl', S.f_cowl, ('clamF',)); H = W.hole; PANES = {'wind': (S.f_wind, .022), 'door': (S.f_gF, .013)}
    for k, (f, _) in PANES.items(): W.out_of_all(k, f)
    opens = [(S.f_gill, dict(along=.018)), (S.f_slim, dict(along=.008)), (S.f_deep, dict(vec=(-.012, 0, 0))), (S.f_mouth, dict(vec=(-.060, 0, 0))), (S.f_duct, dict(vec=(-.055, -.014, 0))), (S.f_tail, dict(along=.008)), (S.f_plate, dict(vec=(.012, 0, 0))), (S.f_val, dict(vec=(.045, 0, 0))), (S.f_ventr, dict(vec=(.045, -.020, 0))), (S.f_lip, dict(along=.004)), (S.f_outlet, dict(vec=(0, 0, -.020))), (S.f_cowl, dict(along=.005)), (S.f_rear, dict(along=.030))] + [(f, dict(along=.007)) for f, _ in PANES.values()]
    paint, gloss, ribs = W.finish(opens, [S.f_arch(0), S.f_arch(1)]); bx, bi, bd, bs = airbox(); add('body', fewer(A.charted(paint), 4, .0003, 1.3, seams=True, line_at=W.line_at), 'paint'); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2)); add('airbox', cat(A.charted(bx.both()), flat(bi.both(), BASE)), 'paint'); add('airbox_in', cat(*bd).both(), 'black_plastic'); add('airbox_mesh', bs.both(), 'black_plastic'); frit, dark = [], []
    for k, (f, wd) in PANES.items():
        c, b = W.glass(k, f, wd); frit.append(b.both())
        if k == 'wind': strip_ = lambda p, u: 1.258 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2]; band, c = c.split(strip_); add('sunstrip', A.on(band.offset(.0006).both(), 'top'), 'paint'); add('sunstrip_in', band.offset(-.004).flip().both(), 'lining')
        add('glass_' + k, c.both(), 'glass_front' if k == 'wind' else 'glass')
    dark.append(fine(cowl).offset(-.004).both()); dark.append(fine(H['lip']).offset(-.002).both())
    # ---- Behind the openings ----
    dark += [q.both() for q in liners(ARCH[:1], FACE, .56, .018) + liners(ARCH[1:], FACE)]; h = {k: fine(v, 5) for k, v in H.items() if v is not None}; EX.around(h['val'].move(.045).both()); dark += [h['gill'].offset(-.018).both(), h['mouth'].move(-.120).both(), h['duct'].move(-.055, -.014).both(), h['val'].move(.045).both(), h['val'].move(.049).flip().both(), h['ventr'].move(.045, -.020).both(), h['plate'].move(.012).both(), slats(h['duct'], 2, -.012).both(), slats(h['ventr'], 2, .012).both()]
    dark += [wall(on_line(h['mouth'].edges(), S.f_mouth), vec=(-.125, 0, 0)).flip().both()]; add('mesh_low', cat(chevron(.350, .500, .016, .0045, .016), chevron(.312, .500, .016, .0045, .016)), 'black_gloss')
    # Outlet of the radiator in the nose: shaft, core, straight slats
    y0, y1 = (lambda x: .038), (lambda x: np.interp(x, [1.235, 1.590], [.300, .165])); dark += [wall(on_line(H['outlet'].edges(), S.f_outlet), vec=(0, 0, -.075)).flip().both(), h['outlet'].move(0, 0, -.080).both()]; lv = []; t = np.linspace(0, 1, 7); n = 7
    for i in range(n):
        xa = 1.584 + (1.240 - 1.584) * (i + .06) / n; xb = xa - .0345; rows = [[C.top(xa + (xb - xa) * q, y0(xa) + (y1(xa + (xb - xa) * q) - y0(xa)) * v)[0] + [0, 0, dz] for v in t] for q, dz in ((0, -.018), (.5, -.002), (1, .0085))]; lv.append(shell(np.array(rows), .0022))
    add('louvres', cat(*lv).both(), 'black_gloss')
    # ---- Slats over the engine, the engine under them ----
    f = lambda y: 1 - .12 * (y / .44) ** 2; sl = []; zz = np.linspace(1.248, 1.036, 9); yy = np.linspace(0, .418, 9)
    for k, z in enumerate(zz):
        xs = np.array([C.back(max(v, .004), z)[0][0] for v in yy]); wd = .108; P = np.array([[(x + .016 + d, v, z - .0010 + dz) for v, x in zip(yy, xs)] for d, dz in ((0, -.001), (.012, .004), (wd * .5, .009), (wd, .010))]); sl.append(shell(P, .0030))
    add('slats', cat(*sl).both(), 'black_gloss'); post = lambda y: tube(np.array([C.back(y, z)[0] + [.030, 0, -.012] for z in np.linspace(1.250, 1.030, 9)]), .0085, 8); add('slat_posts', cat(post(.21), post(.40)).both(), 'cage'); engine(); dark += [box(-1.30, 0, .985, 1.02, .90, .012), box(-.830, 0, 1.120, .012, .90, .30)]
    # ---- Lamps ----
    ho, ch, bl, am = slim_lamp(H['slim']); h2, c2, b2 = deep_lamp(H['deep']); add('head_lens', cat(fine(H['slim'], 2.5), fine(H['deep'], 2.5)).offset(-.0012).both(), 'lens'); add('head_house', cat(*ho, *h2).both(), 'lamp_black'); add('head_reflector', cat(*ch, *c2).both(), 'chrome'); add('head_bulb', cat(bl, *b2).both(), 'emit_head'); add('head_indicator', cat(*am).both(), 'lens_orange')
    ho, ch, tl, br, am, rv = tail_lamp(H['tail']); a = fine(H['tail'], 2.5).offset(-.0012); clear, red = a.split(lambda p, u: back(u) - .3915); add('tail_lens', red.both(), 'lens_red'); add('tail_clear', clear.both(), 'lens'); add('tail_house', cat(*ho).both(), 'lamp_black'); add('tail_reflector', cat(*ch, *rv).both(), 'chrome'); add('tail_light', tl.both(), 'emit_tail'); add('brake_light', br.both(), 'emit_brake'); add('tail_amber', cat(*am).both(), 'lens_orange')
    add('surrounds', fewer(soften(cat(*frit, gloss)), 4, .0003, 1.3), 'black_gloss'); add('dark', plain(EX.pierce(soften(cat(*[Soup(q.P, q.N, q.U * 0) for q in dark + [ribs]])))), 'black_plastic'); return W

def engine():
    """Four cylinders lengthwise under the slats: cam cover, intake pipes, belt-driven compressor, the pipes of the turbo, intercooler hoses to the boxes."""
    z = 1.030; al, st, rd, rb = [], [], [], []
    rd += [box(-1.235, .040, z + .030, .420, .150, .070, .018, 3)] + [box(-1.235, .040, z + .069, .360, .012, .008, .003)] + [lathe([(0, .012), (.006, .012), (.007, .009), (.007, 0)], 6).rot('x', 90).move(-1.060 - .117 * k, .040 + s * .062, z + .064) for k in range(4) for s in (1, -1)]
    for k in range(4): x = -1.075 - .105 * k; al.append(tube(curve([(x, .105, z + .020), (x, .160, z + .055), (x - .010, .225, z + .060), (x - .010, .255, z + .040)], 10), .0195, 10)); st.append(tube(curve([(x, -.030, z + .010), (x - .010, -.090, z + .030), (x - .030, -.150, z + .010), (-1.330, -.185, z - .010)], 10), .0165, 9))
    al += [tube([(-1.020, .285, z + .040), (-1.040, .285, z + .040), (-1.440, .285, z + .040), (-1.465, .285, z + .040)], [.024, .038, .038, .024], 16), box(-1.010, -.150, z + .035, .130, .110, .100, .022, 3), lathe([(0, .050), (.030, .050), (.048, .040), (.056, .020), (.056, -.020), (.040, -.040), (0, -.045)], 26).rot('z', 90).move(-1.420, -.190, z + .040), tube(curve([(-1.440, .285, z + .040), (-1.520, .280, z + .055), (-1.560, .380, z + .060), (-1.520, .470, z + .050)], 16), .030, 14), tube(curve([(-1.420, -.235, z + .050), (-1.450, -.330, z + .070), (-1.380, -.420, z + .060), (-1.330, -.480, z + .040)], 16), .030, 14)]
    for q in np.linspace(-.030, .030, 6): st.append(box(-1.010 + q, -.150, z + .087, .003, .100, .012))
    rb += [tube(curve([(-.960, .040, z + .040), (-.955, -.050, z + .075), (-.955, -.150, z + .060), (-.955, -.060, z - .010), (-.960, .040, z + .040)], 24), .006, 6), tube(curve([(-1.160, .040, z + .072), (-1.300, -.020, z + .095), (-1.500, -.060, z + .050)], 12), .008, 7), tube(curve([(-1.480, .282, z + .046), (-1.500, .281, z + .050)], 4), .033, 14), tube(curve([(-1.434, -.285, z + .061), (-1.438, -.305, z + .065)], 4), .033, 14)]
    add('engine_red', cat(*rd), 'red'); add('engine_alu', cat(*al), 'alu'); add('engine_steel', cat(*st), 'steel'); add('engine_hoses', cat(*rb), 'black_plastic')
