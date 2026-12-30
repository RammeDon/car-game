"""All cars of the maker side by side, same lamp and angle: python tools/blender/harlan/family.py <out prefix> [size=1600x700] [spp=24]
Reads .cache/car/<id>.glb and public/assets/car/<id>.webp/.json, writes <prefix>_front.png and <prefix>_rear.png."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'car30')]
import bpy
from mathutils import Matrix, Vector
import look
a = [x for x in sys.argv[1:] if '=' not in x]; o = dict(x.split('=') for x in sys.argv[1:] if '=' in x); bpy.ops.wm.read_factory_settings(use_empty=True)
for id_, y in (('car38', 2.75), ('car57', 0), ('car52', -2.75)):
    J = json.load(open(f'public/assets/car/{id_}.json')); old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'.cache/car/{id_}.glb'); look.materials(f'public/assets/car/{id_}.webp', False, J['materials']); look.pipes(); look.place(J); bpy.context.view_layer.update(); T = Matrix.Translation(Vector((y, 0, 0)))
    # Out of the way of the next car: its parts and colours have the same names
    for q in [q for q in bpy.data.objects if q not in old]: q.matrix_world = T @ q.matrix_world; q.name = f'{id_}_{q.name}'
    for m in bpy.data.materials:
        if not m.name.startswith('car'): m.name = f'{id_}_{m.name}'
look.studio(int(o.get('spp', 24)), tuple(int(v) for v in o.get('size', '1600x700').split('x')))
look.shot(a[0] + '_front.png', (9.2, 5.6, 2.35), (.25, .10, .50), 45); look.shot(a[0] + '_rear.png', (-9.6, 5.4, 2.75), (-.30, .10, .55), 45)
