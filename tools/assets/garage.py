"""
The car park, all that is not Blender: concrete, stains and the floor as pictures, then the light put together for the game.

    python tools/assets/garage.py        reads .cache/garage (from tools/blender/carpark.py), writes public/assets/garage
"""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

C, OUT, TEX = '.cache/garage/', 'public/assets/garage/', '.cache/src/tex/'
GROUPS = (('tube', 'flick', 'city'), ('neon', 'under', 'warm'))   # three groups of lamps share one map
load = lambda n: np.load(C + n + '.npy').astype('f4')
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


# ---- What is drawn before the light: tiles, stains, floor ----
def coded(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)


def skyline(sizes, side):
    """Places for rectangles (w, h) in a picture `side` wide, tallest first, each as low as it goes. Returns the places and the height used."""
    sky = [(0, 0, side)]; at = [None] * len(sizes); top = 0   # x, height so far, width
    for n in sorted(range(len(sizes)), key=lambda n: (-sizes[n][1], -sizes[n][0])):
        w, h = sizes[n]; best = None
        for i in range(len(sky)):
            x, y, k, wide = sky[i][0], 0, i, 0
            if x + w > side: break
            while wide < w: y = max(y, sky[k][1]); wide += sky[k][2]; k += 1
            if best is None or y < best[1]: best = (x, y)
        x, y = at[n] = best; top = max(top, y + h); new = []
        for a, b, c in sky: new += [(p, b, r - p) for p, r in ((a, min(a + c, x)), (max(a, x + w), a + c)) if r > p]
        sky = sorted(new + [(x, y + h, w)])
    return at, top


LAT = {}
def noise(P, size, seed, octaves=3):
    """Smooth noise in space, -1 to 1. P: points in metres, size: metres per cell, one number or one per axis."""
    if seed not in LAT: LAT[seed] = np.random.default_rng(seed).uniform(-1, 1, (48, 48, 48)).astype('f4')
    out = tot = 0; a = 1.0; q = np.asarray(P, 'f4') / np.asarray(size, 'f4')
    for o in range(octaves): c = q * 2 ** o + 17.3 * o; c = np.floor(c) + step(0, 1, c - np.floor(c)); out = out + a * map_coordinates(LAT[seed], np.moveaxis(c, -1, 0), order=1, mode='grid-wrap'); tot += a; a *= .55
    return out / tot * 1.7


def tiles(n=2048):
    """Three kinds of concrete as brightness only, one per channel: walls, slab, floor. Even on average, 0.5 is their mean."""
    out = []
    for name, keep in (('concrete_layers_02', .55), ('concrete', .8), ('concrete_floor_worn_001', .8)):
        x = np.asarray(Image.open(glob.glob(TEX + name + '/Diffuse.*')[0]).convert('RGB').resize((n, n), Image.LANCZOS), 'f4') / 255; x = (np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)).mean(2); low = gaussian_filter(x, n / 9, mode='wrap'); x = x / (low * (1 - keep) + low.mean() * keep); x = 1 + (x / x.mean() - 1) * (1.0 if name != 'concrete_floor_worn_001' else 1.5); out.append(x / x.mean() * .5)
    Image.fromarray((coded(np.stack(out, 2)) * 255 + .5).astype('u1')).save(C + 'tiles.png')


def stains(hall, side, height, ppm):
    """What thirty years did to the concrete, for every rectangle of the room. Neutral is 0.5."""
    S = np.full((height, side, 3), .5, 'f4'); top = 2.93
    for q in hall.q:
        w, h = q['w'], q['h']; fa, fb = np.meshgrid((np.arange(w) + 0) / max(1, w - 1), (np.arange(h) + 0) / max(1, h - 1)); fa, fb = (fb, fa) if q['flip'] else (fa, fb); P = (q['o'] + fa[..., None] * q['lu'] * q['u'] + fb[..., None] * q['lv'] * q['v']).astype('f4'); y = P[..., 1]; along = P[..., 0] + P[..., 2]; F = np.stack([along, y * 0, along * 0], -1); n = lambda size, seed, o=3: noise(P, size, seed, o); c = np.ones(P.shape, 'f4'); t = 1 + .20 * n(2.1, 1) + .10 * n(.42, 2) + .05 * n(.09, 3, 2)
        # Damp that came and went: darker patches with a tide line
        d = n(1.7, 4, 4); t *= 1 - .20 * step(.26, .34, d); t *= 1 - .30 * np.exp(-((d - .27) / .018) ** 2); brown = step(.1, .6, n(1.3, 5)) * .5
        if q['layer'] == 0:
            F = np.stack([along, y * .05, y * 0], -1); run = noise(F, .13, 6, 3); fade = np.exp(-(top - y) / .9); t *= 1 - .42 * step(.25, .75, run) * fade * step(-.1, .3, noise(F, 1.9, 7, 1)); t *= 1 + .35 * step(.50, .85, noise(F + 31, .09, 6, 2)) * fade * step(.0, .4, noise(F + 9, 1.6, 7, 1)); t *= .48 + .52 * step(-.02, .34, y + .10 * n(.22, 8)); brown = brown + .5 * step(.4, 0, y)
            # Water that has run down for years: beside the door, below the leaking pipe, next to the ramp
            for x0, z0, ww in ((-8.70, -7.0, .34), (-11.3, -5.85, .42), (-1.2, -8.35, .38), (-11.3, 7.6, .20), (11.3, 1.9, .22)):
                if abs(q['o'][0] - x0) > .02 and abs(q['u'][2]) > .5 or abs(q['o'][2] - z0) > .02 and abs(q['u'][0]) > .5 or q['lu'] < 2: continue
                e = np.abs((P[..., 0] - x0) if abs(q['u'][0]) > .5 else (P[..., 2] - z0)); e = e + .10 * noise(np.stack([y * .7, along * 2, y * 0], -1), .35, 9, 3); wide = ww * (.55 + .45 * step(2.8, .2, y)); wet = step(wide, wide * .55, e); t *= 1 - .66 * wet; t *= 1 + 1.0 * np.exp(-((e - wide * .98) / .030) ** 2) * (.4 + .6 * step(-.2, .5, n(.10, 10))); c *= 1 - wet[..., None] * np.array([.10, .0, .16], 'f4')
        elif q['layer'] == 1:
            t *= 1 - .22 * step(.0, .7, n((.35, 1, 5), 11, 2)); L = np.minimum(np.abs(P[..., 2] - 6.9), np.abs(P[..., 2] + 7.05)); L = L + .05 * n(.3, 12); t *= 1 - .45 * step(.50, .05, L); t *= 1 + 1.1 * np.exp(-(L / .035) ** 2) * step(-.3, .4, n(.5, 13)); chip = n(.16, 14, 4); t *= 1 + .5 * step(.62, .66, chip) * (q['lv'] < 1 or q['lu'] < 1)
        else:
            m = np.minimum(np.abs(P[..., 0] - .2), np.abs(P[..., 0] - 3.2)); t *= 1 - .35 * step(.55, .1, m + .1 * n(.4, 15)); t *= 1 - .25 * (np.abs((P[..., 2] * 4) % 1 - .5) < .12)
        c *= np.clip(t, .12, 2.0)[..., None]; c *= 1 - (np.clip(brown, 0, 1) * .5)[..., None] * np.array([.0, .10, .24], 'f4'); x, yy = q['at']; b = np.pad(c, ((1, 1), (1, 1), (0, 0)), 'edge'); S[yy - 1:yy + h + 1, x - 1:x + w + 1] = b * .5
    Image.fromarray((coded(np.flipud(S)) * 255 + .5).astype('u1')).save(C + 'stains.png')


DIGIT = {'1': [((.2, .8), (.5, 1), (.5, 0))], '7': [((0, 1), (1, 1), (.35, 0))], '3': [((0, 1), (1, 1), (1, .5), (.25, .5)), ((1, .5), (1, 0), (0, 0))], '0': [((0, 0), (0, 1), (1, 1), (1, 0), (0, 0))], '6': [((1, 1), (0, 1), (0, 0), (1, 0), (1, .5), (0, .5))]}
def floor(x0, x1, z0, z1, cx, cz, rx, rz, pillars, ps, k=64):
    """Seen from above, k points per metre: red the painted lines (0.5 is their edge), green how wet, blue the dirt."""
    w, h = round((x1 - x0) * k), round((z1 - z0) * k); X, Z = np.meshgrid(x0 + (np.arange(w) + .5) / k, z1 - (np.arange(h) + .5) / k); P = np.stack([X, X * 0, Z], -1).astype('f4'); n = lambda size, seed, o=3: noise(P, size, seed, o); im = Image.new('L', (w * 2, h * 2)); d = ImageDraw.Draw(im); at = lambda x, z: ((x - x0) * k * 2, (z1 - z) * k * 2); line = lambda pts, wide: d.line([at(*p) for p in pts], fill=255, width=round(wide * k * 2), joint='curve')
    bays = [9.9 - 2.333 * i for i in range(8)]
    for i, z in enumerate(bays):
        if z > cz + .3: line([(-6.0, z), (-11.0, z)], .10)
        if z > -9.5: line([(6.0, z), (11.0, z)], .10)
    # Numbers in the mouths of the bays, read when driving in, and an arrow in the way
    for i, t in enumerate(('6', '30', '17', '6', '30', '17')):
        for s in (-1, 1):
            a, b = 6.55 * s, bays[i] - 1.166; q, r = .42, .62; m = len(t)
            for j, ch in enumerate(t): [line([(a + s * v * r, b + s * ((j - (m - 1) / 2) * (q + .16) + (u - .5) * q)) for u, v in p], .075) for p in DIGIT[ch]]
    a, b = -2.9, 5.9; line([(a, b + 1.5), (a, b - .5)], .16); d.polygon([at(a - .42, b - .4), at(a + .42, b - .4), at(a, b - 1.55)], fill=255)
    m = np.asarray(im.resize((w, h), Image.BOX), 'f4') / 255; hard = m > .5; e = (distance_transform_edt(hard) - distance_transform_edt(~hard)) / k; paint = np.clip(.5 + e / .12 + .16 * np.minimum(n(.55, 21, 4) + .15, 0) + .10 * np.minimum(n(.10, 22, 3), 0), 0, 1)
    # Water: where the floor is low, along the drain, below the leaks, and where cars carried it in from the ramp
    wall = np.minimum.reduce([X - x0, x1 - X, z1 - Z, np.where(X < cx, Z - cz, 99)]); low = .385 + .20 * n(2.6, 23, 4) + .05 * n(.45, 24, 3); spot = lambda x, z, rx, rz, v: v * np.exp(-(((X - x) / rx) ** 2 + ((Z - z) / rz) ** 2)); low += spot(2.6, -3.6, 1.7, 2.6, .30) + spot(-2.9, 2.4, 1.3, 2.0, .24) + spot(1.2, -10.0, 3.2, 2.4, .26) + spot(2.6, 3.6, 1.3, 1.1, .20) + spot(-8.8, -6.3, 1.6, .8, .30) + spot(-10.6, -5.6, .9, 1.4, .3) + spot(0, 4.35, 9, .5, .10) + spot(-4.6, -4.8, 2.2, 1.1, .20) + spot(0, .0, 1.0, 2.0, -.16) + spot(-3.4, 8.0, 1.6, 1.0, .2) + spot(5.4, 0, .8, 2.6, .14) + spot(.9, 5.7, 2.3, .8, .24) + spot(3.0, .8, 1.0, 1.9, .24) + spot(-1.9, -1.6, .8, 1.5, .16) + spot(-5.0, 1.2, 1.0, 1.5, .16); wet = np.clip(low, 0, 1)
    dirt = 1 + .22 * n(2.3, 25, 4) + .12 * n(.30, 26); big = n(1.5, 35, 4); dirt *= 1 - .22 * step(.20, .26, big); dirt *= 1 - .25 * np.exp(-((big - .20) / .02) ** 2)
    # Where it was broken open and filled again, and the dark rim that a puddle leaves behind
    for a, b, c, e, v in ((-4.9, -3.3, 1.0, 6.4, .74), (1.5, 3.9, -7.0, -5.9, 1.22), (3.0, 4.6, 5.2, 10.5, .80), (-1.2, 1.2, 7.4, 8.6, 1.20)): q = np.maximum(np.abs(X - (a + b) / 2) - (b - a) / 2, np.abs(Z - (c + e) / 2) - (e - c) / 2) + .012 * n(.12, 36, 2); dirt *= np.where(q < 0, v, 1); dirt *= 1 - .5 * step(.018, .004, np.abs(q))
    dirt *= 1 - .30 * np.exp(-((wet - .385) / .012) ** 2); dirt *= .55 + .45 * step(0, .55, wall + .16 * n(.4, 27))
    for px, pz in pillars: q = np.maximum(np.abs(X - px), np.abs(Z - pz)) - ps / 2; dirt *= .62 + .38 * step(0, .30, q + .08 * n(.2, 28))
    r = np.random.default_rng(3)
    for s in (-1, 1):
        for z in bays[:7]:
            for _ in range(3): x, zz, a = s * r.uniform(7.6, 9.6), z - 1.17 + r.uniform(-.35, .35), r.uniform(.10, .38); q = np.hypot(X - x, Z - zz) + .22 * a * n(.16, 29, 3); dirt *= 1 - .55 * step(a, a * .55, q)
    for sx, a, c in ((-.77, 0, 0), (.77, 0, 0), (-.9, .035, .3), (.62, .035, .3), (1.6, -.05, -.4), (3.1, -.05, -.4)): q = np.abs(X - sx - a * (Z - 2) - .06 * np.sin(Z * .55 + c * 9)); dirt *= 1 - .34 * step(.12, .07, q) * step(-.5, .5, n((.05, 1, .9), 30, 2) + .2)
    for x, z, rad, t0, t1 in ((-2.2, 7.6, 3.4, -.9, .9), (-2.2, 7.6, 4.9, -.9, .9), (5.2, -8.6, 3.6, 1.7, 3.6), (5.2, -8.6, 5.1, 1.7, 3.6)): a = np.arctan2(X - x, -(Z - z)); q = np.abs(np.hypot(X - x, Z - z) - rad - .12 * a); dirt *= 1 - .42 * step(.105, .06, q) * step(t0, t0 + .5, a) * step(t1, t1 - .5, a) * step(-.7, .2, n(.8, 37, 3))   # somebody turned in a hurry
    for z in (6.9, -.02 - 7.03): dirt *= 1 - .78 * step(.016, .006, np.abs(Z - z) + .003 * n(.05, 31, 1)); dirt *= 1 - .18 * step(.12, .0, np.abs(Z - z))
    dirt *= 1 - .75 * step(.010, .003, np.abs(X - 5.55)); crack = np.abs(n(2.4, 32, 5)); dirt *= 1 - .55 * step(.012, .003, crack) * step(.1, .5, n(3.0, 33, 1)); dirt *= 1 - .4 * step(.35, .12, np.abs(Z - 4.35) + .06 * n(.3, 34))
    Image.fromarray((np.clip(np.stack([paint, wet, dirt * .5], 2), 0, 1) * 255 + .5).astype('u1')).save(C + 'floor.png'); print('floor map', w, h)


# ---- Light ----
def edges(x, rects):
    """Carry the light of each rectangle of the room one point over its edge, so that nothing of a neighbour shows."""
    y = x.copy()
    for a, b, w, h in rects: y[b - 1:b + h + 1, a - 1:a + w + 1] = np.pad(x[b:b + h, a:a + w], 1, 'edge')
    return y


def save(name, parts, quality=95, top=99.9):
    """Up to three groups of lamps in one picture, each divided by its own brightest value and stored as for a screen, so 8 bits are enough for the dark corners."""
    s = [max(1e-4, float(np.percentile(p[p > 1e-6], top)) if (p > 1e-6).any() else 1) for p in parts]; y = coded(np.stack([p / q for p, q in zip(parts, s)], 2)); im = Image.fromarray((np.flipud(y) * 255 + .5).astype('u1')); im.save(OUT + name + '.webp', quality=quality, method=6, use_sharp_yuv=True); print(name, im.size, 'scale', [round(q, 3) for q in s], os.path.getsize(OUT + name + '.webp') // 1024, 'KB'); return [round(q, 5) for q in s]


def rgbe(x):
    m = x.max(2); f, e = np.frexp(np.maximum(m, 1e-32)); k = np.where(m > 1e-32, f * 256 / np.maximum(m, 1e-32), 0); return np.concatenate([np.clip(x * k[..., None], 0, 255), np.where(m > 1e-32, e + 128, 0)[..., None]], 2).astype('u1')


def hdr(name, x):
    h, w = x.shape[:2]; d = rgbe(x); b = bytearray(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n' + f'-Y {h} +X {w}\n'.encode())
    for row in d:
        b += bytes((2, 2, w >> 8, w & 255))
        for ch in range(4):
            v = row[:, ch]; i = 0
            while i < w:
                n = 1
                while i + n < w and n < 127 and v[i + n] == v[i]: n += 1
                if n > 3: b += bytes((128 + n, v[i])); i += n; continue
                j = i
                while j < w and j - i < 128 and not (j + 3 < w and v[j] == v[j + 1] == v[j + 2] == v[j + 3]): j += 1
                b += bytes((j - i,)) + v[i:j].tobytes(); i = j
    open(OUT + name, 'wb').write(b); print(name, (w, h), len(b) // 1024, 'KB')


def exr(file, w=1024, h=512):
    """Brightness of a picture with its full range. Asked for with its fourth channel, or ffmpeg cuts off at 1."""
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'gbrapf32le', '-'], capture_output=True, check=True).stdout, '<f4').reshape(4, h, w)[:3].mean(0)


class Binary:
    """Every kind of number in a row of its own, as the graphics card wants it."""
    def __init__(s): s.b = b''
    def add(s, x): s.b += b'\0' * (-len(s.b) % 4); at = len(s.b); s.b += np.ascontiguousarray(x).tobytes(); return at


def together(geo, scale):
    raw = open(C + 'model.bin', 'rb').read(); B = Binary(); info = {}; four = lambda x, w=0: np.concatenate([x, np.full((len(x), 1), w)], 1).astype('u1')
    def part(n): d = geo[n]; k = d['width']; u = np.frombuffer(raw, '<u2', d['vertices'] * k, d['at']).reshape(-1, k); at = d['at'] + (d['vertices'] * k * 2 + 3) // 4 * 4; return u, np.frombuffer(raw, '<u4', d['triangles'] * 3, at)
    def put(n, d, index, **cols): info[n] = dict(vertices=len(cols['position']), triangles=len(index) // 3, min=d['min'], max=d['max'], index=B.add(index.astype('<u4')), **({'top': d['top']} if 'top' in d else {}), **{'with': {k: [B.add(v), v.shape[1], v.itemsize] for k, v in cols.items()}})
    u, t = part('hall'); put('hall', geo['hall'], t, position=u[:, :4], uv=u[:, 4:6], art=u[:, 6:8], kind=four(np.concatenate([u[:, 8:10], u[:, :1] * 0], 1))); u, t = part('props'); put('props', geo['props'], t, position=u[:, :4], uv=u[:, 4:6])
    u, t = part('dense'); at = u[:, 4].astype('i8') + u[:, 5].astype('i8') * 65536; light = []
    for gs, k in zip(GROUPS, 'ab'): x = [load('dense_' + g)[at] for g in gs]; s = [max(1e-4, float(np.percentile(q, 99.7))) for q in x]; scale['dense_' + k] = [round(q, 5) for q in s]; light.append(four(np.sqrt(np.clip(np.stack(x, 1) / s, 0, 1)) * 255 + .5))
    put('dense', geo['dense'], t, position=u[:, :4], tone=four(u[:, 6:9]), a=light[0], b=light[1])
    put('floor', geo['ground'], np.array([0, 1, 2, 0, 2, 3]), position=np.array([[0, 0, 0, 0], [65535, 0, 0, 0], [65535, 0, 65535, 0], [0, 0, 65535, 0]], '<u2'), uv=np.array([[0, 0], [65535, 0], [65535, 65535], [0, 65535]], '<u2'))
    # All glass in one: the group in the fourth byte
    P, G, T, tops, n = [], [], [], [], 0
    for i, g in enumerate(sum(GROUPS, ())):
        d = geo['glow_' + g]; tops.append(d['top'])
        if g == 'under': continue
        u, t = part('glow_' + g); lo, hi = np.array(d['min']), np.array(d['max']); P.append(lo + u[:, :3] / 65535 * (hi - lo)); G.append(four(u[:, 4:7], i)); T.append(t + n); n += len(u)
    P = np.concatenate(P); lo, hi = P.min(0), P.max(0); q = np.zeros((len(P), 4), '<u2'); q[:, :3] = np.round((P - lo) / (hi - lo) * 65535); put('glow', dict(min=lo.round(5).tolist(), max=hi.round(5).tolist(), top=tops), np.concatenate(T), position=q, glow=np.concatenate(G)); open(OUT + 'garage.bin', 'wb').write(B.b); return info


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); scale = {}; geo = json.load(open(C + 'geometry.json')); web = lambda im, n, q: (im.save(OUT + n + '.webp', quality=q, method=6), print(n, im.size, os.path.getsize(OUT + n + '.webp') // 1024, 'KB'))
    for f in os.listdir(OUT): os.remove(OUT + f)
    web(Image.open(C + 'tiles.png'), 'tiles', 90); st = Image.open(C + 'stains.png'); web(st.resize((st.width * 3 // 4, st.height * 3 // 4), Image.LANCZOS), 'stains', 90); web(Image.open(C + 'art.png'), 'art', 90); web(Image.open(C + 'floor.png'), 'ground', 92)
    T = TEX + 'concrete_floor_worn_001/'; n = np.asarray(Image.open(T + 'nor_gl.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)); a = np.asarray(Image.open(T + 'arm.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)); web(Image.fromarray(np.stack([n[..., 0], n[..., 1], a[..., 1]], 2)), 'bump', 88)
    x = load('color_props'); m = float(np.percentile(x.max(2), 99.9)); scale['props_c'] = [round(m, 5)]; web(Image.fromarray((np.flipud(coded(x / m)) * 255 + .5).astype('u1')), 'props_c', 90)
    for gs, k in zip(GROUPS, 'ab'):
        scale['hall_' + k] = save('hall_' + k, [edges(load('hall_' + g), geo['rects']) for g in gs]); scale['props_' + k] = save('props_' + k, [load('props_' + g) for g in gs]); scale['floor_' + k] = save('floor_' + k, [load('floor_' + g) for g in gs])
    lines = json.load(open(C + 'lines.json')); names = sum(GROUPS, ()); info = together(geo, scale)
    # Blender's panorama looks to the back wall in the middle, three.js expects the car's left there. Red: tubes and town, green: neon, blue: sodium
    hdr('sky.hdr', np.roll(np.stack([sum(exr(C + 'sky_' + g + '.exr') for g in gs) for gs in (('tube', 'flick', 'city'), ('neon', 'under'), ('warm',))], 2), -256, axis=1))
    json.dump(dict(scale=scale, lines=[[names.index(g), round(p, 3), w, *[round(v, 3) for v in (*a, *b)]] for g, a, b, w, p in lines], **info), open(OUT + 'garage.json', 'w'), separators=(',', ':')); print('total', sum(os.path.getsize(OUT + f) for f in os.listdir(OUT)) // 1024, 'KB; graphics memory', round(sum((lambda s: s[0] * s[1] * 4)(Image.open(OUT + f).size) for f in os.listdir(OUT) if f.endswith('.webp')) / 1e6, 1), 'MB before smaller copies')
