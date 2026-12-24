"""Livery of number 8. A ragot is a young boar that has just lost its stripes, so this car still wears three: earth brown, chalk and ochre on burnt
orange. They come out of the lamp, run along the shoulder over the door and the air intake and close round the rear wheel like the year rings of
a tree. Run from the root of the repository: python tools/blender/car8/livery.py public/assets/car/car8.webp"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'causse'), os.path.dirname(HERE)]
import shape as S
from body import A, BASE, DARK, SECOND, THIRD
from interior import DIALS
from paint import *
from parts import PLATE_UV
L = Livery(S, A, ORANGE); lay = L.lay
CREW = dict(number='8', driver=dict(name='J. COSTERASTE', style='split', colors=(CHALK, ORANGE, EARTH, OCHRE), ink=EARTH, chinink=EARTH, band=EARTH, bandink=CHALK, strip=ORANGE, stripink=WHITE, skin=(206, 160, 130), iris=(60, 40, 24)), codriver=dict(name='A. VAYSSADE', style='bars', colors=(EARTH, CHALK, ORANGE, OCHRE), ink=CHALK, band=OCHRE, bandink=EARTH, skin=(210, 166, 138), iris=(62, 74, 60), down=1.))
def rings(x, z):
    """Distance from the middle of the rear wheel; in front of it the rings run on as straight lines, and from the door forward they fall towards the lamp."""
    drop = np.clip(x - .30, 0, None); fall = .118 * drop ** 1.5; return np.hypot(np.minimum(x + S.WB, 0), np.maximum(z + fall - .345, 0))
STRIPES = ((.428, .478, EARTH), (.487, .508, CHALK), (.517, .531, OCHRE))
def design(k):
    area, (x, y, z) = L.region(k)
    if k in ('left', 'right'):
        n = rings(x, z); end = hi(x - 1.70, .20 - z)
        for a, b, c in STRIPES: lay(area, hi(slab(n, a, b), end), c)
        lay(area, hi(z - (S.sill(x) + .010), np.abs(x - .09) - .72), EARTH); lay(area, hi(slab(z, S.sill(x) + .010, S.sill(x) + .019), np.abs(x - .09) - .72), CHALK)
    if k == 'top':
        e = S.ridge(x); lay(area, hi(y - e + .030, .88 - x, .60 - z), EARTH)          # the raised middle of the bonnet, dull against the sun
        for a, b, c in ((-.018, -.004, CHALK), (.004, .012, OCHRE)): lay(area, hi(slab(y - e, a, b), .88 - x, .60 - z), c)
        w = .400 + .05 * np.clip(x + .2, -1, 1); on = hi(1.20 - z, x - .30); lay(area, hi(y - w, on), EARTH); lay(area, hi(slab(y, w + .014, w + .036), on), CHALK); lay(area, hi(slab(y, w + .048, w + .060), on), OCHRE)
    if k == 'front': lay(area, hi(z - .262), EARTH)
    if k == 'rear':
        lay(area, hi(y - .585, slab(z, .632, .935)), EARTH)
        for a, b, c in ((.594, .604, CHALK), (.580, .586, OCHRE)): lay(area, hi(slab(z, a, b), y - .60), c)
for k in ('left', 'right', 'top', 'front', 'rear'): design(k)
a, gx, gy = L.panel('blade', -.03, .12, .36, 1.12); lay(a, gx * 0 - 1, EARTH); lay(a, slab(gx, .200, .208), CHALK); lay(a, slab(gx, .216, .220), OCHRE)
L.ink()
for k in ('left', 'right'):
    r = k == 'right'; up = -1 if r else 1; X = lambda x: L.at(k, x, 0, 0)[0]; Z = lambda z: L.at(k, 0, 0, z)[1]; T = lambda x, z, *q, **o: L.text(X(x), Z(z), *q, **o)
    L.door(k, .445, -.105, .392, .742, '8', head=ORANGE)
    L.emblem(X(-.300), Z(.545), 82, EARTH); T(-.300, .420, 'CAUSSE', XB, 40, EARTH, track=1)
    T(.010, .300, 'GRUSKRAFT    VINTERSOL    HJULSPOR', SB, 40, CHALK, track=4); T(.050, .795, 'J. COSTERASTE   A. VAYSSADE', SB, 33, CHALK, track=2)
    L.signs(k, (.640, .655), ((.52, .275), (-.42, .285)))
xy = lambda x, y: L.at('top', x, y, 0); T = lambda x, y, *q, **o: L.text(*xy(x, y), *q, **o)
T(-.690, 0, 'BOREAL OIL', XB, 86, CHALK, rot=-90, flip=True, track=4); T(1.115, 0, 'GRUS', XB, 96, CHALK, rot=90, flip=True, track=8); T(-1.180, 0, '8', XB, 210, ORANGE, rot=-90, flip=True)
x0, _ = xy(.360, 0); x1, _ = xy(.220, 0); L.rect(x0, xy(0, .56)[1], x1, xy(0, -.56)[1], CHALK); L.maker(*xy(.306, 0), 'CAUSSE', 58, EARTH, rot=90, flip=True, track=6)
for q in (1, -1): L.emblem(*xy(.306, .215 * q), 25, ORANGE, rot=90, flip=True); T(.300, .355 * q, 'GRUS', XB, 34, EARTH, rot=90, flip=True)
b = L.at('blade', -1.462, 0, 0); L.text(*b, 'GRUS SERIEN', BB, 112, CHALK, rot=-90, flip=True, track=14)
fr = lambda y, z: L.at('front', 0, y, z); rr = lambda y, z: L.at('rear', 0, y, z); sq = lambda q: 1 / q
L.text(*rr(0, .545), 'KORPILA     ÅSKA     VINTERSOL', SB, 34, CHALK, stretch=sq(A.sqr), track=3); L.text(*fr(0, .700), 'PETIT. PAS GENTIL.', BRAND, 17, CHALK, stretch=sq(A.sqf))
for q in (1, -1): L.text(*fr(.275 * q, .500), 'ÅSKA' if q > 0 else 'GRUS', BC if q > 0 else XB, 32, CHALK, stretch=sq(A.sqf))
L.plates(PLATE_UV, 'PYR  008')
D = DIALS; L.dial(D['tach'], 0, 8, 1, .2, 'x1000 tr/min', (7.2, 8), big_=True); L.dial(D['boost'], 0, 3, 1, .1, 'TURBO  bar', (2.5, 3), big_=True); L.dial(D['oil'], 0, 10, 5, 1, 'HUILE', (0, 1.6)); L.dial(D['water'], 40, 130, 30, 10, 'EAU', (108, 130)); L.dial(D['fuel'], 0, 5, 1, .5, 'ESSENCE', (0, .9)); L.dial(D['temp'], 50, 170, 40, 10, 'HUILE C', (140, 170))
for p, c in ((BASE, ORANGE), (SECOND, EARTH), (DARK, BLACK), (THIRD, CHALK)): u, v = p([0], 0, 0)[0]; L.flat((u, v), c)
w_ = L.near_wheels; L.chips(8, [('front', 380, lambda x, y, z: .5 * (z < .56) + .2)] + [(k, 520, lambda x, y, z: .8 * w_(x, z) + .5 * (z < .36) + .25 * (x > 1.6)) for k in ('left', 'right')] + [('top', 140, lambda x, y, z: 1. * (x > 1.45))])
L.finish(S.ATLAS, CREW)
if __name__ == '__main__': L.save(sys.argv[1])
