"""Number 33, cockpit: one level shelf like a wing from door to door with a thin red line along its edge, a small display in a smooth round hood, a
carbon column in the middle, grey seats set low and far back."""
import body as B
import shape as S
from cabin import *
from shape import ATLAS, WB

WHEEL = (.326, .792, .370); DZ = -.092
def dash(c):
    yy = np.linspace(-.700, .700, 45); front = np.array([caster(S).front(y, .945)[0][0] - .016 for y in yy]); prof = [(1., .876), (.62, .888), (.20, .892), (.07, .890), (.018, .881), (.0, .866), (.012, .851), (.055, .843), (.105, .838), (.125, .815), (.135, .740), (.30, .705), (.60, .640), (.64, .480)]
    pr = curve(np.c_[np.array(prof), np.zeros(len(prof))], 54)[:, :2]; X0 = lambda y: .452 + .040 * (abs(y) / .70) ** 3; P = np.array([[(X0(y) + (f - X0(y)) * max(k, 0), y, z) for k, z in pr] for y, f in zip(yy, front)]); g = grid(P); mid = np.array([.62, 0, .78]); top = fix(Soup(g.P, g.N * np.sign(((g.P - mid) * g.N)[..., [0, 2]].sum(-1).mean()), g.U)); add('dash_line', bar(np.array([[X0(y) - .0012, y, .8665] for y in np.linspace(-.690, .690, 41)]), .0016, .0020, 1., 6, up=(0, 0, 1)), 'red')
    # Round hood, a tube with a slanted mouth that runs out in the shelf
    D = c.dy; e = lambda v, k: np.sign(v) * np.abs(v) ** k; t = np.linspace(0, 2 * math.pi, 49); oval = lambda x, w, h, z, lean: np.stack([x - lean * np.sin(t), D + e(np.cos(t), .55) * w, z + e(np.sin(t), .60) * h], 1); H = [oval(.412, .1080, .0540, .866, .014), oval(.416, .1120, .0580, .866, .014), oval(.490, .1120, .0580, .866, 0), oval(.600, .1040, .0480, .862, 0), oval(.690, .0800, .0220, .858, 0)]; hood = outward(grid(curve_rows(H, 12)), (.52, D, .866)); inn = outward(grid(np.array([H[0], oval(.420, .1035, .0495, .866, .014), oval(.480, .1035, .0495, .866, 0)])), (.47, D, .866)).flip()
    lu = np.linspace(0, 6.6, 24); lp = np.stack([c.Q(lu, np.full(24, 17.0), .008), c.Q(lu, np.full(24, 16.6), .012), c.Q(lu, np.full(24, 16.6), .012) + [-.040, 0, -.026]], 1); lg = grid(lp); scut = fix(Soup(lg.P, lg.N * np.sign(((np.array([-.2, 0, 1.2]) - lg.P) * lg.N).sum(-1).mean()), lg.U)).both(); add('dash', cat(fewer(top, 6, .0005, 2.5), fewer(hood, 6, .0005, 2), inn, scut), 'dash')
    c.screens((.446, .8310, .9010, .152), (.4405, -.330, .920, .962, .148)); bz = [box(.446, D, .8260, .016, .182, .009, .003), box(.450, D, .9060, .016, .182, .009, .003), box(.448, D + .0820, .866, .016, .010, .092, .003), box(.448, D - .0820, .866, .016, .010, .092, .003), box(.459, D, .866, .006, .196, .092, .002)]
    ty, tz, tx = -.330, .936, .440; bz += [box(tx + .026, ty, tz, .046, .178, .070, .010, 3), box(tx + .034, ty, tz - .040, .030, .070, .026, .004)] + [facing(disc(.0045, .008, 10), tx - .002, ty - .056 + .028 * k, tz - .0265) for k in range(5)]; add('gauge_box', cat(*bz), 'black_plastic')
    # The column: a carbon board that hangs from the shelf and leans towards the driver, everything on it in level rows
    ang = 16; up = np.array([math.sin(math.radians(ang)), 0, math.cos(math.radians(ang))]); nrm = np.array([-math.cos(math.radians(ang)), 0, math.sin(math.radians(ang))]); base = np.array([.448, 0, .840]); on = lambda q, y, h: frame(q, base + up * h + [0, y, 0], [0, -1., 0], up, nrm); put = lambda q, y, h: on(q.rot('x', 90), y, h); con = [on(relief([(rounded([(-.118, -.335), (.118, -.335), (.118, -.006), (-.118, -.006)], .016, 4), [])], .005, .0012), 0, 0)]; tun = np.array([(-.62, .100, .29), (-.30, .110, .325), (0, .110, .340), (.20, .112, .360), (.32, .118, .470), (.40, .118, .560)]); a = np.linspace(0, math.pi, 15); T = np.array([np.stack([np.full(15, x), e(np.cos(a), .45) * w, .210 + e(np.sin(a), .45) * (h - .210)], 1) for x, w, h in curve(tun, 20)]); con.append(outward(grid(T), (0, 0, .26))); add('console', cat(*con), 'carbon'); sw, tg, rd, wh = [], [], [], []
    for r_, h in enumerate((-.045, -.088, -.131)):
        for j in range(5): y = .080 - j * .040; sw.append(on(box(0, 0, .007, .026, .017, .008, .003, 2), y, h)); (wh if (r_ + j) % 4 else rd).append(on(box(0, .003, .0113, .010, .0022, .0008, .0002, 1), y, h))
    for j in range(3): y = .070 - j * .070; sw += [put(cat(disc(.0210, .006, 26, .002), disc(.0165, .024, 26, .003)), y, -.196)]; wh.append(on(box(0, .010, .0243, .0022, .0100, .0008, .0002, 1), y, -.196))
    for j in range(5): y = .080 - j * .040; sw.append(put(disc(.0105, .006, 14), y, -.248)); tg.append(put(disc(.0070, .009, 14), y, -.248))
    rd += [put(cat(disc(.0155, .010, 22), disc(.0115, .021, 22)), .062, -.295), bottle(-.700, .085, .330), bottle(-.700, -.085, .330)]; tg.append(on(tube([(0, 0, .004), (0, .006, .014), (0, .016, .028)], [.0028, .0030, .0046], 9), -.010, -.298)); sw.append(put(NUT, -.010, -.298)); sw += [on(box(0, 0, .006, .052, .026, .006, .002, 1), -.075, -.296)]
    for y in (-.585, .585): sw.append(facing(lathe([(.0, .004), (.012, .008), (.026, .006), (.034, .010), (.038, .006), (.039, -.004)], 26), .492, y, .815))
    add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*tg), 'alu'); add('red_bits', cat(*rd), 'red'); add('switch_marks', cat(*wh), 'white')
    c.levers((.230, .100, .222, .128, .900), (.080, .042, .136, .056, .805)); shift(('levers', 'knobs'), 0, 0, -.076); c.pedals(.780, .262); shift(('pedals',), 0, 0, -.052); add('int_mirror_body', cat(box(.180, 0, 1.150, .020, .22, .048, .009, 3), tube([(.185, 0, 1.164), (.140, 0, 1.222)], .006, 8)), 'black_plastic'); add('int_mirror', box(.1690, 0, 1.150, .002, .206, .038, .0008), 'mirror')
def curve_rows(H, n):
    """More rows between a few cross sections, along a smooth line."""
    H = np.array(H); from scipy.interpolate import PchipInterpolator; t = np.linspace(0, 1, len(H)); return PchipInterpolator(t, H)(np.linspace(0, 1, n))

def build():
    c = Cabin(S, [(S.f_wind, .033), (S.f_rear, .036), (S.f_gF, .020), (S.f_gR, .021)], WHEEL, .37, -.012, DZ); c.lining([[(.790, .25), (.790, .790), (-.625, .872), (-.625, .28)], [(-.660, .28), (-.660, .872), (-1.05, .896), (-1.00, .745), (-.915, .55), (-.900, .30)]], foot=.878)
    add('door_cards', cat(*c.cards, bar([(.42, .738, .47), (.10, .732, .463), (-.30, .738, .47)], .0050, .013, .7, 8, up=(0, 1, 0))).both(), 'carbon'); st = lambda x, z: bar(curve([(x + .02, .755, z - .012), (x, .728, z), (x - .15, .725, z + .004), (x - .17, .755, z - .008)], 12), .011, .003, .6, 8, up=(0, 1, 0)).both(); add('sills_top', fewer(c.shelf(.600, -1.32, 22.0), 6, .0005, 3), 'dash'); add('door_strap', st(.16, .645), 'red')
    dash(c); c.steering(2, flat=.022); c.cage(-.490, 6.65, (-1.330, .490, .640), cant_u=(8.4, 10.6), header=(.050, .068, .078), foot_x=.600, foot_y=.688); sh = c.seats('seat_grey'); c.people(sh, ATLAS)
    # Low seats need the feet a little higher: everything in front of the knees is lifted
    lift = lambda x: .042 * smooth(.16, .50, x)
    for k in [k for k in PARTS if k.startswith(('suit', 'boots', 'notes', 'badges'))]: q, m = PARTS[k]; PARTS[k] = (Soup(np.stack([q.P[..., 0], q.P[..., 1], q.P[..., 2] + lift(q.P[..., 0])], -1), q.N, q.U), m)
    add('tub', cat(c.houses(), *[box(-.505, y, .199, 1.25, .618, .02) for y in (-.421, .421)], box(.505, 0, .199, .77, 1.44, .02), *[box(-.02, y, .228, 1.60, .080, .050) for y in (-.730, .730)], box(.890, 0, .520, .03, 1.30, .62), box(-1.300, 0, .560, .80, 1.32, .05, .012), box(-.900, 0, .410, .04, 1.36, .32), *[box(-.900, y, .240, .04, .56, .07) for y in (-.42, .42)], box(-1.690, 0, .740, .03, 1.38, .44)), 'lining')
