"""Drawing board for the liveries of Harlan: big shapes are laid out in space, on the point of the car behind every texel, so they run on from
door to bonnet to tail; lettering and signs are set on top. RGB colour, alpha = paint (255) or vinyl (64). Own designs."""
import math, os, sys
import bpy  # brings mathutils
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt
from kit import EMBLEM, PPM, SLANT, TOP, caster, poly_sdf, smooth
W, M, F = 4096, PPM, os.path.join(TOP, '.cache', 'fonts') + '/'
BRAND, XB, SB, BC, TH, BB = 'alfa-slab-one-400.ttf', 'exo-2-latin-900-italic.ttf', 'saira-condensed-latin-800-normal.ttf', 'barlow-condensed-latin-700-italic.woff', 'saira-condensed-latin-500-normal.ttf', 'barlow-condensed-800.ttf'
AMBER, COPPER, CREAM, GREEN, RED, BLACK, WHITE = (238, 164, 16), (158, 74, 26), (226, 216, 190), (14, 52, 36), (176, 22, 18), (14, 14, 15), (236, 236, 233)
hi = lambda *a: np.maximum.reduce(a); lo = lambda *a: np.minimum.reduce(a)
def slab(w, a, b): return np.maximum(a - w, w - b)
def stroke(x, y, pts, w):
    """Distance to a line of points with a half width per point (negative inside)."""
    p = np.asarray(pts, float); w = np.broadcast_to(w, len(p)); d = np.full(np.broadcast(x, y).shape, 9.)
    for a, b, wa, wb in zip(p[:-1], p[1:], w[:-1], w[1:]): v = b - a; t = np.clip(((x - a[0]) * v[0] + (y - a[1]) * v[1]) / (v @ v), 0, 1); d = np.minimum(d, np.hypot(x - a[0] - t * v[0], y - a[1] - t * v[1]) - (wa + (wb - wa) * t))
    return d

class Livery:
    def __init__(s, S, A, base):
        s.S, s.A = S, A; s.rgb = np.empty((W, W, 3), 'f'); s.rgb[:] = base; s.vin = np.zeros((W, W), 'f'); s.skin = caster(S); s.regions = {}; s.im = None; s.base = base
    def lay(s, area, d, col, vinyl=True):
        """Lay a shape given by its distance in metres (negative inside) into one part of the atlas, with a soft edge of one texel."""
        a = np.clip(.5 - d * M, 0, 1)[..., None]; s.rgb[area] = s.rgb[area] * (1 - a) + np.array(col, 'f') * a; s.vin[area] = np.maximum(s.vin[area], a[..., 0]) if vinyl else s.vin[area] * (1 - a[..., 0])
    def region(s, k):
        """Slice of the atlas for one view and the point on the car behind every texel."""
        if k in s.regions: return s.regions[k]
        A = s.A; u0, v0 = A.at[k]; x0, y0 = int(u0 * W), int(v0 * W); L = 2 * A.x0; h, w = {'left': (A.z0 - .175, L), 'right': (A.z0 - .175, L), 'top': (2 * A.y0, L), 'front': ((A.zf - .18) * A.sqf, 2 * A.y0), 'rear': ((A.zr - .18) * A.sqr, 2 * A.y0)}[k]; h, w = min(int(h * M), W - y0), min(int(w * M), W - x0); st = 6; gx, gy = np.meshgrid(np.arange(0, w + st, st), np.arange(0, h + st, st)); a, b = gx / M, gy / M
        def points(a, b): return {'left': lambda: (A.x0 - a, None, A.z0 - b), 'right': lambda: (a - A.x0, None, A.z0 - b), 'top': lambda: (A.x0 - a, np.abs(A.y0 - b), None), 'front': lambda: (None, np.abs(a - A.y0), A.zf - b / A.sqf), 'rear': lambda: (None, np.abs(A.y0 - a), A.zr - b / A.sqr)}[k]()
        x, y, z = points(a, b); D = np.full(gx.shape, np.nan); i_ = {'left': 1, 'right': 1, 'top': 2, 'front': 0, 'rear': 0}[k]; ray = {'left': lambda i, j: s.skin.side(x[i, j], z[i, j]), 'right': lambda i, j: s.skin.side(x[i, j], z[i, j]), 'top': lambda i, j: s.skin.top(x[i, j], y[i, j]), 'front': lambda i, j: s.skin.front(y[i, j], z[i, j]), 'rear': lambda i, j: s.skin.back(y[i, j], z[i, j])}[k]
        for i in range(gx.shape[0]):
            for j in range(gx.shape[1]):
                try: D[i, j] = ray(i, j)[0][i_]
                except ValueError: pass
        ix = distance_transform_edt(np.isnan(D), return_distances=False, return_indices=True); D = D[tuple(ix)]; Y, X = np.arange(h) / st, np.arange(w) / st; i, j = Y.astype(int), X.astype(int); fy, fx = (Y - i)[:, None], (X - j)[None]; D = D[i][:, j] * (1 - fy) * (1 - fx) + D[i + 1][:, j] * fy * (1 - fx) + D[i][:, j + 1] * (1 - fy) * fx + D[i + 1][:, j + 1] * fy * fx
        gx, gy = np.meshgrid(np.arange(w), np.arange(h)); P = [D if q is None else q for q in points(gx / M, gy / M)]; s.regions[k] = ((slice(y0, y0 + h), slice(x0, x0 + w)), P); return s.regions[k]
    # ---- Lettering ----
    def ink(s): s.im = Image.fromarray(np.clip(s.rgb, 0, 255).astype('u1')); s.vm = Image.fromarray((np.clip(s.vin, 0, 1) * 255).astype('u1')); s.d, s.v = ImageDraw.Draw(s.im), ImageDraw.Draw(s.vm)
    def stamp(s, T, x, y, c, anchor='m', vinyl=255): o = (int(x - {'l': 0, 'm': T.width / 2, 'r': T.width}[anchor]), int(y - T.height / 2)); s.im.paste(Image.new('RGB', T.size, c), o, T); s.vm.paste(Image.new('L', T.size, vinyl), o, T)
    def text(s, x, y, t, fn, size, c, anchor='m', rot=0, stretch=1.0, flip=False, track=0, shear=0.):
        k = 2; f = ImageFont.truetype(F + fn, int(size * k)); L = [f.getlength(ch) for ch in t]; b = f.getbbox(t, anchor='ls'); pad = int(size * k * .3); w, h = int(sum(L) + track * k * (len(t) - 1)) + 2 * pad, b[3] - b[1] + 24; T = Image.new('L', (w, h), 0); q = ImageDraw.Draw(T); cx = pad - b[0]
        for i, ch in enumerate(t): q.text((cx + (f.getlength(t[:i]) if not track else sum(L[:i]) + track * k * i), 12 - b[1]), ch, font=f, fill=255, anchor='ls')
        if shear: T = T.transform(T.size, Image.AFFINE, (1, shear, -shear * (12 - b[1]) * .5, 0, 1, 0), Image.BICUBIC)
        T = T.resize((max(1, int(w * stretch / k)), h // k), Image.LANCZOS)
        if flip: T = T.transpose(Image.FLIP_TOP_BOTTOM)   # the top view is laid out mirrored
        if rot: T = T.rotate(rot, expand=True, resample=Image.BICUBIC)
        s.stamp(T, x, y, c, anchor)
    def maker(s, x, y, t, size, c, **k): s.text(x, y, t, BRAND, size, c, track=k.pop('track', size * .012), shear=k.pop('shear', SLANT), **k)     # the lettering of the maker
    def emblem(s, x, y, r, c, rot=0, stretch=1., flip=False):
        k = 4; n = int(r * 2 * k) + 8; T = Image.new('L', (n, n), 0); q = ImageDraw.Draw(T); m = n / 2
        for p in EMBLEM:
            q.polygon([(m + a * r * k, m - b * r * k) for a, b in p['out']], fill=255)
            for h in p['holes']: q.polygon([(m + a * r * k, m - b * r * k) for a, b in h], fill=0)
        T = T.resize((max(1, int(n * stretch / k)), n // k), Image.LANCZOS)
        if flip: T = T.transpose(Image.FLIP_TOP_BOTTOM)
        if rot: T = T.rotate(rot, expand=True, resample=Image.BICUBIC)
        s.stamp(T, x, y, c)
    def rect(s, x0, y0, x1, y1, c, r=0, vinyl=255): x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); s.d.rounded_rectangle((x0, y0, x1, y1), r, fill=c); s.v.rounded_rectangle((x0, y0, x1, y1), r, fill=vinyl)
    def poly(s, p, c): s.d.polygon(p, fill=c); s.v.polygon(p, fill=255)
    def at(s, k, *p): x, y = s.A.px(k, np.array(p, float)); return float(x), float(y)
    def flat(s, uv, c, vinyl=0, n=34): x, y = uv[0] * W, (1 - uv[1]) * W; s.rect(x - n / 2, y - n / 2, x + n / 2 - 1, y + n / 2, c, 0, vinyl)
    def signs(s, k, ex, jacks):
        """Safety signs: fire extinguisher, main switch, jacking points."""
        x, y = s.at(k, ex[0], 0, ex[1]); s.d.ellipse((x - 19, y - 19, x + 19, y + 19), fill=WHITE); s.d.ellipse((x - 16, y - 16, x + 16, y + 16), fill=(190, 20, 22)); s.v.ellipse((x - 19, y - 19, x + 19, y + 19), fill=255); s.text(x, y, 'E', SB, 26, WHITE); x += 46; s.poly([(x - 20, y + 17), (x + 20, y + 17), (x, y - 19)], (24, 84, 190)); s.poly([(x - 3, y - 8), (x + 5, y - 8), (x + 1, y), (x + 6, y), (x - 4, y + 13), (x - 1, y + 3), (x - 6, y + 3)], (222, 30, 30))
        for a, z in jacks: x, y = s.at(k, a, 0, z); s.poly([(x - 16, y), (x + 16, y), (x, y + 24)], WHITE)
    def door(s, k, x0, x1, z0, z1, number, body=WHITE, ink=BLACK, head=AMBER):
        """Door plate with start number and the series."""
        (a, t), (b, q) = s.at(k, x0, 0, z1), s.at(k, x1, 0, z0); a, b = sorted((a, b)); s.rect(a, t, b, q, body, 9); s.rect(a + 8, t + 8, b - 8, t + 52, BLACK, 4); s.text((a + b) / 2, t + 31, 'GRUS SERIEN', SB, 36, WHITE, track=5); m = (a + b) / 2; h = q - t - 60; s.text(m + (b - a) * .215, t + 56 + h / 2 - 2, number, XB, h * .92, ink, stretch=.92 if len(number) > 1 else 1.); s.text(m - (b - a) * .245, t + 56 + h * .30, 'GRUS', XB, h * .27, head); s.text(m - (b - a) * .245, t + 56 + h * .60, 'KORPILA', SB, h * .20, ink); s.rect(a + 20, t + 58 + h * .80, m - (b - a) * .02, t + 58 + h * .84, head)
    def plates(s, uv, t):
        u, v, w, h = uv; s.rect(u * W, (1 - v - h) * W, (u + w) * W, (1 - v) * W, WHITE, 0); s.text((u + w / 2) * W, (1 - v - h / 2) * W + 1, t, SB, h * W * .86, BLACK, stretch=w / h / 4.4 * 1.05)
    def dial(s, at, lo_, hi_, step, minor, name, red, fmt=lambda v: str(int(round(v))), big_=False, face=(9, 9, 10), mark=(236, 236, 230)):
        """Face of an instrument: marks over three quarters of the circle, a red field where it hurts. at: middle and radius in pixels."""
        cx, cy, r = at; k = 4; n = int(r * 2.1 * k); m = n / 2; I = Image.new('RGB', (n, n), face); d = ImageDraw.Draw(I); R = r * k; ang = lambda v: math.radians(225 - 270 * (v - lo_) / (hi_ - lo_)); p = lambda v, q: (m + math.cos(ang(v)) * R * q, m - math.sin(ang(v)) * R * q)
        d.arc((m - R * .90, m - R * .90, m + R * .90, m + R * .90), -math.degrees(ang(red[0])), -math.degrees(ang(red[1])), fill=(200, 24, 22), width=int(R * .08)); q = lo_
        while q <= hi_ + 1e-6: d.line([p(q, .93), p(q, .80)], fill=mark, width=int(R * .012)); q += minor
        q = lo_; f = ImageFont.truetype(F + SB, int(R * (.21 if big_ else .27)))
        while q <= hi_ + 1e-6: d.line([p(q, .93), p(q, .72)], fill=mark, width=int(R * .028)); d.text(p(q, .55), fmt(q), font=f, fill=mark, anchor='mm'); q += step
        d.text((m, m + R * .34), name, font=ImageFont.truetype(F + SB, int(R * (.12 if big_ else .19))), fill=mark, anchor='mm'); I = I.resize((n // k, n // k), Image.LANCZOS); o = (int(cx - n / k / 2), int(cy - n / k / 2)); s.im.paste(I, o); s.vm.paste(Image.new('L', I.size, 255), o)
    def panel(s, k, x0, y0, w, h):
        """Free piece of the atlas at a place called k: its slice and the distance in metres from that place."""
        u, v = s.A.at[k]; a = (slice(int(v * W + y0 * M), int(v * W + (y0 + h) * M)), slice(int(u * W + x0 * M), min(W, int(u * W + (x0 + w) * M)))); gy, gx = np.mgrid[0:a[0].stop - a[0].start, 0:a[1].stop - a[1].start] / M; return a, gx + x0, gy + y0
    # ---- Use and finish ----
    def chips(s, seed, jobs):
        """Stone chips: bare primer, small and few. jobs: (view, number, chance at x, y, z)."""
        s.rgb, s.vin = np.array(s.im), np.array(s.vm); r = np.random.default_rng(seed)
        for kind, n, where in jobs:
            area, (x, y, z) = s.region(kind); h, w = x.shape; k = 0
            for _ in range(400):
                if k >= n: break
                j, i = r.integers(4, h - 4, 4096), r.integers(4, w - 4, 4096); keep = r.random(4096) < where(x[j, i], y[j, i], z[j, i])
                for a, b in list(zip(j[keep], i[keep]))[:n - k]: q = r.choice([1, 1, 1, 2, 2, 3]); c = (118, 116, 112) if r.random() < .6 else (9, 9, 9); t = s.rgb[area][a - q // 2:a - q // 2 + q, b - q // 2:b - q // 2 + q]; t[:] = t * .25 + np.array(c) * .75; k += 1
        s.im = Image.fromarray(s.rgb)
    def near_wheels(s, x, z): S = s.S; return np.exp(-((np.minimum(np.hypot(x - S.WB, z - .34), np.hypot(x + S.WB, z - .34)) - .43) / .03) ** 2)
    def finish(s, atlas, people):
        import crew
        out = s.im.copy(); out.putalpha(Image.fromarray((255 - np.array(s.vm).astype('f') * 191 / 255).round().astype('u1'))); crew.paint(out, atlas, **people); s.out = out; return out
    def save(s, f, quality=78, cap=690):
        while True:
            s.out.save(f, quality=quality, method=6, exact=True); k = os.path.getsize(f) // 1024
            if k <= cap or quality < 50: break
            quality -= 4
        print('livery', k, 'KB, quality', quality)
