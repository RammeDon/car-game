"""Number 41, cockpit: an open shelf from door to door, a square instrument box in front of the driver, bare metal and round dials.
Seats and arms are the ones of number 17, moved to this car; dashboard, steering wheel, cage and floor are its own; the people come from crew.py."""
from body import *
from data import DX, DZ, MAT
import car_interior as C17
import carlib, crew
DY = .37
def moved(name, soup, mat, uv=None, **k): return add(name, soup.move(DX, 0, DZ), mat, uv, **k)
DIALS = {'tach': (1452, 2425, 104), 'speed': (1452, 2650, 104), 'boost': (1452, 2860, 80), 'oil': (1452, 3040, 80), 'water': (3212, 2430, 80)}   # centre and radius in the livery, where the windows have no paint
CREW = {'L': (20, 10, 1080, 380), 'R': (2740, 1050, 1080, 380), 'tagL': (3110, 3890, 440, 90), 'tagR': (3560, 3890, 440, 90), 'page': (3800, 3710, 250, 170)}

def lining():
    """Inner skins of pillars, roof and doors from the same surfaces as the outside, painted like the shell."""
    g = fix(green_sheet(2.0))
    for f in (f_wind, f_rear, f_gF, f_gR): _, g = g.split(lambda p, u: f(p, u) + .001)
    _, g = g.split(lambda p, u: p[:, 2] - top(p[:, 0], p[:, 1]) + .004); add('lining', lighter(g.offset(-.016).flip(), None, 5, .0005, 2).both(), 'shell')
    x = np.linspace(.50, -1.62, 22); y = plan(GB, np.linspace(4.2, 11.6, 90))[0]; yy = np.interp(-x, -y[:, 0], y[:, 1]); z = top(x, yy)
    b = fix(body_sheet(2.4)); door, _ = b.split(lambda p, u: when(p[:, 1] > .45, np.maximum(poly_sdf(xz(p), [(.76, .24), (.76, .945), (-1.62, .945), (-1.62, .24)]), p[:, 2] - CREASE(p[:, 0]) - .060))); _, door = door.split(lambda p, u: when(p[:, 0] < -.4, f_open(AR, .115)(p))); shell = door.offset(-.050).flip(); add('door_shell', lighter(shell, None, 5, .0005, 2).both(), 'shell')
    cards, scr = [], []
    for x0, x1, z1 in ((.585, -.385, .900), (-.455, -.860, .900)): # one flat sheet a door, screwed on
        cx, cz = np.meshgrid(np.linspace(x0, x1, 12), np.linspace(.36, z1, 8), indexing='ij'); c = fix(grid(np.stack([cx, sidey(cx, np.minimum(cz, CREASE(cx) - .04)) - .064, cz], -1), np.tile([0, -1.0, 0], (12, 8, 1)))); cards += [c, wall(c.edges(), vec=(0, .012, 0))]; q = [(t, h) for t in np.linspace(x0 - .02, x1 + .02, 6 if x0 > 0 else 4) for h in (.38, z1 - .02)] + [(t, .64) for t in (x0 - .02, x1 + .02)]; scr += [lathe([(0, .0035), (.0045, .003), (.006, 0)], 8).scale(1, -1, 1).move(a, float(sidey(a, min(h, CREASE(a) - .04))) - .0645, h) for a, h in q]
    add('door_cards', cat(*cards).both(), 'alu'); edge = np.interp(x, [-1.62, -1.2, .5], [.62, .69, .705]); shelf = grid(np.stack([np.stack([x, yy - .006, z + .004], 1), np.stack([x, edge, z - .001], 1)], 1)); cap = fix_up(shelf); lip = fix(grid(np.stack([np.stack([x, edge, z - .001], 1), np.stack([x, edge + .012, z - .060], 1)], 1), np.tile([0, -1., 0], (22, 2, 1)))); add('sills_top', cat(cap, lip, box(.560, .708, .865, .250, .050, .110, .005)).both(), 'dash')
    pull = [tube(curve([(q + .10, .745, .735), (q + .07, .712, .748), (q - .05, .710, .750), (q - .09, .745, .738)], 18), .0090, 8) for q in (.02,)] + [box(.42, .742, .800, .085, .022, .022, .004), tube(curve([(-.600, .748, .735), (-.625, .715, .745), (-.690, .715, .745), (-.715, .748, .738)], 14), .0085, 8)]; add('door_bits', cat(*scr, *pull, lathe([(0, .030), (.024, .028), (.028, .020), (.028, 0)], 18).scale(1, -1, 1).move(-.20, .752, .60)).both(), 'alu')
    pock = [box(.20, .720, .450, .44, .008, .120, .003), box(.20, .737, .392, .44, .032, .008, .002)] + [box(.20 + s * .22, .737, .450, .006, .032, .120, .001) for s in (1, -1)]; add('door_pocket', cat(*pock).both(), 'carbon'); add('door_strap', box(-.27, .738, .47, .20, .012, .032, .004).both(), 'signal')

def dash():
    taper = lambda s: Soup(np.stack([s.P[..., 0], s.P[..., 1] * (1 - .150 * smooth(.42, .62, s.P[..., 0])), s.P[..., 2]], -1), s.N, s.U)
    up = extrude(rounded([(.640, .936), (.440, .936), (.424, .930), (.424, .912), (.440, .906), (.640, .906)], [.002, .012, .006, .006, .012, .002], 4), -.700, .700, .002); low = extrude(rounded([(.640, .800), (.432, .800), (.420, .790), (.420, .772), (.452, .758), (.640, .750)], [.002, .008, .006, .006, .01, .002], 4), -.700, .700, .002); back = box(.600, 0, .855, .012, 1.40, .12); cheek = [box(.520, y, .855, .165, .008, .112) for y in (-.690, -.462, .690)]; knee = extrude(rounded([(.640, .752), (.500, .752), (.535, .640), (.640, .600)], .006, 3), -.665, .665, .002)
    # Instrument box: square, standing on the shelf, with a short hood
    B = box(.490, DY, .9005, .170, .372, .190, .006, 2); hood = extrude(rounded([(.560, 1.002), (.372, 1.006), (.366, .999), (.372, .992), (.560, .988)], [.002, .005, .004, .005, .002], 3), DY - .190, DY + .190, .002); ch = [box(.392, DY + s * .187, .9465, .048, .006, .100, .001) for s in (1, -1)]; add('dash', cat(taper(up), taper(low), taper(back), *cheek, taper(knee), B, hood, *ch), 'dash')
    X = .4040; fc = lambda y, z, o=0.: np.array([X - o, y, z]); pl = [box(X + .002, DY, .9010, .004, .350, .172, .001)]; gw, gh = .0640, .0235; gz = .9510
    add('gauge_face', fix(grid(np.array([[fc(DY + s * gw, gz + t * gh, .0060) for t in (-1, 1)] for s in (1, -1)]), np.tile([-1., 0, 0], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), 'gauge')
    fr = [box(X - .004, DY, gz + s * (gh + .003), .010, 2 * gw + .012, .006, .001) for s in (1, -1)] + [box(X - .004, DY + s * (gw + .003), gz, .010, .006, 2 * gh + .010, .001) for s in (1, -1)]; tx = .4300; trip = cat(box(tx + .035, -.330, .9740, .070, .176, .066, .005, 2), box(tx + .040, -.330, .9400, .05, .060, .014, .002)); add('gauge_box', cat(*fr, trip), 'black_plastic')
    add('trip_face', fix(grid(np.array([[[tx - .0010, -.255, .9525], [tx - .0010, -.255, .9955]], [[tx - .0010, -.405, .9525], [tx - .0010, -.405, .9955]]]), np.tile([-1., 0, 0], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), 'trip')
    # Centre plate of bare metal on the shelf: three dials for the engine over two rows of switches
    cx_0 = .4180; plate_ = box(cx_0 + .003, .020, .8530, .006, .268, .104, .0015); faces, bz, nd = [], [], []
    def dial(x, y, z, r, key, turn):
        th = np.linspace(0, 2 * math.pi, 37); rr = np.linspace(0, 1, 3); P = np.stack([np.full((37, 3), x - .0045), y - rr[None] * r * np.cos(th)[:, None], z + rr[None] * r * np.sin(th)[:, None]], -1); px, py, pr = DIALS[key]; U = np.stack([(px + rr[None] * np.cos(th)[:, None] * pr) / 4096, 1 - (py - rr[None] * np.sin(th)[:, None] * pr) / 4096], -1); faces.append(fix(grid(P, np.tile([-1., 0, 0], (37, 3, 1)), U)))
        bz.append(lathe([(r - .0005, .004), (r, .0085), (r + .0024, .0095), (r + .004, .0075), (r + .004, 0)], 36).rot('z', 90).move(x, y, z)); a = math.radians(turn); d = np.array([0, -math.cos(a), math.sin(a)]); c = np.array([x - .0072, y, z]); nd.extend([tube([c - d * r * .18, c + d * r * .80], [.0015, .0007], 5), lathe([(0, .0035), (.0040, .003), (.0050, 0)], 12).rot('z', 90).move(x - .0055, y, z)])
    dial(X, DY + .1190, .9500, .0400, 'speed', 222); dial(X, DY - .1190, .9500, .0400, 'tach', 225)
    for y, k, t in ((.108, 'boost', 200), (.036, 'oil', 110), (-.036, 'water', 95)): dial(cx_0, y, .8780, .0265, k, t)
    add('dials', cat(*faces), 'paint'); add('dial_rims', cat(*bz), 'black_gloss'); add('dial_needles', cat(*nd), 'red'); sw, al, rd = [], [plate_, *pl], []
    for i in range(7): y = .128 - i * .0310; al.append(tube([(cx_0, y, .8280), (cx_0 - .019, y, .8280 + (.007 if i % 3 else -.007))], [.0030, .0038], 7)); sw.append(lathe([(0, .0045), (.0062, .004), (.0072, 0)], 8).rot('z', 90).move(cx_0, y, .8280))
    for i in range(6): sw.append(box(X - .002, DY + (i - 2.5) * .020, .8620, .008, .013, .012, .0012))
    for y in (DY + .112, DY - .112): sw.append(lathe([(0, .013), (.010, .012), (.012, .008), (.012, 0)], 16).rot('z', 90).move(X, y, .8620))
    for z in (.858, .884): al += [hexhead(.0045, .003).rot('z', 90).move(cx_0, y, z - .005 if z < .87 else z + .012) for y in (.147, -.107)]
    rd += [lathe([(0, .026), (.0125, .024), (.0145, .018), (.0145, .010), (.018, .006), (.018, 0)], 18).rot('z', 90).move(cx_0, -.085, .8720), lathe([(0, .012), (.0080, .011), (.0095, .006), (.0095, 0)], 14).rot('z', 90).move(X, DY + .150, .8620)]
    # Name of the maker on the front of the shelf, before the co-driver; the bird beside it
    face = lambda q: np.stack([.4236 - q[:, 2], -q[:, 0], q[:, 1]], 1); al += [bend(word('SKARV', .0120, 0, .0010, .006).move(.330, .9210, 0), face), bend(bird(.0220, 0, .0012, 0, .012).move(.268, .9210, 0), face)]
    con = rounded([(.58, .30), (.58, .755), (.500, .755), (.455, .640), (.36, .500), (-.12, .455), (-.12, .30)], [.01, .01, .02, .04, .08, .01, .01], 5); add('console', extrude(con, -.100, .100, .005), 'carbon'); add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*al), 'alu')
    add('red_bits', cat(*rd, *[lathe([(0, -.17), (.044, -.16), (.049, -.13), (.049, .13), (.035, .17), (.013, .18), (0, .18)], 20).move(x, -.62, .315) for x in (-.70,)], lathe([(0, -.19), (.050, -.18), (.055, -.15), (.055, .15), (.040, .19), (.015, .20), (0, .20)], 20).move(-.74, -.05, .42)), 'red')
    # Gear lever with a round knob in an open gate, long hand brake, pedals, floor
    lev = cat(tube(curve([(.040, .050, .46), (.055, .056, .64), (.075, .078, .800)], 16), .0080, 10), tube(curve([(-.05, -.040, .43), (.00, -.030, .60), (.100, -.010, .790)], 16), .0110, 10), box(.035, .045, .488, .17, .13, .006, .001), box(-.03, -.04, .478, .12, .04, .05, .004)); add('levers', lev, 'alu'); add('knobs', cat(ball(.0765, .0800, .8180, .0245, 18, 12), tube([(.070, -.0165, .725), (.106, -.0085, .805)], .0165, 12), lathe([(0, .06), (.018, .058), (.030, .035), (.038, .012), (.046, 0)], 20).rot('x', 90).move(.042, .051, .490)), 'rubber')
    ped = [box(.735, DY + y, .385, .014, .058, .080, .003) for y in (.095, 0)] + [box(.735, DY - .10, .365, .014, .050, .150, .003)] + [tube([(.748, DY + y, .40), (.775, DY + y, .56)], .008, 6) for y in (.095, 0, -.10)]; add('pedals', cat(*ped, box(.52, DY, .262, .40, .46, .006, .002), box(.64, -DY, .30, .012, .44, .14, .003)), 'alu')
    add('tub', cat(*[box(-.375, y, .245, 1.01, .638, .02) for y in (-.431, .431)], box(.455, 0, .245, .65, 1.50, .02), *[box(-1.12, y, .245, .52, w, .02) for y, w in ((.215, .39), (-.325, .17))], box(-.25, 0, .360, 1.6, .25, .06, .02), *[box(-.25, y, .285, 1.6, .012, .10) for y in (-.119, .119)], box(.80, 0, .56, .03, 1.50, .64), box(-1.54, 0, .660, .04, .92, .66), box(-1.54, 0, .87, .04, 1.30, .14), *[box(.77, s * .755, .56, .10, .03, .66) for s in (1, -1)], box(-1.22, 0, .4745, .60, .82, .291, .05), *[box(-.927, y, .290, .012, w, .10) for y, w in ((.215, .39), (-.325, .17))], box(-.885, 0, .53, .02, 1.44, .55), box(-1.22, 0, .800, .68, 1.38, .012, .003)), 'shell')
    add('int_mirror_body', cat(box(.215, 0, 1.262, .020, .240, .056, .006, 3), tube([(.22, 0, 1.28), (.250, 0, 1.345)], .006, 6)), 'black_plastic'); add('int_mirror', box(.2035, 0, 1.262, .002, .224, .044, .0008), 'mirror')

def steering():
    """Round, deep, three flat metal spokes with holes; the bird on the pad. Axis along -X, origin in the middle."""
    a = np.linspace(0, 2 * math.pi, 49)[:-1]; add('steer_rim', cat(tube(np.stack([np.zeros(48), np.cos(a) * .165, np.sin(a) * .165], 1), .0150, 12, closed=True), lathe([(0, -.0160), (.0340, -.0160), (.0385, -.0185), (.0400, -.0240), (.0400, -.0360)], 32).rot('z', 90)), 'suede'); k = np.linspace(-.08, .08, 5); b = bird(.0520, -.0155, -.0140, 0, .012); emb = fix(Soup(np.stack([-(b.P[..., 2]) * -1 * -1, -b.P[..., 0], b.P[..., 1]], -1), np.stack([-b.N[..., 2], -b.N[..., 0], b.N[..., 1]], -1), b.U)); emb = Soup(np.stack([.0325 - (b.P[..., 2] + .0155) - .0170, -b.P[..., 0], b.P[..., 1]], -1), emb.N, b.U); add('steer_mark', cat(tube(np.stack([k * 0, np.sin(k) * .1652, np.cos(k) * .1652], 1), .0157, 12), fix(emb)), 'yellow')
    sp = []
    for ang in (90, 270, 180):
        pol = rounded([(-.0200, .030), (.0200, .030), (.0150, .110), (.0200, .157), (-.0200, .157), (-.0150, .110)], [.001, .001, .02, .001, .001, .02], 3); loops = [pol] + [np.stack([np.cos(t) * q, c + np.sin(t) * q], 1) for c, q in ((.066, .0085), (.092, .0072), (.116, .0062)) for t in [np.linspace(0, 2 * math.pi, 15)[:-1]]]; s = solid(loops, -.0015, .0015); back = Soup(s.P * [1, 1, -1], s.N * [1, 1, -1], s.U); back = Soup(back.P[(back.N[..., 2] < -.5).all(1)], back.N[(back.N[..., 2] < -.5).all(1)], back.U[(back.N[..., 2] < -.5).all(1)]); s = cat(s, fix(back)); s = Soup(np.stack([-s.P[..., 2], -s.P[..., 0], s.P[..., 1]], -1), np.stack([-s.N[..., 2], -s.N[..., 0], s.N[..., 1]], -1), s.U); r = np.hypot(s.P[..., 1], s.P[..., 2]); P = s.P.copy(); P[..., 0] += .038 * smooth(.155, .055, r); sp.append(fix(Soup(P, s.N, s.U)).rot('x', ang))
    add('steer_hub', cat(*sp, lathe([(.0385, -.0350), (.0480, -.0370), (.0480, -.0370), (.0480, -.0450), (.0480, -.0450), (.0300, -.080), (.0280, -.080), (.0280, -.22)], 28).rot('z', 90)), 'alu'); add('steer_buttons', cat(*[lathe([(0, .012), (.007, .011), (.0085, 0)], 12).rot('z', 90).move(.030, y, z) for y, z in ((.080, .017), (-.080, .017))]), 'red')

def cage():
    """Welded tubes along pillars and roof, a cross behind the seats, two crossed bars in every front door."""
    p = []; hz = lambda x, y, d=.050: (x, y, float(roof(x, abs(y))) - d)
    for s in (1, -1):
        A = [corner(4.05, z) for z in (1.00, 1.15, 1.285)]; p += [[(.570, s * .715, .27), (.560, s * .715, .82), (A[0][0] - .055, s * (A[0][1] - .058), 1.00), (A[1][0] - .052, s * (A[1][1] - .054), 1.15), (A[2][0] - .055, s * (A[2][1] - .048), 1.290), hz(.080, s * .560), hz(-.300, s * .566), hz(-.540, s * .562)]]
        p += [[(-.600, s * .700, .27), (-.594, s * .700, .92), (-.578, s * .628, 1.18), (-.560, s * .545, 1.310), hz(-.550, s * .42, .046)], [(-.565, s * .54, 1.300), (-1.440, s * .54, .85)], [(.560, s * .712, .36), (-.592, s * .700, .76)], [(.555, s * .712, .72), (-.597, s * .700, .40)], [hz(-.550, s * .42, .046), hz(-.550, 0, .046)], [(-.900, s * .54, 1.128), (-.900, s * .66, .930)]]
    p += [[hz(.180, .535, .052), hz(.185, 0, .046), hz(.180, -.535, .052)], [hz(.150, .52), hz(-.540, -.49)], [hz(.150, -.52), hz(-.540, .49)], [(-.594, .700, .92), (-.594, -.700, .92)], [(-.572, .56, 1.275), (-.597, -.69, .38)], [(-.572, -.56, 1.275), (-.597, .69, .38)], [(.548, .71, .74), (.548, -.71, .74)], [(-1.430, .54, .855), (-1.430, -.54, .855)]]
    st = [q for q in p if len(q) == 2]; bent = [q for q in p if len(q) > 2]; pads = [tube(curve([hz(.05, s * .562), hz(-.22, s * .565), hz(-.50, s * .562)], 10)[1:-1], .0285, 12) for s in (1, -1)]; feet = [box(x, s * y, .262, .12, .10, .008, .002) for s in (1, -1) for x, y in ((.570, .70), (-.600, .69))]
    add('cage', cat(*[tube(q, .0200, 10) for q in st], *[tube(curve(q, 40), .0200, 10) for q in bent], *feet), 'cage'); add('cage_pads', cat(*pads), 'fabric')

def build():
    lining(); dash(); steering(); cage(); C17.add = add; C17.arms(); sh, ins, rl = zip(*[C17.seat(s) for s in (1, -1)])
    moved('seat_shell', cat(*sh), 'carbon'); moved('seat_pad', cat(*ins), 'seat_cloth'); moved('seat_rails', cat(*rl), 'alu'); crew.build(carlib.add, DY, (DX, 0, DZ), CREW, sh[0].move(DX, 0, DZ))
