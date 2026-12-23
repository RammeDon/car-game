"""
Reads the Rocketbox people (MIT, Copyright (c) 2020 Microsoft) out of their FBX files, with Blender as a module.

    python tools/assets/people/load.py avatars .cache/crowd/src/*/*.fbx      -> .cache/crowd/raw/<name>.npz
    python tools/assets/people/load.py clips .cache/crowd/anim/*.fbx         -> .cache/crowd/clips/<name>.npz

Axes from here on: X to the person's left, Y up, Z forwards, metres.
"""
import os, sys
import bpy
import numpy as np

# Blender (X left, Y backwards, Z up) to the game
TURN = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)


def open_fbx(f):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30; bpy.ops.import_scene.fbx(filepath=f)
    return [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]


def avatar(f, out):
    arm = open_fbx(f); W = np.array(arm.matrix_world); bones = [b.name.replace('Bip01 ', '') for b in arm.data.bones]
    bind = np.array([TURN @ W @ np.array(b.matrix_local) for b in arm.data.bones])
    ob = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices)); me = ob.data; me.calc_loop_triangles()
    M = TURN @ np.array(ob.matrix_world); v = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    tri = np.array([t.vertices[:] for t in me.loop_triangles]); loops = np.array([t.loops[:] for t in me.loop_triangles]); mat = np.array([t.material_index for t in me.loop_triangles])
    uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[loops]
    n = np.zeros(len(me.loops) * 3); me.corner_normals.foreach_get('vector', n); R = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0); n = (n.reshape(-1, 3) @ R.T)[loops]
    names = [g.name.replace('Bip01 ', '') for g in ob.vertex_groups]; w = np.zeros((len(v), len(bones)), 'f4')
    for q in me.vertices:
        for g in q.groups: w[q.index, bones.index(names[g.group])] += g.weight
    np.savez_compressed(out, v=v, tri=tri, uv=uv, n=n, mat=mat, mats=[m.name for m in me.materials], w=w, bones=bones, bind=bind); print('##', out, len(v), len(tri), 'weights', w.sum(1).min(), w.sum(1).max(), 'height', v[:, 1].min().round(3), v[:, 1].max().round(3))


def clip(f, out):
    arm = open_fbx(f); r = arm.animation_data.action.frame_range; F = range(int(r[0]), int(r[1]) + 1); pb = [b for b in arm.pose.bones if 'Nub' not in b.name]; G = np.zeros((len(F), len(pb), 4, 4), 'f4')
    for i, k in enumerate(F):
        bpy.context.scene.frame_set(k); W = TURN @ np.array(arm.matrix_world)
        for j, b in enumerate(pb): G[i, j] = W @ np.array(b.matrix)
    np.savez_compressed(out, G=G, bones=[b.name.replace('Bip01 ', '') for b in pb]); print('##', out, len(F))


if __name__ == '__main__':
    what, files = sys.argv[1], sys.argv[2:]; d = '.cache/crowd/' + ('raw/' if what == 'avatars' else 'clips/'); os.makedirs(d, exist_ok=True)
    for f in files:
        o = d + os.path.basename(f)[:-4] + '.npz'
        if not os.path.exists(o): (avatar if what == 'avatars' else clip)(f, o)
