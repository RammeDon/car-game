"""Number 21: two clamshells, doors, glass, lamps and openings cut out of the skin, and what is seen through them."""
import shape as S
from kit import *
from tusk import *
from exhaust import System
from shape import ARCH, WB
A = Atlas(2.040, 1.400, .912, front=.770, rear=1.000, sqf=.74, sqr=.54)
A.place('blade', .8850, .012, lambda x, y, z: (-1.60 - x, .78 - y)); A.place('plateL', .8850, .330, lambda x, y, z: (-1.60 - x, 1.60 - z)); A.place('plateR', .8850, .400, lambda x, y, z: (x + 1.985, 1.60 - z))
LIGHT, SIGNAL, DARK, THIRD = patch(.9945, .390), patch(.9945, .370), patch(.9945, .350), patch(.9945, .330)     # flat patches of the atlas
def halves(P, N, U): return np.where(P[:, 1:2] > 0, LIGHT(P, N, U), DARK(P, N, U))      # white on the left, black on the right
# One wide pipe in the middle of the tail; the silencer lies across under the wing, the pipe comes up from the front of the engine
EX = System(tips=[(-1.925, 0, .405)], r=.055, slash=0, gap=.016, collar=.011, can=((-1.770, 0, .425), (-1.560, 0, .420), (.260, .090)), run=[(-1.490, -.020, .400), (-1.400, -.160, .320), (-1.200, -.225, .255), (-.980, -.215, .248), (-.820, -.120, .310)], flange_at=.45, hang=[((-1.660, .200, .480), .52), ((-1.660, -.200, .480), .52)], shields=((.02, .60),))
fine = lambda q, a=4., d=.0004: S.SKIN.fewer(q, a, d, 1.6); LAMPS = []

def build():
    W = Shop(S, fine=(S.f_flank, S.GILL, S.f_lamp, S.f_tail)); C = caster(S)
    for i in (0, 1): W.cut('arch', S.f_arch(i), False)
    for nm, f in (('flank', S.f_flank), ('gill', S.GILL), ('lamp', S.f_lamp), ('mouth', S.f_mouth), ('duct', S.f_duct), ('tail', S.f_tail), ('plate', S.f_plate), ('val', S.f_val), ('ventr', S.f_ventr), ('lip', S.f_lip), ('outlet', S.f_outlet)): W.cut(nm, f)
    for nm, f in (('clamF', S.f_clamF), ('clamR', S.f_clamR), ('door', S.f_door)): W.take(nm, f)
    cowl = W.out_of_all('cowl', S.f_cowl, ('clamF',)); H = W.hole; PANES = {'wind': (S.f_wind, .022), 'door': (S.f_gF, .013), 'quarter': (S.f_gR, .010), 'rear': (S.f_rear, .024)}
    for k, (f, _) in PANES.items(): W.out_of_all(k, f)
    opens = [(S.f_flank, dict(vec=(-.020, -.030, 0))), (S.GILL, dict(along=.022)), (S.f_lamp, dict(along=.008)), (S.f_mouth, dict(vec=(-.060, 0, 0))), (S.f_duct, dict(vec=(-.060, -.016, 0))), (S.f_tail, dict(along=.008)), (S.f_plate, dict(vec=(.012, 0, 0))), (S.f_val, dict(vec=(.050, 0, 0))), (S.f_ventr, dict(vec=(.045, -.020, 0))), (S.f_lip, dict(along=.004)), (S.f_outlet, dict(vec=(0, 0, -.020))), (S.f_cowl, dict(along=.005))] + [(f, dict(along=.007)) for f, _ in PANES.values()]
    paint, gloss, ribs = W.finish(opens, [S.f_arch(0), S.f_arch(1)]); add('body', fewer(A.charted(paint), 4, .0003, 1.3, seams=True, line_at=W.line_at), 'paint'); frit, dark = [], []
    for k, (f, wd) in PANES.items():
        c, b = W.glass(k, f, wd); frit.append(b.both())
        if k == 'wind': band, c = c.split(lambda p, u: 1.250 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2]); add('sunstrip', A.on(band.offset(.0006).both(), 'top'), 'paint'); add('sunstrip_in', band.offset(-.004).flip().both(), 'lining')
        add('glass_' + k, c.both(), 'glass_front' if k == 'wind' else 'glass')
    dark += [fine(cowl).offset(-.004).both(), fine(H['lip']).offset(-.002).both()]
    # ---- Behind the openings ----
    h = {k: fine(v, 5) for k, v in H.items() if v is not None}; EX.around(h['val'].move(.050).both()); w = lambda k, f, v: wall(on_line(h[k].edges(), f), vec=v).flip().both()
    dark += [q.both() for q in liners(S, 0, .52, .018) + liners(S, 1, .50, .050)] + [h['flank'].move(-.050, -.110).both(), w('flank', S.f_flank, (-.050, -.112, 0)), h['gill'].offset(-.022).both(), h['mouth'].move(-.120).both(), w('mouth', S.f_mouth, (-.125, 0, 0)), h['duct'].move(-.060, -.016).both(), h['val'].move(.050).both(), h['val'].move(.054).flip().both(), h['ventr'].move(.045, -.020).both(), h['plate'].move(.012).both()]
    dark += [slats(h['ventr'], 2, .012, .0080, .036).both()]
    # Three upright vanes in the intake of each flank, set at an angle like gills, wire mesh behind them
    vn = []; F = h['flank']
    for x in (-.645, -.705, -.765): s, _ = F.split(lambda p, u: np.abs(p[:, 0] - x - .10 * (p[:, 2] - .60)) - .0046); s = s.offset(-.010); vn += [s, wall(s.edges(), vec=(-.034, -.050, 0))]
    add('flank_vanes', cat(*vn).both(), 'alu'); g = []
    for t in np.linspace(.44, .77, 14): s, _ = F.split(lambda p, u: np.abs(p[:, 2] - t) - .0022); g.append(s.move(-.022, -.050))
    for t in np.linspace(-.84, -.58, 11): s, _ = F.split(lambda p, u: np.abs(p[:, 0] - t) - .0022); g.append(s.move(-.022, -.050))
    add('flank_mesh', cat(*[fewer(q, 8, .0006, 4) for q in g]).both(), 'steel')
    add('mesh_low', cat(mesh(S.MOUTH, 1.868, .036), EX.pierce(mesh(((0, .335), (0, .518), (.488, .518), (.545, .432), (.545, .335)), -1.862, .042), edge=False)), 'black_plastic'); y1 = lambda x: np.interp(x, [1.330, 1.640], [.311, .231]); add('louvres', louvres(S, lambda x: .034, y1, 1.640, 1.330, 6).both(), 'black_gloss'); dark += [w('outlet', S.f_outlet, (0, 0, -.060)), h['outlet'].move(0, 0, -.065).both()]
    add('cooler', cat(*[box(1.826, 0, z, .012, .80, .0030) for z in np.linspace(.305, .435, 14)]), 'steel')
    engine(-1.060, .915, True); dark += [box(-1.18, 0, .835, .96, 1.10, .012)]
    # ---- Lamps: three round eyes in a rising row ----
    ho, ch, bl, am, at = head(S, H['lamp'], ((.470, .588, .0330), (.565, .604, .0410), (.676, .634, .0370)), [(.424, .572), (.450, .548), (.560, .543), (.720, .569), (.870, .626), (.966, .684), (.986, .734), (.958, .741)], [.0030, .0046, .0050, .0054, .0060, .0062, .0046, .0024], ([(.850, .692), (.934, .723)], [.009, .009])); LAMPS.append(at[1])
    add('head_lens', fine(H['lamp'], 2.5).offset(-.0012).both(), 'lens'); add('head_house', cat(*ho).both(), 'lamp_black'); add('head_reflector', cat(*ch).both(), 'chrome'); add('head_bulb', cat(*bl).both(), 'emit_head'); add('head_indicator', cat(*am).both(), 'lens_orange')
    ho, ch, b = tail(S, H['tail'], {'tail': ([(.520, .737), (.660, .744), (.840, .767), (.990, .796)], [.0050, .0056, .0060, .0040]), 'brake': ([(.530, .702), (.660, .706), (.790, .720)], [.0140, .0140, .0110]), 'amber': ([(.850, .729), (.960, .756)], [.0110, .0090]), 'clear': ([(.462, .690), (.460, .722)], [.0110, .0110])}); a = fine(H['tail'], 2.5).offset(-.0012); clear, red = a.split(lambda p, u: S.back(u) - .492)
    add('tail_lens', red.both(), 'lens_red'); add('tail_clear', clear.both(), 'lens'); add('tail_house', cat(*ho).both(), 'lamp_black'); add('tail_reflector', cat(*ch, b['clear']).both(), 'chrome'); add('tail_light', b['tail'].both(), 'emit_tail'); add('brake_light', b['brake'].both(), 'emit_brake'); add('tail_amber', b['amber'].both(), 'lens_orange')
    add('surrounds', fewer(soften(cat(*frit, gloss)), 4, .0003, 1.3), 'black_gloss'); add('dark', plain(EX.pierce(soften(cat(*[Soup(q.P, q.N, q.U * 0) for q in dark + [ribs]])))), 'black_plastic'); return W
