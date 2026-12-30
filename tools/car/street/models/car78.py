"""78 · Benton Six Gun. Turbo G-body sleeper.

An upright backlight, tiny opera glass, long deck, thin strip bumpers,
black grille and four rectangular lamps recall the Regal Grand National.
A functional boot lip and a deeper lower tray suit the street build.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from mesh import xyz, fade, steps, unit, loop, circle, rect, rounded
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges


# The plan projects the pointed centre grille in front of both wings.
# The corners turn tightly around the long side returns of the bumpers.
PLAN = [
    (2384,0),(2357,198),(2326,390),(2310,525),(2307,705),(2306,849),
    (2299,903),(2276,920),(2152,928),(1956,936),(1733,937),(1525,939),
    (1370,941),(1162,937),(921,934),(651,925),(354,921),(-23,919),
    (-395,919),(-728,921),(-1023,926),(-1209,929),(-1370,934),(-1512,935),
    (-1711,935),(-1933,933),(-2196,924),(-2340,913),(-2404,894),(-2422,854),
    (-2426,721),(-2430,488),(-2436,240),(-2438,0)]
FRONT = [(176,123),(183,59),(294,61),(330,39),(387,4),(492,1),(573,33),
         (669,57),(746,72),(771,81),(791,112),(813,227)]
CORNER = [(181,76),(196,18),(273,8),(395,1),(468,3),(599,7),(717,3),
          (746,1),(768,6),(799,23),(826,48),(833,67)]
FLANK = [(209,97),(218,75),(288,48),(456,19),(633,3),(714,0),(811,6),
         (831,10),(851,24),(869,43),(893,60),(902,75)]
QUARTER = [(285,117),(288,63),(405,22),(558,10),(692,-2),(764,0),(806,5),
           (822,11),(861,19),(898,34),(917,56),(926,77)]
REAR = [(302,143),(319,48),(401,11),(454,8),(506,9),(625,25),(706,31),
        (781,37),(828,38),(873,42),(891,48),(908,78)]


def cage():
    lo = sweep(PLAN,[(0,FRONT),(5,FRONT),(8,CORNER),(11,CORNER),(15,FLANK),
                     (19,FLANK),(22,QUARTER),(27,QUARTER),(29,REAR),(33,REAR)])
    k = np.arange(34)
    def line(table):
        return PchipInterpolator([q[0] for q in table],rail([q[1:] for q in table]))(k)
    # Large flat panels run straight for most of their length before
    # turning down through a small radius at the top of the wings.
    edge = lo[:,-1]
    edge[8:28,1] = [834,853,868,880,886,893,904,910,916,920,922,
                    925,930,933,935,934,930,924,916,914]
    edge[8:28,0] = [832,851,855,862,865,866,865,858,855,854,854,855,
                    857,860,861,863,862,860,853,844]
    lo[8:28,-2] = edge[8:28]+[18,-9,0]
    lo[8:28,-3] = edge[8:28]+[36,-24,0]
    lo[8:28,-4] = edge[8:28]+[52,-51,0]
    foot = line([(0,782,0,939),(3,769,464,938),(5,718,721,933),
                 (7,601,785,925),(11,274,800,921),(17,-386,804,930),
                 (22,-1048,800,942),(25,-1407,777,949),(26,-1498,752,948),
                 (27,-1522,684,947),(29,-1538,451,949),(33,-1546,0,951)])
    top = line([(0,166,0,1338),(3,157,416,1331),(5,113,612,1321),
                (6,67,651,1318),(9,-55,667,1321),(14,-338,672,1329),
                (18,-646,672,1328),(23,-990,664,1323),
                (25,-1121,649,1317),(26,-1167,622,1314),(27,-1192,573,1317),
                (29,-1209,404,1326),(33,-1219,0,1335)])
    # Turn the grille surround through a radius smaller than the hood
    # setback. Lay out the corner explicitly so its inset doesn't invert.
    high = fade(6,11,np.arange(12))
    lo[5,:,0] -= 87*high
    lo[6,:,0] = 891-87*high
    lo[7,:,0] = 924-86*high
    lo[8,:,0] = np.maximum(lo[8,:,0],931-87*high)
    for i,run in [(6,14),(7,48),(8,138)]:
        lo[i,:,2] = lo[5,:,2]-run
    lo[9,:,2] -= 102*high
    lo[27,11] = [849,914,-2290]
    lo[28,11] = [827,912,-2332]
    lo[29,11] = [792,910,-2346]
    lo[29,10,0] = 806
    lo[29,9,0] = 828
    panels = []
    for t in (.11,.44,.88):
        row = edge+(foot-edge)*t
        z = row[:,2]
        w = fade(683,1120,z)
        high = np.interp(z,[660,984,1457,2050,2358],[933,925,898,849,788])
        row[:,1] += w*(high-row[:,1])
        panels.append(row)
    for t,r in [(0,0),(.04,1),(.29,7),(.91,4),(.985,1),(1,0)]:
        row = foot+(top-foot)*t
        row[:,0] += r*fade(3,8,k)*fade(31,26,k)
        row[:,1] += .4*r
        panels.append(row)
    mid = np.interp(k,[0,3,7,18,24,30,33],[103,57,-86,-630,-1011,-1132,-1163])
    for t in (.975,.90,.48,0):
        z = mid+(top[:,2]-mid)*t
        crown = 1372-.00005*(z+457)**2
        y = top[:,1]*t**5+crown*(1-t**5)
        panels.append(xyz(top[:,0]*t,y,z))
    return np.concatenate([lo,np.stack(panels,1)],1)


def press(p,u,v):
    x,y,z = p.T
    f = fade(760,879,x)
    # A shoulder along the entire car. Each stamped wheel blister
    # breaks that shoulder only briefly over the two axle stations.
    x -= f*6*fade(724,783,y)*fade(889,821,y)
    x -= f*12*fade(469,264,y)*fade(1240,797,abs(z))
    for axle in (1370,-1370):
        d = np.hypot(z-axle,np.maximum(0,y-330))-352
        x += f*(966-x-13*fade(19,60,d)-.13*np.maximum(0,d))*fade(199,14,d)
    # Power bulge offset just enough from the surrounding broad flat hood
    # to cast its own edge light below the wipers.
    y += 39*fade(835,1096,z)*fade(2190,1840,z)*fade(231,154,x)*fade(754,829,y)
    z -= 45*fade(1733,2111,z)*fade(371,208,y)
    y += 9*fade(2047,2269,z)*fade(754,841,y)*fade(501,270,x)
    return p


def zones(p,uv):
    u,v = uv.T
    t = np.where((v>=10.3)&(p[:,1]>757),2,np.where((u>6)&(u<28),1,0))
    return t,{0:{},1:dict(uv=panel_uv),2:dict(uv=deck_uv)}


def hardtop(b):
    u,v = b.grid.T
    s = b.view('window',lambda p,uv:p[:,[2,1]],(b.sample[:,0]>590)&(v>14.83))
    door = loop([(579,946),(-688,959),(-644,1308),(24,1303),(71,1286),(361,1103)],
                [19,8,16,24,24,23])
    window(s,door,bright=True,rubber=17)
    fixed = loop([(-793,960),(-1094,959),(-1063,1278),(-995,1300),(-746,1305)],
                 [8,6,12,16,9])
    window(s,fixed,rubber=16,bright=True)
    # Piano black window dividers. Park the door seals slightly inside
    # the drip rail so the stainless edge stays thin at a distance.
    planar(s,loop([(-796,958),(-686,959),(-641,1311),(-749,1306)],8),3,'black_gloss')
    seam(s,[(-731,961),(-684,1314)],2.3,offset=5)
    rail = np.array([[627,935],[265,1181],[69,1319],[-34,1337],[-1118,1329],[-1194,1305]])
    q = s(rounded(rail,49,10),4)
    b.m.tube(q,5,'black_gloss',mirror=True)
    b.m.tube(q+[4,3,0],2.7,'chrome',mirror=True)
    front = screen(b,1,780,.57)
    q = loop([(-734,987),(-697,950),(0,948),(697,950),(734,987),
              (620,1595),(574,1633),(0,1661),(-574,1633),(-620,1595)],37)
    window(front,q,front=True,mirror=False,rubber=24,drop=6,bright=True)
    wipers(front,[(-674,1007),(-53,1009)],604)
    rear = screen(b,-1,-1540,.5)
    q = loop([(-702,993),(-687,966),(0,967),(687,966),(702,993),
              (589,1434),(556,1458),(0,1473),(-556,1458),(-589,1434)],25)
    window(rear,q,mirror=False,rubber=17,bright=True)
    defrost(rear,np.arange(1012,1431,34),lambda h:635-.24*(h-1013))
    fit(b.m.car,b,front,(949,1661,(723,984)),(-1502,891),eye_drop=238,pad_back=0)
    _,y,z = np.array(b.m.car.s['eye'])*1000
    cockpit_badges(b.m.car,wheel=('yellow',16,53),
                   dash=('alu',[-336,y-204,z+750],116,22))
    # Small sport mirrors mounted on the doors rather than the A posts.
    rim = loop([(-90,-44),(-91,20),(-69,51),(19,57),(90,36),(92,-39),(73,-52)],21)
    cast_mirror(b.side(),[465,855],[994,949,461],rim,
                [(.08,116),(.55,88),(.86,58),(1,6),(.98,-16),(.92,-32)],'black_gloss',yaw=.21)


def shutlines(b):
    s,m = b.side(),b.m
    seam(s,[(653,922),(625,801),(622,409),(589,265),(-698,254),
            (-747,529),(-733,957)],bend=17)
    seam(s,[(-1051,945),(-1288,943),(-1489,943)],r=1.8,bend=9)
    q = rect(-539,814,205,47,10)
    bezel(s,q,24,radius=5,material='black_gloss')
    pull = rect(-539,820,178,21,6)
    bead(s,pull,[(0,-9),(1,5),(5,9)],'steel')
    planar(s,inset(pull,5),9,'chrome')
    m.oval(s([-637,706],4),[8,14,14],'chrome',mirror=True,sides=16)
    m.oval(s([-637,706],10),[4,8,4],'black_plastic',mirror=True,sides=12)
    # Pinch line picks up the top of each rectangular headlamp.
    z = np.linspace(-2201,2148,182)
    y = np.interp(z,[-2270,-1500,780,2160],[818,834,819,778])
    f = fade(2148,2048,z)*fade(-2201,-2146,z)
    m.grid(np.stack([s(np.c_[z,y+h*f],d*f-3*(1-f)) for d,h in
                     [(-2,-6),(3,-1),(4,1),(-2,5)]],1),mirror=True)
    # Bright fastener strip on a satin return around each wheel.
    for axle in (1370,-1370):
        q = arch(axle,321,353,358,2.28,24)
        q = q[q[:,1]>=(306 if axle<0 else 226)]
        d = unit(np.gradient(q,axis=0))[:,[1,0]]*[1,-1]
        brow = np.stack([s(q+d*k,y) for k,y in [(1,-2),(3,3),(8,4),(12,0)]],1)
        m.grid(brow,'black_gloss',mirror=True)
        m.tube(brow[:,2],1.7,'steel',mirror=True,sides=5)
    # The hood is a separate skin between the raised fender brows.
    front = b.above(1,556)
    seam(front,[(0,2146),(684,2124),(793,761),(602,785),(0,852)],bend=18)
    q = np.array([[202,2048],[226,1476],[230,1065]])
    m.tube(front(rounded(q,20,19),1),2,'steel',mirror=True)
    # Two double black dimples in the power bulge, with a bright trim on
    # their upstream edges. The remainder of the lid is unadorned.
    inlet = rect(119,1195,115,91,15)
    bezel(front,inlet,37,radius=7)
    slats(front,78,160,np.arange(1164,1233,16),-6,4,'black_gloss')
    m.tube(front(np.c_[np.linspace(79,158,12),np.full(12,1243)],3),2.6,'chrome',mirror=True)
    lid = b.above(-1,1319)
    seam(lid,[(0,-1611),(648,-1591),(746,-1609),(755,-2264),(753,-2331)],bend=14)
    joint(b,[(lid,753,-2331),(b.end(-1),776,884),
             (b.end(-1),764,820),(b.end(-1),760,708)])


def grille(b):
    f,m = b.end(1),b.m
    # Raised centre pressed into the grille. Three layers of metal:
    # recessed black screen, polished ridges and the forward surround.
    face = loop([(-442,467),(-414,766),(414,766),(442,467)],13)
    bezel(f,face,107,False,9,inside='black_plastic')
    bead(f,face,[(6,-11),(7,5),(10,9),(16,7),(19,-14)],'black_gloss',False)
    bead(f,face,[(10,10),(11,12),(13,12),(14,10)],'steel',False)
    slats(f,-406,406,np.arange(504,739,46),-42,4,'black_plastic',False)
    for x in np.arange(10,411,21):
        y = np.linspace(488,747,13)
        p = f(np.c_[x-.067*(y-485)*x/420,y],-7)
        m.grid(np.stack([p+[dx,0,dz] for dx,dz in [(-6,-56),(-6,0),(-3,4),
                    (3,4),(6,2),(6,-55)]],1),'black_gloss',mirror=True)
        m.tube(p+[2,0,4],1.6,'steel',mirror=True,shade=143)
    mark(f,'crest',216,614,66,71,15,'chrome')

    q = rect(654,657,399,188,11)
    bezel(f,q,108,radius=6,material='black_gloss')
    bead(f,q,[(5,-10),(7,-4),(11,-4),(14,-25)],'steel')
    # The inner and outer lamps are full-depth square sealed beams.
    for x in (549,742):
        lamp = Plane(m,[x,651,2212],[1,0,-.013],[0,1,-.05])
        frame = rect(0,0,179,156,9)
        bead(lamp,frame,[(0,-28),(1,0),(8,2),(12,-4),(16,-23)],'black_gloss')
        optic(lamp,0,0,79,63,5,.31,sides=36)
        bead(lamp,rect(0,0,164,132,9),[(0,-8),(1,0),(4,3),(7,-4)],'chrome')
        planar(lamp,rect(0,0,150,121,10),3,'lens',pitch=13)
        slats(lamp,-53,53,np.arange(-65,67,9),5,1.3,'lens',vertical=True)
    m.car.s['headlamps'] = [[.644,.651,2.214],[-.644,.651,2.214]]
    slats(f,563,746,[650],-3,6,'black_plastic',vertical=True)
    ind = rect(946,659,159,179,7)
    bezel(f,ind,33,radius=5,material='black_gloss')
    planar(f,inset(ind,7),-12,'alu')
    planar(f,rect(971,661,91,150,6),-10,'gold')
    slats(f,884,1012,np.arange(584,744,10),-4,2,'steel')
    planar(f,inset(ind,6),-2,'lens')
    planar(f,rect(977,661,83,151,7),-1,'lens_orange')
    slot = rect(585,501,212,59,9)
    bezel(f,slot,37,radius=5,material='black_plastic')
    optic(f,585,502,89,22,10,.39,'gold')
    planar(f,inset(slot,6),-3,'lens_orange')


def tail(b):
    rear,m = b.end(-1),b.m
    # Carry the two red banks over the return at the corner. The center
    # section is a shallow box for the plate, with clear inner lamps.
    rim = rect(652,606,820,204,8,14)
    bezel(rear,rim,48,radius=5,material='black_gloss')
    bead(rear,rim,[(4,-5),(7,-2),(10,-2),(13,-14)],'steel')
    for y in (559,651):
        q = rect(722,y,649,80,5)
        bead(rear,q,[(0,-25),(4,-11),(11,-9),(13,-14)],'emit_tail')
        planar(rear,inset(q,12),-22,'emit_brake')
        slats(rear,412,1034,[y-19,y+19],-5,2.1,'lens_red')
        planar(rear,inset(q,3),-3,'lens_red',pitch=17)
        rev = rect(320,y,126,79,6)
        optic(rear,320,y,53,31,11,.34,'chrome')
        slats(rear,268,377,np.arange(y-29,y+31,10),-6,1.8,'alu')
        planar(rear,rev,-3,'lens',pitch=12)
    slats(rear,244,1057,[604],-3,6,'black_plastic')
    holder = rect(0,594,464,232,9)
    bezel(rear,holder,70,False,11,material='black_plastic')
    mount = Plane(m,[0,591,-2373],[1,0,0],[0,1,.04])
    register(mount,0,0,361,140)
    mark(rear,'brand',566,769,193,35,6,'alu')
    mark(rear,'model',-571,769,196,34,6,'alu')
    m.oval(rear([0,781],5),[15,16,6],'chrome',sides=16)
    m.oval(rear([0,781],10),[4,10,3],'black_plastic',sides=12)
    # A low rear fence with a distinct folded edge. The lid still opens
    # between the taller stamped end sections of each quarter.
    top = b.above(-1,1522)
    x = np.linspace(0,845,82)
    p = top(np.c_[x,-2304+19*(x/845)**2])
    f = 1-.22*(x/845)**6
    m.grid(np.stack([p+xyz(0,h*f,z) for z,h in [(86,-11),(57,2),
                 (-54,68),(-89,70),(-101,65),(-89,-16),(15,-21)]],1),
           mirror=True,cap=True)
    m.seam(np.array([[756,902,-2232],[756,911,-2264],[756,966,-2349],
                     [756,966,-2375],[756,914,-2381]]),2,mirror=True)
    # Tail pipe turns out aft of the rear wheel in the stock location.
    tip(m.car,687,253,-2447,44,ratio=1.14)


def bumpers(b):
    m = b.m
    # Bumpers are separate folded channels. The black rub strips run
    # from the leading face round the corners, below both side markers.
    for sign,extent in ((1,2397),(-1,2496)):
        # Plan and lip section of the bumper including corner returns.
        route = rounded([(0,extent+28),(455,extent),(841,extent-12),
                         (924,extent-49),(939,extent-129),(936,extent-306)],28,23)
        x,z = route.T
        tangent = unit(np.gradient(route,axis=0))
        n = xyz(-tangent[:,1],0,sign*tangent[:,0])
        base = xyz(x,390,z*sign)
        mould = [(-121,-60),(-96,-75),(-14,-74),(0,-58),(0,51),
                 (-12,65),(-77,68),(-149,51),(-121,-60)]
        m.grid(np.stack([base+n*d+[0,h,0] for d,h in mould],1),
               'paint',mirror=True,flip=sign<0,cap=True)
        for h in (-45,49):
            m.tube(base+n*3+[0,h,0],4.7,'chrome',mirror=True)
        band = [(-5,-28),(8,-25),(12,-19),(12,18),(9,27),(-6,29)]
        m.grid(np.stack([base+n*d+[0,h,0] for d,h in band],1),
               'rubber',mirror=True,cap=True,flip=sign<0)
        x0 = 638 if sign==1 else 462
        m.box([x0,388,(extent+14)*sign],[51,164,58],'black_plastic',mirror=True)
        m.box([x0,391,(extent+39)*sign],[31,152,22],'rubber',mirror=True)
    # A chin cooling slot and a single dark lower air dam. It turns up at
    # each side to reveal the wheel instead of running past it.
    f = b.end(1)
    intake = rect(0,249,1179,78,11)
    bezel(f,intake,94,False,8,material='black_plastic')
    slats(f,-566,566,[233,256,274],-25,4,'black_gloss',False)
    slats(f,215,282,[87,308,481],-19,4.7,vertical=True)
    valance(b,0,9.95,[(-101,4),(-101,-62),(9,-62),(18,-57),(18,-43),
                       (4,-17),(-13,10),(-101,4)],taper=12,
             shade=[44,152,189,247,193,114,65,41])
    z = np.linspace(-1001,1001,61)
    w = 874+65*(abs(z)/1001)**4
    m.grid(np.stack([xyz(w+d,h,z) for d,h in
                     [(-103,239),(-12,236),(8,217),(7,173),(-91,166)]],1),
           'black_plastic',mirror=True,cap=True)
    m.grid(np.stack([xyz(w+d,h,z) for d,h in
                     [(-96,181),(-97,142),(9,142),(16,147),(11,172),(-72,186)]],1),
           'carbon',mirror=True,cap=True,shade=[63,93,164,241,222,101])
    for end in (-1,1):
        m.box([896,200,end*997],[111,108,11],'rubber',shade=51,mirror=True)
    x = np.linspace(-658,658,51)
    m.grid(np.stack([xyz(x,h,z+x*x*.00023) for h,z in
                     [(142,-1325),(144,-1731),(225,-1860),(320,-2071),(359,-2155)]],1),
           'carbon',shade=82)
    m.grid(np.stack([xyz(x,h,z+x*x*.00014) for h,z in
                     [(136,-1583),(168,-1813),(261,-1981),(310,-2300),(362,-2420)]],1),
           'black_plastic',shade=64)
    floorpan(m.car,592,2171,-1670)


def build(car):
    b = Patch(car.mesh,cage(),press,36)
    for z in [1370,-1370]:
        wheel_opening(b.side(),arch(z,321,353,358,2.28,24))
    hardtop(b)
    shutlines(b)
    grille(b)
    tail(b)
    bumpers(b)
    b.draw(zones)
    measure(car,b,982)
