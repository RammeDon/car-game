"""Builds number 30 into bpy. python build.py <out.blend> writes a file for look.py."""
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
def build(skip=()):
    from shape import OBJ; import body, parts
    body.build(); parts.build()
    if 'interior' not in skip and os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'interior.py')): import interior; interior.build()
    return OBJ
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time(); O = build(); print('BUILD %.0fs, %d triangles' % (time.time() - t, sum(len(o.data.polygons) for o in O.values()))); print({k: len(o.data.polygons) for k, o in O.items() if len(o.data.polygons) > 2500}); bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1]); import json; from data import data; json.dump(data(), open(sys.argv[1][:-6] + '.json', 'w'))
