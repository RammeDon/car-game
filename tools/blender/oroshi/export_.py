"""Builds one Oroshi, bakes ambient occlusion into the vertex colours and writes .cache/car/<id>.glb (then: npx tsx tools/car/pack.ts <id>) and
public/assets/car/<id>.json with the measurements for the game. Called by the export.py of every car:

    python tools/blender/car12/export.py [folder]      from the root of the repository; livery.py draws the picture"""
import json, os, sys, time
import bpy
import numpy as np
import carlib, kit
from bolton import caster
from glb import slim

HUB = ['tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms']; LOOSE = ['steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons', 'arm_upper', 'arm_fore', 'glove']
r3 = lambda q: [round(float(x), 3) for x in q]; game = lambda p: r3((p[1], p[2], p[0])); pair = lambda l: [game(np.array(p, float) * [1, s, 1]) for p in l for s in (1, -1)]

def bake(O, samples=24):
    clear = [k for k in O if k.startswith(('glass', 'visor', 'sunstrip_in')) or 'lens' in k or k in ('pod_glass', 'tail_amber', 'tail_clear', 'repeater')]; sc = bpy.context.scene
    for k, o in O.items(): o.data.validate(); a = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.ones(len(o.data.vertices) * 4, 'f')); o.data.color_attributes.active_color = a
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = .9; sc.render.bake.target = 'VERTEX_COLORS'
    for m in bpy.data.materials: m.use_nodes = True
    # A ground plane so the underside gets dark
    me = bpy.data.meshes.new('gnd'); me.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('gnd', me); sc.collection.objects.link(g)
    def go(names, hide):
        for k, o in O.items(): o.hide_render = k in hide
        bpy.ops.object.select_all(action='DESELECT')
        for k in names: O[k].select_set(True)
        bpy.context.view_layer.objects.active = O[names[0]]; bpy.ops.object.bake(type='AO')
    skip = set(HUB + LOOSE + clear); go([k for k in O if k not in skip], skip); g.hide_render = True; go([k for k in HUB if k != 'disc_holes'], set(O) - set(HUB))
    for o in O.values(): d = o.data.color_attributes['Color'].data; c = np.empty(len(o.data.vertices) * 4, 'f'); d.foreach_get('color', c); c = c.reshape(-1, 4); ao = .12 + .88 * np.clip(c[:, :1], 0, 1) ** .9; d.foreach_set('color', np.concatenate([ao, ao, ao, np.ones_like(ao)], 1).astype('f').ravel()); o.hide_render = False
    bpy.data.objects.remove(g)

def run(id_, S, mods, more, out=None):
    """mods: body, parts, interior. more(C, wing_top): what only this car knows for its JSON."""
    t = time.time(); OUT, RAW = out or 'public/assets/car', out or '.cache/car'; os.makedirs(OUT, exist_ok=True); os.makedirs(RAW, exist_ok=True); body, parts, interior = mods
    for m in mods: m.build()
    print('build %.0fs' % (time.time() - t), sum(len(q) for q, _ in kit.PARTS.values()), 'triangles'); bpy.ops.wm.read_factory_settings(use_empty=True); carlib.OBJ.clear()
    for k, (q, m) in kit.PARTS.items(): carlib.add(k, q, m, tol=2e-5)
    O = carlib.OBJ; bake(O); print('ao %.0fs' % (time.time() - t)); body.EX.soot(O); f = f'{RAW}/{id_}.glb'; bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=f, use_selection=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_materials='EXPORT', export_yup=True); slim(f); print('EXPORT %.2f MB, %d triangles, %.0fs' % (os.path.getsize(f) / 1e6, sum(len(o.data.polygons) for o in O.values()), time.time() - t))
    P = np.concatenate([kit.PARTS[k][0].P.reshape(-1, 3) for k in ('body', 'dark', 'surrounds', 'splitter', 'head_lens', 'tail_lens') if k in kit.PARTS]); size = lambda i: round(float(np.ptp(P[:, i])), 3); wz = kit.PARTS['glass_wind'][0].P[..., 2]
    J = {'id': id_, 'wheelbase': round(2 * S.WB, 4), 'trackF': S.TF, 'trackR': S.TR, 'tyreRadius': S.RW, 'tyreWidth': getattr(S, 'TYRE', .220), 'length': size(0), 'width': size(1), 'height': round(float(P[:, 2].max()), 3), 'heightWing': round(float(kit.PARTS['wing'][0].P[..., 2].max()), 3),
         'steering': S.STEERING, **more['seat'], 'tailpipes': body.EX.tailpipes(), 'headlamps': [game(np.array(body.LAMPS[0]) * [1, s, 1]) for s in (1, -1)], 'pods': [game(np.array(p) * [1, s, 1]) for p in parts.PODS for s in (1, -1)], 'arches': {'front': S.WB, 'rear': -S.WB}, 'wipers': [r3(q) for q in parts.WIPERS], 'glass': {'wind': {'bottom': round(float(wz.min()), 3), 'top': round(float(wz.max()), 3)}},
         'touch': pair(more['touch']) + [game(q) for q in more['keel']], 'lower': pair(more['lower']), 'cabin': pair(more['cabin']), 'materials': S.MATERIALS}
    with open(f'{OUT}/{id_}.json', 'w') as h: h.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in J.items()) + '\n}\n')
    print({k: J[k] for k in ('length', 'width', 'height', 'heightWing', 'tailpipes', 'headlamps', 'glass')})
