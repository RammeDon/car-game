"""
The collision sounds, built from real CC0 recordings (fetched by sounds.py, listed in CREDITS.md).

A crash in the game is put together from small families of clips, so that no two are alike: a BLOW (weight and crunch), the DAMAGE
(buckling sheet, groaning metal, a cracking bumper, glass) and the AFTERMATH (branches, needles, stones and loose parts coming to rest).
Each function named after a kind returns its variants. Within a kind no two variants use the same recorded hit.

Where nobody recorded what is needed, it is grown out of hundreds of small pieces of real sheet hits (`cloud`, `groan`), never out of tones.
"""
import subprocess
import numpy as np
from scipy.signal import butter, fftconvolve, istft, lfilter, resample_poly, sosfilt, stft

SR = 48000
RAW = '.cache/src/sound/raw/'
MS = SR // 1000

# ---------------------------------------------------------------- tools
cache = {}
def load(name):
    """Stereo, 48 kHz, as floats: some previews peak above full scale."""
    if name not in cache:
        p = RAW + (f'fs_{name}.mp3' if isinstance(name, int) else name); b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        cache[name] = np.frombuffer(b, '<f4').astype(float).reshape(-1, 2)
    return cache[name]
def st(x): return x if x.ndim == 2 else np.stack([x, x], 1)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return sosfilt(butter(o, min(f, 23000), 'low', fs=SR, output='sos'), x, axis=0)
def bell(x, f, gain, q=.8):
    """Peaking filter, gain in dB."""
    A, w = 10 ** (gain / 40), 2 * np.pi * f / SR; a = np.sin(w) / 2 / q; c = -2 * np.cos(w); return lfilter(np.array([1 + a * A, c, 1 - a * A]) / (1 + a / A), [1, c / (1 + a / A), (1 - a / A) / (1 + a / A)], x, axis=0)
def pad(x, n): return x[:n] if len(x) >= n else np.concatenate([x, np.zeros((n - len(x),) + x.shape[1:])])
def ramp(n): return np.sin(np.linspace(0, np.pi / 2, max(2, n))) ** 2
def soft(x, a=.0008, z=.05):
    """Short fade in, long fade out."""
    y = x.copy(); n, m = min(len(y), int(a * SR)), min(len(y), int(z * SR)); s = (slice(None),) + (None,) * (y.ndim - 1); y[:n] *= ramp(n)[s]; y[-m:] *= ramp(m)[::-1][s]; return y
def die(x, tau, hold=0.0):
    """Makes a sound die away sooner than it was recorded."""
    t = np.maximum(0, np.arange(len(x)) / SR - hold); return x * np.exp(-t / tau)[(slice(None),) + (None,) * (x.ndim - 1)]
def weigh(x):
    """Loudness filter of ITU-R BS.1770 for 48 kHz."""
    return lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x, axis=0), axis=0)
def power(x, ms=50): """How loud the strongest moment is, as ears weigh it."""; e = (weigh(st(x)) ** 2).sum(1); n = ms * MS; return np.sqrt(np.convolve(e, np.ones(n) / n)[:len(e) + n].max() / 2) + 1e-12
def u(x): return x / power(x)
def cut(name, at, dur, pre=.0015, look=.05, z=.06, clean=None):
    """The hit nearest to `at` seconds, cut to start right before its first movement."""
    x = load(name) if clean is None else clean; a = int(max(0, at - look) * SR); o = max(0, a - 20 * MS); m = np.abs(x[o:int((at + look) * SR)]).max(1); k = a - o + int(np.argmax(m[a - o:])); lo = max(0, k - 20 * MS); on = o + lo + int(np.argmax(m[lo:k + 1] > .06 * m[k])); s = max(0, on - int(pre * SR)); return soft(x[s:s + int(dur * SR)], z=z)
def take(name, a, dur, i=.004, z=.05): return soft(load(name)[int(a * SR):int((a + dur) * SR)], i, z)
def vari(x, k):
    """Slower and lower (k < 1), like a tape. What is missing at the top then is put back by `air`."""
    q = max(1, round(40 * k)); return x if q == 40 else resample_poly(x, 40, q, axis=0)
def glide(x, a, b, seed, wander=.05):
    """Slides from speed `a` to speed `b` with a restless hand: bending metal never holds a note."""
    r = np.random.default_rng(seed); n = int(len(x) / ((a + b) / 2) * 1.1); z = np.arange(n) / n; k = a * (b / a) ** z * np.exp(np.interp(z, np.linspace(0, 1, 9), r.normal(0, wander, 9))); q = np.cumsum(k); q = q[q < len(x) * 2 - 4] * 2; y = resample_poly(x, 2, 1, axis=0); q = q[q < len(y) - 2]; i = q.astype(int); w = (q - i)[:, None]; return y[i] * (1 - w) + y[i + 1] * w
def quiet(name, a, b, drop=22):
    """Takes steady noise out of a recording. a-b seconds: a stretch with nothing but the noise."""
    x = load(name); _, _, S = stft(x, SR, nperseg=2048, noverlap=1536, axis=0); P = np.abs(S) ** 2; n = P[:, :, int(a * SR / 512):int(b * SR / 512)].mean(2, keepdims=True); g = np.maximum(1 - 2.5 * n / (P + 1e-20), 0) ** .5
    k = np.ones(5) / 5; g = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 0, g); g = np.maximum(g, 10 ** (-drop / 20)); _, y = istft(S * g, SR, nperseg=2048, noverlap=1536, time_axis=-1, freq_axis=0); y = y if y.shape[0] == len(x) or y.shape[1] == 2 else y.T; return pad(y, len(x))
def air(x, top, seed, g=1.0):
    """Fine crackle above `top` Hz, following what the octave below does moment by moment. Slowed recordings end there and would sound like tape."""
    if top > 15000: return x
    r = np.random.default_rng(seed); y = st(x); b = lp(hp(y, top * .5, 4), top * .96, 4); e = np.sqrt(np.maximum(lfilter([1 - .97], [1, -.97], b ** 2, axis=0), 0)); n = lp(hp(r.normal(size=y.shape), top * .95, 4), 19500, 2) * e; return y + n * .55 * g
def wide(x, seed, amount=.6, focus=.012):
    """Room for a mono recording: the blow itself stays a point, what follows spreads. Works on what lies above 250 Hz, weight stays in the middle."""
    y = st(x); m = y.mean(1); s = (y[:, 0] - y[:, 1]) / 2; have = np.sqrt((s ** 2).mean() / ((m ** 2).mean() + 1e-20))
    if have > .45: return y
    r = np.random.default_rng(seed); n = int(.026 * SR); ir = np.zeros(n); k = r.integers(int(.0015 * SR), n, 44); ir[k] = r.choice([-1, 1], 44) * np.exp(-k / (.010 * SR)); ir /= np.sqrt((ir ** 2).sum()); d = hp(fftconvolve(m, ir)[:len(m)], 250)
    on = int(np.argmax(np.abs(m) > .1 * np.abs(m).max())); t = np.arange(len(m)) / SR - on / SR; s = s + d * amount * np.clip((t - .002) / focus, .12, 1); return np.stack([m + s, m - s], 1)
def side(x, p):
    """Places a sound left (-1) or right (1): level and a tiny delay, as two ears hear it."""
    m = x if x.ndim == 1 else x.mean(1); a = (p + 1) * np.pi / 4; d = int(abs(p) * .35 * MS); l, r = m * np.cos(a) * 1.414, m * np.sin(a) * 1.414
    if d: l, r = (np.r_[np.zeros(d), l[:-d]], r) if p > 0 else (l, np.r_[np.zeros(d), r[:-d]])
    return np.stack([l, r], 1)
def lay(*parts):
    """Layers of (sound, loudness, delay in ms). Every sound is brought to the same loudness first, so the numbers are what you hear."""
    n = max(len(p[0]) + int((p[2] if len(p) > 2 else 0) * MS) for p in parts); y = np.zeros((n, 2))
    for p in parts: d = int((p[2] if len(p) > 2 else 0) * MS); x = u(st(p[0])) * p[1]; y[d:d + len(x)] += x
    return y

# ---------------------------------------------------------------- small pieces
def ticks(name, a=0, b=1e9, n=60, gap=.05, ln=.12, rel=30, f=60):
    """All separate little sounds in a longer recording, the loudest first."""
    x = load(name); m = np.abs(hp(x, max(f, 200))).max(1); h = 2 * MS; q = len(m) // h; e = m[:q * h].reshape(q, h).max(1); lo, hi = int(a * SR / h), min(q, int(b * SR / h)); o = []; g = int(gap * SR / h); w = e[lo:hi].copy(); low = w.max() * 10 ** (-rel / 20)
    while len(o) < n and w.max() >= low: k = int(np.argmax(w)); o.append(k + lo); w[max(0, k - g + 1):k + g] = -1
    r = []
    for k in o: later = [j for j in o if j > k]; d = min(ln, (min(later) - k) * h / SR if later else ln); c = hp(cut(name, k * h / SR, max(.012, d), look=.003, z=min(.03, d * .6)), f); r.append(c / (np.abs(c).max() + 1e-9))
    return r
def cloud(seed, dur, n, lib, lo=.35, hi=.95, thin=.33, spread=.8, size=(10, 60), steep=1.5, top=20000, rest=0.0, most=40):
    """Many small buckles: crowded at first, then fewer. A few are big, deep and long, most are small, bright and short, and big ones tear small ones along.
    `thin` is how fast it calms down as a share of `dur`; `rest` 0-1 keeps some of them for a late settling."""
    r = np.random.default_rng(seed); y = np.zeros((int((dur + .25) * SR), 2)); c = 1 - np.exp(-1 / thin); T = -np.log(1 - r.random(n) * c) * thin; T = np.where(r.random(n) < rest, r.random(n), T); T *= dur; a = np.minimum((1 - r.random(n)) ** (-1 / steep), most) / most; a *= .30 + .70 * np.exp(-T / (thin * dur * 1.4))
    big = np.argsort(-a)[:max(3, n // 14)]
    for i in range(n):  # a third of the small ones follow a big one within a few hundredths of a second
        if i not in big and r.random() < .33: T[i] = T[big[r.integers(len(big))]] + r.exponential(.018)
    order = r.permutation(len(lib)); w = (a / a.max()) ** .35
    for i in range(n):
        g = lib[order[i % len(lib)]]; k = (hi + (lo - hi) * w[i]) * r.uniform(.84, 1.19); L = int((size[0] + (size[1] - size[0]) * w[i] ** 2) * r.uniform(.7, 1.5) * MS); s = 0 if r.random() < .7 else r.integers(0, max(1, len(g) // 3)); q = st(g)[s:s + int(L * k) + 8]; v = vari(q, k)[:L]
        if len(v) < 24: continue
        v = v * np.exp(-np.arange(len(v)) / (L * .42))[:, None]; v = soft(v, .0002, min(.02, len(v) / SR * .5)); v = lfilter([1 - (z := np.exp(-2 * np.pi * min(top, 3500 + 17000 * r.random()) / SR))], [1, -z], v, axis=0)
        p = int(max(0, T[i]) * SR); j = min(len(v), len(y) - p)
        if j > 0: y[p:p + j] += side(v, float(np.clip(r.normal(0, spread * (.25 + .75 * min(1, T[i] / dur * 2.5))), -1, 1)))[:j] * a[i] / (np.abs(v).max() + 1e-9)
    return y
def groan(seed, dur, plates, k0=.55, k1=.40, r0=11, r1=52, bend=1.6):
    """Metal that is bent too far: it sticks and slips, faster and faster, then lets go. Every slip strikes a real plate; the plate sinks (or climbs) in pitch while it bends.
    plates: recorded sheet hits. One plate per creak, so each creak has its own voice."""
    r = np.random.default_rng(seed); y = np.zeros((int((dur + .5) * SR), 2)); t = 0.0; first = True
    while t < dur * .82:
        d = min(dur - t, r.uniform(.30, .75) * (1.2 if first else .8) * max(.5, dur / 1.3)); g = plates[r.integers(len(plates))] if not first else plates[0]; g = st(g)[:int(.085 * SR)]; q, f0, f1 = 0.0, r0 * r.uniform(.7, 1.4), r1 * r.uniform(.65, 1.2); a0, b0 = k0 * r.uniform(.85, 1.15), k1 * r.uniform(.85, 1.15); pos = r.uniform(-.5, .5); lv = r.uniform(.6, 1.0) if not first else 1.0
        while q < d:
            z = q / d; f = f0 * (f1 / f0) ** (z ** bend); k = a0 + (b0 - a0) * z + r.normal(0, .006); v = vari(g, max(.12, k)); L = int(r.uniform(.030, .080) * SR); v = soft(v[:L] * np.exp(-np.arange(min(L, len(v))) / (.45 * L))[:, None], .0006, .012); e = lv * np.sin(np.pi * min(1, .12 + z * .80)) ** .7 * r.uniform(.35, 1) ** 1.3
            p = int((t + q) * SR); j = min(len(v), len(y) - p); y[p:p + j] += side(v, pos + .25 * r.normal())[:j] * e / (np.abs(v).max() + 1e-9) if j > 0 else 0; q += 1 / f * r.uniform(.72, 1.38)
        v = soft(vari(g, b0 * 1.25), .0003, .04); p = int((t + d) * SR); j = min(len(v), len(y) - p); y[p:p + j] += side(v, pos)[:j] * lv * 1.15 / (np.abs(v).max() + 1e-9) if j > 0 else 0  # it lets go
        t += d + r.uniform(.02, .14) * dur; first = False
    return y
def growl(seed, dur, plate, f0, f1, rough=.06, jumps=1):
    """The same sticking and slipping, so fast that it turns into a voice: the moan of a body in a press. Uneven slips drive a real sheet hit, the pitch bends and sometimes jumps."""
    r = np.random.default_rng(seed); N = int(dur * SR); d = np.zeros((N + SR, 2)); knots = r.normal(0, .10, 7); leap = np.sort(r.uniform(.25, .85, jumps)); size = r.choice([.75, .667, 1.333, 1.5], jumps); t = 0.0; press = r.uniform(.35, 1, int(dur * 9) + 3); press[0] = .2
    while t < dur * .97:
        z = t / dur; f = f0 * (f1 / f0) ** z * np.exp(np.interp(z * 6, np.arange(7), knots)) * np.prod(size[leap < z]); p = t * SR; i = int(p); w = p - i; a = np.interp(z * (len(press) - 1), np.arange(len(press)), press) * r.uniform(.45, 1); c = r.normal(0, .12); d[i] += a * (1 - w) * np.array([1 - c, 1 + c]); d[i + 1] += a * w * np.array([1 - c, 1 + c]); t += max(.35, 1 + r.normal(0, rough)) / f
    ir = die(st(plate)[:int(.08 * SR)], .018); y = np.stack([fftconvolve(d[:, c], ir[:, c])[:N + int(.06 * SR)] for c in (0, 1)], 1); return soft(y, .02, .06)
def rings(x, modes):
    """What is struck answers in its own dull tones: (frequency, seconds to die, strength)."""
    x = st(x); y = np.zeros_like(x)
    for f, t, g in modes: p = np.exp(-1 / (t * SR)); y += lfilter([g * np.sin(2 * np.pi * f / SR)], [1, -2 * p * np.cos(2 * np.pi * f / SR), p * p], x, axis=0)
    return y
def swell(x, rise, hold, fall, shake=0.0, seed=0, rate=11):
    """The shape of something brushing past, with an irregular shake."""
    n = len(x); t = np.arange(n) / SR; e = np.minimum(1, t / rise) ** 1.5 * np.where(t > rise + hold, np.exp(-np.maximum(0, t - rise - hold) / fall), 1); r = np.random.default_rng(seed); k = max(4, int(n / SR * rate) + 3); s = np.interp(t, np.linspace(0, n / SR, k), r.uniform(1 - shake, 1, k)); return st(x) * (e * s)[:, None]
def loop(x, sec, seed, f=.12):
    """More of a steady rustle than was recorded: pieces in random order, blended."""
    x = st(x); r = np.random.default_rng(seed); n = int(sec * SR); y = np.zeros((n + SR, 2)); p = 0; L = min(len(x), int(.5 * SR)); w = int(f * SR)
    while p < n: a = r.integers(0, max(1, len(x) - L)); v = x[a:a + L].copy(); v[:w] *= ramp(w)[:, None] ** .5; v[-w:] *= ramp(w)[::-1, None] ** .5; y[p:p + len(v)] += v[:, ::r.choice([-1, 1])]; p += L - w
    return y[:n]

SHEET = lambda: [cut(476121, a, .20) for a in (0, 2.0, 4.01, 6.05, 8.03, 10.05)] + [cut(262516, .01, .22)] + [cut(157300, a, .12) for a in (.71, .87, .96, 1.22, 1.33, 1.47, 1.77, 2.05)] + [cut(518731, a, .12) for a in (.16, .74, 2.85, 2.99)] + [cut(587443, a, .13) for a in (.07, .83, 2.87, 3.34, 5.25, 5.53, 7.99, 8.70, 10.83, 12.11, 12.52)] + [cut(340495, a, .15) for a in (.16, .79, 1.45)] + [cut(475221, .01, .15)]
lib = {}
def small(k):
    """Collections of small pieces, made once."""
    if k not in lib: lib[k] = {'sheet': SHEET, 'plates': lambda: [hp(g, 70) for g in SHEET()[:7]] + [cut(321482, .19, .2), cut(587442, .03, .2)],
        'crack': lambda: ticks(400645, n=60, ln=.09, rel=26, f=120) + ticks(400644, n=8, ln=.12, rel=20) + ticks(537436, n=12, ln=.07, rel=22), 'twig': lambda: ticks(109357, n=40, gap=.03, ln=.05, rel=26, f=250) + ticks(537436, n=18, gap=.03, ln=.04, rel=28, f=250) + ticks(660471, n=50, gap=.04, ln=.05, rel=24, f=300),
        'needle': lambda: ticks(830873, n=60, gap=.03, ln=.04, rel=34, f=900) + ticks(569485, n=30, gap=.04, ln=.04, rel=26, f=900), 'pebble': lambda: sum((ticks(i, n=26, gap=.04, ln=.06, rel=26, f=150) for i in (569735, 569736, 569737, 569738, 569739, 569740)), []) + ticks(360560, n=40, gap=.05, ln=.05, rel=24, f=250),
        'shard': lambda: ticks(336425, .7, 3.6, n=40, gap=.03, ln=.07, rel=34, f=1200) + ticks(444134, .3, 1.8, n=20, gap=.03, ln=.08, rel=40, f=1500) + ticks(203368, .3, .8, n=10, gap=.03, ln=.06, f=1500), 'chip': lambda: ticks(504585, 9, 47, n=30, ln=.05, rel=26), 'part': lambda: ticks(185596, 20, 60, n=70, gap=.07, ln=.13, rel=20, f=130)}[k]()
    return lib[k]

# ---------------------------------------------------------------- blows
def thud():
    """The weight of the car, felt more than heard: 40-110 Hz with a dull body. Single, double, rolling and short ones; nothing here rings on."""
    deep = lambda x, f=60, g=6: bell(hp(x, 30), f, g, .7); w = lambda n, a, d, s=1, top=1500, tau=.12, h=.04, look=.05: die(lp(vari(cut(n, a, d, look=look), s), top), tau, h)
    o = [lay((deep(w(445775, .70, .5, .82, 900, .09)), 1.0), (w(569406, .01, .5, .9, 3200, .05, .01), .60, 1), (w(340495, .16, .35, .7, 1800, .05), .40)),  # one dry punch
            lay((deep(w(494071, 4.56, 1.0, .85, 1400, .40, .22, .02), 48), 1.0), (w(584891, 3.94, .4, .8, 4500, .05), .8), (w(569502, .01, .3, .5, 2600), .5, 150), (w(569498, .01, .3, .45, 3000), .4, 265)),  # rolls on through the ground
            lay((deep(w(397596, 3.08, .5, .62, 2600, .06), 75), .9), (deep(w(569409, .01, .8, 1.25, 900, .06, .02), 70), 1.0, 105), (w(504585, 5.14, .2, .5, 5000, .03), .45, 100)),  # nose, then the rest of the car
            lay((deep(w(869103, 6.97, .8, .50, 2400, .20, .10), 55, 8), 1.0), (w(569504, .01, .4, .7, 1200, .05), .55, 3), (w(504626, .45, .5, .6, 4200, .16, .1), .60, 48)),  # soft and wide
            lay((deep(w(569408, .01, .6, .62, 700, .16, .05), 44, 7), 1.0), (w(340495, 1.45, .3, .85, 7000, .020, .003), .80), (w(476121, 6.05, .3, .33, 1500, .05), .35, 2)),  # deepest one with a hard edge
            lay((w(584891, 11.07, .4, 1.0, 6000, .04), .8), (deep(w(445775, 4.56, .4, 1.15, 1000, .04, .01), 80), .9, 62), (deep(w(569407, .01, .8, .75, 700, .08, .02), 52), .9, 178)),  # three quick ones
            lay((deep(w(346300, 3.67, .5, .72, 3800, .09, .03), 58, 7), 1.0), (deep(w(569413, .01, .8, .70, 600, .15, .05), 46, 8), .8, 12), (w(504585, 12.0, .3, .5, 3000, .04), .45, 96))]
    return [wide(y, 20 + i, .5) for i, y in enumerate(o)]
def knock():
    """A dull bump: suspension at its stop, or something light against the bumper."""
    b = lambda n, a, d, s, top, tau=.045, h=.01: die(lp(vari(cut(n, a, d), s), top), tau, h)
    o = [lay((b(504626, .45, .3, .8, 2200), 1), (b(445775, .70, .3, 1.25, 700), .6)),  # rubber
            lay((b(397596, 6.37, .3, .72, 1500, .035), 1), (b(475221, .01, .3, .55, 5200, .05), .55, 21), (b(518731, .16, .1, .42, 6000, .02), .30, 21)),  # with a clank
            lay((b(584891, 7.30, .3, 1.1, 5000, .03), 1), (b(504585, 5.79, .25, .55, 3500, .04), .65, 52)),  # two parts
            lay((b(340495, .79, .3, .50, 900, .07, .03), 1), (b(569505, .01, .2, .45, 4200, .02), .45, 1)),  # hollow
            lay((b(504626, .61, .3, .62, 1100, .05), .8), (b(584891, 13.76, .3, .9, 3500, .04), 1, 38), (b(476121, 10.05, .15, .42, 5000, .03), .22, 39)),  # soft, then hard
            lay((b(569411, .01, .5, .9, 700, .10, .04), 1), (b(504585, 8.79, .2, .5, 5000, .02), .55), (b(397596, 1.67, .3, .8, 1600, .04), .45, 88))]  # long and low with a tick
    return [wide(y, 40 + i, .4) for i, y in enumerate(o)]
def dent():
    """A light touch: one panel gives way and pops, no more. Each has its own course: a dry tick, two parts, a panel that pops back, a hollow one."""
    S = small('sheet'); o = []; f = quiet(497427, .02, .12)
    #      recording                       speed top    fades second hit (ms, loudness, pitch)  buckles (after ms, seconds, loudness)
    for i, (x, s, top, tau, (at, g, k), (late, d, b)) in enumerate([(cut(476121, 2.0, .3), .72, 12500, .028, (0, 0, 1), (6, .10, .30)), (cut(518731, .16, .3), .55, 9000, .050, (64, .75, .8), (70, .16, .35)), (cut(157300, .71, .3), .42, 7000, .045, (142, .60, 1.35), (30, .32, .45)),
            (cut(0, 1.18, .4, clean=f), .72, 11500, .100, (0, 0, 1), (38, .34, .60)), (cut(340495, .79, .4), .62, 10000, .150, (21, .35, 1.5), (90, .20, .25)), (cut(587442, 5.08, .30), .66, 9500, .075, (31, .60, .7), (76, .30, .50)), (cut(476121, 8.03, .5), .48, 7800, .060, (88, .45, 1.2), (180, .24, .40))]):
        v = air(vari(hp(x, 70), s), top, 100 + i); q = [(die(v, tau, .012), 1), (die(cloud(110 + i, d, 14 + 5 * i, [S[(3 * i + j) % len(S)] for j in range(9)], .4, 1.0, thin=.5), .16), b, late), (lp(die(vari(cut(504585, (5.14, 5.79, 6.10, 6.74, 8.53, 8.79, 13.49)[i], .2), .6), .04), (1500, 4000, 1200, 2500, 900, 5000, 1800)[i]), .35)]
        if g: q.append((die(vari(v, k), tau * .8), g, at))
        o.append(wide(lay(*q), 120 + i))
    return o
SCRAP = [(.07, 1.35), (2.87, .95), (4.84, 1.2), (7.99, 1.5), (10.83, .72), (12.05, 1.2), (15.24, 1.35)]
def crunch():
    """A real dent: a blow on sheet metal that keeps folding for a quarter of a second."""
    S = small('sheet'); o = []
    for i, (x, s, top) in enumerate([(cut(262516, .01, .7), .62, 12000), (cut(476121, 6.05, .7), .55, 11000), (cut(587443, 3.34, .45), .72, 14000), (cut(475221, .01, .5), .85, 16000), (cut(587443, 5.53, .5), .60, 12000), (cut(340495, 1.45, .5), .70, 14000), (cut(587442, 2.94, .6), .68, 10800)]):
        b = die(air(vari(hp(x, 45), s), top, 200 + i), .13, .05); c = cloud(210 + i, .42 + .06 * (i % 4), 70 + 12 * i, S, .35, .95, thin=.30); o.append(wide(lay((b, 1), (c, .72, 3 + 4 * (i % 3)), (die(vari(cut(504585, (6.10, 8.53, 12.0, 15.12, 5.79, 10.43, 6.97)[i], .35), .55), .09), .40, 6 + 9 * (i % 4))), 220 + i))
    return o
def crash():
    """The front of the car folds up. A blow of a tenth of a second stands far above the rest, as in recordings of real crashes; then slowed scrap metal and hundreds of buckles, a second blow, parts settling."""
    S = small('sheet'); o = []
    #      scrap speed  second blow (ms, loudness)  body  how long
    P = [(.72, 95, .70, .50, .75), (.80, 210, .55, .42, .60), (.64, 48, .85, .38, .95), (.76, 150, .60, .55, .85), (.70, 0, .0, .50, .50), (.86, 74, .60, .45, 1.05), (.60, 290, .75, .36, .90)]
    for i, ((a, d), (s, at, g2, body, T)) in enumerate(zip(SCRAP, P)):
        r = np.random.default_rng(320 + i); m = air(vari(hp(cut(587443, a, d), 40), s), 16500 * s, 300 + i, 1.4); low = bell(die(lp(vari(cut(*[(569406, .01), (569408, .01), (445775, 2.65), (569409, .01), (445775, .70), (569413, .01), (445775, 4.56)][i], .8), (.8, .66, .85, 1.0, .7, .6, .95)[i]), 520), .08, .05), (60, 48, 64, 75, 52, 46, 70)[i], 7, .7)
        edge = die(hp(cut(*[(476121, .0), (518731, 2.85), (476121, 4.01), (587442, 5.08), (476121, 8.03), (262516, .01), (476121, 2.0)][i], .2), 700), .016, .002); press = cloud(300 + i, .14, 46, S, .35, .85, thin=.6, size=(12, 70), spread=.45, steep=1.2, most=12)
        blow = lay((die(m, .045, .06), 1), (low, .95), (press, .85, 1), (edge, .60)); tail = lay((die(m, .30 * T + .10, .1), 1), (cloud(310 + i, T, 90 + int(90 * T), S, .33, .95, thin=.38, size=(10, 90), spread=.9, rest=.08), .95, 25))
        parts = [(blow, 1), (tail, body, 20), (die(air(vari(cut(504585, (13.49, 6.74, 8.53, 5.14, 15.12, 6.10, 12.0)[i], .5), .6), 9900, 330 + i), .14), .36, float(r.uniform(15, 70)))]
        if g2: parts.append((die(air(vari(cut(476121, (6.05, 10.05, 2.0, .0, 4.01, 8.03, 6.05)[i], .5), .40 + .03 * i), 8000, 335 + i), .07, .02), g2 * .8, at)); parts.append((die(lp(low, 300), .06), g2 * .7, at))
        o.append(wide(lay(*parts), 340 + i, .5))
    return o

# ---------------------------------------------------------------- damage
def crumple():
    """Sheet metal folding, without the blow: crackling buckles that thin out. You can tell the big ones apart."""
    S = small('sheet'); C = small('chip'); o = []
    for i, (d, n, a, e, s, th) in enumerate([(.45, 60, 2.62, .50, .62, .30), (.55, 85, 5.62, .60, .55, .45), (.70, 70, 8.20, .85, .66, .25), (.80, 120, 12.55, .60, .58, .60), (.95, 105, 15.62, .80, .70, .35), (1.1, 140, .42, .80, .60, .80), (.60, 48, 11.40, .50, .52, .40)]):
        real = air(vari(hp(take(587443, a, e, .03, .2), 80), s), 16500 * s, 400 + i, 1.4); c = cloud(410 + i, d, n, S, .33, .9, thin=th, size=(10, 80), spread=.9, rest=.08); fine = hp(cloud(430 + i, d, n, C + S[7:15], .7, 1.4, thin=th, size=(6, 22), spread=1), 1500); o.append(wide(lay((c, 1), (die(real, d * .4, .05), .50, 5), (fine, .35)), 420 + i, .5))
    return o
def warp():
    """Metal under strain, from a short creak to the long moan of a body bent out of shape. Sorted from short to long."""
    P = small('plates'); S = small('sheet'); o = []; k = quiet(380005, .02, .25, 26); old = quiet(496836, .05, .35, 26); door = quiet(172411, 15.6, 15.9, 26); at = lambda x, a, d, i, z: soft(x[int(a * SR):int((a + d) * SR)], i, z)
    real = [(glide(take(104365, .10, .62, .04, .2), .60, .53, 1), 8000, .55), (glide(at(old, .42, .55, .02, .2), .55, .64, 2), 9000, .5), (glide(take(104365, .72, .62, .03, .25), .52, .44, 3), 7000, .6), (glide(at(old, 3.45, 1.1, .05, .3), .70, .84, 4, .06), 11000, .6), (glide(take(556714, 1.15, 1.6, .15, .7), 1.00, .84, 5, .06), 5200, .5), (glide(at(k, 4.9, 1.4, .1, .5), .48, .58, 6, .08), 9500, .35), (glide(take(104365, .10, 1.45, .05, .4), .48, .39, 7), 6200, .6)]
    voice = [(150, 122), (82, 101), (185, 150), (70, 86), (128, 103), (96, 120), (150, 118)];  # a little up or down: a wide slide sounds like a siren, not like steel
    creak = [(12, 40), (16, 60), (9, 30), (14, 46), (8, 34), (18, 52), (7, 26)]
    for i, (d, (x, top, g)) in enumerate(zip((.45, .60, .90, 1.15, 1.45, 1.75, 2.2), real)):
        plate = [P[(i + 2 * j) % len(P)] for j in range(5)]; a = groan(500 + i, d, plate, .60 - .03 * i, .42 - .025 * i if i % 3 else .66, *creak[i]); b = growl(540 + i, d * .92, vari(plate[1], .62 + .05 * (i % 3)), *voice[i], .09 + .015 * (i % 3), 0); x = hp(air(x, top, 510 + i, .3), 60); x = soft(x[:int(d * 1.05 * SR)], .02, min(.5, d * .45))
        door_ = glide(at(door, 17.9 + 1.13 * i, min(.9, d * .5), .05, .25), .58, .40, 60 + i, .08); c = cloud(530 + i, d, 16 + 9 * i, S, .33, .8, thin=.8, size=(10, 70), spread=.9); o.append(wide(lay((lp(hp(a, 55), 5200, 1), .95), (lp(hp(b, 70), 2600, 1), .34, 8), (x, 1.0 * g / .55, 12), (door_, .22 if i % 2 else 0.0001, d * 350), (c, .85, 25)), 520 + i, .5))
    return o
def plastic():
    """The bumper cracks: sharp splits within a few hundredths of a second, a dull shell, then pieces of plastic."""
    C = ticks(183452, n=5, ln=.02, rel=18) + ticks(518731, n=4, ln=.012, rel=12) + ticks(494071, .4, 3, n=8, ln=.015, rel=12); o = []
    for i, (a, s) in enumerate([(5.79, .62), (6.10, .55), (6.74, .66), (8.53, .52), (13.49, .60), (12.0, .70), (15.12, .56)]):
        r = np.random.default_rng(600 + i); y = np.zeros((int(.5 * SR), 2)); t = 0.0
        for j in range(2 + i % 3): v = side(C[r.integers(len(C))], r.uniform(-.4, .4)); p = int(t * SR); y[p:p + len(v)] += v * (1 if j == 0 else r.uniform(.5, .95)); t += r.uniform(.004, .016)
        q = lambda f: f * r.uniform(.8, 1.25); shell = rings(y, [(q(430), .009, .9), (q(720), .007, .8), (q(1150), .005, .8), (q(1700), .004, .7), (q(170), .022, .7), (q(255), .018, .6)]); piece = die(air(vari(hp(cut(504585, a, .55), 90), s), 16500 * s, 610 + i), (.05, .13, .09, .18, .07, .11, .15)[i], .04)
        o.append(wide(lay((y * .5 + shell * .9, 1), (piece, .75, (8, 24, 70, 14, 118, 5, 45)[i]), (cloud(620 + i, .28, 22, small('chip'), .55, 1.0, thin=.4, size=(8, 30)), .35, 20)), 630 + i))
    return o
def glass():
    """A window bursts and the pieces fall."""
    s = small('shard'); o = []
    for i, (x, g, n) in enumerate([(cut(336425, .02, .62), 1, 26), (hp(cut(592388, .03, 1.5), 260), 1, 14), (cut(221528, .34, .5), 1, 34), (hp(cut(203368, .02, .80), 420, 4), 1, 16), (cut(444134, .01, .30), 1, 40), (air(cut(613879, .27, 1.1), 11500, 700), 1, 24)]):
        o.append(wide(lay((die(hp(x, 140), .30, .06), g), (hp(cloud(710 + i, .9 + .1 * (i % 3), n, s, .8, 1.35, thin=.55, size=(12, 60), spread=1.1, steep=1.8), 900), .42, 60 + 25 * i)), 720 + i, .7))
    return o

# ---------------------------------------------------------------- wood
def wood():
    """A grown trunk takes the blow: deep cracks and tearing fibres, slowed to the size of a tree."""
    C = small('crack'); o = []; b = lambda n, a, d, s, top=16500, tau=.16, h=.05: die(air(vari(hp(cut(n, a, d), 50), s), top * s, int(a * 100) + n % 97), tau, h)
    for i, (m, w, r) in enumerate([(b(183453, 1.04, .45, .52), b(494071, .65, .8, .70, 16000, .4, .25), 40), (b(869103, 3.49, .5, .55), b(515313, 2.74, .5, .62, 16000), 46), (b(183452, .20, .3, .50), b(183452, 2.13, .5, .62, tau=.3, h=.2), 52), (b(515312, 3.17, .5, .60), b(869103, 4.26, 1.0, .72, tau=.4, h=.3), 38), (b(494071, 1.86, .5, .55, 16000), b(569706, .72, .8, .66, tau=.35, h=.25), 44), (b(794522, .05, .6, .62), b(494071, 2.39, .7, .75, 16000, .35, .3), 48)]):
        o.append(wide(lay((m, 1), (w, .62, 26 + 11 * (i % 4)), (cloud(810 + i, .55, r, C, .45, 1.0, thin=.35, size=(12, 70), steep=1.4), .55, 18)), 820 + i))
    return o
def snap():
    """A trunk as thick as an arm breaks: at once, in two goes, or with a long tear."""
    C = small('crack'); o = []; b = lambda n, a, d, s, top=16500, tau=.07: die(air(vari(hp(cut(n, a, d, look=.02), 70), s), top * s, int(a * 100) + n % 97), tau, .02)
    for i, (m, n, a, at, tear, k) in enumerate([(b(183453, .11, .25, .80, tau=.04), 400644, 3.44, 9, .14, 12), (b(515312, 3.21, .3, .85, tau=.05), 400644, 6.25, 52, .24, 20), (b(515313, 1.49, .3, .80, 16000, .09), 400644, 1.00, 17, .46, 48), (b(183452, 2.51, .3, .85), 400646, 6.03, 98, .30, 26), (b(400644, 14.0, .3, .72, tau=.11), 537436, 1.31, 27, .20, 16), (b(594382, .71, .3, .55, tau=.05), 400644, 2.29, 145, .38, 30), (b(637912, 2.77, .4, .75), 400646, 10.51, 36, .30, 60)]):
        o.append(wide(lay((m, 1), (die(air(vari(hp(cut(n, a, .3), 120), .85), 14000, 900 + i), .06 + .02 * (i % 3)), (.6, .85, .4, .75, .5, .9, .6)[i], at), (cloud(910 + i, tear, k, C, .6, 1.2, thin=.5, size=(8, 45)), (.3, .4, .7, .4, .35, .45, .8)[i], 6)), 920 + i))
    return o
def twig():
    """Branches break: a few dry cracks close together."""
    T = small('twig'); o = []
    for i, (n, a, s) in enumerate([(400644, 4.96, 1.0), (400646, .68, 1.0), (537436, .75, .85), (109357, 1.03, .80), (660471, .77, .90), (400645, 6.00, .95), (537436, 1.31, .9)]):
        r = np.random.default_rng(1000 + i); p = [(die(air(vari(hp(cut(n, a, .16, look=.02), 150), s), 16500 * s, 1000 + i), .05), 1)]
        for j in range(2 + i % 3): x = T[r.integers(len(T))]; p.append((side(vari(x, r.uniform(.6, .95)), r.uniform(-.8, .8)), r.uniform(.4, .8), float(20 + r.uniform(15, 75) * (j + 1))))
        o.append(wide(lay(*p, (cloud(1010 + i, .30, 26, T, .6, 1.15, thin=.4, size=(5, 25), spread=1), .32, 8)), 1020 + i))
    return o
def brush():
    """Branches and leaves sweep along the car, twigs rap on the sheet metal: a quick swipe, a long drag, two boughs in a row."""
    N, T, S = small('needle'), small('twig'), small('sheet'); o = []
    #      leaves                                seconds rise hold fall shake waves/s  twigs  raps
    for i, (x, d, up, hold, fall, shake, rate, n, k) in enumerate([(take(874461, 4.10, .70), .42, .02, .10, .08, .5, 9, 24, 8), (loop(take(437356, 2.6, 1.4), 1.2, 1), 1.05, .20, .45, .14, .7, 8, 90, 34), (loop(take(569474, .1, .9), 1.0, 2), .65, .03, .12, .16, .85, 17, 50, 14), (take(874461, 5.62, .9), .80, .09, .40, .09, .9, 5, 70, 30), (loop(take(569470, 2.3, 1.1), 1.0, 3), .90, .03, .55, .10, .6, 13, 30, 44), (take(874461, 7.70, .85), .60, .15, .10, .12, .4, 10, 100, 18)]):
        e = lambda v, z=0: swell(v, up + z, hold, fall, shake, 1110 + i, rate); c = cloud(1120 + i, d, n, T, .6, 1.1, thin=2.5, size=(5, 25), spread=1, steep=1.7); r = cloud(1130 + i, d, k, S[7:19], .5, .9, thin=2.5, size=(6, 28), spread=.8, steep=1.8, top=7000)
        o.append(wide(lay((e(pad(hp(x, 180), int((d + .3) * SR))), 1), (e(c), (.5, 1.0, .7, .9, .5, 1.1)[i], 6), (lp(e(r), 5200), (.35, .5, .4, .6, .75, .35)[i], 12)), 1140 + i))
    return o
def rain():
    """What comes down from the crown afterwards: twigs first, then needles and leaves, thinning out."""
    N, T, C = small('needle'), small('twig'), small('crack'); o = []
    for i, (d, n) in enumerate([(1.5, 569485), (1.8, 830873), (1.6, 569482), (2.0, 569470), (1.7, 874461), (1.9, 437356)]):
        bed = {569485: lambda: take(n, .4, 1.6), 830873: lambda: take(n, .3, 1.9), 569482: lambda: take(n, .9, 1.7), 569470: lambda: take(n, .2, 2.0), 874461: lambda: take(n, .4, 1.9), 437356: lambda: take(n, .5, 1.5)}[n](); bed = die(swell(hp(st(bed), 700), .12, d * .2, d * .35, .5, 1200 + i, 7), 2)
        branch = [(side(vari(C[(5 * i + j) % len(C)], (.62, .75, .85)[j]), (-.5, .6, .1)[j] * (1 if i % 2 else -1)), (.75, .55, .45)[j], (60, 260, 520)[j] + 37 * i) for j in range(3)]
        o.append(wide(lay((bed, .62), (cloud(1210 + i, d, 90, N, .7, 1.15, thin=.45, size=(5, 28), spread=1.1, steep=1.6), .80, 30), (cloud(1220 + i, d * .8, 34, T, .55, .95, thin=.40, size=(8, 35), spread=1, steep=1.4), 1.0, 20), *branch), 1230 + i, .7))
    return o

# ---------------------------------------------------------------- stones and earth
def stone():
    """Rock against metal and rock: hard, dry, with the weight of a boulder. One crack, a grind, a bounce, a dull one, one that shatters, a quick run of three."""
    P = small('pebble'); o = []; b = lambda i, s, tau=.05, top=20000, h=.02: die(lp(air(vari(hp(cut(i, .01, .8), 40), s), 16500 * s, i), top), tau, h); low = lambda i, g=.5: (die(lp(vari(cut(i, .01, .4), .55), 260), .06), g); bits = lambda q, d, n, g, at: (cloud(1310 + q, d, n, P, .5, 1.0, thin=.35, size=(8, 40)), g, at)
    grind = die(air(vari(hp(take(569508, .05, .5, .01, .2), 120), .5), 8200, 1301), .14, .08)
    o = [((b(569497, .62), 1), (b(569505, .85), .5, 6), low(569504), bits(0, .16, 14, .25, 20)), ((b(569500, .58), 1), (grind, .60, 30), low(569499, .7), bits(1, .45, 30, .35, 60)), ((b(569501, .66, .035), 1), (b(569503, .60, .05), .80, 112), (b(569498, .80, .03), .35, 205), low(569499, .4), bits(2, .30, 16, .30, 120)),
         ((b(569502, .56, .09, 12000), 1), (b(569504, .9, .03), .30), low(569499, .9), bits(3, .50, 24, .30, 170)), ((b(569506, .74, .04), 1), (cloud(1306, .20, 90, P, .6, 1.2, thin=.6, size=(6, 26), spread=.8), .75, 8), low(569504, .4), bits(4, .55, 40, .45, 60)), ((b(569499, .72, .03), .9), (b(569507, .62, .04), 1, 36), (b(569498, .7, .05), .7, 93), low(569504, .5), bits(5, .35, 22, .3, 100))]
    return [wide(lay(*q), 1320 + i) for i, q in enumerate(o)]
def trickle():
    """Loose stones coming to rest."""
    P = small('pebble'); o = []
    for i, (n, a, d) in enumerate([(569735, .1, 1.3), (569736, .1, 1.5), (569737, .1, 1.4), (569738, .3, 1.5), (550342, 15.2, 1.5), (569740, .1, 1.3)]):
        x = die(hp(take(n, a, d, .01, .5), 110), .5, .15); o.append(wide(lay((x, 1), (cloud(1410 + i, d, 44, P, .55, 1.05, thin=.35, size=(8, 45), spread=1.1, steep=1.5), .85, 10)), 1420 + i, .75))
    return o
def gravel():
    """Gravel and earth thrown up and against the floor pan: a burst, two sprays, a long shower, a few big stones, sand, a sweep."""
    P = small('pebble'); o = []; earth = lambda i, t=.07: die(lp(vari(cut(i, .01, .4), .5), 500), t); sand = lambda a, r, h, f: swell(hp(take(569470, a, 1.2), 900), r, h, f, .5, int(a * 10), 9)
    #      recording            fades  a second spray (ms, loudness)  stones: many, seconds, thinning, biggest     earth       sand
    for i, (n, a, d, tau, (at, g), (k, sec, th, big), (e, ge), (sa, r, h, f, gs)) in enumerate([(179341, 2.38, .9, .09, (0, 0), (50, .25, .30, 36), (569498, .6), (.3, .01, .03, .08, .30)), (179341, 11.37, 1.0, .10, (170, .8), (60, .60, .60, 32), (569504, .4), (.8, .02, .12, .14, .20)), (683787, 1.12, .8, .40, (90, .4), (110, .95, .95, 30), (569499, .3), (1.3, .10, .35, .20, .50)),
            (683787, 8.50, .8, .05, (0, 0), (16, .70, .70, 75), (569503, .9), (1.8, .01, .02, .05, .10)), (550342, 6.55, .8, .14, (60, .5), (24, .40, .40, 20), (569507, .3), (.5, .03, .18, .10, .95)), (550342, 10.90, .9, .30, (260, .6), (80, .75, 2.5, 40), (569505, .5), (2.4, .16, .20, .16, .55))]):
        x = die(hp(cut(n, a, d), 60), tau, .03); q = [(x, 1), (cloud(1510 + i, sec, k, P, .6, 1.15, thin=th, size=(6, big), spread=1, steep=1.5), .80, 4), (earth(e), ge), (sand(sa, r, h, f), gs, 5)]
        if g: q.append((vari(die(x, tau * .8), .84), g, at))
        o.append(wide(lay(*q), 1520 + i, .7))
    return o
def scrape():
    """Paint and sheet metal dragged along something hard: rough noise through a real panel, slowing down, with bits of recorded scraping on top."""
    S = small('sheet'); o = []; real = [(422431, .37, .46, .62), (104351, .30, 1.0, .70), (422437, .45, .62, .70), (104351, 1.5, 1.1, .62), (321488, .15, 1.0, .75), (104361, 7.2, .9, .55)]
    for i, (n, a, d, s) in enumerate(real):
        r = np.random.default_rng(1600 + i); T = (1.0, 1.25, 1.1, 1.4, .9, 1.2)[i]; N = int(T * SR); t = np.arange(N) / SR; f = 75 * np.exp(-t / T * 1.1) + 14; ph = np.cumsum(f * (1 + .35 * np.interp(t, np.linspace(0, T, 40), r.normal(size=40)))) / SR; bump = np.abs(np.interp(ph, np.arange(int(ph[-1]) + 3), r.random(int(ph[-1]) + 3) ** 2.2)); drive = hp(r.normal(size=(N, 2)), 160) * (.10 + bump)[:, None]  # rougher and slower as the car slows down
        plate = st(vari(S[(0, 2, 6, 4, 1, 3)[i]][:int(.10 * SR)], .6)); body = np.stack([fftconvolve(drive[:, c], plate[:, c])[:N] for c in (0, 1)], 1); body = air(body, 11000, 1610 + i, .9)
        x = air(vari(hp(take(n, a, d, .01, .12), 120), s), 16500 * s if n != 422431 else 12000 * s, 1620 + i); x = loop(x, T, 1630 + i, .06) if len(x) < N else x[:N]
        teeth = cloud(1640 + i, T, 70, [g for g in S[7:26]], .4, .9, thin=1.2, size=(8, 45), spread=.7, steep=1.5); e = lambda v: swell(v, .012, T * .42, T * .20, .45, 1650 + i, 9); o.append(wide(lay((e(body), .9), (e(x), .85), (e(teeth), .75)), 1660 + i))
    return o
def rattle():
    """Loose parts shake and come to rest."""
    P = small('part'); S = small('sheet'); o = []
    for i, (a, d, s) in enumerate([(20.45, 1.5, .80), (26.80, 1.5, .72), (32.35, 1.5, .85), (13.0, 1.4, .70), (49.0, 1.5, .78), (56.0, 1.5, .66)]):
        r = np.random.default_rng(1700 + i); x = die(air(vari(hp(take(185596, a, d, .01, .4), 110), s), 16500 * s, 1700 + i), .33, .10); y = np.zeros((int(1.5 * SR), 2)); t, gap, g = .03, r.uniform(.13, .20), S[(1, 7, 3, 17, 5, 10)[i]]
        while gap > .012 and t < 1.35: v = side(soft(vari(hp(g, 160), .55 + .1 * r.random())[:int(.07 * SR)], .0004, .03), r.uniform(-.5, .5)); p = int(t * SR); y[p:p + len(v)] += v[:len(y) - p] * (gap / .2) ** .8 * r.uniform(.7, 1) / np.abs(v).max(); t += gap; gap *= r.uniform(.72, .90)  # a part that bounces ever lower
        o.append(wide(lay((x, .85), (y, .75, 25), (cloud(1710 + i, 1.0, 40, P, .55, .95, thin=.5, size=(12, 60), spread=1, steep=1.5), .75)), 1720 + i, .7))
    return o

# Loudness of the strongest 50 ms (dB, as ears weigh it). The game's own gains are set in src/audio/bank.ts.
LEVEL = {'thud': -17.0, 'knock': -18.0, 'dent': -18.0, 'crunch': -17.0, 'crash': -16.0, 'crumple': -19.0, 'warp': -20.0, 'plastic': -20.0, 'glass': -18.0, 'wood': -18.0, 'snap': -20.0, 'twig': -23.0, 'brush': -21.0, 'rain': -26.0, 'stone': -19.0, 'trickle': -26.0, 'gravel': -21.0, 'scrape': -19.0, 'rattle': -23.0}
KINDS = {f.__name__: f for f in (thud, knock, dent, crunch, crash, crumple, warp, plastic, glass, wood, snap, twig, brush, rain, stone, trickle, gravel, scrape, rattle)}


def guard(x, top=.89):
    """Only for the rare peak: turned down just before it comes and let go slowly, so nothing is squashed or bent."""
    p = np.abs(x).max(1); g = np.minimum(1, top / (p + 1e-9)); n = int(.002 * SR)
    if g.min() >= 1: return x, 0.0
    w = np.lib.stride_tricks.sliding_window_view(np.pad(g, (n, n), constant_values=1), 2 * n + 1).min(1); o = np.empty_like(w); v = 1.0; k = np.exp(-1 / (.045 * SR))
    for i, q in enumerate(w): v = min(q, 1 - (1 - v) * k); o[i] = v
    o = np.convolve(np.pad(o, (n // 2, n - n // 2 - 1), mode='edge'), np.ones(n) / n, 'valid'); return x * o[:, None], -20 * np.log10(o.min())
def still(y, most=.15):
    """No single tone may stick out, that sounds like a bucket: the strongest narrow band is lowered until it fits in."""
    for _ in range(8):
        P = np.abs(np.fft.rfft(y.mean(1), 131072)) ** 2; q = np.fft.rfftfreq(131072, 1 / SR); c = np.cumsum(P) / P.sum(); w = c[np.minimum(len(c) - 1, np.searchsorted(q, q * 1.03))] - c[np.searchsorted(q, q * .97)]; w[q < 90] = 0; k = int(np.argmax(w))
        if w[k] < most: break
        y = bell(y, q[k], -3.5, 9)
    return y
def finish(y, level):
    """Natural end, right loudness, peaks safe. Nothing is compressed."""
    y = still(hp(st(y), 28)); m = np.abs(y).max(1); e = np.convolve(m ** 2, np.ones(10 * MS) / (10 * MS), 'same'); live = np.where(e > e.max() * 10 ** -5.8)[0]; y = y[:min(len(y), live[-1] + 60 * MS)]; y = soft(y, .0003, min(.35, len(y) / SR * .45)); y = y / power(y) * 10 ** (level / 20); over = 20 * np.log10(np.abs(y).max() / .89)
    if over > 4: y *= 10 ** (-(over - 4) / 20)  # better a little quieter than squashed
    z, cut_db = guard(y); return z, cut_db, max(0.0, over - 4)


def build(out, bank, only=()):
    """Writes the clips of the given kinds (all without a choice) and enters them into `bank`."""
    import os
    for kind, make in KINDS.items():
        if only and kind not in only: continue
        for f in os.listdir(out):
            if f.endswith('.flac') and f[:-5].rstrip('0123456789') == kind: os.remove(out + f)
        bank[kind] = []; note = []; fine = 4096 if kind in ('rain', 'trickle', 'brush', 'rattle', 'gravel') else 8192  # 13 or 14 bits: what is lost lies 57-65 dB below the clip, far under any engine, and a third of the download is saved
        for i, y in enumerate(make()):
            z, held, lost = finish(y, LEVEL[kind]); f = f'{kind}{i}.flac'; note.append(f'{len(z) / SR:.2f}s' + (f' -{held:.1f}' if held > .1 else '') + (f' quieter {lost:.1f}' if lost else ''))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-sample_fmt', 's16', '-compression_level', '12', '-map_metadata', '-1', out + f], input=(np.round(z * fine) / fine).astype('<f4').tobytes(), check=True); bank[kind].append(f)
        print(f'{kind:8s}', '  '.join(note), flush=True)


def likeness(a, b):
    """How alike two clips are, 0-1: the correlation of what can be heard of their spectrograms (40 dB), over their common length."""
    def look(x): n, h = 1024, 384; m = np.pad(x.mean(1), (n // 2, n)); k = min((len(m) - n) // h, 125); S = np.abs(np.fft.rfft(m[np.arange(k)[:, None] * h + np.arange(n)] * np.hanning(n), axis=1)) ** 2; q = np.fft.rfftfreq(n, 1 / SR); e = np.geomspace(60, 16000, 29); D = 10 * np.log10(np.stack([S[:, (q >= i) & (q < max(j, i + 47))].sum(1) for i, j in zip(e, e[1:])], 1) + 1e-12); return np.maximum(D - D.max(), -40)
    x, y = look(a), look(b); n = min(len(x), len(y)); return np.corrcoef(x[:n].ravel(), y[:n].ravel())[0, 1]
def check(out, bank):
    """Full range where metal, glass, wood and stone break, weight in the blows, living dynamics, silence at the end, room, and variants that really differ."""
    bad = 0
    for kind in KINDS:
        X = []
        for f in bank[kind]:
            x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', out + f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').astype(float).reshape(-1, 2); X.append(x); m = x.mean(1); e = np.convolve((x ** 2).mean(1), np.ones(30 * MS) / 30 / MS, 'same'); top = np.sqrt(e.max()); pk = np.abs(x).max(); k = max(0, int(np.argmax(e)) - 1024); g = np.pad(m[k:k + 4096], (0, max(0, 4096 - len(m[k:k + 4096])))) * np.hanning(4096); P = np.abs(np.fft.rfft(g)) ** 2; q = np.fft.rfftfreq(4096, 1 / SR); W = np.abs(np.fft.rfft(m)) ** 2; v = np.fft.rfftfreq(len(m), 1 / SR); say = []
            high = 10 * np.log10(P[(q > 14000) & (q < 18000)].sum() / P.sum() + 1e-12); low = W[(v > 38) & (v < 105)].sum() / W.sum(); crest = 20 * np.log10(pk / top); end = 20 * np.log10(np.sqrt((x[-10 * MS:] ** 2).mean()) / top + 1e-9); flat = (np.abs(x) > .97 * pk).mean(); room = np.sqrt(((x[:, 0] - x[:, 1]) ** 2).mean() / ((x[:, 0] + x[:, 1]) ** 2).mean())
            if kind in ('crash', 'crumple', 'glass', 'twig', 'stone') and high < -45: say.append(f'nothing above 14 kHz ({high:.0f} dB)')
            if low < {'thud': .30, 'crash': .15}.get(kind, 0): say.append(f'no weight ({low:.2f})')
            if crest < (6 if kind in ('thud', 'knock') else 8) or flat > .001: say.append(f'squashed (crest {crest:.1f} dB, {flat * 100:.2f} % at the top)')
            if end > -60: say.append(f'ends too early ({end:.0f} dB)')
            if room < .1: say.append('mono')
            if say: bad += 1; print('FAIL', f, ', '.join(say))
        L = [likeness(X[i], X[j]) for i in range(len(X)) for j in range(i)]
        if np.mean(L) > .75 or max(L) > .90: bad += 1; print('FAIL', kind, f'variants too alike (mean {np.mean(L):.2f}, most {max(L):.2f})')
    return bad
