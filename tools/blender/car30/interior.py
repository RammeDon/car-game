"""Number 30, cockpit: flat black dashboard of its time with round dials, open cage, bare painted metal, plain door cards.
Seats, steering wheel and arms are the ones of number 17, moved to this car; the people come from crew.py."""
from body import *
from parts import fix_up, ring
from data import DX, DZ
import car_interior as C17
import carlib, crew, crewstyle
DY = .37; tubes = C17.tubes
def moved(name, soup, mat, uv=None, **k): return add(name, soup.move(DX, 0, DZ), mat, uv, **k)
def dial_uv(cx, cy, r): return lambda P, N, U: np.stack([(cx + U[:, 0] * r) * PX, 1 - (cy - U[:, 1] * r) * PX], 1)
DIALS = {'tach': (3914, 640, 150), 'oil': (3914, 900, 90), 'water': (3914, 1100, 90), 'fuel': (3914, 1300, 90)}   # centre and radius in the livery atlas

def lining():
    # Inner skins of pillars, roof and doors from the same surfaces as the outside
    g = fix(green_sheet(2.0))
    for f, wd in ((f_wind, .001), (f_rear, .001), (f_gF, .001), (f_gR, .001)): _, g = g.split(lambda p, u: f(p, u) + wd)
    _, g = g.split(lambda p, u: p[:, 2] - top(p[:, 0], p[:, 1]) + .004); add('lining', lighter(g.offset(-.016).flip(), None, 5, .0005, 2).both(), 'shell')
    x = np.linspace(.50, -1.42, 20); y = plan(GB, np.linspace(4.2, 10.6, 80))[0]; yy = np.interp(-x, -y[:, 0], y[:, 1]); z = top(x, yy)
    # Door card: a plain flat sheet with a pull strap, a pocket and a row of screws; bare painted metal around it
    b = fix(body_sheet(2.4)); door, _ = b.split(lambda p, u: when(p[:, 1] > .45, np.maximum(poly_sdf(xz(p), [(.74, .24), (.74, .935), (-1.36, .935), (-1.36, .24)]), p[:, 2] - CREASE(p[:, 0]) - .028))); _, door = door.split(lambda p, u: when(p[:, 0] < -.4, f_open(AR, .115)(p))); shell = door.offset(-.050).flip()
    cx, cz = np.meshgrid(np.linspace(.62, -.47, 14), np.linspace(.36, .895, 8), indexing='ij'); card = Soup(*[getattr(fix(grid(np.stack([cx, sidey(cx, cz) - .064, cz], -1), np.tile([0, -1.0, 0], (14, 8, 1)))), k) for k in 'PNU'])
    e = card.edges(); add('door_cards', cat(card, wall(e, vec=(0, .012, 0))).both(), 'dash')
    shelf = grid(np.stack([np.stack([x, yy - .006, z + .004], 1), np.stack([x, np.interp(x, [-1.42, -1.2, .5], [.60, .69, .705]), z - .001], 1)], 1)); cap = fix_up(shelf); lip = wall(near(cap.edges(), lambda p, u: np.abs(p[:, 1] - np.interp(p[:, 0], [-1.42, -1.2, .5], [.60, .69, .705])) + 0), vec=(0, .012, -.055)); lip = fix(Soup(lip.P, lip.N * np.sign(-lip.N[..., 1:2]), lip.U)); add('sills_top', cat(cap, lip, box(.565, .700, .845, .250, .055, .130, .006)).both(), 'dash')
    scr = [lathe([(0, .0035), (.0045, .003), (.006, 0)], 8).scale(1, -1, 1).move(a, float(sidey(a, c)) - .0645, c) for a, c in [(q, .875) for q in np.linspace(.58, -.43, 6)] + [(q, .38) for q in np.linspace(.58, -.43, 6)] + [(.59, .62), (-.44, .62)]]; add('door_bits', cat(*scr, tube(curve([(.14, .745, .720), (.10, .715, .735), (-.02, .712, .738), (-.06, .745, .722)], 18), .0095, 8), box(.45, .742, .800, .085, .022, .024, .006), lathe([(0, .030), (.024, .028), (.028, .020), (.028, 0)], 18).scale(1, -1, 1).move(-.22, .752, .60)).both(), 'alu')
    pock = [box(.28, .722, .455, .34, .010, .13, .004), box(.28, .737, .392, .34, .030, .008, .002)]; strap = box(-.21, .735, .47, .30, .012, .035, .005); add('door_pocket', cat(*pock).both(), 'carbon'); add('door_strap', strap.both(), 'harness'); add('door_shell', lighter(shell, None, 5, .0005, 2).both(), 'shell')

def dash():
    """A straight slab from door to door with a square hood over the driver's dials, everything sharp and black."""
    prof = rounded([(.600, .934), (.470, .934), (.418, .918), (.414, .882), (.436, .800), (.470, .770), (.600, .760)], [.004, .010, .010, .008, .010, .01, .004], 4); w = .700
    s = extrude(prof, -w, w, .003); P = s.P.copy(); P[..., 1] *= 1 - .150 * smooth(.42, .60, P[..., 0]); low = extrude(rounded([(.60, .765), (.476, .765), (.505, .640), (.60, .600)], .008, 3), -.665, .665, .003)
    # Binnacle: hood, side cheeks and a flat panel facing the driver
    hood = rounded([(.520, .972), (.335, .984), (.318, .979), (.318, .974), (.400, .966), (.520, .954)], [.01, .006, .003, .002, .01, .004], 4); hd = extrude(hood, DY - .168, DY + .168, .003); ch = [extrude(rounded([(.520, .968), (.330, .980), (.352, .800), (.520, .780)], .006, 3), DY + q * .164 - .004, DY + q * .164 + .004, .002) for q in (1, -1)]; pn = extrude(rounded([(.500, .966), (.372, .968), (.392, .790), (.500, .790)], .003, 3), DY - .162, DY + .162, .001)
    add('dash', cat(Soup(P, s.N, s.U), low, hd, *ch, pn), 'dash')
    face = lambda y, z, out=0.0: np.array([.3715 + (.968 - z) * .1124 - out, y, z])   # on the sloping panel
    nrm = np.array([-.9937, 0, .1117]); up = np.array([-.1117, 0, .9937])
    # Digital display where number 17 has it, tachometer straight below, two small dials beside it
    gz, gh, gw = .9385, .0225, .0800; q = [[face(DY + s * gw, gz + t * gh, .0065) for t in (-1, 1)] for s in (1, -1)]; add('gauge_face', fix(grid(np.array(q), np.tile(nrm, (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float))), 'gauge')
    fr = []; 
    for a, b, c, d in ((0, gh + .004, gw + .006, .004), (0, -gh - .004, gw + .006, .004)): fr.append(box(0, 0, 0, .012, 2 * c, 2 * d * .9, .0015).rot('y', -6.4).move(*face(DY, gz + b, .004)))
    for s in (1, -1): fr.append(box(0, 0, 0, .012, .008, 2 * gh + .008, .0015).rot('y', -6.4).move(*face(DY + s * (gw + .004), gz, .004)))
    trip = cat(box(.452, -.34, .9635, .070, .170, .064, .006, 2), box(.452, -.215, .952, .05, .050, .040, .005)); add('gauge_box', cat(*fr, trip), 'black_plastic'); t = grid(np.array([[[.4165, -.262, .942], [.4165, -.262, .985]], [[.4165, -.412, .942], [.4165, -.412, .985]]]), np.tile([-1., 0, 0], (2, 2, 1)), np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float)); add('trip_face', fix(t), 'trip')
    def dial(y, z, r, key, bez=.004):
        th = np.linspace(0, 2 * math.pi, 41); c = face(y, z, .0045); rr = np.linspace(0, 1, 3); P_ = c + (rr[None, :, None] * r) * (np.cos(th)[:, None, None] * np.array([0, -1.0, 0]) + np.sin(th)[:, None, None] * up); U = np.stack([rr[None] * np.cos(th)[:, None], rr[None] * np.sin(th)[:, None]], -1); f = fix(grid(P_, np.tile(nrm, (41, 3, 1)), U)); cx, cy, pr = DIALS[key]; f = Soup(f.P, f.N, dial_uv(cx, cy, pr)(None, None, f.U.reshape(-1, 2)))
        bz = lathe([(r - .0005, .004), (r, .0085), (r + bez * .6, .0095), (r + bez, .0075), (r + bez, 0)], 40).rot('z', 90).rot('y', -6.4 + 0).move(*face(y, z, 0)); return f, bz
    faces, bz, needles = [], [], []
    for y, z, r, k in ((DY, .8520, .0545, 'tach'), (DY + .108, .8600, .0330, 'oil'), (DY - .108, .8600, .0330, 'water'), (DY + .127, .9350, .0230, 'fuel')):
        if k == 'fuel': continue
        f, b = dial(y, z, r, k); faces.append(f); bz.append(b); a = math.radians({'tach': 225, 'oil': 110, 'water': 95}[k]); d = math.cos(a) * np.array([0, -1.0, 0]) + math.sin(a) * up; c = face(y, z, .0075); needles.append(tube([c - d * r * .18, c + d * r * .80], [.0016, .0007], 5)); needles.append(lathe([(0, .0035), (.0045, .003), (.0055, 0)], 14).rot('z', 90).move(*face(y, z, .006)))
    add('dials', cat(*faces), 'paint'); add('dial_rims', cat(*bz), 'black_gloss'); add('dial_needles', cat(*needles), 'red')
    # Switch panel in the middle: two rows of toggles with guards, fuses, a red master switch
    sw, al, rd = [], [], []; mp = extrude(rounded([(.460, .905), (.4085, .905), (.4285, .800), (.460, .800)], .003, 3), -.195, .105, .001); ang = -10.8; px = lambda z: .4085 + (.905 - z) * .1905
    for j, z in enumerate((.880, .842)):
        for i in range(6): y = .080 - i * .036; x = px(z); al.append(tube([(x, y, z), (x - .019, y, z + (.006 if (i + j) % 3 else -.006))], [.0030, .0038], 7)); sw.append(lathe([(0, .0045), (.0062, .004), (.0072, 0)], 8).rot('z', 90).move(x, y, z))
    for i in range(7): sw.append(box(px(.814) - .003, .080 - i * .020, .814, .008, .013, .012, .001))
    for y in (-.160,): rd.append(lathe([(0, .026), (.0125, .024), (.0145, .018), (.0145, .010), (.018, .006), (.018, 0)], 18).rot('z', 90).move(px(.866), y, .866))
    con = rounded([(.56, .30), (.56, .775), (.455, .775), (.405, .600), (.30, .505), (-.12, .470), (-.12, .30)], [.01, .01, .02, .05, .08, .01, .01], 5); add('console', cat(mp, extrude(con, -.105, .105, .006)), 'carbon'); add('switches', cat(*sw), 'black_gloss'); add('toggles', cat(*al), 'alu')
    add('red_bits', cat(*rd, lathe([(0, -.19), (.050, -.18), (.055, -.15), (.055, .15), (.040, .19), (.015, .20), (0, .20)], 20).move(-.72, -.05, .42)), 'red')
    # Shift lever with a boot plate, hydraulic hand brake, pedals, floor
    lev = cat(tube(curve([(.060, .055, .47), (.085, .060, .66), (.115, .085, .815)], 16), .0085, 10), tube(curve([(-.05, -.030, .44), (.00, -.010, .60), (.110, .015, .800)], 16), .0110, 10), box(.055, .05, .492, .17, .15, .006, .002), box(-.03, -.03, .485, .12, .04, .05, .006)); add('levers', lev, 'alu'); add('knobs', cat(ball(.118, .087, .832, .0265, 18, 12), tube([(.078, .008, .735), (.116, .0165, .815)], .0165, 12), lathe([(0, .06), (.018, .058), (.030, .035), (.038, .012), (.046, 0)], 20).rot('x', 90).move(.062, .056, .494)), 'rubber')
    ped = [box(.735, DY + y, .385, .014, .058, .080, .004) for y in (.095, 0)] + [box(.735, DY - .10, .365, .014, .050, .150, .004)] + [tube([(.748, DY + y, .40), (.775, DY + y, .56)], .008, 6) for y in (.095, 0, -.10)]; add('pedals', cat(*ped, box(.52, DY, .262, .40, .46, .006, .002), box(.64, -DY, .30, .012, .44, .14, .003).rot('y', 0)), 'alu')
    add('tub', cat(*[box(-.355, y, .245, .97, .638, .02) for y in (-.431, .431)], box(.455, 0, .245, .65, 1.50, .02), *[box(-1.08, y, .245, .52, w, .02) for y, w in ((-.215, .39), (.325, .17))], box(-.25, 0, .360, 1.6, .25, .06, .02), *[box(-.25, y, .285, 1.6, .012, .10) for y in (-.119, .119)], box(.80, 0, .56, .03, 1.44, .64), box(-1.36, 0, .660, .04, .82, .66), box(-1.36, 0, .87, .04, 1.24, .14), *[box(.77, s * .735, .56, .10, .03, .66) for s in (1, -1)], box(-1.12, 0, .4745, .46, .82, .291, .05), *[box(-.897, y, .290, .012, w, .10) for y, w in ((-.215, .39), (.325, .17))], box(-.835, 0, .53, .02, 1.42, .55), box(-1.12, 0, .800, .60, 1.36, .012, .003)), 'shell')
    add('int_mirror_body', cat(box(.095, 0, 1.238, .020, .230, .054, .008, 3), tube([(.10, 0, 1.255), (.115, 0, 1.318)], .006, 6)), 'black_plastic'); add('int_mirror', box(.0835, 0, 1.238, .002, .214, .042, .0008), 'mirror')

def cage():
    """Welded tubes along pillars and roof with a cross behind the seats and flat bars in the doors."""
    p = []; ins = lambda s_, z, d: (lambda q: (q[0], q[1] - d, z))(corner(s_, z))
    for s in (1, -1):
        A = [corner(4.05, z) for z in (.97, 1.13, 1.27)]; p += [[(.585, s * .705, .27), (.560, s * .705, .80), (A[0][0] - .055, s * (A[0][1] - .060), .97), (A[1][0] - .050, s * (A[1][1] - .055), 1.13), (A[2][0] - .055, s * (A[2][1] - .050), 1.272), (-.10, s * .540, 1.308), (-.54, s * .535, 1.302)]]
        p += [[(-.585, s * .690, .27), (-.578, s * .690, .90), (-.562, s * .610, 1.17), (-.548, s * .520, 1.290), (-.545, s * .40, 1.312)], [(-.56, s * .52, 1.275), (-1.28, s * .52, .84)], [(.570, s * .705, .36), (-.580, s * .690, .74)], [(.565, s * .705, .68), (-.585, s * .690, .40)], [(-.545, s * .40, 1.312), (-.545, 0, 1.318)]]
    p += [[(.008, .515, 1.292), (.010, 0, 1.312), (.008, -.515, 1.292)], [(-.03, .50, 1.302), (-.53, -.46, 1.306)], [(-.03, -.50, 1.302), (-.53, .46, 1.306)], [(-.578, .690, .90), (-.578, -.690, .90)], [(-.555, .54, 1.262), (-.582, -.68, .38)], [(-.555, -.54, 1.262), (-.582, .68, .38)], [(.560, .70, .72), (.560, -.70, .72)]]
    st = [q for q in p if len(q) == 2]; bent = [q for q in p if len(q) > 2]; gus = []
    for s in (1, -1): gus += [extrude([(.02, 1.302), (-.10, 1.316), (-.02, 1.235), (.045, 1.262)], min(s * .528, s * .532), max(s * .528, s * .532), .001)]
    pads = [tube(curve([(-.10, s * .540, 1.308), (-.32, s * .539, 1.306), (-.54, s * .535, 1.302)], 10)[1:-1], .0285, 12) for s in (1, -1)]; feet = [box(x, s * y, .262, .12, .10, .008, .002) for s in (1, -1) for x, y in ((.585, .69), (-.585, .68))]
    add('cage', cat(*[tube(q, .0200, 10) for q in st], *[tube(curve(q, 40), .0200, 10) for q in bent], *gus, *feet), 'cage'); add('cage_pads', cat(*pads), 'fabric')

def build():
    lining(); dash(); cage(); wolf = I.place(I.emblem(.0440, .0022, .0005), (.0390, 0, .001), (-1, 0, 0)); C17.add = lambda n, s, m, *a, **k: add(n, cat(s, wolf), 'alu', *a, **k) if n == 'steer_buttons' else add(n, s, m, *a, **k); C17.steering(); C17.add = add; C17.arms();     # the wolf sits on the hub, between the keys
    sh, ins, rl = zip(*[C17.seat(s) for s in (1, -1)])
    moved('seat_shell', cat(*sh), 'carbon'); moved('seat_pad', cat(*ins), 'fabric'); moved('seat_rails', cat(*rl), 'alu'); crew.build(carlib.add, DY, (DX, 0, DZ), crewstyle.ATLAS['30'], sh[0].move(DX, 0, DZ))
