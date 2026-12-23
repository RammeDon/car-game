"""Sews the overalls of the crew: two seated bodies as distance fields, a suit cut a little too big for each, and a cloth simulation that
lets it fall, crease and pull tight round elbows, hips and knees. The result is the same for every car, so it is kept in crew_cloth.npz and
only made again when the pose changes:  python tools/blender/crew_cloth.py [frames]
Seat axes: X forward, Y to the left from the middle of the seat, Z up from the road, as number 17 has them."""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'crew_cloth.npz')
A = lambda *q: np.array(q, float)

# ---- Joints, left side. The driver's arms from the shoulder on belong to the game ----
SHOULDER, HIP, KNEE, ANKLE = A(-.285, .195, .945), A(-.200, .094, .448), A(.235, .128, .572), A(.628, .098, .352)
STUB = A(-.222, .200, .934)                                       # where the driver's sleeves begin
ELBOW, WRIST = (A(-.118, .292, .702), A(-.120, -.300, .712)), (A(.062, .140, .688), A(.070, -.128, .742))   # co-driver: left, right
NECK = A(-.312, 0, 1.000)

def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def cone(p, a, b, ra, rb, flat=None):
    """Distance to a limb whose radius changes from ra to rb."""
    d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
def egg(p, c, r): r = np.asarray(r, float); q = (p - c) / r; l = np.linalg.norm(q, axis=1); return (l - 1) * l / (np.linalg.norm(q / r, axis=1) + 1e-9)
def body(p, who):
    """Signed distance to the body under the overalls; who = 0 driver, 1 co-driver."""
    m = p * [1, 1, 1]; m[:, 1] = np.abs(p[:, 1])
    t = egg(p, A(-.205, 0, .455), (.128, .176, .118)); t = smin(t, egg(p, A(-.212, 0, .575), (.122, .158, .140)), .06); t = smin(t, egg(p, A(-.262, 0, .790), (.128, .168, .185)), .07)
    t = smin(t, cone(m, A(-.298, 0, .930), A(-.288, .165, .942), .070, .060), .06); t = smin(t, cone(p, A(-.318, 0, .950), A(-.295, 0, 1.075), .072, .058), .035)
    leg = smin(cone(m, HIP, KNEE, .094, .066), cone(m, KNEE, ANKLE, .064, .046), .030); t = smin(t, leg, .035)
    if who == 0: arm = smin(np.linalg.norm(m - SHOULDER, axis=1) - .068, cone(m, SHOULDER, STUB, .066, .063), .02); return smin(t, arm, .035)
    for e, w, s in zip(ELBOW, WRIST, (1, -1)): S = SHOULDER * [1, s, 1]; t = smin(t, smin(cone(p, S, e, .062, .049), cone(p, e, w, .047, .033), .025), .030)
    return t

def nets(f, lo, hi, h):
    """Quads of the surface f = 0 inside a box, one point per cell (surface nets)."""
    n = [int(math.ceil((b - a) / h)) + 1 for a, b in zip(lo, hi)]; ax = [lo[k] + h * np.arange(n[k]) for k in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3); V = np.concatenate([f(q) for q in np.array_split(G, max(1, len(G) // 200000))]).reshape(n)
    s = V < 0; c = sum(s[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k].astype(int) for i in (0, 1) for j in (0, 1) for k in (0, 1)); act = (c > 0) & (c < 8); idx = np.full(act.shape, -1); I = np.argwhere(act); idx[act] = np.arange(len(I)); S, W = np.zeros((len(I), 3)), np.zeros(len(I))
    for a in range(3):
        b, d = [q for q in range(3) if q != a]
        for u in (0, 1):
            for v in (0, 1):
                o = np.zeros(3, int); o[b], o[d] = u, v; e = np.zeros(3, int); e[a] = 1; p, q = I + o, I + o + e; x, y = V[tuple(p.T)], V[tuple(q.T)]; m = (x < 0) != (y < 0); t = np.where(m, x / np.where(m, x - y, 1), 0); P = np.array(lo) + h * (p + t[:, None] * e); S[m] += P[m]; W[m] += 1
    P = S / W[:, None]; F = []
    for a in range(3):
        b, d = (a + 1) % 3, (a + 2) % 3; x = np.moveaxis(s, (a, b, d), (0, 1, 2)); m = x[:-1] != x[1:]; q = np.argwhere(m); q = q[(q[:, 1] > 0) & (q[:, 2] > 0) & (q[:, 1] < x.shape[1] - 1) & (q[:, 2] < x.shape[2] - 1)]; J = np.moveaxis(idx, (a, b, d), (0, 1, 2)); up = x[:-1][tuple(q.T)]
        f4 = np.stack([J[q[:, 0], q[:, 1] - 1, q[:, 2] - 1], J[q[:, 0], q[:, 1], q[:, 2] - 1], J[q[:, 0], q[:, 1], q[:, 2]], J[q[:, 0], q[:, 1] - 1, q[:, 2]]], 1); F.append(np.where(up[:, None], f4, f4[:, ::-1]))
    F = np.concatenate(F); return P, F[(F >= 0).all(1)]
def grad(f, p, e=1e-3): g = np.stack([f(p + e * np.eye(3)[k]) - f(p - e * np.eye(3)[k]) for k in range(3)], 1); return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)
def project(f, p, n=4):
    for _ in range(n): p = p - grad(f, p) * f(p)[:, None]
    return p
def shade(P, F):
    """Soft normals of a mesh of triangles or quads."""
    T = np.concatenate([F[:, :3], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F; g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P); [np.add.at(N, T[:, k], g) for k in range(3)]; return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-15)

LO, HI = A(-.46, -.42, .28), A(.70, .42, 1.09)
def sew(who, h=.0095, frames=34, loose=.13, stiff=14.):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; f = lambda p: body(p, who)
    def mesh(name, P, F): me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], F.tolist()); me.update(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
    P, F = nets(f, LO, HI, .012); inner = mesh('body', project(f, P), F); inner.modifiers.new('c', 'COLLISION'); inner.collision.thickness_outer = .0025; inner.collision.cloth_friction = 12
    # The suit stands off the body: little at shoulders and seat, more at belly, elbows and knees. Open at neck, wrists and ankles
    cut = lambda p, a, b, r: (lambda d, l: np.where((np.linalg.norm(p - b - l[:, None] * d, axis=1) < r) & (l < .09), -l, 9))((b - a) / np.linalg.norm(b - a), (p - b) @ ((b - a) / np.linalg.norm(b - a)))   # how far before the end b of a limb
    end = lambda p: np.min([1.062 - p[:, 2]] + [cut(p, KNEE * [1, s, 1], ANKLE * [1, s, 1], .085) for s in (1, -1)] + ([] if who == 0 else [cut(p, e, w, .058) for e, w in zip(ELBOW, WRIST)]), 0)
    g = lambda p: f(p) - .0065; P, F = nets(g, LO, HI, h); P = project(g, P); keep = end(P) > 0; F = F[keep[F].all(1)]; use = np.unique(F); ix = np.full(len(P), -1); ix[use] = np.arange(len(use)); P, F = P[use], ix[F]
    # A few percent of unevenness decide where the first folds start
    r = np.random.default_rng(17 + who); N = grad(f, P); w = sum(np.sin(P @ r.normal(0, 46, 3) + r.uniform(0, 6.3)) for _ in range(9)) / 9; P = P + N * (w * .0035)[:, None]; suit = mesh('suit', P, F)
    # Held at the ends, and gently where belts and seat press on it
    hold = np.clip(1 - end(P) / .020, 0, 1); S = suit.vertex_groups.new(name='pin'); [S.add([int(i)], float(hold[i]), 'REPLACE') for i in np.flatnonzero(hold > .02)]
    m = suit.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = .35; s.tension_stiffness = s.compression_stiffness = 24; s.shear_stiffness = 6; s.bending_stiffness = stiff; s.bending_model = 'ANGULAR'; s.tension_damping = s.compression_damping = 12; s.shear_damping = 8; s.bending_damping = .8; s.air_damping = 3; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = -loose; s.shrink_max = -loose
    c = m.collision_settings; c.collision_quality = 3; c.distance_min = .003; c.friction = 12; c.use_self_collision = False; sc.gravity = (0, 0, -9.81); m.point_cache.frame_start = 1; m.point_cache.frame_end = frames; sc.frame_start = 1; sc.frame_end = frames
    import time; t = time.time()
    for k in range(1, frames + 1): sc.frame_set(k)
    q = suit.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; Q = np.empty(len(q.vertices) * 3, 'f'); q.vertices.foreach_get('co', Q); Q = Q.reshape(-1, 3).astype(float); print('sewn', who, len(P), 'points', '%.0fs' % (time.time() - t), 'moved %.4f max %.4f' % (np.linalg.norm(Q - P, axis=1).mean(), np.linalg.norm(Q - P, axis=1).max()), flush=True)
    d = f(Q); print('  over the body: min %.4f mean %.4f max %.4f' % (d.min(), d.mean(), d.max())); return Q, F
if __name__ == '__main__':
    out = {}
    for who in ([int(q) for q in sys.argv[3]] if len(sys.argv) > 3 else (0, 1)): out[f'P{who}'], out[f'F{who}'] = sew(who, frames=int(sys.argv[1]) if len(sys.argv) > 1 else 46)
    np.savez_compressed(sys.argv[2] if len(sys.argv) > 2 else FILE, **{k: v.astype('f4') if k[0] == 'P' else v.astype('i4') for k, v in out.items()})
