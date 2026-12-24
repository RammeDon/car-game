"""Number 57, cockpit: a heavy black brow that swells in front of the driver, four round clocks in a row in the middle, below them the switches on
carbon that leans towards the crew, saddle leather on the seats."""
import body as B
import shape as S
from cabin import *
from shape import ATLAS, WB

DY = .37; WHEEL = (.320, .832, .370); DZ = -.045
# Clocks in the livery picture: centre and radius in pixels
DIALS = {'oil': (2760, 3800, 74), 'water': (2920, 3800, 74), 'fuel': (3080, 3800, 74), 'volt': (3240, 3800, 74)}
def dash(c):
    D = c.dy; edge = lambda y: .458 + .034 * (abs(y) / .70) ** 3 - .020 * math.exp(-(y / .20) ** 2); swell_ = lambda x, w, h, z, l: (x, w, h, z, l)
    top = ledge(c, [(1., .902), (.62, .915), (.24, .920), (.08, .917), (.020, .905), (.0, .886), (.014, .868), (.055, .858), (.105, .852), (.125, .828), (.135, .752), (.30, .715), (.60, .650), (.64, .480)], edge, .965)
    brow = hood([(.402, .1240, .0600, .893, .016), (.410, .1300, .0640, .893, .014), (.490, .1300, .0640, .893, 0), (.610, .1180, .0520, .886, 0), (.720, .0880, .0220, .880, 0)], D, kw=.50); mid = hood([(.418, .1700, .0400, .8900, .010), (.424, .1740, .0430, .8900, .010), (.500, .1720, .0420, .8890, 0), (.620, .1500, .0320, .8850, 0), (.720, .1200, .0150, .8800, 0)], -.045, kw=.40); add('dash', cat(top, brow, mid), 'dash')
    add('dash_line', cat(*[bar(np.array([[edge(y) - .0012, y, .8862] for y in np.linspace(a, b, 15)]), .0016, .0022, 1., 6, up=(0, 0, 1)) for a, b in ((-.690, -.222), (.505, .690))]), 'yellow'); c.screens((.440, .8560, .9290, .160), (.4260, -.330, .952, .994, .148)); add('gauge_box', cat(*binding(c, .440, D, .8560, .9290, .160, (.4260, -.330, .968))), 'black_plastic')
    dl = Dials(DIALS); f = Board(.436, .888, 8)
    for k, (key, a) in enumerate((('oil', 110), ('water', 85), ('fuel', 130), ('volt', 70))): dl.add(key, .0315, a, lambda q, o, y=.066 - .074 * k: f.on(q, y, 0, o))
    b = Board(.452, .842, 18); w_ = [f.plate([(-.166, -.040), (.166, -.040), (.166, .040), (-.166, .040)], .045, 0, 0, .022)]; w_[0] = w_[0].move(.002, -.090, 0); con = [b.plate([(-.135, -.330), (.135, -.330), (.145, -.004), (-.145, -.004)], r=.018, t=.005), tunnel([(-.62, .128, .315), (-.30, .128, .325), (0, .128, .345), (.20, .128, .370), (.32, .130, .480), (.40, .130, .570)], z0=.198)]; add('panel_dark', cat(*w_), 'black_gloss'); add('console', cat(*con), 'carbon'); sw, tg, rd, wh = [], [], [], []
    for j in range(6): y = .100 - j * .040; sw.append(b.put(NUT, y, -.045, .005)); tg.append(b.on(flick(1 if j % 3 else -1), y, -.045, .005)); wh.append(b.on(box(0, -.024, .0010, .022, .006, .0006, .0002, 1), y, -.045, .005))
    for j in range(5): y = .092 - j * .046; sw.append(b.on(box(0, 0, .007, .030, .020, .008, .003, 2), y, -.100, .005)); (wh if j % 4 else rd).append(b.on(box(0, .003, .0113, .012, .0024, .0008, .0002, 1), y, -.100, .005))
    for j in range(3): y = .078 - j * .078; sw.append(b.put(cat(disc(.0220, .006, 26, .002), disc(.0170, .026, 26, .003)), y, -.160, .005)); wh.append(b.on(box(0, .011, .0263, .0024, .0100, .0008, .0002, 1), y, -.160, .005))
    for j in range(2): y = .080 - j * .044; rd.append(b.on(cover(), y, -.228, .005)); sw.append(b.on(box(0, 0, .002, .026, .044, .003, .001, 1), y, -.228, .005))
    rd += [b.put(cat(disc(.0160, .010, 22), disc(.0120, .022, 22)), -.080, -.226, .005), bottle(-.700, .085, .325), bottle(-.700, -.085, .325)]; sw += [b.on(box(0, 0, .006, .052, .026, .006, .002, 1), -.020, -.226, .005)]
    for j in range(6): sw.append(b.put(disc(.0088, .006, 12), .100 - j * .040, -.280, .005))
    for y in (-.590, .590): sw.append(facing(lathe([(.0, .004), (.014, .008), (.030, .006), (.040, .011), (.044, .006), (.045, -.004)], 28), .500, y, .834))
    dl.done('black_gloss', 'red'); add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*tg), 'alu'); add('red_bits', cat(*rd), 'red'); add('switch_marks', cat(*wh), 'white')
    c.levers((.226, .100, .214, .130, .915), (.080, .044, .136, .058, .815)); shift(('levers', 'knobs'), 0, 0, -.048); c.pedals(.780, .262); shift(('pedals',), 0, 0, -.052); inner_mirror(.100, 1.172, (.060, 0, 1.234))

def build():
    c = Cabin(S, [(S.f_wind, .035), (S.f_rear, .038), (S.f_gF, .021), (S.f_gR, .021)], WHEEL, DY, -.010, DZ); c.lining([[(.800, .25), (.800, .820), (-.725, .895), (-.725, .28)], [(-.760, .28), (-.760, .895), (-1.10, .915), (-1.030, .760), (-.930, .56), (-.910, .30)]], foot=.890)
    add('door_cards', cat(*c.cards, bar([(.42, .792, .47), (.10, .786, .463), (-.34, .792, .47)], .0055, .015, .7, 8, up=(0, 1, 0))).both(), 'carbon'); st = lambda x, z: bar(curve([(x + .02, .812, z - .012), (x, .780, z), (x - .15, .777, z + .004), (x - .17, .812, z - .008)], 12), .012, .003, .6, 8, up=(0, 1, 0)).both(); add('sills_top', fewer(c.shelf(.610, -1.40, 22.0), 6, .0005, 3), 'dash'); add('door_strap', st(.14, .668), 'yellow')
    dash(c); c.steering(3, flat=.016, mark='yellow'); c.cage(-.520, 6.65, (-1.360, .500, .690), cant_u=(8.4, 10.6), header=(-.055, -.038, -.028), foot_x=.600, foot_y=.720, r=.0180); sh = c.seats('seat_tan'); c.people(sh, ATLAS); lifted(.014)
    add('tub', cat(c.houses(y0=.462), *[box(-.505, y, .206, 1.25, .660, .016) for y in (-.455, .455)], box(.505, 0, .206, .77, 1.52, .016), *[box(-.02, y, .236, 1.60, .080, .060) for y in (-.780, .780)], box(.890, 0, .530, .03, 1.42, .64), box(-1.300, 0, .600, .80, 1.42, .05, .012), box(-.905, 0, .440, .04, 1.46, .36), box(-1.780, 0, .770, .03, 1.46, .46)), 'lining')
