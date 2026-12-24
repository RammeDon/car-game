"""Livery of number 33. Nagi is the calm between two winds, when the sea lies like a sheet of metal: titanium grey above, black below, between them one
red line, dead level round the whole car. Under it lie its reflections, each thinner and shorter than the last. Run from the root of the repository:
python tools/blender/car33/livery.py public/assets/car/car33.webp"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'oroshi'), os.path.dirname(HERE)]
import shape as S
from body import A, BASE, DARK, SIGNAL, TITAN as TITAN_UV
from paint import *
from parts import PLATE_UV
GREY = (122, 127, 134); L = Livery(S, A, GREY); lay = L.lay
CREW = dict(number='33', driver=dict(name='M. ASAGIRI', style='arrow', colors=(TITAN, BLACK, RED, WHITE), ink=WHITE, band=BLACK, bandink=WHITE, strip=RED, stripink=WHITE, skin=(210, 170, 140), iris=(42, 28, 20)), codriver=dict(name='Y. SHIRANUI', style='blade', colors=(BLACK, RED, TITAN, WHITE), ink=WHITE, band=RED, bandink=WHITE, skin=(202, 158, 126), iris=(46, 32, 22), down=1.))
Z0 = S.LEVEL - .004     # upper edge of the line: it lies right under the pressed edge of the door
#            z below, half thickness, from x, to x
MIRROR = [(.046, .0050, .840, -.800), (.076, .0040, .790, -.660), (.112, .0032, .720, -.560), (.154, .0025, .640, -.470), (.202, .0019, .560, -.390), (.256, .0014, .480, -.320)]
def design(k):
    area, (x, y, z) = L.region(k)
    if k in ('left', 'right'):
        sea = hi(z - Z0, x - 1.30); lay(area, sea, BLACK); lay(area, hi(slab(z, Z0 - .024, Z0), x - 1.36), RED)
        for d, h, a, b in MIRROR: c = (a + b) / 2; l = (a - b) / 2; t = np.clip(1 - (np.abs(x - c) / l) ** 6, 0, 1); lay(area, np.where(t > 0, np.abs(z - Z0 + d) - h * t ** .5, .02), RED if d < .10 else TITAN if 0 else RED)
        lay(area, hi(z - .232, 1.30 - x), BLACK); lay(area, hi(slab(z, .238, .246), 1.62 - x), RED)
        # End plates of the wing: black, a level line again
        fin = hi(1.012 - z, x + 1.66); lay(area, fin, BLACK); lay(area, hi(fin, slab(z, 1.108, 1.124)), RED); lay(area, hi(fin, slab(z, 1.096, 1.101)), RED)
    if k == 'top':
        e = S.ridge(x); on = hi(.84 - x, .55 - z); lay(area, hi(y - e + .002, on), BLACK); lay(area, hi(slab(y - e, .002, .012), on), RED); lay(area, hi(slab(y - e, .020, .024), on), RED)
        # One pair of level lines along the roof
        lay(area, hi(slab(y, .392, .408), 1.17 - z, np.abs(x + .52) - .62), BLACK); lay(area, hi(slab(y, .380, .385), 1.17 - z, np.abs(x + .52) - .62), RED)
    if k == 'front': lay(area, hi(y - S.ridge(x) + .002, .560 - z), BLACK); lay(area, hi(slab(y - S.ridge(x), .002, .012), .560 - z), RED); lay(area, z - .232, BLACK); lay(area, slab(z, .238, .246), RED)
    if k == 'rear':
        lay(area, z - Z0, BLACK); lay(area, slab(z, Z0 - .024, Z0), RED)
        for d, h, a, b in MIRROR[:0]: lay(area, np.abs(z - Z0 + d) - h, RED)
for k in ('left', 'right', 'top', 'front', 'rear'): design(k)
def panel_(k, x0, y0, w, h):
    u, v = A.at[k]; a = (slice(int(v * W + y0 * M), int(v * W + (y0 + h) * M)), slice(int(u * W + x0 * M), min(W, int(u * W + (x0 + w) * M)))); gy, gx = np.mgrid[0:a[0].stop - a[0].start, 0:a[1].stop - a[1].start] / M; return a, gx + x0, gy + y0
a, gx, gy = panel_('blade', .030, .010, .310, 1.54); lay(a, gx * 0 - 1, PEARL); lay(a, slab(gx, .098, .108), RED)
L.ink()
for k in ('left', 'right'):
    r = k == 'right'; up = -1 if r else 1; X = lambda x: L.at(k, x, 0, 0)[0]; Z = lambda z: L.at(k, 0, 0, z)[1]; T = lambda x, z, *q, **o: L.text(X(x), Z(z), *q, **o)
    L.door(k, .470, -.050, .388, .684, '33'); T(-.360, .610, 'KORPILA', BB, 108, WHITE, shear=SLANT); T(-.350, .455, 'BOREAL OIL', BC, 56, WHITE)
    T(1.752, .562, 'ÅSKA', BC, 46, BLACK); T(.02, .283, 'GRUSKRAFT    VINTERSOL    HJULSPOR', SB, 34, PEARL, track=4, rot=-.9 * -up)
    T(.020, .800, 'M. ASAGIRI   Y. SHIRANUI', SB, 34, WHITE, track=2); L.maker(X(.985), Z(.790), 'NAGI', 44, WHITE); L.signs(k, (.800, .640), ((.66, .262), (-.72, .270)))
    T(-1.800, .655, 'GRUS', XB, 44, WHITE); T(-1.990, 1.205, '33', XB, 104, WHITE)
xy = lambda x, y: L.at('top', x, y, 0); T = lambda x, y, *q, **o: L.text(*xy(x, y), *q, **o)
T(-.830, 0, '33', XB, 300, WHITE, rot=-90, flip=True); T(1.130, 0, 'GRUS', XB, 78, WHITE, rot=90, flip=True, track=10)
x0, _ = xy(.270, 0); x1, _ = xy(.105, 0); L.rect(x0, xy(0, .58)[1], x1, xy(0, -.58)[1], BLACK); L.maker(*xy(.150, 0), 'OROSHI', 62, WHITE, rot=90, flip=True)
for q in (1, -1): L.emblem(*xy(.148, .220 * q), 24, RED, rot=90, flip=True); T(.138, .345 * q, 'GRUS', XB, 34, WHITE, rot=90, flip=True)
b = L.at('blade', -2.035, 0, 0); L.text(*b, 'VINTERSOL', BB, 138, BLACK, rot=-90, flip=True, track=22, shear=-SLANT)
fr = lambda y, z: L.at('front', 0, y, z); rr = lambda y, z: L.at('rear', 0, y, z); sq = lambda q: 1 / q
L.text(*rr(-.500, .545), 'KORPILA', BB, 58, WHITE, stretch=sq(A.sqr)); L.text(*rr(.490, .545), 'BOREAL OIL', BC, 50, WHITE, stretch=sq(A.sqr)); L.text(*rr(0, .545), 'HJULSPOR', SB, 36, WHITE, stretch=sq(A.sqr))
L.maker(*rr(-.470, .680), 'KUDARI DE KATSU.', 17, WHITE, stretch=sq(A.sqr)); L.text(*rr(.480, .680), 'ÅSKA', BC, 36, WHITE, stretch=sq(A.sqr))
L.plates(PLATE_UV, 'KZM  033')
for p, c in ((BASE, GREY), (SIGNAL, RED), (DARK, BLACK), (TITAN_UV, TITAN)): u, v = p([0], 0, 0)[0]; L.flat((u, v), c)
w_ = L.near_wheels; L.chips(33, [('front', 400, lambda x, y, z: .5 * (z < .50) + .2)] + [(k, 480, lambda x, y, z: .8 * w_(x, z) + .5 * (z < .32) + .25 * (x > 1.8)) for k in ('left', 'right')] + [('top', 150, lambda x, y, z: 1. * (x > 1.65))])
L.finish(S.ATLAS, CREW)
if __name__ == '__main__': L.save(sys.argv[1])
