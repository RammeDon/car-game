"""Builds number 12 and writes the raw model and its measurements, see ../oroshi/export_.py."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'oroshi'), os.path.dirname(HERE)]
import bpy
import shape as S
import body, parts, interior
from bolton import caster
from export_ import run
C = caster(S); p = lambda f, *a: C.__getattribute__(f)(*a)[0]
MORE = dict(seat={'shoulder': [.195, .945, -.285], 'eye': [.37, 1.150, -.255], 'bonnetCam': [0, 1.050, 1.24]},
    touch=[(1.84, .70, .205), (.72, .74, .19), (-.72, .74, .19), (-1.76, .72, .28), p('front', .50, .30), p('side', 1.86, .42), p('back', .52, .34), p('side', -1.80, .44), p('side', .62, .42), p('side', -.62, .42), p('side', 1.315, .800), p('side', -1.315, .800), p('top', 1.86, .66), p('back', .66, .97), p('top', .02, .47), p('top', -.50, .50), p('top', -1.06, .47), (-2.20, .765, 1.50)], keel=[(1.30, 0, .168), (0, 0, .188), (-1.50, 0, .225)],
    lower=[(1.88, .68, .205), (-1.78, .70, .25), (2.10, .52, .42), (-2.14, .56, .44), (1.80, .84, .56), (-1.78, .85, .62), (1.90, .66, .72), (-2.08, .66, 1.00)], cabin=[(.80, .74, .82), (-1.55, .70, .92), (.04, .50, 1.35), (-1.12, .48, 1.32), (-.45, .54, 1.375)])
run('car12', S, (body, parts, interior), MORE, sys.argv[1] if len(sys.argv) > 1 else None)
