"""
Textures of the walls, rails, rocks and houses beside the mountain roads, from Poly Haven sources (CC0) into public/assets/alps.

    python tools/assets/alps.py [stone] [rock] [house] [metal]     textures; first
    python tools/blender/alps.py                                   things.glb and things.json, needs the atlas table and height maps written here
    python tools/assets/alps.py pack                               copies them to public/assets/alps
    python tools/assets/alps.py larch                              twigs for `trees.py larch`; then `pack.py trees`

Colour in <name>.webp, normal x, normal y (up is up) and roughness in <name>_n.webp. All four wrap to the sides. Where each part of a
texture lies and how many metres it shows is written to .cache/build/alps/atlas.json.
"""
import glob, json, math, os, shutil, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
S, B, O = '.cache/src/tex/', '.cache/build/alps/', 'public/assets/alps/'
os.makedirs(B, exist_ok=True); os.makedirs(O, exist_ok=True)
LUM = np.array([.2126, .7152, .0722], 'f')
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype('f')
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def mix(a, b, t): return a + (b - a) * t
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(h, w, size, seed, stretch=1.0, power=1.7):
    """Cloudy noise that wraps, 0 to 1 with a mean of a half. `size`: largest blobs in pixels, `stretch` > 1 draws it out downwards."""
    r = np.random.default_rng(seed); fy, fx = np.fft.fftfreq(h)[:, None] * stretch, np.fft.rfftfreq(w)[None]; f = np.hypot(fy, fx); a = 1 / np.maximum(f, 1 / size) ** power; a[0, 0] = 0
    n = np.fft.irfft2(np.fft.rfft2(r.standard_normal((h, w))) * a, (h, w)); return np.clip(.5 + n / n.std() * .18, 0, 1).astype('f')
class Tex:
    """Colour (linear), normal x and y (-1 to 1), roughness, occlusion and height of a piece of surface, all the same size."""
    def __init__(s, d, n, r, a, h): s.d, s.n, s.r, s.a, s.h = d, n, r, a, h
    def each(s, f): return Tex(*[f(x) for x in (s.d, s.n, s.r, s.a, s.h)])
    def roll(s, x=0, y=0): return s.each(lambda v: np.roll(v, (y, x), (0, 1)))
    def cut(s, x, y, w, h): i, j = np.arange(y, y + h) % s.h.shape[0], np.arange(x, x + w) % s.h.shape[1]; return s.each(lambda v: v[i][:, j])
    def flip(s): t = s.each(lambda v: v[:, ::-1].copy()); t.n[..., 0] *= -1; return t
    def turn(s): t = s.each(lambda v: np.rot90(v).copy()); t.n = np.stack([-t.n[..., 1], t.n[..., 0]], -1); return t
    def tone(s, mean, grey=0.0, tint=None, contrast=1.0):
        """Brings the average to `mean`, takes `grey` of the hue out and leans it to `tint`."""
        y = s.d @ LUM; d = s.d * (1 - grey) + y[..., None] * grey
        if tint is not None: m = d.reshape(-1, 3).mean(0); t = np.array(tint, 'f'); d = d / m * (t / (t @ LUM))
        d = d / (d @ LUM).mean(); y = np.maximum(d @ LUM, 1e-4)[..., None]; s.d = (d * y ** (contrast - 1)).astype('f'); s.d *= mean / (s.d @ LUM).mean(); return s
    def even(s, keep=.35, blob=110):
        y = s.d @ LUM; b = gaussian_filter(y, blob, mode='wrap'); s.d = s.d * ((b.mean() / b) ** (1 - keep))[..., None]; return s
def source(name, w, h):
    """A whole source, scaled to w x h pixels."""
    def im(m): return Image.open(next(iter(glob.glob(f'{S}{name}/{m}.*'))))
    def rgb(m): return np.asarray(im(m).convert('RGB').resize((w, h), Image.LANCZOS)).astype('f') / 255
    q = im('Displacement'); q = np.asarray(q).astype('f'); q = q[..., 0] if q.ndim == 3 else q; lo, hi = np.percentile(q, [.3, 99.7]); q = np.asarray(Image.fromarray(np.clip((q - lo) / (hi - lo), 0, 1)).resize((w, h), Image.BICUBIC)); arm = rgb('arm')
    return Tex(lin(rgb('Diffuse')), rgb('nor_gl')[..., :2] * 2 - 1, arm[..., 1], arm[..., 0], q)
def path(e):
    """Cheapest way down through a table of costs: one column per row."""
    c = e.copy(); H, W = c.shape
    for y in range(1, H): p = np.pad(c[y - 1], 1, constant_values=1e9); c[y] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
    x = int(c[-1].argmin()); out = np.empty(H, int)
    for y in range(H - 1, -1, -1): out[y] = x; lo = max(0, x - 1); x = lo + int(c[y - 1, lo:x + 2].argmin()) if y else x
    return out
def join(a, b, x, w, soft=2.5):
    """`a` to the left and `b` to the right of a cut that winds through the joints between x and x + w."""
    e = ((a.d[:, x:x + w] - b.d[:, x:x + w]) ** 2).sum(-1) * 6 + (a.h[:, x:x + w] - b.h[:, x:x + w]) ** 2 + .25 * np.maximum(a.h[:, x:x + w], b.h[:, x:x + w]) ** 2 + .002; p = path(e) + x
    k = np.clip((np.arange(a.h.shape[1])[None] - p[:, None]) / soft + .5, 0, 1).astype('f'); return Tex(*[u * (1 - (k if u.ndim == 2 else k[..., None])) + v * (k if u.ndim == 2 else k[..., None]) for u, v in zip((a.d, a.n, a.r, a.a, a.h), (b.d, b.n, b.r, b.a, b.h))])
def rubble(n):
    """The rubble wall without the lamp fitting that hangs on it at the right edge."""
    s = source('plaster_stone_wall_02', n, n); f = lambda v: int(v * n); y, h, w = f(.34), f(.16), f(.14); yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(yy, h - 1 - yy) / (h * .28), np.minimum(xx, w - 1 - xx) / (w * .28)); k = step(0, 1, e); t = s.roll(f(.07), 0); u = t.cut(f(.55), f(.60), w, h); o = t.cut(f(.93), y, w, h)
    for v, a, b in zip((t.d, t.n, t.r, t.a, t.h), (o.d, o.n, o.r, o.a, o.h), (u.d, u.n, u.r, u.a, u.h)): v[y:y + h, f(.93):f(.93) + w][:] = mix(a, b, k if a.ndim == 2 else k[..., None])[:, :n - f(.93)]
    return t
class Atlas:
    def __init__(s, name, w, h): s.name, s.w, s.h = name, w, h; s.t = Tex(np.full((h, w, 3), .2, 'f'), np.zeros((h, w, 2), 'f'), np.full((h, w), .8, 'f'), np.ones((h, w), 'f'), np.full((h, w), .5, 'f')); s.reg = {}
    def put(s, key, t, x, y, m=None, bump=1.0, cavity=.7):
        """`m`: metres the piece shows, across and up. `cavity`: how much of the occlusion goes into the colour, for sunlight does not see it."""
        h, w = t.h.shape; q = s.t; c = mix(1, np.clip(t.a, 0, 1), cavity)[..., None]; q.d[y:y + h, x:x + w] = t.d * c; q.n[y:y + h, x:x + w] = t.n * bump; q.r[y:y + h, x:x + w] = t.r; q.h[y:y + h, x:x + w] = t.h
        if m: s.reg[key] = dict(x=x / s.w, y=y / s.h, w=w / s.w, h=h / s.h, m=list(m))
    def save(s, q=86, qn=88):
        u = lambda v: np.uint8(np.clip(v, 0, 1) * 255 + .5); q8 = [(srgb(s.t.d), '.webp', q), (np.stack([s.t.n[..., 0] * .5 + .5, s.t.n[..., 1] * .5 + .5, s.t.r], -1), '_n.webp', qn)]
        for v, e, k in q8: Image.fromarray(u(v)).save(O + s.name + e, quality=k, method=5)
        f = B + 'atlas.json'; j = json.load(open(f)) if os.path.exists(f) else {}; j[s.name] = s.reg; json.dump(j, open(f, 'w'), indent=1); print(s.name, (s.w, s.h), [os.path.getsize(O + s.name + e) // 1024 for e in ('.webp', '_n.webp')], 'kB')

def stone():
    """Three rows of dry-stone wall, 4 m by 0.8 m. All of them begin, change over in the middle and end with the same stones, so that halves can be put together in any order."""
    P, L, H = 512, 2048, 410; A = Atlas('stone', 2048, 2048); w = source('stone_wall', 1024, 1024); w.even(.45, 60).tone(.235, .55, (1, .955, .865), 1.05); w.r = np.clip(w.r * .5 + .45, 0, 1)
    m = w.flip(); common = join(join(w.cut(0, 100, L, H), w.cut(640, 520, L, H), P - 150, 250), w.cut(0, 100, L, H), P * 3 - 100, 250); f = P * 2; keep, lap = 40, 150; hs = []
    for i, ((s, x0, y0), (t, x1, y1)) in enumerate((((w, 300, 0), (m, 120, 330)), ((w, 540, 350), (m, 700, 690)), ((w, 60, 660), (m, 420, 20)))):
        a, b = s.cut(x0, y0, L, H), t.cut(x1 + 77, y1, L, H); c = common; r = join(c, a, keep, lap); r = join(r, c, f - keep - lap, lap); r = join(r, b, f + keep, lap); r = join(r, c, L - keep - lap, lap)
        y = np.linspace(.65, -.15, H)[:, None]; damp = step(.30, -.02, y + (noise(H, L, 160, 5 + i) - .5) * .35); r.d = r.d * (1 - .38 * damp[..., None]) * mix(np.ones(3, 'f'), np.array([1.03, 1, .93], 'f'), damp[..., None]); lich = step(.60, .72, noise(H, L, 60, 9 + i, power=1.35)) * step(.55, .8, r.h); r.d = mix(r.d, r.d * .55 + np.array([.13, .14, .115], 'f'), (lich * .5)[..., None])
        r.d *= (.86 + .28 * noise(H, L, 420, 21 + i))[..., None]; r.a = np.clip(r.a, 0, 1) * mix(.45, 1, step(.10, .62, r.h)); A.put(f'wall{i}', r, 0, i * H, (4, .8), 1.0, .85); hs.append(r.h)
    np.save(B + 'wall_h.npy', np.stack(hs).astype('f'))
    # Coping: weathered slabs, their faces unrolled from the front edge over the top to the back
    c = source('rock_boulder_dry', 1024, 1024).even(.4, 70).tone(.27, .72, (1, .965, .89), 1.0); r = join(c.cut(200, 60, L, 400), c.flip().cut(930, 560, L, 400), f - 100, 200); r = join(r, c.cut(200, 60, L, 400), L - 260, 250); r.r = np.clip(r.r * .4 + .52, 0, 1); r.d *= (.82 + .36 * noise(400, L, 300, 31))[..., None]; lich = step(.60, .74, noise(400, L, 50, 33, power=1.3)); r.d = mix(r.d, np.array([.30, .30, .23], 'f') * (r.d @ LUM / .27)[..., None], (lich * .45)[..., None]); old = step(.52, .80, noise(400, L, 90, 35, power=1.4)); r.d *= (1 - .42 * old)[..., None]; A.put('coping', r, 0, 1230, (4, .78), 1.1)
    # Mortar and rubble of the core, seen between the slabs
    g = rubble(1024).even().tone(.17, .6, (1, .95, .86)); A.put('core', g.cut(0, 300, 1024, 410), 1024, 1638, (2, .8))
    # Milestone: worn white paint on stone, a yellow head
    k = source('concrete_wall_003', 768, 768); H2, W2 = 410, 1024; t = k.cut(420, 330, W2, H2); y = np.linspace(.62, 0, H2)[:, None]; bare = c.cut(0, 0, W2, H2); n = noise(H2, W2, 70, 41, power=1.05); wear = np.maximum(step(.72, .80, n) * .9, step(.10, .02, y + (n - .5) * .16)); head = step(.418, .422, y + (noise(H2, W2, 40, 43) - .5) * .004); fade = noise(H2, W2, 200, 44)
    white = np.array([.56, .55, .51], 'f') * (.8 + .4 * (t.d @ LUM / (t.d @ LUM).mean()).clip(.5, 1.4))[..., None] * .92; yellow = np.array([.56, .37, .05], 'f') * (.72 + .45 * fade)[..., None]; col = mix(white, yellow, head[..., None]); t.d = mix(col, bare.d, wear[..., None]); t.d *= (1 - .40 * step(.34, 0, y + (n - .5) * .25))[..., None]; t.r = mix(.62 + .2 * fade, bare.r, wear); t.n = mix(t.n * .5, bare.n, wear[..., None]); t.a = np.ones_like(t.a); A.put('km', t, 0, 1638, (1.10, .62), .8, 0)
    A.save(84, 86)

def rock():
    """Broken cliff in the grey of the mountain around it, with the grain of its rock laid over."""
    N = 2048; A = Atlas('rock', N, N); r = source('marble_cliff_02', N, N).even(.40, 110).tone(.232, .70, (.245, .234, .220), .82); f = source('rock_face_03', N // 2, N // 2).even(.3, 60); q = f.d @ LUM; q = np.tile(q / q.mean(), (2, 2)); r.d *= (.55 + .45 * q.clip(.4, 1.7))[..., None]; r.n = r.n + np.tile(f.n, (2, 2, 1)) * .45
    r.d *= (.80 + .40 * noise(N, N, 700, 51))[..., None]; stain = step(.54, .76, noise(N, N, 160, 52, 4)); r.d *= (1 - .28 * stain)[..., None]; lich = step(.62, .76, noise(N, N, 70, 53, power=1.35)); r.d = mix(r.d, r.d * .5 + np.array([.14, .145, .12], 'f'), (lich * .4)[..., None]); r.r = np.clip(r.r * .5 + .45, 0, 1); A.put('all', r, 0, 0, (5.6, 5.6), 1.0, .6); A.save(80, 80)

def house():
    A = Atlas('house', 2048, 2048); H = 576; W = 1024
    # Lime plaster on two floors: damp and dirt below, streaks under the eaves above
    k = source('concrete_wall_003', 768, 768).even(.8, 90); v = source('plastered_wall_04', 1024, 1024)
    def plaster(x, y, mean, tint, seed, low, h=H):
        t = k.cut(x, y, W, h); t = join(t, k.flip().cut(x + 300, y + 200, W, h), 380, 200); t = join(t, k.cut(x, y, W, h), W - 230, 220); d = (t.d @ LUM); d = d / np.median(d); n = noise(h, W, 260, seed); fine = noise(h, W, 24, seed + 1, power=1.1); hue = t.d / np.maximum(t.d @ LUM, 1e-3)[..., None]
        t.d = np.array(tint, 'f') / (np.array(tint) @ LUM) * mean * (mix(np.ones_like(d), d.clip(.15, 1.15), .62))[..., None] * mix(np.ones(3, 'f'), hue, .22) * (.84 + .22 * n + .10 * fine)[..., None]; up = np.linspace(1, 0, h)[:, None]; run = noise(h, W, 60, seed + 2, 12)
        if low: wet = step(.40, .02, up + (n - .5) * .42 + (run - .5) * .1); t.d *= mix(np.ones(3, 'f'), np.array([.56, .52, .44], 'f'), (wet * .75)[..., None])
        else: wet = step(.55, .78, run + .30 * (up - .55)); t.d *= mix(np.ones(3, 'f'), np.array([.62, .60, .55], 'f'), (wet * .55)[..., None])
        t.r = np.clip(.72 + .25 * (1 - d.clip(0, 1)) + .1 * n, 0, 1); t.a = np.ones_like(t.a); return t
    A.put('plaster_low', plaster(330, 60, .50, (1, .95, .85), 61, True), 0, 0, (4, 2.25), .9); A.put('plaster', plaster(120, 420, .52, (1, .955, .87), 71, False), W, 0, (4, 2.25), .9)
    # Rubble set in lime: ground floors and foundations. Repeats both ways
    s = rubble(512).tone(.20, .42, (1, .94, .84), 1.05); s = Tex(*[np.concatenate([x, y], 1) for x, y in zip((s.d, s.n, s.r, s.a, s.h), (s.d, s.n, s.r, s.a, s.h))]); s.d *= (.82 + .36 * noise(512, W, 300, 81))[..., None]; A.put('rubble', s, 0, 576, (4.2, 2.1), 1.3, .9)
    A.put('ochre', plaster(330, 60, .33, (1, .80, .52), 91, True, 512), W, 576, (4, 2.0), .9)
    # Larch boards: upright, and lying. The second half is shifted, so that the repeat is 4 m
    def pair(t, x, y): u = t.roll(x, y); return Tex(*[np.concatenate([a, b], 1) for a, b in zip((t.d, t.n, t.r, t.a, t.h), (u.d, u.n, u.r, u.a, u.h))])
    t = pair(source('weathered_planks', 512, 512).even(.6).tone(.092, .55, (1, .74, .50), 1.0), 0, 237); t.d *= (.72 + .56 * noise(512, W, 300, 101, 4))[..., None]; grey = step(.45, .75, noise(512, W, 160, 102, 5)); t.d = mix(t.d, (t.d @ LUM)[..., None] * np.array([1.30, 1.22, 1.12], 'f'), (grey * .55)[..., None]); t.r = np.clip(t.r * .5 + .45, 0, 1); A.put('boards', t, 0, 1088, (4, 2), 1.2, .9)
    t = pair(source('weathered_brown_planks', 512, 512).even(.6).tone(.090, .38, (1, .73, .49), 1.05), 190, 0); t.d *= (.70 + .60 * noise(512, W, 300, 111))[..., None]; t.r = np.clip(t.r * .5 + .45, 0, 1); A.put('logs', t, W, 1088, (4, 2), 1.4, .9)
    t = source('roof_slates_02', 1024, 1024).even(.5).tone(.11, .6, (1, .95, .87), 1.0).cut(0, 23, W, 448); t.d *= (.75 + .5 * noise(448, W, 200, 121))[..., None]; t.r = np.clip(t.r * .4 + .55, 0, 1); A.put('roof', t, 0, 1600, (4, 1.75), 1.3, .9)
    # Small parts, 1024 x 448 pixels at the lower right
    X, Y = W, 1600; g = source('green_rough_planks', 512, 512).turn(); gy = g.d @ LUM; chip = step(1.25, 1.9, gy / np.median(gy)); face = (gy / np.median(gy)).clip(.4, 1.25)
    for i, (key, c) in enumerate((('shutter_green', (.036, .078, .048)), ('shutter_red', (.150, .026, .019)), ('shutter_blue', (.085, .130, .155)))):
        x0 = 120 * i; q = g.cut(40 + x0, 30 + 90 * i, 120, 300); f, p = face[np.ix_((np.arange(300) + 30 + 90 * i) % 512, (np.arange(120) + 40 + x0) % 512)], chip[np.ix_((np.arange(300) + 30 + 90 * i) % 512, (np.arange(120) + 40 + x0) % 512)] * .8; n = noise(300, 120, 90, 131 + i); q.d = mix(np.array(c, 'f') * (f * (.75 + .5 * n))[..., None], np.array([.20, .17, .135], 'f'), p[..., None]); q.r = .55 + .35 * p + .1 * n; q.a = q.a.clip(.2, 1); A.put(key, q, X + x0, Y, (.52, 1.3), 1.2, .9)
    d = source('rough_pine_door', 460, 460).tone(.185, .40, (1, .70, .43), 1.0); q = d.cut(10, 232, 212, 448); q.d *= (1 - .45 * step(.25, 0, np.linspace(1, 0, 448)[:, None] + (noise(448, 212, 80, 141) - .5) * .2))[..., None]; q.r = np.clip(q.r * .4 + .5, 0, 1); A.put('door', q, X + 360, Y, (1.0, 2.1), 1.2, .9)
    # Beams with the grain along them: brown, and the white-grey of window frames
    b = source('weathered_brown_planks', 560, 560).tone(.075, .35, (1, .72, .48), 1.05); q = b.cut(0, 0, 452, 40); A.put('beam', Tex(*[np.concatenate([x, x[::-1]], 0)[:, :] for x in (q.d, q.n, q.r, q.a, q.h)]).each(lambda x: x.copy()), X + 572, Y, (1.76, .30), 1.0, .5)
    q = b.cut(60, 90, 452, 40); q.d = np.array([.42, .40, .35], 'f') * (.6 + .4 * (q.d @ LUM / .075)).clip(.35, 1.2)[..., None]; q.r = np.full_like(q.r, .6); A.put('frame', q, X + 572, Y + 84, (1.76, .16), .6, .5)
    # Dressed stone: sills, steps, corners, chimneys
    q = source('rock_boulder_dry', 700, 700).tone(.24, .75, (1, .96, .88)).cut(80, 200, 452, 150); q.d *= (.8 + .4 * noise(150, 452, 120, 151))[..., None]; A.put('cut', q, X + 572, Y + 128, (1.5, .5), 1.0)
    # Ends of cut logs: rings, cracks, saw marks
    for i in range(2):
        n0 = 84; yy, xx = np.mgrid[0:n0, 0:n0]; cx, cy = 42 + (3, -4)[i], 42 + (-2, 5)[i]; a = np.arctan2(yy - cy, xx - cx); rr = np.hypot(xx - 42, yy - 42) / 42; ring = np.hypot(xx - cx, yy - cy) + 2.0 * (noise(n0, n0, 40, 161 + i) - .5) * 4; w = .5 + .5 * np.sin(ring * 1.55); crack = np.zeros((n0, n0), 'f')
        for a0, l in (((.6, .8), (2.4, .5), (4.6, .65)), ((1.4, .75), (3.6, .6), (5.4, .45)))[i]: da = np.abs((a - a0 + np.pi) % (2 * np.pi) - np.pi); crack = np.maximum(crack, step(1.6, .2, da * np.hypot(xx - cx, yy - cy)) * step(l, l * .7, rr) * step(.02, .15, rr))
        c = np.array([.20, .145, .090], 'f') * (.74 + .22 * w + .25 * (noise(n0, n0, 30, 171 + i) - .5))[..., None]; c = mix(c, np.array([.105, .088, .070], 'f'), (step(.40, .90, noise(n0, n0, 60, 181 + i) * 1.2 + rr * .3) * .55)[..., None]); c *= (1 - .85 * crack)[..., None]; c = mix(c, np.array([.055, .040, .030], 'f'), step(.86, .92, rr)[..., None]); A.put(f'log{i}', Tex(c.astype('f'), np.zeros((n0, n0, 2), 'f'), np.full((n0, n0), .85, 'f'), np.ones((n0, n0), 'f'), np.ones((n0, n0), 'f')), X + i * 90, Y + 304, (.3, .3))
    p = source('pine_bark', 600, 600).tone(.075, .45, (1, .78, .58)).cut(90, 150, 170, 140); A.put('bark', p, X + 182, Y + 304, (.65, .5), 1.2, .9)
    # Snow pole: red and white bands, 1.8 m high
    h, w = 160, 60; t = Atlas('x', w, h).t; y = np.linspace(1.8, 0, h)[:, None]; band = (np.floor((1.8 - y) / .3) % 2 == 0) * np.ones((1, w)); n = noise(h, w, 40, 191, power=1.2); t.d = mix(np.array([.55, .53, .50], 'f'), np.array([.36, .022, .016], 'f'), band[..., None].astype('f')) * (.70 + .5 * n)[..., None]; t.d = mix(t.d, np.array([.12, .10, .08], 'f'), (step(.35, 0, y) * .6)[..., None]); t.r = .45 + .4 * n; A.put('pole', t, X + 572, Y + 288, (.13, 1.8))
    # Dark sheet metal and iron: gutters, hinges, bell, cross
    t = v.cut(0, 0, 300, 60); y = t.d @ LUM; t.d = np.array([.055, .053, .050], 'f') * (.6 + .8 * noise(60, 300, 60, 201))[..., None]; t.r = np.full_like(t.r, .45); A.put('iron', t, X + 640, Y + 288, (1.2, .24), .3)
    t = v.cut(0, 0, 300, 60); t.d = np.array([.20, .20, .195], 'f') * (.75 + .5 * noise(60, 300, 80, 203, 3))[..., None]; t.r = np.full_like(t.r, .42); A.put('zinc', t, X + 640, Y + 356, (1.2, .24), .3)
    A.save(84, 84)

def metal():
    """Galvanised steel that has stood beside a salted road for years, and dark paint for lamps and masts."""
    A = Atlas('metal', 2048, 1024); L, H = 2048, 256; g = source('plastered_wall_04', 1024, 1024); z = source('corrugated_iron', 512, 512); ru = source('rusty_metal_02', 1024, 1024)
    def zinc(w, h, seed, mean=.31, dirt=True, bolts=()):
        n, f, bl = noise(h, w, 240, seed), noise(h, w, 9, seed + 1, power=.9), noise(h, w, 60, seed + 2, power=1.4); s = (z.cut(0, 0, w, h).d @ LUM); s = s / s.mean(); c = np.array([.97, 1.0, 1.03], 'f') * mean * (.80 + .26 * n + .16 * (bl - .5) + .13 * (f - .5) + .5 * (s - 1))[..., None]; r = .34 + .22 * bl + .12 * n; up = np.linspace(1, 0, h)[:, None]
        run = step(.58, .85, noise(h, w, 50, seed + 3, 14)); c = mix(c, np.array([.42, .42, .405], 'f'), (run * .30)[..., None]); r += .15 * run
        if dirt: d = step(.80, -.10, up + (noise(h, w, 200, seed + 4, .6) - .5) * .5 + (f - .5) * .12); c = mix(c, np.array([.150, .135, .112], 'f') * (.8 + .4 * f)[..., None], (d * .80)[..., None]); r += .3 * d
        rd = noise(h, w, 34, seed + 6, power=1.2); q = ru.cut(seed * 37, seed * 91, w, h); spot = step(.30, .10, q.d[..., 2] / np.maximum(q.d[..., 0], .01)) * step(.60, .90, n) * step(.35, .65, f) * .7
        for (bx, by, k) in bolts:
            yy, xx = np.mgrid[0:h, 0:w]; dx, dy = (xx - bx + w / 2) % w - w / 2, yy - by; halo = np.exp(-(dx ** 2 + dy ** 2) / (2 * (8 * k) ** 2)) + np.exp(-np.abs(dx + (rd - .5) * 7) / (3.5 * k)) * step(-4, 6, dy) * np.exp(-np.maximum(dy, 0) / (45 * k)) * .7; spot = np.maximum(spot, step(.20, 1.0, halo * (.35 + 1.1 * rd)) * .8)
        c = mix(c, np.array([.120, .052, .024], 'f') * (.55 + .9 * rd)[..., None], (spot * .85)[..., None]); r = mix(r, .92, spot); return Tex(c.astype('f'), np.stack([(np.roll(f, 1, 1) - np.roll(f, -1, 1)), (np.roll(f, -1, 0) - np.roll(f, 1, 0))], -1) * .22 + g.cut(0, 0, w, h).n * .3, np.clip(r, 0, 1).astype('f'), np.ones((h, w), 'f'), n)
    P = 512; hole = [(int(x * P), 128, 1) for x in (1, 3)] + [(int(x * P), int(H * v), .7) for x in (3.77, 3.93) for v in (.835, .700, .320, .165)]
    b = zinc(L, H, 3, bolts=hole); rng = np.random.default_rng(7); im = Image.new('L', (L, H)); dr = ImageDraw.Draw(im)
    # Where cars have leaned on it: long scrapes on the two ridges
    for _ in range(46): ridge = H * (.24 if rng.uniform() < .45 else .76) + rng.normal(0, 13); x, l = rng.uniform(0, L), rng.uniform(40, 420); dr.line([(x, ridge), (x + l, ridge + rng.normal(0, 5))], fill=int(rng.uniform(60, 220)), width=int(rng.integers(1, 3)))
    sc = np.asarray(im).astype('f')[..., None] / 255; b.d = mix(b.d, np.where(rng.uniform(size=(H, 1, 1)) < .3, .10, .50).astype('f'), sc * .55); b.r = mix(b.r, .30, sc[..., 0] * .6); dk = step(.60, .80, noise(H, L, 160, 77, .12)) * (np.exp(-((np.arange(H) - H * .76) / 16.) ** 2) + np.exp(-((np.arange(H) - H * .24) / 14.) ** 2))[:, None]; b.d *= (1 - .55 * dk)[..., None]
    A.put('beam', b, 0, 0, (4, .5)); A.put('beam_back', zinc(L, H, 13, .27, True, [(L - x, y, k) for x, y, k in hole]), 0, H, (4, .5)); A.put('zinc', zinc(1024, H, 23, .29), 0, 2 * H, (2, .5))
    def paint(w, h, c, seed, chips=.15, gloss=.35):
        n, f = noise(h, w, 120, seed), noise(h, w, 14, seed + 1, power=1.1); d = np.array(c, 'f') * (.7 + .5 * n + .25 * (f - .5))[..., None]; k = step(.84 - chips * .3, .90, noise(h, w, 30, seed + 2, power=1.2)) * (chips > 0); d = mix(d, np.array([.13, .055, .025], 'f') * (.6 + .8 * f)[..., None], (k * .75)[..., None]); dust = n * .22; d = mix(d, np.array([.16, .15, .135], 'f'), dust[..., None]); return Tex(d.astype('f'), np.stack([np.roll(f, 1, 1) - np.roll(f, -1, 1), np.roll(f, -1, 0) - np.roll(f, 1, 0)], -1) * .12, np.clip(gloss + .25 * n + .35 * k + dust, 0, 1).astype('f'), np.ones((h, w), 'f'), n)
    A.put('iron', paint(512, H, (.030, .036, .034), 33), 1024, 2 * H, (1, .5)); A.put('black', paint(256, H, (.022, .022, .023), 43, 0, .5), 1536, 2 * H, (.5, .5)); A.put('alu', zinc(256, H, 53, .40, False), 1792, 2 * H, (.5, .5))
    # Bolt heads with rust, a reflector in orange and one in white, orange cable
    A.put('bolt', zinc(128, 128, 63, .30, True, [(64, 64, 2.2)]), 0, 3 * H, (.05, .05)); r = paint(128, 128, (.55, .16, .02), 73, 0, .1); yy, xx = np.mgrid[0:128, 0:128]; cell = .75 + .25 * np.cos(xx * 1.18) * np.cos(yy * 1.18); r.d *= cell[..., None]; A.put('orange', r, 128, 3 * H, (.1, .1)); r = paint(128, 128, (.55, .55, .55), 83, 0, .1); r.d *= cell[..., None]; A.put('white', r, 256, 3 * H, (.1, .1)); A.put('cable', paint(128, 128, (.32, .07, .01), 93, 0, .4), 384, 3 * H, (.1, .1)); A.put('green', paint(512, H, (.022, .050, .036), 35, .2), 512, 3 * H, (1, .5)); A.put('steel', zinc(1024, H, 103, .26), 1024, 3 * H, (2, .5))
    A.save(86, 88)

# The twigs of the spruce cards, from the stem to the tips, in thousandths of the sheet: side twigs follow the main one
TWIGS = [[[(306, 310), (303, 200), (296, 120), (287, 50)], [(303, 200), (250, 160), (194, 158)], [(303, 200), (350, 170), (423, 131)]], [[(558, 227), (562, 160), (565, 103)]], [[(808, 368), (815, 255), (822, 150), (833, 46)], [(815, 255), (740, 215), (657, 173)], [(815, 255), (880, 210), (931, 156)]], [[(432, 378), (442, 330), (438, 293)], [(432, 372), (395, 360)]], [[(540, 398), (538, 345), (506, 266)], [(538, 350), (580, 310), (624, 289)], [(540, 368), (580, 347), (618, 345)]],
    [[(483, 774), (473, 660), (480, 550), (500, 404)], [(474, 662), (395, 622), (313, 553)], [(473, 640), (430, 590), (379, 531)], [(474, 660), (565, 598), (638, 523)], [(478, 560), (430, 510), (377, 461)], [(480, 565), (530, 535), (575, 509)]], [[(790, 829), (790, 750), (790, 675)], [(790, 680), (755, 590), (713, 496)], [(790, 680), (815, 560), (842, 459)], [(790, 752), (710, 705), (641, 651)], [(790, 750), (870, 695), (949, 631)]]]
def larch():
    """Larch twigs in winter for the cards of the spruce: bare, knobbly, here and there a tuft of yellow needles or a cone that has hung on. -> .cache/build/alps/larch_twig_*.png, public/assets/trees/larch_twig.webp"""
    from scipy.ndimage import binary_dilation, grey_dilation
    N, F = 2048, 2; r = np.random.default_rng(17); im = Image.new('RGBA', (N * F, N * F)); d = ImageDraw.Draw(im); px = N * F / 1000; sr = lambda c, k: tuple(int(v) for v in srgb(np.clip(np.array(c) * k, 0, 1)) * 255) + (255,); BARK, STRAW, CONE = (.200, .150, .108), (.46, .275, .095), (.120, .082, .055)
    def tuft(x, y, a):
        for _ in range(int(r.integers(9, 16))): t, l = a + r.normal(0, .75), r.uniform(9, 17) * px / 2; c = sr(STRAW, r.uniform(.45, 1.15)); mx, my = x + math.cos(t) * l * .55, y + math.sin(t) * l * .55; d.line([(x, y), (mx, my), (x + math.cos(t + .16) * l, y + math.sin(t + .16) * l)], fill=c, width=max(2, round(.62 * px)))
    def twig(pts, w0, w1, depth):
        p = np.array(pts, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.arange(0, s[-1], .7); x, y = np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1]); n = np.cumsum(r.normal(0, .10, len(q))); n -= np.linspace(n[0], n[-1], len(q)); gx, gy = np.gradient(gaussian_filter(x, 6)), np.gradient(gaussian_filter(y, 6)); g = np.hypot(gx, gy) + 1e-6; x, y = x - gy / g * n * .8, y + gx / g * n * .8; w = np.interp(q, [0, s[-1]], [w0, w1]); grain = r.uniform(.72, 1.25, len(q))
        for i in range(len(q)): R = w[i] / 2 * px; c = x[i] * px, y[i] * px; d.ellipse((c[0] - R, c[1] - R, c[0] + R, c[1] + R), fill=sr(BARK, .62 * grain[i]))
        for i in range(len(q)): R = w[i] / 2 * px * .55; c = (x[i] - w[i] * .15) * px, (y[i] - w[i] * .12) * px; d.ellipse((c[0] - R, c[1] - R, c[0] + R, c[1] + R), fill=sr(BARK, 1.15 * grain[i]))
        k, side, last = r.uniform(3, 7), 1, 0
        while k < s[-1]:
            i = min(len(q) - 1, int(k / .7)); a = math.atan2(gy[i], gx[i]) + side * r.uniform(.9, 1.5); o = w[i] * .5 + .8; cx, cy = (x[i] + math.cos(a) * o) * px, (y[i] + math.sin(a) * o) * px; R = r.uniform(1.0, 1.6) * px; d.ellipse((cx - R, cy - R, cx + R, cy + R), fill=sr(BARK, r.uniform(.42, .75))); u = r.uniform()
            if u < .20: tuft(cx, cy, a)
            elif u < .23 and depth < 2:
                R = 5.2 * px; m = cx + math.cos(a) * R, cy + math.sin(a) * R
                for v in range(26): e, f = r.uniform(0, 2 * math.pi), math.sqrt(r.uniform()); z = r.uniform(1.0, 1.9) * px; o2 = m[0] + math.cos(e) * f * R * .62, m[1] + math.sin(e) * f * R * .9; d.ellipse((o2[0] - z, o2[1] - z, o2[0] + z, o2[1] + z), fill=sr(CONE, r.uniform(.5, 1.5)))
            if depth < 2 and k - last > (16 if depth else 13) and k < s[-1] * .93:
                last = k; l = r.uniform(26, 58) * (1 - .55 * k / s[-1]) * (.55 if depth else 1); b = math.atan2(gy[i], gx[i]) + side * r.uniform(.55, .95); twig([(x[i], y[i]), (x[i] + math.cos(b) * l * .5, y[i] + math.sin(b) * l * .5), (x[i] + math.cos(b - side * .22) * l, y[i] + math.sin(b - side * .22) * l)], max(1.0, w[i] * .55), .8, depth + 1)
            k += r.uniform(4.0, 7.5); side = -side
    for t in TWIGS:
        for j, pts in enumerate(t): twig(pts, 5.2 if j == 0 else 3.4, 1.5, 0 if len(t) > 1 or j == 0 else 1)
    im = im.resize((N, N), Image.LANCZOS); a = np.asarray(im).astype('f'); old = Image.open('.cache/src/fine/fir_sapling_medium_twigs_alpha_2k.png').convert('L'); near = binary_dilation(np.asarray(old.resize((512, 512))) > 60, iterations=5); near = np.asarray(Image.fromarray(np.uint8(near) * 255).resize((N, N), Image.BILINEAR)).astype('f') / 255; al = a[..., 3] * near; diff = np.asarray(Image.open('.cache/src/fine/fir_sapling_medium_twigs_diff_2k.png').convert('RGB')).astype('f'); src = np.asarray(old).astype('f'); xx, yy = np.meshgrid(np.arange(N), np.arange(N)); keep = (xx < 330) & (yy < 1580) | (src > 0) & (xx > 640) & ((yy > 1840) | (yy > 1440) & (xx > 1500 + (1990 - yy) * .79)); col = np.where(keep[..., None], diff, a[..., :3]); al = np.where(keep, src, al); out = Image.fromarray(np.uint8(np.concatenate([col, al[..., None]], -1).clip(0, 255)), 'RGBA')
    out.save(B + 'larch_twig.png'); out.convert('RGB').resize((1024, 1024), Image.LANCZOS).save(B + 'larch_twig_diff_1k.png'); out.getchannel('A').resize((1024, 1024), Image.LANCZOS).save(B + 'larch_twig_alpha_1k.png')

def pack():
    for f in ('things.glb', 'things.json'): shutil.copy(B + f, O + f); print(f, os.path.getsize(O + f) // 1024, 'kB')

if __name__ == '__main__':
    for w in sys.argv[1:] or ['stone', 'rock', 'house', 'metal']: dict(stone=stone, rock=rock, house=house, metal=metal, larch=larch, pack=pack)[w]()
