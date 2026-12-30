"""Builds number 2 into bpy. python build.py <out.blend> writes a file for car30/look.py, with the measurements beside it."""
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
def build():
    import shape; from kit import OBJ; import body, parts, interior
    body.build(); parts.build(); interior.build(); return OBJ
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time(); O = build(); print('BUILD %.0fs, %d triangles' % (time.time() - t, sum(len(o.data.polygons) for o in O.values()))); bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1]); import json; from data import data; json.dump(data(), open(sys.argv[1][:-6] + '.json', 'w'))
