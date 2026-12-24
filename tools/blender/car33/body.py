"""Number 33: panels, glass, lamps and openings, all cut out of the one skin sheet, and what is seen through the openings."""
import shape as S
from kit import *
from exhaust import System
from shape import ARCH, FACE, WB, way, back, sill, when
A = Atlas(2.180, 1.300, .930, front=.760, rear=1.050, sqf=.80, sqr=.72)
A.place('plateL', .9060, .003, lambda x, y, z: (-1.60 - x, 1.36 - z)); A.place('plateR', .9060, .125, lambda x, y, z: (x + 2.27, 1.36 - z)); A.place('blade', .9060, .380, lambda x, y, z: (-1.82 - x, .78 - y))
BASE, SIGNAL, DARK, TITAN = patch(.9945, .640), patch(.9945, .615), patch(.9945, .590), patch(.9945, .565)     # flat patches of the atlas
# Two pipes side by side low in the middle: four cylinders without a turbo need length and room
EX = System(tips=[(-2.170, .052, .318), (-2.170, -.052, .318)], r=.040, slash=10, gap=.016, collar=.008, can=((-2.020, 0, .318), (-1.700, 0, .312), (.140, .078)), run=[(-1.610, -.060, .290), (-1.520, -.110, .268), (-1.400, -.150, .256), (-1.200, -.150, .248), (-1.000, -.090, .245), (-.850, -.030, .243), (-.600, 0, .243), (-.250, 0, .243), (.100, 0, .243)], flange_at=.40, hang=[((-1.960, .120, .318), .430), ((-1.120, -.130, .278), .320)], shields=((.10, .30), (.44, .99)))
fine = lambda q, a=4., d=.0004: S.SKIN.fewer(q, a, d, 1.6)
def frac(q, lo, hi): a, b = np.interp(q[:, 0], *np.array(lo).T), np.interp(q[:, 0], *np.array(hi).T); return (q[:, 1] - a) / np.maximum(b - a, 1e-4)     # 0 at the lower edge of a lamp, 1 at the upper one
def strip(q, l0, l1, t0, t1, high): return np.maximum(np.maximum(l0 - q[0], q[0] - l1), np.maximum(t0 - q[1], q[1] - t1) * high)
LAMPS = []
def slim_lamp(a):
    """Upper step: one unbroken line of light that thins out to the back, under it a still, dark case; the amber is hidden in the tip."""
    lo, hi = S.SLIM[:4], S.SLIM[:3:-1]; Q = lambda p, u: (way(u), frac(S.lz(p, u), lo, hi)); house = [wall(fine(a).offset(-.003).edges(), along=.021).flip(), fine(a, 6).offset(-.024)]; blade = raised(a, lambda p, u: strip(Q(p, u), .418, 1.080, .60, .86, .034), .0080, .011); chrome = [raised(a, lambda p, u: strip(Q(p, u), .412, 1.100, .54, .92, .034), .0130, .005), raised(a, lambda p, u: strip(Q(p, u), .418, .985, .14, .24, .034), .0100, .008)]; amber = [raised(a, lambda p, u: strip(Q(p, u), 1.000, 1.115, .18, .42, .034), .0110, .010)]
    return house, chrome, blade, amber
def deep_lamp(a):
    """Lower step, further in: under a clear drop one large projector, beside it a smaller one, both set in a smooth dark tray."""
    out = fine(a); house = [wall(out.offset(-.003).edges(), vec=(-.064, 0, 0)).flip(), out.move(-.066)]; chrome, bulb = [], []
    for y, z, r, kind in ((.3850, .5230, .0300, 'dip'), (.4900, .5400, .0365, 'main')):
        x = float(caster(S).front(y + r * .7, z)[0][0]) - .018; LAMPS.append((x + .05, y, z)); house.append(lathe([(r + .0030, .006), (r + .0060, .002), (r + .0070, -.044)], 34).rot('z', -90).move(x, y, z)); chrome.append(lathe([(r + .0030, .0060), (r + .0008, .0070), (r - .0010, .0040), (r - .0010, .0010)], 34).rot('z', -90).move(x, y, z))
        house.append(bowl(r - .001, .012, 34).move(x, y, z)); q = r - .0085; chrome.append(lathe([(q + .0030, -.010), (q + .0030, .006), (q + .0030, .006), (q, .009), (q - .0020, .005), (q - .0020, -.008)], 32).rot('z', -90).move(x, y, z)); bulb.append(dome(x - .002, y, z, q - .0018, .013))
    return house, chrome, bulb
def tail_lamp(a):
    """Double bar, dead level and longer than on the other cars."""
    lo, hi = S.TAIL[:4], S.TAIL[:2:-1]; Q = lambda p, u: (back(u), frac(S.bz(p, u), lo, hi)); house = [wall(fine(a).offset(-.003).edges(), along=.024).flip(), fine(a, 6).offset(-.027)]; b = lambda l0, l1, t0, t1, d=.0095, h=.012: raised(a, lambda p, u: strip(Q(p, u), l0, l1, t0, t1, .052), d, h)
    return house, [b(.222, 1.10, .12, .42, .0145, .006), b(.222, 1.10, .58, .88, .0145, .006)], b(.300, 1.075, .64, .82), b(.300, 1.075, .18, .36), [b(.224, .293, .60, .86)], [b(.224, .293, .14, .40)]
def slats(a, n, sink, thick=.0050, deep=.040):
    zz = a.P[..., 2]; lo, hi = zz.min(), zz.max(); out = []; sg = np.sign(sink)
    for k in range(n):
        z = lo + (hi - lo) * (k + 1) / (n + 1); s, _ = a.split(lambda p, u: np.abs(p[:, 2] - z) - thick)
        if len(s): s = s.move(sink, -.004); out += [s, wall(s.edges(), vec=(sg * deep, -.010, 0))]
    return cat(*out)
def vane(z, half, deep, high, x_in=.040, n=17): y = np.linspace(0, half, n); C = caster(S); return bar(np.array([[C.front(max(v, .004), .36)[0][0] - x_in, v, z] for v in y]), deep, high, .55, 14, up=(0, 0, 1)).both()     # a level blade across the mouth
def radiator(x, z0, z1, half, rows=9, folds=60):
    """Water radiator: flat tubes with folded fins between them, black tanks left and right."""
    out, g = [], []; h = (z1 - z0) / rows; y = np.linspace(-half, half, folds + 1); t = np.arange(folds + 1) % 2
    for i in range(rows + 1): out.append(box(x - .018, 0, z0 + i * h, .036, 2 * half, .0045))
    for i in range(rows): a = np.stack([np.full(folds + 1, x - .003), y, z0 + (i + .12 + .76 * t) * h], 1); q = fix(grid(np.stack([a, a - [.030, 0, 0]], 1), np.tile([.8, 0, .6], (folds + 1, 2, 1)))); g += [q, q.flip()]
    return cat(*out), cat(*g)

def build():
    W = Shop(S, fine=(S.f_gill, S.f_slim, S.f_tail)); C = caster(S)
    for i in (0, 1): W.cut('arch', S.f_arch(i), False)
    for nm, f in (('gill', S.f_gill), ('slim', S.f_slim), ('deep', S.f_deep), ('mouth', S.f_mouth), ('duct', S.f_duct), ('tail', S.f_tail), ('plate', S.f_plate), ('val', S.f_val), ('ventr', S.f_ventr), ('lip', S.f_lip), ('outlet', S.f_outlet)): W.cut(nm, f)
    for nm, f in (('bonnet', S.f_bonnet), ('bumpF', S.f_bumpF), ('bumpR', S.f_bumpR), ('hatch', S.f_hatch), ('doorF', S.f_door)): W.take(nm, f)
    cowl = W.out_of_all('cowl', S.f_cowl, ('bonnet',)); H = W.hole; PANES = {'wind': (S.f_wind, .024), 'rearw': (S.f_rear, .028), 'doorF': (S.f_gF, .013), 'quarter': (S.f_gR, .014)}
    for k, (f, _) in PANES.items(): W.out_of_all(k, f)
    opens = [(S.f_gill, dict(along=.020)), (S.f_slim, dict(along=.008)), (S.f_deep, dict(vec=(-.010, 0, 0))), (S.f_mouth, dict(vec=(-.055, 0, 0))), (S.f_duct, dict(vec=(-.055, -.014, 0))), (S.f_tail, dict(along=.008)), (S.f_plate, dict(vec=(.012, 0, 0))), (S.f_val, dict(vec=(.040, 0, 0))), (S.f_ventr, dict(vec=(.045, -.020, 0))), (S.f_lip, dict(along=.004)), (S.f_outlet, dict(vec=(0, 0, -.018))), (S.f_cowl, dict(along=.005))] + [(f, dict(along=.007)) for f, _ in PANES.values()]
    paint, gloss, ribs = W.finish(opens, [S.f_arch(0), S.f_arch(1)], S.f_fuel); add('body', fewer(A.charted(paint), 4, .0003, 1.3, seams=True, line_at=W.line_at), 'paint'); frit, dark = [], []
    for k, (f, wd) in PANES.items():
        c, b = W.glass(k, f, wd); frit.append(b.both())
        if k == 'wind': strip_ = lambda p, u: 1.178 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2]; band, c = c.split(strip_); add('sunstrip', A.on(band.offset(.0006).both(), 'top'), 'paint'); add('sunstrip_in', band.offset(-.004).flip().both(), 'lining')
        add('glass_' + k, c.both(), 'glass_front' if k == 'wind' else 'glass')
    dark.append(fine(cowl).offset(-.004).both()); dark.append(fine(H['lip']).offset(-.002).both())
    # ---- Behind the openings ----
    dark += [q.both() for q in liners(ARCH, FACE)]; h = {k: fine(v, 5) for k, v in H.items() if v is not None}; EX.around(h['val'].move(.040).both()); dark += [h['gill'].offset(-.020).both(), h['duct'].move(-.055, -.014).both(), h['val'].move(.040).both(), h['val'].move(.044).flip().both(), h['ventr'].move(.045, -.020).both(), h['plate'].move(.012).both(), slats(h['duct'], 3, -.012).both(), slats(h['ventr'], 3, .012).both()]
    # Blades in the open end of the front arch, level like everything here
    gl = []
    for z in np.linspace(.375, .595, 6): q, _ = H['gill'].split(lambda p, u: np.abs(p[:, 2] - z) - .0045); q = q.offset(-.005); gl += [q, wall(q.edges(), along=.014)]
    add('gill_vanes', cat(*gl).both(), 'black_gloss')
    dark += [wall(on_line(h['mouth'].edges(), S.f_mouth), vec=(-.150, 0, 0)).flip().both(), h['mouth'].move(-.190).both()]; add('mesh_low', cat(*[vane(z, .500 - k * .035, .018, .0045) for k, z in enumerate((.262, .302, .342, .382))]), 'black_gloss'); a, b = radiator(2.010, .215, .440, .480); add('cooler', a, 'alu'); add('cooler_fins', b, 'steel')
    # Two narrow outlets beside the fold, in the direction of the air
    dark += [wall(on_line(H['outlet'].edges(), S.f_outlet), vec=(0, 0, -.070)).flip().both(), h['outlet'].move(0, 0, -.074).both()]; lv = []; t = np.linspace(0, 1, 6)
    for i in range(6):
        xa = 1.605 - i * .066; xb = xa - .047; y0 = lambda x: np.interp(x, [1.215, 1.250, 1.640], [.285, .262, .172]); y1 = lambda x: np.interp(x, [1.215, 1.250, 1.560, 1.640], [.312, .328, .228, .182]); lv.append(shell(np.array([[C.top(xa + (xb - xa) * q, y0(xa) + (y1(xa) - y0(xa)) * v)[0] + [0, 0, dz] for v in t] for q, dz in ((0, -.018), (.5, -.004), (1, .0050))]), .0022))
    add('louvres', cat(*lv).both(), 'black_gloss')
    # ---- Lamps ----
    ho, ch, bl, am = slim_lamp(H['slim']); h2, c2, b2 = deep_lamp(H['deep']); add('head_lens', cat(fine(H['slim'], 2.5), fine(H['deep'], 2.5)).offset(-.0012).both(), 'lens'); add('head_house', cat(*ho, *h2).both(), 'lamp_black'); add('head_reflector', cat(*ch, *c2).both(), 'chrome'); add('head_bulb', cat(bl, *b2).both(), 'emit_head'); add('head_indicator', cat(*am).both(), 'lens_orange')
    ho, ch, tl, br, am, rv = tail_lamp(H['tail']); a = fine(H['tail'], 2.5).offset(-.0012); clear, red = a.split(lambda p, u: back(u) - .2965); add('tail_lens', red.both(), 'lens_red'); add('tail_clear', clear.both(), 'lens'); add('tail_house', cat(*ho).both(), 'lamp_black'); add('tail_reflector', cat(*ch, *rv).both(), 'chrome'); add('tail_light', tl.both(), 'emit_tail'); add('brake_light', br.both(), 'emit_brake'); add('tail_amber', cat(*am).both(), 'lens_orange')
    add('surrounds', fewer(soften(cat(*frit, gloss)), 4, .0003, 1.3), 'black_gloss'); add('dark', plain(EX.pierce(soften(cat(*[Soup(q.P, q.N, q.U * 0) for q in dark + [ribs]])))), 'black_plastic'); return W
