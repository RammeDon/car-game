"""88 · Oroshi Hayate. The long, rounded twin-turbo fastback.

A single continuous roof curve, high rear quarters and a tubular loop wing.
The flanks narrow behind the front arches, sweeping inwards above the
side skirts to feed the rear brake ducts. Each lamp panel is a separate
stamping inset into the curvature of its corner.
"""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from mesh import xyz, unit, steps, fade, loop, rect, rounded, circle, bell
from splines import Patch, sweep, rail, spline, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges, lattice


PLAN = [
    (2210,0),(2206,158),(2194,336),(2171,489),(2136,651),(2084,771),
    (2015,846),(1924,887),(1796,909),(1592,921),(1424,929),(1275,932),
    (1119,927),(924,903),(758,881),(542,871),(244,863),(-48,862),
    (-348,871),(-576,887),(-693,897),(-864,921),(-1073,948),(-1275,961),
    (-1497,966),(-1728,947),(-1922,916),(-2054,879),(-2135,815),
    (-2180,727),(-2217,606),(-2246,416),(-2262,232),(-2268,0)]
CHIN = [(161,76),(177,15),(199,4),(247,15),(323,12),(389,1),(433,0),
        (453,16),(476,49),(535,78),(608,162),(674,290),(715,423)]
CHEEK = [(167,78),(176,16),(218,13),(282,15),(336,9),(382,2),(445,1),
         (471,19),(503,36),(572,63),(658,144),(717,222),(742,294)]
FRONT = [(176,58),(187,30),(228,24),(317,15),(424,9),(489,4),(559,0),
         (666,1),(734,17),(777,48),(792,81),(791,128),(788,171)]
DOOR = [(184,85),(201,64),(226,17),(251,23),(386,35),(444,8),(571,2),
        (690,-5),(771,7),(812,25),(837,59),(846,82),(850,104)]
HAUNCH = [(175,70),(182,20),(248,18),(350,17),(495,13),(587,7),(656,3),
          (746,-3),(852,12),(895,50),(929,94),(935,145),(930,193)]
STERN = [(206,148),(241,87),(289,44),(316,54),(396,35),(509,6),(587,0),
         (631,7),(655,41),(740,59),(863,94),(933,151),(952,267)]


def cage():
    lo = sweep(PLAN,[(0,CHIN),(3,CHIN),(6,CHEEK),(10,FRONT),(12,FRONT),
                     (15,DOOR),(18,DOOR),(20,DOOR),(22,HAUNCH),(25,HAUNCH),
                     (27,HAUNCH),(30,STERN),(33,STERN)])
    k = np.arange(len(PLAN))
    # Roll the round front corner up into a pronounced fender crown
    # either side of the bonnet. Drop the nose between the headlamps.
    for i,(z,x,h) in enumerate([(1808,367,717),(1792,522,718),(1760,626,726),
                                 (1723,686,733),(1672,726,748),(1617,746,761)],3):
        lo[i,-1] = [x,h,z]
    lo[5,7:12] = rail([(2074,760,469),(2052,748,496),(2010,731,565),
                       (1944,722,634),(1824,709,711)])
    lo[6,7:12] = rail([(1992,836,480),(1971,828,517),(1935,813,581),
                       (1871,787,658),(1787,764,713)])
    lo[7,7:12] = rail([(1903,879,499),(1877,871,549),(1843,857,623),
                       (1791,832,686),(1732,789,739)])
    lo[8,7:12] = rail([(1783,901,541),(1764,892,621),(1736,878,686),
                       (1695,848,724),(1658,799,751)])
    for i in range(9,16):
        z,x = PLAN[i]
        lo[i,7] = [x-5,708-.054*(z-600),z]
    # The upper rear fender is visible almost as far inboard as the
    # hatch. Its ridge rises, tightens, then merges with the wing foot.
    # Keep a rolling shelf wider than the foot of the windscreen. It
    # pulls inward under the curve of the side glass ahead of the haunch.
    for i in range(9,28):
        z,x = PLAN[i]
        w = np.interp(z,[-2054,-1728,-1093,-602,155,748,1275,1780],
                      [692,751,801,809,803,794,785,772])
        h = np.interp(z,[-2054,-1734,-1248,-635,-213,561,762,1417,1781],
                      [926,913,873,842,832,824,817,778,722])
        lo[i,-1,0] = w
        lo[i,-1,1] = h
        lo[i,-2,0] = w+.22*(x-w)
        lo[i,-3,0] = w+.48*(x-w)
        lo[i,-4,0] = w+.78*(x-w)
        lo[i,-2,1] = h+max(-6,13*fade(-760,-1248,z)-6)
        lo[i,-3,1] = h-19+23*fade(-629,-1211,z)
        lo[i,-4,1] = h-45
    # Uninterrupted arc across the bonnet edge into the tops of
    # both wheel arches, with the highest point above the axle.
    lo[8,9:] = rail([(1736,878,652),(1695,848,714),(1658,799,737),(1617,746,761)])
    lo[8,8,1] = 593
    lo[8,7,1] = 521
    lo[8,-1,0] = 771
    lo[25,10:,2] += [15,30,51]
    lo[26,8:,2] += [17,22,47,80,113]
    lo[27,8:] = rail([(-2039,865,741),(-2020,849,822),(-1987,816,898),
                      (-1958,771,946),(-1905,682,941)])
    lo[28,8:] = rail([(-2100,796,672),(-2080,779,745),
                      (-2050,743,852),(-2008,707,918),(-1949,601,942)])
    lo[29,8:] = rail([(-2142,714,665),(-2128,703,751),
                      (-2094,675,853),(-2034,623,922),(-1968,550,948)])
    lo[30,-1] = [479,949,-1993]
    # The lower glass edge dips just below the hood shut at its centre
    # before it runs along the door. A very short curved rear quarter.
    def line(table):
        return PchipInterpolator([a[0] for a in table],rail([a[1:] for a in table]))(k)
    sill = line([(0,816,0,878),(3,763,510,865),(5,689,668,853),
                 (7,526,728,848),(11,237,749,844),(16,-290,754,849),
                 (19,-736,755,863),(22,-1024,742,881),(24,-1167,720,905),
                 (26,-1382,673,921),(28,-1581,612,931),(31,-1874,387,955),
                 (33,-1910,0,963)])
    header = line([(0,89,0,1254),(3,39,426,1241),(5,-24,555,1223),
                   (8,-108,600,1234),(13,-308,611,1246),(16,-456,609,1247),
                   (19,-593,605,1240),(23,-803,596,1215),(26,-921,572,1195),
                   (29,-1011,513,1191),(31,-1051,337,1206),(33,-1059,0,1214)])
    roof = []
    for t in (.134,.345,.57,.761,.926):
        p = lo[:,-1]+t*(sill-lo[:,-1])
        x,y,z = p.T
        y += 14*np.sin(t*np.pi)*fade(641,1215,z)
        y -= 3*np.sin(t*np.pi)*fade(-792,-1602,z)*fade(596,774,x)
        roof.append(p)
    # A convex wrap at both ends of the bubble. Bring the top of the
    # side glass well inboard of the broad upper door surface.
    for t in (0,.046,.169,.38,.681,.869,.955,1):
        p = (1-t)*sill+t*header
        x,y,z = p.T
        arch = np.sin(np.pi*t)
        x += 26*arch*fade(3,8,k)*fade(31,25,k)
        z += 45*arch*fade(9,3,k)-26*arch*fade(23,30,k)
        y += arch*(16+14*fade(7,3,k)+11*fade(23,30,k))
        roof.append(p)
    mid = np.interp(k,[0,3,7,14,19,23,27,30,33],[-36,-75,-202,-414,-609,-728,-824,-892,-936])
    for t in (.978,.898,.73,.544,.285,0):
        z = mid*(1-t)+header[:,2]*t
        y = 1301-.000205*(z+393)**2
        roof.append(xyz(header[:,0]*t,header[:,1]*t**4+y*(1-t**4),z))
    return np.concatenate([lo,np.stack(roof,1)],1)


def press(p,u,v):
    x,y,z = p.T
    # A long shallow hood with a smooth crown inboard of the lights.
    # From the windscreen it dips gently, then rolls down at the front.
    h = 863-.037*(z-848)-.000125*(z-848)**2
    h -= 21*bell((x-483)/131)
    h += 15*bell((x-719)/131)
    y += (h-y)*fade(7.7,12.76,v)*fade(761,1193,z)*fade(930,775,x)
    # Keep a gradual radius on the crown as it turns into the cabin.
    smooth = fade(8.6,10.2,v)*fade(16,13,v)*fade(625,843,z)*fade(1722,1459,z)*fade(650,796,x)
    y += (820+.067*(1071-z)-.000091*(z-1194)**2-.001*(x-803)**2-y)*.48*smooth
    # The sill scoops upwards into the duct behind each door. A return
    # farther out at shoulder level catches a long horizontal highlight.
    x -= 43*fade(656,-684,z)*fade(-991,-666,z)*bell((y-396)/121)*fade(629,761,x)
    x += 11*bell((y-664)/124)*fade(691,823,x)*fade(960,362,z)*fade(-1407,-652,z)
    for axle,edge in ((1275,931),(-1275,961)):
        d = np.hypot(z-axle,np.maximum(0,y-330))-353
        x += (edge-x)*fade(127,26,d)*fade(771,693,y)*fade(720,871,x)
    return p


def zones(p,uv):
    u,v = uv.T
    i = np.where((v>10.9)&(p[:,1]>645),2,np.where((u>6.8)&(u<26.9),1,0))
    return i,{0:{},1:dict(uv=panel_uv),2:dict(uv=deck_uv)}


def controls(car):
    # The Hayate has a two-spoke wheel with two thumb switches on each
    # arm. Rotate the small panels around the dish of each spoke.
    keys = (car.raw[:,18]==car.bone['steer'])&(car.raw[:,17]==car.material['red'])
    points = car.p[keys]*1000
    x,y,z = points.T
    x += np.sign(x)*np.where(y>0,17,47)
    y += np.where(y>0,-30,26)
    z -= 13
    base = len(car.extra)
    m = car.mesh
    m.box([92,0,20],[57,27,9],'black_plastic',bone='steer',mirror=True,inside=True)
    for x0 in [79,105]:
        ring = circle(x0,0,9,9,19)
        m.tube(xyz(ring[:,0],ring[:,1],15.1),1.2,'alu',closed=True,bone='steer',mirror=True,inside=True)
    def angle(p,n):
        sign = np.sign(p[:,0])
        x = p[:,0]-.092*sign
        z = p[:,2]-.020
        c,s = np.cos(.487),np.sin(.487)*sign
        p[:,0],p[:,2] = .092*sign+c*x+s*z,.020-s*x+c*z
        n[:,0],n[:,2] = c*n[:,0]+s*n[:,2],-s*n[:,0]+c*n[:,2]
    p,n = points*.001,car.norm[keys]
    angle(p,n)
    car.p[keys],car.norm[keys] = p,n
    for p,n,_ in car.extra[base:]:
        angle(p,n)


def cabin(b):
    s = b.view('upper',lambda p,uv:p[:,[2,1]],
               (b.sample[:,0]>518)&(b.grid[:,1]>17.44))
    # A thin post divides the door from the little curved quarter pane.
    main = loop([(591,869),(-622,885),(-563,1201),(-394,1225),
                 (-202,1221),(-78,1196),(93,1105),(389,976)],
                [15,14,16,92,76,92,93,82])
    q = loop([(-644,887),(-944,906),(-1027,942),(-1034,1013),
              (-975,1063),(-796,1151),(-590,1199)],[19,44,55,47,37,85,11])
    window(s,main,rubber=17)
    window(s,q,rubber=19)
    pillar = loop([(-612,883),(-663,880),(-602,1201),(-555,1209)],8)
    bead(s,pillar,[(0,-9),(2,5),(5,7)],'black_gloss')
    planar(s,inset(pillar,4),7,'black_plastic')
    b.m.tube(s(np.c_[np.linspace(-634,-575,19),np.linspace(884,1203,19)],8),2.1,
             'rubber',mirror=True)
    seam(s,[(651,858),(-62,1219),(-200,1246),(-487,1240),
            (-736,1195),(-975,1090),(-1064,1021)],r=2.2,bend=83)
    # Mirror neck inclines forwards to join an oval orange cap.
    pad = loop([(660,848),(365,862),(381,948),(430,966)],20)
    bead(s,pad,[(0,-27),(-2,-4),(0,5)],'rubber')
    planar(s,pad,4,'black_plastic')
    planar(s,pad,-27,'lining',inside=True)
    a = 2*np.pi*steps(43)[:-1]
    frame = np.c_[np.cos(a),np.sin(a)]
    frame = np.sign(frame)*np.abs(frame)**.63*[111,56]
    frame[:,1] += .022*frame[:,0]+.00022*frame[:,0]**2
    cast_mirror(s,[480,884],[913,926,480],frame,
                [(.43,79),(.62,72),(.79,57),(.938,31),(.987,9),(1,-7),(.94,-34)],
                arm='paint',yaw=.258)
    # Swept rear window and short hatch lip between the two pedestal feet.
    wind = screen(b,1,816,.54)
    glass = loop([(-669,976),(-623,919),(0,894),(623,919),(669,976),
                  (559,1512),(500,1588),(0,1638),(-500,1588),(-559,1512)],54,14)
    window(wind,glass,front=True,mirror=False,rubber=23,drop=6)
    wipers(wind,[(-590,986),(-58,980)],502)
    hatch = screen(b,-1,-1904,.649)
    rear = loop([(-550,1169),(-518,1097),(-324,1006),(0,986),(324,1006),
                 (518,1097),(550,1169),(543,1516),(490,1686),(333,1732),
                 (0,1748),(-333,1732),(-490,1686),(-543,1516)],
                [71,56,123,136,123,56,71,121,118,123,124,123,118,121])
    window(hatch,rear,mirror=False,rubber=27,drop=6)
    defrost(hatch,np.arange(1084,1711,48),
            lambda y:494-88*fade(1550,1708,y)-99*fade(1159,1084,y))
    seam(hatch,[(0,960),(388,983),(591,1098),(589,1569),
                (514,1727),(357,1760),(0,1777)],r=2.4,bend=99)
    m = b.m
    m.tube(hatch(rounded([(241,1009),(172,1065),(-48,1117)],13),14),9,'black_plastic')
    m.tube(hatch(rounded([(-319,1122),(147,1109)],9),11),7,'black_gloss')
    m.oval(hatch([241,1009],11),[19,14,17],'rubber',sides=13)
    fit(m.car,b,wind,(894,1638,(648,978)),(-1737,913),eye_drop=212,pad_back=0,seat_z=-370)
    cockpit_badges(m.car,wheel=('yellow',-37.6,43))
    controls(m.car)


def flanks(b):
    side,m = b.side(),b.m
    # The door is bowed on both sides. A flush oval latch sits forward
    # of the highest part of the rear shoulder, with a round key barrel.
    seam(side,[(651,858),(686,757),(702,544),(695,337),(638,225),
               (-429,217),(-579,273),(-696,539),(-708,709),(-635,879)],
         r=2.1,bend=[11,54,102,105,67,83,91,144,122,16])
    pocket = loop([(-629,767),(-548,791),(-414,784),
                   (-373,751),(-407,728),(-575,729)],33)
    bezel(side,pocket,21,radius=8,material='black_plastic')
    handle = loop([(-611,763),(-533,781),(-418,775),(-413,749),(-594,748)],16)
    bead(side,handle,[(0,-12),(4,5),(10,9)],'paint')
    planar(side,inset(handle,8),9,'paint')
    m.oval(side([-570,761],11),[6,10,10],'chrome',sides=13,mirror=True)
    # A real cutout behind the door, with a black wire screen and
    # a body-coloured turning vane continuing off the lower sill.
    intake = loop([(-597,307),(-702,320),(-791,369),(-849,467),
                   (-837,542),(-786,565),(-718,527),(-691,409)],
                  [17,55,48,48,39,38,47,53],11)
    bezel(side,intake,87,radius=11,material='paint',inside='black_plastic')
    lattice(side,inset(intake,16),-45,17,1.3,mat='black_gloss')
    t = steps(21)
    z = -688-127*t
    y = 403+20*t+22*t*t
    m.grid(np.stack([side(np.c_[z,y+d],offset) for d,offset in
                     [(-5,-41),(-7,-12),(-4,-2),(2,-1),(6,-13),(5,-40)]],1),
           'black_plastic',mirror=True)
    # Sculpted rocker with its own rolled highlight curving into the inlet.
    z,h = spline([(-590,292),(-451,269),(-292,256),(65,245),
                  (459,253),(640,266)],74).T
    rise = fade(644,425,z)*fade(-591,-438,z)
    m.grid(np.stack([side(np.c_[z,h+i*rise],d*rise-3) for i,d in
                     [(-26,1),(-19,13),(-9,20),(-3,19),(5,12),(21,-1)]],1),
           mirror=True,cap=True)
    # Fuel flap and two small oval side markers. The marker lenses
    # are tucked just below the main reflection across the doors.
    seam(side,[(-1659,713),(-1702,832),(-1883,821),(-1858,651),(-1678,641)],
         2.2,45,mirror=False,closed=True)
    for z,h in [(1751,424),(-1943,452)]:
        slot = rect(z,h,149,43,21)
        bead(side,slot,[(0,-4),(1,5),(5,7)],'black_gloss')
        planar(side,inset(slot,4),6,'gold' if z>0 else 'red')
        planar(side,inset(slot,5),10,'lens_orange' if z>0 else 'lens_red')
    for axle,w,power in [(1275,357,2.1),(-1275,362,2.13)]:
        path = arch(axle,338,w,351,power,13)
        wheel_opening(side,path,14)
        path = path[path[:,1]>209]
        out = unit(np.gradient(path,axis=0))[:,[1,0]]*[1,-1]
        m.grid(np.stack([side(path+out*i,d) for i,d in
                         [(0,-9),(0,2),(4,5),(12,4),(27,-2)]],1),mirror=True)
        m.tube(side(path,1),1.9,'black_plastic',mirror=True)
    hood = b.above(1,582)
    seam(hood,[(0,2037),(339,2022),(464,1856),(629,1472),(678,784),
               (477,895),(0,952)],r=2.4,bend=72)
    seam(hood,[(0,897),(516,855),(637,786)],r=3,bend=56)
    for x in [331,487]:
        m.oval(hood([x,997],4),[15,5,10],'black_plastic',sides=12,mirror=True)


def headlamps(b):
    front = b.end(1)
    # A single flush cover wraps over three independent bowls. Project
    # their outlines along the length of the nose to keep the reflections
    # continuous where the lamps curl round into the fenders.
    lamp = loop([(329,491),(358,557),(451,626),(554,656),(741,679),
                 (858,654),(913,610),(930,538),(901,495),(711,483),(437,478)],
                [32,43,82,74,116,76,45,41,39,71,82],10)
    # Form the back wall in depth, independently of the steep rake
    # of the front glass. Each projector faces along the road.
    front.cut(lamp)
    bead(front,lamp,[(0,0),(4,-4),(8,-13)],'black_plastic')
    rim = inset(lamp,8)
    edge = front(np.vstack([rim,rim[0]]),-12)
    wall = edge.copy()
    wall[:,2] = 1844
    m = b.m
    m.grid(np.stack([edge,edge-[0,0,15],wall],1),'black_gloss',
           shade=[175,113,31],mirror=True)
    mid = [548,572,1840]
    m.grid(np.stack([wall,mid+(wall-mid)*.001],1),'lamp_black',mirror=True,shade=31)
    # One large high beam, a small projector and an outer auxiliary.
    # Stepped silver rims, glass and flutes at the inner corner.
    for x,y,z,rad,yaw,kind in [(475,557,2007,66,.081,'emit_head'),
                               (619,565,1999,58,.161,'emit_head'),
                               (751,563,1949,55,.292,'chrome')]:
        unit = Plane(m,[x,y,z],[1,0,-yaw],[0,1,-.28])
        optic(unit,0,0,rad,rad,8,.99,kind,sides=43)
        q = circle(0,0,rad,rad,41)
        bead(unit,q,[(-5,-93),(-4,-8),(0,1),(4,1),(7,-12)],'black_plastic')
        bead(unit,q,[(4,-15),(6,2),(9,2),(11,-16)],'chrome')
        planar(unit,inset(q,9),lambda a:1+5*bell(np.linalg.norm(a,axis=1)/32),
               'lens',pitch=12)
    slats(front,516,565,np.arange(383,425,8),-9,1.4,'alu',vertical=True)
    slats(front,433,902,[497,502],-9,1.6,'black_plastic')
    planar(front,inset(lamp,13),lambda q:-3+5*bell((q[:,1]-565)/77),
           'lens',pitch=14)
    m.car.s['headlamps'] = [[x,.564,1.999] for x in (.619,-.619)]
    # Small enamel badge on the painted centre of the snout.
    rim = circle(0,563,54,30,31)
    bead(front,rim,[(0,1),(3,7),(6,8),(10,4)],'chrome',False)
    planar(front,inset(rim,7),6,'black_plastic',False)
    mark(front,'crest',0,563,64,43,10,'alu')


def intake(b):
    f,m = b.end(1),b.m
    # Deep central radiator, set back from the single curved mouth.
    mouth = loop([(-534,218),(-557,359),(-526,389),(-226,394),(0,392),
                  (226,394),(526,389),(557,359),(534,218),(451,203),(-451,203)],
                 [43,39,17,68,124,68,17,39,43,47,47],14)
    bezel(f,mouth,144,False,14)
    radiator = Plane(m,[0,302,2100],[1,0,0],[0,1,-.068])
    planar(radiator,rect(0,0,1052,216,8),-34,'black_plastic',False)
    slats(radiator,-471,471,np.arange(-96,95,11),-17,3.8,'steel',False)
    slats(radiator,-109,108,[454,473,496],-11,8,'alu',vertical=True)
    slats(radiator,-92,94,[91,312],-22,5,'black_plastic',vertical=True)
    # Single black support bar arches out towards the lower lip.
    u = np.linspace(0,543,48)
    m.grid(np.stack([f(np.c_[u,289+u*u*.000036+y],d) for y,d in
                     [(-8,-57),(-11,-9),(-7,-3),(8,-4),(9,-27),(7,-57)]],1),
           'black_plastic',mirror=True)
    # Compound corner aperture. Mount the turn signal in the upper
    # eyebrow of the duct instead of filling the hole with painted trim.
    cheek = loop([(634,208),(661,293),(685,392),(716,411),(916,415),
                  (971,388),(961,319),(887,246),(773,209)],
                 [27,64,37,17,47,33,50,59,46],12)
    bezel(f,cheek,97,radius=12,inside='black_plastic')
    mesh = loop([(648,225),(668,284),(687,337),(945,339),
                 (934,311),(870,252),(768,220)],21,12)
    lattice(f,mesh,-16,19,1.65,mat='black_plastic')
    turn = loop([(698,347),(712,398),(931,403),(951,359),(921,336),(709,332)],
                [24,19,29,25,24,17],10)
    bead(f,turn,[(0,-49),(1,-7),(4,1),(11,4),(16,-16)],'black_gloss')
    optic(f,781,366,66,23,10,.4,'gold')
    optic(f,884,367,41,24,11,.5,'chrome')
    slats(f,347,391,np.arange(729,928,8),-4,1.2,'lens',vertical=True)
    planar(f,inset(turn,8),1,'lens',pitch=12)
    # Separation lines start beside the inner tips of the glass.
    seam(f,[(327,467),(632,462),(955,473),(1336,508)],r=2.2,bend=83)
    seam(f,[(0,177),(509,181),(728,181),(1069,231),(1292,317)],r=2,bend=56)


def stern(b):
    r,m = b.end(-1),b.m
    # Separate clear covers. Four round wells run from the white reverse
    # lamp to the amber outboard indicator. Two red faces in the middle.
    outline = loop([(246,663),(247,728),(305,802),(392,824),(773,827),
                    (867,808),(925,753),(938,700),(895,661),(731,649),(325,649)],
                   [26,35,48,58,98,61,44,33,36,49,42],12)
    r.cut(outline)
    bead(r,outline,[(0,0),(4,-4),(7,-11),(11,-9),(16,-14)],'black_plastic')
    lip = inset(outline,14)
    edge = r(np.vstack([lip,lip[0]]),-12)
    wall = edge.copy()
    wall[:,2] = -1948
    m.grid(np.stack([edge,edge+[0,0,21],wall],1),'black_plastic',
           shade=[183,122,29],mirror=True,flip=True)
    mid = [547,728,-1944]
    m.grid(np.stack([wall,mid+(wall-mid)*.001],1),'lamp_black',mirror=True,shade=31,flip=True)
    # Aim each barrel separately, keeping all four round behind the
    # curved cover. The outboard indicator points slightly outwards.
    for x,y,z,radius,yaw,kind in [
            (348,731,-2168,60,.082,'chrome'),(489,737,-2146,69,.158,'emit_brake'),
            (628,737,-2116,68,.22,'emit_brake'),(761,735,-2062,63,.374,'gold')]:
        unit = Plane(m,[x,y,z],[-1,0,-yaw],[0,1,.214])
        rim = circle(0,0,radius,radius,44)
        bead(unit,rim,[(-1,-115),(-1,-19),(1,-12)],'black_plastic')
        bead(unit,rim,[(0,-18),(3,-5),(8,-8),(15,-33)],'steel')
        if kind=='emit_brake':
            # Domed concentric reflectors behind the tinted lenses.
            bead(unit,rim,[(8,-11),(14,-6),(25,-7),(29,-14)],'emit_tail')
            planar(unit,inset(rim,29),-10,'emit_brake')
            planar(unit,inset(rim,7),lambda a:2+6*bell(np.linalg.norm(a,axis=1)/56),
                   'lens_red',pitch=13)
        else:
            optic(unit,0,0,radius-6,radius-6,9,1,kind)
            planar(unit,inset(rim,8),-2,'lens' if kind=='chrome' else 'lens_orange',pitch=12)
        for t in (.37,.66):
            ring = circle(0,0,t*radius,t*radius,37)
            m.tube(unit(ring,1),1.3,'lens',closed=True,sides=5,mirror=True)
    planar(r,inset(outline,11),1,'lens',pitch=13)
    # The tall rear stop light sits in a small eyebrow below the glass.
    pad = rect(0,913,366,41,20,10)
    bead(r,pad,[(0,-5),(2,5),(5,7)],'black_gloss',False)
    planar(r,inset(pad,5),6,'red',False)
    planar(r,rect(101,913,139,22,9),9,'emit_brake')
    planar(r,inset(pad,6),11,'lens_red',False,pitch=11)
    mark(r,'crest',0,815,84,59,7,'alu')
    mark(r,'brand',425,863,177,28,5,'alu')
    mark(r,'model',-409,865,238,37,6,'chrome')
    seam(r,[(0,742),(114,745),(260,752)],2.3,bend=44)
    seam(r,[(0,632),(546,631),(920,627),(977,593),(916,315),(1033,177)],2.1,bend=61)
    # Rounded plate pocket, thick painted bumper and a recessed black
    # lower edge. The exhaust exits below the driver's side.
    slot = loop([(-414,408),(-424,548),(-395,591),(-278,600),(278,600),
                 (395,591),(424,548),(414,408),(375,356),(-375,356)],41)
    bezel(r,slot,106,False,21)
    planar(r,inset(slot,24),-92,'paint',False)
    plate = Plane(m,[0,473,-2204],[1,0,0],[0,1,-.039])
    m.box([0,474,-2176],[361,162,63],'black_plastic')
    register(plate,0,0,335,163,-7)
    m.box([221,562,-2177],[82,21,63],'black_plastic',mirror=True)
    m.box([221,554,-2177],[63,7,48],'alu',mirror=True)
    # Turn the bumper under along a shallow arc. The painted hem has
    # a tight highlight over a deeply shadowed lower valance.
    mouth = rounded([(0,302),(449,303),(682,315),(806,291),
                     (929,236),(972,177)],42,13)
    uv = r.locate(mouth)
    uv[-1,1] = 0
    b.punch(np.vstack([uv,uv[-1]-[0,1],uv[0]-[0,7]]))
    p = b.at(uv)
    for h in (8,21,34):
        b.trace(r.locate(mouth+[0,h]))
    # Follow the bumper's own radius, fading the bevel into the corner.
    start = fade(863,611,p[:,0])
    z = p[:,2]
    base = p+xyz(-7*(1-start),-10,23)
    m.grid(np.stack([p,p+xyz(0,-6,3),p+xyz(-3,-8,9),base],1),
           mirror=True,shade=[201,226,194,88])
    for sign in (-1,1):
        # The outlet is on the left only. Carry the far half of the
        # lower valance all the way down into the carbon floor.
        x = sign*p[:,0]*.965
        h = 183+5*fade(677,871,np.abs(x))
        h += 98*bell((x-604)/126)
        line = xyz(x,h,z+57)
        bottom = xyz(.976*x,139+26*fade(421,779,abs(x)),z+212)
        m.grid(np.stack([base*[sign,1,1],line,line+[0,-7,42],bottom],1),
               'black_plastic',flip=sign<0,shade=[85,133,109,48])
    tip(m.car,604,201,-2298,72,slash=.067)
    m.oval([606,209,-1956],[102,83,215],'pipe',power=.57,shade=114)


def loop_wing(b):
    # A single moulding, swept from the centre of the airfoil around
    # a tight elliptical bend, then fanned out into a broad swept foot.
    # Each section gives X, Y, leading Z, trailing Z and half thickness.
    meridian = np.array([
        (0,1244,-1801,-2044,29),(246,1241,-1804,-2042,30),
        (475,1233,-1818,-2048,33),(606,1221,-1834,-2056,36),
        (663,1206,-1843,-2063,38),(694,1183,-1845,-2064,38),
        (711,1150,-1838,-2059,36),(717,1118,-1824,-2050,35),
        (722,1069,-1786,-2036,34),(723,1017,-1729,-2019,36),
        (722,978,-1669,-2005,41),(723,951,-1611,-1997,47),
        (725,934,-1559,-1990,55),(727,902,-1498,-1981,69),
        (728,857,-1485,-1960,86)],float)
    # Use arc length in elevation. A mirrored extension gives a continuous
    # tangent over the centre and a common normal at the median plane.
    ab = meridian[:,:2]
    s = np.r_[0,np.cumsum(np.linalg.norm(np.diff(ab,axis=0),axis=1))]
    path = CubicSpline(np.r_[-s[:0:-1],s],np.vstack([
        meridian[:0:-1]*[-1,1,1,1,1],meridian]))
    t = np.r_[np.linspace(0,s[3],22,endpoint=False),np.linspace(s[3],s[-1],45)]
    x,y,aft_lead,aft_tip,r = path(t).T
    normal = unit(path(t,1)[:,:2])[:,[1,0]]*[-1,1]
    theta = 2*np.pi*steps(37)
    c = np.cos(theta)
    blade = fade(1053,1210,y)
    offset = np.sin(theta)*r[:,None]*(1+(.09+.34*blade[:,None])*c)
    offset += (1-c*c)*blade[:,None]*2.8
    # Leading edge sits a little lower than the thin trailing edge.
    offset -= 15*c*blade[:,None]
    z = ((aft_lead+aft_tip)[:,None]+(aft_lead-aft_tip)[:,None]*c)*.5
    b.m.grid(xyz(x[:,None]+normal[:,0,None]*offset,
                 y[:,None]+normal[:,1,None]*offset,z),mirror=True)


def floor(b):
    # Painted rolled lower lip with small scoops moulded into the corners.
    m = b.m
    arc = spline([(0,2239),(395,2218),(666,2164),(801,2096),
                  (880,1996),(916,1863),(933,1646)],90)
    path = np.vstack([arc[:0:-1]*[-1,1],arc])
    def curb(d,h):
        x,z = path.T
        return xyz(x*(1+d/924),h+.000015*x*x,z+d*fade(1600,2169,z))
    profile = [(-126,205),(-107,126),(-28,122),(-8,127),(-2,135),
               (-4,144),(-21,153),(-39,184),(-74,196),(-126,205)]
    m.grid(np.stack([curb(d,h) for d,h in profile],1),
           shade=[51,77,164,203,244,234,216,180,112,51],cap=True)
    m.grid(np.stack([curb(d,h) for d,h in
                     [(-164,138),(-117,104),(1,102),(29,106),(34,117),
                      (30,126),(10,132),(-11,132),(-103,143),(-164,138)]],1),'carbon',cap=True,
           shade=[54,83,115,196,234,252,242,212,97,54])
    z = np.linspace(-896,909,107)
    x = 861+88*fade(-720,-886,z)+72*fade(758,901,z)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-81,253),(-27,246),(-6,218),(3,184),(0,156),
                      (-13,142),(-87,149),(-81,253)]],1),mirror=True,cap=True)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-99,143),(-86,113),(1,114),(12,123),(8,136),
                      (-9,146),(-26,152),(-99,143)]],1),
           'carbon',mirror=True,cap=True,shade=[54,89,138,237,221,167,92,54])
    for w,end in [(934,909),(953,-898)]:
        m.box([w-92,181,end],[179,133,14],'rubber',shade=64,mirror=True)
    m.box([834,182,1643],[183,129,12],'black_plastic',shade=64,mirror=True)
    x = np.linspace(-847,847,57)
    m.grid(np.stack([xyz(x,h,z+x*x*.00023) for z,h in
                     [(-1071,149),(-1584,131),(-1834,141),
                      (-2079,200),(-2116,237),(-2011,291)]],1),'carbon',
           shade=[53,74,114,169,135,69])
    floorpan(m.car,699,2118,-1615)


def build(car):
    b = Patch(car.mesh,cage(),press,34)
    cabin(b)
    flanks(b)
    headlamps(b)
    intake(b)
    stern(b)
    loop_wing(b)
    floor(b)
    b.draw(zones)
    measure(car,b,1278)
