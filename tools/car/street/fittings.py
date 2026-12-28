"""Tools for cutting and dressing a panel. All outlines, dimensions and
placements come from the individual car drawings. Depth is positive out.
"""
import json
from pathlib import Path
import numpy as np
from shapely import contains_xy, get_parts
from shapely.geometry import Polygon
from fontTools.pens.basePen import BasePen
from fontTools.svgLib.path import parse_path
from mesh import unit, circle, rect, loop, xyz, steps, rounded
from splines import triangulate, spline
from styles import KITS

root = Path(__file__).resolve().parents[3]
models = json.loads((root/'src/game/streetart.json').read_text(encoding='utf8'))
brands = {**models,**json.loads((root/'src/game/brandart.json').read_text(encoding='utf8'))}


def inset(q,width):
    """Offset a closed path in its drawing plane, in millimetres."""
    tangents = unit(np.roll(q,-1,axis=0)-q)
    a = unit(tangents+np.roll(tangents,1,axis=0))
    sign = np.sign(np.sum(q[:,0]*np.roll(q[:,1],-1)-q[:,1]*np.roll(q[:,0],-1)))
    projected = q+np.c_[-a[:,1],a[:,0]]*width*sign
    # At a sharp leading corner several samples can meet inside the seal.
    # Clamp them to the offset contour rather than folding the glass back.
    if not Polygon(projected).is_valid:
        import shapely
        edge = Polygon(q).buffer(-width).exterior
        distances = shapely.line_locate_point(edge,shapely.points(q))
        projected = shapely.get_coordinates(shapely.line_interpolate_point(edge,distances))
    return projected


def planar(view,ring,depth,mat,mirror=True,pitch=31,**kw):
    """Make a flush or countersunk panel with matching perimeter vertices."""
    poly = Polygon(ring)
    if not poly.is_valid:
        raise ValueError(f'Bad outline on {mat} at {ring.mean(0)}')
    x,y,a,b = poly.bounds
    u,v = np.meshgrid(np.arange(x+pitch*.5,a,pitch),np.arange(y+pitch*.5,b,pitch))
    interior = contains_xy(poly.buffer(-2),u,v)
    pts,fs = triangulate(np.c_[u[interior],v[interior]],[ring],True)
    p,n = view.surface(pts)
    p += n*np.asarray(depth(pts) if callable(depth) else depth)[...,None]
    aa,bb,cc = np.moveaxis(p[fs],1,0)
    flip = np.sum(np.cross(bb-aa,cc-aa)*n[fs[:,0]])<0
    view.m.mesh(p,-n if flip else n,fs,mat,mirror=mirror,flip=flip,**kw)
    return p


def sweep_ring(view,rings,mat,mirror=True,**kw):
    path = np.stack([np.vstack([q,q[0]]) for q,d in rings],1)
    depths = np.array([d for q,d in rings])
    p,n = view.surface(path)
    p += n*depths[None,:,None]
    # Keep the outer arc circular under specular light.
    a,b = np.gradient(p,axis=(0,1))
    a[-1] = a[0] = (p[1]-p[-2])*.5
    normal = unit(np.cross(a,b))
    view.m.grid(p,mat,mirror=mirror,normal=normal,**kw)
    return p


def bead(view,q,profile,mat,mirror=True,**kw):
    return sweep_ring(view,[(inset(q,w),d) for w,d in profile],mat,mirror,**kw)


def bezel(view,q,depth,mirror=True,radius=6,material='paint',inside='lamp_black'):
    view.cut(q)
    r = radius
    bead(view,q,[(0,0),(.46*r,-.09*r),(.83*r,-.42*r),(r,-r),(r+2,-depth)],
         material,mirror,shade=[237,246,229,169,74])
    if inside:
        planar(view,inset(q,r+1),-depth+.2,inside,mirror,shade=97)


def optic(view,x,y,w,h,depth=7,power=1,light='emit_head',mirror=True,sides=32):
    """Reflector, return flange, luminous centre and bezel inside a light."""
    a = steps(sides)[:-1]*np.pi*2
    unit_rim = np.c_[np.cos(a),np.sin(a)]
    rim = np.sign(unit_rim)*abs(unit_rim)**power*[w,h]
    def sweep(profile,mat,**kw):
        sweep_ring(view,[(rim*k+[x,y],-depth+z) for k,z in profile],mat,mirror,**kw)
    sweep([(1,-13),(1,-1),(.98,1),(.95,1),(.92,-2),(.89,-9),(.84,-14),
           (.76,-18),(.55,-22),(.26,-24),(.01,-25)],'chrome',
          shade=[68,155,241,245,171,126,180,185,217,180,135])
    if light=='emit_head':
        sweep([(.79,-16),(.72,-8),(.65,-6),(.6,-7),(.50,-14)],'steel')
        sweep([(.58,-10),(.45,-6),(.29,-3),(.04,-1)],light)
        sweep([(.56,-9),(.50,-4),(.31,-1),(.01,1)],'lens')
    elif light=='emit_brake':
        sweep([(.89,-10),(.86,-4),(.70,-3),(.66,-9)],'emit_tail')
        sweep([(.66,-10),(.58,-5),(.30,-4),(.001,-4)],light)
    else:
        sweep([(.81,-12),(.72,-6),(.39,-4),(.01,-3)],light)


def seam(view,points,r=2.2,bend=20,offset=.9,mirror=True,closed=False):
    a = loop(points,bend,13) if closed else rounded(points,bend,13)
    view.patch.gap(view.locate(a),r,offset,mirror,closed)


def slats(view,x0,x1,heights,depth,r,material='black_gloss',mirror=True,vertical=False):
    a = np.linspace(x0,x1,max(4,round(abs(x1-x0)/32)))
    for y in heights:
        coords = np.c_[a*0+y,a] if vertical else np.c_[a,a*0+y]
        view.m.tube(view(coords,depth),r,material,sides=5,mirror=mirror,ghost=False)


def register(view,x,y,w,h,depth=-18):
    """A plate pressed to the shape of the mounting face, with rolled edges."""
    p = rect(x,y,w+12,h+12,9)
    bead(view,p,[(0,depth-10),(1,depth+1),(3,depth+3),(6,depth+3),(7,depth-1)],
         'black_plastic',False)
    u,v = np.meshgrid(np.linspace(-1,1,15),np.linspace(-1,1,5))
    q = np.stack([x+w*.5*u,y+h*.5*v],axis=-1)
    pos = view(q,depth)
    uv = np.stack([296+216*getattr(view,'reverse',-1)*u,170-90*v],axis=-1)
    view.m.grid(pos,uv=uv,shade=199,flip=getattr(view,'reverse',-1)==1)


class Badge(BasePen):
    """The game's fictional insignia, die-cut from an SVG outline."""
    def __init__(self,path):
        super().__init__(None)
        self.shape = Polygon()
        parse_path(path,self)

    def _moveTo(self,p):
        self.points = [p]

    def _lineTo(self,p):
        self.points.append(p)

    def _curveToOne(self,a,b,c):
        p = np.array([self.points[-1],a,b,c])
        t = steps(5)[1:]
        self.points.extend(np.stack([(1-t)**3,3*t*(1-t)**2,3*t*t*(1-t),t**3],1)@p)

    def _closePath(self):
        if len(self.points)>2:
            self.shape = self.shape.symmetric_difference(Polygon(self.points).buffer(0))

    def apply(self,view,centre,w,h,depth,mat):
        shape = self.shape.simplify(.45)
        rings = [np.asarray(r.coords)[:-1] for part in get_parts(shape)
                 for r in (part.exterior,*part.interiors)]
        pts,faces = triangulate(np.empty((0,2)),rings,True)
        tri = pts[faces]
        tri = tri[contains_xy(shape,*tri.mean(1).T)]
        coords = tri.reshape(-1,2)
        # Stroke outlines and the counters inside letters must both survive.
        a,b,c = np.moveaxis(tri,1,0)
        area = .5*abs(np.cross(b-a,c-a)).sum()
        if abs(area-shape.area)>shape.area*.0001:
            raise ValueError(f'Lettering lost detail ({area} vs {shape.area})')
        mid = (coords.max(0)+coords.min(0))/2
        q = (coords-mid)/np.ptp(coords,axis=0)*[view.reverse*w,-h]+centre
        pos,n = view.surface(q)
        faces = np.arange(len(pos)).reshape(-1,3)
        view.m.mesh(pos+n*depth,n,faces[:,::-1],mat,shade=239,ghost=False)
        view.m.mesh(pos+n*(depth-1.6)+[.8,-1.7,0],n,faces[:,::-1],
                    'black_plastic',shade=112,ghost=False)


def mark(view,part,x,y,w,h,depth=5,material='chrome'):
    n = view.m.car.n
    key = KITS[n].mark.lower()
    path = {'crest':brands[key]['emblem'],'brand':brands[key]['word']['d'],
            'model':models[key]['cars']['car'+str(n)]['d']}[part]
    Badge(path).apply(view,(x,y),w,h,depth,material)


def tip(car,x,y,z,r,ratio=1,slash=.14):
    """Centre of the rolled rim is also the origin of the exhaust effects."""
    m = car.mesh
    t = steps(36)*2*np.pi
    def ring(w,d):
        v = np.sin(t)*r*w
        return xyz(x+np.cos(t)*r*ratio*w,y+v,z+d-v*slash)
    def turn(profile,mat,shade):
        m.grid(np.stack([ring(a,b) for a,b in profile],1),mat,shade=shade)
    turn([(.87,222),(.93,120),(1,48),(1,4),(.97,0),(.87,0),(.82,4),(.82,42)],
         'pipe',[49,85,147,211,242,208,137,62])
    turn([(1.01,8),(1.02,3),(.99,-2),(.90,-2),(.85,1)],'chrome',[138,208,244,232,185])
    turn([(.84,26),(.76,44),(.001,47)],'black_plastic',28)
    car.s['tailpipes'].append([x/1000,y/1000,z/1000])


def lights(car,view,x,y,d=-9):
    p = view(np.array([[x,y],[-x,y]]),d)
    car.s['headlamps'] = (p*.001).round(5).tolist()


def lattice(view,profile,depth,step=22,r=1.6,mirror=True,angle=.66,mat='steel'):
    """Woven metal screen clipped to an arbitrary intake."""
    from shapely.geometry import LineString
    polygon = Polygon(profile)
    u,v = profile.T
    for slope in (angle,-angle):
        y = v-u*slope
        for c in np.arange(y.min()+step*.5,y.max(),step):
            line = LineString([(x,x*slope+c) for x in [u.min()-1,u.max()+1]])
            for piece in get_parts(polygon.intersection(line)):
                if piece.length<3:
                    continue
                a,b = np.array(piece.coords)[[0,-1]]
                p = np.linspace(a,b,max(2,int(piece.length/31)))
                view.m.tube(view(p,depth),r,mat,sides=4,mirror=mirror,ghost=False,shade=146)


def cast_mirror(view,base,centre,rim,sections,case='paint',arm='black_plastic',yaw=.25):
    """Loft a mirror shell on a hand drawn rim and longitudinal sections.
    Centre is a world-space point. Base is the footprint in side elevation.
    """
    rim = np.vstack([rim,rim[0]])
    m = view.m
    def shape(k,z):
        x,y = (rim*k).T
        return xyz(x,y,z+yaw*x)+centre
    # Close the painted end completely, even for flat-front mirror shells.
    cap = shape(.0001,sections[0][1]+.5)
    p = np.stack([cap]+[shape(k,z) for k,z in sections],1)
    # A clockwise outline grows outwards from the front cap. Reverse
    # the sweep for counterclockwise drawings so AO sees the outside.
    flip = np.sum(rim[:-1,0]*rim[1:,1]-rim[1:,0]*rim[:-1,1])>0
    m.grid(p,case,mirror=True,flip=flip)
    z = sections[-1][1]
    m.grid(np.stack([p[:,-1],shape(.88,z-4),shape(.83,z-4),shape(.8,z+8)],1),
           'black_plastic',mirror=True,flip=flip)
    m.grid(np.stack([shape(.83,z),shape(.6,z-3),shape(.02,z-5)],1),'mirror',mirror=True,flip=flip)
    a = view(base)
    mount = np.array(centre)-[np.ptp(rim[:,0])*.20,12,-11]
    theta = 2*np.pi*steps(22)
    axis = xyz(0,np.sin(theta),np.cos(theta))
    rows = []
    for t,h,b in [(0,44,74),(.20,36,64),(.58,21,35),(1,29,39)]:
        rows.append((a-[12,0,0])*(1-t)+mount*t+axis*[1,h,b])
    m.grid(np.stack(rows,0),arm,mirror=True,cap=True)
    m.oval(a-[42,16,30],[38,54,76],'lining',mirror=True,inside=True,shade=53)


def wing_section(m,span,profile,height,station,scale=1,mat='paint',n=50):
    """A spanwise loft of a drawn airfoil. Functions take signed semispan fraction."""
    t = np.linspace(-1,1,n+1)[:,None]
    z,y = np.vstack([profile,profile[0]]).T
    k = scale(t) if callable(scale) else scale
    p = xyz(t*span,height(t)+k*y,station(t)+k*z)
    m.grid(p,mat,cap=True)
    return p


def upright(m,profile,ribs,mat='paint',mirror=True):
    """Shape of a wing pedestal specified by a side outline (z,y) and
    (width station, profile scale, height shift, length shift) ribs.
    """
    ring = np.vstack([profile,profile[0]])
    center = (ring.max(0)+ring.min(0))/2
    rows = []
    for x,k,h,l in ribs:
        z,y = (center+(ring-center)*k).T
        rows.append(xyz(x,y+h,z+l))
    p = np.stack(rows)
    m.grid(p,mat,mirror=mirror)
    # A triangulated cap also handles a concave or swept pedestal.
    for i,flip in [(0,False),(-1,True)]:
        pts,faces = triangulate(np.empty((0,2)),[p[i,:-1,2:0:-1]],True)
        x = p[i,0,0]
        m.mesh(xyz(x,pts[:,1],pts[:,0]),xyz(pts[:,0]*0-1,0,0),faces,mat,flip=flip,mirror=mirror)


class Plane:
    """An independent local frame for a lamp or instrument inside a recess."""
    def __init__(self,m,base,right,up):
        self.m = m
        self.base = np.array(base,float)
        self.right = unit(np.array(right,float))
        self.normal = unit(np.cross(self.right,up))
        self.up = np.cross(self.normal,self.right)

    def surface(self,q):
        p = self.base+q[...,0,None]*self.right+q[...,1,None]*self.up
        return p,np.broadcast_to(self.normal,p.shape)

    def __call__(self,q,out=0):
        p,n = self.surface(q)
        return p+n*out


class Hinge:
    """A pair of light units on one moving cross shaft. Author the lids
    closed against the real bonnet. The game expects their *raised* pose.
    """
    def __init__(self,car,centre,angle):
        self.car = car
        self.at = np.array(centre,float)
        self.start = len(car.extra)
        c,s = np.cos(angle),np.sin(angle)
        self.lift = np.array([[1,0,0],[0,c,-s],[0,s,c]])
        car.s['popups'] = dict(at=(self.at*.001).round(6).tolist(),close=angle)

    def opened(self,p):
        return (p-self.at)@self.lift+self.at

    def raise_lids(self):
        for p,n,_ in self.car.extra[self.start:]:
            p[:] = self.opened(p*1000)*.001
            n[:] = n@self.lift

    def attach(self,lamp):
        car = self.car
        for _,_,raw in car.extra[self.start:]:
            raw[:,18] = car.bone['popups']
        car.s['headlamps'] = [(lamp*[i*.001,.001,.001]).round(6).tolist() for i in [1,-1]]


def cockpit_badges(car,wheel=None,dash=None):
    """Replace emblems on mechanical donor parts with the actual marque.
    The wheel uses local steering coordinates. Dashboard measurements use
    the fitted cockpit coordinates. Both sets of dimensions are millimetres.
    """
    x,y,z = car.p.T*1000
    material,bone = car.raw[:,17],car.raw[:,18]
    remove = np.zeros(len(x),bool)
    def badge(part,origin,w,h,mount,metal):
        # The driver is looking along +Z. Lettering runs toward the right.
        face = Plane(car.mesh,origin,[-1,0,0],[0,1,0])
        face.reverse = 1
        start = len(car.extra)
        mark(face,part,0,0,w,h,2.2,metal)
        for _,_,raw in car.extra[start:]:
            raw[:,18] = car.bone[mount]
            raw[:,19] = car.flag['inside']
    if wheel is not None:
        old,centre,size = wheel
        remove |= ((bone==car.bone['steer'])&(material==car.material[old])&
                   (np.hypot(x,y)<size*.74)&(abs(z-centre)<5))
        badge('crest',[0,0,centre],size,size*.86,'steer',old)
    if dash is not None:
        old,origin,w,h = dash
        x0,y0,z0 = origin
        select = ((bone==0)&(material==car.material[old])&(abs(x-x0)<w*.6)&
                  (abs(y-y0)<h*.8)&(abs(z-z0)<4))
        remove |= select
        badge('brand',origin,w*.86,h*.76,'body',old)
    car.lists = [fs[~remove[fs].any(1)] for fs in car.lists]


def mount_switches(car,height=21):
    # The donor's four switch caps straddled the open spokes. Mount
    # them closer to the thumbs on two small, angled carbon plates.
    x,y,z = car.p.T
    buttons = (car.raw[:,18]==car.bone['steer'])&(car.raw[:,17]==car.material['red'])
    x[buttons] += np.sign(x[buttons])*np.where(y[buttons]>0,.026,.030)
    y[buttons] += np.where(y[buttons]>0,.004,.034)+(height-21)*.001
    z[buttons] -= .009
    m = car.mesh
    start = len(car.extra)
    m.box([88,height,22.5],[28,54,10],'carbon',mirror=True,bone='steer',inside=True)
    for h in (height-13,height+13):
        ring = circle(88,h,9,9,18)
        m.tube(xyz(ring[:,0],ring[:,1],17),1.1,'steel',closed=True,
               mirror=True,bone='steer',inside=True)
    # Tilt both the plate and the switches to match the dished spokes.
    def tilt(p,n):
        scale = np.sign(p[:,0])
        x = p[:,0]-.088*scale
        z = p[:,2]-.0225
        a = np.arctan(.50)
        c,s = np.cos(a),np.sin(a)*scale
        p[:,0] = c*x+s*z+.088*scale
        p[:,2] = c*z-s*x+.0225
        n[:,0],n[:,2] = c*n[:,0]+s*n[:,2],c*n[:,2]-s*n[:,0]
    p,n = car.p[buttons],car.norm[buttons]
    tilt(p,n)
    car.p[buttons],car.norm[buttons] = p,n
    for p,n,_ in car.extra[start:]:
        tilt(p,n)
