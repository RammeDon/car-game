"""Builds game trees from the Poly Haven source models: 3 mesh LODs as GLB plus an impostor atlas.
Usage: python trees.py <job> ; job = fir | spruce | tall | larch | pine     (reads .cache/src/model, writes .cache/build/trees)"""
import bpy, sys, os, math
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

JOB = sys.argv[-1]
OUT = '.cache/build/trees'; os.makedirs(OUT, exist_ok=True)
# source file, objects used for meshes, objects used for impostors, texture stem, target triangles (trunk, branches, twigs) per LOD
JOBS = {
    'fir': dict(src='fir_tree_01', mesh='fir_tree_01_{}_LOD2', imp='fir_tree_01_{}_LOD1', bark='fir_tree_01_bark', twig='fir_tree_01_twig', prefix='fir',
                lod=[(1300, 170, 9500), (420, 60, 3400)]),
    'spruce': dict(src='fir_sapling_medium', mesh='fir_sapling_medium_{}_LOD1', imp='fir_sapling_medium_{}_LOD1', bark='fir_sapling_medium_branches', twig='fir_sapling_medium_twigs', prefix='spruce',
                lod=[(0, 150, 6500), (0, 40, 2600)]),
    # Tall spruce: the sapling's structure at double size, but needles at their real size and four times as many twigs
    'tall': dict(src='fir_sapling_medium', mesh='fir_sapling_medium_{}_LOD1', imp='fir_sapling_medium_{}_LOD1', bark='fir_sapling_medium_branches', twig='fir_sapling_medium_twigs', prefix='tall',
                 lod=[(0, 150, 15000), (0, 45, 4400)]),
    # Larch in winter: the tall spruce's branches with bare twigs, drawn by `tools/assets/alps.py larch`
    'larch': dict(src='fir_sapling_medium', mesh='fir_sapling_medium_{}_LOD1', imp='fir_sapling_medium_{}_LOD1', bark='fir_sapling_medium_branches', twig='larch_twig', prefix='larch', drawn='.cache/build/alps/',
                  lod=[(0, 170, 15000), (0, 60, 4600)]),
    'pine': dict(src='pine_tree_01', mesh='pine_tree_01_{}_LOD2', imp='pine_tree_01_{}_LOD2', bark='pine_tree_01_bark', twig='pine_tree_01_twig', prefix='pine',
                lod=[(1300, 2600, 13000), (420, 800, 4200), (90, 0, 1000)]),
}
J = JOBS[JOB]
bpy.ops.wm.open_mainfile(filepath=f".cache/src/model/{J['src']}/{J['src']}.blend")
rng = np.random.default_rng(5)

def arrays(ob):
    me = ob.data; me.calc_loop_triangles(); nt = len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    tl = np.empty(nt * 3, 'i'); me.loop_triangles.foreach_get('loops', tl); tv = np.empty(nt * 3, 'i'); me.loop_triangles.foreach_get('vertices', tv)
    tm = np.empty(nt, 'i'); me.loop_triangles.foreach_get('material_index', tm)
    ln = np.empty(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', ln); ln = ln.reshape(-1, 3)
    uv = None
    for a in me.attributes:
        if a.domain == 'CORNER' and a.data_type in ('FLOAT2', 'FLOAT_VECTOR') and 'uv' in a.name.lower():
            n = 2 if a.data_type == 'FLOAT2' else 3; u = np.empty(len(me.loops) * n, 'f'); a.data.foreach_get('vector', u); uv = u.reshape(-1, n)[:, :2]; break
    if uv is None: raise SystemExit('no uv on ' + ob.name + ' ' + str([(a.name, a.domain, a.data_type) for a in me.attributes]))
    names = [m.name if m else '' for m in me.materials]
    return co, tl.reshape(-1, 3), tv.reshape(-1, 3), tm, ln, uv, names

def tubes(P, max_parts, seg, scale=0.62):
    """Replace every loose branch tube by a clean 3-sided tapered tube, keeping the longest ones."""
    key = np.round(P.reshape(-1, 3), 4); V, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
    g = coo_matrix((np.ones(len(inv) * 2), (np.r_[inv[:, 0], inv[:, 1]], np.r_[inv[:, 1], inv[:, 2]])), shape=(len(V),) * 2); nc, lab = connected_components(g, directed=False)
    lo = np.full((nc, 3), 1e9); hi = np.full((nc, 3), -1e9); np.minimum.at(lo, lab, V); np.maximum.at(hi, lab, V); length = np.linalg.norm(hi - lo, axis=1)
    pp, nn, uu = [], [], []
    for c in np.argsort(-length)[:max_parts]:
        v = V[lab == c]
        if len(v) < 6: continue
        m = v.mean(0); ax = np.linalg.svd(v - m, full_matrices=False)[2][0]
        if np.hypot(*(m + ax)[:2]) < np.hypot(*(m - ax)[:2]): ax = -ax
        t = (v - m) @ ax; q = np.linspace(t.min(), t.max(), seg + 1); pts, rad = [], []
        for k in range(seg + 1):
            w = np.exp(-((t - q[k]) / ((t.max() - t.min()) / seg * 0.45 + 1e-6)) ** 2); w /= w.sum(); cp = (v * w[:, None]).sum(0); pts.append(cp)
            d = (v - cp) - ((v - cp) @ ax)[:, None] * ax; rad.append((np.linalg.norm(d, axis=1) * w).sum() * scale + 0.002)
        pts[0] = pts[0] - ax * 0.04; e1 = np.cross(ax, [0, 0, 1.0]); e1 /= np.linalg.norm(e1) + 1e-9; e2 = np.cross(ax, e1)
        rad[-1] *= 0.35
        ring = [[pts[k] + (e1 * math.cos(a) + e2 * math.sin(a)) * min(rad[k], 0.09) for a in (0, 2.094, 4.189)] for k in range(seg + 1)]
        nr = [e1 * math.cos(a) + e2 * math.sin(a) for a in (0, 2.094, 4.189)]; L = t.max() - t.min()
        for k in range(seg):
            for a in range(3):
                b = (a + 1) % 3; q0, q1, q2, q3 = ring[k][a], ring[k][b], ring[k + 1][b], ring[k + 1][a]; v0, v1 = k / seg * L, (k + 1) / seg * L
                pp += [[q0, q1, q2], [q0, q2, q3]]; nn += [[nr[a], nr[b], nr[b]], [nr[a], nr[b], nr[a]]]; uu += [[(a * .1, v0), (a * .1 + .1, v0), (a * .1 + .1, v1)], [(a * .1, v0), (a * .1 + .1, v1), (a * .1, v1)]]
    return np.array(pp, 'f'), np.array(nn, 'f'), np.array(uu, 'f')

def mesh_from(P, N, UV, C, name, mat):
    """Triangle soup (n,3,*) to a welded mesh object."""
    n = len(P); key = np.concatenate([np.round(P.reshape(-1, 3), 4), np.round(UV.reshape(-1, 2), 4), np.round(N.reshape(-1, 3), 2)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    me = bpy.data.meshes.new(name); me.from_pydata(P.reshape(-1, 3)[first].tolist(), [], inv.reshape(-1, 3).tolist())
    uvl = me.uv_layers.new(name='UVMap'); vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi)
    uvl.data.foreach_set('uv', UV.reshape(-1, 2)[first][vi].astype('f').ravel())
    if C is not None:
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', C.reshape(-1, 4)[first].astype('f').ravel()); me.color_attributes.active_color = ca
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if N is not None:
        me.normals_split_custom_set_from_vertices(N.reshape(-1, 3)[first].tolist())
    me.materials.append(mat); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

def decimate(P, UV, target, name):
    """Collapse-decimate a triangle soup, returns new soup with smooth normals."""
    key = np.round(P.reshape(-1, 3), 4); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1, 3)
    good = (inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2]); inv = inv[good]; UVg = UV[good]
    me = bpy.data.meshes.new(name); me.from_pydata(P.reshape(-1, 3)[first].tolist(), [], inv.tolist()); uvl = me.uv_layers.new(name='UVMap')
    if len(uvl.data) == len(UVg) * 3: uvl.data.foreach_set('uv', UVg.astype('f').ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if target < len(inv):
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(inv); m.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me2
    co, tl, tv, tm, ln, uv, _ = arrays(ob); bpy.data.objects.remove(ob)
    return co[tv], ln[tl], uv[tl]

def mat(name): m = bpy.data.materials.new(name); return m
def tall(P, N, U, kind, extra=3):
    leaf = kind == 2; W = [P[~leaf] * 2, N[~leaf], U[~leaf]]; p, n, u = P[leaf], N[leaf], U[leaf]; key = np.round(p.reshape(-1, 3), 4); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
    g = coo_matrix((np.ones(len(inv) * 2), (np.r_[inv[:, 0], inv[:, 1]], np.r_[inv[:, 1], inv[:, 2]])), shape=(inv.max() + 1,) * 2); nc, lab = connected_components(g, directed=False); part = lab[inv[:, 0]]; size = np.bincount(part, minlength=nc); cen = np.stack([np.bincount(part, p.mean(1)[:, k], nc) for k in range(3)], 1) / size[:, None]
    r = np.random.default_rng(3); out = [W]; rad = np.hypot(cen[:, 0], cen[:, 1])[:, None] + 1e-6; er = np.concatenate([cen[:, :2] / rad, np.zeros((nc, 1))], 1); et = np.stack([-er[:, 1], er[:, 0], er[:, 2]], 1)
    for k in range(extra + 1):
        a = r.uniform(-.6, .6, nc) if k else np.zeros(nc); c2 = cen * 2; 
        if k: c2 = c2 - er * r.uniform(-.25, 1.0, (nc, 1)) * np.minimum(rad * 1.6, 1.0) + et * r.uniform(-.5, .5, (nc, 1)) * np.minimum(1, rad) + np.array([0, 0, 1.0]) * r.uniform(-.28, .22, (nc, 1))
        ca, sa = np.cos(a)[part][:, None], np.sin(a)[part][:, None]; rot = lambda v: np.stack([v[..., 0] * ca - v[..., 1] * sa, v[..., 0] * sa + v[..., 1] * ca, v[..., 2]], -1); d = p - cen[part][:, None, :]; out.append([c2[part][:, None, :] + rot(d) * 1.12, rot(n), u])
    kd = np.concatenate([np.zeros(len(W[0]), int)] + [np.full(len(p), 2)] * (extra + 1)); return np.concatenate([o[0] for o in out]).astype('f'), np.concatenate([o[1] for o in out]).astype('f'), np.concatenate([o[2] for o in out]).astype('f'), kd
def spire(P, kind):
    """Pull the upper crown in to the narrow point that spruces and firs have against the sky."""
    leaf = kind == 2; H = P[..., 2].max(); q = P[leaf].reshape(-1, 3); r = np.hypot(q[:, 0], q[:, 1]); b = np.clip((q[:, 2] / H * 40).astype(int), 0, 39); mid = np.arange(40) + .5
    w = np.array([np.percentile(r[b == i], 95) if (b == i).sum() > 20 else .3 for i in range(40)]); w = np.convolve(np.pad(w, 2, 'edge'), np.ones(5) / 5, 'valid'); t = mid / 40
    want = w.max() * 1.02 * np.clip((1.0 - t) / .52, 0, 1) ** .92 + .05; f = np.minimum(1, want / np.maximum(w, .05)); k = np.interp(P[..., 2] / H * 40, mid, f); k[kind == 1] = 1; Q = P.copy(); Q[..., :2] *= k[..., None]; return Q
def openness(cen, tris, out):
    """Share of the sky each twig sees past the branches around it. A card lets about half the light through its gaps."""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    v = tris.reshape(-1, 3); tree = BVHTree.FromPolygons(v.tolist(), np.arange(len(v)).reshape(-1, 3).tolist(), all_triangles=True); r = np.random.default_rng(2); D = r.normal(size=(20, 3)); D[:, 2] = np.abs(D[:, 2]) * .9 + .12; D /= np.linalg.norm(D, axis=1, keepdims=True); res = np.empty(len(cen))
    for i, c in enumerate(cen):
        o = Vector(c + out[i] * .06); tot = 0.0
        for d in D:
            dv = Vector(d); p, left, tr = o + dv * .10, 2.2, 1.0
            for _ in range(3):
                h = tree.ray_cast(p, dv, left)
                if h[0] is None: break
                tr *= .52; left -= h[3] + .02; p = h[0] + dv * .02
                if left <= 0: break
            tot += tr
        res[i] = tot / len(D)
    return res
M_WOOD, M_LEAF = mat(J['prefix'] + '_wood'), mat(J['prefix'] + '_leaf')
exported = []
for letter in ('abc' if JOB != 'pine' else ''):
    src = bpy.data.objects[J['mesh'].format(letter)]
    co, tl, tv, tm, ln, uv, names = arrays(src)
    kind = np.array([2 if ('twig' in n) else 1 if ('trunk' in n) else 0 for n in names])[tm]
    P, N, U = co[tv], ln[tl], uv[tl]
    if JOB in ('tall', 'larch'): P, N, U, kind = tall(P, N, U, kind)
    if JOB in ('fir', 'spruce', 'tall', 'larch'): P = spire(P, kind)
    leaf = kind == 2; H = P[..., 2].max()
    # Crown radius as a function of height, for occlusion and rounded normals
    lp = P[leaf].reshape(-1, 3); r = np.hypot(lp[:, 0], lp[:, 1]); zb = np.clip((lp[:, 2] / H * 40).astype(int), 0, 39)
    crown = np.array([np.percentile(r[zb == b], 92) if (zb == b).sum() > 20 else 0.5 for b in range(40)]); crown = np.convolve(np.pad(crown, 2, 'edge'), np.ones(5) / 5, 'valid')
    # Loose parts of the foliage: every twig is one or a few cards
    LP, LN, LU = P[leaf], N[leaf], U[leaf]; key = np.round(LP.reshape(-1, 3), 4); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
    g = coo_matrix((np.ones(len(inv) * 2), (np.r_[inv[:, 0], inv[:, 1]], np.r_[inv[:, 1], inv[:, 2]])), shape=(inv.max() + 1,) * 2); nc, lab = connected_components(g, directed=False); part = lab[inv[:, 0]]
    size = np.bincount(part, minlength=nc); cen = np.stack([np.bincount(part, LP.mean(1)[:, k], nc) for k in range(3)], 1) / size[:, None]
    od = np.stack([cen[:, 0], cen[:, 1], np.full(nc, .4)], 1); od /= np.linalg.norm(od, axis=1, keepdims=True); seen = openness(cen, LP, od); print('openness', np.percentile(seen, (5, 25, 50, 75, 95)).round(2))
    print(letter, 'H %.1f' % H, 'tris', len(P), 'leaf', leaf.sum(), 'parts', nc, 'mean size %.1f' % size.mean())
    order = rng.permutation(nc)
    for lod, (tT, tB, tL) in enumerate(J['lod']):
        # Wood
        wp, wn, wu = [], [], []
        for k, tgt in ((1, tT), (0, tB)):
            sel = kind == k
            if sel.sum() == 0 or tgt == 0: continue
            if k == 0: p, n, u = tubes(P[sel], tgt, 4 if lod == 0 else 2, .36 if JOB in ('tall', 'larch') else .62)
            else: p, n, u = decimate(P[sel], U[sel], tgt, 'w')
            if k == 1: # trunk: wrap the tiling bark around it
                a = np.arctan2(p[..., 1], p[..., 0]) / (2 * np.pi); a0 = a[:, :1]; a = a0 + (a - a0 + 0.5) % 1.0 - 0.5; u = np.stack([a * 2.0, p[..., 2] * 0.62], -1)
            wp.append(p); wn.append(n); wu.append(u)
        if JOB in ('spruce', 'tall', 'larch'): # explicit tapered trunk
            n = 6 if lod == 0 else 4; segs = 6; r0 = 0.0115 * H; tp, tn, tu = [], [], []
            for k in range(segs):
                for a in range(n):
                    c0, c1 = 2 * math.pi * a / n, 2 * math.pi * (a + 1) / n; z0, z1 = k / segs * H * .97 - .15, (k + 1) / segs * H * .97 - .15; f0, f1 = r0 * (1 - k / segs) + .006, r0 * (1 - (k + 1) / segs) + .006
                    q = [(math.cos(c0) * f0, math.sin(c0) * f0, z0), (math.cos(c1) * f0, math.sin(c1) * f0, z0), (math.cos(c1) * f1, math.sin(c1) * f1, z1), (math.cos(c0) * f1, math.sin(c0) * f1, z1)]
                    nr = [(math.cos(c0), math.sin(c0), 0), (math.cos(c1), math.sin(c1), 0)]; uvq = [(a / n, z0), ((a + 1) / n, z0), ((a + 1) / n, z1), (a / n, z1)]
                    tp += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]; tn += [[nr[0], nr[1], nr[1]], [nr[0], nr[1], nr[0]]]; tu += [[uvq[0], uvq[1], uvq[2]], [uvq[0], uvq[2], uvq[3]]]
            wp.append(np.array(tp, 'f')); wn.append(np.array(tn, 'f')); wu.append(np.array(tu, 'f'))
        wp, wn, wu = map(np.concatenate, (wp, wn, wu))
        sway = np.clip(np.hypot(wp[..., 0], wp[..., 1]) / 3.0, 0, 1) * 0.6; low = np.clip(wp[..., 2] / H, 0, 1)
        C = np.stack([0.55 + 0.45 * (1 - low * 0.5), sway, low, np.ones_like(low)], -1)
        o = mesh_from(wp, wn, wu, C, f"{J['prefix']}_{letter}_L{lod}_wood", M_WOOD); exported.append(o); nw = len(wp)
        # Foliage: keep a share of the twigs and enlarge them so the crown keeps its density
        cum = np.cumsum(size[order]); keep_n = max(1, int(np.searchsorted(cum, tL))); keep = np.zeros(nc, bool); keep[order[:keep_n]] = True
        share = keep_n / nc; grow = min(2.4, (1 / max(share, 1e-3)) ** 0.42)
        s = keep[part]; p = LP[s]; c = cen[part[s]][:, None, :]; p = c + (p - c) * grow; u = LU[s]; n = LN[s]
        hz = np.clip(p[..., 2] / H, 0, 1); cr = np.interp(hz * 40, np.arange(40) + 0.5, crown); rr = np.hypot(p[..., 0], p[..., 1]) / np.maximum(cr, 0.3)
        out = np.stack([p[..., 0], p[..., 1], np.full_like(rr, 0.35) * np.maximum(cr, 0.3)], -1); out /= np.linalg.norm(out, axis=-1, keepdims=True) + 1e-6
        flip = np.sign((n * out).sum(-1, keepdims=True)); flip[flip == 0] = 1; nn = n * flip * 0.45 + out * 0.75; nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
        ao = np.clip((seen[part[s]][:, None] - .10) / .62, .10, 1) * np.clip(.45 + .55 * np.clip(rr, 0, 1) ** 1.4, 0, 1)
        C = np.stack([ao, np.clip(rr, 0, 1), hz, np.ones_like(hz)], -1)
        o = mesh_from(p, nn, u, C, f"{J['prefix']}_{letter}_L{lod}_leaf", M_LEAF); exported.append(o)
        print('  LOD', lod, 'wood', nw, 'leaf', s.sum(), 'share %.2f grow %.2f' % (share, grow))
if exported:
    bpy.ops.object.select_all(action='DESELECT')
    for o in exported: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{J['prefix']}.glb", use_selection=True, export_materials='EXPORT', export_vertex_color='ACTIVE', export_yup=True, export_normals=True, export_image_format='NONE')
    print('glb MB', os.path.getsize(f"{OUT}/{J['prefix']}.glb") / 1e6)

# ---- Impostors: 8 views around each tree, albedo+alpha and normal.xy+occlusion ----
VIEWS, TW, TH = 8, 256, 512
sc = bpy.context.scene; T = f".cache/src/model/{J['src']}/textures/"
for o in list(bpy.data.objects): o.hide_render = True
def image(n, cs): i = bpy.data.images.load(os.path.abspath((J['drawn'] if n.startswith(J['twig']) and 'drawn' in J else T) + n + '_1k.png')); i.colorspace_settings.name = cs; return i
def shader(name, img, alpha, mode):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new
    out, em, tr, mx = [nt.nodes.new(t) for t in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeBsdfTransparent', 'ShaderNodeMixShader')]
    if mode == 'albedo': t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; L(t.outputs[0], em.inputs[0])
    else: # normal in red and green, ray-traced occlusion between the branches in blue
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Bake'; sp, cb, ao, mu = [nt.nodes.new(t) for t in ('ShaderNodeSeparateColor', 'ShaderNodeCombineColor', 'ShaderNodeAmbientOcclusion', 'ShaderNodeMath')]; mu.operation = 'MULTIPLY'; ao.samples = 3; ao.inputs['Distance'].default_value = 1.6; L(a.outputs[0], sp.inputs[0]); L(sp.outputs[0], cb.inputs[0]); L(sp.outputs[1], cb.inputs[1]); L(sp.outputs[2], mu.inputs[0]); L(ao.outputs['AO'], mu.inputs[1]); L(mu.outputs[0], cb.inputs[2]); L(cb.outputs[0], em.inputs[0])
    if alpha: t2 = nt.nodes.new('ShaderNodeTexImage'); t2.image = alpha; L(t2.outputs[0], mx.inputs[0])
    else: mx.inputs[0].default_value = 1
    L(tr.outputs[0], mx.inputs[1]); L(em.outputs[0], mx.inputs[2]); L(mx.outputs[0], out.inputs[0]); return m
I = {k: image(*v) for k, v in dict(bark=(J['bark'] + '_diff', 'sRGB'), twig=(J['twig'] + '_diff', 'sRGB'), al=(J['twig'] + '_alpha', 'Non-Color')).items()}
MA = {('wood', 'albedo'): shader('wa', I['bark'], None, 'albedo'), ('leaf', 'albedo'): shader('la', I['twig'], I['al'], 'albedo'), ('wood', 'normal'): shader('wn', None, None, 'normal'), ('leaf', 'normal'): shader('ln', None, I['al'], 'normal')}
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 32; sc.cycles.max_bounces = 0; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw' ; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
sc.render.resolution_x = TW; sc.render.resolution_y = TH; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'; sc.render.use_persistent_data = True
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co_ = bpy.data.objects.new('c', cam); sc.collection.objects.link(co_); sc.camera = co_
meta = {}
for letter in 'abc':
    src = bpy.data.objects[J['imp'].format(letter)]; co, tl, tv, tm, ln, uv, names = arrays(src); src = None
    kind = np.array([2 if ('twig' in n) else 1 if ('trunk' in n) else 0 for n in names])[tm]; P, N, U = co[tv].astype('f'), ln[tl], uv[tl].copy()
    if JOB in ('tall', 'larch'): P, N, U, kind = tall(P, N, U, kind)
    if JOB in ('fir', 'spruce', 'tall', 'larch'): P = spire(P, kind)
    H = float(P[..., 2].max()); R = float(np.percentile(np.hypot(P[..., 0], P[..., 1]), 99.7)); half = max(R * 1.04, H / 4 * 0.5); 
    trunk = kind == 1; a = np.arctan2(P[trunk][..., 1], P[trunk][..., 0]) / (2 * np.pi); a0 = a[:, :1]; U[trunk] = np.stack([(a0 + (a - a0 + .5) % 1 - .5) * 2, P[trunk][..., 2] * .62], -1)
    leaf = kind == 2; lp = P[leaf].reshape(-1, 3); r = np.hypot(lp[:, 0], lp[:, 1]); zb = np.clip((lp[:, 2] / H * 40).astype(int), 0, 39); crown = np.array([np.percentile(r[zb == b], 92) if (zb == b).sum() > 20 else .5 for b in range(40)])
    hz = np.clip(P[..., 2] / H, 0, 1); cr = np.maximum(np.interp(hz * 40, np.arange(40) + .5, crown), .3); rr = np.hypot(P[..., 0], P[..., 1]) / cr
    ao = np.where(leaf[:, None], np.clip(.42 + .58 * np.clip(rr, 0, 1) ** 1.4, 0, 1) * (.70 + .30 * hz), .85)
    out = np.stack([P[..., 0], P[..., 1], .35 * cr], -1); out /= np.linalg.norm(out, axis=-1, keepdims=True) + 1e-6; fl = np.sign((N * out).sum(-1, keepdims=True)); fl[fl == 0] = 1
    NN = np.where(leaf[:, None, None], N * fl * .45 + out * .75, N); NN /= np.linalg.norm(NN, axis=-1, keepdims=True) + 1e-6
    obs = {}
    for nm, sel in (('wood', ~leaf), ('leaf', leaf)):
        n = int(sel.sum()); me = bpy.data.meshes.new(nm); me.vertices.add(n * 3); me.vertices.foreach_set('co', P[sel].ravel()); me.loops.add(n * 3); me.loops.foreach_set('vertex_index', np.arange(n * 3, dtype='i')); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype='i')); me.update(calc_edges=True)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', U[sel].astype('f').ravel()); me.color_attributes.new('Bake', 'FLOAT_COLOR', 'POINT'); ob = bpy.data.objects.new(nm, me); sc.collection.objects.link(ob); obs[nm] = (ob, NN[sel].reshape(-1, 3), ao[sel].reshape(-1)); me.materials.append(MA[(nm, 'albedo')])
    cam.sensor_fit = 'VERTICAL'; cam.ortho_scale = max(H * 1.03, half * 4); half = cam.ortho_scale / 4; meta[letter] = dict(h=cam.ortho_scale, w=half * 2, H=H)
    for v in range(VIEWS):
        th = v / VIEWS * 2 * math.pi; d = np.array([math.sin(th), -math.cos(th), 0]); right = np.array([math.cos(th), math.sin(th), 0])
        co_.location = (*(d[:2] * 60), cam.ortho_scale / 2 - 0.02 * H); co_.rotation_euler = (math.pi / 2, 0, th)
        for mode in ('albedo', 'normal'):
            for nm, (ob, n3, ao3) in obs.items():
                ob.data.materials[0] = MA[(nm, mode)]
                if mode == 'normal':
                    c = np.stack([n3 @ right * .5 + .5, n3[:, 2] * .5 + .5, ao3, np.ones(len(n3))], -1); ob.data.color_attributes['Bake'].data.foreach_set('color', c.astype('f').ravel()); ob.data.update_tag()
            sc.view_settings.view_transform = 'Standard' if mode == 'albedo' else 'Raw'
            sc.render.filepath = os.path.abspath(f"{OUT}/imp/{J['prefix']}_{letter}_{v}_{mode}.png"); bpy.ops.render.render(write_still=True)
    for ob, *_ in obs.values(): bpy.data.objects.remove(ob)
import json; json.dump(meta, open(f"{OUT}/{J['prefix']}_imp.json", 'w')); print('impostors', meta)
