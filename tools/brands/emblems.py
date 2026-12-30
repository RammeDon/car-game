"""The emblems of the five car makers as plain polygons: one source for the menu (SVG), the liveries (Pillow) and the badges on the cars (Blender).

    python tools/brands/emblems.py [preview.png]      writes tools/brands/emblems.json; tools/brands/words.py makes what the menu needs of it

Every emblem lies in a box from -1 to 1, x to the right, y up. Own drawings.
"""
import json, math, os, sys
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import unary_union

TOP = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
def curve(pts, n=10, closed=False):
    """Smooth line through points (Catmull-Rom)."""
    P = list(pts); m = len(P); out = []; g = (lambda i: P[i % m]) if closed else (lambda i: P[max(0, min(m - 1, i))])
    for i in range(m if closed else m - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for k in range(n):
            t = k / n; out.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return out if closed else out + [P[-1]]
def blade(pts, widths, n=12):
    """A stroke whose width changes along its way, smooth, with pointed ends where the width is 0."""
    c = curve(pts, n); m = len(c); W = curve([(i, w) for i, w in enumerate(widths)], max(2, round((m - 1) / (len(widths) - 1)))) ; w = [max(0.0, W[min(len(W) - 1, round(i * (len(W) - 1) / (m - 1)))][1]) / 2 for i in range(m)]; L, R = [], []
    for i in range(m):
        a, b = c[max(0, i - 1)], c[min(m - 1, i + 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; q = math.hypot(dx, dy) or 1; L.append((c[i][0] - dy / q * w[i], c[i][1] + dx / q * w[i])); R.append((c[i][0] + dy / q * w[i], c[i][1] - dx / q * w[i]))
    return Polygon(L + R[::-1]).buffer(0)
mirror = lambda g: affinity.scale(g, -1, 1, origin=(0, 0)); both = lambda g: unary_union([g, mirror(g)])
line = lambda pts, w: LineString(pts).buffer(w / 2, cap_style=2, join_style=2)

def skarv():
    """A cormorant drying its wings: the way it stands on every skerry."""
    # One wing: a bent arm with four broad feathers hanging from it, cut apart by even gaps
    out = Polygon(curve([(0.10, 0.24), (0.25, 0.50), (0.50, 0.655), (0.76, 0.60), (0.95, 0.34)], 12) + [(1.0, -0.42), (0.86, -0.20), (0.795, -0.60), (0.655, -0.30), (0.57, -0.70), (0.445, -0.34), (0.335, -0.70), (0.235, -0.30), (0.20, -0.36), (0.19, 0.0)])
    for x0, x1 in ((0.775, 0.840), (0.565, 0.630), (0.360, 0.425), (0.195, 0.215)): out = out.difference(blade([(x0, 0.40 if x0 > 0.2 else 0.24), ((x0 + x1) / 2, 0.02), (x1, -0.66)], [0.012, 0.042, 0.050]))
    body = Polygon(curve([(-0.135, 0.20), (-0.16, -0.12), (-0.115, -0.46), (0, -0.74), (0.115, -0.46), (0.16, -0.12), (0.135, 0.20), (0, 0.34)], 10, True)); tail = Polygon([(-0.10, -0.56), (0.10, -0.56), (0.155, -0.94), (0, -0.86), (-0.155, -0.94)])
    neck = blade([(0.0, 0.10), (0.085, 0.42), (-0.02, 0.62), (0.03, 0.83)], [0.27, 0.165, 0.135, 0.15]); head = Polygon(curve([(-0.10, 0.80), (-0.04, 0.93), (0.07, 0.945), (0.125, 0.86), (0.08, 0.77), (-0.02, 0.755)], 8, True)); beak = Polygon([(-0.02, 0.945), (-0.42, 0.868), (-0.455, 0.765), (-0.395, 0.800), (-0.05, 0.775)])
    return unary_union([both(out), body, tail, neck, head, beak]).difference(Point(0.0, 0.868).buffer(0.024))

def isegrim():
    """A wolf's face, cut from few flat pieces, eyes narrowed."""
    ear = Polygon([(0.30, 0.42), (0.52, 0.99), (0.80, 0.34), (0.60, 0.20)]).difference(Polygon([(0.475, 0.46), (0.545, 0.74), (0.665, 0.38), (0.575, 0.32)])); brow = Polygon([(0.03, 0.50), (0.27, 0.455), (0.57, 0.155), (0.60, -0.02), (0.20, 0.12), (0.03, 0.03)]); cheek = Polygon([(0.63, 0.165), (0.835, 0.27), (0.98, -0.06), (0.74, -0.20), (0.80, -0.40), (0.52, -0.42), (0.44, -0.56), (0.285, -0.40), (0.33, -0.17), (0.625, -0.05)])
    snout = Polygon([(0.03, -0.02), (0.185, 0.065), (0.215, -0.10), (0.285, -0.18), (0.245, -0.40), (0.185, -0.60), (0.03, -0.60)]); nose = Polygon([(0, -0.645), (0.165, -0.645), (0.13, -0.77), (0, -0.85)]); jaw = Polygon([(0.205, -0.63), (0.255, -0.47), (0.40, -0.61), (0.235, -0.90), (0.0, -1.0), (0.0, -0.895), (0.155, -0.80)])
    return both(unary_union([ear, brow, cheek, snout, nose, jaw]))

def causse():
    """The wild boar of the limestone plateau at the charge: all shoulder, bristles up, tusk forward."""
    back = [(-0.42, 0.34), (-0.36, 0.60), (-0.255, 0.445), (-0.20, 0.715), (-0.085, 0.525), (-0.02, 0.765), (0.095, 0.545), (0.185, 0.725), (0.265, 0.500), (0.375, 0.610), (0.425, 0.395)]
    top = curve([(-0.985, -0.215), (-0.86, -0.045), (-0.66, 0.095), (-0.525, 0.225)], 8) + [(-0.60, 0.545), (-0.42, 0.34)] + back[1:] + curve([(0.425, 0.395), (0.66, 0.270), (0.80, 0.060), (0.815, -0.150)], 8)
    tail = blade([(0.79, 0.10), (0.90, 0.13), (0.965, 0.02), (0.945, -0.10)], [0.05, 0.05, 0.045, 0.02])
    legs = [(0.79, -0.30), (0.955, -0.60), (0.905, -0.865), (0.785, -0.865), (0.800, -0.655), (0.625, -0.445), (0.545, -0.60), (0.385, -0.865), (0.255, -0.865), (0.345, -0.60), (0.305, -0.415), (0.02, -0.455), (-0.10, -0.595), (0.005, -0.865), (-0.125, -0.865), (-0.285, -0.580), (-0.315, -0.505), (-0.445, -0.635), (-0.655, -0.800), (-0.735, -0.725), (-0.545, -0.560), (-0.475, -0.395)]
    jaw = curve([(-0.475, -0.395), (-0.62, -0.425), (-0.80, -0.445), (-0.93, -0.430)], 6); shape = unary_union([Polygon(top + legs + jaw).buffer(0), tail]); tusk = blade([(-0.715, -0.40), (-0.835, -0.30), (-0.850, -0.12), (-0.775, 0.055)], [0.12, 0.100, 0.070, 0.0])
    cut = [tusk.buffer(0.032), Polygon([(-0.565, 0.065), (-0.435, 0.105), (-0.395, 0.045), (-0.50, 0.018)]), blade([(-0.43, 0.30), (-0.27, 0.02), (-0.30, -0.24), (-0.455, -0.40)], [0.0, 0.040, 0.040, 0.0]), Polygon([(-0.535, 0.275), (-0.575, 0.435), (-0.472, 0.325)]), blade([(0.47, 0.30), (0.36, 0.02), (0.40, -0.24), (0.55, -0.40)], [0.0, 0.038, 0.038, 0.0])]
    return unary_union([shape.difference(unary_union(cut)), tusk])

def oroshi():
    """Wind that falls down a mountain: the peak above, three gusts below."""
    peak = Polygon([(-0.98, -0.20), (-0.16, 0.93), (0.10, 0.56), (0.235, 0.735), (0.93, -0.20), (0.64, -0.20), (0.235, 0.345), (0.095, 0.16), (-0.165, 0.525), (-0.69, -0.20)]); gusts = []
    for i, (y, x1, l) in enumerate([(-0.34, 0.985, 0.0), (-0.57, 0.80, 0.16), (-0.80, 0.56, 0.34)]): gusts.append(unary_union([blade([(-0.86 + l * 0.62, y + 0.075), (-0.40 + l * 0.4, y - 0.035), (0.05 + l * 0.2, y + 0.030), (x1 - 0.18, y - 0.01), (x1, y + 0.075)], [0.0, 0.115, 0.125, 0.115, 0.0])]))
    slope = blade([(-0.165, 0.40), (-0.10, 0.16), (0.075, -0.05), (0.37, -0.165)], [0.0, 0.085, 0.10, 0.0]); return unary_union([peak, slope, *gusts])

def harlan():
    """A rattlesnake on its own coils, neck drawn back like a bow, the rattle up: it warns once."""
    def turn(half, x, y, w, lean, sag): return LineString(curve([(x - half + w / 2, y + lean), (x - half * .5, y + lean * .55 - sag * .75), (x, y - sag), (x + half * .5, y - lean * .55 - sag * .75), (x + half - w / 2, y - lean)], 10)).buffer(w / 2, 5)
    diamond = lambda x, y, a, b: Polygon([(x - a, y), (x, y + b), (x + a, y), (x, y - b)])
    # Two turns of the body, each lying on the next, cut apart by an even gap; diamonds on its back
    low = turn(.975, 0, -.735, .335, .022, .055).difference(unary_union([diamond(x, -.785 - .040 * abs(x) ** 2 - .024 * x, .150, .098) for x in (-.56, 0, .56)])); mid = turn(.790, .010, -.335, .300, -.022, .050).difference(unary_union([diamond(x, -.380 + .06 * abs(x) ** 2 + .026 * x, .120, .080) for x in (-.42, .02, .46)]))
    neck = blade([(.52, -.055), (.22, -.020), (-.085, .010), (-.065, .165), (.155, .315), (.270, .515), (.155, .690), (-.06, .745)], [.0, .165, .235, .250, .250, .245, .230, .210], 12)
    # Head in profile: heavy cheek, flat brow, mouth wide open
    head = Polygon(curve([(.135, .885), (-.05, .985), (-.27, .975)], 6)[:-1] + curve([(-.27, .975), (-.54, .925), (-.79, .815), (-.850, .720)], 6) + [(-.805, .655), (-.57, .700), (-.37, .672), (-.245, .585), (-.335, .490), (-.56, .425), (-.725, .405), (-.735, .335), (-.57, .285)] + curve([(-.57, .285), (-.30, .310), (-.06, .425), (.08, .585), (.17, .72)], 6))
    fang = Polygon([(-.725, .685), (-.590, .715), (-.690, .455)]); eye = Polygon([(-.47, .855), (-.275, .805), (-.300, .735), (-.425, .775)])
    # The rattle: five beads, each smaller than the last, standing straight up on the right
    beads = []; y = -.085
    for i in range(5): w = .215 - .024 * i; h = .172 - .012 * i; x = .735 + .030 * i - .004 * i * i; beads.append(Polygon([(x - w * .66, y), (x + w * .66, y), (x + w, y + h * .42), (x + w * .62, y + h), (x - w * .62, y + h), (x - w, y + h * .42)])); y += h + .046
    return unary_union([low, mid, unary_union([neck, head]).buffer(.016).buffer(-.016).difference(eye), fang, *beads])

EMBLEMS = dict(skarv=skarv(), isegrim=isegrim(), causse=causse(), oroshi=oroshi(), harlan=harlan())
def rings(g):
    parts = sorted((g.geoms if isinstance(g, MultiPolygon) else [g]), key=lambda p: -p.area); return [dict(out=[[round(x, 4), round(y, 4)] for x, y in p.simplify(0.0012).exterior.coords[:-1]], holes=[[[round(x, 4), round(y, 4)] for x, y in h.coords[:-1]] for h in p.simplify(0.0012).interiors]) for p in parts if p.area > 2e-4]
def path(rs): return ''.join('M' + 'L'.join(f'{x * 100:.1f} {-y * 100:.1f}' for x, y in r) + 'Z' for p in rs for r in [p['out'], *p['holes']])
if __name__ == '__main__':
    json.dump({k: rings(g) for k, g in EMBLEMS.items()}, open(f'{TOP}/tools/brands/emblems.json', 'w'), separators=(',', ':'))
    if len(sys.argv) > 1:
        from PIL import Image, ImageDraw
        S = 520; im = Image.new('RGB', (S * len(EMBLEMS), S + 150), (12, 13, 15)); d = ImageDraw.Draw(im); col = dict(skarv=(242, 201, 60), isegrim=(206, 214, 222), causse=(232, 92, 40), oroshi=(226, 44, 52), harlan=(255, 194, 26))
        for i, (k, g) in enumerate(EMBLEMS.items()):
            for sc, ox, oy in ((200, S * i + S / 2, S / 2), (34, S * i + 120, S + 70), (16, S * i + 220, S + 70), (9, S * i + 280, S + 70)):
                for p in rings(g):
                    d.polygon([(ox + x * sc, oy - y * sc) for x, y in p['out']], fill=col[k])
                    for h in p['holes']: d.polygon([(ox + x * sc, oy - y * sc) for x, y in h], fill=(12, 13, 15))
        im.save(sys.argv[1])
    print({k: (len(rings(g)), sum(len(p['out']) for p in rings(g)), [round(v, 2) for v in g.bounds]) for k, g in EMBLEMS.items()})
