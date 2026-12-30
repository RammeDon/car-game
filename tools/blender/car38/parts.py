"""Number 38: everything bolted to the shell. Wheels, brakes, the low lip on the tail, scoops in bonnet and flanks, four lamps on the bonnet, mirrors, one
pipe on each side, underbody, badges."""
import body as B
import shape as S
from body import A, BASE, DARK, EX, SIGNAL
from signs import *
from bolton import *
from shape import ARCH, RW, TF, WB

TOP = (-.018, -.190, .330)
def wheel():
    """8 x 16 rim, cast and painted: five broad arms, a long window in each, a ring that ties them to the rim."""
    tyre(RW, S.TYRE / 2, n=34); r = np.linspace(.046, .1840, 9); f = np.linspace(0, 1, 9); y = .0700 + .0220 * np.sin(f * math.pi * .55); o = .0165 + .0110 * f; sp = [bar(np.stack([k * o, y, r], 1), .0085 + .0030 * np.abs(2 * f - 1) ** 3, .0115, .45, 14, up=(0, 1, 0)) for k in (1, -1)]
    sp += [bar(np.stack([[-.018, .0720, .0640], [.018, .0720, .0640]]), .0110, .0100, .5, 10, up=(0, 1, 0)), bar(np.stack([[-.028, .0900, .1760], [.028, .0900, .1760]]), .0120, .0095, .5, 10, up=(0, 1, 0)), bar(np.stack([0 * r[1:-1], y[1:-1] - .0105, r[1:-1]], 1), .012 + .010 * f[1:-1], .0030, .5, 8, up=(0, 1, 0))]
    hub = lathe([(.0240, .0700), (.0255, .0850), (.0290, .0875), (.0470, .0865), (.0600, .0820), (.0680, .0750), (.0700, .0640), (.0700, .0340)], 42); add('rim', cat(barrel(.1050, n=56), hub, ring(cat(*sp), 5, 'y', 0), ring(bolt(.0034, .0032, False).rot('x', -90).move(.1900, .0935, 0), 15, 'y', 12)), 'rim_cream')
    cap, em = centre(.0885, .0205, .034); holes = brake(.156, .026, 2, 'gold', height=.066); add('nuts', cat(nuts(5, .0500, .0815, 36, .0090), em), 'steel'); q, m = PARTS['tyre']; PARTS['tyre'] = (cat(q, holes[0], cap), m); add('disc_holes', words(RW, S.TYRE / 2), 'mark_white'); legs(.45, TOP, 'yellow'); cups(S, caster(S), TOP)

def wing():
    """A lip rather than a wing: it lies low over the end of the boot and bends down into it at both sides."""
    C = caster(S); fz = lambda x, y: float(C.top(x, y)[0][2]); half = [(.735, fz(-2.02, .735) - .024, -1.945, .190, 0), (.722, fz(-2.02, .722) + .030, -1.980, .215, -3), (.655, fz(-2.05, .655) + .066, -2.050, .235, -8), (.480, fz(-2.1, .48) + .084, -2.100, .240, -11), (.240, fz(-2.1, .24) + .090, -2.125, .240, -12), (0, fz(-2.1, .01) + .092, -2.132, .240, -12)]
    path = [(-a, *r) for a, *r in half] + half[-2::-1]; w = hoop_wing(path, 16, .125, .040); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2)); up = w.N[..., 2].mean(1) > .25; sub = lambda m: Soup(w.P[m], w.N[m], w.U[m]); side = np.abs(w.N[..., 1].mean(1)) > .72; pos = w.P[..., 1].mean(1) > 0
    st = [bar([(-2.150, k * y, fz(-2.15, y) - .006), (-2.170, k * y, fz(-2.15, y) + .040), (-2.190, k * y, fz(-2.15, y) + .096)], [.050, .042, .048], .0050, .5, 12, up=(1, 0, 0)) for k in (1, -1) for y in (.330,)]
    add('wing', cat(A.on(sub(~side & up), 'blade'), A.on(sub(side & pos), 'left'), A.on(sub(side & ~pos), 'right'), flat(sub(~side & ~up), DARK), flat(cat(*st), DARK)), 'paint')

PODS = []; WIPERS = ((.080, .968, .500), (-.540, .968, .500))
def top_details():
    C = caster(S); p, d = scoop(C, 1.560, 1.020, 0., lambda t: .150 - .035 * t, lambda t: .050 * (1 - t) ** 1.1, rake=.6, n=(20, 25), lip=.007, square=5., flat=.15); q, e = scoop(C, -.175, -.500, 0., lambda t: .135 - .045 * t, lambda t: .038 * (1 - t) ** 1.0, rake=.5, n=(14, 19), lip=.006, deep=.10, square=5.); add('bonnet_scoop', A.on(p, 'top'), 'paint'); add('roofvent', A.on(q, 'top'), 'paint')
    # The scoops in the flanks feed the rear brakes
    f, g = scoop(C, -.648, -.985, .668, lambda t: .092 - .026 * t, lambda t: .056 * (1 - t) ** .85, rake=.7, n=(20, 23), lip=.007, deep=.12, square=5., side=True); add('flank_scoops', cat(A.on(f, 'left'), A.on(f.mirror(), 'right')), 'paint')
    vn = [box(-.690, float(C.side(-.69, z)[0][1]) + .018, z, .030, .046, .0036, .0012, 1) for z in (.625, .668, .711)]; add('roofvent_in', cat(d, e, g.both(), *bars_in(C, 1.500, 0, .130, .036, 3), *bars_in(C, -.215, 0, .115, .024, 3), cat(*vn).both()), 'black_plastic')
    pins = [sit(PIN, C.top(x, y), s) for x, y in ((1.880, .440), (.940, .570)) for s in (1, -1)] + [sit(PIN, C.top(-2.240, .470), s) for s in (1, -1)]; add('pins', cat(*pins), 'alu')
    w = wipers(C, ((.080, .570), (-.540, -.050)), .974, .996) + aerials(C, (-.74, .22), (-.80, -.20)) + [sit(box(0, 0, .005, .026, .018, .010, .004), C.top(.98, .27), s) for s in (1, -1)]; add('wipers', cat(*w), 'black_plastic')
def pods():
    """Four lamps in a row on the edge of the bonnet, the way it was done before anybody measured the wind."""
    C = caster(S); body, refl, glass = [], [], []
    for y, r, x, up in ((.135, .0720, 2.010, .076), (.330, .0760, 1.965, .082)):
        z = C.top(x - .05, y)[0][2] + up; PODS.append((x + .014, y, z)); c, m, g = spot(x, y, z, r, 34); body.append(c); refl.append(m); glass.append(g); f = C.top(x - .075, y)[0]; body += [bar([(x - .045, y, z - r * .8), (x - .060, y, (z + f[2]) / 2 - .012), (x - .078, y, f[2] + .006)], [.026, .022, .030], [.010, .008, .008], .5, 12, up=(1, 0, .2)), bolt(.006, .005).move(x - .10, y - .017, f[2] + .012), bolt(.006, .005).move(x - .10, y + .017, f[2] + .012)]
        body += [box(0, 0, r * 1.10, .0120, .0100, .0060, .002, 1).rot('x', 30 + 120 * k).move(x + .008, y, z) for k in range(3)]
    q = [C.top(x, y)[0] + [0, 0, .028] for x, y in ((1.925, .010), (1.920, .135), (1.900, .240), (1.880, .330), (1.860, .400))]; body.append(tube(curve(q, 18), .0095, 9)); add('pod_body', cat(*body).both(), 'black_gloss'); add('pod_reflector', cat(*refl).both(), 'chrome'); add('pod_glass', cat(*glass).both(), 'lens')

def trim():
    C = caster(S); h, g = mirror(.495, .912, 1.018, .100, .058, .108, .24, .66); add('mirrors', h.both(), 'paint', DARK); add('mirror_glass', g.both(), 'mirror'); f0 = C.side(.505, .918)[0]; add('mirror_arm', bar([f0 + [0, -.008, 0], (.515, .836, .958), (.520, .866, .986)], [.032, .020, .024], [.009, .008, .009], .6, 12, up=(0, 0, 1)).both(), 'black_plastic')
    x, z = -.470, .822; p, n = C.side(x, z); add('handle_well', sit(box(0, 0, .0008, .140, .034, .0024, .001, 2), (p, n)).both(), 'black_gloss'); add('handles', sit(bar([(-.060, 0, .002), (-.046, 0, .0080), (.046, 0, .0080), (.060, 0, .002)], .0110, .0038, .5, 10, up=(0, 0, 1)), (p, n)).both(), 'paint', DARK)
    add('repeater', sit(bar([(-.032, 0, .002), (-.024, 0, .006), (.024, 0, .006), (.032, 0, .002)], .0080, .0040, .5, 10, up=(0, 0, 1)), C.side(.800, .838)).both(), 'lens_orange'); bl = [sit(bolt(.0042, .0030), C.side(x, S.sill(x) - .070)) for x in np.linspace(-.72, .72, 7)] + [sit(bolt(.0042, .0030), C.side(x, z)) for x, z in ((1.740, .300), (1.750, .420), (-1.720, .330), (-1.755, .440), (-1.770, .560))]; add('bolts', cat(*bl).both(), 'steel')
    fz = ((.690, .362, .044),); fb, fr, fl = [], [], []   # small lamps for the ditch in the corners
    for y, z, r in fz: x = float(C.front(y, z)[0][0]) - .046; fb += [lathe([(r + .012, .012), (r + .004, .014), (r + .002, .004)], 30).rot('z', -90).move(x, y, z), hoop(x + .010, y, z, r + .005, .0040, 30, 6)]; fr.append(bowl(r, .032, 28).move(x + .004, y, z)); fl.append(lathe([(0, .012), (r * .6, .009), (r, .004)], 26).rot('z', -90).move(x, y, z))
    add('fog_house', cat(*fb).both(), 'black_gloss'); add('fog_mirror', cat(*fr).both(), 'chrome'); add('fog_glass', cat(*fl).both(), 'lens')
    flaps(((.866, .600, .905, .340), (-1.690, .600, .915, .365))); add('tow', cat(eye(2.215, .230, .222, 1), eye(-2.330, .230, .335, -1)), 'red'); EX.build(add)
    q = lambda x, sg, y, z, w, h, lean: Soup(*[getattr(fix(grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), a) for a in 'PNU']); pl = lambda s, k: Soup(s.P, s.N, np.stack([k[0] + s.U[..., 0] * k[2], k[1] + s.U[..., 1] * k[3]], -1))
    xb, xn = C.back(0, .812)[0][0], C.front(0, .484)[0][0]; add('plates', cat(pl(q(xb - .0145, -1, 0, .812, .46, .100, -.003), PLATE_UV), pl(q(xn + .0120, 1, 0, .484, .34, .052, .001), PLATE_UV)), 'paint'); add('plate_back', cat(box(xb - .004, 0, .812, .012, .476, .114, .003), box(xn + .004, 0, .484, .010, .352, .060, .002)), 'black_plastic')
    deep = lambda hit, d: (hit[0] - hit[1] * d, hit[1]); m1, e1 = place_badge(deep(C.front(0, .604), .028), .092); m2, e2 = place_badge(C.back(0, .930), .074, lift=.0008); add('emblem_metal', cat(m1, m2, place_text(C.back, .178, .928, 'HARLAN', .025, track=.02), place_text(C.back, -.178, .928, 'COPPERHEAD', .0165, track=.02)), 'chrome'); add('emblem_enamel', cat(e1, e2), 'black_gloss'); add('badge_foot', box(C.front(0, .604)[0][0] - .058, 0, .604, .030, .064, .064, .008), 'black_plastic')
PLATE_UV = (.8950, .6000, .0670, .0100)

def under():
    guard = extrude([(2.060, .212), (1.930, .176), (1.10, .158), (1.10, .170), (1.920, .190), (2.055, .226)], -.43, .43, .002); add('guard', cat(guard, *[box(1.52, y, .1545, .84, .020, .008, .003) for y in (-.28, -.09, .09, .28)]), 'alu')
    strakes = [extrude([(-1.96, .215), (-2.300, .245), (-2.325, .384), (-1.96, .360)], y - .0035, y + .0035, 0) for y in (-.330, -.20, -.07, .07, .20, .330)]; add('floor', cat(floor_plate(-.890, .150, .76, .182, .218, ((-.118, .118),), .300), box(.500, 0, .200, .72, 1.48, .034), *[box(0, y, .296, 1.62, .10, .15) for y in (-.715, .715)], box(WB, 0, .37, .86, .70, .34), box(-WB, 0, .445, .82, .76, .22), box(-WB, 0, .300, .26, .22, .15, .050), tube([(-WB, -.58, .306), (-WB, .58, .306)], .034, 12), tube([(-1.16, 0, .300), (-.82, 0, .290)], .034, 12), box(-.965, .330, .284, .06, .26, .07, .010), box(-.965, -.330, .284, .06, .26, .07, .010), box(1.900, 0, .315, .30, 1.12, .15), box(-2.030, 0, .440, .42, 1.00, .014), *strakes), 'black_plastic')
    u = np.linspace(0, 6.4, 46); P, N = S.SKIN(u, np.full(46, 1.4)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .206 + .010 * smooth(1.95, 1.6, P[:, 0]); o = smooth(6.1, 4.8, u) * .036 - .003; prof = [(-.040, .006), (0, .007), (.92, .005), (1., .002), (1., -.003), (.92, -.006), (-.040, -.006)]; add('splitter', outward(grid(np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1)), (1.1, .3, .206)).both(), 'black_plastic')

def build(): wheel(); wing(); top_details(); pods(); trim(); under()
