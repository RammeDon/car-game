"""Number 8: everything bolted to the shell. Wheels, brakes, the blade over the hatch, roof vent, lamp box on the nose, mirrors, exhaust, floor, badges."""
import body as B
import shape as S
from body import A, BASE, DARK, EX, SECOND, THIRD
from bolton import *
from shape import ARCH, FACE, RW, TF, TR, WB

def wheel():
    """7 x 14 rim, cast: four fat spokes that widen outwards like the foot of an animal, a groove down the middle of each."""
    r0 = .1840; tyre(RW, .1025, r0, 32); sp = []; r = np.linspace(.034, .1700, 9); f = np.linspace(0, 1, 9); y = .0700 + .0090 * np.sin(f * math.pi * .62); w = .0250 + .0175 * f ** 1.6
    sp.append(bar(np.stack([0 * r, y - .0050, r], 1), w - .004, .0060, .5, 12, up=(0, 1, 0)))      # floor of the channel
    for k in (1, -1): sp.append(bar(np.stack([k * (w - .0095), y, r], 1), .0095 - .0015 * f, .0115, .45, 16, up=(0, 1, 0)))
    sp += [bar(np.stack([[-.030, .0700, .1500], [.030, .0700, .1500]]), .0060, .0085, .5, 10, up=(0, 1, 0)), bolt(.0060, .0050).rot('x', -90).move(0, .0765, .1160)]
    web = lathe([(.0680, .0560), (.0500, .0600), (.0300, .0600)], 40); hub = lathe([(.0240, .0730), (.0255, .0860), (.0290, .0880), (.0440, .0870), (.0560, .0830), (.0640, .0770), (.0670, .0680), (.0670, .0300)], 40)
    add('rim', cat(barrel(.0935, .1925, .1700, n=56), web, hub, ring(cat(*sp), 4, 'y', 45), ring(bolt(.0034, .0032, False).rot('x', -90).move(.1775, .0830, 0), 16, 'y', 11)), 'rim_chalk')
    cap, em = centre(.0890, .0205, .033); holes = brake(.140, .022, 1, 'alu', height=.060); add('nuts', cat(nuts(4, .0500, .0830, 45, .0090), em), 'steel'); q, m = PARTS['tyre']; PARTS['tyre'] = (cat(q, holes[0], cap), m); add('disc_holes', words(RW, .1025, cap=.0195, r0=r0), 'mark_white'); legs(.42, TOP, 'yellow'); cups(S, caster(S), TOP)
TOP = (-.018, -.170, .292)

def wing():
    """Blade over the upper edge of the hatch with side plates that run down along the glass, and a lip on the tail under it."""
    C = caster(S); fall = lambda y: np.clip(np.abs(y) / .49, 0, 1) ** 2; ys = np.linspace(-.492, .492, 25); up = plane(ys, lambda y: (-1.372 - .020 * fall(y), 1.334 - .012 * fall(y), .235, -7), .10, .05, 18); yp = .497
    xs = np.linspace(-1.335, -1.560, 8); low = [(x, float(C.top(x, yp)[0][2]) - .006) for x in xs]; top_ = [(-1.590, low[-1][1] + .030), (-1.622, 1.262), (-1.628, 1.340), (-1.604, 1.352), (-1.400, 1.342), (-1.352, 1.318)]; fin = np.array(low + top_); fins = cat(*[extrude(fin, k * yp - .0055, k * yp + .0055, .0024) for k in (1, -1)]); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2))
    y = np.linspace(-.600, .600, 33); p = np.array([[C.back(max(abs(v), .004), .925)[0][0], v, .936 + .010 * (abs(v) / .6) ** 2] for v in y]); lip = bar(p + [-.012, 0, 0], .034 * np.clip((.640 - np.abs(y)) / .10, .25, 1), .0055, .6, 12, up=(-.30, 0, 1)); add('wing', cat(A.on(up, 'blade'), flat(fins, SECOND), flat(lip, SECOND)), 'paint')
    st = [extrude([(-1.400, 1.225), (-1.470, 1.225), (-1.500, 1.330), (-1.420, 1.330)], q - .004, q + .004, .0015) for q in (.17, -.17)]; add('wing_bolts', cat(*[bolt(.0042, .0032).rot('x', -90 * k).move(x, k * (yp + .0056), z) for k in (1, -1) for x, z in ((-1.440, 1.322), (-1.560, 1.334), (-1.440, 1.215), (-1.560, 1.130))]), 'steel'); add('wing_struts', cat(*st), 'black_plastic')

PODS = []; WIPERS = ((.070, .900, .480), (-.470, .900, .480))
def top_details():
    C = caster(S); on = lambda P, off=0.: np.array([[C.top(x, y)[0] * [1, np.sign(y) or 1, 1] + [0, 0, off] for x, y in r] for r in P])
    # Hatch in the roof, its front edge raised on two stays; the crew breathes through it
    xs, ys = np.linspace(-.440, -.160, 10), np.linspace(-.165, .165, 15); X, Y = np.meshgrid(xs, ys, indexing='ij'); base = on(np.stack([X, Y], -1)); T = base.copy(); T[..., 2] += .006 + .034 * smooth(-.480, -.155, X); lid = shell(T, .005); add('roofvent', A.charted(lid), 'paint'); rim = np.concatenate([base[0], base[1:, -1], base[-1][::-1][1:], base[1:-1, 0][::-1]]) + [0, 0, .003]; add('roofvent_in', cat(tube(rim, .0055, 6, closed=True), fix_up(grid(base + [0, 0, .0022])), *[tube([base[-1][k] + [-.010, 0, 0], T[-1][k] + [-.012, 0, -.003]], .0035, 6) for k in (3, 11)], *[box(base[2][k][0], base[2][k][1], base[2][k][2] + .010, .030, .040, .012, .003, 1) for k in (3, 11)]), 'black_plastic')
    pins = [sit(PIN, C.top(x, y), k) for x, y in ((1.630, .400), (.945, .500)) for k in (1, -1)] + [sit(PIN, C.back(.500, z), k) for z in (.900,) for k in (1, -1)]; latch = cat(box(0, 0, .004, .060, .022, .006, .002, 1), box(.012, 0, .010, .034, .016, .005, .002, 1), tube([(-.004, -.007, .010), (-.030, -.007, .009), (-.034, 0, .009), (-.030, .007, .009), (-.004, .007, .010)], .0016, 5))
    pins += [sit(latch, C.side(x, z), k) for x, z in ((-1.440, .905),) for k in (1, -1)]; add('pins', cat(*pins), 'alu')
    w = wipers(C, ((.070, .500), (-.470, -.050)), .902, .922) + aerials(C, (-.62, .30), (-.70, -.28)) + [sit(box(0, 0, .005, .024, .016, .010, .004), C.top(.95, .20), k) for k in (1, -1)]; add('wipers', cat(*w), 'black_plastic')
    # Hinges of the hatch
    add('hinges', cat(*[box(-1.395, y, float(C.top(-1.395, abs(y))[0][2]) + .004, .060, .030, .008, .003, 1) for y in (.33, -.33)]), 'black_gloss')
def pods():
    """Four lamps in one box on the nose, as wide as the mouth below it."""
    C = caster(S); body, refl, glass = [], [], []; r = .0730; xf, zc = 1.752, .842; e = lambda v, k: np.sign(v) * np.abs(v) ** k; a = np.linspace(0, 2 * math.pi, 57)
    ring_ = lambda x, w, h, z, k: np.stack([np.full(57, x), e(np.cos(a), k) * w, z + e(np.sin(a), k) * h], 1); bow = lambda R: np.stack([R[:, 0] - .30 * R[:, 1] ** 2, R[:, 1], R[:, 2]], 1)
    zt = lambda x: float(C.top(x, .02)[0][2]); rows = [bow(ring_(xf - .055, .372, .080, zc, .42)), bow(ring_(xf + .012, .374, .082, zc, .42)), bow(ring_(xf + .018, .380, .088, zc, .42)), bow(ring_(xf + .010, .386, .094, zc, .42)), bow(ring_(xf - .040, .384, .092, zc + .001, .44)), bow(ring_(xf - .110, .372, .078, zc + .002, .48)), bow(ring_(xf - .180, .345, .052, zt(xf - .18) + .040, .55)), bow(ring_(xf - .240, .300, .022, zt(xf - .24) + .012, .6)), bow(ring_(xf - .255, .280, .006, zt(xf - .255) - .006, .6))]
    g = grid(np.array(rows)); mid = np.array([xf - .10, 0, zc]); out = fix(Soup(g.P, g.N * np.sign(((g.P - mid) * g.N)[2 * 56 * 3:].sum(-1).mean()), g.U)); add('pod_shell', out, 'paint', SECOND); back_ = rows[0]; m = back_.mean(0); body.append(fix(Soup(np.stack([np.tile(m, (56, 1)), back_[:-1], back_[1:]], 1), np.tile([1., 0, 0], (56, 3, 1)), np.zeros((56, 3, 2)))))
    for y in (.0865, .2610):
        x = xf + .006 - .30 * y * y; PODS.append((x + .02, y, zc)); c, q, g = spot(x, y, zc, r, 36); body.append(c.both()); refl.append(q.both()); glass.append(g.both())
    for y in (.17, -.17): body += [tube([(xf - .05, y, zt(1.70) - .005), (xf - .05, y, zc - .05)], .012, 9), box(xf - .05, y, zt(1.70) + .006, .060, .034, .010, .003, 1)]
    add('pod_body', cat(*body), 'black_gloss'); add('pod_reflector', cat(*refl), 'chrome'); add('pod_glass', cat(*glass), 'lens')

def trim():
    C = caster(S); h, g = mirror(.470, .790, .948, .082, .056, .074, .16, .50); add('mirrors', h.both(), 'paint', SECOND); add('mirror_glass', g.both(), 'mirror'); f0 = C.side(.425, .872)[0]; add('mirror_arm', bar([f0 + [0, -.008, 0], (.460, .728, .900), (.482, .765, .920)], [.020, .013, .016], [.008, .007, .008], .6, 12, up=(0, 0, 1)).both(), 'black_plastic')
    x, z = -.395, .705; p, n = C.side(x, z); add('handle_well', sit(box(0, 0, .0010, .110, .034, .003, .001, 1), (p, n)).both(), 'black_gloss'); add('handles', sit(bar([(-.044, 0, .003), (-.036, 0, .011), (.036, 0, .011), (.044, 0, .003)], .0060, .0035, .6, 9, up=(0, 0, 1)), (p, n)).both(), 'alu'); add('repeater', sit(box(0, 0, .004, .050, .020, .008, .003, 1), C.side(.625, .740)).both(), 'lens_orange')
    # The arches are bolted on: a row of screws along their outer edge
    bl = []
    for i, (cx, cz, R) in enumerate(ARCH):
        rb = R + .022 + (.092, .148)[i]
        for a in np.radians(np.linspace(*((8, 128) if i == 0 else (20, 158)), 10 + 2 * i)):
            x, z = cx - math.cos(a) * rb * (-1 if i else 1), cz + math.sin(a) * rb
            if z < .90 and not (i and x > -.80 and z < .84): bl.append(sit(bolt(.0044, .0032), C.side(x, z)))
    for x in np.linspace(-.44, .58, 6): bl.append(sit(bolt(.0042, .0030), C.side(x, S.sill(x) - .075)))
    for z in (.40, .52, .64, .76): bl.append(sit(bolt(.0042, .0030), C.side(-.625, z)))
    add('bolts', cat(*bl).both(), 'steel'); flaps(((.790, .570, .812, .335), (-1.640, .620, .888, .350)))
    p, n = C.side(.340, .812); cap = lathe([(0, .016), (.022, .016), (.026, .012), (.026, .012), (.040, .010), (.046, .002), (.046, 0)], 26).rot('x', 90); add('filler', cat(sit(cap, (p, n), -1), sit(box(0, 0, .018, .040, .012, .006, .002, 1), (p, n), -1)), 'alu'); lp = lambda x, y, z, s_: bar(curve([(x, y, z), (x + s_ * .050, y, z + .010), (x + s_ * .072, y, z - .022), (x + s_ * .045, y, z - .050), (x - s_ * .010, y, z - .045)], 18), .017, .0022, .7, 8, up=(0, 1, 0)); add('tow', cat(lp(1.840, .300, .290, 1), lp(-1.790, -.420, .360, -1)), 'red'); EX.build(add)
    q = lambda x, sg, y, z, w, h, lean: Soup(*[getattr(fix(grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), a) for a in 'PNU']); pl = lambda s, k: Soup(s.P, s.N, np.stack([k[0] + s.U[..., 0] * k[2], k[1] + s.U[..., 1] * k[3]], -1)); xb = C.back(0, .714)[0][0]; xf = C.front(0, .505)[0][0]
    add('plates', cat(pl(q(xb + .008, -1, 0, .714, .46, .100, -.002), PLATE_UV), pl(q(xf + .004, 1, 0, .505, .36, .056, .001), PLATE_UV)), 'paint'); add('plate_back', box(xf - .002, 0, .505, .010, .370, .064, .002), 'black_plastic')
    m1, e1 = place_badge(C.front(0, .632), .086, lift=.0010); m2, e2 = place_badge(C.back(0, .848), .080, lift=.0010); add('emblem_metal', cat(m1, m2, place_text(C.back, .235, .848, 'CAUSSE', .026, track=.03), place_text(C.back, -.225, .848, 'RAGOT', .026, track=.03)), 'chrome'); add('emblem_enamel', cat(e1, e2), 'black_gloss')
PLATE_UV = (.8560, .4150, .0670, .0100)

def under():
    guard = extrude([(1.770, .232), (1.660, .204), (.980, .176), (.980, .188), (1.655, .216), (1.765, .246)], -.40, .40, .002); add('guard', cat(guard, *[box(1.32, y, .1890, .64, .020, .008, .003).rot('y', 0) for y in (-.26, -.09, .09, .26)]), 'alu')
    # Under the tail: engine and gearbox, half shafts, a cradle of tubes that carries the silencer
    tb = [tube(curve([(-1.480, .330, .300), (-1.560, .340, .272), (-1.740, .330, .276), (-1.770, .240, .278), (-1.775, 0, .278)], 18), .0130, 9), tube([(-1.500, .335, .290), (-1.480, .420, .420)], .0130, 9), tube([(-1.600, .338, .272), (-1.600, 0, .272)], .0100, 8), tube([(-1.735, .330, .276), (-1.700, .420, .440)], .0110, 8)]; add('frame', cat(*tb).both(), 'cage')
    add('floor', cat(box(0, 0, .188, 1.66, 1.30, .024), *[box(0, y, .275, 1.46, .11, .17) for y in (-.67, .67)], box(WB, 0, .37, .78, .62, .30), box(-1.180, 0, .400, .30, .26, .24, .040, 3), box(-.900, 0, .400, .30, .62, .22, .030, 2), box(-1.180, -.020, .270, .26, .20, .06, .020), tube([(-WB, .10, .315), (-WB, .37, .312)], .021, 10), tube([(-WB, -.10, .315), (-WB, -.37, .312)], .021, 10), *[tube([(-WB, k * .13, .315), (-WB, k * .175, .315), (-WB, k * .205, .315)], [.040, .046, .026], 14) for k in (1, -1)], box(1.560, 0, .31, .26, 1.00, .15)), 'black_plastic')
    u = np.linspace(0, 6.0, 44); P, N = S.SKIN(u, np.full(44, 1.4)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .212 + .010 * smooth(1.6, 1.35, P[:, 0]); o = smooth(5.8, 4.4, u) * .028 - .003; prof = [(-.040, .006), (0, .007), (.92, .005), (1., .002), (1., -.003), (.92, -.006), (-.040, -.006)]; add('splitter', outward(grid(np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1)), (.9, .3, .21)).both(), 'black_plastic')

def build(): wheel(); wing(); top_details(); pods(); trim(); under()
