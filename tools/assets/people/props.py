"""What people hold: modelled here, placed in the hand as it is in the movement that goes with it. Also a chair, a cool box and a bag on the ground."""
import numpy as np
from scipy.spatial.transform import Rotation as Ro
from atlas import ACC, H as AH, W as AW, swatch
from mesh import B, BONES, CLOTH, GLOW, JOINT_NONE, OWN, SHINY, Piece, join, smooth
from moves import JOINT, everything, unit

def flat(v, tri):
    """Hard edges: every triangle has its own corners."""
    v = np.asarray(v, float)[np.asarray(tri)].reshape(-1, 3); return v, np.arange(len(v)).reshape(-1, 3)
def piece(v, tri, colour, slot=OWN, soft=False, uv=None):
    if not soft: v, tri = flat(v, tri)
    v, tri = np.asarray(v, float), np.asarray(tri); return Piece(v, np.zeros((len(v), len(BONES) + 1)), tri, np.broadcast_to(swatch(colour), (len(tri), 3, 2)).copy() if uv is None else uv, smooth(v, tri), 'done', slot)
def box(w, h, d, colour, at=(0, 0, 0), slot=OWN, taper=1.0):
    v = np.array([[x * w / 2 * (taper if y > 0 else 1), y * h / 2, z * d / 2 * (taper if y > 0 else 1)] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) + at; f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; return piece(v, [t for a, b, c, d_ in f for t in ((a, b, c), (a, c, d_))], colour, slot)
def tube(rings, colour, n=8, slot=OWN, soft=True, caps=True):
    """rings: list of (y, radius) or (y, rx, rz) along Y."""
    a = np.arange(n) / n * 2 * np.pi; v = np.concatenate([np.stack([np.sin(a) * r[1], np.full(n, r[0]), np.cos(a) * r[-1]], 1) for r in rings]); t = []
    for j in range(len(rings) - 1):
        for i in range(n): p, q = j * n + i, j * n + (i + 1) % n; t += [(p, q, q + n), (p, q + n, p + n)]
    out = [piece(v, t, colour, slot, soft)]
    if caps:
        for j, s in ((0, -1), (len(rings) - 1, 1)):
            if rings[j][1] > .002: c = np.concatenate([v[j * n:(j + 1) * n], [[0, rings[j][0], 0]]]); out.append(piece(c, [(i, (i + 1) % n, n)[::s] for i in range(n)], colour, slot))
    return join(out)
def move(p, m, t=(0, 0, 0)):
    m = m.as_matrix() if hasattr(m, 'as_matrix') else np.asarray(m, float); p = p.copy(); p.v = p.v @ m.T + t; p.n = p.n @ m.T; return p
def cloth(w, h, flag, nx=9, ny=4):
    """A flag beside its pole: x away from it. Every point remembers how far out it hangs."""
    x, y, pw, ph = ACC[flag]; X, Y = np.meshgrid(np.linspace(0, 1, nx), np.linspace(0, 1, ny)); v = np.stack([X.ravel() * w, Y.ravel() * h, 0 * X.ravel()], 1); uv0 = np.stack([(x + 2 + X.ravel() * (pw - 4)) / AW, (y + 2 + (1 - Y.ravel()) * (ph - 4)) / AH], 1); t = []
    for j in range(ny - 1):
        for i in range(nx - 1): a = j * nx + i; t += [(a, a + 1, a + nx + 1), (a, a + nx + 1, a + nx)]
    t = np.array(t); p = piece(v, t, 'white', CLOTH, True, uv0[t]); p.w[:, 1] = X.ravel(); return p   # the second weight carries the distance from the pole, see pack.py

UP = Ro.identity()
def held(sex, M, clip, bone, make, frame=0):
    """Build something in the pose of a movement and take it back to the pose of the mesh, so that it follows the hand."""
    m = M[clip]; R = Ro.from_quat(m.q[frame, B[bone]]); p = make({b: m.p[frame, B[b]] for b in BONES}, {b: Ro.from_quat(m.q[frame, B[b]]) for b in BONES}); far = p.w[:, 1].copy(); p.v = R.inv().apply(p.v - m.p[frame, B[bone]]) + JOINT[sex][B[bone]]; p.n = R.inv().apply(p.n.reshape(-1, 3)).reshape(-1, 3, 3); p.w[:] = 0; p.w[:, B[bone]] = 1; p.far = far; return p
def grip(P, Q, s, sex):
    """Middle of the closed hand, the way a stick points out of it on the thumb's side, and the way the knuckles point."""
    J = JOINT[sex]; h = J[B[f'{s} Hand']]; f = unit(J[B[f'{s} Tips']] - h); th = J[B[f'{s} Thumb']] - h; n = unit(np.cross(f, th)) * (1 if s == 'L' else -1); a = np.cross(f, n); a = a * np.sign(a @ th); R = Q[f'{s} Hand']; return P[f'{s} Hand'] + R.apply(f * .088 + n * .030), R.apply(a), R.apply(f), R.apply(n)
def along(axis, front):
    """Rotation that takes Y to `axis` and Z as near as possible to `front`."""
    y = unit(np.asarray(axis, float)); z = np.asarray(front, float); z = unit(z - y * (z @ y)); return np.stack([np.cross(y, z), y, z], 1)


def build(sex):
    """name -> Piece in the bind pose of men or women."""
    M = everything(sex); O = {}; mid = lambda P: (P['L Hand'] + P['R Hand']) / 2
    def phone(P, Q): c = P['Head'] + [0, .075 - .045 + .012, .10 + .285]; return join([move(box(.158, .076, .009, 'black'), UP, c), move(box(.146, .068, .002, 'screen', slot=GLOW), UP, c - [0, 0, .0055]), move(box(.03, .03, .003, 'dark'), UP, c + [.055, .018, .006])])
    O['phone'] = held(sex, M, 'film', 'R Hand', phone)
    def phone2(P, Q): g, a, f, n = grip(P, Q, 'R', sex); R = along([0, 1, .06], [.05, 0, 1]); c = g + [.012, .055, .0]; return join([move(box(.076, .158, .009, 'dark'), R, c), move(box(.068, .146, .002, 'screen', slot=GLOW), R, c + R @ [0, 0, -.0055])])
    O['phone2'] = held(sex, M, 'film2', 'R Hand', phone2)
    def text(P, Q): g, a, f, n = grip(P, Q, 'R', sex); e = P['Head'] + [0, .09, .09]; c = g * .75 + P['R Tips'] * .25 + n * .012; R = along(unit(e - c) * [0, -.2, 0] + [0, .75, .5], c - e); return join([move(box(.074, .15, .009, 'black'), R, c), move(box(.066, .138, .002, 'screen', slot=GLOW), R, c + R @ [0, 0, -.0055])])
    O['text'] = held(sex, M, 'text', 'R Hand', text)
    def camera(P, Q): c = P['Head'] + [0, .088, .185]; return join([move(box(.135, .092, .055, 'black'), UP, c), move(box(.05, .03, .05, 'black'), UP, c + [0, .058, 0]), move(tube([(0, .034), (.05, .036), (.10, .040), (.112, .040)], 'black', 10), Ro.from_euler('x', 90, degrees=True), c + [0, -.004, .025]), move(tube([(0, .033), (.002, .001)], 'glass', 10, SHINY, caps=False), Ro.from_euler('x', 90, degrees=True), c + [0, -.004, .1375]), move(tube([(.055, .0375), (.075, .0375)], 'grey', 10, caps=False), Ro.from_euler('x', 90, degrees=True), c + [0, -.004, .027])])
    O['camera'] = held(sex, M, 'photo', 'R Hand', camera)
    def pole(flag, w, h, long, under, r=.011):
        def f(P, Q): g, a, k, n = grip(P, Q, 'R', sex); low, _, _, _ = grip(P, Q, 'L', sex); d = unit(g - low); R = along(d, [0, 0, 1]); return join([move(tube([(-under, r), (long, r * .8)], 'wood', 6), R, g), move(tube([(long, .018), (long + .03, .004)], 'brass', 6), R, g), move(cloth(w, h, flag, 10, 5), R, g + R @ [.008, long - h - .03, 0])])
        return f
    for k, fl in (('se', 'flag_se'), ('fr', 'flag_fr'), ('grus', 'flag_grus')):
        O['flag_' + k] = held(sex, M, 'flag', 'R Hand', pole(fl, .98, .62, 1.28, .52))
        def small(P, Q, fl=fl): g, a, f, n = grip(P, Q, 'R', sex); R = along(a, n); return join([move(tube([(-.06, .005), (.42, .004)], 'wood', 5), R, g), move(cloth(.33, .21, fl, 6, 3), R, g + R @ [.004, .20, 0])])
        O['small_' + k] = held(sex, M, 'swing', 'R Hand', small)
    def bell(P, Q): g, a, f, n = grip(P, Q, 'R', sex); R = along(-a, f); return join([move(tube([(-.055, .010), (.055, .010)], 'dark', 6), R, g), move(tube([(.055, .030, .018), (.075, .040, .026), (.165, .060, .042), (.175, .064, .046)], 'brass', 10, SHINY, caps=False), R, g), move(tube([(.055, .030, .018), (.056, .001, .001)], 'brass', 10, caps=False), R, g), move(tube([(.09, .004), (.17, .004), (.185, .012), (.20, .004)], 'steel', 5), R, g)])
    O['bell'] = held(sex, M, 'bell', 'R Hand', bell)
    def horn(P, Q): g, a, f, n = grip(P, Q, 'R', sex); R = along([0, 1, 0], [0, 0, 1]); return join([move(tube([(-.075, .028), (.055, .028), (.068, .014)], 'red', 9), R, g), move(tube([(-.05, .0285), (-.01, .0285)], 'white', 9, caps=False), R, g), move(box(.03, .03, .045, 'black'), R, g + [0, .082, .005]), move(tube([(0, .008), (.07, .014), (.125, .032), (.14, .046)], 'white', 10, caps=False), Ro.from_euler('x', 90, degrees=True), g + [0, .088, .02])])
    O['horn'] = held(sex, M, 'horn', 'R Hand', horn)
    def cup(P, Q): g, a, f, n = grip(P, Q, 'R', sex); R = along([0, 1, 0], [0, 0, 1]); return join([move(tube([(-.05, .030), (.050, .040)], 'steel', 9), R, g), move(tube([(-.05, .0305), (-.02, .0325)], 'dark', 9, caps=False), R, g)])
    O['cup'] = held(sex, M, 'drink', 'R Hand', cup, 0)
    def torch(P, Q): g, a, f, n = grip(P, Q, 'R', sex); R = along(f * .4 + a, n); return join([move(tube([(-.08, .015), (.07, .015), (.09, .024), (.115, .025)], 'black', 8), R, g), move(tube([(.116, .022), (.118, .001)], 'lamp', 8, GLOW, caps=False), R, g)])
    O['torch'] = held(sex, M, 'swing', 'R Hand', torch)
    def flare(P, Q): g, a, f, n = grip(P, Q, 'R', sex); R = along(a, n); return join([move(tube([(-.08, .013), (.17, .013)], 'red', 7), R, g), move(tube([(-.08, .0135), (-.02, .0135)], 'white', 7, caps=False), R, g), move(tube([(.17, .013), (.20, .020), (.25, .012), (.29, .002)], 'flame', 6, GLOW, caps=False), R, g)])
    O['flare'] = held(sex, M, 'swing', 'R Hand', flare)
    def radio(P, Q): g, a, f, n = grip(P, Q, 'R', sex); a = unit(np.array([-.25, 1, .15])); R = along(a, [.3, 0, -1]); return join([move(box(.055, .12, .032, 'black'), R, g + a * .035), move(tube([(.09, .006), (.23, .004)], 'black', 5), R, g + R @ [.016, 0, 0]), move(box(.03, .022, .002, 'screen'), R, g + a * .06 + R @ [0, 0, .017])])
    O['radio'] = held(sex, M, 'radio', 'R Hand', radio)
    def furled(P, Q): g, a, f, n = grip(P, Q, 'R', sex); R = along([-.10, -.93, .34], [1, 0, 0]); q = cloth(.40, .42, 'flag_it', 6, 4); return join([move(tube([(-.10, .008), (.62, .007)], 'white', 6), R, g), move(q, R, g + R @ [.006, .18, 0])])
    O['yellow'] = held(sex, M, 'hold', 'R Hand', furled)
    def umbrella(P, Q):
        g, a, f, n = grip(P, Q, 'L', sex); n_ = 10; an = np.arange(n_ * 1) / n_ * 2 * np.pi; rings = [(.0, .60), (.10, .44), (.165, .22), (.185, .0)]; v = []; t = []
        for j, (y, r) in enumerate(rings): v += [np.stack([np.sin(an) * r, np.full(n_, y) - (.02 * (np.arange(n_) % 2) if j == 0 else 0), np.cos(an) * r], 1)]
        for j in range(3): t += [q for i in range(n_) for q in ((j * n_ + i, j * n_ + (i + 1) % n_, (j + 1) * n_ + (i + 1) % n_), (j * n_ + i, (j + 1) * n_ + (i + 1) % n_, (j + 1) * n_ + i))]
        c = piece(np.concatenate(v), t, 'dark', 3, False); R = along([.05, 1, .08], [0, 0, 1]); return join([move(tube([(-.10, .008), (.78, .006)], 'steel', 6), R, g), move(tube([(-.14, .013), (-.05, .013)], 'black', 6), R, g), move(c, R, g + R @ [0, .60, 0])])
    O['umbrella'] = held(sex, M, 'umbrella', 'L Hand', umbrella)
    # On the ground: these follow no bone
    def ground(p): p.w[:] = 0; p.w[:, JOINT_NONE] = 1; p.far = np.zeros(len(p.v)); return p
    seat = M['sit'].p[0, B['Pelvis']]; y = seat[1] - .115; z = seat[2]; r = .010; rod = lambda a, b, c='steel': move(tube([(0, r), (np.linalg.norm(np.subtract(b, a)), r)], c, 5, caps=False), along(np.subtract(b, a), [0.01, .02, 1] if abs(np.subtract(b, a)[2]) < .3 else [1, 0, 0.01]), a); L = []
    for k in (-1, 1): x = .26 * k; L += [rod((x, 0, z + .24), (x, y + .22, z - .20)), rod((x, 0, z - .28), (x, y + .02, z + .22)), rod((x, y, z - .22), (x, y + .50, z - .33)), rod((x, y + .22, z - .20), (x, y + .22, z + .22)), move(box(.035, .018, .30, 'black'), UP, (x, y + .235, z + .04))]
    pan = lambda pts, col: piece(np.concatenate([pts, np.array(pts) - [0, .006, .004]]), [(0, 1, 2), (0, 2, 3), (6, 5, 4), (7, 6, 4)], col, 1)
    L += [pan(np.array([(-.25, y + .015, z + .22), (.25, y + .015, z + .22), (.25, y - .02, z - .20), (-.25, y - .02, z - .20)]), 'dark'), pan(np.array([(-.25, y - .02, z - .21), (.25, y - .02, z - .21), (.25, y + .49, z - .325), (-.25, y + .49, z - .325)]), 'dark')]; O['chair'] = ground(join(L))
    O['coolbox'] = ground(join([box(.42, .28, .27, 'blue', (0, .14, 0)), box(.43, .05, .28, 'white', (0, .305, 0)), box(.30, .015, .02, 'white', (0, .35, 0))])); O['bagdown'] = ground(join([move(tube([(0, .15, .12), (.02, .17, .13), (.22, .16, .12), (.36, .12, .09), (.42, .05, .04)], 'dark', 10, 1), UP), box(.20, .16, .05, 'black', (0, .12, .125))]))
    return O
