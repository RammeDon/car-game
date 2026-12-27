"""Form the aero against the finished body. Surface queries, in car axes,
let the lip, stays and sill plates follow the individual coachwork."""
from math import sin, cos, pi
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from carlib import add, box, cat, extrude, fix, grid, lathe, smooth, Soup, tube
from kit import plane, bolt
from mechanics import batch

def skirts(shop):
    """Rolled chin, side skirts and a low carbon blade using the actual
    bumper contour. Sweep the top edge inside for a continuous join."""
    is_gt = shop.k.aero == 'gt'
    # The leading edge follows the bumper's return at the height where
    # the new lower skin nests inside the original one.
    corner = shop.n in (73,78,79,80,81)
    mount = {70:.212,71:.244,72:.239,73:.240,74:.251,75:.246,76:.246,77:.261,
             78:.231,79:.242,80:.232,81:.232,82:.245,83:.248,84:.246,87:.223,88:.223}[shop.n]
    x0 = shop.wb + (.413 if shop.n in (71,75,76,77,81,82,84) else .387)
    reach = (.085 if is_gt else .063) + shop.b['splitter']*.052
    # Radial samples avoid a corner seam where the bumper turns steeply
    # towards the wheel and world-Y ceases to be a useful parameter.
    path=[]
    for angle in np.linspace(0,pi/2,61):
        dx,dy = np.cos(angle),np.sin(angle)
        hit = shop.body.ray_cast((x0+2*dx,2*dy,mount),(-dx,-dy,0))[0]
        if hit is not None and hit[0] >= x0-.002:
            path.append((hit[0],hit[1]))
    xy = np.array(path)
    for i in range(7):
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

    foot = .143 + (.024 if not is_gt else .009)*(1-blend)
    foot += .011*smooth(.84,1,cap)
    if corner: foot += .006
    a = .032 if is_gt else .024
    dam = sweep([(-.086,foot), (a-.012,foot), (a-.003,foot+.006), (a,foot+.016),
                 (a,foot+.027), (.013,mount-.018), (.006,mount), (-.004,mount+.009),
                 (-.091,mount+.016), (-.086,foot)])
    add('airdam', dam, 'paint')
    brim = reach*(1-blend) + .048*blend
    tongue = sweep([(-.10,foot-.019), (brim-.006,foot-.019), (brim,foot-.016),
                    (brim,foot-.008), (brim-.005,foot-.004), (-.10,foot+.003),(-.10,foot-.019)])
    add('chin_blade',tongue,'carbon')
    add('blade_pins',cat(*[bolt(.004,.003).move(*(out[i]+norm[i]*(brim[i]-.018)), foot[i]-.004)
                           for i in range(3,len(x)-1,5)]).both(),'steel')

    span = shop.wb-(x0-shop.wb)
    sleeve=[]; sill=[]; trim=[]; screws=[]
    for i, t in enumerate(np.linspace(-1,1,41)):
        u = t*span
        lip = .008*smooth(.52,1,abs(t))
        y = min(shop.w+.006,shop.side(u,.265,shop.w-.066)+.006+lip)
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
        if i%5==2: screws.append(bolt(.0036,.0032).move(u,y+.01,.145))
    for end,sg in ((0,-1),(-1,1)):
        for sheet in (sleeve,sill):
            ends.append(extrude(np.array(sheet[end])[:-1,1:],sg*span-.002,sg*span+.002,.0003,'yz'))
    add('sill_caps',cat(*ends).both(),'black_plastic')
    add('skirt',fix(grid(sleeve,flip=True)).both(),'paint')
    add('floor_edge',fix(grid(sill,flip=True)).both(),'carbon')
    add('sill_insert',tube(trim,.0034,7).both(),'black_gloss')
    add('sill_fasteners',cat(*screws).both(),'steel')
    return reach


def shape(o):
    me=o.data
    xyz=np.empty((len(me.vertices),3),'f')
    me.vertices.foreach_get('co',xyz.ravel())
    return xyz[:,[1,0,2]]*[-1,1,1]

def triangles(o):
    me=o.data
    me.calc_loop_triangles()
    index=np.empty((len(me.loop_triangles),3),'i')
    me.loop_triangles.foreach_get('vertices',index.ravel())
    return index

def windscreen():
    # A thin laminate on the original glass, bent round its compound curvature.
    o=bpy.data.objects['glass_wind']
    points,tri=shape(o),triangles(o)
    # Windshield panes can have duplicated edges and split normals. Offset
    # every copy by the same smooth field, so the two faces cannot intersect.
    normal=np.stack([np.full(len(points),.406),.55*points[:,1],np.ones(len(points))],1)
    normal/=np.linalg.norm(normal,axis=1,keepdims=True)
    along=points[:,0]-.36*points[:,2]
    band=np.linspace(0,max(abs(points[:,1]))*.79,16)
    edge=[min(along[np.abs(np.abs(points[:,1])-y)<.050],default=along.min()) for y in band]
    curve=np.polyfit(band**2,edge,2)
    fraction=(along-np.polyval(curve,points[:,1]**2))/.092
    uv=np.stack([.5+points[:,1]/(2.2*band[-1]),fraction],1)
    film=Soup((points+normal*.002)[tri],normal[tri],uv[tri])
    film=fix(film.split(lambda p,u: u[:,1]-1)[0])
    def chart(p,n,u):
        t=np.clip(u,0,1)
        return np.stack([(1080+900*t[:,0])/4096,1-(26+110*t[:,1])/4096],1)
    add('sunstrip',film,'paint',chart)
    add('sunstrip_in',film.offset(-.0012).flip(),'black_plastic')

def signboard():
    """The plate faces can have different aspect ratios and rake. The old
    stamping is retained. The lettering and four mounting screws are new."""
    o=bpy.data.objects['plates']
    me=o.data
    xyz=shape(o)
    idx=np.empty(len(me.loops),'i')
    me.loops.foreach_get('vertex_index',idx)
    uv=np.empty((len(idx),2),'f')
    pins=[]
    for sign in (-1,1):
        chosen=xyz[idx,0]*sign>0
        if not chosen.any():continue
        pos=xyz[idx[chosen]]
        mn,mx=pos.min(0),pos.max(0)
        if mx[2]-mn[2]<.01:continue
        u=.5+sign*(pos[:,1]-.5*(mx[1]+mn[1]))/(mx[1]-mn[1])
        v=(mx[2]-pos[:,2])/(mx[2]-mn[2])
        uv[chosen]=np.stack([(80+432*u)/4096,1-(80+180*v)/4096],1)
        zoffset=min(.012,(mx[2]-mn[2])*.19)
        for y in (mn[1]+.014,mx[1]-.014):
            for z in (mn[2]+zoffset,mx[2]-zoffset):
                x=pos[np.argmin((pos[:,1]-y)**2+(pos[:,2]-z)**2),0]
                pins.append(bolt(.0037,.003,True).rot('y',sign*90).move(x-.0009*sign,y,z))
    me.uv_layers.active.data.foreach_set('uv',uv.ravel())
    add('plate_fasteners',batch(pins),'chrome')

class Coachwork:
    def __init__(self,n,k,b,s):
        self.n,self.k,self.b,self.s=n,k,b,s
        self.hatch=n == 82
        self.rebate=n in (70,71,75,76)
        self.w=s['width']/2
        self.wb=s['wheelbase']/2
        # The older two-doors have separate bonnet and bumper meshes.
        points,faces=[],[]
        offset=0
        shells=['body','bonnet','blisters','bumpers','hatches']
        if n==73:
            shells.append('lip')
        if n==82:
            shells.append('mesh_low')
        if n==74:
            shells.append('airbox')
        for key in shells:
            o=bpy.data.objects.get(key)
            if o is None:continue
            p=shape(o)
            points.append(p)
            faces.append(triangles(o)+offset)
            offset+=len(p)
        pts=np.concatenate(points)
        self.front,self.rear=pts[:,0].max(),pts[:,0].min()
        self.body=BVHTree.FromPolygons(pts.tolist(),np.concatenate(faces).tolist(),all_triangles=True)

    def above(self,x,y):
        return self.body.ray_cast((x,y,2.1),(0,0,-1))[0]

    def side(self,x,z,default):
        hit=self.body.ray_cast((x,2,z),(0,-1,0))[0]
        return hit[1] if hit and hit[1]>.58 else default

    def outline(self,sign,ys,z):
        """A low bumper line, continuing smoothly across a grille or diffuser cutout."""
        x0=self.front if sign>0 else -self.rear
        x=[]
        for y in ys:
            hit=self.body.ray_cast((4*sign,y,z),(-sign,0,0))[0]
            default=x0-.29*(y/self.w)**5
            v=hit[0]*sign if hit and abs(hit[0]*sign-default)<.13 else default
            x.append(v)
        x=np.maximum.accumulate(x[::-1])[::-1]
        return sign*np.convolve(np.pad(x,2,mode='edge'),[.10,.21,.38,.21,.10],'valid')

    def badge(self,metal):
        # Bonnet crest riveted through a dark enamel disk with a machined lip.
        for retreat in (.21,.28,.36,.17,.46):
            hit,n,_,_=self.body.ray_cast((self.front-retreat,0,2.0),(0,0,-1))
            if hit and hit[2]>.5 and n[2]>.5: break
        else:return
        tilt=np.degrees(np.arctan2(n[0],n[2]))
        def stamp(q):return q.rot('z',90).rot('y',tilt).move(*hit)
        rim=lathe([(.046,.005),(.048,.006),(.050,.005),(.051,.002),(.048,-.008)],48,'z')
        insert=lathe([(0,.004),(.048,.004),(.048,-.008)],48,'z')
        add('nose_mark',stamp(cat(rim,metal.scale(.77).move(z=.0044))),'chrome')
        add('nose_enamel',stamp(insert),'black_gloss')

    def diffuser(self):
        w=self.w
        # Curved transverse flange, following the lower bumper in plan. The
        # inner throat is low and narrow, leaving the silencers clear above it.
        Y=np.linspace(0,w*.80,27)
        end=self.outline(-1,Y,.31)+.009
        end=np.maximum(end,self.rear+.002)+.063*(Y/(w*.80))**4
        # On the bluff-backed shells carry the valance up under the rear
        # crash bar. The exhaust passes through the recessed centre panel.
        if self.n in (73,74,78,79,80,81):
            apron=[]
            for y,x in zip(Y,end):
                t = (y/(w*.80))**2
                apron.append([(x+.138,y,.192),(x+.059,y,.188),
                              (x+.033,y,.207+.022*t),(x+.020,y,.254+.015*t),
                              (x+.024,y,.323),(x+.031,y,.385),
                              (x+.155,y,.390),(x+.138,y,.192)])
            panel = fix(grid(apron))
            # Close off the ends under the tall saloon bumper.
            if self.n==78:
                cap = extrude(np.array(apron[-1])[:-1,[0,2]],Y[-1]-.015,Y[-1],.001)
                panel = cat(panel,cap)
            add('bumper_return',panel.both(),'black_plastic')
        floor=[]
        for y,x in zip(Y,end):
            rise=.014*(y/w)**2
            floor.append([(x+.355,y,.125),(x+.192,y,.136),(x+.066,y,.174+rise),
                          (x,y,.185+rise),(x+.005,y,.206+rise),(x+.102,y,.218+rise),
                          (x+.18,y,.24),(x+.355,y,.212),(x+.355,y,.125)])
        add('valance',fix(grid(floor)).both(),'carbon')
        face=[(x+.003,y,.193+.014*(y/w)**2) for x,y in zip(end,Y)]
        add('diffuser_edge',tube(face,.0036,7).both(),'paint')
        fins=[]
        for i in (4,12,21,26):
            d=end[i]-.023
            pts=[(d,.115),(d+.077,.104),(d+.286,.11),(d+.321,.137),(d+.07,.196),(d,.182)]
            fins.append(extrude(pts,Y[i]-.004,Y[i]+.004,.0017))
        add('diffuser',batch(fins).both(),'black_gloss')
        add('diffuser_bolts',batch(bolt(.004,.003).rot('y',-90).move(*face[i]) for i in (3,10,16,24)).both(),'steel')

    def exhaust(self):
        # Hand-rolled stainless finishers, dark internal baffles and a fine weld.
        outer=[]
        inside=[]
        weld=[]
        for j,(y,z,x) in enumerate(self.s['tailpipes']):
            nearest=min([abs(y-u) for i,(u,_,_) in enumerate(self.s['tailpipes']) if i!=j]+[.134])
            R=.072 if self.n==88 else min(.060,.46*nearest)
            tip=self.rear+.002 if self.n==86 else min(self.rear-.025,x-.020)
            self.s['tailpipes'][j][2]=round(float(tip),5)
            outer.append(lathe([(R-.009,tip+.126),(R-.002,tip+.097),(R,tip+.035),
                      (R,tip+.002),(R-.002,tip),(R-.006,tip),(R-.008,tip+.004),
                      (R-.009,tip+.025)],36,'x').move(y=y,z=z))
            inside.append(lathe([(R-.008,tip+.004),(R-.009,tip+.034),(.003,tip+.052)],36,'x',inward=True).move(y=y,z=z))
            weld.append(lathe([(R-.001,tip+.019),(R+.0005,tip+.020),(R+.0005,tip+.023),(R-.001,tip+.024)],36,'x').move(y=y,z=z))
        add('tip_rolled',cat(*outer),'chrome')
        add('tip_baffle',cat(*inside),'black_gloss')
        add('tip_weld',cat(*weld),'steel')

    def wing(self):
        k=self.k
        hatch=self.hatch
        gt=k.aero=='gt'
        width=k.span
        feet=.462 if gt else min(.608,width-.138)
        # The Pique's upper corners taper sharply into the C-pillars.
        # Move the feet inboard and forward onto the solid roof header.
        start=self.rear+(.292 if hatch else .196)
        if self.n == 82:
            feet,start=.395,self.rear+.28
        elif self.n in (83,84):
            feet,start=.557,self.rear+.247
        elif self.n==74:
            # Hachi has an open slatted engine deck. Put the GT pylons on
            # the twin air-box buttresses flanking it, clear of the louvers.
            feet,start=.629,self.rear+.368
        # Each pair of shoes goes through solid bodywork, including the raised
        # top of a hatchback. Avoid putting the uprights through the backlight.
        for x in np.arange(start,start+.49,.025):
            v=self.above(x,feet)
            if v and v[2]>(self.s['height']-.135 if hatch else .73):
                break
        else:
            raise ValueError(f'car{self.n} has no solid bodywork under the wing feet')
        base=float(v[2])
        chord=k.chord
        height=base+min(k.height,.14 if hatch and not gt else .278)
        front=x+(.080 if not hatch else -.040)
        angle=-8 if gt else -6
        def foil(y):
            t=(y/width)**2
            return front-.031*t,height+.012*t,chord*(1-.088*t),angle-2*t
        add('aerofoil',plane(np.linspace(-width,width,19),foil,.117,.041,20),
                 'carbon' if gt or k.aero=='whale' else 'paint')
        # A curved Gurney follows the complete trailing edge.
        def edge(y):
            x0,z0,c,g=foil(y)
            return x0-c*cos(g*pi/180)+.006,y,z0-c*sin(g*pi/180)+.0035
        add('gurney',tube([edge(y) for y in np.linspace(-width,width,37)],.0053,8),'black_gloss')
        if gt:
            u,h,c,g=foil(width)
            a=u-c
            cheek=[(a-.030,h+.078),(a-.036,h-.019),(a-.010,h-.047),
                   (u-.031,h-.056),(u+.024,h-.024),(u+.018,h+.021),
                   (u-.057,h+.054),(a+.069,h+.093)]
            plate=extrude(cheek,width-.005,width+.005,.0025)
            # Apply the vinyl to the outside only, leaving the edge and
            # inward face unpainted at the blade joint.
            outside=plate.N[...,1].mean(1)>.99
            def part(mask):
                return Soup(plate.P[mask],plate.N[mask],plate.U[mask]).both()
            add('endplates',part(outside),'paint')
            add('endplate_inner',part(~outside),'carbon')
            adjust=[(a+.011,h+.035),(u-.014,h-.001)]
            add('adjust_bolts',batch(bolt(.0053,.005).rot('x',-90).move(x1,width+.004,z1) for x1,z1 in adjust).both(),'steel')
        # Slot the GT supports for weight. Shorter blades on the hatches are
        # carried by close-spaced feet, leaving a clear rear window below them.
        lo=base-.035
        deck=base+.016
        xp,zp,cp,_=foil(feet)
        mid=xp-cp*.52
        rail=feet
        if gt:
            members=[[(x-.082,lo),(x-.036,lo),(mid-.016,zp+.009),(mid-.061,zp+.016)],
                     [(x+.043,lo),(x+.079,lo),(mid+.068,zp-.006),(mid+.034,zp-.003)],
                     [(x-.046,deck),(x-.024,deck),(mid+.051,zp-.014),(mid+.025,zp-.011)]]
            add('pylons',cat(*(extrude(q,rail-.010,rail+.010,.002) for q in members)).both(),'carbon')
        else:
            section=[(x-.095,lo),(x+.08,lo),(x+.062,deck),(mid+.086,zp-.004),
                     (mid-.073,zp+.015),(mid-.072,zp-.003),(x-.085,deck)]
            add('pylons',extrude(section,rail-.026,rail+.026,.005).both(),'paint')
        shoes=cat(box(x,rail,base-.009,.205,.089,.047,.009),
                  box(mid,rail,zp-.007,.154,.048,.024,.005))
        add('wing_shoes',shoes.both(),'black_gloss')
        pins=cat(*(bolt(.0047,.004).move(x+i,rail+j,base+.014) for i in (-.075,.074) for j in (-.030,.030)))
        crosspin=bolt(.0055,.004).rot('x',-90)
        add('wing_pins',cat(pins,crosspin.move(mid-.045,rail+.023,zp-.004),crosspin.move(mid+.05,rail+.023,zp-.011)).both(),'steel')
        return float(height+(.106 if gt else chord*.15+.017))
