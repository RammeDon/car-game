"""Studio check renders. import and call shots(out, views)."""
import bpy, math, os, re, numpy as np
from mathutils import Vector
def studio(samples=24, threads=4, res=(960, 540)):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = threads; sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    try: sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; env = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.abspath('.cache/src/hdri/kloofendal_28d_misty_puresky.hdr')); w.node_tree.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .55
    me = bpy.data.meshes.new('floor'); me.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('floor', me); sc.collection.objects.link(o); m = mat('floor_m', (.20, .19, .175), .9); me.materials.append(m)
def mat(name, col, rough=.5, metal=0.0, coat=0.0, alpha=1.0, emit=None, trans=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .03; b.inputs['Alpha'].default_value = alpha; b.inputs['Transmission Weight'].default_value = trans
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1
    return m
VIEWS = {'front': ((4.6, 3.3, 1.25), (.35, 0, .62), 42), 'rear': ((-4.8, 3.2, 1.75), (-.25, 0, .62), 42), 'side': ((0, 7.6, 1.0), (0, 0, .70), 50), 'top': ((-1.5, 2.6, 6.2), (0, 0, .5), 40), 'nose': ((4.9, .9, .95), (1.2, 0, .58), 55), 'tail': ((-4.9, .8, 1.2), (-1.2, 0, .62), 50), 'chase': ((-5.9, 0, 2.35), (1.5, 0, .85), 32), 'cockpit': ((-.27, .37, 1.13), (1.4, .26, .90), 17), 'inside': ((-.95, 1.9, 1.5), (.1, 0, .85), 60)}
def shot(path, view):
    p, t, f = VIEWS[view]; sc = bpy.context.scene
    if view == 'cockpit':
        for o in bpy.data.objects: o.hide_render |= bool(re.match(r'^(helmet|visor|head)\w*L$', o.name))
        sc.view_settings.exposure = 1.6
    cam = bpy.data.objects.get('cam')
    if not cam: cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = f; cam.data.clip_start = .02; b = lambda q: Vector((q[1], -q[0], q[2])); cam.location = b(p); cam.rotation_euler = (b(t) - b(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.abspath(path); bpy.ops.render.render(write_still=True)
