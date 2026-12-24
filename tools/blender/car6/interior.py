"""Number 6, cockpit: flat flocked dashboard with a carbon switch panel, digital display behind the wheel, tall sequential lever, cage,
seats. Seats and steering wheel come from number 17 and are only moved, the people come from crew.py."""
import math
import numpy as np
from carlib import *
import car_interior as CI
import crew, crewstyle
from car_parts import ball
import body as B
import causse
import shape as S
from body import PANES, f_door, near, xz, when
from parts import bar, tilt
from thin import add, lighter, plain

DY = .360                                    # middle of the seats, left and right of the car's middle
WHEEL = (.335, .880, .380)                   # steering wheel: x forward, height, tilt in radians
CI.DY = DY
def Q(u, v, d): p, n = S.skin(np.atleast_1d(np.asarray(u, float)), np.atleast_1d(np.asarray(v, float))); return p - n * d     # point d inside the skin
def side(x, z, d): p, n = B.skin().side(x, z); return p - n * d
def roof(x, y, d): p, _ = B.skin().top(x, y); return np.array([p[0], y, p[2] - d])
def move(name, x=0, y=0, z=0):
    from mathutils import Matrix
    OBJ[name].data.transform(Matrix.Translation((y, -x, z)))
def disc(r, h, n=20, chamfer=.0015): return lathe([(0, h), (r - chamfer, h), (r, h - chamfer), (r, h - chamfer), (r, -.002)], n)
def facing(s, x, y, z, lean=0): return s.rot('z', 90).rot('y', lean).move(x, y, z)     # a part made along +y looks back at the crew

def lining():
    s = S.sheet((), coarse=.09, size=.03, tol=.003, turn=14)
    up, low = s.split(lambda p, u: 16.7 - u[:, 1]); up, _ = up.split(lambda p, u: .915 - p[:, 2])
    for f, w in PANES.values(): _, up = up.split(lambda p, u, f=f: f(p) + .006)
    inn = up.offset(-.017).flip(); e = near(up.edges(), lambda p: np.minimum.reduce([np.abs(f(p) + .006) for f, _ in PANES.values()]), .012); add('lining', plain(cat(inn, wall((e[0] - e[1] * .006, e[1], e[2]), along=.011))).both(), 'lining')
    # Doors: carbon skins with a stiffening bead, map pocket, pull strap and an opener; bare trim behind the doors
    d, _ = low.split(lambda p, u: when(p[:, 1] > .42, np.maximum(poly_sdf(xz(p), [(.64, .30), (.64, .868), (-.50, .905), (-.50, .30)], .02), u[:, 1] - 13))); q, _ = low.split(lambda p, u: when(p[:, 1] > .42, np.maximum(np.maximum(p[:, 0] + .505, -1.525 - p[:, 0]), np.maximum(np.maximum(.30 - p[:, 2], S.ARCH[1][2] + .066 - np.hypot(p[:, 0] - S.ARCH[1][0], p[:, 2] - S.ARCH[1][1])), u[:, 1] - 14.5))))
    bead = lambda P: .012 * smooth(.012, .0, np.abs(poly_sdf(P[:, [0, 2]], [(.52, .42), (.52, .80), (-.40, .84), (-.40, .42)], .05))); c = d.offset(-.048).flip(); P = c.P.reshape(-1, 3).copy(); P[:, 1] -= bead(P); c = Soup(P, c.N, c.U)
    pocket = cat(bar([(.40, .745, .52), (.10, .742, .515), (-.20, .745, .52)], .0045, .010, .7, 10, up=(0, 1, 0)), bar([(.40, .765, .40), (.40, .748, .45), (.40, .745, .52)], .006, .006, .8, 8), bar([(-.20, .765, .40), (-.20, .748, .45), (-.20, .745, .52)], .006, .006, .8, 8)); add('door_cards', cat(lighter(c, None, 5, .0005, 2), pocket, box(.10, .758, .46, .60, .004, .115, .001)).both(), 'carbon')
    # Flocked shelf under all the windows, from the doors round to the tailgate; it hides the back of the outer skin
    fold = lambda x: float(np.interp(-x, -S.GB[:, 0], S.GB[:, 2])); rows = [[side(x, fold(x) + .030, .0175), side(x, fold(x) + .010, .026), roof(x, .735 - .010 * (x < -.9), .033), side(x, fold(x) - .055, .040), side(x, fold(x) - .105, .050), side(x, fold(x) - .150, .056)] for x in np.linspace(.600, -1.340, 40)]
    G = [np.array(r) for r in rows]
    for u in np.linspace(22.4, S.K - 1, 24): G.append(np.array([Q(u, v, d)[0] for v, d in ((17.05, .0175), (16.6, .026), (14.6, .036), (12, .042), (10.4, .050), (9.2, .056))]))
    G = np.array(G); G[-1, :, 1] = 0; g = grid(G); g = Soup(g.P, g.N * np.sign(((np.array([-.4, 0, 1.1]) - g.P) * g.N).sum(-1).mean()), g.U)
    add('sills_top', cat(g, bar(curve([(.18, .762, .705), (.16, .735, .72), (.02, .732, .725), (0, .762, .71)], 14), .010, .003, .6, 8, up=(0, 1, 0))).both(), 'dash')
    # Wheel houses as seen from inside
    cx, cz, R = S.ARCH[1]; th = np.radians(np.linspace(-20, 200, 45)); r = R + .066; m = lambda y, r: np.stack([cx + np.cos(th) * r, np.full(45, y), cz + np.sin(th) * r], 1); tun = grid(np.stack([m(.80, r), m(.60, r), m(.452, r)], 1), np.stack([np.cos(th), 0 * th, np.sin(th)], 1)[:, None].repeat(3, 1)); cap = grid(np.stack([m(.452, .01), m(.452, r)], 1), np.tile([0, -1., 0], (45, 2, 1))); q = cat(q.offset(-.040).flip(), fix(tun), fix(cap)); return q

def dash():
    # One flat shape across the car, soft edges, its front follows the windscreen
    yy = np.linspace(-.700, .700, 41); front = np.array([B.skin().front(y, .985)[0][0] - .014 for y in yy]); prof = [(1., .938), (.62, .946), (.18, .948), (.05, .944), (0, .930), (-.004, .912), (.02, .870), (.055, .822), (.12, .792), (.42, .770), (.62, .700), (.66, .560)]
    pr = curve(np.c_[np.array(prof), np.zeros(len(prof))], 44)[:, :2]; P = np.array([[(.452 + (f - .452) * (max(k, 0)) + min(k, 0) * .5 + .030 * (abs(y) / .70) ** 3, y, z) for k, z in pr] for y, f in zip(yy, front)]); g = grid(P); mid = np.array([.60, 0, .80]); sg = np.sign(((g.P - mid) * g.N)[..., [0, 2]].sum(-1).mean()); top = fix(Soup(g.P, g.N * sg, g.U))
    # Hood over the driver's display, open towards the driver
    a = np.linspace(0, math.pi, 23); e = lambda c, k: np.sign(c) * np.abs(c) ** k; arcY, arcZ = e(np.cos(a), .45) * .128, e(np.sin(a), .55) * .096; rows = [np.stack([np.full(23, x), DY + arcY * w, .925 + arcZ * h + dz], 1) for x, w, h, dz in ((.431, .975, .955, 0), (.424, 1, 1, .002), (.436, 1.03, 1.03, .001), (.490, 1.03, 1.02, 0), (.570, 1.0, .80, 0), (.650, .92, .20, 0))]; h = grid(np.array(rows)); c = np.array([0, DY, .92]); s = np.sign(((h.P - c) * h.N)[..., 1:].sum(-1).mean()); hood = fix(Soup(h.P, h.N * s, h.U)); inner = np.array([np.stack([np.full(23, x), DY + arcY * .955, .925 + arcZ * .935], 1) for x in (.431, .490)]); ig = grid(inner); ig = fix(Soup(ig.P, -ig.N * np.sign(((ig.P - c) * ig.N)[..., 1:].sum(-1).mean()), ig.U)); lu = np.linspace(0, 7, 24); lp = np.stack([Q(lu, np.full(24, 17.0), .008), Q(lu, np.full(24, 16.6), .012), Q(lu, np.full(24, 16.6), .012) + [-.040, 0, -.032]], 1); lg = grid(lp); lip = fix(Soup(lg.P, lg.N * np.sign(((np.array([-.2, 0, 1.2]) - lg.P) * lg.N).sum(-1).mean()), lg.U)).both(); add('dash', lighter(cat(top, hood, ig, lip), None, 5, .0004, 2), 'dash')
    # Display: the game draws gear, speed and revs on it
    z0, z1, xg, w = .9180, .9900, .464, .156; add('gauge_face', fix(grid(np.array([[[xg - .010, DY + w / 2, z0], [xg + .004, DY + w / 2, z1]], [[xg - .010, DY - w / 2, z0], [xg + .004, DY - w / 2, z1]]]), np.tile([-.985, 0, .17], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), 'gauge')
    bz = [box(.464, DY, .9130, .018, .186, .009, .003), box(.470, DY, .9955, .018, .186, .009, .003), box(.467, DY + .0845, .954, .018, .009, .098, .003), box(.467, DY - .0845, .954, .018, .009, .098, .003), box(.480, DY, .954, .010, .184, .100, .002)]
    # Trip meter in its own box on top of the dash in front of the co-driver, on a bracket
    ty, tz, tx = -.330, 1.002, .455; bz += [box(tx + .026, ty, tz, .046, .172, .064, .010, 3), box(tx + .030, ty, tz - .040, .030, .060, .022, .004), box(.500, ty - .115, .968, .060, .045, .042, .008, 3)]; bz += [facing(disc(.0045, .008, 12), tx - .002, ty - .056 + .028 * k, tz - .0265) for k in range(5)]
    add('gauge_box', cat(*bz), 'black_plastic'); add('trip_face', fix(grid(np.array([[[tx + .0005, ty + .074, tz - .018], [tx + .0005, ty + .074, tz + .0245]], [[tx + .0005, ty - .074, tz - .018], [tx + .0005, ty - .074, tz + .0245]]]), np.tile([-1., 0, 0], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), 'trip')
    # Middle panel: flat carbon plate with switches, a second one with fuses in front of the co-driver
    pl = lambda y, z, w, h, x=.438: box(x, y, z, .006, w, h, .0022, 2); con = [pl(-.010, .868, .250, .118), pl(-.360, .874, .280, .088, .441)]; tun = np.array([(-.62, .100, .33), (-.30, .110, .385), (0, .110, .415), (.30, .110, .440), (.52, .115, .560), (.60, .120, .700)]); a = np.linspace(0, math.pi, 17); T = np.array([np.stack([np.full(17, x), e(np.cos(a), .6) * w, .250 + e(np.sin(a), .6) * (h - .250)], 1) for x, w, h in curve(tun, 24)]); t = grid(T); s = np.sign(((t.P - np.array([0, 0, .30])) * t.N)[..., 1:].sum(-1).mean()); con.append(fix(Soup(t.P, t.N * s, t.U))); add('console', cat(*con), 'carbon')
    sw, tg, rd, x = [], [], [], .434
    for i in range(2):
        for j in range(5): y, z = .088 - j * .040, .900 - i * .040; sw.append(facing(cat(disc(.0088, .003, 6, .001), lathe([(.0055, .009), (.0062, .003)], 12)), x, y, z)); up = 1 if (i * 5 + j) % 3 else -1; tg.append(tube([(x - .004, y, z), (x - .012, y, z + .004 * up), (x - .024, y, z + .011 * up)], [.0022, .0024, .0036], 8)); rd.append(None)
    for j in range(4): sw.append(facing(cat(disc(.0125, .012, 20), disc(.0095, .016, 20)), x, .070 - j * .040, .826)); tg.append(box(x - .0165, .070 - j * .040, .8325, .0016, .0022, .0070, .0004))
    for i in range(3):
        for j in range(8): sw.append(box(.4365, -.245 - j * .032, .900 - i * .0245, .010, .013, .0165, .002, 1))
    for y in (-.545, .615): sw += [facing(cat(lathe([(.0, .004), (.012, .008), (.026, .006), (.034, .010), (.038, .006), (.039, -.004)], 28)), .462, y, .888)]
    rd = [facing(cat(disc(.0150, .010, 24), disc(.0110, .020, 24)), x, -.118, .826), facing(disc(.0085, .010, 16), x, -.118, .900), facing(disc(.0085, .010, 16), x, -.118, .860)]
    add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*tg), 'alu')
    # Extinguisher bottles between the seats, belt buckles are part of the belts
    bot = lathe([(0, -.170), (.042, -.162), (.050, -.140), (.050, .130), (.038, .158), (.016, .170), (.016, .182), (0, .182)], 28); rd += [bot.rot('z', 90).move(-.760, .100, .372), bot.rot('z', 90).move(-.760, -.100, .372)]; add('red_bits', cat(*rd), 'red')
    # Sequential lever: tall, close to the wheel, with a rod back to the gearbox. Handbrake: upright, next to it
    lev = cat(tube(curve([(.255, .098, .430), (.262, .104, .620), (.250, .118, .800), (.236, .126, .905)], 18), [.0105] * 6 + [.0095] * 6 + [.0085] * (len(curve([(0, 0, 0)] * 4, 18)) - 12), 12), box(.255, .095, .435, .085, .050, .050, .010), tube([(.23, .093, .450), (-.30, .060, .405)], .0065, 8), tube(curve([(.110, .042, .420), (.135, .048, .600), (.165, .056, .815)], 16), .0100, 12), box(.112, .042, .425, .110, .040, .045, .008), tube([(.170, .060, .700), (.182, .061, .790)], .0045, 8), box(.262, .104, .625, .016, .028, .050, .005)); add('levers', lev, 'alu'); add('knobs', cat(ball(.234, .127, .925, .0235, sz=1.22), tube([(.145, .050, .690), (.158, .0535, .765), (.168, .057, .826), (.170, .0575, .834)], [.0165, .0178, .0165, .0100], 14)), 'rubber')
    ped = []
    for y, z, h in ((.100, .405, .080), (.005, .405, .080), (-.095, .385, .150)):
        ped.append(box(.780, DY + y, z, .010, .054, h, .003)); ped += [box(.774, DY + y, z - h / 2 + .012 + k * (h - .024) / 4, .004, .044, .003) for k in range(5)]; ped.append(tube([(.786, DY + y, z + h * .3), (.840, DY + y, z + .10), (.850, DY + y, z + .20)], .008, 8))
    add('pedals', cat(*ped, box(.745, -DY, .330, .012, .42, .19, .003).rot('y', 0), box(.55, DY, .262, .46, .44, .006, .002), box(.40, -DY, .262, .52, .44, .006, .002), box(.715, .600, .385, .010, .07, .14, .003)), 'alu')
    add('int_mirror_body', cat(box(.150, 0, 1.268, .022, .24, .058, .010, 3), tube([(.155, 0, 1.285), (.118, 0, 1.336)], .007, 8)), 'black_plastic'); add('int_mirror', box(.1375, 0, 1.268, .002, .224, .046, .0008), 'mirror')

def cage():
    """Welded cage that follows the roof and the pillars from inside."""
    p = []; L = lambda s, q: [np.asarray(k, float) * [1, s, 1] for k in q]; d = .045; hx = -.500; hoop = [(hx, .712, .270), (hx, .716, .840), side(hx, 1.02, .066), side(hx, 1.14, .056), side(hx, 1.235, .052), roof(hx, .430, d), roof(hx, .260, d), roof(hx, 0, d)]
    fr = [roof(.005, .440, d), roof(.015, .25, d), roof(.020, 0, d)]; pil = [(.585, .708, .270), (.590, .716, .820), *Q([7.75] * 4, [16.7, 18.2, 19.8, 21.4], .052), fr[0] + [-.04, .035, -.012]]; cant = [pil[-1], *Q([9.6, 11.5], [22.5, 22.6], d + .004), side(hx, 1.235, .052) + [0, -.030, .035]]; bent, st = [], []
    for s in (1, -1): bent += [L(s, pil), L(s, cant)]; st += [L(s, [(hx - .01, .500, 1.300), (-1.220, .500, .640)]), L(s, [(.588, .714, .360), (hx, .712, .760)]), L(s, [(.590, .716, .760), (hx, .712, .380)]), L(s, [pil[-2], (.592, .716, .600)]), L(s, [(hx, .712, .300), (-1.050, .560, .560)])]
    bent += [hoop + L(-1, hoop[:-1][::-1]), fr + L(-1, fr[:-1][::-1])]; j = roof(hx, .45, d); k = roof(.0, .43, d); st += [[j, k * [1, -1, 1]], [j * [1, -1, 1], k], [(hx, .712, .900), (hx, -.712, .900)], [(hx, .52, 1.300), (hx, -.700, .340)], [(hx, -.52, 1.300), (hx, .700, .340)], [(-1.200, .500, .660), (hx - .01, -.500, 1.300)], [(-1.200, -.500, .660), (hx - .01, .500, 1.300)], [(.592, .716, .800), (.592, -.716, .800)], [(-1.22, .56, .640), (-1.22, -.56, .640)]]
    # Gusset plates in the corners, with the usual pressed holes
    gus = []
    for s in (1, -1):
        for o, a, b in (((hx, .712, .900), (0, 0, 1), (0, -1, 0)), ((hx, .712, .900), (0, 0, -1), (0, -1, 0)), ((.592, .716, .800), (0, 0, -1), (0, -1, 0))): o, a, b = np.array(o) * [1, s, 1], np.array(a, float), np.array(b, float) * [1, s, 1]; tri = np.array([o, o + a * .105, o + b * .105]); n = np.cross(tri[1] - tri[0], tri[2] - tri[0]); n /= np.linalg.norm(n); gus += [Soup([tri + n * .0015], [np.tile(n, (3, 1))], np.zeros((1, 3, 2))), Soup([(tri - n * .0015)[::-1]], [np.tile(-n, (3, 1))], np.zeros((1, 3, 2)))]
    add('cage', cat(*[tube(q, .0200, 12) for q in st], *[tube(curve(q, 40), .0200, 12) for q in bent], *gus), 'cage')

def rear(trim):
    # Luggage floor with a spare wheel, strapped down, and the inside walls
    R = S.RW; ty = lathe([(.1880, .0880), (.2060, .0962), (.2400, .0988), (.2700, .0980), (.2890, .0880), (.3010, .0700), (.3010, -.0700), (.2890, -.0880), (.2400, -.0988), (.1880, -.0880)], 44).rot('x', 90); at = lambda q: q.rot('y', -8).move(-1.175, .02, .690); add('spare_tyre', at(ty), 'rubber'); from bpy import data
    rim = cat(lathe([(.2030, .0900), (.1890, .0790), (.1800, .0420), (.1800, -.0500)], 40, inward=True), *[bar(np.array([[math.sin(a) * r, .060 + .012 * r / .19, math.cos(a) * r] for r in (.03, .08, .13, .19)]), .012, .010, .5, 10) for k in range(5) for a in (math.radians(72 * k) - .16, math.radians(72 * k) + .16)], lathe([(0, .068), (.050, .066), (.062, .058), (.064, .040)], 28)).rot('x', 90); add('spare_rim', at(rim), 'rim_white')
    strap = lambda q: bar(curve(q, 20), .021, .0012, .7, 8, up=(0, 0, 1)); add('spare_straps', cat(strap([(-.86, .02, .585), (-.90, .02, .755), (-1.00, .02, .795), (-1.18, .02, .800), (-1.36, .02, .845), (-1.47, .02, .820), (-1.50, .02, .62)])), 'harness')
    add('tub', cat(plain(trim).both(), *[box(-.475, y, .245, 1.19, .618, .02) for y in (-.421, .421)], box(.495, 0, .245, .75, 1.46, .02), *[box(-.02, y, .262, 1.46, .090, .010) for y in (-.765, .765)], box(.880, 0, .560, .03, 1.30, .62), box(-1.180, 0, .560, .82, 1.36, .05, .012), box(-.790, 0, .441, .04, 1.40, .258), *[box(-.790, y, .280, .04, .56, .07) for y in (-.42, .42)], box(-1.535, 0, .630, .03, 1.42, .60)), 'lining')

def build():
    trim = lining(); dash(); CI.steering(causse.hub()); CI.arms(); cage(); rear(trim); sh, ins, rl = zip(*[CI.seat(s) for s in (1, -1)])
    add('seat_shell', cat(*sh), 'carbon'); add('seat_pad', cat(*ins), 'fabric'); add('seat_rails', cat(*rl), 'alu'); crew.build(add, DY, atlas=crewstyle.ATLAS['6'], shell=sh[0])
    preview()

def preview():
    import bpy
    from mathutils import Matrix
    for n in ('steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons'):
        o = OBJ[n].copy(); o.name = 'preview_' + n; bpy.context.scene.collection.objects.link(o); o.matrix_world = Matrix.Translation((DY, -WHEEL[0], WHEEL[1])) @ Matrix.Rotation(-WHEEL[2], 4, 'X'); OBJ[n].hide_render = True
    for n in ('arm_upper', 'arm_fore', 'glove'): OBJ[n].hide_render = True
