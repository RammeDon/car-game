"""Builds number 3 and writes the raw model and its measurements, see ../oroshi/export_.py."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'oroshi'), os.path.dirname(HERE)]
import bpy
import shape as S
import body, parts, interior
from bolton import caster
from export_ import run
C = caster(S); p = lambda f, *a: C.__getattribute__(f)(*a)[0]
MORE = dict(seat={'shoulder': [.175, .893, -.275], 'eye': [.35, 1.098, -.245], 'bonnetCam': [0, .985, 1.10]},
    touch=[(1.74, .68, .205), (.66, .72, .185), (-.66, .72, .185), (-1.62, .70, .25), p('front', .48, .30), p('side', 1.70, .42), p('back', .50, .60), p('side', -1.66, .44), p('side', .56, .42), p('side', -.56, .42), p('side', 1.220, .800), p('side', -1.220, .800), p('top', 1.70, .64), p('back', .62, .92), p('top', .02, .44), p('top', -.42, .46), (-1.00, .740, 1.340), (-1.98, .612, 1.475)], keel=[(1.20, 0, .162), (0, 0, .182), (-1.40, 0, .235)],
    lower=[(1.76, .66, .205), (-1.64, .68, .26), (1.94, .50, .42), (-1.96, .54, .44), (1.66, .84, .56), (-1.64, .85, .62), (1.76, .64, .68), (-1.90, .64, .98)], cabin=[(.66, .72, .84), (-1.60, .72, .97), (.02, .48, 1.29), (-1.60, .72, 1.24), (-.42, .50, 1.335)])
run('car3', S, (body, parts, interior), MORE, sys.argv[1] if len(sys.argv) > 1 else None)
