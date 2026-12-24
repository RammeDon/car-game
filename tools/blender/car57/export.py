"""Builds number 57 and writes the raw model and its measurements, see ../harlan/export_.py."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'harlan'), os.path.dirname(HERE)]
import bpy
import shape as S
import body, parts, interior
from bolton import caster
from export_ import run
C = caster(S); p = lambda f, *a: C.__getattribute__(f)(*a)[0]
MORE = dict(seat={'shoulder': [.195, .900, -.295], 'eye': [.37, 1.122, -.265], 'bonnetCam': [0, 1.120, 1.20]},
    touch=[(2.06, .70, .195), (.72, .78, .192), (-.72, .78, .192), (-1.90, .72, .27), p('front', .48, .30), p('side', 2.06, .40), p('back', .55, .46), p('side', -2.02, .44), p('side', .60, .42), p('side', -.62, .42), p('side', 1.285, .800), p('side', -1.285, .800), p('top', 2.00, .60), p('back', .60, .97), p('top', -.05, .44), p('top', -.52, .47), p('top', -1.02, .44), (-2.42, .60, 1.190)], keel=[(1.40, 0, .158), (0, 0, .176), (-1.50, 0, .225)],
    lower=[(2.10, .68, .195), (-1.96, .72, .27), (2.32, .50, .42), (-2.38, .56, .46), (2.00, .84, .54), (-1.96, .86, .62), (2.06, .66, .66), (-2.30, .66, .98)], cabin=[(.72, .76, .84), (-1.70, .70, .95), (-.06, .46, 1.255), (-1.08, .46, 1.225), (-.42, .50, 1.285)])
run('car57', S, (body, parts, interior), MORE, sys.argv[1] if len(sys.argv) > 1 else None)
