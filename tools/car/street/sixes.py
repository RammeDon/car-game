"""Street sixes. Re-form the platform's spline skin before cutting new
panels. Dimensions here are in chassis space, X forward, Y left, Z up.
The street shop fits the final tracks and wheelbase after assembly."""
import sys
from pathlib import Path
from math import pi
import bpy
import numpy as np
from carlib import add, box, cat, curve, extrude, fix, grid, poly_sdf, smooth, tube, wall
import kit
from bolton import sit
from skin import Skin
from signs import shellwork, blade, sunk, shaft, radiator, slats, close

# Retain the running gear, power train, cabin and controls. The new skin
# includes all glazing, wells, panel returns, latches, grilles and lighting.
REPLACE = {
    'body', 'bolts', 'bonnet_scoop', 'brake_light', 'cooler', 'cooler_fins',
    'dark', 'flank_scoops', 'fog_glass', 'fog_house', 'fog_mirror', 'glass_wind',
    'glass_doorF', 'glass_doorR', 'glass_rearw', 'glass_quarter', 'handle_well',
    'handles', 'head_bulb', 'head_house', 'head_indicator', 'head_lens',
    'head_reflector', 'louvres', 'mesh_low', 'nose_bars', 'pins', 'plate_back',
    'plates', 'repeater', 'surrounds', 'tail_amber', 'tail_clear', 'tail_house',
    'tail_lens', 'tail_light', 'tail_reflector', 'tow'
}


def shape(s, arashi):
    """Press a longer, flatter prow and square quarters for the notchback.
    On the liftback sweep both the roof and the haunches into the tail."""
    s.ARCH = ((s.WB, .332, .367), (-s.WB, .327, .365))
    if arashi:
        s.ridge = lambda x: .325 + .119 * (2.1 - x)
        s.crease = lambda x: .786 + .025 * (1.60 - x)
        s.FACE = .894
        # The boot closes between the two round lamp pairs.
        old_boot = s.f_boot
        s.f_boot = lambda p,u: np.maximum(old_boot(p,u),np.abs(p[:,1]) -
                                          np.interp(p[:,2],[.902,1.016],[.241,.635]))
        s.GF = [(.51,.921), (-.584,.958), (-.571,1.301), (-.099,1.301),
                (.064,1.233), (.24,1.116), (.425,.982)]
        s.GR = [(-.638,.963), (-1.254,1.020), (-1.179,1.102),
                (-.973,1.248), (-.874,1.288), (-.62,1.299)]
        s.DOOR = [(.642,.349), (.668,.70), (.652,.854), (.570,.927),
                  (.218,1.164), (.037,1.260), (-.076,1.321),
                  (-.594,1.321), (-.608,.865), (-.583,.383)]
    else:
        s.GF = [(.40,.946), (-.55,.982), (-.581,1.064), (-.544,1.195),
                (-.439,1.257), (-.252,1.277), (-.107,1.242), (.104,1.116)]
        # A curved teardrop quarter window follows the roof sweep. The
        # lower corner lifts away from the rising flank well before the hip.
        s.GR = [(-.643,.994), (-.822,.998), (-.994,1.023), (-1.145,1.065),
                (-1.092,1.108), (-.968,1.176), (-.838,1.216), (-.704,1.232),
                (-.620,1.213), (-.621,1.123)]
        s.f_gR = lambda p,u: s.when((p[:,1]>.42)&(u[:,1]>16.2),
                                      poly_sdf(s.xz(p),s.GR,.037))

    s.SKIN = Skin(s.CTRL, lambda p: press(s.swell(p), arashi), s.creases())


def press(q, arashi):
    """Apply the same rake, length and return to panels and structure."""
    x, y, z = np.moveaxis(q.copy(), -1, 0)
    a = np.abs(y)
    if arashi:
        # Square the bonnet to the shoulders and carry its crease
        # around the corner into the panel over the indicators.
        nose = smooth(1.48,2.1,x)
        q[...,0] += nose*(.093 + .168*a*a) + .098*smooth(1.80,2.04,x)*a*a
        q[...,2] += smooth(1.19,2.03,x)*smooth(.49,.73,z)*(.090+.045*a*a)
        q[...,0] -= (.025+.172*a*a)*smooth(-1.59,-2.14,x)
        rake = smooth(-.38,-1.06,x)
        q[...,0] += .15*rake*smooth(.976,1.341,z)
        q[...,1] += .017*y*rake*smooth(.94,1.20,z)
    else:
        # Swept rear window, raised hip and clean headlamp crowns.
        q[...,0] -= .278*smooth(-.78,-1.56,x)*smooth(-2.31,-1.71,x)*smooth(.91,1.047,z)
        q[...,0] += .092*smooth(-1.78,-2.37,x)
        q[...,2] -= .037*smooth(1.21,1.93,x)*smooth(.56,.78,z)*smooth(.69,.24,a)
        q[...,2] += .039*np.exp(-((x-1.710)/.55)**2 - ((a-.655)/.169)**2)*smooth(.53,.71,z)
        q[...,2] += .024*np.exp(-((x+1.388)/.56)**2 - ((a-.761)/.165)**2)*smooth(.80,.98,z)
        # Carry the front fender into a continuous convex door. Undo the
        # sharp return of the platform, then hollow it into the brake feed.
        delta = .772-.012*x-z
        band = smooth(.98,.60,x)*smooth(-1.05,-.80,x)
        edge = smooth(-.006,.024,delta)*smooth(.30,.04,delta)
        q[...,1] += .025*np.sign(y)*smooth(.52,.68,a)*edge*band
        q[...,1] += .018*y*band*np.exp(-((delta-.019)/.128)**2)
        q[...,1] -= .068*y*smooth(-.22,-.716,x)*smooth(-.93,-.710,x)*smooth(.705,.524,z)*smooth(.29,.463,z)
    return q


def openings(s, arashi):
    """Cut the intakes and lenses in arc-length coordinates. The lamp
    apertures follow the curved corners all the way onto the wings."""
    def nose(coords, r):
        return lambda p,u: s.when(p[:,0]>1.48,poly_sdf(s.lz(p,u),coords,r))

    def tail(coords, r):
        return lambda p,u: s.when(p[:,0]<-1.52,poly_sdf(s.bz(p,u),coords,r))

    if arashi:
        head = nose([(.305,.618),(.309,.758),(.616,.787),(.896,.782),
                     (.923,.693),(.806,.626),(.631,.615)],.014)
        mouth = nose([(-.35,.258),(.476,.258),(.426,.471),(-.35,.471)],.026)
        duct = nose([(.545,.265),(.767,.283),(.819,.405),(.752,.457),(.516,.449)],.013)
        upper = nose([(-.28,.627),(.265,.627),(.273,.739),(-.28,.739)],.012)
        signal = nose([(.510,.506),(.798,.521),(.805,.564),(.502,.551)],.009)
        # Recessed, separate roundels cut directly into the rear panel.
        def rear(p,u):
            y, z = np.abs(p[:,1]), p[:,2]
            return s.when(p[:,0]<-1.82,np.minimum(np.hypot(y-.356,z-.838)-.082,
                                                  np.hypot(y-.556,z-.838)-.100))
    else:
        head = nose([(.281,.539),(.329,.628),(.479,.692),(.704,.746),
                     (.927,.761),(.951,.721),(.845,.596),(.718,.550),(.467,.523)],.046)
        mouth = nose([(-.35,.258),(.408,.258),(.490,.288),(.548,.410),
                      (.521,.474),(.381,.499),(-.35,.488)],.059)
        duct = nose([(.612,.302),(.764,.282),(.841,.311),(.843,.436),(.690,.448)],.038)
        signal = nose([(.555,.489),(.773,.491),(.815,.524),(.641,.533)],.016)
        rear = tail([(.281,.770),(.827,.768),(.962,.813),(.948,.897),
                     (.771,.956),(.310,.940)],.047)

    holes = [('head',head,dict(along=.012)), ('mouth',mouth,dict(vec=(-.074,0,0))),
             ('duct',duct,dict(vec=(-.065,-.010,0))), ('tail',rear,dict(along=.014)),
             ('signal',signal,dict(along=.009)), ('val',s.f_val,dict(vec=(.044,0,0)))]
    if arashi:
        holes.append(('upper',upper,dict(vec=(-.043,0,0))))
    else:
        inlet = [(-.672,.376),(-.831,.388),(-.861,.469),(-.852,.643),
                 (-.806,.607),(-.718,.524),(-.670,.448)]
        intake = lambda p,u: s.when(p[:,1]>.60,poly_sdf(s.xz(p),inlet,.027))
        holes.append(('inlet',intake,dict(vec=(-.022,-.042,0))))
    return holes


def cut(s, arashi):
    panes = {'wind': (s.f_wind,.024),'rearw': (s.f_rear,.025),
             'doorF': (s.f_gF,.014),'quarter': (s.f_gR,.014)}
    takes = [('bonnet',s.f_bonnet),('bumpF',s.f_bumpF),('bumpR',s.f_bumpR),
             ('boot',s.f_boot),('doorF',s.f_door)]
    holes = openings(s, arashi)
    header = 1.288 if arashi else 1.238
    band = lambda p,u: header-.012*(p[:,1]/.45)**2-p[:,2]
    atlas = kit.Atlas(2.46, 1.46, .97)
    return shellwork(s, atlas, holes, takes, panes, band,
                     fine=tuple(f for key,f,_ in holes if key in ('head','tail','signal','inlet')))


def install(n, source, spec):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'blender' / f'car{source}'))
    import shape as s
    from body import EX
    arashi = n == 87
    shape(s, arashi)
    # The roof lining, cage and undertray must follow the new contours.
    # Preserve the suspension and all of the driver's local coordinates.
    follow = ('lining','sills_top','cage','wipers')
    # The notchback has an extended nose over the original crash bar and
    # floor. Stretching those members too would cover the intercooler.
    if not arashi:
        follow += ('floor','guard','door_cards','tub','trim')
    for key in follow:
        obj = bpy.data.objects.get(key)
        if not obj:
            continue
        me = obj.data
        xyz = np.empty((len(me.vertices),3),'f')
        me.vertices.foreach_get('co', xyz.ravel())
        points = press(xyz[:,[1,0,2]]*[-1,1,1], arashi)
        if key in ('sills_top','lining'):
            # Seat the interior trim under the new C-pillars. The original
            # seam was very close to the skin outside the quarter glass.
            x,y,z = points.T
            inset = smooth(-.75,-1.035,x)*smooth(.852,.973,z)
            points[:,1] -= .034*y*inset
            points[:,2] -= .018*inset
        xyz[:] = points[:,[1,0,2]]*[1,-1,1]
        me.vertices.foreach_set('co', xyz.ravel())
        me.update()
    for key in ('touch','lower','cabin'):
        points = np.array(spec[key])[:,[2,0,1]]
        spec[key] = press(points,arashi)[:,[1,2,0]].tolist()
    w, h, dark, frit = cut(s, arashi)
    headlights(s,h,arashi,spec)
    tail_lamps(s,h,arashi)
    cooling(s,w,h,dark,arashi)
    fittings(s,h,dark,arashi)
    # A single large can on the liftback, with the valance, shield and tip
    # sharing the same axis. The other bank of the old V6 is absent.
    system = EX if arashi else EX.two[0]
    if not arashi:
        system.tips[0][0] = -2.275
        system.r = .061
        system.can = ((-2.116,.495,.320),(-1.840,.455,.316),(.095,.076))
        system.hang = [((-2.044,.562,.320),.430)]
        spec['tailpipes'] = system.tailpipes()
    system.around(h['val'].move(.044).both())
    close(dark,frit,system)
    if not arashi:
        system.build(kit.add)
    # Rejoin the pane above the donor's print line. The final street
    # windscreen receives a continuous laminate after rake and roof scaling.
    stamp,_ = kit.PARTS.pop('sunstrip')
    kit.PARTS.pop('sunstrip_in')
    pane,mat = kit.PARTS['glass_wind']
    kit.PARTS['glass_wind'] = (cat(pane,stamp.offset(-.0006)),mat)
    for name in REPLACE.union(kit.PARTS):
        obj = bpy.data.objects.get(name)
        if obj: bpy.data.objects.remove(obj, do_unlink=True)
    for name,(part,material) in kit.PARTS.items():
        add(name,part,material)


def skirts(shop):
    """Rolled chin, side skirts and a low carbon blade using the actual
    bumper contour. Sweep the top edge inside for a continuous join."""
    is_gt = shop.n == 87
    x0 = shop.wb + .381
    reach = (.085 if is_gt else .063) + shop.b['splitter']*.052
    # Radial samples avoid a corner seam where the bumper turns steeply
    # towards the wheel and world-Y ceases to be a useful parameter.
    path=[]
    for angle in np.linspace(0,pi/2,61):
        dx,dy = np.cos(angle),np.sin(angle)
        hit = shop.body.ray_cast((x0+2*dx,2*dy,.223),(-dx,-dy,0))[0]
        if hit is not None:
            path.append((hit[0],hit[1]))
    xy = np.array(path)
    for i in range(3):
        xy[1:-1] = .25*xy[:-2]+.50*xy[1:-1]+.25*xy[2:]
    x,y = xy.T
    x[-1] = x0
    y[0] = 0

    norm = np.stack([np.gradient(y), -np.gradient(x)], 1)
    norm /= np.linalg.norm(norm,axis=1,keepdims=True)
    norm[0] = (1,0)
    out = np.stack([x,y],1)
    cap = np.linspace(0,1,len(x))
    blend = smooth(.18,.79,cap)
    # A shallow arch in the middle keeps the whole cooling opening clear.
    ends=[]
    def sweep(section):
        paths=[]
        for d,h in section:
            coords=out+norm*np.broadcast_to(d,(len(x),))[:,None]
            paths.append(np.c_[coords,np.broadcast_to(h,(len(x),))])
        p=np.stack(paths,1)
        ends.append(extrude(p[-1,:-1,1:],x0-.002,x0+.003,.0004,'yz'))
        return fix(grid(p)).both()

    foot = .142 + (.019 if not is_gt else .006)*(1-blend)
    a = .032 if is_gt else .024
    dam = sweep([(-.086,foot), (a-.012,foot), (a-.003,foot+.006), (a,foot+.016),
                 (a,foot+.027), (.020,.208), (.011,.224), (.004,.232),
                 (-.056,.237), (-.086,foot)])
    add('airdam', dam, 'paint')
    brim = reach*(1-blend) + .048*blend
    tongue = sweep([(-.10,foot-.019), (brim-.006,foot-.019), (brim,foot-.016),
                    (brim,foot-.008), (brim-.005,foot-.004), (-.10,foot+.003),(-.10,foot-.019)])
    add('blade',tongue,'carbon')
    add('blade_pins',cat(*[kit.bolt(.004,.003).move(*(out[i]+norm[i]*(brim[i]-.018)), foot[i]-.004)
                           for i in range(3,len(x)-1,5)]).both(),'steel')

    span = shop.wb-.364
    sleeve=[]; sill=[]; trim=[]; screws=[]
    for i, t in enumerate(np.linspace(-1,1,41)):
        u = t*span
        lip = .008*smooth(.52,1,abs(t))
        y = min(shop.w+.006,shop.side(u,.265,shop.w-.066)+.010+lip)
        z = .251+(.061 if is_gt else .098)*smooth(-.62,-1,t)
        if not is_gt:
            y += .012*(t*t-1)
            z -= .025*(1-t*t)
        sleeve.append([(u,y-.123,.14),(u,y-.021,.14),(u,y,.151),(u,y-.001,.168),
                       (u,y-.018,.189),(u,y-.015,z-.021),(u,y-.019,z-.010),
                       (u,y-.04,z),(u,y-.110,z-.004),(u,y-.123,.14)])
        sill.append([(u,y-.12,.122),(u,y+.021,.122),(u,y+.024,.128),
                     (u,y+.016,.143),(u,y-.119,.152),(u,y-.12,.122)])
        trim.append((u,y-.003,.162))
        if i%5==2: screws.append(kit.bolt(.0036,.0032).move(u,y+.01,.145))
    for end,sg in ((0,-1),(-1,1)):
        for sheet in (sleeve,sill):
            ends.append(extrude(np.array(sheet[end])[:-1,1:],sg*span-.002,sg*span+.002,.0003,'yz'))
    add('sill_caps',cat(*ends).both(),'black_plastic')
    add('skirt',fix(grid(sleeve,flip=True)).both(),'paint')
    add('floor_edge',fix(grid(sill,flip=True)).both(),'carbon')
    add('sill_insert',tube(trim,.0034,7).both(),'black_gloss')
    add('sill_fasteners',cat(*screws).both(),'steel')
    return reach


def arch_wing(shop):
    """One continuous moulding, gently raked at both feet, transitioning
    from a thick upright to an airfoil section across the glass."""
    x = shop.rear + .355
    y = shop.k.span - .152
    z = shop.above(x,y)[2]
    dz = shop.k.height + .021
    path = [(0,z+dz,x-.02,shop.k.chord), (.35,z+dz-.009,x-.01,.186),
            (.55,z+dz-.020,x,.169), (.644,z+dz-.045,x-.008,.151),
            (.689,z+dz-.071,x-.032,.149), (.696,z+dz-.119,x-.042,.165),
            (y+.030,z+.044,x+.034,.221), (y,z-.037,x+.127,.285)]
    p = curve([(-a,b,c) for a,b,c,_ in reversed(path[1:])]+[(a,b,c) for a,b,c,_ in path],113)
    widths = curve([(d,0,0) for *_,d in list(reversed(path[1:]))+path],113)[:,0]
    t = np.gradient(p[:,:2],axis=0)
    t /= np.linalg.norm(t,axis=1,keepdims=True)
    sections=[]
    for (a,b,c),d,(dy,dz) in zip(p,widths,t):
        strength = smooth(.48,.695,abs(a))
        foil = kit.aerofoil(d,.145+.131*strength,.035,17)
        u,v = np.vstack([foil,foil[:1]]).T
        v -= .11*u
        sections.append(np.stack([c+u,a-dz*v,b+dy*v],1))
    wing = kit.outward(grid(sections), (x-.10,0,z+.12))
    add('arch_wing',wing,'paint')
    return float(wing.P[...,2].max())


def optic(c, y, z, r, sign, count=36, aspect=1):
    """Circular machined sections draped across a non-planar panel.
    A flange follows the seam even where the glass starts to wrap around
    the quarter. Stations are (fraction of aperture radius, depth in m)."""
    skin = c.front if sign==1 else c.back
    angle = np.linspace(0, 2*pi, count+1)
    def section(*stations):
        rows = []
        for f,depth in stations:
            row=[]
            for a in angle:
                u,v = y+aspect*r*f*np.cos(a), z+r*f*np.sin(a)
                x = skin(u,v)[0][0]
                row.append((x-sign*depth,u,v))
            rows.append(row)
        return fix(grid(rows, flip=sign<0))
    return section


def headlights(s, h, arashi, spec):
    c = kit.caster(s)
    cage = list(sunk(h['head'],.068))
    bright=[]; bulbs=[]; lenses=[]
    if arashi:
        projectors=[(.405,.690,.064),(.558,.697,.072),(.666,.697,.035)]
    else:
        projectors=[(.378,.592,.048),(.501,.614,.069),(.646,.644,.058)]
    for i,(y,z,r) in enumerate(projectors):
        section = optic(c,y,z,r,1)
        cage.append(section((.855,.055),(.901,.014),(.955,.012),(1,.019),(1.044,.067)))
        bright.append(section((.19,.041),(.45,.037),(.72,.029),(.819,.014),(.825,.010),(.885,.010),(.90,.016)))
        bright.append(section((.30,.034),(.35,.023),(.395,.024),(.405,.036)))
        bulbs.append(section((0,.020),(.170,.021),(.285,.023),(.32,.037)))
        lenses.append(section((0,.005),(.43,.007),(.64,.010),(.79,.014)))
    y,z,_ = projectors[1]
    spec['headlamps']=[[side*y,z,float(c.front(y,z)[0][0])] for side in (-1,1)]
    # Corner marker. The dipped-beam glass continues over the reflector.
    amber,main = h['head'].split(lambda p,u: (.741 if arashi else .725)-p[:,1])
    bright += [amber.offset(-.014), h['signal'].offset(-.010)]
    lenses.append(main.offset(-.001))
    kit.add('head_indicator', cat(amber.offset(-.001),h['signal'].offset(-.001)).both(),'lens_orange')
    kit.add('head_house', cat(*cage).both(),'lamp_black')
    kit.add('head_reflector', cat(*bright).both(),'chrome')
    kit.add('head_bulb',cat(*bulbs).both(),'emit_head')
    kit.add('head_lens',cat(*lenses).both(),'lens')


def tail_lamps(s, h, arashi):
    # The notchback has one proud brake ring and a smaller inboard ring.
    # The liftback encloses four optical cells under a single smoked lens.
    c = kit.caster(s)
    units = ([(.356,.838,.081,'red'),(.556,.838,.099,'red')] if arashi else
             [(.355,.852,.059,'reverse'),(.478,.856,.059,'red'),
              (.599,.857,.056,'red'),(.701,.856,.055,'amber')])
    cases = list(sunk(h['tail'],.046)); chromes=[]; tails=[]; brakes=[]
    reds=[]; ambers=[]; clears=[]
    if not arashi:
        clears.append(h['tail'].offset(-.001))
    for y,z,r,kind in units:
        aspect = 1 if arashi else np.interp(y,[.36,.48,.60,.70],[1,.99,.90,.70])
        section = optic(c,y,z,r,-1,48 if arashi else 32,aspect)
        d = -.005 if arashi else .009
        cases.append(section((.03,.044),(.883,.040),(.923,d+.001),(.963,d),(1,d+.002),(1.016,d+.022)))
        chromes.append(section((.001,d+.022),(.31,d+.015),(.53,d+.010),(.82,d+.013),
                               (.891,d+.002),(.918,d+.003),(.924,d+.009)))
        # Two concentric emitters and translucent annular fluting give the
        # running lights a different signature to the brake lights.
        tails.append(section((.514,d+.008),(.696,d+.007),(.726,d+.011)))
        brakes.append(section((.727,d+.009),(.857,d+.006),(.891,d+.011)))
        if kind=='red':
            brakes.append(section((.001,d+.012),(.38,d+.009),(.438,d+.014)))
        optic_cap = section((0,d),(.356,d+.001),(.438,d+.003),(.477,d+.007))
        {'red':reds, 'amber':ambers, 'reverse':clears}[kind].append(optic_cap)
        reds.append(section((.482,d+.006),(.503,d),(.628,d-.001),(.714,d+.001),
                            (.739,d-.0005),(.861,d+.0005),(.894,d+.005)))
    for name,q,mat in (('tail_house',cases,'lamp_black'),('tail_reflector',chromes,'chrome'),
                       ('tail_lens',reds,'lens_red'),('tail_amber',ambers,'lens_orange'),
                       ('tail_clear',clears,'lens'),('tail_light',tails,'emit_tail'),
                       ('brake_light',brakes,'emit_brake')):
        if q: kit.add(name,cat(*q).both(),mat)


def cooling(s,w,h,dark,arashi):
    # Deep mouth in front of a finned intercooler, separate brake feeds.
    inside = -.29
    dark += [h['duct'].move(-.065,-.010).both(), h['mouth'].move(inside).both(),
             shaft(w.hole['mouth'],openings(s,arashi)[1][1],(inside,0,0)).both()]
    kit.add('brake_vanes',slats(h['duct'],3,-.023,.004,.046,-.010).both(),'black_gloss')
    if not arashi:
        # Box the brake passage behind the drawn lip, with horizontal
        # vanes disappearing into the shadow of the forward-facing slot.
        throat = h['inlet'].move(-.018,-.033)
        dark.extend([wall(throat.edges(),vec=(-.020,-.082,0)).flip().both(),
                     throat.move(-.020,-.082).both()])
        slits=[]
        for z in (.416,.453,.490,.527,.564):
            slot,_ = throat.split(lambda p,u: np.abs(p[:,2]-z)-.0025)
            if len(slot):
                slits.extend((slot,wall(slot.edges(),vec=(-.016,-.052,-.007))))
        kit.add('quarter_vanes',cat(*slits).both(),'black_gloss')
    if arashi:
        dark.append(h['upper'].move(-.043).both())
        kit.add('nose_bars',cat(*[blade(s,z,.001,.265,.022,.018,.004) for z in (.656,.687,.718)]).both(),'black_plastic')
    x = 2.156 if arashi else 2.123
    core, fins = radiator(x,.252,.504,.446,11,86)
    kit.add('cooler',core,'alu')
    kit.add('cooler_fins',fins,'steel')
    kit.add('cooler_rails',box(x-.022,.439,.385,.042,.029,.264,.006).both(),'alu')


def fittings(s, h, dark, arashi):
    c = kit.caster(s)
    site = c.side(-.474,.842 if arashi else .814)
    palm = box(0,0,0,.148,.037,.008,.003)
    latch = kit.bar([(-.066,0,.002),(-.044,0,.010),(.044,0,.010),(.066,0,.002)],
                    .011,.005,.45,12,up=(0,0,1))
    if not arashi:
        ring = [(x,y,0) for x,y in kit.rounded([(-.071,-.023),(.071,-.023),(.071,.023),(-.071,.023)],.022)]
        palm = extrude(np.array(ring)[:,:2],-.003,.005,.0015,'xy')
        latch = kit.bar([(-.063,.004,.003),(-.045,.007,.0065),(0,.008,.008),
                         (.045,.007,.0065),(.063,.004,.003)],.009,.003,.68,12,up=(0,0,1))
    kit.add('handle_well',sit(palm,site).both(),'black_gloss')
    kit.add('handles' if arashi else 'flush_latch',sit(latch,site).both(),'paint')
    kit.add('repeater',sit(box(0,0,.002,.058,.018,.009,.004),c.side(.801,.817)).both(),'lens_orange')
    # A domestic pressed plate mounts low on the trunk, under the wordmark.
    z = .777
    rear = c.back(.001,z)[0][0]-.028
    plate = grid([[(rear,y,v) for v in (z-.073,z+.073)] for y in (.187,-.187)])
    kit.add('plates',plate,'paint')
    kit.add('plate_back',box(rear+.027,0,z,.053,.393,.157,.012),'black_plastic')
    dark += [h['val'].move(.044).both(),h['val'].move(.047).flip().both()]
    for i in (0,1):
        dark += [q.both() for q in kit.liners(s,i,.455,.042)]
