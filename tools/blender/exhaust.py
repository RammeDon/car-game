"""Exhausts for all cars: tip, tail pipe, silencer, pipe through the tunnel with flange, welds and rubber hangers, heat shields, and the
real opening for the tip in bumper or valance. Car axes as in carlib: X forward, Y left, Z up. A car needs three steps:

    import exhaust
    EX = exhaust.System(tips=[(-2.205, -.520, .290)], r=.050, slash=12,                                  # middle of every opening
                        can=((-2.075, -.470, .300), (-1.740, -.440, .300), (.105, .078)),                # rear end, front end, half width and height
                        run=[(-1.66, -.40, .285), (-1.50, -.19, .252), (-1.10, -.10, .250), (.05, 0, .245)])   # from the silencer forward
    skin = EX.pierce(skin)          # cut the opening into every surface that is in the way, give the edge a fold
    EX.build(add)                   # writes the objects exhaust, exhaust_run, muffler, heatshield, hangers, muffler_in
    EX.soot(OBJ)                    # in the export, after the light is baked: soot and heat colours in the vertex colours

EX.tailpipes() is the entry for the JSON. Objects called exhaust... get the metal that glows when hot, counted from the first tip."""
import math
import numpy as np
from carlib import *

def turnto(d):
    """Rotation that takes the x axis to direction d and keeps things upright."""
    d = np.asarray(d, float); d = d / np.linalg.norm(d); s = np.cross([0, 0, 1.], d); s = s / np.linalg.norm(s) if np.linalg.norm(s) > 1e-6 else np.array([0, 1., 0]); return np.stack([d, s, np.cross(d, s)], 1)
def place(s, p, d=(1, 0, 0)): R = turnto(d); return Soup(s.P @ R.T + np.asarray(p, float), s.N @ R.T, s.U)     # a part made round the x axis
def lathex(prof, n, **k): return lathe(prof, n, **k).rot('z', -90)      # (radius, along +x)
def path(pts, step=.03):
    """Bent tube: straight pieces with round corners, evenly spaced points."""
    c = curve(pts, 16 * len(pts)) if len(pts) > 2 else np.asarray(pts, float); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; t = np.linspace(0, l[-1], max(3, int(l[-1] / step) + 1)); return np.stack([np.interp(t, l, c[:, k]) for k in range(3)], 1)
def bead(p, d, r, w=.0032, n=22):
    """Weld seam: a ring of small overlapping puddles."""
    a = np.linspace(0, 2 * math.pi, n + 1)[:-1]; k = w * (1 + .28 * (np.arange(n) % 2)); q = np.stack([0 * a, np.cos(a) * r, np.sin(a) * r], 1); return place(tube(q, k, 3, closed=True), p, d)
def bolt(p, d, r=.0055, h=.0075, tail=.0): return place(lathex([(0, h), (r * .8, h), (r, h * .82), (r, h * .82), (r, 0), (r, 0), (r * 1.5, 0), (r * 1.5, -.0015)] + ([(r * .55, -.0015), (r * .55, -tail), (0, -tail)] if tail else []), 6), p, d)
def flange(p, d, r):
    """Two plates with a gasket between them and two bolts through them."""
    a = np.linspace(0, 2 * math.pi, 23)[:-1]; e = r * 1.28 + (r * .95) * np.abs(np.cos(a)) ** 7; q = np.stack([np.cos(a) * e, np.sin(a) * e], 1); pl = lambda x0, x1: Soup(*[getattr(extrude(q, x0, x1, .001), k) for k in 'PNU']).rot('z', -90); s = [pl(-.0085, -.0006), pl(.0006, .0085)]
    return place(cat(*s, *[bolt((.0085, k * r * 1.86, 0), (1, 0, 0), .0065, .006) for k in (1, -1)], *[bolt((-.0085, k * r * 1.86, 0), (-1, 0, 0), .0065, .0085, 0) for k in (1, -1)]), p, d)
def crinkle(s, amp, seed=3, pitch=.012):
    """Embossed foil: the dents are in the light, a little in the shape as well."""
    P, N = s.P.reshape(-1, 3), s.N.reshape(-1, 3); r = np.random.default_rng(seed); K = r.normal(0, 2 * math.pi / pitch / 2.2, (7, 3)); f = r.uniform(0, 6.28, 7); g = sum(np.cos(P @ k + q)[:, None] * k for k, q in zip(K, f)) / 7 * pitch; M = N - amp * (g - N * (g * N).sum(1, keepdims=True)); return Soup(s.P, (M / np.linalg.norm(M, axis=1, keepdims=True)).reshape(-1, 3, 3), s.U)
def notched(x0, x1, y0, y1, z0, z1, a, b, top, w=.010):
    """Block or floor plate with a channel for the pipe cut into its underside, from y = a to y = b and up to z = top. Is the plate thinner than that, the channel gets its own cover of thickness w."""
    k = [(y0, z0), (a, z0), (a, top), (b, top), (b, z0), (y1, z0), (y1, z1)] + ([(b + w, z1), (b + w, top + w), (a - w, top + w), (a - w, z1)] if top > z1 - w else []) + [(y0, z1)]; return extrude(k, x0, x1, 0, 'yz')

class System:
    def __init__(s, tips, r=.050, can=None, run=(), run_r=.034, slash=0., oval=(1., 1.), gap=.021, flange_at=.55, hang=(), shields=((.35, 1.),), ring=.085, collar=.012, deep=.26, sides=None, straps=(.25, .75), droop=0., stand=.030):
        s.tips = [np.array(t, float) for t in tips]; s.r, s.can, s.run, s.run_r, s.slash, s.oval, s.gap, s.flange_at, s.hang, s.shields, s.ring, s.collar, s.deep, s.sides, s.straps, s.droop, s.stand = r, can, [np.array(q, float) for q in run], run_r, math.radians(slash), np.array(oval, float), gap, flange_at, hang, shields, ring, collar, deep, sides or (34 if r > .042 else 26), straps, math.radians(droop), stand; s.lips = []
    def tailpipes(s): return [[round(float(q), 3) for q in (t[1], t[2], t[0])] for t in s.tips]

    # ---- The opening ----
    def f(s, p, u=None):
        """Signed distance to the opening, seen from behind: one round hole, or a long one around two tips."""
        a, b = s.tips[0], s.tips[-1]; k = s.oval; d = capsule_sdf(p[:, 1:] / k, a[1:] / k, b[1:] / k) * k.min() - s.r * k.min() - s.gap; return np.where(p[:, 0] < a[0] + .32, d, 9.)
    def pierce(s, soup, lip=.018, roll=.0028, edge=True, inward=(1, 0, 0)):
        """Cut the opening. With edge, the sheet is folded in with a small roll; the outline is kept for the heat shield ring."""
        m = (s.f(soup.P.reshape(-1, 3)).reshape(-1, 3) < .05).any(1); near_, far = Soup(soup.P[m], soup.N[m], soup.U[m]), Soup(soup.P[~m], soup.N[~m], soup.U[~m])
        if not len(near_): return soup
        c = (s.tips[0] + s.tips[-1]) / 2
        for a in np.linspace(0, math.pi, 9)[:-1]: A, B = near_.split(lambda p, u: (p[:, 1] - c[1]) * math.sin(a) + (p[:, 2] - c[2]) * math.cos(a)); near_ = A + B
        for d in (-.010, .008, .022): A, B = near_.split(lambda p, u: s.f(p) - d); near_ = A + B
        out, rest = near_.split(s.f); s.lids = getattr(s, 'lids', []) + [out]
        if edge:
            P, N, U = rest.edges(); k = (np.abs(s.f(P[:, 0])) < 1e-4) & (np.abs(s.f(P[:, 1])) < 1e-4); P, N, U = P[k], N[k], U[k]; i = np.asarray(inward, float); q = lambda x: s.centre(x); o = lambda x: (lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9))((x - q(x)) * [0, 1, 1])
            s.lips.append(P.reshape(-1, 3)); rows = [(P, N), (P - o(P) * roll * .3 + i * roll * .3, (N - o(P)) * .7071), (P - o(P) * roll * .3 + i * roll, -o(P)), (P - o(P) * roll * .3 + i * lip, -o(P)), (P + o(P) * .012 + i * lip, 0 * P + i)]
            for (a, na), (b, nb) in zip(rows[:-1], rows[1:]): rest = rest + fix(Soup(np.concatenate([np.stack([a[:, 1], a[:, 0], b[:, 0]], 1), np.stack([a[:, 1], b[:, 0], b[:, 1]], 1)]), np.concatenate([np.stack([na[:, 1], na[:, 0], nb[:, 0]], 1), np.stack([na[:, 1], nb[:, 0], nb[:, 1]], 1)]), np.concatenate([np.stack([U[:, 1], U[:, 0], U[:, 0]], 1), np.stack([U[:, 1], U[:, 0], U[:, 1]], 1)])))
        return s.free(far + rest)
    def free(s, soup):
        """Cut away what of the lower bodywork lies in the way of the silencer, with a small fold upwards."""
        if not s.can: return soup
        a, b, (ry, rz) = np.array(s.can[0]), np.array(s.can[1]), s.can[2]; t = (b - a)[:2] / np.linalg.norm((b - a)[:2]); L = np.linalg.norm((b - a)[:2]); w = ry + .020; box_ = lambda p, g=0.: np.maximum(np.abs((p[:, :2] - a[:2]) @ [-t[1], t[0]]) - w, np.maximum(-.024 - (p[:, :2] - a[:2]) @ t, (p[:, :2] - a[:2]) @ t - L - .03)) - g
        P = soup.P.reshape(-1, 3); m = (box_(P).reshape(-1, 3) < .02).any(1) & (soup.P[..., 2].min(1) < a[2] + rz * .5) & (soup.P[..., 0].max(1) < b[0] + .1); q, far = Soup(soup.P[m], soup.N[m], soup.U[m]), Soup(soup.P[~m], soup.N[~m], soup.U[~m])
        if not len(q): return soup
        top = a[2] + rz * .5; up, low = q.split(lambda p, u: top - p[:, 2]); n = np.array([-t[1], t[0]]); lim = [((-n, w), 1), ((n, w), 1), ((-t, .024), 1), ((t, L + .03), 1)]; keep = []   # four straight cuts, one after the other, are exact on large triangles
        for (d, r), _ in lim: low, out = low.split(lambda p, u: (p[:, :2] - a[:2]) @ d - r); keep.append(out)
        rest = cat(up, *keep); P, N, U = rest.edges(); on = (np.abs(box_(P[:, 0])) < 1e-4) & (np.abs(box_(P[:, 1])) < 1e-4) & (P[:, 0, 2] < top) & (P[:, 1, 2] < top); return cat(far, rest, wall((P[on], N[on], U[on]), vec=(0, 0, .016)) if on.any() else None)
    def centre(s, x):
        """Nearest point on the line between the two tips."""
        a, b = s.tips[0], s.tips[-1]; d = (b - a) * [0, 1, 1]; t = np.clip(((x - a) @ d) / (d @ d + 1e-12), 0, 1) if len(s.tips) > 1 else 0 * x[..., 0]; return a * [0, 1, 1] + x * [1, 0, 0] + t[..., None] * d
    def outline(s, grow, n=52):
        """Points round the opening at a distance `grow` from its edge, counted by angle, with the depth of the sheet there. Where the bodywork falls away under the pipe, the ring stays `stand` behind it."""
        a = np.linspace(0, 2 * math.pi, n + 1); c = (s.tips[0] + s.tips[-1]) / 2; lo, hi = np.zeros(n + 1), np.full(n + 1, 1.)
        for _ in range(36): m = (lo + hi) / 2; p = np.stack([0 * a + s.tips[0][0], c[1] + np.cos(a) * m, c[2] + np.sin(a) * m], 1); k = s.f(p) < grow; lo, hi = np.where(k, m, lo), np.where(k, hi, m)
        q = np.concatenate(s.lips); b = np.arctan2(q[:, 2] - c[2], q[:, 1] - c[1]) % (2 * math.pi); o = np.argsort(b); b, x = b[o], q[o, 0]; b = np.r_[b[-1] - 2 * math.pi, b, b[0] + 2 * math.pi]; x = np.r_[x[-1], x, x[0]]; x = np.minimum(x, x.min() + s.stand); return np.stack([np.interp(a, b, x), c[1] + np.cos(a) * lo, c[2] + np.sin(a) * lo], 1)
    def shield_ring(s):
        """Liner of embossed sheet in the opening, with a rolled front edge and, where there is room, a riveted flange on the bodywork."""
        W = lambda g, x: s.outline(g) + [x, 0, 0]; q0 = W(-.0035, -.0035); xi = s.outline(0)[:, 0].max() + s.ring; back = lambda g, f: (lambda a: np.c_[a[:, 0] * (1 - f) + xi * f, a[:, 1:]])(s.outline(g)); rows = [W(-.0030, .004), W(-.0022, -.0022), q0, W(-.0052, -.0020), W(-.0060, .003)] + [back(-.0064 - .003 * f, f) for f in (.18, .34, .5, .66, .82, 1.)]
        g = grid(np.stack(rows, 1), None, None, True); c = s.centre(g.P); v = (c - g.P) * [0, 1, 1]; sg = np.sign((g.N * v).sum(-1).mean()); g = fix(crinkle(Soup(g.P, g.N * sg, g.U), .55)); out = [g]
        if s.collar:
            p = [W(.0005, -.0012), W(.0010, -.0028), W(s.collar, -.0024), W(s.collar + .0012, .0002)]; q = [s.onto(k, x) for k, x in zip(p, (-.0012, -.0026, -.0022, .0008))]; far = np.abs(q[2][:, 0] - p[2][:, 0]) > .012; p = [np.where(far[:, None], W(.0004, .002), k) for k in q]     # no flange where there is no sheet to rivet it to
            h = grid(np.stack(p, 1), None, None, True); h = Soup(h.P, h.N, h.U); k = np.linalg.norm(np.cross(h.P[:, 1] - h.P[:, 0], h.P[:, 2] - h.P[:, 0]), axis=1) > 1e-8; h = Soup(h.P[k], h.N[k], h.U[k]); out.append(fix(Soup(h.P, h.N * np.sign(-h.N[..., :1].mean()), h.U))); m = s.onto(W(s.collar * .55, 0), -.0020)
            for k in range(3, 52, 9): out += [] if far[max(0, k - 1):k + 2].any() else [place(lathex([(0, .0016), (.0022, .0013), (.0034, 0)], 7), m[k], (-1, 0, 0))]
        return cat(*out)
    def onto(s, p, d):
        """Put points on the bodywork as it was before the cut."""
        from mathutils.bvhtree import BVHTree; from mathutils import Vector
        if not hasattr(s, 'tree'): Q = s.skin0.P.reshape(-1, 3); s.tree = BVHTree.FromPolygons([tuple(q) for q in Q], np.arange(len(Q)).reshape(-1, 3).tolist())
        out = p.copy()
        for i, q in enumerate(p):
            h = s.tree.ray_cast(Vector((s.tips[0][0] - .5, q[1], q[2])), Vector((1, 0, 0))); 
            if h[0] is not None: out[i, 0] = h[0][0] + d
        return out
    def around(s, *soups):
        """Remember the untouched bodywork near the opening; the flange of the heat shield follows it."""
        q = cat(*soups); m = (s.f(q.P.reshape(-1, 3)).reshape(-1, 3) < .08).any(1); s.skin0 = Soup(q.P[m], q.N[m], q.U[m])

    # ---- The parts ----
    def tip(s, t):
        """One end: rolled edge, wall, an inside to look into."""
        r, k = s.r, s.oval; ro = np.array([-.0026, -.0012, .0012, .0026]); L = .30; out = [(r - .0006, .0030), (r + .0016, .0012), (r + .0020, -.0012), (r + .0006, -.0030), (r - .0026, -.0032), (r - .0046, -.0014), (r - .0048, .0012), (r - .0034, .0032)]
        o = lathex(out, s.sides); xs = np.array([.0032, .014, .026, .040, .054, .068, .082, .098, .118, .145, .19, .25, L]); w = lathex([(r - .0006, x) for x in xs], s.sides); xi = np.array([.0032, .012, .026, .045, .070, .100, .140, .19, s.deep]); i = lathex([(r - .0034 - .0004 * j, x) for j, x in enumerate(xi)], s.sides, inward=True); g = cat(o, w, i).scale(1, *k)
        P = g.P.copy(); P[..., 0] += math.tan(s.slash) * (P[..., 2]) * smooth(.12, 0, P[..., 0]); g = Soup(P, g.N, g.U)
        if s.droop: P = g.P; h = np.clip(P[..., 0], 0, L); P = np.stack([P[..., 0], P[..., 1], P[..., 2] + math.tan(s.droop) * h], -1); g = Soup(P, g.N, g.U)
        return g.move(*t), lathex([(0, 0), (r * .55, .004), (r, 0)], s.sides).scale(1, *k).scale(-1, 1, 1).move(t[0] + s.deep - .002, t[1], t[2] + math.tan(s.droop) * s.deep)
    def silencer(s):
        a, b, (ry, rz) = np.array(s.can[0], float), np.array(s.can[1], float), s.can[2]; L = np.linalg.norm(b - a); e = .010; n = 30; prof = [(0, e), (.60, e), (.93, .004), (.985, -.0005), (1, .003), (1, .010), (1, .010), (.985, .012), (.985, .012)]; r0 = max(ry, rz); half = [(q * r0, x) for q, x in prof]; c = lathex(half + [(q, L - x) for q, x in half[::-1]], n)
        c = c.scale(1, ry / r0, rz / r0); st = [lathex([(r0 * .985, -.013), (r0 + .0018, -.013), (r0 + .0018, -.013), (r0 + .0018, .013), (r0 + .0018, .013), (r0 * .985, .013)], n).scale(1, ry / r0 * 1.005, rz / r0 * 1.008).move(L * f) for f in s.straps]; seam = tube(np.stack([np.linspace(.013, L - .013, 14), np.full(14, ry * .30), np.full(14, -rz * .950)], 1), .0022 * (1 + .3 * (np.arange(14) % 2)), 5); return place(cat(c, *st, seam), a, b - a), a, b, L
    def build(s, add):
        ex, inn, steel, alu, rub, run = [], [], [], [], [], []
        for t in s.tips: g, d = s.tip(t); ex.append(g); inn.append(d)
        if s.can:
            g, a, b, L = s.silencer(); steel.append(g); d = (b - a) / L
            for t in s.tips: # tail pipe into the rear end of the silencer
                e = t + [.29, 0, math.tan(s.droop) * .29]; h = a + [0, np.clip(e[1] - a[1], -s.can[2][0] * .5, s.can[2][0] * .5), np.clip(e[2] - a[2], -s.can[2][1] * .3, s.can[2][1] * .3)]
                if h[0] > e[0] - .02: p = path([e - [.03, 0, 0], e, (e + h) / 2, h, h + d * .02], .035); run.append(tube(p, np.linspace(s.r - .002, s.r * .92, len(p)), 20, caps=False))
                steel.append(bead(h if h[0] > e[0] else np.array([a[0] + .010, t[1], t[2] + math.tan(s.droop) * (a[0] - t[0])]), (1, 0, 0), (s.r if h[0] <= e[0] else s.r * .92) + .001))
            start = b - d * .015
        else: start = s.tips[0] + [.28, 0, 0]
        if s.run:
            p = path([start, *([start + d * .028] if s.can else []), *s.run], .040); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; at = lambda f: (np.array([np.interp(f * l[-1], l, p[:, k]) for k in range(3)]), np.array([np.interp(min(f * l[-1] + .01, l[-1]), l, p[:, k]) - np.interp(max(f * l[-1] - .01, 0), l, p[:, k]) for k in range(3)]))
            run.append(tube(p, s.run_r, 16)); steel.append(flange(*at(s.flange_at), s.run_r))
            if s.can: steel.append(bead(b, d, s.run_r + .001))
            for f in (.16, s.flange_at - .022, s.flange_at + .022): q, v = at(f); steel.append(bead(q, v, s.run_r + .0006, .0026, 18))
            for f0, f1 in s.shields: # embossed trough over the pipe, stiffening beads across it
                m = np.linspace(f0, f1, int((f1 - f0) * l[-1] / .042) + 2); th = np.radians(np.linspace(-6, 186, 10)); G = []
                for j, f in enumerate(m): q, v = at(f); R = turnto(v); rr = s.run_r + .0165 + .0022 * (j % 3 == 0); c, k = np.cos(th), np.sin(th); e2 = np.sign(c) * np.abs(c) ** .62 * rr * 1.18, np.where(k > 0, np.abs(k) ** .72, k) * rr; G.append(q + e2[0][:, None] * R[:, 1] + e2[1][:, None] * R[:, 2])
                g = grid(np.array(G)); mid = np.array([at(f)[0] for f in m])[:, None].repeat(10, 1); mm = grid(mid); g = fix(crinkle(Soup(g.P, g.N * np.sign(((mm.P - g.P) * g.N).sum(-1).mean()), g.U), .5, 5, .020)); alu.append(g)
        if s.can: # flat shield above the silencer
            ry, rz = s.can[2]; gx, gy = np.meshgrid(np.linspace(.022, L + .02, 9), np.linspace(-1.05, 1.05, 11), indexing='ij'); G = np.stack([gx, gy * ry, rz + .016 - .030 * np.abs(gy) ** 4], -1); g = grid(G); g = place(Soup(g.P, g.N, g.U), a, d); g = Soup(g.P, g.N * np.sign(-g.N[..., 2:]), g.U); alu.append(fix(crinkle(g, .5, 9, .022)))
        for q0, top in s.hang: # steel pin on the pipe, rubber ring, bracket on the body
            q0 = np.array(q0, float); h = top - q0[2]; mid = q0 + [0, 0, h * .52]; steel += [tube(curve([q0, q0 + [0, 0, h * .20], mid + [-.004, 0, -.013], mid + [.022, 0, -.013]], 9), .0045, 6), tube([mid + [.022, 0, .013], mid + [-.010, 0, .013], [q0[0] - .010, q0[1], top]], .0045, 6)]
            a = np.linspace(0, 2 * math.pi, 17)[:-1]; ov = np.stack([0 * a + .006, np.cos(a) * .0145, np.sin(a) * .0215], 1); rub.append(tube(ov, .0085, 7, closed=True).move(*mid))
        if s.lips: alu.append(s.shield_ring())
        flat = lambda q: Soup(q.P, q.N, q.U * 0)
        add('exhaust', flat(cat(*ex)), 'steel'); add('muffler_in', flat(cat(*inn)), 'black_plastic'); add('heatshield', flat(cat(*alu)), 'alu') if alu else None
        if run: add('exhaust_run', flat(cat(*run)), 'steel')
        if steel: add('muffler', flat(cat(*steel)), 'steel')
        if rub: add('hangers', flat(cat(*rub)), 'rubber')

    def soot(s, OBJ):
        """Soot, straw and blue in the vertex colours, on top of the baked light. Red is what the game uses for shade; green and blue carry the tint."""
        r = np.random.default_rng(8)
        for name in ('exhaust', 'exhaust_run', 'muffler_in'):
            if name not in OBJ: continue
            if name == 'muffler_in': q = OBJ[name].data.color_attributes['Color'].data; q.foreach_set('color', np.tile([.02, .02, .02, 1], len(q)).astype('f')); continue
            me = OBJ[name].data; n = len(me.vertices); P = np.empty(n * 3, 'f'); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); P = np.stack([-P[:, 1], P[:, 0], P[:, 2]], 1); N = np.empty(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', N); vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi); M = np.zeros((n, 3)); np.add.at(M, vi, N.reshape(-1, 3)); M = np.stack([-M[:, 1], M[:, 0], M[:, 2]], 1)
            i = np.argmin([np.hypot(P[:, 1] - t[1], P[:, 2] - t[2]) for t in s.tips], 0); t = np.array(s.tips)[i]; d = P[:, 0] - t[:, 0] - math.tan(s.slash) * (P[:, 2] - t[:, 2]) * smooth(.12, 0, P[:, 0] - t[:, 0]); rad = P - t; rad[:, 0] = 0; inside = ((rad * M).sum(1) < 0) & (np.linalg.norm(rad, axis=1) < s.r * s.oval.max()) & (d < s.deep + .02) & (name == 'exhaust')
            ks = [-.01, .004, .012, .024, .040, .056, .072, .088, .110, .145, .22, .5]; col = np.array([(.30, .28, .26), (.32, .30, .28), (.40, .37, .34), (.62, .57, .52), (.62, .62, .74), (.55, .62, .92), (.66, .60, .84), (.90, .70, .52), (1, .84, .60), (1, .93, .80), (.95, .93, .90), (.90, .88, .86)]); O = np.stack([np.interp(d, ks, col[:, k]) for k in range(3)], 1); I = np.stack([np.interp(d, [0, .03, .08, .16, .26], v) for v in ((.34, .20, .09, .03, .0), (.31, .18, .08, .03, .0), (.29, .16, .07, .03, .0))], 1)
            F = np.where(inside[:, None], I, O) * (1 + .10 * np.sin(P @ np.array([90, 140, 170.]))[:, None] * (d < .2)[:, None]); c = np.empty(n * 4, 'f'); q = me.color_attributes['Color'].data; q.foreach_get('color', c); c = c.reshape(-1, 4); c[:, :3] = np.clip(c[:, :3] * F, 0, 1); q.foreach_set('color', c.ravel())
