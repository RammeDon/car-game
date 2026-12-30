"""Street quarter lights. Re-cut the panels on the original spline sheet
so the aperture follows the new C-pillar and the seal fits its curvature."""
import sys
from pathlib import Path
import bpy
import carlib
import kit


def install(source):
    sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'blender'/f'car{source}'))
    import body
    import shape
    if source == 8:
        # The rally car used a hooked row of shutters for its engine bay.
        # The street conversion breathes through the ducts behind the doors.
        shape.GR = [(-.530,.942),(-.928,.971),(-1.160,1.018),(-1.212,1.061),
                    (-1.203,1.108),(-1.125,1.176),(-.935,1.210),(-.535,1.217)]
    else:
        shape.GR = [(-.605,.961),(-1.017,.992),(-1.219,1.037),(-1.264,1.087),
                    (-1.132,1.190),(-.957,1.233),(-.610,1.254)]
    shop = body.build()
    if source == 8:
        shop.pane['quarter'] = shop.hole['gr']
        window,seal = shop.glass('quarter',shape.f_gR,.018)
        kit.add('glass_quarter',window.both(),'glass')
        kit.add('quarter_frit',seal.both(),'black_gloss')
        kit.PARTS.pop('shutters')
        bpy.data.objects.remove(bpy.data.objects['shutters'],do_unlink=True)
        # Drop the recessed blanking plate and tunnel behind the old
        # shutters, leaving the door trim and the engine bay intact.
        dark,mat = kit.PARTS['dark']
        x,y,z = dark.P.mean(1).T
        keep = ~((x<-.50)&(x>-1.29)&(abs(y)>.41)&(z>.916))
        kit.PARTS['dark'] = (carlib.Soup(dark.P[keep],dark.N[keep],dark.U[keep]),mat)
    for name,(part,mat) in kit.PARTS.items():
        old = bpy.data.objects.get(name)
        if old: bpy.data.objects.remove(old,do_unlink=True)
        carlib.add(name,part,mat,tol=2e-5)
