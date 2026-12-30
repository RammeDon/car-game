"""What makes a car a Harlan: lamps sunk deep into a dark nose as wide as the car, three upright bars in every tail lamp, something on the bonnet that
breathes, two exhausts. And the way from the bare skin to cut bodywork, the same for all three."""
from kit import *
from exhaust import System

LAMPS = []
def fine_(S): return lambda q, a=4., d=.0004: S.SKIN.fewer(q, a, d, 1.6)
def loop(w, h, k=.40, n=40): a = np.linspace(0, 2 * math.pi, n + 1); e = lambda v: np.sign(v) * np.abs(v) ** k; return np.stack([e(np.cos(a)) * w, e(np.sin(a)) * h], 1)     # box with round corners, half width and half height

# ---- From the skin to the bodywork ----
def shellwork(S, A, holes, takes, panes, band, step=.0112, fine=(), fuel=True, cowl_skip=('bonnet',), quiet=(), angle=5., light=1.3):
    """holes: (name, outline, how its edge is folded in); takes: (name, outline) of the panels; panes: name -> (outline, border); band(p, u): below 0 in the sun strip; angle, light: how much the skin may be thinned, see skin.fewer.
    Adds body, glass and sun strip. Returns the shop, the holes (thinned), dark parts and black borders."""
    W = Shop(S, step, fine=fine); f3 = fine_(S)
    for i in (0, 1): W.cut('arch', S.f_arch(i), False)
    for nm, f, _ in holes: W.cut(nm, f)
    for nm, f in takes: W.take(nm, f)
    cowl = W.out_of_all('cowl', S.f_cowl, cowl_skip)
    for k, (f, _) in panes.items(): W.out_of_all(k, f)
    opens = [(f, kw) for _, f, kw in holes if kw] + [(S.f_cowl, dict(along=.005))] + [(f, dict(along=.007)) for f, _ in panes.values()]
    paint, gloss, ribs = W.finish(opens, [S.f_arch(0), S.f_arch(1)], S.f_fuel if fuel else None, angle=angle, dev=.00016 * angle, quiet=quiet); add('body', fewer(A.charted(paint), angle - 1, .0003, light, seams=True, line_at=W.line_at), 'paint'); frit, dark = [gloss], [ribs, f3(cowl).offset(-.004).both()]
    for k, (f, wd) in panes.items():
        c, b = W.glass(k, f, wd); frit.append(b.both())
        if k == 'wind': s, c = c.split(band); add('sunstrip', A.on(s.offset(.0006).both(), 'top'), 'paint'); add('sunstrip_in', s.offset(-.004).flip().both(), 'lining')
        add('glass_' + k, c.both(), 'glass_front' if k == 'wind' else 'glass')
    return W, {k: f3(v, 5) for k, v in W.hole.items() if v is not None}, dark, frit
def close(dark, frit, EX): add('surrounds', fewer(soften(cat(*[q for q in frit if q is not None])), 4, .0003, 1.3), 'black_gloss'); add('dark', plain(EX.pierce(soften(cat(*[Soup(q.P, q.N, q.U * 0) for q in dark if q is not None])))), 'black_plastic')
def sunk(h, deep, rim=0.): return [wall(inner(h.offset(-rim).edges()), along=deep - rim).flip(), h.offset(-deep)]     # floor and walls of a recess
def blade(S, z, y0, y1, deep, half=.016, high=.0040, n=17): C = caster(S); return bar(np.array([[C.front(max(v, .004), z)[0][0] - deep, v, z] for v in np.linspace(y0, y1, n)]), half, high, .55, 14, up=(0, 0, 1))     # level blade that follows the nose
def shaft(q, f, vec): return wall(on_line(q.edges(), f), vec=vec).flip()

# ---- Lamps ----
def square_lamp(x, y, z, w, h, turn=0., kind='main', k=.34):
    """A sealed lamp with round corners looking ahead: case, mirror with a crown, glass. turn: how far it looks outwards, in degrees."""
    row = lambda a, b, d: (lambda q: np.stack([np.full(len(q), d), q[:, 0], q[:, 1]], 1))(loop(w * a, h * b, k)); skin = lambda rows, sg: outward(grid(np.array(rows)), (-.02 if sg > 0 else .10, 0, 0)); go = lambda q: q.rot('z', turn).move(x, y, z)
    case = skin([row(1.10, 1.14, -.055), row(1.10, 1.14, -.002), row(1.08, 1.10, .003), row(1.02, 1.03, .004)], 1); r = min(w, h)
    m = [row(1.02, 1.03, .004), row(.975, .96, .002), row(.96, .94, -.004), row(.86, .84, -.016), row(.66, .64, -.027), row(.40, .38, -.034), row(.02, .02, -.036)]; mir = grid(np.array(m)); mir = fix(Soup(mir.P, mir.N * np.sign((mir.N * [1., 0, 0]).sum(-1).mean()), mir.U)); shade = lathe([(0, .010), (r * .30, .008), (r * .34, .002), (r * .34, -.026)], 20).rot('z', -90).move(-.012, 0, 0)
    lit = lathe([(0, .0115), (r * .20, .0110), (r * .27, .0090)], 18).rot('z', -90).move(-.012, 0, 0) if kind == 'main' else bar(np.array([[-.010, -w * .62, 0], [-.010, w * .62, 0]]), .010, r * .20, .6, 12, up=(0, 0, 1)); g = np.array([row(q, q, .004 + .010 * (1 - q * q)) for q in (.97, .72, .40, .02)]); gl = grid(g); gl = fix(Soup(gl.P, gl.N * np.sign(gl.N[..., :1].mean()), gl.U))
    if kind != 'main': lit = cat(lit, *[box(-.006, s * w * .62, 0, .012, .010, r * .8, .003, 1) for s in (1, -1)])
    return go(case), go(cat(mir, shade)), go(lit), go(gl)
def eyes(S, lamps, deep, k=.34):
    """lamps: (y, z, half width, half height, kind) in the recess `deep` behind the skin; each stands `out` in front of its floor. Returns case, mirror, light, glass and remembers where the light is."""
    C = caster(S); out = [[], [], [], []]
    for y, z, w, h, kind in lamps:
        p, n = C.front(y, z); a = .85 * math.degrees(math.atan2(n[1], n[0])); x = p[0] - deep * .64; LAMPS.append((x + .03, y, z))
        for o, q in zip(out, square_lamp(x, y, z, w, h, a, kind, k)): o.append(q)
    return [cat(*o) for o in out]
def tail_bars(S, a, bars, z, amber, clear, sink=.034, bz=None):
    """Three upright bars of light in a dark recess: every bar a red frame that glows with the lamps, in it the brighter core of the brake. The cores stand less than 5 cm apart, so that the game takes each side for one lamp. bars: (from, to) counted along the skin from the middle of the tail; z: lower and upper end; amber, clear: (from, to, low, high)."""
    f = fine_(S); bz = bz or S.bz; b = halved(a, 2); s = lambda q0, q1, z0, z1, g=0.: (lambda p, u: poly_sdf(bz(p, u), [(q0 - g, z0 - g), (q1 + g, z0 - g), (q1 + g, z1 + g), (q0 - g, z1 + g)], .010 + max(g, 0))); at = lambda q0, q1, z0, z1, g, d, h: raised(b, s(q0, q1, z0, z1, g), d, h)
    cup, tl, br, am, cl, red = [], [], [], [], [], []
    for q0, q1 in bars: cup.append(at(q0, q1, *z, .0065, .0165, sink - .0165)); tl.append(at(q0, q1, *z, 0, .0125, .006)); br.append(at(q0, q1, *z, -.0100, .0075, .008)); red.append(b.split(s(q0, q1, *z, .0062))[0])
    for l, o in ((amber, am), (clear, cl)): cup.append(at(*l, .0055, .0165, sink - .0165)); o.append(at(*l, 0, .0105, .010))
    lens = cat(*[fewer(q, 4, .0003, 1.6) for q in red]).offset(-.0050); return dict(chrome=cat(*cup), tail=cat(*tl), brake=cat(*br), amber=cat(*am), clear=cat(*cl), lens=cat(lens, wall(lens.edges(), along=.012)))

# ---- What breathes on the bonnet, or on the roof ----
def scoop(C, x0, x1, y, w, h, rake=.5, n=(20, 25), lip=.007, deep=.16, square=6., flat=.12, side=False):
    """Air intake that opens forward at x0 and runs out into the skin at x1. y: its middle; w(t), h(t): half width and height, t from 0 at the mouth to 1 at the end. side: on the left flank instead of on top, y is then its height above the road. Returns the painted shell and its dark inside."""
    a, b = (2, 1) if side else (1, 2); cast = (lambda x, q: C.side(x, q)[0]) if side else (lambda x, q: C.top(x, q)[0] * [1, np.sign(q) or 1, 1]); out = np.eye(3)[b]     # a: axis across the scoop, b: axis it stands out along
    t = np.linspace(0, 1, n[0]) ** 1.25; v = np.linspace(-1, 1, n[1]); v = np.sign(v) * (1 - (1 - np.abs(v)) ** 1.6); T, V = np.meshgrid(t, v, indexing='ij'); W, H = w(T), h(T); Y = y + V * W; up = np.clip(1 - np.abs(V) ** square, 0, 1) ** .62 * H * (1 - flat * V ** 2); X = x0 + (x1 - x0) * T - rake * up * (1 - T) ** 3
    B = np.array([[cast(p, q) for p, q in zip(r, s)] for r, s in zip(X, Y)]); P = B.copy(); P[..., b] += up - .0012; turn = lambda s: fix(Soup(s.P, s.N * np.sign(s.N[..., b:b + 1] + 1e-9), s.U)); g = turn(grid(P)); f = P[0]; k = (1 - lip / max(float(W[0, 0]), .01)); inn = f + [-.004, 0, -.0]; inn[:, a] = y + (f[:, a] - y) * k; inn[:, b] = np.maximum(f[:, b] - lip, B[0, :, b] + .0015)
    ring_ = fix(grid(np.stack([f, inn], 0), np.tile([1., 0, 0] + .15 * out, (2, n[1], 1)))); q = [inn]
    for i in range(1, 5): j = min(n[0] - 1, int(np.searchsorted(-X[:, n[1] // 2], -(X[0, n[1] // 2] - deep * i / 4)))); c = inn.copy(); c[:, 0] = X[j, n[1] // 2]; c[:, b] = np.minimum(inn[:, b] - .002 * i, np.maximum(P[j, :, b] - .004, B[j, :, b] + .001)); q.append(c)
    r = grid(np.array(q)); end = q[-1]; fl = end.copy(); fl[:, b] = np.minimum(B[-1 if deep > abs(x1 - x0) else j, :, b], end[:, b]) - .002; bk = fix(grid(np.stack([end, fl], 0), np.tile([1., 0, 0], (2, n[1], 1)))); return cat(fewer(g, 4, .0004, 1.6), ring_), cat(r, r.flip(), bk)
def bars_in(C, x, y, half, high, n, thick=.0035, deep=.022, lift=.004): return [box(x, y + v, float(C.top(x, max(abs(y + v), .004))[0][2]) + high / 2 + lift - .006, deep, thick, high, .0012, 1) for v in np.linspace(-half, half, n + 2)[1:-1]]     # small uprights in the mouth of a scoop
def louvres(S, y0, y1, xa, xb, n, wide=.034, up=.0085):
    """Blades in an outlet of the bonnet. y0(x), y1(x): its edges."""
    C = caster(S); lv = []; t = np.linspace(0, 1, 7)
    for i in range(n): a = xa - .006 + (xb - xa) * (i + .06) / n; b = a - wide; rows = [[C.top(a + (b - a) * q, y0(a) + (y1(a + (b - a) * q) - y0(a)) * v)[0] + [0, 0, dz] for v in t] for q, dz in ((0, -.018), (.5, -.002), (1, up))]; lv.append(shell(np.array(rows), .0022))
    return cat(*lv)
def mesh(poly, x, cell=.030, bar_=.0034, deep=.011):
    """Honeycomb that fills a mouth; poly is its left half in (y, z), x(y) its place along the car."""
    from car_body import honey
    p = [q for q in poly if q[0] > 0]; full = [(y, z) for y, z in p] + [(-y, z) for y, z in p[::-1]]; q = honey(full, 0., cell, bar_, deep); ys = np.linspace(0, max(a for a, _ in p) + .05, 40); return Soup(np.stack([q.P[..., 0] + np.interp(np.abs(q.P[..., 1]), ys, [x(v) for v in ys]), q.P[..., 1], q.P[..., 2]], -1), q.N, q.U)
def slats(a, n, sink, thick=.0050, deep=.040, drop=0.):
    """Flat blades across an opening, `sink` metres inside (sign: which way), cut to its outline."""
    zz = a.P[..., 2]; lo, hi = zz.min(), zz.max(); out = []; sg = np.sign(sink)
    for k in range(n):
        z = lo + (hi - lo) * (k + 1) / (n + 1); s, _ = a.split(lambda p, u: np.abs(p[:, 2] - z) - thick)
        if len(s): s = s.move(sink, -.004); out += [s, wall(s.edges(), vec=(sg * deep, -.010, drop))]
    return cat(*out)
def radiator(x, z0, z1, half, rows=9, folds=60):
    """Water radiator: flat tubes with folded fins between them."""
    out, g = [], []; h = (z1 - z0) / rows; y = np.linspace(-half, half, folds + 1); t = np.arange(folds + 1) % 2
    for i in range(rows + 1): out.append(box(x - .018, 0, z0 + i * h, .036, 2 * half, .0045))
    for i in range(rows): a = np.stack([np.full(folds + 1, x - .003), y, z0 + (i + .12 + .76 * t) * h], 1); g.append(fix(grid(np.stack([a, a - [.030, 0, 0]], 1), np.tile([.8, 0, .6], (folds + 1, 2, 1)))))
    return cat(*out), cat(*g)

# ---- Wings ----
def hoop_wing(path, n=18, thick=.10, camber=.045):
    """A blade whose ends bend down and grow into the body. path: (y, z, leading edge x, chord, angle) from the right foot to the left one."""
    from scipy.interpolate import PchipInterpolator; p = np.asarray(path, float); d = np.r_[0, np.cumsum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 1])))]; q = curve(np.c_[p[:, 0], p[:, 1], 0 * d], 12 * len(p))[:, :2]; l = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; l = l / l[-1] * d[-1]; m = PchipInterpolator(d, p[:, 2:])(l); T = np.gradient(q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.stack([-T[:, 1], T[:, 0]], 1)
    af = aerofoil(1, thick, camber, n); af = np.vstack([af, af[:1]]); P = []
    for (y, z), (x0, c, g), (uy, uz) in zip(q, m, up): a = math.radians(g); xx = af[:, 0] * c * math.cos(a) - af[:, 1] * c * math.sin(a); nn = af[:, 0] * c * math.sin(a) + af[:, 1] * c * math.cos(a); P.append(np.stack([x0 + xx, y + uy * nn, z + uz * nn], 1))
    P = np.array(P); g = grid(P); mid = P[:, :-1].mean(1); k = np.repeat(mid[:, None], P.shape[1], 1); mg = grid(k, np.zeros_like(P)); return fix(Soup(g.P, g.N * np.sign(((g.P - mg.P) * g.N).sum(-1).mean()), g.U))

# ---- Exhausts and floor ----
class Twin:
    """Two exhausts, one on each side, built from one description of the left one. Used like exhaust.System."""
    def __init__(s, **k):
        m = lambda q: tuple(np.array(q, float) * [1, -1, 1]); r = dict(k); r['tips'] = [m(t) for t in k['tips']]; r['run'] = [m(q) for q in k.get('run', ())]; r['hang'] = [(m(q), z) for q, z in k.get('hang', ())]
        if k.get('can'): a, b, c = k['can']; r['can'] = (m(a), m(b), c)
        s.two = System(**k), System(**r); s.tips = s.two[0].tips + s.two[1].tips; s.slash, s.r, s.oval, s.deep = s.two[0].slash, s.two[0].r, s.two[0].oval, s.two[0].deep
    def around(s, *q): [e.around(*q) for e in s.two]
    def pierce(s, q, **k): return s.two[1].pierce(s.two[0].pierce(q, **k), **k)
    def tailpipes(s): return [t for e in s.two for t in e.tailpipes()]
    def soot(s, O): System.soot(s, O)
    def build(s, add):
        got = {}
        for e in s.two: e.build(lambda n, q, m: got.setdefault(n, ([], m))[0].append(q))
        for n, (q, m) in got.items(): add(n, cat(*q), m)
def floor_plate(x0, x1, half, z0, z1, pipes, top, w=.010):
    """Floor with a channel cut into its underside for every pipe. pipes: (from, to) across the car, from right to left."""
    k = [(-half, z0)]; r = []
    for a, b in pipes: k += [(a, z0), (a, top), (b, top), (b, z0)]; r = [(b + w, z1), (b + w, top + w), (a - w, top + w), (a - w, z1)] + r
    return extrude(k + [(half, z0), (half, z1)] + r + [(-half, z1)], x0, x1, 0, 'yz')
