"""Livery of number 21. The two brothers signed this car in different rooms and did not agree on the colour either: the left half is chalk white, the
right one black, and an orange seam runs where they had to meet. On both sides one long tusk rises from the sill over the intake to the tail.
Run from the root of the repository: python tools/blender/car21/livery.py public/assets/car/car21.webp"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'causse'), os.path.dirname(HERE)]
import shape as S
from body import A, DARK, LIGHT, SIGNAL, THIRD
from interior import DIALS
from paint import *
from parts import PLATE_UV
NIGHT = (19, 18, 18); L = Livery(S, A, CHALK); lay = L.lay
CREW = dict(number='21', driver=dict(name='B. LACOMBRADE', style='blade', colors=(CHALK, NIGHT, ORANGE, ORANGE), ink=NIGHT, numberink=CHALK, band=ORANGE, bandink=NIGHT, skin=(208, 162, 134), iris=(58, 42, 28)), codriver=dict(name='S. MALAVAL', style='split', colors=(NIGHT, CHALK, ORANGE, ORANGE), ink=ORANGE, chinink=CHALK, band=ORANGE, bandink=NIGHT, skin=(204, 158, 130), iris=(66, 70, 56), down=1.))
def circle(a, b, c):
    """Middle and radius of the circle through three points."""
    (ax, ay), (bx, by), (cx, cy) = a, b, c; d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); f = lambda q: q[0] ** 2 + q[1] ** 2; ux = (f(a) * (by - cy) + f(b) * (cy - ay) + f(c) * (ay - by)) / d; uy = (f(a) * (cx - bx) + f(b) * (ax - cx) + f(c) * (bx - ax)) / d; return ux, uy, math.hypot(ax - ux, ay - uy)
def tusk(x, z, foot, back, front_, tip): (a, b, r), (c, d, q) = circle(foot, back, tip), circle(foot, front_, tip); return hi(np.hypot(x - a, z - b) - r, q - np.hypot(x - c, z - d))
half = {'top': lambda a: A.y0 - (np.arange(a[0].stop - a[0].start) / M)[:, None], 'front': lambda a: (np.arange(a[1].stop - a[1].start) / M)[None] - A.y0, 'rear': lambda a: A.y0 - (np.arange(a[1].stop - a[1].start) / M)[None]}     # y with its sign: above 0 is the left half
for k in ('left', 'right', 'top', 'front', 'rear'):
    area, (x, y, z) = L.region(k)
    if k in ('left', 'right'):
        if k == 'right': lay(area, x * 0 - 1, NIGHT, False)
        lay(area, tusk(x, z, (.520, .360), (-.900, .610), (-.900, .790), (-1.780, 1.215)), ORANGE); lay(area, tusk(x, z, (.250, .360), (-.900, .515), (-.900, .575), (-1.860, .960)), ORANGE); lay(area, hi(z - (S.sill(x) + .012), np.abs(x - .09) - .72), NIGHT if k == 'left' else CHALK)
    else:
        w = np.broadcast_to(half[k](area), y.shape if y is not None else z.shape); lay(area, w, NIGHT, False); seam = np.minimum(np.abs(w) - .011, slab(np.abs(w), .020, .0245))
        if k == 'top': lay(area, seam, ORANGE)
        if k == 'front': lay(area, hi(seam, .690 - z), ORANGE); lay(area, z - .258, ORANGE)
        if k == 'rear': lay(area, slab(z, .582, .594), ORANGE)
a, gx, gy = L.panel('blade', -.03, .0, .36, 1.56); lay(a, gx * 0 - 1, CHALK); lay(a, .78 - gy, NIGHT); lay(a, np.abs(gy - .78) - .011, ORANGE); lay(a, slab(gx, .222, .230), ORANGE)
for k, c in (('plateL', CHALK), ('plateR', NIGHT)): a, gx, gy = L.panel(k, -.015, .0, .43, .29); X, Z_ = (-1.60 - gx if k == 'plateL' else gx - 1.985), 1.60 - gy; lay(a, gx * 0 - 1, c); lay(a, tusk(X, Z_, (-1.600, 1.395), (-1.840, 1.405), (-1.820, 1.445), (-1.990, 1.560)), ORANGE)
L.ink()
def both(draw, box):
    """Draw something across the seam: black on the white half, white on the black half. box: the black half in pixels."""
    im, vm = L.im.copy(), L.vm.copy(); draw(NIGHT); light, mask = L.im.copy(), L.vm.copy(); L.im.paste(im); L.vm.paste(vm); draw(CHALK); dark = L.im.crop(box); L.im.paste(light); L.im.paste(dark, box[:2]); L.vm.paste(mask)
xy = lambda x, y: L.at('top', x, y, 0); T = lambda x, y, *q, **o: L.text(*xy(x, y), *q, **o)
def top_words(c): T(1.225, 0, 'GRUS', XB, 104, c, rot=90, flip=True, track=10); T(-.700, 0, '21', XB, 330, c, rot=-90, flip=True, track=10); T(-1.120, 0, 'BOREAL OIL', XB, 92, c, rot=-90, flip=True, track=2)
both(top_words, (0, int(xy(0, 0)[1]), 3500, int(xy(0, -A.y0)[1]))); b = L.at('blade', -1.712, 0, 0); both(lambda c: L.text(b[0], b[1], 'GRUS SERIEN', BB, 150, c, rot=-90, flip=True, track=20), (3560, int(b[1]), 4060, int(b[1] + .78 * M)))
for k, ink, no in (('left', NIGHT, CHALK), ('right', CHALK, NIGHT)):
    r = k == 'right'; up = -1 if r else 1; X = lambda x: L.at(k, x, 0, 0)[0]; Z = lambda z: L.at(k, 0, 0, z)[1]; T = lambda x, z, *q, **o: L.text(X(x), Z(z), *q, **o)
    L.door(k, .490, -.080, .420, .790, '21', head=ORANGE)
    T(.050, .308, 'GRUSKRAFT    VINTERSOL    HJULSPOR', SB, 38, no, track=4, rot=.7 * up); T(.030, .855, 'B. LACOMBRADE   S. MALAVAL', SB, 33, ink, track=2, rot=1.2 * up)
    L.emblem(X(-.318), Z(.735), 66, ink); T(-.318, .636, 'CAUSSE', XB, 32, ink, track=1); T(-1.330, .880, 'KORPILA', BB, 60, ink, rot=2 * up); L.signs(k, (.700, .865), ((.54, .272), (-.46, .285)))
x0, _ = xy(.330, 0); x1, _ = xy(.165, 0); L.rect(x0, xy(0, .56)[1], x1, xy(0, -.56)[1], ORANGE); L.maker(*xy(.244, 0), 'CAUSSE', 62, NIGHT, rot=90, flip=True, track=6)
for q in (1, -1): L.emblem(*xy(.246, .215 * q), 26, CHALK, rot=90, flip=True); L.text(*xy(.238, .355 * q), 'GRUS', XB, 34, NIGHT, rot=90, flip=True)
fr = lambda y, z: L.at('front', 0, y, z); rr = lambda y, z: L.at('rear', 0, y, z); sq = lambda q: 1 / q
for q, ink in ((1, NIGHT), (-1, CHALK)): L.text(*fr(.285 * q, .502), 'GRUS' if q > 0 else 'ÅSKA', XB if q > 0 else BC, 32, ink, stretch=sq(A.sqf)); L.text(*rr(.300 * q, .556), 'VINTERSOL' if q > 0 else 'BOREAL OIL', SB, 26, ink, stretch=sq(A.sqr), track=2)
for k, c in (('plateL', NIGHT), ('plateR', CHALK)): L.text(*L.at(k, -1.700, 0, 1.480), '21', XB, 74, c)
L.plates(PLATE_UV, 'PYR  021')
D = DIALS; L.dial(D['tach'], 0, 9, 1, .2, 'x1000 tr/min', (7.5, 9), big_=True); L.dial(D['boost'], 0, 3, 1, .25, 'TURBO', (2.5, 3)); L.dial(D['oil'], 0, 10, 5, 1, 'HUILE', (0, 1.6)); L.dial(D['water'], 40, 130, 30, 10, 'EAU', (108, 130)); L.dial(D['fuel'], 0, 5, 1, .5, 'ESSENCE', (0, .9)); L.dial(D['temp'], 50, 170, 40, 10, 'HUILE C', (140, 170))
for p, c in ((LIGHT, CHALK), (SIGNAL, ORANGE), (DARK, NIGHT), (THIRD, EARTH)): u, v = p([0], 0, 0)[0]; L.flat((u, v), c)
w_ = L.near_wheels; L.chips(21, [('front', 380, lambda x, y, z: .5 * (z < .56) + .2)] + [(k, 520, lambda x, y, z: .8 * w_(x, z) + .5 * (z < .36) + .25 * (x > 1.7)) for k in ('left', 'right')] + [('top', 140, lambda x, y, z: 1. * (x > 1.55))])
L.finish(S.ATLAS, CREW)
if __name__ == '__main__': L.save(sys.argv[1])
