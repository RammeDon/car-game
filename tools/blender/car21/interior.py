"""Number 21, cockpit of 1986: a flocked shelf with a cut-off binnacle for the display, the rev counter alone in a pot of its own beside it, five round
dials in one long black slot under the shelf, a sloping switch plate of bare aluminium in the middle, orange seats, tubes everywhere."""
import body as B
import shape as S
from cabin import *
from shape import ATLAS

DY = .345; WHEEL = (.352, .835, .340)
# Dials in the livery picture: centre and radius in pixels
DIALS = {'tach': (3900, 2260, 100), 'boost': (3660, 2260, 56), 'oil': (3560, 2430, 56), 'water': (3690, 2430, 56), 'fuel': (3820, 2430, 56), 'temp': (3950, 2430, 56)}
def dash(c):
    yy = np.linspace(-.680, .680, 41); front = np.array([caster(S).front(y, .930)[0][0] - .016 for y in yy]); prof = [(1., .904), (.62, .910), (.18, .908), (.06, .905), (.004, .897), (.0, .888), (.006, .880), (.040, .876), (.045, .850)]
    P = np.array([[(.462 + (f - .462) * max(k, 0) + .030 * (abs(y) / .68) ** 3, y, z) for k, z in prof] for y, f in zip(yy, front)]); g = grid(P); top = fix(Soup(g.P, g.N * np.sign(((g.P - np.array([.62, 0, .80])) * g.N)[..., [0, 2]].sum(-1).mean()), g.U)); lu = np.linspace(0, 6.4, 22); lp = np.stack([c.Q(lu, np.full(22, 17.0), .008), c.Q(lu, np.full(22, 16.6), .012), c.Q(lu, np.full(22, 16.6), .012) + [-.040, 0, -.022]], 1); lg = grid(lp); scut = fix(Soup(lg.P, lg.N * np.sign(((np.array([-.2, 0, 1.2]) - lg.P) * lg.N).sum(-1).mean()), lg.U)).both()
    # Binnacle with straight, cut-off corners; pot of the rev counter to the right of it
    D = c.dy; hood = lambda x, w, h: np.array([[x, D + a * w, .884 + b * h] for a, b in ((1, -.1), (1, .55), (.66, 1), (-.66, 1), (-1, .55), (-1, -.1))]); G = np.array([hood(.416, .112, .086), hood(.420, .116, .090), hood(.520, .116, .088), hood(.650, .108, .034)]); hg = [outward(grid(G[:, k:k + 2]), (.5, D, .87)) for k in range(5)]
    G = np.array([hood(.416, .112, .086), hood(.424, .106, .080), hood(.520, .106, .080)]); hg += [outward(grid(G[:, k:k + 2]), (.47, D, .90)).flip() for k in range(5)]
    def aim(q, p, d):
        """A flat part (x to the right, y up, z towards the eye) at p, turned towards the driver."""
        n = np.array(d, float) / np.linalg.norm(d); r = np.cross([0, 0, 1.], n); r /= np.linalg.norm(r); return frame(q, p, r, np.cross(n, r), n)
    pot = np.array([.470, D - .188, .942]); look = np.array([-.245, D, 1.105]) - pot; body_ = lathe([(.0520, .0060), (.0540, .0120), (.0565, .0110), (.0575, .0040), (.0560, -.030), (.0400, -.075), (.0, -.080)], 36).rot('x', 90); add('dash', cat(fewer(top, 7, .0005, 3), *hg, scut, box(.700, 0, .640, .010, 1.32, .420), box(.560, 0, .826, .170, 1.30, .070, .010, 2)), 'dash')
    lean = math.radians(12); up = np.array([math.sin(lean), 0, math.cos(lean)]); nrm = np.array([-math.cos(lean), 0, math.sin(lean)]); base = np.array([.456, 0, .800]); on_face = lambda q, y, h, o=0.: frame(q, base + up * h + nrm * o + [0, y, 0], [0, -1., 0], up, nrm)
    s2 = math.radians(38); up2 = np.array([math.sin(s2), 0, math.cos(s2)]); nrm2 = np.array([-math.cos(s2), 0, math.sin(s2)]); base2 = np.array([.352, 0, .640]); on_two = lambda q, y, h, o=0.: frame(q, base2 + up2 * h + nrm2 * o + [0, y, 0], [0, -1., 0], up2, nrm2)      # switch plate, sloping towards the crew
    plate_ = lambda pts, r=.010: relief([(rounded(np.array(pts, float), r, 4), [])], .0016, .0004, -.0010); rivet = lathe([(0, .0030), (.0026, .0026), (.0042, 0)], 7).rot('x', 90)
    add('panel_dark', cat(on_face(plate_([(-.150, .012), (.205, .012), (.205, .082), (-.150, .082)], .030), 0, 0), on_face(plate_([(-.500, -.070), (.560, -.070), (.560, .098), (-.500, .098)], .004), 0, 0, -.004)), 'black_gloss'); add('panel', cat(on_two(plate_([(-.125, .0), (.125, .0), (.125, .165), (-.125, .165)]), 0, 0), *[on_two(rivet, y, h, .0014) for y in (-.115, .115) for h in (.010, .155)], *[on_face(rivet, y, h, .0014) for y in (-.200, .145) for h in (.018, .076)]), 'alu')
    faces, rims, need = [], [], []
    def dial(r, key, ang, put):
        th = np.linspace(0, 2 * math.pi, 37); rr = np.linspace(0, 1, 3); X, Y = rr[None] * np.cos(th)[:, None], rr[None] * np.sin(th)[:, None]; P = np.stack([X * r, Y * r, 0 * X], -1); g = grid(P, np.tile([0, 0, 1.], (37, 3, 1)), np.stack([(DIALS[key][0] + X * DIALS[key][2]) / 4096, 1 - (DIALS[key][1] - Y * DIALS[key][2]) / 4096], -1)); faces.append(put(fix(g), .0040)); rims.append(put(lathe([(r * .97, .0045), (r * .97, .0100), (r * .97, .0100), (r * 1.06, .0115), (r * 1.12, .0085), (r * 1.12, 0)], 34).rot('x', 90), 0)); a = math.radians(ang); d = np.array([math.cos(a), math.sin(a), 0]); need.append(put(cat(tube([-d * r * .2 + [0, 0, .003], d * r * .80 + [0, 0, .003]], [.0015, .0006], 5), lathe([(0, .0042), (.0036, .0036), (.0046, 0)], 12).rot('x', 90)), .0040))
    dial(.0500, 'tach', 218, lambda q, o: aim(q, pot + look / np.linalg.norm(look) * o, look)); rims += [aim(body_, pot, look), box(pot[0] + .020, pot[1], .912, .030, .030, .040, .004)]
    for j, (key, ang) in enumerate((('boost', 230), ('oil', 95), ('water', 80), ('fuel', 120), ('temp', 100))): dial(.0290, key, ang, lambda q, o, j=j: on_face(q, .118 - j * .0725, .047, o))
    add('dials', cat(*faces), 'paint'); add('dial_rims', cat(*rims), 'black_gloss'); add('dial_needles', cat(*need), 'red')
    c.screens((.466, .8920, .9460, .142), (.4385, -.320, .940, .982, .148)); ty, tz, tx = -.320, .956, .438; bz = [box(.468, D, .8875, .016, .166, .008, .002), box(.472, D, .9505, .016, .166, .008, .002), box(.470, D + .077, .919, .016, .008, .070, .002), box(.470, D - .077, .919, .016, .008, .070, .002), box(.482, D, .919, .010, .164, .072, .002), box(tx + .026, ty, tz, .046, .172, .066, .005, 2), box(tx + .034, ty, tz - .040, .030, .070, .022, .004)] + [facing(disc(.0045, .008, 10), tx - .002, ty - .056 + .028 * j, tz - .0265) for j in range(5)]; add('gauge_box', cat(*bz), 'black_plastic')
    sw, tg, rd, wh = [], [], [], []; nut_ = cat(disc(.0088, .003, 6, .001), lathe([(.0055, .009), (.0062, .003)], 10)).rot('x', 90)
    for i, h in enumerate((.128, .080)):
        for j in range(6): y = .098 - j * .0392; u_ = 1 if (j * 2 + i) % 3 else -1; sw.append(on_two(nut_, y, h, .001)); tg.append(on_two(tube([(0, 0, .004), (0, .004 * u_, .012), (0, .011 * u_, .024)], [.0022, .0024, .0036], 8), y, h, .001)); wh.append(on_two(box(0, -.019, .0012, .022, .006, .0006, .0002, 1), y, h, .001))
    rd += [on_two(cat(disc(.0170, .012, 22), disc(.0125, .022, 22)).rot('x', 90), .080, .032, .001)] + [on_two(disc(.0085, .010, 14).rot('x', 90), y, .032, .001) for y in (.020, -.015)] + [bottle(-.560, .055, .340, .044, .16), bottle(-.560, -.055, .340, .044, .16)]; sw += [on_two(cat(disc(.0125, .012, 18), disc(.0090, .016, 18)).rot('x', 90), y, .032, .001) for y in (-.055, -.092)]
    # Fuses and relays in front of the co-driver, his lamp on a bent neck
    for j in range(8):
        for h in (.066, .030): sw.append(on_face(box(0, 0, .006, .022, .024, .014, .002, 1), -.275 - j * .034, h, .001))
    neck = curve([(.450, -.560, .905), (.440, -.560, .985), (.380, -.545, 1.010), (.330, -.520, .990)], 16); sw += [tube(neck, .0048, 8), lathe([(0, .030), (.012, .026), (.020, .004), (.020, -.004), (.0, -.004)], 18).rot('x', 118).move(.322, -.516, .984)]
    add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*tg), 'alu'); add('red_bits', cat(*rd), 'red'); add('switch_marks', cat(*wh), 'white')
    con = [box(.05, 0, .268, 1.10, .150, .130, .020, 3), extrude([(.200, .33), (.340, .628), (.455, .775), (.560, .800), (.560, .33)], -.122, .122, .006)]; add('console', cat(*con), 'carbon'); c.levers((.232, .085, .216, .112, .905), (.110, .030, .150, .038, .800)); shift(('levers', 'knobs'), 0, 0, -.045); c.pedals(.780, .256); shift(('pedals',), 0, 0, -.045)
    add('int_mirror_body', cat(box(.270, 0, 1.232, .020, .20, .050, .008, 2), tube([(.275, 0, 1.246), (.255, 0, 1.306)], .006, 8)), 'black_plastic'); add('int_mirror', box(.2590, 0, 1.232, .002, .186, .040, .0008), 'mirror')

def build():
    c = Cabin(S, [(S.f_wind, .031), (S.f_gF, .020), (S.f_gR, .017), (S.f_rear, .034)], WHEEL, DY, .010, -.045); c.lining([[(.850, .27), (.850, .862), (-.620, .908), (-.620, .27)]], foot=.886)
    add('door_cards', cat(*c.cards, bar([(.36, .708, .48), (.0, .704, .475), (-.36, .708, .48)], .0045, .012, .7, 8, up=(0, 1, 0))).both(), 'carbon'); st = lambda x, z: bar(curve([(x + .02, .728, z), (x, .698, z + .014), (x - .15, .695, z + .018), (x - .17, .728, z + .004)], 12), .011, .003, .6, 8, up=(0, 1, 0)).both(); add('sills_top', fewer(c.shelf(.605, -1.40, 22.0, drop=.130), 6, .0005, 3), 'dash'); add('door_strap', cat(st(.24, .650), st(-.30, .670)), 'red')
    dash(c); c.steering(3, flat=.012, slots=True, mark='yellow', r=.0155); c.cage(-.475, 6.65, (-.690, .450, .815), cant_u=(8.4, 10.6), header=(.190, .208, .216), foot_x=.610, foot_y=.660); sh = c.seats('seat_orange', 'carbon'); c.people(sh, ATLAS)
    wall_ = extrude(rounded([(-.672, .19), (.672, .19), (.672, .918), (.500, 1.268), (-.500, 1.268), (-.672, .918)], [0, 0, .05, .06, .06, .05]), -.735, -.715, 0, 'yz'); add('tub', cat(wall_, *[box(-.700, y, .60, .012, .012, .66, .003, 1) for y in (-.42, -.14, .14, .42)], box(-.705, 0, .900, .014, 1.16, .014, .003, 1), box(0, 0, .200, 1.46, 1.36, .014), box(.905, 0, .540, .02, 1.26, .66), *[box(0, y, .262, 1.40, .070, .120, .012, 1) for y in (-.685, .685)]), 'lining')
