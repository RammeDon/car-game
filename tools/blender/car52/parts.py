"""Number 52: everything bolted to the shell. Wheels, brakes, flares with their screws, a wing on two stands, amber lamps in the corners, mirrors, four
pipes in a row, underbody with a deep splitter, badges."""
import body as B
import shape as S
from body import A, BASE, DARK, EX, SIGNAL, THIRD
from signs import *
from bolton import *
from shape import ARCH, RW, TF, WB

TOP = (-.018, -.200, .345)
def wheel():
    """10 x 16 rim, forged: seven stalks that part into two before they reach the rim, black, with a bright bolted lip."""
    tyre(RW, S.TYRE / 2, n=34); sp = []; f = np.linspace(0, 1, 9)
    for k in range(7):
        a0 = 2 * math.pi * k / 7; r = .044 + .072 * f; sp.append(bar(np.stack([np.sin(a0) * r, .0640 + .006 * f, np.cos(a0) * r], 1), .0135 - .0015 * f, .0125, .45, 12))
        for sg in (1, -1): r = .104 + f * .082; a = a0 + sg * math.radians(12.4) * smooth(-.20, .90, f); y = .0690 + .0310 * f ** 1.5; sp.append(bar(np.stack([np.sin(a) * r, y, np.cos(a) * r], 1), .0072 + .0040 * smooth(.75, 1, f), .0100 - .0015 * f, .45, 10))
    hub = lathe([(.0250, .0640), (.0265, .0800), (.0300, .0825), (.0480, .0815), (.0600, .0770), (.0670, .0700), (.0690, .0600), (.0690, .0340)], 42); add('rim', cat(barrel(.1160, n=56), hub, *sp), 'rim_coal'); lip = cat(lathe([(.1880, .1040), (.1920, .1075), (.1985, .1130), (.2030, .1165)], 56), ring(bolt(.0036, .0036, False).rot('x', -90).move(.1935, .1065, 0), 21, 'y', 4))
    cap, em = centre(.0835, .0210, .035); holes = brake(.166, .030, 4, 'gold', height=.074); add('nuts', cat(nuts(5, .0500, .0760, 36, .0094), em, lip), 'steel'); q, m = PARTS['tyre']; PARTS['tyre'] = (cat(q, holes[0], cap), m); add('disc_holes', words(RW, S.TYRE / 2), 'mark_white'); legs(.48, TOP, 'red'); cups(S, caster(S), TOP)

def wing():
    """A plank of a wing on two stands bolted through the boot lid, a flap behind it, straight plates at the ends."""
    C = caster(S); ys = np.linspace(-.860, .860, 39); fall = lambda y: np.clip(np.abs(y) / .86, 0, 1) ** 2; main = plane(ys, lambda y: (-1.985 - .010 * fall(y), 1.470 - .012 * fall(y), .300, -9), .095, .060, 20); flap = plane(ys, lambda y: (-2.278 - .010 * fall(y), 1.532 - .012 * fall(y), .090, -32), .10, .03, 9)
    end = rounded([(-1.950, 1.478), (-1.985, 1.352), (-2.330, 1.300), (-2.420, 1.345), (-2.440, 1.604), (-2.370, 1.612), (-2.040, 1.538)], [.03, .04, .05, .03, .02, .03, .05]); ye = .866; fins = cat(*[extrude(end, k * ye - .0060, k * ye + .0060, .0028) for k in (1, -1)]); sub = lambda q, m: Soup(q.P[m], q.N[m], q.U[m]); flat = lambda q, f: Soup(q.P, q.N, f(q.P.reshape(-1, 3), 0, 0).reshape(-1, 3, 2)); my, ny = fins.P[..., 1].mean(1), fins.N[..., 1].mean(1); side = ny * np.sign(my) > .5; l, r = side & (my > 0), side & (my < 0)
    yp = .470; z = lambda x: float(C.top(x, yp)[0][2]) - .010; leg = rounded([(-1.930, z(-1.930)), (-2.180, z(-2.180)), (-2.230, 1.330), (-2.200, 1.505), (-2.050, 1.480), (-2.020, 1.340)], [0, 0, .06, .02, .02, .06]); hole = rounded([(-2.040, 1.180), (-2.130, 1.180), (-2.160, 1.350), (-2.090, 1.350)], .018); legs_ = []
    for k in (1, -1): legs_ += [extrude(leg, k * yp - .0070, k * yp + .0070, .0030), bar(np.array([C.top(x, yp)[0] * [1, k, 1] + [0, 0, .004] for x in np.linspace(-1.950, -2.190, 7)]), .0290, .0050, .3, 12, up=(0, 0, 1))]
    add('wing', cat(A.on(main, 'blade'), flat(flap, SIGNAL), A.on(sub(fins, l), 'plateL'), A.on(sub(fins, r), 'plateR'), flat(sub(fins, ~side), DARK)), 'paint'); add('wing_struts', cat(*legs_), 'black_gloss')
    add('wing_bolts', cat(*[bolt(.0050, .0038).rot('x', -90 * k).move(x, k * (ye + .006), z_) for k in (1, -1) for x, z_ in ((-2.060, 1.472), (-2.200, 1.494), (-2.320, 1.545))], *[bolt(.0046, .0036).rot('x', -90 * s).move(x, k * yp + s * .0070, z_) for k in (1, -1) for s in (1, -1) for x, z_ in ((-2.085, 1.462), (-2.165, 1.474))], *[bolt(.0050, .0040).move(x, k * yp + s * .019, z(x) + .018) for k in (1, -1) for s in (1, -1) for x in (-1.966, -2.176)]), 'steel')

PODS = []; WIPERS = ((.080, 1.010, .520), (-.540, 1.010, .520))
def top_details():
    C = caster(S); p, d = scoop(C, -.150, -.560, 0., lambda t: .205 - .060 * t, lambda t: .046 * (1 - t) ** .9, rake=.4, n=(14, 23), lip=.006, deep=.10, square=7.); add('roofvent', A.on(p, 'top'), 'paint'); add('roofvent_in', cat(d, *bars_in(C, -.190, 0, .185, .032, 5)), 'black_plastic')
    pins = [sit(PIN, C.top(x, y), s) for x, y in ((2.110, .440), (.960, .610)) for s in (1, -1)] + [sit(PIN, C.top(-2.300, .600), s) for s in (1, -1)]; add('pins', cat(*pins), 'alu')
    w = wipers(C, ((.080, .600), (-.540, -.050)), 1.016, 1.038) + aerials(C, (-.80, .24), (-.88, -.22)) + [sit(box(0, 0, .005, .026, .018, .010, .004), C.top(.98, .24), s) for s in (1, -1)]; add('wipers', cat(*w), 'black_plastic')
def pods():
    """Two large lamps in the ends of the lower mouth, two amber ones for dust and fog in the corners."""
    C = caster(S); body, refl, glass, fog = [], [], [], []
    for y, z, r, out in ((.440, .378, .0760, .010), (.782, .392, .0600, -.034)):
        x = float(C.front(y, z)[0][0]) + out; PODS.append((x + .014, y, z)); c, m, g = spot(x, y, z, r, 34); body.append(c); refl.append(m); (glass if y < .6 else fog).append(g)
        if y < .6: body += [bar([(x - .045, y, z - r * .70), (x - .050, y, z - r - .030)], .020, .007, .5, 10, up=(1, 0, 0))] + [box(0, 0, r * 1.10, .0130, .0110, .0060, .002, 1).rot('x', 30 + 120 * k).move(x + .008, y, z) for k in range(3)]
    add('pod_body', cat(*body).both(), 'black_gloss'); add('pod_reflector', cat(*refl).both(), 'chrome'); add('pod_glass', cat(*glass).both(), 'lens'); add('fog_glass', cat(*fog).both(), 'lens_orange')

def trim():
    C = caster(S); h, g = mirror(.480, .970, 1.066, .108, .062, .104, .20, .46); add('mirrors', h.both(), 'paint', DARK); add('mirror_glass', g.both(), 'mirror'); f0 = C.side(.480, .955)[0]; add('mirror_arm', bar([f0 + [0, -.008, 0], (.500, .880, 1.004), (.505, .920, 1.036)], [.036, .024, .028], [.010, .009, .010], .6, 12, up=(0, 0, 1)).both(), 'black_plastic')
    x, z = -.590, .816; p, n = C.side(x, z); add('handle_well', sit(box(0, 0, .0010, .148, .036, .003, .001, 2), (p, n)).both(), 'black_gloss'); add('handles', sit(bar(curve([(-.062, 0, .003), (-.050, 0, .012), (0, 0, .015), (.050, 0, .012), (.062, 0, .003)], 12), .0085, .0048, .6, 10, up=(0, 0, 1)), (p, n)).both(), 'alu')
    add('repeater', sit(box(0, 0, .004, .060, .022, .008, .003, 1), C.side(.700, .900)).both(), 'lens_orange'); bl = []
    for i, (cx, cz, R) in enumerate(ARCH): bl += [sit(bolt(.0052, .0038), C.side(cx + math.cos(a) * (R + .040), cz + math.sin(a) * (R + .040))) for a in np.radians(np.linspace(5, 175, 11))]     # the screws of the flares
    bl += [sit(bolt(.0044, .0032), C.side(x, S.sill(x) - .070)) for x in np.linspace(-.72, .72, 7)] + [sit(bolt(.0044, .0032), C.side(x, z)) for x, z in ((1.905, .330), (1.905, .480), (-1.960, .360), (-1.985, .500), (-2.000, .620))]; add('bolts', cat(*bl).both(), 'steel')
    flaps(((.912, .640, .976, .350), (-1.790, .640, .985, .390))); add('tow', cat(eye(2.290, .240, .240, 1), eye(-2.400, .420, .345, -1)), 'red'); EX.build(add)
    # Rods that carry the splitter, two small fins on each corner
    F = lambda y, z: C.front(y, z)[0]; add('splitter_rods', cat(*[tube([F(y, .278) + [.002, 0, 0], F(y, .245) + [.052, 0, -.022]], .0045, 7) for y in (.16, .46)]).both(), 'alu'); ca = []
    for z0, l in ((.540, .150), (.490, .190)):
        xs = np.linspace(2.010 - l * .35, 2.010 + l * .30, 9); e = np.array([C.side(x, z0 + .10 * (2.01 - x))[0] for x in xs]); w = .046 * np.sin(np.linspace(.35, 1, 9) * math.pi) ** .6; ca.append(shell(np.stack([e + np.stack([0 * w, w * k - .004, .012 * k * w / .05], 1) for k in (0, .5, 1)], 1), .0035))
    add('canards', cat(*ca).both(), 'black_gloss')
    q = lambda x, sg, y, z, w, h, lean: Soup(*[getattr(fix(grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), a) for a in 'PNU']); pl = lambda s, k: Soup(s.P, s.N, np.stack([k[0] + s.U[..., 0] * k[2], k[1] + s.U[..., 1] * k[3]], -1))
    xb, xn = C.back(0, .578)[0][0], C.front(0, .520)[0][0]; add('plates', cat(pl(q(xb - .0145, -1, 0, .578, .46, .100, -.001), PLATE_UV), pl(q(xn + .0120, 1, 0, .520, .34, .052, .001), PLATE_UV)), 'paint'); add('plate_back', cat(box(xb - .004, 0, .578, .012, .476, .114, .003), box(xn + .004, 0, .520, .010, .352, .060, .002)), 'black_plastic')
    deep = lambda hit, d: (hit[0] - hit[1] * d, hit[1]); m1, e1 = place_badge(deep(C.front(0, .663), .030), .100); m2, e2 = place_badge(deep(C.back(0, .894), .028), .088); on = lambda y, z: deep(C.back(y, z), .0345); add('emblem_metal', cat(m1, m2, place_text(on, .182, .894, 'HARLAN', .028, .0040, track=.02), place_text(on, -.182, .894, 'DIAMONDBACK', .0170, .0040, track=.02)), 'chrome'); add('emblem_enamel', cat(e1, e2), 'black_gloss'); add('badge_foot', cat(box(C.front(0, .663)[0][0] - .064, 0, .663, .034, .070, .070, .008), box(C.back(0, .894)[0][0] + .031, 0, .894, .012, .062, .062, .003)), 'black_plastic')
PLATE_UV = (.9060, .5000, .0670, .0100)

def under():
    guard = extrude([(2.190, .226), (2.050, .188), (1.16, .168), (1.16, .180), (2.040, .202), (2.185, .240)], -.46, .46, .002); add('guard', cat(guard, *[box(1.60, y, .1650, .86, .020, .008, .003) for y in (-.28, -.09, .09, .28)]), 'alu')
    xe = lambda y: float(caster(S).back(abs(y), .48)[0][0]) + .012; strakes = [extrude([(-2.02, .220), (xe(y) + .025, .250), (xe(y), .430), (-2.02, .400)], y - .0040, y + .0040, 0) for k in (1, -1) for y in (k * .285, k * .420, k * .555, k * .690)]; add('floor', cat(floor_plate(-.980, .150, .82, .188, .232, ((-.100, .100),), .312), box(.560, 0, .206, .84, 1.60, .040), *[box(0, y, .306, 1.76, .10, .15) for y in (-.780, .780)], box(WB, 0, .385, .90, .74, .34), box(-WB, .160, .460, .84, .44, .20), box(-WB, -.160, .460, .84, .44, .20), box(-WB, .120, .345, .28, .16, .14, .050), tube([(-WB, -.62, .325), (-WB, .62, .325)], .036, 12), box(-1.050, .330, .296, .06, .26, .07, .010), box(-1.050, -.330, .296, .06, .26, .07, .010), box(2.000, 0, .330, .30, 1.24, .15), box(-2.110, 0, .480, .44, 1.14, .014), *strakes), 'black_plastic')
    # Deep splitter: a blade that stands far out in front
    u = np.linspace(0, 6.6, 48); P, N = S.SKIN(u, np.full(48, 1.4)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .216 + .008 * smooth(2.0, 1.75, P[:, 0]); o = smooth(6.3, 4.6, u) * .066 - .003; prof = [(-.040, .007), (0, .008), (.92, .006), (1., .002), (1., -.003), (.92, -.007), (-.040, -.007)]; add('splitter', outward(grid(np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1)), (1.2, .3, .216)).both(), 'black_plastic')

def build(): wheel(); wing(); top_details(); pods(); trim(); under()
