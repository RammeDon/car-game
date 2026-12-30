"""Number 38: panels, glass, lamps and openings, all cut out of the one skin sheet, and what is seen through the openings."""
import shape as S
import signs as G
from signs import *
from shape import ARCH, FACE, WB, back, sill, way
A = Atlas(2.400, 1.400, .960, front=.800, rear=1.110, sqf=.86, sqr=.60, ends=1.60)
A.place('blade', .8850, .004, lambda x, y, z: (-1.92 - x, .84 - y))
BASE, SIGNAL, DARK, THIRD = patch(.9945, .660), patch(.9945, .635), patch(.9945, .610), patch(.9945, .585)     # flat patches of the atlas
# One round pipe on each side: a V6 has two banks
EX = Twin(tips=[(-2.360, .520, .320)], r=.049, slash=12, gap=.018, collar=.009, can=((-2.200, .490, .320), (-1.860, .455, .316), (.112, .076)), run=[(-1.760, .410, .300), (-1.640, .330, .284), (-1.470, .190, .260), (-1.200, .085, .250), (-.850, .060, .244), (-.250, .060, .244), (.120, .060, .244)], run_r=.030, flange_at=.42, hang=[((-2.120, .590, .320), .430)], shields=((.44, .99),), sides=26)
fine = fine_(S); DEEP = .060; LAMPS = G.LAMPS

def build():
    C = caster(S); holes = [('band', S.f_band, dict(along=.012)), ('mouth', S.f_mouth, dict(vec=(-.060, 0, 0))), ('duct', S.f_duct, dict(vec=(-.060, -.014, 0))), ('tail', S.f_tail, dict(along=.010)), ('val', S.f_val, dict(vec=(.040, 0, 0))), ('lip', S.f_lip, dict(along=.004))]
    panes = {'wind': (S.f_wind, .026), 'rearw': (S.f_rear, .028), 'doorF': (S.f_gF, .014), 'quarter': (S.f_gR, .014)}; takes = [('bonnet', S.f_bonnet), ('bumpF', S.f_bumpF), ('bumpR', S.f_bumpR), ('boot', S.f_boot), ('doorF', S.f_door)]
    W, h, dark, frit = shellwork(S, A, holes, takes, panes, lambda p, u: 1.238 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2], fine=(S.f_duct, S.f_band, S.f_tail))
    EX.around(h['val'].move(.040).both()); dark += [q.both() for q in liners(S, 0, .455, .044) + liners(S, 1, .455, .044)]
    dark += [h['lip'].offset(-.002).both(), h['mouth'].move(-.180).both(), shaft(W.hole['mouth'], S.f_mouth, (-.180, 0, 0)).both(), h['duct'].move(-.060, -.014).both(), h['val'].move(.040).both(), h['val'].move(.044).flip().both()]
    # ---- Nose: the dark recess, in each half one long and one round lamp, both with soft corners ----
    f = fine(h['band'], 4); nose = [q.both() for q in sunk(f, DEEP)]; case, mir, lit, gls = eyes(S, [(.400, .606, .058, .0500, 'main'), (.596, .626, .098, .0480, 'dip')], DEEP, .74); am = raised(h['band'], lambda p, u: poly_sdf(S.lz(p, u), [(.850, .632), (.945, .676), (.962, .704), (.900, .690), (.846, .668)], .008), .018, .028)
    add('head_house', cat(*nose, case.both()), 'lamp_black'); add('nose_bars', cat(*[blade(S, z, .085, .315, .036, .016, .0040) for z in (.566, .604, .642)]).both(), 'black_gloss'); add('head_reflector', mir.both(), 'chrome'); add('head_bulb', lit.both(), 'emit_head'); add('head_lens', gls.both(), 'lens'); add('head_indicator', am.both(), 'lens_orange')
    add('mesh_low', mesh(((0, .276), (0, .430), (.442, .430), (.500, .386), (.424, .276)), lambda y: float(C.front(max(abs(y), .004), .35)[0][0]) - .062, .032), 'black_plastic'); a, b = radiator(2.010, .240, .450, .440, 8, 40); add('cooler', a, 'steel'); add('cooler_fins', b, 'lamp_black')
    # ---- Tail: three upright bars on each side, painted metal between them ----
    t = h['tail']; dark_ = [q.both() for q in sunk(fine(t, 4), .034)]; b = tail_bars(S, t, ((.440, .522), (.548, .630), (.656, .738)), (.798, .928), (.776, .884, .834, .894), (.354, .414, .798, .928)); add('tail_house', cat(*dark_), 'lamp_black'); add('tail_reflector', b['chrome'].both(), 'chrome'); add('tail_light', b['tail'].both(), 'emit_tail'); add('brake_light', b['brake'].both(), 'emit_brake'); add('tail_lens', b['lens'].both(), 'lens_red'); add('tail_amber', b['amber'].both(), 'lens_orange'); add('tail_clear', b['clear'].both(), 'lens')
    close(dark, frit, EX); return W
