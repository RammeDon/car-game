"""Livery of number 12. A nowaki is the storm that parts the grass: signal red, and from the tail long pearl-white blades run forward into it, each to a
point of its own. The ridge of the bonnet is white like snow on a pass. Run from the root of the repository:
python tools/blender/car12/livery.py public/assets/car/car12.webp"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'oroshi'), os.path.dirname(HERE)]
import shape as S
from body import A
from paint import *
from parts import PLATE_UV
L = Livery(S, A, RED); lay = L.lay
CREW = dict(number='12', driver=dict(name='S. KUROGANE', style='blade', colors=(RED, PEARL, TITAN, WHITE), ink=WHITE, band=RED, bandink=WHITE, strip=BLACK, stripink=WHITE, skin=(206, 164, 132), iris=(44, 30, 22)), codriver=dict(name='A. MIZUHARA', style='split', colors=(PEARL, RED, BLACK, TITAN), ink=BLACK, chinink=BLACK, band=RED, bandink=WHITE, skin=(210, 168, 138), iris=(40, 28, 20), down=1.))
#          tip x, z,    rise, bend, length, half width at the root
BLADES = [(1.560, .215, .012, .00, 3.4, .070), (.790, .372, .055, .00, 2.6, .052), (.330, .452, .078, .02, 2.2, .050), (-.120, .528, .086, .05, 1.8, .056), (-.520, .612, .080, .08, 1.45, .060), (-.980, .735, .060, .06, 1.10, .058)]
def blades(x, z, grow=0., shift=0.):
    out = np.full(x.shape, 9.)
    for xt, zt, rise, bend, l, h in BLADES: t = np.clip((xt - shift - x) / l, 0, 1.4); c = zt + rise * (xt - x) + bend * t * t; out = np.minimum(out, np.maximum(np.abs(z - c) - h * t ** .85 - grow, x - xt + shift))
    return out
def design(k):
    area, (x, y, z) = L.region(k)
    if k in ('left', 'right'):
        # Behind the rear wheel the blades run together and fall to the line of the bumper
        crest = z - np.interp(x, [-2.02, -1.86, -1.62, -1.36], [.655, .672, .770, .900]); foot = np.interp(x, [-1.92, -1.74], [.632, .664]); full = lambda g: hi(x + 1.60 + .5 * (z - .60) - g, z - foot)
        lay(area, hi(lo(blades(x, z, .010, .10), full(.02)), crest - .010), TITAN); lay(area, hi(lo(blades(x, z, -.001), full(0)), crest), PEARL); lay(area, hi(slab(z, foot + .002, foot + .0145), x + 1.70), RED); lay(area, hi(slab(z, .646, .654), x + 1.74), PEARL); lay(area, hi(z - (S.sill(x) + .020), np.abs(x) - .93), BLACK)
    if k == 'top':
        e = S.ridge(x); on = hi(.94 - x, .60 - z); lay(area, hi(y - e - .004, on), PEARL); lay(area, hi(-(y - e - .022), y - e - .030, on), PEARL)
        # Roof: the same blades run over the edge of the roof from the back, the number between them
        for a, b, w in ((-.05, .560, .030), (-.34, .455, .026)): t = np.clip((a - x) / 1.0, 0, 1.3); lay(area, hi(np.abs(y - b - .02 * t) - w * t, x - a, 1.18 - z), PEARL)
        lay(area, hi(y - (.095 + (x + 2.16) * .70), x + 1.68), PEARL)
    if k == 'front': lay(area, hi(y - (S.ridge(x) + .001) * 1.0, .585 - z), PEARL); lay(area, z - .245, BLACK); c = y - .60 - (z - .24) * .55; lay(area, hi(-c, z - .47, .245 - z), PEARL); lay(area, hi(-(c + .030), c + .018, z - .47, .245 - z), PEARL)
    if k == 'rear': lay(area, hi(z - .632, .30 - z), PEARL); lay(area, hi(-(z - .646), z - .654), PEARL); lay(area, hi(y - .110, .985 - z, 1.8 + x), PEARL)
for k in ('left', 'right', 'top', 'front', 'rear'): design(k)
# Wing: white blade on red, dark end plates
def panel_(k, w, h): u, v = A.at[k]; a = (slice(int(v * W), int(v * W + h * M)), slice(int(u * W), min(W, int(u * W + w * M)))); gy, gx = np.mgrid[0:a[0].stop - a[0].start, 0:a[1].stop - a[1].start] / M; return a, gx, gy
a, gx, gy = panel_('blade', .37, 1.56); lay(a, gx * 0 - 1, RED); lay(a, hi(.27 - gx), PEARL)
for k in ('plateL', 'plateR'): a, gx, gy = panel_(k, .45, .30); lay(a, gx * 0 - 1, BLACK); X = -1.79 - gx if k == 'plateL' else gx - 2.23; Z = 1.53 - gy; q = X * .30 + Z; lay(a, slab(q, .700, .722), RED); lay(a, slab(q, .737, .744), PEARL)
L.ink()
for k in ('left', 'right'):
    r = k == 'right'; L.door(k, .560, .010, .560, .850, '12'); X = lambda x: L.at(k, x, 0, 0)[0]; Z = lambda z: L.at(k, 0, 0, z)[1]; T = lambda x, z, *q, **o: L.text(X(x), Z(z), *q, **o); up = -1 if r else 1
    T(-.660, .755, 'KORPILA', BB, 104, WHITE, shear=SLANT); T(-1.88, .800, 'BOREAL', BC, 58, WHITE); T(1.800, .505, 'ÅSKA', BC, 64, WHITE)
    T(-.020, .281 + .002, 'GRUSKRAFT    VINTERSOL    HJULSPOR', SB, 38, PEARL, track=4, rot=-1.3 * -up)
    T(-.655, .905, 'S. KUROGANE   A. MIZUHARA', SB, 34, WHITE, track=2, rot=3.0 * up); L.maker(X(1.020), Z(.790), 'NOWAKI', 40, WHITE, rot=2.5 * up); L.signs(k, (.660 if 0 else .905, .455), ((.62, .285), (-.66, .310)))
xy = lambda x, y: L.at('top', x, y, 0); T = lambda x, y, *q, **o: L.text(*xy(x, y), *q, **o)
T(-.830, 0, '12', XB, 330, WHITE, rot=-90, flip=True); T(1.155, 0, 'GRUS', XB, 92, RED, rot=90, flip=True, track=10); L.emblem(*xy(-1.985, 0), 40, RED, rot=-90, flip=True) if 0 else None
x0, _ = xy(.240, 0); x1, _ = xy(.096, 0); L.rect(x0, xy(0, .56)[1], x1, xy(0, -.56)[1], BLACK); L.maker(*xy(.140, 0), 'OROSHI', 66, WHITE, rot=90, flip=True)
for q in (1, -1): L.emblem(*xy(.136, .225 * q), 25, RED, rot=90, flip=True); T(.126, .350 * q, 'GRUS', XB, 36, WHITE, rot=90, flip=True)
b = L.at('blade', -2.015, 0, 0); L.text(*b, 'KORPILA', BB, 150, WHITE, rot=-90, flip=True, track=26, shear=-SLANT)
for k in ('plateL', 'plateR'): L.text(*L.at(k, -2.02, 0, 1.392), '12', XB, 118, WHITE); L.emblem(*L.at(k, -1.915, 0, 1.36), 26, WHITE) if 0 else None
fr = lambda y, z: L.at('front', 0, y, z); rr = lambda y, z: L.at('rear', 0, y, z); sq = lambda q: 1 / q
L.text(*rr(-.31, .520), 'BOREAL OIL', BC, 54, RED, stretch=sq(A.sqr)); L.text(*rr(.33, .520), 'VINTERSOL', SB, 40, RED, stretch=sq(A.sqr)); L.maker(*rr(.44, .700), 'KUDARI DE KATSU.', 17, WHITE, stretch=sq(A.sqr)); L.text(*rr(-.52, .775), 'ÅSKA', BC, 42, WHITE, stretch=sq(A.sqr))
for q in (1, -1): L.text(*fr(q * .56, .640), 'ÅSKA' if q > 0 else 'GRUS', BC if q > 0 else XB, 27, WHITE, stretch=sq(A.sqf))
L.plates(PLATE_UV, 'KZM  012')
from body import BASE, DARK, SIGNAL
for p, c in ((BASE, RED), (SIGNAL, RED), (DARK, BLACK)): u, v = p([0], 0, 0)[0]; L.flat((u, v), c)
w_ = L.near_wheels; L.chips(12, [('front', 420, lambda x, y, z: .5 * (z < .56) + .2)] + [(k, 520, lambda x, y, z: .8 * w_(x, z) + .5 * (z < .36) + .25 * (x > 1.8)) for k in ('left', 'right')] + [('top', 160, lambda x, y, z: 1. * (x > 1.65))])
L.finish(S.ATLAS, CREW)
if __name__ == '__main__': L.save(sys.argv[1])
