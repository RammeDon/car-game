"""
Looks for faults in the shipped models by numbers: faces that show their back to somebody who walks round them (the game does not draw backs,
so they are holes), parts that hang in the air, boxes that do not stand on the ground, far versions of another size.

    python tools/blender/road/check.py [names or groups]          `backs`: share of what is seen, and where most of it is
"""
import json, math, os, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/../../..')
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
D = 'public/assets/road/'; INFO = json.load(open(D + 'things.json')); want = sys.argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=D + 'things.glb'); OBJ = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}

def soup(parts):
    """All triangles of a model (Y up again) with the name of the material of each."""
    T, M = [], []
    for p in parts:
        me = OBJ[p].data; v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)[:, [0, 2, 1]] * (1, 1, -1); i = np.empty(len(me.polygons) * 3, int); me.polygons.foreach_get('vertices', i); T.append(v[i.reshape(-1, 3)]); M += [me.materials[0].name] * len(me.polygons)
    return np.concatenate(T), np.array(M)
def backs(T, M, lo, hi, n=46):
    """Rays from eyes 1.6 m above the ground, all round, to a grid over the model."""
    k = ~np.isin(M, ('glass',)); T, M = T[k], M[k]; key = np.unique(np.round(T.reshape(-1, 3), 3), axis=0, return_inverse=True)[1].reshape(-1, 3); _, same, many = np.unique(np.sort(key, 1), axis=0, return_inverse=True, return_counts=True); two = many[same.ravel()] > 1   # triangles with a twin
    tree = BVHTree.FromPolygons(T.reshape(-1, 3).tolist(), [(i, i + 1, i + 2) for i in range(0, len(T) * 3, 3)]); N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); c, r = (lo + hi) / 2, np.linalg.norm((hi - lo)[[0, 2]]) / 2; seen, bad = 0, []
    for a in np.linspace(0, 2 * math.pi, 16, endpoint=False):
        e = np.array([c[0] + math.sin(a) * (r + 4), 1.6, c[2] + math.cos(a) * (r + 4)]); s = np.array([math.cos(a), 0, -math.sin(a)])
        for u in np.linspace(-r, r, n):
            for y in np.linspace(max(lo[1], .01), hi[1], n):
                d = c * (1, 0, 1) + s * u + (0, y, 0) - e; p, _, i, _ = tree.ray_cast(Vector(e), Vector(d))
                if i is not None:
                    seen += 1
                    if N[i] @ d > 0 and not two[i]: bad.append((*p, i))
    bad = np.array(bad); where = ''
    if len(bad): where = np.median(bad[:, :3], 0).round(2).tolist(), dict(zip(*[v.tolist() for v in np.unique(M[bad[:, 3].astype(int)], return_counts=True)]))
    return len(bad) / max(seen, 1), where
def loose(T):
    """Heaps of touching parts that do not reach the ground: boxes of all connected pieces, joined where they meet."""
    P = np.round(T.reshape(-1, 3) * 500).astype(int); key = np.unique(P, axis=0, return_inverse=True)[1].reshape(-1, 3); up = list(range(key.max() + 1))
    def root(i):
        while up[i] != i: up[i] = up[up[i]]; i = up[i]
        return i
    for a, b, c in key.tolist(): up[root(b)] = root(a); up[root(c)] = root(a)
    g = np.array([root(i) for i in key[:, 0]]); ids = np.unique(g); lo = np.array([T[g == i].reshape(-1, 3).min(0) for i in ids]) - .012; hi = np.array([T[g == i].reshape(-1, 3).max(0) for i in ids]) + .012; ok = lo[:, 1] < .02
    while True:
        new = ~ok & np.array([bool((ok & (lo <= hi[i]).all(1) & (hi >= lo[i]).all(1)).any()) for i in range(len(ids))])
        if not new.any(): break
        ok |= new
    return [(((lo + hi) / 2)[i]).round(2).tolist() for i in np.flatnonzero(~ok)]

for name, j in INFO.items():
    if want and name not in want and j['group'] not in want: continue
    out = []; lo, hi = np.array(j['low']), np.array(j['high'])
    for key in ('parts', 'far_parts'):
        T, M = soup(j[key]); l, h = T.reshape(-1, 3).min(0), T.reshape(-1, 3).max(0); b, where = backs(T, M, np.maximum(l, (-99, 0, -99)), h)
        if b > .002: out.append(f'{key[:-6] or "near"} backs {b:.1%} {where}')
        if key == 'parts': f = loose(T); f and out.append(f'{len(f)} loose at {f[:4]}')
        elif np.abs(np.r_[l - lo, h - hi]).max() > .25: out.append(f'far box {(h - l).round(2).tolist()} instead of {(hi - lo).round(2).tolist()}')
    if lo[1] > .02: out.append(f'stands {lo[1]} m above the ground')
    print(f'{name:16s}', '; '.join(out) or 'ok', flush=True)
