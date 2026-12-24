"""Inside of an Causse: lining, door skins, shelf under the windows, cage and floor follow the skin of the car; seats come from number 17, the people
from crew.py. Every car draws its own dashboard and steering wheel."""
import sys, types
sys.modules.setdefault('car_brand', types.ModuleType('car_brand'))     # the badges of number 17 want the kit of its own maker; its seats do not need them
import car_interior as CI
import crew, crewstyle
from bolton import *
CI.add = add

class Cabin:
    def __init__(s, S, panes, wheel, dy=.37, dx=0., dz=0.):
        """panes: outlines of all windows, each with the width of its black border: the lining covers that border from inside. wheel: x, height, tilt of the steering wheel. dx, dz: how far the seats stand from where number 17 has them."""
        s.S, s.K, s.panes, s.over, s.wheel, s.dy, s.dx, s.dz = S, S.SKIN, [f for f, _ in panes], [w for _, w in panes], wheel, dy, dx, dz; CI.DY = dy; s.C = caster(S); s.fold = lambda x: float(np.interp(-x, -S.FOOT[:, 0], S.FOOT[:, 2]))
    def Q(s, u, v, d): p, n = s.K(np.atleast_1d(np.asarray(u, float)), np.atleast_1d(np.asarray(v, float))); return p - n * d     # point d inside the skin
    def side(s, x, z, d): p, n = s.C.side(x, z); return p - n * d
    def roof(s, x, y, d): p, _ = s.C.top(x, y); return np.array([p[0], y, p[2] - d])

    def lining(s, cards, foot=.915, v=16.7, depth=.017, end=None):
        """Headlining and pillars. cards: outlines of the door skins in the side view."""
        q = s.K.sheet(.030); up, low = q.split(lambda p, u: v - u[:, 1]); up, _ = up.split(lambda p, u: foot - p[:, 2]); f_ = lambda f, w: (lambda p, u: f(p, u) + w)
        if end is not None: up, _ = up.split(lambda p, u: end - p[:, 0])     # nothing behind the bulkhead
        for f, w in zip(s.panes, s.over): _, up = up.split(f_(f, w))
        up = fewer(up, 7, .0008, 3); e = on_line(up.edges(), lambda p, u: np.minimum.reduce([np.abs(f(p, u) + w) for f, w in zip(s.panes, s.over)]), .012); add('lining', cat(up.offset(-depth).flip(), wall((e[0] - e[1] * .006, e[1], e[2]), along=depth - .006)).both(), 'lining'); s.low = low; out = []
        for poly in cards:
            d, _ = low.split(lambda p, u: s.S.when(p[:, 1] > .42, np.maximum(poly_sdf(p[:, [0, 2]], poly, .02), u[:, 1] - 13))); d = fewer(d, 7, .0008, 3); c = d.offset(-.048).flip(); m = np.array(poly); mid = m.mean(0); inner_ = mid + (m - mid) * .84; P = c.P.reshape(-1, 3).copy(); P[:, 1] -= .012 * smooth(.012, 0, np.abs(poly_sdf(P[:, [0, 2]], inner_, .05))); out.append(Soup(P, c.N, c.U))
        s.cards = out
    def shelf(s, x0, x1, u0, n=36, m=22, drop=.150):
        """Flocked ledge under all the windows, from the doors round to the tail; it hides the back of the outer skin."""
        F, S = s.fold, s.S; G = [np.array([s.side(x, F(x) + .030, .0175), s.side(x, F(x) + .010, .026), s.roof(x, abs(s.side(x, F(x) - .02, .03)[1]) - .016, .033), s.side(x, F(x) - .055, .040), s.side(x, F(x) - .105, .050), s.side(x, F(x) - drop, .056)]) for x in np.linspace(x0, x1, n)]
        for g in G: g[1:, 1] = np.minimum(g[1:, 1], np.minimum.accumulate(g[:, 1])[:-1] - .002)     # never undercut, seen from above
        for u in (np.linspace(u0, s.K.K - 1, m) if m else []): G.append(np.array([s.Q(u, v, d)[0] for v, d in ((17.05, .0175), (16.6, .026), (14.6, .036), (12, .042), (10.4, .050), (9.2, .056))]))
        G = np.array(G); g = grid(G) if not m else None
        if m: G[-1, :, 1] = 0; g = grid(G)
        return Soup(g.P, g.N * np.sign(((np.array([-.4, 0, 1.1]) - g.P) * g.N).sum(-1).mean()), g.U).both()
    def houses(s, i=1, y0=.452):
        """Rear wheel houses as seen from inside."""
        cx, cz, R = s.S.ARCH[i]; th = np.radians(np.linspace(-20, 200, 41)); r = R + .066; m = lambda y, r: np.stack([cx + np.cos(th) * r, np.full(41, y), cz + np.sin(th) * r], 1); return cat(fix(grid(np.stack([m(.80, r), m(.60, r), m(y0, r)], 1), np.stack([np.cos(th), 0 * th, np.sin(th)], 1)[:, None].repeat(3, 1))), fix(grid(np.stack([m(y0, .01), m(y0, r)], 1), np.tile([0, -1., 0], (41, 2, 1))))).both()

    def cage(s, hx, u_a, stay, top_v=(22.5, 22.6), cant_u=(8.6, 10.6), header=(.03, .04, .045), foot_x=.585, foot_y=.700, r=.0195, d=.045, tail=()):
        """Welded cage that follows the roof and the pillars from inside. hx: main hoop, u_a: rib of the windscreen pillar, stay: foot of the stays behind."""
        L = lambda k, q: [np.asarray(v, float) * [1, k, 1] for v in q]; side, roof, Q = s.side, s.roof, s.Q; y = foot_y; f = s.fold(hx); zt = roof(hx, .43, d)[2]; hoop = [(hx, y, .270), (hx, y + .006, .820), side(hx, f + .10, .066), side(hx, f + .21, .056), side(hx, zt - .085, .052), roof(hx, .430, d), roof(hx, .260, d), roof(hx, 0, d)]; a, b, c = header
        fr = [roof(a, .430, d), roof(b, .25, d), roof(c, 0, d)]; pil = [(foot_x, y - .004, .270), (foot_x + .005, y + .002, .800), *Q([u_a] * 4, [16.7, 18.2, 19.8, 21.4], .052), fr[0] + [-.04, .035, -.012]]; cant = [pil[-1], *Q(cant_u, top_v, d + .004), side(hx, zt - .085, .052) + [0, -.030, .035]]; bent, st = [], []; sx, sy, sz = stay
        for k in (1, -1): bent += [L(k, pil), L(k, cant)]; st += [L(k, [(hx - .01, .500, zt - .025), (sx, sy, sz)]), L(k, [(foot_x + .003, y, .360), (hx, y, .760)]), L(k, [(foot_x + .005, y + .002, .760), (hx, y, .380)]), L(k, [pil[-2], (foot_x + .007, y + .002, .600)]), L(k, [(hx, y, .300), (sx + .17, .560, .560)])]
        j, k = roof(hx, .45, d), roof(a - .01, .42, d); bent += [hoop + L(-1, hoop[:-1][::-1]), fr + L(-1, fr[:-1][::-1])]; m = np.array([1, -1, 1.]); st += [[j, k * m], [j * m, k], [(hx, y, .900), (hx, -y, .900)], [(hx, .52, zt - .025), (hx, -y + .010, .340)], [(hx, -.52, zt - .025), (hx, y - .010, .340)], [(sx + .02, sy, sz + .02), (hx - .01, -.500, zt - .025)], [(sx + .02, -sy, sz + .02), (hx - .01, .500, zt - .025)], [(foot_x + .007, y + .002, .800), (foot_x + .007, -y - .002, .800)], [(sx, sy + .06, sz), (sx, -sy - .06, sz)], *tail]; gus = []
        for k in (1, -1):
            for o, a, b in (((hx, y, .900), (0, 0, 1), (0, -1, 0)), ((hx, y, .900), (0, 0, -1), (0, -1, 0)), ((foot_x + .007, y, .800), (0, 0, -1), (0, -1, 0))): o, a, b = np.array(o) * [1, k, 1], np.array(a, float), np.array(b, float) * [1, k, 1]; tri = np.array([o, o + a * .105, o + b * .105]); n = np.cross(tri[1] - tri[0], tri[2] - tri[0]); n /= np.linalg.norm(n); gus += [Soup([tri + n * .0015], [np.tile(n, (3, 1))], np.zeros((1, 3, 2))), Soup([(tri - n * .0015)[::-1]], [np.tile(-n, (3, 1))], np.zeros((1, 3, 2)))]
        add('cage', cat(*[tube(q, r, 11) for q in st], *[tube(curve(q, 40), r, 11) for q in bent], *gus), 'cage')
    def seats(s, pad='fabric', shell='carbon'):
        sh, ins, rl = zip(*[tuple(q.move(s.dx, 0, s.dz) for q in CI.seat(k)) for k in (1, -1)]); fl = .236 if s.dz > -.03 else .206; rl = [Soup(np.stack([q.P[..., 0], q.P[..., 1], np.maximum(q.P[..., 2], fl)], -1), q.N, q.U) for q in rl]; add('seat_shell', cat(*sh), shell); add('seat_pad', cat(*ins), pad); add('seat_rails', cat(*rl), 'alu'); return sh[0]
    def people(s, shell, atlas): crew.build(add, s.dy, move=(s.dx, 0, s.dz), atlas=atlas, shell=shell); CI.arms()
    def pedals(s, x=.780, floor=.262):
        ped = []; D = s.dy
        for y, z, h in ((.100, .405, .080), (.005, .405, .080), (-.095, .385, .150)): ped.append(box(x, D + y, z, .010, .054, h, .003)); ped += [box(x - .006, D + y, z - h / 2 + .012 + k * (h - .024) / 4, .004, .044, .003) for k in range(5)]; ped.append(tube([(x + .006, D + y, z + h * .3), (x + .060, D + y, z + .10), (x + .070, D + y, z + .20)], .008, 8))
        add('pedals', cat(*ped, box(x - .035, -D, .330, .012, .42, .19, .003), box(x - .23, D, floor, .46, .44, .006, .002), box(x - .38, -D, floor, .52, .44, .006, .002), box(x - .065, .595, .385, .010, .07, .14, .003)), 'alu')
    def levers(s, gear, brake_, knob_r=.0235):
        """Tall sequential lever near the wheel and upright handbrake. gear, brake_: (foot x, y, top x, y, z)."""
        gx, gy, tx, ty, tz = gear; bx, by, cx, cy, cz = brake_; p = curve([(gx, gy, .430), (gx + .008, gy + .006, .43 + (tz - .43) * .42), ((gx + tx) / 2 + .01, (gy + ty) / 2 + .004, .43 + (tz - .43) * .78), (tx, ty, tz)], 18); q = curve([(bx, by, .420), (bx + (cx - bx) * .40, by + (cy - by) * .4, .42 + (cz - .42) * .46), (cx, cy, cz)], 16)
        add('levers', cat(tube(p, np.linspace(.0110, .0085, len(p)), 12), box(gx, gy, .435, .085, .050, .050, .010), tube([(gx - .02, gy - .004, .450), (-.30, gy * .6, .405)], .0065, 8), tube(q, .0100, 12), box(bx, by, .425, .110, .040, .045, .008), tube([(cx + .006, cy, cz - .115), (cx + .018, cy + .001, cz - .025)], .0045, 8)), 'alu')
        d = np.array([cx - bx, cy - by, cz - .42]); d /= np.linalg.norm(d); e = np.array([cx, cy, cz]); add('knobs', cat(lathe([(0, .030), (.012, .028), (.020, .020), (knob_r, .006), (knob_r * .95, -.010), (.013, -.026), (.010, -.030)], 20).rot('x', 90).move(tx, ty, tz + .012), tube([e - d * .125, e - d * .060, e, e + d * .008], [.0165, .0178, .0165, .0100], 14)), 'rubber')
    def steering(s, spokes=3, flat=.010, slots=True, rim='suede', mark='white', r=.0158):
        """Steering wheel round its own centre, axis along x: rim, double spokes, a boss with the emblem."""
        a = np.linspace(0, 2 * math.pi, 53)[:-1]; rr = .165 - flat * smooth(.70, 1, -np.sin(a)); add('steer_rim', tube(np.stack([0 * a, np.cos(a) * rr, np.sin(a) * rr], 1), r, 12, closed=True), rim); k = np.linspace(-.075, .075, 5); em = relief(emblem(.040, .012), .0020, .0003); face = lambda q, x: Soup(np.stack([x - q.P[..., 2], -q.P[..., 0], q.P[..., 1]], -1), np.stack([-q.N[..., 2], -q.N[..., 0], q.N[..., 1]], -1), q.U)
        add('steer_mark', cat(tube(np.stack([k * 0, np.sin(k) * .1652, np.cos(k) * .1652], 1), r + .0008, 12), fix(face(em, -.0355 + .0))), mark); out = []
        for g in ((270, 14, 166) if spokes == 3 else (0, 180) if spokes == 2 else (35, 145, 235, 305)):
            for o in ((-.0135, .0135) if slots else (0,)):
                p = np.array([[.038 * smooth(.148, .055, q) - .002 * 0, o * (1.0 - .25 * (q - .03) / .12), q] for q in np.linspace(.024, .160, 9)]); out.append(bar(p, .0060 if slots else .016, .0022, .5, 8, up=(1, 0, 0)).rot('x', 90 - g))
        add('steer_hub', cat(*out, s._boss()), 'black_gloss'); add('steer_buttons', cat(*[lathe([(0, .010), (.0065, .009), (.0075, 0)], 10).rot('z', 90).move(.030, y, z) for y, z in ((.062, .030), (-.062, .030), (.058, -.026), (-.058, -.026))]), 'red')
    def _boss(s): # towards the driver is -x: face plate with a ring, then the column going away
        q = lathe([(0, .0350), (.0275, .0350), (.0290, .0375), (.0310, .0375), (.0325, .0350), (.0440, .0290), (.0470, .0250), (.0470, .0120), (.0300, .0040), (.0280, -.150)], 28); P = np.stack([-q.P[..., 1], q.P[..., 0], q.P[..., 2]], -1); N = np.stack([-q.N[..., 1], q.N[..., 0], q.N[..., 2]], -1); return fix(Soup(P, N, q.U))
    def screens(s, g, t, lean=.17):
        """The two pictures the game draws: driver's display g = (x, z0, z1, width) and trip meter t = (x, y, z0, z1, width)."""
        x, z0, z1, w = g; D = s.dy; add('gauge_face', fix(grid(np.array([[[x - .010, D + w / 2, z0], [x + .004, D + w / 2, z1]], [[x - .010, D - w / 2, z0], [x + .004, D - w / 2, z1]]]), np.tile([-.985, 0, lean], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), 'gauge')
        x, y, z0, z1, w = t; add('trip_face', fix(grid(np.array([[[x, y + w / 2, z0], [x, y + w / 2, z1]], [[x, y - w / 2, z0], [x, y - w / 2, z1]]]), np.tile([-1., 0, 0], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), 'trip')
def shift(names, x=0., y=0., z=0.):
    for n in names: q, m = PARTS[n]; PARTS[n] = (q.move(x, y, z), m)
def disc(r, h, n=18, chamfer=.0015): return lathe([(0, h), (r - chamfer, h), (r, h - chamfer), (r, h - chamfer), (r, -.002)], n)
def facing(q, x, y, z, lean=0): return q.rot('z', 90).rot('y', lean).move(x, y, z)     # a part made along +y looks back at the crew
def toggle(x, y, z, up=1): return tube([(x - .004, y, z), (x - .012, y, z + .004 * up), (x - .024, y, z + .011 * up)], [.0022, .0024, .0036], 8)
NUT = cat(disc(.0088, .003, 6, .001), lathe([(.0055, .009), (.0062, .003)], 12))
def knob(r=.0125): return cat(disc(r, .012, 18), disc(r * .76, .016, 18))
def bottle(x, y, z, r=.050, l=.18): k = r / .050; return lathe([(0, -l), (.042 * k, -l * .95), (r, -l * .82), (r, l * .72), (.038 * k, l * .87), (.016, l * .94), (.016, l), (0, l)], 26).rot('z', 90).move(x, y, z)
