"""Number 12, cockpit: a flat dashboard with a fold in the middle like the bonnet, an angular hood over the driver's display, switches in two steps
on carbon, cage, seats and crew."""
import body as B
import shape as S
from cabin import *
from shape import ATLAS, WB

WHEEL = (.340, .880, .380)
def dash(c):
    yy = np.linspace(-.715, .715, 45); front = np.array([caster(S).front(y, .985)[0][0] - .016 for y in yy]); prof = [(1., .940), (.62, .950), (.18, .954), (.06, .951), (.010, .940), (.000, .925), (.030, .902), (.034, .880), (.030, .868), (.090, .815), (.13, .790), (.42, .770), (.62, .700), (.66, .560)]
    pr = curve(np.c_[np.array(prof), np.zeros(len(prof))], 52)[:, :2]; ridge = lambda y: np.clip(1 - np.abs(y) / .16, 0, 1); P = np.array([[(.450 + (f - .450) * max(k, 0) + min(k, 0) * .5 + .030 * (abs(y) / .70) ** 3, y, z + (.016 * ridge(y) if z > .90 else 0)) for k, z in pr] for y, f in zip(yy, front)]); g = grid(P); mid = np.array([.62, 0, .80]); top = fix(Soup(g.P, g.N * np.sign(((g.P - mid) * g.N)[..., [0, 2]].sum(-1).mean()), g.U))
    # Hood: six flat sides, open towards the driver, longer at the top
    D = c.dy; hexa = np.array([(.120, .905), (.128, .955), (.088, 1.012), (0, 1.022), (-.088, 1.012), (-.128, .955), (-.120, .905)]); rows = [(.398, 1.00, 0), (.404, 1.03, .002), (.490, 1.03, .000), (.600, .95, -.030), (.680, .86, -.075)]; H = np.array([np.stack([np.full(7, x) + (.020 * (hexa[:, 1] < .93)), D + hexa[:, 0] * w, .93 + (hexa[:, 1] - .93) * w + dz], 1) for x, w, dz in rows]); faces = []
    for a in range(len(H) - 1):
        for b in range(6): faces.append(np.array([[H[a, b], H[a, b + 1]], [H[a + 1, b], H[a + 1, b + 1]]]))
    hood = cat(*[outward(grid(f), (.5, D, .92)) for f in faces]); inn = cat(*[outward(grid(np.array([[H[0, b] + (np.array([0, D, .95]) - H[0, b]) * [0, .045, .045], H[0, b + 1] + (np.array([0, D, .95]) - H[0, b + 1]) * [0, .045, .045]], [H[2, b] * [1, 1, 1] + (np.array([0, D, .95]) - H[2, b]) * [0, .08, .08], H[2, b + 1] + (np.array([0, D, .95]) - H[2, b + 1]) * [0, .08, .08]]])), (.45, D, .95)).flip() for b in range(6)]); lip = cat(*[fix(Soup(q.P, np.tile([-1., 0, 0], (len(q), 3, 1)), q.U)) for q in [grid(np.array([[H[0, b], H[0, b + 1]], [H[0, b] + (np.array([0, D, .95]) - H[0, b]) * [0, .045, .045], H[0, b + 1] + (np.array([0, D, .95]) - H[0, b + 1]) * [0, .045, .045]]])) for b in range(6)]])
    lu = np.linspace(0, 6.6, 24); lp = np.stack([c.Q(lu, np.full(24, 17.0), .008), c.Q(lu, np.full(24, 16.6), .012), c.Q(lu, np.full(24, 16.6), .012) + [-.040, 0, -.030]], 1); lg = grid(lp); scut = fix(Soup(lg.P, lg.N * np.sign(((np.array([-.2, 0, 1.2]) - lg.P) * lg.N).sum(-1).mean()), lg.U)).both(); add('dash', cat(fewer(top, 6, .0005, 2.5), hood, inn, lip, scut), 'dash')
    c.screens((.462, .9180, .9900, .156), (.4405, -.330, .986, 1.028, .148)); bz = [box(.462, D, .9130, .018, .186, .009, .003), box(.468, D, .9955, .018, .186, .009, .003), box(.465, D + .0845, .954, .018, .009, .098, .003), box(.465, D - .0845, .954, .018, .009, .098, .003), box(.478, D, .954, .010, .184, .100, .002)]
    ty, tz, tx = -.330, 1.002, .440; bz += [box(tx + .026, ty, tz, .046, .178, .070, .008, 2), box(tx + .034, ty, tz - .044, .030, .070, .026, .004), box(.500, ty - .150, .970, .075, .060, .034, .006, 2)] + [facing(disc(.0045, .008, 10), tx - .002, ty - .056 + .028 * k, tz - .0265) for k in range(5)]; add('gauge_box', cat(*bz), 'black_plastic')
    # Middle: two carbon steps, the upper one with a row of toggles, the lower one with knobs; fuses in front of the co-driver
    pl = lambda y, z, w, h, x, a: box(0, 0, 0, .006, w, h, .0022, 2).rot('y', a).move(x, y, z); con = [pl(0, .902, .300, .046, .432, -14), pl(0, .838, .250, .078, .424, 8), pl(-.375, .872, .260, .074, .436, 0), box(.450, 0, .872, .050, .270, .012, .003, 1)]; tun = np.array([(-.62, .100, .33), (-.30, .110, .385), (0, .110, .415), (.30, .110, .440), (.52, .115, .560), (.60, .120, .700)]); a = np.linspace(0, math.pi, 15); e = lambda v, k: np.sign(v) * np.abs(v) ** k; T = np.array([np.stack([np.full(15, x), e(np.cos(a), .45) * w, .250 + e(np.sin(a), .45) * (h - .250)], 1) for x, w, h in curve(tun, 20)]); con.append(outward(grid(T), (0, 0, .30))); add('console', cat(*con), 'carbon')
    sw, tg = [], []; x = .428
    for j in range(8): y = .126 - j * .036; sw.append(facing(NUT, x - .002, y, .900, -14)); tg.append(toggle(x - .004, y, .901, 1 if j % 3 else -1)); tg.append(box(x - .0075, y, .9185, .0010, .020, .0055, .0003, 1).rot('y', 0)) if j % 2 == 0 else None
    for j in range(4): y = .088 - j * .046; sw.append(facing(knob(.0135), x - .009, y, .852, 8)); tg.append(box(x - .0265, y, .859, .0016, .0022, .0070, .0004))
    for j in range(4): y = .088 - j * .046; sw.append(facing(disc(.0095, .006, 14), x - .004, y, .815, 8))
    for i in range(3):
        for j in range(7): sw.append(box(.4315, -.270 - j * .035, .894 - i * .0225, .010, .015, .0150, .002, 1))
    for y in (-.590, .600): sw.append(facing(lathe([(.0, .004), (.012, .008), (.026, .006), (.034, .010), (.038, .006), (.039, -.004)], 26), .462, y, .895))
    add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*tg), 'alu'); add('red_bits', cat(facing(cat(disc(.0150, .010, 22), disc(.0110, .020, 22)), x - .008, -.100, .852, 8), facing(disc(.0085, .010, 14), x - .004, -.100, .815, 8), bottle(-.700, .085, .372), bottle(-.700, -.085, .372)), 'red')
    c.levers((.262, .100, .240, .128, .905), (.110, .042, .166, .056, .815)); c.pedals(); add('int_mirror_body', cat(box(.180, 0, 1.272, .022, .24, .058, .010, 3), tube([(.185, 0, 1.288), (.140, 0, 1.345)], .007, 8)), 'black_plastic'); add('int_mirror', box(.1675, 0, 1.272, .002, .224, .046, .0008), 'mirror')

def build():
    c = Cabin(S, [(S.f_wind, .033), (S.f_rear, .034), (S.f_gF, .020), (S.f_gR, .020)], WHEEL); c.lining([[(.850, .27), (.850, .838), (-.345, .895), (-.345, .30)], [(-.375, .30), (-.375, .895), (-1.05, .920), (-.985, .760), (-.900, .560), (-.885, .32)]])
    pocket = lambda x0, x1, z: cat(bar([(x0, .752, z), ((x0 + x1) / 2, .749, z - .005), (x1, .752, z)], .0045, .010, .7, 8, up=(0, 1, 0)), bar([(x0, .772, z - .12), (x0, .755, z - .07), (x0, .752, z)], .006, .006, .8, 8), bar([(x1, .772, z - .12), (x1, .755, z - .07), (x1, .752, z)], .006, .006, .8, 8)); add('door_cards', cat(*c.cards, pocket(.42, -.20, .52)).both(), 'carbon')
    st = lambda x: bar(curve([(x + .02, .770, .705), (x, .742, .720), (x - .14, .739, .725), (x - .16, .770, .710)], 12), .010, .003, .6, 8, up=(0, 1, 0)).both(); add('sills_top', cat(fewer(c.shelf(.640, -1.24, 22.0), 6, .0005, 3), st(.18), st(-.62)), 'dash'); add('door_strap', cat(st(.20).move(0, 0, -.035)), 'red')
    dash(c); c.steering(3); c.cage(-.470, 6.65, (-1.300, .500, .680), cant_u=(8.4, 10.6), header=(.045, .062, .070)); sh = c.seats('fabric'); c.people(sh, ATLAS)
    # Plate with the emblem on the door sill, floor, bulkheads
    add('tub', cat(c.houses(), *[box(-.505, y, .245, 1.25, .618, .02) for y in (-.421, .421)], box(.505, 0, .245, .77, 1.46, .02), *[box(-.02, y, .262, 1.60, .090, .010) for y in (-.765, .765)], box(.890, 0, .560, .03, 1.32, .62), box(-1.300, 0, .600, .80, 1.36, .05, .012), box(-.900, 0, .452, .04, 1.40, .32), *[box(-.900, y, .280, .04, .56, .07) for y in (-.42, .42)], box(-1.690, 0, .760, .03, 1.42, .50)), 'lining')
