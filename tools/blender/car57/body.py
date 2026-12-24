"""Number 57: panels, glass, lamps and openings, all cut out of the one skin sheet, and what is seen through the openings."""
import shape as S
import signs as G
from signs import *
from shape import ARCH, FACE, WB, back, sill, way
A = Atlas(2.470, 1.360, .975, front=.740, rear=1.080, sqf=.95, sqr=.62, ends=1.72)
A.place('blade', .9040, .004, lambda x, y, z: ((-1.785 - x) * .60, .98 - y))
BASE, SIGNAL, DARK, THIRD = patch(.9945, .660), patch(.9945, .635), patch(.9945, .610), patch(.9945, .585)     # flat patches of the atlas
# Two pairs of pipes: every bank of the V8 has its own way out
EX = Twin(tips=[(-2.412, .440, .322), (-2.412, .548, .322)], r=.041, slash=10, gap=.016, collar=.008, can=((-2.250, .494, .322), (-1.900, .470, .318), (.128, .076)), run=[(-1.800, .420, .300), (-1.660, .330, .286), (-1.480, .190, .262), (-1.200, .085, .250), (-.850, .062, .244), (-.250, .062, .244), (.120, .062, .244)], run_r=.032, flange_at=.42, hang=[((-2.180, .600, .322), .430)], shields=((.44, .99),), sides=22)
S.f_lip_ = S.f_lip; fine = fine_(S); DEEP = .062
LAMPS = G.LAMPS

def build():
    C = caster(S); holes = [('gill', S.f_gill, dict(along=.022)), ('band', S.f_band, dict(along=.012)), ('mouth', S.f_mouth, dict(vec=(-.060, 0, 0))), ('duct', S.f_duct, dict(vec=(-.060, -.014, 0))), ('tail', S.f_tail, dict(along=.010)), ('val', S.f_val, dict(vec=(.040, 0, 0))), ('ventr', S.f_ventr, dict(vec=(.045, -.020, 0))), ('lip', S.f_lip, dict(along=.004))]
    panes = {'wind': (S.f_wind, .026), 'rearw': (S.f_rear, .030), 'doorF': (S.f_gF, .014), 'quarter': (S.f_gR, .014)}; takes = [('bonnet', S.f_bonnet), ('bumpF', S.f_bumpF), ('bumpR', S.f_bumpR), ('hatch', S.f_hatch), ('doorF', S.f_door)]
    W, h, dark, frit = shellwork(S, A, holes, takes, panes, lambda p, u: 1.196 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2], fine=(S.f_gill, S.f_band, S.f_tail))
    EX.around(h['val'].move(.040).both()); dark += [q.both() for q in liners(S, 0, .47, .044) + liners(S, 1, .47, .044)]
    dark += [h['lip'].offset(-.002).both(), h['gill'].offset(-.022).both(), h['mouth'].move(-.190).both(), shaft(W.hole['mouth'], S.f_mouth, (-.190, 0, 0)).both(), h['duct'].move(-.060, -.014).both(), h['val'].move(.040).both(), h['val'].move(.044).flip().both(), h['ventr'].move(.045, -.020).both(), slats(h['ventr'], 3, .012).both()]
    gl = [] # blades in the slots behind the wheel
    for z in np.linspace(.480, .640, 5): q, _ = h['gill'].split(lambda p, u: np.abs(p[:, 2] - z) - .0042); q = q.offset(-.006); gl += [q, wall(q.edges(), along=.014)] if len(q) else []
    add('gill_vanes', cat(*gl).both(), 'black_gloss')
    # ---- Nose: one dark recess from wing to wing, two sealed lamps deep in each half ----
    f = fine(h['band'], 4); nose = [q.both() for q in sunk(f, DEEP)]; case, mir, lit, gls = eyes(S, [(.440, .531, .090, .0400, 'main'), (.650, .549, .082, .0370, 'dip')], DEEP); am = raised(h['band'], lambda p, u: poly_sdf(S.lz(p, u), [(.870, .574), (.985, .620), (1.000, .596), (.884, .544)], .002), .018, .030)
    add('head_house', cat(*nose, case.both()), 'lamp_black'); add('nose_bars', cat(*[blade(S, z, .075, .330, .040) for z in (.500, .531, .562)]).both(), 'black_gloss'); add('head_reflector', mir.both(), 'chrome'); add('head_bulb', lit.both(), 'emit_head'); add('head_lens', gls.both(), 'lens'); add('head_indicator', am.both(), 'lens_orange')
    add('mesh_low', mesh(((0, .268), (0, .394), (.505, .394), (.528, .362), (.455, .268)), lambda y: float(C.front(max(abs(y), .004), .33)[0][0]) - .062, .032), 'black_plastic'); a, b = radiator(2.180, .235, .420, .470, 7, 44); add('cooler', a, 'steel'); add('cooler_fins', b, 'lamp_black')
    # Round driving lamps in the outer ducts
    y, z, r = .700, .345, .046; x = float(C.front(y, z)[0][0]) - .050; add('fog_house', cat(lathe([(r + .012, .012), (r + .004, .014), (r + .002, .004)], 30).rot('z', -90).move(x, y, z), hoop(x + .010, y, z, r + .005, .0040, 30, 6)).both(), 'black_gloss'); mir2 = cat(bowl(r, .034, 28).move(x + .004, y, z)); PARTS['head_reflector'] = (PARTS['head_reflector'][0] + mir2.both(), 'chrome'); PARTS['head_bulb'] = (PARTS['head_bulb'][0] + dome(x - .016, y, z, .017, .012, n=18).both(), 'emit_head'); PARTS['head_lens'] = (PARTS['head_lens'][0] + lathe([(0, .012), (r * .6, .009), (r, .004)], 26).rot('z', -90).move(x, y, z).both(), 'lens')
    # ---- Tail: the same recess, three upright bars on each side ----
    t = h['tail']; dark_ = [q.both() for q in sunk(fine(t, 4), .034)]; b = tail_bars(S, t, ((.366, .448), (.474, .556), (.582, .664)), (.764, .898), (.704, .850, .800, .862), (.272, .334, .764, .898)); add('tail_house', cat(*dark_), 'lamp_black'); add('tail_reflector', b['chrome'].both(), 'chrome'); add('tail_light', b['tail'].both(), 'emit_tail'); add('brake_light', b['brake'].both(), 'emit_brake'); add('tail_lens', b['lens'].both(), 'lens_red'); add('tail_amber', b['amber'].both(), 'lens_orange'); add('tail_clear', b['clear'].both(), 'lens')
    close(dark, frit, EX); return W
