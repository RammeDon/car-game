"""Number 52, cockpit: the dashboard of 1969 drawn again in 2006. A straight padded brow from door to door, under it one long plate of brushed metal with
everything on it in a row, a second plate that hangs down in the middle, green seats."""
import body as B
import shape as S
from cabin import *
from shape import ATLAS, WB

DY = .37; WHEEL = (.335, .872, .370); DZ = .012
# Clocks in the livery picture: centre and radius in pixels
DIALS = {'tach': (860, 3940, 100), 'oil': (1060, 3920, 74), 'water': (1220, 3920, 74), 'fuel': (1380, 3920, 74)}
def dash(c):
    D = c.dy; edge = lambda y: .436 + .030 * (abs(y) / .70) ** 3
    top = ledge(c, [(1., .984), (.62, .996), (.22, 1.002), (.06, 1.000), (.010, .992), (.0, .976), (.014, .962), (.075, .957), (.110, .950), (.125, .905), (.130, .842), (.30, .800), (.60, .730), (.64, .540)], edge, 1.030); pod = hood([(.398, .1220, .0540, .944, .012), (.404, .1260, .0580, .944, .010), (.480, .1260, .0580, .944, 0), (.600, .1200, .0500, .942, 0), (.720, .1000, .0300, .940, 0)], D, kw=.28, kh=.34); add('dash', cat(top, pod), 'dash')
    f = Board(.460, .846, 9); face = [f.plate([(-.655, .004), (.672, .004), (.672, .106), (-.655, .106)], r=.022, t=.0022)]; lo_ = Board(.440, .838, 14); face.append(lo_.plate([(-.118, -.300), (.118, -.300), (.128, -.006), (-.128, -.006)], r=.016, t=.0050)); rivet = lathe([(0, .0030), (.0030, .0026), (.0046, 0)], 7).rot('x', 90)
    face += [f.on(rivet, y, h, .002) for y in (-.640, -.20, .150, .600) for h in (.014, .096)] + [lo_.on(rivet, y, h, .005) for y in (-.106, .106) for h in (-.018, -.288)]; add('panel', cat(*face), 'panel_brushed'); add('panel_words', f.on(relief(lettering('DIAMONDBACK', .024, track=.03), .0040, .0004, .0018), -.420, .054), 'black_gloss')
    c.screens((.434, .9080, .9800, .160), (.4260, -.330, 1.034, 1.076, .148)); add('gauge_box', cat(*binding(c, .434, D, .9080, .9800, .160, (.4260, -.330, 1.050))), 'black_plastic')
    dl = Dials(DIALS); dl.add('tach', .0440, 200, lambda q, o: f.on(q, .196, .055, .002 + o))
    for k, (key, a) in enumerate((('oil', 110), ('water', 85), ('fuel', 130))): dl.add(key, .0330, a, lambda q, o, y=.092 - .080 * k: f.on(q, y, .055, .002 + o))
    dl.done('chrome', 'red'); sw, tg, rd, wh = [], [], [], []
    for j in range(5): y = .084 - j * .042; sw.append(lo_.put(NUT, y, -.050, .005)); tg.append(lo_.on(flick(1 if j % 2 else -1), y, -.050, .005)); (rd if j in (0, 4) else wh).append(lo_.on(cover() if j in (0, 4) else box(0, -.024, .0010, .022, .006, .0006, .0002, 1), y, -.050, .005))
    for j in range(5): y = .084 - j * .042; sw.append(lo_.put(NUT, y, -.112, .005)); tg.append(lo_.on(flick(-1 if j % 3 else 1), y, -.112, .005)); wh.append(lo_.on(box(0, -.024, .0010, .022, .006, .0006, .0002, 1), y, -.112, .005))
    for j in range(3): y = .072 - j * .072; sw.append(lo_.put(cat(disc(.0230, .006, 26, .002), disc(.0180, .024, 26, .003)), y, -.176, .005)); wh.append(lo_.on(box(0, .011, .0243, .0024, .0100, .0008, .0002, 1), y, -.176, .005))
    rd += [lo_.put(cat(disc(.0170, .010, 22), disc(.0130, .024, 22)), -.066, -.246, .005), bottle(-.700, .090, .372), bottle(-.700, -.090, .372)]; sw += [lo_.put(disc(.0125, .012, 18), y, -.246, .005) for y in (.076, .034, -.008)]
    for y in (-.612, .632): sw.append(f.put(lathe([(.0, .004), (.012, .008), (.026, .006), (.034, .010), (.038, .006), (.039, -.004)], 26), y, .055, .002))
    con = [tunnel([(-.62, .118, .335), (-.30, .118, .385), (0, .120, .415), (.26, .122, .440), (.40, .124, .520), (.47, .126, .640)], z0=.240)]; add('console', cat(*con), 'carbon'); add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*tg), 'alu'); add('red_bits', cat(*rd), 'red'); add('switch_marks', cat(*wh), 'white')
    c.levers((.250, .100, .232, .130, .920), (.100, .044, .156, .058, .825)); shift(('levers', 'knobs'), 0, 0, .006); c.pedals(.780, .262); inner_mirror(.150, 1.262, (.108, 0, 1.300))

def build():
    c = Cabin(S, [(S.f_wind, .035), (S.f_rear, .036), (S.f_gF, .021), (S.f_gR, .020)], WHEEL, DY, -.004, DZ); c.lining([[(.800, .27), (.800, .905), (-.735, .955), (-.735, .30)], [(-.790, .30), (-.790, .955), (-1.12, .975), (-1.060, .800), (-.960, .600), (-.945, .32)]], foot=.950)
    net_ = [tube([(x, .800, z), (x - .06, .796, z - .10)], .0022, 5) for x in np.linspace(.36, -.28, 11) for z in (.560,)] + [tube([(x - .06, .798, .560), (x, .794, .460)], .0022, 5) for x in np.linspace(.36, -.28, 11)]; add('door_cards', cat(*c.cards, bar([(.42, .806, .565), (.05, .798, .560), (-.36, .806, .565)], .0060, .012, .7, 8, up=(0, 1, 0)), *net_).both(), 'carbon')
    st = lambda x, z: bar(curve([(x + .02, .836, z - .012), (x, .802, z), (x - .15, .799, z + .004), (x - .17, .836, z - .008)], 12), .012, .003, .6, 8, up=(0, 1, 0)).both(); add('sills_top', fewer(c.shelf(.560, -1.44, 22.0), 6, .0005, 3), 'dash'); add('door_strap', st(.10, .760), 'yellow')
    dash(c); c.steering(3, flat=.0, slots=False, mark='yellow', r=.0165); c.cage(-.500, 6.65, (-1.420, .510, .760), cant_u=(8.4, 10.6), header=(.000, .018, .028), foot_x=.560, foot_y=.735, r=.0205); sh = c.seats('seat_green'); c.people(sh, ATLAS)
    add('tub', cat(c.houses(y0=.485), *[box(-.505, y, .247, 1.25, .680, .018) for y in (-.460, .460)], box(.505, 0, .247, .77, 1.56, .018), *[box(-.02, y, .270, 1.66, .090, .040) for y in (-.810, .810)], box(.890, 0, .580, .03, 1.46, .68), box(-1.340, 0, .660, .86, 1.46, .05, .012), box(-.950, 0, .480, .04, 1.50, .40), box(-1.820, 0, .820, .03, 1.42, .46)), 'lining')
