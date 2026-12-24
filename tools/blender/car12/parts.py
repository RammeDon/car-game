"""Number 12: everything bolted to the shell. Wheels, brakes, tail wing, roof scoop, lamps on the bonnet, mirrors, flaps, exhaust, underbody, badges."""
import body as B
import shape as S
from body import A, BASE, DARK, EX, SIGNAL
from bolton import *
from exhaust import notched
from shape import ARCH, FACE, RW, TF, WB

def wheel():
    """8 x 16 rim: ten thin stalks from the hub that fork halfway, twenty where they reach the rim."""
    tyre(RW, .1120); sp = []; f = np.linspace(0, 1, 9)
    for k in range(10):
        a0 = math.radians(36 * k); r = .040 + .050 * f; sp.append(bar(np.stack([np.sin(a0) * r, .0660 + .004 * f, np.cos(a0) * r], 1), .0088 - .0012 * f, .0105, .45, 10))
        for sg in (1, -1): r = .082 + f * .106; a = a0 + sg * math.radians(9.2) * smooth(-.15, .85, f); y = .0700 + .0150 * f ** 1.5; sp.append(bar(np.stack([np.sin(a) * r, y, np.cos(a) * r], 1), .0052 + .0030 * smooth(.80, 1, f), .0085 - .0015 * f, .45, 10))
    hub = lathe([(.0270, .0620), (.0290, .0755), (.0330, .0780), (.0400, .0770), (.0445, .0730), (.0560, .0715), (.0640, .0690), (.0660, .0600), (.0660, .0350)], 40); add('rim', cat(barrel(.1030), hub, *sp), 'rim_titan')
    cap, em = centre(.0790, .0245, .038); holes = brake(.156, colour='gold', pots=2); add('nuts', cat(nuts(5, .0520, .0705, 18), em), 'steel'); q, m = PARTS['tyre']; PARTS['tyre'] = (cat(q, holes[0], cap), m); add('disc_holes', words(RW, .1120), 'mark_white'); legs(.46, (-.018, -.190, .340)); cups(S, caster(S), (-.018, -.190, .340))

def wing():
    """Tall and narrow: two legs that grow out of the corners of the boot, a main plane that falls to the middle, a smaller one below."""
    ys = np.linspace(-.765, .765, 37); fall = lambda y: 1 - np.clip(1 - np.abs(y) / .62, 0, 1) ** 1.0; main = plane(ys, lambda y: (-1.838 - .010 * fall(y), 1.392 + .030 * fall(y), .290 - .020 * fall(y), -11), .095, .060, 20); low = plane(np.linspace(-.640, .640, 15), lambda y: (-1.880, 1.205, .180, -8), .10, .05, 12); flap = plane(ys, lambda y: (-2.118 - .010 * fall(y), 1.462 + .030 * fall(y) - .016, .072, -34), .10, .03, 9)
    leg = rounded([(-1.742, .960), (-1.985, .960), (-2.000, 1.040), (-2.030, 1.180), (-2.132, 1.330), (-2.098, 1.424), (-1.868, 1.378), (-1.842, 1.250), (-1.795, 1.090)], [.0, .0, .03, .06, .02, .02, .02, .06, .05]); hole = rounded([(-1.838, 1.075), (-1.955, 1.075), (-1.975, 1.165), (-1.885, 1.165)], .014); from shapely.geometry import Polygon
    end = rounded([(-1.800, 1.355), (-1.905, 1.262), (-2.120, 1.262), (-2.215, 1.345), (-2.222, 1.512), (-2.150, 1.520), (-1.845, 1.438)], [.03, .05, .03, .03, .015, .03, .03]); legs_ = cat(*[extrude(leg, s * .640 - .0075, s * .640 + .0075, .0035) for s in (1, -1)]); plates = cat(*[extrude(end, s * .765 - .0055, s * .765 + .0055, .0025) for s in (1, -1)])
    side = np.abs(plates.N[..., 1].mean(1)) > .5; l, r = side & (plates.P[..., 1].mean(1) > 0), side & (plates.P[..., 1].mean(1) < 0); sub = lambda q, m: Soup(q.P[m], q.N[m], q.U[m]); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2))
    add('wing', cat(A.on(main, 'blade'), flat(low, DARK), flat(flap, DARK), flat(legs_, DARK), A.on(sub(plates, l), 'plateL'), A.on(sub(plates, r), 'plateR'), flat(sub(plates, ~side), DARK)), 'paint')
    add('wing_bolts', cat(*[bolt().rot('x', -90 * s).move(x, s * (y + .0055), z) for s in (1, -1) for y, x, z in ((.765, -1.875, 1.400), (.765, -2.060, 1.420), (.640 + .002, -1.905, 1.205), (.640 + .002, -2.000, 1.215))]), 'steel')

def top_details():
    C = caster(S); on = lambda P, off=0.: np.array([[C.top(x, y)[0] * [1, np.sign(y) or 1, 1] + [0, 0, off] for x, y in r] for r in P])
    # Roof scoop: low, wide, a fold in the middle like the bonnet, open to the front
    xs, ys = np.linspace(-.640, -.235, 24), np.linspace(-.200, .200, 33); X, Y = np.meshgrid(xs, ys, indexing='ij'); base = on(np.stack([X, Y], -1)); taper = .110 + .090 * smooth(-.66, -.24, X); h = smooth(taper, taper - .034, np.abs(Y)) * (.050 * smooth(-.655, -.300, X) + .010 * np.clip(1 - np.abs(Y) / .10, 0, 1) * smooth(-.60, -.30, X)); o = base.copy(); o[..., 2] += h - .0008; fr = o[-1]; inn = fr * [1, .95, 1] - [.004, 0, .006]; inn[:, 2] = np.maximum(inn[:, 2], base[-1][:, 2] + .003); lip = fix(grid(np.stack([fr, inn], 0), np.tile([1., 0, 0], (2, 33, 1)))); add('roofvent', A.charted(cat(fewer(fix_up(grid(o)), 5, .0004, 2), lip)), 'paint'); t = grid(np.stack([inn, inn + [-.12, 0, -.008]], 0)); add('roofvent_in', cat(t, t.flip(), box(-.350, 0, base[-1][16, 2] + .018, .008, .33, .048), *[box(-.262, y, base[-1][16, 2] + .020, .050, .004, .044) for y in (-.062, .062)]), 'black_plastic')
    pins = [sit(PIN, C.top(x, y), s) for x, y in ((1.880, .430), (1.010, .600)) for s in (1, -1)] + [sit(PIN, C.top(-2.055, .560), s) for s in (1, -1)]; add('pins', cat(*pins), 'alu'); w = wipers(C, ((.080, .560), (-.540, -.060)), .960, .982) + aerials(C, (-.80, .22), (-.86, -.20)) + [sit(box(0, 0, .005, .026, .018, .010, .004), C.top(1.06, .20), s) for s in (1, -1)]; add('wipers', cat(*w), 'black_plastic')

PODS = []; WIPERS = ((.080, .950, .520), (-.540, .950, .520))
def pods():
    """Four lamps in one flat tray on the nose, in two steps: the outer pair larger and further back."""
    C = caster(S); body, refl, glass = [], [], []
    for y, r, x, up in ((.150, .0720, 1.955, .078), (.375, .0840, 1.895, .092)):
        z = C.top(x - .05, y)[0][2] + up; PODS.append((x + .014, y, z)); c, m, g = spot(x, y, z, r); body.append(c); refl.append(m); glass.append(g); f = C.top(x - .075, y)[0]; body += [bar([(x - .045, y, z - r * .8), (x - .060, y, (z + f[2]) / 2 - .012), (x - .078, y, f[2] + .006)], [.026, .022, .030], [.010, .008, .008], .5, 12, up=(1, 0, .2)), *[bolt(.006, .005).rot('x', 0).move(x - .10, y + k, f[2] + .012) for k in (-.017, .017)]]
        for k in range(3): body.append(box(0, 0, r * 1.10, .0120, .0100, .0060, .002, 1).rot('x', 30 + 120 * k).move(x + .008, y, z))
    # A slim bar joins the brackets
    q = [C.top(x, y)[0] + [0, 0, .030] for x, y in ((1.885, .010), (1.880, .150), (1.850, .290), (1.820, .400), (1.795, .455))]; body.append(tube(curve(q, 20), .0095, 9)); add('pod_body', cat(*body).both(), 'black_gloss'); add('pod_reflector', cat(*refl).both(), 'chrome'); add('pod_glass', cat(*glass).both(), 'lens')

def trim():
    C = caster(S); h, g = mirror(.520, .905, 1.000, .100, .056, .100, .24, .55); add('mirrors', h.both(), 'paint', DARK); add('mirror_glass', g.both(), 'mirror'); f0, f1 = C.side(.545, .885)[0], C.side(.600, .868)[0]; add('mirror_arm', cat(bar([f0 + [0, -.006, 0], (.545, .800, .940), (.550, .845, .968)], [.017, .012, .014], [.007, .006, .007], .6, 12, up=(0, 0, 1)), bar([f1 + [0, -.006, 0], (.588, .805, .938), (.575, .850, .966)], [.012, .009, .010], [.006, .005, .006], .6, 12, up=(0, 0, 1))).both(), 'black_plastic')
    # Door handles in line with the shoulder: a flat bar over a dark trough
    dk, hd = [], []; th = np.linspace(0, 2 * math.pi, 29)
    for x in (-.215, -.905):
        z = S.crease(x) - .036; p, n = C.side(x, z); oval = np.array([C.side(x + .078 * np.sign(math.cos(t)) * abs(math.cos(t)) ** .7, z - .003 + .022 * np.sign(math.sin(t)) * abs(math.sin(t)) ** .8)[0] for t in th]) + n * .0009; mid = C.side(x, z - .003)[0] + n * .0009; dk += [fix(Soup(np.stack([np.tile(mid, (28, 1)), oval[:-1], oval[1:]], 1), np.tile(n, (28, 3, 1)), np.zeros((28, 3, 2)))), tube(oval[:-1], .0018, 5, closed=True)]
        hd.append(bar(curve([C.side(x + q, z + .001)[0] + C.side(x + q, z)[1] * k for q, k in ((-.080, .002), (-.064, .012), (-.02, .017), (.02, .017), (.064, .012), (.080, .002))], 18), .0085, .0048, .6, 10, up=tuple(n)))
    add('handle_well', cat(*dk).both(), 'black_gloss'); add('handles', cat(*hd).both(), 'paint', SIGNAL); add('repeater', sit(bar([(-.034, 0, .002), (-.028, 0, .006), (.028, 0, .006), (.034, 0, .002)], .0075, .004, .5, 10, up=(0, 0, 1)), C.side(.735, S.crease(.735) + .022)).both(), 'lens_orange')
    bl = []
    for i, (cx, cz, R) in enumerate(ARCH):
        for a in np.radians(np.linspace(6, 174, 10)): bl.append(sit(bolt(.0042, .0030), C.side(cx + math.cos(a) * (R + .026), cz + math.sin(a) * (R + .026))))
    for x in np.linspace(-.78, .76, 8): bl.append(sit(bolt(.0042, .0030), C.side(x, S.sill(x) - .058)))
    add('bolts', cat(*bl).both(), 'steel'); flaps(((.898, .600, .888, .350), (-1.722, .600, .886, .360)), 'black_plastic')
    add('tow', cat(eye(2.120, .270, .236, 1), eye(-2.115, .300, .330, -1)), 'red'); EX.build(add)
    # Number plates, badges, name plates
    q = lambda x, sg, y, z, w, h, k, lean: Soup(*[getattr(fix(grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), a) for a in 'PNU']); pl = lambda s, k: Soup(s.P, s.N, np.stack([k[0] + s.U[..., 0] * k[2], k[1] + s.U[..., 1] * k[3]], -1)); xb = C.back(0, .757)[0][0]
    add('plates', cat(pl(q(xb + .008, -1, 0, .757, .46, .100, 0, -.004), PLATE_UV), pl(q(2.112, 1, 0, .290, .36, .056, 0, .0), PLATE_UV)), 'paint'); add('plate_back', cat(box(2.104, 0, .290, .010, .372, .064, .002), box(2.080, .12, .290, .05, .02, .02), box(2.080, -.12, .290, .05, .02, .02)), 'black_plastic')
    m1, e1 = place_badge(C.front(0, .624), .080, lift=.0006); m2, e2 = place_badge(C.back(0, .920), .080, lift=.0006); zt = .918; add('emblem_metal', cat(m1, m2, place_text(C.back, .195, zt, 'OROSHI', .027), place_text(C.back, -.200, zt, 'NOWAKI', .027)), 'chrome'); add('emblem_enamel', cat(e1, e2), 'black_gloss')
PLATE_UV = (.9205, .2985, .0670, .0100)

def under():
    guard = extrude([(2.055, .212), (1.920, .178), (1.10, .166), (1.10, .178), (1.910, .192), (2.050, .226)], -.44, .44, .002); add('guard', cat(guard, *[box(1.50, y, .1620, .76, .020, .008, .003) for y in (-.28, -.09, .09, .28)]), 'alu')
    strakes = [extrude([(-1.80, .205), (-2.120, .232), (-2.135, .362), (-1.80, .335)], y - .0035, y + .0035, 0) for y in (-.300, -.17, -.05, .07, .19, .44, .56)]
    add('floor', cat(notched(-.880, .120, -.74, .74, .188, .240, -.100, .100, .300), box(.495, 0, .214, .76, 1.48, .05), box(.126, 0, .270, .012, .24, .08), *[box(0, y, .30, 1.66, .10, .14) for y in (-.69, .69)], box(WB, 0, .37, .84, .70, .34), box(-WB, 0, .440, .82, .76, .22), box(-WB, .080, .285, .32, .28, .12, .040), tube([(-WB, .21, .285), (-WB, .37, .300)], .042, 10), box(-.960, .220, .290, .06, .33, .07, .010), box(-.960, -.285, .290, .06, .21, .07, .010),
        box(1.86, 0, .31, .34, 1.16, .15), box(-1.850, 0, .425, .38, 1.08, .014), box(-1.870, .150, .325, .46, .82, .17, .030), box(-1.86, -.606, .330, .40, .012, .16), *strakes), 'black_plastic')
    # Splitter: a flat blade under the nose that follows the bumper
    u = np.linspace(0, 6.4, 46); P, N = S.SKIN(u, np.full(46, 1.4)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .206 + .010 * smooth(1.9, 1.6, P[:, 0]); o = smooth(6.1, 4.8, u) * .034 - .003; prof = [(-.040, .006), (0, .007), (.92, .005), (1., .002), (1., -.003), (.92, -.006), (-.040, -.006)]; add('splitter', outward(grid(np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1)), (1.0, .3, .206)).both(), 'black_plastic')

def build(): wheel(); wing(); top_details(); pods(); trim(); under()
