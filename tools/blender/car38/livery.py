"""Livery of number 38. The copperhead lies in dry leaves and trusts its coat: hourglass bands, narrow over the spine and broad on the flanks, chestnut on
copper, each with a pale edge. So does this car; below the line it is the cream of the belly. Run from the root of the repository:
python tools/blender/car38/livery.py public/assets/car/car38.webp"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'harlan'), os.path.dirname(HERE)]
import shape as S
from body import A, BASE, DARK, SIGNAL, THIRD
from interior import DIALS
from paint import *
from parts import PLATE_UV
RUST = (176, 82, 28); NUT = (74, 28, 13); BELLY = (228, 216, 186); NIGHT = (18, 15, 14); L = Livery(S, A, RUST); lay = L.lay
CREW = dict(number='38', driver=dict(name='J. PRUITT', style='bars', colors=(BELLY, RUST, NUT, NUT), ink=NIGHT, band=RUST, bandink=BELLY, strip=NUT, stripink=BELLY, skin=(216, 172, 146), iris=(74, 92, 68)), codriver=dict(name='L. VANCE', style='blade', colors=(NUT, BELLY, RUST, BELLY), ink=NIGHT, numberink=BELLY, chinink=BELLY, band=RUST, bandink=BELLY, skin=(196, 146, 118), iris=(64, 46, 30), down=1.))
BANDS = [1.900, 1.330, .690, -.330, -.960, -1.560, -2.130]
belly = lambda x: .500 + .012 * x - .050 * smooth(-.7, -2.2, x) * -1     # upper edge of the cream, it rises to the tail
def bands(area, x, s, clip):
    """Hourglass bands across the car. s: way from the spine, 0 on top, 1 at the lower end of a band."""
    s = np.clip(s, 0, 1.4)
    for m in BANDS: w = .048 + .125 * smooth(.05, .72, s) - .060 * smooth(.80, 1.02, s); lean = m - .10 * s; d = hi(np.abs(x - lean) - w, (s - 1.) * .55, clip, -2.262 - x); lay(area, d - .016, BELLY); lay(area, d, NUT)
for k in ('left', 'right', 'top', 'front', 'rear'):
    area, (x, y, z) = L.region(k)
    if k in ('left', 'right'):
        s = .62 + .38 * (.96 - z) / .40; bands(area, x, s, np.abs(x) - 9); b = belly(x); lay(area, z - b, BELLY); lay(area, slab(z - b, .010, .020), NUT); lay(area, hi(z - (S.sill(x) + .010), np.abs(x) - .80), NUT)
    if k == 'top': bands(area, x, y / .84 * .62, .60 - z)
    if k in ('front', 'rear'): bands(area, x, .62 + .38 * (.96 - z) / .40, x * 0 - 9)     # the same bands go on round the corners
    if k == 'front': lay(area, z - belly(2.0), BELLY); lay(area, slab(z - belly(2.0), .010, .020), NUT); lay(area, z - .246, NUT)
    if k == 'rear': lay(area, z - belly(-2.3), BELLY); lay(area, slab(z - belly(-2.3), .010, .020), NUT)
a, gx, gy = L.panel('blade', -.02, .0, .46, 1.68); lay(a, gx * 0 - 1, NUT); lay(a, .600 - np.abs(gy - .84), RUST); lay(a, slab(np.abs(gy - .84), .590, .604), BELLY)
L.ink()
for k in ('left', 'right'):
    r = k == 'right'; up = -1 if r else 1; X = lambda x: L.at(k, x, 0, 0)[0]; Z = lambda z: L.at(k, 0, 0, z)[1]; T = lambda x, z, *q, **o: L.text(X(x), Z(z), *q, **o)
    L.door(k, .460, -.080, .420, .740, '38', head=RUST); T(.0, .288, 'GRUSKRAFT    VINTERSOL    HJULSPOR', SB, 34, BELLY, track=4)
    T(-.080, .862, 'J. PRUITT   L. VANCE', SB, 32, BELLY, track=2, rot=1.4 * up); T(-.330, .440, 'KORPILA', BB, 62, NUT, shear=SLANT); L.maker(X(.985), Z(.858), 'HARLAN', 34, BELLY, rot=-1.5 * up); T(1.790, .404, 'ÅSKA', BC, 54, NUT); L.signs(k, (.760, .640), ((.68, .260), (-.70, .268)))
    T(-1.900, .500, 'BOREAL OIL', BC, 46, NUT)
xy = lambda x, y: L.at('top', x, y, 0); T = lambda x, y, *q, **o: L.text(*xy(x, y), *q, **o)
T(-.660, 0, '38', XB, 300, BELLY, rot=-90, flip=True); T(1.720, 0, 'GRUS', XB, 92, BELLY, rot=90, flip=True, track=8)
x0, _ = xy(.210, 0); x1, _ = xy(.010, 0); L.rect(x0, xy(0, .62)[1], x1, xy(0, -.62)[1], NUT); L.maker(*xy(.116, 0), 'HARLAN', 74, BELLY, rot=90, flip=True)
for q in (1, -1): L.emblem(*xy(.114, .310 * q), 25, AMBER, rot=90, flip=True); T(.106, .445 * q, 'GRUS', XB, 32, BELLY, rot=90, flip=True)
b = L.at('blade', -2.245, 0, 0); L.text(*b, 'BOREAL OIL', BB, 128, BELLY, rot=-90, flip=True, track=20, shear=-SLANT)
fr = lambda y, z: L.at('front', 0, y, z); rr = lambda y, z: L.at('rear', 0, y, z); sq = lambda q: 1 / q
L.text(*rr(-.460, .490), 'KORPILA', BB, 58, NUT, stretch=sq(A.sqr)); L.text(*rr(.460, .490), 'VINTERSOL', SB, 38, NUT, stretch=sq(A.sqr)); L.text(*rr(0, .490), 'BETHEL FORGE, OHIO', SB, 22, NUT, stretch=sq(A.sqr), track=2); L.text(*rr(-.375, .690), 'HJULSPOR', SB, 25, BELLY, stretch=sq(A.sqr), track=2); L.text(*rr(.375, .690), 'GRUSKRAFT', SB, 25, BELLY, stretch=sq(A.sqr), track=2)
for q in (1, -1): L.text(*fr(.350 * q, .482), 'KORPILA' if q > 0 else 'VINTERSOL', SB, 28, NUT, stretch=sq(A.sqf), track=2)
L.plates(PLATE_UV, 'BTF  038'); D = DIALS
L.dial(D['oil'], 0, 100, 50, 10, 'OIL', (0, 18), face=(226, 216, 190), mark=(26, 20, 16)); L.dial(D['water'], 100, 260, 80, 20, 'H2O', (225, 260), face=(226, 216, 190), mark=(26, 20, 16)); L.dial(D['fuel'], 0, 4, 2, .5, 'FUEL', (0, .7), lambda v: {0: 'E', 2: '1/2', 4: 'F'}[int(v)], face=(226, 216, 190), mark=(26, 20, 16))
for p, c in ((BASE, RUST), (SIGNAL, AMBER), (DARK, NIGHT), (THIRD, BELLY)): u, v = p([0], 0, 0)[0]; L.flat((u, v), c)
w_ = L.near_wheels; L.chips(38, [('front', 420, lambda x, y, z: .5 * (z < .54) + .2)] + [(k, 520, lambda x, y, z: .8 * w_(x, z) + .5 * (z < .32) + .25 * (x > 1.8)) for k in ('left', 'right')] + [('top', 150, lambda x, y, z: 1. * (x > 1.65))])
L.finish(S.ATLAS, CREW)
if __name__ == '__main__': L.save(sys.argv[1])
