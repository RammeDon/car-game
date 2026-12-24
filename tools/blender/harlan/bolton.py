"""Bolted-on parts that several Harlans share in different sizes: tyre, hub carrier, brake, springs, pins, wipers, flaps, lamps on the bonnet."""
from kit import *

def tyre(R, half, r0=.1960, n=36, gap=.0):
    """Gravel tyre: carcass, two rings on the wall, stiff blocks that run over the shoulder. half: half the width at the widest place."""
    k = half; T = R - .0115; prof = [(r0 - .008, k * .885), (r0, k * .940), (r0 + .010, k * .968), (r0 + .0115, k * .990), (r0 + .017, k * .995), (r0 + .0185, k * .977), (r0 + .042, k * .996), (T - .036, k * .990), (T - .034, k * 1.005), (T - .029, k * 1.003), (T - .0275, k * .980), (T - .015, k * .940), (T - .006, k * .880), (T - .0015, k * .780), (T, k * .40), (T, 0)]; prof = prof + [(r, -y) for r, y in prof[-2::-1]]; body = lathe(prof, 60)
    def block(c, r0, r1, tw, f=.93):
        c = np.array(c, float); q = lambda i, r, f: np.array([math.sin(tw + (c[:, 0].mean() + (c[i, 0] - c[:, 0].mean()) * f) / R) * r, c[:, 1].mean() + (c[i, 1] - c[:, 1].mean()) * f, math.cos(tw + (c[:, 0].mean() + (c[i, 0] - c[:, 0].mean()) * f) / R) * r]); m = len(c); A, B = [q(i, r1, f) for i in range(m)], [q(i, r0, 1) for i in range(m)]; tri = [[A[0], A[i], A[i + 1]] for i in range(1, m - 1)]
        for i in range(m): j = (i + 1) % m; tri += [[B[i], B[j], A[j]], [B[i], A[j], A[i]]]
        P = np.array(tri); N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; mid = np.array([math.sin(tw) * (r0 - .01), c[:, 1].mean(), math.cos(tw) * (r0 - .01)]); bad = ((P.mean(1) - mid) * N).sum(1) < 0; P[bad] = P[bad][:, ::-1]; N[bad] *= -1; return Soup(P, np.repeat(N[:, None], 3, 1), np.zeros((len(P), 3, 2)))
    st = 2 * math.pi / n; tread = []
    for i in range(n):
        for sg in (1, -1):
            t = i * st + (.5 * st if sg < 0 else 0); l = .040 if i % 2 else .034
            tread.append(block([(-l / 2, sg * k * .57), (l / 2, sg * k * .63), (l / 2 - .002, sg * k * .985), (-l / 2 + .004, sg * k * .985)], T - .010, R - (.0008 if i % 2 else .0018), t))      # shoulder
            tread.append(block([(-.020, sg * k * .10), (.006, sg * k * .06), (.020, sg * k * .32), (.013, sg * k * .50), (-.013, sg * k * .53)], T - .0025, R, t + .5 * st))      # arrow in the middle
    add('tyre', cat(body, *tread), 'rubber', lambda P, N, U: np.stack([np.arctan2(P[:, 2], P[:, 0]) / (2 * np.pi) + .5, np.clip((np.hypot(P[:, 0], P[:, 2]) - .175) / (R - .165), 0, 1)], 1))

def barrel(y1, r=.2045, bed=.182, y0=-.096, n=60, lip=.0025):
    """Rim bed seen from outside and its rolled edge. y1: outer edge."""
    b = lathe([(r - .002, y1 - .001), (r - .0010, y1 - .005), (r - .0010, y1 - .005), (r - .0085, y1 - .0085), (r - .0135, y1 - .018), (bed + .004, y1 - .036), (bed, y1 - .056), (bed, -.050), (bed + .010, -.080), (r - .004, y0)], n, inward=True); e = tube([(math.cos(a) * (r - .0018), y1, math.sin(a) * (r - .0018)) for a in np.linspace(0, 2 * math.pi, n + 1)[:-1]], lip, 7, closed=True); return cat(b, e)
def centre(y, r=.021, width=.030):
    """Centre cap with the emblem: (black disc, metal emblem and ring)."""
    e = relief(emblem(width, .012), .0016, .0003); P = np.stack([-e.P[..., 0], e.P[..., 2] + y, e.P[..., 1]], -1); N = np.stack([-e.N[..., 0], e.N[..., 2], e.N[..., 1]], -1)     # upright on a standing car, seen from outside
    return lathe([(0, y), (r - .001, y), (r, y - .001), (r, y - .001), (r + .001, y - .014)], 28), cat(fix(Soup(P, N, e.U)), lathe([(r - .0006, y - .0006), (r + .0008, y + .0010), (r + .0022, y - .0004), (r + .0026, y - .012)], 32))
def nuts(n, pcd, y, first=0, r=.0088): return ring(cat(lathe([(0, y + .0150), (r * .55, y + .0150), (r * .62, y + .0135), (r * .62, y + .0105), (r * .62, y + .0105), (r * .90, y + .0100), (r, y + .0080), (r, y)], 6), lathe([(r, y + .0032), (r * 1.4, y + .0026), (r * 1.5, y - .001)], 14)).move(pcd, 0, 0), n, 'y', first)

def brake(dr=.152, w=.026, pots=2, colour='gold', at=180, height=.066):
    """Vented disc with bell, holes and slots, caliper with bolts and a bleed nipple. dr: radius of the disc."""
    o = .034; h = w * .38; r1 = dr * .56; add('disc', cat(lathe([(r1, o), (r1, o), (dr - .001, o), (dr, o - .001), (dr, o - h), (dr, o - h), (r1 + .002, o - h)], 60), lathe([(r1 + .002, o - w + h), (r1 + .002, o - w + h), (dr, o - w + h), (dr, o - w + h), (dr, o - w + .001), (dr - .001, o - w), (r1 - .003, o - w)], 60), lathe([(0, .050), (.054, .050), (.068, .0475), (r1 - .007, .040), (r1 - .003, o), (r1 - .003, o - w)], 40), ring(box(0, o - w / 2, (r1 + dr) / 2, .003, w - 2 * h, (dr - r1) * .92), 30)), 'steel')
    hole = lathe([(0, o + .0007), (.0034, o + .0007)], 8); m = (r1 + dr) / 2; return cat(ring(cat(hole.move(r1 + .016, 0, 0), hole.move(m * .985, 0, .018), hole.move(dr - .017, 0, .040)), 12), ring(box(0, o, m, .0026, .0014, (dr - r1) * .66).rot('y', 14), 12)), caliper(dr, o - w / 2, pots, colour, at, height)
def caliper(dr, y, pots, colour, at, height):
    out = []; r = dr - .020
    for a in np.linspace(-33, 33, 9): out.append(box(r, y, 0, .056 - abs(a) * .00025, height, .0290, .0080, 2).rot('y', a + at))
    for a in (np.linspace(-17, 17, pots) if pots > 1 else [0]): out.append(lathe([(0, y + height / 2 + .0055), (.0125, y + height / 2 + .0055), (.0160, y + height / 2 + .0030), (.0175, y + height / 2 - .004)], 18).move(r - .004, 0, 0).rot('y', a + at))
    out.append(box(r + .001, y + height / 2 - .001, 0, .016, .010, .120, .004, 2).rot('y', at)); add('caliper', cat(*out), colour); add('knuckle', cat(box(0, -.045, 0, .085, .070, .170, .020), lathe([(0, 0), (.052, 0), (.052, -.10), (.030, -.12), (0, -.12)], 24)), 'steel')
def coil(a, b, r, turns=6, wire=.0062):
    a, b = np.array(a, float), np.array(b, float); t = np.linspace(0, 1, 84); q = t * turns * 2 * math.pi; ax = b - a; e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); e2 /= np.linalg.norm(e2); return tube(a + ax * t[:, None] + r * (np.cos(q)[:, None] * e1 + np.sin(q)[:, None] * e2), wire, 6)
def legs(reach=.46, top=(-.018, -.190, .480), colour='red'):
    """Damper, spring and arms. Origin at the wheel centre, inboard is -y."""
    s = reach / .46; add('damper', cat(tube([(-.004, -.108, .020), (-.010, -.130, .160)], .030, 16), tube([(-.010, -.130, .160), (-.011, -.133, .180)], .034, 16), tube([(-.010, -.130, .160), top], .0115, 12), tube([(-.036, -.150, .060), (-.040, -.155, .150)], .012, 10)), 'steel'); add('spring', coil((-.011, -.133, .150), top, .054), colour)
    add('arms', cat(tube([(0, -.075, -.095), (.045, -.40 * s, -.055)], .0165, 10), tube([(.012, -.090, -.095), (-.235, -.38 * s, -.055)], .0145, 10), tube([(0, -.075, 0), (0, -.44 * s, .015)], .0135, 12), tube([(-.105, -.085, .012), (-.112, -.42 * s, .022)], .0095, 8), lathe([(0, -.112), (.034, -.118), (.041, -.155), (.033, -.195), (.016, -.215)], 18), box(-.03, -.40 * s, -.055, .30, .05, .035, .010)), 'black_plastic')
def words(R, half, text='HJULSPOR', cap=.0205, r0=.1960):
    """Name of the tyre maker on the outer wall, twice around: flat letters just above the rubber."""
    k = half; m = (r0 + .042 + R - .0475) / 2; L = relief(lettering(text, cap, 'saira-condensed-latin-800-normal.woff', 0, .10, 2), .0004); L = Soup(*[a[(L.N[..., 2] > .9).all(1)] for a in (L.P, L.N, L.U)]); out = []
    for a0 in (0, math.pi): t = a0 + L.P[..., 0] / m; r = m + L.P[..., 1]; y = np.interp(r, [r0 + .0185, r0 + .042, R - .0475, R - .0455], [k * .977, k * .996, k * .990, k * 1.005]) + .0006; out.append(fix(Soup(np.stack([-np.sin(t) * r, y, np.cos(t) * r], -1), np.tile([0, 1., 0], (len(L), 3, 1)), L.U * 0)))
    return cat(*out)
def cups(S, C, top):
    """Upper mounts of the struts, fixed to the body: a dark cup under the wing that the spring runs into, so nothing comes out through the skin at full bump."""
    out = []; r = .068
    for x, tr in ((S.WB, S.TF), (-S.WB, S.TR)):
        x += top[0]; y = tr / 2 + top[1]; z0 = S.RW + top[2] - .050; z1 = max(z0 + .06, min(C.top(x, y)[0][2] - .014, z0 + .26)); g = lathe([(r - .006, z0 + .12), (r - .006, z0), (r, z0), (r + .004, z0 + .02), (r + .012, z1)], 28).rot('x', 90); out.append(g.move(x, y, 0))
    add('struts', cat(*out).both(), 'black_plastic')

PIN = cat(lathe([(.0, .0060), (.0100, .0055), (.0125, .0030), (.0125, .0010), (.0125, .0010), (.0230, .0022), (.0245, 0)], 22), box(0, .0095, 0, .0300, .0035, .0050, .0015, 1), tube([(.013, .0085, 0), (.019, .0045, .004), (.021, .0035, .012)], .0012, 5)).rot('x', 90)
def sit(part, hit, s=1, lift=0.): p, n = hit; m = np.array([1, s, 1.]); return tilt(part, n * m).move(*((p + n * lift) * m))      # put a part made along +z on the skin
def wipers(C, arms, zb, z_blade, reach_up=.009):
    """arms: (pivot y, end of the blade y)."""
    out = []
    for y0, y1 in arms:
        w = lambda y, z: C.front(y, z)[0] * [1, np.sign(y) or 1, 1]; sg = np.sign(y1 - y0); p0 = w(y0, zb) + [.012, 0, 0]; b = np.array([w(a, z) + [reach_up, 0, .0085] for a, z in zip(np.linspace(y0 + sg * .035, y1, 10), np.linspace(z_blade, z_blade + .016, 10))]); mid = b[5]; out += [tube(np.array([p0 + [0, 0, -.004], (p0 + mid) / 2 + [.010, 0, .012], mid + [.004, 0, .007]]), [.0085, .0060, .0042], 8), tube(b, .0040, 6), lathe([(0, .020), (.009, .018), (.013, .006), (.014, -.010)], 16).rot('x', 90).move(*p0), box(mid[0] + .002, mid[1], mid[2] + .004, .014, .045, .010, .004)]
    return out
def aerials(C, long, flat):
    p, _ = C.top(*long); p = p * [1, np.sign(long[1]) or 1, 1]; q, _ = C.top(*flat); return [tube([p + [0, 0, -.004], p + [-.045, .002, .16], p + [-.135, .006, .40]], [.0036, .0024, .0011], 7), lathe([(0, .030), (.010, .027), (.013, .012), (.019, 0)], 18).rot('x', 90).move(*p), box(q[0], flat[1], q[2] + .010, .085, .055, .020, .009)]
def flaps(rows, colour='black_plastic'):
    """Mud flaps, a little curled by use. rows: (x, inner y, outer y, top z)."""
    out = []
    for x0, y0, y1, zt in rows: yy, zz = np.meshgrid(np.linspace(y0, y1, 9), np.linspace(.050, zt, 12), indexing='ij'); f = (yy - y0) / (y1 - y0); xx = x0 - .055 * smooth(zt, .05, zz) - .010 * np.sin(f * math.pi) - .012 * smooth(.20, .05, zz) * f; g = grid(np.stack([xx, yy, zz], -1)); g = fix(Soup(g.P, g.N * np.sign(g.N[..., :1] + 1e-9), g.U)); out += [g, g.flip().move(-.004), box(x0 + .004, (y0 + y1) / 2, zt - .015, .010, y1 - y0 - .01, .026, .003, 1)]
    add('mudflaps', cat(*out).both(), colour)
def eye(x, y, z, sg, long=.10): h = tube(curve([(-long, 0, 0), (-.02, 0, 0), (.030, 0, 0), (.044, 0, .020), (.030, 0, .040), (-.02, 0, .040), (-long, 0, .040)], 30), .0075, 9); return (h if sg > 0 else h.scale(-1, 1, 1)).move(x, y, z)
def mirror(cx, cy, cz, wy=.098, wz=.057, deep=.098, rake=.20, square=.62):
    """Outside mirror: rounded housing (paint), its glass. The foot is made by the car."""
    a = np.linspace(0, 2 * math.pi, 41); e = lambda c, k: np.sign(c) * np.abs(c) ** k; f = np.linspace(0, 1, 14); prof = np.sqrt(np.clip(1 - f ** 2.3, 0, 1)); oy, oz = e(np.cos(a), square) * wy, e(np.sin(a), square) * wz; lean = lambda P: np.stack([P[..., 0] - (P[..., 1] - cy) * rake + (P[..., 2] - cz) * .10, P[..., 1], P[..., 2] + (P[..., 1] - cy) * .10], -1)
    P = np.stack([np.stack([np.full(41, cx + deep * g), cy + oy * (.10 + .90 * p) if p > 0 else cy + oy * .10, cz - .006 * g + oz * (.10 + .90 * p)], 1) for g, p in zip(f, prof)]); Q = lean(P); h = outward(grid(Q), (cx + .03, cy, cz)); tip = Q[-1]; m = tip.mean(0); cap = fix(Soup(np.stack([np.tile(m, (40, 1)), tip[:-1], tip[1:]], 1), np.tile([1., 0, 0], (40, 3, 1)), np.zeros((40, 3, 2)))); rim = np.stack([Q[0], lean(np.stack([np.full(41, cx + .004), cy + oy * .93, cz + oz * .90], 1)), lean(np.stack([np.full(41, cx + .016), cy + oy * .91, cz + oz * .88], 1))]); rg = grid(rim); rg = fix(Soup(rg.P, np.where(rg.N[..., :1] > 0, -1, 1) * rg.N, rg.U))
    ge = lean(np.stack([np.full(41, cx + .0090), cy + oy * .925, cz + oz * .895], 1)); m = ge.mean(0); return cat(h, cap, rg), fix(Soup(np.stack([np.tile(m, (40, 1)), ge[:-1], ge[1:]], 1), np.tile([-.975, -.19, .10], (40, 3, 1)), np.zeros((40, 3, 2))))
def spot(x, y, z, r, n=36):
    """One auxiliary lamp looking ahead: case, mirror, glass."""
    case = lathe([(0, r * 1.36), (r * .32, r * 1.33), (r * .66, r * 1.12), (r * .92, r * .68), (r * 1.05, r * .22), (r * 1.08, 0), (r * 1.08, 0), (r * 1.10, -r * .05), (r * 1.10, -r * .20), (r * 1.05, -r * .245), (r * .99, -r * .21), (r * .99, -r * .21), (r * .98, r * .05)], n).rot('z', 90).move(x, y, z)
    return case, cat(bowl(r * .98, r * .68, n).move(x + .004, y, z), lathe([(0, r * .26), (r * .17, r * .25), (r * .21, r * .16), (r * .21, -r * .26)], 20).rot('z', -90).move(x - .022, y, z), hoop(x + .010, y, z, r * .98, .0022, n, 5)), lathe([(0, -r * .30), (r * .46, -r * .27), (r * .79, -r * .195), (r * .99, -r * .12)], n).rot('z', 90).move(x, y, z)
def place_badge(hit, width, s=1, lift=.0, up=(0, 0, 1)):
    """The brand badge on a point of the skin, upright as seen from outside. hit: point and normal. Returns metal, enamel."""
    p, n = hit; n = np.asarray(n, float) / np.linalg.norm(n); u = np.array(up, float); u -= n * (u @ n); u /= np.linalg.norm(u); r = np.cross(u, n); return tuple(frame(q, p + n * lift, r, u, n) for q in badge(width))
def place_text(cast, a, z, text, height, h=.0028, s=1, track=.045):
    """Raised lettering that follows the skin. cast(y, z): point and normal of the skin, for nose or tail; a, z: middle of the word; s = -1: the other half of the car."""
    q = relief(lettering(text, height, track=track), h, .0004, -.003); P = q.P.reshape(-1, 3); p0, n0 = cast(max(abs(a), .004), z); back = p0[0] < 0; r = -1 if back else 1; out = []
    for x, y, c in P: Y = a + r * x; p, n = cast(max(abs(Y), .004), z + y); n = n * [1, np.sign(Y) or 1, 1]; out.append([p[0] + n[0] * c, Y + n[1] * c, z + y + n[2] * c])
    n = n0 * [1, np.sign(a) or 1, 1]; u = np.array([0, 0, 1.]); u -= n * (u @ n); u /= np.linalg.norm(u); R = np.stack([np.cross(u, n), u, n], 1); return fix(Soup(np.array(out).reshape(-1, 3, 3), q.N @ R.T, q.U))
