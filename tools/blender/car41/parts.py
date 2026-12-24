"""Number 41: wheels, brakes, suspension, spoiler, auxiliary lamps with lighthouse lenses, mirrors, flaps, exhaust, underbody and everything else that is bolted on."""
from body import *

def wheel():
    """Gravel tyre on a one-piece wheel with eight straight spokes; the bird on the cap."""
    R = RW; prof = [(.2050, -.096), (.2120, -.1035), (.231, -.1080), (.256, -.1075), (.279, -.1040), (.294, -.0980), (.3030, -.0880), (.3045, -.070), (.3055, 0), (.3045, .070), (.3030, .0880), (.294, .0980), (.279, .1040), (.256, .1075), (.231, .1080), (.2120, .1035), (.2050, .096)]
    th = np.linspace(0, 1, len(prof)); prof = np.stack([np.interp(np.linspace(0, 1, 31), th, np.array(prof)[:, k]) for k in (0, 1)], 1); tyre = lathe(prof, 60); lines = [tubering(.2240, .1072, .0014, 60), tubering(.2240, -.1072, .0014, 60), tubering(.2640, .1066, .0011, 60), tubering(.2700, .1056, .0009, 60)]
    N = 40; st = 2 * math.pi / N; tr = []
    for k in range(N): # square blocks in five rows, the shoulders pulled down over the edge
        a = k * st; tr += [block(R, s * .0850, .0290, .0370, a + (0 if s > 0 else .5 * st), .296, R, s * .001, .0050) for s in (1, -1)] + [block(R, s * .0475, .0330, .0360, a + (.42 if s > 0 else .92) * st, .3025, R, s * .0035) for s in (1, -1)] + [block(R, 0, .0400, .0300, a + .20 * st, .3035, R, .0050)]
    add('tyre', cat(tyre, *lines, *tr), 'rubber', lambda P, N, U: np.stack([np.arctan2(P[:, 2], P[:, 0]) / (2 * np.pi) + .5, np.clip((np.hypot(P[:, 0], P[:, 2]) - .19) / .125, 0, 1)], 1))
    lip = lathe([(.2140, -.0950), (.2185, .0975), (.2185, .1010), (.2160, .1030), (.2120, .1030), (.2085, .1000), (.2060, .0920), (.2035, .0740), (.2015, .0640)][1:], 64, inward=True); barrel = lathe([(.2015, .0640), (.1960, .0480), (.1930, .0200), (.1930, -.0600), (.2010, -.0820), (.2080, -.0950), (.2180, -.1005)], 60, inward=True); outer = lathe([(.2040, .0945), (.1980, .0600), (.1965, -.0600), (.2040, -.0950)], 40)
    ns = 8; sp = []
    for k in range(ns):
        # straight bar with a groove down the middle and a foot at the rim
        pol = rounded([(-.0165, .050), (.0165, .050), (.0165, .168), (.0290, .1965), (-.0290, .1965), (-.0165, .168)], [.001, .001, .020, .001, .001, .020], 4); s = extrude(pol, .0440, .0640, .0030); r = np.hypot(s.P[..., 0], s.P[..., 2]); P = s.P.copy(); P[..., 1] += .0060 * smooth(.09, .195, r) * (P[..., 1] > .05); s = Soup(P, s.N, s.U)
        web = extrude([(-.0050, .055), (.0050, .055), (.0050, .190), (-.0050, .190)], .0200, .0450, .002); sp += [cat(s, web).rot('y', 360 * k / ns)]
    seat_ = lathe([(.1800, .0520), (.1800, .0660), (.1815, .0690), (.1815, .0690), (.1960, .0700), (.2015, .0640)], 64); hub = cat(lathe([(.0270, .0660), (.0300, .0680), (.0300, .0680), (.0610, .0680), (.0660, .0650), (.0680, .0560), (.0680, .010)], 40), lathe([(0, .0730), (.0230, .0730), (.0262, .0712), (.0270, .0660)], 28))
    letters = [bent_word('HJULSPOR', .0200, .2465, a) for a in (math.pi / 2, -math.pi / 2)]; add('rim', cat(hub, seat_, *sp, lip, barrel, outer, *letters), 'rim_sand')
    nut = cat(lathe([(0, .0850), (.0062, .0850), (.0088, .0818), (.0092, .0660)], 6), lathe([(.0125, .0680), (.0125, .0698), (.0090, .0698)], 14)).move(.0465, 0, 0); emb = Soup(*[getattr(bird(.0440, .0720, .0745, .0003, .012), k)[..., i] if k != 'U' else bird(.0440, .0720, .0745, .0003, .012).U for k, i in (('P', [0, 2, 1]), ('N', [0, 2, 1]), ('U', None))]); emb = fix(Soup(emb.P * [-1, 1, 1], emb.N * [-1, 1, 1], emb.U)); valve = tube([(.1880, .0660, .0), (.1800, .0760, .0)], .0032, 7); add('nuts', cat(ring(nut, 5, start=18), emb, valve.rot('y', 22.5)), 'alu')
    # Brake: vented disc on a black-red bell, four-piston caliper in the yellow of the maker
    DR = .1560; vanes = ring(box(.125, .0040, 0, .056, .0125, .0035), 24); disc = cat(lathe([(.0840, .0215), (.0840, .0215), (DR - .001, .0215), (DR, .0205), (DR, .0095), (DR, .0095), (.0840, .0095)], 60), lathe([(.0840, -.0015), (.0840, -.0015), (DR, -.0015), (DR, -.0125), (DR - .001, -.0135), (.0840, -.0135)], 60), vanes, lathe([(.0, .0410), (.0660, .0410), (.0740, .0370), (.0790, .0260), (.0800, .0215), (.0860, .0215)], 40))
    slot = box(0, .0217, 0, .0018, .0006, .050).rot('y', 30).move(.120, 0, 0); hole = disk(.0036, .0219, 7); add('disc', disc, 'steel'); add('disc_holes', cat(ring(slot, 10), ring(hole.move(.0815, 0, 0), 10, start=9)), 'black_plastic')
    sect = lambda r0, r1, a0, a1, n=12: [(r1 * math.cos(t), r1 * math.sin(t)) for t in np.linspace(a0, a1, n)] + [(r0 * math.cos(t), r0 * math.sin(t)) for t in np.linspace(a1, a0, n)]; A = math.radians(33); cal = [extrude(sect(.108, .1780, -A, A), .0250, .0400, .003), extrude(sect(.108, .1780, -A, A), -.0370, -.0170, .003)]
    for a0, a1 in ((-A, -A + .16), (-.05, .05), (A - .16, A)): cal.append(extrude(sect(.1600, .1810, a0, a1, 5), -.0360, .0390, .002))
    for t in (-.30, .30): cal.append(lathe([(0, .0420), (.0150, .0420), (.0170, .0400), (.0170, .0380)], 18).move(.134 * math.cos(t), 0, .134 * math.sin(t)))
    add('caliper', cat(*cal).rot('y', 180), 'signal'); add('knuckle', cat(box(0, -.055, 0, .085, .055, .16, .018), lathe([(0, -.014), (.052, -.014), (.052, -.10), (.032, -.12), (0, -.12)], 24)), 'steel')
def bent_word(t, cap, r0, start):
    """Raised letters on the tyre wall, bent round the axle."""
    L, w = glyphs(t, SAIRA, cap, .003); s = cat(*[solid(l, 0, .0006) for l in L]); s = Soup(s.P[(s.N[..., 2] > .5).all(1)], s.N[(s.N[..., 2] > .5).all(1)], s.U[(s.N[..., 2] > .5).all(1)]); r = r0 + s.P[..., 1]; a = start + s.P[..., 0] / r0; P = np.stack([np.cos(a) * r, np.interp(r, [.2310, .2560, .2790], [.1088, .1083, .1048]) + .0006, np.sin(a) * r], -1); return fix(Soup(P, np.tile([0, 1.0, 0], (len(P), 3, 1)), s.U * 0))
def suspension():
    top_ = (-.018, -.215, .480); add('damper', cat(tube([(0, -.105, .01), (-.006, -.142, .17)], .029, 16), tube([(-.006, -.142, .17), top_], .013, 10), lathe([(0, .004), (.050, .004), (.058, 0), (.050, -.006), (0, -.006)], 20).rot('x', 90).rot('x', 12).move(-.0045, -.134, .135)), 'alu'); add('spring', spring((-.005, -.137, .142), top_, wire=.0066, turns=6.4), 'signal')
    add('arms', cat(tube([(0, -.07, -.085), (.03, -.42, -.050)], .017, 8), tube([(.01, -.09, -.085), (-.26, -.40, -.050)], .015, 8), tube([(0, -.07, 0), (0, -.46, .018)], .015, 10), tube([(-.10, -.08, .02), (-.11, -.44, .03)], .010, 8), lathe([(.0, -.115), (.036, -.12), (.043, -.16), (.034, -.20), (.017, -.22)], 16)), 'black_plastic')

def wing_uv(P, N, U):
    """Lettering strip of the livery on the upper side of the plank, plain sand on the rest."""
    ok = U[:, 0] < 5; w = patch_uv('yellow')(P, N, U); w[ok] = np.stack([(3598 - U[ok, 0] * 720) / 4096, 1 - (3498 + U[ok, 1] * 190) / 4096], 1); return w
def spoiler():
    """A plank across the boot on four bolted feet, square end plates: no show, just enough."""
    h = .640; x0, z0 = -2.150, 1.086; add('wing', wing_plane(x0, z0, .205, .085, .045, -9, h), 'paint', wing_uv); deck = lambda x, y=0: float(top(np.array(x), np.array(abs(y))))
    P = rounded([(-2.105, .985), (-2.352, .972), (-2.385, 1.092), (-2.378, 1.158), (-2.135, 1.112)], [.008, .02, .02, .014, .02], 4); add('wing_ends', cat(*[slab(P, s * (h + .005), .009, .002) for s in (1, -1)]), 'paint', patch_uv('base'))
    st = rounded([(-2.165, .952), (-2.300, .944), (-2.312, 1.0935), (-2.252, 1.0835), (-2.205, 1.0750)], .006, 3); stay = [extrude(st, y - .0035, y + .0035, .001) for y in (-.38, -.13, .13, .38)]; feet = [box(-2.232, y + .016, deck(-2.232, y) + .003, .135, .036, .006, .0015) for y in (-.38, -.13, .13, .38)] + [box(-2.225, s * (h - .016), deck(-2.225, h) + .003, .200, .040, .006, .0015) for s in (1, -1)]; bolts = []
    for y in (-.38, -.13, .13, .38): bolts += [hexhead(.0060, .0045).rot('x', 90).move(x, y + .022, deck(x, y) + .006) for x in (-2.185, -2.280)]
    for s in (1, -1): bolts += [hexhead(.0062, .0050).scale(1, s, 1).move(x, s * (h + .0095), z) for x, z in ((-2.172, 1.0830), (-2.318, 1.1065), (-2.150, 1.005), (-2.310, 1.000))]
    add('wing_metal', cat(*stay, *feet, *bolts), 'alu')

def pods():
    """Four auxiliary lamps on a bolted channel over the nose. Their glass is stepped in rings like the lens of a lighthouse."""
    body, ref, gl, ch = [], [], [], []; r = .0860; px = lambda y: 2.060 - y * y * .20
    for y in (.165, .490):
        x = px(y); z = float(top(1.95, y)) + .108; body.append(lathe([(0, .080), (.030, .079), (.056, .068), (.074, .046), (.0835, .018), (r, .0), (r + .003, -.002), (r + .003, -.013), (r - .004, -.0145)], 38).rot('z', 90).move(x, y, z)); ref.append(lamp(r - .005, .056, 36).move(x + .004, y, z)); ch.append(lathe([(r - .004, -.0145), (r - .002, -.0170), (r + .002, -.0160), (r + .003, -.013)], 38).rot('z', 90).move(x, y, z)); ref.append(lathe([(0, .030), (.0115, .029), (.0150, .022), (.0155, .010), (.0140, .010), (0, .027)], 16).rot('z', -90).move(x - .034, y, z))
        rr = []; m = 7
        for i in range(m): a, b = r * .955 * i / m, r * .955 * (i + 1) / m; rr.append((a, b))
        th = np.linspace(0, 2 * math.pi, 37); F = []
        for i, (a, b) in enumerate(rr): # every ring is a slice of a strong lens: the normals lean outwards more and more, then start again
            q = np.linspace(a, b, 3); T, Q = np.meshgrid(th, q, indexing='ij'); lean = .10 + .55 * (Q - a) / (b - a) * (.35 + .65 * (i + 1) / m); xx = .0135 - .8 * Q ** 2 + .0016 * (1 - (Q - a) / (b - a)); P = np.stack([xx, Q * np.cos(T), Q * np.sin(T)], -1); N = np.stack([0 * Q + 1, np.cos(T) * lean, np.sin(T) * lean], -1); F.append(fix(grid(P, N / np.linalg.norm(N, axis=-1, keepdims=True))))
        gl.append(cat(*F).move(x, y, z)); hoop = np.linspace(0, 2 * math.pi, 41)[:-1]
        body += [box(x - .040, y, z - .092, .036, .034, .020, .003), box(x - .040, y, z - .0800, .034, .100, .007, .002)] + [tube([(x - .040, y + s * .042, z - .100), (x - .040, y + s * .042, z - .066)], .0055, 6) for s in (1, -1)]
    yy = np.linspace(-.660, .660, 25); zz = top(np.full(25, 1.95), yy); c = np.stack([px(yy) - .040, yy, zz + .0085], 1); prof = [(-.020, -.0055), (.020, -.0055), (.020, .0055), (-.020, .0055)]; G = np.stack([c + [a, 0, b] for a, b in prof], 1); chan = cat(*[fix(grid(G[:, [i, (i + 1) % 4]], np.tile(np.array([(0, 0, -1.), (1., 0, 0), (0, 0, 1.), (-1., 0, 0)][i]), (25, 2, 1)))) for i in range(4)], *[box(c[k][0], c[k][1], c[k][2], .040, .003, .011) for k in (0, -1)]); feet = [box(px(y) - .040, y, float(top(1.98, y)) + .001, .060, .046, .010, .002) for y in (.325, .640)] + [hexhead(.0060, .0045).rot('x', 90).move(px(y) - .040, y, float(top(1.95, y)) + .0135) for y in (.325, .640)]
    add('pod_body', cat(cat(*body, *feet).both(), chan), 'black_gloss'); add('pod_reflector', cat(*ref, *ch).both(), 'chrome'); add('pod_glass', cat(*gl).both(), 'lens')

def panes():
    """Screwed plastic side windows with a sliding hatch in the front ones, jacking tubes in the sills."""
    out, scr, jack = [], [], []; at = lambda q, o=.0015: np.array([(x, float(glassy(x, z)) + o, z) for x, z in q]); fr = rounded([(.085, .985), (-.250, .993), (-.254, 1.185), (.018, 1.180)], .008, 3); out.append(tube(at(fr), .0032, 6, closed=True)); out.append(tube(at([(-.090, .989), (-.096, 1.085), (-.102, 1.182)]), .0030, 6)); s = at([(-.112, 1.085)])[0]; out.append(box(s[0], s[1] + .003, s[2], .010, .010, .045, .003))
    l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([GR, GR[:1]]), axis=0), axis=1))]; m = GR.mean(0); t = np.linspace(0, l[-1], 19)[:-1]; q = np.c_[np.interp(t, l, np.r_[GR[:, 0], GR[0, 0]]), np.interp(t, l, np.r_[GR[:, 1], GR[0, 1]])]; d = m - q; q = q + d / np.linalg.norm(d, axis=1, keepdims=True) * .017; scr += [lathe([(0, .0022), (.0034, .0020), (.0046, 0)], 7).rot('x', 20).move(*r) for r in at(q, -.0022)]
    for x in (.640, -.640): jack += [lathe([(.0170, .004), (.0215, .004), (.0230, .0025), (.0230, -.002)], 20).move(x, .8690, .272), disk(.0172, .0012, 20).move(x, .8690, .272)]
    add('hatches', cat(*out, *jack).both(), 'black_plastic'); add('screws', cat(*scr).both(), 'alu')

def trim():
    # Mirrors: upright rectangles on a black foot in the corner of the window
    h = box(.392, .905, 1.040, .070, .185, .128, .016, 3); sk = lambda P: np.stack([P[..., 0] + (P[..., 1] - .905) * -.16 - .22 * np.maximum(0, P[..., 0] - .392) * np.abs(P[..., 1] - .905), P[..., 1], P[..., 2]], -1); add('mirrors', Soup(sk(h.P), h.N, h.U).both(), 'paint', patch_uv('base')); q = np.array(rounded([(.078, .048), (-.078, .048), (-.078, -.048), (.078, -.048)], .010, 4)); gm = extrude(q, -.002, .002, .0006).rot('z', 90).move(.3560, .905, 1.040); add('mirror_glass', Soup(sk(gm.P), gm.N, gm.U).both(), 'mirror')
    sail = [(ax_(.957) - .054, .959), (ax_(1.105) - .050, 1.105), (ax_(1.105) - .070, 1.105), (ax_(.957) - .200, .962)]; s = extrude(rounded(sail, .005, 3), 0, .007, .002); P = s.P.copy(); P[..., 1] += glassy(P[..., 0], P[..., 2]); add('mirror_arm', cat(Soup(P, s.N, s.U), tube([(.385, .735, 1.010), (.392, .790, 1.018), (.392, .840, 1.026)], [.020, .017, .019], 10)).both(), 'black_plastic')
    hd = []
    for x in (-.300, -1.090): y = float(sidey(x, .795)); hd += [box(x, y + .0015, .7950, .150, .005, .046, .0018), box(x + .006, y + .0095, .8020, .116, .014, .017, .003), lathe([(0, .006), (.0080, .0055), (.0090, 0)], 14).move(x - .082, y + .0005, .795)]
    add('handles', cat(*hd).both(), 'black_plastic'); add('repeater', box(.850, float(sidey(.850, .650)) + .003, .650, .056, .009, .020, .003).both(), 'lens_orange')
    # Wipers, bonnet and boot pins, aerials
    wp = []
    for y0, y1 in ((.10, .590), (-.53, -.02)): z0 = .955; x0 = float(windx(y0, .980)); p0 = np.array([x0 + .030, y0, z0]); yy = np.linspace(y0 + .03, y1, 9); zz = np.linspace(.998, 1.006, 9); bl = np.stack([windx(yy, zz) + .0085, yy, zz + .004], 1); m = bl[5]; wp += [tube(np.array([p0, (p0 + m) / 2 + [.010, 0, .012], m + [.006, 0, .005]]), [.0085, .0065, .0045], 8), tube(bl, .0042, 6), lathe([(0, .016), (.011, .015), (.013, 0)], 12).rot('x', 90).move(*p0 - [0, 0, .010])]
    pin = cat(lathe([(0, .0050), (.018, .0045), (.0215, .0020), (.022, 0)], 20), lathe([(0, .019), (.0045, .0185), (.0055, .004)], 10), tube([(-.012, .011, 0), (.022, .011, 0)], .0016, 5)).rot('x', 90); pins = [pin.move(x, y, float(top(x, abs(y))) + .0005) for x, y in ((1.880, .610), (1.880, -.610), (.930, .660), (.930, -.660), (-2.200, .660), (-2.200, -.660))]
    aer = [tube([(-1.02, .22, float(roof(-1.02, .22)) - .005), (-1.10, .224, 1.60), (-1.235, .230, 1.84)], [.0042, .0026, .0012], 6), lathe([(0, .034), (.010, .031), (.017, .004), (.019, 0)], 14).rot('x', 90).move(-1.02, .22, float(roof(-1.02, .22)) - .001), box(-.96, -.24, float(roof(-.96, .24)) + .010, .085, .062, .020, .006)]
    add('wipers', cat(*wp, *aer), 'black_plastic'); add('pins', cat(*pins), 'alu')
    # Roof flap: a flat lid in a frame, propped open towards the front
    xs, ys = np.linspace(-.600, -.250, 9), np.linspace(-.190, .190, 15); X, Y = np.meshgrid(xs, ys, indexing='ij'); lift = lambda x: .012 + .042 * (x + .600) / .350; Z = roof(X, Y) + lift(X); up = fix_up(grid(np.stack([X, Y, Z], -1))); under = up.move(0, 0, -.007).flip(); add('roofvent', cat(up, under, wall(up.edges(), vec=(0, 0, -.007))), 'paint', top_uv)
    f = lambda x, y, o: np.array([x, y, float(roof(x, y)) + o]); fr = [tube(np.array([f(x, s * .200, .005) for x in np.linspace(-.615, -.235, 8)]), .0062, 6) for s in (1, -1)] + [tube(np.array([f(x, y, .005) for y in np.linspace(-.200, .200, 9)]), .0062, 6) for x in (-.615, -.235)]; G = np.stack([X, Y, roof(X, Y) + .0025], -1); hole = fix_up(grid(G)); side_ = [fix(grid(np.stack([np.stack([xs, np.full(9, s * .176), roof(xs, .176) + .003], 1), np.stack([xs, np.full(9, s * .176), roof(xs, .176) + lift(xs) - .006], 1)], 1), np.tile([0, float(k), 0], (9, 2, 1)))) for s in (1, -1) for k in (1, -1)]; back = box(-.585, 0, float(roof(-.585, 0)) + .008, .006, .35, .012); add('roofvent_in', cat(hole, *fr, *side_, back, tube([f(-.30, .12, .002), f(-.285, .12, .045)], .004, 6), tube([f(-.30, -.12, .002), f(-.285, -.12, .045)], .004, 6)), 'black_plastic')
    # Mudflaps, the rear ones with the name of the maker
    fl = []; bend_ = lambda z: -.045 * smooth(.345, .060, z)
    for x, y0, y1 in ((.880, .600, .890), (-1.755, .600, .892)): yy, zz = np.meshgrid(np.linspace(y0, y1, 8), np.linspace(.060, .345, 9), indexing='ij'); xx = x + bend_(zz) - .010 * np.sin((yy - y0) / (y1 - y0) * math.pi); g = grid(np.stack([xx, yy, zz], -1)); g = fix(Soup(g.P, g.N * np.sign(g.N[..., :1]), g.U)); b = g.flip().move(-.005); fl += [g, b, wall(g.edges(), vec=(-.005, 0, 0)), box(x - .002, (y0 + y1) / 2, .338, .012, y1 - y0 - .01, .022, .002)]
    add('mudflaps', cat(*fl).both(), 'black_plastic'); w = word('SKARV', .046, 0, .0012, .010); y0, y1 = .600, .892
    def flap(s): return lambda q: np.stack([-1.7615 + bend_(q[:, 1]) - .010 * np.sin((s * (.746 * s - q[:, 0]) - y0) / (y1 - y0) * math.pi) - q[:, 2], .746 * s - q[:, 0], q[:, 1]], 1)
    add('flap_words', cat(*[bend(w.move(0, .150, 0), flap(s)) for s in (1, -1)]), 'rim_sand')
    # Tow eyes, number plate
    eye = lambda x, y, z, s: cat(tube(np.stack([x + s * (.030 + .026 * np.cos(np.linspace(0, 2 * math.pi, 21)[:-1])), np.full(20, y), z + .026 * np.sin(np.linspace(0, 2 * math.pi, 21)[:-1])], 1), .0080, 8, closed=True), box(x - s * .022, y, z, .060, .016, .030, .004)); add('tow', cat(eye(2.158, .335, .222, 1), eye(-2.375, .390, .300, -1)), 'signal')
    pl = plate(-.255, .255, -.056, .056, 0, 12, 2); xp = float(on_tail(np.array([[0., .690, .0]]))[0][0]) - .0135; pl = fix(Soup(np.stack([xp - pl.P[..., 2], pl.P[..., 0], .690 + pl.P[..., 1]], -1), np.tile([-1.0, 0, 0], (len(pl), 3, 1)), pl.U)); add('plates', pl, 'paint', lambda P, N, U: np.stack([(3435 - P[:, 1] * 1250) / 4096, 1 - (3800 - (P[:, 2] - .690) * 1500) / 4096], 1)); add('plate_back', cat(box(xp + .008, 0, .690, .014, .522, .124, .003), *[box(xp + .002, s * .10, .7585, .022, .050, .014, .003) for s in (1, -1)]), 'black_plastic')
    EX.build(add)
    # Underbody: guards, floor with a channel for the pipe, gearbox, live axle and tank, so nothing is hollow
    add('guard', cat(extrude([(2.125, .224), (2.02, .192), (1.05, .178), (1.05, .190), (2.01, .204), (2.115, .238)], -.45, .45, .002), extrude([(-.98, .200), (-1.58, .210), (-1.58, .222), (-.98, .212)], -.085, .26, .002), *[box(x, y, .186 + (x - 1.05) * .016, .016, .016, .006, .002) for x in (1.15, 1.45, 1.75) for y in (-.40, .40)]), 'alu')
    add('floor', cat(notched(-.92, .120, -.80, .80, .21, .26, -.102, .102, .320), box(.505, 0, .235, .77, 1.60, .05), box(.126, 0, .290, .012, .24, .08), notched(-1.23, -.92, -.40, .40, .21, .26, -.230, .020, .320), box(1.30, 0, .36, .82, .78, .26), box(-1.31, 0, .4475, .80, .80, .225), box(-1.32, .060, .285, .34, .26, .13, .045), tube([(-1.32, -.42, .300), (-1.32, .42, .300)], .036, 10), box(-1.40, .060, .290, .22, .22, .12, .04), box(-1.690, .130, .305, .06, .50, .06, .010),
        *[box(-1.11, y, .2290, .53, w, .010) for y, w in ((.215, .394), (-.325, .174))], box(1.86, 0, .29, .34, 1.36, .14), box(1.86, 0, .44, .34, 1.30, .16), box(-1.98, 0, .451, .58, 1.40, .028), box(-1.98, .170, .385, .52, .88, .15, .030), box(-1.98, -.640, .380, .52, .012, .14), box(.88, 0, .55, .06, 1.40, .56), box(-2.20, 0, .52, .20, 1.40, .12)), 'black_plastic')

def build(): wheel(); suspension(); spoiler(); pods(); panes(); trim()
