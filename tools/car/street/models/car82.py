"""82 · Causse Pique, 1993 Nürburg station shuttle.

A small French hot hatch with a red pinstripe inside a charcoal moulding.
The stubby nose, steep face, low waist, near-vertical B pillar and paired
inserts in the thick C pillar are inspired by the 205 GTI. The 16-valve
installation gets wider arches and a chin with recessed driving lights.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from mesh import xyz, fade, steps, unit, loop, circle, rect, rounded
from splines import Patch, sweep, rail, spline, panel_uv, deck_uv, apron_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, wing_section, upright


PLAN = [
    (1905,0),(1901,273),(1888,529),(1861,734),(1841,820),(1795,856),
    (1695,865),(1510,866),(1245,868),(914,866),(773,851),(486,829),
    (0,830),(-379,828),(-728,838),(-875,858),(-1060,863),(-1245,865),
    (-1487,860),(-1613,849),(-1698,823),(-1743,773),(-1762,687),
    (-1779,461),(-1789,234),(-1793,0)]
FRONT = [(176,123),(188,78),(209,77),(282,39),(350,44),(380,48),(388,15),
         (451,11),(488,22),(513,50),(546,74),(687,125),(714,137),(737,172)]
SIDE = [(194,78),(211,36),(260,21),(293,19),(372,12),(389,6),(420,4),
        (470,5),(486,11),(502,3),(624,-1),(741,7),(798,16),(835,36)]
TAIL = [(233,147),(253,64),(286,42),(330,38),(375,39),(383,20),(403,2),
        (458,4),(494,11),(505,61),(526,77),(687,77),(756,83),(823,128)]


def cage():
    lo = sweep(PLAN,[(0,FRONT),(4,FRONT),(6,SIDE),(18,SIDE),(21,TAIL),(25,TAIL)])
    j = np.arange(len(PLAN))
    # Windshield and backlight meet a shallow crease running the length of
    # the door. The rail dives forward to join the distinctive sloping nose.
    s = lo[:,-1]
    s[4:22] = rail([(1679,717,728),(1634,777,740),(1572,805,751),
                    (1461,815,769),(1245,813,795),(907,804,827),
                    (769,795,835),(486,791,839),(0,789,841),(-379,792,850),
                    (-729,792,859),(-876,794,863),(-1060,793,867),(-1245,792,871),
                    (-1455,786,871),(-1526,777,865),(-1599,743,852),(-1646,696,836)])
    for i in range(5,21):
        z,x = PLAN[i]
        lo[i,-2] = s[i]+[20,-27,(z-s[i,2])*.34]
        lo[i,-3] = s[i]+[29,-56,(z-s[i,2])*.68]
        lo[i,-4,1] = lo[i,-3,1]-81
        if 9<=i<=14:
            lo[i,-2,0] -= 8
            lo[i,-3,0] -= 10
    lo[4,9:13] = rail([(1795,812,512),(1771,806,546),(1722,783,679),(1705,766,707)])
    lo[5,9:13] = rail([(1761,844,509),(1741,834,547),(1688,819,685),(1667,809,721)])
    lo[6,10:13] = rail([(1665,854,599),(1637,843,695),(1605,828,732)])
    lo[19,9:13] = rail([(-1606,846,509),(-1604,842,633),(-1598,826,783),(-1575,805,838)])
    lo[20,9:13] = rail([(-1644,822,513),(-1642,821,567),(-1632,798,720),(-1627,775,799)])
    lo[21,9:13] = rail([(-1684,754,510),(-1683,747,531),(-1675,738,698),(-1665,722,764)])
    # A thin upper body over wide tyres. In profile the trailing edge of
    # the roof is well ahead of the tail, even with its small extension.
    def line(rows):
        return PchipInterpolator([r[0] for r in rows],rail([r[1:] for r in rows]))(j)
    waist = line([(0,918,0,878),(2,892,435,872),(4,828,691,854),
                  (6,690,746,852),(9,425,755,851),(12,-121,757,855),
                  (15,-724,756,872),(18,-1272,744,887),(20,-1484,710,894),
                  (22,-1587,624,899),(24,-1635,204,904),(25,-1643,0,904)])
    cant = line([(0,236,0,1302),(2,209,377,1299),(4,151,572,1293),
                 (6,57,621,1290),(10,-209,630,1295),(13,-524,634,1297),
                 (16,-850,629,1293),(19,-1045,607,1283),(21,-1102,566,1271),
                 (23,-1150,367,1288),(25,-1168,0,1292)])
    top = []
    for t in (.23,.61,.914):
        p = s*(1-t)+waist*t
        z = p[:,2]
        p[:,1] += 12*4*t*(1-t)*fade(641,984,z)
        p[:,1] += 9*fade(569,316,p[:,0])*fade(1460,1283,z)*fade(886,1152,z)
        p[:,0] -= 9*fade(7,11,j)*fade(20,18,j)*np.sin(np.pi*t)
        top.append(p)
    for t in (0,.055,.251,.59,.873,.968,1):
        p = waist*(1-t)+cant*t
        p[:,0] += 19*np.sin(np.pi*t)*fade(2,7,j)*fade(23,19,j)
        p[:,2] += (19*fade(7,3,j)-17*fade(18,23,j))*np.sin(np.pi*t)
        top.append(p)
    centre = np.interp(j,[0,3,7,13,16,19,23,25],[169,85,-38,-478,-748,-927,-1047,-1076])
    for t in (.98,.91,.65,.31,0):
        z = centre+(cant[:,2]-centre)*t
        h = 1344-.000055*(z+457)**2
        top.append(xyz(cant[:,0]*t,cant[:,1]*t**5+h*(1-t**5),z))
    return np.concatenate([lo,np.stack(top,1)],1)


def press(p,u,v):
    x,y,z = p.T
    # Turned flanges on the base metal. A broad moulded wheel arch will
    # be clipped over these, with a different lower return at each end.
    for axle in (1245,-1245):
        d = np.hypot(z-axle,np.maximum(0,y-330))-332
        x += (869-x)*fade(125,14,d)*fade(716,663,y)*fade(697,823,x)
    x += 8*fade(857,739,y)*fade(498,715,y)*fade(600,756,x)
    y += 6*fade(624,540,x)*fade(840,1167,z)*fade(1704,1511,z)*fade(641,760,y)
    return p


def zones(p,uv):
    u,v = uv.T
    def door(points,side):
        q = points.copy()
        q[:,1] = (q[:,1]-223)/.776
        return panel_uv(q,side)
    i = np.where((v>12)&(p[:,1]>701),2,np.where((u>6)&(u<19),1,0))
    i = np.where((i==0)&(p[:,1]<np.where(p[:,2]>0,434,565)),3,i)
    return i,{0:dict(uv=apron_uv),1:dict(uv=door),2:dict(uv=deck_uv),3:{}}


def glazing(b):
    s = b.view('upper',lambda p,uv:p[:,[2,1]],
               (b.sample[:,0]>545)&(b.grid[:,1]>16.34))
    door = loop([(683,875),(-483,889),(-487,1275),(-167,1276),
                 (36,1260),(531,987)],[18,10,9,66,79,31])
    rear = loop([(-525,888),(-1073,905),(-1080,1100),(-1005,1264),
                 (-842,1273),(-528,1275)],[8,78,58,66,38,10])
    window(s,door,rubber=17)
    window(s,rear,rubber=20)
    p = loop([(-467,888),(-475,1275),(-548,1276),(-540,888)],7)
    planar(s,p,2,'black_plastic')
    seam(s,[(-505,880),(-508,1284)],2.3,offset=5)
    seam(s,[(717,863),(72,1287),(-542,1301),(-1068,1281)],3,71)
    frame = loop([(712,865),(436,870),(499,994)],11)
    planar(s,frame,5,'black_plastic')
    planar(s,frame,-19,'lining',inside=True)
    rim = loop([(-109,-54),(114,-57),(103,36),(66,57),(-114,52)],22)
    cast_mirror(s,[536,913],[897,917,537],rim,
                [(.08,77),(.72,61),(.93,35),(1,-18),(.94,-40)],'black_plastic',yaw=.16)
    wind = screen(b,1,923,.46)
    glass = loop([(-713,956),(-649,906),(0,904),(649,906),(713,956),
                  (596,1531),(534,1584),(0,1607),(-534,1584),(-596,1531)],49)
    window(wind,glass,front=True,mirror=False,rubber=18,drop=5)
    wipers(wind,[(-621,954),(-57,959)],546)
    hatch = screen(b,-1,-1643,.48)
    light = loop([(-626,972),(-568,915),(0,919),(568,915),(626,972),
                  (562,1436),(514,1487),(0,1504),(-514,1487),(-562,1436)],39)
    window(hatch,light,mirror=False,rubber=21)
    defrost(hatch,np.arange(975,1460,41),lambda y:590-.147*(y-962))
    # A single wiper pivot sits on the painted apron below the seal.
    b.m.tube(hatch(rounded([(283,866),(272,939),(40,994)],17),13),8,'black_plastic')
    b.m.tube(hatch(rounded([(-211,990),(286,998)],3),11),7,'black_plastic')
    b.m.oval(hatch([282,871],12),[18,14,19],'black_plastic')
    fit(b.m.car,b,wind,(904,1607,(692,957)),(-1510,886),eye_drop=219,pad_back=0)


def flanks(b):
    s,m = b.side(),b.m
    # The longest line on the door runs from the foot of the A pillar
    # over the rocker, then sweeps up to meet the narrow central pillar.
    seam(s,[(743,867),(775,727),(739,396),(713,258),(-451,258),
            (-510,451),(-517,679),(-504,894)],bend=52)
    latch = loop([(-464,765),(-469,825),(-307,825),(-319,765)],12)
    bezel(s,latch,22,radius=6,material='black_plastic')
    grip = rect(-389,803,146,34,8)
    bead(s,grip,[(0,-9),(2,6),(6,11)],'black_plastic')
    planar(s,inset(grip,5),11,'black_gloss')
    m.oval(s([-456,716],5),[9,15,15],'steel',sides=16,mirror=True)
    seam(s,[(-456,709),(-456,723)],2,offset=14)
    # Paired badges set into the sail, with a recessed filler on the
    # passenger side. Only this hatch has the two pill-shaped inserts.
    sail = b.view('sail',lambda p,uv:p[:,[2,1]],(b.sample[:,0]>580)&(b.sample[:,2]<-985))
    lo = loop([(-1393,904),(-1358,965),(-1136,969),(-1140,902)],28)
    hi = loop([(-1326,985),(-1288,1040),(-1147,1044),(-1145,983)],27)
    for outline in (lo,hi):
        bead(sail,outline,[(-3,0),(0,7),(4,9),(8,6)],'black_plastic')
        planar(sail,inset(outline,6),6,'black_plastic')
    # Pierced red backing plates under the dark metal blades.
    for z1,z2,h in [(-1289,-1161,1014),(-1291,-1164,936)]:
        planar(sail,rect((z1+z2)/2,h,z2-z1,24,7),7,'red')
        slats(sail,z1,z2,[h-8,h,h+8],9,2.4,'black_gloss')
    circle_cap = circle(-1338,935,34,32,34)
    bead(sail,circle_cap,[(0,3),(3,12),(8,13),(12,9)],'rubber',False)
    planar(sail,inset(circle_cap,11),11,'black_gloss',False)
    m.oval(sail([-1338,935],13),[6,9,10],'steel',sides=14)
    indicator = rect(953,705,64,43,7)
    planar(s,indicator,3,'rubber')
    planar(s,inset(indicator,4),7,'gold')
    planar(s,inset(indicator,5),10,'lens_orange')
    hood = b.above(1,649)
    seam(hood,[(0,1734),(676,1702),(729,1641),(719,863),(592,931),(0,992)],bend=32)
    # A long antenna angled backwards from the header.
    base = np.array([0,1328,116])
    m.oval(base,[25,19,49],'rubber',sides=21)
    m.tube([base,base+[0,35,-47],base+[0,161,-381]],[9,6,2],'black_plastic')


def arches(b):
    # The plastic arch lips end at different heights on either side of
    # the wheel. The shorter returns tie into the red rub strip.
    s,m = b.side(),b.m
    for axle in (1245,-1245):
        path = arch(axle,325,338,334,2.042,8)
        wheel_opening(s,path,11)
        path = path[(path[:,1]>181)&((path[:,0]>-1400)|(path[:,1]>226))]
        tangent = unit(np.gradient(path,axis=0))
        out = tangent[:,[1,0]]*[1,-1]
        z,y = path.T
        width = 64-35*fade(365,213,y)
        fold = []
        for t,h in [(0,-8),(0,9),(.14,21),(.39,23),(.94,9),(1,3),(1,-3)]:
            p = path+out*width[:,None]*t
            q = s(p,h)
            # Pull the inner edge over the rolled flange at the opening.
            q[:,0] += 3*fade(612,342,y)
            fold.append(q)
        m.grid(np.stack(fold,1),'black_plastic',shade=[68,128,193,240,209,94,58],
               cap=True,mirror=True)
    # Continuous red inlay around all four corners, between moulded
    # wheel arch lips. Split at the actual door shut lines.
    profile = [(-51,-7),(-47,11),(-34,17),(-18,20),(-11,20),(-9,16),(9,16),
               (11,20),(29,18),(42,11),(46,5),(47,-6)]
    for a,c in [(-880,-515),(-507,735),(743,882)]:
        u = np.linspace(a,c,max(12,round((c-a)/17)))
        h = 430-.01*u
        m.grid(np.stack([s(np.c_[u,h+y],d) for y,d in profile],1),
               'black_plastic',flip=True,cap=True,mirror=True)
        m.grid(np.stack([s(np.c_[u,h+y],d) for y,d in
                         [(-10,16),(-7,21),(7,21),(10,16)]],1),'red',mirror=True,flip=True)
    for sign,span in ((1,1053),(-1,917)):
        v = b.end(sign)
        u = np.linspace(0,span,94)
        h = u*0+(429 if sign==1 else 447)
        m.grid(np.stack([v(np.c_[u,h+y],d) for y,d in
                         [(-67,-14),(-58,12),(-33,23),(-15,23),(-11,17),(11,17),
                          (15,23),(33,23),(51,11),(64,-8)]],1),
               'black_plastic',cap=True,mirror=True,flip=sign<0)
        m.grid(np.stack([v(np.c_[u,h+y],d) for y,d in
                         [(-12,17),(-9,24),(9,24),(12,17)]],1),'red',mirror=True,flip=sign<0)


def face(b):
    f,m = b.end(1),b.m
    # The inner edge of each lens leans out, leaving the radiator wider
    # at the top. Three painted blades traverse the opening.
    grille = loop([(-397,517),(-441,695),(441,695),(397,517)],10)
    bezel(f,grille,91,False,7,material='black_plastic')
    slats(f,533,668,np.arange(84,391,87),-33,5,'black_plastic',vertical=True)
    slats(f,-383,383,np.arange(526,690,11),-63,2.4,'black_gloss',False)
    for h in (554,605,656):
        t = np.linspace(0,395+.24*(h-520),41)
        m.grid(np.stack([f(np.c_[t,t*0+h+y],d) for y,d in
                         [(-7,-44),(-12,-19),(-12,-5),(-8,0),(9,2),(13,0),(10,-19),(6,-44)]],1),
               mirror=True,cap=True)
    flag = loop([(-56,547),(-62,665),(62,665),(56,547)],6)
    bead(f,flag,[(0,-25),(0,6),(3,9),(6,3)],'black_gloss',False)
    planar(f,inset(flag,5),5,'black_plastic',False)
    mark(f,'crest',0,608,88,96,12,'alu')
    carrier = loop([(410,517),(454,698),(849,698),(836,516)],10)
    bezel(f,carrier,69,radius=5,material='black_plastic')
    housing = loop([(425,527),(461,690),(735,690),(724,527)],11)
    bead(f,housing,[(0,-49),(1,-7),(6,-4),(13,-11)],'chrome')
    optic(f,584,611,134,74,14,.36)
    slats(f,548,671,np.arange(470,721,13),-6,1.9,'lens',vertical=True)
    slats(f,470,718,[549,568,652,671],-6,1.8,'alu')
    planar(f,inset(housing,5),-2,'lens',pitch=13)
    turn = loop([(733,527),(741,688),(837,688),(828,527)],7)
    bead(f,turn,[(0,-25),(0,-5),(7,-4)],'steel')
    planar(f,inset(turn,6),-27,'chrome')
    optic(f,784,608,37,67,13,.4,'gold')
    slats(f,537,676,np.arange(751,826,7),-5,1.8,'alu',vertical=True)
    planar(f,turn,-2,'lens')
    lights(m.car,f,586,610)
    # Lower cooling slots and two old-style yellow fog lamps recessed
    # into the red chin. No front plate over the track car's radiator.
    hole = loop([(-419,220),(-440,352),(440,352),(419,220)],9)
    bezel(f,hole,78,False,8)
    slats(f,-418,418,np.arange(234,347,10),-62,3,'steel',False)
    slats(f,223,352,[77,213,362],-19,5,'black_plastic',vertical=True)
    for h in (258,310):
        u = np.linspace(0,437,28)
        m.grid(np.stack([f(np.c_[u,u*0+h+y],d) for y,d in
                         [(-6,-34),(-9,-7),(-6,-4),(7,-3),(10,-9),(6,-34)]],1),
               'black_plastic',mirror=True)
    recess = loop([(496,216),(489,353),(741,353),(749,216)],15)
    bezel(f,recess,59,radius=10)
    optic(f,619,284,103,54,23,.4,'gold')
    slats(f,241,327,np.arange(530,720,12),-14,2,'gold',vertical=True)
    planar(f,inset(recess,18),-10,'lens_orange')
    # The threaded eye passes between the fog lamp and the radiator,
    # above the splitter and ahead of the surrounding glass.
    m.tube([[457,315,1819],[457,315,1874],[457,305,1886]],9,'steel')
    t = 2*np.pi*steps(24)
    m.tube(xyz(457+28*np.cos(t),277+29*np.sin(t),1886+3*np.sin(t)),6,'red')


def tail(b):
    s,m = b.end(-1),b.m
    # Rear lamps flank a black fluted hatch pull, with the key cylinder
    # in the centre and small metal lettering on the upper ribs.
    insert = rect(0,608,1165,176,7)
    bezel(s,insert,24,False,4,material='black_plastic')
    planar(s,inset(insert,5),-9,'black_plastic',False)
    slats(s,-579,579,np.arange(531,689,18),-4,5.2,'black_gloss',False)
    mark(s,'brand',390,657,259,38,7,'alu')
    mark(s,'model',-409,658,213,42,7,'chrome')
    m.oval(s([0,613],5),[31,31,16],'black_gloss',sides=20)
    m.oval(s([0,613],16),[15,15,8],'steel',sides=16)
    m.tube([s([0,604],24),s([0,622],24)],2.4,'rubber')
    lamp = loop([(589,520),(592,704),(855,704),(883,520)],11)
    bezel(s,lamp,52,radius=6,material='black_plastic')
    # A two-bulb lamp. Both luminous pieces fill the red lens. The
    # L-shaped area around the clear section belongs to the sidelights.
    red = loop([(601,530),(602,692),(847,692),(859,530),(734,530),
                (734,605),(670,605),(670,530)],8)
    planar(s,red,-32,'red')
    planar(s,rect(640,611,64,146,11),-18,'emit_tail')
    planar(s,rect(788,650,106,72,8),-12,'emit_brake')
    planar(s,rect(704,650,52,70,6),-12,'emit_tail')
    slats(s,538,686,np.arange(609,674,9),-6,1.2,'lens_red',vertical=True)
    slats(s,678,846,np.arange(615,691,9),-5,1.3,'lens_red')
    planar(s,red,-3,'lens_red')
    # Amber flashers and reverse reflectors below the stop bulbs.
    orange = loop([(743,530),(741,601),(848,601),(858,530)],6)
    optic(s,796,565,53,32,14,.32,'gold')
    planar(s,orange,-3,'lens_orange')
    optic(s,701,564,26,32,14,.32,'chrome')
    planar(s,rect(701,564,56,69,6),-3,'lens')
    seam(s,[(0,513),(580,513),(586,714),(804,714)],r=2,bend=9)
    seam(b.side(),[(-1654,714),(-1584,859),(-1063,1274)],bend=64)
    box = rect(0,310,553,145,15)
    bezel(s,box,52,False,10,material='black_plastic')
    plate = Plane(m,[0,310,-1743],[1,0,0],[0,1,-.035])
    register(plate,0,0,463,95,-11)
    tag = rect(421,316,177,73,9)
    bezel(s,tag,21,radius=6,material='black_plastic')
    planar(s,inset(tag,7),-11,'red')
    planar(s,inset(tag,5),-4,'lens_red')
    tip(m.car,557,190,-1799,45,slash=.28)
    # Roof extension with a turned-up end. Partial sails meet the top
    # corners of the glass, leaving the screen clear below them.
    lip = loop([(-212,18),(-202,22),(-36,13),(181,9),(201,-21),
                (171,-42),(67,-39),(-104,-18),(-217,4)],9,12)[::-1]
    wing_section(m,639,lip,lambda t:1311-22*t*t,lambda t:-1258+34*t*t,
                 lambda t:1-.087*t**6,mat='black_plastic')
    mount = loop([(-1344,1289),(-1077,1294),(-1228,1116)],13)
    upright(m,mount,[(575,.97,0,0),(585,1,0,0),(616,.96,2,7)],'black_plastic')


def chassis(b):
    # Keep the fence level in front of the wheels. Its rolled edge
    # follows the lower cooling tray around to the arch mouldings.
    line = spline([(0,1903),(336,1897),(629,1879),(760,1864),(825,1849),
                   (861,1825),(879,1785),(887,1717),(886,1589)],96)
    # Drift towards the lower grille instead of offsetting along the
    # tight corner radii. Form both halves as one continuous sweep.
    line = np.vstack([line[:0:-1]*[-1,1],line])
    lip = []
    for h,d in [(207,-127),(134,-142),(128,-14),(132,-3),(141,0),
                (157,-3),(161,-31),(182,-51),(216,-67),(207,-127)]:
        x = line[:,0]*(1+d/865)
        z = line[:,1]+d*fade(1550,1870,line[:,1])
        lip.append(xyz(x,h,z))
    b.m.grid(np.stack(lip,1),'carbon',cap=True,
             shade=[55,76,151,212,239,236,215,179,93,55])
    z = np.linspace(-902,902,91)
    x = b.side()(np.c_[z,z*0+248])[:,0]
    m = b.m
    # A closed wheel-house end plate extends from the liner down to the
    # flat underside of the skirt. The tyre-facing surface is textured black.
    for sign in (-1,1):
        m.box([793,178,sign*904],[184,111,10],'rubber',shade=68,mirror=True)
        m.box([793,212 if sign>0 else 233,sign*1593],[147,71 if sign>0 else 44,12],'black_plastic',shade=68,mirror=True)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-51,241),(-13,239),(6,223),(4,174),(14,160),(16,142),(-63,143),(-51,241)]],1),
           mirror=True,cap=True)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-68,143),(-64,122),(16,123),(20,129),(17,144),(11,152),(-54,160),(-68,143)]],1),
           'carbon',cap=True,mirror=True,shade=[65,83,115,234,217,126,70,65])
    # Low, shallow rear diffuser underneath the high plastic bumper.
    valance(b,19.04,25,[(-76,5),(-47,-21),(22,-22),(28,-15),
                         (19,-3),(-46,5),(-76,5)],taper=22)
    x = np.linspace(-679,679,57)
    m.grid(np.stack([xyz(x,h,z+x*x*.00024) for z,h in
                     [(-791,157),(-1449,137),(-1627,152),(-1739,212),(-1703,287)]],1),
           'carbon',shade=[55,76,122,167,59])
    floorpan(m.car,669,1754,-1382)


def build(car):
    b = Patch(car.mesh,cage(),press,33)
    arches(b)
    glazing(b)
    flanks(b)
    face(b)
    tail(b)
    chassis(b)
    b.draw(zones)
    measure(car,b,1333)
