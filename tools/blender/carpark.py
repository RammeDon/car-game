"""
The underground car park of the home screen. Models it, computes its light with Cycles and writes public/assets/garage.

    python tools/assets/graffiti.py                               the spray paint
    python tools/blender/carpark.py model                         the model, its stains, the floor
    python tools/blender/carpark.py look out.png title,home 32    pictures from the places of the game's camera, to judge the design
    python tools/blender/carpark.py bake hall_tube 64             each light on its own: hall|props|dense|floor|sky _ tube|flick|city|neon|under|warm,
                                                                  and color_props
    python tools/assets/garage.py                                 puts it all together for the game

Six groups of lamps are computed apart, each only as brightness: the game gives them their colours, so the neon can follow the car, one
tube can flicker and each can be dimmed. Three groups share the channels of one map.
Axes as in the game: x to the car's left, y up, z forward. The car stands at the origin with its nose towards +z.
"""
import bpy, glob, json, math, os, random, re, sys
import numpy as np
from mathutils import Euler, Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, ROOT + '/tools/assets')
MODEL, TEX, OUT, C = ROOT + '/.cache/src/model/', ROOT + '/.cache/src/tex/', ROOT + '/public/assets/garage/', ROOT + '/.cache/garage/'
R = random.Random(5)
G = lambda x, y, z: Vector((x, -z, y))   # game to Blender

# The room. West and east wall, north wall, the stair core in the south-west, the ramp up to the street in the south
XW, XE, ZN, H = -11.3, 11.3, 10.5, 2.93
CORE_X, CORE_Z = -1.2, -7.0
ZS, RX1, RZ0, RZ1, RH = -16.5, 4.6, -13.5, -26.5, 2.35
BEAMS, BH, BW = [10.2, 3.5, -3.5, -10.5], .31, .36
PILLARS = [(-6.1, 3.5), (-6.1, -3.5), (6.1, 3.5), (6.1, -3.5), (6.1, -10.5), (2.35, -10.5)]; PS = .60

GROUPS = ('tube', 'flick', 'city', 'neon', 'under', 'warm')
TINT = dict(tube=(.80, 1.0, .90), flick=(.80, 1.0, .90), city=(.40, .42, 1.0), neon=(.028, .328, 1.0), under=(.028, .328, 1.0), warm=(1.0, .46, .13))


# ---- Walls, ceiling, pillars, beams: flat rectangles that share tiled concrete and one light map ----
class Hall:
    def __init__(s): s.q = []
    def quad(s, o, u, v, layer=0, art=(), holes=(), density=1.0, tone=1.0):
        """Rectangle from corner o along u and v, facing u x v. `art`: (name, a, b, w, h) a picture with its lower left corner a, b metres along u and v. `holes`: (a, b, w, h)."""
        o, u, v = (np.array(k, 'f8') for k in (o, u, v)); lu, lv = np.hypot.reduce(u), np.hypot.reduce(v); A = sorted({0, lu} | {round(min(max(k, 0), lu), 5) for a in list(art) + [('', *h) for h in holes] for k in (a[1], a[1] + a[3])}); B = sorted({0, lv} | {round(min(max(k, 0), lv), 5) for a in list(art) + [('', *h) for h in holes] for k in (a[2], a[2] + a[4])})
        s.q.append(dict(o=o, u=u / lu, v=v / lv, lu=lu, lv=lv, A=A, B=B, art=list(art), holes=list(holes), layer=layer, d=density, tone=tone))
    def box(s, x0, x1, y0, y1, z0, z1, sides='wensbt', layer=0, density=1.0, art={}):
        """The outside of a block. Sides: w -x, e +x, n +z, s -z, b below, t top."""
        dx, dy, dz = x1 - x0, y1 - y0, z1 - z0; f = {'w': ((x0, y0, z0), (0, 0, dz), (0, dy, 0)), 'e': ((x1, y0, z1), (0, 0, -dz), (0, dy, 0)), 'n': ((x0, y0, z1), (dx, 0, 0), (0, dy, 0)), 's': ((x1, y0, z0), (-dx, 0, 0), (0, dy, 0)), 'b': ((x0, y0, z0), (dx, 0, 0), (0, 0, dz)), 't': ((x0, y1, z1), (dx, 0, 0), (0, 0, -dz))}
        for k in sides: s.quad(*f[k], layer=layer, density=density, art=art.get(k, ()))
    def pack(s, side, ppm):
        """Lay all rectangles into one map. Returns the height used."""
        for q in s.q: w, h = q['lu'] * ppm * q['d'], q['lv'] * ppm * q['d']; q['flip'] = h > w; q['w'], q['h'] = (max(2, round(h)), max(2, round(w))) if q['flip'] else (max(2, round(w)), max(2, round(h)))
        import garage; at, top = garage.skyline([(q['w'] + 3, q['h'] + 3) for q in s.q], side)
        for q, (x, y) in zip(s.q, at): q['at'] = (x + 1, y + 1)
        return top + 1
    def mesh(s, side, height, atlas):
        """Points, faces and what each corner carries: light map, picture, which way it faces and which concrete."""
        V, F, L, P, K = [], [], [], [], []
        for q in s.q:
            w, h = q['w'], q['h']; axis = int(np.argmax(np.abs(np.cross(q['u'], q['v']))))
            for i in range(len(q['A']) - 1):
                for j in range(len(q['B']) - 1):
                    a0, a1, b0, b1 = q['A'][i], q['A'][i + 1], q['B'][j], q['B'][j + 1]; ma, mb = (a0 + a1) / 2, (b0 + b1) / 2
                    if any(x < ma < x + ww and y < mb < y + hh for x, y, ww, hh in q['holes']): continue
                    pic = next((p for p in q['art'] if p[1] < ma < p[1] + p[3] and p[2] < mb < p[2] + p[4]), None); n = len(V); F.append((n, n + 1, n + 2, n + 3))
                    for a, b in ((a0, b0), (a1, b0), (a1, b1), (a0, b1)):
                        V.append(q['o'] + q['u'] * a + q['v'] * b); fa, fb = a / q['lu'], b / q['lv']
                        if q['flip']: fa, fb = fb, fa
                        L.append(((q['at'][0] + .5 + fa * (w - 1)) / side, (q['at'][1] + .5 + fb * (h - 1)) / height)); K.append((axis, q['layer']))
                        if pic: r = atlas[pic[0]]; P.append((r[0] + (a - pic[1]) / pic[3] * r[2], r[1] + (b - pic[2]) / pic[4] * r[3]))
                        else: P.append((0, 0))
        return np.array(V), F, np.array(L), np.array(P), np.array(K)


# ---- Everything with one plain colour: pipes, bars, cables, tyres. Its light is kept at the points ----
class Soup:
    def __init__(s): s.v, s.f, s.c, s.n = [], [], [], 0
    def add(s, v, f, c): v = np.asarray(v, 'f8'); s.v.append(v); s.f += [tuple(i + s.n for i in q) for q in f]; s.c.append(np.tile(np.asarray(c, 'f4'), (len(v), 1)) if np.ndim(c) == 1 else c); s.n += len(v)
    def rod(s, a, b, r, c, sides=8, step=.45, ends=False):
        a, b = np.array(a, 'f8'), np.array(b, 'f8'); d = b - a; L = np.hypot.reduce(d); d /= L; t = np.array([0, 1, 0]) if abs(d[1]) < .9 else np.array([1, 0, 0]); u = np.cross(d, t); u /= np.hypot.reduce(u); w = np.cross(d, u); n = max(1, math.ceil(L / step)); k = np.arange(sides) / sides * 2 * np.pi; ring = np.cos(k)[:, None] * u + np.sin(k)[:, None] * w
        v = np.concatenate([a + d * L * i / n + ring * r for i in range(n + 1)]); f = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(n) for j in range(sides)]
        if np.dot(np.cross(v[f[0][1]] - v[f[0][0]], v[f[0][3]] - v[f[0][0]]), ring[0]) < 0: f = [q[::-1] for q in f]
        s.add(v, f, c)
        if ends:
            for p, sg in ((a, -1), (b, 1)): q = p + ring * r; o = list(range(sides)); s.add(q, [tuple(o if np.dot(np.cross(q[1] - q[0], q[2] - q[1]), d * sg) > 0 else o[::-1])], c)
    def box(s, x, y, z, sx, sy, sz, c, turn=0, step=.6, skip=''):
        """Centre and size; turned about the upright axis."""
        M = np.array([[math.cos(turn), 0, math.sin(turn)], [0, 1, 0], [-math.sin(turn), 0, math.cos(turn)]]); h = np.array([sx, sy, sz]) / 2
        for name, n, u, v in (('e', 0, 2, 1), ('w', 0, 2, 1), ('t', 1, 0, 2), ('b', 1, 0, 2), ('n', 2, 0, 1), ('s', 2, 0, 1)):
            if name in skip: continue
            sg = 1 if name in 'etn' else -1; nu, nv = max(1, math.ceil(2 * h[u] / step)), max(1, math.ceil(2 * h[v] / step)); P = np.zeros(((nu + 1) * (nv + 1), 3)); i, j = np.meshgrid(np.arange(nu + 1), np.arange(nv + 1), indexing='ij'); P[:, u] = (i.ravel() / nu * 2 - 1) * h[u]; P[:, v] = (j.ravel() / nv * 2 - 1) * h[v]; P[:, n] = sg * h[n]
            f = [(a * (nv + 1) + b, (a + 1) * (nv + 1) + b, (a + 1) * (nv + 1) + b + 1, a * (nv + 1) + b + 1) for a in range(nu) for b in range(nv)]; q = P[list(f[0])]
            if np.cross(q[1] - q[0], q[2] - q[1])[n] * sg < 0: f = [t[::-1] for t in f]
            s.add(P @ M.T + np.array([x, y, z]), f, c)
    def object(s, o, c):
        """Take over a Blender object, one colour."""
        m = np.array(o.matrix_world); co = np.empty(len(o.data.vertices) * 3, 'f'); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]; s.add(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1), [tuple(p.vertices) for p in o.data.polygons], c)


# ---- Things that shine ----
class Lamps:
    """Rods and rectangles of light, each in one of the six groups. `line`s also get a halo in the air."""
    def __init__(s): s.soup, s.of, s.lines = Soup(), [], []
    def rod(s, group, a, b, r, power, halo=.0, core=None): n = len(s.soup.f); s.soup.rod(a, b, r, np.array(core or (1, 1, 1), 'f4') * power, 8, .5, True); s.of += [group] * (len(s.soup.f) - n); halo and s.lines.append((group, a, b, halo, power))
    def box(s, group, x, y, z, sx, sy, sz, power, turn=0, core=None): n = len(s.soup.f); s.soup.box(x, y, z, sx, sy, sz, np.array(core or (1, 1, 1), 'f4') * power, turn, 9); s.of += [group] * (len(s.soup.f) - n)


GREY, DARK, STEEL, RED, OCHRE, RUBBER, ZINC, WHITE = (.17, .175, .18), (.022, .022, .024), (.11, .115, .12), (.26, .022, .018), (.36, .22, .035), (.017, .017, .018), (.27, .28, .285), (.52, .52, .50)


def room(h):
    """Concrete: slab, beams, pillars, walls, the ramp, the store behind the roller door."""
    up = lambda k: (0, k, 0); D = .75
    h.quad((XW, H, CORE_Z), (XE - XW, 0, 0), (0, 0, ZN - CORE_Z), 1, density=.9); h.quad((CORE_X, H, RZ0), (XE - CORE_X, 0, 0), (0, 0, CORE_Z - RZ0), 1, density=.8); h.quad((RX1, H, ZS), (XE - RX1, 0, 0), (0, 0, RZ0 - ZS), 1, density=.5)
    # Walls, each seen from inside: u to the right, v up
    h.quad((XW, 0, ZN), (0, 0, CORE_Z - ZN), up(H), art=[('tags', 2.2, .28, 4.0, 2.1), ('under', 9.0, .30, 4.7, 1.9)])
    h.quad((XW, 0, CORE_Z), (CORE_X - XW, 0, 0), up(H), art=[('grus', 3.0, .03, 6.6, 2.62)], density=1.25)
    h.quad((CORE_X, 0, CORE_Z), (0, 0, RZ0 - CORE_Z), up(H)); h.quad((CORE_X, 0, RZ0), (0, 0, RZ1 - 1.5 - RZ0), up(5.4), density=.6)
    h.quad((XE, 0, ZS), (0, 0, ZN - ZS), up(H), art=[('aska', 6.6, .22, 5.0, 2.2)], holes=[(DOOR[0] - ZS, 0, DOOR[1] - DOOR[0], DOOR[2])]); h.quad((RX1 + .25, 0, ZS), (XE - RX1 - .25, 0, 0), up(H), density=.6)
    h.quad((XE, 0, ZN), (XW - XE, 0, 0), up(H), art=[('kvall', 8.0, .30, 4.4, 2.0), ('nord', 13.4, .10, 6.8, 2.4)])
    h.quad((RX1, 0, RZ1 - 1.5), (0, 0, RZ0 - RZ1 + 1.5), up(5.4), density=.6); h.quad((RX1 + .25, 0, RZ0), (0, 0, ZS - RZ0), up(H), density=.6); h.quad((RX1, 0, RZ0), (.25, 0, 0), up(H), density=.6)
    h.quad((CORE_X, 0, RZ0), (RX1 - CORE_X, 0, 0), (0, RH, RZ1 - RZ0), 2, density=.9); h.quad((CORE_X, RH, RZ1), (RX1 - CORE_X, 0, 0), (0, 0, -5), 2, density=.3)
    # Beams and pillars
    for z in BEAMS: x0 = CORE_X if z < CORE_Z else XW; h.box(x0, XE, H - BH, H, z - BW / 2, z + BW / 2, 'nsb', 1)
    h.box(CORE_X, XE, H - BH, H, RZ0, RZ0 + .28, 'nb', 1); h.box(-6.1 - .17, -6.1 + .17, H - .20, H, CORE_Z, ZN, 'web', 1, D); h.box(6.1 - .17, 6.1 + .17, H - .20, H, ZS, ZN, 'web', 1, D)
    for i, (x, z) in enumerate(PILLARS):
        a = lambda n: [(n, 0, 0, PS, 2.60)]; names = (('p0', 'p6', 'p0', 'p6'), ('p6', 'p17', 'p6', 'p0'), ('p30', 'p0', 'p30', 'p17'), ('p17', 'p30', 'p6', 'p30'), ('p0', 'p6', 'p30', 'p0'), ('p30', 'p17', 'p30', 'p17'))[i]; h.box(x - PS / 2, x + PS / 2, 0, H, z - PS / 2, z + PS / 2, 'wens', 0, 1.2, {'n': a(names[0]), 'e': a(names[1]), 's': a(names[2]), 'w': a(names[3])})
    for z in (8.73, 6.4, 4.07, 1.73, -.6, -2.93): h.box(-10.75, -10.60, 0, .11, z - .85, z + .85, 'enst', 1, .6)
    for z in (8.73, 6.4, 4.07, 1.73, -5.6, -7.93): h.box(10.60, 10.75, 0, .11, z - .85, z + .85, 'wnst', 1, .6)
    # The store behind the roller door
    z0, z1, x1 = DOOR[0] - .5, DOOR[1] + .5, XE + 2.6; h.quad((x1, 0, z0), (0, 0, z1 - z0), up(2.7), density=.6); h.quad((XE, 0, z0), (x1 - XE, 0, 0), up(2.7), density=.6); h.quad((x1, 0, z1), (XE - x1, 0, 0), up(2.7), density=.6); h.quad((XE, 2.7, z0), (x1 - XE, 0, 0), (0, 0, z1 - z0), 1, density=.4); h.quad((XE, .002, z1), (x1 - XE, 0, 0), (0, 0, z0 - z1), 2, density=.8)
    for a, b in ((z0, DOOR[0]), (DOOR[1], z1)): h.quad((XE + .02, 0, b), (0, 0, a - b), up(2.7), density=.4)


DOOR = (-4.4, -1.2, 2.42)   # the opening in the east wall: from, to, height
def tube(s, l, x, z, across, group, L=1.5, y=H, power=44):
    """A batten with two tubes. `group` None: dead."""
    sx, sz = (L + .06, .17) if across else (.17, L + .06); s.box(x, y - .035, z, sx, .07, sz, (.40, .41, .40)); w = L / 2 - .02
    for q in (-.045, .045):
        a, b = ((x - w, y - .088, z + q), (x + w, y - .088, z + q)) if across else ((x + q, y - .088, z - w), (x + q, y - .088, z + w))
        if group: l.rod(group, a, b, .013, power)
        else: s.rod(a, b, .013, (.33, .34, .33), 6, 2)
    for e in (-1, 1): s.box(x + (e * L / 2 if across else 0), y - .085, z + (0 if across else e * L / 2), .03 if across else .13, .05, .13 if across else .03, (.35, .36, .35))
    if group: l.lines.append((group, *(((x - w, y - .088, z), (x + w, y - .088, z)) if across else ((x, y - .088, z - w), (x, y - .088, z + w))), .30, power * .055))


def neon(s, l, pts, r=.0085, power=30, off=(0, 0, 0)):
    """A bent glass tube on small clips."""
    for a, b in zip(pts[:-1], pts[1:]):
        l.rod('neon', a, b, r, power, .26); d = np.array(b) - np.array(a); L = np.hypot.reduce(d)
        for t in np.arange(.4, L, 1.35): p = np.array(a) + d * t / L; s.box(*(p + np.array(off) * .5), *(.022 + np.abs(off)), DARK)


def fittings(s, l):
    """Pipes, ducts, cables, lamps, doors, bars: all that hangs on concrete."""
    # Light: some tubes work, most do not
    for x, z, g in ((2.3, 1.55, 'tube'), (2.3, -1.45, 'tube'), (-2.3, 1.55, 'tube'), (-2.3, -1.45, 'tube'), (2.3, 6.3, 'tube'), (-2.3, 6.3, None), (2.3, 8.7, None), (-2.3, 8.7, 'tube'), (1.0, -5.6, None), (1.0, -8.9, 'flick'), (4.5, -8.2, None), (3.4, -12.2, None), (8.8, 1.4, None), (8.8, -7.4, 'tube'), (8.8, 7.0, None), (-8.6, 5.4, None), (-8.6, -.2, 'tube')): tube(s, l, x, z, False, g)
    tube(s, l, 8.8, -12.4, False, 'tube', power=16)
    for x, g in ((-7.6, None), (-5.15, 'tube'), (-3.0, 'tube')): tube(s, l, x, -5.55, True, g)
    neon(s, l, [(-5.75, H - BH - .035, -3.5 + .12), (5.75, H - BH - .035, -3.5 + .12)], off=(0, .03, 0)); neon(s, l, [(-5.75, H - BH - .035, 3.5 - .12), (5.75, H - BH - .035, 3.5 - .12)], off=(0, .03, 0)); neon(s, l, [(XW + .06, 1.55, ZN - .5), (XW + .06, 1.55, 9.0), (XW + .06, 2.42, 8.55), (XW + .06, 2.42, -3.75), (XW + .06, 1.10, -4.45), (XW + .06, 1.10, CORE_Z + .3)], off=(-.05, 0, 0)); neon(s, l, [(CORE_X + .05, .25, CORE_Z + .05), (CORE_X + .05, 2.62, CORE_Z + .05)], off=(-.03, 0, -.03)); neon(s, l, [(XE - .06, .9, .1), (XE - .06, 2.48, .1), (XE - .06, 2.48, 7.9)], off=(.05, 0, 0))
    # Under the car: seen only on the floor
    for a, b in (((.70, .15, -1.0), (.70, .15, 1.0)), ((-.70, .15, -1.0), (-.70, .15, 1.0)), ((-.50, .16, 1.72), (.50, .16, 1.72)), ((-.50, .16, -1.72), (.50, .16, -1.72))): l.rod('under', a, b, .012, 34)
    # Sprinklers: a red main and branches with heads
    s.rod((-3.95, 2.545, -6.95), (-3.95, 2.545, ZN), .045, RED, 10); [s.rod((-3.95, 2.545, z - .06), (-3.95, 2.545, z + .06), .056, RED, 10, 1, True) for z in np.arange(-4.6, 10, 2.9)]
    for z in (-5.0, -1.0, 2.0, 5.6, 9.0):
        s.rod((-10.6, 2.60, z), (10.6, 2.60, z), .019, RED, 7)
        for x in (-9, -6.9, -1.0, 1.2, 4.6, 8): s.rod((x, 2.60, z), (x, 2.53, z), .012, RED, 6); s.rod((x, 2.53, z), (x, 2.515, z), .026, ZINC, 8, 1, True)
    # Ventilation: a flat duct in the east, a round one in the west
    s.box(7.55, 2.42, -3.0, .62, .32, 26.6, (.20, .21, .215), step=.55); [s.box(7.55, 2.42, z, .66, .36, .035, (.24, .25, .25)) for z in np.arange(-15.6, 10.4, 1.5)]; [s.box(7.55 + e * .37, 2.60, z, .012, .66, .03, DARK) for z in np.arange(-14.1, 10, 3.0) for e in (-1, 1)]
    for z in (-10.2, -4.2, 1.8, 7.8): s.box(7.55, 2.245, z, .42, .03, .42, DARK); [s.box(7.55, 2.225, z + q, .40, .012, .035, ZINC) for q in np.arange(-.17, .2, .068)]
    s.rod((-7.55, 2.40, CORE_Z), (-7.55, 2.40, ZN), .19, (.21, .22, .225), 18, .5); [s.rod((-7.55, 2.40, z - .02), (-7.55, 2.40, z + .02), .205, (.25, .26, .26), 18, 1, True) for z in np.arange(-6.2, 10.4, 1.45)]; [s.rod((-7.55, 2.58, z), (-7.55, H, z), .008, DARK, 5, 1) for z in np.arange(-5.4, 10.4, 2.9)]
    # Cable ladder with its cables, conduits down the walls
    for q in (-.14, .14): s.box(4.05 + q, 2.545, -1.5, .018, .055, 23.9, ZINC, step=.6)
    for z in np.arange(-13.2, 10.4, .42): s.box(4.05, 2.53, z, .27, .014, .022, ZINC)
    for i in range(7): x = 4.05 - .10 + i * .034 + R.uniform(-.006, .006); s.rod((x, 2.555 + .006 * (i % 3), -13.4), (x + R.uniform(-.02, .02), 2.555 + .006 * (i % 2), ZN), .011 + .004 * (i % 2), ((.02, .02, .022), (.05, .05, .055), (.16, .16, .155))[i % 3], 6, .6)
    for x, z, y0 in ((XW + .03, 6.9, .9), (XW + .03, 7.0, .9), (XE - .03, -4.75, 1.3), (XE - .03, 3.2, 1.0)): s.rod((x, y0, z), (x, H, z), .012, GREY, 6)
    for x in (-8.75, -8.62): s.rod((x, 0, CORE_Z + .04), (x, H, CORE_Z + .04), .025, GREY, 8)
    s.rod((XW + .10, 0, -5.9), (XW + .10, H, -5.9), .058, (.10, .10, .10), 12); [s.box(XW + .07, y, -5.9, .14, .04, .17, DARK) for y in (.5, 1.7, 2.6)]   # down pipe, leaks
    # Steel door in the core, with the lit way out above it
    s.box(-10.05, 1.03, CORE_Z + .03, 1.02, 2.06, .06, (.12, .135, .14), step=.35); s.box(-10.05, 1.03, CORE_Z + .02, 1.16, 2.16, .05, (.05, .055, .06), step=.35); s.box(-9.64, 1.03, CORE_Z + .08, .03, .05, .05, ZINC); s.rod((-9.64, 1.04, CORE_Z + .105), (-9.76, 1.04, CORE_Z + .105), .010, ZINC, 6)
    s.box(-10.05, 2.30, CORE_Z + .06, .46, .20, .08, (.4, .4, .4)); l.box('tube', -10.05, 2.30, CORE_Z + .104, .42, .16, .004, 2.2, core=(.02, .75, .30)); s.box(-10.12, 2.30, CORE_Z + .109, .03, .10, .004, WHITE); s.box(-9.98, 2.30, CORE_Z + .109, .12, .025, .004, WHITE)
    # Roller door in the east wall, half way up
    z0, z1, top = DOOR; low = 1.30
    for i in range(int((top - low) / .082) + 1): s.rod((XE + .035, low + i * .082, z0), (XE + .035, low + i * .082, z1), .046, (.19, .20, .205), 6, .5)
    s.box(XE + .03, low - .06, (z0 + z1) / 2, .07, .09, z1 - z0, (.08, .08, .085), step=.5); s.box(XE - .17, top + .20, (z0 + z1) / 2, .36, .36, z1 - z0 + .3, (.15, .155, .16), step=.5); [s.box(XE - .01, top / 2, z, .12, top, .10, (.10, .10, .105), step=.5) for z in (z0 - .04, z1 + .04)]
    l.box('warm', XE + 1.5, 2.52, (z0 + z1) / 2 - .5, .14, .05, 1.0, 95); s.box(XE + 1.5, 2.60, (z0 + z1) / 2 - .5, .20, .10, 1.06, DARK)
    # Racks and boxes in the store, only outlines from here
    for y in (.45, 1.05, 1.65, 2.2): s.box(XE + 2.35, y, (z0 + z1) / 2, .45, .03, 3.2, STEEL)
    for z in (z0 - .1, (z0 + z1) / 2, z1 + .1): [s.box(XE + q, 1.1, z, .035, 2.2, .035, STEEL) for q in (2.14, 2.56)]
    for i in range(13): y = (.465, 1.065, 1.665)[i % 3]; hh = R.uniform(.18, .42); s.box(XE + 2.35, y + hh / 2, z0 + .1 + i * .245, R.uniform(.25, .38), hh, R.uniform(.16, .30), R.choice([(.20, .13, .07), (.24, .16, .09), (.06, .07, .08), (.20, .03, .02), (.04, .08, .12)]), R.uniform(-.15, .15))
    # The cage in front of the lift, bars against the light of the street
    x0, x1, za, zb = CORE_X, .75, -12.1, -9.9; bars = [((x, z), (x, z)) for z in (za, zb) for x in np.arange(x0 + .12, x1, .115)] + [((x1, z), (x1, z)) for z in np.arange(za, zb + .01, .11)]
    for (x, z), _ in bars: s.rod((x, .03, z), (x, 2.58, z), .0095, DARK, 5, .65)
    for y in (.05, 1.05, 2.56): s.box((x0 + x1) / 2, y, za, x1 - x0, .045, .022, DARK); s.box((x0 + x1) / 2, y, zb, x1 - x0, .045, .022, DARK); s.box(x1, y, (za + zb) / 2, .022, .045, zb - za, DARK)
    for x, z in ((x1, za), (x1, zb), (x1, (za + zb) / 2 - .5), (x1, (za + zb) / 2 + .5)): s.box(x, 1.3, z, .055, 2.6, .055, DARK, step=.65)
    s.box(x1 + .02, 1.05, (za + zb) / 2 + .42, .05, .17, .10, ZINC); s.box(CORE_X + .02, 1.08, -11.0, .04, 2.16, 1.3, (.16, .165, .17), step=.35); s.box(CORE_X + .045, 1.08, -11.0, .008, 2.10, .012, DARK)
    l.box('warm', CORE_X + .09, 2.36, -11.0, .06, .10, .22, 260); s.box(CORE_X + .04, 2.36, -11.0, .07, .16, .30, DARK)   # a sodium lamp over it
    # Drain across the way: a frame, bars, darkness below
    z = 4.35; s.box(0, -.004, z, 11.4, .012, .235, (.004, .004, .004), step=1.2); [s.box(0, .000, z + q, 11.4, .012, .022, (.20, .195, .19), step=1.2) for q in (-.122, .122)]
    for x in np.arange(-5.68, 5.7, .036): s.box(x, .0005, z, .013, .010, .204, (.23, .225, .22), step=.11, skip='bns')
    # Bollards by the ramp, dented and scraped
    for x, z in ((CORE_X + .35, -13.0), (RX1 - .35, -13.0), (RX1 - .35, -9.4), (-1.55, -6.45)): s.rod((x, 0, z), (x, .92, z), .057, OCHRE, 12, .15, True); [s.rod((x, y, z), (x, y + .10, z), .0585, (.035, .035, .035), 12, .1) for y in (.30, .62)]
    # Rails on the ramp and at the top of it
    for x in (CORE_X + .08, RX1 - .08): s.rod((x, 1.0, RZ0), (x, 1.0 + RH, RZ1), .021, ZINC, 8); [s.rod((x + (-.07 if x < 0 else .07), 1.0 + RH * t, RZ0 + (RZ1 - RZ0) * t), (x, 1.0 + RH * t, RZ0 + (RZ1 - RZ0) * t), .010, ZINC, 5) for t in np.linspace(.03, .97, 9)]
    # A height bar hangs before the ramp
    s.rod((CORE_X + .6, 2.33, -12.9), (RX1 - .6, 2.33, -12.9), .055, (.42, .41, .38), 10, .25, True); [s.box(x, 2.33, -12.9, .20, .114, .114, (.25, .025, .02)) for x in np.arange(CORE_X + 1.0, RX1 - .7, .62)]; [s.rod((x, 2.38, -12.9), (x, 2.93, -13.0), .006, DARK, 4) for x in (CORE_X + 1.0, RX1 - 1.0)]


def city(l):
    """What stands at the top of the ramp: the glow of a town at night over low roofs, its lamps far away. Blurred by distance, so points are enough."""
    r = np.random.default_rng(4); nx, ny = 190, 64; x = np.linspace(-24, 28, nx); y = RH - .5 + (np.linspace(0, 1, ny) ** 1.6) * 13; X, Y = np.meshgrid(x, y); up = np.maximum(Y - RH, 0); c = np.array([.30, .26, .95]) * (.16 + .80 * np.exp(-up / 4.5))[..., None] + np.array([.70, .22, .80]) * (.75 * np.exp(-up / 1.5) * np.exp(-((X - 3.5) / 11) ** 2))[..., None]; top = np.zeros_like(X); a = -24
    while a < 28: w = r.uniform(1.6, 4.5); top[(X >= a) & (X < a + w)] = RH + r.uniform(1.0, 3.0); a += w
    c = np.where((Y < top)[..., None], c * .07 + np.array([.004, .004, .016]), c)
    for i in range(90):
        px, py = r.uniform(-16, 20), RH + r.uniform(.5, 2.7); e = np.exp(-(((X - px) / .15) ** 2 + ((Y - py) / .09) ** 2)); c += e[..., None] * np.array([(1.0, .62, .30), (.75, .82, 1.0), (1.0, .45, .75), (1, .85, .6)][r.integers(4)]) * r.uniform(.3, 1.6) ** 3
    v = np.stack([X, Y, np.full_like(X, -44.0)], -1).reshape(-1, 3); f = [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)]; n = len(l.soup.f); l.soup.add(v, f, (c * 1.3).reshape(-1, 3).astype('f4')); l.of += ['city'] * (len(l.soup.f) - n)


# ---- Scanned things ----
LIB = {}
def prop(name, x, y, z, turn=0, scale=1.0, tris=2500, only=None, skip=(), tilt=(0, 0)):
    """A scanned model, its foot at y, turned about the upright axis, thinned out to about `tris` triangles."""
    key = (name, only, tris)
    if key not in LIB:
        old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=glob.glob(MODEL + name + '/*.gltf')[0]); new = [o for o in bpy.data.objects if o not in old]; ms = [o for o in new if o.type == 'MESH' and not o.name.startswith('Icosphere') and (only is None or any(o.name.startswith(k) for k in only)) and not any(k in o.name for k in skip)]
        for o in ms: w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w
        for o in new:
            if o not in ms: bpy.data.objects.remove(o)
        bpy.ops.object.select_all(action='DESELECT')
        for o in ms: o.select_set(True)
        bpy.context.view_layer.objects.active = ms[0]
        if len(ms) > 1: bpy.ops.object.join()
        o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); v = [q.co for q in o.data.vertices]; c = Vector(((min(q.x for q in v) + max(q.x for q in v)) / 2, (min(q.y for q in v) + max(q.y for q in v)) / 2, min(q.z for q in v))); o.data.transform(Matrix.Translation(-c)); n = sum(len(p.vertices) - 2 for p in o.data.polygons); size = [round(max(q[i] for q in v) - min(q[i] for q in v), 2) for i in range(3)]
        if n > tris * 1.15: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; bpy.ops.object.modifier_apply(modifier='d')
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.uv_layers[0].name = 'UVMap'; LIB[key] = o.data; print('@@', name, 'triangles', n, 'size x y z', size); bpy.data.objects.remove(o)
    o = bpy.data.objects.new('prop', LIB[key]); bpy.context.collection.objects.link(o); o.scale = (scale,) * 3; o.rotation_euler = Euler((tilt[0], tilt[1], turn)); o.location = G(x, y, z); return o


def things():
    """Traces of life. Turn 0: the front looks to +z."""
    # Where the evening takes place: against the north wall, seen from behind the car
    prop('metal_tool_chest', 1.75, .80, 9.95, math.pi, 1.10, 4200); prop('boombox', -.62, .36, 9.05, math.pi - .25, 1.0, 3200); prop('plastic_crate_03', -.62, 0, 9.05, .1, 1.30, 2600); prop('spray_paint_bottles_02', .02, 0, 9.0, .4, 1.0, 1500); prop('metal_toolbox', 2.75, 0, 9.6, 2.6, 1.0, 2200); prop('cardboard_box_01', -2.15, 0, 9.75, .35, 1.25, 900); prop('cardboard_box_01', -2.7, 0, 9.85, -.2, 1.1, 900); prop('trashbag', -3.3, 0, 9.7, 1.0, .9, 1800)
    # Along the walls
    prop('covered_car', 8.75, 0, -7.05 + 1.2 - 5.2, math.pi / 2 + .03, 1.0, 5200); prop('concrete_road_barrier_02', -9.6, 0, -4.9, 1.2, 1.0, 1200); prop('utility_box_01', XE - .42, 0, 1.55, -math.pi / 2, .9, 1600); prop('korean_fire_extinguisher_01', 6.1 - PS / 2 - .13, .55, 3.5, -math.pi / 2, .95, 1500); prop('security_camera_01', CORE_X + .30, 2.34, CORE_Z + .35, .7, 1.0, 1600); prop('barrel_03', -10.6, 0, -6.3, .3, 1, 1100); prop('metal_trash_can', 5.45, 0, -10.2, .4, .95, 1800, ('metal_trash_can_rust',)); prop('power_box_01', XW + .12, 1.25, 6.95, math.pi / 2, 1.0, 1500, ('power_box_01_box',)); prop('fire_alarm', 6.1 - PS / 2 - .02, 1.35, 3.62, -math.pi / 2, 1.0, 500)


CAR = {}
def car_parts():
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=ROOT + f'/public/assets/car/{WHICH}.glb'); new = [o for o in bpy.data.objects if o not in old]
    for o in new:
        if o.type == 'MESH': w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w; CAR[o.name] = o
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o)


WHICH = os.environ.get('CAR', 'car17')
def place_car():
    """Blocks light and throws its shadow. Roughly the right colours, for the looks."""
    q = json.load(open(ROOT + f'/public/assets/car/{WHICH}.json')); b2, r = q['wheelbase'] / 2, q['tyreRadius']; sp = [(1, q['trackF'] / 2, b2), (-1, q['trackF'] / 2, b2), (1, q['trackR'] / 2, -b2), (-1, q['trackR'] / 2, -b2)]; hub = {'tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms'}; mats = {}
    cols = dict(black_plastic=(.016,) * 3, rubber=(.02,) * 3, gold=(.55, .35, .11), steel=(.4,) * 3, alu=(.6,) * 3, red=(.46, .02, .016), chrome=(.8,) * 3, flap=(.2, .013, .011), lamp_black=(.02,) * 3, emit_head=(.8,) * 3, lens_red=(.25, .01, .01), emit_tail=(.2, .01, .01), emit_brake=(.2, .01, .01), lens_orange=(.5, .16, .02))
    for name, o in list(CAR.items()):
        m = o.data.materials[0].name.split('.')[0] if o.data.materials else ''
        if m not in mats:
            if m == 'paint': k = plain('car_paint', (.5, .5, .5), .28, .45); t = k.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = image(ROOT + f'/public/assets/car/{WHICH}.webp'); b = t.nodes['Principled BSDF']; t.links.new(n.outputs[0], b.inputs['Base Color']); b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03
            elif m.startswith('glass') or m == 'lens': k = plain('car_' + m, (.004, .005, .006), .04)
            else: k = plain('car_' + m, cols.get(m, (.04, .04, .045)), .4, .9 if m in ('gold', 'steel', 'alu', 'chrome') else 0)
            mats[m] = k
        for s, x, z in (sp if name in hub else [(0, 0, 0)]):
            c = o.copy(); bpy.context.collection.objects.link(c); c.name = 'car_' + name; c.data = o.data.copy(); c.data.materials.clear(); c.data.materials.append(mats[m])
            if s: c.matrix_world = Matrix.Translation(G(s * x, r - .005, z)) @ (Matrix.Rotation(math.pi, 4, 'Z') if s < 0 else Matrix()) @ o.matrix_world


def wheels(s):
    """Stacks of the car's own wheels and tyres, thinned out."""
    for n, k in (('tyre', .26), ('rim', .40)):
        o = CAR[n].copy(); o.data = CAR[n].data.copy(); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = k; bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); LIB[n] = o.data; bpy.data.objects.remove(o)
    def one(x, y, z, lean=None, turn=0, rim=True):
        for n in ('tyre', 'rim')[:2 if rim else 1]: o = bpy.data.objects.new('w', LIB[n]); o.matrix_world = Matrix.Translation(G(x, y, z)) @ Euler((0, 0, turn)).to_matrix().to_4x4() @ Euler((0, math.pi / 2 if lean is None else lean, 0)).to_matrix().to_4x4(); s.object(o, RUBBER if n == 'tyre' else (.16, .165, .17)); bpy.data.objects.remove(o)
    for x, z, n in ((4.15, 9.55, 4), (4.88, 9.75, 3), (3.12, -10.55, 4)): [one(x + R.uniform(-.03, .03), .115 + i * .222, z + R.uniform(-.03, .03), None, R.uniform(0, 6), i == n - 1) for i in range(n)]
    one(3.45, .315, 10.12, .20, math.pi / 2); one(3.86, .30, -10.30, .30, .5); one(-10.3, .30, 2.9, .22, 0); one(-9.9, .115, 3.6, None, 1.0)


def jack(s, x, z, turn):
    """A trolley jack: two side plates, arm, saddle, small wheels, long handle."""
    c, d = math.cos(turn), math.sin(turn); P = lambda a, b, y: (x + a * c + b * d, y, z - a * d + b * c); red = (.30, .028, .02)
    for a in (-.13, .13): p = P(a, 0, .115); s.box(*p, .012, .10, .62, red, turn, .3)
    s.box(*P(0, -.05, .10), .24, .015, .34, red, turn, .3); s.rod(P(0, -.18, .13), P(0, .20, .27), .035, red, 8, .3, True); s.rod(P(0, .20, .27), P(0, .20, .305), .055, DARK, 12, 1, True); [s.rod(P(a - .02, b, r), P(a + .02, b, r), r, (.05, .05, .05), 10, 1, True) for a in (-.15, .15) for b, r in ((.27, .055), (-.27, .045))]; s.rod(P(0, -.24, .16), P(0, -1.05, .86), .014, ZINC, 7, .3, True); s.rod(P(-.10, -1.05, .86), P(.10, -1.05, .86), .016, DARK, 7, .3, True)


def bulb(s, l, x, y, z):
    """A bare bulb on its cable, warm."""
    s.rod((x, y + .10, z), (x + .02, H, z), .005, DARK, 5); s.rod((x, y + .04, z), (x, y + .11, z), .021, DARK, 9, 1, True); l.rod('warm', (x, y - .035, z), (x, y + .035, z), .030, 330); l.lines.append(('warm', (x, y - .03, z), (x, y + .03, z), .42, 3.0))


def cabinet(s):
    """The red chest on wheels that the tool box stands on, and a loudspeaker beside it."""
    red = (.21, .016, .013); s.box(1.75, .455, 9.95, .80, .69, .44, red, 0, .2)
    for i in range(4): s.box(1.75, .20 + i * .165, 9.725, .74, .145, .014, (.25, .020, .016), 0, .2); s.box(1.75, .255 + i * .165, 9.712, .60, .016, .022, ZINC, 0, .3)
    for a in (-.34, .34): [s.rod((1.75 + a - .02, .055, 9.95 + b), (1.75 + a + .02, .055, 9.95 + b), .05, DARK, 9, 1, True) for b in (-.16, .16)]
    x, z = -1.40, 9.55; s.box(x, .46, z, .52, .92, .42, (.030, .030, .032), -.12, .12)
    for y, r in ((.30, .20), (.70, .10)): a = (x + .21 * math.sin(math.pi - .12), y, z + .215 * math.cos(math.pi - .12)); [s.rod((a[0], y, a[2]), (a[0] - .0012 * q, y, a[2] - .01 * q), rr, cc, 22, 1, True) for q, rr, cc in ((1.0, r, (.055, .055, .058)), (1.4, r * .88, (.012, .012, .013)), (2.2, r * .36, (.06, .06, .064)))]


# ---- Into Blender ----
def image(path, data=False): i = bpy.data.images.load(path, check_existing=True); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i


def plain(name, color, rough=.6, metal=0): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m


class Nodes:
    """Small help for wiring."""
    def __init__(s, m): m.use_nodes = True; s.t = m.node_tree; s.b = s.t.nodes['Principled BSDF']
    def add(s, kind, **k):
        n = s.t.nodes.new(kind)
        for a, b in k.items(): setattr(n, a, b)
        return n
    def link(s, a, b): s.t.links.new(a, b)
    def math(s, op, a, b): n = s.add('ShaderNodeMath', operation=op); [s.link(q, n.inputs[i]) if hasattr(q, 'node') else setattr(n.inputs[i], 'default_value', q) for i, q in enumerate((a, b))]; return n.outputs[0]
    def mix(s, a, b, f, kind='MIX'): n = s.add('ShaderNodeMix', data_type='RGBA', blend_type=kind); [s.link(q, n.inputs[i]) if hasattr(q, 'node') else setattr(n.inputs[i], 'default_value', q) for i, q in ((0, f), (6, a), (7, b))]; return n.outputs[2]
    def uv(s, name): return s.add('ShaderNodeUVMap', uv_map=name).outputs[0]
    def tex(s, im, at, box=False): n = s.add('ShaderNodeTexImage', image=im); s.link(at, n.inputs[0]); n.projection = 'BOX' if box else 'FLAT'; return n


TILE = 2.6   # metres per tile of concrete
BASE = ((.235, .232, .225), (.200, .198, .192), (.150, .149, .146), (.180, .179, .175))   # colour of walls, slab and beams, ramp, floor
def concrete(i):
    """Exactly what the game does: grey tile times stains, then spray paint over it."""
    m = bpy.data.materials.new(('wall', 'slab', 'ramp')[i]); n = Nodes(m); g = n.add('ShaderNodeNewGeometry'); k = n.add('ShaderNodeVectorMath', operation='SCALE'); k.inputs[3].default_value = 1 / TILE; n.link(g.outputs['Position'], k.inputs[0]); t = n.tex(image(C + 'tiles.png'), k.outputs[0], True); sp = n.add('ShaderNodeSeparateColor'); n.link(t.outputs[0], sp.inputs[0])
    c = n.mix((*[q * 2 for q in BASE[i]], 1), sp.outputs[min(i, 2)], 1.0, 'MULTIPLY'); st = n.tex(image(C + 'stains.png'), n.uv('light')); c = n.mix(c, st.outputs[0], 1.0, 'MULTIPLY'); c = n.mix(c, (2, 2, 2, 1), 1.0, 'MULTIPLY'); a = n.tex(image(C + 'art.png'), n.uv('art')); a.image.alpha_mode = 'CHANNEL_PACKED'; c = n.mix(c, a.outputs[0], a.outputs[1]); n.link(c, n.b.inputs['Base Color']); n.b.inputs['Roughness'].default_value = .42 if i == 2 else .78; n.b.inputs['Specular IOR Level'].default_value = .5 if i == 2 else .25; return m


def floor_material():
    """Concrete, worn paint, puddles. The game works out the same from the same map, only the mirror image is live there."""
    m = bpy.data.materials.new('floor'); n = Nodes(m); g = n.add('ShaderNodeNewGeometry'); k = n.add('ShaderNodeVectorMath', operation='SCALE'); k.inputs[3].default_value = 1 / TILE; n.link(g.outputs['Position'], k.inputs[0]); t = n.tex(image(C + 'tiles.png'), k.outputs[0], True); sp = n.add('ShaderNodeSeparateColor'); n.link(t.outputs[0], sp.inputs[0]); f = n.tex(image(C + 'floor.png', True), n.uv('light')); q = n.add('ShaderNodeSeparateColor'); n.link(f.outputs[0], q.inputs[0])
    c = n.mix((*[v * 2 for v in BASE[3]], 1), sp.outputs[2], 1.0, 'MULTIPLY'); c = n.mix(c, q.outputs[2], 1.0, 'MULTIPLY'); c = n.mix(c, (2, 2, 2, 1), 1.0, 'MULTIPLY'); r = n.add('ShaderNodeMapRange'); n.link(q.outputs[0], r.inputs[0]); r.inputs[1].default_value, r.inputs[2].default_value = .47, .53; c = n.mix(c, (.34, .335, .32, 1), n.math('MULTIPLY', r.outputs[0], .8)); w = n.add('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); n.link(q.outputs[1], w.inputs[0]); w.inputs[1].default_value, w.inputs[2].default_value = .40, .62
    c = n.mix(c, n.mix(c, (.5, .5, .5, 1), 1.0, 'MULTIPLY'), w.outputs[0]); n.link(c, n.b.inputs['Base Color']); r = n.add('ShaderNodeMapRange'); n.link(w.outputs[0], r.inputs[0]); r.inputs[3].default_value, r.inputs[4].default_value = .34, .035; n.link(r.outputs[0], n.b.inputs['Roughness']); return m


def solid(name, v, f, mats, which=None, uvs={}, colors=None):
    """Points in the game's axes to an object."""
    d = bpy.data.meshes.new(name); v = np.asarray(v); d.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], f); [d.materials.append(m) for m in mats]
    if which is not None: d.polygons.foreach_set('material_index', np.asarray(which, 'i'))
    li = np.empty(len(d.loops), 'i'); d.loops.foreach_get('vertex_index', li)
    for k, u in uvs.items(): d.uv_layers.new(name=k).data.foreach_set('uv', np.asarray(u, 'f4')[li].ravel())
    if colors is not None: a = d.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([colors, np.ones((len(colors), 1))], 1).astype('f4').ravel())
    d.update(); o = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(o); return o


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); settings(); w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)


def settings(): s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.use_denoising = True; c.max_bounces = 7; c.diffuse_bounces = 4; c.glossy_bounces = 3; c.sample_clamp_indirect = 5; c.caustics_reflective = c.caustics_refractive = False; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 2))


SIDE = 2048; PPM = 54   # light map of the room, points per metre
def model():
    import garage; reset(); atlas = {k: v['at'] for k, v in json.load(open(C + 'art.json')).items()}; h, s, l = Hall(), Soup(), Lamps(); room(h); fittings(s, l); city(l); jack(s, 2.95, 8.55, 2.2); jack(s, 1.62, -9.35, .55); cabinet(s); bulb(s, l, -.35, 2.10, 8.9); car_parts(); wheels(s)
    used = h.pack(SIDE, PPM); height = math.ceil(used / 64) * 64; v, f, light, art, kind = h.mesh(SIDE, height, atlas); print('@@ room map', SIDE, height, 'faces', len(f)); garage.tiles(); garage.stains(h, SIDE, height, PPM); garage.floor(XW, XE, ZS, ZN, CORE_X, CORE_Z, RX1, RZ0, PILLARS, PS)
    hall = solid('hall', v, f, [concrete(i) for i in range(3)], kind[::4, 1], dict(light=light, art=art)); np.save(C + 'kind.npy', kind.astype('u1')); solid('paving', [(XW, 0, ZN), (XE, 0, ZN), (XE, 0, ZS), (XW, 0, ZS)], [(0, 1, 2, 3)], [floor_material()], None, dict(light=[(0, 1), (1, 1), (1, 0), (0, 0)]))
    m = plain('dense', (.2, .2, .2), .45); n = Nodes(m); n.link(n.add('ShaderNodeVertexColor', layer_name='tone').outputs[0], n.b.inputs['Base Color']); c = np.concatenate(s.c); solid('dense', np.concatenate(s.v), s.f, [m], None, {}, c)
    # One object per group of lamps
    V, col, of = np.concatenate(l.soup.v), np.concatenate(l.soup.c), np.array(l.of)
    for g in GROUPS:
        fs = [q for q, k in zip(l.soup.f, l.of) if k == g]; ids = sorted({i for q in fs for i in q}); back = {i: k for k, i in enumerate(ids)}; m = bpy.data.materials.new('lamp_' + g); m.use_nodes = True; t = m.node_tree; e = t.nodes.new('ShaderNodeEmission'); vc = t.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'tone'; t.links.new(vc.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0]); solid('glow_' + g, V[ids], [tuple(back[i] for i in q) for q in fs], [m], None, {}, col[ids])
    json.dump(l.lines, open(C + 'lines.json', 'w'))
    # The town lights the ramp through a soft lamp of its own
    a = bpy.data.lights.new('city', 'AREA'); a.shape = 'RECTANGLE'; a.size, a.size_y = 5.4, 3.0; a.energy = 620; o = bpy.data.objects.new('city_light', a); bpy.context.collection.objects.link(o); o.location = G(1.7, RH + 3.4, RZ1 - 1.0); o.rotation_euler = (G(1.7, .4, -8) - o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = o.visible_glossy = False
    things(); place_car(); [bpy.data.objects.remove(o) for o in list(CAR.values())]; ps = [o for o in bpy.data.objects if o.name.split('.')[0] == 'prop']; cs = [o for o in bpy.data.objects if o.name.startswith('car_')]; join(cs, 'car', False); p = join(ps, 'props'); size = unwrap(p, 2048, 74, .0008)
    tris = lambda n: sum(len(q.vertices) - 2 for q in bpy.data.objects[n].data.polygons); print('@@ triangles', {n: tris(n) for n in ('hall', 'props', 'dense', 'glow_tube', 'glow_neon', 'glow_city')}, 'props map', size)
    info, blob = pack(hall, p, atlas); json.dump(dict(info, rects=[(*q['at'], q['w'], q['h']) for q in h.q], ground=dict(min=[XW, 0, ZS], max=[XE, 0, ZN]), size=dict(hall=[SIDE, height], props=size, floor=[int((XE - XW) * 40), int((ZN - ZS) * 40)]), total=len(blob)), open(C + 'geometry.json', 'w')); open(C + 'model.bin', 'wb').write(blob); print('@@', round(len(blob) / 1e6, 2), 'MB'); bpy.ops.wm.save_as_mainfile(filepath=C + 'carpark.blend', compress=False)


def join(objs, name, uv=True):
    for o in objs:
        if o.data.users > 1: o.data = o.data.copy()
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if uv:
        for o in objs:
            if 'UVMap' not in o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
            for u in [u.name for u in o.data.uv_layers if u.name != 'UVMap']: o.data.uv_layers.remove(o.data.uv_layers[u])
    bpy.ops.object.join(); o = bpy.context.object; o.name = name; return o


def unwrap(o, side, angle, margin):
    """Unfold and return the size of the map, cut down to what is really used."""
    me = o.data; me.uv_layers['UVMap'].active_render = True; u = me.uv_layers.new(name='light'); me.uv_layers.active = u; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    u = me.uv_layers['light'].data; q = np.empty(len(u) * 2, 'f'); u.foreach_get('uv', q); q = q.reshape(-1, 2); q -= q.min(0); top = q.max(0) + 3 / side; size = [max(256, int(math.ceil(t * side / 64)) * 64) for t in top]; u.foreach_set('uv', (q * [side / size[0], side / size[1]] + [1.5 / size[0], 1.5 / size[1]]).astype('f').reshape(-1)); return size


def pack(hall, props, atlas):
    """One small binary. Positions and map coordinates in 16 bits, everything else in 8."""
    info, blob = {}, b''; u8 = lambda x: np.clip(np.round(x), 0, 255).astype('u1'); u16 = lambda x: np.round(np.clip(x, 0, 1) * 65535).astype('<u2')
    for name in ('hall', 'props', 'dense', *('glow_' + g for g in GROUPS)):
        me = bpy.data.objects[name].data; me.calc_loop_triangles(); n = len(me.loop_triangles); li = np.empty(n * 3, 'i'); me.loop_triangles.foreach_get('loops', li); vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); lo, hi = co.min(0), co.max(0); P = np.concatenate([u16((co[vi] - lo) / np.maximum(hi - lo, 1e-6)), np.zeros((len(vi), 1), '<u2')], 1); cols = [P]
        uv = lambda k: (lambda q: (me.uv_layers[k].data.foreach_get('uv', q), q.reshape(-1, 2))[1])(np.empty(len(me.loops) * 2, 'f')); tone = lambda: (lambda q: (me.color_attributes['tone'].data.foreach_get('color', q), q.reshape(-1, 4)[:, :3])[1])(np.empty(len(me.vertices) * 4, 'f'))
        if name in ('hall', 'props'): cols.append(u16(uv('light')))
        if name == 'hall': cols += [u16(uv('art')), np.load(C + 'kind.npy').astype('<u2')[vi]]
        if name == 'dense': cols += [np.stack([vi & 65535, vi >> 16], 1).astype('<u2'), u8(np.sqrt(tone()[vi]) * 255).astype('<u2')]
        if name.startswith('glow'): t = tone(); top = float(t.max()); cols.append(u8(np.sqrt(t[vi] / top) * 255).astype('<u2'))
        key = np.concatenate(cols, 1)[li]; u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); d = dict(vertices=len(u), triangles=n, at=len(blob), min=lo.round(5).tolist(), max=hi.round(5).tolist(), width=u.shape[1])
        if name.startswith('glow'): d['top'] = round(top, 4)
        raw = u.astype('<u2').tobytes(); blob += raw + b'\0' * (-len(raw) % 4) + inv.astype('<u4').tobytes(); info[name] = d
    return info, blob


# ---- Pictures ----
def views():
    """The places of the camera, read from the game itself."""
    out = {}
    for n, b in re.findall(r"(\w+): \{ (turn: .*?aside: [-\d.]+) \}", open(ROOT + '/src/render/garage.ts').read()): q = dict((k, json.loads(re.sub(r'(?<![\d])\.', '0.', v))) for k, v in re.findall(r'(\w+): (\[.*?\]|-?[\d.]+)', b)); out[n] = q
    return out


def camera(v, size):
    y, up = math.radians(v['turn']), math.radians(v['lift']); side = (-math.cos(y), 0, math.sin(y)); a = [v['at'][i] + side[i] * v['aside'] for i in range(3)]; e = [a[0] + math.sin(y) * math.cos(up) * v['far'], max(.28, a[1] + math.sin(up) * v['far']), a[2] + math.cos(y) * math.cos(up) * v['far']]; e[0] = min(max(e[0], -5.3), 5.3); e[2] = min(max(e[2], -6.2), 7.9) if v.get('free') is None else e[2]
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(v['fov']); c.clip_start = .05; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); o.location = G(*e); o.rotation_euler = (G(*a) - G(*e)).to_track_quat('-Z', 'Y').to_euler(); s.camera = o; s.render.resolution_x, s.render.resolution_y = size; s.render.resolution_percentage = 100


LEVEL = dict(tube=1.0, flick=1.0, city=1.0, neon=1.0, under=1.0, warm=1.0)
def colours(neon=None):
    """Give the lamps the colours the game gives them."""
    for g in GROUPS:
        c = neon if neon and g in ('neon', 'under') else TINT[g]; t = bpy.data.materials['lamp_' + g].node_tree; e = [n for n in t.nodes if n.type == 'EMISSION'][0]; vc = [n for n in t.nodes if n.type == 'VERTEX_COLOR'][0]
        if g == 'city': continue
        m = t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'MULTIPLY'; m.inputs[0].default_value = 1; m.inputs[7].default_value = (*[q * LEVEL[g] for q in c], 1); t.links.new(vc.outputs[0], m.inputs[6]); t.links.new(m.outputs[2], e.inputs[0])
    bpy.data.lights['city'].color = TINT['city']; bpy.data.objects['glow_under'].visible_camera = bpy.data.objects['glow_under'].visible_glossy = False


def look(out, which='title', samples=32, size=(960, 540)):
    bpy.ops.wm.open_mainfile(filepath=C + 'carpark.blend'); settings(); s = bpy.context.scene; s.cycles.samples = samples; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = math.log2(1.42); n = os.environ.get('NEON'); colours(tuple((int(n[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) if n else None); V = views(); V['back'] = dict(turn=10, lift=2, far=5.2, at=[1.6, 1.1, -10], fov=40, aside=0); V['wall'] = dict(turn=0, lift=0, far=6.2, at=[-5, 1.35, -7], fov=36, aside=0)
    for v in which.split(','): camera(V[v], size); s.render.filepath = os.path.abspath(out).replace('.png', f'_{v}.png'); bpy.ops.render.render(write_still=True)


# ---- Light maps ----
def bake(o, size, passes, samples, margin=5):
    im = bpy.data.images.new('bake', *size, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for sl in o.material_slots: t = sl.material.node_tree; n = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = im; t.nodes.active = n; [setattr(q, 'select', q == n) for q in t.nodes]
    o.data.uv_layers.active = o.data.uv_layers['light']; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; s = bpy.context.scene; s.cycles.samples = samples; s.cycles.use_adaptive_sampling = False; bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=margin, margin_type='EXTEND', use_clear=True); a = np.empty(size[0] * size[1] * 4, 'f'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(size[1], size[0], 4)[..., :3].copy()


def denoise(x):
    """Open Image Denoise, through Blender's compositor: a map with a few samples per point comes out as if it had had thousands."""
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; h, w = x.shape; top = max(float(x.max()), 1e-6); im = bpy.data.images.new('x', w, h, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; a = np.ones((h, w, 4), 'f4'); a[..., :3] = x[..., None] / top; im.pixels.foreach_set(a.ravel()); im.update(); g = bpy.data.node_groups.new('c', 'CompositorNodeTree'); s.compositing_node_group = g; g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); i, d, o = g.nodes.new('CompositorNodeImage'), g.nodes.new('CompositorNodeDenoise'), g.nodes.new('NodeGroupOutput'); i.image = im; g.links.new(i.outputs[0], d.inputs[0]); g.links.new(d.outputs[0], o.inputs[0])
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera = c; r = s.render; r.engine = 'CYCLES'; s.cycles.samples = 1; r.use_compositing = True; r.compositor_device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = int(os.environ.get('THREADS', 2)); r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; s.view_settings.view_transform = 'Raw'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = C + f'dn{os.getpid()}.exr'; bpy.ops.render.render(write_still=True)
    import garage; y = garage.exr(r.filepath, w, h); os.remove(C + f'dn{os.getpid()}.exr'); return np.maximum(np.flipud(y), 0) * top


def smooth_room(x, rects, pad=20):
    """Each rectangle of the room apart, continued like in a mirror beyond its edges, or narrow beams would keep their grain."""
    import garage; from scipy.ndimage import median_filter
    at, top = garage.skyline([(w + 2 * pad, h + 2 * pad) for _, _, w, h in rects], 2560); big = np.zeros((top, 2560), 'f4')
    for (a, b, w, h), (p, q) in zip(rects, at): c = x[b:b + h, a:a + w]; c = np.minimum(c, median_filter(c, 5) * 6 + .02); big[q:q + h + 2 * pad, p:p + w + 2 * pad] = np.pad(c, pad, 'symmetric')
    big = denoise(big); out = np.zeros_like(x)
    for (a, b, w, h), (p, q) in zip(rects, at): c = big[q + pad:q + pad + h, p + pad:p + pad + w]; out[b:b + h, a:a + w] = np.minimum(c, median_filter(c, 5) * 1.7 + .003)
    return out


def bake_points(o, samples):
    """Light at every point, for pipes, bars and tyres."""
    a = o.data.color_attributes.get('light') or o.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; s = bpy.context.scene; s.cycles.samples = samples; s.cycles.use_adaptive_sampling = False; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS'); c = np.empty(len(o.data.vertices) * 4, 'f'); o.data.color_attributes['light'].data.foreach_get('color', c); return c.reshape(-1, 4)[:, :3]


def work(step, samples):
    bpy.ops.wm.open_mainfile(filepath=C + 'carpark.blend'); settings(); s = bpy.context.scene; s.cycles.diffuse_bounces = 3; s.cycles.max_bounces = 4; what, group = step.split('_'); geo = json.load(open(C + 'geometry.json'))['size']; bpy.data.objects['glow_under'].visible_camera = bpy.data.objects['glow_under'].visible_glossy = False
    if what == 'color': np.save(C + step + '.npy', bake(bpy.data.objects[group], geo[group], {'COLOR'}, 1, 6).astype('f2')); return
    for g in GROUPS: bpy.data.objects['glow_' + g].hide_render = g != group
    bpy.data.objects['city_light'].hide_render = group != 'city'
    if what == 'sky':  # what the car mirrors: the hall from where the car stands, without the car
        bpy.data.objects['car'].hide_render = True; c = bpy.data.cameras.new('p'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('p', c); s.collection.objects.link(o); o.location = G(0, .85, 0); o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o; s.render.resolution_x, s.render.resolution_y = 1024, 512; s.render.resolution_percentage = 100; s.cycles.samples = samples; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.filepath = C + step + '.exr'; bpy.ops.render.render(write_still=True); return
    o = bpy.data.objects['paving' if what == 'floor' else what]; x = (bake_points(o, samples) if what == 'dense' else bake(o, geo[what] if what != 'props' else [v // 2 for v in geo[what]], {'DIRECT', 'INDIRECT'}, samples)).mean(-1); np.save(C + step + '.npy', (x if what == 'dense' else smooth_room(x, json.load(open(C + 'geometry.json'))['rects']) if what == 'hall' else denoise(x)).astype('f2'))


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'model': model()
    elif a[0] == 'look': look(a[1], *(a[2:3] or ['title']), samples=int((a[3:4] or [32])[0]), size=tuple(int(q) for q in (a[4:5] or ['960x540'])[0].split('x')))
    else:
        import time
        for step in a[1].split(','): t = time.time(); work(step, int((a[2:3] or [64])[0])); print('@@', step, round(time.time() - t), 's', flush=True)
