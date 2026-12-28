"""76 · Harlan Boa. A late ram-air V8 inspired by the 1998 Trans Am.

Pronounced snout, high twin air horns, a pair of retractable twin-beam
lamps, swept-out rocker moulding, black glass roof, red sail, honeycomb
tail, a flying bridge moulded into the rear quarters and four outlets.
"""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from mesh import xyz, fade, steps, bell, unit, loop, circle, rect
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv, apron_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, lattice, Hinge, mount_switches


# Long rounded plan with a pronounced point. The rear bumper steps fully
# outside the return of the long horizontal lamp panel.
PLAN = [
    (2422,0),(2413,164),(2374,347),(2312,523),(2225,656),(2104,767),
    (1963,839),(1817,879),(1647,908),(1477,921),(1320,924),(1123,918),
    (892,903),(671,891),(423,886),(151,889),(-122,899),(-395,916),
    (-651,928),(-926,939),(-1120,942),(-1320,947),(-1504,947),(-1692,938),
    (-1884,915),(-2054,891),(-2203,844),(-2307,754),(-2370,621),
    (-2412,458),(-2439,274),(-2450,120),(-2454,0)]
SNOUT = [(185,160),(188,80),(212,39),(277,27),(382,33),(414,26),
         (460,-2),(509,-4),(537,23),(556,67),(578,137),(620,246)]
SLOT = [(172,86),(191,35),(237,6),(306,28),(328,5),(354,22),
        (434,16),(482,4),(527,0),(614,12),(664,47),(710,78)]
DOOR = [(163,63),(168,4),(186,-4),(224,28),(299,22),(415,5),
        (474,-12),(552,2),(701,0),(816,17),(871,50),(898,75)]
MUSCLE = [(195,78),(209,33),(233,19),(287,14),(357,13),(441,1),
          (527,2),(647,6),(762,12),(869,32),(914,51),(938,79)]
TAIL = [(233,118),(242,68),(267,18),(409,0),(466,-2),(512,10),
        (557,104),(602,177),(723,182),(822,165),(899,190),(916,246)]


def cage():
    lo = sweep(PLAN,[(0,SNOUT),(2,SNOUT),(5,SLOT),(8,SLOT),(10,DOOR),
                     (15,DOOR),(20,MUSCLE),(24,MUSCLE),(28,TAIL),(32,TAIL)])
    k = np.arange(33)
    outer = lo[:,-1]
    outer[5:25,1] = [659,703,733,761,796,829,855,871,881,888,
                      896,902,908,914,920,925,933,939,943,948]
    outer[5:25,0] = [610,729,804,840,857,860,848,838,825,819,815,
                      815,825,839,851,859,863,865,856,837]
    for j in (1,2,3):
        lo[5:25,-1-j,1] = outer[5:25,1]-[0,26,81,155][j]
        lo[5:25,-1-j,0] = outer[5:25,0]+j*19
    def row(draw):
        return PchipInterpolator([a[0] for a in draw],rail([a[1:] for a in draw]))(k)
    base = row([(0,1108,0,964),(2,1079,343,953),(4,982,612,938),
                (5,858,721,921),(7,634,784,907),(11,265,798,911),
                (15,-174,799,920),(19,-683,786,939),(23,-1248,758,952),
                (25,-1498,730,951),(27,-1734,624,945),(29,-1872,417,936),
                (31,-1913,158,938),(32,-1916,0,940)])
    header = row([(0,79,0,1275),(2,65,278,1273),(4,12,511,1268),(6,-97,587,1263),
                  (9,-209,594,1264),(13,-362,596,1265),(18,-554,599,1258),
                  (22,-703,591,1242),(25,-817,570,1237),(27,-891,502,1243),
                  (30,-943,257,1259),(32,-952,0,1263)])
    # Foredeck. Set the centreline by longitudinal measurements over the
    # crank. The high ridges of the outer fenders broaden behind the lamp.
    deck = []
    ridge = CubicSpline([536,878,1099,1441,1729,1981,2170,2332],
                        [907,942,964,913,812,690,609,556])
    for t in (.13,.36,.71,.90):
        a = outer+(base-outer)*t
        z = a[:,2]
        w = fade(550,1108,z)
        top = ridge(z)
        high = np.interp(z,[460,725,1143,1530,1800,2159],[885,881,852,785,738,634])
        a[:,1] = a[:,1]*(1-w)+w*(top+(high-top)*fade(1,8,k)*(1-t))
        a[:,0] -= 39*fade(878,1544,z)*fade(423,769,a[:,0])*t
        a[:,1] += 18*fade(-1445,-1960,z)*np.sin(np.pi*t)
        deck.append(a)
    for t in (0,.09,.38,.72,.92,1):
        a = base+(header-base)*t
        r = 4*t*(1-t)
        a += xyz(19*r*fade(0,8,k)*fade(32,23,k),21*r*(fade(9,3,k)+fade(19,27,k)),
                 r*(12*fade(8,3,k)-111*fade(21,27,k)))
        deck.append(a)
    centre = np.interp(k,[0,3,9,16,24,29,32],[17,-71,-247,-446,-694,-819,-856])
    for t in (.94,.78,.46,0):
        z = header[:,2]*t+centre*(1-t)
        y = 1316-.000173*(z+383)**2
        deck.append(xyz(header[:,0]*t,y+t**3*(header[:,1]-y),z))
    return np.concatenate([lo,np.stack(deck,1)],1)


def swell(p,u,v):
    x,y,z = p.T
    out = fade(578,849,x)
    z -= fade(1623,2159,z)*fade(451,708,y)*fade(532,768,x)*54
    # Deep convex arches with a narrow turned lip.
    for axle,edge in [(1320,954),(-1320,970)]:
        d = np.hypot(z-axle,np.maximum(0,y-342))-359
        w = fade(223,13,d)*fade(861,709,y)*fade(13.45,8.5,v)
        x += out*w*(edge-x-12*fade(12,65,d)-26*fade(48,198,d))
    x -= out*14*bell((y-611-.024*z)/69)*fade(1142,790,abs(z))
    # Central spine and two nacelles rolled into the top of the bonnet.
    t = fade(1110,1504,z)*fade(2211,2018,z)*fade(523,680,y)
    y += t*(33*bell((x-243)/153)-21*bell(x/56))
    y += 14*fade(948,1387,z)*fade(2088,1785,z)*fade(622,730,y)*bell((x-539)/84)
    z += 45*fade(-1831,-2219,z)*fade(288,513,x)*fade(482,242,y)
    return p


def zones(p,uv):
    u,v = uv.T
    tag = np.where((v>=11.5)&(p[:,1]>523),1,np.where((u<6)|(u>26),2,0))
    # Carry the vinyl across both screen surrounds to the actual edge of
    # the glass instead of cutting through a row of painted triangles.
    tag[(v>16.12)&(v<22.5)&(p[:,0]>371)] = 3
    return tag,{0:dict(uv=door_art),1:dict(uv=deck_uv),2:dict(uv=stripe),3:{}}


def door_art(p,sign):
    q = p.copy()
    q[:,1] -= 41*fade(458,565,p[:,1])*fade(831,748,p[:,1])
    return panel_uv(q,sign)


def stripe(p,sign):
    # The rear badge on the atlas is replaced by three-dimensional lettering.
    a = p.copy()
    a[:,0] = np.clip(a[:,0],-320,320)
    return apron_uv(a,sign)


def glazing(b):
    # The roof is two dark inset panels. Keep the red C posts wide against
    # the curved rear glass, with an unbroken centre stripe over the top.
    x,y,z = b.sample.T
    u,v = b.grid.T
    side = b.view('port',lambda p,uv:p[:,[2,1]],(x>477)&(u<20)&(v>15.45))
    q = loop([(702,927),(-719,958),(-586,1240),(-217,1253),(-63,1231),
              (138,1168),(324,1107),(581,996)], [24,14,24,64,76,80,74,63])
    window(side,q,rubber=17)
    wind = screen(b,1,1087,.47)
    front = loop([(-748,1045),(-722,999),(-459,963),(0,946),
                  (459,963),(722,999),(748,1045),(660,1359),(584,1636),
                  (534,1702),(403,1730),(0,1743),(-403,1730),(-534,1702),
                  (-584,1636),(-660,1359)],64)
    window(wind,front,front=True,mirror=False,rubber=17,drop=3)
    wipers(wind,[(-659,1063),(-59,1032)],620)
    hatch = screen(b,-1,-1900,.48)
    rear = loop([(-721,1307),(-674,1155),(-592,1071),(-469,1013),(0,972),
                 (469,1013),(592,1071),(674,1155),(721,1307),(651,1515),
                 (561,1618),(351,1668),(0,1689),(-351,1668),(-561,1618),(-651,1515)],65)
    window(hatch,rear,mirror=False,rubber=19,drop=3)
    defrost(hatch,np.arange(1053,1643,49),lambda y:np.interp(y,[1053,1225,1465,1643],[473,635,614,411]))
    roof = b.view('panels',lambda p,uv:p[:,[0,2]],(y>1150)&(v>21))
    q = loop([(97,-714),(486,-673),(540,-631),(555,-148),(487,-92),(102,7)],52)
    window(roof,q,rubber=12,drop=4)
    # The long cowl clears the high instrument cluster at its full depth.
    car = b.m.car
    fit(car,b,wind,(950,1743,(730,1050)),(-1773,905),eye_drop=249,pad_back=0,
        rear_view=(25,1174,307,218))
    car.p[car.timer,0] += .148
    mount_switches(car)
    # The column reaches through the back of the deeply recessed dash.
    wheel = car.s['steering']
    origin = np.array(wheel['at'])*1000
    axis = xyz(0,-np.sin(wheel['tilt']),np.cos(wheel['tilt']))
    car.mesh.tube([origin+axis*d for d in (135,146,153,243)],
                  [30,33,32,31],'black_plastic',sides=18,inside=True)
    b.m.car.s['bonnetCam'] = [0,1.116,1.351]
    q = loop([(724,913),(475,925),(495,1065),(619,986)],18)
    bead(side,q,[(0,-18),(-1,-6),(0,3)],'rubber')
    planar(side,q,3,'black_gloss')
    planar(side,q,-17,'lining',inside=True)
    rim = loop([(-127,-38),(-102,33),(-41,62),(17,65),(89,39),
                (119,11),(113,-43)],33)
    cast_mirror(side,[568,943],[922,961,521],rim,
                [(.02,107),(.55,93),(.84,62),(.97,19),(1,-13),(.96,-31),(.88,-42)],
                'paint','paint',.23)


def doors(b):
    s,m = b.side(),b.m
    seam(s,[(653,908),(693,787),(689,596),(677,248),
            (-645,233),(-738,465),(-753,775),(-722,945)],bend=40)
    seam(b.views['port'],[(-722,945),(-612,1256),(-262,1268),(-84,1251),(0,1232)],bend=43)
    # The stalk runs into the slot across the fender, splitting it into
    # two curved tunnels. Dark inserts follow the shape of the cutout.
    gill = loop([(749,526),(889,537),(899,598),(888,639),
                 (745,608)],26)
    low = loop([(747,423),(863,381),(898,489),(743,499)],23)
    for q in (gill,low):
        bezel(s,q,66,radius=13)
        lattice(s,inset(q,15),-47,17,1.3,mat='black_gloss')
    z = np.linspace(-914,931,109)
    t = fade(-914,-781,z)*fade(931,866,z)
    line = 499+.004*z
    m.grid(np.stack([s(np.c_[z,line+h*t],d*t-1) for h,d in
                     [(-18,-1),(-13,10),(-5,17),(5,18),(20,1),(24,-1)]],1),
           mirror=True,cap=True)
    q = rect(-544,782,163,53,11)
    bezel(s,q,19,radius=5)
    tab = rect(-545,790,152,29,8)
    bead(s,tab,[(0,-8),(1,3),(4,7)],'paint')
    planar(s,inset(tab,4),7,'paint')
    m.oval(s([-671,779],3),[7,10,10],'steel',mirror=True,sides=12)
    fuel = circle(-1613,795,78,78,52)
    b.gap(s.locate(fuel),2.3,1.8,False,True)
    for z,mat in [(1798,'gold'),(-1961,'red')]:
        light = rect(z,439,142,36,9)
        planar(s,light,2,'lamp_black')
        planar(s,inset(light,3),4,mat)
        planar(s,inset(light,2),6,'lens_orange' if z>0 else 'lens_red')


def pods(b):
    m,car = b.m,b.m.car
    top = b.above(1,1510)
    # The lids grow wider towards the leading edge. Their back edge is
    # almost level with the shaft. Tuck the cheeks under the painted edge.
    opening = loop([(414,1629),(693,1629),(705,1898),(662,1948),
                    (416,2006),(378,1967)],[19,27,64,69,55,42],12)
    top.cut(opening)
    p = top(np.vstack([opening,opening[0]]))
    m.grid(np.stack([p,p-[0,26,0],p-[0,225,0]],1),'black_plastic',mirror=True,shade=[76,53,33])
    m.box([546,561,1809],[347,17,374],'black_plastic',mirror=True)
    unit = Hinge(car,[0,863,1629],.447)
    panel = inset(opening,5.1)
    planar(top,panel,1,'paint',front=True,pitch=20,uv=deck_uv)
    p = top(np.vstack([panel,panel[0]]),1)
    # Fold the leading edge under the lid, with a paint return before
    # the black trim. The exposed lip stays clear at lower detail too.
    m.grid(np.stack([p,p-[0,4,0]],1),mirror=True,front=True,uv=deck_uv)
    inside = p-xyz(0,10,9*fade(1725,1885,p[:,2]))
    inside[:,0] = 544+(inside[:,0]-544)*.964
    m.grid(np.stack([p-[0,4,0],p-[0,7,0],inside],1),'black_gloss',mirror=True)
    unit.raise_lids()
    edge = unit.opened(p)
    rise = fade(1632,1971,p[:,2])
    recess = 71*fade(1860,1951,p[:,2])
    inner = edge-xyz(0,7+rise*19,recess)
    bottom = edge-xyz(0,9+rise*129,recess+rise*20)
    cheek = np.stack([edge-[0,8,0],inner,bottom],1)
    cheek[...,0] = 544+(cheek[...,0]-544)*.883
    m.grid(cheek,'black_plastic',mirror=True)
    m.grid(np.stack([edge-[0,7,0],cheek[:,0]],1),'black_gloss',mirror=True)
    pos = unit.opened(top([544,1975]))-[0,76,45]
    lens = Plane(m,pos,[1,-.067,-.209],[0,1,-.02])
    housing = rect(0,0,264,114,27)
    bead(lens,housing,[(0,-52),(1,0),(7,6),(15,5),(21,-15)],'black_gloss')
    planar(lens,inset(housing,6),-34,'lamp_black')
    for x in (-57,57):
        optic(lens,x,0,51,41,6,.58)
        planar(lens,rect(x,0,105,87,27),0,'lens',pitch=13)
    unit.attach(pos)


def induction(b):
    # The upper inlets sit on a raised, tapering blister. Form the outer
    # shoulders back into the bonnet, leaving both dark intake mouths open.
    m = b.m
    top = b.above(1,833)
    t = steps(41)[:,None]
    u = steps(47)[None,:]
    x = 373*u
    z = 1131+840*t+29*u-47*u**3
    base = top(np.stack(np.broadcast_arrays(x,z),axis=-1))
    h = (81+29*u)*fade(0,.87,t)*(1-fade(.74,1,u))
    surf = base+xyz(0,h-4,0)
    m.grid(surf,mirror=True,uv=deck_uv)
    lip = surf[-1]
    wall = np.stack([lip,lip+[0,-7,4],lip+[0,-16,3]],1)
    m.grid(wall,mirror=True,uv=deck_uv)
    # A narrow spine divides two black wire screens.
    # Close the mouth of each blister with a rolled surround. Match its
    # height to the curved bonnet, so the mesh sinks into the trailing wall.
    def mouth(s,h,d):
        p = np.interp(s,lip[:,0],lip[:,2])
        y = np.interp(s,lip[:,0],lip[:,1])
        return xyz(s,y-h,p+d)
    q = loop([(80,15),(94,66),(272,78),(304,42),(281,15),(182,10)],29,8)
    from splines import triangulate
    from shapely import contains_xy
    from shapely.geometry import Polygon
    outer = np.vstack([np.c_[lip[:,0],lip[:,0]*0],np.c_[lip[::-1,0],
                       np.maximum(2,lip[::-1,1]-base[-1,::-1,1]+4)]])
    pts,fs = triangulate(np.empty((0,2)),[outer,q],True)
    fs = fs[~contains_xy(Polygon(q),*pts[fs].mean(1).T)]
    p = mouth(*pts.T,0)
    dz = np.interp(pts[:,0],lip[:,0],np.gradient(lip[:,2],lip[:,0]))
    n = unit(xyz(dz,0,-1))
    m.mesh(p,n,fs,'paint',mirror=True,flip=True,uv=deck_uv,shade=188)
    def lip_ring(d,z):
        path = inset(q,d)
        return mouth(*np.vstack([path,path[0]]).T,z)
    m.grid(np.stack([lip_ring(d,z) for d,z in
                     [(0,1),(3,3),(7,1),(10,-7),(12,-37)]],1),mirror=True,uv=deck_uv)
    # A recessed dark floor and transverse woven mesh.
    p = lip.copy()
    p[:,2] -= 18
    high = p[:,1]-5
    low = base[-1,:,1]-8
    m.grid(np.stack([xyz(p[:,0],high,p[:,2]),xyz(p[:,0],low,p[:,2])],1),
           'black_plastic',shade=51,mirror=True)
    for t in (.15,.36,.57,.78):
        m.tube(xyz(p[10:40,0],high[10:40]*(1-t)+low[10:40]*t,p[10:40,2]+7),
               2.4,'black_gloss',mirror=True)
    for i in range(10,40,2):
        m.tube([[p[i,0],high[i],p[i,2]+2],[p[i,0],low[i],p[i,2]+2]],
               2.1,'steel',mirror=True,shade=117)
    slots = loop([(72,2011),(362,2002),(315,2135),(87,2158)],39)
    bezel(top,slots,59,radius=10)
    lattice(top,inset(slots,18),-26,18,1.7)
    seam(top,[(0,2206),(332,2173),(398,2061),(403,2002)],bend=18)
    seam(top,[(411,1623),(698,1619),(740,1077),(745,963),(569,1056),
              (418,1100),(0,1150)],bend=30)


def nose(b):
    front = b.end(1)
    # The bumper is pulled out to a point at the centre, with deep round
    # fog lamp tunnels flanking a smooth plate recess.
    q = loop([(-195,272),(-232,417),(-189,445),(189,445),(232,417),(195,272)],35)
    bezel(front,q,44,False,11)
    r = Plane(b.m,[0,354,2398],[1,0,0],[0,1,-.114])
    r.reverse = 1
    register(r,0,0,337,114,4)
    fog = circle(363,351,99,96,59)
    bezel(front,fog,112,radius=18)
    bead(front,fog,[(18,-18),(26,-31),(32,-47),(36,-69)],'paint')
    foglight = Plane(b.m,[340,348,2296],[1,0,-.17],[0,1,0])
    optic(foglight,0,0,63,59,2,light='chrome')
    planar(foglight,circle(0,0,57,56),1,'lens',pitch=13)
    for x in np.arange(-46,49,12):
        h = np.sqrt(54**2-x*x)
        slats(foglight,-h,h,[x],0,1.3,'alu',vertical=True)
    upper = loop([(719,369),(763,427),(962,438),(965,384),(871,374)],24)
    bezel(front,upper,43,radius=7)
    for x in (798,888):
        optic(front,x,404,45,22,10,.5,'gold')
    planar(front,inset(upper,7),-3,'lens_orange')
    lower = loop([(506,319),(881,336),(934,317),(862,261),(666,252)],25)
    bezel(front,lower,70,radius=11)
    lattice(front,inset(lower,17),-41,15,2.1,mat='black_gloss')
    fillet = np.linspace(488,1018,56)
    w = np.sin(np.pi*steps(55))**.82
    line = 351+13*steps(55)
    p = [front(np.c_[fillet,line+h*w],d*w-1) for h,d in
         [(-12,-7),(-7,13),(0,26),(4,24),(12,-3)]]
    b.m.grid(np.stack(p,1),mirror=True)
    seam(front,[(0,507),(551,503),(921,501),(1343,506)],bend=52)
    mark(front,'crest',0,563,67,48,5)


def cells(rear):
    # Separate red cells in a smoked lens. Hexagonal ribs stay dark
    # between cells when the brake lamps are on.
    points = []
    for j in range(7):
        y = 629+29*j
        x = np.arange(296+(j%2)*18,1019,36)
        outer = 1062-2.27*abs(710-y)-.006*(y-698)**2
        inner = 282+.0013*(y-702)**2
        x = x[(x<outer)&(x>inner)]
        points.extend((a,y) for a in x)
    a = np.arange(6)*np.pi/3+np.pi/6
    centres = np.array(points,float)[:,None]
    ring = np.c_[np.cos(a),np.sin(a)]
    # A running lamp ring surrounds a brake core in the same lens.
    for ra,rb,d,mat in [(17.7,14.4,-12,'emit_tail'),(14.2,.15,-13,'emit_brake')]:
        pts = centres[:,None]+ring*np.array([ra,rb])[None,:,None,None]
        p,n = rear.surface(pts)
        i = 12*np.arange(len(points))[:,None]+np.arange(6)
        k = i+1
        k[:,-1] -= 6
        fs = np.stack([np.stack([i,k,i+6],2),np.stack([i+6,k,k+6],2)],2).reshape(-1,3)
        rear.m.mesh(p+n*d,-n,fs,mat,mirror=True,flip=True)


def tail(b):
    m,t = b.m,b.end(-1)
    # One dark panel wrapping around the end of both fenders.
    points = [(0,651),(239,650),(354,593),(859,590),(1032,622),
              (1105,665),(1035,742),(871,811),(586,855),(174,854),(0,860)]
    panel = loop([(-x,y) for x,y in points[-2:0:-1]]+points,39)
    bezel(t,panel,52,False,8)
    bead(t,panel,[(9,-8),(14,-1),(19,-3),(22,-15)],'black_gloss',False)
    planar(t,inset(panel,19),-27,'lamp_black',False)
    cells(t)
    red = loop([(275,674),(345,614),(813,606),(938,621),(1074,667),
                (1014,722),(858,797),(619,831),(325,829),(276,784)],31)
    planar(t,red,-5,'lens_red',pitch=17)
    optic(t,209,740,51,53,9,light='alu')
    planar(t,circle(209,740,48,49),-2,'lens')
    mark(t,'crest',0,752,111,85,-12,'chrome')
    mark(t,'model',504,544,154,29,8)
    seam(t,[(0,632),(210,629),(327,577),(817,575),(1001,580),(1355,541)],bend=45)
    well = loop([(-308,242),(-251,427),(-195,448),(195,448),
                 (251,427),(308,242)],34)
    bezel(t,well,104,False,18)
    mount = Plane(m,[0,345,-2398],[1,0,0],[0,1,-.07])
    register(mount,0,0,368,122)
    pocket = loop([(437,248),(451,326),(528,357),(653,350),
                   (717,299),(729,251)],19)
    bezel(t,pocket,133,radius=14)
    for x in (-652,-542,542,652):
        tip(m.car,x,246,-2408,48,slash=.23)


def bridge(b):
    # The wing grows out of the haunches, with two narrow centre webs.
    m = b.m
    k = np.linspace(-1,1,93)
    x = k*836
    z = -2218+360*k**4
    h = 1070-22*k*k-151*k**8
    outline = loop([(-149,16),(-102,25),(13,19),(112,0),(139,-19),
                    (118,-32),(-48,-14),(-129,-3)],14,13)
    length,height = np.vstack([outline,outline[0]]).T
    span = 1+.57*k**4
    p = xyz(x[:,None],h[:,None]+height*span[:,None],z[:,None]+length*span[:,None])
    m.grid(p,cap=True,flip=True,uv=deck_uv,shade=241)
    top = b.above(-1,1498)
    for x0,z0,w,dx in [(289,-2105,33,61),(737,-1808,83,27)]:
        q = loop([(-w,-98),(w,-108),(w,156),(-w,179)],min(34,w),15)
        dx0,dz = np.vstack([q,q[0]]).T
        base = top(np.c_[dx0+x0,z0+dz],-9)
        rows = []
        for t in steps(16):
            u = (x0+dx*t+dx0*(1-.27*np.sin(t*np.pi)))/836
            a = xyz(836*u,1070-22*u*u-151*u**8,-2218+360*u**4+dz*.71)
            rows.append((1-t)*base+t*a)
        m.grid(np.stack(rows,1),mirror=True)
    seam(top,[(0,-1967),(475,-1889),(680,-1759),(728,-1594)],bend=52)
    v = np.linspace(29,252,31)
    m.tube(xyz(v,1082,-2365+360*(v/887)**4),6.2,'emit_brake',mirror=True)
    m.tube(xyz(v,1082,-2368+360*(v/887)**4),7.3,'lens_red',mirror=True)


def lower(b):
    valance(b,0,7.69,[(-83,12),(-82,-54),(14,-58),(22,-49),
                       (16,-27),(0,3),(-63,4)],taper=19,shade=[77,118,186,248,213,147,61])
    z = np.linspace(-951,952,78)
    r = 899+55*(abs(z)/951)**3
    grid = np.stack([xyz(r+x,y+13*fade(690,950,abs(z)),z) for x,y in
                     [(-84,231),(-41,235),(1,214),(8,182),(6,151),(-82,141)]],1)
    b.m.grid(grid,mirror=True,cap=True)
    grid = np.stack([xyz(r+x,h,z) for x,h in
                     [(-99,166),(-80,126),(7,126),(15,133),(11,151),(-86,168)]],1)
    b.m.grid(grid,'carbon',mirror=True,cap=True,shade=[82,131,186,245,219,66])
    x = np.linspace(-749,749,59)
    b.m.grid(np.stack([xyz(x,h,z+x*x*.00018) for h,z in
                       [(143,-1260),(137,-1770),(176,-2123),(283,-2394),(305,-2291)]],1),
             'carbon',shade=103)
    floorpan(b.m.car,616,2016,-1690)


def build(car):
    b = Patch(car.mesh,cage(),swell,36)
    for z in [1320,-1320]:
        wheel_opening(b.side(),arch(z,342,360,357,2.08,8))
    glazing(b)
    doors(b)
    induction(b)
    pods(b)
    nose(b)
    tail(b)
    bridge(b)
    lower(b)
    b.draw(zones)
    measure(car,b,1095)
