"""Rebuild the bare platforms as named parts, before livery and aero.
blender -b -t 2 -P tools/car/street/chassis.py -- 33
"""
import bpy
import sys
from pathlib import Path

n = int(sys.argv[-1])
sys.path.insert(0, str(Path('.cache/street/python').resolve()))
lib = Path(__file__).resolve().parents[2] / 'blender'
family = next((name for name, ids in {'oroshi': (3, 12, 33), 'causse': (8, 21), 'harlan': (38, 52, 57)}.items() if n in ids), None)
sys.path[:0] = [str(lib / f'car{n}'), str(lib / (family or '')), str(lib)]
if n == 63: sys.path.append(str(lib / "car10"))
bpy.ops.wm.read_factory_settings(use_empty=True)
import carlib

if family:
    import body, parts, interior, kit
    for m in (body, parts, interior):
        m.build()
    for k, (q, material) in kit.PARTS.items():
        carlib.add(k, q, material, tol=2e-5)
elif n in (6, 17):
    if n == 17:
        import car_body as body, car_parts as parts, car_interior as interior
    else:
        import body, parts, interior
    parts.place = interior.preview = lambda: None
    for m in (body, parts, interior):
        m.build()
else:
    from build import build
    build()

out = Path('.cache/street').resolve()
out.mkdir(exist_ok=True, parents=True)
print('SHAPES', n, ' '.join(o.name for o in bpy.data.objects))
bpy.ops.wm.save_as_mainfile(filepath=str(out / f'{n}.blend'))
