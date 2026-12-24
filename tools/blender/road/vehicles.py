"""Group `vehicles`: ordinary cars of ordinary people, a service van, an ambulance, a motorhome, a trailer, an old tractor. Own designs that remind of a period."""
import math
import numpy as np
from kit import *
from bodywork import *

def ramp(xs, ys): return lambda z: float(np.interp(z, xs, ys))
def info(T, wheels, seats=(), tints=()):
    """For the game: where the wheels stand and how large they are, where somebody could sit, colours that suit the paint."""
    if T.far: return
    T.info['wheels'] = [dict(at=[round(x, 3), round(r, 3), round(z, 3)], radius=round(r, 3), width=round(w, 3)) for x, z, r, w in wheels]; T.info['seats'] = [[round(float(v), 3) for v in s] for s in seats]; T.info['tints'] = list(tints); T.info['front'] = '+z'
def floor_box(T, x, y0, y1, z0, z1, key='trim'):
    """Floor and door linings: an open box, seen from inside. In the far version a dark block behind the glass."""
    if T.far: T.box('ink', (-x, x), (y1 - .30, y1 + .28), (z0 + .25, z1 - .55), skip='y', keep=True); return
    for sg in (-1, 1): q = tri([[(sg * x, y0, z0), (sg * x, y0, z1), (sg * x, y1, z1), (sg * x, y1, z0)][::-sg]]); T.add('things', q, plan_uv(key, q))
    T.quads('things', [(-x, y0, z1), (x, y0, z1), (x, y0, z0), (-x, y0, z0)], np.tile(Reg('under').full(.5, .5), (4, 1)))
def underside(T, x, y, z0, z1):
    """What closes the car from below, with the exhaust and the axles just to be seen."""
    T.quads('things', [[(-x, y, z0), (x, y, z0), (x, y, z1), (-x, y, z1)]], np.tile(Reg('under').full(.5, .5), (4, 1)))

# ---- The estate ----
@model('estate_80s', 'vehicles', reach=1.2)
def estate_80s(T):
    """A long square estate with upright glass, thick bumpers and a roof rack: the car of every Swedish family once."""
    B = Body(T); W, F, R_, r = .855, 2.34, -2.44, .312; zf, zr = 1.46, -1.20
    top = ramp([-2.5, .90, 1.6, 2.4], [.930, .930, .905, .845]); lift = lambda y, z: y if y < .6 else .6 + (y - .6) * (top(z) - .6) / (.93 - .6)
    zs = T.n([1.75, 1.35, .90, .3, -.5, -1.2, -1.8], [.9])
    rows = T.n([(.225, .10, .14, .16), (.25, .035, .05, .06), (.36, .012, .012, .012), (.56, .0, .0, .0), (.64, .001, .004, .0), (.70, .006, .010, .004), (.86, .020, .022, .016), (.905, .030, .034, .024), (.925, .046, .052, .036), (.930, .075, .085, .055)], [(.225, .03, .05, .06), (.56, .0, .0, .0), (.93, .06, .06, .05)])
    low = Tub(W, F, R_, rows, .11, .10, .05, .03, T.n((0, .3, .6, .85, 1), (0, 1)), zs, T.n(3, 2), 0, (.012, .012), lift, .030)
    near = {} if T.far else dict(lamp=low.front([(.335, .650), (.845, .650), (.845, .820), (.335, .820)]), grille=low.front(rect(-.31, .645, .31, .822)), tail=low.back([(.675, .585), (.865, .585), (.865, .900), (.675, .900)]))
    skin, *w_ = panes(T, low, [], extra=dict(f=low.side(arc(zf, r, .375, T.n(11, 5), square=.05)), r=low.side(arc(zr, r, .375, T.n(11, 5), square=.05)), **near)); wells(T, w_[:2], [(zf, r), (zr, r)], .375)
    if near: inlay(T, B, w_[2], 'lamp_80'); inlay(T, B, w_[3], 'grille_80', .012, 'chrome', True); inlay(T, B, w_[4], 'tail_80', .010)
    else: B.paint(skin); B.put('front', 'lamp_80', rect(.335, .65, .80, .81), .02); B.put('front', 'grille_80', rect(-.31, .645, .31, .82), .02, two=False); B.put('back', 'tail_80', rect(.675, .585, .80, .90), .02)
    B.paint(skin); B.paint(low.deck(.028, upto=.80))
    # Greenhouse
    g = T.n([(.90, .0, .0, .0), (.945, .004, .03, .01), (1.14, .048, .230, .070), (1.36, .116, .458, .152), (1.40, .135, .510, .176), (1.422, .165, .565, .205), (1.434, .21, .64, .25)], [(.90, 0, 0, 0), (1.375, .122, .475, .16), (1.434, .21, .64, .25)])
    top = Tub(.780, 1.02, -2.33, g, .13, .09, .10, .03, T.n((0, .4, .75, 1), (0, 1)), T.n([.30, -.4, -1.2], [.2]), T.n(3, 2), -.45, (0, .02), None, .022)
    side = [((.755, .950), (.10, .950), (.10, 1.345), (.46, 1.345)), ((.03, .950), (-.80, .950), (-.80, 1.345), (.03, 1.345)), ((-.88, .950), (-2.14, .950), (-2.03, 1.345), (-.88, 1.345))] if not T.far else [((.755, .95), (-2.13, .95), (-2.05, 1.345), (.46, 1.345))]
    skin, = panes(T, top, [(top.side(o), .035) for o in side] + [(rect(-.70, .945, .70, 1.360), .06, .022), (top.back(rect(-.64, .985, .64, 1.330)), .05, .022)]); shell = [skin, top.deck(.022)]
    [B.paint(p) for p in shell]; lining(T, top.simple((0, 3, 6), (.30, -1.2)), T.glazing) if not T.far else None; floor_box(T, .74, .30, .925, -2.25, 1.0); underside(T, .72, .24, -2.35, 2.25)
    # Seams
    for z, foot in ((1.005, .27), (.065, .27)): B.line('side', [(z, foot), (z, .60), (z - .01, .925)])
    B.line('side', [(1.005, .27), (-.72, .27)]); B.line('side', [(-.72, .27), (-.80, .42), (-.86, .70), (-.86, .925)]); B.line('side', [(.80, .938), (-2.2, .938)], .014, 'black', height=.006)
    B.line('top', [(.675, 2.20), (.70, 1.6), (.704, 1.17)]); B.line('back', [(.66, .62), (.66, .93)]); B.line('back', [(-.66, .62), (.66, .62)], two=False)
    B.line('side', [(-1.66, .77), (-1.50, .77), (-1.50, .62), (-1.66, .62)], .005, closed=True, r=.03) if not T.far else None
    B.line('side', [(1.06, .565), (-.80, .565)], .045, 'black', height=.008); B.line('side', [(1.98, .565), (1.86, .565)], .045, 'black', height=.008); B.line('side', [(-1.60, .565), (-2.25, .565)], .045, 'black', height=.008)
    # Nose
    T.box('ink', (-.02, .02), (.72, .75), (F + .01, F + .03))
    for zz, sg in ((F, 1), (R_, -1)): bumper(T, W + .012, zz, sg, .385, .545, .085, 'black', 1.92 if sg > 0 else -1.66, .12)
    plate(T, 0, .465, F + .108, 'p_estate'); plate(T, 0, .70, R_ - .012, 'p_estate', back=True); T.box('chrome', (-.30, .30), (.775, .800), (R_ - .030, R_ + .02), .005)
    # Sides
    handles(T, B, [(.17, .82), (-.70, .82)]); mirror_pair(T, .765, .945, .70, .15, .105, 'ink', .055)
    wiper(T, B, 'front', (-.10, .935), (-.36, 1.02), (-.60, 1.00)); wiper(T, B, 'front', (.45, .935), (.20, 1.02), (-.05, 1.00)); wiper(T, B, 'back', (.0, .965), (-.20, 1.03), (-.42, 1.02))
    for sg in (-1, 1): T.tube('black', [(sg * .575, 1.425, -.15), (sg * .58, 1.482, -.20), (sg * .585, 1.485, -1.95), (sg * .58, 1.43, -2.02)], .012, 5); [T.box('black', (sg * .57, sg * .595), (1.42, 1.48), (q - .02, q + .02)) for q in (-.8, -1.4)]
    T.tube('chrome', [(-.80, .93, 1.30), (-.815, 1.62, 1.12)], .003, 3); T.tube('rust', [(.42, .23, -1.9), (.42, .25, -2.46)], .026, 7, caps=(True, False)); T.box('ink', (-.30, .30), (.25, .36), (F - .05, F + .01))
    # Inside
    for x in (-.36, .36): seat(T, x, .40, .02)
    bench(T, .42, -.78, 1.30); steering(T, .36, .86, .52); T.far or T.prism('trim', [(.60, .66), (.62, .86), (.80, .93), (1.0, .92), (1.0, .60)], -.72, .72, .02, plane='zy'); T.far or T.sign('things', (.70, .64, .60), (-1, 0, 0), (0, 1, .1), 1.40, .24, 'dash'); T.far or T.box('seat_b', (-.60, .60), (.44, .47), (-2.2, -1.12)); T.far or [T.box(k, (x, x + a), (.47, .47 + h), (z, z + b), .012) for k, x, a, h, z, b in (('brown', -.50, .42, .26, -2.0, .55), ('darkgreen', .05, .46, .20, -1.75, .34))]
    ws = [(sx * (.855 - .10), z, r, .185) for z in (zf, zr) for sx in (1, -1)]; [wheel(T, x + math.copysign(.0, x), z, q, w, 'w_estate', .64, side=math.copysign(1, x), steer=6 if z > 0 else 0) for x, z, q, w in ws]
    info(T, ws, [(.36, .58, -.10), (-.36, .58, -.10), (.36, .60, -.85), (-.36, .60, -.85)], ['7f8b8e', '7b1f1b', 'd9d6c9', '274064', '5b6247', 'a58b55']); T.hull((.86, .47, 2.42), (0, .55, -.05)); T.hull((.68, .26, 1.45), (0, 1.18, -.75))
def bumper(T, W, z, sg, y0, y1, out, key, wrap, r=.10, bow=.05, bevel=.022, ends=.035):
    """A bar round the nose (sg 1) or tail (-1) that reaches along the side to z = `wrap`."""
    E = z + sg * out; pl = [(0, E), (W * .45, E - sg * bow * .20), (W - r, E - sg * bow * .81)] + [(W - r + r * math.sin(a), E - sg * (bow * .81 + r * (1 - math.cos(a)))) for a in (T.n([.35, .75, 1.15, 1.57], [1.57]))] + [(W, wrap)]; pl = np.array(pl); d = unit(np.gradient(pl, axis=0)); nr = np.stack([-d[:, 1], d[:, 0]], 1) * sg; prof = T.n([(-out * .9, y0 + bevel), (-bevel, y0), (0, y0 + bevel), (0, y1 - bevel), (-bevel, y1), (-out * .95, y1)], [(-.02, y0), (0, y0), (0, y1), (-out, y1)])
    nr = nr * np.where((nr * np.stack([pl[:, 0], sg * np.ones(len(pl))], 1)).sum(1) >= 0, 1, -1)[:, None]; P = np.array([[(p[0] + n[0] * o, y, p[1] + n[1] * o) for o, y in prof] for p, n in zip(pl, nr)]); q = grid(P); q = q if sg > 0 else q[:, ::-1]; q = both(q); T.add('tint' if key is None else 'things', q, Body(T).uv(q) if key is None else plan_uv(key, q), None, 34)
    c = P[-1]; f = np.array([[c[0], c[i], c[i + 1]] for i in range(1, len(c) - 1)]); f = f if (np.cross(f[0][1] - f[0][0], f[0][2] - f[0][0])[2] < 0) == (sg > 0) else f[:, ::-1]; f = both(f); T.add('tint' if key is None else 'things', f, Body(T).uv(f) if key is None else plan_uv(key, f), None, 5)

# ---- The small hatchback ----
@model('hatch_90s', 'vehicles', reach=1.2)
def hatch_90s(T):
    """A small three-door with round edges, grey bumpers and plastic wheel covers."""
    B = Body(T); W, F, R_, r = .815, 1.92, -1.84, .285; zf, zr = 1.21, -1.25
    top = ramp([-1.9, .85, 1.25, 1.6, 1.92], [.965, .925, .870, .795, .690]); lift = lambda y, z: y if y < .55 else .55 + (y - .55) * (top(z) - .55) / (.93 - .55)
    rows = T.n([(.19, .12, .22, .18), (.225, .035, .08, .06), (.30, .012, .015, .015), (.44, .004, .0, .0), (.52, .010, .012, .006), (.545, .012, .050, .040), (.68, .0, .075, .046), (.82, .010, .125, .055), (.89, .028, .185, .068), (.922, .052, .245, .090), (.93, .085, .30, .12)], [(.19, .05, .1, .1), (.44, 0, 0, 0), (.68, .0, .07, .045), (.93, .06, .22, .09)])
    low = Tub(W, F, R_, rows, .34, .24, .10, .06, T.n((0, .4, .75, 1), (0, 1)), T.n([1.1, .75, .1, -.6, -1.2], [.8]), T.n(5, 2), 0, (.030, .035), lift, .045)
    bars = dict(fb=low.front(rect(-1.30, .285, 1.30, .520)), rb=low.back(rect(-1.27, .285, 1.27, .520))); near = bars if T.far else dict(**bars, lamp=rounded(low.front([(.30, .588), (.84, .600), (.80, .715), (.33, .690)]), .03, 2), grille=low.front(rect(-.24, .605, .24, .672)), tail=rounded(low.back([(.60, .585), (.84, .585), (.80, .890), (.60, .890)]), .03, 2))
    skin, *w_ = panes(T, low, [], extra=dict(f=low.side(arc(zf, r, .335, T.n(11, 5))), r=low.side(arc(zr, r, .335, T.n(11, 5))), **near)); wells(T, w_[:2], [(zf, r), (zr, r)], .335, .24); B.paint(skin)
    [inlay(T, B, w_[k], 'black', .016, 'black', True, smooth=50) for k in (2, 3)]
    if not T.far: inlay(T, B, w_[4], 'lamp_90'); inlay(T, B, w_[5], 'grille_90', .004, 'black', True); inlay(T, B, w_[6], 'tail_90')
    else: B.put('front', 'lamp_90', rect(.32, .59, .66, .70), .03); B.put('back', 'tail_90', rect(.60, .58, .72, .89), .03)
    B.tree = None; B.paint(low.deck(.045, upto=.60))
    g = T.n([(.90, .0, .0, .0), (.95, .006, .045, .02), (1.12, .045, .260, .105), (1.31, .110, .505, .245), (1.355, .132, .575, .295), (1.385, .165, .66, .36), (1.40, .215, .78, .45)], [(.90, 0, 0, 0), (1.32, .115, .52, .25), (1.40, .215, .78, .45)])
    top_ = Tub(.742, 1.10, -1.76, g, .17, .15, .13, .06, T.n((0, .45, .8, 1), (0, 1)), T.n([.4, -.3, -.9], [.1]), T.n(4, 2), -.35, (.01, .035), None, .035)
    side = [((.70, .965), (-.42, .970), (-.42, 1.315), (.285, 1.315)), ((-.50, .985), (-1.36, 1.010), (-1.22, 1.30), (-.50, 1.315))] if not T.far else [((.70, .965), (-1.36, .99), (-1.22, 1.31), (.285, 1.315))]
    skin, = panes(T, top_, [(top_.side(o), .05) for o in side] + [(rect(-.64, .965, .64, 1.325), .08, .024), (top_.back(rect(-.56, .985, .56, 1.300)), .07, .024)]); [B.paint(p) for p in (skin, top_.deck(.035))]
    T.far or lining(T, top_.simple((0, 3, 6), (.2, -.9)), T.glazing); floor_box(T, .70, .28, .925, -1.70, 1.0); underside(T, .66, .215, -1.72, 1.80)
    B.line('side', [(.855, .24), (.86, .60), (.84, .915)]); B.line('side', [(-.46, .24), (-.47, .60), (-.465, .930)]); B.line('side', [(.855, .24), (-.46, .24)]); B.line('side', [(1.60, .535), (1.55, .535)]); B.line('side', [(.80, .945), (-1.60, .972)], .012, 'black', height=.005)
    B.line('side', [(.845, .475), (-.45, .475)], .050, 'black', height=.009); B.line('top', [(.50, 1.70), (.60, 1.35), (.626, 1.13)]); B.line('top', [(.50, 1.70), (.0, 1.745)]); B.line('back', [(.60, .56), (.62, .93)]); B.line('back', [(-.60, .56), (.60, .56)], two=False)
    T.box('ink', (-.36, .36), (.30, .36), (F - .02, F + .021))
    B.put('side', 'amber_lens', rect(1.545, .58, 1.60, .615), .008, n=(1, 1)); plate(T, 0, .415, F + .030, 'p_hatch', w=.52, h=.11); plate(T, 0, .665, R_ + .030, 'p_hatch', back=True); T.box('ink', (-.20, .20), (.735, .755), (R_ + .035, R_ + .075), .005)
    handles(T, B, [(-.35, .84)]); mirror_pair(T, .70, .945, .66, .15, .11, 'ink', .055); wiper(T, B, 'front', (-.10, .940), (-.32, 1.03), (-.56, 1.01)); wiper(T, B, 'front', (.42, .940), (.20, 1.03), (-.04, 1.01)); wiper(T, B, 'back', (.0, .975), (-.16, 1.04), (-.34, 1.03))
    T.tube('black', [(0, 1.42, .12), (0, 1.62, -.16)], .004, 3); T.tube('rust', [(-.36, .20, -1.5), (-.36, .21, -1.86)], .022, 6, caps=(True, False)); T.far or T.box('white', (.52, .60), (.98, 1.03), (.60, .61))
    for x in (-.34, .34): seat(T, x, .37, -.08, 'seat')
    bench(T, .40, -.86, 1.16, 'seat', .52); steering(T, .34, .83, .46, .18); T.far or T.prism('trim', [(.54, .62), (.56, .84), (.78, .93), (1.0, .92), (1.0, .60)], -.68, .68, .02, plane='zy'); T.far or T.sign('things', (.66, .60, .54), (-1, 0, 0), (0, 1, .1), 1.32, .24, 'dash')
    ws = [(sx * (W - .095), z, r, .165) for z in (zf, zr) for sx in (1, -1)]; [wheel(T, x, z, q, w, 'w_hatch', .62, side=math.copysign(1, x), steer=-9 if z > 0 else 0, dish=.012) for x, z, q, w in ws]
    info(T, ws, [(.34, .55, -.18), (-.34, .55, -.18)], ['9c1f1c', '2f5d6b', 'e2e0d8', '23314f', '6f7376', '3f6b45']); T.hull((.82, .45, 1.90), (0, .55, .04)); T.hull((.64, .26, 1.1), (0, 1.16, -.45))

# ---- The modern SUV ----
@model('suv_10s', 'vehicles', reach=1.2)
def suv_10s(T):
    """A tall family car of the last years: large grille, narrow lamps, black plastic round the wheels, rails on the roof."""
    B = Body(T); W, F, R_, r = .925, 2.27, -2.25, .355; zf, zr = 1.36, -1.31
    top = ramp([-2.3, .95, 1.4, 1.9, 2.27], [1.135, 1.080, 1.045, .985, .900]); lift = lambda y, z: y if y < .70 else .70 + (y - .70) * (top(z) - .70) / (1.08 - .70)
    rows = T.n([(.24, .13, .20, .20), (.28, .050, .09, .09), (.40, .020, .02, .02), (.55, .012, .0, .0), (.72, .0, .015, .005), (.88, .0, .040, .020), (.96, .012, .070, .030), (1.03, .036, .125, .055), (1.07, .066, .185, .085), (1.08, .10, .24, .12)], [(.24, .08, .1, .1), (.55, .01, 0, 0), (.88, .0, .04, .02), (1.08, .08, .19, .09)])
    low = Tub(W, F, R_, rows, .36, .26, .10, .07, T.n((0, .4, .75, 1), (0, 1)), T.n([1.6, .86, .2, -.6, -1.3], [.86]), T.n(5, 2), 0, (.030, .030), lift, .040); A_ = .405
    ring = lambda z, q: low.side(arc(z, r + .01, q, T.n(11, 5), low=.1)); ex = dict(f=ring(zf, A_), r=ring(zr, A_), F=ring(zf, A_ + .055), R=ring(zr, A_ + .055), s=low.side(rect(-1.0, .1, 1.0, .375)), lamp=rounded(low.front([(.44, .770), (1.02, .815), (1.0, .905), (.50, .880)]), .02, 1), grille=rounded(low.front([(-.40, .60), (.40, .60), (.46, .86), (-.46, .86)]), .04, 2), intake=rounded(low.front([(-.70, .30), (.70, .30), (.78, .50), (-.78, .50)]), .04, 2), tail=rounded(low.back([(.52, .865), (1.10, .875), (1.02, 1.02), (.56, 1.005)]), .03, 1), low=rounded(low.back([(-.80, .30), (.80, .30), (.86, .55), (-.86, .55)]), .04, 2)) if not T.far else dict(f=ring(zf, A_), r=ring(zr, A_))
    skin, *w_ = panes(T, low, [], extra=ex); wells(T, w_[:2], [(zf, r + .01), (zr, r + .01)], A_, .28, floor=.24); B.paint(skin); B.paint(low.deck(.040, upto=.70))
    for p, *_ in w_[2:5]: clad(T, B, p)
    if not T.far: inlay(T, B, w_[5], 'lamp_10'); inlay(T, B, w_[6], 'grille_10', .010, 'black', True); inlay(T, B, w_[7], 'black', .008, 'black', True); inlay(T, B, w_[8], 'tail_10', .010); inlay(T, B, w_[9], 'black', .010, 'black', True)
    else: B.put('front', 'lamp_10', rect(.44, .79, .78, .89), .03); B.put('front', 'grille_10', rect(-.42, .60, .42, .86), .03, two=False); B.put('back', 'tail_10', rect(.54, .87, .80, 1.01), .03)
    B.tree = None
    g = T.n([(1.04, .0, .0, .0), (1.10, .006, .055, .02), (1.28, .040, .265, .095), (1.52, .105, .565, .245), (1.585, .130, .655, .300), (1.62, .165, .75, .37), (1.635, .215, .88, .46)], [(1.04, 0, 0, 0), (1.53, .105, .57, .25), (1.635, .215, .88, .46)])
    top_ = Tub(.842, 1.30, -2.13, g, .17, .17, .14, .07, T.n((0, .45, .8, 1), (0, 1)), T.n([.5, -.4, -1.2], [.1]), T.n(4, 2), -.50, (.012, .045), None, .030)
    side = [((.82, 1.125), (.02, 1.130), (.02, 1.535), (.37, 1.535)), ((-.05, 1.130), (-.92, 1.145), (-.86, 1.535), (-.05, 1.535)), ((-.99, 1.150), (-1.62, 1.215), (-1.42, 1.50), (-.93, 1.530))] if not T.far else [((.82, 1.125), (-1.62, 1.19), (-1.40, 1.53), (.37, 1.535))]
    skin, = panes(T, top_, [(top_.side(o), .045) for o in side] + [(rect(-.74, 1.115, .74, 1.545), .08, .026), (top_.back(rect(-.64, 1.165, .64, 1.50)), .08, .024)]); [B.paint(p) for p in (skin, top_.deck(.030))]
    T.far or lining(T, top_.simple((0, 3, 6), (.2, -1.0)), T.glazing, 'trim'); floor_box(T, .80, .36, 1.07, -2.05, 1.2); underside(T, .76, .265, -2.10, 2.1)
    for z, k in ((.945, -.03), (-.015, 0)): B.line('side', [(z, .385), (z, .75), (z + k, 1.065)])
    B.line('side', [(-.90, .60), (-.96, .80), (-.95, 1.075)]); B.line('side', [(1.30, .985), (.60, .945), (-.6, .955), (-1.95, 1.01)], .010, None, .003); B.line('top', [(.66, 2.02), (.74, 1.6), (.760, 1.33)]); B.line('top', [(.66, 2.02), (0, 2.09)]); B.line('back', [(.62, .60), (.66, .82), (.66, 1.09)]); B.line('back', [(-.62, .60), (.62, .60)], two=False)
    B.line('side', [(.80, 1.105), (-1.70, 1.180)], .013, 'chrome', height=.005)
    B.put('front', 'lamp_round', rect(.52, .36, .66, .48), .020, n=(2, 1), r=.05); T.box('alu', (-.44, .44), (.275, .305), (F - .16, F - .075), .01)
    B.put('back', 'tail_box', rect(.54, .47, .68, .505), .020, n=(2, 1))
    plate(T, 0, .53, F + .012, 'p_suv'); plate(T, 0, .80, R_ + .012, 'p_suv', back=True); T.box('chrome', (-.24, .24), (.87, .888), (R_ + .02, R_ + .045), .004)
    handles(T, B, [(.09, .925), (-.84, .945)], key='dark'); mirror_pair(T, .80, 1.085, .76, .19, .135, None, .06, B); wiper(T, B, 'front', (-.12, 1.095), (-.40, 1.17), (-.70, 1.15)); wiper(T, B, 'front', (.50, 1.095), (.22, 1.17), (-.08, 1.15))
    for sg in (-1, 1): T.tube('alu', [(sg * .60, 1.625, .10), (sg * .605, 1.675, .02), (sg * .605, 1.690, -.7), (sg * .59, 1.675, -1.50), (sg * .575, 1.615, -1.58)], .014, 5)
    T.box('ink', (-.05, .05), (1.665, 1.70), (-1.45, -1.32), .012); T.tube('chrome', [(.50, .30, -2.1), (.50, .31, -2.27)], .034, 8, caps=(True, False))
    for x in (-.39, .39): seat(T, x, .55, -.02, 'trim')
    bench(T, .57, -.86, 1.34, 'trim', .58); steering(T, .39, 1.0, .56, .185); T.far or T.prism('trim', [(.62, .74), (.64, .98), (.90, 1.08), (1.14, 1.07), (1.14, .74)], -.78, .78, .02, plane='zy'); T.far or T.sign('things', (.74, .72, .62), (-1, 0, 0), (0, 1, .1), 1.48, .26, 'dash')
    ws = [(sx * (W - .115), z, r, .225) for z in (zf, zr) for sx in (1, -1)]; [wheel(T, x, z, q, w, 'w_suv', .66, side=math.copysign(1, x), steer=0, dish=.035) for x, z, q, w in ws]
    info(T, ws, [(.39, .72, -.10), (-.39, .72, -.10), (.39, .74, -.90), (-.39, .74, -.90)], ['3b4045', 'b9bdbf', '1b2e4a', '7a2420', 'e3e3df', '40493f']); T.hull((.93, .50, 2.25), (0, .66, 0)); T.hull((.74, .28, 1.45), (0, 1.34, -.50))
def clad(T, B, p, out=.012, key='black'):
    """Plastic laid over a piece of skin: moved outwards, with an edge all round."""
    p = p + vec(out, 0, 0); q = both(p); T.add('things', q, plan_uv(key, q), None, 40); B.skin.append(q); B.tree = None
    if T.far: return
    e = border_of(p); w = np.stack([e[:, 1], e[:, 0], e[:, 0] - vec(out * 2.5, 0, 0), e[:, 1] - vec(out * 2.5, 0, 0)], 1); w = both(tri(w)); T.add('things', w, plan_uv(key, w), None, 30)

# ---- Pickup ----
@model('pickup', 'vehicles', reach=1.2)
def pickup(T):
    """An honest work truck with an extended cab; tyres, a crate and a jack in the bed."""
    B = Body(T); W, F, R_, r = .86, 2.46, -2.62, .365; zf, zr = 1.62, -1.42; A_ = .425
    top = ramp([-2.7, 1.1, 1.6, 2.0, 2.46], [.99, .99, .970, .935, .870]); lift = lambda y, z: y if y < .66 else .66 + (y - .66) * (top(z) - .66) / (.99 - .66)
    rows = T.n([(.30, .10, .14, .06), (.335, .030, .05, .02), (.44, .010, .012, .004), (.62, .0, .0, .0), (.70, .003, .006, .0), (.82, .006, .016, .003), (.93, .018, .040, .008), (.97, .036, .070, .014), (.985, .058, .105, .022), (.99, .080, .14, .030)], [(.30, .04, .06, .02), (.62, 0, 0, 0), (.99, .055, .10, .02)])
    low = Tub(W, F, R_, rows, .20, .05, .07, .01, T.n((0, .4, .75, 1), (0, 1)), T.n([1.9, 1.05, .3, -.66, -1.8], [1.05, -.66]), T.n(4, 2), 0, (.015, .0), lift, .035)
    near = dict(f=low.side(arc(zf, r + .01, A_, T.n(11, 5), low=.1, square=.04)), r=low.side(arc(zr, r + .01, A_, T.n(11, 5), low=.1, square=.04)))
    if not T.far: near |= dict(lamp=low.front([(.44, .665), (.93, .665), (.91, .850), (.44, .845)]), grille=rounded(low.front(rect(-.42, .665, .42, .845)), .02, 1), tail=low.back([(.70, .60), (.865, .60), (.865, .915), (.70, .915)]))
    skin, *w_ = panes(T, low, [], extra=near); wells(T, w_[:2], [(zf, r + .01), (zr, r + .01)], A_, .30, floor=.30); B.paint(skin); B.paint(low.deck(.035, upto=.95))
    if not T.far: inlay(T, B, w_[2], 'lamp_80'); inlay(T, B, w_[3], 'grille_10', .008, 'chrome', True); inlay(T, B, w_[4], 'tail_80')
    else: B.put('front', 'lamp_80', rect(.44, .67, .80, .84), .03); B.put('front', 'grille_10', rect(-.42, .67, .42, .84), .03, two=False); B.put('back', 'tail_80', rect(.70, .60, .84, .91), .02)
    B.tree = None
    # Cab
    g = T.n([(.955, .0, .0, .0), (1.02, .008, .06, .01), (1.22, .050, .245, .035), (1.52, .125, .515, .090), (1.60, .150, .590, .110), (1.635, .182, .665, .145), (1.65, .23, .76, .20)], [(.955, 0, 0, 0), (1.54, .13, .53, .095), (1.65, .23, .76, .20)])
    cab = Tub(.785, 1.26, -.66, g, .16, .08, .12, .01, T.n((0, .45, .8, 1), (0, 1)), T.n([.45, -.1], [.2]), T.n(4, 2), -.05, (.012, .0), None, .030)
    side = [((.86, 1.035), (-.02, 1.035), (-.02, 1.535), (.46, 1.535)), ((-.10, 1.045), (-.50, 1.045), (-.44, 1.525), (-.10, 1.535))] if not T.far else [((.86, 1.035), (-.50, 1.035), (-.44, 1.53), (.46, 1.535))]
    skin, = panes(T, cab, [(cab.side(o), .045) for o in side] + [(rect(-.68, 1.03, .68, 1.555), .08, .024), (cab.back(rect(-.55, 1.06, .55, 1.48)), .05, .022)]); [B.paint(p) for p in (skin, cab.deck(.030))]
    T.far or lining(T, cab.simple((0, 3, 6), (.2,)), T.glazing); floor_box(T, .76, .45, .985, -.60, 1.15); underside(T, .72, .33, -2.55, 2.3)
    # Bed: floor, inner walls, the capping rail
    x, z0, z1, y0, y1 = .765, -2.555, -.695, .66, 1.0; q = [[(-x, y0, z1), (x, y0, z1), (x, y0, z0), (-x, y0, z0)][::1], [(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)][::-1], [(-x, y0, z0), (-x, y0, z1), (-x, y1, z1), (-x, y1, z0)], [(-x, y0, z0), (-x, y1, z0), (x, y1, z0), (x, y0, z0)][::-1], [(-x, y0, z1), (-x, y1, z1), (x, y1, z1), (x, y0, z1)]]
    for i, k in enumerate(q): t = tri([k]); T.add('things', t, plan_uv('bed', t), None, 5)
    for sg in (-1, 1): T.box('black', (sg * .755, sg * .822), (.985, 1.008), (z0 - .02, z1 + .04), .006, keep=True); T.far or T.box('bed', (sg * .52, sg * .765), (y0, y0 + .22), (zr - .42, zr + .42), .03, skip='yx' if sg > 0 else 'yX')
    T.box('black', (-.78, .78), (.985, 1.006), (R_ + .010, z0 + .015), .006, keep=True); T.box('black', (-.78, .78), (.985, 1.006), (z1 - .01, z1 + .04), .004)
    if not T.far:
        for i in range(6): xx = -.60 + i * .24; T.box('bed', (xx - .035, xx + .035), (y0, y0 + .014), (z0 + .02, z1 - .02), skip='yzZ')
        bar = [(-.66, .99, -.78), (-.66, 1.50, -.78), (-.60, 1.66, -.78), (.60, 1.66, -.78), (.66, 1.50, -.78), (.66, .99, -.78)]; T.tube('black', bar, .028, 7); T.tube('black', [(-.66, 1.45, -.78), (-.70, 1.0, -1.45)], .024, 6); T.tube('black', [(.66, 1.45, -.78), (.70, 1.0, -1.45)], .024, 6)
        for sx in (-.42, .42):
            with T.at(sx, 1.70, -.76): T.box('dark', (-.10, .10), (-.005, .115), (-.04, .035), .012); T.sign('things', (-.088, .008, .0355), (1, 0, 0), (0, 1, 0), .176, .092, 'lamp_van')
        for k, (xx, zz) in enumerate(((-.30, -1.30), (-.26, -1.33))):
            with T.at(xx, y0 + .02 + k * .24, zz, pitch=-90): tyre_loose(T, .335, .22)
        T.box('timber', (.05, .62), (y0 + .02, y0 + .34), (-1.75, -1.10), .006); T.box('timber', (.08, .59), (y0 + .335, y0 + .345), (-1.72, -1.13), faces=dict(Y='under')); T.box('red', (-.62, -.30), (y0 + .015, y0 + .30), (-2.25, -1.85), .03); T.tube('ink', [(-.46, y0 + .30, -2.05), (-.46, y0 + .36, -2.05)], .03, 8)
    # Seams and trim
    for z in (1.07, -.06): B.line('side', [(z, .345), (z, .70), (z - .008, .985)])
    B.line('side', [(1.07, .345), (-.06, .345)]); B.line('side', [(-.675, .345), (-.675, .985)], .012); B.line('top', [(.70, 2.27), (.735, 1.7), (.743, 1.30)]); B.line('top', [(.70, 2.27), (0, 2.33)]); B.line('back', [(.685, .56), (.685, .985)]); B.line('back', [(-.685, .56), (.685, .56)], two=False); B.line('side', [(1.17, .68), (-.94, .68)], .055, 'black', height=.009)
    bumper(T, W + .010, F, 1, .42, .615, .075, 'black', 2.09, .20, .07); bumper(T, W + .000, R_, -1, .42, .545, .080, 'steel', -2.55, .06, .01); T.box('chequer', (-.62, .62), (.543, .550), (R_ - .075, R_ + .005), skip='y'); plate(T, 0, .515, F + .083, 'p_pickup'); plate(T, 0, .70, R_ - .012, 'p_pickup', back=True); T.box('ink', (-.10, .10), (.86, .90), (R_ - .016, R_ + .01), .006)
    [T.box('lamp_round', (sg * .50 - .06, sg * .50 + .06), (.475, .57), (F + .05, F + .080), .01, faces=dict(Z='lamp_round')) for sg in (-1, 1)] if not T.far else None; T.tube('steel', [(0, .40, R_ - .02), (0, .40, R_ - .14), (0, .47, R_ - .17)], .018, 6); T.ball('chrome', (0, .49, R_ - .17), .025, 8)
    handles(T, B, [(.07, .88)]); mirror_pair(T, .75, 1.03, .84, .19, .17, 'ink', .08); wiper(T, B, 'front', (-.12, 1.015), (-.38, 1.10), (-.65, 1.08)); wiper(T, B, 'front', (.45, 1.015), (.20, 1.10), (-.07, 1.08))
    for sg in (-1, 1): T.far or T.box('ink', (sg * .60, sg * .86), (.18, .50), (zr - .50, zr - .485), 0)
    for x in (-.37, .37): seat(T, x, .53, .25, 'seat_b')
    steering(T, .37, .98, .74, .195); T.far or T.prism('trim', [(.82, .70), (.84, .92), (1.04, 1.0), (1.18, .98), (1.18, .70)], -.74, .74, .02, plane='zy'); T.far or T.sign('things', (.70, .68, .82), (-1, 0, 0), (0, 1, .1), 1.40, .26, 'dash')
    ws = [(sx * (W - .115), z, r, .225) for z in (zf, zr) for sx in (1, -1)]; [wheel(T, x, z, q, w, 'w_van', .60, side=math.copysign(1, x), steer=5 if z > 0 else 0, dish=.03) for x, z, q, w in ws]
    info(T, ws, [(.37, .70, .17), (-.37, .70, .17)], ['c9c6ba', '8a2419', '2b4a36', '3a5674', '6b6a66', 'b38a3a']); T.info['bed'] = dict(low=[-x, y0, z0], high=[x, y1, z1]); T.hull((.87, .42, 2.55), (0, .62, -.08)); T.hull((.68, .32, .62), (0, 1.34, .12))
def tyre_loose(T, r=.32, w=.20, rim=.62):
    """A tyre without its wheel, axis along z."""
    n = T.n(13, 6); q, h = r * rim, w / 2; prof = [(q, h * .55), (q + .03, h), (r - .03, h * .98), (r, h * .7)]; a = np.linspace(0, TAU, n + 1); K = Reg('tyre'); R = Reg('w_estate')
    for sg in (1, -1):
        P = np.array([[(math.sin(t) * d, math.cos(t) * d, sg * z) for d, z in prof] for t in a]); f = .66 * (P[..., 0:1] * 0 + 1); d = np.hypot(P[..., 0], P[..., 1]); s_ = (.66 + (d - q) / (r - q) * .32) / np.maximum(d, 1e-6) * .5; T.sheet_raw('things', P, R.full(.5 + P[..., 0] * s_, .5 + P[..., 1] * s_), None, 50, flip=sg < 0)
    P = np.array([[(math.sin(t) * r, math.cos(t) * r, z) for z in (h * .7, -h * .7)] for t in a]); T.sheet_raw('things', P, K.uv(np.repeat((a * r)[:, None], 2, 1), np.array([[0, K.mh]]) + 0 * P[..., 0]), None, 50); P = np.array([[(math.sin(t) * q, math.cos(t) * q, z) for z in (-h * .55, h * .55)] for t in a]); T.sheet_raw('things', P, plan_uv('under', P.reshape(-1, 1, 3).repeat(3, 1)).reshape(-1, 3, 2)[:, 0].reshape(n + 1, 2, 2), None, 50)

# ---- Vans ----
class Van:
    """The shell that the service vans, the ambulance and the nose of the motorhome share."""
    def __init__(s, T, tail=-2.86, high=2.46, cut_at=None):
        s.T, s.B = T, Body(T); B = s.B; s.W, s.F, s.R, s.r = .97, 2.52, tail, .345; s.zf, s.zr = 1.66, -1.72; A_ = .405; h = high
        rows = T.n([(.27, .10, .16, .10), (.31, .032, .06, .035), (.46, .010, .0, .0), (.70, .0, .0, .0), (.90, .0, .020, .0), (1.02, .002, .060, .0), (1.12, .006, .20, .0), (1.21, .012, .46, .002), (1.27, .016, .585, .004), (1.55, .028, .79, .010), (1.92, .046, 1.055, .020), (2.08, .056, 1.18, .026), (h - .20, .070, 1.36, .034), (h - .09, .095, 1.52, .050), (h - .03, .140, 1.70, .085), (h, .21, 1.73, .15)], [(.27, .05, .08, .04), (.70, .0, .0, .0), (1.02, .0, .06, .0), (1.25, .014, .56, .003), (2.10, .056, 1.19, .026), (h - .08, .10, 1.52, .05), (h, .21, 1.73, .15)])
        s.tub = Tub(s.W, s.F, s.R, rows, .22, .09, .10, .01, T.n((0, .4, .75, 1), (0, 1)), T.n([1.66, 1.1, .5, -.4, -1.3, -2.3], [.3]), T.n(4, 2), -.05, (.02, .0), None, .035); s.A = A_
        s.cuts = dict(f=s.tub.side(arc(s.zf, s.r + .01, A_, T.n(11, 5), low=.1)), r=s.tub.side(arc(s.zr, s.r + .01, A_, T.n(11, 5), low=.1)))
        s.cuts |= dict(grille=rounded(s.tub.front([(-.50, .74), (.50, .74), (.53, .93), (-.53, .93)]), .03, T.n(2, 1)), fb=s.tub.front(rect(-1.42, .31, 1.42, .66)), rb=s.tub.back(rect(-1.36, .31, 1.36, .56)))
        if not T.far: s.cuts |= dict(lamp=rounded(s.tub.front([(.60, .72), (1.02, .74), (.98, 1.03), (.63, .97)]), .03, 2), tail=s.tub.back([(.90, .82), (.985, .82), (.985, 1.38), (.90, 1.38)]))
        if cut_at: a = s.tub.side([(cut_at, .8)])[0][0]; s.cuts = {k: c for k, c in s.cuts.items() if k not in ('r', 'tail', 'rb')} | dict(gone=[(a, -.1), (99, -.1), (99, 9), (a, 9)])
        s.cut_at = cut_at; s.screen = (rect(-.80, 1.275, .80, 1.985), .10, .028); s.door = (s.tub.side([(1.62, 1.300), (.80, 1.285), (.80, 1.955), (1.14, 1.955)]), .05, .022)
    def finish(s, windows, extra={}, side=0):
        """Cuts windows and doors, lays on lamps, bumpers and seams."""
        T, B = s.T, s.B
        skin, *w_ = panes(T, s.tub, [s.screen, s.door, *windows], extra={**s.cuts, **extra}); n = len(s.cuts); wells(T, w_[:1] if s.cut_at else w_[:2], [(s.zf, s.r + .01), (s.zr, s.r + .01)], s.A, .30, floor=.27); B.paint(skin); s.cut_at or B.paint(s.tub.deck(.035)); w = dict(zip(s.cuts, w_))
        inlay(T, B, w['grille'], 'grille_90', .008, 'black', True); inlay(T, B, w['fb'], 'black', .016, 'black', True, smooth=50); s.cut_at or inlay(T, B, w['rb'], 'black', .016, 'black', True, smooth=50)
        if not T.far: inlay(T, B, w['lamp'], 'lamp_van'); s.cut_at or inlay(T, B, w['tail'], 'tail_van', .012)
        elif HALF[0] >= 0: B.put('front', 'lamp_van', rect(.60, .72, .84, 1.0), .05); s.cut_at or B.put('back', 'tail_van', rect(.86, .82, .94, 1.38), .05)
        B.tree = None; return w_[n:]
    def trim(s, plate_, mirror='ink', wheels='w_van', dark='black', wide=None, open_=False):
        """Seams, plates, mirrors, seats, wheels."""
        T, B = s.T, s.B; F, R_, cab = s.F, s.R, s.cut_at; zf, zr, r = s.zf, s.zr, s.r
        B.line('side', [(1.23, .47), (1.235, 1.02), (1.58, 1.215)]); cab or B.line('side', [(.745, .33), (.745, 1.985)]); B.line('side', [(1.14, 1.985), (.80, 1.985)]); B.line('side', [(1.23, .47), (1.15, .33), (.80, .33)]); B.line('front', [(-.58, 1.20), (-.62, .99), (.62, .99), (.58, 1.20)], two=False)
        if not cab: B.line('back', [(.003, .58), (.003, 2.28)], .010, two=False); B.line('back', [(.87, .58), (.86, 2.28)]); B.line('back', [(-.86, 2.28), (.86, 2.28)], two=False); T.box('ink', (.03, .16), (.98, 1.03), (R_ - .02, R_ + .01), .005); plate(T, -.42, .72, R_ - .014, plate_, back=True); T.far or [T.box('ink', (sg * .79, sg * .84), (y, y + .09), (R_ - .008, R_ + .04), .004) for y in (.66, 1.45, 2.12) for sg in (-1, 1)]; B.line('side', [(-2.18, .70), (-2.75, .70)], .085, dark, height=.010)
        for sg, z in ((1, -1.26), (-1, .75 if open_ else -1.26)):
            with half(T, sg): cab or B.line('side', [(1.20, .70), (z, .70)], .085, dark, height=.010)
        plate(T, 0, .50, F + .024, plate_); mirror_pair(T, .955, 1.30, 1.44, .17, .30, mirror, .07); wiper(T, B, 'front', (-.16, 1.262), (-.44, 1.37), (-.74, 1.35)); wiper(T, B, 'front', (.50, 1.262), (.22, 1.37), (-.08, 1.35)); handles(T, B, [(.90, 1.10)])
        for x in (-.46, .46): seat(T, x, .78, .92, 'seat')
        steering(T, .46, 1.22, 1.40, .21, 48); T.far or T.prism('trim', [(1.42, .85), (1.46, 1.16), (1.66, 1.27), (1.86, 1.23), (1.92, .85)], -.80, .80, 0, plane='zy'); T.far or T.sign('things', (.80, .92, 1.42), (-1, 0, 0), (0, 1, .1), 1.60, .28, 'dash'); T.far and T.box('ink', (-.86, .86), (1.0, 2.0), (-.1, 1.15), skip='yz', keep=True)
        underside(T, .84, .30, (R_ + .10) if not cab else .6, F - .15); ws = [(sx * ((wide if wide and z < 0 else s.W) - .115), z, r, .22) for z in (zf, zr) for sx in (1, -1)]; [wheel(T, x, z, q, w, wheels, .60, side=math.copysign(1, x), steer=0, dish=.035) for x, z, q, w in ws]; return ws
    def hold(s): s.T.hull((.98, .58, 2.68), (0, .70, -.17)); s.T.hull((.94, .58, 2.0), (0, 1.86, -.84))
def cab_inside(T, tub, back=.55):
    """Floor of the cab, bulkhead behind the seats and the lining round the glass."""
    if T.far: return
    a = tub.side([(back, .8)])[0][0]; lining(T, tub.simple((0, 5, 8, 11, 15), (.95, .0)), [([(a, -.1), (99, -.1), (99, 9), (a, 9)],), *T.glazing[:2]], 'trim', deck=False, by=.035); T.prism('grey', [(-.92, .40), (.92, .40), (.89, 1.9), (.78, 2.20), (-.78, 2.20), (-.89, 1.9)], back - .02, back, rim=False); T.quads('things', [[(-.9, .55, 2.2), (.9, .55, 2.2), (.9, .55, back), (-.9, .55, back)]], np.tile(Reg('under').full(.5, .5), (4, 1)))
@model('van_closed', 'vehicles', reach=1.2)
def van_closed(T):
    """A delivery van with a high roof, all doors shut."""
    v = Van(T); v.finish([(v.tub.back(rect(.10, 1.42, .78, 1.98)), .06, .024)]); cab_inside(T, v.tub); ws = v.trim('p_van'); B = v.B
    B.line('side', [(.71, .33), (.71, 2.10), (-.62, 2.10), (-.62, .33)]); B.line('side', [(-.62, 1.16), (-2.72, 1.16)], .022, 'black', height=.004); handles(T, B, [(.58, 1.10)])
    info(T, ws, [(.46, .98, .85), (-.46, .98, .85)], ['e4e3dc', 'c9ccce', '27466b', 'b5341f', '3e5a47', 'd8b23a']); v.hold()

def boxy(T, key, x, y, z, w, h, d, yaw=0, bevel=.012, lid=None, grip=False):
    """A crate or a case standing at (x, y, z)."""
    with T.at(x, y, z, yaw=yaw):
        T.box(key, (-w / 2, w / 2), (0, h), (-d / 2, d / 2), bevel, skip='y'); lid and T.box(lid, (-w / 2 - .006, w / 2 + .006), (h * .72, h * .80), (-d / 2 - .006, d / 2 + .006))
        if grip and not T.far: T.box('ink', (-w * .18, w * .18), (h + .03, h + .045), (-.012, .012)); T.box('ink', (-w * .18, -w * .15), (h, h + .03), (-.010, .010)); T.box('ink', (w * .15, w * .18), (h, h + .03), (-.010, .010))
def tilted(T, x, y, z, r, w, yaw=0, pitch=0):
    with T.at(x, y, z, yaw=yaw, pitch=pitch): tyre_loose(T, r, w)
@model('van', 'vehicles', reach=1.2)
def van(T):
    """The service van: side door open to the right, tools, crates, a bench and a rack of tyres inside."""
    v = Van(T); B = v.B; back = [(v.tub.back(rect(.10, 1.42, .78, 1.98)), .06, .024)]
    with half(T, 1): v.finish(back)
    with half(T, -1):
        door, = v.finish(back, extra=dict(door=v.tub.side(rounded(rect(-.60, .36, .70, 2.10), .05, T.n(3, 1)), True)))
        # The door has slid back along the outside
        p = door[0] + vec(.075, 0, -1.33); B.paint(p, show=False); T.box('black', (-1.062, -1.042), (.66, .74), (-1.90, -.68), .004); e = border_of(p); w = both(tri(np.stack([e[:, 1], e[:, 0], e[:, 0] - vec(.045, 0, 0), e[:, 1] - vec(.045, 0, 0)], 1))); T.add('things', w, plan_uv('trim', w), None, 20); i = both((door[0] + vec(.03, 0, -1.33))[:, ::-1]); T.add('things', i, plan_uv('trim', i), None, 20)
        e = border_of(door[0]); w = both(tri(np.stack([e[:, 0], e[:, 1], e[:, 1] - vec(.10, 0, 0), e[:, 0] - vec(.10, 0, 0)], 1))); T.add('things', w, plan_uv('grey', w), None, 20)
        B.line('side', [(-.62, 1.16), (-2.72, 1.16)], .022, 'black', height=.004)
    cab_inside(T, v.tub); ws = v.trim('p_van', open_=True)
    with half(T, 1): B.line('side', [(-.62, 1.16), (-2.72, 1.16)], .022, 'black', height=.004); B.line('side', [(.71, .33), (.71, 2.10), (-.62, 2.10), (-.62, .33)])
    if not T.far:
        x, y0, y1, z0, z1 = .87, .44, 2.28, -2.72, .54; T.wall('timber', (-x, y0, z1), (1, 0, 0), (0, 0, -1), rect(0, 0, 2 * x, z1 - z0), grain=1); T.box('grey', (-.935, -.86), (.40, 1.75), (.52, .74)); T.box('grey', (-.90, -.86), (1.75, 2.14), (.52, .74))   # the pillar between cab and door
        T.wall('white', (x, y0, z0), (0, 0, 1), (0, 1, 0), rect(0, 0, z1 - z0, y1 - y0), grain=0); T.quads('things', [[(-x, y0, z0), (x, y0, z0), (x, y1, z0), (-x, y1, z0)], [(-x, y1, z0), (x, y1, z0), (x, y1, z1), (-x, y1, z1)]], np.tile(Reg('offwhite').full(.5, .5), (8, 1))); T.quads('things', [[(-x, y0, -.62), (-x, y0, z0), (-x, y1, z0), (-x, y1, -.62)]], np.tile(Reg('offwhite').full(.5, .5), (4, 1)))
        T.face('grey', (x, y0, z1 - .025), (-1, 0, 0), (0, 1, 0), 2 * x, y1 - y0 - .10)
        # Bench along the left side: drawers below, vice and tools on top, perforated board above
        T.box('timber', (.36, x), (1.10, 1.145), (-1.55, .50), .006, keep=True); T.box('red', (.40, x), (y0, 1.10), (-.55, .10), .008, skip='yX')
        for i in range(5): h = y0 + .05 + i * .125; T.box('red', (.385, .40), (h, h + .115), (-.53, .08), .003, skip='X'); T.box('chrome', (.372, .386), (h + .085, h + .10), (-.45, .0))
        with T.at(x - .012, 1.20, -.95, yaw=-90): T.sign('things', (-.75, 0, 0), (1, 0, 0), (0, 1, 0), 1.5, .86, 'toolboard')
        for i, (k, z, w_, h, d) in enumerate((('blue', -.90, .42, .30, .34), ('dark', -1.30, .40, .34, .32), ('grey', .32, .40, .40, .34))): boxy(T, k, .62, y0, z, d, h, w_, 0, .012, 'ink')
        boxy(T, 'darkgreen', .62, y0 + .40, .32, .32, .24, .38, 4, .01, 'ink'); boxy(T, 'orange', .60, 1.145, .28, .22, .20, .40, 8, .012, None, True); boxy(T, 'yellow', .66, 1.145, -1.30, .24, .16, .34, -6, .012, None, True)
        with T.at(.46, 1.145, -.28): T.box('steel', (-.05, .05), (0, .06), (-.07, .07), .008); T.box('blue', (-.10, .02), (.06, .13), (-.055, .055), .01); T.box('steel', (-.16, -.12), (.05, .13), (-.055, .055), .006); T.rod('chrome', (-.24, .08, 0), (-.10, .08, 0), .010, 6); T.rod('chrome', (-.225, .08, -.07), (-.225, .08, .07), .006, 5)
        # Rack with tyres across the back, bottles, a jack, a stool, a coil of hose on the wall
        for yy in (.52, 1.22): [T.rod('steel', (-.80, yy, z), (.80, yy, z), .016, 5) for z in (-2.42, -2.08)]
        for xx in (-.82, .82): T.box('steel', (xx - .02, xx + .02), (y0, 2.0), (-2.44, -2.40)); T.box('steel', (xx - .02, xx + .02), (y0, 2.0), (-2.10, -2.06))
        for i in range(4): xx = -.55 + i * .30; tilted(T, xx, .52 + .31, -2.25, .315, .215, 90)
        for i in range(3): xx = -.40 + i * .31; tilted(T, xx, 1.22 + .31, -2.25, .315, .215, 90)
        T.lathe('darkgreen', [(.10, 0), (.115, .02), (.115, .80), (.06, .92), (.03, .95), (.03, 1.0), (0, 1.0)], 10, .70, y0, -1.75); T.lathe('grey', [(.09, 0), (.10, .02), (.10, .62), (.05, .72), (.02, .75), (0, .75)], 10, .46, y0, -1.72)
        T.box('red', (-.28, .02), (y0 + .03, y0 + .15), (-.62, .02), .02); T.rod('chrome', (-.13, y0 + .14, -.56), (-.20, y0 + .78, -.78), .013, 6); [T.lathe('ink', [(0, -.02), (.04, -.02), (.04, .02), (0, .02)], 8, a, y0 + .04, b, axis='x') for a in (-.29, .03) for b in (-.55, -.08)]
        T.lathe('ink', [(.15, 0), (.15, .04), (0, .05)], 12, -.45, y0 + .42, -1.15); [T.rod('chrome', (-.45, y0 + .42, -1.15), (-.45 + .17 * math.sin(a), y0, -1.15 + .17 * math.cos(a)), .010, 4) for a in (0, 2.1, 4.2)]
        a = np.linspace(0, TAU * 3, 25); T.tube('yellow', np.c_[-x + .06 + .012 * a / TAU, 1.60 + .20 * np.cos(a), -1.2 + .20 * np.sin(a)], .012, 5)
        T.sign('lamp', (-.10, y1 - .012, -1.4), (1, 0, 0), (0, 0, 1), .20, 1.2, 'white', (1, .95, .84)); T.lamp((0, y1 - .05, -.8), (1, .95, .84), 'work'); T.box('chequer', (-1.04, -.82), (.33, .355), (-.58, .68), .006, faces=dict(Y='chequer')); T.box('steel', (-1.0, -.85), (.29, .33), (-.45, .55))
    info(T, ws, [(.46, .98, .85), (-.46, .98, .85)], ['c9ccce', 'e4e3dc', '27466b', '7a2420', '3b4045']); T.info['open'] = dict(side='-x', low=[-.97, .44, -.60], high=[-.87, 2.10, .70]); v.hold()

BLUE, AMBER_ = (.10, .30, 1.0), (1.0, .50, .06)
@model('ambulance', 'vehicles', reach=1.2)
def ambulance(T):
    """An ambulance as they wait at every stage: high roof, chequers of yellow and green, blue lamps front and back."""
    v = Van(T, high=2.62); B = v.B; t = v.tub; ex = {}
    ex = dict(b1=t.side([(1.21, .80), (-2.72, .80), (-2.72, 1.27), (.76, 1.27), (1.21, 1.27)]))
    if not T.far: ex['hood'] = t.front(rect(-.52, 1.055, .52, 1.150))
    w = v.finish([(t.back(rect(.10, 1.42, .78, 2.02)), .06, .024, 'frost'), (t.side(rect(-.45, 1.45, .55, 1.98)), .06, .020, 'frost')], ex); cab_inside(T, t); ws = v.trim('p_ambulance', dark='green')
    inlay(T, B, w[0], 'battenburg', .0015, None); T.far or inlay(T, B, w[1], 'ambulans', .0015, None, True)
    B.tree = None; B.line('side', [(.71, .33), (.71, 2.10), (-.62, 2.10), (-.62, .33)]); handles(T, B, [(.58, 1.38)])
    if not T.far: B.put('side', 'ambulans', rect(-2.35, 1.50, -1.05, 1.75), .003, n=(3, 1), two=False, rim=None); B.put('right', 'ambulans', rect(-2.35, 1.50, -1.05, 1.75), .003, n=(3, 1), two=False, rim=None); B.put('back', 'ambulans', rect(-.65, 2.10, .65, 2.27), .003, n=(3, 1), two=False, rim=None)
    # Light bar at the front of the roof, lamps in the rear corners, flashers in the grille, floodlights along the sides
    T.box('dark', (-.72, .72), (2.585, 2.625), (.36, .60), .008, keep=True)
    for sg in (-1, 1): T.prism(None, rounded([(sg * .24, 2.625), (sg * .73, 2.625), (sg * .70, 2.735), (sg * .24, 2.745)], .03, 1), .37, .60, .015, 'lamp', colour=BLUE); T.lamp((sg * .48, 2.69, .48), BLUE, 'blue')
    T.box('white', (-.235, .235), (2.625, 2.735), (.38, .59), .012, keep=True)
    for sg in (-1, 1): T.lathe(None, [(.085, 0), (.08, .09), (.045, .12), (0, .125)], T.n(12, 6), sg * .70, 2.545, -2.62, mat='lamp', colour=BLUE, keep=True); T.lathe('dark', [(.10, -.04), (.10, .004), (.08, .004)], 12, sg * .70, 2.545, -2.62); T.lamp((sg * .70, 2.60, -2.62), BLUE, 'blue')
    if not T.far:
        for sg in (-1, 1): T.box('dark', (sg * .28 - .06, sg * .28 + .06), (.815, .86), (v.F - .02, v.F + .012), .004); T.sign('lamp', (sg * .28 - .05, .82, v.F + .0125), (1, 0, 0), (0, 1, 0), .10, .035, 'white', BLUE)
        for z in (-.1, -1.5):
            for sg in (-1, 1): T.box('dark', (sg * .915, sg * .955), (2.20, 2.29), (z - .11, z + .11), .008)
        T.box('white', (-.32, .32), (2.62, 2.70), (-1.6, -.95), .03); T.box('ink', (-.62, .62), (.44, .47), (v.R - .22, v.R + .02), .008)
    info(T, ws, [(.46, .98, .85), (-.46, .98, .85)], ['d9c71c', 'e4e3dc']); v.hold()

@model('camper', 'vehicles', reach=1.2)
def camper(T):
    """A motorhome that has seen many summers: the nose of a van, a square house behind it, a bed over the cab."""
    v = Van(T, tail=-3.0, cut_at=.72); v.zr = -1.75; B = v.B; v.finish([]); wide = 1.10; r = v.r; y0, y1 = .50, 2.80
    rows = T.n([(y0, .06, .0, .06), (y0 + .04, .010, .0, .015), (1.2, .0, .0, .0), (2.3, .0, .0, .0), (2.66, .004, .0, .010), (2.75, .030, .0, .040), (y1, .085, .0, .10)], [(y0, .01, 0, .01), (2.7, 0, 0, 0), (y1, .06, 0, .06)])
    house = Tub(wide, .74, -3.08, rows, .03, .10, 0, .0, (0, 1), T.n([-.5, -1.75], [-1.0]), T.n(3, 2), 0, (0, 0), None, .035); A_ = .40; ex = dict(r=house.side(arc(v.zr, r + .01, A_, T.n(11, 5), low=.3, square=.12)))
    ex |= dict(s1=house.side(rect(.72, 1.08, -2.97, 1.42)))
    if not T.far: ex |= dict(tail=house.back([(.86, .72), (1.0, .72), (1.0, 1.14), (.86, 1.14)]))
    left = [(house.side(rect(-.95, 1.52, .25, 2.12)), .08, .035), (house.side(rect(-2.55, 1.62, -1.85, 2.12)), .08, .035)]; right = [(house.side(rect(-2.75, 1.52, -1.65, 2.12)), .08, .035), (house.side(rect(-.10, 1.60, .32, 2.10)), .08, .035), (house.side(rect(-1.12, 1.66, -.76, 2.02)), .06, .03)]; rear = [(house.back(rect(-.55, 1.62, .55, 2.12)), .08, .035)]
    for sg, win in ((1, left), (-1, right)):
        with half(T, sg):
            skin, *w = panes(T, house, win + rear, extra=ex); wells(T, w[:1], [(v.zr, r + .01)], A_, .30, floor=y0); B.paint(skin); B.paint(house.deck(.035))
            inlay(T, B, w[1], 'stripes', .001, None); T.far or inlay(T, B, w[2], 'tail_van', .012)
    # The bed over the cab
    alcove = Tub(1.075, 2.02, .66, T.n([(1.985, .05, .62, 0), (2.02, .02, .52, 0), (2.22, .0, .10, 0), (2.34, .0, .02, 0), (2.52, .0, .0, 0), (2.68, .012, .06, 0), (2.77, .05, .20, 0), (2.80, .10, .38, 0)], [(1.985, .04, .60, 0), (2.28, 0, .04, 0), (2.60, 0, .03, 0), (2.80, .09, .36, 0)]), .22, .02, .14, 0, T.n((0, .5, 1), (0, 1)), T.n([1.2], []), T.n(4, 2), .80, (0, 0), None, .03)
    skin, st = panes(T, alcove, [(alcove.side(rect(1.10, 2.28, 1.62, 2.60)), .06, .03)], extra=dict(s=alcove.front(rect(-1.0, 2.42, 1.0, 2.58)))); inlay(T, B, st, 'brown', .001, None, True); B.paint(skin); B.paint(alcove.deck(.03)); u = alcove.P[:, 0]; k = len(u); t = np.stack([np.repeat(vec(0, 1.985, .72)[None], k - 1, 0), u[1:], u[:-1]], 1); B.paint(t)
    ws = v.trim('p_camper', dark='brown', wide=wide)
    if not T.far:
        lining(T, v.tub.simple((0, 5, 8, 11, 15), (.95, .0)), [([(v.tub.side([(.7, .8)])[0][0], -.1), (99, -.1), (99, 9), (v.tub.side([(.7, .8)])[0][0], 9)],), v.screen, v.door], 'lining', deck=False, by=.035); T.quads('things', [[(-.9, .55, 2.2), (.9, .55, 2.2), (.9, .55, .3), (-.9, .55, .3)]], np.tile(Reg('under').full(.5, .5), (4, 1)))
        for sg in (-1, 1): T.quads('things', [[(sg * 1.04, .9, .78), (sg * 1.04, .9, -3.0), (sg * 1.04, 2.7, -3.0), (sg * 1.04, 2.7, .78)][::sg]], np.tile(Reg('beige').full(.5, .5), (4, 1)))
        T.quads('things', [[(-1.04, .9, -3.0), (1.04, .9, -3.0), (1.04, 2.7, -3.0), (-1.04, 2.7, -3.0)]], np.tile(Reg('beige').full(.5, .5), (4, 1))); T.box('brown', (-1.0, 1.0), (.9, 1.45), (-2.95, -1.7)); T.box('seat_b', (.35, 1.0), (.9, 1.62), (-1.0, .2)); T.box('seat_b', (-1.0, 1.0), (2.02, 2.25), (.76, 1.80)); [T.box('orange', (sg * .97, sg * 1.01), (2.22, 2.68), (1.04, 1.68)) for sg in (-1, 1)]; T.box('orange', (-1.02, -.98), (1.6, 2.2), (-2.75, -2.45)); T.box('orange', (.98, 1.02), (1.5, 2.2), (.02, .25)); T.box('orange', (.98, 1.02), (1.5, 2.2), (-.95, -.72))
        B.line('right', [(-.62, .56), (-.62, 2.26), (-1.24, 2.26), (-1.24, .56)], .010, two=False, closed=True)
        with half(T, -1): B.put('side', 'ink', rect(-.72, 1.25, -.65, 1.40), .02, n=(1, 1)); B.put('side', 'vents', rect(.42, .72, .70, .98), .006, n=(1, 1)); B.put('side', 'white', rect(-2.72, .62, -2.42, .90), .006, n=(1, 1))
        T.tube('grey', [(-1.13, 2.62, .60), (-1.13, 2.62, -2.70)], .058, 8); [T.box('dark', (-1.14, -1.08), (2.56, 2.70), (z - .03, z + .03), .006) for z in (.52, -1.0, -2.62)]
        T.box('chequer', (-1.10, -.80), (.40, .43), (-1.22, -.64), .006, faces=dict(Y='chequer')); [T.box('steel', (-1.0, -.96), (.36, .56), (z - .02, z + .02)) for z in (-1.15, -.71)]
        for x in (-.88, -.52): T.tube('chrome', [(x, .72, -3.10), (x, .78, -3.18), (x, 2.70, -3.18), (x, 2.88, -3.12), (x, 2.90, -2.90)], .014, 5)
        for i in range(8): T.rod('chrome', (-.88, .90 + i * .25, -3.18), (-.52, .90 + i * .25, -3.18), .011, 4, caps=(False, False))
        for z, w_ in ((-.4, .36), (-2.1, .28)): T.box('offwhite', (-w_, w_ * .6), (2.79, 2.87), (z - .32, z + .32), .03); T.box('ink', (-w_ - .01, w_ * .6 + .01), (2.785, 2.80), (z - .33, z + .33))
        T.tube('grey', [(.80, 2.80, -2.6), (.80, 2.98, -2.6)], .035, 7); T.tube('chrome', [(-.55, 2.80, -1.3), (-.55, 3.16, -1.3)], .012, 5); T.box('white', (-.70, -.40), (3.14, 3.17), (-1.34, -1.26), .008); plate(T, .15, .82, -3.092, 'p_camper', back=True)
    bumper(T, wide - .02, -3.08, -1, .46, .62, .06, 'offwhite', -2.75, .10, .0); underside(T, 1.02, y0 + .01, -3.0, .80); T.far or T.box('under', (-.45, .45), (.28, .50), (-2.6, .5), skip='Y')
    info(T, ws, [(.46, .98, .85), (-.46, .98, .85)], ['d9d3c2', 'e2dfd6', 'cfc7b0']); T.info['awning'] = [-1.13, 2.60, -1.05]; T.hull((1.10, 1.20, 2.02), (0, 1.65, -1.12)); T.hull((.97, .60, .85), (0, .75, 1.65)); T.hull((1.05, .42, .62), (0, 2.38, 1.35))

# ---- Trailer ----
@model('trailer_open', 'vehicles', reach=1.0)
def trailer_open(T):
    """A trailer for a rally car: galvanised frame, chequered tracks, two axles, ramps let down, winch and jockey wheel."""
    r, W = .315, 1.02; y0, y1 = .50, .60; z0, z1 = -2.45, 1.95; G = 'galv'
    for sg in (-1, 1):
        T.box(G, (sg * (W - .05), sg * W), (y0, y1 + .05), (z0, z1), .004, keep=True); T.box('chequer', (sg * .42, sg * (W - .05)), (y1 - .015, y1), (z0, z1 - .02), 0, faces={}, skip='Yy', keep=True)
        n = T.n(6, 1); d = (z1 - .02 - z0) / n
        for i in range(n): a, b = sorted((sg * .42, sg * (W - .05))); T.quads('things', [(a, y1, z0 + (i + 1) * d), (b, y1, z0 + (i + 1) * d), (b, y1, z0 + i * d), (a, y1, z0 + i * d)], Reg('chequer').full([0, .9, .9, 0], [1, 1, 0, 0]))
        T.box(G, (sg * .36, sg * .42), (y0, y1 + .025), (z0, z1), .003, keep=True)
    for z in np.linspace(z0 + .03, z1 - .03, T.n(7, 2)): T.box(G, (-W + .05, W - .05), (y0 + .01, y1 - .02), (z - .03, z + .03), 0, skip='xX', keep=True)
    # Draw bar, coupling, jockey wheel, winch on its stand
    for sg in (-1, 1): T.tube(G, [(sg * .62, .46, z1 - 1.2), (sg * .60, .46, z1 - .1), (sg * .05, .46, 3.02)], .045, 4, phase=math.pi / 4, smooth=10, keep=True)
    T.box('steel', (-.06, .06), (.42, .50), (2.90, 3.22), .012, keep=True); T.box('steel', (-.05, .05), (.40, .54), (3.20, 3.36), .03); T.tube('ink', [(0, .52, 3.24), (0, .62, 3.12), (0, .63, 2.98)], .014, 5); T.tube('black', [(.03, .50, 2.9), (.12, .40, 3.1), (.06, .22, 3.34), (.02, .18, 3.5)], .010, 5)
    T.tube(G, [(.18, .16, 2.55), (.18, .88, 2.55)], .028, 7); T.tube(G, [(.18, .88, 2.55), (.18, .92, 2.55), (.18, .92, 2.42)], .012, 5); T.lathe('ink', [(0, -.035), (.09, -.035), (.10, -.02), (.10, .02), (.09, .035), (0, .035)], T.n(12, 5), .18, .10, 2.55, axis='x', keep=True); T.box('steel', (.13, .23), (.09, .18), (2.53, 2.57)); T.box('steel', (.05, .16), (.46, .56), (2.50, 2.60), .006)
    T.box(G, (-.05, .05), (.46, 1.12), (2.18, 2.26), .004, keep=True); T.box('red', (-.09, .07), (1.02, 1.22), (2.10, 2.26), .012); T.lathe('steel', [(.03, -.05), (.05, -.05), (.05, .05), (.03, .05)], 10, 0, 1.12, 2.05, axis='x'); T.tube('chrome', [(.08, 1.12, 2.16), (.14, 1.12, 2.16), (.15, .92, 2.16), (.24, .92, 2.16)], .010, 5); T.tube('steel', [(0, 1.09, 2.04), (0, .66, 1.75), (0, .63, .6)], .006, 4)
    # Axles, wheels, mudguards that stand beside the deck
    for z in (-.62, .10):
        T.tube('steel', [(-W, .40, z), (W, .40, z)], .035, 6, keep=True)
        for sg in (-1, 1): wheel(T, sg * (W + .125), z, r, .19, 'w_van', .60, side=sg, n=16, dish=.02)
    o = [(.50, .42), (.44, .62), (.28, .72), (-.80, .72), (-.96, .62), (-1.02, .42)]; n = len(o)
    for sg in (-1, 1):
        P = np.array([[(x, y, z) for z, y in o] for x in ((sg * (W + .01), sg * (W + .245)) if sg > 0 else (sg * (W + .245), sg * (W + .01)))]); q = grid(P); T.add('things', q, plan_uv('black', q), None, 50); q = grid(P - vec(0, .012, 0))[:, ::-1]; T.add('things', q, plan_uv('black', q), None, 50)
        e = np.array([(sg * (W + .245), y, z) for z, y in o]); w = np.stack([e[:-1], e[1:], e[1:] - vec(0, .05, 0), e[:-1] - vec(0, .05, 0)], 1); m = tri(w if sg > 0 else w[:, ::-1]); T.add('things', m, plan_uv('black', m), None, 20)
    # Ramps on the ground, lamps on the tail beam
    a = math.degrees(math.atan2(y1 - .03, 1.75))
    for sg in (-1, 1):
        with T.at(sg * .70, y1 - .01, z0 - .02, pitch=a):
            for x in (-.19, .19): T.box(G, (x - .02, x + .02), (-.07, .02), (-1.84, 0), .003, keep=True)
            for i in range(T.n(12, 0)): zz = -.08 - i * .152; T.box(G, (-.17, .17), (-.02, .008), (zz - .02, zz + .02))
            T.far and T.box(G, (-.17, .17), (-.02, .0), (-1.8, 0), keep=True)
    T.box('black', (-W, W), (.38, .50), (z0 - .015, z0 + .03), .006, keep=True); [T.box('dark', (sg * .93 - .13, sg * .93 + .13), (.385, .495), (z0 - .035, z0 - .01), .004, faces=dict(z='tail_box'), keep=True) for sg in (-1, 1)]; plate(T, 0, .44, z0 - .022, 'p_trailer', back=True)
    for sg in (-1, 1):
        for z in (1.6, -.2, -2.1): T.tube('steel', [(sg * (W - .025), y1 + .05, z - .03), (sg * (W - .025), y1 + .09, z - .02), (sg * (W - .025), y1 + .09, z + .02), (sg * (W - .025), y1 + .05, z + .03)], .006, 4)
    T.box('blue', (.52, .66), (y1, y1 + .05), (1.30, 1.46), .01); T.tube('orange', [(.60, y1 + .02, 1.3), (.72, y1 + .02, .9), (.66, y1 + .02, .4), (.80, y1 + .02, .1)], .018, 4, flat=.3); T.box('timber', (-.92, -.60), (y1, y1 + .09), (1.55, 1.70), .005)
    T.info['wheels'] = [dict(at=[round(sg * (W + .125), 3), r, z], radius=r, width=.19) for z in (.10, -.62) for sg in (1, -1)]; T.info['deck'] = dict(low=[-W, y1, z0], high=[W, y1, z1]); T.info['front'] = '+z'; T.info['coupling'] = [0, .46, 3.3]; T.hull((W + .2, .35, 2.2), (0, .37, -.25)); T.hull((.12, .5, .7), (0, .6, 2.6))

# ---- Tractor ----
def farm_wheel(T, x, z, r, w, side, lugs=True, rim=.52):
    """A wheel of a tractor. The big ones carry slanting lugs, the small ones ribs."""
    wheel(T, x, z, r - (.035 if lugs else .0), w, 'w_farm', rim, n=22 if lugs else 18, side=side, dish=.10 if lugs else .04, key='under')
    if not lugs or T.far: return
    n = 17
    with T.at(x, r, z, yaw=90 if side > 0 else -90):
        for i in range(2 * n):
            a = i / 2 / n * TAU; s_ = 1 if i % 2 else -1; b = a + .16; q = r - .045; p = [(a - .035, 0), (a + .035, 0), (b + .04, s_ * w * .5), (b - .03, s_ * w * .5)]; low = [(math.sin(t) * q, math.cos(t) * q, z_) for t, z_ in p]; top = [(math.sin(t) * r, math.cos(t) * r, z_) for t, z_ in ((a - .025, 0), (a + .025, 0), (b + .03, s_ * w * .47), (b - .02, s_ * w * .47))]
            f = [top[::-1] if s_ > 0 else top] + [[low[k], low[(k + 1) % 4], top[(k + 1) % 4], top[k]][:: s_] for k in range(4)]; t = tri(f); c = np.mean(low, 0) * .96; g = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); bad = ((t.mean(1) - c) * g).sum(1) < 0; t[bad] = t[bad][:, ::-1]; T.add('things', t, plan_uv('under', t), None, 20)
@model('tractor', 'vehicles', reach=1.2)
def tractor(T):
    """A farm tractor from the sixties that still works: long narrow hood, open engine, mudguards, a simple cab."""
    B = Body(T); rf, rr = .42, .77; zf, zr = 1.32, -.88; xf, xr = .70, .80
    rows = T.n([(.92, .0, .0, 0), (.98, .0, .0, 0), (1.22, .004, .02, 0), (1.31, .016, .045, 0), (1.355, .045, .08, 0), (1.375, .09, .13, 0)], [(.92, 0, 0, 0), (1.31, .01, .03, 0), (1.375, .07, .11, 0)]); hood = Tub(.275, 1.72, .18, rows, .07, .02, .03, 0, T.n((0, .5, 1), (0, 1)), T.n([1.0], []), T.n(4, 2), .2, (.02, 0), None, .025)
    ex = {} if T.far else dict(g=rounded(hood.side(rect(.45, .99, 1.05, 1.20)), .02, 1)); skin, *w_ = panes(T, hood, [], extra=ex); B.paint(skin); B.paint(hood.deck(.025)); ex and inlay(T, B, w_[0], 'vents', .002, None)
    nose = rounded([(-.24, .62), (.24, .62), (.24, 1.29), (-.24, 1.29)], .05, T.n(2, 1)); T.prism('grille_farm', nose, 1.60, 1.742, 0, whole='grille_farm', ends='Z', rim=False)
    for sg in (-1, 1): T.box('dark', (sg * .235, sg * .262), (.60, .94), (1.30, 1.735), .004, keep=True); T.lathe('ink', [(0, -.10), (.06, -.09), (.098, -.02), (.10, .03), (.085, .035)], T.n(12, 5), sg * .38, 1.10, 1.56, axis='z', keep=True)
    if not T.far:
        for sg in (-1, 1):
            with T.at(sg * .38, 1.10, 1.592): T.prism('chrome', [(.088 * math.sin(t), .088 * math.cos(t)) for t in np.arange(12) / 12 * TAU], 0, .004, 0, whole='lamp_round', ends='Z'); T.box('dark', (-sg * .14, -sg * .05), (-.02, .02), (-.08, -.04))
    # Engine, gearbox, front axle
    T.box('dark', (-.13, .13), (.52, .95), (.30, 1.30), .02, keep=True); T.box('dark', (-.17, .17), (.42, .66), (.35, 1.25), .04); T.box('steel', (-.21, .21), (.40, .86), (-1.18, .32), .05, keep=True); T.box('dark', (-.16, .16), (.48, .66), (1.25, 1.62), .02); T.box('steel', (-.05, .05), (.40, .52), (1.24, 1.40), .01)
    T.tube('dark', [(-xf + .08, .44, zf), (-.05, .52, zf), (.05, .52, zf), (xf - .08, .44, zf)], .055, 6, keep=True)
    if not T.far:
        for i in range(4): z = .46 + i * .22; T.lathe('steel', [(.05, .12), (.05, .18), (0, .19)], 7, 0, .80, z, axis='x'); T.lathe('steel', [(.045, -.19), (.045, -.12), (0, -.12)][::-1], 7, 0, .82, z, axis='x')
        T.lathe('dark', [(.07, 0), (.07, .20), (.05, .23), (0, .23)], 9, .22, .62, .62); T.lathe('orange', [(.05, 0), (.05, .16), (0, .17)], 9, -.22, .60, .95); T.tube('rust', [(.14, .84, .5), (.24, .86, .52), (.26, .88, .62), (.26, .88, 1.05)], .035, 7); T.tube('ink', [(0, .94, 1.30), (0, .86, 1.42), (0, .80, 1.60)], .03, 6)
        T.tube('steel', [(-xf + .12, .50, zf - .14), (.0, .52, zf - .16), (xf - .12, .50, zf - .14)], .016, 5); T.tube('steel', [(-.18, .56, .4), (-.40, .52, .9), (-.52, .50, zf - .14)], .016, 5); T.tube('brass', [(.15, .70, .9), (.20, .74, 1.0), (.18, .88, 1.1)], .006, 4)
    T.tube('rust', [(.19, 1.20, .92), (.205, 1.36, .92), (.205, 1.60, .92)], .034, 8, keep=True); T.lathe('rust', [(.034, 1.58), (.058, 1.62), (.058, 2.02), (.030, 2.06)], T.n(10, 5), .205, 0, .92, keep=True); T.tube('rust', [(.205, 2.05, .92), (.205, 2.24, .92), (.205, 2.30, .88)], .026, 7, caps=(True, False)); T.lathe('dark', [(.04, 1.36), (.04, 1.52), (.075, 1.54), (.075, 1.62), (0, 1.66)], 9, -.14, 0, .62)
    # Mudguards over the big wheels, platform, steps
    o = [(.86 * math.cos(t), .86 * math.sin(t)) for t in np.radians(T.n([2, 22, 44, 66, 88, 110, 132, 152], [2, 60, 110, 152]))]
    for sg in (-1, 1):
        x0, x1 = .47, .99; P = np.array([[(sg * x, rr + y, zr + z) for z, y in o] for x in (x0, x1)]); q = grid(P); q = q[:, ::-1] if sg > 0 else q; g = np.cross(q[0, 1] - q[0, 0], q[0, 2] - q[0, 0]); q = q if g[2] + g[1] > 0 else q[:, ::-1]; B.paint(q, two=False, show=False, smooth=60); i = (q - vec(0, .01, .004))[:, ::-1]; T.add('things', i, plan_uv('under', i), None, 60)
        c = [(sg * x0, rr + y, zr + z) for z, y in o]; f = np.array([[(sg * x0, rr + .02, zr), c[k], c[k + 1]] for k in range(len(c) - 1)])[:, ::-1 if np.cross(vec(0, c[0][1] - rr - .02, c[0][2] - zr), vec(0, c[1][1] - rr - .02, c[1][2] - zr))[0] * sg < 0 else 1]; B.paint(np.concatenate([f, f[:, ::-1] - vec(sg * .006, 0, 0)]), two=False, show=False); T.box('steel', (sg * .20, sg * .50), (.62, .65), (-.45, .28), .006, keep=True); T.box('steel', (sg * .42, sg * .56), (.36, .385), (.02, .24), .006); T.far or [T.box('steel', (sg * .43, sg * .55), (.37, .63), (z - .008, z + .008)) for z in (.03, .23)]
        T.box('dark', (sg * .60, sg * .72), (rr + .85, rr + .93), (zr - .06, zr + .02), .01, faces=dict(z='tail_box')); T.box('amber_lens', (sg * .86, sg * .94), (rr + .80, rr + .88), (zr + .22, zr + .28), .01)
    # Cab: four posts, glass, a roof with a beacon
    y0, y1 = 1.32, 2.42; zf0, zb = .16, -1.22; px, qx = .60, .54
    for sg in (-1, 1):
        for a, b in (((px, .66, .22), (qx, y1, .02)), ((px, 1.60, zb), (qx, y1, zb + .10))): T.tube('dark', [(sg * a[0], a[1], a[2]), (sg * b[0], b[1], b[2])], .030, 4, phase=math.pi / 4, smooth=10, keep=True)
        T.tube('dark', [(sg * px, 1.60, -.98), (sg * px, 1.60, -.10), (sg * px, .70, .10)], .018, 4) if not T.far else None
        g = np.array([[(sg * (px - .005), 1.62, .10), (sg * (px - .005), 1.62, zb), (sg * qx, y1, zb + .10), (sg * qx, y1, .02)]]); g = g if sg > 0 else g[:, ::-1]; T.add('glass', tri(g), np.zeros((2, 3, 2)), None, 5)
    T.add('glass', tri([[(-px + .02, 1.38, .185), (px - .02, 1.38, .185), (qx - .02, y1, .025), (-qx + .02, y1, .025)]]), np.zeros((2, 3, 2)), None, 5); T.add('glass', tri([[(px - .02, 1.62, zb), (-px + .02, 1.62, zb), (-qx + .02, y1, zb + .10), (qx - .02, y1, zb + .10)]]), np.zeros((2, 3, 2)), None, 5)
    T.box('dark', (-px, px), (1.33, 1.38), (.16, .21), .006, keep=True); T.box('dark', (-px, px), (1.58, 1.62), (zb - .02, zb + .02), .006, keep=True); T.box('trim', (-.40, .40), (.95, 1.36), (.10, .17), .01)
    roof = Tub(.66, .16, -1.26, T.n([(2.40, .02, .02, .02), (2.42, .0, .0, .0), (2.47, .0, .0, .0), (2.51, .03, .04, .04), (2.525, .08, .09, .09)], [(2.40, 0, 0, 0), (2.48, 0, 0, 0), (2.525, .07, .08, .08)]), .12, .12, .04, .02, (0, 1), T.n([-.5], []), T.n(4, 2), -.5, (0, 0), None, .04); k, = panes(T, roof, []); B.paint(k); B.paint(roof.deck(.04)); T.quads('things', [[(-.62, 2.405, -1.2), (.62, 2.405, -1.2), (.62, 2.405, .12), (-.62, 2.405, .12)]], np.tile(Reg('trim').full(.5, .5), (4, 1)))
    T.lathe('ink', [(.06, 2.54), (.06, 2.58), (.05, 2.58)], 10, -.45, 0, -1.0); T.lathe(None, [(.055, 2.58), (.05, 2.68), (.03, 2.705), (0, 2.71)], T.n(10, 5), -.45, 0, -1.0, mat='lamp', colour=AMBER_, keep=True); T.lamp((-.45, 2.64, -1.0), AMBER_, 'beacon')
    if not T.far:
        with T.at(0, .86, -.62): T.prism('ink', rounded([(-.22, 0), (.20, .02), (.21, .12), (-.22, .10)], .04, 1), -.24, .24, .03, plane='zy'); T.box('steel', (-.06, .06), (-.22, .0), (-.10, .10), .01)
        with T.at(0, .96, -.84, pitch=12): T.prism('ink', rounded([(-.05, 0), (.04, 0), (.04, .30), (-.04, .30)], .03, 1), -.22, .22, .02, plane='zy')
        steering(T, 0, 1.36, -.14, .20, 42); T.tube('red', [(.14, .66, -.10), (.16, .98, -.14)], .010, 5); T.ball('ink', (.16, 1.0, -.14), .022, 6); T.tube('steel', [(-.16, .66, -.05), (-.18, .92, -.10)], .010, 5)
        for sg in (-1, 1): T.tube('steel', [(sg * .20, .55, -1.12), (sg * .36, .48, -1.86)], .026, 5); T.tube('steel', [(sg * .20, .92, -1.10), (sg * .30, .88, -1.45), (sg * .33, .52, -1.62)], .018, 5); T.ball('chrome', (sg * .37, .48, -1.90), .038, 8)
        T.tube('red', [(0, .90, -1.16), (0, .86, -1.75)], .024, 6); T.box('steel', (-.05, .05), (.36, .42), (-1.50, -1.10), .01); T.lathe('chrome', [(.022, -.10), (.022, 0), (0, 0)][::-1], 7, 0, .66, -1.18, axis='z'); T.tube('steel', [(-xr + .1, rr, zr), (xr - .1, rr, zr)], .07, 8); mirror = [T.tube('ink', [(sg * .57, 2.10, .06), (sg * .80, 2.14, .10)], .008, 4) or T.box('ink', (sg * .74, sg * .90), (1.98, 2.20), (.09, .13), .012, faces=dict(z='mirror')) for sg in (-1, 1)]; T.box('green', (-.44, -.30), (.68, .86), (.0, .20), .02)
    for sg in (-1, 1): farm_wheel(T, sg * xf, zf, rf, .19, sg, False, .56); farm_wheel(T, sg * xr, zr, rr, .36, sg)
    T.info['wheels'] = [dict(at=[sg * x, r, z], radius=r, width=w) for x, z, r, w in ((xf, zf, rf, .19), (xr, zr, rr, .36)) for sg in (1, -1)]; T.info['seats'] = [[0, 1.02, -.66]]; T.info['tints'] = ['9c2418', '2f5f35', '2a4f86', 'b5b0a2']; T.info['front'] = '+z'; T.hull((.95, .75, .75), (0, .80, zr)); T.hull((.45, .60, .85), (0, .80, .95)); T.hull((.62, .60, .72), (0, 1.90, -.55))
