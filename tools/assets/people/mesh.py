"""Pieces of people: taken from the Rocketbox meshes, thinned out, and clothes made to measure around them."""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

RAW = '.cache/crowd/raw/'
BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thumb', 'Finger', 'Tips')] + [f'{s} {b}' for s in 'LR' for b in ('Thigh', 'Calf', 'Foot', 'Toe')] + ['Jaw']
B = {b: i for i, b in enumerate(BONES)}
# The bone of the original skeleton that leads each of ours
LEAD = {**{b: b for b in BONES}, **{f'{s} Thumb': f'{s} Finger0' for s in 'LR'}, **{f'{s} Finger': f'{s} Finger2' for s in 'LR'}, **{f'{s} Tips': f'{s} Finger21' for s in 'LR'}, **{f'{s} Toe': f'{s} Toe0' for s in 'LR'}, 'Jaw': 'MJaw'}
# What a piece of surface is coloured with: its own picture, or the person's jacket, trousers, second colour, gloves
JOINT_NONE = len(BONES)   # no bone at all: things that stand on the ground
OWN, JACKET, TROUSERS, SECOND, GLOVES, CLOTH, GLOW, SHINY = range(8)


def ours(name):
    if name in B: return B[name]
    if name in ('MJaw', 'MBottomLip', 'MTongue', 'LMouthBottom', 'RMouthBottom'): return B['Jaw']
    if name[:2] in ('L ', 'R '):
        s, b = name[:2], name[2:]
        if b.startswith('Finger0'): return B[s + 'Thumb']
        if b.startswith('Finger'): return B[s + ('Finger' if len(b) == 7 else 'Tips')]
        if b.startswith('Toe'): return B[s + 'Toe']
    return B['Head']   # everything else is a muscle of the face


class Piece:
    """v, w: place and bone weights of every vertex. tri, uv, n: per corner. cell: which picture, slot: how it is coloured, per triangle."""
    def __init__(s, v, w, tri, uv, n, cell, slot): s.v, s.w, s.tri, s.uv, s.n = (np.asarray(q, float) if k != 2 else np.asarray(q, int) for k, q in enumerate((v, w, tri, uv, n))); s.cell = np.asarray(cell, object) if not isinstance(cell, str) else np.array([cell] * len(s.tri), object); s.slot = np.broadcast_to(np.asarray(slot, int), len(s.tri)).copy()
    def pick(s, keep):
        t = s.tri[keep]; u, i = np.unique(t, return_inverse=True); return Piece(s.v[u], s.w[u], i.reshape(-1, 3), s.uv[keep], s.n[keep], s.cell[keep], s.slot[keep])
    def mid(s): return s.v[s.tri].mean(1)
    def weight(s, *names): return s.w[:, [B[n] for n in names]].sum(1)[s.tri].mean(1)
    def copy(s): return Piece(s.v.copy(), s.w.copy(), s.tri.copy(), s.uv.copy(), s.n.copy(), s.cell.copy(), s.slot.copy())
    def bvh(s): return BVHTree.FromPolygons([Vector(p) for p in s.v], s.tri.tolist())


def join(ps):
    ps = [p for p in ps if p is not None and len(p.tri)]; o = np.cumsum([0] + [len(p.v) for p in ps]); return Piece(np.concatenate([p.v for p in ps]), np.concatenate([p.w for p in ps]), np.concatenate([p.tri + k for p, k in zip(ps, o)]), np.concatenate([p.uv for p in ps]), np.concatenate([p.n for p in ps]), np.concatenate([p.cell for p in ps]), np.concatenate([p.slot for p in ps]))


def islands(tri, uv):
    """Number of the texture island of every triangle."""
    key = np.round(uv.reshape(-1, 2) * 4096).astype(np.int64); _, c = np.unique(key[:, 0] * 100003 + key[:, 1] + tri.reshape(-1) * 10 ** 11, return_inverse=True); c = c.reshape(-1, 3); lab = np.arange(c.max() + 1)
    while True:
        m = lab[c].min(1); new = lab.copy(); np.minimum.at(new, c.reshape(-1), np.repeat(m, 3)); new = new[new]
        if (new == lab).all(): return np.unique(lab[c[:, 0]], return_inverse=True)[1]
        lab = new


def hats(code, p, head):
    """Which triangles of a head are the cap or the beanie it was made with."""
    u, v = p.uv.mean(1).T; m = p.mid() - head
    if code == 'm022': return ((v < .28) & (u > .2)) | ((v > .785) & ((u < .29) | (u > .7)))
    if code == 'm112': return (v > .4) & (m[:, 1] > .090 + .33 * m[:, 2])
    return np.zeros(len(u), bool)


RAWS = {}
def person(name):
    """The pieces of one Rocketbox avatar: body, head, hair and hat, and the bind matrices of our bones."""
    if name in RAWS: return RAWS[name]
    z = np.load(RAW + name + '.npz'); names = [str(b) for b in z['bones']]; w = np.zeros((len(z['v']), len(BONES)))
    for j, b in enumerate(names): w[:, ours(b)] += z['w'][:, j]
    bad = w.sum(1) < .5; near = cKDTree(z['v'][~bad]).query(z['v'][bad])[1] if bad.any() else []; w[bad] = w[~bad][near]; w /= w.sum(1, keepdims=True); out = {}; mats = [str(m) for m in z['mats']]; code = next(m.split('_')[0] for m in mats if m.endswith('_body'))
    for k, m in enumerate(mats):
        s = z['mat'] == k; part = m.split('_')[1]
        if not s.any(): continue
        t = z['tri'][s]; u, i = np.unique(t, return_inverse=True); p = Piece(z['v'][u], w[u], i.reshape(-1, 3), z['uv'][s], z['n'][s], f'{part}:{code}', OWN)
        if part == 'body':   # the islands tell jacket, trousers, hands and shoes apart
            isl = islands(p.tri, p.uv); ww = p.w[p.tri].mean(1); hand = ww[:, [B[f'{s} {b}'] for s in 'LR' for b in ('Hand', 'Thumb', 'Finger', 'Tips')]].sum(1); leg = ww[:, [B[f'{s} {b}'] for s in 'LR' for b in ('Thigh', 'Calf')]].sum(1); foot = ww[:, [B[f'{s} {b}'] for s in 'LR' for b in ('Foot', 'Toe')]].sum(1); a = np.linalg.norm(np.cross(p.v[p.tri[:, 1]] - p.v[p.tri[:, 0]], p.v[p.tri[:, 2]] - p.v[p.tri[:, 0]]), axis=1); cx = (p.uv.mean(1) * [1, 1])
            for q in range(isl.max() + 1):
                i = isl == q; m3 = [(a[i] * x[i]).sum() / a[i].sum() for x in (hand, leg, foot)]; p.slot[i] = GLOVES if m3[0] > .5 else OWN if m3[2] > .55 else TROUSERS if m3[1] > .45 else JACKET
        if part == 'head': p.slot[hats(code, p, z['bind'][names.index('Head')][:3, 3])] = SECOND
        out[part] = p
    out['bind'] = np.array([z['bind'][names.index(LEAD[b])] for b in BONES]); out['code'] = code; RAWS[name] = out; return out


# ---- Thinning ----
def _blender(p):
    me = bpy.data.meshes.new('p'); me.from_pydata(p.v.tolist(), [], p.tri.tolist()); me.uv_layers.new(name='uv').data.foreach_set('uv', p.uv.reshape(-1)); kinds = sorted({(c, int(s)) for c, s in zip(p.cell, p.slot)}); ix = {k: i for i, k in enumerate(kinds)}
    for k in kinds: me.materials.append(bpy.data.materials.new(str(k)))
    me.polygons.foreach_set('material_index', [ix[(c, int(s))] for c, s in zip(p.cell, p.slot)]); ob = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(ob)
    for j in range(p.w.shape[1]):
        i = np.nonzero(p.w[:, j] > .004)[0]; g = ob.vertex_groups.new(name=str(j))
        for k in i: g.add([int(k)], float(p.w[k, j]), 'REPLACE')
    return ob, kinds


def thin(p, target, protect=None):
    """Collapse edges until about `target` triangles are left. Normals come from the original surface."""
    if len(p.tri) <= target: return p
    bpy.ops.wm.read_factory_settings(use_empty=True); ob, kinds = _blender(p); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(p.tri); m.use_collapse_triangulate = True
    if protect is not None:
        g = ob.vertex_groups.new(name='protect')
        for k, x in enumerate(protect): g.add([k], float(x), 'REPLACE')
        m.vertex_group = 'protect'; m.invert_vertex_group = True; m.vertex_group_factor = .35
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles(); v = np.array([q.co[:] for q in me.vertices]); w = np.zeros((len(v), len(BONES)))
    for q in me.vertices:
        for g in q.groups:
            if g.group < len(BONES): w[q.index, g.group] = g.weight
    w /= np.maximum(1e-6, w.sum(1, keepdims=True)); tri = np.array([t.vertices[:] for t in me.loop_triangles]); loops = np.array([t.loops[:] for t in me.loop_triangles]); uv = np.array([l.uv[:] for l in me.uv_layers[0].data])[loops]; mi = [me.polygons[t.polygon_index].material_index for t in me.loop_triangles]
    q = Piece(v, w, tri, uv, normals(p, v, tri), [kinds[i][0] for i in mi], [kinds[i][1] for i in mi]); return thin(q, target) if len(tri) > target * 1.06 and (protect is not None) else q


def normals(p, v, tri):
    """Normals of the fine surface p for the corners of a coarse one: the nearest points that face the same way."""
    c = p.v[p.tri]; q = np.concatenate([c.reshape(-1, 3), c.mean(1)]); nm = np.concatenate([p.n.reshape(-1, 3), p.n.mean(1)]); nm /= np.maximum(1e-9, np.linalg.norm(nm, axis=1, keepdims=True)); f = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); f /= np.maximum(1e-12, np.linalg.norm(f, axis=1, keepdims=True)); f = np.repeat(f, 3, 0)
    d, i = cKDTree(q).query(v[tri].reshape(-1, 3), k=12); s = (nm[i] * f[:, None]).sum(2); k = np.exp(-(d / .012) ** 2) * np.maximum(0, s + .1) + 1e-6 * np.maximum(0, s); n = (nm[i] * k[..., None]).sum(1); l = np.linalg.norm(n, axis=1, keepdims=True); n = np.where(l > 1e-7, n / np.maximum(l, 1e-9), f); return n.reshape(-1, 3, 3)


# ---- Clothes around a body ----
def outermost(tree, origin, way, far=.9):
    """Distance from the axis to the outermost surface in one direction, NaN where there is none."""
    hit = tree.ray_cast(Vector(origin + way * far), Vector(-way), far); return np.nan if hit[0] is None else far - hit[3]


def fill(r):
    """Close the gaps in a grid of radii (rows x round) from what lies beside them."""
    g = np.isfinite(r); out = np.where(g, r, 0.); w = g.astype(float)
    for s in (1, 2, 4, 8):
        a, b = gaussian_filter(np.where(g, r, 0.), (s * .7, s), mode=('nearest', 'wrap')), gaussian_filter(g.astype(float), (s * .7, s), mode=('nearest', 'wrap')); q = (w <= 0) & (b > .02); out[q] = a[q] / b[q]; w[q] = 1
    return out


def lathe(tree, origins, ways, ease, blur=(.8, 1.2), most=None):
    """A cloth surface around a body: rows of points at the outermost surface along rays, plus `ease`. origins: (rows, 3). ways: (rows, round, 3)."""
    R, N = ways.shape[:2]; r = np.array([[outermost(tree, origins[j], ways[j, i]) for i in range(N)] for j in range(R)])
    if most is not None: r = np.where(r > most, np.nan, r)
    r[r < .015] = np.nan; r = fill(r); s = gaussian_filter(r, blur, mode=('nearest', 'wrap')); r = np.maximum(s, r * .6 + s * .4) if blur else r; return r + ease


def sheet(P, rect, vs, slot, src, wrap=True, inside=False, k=8, cell='acc'):
    """A grid of points (rows x round, 3) as a piece. The seam gets its own texture edge. Weights from the nearest points of `src`. rect: u0, v0, u1, v1 of the picture, vs: how far up every row is, 0-1."""
    R, N = P.shape[:2]; cols = N + 1 if wrap else N; G = np.concatenate([P, P[:, :1]], 1) if wrap else P; tri = []; uv = []; u = np.linspace(0, 1, cols) * (rect[2] - rect[0]) + rect[0]; vv = np.asarray(vs, float) * (rect[3] - rect[1]) + rect[1]; ix = lambda j, i: j * N + i % N
    for j in range(R - 1):
        for i in range(cols - 1):
            q = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]; q = q[::-1] if inside else q
            for a, b, c in ((0, 1, 2), (0, 2, 3)) if (i + j) % 2 else ((0, 1, 3), (1, 2, 3)): tri.append([ix(*q[a]), ix(*q[b]), ix(*q[c])]); uv.append([(u[q[m][1]], vv[q[m][0]]) for m in (a, b, c)])
    v = P.reshape(-1, 3); tri = np.array(tri); d, i = cKDTree(src.v).query(v, k=k); w = (src.w[i] * (1 / (d + .008) ** 2)[..., None]).sum(1); w /= w.sum(1, keepdims=True); g = w.reshape(R, N, -1); g = gaussian_filter(g, (.8, .8, 0), mode=('nearest', 'wrap' if wrap else 'nearest', 'nearest')); w = g.reshape(-1, g.shape[2]); w /= w.sum(1, keepdims=True)
    # The right side out: away from the middle of every row, or from the body
    uv = np.array(uv); away = (P - P.mean(1, keepdims=True)).reshape(-1, 3) if wrap else v - [0, 0, src.v[:, 2].mean()]; away = away * [1, .3, 1]; f = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
    if (f * away[tri].mean(1)).sum() < 0: tri, uv = tri[:, ::-1], uv[:, ::-1]
    return Piece(v, w, tri, uv, smooth(v, tri), cell, slot)


def smooth(v, tri):
    f = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); n = np.zeros_like(v); [np.add.at(n, tri[:, k], f) for k in range(3)]; n /= np.maximum(1e-12, np.linalg.norm(n, axis=1, keepdims=True)); return n[tri]


def limit(w, k=4):
    """The k strongest bones of every vertex: numbers and weights."""
    i = np.argsort(-w, 1)[:, :k]; x = np.take_along_axis(w, i, 1); x[x < .02] = 0; return i, x / x.sum(1, keepdims=True)
