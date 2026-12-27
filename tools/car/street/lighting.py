"""Bake the completed kit. Vertices of the rotating assembly live in hub
space, so light those in a separate pass, with no floor beneath them."""
import bpy
import numpy as np
from export_ import HUB, LOOSE


def bake_group(parts, ground):
    # Build one temporary opaque mesh. Baking each part separately would
    # rebuild the entire acceleration structure for each nut and badge.
    positions, indices = [], []
    offset = 0
    for part in parts:
        me = part.data
        xyz = np.empty((len(me.vertices), 3), 'f')
        me.vertices.foreach_get('co', xyz.ravel())
        me.calc_loop_triangles()
        faces = np.empty((len(me.loop_triangles), 3), 'i')
        me.loop_triangles.foreach_get('vertices', faces.ravel())
        positions.append(xyz)
        indices.append(faces + offset)
        offset += len(xyz)
    if ground:
        positions.append([[-5, -5, 0], [5, -5, 0], [5, 5, 0], [-5, 5, 0]])
        indices.append([[offset, offset + 1, offset + 2], [offset, offset + 2, offset + 3]])

    mesh = bpy.data.meshes.new('Bake')
    mesh.from_pydata(np.concatenate(positions).tolist(), [], np.concatenate(indices).tolist())
    obj = bpy.data.objects.new('Bake', mesh)
    bpy.context.scene.collection.objects.link(obj)
    material = bpy.data.materials.new('Bake')
    material.use_nodes = True
    mesh.materials.append(material)
    attr = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    mesh.color_attributes.active_color = attr
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.bake(type='AO')
    rgba = np.empty((len(mesh.vertices), 4), 'f')
    attr.data.foreach_get('color', rgba.ravel())
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    bpy.data.materials.remove(material)
    # Match the rally cars' black point. A small amount of fill keeps very
    # dark metal readable inside the wheel well and in the bumper ducts.
    ao = .12 + .88 * np.clip(rgba[:, :1], 0, 1) ** .9
    rgba[:, :3] = ao
    rgba[:, 3] = 1
    offset = 0
    for part in parts:
        end = offset + len(part.data.vertices)
        part.data.color_attributes.active_color.data.foreach_set('color', rgba[offset:end].ravel())
        offset = end


def apply_light(objects):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.world = bpy.data.worlds.new('Workshop')
    scene.world.light_settings.distance = .9
    scene.render.bake.target = 'VERTEX_COLORS'
    body, wheel = [], []
    for name, obj in objects.items():
        me = obj.data
        me.validate()
        attr = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        attr.data.foreach_set('color', np.ones(len(me.vertices) * 4, 'f'))
        me.color_attributes.active_color = attr
        obj.hide_render = True
        if name in LOOSE or not len(me.polygons) or me.materials[0].name in ('glass', 'glass_front', 'lens', 'lens_red', 'lens_orange'):
            continue
        (wheel if name in HUB else body).append(obj)
    bake_group(body, True)
    bake_group(wheel, False)
    for obj in objects.values():
        obj.hide_render = False
