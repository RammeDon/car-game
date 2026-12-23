"""Undergrowth, rocks and dead wood: reduced meshes as one GLB, plus an atlas of cards for distant plants."""
import bpy, os, math, sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
OUT = '.cache/build/props'; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(11)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; done = []
def load(n):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'.cache/src/model/{n}/{n}.gltf')
    obs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in obs:
        bpy.context.view_layer.objects.active = o; o.select_set(True); m = o.matrix_world.copy(); o.parent = None; o.data.transform(m); o.matrix_world.identity(); o.select_set(False)
    return sorted(obs, key=lambda o: o.name)
def center(o, sink=0.0):
    co = np.empty(len(o.data.vertices) * 3, 'f'); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); co[:, :2] -= (co[:, :2].min(0) + co[:, :2].max(0)) / 2; co[:, 2] -= co[:, 2].min() + sink; o.data.vertices.foreach_set('co', co.ravel()); o.data.update(); return co
def decimate(o, target):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if target >= n: return
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / n; m.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
def finish(o, name, mat):
    o.name = name; o.data.name = name; o.data.materials.clear(); m = bpy.data.materials.get(mat) or bpy.data.materials.new(mat); o.data.materials.append(m)
    for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
    co = np.empty(len(o.data.vertices) * 3, 'f'); o.data.vertices.foreach_get('co', co); z = co.reshape(-1, 3)[:, 2]; h = np.clip(z / max(z.max(), 1e-3), 0, 1)
    c = np.stack([0.35 + 0.65 * h, h, h, np.ones_like(h)], -1); a = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', c.astype('f').ravel()); o.data.color_attributes.active_color = a; done.append(o)
for n, mat, tgt, sink in (('rock_moss_set_01', 'rock1', 800, .25), ('rock_moss_set_02', 'rock2', 700, .15), ('boulder_01', 'boulder', 1800, .12), ('tree_stump_01', 'stump1', 1600, .04), ('tree_stump_02', 'stump2', 1600, .04), ('dead_tree_trunk', 'log1', 1300, .04), ('dead_tree_trunk_02', 'log2', 1800, .10), ('dry_branches_medium_01', 'branch', 350, .01)):
    for i, o in enumerate(load(n)): center(o, sink); decimate(o, tgt); finish(o, f'{mat}_{i}', mat)
for i, o in enumerate(load('fern_02')): center(o, .01); decimate(o, 1300); finish(o, f'fern_{i}', 'fern')
for i, o in enumerate(load('shrub_02')):
    center(o, .03); decimate(o, 3000); finish(o, f'shrub_{i}', 'shrub')
# Grass clumps from single blades, colour in the vertices: root to tip and blade to blade
def clump(name, blades, hmin, hmax, spread, dry, heads, width=0.0045, seg=3):
    V, F, C = [], [], []
    for b in range(blades):
        a, r = rng.uniform(0, 2 * math.pi), spread * math.sqrt(rng.uniform()); x, y = math.cos(a) * r, math.sin(a) * r; h = rng.uniform(hmin, hmax) * (1 - 0.35 * r / spread); la = a + rng.normal(0, .7); lean = rng.uniform(.12, .75) * h; w = width * rng.uniform(.7, 1.5) * (1 + h); sd = np.array([-math.sin(la + rng.normal(0, .5)), math.cos(la), 0]); base = len(V)
        d = np.clip(dry + rng.normal(0, .28), 0, 1); green = np.array([.085, .13, .028]) * rng.uniform(.75, 1.35); straw = np.array([.42, .33, .15]) * rng.uniform(.7, 1.2); col = green * (1 - d) + straw * d; tip = col * .5 + straw * .5
        for k in range(seg + 1):
            t = k / seg; p = np.array([x + math.cos(la) * lean * t ** 2, y + math.sin(la) * lean * t ** 2, h * t * (1 - .18 * t * lean / h)]); ww = w * (1 - t ** 1.5); c = (col * (.35 + .65 * t) * (1 - t * .5) + tip * t * .5)
            if k < seg: V += [p - sd * ww, p + sd * ww]; C += [c, c]
            else: V += [p]; C += [c]
        for k in range(seg - 1): i = base + k * 2; F += [(i, i + 1, i + 3), (i, i + 3, i + 2)]
        i = base + (seg - 1) * 2; F += [(i, i + 1, i + 2)]
        if rng.uniform() < heads:
            p = np.array(V[-1]); up = np.array([math.cos(la) * .5, math.sin(la) * .5, 1]); up /= np.linalg.norm(up); i = len(V); hl = .055 * rng.uniform(.8, 1.5)
            for s2 in (sd, np.cross(sd, up)): i = len(V); V += [p - up * .02, p + up * hl * .5 + s2 * .009, p + up * hl, p + up * hl * .5 - s2 * .009]; C += [straw * .9] * 4; F += [(i, i + 1, i + 2), (i, i + 2, i + 3)]
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    V = np.array(V); C = np.concatenate([np.array(C), (V[:, 2:3] / hmax).clip(0, 1)], 1); a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', C.astype('f').ravel()); me.color_attributes.active_color = a
    me.uv_layers.new(name='UVMap'); m = bpy.data.materials.get('grass') or bpy.data.materials.new('grass'); me.materials.append(m); done.append(o)
    nr = np.stack([V[:, 0] * 1.2, V[:, 1] * 1.2, np.full(len(V), .55)], -1); nr /= np.linalg.norm(nr, axis=1, keepdims=True); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices(nr.tolist())
clump('grass_0', 46, .22, .52, .20, .25, .05); clump('grass_1', 42, .35, .85, .20, .62, .55); clump('grass_2', 44, .30, .72, .24, .88, .45); clump('grass_3', 60, .08, .24, .24, .18, 0)
bpy.ops.object.select_all(action='DESELECT')
for o in done: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT + '/props.glb', use_selection=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_materials='EXPORT')
print('PROPS', {o.name: len(o.data.polygons) for o in done}, os.path.getsize(OUT + '/props.glb') / 1e6)
# ---- Cards ----
sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 512; sc.render.image_settings.color_mode = 'RGBA'
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co_ = bpy.data.objects.new('c', cam); sc.collection.objects.link(co_); sc.camera = co_
def emit(name, tex=None, attr=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o, e = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs[0], o.inputs[0])
    if tex: t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(tex)); nt.links.new(t.outputs[0], e.inputs[0])
    else: a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = attr; nt.links.new(a.outputs[0], e.inputs[0])
    return m
mats = {'grass': emit('eg', attr='Color'), 'fern': emit('ef', '.cache/src/model/fern_02/textures/fern_02_diff_1k.jpg'), 'shrub': emit('es', '.cache/src/model/shrub_02/textures/shrub_02_diff_1k.jpg')}; nmat = emit('en', attr='Bake')
def card(idx, items, width):
    for o in bpy.data.objects:
        if o.type == 'MESH': o.hide_render = True
    made = []
    for (name, x, y, s, r) in items:
        src = bpy.data.objects[name]; o = src.copy(); o.data = src.data.copy(); sc.collection.objects.link(o); o.hide_render = False; o.location = (x, y, 0); o.scale = (s, s, s); o.rotation_euler = (0, 0, r); made.append((o, name.split('_')[0]))
        n = len(o.data.vertices); co = np.empty(n * 3, 'f'); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); wx = (co[:, 0] * math.cos(r) - co[:, 1] * math.sin(r)) * s + x; nx = np.clip(wx / width * 1.6, -.8, .8); h = np.clip(co[:, 2] * s / width, 0, 1)
        b = np.stack([nx * .5 + .5, np.full(n, .8), .3 + .7 * np.clip(h * 1.6, 0, 1), np.ones(n)], -1); a = o.data.color_attributes.new('Bake', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', b.astype('f').ravel())
    cam.ortho_scale = width; co_.location = (0, -20, width / 2); co_.rotation_euler = (math.pi / 2, 0, 0)
    for mode in ('albedo', 'normal'):
        for o, k in made: o.data.materials.clear(); o.data.materials.append(mats[k] if mode == 'albedo' else nmat)
        sc.view_settings.view_transform = 'Standard' if mode == 'albedo' else 'Raw'; sc.render.filepath = os.path.abspath(f'{OUT}/card_{idx}_{mode}.png'); bpy.ops.render.render(write_still=True)
    for o, _ in made: bpy.data.objects.remove(o)
def scatter(names, n, w, smin, smax): return [(names[rng.integers(len(names))], rng.uniform(-w, w), rng.uniform(-.3, .3), rng.uniform(smin, smax), rng.uniform(0, 6.28)) for _ in range(n)]
card(0, scatter(['grass_1', 'grass_2'], 9, .42, .8, 1.15), 1.25); card(1, scatter(['grass_1', 'grass_0'], 9, .42, .8, 1.15), 1.25); card(2, scatter(['grass_0', 'grass_3'], 10, .42, .9, 1.3), 1.25); card(3, scatter(['grass_2'], 9, .42, .8, 1.15), 1.25)
card(4, scatter(['fern_1', 'fern_2'], 3, .25, 1.2, 1.5), 1.6); card(5, scatter(['fern_0', 'fern_1', 'fern_3'], 4, .35, 1.2, 1.6), 1.6); card(6, [('shrub_0', 0, 0, 1, 0)], 1.8); card(7, [('shrub_1', 0, 0, 1, 1)], 1.6)
print('CARDS ok')
