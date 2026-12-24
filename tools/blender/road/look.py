"""
Pictures of the shipped models in daylight, to judge them by. They are read back from public/assets/road, so what is seen is what the game gets.

    python tools/blender/road/look.py out.png van:5 van:15:200 cone:4      name:distance:yaw:height of the eye:aim height, several in a row: a+b+c, in one place: a+=b
    Options: --far (the far versions), --ao (only the baked occlusion), --size 640x400, --samples 20, --cols 3, --tint 8a2020, --sun 60, --fov 40
"""
import json, math, os, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/../../..')
import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw
A = sys.argv[1:]; opt = lambda k, d: A[A.index(k) + 1] if k in A else d
FAR, AO = '--far' in A, '--ao' in A; W, H = map(int, opt('--size', '640x400').split('x')); SPP, COLS = int(opt('--samples', 20)), int(opt('--cols', 3)); TINTS = [tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)) for c in opt('--tint', '7d8b94,8e1f1a,e4e3dc,24405e,51603f').split(',')]
skip = {i + 1 for i, a in enumerate(A) if a in ('--size', '--samples', '--cols', '--tint', '--sun', '--fov')}; items = [a.split(':') for i, a in enumerate(A) if not a.startswith('--') and i not in skip and i > 0]
D = 'public/assets/road/'; INFO = json.load(open(D + 'things.json')); BUILD = '.cache/road/'
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; bpy.ops.import_scene.gltf(filepath=D + 'things.glb'); objs = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}

def image(path, data=False): i = bpy.data.images.load(os.path.abspath(path)); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i
def poster():
    """Something to look at on the print areas."""
    f = BUILD + 'poster.png'; im = Image.new('RGB', (900, 600), (236, 230, 214)); g = ImageDraw.Draw(im); g.polygon([(0, 600), (0, 330), (260, 180), (430, 300), (620, 120), (900, 340), (900, 600)], fill=(38, 74, 82)); g.polygon([(0, 600), (900, 430), (900, 600)], fill=(196, 72, 34)); g.ellipse([640, 60, 760, 180], fill=(226, 158, 52)); g.rectangle([8, 8, 891, 591], outline=(30, 34, 38), width=10); im.save(f); return f
def material(name, tint=(1, 1, 1)):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear(); out = N.new('ShaderNodeOutputMaterial'); vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'Color' if 'Color' in objs[next(iter(objs))].data.color_attributes else objs[next(iter(objs))].data.color_attributes[0].name
    if AO and name.split('.')[0] not in ('glass',): e = N.new('ShaderNodeEmission'); r = N.new('ShaderNodeSeparateColor'); L.new(vc.outputs[0], r.inputs[0]); L.new(r.outputs[0], e.inputs[0]); L.new(e.outputs[0], out.inputs[0]); return m
    b = N.new('ShaderNodeBsdfPrincipled'); L.new(b.outputs[0], out.inputs[0]); k = name.split('.')[0]
    if k in ('things', 'tint'):
        c = N.new('ShaderNodeTexImage'); c.image = IMG[0]; n = N.new('ShaderNodeTexImage'); n.image = IMG[1]; s = N.new('ShaderNodeSeparateColor'); L.new(n.outputs[0], s.inputs[0]); L.new(s.outputs[2], b.inputs['Roughness'])
        q = N.new('ShaderNodeCombineColor'); q.inputs[2].default_value = 1; L.new(s.outputs[0], q.inputs[0]); L.new(s.outputs[1], q.inputs[1]); nm = N.new('ShaderNodeNormalMap'); nm.uv_map = 'UVMap'; L.new(q.outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L.new(c.outputs[0], x.inputs[6]); x.inputs[7].default_value = (*[((v + .055) / 1.055) ** 2.4 if v > .04 else v / 12.92 for v in tint], 1); L.new(x.outputs[2], b.inputs['Base Color'])
        if k == 'tint': b.inputs['Coat Weight'].default_value = .5; b.inputs['Coat Roughness'].default_value = .06
    elif k == 'glass':
        g, tr, mx, f = N.new('ShaderNodeBsdfGlossy'), N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeMixShader'), N.new('ShaderNodeFresnel'); g.inputs['Roughness'].default_value = .02; tr.inputs[0].default_value = (.42, .46, .45, 1); f.inputs[0].default_value = 1.5; L.new(f.outputs[0], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(g.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], out.inputs[0])
    elif k == 'lamp': L.new(vc.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .15; b.inputs['Emission Strength'].default_value = .15; L.new(vc.outputs[0], b.inputs['Emission Color'])
    elif k == 'window': b.inputs['Base Color'].default_value = (.03, .035, .04, 1); b.inputs['Roughness'].default_value = .04
    else: c = N.new('ShaderNodeTexImage'); c.image = IMG[2]; L.new(c.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5
    if k != 'glass':   # the game does not draw backs, so a triangle that looks the wrong way must show as a hole here too
        last = out.inputs[0].links[0].from_socket; mx, g, tr = N.new('ShaderNodeMixShader'), N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeBsdfTransparent'); L.new(g.outputs['Backfacing'], mx.inputs[0]); L.new(last, mx.inputs[1]); L.new(tr.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], out.inputs[0])
    return m
IMG = [image(BUILD + 'things.png') if os.path.exists(BUILD + 'things.png') else image(D + 'things.webp'), image(BUILD + 'things_n.png', True) if os.path.exists(BUILD + 'things_n.png') else image(D + 'things_n.webp', True), image(poster())]; MATS = {}
def mat(k, tint=0): key = f'{k}.{tint if k == "tint" else 0}'; MATS[key] = MATS.get(key) or material(key, TINTS[tint % len(TINTS)] if k == 'tint' else (1, 1, 1)); return MATS[key]

def ground():
    bpy.ops.mesh.primitive_plane_add(size=3000, location=(0, 0, -.002)); o = bpy.context.object; m = bpy.data.materials.new('ground'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; b.inputs['Roughness'].default_value = .95; c = N.new('ShaderNodeTexCoord'); s = N.new('ShaderNodeMapping'); s.inputs['Scale'].default_value = (.45, .45, .45); L.new(c.outputs['Object'], s.inputs[0]); t = N.new('ShaderNodeTexImage'); t.image = image('.cache/src/tex/gravel_floor_02/Diffuse.jpg'); L.new(s.outputs[0], t.inputs[0]); L.new(t.outputs[0], b.inputs['Base Color']); o.data.materials.append(m)
def world():
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; e = N.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.abspath('.cache/src/hdri/syferfontein_18d_clear_puresky.hdr')); c, m = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value[2] = math.radians(float(opt('--sun', 60))); L.new(c.outputs['Generated'], m.inputs[0]); L.new(m.outputs[0], e.inputs[0]); L.new(e.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = 1.0
for o in list(objs.values()): o.hide_render = True
ground(); AO or world(); sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP if not AO else 4; sc.cycles.use_denoising = not AO; sc.cycles.max_bounces = 5; sc.cycles.transparent_max_bounces = 12; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.view_settings.view_transform = 'Standard' if AO else 'AgX'; sc.view_settings.exposure = 0 if AO else -1.15; sc.render.use_persistent_data = True
if not AO: sc.view_settings.look = 'AgX - Medium High Contrast'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(float(opt('--fov', 36))); shots, x0 = [], 0
for i, it in enumerate(items):
    dist, yaw, eye = [float(it[k]) if len(it) > k and it[k] else d for k, d in ((1, 5), (2, 30), (3, 1.55))]; x0 += 80; new, x, tri, box = [], 0, 0, []; a = math.radians(yaw)
    for name in it[0].split('+'):   # several side by side: a+b+c, or in the same place: a+=b
        same = name[0] == '='; name = name.lstrip('='); x -= w * same if same else 0
        j = INFO[name]; lo, hi = np.array(j['low']), np.array(j['high']); up = 1.4 - (lo[1] + hi[1]) / 2 if name[:5] == 'plate' or name == 'sign_clamp' else 0; w = w if same else max(hi[0] - lo[0], .3) + .35; tri += j['far' if FAR else 'triangles']; box.append((x, x + w, max(lo[1], 0) + up, hi[1] + up, (lo[2] + hi[2]) / 2))
        for p in j['far_parts' if FAR else 'parts']: o = objs[p]; q = o.copy(); q.data = o.data.copy(); sc.collection.objects.link(q); q.hide_render = False; k = o.data.materials[0].name.split('.')[0]; q.data.materials.clear(); q.data.materials.append(mat(k, i + len(box) - 1)); q.parent = None; q.location = (x0 + x + w / 2 - (lo[0] + hi[0]) / 2, 0, up); new.append(q)
        x += w
    aim = float(it[4]) if len(it) > 4 and it[4] else (min(b[2] for b in box) + max(b[3] for b in box)) / 2; c = Vector((x0 + x / 2, -box[0][4], aim)); e = Vector((c.x + math.sin(a) * dist, c.y - math.cos(a) * dist, eye)); cam.location = e; cam.rotation_euler = (c - e).to_track_quat('-Z', 'Y').to_euler(); f = f'{BUILD}shot{os.getpid()}_{i}.png'; sc.render.filepath = os.path.abspath(f); bpy.ops.render.render(write_still=True); shots.append((f, f'{" ".join(it)}  {tri}')); [bpy.data.objects.remove(q) for q in new]
rows = math.ceil(len(shots) / COLS); im = Image.new('RGB', (W * min(COLS, len(shots)), H * rows)); g = ImageDraw.Draw(im)
for i, (f, t) in enumerate(shots): im.paste(Image.open(f).convert('RGB'), (i % COLS * W, i // COLS * H)); g.text((i % COLS * W + 6, i // COLS * H + 4), t, fill=(255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0))
im.save(A[0]); [os.remove(f) for f, _ in shots]
