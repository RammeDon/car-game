"""
Puts the light of the garage together: colour times denoised light for each of the two groups of lamps, and what the car reflects.

    python tools/assets/garage.py        reads .cache/garage (from tools/blender/garage.py), writes public/assets/garage
"""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, median_filter, zoom

C, OUT = '.cache/garage/', 'public/assets/garage/'
load = lambda n: np.load(C + n + '.npy').astype('f4')


def clean(light, sigma):
    """Take the grain out: fireflies by median, the rest by a blur that stops at edges and at the gaps between islands."""
    m = median_filter(light, size=(3, 3, 1)); hot = light > m * 2.2 + .02; x = np.where(hot, m, light); on = (x.sum(2) > 1e-6).astype('f4'); lum = np.log(x.mean(2) + .004)
    out, wt = np.zeros_like(x), np.zeros(on.shape, 'f4'); r = int(np.ceil(sigma * 2)); guide = gaussian_filter(lum * on, 1.2) / np.maximum(gaussian_filter(on, 1.2), 1e-3)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            sh = lambda q: np.roll(q, (dy, dx), (0, 1)); w = np.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma)) * np.exp(-((sh(guide) - guide) / .30) ** 2) * sh(on) * on; out += sh(x) * w[..., None]; wt += w
    return np.where(wt[..., None] > 0, out / np.maximum(wt[..., None], 1e-6), x)


def save(name, x, quality=90, top=99.93):
    """Stored as the picture for a screen, divided by one number, so 8 bits are enough from the darkest corner to the lamps."""
    m = x.max(2); s = float(np.percentile(m[m > 1e-5], top));  # what lies right beside a tube may burn out, or the dark corners would show steps
    y = np.clip(x / s, 0, 1); y = np.where(y <= .0031308, y * 12.92, 1.055 * y ** (1 / 2.4) - .055); im = Image.fromarray((np.flipud(y) * 255 + .5).astype('u1')); im.save(OUT + name + '.webp', quality=quality, method=6); print(name, im.size, 'scale', round(s, 3), os.path.getsize(OUT + name + '.webp') // 1024, 'KB'); return s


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


def exr(n):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', C + n + '.exr', '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout; g, bl, r = np.frombuffer(b, '<f4').reshape(3, 512, 1024); return np.stack([r, g, bl], 2)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); scale = {}; geo = json.load(open(C + 'geometry.json'))
    for f in os.listdir(OUT):
        if f.endswith('.webp'): os.remove(OUT + f)
    for n in ('hall', 'props'):
        scale['color_' + n] = save('color_' + n, load('color_' + n), 88)
        for g in ('cold', 'warm'): scale[f'{n}_{g}'] = save(f'{n}_{g}', clean(load(f'{n}_{g}'), 1.8), 94, 98.8)
    for g in ('cold', 'warm'): scale['floor_' + g] = save('floor_' + g, clean(load('floor_' + g), 2.6), 92)
    # The light of the dense things follows their points in the binary file: square roots in 8 bits
    b = open(OUT + 'garage.bin', 'rb').read()[:geo['total']]; d = geo['dense']; o = d['at'] + (d['vertices'] * 6 + 3) // 4 * 4; which = np.frombuffer(b, '<u2', d['vertices'] * 2, o).reshape(-1, 2).astype('i4'); which = which[:, 0] + which[:, 1] * 65536
    for g in ('cold', 'warm'): x = load('dense_' + g); m = float(np.percentile(x.max(1), 99.8)); scale['dense_' + g] = m; q = np.zeros((len(which), 4), 'u1'); q[:, :3] = np.sqrt(np.clip(x[which] / m, 0, 1)) * 255 + .5; geo['dense'][g] = len(b); b += q.tobytes()
    open(OUT + 'garage.bin', 'wb').write(b)
    T = '.cache/src/tex/garage_floor/'; c = Image.open(T + 'Diffuse.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS); c.save(OUT + 'concrete.webp', quality=88, method=6); n = np.asarray(Image.open(T + 'nor_gl.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)); a = np.asarray(Image.open(T + 'arm.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)); Image.fromarray(np.stack([n[..., 0], n[..., 1], a[..., 1]], 2)).save(OUT + 'concrete_n.webp', quality=88, method=6)
    # Blender's panorama looks to the back wall in the middle, three.js expects the car's left there
    s = np.roll(exr('sky_cold') + exr('sky_warm'), -256, axis=1); hdr('sky.hdr', s)
    json.dump(dict(scale={k: round(v, 5) for k, v in scale.items()}, **geo), open(OUT + 'garage.json', 'w')); print('total', sum(os.path.getsize(OUT + f) for f in os.listdir(OUT)) // 1024, 'KB')
