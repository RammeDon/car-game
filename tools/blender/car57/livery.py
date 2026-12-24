"""Livery of number 57. A sidewinder does not crawl, it throws itself sideways over the sand and leaves a ladder of hooks behind, and that is what runs
along both flanks here: amber tracks on black, each one longer than the last. Run from the root of the repository:
python tools/blender/car57/livery.py public/assets/car/car57.webp"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'harlan'), os.path.dirname(HERE)]
import shape as S
from body import A, BASE, DARK, SIGNAL, THIRD
from interior import DIALS
from paint import *
from parts import PLATE_UV
NIGHT = (17, 17, 19); BONE = (228, 222, 206); L = Livery(S, A, NIGHT); lay = L.lay
CREW = dict(number='57', driver=dict(name='W. TOLLIVER', style='arrow', colors=(NIGHT, AMBER, BONE, AMBER), ink=BONE, band=AMBER, bandink=NIGHT, strip=NIGHT, stripink=AMBER, skin=(206, 156, 126), iris=(70, 84, 72)), codriver=dict(name='D. MABRY', style='bars', colors=(BONE, NIGHT, AMBER, AMBER), ink=NIGHT, chinink=NIGHT, band=AMBER, bandink=NIGHT, skin=(132, 88, 62), iris=(44, 28, 20), down=1.))
def track(i, n=9):
    """One print of the snake: a long slanting stroke with a hook at its lower end. i counts from the front wheel to the tail."""
    f = i / (n - 1); x = .880 - 3.02 * f; l = min(.30 + .34 * f, x + 2.27); z0, z1 = .372 + .050 * f, .640 + .290 * f ** 1.2; w = .016 + .022 * f; t = np.linspace(0, 1, 9)
    hook = [(x + .055 + .02 * f, z0 + .062), (x + .066 + .02 * f, z0 + .028), (x + .040, z0 + .004), (x, z0)]; run = [(x - l * a, z0 + (z1 - z0) * a ** 1.35) for a in t[1:]]; return hook + run, np.r_[.25 * w, .6 * w, .9 * w, w, w * (1 - t[1:] ** 2.2 * .96)]
for k in ('left', 'right', 'top', 'front', 'rear'):
    area, (x, y, z) = L.region(k)
    if k in ('left', 'right'):
        for i in range(8): p, w = track(i); lay(area, stroke(x, z, p, w), AMBER)
        lay(area, hi(z - (S.sill(x) + .010), np.abs(x) - .80), AMBER); lay(area, hi(z - .250, .86 - x), AMBER); lay(area, hi(slab(z, .262, .268), 1.70 - x), BONE)
    if k == 'top': # the raised middle of the bonnet, a thin line beside it, the rear end of the lid
        e = S.ridge(x); on = hi(.90 - x, .55 - z); lay(area, hi(y - e + .006, on), AMBER); lay(area, hi(slab(y - e, .006, .014), on), BONE)
        wide = .300 - .030 * x; back_ = hi(x + .10, .9 - z); lay(area, hi(y - wide, back_), AMBER); lay(area, hi(slab(y - wide, .012, .020), back_), BONE)     # and on over roof and tail
    if k == 'front': lay(area, hi(y - S.ridge(x) + .006, .575 - z), AMBER); lay(area, hi(slab(y - S.ridge(x), .006, .014), .575 - z), BONE); lay(area, z - .250, AMBER); lay(area, slab(z, .262, .268), BONE)
    if k == 'rear': lay(area, slab(z, .652, .672), AMBER); lay(area, slab(z, .636, .642), BONE)
a, gx, gy = L.panel('blade', -.02, .0, .46, 1.96); lay(a, gx * 0 - 1, AMBER); lay(a, .335 - np.abs(gy - .98), NIGHT); lay(a, slab(np.abs(gy - .98), .347, .355), BONE)
L.ink()
for k in ('left', 'right'):
    r = k == 'right'; up = -1 if r else 1; X = lambda x: L.at(k, x, 0, 0)[0]; Z = lambda z: L.at(k, 0, 0, z)[1]; T = lambda x, z, *q, **o: L.text(X(x), Z(z), *q, **o)
    L.door(k, .440, -.110, .400, .700, '57'); T(.0, .292, 'GRUSKRAFT    VINTERSOL    HJULSPOR', SB, 34, NIGHT, track=4)
    T(-.120, .836, 'W. TOLLIVER   D. MABRY', SB, 32, BONE, track=2, rot=2.2 * up); T(-1.040, .800, 'KORPILA', BB, 62, BONE, shear=SLANT, rot=1.5 * up); L.maker(X(1.020), Z(.835), 'HARLAN', 34, AMBER, rot=-3 * up); T(1.880, .480, 'ÅSKA', BC, 56, BONE); L.signs(k, (.720, .770), ((.70, .262), (-.72, .270)))
xy = lambda x, y: L.at('top', x, y, 0); T = lambda x, y, *q, **o: L.text(*xy(x, y), *q, **o)
T(-.820, 0, '57', XB, 270, NIGHT, rot=-90, flip=True); T(1.420, 0, 'GRUS', XB, 104, NIGHT, rot=90, flip=True, track=8); L.emblem(*xy(1.180, 0), 74, NIGHT, rot=90, flip=True)
x0, _ = xy(.160, 0); x1, _ = xy(-.080, 0); L.rect(x0, xy(0, .62)[1], x1, xy(0, -.62)[1], NIGHT); L.maker(*xy(.046, 0), 'HARLAN', 82, AMBER, rot=90, flip=True)
for q in (1, -1): L.emblem(*xy(.046, .330 * q), 27, BONE, rot=90, flip=True); T(.036, .470 * q, 'GRUS', XB, 34, BONE, rot=90, flip=True)
b = L.at('blade', -2.215, 0, 0); L.text(*b, 'GRUS SERIEN', XB, 104, NIGHT, rot=-90, flip=True, track=3, stretch=.62)
for q in (1, -1): L.text(*L.at('blade', -2.200, .555 * q, 0), 'BOREAL OIL', BB, 96, AMBER, rot=-90, flip=True, track=3, stretch=.72)
fr = lambda y, z: L.at('front', 0, y, z); rr = lambda y, z: L.at('rear', 0, y, z); sq = lambda q: 1 / q
L.text(*rr(-.470, .540), 'KORPILA', BB, 58, BONE, stretch=sq(A.sqr)); L.text(*rr(.470, .540), 'VINTERSOL', SB, 38, BONE, stretch=sq(A.sqr)); L.text(*rr(0, .446), 'BETHEL FORGE, OHIO', SB, 22, AMBER, stretch=sq(A.sqr), track=3); L.text(*rr(-.30, .706), 'HJULSPOR', SB, 26, BONE, stretch=sq(A.sqr), track=2); L.text(*rr(.30, .706), 'GRUSKRAFT', SB, 26, BONE, stretch=sq(A.sqr), track=2)
for q in (1, -1): L.text(*fr(.350 * q, .434), 'KORPILA' if q > 0 else 'ÅSKA', SB, 30, BONE, stretch=sq(A.sqf), track=2)
L.plates(PLATE_UV, 'BTF  057'); D = DIALS
L.dial(D['oil'], 0, 100, 50, 10, 'OIL', (0, 18), mark=BONE); L.dial(D['water'], 100, 260, 80, 20, 'H2O', (225, 260), mark=BONE); L.dial(D['fuel'], 0, 4, 2, .5, 'FUEL', (0, .7), lambda v: {0: 'E', 2: '1/2', 4: 'F'}[int(v)], mark=BONE); L.dial(D['volt'], 8, 18, 5, 1, 'VOLT', (15.5, 18), mark=BONE)
for p, c in ((BASE, NIGHT), (SIGNAL, AMBER), (DARK, NIGHT), (THIRD, BONE)): u, v = p([0], 0, 0)[0]; L.flat((u, v), c)
w_ = L.near_wheels; L.chips(57, [('front', 420, lambda x, y, z: .5 * (z < .50) + .2)] + [(k, 520, lambda x, y, z: .8 * w_(x, z) + .5 * (z < .32) + .25 * (x > 1.9)) for k in ('left', 'right')] + [('top', 170, lambda x, y, z: 1. * (x > 1.75))])
L.finish(S.ATLAS, CREW)
if __name__ == '__main__': L.save(sys.argv[1])
