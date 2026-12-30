"""Number 21: everything bolted to the shell. Wheels, brakes, the wing on its struts, roof vent, lamp boxes, mirrors, latches, exhaust, floor, badges."""
import body as B
import shape as S
from body import A, DARK, EX, LIGHT, SIGNAL, halves
from bolton import *
from tusk import lampbox
from shape import ARCH, RW, TF, TR, WB

TOP = (-.018, -.180, .300)
def wheel():
    """8 x 16 rim, cast: five fat spokes, each split into two legs that spread towards the rim, with a deep pocket between them."""
    tyre(RW, .1125, n=34); sp = []; r = np.linspace(.040, .1820, 9); f = np.linspace(0, 1, 9); y = .0760 + .0100 * np.sin(f * math.pi * .60); o = .0125 + .0245 * f ** 1.3
    sp.append(bar(np.stack([0 * r, y - .0100, r], 1), o + .004, .0045, .5, 10, up=(0, 1, 0)))      # floor of the pocket
    for k in (1, -1): sp.append(bar(np.stack([k * o, y, r], 1), .0105 - .0020 * f, .0125, .45, 16, up=(0, 1, 0)))
    sp.append(bar(np.stack([[-.030, .0835, .1620], [.030, .0835, .1620]]), .0060, .0090, .5, 10, up=(0, 1, 0)))
    web = lathe([(.0720, .0600), (.0500, .0640), (.0300, .0640)], 40); hub = lathe([(.0240, .0790), (.0255, .0920), (.0290, .0940), (.0460, .0930), (.0580, .0890), (.0660, .0830), (.0690, .0740), (.0690, .0340)], 44)
    add('rim', cat(barrel(.1030, n=56), web, hub, ring(cat(*sp), 5, 'y', 0), ring(bolt(.0034, .0032, False).rot('x', -90).move(.1895, .0915, 0), 20, 'y', 9)), 'rim_orange')
    cap, em = centre(.0950, .0205, .033); holes = brake(.150, .026, 2, 'alu', height=.066); add('nuts', cat(nuts(5, .0490, .0890, 36, .0090), em), 'steel'); q, m = PARTS['tyre']; PARTS['tyre'] = (cat(q, holes[0], cap), m); add('disc_holes', words(RW, .1125), 'mark_white'); legs(.44, TOP, 'yellow'); cups(S, caster(S), TOP)

def wing():
    """Large blade with a flap high over the tail, on two leaning struts and thin stays, side plates far outside."""
    C = caster(S); ye = .728; fall = lambda y: np.clip(np.abs(y) / ye, 0, 1) ** 2; ys = np.linspace(-ye, ye, 33); up = plane(ys, lambda y: (-1.632, 1.470 - .010 * fall(y), .250, -9), .11, .06, 20); flap = plane(ys, lambda y: (-1.876, 1.524 - .010 * fall(y), .082, -34), .10, .03, 9)
    fin = rounded([(-1.585, 1.440), (-1.640, 1.392), (-1.900, 1.330), (-1.975, 1.350), (-1.985, 1.572), (-1.930, 1.584), (-1.660, 1.520)], [.02, .03, .03, .03, .02, .03, .04]); fins = cat(*[extrude(fin, k * (ye + .005) - .0055, k * (ye + .005) + .0055, .0026) for k in (1, -1)]); sub = lambda q, m: Soup(q.P[m], q.N[m], q.U[m]); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2)); my, ny = fins.P[..., 1].mean(1), fins.N[..., 1].mean(1); side = ny * np.sign(my) > .5; l, r = side & (my > 0), side & (my < 0)
    add('wing', cat(A.on(up, 'blade'), flat(flap, SIGNAL), A.on(sub(fins, l), 'plateL'), A.on(sub(fins, r), 'plateR'), flat(sub(fins, ~side), DARK)), 'paint')
    yp = .570; st = []; foot = lambda x: float(C.top(x, yp)[0][2]) - .008; lean = [(-1.560, foot(-1.560)), (-1.690, foot(-1.690)), (-1.800, 1.418), (-1.790, 1.470), (-1.660, 1.462)]
    for k in (1, -1): st += [extrude(rounded(lean, [0, 0, .01, .01, .01], 4), k * yp - .0060, k * yp + .0060, .0028)] + [tube([(-1.700, k * yp, 1.440), (-1.520, k * (yp - .06), float(C.top(-1.520, yp - .06)[0][2]) - .005)], .0075, 8), sit(box(0, 0, .003, .060, .040, .008, .002, 1), C.top(-1.520, yp - .06), k), box(-1.625, k * yp, foot(-1.625) + .012, .150, .046, .012, .003, 1)]
    add('wing_struts', cat(*st), 'black_gloss'); add('wing_bolts', cat(*[bolt(.0045, .0035).rot('x', -90 * k).move(x, k * (ye + .0106), z) for k in (1, -1) for x, z in ((-1.690, 1.478), (-1.820, 1.498), (-1.905, 1.545))], *[bolt(.0042, .0032).rot('x', -90 * s).move(x, k * yp + s * .0062, z) for k in (1, -1) for s in (1, -1) for x, z in ((-1.700, 1.440), (-1.760, 1.446), (-1.610, 1.050), (-1.680, 1.050))]), 'steel')

PODS = []; WIPERS = ((.070, .916, .500), (-.490, .916, .500))
def top_details():
    C = caster(S); on = lambda P, off=0.: np.array([[C.top(x, y)[0] * [1, np.sign(y) or 1, 1] + [0, 0, off] for x, y in r] for r in P])
    # Low scoop in the middle of the roof for the crew, open to the front
    xs, ys = np.linspace(-.500, -.130, 13), np.linspace(-.150, .150, 17); X, Y = np.meshgrid(xs, ys, indexing='ij'); base = on(np.stack([X, Y], -1)); T = base.copy(); round_ = 1 - np.abs(Y / .150) ** 5; T[..., 2] += .002 + .052 * smooth(-.510, -.200, X) * round_; lid = shell(T, .005); add('roofvent', A.charted(lid), 'paint'); add('roofvent_in', cat(fix_up(grid(base + [0, 0, .0022])), *[tube([base[-1][k] + [-.010, 0, 0], T[-1][k] + [-.012, 0, -.003]], .0035, 6) for k in (5, 11)], *[box(base[4][k][0], base[4][k][1], base[4][k][2] + .010, .030, .040, .012, .003, 1) for k in (5, 11)]), 'black_plastic')
    pins = [sit(PIN, C.top(x, y), k) for x, y in ((1.790, .470), (1.500, .610), (-1.815, .34)) for k in (1, -1)]; latch = cat(box(0, 0, .004, .060, .022, .006, .002, 1), box(.012, 0, .010, .034, .016, .005, .002, 1), tube([(-.004, -.007, .010), (-.030, -.007, .009), (-.034, 0, .009), (-.030, .007, .009), (-.004, .007, .010)], .0016, 5))
    pins += [sit(latch, C.side(x, z), k) for x, z in ((.640, .825), (.655, .430), (-.555, .845), (-.550, .390)) for k in (1, -1)] + [sit(latch, C.top(-.560, .420), k) for k in (1, -1)]; add('pins', cat(*pins), 'alu')
    w = wipers(C, ((.070, .520), (-.490, -.055)), .918, .938) + aerials(C, (-.72, .30), (-.80, -.28)) + [sit(box(0, 0, .005, .024, .016, .010, .004), C.top(1.02, .20), k) for k in (1, -1)]; add('wipers', cat(*w), 'black_plastic')
def pods():
    """Four lamps in two boxes on the nose; the outlet of the cooler blows out between them."""
    C = caster(S); out = [lampbox(C, 1.892, .800, .0640, k * .262, .158, (k * .1880, k * .3360)) for k in (1, -1)]; add('pod_shell', cat(*[o[0] for o in out]), 'paint', halves); add('pod_body', cat(*[q for o in out for q in o[1]]), 'black_gloss'); add('pod_reflector', cat(*[q for o in out for q in o[2]]), 'chrome'); add('pod_glass', cat(*[q for o in out for q in o[3]]), 'lens'); PODS.extend(out[0][4])

def trim():
    C = caster(S); h, g = mirror(.520, .806, .968, .086, .054, .072, .16, .34); add('mirrors', h.both(), 'paint', halves); add('mirror_glass', g.both(), 'mirror'); f0 = C.side(.480, .888)[0]; add('mirror_arm', bar([f0 + [0, -.008, 0], (.510, .744, .916), (.532, .780, .938)], [.020, .013, .016], [.008, .007, .008], .6, 12, up=(0, 0, 1)).both(), 'black_plastic')
    x, z = -.448, .803; p, n = C.side(x, z); add('handle_well', sit(box(0, 0, .0010, .110, .034, .003, .001, 1), (p, n)).both(), 'black_gloss'); add('handles', sit(bar([(-.044, 0, .003), (-.036, 0, .011), (.036, 0, .011), (.044, 0, .003)], .0060, .0035, .6, 9, up=(0, 0, 1)), (p, n)).both(), 'alu'); add('repeater', sit(box(0, 0, .004, .050, .020, .008, .003, 1), C.side(.800, .735)).both(), 'lens_orange')
    # Screws along the upper edge of the boxes, along the flange of the openings and round the intake
    bl = [sit(bolt(.0044, .0032), C.side(x, S.edge(x) - .012)) for x in list(np.linspace(-1.700, -.900, 8)) + list(np.linspace(.840, 1.560, 7))]
    for i, (cx, cz, R) in enumerate(ARCH): bl += [sit(bolt(.0036, .0026), C.side(cx + math.cos(a) * (R + .019), cz + math.sin(a) * (R + .019))) for a in np.radians(np.linspace(4, 176, 13) if i == 0 else np.linspace(4, 142, 11))]
    for x in np.linspace(-.42, .58, 6): bl.append(sit(bolt(.0042, .0030), C.side(x, S.sill(x) - .080)))
    for x, z in ((-.880, .700), (-.868, .560), (-.862, .440)): bl.append(sit(bolt(.0040, .0030), C.side(x, z)))
    add('bolts', cat(*bl).both(), 'steel'); flaps(((.800, .640, .884, .345), (-1.710, .640, .884, .365)))
    # Two small fins on each corner of the bib press the nose down
    ca = []
    for z0, l in ((.505, .150), (.462, .190)):
        xs = np.linspace(1.800 - l * .35, 1.800 + l * .30, 9); e = np.array([C.side(x, z0 + .10 * (1.80 - x))[0] for x in xs]); w = .052 * np.sin(np.linspace(.35, 1, 9) * math.pi) ** .6; ca.append(shell(np.stack([e + np.stack([0 * w, w * k - .004, .012 * k * w / .05], 1) for k in (0, .5, 1)], 1), .0035))
    add('canards', cat(*ca).both(), 'black_gloss')
    p, n = C.side(.420, .830); cap = lathe([(0, .016), (.022, .016), (.026, .012), (.026, .012), (.040, .010), (.046, .002), (.046, 0)], 26).rot('x', 90); add('filler', cat(sit(cap, (p, n), -1), sit(box(0, 0, .018, .040, .012, .006, .002, 1), (p, n), -1)), 'alu'); lp = lambda x, y, z, s_: bar(curve([(x, y, z), (x + s_ * .050, y, z + .010), (x + s_ * .072, y, z - .022), (x + s_ * .045, y, z - .050), (x - s_ * .010, y, z - .045)], 18), .017, .0022, .7, 8, up=(0, 1, 0)); add('tow', cat(lp(1.918, .455, .275, 1), lp(-1.860, -.590, .400, -1)), 'red'); EX.build(add)
    q = lambda x, sg, y, z, w, h, lean: Soup(*[getattr(fix(grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), a) for a in 'PNU']); pl = lambda s, k: Soup(s.P, s.N, np.stack([k[0] + s.U[..., 0] * k[2], k[1] + s.U[..., 1] * k[3]], -1)); xb = C.back(0, .734)[0][0]; xf = C.front(0, .507)[0][0]
    add('plates', cat(pl(q(xb + .008, -1, 0, .734, .46, .100, -.002), PLATE_UV), pl(q(xf + .004, 1, 0, .507, .36, .056, .001), PLATE_UV)), 'paint'); add('plate_back', box(xf - .002, 0, .507, .010, .370, .064, .002), 'black_plastic')
    m1, e1 = place_badge(C.front(0, .640), .086, lift=.0010); m2, e2 = place_badge(C.back(0, .872), .080, lift=.0010); add('emblem_metal', cat(m1, m2, place_text(C.back, -.265, .872, 'SOLITAIRE', .026, track=.03)), 'chrome'); add('emblem_enamel', cat(e1, e2, place_text(C.back, .250, .872, 'CAUSSE', .026, track=.03)), 'black_gloss')     # dark on the white half
PLATE_UV = (.8800, .3200, .0670, .0100)

def under():
    guard = extrude([(1.840, .226), (1.720, .200), (1.000, .176), (1.000, .188), (1.715, .212), (1.835, .240)], -.42, .42, .002); add('guard', cat(guard, *[box(1.37, y, .1885, .68, .020, .008, .003) for y in (-.26, -.09, .09, .26)]), 'alu')
    # Under the tail: gearbox and shafts to all four wheels, a cradle of tubes that carries the silencer
    tb = [tube(curve([(-1.540, .380, .330), (-1.640, .390, .306), (-1.810, .380, .312), (-1.845, .290, .314), (-1.850, 0, .314)], 18), .0130, 9), tube([(-1.560, .385, .320), (-1.540, .460, .450)], .0130, 9), tube([(-1.670, .388, .306), (-1.670, 0, .306)], .0100, 8), tube([(-1.810, .380, .312), (-1.770, .470, .470)], .0110, 8)]; add('frame', cat(*tb).both(), 'cage')
    add('floor', cat(box(0, 0, .188, 1.72, 1.34, .024), *[box(0, y, .280, 1.52, .11, .18) for y in (-.69, .69)], box(WB, 0, .37, .80, .64, .32), box(-1.260, 0, .410, .30, .28, .24, .040, 3), box(-.960, 0, .410, .32, .64, .22, .030, 2), box(-1.250, -.020, .285, .28, .22, .07, .020), *[tube([(x, k * .10, .325), (x, k * .40, .322)], .021, 10) for x in (WB, -WB) for k in (1, -1)], *[tube([(-WB, k * .14, .325), (-WB, k * .185, .325), (-WB, k * .215, .325)], [.040, .046, .026], 14) for k in (1, -1)], tube([(1.00, 0, .245), (-.80, 0, .260)], .030, 12), box(1.640, 0, .31, .28, 1.04, .15)), 'black_plastic')
    # Deep bib: a blade that stands out in front, carried by two short rods
    u = np.linspace(0, 6.6, 46); P, N = S.SKIN(u, np.full(46, 1.4)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .204 + .008 * smooth(1.7, 1.45, P[:, 0]); o = smooth(6.3, 4.6, u) * .048 - .003; prof = [(-.040, .006), (0, .007), (.92, .005), (1., .002), (1., -.003), (.92, -.006), (-.040, -.006)]; add('splitter', outward(grid(np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1)), (.9, .3, .20)).both(), 'black_plastic')
    r = lambda y: tube([C_front(y, .262) + [.002, 0, 0], C_front(y, .230) + [.034, 0, -.020]], .0040, 7); add('splitter_rods', cat(r(.30), r(.12)).both(), 'alu')
def C_front(y, z): return caster(S).front(y, z)[0]

def build(): wheel(); wing(); top_details(); pods(); trim(); under()
