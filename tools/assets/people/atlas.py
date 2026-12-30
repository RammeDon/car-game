"""One picture for everybody: bodies, heads and hair from Rocketbox, cloth drawn here. Alpha is where a person's own colours go (hair: where there is hair)."""
import glob
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, zoom
from mesh import GLOVES, JACKET, OWN, SECOND, TROUSERS, person

SRC, W, H = '.cache/crowd/src/', 4096, 2048
lin = lambda x: np.where(x <= .04045, x / 12.92, ((np.maximum(x, 0) + .055) / 1.055) ** 2.4)
cod = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
lum = lambda c: c @ np.array([.2126, .7152, .0722])
from clothes import NECK
MEAN = .42   # how bright (linear) cloth without a colour is on average

# avatar code -> name. Bodies and heads used, in the order of their cells
NAMES = {'m154': 'Medical_Male_02', 'm006': 'Male_Adult_04', 'm009': 'Male_Adult_05', 'm022': 'Male_Adult_17', 'm024': 'Male_Adult_10', 'm112': 'Delivery_Male_01', 'm023': 'Male_Adult_18', 'm010': 'Male_Adult_13', 'm007': 'Male_Adult_12', 'm106': 'Gardener_Male_01', 'm012': 'Male_Adult_14', 'm004': 'Male_Adult_03', 'f154': 'Medical_Female_03', 'f004': 'Female_Adult_04', 'f007': 'Female_Adult_07', 'f012': 'Female_Adult_12', 'f017': 'Female_Adult_14', 'f170': 'Security_Female_01', 'f005': 'Female_Adult_05', 'f019': 'Female_Adult_13', 'f009': 'Female_Adult_09'}
BODIES = ['m154', 'm154p', 'm006', 'm009', 'm022', 'm024', 'm112', 'm023', 'm010', 'm007', 'm106', 'f004', 'f007', 'f012', 'f017', 'f170']
HEADS = ['m006', 'm009', 'm022', 'm112', 'm023', 'm024', 'm010', 'm007', 'm012', 'm004', 'f004', 'f007', 'f012', 'f017', 'f005', 'f019']
HAIR = ['m006', 'm009', 'm024', 'f004', 'f007', 'f012', 'f017', 'f005', 'f019']
def cell(kind, code):
    """x, y, w, h of a cell in pixels."""
    if kind == 'body': i = BODIES.index('m154p' if code in ('f154', 'm154p') else code); return i % 8 * 512, i // 8 * 512, 512, 512
    if kind == 'head': i = HEADS.index(code); return (i * 384, 1024, 384, 384) if i < 10 else ((i - 10) * 384, 1408, 384, 384)
    i = HAIR.index(code); return i * 256, 1792, 256, 256
# Cloth: x, y, w, h
ACC = {'puffer': (2304, 1408, 512, 384), 'puffer_arm': (2816, 1408, 256, 384), 'shell': (3072, 1408, 512, 384), 'shell_arm': (3584, 1408, 256, 384), 'vest': (3840, 1024, 256, 384), 'knit': (3840, 1408, 256, 128), 'scarf': (3840, 1536, 256, 256), 'bag': (2560, 1792, 256, 256), 'strap': (2816, 1792, 32, 256), 'cap': (2848, 1792, 224, 224), 'flag_se': (3072, 1792, 256, 160), 'flag_fr': (3328, 1792, 256, 160), 'flag_grus': (3584, 1792, 256, 160), 'flag_it': (3840, 1792, 256, 160), 'solid': (3072, 1952, 1024, 96)}
SOLID = {'black': (.02, .02, .022), 'dark': (.07, .07, .075), 'steel': (.45, .46, .47), 'brass': (.42, .29, .10), 'white': (.75, .75, .73), 'red': (.50, .03, .025), 'orange': (.70, .17, .02), 'yellow': (.72, .60, .03), 'blue': (.02, .08, .30), 'green': (.03, .16, .06), 'wood': (.30, .19, .10), 'glass': (.045, .026, .016), 'screen': (.35, .42, .50), 'flame': (.9, .12, .05), 'lamp': (.95, .93, .85), 'grey': (.22, .22, .23)}
def rect(name, pad=2):
    """Texture rectangle for `sheet`: u left, v at the bottom row, u right, v at the top row."""
    x, y, w, h = ACC[name]; return (x + pad) / W, (y + h - pad) / H, (x + w - pad) / W, (y + pad) / H
def swatch(name):
    i = list(SOLID).index(name); x, y, w, h = ACC['solid']; return (x + (i + .5) * w / len(SOLID)) / W, (y + h / 2) / H


def tga(code, part, what):
    f = sorted(glob.glob(f'{SRC}{NAMES[code]}/{code}_{part}_{what}*.tga')); return Image.open(f[0]) if f else None
def cover(p, n, ids=None):
    """Which texels triangles cover; with `ids`, the number of what covers them."""
    im = Image.new('I', (n, n), -1 if ids is not None else 0); d = ImageDraw.Draw(im)
    for k, t in enumerate(p.uv): d.polygon([(x * n - .5, (1 - y) * n - .5) for x, y in t], fill=int(ids[k]) if ids is not None else 1, outline=int(ids[k]) if ids is not None else 1)
    return np.array(im)
def spread(x, has, *more):
    """Fill the empty space between the islands with the nearest colour."""
    i = distance_transform_edt(~has, return_distances=False, return_indices=True); return x[i[0], i[1]]
def lab(c):
    X = c @ np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]).T / [.9505, 1, 1.089]; f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


# What of the clothes takes a person's own colours: slot -> list of seeds (sRGB 0-255), how far from it still counts, how much the shade counts
SEEDS = {
    'm154': {JACKET: [((28, 62, 178), 34, .4)], TROUSERS: [((28, 62, 178), 34, .4)]}, 'm006': {JACKET: [((38, 42, 40), 13, .55)], TROUSERS: [((70, 62, 48), 24, .5)], SECOND: [((38, 42, 40), 13, .55)]}, 'm009': {JACKET: [((200, 170, 120), 26, .45)], TROUSERS: [((78, 58, 46), 24, .5)], SECOND: [((48, 62, 36), 20, .5)]},
    'm022': {JACKET: [((14, 62, 140), 34, .35)], TROUSERS: [((48, 62, 72), 24, .4)]}, 'm024': {JACKET: [((130, 32, 34), 34, .4)], TROUSERS: [((44, 44, 46), 16, .5)]}, 'm112': {JACKET: [((150, 34, 38), 60, .15), ((40, 14, 16), 30, .2)], TROUSERS: [((100, 118, 130), 24, .3)]},
    'm023': {JACKET: [((120, 114, 106), 16, .3)], TROUSERS: [((26, 28, 32), 12, .4)]}, 'm010': {JACKET: [((112, 110, 110), 7, .45)], TROUSERS: [((60, 80, 84), 22, .4)]}, 'm007': {JACKET: [((50, 62, 86), 20, .25)], TROUSERS: [((130, 148, 170), 24, .25)]}, 'm106': {JACKET: [((74, 58, 42), 16, .5)], TROUSERS: [((74, 58, 42), 16, .5)]},
    'f004': {JACKET: [((84, 50, 40), 18, .35)], TROUSERS: [((110, 100, 76), 14, .35)]}, 'f007': {JACKET: [((56, 40, 34), 16, .4)], TROUSERS: [((104, 118, 132), 18, .3)]}, 'f012': {JACKET: [((34, 36, 34), 12, .4)], TROUSERS: [((34, 52, 66), 16, .4)]}, 'f017': {JACKET: [((150, 140, 124), 18, .35)], TROUSERS: [((36, 48, 58), 20, .5)]}, 'f170': {JACKET: [((38, 38, 40), 14, .5)], TROUSERS: [((38, 38, 40), 14, .5)]}}
LABELS = {'m154': [(780, 575, 1240, 690), (1120, 980, 1300, 1160), (150, 1040, 330, 1200), (1700, 1040, 1900, 1200)], 'f170': [(860, 460, 1230, 560), (770, 950, 900, 1040)]}   # boxes on the 2048 texture with writing that has no place here


def body(code):
    """Colour and mask, 1024 x 1024 linear, for one body."""
    src = 'm154' if code == 'm154p' else code; P = person(NAMES[src])['body']; n = 1024; C = lin(np.asarray(tga(src, 'body', 'color').convert('RGB'), 'f4') / 255)
    for x0, y0, x1, y1 in LABELS.get(src, []):   # writing: covered with the cloth around it
        b = C[y0 - 40:y1 + 40, x0 - 40:x1 + 40]; m = np.zeros(b.shape[:2]); m[40:-40, 40:-40] = 1; m = gaussian_filter(m, 6); k = 1 - (m > .02); s = 25; base = gaussian_filter(b * k[..., None], (s, s, 0)) / np.maximum(1e-4, gaussian_filter(k.astype(float), s))[..., None]; g = np.random.default_rng(3).normal(0, .06, m.shape + (1,)); b[:] = b * (1 - m[..., None]) + base * (1 + gaussian_filter(g, (1, 1, 0)) * 1.5) * m[..., None]
    C = C.reshape(n, 2, n, 2, 3).mean((1, 3)); slots = cover(P, n, P.slot); has = slots >= 0; slots = spread(slots, has); C = spread(C, has); L = lab(C); mask = np.zeros((n, n))
    if code == 'm106': boot = (C[..., 0] > C[..., 2] * 3.2) & (lum(C) > .16) & (slots != GLOVES); boot = gaussian_filter(boot.astype(float), 1)[..., None]; C = C * (1 - boot) + lum(C)[..., None] * np.array([.16, .27, .14]) * boot   # rubber boots: green, as in every Swedish hallway
    for slot, seeds in SEEDS[src].items():
        reg = slots == slot
        if not reg.any(): continue
        rest = np.zeros((n, n))
        for rgb, tol, shade in seeds: s = lab(lin(np.array(rgb, float) / 255)); d = np.sqrt(((L[..., 0] - s[0]) * shade) ** 2 + (L[..., 1] - s[1]) ** 2 + (L[..., 2] - s[2]) ** 2); rest = np.maximum(rest, 1 - sst(tol, tol * 1.5, d))
        rest = gaussian_filter(rest, 1.0) * reg   # folds in black cloth would look twice as deep once it takes a lighter colour
        Y = lum(C); mean = (Y * rest).sum() / rest.sum(); det = (np.maximum(Y, 1e-4) / mean) ** (.50 if mean < .03 else .62 if mean < .07 else .85)
        if code == 'm154p':   # the reflective stripes become seams in the same cloth
            grey = reg & (rest < .5) & (Y > .12); gm = gaussian_filter(grey.astype(float), 9); loc = gaussian_filter(Y * grey, 9) / np.maximum(.02, gm); gg = gaussian_filter(grey.astype(float), 1.2); det = det * (1 - gg) + np.clip(Y / np.maximum(.05, loc), .5, 1.3) * .97 * gg; rest = np.maximum(rest, gg * reg)
        det = np.clip(det / ((det * rest).sum() / rest.sum()), 0, 2.2); C = C * (1 - rest[..., None]) + (det * MEAN)[..., None] * rest[..., None]; mask = np.maximum(mask, rest)
    skin = (slots == GLOVES); C[skin] = calm(C[skin]); return C, mask, has


def calm(c):
    """Skin as cameras see it outdoors: less orange than in the studio, a little darker."""
    y = lum(c)[..., None]; return (y + (c - y) * .80) * .86


def head(code):
    P = person(NAMES[code])['head']; n = 768; C = lin(np.asarray(tga(code, 'head', 'color').convert('RGB').resize((n, n), Image.LANCZOS), 'f4') / 255); s = cover(P, n, P.slot); has = s >= 0; C = spread(C, has); s = spread(s, has); mask = (s == SECOND).astype(float); mask *= gaussian_filter(1 - sst(.030, .075, lum(C)), 1.0) if code == 'm112' else 1; C = calm(C) * (1 - mask[..., None]) + C * mask[..., None]
    if mask.any(): Y = lum(C); m = (Y * mask).sum() / mask.sum(); det = np.clip((Y / m) ** .75, 0, 2.2); det /= (det * mask).sum() / mask.sum(); C = C * (1 - mask[..., None]) + (det * MEAN)[..., None] * mask[..., None]
    return C, mask


def hair(code):
    n = 512; a = tga(code, 'opacity', 'color'); im = np.asarray(a.resize((n, n), Image.LANCZOS), 'f4') / 255; A = im[..., 3]; C = lin(im[..., :3]); C = spread(C, A > .5); return C * .92, A


def shrink(x, w, h): return np.stack([np.asarray(Image.fromarray(x[..., k].astype('f4')).resize((w, h), Image.BOX)) for k in range(x.shape[2])], 2) if x.ndim == 3 else np.asarray(Image.fromarray(x.astype('f4')).resize((w, h), Image.BOX))


# ---- Cloth that is drawn here. Every function returns height (metres), brightness 0-2, mask, colour (or None) and shine, all h x w ----
def noise(h, w, size, seed, stretch=(1, 1)):
    r = np.random.default_rng(seed).normal(0, 1, (h, w)); g = gaussian_filter(r, (size * stretch[0], size * stretch[1]), mode='wrap'); return g / g.std()
def creases(h, w, seed, n=60, size=(18, 60)):
    """Folds: soft ridges that run mostly sideways and die out."""
    R = np.random.default_rng(seed); y, x = np.mgrid[0:h, 0:w].astype('f4'); out = np.zeros((h, w), 'f4')
    for _ in range(n): cx, cy, a, l = R.uniform(0, w), R.uniform(0, h), R.normal(0, .5), R.uniform(*size); dx = (x - cx + w / 2) % w - w / 2; dy = y - cy; u = dx * np.cos(a) + dy * np.sin(a); v = -dx * np.sin(a) + dy * np.cos(a) + u * u * R.normal(0, .004); out += R.uniform(.4, 1) * R.choice([-1, 1]) * np.exp(-(u / l) ** 2 - (v / (l * .13)) ** 2)
    return out


def puffer(w, h, n, arm=False):
    y, x = np.mgrid[0:h, 0:w]; t = 1 - (y + .5) / h; u = (x + .5) / w; s = t / NECK if not arm else t / .96; q = np.abs(np.sin(np.pi * np.clip(s, 0, 1) * n)); cham = np.where((s <= 1) & (s >= 0), q ** .5, .9); H = cham * .012; R = noise(h, w, 9, 5, (.45, 1.3)) * .0009 * (1.25 - cham) * 2
    # puckers where the seam pulls the cloth together
    pk = noise(h, w, 1.6, 8, (5, 1)); R += pk * .0011 * (1 - cham) ** 1.0; fold = creases(h, w, 11 + arm, 70, (10, 34)) * .0012 * cham; H = H + R + fold; B = .80 + .26 * cham + noise(h, w, 30, 2) * .025; B *= 1 - .38 * np.exp(-((np.abs(np.sin(np.pi * np.clip(s, 0, 1) * n)) / .16) ** 2)) * (s < .985); shine = np.full((h, w), .42); C = None; m = np.ones((h, w))
    if not arm:
        zip_ = np.exp(-(((u - .5) * w / 2.4) ** 4)); flap = np.exp(-(((u - .5) * w / 7) ** 6)); H = H * (1 - flap * .75) + flap * .006 - zip_ * .003; B *= 1 - zip_ * .55; B *= 1 - .25 * np.exp(-((np.abs(u - .5) * w - 7.5) / 1.4) ** 2)
        for sx in (.36, .64): px = np.abs((u - sx) * w + (t - .27) * h * .25 * np.sign(sx - .5)); p = np.exp(-(px / 1.6) ** 2) * (np.abs(t - .27) < .09); B *= 1 - .5 * p; H -= p * .003
        hem = t < .022; B[hem] *= .8
    else: cuff = t > .955; B[cuff] *= .75
    return H, B, m, C, shine


def shell(w, h, arm=False):
    """A plain outdoor jacket: folds, a covered zip, slanted pockets, yoke seams."""
    y, x = np.mgrid[0:h, 0:w]; t = 1 - (y + .5) / h; u = (x + .5) / w; H = creases(h, w, 31 + arm, 90, (16, 60)) * .0040 + creases(h, w, 35 + arm, 120, (8, 26)) * .0016 + noise(h, w, 22, 9) * .0014; B = 1 + np.clip(H * 26, -.22, .16) + noise(h, w, 40, 4) * .03; seam = np.zeros((h, w)); s = t / NECK
    if not arm:
        seam += np.exp(-(((np.abs(u - .5) * w - 9) / 1.3) ** 2)) + np.exp(-(((s - .70 - .05 * np.cos(4 * np.pi * u)) * h * NECK / 1.3) ** 2)) + np.exp(-(((np.abs(np.abs(u - .5) - .25)) * w / 1.3) ** 2)) * (s < .70)
        for sx in (.38, .62): seam += np.exp(-(((u - sx) * w + (s - .27) * h * .13 * np.sign(sx - .5)) / 1.8) ** 2) * (np.abs(s - .27) < .11) * 1.5
    else: seam += np.exp(-(((u - .5) * w / 1.2) ** 2)) * .7 + np.exp(-(((t - .52) * h / 1.3) ** 2)) * .6 + np.exp(-(((t - .90) * h / 1.3) ** 2))
    seam = np.clip(seam, 0, 1.4); return H - seam * .0016, B * (1 - .34 * seam), np.ones((h, w)), None, np.full((h, w), .34)


def vest(w, h):
    y, x = np.mgrid[0:h, 0:w]; t = 1 - (y + .5) / h; u = (x + .5) / w; H = creases(h, w, 51, 60, (14, 50)) * .003 + noise(h, w, 16, 3) * .001; B = 1 + np.clip(H * 30, -.2, .15); a = np.abs(((u * 2) % 1) - .5); band = ((np.abs(t - .16) < .045) | (np.abs(t - .40) < .045) | ((np.abs(a - .17) < .035) & (t > .40))).astype(float); band = gaussian_filter(band, .7); mesh_ = 1 - .06 * ((x + y) % 2); col = np.full((h, w, 3), .60) * (B * mesh_)[..., None]; front = np.exp(-(((u - .5) * w / 1.5) ** 2)); B *= 1 - front * .4; edge = np.exp(-((t / .012) ** 2)); B *= 1 - .35 * edge; return H + band * .0006, B, 1 - band, col, .25 + .45 * band


def knit(w, h, ribs, rows, seed, stripes=False):
    y, x = np.mgrid[0:h, 0:w]; t = 1 - (y + .5) / h; r = np.abs(np.sin(np.pi * ribs * (x + .5) / w)); v = np.abs(np.sin(np.pi * (rows * (y + .5) / h + .5 * r))); H = r ** .7 * .0035 + v * .0010 * r; B = .72 + .36 * r ** .8 + .10 * v * r + noise(h, w, 6, seed) * .03; m = np.ones((h, w)); C = None
    if stripes: b = (((t * 14) % 1) < .28).astype(float); b = gaussian_filter(b, .6); m = 1 - b; C = np.full((h, w, 3), .52) * (B / B.mean())[..., None]
    return H, B, m, C, np.full((h, w), .05)


def bag(w, h):
    y, x = np.mgrid[0:h, 0:w]; t = 1 - (y + .5) / h; u = (x + .5) / w; H = creases(h, w, 71, 40, (12, 40)) * .002; B = 1 + np.clip(H * 40, -.15, .12); a = np.abs(u - .5); C = np.full((h, w, 3), .03); back = a < .30
    ln = np.exp(-(((t - .62 - .10 * (1 - (a / .30) ** 2)) * h / 1.8) ** 2)) * back + np.exp(-(((t - .34) * h / 1.8) ** 2)) * (a < .24) + np.exp(-(((a - .24) * w / 1.8) ** 2)) * (t < .34); ln = np.clip(ln, 0, 1); dark = ((t < .08) | (a > .42)).astype(float); dark = gaussian_filter(dark, 1); m = (1 - ln) * (1 - dark); return H - ln * .002, B, m, C * np.ones((h, w, 1)) * (.6 + .8 * dark)[..., None] + .01, np.full((h, w), .22)


def flags():
    from PIL import ImageFont
    w, h = 256, 160; out = {}; S = lambda *c: tuple(int(q) for q in c); se = Image.new('RGB', (w, h), S(12, 72, 138)); d = ImageDraw.Draw(se); d.rectangle((80, 0, 112, h), fill=S(236, 190, 20)); d.rectangle((0, 64, w, 96), fill=S(236, 190, 20)); out['flag_se'] = se
    fr = Image.new('RGB', (w, h), S(232, 232, 228)); d = ImageDraw.Draw(fr); d.rectangle((0, 0, 85, h), fill=S(16, 36, 120)); d.rectangle((171, 0, w, h), fill=S(200, 24, 36)); out['flag_fr'] = fr
    it = Image.new('RGB', (w, h), S(232, 232, 228)); d = ImageDraw.Draw(it); d.rectangle((0, 0, w, h), fill=S(232, 206, 24)); out['flag_it'] = it   # plain yellow: the marshals'
    g = Image.new('RGB', (w, h), S(18, 20, 24)); d = ImageDraw.Draw(g); f = next(iter(glob.glob('/usr/share/fonts/opentype/inter/InterDisplay-ExtraBoldItalic.otf') + glob.glob('/usr/share/fonts/truetype/*/*SansBoldOblique.ttf')), None); F = ImageFont.truetype(f, 74) if f else ImageFont.load_default(74); b = d.textbbox((0, 0), 'GRUS', font=F); d.text(((w - b[2] - b[0]) / 2, (h - b[3] - b[1]) / 2 - 6), 'GRUS', font=F, fill=S(236, 118, 24)); d.rectangle((0, 132, w, 142), fill=S(236, 118, 24)); d.rectangle((0, 18, w, 24), fill=S(236, 118, 24)); out['flag_grus'] = g; return out


def slopes(H, mx, my):
    """Normal map from heights. mx, my: metres per texel."""
    gx = np.gradient(H, axis=1) / mx; gy = -np.gradient(H, axis=0) / my; n = np.stack([-gx, -gy, np.ones_like(gx)], 2); return n / np.linalg.norm(n, axis=2, keepdims=True)


def build(log=print):
    """The colour atlas (RGBA, bytes) and the half-size one for relief and shine (RGB)."""
    C = np.zeros((H, W, 4), 'f4'); N = np.zeros((H, W, 3), 'f4'); N[...] = (.5, .5, .12)
    def put(x, y, w, h, col, a): C[y:y + h, x:x + w, :3] = np.clip(cod(np.clip(shrink(col, w, h), 0, 1)), 0, 1); C[y:y + h, x:x + w, 3] = np.clip(shrink(a, w, h), 0, 1)
    def relief(x, y, w, h, code, part, gain, spec):
        n = tga(code, part, 'normal'); s = tga(code, part, 'specular')
        if n is not None: q = np.asarray(n.convert('RGB').resize((w, h), Image.BOX), 'f4') / 255; N[y:y + h, x:x + w, 0] = .5 + (q[..., 0] - .5) * gain; N[y:y + h, x:x + w, 1] = .5 + (q[..., 1] - .5) * gain
        if s is not None: N[y:y + h, x:x + w, 2] = np.clip(np.asarray(s.convert('L').resize((w, h), Image.BOX), 'f4') / 255 * spec, .02, .8)
    for c in BODIES: col, m, _ = body(c); x, y, w, h = cell('body', c); put(x, y, w, h, col, m); relief(x, y, w, h, 'm154' if c == 'm154p' else c, 'body', 1.0, .55); log('body', c, 'mean where coloured', float(lin(C[y:y + h, x:x + w, :3])[C[y:y + h, x:x + w, 3] > .8].mean()))
    for c in HEADS: col, m = head(c); x, y, w, h = cell('head', c); put(x, y, w, h, col, m); relief(x, y, w, h, c, 'head', .8, .6)
    for c in HAIR: col, a = hair(c); x, y, w, h = cell('opacity', c); put(x, y, w, h, col, a); N[y:y + h, x:x + w, 2] = .2
    draw = {'puffer': (puffer(512, 384, 9), 1.15 / 512, .72 / 384), 'puffer_arm': (puffer(256, 384, 7, True), .42 / 256, .55 / 384), 'shell': (shell(512, 384), 1.1 / 512, .75 / 384), 'shell_arm': (shell(256, 384, True), .4 / 256, .55 / 384), 'vest': (vest(256, 384), 1.0 / 256, .6 / 384), 'knit': (knit(256, 128, 44, 22, 1), .62 / 256, .2 / 128), 'scarf': (knit(256, 256, 40, 64, 2, True), .35 / 256, .5 / 256), 'bag': (bag(256, 256), .6 / 256, .5 / 256), 'strap': ((np.zeros((256, 32)), np.ones((256, 32)), np.zeros((256, 32)), np.full((256, 32, 3), .025), np.full((256, 32), .2)), .01, .01)}
    for k, ((h_, b, m, col, sh), mx, my) in draw.items(): x, y, w, h = ACC[k]; b = b / b.mean() * MEAN; c = b[..., None] * m[..., None] + (0 if col is None else col * (1 - m[..., None])); put(x, y, w, h, np.repeat(c, 3, 2) if c.shape[2] == 1 else c, m); n = slopes(h_, mx, my); N[y:y + h, x:x + w, 0] = .5 + n[..., 0] * .5; N[y:y + h, x:x + w, 1] = .5 + n[..., 1] * .5; N[y:y + h, x:x + w, 2] = sh
    t = tga('f170', 'hat', 'color'); x, y, w, h = ACC['cap']; col = lin(np.asarray(t.convert('RGB').resize((448, 448), Image.LANCZOS), 'f4') / 255); Y = lum(col); q = person(NAMES['f170'])['hat']; hs = cover(q, 448) > 0; Y = spread(Y, hs); Y[225 * 448 // 512 + 150:, 170:310] = np.minimum(Y[225 * 448 // 512 + 150:, 170:310], np.median(Y[hs])); d = np.clip((Y / np.median(Y[hs])) ** .7, 0, 2) * MEAN; put(x, y, w, h, np.repeat(d[..., None], 3, 2), np.ones((448, 448))); N[y:y + h, x:x + w, 2] = .1
    for k, im in flags().items(): x, y, w, h = ACC[k]; put(x, y, w, h, lin(np.asarray(im, 'f4') / 255) * .82, np.zeros((h, w))); N[y:y + h, x:x + w, 2] = .15
    x, y, w, h = ACC['solid']; k = w // len(SOLID)
    for i, (n, rgb) in enumerate(SOLID.items()): C[y:y + h, x + i * k:x + (i + 1) * k, :3] = cod(np.array(rgb)); N[y:y + h, x + i * k:x + (i + 1) * k, 2] = {'steel': .7, 'brass': .7, 'glass': .85, 'black': .4, 'screen': .6}.get(n, .25)
    # colour runs on under the hair's cut-out and round the edge of every cell, so that small copies of the picture stay clean
    col = Image.fromarray((np.clip(C, 0, 1) * 255 + .5).astype('u1'), 'RGBA'); rel = Image.fromarray((np.clip(shrink(N, W // 2, H // 2), 0, 1) * 255 + .5).astype('u1'), 'RGB'); return col, rel
