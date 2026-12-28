"""Geometry primitives for the street workshop. Author in millimetres."""
import numpy as np


def xyz(x,y,z):
    return np.stack(np.broadcast_arrays(x,y,z),axis=-1)


def fade(a,b,x):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def bell(t):
    return np.exp(-t*t)


def unit(v):
    return v / np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))


def steps(n):
    return np.linspace(0,1,n+1)


def loop(poly,radius=10,step=17):
    """Sample lines and quadratic fillets with the corner at the control point."""
    p = np.array(poly,float)
    e = np.roll(p,-1,axis=0)-p
    length = np.linalg.norm(e,axis=1)
    r = np.minimum(radius,np.minimum(length,np.roll(length,1))*.46)
    a = p-np.roll(unit(e),1,axis=0)*r[:,None]
    b = p+unit(e)*r[:,None]
    points = []
    for i,c in enumerate(p):
        t = steps(max(1,int(np.ceil(np.linalg.norm(a[i]-b[i-1])/step))))[:-1,None]
        points.append((1-t)*b[i-1]+t*a[i])
        t = steps(6 if r[i]>14 else 3)[:-1,None]
        points.append((1-t)**2*a[i]+2*t*(1-t)*c+t**2*b[i])
    return np.vstack(points)


def rect(x,y,w,h,r=12,step=17):
    return loop([(x-w/2,y-h/2),(x+w/2,y-h/2),(x+w/2,y+h/2),(x-w/2,y+h/2)],r,step)


def circle(x,y,w,h,n=44):
    t = steps(n)[:-1]*np.pi*2
    return np.c_[x+w*np.cos(t),y+h*np.sin(t)]


def rounded(points,r=10,step=16):
    """Fillets on an open path. The first and last points are fixed."""
    p = np.array(points,float)
    e = np.diff(p,axis=0)
    d = np.linalg.norm(e,axis=1)
    radius = np.broadcast_to(r,len(p))[1:-1]
    inset = np.minimum(radius,np.minimum(d[:-1],d[1:])*.475)
    a = np.vstack([p[1:-1]-unit(e[:-1])*inset[:,None],p[-1]])
    b = np.vstack([p[0],p[1:-1]+unit(e[1:])*inset[:,None]])
    points = []
    for i,(before,after) in enumerate(zip(b,a)):
        t = steps(max(1,int(np.ceil(np.linalg.norm(after-before)/step))))[:-1,None]
        points.append((1-t)*before+t*after)
        if i<len(inset) and inset[i]>0:
            t = steps(6 if inset[i]>12 else 3)[:-1,None]
            points.append((1-t)**2*after+2*t*(1-t)*p[i+1]+t**2*b[i+1])
    return np.vstack([*points,p[-1]])


class Mesh:
    def __init__(self,car):
        self.car = car
        self.faces = [[],[],[]]
        self.count = len(car.p)

    def mesh(self,p,normal,faces,mat='paint',shade=228,uv=None,mirror=False,
             flip=False,bone='body',inside=False,front=False,ghost=True):
        c = self.car
        size = p.shape[:-1]
        p = p.reshape(-1,3)
        normal = normal.reshape(-1,3)*(-1 if flip else 1)
        raw = np.zeros((len(p),20),dtype='u1')
        glass = mat in ('glass','glass_front','lens','lens_red','lens_orange')
        slot = 2 if glass else 0 if front else 1
        raw[:,16] = np.broadcast_to(shade,size).ravel().clip(0,255)
        raw[:,17] = c.material[mat]
        raw[:,18] = c.bone[bone]
        raw[:,19] = ((0 if glass or inside else c.flag['shadow']) |
                     (c.flag['inside'] if inside else 0) |
                     (c.flag['ghost'] if ghost and not inside else 0))
        for sign in ([1,-1] if mirror else [1]):
            scale = [sign,1,1]
            pos = p*scale
            data = raw.copy()
            if mat=='paint':
                coords = uv(pos,sign) if callable(uv) else np.array([50,50]) if uv is None else np.asarray(uv).reshape(-1,2)
                data.view('<u2')[:,6:8] = np.rint(np.clip(coords/4096,0,1)*65535)
            c.extra.append((pos*.001,normal*scale,data))
            order = faces[:,::-1] if (sign<0)!=flip else faces
            self.faces[slot].append(order+self.count)
            self.count += len(p)

    def grid(self,p,mat='paint',shade=228,cap=False,normal=None,**kw):
        p = np.asarray(p)
        n,m = p.shape[:2]
        if normal is None:
            a,b = np.gradient(p,axis=(0,1))
            normal = unit(np.cross(a,b))
        i = np.arange(n*m).reshape(n,m)[:-1,:-1].ravel()
        faces = np.vstack([np.c_[i,i+m,i+1],np.c_[i+1,i+m,i+m+1]])
        if cap:
            j = np.arange(1,m-2)
            cap = np.c_[j*0,j,j+1]
            faces = np.vstack([faces,cap,cap[:,::-1]+(n-1)*m])
        self.mesh(p,normal,faces,mat,shade,**kw)

    def tube(self,path,r,mat='black_plastic',sides=6,closed=False,**kw):
        p = np.asarray(path)
        if closed:
            tangent = unit(np.roll(p,-1,axis=0)-np.roll(p,1,axis=0))
        else:
            tangent = unit(np.gradient(p,axis=0))
        axis = np.eye(3)[np.argmin(np.max(abs(tangent),axis=0))]
        a = unit(np.cross(tangent,axis))
        b = np.cross(a,tangent)
        t = (steps(sides)*np.pi*2)[None,:,None]
        normal = a[:,None,:]*np.cos(t)+b[:,None,:]*np.sin(t)
        sweep = p[:,None,:]+np.asarray(r)[...,None,None]*normal
        if closed:
            sweep = np.concatenate([sweep,sweep[:1]])
            normal = np.concatenate([normal,normal[:1]])
        self.grid(sweep,mat,normal=normal,**kw)

    def seam(self,p,r=2.2,**kw):
        self.tube(p,r,'black_plastic',sides=5,shade=87,ghost=False,**kw)

    def oval(self,center,size,mat,sides=22,power=1,**kw):
        def soft(k):
            return np.sign(k)*abs(k)**power
        t = 2*np.pi*steps(sides)[:,None]
        h = np.linspace(-np.pi/2+.0001,np.pi/2-.0001,11)[None,:]
        p = xyz(soft(np.cos(t)*np.cos(h)),soft(np.sin(h)),soft(np.sin(t)*np.cos(h)))
        self.grid(p*size+center,mat,flip=True,**kw)

    def box(self,center,size,mat,**kw):
        # A tiny bevel on the long edges catches the strip lights.
        x,y,z = center
        w,h,d = size
        r = rect(0,0,w,h,min(4,.25*h,.25*w),2000)
        r = np.vstack([r,r[0]])
        p = np.stack([xyz(x+r[:,0]*s,y+r[:,1]*s,z+f*d) for f,s in
                      [(-.5,.94),(-.45,1),(.45,1),(.5,.94)]])
        self.grid(p,mat,cap=True,flip=True,**kw)

    def close(self):
        for slot,parts in enumerate(self.faces):
            if parts:
                self.car.lists[slot] = np.vstack([self.car.lists[slot],*parts])
