"""Number 30: wheels, brakes, suspension, wing, auxiliary lamps, mirrors, flaps, exhaust, underbody and everything else that is bolted on."""
from body import *

def ring(items, n, axis='y', start=0.0): return cat(*[items.rot(axis, start + 360 * k / n) for k in range(n)])
def disk(r, y, n=8):
    """Round plate facing +y."""
    s = lathe([(0, y), (r, y)], n); return fix(Soup(s.P, np.tile([0, 1.0, 0], (len(s), 3, 1)), s.U))
def slab(poly, y, t, bevel=0.0): return extrude(poly, y - t / 2, y + t / 2, bevel)
def band(c, w, t):
    """Flat webbing along a curve: half width vector w, half thickness t."""
    T = np.gradient(c, axis=0); n = np.cross(T, w); n /= np.linalg.norm(n, axis=1, keepdims=True); q = [c - w - n * t, c + w - n * t, c + w + n * t, c - w + n * t]; u = w / np.linalg.norm(w); N = [-n, 0 * n + u, n, 0 * n - u]; return cat(*[fix(grid(np.stack([q[i], q[(i + 1) % 4]], 1), np.stack([N[i], N[i]], 1))) for i in range(4)])
def fix_up(s): N = s.N * np.sign(s.N[..., 2:3] + 1e-9); return fix(Soup(s.P, N, s.U))
def lamp(r, depth, seg=28): return lathe([(r * .16, -depth * .99), (r * .30, -depth * .95), (r * .62, -depth * .70), (r * .86, -depth * .35), (r, 0)], seg).flip().rot('z', -90)   # opens towards +x

def wheel():
    """Mixed-surface tyre on a deep three-piece wheel: white centre with ten slim spokes, bare alloy lip and bolts."""
    R = RW; prof = [(.2030, -.096), (.2100, -.1035), (.228, -.1075), (.252, -.1070), (.275, -.1035), (.290, -.0975), (.2985, -.0875), (.3000, -.070), (.3010, 0), (.3000, .070), (.2985, .0875), (.290, .0975), (.275, .1035), (.252, .1070), (.228, .1075), (.2100, .1035), (.2030, .096)]
    th = np.linspace(0, 1, len(prof)); prof = np.stack([np.interp(np.linspace(0, 1, 31), th, np.array(prof)[:, k]) for k in (0, 1)], 1); tyre = lathe(prof, 60)
    ribs_ = [tubering(.2215, .1072, .0014, 60), tubering(.2215, -.1072, .0014, 60), tubering(.2600, .1062, .0011, 60)]
    def block(y, w, l, tw, r0, r1, skew=0.0, tilt=0.0):
        a = l / R / 2; c = [(-a, y - w / 2 + skew), (a, y - w / 2 - skew), (a, y + w / 2 - skew), (-a, y + w / 2 + skew)]; q = lambda k: (c[k][1] - y) / w * 2
        pt = lambda r, k, f=1.0: np.array([math.sin(c[k][0] * f + tw) * (r - tilt * max(0, q(k))), y + (c[k][1] - y) * f, math.cos(c[k][0] * f + tw) * (r - tilt * max(0, q(k)))]); T, B = [pt(r1, k, .93) for k in range(4)], [pt(r0, k) for k in range(4)]; tri = []
        for g in ([T[0], T[1], T[2], T[3]], *[[B[k], B[(k + 1) % 4], T[(k + 1) % 4], T[k]] for k in range(4)]): tri += [[g[0], g[1], g[2]], [g[0], g[2], g[3]]]
        P = np.array(tri); n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True); mid = np.array([math.sin(tw), 0, math.cos(tw)]) * (r0 - .01) + [0, y, 0]; fl = ((P.mean(1) - mid) * n).sum(1) < 0; P[fl] = P[fl][:, ::-1]; n[fl] *= -1; return Soup(P, np.repeat(n[:, None], 3, 1), np.zeros((len(P), 3, 2)))
    N = 46; st = 2 * math.pi / N; tr = []
    for k in range(N):
        a = k * st; tr += [block(.0835, .0275, .0325, a, .291, R, .002, .0045), block(-.0835, .0275, .0325, a + .5 * st, .291, R, -.002, 0), block(.0480, .0330, .0330, a + .32 * st, .298, R, .0055), block(-.0480, .0330, .0330, a + .82 * st, .298, R, .0055), block(.0125, .0215, .0290, a + .62 * st, .299, R, .0045), block(-.0135, .0215, .0290, a + .12 * st, .299, R, .0045)]
    add('tyre', cat(tyre, *ribs_, *tr), 'rubber', lambda P, N, U: np.stack([np.arctan2(P[:, 2], P[:, 0]) / (2 * np.pi) + .5, np.clip((np.hypot(P[:, 0], P[:, 2]) - .19) / .12, 0, 1)], 1))
    # Rim: alloy lip and barrel are bare metal, the centre is white
    lip = cat(lathe([(.2160, .1005), (.2165, .0985), (.2160, .0960), (.2060, .0945)], 60), lathe([(.2160, .1005), (.2130, .1015), (.2095, .0990), (.2035, .0905), (.2000, .0780), (.1985, .0600)], 60, inward=True)); barrel = lathe([(.1985, .0600), (.1930, .0480), (.1900, .0200), (.1900, -.0600), (.1990, -.0820), (.2060, -.0950), (.2160, -.1005)], 60, inward=True); outer = lathe([(.2020, .0945), (.1960, .0600), (.1945, -.0600), (.2020, -.0950)], 40)
    ns = 10; sp = []
    for k in range(ns):
        pol = [(-.0150, .040), (.0150, .040), (.0085, .092), (.0100, .150), (.0190, .186), (-.0190, .186), (-.0100, .150), (-.0085, .092)]; s = extrude(rounded(pol, .006, 3), .0420, .0590, .0038); r = np.hypot(s.P[..., 0], s.P[..., 2]); P = s.P.copy(); P[..., 1] += .0085 * smooth(.10, .185, r) - .004 * smooth(.09, .04, r); sp.append(Soup(P, s.N, s.U).rot('y', 360 * k / ns))
    plate_ = lathe([(.1790, .0440), (.1770, .0600), (.1790, .0655), (.1790, .0655), (.1935, .0655), (.1960, .0635), (.1960, .0480)], 60); hub = cat(lathe([(.0330, .0480), (.0330, .0530), (.0330, .0530), (.0600, .0530), (.0660, .0490), (.0680, .0420), (.0680, .010)], 40), lathe([(.0330, .0530), (.0330, .0350)], 24, inward=True), disk(.0330, .0350, 24))
    words = [lettering('HJULSPOR', '.cache/fonts/saira-condensed-latin-800-normal.woff', .0215, .2400, .0006, a) for a in (math.pi / 2, -math.pi / 2)]; add('rim', cat(hub, plate_, *sp, barrel, outer, *words), 'rim_white')
    bolt = lathe([(0, .0705), (.0034, .0705), (.0042, .0695), (.0042, .0650)], 6).move(.1865, 0, 0); nut = lathe([(0, .0735), (.0062, .0735), (.0092, .0700), (.0096, .0525)], 6).move(.0485, 0, 0); cap = lathe([(0, .0560), (.0180, .0560), (.0235, .0530), (.0250, .0350)], 24); add('nuts', cat(lip, ring(bolt, 30, start=6), ring(nut, 5, start=18), cap), 'alu')
    # Brake: a big vented disc on an alloy bell, close behind the spokes, and a four-pot caliper
    DR = .1580; vanes = ring(box(.125, .0040, 0, .058, .0125, .0035), 24); disc = cat(lathe([(.0840, .0215), (.0840, .0215), (DR - .001, .0215), (DR, .0205), (DR, .0095), (DR, .0095), (.0840, .0095)], 60), lathe([(.0840, -.0015), (.0840, -.0015), (DR, -.0015), (DR, -.0125), (DR - .001, -.0135), (.0840, -.0135)], 60), vanes, lathe([(.0, .0410), (.0660, .0410), (.0740, .0370), (.0790, .0260), (.0800, .0215), (.0860, .0215)], 40))
    slot = cat(*[box(0, .0217, 0, .0016, .0006, .046).rot('y', 38).move(.121, 0, .004)]); hole = disk(.0032, .0219, 7); holes = cat(ring(slot, 8), ring(cat(hole.move(.100, 0, .010), hole.move(.118, 0, .031), hole.move(.140, 0, .052)), 8, start=20)); add('disc', disc, 'steel'); add('disc_holes', holes, 'black_plastic')
    sect = lambda r0, r1, a0, a1, n=12: [(r1 * math.cos(t), r1 * math.sin(t)) for t in np.linspace(a0, a1, n)] + [(r0 * math.cos(t), r0 * math.sin(t)) for t in np.linspace(a1, a0, n)]; A = math.radians(31); cal = [extrude(sect(.106, .1790, -A, A), .0250, .0405, .004), extrude(sect(.106, .1790, -A, A), -.0370, -.0170, .004)]
    for a0, a1 in ((-A, -A + .20), (-.09, .09), (A - .20, A)): cal.append(extrude(sect(.1610, .1830, a0, a1, 5), -.0360, .0395, .0025))
    for t in (-.26, .26): cal.append(lathe([(0, .0425), (.0165, .0425), (.0185, .0405), (.0185, .0380)], 18).move(.134 * math.cos(t), 0, .134 * math.sin(t)))
    add('caliper', cat(*cal).rot('y', 180), 'red'); add('knuckle', cat(box(0, -.055, 0, .085, .055, .16, .018), lathe([(0, -.014), (.052, -.014), (.052, -.10), (.032, -.12), (0, -.12)], 24)), 'steel')

def lettering(t, font, size, r0, y, start):
    """Raised white letters on the tyre wall, bent round the axle."""
    from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen; from mathutils.geometry import tessellate_polygon; f = TTFont(font); gs = f.getGlyphSet(); cm = f.getBestCmap(); k = size / f['OS/2'].sCapHeight; x = 0; tri = []
    for ch in t:
        g = cm[ord(ch)]; pen = DecomposingRecordingPen(gs); gs[g].draw(pen); loops, cur = [], []
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'qCurveTo': pts = [cur[-1]] + list(a); c = pts[1:-1]; q = [pts[0]] + [v for i in range(len(c)) for v in (c[i], tuple((np.array(c[i]) + c[i + 1]) / 2) if i < len(c) - 1 else pts[-1])]; cur += [tuple((1 - s) ** 2 * np.array(q[i]) + 2 * s * (1 - s) * np.array(q[i + 1]) + s * s * np.array(q[i + 2])) for i in range(0, len(q) - 2, 2) for s in (.5, 1)]
            elif op == 'curveTo': b = [np.array(v) for v in (cur[-1], *a)]; cur += [tuple((1 - s) ** 3 * b[0] + 3 * s * (1 - s) ** 2 * b[1] + 3 * s * s * (1 - s) * b[2] + s ** 3 * b[3]) for s in (.33, .67, 1)]
            elif op in ('closePath', 'endPath'): loops.append([v for i, v in enumerate(cur) if i == 0 or np.hypot(*(np.array(v) - cur[i - 1])) > 1])
        flat = [v for l in loops for v in l]; tri += [[(np.array(flat[i]) + [x, 0]) * k for i in f3] for f3 in tessellate_polygon([[(*v, 0) for v in l] for l in loops])]; x += gs[g].width + 60
    T = np.array(tri); T[..., 0] -= x * k / 2; r = r0 + T[..., 1]; a = start + T[..., 0] / r0; P = np.stack([np.cos(a) * r, np.interp(r, [.2280, .2520, .2750], [.1083, .1078, .1043]) + y, np.sin(a) * r], -1); return fix(Soup(P, np.tile([0, 1.0, 0], (len(P), 3, 1)), np.zeros((len(P), 3, 2))))
def tubering(r, y, t, n):
    a = np.linspace(0, 2 * math.pi, n + 1)[:-1]; return tube(np.stack([np.cos(a) * r, np.full(n, y), np.sin(a) * r], 1), t, 5, closed=True)
def spring(p0, p1, r=.054, turns=7, wire=.0060):
    t = np.linspace(0, 1, 98); a = t * turns * 2 * math.pi; p0, p1 = np.array(p0, float), np.array(p1, float); ax = p1 - p0; e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); e2 /= np.linalg.norm(e2); return tube(p0 + ax * t[:, None] + r * (np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2), wire, 6)
def suspension():
    top_ = (-.018, -.205, .475); add('damper', cat(tube([(0, -.105, .01), (-.006, -.140, .17)], .029, 16), tube([(-.006, -.140, .17), top_], .013, 10), lathe([(0, .004), (.050, .004), (.058, 0), (.050, -.006), (0, -.006)], 20).rot('x', 90).rot('x', 12).move(-.0045, -.132, .135)), 'alu'); add('spring', spring((-.005, -.135, .142), top_), 'yellow')
    add('arms', cat(tube([(0, -.07, -.085), (.03, -.40, -.050)], .017, 8), tube([(.01, -.09, -.085), (-.26, -.38, -.050)], .015, 8), tube([(0, -.07, 0), (0, -.44, .018)], .015, 10), tube([(-.10, -.08, .02), (-.11, -.42, .03)], .010, 8), lathe([(.0, -.115), (.036, -.12), (.043, -.16), (.034, -.20), (.017, -.22)], 16)), 'black_plastic')

def aerofoil(chord, thick, camber, n=18):
    t = (1 - np.cos(np.linspace(0, math.pi, n))) / 2; yt = 5 * thick * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); yc = -camber * 4 * t * (1 - t); return np.concatenate([np.stack([-t, yc + yt], 1), np.stack([-t, yc - yt], 1)[-2:0:-1]]) * chord
def wing_plane(x, z, chord, thick, camber, deg, half):
    """Aerofoil across the car; uv carries (across, along the chord) for the lettering."""
    a = aerofoil(chord, thick, camber); a = np.vstack([a, a[:1]]); d = np.gradient(a, axis=0); d[0] = d[-1] = a[1] - a[-2]; n = np.stack([d[:, 1], -d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign((n * (a - a.mean(0))).sum(1).mean()); y = np.linspace(-half, half, 5)
    P = np.stack([np.tile(a[:, 0], (5, 1)), np.repeat(y[:, None], len(a), 1), np.tile(a[:, 1], (5, 1))], -1); N = np.stack([np.tile(n[:, 0], (5, 1)), 0 * P[..., 1], np.tile(n[:, 1], (5, 1))], -1); s = fix(grid(P, N)); U = np.stack([s.P[..., 1], -s.P[..., 0] / chord], -1); up = s.N.mean(1)[:, 2] > 0; U[~up] = (9, 9); return Soup(s.P, s.N, U).rot('y', deg).move(x, 0, z)
def wing_uv(P, N, U):
    ok = U[:, 0] < 5; w = patch_uv('white')(P, N, U); w[ok] = np.stack([(3590 - U[ok, 0] * 720) * PX, 1 - (3478 + U[ok, 1] * 190) * PX], 1); return w

def wing():
    """Tall two-plane wing between raked end plates, the upper flap held by a row of holes and a bolt."""
    h = .665; add('wing', cat(wing_plane(-1.875, 1.236, .215, .11, .08, -5, h)), 'paint', wing_uv); add('wing_flap', wing_plane(-2.055, 1.262, .105, .12, .10, -24, h), 'paint', patch_uv('red'))
    P = rounded([(-1.770, .985), (-2.000, .985), (-2.160, 1.215), (-2.186, 1.352), (-2.070, 1.362), (-1.832, 1.272)], [.012, .012, .05, .02, .03, .03], 5); ends = cat(*[slab(P, s * (h + .007), .012, .003) for s in (1, -1)]); add('wing_ends', ends, 'paint', patch_uv('black'))
    st = rounded([(-1.850, .990), (-1.955, .990), (-1.982, 1.225), (-1.935, 1.232)], .01, 3); stay = cat(*[extrude(st, y - .004, y + .004, .001) for y in (-.27, .27)]); feet = cat(*[box(-1.905, y, .9975, .13, .034, .007, .002) for y in (-.27, .27)], *[box(-1.885, s * (h - .012), .9965, .22, .034, .007, .002) for s in (1, -1)])
    bolts = []
    for s in (1, -1):
        for x, z in ((-1.935, 1.238), (-1.990, 1.231), (-2.098, 1.283), (-1.82, 1.010), (-1.95, 1.010)): bolts.append(lathe([(0, .0195), (.0058, .0195), (.0070, .0180), (.0070, .013)], 6).scale(1, s, 1).move(x, s * h, z))
    add('wing_metal', cat(stay, feet, *bolts), 'alu'); hol = [disk(.0045, .0137, 8).scale(1, s, 1).move(-2.098 + .020 * k, s * h, 1.283 + .021 * k + .028) for s in (1, -1) for k in range(-1, 2)]
    # Black gurney strip on the edge of the boot
    y = np.linspace(-.69, .69, 40); pr = [(-2.030, -.001), (-2.066, .003), (-2.083, .021), (-2.0875, .020), (-2.086, -.004)]; bow = lambda q: np.interp(np.abs(q), [0, .24, .47, .60, .69], [0, .001, .009, .024, .055]); G = np.stack([np.stack([a + bow(y), y, top(a + bow(y), y) + b], 1) for a, b in pr], 1); G = np.concatenate([np.repeat(G[:1].mean(1, keepdims=True), len(pr), 1), G, np.repeat(G[-1:].mean(1, keepdims=True), len(pr), 1)]); g = grid(G); g = fix(Soup(g.P, g.N * np.sign(((g.N * (g.P - g.P.mean((0, 1)))).sum(-1)).mean()), g.U)); add('boot_lip', cat(g, *hol), 'black_plastic')

def pods():
    """Four auxiliary lamps on a bar along the front of the bonnet; the whole set comes off."""
    body, ref, gl, ch = [], [], [], []; r = .0820
    for y, spot in ((.155, 1), (.455, 0)):
        x = 2.068 - y * y * .22; z = float(top(1.95, y)) + .100; body.append(lathe([(0, .098), (.026, .096), (.052, .078), (.070, .048), (.0795, .016), (r, .0), (r + .003, -.002), (r + .003, -.012), (r - .004, -.0135)], 36).rot('z', 90).move(x, y, z)); ref.append(lamp(r - .005, .066, 36).move(x + .004, y, z)); ch.append(lathe([(r - .004, -.0135), (r - .002, -.0160), (r + .002, -.0150), (r + .003, -.012)], 36).rot('z', 90).move(x, y, z)); ref.append(lathe([(0, .034), (.0115, .033), (.0150, .026), (.0155, .012), (.0140, .012), (0, .031)], 16).rot('z', -90).move(x - .040, y, z))
        q = fluted(-r + .005, r - .005, -r + .005, r - .005, 0, .0145 if spot else .0110, .10 if spot else .42, 11); q = q.split(lambda p, u: np.hypot(p[:, 0], p[:, 1]) - r + .006)[0]; P = np.stack([q.P[..., 2] + .0125 - .9 * (q.P[..., 0] ** 2 + q.P[..., 1] ** 2), q.P[..., 0], q.P[..., 1]], -1); N = np.stack([q.N[..., 2], q.N[..., 0] + 1.8 * q.P[..., 0], q.N[..., 1] + 1.8 * q.P[..., 1]], -1); gl.append(fix(Soup(P, N / np.linalg.norm(N, axis=-1, keepdims=True), q.U)).move(x, y, z))
        body += [box(x - .050, y, z - .082, .034, .030, .022, .004), tube([(x - .050, y - .030, z - .080), (x - .050, y - .030, z - .052)], .006, 6), tube([(x - .050, y + .030, z - .080), (x - .050, y + .030, z - .052)], .006, 6), box(x - .050, y, z - .066, .030, .086, .008, .002)]
    yy = np.linspace(-.60, .60, 25); zz = top(np.full(25, 1.95), yy) + .0195; bar = tube(np.stack([2.018 - yy * yy * .22, yy, zz], 1), .0115, 10); feet = [box(2.000 - y * y * .22, y, float(top(2.0, y)) + .006, .060, .040, .022, .005) for y in (.30, .585)]
    add('pod_body', cat(cat(*body, *feet).both(), bar), 'black_gloss'); add('pod_reflector', cat(*ref, *ch).both(), 'chrome'); add('pod_glass', cat(*gl).both(), 'lens')

def sliders():
    """Sliding hatches in the plastic door windows, with their rail and pull, screws along the rear side windows, jacking tubes in the sills."""
    out, scr, jack = [], [], []; at = lambda q, o=.0015: np.array([(x, float(glassy(x, z)) + o, z) for x, z in q])
    fr = rounded([(.135, .985), (-.215, .992), (-.225, 1.175), (.075, 1.170)], .014, 4); out.append(tube(at(fr), .0032, 6, closed=True)); out.append(tube(at([(-.040, .988), (-.052, 1.080), (-.062, 1.172)]), .0030, 6)); s = at([(-.075, 1.075)])[0]; out.append(box(s[0], s[1] + .003, s[2], .010, .010, .045, .003))
    for a, c in ((GR, .5),):
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([a, a[:1]]), axis=0), axis=1))]; m = a.mean(0); t = np.linspace(0, l[-1], 13)[:-1]; q = np.c_[np.interp(t, l, np.r_[a[:, 0], a[0, 0]]), np.interp(t, l, np.r_[a[:, 1], a[0, 1]])]; d = m - q; q = q + d / np.linalg.norm(d, axis=1, keepdims=True) * .019; scr += [lathe([(0, .0022), (.0034, .0020), (.0046, 0)], 7).rot('x', 20).move(*r) for r in at(q, -.0022)]
    for x in (.655, -.640): jack += [lathe([(.0170, .004), (.0215, .004), (.0230, .0025), (.0230, -.002)], 20).move(x, .8525, .272), disk(.0172, .0012, 20).move(x, .8525, .272)]
    add('hatches', cat(*out, *jack).both(), 'black_plastic'); add('screws', cat(*scr).both(), 'alu')

def trim():
    # Mirrors on a black corner plate
    h = box(.405, .885, 1.012, .095, .170, .115, .024, 4); sk = lambda P: np.stack([P[..., 0] + (P[..., 1] - .885) * -.20 - .10 * np.maximum(0, P[..., 0] - .40), P[..., 1], P[..., 2] + (P[..., 1] - .885) * .04], -1); add('mirrors', Soup(sk(h.P), h.N, h.U).both(), 'paint', patch_uv('black')); q = np.array(rounded([(.066, .040), (-.066, .040), (-.066, -.040), (.066, -.040)], .02, 5)); gm = extrude(q, -.002, .002, .0006).rot('z', 90).move(.3560, .885, 1.012); add('mirror_glass', Soup(sk(gm.P), gm.N, gm.U).both(), 'mirror')
    sail = [(ax_(.940) - .052, .942), (ax_(1.075) - .050, 1.075), (ax_(1.075) - .068, 1.075), (ax_(.940) - .185, .946)]; s = extrude(rounded(sail, .006, 3), 0, .007, .002); P = s.P.copy(); P[..., 1] += glassy(P[..., 0], P[..., 2]); add('mirror_arm', cat(Soup(P, s.N, s.U), box(.400, .775, 1.000, .060, .090, .055, .014, 3)).both(), 'black_plastic')
    # Door handles, locks, side repeaters
    y = float(sidey(-.40, .815)); add('handles', cat(box(-.40, y + .0015, .815, .152, .005, .052, .0022), box(-.405, y + .0095, .8245, .118, .013, .020, .005), lathe([(0, .006), (.0085, .0055), (.0095, 0)], 14).move(-.488, y + .0015, .815)).both(), 'black_plastic'); add('repeater', box(.815, float(sidey(.815, .690)) + .004, .690, .052, .010, .020, .004).both(), 'lens_orange')
    # Wipers, washer jets, bonnet pins, boot pins, aerials
    wp = []
    for y0, y1 in ((.10, .585), (-.53, -.02)):
        z0 = .952; x0 = float(windx(y0, .975)); p0 = np.array([x0 + .030, y0, z0]); yy = np.linspace(y0 + .03, y1, 9); zz = np.linspace(.992, 1.000, 9); bl = np.stack([windx(yy, zz) + .0085, yy, zz + .004], 1); m = bl[5]; wp += [tube(np.array([p0, (p0 + m) / 2 + [.010, 0, .012], m + [.006, 0, .005]]), [.0085, .0065, .0045], 8), tube(bl, .0042, 6), lathe([(0, .016), (.011, .015), (.013, 0)], 12).rot('x', 90).move(*p0 - [0, 0, .010])]
    pin = cat(lathe([(0, .0050), (.018, .0045), (.0215, .0020), (.022, 0)], 20), lathe([(0, .019), (.0045, .0185), (.0055, .004)], 10), tube([(-.012, .011, 0), (.022, .011, 0)], .0016, 5)).rot('x', 90); pins = [pin.move(x, y, float(top(x, abs(y))) + .0005) for x, y in ((1.90, .560), (1.90, -.560), (.925, .645), (.925, -.645), (-1.975, .575), (-1.975, -.575))]
    aer = [tube([(-.80, .155, float(roof(-.80, .155)) - .005), (-.87, .158, 1.58), (-.985, .162, 1.80)], [.0042, .0026, .0012], 6), lathe([(0, .034), (.010, .031), (.017, .004), (.019, 0)], 14).rot('x', 90).move(-.80, .155, float(roof(-.80, .155)) - .001), box(-.80, -.18, float(roof(-.80, .18)) + .010, .085, .062, .020, .008)]
    add('wipers', cat(*wp, *aer), 'black_plastic'); add('pins', cat(*pins), 'alu')
    # Roof vent: a low hatch with a slatted mouth
    xs, ys = np.linspace(-.50, -.115, 18), np.linspace(-.185, .185, 26); X, Y = np.meshgrid(xs, ys, indexing='ij'); f = lambda x, y: roof(x, y) + .046 * smooth(.185, .150, np.abs(y)) * smooth(-.50, -.24, x) - .0004; o = np.stack([X, Y, f(X, Y)], -1); e = 1e-3; N = np.stack([-(f(X + e, Y) - f(X - e, Y)) / (2 * e), -(f(X, Y + e) - f(X, Y - e)) / (2 * e), 1 + 0 * X], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); fr = o[-1]; inn = fr - [0, 0, .006]; inn[:, 1] *= .955; inn[:, 2] = np.maximum(inn[:, 2], roof(np.full(26, -.115), inn[:, 1]) + .003); add('roofvent', cat(fix(grid(o, N)), fix(grid(np.stack([fr, inn], 0), np.tile([1.0, 0, 0], (2, 26, 1))))), 'paint', top_uv)
    t = outward(grid(np.stack([inn, inn + [-.10, 0, -.004]], 0)), (-.165, 0, float(roof(-.16, 0)) + .018), -1); k = [box(-.128, 0, float(roof(-.12, 0)) + z, .018, .315, .0045, .0015) for z in (.011, .0215, .032)]; add('roofvent_in', cat(t, box(-.215, 0, float(roof(-.2, 0)) + .012, .01, .30, .05), *k), 'black_plastic')
    # Mudflaps
    fl = []
    for x, y0, y1 in ((.868, .60, .885), (-1.700, .60, .890)):
        yy, zz = np.meshgrid(np.linspace(y0, y1, 8), np.linspace(.060, .345, 9), indexing='ij'); xx = x - .045 * smooth(.345, .060, zz) - .010 * np.sin((yy - y0) / (y1 - y0) * math.pi); g = grid(np.stack([xx, yy, zz], -1)); g = fix(Soup(g.P, g.N * np.sign(g.N[..., :1]), g.U)); b = g.flip().move(-.005); fl += [g, b, wall(g.edges(), vec=(-.005, 0, 0))]
    add('mudflaps', cat(*fl).both(), 'flap')
    # Tow strap at the front, hook at the rear, plate, exhaust
    a = np.linspace(-.35, math.pi + .35, 22); c = np.stack([2.118 + .052 * np.sin(a) * 1.0, np.full(22, .470), .216 - .034 * np.cos(a)], 1); w = np.array([0, .013, 0]); strap = band(c, w, .0016); rh = tube([(-2.10, -.36, .300), (-2.165, -.36, .300), (-2.196, -.36, .286), (-2.198, -.36, .262), (-2.172, -.36, .248), (-2.115, -.36, .252)], .0085, 8); add('tow', cat(strap, box(2.095, .470, .215, .05, .034, .055, .006), rh), 'red')
    pl = plate(-.232, .232, -.0525, .0525, 0, 12, 2); pl = Soup(np.stack([-2.104 - pl.P[..., 2], pl.P[..., 0], .752 + pl.P[..., 1]], -1), np.tile([-1.0, 0, 0], (len(pl), 3, 1)), pl.U); pl = fix(pl); add('plates', pl, 'paint', lambda P, N, U: np.stack([(3590 - P[:, 1] * 1700) * PX, 1 - ((.8045 - P[:, 2]) * 1700 + 3700) * PX], 1)); add('plate_back', cat(box(-2.0985, 0, .752, .010, .474, .115, .003), *[box(-2.106, s * .09, .817, .018, .040, .014, .004) for s in (1, -1)]), 'black_plastic')
    ex = cat(lathe([(.0440, .20), (.0440, .20), (.0440, 0), (.0455, -.003), (.0470, 0), (.0470, 0), (.0470, .20)], 32), lathe([(.0445, .20), (.0445, .0)], 32, inward=True)).rot('z', -90); add('exhaust', cat(ex.move(-2.196, .455, .258), tube(curve([(-2.02, .455, .258), (-1.90, .450, .256), (-1.72, .36, .262), (-1.60, .25, .27)], 14), .038, 14), lathe([(.0, .0), (.088, .0), (.095, .012), (.095, .40), (.088, .412), (0, .412)], 26).scale(1, 1, .72).move(-1.86, -.16, .285)), 'steel'); add('exhaust_in', disk(.0445, 0, 26).rot('z', 90).move(-2.045, .455, .258), 'black_plastic')
    # Underbody: guards, floor, gearbox tunnel, axle and tank, so nothing is hollow
    add('guard', cat(extrude([(2.120, .232), (2.02, .196), (1.05, .178), (1.05, .190), (2.01, .208), (2.11, .245)], -.43, .43, .002), extrude([(-.95, .200), (-1.55, .210), (-1.55, .222), (-.95, .212)], -.26, .26, .002), *[box(x, y, .186 + (x - 1.05) * .018, .016, .016, .006, .002) for x in (1.15, 1.45, 1.75) for y in (-.40, .40)]), 'alu')
    add('floor', cat(box(0, 0, .235, 1.78, 1.60, .05), box(-1.0, 0, .235, .40, .80, .05), box(1.27, 0, .36, .80, .78, .26), box(-1.27, 0, .39, .80, .80, .34), box(1.83, 0, .29, .34, 1.30, .14), box(-1.86, 0, .385, .40, 1.20, .16), box(-1.36, 0, .265, .22, .22, .12, .04), box(.86, 0, .55, .06, 1.36, .56)), 'black_plastic')

def build(): wheel(); suspension(); wing(); pods(); sliders(); trim()
