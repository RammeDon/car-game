"""
The spray paint in the car park. Every letter is drawn here by hand as a shape or as the path of a hand, then painted the way a can
paints: soft edges, fine dots around every line, thin places in the fill, drips where the hand stopped. No fonts.

    python tools/assets/graffiti.py             writes .cache/garage/art.png and art.json (where each picture lies in it, and its size in metres)
    python tools/assets/graffiti.py NAME out.png    one picture alone on concrete, to look at closely
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur, map_coordinates

PPM = 640   # points per metre while painting
ART = {}


def noise(shape, size, seed, octaves=3):
    """Smooth noise from -1 to 1, `size` points per cell."""
    r = np.random.default_rng(seed); out = np.zeros(shape, 'f4'); amp = tot = 0; a = 1.0
    for o in range(octaves):
        s = max(1.5, size / 2 ** o); h, w = int(shape[0] / s) + 4, int(shape[1] / s) + 4; g = Image.fromarray(r.uniform(-1, 1, (h, w)).astype('f4')); W, H = int(w * s), int(h * s); out += a * np.asarray(g.resize((W, H), Image.BICUBIC))[int(s):int(s) + shape[0], int(s):int(s) + shape[1]]; tot += a; a *= .55
    return out / tot * 1.5


step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
col = lambda h: np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)], 'f4')   # linear light


class Wall:
    """A piece of wall being painted. Metres, x to the right, y up."""
    def __init__(s, w, h, seed=1): s.w, s.h, s.seed = w, h, seed; s.shape = (int(h * PPM), int(w * PPM)); s.rgb = np.zeros(s.shape + (3,), 'f4'); s.a = np.zeros(s.shape, 'f4'); s.rough = noise(s.shape, 6, 77, 2)
    def next(s): s.seed += 1; return s.seed
    def over(s, color, a):
        """Paint on top. `color`: one colour or a picture of colours."""
        a = np.clip(a, 0, 1)[..., None]; s.rgb = s.rgb * (1 - a) + np.asarray(color, 'f4') * a; s.a = 1 - (1 - s.a) * (1 - a[..., 0])
    def mask(s, polys, holes=()):
        im = Image.new('L', s.shape[::-1], 0); d = ImageDraw.Draw(im); f = lambda p: [(x * PPM, (s.h - y) * PPM) for x, y in p]
        for p in polys: d.polygon(f(p), fill=255)
        for p in holes: d.polygon(f(p), fill=0)
        return np.asarray(im) > 127
    def dist(s, m, wob=0.0, size=.12):
        """Distance to the edge in metres, negative inside, as unsteady as a hand."""
        d = (edt(~m) - edt(m)).astype('f4') / PPM; return d + wob * noise(s.shape, size * PPM, s.next(), 2) if wob else d
    def spray(s, d, soft=.004, dust=.03, much=.35):
        """How much paint lands at a distance `d` from the shape: a soft edge and fine dots further out."""
        r = np.random.default_rng(s.next()); edge = step(soft, -soft, d + soft * .5 * s.rough); g = blur(r.random(s.shape, 'f4'), .75); g = (g - .5) / g.std() * .29 + .5; p = (np.exp(-np.maximum(d, 0) / dust) * much + .12) * step(dust * 4.5, 0, d) * (.65 + .5 * noise(s.shape, .14 * PPM, s.next(), 2)); return np.maximum(edge, step(1.52 - 1.35 * p, 1.60 - 1.35 * p, g) * .85)
    def fog(s, x, y, r, seed=None):
        """A cloud of a fat cap held far away."""
        Y, X = np.mgrid[0:s.shape[0], 0:s.shape[1]].astype('f4') / PPM; return np.exp(-(((X - x) ** 2 + (s.h - Y - y) ** 2) / (r * r)) * (1 + .35 * noise(s.shape, .3 * PPM, seed or s.next(), 2)))
    def drips(s, d, n, color, long=(.05, .30), wide=(.0025, .0050), inside=.0, where=None, seed=None):
        """Paint running down from the lower edge of what was sprayed at distance `d`."""
        r = np.random.default_rng(seed or s.next()); low = (d < -inside) & np.roll(d > -inside, -1, 0); low[-3:] = False; ys, xs = np.nonzero(low if where is None else low & where); A = np.zeros(s.shape, 'f4')
        if not len(ys): return
        for i in r.integers(0, len(ys), n):
            y0, x0 = ys[i], xs[i]; L = r.uniform(*long) * r.uniform(.3, 1) * PPM; w = r.uniform(*wide) * PPM; y1 = min(s.shape[0] - 2, int(y0 + L)); x = x0 + np.cumsum(r.normal(0, .035, y1 - y0 + 1)); k = np.linspace(0, 1, y1 - y0 + 1); ww = w * (1.25 - .55 * k + .45 * np.exp(-((k - .985) / .02) ** 2) * min(1, 60 / max(L, 1)) * 3)
            for j, y in enumerate(range(y0, y1)):
                a, b = int(x[j] - ww[j] - 2), int(x[j] + ww[j] + 3); a = max(a, 0); b = min(b, s.shape[1])
                if b > a: q = np.arange(a, b); A[y, a:b] = np.maximum(A[y, a:b], np.clip(ww[j] - np.abs(q - x[j]) + .5, 0, 1))
        s.over(color, blur(A, .5) * .95)


# ---- Shapes ----
def outline(pts, wob=0.0, seed=0, fine=.6):
    """Corners (x, y, radius) to a closed line, drawn with a slightly unsure hand."""
    n = len(pts); P = [np.array(p[:2], 'f8') for p in pts]; out = []
    for i in range(n):
        p, a, b, r = P[i], P[i - 1], P[(i + 1) % n], pts[i][2] if len(pts[i]) > 2 else 0; u, v = a - p, b - p; lu, lv = np.hypot(*u), np.hypot(*v); c = min(r, lu * .5, lv * .5)
        if c < .3: out.append(p); continue
        s, e = p + u / lu * c, p + v / lv * c
        for t in np.linspace(0, 1, 9): out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e)
    q = []
    for i in range(len(out)):
        a, b = out[i], out[(i + 1) % len(out)]; k = max(1, int(np.hypot(*(b - a)) / fine)); q += [a + (b - a) * t for t in np.arange(k) / k]
    q = np.array(q)
    if wob: r = np.random.default_rng(seed); f = r.uniform(.03, .09, (3, 2)); o = r.uniform(0, 7, (3, 2)); q = q + wob * sum(np.sin(q[:, ::-1] * f[k] + o[k]) for k in range(3)) / 1.6
    return q


def curve(pts, n=26):
    """A smooth line through points (x, y, width factor)."""
    P = np.array([(*p[:2], p[2] if len(p) > 2 else 1) for p in pts], 'f8'); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(P) - 2):
        t = np.linspace(0, 1, n, endpoint=False)[:, None]; a, b, c, d = P[i - 1:i + 3]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack(out + [P[-2:-1]])


# The big letters: corners (x, y, radius), a hundred high, some with holes
BLOCK = {
    'G': ([(98, 110, 0), (87, 66, 1), (62, 74, 8), (45, 71, 14), (35, 50, 22), (43, 31, 14), (60, 27, 5), (63, 38, 2), (47, 41, 0), (43, 62, 0), (103, 57, 1), (97, 14, 14), (84, -14, 0), (66, 1, 10), (26, -4, 24), (0, 26, 26), (3, 74, 28), (36, 102, 24)], []),
    'R': ([(-16, 107, 0), (72, 102, 26), (98, 76, 24), (77, 50, 7), (114, -14, 0), (68, -4, 2), (50, 31, 4), (43, 29, 1), (41, -4, 0), (0, -16, 0), (12, 30, 10), (8, 77, 3), (-12, 75, 0)], [[(39, 80, 2), (56, 79, 9), (62, 69, 9), (54, 58, 8), (41, 56, 2)]]),
    'U': ([(-12, 95, 0), (32, 112, 0), (29, 68, 8), (33, 40, 16), (48, 30, 16), (62, 40, 16), (64, 72, 8), (56, 105, 0), (108, 99, 0), (96, 66, 8), (98, 26, 26), (76, -7, 28), (26, -9, 30), (0, 24, 26), (3, 71, 4), (-15, 70, 0)], []),
    'S': ([(100, 114, 0), (85, 65, 0), (57, 78, 10), (42, 70, 8), (48, 61, 10), (87, 53, 26), (99, 20, 26), (70, -8, 28), (16, -10, 6), (-22, -20, 0), (2, 32, 0), (42, 23, 8), (57, 28, 8), (51, 37, 10), (13, 46, 24), (1, 76, 24), (26, 102, 26), (70, 99, 10)], []),
}


def place(char, x, y, k, turn=0, lean=0, table=None, seed=1):
    """A letter on the wall: foot at x, y, height k metres, turned in degrees. Returns outer line and holes in metres."""
    o, h = (table or BLOCK)[char]; c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    def f(p): q = outline(p, 1.1, seed) / 100 * k; q[:, 0] += q[:, 1] * lean; return np.stack([x + q[:, 0] * c - q[:, 1] * s, y + q[:, 0] * s + q[:, 1] * c], 1)
    return f(o), [f(p) for p in h]


def shift(m, dx, dy):
    """Move a picture by whole points, filling with nothing."""
    o = np.zeros_like(m); h, w = m.shape[:2]; o[max(0, dy):min(h, h + dy), max(0, dx):min(w, w + dx)] = m[max(0, -dy):min(h, h - dy), max(0, -dx):min(w, w - dx)]; return o


def block(W, m, dx, dy, tones, n=48):
    """The body behind the letters, drawn out towards (dx, dy) metres. Each side gets its tone from where it faces."""
    d = blur(W.dist(m), 4); gy, gx = np.gradient(d); l = np.hypot(gx, gy) + 1e-6; nx, ny = gx / l, -gy / l; best = np.zeros(m.shape, bool); tone = np.zeros(m.shape, 'f4'); deep = np.zeros(m.shape, 'f4'); done = m.copy()
    for i in range(1, n + 1):
        k = i / n; X, Y = int(dx * k * PPM), int(-dy * k * PPM); s = shift(m, X, Y); new = s & ~done
        if new.any(): t = shift(nx, X, Y) * .35 - shift(ny, X, Y) * .65; tone[new] = t[new]; deep[new] = k; done |= new; best |= new
    a, b = tones; t = np.clip(blur(tone, 5) * .5 + .5, 0, 1); return done, best, (a * (1 - t[..., None]) + b * t[..., None]) * (1 - .55 * deep[..., None]), deep


def star(W, x, y, r, color=(1, 1, 1)):
    """A glint: two thin crossing strokes and a soft middle."""
    Y, X = np.mgrid[0:W.shape[0], 0:W.shape[1]].astype('f4') / PPM; dx, dy = np.abs(X - x), np.abs(W.h - Y - y); a = np.maximum(np.clip(1 - dx / r, 0, 1) ** 2 * step(.012, .003, dy + .012 * dx / r), np.clip(1 - dy / r, 0, 1) ** 2 * step(.012, .003, dx + .012 * dy / r)); W.over(color, np.maximum(a, .75 * np.exp(-(dx ** 2 + dy ** 2) / (r * .17) ** 2)))


def letters(W, shapes, order, fill, body=(.17, -.13), tones=('#0d0a18', '#53308f'), line='#050507', halo='#d9e6ff', edge=.030, rim=.062, glint=.96, shade='#1b1747'):
    """A painted name: body, outlines, fill and light, letter over letter. `fill(W, t, d)` gives the colour at height t (0-1) and distance d."""
    masks = [W.mask([o], h) for o, h in shapes]; m = np.logical_or.reduce(masks); full, side, tone, deep = block(W, m, *body, (col(tones[0]), col(tones[1])))
    d = W.dist(full, .010, .20)
    if halo: W.over(col(halo), W.spray(d - rim, .010, .05, .30) * .93)
    W.over(col(line), W.spray(d - .020, .004, .012, .2)); W.over(tone, side * step(.004, -.004, W.dist(side) + .012)); Y = (W.shape[0] - np.mgrid[0:W.shape[0], 0:W.shape[1]][0].astype('f4')) / PPM
    for i in order:
        D = W.dist(masks[i], .004, .10); W.over(col(line), W.spray(D - edge, .0035, .010, .25)); o = shapes[i][0]; lo, hi = o[:, 1].min(), o[:, 1].max(); inside = step(.003, -.003, D + .006); W.over(fill(W, (Y - lo) / (hi - lo), D), inside * (1 - .12 * np.clip(noise(W.shape, .16 * PPM, W.next(), 2), 0, 1)))
        # The hand comes back for the edges: shade low on the right, a white line high on the left
        gy, gx = np.gradient(blur(D, 4)); l = np.hypot(gx, gy) + 1e-6; W.over(col(shade), inside * step(-.11, -.012, D) * step(.35, .8, (gx * .55 + gy * .83) / l) * .7)
        if glint: W.over((1, 1, 1), step(.0062, .0025, np.abs(D + .040 + .003 * W.rough)) * step(.55, .85, (-gx * .75 - gy * .66) / l) * step(-.25, .15, noise(W.shape, .22 * PPM, W.next(), 1)) * glint)
    return d


def ramp(stops): return lambda t: np.stack([np.interp(t, [q[0] for q in stops], [col(q[1])[c] for q in stops]) for c in range(3)], -1).astype('f4')


def grus():
    """The big piece on the long wall: chrome letters over violet, black outline, a pale line around it all."""
    W = Wall(6.6, 2.62, 11); K = 1.42; shapes = [place(*q, seed=i + 3) for i, q in enumerate([('G', .82, .60, K * 1.08, 3, .02), ('R', 2.12, .62, K, -2, .0), ('U', 3.36, .60, K, 2.5, .02), ('S', 4.62, .64, K * 1.10, -3, .02)])]
    # Clouds behind, sprayed from far away
    for x, y, r, c, a in ((1.0, 1.1, 1.15, '#0b0818', .97), (2.6, 1.4, 1.25, '#0c0a20', .97), (4.2, 1.25, 1.25, '#0b0818', .97), (5.5, 1.3, 1.05, '#0c0a20', .97), (3.4, .55, .9, '#08060f', .95), (.62, 1.75, .48, '#3a2a86', .75), (6.0, .72, .45, '#3a2a86', .7), (3.3, 2.25, .46, '#26407c', .6)): f = W.fog(x, y, r); W.over(col(c), a * step(.30, .72, f + .05 * W.rough) + .10 * f)
    # Chrome: pale sky, a dark uneven horizon, light ground below it
    c = ramp([(0, '#e6ebf4'), (.13, '#b9c2d6'), (.30, '#666f9a'), (.44, '#231d4a'), (.468, '#0b0820'), (.482, '#fbfdff'), (.58, '#dfe5ee'), (.78, '#98a6bd'), (1.0, '#3a4a70')])
    def fill(W, t, D): return c(t + .035 * noise(W.shape, .42 * PPM, W.next(), 2) + .008 * noise(W.shape, .07 * PPM, W.next(), 1)) * (1 + .05 * noise(W.shape, .03 * PPM, W.next(), 2) + .05 * noise(W.shape, .3 * PPM, W.next(), 1))[..., None]
    d = letters(W, shapes, [1, 3, 0, 2], fill); W.drips(d - .062, 9, col('#c8d6f0') * .9, (.10, .42), (.003, .0055)); W.drips(d - .020, 8, col('#07060c'), (.06, .30))
    for x, y, r in ((1.02, 2.02, .17), (4.02, 2.12, .13), (6.0, 2.12, .20)): star(W, x, y, r)
    return W


ART['grus'] = grus

# Sharp letters: the A and K of thunder
BLOCK['A'] = ([(-16, -16, 0), (30, 103, 2), (70, 108, 2), (112, -18, 0), (73, -4, 1), (65, 21, 1), (37, 19, 1), (29, -5, 0)], [[(43, 43, 0), (59, 44, 0), (51, 74, 1)]])
BLOCK['K'] = ([(-10, 104, 0), (38, 112, 0), (34, 66, 0), (67, 110, 0), (110, 104, 0), (64, 55, 2), (116, -18, 0), (72, -6, 0), (38, 35, 2), (42, -4, 0), (-2, -16, 0), (7, 40, 6), (2, 76, 2)], [])
BLOCK['o'] = ([(10, 50, 0), (30, 92, 0), (78, 100, 0), (96, 46, 0), (74, 4, 0), (26, 0, 0)], [[(38, 42, 0), (52, 70, 0), (66, 46, 0), (52, 26, 0)]])   # the ring on top

# Fat round letters, as the path of their spine: x, y
SPINE = {
    'U': [[(12, 90), (9, 42), (24, 12), (54, 9), (76, 24), (82, 56), (78, 92)]], 'N': [[(12, 6), (16, 50), (14, 90)], [(16, 86), (46, 50), (74, 12)], [(76, 10), (74, 50), (80, 94)]], 'D': [[(14, 10), (12, 90)], [(10, 88), (56, 86), (82, 52), (56, 14), (12, 10)]],
    'E': [[(74, 88), (22, 86), (12, 50), (20, 13), (76, 10)], [(16, 50), (64, 52)]], 'R': [[(14, 6), (14, 90)], [(12, 88), (62, 88), (72, 66), (54, 50), (18, 46)], [(38, 48), (60, 30), (82, 8)]], 'K': [[(12, 6), (15, 94)], [(76, 92), (46, 66), (20, 48)], [(36, 54), (58, 34), (82, 8)]],
    'V': [[(8, 92), (22, 44), (42, 10), (62, 46), (80, 94)]], 'Ä': [[(6, 8), (24, 54), (42, 90), (62, 52), (80, 8)], [(24, 34), (62, 36)], [(20, 122), (24, 122)], [(62, 124), (66, 124)]], 'L': [[(16, 92), (12, 44), (20, 13), (74, 10)]],
}
# The same for a quick hand with a fat cap: each stroke one movement
HAND = {
    'G': [[(92, 74, 1.1), (84, 98), (50, 104), (10, 72), (4, 26), (30, -6), (66, 2), (84, 40), (84, 40), (40, 48), (40, 48), (112, 56, .6)]], 'R': [[(26, 108, 1.2), (18, 46), (0, -22, .7)], [(-16, 78, 1.0), (30, 110), (84, 92), (60, 58), (14, 44, 1.1), (14, 44), (54, 22), (118, -30, .6)]],
    'U': [[(2, 92, 1.1), (18, 108), (14, 60), (12, 8), (38, -4), (70, 40), (84, 108), (84, 108, 1.1), (74, 40), (98, -20, .6)]], 'S': [[(116, 118, .7), (60, 104), (14, 74), (14, 74), (66, 52), (84, 28), (84, 28), (40, -4), (-34, -16, .6)]],
    'N': [[(-6, -22, .7), (14, 50), (22, 106), (22, 106), (40, 44), (62, -10), (62, -10), (76, 60), (104, 136, .6)]], 'O': [[(66, 96, 1.1), (30, 92), (4, 46), (24, 0), (66, 8), (82, 56), (52, 104), (14, 112, .7)]],
    'D': [[(22, 104, 1.2), (14, 44), (0, -10), (0, -10), (56, 6), (88, 50), (54, 98), (-26, 96, .6)]], 'E': [[(88, 112, .8), (40, 100), (10, 78), (44, 54, 1.1), (44, 54), (2, 30), (18, -4), (96, -8, .6)]], 'K': [[(24, 112, 1.2), (14, 46), (-6, -26, .7)], [(96, 116, .8), (52, 74), (12, 48, 1.1), (12, 48), (56, 20), (116, -28, .6)]],
    'V': [[(-10, 88, .9), (8, 106, 1.1), (22, 48), (36, -8, 1.1), (36, -8), (62, 56), (106, 126, .6)]], 'A': [[(-26, -24, .7), (20, 44), (52, 112, 1.1), (52, 112), (60, 50), (82, -20, .8)], [(-20, 22, 1.0), (40, 36), (124, 22, .6)]], 'L': [[(26, 110, 1.2), (12, 48), (6, 0), (6, 0, 1.1), (50, -8), (108, 10, .6)]],
    '1': [[(-8, 66, .8), (36, 106, 1.1), (36, 106), (28, 48), (20, -14, .8)]], '7': [[(-10, 84, 1.0), (36, 98), (96, 92, 1.1), (96, 92), (54, 42), (28, -20, .7)], [(18, 40, .9), (88, 52, .6)]], '3': [[(0, 94, 1.0), (56, 108), (72, 80), (24, 56, 1.1), (24, 56), (80, 40), (62, -2), (-16, -8, .7)]], '0': [[(58, 104, 1.1), (18, 84), (4, 36), (28, -4), (66, 14), (76, 66), (44, 106), (12, 104, .7)]], '6': [[(88, 114, .8), (34, 80), (4, 30), (28, -6), (72, 10), (62, 48), (4, 26, .8)]],
    '°': [[(58, 134), (40, 126), (50, 116), (68, 122), (58, 135)]], '¨': [[(30, 134, 1.2), (36, 124)], [(76, 134, 1.2), (82, 124)]],
}
HAND['Å'], HAND['Ä'] = HAND['A'] + HAND['°'], HAND['A'] + HAND['¨']


def strokes(W, paths, r):
    """What a cap of radius r metres covers along the paths (metres, with a width factor)."""
    im = Image.new('L', W.shape[::-1], 0); d = ImageDraw.Draw(im)
    for p in paths:
        q = curve(p, 40)
        for a, b in zip(q[:-1], q[1:]):
            for t in np.linspace(0, 1, max(2, int(np.hypot(*(b - a)[:2]) * PPM / 2))): x, y, w = a + (b - a) * t; R = r * w * PPM; d.ellipse((x * PPM - R, (W.h - y) * PPM - R, x * PPM + R, (W.h - y) * PPM + R), fill=255)
    return np.asarray(im) > 127


def word(text, x, y, k, gap=.74, turn=0, lean=.12, seed=1, table=None, wide=1.0):
    """The strokes of a word, foot at x, y, letters k metres high, as a hand spaces them."""
    r = np.random.default_rng(seed); out = []; c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); at = 0
    for ch in text:
        kk = k * r.uniform(.92, 1.10); up = r.uniform(-.05, .05) * k
        for p in (table or HAND)[ch]: out.append([(x + (at + (px * wide + lean * py) / 100 * kk) * c - (py / 100 * kk + up) * s, y + (at + (px * wide + lean * py) / 100 * kk) * s + (py / 100 * kk + up) * c, w[0] if w else 1) for px, py, *w in p])
        at += k * gap * (.55 if ch == '1' else 1) * r.uniform(.95, 1.05) * wide
    return out


def tag(W, text, x, y, k, color, cap=.020, turn=3, lean=.16, seed=1, gap=.70, under=1, run=5, soft=.007):
    """A name written in one go: strokes, a line below, drips."""
    p = word(text, x, y, k, gap, turn, lean, seed); n = len(text) * k * gap; t = math.radians(turn); at = lambda a, b: (x + a * math.cos(t) - b * math.sin(t), y + a * math.sin(t) + b * math.cos(t))
    if under == 1: p.append([(*at(-.05 * n, -.26 * k), 1), at(.45 * n, -.20 * k), (*at(1.05 * n, -.30 * k), .6)])
    if under == 2: p.append([(*at(-.02 * n, -.22 * k), 1), at(.5 * n, -.14 * k), (*at(1.02 * n, -.18 * k), 1.1), at(.45 * n, -.36 * k), (*at(.75 * n, -.42 * k), .6)])
    if under == 3: p += [[(*at(1.02 * n, -.10 * k), 1.2), (*at(1.03 * n, -.12 * k), 1.2)], [(*at(1.10 * n, -.02 * k), 1.2), (*at(1.11 * n, -.04 * k), 1.2)]]
    d = W.dist(strokes(W, p, cap), .0015, .03); a = W.spray(d, soft, cap * 1.1, .34); W.over(col(color), a * (.93 + .07 * noise(W.shape, .05 * PPM, W.next(), 2))); W.drips(d, run, col(color), (.05, .45), (.0022, .0042)); return d


def roller(W, x, y, w, h, color, cover=.94, seed=1, wide=.24, up=False):
    """Emulsion rolled on: lanes with ragged ends, thin streaks, a fat edge between the lanes."""
    r = np.random.default_rng(seed); Y, X = np.mgrid[0:W.shape[0], 0:W.shape[1]].astype('f4') / PPM; Y = W.h - Y; A = np.zeros(W.shape, 'f4'); a, b, wa, wb = (X, Y, w, h) if up else (Y, X, h, w); a0, b0 = (x, y) if up else (y, x); n = max(1, round(wa / wide)); lane = wa / n; grain = noise(W.shape, .012 * PPM, W.next(), 2)
    for i in range(n):
        c = a0 + (i + .5) * lane + r.uniform(-.012, .012); e0, e1 = b0 + r.uniform(-.09, .05), b0 + wb + r.uniform(-.05, .09); ragged = .010 * grain; k = step(lane * .53, lane * .50, np.abs(a - c) + ragged * .4) * step(e0 - .015, e0 + .015, b + ragged * 2) * step(e1 + .015, e1 - .015, b + ragged * 2); dry = np.clip(1.25 - .35 * np.abs(b - (e0 + e1) / 2) / wb + .30 * grain, 0, 1); A = np.maximum(A, k * dry * r.uniform(.93, 1)); A = np.maximum(A, .0 * k)
    W.over(col(color) * 1.0, A * cover)


def bubble(W, text, x, y, k, fill, line, halo, seed=2, fat=.215, gap=.70, edge=.028, body=(.09, -.08), turn=2, run=6):
    """A throw-up: fat soft letters, two colours, done in a minute."""
    r = np.random.default_rng(seed); sh = []
    for i, ch in enumerate(text): p = word(ch, x + i * k * gap * math.cos(math.radians(turn)), y + i * k * gap * math.sin(math.radians(turn)) + r.uniform(-.05, .05) * k, k * r.uniform(.95, 1.08), 1, turn + r.uniform(-5, 5), .03, seed + i, SPINE); m = strokes(W, p, fat * k); g = blur(m.astype('f4'), .055 * k * PPM); sh.append(g > .5)
    m = np.logical_or.reduce(sh); full, side, tone, deep = block(W, m, *body, (col(line), col(line)), 30); d = W.dist(full, .006, .2)
    if halo: W.over(col(halo), W.spray(d - .055, .012, .05, .4) * .9)
    W.over(col(line), W.spray(d - .016, .006, .02, .35)); Y = (W.shape[0] - np.mgrid[0:W.shape[0], 0:W.shape[1]][0].astype('f4')) / PPM; order = list(range(0, len(text), 2)) + list(range(1, len(text), 2))
    for i in order:
        D = W.dist(sh[i], .004, .12); W.over(col(line), W.spray(D - edge, .005, .015, .3)); X = np.mgrid[0:W.shape[0], 0:W.shape[1]][1].astype('f4') / PPM; hatch = step(-.1, .7, noise(W.shape, .35 * PPM, W.next(), 1)); inside = step(.004, -.004, D + .004); lanes = np.abs(((X * .55 + Y * (.9 if i % 2 else -.9) + .02 * noise(W.shape, .3 * PPM, W.next(), 1)) / .075) % 2 - 1) ** 2; W.over(col(fill), inside * np.clip(.985 - .30 * lanes * hatch + .02 * noise(W.shape, .03 * PPM, W.next(), 3), 0, 1)); gy, gx = np.gradient(blur(D, 5)); l = np.hypot(gx, gy) + 1e-6
        W.over((1, 1, 1), step(.008, .003, np.abs(D + .05 * k + .003 * W.rough)) * step(.6, .9, (-gx * .75 - gy * .66) / l) * step(-.1, .2, noise(W.shape, .2 * PPM, W.next(), 1)) * .8)
        # Small slits where a letter has its hole
        for cx, cy, ux, uy in {'D': [(.44, .50, .05, .12)], 'R': [(.40, .69, .10, .03)], 'Ä': [(.42, .56, .02, .09)], 'E': [(.62, .70, .22, .02), (.62, .31, .22, .01)], 'K': [(.60, .74, .10, .12), (.52, .16, .03, .12)]}.get(text[i], []): bx, by = x + i * k * gap * math.cos(math.radians(turn)), y + i * k * gap * math.sin(math.radians(turn)); q = strokes(W, [[(bx + (cx - ux) * k, by + (cy - uy) * k), (bx + (cx + ux) * k, by + (cy + uy) * k)]], .026 * k); W.over(col(line), W.spray(W.dist(q, .003), .005, .012, .2))
    W.drips(d - .016, run, col(line), (.08, .5), (.003, .006)); return d


def under():
    W = Wall(4.7, 1.9, 21); f = W.fog(2.1, .9, 1.5); W.over(col('#0c0d12'), .55 * step(.35, .8, f)); bubble(W, 'UNDER', .55, .48, .98, '#c9cdd4', '#07070a', None, 4); tag(W, 'NORD', 4.0, 1.62, .15, '#c9cdd4', .010, 4, seed=3, run=2); return W


def kvall():
    W = Wall(4.4, 2.0, 31); roller(W, .18, .22, 3.6, 1.45, '#4a4d50', .8, 3); bubble(W, 'KVÄLL', .50, .42, .94, '#16161b', '#dfe3ea', None, 8, edge=.026, body=(-.08, -.09)); tag(W, 'GRUS', .22, 1.66, .20, '#0a0a0c', .011, 2, seed=8, run=3); return W


def aska():
    """Thunder: sharp letters burning from white to dark red, with a bolt through them."""
    W = Wall(5.0, 2.2, 41); K = 1.18; S = [place('A', .55, .42, K, 3, .0, seed=1), place('S', 1.62, .46, K * .98, -3, .0, seed=2), place('K', 2.52, .42, K * 1.02, 2, .02, seed=3), place('A', 3.42, .46, K, -4, .0, seed=4)]; o, h = place('o', .92, 1.68, .30, 8); S[0] = (S[0][0], S[0][1]); S.append((o, h))
    for x, y, r, c, a in ((.9, 1.0, .95, '#0a0909', .97), (2.2, 1.1, 1.0, '#0c0808', .97), (3.5, 1.0, .95, '#0a0909', .97), (1.0, 1.5, .5, '#3a0a10', .7), (3.9, .7, .4, '#3a0a10', .7)): f = W.fog(x, y, r); W.over(col(c), a * step(.30, .72, f + .05 * W.rough) + .08 * f)
    c = ramp([(0, '#0d0405'), (.20, '#3d060b'), (.42, '#9c1420'), (.60, '#c9606a'), (.76, '#d9cfd0'), (1, '#f4f2ee')])
    def fill(W, t, D): return c(t + .06 * noise(W.shape, .25 * PPM, W.next(), 2)) * (1 + .06 * noise(W.shape, .03 * PPM, W.next(), 2))[..., None]
    d = letters(W, S, [1, 3, 4, 0, 2], fill, (-.13, -.11), ('#050404', '#2b2d33'), '#060505', '#e9e4da', .026, .052, .9, '#3a0503')
    b = outline([(2.62, 2.12, 0), (1.92, 1.06, 0), (2.24, 1.12, 0), (1.70, .18, 0), (2.62, 1.26, 0), (2.30, 1.22, 0), (3.02, 2.10, 0)], fine=.02); D = W.dist(W.mask([b]), .003, .1); W.over(col('#060505'), W.spray(D - .028, .004, .012, .2)); W.over(col('#fff8df'), W.spray(D, .004, .02, .2)); W.over(col('#b9c2d6'), step(-.0, -.05, D) * .7)
    W.drips(d - .05, 7, col('#e9e4da'), (.08, .4)); W.drips(d - .02, 8, col('#060505'), (.05, .3)); return W


def nord():
    """Rolled on with emulsion from a ladder, two metres high, meant to be read from the street."""
    W = Wall(6.8, 2.4, 51); k = .0205; w = .34
    def bar(ax, ay, bx, by, wide=w, seed=0):
        a, b = np.array([ax, ay], 'f8'), np.array([bx, by], 'f8'); u = (b - a) / np.hypot(*(b - a)); n = np.array([-u[1], u[0]]) * wide / 2; return outline([(*(a + n), .03), (*(b + n), .03), (*(b - n), .03), (*(a - n), .03)], .012, seed, .03)
    L, y0, y1 = [], .28, 2.14
    x = .35; L += [bar(x + w / 2, y0, x + w / 2, y1, seed=1), bar(x + .12, y1 - .03, x + 1.24, y0 + .05, seed=2), bar(x + 1.22, y0, x + 1.22, y1, seed=3)]
    x = 1.98; L += [bar(x + w / 2, y0, x + w / 2, y1, seed=4), bar(x + 1.18, y0, x + 1.18, y1, seed=5), bar(x, y1 - w / 2, x + 1.35, y1 - w / 2, seed=6), bar(x, y0 + w / 2, x + 1.35, y0 + w / 2, seed=7)]
    x = 3.60; L += [bar(x + w / 2, y0, x + w / 2, y1, seed=8), bar(x, y1 - w / 2, x + 1.25, y1 - w / 2, seed=9), bar(x + 1.08, y1, x + 1.08, 1.10, seed=10), bar(x, 1.16, x + 1.25, 1.16, .30, 11), bar(x + .52, 1.10, x + 1.20, y0, seed=12)]
    x = 5.12; L += [bar(x + w / 2, y0, x + w / 2, y1, seed=13), bar(x, y1 - w / 2, x + 1.18, y1 - w / 2, seed=14), bar(x, y0 + w / 2, x + 1.18, y0 + w / 2, seed=15), bar(x + 1.12, y0 + .20, x + 1.12, y1 - .20, seed=16)]
    m = W.mask(L); d = W.dist(m, .010, .10); g = noise(W.shape, .012 * PPM, 5, 2); lanes = np.sin(np.mgrid[0:W.shape[0], 0:W.shape[1]][1] / PPM * 2 * np.pi / .115 + 1.5 * noise(W.shape, .5 * PPM, 9, 1)); W.over(col('#c4c2b8'), step(.006, -.006, d + .005 * g) * np.clip(.93 + .10 * g + .07 * lanes, 0, 1)); W.drips(d, 26, col('#c4c2b8') * .95, (.08, .55), (.003, .007)); return W


def pillar(number, tags=(), band='#1c2b3b', seed=61, k=.40):
    """One side of a pillar: a painted band, the number of the bay stencilled on, and what others left there."""
    W = Wall(.60, 2.60, seed); Y, X = np.mgrid[0:W.shape[0], 0:W.shape[1]].astype('f4') / PPM; Y = W.h - Y; g = noise(W.shape, .05 * PPM, W.next(), 4); chip = noise(W.shape, .13 * PPM, W.next(), 5) + .28 * noise(W.shape, .012 * PPM, W.next(), 2); worn = step(-.50, -.44, chip + .55 * step(.0, .5, Y) - .30 * step(.10, .0, np.minimum(X, .6 - X)) - .15)
    if band: W.over(col(band) * (1 + .10 * g)[..., None], step(1.215, 1.205, Y + .004 * g) * worn * .95); W.over(col('#c9c7bd') * (1 + .08 * g)[..., None], step(.004, .0, np.abs(Y - 1.245) - .030) * worn * .92)
    if number:
        n = len(number); P = []; bars = {'1': [[(.28, .82), (.52, 1.0), (.52, 0)]], '7': [[(.08, .92), (.92, .92), (.40, 0)]], '3': [[(.10, .92), (.90, .92), (.90, .52), (.34, .52)], [(.90, .52), (.90, .08), (.10, .08)]], '0': [[(.12, .10), (.12, .92), (.88, .92), (.88, .08), (.12, .08)]], '6': [[(.90, .80), (.90, .92), (.10, .92), (.10, .08), (.90, .08), (.90, .54), (.10, .54)]]}; im = Image.new('L', W.shape[::-1], 0); q = ImageDraw.Draw(im); w = k * .52
        for i, ch in enumerate(number):
            x0 = .30 - n * w * .5 - (n - 1) * .012 + i * (w + .024)
            for p in bars[ch]: q.line([((x0 + a * w) * PPM, (W.h - 1.56 - b * k) * PPM) for a, b in p], fill=255, width=int(.052 * PPM), joint='curve')
        m = np.asarray(im) > 127; bridge = np.abs(Y - 1.56 - k * .30) < .007; d = W.dist(m & ~bridge, .001, .05); W.over(col('#d8d6cc'), W.spray(d, .003, .012, .25) * step(-.72, -.66, chip) * .93)
    for t in tags: tag(W, *t[:5], **t[5])
    return W


for n, a in {'p17': ('17', [('NORD', .06, .88, .13, '#c7ccd6', dict(cap=.0085, turn=6, seed=4, run=3))], '#1c2b3b', 61), 'p30': ('30', [('ÅSKA', .05, .52, .14, '#0a0a0c', dict(cap=.0095, turn=-4, seed=5, run=4, under=2)), ('6', .40, .92, .16, '#d6d9e0', dict(cap=.008, seed=2, run=2, under=0))], '#1c2b3b', 63), 'p6': ('6', [('GRUS', .05, .74, .145, '#d6d9e0', dict(cap=.010, turn=5, seed=11, run=5, under=2))], '#1c2b3b', 86), 'p0': ('', [('UNDER', .04, 1.52, .125, '#0a0a0c', dict(cap=.0085, turn=8, seed=6, run=4)), ('17', .14, .50, .26, '#c7ccd6', dict(cap=.012, turn=-5, seed=7, run=4, under=1)), ('KVÄLL', .05, 2.02, .11, '#8d1f2a', dict(cap=.0075, turn=3, seed=9, run=3))], '#1c2b3b', 67)}.items(): ART[n] = (lambda a: lambda: pillar(a[0], a[1], a[2], a[3]))(a)


def tags():
    """A corner where everybody signs, over a patch somebody painted grey."""
    W = Wall(4.0, 2.1, 71); roller(W, .25, .35, 1.9, 1.1, '#5d5f60', .92, 5); roller(W, 2.3, .15, 1.4, 1.5, '#6b6a66', .85, 6, up=True); tag(W, 'GRUS', .42, .72, .44, '#0a0a0c', .024, 5, seed=2, under=2, run=9); tag(W, 'NORD', 2.22, 1.28, .34, '#d7dae2', .017, -3, seed=5, run=6); tag(W, 'KVÄLL', 2.30, .50, .30, '#3a2a86', .017, 6, seed=9, run=6); tag(W, '17', .30, 1.52, .34, '#a7151f', .019, -4, seed=3, under=0, run=5); tag(W, 'UNDER', 1.00, 1.62, .24, '#0a0a0c', .013, 3, seed=12, run=4); tag(W, 'ÅSKA', 1.45, .30, .20, '#d7dae2', .011, 2, seed=14, under=3, run=3); tag(W, '30', 3.45, .95, .26, '#0a0a0c', .015, 4, seed=7, under=0, run=4); return W


ART.update(under=under, kvall=kvall, aska=aska, nord=nord, tags=tags)


def concrete(shape, ppm):
    n = lambda s, k: noise(shape, s * ppm, k, 3); return (np.array([.20, .20, .195]) * (1 + .18 * n(.8, 1) + .10 * n(.05, 2) + .10 * n(.008, 3))[..., None]).astype('f4')


def shown(W, k=2):
    x = W.rgb + concrete(W.shape, PPM) * (1 - W.a[..., None]); h, w = x.shape[0] // k * k, x.shape[1] // k * k; x = x[:h, :w].reshape(h // k, k, w // k, k, 3).mean((1, 3)); return Image.fromarray((np.clip(x, 0, 1) ** (1 / 2.2) * 255).astype('u1'))


def aged(W, k):
    """Bring a picture down to k points per metre, with what years on a car park wall take away. Colour and cover."""
    n = PPM / k; h, w = round(W.h * k), round(W.w * k); f = lambda x: np.asarray(Image.fromarray(x.astype('f4')).resize((w, h), Image.BOX)); chip = noise(W.shape, .20 * PPM, W.next(), 5) + .22 * noise(W.shape, .010 * PPM, W.next(), 2); a = W.a * step(-.86, -.78, chip) * (.97 - .06 * np.clip(noise(W.shape, .9 * PPM, W.next(), 2), 0, 1)); A = f(a); rgb = np.stack([f(W.rgb[..., c] * (a / np.maximum(W.a, 1e-4)))for c in range(3)], -1)
    near = np.stack([blur(rgb[..., c], 3) for c in range(3)], -1) / np.maximum(blur(A, 3), 1e-3)[..., None]; return np.where(A[..., None] > .02, rgb / np.maximum(A, .02)[..., None], near), A


def main(k=270, side=2560):
    """All pictures side by side in one. What is only seen from afar gets fewer points."""
    from garage import skyline
    ks = {n: k * dict(nord=.5).get(n, 1) for n in ART}; P = {n: aged(f(), ks[n]) for n, f in ART.items()}; at, top = skyline([(a.shape[1] + 4, a.shape[0] + 4) for _, a in P.values()], side); H = math.ceil((top + 4) / 64) * 64; S = np.zeros((H, side, 4)); out = {}; os.makedirs('.cache/garage', exist_ok=True)
    for (n, (rgb, a)), (x, y) in zip(P.items(), at): h, w = a.shape; x += 2; y += 2; rgb = np.clip(rgb, 0, 1); S[y:y + h, x:x + w, :3] = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - .055); S[y:y + h, x:x + w, 3] = a; out[n] = dict(at=[(x + .5) / side, 1 - (y + h - .5) / H, (w - 1) / side, (h - 1) / H], size=[w / ks[n], h / ks[n]])
    Image.fromarray((S * 255 + .5).astype('u1')).save('.cache/garage/art.png'); json.dump(out, open('.cache/garage/art.json', 'w')); print('art', side, H)


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == 'all': [shown(ART[n](), 3).save(sys.argv[2].replace('.png', f'_{n}.png')) for n in sys.argv[3:] or ART]
    elif len(sys.argv) > 2: shown(ART[sys.argv[1]](), int((sys.argv[3:] or [4])[0])).save(sys.argv[2])
    else: main()
