"""Number 3: everything bolted to the shell. Wheels, brakes, the wing between the air boxes, hatch, lamps on the nose, mirrors, latches, exhaust, frame, badges."""
import body as B
import shape as S
from body import A, BASE, DARK, EX, SIGNAL, TITAN
from bolton import *
from exhaust import notched
from shape import ARCH, FACE, RW, TF, WB

def wheel():
    """8 x 15 rim: thirty-two thin blades, set at an angle like those of a fan, that pull air through to the brakes."""
    tyre(RW, .1180, n=34); sp = []; f = np.linspace(0, 1, 7); n = 32
    for k in range(n):
        a0 = 2 * math.pi * k / n; r = .060 + .127 * f; a = a0 + .10 * f ** 2; y = .0720 + .0190 * f; P = np.stack([np.sin(a) * r, y, np.cos(a) * r], 1); e = np.stack([np.cos(a), 0 * a, -np.sin(a)], 1); w = np.stack([e * .0100 * (.55 + .45 * f[:, None]) + np.array([0, .0070, 0])], 0)[0]; T = np.array([[p - q, p, p + q] for p, q in zip(P, w)]); N = np.cross(np.gradient(T, axis=0), np.gradient(T, axis=1)); N /= np.linalg.norm(N, axis=-1, keepdims=True); N *= np.sign(N[..., 1:2]); g = fix(grid(T, N)); sp += [g.offset(.0014), g.offset(-.0014).flip()]
    hub = lathe([(.0270, .0640), (.0290, .0780), (.0330, .0800), (.0470, .0790), (.0560, .0760), (.0660, .0720), (.0700, .0640), (.0700, .0350)], 40); add('rim', cat(barrel(.1080, n=56), hub, ring(bolt(.0036, .0035, False).rot('x', -90).move(.1890, .0960, 0), 24), *sp), 'rim_bronze')
    cap, em = centre(.0810, .0235, .036); holes = brake(.150, colour='alu', pots=2); add('nuts', cat(nuts(5, .0500, .0750, 18, .0095), em), 'steel'); q, m = PARTS['tyre']; PARTS['tyre'] = (cat(q, holes[0], cap), m); add('disc_holes', words(RW, .1180), 'mark_white'); legs(.44, (-.018, -.175, .298), 'yellow'); cups(S, caster(S), (-.018, -.175, .298))

def wing():
    """Two planes in the gap between the air boxes, carried by fins that stand on the boxes; the upper one falls to the middle."""
    fall = lambda y: np.clip(np.abs(y) / .45, 0, 1); ys = np.linspace(-.610, .610, 29); up = plane(ys, lambda y: (-1.560 - .014 * fall(y), 1.372 + .022 * fall(y), .270, -10), .11, .065, 20); flap = plane(ys, lambda y: (-1.822 - .014 * fall(y), 1.430 + .022 * fall(y), .085, -36), .10, .03, 9); low = plane(np.linspace(-.452, .452, 13), lambda y: (-1.640, 1.215, .200, -14), .11, .06, 12)
    fin = rounded([(-1.440, 1.225), (-1.800, 1.130), (-1.905, 1.135), (-1.985, 1.330), (-1.985, 1.478), (-1.920, 1.482), (-1.530, 1.405)], [.0, .0, .02, .04, .015, .02, .04]); fins = cat(*[extrude(fin, k * .612 - .0060, k * .612 + .0060, .0028) for k in (1, -1)]); sub = lambda q, m: Soup(q.P[m], q.N[m], q.U[m]); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2)); my, ny = fins.P[..., 1].mean(1), fins.N[..., 1].mean(1); side = ny * np.sign(my) > .5; l, r, inn = side & (my > 0), side & (my < 0), ny * np.sign(my) < -.5
    add('wing', cat(A.on(up, 'blade'), flat(flap, DARK), flat(low, DARK), A.on(sub(fins, l), 'plateL'), A.on(sub(fins, r), 'plateR'), flat(sub(fins, inn), BASE), flat(sub(fins, ~side & ~inn), DARK)), 'paint'); add('wing_bolts', cat(*[bolt(.0045, .0035).rot('x', -90 * k).move(x, k * .618, z) for k in (1, -1) for x, z in ((-1.600, 1.375), (-1.770, 1.402), (-1.590, 1.235), (-1.780, 1.180))]), 'steel')

PODS = []; WIPERS = ((.075, .885, .520), (-.520, .885, .520))
def top_details():
    C = caster(S); on = lambda P, off=0.: np.array([[C.top(x, y)[0] * [1, np.sign(y) or 1, 1] + [0, 0, off] for x, y in r] for r in P])
    # Hatch in the roof, its front edge raised on two stays; the crew breathes through it
    xs, ys = np.linspace(-.520, -.230, 10), np.linspace(-.170, .170, 15); X, Y = np.meshgrid(xs, ys, indexing='ij'); base = on(np.stack([X, Y], -1)); T = base.copy(); T[..., 2] += .006 + .034 * smooth(-.560, -.225, X); lid = shell(T, .005); add('roofvent', A.charted(lid), 'paint'); rim = np.concatenate([base[0], base[1:, -1], base[-1][::-1][1:], base[1:-1, 0][::-1]]) + [0, 0, .003]; add('roofvent_in', cat(tube(rim, .0055, 6, closed=True), fix_up(grid(base + [0, 0, .0022])), *[tube([base[-1][k] + [-.010, 0, 0], T[-1][k] + [-.012, 0, -.003]], .0035, 6) for k in (3, 11)], *[box(base[2][k][0], base[2][k][1], base[2][k][2] + .010, .030, .040, .012, .003, 1) for k in (3, 11)]), 'black_plastic')
    pins = [sit(PIN, C.top(x, y), k) for x, y in ((1.800, .400), (1.740, .560)) for k in (1, -1)] + [sit(PIN, C.top(-1.880, .30), k) for k in (1, -1)]
    # Over-centre latches where the clamshells meet the middle of the car
    latch = cat(box(0, 0, .004, .060, .022, .006, .002, 1), box(.012, 0, .010, .034, .016, .005, .002, 1), tube([(-.004, -.007, .010), (-.030, -.007, .009), (-.034, 0, .009), (-.030, .007, .009), (-.004, .007, .010)], .0016, 5)); pins += [sit(latch, C.side(x, z), k) for x, z in ((.630, .715), (.630, .455), (-.722, .640), (-.725, .470)) for k in (1, -1)]; add('pins', cat(*pins), 'alu')
    w = wipers(C, ((.075, .540), (-.520, -.055)), .893, .914) + aerials(C, (-.62, .30), (-.64, -.30)) + [sit(box(0, 0, .005, .024, .016, .010, .004), C.top(1.02, .20), k) for k in (1, -1)]; add('wipers', cat(*w), 'black_plastic')
def pods():
    """Four large lamps close together on a tube across the nose."""
    C = caster(S); body, refl, glass = [], [], []; r = .0880
    for y in (.108, .318):
        x = 1.880 - .24 * (y - .108); z = C.top(x - .03, y)[0][2] + .104; PODS.append((x + .015, y, z)); c, m, g = spot(x, y, z, r, 40); body.append(c); refl.append(m); glass.append(g); f = C.top(x - .085, y)[0]; body += [tube([(x - .070, y, z - r * .70), (x - .085, y, f[2] + .010)], .011, 9), lathe([(0, .012), (.020, .012), (.024, .003), (.024, 0)], 16).rot('x', 90).move(x - .085, y, f[2] + .001), box(x + .002, y, z + r * 1.12, .030, .016, .010, .003, 1)]
    q = [np.array([1.880 - .24 * (max(y, .108) - .108) - .062, y, C.top(1.800, max(y, .01))[0][2] + .052]) for y in (0, .108, .210, .318, .400)]; body.append(tube(curve(q, 16), .0120, 10)); add('pod_body', cat(*body).both(), 'black_gloss'); add('pod_reflector', cat(*refl).both(), 'chrome'); add('pod_glass', cat(*glass).both(), 'lens')

def trim():
    C = caster(S); h, g = mirror(.560, .862, .935, .088, .054, .070, .16, .30); add('mirrors', h.both(), 'paint', DARK); add('mirror_glass', g.both(), 'mirror'); f0 = C.side(.545, .845)[0]; add('mirror_arm', bar([f0 + [0, -.006, 0], (.560, .790, .885), (.575, .835, .905)], [.020, .013, .016], [.008, .007, .008], .6, 12, up=(0, 0, 1)).both(), 'black_plastic')
    # Flush pull with a loop, hinges of the doors, bolts of the arches
    x, z = -.500, S.crease(-.5) - .045; p, n = C.side(x, z); dk = sit(cat(box(0, 0, .0010, .110, .034, .003, .001, 1)), (p, n)); add('handle_well', dk.both(), 'black_gloss'); add('handles', sit(bar([(-.044, 0, .003), (-.036, 0, .011), (.036, 0, .011), (.044, 0, .003)], .0060, .0035, .6, 9, up=(0, 0, 1)), (p, n)).both(), 'alu'); add('repeater', sit(cat(box(0, 0, .004, .050, .020, .008, .003, 1)), C.side(.690, S.crease(.690) + .030)).both(), 'lens_orange'); bl = []
    for cx, cz, R in ARCH:
        for a in np.radians(np.linspace(8, 172, 9)): bl.append(sit(bolt(.0042, .0030), C.side(cx + math.cos(a) * (R + .022), cz + math.sin(a) * (R + .022))))
    for x in np.linspace(-.70, .68, 7): bl.append(sit(bolt(.0042, .0030), C.side(x, S.sill(x) - .070)))
    add('bolts', cat(*bl).both(), 'steel'); flaps(((.800, .610, .892, .340), (-1.635, .610, .892, .360)), 'flap')
    # Fast filler on the right shoulder, straps for towing, plates
    p, n = C.side(-.640, .845) if 0 else C.side(.420, .800); cap = lathe([(0, .016), (.022, .016), (.026, .012), (.026, .012), (.040, .010), (.046, .002), (.046, 0)], 26).rot('x', 90); add('filler', cat(sit(cap, (p, n), -1), sit(box(0, 0, .018, .040, .012, .006, .002, 1), (p, n), -1)), 'alu'); lp = lambda x, y, z, s_: bar(curve([(x, y, z), (x + s_ * .050, y, z + .010), (x + s_ * .072, y, z - .022), (x + s_ * .045, y, z - .050), (x - s_ * .010, y, z - .045)], 18), .017, .0022, .7, 8, up=(0, 1, 0)); add('tow', cat(lp(1.965, .420, .262, 1), lp(-1.930, -.420, .360, -1)), 'red'); EX.build(add)
    q = lambda x, sg, y, z, w, h, lean: Soup(*[getattr(fix(grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), a) for a in 'PNU']); pl = lambda s, k: Soup(s.P, s.N, np.stack([k[0] + s.U[..., 0] * k[2], k[1] + s.U[..., 1] * k[3]], -1)); xb = C.back(0, .717)[0][0]
    add('plates', cat(pl(q(xb + .008, -1, 0, .717, .44, .095, -.002), PLATE_UV), pl(q(C.front(0, .428)[0][0] + .003, 1, 0, .428, .34, .050, 0), PLATE_UV)), 'paint'); add('plate_back', box(C.front(0, .428)[0][0] - .003, 0, .428, .010, .350, .058, .002), 'black_plastic')
    m1, e1 = place_badge(C.front(0, .585), .078, lift=.0008); m2, e2 = place_badge(C.back(0, .866), .078, lift=.0008); zt = .864; add('emblem_metal', cat(m1, m2, place_text(C.back, .172, zt, 'OROSHI', .025), place_text(C.back, -.184, zt, 'KOGARASHI', .025, track=.02)), 'chrome'); add('emblem_enamel', cat(e1, e2), 'black_gloss')
PLATE_UV = (.8560, .4150, .0670, .0100)

def under():
    guard = extrude([(1.880, .218), (1.760, .182), (1.00, .160), (1.00, .172), (1.750, .196), (1.875, .232)], -.42, .42, .002); add('guard', cat(guard, *[box(1.38, y, .1590, .70, .020, .008, .003) for y in (-.26, -.09, .09, .26)]), 'alu')
    # The tail is open below: gearbox, differential and the tubes of the rear frame in front of the dark panel
    fr = [[(-1.905, .610, .470), (-1.930, .300, .478), (-1.935, 0, .480)], [(-1.905, .600, .335), (-1.930, .300, .300), (-1.935, 0, .295)]]; tb = [tube(curve(q, 14), .0140, 9) for q in fr] + [tube([(-1.915, .560, .465), (-1.922, .360, .315)], .0110, 8), tube([(-1.925, .150, .478), (-1.922, .360, .315)], .0110, 8), tube([(-1.905, .610, .470), (-1.700, .600, .500)], .0140, 9), tube([(-1.905, .600, .335), (-1.700, .600, .300)], .0140, 9)]; add('frame', cat(*tb).both(), 'cage')
    add('floor', cat(box(0, 0, .178, 1.72, 1.36, .024), *[box(0, y, .285, 1.56, .12, .19) for y in (-.70, .70)], box(WB, 0, .37, .80, .66, .34), box(-WB, 0, .400, .84, .72, .30), box(-WB, 0, .285, .40, .24, .14, .045), tube([(-WB, .12, .300), (-WB, .37, .310)], .045, 10), tube([(-WB, -.12, .300), (-WB, -.37, .310)], .045, 10), box(-1.690, -.120, .380, .32, .26, .20, .050, 3), *[box(-1.700, -.120, z, .30, .27, .008) for z in (.330, .360, .390, .420)], box(1.700, 0, .31, .30, 1.06, .15), box(-1.690, -.520, .420, .30, .10, .26)), 'black_plastic')
    u = np.linspace(0, 6.2, 44); P, N = S.SKIN(u, np.full(44, 1.4)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .210 + .010 * smooth(1.7, 1.45, P[:, 0]); o = smooth(5.9, 4.6, u) * .030 - .003; prof = [(-.040, .006), (0, .007), (.92, .005), (1., .002), (1., -.003), (.92, -.006), (-.040, -.006)]; add('splitter', outward(grid(np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1)), (.9, .3, .21)).both(), 'black_plastic')

def build(): wheel(); wing(); top_details(); pods(); trim(); under()
