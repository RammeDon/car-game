"""Livery of number 2, Skarv Rev: rev is the Swedish word for a reef. The colours are those of a sea chart: sand for the land, then three depths with
straight broken edges round the wheels, small soundings in them, and a fairway with its yellow line that runs from the badge over the whole car.
python livery.py <out.webp> [<check picture.png>]"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.append(os.path.join(HERE, '../car41'))
from brush import *; from atlas import *
s = Sheet(SAND, 110); A_ = ATLAS; r = np.random.default_rng(2); u = r.uniform
L1 = [(2.12, .500), (1.740, .500), (1.515, .790), (1.000, .790), (.780, .610), (-.330, .610), (-.560, .750), (-1.140, .750), (-1.420, .645), (-2.1, .645)]
L2 = [(2.12, .425), (1.690, .425), (1.470, .738), (1.045, .738), (.815, .520), (-.395, .520), (-.605, .672), (-1.185, .672), (-1.440, .565), (-2.1, .565)]
L3 = [(2.12, .335), (1.640, .335), (1.420, .690), (1.090, .690), (.850, .418), (-.470, .418), (-.655, .580), (-1.225, .580), (-1.460, .480), (-2.1, .480)]
for right in (False, True):
    q = lambda p: [A_.side(x, z, right) for x, z in p]; X = lambda x: A_.side(x, 0, right)[0]; Z = lambda z: A_.side(0, z, right)[1]
    for L, c in ((L1, SHALLOW), (L2, PETROL), (L3, DEEP)): s.poly(q(L + [(-2.1, .10), (2.12, .10)]), c, c is not SHALLOW)
    line = q([(x, z + .012) for x, z in L1]); s.d.line([(x * K, y * K) for x, y in line], fill=PETROL, width=4)
    s.rect(X(.888), Z(.3130), X(-.892), Z(.19), BLACK); s.plate((X(.375) + X(-.185)) / 2, Z(.592), 476, 318, '2', DEEP, YELLOW)
    s.text(X(.090), Z(.8300), 'A. STORMDAL / J. EKHOLMEN', SB, 31, DEEP, track=2); s.text(X(-1.255), Z(.7920), 'KORPILA', SB, 40, DEEP, track=6); s.text(X(-1.100), Z(1.0150), 'ÅSKA', XB, 58, PETROL)
    s.text(X(0), Z(.2580), 'SKARV    VINTERSOL    HJULSPOR', SB, 48, SAND, track=11); s.bird(X(.555), Z(.7300), 70, PETROL)
    # Soundings and rocks
    for x, z, t in ((.700, .470, '9'), (.560, .565, '4'), (.500, .400, '17'), (-.285, .565, '6'), (-.300, .455, '14'), (-.500, .470, '21'), (-1.700, .605, '5'), (-1.760, .520, '12'), (-1.690, .420, '28'), (1.790, .380, '11'), (.880, .700, '3')): s.text(X(x), Z(z), t, SM, 26, SAND if z < L1[0][1] or t not in '456' else DEEP)
# Top: fairway from the badge to the tail, off the middle
q = lambda p: [A_.top(x, y) for x, y in p]; X = lambda x: A_.top(x, 0)[0]; Y = lambda y: A_.top(0, y)[1]; mid = [(2.12, .255), (1.640, .255), (1.420, .200), (-.560, .200), (-.780, .255), (-2.05, .255)]
for w, c in ((.158, SHALLOW), (.106, PETROL), (.050, DEEP)): s.poly(q([(x, y + w * (1.0 if k % 2 else 1.12)) for k, (x, y) in enumerate(mid)] + [(x, y - w * (1.12 if k % 3 else .94)) for k, (x, y) in enumerate(mid)][::-1]), c, c is not SHALLOW)
P_ = [np.array(v) for v in q(mid)]; s.d.line([tuple(v * K) for v in P_], fill=YELLOW, width=22); s.v.line([tuple(v * K) for v in P_], fill=0, width=22)
s.text(X(1.155), Y(-.300), 'GRUS', XB, 128, PETROL, rot=90, flip=True); s.text(X(1.040), Y(-.300), 'SERIEN', SB, 46, PETROL, rot=90, flip=True, track=22); s.text(X(-.100), Y(-.110), '2', XB, 330, PETROL, rot=-90, flip=True, stretch=1.15)
s.poly(q([(.62, .72), (.452, .72), (.452, -.72), (.62, -.72)]), DEEP, True); s.text(X(.500), Y(0), 'SKARV', SB, 44, SAND, rot=90, flip=True, track=44); s.text(X(1.830), Y(-.55), 'ÅSKA', XB, 44, PETROL, rot=90, flip=True)
for x, y, t in ((1.62, .150, '7'), (1.10, .320, '5'), (.98, .115, '19')): s.text(X(x), Y(y), t, SM, 26, SAND, rot=90, flip=True)
# Front and rear: the same depths go on round the corners
f, t = A_.nose, A_.tail; box_ = lambda g, z0, z1, c, p=True: s.rect(*g(-.95, z0), *g(.95, z1), c, 0, p)
for g, L in ((f, L1), (f, L2), (f, L3)): box_(f, L[0][1], .10, {id(L1): SHALLOW, id(L2): PETROL, id(L3): DEEP}[id(L)], L is not L1)
for L, c in ((L1, SHALLOW), (L2, PETROL), (L3, DEEP)): box_(t, L[-1][1], .10, c, L is not L1)
s.text(*t(0, .8130), 'BOREAL OIL', XB, 50, PETROL, track=3); s.text(*f(.36, .4780), 'BOREAL OIL', BC, 34, DEEP, track=2); s.text(*f(-.36, .4780), 'GRUSKRAFT', XB, 30, DEEP, track=2)
# Right-hand column: patches, wing, plates of the wing, number plate, dials
for n, c in (('base', SAND), ('petrol', PETROL), ('yellow', YELLOW), ('black', BLACK), ('white', WHITE), ('grey', GREY), ('deep', DEEP)): x, y = A_.patches[n]; s.rect(x - 56, y - 52, x + 56, y + 52, c, 0, n in ('base', 'petrol', 'deep'))
s.rect(3106, 3466, 4090, 3676, SAND); s.rect(3106, 3466, 4090, 3486, YELLOW); s.text(3598, 3580, 'GRUSKRAFT', XB, 100, DEEP, track=18)
ex = lambda x: 3500 + (x + 2.05) * 850; ez = lambda z: 560 + (1.47 - z) * 850; s.rect(3490, 540, 3890, 1060, PETROL, 0, True); s.poly([(ex(-2.07), ez(1.180)), (ex(-1.60), ez(1.075)), (ex(-1.60), ez(.88)), (ex(-2.07), ez(.88))], DEEP, True); s.poly([(ex(-2.07), ez(1.192)), (ex(-1.60), ez(1.087)), (ex(-1.60), ez(1.075)), (ex(-2.07), ez(1.180))], YELLOW); s.bird(ex(-1.880), ez(1.305), 150, SAND)
s.rect(3130, 3690, 3740, 3870, (226, 226, 222)); s.rect(3140, 3700, 3730, 3860, BLACK, 10); s.rect(3145, 3705, 3725, 3855, (238, 238, 232), 7); s.text(3435, 3782, 'SKG 002', SB, 108, BLACK, track=12)
D = DIALS; s.dial(*D['tach'], 9, 5, [str(i) for i in range(10)], 'x1000 r/min', .87); s.dial(*D['boost'], 5, 4, ['0', '.5', '1', '1.5', '2', '2.5'], 'bar', .80, .22); s.dial(*D['oil'], 5, 4, ['0', '2', '4', '6', '8', '10'], 'oil', None, .24); s.dial(*D['water'], 4, 5, ['40', '60', '80', '100', '120'], 'water', .84, .22); s.dial(*D['fuel'], 4, 5, ['0', '1', '2', '3', '4'], 'fuel bar', None, .24)
# Use: stone chips
s.chips(r, 190, lambda: f(u(-.86, .86), 0)[0], lambda: f(0, .22 + .27 * r.random() ** 1.3)[1]); s.chips(r, 60, lambda: f(u(-.8, .8), 0)[0], lambda: f(0, u(.682, .704))[1], .5, 1.4); s.chips(r, 130, lambda: X(2.02 - .5 * r.random() ** 2), lambda: Y(u(-.78, .78)), .5, 1.4)
for right in (False, True):
    for x0, n in ((.88, 110), (-1.66, 90)): s.chips(r, n, lambda: A_.side(x0 - .24 * r.random() ** 1.5, 0, right)[0], lambda: A_.side(0, .22 + .38 * r.random() ** 1.6, right)[1])
s.save(sys.argv[1], (BOX, CREW), check=sys.argv[2] if len(sys.argv) > 2 else None)
