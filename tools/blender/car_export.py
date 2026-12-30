"""Builds the car, bakes ambient occlusion into vertex colours and writes .cache/car/car17.glb, which tools/car/pack.ts turns into what the game loads."""
import json, sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time()
from carlib import OBJ
from glb import slim
import car_body, car_parts, car_interior
car_parts.place = lambda: None; car_interior.preview = lambda: None
car_body.build(); car_parts.build(); car_interior.build(); print('build %.0fs' % (time.time() - t))
HUB = ['tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms']; LOOSE = ['steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons', 'arm_upper', 'arm_fore', 'glove']
CLEAR = [k for k in OBJ if k.startswith(('glass', 'visor')) or 'lens' in k or k == 'pod_glass']; sc = bpy.context.scene
for k, o in OBJ.items(): a = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.ones(len(o.data.vertices) * 4, 'f')); o.data.color_attributes.active_color = a
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = .9; sc.render.bake.target = 'VERTEX_COLORS'
for m in bpy.data.materials: m.use_nodes = True
# A ground plane so the underside gets dark
me = bpy.data.meshes.new('gnd'); me.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('gnd', me); sc.collection.objects.link(g)
def bake(names, hide):
    for k, o in OBJ.items(): o.hide_render = k in hide
    bpy.ops.object.select_all(action='DESELECT')
    for k in names: OBJ[k].select_set(True)
    bpy.context.view_layer.objects.active = OBJ[names[0]]; bpy.ops.object.bake(type='AO')
body = [k for k in OBJ if k not in HUB + LOOSE + CLEAR]; bake(body, set(HUB + LOOSE + CLEAR)); g.hide_render = True; bake([k for k in HUB if k != 'disc_holes'], set(OBJ) - set(HUB)); print('ao %.0fs' % (time.time() - t))
for k, o in OBJ.items():
    c = np.empty(len(o.data.vertices) * 4, 'f'); o.data.color_attributes['Color'].data.foreach_get('color', c); c = c.reshape(-1, 4); ao = np.clip(c[:, :1], 0, 1) ** .9; ao = .12 + .88 * ao; o.data.color_attributes['Color'].data.foreach_set('color', np.concatenate([ao, ao, ao, np.ones_like(ao)], 1).astype('f').ravel()); o.hide_render = False
car_body.EX.soot(OBJ); bpy.data.objects.remove(g); bpy.ops.object.select_all(action='SELECT'); OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/assets/car'; RAW = sys.argv[1] if len(sys.argv) > 1 else '.cache/car'; os.makedirs(OUT, exist_ok=True); os.makedirs(RAW, exist_ok=True); f = RAW + '/car17.glb'
bpy.ops.export_scene.gltf(filepath=f, use_selection=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_materials='EXPORT', export_yup=True); slim(f); print('EXPORT %.2f MB, %d triangles, %.0fs' % (os.path.getsize(f) / 1e6, sum(len(o.data.polygons) for o in OBJ.values()), time.time() - t))
# Only the pipe is measured here; everything else in car17.json is written by hand
import re; j = 'public/assets/car/car17.json'; t = re.sub(r'"tailpipes": \[\[.*?\]\]', '"tailpipes": ' + json.dumps(car_body.EX.tailpipes()), open(j).read()); open(OUT + '/car17.json', 'w').write(t)
