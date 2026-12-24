"""Number 52: panels, glass, lamps and openings, all cut out of the one skin sheet, and what is seen through the openings."""
import shape as S
import signs as G
from signs import *
from shape import ARCH, FACE, WB, back, sill, way
A = Atlas(2.480, 1.430, 1.010, front=.860, rear=1.150, sqf=.74, sqr=.56, ends=1.76)
A.place('blade', .9050, .004, lambda x, y, z: (-1.93 - x, .92 - y)); A.place('plateL', .9050, .345, lambda x, y, z: (-1.93 - x, 1.62 - z)); A.place('plateR', .9050, .425, lambda x, y, z: (x + 2.46, 1.62 - z))
BASE, SIGNAL, DARK, THIRD = patch(.9945, .660), patch(.9945, .635), patch(.9945, .610), patch(.9945, .585)     # flat patches of the atlas
# Four pipes side by side in the middle: a flat crank fires left, right, left, right, and all of it comes out here
EX = System(tips=[(-2.448, -.171, .338), (-2.448, -.057, .338), (-2.448, .057, .338), (-2.448, .171, .338)], r=.046, slash=8, gap=.018, collar=.009, can=((-2.270, 0, .340), (-1.960, 0, .334), (.285, .088)), run=[(-1.850, 0, .312), (-1.700, 0, .290), (-1.500, 0, .266), (-1.200, 0, .258), (-.850, 0, .252), (-.250, 0, .252), (.120, 0, .252)], run_r=.046, flange_at=.44, hang=[((-2.150, .220, .340), .470), ((-2.150, -.220, .340), .470)], shields=((.10, .34), (.48, .99)), sides=24)
fine = fine_(S); DEEP = .070; LAMPS = G.LAMPS

def build():
    C = caster(S); holes = [('gill', S.f_gill, dict(along=.022)), ('band', S.f_band, dict(along=.012)), ('mouth', S.f_mouth, dict(vec=(-.060, 0, 0))), ('duct', S.f_duct, dict(vec=(-.060, -.014, 0))), ('tail', S.f_tail, dict(along=.010)), ('val', S.f_val, dict(vec=(.040, 0, 0))), ('ventr', S.f_ventr, dict(vec=(.045, -.020, 0))), ('lip', S.f_lip, dict(along=.004)), ('outlet', S.f_outlet, dict(vec=(0, 0, -.022)))]
    panes = {'wind': (S.f_wind, .026), 'rearw': (S.f_rear, .028), 'doorF': (S.f_gF, .014), 'quarter': (S.f_gR, .013)}; takes = [('bonnet', S.f_bonnet), ('bumpF', S.f_bumpF), ('bumpR', S.f_bumpR), ('boot', S.f_boot), ('doorF', S.f_door)]
    W, h, dark, frit = shellwork(S, A, holes, takes, panes, lambda p, u: 1.262 - .012 * (p[:, 1] / .45) ** 2 - p[:, 2], fine=(S.f_gill, S.f_band, S.f_tail), step=.0120, angle=8.5, light=2.6)
    EX.around(h['val'].move(.040).both()); dark += [q.both() for q in liners(S, 0, .49, .046) + liners(S, 1, .49, .046)]
    dark += [h['lip'].offset(-.002).both(), h['gill'].offset(-.022).both(), h['mouth'].move(-.190).both(), shaft(W.hole['mouth'], S.f_mouth, (-.190, 0, 0)).both(), h['duct'].move(-.060, -.014).both(), h['val'].move(.040).both(), h['val'].move(.044).flip().both(), h['ventr'].move(.045, -.020).both(), slats(h['ventr'], 3, .012).both()]
    # The large outlet of the bonnet: hot air from the radiator goes up here and presses the nose down
    y1 = lambda x: np.interp(x, [1.360, 1.700], [.281, .246]); add('louvres', louvres(S, lambda x: .034, y1, 1.698, 1.362, 7, .036, .011).both(), 'black_gloss'); dark += [shaft(W.hole['outlet'], S.f_outlet, (0, 0, -.085)).both(), h['outlet'].move(0, 0, -.092).both()]
    gl = [] # blades in the slots behind the wheel
    for z in np.linspace(.525, .695, 6): q, _ = h['gill'].split(lambda p, u: np.abs(p[:, 2] - z) - .0042); q = q.offset(-.006); gl += [q, wall(q.edges(), along=.014)] if len(q) else []
    add('gill_vanes', cat(*gl).both(), 'black_gloss')
    # ---- Nose: the dark recess, in each half three upright lamps, the same three as in the tail ----
    f = fine(h['band'], 4); nose = [q.both() for q in sunk(f, DEEP)]; case, mir, lit, gls = eyes(S, [(.480, .668, .0330, .0660, 'main'), (.575, .670, .0330, .0660, 'main'), (.668, .674, .0330, .0660, 'main')], DEEP); am = raised(h['band'], lambda p, u: poly_sdf(S.lz(p, u), [(.860, .640), (.935, .668), (.950, .752), (.870, .738)], .008), .020, .030)
    add('head_house', cat(*nose, case.both()), 'lamp_black'); add('nose_bars', cat(*[blade(S, z, .085, .390, .042, .018, .0045) for z in (.612, .663, .714)]).both(), 'black_gloss'); add('head_reflector', mir.both(), 'chrome'); add('head_bulb', lit.both(), 'emit_head'); add('head_lens', gls.both(), 'lens'); add('head_indicator', am.both(), 'lens_orange')
    add('mesh_low', mesh(((0, .292), (0, .462), (.562, .462), (.592, .428), (.524, .292)), lambda y: float(C.front(max(abs(y), .004), .38)[0][0]) - .064, .034), 'black_plastic'); a, b = radiator(2.110, .260, .490, .500, 8, 44); add('cooler', a, 'steel'); add('cooler_fins', b, 'lamp_black')
    # ---- Tail ----
    t = h['tail']; dark_ = [q.both() for q in sunk(fine(t, 4), .036)]; b = tail_bars(S, t, ((.412, .498), (.526, .612), (.640, .726)), (.824, .964), (.772, .900, .862, .928), (.306, .372, .824, .964), .036); add('tail_house', cat(*dark_), 'lamp_black'); add('tail_reflector', b['chrome'].both(), 'chrome'); add('tail_light', b['tail'].both(), 'emit_tail'); add('brake_light', b['brake'].both(), 'emit_brake'); add('tail_lens', b['lens'].both(), 'lens_red'); add('tail_amber', b['amber'].both(), 'lens_orange'); add('tail_clear', b['clear'].both(), 'lens')
    close(dark, frit, EX); return W
