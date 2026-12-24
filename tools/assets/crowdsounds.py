"""
What spectators sound like, cut out of real CC0 recordings by Nicholas A. Judy ("The Designer's Choice UCS Collection", archive.org).

    python tools/assets/crowdsounds.py fetch   the sources into .cache/crowd/sound (never committed)
    python tools/assets/crowdsounds.py build   writes public/assets/sound/crowd/*.ogg and list.json

Only the air horn is made here: two reeds a third apart, blown from a can, because no free recording was to be found.
"""
import json, os, subprocess, sys, time, urllib.parse
import numpy as np
from scipy.signal import butter, sosfilt, stft

SR, RAW, OUT = 44100, '.cache/crowd/sound/', 'public/assets/sound/crowd/'
IA, TDC = 'https://archive.org/download/Designers-Choice-Collection-', '_Nicholas Judy_TDC.flac'
SOURCES = {
    'cheer': 'Crowds/CROWDS/APPLAUSE/CRWDApls-CU_Crowd Applause, Cheering, Yelling, Whooping' + TDC,
    'parade': 'Ambiences/AMBIENCES/CELEBRATION/AMBCele-CU_Parade, Marching Band Pass By Slowly, Some Crowd Yells' + TDC,
    'arena': 'Ambiences/AMBIENCES/SPORT/AMBSprt-CU_Prize Fight At Large Arena, Buzzers, Bell Rings, Crowd Cheers' + TDC,
    'walla': "Ambiences/AMBIENCES/RESTAURANT & BAR/AMBRest-Samsung Galaxy Smartphone, CU_Restaurant Or Bar Walla_The Designer's Choice_GNRL1.flac",
    'whistle1': 'Whistles/WHISTLES/HUMAN/WHSTHmn-Blue Snowball Microphone, CU_Attention Getting' + TDC, 'whistle2': 'Whistles/WHISTLES/HUMAN/WHSTHmn-Blue Snowball Microphone, CU_Crowd Element' + TDC, 'whistle3': 'Whistles/WHISTLES/HUMAN/WHSTHmn-Blue Snowball Microphone, CU_Wolf Whistle' + TDC,
    'bell': 'Bells/BELLS/HANDBELL/BELLHand-Blue Snowball Microphone, CU_Cowbell Shakes, Medium' + TDC, 'bell2': 'Bells/BELLS/HANDBELL/BELLHand-Blue Snowball Microphone, CU_Cowbell, Small' + TDC,
    'claps': 'Human/HUMAN/SKIN/HMNSkin-Blue Snowball Microphone, CU_Applause, Single Person, Clapping' + TDC,
}


def fetch():
    os.makedirs(RAW, exist_ok=True)
    for k, f in SOURCES.items():
        if not (os.path.exists(RAW + k + '.flac') and os.path.getsize(RAW + k + '.flac')): subprocess.run(['curl', '-sSfL', '-A', 'asset-fetch/1.0', '--retry', '3', '-o', RAW + k + '.flac', IA + urllib.parse.quote(f)], check=True); print('ok', k, os.path.getsize(RAW + k + '.flac')); time.sleep(1)


def load(name, a=0, b=None):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{RAW}{name}.flac', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').astype(float).reshape(-1, 2); return x[int(a * SR):None if b is None else int(b * SR)]


def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def rms(x): return np.sqrt((x ** 2).mean()) + 1e-9
def loud(x, to): return x * 10 ** (to / 20) / rms(x)
def fade(x, a=.004, z=.05): y = x.copy(); n, m = int(a * SR), int(z * SR); y[:n] *= np.linspace(0, 1, n); y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2; return y
def loop(x, blend=1.0):
    """Runs in a circle: the end melts into what was there before the beginning. x starts `blend` seconds early."""
    n = int(blend * SR); w = np.sin(np.linspace(0, np.pi / 2, n)); y = x[n:].copy(); y[-n:] = y[-n:] * w[::-1] + x[:n] * w; return y
def even(x, win=.6, most=8):
    """Takes the hills and valleys out of a recording, at most `most` dB."""
    n = int(win * SR); e = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same')) + 1e-6; g = np.clip(np.sqrt((x ** 2).mean()) / e, 10 ** (-most / 20), 10 ** (most / 20)); return x * g


def applause(people, seconds, seed):
    """A few people clapping outdoors, out of the single claps of one: everybody has his own time, hands and place."""
    R = np.random.default_rng(seed); x = hp(load('claps').mean(1), 220); e = np.abs(x); n = int(.004 * SR); e = np.convolve(e, np.ones(n) / n, 'same'); hits = []; last = -1
    for i in np.argsort(-e)[::1]:
        if e[i] < e.max() * .28 or len(hits) > 40: break
        if all(abs(i - h) > .12 * SR for h in hits): hits.append(int(i))
    out = np.zeros(int(seconds * SR)); del last
    for p in range(people):
        t, beat, g, far = R.uniform(0, .4), R.uniform(.21, .34), R.uniform(.35, 1), R.uniform(2500, 9000); k = R.uniform(.86, 1.16)
        while t < seconds:
            h = hits[R.integers(len(hits))]; c = x[max(0, h - int(.006 * SR)):h + int(.11 * SR)]; c = np.interp(np.arange(0, len(c), k), np.arange(len(c)), c) * np.exp(-np.arange(int(np.ceil(len(c) / k))) / (.045 * SR)); o = (int(t * SR) + np.arange(len(c))) % len(out); np.add.at(out, o, lp(c, far, 1) * g * R.uniform(.6, 1)); t += beat * R.normal(1, .07)
            if R.random() < .012: t += R.uniform(.4, 1.6)
    return out


def yells(x, n, long=1.3, apart=1.2):
    """The clearest single voices in a cheering crowd: moments where a few strong tones stand out between 500 and 2600 Hz, every one a different one."""
    f, t, S = stft(x, SR, nperseg=2048, noverlap=1024); P = np.abs(S) ** 2; b = (f > 500) & (f < 2600); q = np.sort(P[b], 0); clear = q[-4:].sum(0) / q.sum(0) * np.sqrt(q.sum(0)); w = int(.5 * SR / 1024); clear = np.convolve(clear, np.ones(w) / w, 'same'); L = np.log(P[b] + 1e-9); L -= L.mean(1, keepdims=True); m = 15; seen, kept = [], []
    def same(i, k): A = L[:, i - m:i + m].ravel(); return max(np.corrcoef(A, L[:, k + d - m:k + d + m].ravel())[0, 1] for d in range(-20, 21, 1) if m <= k + d < L.shape[1] - m) > .30   # the recording repeats itself
    for i in np.argsort(-clear):
        if len(kept) == n or len(seen) > 45: break
        if not m + 21 < i < L.shape[1] - long * SR / 1024 or any(abs(i - k) < apart * SR / 1024 for k in seen): continue
        seen.append(i)
        if not any(same(i, k) for k in kept): kept.append(i)
    print('yells at', np.round(t[kept], 1)); return [x[int((t[i] - .45) * SR):int((t[i] - .45 + long) * SR)] for i in kept]


def horn(long, base, seed):
    """An air horn: a rough reed that blares, starts and ends with a gasp of gas."""
    R = np.random.default_rng(seed); n = int(long * SR); t = np.arange(n) / SR; press = np.minimum(1, t / .035) * np.minimum(1, (long - t) / .07) ** .6; y = np.zeros(n)
    for r, g in ((1, 1), (1.262, .8)): f = base * r * (1 - .10 * np.exp(-t / .03) - .05 * np.exp(-(long - t) / .04)) * (1 + .003 * np.sin(2 * np.pi * 5.3 * t + r) + .0015 * np.cumsum(R.normal(0, 1, n)) / np.sqrt(SR)); ph = 2 * np.pi * np.cumsum(f) / SR; y += g * np.tanh(3.2 * np.sin(ph) + 1.1 * np.sin(2 * ph + .7) + .4)
    y = hp(y, 330); y = y + 1.6 * sosfilt(butter(2, [1500, 3400], 'band', fs=SR, output='sos'), y); y = y * press + hp(R.normal(0, .10, n), 2500) * np.minimum(1, t / .01) * np.minimum(1, (long - t) / .03); return lp(y, 8500)


def save(name, x, to, sr=SR):
    y = loud(x, to); p = np.abs(y).max(); y = y if p < .97 else np.tanh(y / .8) * .8; os.makedirs(OUT, exist_ok=True); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', str(sr), '-sample_fmt', 's16', '-compression_level', '12', OUT + name + '.flac'], input=y.astype('<f4').tobytes(), check=True); return name + '.flac'


def build():
    out = {}; mono = lambda *a: load(*a).mean(1); crowd = lambda a, b: lp(hp(mono('cheer', a, b), 210), 7500)   # outdoors there is no rumble of a hall
    out['cheer'] = [save(f'cheer_{k}', loop(even(crowd(a, a + 9))), -20, 32000) for k, a in enumerate((8, 27, 58))]
    out['murmur'] = [save(f'murmur_{k}', loop(even(lp(hp(mono('walla', a, a + 11), 260), 4200), .9, 5), 1.5), -24, 24000) for k, a in enumerate((9, 71))]
    out['claps'] = [save(f'claps_{k}', applause(n, 7, k), -22, 32000) for k, n in enumerate((6, 13))]
    c = lp(hp(mono('cheer'), 380), 6500)[:int(58 * SR)]; out['yell'] = [save(f'yell_{k}', fade(y, .03, .35), -19, 32000) for k, y in enumerate(yells(c, 6))]
    out['whistle'] = [save(f'whistle_{k}', fade(hp(mono(n), 700), .004, .08), -21) for k, n in enumerate(('whistle1', 'whistle2', 'whistle3'))]
    out['bell'] = [save(f'bell_{k}', fade(hp(mono(n, a, a + d), 420), .03, .45), -23) for k, (n, a, d) in enumerate((('bell', 1.0, 2.6), ('bell', 12.1, 2.4), ('bell', 43.1, 2.4)))]
    out['horn'] = [save(f'horn_{k}', horn(l, f, k), -20, 32000) for k, (l, f) in enumerate(((.42, 446), (1.15, 440), (.75, 472)))]
    json.dump(out, open(OUT + 'list.json', 'w'), separators=(',', ':')); print({k: len(v) for k, v in out.items()}, sum(os.path.getsize(OUT + f) for f in os.listdir(OUT)) // 1024, 'kB')


if __name__ == '__main__': {'fetch': fetch, 'build': build}[sys.argv[1]]()
