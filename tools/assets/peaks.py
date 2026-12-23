"""
The mountains on the horizon of the winter stages: a landscape 64 km wide, carved by simulated gullies, seen once all the way round from its
middle. Writes public/assets/sky/peaks.webp.   python tools/assets/peaks.py [preview.png]

Red: sunlight on the slope (shadows included), green: light from the sky, blue: 0 = open sky, above that how much air lies in between.
The sun stands in the middle of the picture, so the game turns the panorama until it fits the sky. Rows run from EL0 to EL1 degrees.
"""
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
N, SIZE = 3072, 64000.0           # cells, metres
W, H, EL0, EL1 = 8192, 288, -2.5, 11.5
SUN_EL, EYE = 21.0, 1050.0
rng = np.random.default_rng(12)
f32 = np.float32


def fbm(freq, octaves, gain=.5, ridged=False):
    """Gradient noise, periodic over the map."""
    out = np.zeros((N, N), f32); amp = 1.0; tot = 0
    for o in range(octaves):
        n = int(freq * 2 ** o); a = rng.random((n, n)) * 2 * np.pi; gx, gy = np.cos(a).astype(f32), np.sin(a).astype(f32)
        t = (np.arange(N) / N * n).astype(f32); i = t.astype(int) % n; j = (i + 1) % n; u = t - np.floor(t); s = u * u * u * (u * (u * 6 - 15) + 10)
        U, V, S, T = u[None, :], u[:, None], s[None, :], s[:, None]
        g = lambda a_, b_, dx, dy: gx[np.ix_(b_, a_)] * dx + gy[np.ix_(b_, a_)] * dy
        v = (g(i, i, U, V) * (1 - S) + g(j, i, U - 1, V) * S) * (1 - T) + (g(i, j, U, V - 1) * (1 - S) + g(j, j, U - 1, V - 1) * S) * T
        out += amp * ((1 - np.abs(v) * 2.2) if ridged else v * 1.5); tot += amp; amp *= gain
    return out / tot


def gullies(h, cell, strength):
    """Rills that run straight down the slope: stripes across the gradient, blended between random centres. After that they branch, because each finer pass follows the slope of the last."""
    gy, gx = np.gradient(gaussian_filter(h, cell * .20), SIZE / N); l = np.hypot(gx, gy) + 1e-6; steep = np.clip(l / .55, 0, 1); sx, sy = (-gy / l).astype(f32), (gx / l).astype(f32)
    n = max(4, round(N / cell)); px, py = rng.random((n, n)).astype(f32), rng.random((n, n)).astype(f32); t = (np.arange(N) / N * n).astype(f32); i = t.astype(int); fr = t - i
    c = np.zeros((N, N), f32); s = np.zeros((N, N), f32); wsum = np.zeros((N, N), f32)
    for b in (-1, 0, 1, 2):
        for a in (-1, 0, 1, 2):
            ix, iy = (i + a - 0) % n, (i + b - 0) % n; dx = fr[None, :] - a - px[np.ix_(iy, ix)] + .5; dy = fr[:, None] - b - py[np.ix_(iy, ix)] + .5
            w = np.clip(1 - (dx * dx + dy * dy) / 2.6, 0, 1) ** 3; ph = (dx * sx + dy * sy) * 2 * np.pi * 1.15; c += w * np.cos(ph); s += w * np.sin(ph); wsum += w
    m = np.hypot(c, s) + 1e-4; return h + (c / m * np.clip(m / (wsum + 1e-4) * 2.2, 0, 1)) * strength * steep


def terrain():
    y, x = np.mgrid[0:N, 0:N].astype(f32) / N - .5; r = np.hypot(x, y) * SIZE
    big = fbm(5, 3); ridge = fbm(9, 5, .46, True); warp = fbm(6, 4)
    h = 500 + 1500 * np.clip(big * .9 + .35, 0, 1.3) + 2300 * np.clip(ridge - .42, 0, 1) ** 1.25 * np.clip(big + .75, .15, 1.4) + 260 * warp
    h *= np.clip((r - 3500) / 6500, 0, 1) ** .8 * .92 + .08   # the valley we stand in
    for cell, st in ((150, 230), (74, 115), (36, 56), (17, 26), (8, 11)): h = gullies(h.astype(f32), cell, st)
    return h + fbm(300, 3) * 12


def main():
    h = terrain(); cell = SIZE / N; gy, gx = np.gradient(h, cell); nz = 1 / np.sqrt(1 + gx * gx + gy * gy); nx, ny = -gx * nz, -gy * nz
    e = np.radians(SUN_EL); sun = (np.cos(e), 0.0, np.sin(e))   # the sun stands towards +x
    lam = np.clip(nx * sun[0] + nz * sun[2], 0, 1); line = np.full(N, -1e9, f32); lit = np.ones((N, N), f32); drop = np.tan(e) * cell
    for i in range(N - 1, -1, -1): line = line - drop; lit[:, i] = np.clip((h[:, i] - line) / 60 + 1, 0, 1); line = np.maximum(line, h[:, i])
    lit = gaussian_filter(lit, .8); ao = np.clip(.62 + (h - gaussian_filter(h, 22)) / 520, .30, 1.0) * (.45 + .55 * nz)
    steep = 1 - nz; n1, n2 = fbm(90, 4), fbm(420, 3); snow = np.clip((h - 900 + 500 * n1) / 700, 0, 1) * np.clip((.40 - steep + .13 * n1 + .13 * n2) / .07, 0, 1); wood = np.clip((1250 - h + 420 * n1) / 160, 0, 1) * np.clip((.50 - steep) / .08, 0, 1)
    alb = .20 + .05 * n2; alb = alb * (1 - wood) + .055 * wood; snow *= 1 - .82 * wood; alb = alb * (1 - snow) + .88 * snow
    # Look round once. Steps grow with the distance; what is highest so far hides what comes behind it
    d = 4200 * (31500 / 4200) ** np.linspace(0, 1, 1500); az = (np.arange(W * 1) + .5) / W * 2 * np.pi - np.pi; X = np.cos(az)[None, :] * d[:, None]; Y = np.sin(az)[None, :] * d[:, None]
    at = lambda m: map_coordinates(m, [(Y / SIZE + .5) * N - .5, (X / SIZE + .5) * N - .5], order=1, mode='nearest').astype(f32)
    Z = at(h); el = np.degrees(np.arctan2(Z - EYE - d[:, None] ** 2 / 1.5e7, d[:, None])); top = np.maximum.accumulate(el, axis=0); SS = 3; rows = EL1 - (np.arange(H * SS) + .5) / (H * SS) * (EL1 - EL0)
    A, L = at((alb * lam * lit).astype(f32)), at((alb * ao).astype(f32)); D = np.broadcast_to((1 - np.exp(-(d - 2500) / 15000))[:, None], Z.shape); out = np.zeros((H * SS, W, 3), f32)
    for c in range(W):
        k = np.searchsorted(top[:, c], rows); ok = k < len(d); q = k[ok]; out[ok, c, 0] = A[q, c]; out[ok, c, 1] = L[q, c]; out[ok, c, 2] = .30 + .70 * D[q, c]; t = int(np.argmax(top[:, c])); out[~ok, c, 0] = A[t, c]; out[~ok, c, 1] = L[t, c]  # above the ridge its own colour goes on, or the edge would turn dark
    img = out.reshape(H, SS, W, 3).mean(1); img[..., :2] = np.sqrt(np.clip(img[..., :2], 0, 1)); im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)); p = ROOT + '/public/assets/sky/peaks.webp'; im.save(p, quality=92, method=6); print('highest', el.max().round(1), 'deg; file', os.path.getsize(p) // 1000, 'kB')
    if len(sys.argv) > 1:
        q = np.asarray(im).astype(f32) / 255; s, a, b = q[..., 0:1] ** 2, q[..., 1:2] ** 2, q[..., 2:3]; haze = np.array([.60, .72, .88]); col = s * np.array([1.6, 1.38, 1.12]) + a * np.array([.42, .56, .82]); f = np.clip((b - .30) / .70, 0, 1); col = col * (1 - f * .85) + haze * f * .85; on = np.clip((b - .08) / .14, 0, 1); sky = np.linspace(0, 1, H)[:, None, None] * (haze - np.array([.22, .42, .75])) + np.array([.22, .42, .75]); col = col * on + sky * (1 - on)
        Image.fromarray((np.clip(col, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).crop((2600, 0, 5600, H)).save(sys.argv[1])


main()
