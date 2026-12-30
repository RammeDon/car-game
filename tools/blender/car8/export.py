"""Builds number 8 and writes the raw model and its measurements, see ../causse/export_.py."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'causse'), os.path.dirname(HERE)]
import bpy
import shape as S
import body, parts, interior
from bolton import caster
from export_ import run
C = caster(S); p = lambda f, *a: C.__getattribute__(f)(*a)[0]
MORE = dict(seat={'shoulder': [.175, .871, -.275], 'eye': [.335, 1.076, -.245], 'bonnetCam': [0, .975, 1.02]},
    touch=[(1.62, .62, .205), (.66, .66, .190), (-.66, .66, .190), (-1.62, .62, .30), p('front', .46, .30), p('side', 1.62, .42), p('back', .48, .56), p('side', -1.62, .44), p('side', .50, .42), p('side', -.40, .42), p('side', 1.215, .780), p('side', -1.215, .780), p('top', 1.62, .60), p('back', .56, .90), p('top', .20, .42), p('top', -.42, .46), p('top', -1.36, .44), (-1.63, .497, 1.350)], keel=[(1.20, 0, .172), (0, 0, .176), (-1.40, 0, .262)],
    lower=[(1.66, .60, .205), (-1.62, .62, .29), (1.83, .46, .42), (-1.79, .50, .44), (1.56, .79, .56), (-1.60, .84, .62), (1.66, .60, .74), (-1.72, .62, .90)], cabin=[(.60, .66, .84), (-1.52, .66, .92), (.22, .45, 1.265), (-1.38, .48, 1.235), (-.42, .50, 1.310)])
run('car8', S, (body, parts, interior), MORE, sys.argv[1] if len(sys.argv) > 1 else None)
