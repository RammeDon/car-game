"""Group `road`: sign posts and plates, what closes a road, billboards, and the small things that stand along public roads."""
import math
import numpy as np
from kit import *

GALV, AMBER = 'galv', (1.0, .55, .08)


# ---- Signs ----
@model('sign_post', 'road')
def sign_post(T):
    """Galvanised pipe, 60 mm, with a plastic cap; the concrete it is set in just shows."""
    n = T.n(14, 4); r = .030; T.far or T.lathe('concrete', [(.17, -.30), (.17, .005), (.155, .028), (.031, .040)], n); T.lathe(GALV, T.n([(r, -.02), (r, .30), (r, 2.985)], [(r, -.02), (r, 2.985)]), n, keep=True); T.lathe('black', [(.0325, 2.955), (.0325, 2.990), (.028, 3.0), (0, 3.003)], n); T.hull((.03, 1.5, .03), (0, 1.5, 0))
@model('sign_clamp', 'road', ground=False)
def sign_clamp(T):
    """Two half shells round the pipe with a bolt on each side. Its origin is on the axis of the pipe, at the height of the plate's rail."""
    n = T.n(12, 4); T.lathe(GALV, [(.0306, -.014), (.0345, -.014), (.0345, .014), (.0306, .014)], n, keep=True); T.lone = True
    for sx in (-1, 1): T.box(GALV, (sx * .033, sx * .062), (-.014, .014), (-.004, .004), .001); T.lathe('steel', [(0, -.013), (.0065, -.013), (.0065, .013), (0, .013)], 6, sx * .049, 0, 0, axis='z'); T.box(GALV, (sx * .040, sx * .058), (-.012, .012), (.004, .040), 0)
def plate(T, outline, rails, half):
    """A sign as it is made: sheet with a folded rim, grey behind, two rails for the clamps. The origin lies on the axis of the post it hangs on."""
    front, back = .066, .046; p = np.asarray(outline, float); T.prism(None, p * (1 - .003 / half), back + .004, front, 0, 'print', ends='Z', rim=False); c = np.asarray(p); n = len(p)
    e = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)); nr = np.stack([e[:, 1], -e[:, 0]], 1); ring = lambda q, z: np.c_[q, np.full(n, z)][list(range(n)) + [0]]; rings = ([] if T.far else [ring(p * (1 - .003 / half), front)]) + [ring(c, front - (0 if T.far else .0025)), ring(c, back)] + ([ring(p - nr * .014, back), ring(p - nr * .014, front - .006)] if not T.far else [])
    P = np.array(rings); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[0], axis=0), axis=1))]; A = np.array([0, .004, .022, .036, .050][:len(rings)]); T.sheet_raw('things', P, Reg('alu').full(.2 + .6 * np.abs((L[None] * 1.3) % 2 - 1) + A[:, None] * 0, np.clip(.1 + A[:, None] * 12, 0, .9) + L[None] * 0), None, 40)
    T.prism('alu', p - nr * (0 if T.far else .013), front - .008, front - .006, 0, ends='z', rim=False)
    for y, w in rails[:0 if T.far else 9]: T.box(GALV, (-w / 2, w / 2), (y - .016, y + .016), (.036, front - .008), .002, skip='Z')
    if not T.far: T.info['clamps'] = [round(y, 3) for y, _ in rails]
@model('plate_round', 'road', ground=False)
def plate_round(T): n = T.n(32, 10); a = np.arange(n) / n * TAU; plate(T, .30 * np.stack([np.sin(a), -np.cos(a)], 1), [(-.13, .44), (.13, .44)], .30)
@model('plate_triangle', 'road', ground=False)
def plate_triangle(T): w = .482; h = w * math.sqrt(3); plate(T, rounded([(-w, -h / 2), (w, -h / 2), (0, h / 2)], .045, T.n(6, 1)), [(-.26, .66), (.11, .26)], .39)
@model('plate_square', 'road', ground=False)
def plate_square(T): plate(T, rounded(rect(-.30, -.30, .30, .30), .035, T.n(5, 1)), [(-.18, .5), (.18, .5)], .30)
@model('plate_wide', 'road', ground=False)
def plate_wide(T): plate(T, rounded(rect(-.50, -.25, .50, .25), .030, T.n(5, 1)), [(-.13, .92), (.13, .92)], .30)


# ---- Closing the road ----
def blinker(T, x, y, z=0):
    """A battery lamp as it stands on road works: yellow case, round lens on both sides."""
    with T.at(x, y, z):
        T.box('yellow', (-.075, .075), (0, .115), (-.042, .042), .010); T.box('steel', (-.012, .012), (-.05, .01), (-.012, .012)); n = T.n(12, 5)
        T.lathe('yellow', T.n([(.050, -.035), (.092, -.035), (.094, .0), (.092, .035), (.050, .035)], [(.092, -.035), (.092, .035)]), n, 0, .185, axis='z', keep=True)
        for sg in (-1, 1):
            with T.at(0, .185, 0, yaw=0 if sg > 0 else 180): T.lathe('amber_lens', T.n([(.086, .030), (.078, .046), (0, .060)], [(.086, .034), (0, .055)]), n, axis='z', mat='lamp', colour=AMBER, keep=True, uv='whole')
        T.box('yellow', (-.02, .02), (.275, .300), (-.02, .02), .005); T.lamp((0, .185, 0), AMBER, 'blink')
@model('barrier', 'road')
def barrier(T):
    """Two boards on A-shaped feet, two lamps on top."""
    for y in (.52, .90): T.box('white', (-1.0, 1.0), (y, y + .20), (-.012, .012), .003, faces=dict(Z='redwhite', z='redwhite'), keep=True, skip=T.n('', 'xXy'))
    for x in (-.72, .72):
        for sg in (-1, 1): T.tube(GALV, [(x, 1.13, sg * .020), (x, .62, sg * .115), (x, .045, sg * .30)], .016, 6, caps=(False, False))
        T.far or T.tube(GALV, [(x, .34, -.20), (x, .34, .20)], .010, 5); T.far or T.box(GALV, (x - .02, x + .02), (1.09, 1.135), (-.035, .035), .004); T.box('black', (x - .11, x + .11), (-.014, .055), (-.40, .40), .014, keep=True, skip='y')
        for y in (.62, 1.0): T.lathe('steel', [(.012, .012), (.012, .020), (0, .023)], 5, x, y, 0, axis='z')
        blinker(T, x, 1.13)
    T.hull((1.0, .55, .20), (0, .55, 0))
def block(T, key):
    """A plastic barrier that is filled with water: a foot, a waist, pockets for the fork lift, ends that hook into each other."""
    prof = T.n([(.200, 0), (.205, .03), (.205, .16), (.190, .19), (.120, .36), (.093, .52), (.088, .75), (.070, .80)], [(.205, 0), (.205, .16), (.120, .36), (.070, .80)]); L = .60
    ring = [(z, y) for z, y in prof] + [(-z, y) for z, y in prof[::-1]]; xs = T.n([-L, -L + .018, -.435, -.41, -.275, -.25, -.12, -.095, .095, .12, .25, .275, .41, .435, L - .018, L], [-L, L]); R = Reg(key); rows = []
    for i, x in enumerate(xs):
        inside = not T.far and any(a - .001 < abs(x) < b + .001 for a, b in ((.275, .41), (0, .095))); edge = not T.far and abs(x) > L - .001; q = []
        for z, y in ring:
            s = math.copysign(1, z); d = 0
            if inside and .30 < y < .72: d = .022
            if inside and abs(x) > .2 and y < .165 and y > .01: d = .05
            q.append((x, y if not edge else .012 + y * .982, z - s * (d + (.012 if edge else 0))))
        rows.append(q)
    P = np.array(rows, float); T.sheet_raw('things', P, R.full(np.repeat((P[:, :1, 0] + L) / (2 * L), P.shape[1], 1), P[..., 1] / .80), None, 28, flip=False)
    for sg in (-1, 1):
        q = P[0 if sg < 0 else -1]; m = len(q); tri = np.array([[i, i + 1, m - 2 - i] for i in range(m // 2 - 1)] + [[i, m - 2 - i, m - 1 - i] for i in range(m // 2 - 1)]); tri = tri if sg < 0 else tri[:, ::-1]; T.add('things', q[tri], R.full(.1 + (q[:, 2] + .2) * .4, q[:, 1] / .8)[tri], None, 5)
        T.far or T.prism(key, rounded(rect(-.030, .10, .030, .74) if sg > 0 else rect(-.036, .06, .036, .78), .02, 2), -sg * (L - .002), -sg * (L + .040), 0, plane='zy', ends='z' if sg > 0 else 'Z')
    T.lathe('ink', [(.036, 0), (.040, .004), (.040, .018), (.030, .024), (0, .025)], 12, -.33, .80, 0); T.far or T.box(key, (-.16, .16), (.795, .835), (-.018, .018), .008); T.box('ink', (.20, .235), (.03, .065), (.196, .210), .003); T.hull((.60, .40, .20), (0, .40, 0))
@model('block_red', 'road')
def block_red(T): block(T, 'plastic_red')
@model('block_white', 'road')
def block_white(T): block(T, 'plastic_white')
@model('cone', 'road')
def cone(T):
    n = T.n(13, 5); o = np.array(rounded(rect(-.21, -.21, .21, .21), .05, 1)) if not T.far else rect(-.21, -.21, .21, .21); T.prism('ink', o, 0, -.030, .006, plane='xz', ends='z'); w = np.linspace(0, TAU, n + 1); prof = T.n([(.160, .028), (.144, .048), (.030, .742), (.018, .750)], [(.155, .028), (.026, .75)]); P = np.array([[(math.sin(a) * r, y, math.cos(a) * r) for r, y in prof] for a in w]); T.sheet_raw('things', P, Reg('cone').full(np.repeat(np.linspace(0, 1, n + 1)[:, None], len(prof), 1), P[..., 1] / .75), None, 50)
    if not T.far: T.lathe('ink', [(.0, .70), (.019, .7495)], n)
@model('tape_post', 'road')
def tape_post(T):
    """A stake for the plastic tape: sawn, hammered in, its head split a little by the mallet."""
    with T.at(0, 0, 0, roll=1.2, pitch=-.8): T.box('timber', (-.022, .022), (-.05, 1.20), (-.022, .022), .004, skip='yY', keep=True); T.box('endgrain', (-.022, .022), (1.195, 1.202), (-.022, .022), 0, skip='yxXzZ', faces=dict(Y='endgrain'), keep=True); T.box(GALV, (-.012, .012), (1.02, 1.024), (.022, .026)); T.box(GALV, (-.012, .012), (.72, .724), (.022, .026))
    T.info['tape'] = [1.02, .72]; T.hull((.03, .60, .03), (0, .60, 0))
@model('gate', 'road')
def gate(T):
    """The bar at the end of a forest road: a tube on a hinge post with a stay, a rest with a padlock at the other end."""
    n = T.n(12, 4); x0, x1, y = -2.50, 2.50, 1.0; T.lathe('steel', [(.057, -.3), (.057, 1.42), (.050, 1.435), (0, 1.44)], n, x0, 0, 0, keep=True); T.lathe('concrete', [(.20, -.3), (.20, .01), (.17, .04), (.058, .05)], n, x0)
    a, b = x0 + .10, x1 - .04; R = Reg('bom'); w = np.linspace(0, TAU, n + 1); P = np.array([[(x, y + .038 * math.cos(t), .038 * math.sin(t)) for t in w] for x in (a, b)]); T.sheet_raw('things', P, R.full(np.repeat([[0.], [1.]], n + 1, 1), np.repeat(np.abs(np.linspace(-1, 1, n + 1))[None], 2, 0)), None, 60, flip=True); T.lathe('steel', [(.040, 0), (.040, .012), (0, .013)], n, b, y, 0, axis='x')
    for yy in (y, 1.36): T.lathe('steel', [(.060, yy - .035), (.068, yy - .035), (.068, yy + .035), (.060, yy + .035)], n, x0); T.box('steel', (x0 + .06, x0 + .13), (yy - .02, yy + .02), (-.012, .012), .003)
    T.tube('steel', [(x0 + .10, 1.36, 0), (-.55, y + .036, 0)], .017, 6); T.box('steel', (-.60, -.50), (y + .02, y + .05), (-.022, .022), .004)
    T.box('steel', (x1 - .05, x1 + .05), (-.3, .93), (-.04, .04), .006, keep=True)
    for sg in (-1, 1): T.box('steel', (x1 - .05, x1 + .05), (.92, 1.08), (sg * .046, sg * .058), .003)
    T.box('steel', (x1 - .05, x1 + .05), (.915, .930), (-.058, .058)); T.lathe('concrete', [(.18, -.3), (.18, .01), (.15, .035), (.05, .045)], n, x1); T.tube('brass', [(x1 + .02, 1.075, .064), (x1 + .02, 1.10, .064), (x1 + .045, 1.10, .064), (x1 + .045, 1.075, .064)], .004, 5); T.box('brass', (x1 + .008, x1 + .058), (1.03, 1.077), (.054, .074), .004)
    T.info['hinge'] = [x0, 0, 0]; T.info['sign'] = [0, y, .045]; T.hull((2.5, .08, .06), (0, y, 0)); T.hull((.06, .7, .06), (x0, .7, 0)); T.hull((.05, .5, .05), (x1, .5, 0))


# ---- Along public roads ----
@model('edge_post', 'road')
def edge_post(T):
    """Black plastic, flat oval, cut off at a slant; a white reflector towards each way of the road."""
    n = T.n(14, 4); w = np.arange(n) / n * TAU; o = np.stack([.058 * np.sin(w), .024 * np.cos(w)], 1); ys = T.n([0, .30, .78, 1.0], [0, 1.0]); P = np.array([[(x, y + (.045 * (x / .058 + 1) if y == 1.0 else 0), z) for x, z in o] + [(o[0][0], y + (.045 if y == 1.0 else 0), o[0][1])] for y in ys]); T.sheet_raw('things', P, Reg('black').uv(P[..., 1] + .3, .02 + .05 * np.abs(np.linspace(-1, 1, n + 1))[None] + 0 * P[..., 0]), None, 50, flip=True); q = P[-1][:-1]; f = np.array([[0, i, i + 1] for i in range(1, n - 1)]); T.add('things', q[f], Reg('black').uv(q[:, 0] + .4, q[:, 2] + .04)[f], None, 5)
    for sg in (-1, 1):
        with T.at(0, .80, 0, yaw=0 if sg > 0 else 180): T.box('ink', (-.027, .027), (-.006, .106), (.018, .0255), .002, skip='z'); T.box('reflector', (-.022, .022), (0, .10), (.0255, .0275), 0, skip=T.n('z', 'zxXyY'), faces=dict(Z='reflector'), keep=True)
    T.hull((.05, .5, .03), (0, .5, 0))
def letterbox(T, key, w=.30, h=.24, d=.38, label='labels'):
    """A steel box with a lid that reaches over, the name on the front."""
    if T.far: return T.box(key, (-w / 2, w / 2), (0, h), (-d / 2, d / 2), skip='y', faces=dict(Z=label), keep=True)
    side = rounded([(-d / 2, 0), (d / 2, 0), (d / 2, h * .80), (d / 2 - .02, h * .86), (-d / 2 + .05, h * 1.12), (-d / 2, h * 1.10)], [.01, .01, .01, .03, .03, .01], T.n(2, 1)); T.prism(key, side, -w / 2, w / 2, .004, plane='zy')
    with T.at(0, 0, d / 2): T.box(key, (-w / 2 - .008, w / 2 + .008), (h * .78, h * .90), (-.012, .014), .004); T.sign('things', (-w * .42, h * .06, .0025), (1, 0, 0), (0, 1, 0), w * .84, h * .70, label); T.box('steel', (-.014, .014), (h * .70, h * .78), (.004, .012), .002)
@model('letterbox_a', 'road')
def letterbox_a(T):
    """One box on a post of its own, leaning a little."""
    with T.at(0, 0, 0, roll=-1.6, pitch=1.0):
        T.box('grey_wood', (-.045, .045), (-.2, 1.02), (-.045, .045), .006, keep=True); T.box('grey_wood', (-.13, .13), (1.0, 1.024), (-.19, .17), .003)
        for sg in (-1, 1): T.far or T.tube('grey_wood', [(0, .74, sg * .045), (0, .99, sg * .16)], .018, 4)
        with T.at(0, 1.024, 0): letterbox(T, 'darkgreen')
    T.hull((.16, .65, .20), (0, .65, 0))
@model('letterbox_b', 'road')
def letterbox_b(T):
    """Three neighbours share a board under a small roof."""
    for x in (-.62, .62): T.box('grey_wood', (x - .045, x + .045), (-.2, 1.55), (-.16, -.07), .006, keep=True); T.far or T.box('grey_wood', (x - .03, x + .03), (.86, .92), (-.07, .20), .004); T.far or T.tube('grey_wood', [(x, .58, -.06), (x, .87, .14)], .020, 4)
    T.box('grey_wood', (-.78, .78), (.92, .945), (-.17, .24), .004, keep=True); T.far or T.box('grey_wood', (-.74, .74), (1.20, 1.36), (-.075, -.055), .003)
    for i, (k, x, y) in enumerate((('darkred', -.45, 0), ('white', 0, .8), ('dark', .44, -1.5))):
        with T.at(x, .945, .035, yaw=y): letterbox(T, k, .33 if i == 1 else .29, .25 if i != 2 else .22, .36, ('labels_b', 'labels_c', 'labels')[i])
    with T.at(0, 1.50, .02, pitch=-14):
        for i in range(1 if T.far else 3): T.box('grey_wood', (-.86 + .01 * i, .86), (.004 + .014 * (i % 2), .024 + .014 * (i % 2)), (-.30 + i * .19, .29 if T.far else -.09 + i * .19), .003, keep=True)
    T.hull((.80, .80, .25), (0, .80, .03))
@model('pole_wood', 'road')
def pole_wood(T):
    """A telephone pole with a crossbar, four insulators, a cap of sheet and a number."""
    n = T.n(11, 5); P = [(0, -.4, 0), (.004, .4, 0), (0, 2.4, .012), (-.012, 4.6, .010), (.004, 6.6, .004), (0, 7.98, 0)]; r = np.interp([p[1] for p in P], [0, 8], [.128, .088])
    if T.far: P, r = [P[0], P[2], P[-1]], r[[0, 2, 5]]
    T.tube('tar_wood', P, r, n, keep=True); T.lathe(GALV, [(.100, 7.93), (.100, 7.985), (0, 8.03)], n); xs = (-.58, -.24, .24, .58)
    T.box('tar_wood', (-.70, .70), (7.42, 7.54), (.075, .165), .008, keep=True); T.tube(GALV, [(0, 7.48, -.12), (0, 7.48, .19)], .010, 6); T.lathe('steel', [(.032, .165), (.032, .172), (0, .172)], 8, 0, 7.48, axis='z')
    for sg in (-1, 1): T.box(GALV, (sg * .015, sg * .040), (7.05, 7.06), (.09, .10)); T.tube(GALV, [(sg * .42, 7.43, .17), (0, 7.02, .12)], .011, 4)
    for x in xs: T.tube('steel', [(x, 7.52, .12), (x, 7.62, .12)], .010, 5); T.lathe('porcelain', [(.018, 7.60), (.042, 7.604), (.040, 7.630), (.029, 7.645), (.034, 7.675), (.022, 7.692), (.024, 7.716), (0, 7.726)], 7, x, 0, .12)
    if not T.far: w = .134; T.box('yellow', (-.035, .035), (1.90, 2.00), (.114, .120), .002); T.box(GALV, (-.06, .06), (2.18, 2.30), (.112, .117), .002); T.tube('black', [(.092, 7.40, .03), (.096, 6.6, .03), (.108, 4.6, .03), (.120, 2.6, .03)], .011, 4)
    T.info['wires'] = [[x, 7.71, .12] for x in xs]; T.hull((.13, 4, .13), (0, 4, 0))
@model('cabinet', 'road')
def cabinet(T):
    """A grey power cabinet on its concrete foot, the lid sloped so that rain runs off."""
    T.box('concrete', (-.33, .33), (-.2, .10), (-.15, .15), .01, keep=True); T.box('grey', (-.36, .36), (.10, 1.16), (-.18, .18), .008, skip='Y', faces=dict(Z='cabinet', z='cabinet', x='cabinet_side', X='cabinet_side'), keep=True)
    T.prism('grey', [(-.205, 1.155), (.205, 1.155), (.205, 1.175), (0, 1.235), (-.205, 1.175)], -.385, .385, .004, plane='zy'); T.box('dark', (.255, .275), (.60, .70), (.180, .196), .003); T.hull((.36, .6, .18), (0, .6, 0))
@model('milestone_se', 'road')
def milestone_se(T):
    """An old milestone of cast iron on a foot of split granite."""
    r = np.random.default_rng(4)
    for x0, x1, y0, y1, z in T.n(((-.46, -.02, -.1, .24, .27), (.0, .47, -.1, .22, .26), (-.36, .37, .24, .44, .20)), ((-.46, .47, -.1, .24, .27), (-.36, .37, .24, .44, .20))): T.box('granite', (x0, x1), (y0, y1), (-z, z * .98), .03, keep=True, skip='y')
    a = np.linspace(0, math.pi, T.n(11, 3)); top = np.stack([.17 * np.cos(a), .84 + .10 * np.sin(a)], 1); o = np.vstack([[(-.28, 0), (.28, 0), (.28, .80), (.235, .84)], top, [(-.235, .84), (-.28, .80)]]); o[:, 0] *= 1.0
    with T.at(0, .44, .0, pitch=1.4, roll=.8):
        T.box('ink', (-.34, .34), (-.02, .045), (-.07, .07), .012); T.prism('ink', o + [0, .03], -.028, .028, .006); T.sign('things', (-.27, .05, .0285), (1, 0, 0), (0, 1, 0), .54, .78, 'milestone')
    T.hull((.46, .7, .27), (0, .7, 0))
@model('bin_glass', 'road')
def bin_glass(T):
    """A bank for old glass: a steel box on runners, two round mouths with rubber lips on each long side, eyes for the crane."""
    for x in (-.6, .6): T.box('steel', (x - .05, x + .05), (0, .10), (-.62, .62), .006, keep=True, skip=T.n('', 'yYzZ'))
    F = dict(Z='container', z='container', x='container', X='container'); T.box('green', (-.83, .83), (.10, 1.44), (-.66, .66), .012, skip='Y', faces=F, keep=True); T.prism('green', [(-.66, 1.435), (.66, 1.435), (.66, 1.46), (.40, 1.68), (-.40, 1.68), (-.66, 1.46)], -.83, .83, .010, plane='zy')
    s = math.degrees(math.atan2(.22, .26))
    for sg in (-1, 1):
        for x in (-.40, .40):
            with T.at(x, 1.57, sg * .53, yaw=0 if sg > 0 else 180, pitch=90 - s): T.lathe('ink', [(.150, -.002), (.150, .022), (.125, .030), (.105, .012)], 14, axis='z'); T.lathe('ink', T.n([(.112, .010), (0, .006)], [(.15, .01), (0, .01)]), T.n(14, 10), axis='z', keep=True)
    for x in (-.5, .5): T.tube('steel', [(x - .06, 1.67, 0), (x - .06, 1.76, 0), (x, 1.80, 0), (x + .06, 1.76, 0), (x + .06, 1.67, 0)], .013, 6)
    for x in (-.835, .835):
        for z in (-.62, .62): T.box('green', (x - .012, x + .012), (.10, 1.44), (z - .045, z + .045), .004) if not T.far else None
    T.hull((.85, .85, .68), (0, .85, 0))
@model('culvert', 'road', reach=.8)
def culvert(T):
    """The end of a concrete pipe with the stones that keep the bank from washing out. The pipe runs back along -z, its lower edge at the ground."""
    n = T.n(22, 8); y = .33
    with T.at(0, y, 0, pitch=-2): T.lathe('concrete', [(.38, -1.2), (.38, .0), (.37, .012)], n, axis='z', keep=True); T.lathe('concrete', [(.37, .012), (.31, .012), (.30, .0), (.30, -.9)], n, axis='z', keep=True); T.lathe('ink', [(.31, -.60), (0, -.60)], n, axis='z', keep=True); T.lone = True
    r = np.random.default_rng(8)
    for i in range(T.n(8, 2)): a = (-1 if i % 2 else 1) * (T.n(38, 50) + (i // 2) * 14); x = math.sin(math.radians(a)) * .56; stone(T, (x, .06 + .46 * (abs(a) / 80) ** 2 * r.uniform(.6, 1.0) - .04, -.16 + r.uniform(-.08, .22)), r.uniform(.11, .20), int(r.integers(1e6)))
def stone(T, c, s, seed, key='granite'):
    """A lump of rock."""
    n, m = T.n(8, 5), T.n(5, 3); r = np.random.default_rng(seed); w = np.linspace(0, TAU, n + 1); v = np.linspace(-1, 1, m + 1) * math.pi / 2; P = np.array([[(math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b)) for b in v] for a in w]); k = 1 + .30 * wobble(P, seed, 1.0); P = P * k[..., None] * s * vec(1.2, .75, 1.0) @ turn(r.uniform(0, 360)).T + np.asarray(c); T.sheet_raw('things', P, Reg(key).full(np.repeat(np.abs(np.linspace(-1, 1, n + 1))[:, None], m + 1, 1) * .8 + .1, np.repeat(np.linspace(.1, .9, m + 1)[None], n + 1, 0)), None, 35)
W_BEAM = np.array([(-.156, -.010), (-.146, .0), (-.118, .0), (-.066, .076), (-.052, .081), (-.040, .076), (-.014, .012), (0, .006), (.014, .012), (.040, .076), (.052, .081), (.066, .076), (.118, .0), (.146, .0), (.156, -.010)])
@model('rail_se', 'road', reach=.8)
def rail_se(T):
    """Four metres of guard rail, traffic on the +z side. Pieces go end to end along x; posts at one metre from each end, the joint with its bolts at the right end."""
    b = W_BEAM if not T.far else W_BEAM[[0, 4, 7, 10, 14]]; y0 = .60; R = Reg(GALV); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(b, axis=0), axis=1))]
    def beam(x0, x1, dz):
        P = np.array([[(x, y0 + y, z + dz) for y, z in b] for x in (x0, x1)]); U = R.uv(np.array([[x0], [x1]]) + 2 + 0 * L[None], np.minimum(L, .398) * .5 + 0 * P[..., 0]); T.sheet_raw('things', P, U, None, 50, flip=False); return P, U
    P, U = beam(-2, 2, 0); T.sheet_raw('things', P - vec(0, 0, .003), U, None, 50, flip=True)
    if not T.far:
        beam(1.70, 2.0, .004)
        for x in (1.76, 1.94):
            for y in (-.130, .130, -.027, .027): z = float(np.interp(y, b[:, 0], b[:, 1])); T.lathe(GALV, [(.013, .003), (.011, .010), (0, .012)], 6, x, y0 + y, z + .003, axis='z')
    for x in (-1, 1):
        if T.far: T.box(GALV, (x - .028, x + .028), (-.1, .72), (-.135, -.035), keep=True, skip='yY'); continue
        T.box(GALV, (x - .028, x + .028), (-.4, .72), (-.135, -.129)); [T.box(GALV, (sx, sx + .005), (-.4, .72), (-.135, -.035)) for sx in (x - .028, x + .023)]
        T.box(GALV, (x - .03, x + .03), (.52, .68), (-.035, .004), .003); T.lathe(GALV, [(.016, .006), (.013, .016), (0, .018)], 6, x, y0, 0, axis='z')
    T.hull((2.0, .40, .06), (0, .40, 0))


# ---- Billboards ----
def spot(T, x, y, z, arm, down=62, key='dark', back=0):
    """A floodlight on an arm that reaches out over the picture and looks back at it. (x, y, z): where the arm begins."""
    p = curve([(x, y, z), (x, y + .22, z + arm * .35), (x, y + .26, z + arm * .85), (x, y + .20, z + arm)], 6) if not T.far else [(x, y, z), (x, y + .24, z + arm)]; T.tube('steel', p, .014, 5, keep=True, caps=(False, False))
    if T.far: return T.box(key, (x - .13, x + .13), (y + .10, y + .22), (z + arm - .06, z + arm + .06), keep=True)
    with T.at(x, y + .16, z + arm, pitch=-down, yaw=180):
        T.box(key, (-.13, .13), (-.075, .075), (-.05, .03), .012); T.box(key, (-.14, .14), (-.085, .085), (.03, .045), 0); T.sign('lamp', (-.115, -.062, .0455), (1, 0, 0), (0, 1, 0), .23, .124, colour=(1, .86, .66), key='reflector')
        for i in range(4): T.box(key, (-.09 + i * .06 - .003, -.09 + i * .06 + .003), (-.065, .065), (-.075, -.05), skip='Z')
        T.lamp((0, 0, .05), (1, .86, .66), 'flood')
@model('billboard_wood', 'road')
def billboard_wood(T):
    """A picture of 3.6 x 2.4 m in a timber frame on three posts, struts behind, three lamps above."""
    w, h, y0 = 3.6, 2.4, 1.05; X = (-1.55, 0, 1.55)
    for x in X:
        T.box('timber', (x - .06, x + .06), (-.3, y0 + h + .10), (-.20, -.08), .008, skip='Y', keep=True); T.box('timber', (x - .06, x + .06), (y0 + h + .098, y0 + h + .10), (-.20, -.08), skip='yxXzZ', faces=dict(Y='endgrain'))
        T.tube('timber', [(x, -.15, -1.45), *T.n([(x, 1.05, -.82)], []), (x, 2.35, -.16)], .058, 4, phase=math.pi / 4, smooth=10, caps=(False, False), keep=True); T.far or T.tube('timber', [(x + .06, .62, -.14), (x + .06, .62, -1.05)], .040, 4, phase=math.pi / 4, smooth=10)
        T.lathe('steel', [(.02, .06), (.02, .068), (0, .07)], 6, x, y0 + .7, -.145 + .06, axis='z')
    for y in (y0 + .22, y0 + h / 2, y0 + h - .22)[:T.n(3, 0)]: T.box('timber', (-w / 2, w / 2), (y - .05, y + .05), (-.08, -.03), .004)
    T.wall('grey_wood', (w / 2, y0, -.030), (-1, 0, 0), (0, 1, 0), rect(0, 0, w, h), grain=0); T.sign('print', (-w / 2, y0, .0), (1, 0, 0), (0, 1, 0), w, h)
    f = .11
    for y in (y0 - f + .02, y0 + h - .02): T.box('timber', (-w / 2 - f + .02, w / 2 + f - .02), (y, y + f), (-.045, .035), .007, keep=True)
    for x in (-w / 2 - f + .02, w / 2 - .02): T.box('timber', (x, x + f), (y0 + .02, y0 + h - .02), (-.045, .034), .007, skip='yY', keep=True)
    T.box('timber', (-w / 2 - .14, w / 2 + .14), (y0 + h + .09, y0 + h + .112), (-.10, .075), .004)
    for x in (-1.2, 0, 1.2): spot(T, x, y0 + h + .11, 0, .75)
    T.far or T.box('grey', (1.30, 1.50), (1.32, 1.60), (-.30, -.20), .006); T.tube('black', [(1.42, 1.32, -.24), (1.43, .6, -.23), (1.44, .0, -.24)], .009, 5); T.tube('black', [(1.42, 1.60, -.24), (1.42, 3.4, -.12), (1.2, 3.52, -.06), (-1.2, 3.52, -.06)], .008, 4)
    T.hull((1.9, 1.75, .12), (0, 1.75, -.08))
@model('billboard_steel', 'road')
def billboard_steel(T):
    """A picture of 6 x 3 m on two steel posts, with a catwalk and four lamps."""
    w, h, y0 = 6.0, 3.0, 2.4; X = (-1.9, 1.9)
    for x in X:
        for z in (-.42, -.20): T.box(GALV, (x - .10, x + .10), (-.1, y0 + h - .15), (z - .008, z + .008), 0, keep=True, skip='yY')
        T.box(GALV, (x - .006, x + .006), (-.1, y0 + h - .15), (-.42, -.20), 0, keep=True, skip='yYzZ'); T.box('concrete', (x - .45, x + .45), (-.4, .06), (-.72, .10), .02, keep=True, skip='y'); T.box(GALV, (x - .20, x + .20), (.06, .085), (-.52, -.10), .004)
        for a in (-.15, .15):
            for z in (-.47, -.15): T.lathe('steel', [(.018, .085), (.018, .115), (0, .117)], 5, x + a, 0, z)
    for y in np.linspace(y0 + .18, y0 + h - .18, T.n(4, 2)): T.box(GALV, (-w / 2 + .04, w / 2 - .04), (y - .05, y + .05), (-.19, -.11), 0, keep=not T.far)
    n = T.n(6, 1)
    for i in range(n if n > 1 else 0): x = -w / 2 + .10 + i * (w - .20) / (n - 1); T.box(GALV, (x - .03, x + .03), (y0 + .02, y0 + h - .02), (-.11, -.055), 0)
    [T.face('alu', (w / 2 - i * w / n, y0, -.05), (-1, 0, 0), (0, 1, 0), w / n, h) for i in range(n)]
    T.sign('print', (-w / 2, y0, 0), (1, 0, 0), (0, 1, 0), w, h)
    for y in (y0 - .07, y0 + h): T.box('alu', (-w / 2 - .07, w / 2 + .07), (y, y + .07), (-.06, .030), .006, keep=True, skip=T.n('', 'xX'))
    for x in (-w / 2 - .07, w / 2): T.box('alu', (x, x + .07), (y0, y0 + h), (-.06, .029), .006, skip='yY', keep=True)
    # Catwalk in front, below the picture: brackets, grating, a rail and a ladder with a guard
    yc = y0 - .80; T.box(GALV, (-w / 2, w / 2), (yc, yc + .035), (.06, .72), 0, faces=dict(Y='grating', y='grating'), keep=True); T.box(GALV, (-w / 2 + .05, w / 2 - .05), (yc - .14, yc - .06), (-.205, -.12), 0, keep=True)
    for x in np.linspace(-w / 2 + .12, w / 2 - .12, T.n(5, 0)): T.box(GALV, (x - .025, x + .025), (yc - .06, yc), (-.20, .74)); T.tube(GALV, [(x, yc - .03, .66), (x, yc - .12, .02), (x, yc - .12, -.13)], .016, 4, caps=(False, False)); T.tube(GALV, [(x, yc, .72), (x, yc + .95, .72)], .017, 5, caps=(False, False))
    for y in (.50, .95): T.tube(GALV, [(-w / 2 + .1, yc + y, .72), (w / 2 - .1, yc + y, .72)], .017, 5, keep=y > .9)
    for x in (2.22, 2.62)[:T.n(2, 0)]: T.tube(GALV, [(x, 0, -.32), (x, y0 + h - .2, -.32)], .017, 5)
    for y in np.arange(.35, y0 + h - .3, .33 if not T.far else 9): T.tube(GALV, [(2.22, y, -.32), (2.62, y, -.32)], .011, 3, caps=(False, False))
    for x in (-2.25, -.75, .75, 2.25): spot(T, x, y0 + h + .05, -.02, 1.05)
    T.far or T.box('grey', (-2.06, -1.74), (1.05, 1.55), (-.19, -.05), .006); T.hull((3.05, 1.6, .15), (0, y0 + 1.5, -.05)); [T.hull((.12, 1.2, .14), (x, 1.2, -.31)) for x in X]
@model('banner_fence', 'road', reach=.8)
def banner_fence(T):
    """A cloth tied to a fence of steel tube: hems, eyelets, cable ties, folds that run from the corners."""
    w, h, y0 = 3.0, .90, .12; n = T.n(7, 3)
    for x in (-1.5, 0, 1.5): T.tube(GALV, [(x, 0, -.035), (x, 1.08, -.035)], .021, n, keep=True, caps=(False, False)); T.box(GALV, (x - .16, x + .16), (0, .012), (-.075, .005), .002); T.box(GALV, (x - .03, x + .03), (0, .012), (-.42, .34), .002)
    for y in (1.08, .14): T.tube(GALV, [(-1.55, y, -.035), (1.55, y, -.035)], .021, n, keep=True)
    nx, ny = T.n(20, 4), T.n(5, 1); xs, ys = np.linspace(-1.44, 1.44, nx + 1), np.linspace(y0 + .06, y0 + h, ny + 1); A, B = np.meshgrid(xs, ys, indexing='ij'); u, v = (A + 1.44) / 2.88, (B - ys[0]) / (ys[-1] - ys[0]); tie = np.abs(((u * 6) % 1) - .5) * 2
    Zc = .016 + .022 * np.sin(math.pi * v) * (1 + .4 * np.sin(u * 9 + 1)) + .014 * np.cos(u * 6 * TAU) * (np.abs(v - .5) * 2) ** 2 + .010 * np.sin((u * 3.1 + v * .9) * TAU + 1) * np.sin(math.pi * v) + .007 * np.sin((u * 7.3 - v * 1.4) * TAU) * np.sin(math.pi * v); Bc = B - .016 * (1 - tie) * (v > .99) + .012 * (1 - tie) * (v < .01)
    P = np.stack([A, Bc, Zc], -1); T.sheet_raw('print', P, np.stack([u, 1 - v], -1), None, 80, flip=False); T.sheet_raw('things', P - vec(0, 0, .002), Reg('offwhite').full(.1 + .8 * u, .1 + .8 * v), None, 80, flip=True)
    if not T.far:
        T.area('print', (0, y0 + .03 + h / 2, .02), (0, 0, 1), 2.88, h - .06)
        for i in range(7):
            x = -1.44 + .03 + i * (2.82 / 6)
            for y, yy in ((y0 + h - .035, 1.08), (y0 + .095, .14)): z = .020; T.lathe('brass', [(.014, .0), (.005, .003)], 6, x, y, z + .010, axis='z'); T.tube('ink', [(x, y, z + .012), (x, yy + (.024 if yy > .5 else -.024), -.01), (x, yy, -.062)], .0028, 3, caps=(False, False))
    T.hull((1.5, .55, .04), (0, .55, -.03))
@model('board_small', 'road')
def board_small(T):
    """A painted board on two stakes, hammered in for the day."""
    w, h, y0 = 1.2, .8, .55
    with T.at(0, 0, 0, roll=.7, pitch=-1.0):
        for x in (-.42, .43): T.box('timber', (x - .024, x + .024), (-.15, y0 + h - .06), (-.062, -.014), .004, keep=True)
        T.box('timber', (-w / 2, w / 2), (y0, y0 + h), (-.014, -.001), 0, keep=True); T.sign('print', (-w / 2, y0, .0), (1, 0, 0), (0, 1, 0), w, h)
        for x in (-.42, .43):
            for y in (y0 + .12, y0 + h - .14): T.lathe('steel', [(.008, .0005), (.006, .003), (0, .0035)], 6, x, y, 0, axis='z')
    T.hull((.6, .68, .04), (0, .68, -.02))
