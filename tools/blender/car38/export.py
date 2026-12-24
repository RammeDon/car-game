"""Builds number 38 and writes the raw model and its measurements, see ../harlan/export_.py."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'harlan'), os.path.dirname(HERE)]
import bpy
import shape as S
import body, parts, interior
from bolton import caster
from export_ import run
C = caster(S); p = lambda f, *a: C.__getattribute__(f)(*a)[0]
MORE = dict(seat={'shoulder': [.195, .925, -.291], 'eye': [.37, 1.130, -.258], 'bonnetCam': [0, 1.120, 1.20]},
    touch=[(1.90, .70, .195), (.72, .76, .195), (-.72, .76, .195), (-1.80, .72, .27), p('front', .46, .30), p('side', 1.90, .40), p('back', .54, .46), p('side', -1.92, .44), p('side', .60, .42), p('side', -.60, .42), p('side', 1.285, .800), p('side', -1.285, .800), p('top', 1.86, .60), p('back', .58, 1.00), p('top', .0, .45), p('top', -.50, .48), p('top', -.98, .44), (-2.36, .55, 1.080)], keel=[(1.35, 0, .158), (0, 0, .182), (-1.45, 0, .225)],
    lower=[(1.94, .68, .195), (-1.86, .72, .27), (2.14, .48, .42), (-2.32, .54, .46), (1.86, .83, .54), (-1.88, .85, .62), (1.92, .66, .70), (-2.24, .64, 1.00)], cabin=[(.72, .74, .86), (-1.48, .68, .97), (.0, .46, 1.30), (-.98, .46, 1.265), (-.40, .50, 1.325)])
run('car38', S, (body, parts, interior), MORE, sys.argv[1] if len(sys.argv) > 1 else None)
