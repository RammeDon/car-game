"""Number 6: everything bolted to the shell. Wheels, brakes, roof wing, vents, lamps, mirrors, flaps, exhaust, underbody."""
import math
import numpy as np
from scipy.spatial import cKDTree
from carlib import *
from car_body import honey
from car_parts import aerofoil, ball, fix_up, spring
import body as B
import shape as S
from body import PLAIN, PLAIN2, charted
from shape import WB, RW, ARCH, FACE, TF
from thin import add

def around(item, n, axis='y', first=0): return cat(*[item.rot(axis, first + 360 * k / n) for k in range(n)])
def both_sides(s): return cat(s, s.flip())
def on(P, off=0.):
    """Drop grid points (x, y) onto the skin from above, `off` over it."""
    C = B.skin(); return np.array([[C.top(x, y)[0] * [1, np.sign(y) or 1, 1] + [0, 0, off] for x, y in r] for r in P])
def bar(p, w, t, e=.40, n=18, up=(0, 1, 0)):
    """Bar with rounded corners along a path. w: half widths, t: half thicknesses, both per point."""
    p = np.asarray(p, float); m = len(p); T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.array(up, float); s = np.cross(T, u); s /= np.linalg.norm(s, axis=1, keepdims=True); v = np.cross(s, T); a = np.linspace(0, 2 * math.pi, n + 1); q = lambda c: np.sign(c) * np.abs(c) ** e
    w, t = np.broadcast_to(w, (m,)), np.broadcast_to(t, (m,)); P = p[:, None] + s[:, None] * (q(np.cos(a))[None] * w[:, None])[..., None] + v[:, None] * (q(np.sin(a))[None] * t[:, None])[..., None]; k = 2 - e; nc, ns = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** k, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** k; N = s[:, None] * (nc[None] / w[:, None])[..., None] + v[:, None] * (ns[None] / t[:, None])[..., None]; N /= np.linalg.norm(N, axis=-1, keepdims=True); return fix(grid(P, N))

def wheel():
    R = RW
    # Tyre 195/70 R15 for gravel: carcass with a rounded wall, two rings on it, and stiff blocks that run over the shoulder
    prof = [(.1880, .0880), (.1960, .0935), (.2060, .0962), (.2075, .0985), (.2130, .0990), (.2145, .0972), (.2400, .0988), (.2620, .0985), (.2640, .1000), (.2690, .0998), (.2705, .0975), (.2810, .0940), (.2890, .0880), (.2925, .0780), (.2935, .0400), (.2935, 0)]; prof = prof + [(r, -y) for r, y in prof[-2::-1]]; tyre = lathe(prof, 60)
    def block(c, l0, l1, r0, r1, tw):
        """Tread block: outline c (along the way round, across), foot at r0, face at r1."""
        c = np.array(c, float); q = lambda k, r, f: np.array([math.sin(tw + (c[:, 0].mean() + (c[k, 0] - c[:, 0].mean()) * f) / R) * r, c[:, 1].mean() + (c[k, 1] - c[:, 1].mean()) * f, math.cos(tw + (c[:, 0].mean() + (c[k, 0] - c[:, 0].mean()) * f) / R) * r]); n = len(c); T, F = [q(k, r1, .93) for k in range(n)], [q(k, r0, 1) for k in range(n)]; tri = [[T[0], T[k], T[k + 1]] for k in range(1, n - 1)]
        for k in range(n): j = (k + 1) % n; tri += [[F[k], F[j], T[j]], [F[k], T[j], T[k]]]
        P = np.array(tri); N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; mid = np.array([math.sin(tw) * (r0 - .01), c[:, 1].mean(), math.cos(tw) * (r0 - .01)]); bad = ((P.mean(1) - mid) * N).sum(1) < 0; P[bad] = P[bad][:, ::-1]; N[bad] *= -1; return Soup(P, np.repeat(N[:, None], 3, 1), np.zeros((len(P), 3, 2)))
    n = 34; st = 2 * math.pi / n; pitch = st * R; tread = []
    for k in range(n):
        for sg in (1, -1):
            t = k * st + (.5 * st if sg < 0 else 0); long = .040 if k % 2 else .036
            tread.append(block([(-long / 2, sg * .0560), (long / 2, sg * .0600), (long / 2 - .003, sg * .0965), (-long / 2 + .003, sg * .0965)], 0, 0, .2840, R - .0008 if k % 2 else R - .0016, t))      # shoulder
            tread.append(block([(-.019, sg * .0120), (.012, sg * .0060), (.021, sg * .0440), (-.012, sg * .0520)], 0, 0, .2920, R, t + .50 * st))      # middle
    add('tyre', cat(tyre, *tread), 'rubber', lambda P, N, U: np.stack([np.arctan2(P[:, 2], P[:, 0]) / (2 * np.pi) + .5, np.clip((np.hypot(P[:, 0], P[:, 2]) - .175) / .138, 0, 1)], 1))
    # Rim 6 x 15: five pairs of spokes that leave the hub together and reach the rim apart
    barrel = lathe([(.2000, .0955), (.2030, .0915), (.2030, .0915), (.1935, .0880), (.1890, .0790), (.1840, .0600), (.1800, .0420), (.1800, -.0500), (.1900, -.0800), (.2000, -.0930)], 60, inward=True); lip = lathe([(.1935, .0880), (.1960, .0935), (.2000, .0962), (.2040, .0950), (.2050, .0915)], 60)
    lip = Soup(lip.P, lip.N * np.sign((lip.N * (lip.P - np.array([0, .080, 0]) * 1)).sum(-1, keepdims=True).mean()), lip.U); sp = []; f = np.linspace(0, 1, 12)
    for k in range(5):
        for sg in (1, -1):
            r = .040 + f * .152; a = math.radians(72 * k) + sg * (.150 + .030 * f ** 2 + .040 * np.exp(-((r - .04) / .030) ** 2)); y = .0600 + .0170 * smooth(.05, 1, f) - .0060 * smooth(.0, .35, f) * smooth(.75, .35, f); w = .0128 - .0020 * smooth(0, .5, f) + .0060 * smooth(.76, 1, f); t = .0110 + .0 * f; sp.append(bar(np.stack([np.sin(a) * r, y, np.cos(a) * r], 1), w, t, .45, 14))
        a = math.radians(72 * k); sp.append(bar(np.array([[math.sin(a) * q, .0560, math.cos(a) * q] for q in np.linspace(.030, .104, 6)]), [.018, .018, .016, .013, .008, .003], .0080, .5, 14))  # web between the two
    hub = lathe([(.0, .0560), (.0270, .0560), (.0270, .0560), (.0290, .0700), (.0330, .0725), (.0560, .0705), (.0660, .0660), (.0700, .0560), (.0700, .0380)], 44); hub = Soup(hub.P, hub.N * np.where((np.hypot(hub.P[..., 0], hub.P[..., 2]).max(1) < .0291) & (hub.P[..., 1].min(1) > .0555) & (hub.P[..., 1].max(1) > .0565), 1, 1)[:, None, None], hub.U); add('rim', cat(barrel, fix(lip), hub, *sp), 'rim_white')
    nut = cat(lathe([(.0, .0840), (.0040, .0840), (.0050, .0820), (.0050, .0790), (.0050, .0790), (.0078, .0790), (.0096, .0770), (.0096, .0680)], 6), lathe([(.0095, .0722), (.0130, .0718), (.0140, .0690)], 16)).move(0, 0, .0445); cap = lathe([(0, .0660), (.0180, .0655), (.0240, .0630), (.0262, .0590), (.0262, .0540)], 28); add('nuts', cat(around(nut, 4, 'y', 45), cap), 'steel')
    # Brake: 300 mm vented disc with a bell, slots and holes, four-piston caliper behind the axle
    dr = .1500; disc = cat(lathe([(.0830, .034), (.0830, .034), (dr - .001, .034), (dr, .033), (dr, .024), (dr, .024), (.0850, .024)], 60), lathe([(.0850, .018), (.0850, .018), (dr, .018), (dr, .018), (dr, .009), (dr - .001, .008), (.0800, .008)], 60), lathe([(.0, .050), (.055, .050), (.070, .0475), (.078, .040), (.0800, .034), (.0800, .008)], 40)); web = around(box(0, .021, .117, .003, .006, .060), 30); add('disc', cat(disc, web), 'steel')
    hole = lathe([(0, .0347), (.0036, .0347)], 8); slot = Soup(*[np.asarray(x) for x in (lambda b: (b.P, b.N, b.U))(box(0, .0338, .117, .0028, .0014, .046))]).rot('y', 0); add('disc_holes', cat(around(cat(hole.move(.100, 0, 0), hole.move(.1180, 0, .018), hole.move(.1340, 0, .040)), 10), around(slot.rot('y', 14), 10)), 'black_plastic')
    cal = []
    for a in np.linspace(-34, 34, 9): cal.append(box(.1300, .0210, 0, .0560 - abs(a) * .0002, .0640, .0300, .0080, 2).rot('y', a + 180))
    for a in (-17, 17): cal += [lathe([(.0, .0585), (.0135, .0585), (.0165, .0560), (.0180, .0500)], 18).move(.124, 0, 0).rot('y', a + 180)]
    for a in (-31, 0, 31): cal.append(lathe([(0, .0580), (.0045, .0580), (.0045, .0520)], 6).move(.150, 0, 0).rot('y', a + 180))
    add('caliper', cat(*cal), 'red'); add('knuckle', cat(box(0, -.045, 0, .085, .070, .170, .020), lathe([(0, .0), (.052, .0), (.052, -.10), (.030, -.12), (0, -.12)], 24)), 'steel')
    # Suspension, origin at the wheel centre, inboard is -y
    top = (-.020, -.175, .455); add('damper', cat(tube([(-.004, -.108, .020), (-.010, -.128, .160)], .030, 16), tube([(-.010, -.128, .160), (-.011, -.131, .178)], .034, 16), tube([(-.010, -.128, .160), top], .0115, 12)), 'steel'); add('spring', spring(-.011, -.131, .150, *top, r=.054, turns=6), 'red')
    add('arms', cat(tube([(0, -.075, -.095), (.045, -.40, -.055)], .0165, 10), tube([(.012, -.090, -.095), (-.235, -.38, -.055)], .0145, 10), tube([(0, -.075, 0), (0, -.44, .015)], .0135, 12), tube([(-.105, -.085, .012), (-.112, -.42, .022)], .0095, 8), lathe([(.0, -.112), (.034, -.118), (.041, -.155), (.033, -.195), (.016, -.215)], 18), box(-.03, -.40, -.055, .30, .05, .035, .010)), 'black_plastic')

def rounded(poly, r, n=7):
    """Outline with rounded corners, one radius per corner."""
    p = np.asarray(poly, float); out = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]; u, v = (a - b) / np.linalg.norm(a - b), (c - b) / np.linalg.norm(c - b); h = math.acos(np.clip(u @ v, -1, 1)) / 2; d = min(r[i] / math.tan(h), .48 * np.linalg.norm(a - b), .48 * np.linalg.norm(c - b)); s, e = b + u * d, b + v * d; t = np.linspace(0, 1, n)[:, None]; out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t ** 2 * e)
    return np.concatenate(out)

def shell(P, thick):
    """Thin closed sheet around a grid of points."""
    a = fix_up(grid(P)); b = a.offset(-thick).flip(); return cat(a, b, wall(a.edges(), along=thick))

def wing():
    """Roof wing: a lip that carries on the roof line, a free blade above it, and side plates that grip the pillars."""
    y = np.linspace(-.505, .505, 41); q = (y / .505) ** 2; m = 22; af = aerofoil(1, .105, .055, m); d = np.roll(af, -1, 0) - np.roll(af, 1, 0); an = np.stack([d[:, 1], -d[:, 0]], 1); an /= np.linalg.norm(an, axis=1, keepdims=True); an *= np.sign((an * (af - af.mean(0))).sum(1).mean())
    def plane(x0, z0, chord, deg, dip): a = math.radians(deg); c, s = math.cos(a), math.sin(a); loop = lambda v: np.vstack([v, v[:1]]); X = loop(af) * chord; N = loop(an); P = np.stack([np.stack([x0 + dip * qq + X[:, 0] * c - X[:, 1] * s, np.full(len(X), yy), z0 - .016 * qq + X[:, 0] * s + X[:, 1] * c], 1) for yy, qq in zip(y, q)]); NN = np.tile(np.stack([N[:, 0] * c - N[:, 1] * s, 0 * N[:, 0], N[:, 0] * s + N[:, 1] * c], 1), (len(y), 1, 1)); return fix(grid(P, NN))
    blade = plane(-1.470, 1.404, .250, -9, .018); C = B.skin(); xs = np.linspace(-1.285, -1.600, 16)
    # Lip: leaves the roof tangentially and ends in a sharp edge
    P = []
    for yy in np.linspace(-.40, .40, 33):
        base = C.top(-1.285, yy)[0][2]; row = []
        for x in xs: f = (x + 1.285) / (-1.600 + 1.285); row.append([x + .055 * (yy / .40) ** 2 * f, yy * (1 + .10 * f), base + .0015 - .034 * f + .020 * f ** 2])
        P.append(row)
    lip = np.array(P).transpose(1, 0, 2); low = lip.copy(); low[..., 2] -= .003 + .022 * np.sin(np.linspace(.35, math.pi, 16))[:, None]; a, b = fix_up(grid(lip)), fix_up(grid(low)).flip(); eg = np.stack([lip[-1], low[-1]], 0); rim = [fix(grid(eg, np.tile([-1., 0, 0], (2, 33, 1))))] + [fix(grid(np.stack([lip[:, k], low[:, k]], 0), np.tile([0, sg, 0.], (2, 16, 1)))) for k, sg in ((0, -1.), (-1, 1.))]
    plate = rounded([(-1.392, 1.222), (-1.560, 1.166), (-1.728, 1.246), (-1.762, 1.428), (-1.482, 1.436)], [.030, .070, .045, .022, .050]); plates = cat(*[extrude(plate, y - .0055, y + .0055, .0025) for y in (.5055, -.5055)])
    stay = [(-1.420, 1.292), (-1.560, 1.292), (-1.610, 1.362), (-1.480, 1.384)]; stays = cat(*[extrude(stay, yy - .005, yy + .005, .002) for yy in (-.18, .18)])
    gur = cat(*[box(-1.7115, 0, 1.3750, .003, 1.0, .018, .001)]); rest_ = plates.N[..., 1].mean(1) * np.sign(plates.P[..., 1].mean(1)) <= .5; on_chart = lambda q, k: Soup(q.P, q.N, B.chart_uv(k, q.P)); add('wing', cat(on_chart(cat(blade, stays), 'blade'), *[on_chart(Soup(plates.P[m], plates.N[m], plates.U[m]), k) for k, m in (('plateL', plates.N[..., 1].mean(1) * (plates.P[..., 1].mean(1) > 0) > .5), ('plateR', plates.N[..., 1].mean(1) * (plates.P[..., 1].mean(1) < 0) < -.5))], Soup(plates.P[rest_], plates.N[rest_], PLAIN2(plates.P[rest_].reshape(-1, 3), 0, 0).reshape(-1, 3, 2)), charted(cat(a, b, *rim))), 'paint'); add('wing_edge', gur, 'black_plastic')

def top_details():
    # Two hot-air outlets in the bonnet, the slats follow its curve
    tray, slat, frame = [], [], []
    for s in (1, -1):
        out = lambda f, g: (1.405 - f * .235, s * (.120 + g * (.245 - .045 * f) + .022 * f)); gx = np.linspace(0, 1, 9); T = np.array([[out(f, g) for g in gx] for f in gx]); tray.append(fix_up(grid(on(T, .0016))))
        ed = [out(f, 0) for f in gx] + [out(1, g) for g in gx[1:]] + [out(f, 1) for f in gx[::-1][1:]] + [out(0, g) for g in gx[::-1][1:-1]]; q = on(np.array(ed)[None], .0030)[0]; frame.append(tube(q, .0042, 6, closed=True))
        for f in np.linspace(.10, .90, 6):
            g = np.linspace(.03, .97, 13); r0 = on(np.array([[out(f, k) for k in g]]), .0030)[0]; r1 = on(np.array([[out(f + .070, k) for k in g]]), .0150)[0]; r2 = on(np.array([[out(f + .155, k) for k in g]]), .0175)[0]; k = np.stack([r0, r1, r2]); t = fix_up(grid(k)); slat += [t, t.offset(-.0016).flip()]
    add('vent_tray', cat(*tray), 'black_plastic'); add('louvres', cat(*slat, *frame), 'black_gloss')
    # Roof hatch: a scoop for the crew's air, open to the front
    xs, ys = np.linspace(-.470, -.165, 22), np.linspace(-.150, .150, 25); X, Y = np.meshgrid(xs, ys, indexing='ij'); base = on(np.stack([X, Y], -1)); h = .050 * smooth(.150, .112, np.abs(Y)) * smooth(-.480, -.215, X); o = base.copy(); o[..., 2] += h - .0008; fr = o[-1]; inn = fr * [1, .945, 1] - [0, 0, .006]; inn[:, 2] = np.maximum(inn[:, 2], base[-1][:, 2] + .003); lip = fix(grid(np.stack([fr, inn], 0), np.tile([1., 0, 0], (2, 25, 1)))); add('roofvent', charted(cat(fix_up(grid(o)), lip)), 'paint')
    t = grid(np.stack([inn, inn + [-.10, 0, -.006]], 0)); add('roofvent_in', cat(t, t.flip(), box(-.262, 0, 1.418, .008, .225, .044)), 'black_plastic')
    # Bonnet and tailgate pins, aerials, wipers and washer jets
    C = B.skin(); pins = []; pin = cat(lathe([(.0, .0060), (.0100, .0055), (.0125, .0030), (.0125, .0010), (.0125, .0010), (.0230, .0022), (.0245, 0)], 24), box(0, .0095, 0, .0300, .0035, .0050, .0015, 1), tube([(.013, .0085, 0), (.019, .0045, .004), (.021, .0035, .012)], .0012, 5)).rot('x', 90)
    for x, y in ((1.735, .375), (.985, .545)):
        for s in (1, -1): p, n = C.top(x, y); pins.append(tilt(pin, n * [1, s, 1]).move(p[0], p[1] * s, p[2]))
    for s in (1, -1): p, n = C.back(.430, .955); pins.append(tilt(pin.rot('z', 0), n * [1, s, 1]).move(p[0], p[1] * s, p[2]))
    add('pins', cat(*pins), 'alu'); wp = []
    for y0, y1 in ((.100, .530), (-.500, -.070)):
        w = lambda y, z: C.front(y, z)[0] * [1, np.sign(y) or 1, 1]; p0 = w(y0, .972) + [.012, 0, 0]; bl = np.array([w(yy, zz) + [.009, 0, .0085] for yy, zz in zip(np.linspace(y0 + .035, y1, 10), np.linspace(.990, 1.006, 10))]); mid = bl[5]; wp += [tube(np.array([p0 + [0, 0, -.004], (p0 + mid) / 2 + [.010, 0, .012], mid + [.004, 0, .007]]), [.0085, .0060, .0042], 8), tube(bl, .0040, 6), lathe([(0, .020), (.009, .018), (.013, .006), (.014, -.010)], 16).rot('x', 90).move(*p0), box(mid[0] + .002, mid[1], mid[2] + .004, .014, .045, .010, .004)]
    for y in (.26, -.26): p, n = C.top(.985, y); wp.append(box(p[0], p[1] * np.sign(y), p[2] + .005, .026, .018, .010, .004))
    p, _ = C.top(-.62, .22); wp += [tube([p + [0, 0, -.004], p + [-.045, .002, .16], p + [-.135, .006, .40]], [.0036, .0024, .0011], 7), lathe([(0, .030), (.010, .027), (.013, .012), (.019, 0)], 18).rot('x', 90).move(*p)]; p, _ = C.top(-.68, -.20); wp += [box(p[0], -.20, p[2] + .010, .085, .055, .020, .009), tube([(p[0] - .16, -.10, p[2] - .002), (p[0] - .175, -.10, p[2] + .075)], [.0045, .0018], 7)]; add('wipers', cat(*wp), 'black_plastic')

def tilt(s, n):
    """Turn a part made along +z so that it stands on a surface with normal n."""
    n = np.asarray(n, float) / np.linalg.norm(n); a = np.cross([0, 1, 0], n); a /= np.linalg.norm(a); b = np.cross(n, a); M = np.stack([a, b, n], 1); return Soup(s.P @ M.T, s.N @ M.T, s.U)

PODS = []                             # middle of each lamp, just in front of its glass
TAILPIPE = (-1.872, -.395, .318)      # middle of the opening
WIPERS = ((.100, .960, .500), (-.500, .960, .500))
def pods():
    """Four removable lamps on the front edge of the bonnet, each on its own bracket."""
    C = B.skin(); body, refl, glass = [], [], []
    for y in (.130, .352):
        x = 1.862 - .30 * (y - .13); z = C.top(1.800, y)[0][2] + .0870; r = .0760; PODS.append((x + .012, y, z))
        body.append(lathe([(0, .1080), (.024, .1060), (.050, .0900), (.070, .0560), (.0800, .0180), (.0820, 0), (.0820, 0), (.0835, -.0040), (.0835, -.0150), (.0800, -.0185), (.0755, -.0160), (.0755, -.0160), (.0745, .0040)], 40).rot('z', 90).move(x, y, z))
        for a in range(4): body.append(box(0, 0, .0835,   .0130, .0100, .0060, .002, 1).rot('x', 45 + 90 * a).move(x + .008, y, z))
        foot = C.top(x - .068, y)[0]; body += [bar([(x - .050, y, z - .055), (x - .060, y, (z + foot[2]) / 2 - .018), (x - .070, y, foot[2] + .004)], [.024, .020, .026], [.010, .008, .008], .5, 14, up=(1, 0, .2)), box(x - .070, y, foot[2] + .004, .070, .062, .008, .003, 1), lathe([(.0, .012), (.006, .012), (.007, .009), (.007, 0)], 6).rot('x', 90).move(x - .092, y + .016, foot[2] + .007), lathe([(.0, .012), (.006, .012), (.007, .009), (.007, 0)], 6).rot('x', 90).move(x - .092, y - .016, foot[2] + .007)]
        refl += [B.bowl(.0745, .052, 40).move(x + .004, y, z), lathe([(.0, .020), (.013, .019), (.016, .012), (.016, -.020)], 24).rot('z', -90).move(x - .022, y, z), B.ring(x + .010, y, z, .0745, .0022, 40)]
        g = lathe([(0, -.0230), (.035, -.0205), (.060, -.0150), (.0752, -.0090)], 40).rot('z', 90).move(x, y, z); glass.append(g)
    add('pod_body', cat(*body).both(), 'black_gloss'); add('pod_reflector', cat(*refl).both(), 'chrome'); add('pod_glass', cat(*glass).both(), 'lens')

def mirrors():
    # Small, low-drag housings: rounded in front, cut flat behind, on two thin stalks
    cx, cy, cz = .475, .905, 1.012; a = np.linspace(0, 2 * math.pi, 41); e = lambda c, k: np.sign(c) * np.abs(c) ** k; f = np.linspace(0, 1, 14); prof = np.sqrt(np.clip(1 - f ** 2.3, 0, 1)); oy, oz = e(np.cos(a), .62) * .098, e(np.sin(a), .62) * .057; lean = lambda P: np.stack([P[..., 0] - (P[..., 1] - cy) * .20 + (P[..., 2] - cz) * .10, P[..., 1], P[..., 2] + (P[..., 1] - cy) * .10], -1)
    P = np.stack([np.stack([np.full(41, cx + .098 * g), cy + oy * (.10 + .90 * p) if p > 0 else np.full(41, cy) + oy * .10, cz - .006 * g + oz * (.10 + .90 * p)], 1) for g, p in zip(f, prof)]); Q = lean(P); h = grid(Q); c = np.array([cx + .03, cy, cz]); s = np.sign(((h.P - c) * h.N).sum(-1).mean()); h = fix(Soup(h.P, h.N * s, h.U)); tip = Q[-1]; m = tip.mean(0); cap = fix(Soup(np.stack([np.tile(m, (40, 1)), tip[:-1], tip[1:]], 1), np.tile([1., 0, 0], (40, 3, 1)), np.zeros((40, 3, 2)))); rim = np.stack([Q[0], lean(np.stack([np.full(41, cx + .004), cy + oy * .93, cz + oz * .90], 1)), lean(np.stack([np.full(41, cx + .016), cy + oy * .91, cz + oz * .88], 1))]); rg = grid(rim); rg = fix(Soup(rg.P, np.where(rg.N[..., :1] > 0, -1, 1) * rg.N, rg.U)); add('mirrors', cat(h, cap, rg).both(), 'paint', PLAIN)
    ge = lean(np.stack([np.full(41, cx + .0090), cy + oy * .925, cz + oz * .895], 1)); m = ge.mean(0); gl = Soup(np.stack([np.tile(m, (40, 1)), ge[:-1], ge[1:]], 1), np.tile([-.975, -.19, .10], (40, 3, 1)), np.zeros((40, 3, 2))); add('mirror_glass', fix(gl).both(), 'mirror')
    C = B.skin(); f0, f1 = C.side(.500, .905)[0], C.side(.560, .880)[0]; add('mirror_arm', cat(bar([f0 + [0, -.006, 0], (.505, .800, .955), (.510, .845, .982)], [.017, .012, .014], [.007, .006, .007], .6, 12, up=(0, 0, 1)), bar([f1 + [0, -.006, 0], (.545, .805, .952), (.532, .850, .978)], [.012, .009, .010], [.006, .005, .006], .6, 12, up=(0, 0, 1))).both(), 'black_plastic')

def trim():
    C = B.skin(); x, z = -.385, .838; p, n = C.side(x, z)
    # Door handle: a flat bar over a dark trough; side repeaters; hinge bolts and arch bolts
    th = np.linspace(0, 2 * math.pi, 33); oval = np.array([C.side(x + .076 * np.sign(math.cos(t)) * abs(math.cos(t)) ** .7, z - .004 + .026 * np.sign(math.sin(t)) * abs(math.sin(t)) ** .8)[0] for t in th]); mid = C.side(x, z - .004)[0]; oc = lambda q: q + n * .0008; dk = fix(Soup(np.stack([np.tile(oc(mid), (32, 1)), oc(oval[:-1]), oc(oval[1:])], 1), np.tile(n, (32, 3, 1)), np.zeros((32, 3, 2)))); add('handle_well', cat(dk, tube(oc(oval[:-1]), .0018, 5, closed=True)).both(), 'black_gloss')
    pts = [C.side(x + q, z + .001)[0] + C.side(x + q, z)[1] * h for q, h in ((-.078, .002), (-.062, .012), (-.02, .017), (.02, .017), (.062, .012), (.078, .002))]; add('handles', bar(curve(pts, 20), .0095, .0050, .6, 12, up=tuple(n)).both(), 'paint', PLAIN)
    rp, rn = C.side(.735, .770); add('repeater', cat(tilt(lathe([(0, .0075), (.012, .0068), (.021, .0035), (.023, 0)], 24).rot('x', 90), rn).move(*rp)).both(), 'lens_orange')
    bolt = lathe([(0, .0038), (.0050, .0038), (.0050, .0038), (.0058, .0010)], 6); cup = lathe([(0, .0013), (.0092, .0013), (.0098, 0)], 12); bl = []
    for i, (cx, cz, R) in enumerate(ARCH):
        for a in np.linspace(-8, 188, 15):
            a = math.radians(a); q = (cx + math.cos(a) * (R + .031), cz + math.sin(a) * (R + .031)); s, m = C.side(*q); bl += [tilt(cat(bolt, cup).rot('x', 90), m).move(*s)]
    for q in np.linspace(-.70, .68, 9): s, m = C.side(q, B.sill(q) - .062); bl.append(tilt(cat(bolt, cup).rot('x', 90), m).move(*s))
    add('bolts', cat(*bl).both(), 'steel')
    # Mud flaps, a little curled by use
    fl = []
    for x0, y0, y1, dz in ((.812, .600, .884, .02), (-1.608, .600, .882, 0)):
        yy, zz = np.meshgrid(np.linspace(y0, y1, 9), np.linspace(.050, .360, 12), indexing='ij'); xx = x0 - .055 * smooth(.36, .05, zz) - .010 * np.sin((yy - y0) / (y1 - y0) * math.pi) - .012 * smooth(.20, .05, zz) * (yy - y0) / (y1 - y0); g = grid(np.stack([xx, yy, zz], -1)); g = fix(Soup(g.P, g.N * np.sign(g.N[..., :1] + 1e-9), g.U)); fl += [g, g.flip().move(-.004), box(x0 + .004, (y0 + y1) / 2, .345, .010, y1 - y0 - .01, .026, .003, 1)]
    add('mudflaps', cat(*fl).both(), 'black_plastic')
    # Tow eyes, number plates, exhaust with a heat shield
    hx = 2.018; hook = tube(curve([(hx - .10, 0, 0), (hx - .02, 0, 0), (hx + .030, 0, 0), (hx + .044, 0, .020), (hx + .030, 0, .040), (hx - .02, 0, .040), (hx - .10, 0, .040)], 30), .0075, 9); add('tow', cat(hook.move(0, .300, .262), hook.scale(-1, 1, 1).move(hx - 1.800, .335, .335)), 'red')
    q = lambda x, sg, y, z, w, h, v0, lean: grid(np.array([[[x + lean, y - sg * w / 2, z - h / 2], [x - lean, y - sg * w / 2, z + h / 2]], [[x + lean, y + sg * w / 2, z - h / 2], [x - lean, y + sg * w / 2, z + h / 2]]]), np.tile([float(sg), 0, .12], (2, 2, 1)), np.array([[[.780, v0], [.780, v0 + .026]], [[.985, v0], [.985, v0 + .026]]]))
    pb = C.back(0, .752)[0][0]; add('plates', cat(fix(q(pb + .010, -1, 0, .752, .46, .100, .022, -.0095)), fix(q(2.0425, 1, 0, .533, .40, .052, .022, 0))), 'paint'); add('plate_back', cat(box(2.0330, 0, .533, .012, .415, .064, .002), box(2.022, .12, .533, .020, .02, .03), box(2.022, -.12, .533, .020, .02, .03)), 'black_plastic')
    _, ex, ez = TAILPIPE
    pipe = lathe([(.0420, .190), (.0420, .0), (.0436, -.0035), (.0474, -.0035), (.0490, 0), (.0490, .0), (.0476, .012), (.0476, .200)], 40); inner_ = np.hypot(pipe.P[..., 0], pipe.P[..., 2]).max(1) < .0421; pipe = fix(Soup(pipe.P, np.where(inner_[:, None, None], -1, 1) * np.abs(1) * np.stack([pipe.P[..., 0], 0 * pipe.P[..., 0], pipe.P[..., 2]], -1) / np.hypot(pipe.P[..., 0], pipe.P[..., 2])[..., None] * (np.abs(pipe.N[..., 1:2]) < .5) + pipe.N * (np.abs(pipe.N[..., 1:2]) >= .5), pipe.U)).rot('z', -90).scale(1, 1, 1)
    add('exhaust', cat(pipe.move(-1.868, ex, ez), tube(curve([(-1.70, ex, ez), (-1.62, ex, ez - .012), (-1.52, ex + .05, ez - .045), (-1.38, ex + .13, ez - .06)], 14), .040, 16), box(-1.60, ex - .010, ez - .030, .16, .15, .11, .045, 4)), 'steel'); add('exhaust_in', lathe([(0, 0), (.0419, 0)], 30).rot('z', 90).move(-1.735, ex, ez), 'black_plastic')

def under():
    # Guard, floor and wheel boxes: nothing is hollow when the car is on its side
    guard = extrude([(1.915, .208), (1.80, .176), (1.02, .166), (1.02, .178), (1.79, .190), (1.91, .220)], -.40, .40, .002); add('guard', cat(guard, *[box(1.42, y, .1615, .70, .020, .008, .003) for y in (-.26, -.09, .09, .26)]), 'alu')
    strakes = [extrude([(-1.60, .205), (-1.800, .235), (-1.812, .345), (-1.60, .330)], y - .0035, y + .0035, 0) for y in (-.235, -.08, .08, .235, .39, -.55)]
    add('floor', cat(box(0, 0, .213, 1.62, 1.46, .05), box(1.2225, 0, .37, .84, .66, .34), box(-1.2225, 0, .38, .80, .72, .34), box(1.71, 0, .31, .40, 1.10, .16), box(-1.66, 0, .33, .28, 1.02, .16), box(0, 0, .30, 1.62, 1.44, .14), *strakes), 'black_plastic')
    # Lip under the nose, following the bumper
    u = np.linspace(0, 6.1, 44); P, N = S.skin(u, np.full(44, 1.55)); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); z = .214 + .010 * smooth(1.9, 1.6, P[:, 0]); o = smooth(6.1, 5.2, u) * .016 + .004; prof = [(-.030, .006), (0, .007), (1, .004), (1.1, 0), (1, -.004), (-.030, -.006)]; G = np.stack([np.stack([P[:, 0] + N[:, 0] * (o * max(k, 0) + min(k, 0)), P[:, 1] + N[:, 1] * (o * max(k, 0) + min(k, 0)), z + h], 1) for k, h in prof], 1); g = grid(G); c = (P + N * .0)[:, None]; s = np.sign((g.N[..., 0] * 1).mean()); add('splitter', fix(Soup(g.P, g.N * (s if s else 1), g.U)).both(), 'black_plastic')

def build(): wheel(); wing(); top_details(); pods(); mirrors(); trim(); under(); place()

HUB = ('tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms')
def place(steer=0., bump=0.):
    """Studio only: copies of the wheel assembly at all four corners. The game does this at run time."""
    import bpy
    from mathutils import Matrix
    for name in HUB:
        for x in (WB, -WB):
            for s in (1, -1):
                o = OBJ[name].copy(); o.name = 'preview_' + name; bpy.context.scene.collection.objects.link(o); M = Matrix.Translation((s * TF / 2, -x, RW + bump)) @ Matrix.Rotation(steer if x > 0 else 0, 4, 'Z'); o.matrix_world = M if s > 0 else M @ (Matrix.Rotation(math.pi, 4, 'Z') if name in HUB[:5] else Matrix.Scale(-1, 4, (1, 0, 0)))
        OBJ[name].hide_render = True
