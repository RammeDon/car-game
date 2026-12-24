"""Livery of number 41, Skarv Fyr: fyr is the Swedish word for a lighthouse. A beam of sand-coloured light leaves each head lamp and widens along the
flank to the tail, where it is cut by upright bands like a tower painted as a sea mark; a third one starts at the badge and opens over the bonnet.
python livery.py <out.webp> [<check picture.png>]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from brush import *; from atlas import *
s = Sheet(PETROL, 170); A_ = ATLAS; CR = lambda x: .772 + (2.1 - x) * .0300
line = lambda x, a, b: a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])
UP, LO = ((2.06, .6420), (-2.40, .898)), ((2.06, .6330), (-2.40, .372)); up, lo = lambda x: line(x, *UP), lambda x: line(x, *LO)
for right in (False, True):
    q = lambda p: [A_.side(x, z, right) for x, z in p]; X = lambda x: A_.side(x, 0, right)[0]; Z = lambda z: A_.side(0, z, right)[1]
    s.poly(q([UP[0], UP[1], LO[1], LO[0]]), SAND)
    # thin yellow line on top of the beam, a wider one of petrol between them
    s.poly(q([(2.06, .6475), (-2.40, .918), (-2.40, .930), (2.06, .6490)]), YELLOW)
    for a, b in ((-1.900, -1.945), (-2.000, -2.070), (-2.125, -2.220), (-2.275, -2.45)): s.poly(q([(a, up(a) + .004), (b, up(b) + .004), (b, lo(b) - .004), (a, lo(a) - .004)]), PETROL, True)
    # Beams of the bumpers sand all round, dam and sill dark
    s.poly(q([(2.30, .5205), (1.60, .5205), (1.60, .3640), (2.30, .3640)]), SAND, True); s.poly(q([(-1.55, .5785), (-2.48, .5785), (-2.48, .4200), (-1.55, .4200)]), SAND, True)
    s.poly(q([(.900, .3420), (-.905, .3420), (-.905, .19), (.900, .19)]), BLACK)
    s.plate((X(.590) + X(-.360)) / 2, Z(.628), 476, 318, '41', PETROL, YELLOW)
    s.text(X(-.660), Z(.640), 'KORPILA', SB, 66, PETROL, track=5); s.text(X(-.655), Z(.545), 'HJULSPOR', SB, 44, PETROL, track=5)
    s.text(X(-.790), Z(.8950), 'N. SJÖDAHL / K. VESTERLUND', SB, 30, SAND, track=2); s.text(X(1.250), Z(.7830), 'BOREAL OIL', BC, 34, SAND, track=2)
    s.bird(X(.765), Z(.6400), 104, PETROL); s.text(X(0), Z(.276), 'SKARV    GRUSKRAFT    VINTERSOL', SB, 58, SAND, track=16)
    s.text(X(-1.800), Z(.655), 'ÅSKA', XB, 38, PETROL)

# Top: bonnet, roof, boot
q = lambda p: [A_.top(x, y) for x, y in p]; X = lambda x: A_.top(x, 0)[0]; Y = lambda y: A_.top(0, y)[1]
C = (2.115, .255); e0, e1 = lambda x: line(x, C, (.80, -.300)), lambda x: line(x, C, (.80, .560)); s.poly(q([C, (.70, e1(.70)), (.70, e0(.70))]), SAND)
for y0, y1 in ((.590, .603),): s.poly(q([(C[0], C[1] + .006), (.70, line(.70, C, (.80, y0 + .010))), (.70, line(.70, C, (.80, y1 + .010))), (C[0], C[1] + .007)]), YELLOW)
s.text(X(1.120), Y(.160), 'GRUS', XB, 150, PETROL, rot=90, flip=True); s.text(X(.985), Y(.145), 'SERIEN', SB, 52, PETROL, rot=90, flip=True, track=24)
s.poly(q([(.46, .72), (-1.44, .72), (-1.44, -.72), (.46, -.72)]), SAND, True); s.text(X(-.970), Y(0), '41', XB, 330, PETROL, rot=-90, flip=True, stretch=1.15); s.poly(q([(.245, .70), (.225, .70), (.225, -.70), (.245, -.70)]), YELLOW); s.poly(q([(.46, .72), (.265, .72), (.265, -.72), (.46, -.72)]), PETROL, True)
s.text(X(.302), Y(0), 'SKARV', SB, 48, SAND, rot=90, flip=True, track=44)
s.text(X(-1.900), Y(-.30), 'GRUSKRAFT', XB, 84, SAND, rot=-90, flip=True); s.text(X(-1.900), Y(.42), '41', XB, 170, SAND, rot=-90, flip=True)

# Front and rear
f = lambda y, z: A_.nose(y, z); t = lambda y, z: A_.tail(y, z); box_ = lambda g, y0, z0, y1, z1, c, p=False: s.rect(*g(y0, z0), *g(y1, z1), c, 0, p)
box_(f, -.90, .5205, .90, .3640, SAND, True); box_(t, .90, .5785, -.90, .4200, SAND, True)
s.text(*t(0, .8240), 'BOREAL OIL', XB, 60, SAND, track=3)

# Plain patches, spoiler, number plate, dials
for n, c in (('base', PETROL), ('sand', SAND), ('yellow', YELLOW), ('black', BLACK), ('white', WHITE), ('grey', GREY)): x, y = A_.patches[n]; s.rect(x - 56, y - 52, x + 56, y + 52, c, 0, n == 'base')
s.rect(3106, 3490, 4090, 3700, YELLOW); s.text(3598, 3592, 'GRUSKRAFT', XB, 96, BLACK, track=18); s.rect(3106, 3490, 4090, 3500, BLACK)
s.rect(3104, 3706, 3766, 3890, (226, 226, 222)); s.rect(3116, 3718, 3754, 3882, BLACK, 10); s.rect(3121, 3723, 3749, 3877, (238, 238, 232), 7); s.text(3435, 3802, 'SKG 041', SB, 122, BLACK, track=12)
D = DIALS; s.dial(*D['tach'], 8, 5, [str(i) for i in range(9)], 'x1000 r/min', .80); s.dial(*D['speed'], 5, 4, ['0', '50', '100', '150', '200', '250'], 'km/h', None, .20); s.dial(*D['boost'], 4, 5, ['0', '0.5', '1', '1.5', '2'], 'bar', .82, .22); s.dial(*D['oil'], 5, 4, ['0', '2', '4', '6', '8', '10'], 'oil', None, .24); s.dial(*D['water'], 4, 5, ['40', '60', '80', '100', '120'], 'water', .84, .22)

# Use: stone chips on everything that meets the road first; the dirt itself comes from the game
r = np.random.default_rng(41); u = r.uniform
s.chips(r, 190, lambda: f(u(-.86, .86), 0)[0], lambda: f(0, .22 + .30 * r.random() ** 1.3)[1]); s.chips(r, 60, lambda: f(u(-.8, .8), 0)[0], lambda: f(0, u(.752, .772))[1], .5, 1.4); s.chips(r, 140, lambda: X(2.08 - .55 * r.random() ** 2), lambda: Y(u(-.74, .74)), .5, 1.4)
for right in (False, True):
    for x0, n in ((.90, 110), (-1.72, 110)): s.chips(r, n, lambda: A_.side(x0 - .24 * r.random() ** 1.5, 0, right)[0], lambda: A_.side(0, .22 + .38 * r.random() ** 1.6, right)[1])
s.save(sys.argv[1], (BOX, CREW), check=sys.argv[2] if len(sys.argv) > 2 else None)
