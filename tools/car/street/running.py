"""Fitting moving parts, glazing and underbody to a completed set of drawings."""
import numpy as np
from mesh import loop, rect, xyz, steps, unit, fade
from fittings import inset, planar, bead


def wheel_opening(side,path,lip=13):
    """Fold back a drawn wheel opening and fit the dark inner wheelhouse."""
    patch,m = side.patch,side.m
    uv = side.locate(path)
    projected = patch.at(uv)[:,[2,1]]
    ok = np.flatnonzero((uv[:,1]>.01)&(np.linalg.norm(projected-path,axis=1)<.7))
    path,uv = (item[ok[0]-1:ok[-1]+2].copy() for item in (path,uv))
    uv[[0,-1]] = uv[[1,-2]]
    uv[0,1] = uv[-1,1] = 0
    for _ in range(5):
        edge = uv[[0,-1]]
        a = patch.at(edge)
        uv[[0,-1],0] -= (a[:,2]-path[[0,-1],0])/patch.tangents(edge)[0][:,2]
    path[[0,-1],1] = patch.at(uv[[0,-1]])[:,1]
    patch.punch(np.vstack([uv,uv[-1]-[0,1],uv[0]-[0,1]]))
    p = patch.at(uv)
    # Add supporting rows on the outside of the curve. This stops long
    # triangles crossing the highlight at the edge of a stretched wing.
    tangent = unit(np.gradient(path,axis=0))
    direction = np.c_[tangent[:,1],-tangent[:,0]]*np.sign(path[0,0]-path[-1,0])
    for delta in (7,19,36,64):
        patch.trace(side.locate(path+direction*delta))
    lip_dir = xyz(0,direction[:,1],direction[:,0])
    m.grid(np.stack([p,p-[2,0,0]-lip_dir*2,p-[lip,0,0]-lip_dir*2],1),
           mirror=True,shade=[231,182,89])
    floor = p.copy()
    floor[:,0] = 520
    m.grid(np.stack([p-[lip,0,0]-lip_dir*2,p-[lip+8,0,0]+lip_dir*4,floor],1),
           'black_plastic',mirror=True,shade=[73,63,38])
    mid = [520,300,np.median(floor[:,2])]
    m.grid(np.stack([floor,mid+(floor-mid)*.001],1),'black_plastic',mirror=True,shade=46)


def arch(z,centre,width,height,power=2,spread=0,n=76):
    # Signed superellipse above the hub, straight or kicked-out returns below.
    a = steps(n)*np.pi
    x = width*np.sign(np.cos(a))*np.abs(np.cos(a))**(2/power)
    y = centre+height*np.sin(a)**(2/power)
    t = steps(17)[:-1]
    return np.vstack([np.c_[z+width+spread*(1-t),centre*t],
                      np.c_[x+z,y],np.c_[z-width-spread*(1-t),centre*t][::-1]])


def window(view,ring,front=False,mirror=True,rubber=14,drop=6,bright=False):
    """A fitted window with outer seal, inner reveal and recessed glass."""
    view.cut(ring)
    w = rubber
    bead(view,ring,[(0,0),(w*.13,2),(w*.34,2),(w*.6,-.6),(w*.8,-drop),(w,-drop)],
         'black_gloss',mirror,shade=[164,212,190,154,96,59])
    if bright:
        bead(view,ring,[(1,1.8),(2,3.8),(4,3.8),(5,2.1)],'chrome',mirror)
    bead(view,ring,[(w-.5,-drop),(w-.5,-drop-6),(w,-19),(-14,-29)],
         'lining',mirror,inside=True,shade=[89,71,77,87])
    glass = inset(ring,w-.9)
    planar(view,glass,-drop,'glass_front' if front else 'glass',mirror,pitch=42)
    return glass


def screen(patch,sign,station,slope=.5):
    """Draw windshields in projected (width, height + rake) coordinates."""
    def projected(p,uv):
        return np.c_[p[:,0],p[:,1]-sign*(p[:,2]-station)*slope]
    mask = (patch.sample[:,2]*sign>station*sign-1180)&(patch.sample[:,1]>660)
    view = patch.view(('screen',sign),projected,mask)
    view.reverse = sign
    return view


def wipers(view,pivots,length=520):
    """Parked blades and the swept arcs used by the wet-screen shader."""
    m = view.m
    origins = []
    for x,y in pivots:
        t = steps(25)
        q = np.c_[x+length*t,y+43*t]
        p = view(q,7)
        m.tube(p,5.6,'black_plastic')
        m.tube(view(np.c_[x+length*(.02+.48*t),y-37+56*t],9),6.6,'black_gloss')
        m.tube(view(np.array([[x,y-30],[x,y-46]]),10),12,'black_plastic')
        origins.append([round(p[0,0]/1000,5),round(p[0,1]/1000,5),length*.001])
    m.car.s['wipers'] = origins


def defrost(view,ys,width):
    for y in ys:
        u = np.linspace(-width(y),width(y),38)
        view.m.tube(view(np.c_[u,u*0+y],-8),.64,'steel',sides=4,ghost=False,shade=106)


def fit(car,patch,wind,portal,back,eye_drop=218,pad_back=47,seat_z=None,rear_view=None):
    """Fit seats, dashboard, inside mirror and safety cell against the actual glass."""
    s,m = car.s,car.mesh
    patch.lining = np.min(wind.locate([portal[2]])[:,1])-1.9
    bottom,top,edge = portal
    windbase,header,a = wind(np.array([[0,bottom],[0,top],edge]))
    y = patch.sample[:,1].max()
    car.seat(y,header[2],a[2],windbase[1],a[0],windbase[2]-a[2],
             eye_drop=eye_drop,pad_back=pad_back,seat_z=seat_z)
    s['glass'] = dict(wind=dict(bottom=round(windbase[1]*.001,5),top=round(header[1]*.001,5)))
    s['bonnetCam'] = [0,round((windbase[1]+158)*.001,5),round((windbase[2]+310)*.001,5)]
    # Dashboard cap ends in a dark weather seal at the scuttle.
    x = np.linspace(-min(655,a[0]),min(655,a[0]),35)
    an = wind(np.c_[x,x*0+bottom])
    z = s['steering']['at'][2]*1000+120
    rows = [xyz(x,an[:,1]-h,(1-t)*an[:,2]+t*z) for t,h in
            [(0,13),(.23,10),(.72,24),(.93,54),(1,157)]]
    m.grid(np.stack(rows,0),'dash',inside=True,shade=99)
    if rear_view is None:
        pos,base = header+[0,-52,-41],header-[0,4,36]
        w,h,d = 235,67,39
    else:
        # Locate a windscreen mount from the actual rake. The narrow
        # housing stays above the sightline to the road in a low coupe.
        x0,y0,z0,w = rear_view
        pos,h,d = np.array([x0,y0,z0]),60,32
        anchor = top-80
        base = wind([x0,anchor],-10)
        # On steeply raked glass the pad can end up behind the mirror.
        # Bring it down the screen to keep the stem clear of the face.
        if base[2]<z0-16:
            anchor -= z0-base[2]+9
            base = wind([x0,anchor],-10)
        # Bond the stem to the inside of the windscreen. The mounting
        # flange follows the same curvature as the inset glass.
        pad = rect(x0,anchor,34,32,8)
        bead(wind,pad,[(0,-6),(.5,-11),(4,-15)],'rubber',False,inside=True)
        planar(wind,inset(pad,3),-15,'black_plastic',False,inside=True)
    m.box(pos,[w,h,d],'black_plastic',inside=True)
    m.box(pos-[0,0,d*.5+.5],[w-19,h-12,5],'mirror',inside=True)
    m.tube([pos,base],10,'black_plastic',inside=True)
    m.box([0,202,-167],[1470,36,1920],'lining',inside=True,shade=59)
    # Dark backing, rear shelf and door cards inside the body.
    rear,lip = back
    bulkhead = min(-841,seat_z-560) if seat_z is not None else -841
    m.box([0,490,bulkhead],[1420,605,30],'lining',inside=True,shade=67)
    z = np.linspace(rear,-643,17)[:,None]
    m.grid(xyz(x,lip-53-37*(x/680)**2+(z-rear)*.014,z),'lining',inside=True,shade=81)
    z = np.linspace(rear+38,a[2],49)
    yh = lip-40+(a[1]-lip)*(z-rear)/(a[2]-rear)
    m.grid(np.stack([xyz(644,210,z),xyz(647,515,z),xyz(638,yh-46,z),
                     xyz(652,yh-19,z),xyz(734,yh-13,z)],1),'lining',inside=True,
           mirror=True,shade=[39,54,76,95,71])
    s['tailpipes'] = []


def floorpan(car,half_width,front,rear):
    car.mesh.box([0,162,(front+rear)/2],[half_width*2,36,front-rear],
                 'black_plastic',shade=64)


def measure(car,patch,wing):
    """Sample the new skin for swept hulls. Keep high-aero parts out of the cabin."""
    p = patch.vertices
    s = car.s
    x,y,z = p.T
    f,r = z.max(),z.min()
    h,w = y.max(),x.max()
    s.update(length=round((f-r)*.001,5),width=round(w*.002,5),
             height=round(h*.001,5),heightWing=round(wing*.001,5))
    def near(point):
        return p[np.sum((p-point)**2,axis=1).argmin()]
    def pairs(pts):
        return [(point*[sign,1,1]*.001).round(5).tolist() for point in pts for sign in (-1,1)]
    lower,touch,cab = [],[],[]
    for end,sign in ((f,1),(r,-1)):
        for probe in ([w*.52,389,end],[w*.92,468,end-sign*116],[w*.79,652,end-sign*59]):
            lower.append(near(probe)*[.986,.993,.981])
        lower.append(near([w,244,(s['wheelbase']*500+441)*sign])*[.87,1,1])
        touch.append(near([w,710,sign*s['wheelbase']*500])*.985)
        touch.append(np.array([w*.86,197,sign*721]))
        high = p[(y>h*.88)&(x>w*.44)]
        belt = p[(y>h*.704)&(x>w*.57)]
        for band in (high,belt):
            q = band[(sign*band[:,2]+.32*band[:,0]).argmax()]
            cab.append(q*[.96,.97,.97])
    cab.append(near([w*.45,h+68,-334])*.983)
    s['lower'] = pairs(lower)
    s['cabin'] = pairs(cab)
    s['touch'] = pairs(lower+touch+cab)+[[0,.184,s['arches']['front']],[0,.191,0],[0,.19,s['arches']['rear']]]


def valance(patch,u0,u1,profile,mat='carbon',station=1.1,taper=0,shade=228,square=False):
    """Sweep a drawn lip cross-section along a particular length of the sill.
    Both ends turn into the wheel return. The finish is specified per piece.
    """
    s = np.linspace(u0,u1,max(27,int(abs(u1-u0)*13)))
    base = patch.at(np.c_[s,s*0+station])
    axis = xyz(0,1,0)
    out = unit(np.cross(np.gradient(base,axis=0),axis))
    t = steps(len(s)-1)
    lead = 1 if u0==0 else fade(0,.14,t)
    trail = 1 if u1==patch.last else fade(1,.86,t)
    k = t*0+lead*trail
    if square:
        # Align the inner edge with the wheel-house end plate where
        # a wide flare would otherwise carry it into the tyre opening.
        out[:,2] *= k
        out = unit(out)
    section = [base+out*(offset-taper*(1-k))[:,None]+axis*y for offset,y in profile]
    patch.m.grid(np.stack(section,1),mat,mirror=True,cap=True,shade=shade)
