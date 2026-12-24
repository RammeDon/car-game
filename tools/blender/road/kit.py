"""
Geometry for the things beside the road. Axes of the game: metres, y up, the front towards +z, origin on the ground.

A model is a function that fills a `Thing`; `@model` runs it twice, the second time with `far` set. Triangles are collected as loose corners;
`Thing.done` gives faces whose back can be seen a twin (unless `lone` is set: the back is covered by another thing), works out normals, welds
the corners and measures how much of the sky each of them sees. In the far version small parts leave
themselves out, round ones get fewer sides and bevels go. A thing with more than one material becomes several meshes: `van`, `van__glass`.
"""
import json, math, os, struct, zlib
from contextlib import contextmanager
import numpy as np
import bpy   # brings mathutils
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon
import atlas

TAU = 2 * math.pi; vec = lambda *a: np.array(a, float)
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def smoothstep(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def wobble(p, seed, freq=1.0):
    """Smooth noise in space, about -1 to 1."""
    r = np.random.default_rng(seed); p = np.asarray(p, float) * freq; out = np.zeros(p.shape[:-1])
    for k in range(7): d = r.normal(size=3) * (1 + .55 * k); out += np.sin(p @ d * 1.7 + r.uniform(0, TAU)) / (1 + .45 * k)
    return out / 2.4
def turn(yaw=0, pitch=0, roll=0):
    """Degrees: yaw turns the front (+z) towards +x, pitch lifts the front, roll lifts the +x side."""
    a, b, c = np.radians([yaw, pitch, roll]); Y = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]); P = np.array([[1, 0, 0], [0, math.cos(b), math.sin(b)], [0, -math.sin(b), math.cos(b)]]); R = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]]); return Y @ P @ R
def curve(pts, n=24):
    """A smooth line through points."""
    p = np.asarray(pts, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(len(p) - 1): a, b, c, d = q[i:i + 4]; k = max(2, n // (len(p) - 1)); t = np.linspace(0, 1, k, endpoint=False)[:, None]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack(out + [p[-1:]])
def sag(a, b, depth, n=8): a, b = np.asarray(a, float), np.asarray(b, float); t = np.linspace(0, 1, n + 1)[:, None]; return a + (b - a) * t - vec(0, 1, 0) * depth * 4 * t * (1 - t)
def rounded(poly, r, n=3):
    """A polygon with rounded corners. `r`: one radius or one for each corner."""
    p = np.asarray(poly, float); r = np.broadcast_to(r, len(p)); out = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]; u, v = unit(a - b), unit(c - b); w = math.acos(np.clip(u @ v, -1, 1)); d = min(r[i] / math.tan(w / 2), .49 * np.linalg.norm(a - b), .49 * np.linalg.norm(c - b)) if r[i] > 0 else 0
        if d <= 0: out.append(b); continue
        s, e = b + u * d, b + v * d; out += [(1 - t) ** 2 * s + 2 * (1 - t) * t * (b * (1 - .15) + (s + e) / 2 * .15) + t ** 2 * e for t in np.linspace(0, 1, n + 1)]
    return np.array(out)
def rect(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
def cut(poly, a, b):
    """The part of a polygon to the left of the line a-b."""
    out = []; d = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]; dp, dq = d(p), d(q)
        if dp >= -1e-9: out.append(p)
        if (dp > 1e-9 and dq < -1e-9) or (dp < -1e-9 and dq > 1e-9): t = dp / (dp - dq); out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out

class Reg:
    """A region of the atlas: metres to texture coordinates."""
    def __init__(s, key): r = atlas.REGIONS[key]; s.key, (s.x, s.y), s.w, s.h, (s.mw, s.mh), s.strip, s.flat = key, AT[key], r['w'], r['h'], r['m'], r['strip'], r['flat']
    def uv(s, a, b):
        """a metres along, b metres up from the lower edge."""
        a, b = np.asarray(a, float), np.asarray(b, float); u = a / s.mw * s.w if s.strip else np.clip(a / s.mw * s.w, .5, s.w - .5); return np.stack([(s.x + u) / atlas.SIDE, (s.y + s.h - np.clip(b / s.mh * s.h, .5, s.h - .5)) / atlas.SIDE], -1)
    def full(s, u, v): return s.uv(np.asarray(u) * s.mw, np.asarray(v) * s.mh)
AT = atlas.table()

class Thing:
    def __init__(s, name, far=False, ground=True, reach=1.6): s.name, s.far, s.ground, s.reach, s.parts, s.info, s.M, s.rng, s.lone = name, far, ground, reach, {}, {}, np.eye(4), np.random.default_rng(zlib.crc32(name.encode())), False; s.single = set()
    def n(s, near, far): return far if s.far else near
    @contextmanager
    def at(s, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, scale=1):
        """Everything inside is moved and turned."""
        old = s.M; m = np.eye(4); m[:3, :3] = turn(yaw, pitch, roll) * np.asarray(scale, float); m[:3, 3] = x, y, z; s.M = old @ m; yield s; s.M = old
    def world(s, p): return np.asarray(p, float) @ s.M[:3, :3].T + s.M[:3, 3]
    def add(s, mat, P, U, N=None, smooth=30.0, colour=None):
        """P: triangles x 3 corners x 3, U: triangles x 3 x 2. `smooth`: edges flatter than this many degrees are rounded."""
        P = s.world(np.asarray(P, float).reshape(-1, 3, 3)); U = np.asarray(U, float).reshape(-1, 3, 2); R = np.linalg.inv(s.M[:3, :3]).T; N = np.full(P.shape, np.nan) if N is None else unit(np.asarray(N, float).reshape(-1, 3, 3) @ R.T)
        if np.linalg.det(s.M[:3, :3]) < 0: P, U, N = P[:, ::-1], U[:, ::-1], N[:, ::-1]
        keep = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-8; C = np.full(P.shape, np.nan) if colour is None else np.broadcast_to(np.asarray(colour, float), P.shape)
        s.parts.setdefault(mat, []).append((P[keep], U[keep], np.full(keep.sum(), math.cos(math.radians(smooth))), N[keep], C[keep]))
    def quads(s, mat, Q, U, N=None, smooth=30.0, colour=None): Q, U = np.asarray(Q, float).reshape(-1, 4, 3), np.asarray(U, float).reshape(-1, 4, 2); i = [0, 1, 2, 0, 2, 3]; s.add(mat, Q[:, i].reshape(-1, 3, 3), U[:, i].reshape(-1, 3, 2), None if N is None else np.asarray(N, float).reshape(-1, 4, 3)[:, i].reshape(-1, 3, 3), smooth, colour)
    # ---- Texture coordinates of flat pieces ----
    def lay(s, key, a, b, w, h, grain=0):
        """Coordinates for points a, b (metres in a face of w by h). `grain` 1: the long way of the texture runs up the face."""
        R = Reg(key)
        if grain: a, b, w, h = b, w - np.asarray(a), h, w
        a, b = np.asarray(a, float), np.asarray(b, float)
        if R.strip: k = 1 if h <= R.mh else R.mh / h; return R.uv(a + s.rng.uniform(0, R.mw), b * k + (s.rng.uniform(0, R.mh - h) if k == 1 else 0))
        if R.flat: kw, kh = min(1, .8 * R.mw / w), min(1, .8 * R.mh / h); return R.uv(a * kw + .1 * R.mw + s.rng.uniform(0, .8 * R.mw - w * kw + 1e-9), b * kh + .1 * R.mh + s.rng.uniform(0, .8 * R.mh - h * kh + 1e-9))
        return R.full(a / w, b / h)
    def face(s, key, o, r, u, w, h, mat='things', smooth=5, grain=None, N=None):
        """A rectangle from corner o, w along r and h along u, seen from r x u."""
        o, r, u = np.asarray(o, float), unit(r), unit(u); a, b = np.array([0, w, w, 0.]), np.array([0, 0, h, h]); grain = (h > w) if grain is None else grain; s.quads(mat, o + a[:, None] * r + b[:, None] * u, s.lay(key, a, b, w, h, grain), N, smooth)
    def sign(s, mat, o, r, u, w, h, key=None, colour=None):
        """A rectangle that shows its whole texture, uv 0 to 1: prints, screens, lamps. Print areas are written down for the game."""
        o, r, u = np.asarray(o, float), unit(r), unit(u); a, b = np.array([0, 1, 1, 0.]), np.array([0, 0, 1, 1]); s.quads(mat, o + (a * w)[:, None] * r + (b * h)[:, None] * u, np.stack([a, 1 - b], 1) if key is None else Reg(key).full(a, b), None, 5, colour)
        if mat in ('print', 'screen', 'flag') and not s.far: s.area(mat, o + r * w / 2 + u * h / 2, np.cross(r, u), w, h)
    def area(s, mat, c, n, w, h): s.info.setdefault('areas', []).append(dict(material=mat, centre=s.world(c).round(3).tolist(), normal=unit(s.M[:3, :3] @ np.asarray(n, float)).round(3).tolist(), width=round(w, 3), height=round(h, 3)))
    # ---- Solid pieces ----
    def small(s, dims, r=.02): d = sorted(dims, reverse=True); return s.far and (d[0] < .25 or d[1] < r)
    def box(s, key, x, y, z, bevel=0.0, skip='', faces={}, mat='things', grain=None, keep=False, smooth=5):
        """A box from ranges. `skip`: faces to leave out, of xXyYzZ (small: the lower end). `faces`: another region for some, shown whole."""
        lo, hi = np.array([min(q) for q in (x, y, z)], float), np.array([max(q) for q in (x, y, z)], float); d = hi - lo
        if s.small(d) and not keep: return
        bevel = 0 if s.far else min(bevel, d.min() * .45); g = 'xyz'.index(grain) if grain else int(np.argmax(d)); I = np.eye(3); has = lambda ax, sg: 'xXyYzZ'[ax * 2 + (sg > 0)] not in skip; low, high = (np.array([bevel * has(ax, sg) for ax in range(3)]) for sg in (-1, 1))   # no bevel towards a face that is left out
        for i, name in enumerate('xXyYzZ'):
            if name in skip: continue
            ax, up = i // 2, i % 2; R, U_ = {'x': (I[2], I[1]), 'X': (-I[2], I[1]), 'y': (I[0], I[2]), 'Y': (I[0], -I[2]), 'z': (-I[0], I[1]), 'Z': (I[0], I[1])}[name]; ra, ua = int(np.argmax(abs(R))), int(np.argmax(abs(U_))); w, h = (d - low - high)[[ra, ua]]
            o = np.where(R + U_ < 0, hi - high, lo + low); o[ax] = hi[ax] if up else lo[ax]
            if name in faces: s.quads(mat, o + np.array([0, w, w, 0])[:, None] * R + np.array([0, 0, h, h])[:, None] * U_, Reg(faces[name]).full([0, 1, 1, 0], [0, 0, 1, 1]), np.tile(I[ax] * (1 if up else -1), (4, 1)))
            else: s.face(key, o, R, U_, w, h, mat, smooth, grain=(ua == g) if g != ax else None, N=np.tile(I[ax] * (1 if up else -1), (4, 1)))
        if bevel <= 0: return
        c = lambda sx, sy, sz, ax: np.where(np.array([sx, sy, sz]) > 0, hi - np.where(np.arange(3) == ax, 0, high), lo + np.where(np.arange(3) == ax, 0, low)); n = lambda sg, ax: I[ax] * sg; Q, NN, T3, N3 = [], [], [], []
        for ax in range(3):
            a, b = [q for q in range(3) if q != ax]
            for sa in (-1, 1):
                for sb in (-1, 1):
                    if not (has(a, sa) and has(b, sb)): continue
                    p = []
                    for se in (-1, 1): q = np.empty(3); q[a], q[b], q[ax] = sa, sb, se; p += [c(*q, a), c(*q, b)]
                    e = [p[0], p[1], p[3], p[2]]; m = [n(sa, a), n(sb, b), n(sb, b), n(sa, a)]
                    if np.cross(e[1] - e[0], e[2] - e[1]) @ (m[0] + m[1]) < 0: e, m = e[::-1], m[::-1]
                    Q.append(e); NN.append(m)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    if not (has(0, sx) and has(1, sy) and has(2, sz)): continue
                    e = [c(sx, sy, sz, k) for k in range(3)]; m = [n(v, k) for k, v in enumerate((sx, sy, sz))]
                    if np.cross(e[1] - e[0], e[2] - e[0]) @ np.array([sx, sy, sz]) < 0: e, m = e[::-1], m[::-1]
                    T3.append(e); N3.append(m)
        R = Reg(key); v0 = s.rng.uniform(.2, .8) * R.mh; g_ = lambda P: R.uv(np.asarray(P)[..., g] if R.strip else np.full(np.shape(P)[:-1], R.mw / 2), np.full(np.shape(P)[:-1], v0))
        if Q: s.quads(mat, Q, g_(Q), NN)
        if T3: s.add(mat, T3, g_(T3), N3)
    def tube(s, key, path, r, sides=8, caps=(True, True), mat='things', smooth=60, phase=0.0, keep=False, closed=False, flat=1.0):
        """A round bar along a path. `flat`: its height as a share of its width."""
        p = np.asarray(path, float); rr = np.broadcast_to(np.asarray(r, float), (len(p),)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        if s.far:
            if not keep and (rr.max() < .012 or L[-1] < .25): return
            sides = 3 if rr.max() < .04 else 4 if rr.max() < .08 else max(5, sides // 2)
            if len(p) > 4 and not keep: k = np.unique(np.linspace(0, len(p) - 1, max(3, len(p) // 3)).round().astype(int)); p, rr, L = p[k], rr[k], L[k]
            caps = (False, False) if rr.max() < .06 else caps
        if closed: d = unit(np.roll(p[:-1], -1, 0) - np.roll(p[:-1], 1, 0)); d = np.vstack([d, d[:1]])
        else: d = unit(np.gradient(p, axis=0))
        up = vec(0, 1, 0) if abs(d[0][1]) < .9 else vec(0, 0, 1); a = unit(np.cross(up, d[0])); A = [a]
        for i in range(1, len(p)): a = unit(a - d[i] * (a @ d[i])); A.append(a)
        A = np.array(A); B = np.cross(d, A); w = np.arange(sides + 1) / sides * TAU + phase; N = A[:, None] * np.cos(w)[None, :, None] + B[:, None] * np.sin(w)[None, :, None]; P = p[:, None] + (A[:, None] * np.cos(w)[None, :, None] + B[:, None] * np.sin(w)[None, :, None] * flat) * rr[:, None, None]
        R = Reg(key); o = s.rng.uniform(0, R.mw) if R.strip else 0; around = np.abs(np.arange(sides + 1) / sides * 2 - 1) * min(.95 * R.mh, math.pi * rr.max()); a_ = L + o if R.strip else (.1 + .8 * L / max(L[-1], 1e-6)) * R.mw; U = R.uv(np.repeat(a_[:, None], sides + 1, 1), np.repeat(around[None], len(p), 0))
        s.sheet_raw(mat, P, U, N if smooth > 45 else None, smooth, flip=True)
        for end, on, sg in ((0, caps[0], -1), (-1, caps[1], 1)):
            if on and not closed and rr[end] > .002:
                ring = P[end, :-1]; u = s.lay(key, (np.cos(w[:-1]) + 1) * rr[end], (np.sin(w[:-1]) + 1) * rr[end], 2 * rr[end], 2 * rr[end]); f = [[0, j, j + 1] if sg < 0 else [0, j + 1, j] for j in range(1, sides - 1)]; f = np.array(f)
                if np.cross(ring[f[0][1]] - ring[f[0][0]], ring[f[0][2]] - ring[f[0][0]]) @ (d[end] * sg) < 0: f = f[:, ::-1]
                s.add(mat, ring[f], u[f], None, 10)
    def rod(s, key, a, b, r, sides=6, **k): s.tube(key, [a, b], r, sides, **k)
    def sheet_raw(s, mat, P, U, N=None, smooth=30, flip=False, colour=None):
        q = lambda X: np.stack([X[:-1, :-1], X[1:, :-1], X[1:, 1:], X[:-1, 1:]], 2).reshape(-1, 4, X.shape[-1]); f = (lambda X: X[:, [0, 3, 2, 1]]) if flip else (lambda X: X); s.quads(mat, f(q(np.asarray(P, float))), f(q(np.asarray(U, float))), None if N is None else f(q(np.asarray(N, float))), smooth, colour)
    def sheet(s, key, P, mat='things', uv=None, smooth=50, both=False, flip=False, whole=False):
        """A grid of points as a surface. The texture is laid on in metres along the middle lines, or shown `whole`, or given as uv."""
        P = np.asarray(P, float)
        if uv is None:
            i, j = P.shape[0] // 2, P.shape[1] // 2; a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, j], axis=0), axis=1))]; b = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[i], axis=0), axis=1))]; A, B = np.meshgrid(a, b, indexing='ij')
            uv = np.stack([A / a[-1], 1 - B / b[-1]], -1) if key is None else Reg(key).full(A / a[-1], B / b[-1]) if whole else s.lay(key, A, B, a[-1], b[-1], grain=0)
        s.sheet_raw(mat, P, uv, None, smooth, flip)
        if both: s.sheet_raw(mat, P, uv, None, smooth, not flip)
    def lathe(s, key, prof, n=12, x=0, y=0, z=0, axis='y', mat='things', smooth=40, arc=(0, 360), uv=None, keep=False, colour=None):
        """Turns (radius, height) points round an axis, seen from outside when the points go up."""
        p = np.asarray(prof, float)
        if s.far:
            if not keep and (p[:, 0].max() < .035 or max(np.ptp(p[:, 1]), p[:, 0].max() * 2) < .16): return
            n = max(4, n // 2)
            if len(p) > 4 and not keep: k = np.unique(np.r_[0, np.linspace(0, len(p) - 1, 4).round().astype(int), p[:, 0].argmax()]); p = p[k]
        w = np.radians(np.linspace(*arc, n + 1)); P = np.stack([np.sin(w)[:, None] * p[:, 0], np.broadcast_to(p[:, 1], (n + 1, len(p))), np.cos(w)[:, None] * p[:, 0]], -1); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        if axis == 'x': P = P[..., [1, 2, 0]]
        if axis == 'z': P = P[..., [2, 0, 1]]
        P = P + vec(x, y, z)
        if key is None: U = np.stack(np.meshgrid(np.linspace(0, 1, n + 1), 1 - L / L[-1], indexing='ij'), -1)
        elif uv == 'whole': U = Reg(key).full(*np.meshgrid(np.linspace(0, 1, n + 1), L / L[-1], indexing='ij'))
        else:
            R = Reg(key); c = TAU * p[:, 0].max()
            if R.strip: U = R.uv(np.repeat((np.linspace(0, c, n + 1) + s.rng.uniform(0, 5))[:, None], len(p), 1), np.repeat((np.abs((L / R.mh + 1) % 2 - 1) * R.mh)[None], n + 1, 0))
            else: t = np.abs(np.linspace(0, 2, n + 1) - 1); U = R.full(np.repeat((.1 + .8 * t)[:, None], len(p), 1), np.repeat((.1 + .8 * L / L[-1])[None], n + 1, 0))
        s.sheet_raw(mat, P, U, None, smooth, colour=colour)
    def prism(s, key, poly, z0, z1, bevel=0.0, mat='things', plane='xy', ends='zZ', smooth=30, rim=True, grain=0, whole=None, colour=None):
        """An outline (counter-clockwise from the front) pushed from z0 to z1. `plane`: 'xy' faces +z, 'zy' faces -x, 'xz' faces -y. `whole`: region for the front, shown whole."""
        p = np.asarray(poly, float); area = .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]); p = p if area > 0 else p[::-1]; bevel = 0 if s.far else bevel; n = len(p)
        T3 = {'xy': np.eye(3), 'zy': np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0.]]), 'xz': np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])}[plane]; mk = lambda q, z: np.c_[q, np.full(len(q), z)] @ T3
        d = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)); nr = np.stack([d[:, 1], -d[:, 0]], 1); e = unit(np.roll(p, -1, 0) - p); m = np.maximum((nr * np.stack([e[:, 1], -e[:, 0]], 1)).sum(1), .35)[:, None]; inner = p - nr / m * bevel; tri = np.array(tessellate_polygon([[(*q, 0) for q in inner]])); lo, hi = p.min(0), p.max(0); w, h = hi - lo
        a0 = inner[tri[0]]; tri = tri if (a0[1, 0] - a0[0, 0]) * (a0[2, 1] - a0[0, 1]) - (a0[1, 1] - a0[0, 1]) * (a0[2, 0] - a0[0, 0]) > 0 else tri[:, ::-1]
        z_, Z_ = min(z0, z1), max(z0, z1); q = inner - lo
        for z, sg, name in ((z_, -1, 'z'), (Z_, 1, 'Z')):
            if name not in ends: continue
            f = tri if sg > 0 else tri[:, ::-1]; U = Reg(whole).full(q[:, 0] / w, q[:, 1] / h) if whole and sg > 0 else np.stack([q[:, 0] / w, 1 - q[:, 1] / h], -1) if key is None else s.lay(key, q[:, 0], q[:, 1], w, h, grain); s.add(mat, mk(inner, z)[f], U[f], np.broadcast_to(vec(0, 0, sg) @ T3, (len(f), 3, 3)) if bevel else None, 5, colour)
            if mat in ('print', 'screen', 'flag') and not s.far: s.area(mat, vec(*(lo + hi) / 2, z) @ T3, vec(0, 0, sg) @ T3, w, h)
        if not rim: return
        z1b = min(bevel, (Z_ - z_) / 2); rings = [(inner, z_), (p, z_ + z1b), (p, Z_ - z1b), (inner, Z_)] if bevel else [(p, z_), (p, Z_)]; L = np.r_[0, np.cumsum(np.linalg.norm(np.roll(p, -1, 0) - p, axis=1))]
        P = np.array([mk(r, z)[list(range(n)) + [0]] for r, z in rings]); wd = np.r_[0, np.cumsum([max(abs(b[1] - a[1]), bevel) for a, b in zip(rings, rings[1:])])]; A, B = np.meshgrid(wd, L, indexing='ij')
        if key is None: U = np.stack([B / L[-1], A / max(wd[-1], 1e-6)], -1)
        else: R = Reg(key); U = R.uv(B + s.rng.uniform(0, 3), np.minimum(A, R.mh)) if R.strip else R.full(.2 + .6 * np.abs(B / L[-1] * 2 - 1), .2 + .6 * A / max(wd[-1], 1e-6))
        s.sheet_raw(mat, P, U, None, smooth, flip=True, colour=colour)
    def wall(s, key, o, r, u, outline, holes=(), grain=1, step=99., mat='things', shift=None):
        """A flat piece with a convex outline and right-angled holes, laid out in metres; where the texture ends it begins again."""
        R = Reg(key); o, r, u = np.asarray(o, float), unit(r), unit(u); xs, ys = zip(*outline); lox, hix, loy, hiy = min(xs), max(xs), min(ys), max(ys); off = s.rng.uniform(0, R.mw) if shift is None else shift; m = R.mh
        def breaks(lo, hi, extra):
            v = sorted({round(lo, 5), round(hi, 5), *[round(e, 5) for e in extra if lo + .004 < e < hi - .004]}); out = [v[0]]
            for a, b in zip(v, v[1:]): k = max(1, math.ceil((b - a) / step - .25)); out += [a + (b - a) * i / k for i in range(1, k + 1)]
            return out
        across = (lox, hix) if grain else (loy, hiy); seams = [across[0] + k * m for k in range(1, int((across[1] - across[0]) / m) + 1)]; cx = [] if R.strip else [(loy if grain else lox) + k * R.mw for k in range(1, 40)]
        bx, by = breaks(lox, hix, [*(seams if grain else cx), *[v for h in holes for v in (h[0], h[2])]]), breaks(loy, hiy, [*(cx if grain else seams), *[v for h in holes for v in (h[1], h[3])]]); P, U = [], []
        for x0, x1 in zip(bx, bx[1:]):
            for y0, y1 in zip(by, by[1:]):
                mx, my = (x0 + x1) / 2, (y0 + y1) / 2
                if any(h[0] < mx < h[2] and h[1] < my < h[3] for h in holes): continue
                q = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
                for i in range(len(outline)): q = cut(q, outline[i], outline[(i + 1) % len(outline)]) if len(q) > 2 else []
                if len(q) < 3: continue
                q = np.array(q); p = o + q[:, :1] * r + q[:, 1:] * u; a, b = (q[:, 1], q[:, 0] - lox) if grain else (q[:, 0], q[:, 1] - loy); k = math.floor(((mx - lox) if grain else (my - loy)) / m + 1e-6)
                if R.strip: a = a + off + k * 1.37
                else: a = a - (loy if grain else lox); a = a - math.floor(((my - loy) if grain else (mx - lox)) / R.mw + 1e-6) * R.mw
                t = R.uv(a, b - k * m) if not grain else R.uv(a, m - (b - k * m))
                for i in range(1, len(q) - 1): P.append(p[[0, i, i + 1]]); U.append(t[[0, i, i + 1]])
        if P: s.add(mat, P, U, None, 5)
    def ball(s, key, c, r, n=8, mat='things', keep=False, half=False, colour=None): r = np.broadcast_to(np.asarray(r, float), 3); a = np.linspace(0 if half else -90, 90, max(3, n // 2 + 1)); c = np.asarray(c, float); M = s.M; m = np.eye(4); m[:3, :3] = np.diag(r); m[:3, 3] = c; s.M = M @ m; s.lathe(key, [(max(math.cos(math.radians(t)), 0), math.sin(math.radians(t))) for t in a], n, mat=mat, smooth=60, keep=keep or not s.small(2 * r), colour=colour) if keep or not s.small(2 * r) else None; s.M = M
    def lamp(s, p, colour, kind='lamp'): s.info.setdefault('lamps', []).append(dict(at=s.world(p).round(3).tolist(), colour=[round(float(c), 3) for c in colour], kind=kind)) if not s.far else None
    def hull(s, half, centre): s.info.setdefault('solid', []).append(dict(half=[round(float(v), 3) for v in half], centre=s.world(centre).round(3).tolist())) if not s.far else None

    # ---- Finish ----
    def done(s):
        CLEAR = ('glass', 'lamp'); P = [q[0] for m, l in s.parts.items() if m not in CLEAR for q in l] or [q[0] for l in s.parts.values() for q in l]; P = np.concatenate(P); every = np.concatenate([q[0] for l in s.parts.values() for q in l]).reshape(-1, 3); v = P.reshape(-1, 3).tolist(); tris = [(i, i + 1, i + 2) for i in range(0, len(v), 3)]; lo, hi = every.min(0) - 6, every.max(0) + 6
        if s.ground: n = len(v); v += [(lo[0], -.003, lo[2]), (lo[0], -.003, hi[2]), (hi[0], -.003, hi[2]), (hi[0], -.003, lo[2])]; tris += [(n, n + 1, n + 2), (n, n + 2, n + 3)]
        s.tree = BVHTree.FromPolygons(v, tris); s.meshes = {}; s.lone or s.twins()
        for m, l in s.parts.items():
            P, U, C, N, K = [np.concatenate([p[k] for p in l]) for k in range(5)]; N = normals(P, C, N); row = np.concatenate([np.round(P.reshape(-1, 3), 4), np.round(N.reshape(-1, 3), 2), np.round(U.reshape(-1, 2), 5), np.nan_to_num(K.reshape(-1, 3), nan=-1)], 1); _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
            V, NN, T, F, K = P.reshape(-1, 3)[first], N.reshape(-1, 3)[first], U.reshape(-1, 2)[first], inv.reshape(-1, 3), K.reshape(-1, 3)[first]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
            if np.isnan(K).any(): ao = np.ones(len(V)) if m in ('glass', 'window', 'screen') else s.sky(V, NN, F); K = np.where(np.isnan(K), ao[:, None], K)
            s.meshes[m] = (V, NN, T, F, K)
        s.low, s.high = every.min(0), every.max(0); s.tris = sum(len(q[3]) for q in s.meshes.values()); return s
    def twins(s):
        """The game does not draw backs. Every triangle whose back can be seen by somebody who walks round the model, through its windows too, gets a twin that looks the other way, a millimetre behind it. Parts in `single` stay as they are."""
        parts = [(m, i) for m, l in s.parts.items() if m != 'glass' for i in range(len(l)) if (m, i) not in s.single]; P = np.concatenate([s.parts[m][i][0] for m, i in parts]); at = np.concatenate([np.c_[np.full(len(s.parts[m][i][0]), k), np.arange(len(s.parts[m][i][0]))] for k, (m, i) in enumerate(parts)]); N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); tree = BVHTree.FromPolygons(P.reshape(-1, 3).tolist(), [(i, i + 1, i + 2) for i in range(0, len(P) * 3, 3)])
        lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); lo[1] = max(lo[1], 0); c, r = (lo + hi) / 2, max(np.linalg.norm((hi - lo)[[0, 2]]) / 2, .1); back = set()
        for far, eye in ((3, 1.7), (9, 1.4), (4, 2.5)):
            for a in np.arange(12) / 12 * TAU + far:
                e = vec(c[0] + math.sin(a) * (r + far), eye if s.ground else c[1], c[2] + math.cos(a) * (r + far)); u, v = np.meshgrid(np.linspace(-r, r, 64), np.linspace(lo[1], hi[1], 56)); D = vec(c[0], 0, c[2]) + u.reshape(-1, 1) * vec(math.cos(a), 0, -math.sin(a)) + v.reshape(-1, 1) * vec(0, 1, 0) - e; o = Vector(e)
                for d in D:
                    i = tree.ray_cast(o, d)[2]
                    if i is not None and i not in back and N[i] @ d > 0: back.add(i)
        for k, (m, i) in enumerate(parts):
            j = np.array([t for t in back if at[t, 0] == k], int)
            if len(j): q = at[j, 1]; P, U, C, N, K = s.parts[m][i]; n = unit(np.cross(P[q][:, 1] - P[q][:, 0], P[q][:, 2] - P[q][:, 0])); s.parts[m].append((P[q][:, ::-1] - n[:, None] * .001, U[q][:, ::-1], C[q], -N[q][:, ::-1], K[q][:, ::-1]))
    def sky(s, V, N, F, rays=36):
        """Share of the sky each corner sees. Measured a little towards the middle of its faces: right in a corner everything is dark, and a door has nothing but corners."""
        mid, k = np.zeros_like(V), np.zeros(len(V)); c = V[F].mean(1); [np.add.at(mid, F[:, j], c) for j in range(3)]; np.add.at(k, F.ravel(), 1); d = mid / np.maximum(k, 1)[:, None] - V; V = V + d * np.minimum(.4, .25 / np.maximum(np.linalg.norm(d, axis=1), 1e-6))[:, None]
        i = np.arange(rays) + .5; z = np.sqrt(1 - i / rays); r = np.sqrt(i / rays); a = i * 2.399963; D = np.stack([r * np.cos(a), r * np.sin(a), z], 1); out = np.empty(len(V)); t = unit(np.cross(N, np.where(abs(N[:, :1]) < .8, vec(1, 0, 0), vec(0, 1, 0)))); W = D @ np.stack([t, np.cross(N, t), N], 1); Q = V + N * .006; cast = s.tree.ray_cast
        for k in range(len(V)):
            hit, back, q = 0.0, 0, Q[k]
            for d in W[k]:
                _, m, _, h = cast(q, d, s.reach)
                if h is not None: hit += 1 - (h / s.reach) ** 2 * .8; back += m.dot(d) > .02
            out[k] = np.nan if back > rays * .4 else 1 - hit / rays
        e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])   # corners that are inside of something take after their neighbours
        for _ in range(12):
            bad = np.isnan(out)
            if not bad.any(): break
            ok = ~bad[e[:, 1]] & bad[e[:, 0]]; t, k = np.zeros(len(V)), np.zeros(len(V)); np.add.at(t, e[ok, 0], out[e[ok, 1]]); np.add.at(k, e[ok, 0], 1); out = np.where(bad & (k > 0), t / np.maximum(k, 1), out)
        return np.clip(np.nan_to_num(out, nan=.5), 0, 1) ** .9
def normals(P, C, given):
    """A normal for every corner: the mean of the faces around it that are turned less than the limit away from its own."""
    if not np.isnan(given).any(): return given
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); area = np.linalg.norm(n, axis=1); fn = n / np.maximum(area, 1e-12)[:, None]; key = np.unique(np.round(P.reshape(-1, 3), 4), axis=0, return_inverse=True)[1].ravel(); order = np.argsort(key, kind='stable'); start = np.searchsorted(key[order], np.arange(key.max() + 2)); out = np.empty((len(P) * 3, 3)); face = np.arange(len(P) * 3) // 3
    for k in range(key.max() + 1):
        c = order[start[k]:start[k + 1]]; f = face[c]; near = (fn[f] @ fn[f].T) >= np.minimum(C[f][:, None], C[f][None]) - 1e-6; out[c] = near @ (fn[f] * area[f][:, None])
    return np.where(np.isnan(given), unit(out).reshape(P.shape), given)

MODELS = {}
def model(name, group, ground=True, reach=1.6, **info):
    def f(make): MODELS[name] = dict(make=make, group=group, ground=ground, reach=reach, info=info); return make
    return f
def build(name):
    """Both versions of a model."""
    m = MODELS[name]; out = []
    for far in (False, True): T = Thing(name + ('_far' if far else ''), far, m['ground'], m['reach']); T.rng = np.random.default_rng(zlib.crc32(name.encode())); m['make'](T); T.info = {**m['info'], **T.info}; T.group = m['group']; out.append(T.done())
    return out
ORDER = ('things', 'tint', 'glass', 'window', 'lamp', 'print', 'flag', 'screen')
def write(things, path):
    """GLB with one node per mesh: position, normal (bytes), texture coordinates and vertex colour (red: the seen part of the sky)."""
    js = dict(asset=dict(version='2.0', generator='tools/blender/road'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}]); blob = bytearray(); mats = {}
    def push(a, target, ctype, kind, norm=False, box=False, stride=0):
        while len(blob) % 4: blob.append(0)
        js['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target, **(dict(byteStride=stride) if stride else {}))); blob.extend(a.tobytes()); q = dict(bufferView=len(js['bufferViews']) - 1, componentType=ctype, count=len(a), type=kind)
        if norm: q['normalized'] = True
        if box: q['min'], q['max'] = a.min(0).tolist(), a.max(0).tolist()
        js['accessors'].append(q); return len(js['accessors']) - 1
    for t in things:
        for i, m in enumerate(sorted(t.meshes, key=ORDER.index)):
            V, N, T, F, K = t.meshes[m]
            if m not in mats: mats[m] = len(js['materials']); js['materials'].append(dict(name=m, pbrMetallicRoughness=dict(baseColorFactor=[.8, .8, .8, 1], metallicFactor=0, roughnessFactor=.8)))
            c = np.uint8(np.clip(np.c_[K, np.ones(len(K))], 0, 1) * 255 + .5); at = dict(POSITION=push(V.astype('<f4'), 34962, 5126, 'VEC3', box=True), NORMAL=push(np.c_[np.round(np.clip(N, -1, 1) * 127), np.zeros(len(N))].astype('i1'), 34962, 5120, 'VEC3', True, stride=4), TEXCOORD_0=push(T.astype('<f4'), 34962, 5126, 'VEC2'), COLOR_0=push(c, 34962, 5121, 'VEC4', True)); idx = push(F.astype('<u2' if len(V) < 65535 else '<u4').reshape(-1, 1), 34963, 5123 if len(V) < 65535 else 5125, 'SCALAR')
            name = t.name if i == 0 else f'{t.name}__{m}'; js['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=idx, material=mats[m])])); js['nodes'].append(dict(name=name, mesh=len(js['meshes']) - 1)); js['scenes'][0]['nodes'].append(len(js['nodes']) - 1)
    while len(blob) % 4: blob.append(0)
    js['buffers'][0]['byteLength'] = len(blob); j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob); return sum(len(t.meshes[m][0]) for t in things for m in t.meshes)
