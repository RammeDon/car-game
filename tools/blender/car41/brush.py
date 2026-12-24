"""Paper and pencil for the liveries of the maker Skarv: flat colours at double size on the atlas of a car, words in the maker's letters, the bird, dials, traces of use."""
import os, sys, math, json; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
import numpy as np
from PIL import Image, ImageDraw, ImageFont
F = '.cache/fonts/'; XB, SB, BC, SM = 'exo-2-latin-900-italic.woff', 'saira-condensed-latin-800-normal.woff', 'barlow-condensed-latin-700-italic.woff', 'saira-condensed-latin-500-normal.woff'
W, K, VINYL = 4096, 2, 64
class Sheet:
    """solid: how metallic the paint is, 65 to 255; the game reads 64 as flat sticker."""
    def __init__(s, base, solid=150): s.solid = solid; s.im = Image.new('RGB', (W * K, W * K), base); s.al = Image.new('L', (W * K, W * K), 255); s.d, s.v = ImageDraw.Draw(s.im), ImageDraw.Draw(s.al)
    def poly(s, p, c, paint=False): p = [(x * K, y * K) for x, y in p]; s.d.polygon(p, fill=c); s.v.polygon(p, fill=255 if paint else 0)
    def rect(s, x0, y0, x1, y1, c, r=0, paint=False): b = [min(x0, x1) * K, min(y0, y1) * K, max(x0, x1) * K, max(y0, y1) * K]; s.d.rounded_rectangle(b, r * K, fill=c); s.v.rounded_rectangle(b, r * K, fill=255 if paint else 0)
    def put(s, T, x, y, c, anchor='m'): ox = {'l': 0, 'm': T.width // 2, 'r': T.width}[anchor]; p = (int(x * K - ox), int(y * K - T.height // 2)); s.im.paste(Image.new('RGB', T.size, c), p, T); s.al.paste(Image.new('L', T.size, 0), p, T.point(lambda a: 255 if a > 127 else 0))
    def text(s, x, y, t, fn, size, c, anchor='m', rot=0, stretch=1.0, flip=False, track=0):
        f = ImageFont.truetype(F + fn, int(size * K)); w = sum(f.getlength(q) + track * K for q in t) - track * K; T = Image.new('L', (int(w) + int(size * K), int(size * K * 1.5)), 0); D = ImageDraw.Draw(T); q = size * K * .4
        for h in t: D.text((q, T.height / 2), h, font=f, fill=255, anchor='lm'); q += f.getlength(h) + track * K
        T = T.crop(T.getbbox()); T = T.resize((max(1, int(T.width * stretch)), T.height), Image.LANCZOS)
        if flip: T = T.transpose(Image.FLIP_TOP_BOTTOM)     # the top of the atlas is laid out mirrored
        s.put(T.rotate(rot, expand=True, resample=Image.BICUBIC) if rot else T, x, y, c, anchor)
    def bird(s, x, y, size, c, rot=0, flip=False, mirror=False):
        """The cormorant from tools/brands/emblems.json, `size` pixels across."""
        n = int(size * K * 1.06); T = Image.new('L', (n * 2, n * 2), 0); D = ImageDraw.Draw(T); k = size * K
        for q in json.load(open(os.path.join(HERE, '../../brands/emblems.json')))['skarv']:
            for l, v in [(q['out'], 255)] + [(h, 0) for h in q['holes']]: D.polygon([(n + a * k * (-1 if mirror else 1), n - b * k) for a, b in l], fill=v)
        T = T.resize((n, n), Image.LANCZOS); T = T.transpose(Image.FLIP_TOP_BOTTOM) if flip else T; s.put(T.rotate(rot, expand=True, resample=Image.BICUBIC) if rot else T, x, y, c)
    def plate(s, cx, cy, w, h, number, base, band):
        """Door plate: name of the event, number, series."""
        x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2; white, black = (236, 236, 232), (15, 15, 17); s.rect(x0 - 8, y0 - 8, x1 + 8, y1 + 8, black, 6); s.rect(x0, y0, x1, y1, white, 3); s.rect(x0, y0, x1, y0 + 48, base); s.text(cx, y0 + 25, 'RALLY SKOGSLANDET', SB, 36, white, track=3); s.text(cx, y0 + 48 + (h - 48 - 38) / 2, number, XB, h * .80, black, stretch=1.12); s.rect(x0, y1 - 38, x1, y1, band); s.text(cx, y1 - 18, 'GRUS SERIEN', SB, 30, black, track=6)
    def dial(s, cx, cy, r, n, sub, lab, unit, red=None, size=.24, a0=225, a1=-45, face=(16, 17, 19), ink=(236, 236, 228)):
        B = lambda k: [(cx - k) * K, (cy - k) * K, (cx + k) * K, (cy + k) * K]; s.d.rectangle(B(r * 1.10), fill=face); s.v.rectangle(B(r * 1.10), fill=0); pt = lambda a, k: ((cx + math.cos(math.radians(a)) * r * k) * K, (cy - math.sin(math.radians(a)) * r * k) * K)
        if red: s.d.arc(B(r * .97), -(a0 + (a1 - a0) * red), -a1, fill=(200, 22, 16), width=int(r * .07 * K))
        for i in range(n * sub + 1): a = a0 + (a1 - a0) * i / (n * sub); m = i % sub == 0; s.d.line([pt(a, .97), pt(a, .80 if m else .88)], fill=ink, width=int((r * .030 if m else r * .014) * K))
        for i, t in enumerate(lab): s.text(*[c / K for c in pt(a0 + (a1 - a0) * i / (len(lab) - 1), .62)], t, SB, r * size, ink)
        s.text(cx, cy + r * .42, unit, SM, r * .17, tuple(int(q * .8) for q in ink))
    def chips(s, r, n, fx, fy, s0=.5, s1=1.8, c=(96, 94, 90)):
        """Stone chips: n small rags where fx() and fy() say."""
        for _ in range(n): x, y, q = fx(), fy(), r.uniform(s0, s1); a = r.uniform(0, 6.28, 6); a.sort(); s.d.polygon([((x + math.cos(t) * q * r.uniform(.5, 1.2)) * K, (y + math.sin(t) * q * r.uniform(.5, 1.2)) * K) for t in a], fill=c)
    def save(s, out, crew=None, quality=88, check=None):
        im = s.im.resize((W, W), Image.LANCZOS); a = s.al.resize((W, W), Image.BOX).point(lambda q: s.solid if q > 127 else VINYL); im.putalpha(a)
        if crew: import crew as C; C.paint(im, crew[0], **crew[1])
        im.save(out, quality=quality, method=6, exact=True, alpha_quality=100); print('livery', os.path.getsize(out) // 1024, 'KB')
        if check: im.convert('RGB').resize((2048, 2048), Image.LANCZOS).save(check)
