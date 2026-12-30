"""Builds number 21 and writes the raw model and its measurements, see ../causse/export_.py."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'causse'), os.path.dirname(HERE)]
import bpy
import shape as S
import body, parts, interior
from bolton import caster
from export_ import run
C = caster(S); p = lambda f, *a: C.__getattribute__(f)(*a)[0]
MORE = dict(seat={'shoulder': [.180, .900, -.275], 'eye': [.345, 1.105, -.245], 'bonnetCam': [0, 1.000, 1.08]},
    touch=[(1.72, .66, .200), (.70, .68, .190), (-.70, .68, .190), (-1.66, .66, .32), p('front', .48, .30), p('side', 1.66, .42), p('back', .50, .60), p('side', -1.66, .44), p('side', .52, .42), p('side', -.42, .42), p('side', 1.270, .780), p('side', -1.270, .780), p('top', 1.70, .62), p('back', .58, .90), p('top', .16, .42), p('top', -.42, .46), p('top', -1.36, .44), (-1.95, .735, 1.500)], keel=[(1.25, 0, .172), (0, 0, .176), (-1.45, 0, .300)],
    lower=[(1.74, .64, .200), (-1.68, .64, .31), (1.91, .48, .42), (-1.87, .52, .46), (1.62, .84, .56), (-1.66, .85, .62), (1.72, .62, .75), (-1.79, .64, .92)], cabin=[(.64, .67, .86), (-1.58, .67, .94), (.18, .45, 1.305), (-1.40, .48, 1.275), (-.42, .50, 1.350)])
run('car21', S, (body, parts, interior), MORE, sys.argv[1] if len(sys.argv) > 1 else None)
