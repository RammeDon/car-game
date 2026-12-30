"""
Walls, guard rails, cliffs, houses and lamps for the mountain roads -> .cache/build/alps/things.glb and things.json.

    python tools/assets/alps.py && python tools/blender/alps.py && python tools/assets/alps.py pack

Coordinates here are those of the game: metres, y up, the road on the +z side, pieces run along x. Triangles are collected as loose
corners; `Thing.done` works out normals, welds the corners and measures how much sky each of them sees. A thing with more than one
material becomes several meshes: `house_a`, `house_a__roof`, `house_a__window` and so on.
"""
import json, math, os, struct, sys
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import Delaunay
B = '.cache/build/alps/'; ATLAS = json.load(open(B + 'atlas.json')); rng = np.random.default_rng(5); TAU = 2 * math.pi
X, Y, Z = np.eye(3); vec = lambda *a: np.array(a, float)
SHEET = dict(stone='stone', rock='rock', metal='metal', plaster='house', timber='house', roof='house')
GRAIN = {'beam', 'frame', 'shutter_green', 'shutter_red', 'shutter_blue', 'door', 'pole', 'bolt'}
def unit(v): return v / np.linalg.norm(v)
def smoothstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def wobble(p, seed, freq=1.0):
    """Smooth noise in space, about -1 to 1."""
    r = np.random.default_rng(seed); p = np.asarray(p, float) * freq; out = np.zeros(p.shape[:-1])
    for k in range(7): d = r.normal(size=3) * (1 + .55 * k); out += np.sin(p @ d * 1.7 + r.uniform(0, TAU)) / (1 + .45 * k)
    return out / 2.4

class Thing:
    all = []
    def __init__(s, name, ground=0.0, reach=2.0, solid=None, lamp=None):
        s.name, s.ground, s.reach, s.solid, s.lamp, s.parts = name, ground, reach, solid, lamp, {}; Thing.all.append(s)
    def add(s, mat, P, UV, smooth=30.0, N=None):
        """P: triangles x 3 corners x 3, UV: triangles x 3 x 2. `smooth`: edges flatter than this many degrees are rounded."""
        P = np.asarray(P, float).reshape(-1, 3, 3); keep = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-7; UV = np.asarray(UV, float).reshape(-1, 3, 2); N = np.full(P.shape, np.nan) if N is None else np.asarray(N, float).reshape(-1, 3, 3)
        s.parts.setdefault(mat, []).append((P[keep], UV[keep], np.full(keep.sum(), math.cos(math.radians(smooth))), N[keep]))
    def move(s, f, turn=None):
        for m, l in s.parts.items(): s.parts[m] = [(f(P), UV, c, N if turn is None else N @ turn.T) for P, UV, c, N in l]
    def yaw(s, a): c, n = math.cos(a), math.sin(a); R = np.array([[c, 0, n], [0, 1, 0], [-n, 0, c]]); s.move(lambda P: P @ R.T, R)
    def soup(s): return np.concatenate([p[0] for l in s.parts.values() for p in l])
    def done(s):
        allP = s.soup(); tris = [tuple(range(i, i + 3)) for i in range(0, len(allP) * 3, 3)]; v = [tuple(p) for p in allP.reshape(-1, 3)]
        lo, hi = allP.reshape(-1, 3).min(0) - 6, allP.reshape(-1, 3).max(0) + 6; g = s.ground; n = len(v); v += [(lo[0], g, lo[2]), (lo[0], g, hi[2]), (hi[0], g, hi[2]), (hi[0], g, lo[2])]; tris += [(n, n + 1, n + 2), (n, n + 2, n + 3)]
        s.tree = BVHTree.FromPolygons(v, tris); s.meshes = {}
        for m, l in s.parts.items():
            P, UV, C, N = [np.concatenate([p[k] for p in l]) for k in range(4)]; N = normals(P, C, N); row = np.concatenate([np.round(P.reshape(-1, 3), 4), np.round(N.reshape(-1, 3), 2), np.round(UV.reshape(-1, 2), 5)], 1); _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
            V, NN, T, F = P.reshape(-1, 3)[first], N.reshape(-1, 3)[first], UV.reshape(-1, 2)[first], inv.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; ao = np.ones(len(V)) if m in ('window', 'lamp_glass') else s.sky(V, NN, F) ** (.65 if m == 'rock' else 1); s.meshes[m] = (V, NN, T, F, ao)
        a = np.concatenate([q[0] for q in s.meshes.values()]); s.size = [a.min(0), a.max(0)]; s.tris = sum(len(q[3]) for q in s.meshes.values()); return s
    def sky(s, V, N, F, rays=40):
        """Share of the sky each corner sees. Measured a little towards the middle of its faces: right in a corner everything is dark, and a door has nothing but corners."""
        mid, k = np.zeros_like(V), np.zeros(len(V)); c = V[F].mean(1); [np.add.at(mid, F[:, j], c) for j in range(3)]; np.add.at(k, F.ravel(), 1); d = mid / np.maximum(k, 1)[:, None] - V; V = V + d * np.minimum(.5, .30 / np.maximum(np.linalg.norm(d, axis=1), 1e-6))[:, None]
        i = np.arange(rays) + .5; z = np.sqrt(1 - i / rays); r = np.sqrt(i / rays); a = i * 2.399963; D = np.stack([r * np.cos(a), r * np.sin(a), z], 1); out = np.empty(len(V))
        for k, (p, n) in enumerate(zip(V, N)):
            t = unit(np.cross(n, X if abs(n[0]) < .8 else Y)); b = np.cross(n, t); w = D @ np.stack([t, b, n]); q = p + n * .012; hit, back = 0.0, 0
            for d in w:
                _, m, _, h = s.tree.ray_cast(q, d, s.reach)
                if h is not None: hit += 1 - (h / s.reach) ** 2 * .8; back += m.dot(d) > .02
            out[k] = np.nan if back > rays * .3 else 1 - hit / rays
        # Corners that are inside of something, under a shutter for example, take after their neighbours
        e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
        for _ in range(12):
            bad = np.isnan(out)
            if not bad.any(): break
            ok = ~bad[e[:, 1]] & bad[e[:, 0]]; t, k = np.zeros(len(V)), np.zeros(len(V)); np.add.at(t, e[ok, 0], out[e[ok, 1]]); np.add.at(k, e[ok, 0], 1); out = np.where(bad & (k > 0), t / np.maximum(k, 1), out)
        return np.clip(np.nan_to_num(out, nan=.6), 0, 1) ** .9
def normals(P, C, given):
    """A normal for every corner: the mean of the faces around it that are turned less than the limit away from its own."""
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); area = np.linalg.norm(n, axis=1); fn = n / np.maximum(area, 1e-12)[:, None]; key = np.unique(np.round(P.reshape(-1, 3), 4), axis=0, return_inverse=True)[1].ravel(); order = np.argsort(key, kind='stable'); start = np.searchsorted(key[order], np.arange(key.max() + 2)); out = np.empty((len(P) * 3, 3)); face = np.arange(len(P) * 3) // 3
    for k in range(key.max() + 1):
        c = order[start[k]:start[k + 1]]; f = face[c]; near = (fn[f] @ fn[f].T) >= np.minimum(C[f][:, None], C[f][None]) - 1e-6; out[c] = near @ (fn[f] * area[f][:, None])
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12); out = out.reshape(P.shape); return np.where(np.isnan(given), out, given)

class Reg:
    """A part of a texture: metres to texture coordinates."""
    def __init__(s, sheet, key): j = ATLAS[sheet][key]; s.key, s.x, s.y, s.w, s.h, (s.mw, s.mh) = key, j['x'], j['y'], j['w'], j['h'], j['m']; s.free = s.w > .999; s.ex, s.ey = (0 if s.free else .0008), (0 if s.h > .999 else .0008)
    def uv(s, x, y, ix=0, iy=0): fx, fy = np.asarray(x) / s.mw - ix, np.asarray(y) / s.mh - iy; return np.stack([s.x + (fx * s.w if s.free else s.ex + np.clip(fx, 0, 1) * (s.w - 2 * s.ex)), s.y + (1 - fy) * s.h if s.h > .999 else s.y + s.ey + (1 - np.clip(fy, 0, 1)) * (s.h - 2 * s.ey)], -1)
def reg(mat, key): return Reg(SHEET[mat], key)
class Frame:
    """A flat side of something: origin, right and up as seen from outside."""
    def __init__(s, o, r, u): s.o, s.r, s.u = np.asarray(o, float), unit(np.asarray(r, float)), unit(np.asarray(u, float)); s.n = np.cross(s.r, s.u)
    def at(s, x, y, z=0.0): return s.o + np.multiply.outer(x, s.r) + np.multiply.outer(y, s.u) + np.multiply.outer(z, s.n)
    def shift(s, x=0, y=0, z=0): return Frame(s.at(x, y, z), s.r, s.u)
def cut(poly, a, b):
    """The part of a polygon to the left of the line a-b."""
    out = []; d = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]; dp, dq = d(p), d(q)
        if dp >= -1e-9: out.append(p)
        if (dp > 1e-9 and dq < -1e-9) or (dp < -1e-9 and dq > 1e-9): t = dp / (dp - dq); out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out
def breaks(lo, hi, extra, step):
    v = sorted({round(lo, 5), round(hi, 5), *[round(e, 5) for e in extra if lo + .004 < e < hi - .004]}); out = [v[0]]
    for a, b in zip(v, v[1:]): k = max(1, math.ceil((b - a) / step - .25)); out += [a + (b - a) * i / k for i in range(1, k + 1)]
    return out
def panel(T, mat, F, outline, key, holes=(), off=None, step=1.2, smooth=5):
    """A flat piece with a convex outline and right-angled holes, its texture laid on in metres and repeated by cutting the mesh."""
    R = reg(mat, key); xs, ys = zip(*outline); ox, oy = off if off is not None else (rng.uniform(0, R.mw), rng.uniform(0, R.mh)); lox, hix, loy, hiy = min(xs), max(xs), min(ys), max(ys); tx = [] if R.free else [k * R.mw - ox for k in range(math.floor((lox + ox) / R.mw), math.ceil((hix + ox) / R.mw) + 1)]; ty = [k * R.mh - oy for k in range(math.floor((loy + oy) / R.mh), math.ceil((hiy + oy) / R.mh) + 1)] if R.h < .999 else []
    bx, by = breaks(lox, hix, [*tx, *[v for h in holes for v in (h[0], h[2])]], step), breaks(loy, hiy, [*ty, *[v for h in holes for v in (h[1], h[3])]], step); P, U = [], []
    for x0, x1 in zip(bx, bx[1:]):
        for y0, y1 in zip(by, by[1:]):
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            if any(h[0] < cx < h[2] and h[1] < cy < h[3] for h in holes): continue
            q = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            for i in range(len(outline)): q = cut(q, outline[i], outline[(i + 1) % len(outline)]) if len(q) > 2 else []
            if len(q) < 3: continue
            q = np.array(q); ix, iy = (0 if R.free else math.floor((cx + ox) / R.mw + 1e-6)), math.floor((cy + oy) / R.mh + 1e-6) if R.h < .999 else 0; p, u = F.at(q[:, 0], q[:, 1]), R.uv(q[:, 0] + ox, q[:, 1] + oy, ix, iy)
            for i in range(1, len(q) - 1): P.append(p[[0, i, i + 1]]); U.append(u[[0, i, i + 1]])
    if P: T.add(mat, P, U, smooth)
def rect(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
def face(T, mat, F, x0, y0, x1, y1, key, smooth=5):
    """One rectangle. Parts with a grain get it along their longer side and all of the texture; others are laid on in metres."""
    R = reg(mat, key); a, b = x1 - x0, y1 - y0
    if key not in GRAIN: return panel(T, mat, F, rect(x0, y0, x1, y1), key, off=(rng.uniform(0, max(0, R.mw - a)) - x0 if a < R.mw else -x0, rng.uniform(0, max(0, R.mh - b)) - y0 if b < R.mh else -y0), step=2.5, smooth=smooth)
    q = np.array(rect(x0, y0, x1, y1)); along = b > a if key in ('beam', 'frame') else False; l, w = (b, a) if along else (a, b); fl, fw = min(1, l / R.mw), min(1, w / R.mh)
    if key in ('beam', 'frame'): su, sv = rng.uniform(0, 1 - fl), rng.uniform(0, 1 - fw)
    else: su = sv = 0; fl, fw = min(1, l / R.mw) if l < R.mw * .5 else 1, min(1, w / R.mh) if w < R.mh * .4 else 1
    s, t = (q[:, 0] - x0) / a, (q[:, 1] - y0) / b
    if along: s, t = t, 1 - s
    p, u = F.at(q[:, 0], q[:, 1]), R.uv((su + s * fl) * R.mw, (sv + t * fw) * R.mh); T.add(mat, [p[[0, 1, 2]], p[[0, 2, 3]]], [u[[0, 1, 2]], u[[0, 2, 3]]], smooth)
def box(T, mat, F, x, y, z, key, sides='fkltrb', smooth=5):
    """A box in the axes of a frame: ranges to the right, up and out. Sides: front, back (k), left, top, right, bottom."""
    (x0, x1), (y0, y1), (z0, z1) = x, y, z
    if 'f' in sides: face(T, mat, F.shift(0, 0, z1), x0, y0, x1, y1, key, smooth)
    if 'k' in sides: face(T, mat, Frame(F.at(x1, y0, z0), -F.r, F.u), 0, 0, x1 - x0, y1 - y0, key, smooth)
    if 'l' in sides: face(T, mat, Frame(F.at(x0, y0, z0), F.n, F.u), 0, 0, z1 - z0, y1 - y0, key, smooth)
    if 'r' in sides: face(T, mat, Frame(F.at(x1, y0, z1), -F.n, F.u), 0, 0, z1 - z0, y1 - y0, key, smooth)
    if 't' in sides: face(T, mat, Frame(F.at(x0, y1, z1), F.r, -F.n), 0, 0, x1 - x0, z1 - z0, key, smooth)
    if 'b' in sides: face(T, mat, Frame(F.at(x0, y0, z0), F.r, F.n), 0, 0, x1 - x0, z1 - z0, key, smooth)
def tube(T, mat, path, radius, key, sides=8, smooth=60, caps=(True, True), phase=0.0, fold=True):
    """A round bar along a path. The texture runs along it and folds back at its end."""
    R = reg(mat, key); p = np.asarray(path, float); r = np.broadcast_to(np.asarray(radius, float), (len(p),)).copy(); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    if fold:
        extra = [k * R.mw for k in range(1, int(s[-1] / R.mw) + 1) if np.abs(s - k * R.mw).min() > .01]; t = np.sort(np.r_[s, extra]); p = np.stack([np.interp(t, s, p[:, k]) for k in range(3)], 1); r = np.interp(t, s, r); s = t; f = np.abs((s / R.mw + 1) % 2 - 1) * R.mw
    else: f = s / s[-1] * R.mw
    d = np.gradient(p, axis=0); d = d / np.linalg.norm(d, axis=1, keepdims=True); a = X if abs(d[0][0]) < .7 else Z; rows = []
    for i in range(len(p)): a = unit(a - d[i] * (a @ d[i])); b = np.cross(d[i], a); w = np.arange(sides + 1) / sides * TAU + phase; rows.append(p[i] + r[i] * (np.cos(w)[:, None] * a + np.sin(w)[:, None] * b))
    rows = np.array(rows); around = np.abs(np.arange(sides + 1) / sides * 2 - 1) * min(1, TAU * r.max() / 2 / R.mh) * R.mh; UV = np.array([R.uv(np.full(sides + 1, q), around) for q in f]); P, U = [], []
    for i in range(len(p) - 1):
        for j in range(sides): c, u = [rows[i, j], rows[i, j + 1], rows[i + 1, j + 1], rows[i + 1, j]], [UV[i, j], UV[i, j + 1], UV[i + 1, j + 1], UV[i + 1, j]]; P += [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]; U += [[u[0], u[1], u[2]], [u[0], u[2], u[3]]]
    for end, on in ((0, caps[0]), (-1, caps[1])):
        if on and r[end] > .002:
            for j in range(1, sides - 1): t = [rows[end, 0], rows[end, j], rows[end, j + 1]]; P.append(t[::-1] if end == 0 else t); U.append([UV[end, 0], UV[end, j], UV[end, j + 1]])
    T.add(mat, P, U, smooth)
def lathe(T, mat, c, profile, key, sides=12, smooth=40): pr = np.array(profile, float); path = np.asarray(c) + pr[:, 1:2] * Y; turned(T, mat, np.asarray(c, float), pr, key, sides, smooth)
def turned(T, mat, c, pr, key, sides, smooth):
    R = reg(mat, key); w = np.arange(sides + 1) / sides * TAU; s = np.r_[0, np.cumsum(np.hypot(*np.diff(pr, axis=0).T))]; f = np.abs((s / R.mw + 1) % 2 - 1) * R.mw; rows = np.array([c + np.stack([r * np.sin(w), np.full_like(w, y), r * np.cos(w)], 1) for r, y in pr]); around = np.abs(w / TAU * 2 - 1) * R.mh * .98; P, U = [], []
    for i in range(len(pr) - 1):
        u0, u1 = R.uv(np.full(sides + 1, f[i]), around), R.uv(np.full(sides + 1, f[i + 1]), around)
        for j in range(sides): P += [[rows[i, j], rows[i, j + 1], rows[i + 1, j + 1]], [rows[i, j], rows[i + 1, j + 1], rows[i + 1, j]]]; U += [[u0[j], u0[j + 1], u1[j + 1]], [u0[j], u1[j + 1], u1[j]]]
    T.add(mat, P, U, smooth)

# ---- Walls ----
WALL_H = np.load(B + 'wall_h.npy'); PX = 512; ROWS = [reg('stone', f'wall{i}') for i in range(3)]
def relief(row, x, y):
    """How far the stones stand out, metres. x from 0 to 4 along the row, y from -0.15 to 0.65."""
    h = WALL_S[row]; return (map_coordinates(h, [np.clip((.65 - np.asarray(y)) * PX, 0, h.shape[0] - 1), np.asarray(x) * PX], order=1, mode='grid-wrap') - .78) * .085
WALL_S = [gaussian_filter(h, 5, mode=('nearest', 'wrap')) for h in WALL_H]
def tin(row, half, budget, y0=-.15, y1=.65, x0=0.0, x1=2.0):
    """Few triangles that follow the stones closely: starts with the outline and adds the point that is most wrong, again and again. Both ends always get the same points."""
    ys = np.linspace(y0, y1, 8); xs = np.linspace(x0, x1, 6)[1:-1]; pts = [(x, y) for x in (x0, x1) for y in ys] + [(x, y) for x in xs for y in (y0, y1)]; gx, gy = np.meshgrid(np.arange(x0 + .02, x1 - .01, .02), np.arange(y0 + .02, y1 - .01, .02)); g = np.stack([gx.ravel(), gy.ravel()], 1); hg = relief(row, g[:, 0] + half * 2, g[:, 1])
    while len(pts) < budget:
        p = np.array(pts); d = Delaunay(p); s = d.find_simplex(g); tr = d.transform[s]; b = np.einsum('ijk,ik->ij', tr[:, :2], g - tr[:, 2]); b = np.c_[b, 1 - b.sum(1)]; hp = relief(row, p[:, 0] + half * 2, p[:, 1]); err = np.abs((hp[d.simplices[s]] * b).sum(1) - hg); err[s < 0] = 0; taken = []
        for k in np.argsort(-err)[:400]:
            if len(taken) >= 8: break
            if all(np.hypot(*(g[k] - t)) > .12 for t in taken): taken.append(g[k])
        pts += [tuple(t) for t in taken]
    p = np.array(pts); F = Delaunay(p).simplices; a = p[F]; u, v = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]; ccw = u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0] > 0; F = np.where(ccw[:, None], F, F[:, ::-1]); return p, F, relief(row, p[:, 0] + half * 2, p[:, 1])
THICK = .185
def batter(y): return THICK + .018 * (.65 - y) / .8
def wallface(T, F, half_at, row, half, budget, width=2.0, x0=0.0):
    """Half a side of a wall, 2 m long, standing `THICK` in front of the middle plane of frame F."""
    p, f, h = tin(row, half, budget, x0=x0, x1=x0 + width); q = F.at(half_at + p[:, 0] - x0, p[:, 1], batter(p[:, 1]) + h); u = ROWS[row].uv(p[:, 0] + half * 2, p[:, 1] + .15); n = np.broadcast_to(unit(F.n + .02 * F.u), (len(f), 3, 3)); T.add('stone', q[f], u[f], 80, n)
    e = np.array(sorted({round(v, 4) for v in p[p[:, 1] < -.149][:, 0]})); hh = relief(row, e + half * 2, np.full(len(e), -.15)); a, b = F.at(half_at + e - x0, np.full(len(e), -.15), batter(-.15) + hh), F.at(half_at + e - x0, np.full(len(e), -.62), np.full(len(e), .215)); ua, ub = ROWS[row].uv(e + half * 2, np.full(len(e), .47)), ROWS[row].uv(e + half * 2, np.full(len(e), .0))
    P, U = [], []
    for i in range(len(e) - 1): P += [[b[i], b[i + 1], a[i + 1]], [b[i], a[i + 1], a[i]]]; U += [[ub[i], ub[i + 1], ua[i + 1]], [ub[i], ua[i + 1], ua[i]]]
    T.add('stone', P, U, 80, np.broadcast_to(F.n, (len(P), 3, 3)))
def slab(T, x0, x1, y0, y1, seed, depth=.48, mat='stone', key='coping', skew=0.0):
    """A coping stone: a worn block with rounded edges, lying across the wall."""
    r = np.random.default_rng(seed); R = reg(mat, key); d0, d1 = -depth / 2 + r.normal(0, .012), depth / 2 + r.normal(0, .012); b = .028 + r.uniform(0, .02); h = y1 - y0; sec = np.array([(d1 - .008, 0), (d1, h - b), (d1 - b * .45, h - b * .28), (d1 - b * 1.5, h), (0, h + r.uniform(0, .012)), (d0 + b * 1.5, h), (d0 + b * .45, h - b * .28), (d0, h - b), (d0 + .008, 0)])
    n = max(2, round((x1 - x0) / .23)); xs = np.r_[x0, x0 + .022, np.linspace(x0, x1, n + 1)[1:-1], x1 - .022, x1]; rows = []
    for i, x in enumerate(xs):
        inset = .020 if i in (0, len(xs) - 1) else 0; s = sec.copy(); mid = s.mean(0); s = mid + (s - mid) * (1 - inset / np.array([depth / 2, h / 2])); w = np.stack([np.full(len(s), x), y0 + s[:, 1], s[:, 0]], 1); w[:, 2] += skew * (x - (x0 + x1) / 2)
        k = np.stack([wobble(w + 7 * seed, seed + c, 5.5) for c in (1, 2, 3)], 1) * vec(.004, .010, .013) + np.stack([wobble(w, seed + 9, 14)] * 3, 1) * vec(.0, .004, .005); w += k; rows.append(w)
    rows = np.array(rows); run = np.r_[0, np.cumsum(np.hypot(*np.diff(sec, axis=0).T))]; ou = r.uniform(0, 4); half = 5; P, U = [], []
    # The back edge starts again from below, so that light and shade in the texture stay the right way up
    for i in range(len(xs) - 1):
        for j in range(len(sec) - 1):
            back = j >= half + 1; a = [rows[i, j], rows[i + 1, j], rows[i + 1, j + 1], rows[i, j + 1]]; vy = lambda q: (run[-1] - run[q]) if back else run[q]; vx = lambda q: ou + (-(xs[q]) + 1.7 if back else xs[q])
            u = [R.uv(vx(i), vy(j)), R.uv(vx(i + 1), vy(j)), R.uv(vx(i + 1), vy(j + 1)), R.uv(vx(i), vy(j + 1))]; P += [[a[0], a[1], a[2]], [a[0], a[2], a[3]]]; U += [[u[0], u[1], u[2]], [u[0], u[2], u[3]]]
    for i, turn in ((0, 1), (len(xs) - 1, -1)):
        c = rows[i]; uv = R.uv(ou + sec[:, 0], sec[:, 1])
        for j in range(1, len(sec) - 1): t = [0, j, j + 1][::turn]; P.append(c[t]); U.append(uv[t])
    T.add(mat, P, U, 42)
COPING = {}
def wall(name, front, back, seed, low, high):
    T = Thing(name, .05, .8, solid=((2, .42, .21), (0, .36, 0))); F, K = Frame((0, 0, 0), X, Y), Frame((0, 0, 0), -X, Y)
    for (row, half), at in zip(front, (-2, 0)): wallface(T, F, at, row, half, 92)
    for (row, half), at in zip(back, (-2, 0)): wallface(T, K, at, row, half, 74)
    r = np.random.default_rng(seed); x, tops = -2.0, []
    while x < 1.999:
        l = r.uniform(.34, .74); l = 2 - x if 2 - x - l < .3 else l; y1 = r.uniform(low, high); y0 = .585 + r.uniform(0, .02); slab(T, x + .006, x + l - .006, y0, y1, seed * 50 + len(tops), .47 + r.uniform(-.015, .03), skew=r.normal(0, .018)); tops.append((x, x + l, y1)); x += l
    panel(T, 'stone', Frame((-2, .612, .185), X, -Z), rect(0, 0, 4, .37), 'core', step=4)
    # The ends, closed just behind the outline of the stones: at a joint nothing of them may show
    ys = np.linspace(-.15, .60, 8); z = batter(ys) + relief(0, np.zeros(8), ys) - .010; ys, z = np.r_[-.62, ys], np.r_[.20, z]; R = reg('stone', 'core')
    for sx in (-1, 1):
        x = 1.985 * sx
        for i in range(8): q = np.array([(x, ys[i], z[i] * sx), (x, ys[i], -z[i] * sx), (x, ys[i + 1], -z[i + 1] * sx), (x, ys[i + 1], z[i + 1] * sx)]); u = R.uv(.5 - q[:, 2] * sx, q[:, 1] + .62 * (ys[i] < 0)); T.add('stone', [q[[0, 1, 2]], q[[0, 2, 3]]], [u[[0, 1, 2]], u[[0, 2, 3]]], 10)
    COPING[name] = tops; return T
def snowcap(name, tops, seed):
    """Snow that has settled on the coping: thickest in the middle, hanging over a little, the same at both ends."""
    T = Thing(name, .05, .6); xs = np.r_[-2, -1.94, np.linspace(-1.8, 1.8, 18), 1.94, 2]; n = len(xs); top = np.array([np.mean([t[2] for t in tops if t[0] - .12 < x < t[1] + .12]) for x in xs]); ends = smoothstep(0, .5, 2 - np.abs(xs)); top = .775 + (top - .775) * ends; r = np.random.default_rng(seed); k = np.stack([xs, np.zeros(n), np.zeros(n)], 1)
    t = .115 + ends * (.045 * wobble(k, seed, 1.3) + .018 * wobble(k, seed + 1, 4)); lf, lb = [.255 + ends * (.030 * wobble(k, seed + q, 1.7) + .014 * wobble(k, seed + q + 1, 6)) for q in (2, 5)]; rows = []
    for i in range(n):
        z = np.array([-lb[i] + .02, -lb[i], -lb[i] * .93, -lb[i] * .70, -lb[i] * .30, lf[i] * .30, lf[i] * .70, lf[i] * .93, lf[i], lf[i] - .02]); y = top[i] + np.array([-.050, -.012, t[i] * .42, t[i] * .80, t[i], t[i], t[i] * .80, t[i] * .42, -.012, -.050]); w = np.stack([np.full(10, xs[i]), y, z], 1); w[:, 1] += ends[i] * .010 * wobble(w, seed + 8, 7); rows.append(w)
    rows = np.array(rows); P = []
    for i in range(n - 1):
        for j in range(9): a = [rows[i, j + 1], rows[i + 1, j + 1], rows[i + 1, j], rows[i, j]]; P += [[a[0], a[1], a[2]], [a[0], a[2], a[3]]]
    P = np.array(P)[:, ::-1] if np.cross(P[8][1] - P[8][0], P[8][2] - P[8][0])[1] < 0 else np.array(P)
    for i, s in ((0, 1), (n - 1, -1)): c = rows[i]; P = np.concatenate([P, np.array([[c[0], c[j], c[j + 1]][::s] for j in range(1, 9)])])
    T.add('snow', P, np.zeros((len(P), 3, 2)), 75); return T
def wall_end():
    """A pier that closes a wall: 0.9 m, a little wider and higher than the wall."""
    T = Thing('wall_end', .05, .8, solid=((.45, .47, .26), (0, .42, 0))); global THICK; old = THICK
    for F, at, w, x0, row, thick in ((Frame((0, 0, 0), X, Y), -.45, .9, .55, 1, .225), (Frame((0, 0, 0), -X, Y), -.45, .9, .5, 2, .225), (Frame((0, 0, 0), -Z, Y), -.245, .49, .3, 0, .43), (Frame((0, 0, 0), Z, Y), -.245, .49, 1.2, 0, .43)): THICK = thick; wallface(T, F, at, row, 0, 60, w, x0)
    THICK = old; T.move(lambda P: np.where(P[..., 1:2] > .3, P * vec(1, 1.12, 1) - vec(0, .036, 0), P)); slab(T, -.50, .50, .665, .85, 901, .58); return T

# ---- Guard rail ----
W = np.array([(.450, .018), (.459, .031), (.490, .076), (.503, .082), (.547, .082), (.560, .076), (.592, .007), (.601, .002), (.609, .002), (.618, .007), (.650, .076), (.663, .082), (.707, .082), (.720, .076), (.751, .031), (.760, .018)]) - vec(0, .040)
def beam(name, seed, dent=0.0):
    T = Thing(name, 0, .5, solid=((2, .24, .09), (0, .60, 0))); run = np.r_[0, np.cumsum(np.hypot(*np.diff(W, axis=0).T))]; run = run / run[-1] * .5; f, bk = reg('metal', 'beam'), reg('metal', 'beam_back'); xs = np.r_[np.linspace(-2, 2, 11)] if not dent else np.array([-2, -1.4, -1, -.75, -.5, -.3, -.12, .1, .3, .55, 1, 1.5, 2]); r = np.random.default_rng(seed)
    def rowat(x, out=0.0):
        e = smoothstep(0, .5, 2 - abs(x)); y, z = W[:, 0].copy(), W[:, 1].copy() + out; k = np.stack([np.full(16, x), y, np.zeros(16)], 1); z += e * (.0045 * wobble(k * vec(1, 3, 1), seed, 1.6)); y += e * .003 * wobble(k, seed + 1, 1.1)
        if dent: g = math.exp(-((x + .05) / .34) ** 2); z -= g * dent * (.45 + .75 * smoothstep(.60, .72, y)) + g * .35 * np.maximum(W[:, 1], 0) * smoothstep(.62, .68, y); y += g * dent * .22 * (.605 - y) / .15
        return np.stack([np.full(16, x), y, z], 1)
    def sheet(xs, out, back):
        rows = np.array([rowat(x, out) for x in xs]); R = bk if back else f; P, U = [], []
        for i in range(len(xs) - 1):
            for j in range(15):
                a, u = [rows[i, j], rows[i + 1, j], rows[i + 1, j + 1], rows[i, j + 1]], [R.uv((-x if back else x) + 2, v) for x, v in ((xs[i], run[j]), (xs[i + 1], run[j]), (xs[i + 1], run[j + 1]), (xs[i], run[j + 1]))]; t = [[0, 1, 2], [0, 2, 3]]
                for q in t: q = q[::-1] if back else q; P.append([a[k] for k in q]); U.append([u[k] for k in q])
        T.add('metal', P, U, 62)
    sheet(xs, .0, False); sheet(xs, -.004, True)
    # Where two beams lie on each other: the edge of the upper one, and eight bolts
    e = [1.70, 2.0]; sheet(e, .004, False); a, b = rowat(1.70, .004), rowat(1.70, .0); P = [[b[j], a[j], a[j + 1]] for j in range(15)] + [[b[j], a[j + 1], b[j + 1]] for j in range(15)]; T.add('metal', np.array(P)[:, ::-1] if False else P, np.broadcast_to(reg('metal', 'steel').uv(.4, .1), (30, 3, 2)))
    for x in (1.77, 1.93):
        for j in (2, 5, 10, 13): c = (rowat(x, .004)[j] + rowat(x, .004)[j + 1]) / 2 if j in (5, 13) else rowat(x, .004)[j] * .55 + rowat(x, .004)[j - 1] * .45; q = rowat(x, .004); d = unit(np.cross(X, q[j + (1 if j in (5, 13) else 0)] - q[j - (0 if j in (5, 13) else 1)])); bolt(T, c, d if d[2] > 0 else -d)
    for x in (-1, 1): bolt(T, rowat(x)[7] * .5 + rowat(x)[8] * .5, Z, .017)
    return T
def bolt(T, c, d, r=.013, mat='metal'):
    """A domed bolt head."""
    a = unit(np.cross(d, X if abs(d[0]) < .7 else Y)); b = np.cross(d, a); w = np.arange(6) / 6 * TAU; R = reg(mat, 'bolt'); ring = c + r * (np.cos(w)[:, None] * a + np.sin(w)[:, None] * b); up = c + d * r * .45 + r * .62 * (np.cos(w)[:, None] * a + np.sin(w)[:, None] * b); m = c + d * r * .62; P, U = [], []; at = lambda k, q: R.uv(.025 + q * math.cos(w[k % 6]), .025 + q * math.sin(w[k % 6]))
    for k in range(6): n = (k + 1) % 6; P += [[ring[k], ring[n], up[n]], [ring[k], up[n], up[k]], [up[k], up[n], m]]; U += [[at(k, .014), at(n, .014), at(n, .008)], [at(k, .014), at(n, .008), at(k, .008)], [at(k, .008), at(n, .008), R.uv(.025, .025)]]
    P = np.array(P); T.add(mat, P if np.cross(P[0][1] - P[0][0], P[0][2] - P[0][0]) @ d >= -1e-9 else P[:, ::-1], U, 60)
def rail_post():
    """A C-shaped post behind the beam, a spacer between them and a reflector on top."""
    T = Thing('rail_post', 0, .5, solid=((.05, .55, .05), (0, .35, -.11))); F = Frame((0, 0, 0), X, Y); w, z0, z1, t = .030, -.165, -.065, .005; y0, y1 = -.45, .735
    box(T, 'metal', F, (-w, w), (y0, y1), (z1 - t, z1), 'zinc', 'fkltr'); box(T, 'metal', F, (-w, w), (y0, y1), (z0, z0 + t), 'zinc', 'fkltr'); box(T, 'metal', F, (-w, -w + t), (y0, y1), (z0 + t, z1 - t), 'zinc', 'lrt')
    box(T, 'metal', F, (-.045, .045), (.545, .665), (-.066, -.043), 'steel', 'ltrb'); bolt(T, vec(0, .645, -.165), -Z, .014)
    # Reflector: a small folded plate that stands on the beam
    a = Frame((0, 0, 0), unit(vec(1, 0, .0)), Y); box(T, 'metal', a, (-.045, .045), (.755, .845), (-.034, -.031), 'steel', 'fkltr'); face(T, 'metal', a.shift(0, 0, -.0300), -.036, .765, .036, .838, 'white'); face(T, 'metal', Frame((.036, 0, -.0355), -X, Y), 0, .765, .072, .838, 'white'); return T

# ---- Rock ----
def scan(name, crop=None, scale=1.0, turn=0.0, tilt=0.0):
    """Loads a scan as triangles in game axes: front to +z, standing on y = 0 with its middle at x = z = 0."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'.cache/src/model/{name}/{name}.gltf'); obs = [o for o in bpy.data.objects if o not in before]; o = next(o for o in obs if o.type == 'MESH'); m = o.data; m.transform(o.matrix_world); m.calc_loop_triangles(); V = np.empty(len(m.vertices) * 3, 'f'); m.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(float); F = np.empty(len(m.loop_triangles) * 3, 'i'); m.loop_triangles.foreach_get('vertices', F); F = F.reshape(-1, 3)
    for q in obs: bpy.data.objects.remove(q)
    V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1); c, s = math.cos(turn), math.sin(turn); V = V @ np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]).T
    if crop: (x0, x1), (y0, y1) = crop; w = .28 * np.stack([wobble(V, 71, .9), wobble(V, 72, .9)], 1); x, y = V[:, 0] + w[:, 0], V[:, 1] + w[:, 1]; ok = (x > x0) & (x < x1) & (y > y0) & (y < y1); F = F[ok[F].all(1)]
    return V * scale, F
def build(V, F, name='q'):
    k = np.unique(F); r = np.full(len(V), -1); r[k] = np.arange(len(k)); me = bpy.data.meshes.new(name); me.from_pydata(V[k].tolist(), [], r[F].tolist()); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def reduce(V, F, target, relax=0):
    """Fewer triangles by Blender's edge collapse. Loose crumbs of the scan are dropped first."""
    import bmesh
    o = build(V, F); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); seen, best = set(), []
    for f in bm.faces:
        if f in seen: continue
        st, isl = [f], []; seen.add(f)
        while st:
            g = st.pop(); isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h not in seen: seen.add(h); st.append(h)
        if len(isl) > len(best): best = isl
    keep = set(best); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES');
    for _ in range(relax): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data); bm.free(); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / max(1, len(o.data.polygons))); m.use_collapse_triangulate = True; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.array([q.co[:] for q in e.vertices]); f = np.array([q.vertices[:] for q in e.polygons]); bpy.data.objects.remove(o); return v, f
def rim(V, F, sink):
    """The open edges of a scan, the points on them, and which of those belong to its foot."""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); s = {tuple(x) for x in e.tolist()}; edge = [(a, b) for a, b in s if (b, a) not in s]; ids = sorted({a for q in edge for a in q}); return edge, ids, np.array([q[1] - V[np.abs(V[:, 0] - q[0]) < .45, 1].min() < sink for q in V[ids]])
def close(V, F, sink):
    """Carries the open edge of a scan backwards into the hill, and its lower part straight down, so that it looks solid from every side one can see."""
    edge, ids, low = rim(V, F, sink); r = {a: len(V) + i for i, a in enumerate(ids)}; o = V[ids]; c = o * vec(.86, .88, 1); c[:, 2] = np.minimum(o[:, 2] - .8, -LEAN * c[:, 1] - 2.6) + .22 * wobble(c, 5, 1.1); c[low] = o[low] * vec(1, 0, 1) + vec(0, -.9, -.15); F2 = [q for a, b in edge for q in ((b, a, r[a]), (b, r[a], r[b]))]; return np.concatenate([V, c]), np.concatenate([F, np.array(F2)])
def rocky(T, V, F, smooth=46):
    """Lays the rock texture on from the direction each part faces: eight sides and the top."""
    P = V[F]; n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); w = np.arange(8) / 8 * TAU; D = np.concatenate([np.stack([np.sin(w), np.zeros(8), np.cos(w)], 1), [[0, 1.25, 0], [0, -1.6, 0]]]); D = D / np.array([1] * 8 + [1.25, 1.6])[:, None]; score = n @ D.T; score[:, 8] -= .25; score[:, 9] -= .3
    key = {}; [key.setdefault(tuple(sorted(q)), []).append(i) for i, f in enumerate(F.tolist()) for q in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))]; pair = np.array([v[:2] for v in key.values() if len(v) > 1])
    for _ in range(6): sm = score.copy(); np.add.at(sm, pair[:, 0], score[pair[:, 1]] * .8); np.add.at(sm, pair[:, 1], score[pair[:, 0]] * .8); score = sm / np.maximum(np.abs(sm).max(1, keepdims=True), 1e-9)
    c = score.argmax(1); R = reg('rock', 'all'); U = np.empty((len(F), 3, 2)); off = rng.uniform(0, 5.6, 2)
    for k in range(10): i = c == k; r = np.array([math.cos(w[k]), 0, -math.sin(w[k])]) if k < 8 else X; q = P[i]; U[i] = R.uv(q @ r + off[0], (q[..., 1] if k < 8 else -q[..., 2] * (1 if k == 8 else -1)) + off[1])
    T.add('rock', P, U, smooth)
LEAN = .10
def cliff(name, src, target, sink=.5, relax=1, **k):
    """A piece of a scanned rock face. Its general slant is taken out and replaced by the lean of a steep cut (0.10 m per metre), so that
    z = -0.10 y is the middle of its surface and the hill can be let into it. What stands out furthest is pressed back, for it must not reach the road."""
    V, F = scan(src, **k); V, F = reduce(V, F, target, relax); lo, hi = V.min(0), V.max(0); V -= vec((lo[0] + hi[0]) / 2, lo[1], 0); H = hi[1] - lo[1]; mid = (V[:, 1] > .08 * H) & (V[:, 1] < .92 * H); b, a = np.polyfit(V[mid, 1], V[mid, 2], 1); r = V[:, 2] - a - b * V[:, 1]; r = np.where(r > .35, .35 + (r - .35) * .35, np.where(r < -.4, -.4 + (r + .4) * .4, r)); z = r - LEAN * V[:, 1]; lim = .03 + .5 * np.maximum(0, V[:, 1] - 2.8); V[:, 2] = np.where(z > lim, lim + .15 * (1 - np.exp((lim - z) / .15)), z)
    # Towards its sides and its head it bends back into the hill, or it would look sawn off
    _, ids, low = rim(V, F, sink); e = V[np.array(ids)[~low]][:, :2]; d = np.sqrt(((V[:, None, :2] - e[None]) ** 2).sum(-1)).min(1); V[:, 2] -= 1.2 * np.maximum(0, 1 - d / .85) ** 2
    V, F = close(V, F, sink); T = Thing(name, .9, 1.6); rocky(T, V, F); hi = V.max(0); T.solid = (((hi[0] - V[:, 0].min()) * .42, hi[1] * .42, .9), (0, hi[1] * .42, -.75)); return T
def boulder(name, src, size, target):
    V, F = scan(src); V, F = reduce(V, F, target, 1); lo, hi = V.min(0), V.max(0); k = size / (hi - lo).max(); V = (V - vec((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2)) * k; V[:, 1] -= .12 * size; T = Thing(name, 0, .8); rocky(T, V, F, 38); h = (hi - lo) / 2 * k; T.solid = ((h[0] * .85, h[1] * .85, h[2] * .85), (0, h[1] * .8, 0)); return T
def clod(name, size, seed, target):
    """A lump of ploughed snow: a ball with flat breaks."""
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1); V = np.array([v.co[:] for v in bm.verts]); F = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free(); r = np.random.default_rng(seed); V = V * (1 + .20 * wobble(V, seed, 1.4) + .09 * wobble(V, seed + 1, 5))[:, None]
    for _ in range(7): d = unit(r.normal(size=3)); h = r.uniform(.58, .90); over = np.maximum(V @ d - h, 0); V -= over[:, None] * d * .80
    V = V * vec(1, .74, .86) * size / 2; V[:, 1] -= V[:, 1].min() + size * .10; V, F = reduce(V, F, target); T = Thing(name, 0, .3); T.add('snow', V[F], np.zeros((len(F), 3, 2)), 62); return T

# ---- Houses: built with the ridge along x, eaves to +z (s) and -z (n), gables to +x (e) and -x (w) ----
class House:
    def __init__(s, name, along, across, eave, ridge, ground=.25):
        s.T = Thing(name, ground, 2.6); s.a, s.c, s.eave, s.ridge = along, across, eave, ridge; s.holes = dict(s=[], n=[], e=[], w=[]); a, c = along, across; s.pitch = math.atan2(ridge - eave, c)
        s.F = dict(s=Frame((-a, 0, c), X, Y), n=Frame((a, 0, -c), -X, Y), e=Frame((a, 0, c), -Z, Y), w=Frame((-a, 0, -c), Z, Y)); s.W = dict(s=2 * a, n=2 * a, e=2 * c, w=2 * c)
    def walls(s, layers, sides='snew', foot=-2.0):
        """layers: (from, to, texture, how far it stands out). To = None: up to the roof."""
        for k in sides:
            w = s.W[k]; top = s.ridge if k in 'ew' else s.eave
            for i, (y0, y1, key, out) in enumerate(layers):
                # Where one layer stands out from the next there is a ledge, or one could look into the wall
                for y, other, up in ((y1, layers[i + 1][3] if i + 1 < len(layers) else out, True), (y0, layers[i - 1][3] if i else out, False)):
                    if out - other < .01 or y is None: continue
                    x = -out
                    for a, b in [*sorted((h[0], h[2]) for h in s.holes[k] if h[1] < y < h[3]), (w + out, 0)]:
                        if a > x: F = Frame(s.F[k].at(x, y, out if up else other - .01), s.F[k].r, -s.F[k].n if up else s.F[k].n); panel(s.T, 'plaster', F, rect(0, 0, a - x, out - other + .01), key, step=3)
                        x = b
                y1 = top if y1 is None else min(y1, top); y0 = max(y0, foot)
                if y1 <= y0: continue
                o = rect(-out, y0, w + out, y1)
                if k in 'ew': o = cut(cut(o, (w + 1e-6, s.eave), (w / 2, s.ridge)), (w / 2, s.ridge), (0, s.eave))
                if len(o) < 3: continue
                F = s.F[k].shift(0, 0, out); low = key in ('plaster_low', 'ochre'); panel(s.T, 'plaster', F, o, key, s.holes[k], (rng.uniform(0, 4), -y0) if low or key == 'plaster' else (rng.uniform(0, 4), 0 if key in ('boards', 'logs') else rng.uniform(0, 2)), 1.7)
    def pane(s):
        """Every window has a number: the whole part of its u, so that the game can light them one by one."""
        s.panes = getattr(s, 'panes', 0) + 1; return s.panes - 1
    def hole(s, k, cx, cy, w, h): s.holes[k].append((cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2))
    def window(s, k, cx, cy, w=.86, h=1.12, shut=None, bars=(1, 1), sill='cut', head='beam', deep=.17, wall='plaster', out=0.0, frame='frame', closed=False):
        T, F = s.T, s.F[k].shift(0, 0, out); s.hole(k, cx, cy, w, h); x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
        s.reveal(F, x0, x1, y0, y1, deep, wall); f = .055
        if closed: box(T, 'plaster', F, (x0, cx - .004), (y0, y1), (-.09, -.05), shut, 'f'); box(T, 'plaster', F, (cx + .004, x1), (y0, y1), (-.09, -.05), shut, 'f')
        else:
            p = F.at(np.array([x0, x1, x1, x0]), np.array([y0, y0, y1, y1]), np.full(4, -deep)); u = np.array([[.01, 1], [.99, 1], [.99, 0], [.01, 0]]) + [s.pane(), 0]; T.add('window', [p[[0, 1, 2]], p[[0, 2, 3]]], [u[[0, 1, 2]], u[[0, 2, 3]]])
            for a, b, c, d, q in ((x0, x0 + f, y0, y1, 'fr'), (x1 - f, x1, y0, y1, 'fl'), (x0 + f, x1 - f, y1 - f, y1, 'fb'), (x0 + f, x1 - f, y0, y0 + f, 'ft')): box(T, 'plaster', F, (a, b), (c, d), (-deep, -deep + .055), frame, q)
            for i in range(1, bars[0] + 1): x = x0 + w * i / (bars[0] + 1); box(T, 'plaster', F, (x - .028, x + .028), (y0 + f, y1 - f), (-deep, -deep + .045), frame, 'f')
            for i in range(1, bars[1] + 1): y = y0 + h * i / (bars[1] + 1); box(T, 'plaster', F, (x0 + f, x1 - f), (y - .014, y + .014), (-deep, -deep + .030), frame, 'f')
        if sill: box(T, 'plaster', F, (x0 - .09, x1 + .09), (y0 - .07, y0), (-.02, .075), sill, 'ftlr')
        if head: box(T, 'plaster', F, (x0 - .14, x1 + .14), (y1, y1 + .15), (-.02, .022), head, 'flrb')
        if shut and not closed:
            sw = w / 2
            for a, d in ((x0 - sw - .035, -1), (x1 + .035, 1)):
                box(T, 'plaster', F, (a, a + sw), (y0 + .01, y1 - .01), (.022, .055), shut, 'flr')
                for y in (y0 + h * .17, y1 - h * .17): box(T, 'plaster', F, (a + .02, a + sw - .02), (y - .045, y + .045), (.055, .076), shut, 'fb')
    def reveal(s, F, x0, x1, y0, y1, deep, wall):
        T = s.T
        for G, a, b in ((Frame(F.at(x0, y0), -F.n, F.u), deep, y1 - y0), (Frame(F.at(x1, y0, -deep), F.n, F.u), deep, y1 - y0), (Frame(F.at(x0, y1, -deep), F.r, F.n), x1 - x0, deep), (Frame(F.at(x0, y0), F.r, -F.n), x1 - x0, deep)): panel(T, 'plaster', G, rect(0, 0, a, b), wall, step=3)
    def door(s, k, cx, y0, w=1.0, h=2.05, step=1, wall='plaster', head='beam', deep=.14, leaf='door', out=0.0, lamp=False):
        T, F = s.T, s.F[k].shift(0, 0, out); s.hole(k, cx, y0 + h / 2, w, h); x0, x1, y1 = cx - w / 2, cx + w / 2, y0 + h; s.reveal(F, x0, x1, y0, y1, deep, wall)
        for a, b, c, d, q in ((x0, x0 + .08, y0, y1, 'fr'), (x1 - .08, x1, y0, y1, 'fl'), (x0 + .08, x1 - .08, y1 - .08, y1, 'fb')): box(T, 'plaster', F, (a, b), (c, d), (-deep, -deep + .08), 'beam', q)
        if leaf == 'door': face(T, 'plaster', F.shift(0, 0, -deep + .02), x0 + .08, y0, x1 - .08, y1 - .08, 'door'); box(T, 'plaster', F, (x1 - .19, x1 - .16), (y0 + 1.0, y0 + 1.02), (-deep + .02, -deep + .07), 'iron', 'ftblr')
        else:
            panel(T, 'plaster', F.shift(0, 0, -deep + .02), rect(x0 + .08, y0, x1 - .08, y1 - .08), 'boards', step=2)
            for a, b in ((x0 + .1, cx - .02), (cx + .02, x1 - .1)):
                for y in (y0 + .35, y1 - .5): box(T, 'plaster', F, (a, b), (y - .07, y + .07), (-deep + .02, -deep + .055), 'beam', 'ftblr')
        if head: box(T, 'plaster', F, (x0 - .2, x1 + .2), (y1, y1 + .2), (-.02, .03), head, 'ftlrb')
        for i in range(step): box(T, 'plaster', F, (x0 - .25, x1 + .25), (y0 - .18 * (i + 1) - (1.7 if i == step - 1 else 0), y0 - .18 * i), (-.02, .32 * (i + 1)), 'cut', 'ftlr')
        if lamp: s.lantern(F, x1 + .42, y1 - .10)
    def lantern(s, F, x, y):
        """A small lamp beside the door."""
        T = s.T; box(T, 'plaster', F, (x - .035, x + .035), (y - .09, y + .09), (0, .02), 'iron', 'fltrb'); box(T, 'plaster', F, (x - .012, x + .012), (y + .05, y + .075), (.02, .15), 'iron', 'ltrb'); box(T, 'plaster', F, (x - .085, x + .085), (y + .03, y + .05), (.065, .235), 'iron', 'fltrb'); c = .06
        for d in 'flrkb': box_lamp(T, F, (x - c, x + c), (y - .17, y + .03), (.15 - c, .15 + c), d)
        box(T, 'plaster', F, (x - .07, x + .07), (y - .19, y - .17), (.08, .22), 'iron', 'fltrb')
    def roof(s, over=.75, gable=.8, snow=.30, seed=1, slid=None, thick=.13, purlins=True, rafters=1.2, gutter=True, icicles=16):
        """Two slopes with rafters and purlins showing, shingles, and the snow of a winter on them."""
        T, p = s.T, s.pitch; cs, sn = math.cos(p), math.sin(p); a = s.a + gable; L = s.c / cs + over; top = s.ridge + .10
        for sg in (1, -1):
            r = X * sg; u = vec(0, sn, -cs * sg); F = Frame(vec(-a * sg, top + thick * cs - 0, 0) - u * L + vec(0, 0, 0), r, u); panel(T, 'roof', F, rect(0, 0, 2 * a, min(L, 3.45 if slid else .85)), 'roof', off=(0, 0), step=2.4)
            U = Frame(F.at(2 * a, 0, -thick), -r, u); panel(T, 'plaster', U, rect(0, 0, 2 * a, L), 'boards', step=2.2); box(T, 'plaster', F, (0, 2 * a), (-.012, .0), (-thick, -.0), 'beam', 'b')
            for end in (0, 2 * a): box(T, 'plaster', F, (end - .02, end + .02), (-.02, L + .02), (-thick - .10, .012), 'beam', 'lrtb')
            if rafters:
                n = int(2 * s.a / rafters)
                for i in range(n + 1): x = gable + 2 * s.a * i / n; box(T, 'plaster', F, (x - .05, x + .05), (.05, over + .1), (-thick - .14, -thick), 'beam', 'lrk')
            if gutter: y, z = F.at(0, -.06, -thick + .02)[1:]; tube(T, 'plaster', [(-a, y, z), (0, y - .02, z), (a, y - .01, z)], .055, 'zinc', 5, caps=(True, True)); s.pipe(sg, y, z)
        if purlins:
            for sg in (1, -1):
                for q in (0, 1, -1) if s.c > 3 else (0,): z = q * s.c * .62; y = s.ridge - abs(q) * .62 * (s.ridge - s.eave) - .10; F = Frame((sg * s.a, y, z), -Z * sg, Y); box(T, 'plaster', F, (-.09, .09), (-.22, .02), (0, gable + .10), 'beam', 'flrb')
        if snow: s.snow(a, L, top + thick * cs - .02, snow, seed, slid, icicles, over)
    def pipe(s, sg, y, z):
        x = s.a * (.97 if sg > 0 else -.97); w = s.c * sg + .07 * sg; tube(s.T, 'plaster', [(x, y - .04, z), (x, y - .30, z - (z - w) * .5), (x, y - .62, w), (x, .2, w)], .038, 'zinc', 5, caps=(False, False))
    def snow(s, a, L, top, thick, seed, slid, icicles, over):
        p = s.pitch; cs, sn = math.cos(p), math.sin(p); r = np.random.default_rng(seed); da = np.r_[0, .035, .11, .26]; xs = np.r_[da - a - .06, np.linspace(-a + .85, a - .85, max(4, round(2 * a / 1.35))), a + .06 - da[::-1]]; frac = np.linspace(1, 0, 5)[1:-1]; rows = []
        line = lambda x, sg: L + .10 + .10 * wobble(np.stack([x, 0 * x, 0 * x], -1), seed + (3 if sg > 0 else 4), 1.3) - (slid(x, sg) if slid else 0)
        for x in xs:
            e = min(a + .06 - x, x + a + .06); fa = math.sqrt(max(0, 1 - (1 - min(1, e / .26)) ** 2)); row = []
            for sg in (-1, 1):
                Q = float(line(np.array(x), sg)); d = np.r_[0, .03, .10, .24]; qs = np.r_[Q - d, (Q - .24) * frac]; fq = np.r_[np.sqrt(np.maximum(0, 1 - (1 - np.minimum(1, d / .24)) ** 2)), np.ones(len(frac))]; part = []
                for q, f in zip(qs, fq): t = thick * (1 + .22 * wobble(vec(x, 0, sg * q), seed, .8)) * min(f, fa) + .004; lean = .05 * smoothstep(.3, 0, Q - q); part.append((x, top - math.hypot(q, .25) * sn + .25 * sn + t * cs - lean, sg * (q * cs + t * sn * .8)))
                row += part if sg < 0 else [(x, top + thick * min(1, fa) * (1 + .2 * wobble(vec(x, 0, 0), seed, .8)) * .97 + .004, 0)] + part[::-1]
            rows.append(row)
        rows = np.array(rows); P = []
        for i in range(len(rows) - 1):
            for j in range(rows.shape[1] - 1): c = [rows[i, j], rows[i, j + 1], rows[i + 1, j + 1], rows[i + 1, j]]; P += [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]
        s.T.add('snow', P, np.zeros((len(P), 3, 2)), 80)
        for sg in (1, -1):
            for c in range(3 if icicles else 0):
                x0 = r.uniform(-a + .5, a - .5)
                for _ in range(icicles // 6 + 1):
                    x = np.clip(x0 + r.normal(0, .35), -a, a); q = L + .02; l = r.gamma(2.2, .13); w = .012 + .022 * min(1, l); y, z = top - .16 * cs - q * sn, sg * (q * cs); k = np.arange(4) / 4 * TAU; b = np.stack([x + w * np.cos(k), np.full(4, y), z + w * np.sin(k)], 1); tip = vec(x, y - l, z); s.T.add('snow', [[b[(i + 1) % 4], b[i], tip] for i in range(4)], np.zeros((4, 3, 2)), 80)
    def chimney(s, x, z, w=.62, d=.52, up=1.0, key='plaster', snow=.16):
        T = s.T; y = s.ridge + .15 - abs(z) * math.tan(s.pitch); y1 = max(y + up, s.ridge + .75); F = Frame((x, 0, z + d / 2), X, Y); box(T, 'plaster', F, (-w / 2, w / 2), (y - .7, y1), (-d, 0), key, 'fklr'); box(T, 'plaster', F, (-w / 2 - .05, w / 2 + .05), (y1, y1 + .07), (-d - .05, .05), 'cut', 'fklrtb')
        for a in (-1, 1): box(T, 'plaster', F, (a * w * .38 - .06, a * w * .38 + .06), (y1 + .07, y1 + .27), (-d, 0), key, 'fklr')
        box(T, 'plaster', F, (-w / 2 - .09, w / 2 + .09), (y1 + .27, y1 + .34), (-d - .09, .09), 'cut', 'fklrtb'); mound(T, x, y1 + .34, z, w / 2 + .09, d / 2 + .09, snow)
    def balcony(s, k, x0, x1, y, deep=1.05, post=None, wall_out=0.0):
        T, F = s.T, s.F[k].shift(0, 0, wall_out); box(T, 'plaster', F, (x0, x1), (y - .06, y), (0, deep), 'boards', 'tb'); box(T, 'plaster', F, (x0, x1), (y - .16, y + .02), (deep - .06, deep), 'beam', 'fkltrb'); n = max(2, round((x1 - x0) / 1.6))
        for i in range(n + 1): x = x0 + .08 + (x1 - x0 - .16) * i / n; box(T, 'plaster', F, (x - .07, x + .07), (y - .24, y - .06), (0, deep - .05), 'beam', 'lrbf')
        for a, b, G in ((0, x1 - x0, F.shift(x0, 0, deep)), (0, deep, Frame(F.at(x0, 0, 0), F.n, F.u)), (0, deep, Frame(F.at(x1, 0, deep), -F.n, F.u))):
            box(T, 'plaster', G, (a, b), (y + .92, y + 1.0), (-.08, .02), 'beam', 'fktb'); box(T, 'plaster', G, (a, b), (y + .12, y + .19), (-.05, -.01), 'beam', 'fkt'); m = max(2, round((b - a) / .20))
            for i in range(m): x = a + (b - a) * (i + .5) / m; box(T, 'plaster', G, (x - .060, x + .060), (y + .10, y + .93), (-.01, .012), 'boards', 'fk')
        for x in (x0 + .06, x1 - .06): box(T, 'plaster', F, (x - .06, x + .06), (y, post or y + 1.02), (deep - .12, deep), 'beam', 'fklr')
    def beams(s, y, h=.2, out=.05, sides='snew'):
        for k in sides: box(s.T, 'plaster', s.F[k], (-out, s.W[k] + out), (y - h / 2, y + h / 2), (0, out), 'beam', 'ftb')
    def corners(s, y0, y1, sides='sn', key='cut', size=(.42, .26, .30)):
        """Dressed stones up the corners, long and short in turn."""
        for k in sides:
            F = s.F[k]; y, i = y0, 0
            while y < y1 - .1:
                h = min(size[2], y1 - y); l = size[i % 2]
                for left in (True, False): x = (-.02, l) if left else (s.W[k] - l, s.W[k] + .02); box(s.T, 'plaster', F, x, (y + .006, y + h - .006), (-size[(i + 1) % 2], .02), key, 'f' + ('l' if left else 'r'))
                y += h; i += 1
    def done(s, front, solid=None):
        """`front`: the side that looks at the road."""
        if front == 'e': s.T.yaw(-math.pi / 2); hx, hz = s.c, s.a
        else: hx, hz = s.a, s.c
        s.T.solid = solid or ((hx, s.ridge / 2, hz), (0, s.ridge / 2, 0)); return s.T
def box_lamp(T, F, x, y, z, side):
    (x0, x1), (y0, y1), (z0, z1) = x, y, z; G, w, h = dict(f=(F.shift(x0, y0, z1), x1 - x0, y1 - y0), k=(Frame(F.at(x1, y0, z0), -F.r, F.u), x1 - x0, y1 - y0), l=(Frame(F.at(x0, y0, z0), F.n, F.u), z1 - z0, y1 - y0), r=(Frame(F.at(x1, y0, z1), -F.n, F.u), z1 - z0, y1 - y0), b=(Frame(F.at(x0, y0, z0), F.r, F.n), x1 - x0, z1 - z0))[side]; p = G.at(np.array([0, w, w, 0]), np.array([0, 0, h, h])); T.add('lamp_glass', [p[[0, 1, 2]], p[[0, 2, 3]]], np.zeros((2, 3, 2)))
def mound(T, x, y, z, a, b, h, seed=0, n=8):
    """A cushion of snow on something flat."""
    w = np.arange(n) / n * TAU + TAU / n / 2; sq = np.stack([np.cos(w), np.sin(w)], 1); sq = sq / np.abs(sq).max(1, keepdims=True) ** .75; rings = [np.stack([x + sq[:, 0] * a * k, np.full(n, y + h * q), z + sq[:, 1] * b * k], 1) for k, q in ((1.0, 0), (1.04, .35), (.86, .78), (.45, 1.0))]; P = []
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(n): j = (i + 1) % n; P += [[r0[j], r0[i], r1[i]], [r0[j], r1[i], r1[j]]]
    c = vec(x, y + h * 1.03, z); P += [[rings[-1][(i + 1) % n], rings[-1][i], c] for i in range(n)]; T.add('snow', P, np.zeros((len(P), 3, 2)), 80)

def houses():
    G, R_, BL = 'shutter_green', 'shutter_red', 'shutter_blue'
    # a: chalet, gable to the road. Stone below, larch above, a balcony under the roof
    h = House('house_a', 3.6, 4.2, 5.0, 8.1)
    for x in (1.45, 6.95): h.window('e', x, 1.75, .80, .95, R_)
    h.door('e', 4.2, .42, 1.02, 2.0, lamp=True)
    for x in (1.7, 6.7): h.window('e', x, 4.05, .86, 1.10, R_, wall='logs', out=.06, sill=None, head=None)
    h.door('e', 4.2, 3.08, .92, 1.95, 0, 'logs', None, .16, out=.06); h.window('e', 4.2, 6.25, .72, .80, None, wall='logs', out=.06, sill=None, head=None)
    for k in 'sn':
        for x, y, sh in ((1.6, 1.8, None), (5.3, 1.8, None), (1.6, 4.0, R_), (5.3, 4.0, R_)): h.window(k, x, y, .74, .92 if y > 3 else .70, sh, wall='logs' if y > 3 else 'plaster', out=.06 if y > 3 else 0, sill=None if y > 3 else 'cut', head=None if y > 3 else 'beam')
    h.walls([(-2, .75, 'rubble', .05), (.75, 2.85, 'plaster_low', 0), (2.85, None, 'logs', .06)]); h.beams(2.85, .22, .10); h.balcony('e', .55, 7.85, 2.98, 1.05, 5.4, .06); h.roof(.85, 1.25, .32, 11); h.chimney(-1.2, 1.3, up=1.1); h.done('e')
    # b: plastered house with its long side to the road, two floors of green shutters
    h = House('house_b', 4.8, 4.0, 5.55, 8.3)
    for x in (1.55, 3.55, 7.95): h.window('s', x, 1.95, .90, 1.20, G)
    h.door('s', 5.75, .42, 1.05, 2.1, lamp=True)
    for x in (1.55, 3.55, 5.75, 7.95): h.window('s', x, 4.42, .90, 1.20, G)
    for k in 'ew':
        for x, y in ((2.2, 1.95), (5.8, 1.95), (2.2, 4.42), (5.8, 4.42), (4.0, 6.45)): h.window(k, x, y, .84 if y < 6 else .6, 1.12 if y < 6 else .7, G if y < 6 else None)
    for x in (2.4, 7.2): h.window('n', x, 4.42, .8, 1.0, G)
    h.walls([(-2, .7, 'rubble', .05), (.7, 2.95, 'plaster_low', 0), (2.95, None, 'plaster', 0)]); h.corners(.7, 5.45); h.roof(.7, .65, .34, 23, lambda x, sg: 1.7 * smoothstep(.4, 2.9, x) * smoothstep(5.9, 3.6, x) if sg > 0 else 0); h.chimney(-2.9, .4, up=1.0); h.chimney(3.3, -.5, .5, .5, .9); h.done('s')
    # c: small old house of rubble, gable to the road, outside stairs left out; blue shutters
    h = House('house_c', 3.4, 3.8, 4.35, 7.15)
    for x in (1.7, 5.9): h.window('e', x, 1.72, .74, .92, BL, wall='rubble')
    h.door('e', 3.8, .38, .98, 1.98, wall='rubble', head='cut')
    for x in (2.2, 5.4): h.window('e', x, 3.85, .74, .95, BL, wall='rubble')
    h.window('e', 3.8, 5.75, .5, .55, None, (1, 0), wall='rubble')
    for k in 'sn':
        for x, y in ((1.7, 1.75), (4.9, 1.75), (3.3, 3.55)): h.window(k, x, y, .66, .80, BL if y < 3 else None, wall='rubble')
    h.walls([(-2, None, 'rubble', 0)]); h.corners(.2, 4.2, 'ew'); h.roof(.6, .55, .30, 37, icicles=22); h.chimney(.6, -1.0, key='rubble'); h.done('e')
    # d: the largest: inn or farm, long side to the road, ochre, an arch-less cart door, a long balcony
    h = House('house_d', 5.4, 4.2, 5.4, 8.35); h.door('s', 2.0, .32, 2.3, 2.45, 0, leaf='boards', head='beam')
    for x in (4.75, 9.3): h.window('s', x, 1.95, .95, 1.15, G)
    h.door('s', 6.95, .42, 1.05, 2.1, lamp=True)
    for x in (1.7, 3.8, 9.2): h.window('s', x, 4.30, .90, 1.18, G)
    h.door('s', 6.4, 3.25, .95, 2.0, 0, head='beam')
    for k in 'ew':
        for x, y in ((2.3, 1.95), (6.1, 1.95), (2.3, 4.30), (6.1, 4.30)): h.window(k, x, y, .84, 1.10, G)
        h.window(k, 4.2, 6.45, .7, .8, None, wall='boards', out=.04, sill=None, head=None)
    for x in (2.0, 5.4, 8.8): h.window('n', x, 4.2, .8, 1.0, None)
    h.walls([(-2, .62, 'rubble', .05), (.62, 2.62, 'ochre', 0), (2.62, 5.40, 'ochre', 0), (5.40, None, 'boards', .04)]); h.beams(5.42, .2, .08, 'ew'); h.balcony('s', 2.7, 10.2, 3.15, 1.0, 5.1); h.roof(1.15, .9, .36, 41); h.chimney(-3.4, -.3, .7, .6); h.chimney(1.9, .5, .55, .5); h.done('s')
    # e: half stone, half larch boards, gable to the road, weathered
    h = House('house_e', 3.8, 4.4, 4.75, 7.95); h.door('e', 2.1, .42, 1.0, 2.0, lamp=True)
    for x in (4.6, 6.9): h.window('e', x, 1.80, .85, 1.02, BL)
    for x in (2.2, 4.4, 6.6): h.window('e', x, 4.02, .84, 1.08, BL if x != 4.4 else None, wall='boards', out=.05, sill=None, head=None)
    h.window('e', 4.4, 6.20, .62, .72, None, wall='boards', out=.05, sill=None, head=None)
    for k in 'sn':
        for x, y in ((1.8, 1.8), (5.8, 1.8), (1.8, 3.8), (5.8, 3.8)): h.window(k, x, y, .76, .90, BL if y < 3 else None, wall='boards' if y > 3 else 'plaster', out=.05 if y > 3 else 0, sill=None if y > 3 else 'cut', head=None if y > 3 else 'beam')
    h.walls([(-2, .80, 'rubble', .05), (.80, 2.80, 'plaster', 0), (2.80, None, 'boards', .05)]); h.beams(2.80, .22, .09); h.roof(.8, 1.0, .33, 53, lambda x, sg: 2.0 * smoothstep(.6, -2.2, x) if sg < 0 else 0); h.chimney(.9, 1.2, key='rubble'); h.done('e')
    # Barn: open stone ground floor, boards above, great door
    h = House('barn_a', 5.6, 4.2, 4.6, 7.6); h.door('s', 5.6, .30, 3.0, 2.9, 0, leaf='boards', wall='rubble', head='beam', deep=.3)
    for x in (1.7, 9.5): h.window('s', x, 1.55, .62, .55, None, (1, 0), wall='rubble')
    for k in 'ew': h.window(k, 4.2, 1.6, .62, .55, None, (1, 0), wall='rubble'); h.window(k, 4.2, 5.4, 1.0, 1.25, 'door', wall='boards', out=.05, sill=None, head=None, closed=True)
    h.walls([(-2, 2.35, 'rubble', 0), (2.35, None, 'boards', .05)]); h.beams(2.38, .2, .09, 'new'); h.roof(.85, .8, .36, 67, lambda x, sg: 1.5 * smoothstep(.2, 3.2, x) if sg > 0 else 0, gutter=False, icicles=24); h.done('s')
    chapel()
def chapel():
    """Lime-washed chapel, gable to the road: steep roof, an open belfry over the front, a round window."""
    h = House('chapel_a', 4.4, 3.2, 4.3, 8.4); T = h.T; h.door('e', 3.2, .55, 1.25, 2.35, 2, head='cut', deep=.3); F = h.F['e']
    # Round window over the door
    n = 16; w = np.arange(n) / n * TAU; c, r = (3.2, 4.75), .48; h.hole('e', c[0], c[1], .98, .98); ring = lambda q, z: F.at(c[0] + q * np.cos(w), c[1] + q * np.sin(w), np.full(n, z)); sq = np.stack([np.cos(w), np.sin(w)], 1); sq = sq / np.abs(sq).max(1, keepdims=True) * .49; outer = F.at(c[0] + sq[:, 0], c[1] + sq[:, 1]); R = reg('plaster', 'plaster'); C = reg('plaster', 'cut'); a, b, d = ring(r, 0), ring(r, .03), ring(r - .10, .03); e, g = ring(r - .10, -.2), ring(r - .10, -.2)
    for i in range(n):
        j = (i + 1) % n; u = lambda *k: [R.uv(1.5 + .3 * k0, 1 + .3 * k1) for k0, k1 in k]; v = [C.uv(.1 * i, .1), C.uv(.1 * i + .1, .1), C.uv(.1 * i + .1, .25), C.uv(.1 * i, .25)]
        T.add('plaster', [[outer[i], outer[j], a[j]], [outer[i], a[j], a[i]]], [[R.uv(1 + sq[i, 0], 1 + sq[i, 1]), R.uv(1 + sq[j, 0], 1 + sq[j, 1]), R.uv(1 + r * np.cos(w[j]), 1 + r * np.sin(w[j]))], [R.uv(1 + sq[i, 0], 1 + sq[i, 1]), R.uv(1 + r * np.cos(w[j]), 1 + r * np.sin(w[j])), R.uv(1 + r * np.cos(w[i]), 1 + r * np.sin(w[i]))]], 5)
        T.add('plaster', [[a[i], a[j], b[j]], [a[i], b[j], b[i]], [b[i], b[j], d[j]], [b[i], d[j], d[i]], [d[i], d[j], e[j]], [d[i], e[j], e[i]]], [[v[0], v[1], v[2]], [v[0], v[2], v[3]]] * 3, 20); m = F.at(*c, -.2); T.add('window', [[m, e[i], e[j]]], [[[.5, .5], [.5 + .48 * np.cos(w[i]), .5 - .5 * np.sin(w[i])], [.5 + .48 * np.cos(w[j]), .5 - .5 * np.sin(w[j])]]])
    h.pane()
    for k in range(4): q = k * math.pi / 4; G = Frame(F.at(*c, -.2), F.r * math.cos(q) + F.u * math.sin(q), F.u * math.cos(q) - F.r * math.sin(q)); box(T, 'plaster', G, (-r + .1, r - .1), (-.018, .018), (0, .03), 'beam', 'ftb')
    for k in 'sn':
        for x in (1.8, 4.4, 7.0): h.window(k, x, 2.75, .55, 1.55, None, (1, 3), frame='beam', head='cut')
    h.walls([(-2, .60, 'rubble', .06), (.60, 2.85, 'plaster_low', 0), (2.85, None, 'plaster', 0)]); h.corners(.6, 4.2, 'ew'); h.roof(.45, .35, .26, 71, purlins=False, rafters=0, gutter=False, icicles=8)
    # Belfry: four posts on the ridge, a bell, a steep cap
    x, y0 = 3.35, h.ridge - .5; B_ = Frame((x, y0, .62), X, Y); box(T, 'plaster', B_, (-.62, .62), (0, 1.15), (-1.24, 0), 'boards', 'fklr'); box(T, 'plaster', B_, (-.70, .70), (1.15, 1.23), (-1.32, .08), 'cut', 'fklrtb')
    for a in (-1, 1):
        for b in (-1, 1): box(T, 'plaster', Frame((x + a * .52, y0, b * .52 + .09), X, Y), (-.09, .09), (1.23, 2.35), (-.18, 0), 'beam', 'fklr')
    box(T, 'plaster', B_, (-.70, .70), (2.35, 2.50), (-1.32, .08), 'beam', 'fklrb'); q = y0 + 1.62; prof = [(.02, .50), (.10, .48), (.15, .38), (.17, .20), (.22, .06), (.27, .0), (.24, .0)]; turned(T, 'plaster', vec(x, q, 0), np.array(prof[::-1]), 'iron', 10, 50); tube(T, 'plaster', [(x, q + .5, -.55), (x, q + .5, .55)], .035, 'iron', 5)
    tip = vec(x, y0 + 4.5, 0); c4 = [vec(x + a * .86, y0 + 2.46, b * .86) for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    for i in range(4):
        p0, p1 = c4[(i + 1) % 4], c4[i]; r_ = unit(p1 - p0); mid = (p0 + p1) / 2; G = Frame(p0, r_, unit(tip - mid)); l = np.linalg.norm(p1 - p0); hh = np.linalg.norm(tip - mid); panel(T, 'roof', G, [(0, 0), (l, 0), (l / 2, hh)], 'roof', step=1.75); S = Frame(p0 + G.n * .012, r_, unit(tip - mid)); o = np.array([(0, .02), (l, .02), (l * .78, hh * .42), (l * .5, hh * .30), (l * .24, hh * .50)]); pp = S.at(o[:, 0], o[:, 1], np.array([.02, .02, .0, .05, .0])); T.add('snow', [pp[[0, 1, 3]], pp[[1, 2, 3]], pp[[0, 3, 4]]], np.zeros((3, 3, 2)), 40)
    tube(T, 'plaster', [tip - .1 * Y, tip + .95 * Y], .022, 'iron', 5); tube(T, 'plaster', [tip + vec(0, .62, -.24), tip + vec(0, .62, .24)], .020, 'iron', 5); lathe(T, 'plaster', tip, [(.03, -.06), (.07, .0), (.07, .06), (.02, .12)], 'iron', 8); h.done('e')

# ---- Lamps and small things ----
def lamp_post():
    """An old village lamp: cast-iron post, a bent arm and a square lantern hanging from it."""
    T = Thing('lamp_post', 0, .8, solid=((.10, 2.5, .10), (0, 2.5, 0)), lamp=(0, 4.60, .90)); M, K = 'metal', 'iron'
    turned(T, M, vec(0, 0, 0), np.array([(.215, -.35), (.215, .06), (.20, .085), (.172, .10), (.165, .40), (.182, .425), (.182, .475), (.150, .50), (.118, .56), (.098, .66), (.098, .74), (.112, .76), (.112, .80), (.074, .84), (.066, 2.35), (.080, 2.37), (.080, 2.43), (.063, 2.45), (.054, 4.18), (.072, 4.20), (.080, 4.24), (.072, 4.28), (.052, 4.31), (.044, 4.98), (.060, 5.0), (.060, 5.03), (.030, 5.06), (.048, 5.11), (.048, 5.15), (.012, 5.20), (.004, 5.30)]), K, 12, 38)
    # A footing that shows only where the ground falls away under the post
    F = Frame((0, 0, 0), X, Y); box(T, 'stone', F, (-.25, .25), (-1.25, .03), (-.25, .25), 'coping', 'fkltr')
    # Flutes on the foot
    for i in range(8): w = i / 8 * TAU + .2; F = Frame(vec(.150 * math.sin(w), 0, .150 * math.cos(w)), vec(math.cos(w), 0, -math.sin(w)), Y); box(T, M, F, (-.022, .022), (.13, .38), (0, .024), K, 'flrt')
    t = np.linspace(0, 1, 13)[:, None]; bez = lambda a, b, c, d: (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d; arm = bez(vec(0, 4.62, .03), vec(0, 5.06, .12), vec(0, 5.20, .84), vec(0, 5.02, .90)); tube(T, M, arm, np.linspace(.024, .017, 13), K, 7)
    s = np.linspace(0, 1, 20); a = -math.pi * .5 + s * math.pi * 2.6; r = .150 * (1 - s) ** .8 + .022; tube(T, M, np.stack([0 * s, 4.83 + r * np.sin(a) * .95, .33 + r * np.cos(a)], 1), .009, K, 5, caps=(False, True)); tube(T, M, [(0, 4.42, .05), (0, 4.50, .16), (0, 4.67, .33)], .011, K, 5)
    c = vec(0, 0, .90); tube(T, M, [c + Y * 5.03, c + Y * 4.93], .010, K, 5); turned(T, M, c, np.array([(.062, 4.875), (.062, 4.90), (.045, 4.92), (.018, 4.955), (.018, 4.97)]), K, 8, 40)
    # Lantern: a hipped lid, four panes that lean inwards, bars at the corners
    lid = [(.205, 4.735), (.205, 4.752), (.085, 4.855), (.060, 4.875)]; q4 = lambda h, y: np.array([[h, y, h], [h, y, -h], [-h, y, -h], [-h, y, h]]) + c; R = reg(M, K); P, U = [], []
    for (h0, y0), (h1, y1) in zip([(.02, 4.737)] + lid, lid + [(.02, 4.876)]):
        a_, b_ = q4(h0, y0), q4(h1, y1)
        for i in range(4): j = (i + 1) % 4; P += [[a_[i], a_[j], b_[j]], [a_[i], b_[j], b_[i]]]; U += [[R.uv(.1, .1), R.uv(.5, .1), R.uv(.45, .3)], [R.uv(.1, .1), R.uv(.45, .3), R.uv(.15, .3)]]
    T.add(M, P, U, 12); hi, lo, y1, y0 = .150, .098, 4.735, 4.43; top, bot = q4(hi, y1), q4(lo, y0); G = []
    for i in range(4): j = (i + 1) % 4; G += [[bot[i], bot[j], top[j]], [bot[i], top[j], top[i]]]; tube(T, M, [bot[i], top[i]], .0085, K, 4, 5, (False, False)); tube(T, M, [bot[i], bot[j]], .010, K, 4, 5, (False, False)); tube(T, M, [top[i], top[j]], .009, K, 4, 5, (False, False))
    T.add('lamp_glass', G, np.zeros((8, 3, 2)), 5); turned(T, M, c, np.array([(.004, 4.355), (.020, 4.37), (.014, 4.40), (.05, 4.415), (.098, 4.425), (.10, 4.432), (.02, 4.434)]), K, 8, 40)
    return T
def floodlight():
    """A lighting mast as it is set up for one night: ballast foot, steel tube, two heads, cable and switch box."""
    T = Thing('floodlight', 0, .8, solid=((.15, 2.5, .15), (0, 2.5, 0)), lamp=[(-.40, 5.0, .16), (.40, 5.0, .16)]); M = 'metal'; F = Frame((0, 0, 0), X, Y)
    for a in (0, 1): G = Frame((0, 0, 0), X if a else Z, Y); box(T, M, G, (-.62, .62), (.02, .08), (-.03, .03), 'steel', 'fkltrb')
    box(T, 'stone', F, (-.45, .45), (-1.6, .02), (-.45, .45), 'coping', 'fkltr')
    for x, z in ((.52, 0), (-.52, 0), (0, .52), (0, -.52)): box(T, M, Frame((x, 0, z), X, Y), (-.055, .055), (.0, .02), (-.055, .055), 'black', 'fkltr')
    for sx in (-1, 1): box(T, 'stone', Frame((sx * .30, 0, 0), X, Y), (-.13, .13), (.08, .30), (-.20, .20), 'coping', 'fkltr')
    tube(T, M, [(0, .02, 0), (0, 2.5, 0)], .038, 'zinc', 9); tube(T, M, [(0, 2.5, 0), (0, 4.92, 0)], .030, 'zinc', 9); turned(T, M, vec(0, 0, 0), np.array([(.036, 2.40), (.050, 2.41), (.050, 2.52), (.030, 2.53)]), 'black', 9, 30)
    for i in range(4): w = i / 4 * TAU; d = vec(math.sin(w), 0, math.cos(w)); tube(T, M, [d * .50 + Y * .07, d * .04 + Y * .72], .012, 'steel', 5)
    tube(T, M, [(-.60, 4.93, 0), (.60, 4.93, 0)], .022, 'zinc', 7); box(T, M, F, (-.05, .05), (4.87, 4.99), (-.05, .05), 'black')
    tilt = .30
    for x in (-.40, .40):
        c = vec(x, 5.0, .10); yaw = .12 * (1 if x > 0 else -1); r = vec(math.cos(yaw), 0, -math.sin(yaw)); n = np.cross(r, Y); u = Y * math.cos(tilt) + n * math.sin(tilt); H = Frame(c, r, u)
        box(T, M, H, (-.225, .225), (-.165, .165), (-.055, .035), 'black', 'fkltrb'); box(T, M, H, (-.235, .235), (-.175, .175), (.020, .048), 'black', 'fltrbk')
        for a in (0, 1): x0 = -.205 + a * .210; box_lamp(T, H, (x0, x0 + .20), (-.145, .145), (.02, .052), 'f')
        for i in range(8): xx = -.19 + .38 * i / 7; box(T, M, H, (xx - .004, xx + .004), (-.14, .14), (-.105, -.055), 'black', 'lrtk')
        for sx in (-1, 1): box(T, M, H, (sx * .235 - .006, sx * .235 + .006), (-.20, .03), (-.02, .02), 'steel', 'fklrt')
        box(T, M, H, (-.241, .241), (-.212, -.200), (-.02, .02), 'steel', 'fktb'); box(T, M, Frame((x, 4.93, 0), X, Y), (-.03, .03), (-.03, .03), (-.03, .06), 'steel', 'fkltrb')
    y = np.linspace(4.9, 1.35, 16); k = np.arange(16) * 1.1; tube(T, M, np.stack([.045 * np.cos(k), y, .045 * np.sin(k)], 1), .008, 'cable', 5); tube(T, M, [(.03, 1.12, .07), (.10, .6, .12), (.22, .06, .30), (.55, .02, .45), (.95, .015, .35)], .008, 'cable', 5)
    box(T, M, F, (-.09, .09), (1.08, 1.36), (.035, .12), 'black', 'fkltrb'); box(T, M, F, (-.05, .05), (1.16, 1.22), (.12, .125), 'orange', 'f'); return T
def km_stone():
    """A milestone without writing: rounded yellow head on a white stone."""
    T = Thing('km_stone', .05, .5, solid=((.19, .32, .12), (0, .30, 0))); R = reg('stone', 'km'); w = np.linspace(0, math.pi, 13); out = np.concatenate([[(.19, -.35), (.19, .20)], np.stack([.19 * np.cos(w), .43 + .19 * np.sin(w)], 1), [(-.19, .20), (-.19, -.35)]]); n = len(out); inn = out.copy(); inn[:, 0] *= .90; inn[:, 1] = np.where(out[:, 1] > .43, .43 + (out[:, 1] - .43) * .90, out[:, 1]); d = .115; b = d - .017
    ring = lambda o, z: np.c_[o[:, 0], o[:, 1], np.full(n, z)]; f0, f1, b1, b0 = ring(inn, d), ring(out, b), ring(out, -b), ring(inn, -d); v = lambda y: np.clip(y, 0, .62); P, U = [], []
    for i in range(n - 1):
        j = i + 1
        for r0, r1, u0, u1 in ((f0, f1, .19 + inn[:, 0], .19 + out[:, 0]), (f1, b1, np.full(n, .42), np.full(n, .65)), (b1, b0, .90 - out[:, 0], .90 - inn[:, 0])): P += [[r0[i], r1[i], r1[j]], [r0[i], r1[j], r0[j]]]; U += [[R.uv(u0[i], v(r0[i][1])), R.uv(u1[i], v(r1[i][1])), R.uv(u1[j], v(r1[j][1]))], [R.uv(u0[i], v(r0[i][1])), R.uv(u1[j], v(r1[j][1])), R.uv(u0[j], v(r0[j][1]))]]
    for i in range(1, n - 1): P += [[f0[0], f0[i], f0[i + 1]], [b0[0], b0[i + 1], b0[i]]]; uf, ub = R.uv(.19 + inn[:, 0], v(inn[:, 1])), R.uv(.90 - inn[:, 0], v(inn[:, 1])); U += [[uf[0], uf[i], uf[i + 1]], [ub[0], ub[i + 1], ub[i]]]
    T.add('stone', P, U, 38); return T
def snow_pole():
    T = Thing('snow_pole', 0, .3); R = reg('timber', 'pole'); n = 7; w = np.arange(n + 1) / n * TAU; P, U = [], []; ys = [-.3, 0, .45, .9, 1.35, 1.8]; r = [.021, .021, .021, .020, .020, .019]; rows = [np.stack([q * np.sin(w) + .02 * (y / 1.8) ** 2, np.full(n + 1, y), q * np.cos(w)], 1) for y, q in zip(ys, r)]
    for i in range(5):
        for j in range(n): u = lambda a, b: R.uv(.13 * b / n, max(0, ys[a])); P += [[rows[i][j], rows[i][j + 1], rows[i + 1][j + 1]], [rows[i][j], rows[i + 1][j + 1], rows[i + 1][j]]]; U += [[u(i, j), u(i, j + 1), u(i + 1, j + 1)], [u(i, j), u(i + 1, j + 1), u(i + 1, j)]]
    for j in range(1, n - 1): P.append([rows[5][0], rows[5][j], rows[5][j + 1]]); U.append([R.uv(.03, 1.75)] * 3)
    T.add('timber', P, U, 60); return T
def woodpile():
    """Split and round logs for the winter between two posts, with snow on top."""
    T = Thing('woodpile_a', 0, .5, solid=((1.25, .58, .28), (0, .58, 0))); r = np.random.default_rng(3); put = []; y = .10
    for row in range(12):
        x = -1.12 + r.uniform(0, .07)
        while x < 1.08: q = r.uniform(.062, .105); c = (x + q, y + q * .9 + r.normal(0, .008), q); x += 2 * q * .97; put.append(c) if c[1] + q < 1.12 and x < 1.16 else None
        y += .152
        if y > 1.05: break
    for i, (x, y, q) in enumerate(put):
        n = 7; w = np.arange(n) / n * TAU + r.uniform(0, 1); k = q * r.uniform(.86, 1.10, n); z = .25 + r.uniform(-.035, .035); ring = np.stack([x + k * np.cos(w), y + k * np.sin(w)], 1); R = reg('timber', f'log{i % 2}'); S = reg('timber', 'bark'); cap = np.c_[ring, np.full(n, z)]; t = r.uniform(0, TAU); P, U = [], []; at = lambda j: R.uv(.15 + .125 * math.cos(w[j] + t), .15 + .125 * math.sin(w[j] + t))
        for j in range(1, n - 1): P.append([cap[0], cap[j], cap[j + 1]]); U.append([at(0), at(j), at(j + 1)])
        upper = y > .92; back = np.c_[ring, np.full(n, -.25 if upper else z - .10)]
        for j in range(n): m = (j + 1) % n; P += [[back[j], back[m], cap[m]], [back[j], cap[m], cap[j]]]; a = [S.uv(.09 * j, 0), S.uv(.09 * j + .09, 0), S.uv(.09 * j + .09, .45 if upper else .1), S.uv(.09 * j, .45 if upper else .1)]; U += [[a[0], a[1], a[2]], [a[0], a[2], a[3]]]
        T.add('timber', P, U, 40)
    box(T, 'timber', Frame((0, 0, 0), X, Y), (-1.1, 1.1), (.02, .98), (-.24, .16), 'bark', 'fklrt')
    for x in (-1.19, 1.19): box(T, 'timber', Frame((x, 0, 0), X, Y), (-.045, .045), (-.3, 1.28), (.02, .11), 'beam', 'fkltr'); box(T, 'timber', Frame((x, 0, 0), X, Y), (-.045, .045), (-.3, 1.28), (-.20, -.11), 'beam', 'fkltr')
    for z in (-.17, .17): box(T, 'timber', Frame((0, 0, z), X, Y), (-1.2, 1.2), (.02, .10), (-.04, .04), 'beam', 'fktlr')
    n = 13; xs = np.linspace(-1.16, 1.16, n); g = np.linspace(-1, 1, 7); rows = [[(x, 1.08 + .10 * (1 - abs(v) ** 3) * min(1, (1.17 - abs(x)) * 7) + .02 * wobble(vec(x, 0, v), 9, 2), v * (.27 + .02 * wobble(vec(x, 0, v), 8, 2))) for v in g] for x in xs]; P = []
    for i in range(n - 1):
        for j in range(6): a = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]; P += [[a[0], a[1], a[2]], [a[0], a[2], a[3]]]
    T.add('snow', np.array(P), np.zeros((len(P), 3, 2)), 80); return T
def fence():
    """Three metres of split-larch fence: a post at the left end and one in the middle, three rails that reach the next piece."""
    T = Thing('fence_a', 0, .5); r = np.random.default_rng(8)
    for x in (-1.5, 0): tube(T, 'timber', [(x, -.4, 0), (x + r.normal(0, .01), .6, 0), (x + r.normal(0, .02), 1.12 + r.uniform(0, .06), .01)], [.062, .058, .054], 'beam', 6, 50)
    for y in (.32, .64, .95): p = [(-1.55, y + r.normal(0, .012), .055), (-.75, y + r.normal(0, .02), .066), (.02, y + r.normal(0, .015), .058), (.8, y + r.normal(0, .02), .065), (1.52, y + r.normal(0, .012), .055)]; tube(T, 'timber', p, [.036, .040, .041, .039, .034], 'beam', 5, 50)
    return T

def write(things, path):
    """GLB with one node per mesh: position, normal, texture coordinates, and the seen part of the sky as vertex colour."""
    js = dict(asset=dict(version='2.0', generator='tools/blender/alps.py'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}]); blob = bytearray(); mats = {}
    def push(a, target, ctype, kind, norm=False, box=False):
        while len(blob) % 4: blob.append(0)
        js['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob.extend(a.tobytes()); q = dict(bufferView=len(js['bufferViews']) - 1, componentType=ctype, count=len(a), type=kind)
        if norm: q['normalized'] = True
        if box: q['min'], q['max'] = a.min(0).tolist(), a.max(0).tolist()
        js['accessors'].append(q); return len(js['accessors']) - 1
    for t in things:
        first = [m for m in ('metal', 'stone', 'rock', 'plaster', 'timber', 'snow') if m in t.meshes][0]
        for m, (V, N, T, F, ao) in t.meshes.items():
            if m not in mats: mats[m] = len(js['materials']); js['materials'].append(dict(name=m, pbrMetallicRoughness=dict(baseColorFactor=[.8, .8, .8, 1], metallicFactor=0, roughnessFactor=.8)))
            c = np.uint8(np.clip(np.stack([ao, ao, ao, np.ones_like(ao)], 1), 0, 1) * 255 + .5); at = dict(POSITION=push(V.astype('<f4'), 34962, 5126, 'VEC3', box=True), NORMAL=push(N.astype('<f4'), 34962, 5126, 'VEC3'), TEXCOORD_0=push(T.astype('<f4'), 34962, 5126, 'VEC2'), COLOR_0=push(c, 34962, 5121, 'VEC4', True)); idx = push(F.astype('<u2' if len(V) < 65535 else '<u4').reshape(-1, 1), 34963, 5123 if len(V) < 65535 else 5125, 'SCALAR')
            name = t.name if m == first else f'{t.name}__{m}'; js['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=idx, material=mats[m])])); js['nodes'].append(dict(name=name, mesh=len(js['meshes']) - 1)); js['scenes'][0]['nodes'].append(len(js['nodes']) - 1)
    while len(blob) % 4: blob.append(0)
    js['buffers'][0]['byteLength'] = len(blob); j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    wall('wall_a', ((0, 0), (0, 1)), ((1, 0), (1, 1)), 3, .755, .800); wall('wall_b', ((2, 0), (1, 1)), ((0, 0), (2, 1)), 4, .745, .795); wall('wall_c', ((1, 0), (2, 1)), ((2, 0), (0, 1)), 9, .760, .815); wall_end()
    for k in 'abc': snowcap(f'wall_snow_{k}', COPING[f'wall_{k}'], 31 + ord(k))
    beam('rail_beam', 3); beam('rail_beam_b', 4, .075); rail_post()
    cliff('rock_a', 'rock_face_01', 1880, scale=1.5); cliff('rock_b', 'rock_face_02', 1980, scale=2.15); cliff('rock_c', 'mountainside', 2000, crop=((-4.6, 4.8), (.0, 6.4)), scale=.82, relax=2)
    cliff('rock_d', 'namaqualand_cliff_02', 2110, crop=((-9.6, -.6), (-.2, 7)), scale=.95); cliff('rock_e', 'coastal_cliff_02', 2060, crop=((-15.5, -5.6), (-.3, 8.2)), scale=.78, relax=2); cliff('rock_f', 'namaqualand_cliff_02', 2020, crop=((-.2, 8.2), (-.2, 7.1)), scale=.92)
    boulder('boulder_a', 'namaqualand_boulder_03', 1.5, 460); boulder('boulder_b', 'namaqualand_boulder_04', 1.15, 400); boulder('boulder_c', 'namaqualand_boulder_06', .75, 300); clod('clod_a', .40, 12, 170); clod('clod_b', .24, 25, 120); clod('clod_c', .13, 38, 70)
    lamp_post(); floodlight(); km_stone(); snow_pole(); woodpile(); fence(); houses()
    only = sys.argv[1:]; ts = [t for t in Thing.all if not only or any(t.name.startswith(o) for o in only)]
    for t in ts: t.done(); print(f'{t.name:14s} {t.tris:5d}', {m: len(q[3]) for m, q in t.meshes.items()}, [round(float(v), 2) for v in (t.size[1] - t.size[0])], flush=True)
    write(ts, B + 'things.glb'); f = lambda v: [round(float(x), 3) for x in v]
    js = {t.name: dict(size=f(t.size[1] - t.size[0]), low=f(t.size[0]), high=f(t.size[1]), triangles=t.tris, parts=[t.name if i == 0 else f'{t.name}__{m}' for i, m in enumerate(sorted(t.meshes, key=lambda m: ('metal', 'stone', 'rock', 'plaster', 'timber', 'snow', 'roof', 'window', 'lamp_glass').index(m)))], **({'solid': dict(half=f(t.solid[0]), centre=f(t.solid[1]))} if t.solid else {}), **({'lights': [f(l) for l in (t.lamp if isinstance(t.lamp, list) else [t.lamp])]} if t.lamp else {})) for t in ts}
    json.dump(js, open(B + 'things.json', 'w'), indent=1); print('ALL', sum(t.tris for t in ts), 'triangles', os.path.getsize(B + 'things.glb') // 1024, 'kB')
if __name__ == '__main__': main()
