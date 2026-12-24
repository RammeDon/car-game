"""Everything bolted to the shell: wheels, brakes, wing, scoops, lamps, mirrors, flaps, exhaust, underbody."""
import numpy as np, math
from scipy.interpolate import LinearNDInterpolator
from carlib import *
from car_shape import *
from car_body import EX, notched, paint_uv, fs, rs
import car_brand
flat_uv = lambda P, N, U: np.tile([[.985, .30]], (len(P), 1))   # plain body colour patch of the livery atlas
_B = sheet(body_ctrl(), 6, 5, flare).P.reshape(-1, 3); _G = sheet(green_ctrl(), 6, 6).P.reshape(-1, 3)
_t = _B[_B[:, 2] > .66]; _top = LinearNDInterpolator(_t[:, :2], _t[:, 2]); _s = _B[(_B[:, 1] > .60) & (_B[:, 2] < .97) & (np.abs(_B[:, 0]) < 2)]; _side = LinearNDInterpolator(_s[:, [0, 2]], _s[:, 1])
_r = _G[_G[:, 2] > 1.25]; _roof = LinearNDInterpolator(_r[:, :2], _r[:, 2]); _w = _G[(_G[:, 0] > -.05) & (np.abs(_G[:, 1]) < .75)]; _wind = LinearNDInterpolator(_w[:, 1:], _w[:, 0])
topz = lambda x, y: _top(x, np.abs(y)); sidey = lambda x, z: _side(x, z); roofz = lambda x, y: _roof(x, np.abs(y)); windx = lambda y, z: _wind(np.abs(y), z)

def ring(items, n, axis='y'): return cat(*[items.rot(axis, 360 * k / n) for k in range(n)])

def wheel():
    R = RW; W = .108
    # Tyre: carcass with sidewall bulge and bead
    prof = [(.196, -.098), (.206, -.106), (.232, -.1125), (.262, -.112), (.288, -.106), (.303, -.097), (.3105, -.084), (.3115, 0), (.3105, .084), (.303, .097), (.288, .106), (.262, .112), (.232, .1125), (.206, .106), (.196, .098)]
    th = np.linspace(0, 1, len(prof)); prof = np.stack([np.interp(np.linspace(0, 1, 27), th, np.array(prof)[:, k]) for k in (0, 1)], 1); tyre = lathe(prof, 56)
    # Tread: staggered blocks, chunky shoulders that run over the edge, like a gravel tyre
    def block(y, w, l, twist, r0=.306, r1=R, skew=0.0):
        a = l / R / 2; c = [(-a, y - w / 2 + skew), (a, y - w / 2 - skew), (a, y + w / 2 - skew), (-a, y + w / 2 + skew)]; pt = lambda r, k, f=1.0: np.array([math.sin(c[k][0] * f + twist) * r, y + (c[k][1] - y) * f, math.cos(c[k][0] * f + twist) * r]); T, B = [pt(r1, k, .90) for k in range(4)], [pt(r0, k) for k in range(4)]; tri = []
        for q in ([T[0], T[1], T[2], T[3]], *[[B[k], B[(k + 1) % 4], T[(k + 1) % 4], T[k]] for k in range(4)]): tri += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
        P = np.array(tri); n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True); mid = np.array([math.sin(twist), 0, math.cos(twist)]) * (r0 - .01) + [0, y, 0]; flip = ((P.mean(1) - mid) * n).sum(1) < 0; P[flip] = P[flip][:, ::-1]; n[flip] *= -1; return Soup(P, np.repeat(n[:, None], 3, 1), np.zeros((len(P), 3, 2)))
    N = 38; st = 2 * math.pi / N; tread = []
    for k in range(N):
        for sg in (1, -1):
            o = .5 * st if sg < 0 else 0; tread += [block(sg * .083, .040, .036, k * st + o, .300, .3205, sg * .002), block(sg * .0315, .043, .033, k * st + o + .45 * st, .306, R, sg * .006)]
        tread.append(block(0, .012, .040, k * st + .2 * st, .306, .3215))
    add('tyre', cat(tyre, *tread), 'rubber', lambda P, N, U: np.stack([np.arctan2(P[:, 2], P[:, 0]) / (2 * np.pi) + .5, np.clip((np.hypot(P[:, 0], P[:, 2]) - .19) / .14, 0, 1)], 1))
    # Rim
    barrel = lathe([(.2045, .1035), (.2045, .0985), (.1985, .0965), (.1905, .0905), (.1885, .070), (.1885, .070), (.180, .050), (.176, .0), (.176, -.070), (.190, -.088), (.2025, -.0965), (.2045, -.1035)], 48, inward=True); lip = lathe([(.1985, .0965), (.2000, .1020), (.2045, .1035)], 48, inward=True)
    ns = 12; sp = []
    for k in range(ns):
        pol = [(-.0125, .050), (.0125, .050), (.0095, .118), (.0165, .186), (-.0165, .186), (-.0095, .118)]; s = extrude(pol, .040, .062, .0045); r = np.hypot(s.P[..., 0], s.P[..., 2]); P = s.P.copy(); P[..., 1] += smooth(.05, .19, r) * .026; sp.append(Soup(P, s.N, s.U).rot('y', 360 * k / ns))
    hub = lathe([(.0, .070), (.030, .070), (.034, .066), (.036, .058), (.036, .058), (.058, .062), (.066, .058), (.070, .040), (.070, .0)], 32); nuts = ring(lathe([(0, .078), (.0075, .078), (.0095, .075), (.0095, .056)], 6).move(.049, 0, 0), 5)
    add('rim', cat(barrel, lip, hub, *sp), 'gold'); add('nuts', cat(nuts, lathe([(0, .0735), (.024, .0735), (.028, .070)], 24), car_brand.cap()), 'steel')
    # Brake: vented disc with bell and a four-pot caliper (left side, mirrored in the game)
    disc = cat(lathe([(.075, .034), (.075, .034), (.152, .034), (.152, .034), (.152, .024), (.152, .024), (.080, .024)], 40), lathe([(.080, .018), (.080, .018), (.152, .018), (.152, .018), (.152, .008), (.152, .008), (.075, .008)], 40), lathe([(.0, .050), (.055, .050), (.072, .046), (.076, .034), (.076, .008)], 28)); holes = ring(lathe([(0, .0346), (.0035, .0346)], 6).move(.10, 0, 0) + lathe([(0, .0346), (.0035, .0346)], 6).move(.125, 0, .02) + lathe([(0, .0346), (.0035, .0346)], 6).move(.14, 0, -.03), 12)
    add('disc', disc, 'steel'); add('disc_holes', holes, 'black_plastic')
    cal = []
    for a in np.linspace(-32, 32, 6): cal.append(box(.135, .021, 0, .060, .070, .036, .009).rot('y', a + 180))
    add('caliper', cat(*cal), 'red'); add('knuckle', cat(box(0, -.04, 0, .09, .07, .17, .02), lathe([(0, .0), (.05, .0), (.05, -.10), (.03, -.12), (0, -.12)], 20)), 'steel')

def spring(x0, y0, z0, x1, y1, z1, r=.052, turns=6.5, wire=.0062):
    t = np.linspace(0, 1, 90); a = t * turns * 2 * math.pi; ax = np.array([x1 - x0, y1 - y0, z1 - z0]); e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); e2 /= np.linalg.norm(e2); p = np.array([x0, y0, z0]) + ax * t[:, None] + r * (np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2); return tube(p, wire, 6)

def suspension():
    # Origin at the wheel centre, left side. Inboard is -y.
    top = (-.015, -.20, .50); add('damper', cat(tube([(0, -.115, .02), (-.006, -.142, .16)], .031, 14), tube([(-.006, -.142, .16), top], .014, 10)), 'steel'); add('spring', spring(-.004, -.135, .14, *top), 'red')
    add('arms', cat(tube([(0, -.07, -.09), (.03, -.42, -.045)], .017, 8), tube([(.01, -.09, -.09), (-.26, -.40, -.045)], .015, 8), tube([(0, -.07, 0), (0, -.46, .02)], .015, 10), tube([(-.10, -.08, .02), (-.11, -.44, .03)], .010, 8), lathe([(.0, -.115), (.036, -.12), (.043, -.16), (.034, -.20), (.017, -.22)], 14)), 'black_plastic')

def aerofoil(chord, thick, camber, n=16):
    t = (1 - np.cos(np.linspace(0, math.pi, n))) / 2; yt = 5 * thick * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); yc = -camber * 4 * t * (1 - t); up, lo = np.stack([-t, yc + yt], 1), np.stack([-t, yc - yt], 1); return np.concatenate([up, lo[-2:0:-1]]) * chord
def wing_plane(x, z, chord, thick, camber, deg, half):
    s = extrude(aerofoil(chord, thick, camber), -half, half, 0); P, N = s.P, s.N.copy(); a = aerofoil(chord, thick, camber); d = np.roll(a, -1, 0) - np.roll(a, 1, 0); an = np.stack([d[:, 1], -d[:, 0]], 1); an /= np.linalg.norm(an, axis=1, keepdims=True); an *= np.sign((an * (a - a.mean(0))).sum(1).mean())
    side = np.abs(N[..., 1]) < .5; from scipy.spatial import cKDTree; _, i = cKDTree(a).query(P.reshape(-1, 3)[:, [0, 2]]); sn = np.stack([an[i, 0], np.zeros(len(i)), an[i, 1]], 1).reshape(N.shape); N[side] = sn[side]; return Soup(P, N, s.U).rot('y', deg).move(x, 0, z)

def aero():
    planes = cat(wing_plane(-1.835, 1.300, .275, .10, .07, -9, .735), wing_plane(-1.86, 1.135, .20, .10, .05, -6, .70)); end = [(-1.77, 1.035), (-1.80, 1.02), (-2.06, 1.035), (-2.16, 1.09), (-2.165, 1.375), (-2.13, 1.388), (-1.86, 1.345), (-1.79, 1.30)]
    plates = cat(*[extrude(end, s * .728, s * .744, .004) for s in (1, -1)]); fin = [(-1.86, 1.12), (-2.05, 1.13), (-2.06, 1.315), (-1.87, 1.295)]; fins = cat(*[extrude(fin, y - .005, y + .005, .002) for y in (-.45, -.15, .15, .45)])
    stay = [(-1.84, .985), (-2.03, .985), (-2.05, 1.12), (-1.88, 1.125)]; stays = cat(*[extrude(stay, y - .012, y + .012, .005) for y in (-.50, .50)]); add('wing', cat(planes, plates, fins, stays), 'paint', flat_uv)
    # Bonnet scoop, grown out of the bonnet surface
    xs, ys = np.linspace(.90, 1.27, 26), np.linspace(-.262, .262, 40); X, Y = np.meshgrid(xs, ys, indexing='ij'); hgt = lambda x, y: .078 * smooth(.262, .205, np.abs(y)) * smooth(.88, 1.16, x) * (1 - .16 * (y / .26) ** 2); Z = topz(X, Y) + hgt(X, Y) - .0005; outer = np.stack([X, Y, Z], -1)
    sc = fix_up(grid(outer)); fr = outer[-1]; inn = fr.copy(); inn[:, 1] *= .955; inn[:, 2] -= .010 * (hgt(1.27, ys) > .02); base = topz(np.full(40, 1.27), inn[:, 1]) + .006; inn[:, 2] = np.maximum(inn[:, 2], base)
    lip = grid(np.stack([fr, fr * [1, .985, 1] + [.006, 0, -.004], inn], 0)); lip = Soup(lip.P, lip.N * np.sign(lip.N[..., :1].mean() or 1), lip.U); back = inn + np.array([-.16, 0, -.02]); tun = grid(np.stack([inn, back], 0)); add('scoop', cat(sc, fix(lip)), 'paint', paint_uv); add('scoop_in', cat(tun, tun.flip(), box(1.11, 0, .935, .01, .40, .06)), 'black_plastic')
    # Bonnet vents: louvres over a black tray
    lou, tray = [], []
    for s in (1, -1):
        gx, gy = np.meshgrid(np.linspace(1.42, 1.66, 8), np.linspace(.17, .44, 8), indexing='ij'); tray.append(fix_up(grid(np.stack([gx, gy * s, topz(gx, gy) + .0022], -1))))
        for x in np.linspace(1.445, 1.645, 6):
            y = np.linspace(.18, .43, 9); z = topz(np.full(9, x), y); z2 = topz(np.full(9, x - .030), y); lou.append(fix_up(grid(np.stack([np.stack([np.full(9, x), y * s, z + .003], 1), np.stack([np.full(9, x - .012), y * s, z * .6 + z2 * .4 + .012], 1), np.stack([np.full(9, x - .031), y * s, z2 + .0135], 1)], 0))))
    add('vent_tray', cat(*tray), 'black_plastic'); add('louvres', cat(*lou), 'black_gloss')
    # Roof vent
    xs, ys = np.linspace(-.52, -.12, 20), np.linspace(-.17, .17, 24); X, Y = np.meshgrid(xs, ys, indexing='ij'); Z = roofz(X, Y) + .055 * smooth(.17, .115, np.abs(Y)) * smooth(-.54, -.24, X) - .0005; o = np.stack([X, Y, Z], -1); fr = o[-1]; inn = fr * [1, .94, 1] - [0, 0, .007]; inn[:, 2] = np.maximum(inn[:, 2], roofz(np.full(24, -.12), inn[:, 1]) + .004); add('roofvent', cat(fix_up(grid(o)), fix(grid(np.stack([fr, inn], 0)))), 'paint', paint_uv); t = grid(np.stack([inn, inn + [-.12, 0, -.005]], 0)); add('roofvent_in', cat(t, t.flip(), box(-.23, 0, 1.435, .01, .24, .04)), 'black_plastic')

def fix_up(s): N = s.N * np.sign(s.N[..., 2:3] + 1e-9); return fix(Soup(s.P, N, s.U))

def on_skin(f, sv, z, inset):
    """Point behind the body skin at unrolled corner position (sv, z)."""
    v = _B[(np.abs(_B[:, 0]) > 1.4) & (np.sign(_B[:, 0]) == (1 if f is fs else -1)) & (_B[:, 1] > .2)]; q = f(v); d = np.hypot(q[:, 0] - sv, q[:, 1] - z); i = np.argsort(d)[:6]; w = 1 / (d[i] + 1e-4); c = (v[i] * w[:, None]).sum(0) / w.sum(); return c[0] - inset * (1 if f is fs else -1), c[1] - inset * .25, z
def lamp(r, depth, seg=28): return lathe([(.0, -depth), (r * .30, -depth * .95), (r * .62, -depth * .70), (r * .86, -depth * .35), (r, 0)], seg).flip().rot('z', -90)  # opens towards +x
def lamps():
    refl, bulbs, rings = [], [], []
    for (sv, zz, r, ins) in ((.585, .655, .050, .030), (.770, .658, .047, .034), (.945, .682, .032, .030)):
        dx, y, z = on_skin(fs, sv, zz, ins)
        refl.append(lamp(r, .055).move(dx, y, z)); rings.append(tube([(dx + .002, y + math.cos(a) * r, z + math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, 29)[:-1]], .0042, 6, closed=True)); bulbs.append(ball(dx - .030, y, z, r * .42))
    add('head_reflector', cat(*refl, *rings).both(), 'chrome'); add('head_bulb', cat(*bulbs[:2]).both(), 'emit_head'); add('head_indicator', bulbs[2].both(), 'lens_orange')
    tl, br = [], []
    for (sv, zz, r, ins) in ((.905, .812, .058, .034), (.665, .806, .060, .028)):
        dx, y, z = on_skin(rs, sv, zz, ins); tl.append(tube([(dx, y + math.cos(a) * r, z + math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, 25)[:-1]], .011, 8, closed=True)); br.append(ball(dx + .012, y, z, r * .60))
    add('tail_light', cat(*tl).both(), 'emit_tail'); add('brake_light', cat(*br).both(), 'emit_brake')
    # Auxiliary lamps on the nose, removable
    body, glassy, ref = [], [], []
    for y in (.150, .425):
        z = float(topz(1.93, y)) + .068; x = 2.045 - y * .20; body.append(lathe([(0, .115), (.030, .11), (.060, .08), (.076, .03), (.081, 0), (.081, -.012), (.075, -.012)], 32).rot('z', 90).move(x, y, z)); ref.append(lamp(.073, .06, 32).move(x + .006, y, z)); glassy.append(lathe([(0, -.022), (.045, -.018), (.075, -.010)], 32).rot('z', 90).move(x, y, z)); body.append(box(x - .055, y, z - .055, .10, .17, .075, .022, 3))
    add('pod_body', cat(*body, tube([(2.0, -.60, float(topz(1.9, .60)) + .03), (2.04, -.3, float(topz(1.96, .3)) + .035), (2.05, 0, float(topz(1.97, 0)) + .035), (2.04, .3, float(topz(1.96, .3)) + .035), (2.0, .60, float(topz(1.9, .60)) + .03)][1:4], .011, 8)).both() if False else cat(*body).both(), 'black_gloss'); add('pod_reflector', cat(*ref).both(), 'chrome'); add('pod_glass', cat(*glassy).both(), 'lens')

def ball(x, y, z, r, n=14, m=8, sy=1.0, sz=1.0):
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, n + 1), np.linspace(-math.pi / 2, math.pi / 2, m + 1), indexing='ij'); N = np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], -1); return fix(grid(N * r * np.array([1, sy, sz]), N)).move(x, y, z)

def trim():
    # Mirrors
    h = box(.43, .905, 1.010, .115, .215, .135, .048, 4); P = h.P.copy(); P[..., 0] += (P[..., 1] - .905) * -.22; P[..., 2] += (P[..., 1] - .905) * .10; h = Soup(P, h.N, h.U); add('mirrors', h.both(), 'paint', flat_uv); rr = [(math.copysign(.054, c) + .034 * math.cos(q), math.copysign(.016, d) + .034 * math.sin(q)) for c, d, q0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for q in np.linspace(q0 * math.pi / 2, (q0 + 1) * math.pi / 2, 7)]; gm = extrude(rr, -.002, .002, .0006).rot('z', 90).move(.3700, .905, 1.010); P = gm.P.copy(); P[..., 0] += (P[..., 1] - .905) * -.22; P[..., 2] += (P[..., 1] - .905) * .10; add('mirror_glass', Soup(P, gm.N, gm.U).both(), 'mirror'); add('mirror_arm', tube([(.47, .735, .955), (.45, .80, .965), (.435, .84, .985)], [.022, .018, .02], 8).both(), 'black_plastic')
    # Door handles and side repeaters
    hd = []
    for x in (-.215, -.955): y = float(sidey(x, .805)); hd += [box(x, y + .010, .808, .165, .016, .024, .008), box(x, y + .0005, .808, .19, .004, .052, .0018)]
    add('handles', cat(*hd).both(), 'paint', flat_uv); add('repeater', box(.80, float(sidey(.80, .70)) + .004, .70, .055, .012, .022, .005).both(), 'lens_orange')
    # Wipers, washer jets, bonnet pins, aerials
    wp = []
    for (y0, y1, z1) in ((.06, .56, 1.02), (-.56, -.02, 1.02)):
        p0 = np.array([float(windx(y0, .975)) + .02, y0, .975]); yy = np.linspace(y0 + .02, y1, 8); zz = np.linspace(1.005, z1, 8); bl = np.stack([windx(yy, zz) + .010, yy, zz + .008], 1); mid = bl[4]; wp += [tube(np.array([p0, (p0 + mid) / 2 + [.012, 0, .012], mid + [.006, 0, .006]]), [.008, .006, .004], 6), tube(bl, .0045, 6)]
    pins = [lathe([(0, .012), (.012, .010), (.022, .003), (.024, 0)], 16).rot('x', 90).move(x, y, float(topz(x, abs(y))) + .001) for x, y in ((1.86, .42), (1.86, -.42), (.90, .58), (.90, -.58))]
    aer = [tube([(-.62, .16, float(roofz(-.62, .16)) - .005), (-.70, .165, 1.62), (-.80, .17, 1.80)], [.004, .0025, .0012], 6), lathe([(0, .03), (.012, .026), (.018, 0)], 12).rot('x', 90).move(-.62, .16, float(roofz(-.62, .16))), box(-.55, -.18, float(roofz(-.55, .18)) + .012, .09, .07, .022, .009)]
    add('wipers', cat(*wp, *aer), 'black_plastic'); add('pins', cat(*pins), 'alu')
    # Mudflaps hang behind every wheel
    fl = []
    for x, y0, y1 in ((.835, .60, .925), (-1.715, .60, .935)):
        yy, zz = np.meshgrid(np.linspace(y0, y1, 8), np.linspace(.055, .40, 10), indexing='ij'); xx = x - .06 * smooth(.40, .055, zz) - .012 * np.sin((yy - y0) / (y1 - y0) * math.pi); g = grid(np.stack([xx, yy, zz], -1)); fl += [fix(Soup(g.P, np.abs(g.N) * np.sign(g.N), g.U)), g.flip().move(-.004)]
    add('mudflaps', cat(*fl).both(), 'flap')
    # Tow eyes, plates, exhaust
    hook = tube([(2.12, .36, .225), (2.20, .36, .225), (2.255, .36, .225), (2.262, .36, .250), (2.24, .36, .268), (2.17, .36, .265), (2.12, .36, .262)], .008, 8); add('tow', cat(hook, hook.scale(-1, 1, 1).move(-.03, 0, .03)), 'red')
    q = lambda x, sg, y, z, w, h, v0: grid(np.array([[[x, y - sg * w / 2, z - h / 2], [x, y - sg * w / 2, z + h / 2]], [[x, y + sg * w / 2, z - h / 2], [x, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, 0], (2, 2, 1)), np.array([[[.78, v0], [.78, v0 + .026]], [[.99, v0], [.99, v0 + .026]]]))
    add('plates', cat(fix(q(-2.178, -1, 0, .733, .46, .105, .030)), fix(q(2.2185, 1, 0, .530, .40, .052, .030))), 'paint')
    EX.build(add)
    # Underbody: guard, floor, rear diffuser and inner structure so nothing is hollow
    guard = extrude([(2.13, .215), (1.98, .175), (1.10, .165), (1.10, .178), (1.97, .190), (2.12, .232)], -.44, .44, .002); add('guard', guard, 'alu')
    # Floor with a tunnel for the pipe, differential beside it, boot floor over the silencer
    add('floor', cat(notched(-.875, .120, -.75, .75, .19, .24, -.100, .100, .300), box(.4975, 0, .215, .755, 1.50, .05), box(.126, 0, .270, .012, .24, .08), box(1.27, 0, .36, .80, .74, .30), box(-1.27, 0, .435, .80, .78, .23), box(-1.27, .070, .275, .34, .27, .13, .045), tube([(-1.27, .19, .285), (-1.27, .38, .300)], .045, 10), box(-.980, .225, .290, .06, .33, .07, .010), box(-.980, -.285, .290, .06, .21, .07, .010), box(-1.630, .120, .300, .06, .54, .05, .010),
        box(1.80, 0, .30, .50, 1.20, .16), box(-1.84, 0, .418, .48, 1.20, .016), box(-1.86, .160, .325, .50, .88, .17, .040), box(-1.80, -.632, .330, .36, .012, .16), box(-2.10, .065, .235, .22, .97, .05), *[extrude([(-1.95, .20), (-2.19, .215), (-2.19, .30), (-1.95, .28)], y - .004, y + .004, 0) for y in (-.34, -.12, .12, .34)]), 'black_plastic')

def build(): wheel(); suspension(); aero(); lamps(); trim(); car_brand.marks(flat_uv); place()

def place():
    """Studio only: copies of the wheel assembly at all four corners. The game does this at run time."""
    import bpy
    from mathutils import Matrix
    for name in ('tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms'):
        for x in (WB, -WB):
            for s in (1, -1):
                o = OBJ[name].copy(); o.name = 'preview_' + name; bpy.context.scene.collection.objects.link(o); M = Matrix.Translation((s * TRACK / 2, -x, RW)); o.matrix_world = M if s > 0 else M @ (Matrix.Rotation(math.pi, 4, 'Z') if name in ('tyre', 'rim', 'nuts', 'disc', 'disc_holes') else Matrix.Scale(-1, 4, (1, 0, 0)))
        OBJ[name].hide_render = True
