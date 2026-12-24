"""What makes a face a Causse: lamps like tusks, round eyes in a dark box with a hook of light that runs under them and turns up at the arch, rear
lamps of the same line, the mouth full of mesh, and the engine behind the seats of the two older cars."""
from kit import *

def path_sdf(q, pts, w):
    """Distance to a line of points with a half width per point (negative inside)."""
    p = np.asarray(pts, float); w = np.broadcast_to(w, len(p)); d = np.full(len(q), 9.)
    for a, b, wa, wb in zip(p[:-1], p[1:], w[:-1], w[1:]): v = b - a; t = np.clip(((q - a) @ v) / (v @ v), 0, 1); d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * v, axis=1) - (wa + (wb - wa) * t))
    return d
def eye_(x, y, z, r, deep=.62):
    """Round mirror with a rim, ribs of the glass of its time and a capped bulb. Returns (chrome, bulb, dark collar)."""
    b = cat(bowl(r * .97, r * deep, 34).move(x, y, z), hoop(x + .002, y, z, r * .985, .0026, 36, 6), lathe([(0, r * .02), (r * .20, 0), (r * .23, -r * .10), (r * .23, -r * deep * .9)], 18).rot('z', -90).move(x - .004, y, z)); return b, dome(x - r * .16, y, z, r * .42, r * .20), lathe([(r * 1.03, .004), (r * 1.08, 0), (r * 1.08, -.050)], 32).rot('z', -90).move(x, y, z)
def head(S, a, eyes, hook, wide, amber=None, deep=.070, fine=None):
    """Lamp from its cut-out a. eyes: (y, z, radius) of the round mirrors; hook: line of the daytime light in (way round the car, height) with half widths `wide`. Returns house, chrome, bulbs, amber glass, places of the light."""
    f = fine or (lambda q, a=4., d=.0004: S.SKIN.fewer(q, a, d, 1.6)); C = caster(S); out = f(a); lz = lambda p, u: S.lz(p, u); house = [wall(out.offset(-.003).edges(), vec=(-deep, 0, 0)).flip(), out.move(-deep - .002)]; a = halved(a, 2); chrome, bulb, at = [], [], []
    for y, z, r in eyes:
        x = float(C.front(y + r * .85, z)[0][0]) - .012; c, b, k = eye_(x, y, z, r); chrome.append(c); bulb.append(b); house.append(k); at.append((x + .06, y, z))
    bulb.append(raised(a, lambda p, u: path_sdf(lz(p, u), hook, wide), .0075, .016)); chrome.append(raised(a, lambda p, u: path_sdf(lz(p, u), hook, np.asarray(wide) + .0035), .0125, .012)); am = [raised(a, lambda p, u: path_sdf(lz(p, u), *amber), .0140, .014)] if amber else []
    return house, chrome, bulb, am, at
def tail(S, a, bars, fine=None):
    """Rear lamp from its cut-out. bars: kind -> (line in (way from the tail, height), half widths); kinds tail, brake, amber, clear."""
    f = fine or (lambda q, a=4., d=.0004: S.SKIN.fewer(q, a, d, 1.6)); house = [wall(f(a).offset(-.003).edges(), along=.028).flip(), f(a, 6).offset(-.031)]; a = halved(a, 2); g = lambda k, extra=0., s=.0095, h=.016: raised(a, lambda p, u: path_sdf(S.bz(p, u), bars[k][0], np.asarray(bars[k][1]) + extra), s, h)
    return house, [q for q in (g(k, .0040, .0160, .010) for k in bars) if q is not None], {k: g(k) for k in bars}
def mesh(poly, x, cell=.030, bar_=.0034, deep=.011):
    """Honeycomb that fills the mouth; poly is its left half in (y, z)."""
    from car_body import honey
    p = [q for q in poly if q[0] > 0]; full = [(y, z) for y, z in p] + [(-y, z) for y, z in p[::-1]]; return honey(full, x, cell, bar_, deep)

def slats(a, n, sink, thick=.0050, deep=.040, drop=-.010, axis=2):
    """Flat blades across an opening, `sink` metres inside (sign: which way), cut to its outline."""
    zz = a.P[..., axis]; lo, hi = zz.min(), zz.max(); out = []; sg = np.sign(sink)
    for k in range(n):
        z = lo + (hi - lo) * (k + 1) / (n + 1); s, _ = a.split(lambda p, u: np.abs(p[:, axis] - z) - thick)
        if len(s): s = s.move(sink, -.004); out += [s, wall(s.edges(), vec=(sg * deep, -.010, drop + .010 if drop else 0))]
    return cat(*out)
def louvres(S, y0, y1, xa, xb, n, wide=.0345):
    """Blades in an outlet of the bonnet. y0(x), y1(x): its edges."""
    C = caster(S); lv = []; t = np.linspace(0, 1, 7)
    for i in range(n): a = xa - .006 + (xb - xa) * (i + .06) / n; b = a - wide; rows = [[C.top(a + (b - a) * q, y0(a) + (y1(a + (b - a) * q) - y0(a)) * v)[0] + [0, 0, dz] for v in t] for q, dz in ((0, -.018), (.5, -.002), (1, .0085))]; lv.append(shell(np.array(rows), .0022))
    return cat(*lv)

def engine(x, z, across=False):
    """Four cylinders with a turbo and an air cooler behind the seats, lengthwise or across. x, z: middle and top of the cam cover. Made lengthwise, then turned."""
    al, st, rd, rb = [], [], [], []; X = -1.235
    rd += [box(X, .040, .030, .420, .150, .070, .018, 3), box(X, .040, .069, .360, .012, .008, .003)] + [lathe([(0, .012), (.006, .012), (.007, .009), (.007, 0)], 6).rot('x', 90).move(-1.060 - .117 * k, .040 + s * .062, .064) for k in range(4) for s in (1, -1)]
    for k in range(4): a = -1.075 - .105 * k; al.append(tube(curve([(a, .105, .020), (a, .160, .055), (a - .010, .225, .060), (a - .010, .255, .040)], 10), .0195, 10)); st.append(tube(curve([(a, -.030, .010), (a - .010, -.090, .030), (a - .030, -.150, .010), (-1.330, -.185, -.010)], 10), .0165, 9))
    al += [tube([(-1.020, .285, .040), (-1.040, .285, .040), (-1.440, .285, .040), (-1.465, .285, .040)], [.024, .038, .038, .024], 16), lathe([(0, .050), (.030, .050), (.048, .040), (.056, .020), (.056, -.020), (.040, -.040), (0, -.045)], 26).rot('z', 90).move(-1.420, -.190, .040), tube(curve([(-1.440, .285, .040), (-1.520, .280, .055), (-1.560, .200, .060), (-1.560, .100, .060)], 16), .030, 14), tube(curve([(-1.420, -.235, .050), (-1.460, -.300, .070), (-1.540, -.280, .060), (-1.560, -.200, .060)], 16), .030, 14)]
    # Air cooler with its fins between the two pipes
    al += [box(-1.560, .110, .060, .075, .030, .110, .006, 2), box(-1.560, -.190, .060, .075, .030, .110, .006, 2)]; st += [box(-1.560, y, .060, .066, .0022, .100) for y in np.linspace(-.170, .092, 34)]; rb.append(box(-1.560, -.040, .060, .058, .262, .094))
    rb += [box(X, .040, -.080, .440, .200, .160, .02, 2), tube(curve([(-1.160, .040, .072), (-1.300, -.020, .095), (-1.500, -.060, .125)], 12), .008, 7), tube(curve([(-1.480, .282, .046), (-1.500, .281, .050)], 4), .033, 14), tube(curve([(-1.434, -.255, .061), (-1.442, -.275, .066)], 4), .033, 14)] + [tube(curve([(-1.060 - .117 * k, .040, .078), (-1.050 - .110 * k, -.010, .100), (-1.030, -.060 - .012 * k, .085), (-1.000, -.075, .030)], 12), .0036, 6) for k in range(4)]
    def go(q):
        q = cat(*q).move(1.300, -.010, 0)
        return (q.rot('z', 90) if across else q).move(x, 0, z)
    add('engine_red', go(rd), 'red'); add('engine_alu', go(al), 'alu'); add('engine_steel', go(st), 'steel'); add('engine_hoses', go(rb), 'black_plastic')

def lampbox(C, xf, zc, r, yc, half, ys, bend=.30):
    """Lamps in a box of their own on the nose. C: finder of points on the skin; xf, zc: front and middle of the box; yc, half: its middle and half width; ys: the lamps. Its top has to stay 5 degrees below the horizon of the driver. Returns shell, dark parts, mirrors, glass, places of the light."""
    from bolton import spot
    e = lambda v, k: np.sign(v) * np.abs(v) ** k; a = np.linspace(0, 2 * math.pi, 57); zt = lambda x: float(C.top(x, max(abs(yc), .02))[0][2]); bow = lambda R: np.stack([R[:, 0] - bend * R[:, 1] ** 2, R[:, 1], R[:, 2]], 1); ring_ = lambda x, w, h, z, k: bow(np.stack([np.full(57, x), yc + e(np.cos(a), k) * w, z + e(np.sin(a), k) * h], 1)); h = r + .007
    rows = [ring_(xf - .055, half - .008, h, zc, .42), ring_(xf + .012, half - .006, h + .002, zc, .42), ring_(xf + .018, half, h + .008, zc, .42), ring_(xf + .010, half + .006, h + .014, zc, .42), ring_(xf - .040, half + .004, h + .012, zc + .001, .44), ring_(xf - .110, half - .008, h - .002, zc + .002, .48), ring_(xf - .180, half - .030, h * .62, zt(xf - .18) + .014, .55), ring_(xf - .240, half - .060, h * .28, zt(xf - .24) + .008, .6), ring_(xf - .255, half - .075, .006, zt(xf - .255) - .006, .6)]
    g = grid(np.array(rows)); mid = np.array([xf - .10, yc, zc]); out = fix(Soup(g.P, g.N * np.sign(((g.P - mid) * g.N)[2 * 56 * 3:].sum(-1).mean()), g.U)); b = rows[0]; dark = [fix(Soup(np.stack([np.tile(b.mean(0), (56, 1)), b[:-1], b[1:]], 1), np.tile([1., 0, 0], (56, 3, 1)), np.zeros((56, 3, 2))))]; refl, glass, at = [], [], []
    for y in ys: x = xf + .006 - bend * y * y; at.append((x + .02, y, zc)); c, q, g = spot(x, y, zc, r, 36); dark.append(c); refl.append(q); glass.append(g)
    for y in (yc - half * .5, yc + half * .5): dark += [tube([(xf - .05, y, zt(xf - .05) - .005), (xf - .05, y, zc - .05)], .012, 9), box(xf - .05, y, zt(xf - .05) + .006, .060, .034, .010, .003, 1)]
    return out, dark, refl, glass, at
