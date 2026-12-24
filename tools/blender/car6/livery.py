"""Livery of number 6. The big shapes are planes that cut through the whole car, evaluated in 3D for every texel of the atlas, so they run
on without a step from door to roof to tailgate. Lettering is set on top. RGB colour, alpha = paint (255) or vinyl (64). Own design.
Run from the root of the repository, fonts in .cache/fonts: python tools/blender/car6/livery.py public/assets/car/car6.webp"""
import math, os, sys
import bpy  # brings mathutils
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import zoom, distance_transform_edt
import body as B
import crew, crewstyle
from causse import kit; EMBLEM = kit.EMBLEM
import shape as S
from carlib import poly_sdf

W = 4096; M = 850; F = '.cache/fonts/'
BASE, ORANGE, GREY, MATT, WHITE, RED = (35, 38, 45), (246, 66, 8), (176, 181, 187), (13, 13, 14), (232, 234, 236), (190, 22, 20)
XB, SB, BC, TH = 'exo-2-latin-900-italic.woff', 'saira-condensed-latin-800-normal.woff', 'barlow-condensed-latin-700-italic.woff', 'saira-condensed-latin-500-normal.woff'
rgb = np.empty((W, W, 3), 'f'); rgb[:] = BASE; vin = np.zeros((W, W), 'f')     # vin: 0 paint, 1 vinyl
skin = B.Caster(S.sheet((), coarse=.06, size=.03, tol=.002, turn=12))

def lay(area, d, col):
    """Lay a shape given by its distance in metres (negative inside) into one part of the atlas, with a soft edge of one texel."""
    a = np.clip(.5 - d * M, 0, 1)[..., None]; rgb[area] = rgb[area] * (1 - a) + np.array(col, 'f') * a; vin[area] = np.maximum(vin[area], a[..., 0])

def region(kind):
    """Slice of the atlas for one view and the point on the car behind every texel."""
    u0, v0 = B.CHART[kind]; x0, y0 = int(u0 * W), int(v0 * W); w, h = {'left': (3420, 1070), 'right': (3420, 1070), 'top': (3420, 1490), 'front': (1530, 418), 'rear': (1530, 418)}[kind]; st = 5; gx, gy = np.meshgrid(np.arange(0, w + st, st), np.arange(0, h + st, st)); a, b = gx / M, gy / M
    if kind in ('left', 'right'): sg = 1 if kind == 'left' else -1; X = B.X0 - a if sg > 0 else a - B.X0 + .16; Z = B.Z0 - b; ray = lambda i, j: ((X[i, j], 3, Z[i, j]), (0, -1, 0))
    elif kind == 'top': X = B.X0 - a; Y = B.Y0 - .02 - b; ray = lambda i, j: ((X[i, j], abs(Y[i, j]), 3), (0, 0, -1))
    elif kind == 'front': Y = a - B.Y0; Z = .735 - b / B.SQF; ray = lambda i, j: ((4, abs(Y[i, j]), Z[i, j]), (-1, 0, 0))
    else: Y = B.Y0 - a; Z = 1.30 - b / B.SQR; ray = lambda i, j: ((-4, abs(Y[i, j]), Z[i, j]), (1, 0, 0))
    D = np.full(gx.shape, np.nan)
    for i in range(gx.shape[0]):
        for j in range(gx.shape[1]):
            try: o, d = ray(i, j); D[i, j] = np.linalg.norm(skin(o, d)[0] - np.array(o))
            except ValueError: pass
    ix = distance_transform_edt(np.isnan(D), return_distances=False, return_indices=True); D = D[tuple(ix)]; up = lambda q: _up(q, st, h, w); D = up(D); gx, gy = np.meshgrid(np.arange(w), np.arange(h)); a, b = gx / M, gy / M
    if kind in ('left', 'right'): P = (B.X0 - a if kind == 'left' else a - B.X0 + .16, 3 - D, B.Z0 - b)
    elif kind == 'top': P = (B.X0 - a, np.abs(B.Y0 - .02 - b), 3 - D)
    elif kind == 'front': P = (4 - D, np.abs(a - B.Y0), .735 - b / B.SQF)
    else: P = (D - 4, np.abs(B.Y0 - a), 1.30 - b / B.SQR)
    return (slice(y0, y0 + h), slice(x0, x0 + w)), P
def _up(q, st, h, w):
    y, x = np.arange(h) / st, np.arange(w) / st; i, j = y.astype(int), x.astype(int); fy, fx = (y - i)[:, None], (x - j)[None]; return q[i][:, j] * (1 - fy) * (1 - fx) + q[i + 1][:, j] * fy * (1 - fx) + q[i][:, j + 1] * (1 - fy) * fx + q[i + 1][:, j + 1] * fy * fx

LEAN, V = .78, .42; NL = 1 / math.sqrt(1 + LEAN ** 2)
def slab(w, a, b): return np.maximum(a - w, w - b) * NL     # between two parallel planes
hi = lambda *a: np.maximum.reduce(a); lo = lambda *a: np.minimum.reduce(a)
def design(kind):
    area, (x, y, z) = region(kind); w = x - LEAN * (z - .60) + V * (.82 - y)      # the planes lean forward and point ahead on the roof
    low = z - (.335 + .115 * np.clip((.95 - x) / 2.0, 0, 1.3))                    # line that climbs from the front arch to the tail
    # One solid field over the rear wheels, doors and roof, broken up towards the front into ever thinner blades
    lay(area, slab(w, -1.170, -.640), ORANGE); lay(area, slab(w, -1.232, -1.206), GREY)
    for a, b in ((-.595, -.500), (-.440, -.375), (-.310, -.268), (-.200, -.176)): lay(area, slab(w, a, b), ORANGE)
    # Light blade that starts at the front arch, runs under the doors and cuts into the solid field
    if kind in ('left', 'right'): lay(area, hi(low, -(low + .085), w - .70), GREY); lay(area, hi(low + .085, w - .70), MATT)
    # Bonnet: dull black inside the raised centre against glare, framed by two blades that end in a point at the pillars
    e = y - (.330 + (1.95 - x) * .170); k = np.clip((x - .80) / 1.05, 0, 1); bon = hi(.70 - x, .655 - z)
    lay(area, hi(e + .010, bon), MATT); lay(area, hi(-(e - .022), e - .022 - .110 * k, bon), ORANGE); lay(area, hi(-(e - .036 - .110 * k), e - .036 - .128 * k, bon), GREY)
    # Nose: the corners of the bumper pick up the colour again
    c = y - (.50 + .52 * (z - .20)); lay(area, hi(-c, 1.46 - x + LEAN * (z - .6) * 1.0, z - .575), ORANGE); lay(area, hi(-(c + .040), c + .022, 1.60 - x, z - .575), GREY)
    # Tail: the same corners, and a dull black foot
    c = y - (.52 + .50 * (z - .25)); lay(area, hi(z - .345, x + 1.45), MATT); lay(area, hi(-c, x + 1.36 + LEAN * (z - .6), z - .600, .345 - z), ORANGE); lay(area, hi(-(c + .040), c + .022, x + 1.60, z - .600, .345 - z), GREY)
for k in ('left', 'right', 'top', 'front', 'rear'): design(k)
# Roof wing: signal colour, side plates with two dark blades and the number
for k in ('plateL', 'plateR', 'blade'):
    u0, v0 = B.CHART[k]; h, w = (270, 430) if k != 'blade' else (910, 280); area = (slice(int(v0 * W), int(v0 * W) + h), slice(int(u0 * W), int(u0 * W) + w)); gx, gy = np.meshgrid(np.arange(w) / M, np.arange(h) / M); lay(area, gx * 0 - 1, ORANGE)
    if k != 'blade': x = -1.32 - gx if k == 'plateL' else gx - 1.78; z = 1.45 - gy; q = x - LEAN * (z - 1.3); lay(area, slab(q, -1.470, -1.435), MATT); lay(area, slab(q, -1.415, -1.402), MATT)

im = Image.fromarray(np.clip(rgb, 0, 255).astype('u1')); vm = Image.fromarray((vin * 255).astype('u1')); d, v = ImageDraw.Draw(im), ImageDraw.Draw(vm); font = lambda n, s: ImageFont.truetype(F + n, s)
def text(x, y, t, fn, size, c, anchor='m', rot=0, stretch=1.0, flip=False, track=0, shear=0):
    f = font(fn, size); L = [f.getlength(ch) for ch in t]; b = f.getbbox(t, anchor='ls'); w, h = int(sum(L) + track * (len(t) - 1)) + 40, b[3] - b[1] + 24; T = Image.new('L', (w, h), 0); q = ImageDraw.Draw(T); cx = 20 - b[0]
    if track: [(q.text((cx + sum(L[:i]) + track * i, 12 - b[1]), ch, font=f, fill=255, anchor='ls')) for i, ch in enumerate(t)]
    else: q.text((cx, 12 - b[1]), t, font=f, fill=255, anchor='ls')
    T = T.resize((max(1, int(w * stretch)), h), Image.LANCZOS)
    if flip: T = T.transpose(Image.FLIP_TOP_BOTTOM)   # the top view is laid out mirrored
    if rot: T = T.rotate(rot, expand=True, resample=Image.BICUBIC)
    o = (int(x - {'l': 0, 'm': T.width / 2, 'r': T.width}[anchor]), int(y - T.height / 2)); im.paste(Image.new('RGB', T.size, c), o, T); vm.paste(Image.new('L', T.size, 255), o, T)
def rect(x0, y0, x1, y1, c, r=0): x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); d.rounded_rectangle((x0, y0, x1, y1), r, fill=c); v.rounded_rectangle((x0, y0, x1, y1), r, fill=255)
def poly(p, c): d.polygon(p, fill=c); v.polygon(p, fill=255)
def boar(x, y, r, c):
    """The emblem of the maker, r pixels to each side."""
    k = 4; n = 2 * r * k; T = Image.new('L', (n, n), 0); q = ImageDraw.Draw(T); at = lambda ring: [(n / 2 + a * r * k, n / 2 - b * r * k) for a, b in ring]
    for p in EMBLEM: q.polygon(at(p['out']), fill=255); [q.polygon(at(h), fill=0) for h in p['holes']]
    T = T.resize((2 * r, 2 * r), Image.LANCZOS); o = (int(x - r), int(y - r)); im.paste(Image.new('RGB', T.size, c), o, T); vm.paste(Image.new('L', T.size, 255), o, T)
for right in (0, 1):
    k = 'right' if right else 'left'; at = lambda x, z: tuple(np.array(B.chart_uv(k, np.array([x, 0., z]))) * [W, -W] + [0, W]); X = lambda x: at(x, 0)[0]; Z = lambda z: at(0, z)[1]
    # Door plate with the start number
    x0, x1 = sorted((X(.610), X(.070))); rect(x0, Z(.850), x1, Z(.560), WHITE, 10); rect(x0 + 9, Z(.850) + 9, x1 - 9, Z(.850) + 56, MATT, 4); text((x0 + x1) / 2, Z(.850) + 33, 'GRUS SERIEN', SB, 38, WHITE, track=5); m = (x0 + x1) / 2; text(m + 92, Z(.678), '6', XB, 222, MATT); text(m - 108, Z(.715), 'GRUS', XB, 66, ORANGE); text(m - 108, Z(.650), 'KORPILA', SB, 50, MATT); rect(m - 205, Z(.606), m - 12, Z(.598), ORANGE)
    text(X(-.655), Z(.893), 'BOREAL OIL', XB, 62, MATT); text(X(.130), Z(.424), 'VINTERSOL   GRUSKRAFT   HJULSPOR', SB, 34, GREY, track=4, rot=-3.3 if right else 3.3)
    text(X(1.695), Z(.522), 'ÅSKA', BC, 50, MATT)
    text(X(.340), Z(.533), 'M. LINDQVIST   E. HAAPALA', SB, 27, WHITE, track=2)
    boar(X(.765), Z(.640), 46, GREY)
    # Safety signs: fire extinguisher, main switch, jacking point
    ex, ez = X(.700), Z(.835); d.ellipse((ex - 19, ez - 19, ex + 19, ez + 19), fill=WHITE); d.ellipse((ex - 16, ez - 16, ex + 16, ez + 16), fill=RED); v.ellipse((ex - 19, ez - 19, ex + 19, ez + 19), fill=255); text(ex, ez, 'E', SB, 26, WHITE)
    for jx in (.52, -.62): poly([(X(jx) - 16, Z(.292)), (X(jx) + 16, Z(.292)), (X(jx), Z(.292) + 24)], WHITE)
tp = lambda x, y: tuple(np.array(B.chart_uv('top', np.array([x, y, 0.]))) * [W, -W] + [0, W]); X = lambda x: tp(x, 0)[0]; Y = lambda y: tp(0, y)[1]
text(X(-.635), Y(0), '6', XB, 400, WHITE, rot=-90, flip=True); text(X(1.062), Y(0), 'GRUS SERIEN', XB, 74, WHITE, rot=90, flip=True)
bl = B.chart_uv('blade', np.array([-1.590, 0, 0.])) * [W, -W] + [0, W]; text(*bl, 'GRUSKRAFT', XB, 104, MATT, rot=-90, flip=True, track=14)
for k in ('plateL', 'plateR'): q = B.chart_uv(k, np.array([-1.620, 0, 1.300])) * [W, -W] + [0, W]; text(*q, '6', XB, 128, MATT)
# Sun strip on the windscreen
rect(X(.125), Y(.60), X(-.03), Y(-.60), MATT); text(X(.056), Y(0), 'GRUS', XB, 64, ORANGE, rot=90, flip=True, track=70)
for s in (1, -1): text(X(.052), Y(.355 * s), 'KORPILA', SB, 32, WHITE, rot=90, flip=True, track=3)
fr = lambda y, z: tuple(np.array(B.chart_uv('front', np.array([0., y, z]))) * [W, -W] + [0, W]); rr = lambda y, z: tuple(np.array(B.chart_uv('rear', np.array([0., y, z]))) * [W, -W] + [0, W])
text(*rr(-.330, .925), '6', XB, 62, ORANGE, stretch=1 / B.SQR); text(*rr(.100, .915), 'GRUS SERIEN', XB, 34, WHITE, stretch=1 / B.SQR); text(*rr(0, .490), 'KORPILA   ÅSKA   VINTERSOL', SB, 26, GREY, stretch=1 / B.SQR, track=2)
# Plates and plain patches
px = lambda u: u * W; py = lambda t: (1 - t) * W; rect(px(.780), py(.050), px(.985), py(.018), WHITE); text(px(.8825), py(.0345), 'SKG  006', SB, 96, MATT, stretch=1.9); rect(px(.955), py(.215), px(.999), py(.185), BASE); v.rectangle((px(.955), py(.215), px(.999), py(.185)), fill=0); rect(px(.955), py(.175), px(.999), py(.145), ORANGE)
# Stone chips on the nose, the arches and the sills: bare primer, small and few
rgb, vin = np.array(im), np.array(vm); r = np.random.default_rng(6)
def chips(kind, n, where):
    area, (x, y, z) = region(kind); h, w = x.shape; k = 0
    while k < n:
        j, i = r.integers(4, h - 4, 4096), r.integers(4, w - 4, 4096); keep = r.random(4096) < where(x[j, i], y[j, i], z[j, i]); 
        for a, b in list(zip(j[keep], i[keep]))[:n - k]: s = r.choice([1, 1, 1, 2, 2, 3]); c = (118, 116, 112) if r.random() < .6 else (9, 9, 9); q = rgb[area][a - s // 2:a - s // 2 + s, b - s // 2:b - s // 2 + s]; q[:] = q * .25 + np.array(c) * .75; k += 1
ring = lambda x, z: np.exp(-((np.minimum(np.hypot(x - S.WB, z - .34), np.hypot(x + S.WB, z - .34)) - .42) / .03) ** 2)
chips('front', 420, lambda x, y, z: .5 * (z < .56) + .2); [chips(k, 520, lambda x, y, z: .8 * ring(x, z) + .5 * (z < .36) + .25 * (x > 1.7)) for k in ('left', 'right')]; chips('top', 160, lambda x, y, z: 1. * (x > 1.55))
im = Image.fromarray(rgb); out = im.copy(); out.putalpha(Image.fromarray((255 - vin.astype('f') * 191 / 255).round().astype('u1')))
crew.paint(out, crewstyle.ATLAS['6'], **crewstyle.CREW['6'])
if __name__ == '__main__':
    f = sys.argv[1]; out.save(f, quality=int(sys.argv[3]) if len(sys.argv) > 3 else 78, method=6, exact=True); print('livery', os.path.getsize(f) // 1024, 'KB')
    if len(sys.argv) > 2: out.save(sys.argv[2])
