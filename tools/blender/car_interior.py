"""Cockpit: cage, seats, dash, wheel, levers, lining, crew. Left-hand drive."""
import numpy as np, math
from carlib import *
from car_shape import *
from car_body import *
from car_parts import ball, fix_up
DY = .37  # seat centre
def tubes(paths, r, n=10): return cat(*[tube(curve(p, 24) if len(p) > 2 else p, r, n) for p in paths])

def lining():
    # Inside of the pillars and roof, and door cards, from the same skins as the outside
    g = fix(sheet(green_ctrl(), 6, 5)); 
    for f in (f_wind, f_rear, f_gF, f_gR): _, g = g.split(lambda p, u: f(p) + .004)
    _, g = g.split(lambda p, u: p[:, 2] - .955); add('lining', g.offset(-.014).flip().both(), 'lining')
    b = fix(sheet(body_ctrl(), 5, 4, flare)); door, _ = b.split(lambda p, u: when(p[:, 1] > .45, poly_sdf(xz(p), [(.70, .27), (.72, .60), (.70, .915), (-1.12, .93), (-.95, .70), (-.86, .50), (-.84, .27)]))); add('door_cards', door.offset(-.045).flip().both(), 'carbon')
    add('sills_top', cat(box(-.22, .775, .925, 1.86, .10, .03, .012), box(-.05, .74, .60, .50, .05, .02, .008), box(.20, .735, .52, .30, .012, .16, .004)).both(), 'dash')

def squeeze(s): P = s.P.copy(); P[..., 1] *= 1 - .16 * smooth(.50, .74, P[..., 0]); return Soup(P, s.N, s.U)

def dash():
    prof = [(.74, .930), (.62, .955), (.50, .955), (.462, .935), (.455, .905), (.475, .86), (.55, .76), (.60, .62), (.66, .50), (.74, .48)]; add('dash', cat(squeeze(extrude(prof, -.725, .725, .01)), box(.50, DY, .985, .20, .34, .05, .022, 3)), 'dash')
    # Driver display on the column, co-driver trip meter, switch panel
    f = grid(np.array([[[.374, DY + .085, 0.918], [.390, DY + .085, 0.978]], [[.374, DY - .085, 0.918], [.390, DY - .085, 0.978]]]), np.tile([-.97, 0, .26], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float)); add('gauge_face', fix(f), 'gauge'); add('gauge_box', cat(box(.440, DY, .960, .060, .195, .088, .014, 3), box(.445, -.34, .985, .06, .16, .07, .012, 3)), 'black_plastic')
    t = grid(np.array([[[.4135, -.265, .965], [.4135, -.265, 1.008]], [[.4135, -.415, .965], [.4135, -.415, 1.008]]]), np.tile([-1., 0, 0], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float)); add('trip_face', fix(t), 'trip')
    con = [(.60, .30), (.62, .72), (.50, .86), (.455, .86), (.47, .72), (.40, .62), (.10, .50), (-.05, .46), (-.05, .30)]; sw, rd, al = [], [], []
    for i in range(3):
        for j in range(4): x = .463 + .004 * i; z = .835 - i * .034; y = .055 - j * .037; al.append(tube([(x, y, z), (x - .020, y, z + .008)], .0035, 6)); sw.append(lathe([(0, .006), (.009, .005), (.010, 0)], 10).rot('z', 90).move(x - .002, y, z))
    rd.append(lathe([(0, .02), (.013, .018), (.015, 0)], 14).rot('z', 90).move(.447, -.10, .84)); add('console', extrude(con, -.115, .115, .012), 'carbon'); add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*al), 'alu')
    add('red_bits', cat(*rd, lathe([(0, -.19), (.050, -.18), (.055, -.15), (.055, .15), (.040, .19), (.015, .20), (0, .20)], 18).move(-.62, -.05, .40)), 'red')
    # Levers, pedals, foot plates, floor
    lev = cat(tube(curve([(.10, .125, .46), (.135, .14, .70), (.165, .165, .905)]), .011, 10), tube(curve([(-.02, .06, .42), (.05, .07, .62), (.135, .085, .845)]), .012, 10)); add('levers', lev, 'alu'); add('knobs', cat(ball(.168, .167, .925, .026, sz=1.25), tube([(.105, .080, .765), (.140, .086, .860)], .0175, 12)), 'rubber')
    ped = [box(.80, DY + y, .40, .015, .055, .085, .004).rot('y', 0) for y in (.09, 0)] + [box(.80, DY - .10, .38, .015, .05, .15, .004)]; add('pedals', cat(*ped, box(.72, -DY, .33, .20, .44, .012, .003).move(0, 0, 0), box(.55, DY, .262, .50, .46, .006, .002)), 'alu')
    # Floor pan, tunnel over the exhaust, bulkheads
    add('tub', cat(*[box(-.505, y, .245, 1.29, .608, .02) for y in (-.416, .416)], box(.495, 0, .245, .71, 1.44, .02), box(-.1, 0, .3425, 1.6, .25, .055, .02), *[box(-.1, y, .285, 1.6, .012, .10) for y in (-.119, .119)], box(.90, 0, .56, .03, 1.36, .62), box(-1.22, 0, .65, .04, 1.40, .66), box(-.95, 0, .455, .5, 1.40, .29, .05), *[box(-.95, y, .300, .5, .56, .12) for y in (-.42, .42)]), 'lining')
    # Interior mirror
    add('int_mirror_body', cat(box(.185, 0, 1.262, .022, .23, .058, .010, 3), tube([(.19, 0, 1.28), (.165, 0, 1.335)], .007, 6)), 'black_plastic'); add('int_mirror', box(.1725, 0, 1.262, .002, .214, .046, .0008), 'mirror')

def steering():
    # Origin at the wheel centre, lying in the YZ plane, axis along -X; the game tilts and turns it
    a = np.linspace(0, 2 * math.pi, 49)[:-1]; rr = .165 - .006 * smooth(.6, 1, -np.sin(a)); ringp = np.stack([np.zeros(48), np.cos(a) * rr, np.sin(a) * rr], 1); add('steer_rim', tube(ringp, .0158, 12, closed=True), 'suede')
    k = np.linspace(-.09, .09, 5); add('steer_mark', tube(np.stack([k * 0, np.sin(k) * .1652, np.cos(k) * .1652], 1), .0165, 12), 'yellow')
    sp = [extrude([(-.021, .02), (.021, .02), (.014, .156), (-.014, .156)], -.002, .002, .0008).rot('z', 90) for _ in range(3)]; ang = (90, 210, 330); body = cat(*[Soup(s.P, s.N, s.U).rot('x', k) for s, k in zip(sp, ang)]); P = body.P.copy(); r = np.hypot(P[..., 1], P[..., 2]); P[..., 0] += .045 * smooth(.155, .06, r); body = Soup(P, body.N, body.U)
    add('steer_hub', cat(body, lathe([(0, -.040), (.030, -.040), (.036, -.044), (.045, -.050), (.045, -.075), (.028, -.08), (.028, -.22)], 24).rot('z', 90)), 'black_gloss'); add('steer_buttons', cat(*[lathe([(0, .012), (.007, .011), (.008, 0)], 10).rot('z', 90).move(.036, y, z) for y, z in ((.05, .03), (-.05, .03), (.03, -.05), (-.03, -.05))]), 'red')

def seat(s):
    # Shell as a grid: across the seat and up from the thigh edge over the back to the head rest
    t = np.linspace(0, 1, 40); path = np.array([(.30, .40), (.18, .345), (.02, .325), (-.10, .345), (-.175, .43), (-.225, .60), (-.275, .80), (-.315, .98), (-.335, 1.10), (-.335, 1.19)]); c = curve(np.c_[path, np.zeros(len(path))], 80)[:, :2]; c = np.stack([np.interp(t, np.linspace(0, 1, len(c)), c[:, k]) for k in (0, 1)], 1); u = np.linspace(-1, 1, 21)
    wd = np.interp(t, [0, .25, .42, .6, .76, .86, 1], [.235, .235, .215, .235, .245, .155, .145]); wing = np.interp(t, [0, .2, .38, .5, .66, .78, .85, .93, 1], [.10, .13, .11, .10, .20, .10, .15, .16, .06]); T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); nr = np.stack([-T[:, 1], T[:, 0]], 1); nr *= np.sign((nr @ np.array([.5, .8])))[:, None]
    f = np.abs(u)[None] ** 3.2 * wing[:, None]; P = np.stack([c[:, :1] + nr[:, :1] * f, u[None] * wd[:, None], c[:, 1:] + nr[:, 1:] * f], -1); g = grid(P); inside = g if (g.N[..., 2].mean() + g.N[..., 0].mean()) > 0 else g.flip(); inside = fix(inside); back = inside.offset(-.022).flip(); rim = wall(inside.edges(), along=.022)
    pad = []
    for a0, a1, w in ((.02, .30, .36), (.36, .52, .32), (.54, .72, .34), (.86, .97, .20)):
        k = (t >= a0) & (t <= a1); q = c[k] + nr[k] * .012; yy = np.linspace(-w / 2, w / 2, 9); QQ = np.stack([np.repeat(q[:, :1], 9, 1), np.tile(yy, (k.sum(), 1)), np.repeat(q[:, 1:], 9, 1)], -1); bump = np.sin(np.linspace(0, math.pi, k.sum()))[:, None] ** .4 * np.sin(np.linspace(0, math.pi, 9))[None] ** .4 * .020; QQ[..., 0] += nr[k][:, :1] * bump; QQ[..., 2] += nr[k][:, 1:] * bump; h = grid(QQ); h = h if (h.N[..., 0] + h.N[..., 2]).mean() > 0 else h.flip(); pad.append(fix(h))
    mv = lambda q: q.move(-.12, s * DY, 0); return mv(cat(back, rim)), mv(cat(inside, *pad)), mv(cat(box(.05, .19, .29, .5, .02, .09), box(.05, -.19, .29, .5, .02, .09)))

def belts(s):
    b = [];  strip = lambda pts, w: ribbon(np.array(pts, float), w)
    for y in (-.085, .085): b.append(strip([(-.40, y * 1.0, 1.02), (-.33, y, 1.055), (-.245, y, 1.005), (-.10, y * .95, .86), (-.055, y * .7, .70), (-.06, y * .35, .56)], .050))
    b.append(strip([(-.22, .24, .42), (-.09, .17, .50), (-.055, 0, .535), (-.09, -.17, .50), (-.22, -.24, .42)], .048)); return cat(*b).move(-.05, s * DY, 0)
def ribbon(p, w):
    c = curve(p, 30); T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); out = np.array([.9, 0, .45]); side = np.cross(T, out); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9; n = np.cross(side, T); g = grid(np.stack([c - side * w / 2, c + n * .003, c + side * w / 2], 1)); return cat(g, g.flip())

def crew(s):
    y = s * DY; dx = -.05; suit = []
    # Torso, thighs, shins, boots as swept bodies
    def limb(p, r): return tube(curve(p, 18), np.interp(np.linspace(0, 1, len(curve(p, 18))), np.linspace(0, 1, len(r)), r), 14)
    tor = limb([(-.20, 0, .40), (-.215, 0, .56), (-.235, 0, .76), (-.255, 0, .93), (-.25, 0, 1.02)], [.155, .16, .175, .165, .075]); P = tor.P.copy(); P[..., 1] *= 1.18; suit.append(Soup(P, tor.N, tor.U))
    for q in (1, -1): suit += [limb([(-.17, q * .09, .44), (.08, q * .12, .505), (.30, q * .10, .555)], [.095, .085, .066]), limb([(.29, q * .10, .56), (.48, q * .09, .46), (.68, q * .08, .36)], [.066, .056, .045])]
    boots = cat(*[box(.735, q * .08, .345, .25, .085, .09, .035, 3).rot('y', 0) for q in (1, -1)]); arms, gl = [], []
    if s < 0: # co-driver holds the notes
        for q in (1, -1): arms += [limb([(-.24, q * .205, .955), (-.14, q * .265, .76), (-.06, q * .25, .68)], [.062, .054, .048]), limb([(-.07, q * .25, .68), (.05, q * .18, .72), (.13, q * .11, .775)], [.048, .042, .034])]; gl.append(ball(.165, q * .10, .79, .042, sz=.8))
        add('notes', cat(box(.20, 0, .83, .012, .20, .26, .004).rot('y', 0)).move(dx, y, 0), 'white')
    add('suit' + ('L' if s > 0 else 'R'), cat(*suit, *arms).move(dx, y, 0), 'suit'); add('boots' + ('L' if s > 0 else 'R'), cat(boots, *gl).move(dx, y, 0), 'black_plastic')
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, 33), np.linspace(-math.pi / 2, math.pi / 2, 21), indexing='ij'); ex = lambda v, e: np.sign(v) * np.abs(v) ** e; R = np.stack([ex(np.cos(b), .85) * np.cos(a) * .142, ex(np.cos(b), .85) * np.sin(a) * .122, np.sin(b) * .140], -1); R[..., 0] += .012 * (R[..., 2] < 0) * np.cos(a); h = fix(grid(R)); face, sh = h.split(lambda p, u: np.where(p[:, 0] > 0, poly_sdf(np.stack([np.arctan2(p[:, 1], p[:, 0]), p[:, 2]], 1), [(-1.0, -.028), (1.0, -.028), (1.05, .062), (-1.05, .062)], .02), big)); nm = 'L' if s > 0 else 'R'; hx = lambda q: q.move(-.235 + dx, y, 1.135)
    peak = extrude([(.10, .075), (.205, .062), (.21, .070), (.10, .098)], -.085, .085, .003); add('helmet' + nm, hx(cat(sh, wall(near(sh.edges(), lambda p: np.where(p[:, 0] > 0, poly_sdf(np.stack([np.arctan2(p[:, 1], p[:, 0]), p[:, 2]], 1), [(-1.0, -.028), (1.0, -.028), (1.05, .062), (-1.05, .062)], .02), big)), along=.02), peak)), 'helmet'); add('visor' + nm, hx(face.offset(-.016)), 'black_gloss')
    if s > 0: # sleeves and gloves, posed on the wheel by the game: unit length along +x
        add('arm_upper', sleeve([.062, .064, .060, .057, .055, .054], 11, (.55, 1.0)), 'suit'); add('arm_fore', sleeve([.055, .055, .051, .046, .041, .037], 23, (0, .45)), 'suit')
        # Fingers curl round the rim, with knuckles; palm, thumb and a cuff over the sleeve
        taper = lambda c, t, v: np.interp(np.linspace(0, 1, len(c)), t, v)
        fin = [(lambda c: tube(c, taper(c, [0, .16, .30, .44, .58, .72, .9, 1], [.0122, .0128, .0121, .0125, .0118, .0119, .0112, .0088]) * (1 - .05 * abs(k - 1.4)), 12))(curve([(-.034, k * .0215 - .033, .013), (-.004, k * .0215 - .033, .029), (.022, k * .0215 - .033, .022), (.029, k * .0215 - .033, .000), (.014, k * .0215 - .033, -.020), (-.002, k * .0215 - .033, -.019)], 22)) for k in range(4)]
        palm = box(-.050, 0, .008, .078, .092, .036, .016, 4); tc = curve([(-.066, .040, .002), (-.034, .060, -.004), (-.004, .064, -.013), (.017, .050, -.020), (.022, .034, -.020)], 18); thumb = tube(tc, taper(tc, [0, .35, .55, .8, 1], [.0150, .0128, .0132, .0112, .0075]), 10)
        cuff = tube([(-.150, 0, .003), (-.146, 0, .003), (-.112, 0, .004), (-.088, 0, .006), (-.070, 0, .007)], [.0425, .0440, .0400, .0345, .0300], 20); add('glove', cat(palm, *fin, thumb, cuff), 'glove')

def sleeve(radii, seed, busy):
    """Cloth tube of unit length with folds that run part of the way round, most of them where the arm bends."""
    r = np.random.default_rng(seed); x = np.linspace(0, 1, 84); a = np.linspace(0, 2 * math.pi, 41); X, A = np.meshgrid(x, a, indexing='ij'); R = np.interp(X, np.linspace(0, 1, len(radii)), radii)
    for i in range(34):
        c = r.uniform(*busy) if i < 24 else r.uniform(0, 1); m = r.uniform(0, 2 * math.pi); d = (A - m + math.pi) % (2 * math.pi) - math.pi; w = r.uniform(.022, .048); t = X - c - r.uniform(-.05, .05) * d - .018 * np.sin(d * r.uniform(1, 3) + m)
        R = R + r.uniform(.0022, .0058) * (np.exp(-(t / w) ** 2) - .7 * np.exp(-((t - w * 1.7) / (w * .9)) ** 2)) * np.exp(-(d / r.uniform(.7, 1.5)) ** 2)
    R[:, -1] = R[:, 0]; P = np.stack([X, np.cos(A) * R, np.sin(A) * R], -1); L = np.array([.30, 1, 1]); Q = P * L; du, dv = np.gradient(Q, axis=0), np.gradient(Q, axis=1); dv[:, 0] = dv[:, -1] = (Q[:, 1] - Q[:, -2]) / 2; N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
    if (N[..., 1] * np.cos(A) + N[..., 2] * np.sin(A)).mean() < 0: N = -N
    N = N * L; N /= np.linalg.norm(N, axis=-1, keepdims=True); return fix(grid(P, N))

def cage():
    p = []
    for s in (1, -1):
        p += [[(.62, s * .70, .27), (.60, s * .71, .90), (.38, s * .640, 1.06), (.02, s * .535, 1.295), (-.12, s * .528, 1.325), (-.42, s * .535, 1.338)], [(-.50, s * .70, .27), (-.48, s * .69, .85), (-.455, s * .60, 1.17), (-.43, s * .50, 1.345)], [(-.45, s * .52, 1.30), (-1.18, s * .52, .74)], [(.60, s * .705, .36), (-.48, s * .695, .78)], [(.60, s * .705, .74), (-.49, s * .695, .36)], [(-.12, s * .528, 1.325), (.60, s * .712, .60)]]
    p += [[(-.43, .50, 1.345), (-.43, 0, 1.378), (-.43, -.50, 1.345)], [(.0, .535, 1.30), (.005, 0, 1.345), (.0, -.535, 1.30)], [(-.05, .52, 1.325), (-.42, -.48, 1.352)], [(-.05, -.52, 1.325), (-.42, .48, 1.352)], [(-.48, .69, .92), (-.48, -.69, .92)], [(-.44, .52, 1.30), (-.50, -.69, .36)], [(-.44, -.52, 1.30), (-.50, .69, .36)], [(.60, .70, .80), (.60, -.70, .80)]]
    straight = [q for q in p if len(q) == 2]; bent = [q for q in p if len(q) > 2]; add('cage', cat(*[tube(q, .0205, 10) for q in straight], *[tube(curve(q, 36), .0205, 10) for q in bent]), 'cage')

def build():
    lining(); dash(); steering(); cage(); sh, ins, rl, bl = [], [], [], []
    for s in (1, -1): a, b, c = seat(s); sh.append(a); ins.append(b); rl.append(c); bl.append(belts(s)); crew(s)
    add('seat_shell', cat(*sh), 'carbon'); add('seat_pad', cat(*ins), 'fabric'); add('seat_rails', cat(*rl), 'alu'); add('belts', cat(*bl), 'harness')
    preview()

def preview():
    import bpy
    from mathutils import Matrix, Vector
    for n in ('steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons'):
        o = OBJ[n].copy(); o.name = 'preview_' + n; bpy.context.scene.collection.objects.link(o); o.matrix_world = Matrix.Translation((DY, -.330, .925)) @ Matrix.Rotation(math.radians(-22), 4, 'X'); OBJ[n].hide_render = True
    for n in ('arm_upper', 'arm_fore', 'glove'): OBJ[n].hide_render = True
