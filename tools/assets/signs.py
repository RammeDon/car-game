"""Faces of the road signs and rally boards, and the prints on the billboards. Own drawings in the manner of Swedish, French, Japanese and Greek public roads.

    python tools/assets/signs.py [out dir]      writes signs.webp, prints.webp and signs.json (default public/assets/road)

Fonts (SIL Open Font License) from .cache/fonts, unpacked from the npm packages of Fontsource: Barlow Condensed and Semi Condensed, Saira Condensed, Exo 2, Noto Sans JP, Noto Sans Greek. All places and companies are invented.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter

TOP = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = sys.argv[1] if len(sys.argv) > 1 else f'{TOP}/public/assets/road'
F = {k: f'{TOP}/.cache/fonts/{v}.ttf' for k, v in dict(road='barlow-semi-condensed-500', roadb='barlow-semi-condensed-700', cond='barlow-condensed-600', heavy='barlow-condensed-800', wide='saira-condensed-latin-800-normal', tusk='exo-2-latin-900-italic', jp='noto-sans-jp-700', gr='noto-sans-greek-700').items()}
K = 4  # drawn four times as large and shrunk
YEL, RED, BLU, BLK, WHI, GRN = (246, 196, 18), (188, 24, 26), (14, 74, 148), (18, 19, 21), (238, 239, 236), (14, 104, 62)
rng = np.random.default_rng(7)

class Face:
    def __init__(s, w, h, bg): s.w, s.h = w, h; s.im = Image.new('RGB', (w * K, h * K), bg); s.d = ImageDraw.Draw(s.im)
    def p(s, pts): return [(x * K, y * K) for x, y in pts]
    def poly(s, pts, c): s.d.polygon(s.p(pts), fill=c)
    def line(s, pts, w, c, round_=True):
        s.d.line(s.p(pts), fill=c, width=int(w * K), joint='curve')
        if round_:
            for x, y in (pts[0], pts[-1]): s.disc(x, y, w / 2, c)
    def disc(s, x, y, r, c): s.d.ellipse([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], fill=c)
    def rect(s, x0, y0, x1, y1, c, r=0): s.d.rounded_rectangle([x0 * K, y0 * K, x1 * K, y1 * K], r * K, fill=c)
    def frame(s, m, w, c, r=0): s.d.rounded_rectangle([m * K, m * K, (s.w - m) * K, (s.h - m) * K], r * K, outline=c, width=int(w * K))
    def text(s, x, y, t, font, size, c, anchor='mm', fit=None):
        f = ImageFont.truetype(F[font], int(size * K))
        if fit and s.d.textlength(t, f) > fit * K: f = ImageFont.truetype(F[font], int(size * K * fit * K / s.d.textlength(t, f)))
        s.d.text((x * K, y * K), t, font=f, fill=c, anchor=anchor)
    def done(s): return s.im.resize((s.w, s.h), Image.LANCZOS)

def noise(h, w, sig): n = gaussian_filter(rng.standard_normal((h, w)), sig, mode='wrap'); return n / (np.abs(n).max() + 1e-6)
def aged(im, wear=1.0, grime=1.0):
    """Sun, dust from the road and small scratches."""
    a = np.asarray(im, float) / 255; h, w = a.shape[:2]; y = np.linspace(0, 1, h)[:, None]
    grey = a.mean(2, keepdims=True); a = a + (grey - a) * 0.08 * wear + 0.02 * wear; a *= (1 + 0.05 * wear * noise(h, w, h / 7))[:, :, None]
    dust = np.clip((y - 0.62) * 0.9 + 0.35 * noise(h, w, h / 16) + 0.05, 0, 1) * 0.42 * grime; a = a * (1 - dust[:, :, None]) + np.array([0.46, 0.41, 0.34]) * dust[:, :, None]
    runs = np.clip(np.repeat(noise(1, w, 2.0), h, 0) - 0.45, 0, 1) * np.clip(y * 1.3, 0, 1) * 0.30 * wear; a *= (1 - runs)[:, :, None]
    s = Image.new('L', (w, h), 0); d = ImageDraw.Draw(s)
    for _ in range(int(9 * wear)): x0, y0 = rng.uniform(0, w), rng.uniform(0, h); t = rng.uniform(0, 6.28); l = rng.uniform(0.02, 0.12) * w; d.line([(x0, y0), (x0 + math.cos(t) * l, y0 + math.sin(t) * l)], fill=int(rng.uniform(30, 90)), width=1)
    q = np.asarray(s, float)[:, :, None] / 255; a = a * (1 - q) + 0.62 * q; return Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))

# ---- pictures on the signs, in a box of 100 x 100 around (0, 0) ----
def at(pts, x, y, s): return [(x + a * s, y + b * s) for a, b in pts]
MOOSE = [(-47, -12), (-44, -18), (-38, -21), (-34, -25), (-29, -27), (-27, -32), (-33, -35), (-39, -41), (-41, -49), (-37, -44), (-35, -50), (-32, -42), (-29, -49), (-27, -40), (-22, -47), (-22, -38), (-15, -42), (-18, -34), (-23, -29), (-20, -26), (-12, -28), (-4, -29), (2, -26), (12, -21), (24, -21), (35, -20), (41, -15), (43, -7), (42, 1), (40, 6), (42, 16), (41, 24), (44, 34), (42, 47), (36, 47), (37, 35), (33, 25), (31, 14), (28, 10), (27, 22), (29, 34), (28, 47), (22, 47), (22, 34), (20, 22), (19, 9), (6, 10), (-5, 9), (-6, 22), (-4, 34), (-5, 47), (-11, 47), (-11, 34), (-13, 22), (-15, 12), (-17, 24), (-15, 35), (-17, 47), (-23, 47), (-22, 35), (-24, 23), (-23, 8), (-26, -1), (-28, -7), (-32, -5), (-34, 0), (-36, -6), (-41, -6), (-46, -7)]
def flake(f, x, y, r, w, c):
    for k in range(6):
        a = k * math.pi / 3; ux, uy = math.sin(a), -math.cos(a); f.line([(x, y), (x + ux * r, y + uy * r)], w, c)
        for q in (0.45, 0.72):
            for s in (-1, 1): b = a + s * 0.8; f.line([(x + ux * r * q, y + uy * r * q), (x + ux * r * q + math.sin(b) * r * 0.26, y + uy * r * q - math.cos(b) * r * 0.26)], w * 0.8, c)
def arc(cx, cy, r, a0, a1, n=24): return [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, cy + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r) for i in range(n + 1)]
def arrow_head(f, x, y, ang, s, c): u, v = math.cos(ang), math.sin(ang); f.poly([(x + u * s, y + v * s), (x - v * s * 0.8, y + u * s * 0.8), (x + v * s * 0.8, y - u * s * 0.8)], c)

SIGNS = {}
def sign(name, w=256, h=256, shape='square', bg=WHI):
    def deco(fn): f = Face(w, h, bg); fn(f); SIGNS[name] = (f.done(), shape); return fn
    return deco
def disc(name, inner, ring=RED):
    def deco(fn): f = Face(256, 256, ring); f.disc(128, 128, 98, inner); fn(f); SIGNS[name] = (f.done(), 'round'); return fn
    return deco
# A triangle fills the cell: corner at the top middle, base along the bottom. The plate has its own rounded corners
TRI = [(128, 40), (222, 206), (34, 206)]
def tri(name, inner):
    def deco(fn): f = Face(256, 256, RED); f.poly(TRI, inner); fn(f); SIGNS[name] = (f.done(), 'triangle'); return fn
    return deco
for n in (30, 50, 70): disc(f'se_{n}', YEL)(lambda f, n=n: f.text(128, 124, str(n), 'roadb', 134, BLK))
for n in (30, 50, 70): disc(f'fr_{n}', WHI)(lambda f, n=n: f.text(128, 124, str(n), 'roadb', 134, BLK))
disc('se_closed', YEL)(lambda f: None); disc('fr_closed', WHI)(lambda f: None)
disc('chains', BLU, BLU)(lambda f: (f.d.ellipse([k * K for k in (52, 52, 204, 204)], outline=WHI, width=22 * K), f.d.ellipse([k * K for k in (98, 98, 158, 158)], outline=WHI, width=9 * K), [f.line([(128 + math.cos(a) * 58, 128 + math.sin(a) * 58), (128 + math.cos(a + 0.24) * 82, 128 + math.sin(a + 0.24) * 82)], 7, BLK) for a in np.arange(0, 6.28, 0.35)]))
def bend(f, side, c):
    m = lambda pts: [(128 + side * (x - 130) * 0.76, 198 - (194 - y) * 0.76) for x, y in pts]; f.line(m([(112, 194), (112, 150)] + [(112 + 34 - math.cos(math.radians(a)) * 34, 150 - math.sin(math.radians(a)) * 34) for a in range(0, 61, 10)] + [(150, 104)]), 14, c); x, y = m([(158, 97)])[0]; arrow_head(f, x, y, math.atan2(-0.72, 0.70 * side), 19, c)
def bends(f, side, c):
    m = lambda pts: [(128 + side * (x - 126) * 0.82, 198 - (196 - y) * 0.80) for x, y in pts]; f.line(m([(112, 196), (112, 176), (118, 164), (138, 150), (144, 140), (140, 128), (124, 116), (118, 106), (118, 98)]), 14, c); x, y = m([(118, 90)])[0]; arrow_head(f, x, y, -math.pi / 2, 18, c)
for land, inner in (('se', YEL), ('fr', WHI)):
    tri(f'{land}_left', inner)(lambda f: bend(f, -1, BLK)); tri(f'{land}_right', inner)(lambda f: bend(f, 1, BLK)); tri(f'{land}_bends', inner)(lambda f: bends(f, 1, BLK)); tri(f'{land}_narrow', inner)(lambda f: (f.line([(100, 196), (100, 160), (116, 140), (116, 104)], 9, BLK), f.line([(156, 196), (156, 160), (140, 140), (140, 104)], 9, BLK)))
    tri(f'{land}_ice', inner)(lambda f: flake(f, 128, 156, 40, 7, BLK))
tri('se_moose', YEL)(lambda f: f.poly(at(MOOSE, 128, 153, 0.86), BLK)); tri('se_cross', YEL)(lambda f: (f.line([(128, 198), (128, 100)], 19, BLK, False), f.line([(86, 158), (170, 158)], 10, BLK, False)))
tri('fr_steep', WHI)(lambda f: (f.poly([(66, 196), (66, 138), (190, 196)], BLK), f.text(150, 134, '9 %', 'roadb', 40, BLK))); tri('fr_rocks', WHI)(lambda f: (f.poly([(70, 198), (70, 128), (92, 120), (100, 146), (118, 158), (122, 198)], BLK), [f.disc(x, y, r, BLK) for x, y, r in ((128, 134, 8), (146, 156, 9), (138, 180, 11), (166, 186, 9), (118, 116, 6))]))
@sign('se_bus', bg=BLU)
def _(f): f.frame(8, 5, WHI, 10); f.rect(70, 74, 186, 172, WHI, 12); [f.rect(80 + i * 34, 86, 108 + i * 34, 118, BLU, 3) for i in range(3)]; [f.disc(x, 174, 14, WHI) or f.disc(x, 174, 7, BLU) for x in (98, 158)]; f.rect(70, 130, 186, 136, BLU)
@sign('se_meet', bg=BLU)
def _(f): f.frame(8, 5, WHI, 10); f.text(128, 126, 'M', 'roadb', 170, WHI)
@sign('se_park', bg=BLU)
def _(f): f.frame(8, 5, WHI, 10); f.text(128, 126, 'P', 'roadb', 180, WHI)
@sign('radio', bg=YEL)
def _(f): f.rect(20, 20, 236, 236, BLU, 10); f.poly([(146, 44), (84, 138), (124, 138), (104, 212), (176, 110), (134, 110)], WHI)
@sign('clock', bg=YEL)
def _(f): f.disc(128, 128, 88, BLK); f.disc(128, 128, 76, YEL); f.line([(128, 128), (128, 74)], 11, BLK); f.line([(128, 128), (166, 146)], 11, BLK)
@sign('clock_red', bg=RED)
def _(f): f.disc(128, 128, 88, BLK); f.disc(128, 128, 76, RED); f.line([(128, 128), (128, 74)], 11, BLK); f.line([(128, 128), (166, 146)], 11, BLK)
def chequers(f, bg): f.line([(74, 216), (98, 48)], 9, BLK); [f.poly([(100 + (i) * 17 + 2 * j, 50 + j * 17 + math.sin(i * 0.9) * 5), (100 + (i + 1) * 17 + 2 * j, 50 + j * 17 + math.sin((i + 1) * 0.9) * 5), (98 + (i + 1) * 17 + 2 * j, 50 + (j + 1) * 17 + math.sin((i + 1) * 0.9) * 5), (98 + i * 17 + 2 * j, 50 + (j + 1) * 17 + math.sin(i * 0.9) * 5)], BLK if (i + j) % 2 else WHI) for i in range(6) for j in range(5)]
sign('flag_yellow', bg=YEL)(lambda f: chequers(f, YEL)); sign('flag_red', bg=RED)(lambda f: chequers(f, RED))
@sign('flag_start', bg=RED)
def _(f): f.line([(74, 216), (98, 48)], 9, BLK); f.poly([(100, 50), (134, 42), (168, 58), (202, 48), (192, 128), (158, 138), (124, 122), (90, 132)], BLK)
@sign('stop', bg=RED)
def _(f): f.text(128, 128, 'STOP', 'heavy', 104, WHI, fit=220)
@sign('nogo', bg=WHI)
def _(f): f.frame(10, 12, RED, 6); f.poly(at([(0, -34), (7, -34), (12, -14), (30, -4), (27, 4), (8, -3), (6, 14), (16, 40), (8, 43), (-3, 20), (-12, 42), (-20, 38), (-8, 12), (-8, -6), (-20, 6), (-26, 0), (-10, -18)], 128, 134, 1.7), BLK); f.disc(132, 66, 17, BLK); f.line([(46, 210), (210, 46)], 15, RED)
# Wide plates, 512 x 256
def place(name, t, land):
    def draw(f):
        if land == 'se': f.frame(10, 7, WHI, 18); f.text(256, 126, t, 'road', 118, WHI, fit=440)
        else: f.frame(0, 22, RED, 0); f.text(256, 124, t, 'roadb', 108, BLK, fit=420)
    sign(name, 512, 256, 'wide', BLU if land == 'se' else WHI)(draw)
place('se_place1', 'Tallmossen', 'se'); place('se_place2', 'Kvarnsjö', 'se'); place('fr_place1', 'LES GRANGES', 'fr'); place('fr_place2', 'VILLARD-LE-HAUT', 'fr')
def ways(name, rows, land):
    def draw(f):
        bg, fg = (BLU, WHI) if land == 'se' else (WHI, BLK); h = 256 / len(rows)
        for i, (t, km, side) in enumerate(rows):
            y = i * h; f.rect(4, y + 5, 508, y + h - 5, fg, 10); f.rect(10, y + 11, 502, y + h - 11, bg, 7); a = 44 if side < 0 else 468; f.line([(a - side * 20, y + h / 2), (a + side * 6, y + h / 2)], 10, fg, False); arrow_head(f, a + side * 6, y + h / 2, 0 if side > 0 else math.pi, 20, fg)
            f.text(84 if side < 0 else 34, y + h / 2 - 2, t, 'road', h * 0.62, fg, 'lm', fit=300); f.text(490 if side < 0 else 424, y + h / 2 - 2, km, 'road', h * 0.62, fg, 'rm')
    sign(name, 512, 256, 'wide', WHI)(draw)
ways('se_ways1', [('Norrhult', '7', 1), ('Kvarnsjö', '12', 1)], 'se'); ways('se_ways2', [('Björkåsen', '4', -1), ('Tallmossen', '9', -1)], 'se'); ways('fr_ways1', [('Les Granges', '3', 1), ('Col du Givre', '6', 1)], 'fr'); ways('fr_ways2', [('Villard-le-Haut', '5', -1), ('La Combe Noire', '11', -1)], 'fr')
@sign('se_private', 512, 256, 'wide', YEL)
def _(f): f.frame(9, 7, BLU, 10); f.text(256, 92, 'Enskild väg', 'roadb', 88, BLK, fit=440); f.text(256, 178, 'Norrhults vägförening', 'road', 50, BLK, fit=430)
def closed(name, a, b, c):
    def draw(f): f.frame(8, 9, BLK, 8); f.text(256, 78, a, 'heavy', 88, BLK, fit=464); f.rect(24, 128, 488, 133, BLK); f.text(256, 166, b, 'cond', 50, BLK, fit=460); f.text(256, 218, c, 'cond', 46, RED, fit=460)
    sign(name, 512, 256, 'wide', YEL)(draw)
closed('se_shut', 'VÄGEN AVSTÄNGD', 'Rallytävling lördag 06–19', 'Livsfara att beträda vägen'); closed('fr_shut', 'ROUTE BARRÉE', 'Course de côte samedi 6 h – 19 h', 'Danger de mort sur la route')
def rally(name, t, sub, bg=WHI, fg=BLK, side=0):
    def draw(f):
        f.rect(0, 0, 512, 44, RED); f.text(256, 22, 'GRUS SERIEN', 'wide', 34, WHI); f.text(256 - side * 34, 124, t, 'heavy', 96, fg, fit=380 if side else 460); f.text(256, 210, sub, 'cond', 46, fg, fit=460)
        if side: f.line([(430 if side > 0 else 82, 124), (452 if side > 0 else 60, 124)], 15, fg, False); arrow_head(f, 456 if side > 0 else 56, 124, 0 if side > 0 else math.pi, 28, fg)
    sign(name, 512, 256, 'wide', bg)(draw)
rally('se_public', 'PUBLIK', 'Följ banden, stå aldrig nedanför vägen', side=1); rally('fr_public', 'PUBLIC', 'Suivez la rubalise', side=1); rally('se_danger', 'FARLIGT OMRÅDE', 'Tillträde förbjudet', RED, WHI); rally('fr_danger', 'ZONE INTERDITE', 'Accès interdit au public', RED, WHI)

# ---- Japan: yellow diamonds. They are square plates standing on a corner, so everything on them is drawn turned the other way ----
AMB, JBL = (250, 192, 8), (22, 74, 156)
def diamond(name):
    def deco(fn): f = Face(256, 256, AMB); fn(f); f.im = f.im.rotate(45, resample=Image.BICUBIC, fillcolor=AMB); f.d = ImageDraw.Draw(f.im); f.frame(9, 6, BLK, 14); SIGNS[name] = (f.done(), 'diamond'); return fn
    return deco
def jbend(f, side): f.line([(128 + side * -14, 196), (128 + side * -14, 138), (128 + side * -6, 116), (128 + side * 14, 100), (128 + side * 34, 96)], 20, BLK, False); arrow_head(f, 128 + side * 36, 96, 0 if side > 0 else math.pi, 32, BLK)
diamond('jp_left')(lambda f: jbend(f, -1)); diamond('jp_right')(lambda f: jbend(f, 1)); diamond('jp_bends')(lambda f: (f.line([(118, 200), (118, 176), (146, 156), (146, 136), (112, 114), (112, 88)], 18, BLK), arrow_head(f, 112, 84, -math.pi / 2, 28, BLK))); diamond('jp_rocks')(lambda f: (f.poly([(74, 190), (74, 84), (98, 92), (104, 118), (122, 134), (126, 190)], BLK), [f.disc(x, y, r, BLK) for x, y, r in ((128, 98, 8), (146, 128, 10), (140, 164, 12), (168, 176, 10))]))
for n in (30, 40): disc(f'jp_{n}', WHI)(lambda f, n=n: f.text(128, 124, str(n), 'roadb', 134, JBL))
@sign('jp_place1', 512, 256, 'wide', JBL)
def _(f): f.frame(10, 7, WHI, 18); f.text(256, 100, '風森峠', 'jp', 118, WHI, fit=430); f.text(256, 200, 'Kazemori Pass', 'road', 54, WHI, fit=430)
@sign('jp_place2', 512, 256, 'wide', JBL)
def _(f): f.frame(10, 7, WHI, 18); f.text(256, 100, '風森町', 'jp', 118, WHI, fit=430); f.text(256, 200, 'Kazemori Town', 'road', 54, WHI, fit=430)
@sign('jp_shut', 512, 256, 'wide', WHI)
def _(f): f.frame(8, 9, RED, 8); f.text(256, 84, '全面通行止', 'jp', 84, RED, fit=460); f.rect(24, 138, 488, 143, RED); f.text(256, 172, '自動車競技開催中', 'jp', 40, BLK, fit=460); f.text(256, 218, 'Road closed for a race', 'cond', 38, BLK, fit=460)
@sign('gr_place1', 512, 256, 'wide', JBL)
def _(f): f.frame(10, 7, WHI, 18); f.text(256, 98, 'ΞΕΡΟΛΙΘΙΑ', 'gr', 92, YEL, fit=440); f.text(256, 194, 'XEROLITHIA', 'road', 64, WHI, fit=430)
@sign('gr_shut', 512, 256, 'wide', YEL)
def _(f): f.frame(8, 9, BLK, 8); f.text(256, 82, 'ΚΛΕΙΣΤΟΣ', 'gr', 82, BLK, fit=460); f.rect(24, 134, 488, 139, BLK); f.text(256, 174, 'ΑΓΩΝΑΣ', 'gr', 44, RED, fit=460); f.text(256, 218, 'Road closed for a rally', 'cond', 38, BLK, fit=460)

W, TALLS = 2048, 2560; atlas = Image.new('RGB', (W, TALLS), (90, 90, 90)); where, x, y = {}, 0, 0
for n, (im, shape) in sorted(SIGNS.items(), key=lambda q: -q[1][0].size[0]):
    w, h = im.size
    if x + w > W: x, y = 0, y + 256
    atlas.paste(aged(im, 1.0, 0.8), (x, y)); where[n] = dict(at=[x / W, y / TALLS, w / W, h / TALLS], shape=shape); x += w
assert y + 256 <= TALLS, 'too many signs'

# ---- Billboards: 1024 x 512 each ----
PRINTS = {}
def grad(w, h, a, b, ang=0.0):
    yy, xx = np.mgrid[0:h, 0:w]; t = np.clip((xx / w - .5) * math.sin(ang) + (yy / h - .5) * math.cos(ang) + .5, 0, 1)[:, :, None]; return Image.fromarray((np.array(a) * (1 - t) + np.array(b) * t).astype('uint8'))
def board(name, a, b, ang=0.0):
    def deco(fn): f = Face(1024, 512, a); f.im.paste(grad(1024, 512, a, b, ang).resize(f.im.size), (0, 0)); fn(f); PRINTS[name] = f.done(); return fn
    return deco
@board('boreal', (12, 18, 40), (34, 58, 118), 0.5)
def _(f):
    for i in range(7): f.line(arc(980, 560, 90 + i * 40, 170, 300), 7, (246, 214, 30) if i % 2 else (90, 132, 210))
    f.text(64, 172, 'BOREAL OIL', 'wide', 150, (250, 218, 30), 'lm', 640); f.text(66, 300, 'Kall morgon. Varm motor.', 'cond', 62, WHI, 'lm'); f.text(66, 440, 'Syntetisk 5W-30', 'road', 40, (170, 190, 226), 'lm')
@board('korpila', (236, 236, 232), (206, 208, 206))
def _(f): f.rect(0, 372, 1024, 512, (190, 28, 28)); f.text(512, 196, 'KORPILA', 'wide', 250, (190, 28, 28), fit=880); f.text(512, 440, 'Stötdämpare för vägar som inte finns', 'cond', 60, WHI, fit=900)
@board('gruskraft', (150, 22, 18), (64, 8, 10), 0.7)
def _(f):
    for i in range(60): f.disc(rng.uniform(0, 1024), 512 - abs(rng.normal(0, 90)), rng.uniform(4, 26), tuple(int(v) for v in np.array([70, 62, 56]) * rng.uniform(0.6, 1.6)))
    f.text(60, 150, 'GRUSKRAFT', 'wide', 178, WHI, 'lm', 880); f.text(64, 278, 'Kross, bergtäkt och vägunderhåll sedan 1962', 'cond', 56, (240, 214, 206), 'lm')
@board('hjulspor', (24, 25, 27), (52, 54, 58), 1.2)
def _(f):
    for k in range(-1, 14):
        for s in (-1, 1): x = k * 84; f.poly([(760 + s * 24, x), (760 + s * 128, x + 40), (760 + s * 128, x + 84), (760 + s * 24, x + 44)], (74, 77, 82))
    f.text(56, 200, 'HJULSPOR', 'wide', 168, WHI, 'lm', 560); f.text(60, 318, 'Däck som minns vägen', 'cond', 62, (255, 122, 26), 'lm')
@board('aska', (236, 238, 240), (170, 186, 204), 0.4)
def _(f): f.poly([(650, 40), (508, 292), (610, 292), (560, 478), (780, 206), (660, 206)], (20, 78, 168)); f.text(60, 180, 'ÅSKA', 'wide', 240, (16, 40, 92), 'lm', 460); f.text(64, 372, 'Batterier', 'cond', 76, (16, 40, 92), 'lm'); f.text(980, 440, 'Startar vid −40', 'road', 50, (16, 40, 92), 'rm')
@board('vintersol', (22, 60, 74), (232, 150, 62), 0.0)
def _(f): f.disc(512, 400, 150, (252, 214, 120)); f.poly([(0, 512), (0, 400), (150, 330), (280, 392), (420, 300), (600, 404), (760, 322), (900, 390), (1024, 340), (1024, 512)], (14, 30, 38)); f.text(512, 122, 'VINTERSOL', 'wide', 170, WHI, fit=880); f.text(512, 462, 'Skidvalla för alla väder', 'cond', 54, WHI)
@board('grus', (10, 11, 13), (24, 26, 30))
def _(f): f.rect(0, 0, 26, 512, (220, 42, 34)); f.text(84, 190, 'GRUS SERIEN', 'wide', 170, WHI, 'lm', 860); f.text(88, 318, 'Sju sträckor. Två riktningar. Ingen reträtt.', 'cond', 58, (180, 186, 194), 'lm', 860); f.text(88, 430, 'SKOGSLANDET  LÅNGÅSEN  MIDVINTER  COL DU GIVRE  ROUTE DES NEIGES  KAZEMORI  XEROLITHIA', 'cond', 42, (220, 42, 34), 'lm', 880)
@board('cote', (238, 236, 228), (214, 210, 198))
def _(f): f.poly([(560, 512), (700, 260), (760, 320), (872, 120), (1024, 372), (1024, 512)], (40, 62, 96)); f.poly([(872, 120), (828, 198), (862, 190), (884, 214), (918, 196)], WHI); f.text(56, 150, 'COURSE DE CÔTE', 'heavy', 118, (24, 42, 74), 'lm', 760); f.text(58, 268, 'Col du Givre · Route des Neiges', 'cond', 58, (180, 30, 30), 'lm', 620); f.text(58, 430, 'GRUS SERIEN', 'wide', 64, (24, 42, 74), 'lm')
# ---- The five car makers, see tools/brands ----
EMBLEMS = json.load(open(f'{TOP}/tools/brands/emblems.json'))
def emblem(f, name, x, y, r, c):
    m = Image.new('L', f.im.size, 0); d = ImageDraw.Draw(m); q = lambda l: [((x + a * r) * K, (y - b * r) * K) for a, b in l]
    for g in EMBLEMS[name]:
        d.polygon(q(g['out']), fill=255)
        for h in g['holes']: d.polygon(q(h), fill=0)
    f.im.paste(c, (0, 0), m)
def lean(f, x, y, t, font, size, c, k):
    """Letters leaning forward."""
    m = Image.new('L', f.im.size, 0); ImageDraw.Draw(m).text((x * K, y * K), t, font=ImageFont.truetype(F[font], int(size * K)), fill=255, anchor='lm'); m = m.transform(m.size, Image.AFFINE, (1, k, -k * y * K, 0, 1, 0), Image.BICUBIC); f.im.paste(c, (0, 0), m)
@board('skarv', (10, 40, 60), (18, 74, 96), 0.3)
def _(f): emblem(f, 'skarv', 214, 226, 168, (246, 202, 60)); f.text(436, 190, 'SKARV', 'wide', 210, WHI, 'lm', 540); f.text(440, 316, 'Startar ändå.', 'cond', 84, (246, 202, 60), 'lm'); f.rect(0, 440, 1024, 447, (196, 236, 255)); f.text(440, 482, 'Hamnvik sedan 1934', 'cond', 38, (160, 196, 210), 'lm')
@board('isegrim', (20, 21, 24), (50, 53, 58), 0.9)
def _(f): f.poly([(0, 0), (430, 0), (300, 512), (0, 512)], (12, 13, 15)); emblem(f, 'isegrim', 186, 250, 176, (222, 227, 232)); f.text(436, 196, 'ISEGRIM', 'heavy', 226, WHI, 'lm', 550); f.text(440, 326, 'Im Rudel. Allein vorn.', 'cond', 74, (226, 48, 60), 'lm'); f.text(440, 452, 'Wolfsgrund, Werk seit 1949', 'cond', 38, (150, 156, 164), 'lm')
@board('causse', (226, 92, 24), (190, 62, 12), 0.2)
def _(f): f.poly([(0, 400), (1024, 340), (1024, 512), (0, 512)], (32, 22, 18)); emblem(f, 'causse', 232, 236, 196, (30, 20, 16)); f.text(470, 170, 'CAUSSE', 'tusk', 170, (246, 240, 228), 'lm', 520); f.text(480, 284, 'Petit. Pas gentil.', 'cond', 84, (32, 22, 18), 'lm'); f.text(480, 444, 'Peyrelade, depuis 1956', 'cond', 44, (226, 160, 120), 'lm')
@board('oroshi', (240, 240, 238), (208, 212, 214), 0.6)
def _(f): f.poly([(0, 0), (380, 0), (250, 512), (0, 512)], (196, 22, 30)); emblem(f, 'oroshi', 166, 250, 140, WHI); lean(f, 410, 190, 'OROSHI', 'cond', 226, (24, 26, 30), .14); f.text(412, 330, 'Kudari de katsu.', 'cond', 80, (196, 22, 30), 'lm'); f.text(412, 450, 'Kazemori, since 1962', 'cond', 40, (110, 116, 122), 'lm')
@board('harlan', (252, 186, 22), (232, 146, 8), 0.5)
def _(f): f.poly([(0, 0), (400, 0), (262, 512), (0, 512)], (20, 19, 18)); emblem(f, 'harlan', 168, 246, 158, (252, 186, 22)); f.text(420, 176, 'HARLAN', 'heavy', 236, (20, 19, 18), 'lm', 560); f.text(424, 316, 'Plenty is a start.', 'cond', 84, (20, 19, 18), 'lm'); f.text(424, 448, 'Bethel Forge, Ohio, since 1946', 'cond', 40, (92, 56, 8), 'lm')
@board('tofu', (240, 238, 230), (222, 220, 208), 0.4)
def _(f): f.rect(0, 0, 1024, 26, (20, 22, 26)); f.rect(0, 486, 1024, 512, (20, 22, 26)); f.text(512, 200, '風森とうふ店', 'jp', 168, (20, 22, 26), fit=900); f.text(512, 356, '自家用  朝四時より', 'jp', 58, (20, 22, 26), fit=900); f.text(512, 438, 'Fresh every morning, from over the pass', 'cond', 42, (120, 112, 100), fit=900)
@board('elies', (74, 92, 40), (128, 142, 62), 0.6)
def _(f): f.d.ellipse([k * K for k in (700, 120, 900, 392)], fill=(36, 44, 20)); f.d.ellipse([k * K for k in (744, 160, 800, 250)], fill=(150, 166, 92)); f.poly([(806, 120), (900, 30), (990, 40), (900, 110)], (182, 196, 120)); f.text(60, 180, 'ΕΛΙΕΣ', 'gr', 190, (244, 238, 214), 'lm', 590); f.text(64, 322, 'Argolis olive oil', 'cond', 78, (232, 214, 130), 'lm'); f.text(64, 430, 'ΞΕΡΟΛΙΘΙΑ', 'gr', 44, (232, 214, 130), 'lm')
# ---- What only start and finish have, in a row of its own below the boards: arch (5:1), its legs (2:5), flags (1:4), figures of the clock ----
EXTRA = {}
MAKERS = [('skarv', (246, 202, 60)), ('isegrim', (222, 227, 232)), ('causse', (236, 104, 34)), ('oroshi', (222, 40, 44)), ('harlan', (252, 186, 22))]
def cloth(name, w, h, bg):
    def deco(fn): f = Face(w, h, bg); fn(f); EXTRA[name] = f.done(); return fn
    return deco
def across(word, bg, fg):
    def draw(f):
        f.rect(0, 0, 1536, 307, bg); f.poly([(0, 0), (330, 0), (262, 307), (0, 307)], (17, 18, 21)); f.poly([(1536, 0), (1206, 0), (1274, 307), (1536, 307)], (17, 18, 21))
        for (n, c), (x, y) in zip([MAKERS[i] for i in (0, 1, 4, 2, 3)], ((60, 153), (156, 153), (1284, 153), (1380, 153), (1476, 153))): emblem(f, n, x, y, 42, c)
        f.text(768, 138, word, 'wide', 190, fg, fit=800); f.text(768, 250, 'GRUS SERIEN', 'cond', 40, fg)
    return draw
cloth('start', 1536, 307, (178, 26, 24))(across('START', (178, 26, 24), (244, 242, 236))); cloth('depart', 1536, 307, (178, 26, 24))(across('DÉPART', (178, 26, 24), (244, 242, 236))); cloth('finish', 1536, 307, (228, 228, 224))(across('MÅL', (228, 228, 224), (20, 21, 24))); cloth('arrivee', 1536, 307, (228, 228, 224))(across('ARRIVÉE', (228, 228, 224), (20, 21, 24)))
@cloth('leg', 246, 614, (17, 18, 21))
def _(f):
    for i, (n, c) in enumerate(MAKERS): emblem(f, n, 123, 68 + i * 120, 48, c)
def feather(bg, fg, word, sub):
    """A beach flag is read from the foot upwards."""
    def draw(f):
        g = Face(560, 140, bg); g.text(290, 62, word, 'wide', 86, fg, fit=430); g.text(290, 114, sub, 'cond', 30, fg); f.im.paste(g.im.rotate(90, expand=True), (0, 0))
    return draw
cloth('feather_red', 140, 560, (178, 26, 24))(feather((178, 26, 24), (244, 242, 236), 'GRUS', 'RALLYSERIEN')); cloth('feather_dark', 140, 560, (22, 23, 27))(feather((22, 23, 27), (236, 170, 60), 'GRUS', 'SJU STRÄCKOR'))
@cloth('clock', 672, 64, (6, 6, 7))
def _(f): [f.text(56 + i * 112, 33, t, 'heavy', 58, (255, 255, 255), fit=100) for i, t in enumerate(('0:00', '1', '2', '3', '4', '5'))]
WHERE = {'start': (0, 0), 'finish': (0, 311), 'arrivee': (0, 622), 'leg': (1542, 0), 'feather_red': (1796, 0), 'feather_dark': (1796, 566), 'depart': (0, 933), 'clock': (0, 1244)}
ROWS = (len(PRINTS) + 1) // 2; TALL = ROWS * 512 + 1312; prints = Image.new('RGB', (W, TALL)); pw = {}
for i, (n, im) in enumerate(PRINTS.items()): x, y = i % 2 * 1024, i // 2 * 512; prints.paste(aged(im, 0.7, 0.5), (x, y)); pw[n] = [x / W, y / TALL, 0.5, 512 / TALL]
for n, im in EXTRA.items(): x, y = WHERE[n]; y += ROWS * 512; prints.paste(im if n == 'clock' else aged(im, 0.35, 0.15), (x, y)); pw[n] = [x / W, y / TALL, im.width / W, im.height / TALL]
os.makedirs(OUT, exist_ok=True); atlas.save(f'{OUT}/signs.webp', quality=88, method=6); prints.save(f'{OUT}/prints.webp', quality=86, method=6); json.dump(dict(signs=where, prints=pw), open(f'{OUT}/signs.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(where), 'signs,', len(pw), 'prints;', *(f'{n} {os.path.getsize(f"{OUT}/{n}") / 1e3:.0f} kB' for n in ('signs.webp', 'prints.webp')))
