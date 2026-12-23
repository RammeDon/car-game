"""Draws the livery atlas of number 30: RGB colour, alpha = paint or vinyl. Own design, invented sponsors: the slats of the
nose go on along the flanks as bars that grow into a deep red field over the rear wheel, with a black tail behind it.
python livery.py <out.webp> [<check picture.png>], layout as in body.py (850 pixels per metre)."""
import os, sys, math, numpy as np; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import crew, crewstyle
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = '.cache/fonts/'; W = 4096; K = 2; M = 850
WHITE, RED, BLACK, GREY, SILVER = (226, 226, 221), (134, 9, 14), (15, 15, 17), (74, 76, 80), (168, 170, 172)
SOLID, VINYL = 118, 64   # solid paint of its time: hardly any metal in it. The game reads 64 as flat sticker, 255 as full metallic
im = Image.new('RGB', (W * K, W * K), WHITE); al = Image.new('L', (W * K, W * K), SOLID); d, v = ImageDraw.Draw(im), ImageDraw.Draw(al)
XB, SB, BC, SM = 'exo-2-latin-900-italic.woff', 'saira-condensed-latin-800-normal.woff', 'barlow-condensed-latin-700-italic.woff', 'saira-condensed-latin-500-normal.woff'
def poly(p, c, a=VINYL): p = [(x * K, y * K) for x, y in p]; d.polygon(p, fill=c); v.polygon(p, fill=a)
def rect(x0, y0, x1, y1, c, r=0): b = [min(x0, x1) * K, min(y0, y1) * K, max(x0, x1) * K, max(y0, y1) * K]; d.rounded_rectangle(b, r * K, fill=c); v.rounded_rectangle(b, r * K, fill=VINYL)
def text(x, y, t, fn, size, c, anchor='m', rot=0, stretch=1.0, flip=False, track=0):
    f = ImageFont.truetype(F + fn, int(size * K)); w = sum(f.getlength(q) + track * K for q in t) - track * K; T = Image.new('L', (int(w) + int(size * K), int(size * K * 1.5)), 0); D = ImageDraw.Draw(T); q = size * K * .4
    for h in t: D.text((q, T.height / 2), h, font=f, fill=255, anchor='lm'); q += f.getlength(h) + track * K
    b = T.getbbox(); T = T.crop(b); T = T.resize((int(T.width * stretch), T.height), Image.LANCZOS)
    if flip: T = T.transpose(Image.FLIP_TOP_BOTTOM)   # the top of the atlas is laid out mirrored
    if rot: T = T.rotate(rot, expand=True, resample=Image.BICUBIC)
    ox = {'l': 0, 'm': T.width // 2, 'r': T.width}[anchor]; p = (int(x * K - ox), int(y * K - T.height // 2)); im.paste(Image.new('RGB', T.size, c), p, T); al.paste(Image.new('L', T.size, VINYL), p, T.point(lambda a: 255 if a > 127 else 0))
CREASE = lambda x: float(np.interp(x, [-2.10, -1.80, -1.28, -.70, 0, .70, 1.28, 1.60, 1.90, 2.06], [.866, .878, .880, .872, .859, .836, .800, .772, .734, .708])) - .010
SL = .42; sl = lambda x, z: x + SL * (z - .36)   # everything leans forward by the same angle

for right in (0, 1):
    oy = 1040 if right else 8; X = (lambda x: (2.18 + x) * M + 16) if right else (lambda x: (2.18 - x) * M + 16); Z = lambda z: (1.385 - z) * M + oy; q = lambda p: [(X(x), Z(z)) for x, z in p]
    def leaning(x0, x1, z0, z1, c): poly(q([(sl(x0, z0), z0), (sl(x1, z0), z0), (sl(x1, z1), z1), (sl(x0, z1), z1)]), c)
    def field(x0, x1, z0, c): t = np.linspace(0, 1, 24); a = sl(x0, .87), sl(x1, .87); poly(q([(sl(x0, z0), z0), (sl(x1, z0), z0)] + [(a[1] + (a[0] - a[1]) * s, CREASE(a[1] + (a[0] - a[1]) * s)) for s in t]), c)
    # Bars: shorter and thinner the higher they sit
    bars = [(.362, .432, 1.66), (.458, .520, .84), (.546, .600, .60), (.626, .672, .33), (.698, .736, .05), (.762, .790, -.24)]
    for a, b, x1 in bars: leaning(-1.0, x1, a, b, RED)
    field(-1.52, -.62, .195, RED); field(-2.4, -1.575, .195, BLACK)
    rect(X(2.3), Z(.345), X(-1.45), Z(.195), BLACK); leaning(-1.575, -1.52, .195, .345, WHITE); rect(X(-2.3), Z(.592), X(-1.6), Z(.556), RED)
    # The two lowest bars go on round the front bumper
    leaning(1.60, 2.30, .362, .432, RED)
    # Door plate with the name of the event above the number
    xc, zc, w, h = .070, .640, .560, .385; x0, x1 = sorted((X(xc - w / 2), X(xc + w / 2))); y0, y1 = Z(zc + h / 2), Z(zc - h / 2); rect(x0 - 9, y0 - 9, x1 + 9, y1 + 9, BLACK, 12); rect(x0, y0, x1, y1, (236, 236, 232), 7); cx = (x0 + x1) / 2
    rect(x0, y0, x1, y0 + 50, BLACK, 0); text(cx, y0 + 26, 'RALLY SKOGSLANDET', SB, 37, WHITE, track=3); text(cx, y0 + 172, '30', XB, 270, BLACK, stretch=1.12); rect(x0, y1 - 42, x1, y1, RED, 0); text(cx, y1 - 20, 'GRUS SERIEN', SB, 33, WHITE, track=6)
    text(X(-1.10), Z(.905), 'KORPILA', SB, 56, BLACK, track=4); text(X(.36), Z(.878), 'M. LINDQVIST / E. HAAPALA', SM, 26, GREY, track=1); text(X(1.30), Z(.8215), 'BOREAL OIL', BC, 28, BLACK, track=2)
    text(X(-1.870), Z(.735), 'ÅSKA', XB, 48, WHITE); text(X(-.690), Z(.800), 'HJULSPOR', SB, 54, WHITE, track=5); text(X(.04), Z(.283), 'GRUSKRAFT   VINTERSOL   HJULSPOR', SB, 50, WHITE, track=5)
    # Slats on the rear pillar
    for i in range(4): z = 1.010 + i * .030; x = -1.215 + (z - 1.0) * .84; poly(q([(x, z), (x - .110 + i * .016, z), (x - .110 + i * .016 + .010, z + .014), (x + .010, z + .014)]), RED if i == 0 else BLACK)

# Top: bonnet, roof, boot
X = lambda x: (2.18 - x) * M + 16; Y = lambda y: (.80 - y) * M + 2072; q = lambda p: [(X(x), Y(y)) for x, y in p]
yd = lambda x: np.interp(x, [.74, 2.06], [.405, .300]) - .024
def across(x0, x1, c, f=yd, g=0.0): poly(q([(x0, f(x0) + g), (x1, f(x1) + g), (x1, -f(x1) - g), (x0, -f(x0) - g)]), c)
across(.70, 1.640, BLACK)   # matt black against glare, breaking up into bars towards the nose
for a, b in ((1.662, 1.716), (1.742, 1.784), (1.814, 1.844), (1.878, 1.896)): across(a, b, BLACK)
for s in (1, -1): poly(q([(.70, s * (yd(.70) + .062)), (1.90, s * (yd(1.90) + .062)), (1.93, s * (yd(1.93) + .078)), (.70, s * (yd(.70) + .078))]), RED)
text(X(1.150), Y(0), 'GRUS', XB, 190, WHITE, rot=90, flip=True); text(X(.985), Y(0), 'SERIEN', SB, 64, WHITE, rot=90, flip=True, track=34)
text(X(-.655), Y(0), '30', XB, 400, BLACK, rot=-90, flip=True, stretch=1.15)
for a, b, c in ((-.885, -.915, RED), (-.935, -.955, BLACK)): poly(q([(a, .62), (b, .62), (b, -.62), (a, -.62)]), c)
text(X(-1.66), Y(.335), '30', XB, 190, BLACK, rot=-90, flip=True); text(X(-1.66), Y(-.24), 'GRUSKRAFT', XB, 96, RED, rot=-90, flip=True)

# Front and rear
fx = lambda y: (y + .89) * M + 16; rx = lambda y: (.89 - y) * M + 1560; fz = lambda z: (.80 - z) * M + 3456; rz = lambda z: (1.005 - z) * M + 3456
rect(fx(-.90), fz(.345), fx(.90), fz(.10), BLACK)
for s in (1, -1): poly([(fx(s * .92), fz(.432)), (fx(s * .560), fz(.432)), (fx(s * .522), fz(.362)), (fx(s * .92), fz(.362))], RED); text(fx(s * .60), fz(.508), 'ÅSKA', BC, 34, BLACK)
text(fx(0), fz(.4185), 'SKG 030', SB, 38, BLACK, track=5); text(fx(0), fz(.7165), 'BOREAL OIL', BC, 30, BLACK, track=2)
rect(rx(.90), rz(.8585), rx(-.90), rz(.10), BLACK); text(rx(0), rz(.922), 'BOREAL OIL', XB, 68, RED, track=3); text(rx(.55), rz(.925), '30', XB, 74, BLACK); text(rx(0), rz(.432), 'HJULSPOR', SB, 74, WHITE, track=10); rect(rx(.90), rz(.592), rx(-.90), rz(.556), RED)
for s in (1, -1): text(rx(s * .60), rz(.432), 'GRUS', XB, 42, WHITE)

# Plain patches, wing, plate, dials
for y, c in ((60, WHITE), (180, RED), (300, BLACK), (420, GREY)): rect(3760, y - 52, 4070, y + 52, c)
rect(3760, 8, 4070, 112, WHITE); v.rectangle((3760 * K, 8 * K, 4070 * K, 112 * K), fill=SOLID)
rect(3090, 3462, 4090, 3682, BLACK); text(3590, 3560, 'GRUSKRAFT', XB, 88, WHITE, track=16); rect(3090, 3462, 4090, 3476, RED)
rect(3180, 3690, 4000, 3892, (232, 232, 228)); rect(3192, 3702, 3988, 3880, BLACK, 14); rect(3198, 3708, 3982, 3874, (236, 236, 230), 10); text(3590, 3791, 'SKG 030', SB, 150, BLACK, track=14)
def dial(cx, cy, r, n, sub, lab, unit, red=None, size=.24, a0=225, a1=-45):
    B = lambda k: [(cx - k) * K, (cy - k) * K, (cx + k) * K, (cy + k) * K]; d.rectangle(B(r * 1.10), fill=BLACK); v.rectangle(B(r * 1.10), fill=VINYL); pt = lambda a, k: ((cx + math.cos(math.radians(a)) * r * k) * K, (cy - math.sin(math.radians(a)) * r * k) * K)
    if red: d.arc(B(r * .97), -(a0 + (a1 - a0) * red), -a1, fill=(190, 16, 16), width=int(r * .07 * K))
    for i in range(n * sub + 1): a = a0 + (a1 - a0) * i / (n * sub); m = i % sub == 0; d.line([pt(a, .97), pt(a, .80 if m else .88)], fill=(236, 236, 230), width=int((r * .030 if m else r * .014) * K))
    for i, t in enumerate(lab): text(*[c / K for c in pt(a0 + (a1 - a0) * i / (len(lab) - 1), .62)], t, SB, r * size, (236, 236, 230))
    text(cx, cy + r * .42, unit, SM, r * .15, (190, 190, 186))
dial(3914, 640, 150, 10, 5, [str(i) for i in range(11)], 'x1000 r/min', .82); dial(3914, 900, 90, 5, 4, ['0', '2', '4', '6', '8', '10'], 'oil bar', None, .27); dial(3914, 1100, 90, 4, 5, ['40', '60', '80', '100', '120'], 'water', .84, .25); dial(3914, 1300, 90, 4, 5, ['0', '1', '2', '3', '4'], 'fuel', None, .27)

# Use: stone chips on everything that meets the road first, a few scratches; quiet, the dirt itself comes from the game
r = np.random.default_rng(30)
def chips(n, fx_, fy, s0, s1, c=(96, 94, 90)):
    for _ in range(n): x, y, s = fx_(), fy(), r.uniform(s0, s1); a = r.uniform(0, 6.28, 6).cumsum() % 6.28; a.sort(); d.polygon([((x + math.cos(t) * s * r.uniform(.5, 1.2)) * K, (y + math.sin(t) * s * r.uniform(.5, 1.2)) * K) for t in a], fill=c)
chips(170, lambda: fx(r.uniform(-.86, .86)), lambda: fz(.26 + .27 * r.random() ** 1.4), .5, 1.9); chips(70, lambda: fx(r.uniform(-.8, .8)), lambda: fz(r.uniform(.69, .745)), .5, 1.5); chips(120, lambda: X(2.06 - .5 * r.random() ** 2), lambda: Y(r.uniform(-.72, .72)), .5, 1.4)
for oy, sgn in ((8, -1), (1040, 1)):
    for x0, n in ((.86, 80), (-1.62, 90)): chips(n, lambda: (2.18 + sgn * (x0 - .22 * r.random() ** 1.5)) * M + 16, lambda: (1.385 - .22 - .40 * r.random() ** 1.6) * M + oy, .5, 1.8)
im = im.resize((W, W), Image.LANCZOS); al = al.resize((W, W), Image.BOX); al = al.point(lambda a: SOLID if a > (SOLID + VINYL) // 2 else VINYL); o = im.copy(); o.putalpha(al); crew.paint(o, crewstyle.ATLAS['30'], **crewstyle.CREW['30']); o.save(sys.argv[1], quality=88, method=6, exact=True, alpha_quality=100); print('livery', os.path.getsize(sys.argv[1]) // 1024, 'KB')
if len(sys.argv) > 2: o.save(sys.argv[2])
