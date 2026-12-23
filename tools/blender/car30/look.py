"""Check pictures of a finished car file, any car the same way:
python look.py <car.glb|car.blend> <livery picture> <car.json|-> <out prefix> <view> [<view> ...] [size=960x540] [spp=20] [night] [lock=35] [bump=.145]
[floor=0: without the ground] [cull=1: back faces vanish as in the game] [noglass=1] [glare=2: exposure]
Views of exhaust and crew that follow the measurements of the car: pipe pipein piper piplow tunnel2 below, crewf crewl crewr heads headL headR mate lap."""
import sys, os, math, json, re; import bpy, numpy as np
from mathutils import Vector, Matrix
HUB = ['tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms']; SPIN = HUB[:5]; STEER = ['steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons']; ARM = ['arm_upper', 'arm_fore', 'glove']
VIEWS = {'front': ((4.6, 3.3, 1.25), (.30, 0, .60), 42), 'rear': ((-4.8, 3.2, 1.75), (-.25, 0, .60), 42), 'side': ((0, 9.5, .95), (0, 0, .70), 62), 'right': ((0, -9.5, .95), (0, 0, .70), 62), 'top': ((-.4, 1.6, 6.6), (0, 0, .5), 42), 'nose': ((4.9, .9, .95), (1.2, 0, .58), 55), 'tail': ((-4.9, .8, 1.2), (-1.2, 0, .62), 50), 'chase': ((-5.9, 0, 2.35), (1.5, 0, .85), 32), 'inside': ((-.95, 1.9, 1.5), (.1, 0, .85), 60),
    'lamp': ((3.25, 1.05, .85), (1.95, .50, .60), 50), 'wheelF': ((2.1, 2.5, .60), (1.28, .72, .42), 60), 'wheelR': ((-2.3, 2.5, .65), (-1.28, .72, .45), 60), 'taill': ((-3.4, 1.15, 1.05), (-2.0, .35, .70), 48), 'wing': ((-3.2, 1.7, 1.75), (-1.85, 0, 1.1), 50), 'low': ((3.7, 2.3, .42), (.6, 0, .55), 42), 'front2': ((4.9, -2.6, 1.6), (.2, 0, .55), 45), 'rearlow': ((-4.0, -1.9, .55), (-1.0, 0, .60), 45), 'glass': ((1.9, 2.4, 1.55), (.1, .3, 1.05), 55), 'under': ((2.8, 1.2, -.9), (0, 0, .3), 35), 'bonnet': ((0, 0, 1.06), (3.0, 0, .75), 20), 'doorc': ((1.15, 1.75, .55), (.70, .80, .37), 70), 'dials': ((-.30, .37, 1.10), (.36, .37, .88), 40), 'cpillar': ((-2.0, 1.75, 1.45), (-1.0, .55, 1.12), 65), 'header': ((1.05, 1.15, 1.62), (.10, .50, 1.32), 70), 'scuttle': ((1.5, 1.25, 1.35), (.45, .55, 1.0), 60), 'bonnetc': ((1.02, 0, 1.045), (4.0, 0, .75), 20), 'plan': ((0, 0, 9), (0, 0, 0), 62), 'ahead': ((9.5, 0, .85), (0, 0, .66), 70), 'behind': ((-9.5, 0, .85), (0, 0, .66), 70)}
def near_views(J):
    """Views that hang on the measurements of the car: the tail pipe and the two seats."""
    t = J['tailpipes'][0]; x, y, z = t[2], t[0], t[1]; s = 1 if y > 0 else -1; e = J['eye']; ex, ey, ez = e[2], e[0], e[1]
    return {'pipe': ((x - .85, y - s * .34, z + .26), (x + .10, y, z), 62), 'pipein': ((x - .75, y - s * .07, z + .09), (x + .10, y, z), 85), 'piper': ((x - 1.25, y + s * .75, .62), (x + .20, y * .5, z + .06), 48), 'piplow': ((x - 1.15, y * .2, .10), (x + .60, y * .35, .30), 34), 'tunnel': ((x - .55, y * .25, .07), (x + 1.60, y * .1, .23), 22), 'below': ((x - .55, y * 1.5, -.85), (x + 1.05, y * .2, .25), 36), 'tunnel2': ((x - .10, y * .15, .09), (x + 1.2, y * .25, .29), 20),
        'crewf': ((2.55, .25, 1.62), (ex - .02, 0, ez - .16), 58), 'crewl': ((ex + .45, ey + 2.05, ez + .12), (ex + .06, ey, ez - .10), 62), 'crewr': ((ex + .45, -ey - 2.05, ez + .12), (ex + .10, -ey, ez - .12), 62), 'heads': ((ex + 1.05, .10, ez + .12), (ex, 0, ez - .10), 34), 'headL': ((ex + .75, ey + .55, ez + .10), (ex, ey, ez - .04), 75), 'headR': ((ex + .75, -ey - .55, ez + .10), (ex, -ey, ez - .04), 75), 'mate': ((ex, ey, ez), (ex + .30, ey - 1.0, ez - .22), 21), 'lap': ((ex, ey, ez), (ex + .62, ey + .06, ez - .60), 21), 'across': ((ex + .28, ey + .10, ez + .16), (ex + .10, -ey, ez - .25), 26)}
b2 = lambda q: Vector((q[1], -q[0], q[2])); game = lambda q: Vector((q[0], -q[2], q[1]))   # car axes, game axes -> Blender

def mat(name, col, rough=.5, metal=0.0, coat=0.0, alpha=1.0, emit=None, k=1.0):
    m = bpy.data.materials.get(name)
    if not m: return None
    m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF'); i = b.inputs; [m.node_tree.links.remove(l) for s in i for l in s.links]; i['Base Color'].default_value = (*col, 1); i['Roughness'].default_value = rough; i['Metallic'].default_value = metal; i['Coat Weight'].default_value = coat; i['Coat Roughness'].default_value = .03; i['Alpha'].default_value = alpha
    if emit: i['Emission Color'].default_value = (*emit, 1); i['Emission Strength'].default_value = k
    else: i['Emission Strength'].default_value = 0
    return m
def materials(livery, lamps=False, extra={}):
    """The game's colours, translated for Cycles."""
    M = mat; e = 1.0 if lamps else 0.0
    M('black_plastic', (.016,) * 3, .62); M('black_gloss', (.014,) * 3, .20, 0, .6); M('rubber', (.020,) * 3, .88); M('gold', (.62, .40, .13), .34, .95); M('steel', (.40, .40, .41), .36, 1); M('alu', (.68, .68, .70), .40, 1); M('red', (.46, .022, .016), .48); M('chrome', (.86, .87, .88), .10, 1); M('mirror', (.9, .9, .9), .05, 1); M('flap', (.20, .013, .011), .7); M('lamp_black', (.02,) * 3, .35); M('carbon', (.036,) * 3, .42); M('dash', (.032,) * 3, .95); M('lining', (.052,) * 3, .92); M('fabric', (.036,) * 3, .95); M('harness', (.42, .02, .018), .8); M('cage', (.085, .088, .096), .58); M('suede', (.018,) * 3, .96); M('yellow', (.75, .62, .03), .6); M('suit', (.021, .031, .088), .94); M('glove', (.05, .05, .052), .8); M('white', (.72,) * 3, .7)
    M('emit_head', (1, 1, 1), .3, emit=(1, .96, .86) if lamps else None, k=30); M('emit_tail', (.35, .01, .008), .35, emit=(1, .03, .012) if lamps else None, k=3); M('emit_brake', (.35, .01, .008), .35, emit=(1, .055, .025) if lamps else None, k=12); M('gauge', (.01,) * 3, .25, emit=(.10, .12, .15)); M('trip', (.01,) * 3, .25, emit=(.05, .35, .16))
    M('glass', (.004,) * 3, .03, 0, 0, .45); M('glass_front', (.006,) * 3, .03, 0, 0, .14); M('lens', (.02,) * 3, .03, 0, 0, .12); M('lens_red', (.16, .003, .003), .05, 0, 0, .55); M('lens_orange', (.8, .22, .02), .06, 0, 0, .7)
    for k, v in extra.items(): M(k, v['color'], v['roughness'], v['metalness'])
    h = M('helmet', (.78, .79, .80), .18, 0, 1)
    if h and livery != '-':   # lacquer where the atlas says paint, dull cloth or vinyl elsewhere
        nt = h.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(livery)); t.image.alpha_mode = 'CHANNEL_PACKED'; nt.links.new(t.outputs[0], b.inputs['Base Color'])
        for out, key in (((.88, .18), 'Roughness'), ((0, 1), 'Coat Weight')): r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .25; r.inputs[2].default_value = 1; r.inputs[3].default_value, r.inputs[4].default_value = out; nt.links.new(t.outputs[1], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs[key])
    p = bpy.data.materials.get('paint')
    if p and livery != '-':
        M('paint', (.5, .5, .5), .35, 0, 1); nt = p.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(livery)); t.image.alpha_mode = 'CHANNEL_PACKED'; nt.links.new(t.outputs[0], b.inputs['Base Color']); r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .25; r.inputs[2].default_value = 1; r.inputs[4].default_value = .78; nt.links.new(t.outputs[1], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Metallic'])
    elif p: M('paint', (.55, .55, .55), .35, .3, 1)

DOUBLE = {'black_gloss', 'steel', 'chrome', 'flap', 'lamp_black', 'carbon', 'lining', 'fabric', 'harness', 'pipe', 'floor_m'}
def cull():
    """Back faces vanish as in the game, which draws most materials from one side only: shows holes that Cycles would hide."""
    for m in bpy.data.materials:
        if m.name in DOUBLE or m.name.startswith(('glass', 'lens')) or not m.use_nodes: continue
        nt = m.node_tree; o = next((q for q in nt.nodes if q.type == 'OUTPUT_MATERIAL'), None); b = nt.nodes.get('Principled BSDF')
        if not o or not b: continue
        g, t, x = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader'); nt.links.new(g.outputs['Backfacing'], x.inputs[0]); nt.links.new(b.outputs[0], x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], o.inputs[0])

def pipes():
    """Exhaust as the game has it: one brownish metal, shaded by the red channel of the vertex colours; the tint of the other two is shown as well."""
    q = [o for o in bpy.data.objects if o.name.startswith('exhaust') and o.data.color_attributes]
    if not q: return
    m = bpy.data.materials.get('pipe') or bpy.data.materials.new('pipe'); mat('pipe', (.30, .285, .27), .42, 1); nt = m.node_tree; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = q[0].data.color_attributes[0].name; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1; nt.links.new(a.outputs[0], x.inputs[6]); x.inputs[7].default_value = (.34, .325, .31, 1); nt.links.new(x.outputs[2], nt.nodes['Principled BSDF'].inputs['Base Color'])
    for o in q: o.data.materials.clear(); o.data.materials.append(m)

def place(J, lock=0.0, bump=0.0):
    """Wheels, steering wheel and arms where the game puts them."""
    O = bpy.data.objects; sc = bpy.context.scene.collection
    def dup(n, M): o = O[n].copy(); o.name = 'p_' + n; sc.objects.link(o); o.matrix_world = M @ O[n].matrix_world; return o
    for front in (1, 0):
        for s in (1, -1):
            T = Matrix.Translation(game((s * J['trackF' if front else 'trackR'] / 2, J['tyreRadius'] + bump, J['wheelbase'] / 2 * (1 if front else -1)))) @ Matrix.Rotation(math.radians(lock) if front else 0, 4, 'Z')
            if bump: T = T @ Matrix.Rotation(-s * (.035 + .55 * bump), 4, 'Y')   # camber as in vehicle.ts
            for n in HUB: dup(n, T if s > 0 else T @ (Matrix.Rotation(math.pi, 4, 'Z') if n in SPIN else Matrix.Scale(-1, 4, (1, 0, 0))))
    S = J['steering']; W = Matrix.Translation(game(S['at'])) @ Matrix.Rotation(S['tilt'], 4, 'X')
    for n in STEER: dup(n, W)
    dx, sy, sz = J['shoulder']; c = game(S['at'])
    for side in (1, -1):
        th = side * 1.35; H = W @ game((math.sin(th) * .168, math.cos(th) * .168, -.012)); A = game((S['at'][0] + side * dx, sy, sz)); D = H - A; L = D.length; u, f = .30, .285; m = min(L, u + f - .004); k = (u * u - f * f + m * m) / (2 * m); hh = math.sqrt(max(0, u * u - k * k)); D.normalize(); P = game((side * .55, -1, -.1)); P = (P - D * P.dot(D)).normalized(); E = A + D * k + P * hh
        aim = lambda a, b: Matrix.Translation(a) @ (b - a).to_track_quat('-Y', 'Z').to_matrix().to_4x4() @ Matrix.Diagonal((1, (b - a).length * 1.03, 1, 1))
        q = E + (H - E).normalized() * max(.05, (H - E).length - .118); dup('arm_upper', aim(A, E)); dup('arm_fore', aim(E, q))
        fz = (H - E).normalized(); fx = (W.to_3x3() @ game((-side * math.cos(th), side * math.sin(th), 0))); fx = (fx - fz * fx.dot(fz)).normalized(); fx = -fx if side > 0 else fx; fy = fz.cross(fx); R = Matrix.Identity(4)
        for i in range(3): R[i][0], R[i][1], R[i][2] = fx[i], -fz[i], fy[i]
        dup('glove', Matrix.Translation(H) @ R @ Matrix.Scale(-1 if side > 0 else 1, 4, (1, 0, 0)))
    for n in HUB + STEER + ARM: O[n].hide_render = True

def studio(samples, res, threads=2, hdri='.cache/src/hdri/kloofendal_28d_misty_puresky.hdr', night=False):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = samples; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 6; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.transparent_max_bounces = 12; c.caustics_reflective = c.caustics_refractive = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = threads; sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; me = bpy.data.meshes.new('studio_floor'); me.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('studio_floor', me); sc.collection.objects.link(o); m = bpy.data.materials.new('floor_m'); me.materials.append(m); mat('floor_m', (.20, .19, .175) if not night else (.05, .05, .055), .9 if not night else .25)
    if not night: env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.abspath(hdri)); nt.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .55; return
    bg.inputs[0].default_value = (.010, .012, .020, 1); bg.inputs[1].default_value = 1
    for loc, size, col, e, aim in (((3.5, 4.5, 3.2), (4.5, .12), (1, .10, .45), 260, (0, 0, .5)), ((-3.5, 4.0, 3.0), (4.5, .12), (.05, .55, 1), 260, (0, 0, .5)), ((-1, -4.5, 3.0), (5, .12), (.45, .15, 1), 220, (0, 0, .5)), ((0, 0, 3.6), (.3, 5), (1, .86, .68), 90, (0, 0, 0))):
        l = bpy.data.lights.new('n', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.color = col; l.energy = e; q = bpy.data.objects.new('n', l); sc.collection.objects.link(q); q.location = b2(loc); q.rotation_euler = (b2(aim) - b2(loc)).to_track_quat('-Z', 'Y').to_euler()

def shot(path, p, t, f):
    sc = bpy.context.scene; cam = bpy.data.objects.get('cam')
    if not cam: cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = .02
    cam.data.lens = f; cam.location = b2(p); cam.rotation_euler = (b2(t) - b2(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.abspath(path); bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    a = sys.argv[1:]; o = dict(x.split('=') for x in a if '=' in x); night = 'night' in a; a = [x for x in a if '=' not in x and x != 'night']; src, livery, js, out, *views = a; J = json.load(open(js)) if js != '-' else {'wheelbase': 2.54, 'trackF': 1.54, 'trackR': 1.54, 'tyreRadius': .322, 'steering': {'at': [.37, .880, .330], 'tilt': .38}, 'shoulder': [.195, .945, -.285], 'eye': [.37, 1.150, -.255]}
    if src.endswith('.glb'): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
    else: bpy.ops.wm.open_mainfile(filepath=src)
    materials(livery, night or 'lamps' in o, J.get('materials', {})); pipes(); place(J, float(o.get('lock', 0)), float(o.get('bump', 0))); studio(int(o.get('spp', 20)), tuple(int(v) for v in o.get('size', '960x540').split('x')), night=night)
    if 'cull' in o: cull()
    if 'floor' in o: bpy.data.objects['studio_floor'].hide_render = True
    if 'glare' in o: bpy.context.scene.view_settings.exposure = float(o['glare'])
    VIEWS.update(near_views(J)); head = [q for q in bpy.data.objects if re.match(r'^(helmet|visor|head)\w*L$', q.name)]
    if 'noglass' in o:
        for q in bpy.data.objects:
            if q.name.startswith('glass'): q.hide_render = True
    for v in views:
        for q in head: q.hide_render = v in ('cockpit', 'codriver', 'dials', 'lap', 'mate')
        if v in ('cockpit', 'codriver', 'dials', 'lap', 'mate'):
            bpy.context.scene.view_settings.exposure = 1.6; e = J['eye']; shot(f'{out}_{v}.png', *(VIEWS[v] if v in ('dials', 'lap', 'mate') else ((e[2], e[0], e[1]), (e[2] + 1.6, e[0] - .10, e[1] - .235), 17) if v == 'cockpit' else ((e[2] - .05, e[0] - .05, e[1] + .03), (e[2] + .75, e[0] - .85, e[1] - .45), 17)))
        else: shot(f'{out}_{v}.png', *VIEWS[v])
