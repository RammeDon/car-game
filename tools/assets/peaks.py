"""
The mountains on the horizon: a landscape 64 km wide, carved by simulated gullies, seen once all the way round from its middle.
    python tools/assets/peaks.py [preview.png]           the winter Alps, public/assets/sky/peaks.webp
    python tools/assets/peaks.py touge [preview.png]     rows of wooded ridges and one volcano, sky/peaks_touge.webp
    python tools/assets/peaks.py hellas [preview.png]    bare limestone domes with scrub, fields and villages, sky/peaks_hellas.webp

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


def around(name, h, tone, step, hold, air, paint, cover=None, near=2700, steps=2700):
    """The view of the lands without snow. Finer than that of the Alps: every ray looks for the exact place where it meets the ground, and only there `paint` is asked for sunlight and skylight.
    `tone`: the colour the game multiplies the picture by, `range` in src/render/lands.ts. `step`: how coarsely brightness is stored, in 255ths, and `hold`: within how many steps a pixel may take over its neighbour's. `air`: share of haze by distance. `cover`: height of what grows on the ground."""
    SS, SX = 4, 3; d = near * (31500 / near) ** np.linspace(0, 1, steps); rows = EL1 - (np.arange(H * SS) + .5) / (H * SS) * (EL1 - EL0); out = np.zeros((4, H * SS, W * SX), f32); high = -9
    at = lambda m, x, y: map_coordinates(m, [(y / SIZE + .5) * N - .5, (x / SIZE + .5) * N - .5], order=1, mode='nearest').astype(f32)
    for c0 in range(0, W * SX, 2048):
        az = (np.arange(c0, c0 + 2048) + .5) / (W * SX) * 2 * np.pi - np.pi; ca, sa = np.cos(az).astype(f32), np.sin(az).astype(f32); X = ca[None, :] * d[:, None].astype(f32); Y = sa[None, :] * d[:, None].astype(f32)
        Z = at(h, X, Y) + (cover(X, Y) if cover else 0); el = np.degrees(np.arctan2(Z - EYE - d[:, None] ** 2 / 1.5e7, d[:, None])); top = np.maximum.accumulate(el, axis=0); high = max(high, el.max()); D, C, R = [], [], []
        for c in range(2048):
            k = np.searchsorted(top[:, c], rows); r = np.flatnonzero(k < steps); k = k[r]; j = np.maximum(k - 1, 0); t = np.clip((rows[r] - el[j, c]) / np.maximum(el[k, c] - el[j, c], 1e-6), 0, 1); D.append(d[j] + (d[k] - d[j]) * t); C.append(np.full(len(r), c)); R.append(r)
        D, C, R = np.concatenate(D).astype(f32), np.concatenate(C), np.concatenate(R); s, a = paint(at, ca[C] * D, sa[C] * D, D); out[:, R, C + c0] = np.stack([s, a, air(D), np.ones(len(D))])
    m = out.reshape(4, H, SS, W, SX).mean((2, 4)); on = m[3]; s, a, f = m[:3] / np.maximum(on, 1e-6); el = EL1 - (np.arange(H)[:, None] + .5) / H * (EL1 - EL0)
    # The game lets the foot sink into the haze below the horizon: what is in it need not be stored in detail
    k = np.clip((-.45 - el) / .6, 0, 1)
    for q in (s, a): q[:] = q * (1 - k) + gaussian_filter((q * (k > 0)).sum(0) / (k > 0).sum(), 60, mode='wrap') * k
    # Blue as the game reads it: `way` = smoothstep(0.30, 1, blue), of which four fifths are haze
    blue = lambda f: .30 + .70 * (.5 - np.sin(np.arcsin(1 - 2 * np.clip(f / .8, 0, 1)) / 3)); way = lambda b: .8 * (lambda q: q * q * (3 - 2 * q))(np.clip((b - .30) / .70, 0, 1))
    # Along the skyline blue falls to nothing, and on its way there it says "close and clear": pale ridges would get a dark outline. So the haze missing there, and in the sky above, is painted into the skylight, against the darkness of the tone
    dark = (np.dot(tone, (.21, .72, .07)) + min(tone)) / 2; b = blue(f) * on; first = np.argmax(on > .5, axis=0)
    for q in (s, a, f): q[:] = np.where(on > 0, q, np.take_along_axis(q, first[None, :], 0))
    w = np.minimum(way(b), f); keep = (1 - f) / (1 - w); img = np.stack([np.sqrt(np.clip(s * keep, 0, 1)), np.sqrt(np.clip(a * keep + (f - w) / (1 - w) / 1.25 / dark, 0, 1)), np.where(on > 0, b, 0)], -1); own = np.take_along_axis(np.sqrt(a), first[None, :], 0); img[..., 1] = np.where(on > 0, img[..., 1], np.clip(own + (img[..., 1] - own) * 1.5, 0, 1))   # half as much again: the graphics card mixes the last pixel of the ridge with the first of the sky
    # Stored without loss: the lossy kind smears blue over the skyline, a hairline in the sky. To keep the file small a pixel stays as bright as its neighbour if the difference is small; leaves and stones hide it, haze even more
    step = np.stack([step * 1.5 / (1 - f) ** 1.3, step / (1 - f) ** 1.3], -1); img = img * 255; q = np.round(img / 4) * 4; q[..., :2] = np.round(img[..., :2] / step) * step
    for c in range(1, W): q[:, c, :2] = np.where((np.abs(img[:, c, :2] - q[:, c - 1, :2]) <= hold * step[:, c]) & (on[:, c, None] > 0), q[:, c - 1, :2], q[:, c, :2])
    p = f'{ROOT}/public/assets/sky/peaks_{name}.webp'; Image.fromarray(np.clip(np.round(q), 0, 255).astype(np.uint8)).save(p, lossless=True, quality=100, method=6)
    back = np.asarray(Image.open(p).convert('RGB')); land = (on > .5) & (el > -.5) & (f < .5); print(name, 'highest', round(float(high), 1), 'deg; file', os.path.getsize(p) // 1000, 'kB; blue in the open sky at most', back[..., 2][on == 0].max() / 255, '; sunlight', s[land].mean().round(3), 'skylight', a[land].mean().round(3), '; skyline', np.percentile(EL1 - first / H * (EL1 - EL0), [2, 25, 50, 75, 98]).round(1))
    if len(sys.argv) > 2:   # as the game draws it, four parts of the horizon one above the other
        q = back.astype(f32) / 255; haze = np.array([.62, .74, .88]); col = (q[..., :1] ** 2 * np.array([.62, .56, .48]) + q[..., 1:2] ** 2 * haze * 1.25) * tone; col += (haze - col) * np.minimum(way(q[..., 2:]) + np.clip((-.1 - el[..., None]) / 2.25, 0, 1), 1); t = np.clip((q[..., 2:] - .10) / .12, 0, 1); col = haze * (1 - .4 * np.clip(el[..., None] / 11.5, 0, 1)) * (1 - t) + col * t
        Image.fromarray((np.clip(np.concatenate(np.split(col, 4, 1)), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(sys.argv[2])


def relief(h, sun_el):
    """Sunlight on the slopes, cast shadows, and how upright the ground lies."""
    cell = SIZE / N; gy, gx = np.gradient(h, cell); nz = 1 / np.sqrt(1 + gx * gx + gy * gy); e = np.radians(sun_el); lam = np.clip(-gx * nz * np.cos(e) + nz * np.sin(e), 0, 1); line = np.full(N, -1e9, f32); lit = np.ones((N, N), f32); drop = np.tan(e) * cell
    for i in range(N - 1, -1, -1): line = line - drop; lit[:, i] = np.clip((h[:, i] - line) / 40 + 1, 0, 1); line = np.maximum(line, h[:, i])
    return lam.astype(f32), gaussian_filter(lit, .8), nz.astype(f32)


def row(r, dist, el, slope, soft, foot):
    """A ridge all the way round at `dist`, its crest seen `el` degrees above the horizon, rounded over `soft` metres."""
    u = r - dist; return np.maximum(EYE + dist * np.tan(np.radians(el)) + dist * dist / 1.5e7 - slope * (np.sqrt(u * u + soft * soft) - soft), foot)


def blend(a, b, k):
    """The higher of two landscapes, with a soft valley where they meet."""
    q = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * q + k * q * (1 - q)


def tile(m, x, y, cell):
    """Reads a map again and again, with cells of its own size."""
    return map_coordinates(m, [y / cell % N, x / cell % N], order=1, mode='grid-wrap').astype(f32)


def touge():
    """Gunma: row behind row of steep, soft, wooded ridges, each paler than the last, and one old volcano, wooded nearly to its tip."""
    y, x = (np.mgrid[0:N, 0:N].astype(f32) / N - .5) * SIZE; r = np.hypot(x, y); wave, bend, far = fbm(17, 4, .42), fbm(5, 3), fbm(9, 3); floor = EYE - 420; h = np.full((N, N), floor, f32)
    for dist, el, sway in ((5300, .4, 2.0), (8000, 1.25, 2.1), (11500, 1.75, 2.1), (16000, 2.15, 1.9), (21500, 2.5, 1.5), (28000, 2.75, 1.2)): h = blend(h, row(r, dist * (1 + .26 * bend) + 900 * far, el + sway * (1.5 * wave + 1.1 * far), .52, 230, floor), 160)
    a, dist, el = np.radians(104), 9500, 5.6; q = np.hypot(x - np.cos(a) * dist, y - np.sin(a) * dist) * (1 + .10 * wave); top = EYE + dist * np.tan(np.radians(el)); clear = .5 * np.exp(-(q / 3200) ** 2); h = blend(h * (1 - clear) + floor * clear, floor + (top - floor) * np.exp((170 - np.sqrt(q * q + 170 ** 2)) / 1750), 120)
    calm = np.clip(q / 2800, .16, 1)   # nothing has carved the volcano much
    for cell, st in ((120, 220), (62, 125), (31, 62), (16, 26)): g = gullies(h.astype(f32), cell, st); h = h + (g - h) * calm
    h = gaussian_filter(h, 1.0); h = h + (gaussian_filter(h, 9) - h) * np.clip((r - 11000) / 9000, 0, .85); lam, lit, nz = relief(h, 20); hollow = (np.clip((gaussian_filter(h, 16) - h) / 90, -1, 1) * .6 + np.clip((gaussian_filter(h, 5) - h) / 22, -1, 1) * .4).astype(f32)
    ao = np.clip(.78 - .52 * hollow, .22, 1.2) * (.45 + .55 * nz) * (.62 + .62 * lam)   # a low sun has the brightest sky around it
    wood = fbm(100, 4, .65); cedar = np.clip((wood + .06 + .22 * hollow) / .07, 0, 1); bare = np.clip((h - top + 105 + 90 * wood) / 40, 0, 1) * (q < 600)   # plantations of dark cedar with clear edges between the lighter leaves
    crown = fbm(640, 2, .7); crown -= .8 * (np.roll(crown, -1, 1) - np.roll(crown, 1, 1)); crown /= crown.std(); cell = 3.6

    def paint(at, X, Y, D):
        c, m, b = tile(crown, X, Y, cell), at(cedar, X, Y), at(bare, X, Y); c = np.clip(1 + .28 * c * np.clip(7000 / D, .1, 1) ** 1.5, .35, 1.9)   # further out the crowns melt into one another
        alb = ((.118 - .046 * m) * c) * (1 - b) + .24 * b; return alb * (.20 + .80 * at(lam, X, Y)) * at(lit, X, Y), alb * at(ao, X, Y)
    around('touge', h, (.74, .96, .42), 4, .65, lambda D: .70 * (1 - np.exp(-np.maximum(D - 4500, 0) / 10000)), paint, lambda X, Y: 4 * tile(crown, X, Y, cell))


def dots(X, Y, D, dens, size, seed=0, boxes=False):
    """Round spots as seen from here: shrubs and houses stand up, so they are not flattened along the slope as a picture on the ground would be. `dens`: share of the places that are taken, `size`: metres from one to the next."""
    far = (lambda a, b: np.maximum(np.abs(a) * .8, np.abs(b) * 1.3)) if boxes else np.hypot; out = np.zeros(len(X), f32); n = 2 * np.pi * D / size; o = np.floor(np.log2(n) + .5); n = 2 ** o; u = (np.arctan2(Y, X) / 2 / np.pi + .5) * n; v = np.log(D) * n / 2 / np.pi * .42 + o * 77 + seed
    for k in (0, .5):
        j = np.floor(v + k); a = u + DICE[(j % 1024).astype(int), 11 + int(2 * k), 1]; i = np.floor(a); q = np.roll(DICE[(j % 1024).astype(int), ((i % n) % 1024).astype(int), :], int(4 * k), 1); rad = .18 + .26 * q[:, 1] ** 1.5
        out = np.maximum(out, (q[:, 0] < dens) * np.clip((rad - far(a - i - .5 - .5 * (q[:, 2] - .5), v + k - j - .5 - .4 * (q[:, 3] - .5))) / .12, 0, 1))
    return out


DICE = np.random.default_rng(5).random((1024, 1024, 4)).astype(f32)


def hellas():
    """The Argolid: broad domes and long shoulders of pale limestone and dry earth, scrub in the hollows, fields and a few villages at their feet."""
    y, x = (np.mgrid[0:N, 0:N].astype(f32) / N - .5) * SIZE; r = np.hypot(x, y); wave, bend, far = fbm(13, 3, .36), fbm(5, 3), fbm(8, 2); plain = EYE - 230 + np.clip(r - 4500, 0, 14000) * .027 + 60 * far; h = plain; calm = np.ones((N, N), f32)
    for dist, el, sway in ((6600, -.35, 2.7), (10800, 1.6, 2.2), (16500, 2.2, 1.9), (23000, 2.5, 1.4), (29500, 2.6, 1.0)): h = blend(h, row(r, dist * (1 + .28 * bend) + 1500 * far, el + sway * (1.3 * wave + 1.2 * far), .40, 800, EYE - 600), 150)
    for az, dist, el, wide, long in ((-68, 10800, 6.0, 2300, 1.35), (152, 8200, 4.3, 1500, 1.7), (38, 13500, 4.9, 2500, 1.5), (-150, 14500, 4.6, 2900, 1.3)):   # the big ones: flat on top, falling away ever more steeply, then running out in a long apron
        a = np.radians(az); u, v = (x * -np.sin(a) + y * np.cos(a)) / long, x * np.cos(a) + y * np.sin(a) - dist; q = np.hypot(u, v) * (1 + .30 * bend + .16 * wave); top = EYE + dist * np.tan(np.radians(el)) + dist * dist / 1.5e7; h = blend(h, plain + (top - plain) / (1 + (q / wide) ** 3.1), 130); calm = np.minimum(calm, np.clip(q / wide / .7, .1, 1))
    for cell, st in ((150, 110), (66, 66), (30, 30), (13, 11)): h = h + (gullies(h.astype(f32), cell, st) - h) * np.clip(.75 + 1.6 * wave, .2, 1.3) * calm
    h = gaussian_filter(h + 7 * fbm(260, 3), .8); lam, lit, nz = relief(h, 46); hollow = (np.clip((gaussian_filter(h, 18) - h) / 60, -1, 1) * .6 + np.clip((gaussian_filter(h, 6) - h) / 16, -1, 1) * .4).astype(f32); ao = np.clip(.84 - .36 * hollow, .35, 1.15) * (.4 + .6 * nz) * (.80 + .26 * lam)
    n1, n2 = fbm(60, 4, .6), fbm(420, 3, .6); high = np.clip((h - EYE - 150) / 700, 0, 1); flat = np.clip((.17 - np.sqrt(1 / nz ** 2 - 1)) / .05, 0, 1) * np.clip((EYE + 190 - h) / 60, 0, 1); rock = np.clip(.25 + .75 * high - .8 * hollow + 1.5 * n1, 0, 1)
    # `way`: dirt tracks run where this rolling height passes a multiple of 170 m, so they wind along the slopes
    scrub = np.clip(.46 + .62 * hollow + 1.2 * n1 + .5 * n2 - .34 * high + .5 * (.72 - lam), .05, .92) * (1 - .85 * flat); way = h + 700 * wave; gy, gx = np.gradient(way, SIZE / N); steep = np.hypot(gx, gy) + .02; used = np.clip((n1 + .3 * far - .05) / .05, 0, 1) * np.clip((EYE + 420 - h) / 80, 0, 1)
    line = np.linspace(4000, 16000, 1700); homes = []
    for az in (-36, 78, 171):   # villages lie where the slope begins
        a = np.radians(az); el = np.degrees(np.arctan2(map_coordinates(h, [(np.sin(a) * line / SIZE + .5) * N, (np.cos(a) * line / SIZE + .5) * N], order=1) - EYE - line ** 2 / 1.5e7, line)); homes.append((a, line[np.argmax((line > 7600) & (el > .45) & (el >= np.maximum.accumulate(el)))]))

    def paint(at, X, Y, D):
        R, F, T, Hh, N2 = at(rock, X, Y), at(flat, X, Y), at(scrub, X, Y), at(h, X, Y), at(n2, X, Y); az = np.arctan2(Y, X)
        N1, fine = at(n1, X, Y), tile(n1, X, Y, 1.5); ledge = np.clip(DICE[(np.floor((Hh + 90 * N1) / 13) % 1024).astype(int), 3, 0] * 2.4 - 1.2, 0, 1) * np.clip(4 * N2 + .3, 0, 1)   # here and there a layer of limestone comes out as a pale step
        alb = (.285 + .115 * R + .10 * ledge * (.3 + .7 * R) + .13 * np.clip(3.2 * (N2 + .6 * fine) - .75, 0, 1)) * (1 + .55 * fine + .35 * N2)
        turn = np.floor(DICE[(Y // 2600 % 1024).astype(int), (X // 2600 % 1024).astype(int), 0] * 6) * .5; fx, fy = X * np.cos(turn) + Y * np.sin(turn), Y * np.cos(turn) - X * np.sin(turn); fj = np.floor(fy / 190); fi = np.floor(fx / 330 + DICE[(fj % 1024).astype(int), 7, 1]); crop = DICE[(fj % 1024).astype(int), (fi % 1024).astype(int), 2]
        alb = alb * (1 - F) + F * np.array([.46, .40, .34, .27, .20, .13], f32)[(crop * 6).astype(int)]; wide = np.abs((at(way, X, Y) / 170) % 1 - .5) * 170 / at(steep, X, Y); alb = alb + (.50 - alb) * np.clip((9 - wide) / 5, 0, 1) * at(used, X, Y)
        town = sum(np.exp(-((az - a) / .020) ** 2 - ((D - q) / 260) ** 2) for a, q in homes); small = np.maximum(dots(X, Y, D, T, 21), dots(X, Y, D, T * .8, 13, 300)); alb = alb * (1 - .30 * np.clip(T, 0, 1)); alb = alb * (1 - small) + .06 * small; alb = alb + (.13 - alb) * np.clip(2.5 * town, 0, 1)   # low bushes too small to be seen darken the ground between
        house = np.maximum(dots(X, Y, D, np.clip(1.2 * town, 0, .8) * (town > .05), 22, 600, True), dots(X, Y, D, np.clip(town, 0, .7) * (town > .05), 16, 900, True)); alb = alb * (1 - house) + house * np.where(N2 > -.05, .85, .30)
        return alb * at(lam, X, Y) * at(lit, X, Y), alb * at(ao, X, Y)
    around('hellas', h, (1.42, 1.10, .62), 8.5, .95, lambda D: .8 * (1 - np.exp(-np.maximum(D - 4000, 0) / 27000)), paint)


{'touge': touge, 'hellas': hellas}.get(' '.join(sys.argv[1:2]), main)()
