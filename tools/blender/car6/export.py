"""Builds number 6, bakes ambient occlusion into vertex colours and writes public/assets/car/car6.glb and car6.json. Run from the root of
the repository: python tools/blender/car6/export.py . The livery is drawn by livery.py."""
import json, os, struct, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy, numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time()
from carlib import OBJ
import body, parts, interior
import shape as S
parts.place = lambda: None; interior.preview = lambda: None
body.build(); parts.build(); interior.build(); print('build %.0fs' % (time.time() - t))
OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/assets/car'
HUB = list(parts.HUB); LOOSE = ['steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons', 'arm_upper', 'arm_fore', 'glove']
CLEAR = [k for k in OBJ if k.startswith('glass') or 'lens' in k or k in ('pod_glass', 'tail_amber')]; sc = bpy.context.scene
for o in OBJ.values(): o.data.validate()   # drops doubled triangles
for k, o in OBJ.items(): a = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.ones(len(o.data.vertices) * 4, 'f')); o.data.color_attributes.active_color = a
sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = .9; sc.render.bake.target = 'VERTEX_COLORS'
for m in bpy.data.materials: m.use_nodes = True
# A ground plane so the underside gets dark
me = bpy.data.meshes.new('gnd'); me.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('gnd', me); sc.collection.objects.link(g)
def bake(names, hide):
    for k, o in OBJ.items(): o.hide_render = k in hide
    bpy.ops.object.select_all(action='DESELECT')
    for k in names: OBJ[k].select_set(True)
    bpy.context.view_layer.objects.active = OBJ[names[0]]; bpy.ops.object.bake(type='AO')
shell = [k for k in OBJ if k not in HUB + LOOSE + CLEAR]; bake(shell, set(HUB + LOOSE + CLEAR)); g.hide_render = True; bake([k for k in HUB if k != 'disc_holes'], set(OBJ) - set(HUB)); print('ao %.0fs' % (time.time() - t))
for k, o in OBJ.items():
    c = np.empty(len(o.data.vertices) * 4, 'f'); o.data.color_attributes['Color'].data.foreach_get('color', c); c = c.reshape(-1, 4); ao = np.clip(c[:, :1], 0, 1) ** .9; ao = .12 + .88 * ao; o.data.color_attributes['Color'].data.foreach_set('color', np.concatenate([ao, ao, ao, np.ones_like(ao)], 1).astype('f').ravel()); o.hide_render = False
bpy.data.objects.remove(g); bpy.ops.object.select_all(action='SELECT'); os.makedirs(OUT, exist_ok=True); f = OUT + '/car6.glb'
bpy.ops.export_scene.gltf(filepath=f, use_selection=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_materials='EXPORT', export_yup=True)
def slim(f):
    """Store the baked light with 8 instead of 16 bits per channel; that is all the car needs and saves a megabyte."""
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]; col = {p['attributes']['COLOR_0'] for m in j['meshes'] for p in m['primitives']}; owner = {a['bufferView']: i for i, a in enumerate(j['accessors'])}; out = b''
    for i, v in enumerate(j['bufferViews']):
        q = b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]; a = owner[i]
        if a in col and j['accessors'][a]['componentType'] == 5123: q = ((np.frombuffer(q, '<u2').astype('u4') + 128) // 257).astype('u1').tobytes(); j['accessors'][a]['componentType'] = 5121
        out += b'\0' * (-len(out) % 4); v['byteOffset'], v['byteLength'] = len(out), len(q); out += q
    out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out); h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    with open(f, 'wb') as g: g.write(struct.pack('<III', 0x46546C67, 2, 28 + len(h) + len(out)) + struct.pack('<II', len(h), 0x4E4F534A) + h + struct.pack('<II', len(out), 0x004E4942) + out)
slim(f); print('EXPORT %.2f MB, %d triangles, %.0fs' % (os.path.getsize(f) / 1e6, sum(len(o.data.polygons) for o in OBJ.values()), time.time() - t))

# ---- Measurements for the game: X left, Y up, Z forward ----
P = np.concatenate([np.array([v.co for v in OBJ[k].data.vertices]) for k in ('body', 'dark', 'surrounds', 'splitter', 'head_lens', 'tail_lens')]); size = lambda i: float(np.ptp(P[:, i])); r3 = lambda q: [round(float(x), 3) for x in q]; game = lambda p: r3((p[1], p[2], p[0]))
C = body.skin(); side = lambda x, z: C.side(x, z)[0]; top = lambda x, y: C.top(x, y)[0]; fr = lambda y, z: C.front(y, z)[0]; bk = lambda y, z: C.back(y, z)[0]; pair = lambda l: [game(p * [1, s, 1]) for p in l for s in (1, -1)]
wing_top = max(v.co.z for v in OBJ['wing'].data.vertices)
touch = pair([np.array(q, float) for q in [(1.70, .70, .20), (.70, .70, .19), (-.70, .70, .19), (-1.60, .70, .26)]] + [fr(.48, .28), side(1.70, .40), bk(.50, .33), side(-1.62, .42), side(.62, .42), side(-.62, .42), top(1.68, .68), side(-1.52, .90), top(.02, .47), top(-.50, .50), top(-1.05, .48), np.array([-1.70, .50, 1.40])]) + [game(q) for q in [(1.20, 0, .17), (0, 0, .185), (-1.40, 0, .22)]]
lower = pair([np.array(q, float) for q in [(1.72, .66, .20), (-1.60, .66, .24), (1.94, .52, .42), (-1.77, .56, .42), (1.62, .86, .55), (-1.56, .86, .60), (1.72, .66, .74), (-1.58, .70, .97)]]); cabin = pair([np.array(q, float) for q in [(.80, .74, .82), (-1.55, .68, .90), (.03, .50, 1.35), (-1.32, .48, 1.32), (-.50, .54, 1.375)]])
wz = [v.co for v in OBJ['glass_wind'].data.vertices]
J = {'id': 'car6', 'wheelbase': round(2 * S.WB, 4), 'trackF': S.TF, 'trackR': S.TR, 'tyreRadius': S.RW, 'tyreWidth': .200, 'length': round(size(1), 3), 'width': round(size(0), 3), 'height': round(float(P[:, 2].max()), 3), 'heightWing': round(wing_top, 3),
     'steering': {'at': [interior.DY, interior.WHEEL[1], interior.WHEEL[0]], 'tilt': interior.WHEEL[2]}, 'shoulder': [.195, .945, -.285], 'eye': [interior.DY, 1.150, -.250], 'bonnetCam': [0, 1.055, 1.20],
     'tailpipes': [[parts.TAILPIPE[1], parts.TAILPIPE[2], parts.TAILPIPE[0]]], 'headlamps': [game(np.array(body.HEADLAMPS[0]) * [1, s, 1] + [.060, 0, 0]) for s in (1, -1)], 'pods': [game(np.array(p) * [1, s, 1]) for p in parts.PODS for s in (1, -1)],
     'arches': {'front': S.WB, 'rear': -S.WB}, 'wipers': [r3(q) for q in parts.WIPERS], 'glass': {'wind': {'bottom': round(min(v.z for v in wz), 3), 'top': round(max(v.z for v in wz), 3)}},
     'touch': touch, 'lower': lower, 'cabin': cabin, 'materials': {'rim_white': {'color': [.62, .62, .60], 'roughness': .38, 'metalness': 0}}}
with open(OUT + '/car6.json', 'w') as h: h.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in J.items()) + '\n}\n')
