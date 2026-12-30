"""
Grows the trees of the lands that came after the first two: leafy woods for the Japanese pass, Aleppo pines, olives and scrub for the Greek hills, bare birches for the Swedish winter.

    python tools/assets/groves.py touge|hellas|midvinter [sheet.png]      then npx tsx tools/assets/squeeze.ts on the new .glb files, npx tsx tools/assets/levels.ts <grove> and python tools/assets/hulls.py <grove>

Everything is own work, made by the code below: no model or picture from elsewhere. A tree is a trunk with two orders of branches as tapered tubes, and clumps of cards that show a leafy twig. Every grove
fills the same fifteen places as the first forest (see TREE_KINDS in src/game/scatter.ts) with the same heights, so that no land needs more room on the graphics card than another. Places a grove leaves out
are those of the first forest. Written to public/assets/trees: <name>.glb, <grove>_<slot>_twig.webp, imp_<grove>.webp, imp_<grove>_n.webp, imp_<grove>.json.
"""
import json, math, os, struct, subprocess, sys
import numpy as np
from numba import njit, prange
from PIL import Image, ImageDraw, ImageFilter
Image.MAX_IMAGE_PIXELS = None
OUT = 'public/assets/trees/'; TAU = 2 * math.pi
KINDS = [f'{k}_{l}' for k in ('fir', 'spruce', 'pine', 'tall', 'larch') for l in 'abc']
HEIGHT = dict(zip(KINDS, [18.9, 14.0, 14.5, 8.8, 7.8, 5.8, 20.3, 14.8, 17.5, 17.5, 15.5, 11.5, 17.5, 15.5, 11.5]))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

# ---- Twigs: four of them on one picture, 2048 x 2048 ----
def leaf_shape(kind):
    t = np.linspace(0, 1, 14)
    w = {'oak': np.sin(np.pi * t ** .8) ** .8 * .30 * (1 + .16 * np.sin(t * 22)), 'beech': np.sin(np.pi * t ** .85) ** .85 * .29, 'maple': np.sin(np.pi * t ** .7) ** .6 * .42 * (1 + .34 * np.sin(t * 13 + 1)), 'olive': np.sin(np.pi * t) ** .8 * .11}[kind]
    return t, w
def twig_sheet(kind, base, vary, seed):
    """`base`: colour of an average leaf (sRGB 0-255). Leaves further back are darker, each has a light rib and one half that faces the light."""
    r = np.random.default_rng(seed); N = 2048; S = Image.new('RGBA', (N * 2, N * 2), (0, 0, 0, 0)); base = np.array(base, float)
    for cell in range(4):
        C = Image.new('RGBA', (N, N), (*[int(v * .5) for v in base], 0)); d = ImageDraw.Draw(C); ox, oy = N / 2, N * .985
        stems = []; bend = r.uniform(-.25, .25); main = [(ox + bend * N * .5 * t ** 2, oy - t * N * .78) for t in np.linspace(0, 1, 24)]; stems.append((main, 13))
        n_ = {'birch': 15, 'needles': 9, 'olive': 9}.get(kind, 10)
        for k in range(n_):
            t = .10 + .82 * k / (n_ - 1) + r.uniform(-.03, .03); i = min(22, int(t * 23)); p = main[i]; side = 1 if k % 2 else -1; a = side * r.uniform(.6, 1.15) + bend; L = N * (.40 - .27 * abs(t - .30)) * r.uniform(.72, 1.08)
            if kind == 'birch': pts = [(p[0] + math.sin(a) * L * q, p[1] - math.cos(a) * L * q * .55 + L * .75 * q ** 2.2) for q in np.linspace(0, 1, 14)]
            else: pts = [(p[0] + math.sin(a * (1 - .25 * q)) * L * q, p[1] - math.cos(a * (1 - .35 * q)) * L * q) for q in np.linspace(0, 1, 12 if kind in ('needles', 'olive') else 17)]
            stems.append((pts, 9))
        wood = (92, 74, 56) if kind != 'birch' else (128, 106, 100)
        def line(pts, w0, col):
            for i in range(len(pts) - 1): d.line([pts[i], pts[i + 1]], fill=(*col, 255), width=max(3, int(w0 * (1 - .75 * i / len(pts)))))
        if kind == 'birch':
            for pts, w in stems:
                line(pts, w * 1.0, wood)
                for i in range(2, len(pts) - 1):
                    for _ in range(2):
                        x, y = pts[i]; a = r.uniform(-1, 1); L = N * r.uniform(.07, .19); fine = [(x + math.sin(a) * L * q, y - math.cos(a) * L * .35 * q + L * .85 * q ** 2) for q in np.linspace(0, 1, 9)]; line(fine, 6.5, tuple(int(v * r.uniform(.75, 1.2)) for v in wood))
                        for q in fine[3::2]: d.ellipse([q[0] - 5, q[1] - 9, q[0] + 5, q[1] + 9], fill=(150, 116, 92, 255))
        elif kind == 'needles':
            tufts = []
            for pts, w in stems:
                line(pts, w * 1.2, wood)
                for i in range(3, len(pts), 1):
                    for _ in range(3): tufts.append((pts[i], math.atan2(pts[i][0] - pts[i - 1][0], -(pts[i][1] - pts[i - 1][1]))))
            r.shuffle(tufts)
            for j, ((x, y), a0) in enumerate(tufts):
                deep = .52 + .62 * j / len(tufts)
                for _ in range(26):
                    a = a0 + r.normal() * .62; L = N * r.uniform(.075, .13); c = base * deep * r.uniform(.78, 1.2) * np.array([1 + r.uniform(-.1, .14), 1, 1]); x2, y2 = x + math.sin(a) * L, y - math.cos(a) * L; d.line([(x, y), ((x + x2) / 2 + r.uniform(-5, 5), (y + y2) / 2), (x2, y2)], fill=(*[int(min(255, v)) for v in c], 255), width=int(r.integers(5, 9)))
        else:
            T, W = leaf_shape(kind); leaves = []; size = N * {'oak': .068, 'beech': .068, 'maple': .066, 'olive': .115}[kind]  # broad leaves as small as a picture of this size can hold: large ones look like crumpled paper
            for pts, w in stems:
                line(pts, w, wood)
                for i in range(2 if w < 12 else 5, len(pts)):
                    a0 = math.atan2(pts[i][0] - pts[i - 1][0], -(pts[i][1] - pts[i - 1][1]))
                    for s in (-1, 1): r.random() < (.93 if kind == 'olive' else .72) and leaves.append((pts[i][0] + r.uniform(-8, 8), pts[i][1] + r.uniform(-8, 8), a0 + s * r.uniform(.35, 1.25), size * r.uniform(.68, 1.12)))
                leaves.append((*pts[-1], a0, size))
            r.shuffle(leaves); n = len(leaves)
            for j, (x, y, a, L) in enumerate(leaves):
                deep = .52 + .58 * (j / n) ** .8; q = r.normal() * vary; hue = np.array([1 + q * 1.2, 1 + q * .3, 1 - q * .6]); c = np.clip(base * deep * hue * r.uniform(.86, 1.14), 0, 255); ca, sa = math.cos(a), math.sin(a); droop = r.uniform(-.2, .2)
                at = lambda t, u: (x + (sa * t + ca * (u + droop * t * t)) * L, y - (ca * t - sa * (u + droop * t * t)) * L)
                # a thin dark rim first: the shade this leaf throws on those behind it
                d.polygon([at(t, w * 1.05 + .008) for t, w in zip(T, W)] + [at(t, -w * 1.05 - .008) for t, w in zip(T[::-1], W[::-1])], fill=(*[int(v * .62) for v in c], 255))
                lit = r.uniform(1.0, 1.16); d.polygon([at(t, w) for t, w in zip(T, W)] + [at(t, 0) for t in T[::-1]], fill=(*[int(min(255, v * lit)) for v in c], 255)); d.polygon([at(t, -w) for t, w in zip(T, W)] + [at(t, 0) for t in T[::-1]], fill=(*[int(v * .90) for v in c], 255))
                d.line([at(0, 0), at(.5, 0), at(.96, 0)], fill=(*[int(min(255, v * 1.20)) for v in c], 255), width=4)
        S.paste(C, (cell % 2 * N, cell // 2 * N))
    a = np.asarray(S.resize((2048, 2048), Image.LANCZOS)).astype('f'); rgb, al = a[..., :3], a[..., 3:] / 255
    # Colour is pushed out into the gaps, or smaller versions of the picture would get dark rims
    acc, w = rgb * al, al.copy(); out = np.where(al > .5, rgb, 0); have = al > .5
    for k in range(7):
        s = 2 ** (k + 1); f = lambda q: np.asarray(Image.fromarray(q).resize((2048 // s,) * 2, Image.BOX).resize((2048, 2048), Image.BILINEAR)); cw = f(w[..., 0])[..., None]; c = np.stack([f(acc[..., i]) for i in range(3)], -1); fill = ~have & (cw > 1e-3); out = np.where(fill, c / np.maximum(cw, 1e-3), out); have |= fill
    out = np.where(have, out, acc.sum((0, 1)) / max(w.sum(), 1)); return np.uint8(np.clip(np.concatenate([out, al * 255], -1), 0, 255))

# ---- A tree: x and y across, z up ----
def tube(pts, rad, seg):
    """Tapered tube along points; returns triangles, normals, coordinates for the bark."""
    pts = np.asarray(pts, float); n = len(pts); T = unit(np.gradient(pts, axis=0)); e1 = unit(np.cross(T, np.where(np.abs(T[:, 2:]) > .9, [[1., 0, 0]], [[0, 0, 1.]]))); e2 = np.cross(T, e1); A = np.arange(seg + 1) * TAU / seg; D = np.cos(A)[None, :, None] * e1[:, None] + np.sin(A)[None, :, None] * e2[:, None]; R = pts[:, None] + D * np.asarray(rad)[:, None, None]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    P, N, U = [], [], []
    for i in range(n - 1):
        for k in range(seg):
            q = [(i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k)]; uv = lambda a: (a[1] / seg * max(1, round(rad[0] * 9)), s[a[0]] * .62)
            for t in ((0, 1, 2), (0, 2, 3)): P.append([R[q[j]] for j in t]); N.append([D[q[j]] for j in t]); U.append([uv(q[j]) for j in t])
    return P, N, U
class Tree:
    def __init__(self, H, seed, crown, first, wide, thick=.017, lean=.02, arms=13, subs=5, clumps=1.0, card=.62, droop=0., spread=(.35, 1.0), up=.55, flat=1.0, open_=.0, bush=False):
        """`crown`: middle and half height as shares of H. `first`: where the lowest branch leaves. `wide`: half width of the crown in metres. `open_`: how far clumps stay apart, 0 one closed crown."""
        r = self.r = np.random.default_rng(seed); self.H = H; self.wood = []; cz, ch = crown[0] * H, crown[1] * H; a0 = r.uniform(0, TAU); L0 = lean * H; self.lump = [(r.normal(size=3), r.uniform(.10, .26)) for _ in range(7)]
        trunk = lambda t: np.array([math.cos(a0) * L0 * t ** 1.5 + .012 * H * math.sin(t * 7 + a0), math.sin(a0) * L0 * t ** 1.5 + .012 * H * math.cos(t * 6 + a0) - .012 * H, H * .93 * t - .2 * (t == 0)])
        ts = np.linspace(0, 1, 11); r0 = thick * H; self.wood.append((0, np.array([trunk(t) for t in ts]), r0 * (1 - ts) ** .8 + .012 + r0 * .55 * np.exp(-ts * 26)))
        size = lambda v: 1 + sum(k * max(0, float(unit(v) @ unit(q))) ** 3 for q, k in self.lump) - .12
        tips = []
        for i in range(arms):
            u = (i + .5) / arms; t = first + (.96 - first) * u ** .85; p = trunk(t); az = a0 + i * 2.39996 + r.uniform(-.35, .35); zz = (p[2] - cz) / ch
            el = spread[0] + (spread[1] - spread[0]) * u + r.uniform(-.12, .12); d = np.array([math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)])
            # as long as the crown is wide in that direction
            far = 0.
            for q in np.linspace(.2, wide * 1.7, 34):
                v = (p + d * q - np.array([trunk(crown[0])[0], trunk(crown[0])[1], cz])) / np.array([wide, wide, ch]); far = q if np.linalg.norm(v) < size(v) else far
            far = max(far, wide * .30) * r.uniform(.80, 1.0); side = np.array([-math.sin(az), math.cos(az), 0]); w1 = r.uniform(-.14, .14)
            arm = lambda q, d=d, far=far, side=side, w1=w1, p=p: p + d * far * q + side * far * w1 * math.sin(q * 3) + np.array([0, 0, far * (.16 * q * q * up * 2 - droop * q * q)])
            r1 = r0 * (1 - t) ** .8 * .62 + .018; qs = np.linspace(0, 1, 7); self.wood.append((1, np.array([arm(q) for q in qs]), r1 * (1 - qs) ** .7 + .010)); tips += [(arm(1.0), d, 1.), (arm(.80), d, .8), (arm(.58), d, .55)]
            for j in range(subs):
                q = .30 + .62 * (j + r.uniform(.2, .8)) / subs; s = arm(q); a2 = (1 if j % 2 else -1) * r.uniform(.5, 1.15); d2 = unit(np.array([math.cos(az + a2) * math.cos(el * .7), math.sin(az + a2) * math.cos(el * .7), math.sin(el * .7) + r.uniform(-.10, .38)])); l2 = far * (.60 - .32 * q) * r.uniform(.8, 1.2)
                e = lambda k, s=s, d2=d2, l2=l2: s + d2 * l2 * k + np.array([0, 0, l2 * (.10 * k * k - droop * 1.3 * k * k)]); ks = np.linspace(0, 1, 4); self.wood.append((2, np.array([e(k) for k in ks]), r1 * .42 * (1 - q * .5) * (1 - ks) ** .7 + .007)); tips += [(e(1.0), d2, .95), (e(.72), d2, .75), (e(.42), d2, .5)] if not open_ else [(e(.95), d2, .9), (e(.62), d2, .55)]
        for k in range(3): tips.append((trunk(.93 + .03 * k) + np.array([0, 0, .03 * H * k]), np.array([0, 0, 1.]), .8))
        if bush: tips += [(np.array([math.cos(a) * wide * q, math.sin(a) * wide * q, H * z]), np.array([math.cos(a), math.sin(a), .2]), .8) for a, q, z in zip(r.uniform(0, TAU, 16), r.uniform(.25, .85, 16), r.uniform(.05, .26, 16))]
        # Clumps round the ends of the branches
        self.c = np.array([trunk(crown[0])[0], trunk(crown[0])[1], cz]); self.ext = np.array([wide, wide, ch]); self.tips = tips; self.card = card; self.cr = clumps; self.flat = flat; self.droop = droop; self.wide = wide; self.open_ = open_; self.bush = bush
    def leaves(self, n, grow):
        """n cards: middle, two half axes, normal, shade, which picture."""
        r = np.random.default_rng(77 + n); w = np.array([t[2] for t in self.tips]); pick = r.choice(len(self.tips), n, p=w / w.sum()); P0 = np.array([t[0] for t in self.tips]); R = self.wide * (.25 if not self.open_ else .21) * self.cr
        sizes = np.random.default_rng(9).uniform(.62, 1.35, len(self.tips))[pick][:, None]; off = r.normal(size=(n, 3)); off *= np.minimum(1, 1.75 / np.maximum(np.linalg.norm(off, axis=1, keepdims=True), 1e-6)); off = off * .66 * R * sizes * np.array([1, 1, .74 * self.flat]); C = P0[pick] + off; keep = C[:, 2] > (.25 if self.bush else self.H * .10); C[~keep, 2] = self.H * .12
        rel = (C - self.c) / self.ext; far = np.linalg.norm(rel, axis=1); out = unit(rel / self.ext) * .62 + unit(off) * .55 + np.array([0, 0, .30]); out = unit(out)
        face = unit(out + r.normal(size=(n, 3)) * .55); up = np.array([0, 0, 1.]) - face * face[:, 2:]; spin = r.uniform(-1.0, 1.0, n)[:, None]; up = unit(up + np.cross(face, unit(up)) * spin)
        if self.droop > .15: up = -unit(up * .4 + np.array([0, 0, 1.]) - face * face[:, 2:])
        side = np.cross(up, face); s = self.card * grow * r.uniform(.78, 1.22, n)[:, None]
        inner = np.clip(np.linalg.norm(off, axis=1) / (R * .9), 0, 1); shade = np.clip((.30 + .70 * np.clip(far, 0, 1.05) ** 1.7) * (.55 + .45 * inner) * (.78 + .22 * np.clip((C[:, 2] - self.c[2]) / self.ext[2] * .5 + .5, 0, 1)), .10, 1)
        return C, side * s, up * s, unit(out * .8 + face * .35 * np.sign((face * out).sum(1, keepdims=True))), shade, np.clip(far, 0, 1), r.integers(0, 4, n), r.random(n) < .5
def boxes(sheet):
    """How far the twig reaches in each of the four pictures of a sheet, in the units of a card (-1 to 1): left, right, bottom, top. What lies outside is empty, and nobody has to look it up."""
    h = sheet.shape[0] // 2; out = []
    for k in range(4): y, x = np.nonzero(sheet[k // 2 * h:(k // 2 + 1) * h, k % 2 * h:(k % 2 + 1) * h, 3] > 40); out.append([(x.min() - 8) / h - .5, (x.max() + 9) / h - .5, .5 - (y.max() + 9) / h, .5 - (y.min() - 8) / h])
    return np.clip(np.array(out) / .488, -1, 1)
def soup_leaves(T, n, grow):
    C, X, Y, N, S, F, K, M = T.leaves(n, grow); b = T.box[K]; x0, x1 = np.where(M, -b[:, 1], b[:, 0]), np.where(M, -b[:, 0], b[:, 1]); qx, qy = np.stack([x0, x1, x1, x0], 1), np.stack([b[:, 2], b[:, 2], b[:, 3], b[:, 3]], 1); V = C[:, None] + X[:, None] * qx[..., None] + Y[:, None] * qy[..., None] + N[:, None] * (.10 * qy * np.linalg.norm(X, axis=1)[:, None])[..., None]
    u = np.where(M[:, None], -qx, qx) * .488 + .5; v = .5 - qy * .488; UV = np.stack([(u + (K % 2)[:, None]) / 2, (v + (K // 2)[:, None]) / 2], -1); hz = np.clip(V[..., 2] / T.H, 0, 1); col = np.stack([np.broadcast_to(S[:, None], hz.shape), np.broadcast_to(np.clip(F, .1, 1)[:, None], hz.shape), hz, np.ones_like(hz)], -1)
    I = (np.arange(n)[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel(); return V.reshape(-1, 3), np.repeat(N, 4, 0), UV.reshape(-1, 2), col.reshape(-1, 4), I
def soup_wood(T, segs, orders, step=1):
    P, N, U = [], [], []
    for o, pts, rad in T.wood:
        if o >= orders: continue
        k = step if o == 0 else step * (2 if o == 1 and step > 1 else 1); sel = np.unique(np.r_[np.arange(0, len(pts), k), len(pts) - 1]); a, b, c = tube(pts[sel], rad[sel], segs[o]); P += a; N += b; U += c
    P, N, U = np.array(P, 'f').reshape(-1, 3), np.array(N, 'f').reshape(-1, 3), np.array(U, 'f').reshape(-1, 2); key = np.round(np.c_[P, U, N], 3); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P, N, U = P[first], N[first], U[first]
    low = np.clip(P[:, 2] / T.H, 0, 1); far = np.clip(np.linalg.norm((P - T.c) / T.ext, axis=1), 0, 1); inside = (P[:, 2] > T.c[2] - T.ext[2] * .8); C = np.stack([np.where(inside, .45 + .4 * far, .92), np.clip(np.hypot(P[:, 0], P[:, 1]) / 4, 0, 1) * .6, low, np.ones(len(P))], -1); return P, N, U, C, inv.reshape(-1)

# ---- Files ----
def glb(path, meshes):
    """meshes: name -> (points, normals, uv, colour, triangles), z up here, y up in the file."""
    B, views, accs, nodes, ms = bytearray(), [], [], [], []
    def put(a, typ, comp, target, mm=False, unit=False):
        while len(B) % 4: B.append(0)
        raw = a.tobytes(); views.append(dict(buffer=0, byteOffset=len(B), byteLength=len(raw), target=target)); B.extend(raw); q = dict(bufferView=len(views) - 1, componentType=comp, count=len(a) if typ != 'SCALAR' else a.size, type=typ)
        if unit: q['normalized'] = True
        if mm: q |= dict(min=a.min(0).tolist(), max=a.max(0).tolist())
        accs.append(q); return len(accs) - 1
    for name, (P, N, U, C, I) in meshes.items():
        t = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1).astype('<f4'); ms.append(dict(name=name, primitives=[dict(attributes=dict(POSITION=put(t(P), 'VEC3', 5126, 34962, True), NORMAL=put(t(N), 'VEC3', 5126, 34962), TEXCOORD_0=put(U.astype('<f4'), 'VEC2', 5126, 34962), COLOR_0=put(np.round(np.clip(C, 0, 1) * 65535).astype('<u2'), 'VEC4', 5123, 34962, unit=True)), indices=put(I.astype('<u4'), 'SCALAR', 5125, 34963), material=0)])); nodes.append(dict(name=name, mesh=len(ms) - 1))
    j = json.dumps(dict(asset=dict(version='2.0', generator='groves.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=ms, materials=[dict(name='tree')], accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(B))])).encode(); j += b' ' * (-len(j) % 4); B += b'\0' * (-len(B) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B))

# ---- Pictures of the trees from eight sides ----
@njit(cache=True, fastmath=True)
def draw(X, Y, Z, U, V, A, tex, tw, th, isleaf, W, H, rgb, nor, zb, NX, NY):
    for t in range(X.shape[0]):
        x0, x1, x2 = X[t, 0], X[t, 1], X[t, 2]; y0, y1, y2 = Y[t, 0], Y[t, 1], Y[t, 2]; den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-6: continue
        for py in range(max(0, int(min(y0, y1, y2))), min(H - 1, int(max(y0, y1, y2)) + 1) + 1):
            for px in range(max(0, int(min(x0, x1, x2))), min(W - 1, int(max(x0, x1, x2)) + 1) + 1):
                a = ((y1 - y2) * (px + .5 - x2) + (x2 - x1) * (py + .5 - y2)) / den; b = ((y2 - y0) * (px + .5 - x2) + (x0 - x2) * (py + .5 - y2)) / den; c = 1 - a - b
                if a < 0 or b < 0 or c < 0: continue
                z = a * Z[t, 0] + b * Z[t, 1] + c * Z[t, 2]
                if z <= zb[py, px]: continue
                u = a * U[t, 0] + b * U[t, 1] + c * U[t, 2]; v = a * V[t, 0] + b * V[t, 1] + c * V[t, 2]; i = int(u * tw) % tw; j = int(v * th) % th
                if isleaf and tex[j, i, 3] < 105: continue
                zb[py, px] = z; s = a * A[t, 0] + b * A[t, 1] + c * A[t, 2]
                for k in range(3): rgb[py, px, k] = tex[j, i, k]
                nor[py, px, 0] = a * NX[t, 0] + b * NX[t, 1] + c * NX[t, 2]; nor[py, px, 1] = a * NY[t, 0] + b * NY[t, 1] + c * NY[t, 2]; nor[py, px, 2] = s; rgb[py, px, 3] = 255
def picture(T, twig, bark, n, grow):
    q = 4; W, H = 256 * q, 512 * q; P, N, U, C, I = soup_leaves(T, n, grow); p2, n2, u2, c2, i2 = soup_wood(T, (8, 5, 4), 3); r = max(np.percentile(np.hypot(P[:, 0], P[:, 1]), 99.8) * 1.03, 1); tall = max(max(P[:, 2].max(), T.H) * 1.03, r * 4); half = tall / 4; A, Nn = [], []
    top = float(P[:, 2].max()); lum = np.array([.3, .6, .1]); small = np.asarray(Image.fromarray(twig).resize((512, 512), Image.BOX))
    for v in range(8):
        th = v / 8 * TAU; right = np.array([math.cos(th), math.sin(th), 0]); to = np.array([math.sin(th), -math.cos(th), 0]); rgb = np.zeros((H, W, 4), 'f4'); nor = np.zeros((H, W, 3), 'f4'); zb = np.full((H, W), -1e9, 'f4')
        for (p, nn, uu, cc, ii, tex, leaf) in ((p2, n2, u2, c2, i2, bark, False), (P, N, U, C, I, small, True)):
            sx = (p @ right / (2 * half) + .5) * W; sy = (1 - (p[:, 2] + .02 * T.H) / tall) * H; z = p @ to; f = lambda a: a[ii].reshape(-1, 3).astype('f8'); draw(f(sx), f(sy), f(z), f(uu[:, 0]), f(uu[:, 1]), f(cc[:, 0]), tex.astype('f4'), tex.shape[1], tex.shape[0], leaf, W, H, rgb, nor, zb, f(nn @ right), f(nn[:, 2]))
        al = rgb[..., 3] / 255; box = lambda a: a.reshape(512, q, 256, q, -1).mean((1, 3)); w = np.maximum(box(al[..., None]), 1e-4)
        # What lies behind other leaves is darker: depth against the front of its surroundings
        zf = np.where(al > 0, zb, -9e8); near = zf[::q, ::q]; g = np.where(near > -1e8, near, np.nan)
        import scipy.ndimage as nd
        fill = np.where(np.isnan(g), -99, g); front = nd.maximum_filter(fill, 13); back = np.clip((front - fill) / max(.8, T.wide * .75), 0, 1); dark = np.repeat(np.repeat(1 - .42 * back, q, 0), q, 1)
        c = box(rgb[..., :3] * al[..., None]) / w; n3 = np.stack([nor[..., 0] * .5 + .5, nor[..., 1] * .5 + .5, np.clip(nor[..., 2] * dark, 0, 1)], -1); m = box(n3 * al[..., None]) / w; A.append(np.concatenate([c, box(al[..., None]) * 255], -1)); Nn.append(np.concatenate([m * 255, box(al[..., None]) * 255], -1))
    return A, Nn, dict(h=tall, w=2 * half, H=T.H)
def bleed(a):
    al = a[..., 3:] / 255; acc = a[..., :3] * al; w = al.copy(); out = np.where(al > .5, a[..., :3], 0); have = al > .5; h, W = a.shape[:2]
    for k in range(6):
        s = 2 ** (k + 1); f = lambda q: np.asarray(Image.fromarray(q.astype('f')).resize((max(1, W // s), max(1, h // s)), Image.BOX).resize((W, h), Image.BILINEAR)); cw = f(w[..., 0])[..., None]; c = np.stack([f(acc[..., i]) for i in range(3)], -1); fill = ~have & (cw > 1e-3); out = np.where(fill, c / np.maximum(cw, 1e-3), out); have |= fill
    return np.uint8(np.clip(np.concatenate([np.where(have, out, acc.sum((0, 1)) / max(w.sum(), 1)), a[..., 3:]], -1), 0, 255))

# ---- The groves: which twig hangs in which slot, and how the trees in it are built ----
B = lambda **k: dict(first=.20, crown=(.60, .42), wide=4.6, arms=17, subs=6, card=.60) | k
GROVES = {
    # Oak and beech with maple between them, thick undergrowth. The conifers in their midst are the firs of the first forest
    'touge': dict(twigs={'spruce': ('beech', (142, 172, 92), .07), 'larch': ('maple', (150, 174, 88), .08)}, bark=(150, 136, 118), trees={
        'spruce': [B(first=.05, crown=(.50, .50), wide=3.5, thick=.011, arms=14, subs=5, card=.62, spread=(.55, 1.15), bush=True), B(first=.04, crown=(.48, .50), wide=3.7, thick=.010, arms=14, subs=5, card=.64, spread=(.35, 1.1), bush=True), B(first=.03, crown=(.50, .52), wide=2.7, thick=.010, arms=12, subs=4, card=.52, spread=(.4, 1.1), bush=True)],
        'pine': [B(first=.30, crown=(.64, .37), wide=5.0, open_=.32), B(first=.18, crown=(.58, .43), wide=4.6, open_=.32), B(first=.25, crown=(.61, .40), wide=4.9, open_=.32)],
        'tall': [B(first=.34, crown=(.66, .35), wide=4.4, lean=.05, open_=.30), B(first=.24, crown=(.60, .41), wide=4.7, lean=.03, open_=.30), B(first=.20, crown=(.58, .43), wide=3.9, open_=.30)],
        'larch': [B(first=.26, crown=(.62, .39), wide=5.1, spread=(.15, .95), flat=.62, open_=.28), B(first=.20, crown=(.58, .42), wide=5.0, spread=(.10, .95), flat=.62, open_=.28), B(first=.16, crown=(.56, .44), wide=4.3, spread=(.10, .9), flat=.62, open_=.28)]}),
    # Aleppo pines with clouds of long needles, grey olives, dense thorny scrub
    'hellas': dict(twigs={'spruce': ('oak', (138, 148, 100), .09), 'larch': ('needles', (158, 174, 98), .05)}, bark=(158, 134, 112), trees={
        'spruce': [B(first=.03, crown=(.46, .50), wide=4.6, thick=.010, arms=15, subs=5, card=.70, spread=(.25, 1.1), bush=True), B(first=.02, crown=(.44, .50), wide=4.4, thick=.010, arms=15, subs=5, card=.70, spread=(.15, 1.0), bush=True), B(first=.02, crown=(.46, .52), wide=3.4, thick=.010, arms=13, subs=4, card=.60, spread=(.2, 1.1), bush=True)],
        'pine': [B(first=.32, crown=(.68, .33), wide=4.6, twig='larch', open_=.4, lean=.07), B(first=.26, crown=(.64, .36), wide=4.3, twig='larch', open_=.4, lean=.09), B(first=.30, crown=(.66, .34), wide=4.6, twig='larch', open_=.4, lean=.06)],
        'tall': [B(first=.14, crown=(.56, .42), wide=6.2, thick=.026, lean=.06, spread=(.25, 1.0)), B(first=.14, crown=(.56, .42), wide=6.0, thick=.028, lean=.08, spread=(.25, 1.0)), B(first=.12, crown=(.55, .44), wide=5.0, thick=.030, lean=.05, spread=(.3, 1.0))],
        'larch': [B(first=.34, crown=(.69, .32), wide=4.5, open_=.5, lean=.09, card=.70, arms=13, spread=(.10, 1.0)), B(first=.27, crown=(.64, .36), wide=4.6, open_=.5, lean=.12, card=.70, arms=13, spread=(.10, 1.0)), B(first=.22, crown=(.62, .38), wide=3.9, open_=.5, lean=.10, card=.64, arms=12, spread=(.10, 1.0))]}),
    # Birches without leaves; everything else is the first forest, under snow
    'midvinter': dict(twigs={'larch': ('birch', (0, 0, 0), 0)}, bark=(236, 232, 226), trees={
        'larch': [B(first=.26, crown=(.62, .40), wide=3.0, thick=.0105, arms=22, subs=5, card=.70, droop=.22, spread=(.70, 1.25), up=.8, cards=.09), B(first=.22, crown=(.60, .42), wide=3.0, thick=.0110, arms=21, subs=5, card=.68, droop=.24, spread=(.65, 1.2), up=.8, cards=.09), B(first=.18, crown=(.58, .44), wide=2.4, thick=.0115, arms=18, subs=5, card=.58, droop=.22, spread=(.65, 1.2), up=.8, cards=.09)]}),
}
if __name__ == '__main__':
    g = sys.argv[1]; G = GROVES[g]; os.makedirs('.cache', exist_ok=True); twigs = {}
    for slot, (kind, col, vary) in G['twigs'].items(): twigs[slot] = twig_sheet(kind, col, vary, 5 + len(slot)); im = Image.fromarray(twigs[slot], 'RGBA'); im.save(f'{OUT}{g}_{slot}_twig.webp', quality=88, method=4); print(slot, kind, 'covers %.2f' % (twigs[slot][..., 3] > 105).mean(), os.path.getsize(f'{OUT}{g}_{slot}_twig.webp') // 1024, 'kB')
    base = np.asarray(Image.open(OUT + 'bark.jpg').convert('RGB').resize((256, 256))).astype('f'); base = base.mean(-1, keepdims=True); bark = np.concatenate([np.clip(base / base.mean() * np.array(G['bark']) * .82, 0, 255), np.full((256, 256, 1), 255, 'f')], -1)
    if g == 'midvinter': r = np.random.default_rng(4); bark[..., :3] = np.array(G['bark']); [bark.__setitem__((slice(int(y), int(y) + int(r.integers(2, 6))), slice(int(x), int(x) + int(r.integers(20, 90)))), np.array([58, 52, 50, 255])) for x, y in r.integers(0, 250, (46, 2))]
    meta = json.load(open(OUT + 'imp.json')); A = np.asarray(Image.open(OUT + 'imp.webp').convert('RGBA')).copy(); N = np.asarray(Image.open(OUT + 'imp_n.webp').convert('RGB')).copy()
    for slot, specs in G['trees'].items():
        meshes = {}
        for l, spec in zip('abc', specs):
            spec = dict(spec); tw = spec.pop('twig', slot if slot in twigs else 'spruce'); share = spec.pop('cards', 1.0); name = f'{slot}_{l}'; T = Tree(HEIGHT[name], spec.pop('seed', 100 + 7 * KINDS.index(name)), **spec); T.box = boxes(twigs[tw]); full = int((4300 if slot != 'spruce' else 2700) * share)
            a, n, m = picture(T, twigs[tw], bark, full, 1.0); row = KINDS.index(name); meta[name] = dict(row=row, **{k: float(v) for k, v in m.items()})
            for v in range(8): A[row * 512:(row + 1) * 512, v * 256:(v + 1) * 256] = bleed(a[v]); N[row * 512:(row + 1) * 512, v * 256:(v + 1) * 256] = bleed(n[v])[..., :3]
            if slot == 'pine': continue
            few = int(full * .34) if g != 'midvinter' else int(full * .5); meshes[f'{name}_L0_wood'] = soup_wood(T, (8, 5, 3), 3); meshes[f'{name}_L0_leaf'] = soup_leaves(T, full, 1.0); meshes[f'{name}_L1_wood'] = soup_wood(T, (5, 3, 3), 2, 2); meshes[f'{name}_L1_leaf'] = soup_leaves(T, few, 1.52)
            print(name, {k.split('_', 2)[2]: len(v[4]) // 3 for k, v in meshes.items() if k.startswith(name)}, flush=True)
        if meshes: glb(f'{OUT}{g}_{slot}.glb', meshes)
    Image.fromarray(A, 'RGBA').save(f'{OUT}imp_{g}.webp', quality=86, method=4); Image.fromarray(N, 'RGB').save(f'{OUT}imp_{g}_n.webp', quality=86, method=4); json.dump(meta, open(f'{OUT}imp_{g}.json', 'w')); print([(f, os.path.getsize(OUT + f) // 1024) for f in sorted(os.listdir(OUT)) if g in f])
    if len(sys.argv) > 2: # everything side by side, to look at
        S = Image.new('RGB', (2048, 0 + 512 * 3), (150, 170, 190)); rows = [KINDS.index(f'{s}_{l}') for s in G['trees'] for l in 'abc'][:12]
        for i, r in enumerate(rows): im = Image.fromarray(np.uint8(np.clip(np.concatenate([A[r * 512:(r + 1) * 512, :256, :3] * (N[r * 512:(r + 1) * 512, :256, 2:] / 255. * .9 + .1), A[r * 512:(r + 1) * 512, :256, 3:]], -1), 0, 255)), 'RGBA'); S.paste(im, (i % 8 * 256, i // 8 * 512), im)
        for i, t in enumerate(twigs.values()): im = Image.fromarray(t).resize((512, 512), Image.LANCZOS); S.paste(im, (i * 520, 1024), im)
        S.save(sys.argv[2])
