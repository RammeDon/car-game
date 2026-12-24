"""
Ground layers of the winter mountain, the Japanese pass and the Greek hills, and the skies, from Poly Haven sources (CC0) into public/assets.

    python tools/assets/alps_ground.py [ground] [touge] [hellas] [sky] [newsky]

Same format as pack.py: <layer>.webp colour, _n.webp normal x, y and roughness, _h.webp height, occlusion, height.
"""
import glob, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
S, O = '.cache/src/', 'public/assets/'
os.makedirs(O + 'ground/alps', exist_ok=True)
def img(src, name): return Image.open(next(iter(glob.glob(f'{S}tex/{src}/{name}.*'))))
def lin(c): c = c / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055) * 255
def even(c, keep=.35):
    """Takes out large bright and dark areas, or the repeats would show from afar."""
    out = np.empty_like(c)
    for k in range(3): small = c[..., k].reshape(256, 8, 256, 8).mean((1, 3)); b = zoom(gaussian_filter(small, 13, mode='wrap'), 8, order=1, mode='grid-wrap', grid_mode=True); out[..., k] = c[..., k] * (b.mean() / np.maximum(b, 1e-4)) ** (1 - keep)
    return out
def layer(name, src, tone, mean, grey=0.0, bump=1.0, rough=(0, 1), keep=.35):
    """`tone`: colour of an average place in linear light, `mean`: its brightness, `grey`: how much of the source's own hue goes."""
    size = (2048, 2048); d = lin(np.asarray(img(src, 'Diffuse').convert('RGB').resize(size, Image.LANCZOS)).astype('f')); n = np.asarray(img(src, 'nor_gl').convert('RGB').resize(size, Image.LANCZOS)).astype('f') / 255; a = np.asarray(img(src, 'arm').convert('RGB').resize(size, Image.LANCZOS)).astype('f') / 255
    h = np.asarray(img(src, 'Displacement').convert('I;16') if img(src, 'Displacement').mode.startswith('I') else img(src, 'Displacement').convert('L')).astype('f'); lo, hi = np.percentile(h, [.5, 99.5]); h = np.asarray(Image.fromarray(np.clip((h - lo) / (hi - lo + 1e-6), 0, 1).astype('f')).resize(size, Image.BICUBIC))
    d = even(d, keep); y = d @ np.array([.2126, .7152, .0722]); d = d * (1 - grey) + y[..., None] * grey; d = d / d.reshape(-1, 3).mean(0) * np.array(tone) * mean / (np.array(tone) @ np.array([.2126, .7152, .0722])) if tone else d * mean / y.mean()
    n[..., :2] = (n[..., :2] - .5) * bump + .5; r = rough[0] + (rough[1] - rough[0]) * a[..., 1]; u8 = lambda x: np.uint8(np.clip(x, 0, 1) * 255 + .5); p = O + 'ground/' + (name if '/' in name else f'alps/{name}'); os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray(np.uint8(srgb(d) + .5)).save(p + '.webp', quality=88, method=4); Image.fromarray(np.stack([u8(n[..., 0]), u8(n[..., 1]), u8(r)], -1)).save(p + '_n.webp', quality=90, method=4); Image.fromarray(np.stack([u8(h), u8(a[..., 0]), u8(h)], -1)).save(p + '_h.webp', quality=88, method=4)
    print(name, [os.path.getsize(p + e + '.webp') // 1024 for e in ('', '_n', '_h')], 'kB')
def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); q = b[i:j].split(); h, w = int(q[1]), int(q[3]); a = np.frombuffer(b, np.uint8, offset=j + 1); o = np.empty((h, w, 4), np.uint8); k = 0
    for y in range(h):
        k += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(a[k]); k += 1
                if n > 128: n -= 128; o[y, x:x + n, c] = a[k]; k += 1
                else: o[y, x:x + n, c] = a[k:k + n]; k += n
                x += n
    return np.where(o[..., 3:] > 0, (o[..., :3].astype('f') + .5) * np.exp2(o[..., 3:].astype('f') - 136), 0)
def write_hdr(p, a):
    h, w = a.shape[:2]; m = a.max(-1); e = np.where(m > 1e-32, np.floor(np.log2(np.maximum(m, 1e-32))) + 1, 0); f = np.where(m > 1e-32, np.exp2(8 - e), 0); q = np.dstack([np.clip(a * f[..., None], 0, 255), np.where(m > 1e-32, e + 128, 0)]).astype(np.uint8); out = bytearray(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % (h, w))
    for y in range(h):
        out += bytes([2, 2, w >> 8, w & 255])
        for c in range(4):
            r = q[y, :, c]; x = 0; cut = np.flatnonzero(np.diff(r)) + 1; ends = np.r_[cut, w]; starts = np.r_[0, cut]; raw = bytearray()
            def flush():
                for t in range(0, len(raw), 128): out.append(len(raw[t:t + 128])); out.extend(raw[t:t + 128])
                raw.clear()
            for s, t in zip(starts, ends):
                n = t - s
                if n >= 4:
                    flush()
                    while n > 0: m2 = min(n, 127); out.append(128 + m2); out.append(r[s]); n -= m2
                else: raw.extend(r[s:t].tobytes())
            flush()
    open(p, 'wb').write(out); print(p, len(out) // 1024, 'kB')
what = sys.argv[1:] or ['ground', 'sky']
if 'ground' in what:
    layer('asphalt', 'asphalt_02', (.150, .148, .145), .148, .75, 1.0, (.10, 1.0)); layer('snow', 'snow_02', (.80, .84, .90), .80, 1, .9, (.55, .95), .2); layer('rock', 'rock_face_03', (.245, .232, .215), .235, .62, 1.0, (.2, 1), .5)
    layer('ice', 'snow_floor', (.40, .455, .50), .44, .8, .35, (.02, .30)); layer('alpgrass', 'withered_grass', (.235, .190, .115), .185, .35, 1.0, (.2, 1)); layer('scree', 'gravel_floor_02', (.255, .245, .230), .245, .7, 1.0, (.2, 1))
if 'touge' in what:
    layer('touge/asphalt', 'asphalt_04', (.142, .140, .137), .140, .85, 1.3, (.25, 1.0), .25); layer('touge/concrete', 'concrete_wall_007', (.345, .330, .300), .325, .45, .8, (.3, 1), .5); layer('touge/rock', 'mossy_rock', (.180, .185, .150), .175, .25, 1.0, (.2, 1), .45)
    layer('touge/leaves', 'forest_leaves_03', (.105, .088, .058), .088, .30, 1.0, (.3, 1), .3); layer('touge/green', 'leafy_grass', (.088, .125, .038), .108, .15, 1.0, (.2, 1), .35); layer('touge/moss', 'brown_mud_leaves_01', (.082, .092, .040), .084, .10, 1.0, (.2, 1), .45)
if 'hellas' in what:
    layer('hellas/packed', 'dry_ground_rocks', (.430, .330, .215), .335, .35, 1.0, (.3, 1), .30); layer('hellas/loose', 'gravelly_sand', (.400, .312, .210), .315, .35, 1.2, (.3, 1), .30); layer('hellas/stones', 'rocky_trail', (.420, .365, .285), .365, .45, 1.1, (.2, 1), .35)
    layer('hellas/rock', 'marble_cliff_01', (.470, .425, .355), .420, .55, 1.0, (.3, 1), .5); layer('hellas/earth', 'rocks_ground_08', (.330, .255, .170), .255, .30, 1.1, (.2, 1), .40); layer('hellas/grass', 'withered_grass', (.350, .275, .140), .270, .25, 1.0, (.2, 1), .35)
SKIES = [q for k, l in (('sky', (('givre', 'syferfontein_18d_clear_puresky'), ('neiges', 'snow_field_puresky'), ('night', 'qwantani_night_puresky'))), ('newsky', (('touge', 'table_mountain_1_puresky'), ('hellas', 'kloofendal_48d_partly_cloudy_puresky'), ('midvinter', 'rosendal_park_sunset_puresky')))) if k in what for q in l]
if SKIES:
    for name, src in SKIES:
        a = read_hdr(f'{S}hdri/{src}.hdr'); a = a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, 3).mean((1, 3)); a = a[:, :a.shape[1]]; y = a @ np.array([.2126, .7152, .0722]); i = np.unravel_index(y.argmax(), y.shape); print(name, a.shape, 'sun at elevation %.0f degrees, brightest %.0f, upper half %.3f' % (90 - i[0] / a.shape[0] * 180, y.max(), np.median(y[:a.shape[0] // 2]))); write_hdr(O + f'sky/{name}.hdr', a)
