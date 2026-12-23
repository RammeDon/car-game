"""
The shared textures of the things beside the road: colour in things.webp, normal x, normal y (up is up) and roughness in things_n.webp.

Every surface is a region. Strips run across the whole width and wrap to the sides, so boards and pipes can be as long as they like; cells
hold one picture. `regions` lists them; kit.py asks `table()` where each one lies and how many metres it shows. Painted by code, except
for wood, roof tiles, brick, concrete, bark and chequer plate, which come from Poly Haven (CC0).
"""
import glob, json, math, os, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter, map_coordinates

SIDE = 2048; PAD = 4; TAU = 2 * math.pi
SRC, FONTS, BUILD = '.cache/src/tex/', '.cache/fonts/', '.cache/road/'
SOURCES = ['roof_09', 'old_planks_02', 'weathered_planks', 'red_brick_03', 'rough_wood', 'concrete_wall_006', 'pine_bark', 'metal_plate', 'withered_grass']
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
    def shade(s, k): s.d = s.d * (k[..., None] if np.ndim(k) == 2 else k); return s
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

def wood(name, lo, hi, length):
    """A photographed wall of upright boards, turned so that they lie, at 256 pixels to the metre."""
    return source(name, length, length).turn()
OLD = lambda: wood('old_planks_02', 0, 0, 512); WEATHERED = lambda: wood('weathered_planks', 0, 0, 512)
def rows_of(positions, length): return [(int(a * length) + 1, int(b * length) - 1) for a, b in zip(positions, positions[1:])]
# Where the joints between the boards of the photographs are (turned a quarter to the left: right becomes up)
OLD_ROWS = lambda L: rows_of([1 - v for v in (.997, .868, .738, .595, .455, .313, .163, .012)], L)
WEA_ROWS = lambda L: rows_of([1 - v for v in (.955, .845, .732, .618, .506, .397, .285, .168, .062)], L)

@region('falu', 2048, 176, 8.0, .6875, strip=True)
def falu(w, h):
    """Boards with Falun red: a flat, chalky paint that lets the grain through and fades where the rain hits it."""
    t = boards(OLD(), OLD_ROWS(512), w, h, 3, 512, 512, 4); y = t.d @ LUM; k = np.clip(y / gaussian_filter(y, 14, mode='wrap'), .4, 1.7); fade = noise(h, w, 260, 5, .3); f2 = noise(h, w, 30, 6, .15)
    c = mix(hexa('6a2118'), hexa('86382a'), fade); c = mix(np.broadcast_to(c, t.d.shape), np.broadcast_to(hexa('4a1711'), t.d.shape), step(.62, .9, f2) * .7); t.d = c * (k ** .85)[..., None] * (y / y.mean())[..., None] ** .15; t.n *= 1.3; t.r = np.full_like(t.r, .93); return t
@region('grey_wood', 2048, 160, 8.0, .625, strip=True)
def grey_wood(w, h):
    t = boards(OLD(), OLD_ROWS(512), w, h, 11, 512, 512, 4); t.tone(.17, .72, (1, .97, .92), 1.35); t.d *= (.75 + .5 * noise(h, w, 300, 12, .25))[..., None]; t.n *= 1.5; t.r = np.clip(t.r * .3 + .65, 0, 1); return t
@region('white_wood', 2048, 64, 8.0, .25, strip=True)
def white_wood(w, h):
    """White oil paint on planed boards, a little grey with the years."""
    t = boards(OLD(), OLD_ROWS(512), w, h, 17, 512, 512, 2); y = t.d @ LUM; k = y / gaussian_filter(y, 10, mode='wrap'); t.d = hexa('d6d3c8') * np.clip(k, .5, 1.25)[..., None] ** .28; t.n *= .5
    n = noise(h, w, 80, 18, .2); t.paint(hexa('8f897b'), step(.60, .92, n) * .5); t.r = np.full_like(t.r, .55); return t
@region('timber', 2048, 128, 8.0, .5, strip=True)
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
    def paint(w, h): t = plain(w, h, c, r, i, .10, .05); return t.paint(DUST, step(.6, 1, noise(h, w, 14, i + 5)) * (.10 if r < .2 else .2), .8)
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

@region('milestone', 176, 264, .56, .84)
def milestone(w, h):
    """Cast iron: a frame, a wreath with an open crown-like ring of leaves, the distance and a year. Relief, picked out in paint."""
    X, Y = w, h; f = Pen(w, h); f.box(6, 6, w - 6, h - 6, 5).box(11, 11, w - 11, h - 11, 3, 0); cx = w / 2; o = Pen(w, h)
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
@region('container', 208, 208, 1.65, 1.65)
def container(w, h):
    """One side of a glass bank: green steel, pressed panel, a sign that asks for clear glass."""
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



def table():
    """Where each region lies, in pixels: strips from the top, cells below, tallest first."""
    at, y = {}, 0
    for k, r in REGIONS.items():
        if r['strip']: at[k] = (0, y + PAD); y += r['h'] + 2 * PAD
    x = row = 0
    for k, r in sorted(((k, r) for k, r in REGIONS.items() if not r['strip']), key=lambda q: (-q[1]['h'], -q[1]['w'])):
        w, h = r['w'] + 2 * PAD, r['h'] + 2 * PAD
        if x + w > SIDE: x = 0; y += row; row = 0
        at[k] = (x + PAD, y + PAD); x += w; row = max(row, h)
    table.used = y + row; assert table.used <= SIDE, f'the atlas is full: {table.used} rows'; return at
def paint(only=()):
    """Paints the regions, keeps each one in .cache/road/tex, and puts the atlas together."""
    import hashlib, inspect
    os.makedirs(BUILD + 'tex', exist_ok=True); at = table(); D, N, R = np.full((SIDE, SIDE, 3), .1, 'f'), np.zeros((SIDE, SIDE, 2), 'f'), np.full((SIDE, SIDE), .8, 'f')
    tools = open(__file__).read().split('# ---- Regions ----')[0]
    for k, r in REGIONS.items():
        src = tools + inspect.getsource(r['paint']) + str(SWATCH.get(k)) + (k if 'label' in k else ''); f = f'{BUILD}tex/{k}.npz'; h = hashlib.md5((src + str((r['w'], r['h']))).encode()).hexdigest(); q = np.load(f, allow_pickle=False) if os.path.exists(f) else None
        if q is None or str(q['key']) != h or k in only: t = r['paint'](r['w'], r['h']); np.savez(f, key=h, d=t.d, n=t.n, r=t.r); print('painted', k, flush=True)
        else: t = Tex(q['d'], q['n'], q['r'])
        x, y = at[k]; w, h = r['w'], r['h']; assert t.d.shape == (h, w, 3), (k, t.d.shape); i = np.arange(-PAD, h + PAD).clip(0, h - 1); j = np.arange(w) if r['strip'] else np.arange(-PAD, w + PAD).clip(0, w - 1); a = (slice(y - PAD, y + h + PAD), slice(0, w) if r['strip'] else slice(x - PAD, x + w + PAD)); D[a], N[a], R[a] = t.d[i][:, j], t.n[i][:, j], t.r[i][:, j]
    n = N / np.sqrt(1 + (N ** 2).sum(-1, keepdims=True)); u = lambda v: np.uint8(np.clip(v, 0, 1) * 255 + .5); return u(srgb(D)), u(np.concatenate([n * .5 + .5, np.clip(R, .04, 1)[..., None]], -1))
def save(out, q=84, qn=86):
    c, n = paint(); Image.fromarray(c).save(BUILD + 'things.png'); Image.fromarray(n).save(BUILD + 'things_n.png'); Image.fromarray(c).save(out + 'things.webp', quality=q, method=5); Image.fromarray(n).save(out + 'things_n.webp', quality=qn, method=5); print('atlas', table.used, 'of', SIDE, 'rows,', [os.path.getsize(out + f) // 1024 for f in ('things.webp', 'things_n.webp')], 'kB')
