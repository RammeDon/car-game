"""Number 38, cockpit of 1995: two equal arches side by side, one for each of the crew, a rounded tower between them with three clocks and the switches,
cream below, black above, rust on the seats."""
import body as B
import shape as S
from cabin import *
from shape import ATLAS, WB

DY = .37; WHEEL = (.330, .856, .370); DZ = -.020
# Clocks in the livery picture: centre and radius in pixels
DIALS = {'oil': (2760, 3800, 74), 'water': (2920, 3800, 74), 'fuel': (3080, 3800, 74)}
def dash(c):
    D = c.dy; edge = lambda y: .470 + .030 * (abs(y) / .70) ** 3
    top = ledge(c, [(1., .930), (.62, .940), (.22, .943), (.07, .940), (.016, .930), (.0, .912), (.012, .896), (.050, .888), (.100, .882), (.120, .850), (.130, .780), (.30, .740), (.60, .670), (.64, .500)], edge, .990); arch = lambda y: hood([(.402, .1420, .0620, .9160, .012), (.409, .1470, .0660, .9160, .010), (.490, .1470, .0660, .9150, 0), (.610, .1340, .0540, .9080, 0), (.720, .1000, .0240, .9010, 0)], y, kw=.60, kh=.66)
    add('dash', cat(top, arch(D), arch(-D)), 'dash'); c.screens((.440, .8800, .9520, .160), (.4260, -.330, 1.006, 1.048, .148)); add('gauge_box', cat(*binding(c, .440, D, .8800, .9520, .160, (.4260, -.330, 1.022)), box(.462, D, .916, .006, .250, .110, .010, 2)), 'black_plastic')
    # In the arch of the co-driver: a cream panel with the name on it and a net of fuses below
    f = Board(.432, .916, 0); add('trim', cat(f.plate([(-.118, -.044), (.118, -.044), (.126, .010), (.100, .044), (-.100, .044), (-.126, .010)], -D, 0, 0, .016, .003), Board(.455, .826, 12).plate([(-.150, -.330), (.150, -.330), (.158, -.010), (.120, .092), (-.120, .092), (-.158, -.010)], 0, 0, 0, .030, .005)), 'trim_cream'); add('panel_words', f.on(relief(lettering('COPPERHEAD', .0200, track=.02), .0034, .0004, .0024), -D, -.006), 'black_gloss')
    b = Board(.455, .826, 12); dl = Dials(DIALS)
    for k, (key, a) in enumerate((('oil', 110), ('water', 85), ('fuel', 130))): dl.add(key, .0320, a, lambda q, o, y=.076 - .076 * k: b.on(q, y, .042, .005 + o))
    dl.done('black_gloss', 'red'); sw, tg, rd, wh = [b.plate([(-.128, -.215), (.128, -.215), (.128, -.018), (-.128, -.018)], r=.014, t=.0072)], [], [], []
    for j in range(5): y = .092 - j * .046; sw.append(b.put(NUT, y, -.056, .007)); tg.append(b.on(flick(1 if j % 2 else -1), y, -.056, .007)); wh.append(b.on(box(0, -.024, .0010, .024, .006, .0006, .0002, 1), y, -.056, .007))
    for j in range(5): y = .092 - j * .046; sw.append(b.on(box(0, 0, .007, .032, .020, .008, .003, 2), y, -.114, .007)); (rd if j == 0 else wh).append(b.on(box(0, .003, .0113, .012, .0024, .0008, .0002, 1), y, -.114, .007))
    for j in range(3): y = .078 - j * .078; sw.append(b.put(cat(disc(.0210, .006, 26, .002), disc(.0160, .026, 26, .003)), y, -.172, .007)); wh.append(b.on(box(0, .010, .0263, .0022, .0100, .0008, .0002, 1), y, -.172, .007))
    rd += [b.put(cat(disc(.0160, .010, 22), disc(.0120, .022, 22)), .088, -.262, .005), b.on(cover(), -.088, -.262, .005), bottle(-.700, .085, .350), bottle(-.700, -.085, .350)]; sw += [b.on(box(0, 0, .002, .026, .044, .003, .001, 1), -.088, -.262, .005)] + [b.put(disc(.0110, .010, 14), y, -.262, .005) for y in (.036, 0, -.036)]
    for y in (-.605, .605): sw.append(facing(lathe([(.0, .004), (.012, .008), (.028, .006), (.037, .010), (.041, .006), (.042, -.004)], 26), .508, y, .862))
    add('console', tunnel([(-.62, .122, .325), (-.30, .122, .355), (0, .122, .380), (.22, .124, .405), (.34, .128, .500), (.42, .130, .600)], z0=.215), 'carbon'); add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*tg), 'alu'); add('red_bits', cat(*rd), 'red'); add('switch_marks', cat(*wh), 'white')
    c.levers((.238, .100, .224, .130, .905), (.094, .044, .150, .058, .812)); shift(('levers', 'knobs'), 0, 0, -.022); c.pedals(.780, .262); shift(('pedals',), 0, 0, -.024); inner_mirror(.150, 1.232, (.114, 0, 1.276))

def build():
    c = Cabin(S, [(S.f_wind, .035), (S.f_rear, .036), (S.f_gF, .021), (S.f_gR, .021)], WHEEL, DY, -.006, DZ); c.lining([[(.800, .26), (.800, .850), (-.615, .915), (-.615, .29)], [(-.660, .29), (-.660, .915), (-1.08, .938), (-1.020, .780), (-.920, .580), (-.905, .31)]], foot=.910)
    add('door_cards', cat(*c.cards, bar([(.42, .770, .50), (.10, .764, .493), (-.30, .770, .50)], .0055, .015, .7, 8, up=(0, 1, 0))).both(), 'carbon'); st = lambda x, z: bar(curve([(x + .02, .796, z - .012), (x, .764, z), (x - .15, .761, z + .004), (x - .17, .796, z - .008)], 12), .012, .003, .6, 8, up=(0, 1, 0)).both(); add('sills_top', fewer(c.shelf(.580, -1.26, 22.0), 6, .0005, 3), 'dash'); add('door_strap', st(.13, .700), 'yellow')
    dash(c); c.steering(2, flat=.0, slots=False, mark='yellow'); c.cage(-.480, 6.65, (-1.240, .500, .700), cant_u=(8.4, 10.6), header=(.012, .030, .038), foot_x=.580, foot_y=.708); sh = c.seats('seat_rust'); c.people(sh, ATLAS); lifted(.004)
    add('tub', cat(c.houses(y0=.448), *[box(-.505, y, .232, 1.25, .640, .018) for y in (-.440, .440)], box(.505, 0, .232, .77, 1.48, .018), *[box(-.02, y, .254, 1.60, .080, .050) for y in (-.755, .755)], box(.890, 0, .560, .03, 1.38, .64), box(-1.250, 0, .620, .76, 1.38, .05, .012), box(-.900, 0, .460, .04, 1.42, .34), box(-1.640, 0, .800, .03, 1.42, .48)), 'lining')
