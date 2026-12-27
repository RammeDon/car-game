"""Form the rear-engine coupe. The perimeter of each new wing is the
original shell opening. Work in the donor frame before setting track."""
import sys
from pathlib import Path
import bpy
import bmesh
import numpy as np
from carlib import add, bspline_basis, cat, fix, grid, lathe, smooth, tube


def fender(arch,sidey):
    # Loft from the round wheel lip to the asymmetric hole in the donor
    # shell. A long convex shoulder falls away into the door and the foot
    # of the C-pillar. Sink the last return behind the adjoining sheet.
    lip, seat = arch.path(124)
    blend = np.linspace(0,1,18)[None,:]
    rail = seat-lip
    unit = rail/np.linalg.norm(rail,axis=1,keepdims=True)
    x,z = np.moveaxis(lip[:,None,:]+rail[:,None,:]*blend[...,None],2,0)
    y = sidey(x,np.maximum(.217,z))
    flare = arch.flank(x,z)
    crown = smooth(.35,.73,z)
    roll = smooth(.012,1,blend**(.97-.20*crown))
    # Continue the shoulders down to the bumper ends.
    joins = smooth(.078,0,np.minimum(np.linspace(0,1,len(lip)),np.linspace(1,0,len(lip))))[:,None]
    roll *= 1-joins*smooth(.98,.67,blend)
    skin = np.stack([x,flare+(y+.002-flare)*roll,z],2)
    inner = skin[:,0].copy()
    inner[:,1] -= arch.lip
    bead = skin[:,0].copy()
    bead[:,1] -= .004
    bead[:,[0,2]] -= unit*.003
    close = skin[:,-1].copy()
    close[:,[0,2]] += .009*unit
    close[:,1] -= .022
    patch = grid(np.concatenate([inner[:,None],bead[:,None],skin,close[:,None]],1))
    return patch.flip() if patch.N[...,1].mean()<0 else patch


def liner(arch):
    # Draw a continuous inner tub from the turned lip, over the tyre
    # and down the inboard side of the wheelhouse.
    xz,_ = arch.path(124,z0=.206,z1=.206)
    x,z = xz.T
    edge = np.stack((x,arch.flank(x,z)-arch.lip,z),1)
    radial = edge-[arch.cx,0,arch.zc]
    radial[:,1] = 0
    radial /= np.linalg.norm(radial,axis=1,keepdims=True)
    mid = edge+.002*radial
    mid[:,1] = .787
    turn = edge+.006*radial
    turn[:,1] = .656
    far = turn.copy()
    far[:,1] = .473
    floor = far.copy()
    floor[:,2] = .202
    tub = grid(np.stack([edge,mid,turn,far,floor],1))
    return tub if tub.N[len(tub.N)//2,0,2]<0 else tub.flip()


def sill(sidey):
    # A concave rocker from the door cut to the street extension.
    rows = []
    for x in np.linspace(-.652,.666,36):
        rise = smooth(.37,.655,abs(x))
        y = float(sidey(x,.366))
        flare = .055*rise
        rows.append([(x,y-.027,.404),(x,y+.002,.387),(x,y+.009,.333),
                     (x,y+.022+flare*.55,.299),(x,y+.055+flare,.267),
                     (x,y+.063+flare,.235),(x,y+.043+flare,.211),(x,.707,.207)])
    patch = grid(rows)
    return patch.flip() if patch.N[...,1].mean()<0 else patch


def install(spec):
    sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'blender'/'car63'))
    import body
    for name in ('blisters','arch_screws','head_bulb','head_house','head_indicator',
                 'head_lid','head_lens','head_reflector','corner_ribs','nose_slats',
                 'nose_mesh','nose_shield','nose_core','pins'):
        bpy.data.objects.remove(bpy.data.objects[name],do_unlink=True)
    # Drop the louvre pockets and the outer part of the old wheel tubs.
    dark = bpy.data.objects['dark'].data
    bm = bmesh.new()
    bm.from_mesh(dark)
    pockets = [v for v in bm.verts if .56<abs(v.co.y)<1.76 and
               abs(v.co.x)>.737 and .206<v.co.z<.880]
    bmesh.ops.delete(bm,geom=pockets,context='VERTS')
    bm.to_mesh(dark)
    bm.free()
    add('wheelhouse',cat(liner(body.AF),liner(body.AR)).both(),'black_plastic')
    add('blisters',cat(fender(body.AF,body.sidey),fender(body.AR,body.sidey),sill(body.sidey)).both(),'paint')

    # Close the grille above the cold air feeds. The nose now runs from
    # lamp to lamp without a radiator opening between them.
    stations = np.linspace(0,.82,80)
    face = np.array([body.on_nose(np.array([[y,z,-.002] for z in np.linspace(.466,body.upper(y)+.007,10)]))
                     for y in stations])
    add('front_panel',fix(grid(face)).both(),'paint')
    add('panel_bead',tube(face[:,0],.004,8).both(),'black_plastic')
    # The round headlights sit high in the fenders. Each nacelle sweeps
    # aft from a sloping bezel to a buried seam over the front wheel.
    x,y,z = 2.054,.583,.656
    def tilt(part):
        return part.rot('y',-28).move(x,y,z)
    theta = np.linspace(0,2*np.pi,73)
    def ring(r,d):
        return np.stack([x+d-.4695*r*np.sin(theta), y+r*np.cos(theta),
                         z+.8829*r*np.sin(theta)],1)
    rows = [ring(.105,.001),ring(.112,.001),ring(.119,-.006),ring(.127,-.021)]
    # From the lens rim to the front arch the panel turns into a
    # vertical cheek. Carry the upper ridge further aft than the toe:
    # the latter needs to die into the bumper ahead of the tyre.
    def station(u,outer,brow,peak,foot):
        yz = [(outer,.644), (outer-.008,brow), (.697,peak-.013),
              (.591,peak+.005), (.501,peak-.008), (.425,peak-.058),
              (.410,.645), (.430,foot+.020), (.488,foot),
              (.606,foot), (outer-.008,foot), (outer+.002,foot+.066)]
        loop = np.array([yz[-1],*yz,*yz[:2]])
        y,z = (bspline_basis(len(loop),np.linspace(1,13,73))@loop).T
        x = u - .31*(z-.650)
        # Outer surface rolls into the top of the arch, the lower
        # edge turns in behind its leading wall.
        x = np.maximum(x,1.635-.18*smooth(.643,.783,z))
        return np.stack((x,y,z),1)
    guides = np.array([rows[-1],
                       station(1.997,.740,.752,.783,.466),
                       station(1.918,.776,.770,.798,.437),
                       station(1.804,.798,.775,.805,.436),
                       station(1.714,.819,.778,.813,.431),
                       station(1.642,.841,.780,.821,.442),
                       station(1.554,.785,.789,.819,.518),
                       station(1.433,.713,.755,.782,.625)])
    weights = bspline_basis(len(guides),np.linspace(0,len(guides)-1,62))
    rows.extend(np.einsum('ij,jkc->ikc',weights[1:],guides))
    shell = grid(rows)
    if shell.N[:30,:,1].mean()<0: shell = shell.flip()
    add('lamp_wings',shell.both(),'paint')
    add('head_house',tilt(lathe([(.100,.003),(.105,.009),(.110,.007),(.111,-.009),(.097,-.02)],72,'x')).both(),'lamp_black')
    add('head_reflector',tilt(lathe([(.006,-.029),(.043,-.021),(.078,-.01),(.091,.003),(.096,.006),
                                      (.101,.005),(.103,-.012)],72,'x',inward=True)).both(),'chrome')
    bulb = lathe([(0,.009),(.018,.006),(.031,-.003),(.029,-.011),(0,-.013)],42,'x')
    add('head_bulb',tilt(bulb).both(),'emit_head')
    lens = lathe([(r,.023-.016*(r/.098)**2) for r in np.linspace(0,.098,15)],72,'x')
    add('head_lens',tilt(lens).both(),'lens')
    spec['headlamps'] = [[sg*y,z,x] for sg in (-1,1)]
