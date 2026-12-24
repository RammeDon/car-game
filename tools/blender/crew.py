"""Driver and co-driver for all cars: helmets with peak, visor, padding, intercom and a head inside, neck supports with their tethers,
sewn overalls (crew_cloth.npz, made by crew_cloth.py), belts that lie on them, gloves, boots, pace notes. Two steps for a car:

    import carlib, crew, crewstyle
    crew.build(carlib.add, seat=.37, move=(DX, 0, DZ), atlas=crewstyle.ATLAS['17'], shell=shell)   # interior script
    crew.paint(im, crewstyle.ATLAS['17'], **crewstyle.CREW['17'])                                  # livery script, on the finished RGBA picture

seat: middle of the seats, left and right of the car. move: how far the seats stand from where number 17 has them. shell: the driver's seat
shell (car_interior.seat) at its place in the car; the overalls are pressed into it. atlas: free places in the livery in pixels, x, y, w, h:
{'L': driver's helmet, 'R': co-driver's helmet, both about 1080 x 380, 'tagL', 'tagR': badges 440 x 90, 'page': pace notes 250 x 170}.
The driver's arms are not in here, the game moves them (car_interior.arms). Everything of a head ends in L or R and starts with helmet,
visor or head. Alpha in the painted places: 255 lacquer, 64 dull (cloth, skin, paper).
Seat axes: X forward, Y left from the middle of the seat, Z up from the road, as in number 17."""
import math, os
import numpy as np
from scipy.interpolate import CubicSpline
from carlib import *
from thin import reduce, simplify
W = 4096.
A = lambda *q: np.array(q, float)
HEAD = A(-.252, 0, 1.140)                                     # middle of the helmet; the driver looks slightly down the road
TILT = {'L': (-3., 0., 0.), 'R': (13., -5., 0.)}              # nod, turn, lean in degrees
SCALE = 1.0

# ---- The shell: rings round the head from the lower edge to the crown. u = angle from the front, positive to the left, v = 0..1 up the side ----
FRONT = [(.128, -.129), (.160, -.119), (.177, -.092), (.178, -.060), (.170, -.026), (.161, .010), (.150, .045), (.131, .080), (.100, .109), (.055, .129), (-.022, .1370)]
SIDE = [(.098, -.119, .006), (.114, -.103, .006), (.1245, -.076, .003), (.1295, -.045, .000), (.1315, -.012, -.004), (.1310, .021, -.008), (.1275, .053, -.012), (.1165, .084, -.017), (.093, .110, -.020), (.056, .1290, -.022), (0, .1370, -.022)]   # y, z, x
REAR = [(-.112, -.113), (-.134, -.098), (-.151, -.070), (-.163, -.038), (-.170, -.004), (-.172, .030), (-.168, .063), (-.153, .093), (-.125, .117), (-.080, .132), (-.022, .1370)]
_l = np.r_[0, np.cumsum([math.hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(SIDE[1:], SIDE[:-1])])]; _l /= _l[-1]
_F, _S, _R = (CubicSpline(_l, np.array(q), bc_type=('natural', 'natural')) for q in (FRONT, SIDE, REAR))
def base(u, v):
    F, S, R = _F(v), _S(v), _R(v); c, s = np.cos(u), np.sin(u); front = c >= 0; e = np.where(front, 1.06 - .10 * smooth(.1, .5, v), 1.0); C = np.abs(c) ** e; Sn = np.sign(s) * np.abs(s) ** np.where(front, .98, .94)
    x = np.where(front, S[..., 2] + (F[..., 0] - S[..., 2]) * C, S[..., 2] + (R[..., 0] - S[..., 2]) * C); z = S[..., 1] + (np.where(front, F[..., 1], R[..., 1]) - S[..., 1]) * c * c; return np.stack([x, S[..., 0] * Sn, z], -1)
def bumps(u, v, p):
    """What stands out from the plain shell, in metres."""
    a = np.abs(u); x, y, z = p[..., 0], np.abs(p[..., 1]), p[..., 2]; d = 0 * x
    # Two rails over the crown that run into a small spoiler with a sharp lower edge
    d += .0036 * smooth(.058, .046, y) * smooth(.082, .050, x) * smooth(.085, .105, z + .25 * np.maximum(0, -x - .06)); edge = .060 + .16 * np.maximum(0, y - .045); back = smooth(1.75, 2.35, a); d += back * (.0165 * smooth(.130, edge + .004, z) * smooth(edge - .015, edge + .003, z)) * smooth(.112, .072, y)
    # Lower jaw drawn as a panel of its own, ear cup, chin with a raised rim
    line = -.050 + .30 * np.maximum(0, .10 - x) * smooth(.12, .03, x) * .35; d += .0036 * smooth(line + .006, line - .006, z) * smooth(-.112, -.104, z + .06 * (x < 0)) * smooth(-.075, -.055, x)
    d += .0070 * smooth(.050, .036, np.hypot(x + .022, (z + .044) * 1.05)); d += .0045 * smooth(.030, .024, np.maximum(np.abs(p[..., 1]) * .80, np.abs(z + .092) * 1.5)) * (x > .1); return d
def shell(u, v, out=0.):
    """Points and normals of the finished shell, moved outwards."""
    def f(u, v):
        e = 2e-3; p = base(u, v); n = np.cross(base(u + e, v) - base(u - e, v), base(u, v + e) - base(u, v - e)); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12; top = v > .985; n[top] = np.where(top[..., None], [0, 0, 1.], n)[top]; return p + n * bumps(u, v, p)[..., None], n
    v = np.clip(v, .0, 1.); e = 2e-3; P, n0 = f(u, v); N = np.cross(f(u + e, v)[0] - f(u - e, v)[0], f(u, np.minimum(v + e, .998))[0] - f(u, np.maximum(v - e, 0) - e * (v >= .996))[0]); l = np.linalg.norm(N, axis=-1, keepdims=True); N = np.where(l > 1e-9, N / (l + 1e-12), n0); N = np.where((N * n0).sum(-1, keepdims=True) < 0, -N, N); N = np.where((v > .985)[..., None], [0, 0, 1.], N); return P + N * out, N
_V = np.linspace(0, .97, 400)
def at(u, z, out=0.):
    """Point of the shell at angle u and height z on the way from the lower edge to the crown."""
    u, z = np.broadcast_arrays(np.asarray(u, float), np.asarray(z, float)); lo, hi = np.zeros(u.shape), np.full(u.shape, .97)
    for _ in range(22): m = (lo + hi) / 2; k = base(u, m)[..., 2] < z; lo, hi = np.where(k, m, lo), np.where(k, hi, m)
    P, N = shell(u, lo, out); return P, N, lo

# ---- Openings, drawn on the shell rolled flat: s = angle * 15 cm, z = height ----
R0 = .150
PORT = [(-.180, -.034), (0, -.036), (.090, -.035), (.150, -.026), (.176, -.004), (.170, .030), (.140, .046), (.085, .0515), (0, .053), (-.180, .053)]
VISOR = [(-.180, -.049), (0, -.0505), (.085, -.050), (.150, -.040), (.200, -.012), (.236, -.002), (.258, .010), (.258, .032), (.236, .043), (.205, .046), (.160, .058), (.090, .0655), (0, .067), (-.180, .067)]
sz = lambda p, u: np.stack([np.abs(u[:, 0]) * R0, p[:, 2]], 1)
f_port = lambda p, u: poly_sdf(sz(p, u), PORT, .013); f_visor = lambda p, u: poly_sdf(sz(p, u), VISOR, .012)
def near(e, f, tol=2e-4): P, N, U = e; k = (np.abs(f(P[:, 0], U[:, 0])) < tol) & (np.abs(f(P[:, 1], U[:, 1])) < tol); return P[k], N[k], U[k]
def line(f, grow=0., n=60, u0=0.):
    """Outline of an opening on the left half as (u, z), found from the inside outwards."""
    c = A(.055, .006); th = np.linspace(-math.pi / 2, math.pi / 2, n); lo, hi = np.zeros(n), np.full(n, .3)
    for _ in range(30): m = (lo + hi) / 2; q = c + np.stack([np.cos(th) * m, np.sin(th) * m], 1); k = f(np.c_[0 * th, 0 * th, q[:, 1]], np.c_[q[:, 0] / R0, 0 * th]) < grow; lo, hi = np.where(k, m, lo), np.where(k, hi, m)
    q = c + np.stack([np.cos(th) * lo, np.sin(th) * lo], 1); s = np.linspace(0, c[0], 14)[:-1]; return np.concatenate([np.c_[s, np.interp(s, [0, c[0]], [q[0, 1]] * 2)], q, np.c_[s[::-1], np.interp(s[::-1], [0, c[0]], [q[-1, 1]] * 2)]]) / [R0, 1]
def thin_line(q, step=.0011, longest=.022):
    """Leave out points where the line is straight."""
    keep = [0]; p = q * [R0, 1]
    for i in range(1, len(q) - 1):
        a, b = p[keep[-1]], p[i + 1]; d = b - a; m = p[keep[-1] + 1:i + 1] - a; h = np.abs(m[:, 0] * d[1] - m[:, 1] * d[0]) / (np.hypot(*d) + 1e-9)
        if h.max() > step * .5 or np.hypot(*d) > longest: keep.append(i)
    return q[keep + [len(q) - 1]]
def halves(s):
    """The left half and its mirror image; the angle in the uv changes its sign."""
    m = s.mirror(); return s + Soup(m.P, m.N, m.U * [-1, 1])
def inside(s, c=(0, 0, 0)): k = np.sign(((np.array(c) - s.P) * s.N).sum(-1).mean()); return fix(Soup(s.P, s.N * k, s.U))
def outside(s, c=(0, 0, 0)): k = np.sign(((s.P - np.array(c)) * s.N).sum(-1).mean()); return fix(Soup(s.P, s.N * k, s.U))

def helmet():
    """All parts of one helmet round its own middle, looking along +x: {name: (soup, material)}. Painted parts carry (angle, height) as uv."""
    nu, nv = 121, 86; u = np.linspace(0, math.pi, nu); v = np.unique(np.r_[np.linspace(0, .985, nv), 1.]); UU, VV = np.meshgrid(u, v, indexing='ij'); P, N = shell(UU, VV); P[0, :, 1] = P[-1, :, 1] = 0; N[0, :, 1] = N[-1, :, 1] = 0; raw = fix(grid(P, N, np.stack([UU, VV], -1))); full = raw; dark, paint, chrome, trim, pad, metal = [], [], [], [], [], []
    for d in (-.004, .004): a, b = raw.split(lambda p, u: f_port(p, u) + d); raw = a + b
    hole, raw = raw.split(f_port); s = simplify(reduce(raw, 4200), 14, .0008, longest=.07, light=7)
    paint.append(halves(s)); out = {'paint': paint}
    # Vents: dark inserts with a rim, slats across the one before the mouth
    def slot(u0, v0, du, dv, out=.0010, lift=0.):
        q = np.linspace(-1, 1, 7); r = np.linspace(-1, 1, 3); Q, R = np.meshgrid(q, r, indexing='ij'); k = np.clip(1 - np.abs(Q) ** 7, 0, 1) ** .5; uu, vv = u0 + du * Q, v0 + dv * R * k; P, N = shell(uu, vv, out); P = P + N * (lift * (1 - R ** 2) * k)[..., None]; rim_ = np.concatenate([P[:, 0], P[:, -1][::-1]]); return outside(grid(P, N)), tube(rim_, .0015, 4, closed=True)
    vz = lambda z: float(at(0., z)[2]); m, r = slot(0, (vz(-.099) + vz(-.079)) / 2, .185, (vz(-.079) - vz(-.099)) / 2); dark.append(m); trim.append(r)
    for z in (-.0935, -.0845): trim.append(tube(at(np.linspace(-.165, .165, 9), z, .0020)[0], .0016, 5))
    for s_ in (1, -1):
        for u0, v0, du, dv in ((s_ * .37, .845, .055, .030), (s_ * (math.pi - .30), .405, .150, .016)): m, r = slot(u0, v0, du, dv, .0016); dark.append(m)
    # Rubber round the port, foam and cheek pads behind it
    L = thin_line(line(f_port)); P, N, _ = at(L[:, 0], L[:, 1], .0008); q = np.concatenate([P, (P * [1, -1, 1])[::-1][1:-1]]); trim.append(tube(q, .0040, 4, closed=True)); c = A(.120, 0, .004); toC = lambda p: (c - p) * [0, 1, 1]
    rows = [P - N * .001] ; T = toC(P); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    for a, b in ((.013, .000), (.0155, .0075), (.021, .0120), (.030, .0135), (.045, .0110), (.075, .000)): rows.append(P - N * a * [1, .55, 1] + T * b)
    g = grid(np.stack(rows, 1)); g = inside(g, (.10, 0, .004)); hard, soft = g.split(lambda p, u: u[:, 1] - 1.02 / 6); dark.append(hard.both()); pad.append(soft.both())
    # Visor with a turned edge, pivots, tab; a printed strip along its top
    vis, _ = full.split(f_visor); vis = reduce(vis, 230); vs = vis.offset(.0042); vis = cat(vs, wall(near(vs.edges(), f_visor, .0040), along=.0030)); out['visor'] = [Soup(vis.P, vis.N, vis.U * 0).both()]
    st = reduce(full.split(lambda p, u: np.maximum(f_visor(p, u) + .0015, .0455 - .25 * np.maximum(0, np.abs(u[:, 0]) * R0 - .10) - p[:, 2] + 9 * (np.abs(u[:, 0]) * R0 > .165)))[0], 70); paint.append(halves(st.offset(.0047)))
    for s_ in (1, -1):
        p, n, _ = at(np.array([s_ * .236 / R0]), .021, .0036); disc = lathe([(0, .0080), (.0125, .0080), (.0160, .0066), (.0178, .0030), (.0178, -.004)], 14); trim.append(onto(disc, p[0], n[0])); metal.append(onto(lathe([(.0, .0094), (.0035, .0094), (.0060, .0090), (.0066, .0078)], 6), p[0], n[0]))
    p, n, _ = at(np.array([.42]), -.044, .0050); trim.append(onto(box(0, .002, 0, .024, .004, .009, .0018, 1), p[0], n[0]))
    # Peak: a strap on the brow with three screws, then the brim
    a = np.linspace(-1.04, 1.04, 25); z1 = .0745 - .004 * np.abs(a) ** 2.5; z0 = z1 + .0135 * np.clip(1 - (np.abs(a) / 1.05) ** 8, 0, 1) ** .5 + .0010; I0, n0, v0 = at(a, z0, .0036); I1, n1, v1 = at(a, z1, .0044); k = np.clip(1 - (np.abs(a) / 1.06) ** 3.2, 0, 1) ** .62; d = np.stack([np.ones(25), .34 * np.sin(a), -.13 - .10 * (a / 1.04) ** 2], 1); d /= np.linalg.norm(d, axis=1, keepdims=True); L = .053 * k + .002; rows, V = [I0 - n0 * .003, I0, I1], [v0, v0, v1]
    for f in (.10, .28, .52, .78, 1.0): rows.append(I1 + d * (L * f)[:, None] + [0, 0, 1] * (.0055 * math.sin(math.pi * min(1, f)) * np.cos(a * 1.3))[:, None] - [0, 0, .0045 * f * f]); V.append(v1 - .020 * f)
    top = np.stack(rows, 1); uvw = np.stack([np.repeat(a[:, None], len(rows), 1), np.stack(V, 1)], -1); g = grid(top, None, uvw); g = fix(Soup(g.P, g.N * np.sign(g.N[..., 2:3].mean()), g.U)); paint.append(g); low = top[:, 2:].copy(); low[..., 2] -= .0030; low[:, 0] = at(a, z1 - .004, .0005)[0]; b = grid(low); b = fix(Soup(b.P, b.N * np.sign(-b.N[..., 2:3].mean()), b.U)); dark.append(b)
    rim_ = np.concatenate([top[:1, :0:-1][0][::-1], top[1:-1, -1], top[-1:, 1:][0][::-1]]); trim.append(tube(rim_, .0021, 4))
    for q in (0, .80, -.80): p, n, _ = at(np.array([q]), float(np.interp(abs(q), np.abs(a[12:]), (z0 + z1)[12:] / 2)) + .001, .0040); metal.append(onto(lathe([(0, .0020), (.0030, .0019), (.0048, .0008), (.0050, -.001)], 10), p[0], n[0]))
    # Inside of the shell, so that nobody looks through a gap beside the head
    for a, b in ((np.linspace(1.12, 2 * math.pi - 1.12, 17), np.linspace(.03, .97, 7)), (np.linspace(-1.12, 1.12, 9), np.linspace(float(at(0., .060)[2]), .97, 4))): UU, VV = np.meshgrid(a, b, indexing='ij'); dark.append(inside(grid(base(UU, VV) * .955)))
    # Lower edge: rubber bead, neck roll closing the shell from below
    b = np.linspace(-math.pi, math.pi, 37); P, N = shell(b, 0 * b); trim.append(tube(P[:-1] + [0, 0, -.001], .0048, 4, closed=True)); inn = lambda f, z: np.stack([P[:, 0] * f + .004, P[:, 1] * f, P[:, 2] + z], 1); roll = grid(np.stack([P + [0, 0, -.002], inn(.93, -.007), inn(.82, -.009), inn(.72, -.002), inn(.66, .014), inn(.62, .040)], 1)); pad.append(fix(Soup(roll.P, roll.N * np.sign(-roll.N[..., 2:3].mean()), roll.U)))
    # Intercom: ear cup with a cable, a microphone on a stalk before the mouth
    for s_ in (1, -1):
        p, n, _ = at(np.array([s_ * (math.pi / 2 + .15)]), -.044, .0005); trim.append(onto(cat(lathe([(0, .0050), (.0060, .0050), (.0070, .0036), (.0070, .0036), (.0215, .0030), (.0250, .0008), (.0250, -.004)], 16)), p[0], n[0])); metal.append(onto(lathe([(.0148, .0032), (.0152, .0040), (.0164, .0040), (.0168, .0030)], 16), p[0], n[0]))
    trim.append(tube(curve([(-.030, .139, -.052), (-.036, .152, -.068), (-.050, .150, -.110), (-.075, .125, -.150), (-.095, .095, -.185)], 20), .0030, 5)); trim.append(tube(curve([(.030, -.092, -.040), (.085, -.078, -.052), (.122, -.045, -.047), (.128, -.018, -.040)], 14), .0024, 5)); foam = ball_(.126, -.004, -.040, .0125, 1.25, 9, 6); dark.append(foam)
    # Anchors for the tethers, strap with its double ring under the chin
    for s_ in (1, -1): p, n, _ = at(np.array([s_ * 2.02]), -.070, .0030); metal.append(onto(cat(lathe([(0, .0060), (.0050, .0058), (.0072, .0030), (.0074, -.004)], 10)), p[0], n[0]))
    st = np.array([[-.004, .100, -.100], [.022, .070, -.150], [.032, .030, -.168], [.034, 0, -.171], [.032, -.030, -.168], [.022, -.070, -.150], [-.004, -.100, -.100]]); out['strap'] = [flat_band(curve(st, 26), np.tile([1., 0, .15], (len(curve(st, 26)), 1)), .010, .0012)]
    metal += [tube([(.030 + math.cos(q) * .012, .028 + k, -.1695 + math.sin(q) * .009) for q in np.linspace(0, 2 * math.pi, 13)[:-1]], .0015, 4, closed=True) for k in (0, .005)]
    out.update(dark=dark, trim=trim, pad=pad, metal=metal); return {k: cat(*v) for k, v in out.items()}
EYES = [(-.060, .004), (-.050, .024), (-.022, .031), (0, .031), (.022, .031), (.050, .024), (.060, .004), (.048, -.013), (.020, -.021), (0, -.020), (-.020, -.021), (-.048, -.013)]
def face(p):
    """Depth of a face over (y, z): brow, eye sockets, nose, cheeks."""
    y, z = np.abs(p[..., 0]), p[..., 1]; x = .116 * np.sqrt(np.clip(1 - (y / .082) ** 2 * .92 - ((z + .004) / .125) ** 2 * .8, .02, 1)); g = lambda a, b, r, s: np.exp(-((y - a) / r) ** 2 - ((z - b) / s) ** 2)
    return x + .0060 * g(.026, .025, .026, .010) - .0125 * g(.032, .006, .0165, .013) + .0085 * np.sqrt(np.clip(1 - ((y - .032) / .0135) ** 2 - ((z - .006) / .0115) ** 2, 0, 1)) + .024 * np.exp(-(y / (.0085 + .10 * np.clip(.012 - z, 0, .04))) ** 2) * smooth(.022, -.014, z) * smooth(-.034, -.020, z) + .004 * g(.045, -.022, .020, .014) + .003 * g(0, .012, .012, .02)
def head():
    """Head under a balaclava: cloth with one opening, face and eyes in it."""
    y, z = np.meshgrid(np.linspace(-.0755, .0755, 61), np.linspace(-.078, .082, 65), indexing='ij'); f = lambda q: np.stack([face(q), q[..., 0], q[..., 1]], -1); P = f(np.stack([y, z], -1)); g = grid(P); g = outside(g, (-.1, 0, 0)); eye = lambda p, u: poly_sdf(p[:, 1:], EYES, .007); inn, cloth = g.split(eye); e = near(cloth.edges(), eye); cloth = reduce(cloth.offset(.0024), 340); hem = tube(np.array([(lambda q: np.r_[face(q) + .0020, q])(np.array(k)) for k in dense(EYES, 30)]), .0021, 5, closed=True)
    skin = reduce(inn, 420)
    back = []; a = np.linspace(-math.pi / 2, math.pi / 2, 13); b = np.linspace(-.9, 1.25, 11); AA, BB = np.meshgrid(a, b, indexing='ij'); q = np.stack([-.095 * np.cos(AA) * np.cos(BB), .0800 * np.sin(AA) * np.cos(BB) ** .7, -.004 + .115 * np.sin(BB)], -1); back = outside(grid(q))
    return cat(cloth, back, hem), skin
def dense(poly, n): q = np.vstack([poly, poly[:1]]); l = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; t = np.linspace(0, l[-1], n + 1)[:-1]; return np.stack([np.interp(t, l, q[:, 0]), np.interp(t, l, q[:, 1])], 1)

def onto(s, p, n):
    """Part made along +y put onto a surface with normal n."""
    n = np.asarray(n, float) / np.linalg.norm(n); a = np.cross(n, [0, 0, 1.]); a /= np.linalg.norm(a) + 1e-12; M = np.stack([a, n, np.cross(a, n)], 1); return Soup(s.P @ M.T + p, s.N @ M.T, s.U)
def ball_(x, y, z, r, sy=1., n=14, m=8):
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, n + 1), np.linspace(-math.pi / 2, math.pi / 2, m + 1), indexing='ij'); q = np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], -1); return fix(grid(q * r * [1, sy, 1], q)).move(x, y, z)
def flat_band(c, w, half, t, tol=.0006):
    """Webbing along a curve: w = direction across at every point."""
    T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); w = w - T * (w * T).sum(1, keepdims=True); w /= np.linalg.norm(w, axis=1, keepdims=True); n = np.cross(T, w); keep = [0]
    for i in range(1, len(c) - 1): # points where it runs straight are left out
        a, b = c[keep[-1]], c[i + 1]; d = (b - a) / np.linalg.norm(b - a); m = c[keep[-1] + 1:i + 1] - a; keep += [i] if np.linalg.norm(np.cross(m, d), axis=1).max() > tol or n[keep[-1]] @ n[i + 1] < .97 else []
    keep.append(len(c) - 1); c, w, n = c[keep], w[keep], n[keep]; q = [c - w * half - n * t, c + w * half - n * t, c + w * half + n * t, c - w * half + n * t]; k = [-n, w, n, -w]; return cat(*[fix(grid(np.stack([q[i], q[(i + 1) % 4]], 1), np.stack([k[i], k[i]], 1))) for i in range(4)])

# ---- The body: overalls from the cloth simulation, everything else is laid onto them ----
import crew_cloth as CC
class Skin:
    """Finds places on a surface; outward says from where to look."""
    def __init__(s, *soups):
        from mathutils.bvhtree import BVHTree
        P = np.concatenate([q.P.reshape(-1, 3) for q in soups]); s.t = BVHTree.FromPolygons(P.tolist(), np.arange(len(P)).reshape(-1, 3).tolist())
    def __call__(s, p, d, back=.16):
        """Outermost point along direction d near p, and how far it lies in front of p."""
        from mathutils import Vector
        p, d = np.asarray(p, float), np.asarray(d, float); d = d / np.linalg.norm(d); h = s.t.ray_cast(Vector(p + d * back), Vector(-d), back * 2); return (p, 0.) if h[0] is None else (np.array(h[0]), back - h[3])
FOLDS = 1.55     # how deep the creases are, 1 = as sewn
def creases(P, N, who):
    """Folds where belts and seat pull at the cloth: across the belly, from the armpits to the belts, along the belts, over the hips."""
    r = np.random.default_rng(21 + who); L = []
    for s in (1, -1):
        for k in range(6): z = .905 - .024 * k + r.uniform(-.006, .006); L.append((A(-.17, s * (.160 + r.uniform(-.01, .01)), z), A(-.13, s * (.100 + r.uniform(-.02, .01)), z - r.uniform(.045, .085)), r.uniform(.0070, .0105), r.uniform(.0035, .0060)))
        for y in (.054, .122): L.append((A(-.17, s * y, .930), A(-.09, s * (y - .040), .640), .0100, -.0038))
        for k in range(6): a = r.uniform(-.2, .5); x = -.045 + .040 * k; L.append((A(x, s * r.uniform(.045, .07), .62), A(x + .03 * a, s * r.uniform(.15, .175), .52 + .02 * k), r.uniform(.0080, .0120), r.uniform(.0030, .0052) * (1 - k / 9)))
    for k in range(8): z = .800 - .030 * k + r.uniform(-.006, .006); a, b = r.uniform(-.15, -.04), r.uniform(.04, .15); L.append((A(-.11, a, z + r.uniform(-.014, .014)), A(-.11, b, z + r.uniform(-.014, .014)), r.uniform(.0080, .0125), r.uniform(.0030, .0055)))
    H = np.zeros(len(P)); arm = np.ones(len(P))
    for e, w, s in (zip(CC.ELBOW, CC.WRIST, (1, -1)) if who else ()): S = CC.SHOULDER * [1, s, 1]; arm = np.minimum(arm, smooth(.078, .110, np.minimum(capsule_sdf(P, S + (e - S) * .25, e), capsule_sdf(P, e, w))))
    for a, b, w, h in L: # distance is taken across the line, seen along the surface normal
        d = b - a; l = np.linalg.norm(d); d = d / l; q = P - a; t = q @ d; u = np.cross(N, d); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; x = (q * u).sum(1) + .012 * np.sin(t / l * 2.6 + w * 900) * .5; far = np.abs((q * N).sum(1)) < .09; e = smooth(-.02, .025, t) * smooth(l + .02, l - .025, t); H += far * e * h * (np.exp(-(x / w) ** 2) - .62 * np.exp(-((x - 1.7 * w) / w) ** 2) - .25 * np.exp(-((x + 1.9 * w) / w) ** 2))
    return P + N * (H * arm * (N[:, 0] > -.2) * smooth(.45, .52, P[:, 2]))[:, None]
def overalls(shell=None):
    """The two suits, thinned so that the folds stay. The seat shell (in seat axes, one for both) presses them flat where they touch it."""
    z = np.load(CC.FILE); out = []
    for k, target in ((0, 4700), (1, 7000)):
        P, F = z[f'P{k}'].astype(float), z[f'F{k}']; T = np.concatenate([F[:, :3], F[:, [0, 2, 3]]])
        c = np.zeros(len(P)); ring = [(0, 1), (1, 2), (2, 3), (3, 0)]; [np.add.at(c, F[:, a], 2) for a in range(4)]
        def relax(Q, w):
            S = np.zeros_like(Q)
            for a, b in ring: np.add.at(S, F[:, a], Q[F[:, b]]); np.add.at(S, F[:, b], Q[F[:, a]])
            return Q + w * (S / np.maximum(c, 1)[:, None] - Q)
        for w in (.5, -.53, .5, -.53): P = relax(P, w)     # smooths the finest lumps, keeps the folds
        soft = P
        for _ in range(26): soft = relax(soft, .5)
        P = soft + (P - soft) * FOLDS
        P = creases(P, CC.shade(P, F), k)
        # Sleeves and legs are gathered at their ends, gloves and boots go over or under them
        for a, b, most in [(CC.KNEE * [1, q, 1], CC.ANKLE * [1, q, 1], .054) for q in (1, -1)] + ([(e, w, .0385) for e, w in zip(CC.ELBOW, CC.WRIST)] if k else []):
            v = (b - a) / np.linalg.norm(b - a); l = (P - b) @ v; r = P - b - l[:, None] * v; d = np.linalg.norm(r, axis=1); lim = most + .55 * np.maximum(0, -l - .055); on = (d > lim) & (d < .13) & (l > -.13) & (l < .05); P[on] -= (r * (1 - lim / np.maximum(d, 1e-9))[:, None])[on]
        gone = (P[:, 2] > 1.006) & (np.hypot(P[:, 0] + .295, P[:, 1]) < .13)     # the collar is a part of its own
        if shell is not None:
            from mathutils import Vector
            t = Skin(shell).t; core = np.stack([np.interp(P[:, 2], [.40, .60, .95], [-.12, -.20, -.27]), 0 * P[:, 0], np.maximum(P[:, 2], .46)], 1); d = P - core; L = np.linalg.norm(d, axis=1); d /= L[:, None] + 1e-9
            for i in np.flatnonzero((P[:, 0] < .22) & (np.abs(P[:, 1]) < .28) & (P[:, 2] < 1.1)):
                h = t.ray_cast(Vector(core[i]), Vector(d[i]), L[i] + .004)
                if h[0] is not None: P[i] = np.array(h[0]) - d[i] * .004; gone[i] = True
        N = CC.shade(P, F); T = T[~gone[T].all(1)]; out.append(reduce(Soup(P[T], N[T], np.zeros((len(T), 3, 2))), target))
    return out
def drape(skin, line, out, half, lift=.0035, n=30, taut=.9, across=None, thick=.0011):
    """Webbing pulled over a surface: line = points on the way, out = directions away from the body at those points."""
    c = curve(line, n); t = np.linspace(0, 1, len(c)); o = curve(out, n); o /= np.linalg.norm(o, axis=1, keepdims=True); T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); w = np.cross(o, T) if across is None else np.tile(across, (len(c), 1)); w /= np.linalg.norm(w, axis=1, keepdims=True); H = np.array([[skin(p + q * k, d)[1] for k in (-half, -half * .5, 0, half * .5, half)] for p, d, q in zip(c, o, w)]); h = np.maximum(H[:, 1:4].max(1), H.mean(1)); free = np.array([0] * len(c))
    for _ in range(200): h[1:-1] = np.maximum(h[1:-1], taut * (h[:-2] + h[2:]) / 2 + (1 - taut) * h[1:-1])   # a tight strap spans hollows
    h = np.convolve(np.r_[h[:1], h, h[-1:]], [.25, .5, .25], 'valid'); q = c + o * (h + lift)[:, None]; return flat_band(q, w, half, thick), q, w, o
def swept(c, w, half, t, n=12, e=.55):
    """Bar with a rounded flat section along a path; half width and half thickness may change on the way."""
    T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); w = w - T * (w * T).sum(1, keepdims=True); w /= np.linalg.norm(w, axis=1, keepdims=True); m = np.cross(T, w); a = np.linspace(0, 2 * math.pi, n + 1); q = lambda k: np.sign(k) * np.abs(k) ** e; half, t = np.broadcast_to(half, len(c)), np.broadcast_to(t, len(c)); P = c[:, None] + w[:, None] * (q(np.cos(a))[None] * half[:, None])[..., None] + m[:, None] * (q(np.sin(a))[None] * t[:, None])[..., None]; r = 2 - e; k = lambda c_: np.sign(c_) * np.abs(c_) ** r; N = w[:, None] * (k(np.cos(a))[None] / half[:, None])[..., None] + m[:, None] * (k(np.sin(a))[None] / t[:, None])[..., None]; s = fix(grid(P, N / np.linalg.norm(N, axis=-1, keepdims=True)))
    ends = []
    for i, sg in ((0, -1), (-1, 1)): tri = np.stack([np.tile(c[i], (n, 1)), P[i, :-1], P[i, 1:]], 1); ends.append(fix(Soup(tri, np.tile(T[i] * sg, (n, 3, 1)), np.zeros((n, 3, 2)))))
    return cat(s, *ends)

def neck_support(skin):
    """Collar behind the neck, two legs lying on shoulders and chest."""
    parts, pads = [], []
    for s in (1, -1):
        c = curve([(-.412, 0, 1.026), (-.402, s * .048, 1.026), (-.366, s * .088, 1.022), (-.318, s * .102, 1.008), (-.262, s * .097, .985), (-.200, s * .090, .940), (-.168, s * .083, .880), (-.150, s * .078, .835)], 34); f = np.linspace(0, 1, len(c)); w = np.stack([-.30 * smooth(.42, .15, f), s * smooth(.12, .48, f), smooth(.50, .20, f)], 1) + 1e-6; o = np.stack([smooth(.40, .75, f) * 1.0, 0 * f, smooth(1.05, .45, f)], 1); half = np.interp(f, [0, .3, .5, 1], [.024, .026, .028, .025])
        for i in range(len(c)):
            if f[i] > .34: d = o[i] / np.linalg.norm(o[i]); k = max(skin(c[i] + [0, s * q, 0], d)[1] for q in (-.022, 0, .022)); c[i] = c[i] + d * (k + .0095)
        c = np.concatenate([c[:1], (c[:-2] + 2 * c[1:-1] + c[2:]) / 4, c[-1:]]); parts.append(swept(c[::2], w[::2], half[::2], np.interp(f, [0, .5, 1], [.0060, .0065, .0050])[::2], 10)); k = f > .36; m = np.cross(np.gradient(c, axis=0), w); m /= np.linalg.norm(m, axis=1, keepdims=True); under = c - o / np.linalg.norm(o, axis=1, keepdims=True) * .0075; pads.append(swept(under[k][::2], w[k][::2], half[k][::2] * .92, .0045, 8))
    return cat(*parts), cat(*pads)

def belts(suit, support):
    """Six-point harness over overalls and neck support; buckle and adjusters in metal."""
    body, on = Skin(suit), Skin(suit, support); web, metal, black, red = [], [], [], []; B = A(-.092, 0, .570); d = A(.80, 0, .60); hub, _ = body(B, d); hub = hub + d / np.linalg.norm(d) * .012; M = turn(d); q = lambda a, b, c=0.: hub + M[:, 1] * a + M[:, 2] * b + M[:, 0] * c
    for s in (1, -1):
        ln = [(-.446, s * .094, 1.012), (-.395, s * .094, 1.020), (-.330, s * .097, 1.010), (-.255, s * .094, .985), (-.185, s * .087, .920), (-.140, s * .080, .820), (-.115, s * .062, .700), (-.100, s * .034, .610)]; o = [(-.10, 0, 1), (-.05, 0, 1), (.05, 0, 1), (.45, 0, .9), (.90, 0, .45), (1, 0, .12), (1, 0, .15), (.9, 0, .4)]
        b, c, w, n = drape(on, ln, o, .0245, .0030, 40); end = q(s * .020, .026); c = np.vstack([c[:-3], (c[-3] + end) / 2 + n[-2] * .004, end]); w = np.vstack([w[:-3], w[-3:-2], w[-2:-1]]); web.append(flat_band(c, w, .0245, .0011)); i = int(np.argmin(np.abs(c[:, 2] - .775) + 9 * (c[:, 0] < -.25))); T = c[i - 1] - c[i + 1]; T /= np.linalg.norm(T); X = np.stack([T, np.cross(n[i], T), n[i]], 1)     # adjuster with its loose end
        for z in (-.013, 0, .013): metal.append(turned(tube([(z, -.031, .0028), (z, .031, .0028)], .0030, 6), X, c[i]))
        metal += [turned(box(0, y, .0020, .034, .0050, .0042), X, c[i]) for y in (-.0290, .0290)]; tail = np.array([c[i] + X @ A(x, y, z) for x, y, z in ((.004, 0, .0060), (-.018, .002 * s, .0085), (-.052, .005 * s, .0095), (-.090, .010 * s, .0075), (-.112, .013 * s, .0065))]); web.append(flat_band(curve(tail, 12), np.tile(X[:, 1], (len(curve(tail, 12)), 1)), .0225, .0010))
        ln = [(-.218, s * .208, .436), (-.180, s * .192, .470), (-.120, s * .125, .530), (-.090, s * .045, .562)]; o = [(.35, s * .9, .3), (.45, s * .7, .6), (.55, s * .15, .85), (.8, 0, .6)]; b, c, w, n = drape(body, ln, o, .0245, .0030, 22); c = np.vstack([c[:-2], q(s * .034, -.004)]); web.append(flat_band(c, w[:len(c)], .0245, .0011)); i = len(c) // 2; T = c[i + 1] - c[i - 1]; T /= np.linalg.norm(T); X = np.stack([T, np.cross(n[i], T), n[i]], 1); metal += [turned(tube([(z, -.030, .0030), (z, .030, .0030)], .0032, 6), X, c[i]) for z in (-.012, .012)] + [turned(box(0, y, .0022, .031, .0050, .0045), X, c[i]) for y in (-.0280, .0280)]
        ln = [(-.080, s * .012, .535), (-.045, s * .024, .480), (-.020, s * .030, .425), (-.020, s * .030, .385)]; web.append(flat_band(np.vstack([q(s * .012, -.028), curve(ln, 9)]), np.tile([0, 1., 0], (len(curve(ln, 9)) + 1, 1)), .0190, .0011))
    at_ = lambda s, z=0.: Soup(s.P @ np.stack([M[:, 1], M[:, 0], M[:, 2]], 1).T + q(0, 0, z), s.N @ np.stack([M[:, 1], M[:, 0], M[:, 2]], 1).T, s.U)
    black.append(fix(at_(lathe([(0, .0100), (.0270, .0100), (.0305, .0085), (.0320, .0050), (.0320, -.008)], 22)))); metal.append(fix(at_(lathe([(.0225, .0101), (.0230, .0112), (.0258, .0112), (.0263, .0101)], 22)))); red += [fix(at_(cat(box(0, .0150, 0, .043, .0090, .0135, .0038, 1), lathe([(0, .0145), (.0125, .0145), (.0140, .0125), (.0140, .0095)], 12))))]
    for a in range(5): r = math.radians((40, 140, 187, 270, -7)[a]); black.append(fix(at_(box(0, 0, 0, .020, .0085, .030).move(0, 0, .0360).rot('y', 90 - math.degrees(r)))))
    return cat(*web), cat(*metal), cat(*black), cat(*red)
def turn(d): d = np.asarray(d, float) / np.linalg.norm(d); l = np.cross([0, 0, 1.], d); l /= np.linalg.norm(l); return np.stack([d, l, np.cross(d, l)], 1)
def turned(s, X, p): return fix(Soup(s.P @ X.T + p, s.N @ X.T, s.U))

# ---- Hands, notes, feet ----
BOOK, BN, BU = A(.105, 0, .715), A(-.50, 0, .866), A(.866, 0, .50)      # middle of the page, away from it, up the page
page = lambda y, up=0., out=0.: BOOK + A(0, 1, 0) * y + BU * up + BN * out
def blob(f, lo, hi, h, target): P, F = CC.nets(f, np.asarray(lo, float), np.asarray(hi, float), h); P = CC.project(f, P, 2); T = np.concatenate([F[:, :3], F[:, [0, 2, 3]]]); return reduce(Soup(P[T], CC.grad(f, P)[T], np.zeros((len(T), 3, 2))), target)
def hand(wrist, elbow, palm, fingers, thumb, target=720):
    """Glove from a palm (four corners: wrist side, knuckles) and the joints of the fingers."""
    def f(p):
        a, b, c, e = palm; d = np.minimum.reduce([CC.cone(p, u, v, .0125, .0120) for u, v in ((a, b), (b, c), (c, e), (e, a), (a, c), (b, e))]); d = CC.smin(d, CC.cone(p, wrist, (a + e) / 2, .0245, .0165), .022)
        for i, g in enumerate(fingers): r = (.0106, .0110, .0106, .0094)[i]; q = np.minimum.reduce([CC.cone(p, u, v, r * k0, r * k1) for u, v, k0, k1 in zip(g[:-1], g[1:], (1.06, .98, .92), (.98, .92, .80))]); d = CC.smin(d, q, .006)
        q = np.minimum.reduce([CC.cone(p, u, v, r0, r1) for u, v, r0, r1 in zip(thumb[:-1], thumb[1:], (.0150, .0122), (.0122, .0098))]); return CC.smin(d, q, .009)
    P = np.concatenate([np.array(palm), np.concatenate(fingers), np.array(thumb), [wrist]]); s = blob(f, P.min(0) - .03, P.max(0) + .03, .0034, target); v = (wrist - elbow) / np.linalg.norm(wrist - elbow); cuff = place_tube([wrist - v * .054, wrist - v * .058, wrist - v * .052, wrist - v * .012, wrist + v * .014], [.0440, .0480, .0500, .0420, .0290], 18); return s, cuff
def place_tube(c, r, n): return tube(np.array(c), np.array(r), n, caps=False)
def left_hand():
    k = lambda y, u, o: page(y, u, o); knu = [k(.120, .036 - .0205 * i, -.017) for i in range(4)]; fing = [np.array([knu[i], k(.094, .036 - .0195 * i, -.0235), k(.068, .033 - .0185 * i, -.0215), k(.046 + .004 * (i % 2), .030 - .0175 * i, -.0165)]) for i in range(4)]
    return hand(CC.WRIST[0], CC.ELBOW[0], [k(.142, -.046, -.026), k(.132, -.030, -.014), knu[0], k(.146, .012, -.022)], fing, [k(.140, -.020, -.010), k(.118, .000, .0165), k(.086, .010, .0150)])
def right_hand():
    k = lambda y, u, o: page(y, u, o); knu = [k(-.052, .006, .052), k(-.066, -.008, .052), k(-.078, -.024, .046), k(-.086, -.039, .036)]; tip = [k(-.024, .004, .0225), k(-.032, -.006, .0165), k(-.056, -.026, .0125), k(-.068, -.042, .0115)]; mid = [k(-.036, .020, .049), k(-.046, .008, .043), k(-.052, -.010, .033), k(-.062, -.030, .026)]; low = [k(-.028, .013, .034), k(-.034, .004, .028), k(-.046, -.016, .0205), k(-.058, -.036, .0165)]
    return hand(CC.WRIST[1], CC.ELBOW[1], [k(-.108, -.034, .040), knu[3], knu[0], k(-.094, -.012, .056)], [np.array([knu[i], mid[i], low[i], tip[i]]) for i in range(4)], [k(-.088, -.026, .040), k(-.052, -.014, .030), k(-.026, -.005, .0215)])
def notes(rect):
    """Spiral-bound book, the page written on by hand, a pencil."""
    wd, hg = .105, .074; M = np.stack([A(0, 1, 0), BU, BN], 1); put = lambda s: Soup(s.P @ M.T + BOOK, s.N @ M.T, s.U); body = fix(put(cat(box(0, 0, -.0070, 2 * wd, 2 * hg, .0120, .0015, 1), box(0, 0, -.0145, 2 * wd + .006, 2 * hg + .006, .0022, .0008, 1)))); y, u = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(-1, 1, 7), indexing='ij'); lift = .0012 + .0055 * np.clip(-u - .45, 0, 1) ** 2 * (1 + .4 * y); g = grid(np.stack([y * wd * .985, u * hg * .97, lift], -1), None, np.stack([-y, u], -1)); g = put(Soup(g.P, g.N * np.sign(g.N[..., 2:3]), g.U)); pg = fix(Soup(g.P, g.N, pixels(rect, .5 + g.U[..., 0] / 2, .5 + g.U[..., 1] / 2)))
    rings = [put(tube([(q, hg + .0010 + .0062 * math.cos(t), -.0060 + .0080 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 7)[:-1]], .0011, 3, closed=True)) for q in np.linspace(-wd + .012, wd - .012, 13)]
    a, b = page(-.0165, .012, .0030), page(-.075, .046, .128); d = (b - a) / np.linalg.norm(b - a); pen = [tube([a + d * .017, a + d * .150], .0036, 6), tube([a, a + d * .018], [.0004, .0035], 6), tube([a + d * .150, a + d * .163], .0037, 6)]; return body, pg, cat(*[fix(q) for q in rings]), pen
def feet(who):
    """Ankle boots; the driver's stand on the pedals."""
    out = []; pose = [((.612, .100, .300), 47, -4), ((.618, .098, .300), 47, 5)] if who == 0 else [((.600, .105, .350), 38, -7), ((.606, .102, .350), 38, 8)]
    for (h, up, splay), s in zip(pose, (1, -1)):
        def f(p):
            heel, ball_p, toe = A(0, 0, .036), A(.150, .004, .024), A(.215, .000, .020); d = CC.smin(CC.cone(p * [1, .92, 1.0], heel, ball_p * [1, .92, 1], .036, .0400), CC.cone(p * [1, .92, 1.15], ball_p * [1, .92, 1.15], toe * [1, .92, 1.15], .0400, .0310), .02); d = CC.smin(d, CC.cone(p, A(.030, 0, .055), A(.012, 0, .150), .042, .0455), .035); return np.maximum(d, .004 - p[:, 2])
        a = blob(f, (-.07, -.07, -.01), (.27, .07, .18), .0085, 330); a = a.split(lambda p, u: p[:, 2] - .146)[0]; x = np.linspace(0, 2 * math.pi, 23)[:-1]; o = np.stack([.090 + .143 * np.cos(x), .003 + (.040 + .006 * np.cos(x)) * np.sign(np.sin(x)) * np.abs(np.sin(x)) ** .75], 1); sole = extrude(o, -.004, .009, .002); sole = fix(Soup(np.stack([sole.P[..., 0], sole.P[..., 2], sole.P[..., 1]], -1), np.stack([sole.N[..., 0], sole.N[..., 2], sole.N[..., 1]], -1), sole.U)); strap = tube([(.052, math.cos(t) * .0475 * 1.0, .072 + math.sin(t) * .046) for t in np.linspace(-.35, math.pi + .35, 11)], .006, 5)
        out.append(cat(a, sole).rot('y', -up + 0).rot('z', splay).move(h[0], s * h[1], h[2]))
    return cat(*out)

# ---- Atlas ----
def pixels(r, a, b): x, y, w, h = r; return np.stack([(x + a * w) / W, 1 - (y + (1 - b) * h) / W], -1)      # a to the right, b upwards, 0..1
PAD = 12; squeeze = lambda v: np.where(v < .72, v, .72 + (v - .72) * .62) / (.72 + .28 * .62); widen = lambda q: (lambda t: np.where(t < .72, t, .72 + (t - .72) / .62))(q * (.72 + .28 * .62))
def helmet_uv(r): x, y, w, h = r; return lambda U: np.stack([(x + PAD + (.5 + U[..., 0] / (2 * math.pi)) * (w - 2 * PAD)) / W, 1 - (y + h - 4 - squeeze(U[..., 1]) * (h - 8)) / W], -1)
FACE = (-.075, .075, -.040, .046)                               # y and z on the face that the free place behind the visor shows
def face_uv(r): f = helmet_uv(r); a, b = math.radians(56), (float(at(0., -.026)[2]), float(at(0., .040)[2])); return lambda P: f(np.stack([P[..., 1] / FACE[1] * a, b[0] + (P[..., 2] - FACE[2]) / (FACE[3] - FACE[2]) * (b[1] - b[0])], -1))
def part(r, x, y, w, h): return (r[0] + x, r[1] + y, w, h)     # a piece of the badge strip, 440 x 90
STRIPE, NAME, BADGE, C1, C2 = (0, 0, 440, 44), (0, 48, 190, 42), (196, 48, 60, 42), (262, 48, 84, 42), (352, 48, 88, 42)
def patch(skin, rect, y0, y1, z0, z1, d=(1, 0, 0), x=-.10, lift=.0042, n=(9, 3), lean=0.):
    """Badge sewn onto the cloth: seen from the front, y0 is its left end."""
    a, b = np.meshgrid(np.linspace(0, 1, n[0]), np.linspace(0, 1, n[1]), indexing='ij'); d = np.asarray(d, float); d /= np.linalg.norm(d); P = np.array([[skin(A(x, y0 + (y1 - y0) * p, z0 + (z1 - z0) * q + lean * (p - .5)), d)[0] + d * lift for p, q in zip(r, t)] for r, t in zip(a, b)]); g = grid(P, None, np.stack([a, b], -1)); g = fix(Soup(g.P, g.N * np.sign((g.N * d).sum(-1)).mean(), g.U)); return Soup(g.P, g.N, pixels(rect, g.U[..., 0], g.U[..., 1]))

def build(add, seat=.37, move=(0, 0, 0), atlas=None, shell=None):
    """Writes both people into the car. The names are fixed: the game hides everything of the driver's head in the cockpit view by them. shell: soup of the driver's seat in the place it has in the car."""
    suits = overalls(shell.move(-move[0], -seat - move[1], -move[2]) if shell is not None else None); H, (cloth, skin_) = helmet(), head(); both = {}; keep = lambda k, q: both.setdefault(k, []).append(q); flat = lambda q: Soup(q.P, q.N, q.U * 0); inner_ = lambda q: q.move(.012, 0, -.004)
    for who, (k, s) in enumerate((('L', 1), ('R', -1))):
        go = lambda q: q.move(move[0], s * seat + move[1], move[2]); nod, turn_, lean = TILT[k]; pose = lambda q: q.scale(SCALE).rot('x', lean).rot('y', nod).rot('z', turn_).move(*HEAD); r = atlas[k]; tag = atlas['tag' + k]
        q = H['paint']; fc = inner_(skin_); add('helmet' + k, go(pose(cat(Soup(q.P, q.N, helmet_uv(r)(q.U)), Soup(fc.P, fc.N, face_uv(r)(skin_.P))))), 'helmet'); add('visor' + k, go(pose(H['visor'])), 'glass'); add('head' + k, flat(go(pose(inner_(cloth)))), 'white'); add('head_trim' + k, flat(go(pose(cat(H['dark'], H['trim'])))), 'black_plastic'); add('head_metal' + k, flat(go(pose(H['metal']))), 'alu')
        suit = suits[who]; hans, pads = neck_support(Skin(suit)); web, metal, black, red = belts(suit, hans); body = Skin(suit)
        a = np.linspace(0, 2 * math.pi, 25); ringz = grid(np.stack([np.stack([-.297 + f + r * np.cos(a), r * .97 * np.sin(a), z_ + .010 * np.cos(a) * g], 1) for r, z_, f, g in ((.083, .984, -.004, -2.2), (.0745, 1.004, 0, -1.2), (.0715, 1.024, .003, -.6), (.0690, 1.0365, .005, -.6), (.0655, 1.0375, .005, -.6), (.0620, 1.030, .005, -.6), (.0610, 1.000, .005, -.6))], 1)); add('head_collar' + k, flat(go(outside(ringz, (-.297, 0, .9)))), 'suit')
        teth = []   # from the collar to the anchors on the helmet
        for q in (1, -1): p, n, _ = at(np.array([q * 2.02]), -.070, .0075); e = pose(Soup(np.repeat(p[None], 3, 1), np.repeat(n[None], 3, 1), np.zeros((1, 3, 2)))).P[0, 0]; c = curve([(-.392, q * .070, 1.030), (-.372, q * .104, 1.044), e], 9); teth.append(flat_band(c, np.tile([.25, 0, 1.], (len(c), 1)), .0085, .0010))
        add('head_pad' + k, flat(go(cat(pose(cat(H['pad'], H['strap'])), *teth))), 'fabric')
        zipp = patch(body, (0, 0, 1, 1), -.011, .011, .600, .985, (1, 0, .25), n=(3, 14), lift=.0022); hems = [(lambda a, v: place_tube([a - v * .052, a - v * .050, a - v * .024, a - v * .022], [.054, .0595, .0590, .053], 16))(CC.ANKLE * [1, q, 1], (CC.ANKLE - CC.KNEE) * [1, q, 1] / np.linalg.norm(CC.ANKLE - CC.KNEE)) for q in (1, -1)]; add('suit' + k, flat(go(cat(suit, zipp, *hems))), 'suit'); add('boots' + k, flat(go(feet(who))), 'black_plastic')
        keep('hans', go(hans)); keep('hans_pads', go(pads)); keep('belts', go(web)); keep('belt_metal', go(metal)); keep('belt_box', go(black)); keep('belt_turn', go(red))
        keep('badges', go(cat(patch(body, part(tag, *STRIPE), -.172, .172, .872, .906, n=(21, 3)), patch(body, part(tag, *NAME), -.0440, .0440, .812, .832, lift=.0056, n=(5, 2)), *[epaulette(body, part(tag, *C2), q) for q in (1, -1)])))
    gl, cuffs = zip(left_hand(), right_hand()); go = lambda q: q.move(move[0], -seat + move[1], move[2]); add('glovesR', flat(go(cat(*gl, *cuffs))), 'glove'); bk, pg, rings, pen = notes(atlas['page']); add('notes', flat(go(bk)), 'white'); keep('badges', go(pg)); add('notes_rings', flat(go(rings)), 'alu'); add('notes_pen', flat(go(cat(*pen))), 'yellow')
    for k, m in (('hans', 'carbon'), ('hans_pads', 'fabric'), ('belts', 'harness'), ('belt_metal', 'alu'), ('belt_box', 'black_gloss'), ('belt_turn', 'red')): add(k, flat(cat(*both[k])), m)
    add('badges', cat(*both['badges']), 'helmet')
def epaulette(skin, rect, s):
    """Strap over the shoulder seam."""
    a, b = np.meshgrid(np.linspace(0, 1, 7), np.linspace(-1, 1, 3), indexing='ij'); P = np.array([[skin(A(-.288 + .016 * q, s * (.128 + .070 * p), 1.0), (0, s * .35 * p, 1))[0] + A(0, s * .3 * p, 1) * .0020 for p, q in zip(r, t)] for r, t in zip(a, b)]); g = grid(P, None, np.stack([a, .5 + b / 2], -1)); g = fix(Soup(g.P, g.N * np.sign(g.N[..., 2].mean()), g.U)); return Soup(g.P, g.N, pixels(rect, g.U[..., 0], g.U[..., 1]))

# ---- Paintwork ----
FONTS = '.cache/fonts/'; XB, SB, BC, SM = 'exo-2-latin-900-italic.woff', 'saira-condensed-latin-800-normal.woff', 'barlow-condensed-latin-700-italic.woff', 'saira-condensed-latin-500-normal.woff'
class Sheet:
    """A piece of the atlas at double size: flat colours with clean edges, shapes given by distances on the helmet itself."""
    def __init__(s, w, h, col, k=2): s.w, s.h, s.k = w, h, k; s.c = np.empty((h * k, w * k, 3), 'f'); s.c[:] = col; s.a = np.full((h * k, w * k), 255., 'f')
    def lay(s, d, col, gloss=True, soft=.0004, amount=1.): m = np.clip(.5 - d / (2 * soft), 0, 1) * amount; s.c += (np.array(col, 'f') - s.c) * m[..., None]; s.a += ((255. if gloss else 64.) - s.a) * np.clip(m, 0, 1)
    def rect(s, x, y, w, h, col, gloss=True): k = s.k; q = (slice(int(y * k), int((y + h) * k)), slice(int(x * k), int((x + w) * k))); s.c[q] = col; s.a[q] = 255 if gloss else 64
    def text(s, x, y, t, font, size, col, stretch=1.15, track=0, gloss=True, rot=0, anchor='m'):
        from PIL import Image, ImageDraw, ImageFont
        k = s.k; f = ImageFont.truetype(FONTS + font, int(size * k)); L = [f.getlength(q) + track * k for q in t]; T = Image.new('L', (int(sum(L)) + int(size * k), int(size * k * 1.6)), 0); D = ImageDraw.Draw(T); p = size * k * .4
        for q, l in zip(t, L): D.text((p, T.height / 2), q, font=f, fill=255, anchor='lm'); p += l
        T = T.crop(T.getbbox()); T = T.resize((max(1, int(T.width * stretch)), T.height), Image.LANCZOS); T = T.rotate(rot, expand=True, resample=Image.BICUBIC) if rot else T; m = np.asarray(T, 'f') / 255; x0 = int(x * k - {'l': 0, 'm': m.shape[1] / 2, 'r': m.shape[1]}[anchor]); y0 = int(y * k - m.shape[0] / 2); x1, y1 = max(0, x0), max(0, y0); m = m[y1 - y0:, x1 - x0:]; m = m[:s.h * k - y1, :s.w * k - x1]
        q = (slice(y1, y1 + m.shape[0]), slice(x1, x1 + m.shape[1])); s.c[q] += (np.array(col, 'f') - s.c[q]) * m[..., None]; s.a[q] += ((255. if gloss else 64.) - s.a[q]) * m
    def put(s, im, x, y):
        from PIL import Image
        q = lambda X: X.reshape(s.h, s.k, s.w, s.k, -1).mean((1, 3)); o = np.concatenate([np.clip(q(s.c), 0, 255), np.where(q(s.a) > 160, 255, 64)], -1).round().astype('u1'); im.paste(Image.fromarray(o, 'RGBA'), (int(x), int(y)))
hi = lambda *a: np.maximum.reduce(np.broadcast_arrays(*a)); lo_ = lambda *a: np.minimum.reduce(np.broadcast_arrays(*a)); band = lambda q, a, b: np.maximum(a - q, q - b)
def contours(x, y, z, seed, step=.0095):
    """Height lines of an invented hill country, as on a map: signed distance to the nearest line."""
    r = np.random.default_rng(seed); K = r.normal(0, 26, (9, 3)); f = r.uniform(0, 6.28, 9); w = r.uniform(.5, 1, 9); h = sum(a * np.sin(x * k[0] + y * k[1] + z * k[2] + q) for k, q, a in zip(K, f, w)); g = np.sqrt(sum(sum(a * k[i] * np.cos(x * k[0] + y * k[1] + z * k[2] + q) for k, q, a in zip(K, f, w)) ** 2 for i in range(3))) + 6; t = h / .55; return np.abs(t - np.round(t)) * .55 / g
def look(S, style, x, y, z, u, P):
    """The graphics. P = colours: base, first, second, line. Everything is a cut through the round helmet, so it runs on over all sides."""
    base, c1, c2, c3 = P; ay = np.abs(y); L = S.lay
    if style == 'blade':        # a broad blade climbs from the chin to the spoiler, a thin one runs ahead of it, the crown carries a band between its rails
        w = z - .020 - .42 * (-x) - .55 * np.maximum(0, x - .06); L(hi(w + .034, -.2 - z), c1); L(band(w, -.030, -.0245), c3); L(band(w, -.0165, -.0135), c2); L(hi(ay - .046, .070 - z), c2); L(hi(band(ay, .0505, .0545), .070 - z), c1); L(hi(w + .085, -.3 - z), base); L(band(w, -.091, -.0855), c3)
    elif style == 'bars':       # the bars of the car: leaning, thinner towards the front, the back in one colour
        w = x + .52 * (z - .01); L(w + .068, c1); L(band(w, -.062, -.050), c1); L(band(w, -.042, -.033), c1); L(band(w, -.024, -.018), c1); L(band(w, -.009, -.0055), c1); L(hi(ay - .030, .060 - z, -x - .060), c2); L(hi(z + .092, -.2 - z), c2)
    elif style == 'map':        # height lines, tone on tone, under one hard stripe that wraps the crown off centre
        L(contours(x, y, z, 5) - .00055, c3, amount=.55); L(band(y + .30 * x, -.052, -.012), c1); L(band(y + .30 * x, -.008, -.003), c2); L(hi(z + .070 + .12 * x, -.3 - z), c1); L(band(z + .12 * x, -.066, -.062), c2)
    elif style == 'split':      # one side light, one side dark, a torn edge between them
        e = y + .20 * x + .010 * np.sign(np.sin(z * 95 + 1)) * (np.abs(np.sin(z * 95 + 1)) > .25); L(e, c1); L(band(e, -.0035, .0035), c3); L(hi(band(z + .22 * x, -.058, -.050), -e), c2); L(hi(band(z + .22 * x, -.040, -.036), -e), c2)
    elif style == 'arrow':      # nested angles pointing forwards on both sides
        w = x + 1.05 * np.abs(z - .010); L(w + .012, c1); L(band(w, -.003, .012), c2); L(band(w, .024, .030), c1); L(band(w, .040, .043), c1); L(hi(ay - .012, .055 - z), c2); L(hi(z + .100, -.2 - z), c2)
def eyes(S, uv, tone=(196, 146, 118), iris=(62, 84, 92), down=0., beard=False):
    """Skin, lids, brows and eyes in the place behind the visor. uv: pixel grid -> y and z on the face."""
    y, z = uv; ay = np.abs(y); f = np.clip(1 - np.maximum(0, ay - .015) * 5, .74, 1)[..., None]; r = np.random.default_rng(3); inside_ = hi(ay - FACE[1], z - FACE[3], FACE[2] - z); c = np.array(tone, 'f') * f
    c = c * (1 - .34 * np.exp(-((ay - .030) / .016) ** 2 - ((z - .004) / .012) ** 2))[..., None] + np.array([26, 4, 0]) * np.exp(-(ay / .013) ** 2 - ((z + .012) / .016) ** 2)[..., None]; m = np.clip(.5 - inside_ / .0008, 0, 1); S.c += (c - S.c) * m[..., None]; S.a += (64 - S.a) * m
    ey, ez = ay - .032, z - .0060; lid = .0052 - .0022 * down; upper = lid * np.sqrt(np.clip(1 - (ey / .0150) ** 2, 0, 1)); lower = -.0046 * np.sqrt(np.clip(1 - (ey / .0150) ** 2, 0, 1)); d = hi(ez - upper, lower - ez, np.abs(ey) - .0148); q = dict(soft=.0005); S.lay(d - .0011, (52, 28, 22), False, **q); S.lay(d, (196, 190, 184), True, **q); gx, gz = np.where(y > 0, 1, -1) * .0, -.0022 * down; ir = np.hypot(ey - gx, ez - gz - .0004); S.lay(hi(ir - .0058, d), (28, 32, 34), True, **q); S.lay(hi(ir - .0050, d), iris, True, **q); S.lay(hi(ir - .0024, d), (8, 8, 9), True, **q); S.lay(hi(np.hypot(ey - gx - .0016, ez - gz - .0022) - .0009, d), (240, 242, 244), True, **q); S.lay(hi(band(ez - upper, -.0002, .0016), np.abs(ey) - .0150), (24, 14, 12), False, **q)
    br = z - (.0205 + .10 * np.maximum(0, ay - .034) * -1 + .0012 * np.sin(ay * 300)); S.lay(hi(band(br, -.0024, .0024), band(ay, .014, .052)), (48, 32, 24), False, soft=.0012)
def paint(im, atlas, number, driver, codriver, swatch=None):
    """Draws both helmets, the badges for the overalls and the page of pace notes into the finished RGBA livery."""
    for k, who in (('L', driver), ('R', codriver)):
        x0, y0, w, h = atlas[k]; S = Sheet(w, h, who['colors'][0]); n = S.k; X, Y = (np.arange(w * n) + .5) / n, (np.arange(h * n) + .5) / n; u = ((X - PAD) / (w - 2 * PAD) - .5) * 2 * math.pi; v = np.clip(widen(np.clip((h - 4 - Y) / (h - 8), 0, 1)), 0, .995); st = 6; U, V = np.meshgrid(u[::st], v[::st]); P, _ = shell(U, V); from scipy.ndimage import map_coordinates
        gy, gx = np.meshgrid(np.arange(h * n) / st, np.arange(w * n) / st, indexing='ij'); x, y, z = (map_coordinates(P[..., i], [np.minimum(gy, P.shape[0] - 1), np.minimum(gx, P.shape[1] - 1)], order=1) for i in range(3)); U = np.broadcast_to(u, z.shape); look(S, who['style'], x, y, z, U, who['colors']); px = lambda a: PAD + (.5 + a / (2 * math.pi)) * (w - 2 * PAD); py = lambda b, q: h - 4 - float(squeeze(float(at(b, q)[2]))) * (h - 8); base, c1, c2, c3 = who['colors']; ink = who.get('ink', (236, 238, 240))
        # Name on both sides, number at the back and on the chin, small things that every helmet has
        for s in (1, -1): a = s * 1.86; S.rect(px(a) - 80, py(a, .068) - 14, 160, 28, who.get('plate', (16, 16, 18)), True); S.text(px(a), py(a, .068), who['name'], SB, 23, who.get('nameink', (238, 240, 242)), 1.12, 1); S.text(px(s * .62), py(s * .62, -.078), 'GRUS', XB, 20, who.get('chinink', ink)); S.text(px(s * 1.32), py(s * 1.32, .103), number, XB, 30, who.get('numberink', ink), 1.75); S.text(px(s * 1.36), py(s * 1.36, -.091), who.get('blood', 'A RH+'), SM, 11, ink)
        S.text(px(2.86), py(math.pi, -.030), number, XB, 62, ink); S.text(px(-2.86), py(math.pi, -.036), 'SKOGSLANDET', SB, 15, ink); S.text(px(-2.86), py(math.pi, -.058), 'GRUS SERIEN', SB, 15, ink)
        # Use: hair-fine scratches, stone chips on the brow and the chin
        r = np.random.default_rng(ord(k) * 7 + int(number)); from PIL import Image, ImageDraw
        T = Image.new('L', (w * n, h * n), 0); D = ImageDraw.Draw(T)
        for _ in range(46): a, b, l, q = r.uniform(0, w * n), r.uniform(.12, .97) * h * n, r.uniform(8, 60), r.uniform(-.5, .5) + r.choice([0, 1.2, -1.0]); D.line([(a, b), (a + math.cos(q) * l, b + math.sin(q) * l * .6)], fill=int(r.uniform(28, 95)), width=1 if r.random() < .8 else 2)
        for _ in range(70): a = px(r.normal(0, .8)) * n; b = (py(0, -.085) + r.normal(0, 16)) * n; q = r.uniform(.8, 2.6); D.ellipse((a - q, b - q, a + q, b + q), fill=int(r.uniform(90, 200)))
        m = np.asarray(T, 'f')[..., None] / 255; S.c += ((np.array([150, 150, 148], 'f') + S.c * .25) - S.c) * m * .8
        a, b = math.radians(56), (float(at(0., -.026)[2]), float(at(0., .040)[2])); fy = U / a * FACE[1]; fz = FACE[2] + (np.broadcast_to(v[:, None], z.shape) - b[0]) / (b[1] - b[0]) * (FACE[3] - FACE[2]); eyes(S, (fy, fz), who.get('skin', (196, 146, 118)), who.get('iris', (62, 84, 92)), who.get('down', 0.))
        # Sun strip on the visor
        t0, t1 = py(0, .0655), py(0, .0415); S.lay(hi(.0410 - .27 * np.maximum(0, np.abs(U) * R0 - .098) - z, z - .0655, np.abs(U) - 1.17), who.get('strip', (14, 14, 15))); S.text(px(0), (t0 + t1) / 2 + 1, who.get('striptext', 'GRUS'), XB, 17, who.get('stripink', c1), 1.2, 16)
        S.put(im, x0, y0)
        # Badges for the overalls
        x0, y0, w, h = atlas['tag' + k]; S = Sheet(440, 90, who.get('band', c1)); S.a[:] = 64; bi = who.get('bandink', (240, 240, 240)); S.rect(0, 0, 440, 3, c2, False); S.rect(0, 41, 440, 3, c2, False)
        for a, t, f, q in ((220, 'GRUS', XB, 34), (62, 'KORPILA', SB, 26), (378, 'BOREAL OIL', BC, 25)): S.text(a, 22, t, f, q, bi, 1.0, 1, False)
        X, Y, a, b = NAME; S.rect(X, Y, a, b, (238, 238, 234), False); S.rect(X + 2, Y + 2, a - 4, b - 4, (22, 23, 26), False); S.text(X + a / 2, Y + b / 2, who['name'], SB, 28, (240, 240, 236), 1.0, 1, False); X, Y, a, b = BADGE; S.rect(X, Y, a, b, c2, False); S.text(X + a / 2, Y + b / 2, number, XB, 32, (18, 18, 20) if sum(c2) > 380 else (240, 240, 240), 1, 0, False); S.rect(*C1, who.get('band', c1), False); S.rect(*C2, c2, False); S.put(im, x0, y0)
    x0, y0, w, h = atlas['page']; S = Sheet(w, h, (226, 224, 214)); S.a[:] = 64; r = np.random.default_rng(4)
    for q in range(26, h - 6, 19): S.rect(0, q, w, .8, (170, 186, 200), False)
    S.rect(26, 0, 1, h, (206, 140, 136), False)
    from PIL import Image, ImageDraw
    T = Image.new('L', (w * 4, h * 4), 0); D = ImageDraw.Draw(T); X = 0
    def stroke(p, q=5): p = [(a * 4 + r.normal(0, 1.2), b * 4 + r.normal(0, 1.2)) for a, b in p]; D.line(p, fill=235, width=q, joint='curve')
    word = {'6': [(7, 0), (2, 5), (0, 10), (3, 14), (7, 11), (5, 7), (1, 9)], '4': [(5, 0), (0, 8), (8, 8), (6, 4), (6, 14)], '3': [(0, 1), (6, 1), (3, 6), (7, 10), (0, 14)], '5': [(7, 0), (1, 0), (1, 6), (6, 6), (6, 12), (0, 14)], '2': [(0, 2), (5, 0), (7, 4), (0, 13), (8, 13)], 'L': [(1, 0), (1, 13), (7, 13)], 'R': [(0, 14), (1, 0), (7, 3), (1, 7), (8, 14)], '>': [(0, 3), (9, 7), (0, 11)], '!': [(2, 0), (2, 9), (2, 13)], '^': [(0, 10), (5, 1), (10, 10)], '-': [(0, 7), (9, 7)], '0': [(4, 0), (0, 6), (3, 14), (7, 7), (4, 0)], '1': [(0, 3), (4, 0), (4, 14)]}
    for row, t in enumerate(('L6 100', 'R4 > 3 !', '^ 60 L3', 'R5 - L4', '40 R2 !', 'L6 > R6', '150 ^')):
        X = 36 + r.uniform(-2, 5)
        for q in t:
            if q == ' ': X += 11; continue
            Y = 11 + row * 19.0; stroke([(X + a, Y + b * .98) for a, b in word[q]], 5 if row != 1 else 7); X += 13
    D.ellipse((34 * 4, 24 * 4, 128 * 4, 50 * 4), outline=200, width=4); m = np.asarray(T.resize((w * 2, h * 2), Image.LANCZOS), 'f')[..., None] / 255; S.c += (np.array([42, 44, 58], 'f') - S.c) * m; S.put(im, x0, y0)
