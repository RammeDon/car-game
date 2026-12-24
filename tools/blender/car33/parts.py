"""Number 33: everything bolted to the shell. Wheels, brakes, wide low wing on the corners of the tail, flat hatch in the roof, one smooth pod with four
lamps, mirrors, exhaust, underbody, badges."""
import body as B
import shape as S
from body import A, BASE, DARK, EX, SIGNAL, TITAN
from bolton import *
from exhaust import notched
from shape import ARCH, FACE, RW, TF, WB

def wheel():
    """8 x 16 rim: sixteen straight, thin spokes, all alike, from a small hub to the edge of the rim."""
    tyre(RW, S.TYRE / 2, n=36); sp = []; f = np.linspace(0, 1, 9)
    for k in range(16): a = 2 * math.pi * k / 16; r = .046 + .139 * f; y = .0600 + .0270 * f ** 1.8; sp.append(bar(np.stack([np.sin(a) * r, y, np.cos(a) * r], 1), .0062 + .0014 * (1 - f) + .0030 * smooth(.86, 1, f), .0100 - .0030 * f, .5, 10))
    hub = lathe([(.0270, .0580), (.0290, .0700), (.0330, .0725), (.0420, .0715), (.0500, .0690), (.0620, .0660), (.0640, .0560), (.0640, .0340)], 40); add('rim', cat(barrel(.0990), hub, *sp, words(RW, S.TYRE / 2)), 'rim_white')
    cap, em = centre(.0735, .0240, .037); holes = brake(.160, colour='red', pots=2); add('nuts', cat(nuts(5, .0510, .0665, 18), em), 'steel'); add('disc_holes', cat(holes[0], cap), 'black_plastic'); legs(.44, (-.018, -.190, .312), 'yellow'); cups(S, caster(S), (-.018, -.190, .312))

def wing():
    """The end plates grow out of the corners of the tail, one long level plane between them."""
    ys = np.linspace(-.752, .752, 37); fall = lambda y: np.clip(np.abs(y) / .70, 0, 1) ** 2; main = plane(ys, lambda y: (-1.868 - .012 * fall(y), 1.196 + .006 * fall(y), .262, -9), .085, .055, 20); flap = plane(ys, lambda y: (-2.122 - .012 * fall(y), 1.250 + .006 * fall(y), .066, -34), .10, .03, 9); C = caster(S); z = lambda x: float(C.top(x, .600)[0][2]) - .012
    end = rounded([(-1.700, z(-1.70)), (-1.86, z(-1.86)), (-1.990, z(-1.97)), (-2.120, 1.075), (-2.212, 1.305), (-2.140, 1.312), (-1.900, 1.232), (-1.800, 1.080)], [.0, .0, .02, .05, .018, .03, .05, .08]); plates = []
    for s in (1, -1): # they lean in to meet the skin
        q = extrude(end, -.0055, .0055, .0025); t = np.clip((1.165 - q.P[..., 2]) / .22, 0, 1.2); plates.append(Soup(np.stack([q.P[..., 0], s * (.757 - .155 * t ** 1.4) + q.P[..., 1], q.P[..., 2]], -1), q.N, q.U))
    plates = cat(*plates); sub = lambda q, m: Soup(q.P[m], q.N[m], q.U[m]); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2)); my, ny = plates.P[..., 1].mean(1), plates.N[..., 1].mean(1); side = ny * np.sign(my) > .5; l, r = side & (my > 0), side & (my < 0); stay = cat(*[bar([(-1.905, s * .205, z(-1.90) + .010), (-1.930, s * .205, 1.080), (-1.955, s * .205, 1.196)], [.062, .050, .058], .0040, .5, 12, up=(1, 0, 0)) for s in (1, -1)])
    add('wing', cat(A.on(main, 'blade'), flat(flap, SIGNAL), flat(stay, DARK), A.on(sub(plates, l), 'left'), A.on(sub(plates, r), 'right'), flat(sub(plates, ~side), DARK)), 'paint'); add('wing_bolts', cat(*[bolt(.0045, .0035).rot('x', -90 * s).move(x, s * .7625, z_) for s in (1, -1) for x, z_ in ((-1.902, 1.196), (-2.128, 1.272))]), 'steel')

def top_details():
    C = caster(S); on = lambda P, off=0.: np.array([[C.top(x, y)[0] * [1, np.sign(y) or 1, 1] + [0, 0, off] for x, y in r] for r in P])
    # Air for the crew: a low, smooth blister that opens forward, twice as wide as it is high
    xs, ys = np.linspace(-.560, -.200, 20), np.linspace(-.150, .150, 27); X, Y = np.meshgrid(xs, ys, indexing='ij'); base = on(np.stack([X, Y], -1)); w = .070 + .072 * smooth(-.58, -.24, X); h = np.clip(1 - (np.abs(Y) / w) ** 4, 0, 1) ** .6 * .036 * smooth(-.575, -.270, X); o = base.copy(); o[..., 2] += h - .0008; fr = o[-1]; inn = fr * [1, .95, 1] - [.004, 0, .005]; inn[:, 2] = np.maximum(inn[:, 2], base[-1][:, 2] + .002); lip = fix(grid(np.stack([fr, inn], 0), np.tile([1., 0, 0], (2, 27, 1)))); add('roofvent', A.charted(cat(fewer(fix_up(grid(o)), 5, .0004, 2), lip)), 'paint'); t = grid(np.stack([inn, inn + [-.10, 0, -.006]], 0)); add('roofvent_in', cat(t, t.flip(), box(-.292, 0, base[-1][13, 2] + .012, .008, .24, .036), box(-.232, 0, base[-1][13, 2] + .014, .044, .004, .032)), 'black_plastic')
    pins = [sit(PIN, C.top(x, y), s) for x, y in ((1.800, .330), (.960, .590)) for s in (1, -1)] + [sit(PIN, C.top(-2.020, .430), s) for s in (1, -1)]; add('pins', cat(*pins), 'alu'); w = wipers(C, ((.080, .560), (-.540, -.060)), .918, .940) + aerials(C, (-.86, .20), (-.90, -.20)) + [sit(box(0, 0, .005, .024, .016, .009, .004), C.top(1.00, .18), s) for s in (1, -1)]; add('wipers', cat(*w), 'black_plastic')

PODS = []; WIPERS = ((.080, .908, .520), (-.540, .908, .520))
def pods():
    """One flat, smooth pod across the nose; four lamps look out of its front."""
    C = caster(S); refl, glass, dark = [], [], []; r = .0560; Y = (.098, .262); z0, z1 = C.top(1.735, .010)[0][2], C.top(1.735, .330)[0][2]; zc = lambda y: z0 + .054 + (z1 + .056 - z0 - .054) * (y / .33) ** 2; xf = lambda y: 1.812 - .34 * y * y - .045 * np.abs(y); half = .345; ys = np.linspace(0, half, 53); a = np.linspace(0, 2 * math.pi, 41); rows = []
    # Cross sections from the middle outwards: open ring in front, long tail to the back
    prof = lambda y: 1 - .55 * smooth(.300, half, y) - .43 * smooth(.335, half, y)
    for y in ys:
        k = prof(y); x0 = xf(y); z = zc(y); t = np.linspace(-1, 1, 23); up = np.stack([x0 - (t + 1) / 2 * .235, 0 * t + y, z + k * .0660 * np.clip(1 - ((t + 1) / 2) ** 2.4, 0, 1) ** .8], 1); g = np.array([C.top(q[0], y)[0][2] for q in up]); up[:, 2] = np.maximum(up[:, 2], g + .001); rows.append(np.vstack([[x0 - .004, y, z - .066 * k], *[[x0 + .002 * t, y, z + (-.062 + .120 * t) * k] for t in np.linspace(0, 1, 17)], up[1:]]))     # fine in front, where the lamps are cut out
    s = fix_up(grid(np.array(rows))); top_, fr = s.split(lambda p, u: np.zeros(len(p)) + 1) if 0 else (s, None); g = grid(np.array(rows)); n = g.N * np.sign((g.N * [1., 0, .6]).sum(-1).mean()); shell_ = fix(Soup(g.P, n, g.U)); disc_ = lambda p, u: np.min([np.hypot(p[:, 1] - y, p[:, 2] - zc(y)) for y in Y], 0) - (r + .004); front = lambda p: p[:, 0] > xf(p[:, 1]) - .012; keep, _ = shell_.split(lambda p, u: np.where(front(p), -disc_(p, u), -1.)); body_ = [fewer(keep, 5, .0004, 2)]
    for y in Y:
        x, z = float(xf(y)), float(zc(y)); PODS.append((x + .012, y, z)); refl += [bowl(r - .002, .046, 36).move(x - .004, y, z), lathe([(r + .004, .003), (r + .002, .006), (r - .003, .004), (r - .003, -.006)], 36).rot('z', -90).move(x, y, z), lathe([(0, .006), (.012, .004), (.014, -.004), (.014, -.030)], 18).rot('z', -90).move(x - .012, y, z)]; glass.append(fix(lathe([(0, .0060), (r * .5, .0050), (r - .003, .0010)], 32).rot('z', -90)).move(x - .001, y, z))
    add('pod_body', cat(*body_).both(), 'black_gloss'); add('pod_reflector', cat(*refl).both(), 'chrome'); add('pod_glass', cat(*glass).both(), 'lens')

def trim():
    C = caster(S); h, g = mirror(.470, .885, .945, .094, .050, .110, .30, .60); add('mirrors', h.both(), 'paint', DARK); add('mirror_glass', g.both(), 'mirror'); f0 = C.side(.500, .852)[0]; add('mirror_arm', bar([f0 + [0, -.006, 0], (.500, .790, .890), (.500, .838, .918)], [.026, .017, .020], [.007, .006, .007], .6, 12, up=(0, 0, 1)).both(), 'black_plastic')
    # Door pull: a flush leaf on the horizon line
    x, z = -.520, S.LEVEL + .040; p, n = C.side(x, z); add('handle_well', sit(box(0, 0, .0008, .150, .030, .0022, .001, 2), (p, n)).both(), 'black_gloss'); add('handles', sit(bar([(-.066, 0, .002), (-.050, 0, .0055), (.050, 0, .0055), (.066, 0, .002)], .0095, .0030, .5, 10, up=(0, 0, 1)), (p, n)).both(), 'paint', DARK); add('repeater', sit(bar([(-.030, 0, .002), (-.024, 0, .005), (.024, 0, .005), (.030, 0, .002)], .0070, .0035, .5, 10, up=(0, 0, 1)), C.side(.640, S.LEVEL + .030)).both(), 'lens_orange'); bl = []
    for x in np.linspace(-.74, .72, 7): bl.append(sit(bolt(.0042, .0030), C.side(x, S.sill(x) - .070)))
    for x, z in ((1.640, .300), (1.660, .420), (-1.610, .310), (-1.690, .420)): bl.append(sit(bolt(.0042, .0030), C.side(x, z)))
    add('bolts', cat(*bl).both(), 'steel'); flaps(((.905, .620, .905, .335), (-1.690, .610, .895, .345)), 'black_plastic'); add('tow', cat(eye(2.095, .300, .215, 1), eye(-2.100, .330, .330, -1)), 'red'); EX.build(add)
    q = lambda x, sg, y, z, w, h, lean: Soup(*[getattr(fix(grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), a) for a in 'PNU']); pl = lambda s, k: Soup(s.P, s.N, np.stack([k[0] + s.U[..., 0] * k[2], k[1] + s.U[..., 1] * k[3]], -1)); xb = C.back(0, .717)[0][0]
    xn = C.front(0, .470)[0][0]; add('plates', cat(pl(q(xb + .007, -1, 0, .717, .46, .100, -.004), PLATE_UV), pl(q(xn + .006, 1, 0, .478, .34, .052, .001), PLATE_UV)), 'paint'); add('plate_back', box(xn, 0, .478, .010, .352, .060, .002), 'black_plastic')
    m1, e1 = place_badge(C.front(0, .590), .074, lift=.0006); m2, e2 = place_badge(C.back(0, .876), .074, lift=.0006); zt = .822; add('emblem_metal', cat(m1, m2, place_text(C.back, .290, zt - .0, 'OROSHI', .026), place_text(C.back, -.300, zt, 'NAGI', .026)), 'chrome'); add('emblem_enamel', cat(e1, e2), 'black_gloss')
PLATE_UV = (.9060, .6700, .0670, .0100)

def under():
    guard = extrude([(1.990, .190), (1.880, .162), (1.10, .150), (1.10, .162), (1.870, .176), (1.985, .204)], -.42, .42, .002); add('guard', cat(guard, *[box(1.50, y, .1460, .76, .020, .008, .003) for y in (-.28, -.09, .09, .28)]), 'alu')
    strakes = [extrude([(-1.80, .195), (-2.120, .225), (-2.140, .372), (-1.80, .345)], y - .0035, y + .0035, 0) for y in (-.600, -.460, -.320, -.180, .180, .320, .460, .600)]
    add('floor', cat(notched(-.880, .120, -.74, .74, .174, .226, -.100, .100, .286), box(.495, 0, .200, .76, 1.48, .05), box(.126, 0, .256, .012, .24, .08), *[box(0, y, .285, 1.62, .10, .14) for y in (-.68, .68)], box(WB, 0, .355, .84, .72, .32), box(-WB, .060, .430, .78, .78, .20), tube([(-WB, -.56, .300), (-WB, .56, .300)], .030, 10), box(-.960, .220, .276, .06, .33, .07, .010), box(-.960, -.285, .276, .06, .21, .07, .010), box(1.830, 0, .300, .30, 1.10, .14), box(-1.850, 0, .425, .36, 1.10, .014), box(-1.86, -.40, .340, .40, .36, .14, .030), box(-1.86, .40, .340, .40, .36, .14, .030), *strakes), 'black_plastic')
    u = np.linspace(0, 6.4, 46); P, N = S.SKIN(u, np.full(46, 1.4)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .178 + .010 * smooth(1.9, 1.6, P[:, 0]); o = smooth(6.1, 4.8, u) * .036 - .003; prof = [(-.040, .006), (0, .007), (.92, .005), (1., .002), (1., -.003), (.92, -.006), (-.040, -.006)]; add('splitter', outward(grid(np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1)), (1.0, .3, .178)).both(), 'black_plastic')

def build(): wheel(); wing(); top_details(); pods(); trim(); under()
