"""Number 57: everything bolted to the shell. Wheels, brakes, the hoop of a wing, two nostrils in the bonnet, a low bar with four lamps, mirrors,
two pairs of pipes, underbody, badges."""
import body as B
import shape as S
from body import A, BASE, DARK, EX, SIGNAL
from signs import *
from bolton import *
from shape import ARCH, RW, TF, WB

TOP = (-.018, -.190, .330)
def wheel():
    """9 x 16 rim, cast and polished: five blades like the flat of an axe, a rib along the middle of each."""
    tyre(RW, S.TYRE / 2, n=34); r = np.linspace(.044, .1860, 9); f = np.linspace(0, 1, 9); y = .0700 + .0260 * f ** 1.5; sp = [bar(np.stack([0 * r, y, r], 1), .0290 - .0085 * np.sin(f * math.pi * .72) + .012 * smooth(.80, 1, f), .0110 - .002 * f, .42, 18, up=(0, 1, 0)), bar(np.stack([0 * r, y + .0085, r], 1), .0072 - .0026 * f, .0070, .6, 10, up=(0, 1, 0))]
    hub = lathe([(.0240, .0700), (.0255, .0880), (.0290, .0905), (.0480, .0890), (.0610, .0835), (.0680, .0760), (.0700, .0640), (.0700, .0340)], 44); add('rim', cat(barrel(.1100, n=56), hub, ring(cat(*sp), 5, 'y', 0), ring(bolt(.0034, .0032, False).rot('x', -90).move(.1895, .0985, 0), 20, 'y', 9)), 'rim_steel')
    cap, em = centre(.0915, .0205, .034); holes = brake(.162, .028, 4, 'red', height=.070); add('nuts', cat(nuts(5, .0500, .0840, 36, .0092), em), 'steel'); q, m = PARTS['tyre']; PARTS['tyre'] = (cat(q, holes[0], cap), m); add('disc_holes', words(RW, S.TYRE / 2), 'mark_white'); legs(.46, TOP, 'yellow'); cups(S, caster(S), TOP)

def wing():
    """One hoop over the tail that grows out of both hips and falls back into them; a small upright edge along its end."""
    C = caster(S); fz = lambda x, y: float(C.top(x, y)[0][2]); half = [(.778, fz(-1.98, .778) - .040, -1.800, .330, 2), (.792, 1.062, -1.868, .335, 0), (.764, 1.140, -1.985, .335, -4), (.640, 1.190, -2.085, .325, -7), (.340, 1.212, -2.130, .308, -9), (0, 1.218, -2.140, .302, -9)]
    path = [(-a, *r) for a, *r in half] + half[-2::-1]; w = hoop_wing(path, 20, .115, .040); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2)); up = w.N[..., 2].mean(1) > .25; sub = lambda m: Soup(w.P[m], w.N[m], w.U[m])
    ys = np.linspace(-.70, .70, 33); te = lambda y: (lambda q: (q[:, 0].min(), q[np.argmin(q[:, 0]), 2]))(w.P.reshape(-1, 3)[np.abs(w.P.reshape(-1, 3)[:, 1] - y) < .03]); e = np.array([te(y) for y in ys]); lip = bar(np.stack([e[:, 0] + .006, ys, e[:, 1] + .010], 1), .0030, .0130, .5, 8, up=(1, 0, 0)); side = np.abs(w.N[..., 1].mean(1)) > .72; l, r = side & (w.P[..., 1].mean(1) > 0), side & (w.P[..., 1].mean(1) < 0); rest = ~side
    add('wing', cat(A.on(sub(rest & up), 'blade'), A.on(sub(l), 'left'), A.on(sub(r), 'right'), flat(sub(rest & ~up), DARK), flat(lip, SIGNAL)), 'paint')

PODS = []; WIPERS = ((.080, .946, .540), (-.540, .946, .540))
def top_details():
    C = caster(S); paint, dark = [], []
    for k in (1, -1): # the nostrils
        p, d = scoop(C, 1.985, 1.120, k * .168, lambda t: .106 - .040 * t, lambda t: .070 * (1 - t) ** 1.05, rake=.75, n=(22, 25), lip=.0075, square=5., flat=.18); paint.append(p); dark.append(d); dark += bars_in(C, 1.925, k * .168, .088, .050, 3)
    add('nostrils', A.on(cat(*paint), 'top'), 'paint'); p, d = scoop(C, -.215, -.560, 0., lambda t: .150 - .050 * t, lambda t: .040 * (1 - t) ** 1.0, rake=.5, n=(14, 19), lip=.006, deep=.10, square=5.); add('roofvent', A.on(p, 'top'), 'paint'); add('roofvent_in', cat(d, *dark, *bars_in(C, -.250, 0, .130, .026, 3)), 'black_plastic')
    pins = [sit(PIN, C.top(x, y), s) for x, y in ((2.040, .400), (1.000, .560)) for s in (1, -1)] + [sit(PIN, C.top(-2.290, .560), s) for s in (1, -1)]; add('pins', cat(*pins), 'alu')
    w = wipers(C, ((.080, .580), (-.540, -.050)), .950, .972) + aerials(C, (-.86, .22), (-.92, -.20)) + [sit(box(0, 0, .005, .026, .018, .010, .004), C.top(1.08, .24), s) for s in (1, -1)]; add('wipers', cat(*w), 'black_plastic')
def pods():
    """A bar of steel tube low across the mouth with four round lamps on it: it has met a deer before."""
    C = caster(S); xf = lambda y: float(C.front(max(abs(y), .004), .33)[0][0]); r = .0640; body, refl, glass = [], [], []; zc = .338
    for y in (.110, .305): x = xf(y) + .012; PODS.append((x + .014, y, zc)); c, m, g = spot(x, y, zc, r, 34); body.append(c); refl.append(m); glass.append(g); body += [bar([(x - .040, y, zc - r * .70), (x - .042, y, zc - r - .022)], .016, .006, .5, 10, up=(1, 0, 0))]
    zb = .243; ys = np.linspace(-.460, .460, 25); rail = [(xf(y) + .0, y, zb) for y in ys]; tubes = [tube(np.array(rail), .0165, 10)] + [tube(curve([(xf(.46), k * .460, zb), (xf(.50) - .010, k * .496, zb + .014), (xf(.53) - .060, k * .500, zb + .020)], 9), .0165, 10) for k in (1, -1)]
    add('pod_body', cat(*body).both() + cat(*tubes), 'black_gloss'); add('pod_reflector', cat(*refl).both(), 'chrome'); add('pod_glass', cat(*glass).both(), 'lens')

def trim():
    C = caster(S); h, g = mirror(.500, .948, .985, .104, .058, .118, .28, .60); add('mirrors', h.both(), 'paint', DARK); add('mirror_glass', g.both(), 'mirror'); f0 = C.side(.520, .892)[0]; add('mirror_arm', bar([f0 + [0, -.008, 0], (.525, .862, .932), (.528, .900, .956)], [.034, .022, .026], [.009, .008, .009], .6, 12, up=(0, 0, 1)).both(), 'black_plastic')
    x, z = -.560, .800; p, n = C.side(x, z); add('handle_well', sit(box(0, 0, .0008, .152, .034, .0024, .001, 2), (p, n)).both(), 'black_gloss'); add('handles', sit(bar([(-.066, 0, .002), (-.050, 0, .0075), (.050, 0, .0075), (.066, 0, .002)], .0110, .0036, .5, 10, up=(0, 0, 1)), (p, n)).both(), 'paint', DARK)
    add('repeater', sit(bar([(-.034, 0, .002), (-.026, 0, .006), (.026, 0, .006), (.034, 0, .002)], .0080, .0040, .5, 10, up=(0, 0, 1)), C.side(1.900, .610)).both(), 'lens_orange'); bl = [sit(bolt(.0042, .0030), C.side(x, S.sill(x) - .070)) for x in np.linspace(-.74, .72, 7)] + [sit(bolt(.0042, .0030), C.side(x, z)) for x, z in ((1.780, .300), (1.800, .420), (-1.760, .330), (-1.800, .440), (-1.820, .560))]
    add('bolts', cat(*bl).both(), 'steel'); flaps(((.862, .610, .930, .345), (-1.700, .600, .935, .370))); add('tow', cat(eye(2.385, .250, .222, 1), eye(-2.375, .200, .335, -1)), 'red'); EX.build(add)
    q = lambda x, sg, y, z, w, h, lean: Soup(*[getattr(fix(grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), a) for a in 'PNU']); pl = lambda s, k: Soup(s.P, s.N, np.stack([k[0] + s.U[..., 0] * k[2], k[1] + s.U[..., 1] * k[3]], -1))
    xb, xn = C.back(0, .535)[0][0], C.front(0, .432)[0][0]; add('plates', cat(pl(q(xb - .0145, -1, 0, .535, .46, .100, -.003), PLATE_UV), pl(q(xn + .0120, 1, 0, .432, .34, .052, .001), PLATE_UV)), 'paint'); add('plate_back', cat(box(xb - .004, 0, .535, .012, .476, .114, .003), box(xn + .004, 0, .432, .010, .352, .060, .002)), 'black_plastic')
    # Badge in the middle of the dark nose, names on the dark band of the tail
    deep = lambda hit, d: (hit[0] - hit[1] * d, hit[1]); m1, e1 = place_badge(deep(C.front(0, .531), .030), .086); m2, e2 = place_badge(deep(C.back(0, .832), .026), .084); on = lambda y, z: deep(C.back(y, z), .0325); add('emblem_metal', cat(m1, m2, place_text(on, .150, .832, 'HARLAN', .026, .0040, track=.02), place_text(on, -.155, .832, 'SIDEWINDER', .0165, .0040, track=.02)), 'chrome'); add('emblem_enamel', cat(e1, e2), 'black_gloss'); add('badge_foot', cat(box(C.front(0, .531)[0][0] - .060, 0, .531, .030, .060, .060, .008), box(C.back(0, .832)[0][0] + .030, 0, .832, .010, .060, .060, .003)), 'black_plastic')
PLATE_UV = (.9060, .6000, .0670, .0100)

def under():
    guard = extrude([(2.230, .212), (2.080, .176), (1.10, .158), (1.10, .170), (2.070, .190), (2.225, .226)], -.44, .44, .002); add('guard', cat(guard, *[box(1.55, y, .1545, .90, .020, .008, .003) for y in (-.28, -.09, .09, .28)]), 'alu')
    strakes = [extrude([(-2.02, .215), (-2.360, .245), (-2.385, .384), (-2.02, .360)], y - .0035, y + .0035, 0) for y in (-.330, -.20, -.07, .07, .20, .330)]; add('floor', cat(floor_plate(-.900, .150, .78, .176, .196, ((-.122, .122),), .292), box(.500, 0, .186, .72, 1.52, .024), *[box(0, y, .296, 1.62, .10, .15) for y in (-.735, .735)], box(WB, 0, .37, .88, .72, .34), box(-WB, 0, .445, .82, .78, .22), box(-WB, 0, .300, .26, .22, .15, .050), tube([(-WB, -.60, .310), (-WB, .60, .310)], .034, 12), tube([(-1.16, 0, .300), (-.82, 0, .290)], .034, 12), box(-.975, .330, .284, .06, .26, .07, .010), box(-.975, -.330, .284, .06, .26, .07, .010), box(2.060, 0, .315, .30, 1.20, .15), box(-2.080, 0, .440, .44, 1.02, .014), *strakes), 'black_plastic')
    u = np.linspace(0, 6.4, 46); P, N = S.SKIN(u, np.full(46, 1.4)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .206 + .010 * smooth(2.1, 1.7, P[:, 0]); o = smooth(6.1, 4.8, u) * .040 - .003; prof = [(-.040, .006), (0, .007), (.92, .005), (1., .002), (1., -.003), (.92, -.006), (-.040, -.006)]; add('splitter', outward(grid(np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1)), (1.2, .3, .206)).both(), 'black_plastic')

def build(): wheel(); wing(); top_details(); pods(); trim(); under()
