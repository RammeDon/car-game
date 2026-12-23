"""
Cuts the bangs and collision sounds out of real CC0 recordings.

    python tools/assets/sounds.py fetch     download the sources into .cache/src/sound/raw (never committed)
    python tools/assets/sounds.py build     write public/assets/sound/*.flac and bank.json
    python tools/assets/sounds.py check     no ringing tones, sharp bangs with an echo

Every source is listed in CREDITS.md. Only the finished clips go into the game.
"""
import json, os, subprocess, sys
import numpy as np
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
    # SSE Library, USC School of Cinematic Arts, CC0
    'METLCrsh_Two_cars_crash_foley_good_metallic_bump.wav': IA + 'SSE_Library_METAL/CRASH%20%26%20DEBRIS/METLCrsh_Two%20cars%20crash%20foley%3B%20good%20metallic%20bump_CS_USC.wav',
    'METLImpt_Car_Crashes_four_versions.wav': IA + 'SSE_Library_METAL/IMPACT/METLImpt_Car%20Crashes%3B%20four%20versions_CS_USC.wav',
    'METLImpt_Car_crash_sweetener_sideswiping_fender.wav': IA + 'SSE_Library_METAL/IMPACT/METLImpt_Car%20crash%20sweetener%3B%20sideswiping%20fender_CS_USC.wav',
    'METLImpt_Man_falling_on_car_hood_foley.wav': IA + 'SSE_Library_METAL/IMPACT/METLImpt_Man%20falling%20on%20car%20hood%3B%20foley_CS_USC.wav',
    'METLMvmt_Car_skids_on_its_belly_on_cement_foley.wav': IA + 'SSE_Library_METAL/MOVEMENT/METLMvmt_Car%20skids%20on%20its%20belly%20on%20cement%3B%20foley_CS_USC.wav',
    'DESTRCrsh_Huge_skid_and_good_crash_bits.wav': IA + 'SSE_Library_DESTRUCTION/CRASH%20%26%20DEBRIS/DESTRCrsh_Huge%20skid%20and%20good%20crash%20bits_CS_USC.wav',
    'ROCKCrsh_Heavy_stone_falling_onto_stone.wav': IA + 'SSE_Library_ROCKS/CRASH%20%26%20DEBRIS/ROCKCrsh_Heavy%20stone%20falling%20onto%20stone_CS_USC.wav',
}
# Freesound, CC0, preview quality (the originals need an account)
FREESOUND = {179341: 544580, 209965: 2713464, 321482: 5485024, 340495: 4959511, 346300: 3038712, 360560: 501389, 397596: 3302499, 592388: 11537497,
             594382: 13391684, 637912: 612689, 645349: 14161076, 660471: 2407572, 683787: 14876768, 683793: 14876768, 869103: 11162537,
             346299: 3038712, 504626: 4437257, 584891: 13194852, 587442: 5487341, 669451: 1106446}
for i, u in FREESOUND.items(): SOURCES[f'fs_{i}.mp3'] = f'https://cdn.freesound.org/previews/{i // 1000}/{i}_{u}-hq.mp3'


def fetch():
    for name, url in SOURCES.items():
        p = RAW + name; os.makedirs(os.path.dirname(p), exist_ok=True)
        if not (os.path.exists(p) and os.path.getsize(p)): subprocess.run(['curl', '-sfL', '--retry', '3', '-o', p, url], check=True); print('ok', name)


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


def build():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT): os.remove(OUT + f)
    bank = {}
    def put(kind, y):
        n = f'{kind}{len(bank.setdefault(kind, []))}.flac'; p = np.clip(y, -1, 1); ch = 1 if y.ndim == 1 else 2
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-sample_fmt', 's16', '-compression_level', '12', '-map_metadata', '-1', OUT + n], input=p.astype('<f4').tobytes(), check=True); bank[kind].append(n)
    one = lambda x, tail=.12, rms=-13, f=30: loud(fade(hp(x, f), tail), rms)
    G = 'guns/'
    for i, (s, a) in enumerate([('Mossberg_near', 1.70), ('Model12_a', .91), ('Nova_b', .43), ('Mosin_near', 5.03), ('Model12_b', 7.45)]): put('bangL', bang(G + s + '.wav', a, 2, 10 + i))
    for i, (s, a) in enumerate([('Mosin_near', 1.04), ('Nova_a', 3.71), ('Mossberg_near', 4.96), ('Mosin_near', 14.14), ('Model12_b', .84), ('Nova_a', .69)]): put('bangM', bang(G + s + '.wav', a, 1, 30 + i))
    for i, (s, a) in enumerate([('Nova_b', 3.46), ('Mosin_near', 9.16), ('Model12_a', 7.06), ('Tikka_a', .78), ('CD_a', 4.12), ('Mossberg_mid', 7.95)]): put('bangS', bang(G + s + '.wav', a, 0, 50 + i))
    # Weight: what you feel in the chest
    F = lambda i: f'fs_{i}.mp3'
    for s, a, d in ((F(397596), .34, .45), (F(397596), 3.08, .4), (F(397596), 9.64, .45), (F(584891), 3.94, .35), (F(584891), 11.07, .35), (F(346300), 3.67, .5)): put('thud', one(hit(s, a, d), .2, -11, 28))
    # Bodywork: short dents for light hits, long crunches for hard ones
    H = 'METLImpt_Man_falling_on_car_hood_foley.wav'
    for s, a, d in ((H, 5.21, .45), (H, 8.06, .5), (H, 12.31, .5), (H, 13.86, .45), (F(321482), .19, .5), (F(340495), .80, .4)): put('dent', one(hit(s, a, d), .2, -13, 60))
    E = F(346299); C4 = 'METLImpt_Car_Crashes_four_versions.wav'; TW = 'METLCrsh_Two_cars_crash_foley_good_metallic_bump.wav'; HS = 'DESTRCrsh_Huge_skid_and_good_crash_bits.wav'
    glass = unit(hp(hit(F(592388), .03, 1.6), 1800)); sheet = unit(hp(hit(F(587442), .03, 1.0), 900))
    for s, a, d, g, m in ((E, 3.68, 1.3, .25, .20), (C4, .59, 1.5, .35, .25), (C4, 5.72, 1.6, .30, .30), (TW, .57, 1.4, .25, .20), (HS, 8.08, 1.1, .20, .15), (F(209965), 9.68, 1.6, .30, .25)): put('crash', one(mix((unit(hp(hit(s, a, d), 85, 4 if s == F(209965) else 2)), 1.0), (glass, g * .6), (sheet, m)), .4, -12, 45))
    # Wood: the trunk cracks, branches snap
    for s, a, d in ((F(645349), 1.12, .4), (F(645349), .17, .7), (F(869103), 3.50, .9), (F(637912), 2.77, .8), (F(869103), 4.07, 1.1)): put('wood', one(hit(s, a, d), .3, -13, 90))
    for s, a, d in ((F(594382), .71, .4), (F(683793), .98, .4), (F(660471), .78, .5), (F(594382), 2.70, .4)): put('twig', one(hit(s, a, d), .15, -17, 200))
    R = 'ROCKCrsh_Heavy_stone_falling_onto_stone.wav'
    for a in (.23, 2.68, 7.17): put('stone', one(mix((unit(hit(R, a, .6)), 1.0), (unit(hp(hit(F(360560), .34, .3), 900)), .4)), .25, -13, 60))
    # Gravel: thrown against floor and ground
    for s, a, d in ((F(179341), 2.38, .8), (F(179341), 11.37, 1.0), (F(683787), 1.12, .8), (F(683787), 8.50, .8), (F(669451), 7.26, .9)): put('gravel', one(hit(s, a, d), .35, -15, 70))
    # Suspension at its stop: dull, short, a little metal
    for (s, a), (q, b) in (((F(504626), .45), (F(340495), 1.48)), ((F(397596), 6.37), (H, 5.21)), ((F(504626), .61), (F(340495), .19))): put('knock', one(mix((unit(lp(hit(s, a, .35), 900)), 1.0), (unit(lp(hit(q, b, .25), 2600)), .35)), .15, -13, 40))
    B = 'METLMvmt_Car_skids_on_its_belly_on_cement_foley.wav'; x = load(B)
    for a, d in ((3.55, 1.3), (5.2, 1.3)): y = unit(x[int(a * SR):int((a + d) * SR)]); n = int(.03 * SR); y[:n] *= np.linspace(0, 1, n); put('scrape', one(y, .5, -17, 120))
    json.dump(bank, open(OUT + 'bank.json', 'w'), indent=0); n = [os.path.getsize(OUT + f) for f in os.listdir(OUT)]; print({k: len(v) for k, v in bank.items()}, len(n) - 1, 'clips', round(sum(n) / 1e6, 2), 'MB')


def check():
    """No clip may ring at one tone (that is a bucket), bangs must start within 1 ms and leave an echo."""
    bad = 0
    for kind, files in json.load(open(OUT + 'bank.json')).items():
        for f in files:
            x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', OUT + f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').astype(float); P = np.abs(np.fft.rfft(x, 131072)) ** 2; q = np.fft.rfftfreq(131072, 1 / SR); c = np.cumsum(P) / P.sum()
            tone = (c[np.minimum(len(c) - 1, np.searchsorted(q, q * 1.03))] - c[np.searchsorted(q, q * .97)])[q > 30].max(); pk = np.abs(x).max(); on = int(np.argmax(np.abs(x) > .05 * pk)); rise = (int(np.argmax(np.abs(x) > .7 * pk)) - on) / SR * 1000; w = lambda ms: 20 * np.log10(np.sqrt((x[on + int(ms * SR / 1000):][:1100] ** 2).mean()) / pk + 1e-9)
            ok = tone < .20 and (not kind.startswith('bang') or rise < 1) and (kind not in ('bangL', 'bangM') or w(400) > -46); bad += not ok
            if not ok: print('FAIL', f, f'tone {tone:.2f} rise {rise:.2f} ms echo {w(400):.0f} dB')
    print('clips ok' if not bad else f'{bad} clips fail'); sys.exit(bool(bad))


if __name__ == '__main__': {'fetch': fetch, 'check': check}.get((sys.argv[1:] or ['build'])[0], build)()
