"""
Cuts the bangs and collision sounds out of real CC0 recordings. The bangs are made here, the collisions in crashes.py.

    python tools/assets/sounds.py fetch            download the sources into .cache/src/sound/raw (never committed)
    python tools/assets/sounds.py build [kind...]  write public/assets/sound/*.flac and bank.json, all of it or only some kinds ("bang" for the shots)
    python tools/assets/sounds.py check            no ringing tones, sharp bangs with an echo, collisions with full range, weight, silence at the end and real variety

Every source is listed in CREDITS.md. Only the finished clips go into the game.
"""
import json, os, subprocess, sys, time
import numpy as np
from urllib.parse import quote
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt, sosfiltfilt

SR = 44100
RAW, OUT = '.cache/src/sound/raw/', 'public/assets/sound/'
IA = 'https://archive.org/download/'
GUNS = IA + 'the-free-firearm-sound-effects-library-by-still-north-media/Prepared%20SFX%20Library.zip/Prepared%20SFX%20Library%2F'
SOURCES = {
    # The Free Firearm Sound Library, Still North Media, CC0
    'guns/Mossberg_near.wav': GUNS + 'Mossberg%2FN_30P.wav', 'guns/Mossberg_mid.wav': GUNS + 'Mossberg%2FN_26P.wav',
    'guns/Model12_a.wav': GUNS + 'Model%2012%2FK_17P.wav', 'guns/Model12_b.wav': GUNS + 'Model%2012%2FK_22P.wav',
    'guns/Nova_a.wav': GUNS + 'Nova%2FO_17P.wav', 'guns/Nova_b.wav': GUNS + 'Nova%2FO_21P.wav',
    'guns/Mosin_near.wav': GUNS + 'Mosin%20Nagant%2FM_21P.wav', 'guns/Mosin_mid.wav': GUNS + 'Mosin%20Nagant%2FM_26P.wav',
    'guns/Tikka_a.wav': GUNS + 'Tikka%2FW_24P.wav', 'guns/CD_a.wav': GUNS + 'CD%2FH_16P.wav',
}
SSE = lambda box, f: IA + 'SSE_Library_' + box + '/' + quote(f + '_CS_USC.wav')
SOURCES |= {  # SSE Library (University of Southern California), CC0: a real gear lever, and the bolts and levers of rifles for the crisp part
    'shift/lever.wav': SSE('VEHICLES', 'MISC/VEHMisc_Car gear shift lever'), 'shift/bolt.wav': SSE('GUNS', 'MECHANISM/GUNMech_Cocking bolt action rifle; indoors'),
    'shift/cock.wav': SSE('GUNS', 'MECHANISM/GUNMech_Cock and fire empty rifle; many takes'), 'shift/winch.wav': SSE('GUNS', 'MECHANISM/GUNMech_Winchester rifle cocking lever; cocking'),
}
# Freesound, CC0, preview quality (the originals need an account)
FREESOUND = {104351: 179538, 104361: 179538, 104365: 179538, 109357: 1868848, 157300: 2840087, 172411: 2915633, 179341: 544580, 183452: 418644,
             183453: 418644, 185596: 71257, 203368: 3569783, 221528: 1038806, 262516: 2297168, 321482: 5485024, 321488: 5485024, 336425: 4663534,
             340495: 4959511, 346300: 3038712, 360560: 501389, 380005: 5260039, 397596: 3302499, 400644: 706234, 400645: 706234,
             400646: 706234, 422431: 6613494, 422437: 6613494, 437356: 1738686, 444134: 1744434, 445775: 8292592, 494071: 2247456, 496836: 9847211,
             497427: 3518208, 504585: 1035118, 504626: 4437257, 515312: 3205651, 515313: 3205651, 518731: 11141750, 537436: 1068206, 550342: 9250976,
             556714: 5620304, 584891: 13194852, 587442: 5487341, 587443: 5487341, 592388: 11537497, 594382: 13391684, 613879: 5713695,
             637912: 612689, 660471: 2407572, 683787: 14876768, 794522: 15956618, 869103: 11162537, 874461: 4357738}
FREESOUND |= {i: 3248005 for i in (475221, 476121, 569406, 569407, 569408, 569409, 569411, 569413, 569470, 569474, 569482, 569485, 569497, 569498, 569499, 569500, 569501, 569502, 569503, 569504, 569505, 569506, 569507, 569508, 569706, 569735, 569736, 569737, 569738, 569739, 569740, 830873)}  # all by Sheyvan
for i, u in FREESOUND.items(): SOURCES[f'fs_{i}.mp3'] = f'https://cdn.freesound.org/previews/{i // 1000}/{i}_{u}-hq.mp3'


def fetch():
    for name, url in SOURCES.items():
        p = RAW + name; os.makedirs(os.path.dirname(p), exist_ok=True)
        if not (os.path.exists(p) and os.path.getsize(p)): subprocess.run(['curl', '-sfL', '--retry', '3', '-o', p, url], check=True); print('ok', name); time.sleep(1)  # one at a time, with a pause


cache = {}
def load(name):
    if name not in cache:
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', RAW + name, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        cache[name] = np.frombuffer(b, '<f4').astype(float)
    return cache[name]
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def speed(x, k): n = 200; return resample_poly(x, n, round(n * k))
def pad(x, n): return np.pad(x, (0, max(0, n - len(x))))[:n]
def hit(name, at, dur, pre=.0012, look=.06):
    """The hit nearest to `at` seconds, cut to start right before its first movement."""
    x = load(name); a = int(max(0, at - look) * SR); k = a + int(np.argmax(np.abs(x[a:int((at + look) * SR)]))); lo = max(0, k - int(.02 * SR)); on = lo + int(np.argmax(np.abs(x[lo:k + 1]) > .06 * abs(x[k])))
    s = max(0, on - int(pre * SR)); y = x[s:s + int(dur * SR)].copy(); f = min(len(y), int(.0008 * SR)); y[:f] *= np.linspace(0, 1, f); return y
def fade(x, t): n = min(len(x), int(t * SR)); y = x.copy(); y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; return y
def mix(*parts):
    n = max(len(p) for p, _ in parts); return sum(pad(p, n) * g for p, g in parts)
def unit(x): return x / (np.abs(x).max() + 1e-9)
def loud(x, rms=-13, peak=.96, drive=1.0):
    """Same loudness for every clip: the strongest 30 ms decide. Peaks are rounded, not cut."""
    mono = x if x.ndim == 1 else x.mean(1); e = np.sqrt(np.convolve(mono ** 2, np.ones(1323) / 1323, 'same').max()); y = x / e * 10 ** (rms / 20) * drive; return np.tanh(y / peak) * peak


def forest(seed, t60=1.25, n=1.7):
    """How a wood answers a shot: scattered first reflections from trunks, then a dense darkening tail. Left and right differ."""
    r = np.random.default_rng(seed); N = int(n * SR); t = np.arange(N) / SR; out = []
    for _ in range(2):
        d = r.normal(size=N) * 10 ** (-3 * t / t60) * np.clip((t - .018) / .05, 0, 1); low = lp(d, 900); high = lp(hp(d, 700), 3800) * np.exp(-t / .22); y = low * 1.4 + high * .8; y /= np.sqrt((y ** 2).sum())
        for _k in range(16): q = int(r.uniform(.022, .19) * SR); y[q] += r.normal() * .30 * np.exp(-q / SR / .11)
        out.append(y)
    return np.stack(out, 1)


def bang(src, at, size, seed):
    """size 2 = heavy shot, 1 = shot, 0 = sharp crackle."""
    r = np.random.default_rng(seed); g = unit(hit(src, at, .55)); t = np.arange(len(g)) / SR
    if size == 0:
        k = speed(g, r.uniform(1.25, 1.55)); tt = np.arange(len(k)) / SR; k = hp(k, 260) * np.exp(-tt / .020); y = unit(k); body = y * 0; wet, dur = .16, .55
    else:
        crack = hp(g, 55) * np.exp(-t / (.085 if size == 2 else .055)); slow = speed(g, .62 if size == 2 else .74); ts = np.arange(len(slow)) / SR; body = unit(lp(slow, 330)) * np.exp(-ts / (.075 if size == 2 else .05))
        air = hp(g, 3500) * np.exp(-t / .012); y = mix((unit(crack), 1.0), (body, .75 if size == 2 else .45), (unit(air), .30)); wet, dur = (.34, 1.7) if size == 2 else (.27, 1.2)
    y = unit(hp(np.tanh(unit(y) * (2.6 if size else 1.9)), 32)); ir = forest(seed, 1.35 if size == 2 else 1.0); N = int(dur * SR); w = np.stack([fftconvolve(y, ir[:, c])[:N] for c in (0, 1)], 1); w /= np.abs(w).max(); s = np.stack([pad(y, N)] * 2, 1) + w * wet
    return fade_st(loud(s, (-9.5, -9.5, -9.0)[2 - size] if size else -13), .35)
def fade_st(x, t): return np.stack([fade(x[:, 0], t), fade(x[:, 1], t)], 1)


def build(only=()):
    """The shots. The collisions follow from crashes.py."""
    import crashes
    os.makedirs(OUT, exist_ok=True); p = OUT + 'bank.json'; bank = json.load(open(p)) if only and os.path.exists(p) else {}
    if not only or 'bang' in only: bangs(bank)
    if not only or 'shift' in only: shifts(bank)
    if [k for k in only if k not in ('bang', 'shift')] or not only: crashes.build(OUT, bank, only)
    json.dump(bank, open(p, 'w'), indent=0); have = {f for l in bank.values() for f in l} | {'bank.json'}
    for f in os.listdir(OUT):
        if f not in have: os.remove(OUT + f)
    n = [os.path.getsize(OUT + f) for f in os.listdir(OUT)]; print({k: len(v) for k, v in bank.items()}, len(n) - 1, 'clips', round(sum(n) / 1e6, 2), 'MB')
def shifts(bank):
    """A gear change in two halves, played at the moment they really happen: the lever leaves its notch, then the teeth of the next gear lock in."""
    S = 'shift/'
    def click(parts, dur, low):
        def cut(f, at, k): x = speed(load(S + f)[int((at - .03) * SR):int((at + .03 + dur * 1.4) * SR)], k); x = hp(x, low, 3); q = int(np.argmax(np.abs(x[:int(.07 * SR)]))); y = unit(x[max(0, q - int(.0022 * SR)):]); y[:40] *= np.linspace(0, 1, 40); return y  # all parts strike at the same instant
        n = int(dur * SR); y = sum(pad(cut(f, at, k), n) * g for f, at, k, g in parts); t = np.arange(n) / SR; return pad(fade(unit(y * np.exp(-t / (dur * .45))), dur * .4), n + int(.012 * SR))
    lever = [('lever.wav', .30, 'cock.wav', .31), ('lever.wav', 15.62, 'cock.wav', .84), ('lever.wav', 19.29, 'cock.wav', 2.39), ('lever.wav', 3.05, 'cock.wav', 4.75), ('lever.wav', .30, 'cock.wav', 5.01), ('lever.wav', 19.29, 'cock.wav', .31)]
    dog = [('bolt.wav', .24, .86, 'winch.wav', 7.58), ('bolt.wav', 2.71, .90, 'cock.wav', 2.63), ('bolt.wav', 2.58, .82, 'winch.wav', 17.36), ('bolt.wav', .68, .74, 'winch.wav', 22.82), ('bolt.wav', 2.71, .80, 'winch.wav', 15.23), ('bolt.wav', .24, .92, 'cock.wav', .48)]
    bank['lever'] = []; bank['dog'] = []
    for i, (a, at, b, bt) in enumerate(lever): save(bank, 'lever', click([(a, at, 1.15 + .06 * i, 1.0), (b, bt, .95 + .04 * i, .45)], .065, 620), -17)
    for i, (a, at, k, b, bt) in enumerate(dog): save(bank, 'dog', click([(a, at, k, 1.0), (b, bt, .9, .55), ('lever.wav', 9.70, 1.3, .35)], .13, 330), -13)
def save(bank, kind, y, rms):
    n = f'{kind}{len(bank[kind])}.flac'; bank[kind].append(n); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-sample_fmt', 's16', '-compression_level', '12', '-map_metadata', '-1', OUT + n], input=np.clip(loud(y, rms), -1, 1).astype('<f4').tobytes(), check=True)
def bangs(bank):
    for k in ('bangL', 'bangM', 'bangS'): bank[k] = []
    def put(kind, y):
        n = f'{kind}{len(bank[kind])}.flac'; p = np.clip(y, -1, 1); ch = 1 if y.ndim == 1 else 2
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-sample_fmt', 's16', '-compression_level', '12', '-map_metadata', '-1', OUT + n], input=p.astype('<f4').tobytes(), check=True); bank[kind].append(n)
    G = 'guns/'
    for i, (s, a) in enumerate([('Mossberg_near', 1.70), ('Model12_a', .91), ('Nova_b', .43), ('Mosin_near', 5.03), ('Model12_b', 7.45)]): put('bangL', bang(G + s + '.wav', a, 2, 10 + i))
    for i, (s, a) in enumerate([('Mosin_near', 1.04), ('Nova_a', 3.71), ('Mossberg_near', 4.96), ('Mosin_near', 14.14), ('Model12_b', .84), ('Nova_a', .69)]): put('bangM', bang(G + s + '.wav', a, 1, 30 + i))
    for i, (s, a) in enumerate([('Nova_b', 3.46), ('Mosin_near', 9.16), ('Model12_a', 7.06), ('Tikka_a', .78), ('CD_a', 4.12), ('Mossberg_mid', 7.95)]): put('bangS', bang(G + s + '.wav', a, 0, 50 + i))


def check():
    """No clip may ring at one tone (that is a bucket), bangs must start within 1 ms and leave an echo. For the rest see crashes.py."""
    import crashes
    bad = 0; bank = json.load(open(OUT + 'bank.json'))
    for kind, files in bank.items():
        for f in files:
            x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', OUT + f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').astype(float); P = np.abs(np.fft.rfft(x, 131072)) ** 2; q = np.fft.rfftfreq(131072, 1 / SR); c = np.cumsum(P) / P.sum()
            tone = (c[np.minimum(len(c) - 1, np.searchsorted(q, q * 1.03))] - c[np.searchsorted(q, q * .97)])[q > 30].max(); pk = np.abs(x).max(); on = int(np.argmax(np.abs(x) > .05 * pk)); rise = (int(np.argmax(np.abs(x) > .7 * pk)) - on) / SR * 1000; w = lambda ms: 20 * np.log10(np.sqrt((x[on + int(ms * SR / 1000):][:1100] ** 2).mean()) / pk + 1e-9)
            ok = tone < .20 and (not kind.startswith('bang') or rise < 1) and (kind not in ('bangL', 'bangM') or w(400) > -46); bad += not ok
            if not ok: print('FAIL', f, f'tone {tone:.2f} rise {rise:.2f} ms echo {w(400):.0f} dB')
    bad += crashes.check(OUT, bank); print('clips ok' if not bad else f'{bad} problems'); sys.exit(bool(bad))


if __name__ == '__main__': a = sys.argv[1:] or ['build']; {'fetch': fetch, 'check': check}.get(a[0], lambda: build(a[1:]))()
