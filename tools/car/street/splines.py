"""Bicubic patch trimming, in the same coordinate system as the game.

Each designer supplies a net of actual 3D control points, from centre front
to centre rear. The first index walks along a rail. The second runs across
the rails. Neither the number nor the shape of the rails is prescribed.
"""
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree, Delaunay
from scipy.interpolate import CubicSpline
from shapely import contains_xy
from shapely.geometry import Polygon, box
from mesh import unit, xyz, steps


def spline(p, n=60, end='natural'):
    p = np.array(p,float)
    lengths = np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=-1))]
    return CubicSpline(lengths,p,bc_type=end)(steps(n)*lengths[-1])


def rails(drawing, index):
    """Interpolate independently drawn cross sections along a set of rails."""
    keys, values = zip(*drawing)
    v = np.array(values,float)
    i = np.clip(np.searchsorted(keys,index),1,len(keys)-1)
    t = ((index-np.array(keys)[i-1])/(np.array(keys)[i]-np.array(keys)[i-1])).clip(0,1)
    return v[i-1]+(v[i]-v[i-1])*t[:,None,None]


def sweep(plan, drawing):
    """Sweep (height, inset) profiles around a plan drawn as (length, width)."""
    z,x = np.asarray(plan,float).T
    dz,dx = np.gradient(z),np.gradient(x)
    dz[0] = dz[-1] = 0
    nx,nz = unit(np.c_[-dz,dx]).T
    y,d = np.moveaxis(rails(drawing,np.arange(len(z))),2,0)
    return xyz(x[:,None]-nx[:,None]*d,y,z[:,None]-nz[:,None]*d)


def rail(rows):
    # The drawings are laid out in plan order (fore, left, up).
    return np.array(rows,float)[:,[1,2,0]]


def unroll(a):
    return np.r_[0,np.cumsum(np.linalg.norm(np.diff(a,axis=0),axis=-1))]


def spacing(lengths,spacing):
    return np.r_[np.concatenate([i+steps(max(1,round(w/spacing)))[:-1]
                                 for i,w in enumerate(lengths)]),len(lengths)]


def triangulate(points,bounds,inside):
    """Clip the triangulation on sampled profiles. Splitting any missing
    constrained edges keeps tight corners and thin recesses watertight."""
    for attempt in range(8):
        pts = np.unique(np.vstack([points,*bounds]).round(6),axis=0)
        tri = Delaunay(pts)
        if not bounds:
            return pts,tri.simplices
        tree = cKDTree(pts)
        offset,indices = tri.vertex_neighbor_vertices
        retry = False
        for i,path in enumerate(bounds):
            ids = tree.query(path)[1]
            missing = np.fromiter((b not in indices[offset[a]:offset[a+1]] and a!=b
                                   for a,b in zip(ids,np.roll(ids,-1))),bool)
            if np.any(missing):
                j = np.flatnonzero(missing)
                bounds[i] = np.insert(path,j+1,(path[j]+path[(j+1)%len(ids)])/2,axis=0)
                retry = True
        if not retry:
            break
    faces = tri.simplices
    x,y = pts[faces].mean(1).T
    keep = np.zeros(len(faces),bool)
    for path in bounds:
        keep |= contains_xy(Polygon(path),x,y)
    return pts,faces[keep==inside]


def panel_uv(p,sign):
    return np.c_[2048-sign*p[:,2]*.7,(1000 if sign>0 else 2000)-p[:,1]*.57]


def deck_uv(p,sign):
    return np.c_[2048-p[:,2]*.7,2710-p[:,0]*.59]


def apron_uv(p,sign):
    return np.c_[np.where(p[:,2]>0,870+.74*p[:,0],2570-.74*p[:,0]),4050-p[:,1]*.49]


class Patch:
    def __init__(self,m,net,press=None,pitch=32):
        self.m = m
        self.last,self.high = np.array(net.shape[:2])-1
        self.press = press
        # Continue across both planes of symmetry, and tangent to the sill.
        reflect = [-1,1,1]
        a = np.concatenate([net[2:0:-1]*reflect,net,net[-2:-4:-1]*reflect])
        self.cage = np.moveaxis(np.concatenate([2*a[:,:1]-a[:,2:0:-1],a,
                                               a[:,-2:-4:-1]*reflect],axis=1),2,0)
        self.pitch = pitch
        self.du = np.maximum(6,np.linalg.norm(np.diff(net,axis=0),axis=-1).max(1))
        self.dv = np.maximum(6,np.linalg.norm(np.diff(net,axis=1),axis=-1).max(0))
        self.iu = np.arange(self.last+1)
        self.iv = np.arange(self.high+1)
        self.length = unroll(net[:,np.argmax(net[0,:,2])])
        self.um = np.r_[0,np.cumsum(self.du)]
        self.vm = np.r_[0,np.cumsum(self.dv)]
        self.grid = np.stack(np.meshgrid(spacing(self.du,22),spacing(self.dv,18)),axis=-1).reshape(-1,2)
        self.sample = self.at(self.grid)
        self.gaps = []
        self.cuts = []
        self.extra = []
        self.views = {}

    def at(self,uv):
        u,v = uv.reshape(-1,2).T
        p = np.array([map_coordinates(c,(u+2,v+2),order=3,prefilter=False)
                      for c in self.cage]).T
        if self.press:
            p = self.press(p,u,v)
        return p.reshape(*uv.shape[:-1],3)

    def tangents(self,uv):
        d,e = np.eye(2)*.0005
        a,b = (self.at(uv+t)-self.at(uv-t) for t in (d,e))
        return a*1000,b*1000

    def normal(self,uv):
        return unit(np.cross(*self.tangents(uv)))

    def metric(self,uv):
        return np.stack([np.interp(uv[...,0],self.iu,self.um),
                         np.interp(uv[...,1],self.iv,self.vm)],axis=-1)

    def punch(self,uv):
        poly = Polygon(uv)
        if not poly.is_valid:
            raise ValueError(f'Crossed cut at {self.at(uv[:1])}. Check the projection.')
        clipped = poly.intersection(box(0,0,self.last,self.high))
        if clipped.geom_type!='Polygon' or clipped.is_empty:
            raise ValueError('Opening outside the surface')
        ring = self.metric(np.array(clipped.exterior.coords)[:-1])
        self.cuts.append(ring)

    def trace(self,uv):
        self.extra.append(self.metric(np.clip(uv,[0,0],[self.last,self.high])))

    def view(self,key,projection,mask):
        if key not in self.views:
            self.views[key] = View(self,projection,mask)
        return self.views[key]

    def side(self):
        return self.view('side',lambda p,uv:p[:,[2,1]],self.sample[:,0]>435)

    def end(self,sign):
        def project(p,uv):
            d = np.interp(uv[:,0],self.iu,self.length)
            return np.c_[d if sign>0 else self.length[-1]-d,p[:,1]]
        view = self.view(sign,project,sign*self.sample[:,2]>1100)
        view.reverse = sign
        return view

    def above(self,sign,limit):
        view = self.view(('top',sign,limit),lambda p,uv:p[:,[0,2]],
                         (sign*self.sample[:,2]>limit)&(self.sample[:,1]>400))
        view.reverse = sign
        return view

    def gap(self,uv,r,offset=1.2,mirror=True,closed=False):
        self.gaps.append((uv,r,offset,mirror,closed))
        self.trace(uv)

    def hems(self,finish):
        # A rounded reflection on each side of the gap keeps a narrow shut
        # line readable when it projects to much less than a screen pixel.
        for uv,r,offset,mirror,closed in self.gaps:
            p,n = self.at(uv),self.normal(uv)
            if closed:
                tangent = np.roll(p,-1,axis=0)-np.roll(p,1,axis=0)
                p,n,tangent = (np.vstack([a,a[0]]) for a in (p,n,tangent))
            else:
                tangent = np.gradient(p,axis=0)
            side = unit(np.cross(n,tangent))
            p += n*max(1.4,offset)
            groups,rules = finish(self.at(uv),uv)
            options = rules[np.bincount(groups.astype(int)).argmax()]
            # Match the adjoining vinyl on both sides, including stripes.
            half = 3.28*r
            t = np.array([-1.,-.58,-.27,-.18,.18,.27,.58,1.])
            roll = np.array([0,.085,.38,.72,-.72,-.38,-.085,0])
            lip = np.array([.02,.36,.19,-.32,-.32,.19,.36,.02])
            q = p[:,None]+side[:,None]*half*t[:,None]+n[:,None]*lip[:,None]
            normal = unit(n[:,None]+side[:,None]*roll[:,None])
            self.m.grid(q,normal=normal,mirror=mirror,ghost=False,
                        shade=[226,151,64,14,14,64,151,226],**options)
            self.m.grid(q[:,3:5]+n[:,None]*.24,'rubber',normal=np.repeat(n[:,None],2,axis=1),
                        mirror=mirror,ghost=False,shade=85)

    def draw(self,finish):
        # Sample near real high-curvature lines explicitly. Add only a sparse
        # tessellation on flat runs. Re-evaluate the exact spline at every cut.
        grid = np.stack(np.meshgrid(spacing(self.du,self.pitch),spacing(self.dv,self.pitch)),axis=-1)
        base = np.vstack([self.metric(grid.reshape(-1,2)),*self.extra])
        keep = np.ones(len(base),bool)
        for path in self.cuts:
            keep &= ~contains_xy(Polygon(path).buffer(2.6),*base.T)
        points,faces = triangulate(base[keep],self.cuts,False)
        uv = np.c_[np.interp(points[:,0],self.um,self.iu),np.interp(points[:,1],self.vm,self.iv)]
        p = self.at(uv)
        n = self.normal(uv)
        groups,rules = finish(p[faces].mean(1),uv[faces].mean(1))
        for key,options in rules.items():
            fs = faces[groups==key]
            if not len(fs):
                continue
            idx,inv = np.unique(fs,return_inverse=True)
            self.m.mesh(p[idx],n[idx],inv.reshape(-1,3),mirror=True,**options)
        if hasattr(self,'lining'):
            # An upholstered inner shell. Contract towards the occupants so
            # even acute corner folds lie behind the paint and bright trim.
            selected = faces[uv[faces,1].mean(1)>self.lining]
            idx,inv = np.unique(selected,return_inverse=True)
            inside = p[idx]*[.977,.971,.989]+[0,12,0]
            # Inset rear screens have a return wall that faces the centre of
            # the car. Contracting that wall would expose the lining outside.
            inward = n[idx,0]<-.08
            inside[inward] = p[idx[inward]]-14*n[idx[inward]]
            self.m.mesh(inside,n[idx],inv.reshape(-1,3),'lining',shade=91,
                        mirror=True,inside=True,flip=True)
        self.hems(finish)
        self.vertices = p


class View:
    """A two-dimensional drawing plane projected onto a curved patch."""
    def __init__(self,patch,project,mask):
        self.patch,self.project = patch,project
        self.m = patch.m
        self.guess = patch.grid[mask]
        self.tree = cKDTree(project(patch.sample[mask],self.guess))
        self.reverse = False

    def locate(self,q):
        # Solve the two coordinates on the spline, starting at the closest
        # knot sample. The screen and bonnet are drawn across the centreline.
        shape = np.shape(q)
        a = np.array(q,float).reshape(-1,2)
        sign = np.where(a[:,0]<0,-1.,1.) if self.reverse else np.ones(len(a))
        a[:,0] *= sign
        uv = self.guess[self.tree.query(a)[1]].copy()
        p = self.patch
        for _ in range(6):
            def at(s):
                return self.project(p.at(s),s)
            point = at(uv)
            error = a-point
            if np.max(abs(error))<.0001:
                break
            dx,dy = np.eye(2)*.0001
            r,t = ((at(uv+d)-at(uv-d))*.5 for d in (dx,dy))
            det = r[:,0]*t[:,1]-r[:,1]*t[:,0]
            det = np.where(abs(det)<1e-12,1,det)
            delta = np.c_[error[:,0]*t[:,1]-error[:,1]*t[:,0],
                          r[:,0]*error[:,1]-r[:,1]*error[:,0]]*(.0001/det)[:,None]
            uv = np.clip(uv+np.clip(delta,-.72,.72),[0,0],[p.last,p.high])
        uv[:,0] = np.where(sign>0,uv[:,0],
                           -uv[:,0] if self.reverse==1 else p.last*2-uv[:,0])
        return uv.reshape(shape)

    def surface(self,q):
        uv = self.locate(q)
        if self.reverse:
            neg = np.asarray(q)[...,0]<0
            uv[...,0] = np.where(neg,-uv[...,0] if self.reverse==1 else
                                 self.patch.last*2-uv[...,0],uv[...,0])
        p = self.patch.at(uv)
        n = self.patch.normal(uv)
        if self.reverse:
            s = np.where(neg,-1.,1.)
            p[...,0] *= s
            n[...,0] *= s
        return p,n

    def __call__(self,q,out=0):
        p,n = self.surface(q)
        return p+n*np.asarray(out)[...,None]

    def cut(self,ring):
        self.patch.punch(self.locate(ring))

    def path(self,points,out=0):
        return self(points,out)


def joint(patch,points,r=2.2,offset=1.2):
    """Trace a continuous shut line over a corner where the drawing changes
    from one projection to another. Anchors are (view,x,y) or native (u,v)."""
    uv = np.array([point[0].locate(point[1:]) if len(point)==3 else point for point in points])
    lengths = np.linalg.norm(np.diff(patch.at(uv),axis=0),axis=1)
    t = np.r_[0,np.cumsum(lengths)]
    q = CubicSpline(t,uv,bc_type='natural')(np.linspace(0,t[-1],max(10,int(t[-1]/9))))
    patch.gap(q,r,offset)
