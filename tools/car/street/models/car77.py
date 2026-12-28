"""77 · Benton Big Bend. Two-seat V8 track coupe.

The proportions come from a Viper GTS. The car is shaped around a long
front clamshell, curved air exits, very wide sill boxes and two roof domes.
A separate adjustable track wing sits above the kicked-up boot lid.
"""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from mesh import xyz, fade, steps, bell, unit, loop, circle, rect, rounded
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv, apron_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, lattice, wing_section, upright


PLAN = [(2263,0),(2256,193),(2236,403),(2194,607),(2122,771),
        (2023,883),(1861,943),(1672,965),(1518,977),(1390,977),
        (1195,965),(985,943),(788,917),(579,886),(339,857),(121,846),
        (-102,849),(-311,857),(-547,873),(-759,909),(-971,962),
        (-1183,991),(-1390,1003),(-1616,994),(-1800,982),(-1966,966),
        (-2107,930),(-2229,853),(-2322,732),(-2388,552),(-2426,361),
        (-2444,161),(-2448,0)]
BEAK = [(171,97),(180,21),(222,3),(274,37),(347,42),(411,19),(439,-2),
        (501,9),(557,56),(601,108),(636,182),(674,268)]
SNOUT = [(175,108),(183,32),(225,24),(266,26),(331,11),(415,0),(492,1),
         (541,11),(617,18),(665,32),(696,59),(718,96)]
FRONT = [(176,79),(201,24),(283,13),(321,4),(355,19),(437,22),(535,3),
         (607,0),(697,7),(773,26),(825,57),(841,103)]
WAIST = [(172,82),(202,16),(278,-9),(312,0),(355,51),(449,49),(560,33),
         (620,2),(738,0),(797,14),(836,43),(854,88)]
SHOULDER = [(250,132),(266,47),(312,12),(437,9),(559,2),(620,-5),
            (712,0),(826,16),(911,42),(947,72),(966,95),(979,147)]
TAIL = [(251,273),(308,140),(382,48),(473,0),(514,10),(542,83),
        (574,174),(708,199),(810,213),(856,187),(960,110),(994,172)]


def cage():
    lo = sweep(PLAN,[(0,BEAK),(3,BEAK),(6,SNOUT),(9,FRONT),(11,FRONT),
                     (14,WAIST),(18,WAIST),(22,SHOULDER),(25,SHOULDER),
                     (29,TAIL),(32,TAIL)])
    k = np.arange(33)
    rim = lo[:,-1]
    rim[5:26,0] = [703,823,858,887,906,899,876,855,831,810,798,798,
                    803,813,826,844,855,861,864,852,841]
    rim[5:26,1] = [692,751,794,819,839,847,846,835,819,811,810,822,
                    835,859,885,914,931,948,957,971,975]
    for j,d,h in [(1,41,20),(2,67,61)]:
        lo[5:26,-1-j,0] = np.minimum(np.array(PLAN)[5:26,1]-5,rim[5:26,0]+d)
        lo[5:26,-1-j,1] = rim[5:26,1]-h
    def line(table):
        return PchipInterpolator([q[0] for q in table],rail([q[1:] for q in table]))(k)
    base = line([(0,654,0,882),(2,613,316,876),(4,507,552,860),(6,316,698,857),
                 (8,182,731,859),(12,-126,744,872),(17,-568,756,911),
                 (20,-904,764,938),(22,-1187,769,957),(24,-1447,728,967),
                 (26,-1664,633,970),(28,-1828,487,970),(30,-1913,269,972),
                 (32,-1936,0,972)])
    head = line([(0,-231,0,1241),(2,-248,261,1235),(4,-295,458,1222),
                 (6,-393,564,1208),(9,-503,583,1217),(14,-716,586,1221),
                 (18,-873,581,1214),(21,-973,565,1203),(24,-1088,511,1195),
                 (26,-1148,458,1194),(28,-1195,339,1199),(32,-1221,0,1207)])
    # The upper wings crest above the centre of the clamshell at the
    # wheel axis and the back of the door. Deep valleys run along the hood.
    control = []
    high = CubicSpline([268,660,905,1356,1685,1928,2222],
                       [862,879,882,857,794,713,620])
    for t in (.16,.35,.64,.9):
        r = rim+(base-rim)*t
        x,y,z = r.T
        f = fade(168,784,z)
        dz = high(z)-28*bell((x-558)/140)+21*bell(x/259)
        y[:] += (dz-y)*f
        y[:] += 5*fade(-1406,-1960,z)*np.sin(t*np.pi)
        # Interpolate at fixed longitudinal distance through the pinch.
        # The cowl is well aft of the front fender, so interpolating
        # corresponding knots alone would make the skin double back.
        w = fade(6,9,k)*fade(25,21,k)
        outside = np.interp(z,rim[::-1,2],rim[::-1,0])
        x[:] = x*(1-w)+w*(outside-t*np.interp(z,[-1670,-971,-568,-154,251,620,1148],
                                                [98,77,57,51,74,114,139]))
        x[:] -= 25*fade(615,1370,z)*fade(468,726,x)*t
        width = fade(-1483,-1090,z)*fade(895,321,z)
        trim = np.interp(z,rim[::-1,2],rim[::-1,1])
        y[:] += ((1-t)*trim+t*np.interp(z,[-1370,-900,-53,310,670],[963,941,864,858,884])-y)*width
        control.append(r)
    for t in (0,.09,.38,.76,.95,1):
        p = base+(head-base)*t
        k1 = np.sin(np.pi*t)
        p += xyz(19*k1*fade(1,7,k)*fade(31,24,k),
                 k1*(19*fade(10,4,k)+9*fade(20,25,k)),
                 k1*(26*fade(10,5,k)-14*fade(24,28,k)))
        control.append(p)
    # Twin longitudinal humps provide helmet room without raising the
    # leading edge or the narrow central channel.
    mid = np.interp(k,[0,3,7,18,24,28,32],[-321,-351,-492,-798,-994,-1084,-1138])
    for t in (.92,.72,.53,.27,0):
        z = mid+(head[:,2]-mid)*t
        x = head[:,0]*t
        top = 1280-.000104*(z+621)**2
        y = head[:,1]*t**3+top*(1-t**3)
        y += (36*bell((x-342)/198)-8*bell(x/118))*fade(-201,-487,z)*fade(-1268,-977,z)
        control.append(xyz(x,y,z))
    return np.concatenate([lo,np.stack(control,1)],1)


def roll(p,u,v):
    x,y,z = p.T
    f = fade(618,813,x)
    # Bulging clamshell and haunches fall into a pinched waist. The cut in
    # the side follows the tangent to the arch on the trailing side.
    for axle,peak in [(1390,1004),(-1390,1017)]:
        d = np.hypot(z-axle,np.maximum(0,y-345))-372
        w = fade(251,10,d)*fade(867,755,y)*fade(13.9,10.7,v)
        x += f*(peak-18*fade(11,86,d)-.108*np.maximum(d,0)-x)*w
    t = fade(1052,691,z)*fade(-954,-520,z)
    x -= f*32*t*bell((y-413)/95)
    x += 38*f*fade(-431,-1210,z)*fade(-1821,-1470,z)*bell((y-778)/147)
    # Sweep the tail upwards at the edges of the back panel.
    y += 42*fade(-1750,-2033,z)*fade(701,929,y)*fade(803,442,x)
    y += 38*fade(-1630,-1957,z)*fade(467,264,y)*fade(396,772,x)
    return p


def zones(p,uv):
    u,v = uv.T
    area = np.where((v>10.9)&(p[:,1]>589),1,np.where((u<6)|(u>26),2,0))
    return area,{0:dict(uv=side_graphic),1:dict(uv=deck_uv),2:dict(uv=end_graphic)}


def end_graphic(p,sign):
    # Twin stripes across the nose and the sharp upsweep at the tail.
    a = p.copy()
    a[:,0] = np.clip(a[:,0],-385,385)
    return apron_uv(a,sign)


def side_graphic(p,sign):
    a = p.copy()
    a[:,2] = p[:,2]*1.17+222
    return panel_uv(a,sign)


def glass(b):
    s = b.view('helmet',lambda p,uv:p[:,[2,1]],
               (b.sample[:,0]>481)&(b.grid[:,1]>15.47)&(b.grid[:,0]<24))
    opening = loop([(262,880),(-991,966),(-919,1152),(-842,1185),
                    (-693,1207),(-468,1204),(-324,1163),(-97,1072),(125,952)],
                   [19,28,69,55,80,74,68,67,48])
    window(s,opening,rubber=17)
    front = screen(b,1,640,.47)
    q = loop([(-687,971),(-591,912),(0,895),(591,912),(687,971),
              (606,1377),(552,1568),(466,1614),(0,1640),
              (-466,1614),(-552,1568),(-606,1377)],60)
    window(front,q,front=True,mirror=False,rubber=17,drop=4)
    wipers(front,[(-552,968),(-26,979)],531)
    hatch = screen(b,-1,-1902,.59)
    back = loop([(-551,1239),(-506,1139),(-299,1052),(0,1028),
                 (299,1052),(506,1139),(551,1239),(493,1461),
                 (364,1551),(0,1588),(-364,1551),(-493,1461)],80)
    window(hatch,back,mirror=False,rubber=22,drop=4)
    defrost(hatch,np.arange(1080,1521,53),lambda y:np.interp(y,[1080,1190,1380,1519],[259,456,469,336]))
    fit(b.m.car,b,front,(897,1638,(667,985)),(-1576,932),
        eye_drop=240,pad_back=0,seat_z=-526)
    b.m.car.s['bonnetCam'] = [0,1.08,1.048]
    base = loop([(278,844),(78,880),(151,934)],15)
    planar(s,base,3,'black_gloss')
    planar(s,base,-18,'lining',inside=True,shade=68)
    rim = loop([(-97,-55),(-108,6),(-77,54),(1,71),(96,51),(115,9),(84,-51)],38)
    cast_mirror(s,[187,878],[914,934,138],rim,
                [(.02,105),(.58,85),(.91,58),(1,23),(.96,-18),(.89,-35)],arm='paint',yaw=.32)
    b.m.oval(s([187,878],-4),[47,34,71],'paint',mirror=True,power=.72)
    # The fuel cap sits high in the sail rather than in a door or quarter.
    cap = circle(-1240,1051,84,69,54)
    planar(s,cap,3,'black_gloss',False)
    bead(s,cap,[(3,4),(8,12),(21,14),(25,7)],'chrome',False)
    planar(s,inset(cap,22),8,'steel',False)
    for a in 2*np.pi*steps(9)[:-1]:
        b.m.oval(s([-1240+72*np.cos(a),1051+58*np.sin(a)],14),[2,4,4],
                 'black_plastic',sides=9)


def door(b):
    s,m = b.side(),b.m
    # Deep swept scallops. The door undercut terminates in an actual
    # air passage aft of each front wheel, not an appliqué on the paint.
    shape = loop([(388,327),(511,325),(551,424),(563,507),(533,606),
                  (464,682),(315,761),(153,804),(290,706),(370,614),
                  (397,522),(402,443)], [13,20,28,46,38,51,54,24,32,41,38,32])
    bezel(s,shape,128,radius=7,inside='black_plastic')
    bead(s,shape,[(6,-11),(11,-21),(14,-94)],'black_gloss')
    lattice(s,inset(shape,10),-96,26,2)
    seam(s,[(205,867),(127,818),(238,716),(349,596),(378,478),
            (352,327),(-654,325),(-879,695),(-988,949)],bend=52)
    # Recessed door release ahead of the mirror-black pillar.
    q = loop([(-983,977),(-902,981),(-935,1097)],14)
    v = b.views['helmet']
    planar(v,q,3,'black_gloss')
    m.oval(v([-948,1009],6),[9,15,28],'black_plastic',power=.52,mirror=True)
    m.oval(v([-948,1011],13),[4,6,18],'chrome',power=.52,mirror=True)
    # Long rocker pods return into each wheel arch. The outer wall is
    # blended out at the centre of the door to accentuate the hips.
    z = np.linspace(-1001,1003,86)
    w = 884+104*(abs(z)/1003)**2.1
    rows = [xyz(w+x,h+17*fade(-588,-1033,z),z) for x,h in
            [(-159,333),(-71,338),(-19,322),(5,276),(7,206),
             (0,167),(-23,143),(-144,145)]]
    m.grid(np.stack(rows,1),mirror=True,cap=True)
    m.grid(np.stack([xyz(w+x,h,z) for x,h in [(-151,158),(-135,122),
                  (1,119),(12,128),(6,143),(-33,153),(-151,158)]],1),
           'carbon',mirror=True,cap=True,shade=[62,124,165,241,222,128,64])
    # Thin shadow line where the outer pod meets the paint.
    m.seam(xyz(w-23,324+17*fade(-588,-1033,z),z),2.2,mirror=True)
    for z0 in (351,-657):
        p = s([z0,327])
        end = [869+104*abs(z0/1003)**2,324,z0]
        m.seam(np.linspace(p,end,15),2.2,mirror=True)


def snake_eyes(b):
    f,m = b.end(1),b.m
    # One flowing lens set high in each fender. Reflectors sit on a tilted
    # bulkhead, and the clear cover meets the nose flush.
    q = loop([(293,562),(388,601),(608,676),(802,691),(976,657),
              (997,597),(911,562),(658,550),(389,549)],
             [52,46,67,82,49,32,41,59,48])
    f.cut(q)
    bead(f,q,[(0,0),(4,-1),(7,-5)],'paint')
    bead(f,q,[(6,-5),(9,-5),(14,-11)],'black_gloss')
    ring = f(inset(q,12),-8)
    ring = np.vstack([ring,ring[0]])
    back = ring.copy()
    back[:,2] = 1843-.13*(back[:,0]-611)
    m.grid(np.stack([ring,back],1),'lamp_black',mirror=True,shade=[133,39])
    # Three distinct optical axes inside each recess. A single sloping
    # cover ties them together without shearing the round reflector rims.
    main = Plane(m,[662,614,1937],[1,0,-.17],[0,1,-.28])
    corner = Plane(m,[787,614,1916],[.88,0,-.49],[0,1,-.34])
    inner = Plane(m,[513,596,2008],[1,0,-.20],[0,1,-.26])
    planar(main,rect(-64,5,604,164,9),-101,'lamp_black',shade=51)
    optic(inner,0,0,65,32,1,.75)
    optic(main,0,0,62,54,1)
    optic(corner,0,0,53,43,4,light='chrome')
    planar(f,inset(q,10),-4,'lens',pitch=13)
    m.car.s['headlamps'] = [[.662,.614,1.94],[-.662,.614,1.94]]
    # Lateral amber turn signal and lower recessed round driving lamp.
    amber = rect(1052,420,118,61,28)
    bezel(f,amber,23,radius=5)
    planar(f,inset(amber,7),-5,'gold')
    planar(f,inset(amber,5),-2,'lens_orange')
    lamp = circle(729,342,132,107,56)
    bezel(f,lamp,77,radius=14)
    bead(f,lamp,[(12,-14),(17,-11),(22,-13),(25,-32)],'black_plastic')
    fog = Plane(m,[675,339,2076],[1,0,-.31],[0,1,-.09])
    optic(fog,0,0,86,80,2,light='chrome',sides=42)
    slats(fog,-59,59,np.arange(-50,51,12),-2,1.7,'steel',vertical=True)
    planar(f,inset(lamp,21),-9,'lens')
    # Four ducts share the divided front mouth. The crossed ribs continue
    # the stripes over their rounded edges.
    for j in (0,1):
        ya,yb = [(213,314),(335,433)][j]
        mouth = loop([(21,ya),(482,ya+4),(538,ya+22),(541,yb-16),
                      (462,yb-4),(22,yb)],24,14)
        bezel(f,mouth,99,radius=8,material='black_plastic')
        bead(f,mouth,[(0,0),(6,1),(9,-5),(12,-23)],'paint',uv=end_graphic)
        lattice(f,inset(mouth,15),-42,18,1.9,mat='black_gloss')
        # A vertical back wall is visible behind the sloping lower aperture.
        b.m.box([264,(ya+yb)/2,2070],[554,119,38],'black_plastic',mirror=True,shade=46)
    seam(f,[(0,536),(295,551),(901,548),(1182,540),(1255,519)],2.3,25)
    mark(f,'crest',0,494,61,51,6,'chrome')


def clamshell(b):
    top = b.above(1,484)
    # Centre NACA-style intake, a full width clamshell return and the
    # rows of heat extraction louvres centred above the front tyres.
    duct = loop([(-142,1499),(-155,1419),(155,1419),(142,1499),
                 (55,1716),(-55,1716)],[24,28,28,24,20,20])
    bezel(top,duct,58,False,12,material='black_plastic')
    bead(top,duct,[(0,0),(6,-1),(10,-8)],'paint',False,uv=deck_uv)
    lattice(top,inset(duct,14),-38,17,1.8,False,mat='black_gloss')
    z = np.linspace(1446,1695,22)[:,None]
    x = np.linspace(-1,1,16)*(142-(z-1446)*.409)
    bed = top(np.stack(np.broadcast_arrays(x,z),axis=-1),-44+.155*(z-1446))
    b.m.grid(bed,uv=deck_uv,shade=171)
    slats(top,-127,127,[1449],-18,5,'black_gloss',False)
    outlet = loop([(525,1160),(739,1092),(755,1404),(538,1524)],35)
    bezel(top,outlet,35,radius=10)
    for z in np.arange(1189,1490,53):
        x = np.linspace(544,726,16)
        p = top(np.c_[x,z-.363*(x-549)])
        b.m.grid(np.stack([p+[0,h,w] for w,h in
                          [(16,-27),(7,2),(0,4),(-30,-6),(-28,-26)]],1),
                 'paint',mirror=True)
    seam(top,[(0,701),(409,649),(552,533),(708,316)],bend=54)
    joint(b,[(top,708,316),(b.side(),224,869),(b.side(),205,867)],2.2)


def kamm(b):
    rear,m = b.end(-1),b.m
    # The boot panel rolls around a thin red lens. Separate amber and
    # reversing lights sit beneath, clean of the horizontal brake strips.
    q = loop([(308,718),(388,792),(621,842),(803,843),(977,811),
              (1044,748),(955,701),(533,683),(321,686)],47)
    bezel(rear,q,70,radius=8)
    bead(rear,q,[(9,-12),(13,-5),(19,-14),(23,-22)],'lamp_black')
    red = inset(q,23)
    bead(rear,red,[(0,-21),(6,-13),(13,-13),(16,-20)],'emit_tail')
    planar(rear,inset(red,15),-22,'emit_brake')
    for y in [739,762]:
        slats(rear,451,899,[y],-13,1.4,'lens_red')
    planar(rear,inset(q,12),-5,'lens_red',pitch=17)
    aux = loop([(353,576),(658,594),(742,616),(711,648),(373,639)],24)
    bezel(rear,aux,40,radius=6)
    optic(rear,436,609,65,21,10,.4,'chrome')
    optic(rear,615,617,85,22,10,.5,'gold')
    planar(rear,inset(aux,7),-5,'lens')
    planar(rear,loop([(526,592),(667,601),(731,616),(699,640),(526,636)],12),-3,'lens_orange')
    well = loop([(-285,596),(-276,808),(-238,841),(238,841),(276,808),(285,596)],26)
    bezel(rear,well,92,False,16,inside='black_plastic')
    holder = Plane(m,[0,706,-2184],[1,0,0],[0,1,.05])
    register(holder,0,0,400,141)
    mark(rear,'brand',0,882,228,39,7)
    seam(rear,[(0,543),(304,548),(745,559),(947,549),(1166,515),(1341,519)],
         r=2.35,bend=44,offset=2.1)
    seam(rear,[(1006,546),(1067,621),(1115,773),(1082,883),(1016,951)],bend=52)
    boot = b.above(-1,1165)
    joint(b,[(rear,1016,951),(rear,999,967),(boot,777,-1998),(boot,657,-1945)],2.3)
    seam(boot,[(657,-1945),(555,-1855),(435,-1816),(0,-1926)],bend=73)
    # Centre exhaust pocket below the crossed stripes.
    opening = loop([(-223,304),(-190,383),(-157,391),(157,391),(190,383),(223,304)],25)
    bezel(rear,opening,121,False,8,material='black_plastic')
    for x in (-64,64):
        tip(m.car,x,328,-2441,54)
    # Roll back into the plane of the bumper on both sides.
    blackout = loop([(323,352),(785,341),(823,381),(771,401),(356,402)],16)
    planar(rear,blackout,2,'black_plastic',shade=67)
    slats(rear,355,779,[376],6,4,'black_gloss')


def aero(b):
    m = b.m
    # Machined supports and a separate carbon wing high above the kick-up.
    plate = loop([(-1900,976),(-2054,1064),(-2164,1192),
                  (-2300,1207),(-2203,1008),(-2040,932)],23)
    upright(m,plate,[(551,.97,0,0),(557,1,0,0),(581,1,0,0),(587,.97,0,0)],'black_gloss')
    top = b.above(-1,1740)
    pad = rect(568,-2045,104,181,14)
    bead(top,pad,[(0,-9),(1,4),(4,9)],'carbon')
    planar(top,inset(pad,3),9,'carbon',pitch=13)
    for z in (-1988,-2101):
        for x in (534,604):
            p = top([x,z])
            m.tube([p+[0,8,0],p+[0,19,0]],5,'chrome',mirror=True)
    m.box([569,1195,-2228],[76,42,192],'black_gloss',mirror=True)
    wing_section(m,934,loop([(-131,26),(-98,29),(-13,10),(84,-1),
                                (125,-9),(132,-24),(87,-33),(0,-31),(-101,-4)],9,11)[::-1],
                 lambda t:1213+11*t*t,lambda t:-2278+100*t*t,mat='carbon')
    cheek = loop([(-2351,1205),(-2303,1284),(-2087,1297),(-1991,1186),
                  (-2063,1118),(-2327,1145)],18)
    upright(m,cheek,[(927,.99,0,0),(936,1,0,0)],'carbon')
    for z in (-2078,-2251):
        m.oval([938,1221,z],[5,7,7],'chrome',mirror=True,sides=12)
    # The low tray follows the complete curved outline. Taper it back up
    # at the arch to prevent a protruding tip at full steering lock.
    valance(b,0,6.38,[(-104,5),(-87,-51),(71,-54),(101,-45),
                       (102,-33),(83,-26),(18,1),(-104,5)],taper=80,
            shade=[64,94,189,239,247,205,124,80])
    for x,z in [(289,2246),(721,2134)]:
        m.tube([[x,153,z+60],[x,209,z-27]],6,'steel',mirror=True)
    x = np.linspace(-637,637,59)
    m.grid(np.stack([xyz(x,h,z+x*x*.00043) for h,z in
                     [(143,-1493),(151,-1877),(267,-2207),(314,-2309),(334,-2162)]],1),
           'carbon',shade=95)
    m.grid(np.stack([xyz(x,h,z+x*x*.00039) for h,z in
                     [(136,-1810),(171,-1972),(227,-2154),(291,-2330)]],1),
           'black_plastic',shade=67)
    for x in [201,397,581]:
        p = np.linspace(-2275+x*x*.00047,-1811,21)
        bottom = 144+.251*(-p-1811)
        m.grid(np.stack([xyz(x+d,bottom+h,p) for d,h in
                         [(-4,130),(-4,1),(4,1),(4,130)]],1),'black_plastic',mirror=True,shade=72)
    floorpan(m.car,652,2036,-1638)


def build(car):
    b = Patch(car.mesh,cage(),roll,36)
    for z in [1390,-1390]:
        wheel_opening(b.side(),arch(z,346,375,373,2.05,9))
    glass(b)
    door(b)
    snake_eyes(b)
    clamshell(b)
    kamm(b)
    aero(b)
    b.draw(zones)
    measure(car,b,1298)
