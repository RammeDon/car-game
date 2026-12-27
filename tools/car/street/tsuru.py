"""Saika Tsuru. Work in metres, with X forward, Y left, and Z up.
The bonnet apertures, actuator cradles and marker lights stay on the shell.
Both lamp cassettes share one transverse hinge, exported fully raised.
"""
from math import cos, sin, degrees
import bpy
import numpy as np
from carlib import Soup, add, box, cat, curve, extrude, fix, grid, lathe, smooth, tube, wall
from kit import bolt
from aero import shape, triangles
from mechanics import batch


def fastback(name, xyz):
    # Lay the rear screen down and shorten the roof. Carry all four seals,
    # quarter lights and the cabin's upper rear cage with the new profile.
    x, z = -xyz[:, 1], xyz[:, 2]
    greenhouse = name in ('pillars', 'glass_sideR', 'glass_rearw', 'surrounds',
                           'seals', 'gutter', 'belt', 'screws', 'bolts', 'window_pins')
    active = smooth(.85, .95, z) if greenhouse else smooth(.988, 1.07, z)
    t = np.clip((z - .969) / .328, 0, 1)
    stretch = smooth(-.534, -1.285, x)
    # Extra width at the foot of the quarter light makes a long triangular
    # pane instead of a short rectangular rear door window.
    span = .390 * (1 - t) * stretch - .132 * t * smooth(-.52, -.982, x)
    xyz[:, 1] += span * active


def read_skin(name):
    """Recover a cuttable surface in car axes, retaining split normals."""
    obj = bpy.data.objects[name]
    me = obj.data
    xyz, tri = shape(obj), triangles(obj)
    p = xyz[tri]
    # Preserve the platform's authored split normals at every body crease.
    idx = np.empty((len(tri), 3), 'i')
    me.loop_triangles.foreach_get('loops', idx.ravel())
    normals = np.empty((len(me.loops), 3), 'f')
    me.corner_normals.foreach_get('vector', normals.ravel())
    n = (normals[:, [1, 0, 2]] * [-1, 1, 1])[idx]
    soup = Soup(p, n, np.zeros((len(p), 3, 2)))
    bpy.data.objects.remove(obj,do_unlink=True)
    return soup


def surrounds():
    # Separate the black trim from the ivory sheet at exact intersections.
    # This leaves a clean belt along the rail instead of triangular decals.
    trim=read_skin('pillars')
    panels=[]
    for f in (lambda p,u: p[:,2]-1.279,
              lambda p,u: .536-np.abs(p[:,1]),
              lambda p,u: -1.346+1.85*(p[:,2]-.958)-p[:,0]):
        trim,body=trim.split(f)
        panels.append(body)
    add('pillars',cat(*panels),'paint')
    add('window_frames',trim,'black_gloss')


def opening(name,bounds):
    """Clip the triangles so the rotating lamps leave actual holes."""
    soup=read_skin(name)
    x0, x1, y0, y1 = bounds
    for side in (-1, 1):
        inside = soup
        pieces = []
        for axis, sign, offset in ((0,-1,x0), (0,1,-x1), (2,-1,.694),
                                   (1,-side,y0), (1,side,-y1)):
            inside, outside = inside.split(lambda p, u: p[:,axis]*sign+offset)
            pieces.append(outside)
        soup = batch(pieces)
    add(name,soup,'paint')


def park_lamps():
    # Reuse the silhouette of the old grille corners for slim combination
    # lamps. Follow the curvature of the nose with an amber lower strip.
    obj = bpy.data.objects['head_lens']
    p = shape(obj)
    p = p[p[:, 1] > 0]
    p = p[np.argsort(p[:, 1])]
    y = np.linspace(p[:, 1].min(), p[:, 1].max(), 49)
    def face(y):
        return np.interp(y, p[:, 1], p[:, 0])
    def strip(lo, hi, depth, rib=0):
        z = np.linspace(lo, hi, 4)
        width = np.linspace(y[0], y[-1], 109)
        profile = face(width) + depth + rib*np.cos(np.arange(len(width))*np.pi*.5)
        return fix(grid([[(x, a, b) for b in z] for x,a in zip(profile,width)]))
    bpy.data.objects.remove(obj, do_unlink=True)
    surround = strip(.544, .684, .001)
    edges = [tube([(face(a)+.004,a,z) for a in y], .003, 6)
             for z in (.548, .558, .608, .645, .666, .682)]
    ribs = [tube([(face(a)+.005,a,.548), (face(a)+.005,a,.681)], .0045, 6)
            for a in (y[0]+.003, y[-1]-.003)]
    add('park_frames',cat(surround,*edges,*ribs).both(),'black_gloss')
    add('park_amber',strip(.562,.605,.006,.001).both(),'lens_orange')
    add('park_glass',strip(.613,.642,.006,.0007).both(),'lens')
    add('park_reflector',strip(.611,.645,.003).both(),'alu')
    # A continuous lamp gasket turns the corner, overlapping the end of
    # the grille insert. Amber prisms run around the side of the nose.
    corner=curve([(face(y[-1])+.005,y[-1]-.003),(1.835,.741),
                  (1.813,.760),(1.787,.775),(1.745,.789),(1.711,.795)],32)
    def gasket(t):
        h=.016*t
        return [(-.030,.557),(-.003,.545),(.008,.549),(.011,.558),
                (.010,.675+h),(.004,.683+h),(-.006,.685+h),(-.035,.681+h),(-.030,.557)]
    seal=strip_rails(corner,gasket)
    add('corner_gasket',grid(seal).both(),'black_gloss')
    lens=strip_rails(corner,lambda t:[(.012,.558),(.015,.564),(.016,.672+.016*t),
                                      (.014,.677+.016*t),(.010,.677+.016*t)])
    add('head_indicator',grid(lens).both(),'lens_orange')
    add('corner_ribs',batch(tube([row[1],row[2]],.0015,6) for row in lens[1:-1:2]).both(),'lens_orange')
    add('lamp_surround',cat(tube(seal[:,2],.0042,8),tube(seal[:,5],.0042,8),
            tube([seal[-1,2],seal[-1,5]],.005,8)).both(),'black_gloss')


def lamps(shop, s):
    x0, x1, y0, y1 = 1.480, 1.842, .316, .680
    width, cy = y1-y0, (y0+y1)/2
    close = .53
    # Sample the original compound-curved bonnet in the closed position.
    def bonnet(x,y):
        hit=shop.above(x,y)
        return hit[2] if hit and hit[2]>.708 else .823-(x-x0)*.18
    axis = bonnet(x0,cy)-.006
    s['popups'] = dict(at=[0,round(axis,6),x0],close=close)
    surrounds()
    opening('bonnet',(x0,x1,y0,y1))
    opening('body',(x0,x1,y0,y1))
    park_lamps()
    def lift(part):
        return part.move(-x0,0,-axis).rot('y',-degrees(close)).move(x0,0,axis)
    xs = np.linspace(x0+.007,x1-.009,15)
    ys = np.linspace(y0+.006,y1-.006,10)
    lid = fix(grid([[(x,y,bonnet(x,y)+.001) for y in ys] for x in xs]))
    add('popup_lids',lift(lid).both(),'paint')
    add('popup_lining',lift(cat(wall(lid.edges(),vec=(0,0,-.008)),
             lid.move(z=-.008).flip())).both(),'black_gloss')
    # A stationary recessed pan and raised lip line each side of the opening.
    perim = [(x,y0) for x in xs]+[(x1,y) for y in ys]+[(x,y1) for x in xs[::-1]]+[(x0,y) for y in ys[::-1]]
    rail = [(x,y,bonnet(x,y)-.003) for x,y in perim]
    lower = [(x-.026*smooth(x0+.05,x0,x),y,axis-.222) for x,y in perim]
    pan = grid([[a,b] for a,b in zip(rail+[rail[0]], lower+[lower[0]])])
    base = box(.5*(x0+x1)-.012,cy,axis-.226,x1-x0+.03,width,.012,.003)
    add('lamp_wells',cat(pan,pan.flip(),base,tube(rail,.0034,7,closed=True)).both(),'black_plastic')
    # Sweep the front edge up about the hinge and build a vertical cassette
    # just behind it. The bottom of the cassette swings inside the well.
    reach = x1-x0-.009
    dz = bonnet(x1-.009,cy)-axis
    fx = x0+reach*cos(close)-dz*sin(close)-.008
    top = axis+reach*sin(close)+dz*cos(close)-.027
    mid = top-.071
    s['headlamps']=[[round(sign*cy,6),round(mid,6),round(fx,6)] for sign in (1,-1)]
    profile = [(x0+.014,axis-.011),(fx-.042,top-.002),(fx-.015,top-.006),
               (fx-.014,top-.138),(fx-.036,top-.146),(fx-.112,top-.140),
               (x0+.050,axis-.056),(x0+.021,axis-.048)]
    cheeks = [extrude(profile,y-.006,y+.006,.004) for y in (y0+.017,y1-.017)]
    back=extrude([(fx-.164,top-.068),(fx-.069,top-.034),(fx-.020,top-.015),
                  (fx-.019,top-.141),(fx-.144,top-.128)],y0+.022,y1-.022,.008)
    # A folded rubber bellows follows the underside of the raised lid.
    # Bring its vertical return down behind the light and along each cheek.
    inset = np.linspace(y0+.017,y1-.017,14)
    ends = np.linspace(x0+.046,x1-.044,11)
    def seal(x,y):
        dz = bonnet(x,y)-axis-.004
        xx = x0+(x-x0)*cos(close)-dz*sin(close)
        zz = axis+(x-x0)*sin(close)+dz*cos(close)
        return [(xx,y,zz),(xx,y,zz-.025),(xx,y,zz-.063)]
    line = ([(x,inset[0]) for x in ends[:-1]] + [(ends[-1],y) for y in inset] +
            [(x,inset[-1]) for x in ends[-2::-1]])
    return_strip = grid([seal(x,y) for x,y in line],flip=True)
    housing = cat(*cheeks,back,return_strip,return_strip.flip())
    add('popup_housing',housing.both(),'black_plastic')
    # Four fasteners, an inset silver retaining flange, faceted reflector,
    # tungsten capsule and a fluted clear lens per side.
    def rim(w,h,r,depth):
        path = [(fx+depth,cy+y,mid+z) for y,z in
                ((-w,-h+.009),(-w+.009,-h),(w-.009,-h),(w,-h+.009),
                 (w,h-.009),(w-.009,h),(-w+.009,h),(-w,h-.009))]
        return tube(path,r,9,closed=True)
    surround = cat(box(fx-.017,cy,mid,.024,width-.021,.141,.010),rim(.149,.057,.007,-.004))
    add('popup_frames',surround.both(),'lamp_black')
    nuts = [bolt(.004,.003).rot('y',90).move(fx-.007,cy+y,mid+z)
            for y in (-.157,.157) for z in (-.056,.056)]
    add('popup_bezels',cat(rim(.141,.051,.003,.001),*nuts).both(),'chrome')
    v = np.linspace(-1,1,13)
    reflector = grid([[(fx-.003+.004*(a*a+b*b)*.5,cy+a*.139,mid+b*.050)
                       for b in v] for a in v])
    add('popup_reflectors',reflector.both(),'chrome')
    bulb = lathe([(0,fx+.004),(.012,fx+.003),(.019,fx),(.019,fx-.004)],24,'x').move(y=cy,z=mid)
    add('popup_bulbs',bulb.both(),'emit_head')
    glass = grid([[(fx+.004+.0008*cos(i*1.57),cy+y,mid+z) for z in np.linspace(-.050,.050,7)]
                  for i,y in enumerate(np.linspace(-.139,.139,145))])
    add('popup_lenses',glass.both(),'lens')
    # Pressed ribs and two hinge pin heads visible on the raised sides.
    ribs = [tube([(fx-.118,y1-.009,top-z-.024),(fx-.043,y1-.009,top-z)],.0038,6)
            for z in (.061,.083,.105)]
    add('popup_ribs',cat(*ribs).both(),'black_gloss')
    axle = lathe([(0,y1-.007),(.013,y1-.007),(.013,y0+.007),(0,y0+.007)],20).move(x0+.021,0,axis-.021)
    add('popup_pivots',axle.both(),'steel')


def ducktail(shop):
    # One low, continuous lip spoiler bedded along the liftback edge.
    width = shop.k.span
    def section(y):
        t = (y/width)**2
        x = shop.rear+.226+.111*t*t
        hit = shop.above(x,y)
        z = hit[2] if hit and hit[2]>.88 else .966-.04*t
        return [(x,y,z-.020), (x,y,z+.004), (x-.046,y,z+.014),
                (x-.124,y,z+.053), (x-.149,y,z+.069), (x-.160,y,z+.066),
                (x-.157,y,z+.042), (x-.130,y,z+.002), (x-.107,y,z-.021), (x,y,z-.020)]
    foil = grid([section(y) for y in np.linspace(-width,width,65)])
    end = extrude([(x,z) for x,y,z in section(width)[:-1]],width-.006,width+.003,.0015)
    add('aerofoil',cat(foil,end.both()),'paint')
    add('gurney',tube([section(y)[4] for y in np.linspace(-width,width,65)],.0035,7),'black_gloss')
    return float(foil.P[...,2].max()+.004)


def rolled_arch():
    """Use the original body cut lines as rails for a new arch pressing.
    Varying the width of the crown with distance from the tyre keeps it
    concentric with the wheel, even where the original opening was square.
    """
    import sys
    from pathlib import Path
    sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'blender'/'car30'))
    from body import AF, AR, arch_path, flank, sidey
    panels=[]
    for arch in (AF,AR):
        rim, edge = arch_path(arch,108)
        d = edge-rim
        span=np.linalg.norm(d,axis=1,keepdims=True)
        # Keep the radiused toe broad enough for the inner return.
        t=np.linspace(0,1,16)[None,:]
        p=rim[:,None,:]+d[:,None,:]*t[...,None]
        x,z=p[...,0],p[...,1]
        seat=sidey(x,np.clip(z,.218,.861))
        face=flank(x,z)
        weight=smooth(1,.018,t*span/np.minimum(.154,span))
        y=seat+(face-seat)*weight+.0018*smooth(.90,1,t)
        # The lower corners meet the wrap of the original bumper.
        joins=smooth(.085,0,np.minimum(np.linspace(0,1,len(p)),np.linspace(1,0,len(p))))[:,None]
        y+=(face-y)*joins*(1-smooth(.5,1,t))
        body=np.stack([x,y,z],2)
        lip=body[:,0].copy()
        lip[:,1]-=arch['lip']
        lip_round=body[:,0].copy()
        lip_round[:,1]-=.003
        lip_round[:,0]-=.003*d[:,0]/span[:,0]
        lip_round[:,2]-=.003*d[:,1]/span[:,0]
        # Close the seam under the existing sheet, behind the outer skin.
        overlap=body[:,-1].copy()
        overlap[:,0]+=.007*d[:,0]/span[:,0]
        overlap[:,2]+=.007*d[:,1]/span[:,0]
        overlap[:,1]=sidey(overlap[:,0],np.clip(overlap[:,2],.218,.86))+.0015
        hidden=overlap.copy()
        hidden[:,1]-=.014
        shape_=np.concatenate([lip[:,None,:],lip_round[:,None,:],body,overlap[:,None,:],hidden[:,None,:]],1)
        patch=grid(shape_)
        if patch.N[...,1].mean()<0:patch=patch.flip()
        panels.append(patch)
    bpy.data.objects.remove(bpy.data.objects['blisters'],do_unlink=True)
    add('blisters',cat(*panels).both(),'paint')


def reshape(name,xyz):
    """Dress both bumper returns and narrow their shoulders. Keep lamps,
    rub strips, cooling ducts and inner panels in the same contour field."""
    x,y,z=-xyz[:,1].copy(),xyz[:,0],xyz[:,2]
    if name in ('blisters','dark'):
        # Street wheel openings tuck closely around the low-profile tyres.
        width=np.abs(np.abs(x)-1.20)
        a=np.where(x>0,.335,.3275)
        b=np.where(x>0,.403,.362)
        rise=np.maximum(0,(z-np.where(x>0,.350,.345))/b)
        q=((width/a)**2.25+rise**2.25)**(1/2.25)
        fall=np.where(x>0,.071,.036)
        active=smooth(.405,.68,np.abs(y))
        z-=fall*rise*smooth(1.082,1.003,q)*active
        if name=='dark':
            # Leave clearance behind the arch even on the deep rear liner.
            y-=np.sign(y)*.051*active*smooth(1.008,1.033,q)*smooth(1.44,1.24,q)
    if name=='exhaust':
        xyz[:,1]-=.027*smooth(-1.920,-2.015,x)
    if name in ('bumpers','intake_mesh','intake_slats','rub_strip','ducts','dark','blisters','body'):
        region=smooth(1.46,1.77,np.abs(x))
        corners=smooth(.37,.855,np.abs(y))
        toe=np.where(x>0,smooth(.419,.199,z),smooth(.514,.305,z))
        shoulder=np.where(x>0,smooth(.463,.55,z),smooth(.525,.627,z))
        shoulder*=smooth(.65,.598,z)
        wrap=np.sign(x)*region
        xyz[:,1]+=wrap*(.026*toe+.022*corners*smooth(.82,.59,z)+.011*shoulder)
        y-=np.sign(y)*region*corners*(.023*toe+.012*shoulder)
    if name in ('body','bonnet','bonnet_slats','vent_tray','surrounds','head_indicator','corner_ribs',
                'head_lens','nose_slats','nose_core','nose_mesh'):
        # The nose rolls down into the grille rather than ending on a flat ledge.
        z-=.023*smooth(1.66,1.993,x)*smooth(.606,.751,z)


def strip_rails(path,section):
    """Sweep a transverse section around a plan line, parallel to the ground."""
    p=np.asarray(path)
    tangent=np.gradient(p,axis=0)
    out=np.stack([tangent[:,1],-tangent[:,0]],1)
    out/=np.linalg.norm(out,axis=1,keepdims=True)
    coords=[]
    for i,((x,y),(a,b)) in enumerate(zip(p,out)):
        coords.append([(x+a*r,y+b*r,z) for r,z in section(i/(len(path)-1))])
    return np.asarray(coords)


def chin():
    """Moulded two-step chin. The flexible lower blade tapers as it meets
    the wheel. The finisher strip follows the roll of the bumper."""
    path=curve([(1.962,0),(1.959,.24),(1.944,.44),(1.906,.613),
                (1.862,.700),(1.795,.781),(1.714,.83),(1.62,.851),(1.55,.855)],76)
    def mould(t):
        k=1-.74*smooth(.58,1,t)
        h=.019*t**3
        return [(-.058,.237),(-.006,.243),(.012*k,.231),(.017*k,.220),
                (.014*k,.205),(.007*k,.192),(.008*k,.182+h*.4),
                (.015*k,.173+h*.65),(.024*k,.165+h),(.028*k,.159+h),
                (.024*k,.154+h),(-.039,.154+h),(-.064,.179+h),(-.058,.237)]
    def edge(t):
        k=1-.83*smooth(.59,1,t)
        h=.017*t**3
        return [(-.094,.157+h),(.023*k,.157+h),(.054*k,.154+h),
                (.064*k,.150+h),(.065*k,.145+h),(.060*k,.141+h),(.021*k,.139+h),
                (-.107,.145+h),(-.094,.157+h)]
    # The outer normals face the road and the approach direction.
    a=strip_rails(path,mould)
    b=strip_rails(path,edge)
    add('airdam',grid(a).flip().both(),'paint')
    add('blade',grid(b).flip().both(),'carbon')
    add('lip',tube(a[:,5],.0029,8).both(),'black_gloss')
    # Two flush mounting screws per return and six along the leading edge.
    add('blade_pins',batch(bolt(.0034,.002).move(*b[i,2]) for i in (6,17,28,40,52,61)).both(),'steel')
    return .024


def sills():
    # A convex lower sill, with a folded return tucked into each wheel arch.
    frame=[]
    for x in np.linspace(-.833,.833,41):
        t=abs(x)/.833
        flare=.014*t**3
        inset=.039*smooth(.922,1,t)
        profile=[(.779,.183),(.809,.168),(.843,.159),(.854,.161),(.857,.168),
                 (.853,.182),(.847,.220),(.843,.262),(.838,.300),(.831,.321),
                 (.829,.335),(.829,.348),(.810,.353),(.791,.343),(.779,.183)]
        frame.append([(x,y+flare-inset,z+.014*t**4) for y,z in profile])
    q=np.asarray(frame)
    add('skirt',grid(q).flip().both(),'paint')
    add('sill_seam',tube(q[:,10],.003,8).both(),'black_gloss')
    add('floor_edge',grid([[p+[0,-.042,-.010],p+[0,.010,-.009],p+[0,.012,-.003],
                            p+[0,.007,.003],p+[0,-.048,.002]] for p in q[:,2]]).flip().both(),'carbon')
    fastener=bolt(.0035,.003).rot('x',-90)
    add('sill_fasteners',batch(fastener.move(*p) for p in q[3:-1:6,5]).both(),'steel')


def valance():
    path=curve([(-1.949,0),(-1.948,.275),(-1.923,.545),(-1.864,.709),
                (-1.768,.789),(-1.684,.821),(-1.574,.846)],64)
    def lip(t):
        h=.036*t**3
        # The left exhaust runs through the raised shoulder of the return.
        return [(.049,.337),(.013,.335),(-.006,.307),(-.011,.287),
                (-.003,.253),(.017,.218),(.038,.196+h*.45),
                (.044,.180+h),(.079,.172+h),(.155,.182+h),(.183,.291),(.049,.337)]
    q=strip_rails(path,lip)
    add('valance',grid(q).both(),'black_plastic')
    add('diffuser_edge',tube(q[:,6],.004,8).both(),'carbon')
    # A short ribbed floor, fully recessed behind the valance.
    floor=grid([[(x,y,z) for x,z in [(-1.638,.138),(-1.797,.145),(-1.905,.183),
                (-1.919,.191),(-1.905,.202),(-1.749,.201),(-1.641,.173),(-1.638,.138)]]
                for y in np.linspace(-.57,.57,25)])
    add('diffuser',floor,'carbon')
    strakes=[extrude([(-1.914,.185),(-1.884,.147),(-1.806,.128),(-1.699,.134),
                     (-1.689,.165),(-1.893,.193)],y-.003,y+.003,.0015) for y in (.16,.356,.548)]
    add('diffuser_fins',cat(*strakes).both(),'black_gloss')


def panel_details(shop):
    # Signed surface samples follow the rolled rear wing and door skin.
    # The filler recess crosses the original perimeter of the new pressing.
    from body import rounded
    filler=rounded([(-1.735,.690),(-1.600,.690),(-1.600,.825),(-1.735,.825)],.022,10)
    path=[]
    for x,z in filler:
        x*=2.40/2.565
        z=min(z,.78)+max(z-.78,0)*.94
        path.append((x,-shop.side(x,z,.824)-.0008,z))
    # Interpolate intermediate points on both long horizontal runs.
    follow=[]
    for a,b in zip(path,path[1:]+path[:1]):
        for t in np.arange(0,1,1/max(1,int(np.linalg.norm(np.subtract(a,b))/.005))):
            x,z=(a[0]*(1-t)+b[0]*t,a[2]*(1-t)+b[2]*t)
            follow.append((x,-shop.side(x,z,.824)-.0008,z))
    add('filler_reveal',tube(follow,.0024,7,closed=True),'black_gloss')
    # Flush registration bracket with a slim rubber backing and four screws.
    px,py,pz=2.046,.190,.4635
    add('front_register_back',box(px-.012,0,pz,.023,.399,.108,.009),'black_plastic')
    plate=grid([[(px,y,z) for z in (pz-.046,pz+.046)] for y in (-py,py)])
    def chart(p,n,u):
        return np.stack([(80+432*u[:,0])/4096,1-(260-180*u[:,1])/4096],1)
    add('front_register',plate,'paint',chart)
    pins=[bolt(.0035,.003).rot('y',90).move(px,y,pz+z) for y in (-.166,.166) for z in (-.031,.031)]
    add('front_register_pins',cat(*pins),'steel')
