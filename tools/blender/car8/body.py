"""Number 8: bonnet, doors, hatch, glass, lamps and openings cut out of the skin, and what is seen through them."""
import shape as S
from kit import *
from tusk import *
from exhaust import System
from shape import ARCH, FACE, WB
A = Atlas(1.960, 1.360, .912, front=.760, rear=.980, sqf=.76, sqr=.58)
A.place('blade', .8560, .012, lambda x, y, z: (-1.36 - x, .66 - y))
BASE, SECOND, DARK, THIRD = patch(.9945, .490), patch(.9945, .470), patch(.9945, .450), patch(.9945, .430)     # flat patches of the atlas
# Two short pipes side by side in the middle of the tail, the silencer lies across behind the gearbox
EX = System(tips=[(-1.836, .046, .352), (-1.836, -.046, .352)], r=.036, slash=14, gap=.016, collar=.009, can=((-1.700, 0, .372), (-1.500, 0, .372), (.230, .082)), run=[(-1.440, .020, .360), (-1.360, .150, .300), (-1.180, .215, .250), (-.960, .205, .245), (-.800, .120, .300)], flange_at=.45, hang=[((-1.600, .180, .420), .52), ((-1.600, -.180, .420), .52)], shields=((.02, .60),))
fine = lambda q, a=4., d=.0004: S.SKIN.fewer(q, a, d, 1.6); LAMPS = []

def build():
    W = Shop(S, fine=(S.f_scoop, S.f_lamp, S.f_tail, S.f_gR)); C = caster(S)
    for i in (0, 1): W.cut('arch', S.f_arch(i), False)
    for nm, f in (('scoop', S.f_scoop), ('lamp', S.f_lamp), ('mouth', S.f_mouth), ('duct', S.f_duct), ('tail', S.f_tail), ('plate', S.f_plate), ('val', S.f_val), ('ventr', S.f_ventr), ('lip', S.f_lip), ('outlet', S.f_outlet), ('gr', S.f_gR)): W.cut(nm, f)
    for nm, f in (('bonnet', S.f_bonnet), ('hatch', S.f_hatch), ('door', S.f_door)): W.take(nm, f)
    cowl = W.out_of_all('cowl', S.f_cowl, ('bonnet',)); H = W.hole; PANES = {'wind': (S.f_wind, .022), 'door': (S.f_gF, .013), 'rear': (S.f_rear, .024)}
    for k, (f, _) in PANES.items(): W.out_of_all(k, f)
    opens = [(S.f_scoop, dict(vec=(-.055, -.006, 0))), (S.f_lamp, dict(along=.008)), (S.f_mouth, dict(vec=(-.060, 0, 0))), (S.f_duct, dict(vec=(-.055, -.014, 0))), (S.f_tail, dict(along=.008)), (S.f_plate, dict(vec=(.012, 0, 0))), (S.f_val, dict(vec=(.045, 0, 0))), (S.f_ventr, dict(vec=(.045, -.016, 0))), (S.f_lip, dict(along=.004)), (S.f_outlet, dict(vec=(0, 0, -.020))), (S.f_cowl, dict(along=.005)), (S.f_gR, dict(along=.016))] + [(f, dict(along=.007)) for f, _ in PANES.values()]
    paint, gloss, ribs = W.finish(opens, [S.f_arch(0), S.f_arch(1)]); add('body', fewer(A.charted(paint), 4, .0003, 1.3, seams=True, line_at=W.line_at), 'paint'); frit, dark = [], []
    for k, (f, wd) in PANES.items():
        c, b = W.glass(k, f, wd); frit.append(b.both())
        if k == 'wind': band, c = c.split(lambda p, u: 1.214 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2]); add('sunstrip', A.on(band.offset(.0006).both(), 'top'), 'paint'); add('sunstrip_in', band.offset(-.004).flip().both(), 'lining')
        add('glass_' + k, c.both(), 'glass_front' if k == 'wind' else 'glass')
    dark += [fine(cowl).offset(-.004).both(), fine(H['lip']).offset(-.002).both()]
    # ---- Behind the openings ----
    h = {k: fine(v, 5) for k, v in H.items() if v is not None}; EX.around(h['val'].move(.045).both())
    dark += [q.both() for q in liners(S, 0, .50, .020) + liners(S, 1, .50, .050)] + [h['scoop'].move(-.110, -.008).both(), wall(on_line(h['scoop'].edges(), S.f_scoop), vec=(-.115, -.008, 0)).flip().both(), h['mouth'].move(-.120).both(), wall(on_line(h['mouth'].edges(), S.f_mouth), vec=(-.125, 0, 0)).flip().both(), h['duct'].move(-.055, -.014).both(), h['val'].move(.045).both(), h['val'].move(.049).flip().both(), h['ventr'].move(.045, -.016).both(), h['plate'].move(.012).both(), h['gr'].offset(-.050).both(), wall(on_line(h['gr'].edges(), S.f_gR), along=.052).flip().both()]
    dark += [slats(h['duct'], 2, -.012).both(), slats(h['ventr'], 3, .012).both()]; add('scoop_vanes', slats(h['scoop'], 4, -.016, .0042, .055).both(), 'black_gloss')
    # Slats in the rear side windows: they lie in the opening like shutters
    q = h['gr']; bl = []
    zz = np.linspace(.944, 1.206, 11)
    for z in zz: s, _ = q.split(lambda p, u: np.abs(p[:, 2] - z) - .0105); t = (s.P[..., 2] - z + .0105) / .021; P = s.P - s.N * (.004 + .022 * t[..., None]); s = Soup(P, s.N * [1, 1, 1] + [0, 0, .9], s.U); s = Soup(s.P, s.N / np.linalg.norm(s.N, axis=-1, keepdims=True), s.U); bl += [s, wall(s.edges(), vec=(0, -.004, -.0016))]
    add('shutters', cat(*bl).both(), 'black_plastic')
    add('mesh_low', mesh(S.MOUTH, 1.792, .032), 'black_plastic'); y1 = lambda x: np.interp(x, [1.255, 1.500], [.259, .201]); add('louvres', louvres(S, lambda x: .064, y1, 1.500, 1.255, 5).both(), 'black_gloss'); dark += [wall(on_line(H['outlet'].edges(), S.f_outlet), vec=(0, 0, -.060)).flip().both(), h['outlet'].move(0, 0, -.065).both()]
    # Cooler in the nose, seen through the mesh, with a bar in the second colour in front of it
    add('cooler', cat(*[box(1.752, 0, z, .012, .78, .0030) for z in np.linspace(.275, .425, 15)]), 'steel')
    engine(-1.060, .900); dark += [box(-1.18, 0, .820, .92, 1.10, .012)]
    # ---- Lamps ----
    ho, ch, bl, am, at = head(S, H['lamp'], ((.494, .584, .0440), (.634, .630, .0360)), [(.412, .529), (.560, .541), (.700, .589), (.820, .661), (.898, .734), (.905, .757), (.880, .751)], [.0046, .0050, .0054, .0060, .0062, .0046, .0024], ([(.800, .692), (.862, .728)], [.009, .009])); LAMPS.extend(at[:1])
    add('head_lens', fine(H['lamp'], 2.5).offset(-.0012).both(), 'lens'); add('head_house', cat(*ho).both(), 'lamp_black'); add('head_reflector', cat(*ch).both(), 'chrome'); add('head_bulb', cat(*bl).both(), 'emit_head'); add('head_indicator', cat(*am).both(), 'lens_orange')
    ho, ch, b = tail(S, H['tail'], {'tail': ([(.460, .738), (.590, .763), (.760, .819), (.885, .886)], [.0050, .0056, .0062, .0044]), 'brake': ([(.474, .710), (.600, .722), (.700, .752)], [.0130, .0140, .0110]), 'amber': ([(.752, .776), (.862, .838)], [.0110, .0090]), 'clear': ([(.402, .698), (.402, .738)], [.0100, .0100])}); a = fine(H['tail'], 2.5).offset(-.0012); clear, red = a.split(lambda p, u: S.back(u) - .430)
    add('tail_lens', red.both(), 'lens_red'); add('tail_clear', clear.both(), 'lens'); add('tail_house', cat(*ho).both(), 'lamp_black'); add('tail_reflector', cat(*ch, b['clear']).both(), 'chrome'); add('tail_light', b['tail'].both(), 'emit_tail'); add('brake_light', b['brake'].both(), 'emit_brake'); add('tail_amber', b['amber'].both(), 'lens_orange')
    add('surrounds', fewer(soften(cat(*frit, gloss)), 4, .0003, 1.3), 'black_gloss'); add('dark', plain(EX.pierce(soften(cat(*[Soup(q.P, q.N, q.U * 0) for q in dark + [ribs]])))), 'black_plastic'); return W
