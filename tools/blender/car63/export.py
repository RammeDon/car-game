"""Builds number 63, bakes ambient occlusion into vertex colours and writes .cache/car/car63.glb (then tools/car/pack.ts) and public/assets/car/car63.json. Run from the root of the repository."""
import sys, os, time, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time()
from build import build; from data import data; from glb import slim
OBJ = build(); print('build %.0fs' % (time.time() - t))
HUB = ['tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms']; LOOSE = ['steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons', 'arm_upper', 'arm_fore', 'glove']
CLEAR = [k for k in OBJ if k.startswith(('glass', 'visor')) or 'lens' in k or k == 'pod_glass']; sc = bpy.context.scene
for k, o in OBJ.items(): a = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.ones(len(o.data.vertices) * 4, 'f')); o.data.color_attributes.active_color = a
sc.render.engine = 'CYCLES'; sc.cycles.samples = 96; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = .9; sc.render.bake.target = 'VERTEX_COLORS'
for m in bpy.data.materials: m.use_nodes = True
me = bpy.data.meshes.new('gnd'); me.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('gnd', me); sc.collection.objects.link(g)   # a ground plane so the underside gets dark
def bake(names, hide):
    for k, o in OBJ.items(): o.hide_render = k in hide
    bpy.ops.object.select_all(action='DESELECT')
    for k in names: OBJ[k].select_set(True)
    bpy.context.view_layer.objects.active = OBJ[names[0]]; bpy.ops.object.bake(type='AO')
# The auxiliary lamps can be taken off: they are baked with the body, but leave no shadow on it
pods = [k for k in OBJ if k.startswith('pod_') and k not in CLEAR]; body = [k for k in OBJ if k not in HUB + LOOSE + CLEAR + pods]; bake(body, set(HUB + LOOSE + CLEAR + pods)); bake(pods, set(HUB + LOOSE + CLEAR)); g.hide_render = True; bake([k for k in HUB if k != 'disc_holes'], set(OBJ) - set(HUB)); print('ao %.0fs' % (time.time() - t))
def calm(o, c, n=3):
    """Takes the grain out of the baked shade: every corner moves towards its neighbours, corners at the same place share one value where they face the same way."""
    m = o.data; e = np.empty(len(m.edges) * 2, 'i'); m.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); P = np.empty(len(m.vertices) * 3, 'f'); m.vertices.foreach_get('co', P); P = P.reshape(-1, 3); w = 1 / (np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) + .004)
    for _ in range(n): s = np.bincount(e[:, 0], w * c[e[:, 1]], len(c)) + np.bincount(e[:, 1], w * c[e[:, 0]], len(c)); t = np.bincount(e[:, 0], w, len(c)) + np.bincount(e[:, 1], w, len(c)); c = np.where(t > 0, .45 * c + .55 * s / np.maximum(t, 1e-9), c)
    return c
for k, o in OBJ.items():
    c = np.empty(len(o.data.vertices) * 4, 'f'); o.data.color_attributes['Color'].data.foreach_get('color', c); c = c.reshape(-1, 4); ao = np.clip(calm(o, c[:, 0])[:, None], 0, 1) ** .9; ao = .12 + .88 * ao; o.data.color_attributes['Color'].data.foreach_set('color', np.concatenate([ao, ao, ao, np.ones_like(ao)], 1).astype('f').ravel()); o.hide_render = False
from body import EX; EX.soot(OBJ); bpy.data.objects.remove(g); bpy.ops.object.select_all(action='SELECT'); OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/assets/car'; RAW = sys.argv[1] if len(sys.argv) > 1 else '.cache/car'; os.makedirs(OUT, exist_ok=True); os.makedirs(RAW, exist_ok=True); f = RAW + '/car63.glb'
bpy.ops.export_scene.gltf(filepath=f, use_selection=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_materials='EXPORT', export_yup=True); slim(f); json.dump(data(), open(OUT + '/car63.json', 'w'), indent=1); print('EXPORT %.2f MB, %d triangles, %.0fs' % (os.path.getsize(f) / 1e6, sum(len(o.data.polygons) for o in OBJ.values()), time.time() - t))
