"""Builds number 33 and writes the raw model and its measurements, see ../oroshi/export_.py."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'oroshi'), os.path.dirname(HERE)]
import bpy
import shape as S
import body, parts, interior
from bolton import caster
from export_ import run
C = caster(S); p = lambda f, *a: C.__getattribute__(f)(*a)[0]
MORE = dict(seat={'shoulder': [.195, .853, -.297], 'eye': [.37, 1.058, -.267], 'bonnetCam': [0, 1.085, 1.32]},
    touch=[(1.82, .68, .178), (.72, .74, .172), (-.72, .74, .172), (-1.76, .70, .24), p('front', .48, .30), p('side', 1.80, .40), p('back', .50, .40), p('side', -1.78, .42), p('side', .60, .42), p('side', -.62, .42), p('side', 1.300, .800), p('side', -1.300, .800), p('top', 1.80, .62), p('back', .60, .92), p('top', .02, .44), p('top', -.50, .47), p('top', -1.02, .44), (-2.200, .757, 1.300)], keel=[(1.30, 0, .152), (0, 0, .174), (-1.50, 0, .215)],
    lower=[(1.84, .66, .178), (-1.76, .68, .24), (2.05, .50, .40), (-2.12, .54, .42), (1.74, .84, .54), (-1.76, .84, .60), (1.84, .64, .68), (-2.04, .64, .96)], cabin=[(.72, .72, .82), (-1.60, .66, .92), (.04, .46, 1.24), (-1.06, .46, 1.21), (-.40, .50, 1.255)])
run('car33', S, (body, parts, interior), MORE, sys.argv[1] if len(sys.argv) > 1 else None)
