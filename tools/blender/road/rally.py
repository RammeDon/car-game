"""Group `rally`: what the organisers and the teams put up for a weekend."""
import math
import numpy as np
from kit import *
from vehicles import boxy, tilted, tyre_loose
from bodywork import wheel, plate, plan_uv, tri

def rope(T, a, b, key='offwhite', r=.004, depth=.0): T.tube(key, sag(a, b, depth, 5) if depth else [a, b], r, 3, caps=(False, False))
def peg(T, x, z, dx, dz):
    """A steel peg, driven in at a slant."""
    T.tube('steel', [(x - dx * .06, -.12, z - dz * .06), (x + dx * .04, .10, z + dz * .04)], .009, 5)
def cloth(T, P, U, thick=.004, both=True, key='tint', smooth=60, flip=False):
    """A cloth: seen from both sides."""
    T.sheet_raw(key, P, U, None, smooth, flip); n = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); n = unit(n) * (-1 if flip else 1); both and T.sheet_raw(key, P - n * thick, U, None, smooth, not flip)

def sandbag(T, x, z, yaw, w=.42, d=.24, h=.11, key='black'):
    """A filled bag that lies on the ground, slack in the middle."""
    t = np.linspace(0, TAU, 8); xs = (-1, -.84, -.3, .3, .84, 1); fat = (.25, .88, .96, .92, .86, .25)
    with T.at(x, 0, z, yaw=yaw): P = np.array([[(u * w / 2, h * .47 + h * .5 * f * math.sin(a) * (1.1 if math.sin(a) > 0 else .9) - (h * .06 if f < .5 else 0), d / 2 * (f if f > .5 else .7) * math.cos(a)) for a in t] for u, f in zip(xs, fat)]); R = Reg(key); T.sheet_raw('things', P, R.uv(P[..., 0] + 2 + x, np.abs(t / math.pi - 1)[None] * R.mh + 0 * P[..., 0]), None, 60)
@model('gazebo', 'rally', reach=2.2)
def gazebo(T):
    """A pop-up tent, 3 x 3 m: cloth that hangs a little between its ridges, a valance, scissor bars, plates and sandbags on the feet."""
    h, top, W = 2.12, 3.10, 1.5; R = Reg('cloth'); n, m = T.n(8, 1), T.n(5, 1)
    for k in range(4):
        with T.at(0, 0, 0, yaw=90 * k):
            u, v = np.linspace(-1, 1, n + 1), np.linspace(0, 1, m + 1); A, B = np.meshgrid(u, v, indexing='ij'); s = 1 - B; x = A * W * 1.02 * s; z = W * 1.02 * s + .012; y = h + (top - h) * B - (.075 * np.sin(math.pi * np.clip(B * .9 + .05, 0, 1)) * (1 - A ** 2) + .010 * np.sin(A * 9 + k) * s * (1 - A ** 2) if not T.far else 0); P = np.stack([x, y, z], -1); cloth(T, P, R.full((A * s + 1) / 2 * .96 + .02, B * .96 + .02))
            xs = np.linspace(-W * 1.02, W * 1.02, T.n(14, 1) + 1); wv = .018 * np.sin(xs * 7 + k * 2) if not T.far else 0 * xs; V = np.stack([np.stack([xs, np.full_like(xs, h + .004), np.full_like(xs, W * 1.02 + .012)], -1), np.stack([xs, h - .12 + 0 * xs, W * 1.02 + .016 + wv * .5], -1), np.stack([xs, h - .27 + .006 * np.cos(xs * 14), W * 1.02 + .014 + wv], -1)], 1)[:, ::-1]; V = V if not T.far else V[:, ::2]; q = V.shape[1]; cloth(T, V, R.full(np.repeat(((xs / W + 1.02) / 2.04)[:, None], q, 1), np.repeat(np.linspace(.02, .18, q)[None], len(xs), 0)))
            if not T.far:
                P = sag((-W, h, W), (0, top, 0), -.012, 4); T.tube('offwhite', P + vec(0, .006, 0), .008, 4, caps=(False, False)); y0, y1 = h - .10, h - .46; q = np.linspace(-W + .03, W - .03, 5)
                for i in range(4): a, b = q[i], q[i + 1]; T.tube('alu', [(a, y0 if i % 2 else y1, W - .035), (b, y1 if i % 2 else y0, W - .035)], .012, 4, caps=(False, False), flat=1.5); T.tube('alu', [(a, y1 if i % 2 else y0, W - .055), (b, y0 if i % 2 else y1, W - .055)], .012, 4, caps=(False, False), flat=1.5)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (W - .04), sz * (W - .04); T.box('alu', (x - .018, x + .018), (.95, h), (z - .018, z + .018), .003, skip='yY', keep=True); T.box('alu', (x - .013, x + .013), (.015, 1.0), (z - .013, z + .013), 0, skip='yY', keep=True); T.box('steel', (x - .055, x + .055), (0, .014), (z - .055, z + .055), 0)
            if T.far: continue
            T.box('dark', (x - .030, x + .030), (h - .13, h - .07), (z - .030, z + .030), .006); T.box('dark', (x - .030, x + .030), (h - .49, h - .43), (z - .030, z + .030), .006); T.box('dark', (x - .025, x + .025), (.93, .98), (z - .025, z + .025), .004); T.tube('dark', [(x, h - .02, z), (x * .5, h + .42, z * .5), (0, top - .05, 0)], .011, 5)
            yaw = math.degrees(math.atan2(-sx, -sz)); u, v = math.sin(math.radians(yaw)), math.cos(math.radians(yaw)); [sandbag(T, x + sg * v * .13 - u * .03, z - sg * u * .13 - v * .03, yaw + 90, .36, .20, .12) for sg in (-1, 1)]; T.tube('dark', [(x + v * .15, .11, z - u * .15), (x + v * .04, .17, z - u * .04), (x - v * .04, .17, z + u * .04), (x - v * .15, .11, z + u * .15)], .012, 4, flat=2)
            e = (sx * 2.25, 0, sz * 2.25); rope(T, (sx * W, h - .02, sz * W), e, 'offwhite'); peg(T, e[0], e[2], sx * .7, sz * .7)
    T.info['tints'] = ['b3261c', '1f4a86', 'e6e4dc', '23262a', 'e0a81a']; T.info['wall'] = dict(at=[0, 0, 1.5], width=3.0, height=2.0); [T.hull((.04, 1.0, .04), (sx * 1.46, 1.0, sz * 1.46)) for sx in (-1, 1) for sz in (-1, 1)]
@model('gazebo_side', 'rally', reach=1.0)
def gazebo_side(T):
    """One wall of the tent with a print outside: put it 1.5 m from the middle of the tent."""
    n, m = T.n(16, 1), T.n(7, 1); A, B = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1), indexing='ij'); x = (A - .5) * 2.94; y = .03 + B * 2.02; f = 1 - T.far; edge = np.sin(math.pi * A); z = f * (.020 * np.sin(A * 19 + B * 2) * (1 - B * .6) + .035 * edge * np.sin(math.pi * B) + .012 * np.sin(A * 41 + 2) * (1 - B) + .010 * np.sin((A * 3 + B * 5) * 3)); P = np.stack([x, y - f * .018 * edge * (B > .99) + f * .012 * np.sin(A * 19) * (B < .01), z + .012], -1)
    T.sheet_raw('print', P, np.stack([A, 1 - B], -1), None, 70); T.sheet_raw('tint', P - vec(0, 0, .004), Reg('cloth').full(.02 + .96 * A, .02 + .96 * B), None, 70, True); T.far or T.area('print', (0, 1.04, .03), (0, 0, 1), 2.94, 2.02); T.hull((1.48, 1.0, .04), (0, 1.0, 0))

@model('table', 'rally', reach=.9)
def table(T):
    """The time control: a folding table with a computer, a timing box, papers under a stone, a radio, coffee; a chair behind it. The people sit on the -z side."""
    X, Z, H = .91, .38, .74; T.box('offwhite', (-X, X), (H - .035, H), (-Z, Z), .010, keep=True)
    for sx in (-1, 1):
        T.tube('grey', [(sx * .62, H - .03, -Z + .06), (sx * .74, .02, -Z + .05), (sx * .74, .02, Z - .05), (sx * .62, H - .03, Z - .06)], .014, 5, keep=True); T.far or T.rod('grey', (sx * .70, .30, -Z + .055), (sx * .70, .30, Z - .055), .010, 5)
    if T.far: T.box('dark', (-.20, .16), (H, H + .24), (-.05, -.02), keep=True); T.box('yellow', (.40, .74), (H, H + .16), (-.12, .14), keep=True); T.hull((X, .37, Z), (0, .37, 0)); return
    for p in ((-.02, -.04, 8),):   # computer, its back to the road
        with T.at(p[0], H, p[1], yaw=180 + p[2]):
            T.box('dark', (-.17, .17), (0, .018), (-.115, .115), .004, faces=dict(Y='laptop'), keep=True)
            with T.at(0, .016, -.112, pitch=18): T.box('dark', (-.17, .17), (0, .222), (-.008, 0), .003); T.sign('things', (-.16, .008, .0012), (1, 0, 0), (0, 1, 0), .32, .20, 'listing')
    T.box('yellow', (.42, .76), (H, H + .15), (-.15, .10), .012); T.box('ink', (.445, .735), (H + .025, H + .125), (-.158, -.148), .002); T.box('ink', (.50, .68), (H + .15, H + .175), (-.05, .0), .006); [T.lathe('chrome', [(.010, .10), (.010, .112), (0, .113)], 6, .47 + i * .05, H + .05, 0, axis='z') for i in range(4)]
    T.tube('ink', [(.46, H + .05, .11), (.40, H + .01, .20), (.20, H + .008, .17), (.10, H + .01, .10)], .005, 4); T.tube('red', [(.56, H + .05, .11), (.60, H + .01, .22), (.62, H - .02, .40), (.62, .30, .44), (.55, .02, .60), (.30, .012, .9)], .006, 4)
    for i, (x, z, a, k) in enumerate(((-.60, -.08, 12, 'timecard'), (-.42, .06, -9, 'timecard'), (-.64, .16, 34, 'note'), (.24, -.20, 4, 'timecard'))):
        with T.at(x, H + .002 + i * .001, z, yaw=180 + a, pitch=0): T.quads('things', [(-.105, 0, .145), (.105, 0, .145), (.105, 0, -.145), (-.105, 0, -.145)], Reg(k).full([0, 1, 1, 0], [0, 0, 1, 1]))
    from signs import stone
    stone(T, (-.44, H + .022, .10), .036, 5); T.tube('blue', [(-.55, H + .008, -.16), (-.42, H + .008, -.13)], .005, 5)
    T.lathe('green', [(.045, H), (.047, H + .01), (.047, H + .20), (.036, H + .225), (.036, H + .235)], 12, -.80, 0, .14); T.lathe('chrome', [(.040, H + .235), (.040, H + .30), (.034, H + .31), (0, H + .312)], 12, -.80, 0, .14); [T.lathe('white', [(.032, H), (.038, H + .085), (.034, H + .085), (.030, H + .02), (0, H + .02)], 9, x, 0, z) for x, z in ((-.72, -.02), (.32, .05))]
    with T.at(.86, H, -.20, yaw=14): T.box('ink', (-.03, .03), (0, .13), (-.018, .018), .006); T.tube('ink', [(.018, .13, 0), (.018, .28, 0)], .005, 4); T.box('grey', (-.02, .02), (.02, .07), (-.020, -.018))
    with T.at(-.15, 0, -.86, yaw=6):   # folding chair
        for sx in (-1, 1): T.tube('dark', [(sx * .21, .02, .20), (sx * .21, .44, -.12), (sx * .21, .82, -.26)], .012, 5); T.tube('dark', [(sx * .19, .02, -.24), (sx * .19, .45, .17)], .012, 5)
        T.box('darkblue', (-.20, .20), (.435, .455), (-.17, .20), .008)
        with T.at(0, .62, -.20, pitch=-20): T.box('darkblue', (-.20, .20), (0, .19), (-.01, .01), .006)
        for z in (.20, -.24): T.rod('dark', (-.20, .04, z), (.20, .04, z), .009, 4)
    T.hull((X, .37, Z), (0, .37, 0))
def tripod(T, h, spread, key='dark', r=.016, legs=3, y0=.0, turn_=0):
    """Three legs with rubber feet and braces up to the height h."""
    for i in range(legs): a = math.radians(turn_ + i * 360 / legs); s, c = math.sin(a), math.cos(a); T.tube(key, [(s * .03, h, c * .03), (s * spread * .5, h * .5, c * spread * .5)], r * 1.25, 6, keep=True); T.tube(key, [(s * spread * .48, h * .52, c * spread * .48), (s * spread, .02, c * spread)], r, 6, keep=True); T.box('ink', (s * spread - .02, s * spread + .02), (0, .03), (c * spread - .02, c * spread + .02), .006); T.box('ink', (s * spread * .5 - .022, s * spread * .5 + .022), (h * .47, h * .55), (c * spread * .5 - .022, c * spread * .5 + .022), .005); T.far or T.tube('alu', [(s * spread * .42, h * .58, c * spread * .42), (0, h * .42, 0)], .007, 4)
    T.far or T.tube('alu', [(0, h * .38, 0), (0, h, 0)], .014, 6)
@model('clock', 'rally', reach=.9)
def clock(T):
    """The start clock: a hooded box on a tripod, its face (material `screen`) towards the driver, battery and cable on the ground."""
    tripod(T, 1.18, .48, 'yellow', turn_=60); T.box('steel', (-.06, .06), (1.16, 1.22), (-.05, .05), .01, keep=not T.far); W, H = .31, .21; y = 1.42
    T.box('dark', (-W, W), (y - H, y + H), (-.075, .060), .018, keep=True); T.sign('screen', (-W + .035, y - H + .06, .0625), (1, 0, 0), (0, 1, 0), 2 * W - .07, 2 * H - .10)
    if not T.far:
        T.box('ink', (-W + .02, W - .02), (y - H + .045, y + H - .025), (.058, .061), 0); T.box('dark', (-W - .012, W + .012), (y + H - .006, y + H + .012), (-.06, .20), .004)
        for sx in (-1, 1): T.prism('dark', [(.058, y - H * .2), (.200, y + H - .004), (.058, y + H)], -sx * (W + .010), -sx * (W + .002), 0, plane='zy')
        T.box('yellow', (-.13, .13), (y - H + .012, y - H + .040), (.056, .064), .002); T.lathe('ink', [(.022, .055), (.030, .060), (.026, .080), (0, .082)], 10, W - .05, y - H + .028, 0, axis='z'); T.tube('dark', [(-.12, y + H, -.03), (-.12, y + H + .06, -.03), (.12, y + H + .06, -.03), (.12, y + H, -.03)], .009, 5)
        for i in range(5): T.box('ink', (-.20, .20), (y - .12 + i * .05, y - .10 + i * .05), (-.079, -.073))
        boxy(T, 'grey', -.40, 0, -.34, .26, .20, .18, 18, .012, 'ink', True); T.tube('ink', [(-.05, y - H, -.06), (-.05, 1.0, -.10), (-.10, .5, -.12), (-.18, .06, -.22), (-.33, .12, -.30)], .006, 5); T.tube('red', [(-.30, .03, -.30), (.05, .012, -.45), (.35, .012, -.30), (.75, .012, -.35)], .005, 4)
    T.hull((.32, .22, .10), (0, y, 0)); T.hull((.30, .6, .30), (0, .6, 0))
@model('beam', 'rally', reach=.9)
def beam(T):
    """The light beam across the finish: a sensor on a low tripod, looking along +z."""
    tripod(T, .62, .32, 'dark', .012, turn_=60); T.box('yellow', (-.055, .055), (.64, .78), (-.10, .10), .012, keep=True); T.lathe('ink', [(.038, .095), (.042, .10), (.042, .16), (.036, .16), (.034, .115), (0, .11)], T.n(12, 4), 0, .72, 0, axis='z'); T.lathe(None, [(.012, .1005), (0, .103)], 6, .036, .665, 0, axis='z', mat='lamp', colour=(1, .06, .03), keep=not T.far); T.lamp((.036, .665, .105), (1, .06, .03), 'dot')
    if not T.far: T.box('dark', (-.058, .058), (.782, .790), (-.09, .16), .002); T.tube('ink', [(0, .66, -.10), (0, .58, -.16), (.02, .30, -.15), (.05, .03, -.20), (.30, .012, -.35)], .005, 4); T.box('ink', (-.03, .03), (.60, .645), (-.03, .03), .006); T.box('reflector', (-.04, .04), (.70, .74), (-.104, -.100), .001, skip='Z')
    T.hull((.25, .4, .25), (0, .4, 0))

@model('mast', 'rally', reach=1.6)
def mast(T):
    """A lighting tower for the service park: generator under a hood on a small trailer, outriggers, a telescopic mast with four lamps."""
    X, z0, z1 = .56, -.95, .80; T.box('steel', (-X, X), (.38, .46), (z0, z1), .006, keep=True); T.box('yellow', (-X + .02, X - .02), (.46, 1.28), (z0 + .05, z1 - .12), .035, keep=True, faces=dict(x='gen_side', X='gen_side', z='gen_side', Z='gen_side')); T.box('dark', (-X, X), (1.27, 1.32), (z0 + .03, z1 - .10), .012)
    if not T.far:
        for sx in (-1, 1):
            with T.at(sx * (X - .018), 0, 0, yaw=90 * sx): T.sign('things', (-.52 if sx > 0 else .16, .62, .003), (1, 0, 0), (0, 1, 0), .42, .42, 'vents'); T.sign('things', (.10 if sx > 0 else -.52, .62, .003), (1, 0, 0), (0, 1, 0), .50 if sx > 0 else .56, .40, 'gen_panel' if sx > 0 else 'vents')
        T.sign('things', (.24, .60, z0 + .046), (-1, 0, 0), (0, 1, 0), .48, .48, 'vents'); T.box('steel', (-.09, .09), (1.02, 1.05), (z1 - .125, z1 - .09), .004); T.tube('rust', [(.30, 1.30, -.60), (.30, 1.46, -.60), (.30, 1.50, -.68)], .030, 7, caps=(True, False)); T.lathe('ink', [(.05, 1.32), (.05, 1.345), (0, 1.35)], 9, -.28, 0, .30)
    for sx in (-1, 1):
        wheel(T, sx * (X + .10), -.14, .29, .17, 'w_van', .60, side=sx, n=16, dish=.02); o = [(.24, .42), (.18, .62), (.02, .66), (-.30, .66), (-.46, .62), (-.52, .42)]; P = np.array([[(x, y, z) for z, y in o] for x in sorted((sx * (X - .0), sx * (X + .22)))])
        if not T.far: q = tri(np.stack([P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]], 2).reshape(-1, 4, 3)); T.add('things', q, plan_uv('black', q), None, 50); q = q[:, ::-1] - vec(0, .01, 0); T.add('things', q, plan_uv('black', q), None, 50)
        T.box('dark', (sx * .40 - .10, sx * .40 + .10), (.36, .46), (z0 - .03, z0 + .01), .004, faces=dict(z='tail_box'))
        for z in (z0 + .12, z1 - .16): T.box(GALV_, (sx * X, sx * (X + .62)), (.385, .435), (z - .025, z + .025), .003, keep=z > 0) if not T.far else None; T.tube(GALV_, [(sx * (X + .60), .02, z), (sx * (X + .60), .72, z)], .022, 6, keep=True); T.box('steel', (sx * (X + .60) - .09, sx * (X + .60) + .09), (0, .02), (z - .09, z + .09), .003); T.far or T.tube('steel', [(sx * (X + .60), .72, z), (sx * (X + .60), .75, z), (sx * (X + .68), .75, z), (sx * (X + .68), .82, z)], .008, 4)
    T.tube('steel', [(-.42, .42, z1 - .05), (0, .42, z1 + .85)], .032, 4, keep=True); T.tube('steel', [(.42, .42, z1 - .05), (0, .42, z1 + .85)], .032, 4, keep=True); T.box('steel', (-.04, .04), (.38, .47), (z1 + .80, z1 + 1.06), .012); T.tube(GALV_, [(.12, .05, z1 + .62), (.12, .80, z1 + .62)], .022, 6); T.lathe('ink', [(0, -.03), (.08, -.03), (.09, 0), (.08, .03), (0, .03)], 10, .12, .09, z1 + .62, axis='x'); plate(T, 0, .42, z0 - .016, 'p_trailer', back=True)
    # The mast, four sections, a winch, cable in a spiral
    zm = z1 - .02
    for y0, y1, r in ((.46, 2.35, .048), (2.25, 4.10, .040), (4.00, 5.75, .033), (5.65, 7.00, .027)): T.box(GALV_, (-r, r), (y0, y1), (zm - r, zm + r), .004, skip='yY', keep=True); T.box('dark', (-r - .008, r + .008), (y1 - .05, y1 + .005), (zm - r - .008, zm + r + .008), .003)
    if not T.far:
        T.box('red', (-.08, .02), (1.42, 1.58), (zm + .05, zm + .16), .012); T.tube('chrome', [(.02, 1.50, zm + .10), (.10, 1.50, zm + .10), (.10, 1.34, zm + .10), (.17, 1.34, zm + .10)], .008, 4); a = np.linspace(0, TAU * 7, 57); T.tube('ink', np.c_[.095 * np.sin(a), np.linspace(1.7, 6.75, 57), zm - .0 + .095 * np.cos(a)], .009, 4, caps=(False, False))
        T.box('steel', (-.10, .10), (.95, 1.02), (zm - .10, zm + .055), .006)
    T.box(GALV_, (-.78, .78), (7.00, 7.06), (zm - .03, zm + .03), .005, keep=True)
    for x in (-.60, -.20, .20, .60):
        with T.at(x, 7.00, zm + .05, pitch=-28, yaw=-10 * x / .2 * -1):
            T.box('dark', (-.165, .165), (-.27, -.01), (-.06, .06), .015, keep=True); T.sign('lamp', (-.140, -.245, .0615), (1, 0, 0), (0, 1, 0), .28, .21, 'reflector', (1, .95, .86)); T.lamp((0, -.14, .07), (1, .95, .86), 'flood')
            if not T.far: T.box('dark', (-.175, .175), (-.28, .0), (.055, .062), .003); [T.box('dark', (-.14 + i * .056 - .004, -.14 + i * .056 + .004), (-.25, -.03), (-.095, -.055), skip='Z') for i in range(6)]; [T.box('steel', (s * .172, s * .182), (-.16, .03), (-.015, .015)) for s in (-1, 1)]; T.box('steel', (-.182, .182), (.02, .032), (-.015, .015))
    T.info['tints'] = []; T.hull((.70, .65, .95), (0, .66, -.05)); T.hull((.06, 2.9, .06), (0, 4.1, zm))
GALV_ = 'galv'

ARCH = dict(half=4.7, r=.56, top=5.0, slant=1.25)   # half the inner width, radius of the tube, inner height, how far the shoulders are cut
class Hoop:
    """The middle line of the inflated tube, by the length along it from the left foot: straight legs, slanted shoulders, a straight top."""
    def __init__(s):
        s.r = ARCH['r']; s.x = x = ARCH['half'] + s.r; y = ARCH['top'] + s.r; k = ARCH['slant']; s.c = rounded([(-x, 0), (-x, y - k), (-x + k, y), (x - k, y), (x, y - k), (x, 0)], [0, .9, .9, .9, .9, 0], 4); s.L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.c, axis=0), axis=1))]; s.end = s.L[-1]
    def at(s, l): return np.stack([np.interp(l, s.L, s.c[:, 0]), np.interp(l, s.L, s.c[:, 1])], -1)
    def on(s, l, a, r):
        """A point `r` from the middle line; `a` = 0 looks forward (+z), a quarter turn is the outside of the arch."""
        p = s.at(l); d = unit(s.at(min(l + .05, s.end)) - s.at(max(l - .05, 0))); return p[0] - d[1] * r * math.sin(a), p[1] + d[0] * r * math.sin(a), r * math.cos(a)
    def panel(s, T, l0, l1, half, back, long, round_):
        """Cloth for print laid on the tube, its uv running from 0 to 1, left to right and top to bottom as it is read. A cord runs along its edges."""
        l, a = np.linspace(l0, l1, long + 1), np.linspace(-half, half, round_ + 1) + (math.pi if back else 0); G = np.array([[s.on(u, v, s.r + .030) for v in a] for u in l]); c, n = G.reshape(-1, 3).mean(0), -1 if back else 1
        if np.ptp(G[..., 0]) > np.ptp(G[..., 1]): u, v = (G[..., 0] - c[0]) * n, np.broadcast_to(a - (math.pi if back else 0), G.shape[:2]) * -n   # lies: right is along the tube
        else: v, u = -G[..., 1], G[..., 0] * n; u = np.arcsin(np.clip((u - (u.min() + u.max()) / 2) / (s.r + .03), -1, 1))
        f = lambda q: (q - q.min()) / np.ptp(q); UV = np.stack([f(u), f(v)], -1); out = np.cross(G[1, 0] - G[0, 0], G[0, 1] - G[0, 0]) @ (G[0, 0] - np.r_[s.at(l0), 0]) > 0; T.sheet_raw('print', G, UV, None, 60, flip=not out)
        if not T.far: [T.tube('offwhite', [s.on(u, a[i], s.r + .025) for u in l], .012, 3, caps=(False, False)) for i in (0, -1)]; [T.tube('offwhite', [s.on(u, v, s.r + .025) for v in a], .012, 3, caps=(False, False)) for u in (l0, l1)]
        T.far or T.area('print', (c[0], c[1], n * (s.r + .03)), (0, 0, n), *((l1 - l0, 2 * half * (s.r + .03))[::1 if np.ptp(G[..., 0]) > np.ptp(G[..., 1]) else -1]))
@model('arch', 'rally', reach=2.5)
def arch(T):
    """An inflated arch over the road: a round tube that bulges between its seams, a long panel for print on the front and on the back, ropes, two blowers. Its feet and pegs reach half a metre into the ground, so that it can stand on a slope."""
    H = Hoop(); r, X = H.r, H.x; n = T.n(16, 6); seams = T.n(np.linspace(0, H.end, 16), H.L[[0, 1, 3, 5, 6, 8, 10, 11, 13, 15, 16, 18, 20, 21]]); deep = .45; st = [(0, .97, -deep)]
    for a, b in zip(seams, seams[1:]): st += [(a + (b - a) * f, k, 0) for f, k in (((0, .955), (.16, .998), (.5, 1.012), (.84, .998)) if not T.far else ((0, 1.0),))]
    st += [(H.end, .97, 0), (H.end, .97, -deep)]; ang = np.linspace(0, TAU, n + 1); P = np.array([[np.add(H.on(l, a, r * k), (0, dy, 0)) for a in ang] for l, k, dy in st]); wide = np.abs((np.array([l for l, _, _ in st]) / 2.8) % 2 - 1)
    if not T.far: P += (np.random.default_rng(8).normal(0, .004, (*P.shape[:2], 1)) * unit(P - np.array([[*H.at(l), 0] for l, _, _ in st])[:, None]))[:, :] * (np.arange(n + 1) < n)[None, :, None]; P[:, -1] = P[:, 0]
    T.sheet_raw('tint', P, Reg('cloth').full(.02 + .96 * np.repeat(wide[:, None], n + 1, 1), .02 + .96 * np.abs(ang / math.pi - 1)[None] + 0 * P[..., 0]), None, 50 if not T.far else 80); mid = H.end / 2; T.far or [T.sheet_raw('things', np.array([[H.on(l + d, a, r * .968) for a in ang] for d in (-.013, .013)]), np.tile(Reg('offwhite').full(.5, .5), (2, n + 1, 1)), None, 60) for l in seams[1:-1]]
    for back in (False, True): H.panel(T, mid - 3.3, mid + 3.3, .66 / (r + .03), back, T.n(8, 1), T.n(6, 4))   # 6.6 x 1.32 m
    for sx in (-1, 1):
        T.lathe('ink', [(r + .09, -deep), (r + .09, .025), (r - .02, .035)], T.n(16, 6), sx * X, 0, 0, keep=True)
        for sz in (-1, 1):
            for a, e in (((X, 4.05, r * .95), (X + 1.75, 0, 2.1)), ((X - 1.75, 5.95, r * .75), (X + .75, 0, 2.8))):
                a, e = np.array(a), np.array(e); e_ = e + (e - a) * .5 / a[1]; f = vec(sx, 1, sz); rope(T, a * f, e_ * f, r=.007)
                if not T.far: T.tube('steel', [((e[0] - .05) * sx, -.45, (e[2] - .05) * sz), ((e[0] + .04) * sx, .10, (e[2] + .04) * sz)], .010, 5); T.box('offwhite', (a[0] * sx - .05, a[0] * sx + .05), (a[1] - .06, a[1] + .06), (a[2] * sz - .03, a[2] * sz + .03), .004)
            if not T.far: sandbag(T, sx * X, sz * (r + .16), 0, .50)
        # The blower behind the leg, with its sleeve
        if T.far: T.box('ink', (sx * (X + .53), sx * (X + .98)), (0, .45), (-.95, -.55), keep=True); continue
        with T.at(sx * (X + .72), 0, -.92, yaw=sx * -28):
            T.lathe('ink', [(.0, -.14), (.20, -.14), (.235, -.11), (.235, .11), (.20, .14), (.0, .14)], 14, 0, .28, 0, axis='x'); T.box('ink', (-.13, .13), (.02, .30), (.0, .34), .012); T.lathe('steel', [(.15, .141), (.15, .150), (.13, .152), (.13, .143)], 12, 0, .28, 0, axis='x'); [T.box('steel', (.141, .148), (.28 + .13 * math.sin(a) - .012, .28 + .13 * math.sin(a) + .012), (-.13 * abs(math.cos(a)), .13 * abs(math.cos(a)))) for a in np.linspace(-1.2, 1.2, 6)]; T.box('yellow', (-.16, .16), (0, .03), (-.22, .22), .006); T.tube('orange', [(-.05, .10, -.22), (-.05, .02, -.35), (.2, .012, -.8), (.7, .012, -1.4)], .007, 4)
        T.tube('ink', [(sx * (X + .64), .20, -.66), (sx * (X + .52), .24, -.52), (sx * (X + .34), .26, -.34)], [.10, .13, .12], 9, caps=(False, False), flat=.95)
    T.info['tints'] = ['b3261c', 'e0a81a', '1f4a86', 'e6e4dc', '1f2226']; T.info['inner'] = dict(width=2 * ARCH['half'], height=ARCH['top']); [T.hull((r, 2.3, r), (sx * X, 2.3, 0)) for sx in (-1, 1)]
@model('arch_legs', 'rally', reach=1.0)
def arch_legs(T):
    """The prints on the legs of the arch, front and back: a thing of its own, to be put exactly where the arch stands, so that it can show another picture."""
    T.lone = True; H = Hoop(); [H.panel(T, a, b, .55 / (H.r + .03), back, T.n(4, 1), T.n(6, 3)) for a, b in ((.75, 3.50), (H.end - 3.50, H.end - .75)) for back in (False, True)]; T.hull((.1, .1, .1), (H.x, 2.1, 0))

@model('flagpole', 'rally', reach=1.0)
def flagpole(T):
    """A beach flag, 4 m: a rod that bends over at the top, a cross on the ground with a bag of water on it."""
    y = np.linspace(.12, 1, T.n(14, 5)); bend = lambda t: np.stack([.62 * np.clip((t - .55) / .45, 0, 1) ** 2.4, 4.02 * t - .28 * np.clip((t - .72) / .28, 0, 1) ** 2, 0 * t], -1); rod = bend(np.linspace(0, 1, T.n(15, 5))); T.tube('dark', rod + vec(0, .10, 0), np.linspace(.014, .005, len(rod)), 5, keep=True); T.tube('steel', [(0, .02, 0), (0, .46, 0)], .019, 6)
    for a in (45, 135): a = math.radians(a); T.tube('steel', [(-.36 * math.cos(a), .016, -.36 * math.sin(a)), (.36 * math.cos(a), .016, .36 * math.sin(a))], .018, 4, flat=.5, keep=a < 1)
    if not T.far: t = np.linspace(0, TAU, 11); g = np.linspace(0, TAU, 6); P = np.array([[((.23 + .075 * math.cos(b)) * math.sin(a), .055 + .045 * math.sin(b) + .006 * math.sin(a * 5), (.23 + .075 * math.cos(b)) * math.cos(a)) for b in g] for a in t]); T.sheet_raw('things', P, np.tile(Reg('darkblue').full(.5, .5), (*P.shape[:2], 1)), None, 60)
    n, m = T.n(16, 5), T.n(4, 1); s = np.linspace(.20, .985, n + 1); e = bend(s) + vec(0, .10, 0); w = .78 - .13 * ((s - .2) / .785) ** 4 - e[:, 0]; G = np.array([[p + vec(w_ * k, -.06 * k - (.16 * k if i < 2 else 0), .035 * math.sin(k * 5 + i * .35) * k) for k in np.linspace(0, 1, m + 1)] for i, (p, w_) in enumerate(zip(e, w))]).transpose(1, 0, 2); u, v = np.meshgrid(np.linspace(0, 1, m + 1), (s - s[0]) / (s[-1] - s[0]), indexing='ij'); UV = np.stack([u, 1 - v], -1); T.sheet_raw('flag', G, UV, None, 70); T.sheet_raw('flag', G - vec(0, 0, .003), UV, None, 70, True); T.far or T.area('flag', (.42, 2.5, 0), (0, 0, 1), .80, 3.15); T.hull((.05, 2.0, .05), (0, 2.0, 0))

@model('bale', 'rally', reach=1.0)
def bale(T):
    """A round bale in net, lying on its side, a little flat where it stands. Its axis runs along x."""
    r, w = .62, .61; n = T.n(26, 9); xs = T.n([-w, -w + .05, -w * .5, 0, w * .5, w - .05, w], [-w, w]); a = np.linspace(0, TAU, n + 1); rr = T.n([.93, .99, 1.005, 1.0, 1.005, .99, .93], [1, 1]); P = np.array([[(x, 0, 0) for x in xs] for _ in a], float); k = 1 + (.018 * wobble(np.stack([np.repeat(np.array(xs)[None] * 1.5, n + 1, 0), np.repeat(np.sin(a)[:, None], len(xs), 1) * 2, np.repeat(np.cos(a)[:, None], len(xs), 1) * 2], -1), 6, 1.3) if not T.far else 0); P[..., 1] = r * np.cos(a)[:, None] * np.array(rr)[None] * k; P[..., 2] = r * np.sin(a)[:, None] * np.array(rr)[None] * k; P[..., 1] = np.maximum(P[..., 1], -r * .955) + r * .955; T.sheet_raw('things', P, Reg('bale_side').full(np.repeat((a / TAU)[:, None], len(xs), 1), np.repeat(((np.array(xs) + w) / (2 * w))[None], n + 1, 0)), None, 45); E = Reg('bale_end'); c = r * .955
    for sg, i in ((-1, 0), (1, -1)):
        o = P[:, i]; rings = [o + (vec(sg * w, c, 0) - o) * f + vec(sg * b, 0, 0) for f, b in T.n(((0, 0), (.30, .012), (.70, .004), (1.0, -.012)), ((0, 0), (1, 0)))]; G = np.stack(rings, 1); T.sheet_raw('things', G, E.full(.5 + G[..., 2] * -sg / (2.05 * r), .5 + (G[..., 1] - c) / (2.05 * r)), None, 40, flip=sg < 0)
    if not T.far:
        q = np.random.default_rng(3)
        for _ in range(12): x, z = q.uniform(-.9, .9), q.choice([-1, 1]) * q.uniform(.45, .85); d = q.uniform(0, 3); T.tube('straw', [(x, .008, z), (x + math.cos(d) * .16, .012, z + math.sin(d) * .16)], .004, 3, caps=(False, False))
    T.info['tints'] = []; T.hull((w, r * .95, r * .8), (0, r * .95, 0))
@model('bale_small', 'rally', reach=.6)
def bale_small(T):
    """A small square bale, two strings cut into it, stalks that stick out."""
    X, Y, Z = .45, .36, .235; r = np.random.default_rng(5); xs = np.array(T.n([-X, -X + .025, -.31, -.225, -.20, -.175, -.06, .07, .175, .20, .225, .33, X - .025, X], [-X, X])); prof = np.array(T.n([(-Z + .025, 0), (-Z, .035), (-Z - .008, Y * .5), (-Z, Y - .045), (-Z + .05, Y), (Z - .05, Y), (Z, Y - .045), (Z + .008, Y * .5), (Z, .035), (Z - .025, 0)], [(-Z, 0), (-Z, Y), (Z, Y), (Z, 0)])); c = vec(0, Y / 2, 0)
    P = np.array([[(x, y, z) for z, y in prof] for x in xs])
    if not T.far:
        k = 1 - .060 * np.exp(-((np.abs(xs) - .20) / .020) ** 2) - .06 * (np.abs(xs) > X - .01); q = P * vec(1, 0, 0) + c; low = P[..., 1:2] < .01; P = np.where(low, P, q + (P - q) * k[:, None, None]) + (wobble(P * vec(1, 1, 1.3), 5, 5.0)[..., None] * unit(P - q) * .016 + r.normal(0, .004, P.shape)) * ~low; P[..., 1] = np.maximum(P[..., 1], 0)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]; b = np.abs((L / .40 + .1) % 2 - 1); R = Reg('straw_block'); T.sheet_raw('things', P, R.full(np.repeat(((xs + X) / (2 * X))[:, None], len(prof), 1), np.repeat(b[None], len(xs), 0)), None, 35, flip=True)
    for sg, i in ((-1, 0), (1, -1)):
        o = P[i]; m = vec(sg * (X + T.n(.012, 0)), Y / 2, 0); f = np.array([(m, o[j], o[(j + 1) % len(o)]) for j in range(len(o))]); f = f if np.cross(f[2, 1] - f[2, 0], f[2, 2] - f[2, 0])[0] * sg > 0 else f[:, ::-1]; T.add('things', f, R.uv(.03 + f[..., 2] + Z if sg > 0 else .40 + f[..., 2] + Z, .02 + f[..., 1]), None, 25)
    if not T.far:
        for i in (4, 9): q = vec(P[i, 0, 0], Y / 2, 0); T.tube('orange', q + (P[i, :] - q) * 1.018, .0045, 4, caps=(False, False))
        for _ in range(18): x, y, z = r.uniform(-X, X), r.uniform(.03, Y), r.choice([-1, 1]) * Z; T.tube('straw', [(x, y, z * .97), (x + r.normal(0, .06), y + r.normal(0, .04), z * 1.0 + math.copysign(r.uniform(.02, .06), z))], .0025, 3, caps=(False, False))
    T.hull((X, Y / 2, Z), (0, Y / 2, 0))
@model('tyre_stack', 'rally', reach=.9)
def tyre_stack(T):
    """Five worn tyres on top of each other, the second and the fourth painted (`tint`), as they stand at the inside of a corner."""
    r_ = np.random.default_rng(14); y = 0.0; K, W, C = Reg('tyre'), Reg('tyre_paint'), Reg('w_estate'); n = T.n(16, 8); a = np.linspace(0, TAU, n + 1)
    for i in range(5):
        R, w = .315 + r_.uniform(-.012, .012), .195 + r_.uniform(-.015, .012); h = w / 2; paint = i % 2 == 1; top = i == 4; q = R * .62; c = vec(r_.uniform(-.022, .022), y + h, r_.uniform(-.022, .022)); y += w - .006; ph = r_.uniform(0, 6)
        ring = lambda pr: np.array([[c + vec(math.sin(t) * d, z, math.cos(t) * d) for d, z in pr] for t in a]); mirror = np.abs(np.arange(n + 1) / (n / 2) % 2 - 1)[:, None]   # the painted strip shows one metre: there and back
        def lay(pr, tread):
            P = ring(pr); m = len(pr); mat = 'tint' if paint else 'things'
            if paint: v = np.linspace(.02, .60, m) if tread else np.linspace(.66, .98, m); U = W.full(mirror.repeat(m, 1), np.repeat(v[None], n + 1, 0))
            elif tread: U = K.uv(np.repeat((a * R)[:, None] + ph, m, 1), np.repeat(np.linspace(0, K.mh, m)[None], n + 1, 0))
            else: d = np.linspace(.70, .98, m)[None]; U = C.full(.5 + np.sin(a)[:, None] * d * .5, .5 - np.cos(a)[:, None] * d * .5)
            T.sheet_raw(mat, P, U, None, 50, flip=True)
        if T.far: lay([(R, h), (R, -h)], True); top and lay([(q, h * .8), (R, h)], False); continue
        lay([(R * .985, h * .80), (R, h * .55), (R, -h * .55), (R * .985, -h * .80)], True); lay([(q, h * .55), (q + .035, h * .97), (R * .93, h), (R * .985, h * .80)][0 if top else 1:], False); lay([(R * .985, -h * .80), (R * .93, -h)], False)
        if top: P = ring([(q, h * .55), (q * .99, -h * .6), (0, -h * .6)]); T.sheet_raw('things', P, plan_uv('under', P.reshape(-1, 1, 3).repeat(3, 1)).reshape(-1, 3, 2)[:, 0].reshape(*P.shape[:2], 2), None, 50)
    T.far and T.lathe('under', [(.20, y - .02), (0, y - .03)], 8, keep=True); T.info['tints'] = ['e6e4dc', 'b3261c', 'e0a81a']; T.hull((.30, y / 2, .30), (0, y / 2, 0))
@model('extinguisher', 'rally', reach=.6)
def extinguisher(T):
    """A powder extinguisher of 6 kg on its stand."""
    n = T.n(12, 6); r = .080; T.lathe('red', T.n([(.070, .035), (r, .05), (r, .40), (.072, .445), (.045, .475), (.022, .485), (.022, .50)], [(r, .03), (r, .40), (.02, .49)]), n, keep=True); T.lathe('ink', [(.082, .02), (.086, .025), (.086, .060), (.080, .065)], n); R = Reg('ext_label')
    a = np.linspace(-.85, .85, T.n(7, 2)); P = np.array([[(math.sin(t) * (r + .0012), y, math.cos(t) * (r + .0012)) for y in (.17, .37)] for t in a]); T.sheet_raw('things', P, R.full(np.repeat(np.linspace(0, 1, len(a))[:, None], 2, 1), np.array([[0, 1.]]) + 0 * P[..., 0]), None, 60); T.box('ink', (-.018, .018), (.495, .535), (-.022, .022), .005, keep=True)
    if not T.far:
        T.box('chrome', (-.012, .012), (.535, .547), (-.05, .085), .002)
        with T.at(0, .555, -.02, pitch=16): T.box('chrome', (-.011, .011), (0, .010), (-.02, .115), .002)
        T.lathe('brass', [(.017, .020), (.017, .032), (0, .033)], 9, 0, .515, 0, axis='z'); T.lathe('white', [(.014, .0325), (0, .034)], 9, 0, .515, 0, axis='z'); T.tube('ink', curve([(-.02, .515, 0), (-.075, .52, .02), (-.108, .42, .035), (-.104, .22, .03), (-.098, .12, .03)], 9), .0105, 5); T.lathe('ink', [(.011, .05), (.016, .12)], 7, -.098, 0, .03); T.box('ink', (-.10, .0), (.24, .255), (.02, .035)); T.tube('yellow', [(.010, .55, .05), (.032, .55, .05), (.032, .535, .05), (.014, .535, .05)], .0028, 4)
        T.tube('steel', [(-.10, .010, .10), (-.10, .010, -.11), (-.10, .62, -.115), (.10, .62, -.115), (.10, .010, -.11), (.10, .010, .10)], .008, 5); T.box('steel', (-.10, .10), (.30, .325), (-.118, -.112)); T.box('red', (-.10, .10), (.62, .80), (-.120, -.114), .002, faces=dict(Z='ext_label'))
    T.hull((.09, .28, .09), (0, .28, 0))
@model('crates', 'rally', reach=1.0)
def crates(T):
    """What stands beside a service tent: tool crates, a jerry can, a spare wheel, a jack handle, a rag."""
    def stack(x, z, y, yaw, key='crate_side', w=.60, h=.32, d=.40):
        with T.at(x, y, z, yaw=yaw): T.box('grey', (-w / 2, w / 2), (0, h), (-d / 2, d / 2), .012, faces={k: key for k in 'xXzZ'}, keep=True, skip='y' if T.far else ''); T.far or T.box('grey', (-w / 2 - .012, w / 2 + .012), (h - .035, h - .012), (-d / 2 - .012, d / 2 + .012), .004)
    stack(-.42, 0, 0, 4); stack(-.44, .01, .325, -3); boxy(T, 'red', -.40, .65, .02, .52, .24, .26, 6, .018, 'ink', not T.far)
    if not T.far:
        for x in (-.55, -.27): T.box('chrome', (x - .02, x + .02), (.79, .85), (.142, .158), .004)
    boxy(T, 'dark', .30, 0, -.06, .62, .26, .42, -7, .02, 'yellow'); T.far or [T.box('steel', (x - .025, x + .025), (.17, .24), (.150, .172), .004) for x in (.12, .44)]
    with T.at(.98, 0, .02, yaw=20):   # jerry can
        o = rounded([(-.165, 0), (.165, 0), (.165, .40), (.10, .455), (-.12, .455), (-.165, .42)], .03, T.n(2, 1)); T.prism('green', o, -.075, .075, .018)
        if not T.far:
            for s in (-1, 1): T.tube('green', [(-.10, .08, s * .078), (.10, .36, s * .078)], .012, 4, flat=.5); T.tube('green', [(.10, .08, s * .078), (-.10, .36, s * .078)], .012, 4, flat=.5)
            for z in (-.045, 0, .045): T.tube('green', [(-.10, .45, z), (-.085, .495, z), (.055, .495, z), (.07, .45, z)], .010, 5)
            T.lathe('green', [(.028, .43), (.028, .485), (.034, .487), (.034, .51), (0, .512)], 9, .125, 0, 0)
    with T.at(.32, .35, -.05, pitch=90): wheel_flat(T, .315, .20)
    if not T.far:
        T.tube('steel', [(.66, .02, .36), (1.22, .02, .46)], .014, 6); T.lathe('ink', [(.05, 0), (.05, .14), (.035, .16), (.02, .165), (.02, .19), (0, .19)], 10, -.02, 0, .36); T.lathe('yellow', [(.034, 0), (.034, .17), (.022, .185), (.012, .21), (0, .21)], 9, .10, 0, .40)
    T.hull((.32, .45, .22), (-.42, .45, 0)); T.hull((.33, .25, .24), (.31, .25, -.05)); T.hull((.17, .24, .10), (.98, .24, .02))
def wheel_flat(T, r, w):
    """A wheel that lies on its back: the outer side looks along +z of the place it is put."""
    n = T.n(20, 8); q = r * .66; h = w / 2; a = np.linspace(0, TAU, n + 1); R, K = Reg('w_suv'), Reg('tyre'); prof = T.n([(q, h * .72), (q + .035, h), (r - .02, h * .97), (r, h * .7)], [(0, h * .9), (r, h * .9)]); P = np.array([[(math.sin(t) * d, math.cos(t) * d, z) for d, z in prof] for t in a]); f = lambda P: R.full(.5 + P[..., 0] / (2 * r) * .985, .5 + P[..., 1] / (2 * r) * .985); T.sheet_raw('things', P, f(P), None, 50); P = np.array([[(math.sin(t) * d, math.cos(t) * d, z) for d, z in ((r, h * .7), (r, -h * .7), (r - .03, -h))] for t in a]); T.sheet_raw('things', P, K.uv(np.repeat((a * r)[:, None], 3, 1), np.array([[0, K.mh, K.mh]]) + 0 * P[..., 0]), None, 50)
    if not T.far: F = np.array([[(math.sin(t) * d, math.cos(t) * d, z) for d, z in ((q, h * .72), (q * .9, h * .4), (q * .3, h * .55), (0, h * .56))] for t in a]); T.sheet_raw('things', F, f(F), None, 50, flip=True)
