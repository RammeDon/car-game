"""Builds number 52 and writes the raw model and its measurements, see ../harlan/export_.py."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'harlan'), os.path.dirname(HERE)]
import bpy
import shape as S
import body, parts, interior
from bolton import caster
from export_ import run
C = caster(S); p = lambda f, *a: C.__getattribute__(f)(*a)[0]
MORE = dict(seat={'shoulder': [.195, .957, -.289], 'eye': [.37, 1.162, -.250], 'bonnetCam': [0, 1.170, 1.20]},
    touch=[(2.02, .74, .212), (.76, .82, .205), (-.76, .82, .205), (-1.90, .76, .30), p('front', .50, .32), p('side', 2.00, .42), p('back', .56, .52), p('side', -2.06, .50), p('side', .62, .42), p('side', -.64, .42), p('side', 1.360, .820), p('side', -1.360, .820), p('top', 2.00, .70), p('back', .62, 1.03), p('top', .0, .46), p('top', -.50, .50), p('top', -1.02, .46), (-2.40, .866, 1.580)], keel=[(1.45, 0, .168), (0, 0, .188), (-1.60, 0, .235)],
    lower=[(2.04, .72, .212), (-1.98, .76, .30), (2.24, .54, .44), (-2.40, .58, .52), (1.98, .88, .58), (-2.02, .90, .66), (2.02, .74, .78), (-2.34, .68, 1.04)], cabin=[(.74, .78, .90), (-1.74, .72, 1.02), (.0, .48, 1.32), (-1.06, .48, 1.30), (-.42, .52, 1.35)])
run('car52', S, (body, parts, interior), MORE, sys.argv[1] if len(sys.argv) > 1 else None)
