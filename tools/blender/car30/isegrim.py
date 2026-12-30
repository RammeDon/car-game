"""What every car of the maker Isegrim carries: the emblem as a raised badge, the lettering of the maker, the drawn emblem for liveries.
Parts are built flat, x to the right and y up as one reads them, z towards the reader; place() puts them on the car. Needs no bpy but mathutils for the raised parts."""
import json, math, os
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); EMBLEM = json.load(open(os.path.join(HERE, '..', '..', 'brands', 'emblems.json')))['isegrim']
FONT = '.cache/fonts/barlow-condensed-800.ttf'   # tight, as the brand book wants it

def raised(outs, z0, z1, bevel=.0):
    """Flat shapes, each a list of rings (the first one outside, the others holes), as raised pieces with a small chamfer."""
    from carlib import Soup, fix, cat; from mathutils.geometry import tessellate_polygon
    T, N = [], []
    for rings in outs:
        R = []
        for i, q in enumerate(rings):
            q = np.asarray(q, float); a = .5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]); q = q if (a > 0) == (i == 0) else q[::-1]; d = np.roll(q, -1, 0) - q; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12; n = np.stack([d[:, 1], -d[:, 0]], 1); m = n + np.roll(n, 1, 0); m /= np.maximum((m * n).sum(1, keepdims=True), .45); R.append((q, q - m * bevel, n))
        flat = np.concatenate([r[1] for r in R]); top = np.array([[(*flat[i], z1) for i in t] for t in tessellate_polygon([[(*p, 0) for p in r[1]] for r in R])]); T.append(top); N.append(np.tile([0, 0, 1.], (len(top), 3, 1)))
        for q, b, n in R:
            c = np.roll(q, -1, 0), np.roll(b, -1, 0); v = lambda p, z: np.c_[p, np.full(len(p), z)]; lo, hi = (v(q, z0), v(c[0], z0)), (v(q, z1 - bevel), v(c[0], z1 - bevel)); up = (v(b, z1), v(c[1], z1))
            for (a0, a1), (b0, b1), k in ((lo, hi, 0.), (hi, up, 1.)):
                if k and not bevel: continue
                m = np.c_[n, np.full(len(n), k)]; m /= np.linalg.norm(m, axis=1, keepdims=True); m = np.repeat(m[:, None], 3, 1); T += [np.stack([a0, a1, b1], 1), np.stack([a0, b1, b0], 1)]; N += [m, m]
    T, N = np.concatenate(T), np.concatenate(N); return fix(Soup(T, N, np.zeros((len(T), 3, 2))))
def emblem(width, thick=.0022, bevel=.0006, z=0.):
    """The wolf, `width` metres wide."""
    k = width / 2; return raised([[np.array(p['out']) * k] + [np.array(h) * k for h in p['holes']] for p in EMBLEM], z, z + thick, bevel)
def outlines(text, height, font=FONT, track=0., slant=0.):
    """Letters as rings, `height` = height of the capitals, centred round the origin. Returns the shapes and the width."""
    from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen; from shapely.geometry import Polygon; from shapely.ops import unary_union
    f = TTFont(font); gs = f.getGlyphSet(); cm = f.getBestCmap(); k = height / f['OS/2'].sCapHeight; x = 0; out = []
    for ch in text:
        g = cm[ord(ch)]; pen = DecomposingRecordingPen(gs); gs[g].draw(pen); loops, cur = [], []
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'qCurveTo': pts = [cur[-1]] + list(a); c = pts[1:-1]; q = [pts[0]] + [v for i in range(len(c)) for v in (c[i], tuple((np.array(c[i]) + c[i + 1]) / 2) if i < len(c) - 1 else pts[-1])]; cur += [tuple((1 - s) ** 2 * np.array(q[i]) + 2 * s * (1 - s) * np.array(q[i + 1]) + s * s * np.array(q[i + 2])) for i in range(0, len(q) - 2, 2) for s in (.5, 1)]
            elif op == 'curveTo': b = [np.array(v) for v in (cur[-1], *a)]; cur += [tuple((1 - s) ** 3 * b[0] + 3 * s * (1 - s) ** 2 * b[1] + 3 * s * s * (1 - s) * b[2] + s ** 3 * b[3]) for s in (.33, .67, 1)]
            elif op in ('closePath', 'endPath'): loops.append(cur)
        shape = None
        for l in sorted((Polygon(l).buffer(0) for l in loops), key=lambda p: -p.area): shape = l if shape is None else shape.symmetric_difference(l)
        if shape is not None:
            for p in (shape.geoms if hasattr(shape, 'geoms') else [shape]):
                if p.area > 50: out.append([np.array(r.simplify(1.2).coords[:-1]) + [x, 0] for r in (p.exterior, *p.interiors)])
        x += gs[g].width + track
    w = x - track; m = lambda q: np.stack([(q[:, 0] - w / 2 + (q[:, 1] - f['OS/2'].sCapHeight / 2) * slant) * k, (q[:, 1] - f['OS/2'].sCapHeight / 2) * k], 1); return [[m(r) for r in s] for s in out], w * k
def letters(text, height, thick=.0025, bevel=.0004, **k): s, w = outlines(text, height, **k); return raised(s, 0, thick, bevel), w
def place(s, at, out, up=(0, 0, 1)):
    """Put a flat part on the car: `at` its middle, `out` the direction it faces, reading direction to the right as seen from outside."""
    from carlib import Soup, fix; n = np.asarray(out, float); n = n / np.linalg.norm(n); u = np.asarray(up, float); u = u - n * (u @ n); u /= np.linalg.norm(u); r = np.cross(u, n); M = np.stack([r, u, n], 1); return fix(Soup(s.P @ M.T + np.asarray(at, float), s.N @ M.T, s.U))
def draw(d, x, y, size, fill, back, K=1, mirror=False):
    """The emblem on a Pillow drawing, `size` pixels wide, middle at x, y."""
    for p in EMBLEM:
        q = lambda r: [((x + a * size / 2 * (-1 if mirror else 1)) * K, (y - b * size / 2) * K) for a, b in r]; d.polygon(q(p['out']), fill=fill)
        for h in p['holes']: d.polygon(q(h), fill=back)
