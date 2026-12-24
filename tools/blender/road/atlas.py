"""
The shared textures of the things beside the road: colour in things.webp, normal x, normal y (up is up) and roughness in things_n.webp.

Every surface is a region. Strips run across the whole width and wrap to the sides, so boards and pipes can be as long as they like; cells
hold one picture. `regions` lists them; kit.py asks `table()` where each one lies and how many metres it shows. Painted by code, except
for wood, roof tiles, brick, concrete and chequer plate, which come from Poly Haven (CC0).
"""
import glob, json, math, os, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter, map_coordinates

SIDE = 2048; PAD = 4; TAU = 2 * math.pi
SRC, FONTS, BUILD = '.cache/src/tex/', '.cache/fonts/', '.cache/road/'
SOURCES = ['roof_09', 'old_planks_02', 'red_brick_03', 'rough_wood', 'concrete_wall_006', 'metal_plate']
LUM = np.array([.2126, .7152, .0722], 'f')


# ---- Small tools ----
def lin(c): c = np.asarray(c, 'f'); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype('f')
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def hexa(s): return lin([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def mix(a, b, t): t = np.asarray(t); c = max(np.ndim(a), np.ndim(b)) == 3 or np.shape(a) == (3,) or np.shape(b) == (3,); return a + (b - a) * (t[..., None] if c and t.ndim == 2 else t)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(h, w, size, seed, stretch=1.0, power=1.7):
    """Cloudy noise that wraps, 0 to 1 with a mean of a half. `size`: largest blobs in pixels, `stretch` < 1 draws it out sideways."""
    r = np.random.default_rng(seed); fy, fx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None] / stretch; f = np.hypot(fy, fx); a = 1 / np.maximum(f, 1 / size) ** power; a[0, 0] = 0
    n = np.fft.irfft2(np.fft.rfft2(r.standard_normal((h, w))) * a, (h, w)); return np.clip(.5 + n / (n.std() + 1e-9) * .18, 0, 1).astype('f')
def fetch(ids=SOURCES):
    """Downloads the sources that are not there yet."""
    head = {'User-Agent': 'asset-fetch/1.0'}; get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=head), timeout=60).read()
    for i in ids:
        if len(glob.glob(f'{SRC}{i}/*')) >= 4: continue
        os.makedirs(SRC + i, exist_ok=True); f = json.loads(get(f'https://api.polyhaven.com/files/{i}'))
        for m in ('Diffuse', 'nor_gl', 'arm', 'Displacement'): e = f[m]['2k'].get('jpg') or f[m]['2k']['png']; open(f'{SRC}{i}/{m}.{e["url"].rsplit(".", 1)[1]}', 'wb').write(get(e['url']))


class Tex:
    """Colour (linear), normal x and y, roughness: a piece of surface."""
    def __init__(s, d, n=None, r=.7):
        h, w = d.shape[:2]; s.d = d.astype('f'); s.n = np.zeros((h, w, 2), 'f') if n is None else n.astype('f'); s.r = np.full((h, w), r, 'f') if np.ndim(r) == 0 else r.astype('f')
    @property
    def size(s): return s.d.shape[1], s.d.shape[0]
    def each(s, f): return Tex(f(s.d), f(s.n), f(s.r))
    def cut(s, x, y, w, h): i, j = np.arange(y, y + h) % s.d.shape[0], np.arange(x, x + w) % s.d.shape[1]; return s.each(lambda v: v[i][:, j])
    def turn(s): t = s.each(lambda v: np.rot90(v).copy()); t.n = np.stack([-t.n[..., 1], t.n[..., 0]], -1); return t
    def flip(s): t = s.each(lambda v: v[:, ::-1].copy()); t.n[..., 0] *= -1; return t
    def bump(s, mm, ppm):
        """Adds relief: heights in millimetres at `ppm` pixels to the metre."""
        m = mm / 1000 * ppm; s.n = s.n + np.stack([-(np.roll(m, -1, 1) - np.roll(m, 1, 1)) / 2, np.gradient(m, axis=0)], -1).astype('f'); return s
    def tone(s, mean=None, grey=0.0, tint=None, contrast=1.0):
        """Brings the average to `mean`, takes `grey` of the hue out and leans it to `tint`."""
        y = s.d @ LUM; d = s.d * (1 - grey) + y[..., None] * grey; mean = y.mean() if mean is None else mean
        if tint is not None: m = d.reshape(-1, 3).mean(0); t = np.array(tint, 'f'); d = d / m * (t / (t @ LUM))
        d = d / (d @ LUM).mean(); y = np.maximum(d @ LUM, 1e-4)[..., None]; s.d = (d * y ** (contrast - 1)).astype('f'); s.d *= mean / (s.d @ LUM).mean(); return s
    def even(s, keep=.35, blob=60): y = s.d @ LUM; b = gaussian_filter(y, blob, mode='wrap'); s.d = s.d * ((b.mean() / b) ** (1 - keep))[..., None]; return s
    def paint(s, c, k, r=None):
        """Lays a colour over it where `k` is 1."""
        k = np.clip(np.broadcast_to(np.asarray(k, 'f'), s.r.shape), 0, 1); s.d = mix(s.d, np.broadcast_to(np.asarray(c, 'f'), s.d.shape), k)
        if r is not None: s.r = mix(s.r, r, k)
        return s
    def shade(s, k): k = np.asarray(k, 'f'); s.d = s.d * (k[..., None] if k.ndim == 2 else k[None, :, None] if k.ndim == 1 else k); return s
    def put(s, t, x, y, k=None):
        w, h = t.size; a = (slice(y, y + h), slice(x, x + w)); k = np.ones((h, w), 'f') if k is None else k; s.d[a] = mix(s.d[a], t.d, k); s.n[a] = mix(s.n[a], t.n, k); s.r[a] = mix(s.r[a], t.r, k); return s

def source(name, w, h):
    """A whole photographed surface, scaled to w x h pixels."""
    def rgb(m): return np.asarray(Image.open(glob.glob(f'{SRC}{name}/{m}.*')[0]).convert('RGB').resize((w, h), Image.LANCZOS)).astype('f') / 255
    arm = rgb('arm'); n = rgb('nor_gl')[..., :2] * 2 - 1; t = Tex(lin(rgb('Diffuse')), n, arm[..., 1]); t.a = arm[..., 0]; t.shade(mix(1, t.a, .7)); return t
def plain(w, h, colour, r=.5, seed=0, cloud=.06, grain=.03):
    """One colour, not quite even."""
    c = hexa(colour) if isinstance(colour, str) else np.asarray(colour, 'f'); k = 1 + (noise(h, w, max(w, h) / 3, seed) - .5) * 2 * cloud + (noise(h, w, 3, seed + 1, 1, .4) - .5) * 2 * grain
    return Tex(np.broadcast_to(c, (h, w, 3)) * k[..., None], None, np.clip(r + (noise(h, w, w / 4, seed + 2) - .5) * .12, .04, 1))
class Pen:
    """Draws masks with soft edges, in the pixels of the region: everything is drawn four times as large first."""
    def __init__(s, w, h, k=4): s.w, s.h, s.k = w, h, k; s.i = Image.new('L', (w * k, h * k), 0); s.g = ImageDraw.Draw(s.i)
    def q(s, p): return [tuple(float(v) * s.k for v in a) for a in p]
    def box(s, x0, y0, x1, y1, r=0, v=255): s.g.rounded_rectangle([x0 * s.k, y0 * s.k, x1 * s.k - 1, y1 * s.k - 1], r * s.k, fill=v); return s
    def poly(s, p, v=255): s.g.polygon(s.q(p), fill=v); return s
    def line(s, p, w=1, v=255): s.g.line(s.q(p), fill=v, width=max(1, round(w * s.k)), joint='curve'); return s
    def disc(s, x, y, r, v=255, ry=None): ry = ry or r; s.g.ellipse([(x - r) * s.k, (y - ry) * s.k, (x + r) * s.k, (y + ry) * s.k], fill=v); return s
    def ring(s, x, y, r, w, v=255): s.disc(x, y, r + w / 2, v); return s.disc(x, y, r - w / 2, 0)
    def text(s, x, y, t, size, font='800-normal', anchor='mm', v=255, squeeze=1.0):
        f = ImageFont.truetype(sorted(glob.glob(f'{FONTS}*{font}.*'))[0], round(size * s.k)); b = f.getbbox(t, anchor='ls'); w, h = b[2] - b[0] + 8, b[3] - b[1] + 8; m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).text((4 - b[0], 4 - b[1]), t, fill=v, font=f, anchor='ls')
        m = m.resize((max(1, round(w * squeeze)), h), Image.LANCZOS); ax = {'l': 0, 'm': m.width / 2, 'r': m.width}[anchor[0]]; s.i.paste(v, (round(x * s.k - ax), round(y * s.k - h / 2)), m); return s
    def get(s, blur=0): i = s.i.filter(ImageFilter.GaussianBlur(blur * s.k)) if blur else s.i; return np.asarray(i.resize((s.w, s.h), Image.BOX)).astype('f') / 255
def grid(w, h): return np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
def scratches(w, h, n, seed, long=.3, width=.7, along=None):
    """Fine lines, as they come from years of use."""
    r = np.random.default_rng(seed); p = Pen(w, h, 3)
    for _ in range(n): a = r.uniform(0, math.pi) if along is None else r.normal(along, .25); l = r.uniform(.1, 1) * long * w; x, y = r.uniform(0, w), r.uniform(0, h); p.line([(x, y), (x + math.cos(a) * l * .5 + r.normal(0, 2), y - math.sin(a) * l * .5), (x + math.cos(a + r.normal(0, .15)) * l, y - math.sin(a) * l)], width * r.uniform(.4, 1.2), int(r.uniform(60, 255)))
    return p.get()
def rust(t, amount, seed, size=26):
    """Spots of rust that keep together, with a brown run below them. `amount`: 0 to 1."""
    h, w = t.r.shape; a, b = noise(h, w, size * 3, seed, 1, 1.4), noise(h, w, size / 2, seed + 1, 1, 1.0); n = a * .62 + b * .38; lim = np.quantile(n, 1 - amount); k = step(lim, lim + .045, n); run = np.maximum(np.roll(gaussian_filter(k, (size * .35, .8)), int(size * .3), 0) - k * .5, 0)
    return t.paint(RUST * .8, run * .5, .85).paint(mix(np.broadcast_to(RUST, t.d.shape), np.broadcast_to(RUST * .45, t.d.shape), b), k * .92, .93)
MUD, DUST, RUST, SOOT = hexa('4b3f31'), hexa('8b7f6c'), hexa('6b3a1d'), hexa('151413')
def dirt(t, low, seed, ppm, height=.25, dust=.10, colour=MUD):
    """Splashes from below: `low` pixels from the bottom is where the ground begins, `height` metres how far it is thick."""
    w, h = t.size; up = (h - low - np.arange(h) - .5) / ppm; n = noise(h, w, 60, seed, .6); f = noise(h, w, 7, seed + 1); k = np.exp(-np.maximum(up, 0) / height)[:, None]; thick = step(.50, .95, k * .8 + n * .55 + f * .18 - .12)
    spots = step(.70, .80, noise(h, w, 4, seed + 2, 1, .8) * .72 + k * .30); return t.paint(DUST, dust * (.35 + n) + k * .32 * n, .85).paint(colour, np.clip(thick * .72 + spots * .5 * k, 0, .85), .9)

STRAW = [np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)]) for c in ('ded0a6', 'cdb784', 'bfa36c', 'a98a55', '94784a', 'e6dcc0', 'a89c80')]
def straw(w, h, ppm, seed, angle=lambda x, y: 0.0, spread=.35, long=.18, thick=.0045, layers=7.0, k=3):
    """Straw: stalks laid over each other from the bottom up, each with its own colour and a shadow along its lower edge. `angle` gives the way they lie at a place."""
    r = np.random.default_rng(seed); im, up = Image.new('RGB', (w * k, h * k), (58, 45, 26)), Image.new('L', (w * k, h * k), 0); g, q = ImageDraw.Draw(im), ImageDraw.Draw(up); l = long * ppm; n = int(w * h * layers / (l * .6 * max(thick * ppm, .5))); wide = max(1, round(thick * ppm * k)); m = l * .6
    for i in range(n):
        x, y = r.uniform(-m, w + m), r.uniform(-m, h + m); a = angle(x, y) + r.normal(0, spread); s = r.uniform(.25, 1) * l / 2; dx, dy = math.cos(a) * s, -math.sin(a) * s; t = i / n; c = STRAW[min(int(r.exponential(2.0)), 6)] * r.uniform(.82, 1.08) * (.55 + .45 * t); p = [(x - dx) * k, (y - dy) * k, (x + dx) * k, (y + dy) * k]
        g.line([p[0], p[1] + wide, p[2], p[3] + wide], fill=tuple(int(v * .34) for v in c), width=wide); g.line(p, fill=tuple(int(min(v, 255)) for v in c), width=wide); q.line(p, fill=int(60 + 195 * t * r.uniform(.6, 1)), width=wide)
    d, H = (np.asarray(v.resize((w, h), Image.BOX)).astype('f') / 255 for v in (im, up)); old = noise(h, w, 80, seed + 1)[..., None]; t = Tex(lin(d), None, .92); t.d = mix(t.d, (t.d @ LUM)[..., None] * np.array([1.0, .93, .80], 'f'), .08 + .30 * old[..., 0]); return t.tone(.30, 0, None, .92).shade(np.array([[[1.08, 1.0, .84]]], 'f')).bump(H * 3, ppm)

# ---- Regions ----
REGIONS = {}   # name: (w, h, metres across, metres up, strip, painter, pixels to leave free of corners)
def region(name, w, h, across, up=None, strip=False, flat=False):
    def f(paint): REGIONS[name] = dict(w=w, h=h, m=(across, up if up else across * h / w), strip=strip, flat=flat, paint=paint); return paint
    return f

def boards(src, n, w, h, seed, sw, sh, rows, joint=1.6, lip=1.2):
    """Loose boards laid along the strip, `rows` of them, each from another place of a photographed wall."""
    r = np.random.default_rng(seed); s = src; out = Tex(np.zeros((h, w, 3), 'f')); y = 0; edge = [round(i * h / rows) for i in range(rows + 1)]; H, W = s.r.shape
    for a, b in zip(edge, edge[1:]):
        k = int(r.integers(len(n))); y0, y1 = n[k]; q = s.cut(0, y0, W, y1 - y0); q = q.flip() if r.random() < .5 else q; q = q.cut(int(r.integers(W)), 0, w, y1 - y0); i = np.linspace(0, y1 - y0 - 1, b - a).round().astype(int); q = q.each(lambda v: v[i]); q.shade(float(r.uniform(.88, 1.12))); out.put(q, 0, a)
    return out

def wood(name, length):
    """A photographed wall of upright boards, turned so that they lie, at 256 pixels to the metre."""
    return source(name, length, length).turn()
OLD = lambda: wood('old_planks_02', 512)
def rows_of(positions, length): return [(int(a * length) + 1, int(b * length) - 1) for a, b in zip(positions, positions[1:])]
# Where the joints between the boards of the photographs are (turned a quarter to the left: right becomes up)
OLD_ROWS = lambda L: rows_of([1 - v for v in (.997, .868, .738, .595, .455, .313, .163, .012)], L)

@region('falu', 2048, 176, 8.0, .6875, strip=True)
def falu(w, h):
    """Boards with Falun red: a flat, chalky paint that lets the grain through and fades where the rain hits it."""
    t = boards(OLD(), OLD_ROWS(512), w, h, 3, 512, 512, 4); y = t.d @ LUM; k = np.clip(y / gaussian_filter(y, 14, mode='wrap'), .4, 1.7); fade = noise(h, w, 260, 5, .3); f2 = noise(h, w, 30, 6, .15)
    c = mix(hexa('5b1c15'), hexa('742c21'), fade); c = mix(np.broadcast_to(c, t.d.shape), np.broadcast_to(hexa('3f130e'), t.d.shape), step(.62, .9, f2) * .7); t.d = c * (k ** .85)[..., None] * (y / y.mean())[..., None] ** .15; t.n *= 1.3; t.r = np.full_like(t.r, .93); return t
@region('grey_wood', 2048, 160, 8.0, .625, strip=True)
def grey_wood(w, h):
    t = boards(OLD(), OLD_ROWS(512), w, h, 11, 512, 512, 4); t.tone(.17, .72, (1, .97, .92), 1.35); t.d *= (.75 + .5 * noise(h, w, 300, 12, .25))[..., None]; t.n *= 1.5; t.r = np.clip(t.r * .3 + .65, 0, 1); return t
@region('white_wood', 2048, 64, 8.0, .25, strip=True)
def white_wood(w, h):
    """White oil paint on planed boards, a little grey with the years."""
    t = boards(OLD(), OLD_ROWS(512), w, h, 17, 512, 512, 2); y = t.d @ LUM; k = y / gaussian_filter(y, 10, mode='wrap'); t.d = hexa('d6d3c8') * np.clip(k, .5, 1.25)[..., None] ** .28; t.n *= .5
    n = noise(h, w, 80, 18, .2); t.paint(hexa('8f897b'), step(.60, .92, n) * .5); t.r = np.full_like(t.r, .55); return t
@region('timber', 2048, 112, 8.0, .4375, strip=True)
def timber(w, h):
    """Sawn pine that has stood outside for a season or two."""
    t = boards(OLD(), OLD_ROWS(512), w, h, 23, 512, 512, 3); t.tone(.25, .75, (1, .79, .54), 1.15); t.paint(hexa('77706a'), step(.45, .85, noise(h, w, 240, 24, .25)) * .55); t.d *= (.85 + .3 * noise(h, w, 120, 25, .2))[..., None]; t.n *= 1.2; t.r = np.full_like(t.r, .85); return t
@region('tar_wood', 2048, 72, 8.0, .28, strip=True)
def tar_wood(w, h):
    """Round timber treated with tar or salt: brown-grey, split along the grain."""
    s = source('rough_wood', 300, 300).turn(); s.even(.2, 40); t = s.cut(0, 60, w, h); t.tone(.066, .35, (1, .80, .60), 1.0); t.d *= (.7 + .6 * noise(h, w, 260, 31, .3))[..., None]; t.r = np.full_like(t.r, .88); return t
@region('galv', 2048, 64, 6.0, .20, strip=True)
def galv(w, h):
    """Hot-dip galvanised steel: pale grey with crystals of zinc, white rust in places."""
    r = np.random.default_rng(41); n = 5200; p = np.stack([r.uniform(0, w, n), r.uniform(0, h, n)], 1); from scipy.spatial import cKDTree
    q = np.concatenate([p + (dx * w, dy * h) for dx in (-1, 0, 1) for dy in (-1, 0, 1)]); xx, yy = np.meshgrid(np.arange(w), np.arange(h)); i = cKDTree(q).query(np.stack([xx, yy], -1).reshape(-1, 2))[1].reshape(h, w) % n
    v = r.uniform(0, 1, n)[i]; c = noise(h, w, 200, 42, .4); t = Tex(np.broadcast_to(hexa('9a9d9f'), (h, w, 3)) * (.93 + .09 * v + .22 * (c - .5))[..., None], None, .38 + .16 * v); t.paint(hexa('b9bab5'), step(.68, .9, noise(h, w, 24, 43)) * .5, .8); t.paint(hexa('6d675c'), step(.66, .95, noise(h, w, 60, 44, .3)) * .45, .75); return t
@region('steel', 2048, 32, 6.0, .10, strip=True)
def steel(w, h):
    """Dark painted steel, chipped here and there."""
    t = plain(w, h, '3a3d3f', .5, 51, .2, .06); return rust(t, .05, 52, 10)
@region('black', 2048, 32, 6.0, .10, strip=True)
def black(w, h):
    """Black plastic and rubber that has gone grey in the sun."""
    t = plain(w, h, '232425', .62, 61, .25, .10); return t.paint(DUST, step(.45, .95, noise(h, w, 120, 62, .5)) * .16, .85)
@region('concrete', 2048, 80, 5.0, .39, strip=True)
def concrete(w, h):
    s = source('concrete_wall_006', 512, 512).even(.4, 60); t = s.cut(0, 200, w, h); t.tone(.23, .5, (1, .96, .88), 1.1); t.d *= (.8 + .4 * noise(h, w, 160, 71))[..., None]; t.paint(hexa('4d5038'), step(.68, .92, noise(h, w, 50, 72)) * .35); t.r = np.full_like(t.r, .92); return t

# Plain colours for small parts: enamel, plastic, cloth. Name: colour, roughness
SWATCH = dict(white=('d9d8d2', .45), offwhite=('b9b5a8', .6), grey=('7e8182', .5), dark=('2b2d2f', .5), ink=('0d0d0e', .45), chrome=('c9ccce', .12), alu=('a4a7a9', .35), red=('a81c16', .42), darkred=('5c130f', .5), orange=('d9560f', .5), yellow=('d9a40c', .45), green=('2c5a34', .5), darkgreen=('1c3325', .5), blue=('1d4678', .45), darkblue=('16233b', .5), brown=('4c3524', .7), beige=('a58f6c', .8), rust=('5e3420', .9), porcelain=('d4d5cf', .12), brass=('a8823c', .35), skin=('8d6a4f', .8), lime=('b6cc1f', .5), amber=('c97a10', .2), straw=('b89a5b', .95))
def swatch(name, k):
    c, r = SWATCH[name]; i = list(SWATCH).index(name) * 7 + 100
    def paint(w, h): t = plain(w, h, c, r, i, .10, .05); return t if r < .2 or lin([int(c[2:4], 16) / 255])[0] < .06 else t.paint(DUST, step(.6, 1, noise(h, w, 14, i + 5)) * .2, .8)
    return paint
for _k in SWATCH: region(_k, 40, 40, .30, flat=True)(swatch(_k, 40))

@region('redwhite', 448, 44, 2.0, .20)
def redwhite(w, h):
    """The board of a road barrier: slanted red fields on white sheeting."""
    t = plain(w, h, 'd4d2cb', .38, 81, .05); p = Pen(w, h); n = 6; d = w / n
    for i in range(-1, n + 1): p.poly([(i * d, h), (i * d + d / 2, h), (i * d + d / 2 + h, 0), (i * d + h, 0)])
    k = p.get(); t.paint(hexa('b01a12'), k * (1 - .10 * noise(h, w, 30, 82)), .36); cell = (np.add.outer(np.arange(h), np.arange(w)) % 6 == 0) | (np.subtract.outer(np.arange(h), np.arange(w)) % 6 == 0); t.shade(1 - .035 * cell.astype('f')); s = scratches(w, h, 60, 83, .06); t.paint(hexa('8a8478'), s * .6, .7); t.paint(DUST, step(.5, 1, noise(h, w, 80, 84)) * .30, .7); return t
@region('bom', 512, 24, 4.4, .16)
def bom(w, h):
    """A swing bar: red and white bands, chipped."""
    t = plain(w, h, 'd2d0c8', .42, 85, .06); x = np.arange(w) / w * 11; t.paint(hexa('a5180f'), np.broadcast_to((np.floor(x) % 2 == 0).astype('f'), (h, w)), .42); rust(t, .03, 86, 8); return t.paint(DUST, step(.45, 1, noise(h, w, 90, 87)) * .35, .75)
def plastic(c, seed):
    def paint(w, h): t = plain(w, h, c, .55, seed, .10, .03); t.paint(hexa(c) * .55 + .12, scratches(w, h, 90, seed + 3, .35, .6) * .5, .75); return dirt(t, 0, seed + 4, h / .8, .10, .12)
    return paint
region('plastic_red', 144, 108, 1.2, .82)(plastic('a01d14', 91)); region('plastic_white', 144, 108, 1.2, .82)(plastic('c6c5be', 95))
@region('cone', 200, 104, 1.0, .75)
def cone(w, h):
    """Round the cone, foot to tip: two collars of white sheeting."""
    t = plain(w, h, 'c8420c', .5, 101, .10); y = 1 - (np.arange(h) + .5) / h
    for a, b in ((.40, .56), (.70, .82)): t.paint(hexa('d8d7d0'), np.broadcast_to(((y > a) & (y < b)).astype('f')[:, None], (h, w)), .3)
    t.paint(SOOT, scratches(w, h, 50, 102, .15) * .5, .8); return dirt(t, 0, 103, h / .75, .10, .16)
@region('reflector', 32, 64, .05, .10)
def reflector(w, h):
    t = plain(w, h, 'cfd2d2', .2, 111, .02); x, y = np.meshgrid(np.arange(w), np.arange(h)); t.shade(.72 + .28 * (((x // 4 + y // 4) % 2) * .6 + .4)); return t
@region('amber_lens', 48, 48, .20)
def amber_lens(w, h):
    t = plain(w, h, 'd98a14', .15, 113, .02); x, y = np.meshgrid(np.arange(w), np.arange(h)); return t.bump(.5 * np.sin(x * 1.2) + .3 * np.sin(y * .8), 240)

@region('milestone', 144, 216, .56, .84)
def milestone(w, h):
    """Cast iron: a frame, a wreath with an open crown-like ring of leaves, the distance and a year. Relief, picked out in paint."""
    if (w, h) != (176, 264): t = milestone(176, 264); i = lambda v: np.stack([np.asarray(Image.fromarray(c).resize((w, h), Image.LANCZOS)) for c in np.moveaxis(v, -1, 0)], -1); return Tex(i(t.d), i(t.n), i(t.r[..., None])[..., 0])
    f = Pen(w, h); f.box(6, 6, w - 6, h - 6, 5).box(11, 11, w - 11, h - 11, 3, 0); cx = w / 2; o = Pen(w, h)
    for i in range(5): a = (i - 2) * .42; bx, by = cx + math.sin(a) * 26, 52 - math.cos(a) * 20; o.poly([(cx + math.sin(a - .22) * 13, 56 - math.cos(a - .22) * 9), (bx, by), (cx + math.sin(a + .22) * 13, 56 - math.cos(a + .22) * 9)]); o.disc(bx, by - 2, 3.4)
    o.box(cx - 20, 56, cx + 20, 63, 2); [o.disc(cx + x, 59.5, 1.6, 0) for x in (-14, -7, 0, 7, 14)]
    for sg in (-1, 1):
        for i in range(11): a = math.pi * (.08 + .80 * i / 10); x, y = cx + sg * math.sin(a) * 54, 128 + math.cos(a) * 52; t_ = a + .5; dx, dy = sg * math.cos(t_) * 9, -math.sin(t_) * 9; o.poly([(x, y), (x + dx * .5 + dy * .30 * sg, y + dy * .5 - dx * .30 * sg), (x + dx * 1.3, y + dy * 1.3), (x + dx * .5 - dy * .30 * sg, y + dy * .5 + dx * .30 * sg)])
    o.text(cx, 112, '1/4', 42).text(cx, 146, 'MIL', 24); o.text(cx, 204, 'ÅR 1779', 22); o.line([(28, 226), (cx - 8, 226)], 2).line([(cx + 8, 226), (w - 28, 226)], 2).disc(cx, 226, 4); o.text(cx, 242, 'N · N · L', 13)
    m = np.maximum(f.get(), o.get()); t = plain(w, h, '1b1c1d', .55, 121, .25, .08); t.paint(hexa('c9c2ae'), o.get() * .92, .5); t.paint(hexa('c9c2ae'), f.get() * .85, .5); t.bump(gaussian_filter(m, .8) * 6, 314); return rust(t, .16, 122, 20)
@region('cabinet', 120, 176, .72, 1.06)
def cabinet(w, h):
    """The door of a power cabinet: seam, hinges, lock, louvres, a warning triangle and a number."""
    t = plain(w, h, '6f7571', .55, 131, .10); seam = Pen(w, h).box(6, 7, w - 6, h - 5, 2).box(7.6, 8.6, w - 7.6, h - 6.6, 2, 0).get(); lv = Pen(w, h)
    for i in range(6): lv.box(w * .28, 20 + i * 5, w * .72, 22.4 + i * 5, 1); lv.box(w * .28, h - 44 + i * 5, w * .72, h - 41.6 + i * 5, 1)
    t.shade(1 - .75 * seam).shade(1 - .72 * lv.get()); t.bump(-2 * seam - 2 * lv.get(.4), 166); s = Pen(w, h); s.box(w - 22, h * .46, w - 14, h * .56, 2); t.paint(hexa('2a2c2c'), s.get(), .4); tr = Pen(w, h).poly([(w / 2, 58), (w / 2 + 14, 82), (w / 2 - 14, 82)]).get(); t.paint(hexa('d2a512'), tr, .4)
    z = Pen(w, h).poly([(w / 2 + 1, 64), (w / 2 - 4, 74), (w / 2, 74), (w / 2 - 1.5, 80), (w / 2 + 4, 71), (w / 2 + .5, 71)]); z.line([(w / 2, 58), (w / 2 + 14, 82), (w / 2 - 14, 82), (w / 2, 58)], 1.2); t.paint(SOOT, z.get(), .5); t.paint(hexa('d0cfc8'), Pen(w, h).box(w / 2 - 15, 90, w / 2 + 15, 99, 1).get(), .4); t.paint(SOOT, Pen(w, h).text(w / 2, 94.5, 'KS 4172', 8).get(), .5); return dirt(t, 0, 134, 166, .10, .14)
@region('cabinet_side', 48, 176, .36, 1.06)
def cabinet_side(w, h): return dirt(plain(w, h, '6f7571', .55, 135, .10), 0, 136, 166, .10, .14)
@region('container', 176, 176, 1.65, 1.65)
def container(w, h):
    """One side of a glass bank: green steel, pressed panel, a sign that asks for clear glass."""
    if w != 208: t = container(208, 208); i = lambda v: np.stack([np.asarray(Image.fromarray(c).resize((w, h), Image.LANCZOS)) for c in np.moveaxis(v, -1, 0)], -1); return Tex(i(t.d), i(t.n), i(t.r[..., None])[..., 0])
    t = plain(w, h, '2f5b3b', .5, 141, .14); e = Pen(w, h).box(14, 14, w - 14, h - 14, 8).get(1.5); t.bump(-14 * e, 126); lab = Pen(w, h).box(40, 72, w - 40, 142, 4).get(); t.paint(hexa('d8d7d0'), lab, .4); s = Pen(w, h).text(w / 2, 92, 'GLAS', 30).text(w / 2, 114, 'OFÄRGAT · CLEAR', 13).text(w / 2, 131, 'Tack för att du sorterar', 9, '500-normal'); t.paint(hexa('1d4a2c'), s.get(), .5); rust(t, .04, 142, 16); t.paint(hexa('4a7a55'), scratches(w, h, 60, 143, .2) * .5); return dirt(t, 0, 144, 126, .16, .14)
def label(name, shade, seed):
    """The front of a letterbox: flap, name, a note that asks for no advertising."""
    def paint(w, h):
        t = plain(w, h, shade, .5, seed, .08); f = Pen(w, h).box(6, 8, w - 6, 26, 2).box(7.2, 9.2, w - 7.2, 24.8, 2, 0).get(); t.shade(1 - .8 * f).bump(-1.5 * f, 355); t.paint(hexa('dfddd4'), Pen(w, h).box(20, 34, w - 20, 48, 1).get(), .5); t.paint(SOOT, Pen(w, h).text(w / 2, 41, name, 11).get(), .5)
        if seed != 157: t.paint(hexa('c9a312'), Pen(w, h).box(26, 53, w - 26, 63, 1).get(), .5); t.paint(SOOT, Pen(w, h).text(w / 2, 58, 'EJ REKLAM', 7.5).get(), .5)
        return t.paint(DUST, step(.5, 1, noise(h, w, 30, seed + 1)) * .3, .8)
    return paint
for _k, _q in dict(labels=('LINDHÉN', 'bfc0bb', 151), labels_b=('ÅSBERG · 14', 'cfccc0', 154), labels_c=('fam. NORÉUS', 'c8c9c6', 157)).items(): region(_k, 96, 72, .27, .20)(label(*_q))
@region('chequer', 128, 128, .5, .5)
def chequer(w, h):
    """Aluminium chequer plate."""
    s = source('metal_plate', 256, 256); t = s.cut(0, 0, w, h); t.tone(.30, .9, (1, 1, 1), .7); t.n *= 1.2; t.r = np.full_like(t.r, .42); return t.paint(MUD, step(.55, .9, noise(h, w, 40, 162)) * .5, .9)

@region('grating', 256, 40, 6.0, .66)
def grating(w, h):
    """Steel grating of a catwalk, dark where one looks through."""
    t = plain(w, h, '8f9293', .5, 165, .10); x, y = np.meshgrid(np.arange(w), np.arange(h)); return t.shade(np.where((x % 4 < 2) & (y % 8 < 6), .16, 1.0)[..., None])
@region('granite', 200, 128, .80, .51)
def granite(w, h):
    """Split granite with lichen."""
    t = plain(w, h, '77736d', .85, 171, .18, .12); r = noise(h, w, 2.2, 172, 1, .3); t.shade(.80 + .45 * r); t.bump((noise(h, w, 40, 173, 1, 1.5) - .5) * 26 + (r - .5) * 1.5, 250); t.paint(hexa('9aa08c'), step(.62, .70, noise(h, w, 26, 174, 1, 1.3)) * .55, .95); return t.paint(hexa('3d4128'), step(.55, .95, noise(h, w, 50, 175) * .6 + np.linspace(0, .5, h)[:, None]) * .6, .95)
@region('endgrain', 56, 56, .16)
def endgrain(w, h):
    """The sawn end of a post: rings and cracks."""
    x, y = np.meshgrid(np.arange(w) - w * .38, np.arange(h) - h * .60); d = np.hypot(x, y) + 3 * noise(h, w, 30, 181); t = plain(w, h, '8a7657', .9, 182, .15); t.shade(.80 + .20 * np.sin(d * 1.7)); p = Pen(w, h); r = np.random.default_rng(183)
    for _ in range(7): a = r.uniform(0, TAU); l = r.uniform(10, 30); p.line([(w * .38 + math.cos(a) * 3, h * .60 + math.sin(a) * 3), (w * .38 + math.cos(a + .1) * l, h * .60 + math.sin(a + .1) * l)], .8)
    k = p.get(); return t.shade(1 - .7 * k).paint(hexa('5f5a53'), .35 * noise(h, w, 30, 184))



# ---- Cars ----
@region('paint', 2048, 168, 6.0, 2.4, strip=True)
def paint(w, h):
    """Car paint without its colour: clean above, a film of dust, splashes low down. Rough where it is dirty."""
    t = plain(w, h, 'f2f2f0', .22, 201, .02, .0); up = ((h - np.arange(h) - .5) / h * 2.4)[:, None]; n, f, g = noise(h, w, 160, 202, 2.5, 1.5), noise(h, w, 10, 203, .7, 1.0), noise(h, w, 420, 204, 3)
    t.paint(hexa('bdb09c'), np.clip(.06 + .12 * n + .50 * np.exp(-np.maximum(up - .2, 0) / .22) * (.4 + n), 0, .75), .5); low = np.exp(-np.maximum(up - .20, 0) / (.04 + .14 * g)); t.paint(hexa('83745f'), np.clip(low * (.35 + .9 * n) * (.6 + .8 * f), 0, .8), .85)
    s = step(.74, .84, noise(h, w, 4, 205, 1, .6) * .8 + .22 * np.exp(-np.maximum(up - .2, 0) / .25)); return t.paint(hexa('6b5e4c'), s * .35, .85)
@region('tyre', 2048, 40, 6.4, .125, strip=True)
def tyre(w, h):
    """The tread, laid out flat."""
    t = plain(w, h, '1c1b1a', .9, 211, .10); x, y = np.meshgrid(np.arange(w), np.arange(h)); v = y / h; g = np.zeros((h, w), 'f'); [np.maximum(g, step(.030, .014, np.abs(v - c)), out=g) for c in (.27, .5, .73)]; d = 16; k = ((x + np.abs(v - .5) * 22) % d) / d; g = np.maximum(g, step(.16, .08, np.abs(k - .5)) * (np.abs(v - .5) > .25) * .9); g = np.maximum(g, step(.10, .05, np.abs(((x - v * 14 + 5) % d) / d - .5)) * (np.abs(v - .5) < .22) * .6); t.shade(1 - .75 * g).bump(-5 * g, 320); return t.paint(hexa('5e5344'), .30 + .35 * noise(h, w, 60, 212) * (1 - g), .95)
def wheel_face(rim, style, seed, metal='8e9294', dark='1a1a1b'):
    """A whole wheel from outside: sidewall, rim, and what is in it. `rim`: rim radius as a share of the tyre's."""
    def f(w, h):
        R = w / 2 * .985; X, Y = np.meshgrid(np.arange(w) - w / 2 + .5, np.arange(h) - h / 2 + .5); d = np.hypot(X, Y) / R; a = np.arctan2(X, -Y); t = plain(w, h, '1b1a19', .88, seed, .10); H = np.zeros((h, w), 'f'); px = 1 / R; band = lambda r, b: step(b + px * 1.2, b, np.abs(d - r)); disc = lambda r: step(r + px, r - px, d)
        side = (d > rim); ribs = band(.93, .008) + band(rim + .06, .008) + (.5 + .5 * np.cos(a * 64)) * step(.94, .96, d); H += ribs * 1.0; txt = band((1 + rim) / 2 + .03, .030) * (noise(h, w, 3, seed + 1, 1, .5) > .52) * (np.cos(a * 2) > .2); t.shade(1 + .35 * txt); H += txt * .6
        t.paint(hexa('6a5d4b'), side * (.16 + .42 * step(.25, .95, noise(h, w, 70, seed + 2, 1, 1.3)) * (.3 + .7 * d ** 2)), .95); m = hexa(metal); k = disc(rim); t.paint(m, k, .32); holes = np.zeros((h, w), 'f')
        if style == 'steel':   # pressed steel with slots, a small cap
            t.shade(1 - .30 * band(rim * .80, rim * .06) * k); holes = step(.50, .62, np.cos(a * 12) * .5 + .5) * step(rim * .10, rim * .07, np.abs(d - rim * .66)); H += 5 * band(rim * .45, rim * .12); t.shade(1 - .35 * band(rim * .56, .02)); t.paint(hexa('b9bcbd'), disc(rim * .30), .18); t.shade(1 - .5 * band(rim * .30, .010)); H += 6 * disc(rim * .28)
        if style == 'cover':   # a plastic cover with seven short vanes
            holes = step(.45, .70, np.cos(a * 7) * .5 + .5) * step(rim * .13, rim * .10, np.abs(d - rim * .74)); t.shade(1 - .22 * step(.2, .8, np.cos(a * 7 + 1.2) * .5 + .5) * step(.3, .6, d / rim)); H += 4 * band(rim * .90, .02); t.shade(1 - .5 * band(rim * .28, .008)); H += 3 * disc(rim * .26)
        if style == 'alloy':   # five double spokes, dark between them
            sp = np.abs(((a + math.pi / 5) % (TAU / 5)) - math.pi / 5) * d; holes = 1 - np.clip(step(.075, .060, np.abs(sp - .070 * (d / rim) - .015)) + disc(rim * .30) + step(rim * .885, rim * .905, d), 0, 1); H += 8 * (1 - holes) * k; br = np.clip(step(rim * .58, rim * .55, d) - disc(rim * .22), 0, 1); 
        if style == 'van':   # plain steel, round holes, the nuts and hub to be seen
            for i in range(10): q = i / 10 * TAU; holes = np.maximum(holes, step(.050, .038, np.hypot(X / R - math.sin(q) * rim * .72, Y / R + math.cos(q) * rim * .72)))
            H += 7 * band(rim * .50, rim * .16); t.shade(1 - .4 * band(rim * .86, .012)); t.paint(hexa('26272a'), disc(rim * .22), .5)
        if style == 'farm':   # a dished disc with a rim clamped to it
            t.shade(1 - .45 * band(rim * .86, .010)); H += 9 * band(rim * .66, rim * .10); t.shade(1 - .3 * band(rim * .56, .02)); t.paint(hexa(dark), disc(rim * .20), .6); H += 8 * disc(rim * .18)
        nuts = {'steel': 0, 'cover': 0, 'alloy': 5, 'van': 6, 'farm': 8}[style]
        for i in range(nuts): q = (i + .5) / nuts * TAU; rr = rim * (.36 if style == 'farm' else .17 if style == 'alloy' else .34); n_ = step(.026, .016, np.hypot(X / R - math.sin(q) * rr, Y / R + math.cos(q) * rr)); t.shade(1 - .45 * step(.040, .030, np.hypot(X / R - math.sin(q) * rr, Y / R + math.cos(q) * rr)) * (1 - n_)); H += 4 * n_
        t.paint(hexa(dark) * .5, holes * k, .9); H -= 10 * holes * k; t.shade(1 - .75 * band(rim, .012)); t.bump(gaussian_filter(H, .7), w / .62); t.paint(hexa('6a5d4b'), k * (.08 + .42 * step(.35, 1.0, noise(h, w, 60, seed + 4, 1, 1.2) * .7 + .35 * d / rim)), .85)
        if style in ('van', 'farm', 'steel'): rust(t, .02, seed + 5, 8)
        return t
    return f
for _k, _q in dict(w_estate=(.64, 'steel', 221, '7d8183'), w_hatch=(.62, 'cover', 226, 'a3a6a7'), w_suv=(.66, 'alloy', 231, 'a9adb0', '101011'), w_van=(.60, 'van', 236, '7c8082'), w_farm=(.52, 'farm', 241, 'b5aa92')).items(): region(_k, 168, 168, .66, .66)(wheel_face(*_q))
SWATCH.update(frost=('b9c4c6', .35), farmred=('8f2417', .5), under=('1a1816', .95), seat=('3a3d44', .95), seat_b=('6b5b49', .95), lining=('8f8a7f', .9), trim=('26262a', .75), mirror=('8fa0ad', .04), bed=('4c4f50', .7))
for _k in ('frost', 'farmred', 'under', 'seat', 'seat_b', 'lining', 'trim', 'mirror', 'bed'): region(_k, 40, 40, .30, flat=True)(swatch(_k, 40))
def glassy(t, w, h, seed): t.shade(1 + .20 * (np.linspace(1, -1, h)[:, None])); t.r = np.full_like(t.r, .08); return t.paint(DUST, .06 + .22 * step(.45, 1, noise(h, w, 30, seed) * .7 + np.linspace(0, .5, h)[:, None]), .6)
def optic(t, x0, y0, x1, y1, fluted=True, bulb=True, c='c9ced0'):
    """A reflector behind fluted glass."""
    w, h = t.size; X, Y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); k = ((X > x0) & (X < x1) & (Y > y0) & (Y < y1)).astype('f'); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; d = np.hypot((X - cx) / (x1 - x0), (Y - cy) / (y1 - y0)); v = .38 + .62 * np.abs(np.sin(d * 9 + 1.0)) * np.where(Y < cy, 1, .62); t.paint(hexa(c)[None, None] * v[..., None], k)
    if bulb: t.paint(hexa('3b3f42'), k * step(.17, .13, d), None); t.paint(hexa('eceff0'), k * step(.09, .05, d))
    if fluted: t.shade(1 - .16 * k * (np.floor(X / 3) % 2)); t.bump(k * .8 * np.abs((X % 6) / 3 - 1), 400)
    return t
@region('lamp_80', 144, 48, .56, .19)
def lamp_80(w, h):
    """Square glass with an orange indicator on the outside."""
    t = plain(w, h, '1a1b1c', .4, 251, .05); optic(t, 4, 4, w - 40, h - 4); X, Y = np.meshgrid(np.arange(w), np.arange(h)); k = ((X > w - 37) & (X < w - 3) & (Y > 3) & (Y < h - 4)).astype('f'); t.paint(hexa('d2690c')[None, None] * (.55 + .45 * np.abs(np.sin(X * .55)))[..., None], k); return glassy(t, w, h, 252)
@region('lamp_90', 128, 60, .44, .20)
def lamp_90(w, h):
    t = plain(w, h, '27292b', .4, 255, .05); optic(t, 4, 3, w * .62, h - 3); optic(t, w * .62, 8, w - 4, h - 3, True, True, 'c5b9a5'); return glassy(t, w, h, 256)
@region('lamp_10', 144, 56, .50, .19)
def lamp_10(w, h):
    """Modern: two lenses in a dark housing under one clear cover, a bright line along the lower edge."""
    t = plain(w, h, '17191b', .3, 259, .05); p = Pen(w, h)
    for x in (w * .28, w * .58): p.disc(x, h * .46, 15); t.paint(hexa('8d979f'), Pen(w, h).ring(x, h * .46, 16, 2.5).get()); t.paint(hexa('33414e'), Pen(w, h).disc(x, h * .46, 14).get()); t.paint(hexa('b9c8d4'), Pen(w, h).disc(x - 4, h * .36, 4.5).get() * .8)
    t.paint(hexa('dfe6ea'), Pen(w, h).line([(6, h * .84), (w * .74, h * .86), (w - 8, h * .34)], 4).get()); return glassy(t, w, h, 260)
@region('lamp_van', 96, 96, .32, .32)
def lamp_van(w, h):
    t = plain(w, h, '2a2d2f', .4, 263, .05); optic(t, 4, 26, w - 4, h - 4, False); X, Y = np.meshgrid(np.arange(w), np.arange(h)); t.paint(hexa('cf7a1c')[None, None] * (.6 + .4 * np.abs(np.sin(X * .4)))[..., None], ((Y < 23) & (Y > 3) & (X > 3) & (X < w - 4)).astype('f')); return glassy(t, w, h, 264)
@region('lamp_round', 72, 72, .20, .20)
def lamp_round(w, h):
    t = plain(w, h, 'a6aaad', .2, 267, .05); optic(t, 3, 3, w - 3, h - 3); t.paint(hexa('8f9497'), Pen(w, h).ring(w / 2, h / 2, w / 2 - 2, 4).get()); return glassy(t, w, h, 268)
def tail(bands, seed, cols=1):
    """Rear lamps from top to bottom: (share, colour)."""
    def f(w, h):
        t = plain(w, h, '1d0f0f', .4, seed, .05); y = 2; X, Y = np.meshgrid(np.arange(w), np.arange(h)); total = sum(q for q, _ in bands)
        for q, c in bands: y1 = y + (h - 4) * q / total; k = ((Y >= y + 1) & (Y < y1 - 1) & (X > 1) & (X < w - 2)).astype('f'); t.paint(hexa(c)[None, None] * (.62 + .30 * (((X // 3 + Y // 3) % 2)) + .20 * np.sin((Y - y) / (y1 - y) * math.pi))[..., None], k); y = y1
        t.bump(.5 * np.sin(X * 1.05) * np.sin(Y * 1.05), 300); return glassy(t, w, h, seed + 1)
    return f
region('tail_80', 40, 120, .16, .48)(tail([(1.1, 'c4700f'), (1.4, 'a01210'), (.8, 'b9b7b2'), (1.5, 'a01210')], 271)); region('tail_90', 48, 96, .20, .40)(tail([(.8, 'c0c0bc'), (.8, 'c4700f'), (2, 'a01210')], 274)); region('tail_10', 88, 56, .36, .22)(tail([(1.2, '8d0f10'), (.35, 'd9d9d6'), (1.2, '8d0f10')], 277)); region('tail_van', 32, 120, .12, .46)(tail([(1, 'c4700f'), (1.6, 'a01210'), (.8, 'c0c0bc'), (.6, 'a01210')], 280)); region('tail_box', 80, 36, .24, .11)(tail([(1, 'a01210')], 283))
def grille(kind, seed):
    def f(w, h):
        t = plain(w, h, '0c0d0e', .55, seed, .10); X, Y = np.meshgrid(np.arange(w), np.arange(h)); H = np.zeros((h, w), 'f')
        if kind == 'bars': k = (X % 6 < 2).astype('f'); t.paint(hexa('4a4d50'), k, .4); e = Pen(w, h).box(0, 0, w, h).box(3, 3, w - 3, h - 3, 0, 0).get(); t.paint(hexa('b4b8ba'), e, .15); H += 3 * k
        if kind == 'slats': k = (Y % 9 < 4).astype('f'); t.paint(hexa('2c2e30'), k, .5); H += 4 * k
        if kind == 'mesh': k = (((X + 2 * (Y // 4 % 2) * 2) % 8 < 2) | (Y % 4 < 1)).astype('f'); t.paint(hexa('26282a'), k, .4); e = ((np.abs(Y - h * .34) < 3) | (np.abs(Y - h * .70) < 3)).astype('f'); t.paint(hexa('9aa0a4'), e, .2); H += 2 * k + 6 * e
        if kind == 'farm': k = (X % 5 < 2).astype('f'); t.paint(hexa('55585a'), k, .5); H += 3 * k; e = (np.abs(X - w / 2) < 4).astype('f'); t.paint(hexa('8b9094'), e, .3)
        if kind == 'vents': k = (Y % 8 < 3).astype('f'); t.paint(hexa('6d7276'), 1 - k, .5); H += 4 * (1 - k)
        t.bump(gaussian_filter(H, .6), 300); return t.paint(DUST, .06 + .14 * step(.2, 1, noise(h, w, 60, seed + 1, 1, 1.2)), .85)
    return f
for _k, _q in dict(grille_80=(168, 48, .60, .17, 'bars', 291), grille_90=(144, 32, .5, .11, 'slats', 293), grille_10=(168, 64, .9, .34, 'mesh', 295), grille_farm=(80, 120, .42, .63, 'farm', 297), vents=(64, 64, .3, .3, 'vents', 299)).items(): region(_k, *_q[:4])(grille(*_q[4:]))
def plates(text, land, seed):
    """Invented number plates: the Swedish pattern with an S, the French with an F."""
    def f(w, h):
        t = plain(w, h, 'd9d9d3', .35, seed, .03); t.paint(hexa('1b3f8f'), Pen(w, h).box(0, 0, 11, h).get()); t.paint(hexa('e6d35a'), Pen(w, h).text(5.5, h * .30, '•', 8).get()); t.paint(hexa('e8e8e8'), Pen(w, h).text(5.5, h * .70, land, 9).get()); k = Pen(w, h).text(w / 2 + 5, h * .53, text, h * .92, '800-normal', squeeze=1.18).get(); t.paint(hexa('121214'), k); t.bump(k * .8, 270); return dirt(t, 0, seed + 1, 270, .05, .15)
    return f
PLATES = dict(p_estate=('KVN 48R', 'S'), p_hatch=('ORF 21K', 'S'), p_suv=('HJX 90B', 'S'), p_pickup=('TLA 66D', 'S'), p_van=('BWG 37H', 'S'), p_ambulance=('NYS 12E', 'S'), p_camper=('QV-583-ZH', 'F'), p_trailer=('RMD 05P', 'S'))
for _i, (_k, _q) in enumerate(PLATES.items()): region(_k, 136, 30, .52, .11)(plates(*_q, 311 + 2 * _i))
@region('dash', 176, 56, 1.40, .42)
def dash(w, h):
    """The dashboard as one sees it through the side glass: dials, radio, vents."""
    t = plain(w, h, '202124', .7, 341, .08); p = Pen(w, h).box(12, 10, 70, 34, 4).box(84, 16, 116, 38, 2).box(124, 12, 168, 24, 3).get(); t.paint(hexa('0b0b0c'), p, .4); d = Pen(w, h).ring(28, 22, 9, 1.4).ring(52, 22, 9, 1.4); d.line([(28, 22), (22, 17)], 1.2).line([(52, 22), (58, 17)], 1.2); t.paint(hexa('d9d9d3'), d.get()); r = Pen(w, h)
    for y in (20, 25, 30, 35): r.line([(87, y), (113, y)], 1)
    for x in range(127, 168, 5): r.line([(x, 13), (x, 23)], 1)
    return t.paint(hexa('5f6265'), r.get())
@region('battenburg', 256, 44, 3.2, .55)
def battenburg(w, h):
    """Two rows of yellow and green fields, reflecting sheeting."""
    X, Y = np.meshgrid(np.arange(w), np.arange(h)); k = ((X // 32 + Y // 22) % 2).astype('f'); t = plain(w, h, 'c9d420', .35, 351, .05); t.paint(hexa('0f6a3a'), k, .35); t.shade(1 - .03 * ((X + Y) % 5 == 0)); return dirt(t, 0, 352, 80, .10, .10)
@region('ambulans', 176, 34, 1.3, .25)
def ambulans(w, h): t = plain(w, h, 'd8dc4a', .35, 353, .04); return t.paint(hexa('0f5a34'), Pen(w, h).text(w / 2, h / 2, 'AMBULANS', h * .92, squeeze=1.12).get(), .35)
@region('stripes', 256, 48, 6.0, .50)
def stripes(w, h):
    """The stripes of an old motorhome, bleached by the sun."""
    t = plain(w, h, 'd3cdbd', .5, 355, .06); 
    for a, b, c in ((.08, .30, '8a4a22'), (.36, .56, 'b8742a'), (.62, .74, 'c9a25a'), (.80, .88, '6a5a48')): t.paint(hexa(c), np.broadcast_to(step(a - .01, a + .01, (np.arange(h) + .5) / h)[:, None] * step(b + .01, b - .01, (np.arange(h) + .5) / h)[:, None], (h, w)))
    return t.paint(hexa('d3cdbd'), .12 + .25 * noise(h, w, 80, 356, 3))
@region('toolboard', 200, 128, 1.5, .96)
def toolboard(w, h):
    """The wall of a workshop van: perforated board, spanners in a row, hammer, pliers, saw, cables."""
    t = plain(w, h, '6f7478', .6, 361, .06); X, Y = np.meshgrid(np.arange(w), np.arange(h)); t.shade(1 - .5 * (((X % 7) < 2) & ((Y % 7) < 2))); sh, m, r, b = (Pen(w, h) for _ in range(4))
    for i in range(11): x = 10 + i * 8.5; l = 18 + i * 2.6; [p.line([(x + dx, 10), (x + dx, 10 + l)], 2.4).disc(x + dx, 10, 3.0).ring(x + dx, 11 + l, 2.6, 1.8) for p, dx in ((sh, 1.6), (m, 0))]
    for i in range(6): x = 118 + i * 12; [p.line([(x + dx, 28), (x + dx, 46)], 1.8) for p, dx in ((sh, 1.5), (m, 0))]; (r if i % 2 else b).box(x - 2.6, 10, x + 2.6, 28, 2)
    [p.box(14 + dx, 72, 44 + dx, 82, 1).box(26 + dx, 80, 32 + dx, 116, 1) for p, dx in ((sh, 2), (m, 0))]; r.box(26, 92, 32, 116, 2); [p.poly([(62 + dx, 74), (126 + dx, 84), (126 + dx, 90), (62 + dx, 92)]) for p, dx in ((sh, 2), (m, 0))]; r.box(56, 72, 72, 94, 4)
    for q in (0, 7, 14): sh.ring(162 + 1.5, 92, 12 + q, 3); b.ring(162, 92, 12 + q, 2.4)
    k = sh.get(.4); t.shade(1 - .6 * k); t.paint(hexa('b9bcbd'), m.get(), .2); t.paint(hexa('a3201a'), r.get(), .45); t.paint(hexa('16181a'), b.get(), .6); return t.bump(gaussian_filter(m.get() + r.get() + b.get(), .5) * 4, 133)

# ---- Buildings ----
@region('roof', 2048, 246, 8.8, 1.035, strip=True)
def roof(w, h):
    """Three courses of clay pantiles, 44 tiles across. Each course begins just below the lips of the one above it."""
    s = source('roof_09', 512, 512); lips = [int(v * 512 / 478) for v in (31, 108, 184, 267, 345, 428)]; t = Tex(np.zeros((h, w, 3), 'f')); r = np.random.default_rng(371); H = h // 3
    for k in range(3):
        y0, y1 = lips[k] + 3, lips[k + 1] + 5
        for x in range(4): q = s.cut(int(r.integers(12)) * 512 // 11, y0, 512, y1 - y0); i = np.linspace(0, y1 - y0 - 1, H).round().astype(int); q = q.each(lambda v: v[i]); t.put(q, x * 512, (2 - k) * H)
    y = t.d @ LUM; c = mix(np.broadcast_to(hexa('77402c'), t.d.shape), np.broadcast_to(hexa('8f563d'), t.d.shape), noise(h, w, 40, 372, 1, 1.0)); t.d = mix(t.d * 1.15, c * (y / np.median(y))[..., None] ** 1.1, .62 + 0 * y); t.paint(hexa('4a4b34'), step(.60, .85, noise(h, w, 120, 373, 2)) * .45); t.d *= (.80 + .35 * noise(h, w, 400, 374, 2))[..., None]; t.n *= 1.5; t.r = np.full_like(t.r, .88); return t
SWATCH.update(rooftile=('74432f', .88), tar=('232323', .95)); [region(_k, 40, 40, .30, flat=True)(swatch(_k, 40)) for _k in ('rooftile', 'tar')]
def from_afar(strip, boards):
    """A whole wall of upright boards in one small picture."""
    def f(w, h):
        t = Tex(np.zeros((h, w, 3), 'f')); src = globals()[strip](2048, REGIONS[strip]['h']).turn(); W = src.size[0]; i = (np.arange(w) * (boards / 4 * W) / w).astype(int); j = np.linspace(0, 2047 * .45, h).astype(int); big = src.each(lambda v: v[:, i % W][j]); t = big; x = (np.arange(w) / w * boards) % 1; t.shade(1 - .35 * (x < .16) + .12 * ((x > .16) & (x < .34))); t.n *= .3; return t
    return f
region('falu_far', 240, 72, 8.0, 3.0)(from_afar('falu', 40)); region('grey_wood_far', 128, 64, 3.5, 2.2)(from_afar('grey_wood', 14))
@region('brick', 168, 168, .62, .62)
def brick(w, h): s = source('red_brick_03', 256, 256); t = s.cut(5, 6, w, h); t.tone(.13, .15, None, 1.1); return t.paint(SOOT, np.linspace(.55, 0, h)[:, None] * noise(h, w, 60, 381) * 1.2)
def panelled(c, glazed, seed):
    """A front door: planks above, panels below, a letter slot; `glazed`: six panes in the upper half."""
    def f(w, h):
        t = plain(w, h, c, .45, seed, .06); g = t.d.copy(); H = np.zeros((h, w), 'f'); p = Pen(w, h)
        for x0, x1 in ((12, w / 2 - 5), (w / 2 + 5, w - 12)): p.box(x0, h * .58, x1, h - 16, 1)
        q = p.get(); e = np.clip(q - gaussian_filter(q, 2.2), 0, 1); t.shade(1 - .5 * e * 2).shade(1 - .25 * np.clip(gaussian_filter(q, 1) - q, 0, 1)); H += 8 * gaussian_filter(q, 1.5)
        if glazed: k = Pen(w, h); [k.box(12 + i * (w - 24) / 2 + 3, 14 + j * h * .165 + 2, 12 + (i + 1) * (w - 24) / 2 - 3, 14 + (j + 1) * h * .165 - 2) for i in range(2) for j in range(3)]; m = k.get(); t.paint(hexa('1d2428'), m, .08); H -= 10 * m
        else: x = np.arange(w); l = ((x % 13) < 1.2) & (x > 10) & (x < w - 10); t.shade(np.where(l[None] & (np.arange(h)[:, None] < h * .53) & (np.arange(h)[:, None] > 12), .55, 1.0).astype('f')); m = Pen(w, h).box(w * .30, h * .44, w * .70, h * .475, 1).get(); t.paint(hexa('a8823c'), m, .35)
        t.bump(H, 110); return dirt(t, 0, seed + 3, 110, .12, .08)
    return f
region('door_green', 96, 216, .9, 2.0)(panelled('27463a', False, 385)); region('door_glass', 96, 216, .9, 2.0)(panelled('d2cfc3', True, 388))
@region('rustsheet', 208, 96, 3.9, 1.8)
def rustsheet(w, h):
    t = plain(w, h, '8b8f8f', .5, 391, .12); x = np.arange(w); t.shade(1 - .10 * (x % 52 < 1.5)); rust(t, .22, 392, 34); t.shade(1 - .25 * (np.abs(np.arange(h) - h * .52) < 1)[:, None]); return t.paint(hexa('4d5a33'), step(.55, .9, noise(h, w, 40, 394)) * .35, .95)
@region('birch', 112, 64, .40, .23)
def birch(w, h):
    """Birch bark: white with dark lines round the stem, brown where it has split."""
    t = plain(w, h, 'b8b0a2', .8, 401, .12); p = Pen(w, h); r = np.random.default_rng(402)
    for _ in range(46): x, y = r.uniform(0, w), r.uniform(0, h); l = r.uniform(2, 11); p.line([(x, y - l / 2), (x + r.normal(0, .5), y + l / 2)], r.uniform(.6, 1.8), int(r.uniform(90, 255)))
    t.paint(hexa('3a302a'), p.get()); return t.paint(hexa('6b5440'), step(.58, .75, noise(h, w, 34, 403)) * .85)
@region('logs', 176, 176, 1.5, 1.5)
def logs(w, h):
    """The front of a stack of firewood, seen in the gaps and from far away."""
    r = np.random.default_rng(411); t = plain(w, h, '1b1510', .95, 410); y = 4
    while y < h + 8:
        x = r.uniform(-8, 0)
        while x < w + 8:
            q = r.uniform(5, 8.6); a = np.sort(r.uniform(0, TAU, 3)) if r.random() < .6 else np.linspace(0, TAU, 8); p = [(x + q + math.cos(k) * q, y + math.sin(k) * q) for k in a] if len(a) > 3 else [(x + q + math.cos(k0) * q, y + math.sin(k0) * q) for k0 in np.linspace(a[0], a[0] + 3.6, 7)]; m = Pen(w, h, 2).poly(p).get(.6); c = hexa(('b39a72', 'a58a62', '9c8a70', 'b8a586')[int(r.integers(4))]) * r.uniform(.6, 1.05); t.paint(c, m, .9); x += 2 * q * .93
        y += 12
    X, Y = np.meshgrid(np.arange(w), np.arange(h)); return t.shade(.78 + .44 * noise(h, w, 5, 412, 1, .8))
@region('leaves', 64, 64, .3, .3)
def leaves(w, h):
    t = plain(w, h, '1d2f16', .7, 421, .2); r = np.random.default_rng(422)
    for c in ('2f4d1f', '45662a', '5d7f36', '3a5a26'):
        p = Pen(w, h)
        for _ in range(70): x, y, a = r.uniform(0, w), r.uniform(0, h), r.uniform(0, TAU); d = r.uniform(1.5, 3.6); p.poly([(x, y), (x + math.cos(a + .5) * d, y + math.sin(a + .5) * d), (x + math.cos(a) * d * 1.8, y + math.sin(a) * d * 1.8), (x + math.cos(a - .5) * d, y + math.sin(a - .5) * d)])
        t.paint(hexa(c), p.get())
    p = Pen(w, h); [p.disc(r.uniform(0, w), r.uniform(0, h), 1.8) for _ in range(9)]; return t.paint(hexa('b8342c'), p.get())
def sheet_of(w, h, seed, c='dcd9cd'): return plain(w, h, c, .55, seed, .05)
def lines(p, x0, x1, y, step_, n, seed, size=1.0):
    r = np.random.default_rng(seed); [p.line([(x0, y + i * step_), (x0 + (x1 - x0) * r.uniform(.55, 1), y + i * step_)], size) for i in range(n)]; return p
@region('timetable', 104, 140, .48, .65)
def timetable(w, h):
    t = sheet_of(w, h, 431); t.paint(hexa('1c4f86'), Pen(w, h).box(0, 0, w, 24).get()); t.paint(hexa('e6e4dc'), Pen(w, h).text(w / 2, 12, 'TIDTABELL', 15).get()); p = Pen(w, h).text(8, 34, 'Linje 74  Björkås', 10, '800-normal', 'lm')
    for c in range(5):
        for i in range(14): p.text(16 + c * 18.5, 48 + i * 6.3, f'{6 + i}.{(7 * i + 13 * c) % 60:02d}', 5.6, '500-normal')
    t.paint(hexa('1b1d20'), p.get()); t.shade(1 - .25 * Pen(w, h).line([(25, 43), (25, 134)], .6).line([(6, 43), (w - 6, 43)], .8).get()); return t.paint(DUST, step(.55, 1, noise(h, w, 50, 432)) * .35)
@region('poster', 88, 124, .30, .42)
def poster(w, h):
    """A home-made poster for the rally."""
    t = sheet_of(w, h, 435, 'd9b23c'); t.paint(hexa('17191c'), Pen(w, h).text(w / 2, 18, 'RALLY', 26).text(w / 2, 40, 'LÖRDAG 10–16', 10).text(w / 2, h - 22, 'VÄGEN AVSTÄNGD', 10).text(w / 2, h - 10, 'Tack för visad hänsyn', 7, '500-normal').get()); p = Pen(w, h).poly([(8, 88), (22, 66), (38, 72), (54, 56), (80, 80), (80, 92), (8, 92)]).get(); t.paint(hexa('2a4b3a'), p); t.paint(hexa('b0392a'), Pen(w, h).poly([(30, 84), (36, 76), (52, 76), (60, 84), (66, 85), (66, 90), (28, 90)]).disc(38, 91, 4).disc(58, 91, 4).get()); return t.paint(DUST, step(.55, 1, noise(h, w, 40, 436)) * .3)
@region('note', 56, 80, .21, .30)
def note(w, h): t = sheet_of(w, h, 441); p = Pen(w, h).text(w / 2, 10, 'BORTSPRUNGEN', 8); lines(p, 8, w - 8, 52, 5, 4, 442); t.paint(hexa('1b1d20'), p.get()); return t.paint(hexa('7a6a58'), Pen(w, h).box(12, 17, w - 12, 46).get()).paint(hexa('3a2f26'), Pen(w, h).disc(w / 2, 34, 8).disc(w / 2 + 5, 26, 5).get())
@region('panel', 160, 112, 3.1, 2.1)
def panel(w, h):
    """Sheet of a snack stall, tinted per copy: ribs and rivets."""
    t = plain(w, h, 'eeeeea', .4, 451, .04); x = np.arange(w); k = np.zeros((h, w), 'f'); k[:, x % 20 == 0] = 1; t.shade(1 - .18 * k); t.bump(1.5 * k, 52); return dirt(t, 0, 452, 52, .25, .10)
@region('awning', 192, 64, 2.7, 1.2)
def awning(w, h):
    t = plain(w, h, 'd9d5c8', .85, 455, .05); x = np.arange(w); t.paint(hexa('a32a1e'), np.broadcast_to(((x // 16) % 2 == 0).astype('f'), (h, w))); t.shade(1 - .12 * (x % 16 < 1)); t.paint(DUST, .10 + .30 * step(.5, 1, noise(h, w, 50, 456, 1, 1.2))); return t
@region('menu', 112, 160, .64, .96)
def menu(w, h):
    """A blackboard with prices in chalk."""
    t = plain(w, h, '22262a', .85, 461, .15); t.paint(hexa('6b5237'), Pen(w, h).box(0, 0, w, h).box(5, 5, w - 5, h - 5, 0, 0).get(), .7); p = Pen(w, h).text(w / 2, 20, 'MENY', 20)
    for i, (a, b) in enumerate((('Korv m. bröd', '30'), ('Tunnbrödsrulle', '65'), ('Hamburgare', '75'), ('Pommes', '35'), ('Våffla', '40'), ('Kaffe', '20'), ('Festis', '15'))): p.text(12, 42 + i * 15, a, 11, '500-normal', 'lm').text(w - 12, 42 + i * 15, b, 11, '500-normal', 'rm')
    t.paint(hexa('d8d6cc'), p.get() * (.6 + .4 * noise(h, w, 5, 462))); return t.paint(hexa('8b8d8c'), step(.5, .9, noise(h, w, 40, 463)) * .15)
@region('kiosk_sign', 200, 90, 1.04, .47)
def kiosk_sign(w, h):
    t = plain(w, h, 'e0c66a', .4, 465, .05); t.paint(hexa('8f1f18'), Pen(w, h).box(0, 0, w, h).box(5, 5, w - 5, h - 5, 4, 0).get()); t.paint(hexa('8f1f18'), Pen(w, h).text(w * .58, h * .40, 'GRILL', 46).get()); t.paint(hexa('2a2623'), Pen(w, h).text(w * .58, h * .76, 'KORV · KAFFE · VÅFFLOR', 15).get()); t.paint(hexa('b9813a'), Pen(w, h).box(12, 38, 60, 56, 9).get()); t.paint(hexa('8a3a1e'), Pen(w, h).box(8, 34, 64, 48, 7).get()); return t.paint(hexa('d9a52a'), Pen(w, h).line([(14, 41), (22, 37), (30, 43), (38, 37), (46, 43), (58, 38)], 2.4).get())

# ---- Rally ----
@region('cloth', 272, 144, 3.0, 1.6)
def cloth(w, h):
    """Coated polyester, tinted per copy: folds from the bag it lives in, hems, a little dirt."""
    t = plain(w, h, 'e9e9e6', .62, 501, .04, .02); p = (noise(h, w, 58, 502, 1, 1.9) - .5) * 26 + (noise(h, w, 22, 503, 2.0, 1.7) - .5) * 8; x, y = np.meshgrid(np.arange(w), np.arange(h)); p += 3.0 * np.exp(-(((x % (w / 4)) - w / 8) / 1.6) ** 2) + 2.4 * np.exp(-(((y % (h / 2)) - h / 4) / 1.6) ** 2); t.bump(p, 90); t.shade(1 + (p - gaussian_filter(p, 7)) * .012); return t.paint(DUST, .05 + .20 * step(.55, 1, noise(h, w, 70, 504)), .75)
@region('bale_side', 512, 160, 4.0, 1.25)
def bale_side(w, h):
    """The round side of a bale: straw wound round it, under a net of thin white threads."""
    t = straw(w, h, 128, 511, spread=.30, long=.26); y = np.arange(h); t.shade((1 + (noise(h, w, 90, 516, .4) - .5) * .5)); p = Pen(w, h); r = np.random.default_rng(517); gap = 5.9; rows = int(h / gap) + 1
    for i in range(rows): y0 = 3 + i * gap; xs = np.linspace(0, w, 33); p.line([(x, y0 + .5 * math.sin(x * .049 + i)) for x in xs], .6, 255)
    for i in range(rows - 1): y0 = 3 + i * gap; p.line([(j * 8 + r.normal(0, .5), y0 + (gap if (j + i) % 2 else 0)) for j in range(w // 8 + 2)], .45, 235)
    net = p.get(); t.shade(1 - .25 * np.roll(net, 1, 0)); t.paint(hexa('d9d7cd'), net * 1.0, .6); return t.shade(.72 + .28 * step(0, .07, np.minimum(y, h - 1 - y)[:, None] / h * np.ones((1, w))))
@region('bale_end', 160, 160, 1.25, 1.25)
def bale_end(w, h):
    """The end of a bale: straw wound in a spiral."""
    c = w / 2; t = straw(w, h, 128, 521, lambda x, y: math.atan2(-(x - c), -(y - c)), .55, .13); x, y = np.meshgrid(np.arange(w) - c, np.arange(h) - c); d = np.hypot(x, y); a = np.arctan2(y, x); k = .5 + .5 * np.sin((d / 7.5 - a / TAU) * TAU + 9 * (noise(h, w, 50, 524) - .5)); k *= .3 + 1.2 * noise(h, w, 36, 525); t.shade(.86 + .22 * k); return t.bump(7 * k, 128)
@region('straw_block', 240, 112, .90, .42)
def straw_block(w, h):
    """The side of a small bale: pressed in slices a hand wide."""
    t = straw(w, h, 267, 531, spread=.45, long=.13, thick=.0034, layers=9); x = np.arange(w)[None] + 9 * (noise(h, w, 60, 534) - .5); k = np.abs(np.sin(x / w * math.pi * 9)) ** .5; t.shade(.70 + .38 * k); return t.bump(12 * k, 267)
@region('tyre_paint', 320, 64, 1.0, .20)
def tyre_paint(w, h):
    """An old tyre painted light, tinted per copy: tread in the upper part, sidewall in the lower; the paint is worn on the ribs."""
    x, y = np.meshgrid(np.arange(w), np.arange(h)); v = y / 40; g = np.zeros((h, w), 'f'); [np.maximum(g, step(.034, .014, np.abs(v - c)), out=g) for c in (.27, .5, .73)]; d = 16; k = ((x + np.abs(v - .5) * 22) % d) / d; g = np.maximum(g, step(.16, .08, np.abs(k - .5)) * (np.abs(v - .5) > .25) * .9) * (y < 40)
    ribs = np.maximum(step(1.6, .4, np.abs(y - 46)), step(1.4, .3, np.abs(y - 58))) * (y >= 40); t = plain(w, h, 'dcdad2', .6, 571, .08, .05); t.shade(1 - .55 * g).bump(-5 * g + 2 * ribs, 320); t.paint(hexa('1c1b1a'), step(.70, .74, noise(h, w, 34, 574, 1, 1.5) * .85 + noise(h, w, 5, 575, 1, .9) * .25 - g * .3 + ribs * .10) * .85, .9)
    return t.paint(MUD, .06 + .40 * step(.45, .95, noise(h, w, 60, 576)), .9)
@region('ext_label', 48, 72, .13, .20)
def ext_label(w, h):
    t = plain(w, h, 'c9c6bb', .4, 541, .04); t.paint(hexa('a81c16'), Pen(w, h).box(0, 0, w, 14).get()); t.paint(hexa('e9e7e0'), Pen(w, h).text(w / 2, 7, 'PULVER 6 kg', 8.5).get()); p = Pen(w, h)
    for i in range(3): p.disc(9 + i * 15, 26, 4.5); 
    lines(p, 5, w - 5, 38, 4, 8, 542, .8); return t.paint(hexa('25272a'), p.get()).paint(hexa('a81c16'), Pen(w, h).text(9, 26, 'A', 6).text(24, 26, 'B', 6).text(39, 26, 'C', 6).get())
@region('gen_side', 160, 78, 1.70, .82)
def gen_side(w, h):
    """The side of a generator hood: sheet with a pressed edge, two doors, hinges, a stripe with the hirer's name, rain and mud."""
    t = plain(w, h, 'c9910f', .42, 581, .07, .02); p = Pen(w, h).line([(3, 3), (w - 3, 3), (w - 3, h - 3), (3, h - 3), (3, 3)], 1).line([(w * .5, 3), (w * .5, h - 3)], 1).get(); t.shade(1 - .6 * p).bump(-2.5 * p, 94); q = Pen(w, h)
    for x in (6, w * .5 - 7, w * .5 + 4, w - 9): [q.box(x, y, x + 3, y + 5) for y in (22, h - 17)]
    t.paint(hexa('1b1c1e'), q.get(), .5).bump(2 * q.get(), 94); t.paint(hexa('24272b'), Pen(w, h).box(3.6, 8, w - 3.6, 17).get(), .4); t.paint(hexa('d9d6cc'), Pen(w, h).text(w * .25, 12.5, 'KVARNSJÖ HYR', 7).text(w * .75, 12.5, 'MASKIN 14', 7).get()); r = np.random.default_rng(582)
    run = np.repeat(noise(1, w, 5, 583, 1, 1.0), h, 0) * np.linspace(.2, 1, h)[:, None]; t.paint(hexa('5b4a30'), step(.52, .9, run) * .35, .7); t.paint(hexa('3b2415'), step(.80, .86, noise(h, w, 7, 584, 1, 1.0) + p * .10) * .8, .9); return dirt(t, 0, 585, 94, .16, .14)
@region('timecard', 56, 76, .21, .29)
def timecard(w, h):
    t = sheet_of(w, h, 551, 'dedccf'); t.paint(hexa('c23a22'), Pen(w, h).box(0, 0, w, 10).get()); p = Pen(w, h).text(w / 2, 5, 'TIDKORT', 8)
    for i in range(6): p.line([(4, 18 + i * 9.5), (w - 4, 18 + i * 9.5)], .7)
    for x in (4, 26, 40, w - 4): p.line([(x, 18), (x, 65.5)], .7)
    for i in range(4): p.text(33, 23 + i * 9.5, f'{9 + i}.{(17 * i + 4) % 60:02d}', 7, '500-normal')
    return t.paint(hexa('24314e'), p.get())
@region('laptop', 88, 58, .34, .23)
def laptop(w, h):
    t = plain(w, h, '2a2c2f', .5, 555, .05); p = Pen(w, h)
    for j in range(5): [p.box(7 + i * 6.2, 6 + j * 6, 12 + i * 6.2, 11 + j * 6, .6) for i in range(12)]
    p.box(32, 40, 56, 54, 1); return t.paint(hexa('111214'), p.get(), .6)
@region('listing', 88, 56, .34, .21)
def listing(w, h):
    """What the timing program shows."""
    t = plain(w, h, '10161c', .15, 557, .02, .0); p, q = Pen(w, h), Pen(w, h); p.text(5, 6, 'SS 4  FINISH', 7, '800-normal', 'lm')
    for i in range(7): y = 15 + i * 6; p.text(5, y, f'{i + 1}', 5.5, '500-normal', 'lm').text(14, y, ('Alm', 'Berg', 'Dahl', 'Eker', 'Falk', 'Gran', 'Hav')[i], 5.5, '500-normal', 'lm'); (q if i == 0 else p).text(w - 6, y, f'4.{(12 + i * 7) % 60:02d}.{i * 3 % 10}', 5.5, '500-normal', 'rm')
    return t.paint(hexa('b9c4cc'), p.get()).paint(hexa('4fc36a'), q.get())
@region('gen_panel', 88, 60, .66, .45)
def gen_panel(w, h):
    """The control panel of a generator: meter, switches, sockets."""
    t = plain(w, h, '3a3d40', .5, 561, .06); p = Pen(w, h).disc(16, 17, 9).get(); t.paint(hexa('d5d3ca'), p, .3); t.paint(SOOT, Pen(w, h).line([(16, 21), (22, 12)], 1.2).get()); b = Pen(w, h)
    for i in range(3): b.box(34 + i * 17, 32, 47 + i * 17, 46, 2)
    t.paint(hexa('1f4f8f'), b.get(), .5); t.paint(hexa('0e1011'), Pen(w, h).disc(40, 39, 4).disc(57, 39, 4).disc(74, 39, 4).get()); t.paint(hexa('b8241a'), Pen(w, h).disc(40, 14, 4.5).get(), .4); t.paint(hexa('3f8f45'), Pen(w, h).disc(54, 14, 4.5).get(), .4); return t.paint(hexa('c9c7bd'), Pen(w, h).box(8, 34, 26, 52, 1).get()).paint(hexa('d9a512'), Pen(w, h).poly([(72, 8), (80, 20), (64, 20)]).get())
@region('crate_side', 88, 48, .60, .33)
def crate_side(w, h):
    """A stacking crate: ribs, a grip."""
    t = plain(w, h, '8f979c', .55, 565, .08); x, y = np.meshgrid(np.arange(w), np.arange(h)); k = ((x % 11 < 1.6) | (y < 4) | (y > h - 4) | (np.abs(y - h * .55) < 1.2)).astype('f'); g = Pen(w, h).box(w * .34, 9, w * .66, 17, 3).get(); t.shade(.80 + .22 * k); t.bump(5 * k * (1 - g), 146); t.paint(hexa('14161a'), g, .8); return dirt(t, 0, 566, 146, .12, .12)

def table():
    """Where each region lies, in pixels: strips from the top, cells below, tallest first."""
    at, y = {}, 0
    for k, r in REGIONS.items():
        if r['strip']: at[k] = (0, y + PAD); y += r['h'] + 2 * PAD
    top = np.full(SIDE, y)   # skyline: every cell goes where it ends lowest
    for k, r in sorted(((k, r) for k, r in REGIONS.items() if not r['strip']), key=lambda q: (-q[1]['h'], -q[1]['w'])):
        w, h = r['w'] + 2 * PAD, r['h'] + 2 * PAD; xs = [0, *(np.flatnonzero(np.diff(top)) + 1)]; x = min((x for x in xs if x + w <= SIDE), key=lambda x: (top[x:x + w].max(), x)); y = int(top[x:x + w].max()); at[k] = (int(x) + PAD, y + PAD); top[x:x + w] = y + h
    table.used = int(top.max()); assert table.used <= SIDE, f'the atlas is full: {table.used} rows'; return at
def paint(only=()):
    """Paints the regions, keeps each one in .cache/road/tex, and puts the atlas together."""
    import hashlib, inspect
    os.makedirs(BUILD + 'tex', exist_ok=True); at = table(); D, N, R = np.full((SIDE, SIDE, 3), .1, 'f'), np.zeros((SIDE, SIDE, 2), 'f'), np.full((SIDE, SIDE), .8, 'f')
    tools = open(__file__).read().split('# ---- Regions ----')[0]
    for k, r in REGIONS.items():
        src = tools + inspect.getsource(r['paint']) + str(SWATCH.get(k)) + repr([c.cell_contents for c in (r['paint'].__closure__ or ()) if isinstance(c.cell_contents, (str, int, float, list, tuple))]); f = f'{BUILD}tex/{k}.npz'; h = hashlib.md5((src + str((r['w'], r['h']))).encode()).hexdigest(); q = np.load(f, allow_pickle=False) if os.path.exists(f) else None
        if q is None or str(q['key']) != h or k in only: t = r['paint'](r['w'], r['h']); np.savez(f, key=h, d=t.d, n=t.n, r=t.r); print('painted', k, flush=True)
        else: t = Tex(q['d'], q['n'], q['r'])
        x, y = at[k]; w, h = r['w'], r['h']; assert t.d.shape == (h, w, 3), (k, t.d.shape); i = np.arange(-PAD, h + PAD).clip(0, h - 1); j = np.arange(w) if r['strip'] else np.arange(-PAD, w + PAD).clip(0, w - 1); a = (slice(y - PAD, y + h + PAD), slice(0, w) if r['strip'] else slice(x - PAD, x + w + PAD)); D[a], N[a], R[a] = t.d[i][:, j], t.n[i][:, j], t.r[i][:, j]
    n = N / np.sqrt(1 + (N ** 2).sum(-1, keepdims=True)); u = lambda v: np.uint8(np.clip(v, 0, 1) * 255 + .5); return u(srgb(D)), u(np.concatenate([n * .5 + .5, np.clip(R, .04, 1)[..., None]], -1))
def save(out, q=84, qn=86):
    c, n = paint(); Image.fromarray(c).save(BUILD + 'things.png'); Image.fromarray(n).save(BUILD + 'things_n.png'); Image.fromarray(c).save(out + 'things.webp', quality=q, method=5); Image.fromarray(n).save(out + 'things_n.webp', quality=qn, method=5); print('atlas', table.used, 'of', SIDE, 'rows,', [os.path.getsize(out + f) // 1024 for f in ('things.webp', 'things_n.webp')], 'kB')
