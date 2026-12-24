"""Number 10: wheels, brakes, suspension, the big wing, six auxiliary lamps, mirrors, flaps, plates, exhaust, underbody and everything else that is bolted on."""
from body import *
from exhaust import notched
from data import POD_Y, pod_at

def band(c, w, t):
    """Flat webbing along a curve: half width vector w, half thickness t."""
    T = np.gradient(c, axis=0); n = np.cross(T, w); n /= np.linalg.norm(n, axis=1, keepdims=True); q = [c - w - n * t, c + w - n * t, c + w + n * t, c - w + n * t]; u = w / np.linalg.norm(w); N = [-n, 0 * n + u, n, 0 * n - u]; return cat(*[fix(grid(np.stack([q[i], q[(i + 1) % 4]], 1), np.stack([N[i], N[i]], 1))) for i in range(4)])
def lamp(r, depth, seg=28): return lathe([(r * .16, -depth * .99), (r * .30, -depth * .95), (r * .62, -depth * .70), (r * .86, -depth * .35), (r, 0)], seg).flip().rot('z', -90)   # opens towards +x
def tubering(r, y, t, n): a = np.linspace(0, 2 * math.pi, n + 1)[:-1]; return tube(np.stack([np.cos(a) * r, np.full(n, y), np.sin(a) * r], 1), t, 5, closed=True)
def wall_letters(t, size, r0, y, start, walls):
    """Raised letters on the tyre wall, bent round the axle. walls: radii and the height of the wall there."""
    s, _ = I.letters(t, size, .0012, .0003, font='.cache/fonts/saira-condensed-latin-800-normal.ttf', track=60); r = r0 + s.P[..., 1]; a = start + s.P[..., 0] / r0; P = np.stack([np.cos(a) * r, np.interp(r, *walls) + y + s.P[..., 2], np.sin(a) * r], -1); N = np.stack([np.cos(a) * s.N[..., 1] - np.sin(a) * s.N[..., 0], s.N[..., 2], np.sin(a) * s.N[..., 1] + np.cos(a) * s.N[..., 0]], -1); return fix(Soup(P, N, s.U))
def block(R, y, w, l, tw, r0, r1, skew=0.0, tilt=0.0):
    """One tread block: foot at r0, face at r1, turned by the angle tw."""
    a = l / R / 2; c = [(-a, y - w / 2 + skew), (a, y - w / 2 - skew), (a, y + w / 2 - skew), (-a, y + w / 2 + skew)]; q = lambda k: (c[k][1] - y) / w * 2
    pt = lambda r, k, f=1.0: np.array([math.sin(c[k][0] * f + tw) * (r - tilt * max(0, q(k))), y + (c[k][1] - y) * f, math.cos(c[k][0] * f + tw) * (r - tilt * max(0, q(k)))]); T, B = [pt(r1, k, .93) for k in range(4)], [pt(r0, k) for k in range(4)]; tri = []
    for g in ([T[0], T[1], T[2], T[3]], *[[B[k], B[(k + 1) % 4], T[(k + 1) % 4], T[k]] for k in range(4)]): tri += [[g[0], g[1], g[2]], [g[0], g[2], g[3]]]
    P = np.array(tri); n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True); mid = np.array([math.sin(tw), 0, math.cos(tw)]) * (r0 - .01) + [0, y, 0]; fl = ((P.mean(1) - mid) * n).sum(1) < 0; P[fl] = P[fl][:, ::-1]; n[fl] *= -1; return Soup(P, np.repeat(n[:, None], 3, 1), np.zeros((len(P), 3, 2)))
def tyre(R, W, rib, tread, text):
    """Gravel tyre of radius R and width W on a 16 inch rim. rib: radii of thin rings on the wall, tread(R): the blocks."""
    k, q = (R - .203) / (.310 - .203), W / .215; prof = [(.2030, -.096), (.2100, -.1035), (.228, -.1075), (.252, -.1070), (.275, -.1035), (.290, -.0975), (.2985, -.0875), (.3000, -.070), (.3010, 0)]; prof = prof + [(r, -y) for r, y in prof[-2::-1]]; prof = np.array([(.203 + (r - .203) * k, y * q) for r, y in prof]); t = np.linspace(0, 1, len(prof)); prof = np.stack([np.interp(np.linspace(0, 1, 31), t, prof[:, j]) for j in (0, 1)], 1)
    s = lathe(prof, 60); o = prof[prof[:, 1] > .08]; o = o[np.argsort(o[:, 0])]; walls = (o[:, 0], o[:, 1]); side = [tubering(r, float(np.interp(r, *walls)) * sg, .0013, 60) for r in rib for sg in (1, -1)]; mid = .203 + (.2395 - .203) * k; words = [wall_letters(t_, h_, mid, .0002, a, walls) for t_, h_, a in text]
    add('tyre', cat(s, *side, *tread), 'rubber', lambda P, N, U: np.stack([np.arctan2(P[:, 2], P[:, 0]) / (2 * np.pi) + .5, np.clip((np.hypot(P[:, 0], P[:, 2]) - .19) / .13, 0, 1)], 1)); return words

def wheel():
    """Deep dish with five pairs of thin spokes far inside, one big nut in the middle, polished lip."""
    R = RW; N = 40; st = 2 * math.pi / N; tr = []
    for k in range(N):
        a = k * st; r1 = R - .0007 * (k % 2); tr += [block(R, .0880, .0300, .0375, a, .302, r1, .0025, .0045), block(R, -.0880, .0300, .0375, a + .5 * st, .302, r1, -.0025), block(R, .0495, .0360, .0355, a + .40 * st, .310, R, -.0070), block(R, -.0495, .0360, .0355, a + .90 * st, .310, R, -.0070), block(R, .0140, .0260, .0320, a + .75 * st, .311, R, -.0050), block(R, -.0145, .0260, .0320, a + .25 * st, .311, R, -.0050)]
    words = tyre(R, TW, (.2235, .2760), tr, [('HJULSPOR', .0215, math.pi / 2), ('HJULSPOR', .0215, -math.pi / 2)])
    lip = cat(lathe([(.2160, .1065), (.2165, .1040), (.2160, .1010), (.2060, .0995)], 60), lathe([(.2160, .1065), (.2130, .1078), (.2095, .1050), (.2040, .0940), (.2010, .0800), (.1995, .0440), (.1960, .0405)], 60, inward=True)); barrel = lathe([(.1960, .0405), (.1930, .0380), (.1900, .0200), (.1900, -.0640), (.1990, -.0860), (.2060, -.1000), (.2160, -.1065)], 60, inward=True); outer = lathe([(.2020, .1000), (.1960, .0600), (.1945, -.0600), (.2020, -.1000)], 40); sp = []
    for k in range(5):
        for s in (1, -1): # two parallel spokes, 40 mm apart at the hub and 52 at the ring
            f = np.linspace(0, 1, 9); r = .038 + f * .150; off = s * (.0185 + .0085 * f); y = .0545 - .0190 * smooth(0, 1, f); w, t = .0070 + .0036 * smooth(.80, 1, f) + .0015 * smooth(.2, 0, f), .0085 + .0020 * smooth(.3, 0, f)
            c = np.stack([off, y, r], 1); sec = rounded([(-1, -1), (1, -1), (1, 1), (-1, 1)], .55, 4); sec = np.vstack([sec, sec[:1]]); P = c[:, None] + np.stack([sec[None, :, 0] * w[:, None], sec[None, :, 1] * t[:, None], 0 * sec[None, :, 0] * w[:, None]], -1); g = grid(P); m = grid(np.repeat(c[:, None], len(sec), 1)); sp.append(fix(Soup(g.P, g.N * np.sign(((g.P - m.P) * g.N).sum(-1).mean()), g.U)).rot('y', 72 * k))
        sp.append(box(0, .0365, .168, .040, .0060, .030, .0020).rot('y', 72 * k))    # web between the two, near the ring
    plate_ = lathe([(.1800, .0250), (.1780, .0400), (.1800, .0440), (.1800, .0440), (.1945, .0440), (.1965, .0425), (.1965, .0300)], 60); hub = lathe([(.0395, .0590), (.0395, .0620), (.0395, .0620), (.0560, .0610), (.0610, .0580), (.0630, .0500), (.0630, .010)], 40)
    add('rim', cat(hub, plate_, *sp, barrel, outer, *words), 'rim_white'); bolt = lathe([(0, .0490), (.0034, .0490), (.0042, .0480), (.0042, .0435)], 6).move(.1875, 0, 0)
    hexa = lathe([(.0245, .0800), (.0345, .0800), (.0372, .0775), (.0372, .0600)], 6); collar = lathe([(.0372, .0650), (.0390, .0640), (.0395, .0600)], 32); well = lathe([(.0250, .0800), (.0245, .0800), (.0240, .0770)], 28, inward=True); wolf = I.emblem(.0390, .0022, .0005).rot('x', -90).move(0, .0768, 0); add('nuts', cat(lip, ring(bolt, 20, start=9), hexa, collar, well, wolf), 'alu')
    # Brake: a big vented disc on an alloy bell, close behind the spokes, and a four-pot caliper
    DR = .1640; vanes = ring(box(.127, .0010, 0, .062, .0125, .0035), 24); disc = cat(lathe([(.0840, .0185), (.0840, .0185), (DR - .001, .0185), (DR, .0175), (DR, .0065), (DR, .0065), (.0840, .0065)], 60), lathe([(.0840, -.0045), (.0840, -.0045), (DR, -.0045), (DR, -.0155), (DR - .001, -.0165), (.0840, -.0165)], 60), vanes, lathe([(.0, .0330), (.0660, .0330), (.0740, .0300), (.0790, .0230), (.0800, .0185), (.0860, .0185)], 40))
    slot = box(0, .0187, 0, .0016, .0006, .048).rot('y', -34).move(.123, 0, .004); hole = disk(.0032, .0189, 7); add('disc', disc, 'steel'); add('disc_holes', cat(ring(slot, 10), ring(cat(hole.move(.102, 0, .010), hole.move(.120, 0, .031), hole.move(.143, 0, .052)), 10, start=16), disk(.0245, .0769, 28)), 'black_plastic')
    sect = lambda r0, r1, a0, a1, n=12: [(r1 * math.cos(t), r1 * math.sin(t)) for t in np.linspace(a0, a1, n)] + [(r0 * math.cos(t), r0 * math.sin(t)) for t in np.linspace(a1, a0, n)]; A = math.radians(30); cal = [extrude(sect(.110, .1840, -A, A), .0220, .0345, .004), extrude(sect(.110, .1840, -A, A), -.0400, -.0200, .004)]
    for a0, a1 in ((-A, -A + .20), (-.09, .09), (A - .20, A)): cal.append(extrude(sect(.1670, .1880, a0, a1, 5), -.0390, .0335, .0025))
    for t in (-.26, .26): cal.append(lathe([(0, .0362), (.0165, .0362), (.0185, .0345), (.0185, .0325)], 18).move(.139 * math.cos(t), 0, .139 * math.sin(t)))
    add('caliper', cat(*cal).rot('y', 180), 'gold'); add('knuckle', cat(box(0, -.055, 0, .085, .055, .16, .018), lathe([(0, -.017), (.052, -.017), (.052, -.10), (.032, -.12), (0, -.12)], 24)), 'steel')
def spring(p0, p1, r=.054, turns=7, wire=.0060):
    t = np.linspace(0, 1, 98); a = t * turns * 2 * math.pi; p0, p1 = np.array(p0, float), np.array(p1, float); ax = p1 - p0; e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); e2 /= np.linalg.norm(e2); return tube(p0 + ax * t[:, None] + r * (np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2), wire, 6)
def suspension(colour='yellow'):
    top_ = (-.018, -.205, .475); add('damper', cat(tube([(0, -.105, .01), (-.006, -.140, .17)], .029, 16), tube([(-.006, -.140, .17), top_], .013, 10), lathe([(0, .004), (.050, .004), (.058, 0), (.050, -.006), (0, -.006)], 20).rot('x', 90).rot('x', 12).move(-.0045, -.132, .135)), 'alu'); add('spring', spring((-.005, -.135, .142), top_), colour)
    add('arms', cat(tube([(0, -.07, -.085), (.03, -.40, -.050)], .017, 8), tube([(.01, -.09, -.085), (-.26, -.38, -.050)], .015, 8), tube([(0, -.07, 0), (0, -.44, .018)], .015, 10), tube([(-.10, -.08, .02), (-.11, -.42, .03)], .010, 8), lathe([(.0, -.115), (.036, -.12), (.043, -.16), (.034, -.20), (.017, -.22)], 16)), 'black_plastic')

def aerofoil(chord, thick, camber, n=18):
    t = (1 - np.cos(np.linspace(0, math.pi, n))) / 2; yt = 5 * thick * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); yc = -camber * 4 * t * (1 - t); return np.concatenate([np.stack([-t, yc + yt], 1), np.stack([-t, yc - yt], 1)[-2:0:-1]]) * chord
def wing_plane(x, z, chord, thick, camber, deg, half):
    """Aerofoil across the car; uv carries (across, along the chord) for the lettering, 9 on the lower side."""
    a = aerofoil(chord, thick, camber); a = np.vstack([a, a[:1]]); d = np.gradient(a, axis=0); d[0] = d[-1] = a[1] - a[-2]; n = np.stack([d[:, 1], -d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign((n * (a - a.mean(0))).sum(1).mean()); y = np.linspace(-half, half, 5)
    P = np.stack([np.tile(a[:, 0], (5, 1)), np.repeat(y[:, None], len(a), 1), np.tile(a[:, 1], (5, 1))], -1); N = np.stack([np.tile(n[:, 0], (5, 1)), 0 * P[..., 1], np.tile(n[:, 1], (5, 1))], -1); s = fix(grid(P, N)); U = np.stack([s.P[..., 1], -s.P[..., 0] / chord], -1); up = s.N.mean(1)[:, 2] > 0; U[~up] = (9, 9); return Soup(s.P, s.N, U).rot('y', deg).move(x, 0, z)
WING, PLATES = (3595, 3345, 640, 200), {1: (3565, 2000), -1: (3565, 2330)}     # places in the atlas: middle and top of the wing, pixels per metre across, pixels along the chord; corners of the side plates
def wing_uv(P, N, U): ok = U[:, 0] < 5; w = patch_uv('dark')(P, N, U); w[ok] = np.stack([(WING[0] - U[ok, 0] * WING[2]) * PX, 1 - (WING[1] + U[ok, 1] * WING[3]) * PX], 1); return w
PX0, PZ0 = -1.525, 1.360      # front upper corner of the drawing of a side plate
def plate_uv(P, N, U):
    m, n = P.reshape(-1, 3, 3).mean(1), N.reshape(-1, 3, 3).mean(1); out = ((n[:, 1] * np.sign(m[:, 1])) > .7).repeat(3); left = (m[:, 1] > 0).repeat(3); w = patch_uv('dark')(P, N, U); a = np.where(left, PX0 - P[:, 0], P[:, 0] + 2.115); c = np.where(left[:, None], PLATES[1], PLATES[-1]); w[out] = np.stack([(c[:, 0] + a * PM) * PX, 1 - (c[:, 1] + (PZ0 - P[:, 2]) * PM) * PX], 1)[out]; return w
def wing():
    """The howl gets its tail: a broad plane as high as the roof with a slotted flap, held by two folded plates as long as the boot and two struts."""
    h = .728; add('wing', cat(wing_plane(-1.690, 1.268, .270, .105, .08, -6, h)), 'paint', wing_uv); add('wing_flap', wing_plane(-1.945, 1.302, .125, .12, .10, -27, h), 'paint', patch_uv('accent'))
    P = rounded([(-1.545, .990), (-2.030, .985), (-2.100, 1.080), (-2.108, 1.338), (-1.900, 1.348), (-1.640, 1.300), (-1.560, 1.140)], [.010, .012, .02, .012, .02, .03, .02], 5); fold = lambda s: (lambda q: Soup(np.stack([q[..., 0], q[..., 1] + np.sign(q[..., 1]) * .050 * smooth(1.255, 1.262, q[..., 2]) * (q[..., 2] - 1.255) / .09, q[..., 2]], -1), s.N, s.U))(s.P)     # the upper edge is folded outwards
    ends = cat(*[fold(cat(*slab(P, s * (h + .007), .012, .003).split(lambda p, u: p[:, 2] - 1.2585))) for s in (1, -1)]); add('wing_ends', ends, 'paint', plate_uv); st = rounded([(-1.700, 1.000), (-1.850, .995), (-1.880, 1.256), (-1.760, 1.262)], .01, 3); stay = cat(*[extrude(st, y - .004, y + .004, .001) for y in (-.29, .29)])
    feet = cat(*[box(-1.775, y, float(top(-1.775, y)) + .004, .19, .036, .007, .002) for y in (-.29, .29)], *[box(-1.790, s * (h - .014), .9985, .44, .036, .007, .002) for s in (1, -1)]); bolts = []
    for s in (1, -1):
        for x, z in ((-1.735, 1.268), (-1.850, 1.262), (-2.000, 1.312), (-1.600, 1.022), (-1.780, 1.022), (-1.960, 1.020)): bolts.append(lathe([(0, .0195), (.0058, .0195), (.0070, .0180), (.0070, .013)], 6).scale(1, s, 1).move(x, s * h, z))
    add('wing_metal', cat(stay, feet, *bolts), 'alu')
    y = np.linspace(-.70, .70, 40); pr = [(-1.952, -.001), (-1.988, .003), (-2.004, .024), (-2.0085, .023), (-2.007, -.004)]; bow = lambda q: np.interp(np.abs(q), [0, .24, .47, .62, .70], [0, .002, .007, .012, .030]); G = np.stack([np.stack([a + bow(y), y, top(a + bow(y), y) + b], 1) for a, b in pr], 1); G = np.concatenate([np.repeat(G[:1].mean(1, keepdims=True), len(pr), 1), G, np.repeat(G[-1:].mean(1, keepdims=True), len(pr), 1)]); g = grid(G); g = fix(Soup(g.P, g.N * np.sign(((g.N * (g.P - g.P.mean((0, 1)))).sum(-1)).mean()), g.U)); hol = [disk(.0045, .0137, 8).scale(1, s, 1).move(-2.000 + .016 * k, s * h, 1.312 - .022 * k) for s in (1, -1) for k in (-1, 1)]; add('boot_lip', cat(g, *hol), 'black_plastic')

def pods():
    """Six auxiliary lamps on the ledge of the front dam, each on its own foot."""
    body, ref, gl = [], [], []; r = .0745
    for i, y0 in enumerate(POD_Y):
        c = pod_at(y0); yaw = (0, 2, 7)[i]; turn = lambda q: q.rot('z', yaw).move(*c); b = [lathe([(0, .088), (.024, .086), (.048, .070), (.064, .044), (.0725, .016), (r, .0), (r + .003, -.002), (r + .003, -.012), (r - .004, -.0135)], 34).rot('z', 90), box(-.036, 0, -.0755, .032, .030, .022, .004), box(-.036, 0, -.0610, .030, .080, .008, .002), tube([(-.036, -.027, -.072), (-.036, -.027, -.046)], .0055, 6), tube([(-.036, .027, -.072), (-.036, .027, -.046)], .0055, 6)]; body.append(turn(cat(*b)))
        ref += [turn(lamp(r - .005, .058, 34).move(.004)), turn(lathe([(r - .004, -.0135), (r - .002, -.0160), (r + .002, -.0150), (r + .003, -.012)], 34).rot('z', 90)), turn(lathe([(0, .034), (.0105, .033), (.0140, .026), (.0145, .012), (.0130, .012), (0, .031)], 16).rot('z', -90).move(-.034))]
        spot = i != 2; q = fluted(-r + .005, r - .005, -r + .005, r - .005, 0, .0145 if spot else .0110, .10 if spot else .42, 9); q = q.split(lambda p, u: np.hypot(p[:, 0], p[:, 1]) - r + .006)[0]; P = np.stack([q.P[..., 2] + .0125 - .9 * (q.P[..., 0] ** 2 + q.P[..., 1] ** 2), q.P[..., 0], q.P[..., 1]], -1); N = np.stack([q.N[..., 2], q.N[..., 0] + 1.8 * q.P[..., 0], q.N[..., 1] + 1.8 * q.P[..., 1]], -1); gl.append(turn(fix(Soup(P, N / np.linalg.norm(N, axis=-1, keepdims=True), q.U))))
    add('pod_body', cat(*body).both(), 'black_gloss'); add('pod_reflector', cat(*ref).both(), 'chrome'); add('pod_glass', cat(*gl).both(), 'lens')

def sliders():
    """Sliding hatch in the plastic door window, jacking tubes in the sills."""
    out, jack = [], []; at = lambda q, o=.0015: np.array([(x, float(glassy(x, z)) + o, z) for x, z in q]); fr = rounded([(.120, 1.000), (-.215, 1.006), (-.222, 1.170), (.060, 1.166)], .012, 4); out += [tube(at(fr), .0032, 6, closed=True), tube(at([(-.050, 1.003), (-.058, 1.085), (-.066, 1.168)]), .0030, 6)]; s = at([(-.085, 1.085)])[0]; out.append(box(s[0], s[1] + .003, s[2], .010, .010, .045, .003))
    for x in (.470, -.455): jack += [lathe([(.0170, .004), (.0215, .004), (.0230, .0025), (.0230, -.002)], 20).move(x, .8955, .284), disk(.0172, .0012, 20).move(x, .8955, .284)]
    add('hatches', cat(*out, *jack).both(), 'black_plastic')

def trim():
    # Mirrors: plain boxes with sharp edges on a black corner plate
    h = box(.330, .868, 1.030, .100, .165, .105, .012, 3); sk = lambda P: np.stack([P[..., 0] + (P[..., 1] - .868) * -.24 - .30 * np.maximum(0, P[..., 0] - .345), P[..., 1], P[..., 2] + (P[..., 1] - .868) * .03 - .22 * np.maximum(0, P[..., 0] - .345) * np.sign(P[..., 2] - 1.03)], -1); add('mirrors', Soup(sk(h.P), h.N, h.U).both(), 'paint', patch_uv('dark')); q = np.array(rounded([(.068, .040), (-.068, .040), (-.068, -.040), (.068, -.040)], .010, 5)); gm = extrude(q, -.002, .002, .0006).rot('z', 90).move(.2790, .868, 1.030); add('mirror_glass', Soup(sk(gm.P), gm.N, gm.U).both(), 'mirror')
    sail = [(ax_(.970) - .052, .967), (ax_(1.090) - .050, 1.090), (ax_(1.090) - .068, 1.090), (ax_(.970) - .175, .972)]; s = extrude(rounded(sail, .006, 3), 0, .007, .002); P = s.P.copy(); P[..., 1] += glassy(P[..., 0], P[..., 2]); add('mirror_arm', cat(Soup(P, s.N, s.U), box(.330, .764, 1.016, .055, .090, .050, .008, 3)).both(), 'black_plastic')
    y = float(sidey(-.37, .840)); add('handles', cat(box(-.37, y + .0015, .840, .140, .005, .046, .0022), box(-.375, y + .0095, .8480, .108, .013, .018, .003), lathe([(0, .006), (.0085, .0055), (.0095, 0)], 14).move(-.452, y + .0015, .840)).both(), 'black_plastic'); y = float(sidey(.500, .800)); add('repeater', box(.515, y + .003, .795, .052, .010, .020, .003).both(), 'lens_orange')
    # Wipers, washer jets, pins, aerials
    wp = []
    for y0, y1 in ((.10, .560), (-.50, -.03)):
        z0 = .974; x0 = float(windx(y0, .990)); p0 = np.array([x0 + .034, y0, z0]); yy = np.linspace(y0 + .03, y1, 9); zz = np.linspace(1.004, 1.012, 9); bl = np.stack([windx(yy, zz) + .0085, yy, zz + .004], 1); m = bl[5]; wp += [tube(np.array([p0, (p0 + m) / 2 + [.010, 0, .012], m + [.006, 0, .005]]), [.0085, .0065, .0045], 8), tube(bl, .0042, 6), lathe([(0, .016), (.011, .015), (.013, 0)], 12).rot('x', 90).move(*p0 - [0, 0, .010])]
    pin = cat(lathe([(0, .0050), (.018, .0045), (.0215, .0020), (.022, 0)], 20), lathe([(0, .019), (.0045, .0185), (.0055, .004)], 10), tube([(-.012, .011, 0), (.022, .011, 0)], .0016, 5)).rot('x', 90); pins = [turnto(pin, (-(top(x + .01, abs(y)) - top(x - .01, abs(y))) / .02, .072 * abs(y) * np.sign(y), 1)).move(x, y, float(top(x, abs(y))) + .0005) for x, y in ((1.90, .600), (1.90, -.600), (.900, .620), (.900, -.620), (-1.58, .560), (-1.58, -.560))]
    aer = [tube([(-.56, .155, float(roof(-.56, .155)) - .005), (-.63, .158, 1.56), (-.745, .162, 1.78)], [.0042, .0026, .0012], 6), lathe([(0, .034), (.010, .031), (.017, .004), (.019, 0)], 14).rot('x', 90).move(-.56, .155, float(roof(-.56, .155)) - .001), box(-.60, -.18, float(roof(-.60, .18)) + .010, .085, .062, .020, .005)]; add('wipers', cat(*wp, *aer), 'black_plastic'); add('pins', cat(*pins), 'alu')
    # Roof vent: a folded box, square at the front
    xs, ys = np.unique(np.r_[np.linspace(-.420, -.330, 4), np.linspace(-.330, -.075, 12)]), np.linspace(-.170, .170, 34); X, Y = np.meshgrid(xs, ys, indexing='ij'); lin = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1); f = lambda x, y: roof(x, y) + .050 * lin(.170, .146, np.abs(y)) * lin(-.425, -.215, x) - .0004; o = np.stack([X, Y, f(X, Y)], -1); e = 2e-3; N = np.stack([-(f(X + e, Y) - f(X - e, Y)) / (2 * e), -(f(X, Y + e) - f(X, Y - e)) / (2 * e), 1 + 0 * X], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); fr = o[-1]; inn = fr - [0, 0, .006]; inn[:, 1] *= .955; inn[:, 2] = np.maximum(inn[:, 2], roof(np.full(34, -.075), inn[:, 1]) + .003); add('roofvent', cat(fix(grid(o, N)), fix(grid(np.stack([fr, inn], 0), np.tile([1.0, 0, 0], (2, 34, 1))))), 'paint', top_uv)
    z = lambda x: float(roof(x, 0)); t = outward(grid(np.stack([inn, inn + [-.10, 0, -.004]], 0)), (-.125, 0, z(-.12) + .018), -1); k = [box(-.088, 0, z(-.08) + q, .018, .300, .0045, .0012) for q in (.012, .0235, .035)]; add('roofvent_in', cat(t, box(-.175, 0, z(-.16) + .012, .01, .29, .055), *k), 'black_plastic')
    fl = []
    for x, y0, y1 in ((.700, .650, .926), (-1.530, .640, .926)):
        yy, zz = np.meshgrid(np.linspace(y0, y1, 8), np.linspace(.060, .345, 9), indexing='ij'); xx = x - .045 * smooth(.345, .060, zz) - .010 * np.sin((yy - y0) / (y1 - y0) * math.pi); g = grid(np.stack([xx, yy, zz], -1)); g = fix(Soup(g.P, g.N * np.sign(g.N[..., :1]), g.U)); b = g.flip().move(-.005); fl += [g, b, wall(g.edges(), vec=(-.005, 0, 0))]
    add('mudflaps', cat(*fl).both(), 'black_plastic')
    # Tow strap at the front, hook at the rear, plate
    a = np.linspace(-.35, math.pi + .35, 22); c = np.stack([2.098 + .046 * np.sin(a), np.full(22, .440), .205 - .032 * np.cos(a)], 1); w = np.array([0, .013, 0]); strap = band(c, w, .0016); rh = tube([(-1.96, .36, .372), (-2.045, .36, .372), (-2.082, .36, .358), (-2.088, .36, .334), (-2.066, .36, .316), (-1.96, .36, .316)], .0085, 8); add('tow', cat(strap, box(2.074, .440, .204, .05, .034, .050, .004), rh), 'red')
    xp = float(on_bumpR(np.array([[0, .560, 0]]))[0, 0]) - .010; pl = plate(-.232, .232, -.0525, .0525, 0, 12, 2); pl = fix(Soup(np.stack([xp - .006 - pl.P[..., 2], pl.P[..., 0], .562 + pl.P[..., 1]], -1), np.tile([-1.0, 0, 0], (len(pl), 3, 1)), pl.U)); add('plates', pl, 'paint', lambda P, N, U: np.stack([(PLATE[0] - P[:, 1] * 1500) * PX, 1 - (PLATE[1] + (.6145 - P[:, 2]) * 1500) * PX], 1)); add('plate_back', cat(box(xp, 0, .562, .010, .474, .115, .003), *[box(xp - .008, s * .09, .627, .018, .040, .014, .004) for s in (1, -1)]), 'black_plastic')
    names(); EX.build(add); under()
PLATE = (3595, 3590)     # middle and top of the rear number plate in the atlas

def names():
    """Maker and model in raised letters on two dark bars left and right of the wolf."""
    s, l = [], []
    for t, a in (('ISEGRIM', 1), ('HEULER', -1)): g, w = I.letters(t, .0300, .0032, .0005, track=14); x = -a * .235; g = Soup(g.P * [-1, 1, 1] + np.array([-x, .8095, .0012]), g.N * [-1, 1, 1], g.U); l.append(bend(fix(g), on_tail)); s.append(bend(flat(rounded([(-x - w / 2 - .016, .785), (-x + w / 2 + .016, .785), (-x + w / 2 + .016, .834), (-x - w / 2 - .016, .834)], .003, 3), -.016, .0012, .0012), on_tail))
    add('name_bars', cat(*s), 'black_gloss'); add('name_plate', cat(*l), 'alu')

def under():
    """Guard, floor, gearbox tunnel, axle and tank, so that nothing is hollow."""
    add('guard', cat(extrude([(2.095, .224), (1.98, .194), (.90, .176), (.90, .188), (1.97, .206), (2.085, .237)], -.44, .44, .002), extrude([(-.82, .200), (-1.40, .208), (-1.40, .220), (-.82, .212)], -.10, .30, .002), *[box(x, y, .184 + (x - .90) * .0165, .016, .016, .006, .002) for x in (1.00, 1.35, 1.70) for y in (-.40, .40)]), 'alu')
    add('floor', cat(notched(-.690, .120, -.80, .80, .21, .26, -.102, .102, .320), box(.400, 0, .235, .56, 1.60, .05), box(.126, 0, .290, .012, .24, .08), notched(-1.06, -.690, -.40, .40, .21, .26, -.255, .045, .320), box(1.12, 0, .36, .80, .80, .26), box(-1.12, 0, .4475, .80, .80, .225), box(-1.12, .070, .285, .32, .24, .13, .040), tube([(-1.12, .17, .290), (-1.12, .40, .300)], .045, 10), tube([(-1.12, -.02, .300), (-1.12, -.40, .310)], .032, 10), box(-1.20, .070, .290, .22, .20, .12, .04), box(-1.500, .100, .305, .06, .50, .06, .010),
        *[box(-.940, y, .2290, .50, w, .010) for y, w in ((-.330, .130), (.225, .350))], box(1.72, 0, .29, .52, 1.36, .14), box(-1.76, 0, .455, .40, 1.40, .028), box(-1.76, .130, .385, .36, .86, .15, .030), box(-1.76, -.690, .380, .38, .012, .14), box(.72, 0, .55, .06, 1.36, .56)), 'black_plastic')

def build(): wheel(); suspension(); wing(); pods(); sliders(); trim()
