"""Number 12: panels, glass, lamps and openings, all cut out of the one skin sheet, and what is seen through the openings."""
import shape as S
from kit import *
from exhaust import System
from shape import ARCH, FACE, WB, way, back, sill, ridge, when
A = Atlas(2.200, 1.430, .905)
A.place('plateL', .765, .908, lambda x, y, z: (-1.79 - x, 1.53 - z)); A.place('plateR', .875, .908, lambda x, y, z: (x + 2.23, 1.53 - z)); A.place('blade', .9205, .300, lambda x, y, z: (-1.80 - x, .775 - y))
BASE, SIGNAL, DARK = patch(.9945, .340), patch(.9945, .310), patch(.9945, .280)     # flat patches of the atlas
# One wide pipe low on the right, through the dark valance
EX = System(tips=[(-2.168, -.470, .300)], r=.052, slash=8, gap=.018, collar=.009, can=((-2.030, -.452, .306), (-1.735, -.420, .304), (.108, .076)), run=[(-1.650, -.350, .286), (-1.560, -.240, .262), (-1.440, -.178, .252), (-1.200, -.165, .250), (-1.000, -.095, .247), (-.850, -.030, .245), (-.600, 0, .245), (-.250, 0, .245), (.100, 0, .245)], flange_at=.40,
            hang=[((-1.990, -.375, .304), .412), ((-1.120, -.140, .280), .322)], shields=((.10, .30), (.44, .99)))
S.f_lip = lambda p, u: np.where(p[:, 0] > 1.60, p[:, 2] - (.232 - .006 * smooth(1.9, 1.6, p[:, 0])), big)
fine = lambda q, a=4., d=.0004: S.SKIN.fewer(q, a, d, 1.6)
def frac(q, lo, hi):
    """Where a point lies between two lines z(l) of a lamp, 0 at the lower one, 1 at the upper one."""
    a, b = np.interp(q[:, 0], *np.array(lo).T), np.interp(q[:, 0], *np.array(hi).T); return (q[:, 1] - a) / np.maximum(b - a, 1e-4)
LAMPS = []
def strip(q, l0, l1, t0, t1, high): return np.maximum(np.maximum(l0 - q[0], q[0] - l1), np.maximum(t0 - q[1], q[1] - t1) * high)

def slim_lamp(a):
    """Upper step: a thin blade of light along the lower edge, over it a row of small mirrors, the last ones amber."""
    lo, hi = S.SLIM[:4], S.SLIM[:3:-1]; Q = lambda p, u: (way(u), frac(S.lz(p, u), lo, hi)); house = [wall(fine(a).offset(-.003).edges(), along=.021).flip(), fine(a, 6).offset(-.024)]; blade = raised(a, lambda p, u: strip(Q(p, u), .366, 1.060, .14, .38, .040), .0085, .010); chrome, amber = [raised(a, lambda p, u: strip(Q(p, u), .360, 1.075, .10, .42, .040), .0135, .005)], []
    n = 11
    for k in range(n):
        l0 = .366 + k * .0585; r = raised(a, lambda p, u: strip(Q(p, u), l0, l0 + .0535, .52, .84, .040), .0120, .010)
        if r is not None: (amber if k >= n - 3 else chrome).append(r)
    return house, chrome, blade, amber
def deep_lamp(a):
    """Lower step, further in: a clear cover, two deep pots looking ahead."""
    out = fine(a); house = [wall(out.offset(-.003).edges(), vec=(-.062, 0, 0)).flip(), out.move(-.064)]; chrome, bulb, glass = [], [], []
    for y, z, r, kind in ((.4400, .5330, .0385, 'main'), (.5330, .5430, .0365, 'dip')):
        x = float(caster(S).front(y, z)[0][0]) - .021; LAMPS.append((x + .05, y, z)); house.append(lathe([(r + .0030, .006), (r + .0055, .002), (r + .0060, -.042)], 34).rot('z', -90).move(x, y, z)); chrome.append(lathe([(r + .0030, .0060), (r + .0008, .0070), (r - .0010, .0040), (r - .0010, .0010)], 34).rot('z', -90).move(x, y, z))
        if kind == 'main': chrome += [bowl(r - .0005, .034, 34).move(x, y, z), lathe([(0, -.004), (.0075, -.006), (.0090, -.012), (.0090, -.030)], 18).rot('z', -90).move(x, y, z)]; bulb.append(dome(x - .012, y, z, .0190, .008))
        else: house.append(bowl(r - .001, .010, 34).move(x, y, z)); chrome.append(lathe([(.0300, -.010), (.0300, .006), (.0300, .006), (.0270, .009), (.0250, .005), (.0250, -.008)], 32).rot('z', -90).move(x, y, z)); bulb.append(dome(x - .002, y, z, .0252, .013))
    return house, chrome, bulb
def tail_lamp(a):
    """Double bar: two thin solid bars one above the other in a dark case, the upper one is the tail lamp, the lower one the brake lamp."""
    lo, hi = S.TAIL[:4], S.TAIL[:2:-1]; Q = lambda p, u: (back(u), frac(S.bz(p, u), lo, hi)); house = [wall(fine(a).offset(-.003).edges(), along=.024).flip(), fine(a, 6).offset(-.027)]; bar_ = lambda l0, l1, t0, t1, d=.0095, h=.012: raised(a, lambda p, u: strip(Q(p, u), l0, l1, t0, t1, .062), d, h)
    return house, [bar_(.350, 1.05, .10, .44, .0145, .006), bar_(.350, 1.05, .56, .90, .0145, .006)], bar_(.425, 1.035, .62, .84), bar_(.425, 1.035, .16, .38), [bar_(.352, .418, .60, .86)], [bar_(.352, .418, .14, .40)]

def chevron(z, half, deep, high, sag, n=17, x_in=.045):
    """Vane across the mouth that falls to the middle, like the line of the lamps."""
    y = np.linspace(0, half, n); C = caster(S); P = np.array([[C.front(max(v, .004), .50)[0][0] - x_in, v, z - sag * (1 - v / half) ** 1.0] for v in y]); return bar(P, deep, high, .55, 14, up=(0, 0, 1)).both()
def cooler(x, z0, z1, half, rows=10, folds=58):
    """Intercooler: flat tubes, folded fins between them, tanks at both ends with their pipes."""
    out = []; h = (z1 - z0) / rows
    for i in range(rows + 1): out.append(box(x - .030, 0, z0 + i * h, .062, 2 * half, .0050))
    y = np.linspace(-half, half, folds + 1); t = np.arange(folds + 1) % 2; g = []
    for i in range(rows): a = np.stack([np.full(folds + 1, x - .004), y, z0 + (i + .12 + .76 * t) * h], 1); g.append(fix(grid(np.stack([a, a - [.05, 0, 0]], 1), np.tile([.8, 0, .6], (folds + 1, 2, 1)))))
    for s in (1, -1): out += [box(x - .030, s * (half + .026), (z0 + z1) / 2, .074, .056, z1 - z0 + .016, .016, 3), tube(curve([(x - .035, s * (half + .030), z1 - .02), (x - .040, s * (half + .040), z1 + .035), (x - .11, s * (half + .045), z1 + .055)], 10), .027, 14)]
    return cat(*out), cat(*g, *[q.flip() for q in g])

def louvres(f0, f1, y0, y1, n, high=.012, deep=.050, lap=.70, m=9):
    """Blades across an outlet in the bonnet: they start under the skin in front and rise a little over it behind. y0, y1: width at x."""
    C = caster(S); out = []; t = np.linspace(0, 1, m)
    for i in range(n):
        xa = f0 + (f1 - f0) * (i + .08) / n; xb = xa + (f1 - f0) / n * lap; rows = []
        for q, dz in ((0, -.022), (.45, -.004), (.80, high * .55), (1, high * .35)): x = xa + (xb - xa) * q; ys = y0(x) + (y1(x) - y0(x)) * t; rows.append([C.top(x, v)[0] + [0, 0, dz] for v in ys])
        out.append(shell(np.array(rows), .0022))
    return cat(*out)

def build():
    W = Shop(S, fine=(S.f_gill, S.f_slot, S.f_slim, S.f_tail)); O = S.OUTLET
    for i in (0, 1): W.cut('arch', S.f_arch(i), False)
    for nm, f in (('gill', S.f_gill), ('slot', S.f_slot), ('slim', S.f_slim), ('band', S.f_band), ('duct', S.f_duct), ('tail', S.f_tail), ('plate', S.f_plate), ('val', S.f_val), ('ventr', S.f_ventr), ('lip', S.f_lip), ('outlet', S.f_outlet)): W.cut(nm, f)
    for nm, f in (('skirt', S.f_skirt), ('bonnet', S.f_bonnet), ('bumpF', S.f_bumpF), ('bumpR', S.f_bumpR), ('boot', S.f_boot), ('doorF', S.f_door), ('doorR', S.f_doorr)): W.take(nm, f)
    cowl = W.out_of_all('cowl', S.f_cowl, ('bonnet',)); H = W.hole; PANES = {'wind': (S.f_wind, .024), 'rearw': (S.f_rear, .026), 'doorF': (S.f_gF, .013), 'doorR': (S.f_gR, .013)}
    for k, (f, _) in PANES.items(): W.out_of_all(k, f)
    opens = [(S.f_gill, dict(along=.018)), (S.f_slot, dict(vec=(-.040, 0, .004))), (S.f_slim, dict(along=.008)), (S.f_band, dict(vec=(-.014, 0, 0))), (S.f_duct, dict(vec=(-.060, -.014, 0))), (S.f_tail, dict(along=.008)), (S.f_plate, dict(vec=(.013, 0, 0))), (S.f_val, dict(vec=(.040, 0, 0))), (S.f_ventr, dict(vec=(.045, -.020, 0))), (S.f_lip, dict(along=.004)), (S.f_outlet, dict(vec=(0, 0, -.020))), (S.f_cowl, dict(along=.005))] + [(f, dict(along=.007)) for f, _ in PANES.values()]
    paint, gloss, ribs = W.finish(opens, [S.f_arch(0), S.f_arch(1)], S.f_fuel); add('body', fewer(A.charted(paint), 4, .0003, 1.3, seams=True), 'paint'); frit, dark = [], []
    # ---- Glass ----
    for k, (f, wd) in PANES.items():
        c, b = W.glass(k, f, wd); frit.append(b.both())
        if k == 'wind': strip_ = lambda p, u: 1.312 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2]; band, c = c.split(strip_); add('sunstrip', A.on(band.offset(.0006).both(), 'top'), 'paint'); add('sunstrip_in', band.offset(-.004).flip().both(), 'lining')
        add('glass_' + k, c.both(), 'glass_front' if k == 'wind' else 'glass')
    post, W.body = W.part['doorF'].split(lambda p, u: big + 0 * p[:, 0]) if 0 else (None, W.body)
    dark.append(fine(cowl).offset(-.004).both()); dark.append(fine(H['lip']).offset(-.002).both())
    # ---- Behind the openings ----
    dark += [q.both() for q in liners(ARCH, FACE)]; h = {k: fine(v, 5) for k, v in H.items() if v is not None}; EX.around(h['val'].move(.040).both()); dark += [h['gill'].offset(-.018).both(), h['duct'].move(-.060, -.014).both(), h['val'].move(.040).both(), h['val'].move(.044).flip().both(), h['ventr'].move(.045, -.020).both(), h['plate'].move(.013).both(), h['slot'].move(-.040, 0, .004).both()]
    dark += [slats(h['duct'], 3, -.012).both(), slats(h['ventr'], 3, .012).both()]
    # Mouth: black frame with the lamps in it, chevron vanes, the intercooler behind
    f, rest = H['band'].split(S.f_deep); g, rest = rest.split(S.f_mouth); rest = rest.offset(-.010); rim = Rim(rest); fr = fine(rest, 5); e = on_line(rest.edges(), S.f_mouth); frit += [fr.both(), wall(e, vec=(-.055, 0, 0)).both(), wall(on_line(rest.edges(), S.f_deep), vec=(-.010, 0, 0)).both()]
    add('mesh_low', cat(*[chevron(z, .372, .020, .0045, .024) for z in (.352, .424, .496)]), 'black_gloss'); a, b = cooler(1.985, .272, .540, .315); add('cooler', a, 'alu'); add('cooler_fins', b, 'steel'); dark += [box(1.900, 0, .41, .02, .80, .36), box(1.955, 0, .235, .14, .74, .01), box(1.955, 0, .583, .14, .74, .01), box(1.955, .400, .41, .14, .01, .36), box(1.955, -.400, .41, .14, .01, .36)]
    # Bonnet outlets: walls of the shaft, radiator below, blades
    y0, y1 = (lambda x: .045), (lambda x: np.interp(x, [1.300, 1.640], [.323, .195])); t = np.linspace(0, 1, 9); C = caster(S)
    dark.append(wall(on_line(H['outlet'].edges(), S.f_outlet), vec=(0, 0, -.085)).flip().both()); dark.append(fine(h['outlet'], 8).move(0, 0, -.092).both()); add('louvres', cat(louvres(1.632, 1.308, y0, y1, 5)).both(), 'black_gloss')
    # ---- Lamps ----
    ho, ch, bl, am = slim_lamp(H['slim']); h2, c2, b2 = deep_lamp(f); add('head_lens', cat(fine(H['slim'], 2.5).offset(-.0012), fine(f, 2.5).offset(-.0115)).both(), 'lens'); add('head_house', cat(*ho, *h2).both(), 'lamp_black'); add('head_reflector', cat(*ch, *c2).both(), 'chrome'); add('head_bulb', cat(bl, *b2).both(), 'emit_head'); add('head_indicator', cat(*am).both(), 'lens_orange')
    ho, ch, tl, br, am, rv = tail_lamp(H['tail']); a = fine(H['tail'], 2.5).offset(-.0012); clear, red = a.split(lambda p, u: back(u) - .4215); add('tail_lens', red.both(), 'lens_red'); add('tail_clear', clear.both(), 'lens'); add('tail_house', cat(*ho).both(), 'lamp_black'); add('tail_reflector', cat(*ch, *rv).both(), 'chrome'); add('tail_light', tl.both(), 'emit_tail'); add('brake_light', br.both(), 'emit_brake'); add('tail_amber', cat(*am).both(), 'lens_orange')
    add('surrounds', fewer(soften(cat(*frit, gloss)), 4, .0003, 1.3), 'black_gloss'); add('dark', plain(EX.pierce(soften(cat(*[Soup(q.P, q.N, q.U * 0) for q in dark + [ribs]])))), 'black_plastic'); return W

def slats(a, n, sink, thick=.0050, deep=.040):
    """Vanes across a corner opening, a little behind the skin."""
    zz = a.P[..., 2]; lo, hi = zz.min(), zz.max(); out = []; sg = np.sign(sink)
    for k in range(n):
        z = lo + (hi - lo) * (k + 1) / (n + 1); s, _ = a.split(lambda p, u: np.abs(p[:, 2] - z) - thick)
        if len(s): s = s.move(sink, -.004); out += [s, wall(s.edges(), vec=(sg * deep, -.010, 0))]
    return cat(*out)
