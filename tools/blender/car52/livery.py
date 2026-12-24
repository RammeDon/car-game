"""Livery of number 52. The pattern on the back of the snake that gave the car its name: dark diamonds, each in a pale frame, one behind the other from the
nose over the roof to the tail, and a smaller row of them along each flank; the rest is the green of old bottles. Run from the root of the repository:
python tools/blender/car52/livery.py public/assets/car/car52.webp"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'harlan'), os.path.dirname(HERE)]
import shape as S
from body import A, BASE, DARK, SIGNAL, THIRD
from interior import DIALS
from paint import *
from parts import PLATE_UV
BOTTLE = (20, 86, 57); PALE = (232, 222, 194); NIGHT = (15, 18, 17); L = Livery(S, A, BOTTLE); lay = L.lay
CREW = dict(number='52', driver=dict(name='C. STRICKLAND', style='blade', colors=(BOTTLE, PALE, AMBER, PALE), ink=NIGHT, numberink=PALE, band=PALE, bandink=BOTTLE, strip=NIGHT, stripink=AMBER, skin=(214, 168, 142), iris=(62, 88, 104)), codriver=dict(name='H. OKAFOR', style='split', colors=(PALE, BOTTLE, AMBER, NIGHT), ink=NIGHT, chinink=NIGHT, band=PALE, bandink=BOTTLE, skin=(112, 74, 52), iris=(38, 24, 18), down=1.))
def scale(a, b, half, high):
    """Diamond of the pattern: distance to its edge."""
    n = math.hypot(1 / half, 1 / high); return (np.abs(a) / half + np.abs(b) / high - 1) / n
def row(area, a, b, places, frame=.020, core=True):
    """places: (middle, half length, half height). Pale frame, dark diamond, a green one in it."""
    for m, l, h in places: d = scale(a - m, b, l, h); lay(area, d, PALE); lay(area, d + frame, NIGHT); (lay(area, d + frame + .30 * h, BOTTLE), lay(area, d + frame + .30 * h + .008, NIGHT) if 0 else None) if core else None
SPINE = [(2.020, .300, .300), (1.420, .300, .330), (.820, .300, .330), (-.190, .300, .400), (-.790, .300, .400), (-2.060, .300, .340), (-2.660, .300, .340)]
FLANK = [(.620 - .372 * i, .186, .150) for i in range(-1, 8)]
for k in ('left', 'right', 'top', 'front', 'rear'):
    area, (x, y, z) = L.region(k)
    if k in ('left', 'right'):
        row(area, x, z - .640 + .020 * x, FLANK, .013); lay(area, hi(slab(z - .020 * -x, .462, .474), x - .86, -.86 - x), PALE); lay(area, hi(slab(z - .020 * -x, .806, .818), x - .90, -2.44 - x) * 1., PALE)
        lay(area, hi(z - (S.sill(x) + .010), np.abs(x) - .84), PALE); lay(area, hi(z - .262, .96 - x), PALE); lay(area, hi(slab(z, .274, .280), 1.80 - x), AMBER)
    if k == 'top':
        row(area, x, y, SPINE, .024); edge = hi(.55 - z, -x * 0 - 9); w = np.interp(x, [-2.5, -1.8, -.8, .0, .8, 2.3], [.360, .360, .425, .425, .352, .322]); lay(area, hi(slab(y, w, w + .012), edge), PALE)
    if k == 'front': row(area, x, y, SPINE[:1], .024); lay(area, hi(slab(y, .322, .334), .60 - z), PALE); lay(area, z - .262, PALE); lay(area, slab(z, .274, .280), AMBER)
    if k == 'rear': lay(area, slab(z, .690, .712), PALE); lay(area, slab(z, .674, .680), AMBER); lay(area, hi(slab(y, .360, .372), .99 - z), PALE); row(area, z, y, [(1.12, .15, .17)], .02)
a, gx, gy = L.panel('blade', -.02, .0, .45, 1.84); lay(a, gx * 0 - 1, PALE); lay(a, slab(gx, .262, .274), BOTTLE)
for k, sg in (('plateL', 1), ('plateR', -1)):
    a, gx, gy = L.panel(k, -.015, .0, .54, .34); X_, Z_ = (-1.93 - gx if k == 'plateL' else gx - 2.46), 1.62 - gy; lay(a, gx * 0 - 1, BOTTLE); d = scale(X_ + 2.200, Z_ - 1.452, .190, .150); lay(a, d, PALE); lay(a, d + .014, NIGHT)
L.ink()
for k in ('left', 'right'):
    r = k == 'right'; up = -1 if r else 1; X = lambda x: L.at(k, x, 0, 0)[0]; Z = lambda z: L.at(k, 0, 0, z)[1]; T = lambda x, z, *q, **o: L.text(X(x), Z(z), *q, **o)
    L.door(k, .470, -.110, .470, .800, '52', head=BOTTLE); T(.0, .306, 'GRUSKRAFT    VINTERSOL    HJULSPOR', SB, 34, BOTTLE, track=4)
    T(-.130, .896, 'C. STRICKLAND   H. OKAFOR', SB, 32, PALE, track=2, rot=1.6 * up); T(-1.050, .905, 'KORPILA', BB, 66, PALE, shear=SLANT, rot=2 * up); L.maker(X(1.040), Z(.880), 'HARLAN', 38, AMBER, rot=1.4 * up); T(2.050, .560, 'ÅSKA', BC, 52, PALE); L.signs(k, (.800, .500), ((.72, .275), (-.74, .285)))
    T(-2.200, 1.452, '52', XB, 92, AMBER)
xy = lambda x, y: L.at('top', x, y, 0); T = lambda x, y, *q, **o: L.text(*xy(x, y), *q, **o)
T(-.800, 0, '52', XB, 230, PALE, rot=-90, flip=True); L.emblem(*xy(.860, 0), 96, PALE, rot=90, flip=True); T(2.090, 0, 'GRUS', XB, 84, PALE, rot=90, flip=True, track=6)
x0, _ = xy(.190, 0); x1, _ = xy(.000, 0); L.rect(x0, xy(0, .64)[1], x1, xy(0, -.64)[1], NIGHT); L.maker(*xy(.110, 0), 'HARLAN', 78, AMBER, rot=90, flip=True)
for q in (1, -1): L.emblem(*xy(.108, .325 * q), 26, PALE, rot=90, flip=True); T(.100, .465 * q, 'GRUS', XB, 34, PALE, rot=90, flip=True)
b = L.at('blade', -2.115, 0, 0); L.text(*b, 'BOREAL OIL', BB, 150, BOTTLE, rot=-90, flip=True, track=26, shear=-SLANT)
fr = lambda y, z: L.at('front', 0, y, z); rr = lambda y, z: L.at('rear', 0, y, z); sq = lambda q: 1 / q
L.text(*rr(-.480, .586), 'KORPILA', BB, 58, PALE, stretch=sq(A.sqr)); L.text(*rr(.480, .586), 'VINTERSOL', SB, 38, PALE, stretch=sq(A.sqr)); L.text(*rr(0, .490), 'BETHEL FORGE, OHIO', SB, 22, AMBER, stretch=sq(A.sqr), track=3); L.text(*rr(-.34, .752), 'HJULSPOR', SB, 27, PALE, stretch=sq(A.sqr), track=2); L.text(*rr(.34, .752), 'GRUSKRAFT', SB, 27, PALE, stretch=sq(A.sqr), track=2)
for q in (1, -1): L.text(*fr(.390 * q, .522), 'KORPILA' if q > 0 else 'VINTERSOL', SB, 30, PALE, stretch=sq(A.sqf), track=2)
L.plates(PLATE_UV, 'BTF  052'); D = DIALS
L.dial(D['tach'], 0, 9, 1, .25, 'RPM X1000', (8.2, 9), big_=True, mark=PALE); L.dial(D['oil'], 0, 100, 50, 10, 'OIL', (0, 18), mark=PALE); L.dial(D['water'], 100, 260, 80, 20, 'H2O', (225, 260), mark=PALE); L.dial(D['fuel'], 0, 4, 2, .5, 'FUEL', (0, .7), lambda v: {0: 'E', 2: '1/2', 4: 'F'}[int(v)], mark=PALE)
for p, c in ((BASE, BOTTLE), (SIGNAL, AMBER), (DARK, NIGHT), (THIRD, PALE)): u, v = p([0], 0, 0)[0]; L.flat((u, v), c)
w_ = L.near_wheels; L.chips(52, [('front', 420, lambda x, y, z: .5 * (z < .56) + .2)] + [(k, 520, lambda x, y, z: .8 * w_(x, z) + .5 * (z < .34) + .25 * (x > 1.9)) for k in ('left', 'right')] + [('top', 150, lambda x, y, z: 1. * (x > 1.75))])
L.finish(S.ATLAS, CREW)
if __name__ == '__main__': L.save(sys.argv[1])
