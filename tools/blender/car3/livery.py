"""Livery of number 3. Kogarashi is the first cold wind of winter, the one that comes down from the mountain and takes the leaves: a raster of signal
red falls over pearl white from the air boxes to the front wheel, closed at the tail, line by line thinner towards the nose. Drawn with a ruler, the way
works teams did it in 1985. Run from the root of the repository: python tools/blender/car3/livery.py public/assets/car/car3.webp"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'oroshi'), os.path.dirname(HERE)]
import shape as S
from body import A, BASE, DARK, SIGNAL, TITAN as TITAN_UV
from interior import DIALS
from paint import *
from parts import PLATE_UV
L = Livery(S, A, PEARL); lay = L.lay
CREW = dict(number='3', driver=dict(name='G. HAYASE', style='bars', colors=(PEARL, RED, BLACK, RED), ink=BLACK, chinink=BLACK, band=PEARL, bandink=BLACK, strip=RED, stripink=WHITE, skin=(204, 160, 128), iris=(48, 32, 22)), codriver=dict(name='N. TOKIWA', style='arrow', colors=(RED, PEARL, BLACK, PEARL), ink=WHITE, band=PEARL, bandink=BLACK, skin=(208, 166, 136), iris=(40, 28, 20), down=1.))
FALL, PITCH, FIRST, LINES = .40, .0620, .335, 11; COS = 1 / math.hypot(1, FALL)     # slope of the wind, distance of the lines, end of the closed red, number of lines
def raster(x, z, k=1.):
    """Distance to the red: closed below the first line, then bands of equal distance, each thinner than the last."""
    n = (z + FALL * x) * COS; out = n - FIRST
    for i in range(LINES): c = FIRST + PITCH * (i + .92); out = np.minimum(out, np.abs(n - c) - PITCH * .5 * (.80 - .068 * i) * k)
    return out
def design(k):
    area, (x, y, z) = L.region(k)
    if k in ('left', 'right'):
        lay(area, hi(raster(x, z), x - 1.70), RED); n = (z + FALL * x) * COS; lay(area, hi(slab(n, FIRST - .058, FIRST - .044), x - 1.70), PEARL)
        lay(area, hi(np.abs(x + 1.235 + .14 * (z - 1.12)) - .345, slab(z, 1.040, 1.200)), PEARL)     # field for the name on the air box
        lay(area, hi(z - (S.sill(x) + .012), np.abs(x) - .93), BLACK); lay(area, hi(slab(z, S.sill(x) + .012, S.sill(x) + .022), np.abs(x) - .93), PEARL)
        lay(area, hi(z - .322, x - 5), BLACK) if 0 else None
    if k == 'top':
        e = S.ridge(x); on = hi(.90 - x, .60 - z); lay(area, hi(y - e - .002, on), RED)       # the fold of the bonnet, with two lines that follow it
        for a, b in ((.018, .030), (.046, .054), (.071, .076)): lay(area, hi(slab(y - e, a, b), on), RED)
        # The bands run on over the roof as straight lines across it, thinnest at the front
        for i in range(6): c = -.700 + .075 * i; lay(area, hi(np.abs(x - c) - (.026 - .0042 * i), 1.20 - z, lo(y - .455, -.60 - x)), RED)
        lay(area, hi(x + 1.60, .5 - z, lo(y - .458, x + 1.812) * -1 * 0 - 1), RED); lay(area, hi(.455 - y, -1.812 - x, x + .60, y - .765), PEARL)
    if k == 'front': lay(area, hi(y - (S.ridge(x) + .002), .600 - z), RED); lay(area, z - .262, BLACK); lay(area, slab(z, .268, .276), RED)
    if k == 'rear':
        lay(area, z * 0 - 1, RED); lay(area, z - .5, BLACK)
        for i in range(5): c = .640 - .026 * i; lay(area, np.abs(z - c) - (.0095 - .0016 * i), PEARL)
for k in ('left', 'right', 'top', 'front', 'rear'): design(k)
# Wing: the blade red with the lines of the tail, the fins white with the falling lines
def panel_(k, x0, y0, w, h):
    u, v = A.at[k]; a = (slice(int(v * W + y0 * M), int(v * W + (y0 + h) * M)), slice(int(u * W + x0 * M), min(W, int(u * W + (x0 + w) * M)))); gy, gx = np.mgrid[0:a[0].stop - a[0].start, 0:a[1].stop - a[1].start] / M; return a, gx + x0, gy + y0
a, gx, gy = panel_('blade', .06, -.125, .36, 1.25); lay(a, gx * 0 - 1, RED); lay(a, slab(gx, .108, .116), PEARL)
for k in ('plateL', 'plateR'):
    a, gx, gy = panel_(k, .02, -.045 if k == 'plateL' else -.035, .64, .385); X, Z = (-1.40 - gx if k == 'plateL' else gx - 2.08), 1.46 - gy; lay(a, gx * 0 - 1, PEARL); q = (Z + FALL * X) * COS
    for i in range(4): lay(a, hi(np.abs(q - (.470 + .032 * i)) - (.0125 - .0027 * i)), RED)
L.ink()
for k in ('left', 'right'):
    r = k == 'right'; up = -1 if r else 1; X = lambda x: L.at(k, x, 0, 0)[0]; Z = lambda z: L.at(k, 0, 0, z)[1]; T = lambda x, z, *q, **o: L.text(X(x), Z(z), *q, **o)
    L.door(k, .470, -.060, .430, .745, '3', head=RED); fall = math.degrees(math.atan(FALL)) * -up
    # The air box carries the name of the oil on a white field that the raster leaves free
    T(-1.235, 1.120, 'KORPILA', BB, 150, WHITE if 0 else BLACK, shear=SLANT); T(-.480, .455, 'BOREAL OIL', BC, 72, WHITE)
    T(1.760, .475, 'ÅSKA', BC, 62, BLACK); T(.02, .300, 'GRUSKRAFT    VINTERSOL    HJULSPOR', SB, 36, PEARL, track=4, rot=-1.1 * -up)
    L.poly([(X(x), Z(z)) for x, z in ((.100, .8180), (-.390, .8455), (-.390, .8875), (.100, .8600))], PEARL); T(-.145, .853, 'G. HAYASE   N. TOKIWA', SB, 33, BLACK, track=2, rot=3.2 * up); L.maker(X(1.080), Z(.775), 'KOGARASHI', 34, BLACK, rot=3 * up); L.signs(k, (.800, .690), ((.66, .280), (-.66, .300)))
    T(-1.735, .735, 'VINTERSOL', SB, 38, WHITE)
xy = lambda x, y: L.at('top', x, y, 0); T = lambda x, y, *q, **o: L.text(*xy(x, y), *q, **o)
T(-.150, .300, '3', XB, 250, BLACK, rot=-90, flip=True) if 0 else None
T(1.125, 0, 'GRUS', XB, 84, WHITE, rot=90, flip=True, track=8)
x0, _ = xy(.245, 0); x1, _ = xy(.085, 0); L.rect(x0, xy(0, .58)[1], x1, xy(0, -.58)[1], BLACK); L.maker(*xy(.128, 0), 'OROSHI', 60, WHITE, rot=90, flip=True)
for q in (1, -1): L.emblem(*xy(.126, .215 * q), 24, RED, rot=90, flip=True); T(.118, .340 * q, 'GRUS', XB, 34, WHITE, rot=90, flip=True); T(1.55, .490 * q, 'HJULSPOR', SB, 34, BLACK, rot=90, flip=True) if 0 else None
b = L.at('blade', -1.715, 0, 0); L.text(*b, 'GRUS SERIEN', BB, 128, WHITE, rot=-90, flip=True, track=16, shear=-SLANT)
for k in ('plateL', 'plateR'): L.text(*L.at(k, -1.890, 0, 1.385), '3', XB, 104, BLACK)
fr = lambda y, z: L.at('front', 0, y, z); rr = lambda y, z: L.at('rear', 0, y, z); sq = lambda q: 1 / q
L.text(*rr(-.500, .745), 'KORPILA', BB, 46, WHITE, stretch=sq(A.sqr)); L.text(*rr(.500, .745), 'ÅSKA', BC, 50, WHITE, stretch=sq(A.sqr))
L.maker(*rr(0, .800), 'KUDARI DE KATSU.', 17, WHITE, stretch=sq(A.sqr))
for q in (1, -1): L.text(*fr(q * .640, .455), 'GRUS' if q > 0 else 'ÅSKA', XB if q > 0 else BC, 27, BLACK, stretch=sq(A.sqf)) if 0 else None
L.plates(PLATE_UV, 'KZM  003')
# ---- Faces of the dials: black, white marks, a red field where it hurts ----
def dial(key, lo_, hi_, step, minor, name, red, fmt=str, big_=False):
    cx, cy, r = DIALS[key]; k = 4; n = int(r * 2.1 * k); m = n / 2; I = Image.new('RGB', (n, n), (9, 9, 10)); d = ImageDraw.Draw(I); R = r * k; ang = lambda v: math.radians(225 - 270 * (v - lo_) / (hi_ - lo_)); p = lambda v, q: (m + math.cos(ang(v)) * R * q, m - math.sin(ang(v)) * R * q)
    d.arc((m - R * .90, m - R * .90, m + R * .90, m + R * .90), -math.degrees(ang(red[0])), -math.degrees(ang(red[1])), fill=(200, 24, 22), width=int(R * .08)); q = lo_
    while q <= hi_ + 1e-6: d.line([p(q, .93), p(q, .80)], fill=(200, 200, 194), width=int(R * .012)); q += minor
    q = lo_; f = ImageFont.truetype(F + SB, int(R * (.21 if big_ else .27)))
    while q <= hi_ + 1e-6: d.line([p(q, .93), p(q, .72)], fill=(236, 236, 230), width=int(R * .028)); d.text(p(q, .55), fmt(q), font=f, fill=(236, 236, 230), anchor='mm'); q += step
    d.text((m, m + R * .34), name, font=ImageFont.truetype(F + SB, int(R * (.12 if big_ else .19))), fill=(190, 190, 184), anchor='mm'); I = I.resize((n // k, n // k), Image.LANCZOS); o = (int(cx - n / k / 2), int(cy - n / k / 2)); L.im.paste(I, o); L.vm.paste(Image.new('L', I.size, 255), o)
i_ = lambda v: str(int(round(v))); d1 = lambda v: ('%.1f' % v).rstrip('0').rstrip('.') or '0'
dial('tach', 0, 10, 1, .2, 'x1000 r/min', (8.4, 10), i_, True); dial('boost', 0, 3, 1, .25, 'BAR', (2.4, 3), i_); dial('blower', 0, 2, 1, .25, 'COMP', (1.6, 2), i_); dial('oil', 0, 10, 5, 1, 'OIL', (0, 1.6), i_); dial('water', 40, 130, 30, 10, 'WATER', (108, 130), i_); dial('fuel', 0, 5, 1, .5, 'FUEL', (0, .9), i_); dial('temp', 50, 170, 40, 10, 'OIL C', (140, 170), i_)
for p, c in ((BASE, PEARL), (SIGNAL, RED), (DARK, BLACK), (TITAN_UV, TITAN)): u, v = p([0], 0, 0)[0]; L.flat((u, v), c)
w_ = L.near_wheels; L.chips(3, [('front', 380, lambda x, y, z: .5 * (z < .56) + .2)] + [(k, 480, lambda x, y, z: .8 * w_(x, z) + .5 * (z < .36) + .25 * (x > 1.7)) for k in ('left', 'right')] + [('top', 140, lambda x, y, z: 1. * (x > 1.55))])
L.finish(S.ATLAS, CREW)
if __name__ == '__main__': L.save(sys.argv[1])
