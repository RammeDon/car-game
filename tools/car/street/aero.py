"""Form the aero against the finished body. Surface queries, in car axes,
let the lip, stays and sill plates follow the individual coachwork."""
from math import sin, cos, pi
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from carlib import add, box, cat, extrude, fix, grid, lathe, smooth, Soup, tube
from kit import plane, bolt
from mechanics import batch

def panel(points, z, thickness, bevel=.002):
    return extrude(points,-z-thickness,-z,bevel,'xy')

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
    fraction=(along-np.polyval(curve,points[:,1]**2))/.15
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
        self.hatch=n in (74,82,83,84)
        self.rebate=n in (70,71,75,76)
        self.w=s['width']/2
        self.wb=s['wheelbase']/2
        # The older two-doors have separate bonnet and bumper meshes.
        points,faces=[],[]
        offset=0
        shells=['body','bonnet','blisters','bumpers','hatches']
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

    def nose(self):
        n,k,w,a=self.n,self.k,self.w,self.wb
        # Run the bumper extension all the way round the corner, into the
        # lower arch. Taper the width of exposed carbon toward the wheel.
        wheel=a+.405
        shoulder=min(.964*w,max(.856*w,self.side(wheel+.051,.310,.91*w)+.013))
        y=np.linspace(0,shoulder*.876,24)
        bumper=self.outline(1,y,.291)
        reach=.054+self.b['splitter']*.096
        bend=np.linspace(.05,pi/2,12)
        x0=max(bumper[-1],wheel+.106)
        x=np.r_[np.maximum(bumper,x0),x0-(x0-wheel)*(1-np.cos(bend))]
        y=np.r_[y,y[-1]+(shoulder-y[-1])*np.sin(bend)]
        angle=np.r_[np.linspace(0,.60,24),.6+.97*bend/(pi/2)]
        x+=.034*np.cos(angle)
        y+=.016*np.sin(angle)
        path=list(zip(x,y))
        # Fold the upstand back inside the bumper skin. Rounded shoulders
        # stay clear of both the front wheels and the carbon side fences.
        inside=list(zip(x-.118*np.cos(angle),y-.101*np.sin(angle)))
        add('airdam',panel(path+inside[::-1],.132,.131,.005).both(),'paint')
        x+=(reach-.034)*np.cos(angle)
        y+=.026*np.sin(angle)
        p=list(zip(x,y))+[(wheel,.66*w),(wheel,0)]
        add('blade',panel(p,.116,.017,.0027).both(),'carbon')
        add('lip',tube([(u-.003,v,.130) for u,v in zip(x,y)],.0037,8).both(),'paint')
        mould=[(u+.001,v+.001,.159) for u,v in path]
        add('bumper_seam',tube(mould,.0032,7).both(),'black_gloss')
        # Hardware goes through the exposed horizontal shelf.
        add('blade_pins',batch(bolt(.0042,.0038).move(x[i]-.024,y[i],.132) for i in range(2,26,3)).both(),'steel')
        # Shortened tie rods with spherical eyes and an adjusting barrel.
        i=12 if n%2 else 11
        A=np.array([x[i]-.024,y[i],.139])
        B=np.array([x[i]-.152,y[i]-.024,.358])
        tip=A+.42*(B-A)
        mount=cat(tube([A,B],.0053,10),tube([tip,A+.74*(B-A)],.009,8),
                  box(*A,.032,.030,.013,.004),box(*B,.042,.044,.024,.004))
        add('ties',mount.both(),'alu')
        add('adjusters',cat(tube([A+.33*(B-A),tip],.01,6),
                            tube([A+.74*(B-A),A+.81*(B-A)],.01,6)).both(),'black_gloss')
        # Raised, swept diverter at each end. Its heel folds into the side of
        # the bumper. The inner leg stops before the wheel aperture.
        shoulder=y[-1]
        end=extrude([(wheel,.122),(wheel+.118,.123),(wheel+.101,.160),
                     (wheel+.048,.202),(wheel,.218)],shoulder-.034,shoulder-.022,.002)
        add('splitter_ends',end.both(),'carbon')
        if k.aero in ('gt','whale','pedestal') or k.mark=='MIZUCHI':
            X=max(wheel+.02,self.front-.393)
            Z=.309
            off=self.side(X+.015,Z,w*.904)
            Y=min(w*.994,off+.060)
            nose=max(X+.12,self.front-.069)
            leaf=panel([(X,off-.075),(X,Y-.026),(X+.057,Y),(nose,off*.925),
                        (nose+.022,off*.81),(X+.069,off*.78)],Z,.011,.0016)
            pts=leaf.P.copy()
            pts[...,2]+=.048*smooth(nose,X,pts[...,0])
            add('diveplanes',Soup(pts,leaf.N,leaf.U).both(),'carbon')
        return reach

    def rockers(self):
        # A folded metal sill with a carbon edge blade, rebated stripe, vertical
        # fence and a full row of countersunk screws. Set the offset using the
        # actual doors rather than the widest part of either wheel arch.
        w=self.w
        a=self.wb-(.414 if self.rebate else .391)
        y=max(self.side(0,.31,w-.086),self.side(.40,.27,w-.086))
        y=min(w-.011,max(w-.112,y+.013))
        b=a-.008 if self.rebate else a
        skirt=[(-b,.14),(b,.14),(b,.255),(b-.11,.231),(-b+.21,.235),(-b,.309)]
        add('skirt',extrude(skirt,y-.18,y,.008).both(),'paint')
        add('floor_edge',extrude([(-a,.122),(a,.122),(a,.146),(-a+.21,.146),(-a,.183)],y-.11,max(y+.017,w*.967),.003).both(),'carbon')
        add('sill_insert',extrude([(-a+.062,.161),(a-.082,.160),(a-.017,.198),(-a+.104,.193)],y-.002,y+.006,.003).both(),'black_gloss')
        add('kick',extrude([(-a-.003,.131),(-a+.181,.14),(-a+.157,.17),(-a-.003,.264)],y-.033,y+.019,.003).both(),'carbon')
        fastener=bolt(.0036,.0032).rot('x',-90)
        add('sill_fasteners',batch(fastener.move(x,y+.005,.179) for x in np.linspace(-a+.166,a-.091,8)).both(),'steel')

    def diffuser(self):
        w=self.w
        # Curved transverse flange, following the lower bumper in plan. The
        # inner throat is low and narrow, leaving the silencers clear above it.
        Y=np.linspace(0,w*.80,27)
        end=self.outline(-1,Y,.31)+.009
        end=np.maximum(end,self.rear+.002)+.063*(Y/(w*.80))**4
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
        if self.n==82:
            feet,start=.42,self.rear+.45
        elif self.n==74:
            # Hachi has an open slatted engine deck. Put the GT pylons on
            # the twin air-box buttresses flanking it, clear of the louvers.
            feet,start=.629,self.rear+.345
        # Each pair of shoes goes through solid bodywork, including the raised
        # top of a hatchback. Avoid putting the uprights through the backlight.
        for x in np.arange(start,start+.49,.025):
            v=self.above(x,feet)
            if v and v[2]>(self.s['height']-.154 if hatch else .73):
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
