"""
The garage of the home screen. Models the hall, computes its light with Cycles and writes public/assets/garage.

    python tools/blender/garage.py look out.png [view] [samples]   a quick picture, to judge the design
    python tools/blender/garage.py bake model                      the model, then each light on its own (any order, side by side):
    python tools/blender/garage.py bake hall_cold 160              hall|props|dense|floor|sky _ cold|warm, and color_hall, color_props
    python tools/assets/garage.py                                  puts it all together for the game

Two groups of light are computed apart, so the game can switch and flicker them: cold neon, and amber work lamps.
Axes as in the game: x to the car's left, y up, z forward. The car stands at the origin with its nose towards +z.
"""
import bpy, glob, math, os, random, sys
import numpy as np
from mathutils import Euler, Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MODEL, TEX, OUT = ROOT + '/.cache/src/model/', ROOT + '/.cache/src/tex/', ROOT + '/public/assets/garage/'
W, Z0, Z1, H = 6.5, -7.2, 8.8, 4.7   # half width, back wall, front wall, height
R = random.Random(5)
G = lambda x, y, z: Vector((x, -z, y))   # game to Blender


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.use_denoising = True; s.cycles.max_bounces = 8; s.cycles.diffuse_bounces = 3; s.cycles.glossy_bounces = 3; s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 3))
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)


def image(path, data=False): i = bpy.data.images.load(path, check_existing=True); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i


def material(name, color=(.5, .5, .5), rough=.7, metal=0, tex=None, scale=1.0, tint=None, bump=True):
    """`tex` lies on the world by box projection, `scale` metres per tile."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if tex:
        g = t.nodes.new('ShaderNodeNewGeometry'); k = t.nodes.new('ShaderNodeVectorMath'); k.operation = 'SCALE'; k.inputs[3].default_value = 1 / scale; t.links.new(g.outputs['Position'], k.inputs[0])
        def im(file, data):
            f = glob.glob(TEX + tex + '/' + file + '.*'); n = t.nodes.new('ShaderNodeTexImage'); n.image = image(f[0], data); n.projection = 'BOX'; n.projection_blend = .15; t.links.new(k.outputs[0], n.inputs[0]); return n
        c = im('Diffuse', False); out = c.outputs[0]
        if tint: x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*tint, 1); t.links.new(out, x.inputs[6]); out = x.outputs[2]
        t.links.new(out, b.inputs['Base Color'])
        if bump: n = im('Displacement', True); q = t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = .5; q.inputs['Distance'].default_value = .01; t.links.new(n.outputs[0], q.inputs['Height']); t.links.new(q.outputs[0], b.inputs['Normal'])
    return m


def glow(name, color, power):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*color, 1); e.inputs[1].default_value = power; t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0]); m['glow'] = [c * power for c in color]; return m


def mesh(name, verts, faces, mat):
    d = bpy.data.meshes.new(name); d.from_pydata([G(*v) for v in verts], [], faces); d.update(); o = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(o); d.materials.append(mat); return o


def box(name, x, y, z, sx, sy, sz, mat, bevel=0, turn=0):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = name; o.scale = (sx, sz, sy); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.location = G(x, y, z); o.rotation_euler = (0, 0, turn); o.data.materials.append(mat)
    if bevel: m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='b')
    return o


def rod(name, a, b, r, mat, sides=10):
    a, b = G(*a), G(*b); d = b - a; bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, vertices=sides); o = bpy.context.object; o.name = name; o.location = (a + b) / 2; o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o


def beam(name, a, b, w, h, mat, up=(0, 1, 0)):
    """A steel I-beam from a to b."""
    a, b, u = G(*a), G(*b), G(*up).normalized(); d = (b - a).normalized(); s = d.cross(u).normalized(); t = .1 * min(w, h); parts = [(0, h / 2, w, t), (0, -h / 2, w, t), (0, 0, t, h)]; v, f = [], []
    for cx, cy, sx, sy in parts:
        k = len(v)
        for p in (a, b):
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): v.append(p + s * (cx + i * sx / 2) + u * (cy + j * sy / 2))
        f += [[k + i for i in q] for q in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0))]
    m = bpy.data.meshes.new(name); m.from_pydata(v, [], f); m.update(); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); m.materials.append(mat); return o


LIB = {}
def prop(name, x, y, z, turn=0, scale=1.0, tris=2500, only=None, skip=(), tilt=(0, 0), tint=None):
    """A scanned model, its foot at y, turned about the upright axis, thinned out to about `tris` triangles."""
    key = (name, only)
    if key not in LIB:
        old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=glob.glob(MODEL + name + '/*.gltf')[0]); new = [o for o in bpy.data.objects if o not in old]; ms = [o for o in new if o.type == 'MESH' and not o.name.startswith('Icosphere') and (only is None or any(o.name.startswith(k) for k in only)) and not any(k in o.name for k in skip)]
        for o in ms: w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w
        for o in new:
            if o not in ms: bpy.data.objects.remove(o)
        bpy.ops.object.select_all(action='DESELECT')
        for o in ms: o.select_set(True)
        bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.join(); o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); v = [q.co for q in o.data.vertices]; c = Vector(((min(q.x for q in v) + max(q.x for q in v)) / 2, (min(q.y for q in v) + max(q.y for q in v)) / 2, min(q.z for q in v))); o.data.transform(Matrix.Translation(-c)); n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if n > tris * 1.15: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; bpy.ops.object.modifier_apply(modifier='d')
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.uv_layers[0].name = 'UVMap'; LIB[key] = o.data; bpy.data.objects.remove(o)
    o = bpy.data.objects.new(name, LIB[key].copy() if tint else LIB[key]); bpy.context.collection.objects.link(o); o.scale = (scale,) * 3; o.rotation_euler = Euler((tilt[0], tilt[1], turn)); o.location = G(x, y, z); return o


CAR = {}
def car_parts():
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=ROOT + '/public/assets/car/car.glb'); new = [o for o in bpy.data.objects if o not in old]
    for o in new:
        if o.type == 'MESH': w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w; CAR[o.name] = o
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o)


def wheel(x, y, z, flat=True, turn=0.0, lean=0.0):
    """One of the car's own wheels."""
    rub, gold, st = MATS['rubber'], MATS['gold'], MATS['steel']; out = []
    for n, m, k in (('tyre', rub, .24), ('rim', gold, .38)):
        d = LIB.get(('w', n))
        if d is None:
            o = bpy.data.objects.new(n, CAR[n].data.copy()); bpy.context.collection.objects.link(o); o.matrix_world = CAR[n].matrix_world.copy(); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); q = o.modifiers.new('d', 'DECIMATE'); q.ratio = k; bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); d = o.data; d.materials.clear(); d.materials.append(m); LIB[('w', n)] = d; bpy.data.objects.remove(o)
        o = bpy.data.objects.new('wheel_' + n, d); bpy.context.collection.objects.link(o); base = Euler((0, math.pi / 2 if flat else lean, 0)).to_matrix().to_4x4(); o.matrix_world = Matrix.Translation(G(x, y, z)) @ Euler((0, 0, turn)).to_matrix().to_4x4() @ base; out.append(o)
    return out


MATS = {}
def build(car=True):
    M = MATS; M.update(
        brick=material('brick', tex='factory_brick', scale=2.2, tint=(.55, .52, .50), rough=.85), paint=material('paint', tex='painted_worn_brick', scale=2.2, tint=(.35, .37, .38), rough=.7), sheet=material('sheet', tex='corrugated_iron_02', scale=2.4, tint=(.50, .53, .56), rough=.5), concrete=material('concrete', tex='concrete_wall_006', scale=3, tint=(.6, .6, .6)),
        shutter=material('shutter', tex='painted_metal_shutter', scale=2.6, tint=(.52, .55, .58), rough=.5), rust=material('rust', tex='rusty_metal_02', scale=1.6, tint=(.6, .55, .5), rough=.7), steel=material('steel', (.10, .105, .11), .45, .0), black=material('black', (.018, .018, .02), .5), yellow=material('yellow', (.62, .36, .02), .5), red=material('red', (.42, .03, .02), .45), rubber=material('rubber', (.02, .02, .021), .9), gold=material('gold', (.52, .33, .10), .4, .0), white=material('white', (.62, .62, .60), .6), wood=material('wood', (.22, .13, .065), .7), blue=material('blue', (.02, .06, .28), .45),
        cold=glow('cold', (.55, .80, 1.0), 24), neon=glow('neon', (.03, .32, 1.0), 20), amber=glow('amber', (1.0, .42, .07), 26), sign=glow('sign', (1.0, .36, .03), 13), floor=material('floor', (.5, .5, .5), .8))
    # Shell
    mesh('floor', [(-W, 0, Z0), (W, 0, Z0), (W, 0, Z1), (-W, 0, Z1)], [(0, 1, 2, 3)], M['floor'])
    def wall(ax, at, a, b, y0, y1, mat, flip): v = [(at, y0, a), (at, y0, b), (at, y1, b), (at, y1, a)] if ax == 'x' else [(a, y0, at), (b, y0, at), (b, y1, at), (a, y1, at)]; mesh('wall', v, [(3, 2, 1, 0) if flip else (0, 1, 2, 3)], mat)
    for y0, y1, m in ((0, 1.25, 'paint'), (1.25, 3.3, 'brick'), (3.3, H, 'sheet')): wall('x', -W, Z0, Z1, y0, y1, M[m], True); wall('x', W, Z0, Z1, y0, y1, M[m], False); wall('z', Z0, -W, W, y0, y1, M[m], False); wall('z', Z1, -W, W, y0, y1, M[m], True)
    mesh('ceiling', [(-W, H, Z0), (W, H, Z0), (W, H, Z1), (-W, H, Z1)], [(3, 2, 1, 0)], M['sheet'])
    for s in (-1, 1): box('rail', s * (W - .03), 1.25, (Z0 + Z1) / 2, .06, .07, Z1 - Z0, M['yellow']); box('kerb', s * (W - .06), .07, (Z0 + Z1) / 2, .12, .14, Z1 - Z0, M['black'])
    box('rail', 0, 1.25, Z0 + .03, 2 * W, .07, .06, M['yellow']); box('kerb', 0, .07, Z0 + .06, 2 * W, .14, .12, M['black'])
    # Steel frame
    frames = [-6.9, -3.6, -.2, 3.2, 6.6]
    for z in frames:
        for s in (-1, 1): beam('column', (s * (W - .13), 0, z), (s * (W - .13), H, z), .20, .22, M['steel'], (1, 0, 0)); box('foot', s * (W - .13), .02, z, .34, .04, .34, M['steel'])
        beam('truss', (-W, H - .16, z), (W, H - .16, z), .18, .26, M['steel']); beam('truss2', (-W, H - .95, z), (W, H - .95, z), .10, .10, M['steel'])
        for i in range(9): x0 = -W + i * 2 * W / 9; x1 = x0 + W / 9; x2 = x0 + 2 * W / 9; rod('web', (x0, H - .28, z), (x1, H - .92, z), .022, M['steel'], 6); rod('web', (x1, H - .92, z), (x2, H - .28, z), .022, M['steel'], 6)
    for x in (-4.3, -1.5, 1.5, 4.3): beam('purlin', (x, H - .06, Z0), (x, H - .06, Z1), .08, .12, M['steel'])
    # Crane across the back of the hall
    prop('overhead_crane', 0, 3.30, -3.0, 0, .92, 8000, only=('overhead_crane',), skip=('rails', 'winch')); prop('overhead_crane', 3.75, 1.35, -3.3, 0, 3.0 / 3.75, 5500, only=('overhead_crane_winch',))
    for s in (-1, 1): beam('crane_rail', (s * 5.6, 3.42, Z0), (s * 5.6, 3.42, 1.8), .16, .20, M['yellow'])
    # Cold light: two long rows of tubes over the flanks of the car, neon on the columns
    for s in (-1, 1):
        for i in range(5): z = -4.6 + i * 2.15; box('tray', s * 2.15, 3.42, z, .19, .06, 1.9, M['black']); [rod('cold', (s * 2.15 + q * .045, 3.375, z - .88), (s * 2.15 + q * .045, 3.375, z + .88), .013, M['cold'], 8) for q in (-1, 1)]; [rod('hanger', (s * 2.15, 3.45, z + q * .8), (s * 2.15, H - .3, z + q * .8), .006, M['black'], 5) for q in (-1, 1)]
    for z in frames[1:]:
        for s in (-1, 1): rod('neon', (s * (W - .27), .35, z), (s * (W - .27), 3.0, z), .016, M['neon'], 8); box('clip', s * (W - .25), .30, z, .05, .08, .07, M['black']); box('clip', s * (W - .25), 3.05, z, .05, .08, .07, M['black'])
    # A rack of tubes in front, so that the nose of the car is lit as well
    for i in range(3): z = 5.2 + i * .62; box('tray', 0, 3.42, z, 2.9, .06, .19, M['black']); [rod('cold', (-1.4, 3.375, z + q * .045), (1.4, 3.375, z + q * .045), .013, M['cold'], 8) for q in (-1, 1)]; [rod('hanger', (q * 1.2, 3.45, z), (q * 1.2, H - .3, z), .006, M['black'], 5) for q in (-1, 1)]
    # Back wall: sign, bench, tools
    sign(0, 2.62, Z0 + .13)
    prop('metal_office_desk', -1.6, 0, Z0 + .62, 0, 1.05, 2600); prop('metal_office_desk', 1.0, 0, Z0 + .62, 0, 1.05, 2600)
    prop('drill_press_01', -2.35, .83, Z0 + .5, .2, 1.0, 5200); prop('metal_toolbox', -1.15, .83, Z0 + .6, -.3, 1.15, 2600); prop('boombox', 1.55, .83, Z0 + .42, .15, .8, 2200); prop('oil_tin', .55, .83, Z0 + .45, .4, 1, 700); prop('oil_tin', .78, .83, Z0 + .37, 1.4, 1, 700); prop('lubricant_spray', .32, .83, Z0 + .5, 0, 1, 500); prop('lubricant_spray', .22, .83, Z0 + .4, 0, 1, 500); prop('Drill_01', -.55, .84, Z0 + .72, 2.2, 1.2, 1200); prop('pipe_wrench', -1.75, .84, Z0 + .78, .5, 1.1, 900); prop('ratchet_wrench', -.8, .84, Z0 + .55, 1.1, 1.1, 700)
    prop('bench_vice_01', 1.05, .83, Z0 + .92, 3.14, 1.15, 1600); prop('metal_tool_chest', 2.95, .92, Z0 + .5, 0, 1.12, 5200); box('cabinet', 2.95, .46, Z0 + .48, .86, .92, .52, M['red'], .012)
    for i in range(5): box('drawer', 2.95, .12 + i * .165, Z0 + .745, .80, .145, .014, M['red'], .004); box('grip', 2.95, .165 + i * .165, Z0 + .765, .66, .018, .022, M['steel'])
    prop('drawer_cabinet', 4.35, 0, Z0 + .38, 0, 1.0, 4200); prop('metal_stool_01', -.35, 0, Z0 + 1.5, .5, .85, 2000); prop('metal_trash_can', -3.2, 0, Z0 + .55, .4, .95, 2200, only=('metal_trash_can_rust',))
    for x in (-3.4, 3.7): prop('industrial_wall_lamp', x, 2.35, Z0 + .22, 0, 1.4, 1500)
    pegboard(-1.6, 1.72, Z0 + .05)
    # Left of the car (+x): roller doors to the yard
    for z in (-1.9, 1.5, 4.9): shutter(W, z)
    prop('korean_fire_extinguisher_01', W - .35, 0, -.2 + .42, -1.57, .95, 2000); prop('power_box_01', W - .16, 1.35, 3.2 - .45, -1.57, 1.1, 2600, only=('power_box_01_box',)); prop('garden_hose_wall_mounted_01', W - .2, 1.0, 6.6 - .5, -1.57, 1.1, 2600)
    stack(5.35, -6.0, 4); stack(4.95, 7.3, 4); stack(5.55, 6.75, 3); [prop('barrel_03', x, 0, z, t, 1, 1200) for x, z, t in ((5.75, -4.75, .3), (5.75, 7.9, 2.1))]
    # Right of the car (-x): machines and stores
    prop('old_military_compressor', -5.6, 0, -1.9, 0, .95, 7000); prop('portable_welding_cart', -5.75, 0, .75, 1.7, .95, 5200); prop('portable_generator', -5.65, 0, 1.95, 1.4, 1, 4200); prop('industrial_storage_cart', -5.55, 0, 4.0, 1.57, .95, 4200); prop('ladder_sectioned_01', -6.18, 0, 5.4, 1.57, 1.25, 4200, tilt=(0, 0))
    for x, y, z, t in ((-5.75, .36, 4.35, .3), (-5.35, .36, 3.75, 1.2), (-5.7, .95, 3.6, .1), (-5.5, .95, 4.4, 1.7)): prop('cardboard_box_01', x, y, z, t, 1.0, 900)
    for i, (x, z, t) in enumerate(((-5.7, 6.0, .1), (-5.7, 6.02, .2), (-5.68, 6.45, -.1))): prop('plastic_crate_01', x, .27 * (i % 2), z, 1.57 + t, 1.05, 1600)
    stack(-5.45, -5.9, 5); stack(-4.72, -6.35, 3); [wheel(x, .31, z, False, t, .16) for x, z, t in ((-6.05, 7.3, .1), (-6.0, 7.65, .06))]; stack(-5.35, 8.1, 4)
    for x, z, t in ((-4.75, 2.2, .2), (-5.1, 2.55, 1.0), (-4.2, -5.9, 1.9)): prop('metal_jerrycan', x, 0, z, t, 1, 1700)
    prop('hand_truck', -5.9, 0, -3.95, 1.45, 1, 3200); prop('Barrel_01', -5.8, 0, -4.7, .3, 1, 1200); prop('propane_tank', -5.2, 0, -.15, 0, 1.1, 1400)
    for z in (-5.5, -2.6): prop('modular_industrial_pipes_01', -W + .2, .02, z, 0, 1.6, 700, only=('modular_industrial_pipes_01_pipe02',))
    rod('pipe', (-W + .2, 3.12, Z0), (-W + .2, 3.12, Z1), .08, M['rust'], 12); rod('pipe', (-W + .2, 2.92, Z0), (-W + .2, 2.92, Z1), .035, M['red'], 10); rod('pipe', (W - .12, 3.55, Z0), (W - .12, 3.55, Z1), .05, M['steel'], 10)
    banner(-W + .04, 2.1, 1.5)
    # Front wall: the big gate the car came in through
    for i in range(6): box('gate', 0, .30 + i * .56, Z1 - .06, 5.0, .53, .07, M['shutter'], .01)
    beam('gate_top', (-2.7, 3.62, Z1 - .12), (2.7, 3.62, Z1 - .12), .2, .26, M['yellow']); [beam('gate_side', (s * 2.62, 0, Z1 - .1), (s * 2.62, 3.6, Z1 - .1), .2, .16, M['yellow'], (0, 0, 1)) for s in (-1, 1)]
    # Amber light: halogen lamps on tripods and two pendants over the bench
    tripod(-3.55, -3.5, 1.05); tripod(4.1, -2.4, -1.05); tripod(-4.3, 5.6, 2.45)
    for x in (-2.2, 1.6): pendant(x, 2.55, Z0 + 1.35)
    if car: place_car()


def pegboard(x, y, z):
    M = MATS; box('peg', x, y, z, 2.3, .95, .03, M['wood'])
    for i in range(9): h = .12 + .02 * (i % 4) + .06 * (i % 3); box('tool', x - .95 + i * .235, y + .34 - h / 2, z + .035, .03, h, .02, M['steel']); box('tool', x - .95 + i * .235, y + .36, z + .035, .06 + .02 * (i % 2), .05, .025, M[('red', 'black', 'yellow')[i % 3]])
    for i in range(6): rod('ring', (x - .8 + i * .32, y - .22, z + .02), (x - .8 + i * .32, y - .22, z + .05), .05 + .012 * i, M['steel'], 14)


def shutter(x, z):
    M = MATS; s = 1 if x > 0 else -1; o = box('door', x - s * .05, 1.45, z, .05, 2.9, 2.5, M['shutter'])
    for i in range(20): rod('slat', (x - s * .085, .10 + i * .143, z - 1.22), (x - s * .085, .10 + i * .143, z + 1.22), .017, M['shutter'], 6)
    box('drum', x - s * .19, 3.05, z, .34, .34, 2.75, M['black'], .02); [box('guide', x - s * .10, 1.45, z + q * 1.29, .10, 2.9, .10, M['yellow'], .006) for q in (-1, 1)]; box('sill', x - s * .11, .05, z, .06, .10, 2.44, M['black'])


def stack(x, z, n): [wheel(x + R.uniform(-.03, .03), .115 + i * .222, z + R.uniform(-.03, .03), True, R.uniform(0, 6)) for i in range(n)]


def tripod(x, z, turn):
    """`turn`: where the lamp looks, 0 = forward, positive to the car's left."""
    M = MATS; d = (math.sin(turn), math.cos(turn)); [rod('leg', (x, .95, z), (x + math.sin(a) * .45, 0, z + math.cos(a) * .45), .013, M['yellow'], 8) for a in (turn, turn + 2.1, turn + 4.2)]; rod('mast', (x, .6, z), (x, 1.72, z), .017, M['steel'], 8); s = (d[1], -d[0]); rod('bar', (x - s[0] * .36, 1.72, z - s[1] * .36), (x + s[0] * .36, 1.72, z + s[1] * .36), .014, M['steel'], 8)
    for q in (-1, 1):
        c = (x + s[0] * .24 * q, 1.78, z + s[1] * .24 * q); o = box('lamp', *c, .30, .22, .09, M['yellow'], .01, turn); o.rotation_euler = Euler((.0, 0, turn)); f = box('amber', c[0] + d[0] * .048, c[1], c[2] + d[1] * .048, .25, .17, .004, M['amber'], 0, turn)
        l = bpy.data.lights.new('amber', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = .25, .17; l.color = (1, .50, .14); l.energy = 95; l.spread = 2.3; e = bpy.data.objects.new('amber_light', l); bpy.context.collection.objects.link(e); e.location = G(c[0] + d[0] * .06, c[1], c[2] + d[1] * .06); e.rotation_euler = (G(d[0], -.22, d[1])).to_track_quat('-Z', 'Y').to_euler()


def pendant(x, y, z):
    M = MATS; rod('cord', (x, y + .2, z), (x, H - .3, z), .006, M['black'], 5); bpy.ops.mesh.primitive_cone_add(radius1=.24, radius2=.05, depth=.2, vertices=20, end_fill_type='NOTHING'); o = bpy.context.object; o.name = 'shade'; o.location = G(x, y + .1, z); o.data.materials.append(M['black']); bpy.ops.object.shade_smooth(); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .006; bpy.ops.object.modifier_apply(modifier='s'); bpy.ops.mesh.primitive_uv_sphere_add(radius=.05, segments=12, ring_count=8); b = bpy.context.object; b.name = 'amber'; b.location = G(x, y + .06, z); b.data.materials.append(M['amber'])
    l = bpy.data.lights.new('amber', 'SPOT'); l.color = (1, .50, .14); l.energy = 70; l.spot_size = 2.2; l.spot_blend = .6; l.shadow_soft_size = .05; e = bpy.data.objects.new('amber_light', l); bpy.context.collection.objects.link(e); e.location = G(x, y + .04, z)


def font(): return sorted(glob.glob(ROOT + '/.cache/fonts/*xo-2*900-italic.*tf') + glob.glob(ROOT + '/.cache/fonts/*900*talic*.ttf'))[0]


def sign(x, y, z):
    """GRUS as a bent glass tube: the outline of the letters, lit."""
    c = bpy.data.curves.new('sign', 'FONT'); c.body = 'GRUS'; c.font = bpy.data.fonts.load(font()); c.size = 1.75; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.fill_mode = 'NONE'; c.bevel_depth = .017; c.bevel_resolution = 1; c.resolution_u = 4; o = bpy.data.objects.new('sign', c); bpy.context.collection.objects.link(o); o.rotation_euler = (math.pi / 2, 0, 0); o.location = G(x, y, z + .05); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.convert(target='MESH'); o = bpy.context.object; o.data.materials.clear(); o.data.materials.append(MATS['sign']); o.name = 'sign'
    box('panel', x, y - .02, z - .03, 5.2, 1.65, .03, MATS['black'], .01); [rod('frame', a, b, .016, MATS['neon'], 8) for a, b in (((x - 2.5, y - .80, z + .02), (x + 2.5, y - .80, z + .02)), ((x - 2.5, y + .78, z + .02), (x + 2.5, y + .78, z + .02)))]


def banner(x, y, z):
    from PIL import Image, ImageDraw, ImageFont
    w, h = 1400, 560; im = Image.new('RGB', (w, h), (13, 24, 66)); d = ImageDraw.Draw(im); d.polygon([(0, 430), (w, 250), (w, 330), (0, 510)], fill=(228, 200, 30)); d.polygon([(0, 520), (w, 340), (w, 372), (0, 552)], fill=(60, 150, 220)); f = lambda s: ImageFont.truetype(font(), s); d.text((60, 40), 'GRUS SERIEN', font=f(170), fill=(240, 240, 236)); d.text((66, 232), 'SKOGSLANDET  •  LÅNGÅSEN', font=f(66), fill=(240, 240, 236)); d.text((1130, 395), '17', font=f(150), fill=(240, 240, 236)); os.makedirs(ROOT + '/.cache/garage', exist_ok=True); p = ROOT + '/.cache/garage/banner.png'; im.save(p)
    m = bpy.data.materials.new('banner'); m.use_nodes = True; t = m.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = image(p); t.links.new(n.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']); t.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8
    o = mesh('banner', [(x, y - .6, z - 1.5), (x, y - .6, z + 1.5), (x, y + .6, z + 1.5), (x, y + .6, z - 1.5)], [(3, 2, 1, 0)], m); u = o.data.uv_layers.new(name='UVMap'); q = {0: (1, 0), 1: (0, 0), 2: (0, 1), 3: (1, 1)}
    for l in o.data.loops: u.data[l.index].uv = q[l.vertex_index]


def place_car():
    """Only blocks light and throws its shadow. Roughly the right colours, for the looks."""
    sp = [(1, .755, 1.257), (-1, .755, 1.257), (1, .755, -1.257), (-1, .755, -1.257)]; lm = bpy.data.materials.new('livery'); lm.use_nodes = True; t = lm.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = image(ROOT + '/public/assets/car/livery.webp'); b = t.nodes['Principled BSDF']; t.links.new(n.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .25; b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03; b.inputs['Metallic'].default_value = .5
    hub = {'tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms'}; cols = dict(black_plastic=(.016,) * 3, rubber=(.02,) * 3, gold=(.55, .35, .11), steel=(.4,) * 3, alu=(.6,) * 3, red=(.46, .02, .016), chrome=(.8,) * 3, flap=(.2, .013, .011), lamp_black=(.02,) * 3)
    for name, o in CAR.items():
        m = o.data.materials[0].name.split('.')[0] if o.data.materials else ''; k = MATS.get('car_' + m)
        if k is None:
            if m == 'paint': k = lm
            elif m.startswith(('glass', 'lens')): k = material('car_' + m, (.004, .005, .006), .04)
            else: k = material('car_' + m, cols.get(m, (.04, .04, .045)), .4, .9 if m in ('gold', 'steel', 'alu', 'chrome') else 0)
            MATS['car_' + m] = k
        for i, (s, x, z) in enumerate(sp if name in hub else [(0, 0, 0)]):
            c = o.copy(); bpy.context.collection.objects.link(c); c.name = 'car_' + name; c.data = o.data.copy(); c.data.materials.clear(); c.data.materials.append(k)
            if s: c.matrix_world = Matrix.Translation(G(s * x, .315, z)) @ (Matrix.Rotation(math.pi, 4, 'Z') if s < 0 else Matrix()) @ o.matrix_world


VIEWS = {'home': ((3.9, 1.05, 4.9), (.35, .75, .2), 38), 'side': ((6.0, 1.0, .6), (0, .8, 0), 48), 'rear': ((-3.4, 1.25, -4.9), (0, .75, -.2), 42), 'back': ((0, 1.5, 7.4), (0, 1.7, -4), 60), 'right': ((3.2, 1.9, 3.0), (-6, 1.3, .5), 62), 'left': ((-3.2, 1.9, -1.0), (6, 1.4, 2.5), 62)}
def camera(view, size=(960, 540)):
    e, a, fov = VIEWS[view]; s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); o.location = G(*e); o.rotation_euler = (G(*a) - G(*e)).to_track_quat('-Z', 'Y').to_euler(); s.camera = o; s.render.resolution_x, s.render.resolution_y = size; s.render.resolution_percentage = 100


def look(out, views='home', samples=48):
    reset(); car_parts(); build(); [bpy.data.objects.remove(o) for o in list(CAR.values())]; s = bpy.context.scene; s.cycles.samples = samples; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = 0.6; floor_look()
    tris = {}; [tris.__setitem__(o.name.split('.')[0], tris.get(o.name.split('.')[0], 0) + sum(len(p.vertices) - 2 for p in o.data.polygons)) for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('car_')]; print('@@ triangles', sum(tris.values()), sorted(tris.items(), key=lambda q: -q[1])[:14])
    for v in views.split(','): camera(v, (640, 360) if ',' in views else (960, 540)); s.render.filepath = out.replace('.png', f'_{v}.png'); bpy.ops.render.render(write_still=True)


COLD, WARM = ('cold', 'neon'), ('amber', 'sign')
def switch(cold, warm):
    """Light one group, both or none."""
    for m in bpy.data.materials:
        if 'glow' in m:
            on = cold if m.name in COLD else warm; e = [n for n in m.node_tree.nodes if n.type == 'EMISSION'][0]
            if 'full' not in m: m['full'] = e.inputs[1].default_value
            e.inputs[1].default_value = m['full'] if on else 0
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.hide_render = not warm


def join(objs, name):
    for o in objs:
        if o.data.users > 1: o.data = o.data.copy()
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in objs:
        if 'UVMap' not in o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        for u in [u.name for u in o.data.uv_layers if u.name != 'UVMap']: o.data.uv_layers.remove(o.data.uv_layers[u])
    bpy.ops.object.join(); o = bpy.context.object; o.name = name; return o


def unwrap(o, side, angle, margin, aspect=True):
    """Unfold and return the size of the map. Long walls set the scale, so the width is cut down to what is really used."""
    me = o.data; me.uv_layers['UVMap'].active_render = True; u = me.uv_layers.new(name='light'); me.uv_layers.active = u; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0, correct_aspect=aspect, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    u = me.uv_layers['light'].data; q = np.empty(len(u) * 2, 'f'); u.foreach_get('uv', q); q = q.reshape(-1, 2); q -= q.min(0); top = q.max(0) + 3 / side; size = [max(256, int(math.ceil(t * side / 64)) * 64) for t in top]; u.foreach_set('uv', (q * [side / size[0], side / size[1]] + [1.5 / size[0], 1.5 / size[1]]).astype('f').reshape(-1)); return size


def bake(o, size, passes, samples, margin=6):
    im = bpy.data.images.new('bake', *size, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for sl in o.material_slots:
        t = sl.material.node_tree; n = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = im; t.nodes.active = n; [setattr(q, 'select', q == n) for q in t.nodes]
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; s = bpy.context.scene; s.cycles.samples = samples; s.cycles.use_adaptive_sampling = False; bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=margin, margin_type='EXTEND', use_clear=True)
    a = np.empty(size[0] * size[1] * 4, 'f'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(size[1], size[0], 4)[..., :3].copy()


def bake_points(o, samples):
    """Colour and light at every corner point, for dense things like tyres."""
    a = o.data.color_attributes.get('light') or o.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; s = bpy.context.scene; s.cycles.samples = samples; s.cycles.use_adaptive_sampling = False; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'}, target='VERTEX_COLORS'); c = np.empty(len(o.data.vertices) * 4, 'f'); o.data.color_attributes['light'].data.foreach_get('color', c); return c.reshape(-1, 4)[:, :3]


def pack(objs):
    """One small binary: positions and light map coordinates in 16 bits, then the triangles."""
    info, blob = {}, b''
    for name, o in objs.items():
        me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); li = np.empty(n * 3, 'i'); me.loop_triangles.foreach_get('loops', li); vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); m = np.array(o.matrix_world); co = co @ m[:3, :3].T + m[:3, 3]; co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
        uv = np.zeros((len(me.loops), 2), 'f')
        if 'light' in me.uv_layers: q = np.empty(len(me.loops) * 2, 'f'); me.uv_layers['light'].data.foreach_get('uv', q); uv = q.reshape(-1, 2)
        lo, hi = co.min(0), co.max(0); P = np.round((co[vi] - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype('<u2'); T = np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'); col = np.zeros((len(vi), 3), 'f')
        if name.startswith('glow'): mi = np.empty(len(me.polygons), 'i'); me.polygons.foreach_get('material_index', mi); lp = np.empty(len(me.polygons), 'i'); me.polygons.foreach_get('loop_total', lp); per = np.repeat(mi, lp); tab = np.array([list(sl.material['glow']) for sl in o.material_slots], 'f'); T = np.stack([per, per * 0], 1).astype('<u2'); info_glow = tab.round(4).tolist()
        if name == 'dense': T = np.stack([vi & 65535, vi >> 16], 1).astype('<u2')  # which point it is, for its light
        key = np.concatenate([P, T], 1)[li]; u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); d = dict(vertices=len(u), triangles=n, at=len(blob), min=lo.round(5).tolist(), max=hi.round(5).tolist())
        if name.startswith('glow'): d['colors'] = info_glow
        blob += u[:, :3].astype('<u2').tobytes() + (b'' if len(u) * 6 % 4 == 0 else b'\0\0') + u[:, 3:].astype('<u2').tobytes() + inv.astype('<u4').tobytes(); info[name] = d
    return info, blob


def work(step, samples):
    """Steps can run one after another: geometry first, then each light."""
    import pickle; C = ROOT + '/.cache/garage/'; os.makedirs(C, exist_ok=True); os.makedirs(OUT, exist_ok=True); reset(); s = bpy.context.scene
    if step == 'model':
        car_parts(); build(); [bpy.data.objects.remove(o) for o in list(CAR.values())]; ms = [o for o in bpy.data.objects if o.type == 'MESH']; kind = {}
        for o in ms:
            m = o.data.materials[0].name if o.data.materials else ''; n = o.name.split('.')[0]; k = 'car' if n.startswith('car_') else 'glow_cold' if m in COLD else 'glow_warm' if m in WARM else 'floor' if n == 'floor' else 'dense' if n.startswith('wheel') else 'props' if n in PROPS else 'hall'; kind.setdefault(k, []).append(o)
        # Light is only gathered on the front of a surface: walls, floor and ceiling have to face into the hall, everything else outwards
        import bmesh
        for o in ms:
            n = o.name.split('.')[0]
            if o.data.users > 1: o.data = o.data.copy()
            b = bmesh.new(); b.from_mesh(o.data)
            if n in ('floor', 'ceiling', 'wall', 'banner'):
                mid = G(0, 2.2, .8)
                for f in b.faces: f.normal_update(); (o.matrix_world.to_3x3() @ f.normal).dot(mid - o.matrix_world @ f.calc_center_median()) < 0 and f.normal_flip()
            elif n in ('beam', 'column', 'truss', 'truss2', 'purlin', 'crane_rail', 'gate_top', 'gate_side'): bmesh.ops.recalc_face_normals(b, faces=b.faces)
            b.to_mesh(o.data); b.free()
        for k, l in kind.items(): o = join(l, k); kind[k] = o
        # The shape of the first picture among its materials would squash everything sideways, so `aspect` is off here
        size = dict(hall=unwrap(kind['hall'], 3584, 60, .0005, False), props=unwrap(kind['props'], 3072, 74, .0007), floor=[640, 790])
        f = kind['floor']; u = f.data.uv_layers.new(name='light'); f.data.uv_layers.active = u
        for l in f.data.loops: v = f.data.vertices[l.vertex_index].co; u.data[l.index].uv = ((v.x + W) / (2 * W), (-v.y - Z0) / (Z1 - Z0))
        import json; info, blob = pack({k: o for k, o in kind.items() if k != 'car'}); open(OUT + 'garage.bin', 'wb').write(blob); json.dump(dict(info, size=size, total=len(blob)), open(C + 'geometry.json', 'w')); print('@@ maps', size); print('@@', {k: (d['vertices'], d['triangles']) for k, d in info.items()}, round(len(blob) / 1e6, 2), 'MB'); bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=C + 'garage.blend', compress=False); return
    bpy.ops.wm.open_mainfile(filepath=C + 'garage.blend'); s = bpy.context.scene; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 3)); s.cycles.diffuse_bounces = 3; s.cycles.max_bounces = 4; what, group = (step.split('_') + [''])[:2]
    import json; size = json.load(open(C + 'geometry.json'))['size']
    if what == 'color': np.save(C + step + '.npy', bake(bpy.data.objects[group], size[group], {'COLOR'}, 1, 6).astype('f2')); print('@@', step); return
    switch(group == 'cold', group == 'warm')
    if what == 'sky':  # what the car reflects: the hall from where the car stands, without the car
        bpy.data.objects['car'].hide_render = True; floor_look(); c = bpy.data.cameras.new('p'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('p', c); s.collection.objects.link(o); o.location = G(0, .85, 0); o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o; s.render.resolution_x, s.render.resolution_y = 1024, 512; s.render.resolution_percentage = 100; s.cycles.samples = samples; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.filepath = C + step + '.exr'; bpy.ops.render.render(write_still=True); print('@@', step); return
    if what == 'dense': np.save(C + step + '.npy', bake_points(bpy.data.objects[what], samples).astype('f2')); print('@@', step); return
    # Light changes slowly, half the size of the colours will do
    np.save(C + step + '.npy', bake(bpy.data.objects[what], size[what] if what == 'floor' else [v // 2 for v in size[what]], {'DIRECT', 'INDIRECT'}, samples, 4).astype('f2')); print('@@', step)


PROPS = set(open(os.path.abspath(__file__)).read().split("prop('")[i].split("'")[0] for i in range(1, open(os.path.abspath(__file__)).read().count("prop('") + 1)) | {'peg', 'tool', 'ring', 'cabinet', 'drawer', 'grip', 'leg', 'mast', 'bar', 'lamp', 'cord', 'shade', 'panel'}
def floor_look():
    t = bpy.data.materials['floor'].node_tree; b = t.nodes['Principled BSDF']; g = t.nodes.new('ShaderNodeNewGeometry'); i = t.nodes.new('ShaderNodeTexImage'); i.image = image(glob.glob(TEX + 'garage_floor/Diffuse.*')[0]); i.projection = 'BOX'; k = t.nodes.new('ShaderNodeVectorMath'); k.operation = 'SCALE'; k.inputs[3].default_value = .33; t.links.new(g.outputs['Position'], k.inputs[0]); t.links.new(k.outputs[0], i.inputs[0]); t.links.new(i.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .16


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'look': look(os.path.abspath(a[1]), *(a[2:3] or ['home']), samples=int((a[3:4] or [48])[0]))
    else: work(a[1], int((a[2:3] or [64])[0]))
