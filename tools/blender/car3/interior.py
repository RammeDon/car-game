"""Number 3, cockpit of 1985: a folded sheet of bare aluminium with round dials and toggles under a flocked shelf, red seats, tall lever, a wall
behind the seats and the engine right behind the wall."""
import body as B
import shape as S
from cabin import *
from shape import ATLAS

WHEEL = (.352, .828, .340); DY = .35
# Dials in the livery picture: centre and radius in pixels
DIALS = {'tach': (3900, 2080, 100), 'boost': (3560, 2010, 56), 'blower': (3690, 2010, 56), 'oil': (3560, 2135, 56), 'water': (3690, 2135, 56), 'fuel': (3560, 2260, 56), 'temp': (3690, 2260, 56)}
def dash(c):
    yy = np.linspace(-.700, .700, 41); front = np.array([caster(S).front(y, .905)[0][0] - .016 for y in yy]); prof = [(1., .876), (.62, .894), (.18, .902), (.06, .901), (.006, .893), (.0, .884), (.010, .874), (.040, .868), (.045, .850)]
    P = np.array([[(.462 + (f - .462) * max(k, 0) + .030 * (abs(y) / .70) ** 3, y, z) for k, z in prof] for y, f in zip(yy, front)]); g = grid(P); top = fix(Soup(g.P, g.N * np.sign(((g.P - np.array([.62, 0, .80])) * g.N)[..., [0, 2]].sum(-1).mean()), g.U)); lu = np.linspace(0, 6.4, 22); lp = np.stack([c.Q(lu, np.full(22, 17.0), .008), c.Q(lu, np.full(22, 16.6), .012), c.Q(lu, np.full(22, 16.6), .012) + [-.040, 0, -.022]], 1); lg = grid(lp); scut = fix(Soup(lg.P, lg.N * np.sign(((np.array([-.2, 0, 1.2]) - lg.P) * lg.N).sum(-1).mean()), lg.U)).both()
    D = c.dy; a = np.linspace(0, math.pi, 17); e = lambda v, k: np.sign(v) * np.abs(v) ** k; hood = lambda x, w, h: np.stack([np.full(17, x), D + e(np.cos(a), .35) * w, .868 + e(np.sin(a), .35) * h], 1); hg = grid(np.array([hood(.425, .124, .084), hood(.430, .128, .088), hood(.520, .128, .086), hood(.640, .124, .040)])); hg = outward(hg, (.5, D, .87)); hi_ = outward(grid(np.array([hood(.425, .124, .084), hood(.432, .119, .079), hood(.520, .119, .079)])), (.48, D, .88)).flip(); add('dash', cat(fewer(top, 7, .0005, 3), hg, hi_, scut, box(.700, 0, .640, .010, 1.36, .420)), 'dash')
    # The sheet: one plane leaning back at the bottom, folded edge, rivets
    lean = math.radians(-12); up = np.array([math.sin(-lean) * -1, 0, math.cos(lean)]); up = np.array([-math.sin(math.radians(12)) * -1, 0, math.cos(math.radians(12))]); nrm = np.array([-math.cos(math.radians(12)), 0, math.sin(math.radians(12))]); base = np.array([.462, 0, .790]); face = lambda y, h, o=0.: base + up * h + nrm * o + [0, y, 0]
    def on_face(q, y, h, o=0.): return frame(q, face(y, h, o), [0, -1., 0], up, nrm)      # flat part: x to the driver's right, y up, z towards the crew
    sheet_ = lambda pts: on_face(relief([(np.array(pts, float), [])], .0016, .0004, -.0010), 0, 0); al = [sheet_([(-D - .150, -.075), (.690, -.075), (.690, .085), (-D - .150, .085)])]; add('panel', cat(*al, *[on_face(lathe([(0, .0030), (.0026, .0026), (.0042, 0)], 7).rot('x', 90), y, h, .0012) for y in np.linspace(-.665, .480, 12) for h in (-.068, .078)]), 'alu')
    faces, rims, need, glass = [], [], [], []
    def dial(y, h, r, key, ang):
        th = np.linspace(0, 2 * math.pi, 37); rr = np.linspace(0, 1, 3); X, Y = rr[None] * np.cos(th)[:, None], rr[None] * np.sin(th)[:, None]; P = np.stack([X * r, Y * r, 0 * X], -1); g = grid(P, np.tile([0, 0, 1.], (37, 3, 1)), np.stack([(DIALS[key][0] + X * DIALS[key][2]) / 4096, 1 - (DIALS[key][1] - Y * DIALS[key][2]) / 4096], -1)); faces.append(on_face(fix(g), y, h, .0040)); rims.append(on_face(lathe([(r * .97, .0045), (r * .97, .0100), (r * .97, .0100), (r * 1.06, .0115), (r * 1.14, .0085), (r * 1.14, 0)], 34).rot('x', 90), y, h, 0)); a = math.radians(ang); d = np.array([math.cos(a), math.sin(a), 0]); need.append(on_face(cat(tube([-d * r * .2 + [0, 0, .003], d * r * .80 + [0, 0, .003]], [.0015, .0006], 5), lathe([(0, .0042), (.0036, .0036), (.0046, 0)], 12).rot('x', 90)), y, h, .0040))
    dial(D, -.004 + .0, .046, 'tach', 218); k = 0
    for y, h, key, ang in ((.150, .036, 'boost', 230), (.085, .036, 'blower', 215), (.020, .036, 'oil', 95), (.150, -.030, 'water', 80), (.085, -.030, 'fuel', 120), (.020, -.030, 'temp', 100)): dial(y, h, .0265, key, ang)
    add('dials', cat(*faces), 'paint'); add('dial_rims', cat(*rims), 'black_gloss'); add('dial_needles', cat(*need), 'red')
    c.screens((.468, .8790, .9330, .142), (.4405, -.300, .934, .976, .148)); ty, tz, tx = -.300, .950, .440; bz = [box(.470, D, .8745, .016, .168, .008, .002), box(.474, D, .9375, .016, .168, .008, .002), box(.472, D + .077, .906, .016, .008, .070, .002), box(.472, D - .077, .906, .016, .008, .070, .002), box(.484, D, .906, .010, .166, .072, .002), box(tx + .026, ty, tz, .046, .172, .066, .005, 2), box(tx + .034, ty, tz - .040, .030, .070, .022, .004)] + [facing(disc(.0045, .008, 10), tx - .002, ty - .056 + .028 * j, tz - .0265) for j in range(5)]; add('gauge_box', cat(*bz), 'black_plastic')
    sw, tg, rd, wh = [], [], [], []
    for j in range(6):
        for h in (.030, -.030): y = -.060 - j * .044; sw.append(on_face(cat(disc(.0088, .003, 6, .001), lathe([(.0055, .009), (.0062, .003)], 10)).rot('x', 90), y, h, .001)); u_ = 1 if (j * 2 + (h > 0)) % 3 else -1; tg.append(on_face(tube([(0, 0, .004), (0, .004 * u_, .012), (0, .011 * u_, .024)], [.0022, .0024, .0036], 8), y, h, .001)); wh.append(on_face(box(0, -.018, .0012, .022, .006, .0006, .0002, 1), y, h, .001))
    for j in range(3):
        for h in (.034, 0, -.034): sw.append(on_face(cat(disc(.0110, .010, 16), disc(.0075, .014, 16)).rot('x', 90), -.360 - j * .048, h, .001))
    rd += [on_face(cat(disc(.0170, .012, 22), disc(.0125, .022, 22)).rot('x', 90), .225 - .008, -.050, .001), on_face(disc(.0085, .010, 14).rot('x', 90), .468, .040, .001), on_face(disc(.0085, .010, 14).rot('x', 90), .468, .010, .001), bottle(-.560, .055, .345, .044, .16), bottle(-.560, -.055, .345, .044, .16)]
    add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*tg), 'alu'); add('red_bits', cat(*rd), 'red'); add('switch_marks', cat(*wh), 'white')
    # Bare tunnel for the shift rod, painted tubes left and right of it
    con = [box(.05, 0, .270, 1.10, .150, .130, .020, 3), box(.420, 0, .420, .200, .130, .200, .030, 3)]; add('console', cat(*con), 'carbon'); c.levers((.262, .085, .246, .112, .905), (.140, .030, .180, .038, .800)); shift(('levers', 'knobs'), 0, 0, -.045); c.pedals(.780, .256); shift(('pedals',), 0, 0, -.045)
    add('int_mirror_body', cat(box(.190, 0, 1.226, .020, .20, .050, .008, 2), tube([(.195, 0, 1.240), (.150, 0, 1.300)], .006, 8)), 'black_plastic'); add('int_mirror', box(.1790, 0, 1.226, .002, .186, .040, .0008), 'mirror')

def build():
    c = Cabin(S, [(S.f_wind, .031), (S.f_gF, .020), (S.f_rear, .006)], WHEEL, DY, .010, -.052); c.lining([[(.860, .27), (.860, .822), (-.620, .885), (-.620, .27)]], foot=.850, end=-.735)
    add('door_cards', cat(*c.cards, bar([(.36, .735, .47), (.0, .731, .465), (-.36, .735, .47)], .0045, .012, .7, 8, up=(0, 1, 0))).both(), 'carbon'); st = lambda x, z: bar(curve([(x + .02, .755, z), (x, .725, z + .014), (x - .15, .722, z + .018), (x - .17, .755, z + .004)], 12), .011, .003, .6, 8, up=(0, 1, 0)).both(); add('sills_top', c.shelf(.600, -.700, 0, 30, 0, .150), 'dash'); add('door_strap', cat(st(.24, .640), st(-.30, .660)), 'red')
    dash(c); c.steering(4, flat=0, slots=False, mark='yellow', r=.0150); c.cage(-.475, 6.65, (-.690, .470, .820), cant_u=(8.4, 10.6), header=(.040, .056, .064), foot_x=.600, foot_y=.690); sh = c.seats('seat_red', 'black_gloss'); c.people(sh, ATLAS)
    wall_ = extrude(rounded([(-.700, .19), (.700, .19), (.705, .930), (.520, 1.262), (-.520, 1.262), (-.705, .930)], [0, 0, .05, .06, .06, .05]), -.735, -.715, 0, 'yz'); add('tub', cat(wall_, *[box(-.700, y, .60, .012, .012, .66, .003, 1) for y in (-.42, -.14, .14, .42)], box(-.705, 0, .905, .014, 1.20, .014, .003, 1), box(0, 0, .200, 1.46, 1.42, .014), box(.905, 0, .540, .02, 1.30, .66), *[box(0, y, .262, 1.40, .070, .120, .012, 1) for y in (-.715, .715)]), 'lining')
