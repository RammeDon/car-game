"""Draws the livery atlas of number 10: RGB colour, alpha = paint or vinyl. Own design, invented sponsors: the howl of the wolf. Sound waves
leave the mask, broad and rust-red over the front axle, thinner and further apart towards the rear, across flanks, bonnet and front; the tail is graphite.
python livery.py <out.webp> [<check picture.png>], layout as in body.py (820 pixels per metre)."""
import os, sys, math; H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.dirname(H), os.path.join(os.path.dirname(H), 'car30')]
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import crew, isegrim as I
from data import ATLAS, DIALS
F = '.cache/fonts/'; W = 4096; K = 2; M = 820; XM, ZM, YM, EM, ZF, ZR = 2.16, 1.385, .81, .935, .80, 1.03
SILVER, RUST, GRAPH, WHITE, GREY = (176, 180, 186), (142, 30, 16), (33, 35, 39), (232, 233, 232), (96, 100, 106)
METAL, VINYL = 255, 64
im = Image.new('RGB', (W * K, W * K), SILVER); al = Image.new('L', (W * K, W * K), METAL); d, v = ImageDraw.Draw(im), ImageDraw.Draw(al)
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
# The waves: distance from their middle, which lies ahead of the car, and the breadth of every ring
CX, CZ = 2.98, .34; WAVES = [(1.115, 1.640), (1.700, 1.900), (1.980, 2.105), (2.205, 2.285), (2.405, 2.455), (2.595, 2.622)]
def ring(r0, r1, cz, z0, z1, n=60):
    """Points of one ring between two heights (or half widths)."""
    a = np.linspace(z0, z1, n); f = lambda r: CX - np.sqrt(np.maximum(r * r - (a - cz) ** 2, 1e-6)); return list(zip(f(r0), a)) + list(zip(f(r1), a))[::-1]
CREASE = lambda x: float(np.interp(x, [-2.02, -1.6, -1.12, -.6, 0, .7, 1.12, 1.6, 1.9, 2.06], [.940, .944, .938, .917, .893, .868, .845, .800, .764, .744]))

for right in (0, 1):
    ox, oy = (12, 1000) if right else (12, 8); X = (lambda x: (XM + x) * M + ox) if right else (lambda x: (XM - x) * M + ox); Z = lambda z: (ZM - z) * M + oy; q = lambda p: [(X(x), Z(z)) for x, z in p]
    for i, (a, b) in enumerate(WAVES): poly(q(ring(a, b, CZ, .185, 1.0)), RUST)
    # Tail and lower edge in graphite, parted from the silver by a wave of their own
    poly(q([(CX - math.sqrt(4.560 ** 2 - (z - CZ) ** 2), z) for z in np.linspace(.18, 1.10, 40)] + [(-2.3, 1.10), (-2.3, .18)]), GRAPH); poly(q(ring(4.510, 4.535, CZ, .345, 1.05)), RUST); rect(X(.66), Z(.378), X(-1.5), Z(.185), GRAPH)
    # Name of the maker along the sill, number plate on the door
    text(X(-.005), Z(.284), 'ISEGRIM', BC, 128, SILVER, track=36)
    xc, zc, w, h = .045, .655, .560, .385; x0, x1 = sorted((X(xc - w / 2), X(xc + w / 2))); y0, y1 = Z(zc + h / 2), Z(zc - h / 2); rect(x0 - 8, y0 - 8, x1 + 8, y1 + 8, GRAPH, 5); rect(x0, y0, x1, y1, (236, 236, 233), 2); cx = (x0 + x1) / 2
    rect(x0, y0, x1, y0 + 48, GRAPH); text(cx, y0 + 25, 'RALLY SKOGSLANDET', SB, 35, WHITE, track=3); text(cx, y0 + 168, '10', XB, 262, GRAPH, stretch=1.10); rect(x0, y1 - 40, x1, y1, RUST); text(cx, y1 - 19, 'GRUS SERIEN', SB, 31, WHITE, track=6)
    text(X(-.362), Z(.560), 'KORPILA', SB, 36, GRAPH, track=2); text(X(.115), Z(.8700), 'J. BRANDHORST / K. ELLERBROCK', SM, 23, GRAPH, track=1)
    text(X(1.730), Z(.690), 'ÅSKA', XB, 44, WHITE); text(X(-1.050), Z(.8290), 'HJULSPOR', SB, 44, GRAPH, track=5); text(X(-1.735), Z(.815), 'ÅSKA', XB, 42, SILVER)
    text(X(1.700), Z(.480), 'BOREAL OIL', BC, 58, WHITE, track=2); text(X(-1.720), Z(.560), 'VINTERSOL', SB, 40, SILVER, track=4); wolf(X(-1.150), Z(1.120), 62, GRAPH, SILVER)

# Top: bonnet, roof, boot. The waves cross the bonnet in plan as well
X = lambda x: (XM - x) * M + 12; Y = lambda y: (YM - y) * M + 1985; q = lambda p: [(X(x), Y(y)) for x, y in p]
flat = lambda a, b: [(x, y * .78 / .505) for x, y in ring(a, b, 0, -.55, .55)]     # pressed flat so that every wave meets its other half at the edge of the bonnet
for a, b in WAVES: poly(q(flat(a, b)), RUST)
poly(q([(1.262, -.36), (.70, -.33), (.70, .33), (1.262, .36)]), GRAPH)     # matt against the light
text(X(1.105), Y(0), 'GRUS', XB, 150, WHITE, rot=90, flip=True); text(X(.930), Y(0), 'SERIEN', SB, 60, WHITE, rot=90, flip=True, track=30)
text(X(-.560), Y(0), '10', XB, 330, GRAPH, rot=-90, flip=True, stretch=1.15); poly(q([(-1.462, -.86), (-1.462, .86), (-2.2, .86), (-2.2, -.86)]), GRAPH); poly(q([(-1.425, -.86), (-1.425, .86), (-1.449, .86), (-1.449, -.86)]), RUST)
text(X(1.700), Y(-.560), 'SKG 010', SB, 40, GRAPH, rot=90, flip=True, track=3)
# Front and rear
fx = lambda y: (y + EM) * M + 12; rx = lambda y: (EM - y) * M + 1560; fz = lambda z: (ZF - z) * M + 3325; rz = lambda z: (ZR - z) * M + 3325
rect(0, 3322, 1556, 4095, SILVER, 0, METAL); rect(fx(-.95), fz(.2280), fx(.95), fz(.10), GRAPH); text(fx(0), fz(.3860), 'SKG 010', SB, 1 + 22, GRAPH, track=6)

rect(1558, 3322, 3100, 4095, GRAPH); text(rx(0), rz(.9235) + 1, 'BOREAL OIL', BC, 24, SILVER, track=10); text(rx(.462), rz(.560), 'HJULSPOR', SB, 47, SILVER, track=4); text(rx(-.462), rz(.560), 'GRUSKRAFT', SB, 42, SILVER, track=3)
# Plain patches, wing, side plates, number plate, dials
for y, c, a in ((60, SILVER, METAL), (180, RUST, VINYL), (300, GRAPH, VINYL), (420, WHITE, VINYL)): rect(3700, y - 52, 3950, y + 52, c, 0, a)
WX, WY = 3595, 3345; rect(WX - 480, WY - 4, WX + 480, WY + 204, SILVER, 0, METAL); rect(WX - 480, WY - 4, WX + 480, WY + 22, RUST); text(WX, WY + 118, 'GRUSKRAFT', XB, 104, GRAPH, track=18)
for x, y, s in ((3565, 2000, 1), (3565, 2330, -1)): # side plates of the wing: the last waves run out here
    rect(x - 4, y - 4, x + 500, y + 320, GRAPH); g = lambda a, z: (x + (a if s > 0 else .59 - a) * M, y + (1.360 - z) * M)
    for r0, r1 in ((.110, .152), (.180, .204), (.232, .244)): t = np.linspace(-1.05, .90, 30); poly([g(.030 + math.cos(k) * r0, 1.150 + math.sin(k) * r0) for k in t] + [g(.030 + math.cos(k) * r1, 1.150 + math.sin(k) * r1) for k in t[::-1]], RUST)
    text(*g(.440, 1.205), '10', XB, 120, SILVER); text(*g(.425, 1.090), 'ISEGRIM', BC, 44, SILVER, track=4)
PXC, PY = 3595, 3590; rect(PXC - 352, PY - 4, PXC + 352, PY + 162, (232, 232, 228)); rect(PXC - 344, PY + 6, PXC + 344, PY + 152, GRAPH, 12); rect(PXC - 338, PY + 12, PXC + 338, PY + 146, (236, 236, 230), 8); text(PXC, PY + 80, 'SKG 010', SB, 128, GRAPH, track=12)
def dial(key, n, sub, lab, unit, red=None, size=.24, a0=225, a1=-45):
    cx, cy, r = DIALS[key]; INK = (232, 230, 220); B = lambda k: [(cx - k) * K, (cy - k) * K, (cx + k) * K, (cy + k) * K]; d.rectangle(B(r * 1.05), fill=(16, 16, 18)); v.rectangle(B(r * 1.05), fill=VINYL); pt = lambda a, k: ((cx + math.cos(math.radians(a)) * r * k) * K, (cy - math.sin(math.radians(a)) * r * k) * K)
    if red: d.arc(B(r * .97), -(a0 + (a1 - a0) * red), -a1, fill=(190, 16, 16), width=int(r * .07 * K))
    for i in range(n * sub + 1): a = a0 + (a1 - a0) * i / (n * sub); m = i % sub == 0; d.line([pt(a, .97), pt(a, .80 if m else .88)], fill=INK, width=int((r * .030 if m else r * .014) * K))
    for i, t in enumerate(lab): text(*[c / K for c in pt(a0 + (a1 - a0) * i / (len(lab) - 1), .62)], t, SB, r * size, INK)
    text(cx, cy + r * .42, unit, 'barlow-semi-condensed-500.ttf', r * .15, (190, 188, 180))
dial('tach', 9, 5, [str(i) for i in range(10)], 'x1000 r/min', .84); dial('boost', 5, 5, ['0', '.5', '1', '1.5', '2', '2.5'], 'bar', .88); dial('oil', 5, 4, ['0', '2', '4', '6', '8', '10'], 'oil bar', None, .27); dial('water', 4, 5, ['40', '60', '80', '100', '120'], 'water', .84, .25); dial('fuel', 4, 5, ['0', '1', '2', '3', '4'], 'fuel bar', None, .27); dial('temp', 4, 5, ['50', '80', '110', '140', '170'], 'oil °C', .80, .25)
# Use: stone chips on everything that meets the road first; quiet, the dirt itself comes from the game
r = np.random.default_rng(10)
def chips(n, fx_, fy, s0, s1, c=(92, 94, 98)):
    for _ in range(n): x, y, s = fx_(), fy(), r.uniform(s0, s1); a = r.uniform(0, 6.28, 6).cumsum() % 6.28; a.sort(); d.polygon([((x + math.cos(t) * s * r.uniform(.5, 1.2)) * K, (y + math.sin(t) * s * r.uniform(.5, 1.2)) * K) for t in a], fill=c)
chips(190, lambda: fx(r.uniform(-.9, .9)), lambda: fz(.24 + .33 * r.random() ** 1.4), .5, 1.9); chips(110, lambda: X(2.06 - .5 * r.random() ** 2), lambda: Y(r.uniform(-.72, .72)), .5, 1.4)
for oy, sgn in ((8, -1), (1000, 1)):
    for x0, n in ((.72, 90), (-1.47, 90)): chips(n, lambda: (XM + sgn * (x0 - .20 * r.random() ** 1.5)) * M + 12, lambda: (ZM - .22 - .40 * r.random() ** 1.6) * M + oy, .5, 1.8)
im = im.resize((W, W), Image.LANCZOS); al = al.resize((W, W), Image.BOX).point(lambda a: METAL if a > 160 else VINYL); o = im.copy(); o.putalpha(al)
CREW = dict(number='10', driver=dict(name='J. BRANDHORST', style='bars', colors=(SILVER, RUST, GRAPH, WHITE), ink=GRAPH, band=RUST, bandink=WHITE, iris=(84, 104, 110)), codriver=dict(name='K. ELLERBROCK', style='split', colors=(GRAPH, SILVER, RUST, RUST), ink=SILVER, chinink=GRAPH, band=RUST, bandink=WHITE, skin=(202, 156, 132), iris=(80, 62, 42), down=1.))
crew.paint(o, ATLAS, **CREW); o.save(sys.argv[1], quality=88, method=6, exact=True, alpha_quality=100); print('livery', os.path.getsize(sys.argv[1]) // 1024, 'KB')
if len(sys.argv) > 2: o.save(sys.argv[2])
