"""What all Harlans share, made after the kits of Oroshi and Causse: the store for finished parts, cutting panels out of the skin, the livery atlas, badge and lettering, small shapes."""
import json, math, os, sys
import numpy as np
TOP = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.insert(0, os.path.join(TOP, 'tools', 'blender'))
from carlib import *
from thin import plain, soften
from skin import fewer, smax

# ---- Finished parts: name -> (soup with livery coordinates, material). export.py hands them to Blender ----
PARTS = {}; PICTURED = ('paint', 'helmet', 'gauge', 'trip', 'rubber')
def add(name, soup, mat, uv=None):
    P, N, U = soup.P, soup.N, soup.U; bad = ~(np.isfinite(P).all((1, 2)) & np.isfinite(N).all((1, 2)))
    if bad.any(): print('NAN', name, bad.sum(), 'of', len(soup)); P, N, U = P[~bad], N[~bad], U[~bad]
    if uv is not None: U = uv(P.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2)).reshape(-1, 3, 2)
    if mat not in PICTURED: U = U * 0
    PARTS[name] = (fix(Soup(P, N, U)), mat)
def patch(u, v): return lambda P, N, U: np.tile([[u, v]], (len(P), 1))     # one flat colour of the atlas

# ---- Livery atlas: left, right, top, front and rear view of the car side by side. A Harlan is too long for the 850 pixels per metre of the others ----
PPM = 745
class Atlas:
    def __init__(s, x0, z0, y0, front=.760, rear=1.060, sqf=.76, sqr=.52, ends=1.42):
        s.PX = 4096; s.SC = PPM / 4096; s.x0, s.z0, s.y0, s.zf, s.zr, s.sqf, s.sqr, s.ends = x0, z0, y0, front, rear, sqf, sqr, ends; h = (z0 - .175) * s.SC; s.at = {'left': (.004, .002), 'right': (.004, .004 + h), 'top': (.004, .006 + 2 * h)}; e = .008 + 2 * h + 2 * y0 * s.SC; s.at['front'] = (.004, e); s.at['rear'] = (.010 + 2 * y0 * s.SC, e); s.extra = {}
    def place(s, name, u, v, f): s.at[name] = (u, v); s.extra[name] = f
    def uv(s, k, p):
        p = np.asarray(p, float); x, y, z = p[..., 0], p[..., 1], p[..., 2]; u0, v0 = s.at[k]; S = s.SC
        a, b = {'left': lambda: (s.x0 - x, s.z0 - z), 'right': lambda: (s.x0 + x, s.z0 - z), 'top': lambda: (s.x0 - x, s.y0 - y), 'front': lambda: (y + s.y0, (s.zf - z) * s.sqf), 'rear': lambda: (s.y0 - y, (s.zr - z) * s.sqr), **{n: (lambda f=f: f(x, y, z)) for n, f in s.extra.items()}}[k]()
        return np.stack([u0 + a * S, 1 - (v0 + b * S)], -1)
    def on(s, q, k): return Soup(q.P, q.N, s.uv(k, q.P))
    def px(s, k, p): u = s.uv(k, np.asarray(p, float)); return u[..., 0] * 4096, (1 - u[..., 1]) * 4096
    def charted(s, q):
        """Lay a painted surface out on the atlas. It is cut exactly where the view changes, so graphics have clean edges."""
        out = []; W = lambda n, p: (np.abs(n[..., 1]) * 1.12 * ~((p[..., 0] > .95) & (np.abs(p[..., 1]) < .5) & (p[..., 2] > .55) & (n[..., 2] > .2)),     # the fold in the bonnet stays with the bonnet
                                np.abs(n[..., 2]), np.abs(n[..., 0]) * 1.02 * (np.abs(p[..., 0]) > s.ends) * (n[..., 0] * p[..., 0] > 0))     # the edge of an arch that looks the other way stays with the side
        def part(q, g): d = g(q.N, q.P); return Soup(q.P, q.N, np.stack([d, d * 0], -1)).split(lambda p, u: u[:, 0])
        side, rest = part(q, lambda n, p: np.maximum(W(n, p)[1], W(n, p)[2]) - W(n, p)[0]); top, end = part(rest, lambda n, p: W(n, p)[2] - W(n, p)[1])
        for t, a, b, ax in ((side, 'left', 'right', 1), (top, 'top', 'top', 2), (end, 'front', 'rear', 0)):
            pos = t.N[..., ax].mean(1) > 0 if ax != 1 else t.P[..., 1].mean(1) > 0
            for m, k in ((pos, a), (~pos, b)):
                if m.any(): out.append(Soup(t.P[m], t.N[m], s.uv(k, t.P[m])))
        return cat(*out)

# ---- Cutting ----
big = 9.
def inner(e): P, N, U = e; k = ~((np.abs(P[:, 0, 1]) < 1e-5) & (np.abs(P[:, 1, 1]) < 1e-5)); return P[k], N[k], U[k]
def on_line(e, f, tol=.0046): P, N, U = e; k = (np.abs(f(P[:, 0], U[:, 0])) < tol) & (np.abs(f(P[:, 1], U[:, 1])) < tol); return P[k], N[k], U[k]
def backing(e, depth=.011, half=.012):
    """Dark ribbon under a shut line, so that nobody looks through the car."""
    P, N, U = e; n = N.mean(1); t = P[:, 1] - P[:, 0]; c = np.cross(n, t); c = (c / (np.linalg.norm(c, axis=1, keepdims=True) + 1e-9) * half)[:, None]; B = P - N * depth; q = [B[:, 0] - c[:, 0], B[:, 1] - c[:, 0], B[:, 1] + c[:, 0], B[:, 0] + c[:, 0]]
    return fix(Soup(np.concatenate([np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)]), np.concatenate([np.repeat(n[:, None], 3, 1)] * 2), np.zeros((len(P) * 2, 3, 2))))
def turned(e, depth=.012, r=.0022):
    """Edge of a panel: folded in, with the light of a small round roll at its rim."""
    P, N, U = e; t = P[:, 1] - P[:, 0]; t = t / (np.linalg.norm(t, axis=1, keepdims=True) + 1e-12); n = N.mean(1); o = np.cross(t, n); o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-12; o = np.repeat(o[:, None], 2, 1); D = P + o * r * .45 - N * depth; m = N * .5 + o; m /= np.linalg.norm(m, axis=-1, keepdims=True)
    return fix(Soup(np.concatenate([np.stack([P[:, 1], P[:, 0], D[:, 0]], 1), np.stack([P[:, 1], D[:, 0], D[:, 1]], 1)]), np.concatenate([np.stack([m[:, 1], m[:, 0], o[:, 0]], 1), np.stack([m[:, 1], o[:, 0], o[:, 1]], 1)]), np.concatenate([np.stack([U[:, 1], U[:, 0], U[:, 0]], 1), np.stack([U[:, 1], U[:, 0], U[:, 1]], 1)])))
GAP = .0030
def take(rest, f, gap=GAP):
    """Cut a panel out of `rest` with a gap between the two."""
    a, rest = rest.split(lambda p, u: f(p, u) + gap); _, rest = rest.split(lambda p, u: f(p, u) - gap * .4); return a, rest
class Rim:
    """Hands out the open edges of a finished panel: every edge belongs to the first outline it lies on."""
    def __init__(s, soup): s.e = inner(soup.edges())
    def on(s, f, tol=.0046): P, N, U = s.e; k = (np.abs(f(P[:, 0], U[:, 0])) < tol) & (np.abs(f(P[:, 1], U[:, 1])) < tol); s.e = tuple(q[~k] for q in s.e); return P[k], N[k], U[k]
def facing_in(s, c):
    """Turn a wall so that its visible side looks to the line or point c."""
    n = (np.asarray(c, float) - s.P.mean(1)); sg = np.sign((n * s.N.mean(1)).sum(1)); return fix(Soup(s.P, s.N * np.where(sg == 0, 1, sg)[:, None, None], s.U))
def halved(a, n=1):
    """Every triangle into four, so that narrow shapes are cut cleanly."""
    for _ in range(n): f = lambda X: (lambda A, B, C, D, E, F: np.concatenate([np.stack([A, D, F], 1), np.stack([D, B, E], 1), np.stack([F, E, C], 1), np.stack([D, E, F], 1)]))(X[:, 0], X[:, 1], X[:, 2], (X[:, 0] + X[:, 1]) / 2, (X[:, 1] + X[:, 2]) / 2, (X[:, 2] + X[:, 0]) / 2); N = f(a.N); a = Soup(f(a.P), N / np.linalg.norm(N, axis=-1, keepdims=True), f(a.U))
    return a
def raised(a, f, sink, high):
    """A strip of a surface as a solid bar of its own: cut out with f, sunk by `sink`, standing on walls of height `high`."""
    q, _ = a.split(f); 
    if not len(q): return None
    q = fewer(q, 6, .0003, 2.5).offset(-sink); return cat(q, wall(q.edges(), along=high))

# ---- Small shapes ----
def ring(items, n, axis='y', first=0): return cat(*[items.rot(axis, first + 360 * k / n) for k in range(n)])
def fix_up(s): return fix(Soup(s.P, s.N * np.sign(s.N[..., 2:3] + 1e-9), s.U))
def outward(s, c): k = np.sign(((s.P - np.array(c, float)) * s.N).sum(-1).mean()) or 1; return fix(Soup(s.P, s.N * k, s.U))
def bar(p, w, t, e=.40, n=18, up=(0, 1, 0)):
    """Bar with rounded corners along a path. w: half widths, t: half thicknesses, both per point."""
    p = np.asarray(p, float); m = len(p); T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.array(up, float); s = np.cross(T, u); s /= np.linalg.norm(s, axis=1, keepdims=True); v = np.cross(s, T); a = np.linspace(0, 2 * math.pi, n + 1); q = lambda c: np.sign(c) * np.abs(c) ** e
    w, t = np.broadcast_to(w, (m,)), np.broadcast_to(t, (m,)); P = p[:, None] + s[:, None] * (q(np.cos(a))[None] * w[:, None])[..., None] + v[:, None] * (q(np.sin(a))[None] * t[:, None])[..., None]; k = 2 - e; nc, ns = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** k, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** k; N = s[:, None] * (nc[None] / w[:, None])[..., None] + v[:, None] * (ns[None] / t[:, None])[..., None]; N /= np.linalg.norm(N, axis=-1, keepdims=True); g = fix(grid(P, N))
    caps = [Soup(np.stack([np.tile(p[i], (n, 1)), P[i, :-1], P[i, 1:]], 1), np.tile(T[i] * sg, (n, 3, 1)), np.zeros((n, 3, 2))) for i, sg in ((0, -1), (-1, 1))]; return cat(g, *[fix(c) for c in caps])
def tilt(s, n):
    """Turn a part made along +z so that it stands on a surface with normal n."""
    n = np.asarray(n, float) / np.linalg.norm(n); a = np.cross([0, 1, 0], n); a /= np.linalg.norm(a); b = np.cross(n, a); M = np.stack([a, b, n], 1); return Soup(s.P @ M.T, s.N @ M.T, s.U)
def frame(s, o, ex, ey, ez): M = np.stack([ex, ey, ez], 1); M = M / np.linalg.norm(M, axis=0); return fix(Soup(s.P @ M.T + np.asarray(o, float), s.N @ M.T, s.U))
def rounded(poly, r, n=7):
    """Outline with rounded corners, one radius per corner."""
    p = np.asarray(poly, float); r = np.broadcast_to(r, len(p)); out = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]; u, v = (a - b) / np.linalg.norm(a - b), (c - b) / np.linalg.norm(c - b); h = math.acos(np.clip(u @ v, -1, 1)) / 2; d = min(r[i] / math.tan(h), .48 * np.linalg.norm(a - b), .48 * np.linalg.norm(c - b)); s, e = b + u * d, b + v * d; t = np.linspace(0, 1, n)[:, None]; out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t ** 2 * e)
    return np.concatenate(out)
def shell(P, thick):
    """Thin closed sheet around a grid of points, its visible side up."""
    a = fix_up(grid(P)); b = a.offset(-thick).flip(); return cat(a, b, wall(a.edges(), along=thick))
def bowl(r, depth, seg=30): return lathe([(.0, -depth), (r * .30, -depth * .95), (r * .62, -depth * .70), (r * .86, -depth * .35), (r, 0)], seg).flip().rot('z', -90)   # opens towards +x
def dome(x, y, z, r, h, sg=1, n=24): return lathe([(0, h), (r * .45, h * .90), (r * .78, h * .55), (r * .95, h * .20), (r, 0)], n).rot('z', -90 * sg).move(x, y, z)
def hoop(x, y, z, r, w, n=36, m=6): return tube([(x, y + math.cos(a) * r, z + math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, n + 1)[:-1]], w, m, closed=True)
def bolt(r=.0050, h=.0040, cup=True): b = lathe([(0, h), (r * .85, h), (r, h * .8), (r, h * .8), (r * 1.05, 0)], 6); return (cat(b, lathe([(0, .0012), (r * 1.8, .0012), (r * 1.95, 0)], 9)) if cup else b).rot('x', 90)       # stands on +z

def bead_of(poly, y0, y1, bevel=.002): return extrude(poly, y0, y1, bevel)
def aerofoil(chord, thick, camber, n=16):
    t = (1 - np.cos(np.linspace(0, math.pi, n))) / 2; yt = 5 * thick * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); yc = -camber * 4 * t * (1 - t); up, lo = np.stack([-t, yc + yt], 1), np.stack([-t, yc - yt], 1); return np.concatenate([up, lo[-2:0:-1]]) * chord
def plane(ys, at, thick=.10, camber=.06, n=18):
    """Wing: at(y) gives leading edge x, z, chord and angle in degrees for every station y. Upper side sucks downwards. Ends are closed."""
    af = aerofoil(1, thick, camber, n); d = np.roll(af, -1, 0) - np.roll(af, 1, 0); an = np.stack([d[:, 1], -d[:, 0]], 1); an /= np.linalg.norm(an, axis=1, keepdims=True); an *= np.sign((an * (af - af.mean(0))).sum(1).mean()); L = lambda v: np.vstack([v, v[:1]]); X, M = L(af), L(an); P, N = [], []
    for y in ys: x0, z0, c, g = at(y); a = math.radians(g); ca, sa = math.cos(a), math.sin(a); q = X * c; P.append(np.stack([x0 + q[:, 0] * ca - q[:, 1] * sa, np.full(len(X), y), z0 + q[:, 0] * sa + q[:, 1] * ca], 1)); N.append(np.stack([M[:, 0] * ca - M[:, 1] * sa, 0 * M[:, 0], M[:, 0] * sa + M[:, 1] * ca], 1))
    P, N = np.array(P), np.array(N); s = fix(grid(P, N)); m = len(X); ends = []
    for i, sg in ((0, -1.), (-1, 1.)): c = P[i].mean(0); ends.append(fix(Soup(np.stack([np.tile(c, (m - 1, 1)), P[i, :-1], P[i, 1:]], 1), np.tile([0, sg, 0.], (m - 1, 3, 1)), np.zeros((m - 1, 3, 2)))))
    return cat(s, *ends)

# ---- Emblem and lettering: flat polygons, in metres, x to the right, y up ----
EMBLEM = json.load(open(os.path.join(TOP, 'tools', 'brands', 'emblems.json')))['harlan']; SLANT = .18
def slim_ring(r, tol): from shapely.geometry import Polygon; q = Polygon(r).simplify(tol); return np.array(q.exterior.coords)[:-1]
def emblem(width, tol=.004): k = width / 2; return [(slim_ring(p['out'], tol) * k, [slim_ring(h, tol) * k for h in p['holes']]) for p in EMBLEM]
def lettering(text, height, font='alfa-slab-one-400.ttf', slant=SLANT, track=0., steps=4):
    """Text as polygons with holes, capitals `height` tall, middle at 0, 0."""
    from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen; from shapely.geometry import Polygon; from shapely.ops import unary_union
    F = TTFont(os.path.join(TOP, '.cache', 'fonts', font)); G, C = F.getGlyphSet(), F.getBestCmap(); cap = F['OS/2'].sCapHeight; k = height / cap; x = 0.; rings = []
    for ch in text:
        g = G[C[ord(ch)]]; pen = DecomposingRecordingPen(G); g.draw(pen); cur = []
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'qCurveTo':
                p0 = cur[-1]; q = list(a)
                for i in range(len(q) - 1):
                    c = q[i]; e = q[i + 1] if i == len(q) - 2 else ((q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); cur += [tuple((1 - t) ** 2 * p0[j] + 2 * t * (1 - t) * c[j] + t * t * e[j] for j in (0, 1)) for t in np.linspace(0, 1, steps + 1)[1:]]; p0 = e
            elif op == 'curveTo': p0 = cur[-1]; cur += [tuple((1 - t) ** 3 * p0[j] + 3 * t * (1 - t) ** 2 * a[0][j] + 3 * t * t * (1 - t) * a[1][j] + t ** 3 * a[2][j] for j in (0, 1)) for t in np.linspace(0, 1, 2 * steps)[1:]]
            elif op in ('closePath', 'endPath') and len(cur) > 2: rings.append(np.array(cur, float) * k + [x, 0])
        x += g.width * k + track * height
    x -= track * height; shape = Polygon()
    for r in sorted(rings, key=lambda r: -Polygon(r).area): shape = shape.symmetric_difference(Polygon(r).buffer(0))
    out = []
    for p in (shape.geoms if hasattr(shape, 'geoms') else [shape]):
        p = p.simplify(height * .006); f = lambda r: (lambda q: np.stack([q[:, 0] - x / 2 + (q[:, 1] - height / 2) * slant, q[:, 1] - height / 2], 1))(np.array(r.coords)[:-1]); out.append((f(p.exterior), [f(h) for h in p.interiors]))
    return out
def relief(polys, h, bevel=.0005, base=0.):
    """Raised letters or emblem: x to the right, y up, standing out along +z from base to h."""
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    out = []
    for o, holes in polys:
        rings, tops = [], []
        for i, r in enumerate([o] + list(holes)):
            a = .5 * np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]); r = r if (a > 0) == (i == 0) else r[::-1]; d = np.roll(r, -1, 0) - r; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12; n = np.stack([d[:, 1], -d[:, 0]], 1); m = n + np.roll(n, 1, 0); m /= np.maximum((m * n).sum(1, keepdims=True), .45); rings.append((r, n)); tops.append(r - m * bevel)
        flat = np.vstack(tops); t = np.array(tessellate_polygon([[Vector((*q, 0)) for q in r] for r in tops])); T = np.c_[flat, np.full(len(flat), h)][t]; out.append(Soup(T, np.tile([0, 0, 1.], (len(T), 3, 1)), np.zeros((len(T), 3, 2))))
        for (r, n), q in zip(rings, tops):
            for (a, za), (b, zb), up in (((r, base), (r, h - bevel), 0.), ((r, h - bevel), (q, h), .8)):
                A, B = np.c_[a, np.full(len(a), za)], np.c_[b, np.full(len(b), zb)]; A2, B2 = np.roll(A, -1, 0), np.roll(B, -1, 0); N = np.c_[n, np.full(len(n), up)]; N /= np.linalg.norm(N, axis=1, keepdims=True); out.append(Soup(np.concatenate([np.stack([A, A2, B2], 1), np.stack([A, B2, B], 1)]), np.repeat(np.concatenate([N, N])[:, None], 3, 1), np.zeros((2 * len(A), 3, 2))))
    return fix(cat(*out))
def badge(width=.078):
    """Enamel badge: a black plate cut after the outline of the emblem, metal rim, metal emblem on it. Returns (metal, enamel), standing on +z."""
    from shapely.geometry import MultiPoint
    e = emblem(width * .86, .008); hull = np.array(MultiPoint(np.vstack([o for o, _ in e])).convex_hull.buffer(width * .055, 3).simplify(width * .002).exterior.coords)[:-1]; from shapely.geometry import Polygon; inn = np.array(Polygon(hull).buffer(-width * .022, 3).simplify(width * .002).exterior.coords)[:-1]
    return cat(relief([(hull, [inn])], .0034, .0008), relief(e, .0032, .0004)), relief([(inn, [])], .0020, .0001)

# ---- From cut panels to finished bodywork ----
class Shop:
    """Cuts the skin of one car into panels and folds every edge in. `S` is the shape module of the car: SKIN and the outlines f_*."""
    def __init__(s, S, step=.0105, fine=()):
        s.S, s.K = S, S.SKIN; s.body = s.K.sheet(step); s.hole, s.part, s.pane, s.ribbons = {}, {}, {}, []
        for f in fine: # shorter triangles along small openings keep their corners round
            for d in (-.0045, .0045): a, b = s.body.split(lambda p, u: f(p, u) - d); s.body = a + b
    def cut(s, name, f, keep=True): a, s.body = s.body.split(f); s.hole[name] = a if keep else None; return a
    def take(s, name, f, gap=GAP): s.part[name], s.body = take(s.body, f, gap)
    def out_of_all(s, name, f, skip=()):
        """Cut a hole that runs across several panels."""
        got = []
        for k in s.part:
            if k not in skip: a, s.part[k] = s.part[k].split(f); got.append(a)
        a, s.body = s.body.split(f); s.pane[name] = cat(*got, a); return s.pane[name]
    def finish(s, opens, arches, fuel=None, angle=5., dev=.0008, hem=.19, quiet=()):
        """opens: list of (outline, how its edge is folded in, as arguments of wall). Returns paint, dark edges, ribbons under the gaps, all for the whole car."""
        thin = lambda q: s.K.fewer(q, angle, dev, 2.0); right = s.body.mirror(); jobs = [(k, q) for k, q in s.part.items()] + [('left', s.body)]
        if fuel: flap, right = take(right, fuel); jobs.append(('flap', flap))
        jobs.append(('right', right)); paint, gloss, ribs = [], [], []; s.panels = {}
        s.marks = {}
        for nm, q in jobs:
            one = nm in ('right', 'flap')
            if not len(q): continue
            q = thin(q.mirror() if one else q); ln = s.K.line_of(q.U.reshape(-1, 2)); m = ln != -1; s.marks.update({tuple(p): int(l) for p, l in zip(np.round(q.P.reshape(-1, 3)[m] / 1e-5).astype(int).tolist(), ln[m])}); rim = Rim(q); walls, black = [], []
            for f, kw in opens: e = rim.on(f); black.append(wall(e, **kw)) if len(e[0]) else None
            for f in arches: e = rim.on(f); walls.append(turned(e, .011, .0040)) if len(e[0]) else None
            e = rim.e; e = tuple(x[e[0][..., 2].min(1) > hem] for x in e)   # the lower hem of the car stays open
            if len(e[0]): walls.append(turned(e)); s.ribbons.append(backing(e)) if nm not in ('left', 'right') and nm not in quiet else None
            w = cat(q, *walls); k = cat(*black) if black else None; both = (lambda x: x.mirror()) if one else (lambda x: x) if nm == 'left' else (lambda x: x.both()); paint.append(both(w)); s.panels[nm] = q; gloss.append(both(k)) if k is not None else None
        rb = s.under(cat(*s.ribbons)).both() if s.ribbons else None; return cat(*paint), (cat(*gloss) if gloss else None), rb
    def line_at(s, P):
        """Which crease a point lies on, by its place: for the last thinning, when the coordinates of the sheet are gone."""
        return np.array([s.marks.get(tuple(p), -1) for p in np.round(np.c_[P[:, 0], np.abs(P[:, 1]), P[:, 2]] / 1e-5).astype(int).tolist()])
    def under(s, q):
        """Only those faces of the dark ribbons that really lie under the skin; at tight folds a ribbon could come out again."""
        from mathutils import Vector
        t = s.caster().t; ok = np.array([(lambda h, p: (np.array(p) - np.array(h[0])) @ np.array(h[1]) < -.003)(t.find_nearest(Vector(p)), p) for p in q.P.reshape(-1, 3)]).reshape(-1, 3).all(1); return Soup(q.P[ok], q.N[ok], q.U[ok])
    _c = None
    def caster(s): s._c = s._c or caster(s.S); return s._c
    def glass(s, name, f, border, sink=.0028, thin=3.):
        """A pane with a black printed border. Returns (pane, border)."""
        c, b = s.pane[name].split(lambda p, u: f(p, u) + border); F = lambda q, d: s.K.fewer(q, thin, d, 1.2); c = F(c, .0003); return c.offset(-sink), cat(F(b, .0003).offset(-.0018), wall(on_line(c.edges(), lambda p, u: f(p, u) + border), along=.004))
_CASTERS = {}
def caster(S):
    """Finder of points on the uncut skin of a car, one for all its scripts."""
    from skin import Caster
    if S.__name__ not in _CASTERS: _CASTERS[S.__name__] = Caster(S.SKIN.sheet(.020))
    return _CASTERS[S.__name__]
def liners(S, i, y0=.46, over=.056, open_=(-24, 204)):
    """Dark inside of wheel arch i: a drum with a lip that follows the skin a little behind it, closed towards the car."""
    cx, cz, R = S.ARCH[i]; m = 57; C = caster(S); th = np.radians(np.linspace(*open_, m)); Ri = R + over; P = lambda r, y: np.stack([cx + np.cos(th) * r, np.broadcast_to(y, m), cz + np.sin(th) * r], 1); yo = np.full(m, 9.)
    def skin(x, z):
        for q in np.linspace(z, .50, 7) if z < .50 else [z]:
            try: return float(C.side(x, q)[0][1])
            except ValueError: pass
        return 9.
    for r in np.linspace(R + .004, Ri, 5):
        for k, (x, _, z) in enumerate(P(r, 0)): yo[k] = min(yo[k], skin(x, max(z, S.SIDE[2][0])))
    yo = np.minimum(yo, np.minimum(np.roll(yo, 1), np.roll(yo, -1))) - .013; out = [fix(grid(np.stack([P(Ri, y) for y in (yo, np.maximum(.62, (yo + y0) / 2), y0)], 1), np.stack([-np.cos(th), 0 * th, -np.sin(th)], 1)[:, None].repeat(3, 1)))]
    for y, r0, r1, sg in ((yo, R + .003, Ri, -1.), (y0, 0, Ri, 1.)): out.append(fix(grid(np.stack([P(q, y) for q in (r0, r1)], 1), np.tile([0, sg, 0], (m, 2, 1)))))
    return out
