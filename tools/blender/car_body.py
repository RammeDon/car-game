"""Exterior panels cut from the body sheets: panels with real gaps, windows, lamps, grille, arches."""
import numpy as np, math
from carlib import *
from car_shape import *
import car_shape as CS
from exhaust import System, notched
from thin import lighter, plain

# One big pipe low on the right, through the dark valance
EX = System(tips=[(-2.205, -.520, .290)], r=.050, slash=9, gap=.019, collar=.009, can=((-2.060, -.500, .300), (-1.740, -.470, .300), (.105, .077)),
            run=[(-1.655, -.405, .284), (-1.570, -.270, .262), (-1.450, -.178, .250), (-1.200, -.165, .250), (-1.000, -.095, .247), (-.850, -.030, .245), (-.600, 0, .245), (-.250, 0, .245), (.100, 0, .245)], flange_at=.40,
            hang=[((-2.020, -.425, .300), .412), ((-1.120, -.140, .280), .322)], shields=((.10, .30), (.44, .99)))

LX, S0 = 4.55, 850 / 4096  # livery atlas: metres to uv
def paint_uv(P, N, U):
    """Project every triangle onto the livery atlas: left, right, top, front, rear."""
    p = P.reshape(-1, 3, 3); n = N.reshape(-1, 3, 3).mean(1); r = np.empty((len(p), 3, 2)); a = np.abs(n)
    side = (a[:, 1] > .62) & (a[:, 0] < .78); end = ~side & (a[:, 0] > .70); low = ~side & ~end & (n[:, 2] < 0) & (p[..., 2].max(1) < .60); side |= low & (a[:, 1] > a[:, 0]); end |= low & ~side; top = ~side & ~end   # what faces the road keeps the colours of the side it belongs to
    X, Y, Z = p[..., 0], p[..., 1], p[..., 2]; L, R = side & (n[:, 1] > 0), side & (n[:, 1] <= 0); s = S0
    def put(m, u, v): r[m] = np.stack([u[m], v[m]], -1)
    put(L, (2.27 - X) * s + .004, 1 - ((1.45 - Z) * s + .002)); put(R, (2.27 + X) * s + .004, 1 - ((1.45 - Z) * s + .2645))
    put(top, (2.27 - X) * s + .004, 1 - ((.82 - Y) * s + .5270)); F, B = end & (n[:, 0] > 0), end & (n[:, 0] <= 0)
    put(F, (Y + .90) * s * .94 + .004, 1 - ((1.02 - Z) * s * .62 + .872)); put(B, (.90 - Y) * s * .94 + .40, 1 - ((1.02 - Z) * s * .62 + .872)); return r.reshape(-1, 2)

# ---- Feature outlines ----
xz = lambda p: p[:, [0, 2]]; xy = lambda p: p[:, [0, 1]]; yz = lambda p: p[:, [1, 2]]
def fs(p): return np.stack([p[:, 1] - (p[:, 0] - 2.09) * .80, p[:, 2]], 1)     # unrolled front corner
def rs(p): return np.stack([p[:, 1] - (-p[:, 0] - 2.13) * .85, p[:, 2]], 1)    # unrolled rear corner
big = 9.0
def when(cond, d): return np.where(cond, d, big)
HEAD = [(.445, .612), (.80, .585), (1.02, .640), (1.12, .712), (1.00, .742), (.72, .728), (.475, .700)]
TAIL = [(.505, .715), (1.02, .725), (1.10, .80), (1.06, .902), (.80, .912), (.53, .895)]
GRILLE = [(-.375, .598), (.375, .598), (.40, .640), (.345, .692), (-.345, .692), (-.40, .640)]
INTAKE = [(-.50, .262), (.50, .262), (.545, .34), (.47, .462), (-.47, .462), (-.545, .34)]
DUCT = [(.60, .275), (.80, .30), (.79, .43), (.625, .462)]
f_head = lambda p: when(p[:, 0] > 1.4, poly_sdf(fs(p), HEAD, .030))
f_tail = lambda p: when(p[:, 0] < -1.4, poly_sdf(rs(p), TAIL, .035))
f_grille = lambda p: when(p[:, 0] > 1.7, poly_sdf(yz(p), GRILLE, .022))
f_intake = lambda p: when(p[:, 0] > 1.7, poly_sdf(yz(p), INTAKE, .035))
f_duct = lambda p: when(p[:, 0] > 1.6, poly_sdf(fs(p), DUCT, .035))
f_plate = lambda p: when(p[:, 0] < -1.9, poly_sdf(yz(p), [(-.29, .665), (.29, .665), (.285, .80), (-.285, .80)], .02))
sidep = lambda p: (p[:, 1] > .5) & (p[:, 2] < CS.lerp(p[:, 0], *CS.SHOULDER) + .012)
DOOR_F = [(.665, .275), (.690, .60), (.655, 1.05), (-.352, 1.05), (-.330, .60), (-.335, .275)]
DOOR_R = [(-.345, .275), (-.340, .60), (-.362, 1.05), (-1.13, 1.05), (-1.075, .84), (-.915, .70), (-.835, .52), (-.815, .275)]
f_doorF = lambda p: when(p[:, 1] > .45, poly_sdf(xz(p), DOOR_F, .035)); f_doorR = lambda p: when(p[:, 1] > .45, poly_sdf(xz(p), DOOR_R, .035))
BONNET = [(.80, -.70), (.80, .70), (1.30, .688), (1.70, .640), (1.915, .56), (1.985, .36), (2.005, 0), (1.985, -.36), (1.915, -.56), (1.70, -.640), (1.30, -.688)]
f_bonnet = lambda p: when((p[:, 2] > .68) & (p[:, 0] > .5), poly_sdf(xy(p), BONNET, .03))
def f_boot(p): # lid wraps from the deck down the rear face
    w = np.stack([p[:, 1], np.where(p[:, 0] < -1.95, p[:, 2] - .98 + (-1.0) * 0, 0) + np.minimum(0, -(p[:, 0] + 2.12)) * 0 + np.maximum(0, p[:, 0] + 2.09)], 1); return when(p[:, 0] < -1.4, poly_sdf(w, [(-.665, -.335), (.665, -.335), (.69, .0), (.66, .40), (-.66, .40), (-.69, .0)], .03))
def f_bumpF(p): # ahead of a line from the arch to below the lamp
    return np.where((p[:, 0] > 1.27) & (p[:, 2] < .72), np.maximum(-(p[:, 0] - (1.615 + .11 * smooth(.45, .62, p[:, 2]))), p[:, 2] - (.566 + .03 * smooth(1.9, 1.6, p[:, 0]))), big)
def f_bumpR(p): return np.where((p[:, 0] < -1.27) & (p[:, 2] < .80), np.maximum(p[:, 0] + (1.640 + .06 * smooth(.45, .62, p[:, 2])), p[:, 2] - .628), big)
f_fuel = lambda p: when(p[:, 1] < -.5, poly_sdf(xz(p), [(-1.50, .775), (-1.36, .775), (-1.36, .90), (-1.50, .90)], .025))
SIDEGLASS_F = [(.500, .930), (-.335, .944), (-.348, 1.310), (-.075, 1.310)]; SIDEGLASS_R = [(-.372, .945), (-1.115, .985), (-.835, 1.296), (-.385, 1.310)]
WIND = [(-.665, .968), (.665, .968), (.520, 1.343), (-.520, 1.343)]; REARW = [(-.60, 1.015), (.60, 1.015), (.475, 1.300), (-.475, 1.300)]
f_gF = lambda p: when(p[:, 1] > .45, poly_sdf(xz(p), SIDEGLASS_F, .022)); f_gR = lambda p: when(p[:, 1] > .45, poly_sdf(xz(p), SIDEGLASS_R, .03))
f_wind = lambda p: when((p[:, 0] > 0) & (np.abs(p[:, 1]) < .66 + (1.0 - p[:, 2]) * .36), poly_sdf(yz(p), WIND, .05)); f_rear = lambda p: when((p[:, 0] < -1.02), poly_sdf(yz(p), REARW, .05))

def inner(e): P, N, U = e; k = ~((np.abs(P[:, 0, 1]) < 1e-5) & (np.abs(P[:, 1, 1]) < 1e-5)); return P[k], N[k], U[k]
def near(e, f, tol=.004): P, N, U = e; k = (np.abs(f(P[:, 0])) < tol) & (np.abs(f(P[:, 1])) < tol); return P[k], N[k], U[k]
GAP = .0031
BACKING = []
def backing(e, depth=.011, half=.013):
    """Dark ribbon under a shut line, so that nobody looks through the car."""
    P, N, U = e; n = N.mean(1); t = P[:, 1] - P[:, 0]; c = np.cross(n, t); c = (c / (np.linalg.norm(c, axis=1, keepdims=True) + 1e-9) * half)[:, None]; B = P - N * depth; q = [B[:, 0] - c[:, 0], B[:, 1] - c[:, 0], B[:, 1] + c[:, 0], B[:, 0] + c[:, 0]]
    return fix(Soup(np.concatenate([np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)]), np.concatenate([np.repeat(n[:, None], 3, 1)] * 2), np.zeros((len(P) * 2, 3, 2))))
def panel(rest, f, depth=.014):
    """Take a panel out of `rest`, leaving a real gap with turned-in edges."""
    a, rest = rest.split(lambda p, u: f(p) + GAP); _, rest = rest.split(lambda p, u: f(p) - GAP); BACKING.append(backing(inner(near(a.edges(), f))))
    return a + wall(inner(near(a.edges(), f)), along=depth), rest + wall(inner(near(rest.edges(), f)), along=depth)
def opening(rest, f, lip=.02, vec=None):
    """Cut a hole and turn the edge in. Returns the removed patch and the rest."""
    a, rest = rest.split(lambda p, u: f(p)); w = wall(near(rest.edges(), f), vec=vec, along=lip); return a, rest, w

def honey(patch_poly, x, cell=.022, bar=.0032, depth=.012):
    """Real honeycomb mesh filling a yz polygon at position x."""
    v = np.array(patch_poly); lo, hi = v.min(0), v.max(0); h = cell * math.sqrt(3) / 2; out = []; seg = []
    ny, nz = int((hi[0] - lo[0]) / cell) + 2, int((hi[1] - lo[1]) / (h * 2 / math.sqrt(3) * .866)) + 2; R = cell / math.sqrt(3)
    for j in range(nz):
        for i in range(ny):
            c = np.array([lo[0] + (i + .5 * (j % 2)) * cell, lo[1] + j * R * 1.5]); a = [c + R * np.array([math.sin(k * math.pi / 3), math.cos(k * math.pi / 3)]) for k in range(6)]
            for k in (0, 1, 2): seg.append((a[k], a[k + 1]))
    seg = np.array(seg); m = seg.mean(1); seg = seg[poly_sdf(m, patch_poly, .01) < .006]; d = seg[:, 1] - seg[:, 0]; d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([-d[:, 1], d[:, 0]], 1) * bar / 2
    A, B = seg[:, 0], seg[:, 1]; mk = lambda q, dx: np.concatenate([np.full((len(q), 1), x + dx), q], 1); T, Nn = [], []
    q = [mk(A - n, 0), mk(B - n, 0), mk(B + n, 0), mk(A + n, 0)]; bk = [mk(A + n, -depth), mk(B + n, -depth), mk(A - n, -depth), mk(B - n, -depth)]; f = np.tile([1., 0, 0], (len(A), 3, 1)); s1 = np.concatenate([np.zeros((len(A), 1)), n / (bar / 2)], 1)
    T += [np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)]; Nn += [f, f]
    for sg, (a, b, c, e) in ((1, (q[3], q[2], bk[1], bk[0])), (-1, (q[0], q[1], bk[3], bk[2]))): nn = np.repeat((s1 * sg)[:, None], 3, 1); T += [np.stack([a, b, c], 1), np.stack([a, c, e], 1)]; Nn += [nn, nn]
    T, Nn = np.concatenate(T), np.concatenate(Nn); return fix(Soup(T, Nn, np.zeros((len(T), 3, 2))))

def build():
    paint, dark, gloss = [], [], []
    body = fix(sheet(body_ctrl(), 10, 6, flare)); body = Soup(body.P, body.N, body.U)
    hull = [tuple(q[:2]) for q in np.concatenate([GB, (GB * [1, -1, 1])[::-1]])]; _, body = body.split(lambda p, u: np.where(p[:, 2] > .86, poly_sdf(xy(p), hull) + .035, big))
    # Wheel arches with a rolled lip and a dark liner
    for cx in (WB, -WB):
        f = lambda p, cx=cx: np.where(p[:, 1] > .42, np.hypot(p[:, 0] - cx, p[:, 2] - RW - .015) - .381, big); _, body, w = opening(body, f, .0, vec=(0, -.028, 0)); paint.append(w)
        e = near(body.edges(), f); dark.append(wall((e[0] + np.array([0, -.028, 0]), e[1], e[2]), vec=(0, -.30, 0)))
    for f, poly, xm in ((f_intake, INTAKE, 2.135), (f_grille, GRILLE, 2.085)):
        a, body, w = opening(body, f, vec=(-.05, 0, 0)); gloss.append(w); add('mesh_' + ('low' if poly is INTAKE else 'up'), honey(poly, xm, .030 if poly is INTAKE else .024), 'black_plastic'); q = np.array(poly)
        dark.append(box(xm - .09, 0, q[:, 1].mean(), .02, np.ptp(q[:, 0]) + .02, np.ptp(q[:, 1]) + .02))
    a, body, w = opening(body, f_duct, vec=(-.045, 0, 0)); gloss.append(w); duct = a.move(-.030); add('duct_cover', duct.both(), 'paint', paint_uv)
    # Lamps: the removed skin becomes the lens, with a housing behind it
    a, body, w = opening(body, f_head, vec=(-.012, -.004, 0)); gloss.append(w); add('head_lens', a.offset(-.0015).both(), 'lens'); e = a.offset(-.004).edges()
    add('head_house', cat(wall(e, vec=(-.10, -.02, 0)).flip(), a.move(-.105, -.02)).both(), 'lamp_black')
    a, body, w = opening(body, f_tail, vec=(.012, -.004, 0)); gloss.append(w); add('tail_lens', a.offset(-.0015).both(), 'lens_red'); e = a.offset(-.004).edges(); add('tail_house', cat(wall(e, vec=(.05, -.01, 0)).flip(), a.move(.055, -.01)).both(), 'chrome')
    a, body, w = opening(body, f_plate, vec=(.012, 0, 0)); dark.append(w); paint.append(a.move(.012))
    # Dark rear valance around the exhaust and a black splitter under the front
    a, body, w = opening(body, lambda p: when(p[:, 0] < -1.9, poly_sdf(yz(p), [(-.66, .10), (.66, .10), (.60, .335), (.52, .372), (-.52, .372), (-.60, .335)], .03)), vec=(.02, 0, 0)); a = a.move(.02); EX.around(a.both()); dark += [w, a, a.move(.004).flip()]
    a, body, w = opening(body, lambda p: np.where(p[:, 0] > 1.62, p[:, 2] - .222, big), vec=(0, 0, .001)); dark.append(a)
    # Panels
    for f in (f_doorF, f_doorR, f_bonnet, f_boot, f_bumpF, f_bumpR): a, body = panel(body, f); paint.append(a)
    paint.append(body); half = cat(*paint); whole = half.both(); a, whole = panel(whole, f_fuel); add('body', whole + a, 'paint', paint_uv)
    # Greenhouse: glass, black surrounds and painted pillars and roof
    g = fix(sheet(green_ctrl(), 9, 7)); glass = {}; frit = []
    for nm, f, wd in (('wind', f_wind, .020), ('rearw', f_rear, .022), ('sideF', f_gF, .012), ('sideR', f_gR, .012)):
        a, g = g.split(lambda p, u: f(p)); c, b = a.split(lambda p, u: f(p) + wd); glass[nm] = c.offset(-.0025); frit += [b.offset(-.0015), wall(inner(near(g.edges(), f)), along=.006), wall(inner(near(c.edges(), lambda p: f(p) + wd)), along=.004)]
    bp, g = g.split(lambda p, u: when(p[:, 1] > .5, poly_sdf(xz(p), [(-.325, .93), (-.385, .93), (-.40, 1.316), (-.335, 1.316)]))); frit.append(bp.offset(-.001))  # B-pillar
    cowl, g = g.split(lambda p, u: np.where(p[:, 0] > .2, p[:, 2] - .962 + .02 * smooth(.5, .8, p[:, 1]), big)); dark.append(cowl); roof, pil = g.split(lambda p, u: 1.318 + .012 * smooth(.45, .2, p[:, 1]) - p[:, 2] + np.where((p[:, 0] < .10) & (p[:, 0] > -1.02), 0, .2)); add('pillars', lighter(cat(roof, pil).both(), paint_uv), 'paint')
    for k, v in glass.items(): add('glass_' + k, v.both(), 'glass_front' if k == 'wind' else 'glass')
    add('surrounds', cat(*frit, *gloss).both(), 'black_gloss'); add('dark', plain(EX.pierce(cat(*dark, *BACKING).both())), 'black_plastic')
    return OBJ
