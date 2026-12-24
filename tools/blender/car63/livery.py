"""Draws the livery atlas of number 63: RGB colour, alpha = paint or vinyl. Own design, invented sponsors: the fang. The whole nose is white and
runs out along the flank into one long curved tooth that ends in a needle over the rear wheel; everything above it is oxide red, the tail graphite.
python livery.py <out.webp> [<check picture.png>], layout as in body.py (820 pixels per metre)."""
import os, sys, math; H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.dirname(H), os.path.join(os.path.dirname(H), 'car30')]
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import crew, isegrim as I
from data import ATLAS, DIALS
F = '.cache/fonts/'; W = 4096; K = 2; M = 820; XM, ZM, YM, EM, ZF, ZR = 2.16, 1.385, .81, .935, .80, 1.03
RED, GRAPH, WHITE, SILVER = (140, 30, 17), (33, 35, 39), (230, 231, 229), (176, 180, 186)
METAL, VINYL = 255, 64
im = Image.new('RGB', (W * K, W * K), RED); al = Image.new('L', (W * K, W * K), METAL); d, v = ImageDraw.Draw(im), ImageDraw.Draw(al)
BC, SB, SM, XB = 'barlow-condensed-800.ttf', 'saira-condensed-latin-800-normal.ttf', 'barlow-semi-condensed-700.ttf', 'exo-2-latin-900-italic.ttf'
def poly(p, c, a=VINYL): p = [(x * K, y * K) for x, y in p]; d.polygon(p, fill=c); v.polygon(p, fill=a)
def rect(x0, y0, x1, y1, c, r=0, a=VINYL): b = [min(x0, x1) * K, min(y0, y1) * K, max(x0, x1) * K, max(y0, y1) * K]; d.rounded_rectangle(b, r * K, fill=c); v.rounded_rectangle(b, r * K, fill=a)
def text(x, y, t, fn, size, c, anchor='m', rot=0, stretch=1.0, flip=False, track=0):
    f = ImageFont.truetype(F + fn, int(size * K)); w = sum(f.getlength(q) + track * K for q in t) - track * K; T = Image.new('L', (int(w) + int(size * K), int(size * K * 1.5)), 0); D = ImageDraw.Draw(T); q = size * K * .4
    for h in t: D.text((q, T.height / 2), h, font=f, fill=255, anchor='lm'); q += f.getlength(h) + track * K
    T = T.crop(T.getbbox()); T = T.resize((int(T.width * stretch), T.height), Image.LANCZOS)
    if flip: T = T.transpose(Image.FLIP_TOP_BOTTOM)   # the top of the atlas is laid out mirrored
    if rot: T = T.rotate(rot, expand=True, resample=Image.BICUBIC)
    ox = {'l': 0, 'm': T.width // 2, 'r': T.width}[anchor]; p = (int(x * K - ox), int(y * K - T.height // 2)); im.paste(Image.new('RGB', T.size, c), p, T); al.paste(Image.new('L', T.size, VINYL), p, T.point(lambda a: 255 if a > 127 else 0))
def wolf(x, y, size, c, back): I.draw(d, x, y, size, c, back, K); I.draw(v, x, y, size, VINYL, VINYL, K)
from scipy.interpolate import PchipInterpolator
def curve(p, n=90): x, y = np.array(sorted(p)).T; q = np.linspace(x[0], x[-1], n); return np.c_[q, PchipInterpolator(x, y)(q)]
def stripe(c, a, b): """Band beside a curve, between two distances."""; t = np.gradient(c, axis=0); n = np.c_[-t[:, 1], t[:, 0]] / np.linalg.norm(t, axis=1, keepdims=True); return np.vstack([c + n * a, (c + n * b)[::-1]])
# The tooth from the side (x, height) and the edge of the white on the bonnet (across, x)
UP = curve([(-1.985, .8515), (-1.60, .852), (-1.20, .842), (-.60, .806), (0, .786), (.60, .800), (1.00, .826), (1.24, .868), (1.36, .96)]); LOW = curve([(-1.985, .8495), (-1.60, .840), (-1.20, .815), (-.70, .742), (-.30, .655), (.05, .555), (.36, .420), (.56, .270), (.62, .19)])
LID = curve([(0, 2.13), (.075, 2.06), (.17, 1.90), (.31, 1.70), (.45, 1.50), (.60, 1.345), (.72, 1.270), (.84, 1.235)]); LID = LID[LID[:, 0] > .05]

for right in (0, 1):
    ox, oy = (12, 1000) if right else (12, 8); X = (lambda x: (XM + x) * M + ox) if right else (lambda x: (XM - x) * M + ox); Z = lambda z: (ZM - z) * M + oy; q = lambda p: [(X(x), Z(z)) for x, z in p]
    # Graphite tail with a slanted edge, sill in graphite, then the tooth with a fine line above and a slim shadow below
    poly(q([(-1.800, 1.10), (-1.745, .86), (-1.690, .62), (-1.655, .15), (-2.3, .15), (-2.3, 1.10)]), GRAPH); poly(q([(-1.752, 1.10), (-1.700, .86), (-1.645, .62), (-1.610, .15), (-1.628, .15), (-1.663, .62), (-1.718, .86), (-1.770, 1.10)]), WHITE); rect(X(.66), Z(.388), X(-.66), Z(.185), GRAPH)
    poly(q(np.vstack([UP, [[2.3, .96], [2.3, .15]], LOW[::-1]])), WHITE); poly(q(stripe(UP, .010, .022)), WHITE); k = np.linspace(0, 1, len(LOW))[:, None]; t = np.gradient(LOW, axis=0); n = np.c_[t[:, 1], -t[:, 0]] / np.linalg.norm(t, axis=1, keepdims=True); poly(q(np.vstack([LOW + n * (.012 + .004 * k), (LOW + n * (.014 + .050 * k))[::-1]])), GRAPH)
    text(X(-.005), Z(.288), 'ISEGRIM', BC, 128, WHITE, track=36)
    xc, zc, w, h = .055, .645, .540, .385; x0, x1 = sorted((X(xc - w / 2), X(xc + w / 2))); y0, y1 = Z(zc + h / 2), Z(zc - h / 2); rect(x0 - 8, y0 - 8, x1 + 8, y1 + 8, GRAPH, 5); rect(x0, y0, x1, y1, (236, 236, 233), 2); cx = (x0 + x1) / 2
    rect(x0, y0, x1, y0 + 48, GRAPH); text(cx, y0 + 25, 'RALLY SKOGSLANDET', SB, 35, WHITE, track=3); text(cx, y0 + 168, '63', XB, 262, GRAPH, stretch=1.06); rect(x0, y1 - 40, x1, y1, RED); text(cx, y1 - 19, 'GRUS SERIEN', SB, 31, WHITE, track=6)
    text(X(-.360), Z(.528), 'KORPILA', SB, 38, WHITE, track=2); text(X(.115), Z(.8620), 'T. WIESEKE / S. ALMROTH', SM, 23, WHITE, track=1)
    text(X(1.745), Z(.345), 'BOREAL OIL', BC, 56, RED, track=2); text(X(-.360), Z(.452), 'ÅSKA', XB, 38, WHITE); text(X(-1.775), Z(.500), 'VINTERSOL', SB, 33, WHITE, track=3); text(X(.505), Z(.700), 'FANG', BC, 60, RED, track=6)

# Top: bonnet, roof, engine lid
X = lambda x: (XM - x) * M + 12; Y = lambda y: (YM - y) * M + 1985
for s in (1, -1): q = lambda p: [(X(x), Y(y * s)) for y, x in p]; poly(q(np.vstack([LID, [[.90, 1.235], [.90, 2.3], [LID[0, 0], 2.3]]])), WHITE); poly(q(stripe(LID, -.012, -.024)), WHITE)
text(X(1.318), Y(0), 'GRUS', XB, 150, WHITE, rot=90, flip=True); text(X(1.178), Y(0), 'SERIEN', SB, 58, WHITE, rot=90, flip=True, track=30)
text(X(-.660), Y(0), '63', XB, 300, WHITE, rot=-90, flip=True, stretch=1.10); q = lambda p: [(X(x), Y(y)) for x, y in p]; poly(q([(-1.700, 0), (-1.800, -.86), (-2.3, -.86), (-2.3, .86), (-1.800, .86)]), GRAPH); poly(q([(-1.652, 0), (-1.752, -.86), (-1.770, -.86), (-1.670, 0), (-1.770, .86), (-1.752, .86)]), WHITE)
# Front and rear
fx = lambda y: (y + EM) * M + 12; rx = lambda y: (EM - y) * M + 1560; fz = lambda z: (ZF - z) * M + 3325; rz = lambda z: (ZR - z) * M + 3325
rect(0, 3322, 1556, 4095, WHITE); rect(fx(-.95), fz(.2280), fx(.95), fz(.10), GRAPH); text(fx(0), fz(.4270), 'SKG 063', SB, 25, GRAPH, track=6)
rect(1558, 3322, 3100, 4095, GRAPH); text(rx(.470), rz(.540), 'HJULSPOR', SB, 47, WHITE, track=4); text(rx(-.470), rz(.540), 'BOREAL OIL', BC, 48, WHITE, track=3)
# Plain patches, wing, side plates, number plate, dials
for y, c, a in ((60, WHITE, VINYL), (180, RED, METAL), (300, GRAPH, VINYL), (420, WHITE, VINYL)): rect(3700, y - 52, 3950, y + 52, c, 0, a)
WX, WY = 3595, 3345; rect(WX - 480, WY - 4, WX + 480, WY + 204, RED, 0, METAL); rect(WX - 480, WY - 4, WX + 480, WY + 22, WHITE); text(WX, WY + 118, 'GRUSKRAFT', XB, 104, WHITE, track=18)
for x, y, s in ((3565, 2000, 1), (3565, 2330, -1)): # side plates of the wing: one tooth, the wolf at its root
    rect(x - 4, y - 4, x + 476, y + 230, WHITE); g = lambda a, z: (x + (a if s > 0 else .335 - a) * 1400, y + (1.215 - z) * 1400); poly([g(-.01, 1.05), g(-.01, 1.115), g(.10, 1.108), g(.20, 1.112), g(.345, 1.140), g(.345, 1.05)], RED); wolf(*g(.262, 1.160), 78, GRAPH, WHITE); text(*g(.145, 1.142), '63', XB, 62, GRAPH)
PXC, PY = 3595, 3590; rect(PXC - 352, PY - 4, PXC + 352, PY + 162, (232, 232, 228)); rect(PXC - 344, PY + 6, PXC + 344, PY + 152, GRAPH, 12); rect(PXC - 338, PY + 12, PXC + 338, PY + 146, (236, 236, 230), 8); text(PXC, PY + 80, 'SKG 063', SB, 128, GRAPH, track=12)
def dial(key, n, sub, lab, unit, red=None, size=.24, a0=225, a1=-45):
    cx, cy, r = DIALS[key]; INK = (232, 230, 220); B = lambda k: [(cx - k) * K, (cy - k) * K, (cx + k) * K, (cy + k) * K]; d.rectangle(B(r * 1.05), fill=(16, 16, 18)); v.rectangle(B(r * 1.05), fill=VINYL); pt = lambda a, k: ((cx + math.cos(math.radians(a)) * r * k) * K, (cy - math.sin(math.radians(a)) * r * k) * K)
    if red: d.arc(B(r * .97), -(a0 + (a1 - a0) * red), -a1, fill=(190, 16, 16), width=int(r * .07 * K))
    for i in range(n * sub + 1): a = a0 + (a1 - a0) * i / (n * sub); m = i % sub == 0; d.line([pt(a, .97), pt(a, .80 if m else .88)], fill=INK, width=int((r * .030 if m else r * .014) * K))
    for i, t in enumerate(lab): text(*[c / K for c in pt(a0 + (a1 - a0) * i / (len(lab) - 1), .62)], t, SB, r * size, INK)
    text(cx, cy + r * .42, unit, 'barlow-semi-condensed-500.ttf', r * .15, (190, 188, 180))
dial('oil', 5, 4, ['0', '2', '4', '6', '8', '10'], 'oil bar', None, .27); dial('water', 4, 5, ['40', '60', '80', '100', '120'], 'water', .84, .25); dial('fuel', 4, 5, ['0', '1', '2', '3', '4'], 'fuel bar', None, .27)
# Use: stone chips on everything that meets the road first; quiet, the dirt itself comes from the game
r = np.random.default_rng(63)
def chips(n, fx_, fy, s0, s1, c=(92, 94, 98)):
    for _ in range(n): x, y, s = fx_(), fy(), r.uniform(s0, s1); a = r.uniform(0, 6.28, 6).cumsum() % 6.28; a.sort(); d.polygon([((x + math.cos(t) * s * r.uniform(.5, 1.2)) * K, (y + math.sin(t) * s * r.uniform(.5, 1.2)) * K) for t in a], fill=c)
chips(190, lambda: fx(r.uniform(-.9, .9)), lambda: fz(.24 + .22 * r.random() ** 1.4), .5, 1.9); chips(110, lambda: X(2.07 - .5 * r.random() ** 2), lambda: Y(r.uniform(-.72, .72)), .5, 1.4)
for oy, sgn in ((8, -1), (1000, 1)):
    for x0, n in ((.72, 90), (-1.52, 90)): chips(n, lambda: (XM + sgn * (x0 - .20 * r.random() ** 1.5)) * M + 12, lambda: (ZM - .22 - .40 * r.random() ** 1.6) * M + oy, .5, 1.8)
im = im.resize((W, W), Image.LANCZOS); al = al.resize((W, W), Image.BOX).point(lambda a: METAL if a > 160 else VINYL); o = im.copy(); o.putalpha(al)
CREW = dict(number='63', driver=dict(name='T. WIESEKE', style='split', colors=(WHITE, RED, GRAPH, GRAPH), ink=GRAPH, chinink=WHITE, band=GRAPH, bandink=WHITE, iris=(70, 92, 74)), codriver=dict(name='S. ALMROTH', style='bars', colors=(RED, WHITE, GRAPH, WHITE), ink=WHITE, band=GRAPH, bandink=WHITE, skin=(214, 170, 148), iris=(74, 98, 122), down=1.))
crew.paint(o, ATLAS, **CREW); o.save(sys.argv[1], quality=88, method=6, exact=True, alpha_quality=100); print('livery', os.path.getsize(sys.argv[1]) // 1024, 'KB')
if len(sys.argv) > 2: o.save(sys.argv[2])
