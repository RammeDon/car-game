"""Draws the livery atlas: RGB colour, alpha = paint (255) or vinyl (64). Own design, invented sponsors."""
import json, os, sys, math, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import crew, crewstyle
from PIL import Image, ImageDraw, ImageFont
F = '.cache/fonts/'; W = 4096; M = 850; SS = 1
BLUE, DEEP, CYAN, YEL, WHITE, RED, BLACK = (11, 38, 106), (5, 20, 72), (38, 132, 226), (232, 226, 30), (236, 238, 240), (206, 26, 28), (14, 14, 16)
im = Image.new('RGB', (W, W), BLUE); vin = Image.new('L', (W, W), 255); d, v = ImageDraw.Draw(im), ImageDraw.Draw(vin)
font = lambda n, s: ImageFont.truetype(F + n, s)
def poly(pts, c): d.polygon(pts, fill=c); v.polygon(pts, fill=0)
def text(x, y, t, fn, size, c, anchor='mm', rot=0, stretch=1.0, layer=im, flip=False):
    f = font(fn, size); b = f.getbbox(t, anchor='ls'); w, h = b[2] - b[0] + 20, b[3] - b[1] + 20; T = Image.new('L', (w, h), 0); ImageDraw.Draw(T).text((10 - b[0], 10 - b[1]), t, font=f, fill=255, anchor='ls'); T = T.resize((int(w * stretch), h), Image.LANCZOS)
    if flip: T = T.transpose(Image.FLIP_TOP_BOTTOM) # the top of the atlas is laid out mirrored
    if rot: T = T.rotate(rot, expand=True, resample=Image.BICUBIC)
    ox = {'l': 0, 'm': T.width // 2, 'r': T.width}[anchor[0]]; oy = T.height // 2; im.paste(Image.new('RGB', T.size, c), (int(x - ox), int(y - oy)), T); vin.paste(Image.new('L', T.size, 0), (int(x - ox), int(y - oy)), T)
def bird(x, y, size, c):
    """The cormorant of the maker, `size` pixels across, always looking forward."""
    n = int(size * 4.4); T = Image.new('L', (n, n), 0); D = ImageDraw.Draw(T); k = size * 2; m = 1 if y < 1083 else -1
    for q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../brands/emblems.json')))['skarv']:
        for l, a in [(q['out'], 255)] + [(h, 0) for h in q['holes']]: D.polygon([(n / 2 + u * k * m, n / 2 - w * k) for u, w in l], fill=a)
    T = T.resize((n // 4, n // 4), Image.LANCZOS); p = (int(x - T.width / 2), int(y - T.height / 2)); im.paste(Image.new('RGB', T.size, c), p, T); vin.paste(Image.new('L', T.size, 0), p, T)
def bez(p, n=60): t = np.linspace(0, 1, n)[:, None]; p = np.array(p, float); return (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t ** 2 * p[2] + t ** 3 * p[3]
XB, SB, BC = 'exo-2-latin-900-italic.woff', 'saira-condensed-latin-800-normal.woff', 'barlow-condensed-latin-700-italic.woff'
LOGOS = [('GRUS', XB, WHITE), ('BOREAL OIL', BC, YEL), ('KORPILA', SB, WHITE), ('GRUSKRAFT', XB, WHITE), ('ÅSKA TURBO', BC, YEL), ('HJULSPOR', SB, WHITE), ('VINTERSOL', BC, WHITE)]
for right in (0, 1):
    oy = 1083.4 if right else 8; X = (lambda x: (2.27 + x) * M + 16) if right else (lambda x: (2.27 - x) * M + 16); Z = lambda z: (1.45 - z) * M + oy; q = lambda pts: [(X(x), Z(z)) for x, z in pts]
    # Three sweeps rising from the front wheel towards the tail
    def sweep(a, b, c): poly(q(list(bez(a)) + list(bez(b)[::-1])), c)
    sweep([(1.95, .60), (.9, .30), (-.2, .40), (-2.3, .905)], [(1.95, .62), (.9, .50), (-.3, .66), (-2.3, .985)], CYAN)
    sweep([(1.80, .52), (.8, .22), (-.3, .28), (-2.3, .74)], [(1.86, .56), (.9, .40), (-.3, .52), (-2.3, .865)], YEL)
    sweep([(1.5, .36), (.6, .17), (-.6, .17), (-2.3, .53)], [(1.62, .42), (.7, .27), (-.5, .36), (-2.3, .68)], WHITE)
    poly(q([(-1.92, .72), (-2.3, .72), (-2.3, .49), (-1.84, .49)]), BLUE)
    # Door plate
    x0, x1 = sorted((X(.60), X(-.20))); y0, y1 = Z(.83), Z(.545); d.rounded_rectangle((x0, y0, x1, y1), 14, fill=WHITE); v.rounded_rectangle((x0, y0, x1, y1), 14, fill=0); cx = (x0 + x1) / 2
    d.rectangle((x0 + 12, y0 + 12, x1 - 12, y0 + 62), fill=DEEP); text(cx, y0 + 37, 'RALLY SKOGSLANDET', SB, 46, WHITE); text(cx + 150, y0 + 150, '17', XB, 190, BLACK); text(cx - 150, y0 + 118, 'GRUS', SB, 74, RED); text(cx - 150, y0 + 180, 'SERIEN', SB, 54, BLACK)
    text(X(-1.02 if not right else -1.02), Z(.835), 'GRUS SERIEN', XB, 92, WHITE) if False else None
    text(X(-.60), Z(.835), 'KORPILA', SB, 88, WHITE); text(X(1.02), Z(.80), 'BOREAL', BC, 74, WHITE); text(X(-1.70), Z(.915), 'ÅSKA', XB, 60, WHITE); text(X(.12), Z(.250), 'SKARV   GRUSKRAFT   HJULSPOR   VINTERSOL', SB, 50, BLACK); poly(q([(-1.90, .47), (-2.30, .47), (-2.30, .05), (-1.80, .05)]), YEL); poly(q([(-1.90, .495), (-2.30, .495), (-2.30, .47), (-1.89, .47)]), CYAN)
    bird(X(-1.235), Z(1.075), 84, WHITE)
    text(X(-.92), Z(1.345), 'M. LINDQVIST  /  E. HAAPALA', SB, 34, WHITE)
# Top: bonnet, roof, boot. Image up = car left.
X = lambda x: (2.27 - x) * M + 16; Y = lambda y: (.82 - y) * M + 2158.6; q = lambda pts: [(X(x), Y(y)) for x, y in pts]
for s in (1, -1):
    poly(q(list(bez([(2.27, .30 * s), (1.7, .33 * s), (1.2, .55 * s), (.7, .80 * s)])) + list(bez([(2.27, .44 * s), (1.7, .46 * s), (1.3, .66 * s), (.95, .82 * s)])[::-1])), YEL); poly(q(list(bez([(2.27, .22 * s), (1.7, .25 * s), (1.2, .46 * s), (.7, .70 * s)])) + list(bez([(2.27, .27 * s), (1.7, .30 * s), (1.2, .52 * s), (.7, .76 * s)])[::-1])), CYAN)
    poly(q([(-.98, .60 * s), (-.98, .40 * s), (-.30, .60 * s)]), YEL)
text(X(1.755), Y(0), 'GRUS SERIEN', XB, 84, WHITE, rot=90, flip=True); text(X(-.74), Y(0), '17', XB, 330, WHITE, rot=-90, flip=True); text(X(-1.85), Y(0), 'GRUSKRAFT', XB, 130, WHITE, rot=-90, flip=True)
# Front and rear
fx = lambda y: (y + .90) * M * .94 + 16; rx = lambda y: (.90 - y) * M * .94 + 1638; fz = lambda z: (1.02 - z) * M * .62 + 3571.7

for g in (1, -1):
    for a, b, c in ((.30, .44, YEL), (.22, .27, CYAN)): r = sorted((fx(g * a), fx(g * b))); d.rectangle((r[0], fz(1.02), r[1], fz(.640)), fill=c); v.rectangle((r[0], fz(1.02), r[1], fz(.640)), fill=0)
    text(fx(g * .42), fz(.522), 'ÅSKA', BC, 34, WHITE, stretch=1.5)
d.rectangle((rx(.92), fz(.47), rx(-.92), fz(.10)), fill=YEL); v.rectangle((rx(.92), fz(.47), rx(-.92), fz(.10)), fill=0); d.rectangle((rx(.92), fz(.495), rx(-.92), fz(.47)), fill=CYAN); text(rx(0), fz(.425), 'BOREAL OIL', XB, 50, DEEP, stretch=1.7); text(rx(0), fz(.865), 'KORPILA', SB, 46, WHITE, stretch=1.7)
# Plates and spare patches
px = lambda u: u * W; py = lambda t: (1 - t) * W; d.rectangle((px(.78), py(.056), px(.99), py(.030)), fill=WHITE); v.rectangle((px(.78), py(.056), px(.99), py(.030)), fill=0); text(px(.885), py(.043), 'SKG  017', SB, 100, BLACK, stretch=1.9)
out = sys.argv[1]; vin2 = vin.point(lambda a: 64 + a * 191 // 255); r = im.copy(); r.putalpha(vin2); crew.paint(r, crewstyle.ATLAS['17'], **crewstyle.CREW['17']); r.save(out, quality=94, method=4, exact=True); im.save('.cache/livery.png'); print('livery', os.path.getsize(out) // 1024, 'KB')
