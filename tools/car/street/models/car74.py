"""74 · Saika Hachi. Hard-edged, turbocharged club wedge.

First-generation MR2 proportions, short vertical side ducts and sail panels.
The shop built a fixed-lamp nose for this one, a separate front air dam,
straight boxed arches and a high carbon blade on pierced aluminium plates.
"""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from mesh import xyz, fade, steps, bell, unit, loop, circle, rect
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import cockpit_badges, inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, lattice, wing_section, upright


# Sections from the lower lip to the shoulder. The V at 315 is where
# the split front bumper overhangs its inset lower tray.
PLAN = [
    (2102,0),(2101,231),(2098,444),(2090,615),(2077,747),
    (2049,809),(1998,835),(1876,850),(1671,855),(1465,859),(1235,860),
    (1013,856),(827,852),(576,851),(284,850),(-48,850),(-353,851),
    (-593,851),(-786,853),(-1005,857),(-1235,861),(-1477,862),
    (-1721,861),(-1875,858),(-1952,841),(-1997,790),(-2016,683),
    (-2026,509),(-2032,303),(-2035,147),(-2035,0)]
CHIN = [(161,219),(167,115),(202,110),(236,143),(312,181),(340,105),
        (346,17),(360,1),(397,-2),(423,0),(436,13),(469,46),(528,123),
        (566,192),(579,246)]
FRONT = [(165,83),(170,34),(193,13),(241,38),(302,76),(344,43),
         (356,4),(373,0),(434,0),(457,1),(465,6),(605,11),(683,20),
         (714,37),(725,61)]
ROCKER = [(167,49),(176,10),(201,6),(219,13),(270,44),(366,9),
          (392,5),(414,0),(446,1),(458,4),(499,3),(707,0),(801,9),
          (827,27),(852,46)]
BOX = [(252,92),(265,14),(291,8),(313,18),(349,36),(379,3),
       (414,0),(451,4),(493,15),(512,25),(625,20),(755,11),(833,16),
       (851,32),(884,61)]
KAMM = [(315,185),(327,118),(351,25),(375,3),(458,0),(482,8),
        (491,88),(523,112),(573,118),(663,140),(783,156),(840,168),
        (856,153),(881,162),(907,213)]


def cage():
    lo = sweep(PLAN,[(0,CHIN),(4,CHIN),(6,FRONT),(9,FRONT),
                     (12,ROCKER),(17,ROCKER),(20,BOX),(23,BOX),(25,KAMM),(30,KAMM)])
    edge = lo[:,-1]
    k = np.arange(len(PLAN))
    # Retain sharp tangency changes where the quarter vent becomes a sail.
    def line(rows):
        return PchipInterpolator([q[0] for q in rows],rail([q[1:] for q in rows]))(k)
    sill = line([(0,907,0,894),(2,894,393,888),(4,849,676,869),
                 (5,784,748,865),(7,634,784,863),(12,171,786,865),
                 (16,-359,786,866),(18,-628,776,867),(20,-922,756,872),
                 (22,-1267,718,879),(23,-1321,652,883),(24,-1277,591,881),
                 (25,-874,515,874),(26,-776,436,870),(28,-770,220,868),(30,-769,0,866)])
    rail_top = line([(0,152,0,1292),(2,144,332,1287),(4,87,538,1276),
                     (6,33,594,1270),(11,-97,609,1271),(15,-281,609,1272),
                     (19,-479,598,1269),(22,-606,584,1265),(24,-676,556,1261),
                     (26,-702,429,1256),(30,-707,0,1255)])
    # Keep guards high over the tyres and let the centre section of the lid
    # run all the way down to the row of headlamps.
    edge[5:24,1] = [638,669,690,717,746,766,787,810,827,831,833,835,
                     837,839,846,855,862,873,886]
    edge[5:24,0] = [711,773,799,810,818,820,819,813,812,811,811,
                     811,809,806,807,806,805,804,802]
    for j in (1,2):
        lo[5:24,-1-j,1] = edge[5:24,1]-[0,14,43][j]
        lo[5:24,-1-j,0] = edge[5:24,0]+j*14
    # Bend around both ends of the car before turning inboard.
    # Otherwise the short returns fold over beside the lamp apertures.
    lo[5,11:] = rail([(2016,792,537),(1966,775,594),
                       (1912,754,623),(1848,738,638)])
    lo[6,11:] = rail([(1987,824,603),(1945,808,625),
                       (1898,796,655),(1842,786,669)])
    lo[23,7:,2] += [15,19,24,29,30,31,34,38]
    lo[24,7:] = rail([(-1884,816,485),(-1878,811,530),(-1864,810,586),
                      (-1852,806,697),(-1844,801,785),(-1837,792,844),
                      (-1829,779,869),(-1806,754,895)])
    lo[25,7:] = rail([(-1898,752,515),(-1896,749,567),(-1879,748,655),
                      (-1861,746,761),(-1853,741,825),(-1851,736,858),
                      (-1845,731,886),(-1799,710,906)])
    tables = []
    for t in (.11,.49,.89):
        r = (1-t)*edge+t*sill
        z = r[:,2]
        v = fade(576,1010,z)
        low = np.interp(z,[570,840,1030,1240,1480,1675,1875,2030],
                        [834,813,795,773,751,726,694,612])
        r[:,0] -= 59*fade(835,1609,z)*fade(546,774,r[:,0])
        high = 892-.236*(z-902)-.00007*(z-902)**2
        f = fade(2,7,k)
        r[:,1] = (1-v)*r[:,1]+v*(high+f*(1-t)*(low-high))
        tables.append(r)
    roof = [sill]
    # The shoulder below the rear screen is a deep, nearly vertical
    # pocket. Route the concave surface around the inner edges of the sails.
    for t in (.06,.39,.87,.96,1):
        a = (1-t)*sill+t*rail_top
        a[:,0] += 13*4*t*(1-t)*fade(3,8,k)*fade(25,21,k)
        roof.append(a)
    for t in (.94,.82,.50,0):
        z = t*rail_top[:,2]+(1-t)*np.interp(k,[0,6,16,24,30],[87,-40,-320,-584,-650])
        h = 1325-.000196*(z+210)**2
        roof.append(xyz(rail_top[:,0]*t,h+t**3*(rail_top[:,1]-h),z))
    return np.concatenate([lo,np.stack(tables+roof,1)],1)


def box_flares(p,u,v):
    x,y,z = p.T
    out = fade(533,818,x)
    # Square the very tops of the guards and turn them up along a shallow
    # chamfer, with a second return beside the intercooler scoop.
    for axle,reach in [(1235,921),(-1235,939)]:
        dx = abs(z-axle)
        dz = np.maximum(0,y-330)
        r = ((dx/361)**2.4+(dz/359)**2.4)**(1/2.4)
        w = fade(1.55,1.03,r)*fade(822,687,y)*fade(15.1,10.6,v)
        # Blend the chamfer sooner at the front crown. There is only
        # 75 mm left to make the turn from the arch to the lid here.
        crown = fade(525,700,y) if axle>0 else 0
        shoulder = 13*fade(1.044-.068*crown,1.17+.052*crown,r)
        x += out*(reach-x-shoulder-27*fade(1.134,1.45,r))*w
    x -= out*14*fade(520,319,y)*fade(986,611,abs(z))*fade(180,261,y)
    y -= 14*fade(1070,1410,z)*fade(1995,1780,z)*fade(484,620,y)*fade(704,622,x)
    y += 14*fade(-1600,-1816,z)*fade(811,885,y)
    y -= 86*fade(1496,2037,z)*fade(415,685,y)*fade(512,762,x)
    return p


def zones(p,uv):
    u,v = uv.T
    i = np.where((v>14.3)&(p[:,1]>523),1,np.where((u>6)&(u<24),2,0))
    return i,{0:{},1:dict(uv=deck_uv),2:dict(uv=panel_uv)}


def greenhouse(b):
    x,y,z = b.sample.T
    u,v = b.grid.T
    side = b.view('canopy',lambda p,uv:p[:,[2,1]],(x>544)&(u<23.1)&(v>17.7))
    door = loop([(702,878),(-451,879),(-377,1250),(3,1244),(126,1199),(496,999)],
                [22,12,25,48,62,24])
    window(side,door,rubber=17)
    vent = loop([(-497,879),(-857,885),(-433,1244)],[10,23,14])
    window(side,vent,rubber=17)
    # Gloss black triangle and the diagonal body-coloured strap on the
    # trailing pillar. The corner of the rear wind deflector meets both.
    planar(side,loop([(-502,876),(-444,874),(-369,1252),(-444,1253)],9),2,'black_gloss')
    planar(side,loop([(-862,884),(-1109,892),(-554,1244),(-444,1243)],13),4,'paint')
    seam(side,[(-444,1243),(-879,877)],2.8,offset=4)
    seam(side,[(728,889),(477,1039),(107,1227),(7,1267),(-383,1272),
               (-473,870)],r=2.9,bend=29)
    front = screen(b,1,899,.52)
    glass = loop([(-723,951),(-652,899),(0,895),(652,899),(723,951),
                  (603,1571),(557,1647),(421,1673),(0,1682),(-421,1673),
                  (-557,1647),(-603,1571)],45)
    window(front,glass,front=True,mirror=False,rubber=21,drop=3)
    wipers(front,[(-615,960),(-71,975)],552)
    rear = b.view('bulkhead',lambda p,uv:p[:,[0,1]],(v>17.9)&(v<22.9)&(u>24.4))
    rear.reverse = -1
    window(rear,rect(0,1057,1014,308,27),mirror=False,rubber=18)
    defrost(rear,np.arange(949,1179,34),lambda h:456)
    fit(b.m.car,b,front,(895,1682,(702,955)),(-764,855),eye_drop=241,
        seat_z=-246,pad_back=17,rear_view=(24,1175,264,213))
    car = b.m.car
    pivot = car.s['steering']['at']
    pivot[2] = round(pivot[2]-.009,5)
    x,y,z = car.p.T
    buttons = (car.raw[:,18]==car.bone['steer'])&(car.raw[:,17]==car.material['red'])
    # This wheel uses crossed arms. Place the upper and lower switches
    # directly on their respective spokes, clear of the push on the dash.
    low = buttons & (y<0)
    x[low] -= .014*np.sign(x[low])
    y[buttons] += np.where(y[buttons]>0,.012,-.034)
    z[buttons] += .005
    cockpit_badges(car,wheel=('yellow',-37.6,43))
    timer = (x<-.199)&(y>.866)&(z>.21)&(car.raw[:,18]==0)&np.isin(
        car.raw[:,17],[car.material['black_plastic'],car.material['trip']])
    x[timer] += .162
    triangle = loop([(747,861),(464,876),(510,984),(578,980)],11)
    bead(side,triangle,[(0,-26),(-2,-6),(0,5)],'rubber')
    planar(side,triangle,5,'black_gloss',pitch=11)
    planar(side,triangle,-26,'lining',inside=True)
    # The oblong mirrors have a square back and a shallow crown.
    a = 2*np.pi*steps(42)[:-1]
    outline = np.c_[np.cos(a),np.sin(a)]
    outline = np.sign(outline)*abs(outline)**.52*[110,55]
    cast_mirror(side,[620,916],[926,968,571],outline,
                [(.44,82),(.695,76),(.842,67),(.96,45),(1,8),(.985,-26),(.94,-39)],yaw=.13)


def nose(b):
    m,f = b.m,b.end(1)
    # Deep clear covers on the sloping upper nose. The sealed beams face
    # straight ahead, individually boxed into the recess behind the glass.
    lamps = loop([(339,452),(782,452),(751,568),(700,599),
                  (366,603),(329,579)],17)
    f.cut(lamps)
    bead(f,lamps,[(0,0),(3,-1),(7,-6)],'paint')
    p = f(inset(lamps,6),-5)
    p = np.vstack([p,p[0]])
    rearwall = p.copy()
    rearwall[:,2] = 1712
    m.grid(np.stack([p,rearwall],1),'black_plastic',mirror=True,shade=[68,30])
    panel = Plane(m,[519,501,1886],[1,0,-.237],[0,1,-.54])
    housing = rect(0,0,316,110,15)
    bead(panel,housing,[(0,-65),(3,1),(8,3),(10,-13)],'black_gloss')
    planar(panel,rect(0,0,441,202,9),-67,'lamp_black',shade=43)
    for x in (-76,76):
        optic(panel,x,0,69,46,3,.32,sides=36)
        bead(panel,rect(x,0,143,96,14),[(0,-11),(2,0),(6,2)],'chrome')
        slats(panel,-38,37,np.arange(x-51,x+56,13),4,1.5,'lens',vertical=True)
    planar(f,inset(lamps,9),-6,'lens',pitch=13)
    # Complete rubber seal around the deeply raked cover.
    bead(f,lamps,[(3,-4),(5,-1),(8,-1),(11,-8)],'rubber')
    m.car.s['headlamps'] = [[.519,.501,1.886],[-.519,.501,1.886]]
    amber = loop([(529,363),(833,377),(852,413),(634,425),(532,419)],11)
    bezel(f,amber,32,radius=6)
    optic(f,619,390,69,21,7,.35,'gold')
    optic(f,770,400,58,14,7,.5,'gold')
    planar(f,inset(amber,5),-2,'lens_orange')
    mark(f,'crest',0,505,75,64,5)
    seam(f,[(0,439),(734,441),(1193,455),(1295,451)],r=2.7,bend=16,offset=2)
    # Inset oil cooler below the pointed bumper. Leave a separate shelf
    # between the upper lip and the removable front splitter.
    mouth = loop([(-659,311),(-528,178),(528,178),(659,311)],18)
    bezel(f,mouth,117,False,11)
    planar(f,inset(mouth,12),-75,'black_plastic',False,shade=45)
    lattice(f,inset(mouth,15),-51,18,2,False,mat='black_gloss')
    slats(f,-591,591,[227,267],-34,6,'black_plastic',False)
    slats(f,196,307,[129,421],-42,5,'black_gloss',vertical=True)
    m.tube([[450,158,2025],[450,352,2063]],5.5,'steel',mirror=True)
    for y,z in [(159,2025),(350,2063)]:
        m.box([450,y,z],[31,8,26],'black_plastic',mirror=True)
    top = b.above(1,672)
    seam(top,[(0,1879),(279,1864),(320,1677),(611,1658),
              (661,1134),(711,841),(543,907),(0,946)],bend=17)
    # Flush heat outlets behind the lamp conversion.
    slit = loop([(100,1494),(319,1494),(352,1183),(117,1147)],22)
    bezel(top,slit,44,radius=8)
    for k in range(6):
        x = np.linspace(120,325-k*4,12)
        p = top(np.c_[x,x*0+1190+k*50],-1)
        m.grid(np.stack([p+[0,h,z] for h,z in
                        [(-22,-29),(6,0),(7,7),(-10,6)]],1),'carbon',mirror=True)


def doors(b):
    side,m = b.side(),b.m
    # A straight parting line around the lower door avoids crossing the
    # sun disk in the number panel. The pull has a separate lock at its end.
    seam(side,[(728,889),(770,765),(788,567),(777,327),(729,233),
               (-497,239),(-560,366),(-553,732),(-473,870)],bend=21)
    latch = rect(-345,796,186,65,11)
    bezel(side,latch,23,radius=5)
    pull = rect(-341,802,157,24,7)
    bead(side,pull,[(0,-15),(1,4),(5,8)],'black_plastic')
    planar(side,inset(pull,5),8,'black_gloss')
    m.oval(side([-398,781],0),[6,9,9],'chrome',mirror=True,sides=13)
    # A separate vented cassette under the quarterlight.
    duct = loop([(-605,497),(-777,493),(-820,648),(-824,765),(-602,765)],12)
    bezel(side,duct,88,radius=11)
    bead(side,duct,[(-8,0),(-5,7),(0,10),(6,3)],'paint')
    lattice(side,inset(duct,14),-56,22,1.6)
    for i in range(6):
        z = np.linspace(-618,-764-i*7,18)
        p = side(np.c_[z,534+i*38+z*0])
        m.grid(np.stack([p+[x,y,0] for x,y in
                         [(-52,21),(4,6),(8,3),(8,-4),(-46,12)]],1),mirror=True)
    seam(side,[(-1761,692),(-1752,826),(-1609,826),(-1601,692)],2.3,17,mirror=False,closed=True)
    # Two distinct skirts bolt to the lower door ledge, each rising
    # diagonally in front of the rear wheel to shield the intercooler.
    z = np.linspace(-869,869,57)
    fin = np.maximum(0,-z-482)
    h = 213+.337*fin
    w = 882+42*fade(594,874,abs(z))
    p = [xyz(w-116,h,z),xyz(w-32,h+8,z),xyz(w-9,h-7,z),xyz(w,178,z),
         xyz(w-4,164,z),xyz(w-105,164,z)]
    m.grid(np.stack(p,1),mirror=True,cap=True)
    m.grid(np.stack([xyz(w+d,y,z) for d,y in
                     [(-106,175),(-94,131),(6,131),(11,140),(8,163),(-63,167),(-106,175)]],1),
           'carbon',mirror=True,cap=True,shade=[54,147,183,241,199,112,54])
    q = rect(1777,408,98,43,9)
    planar(side,q,4,'black_plastic')
    planar(side,inset(q,6),8,'lens_orange')
    planar(side,inset(q,9),6,'gold')


def engine(b):
    # Intercooler perforations behind the vertical glass. A low centre
    # cover between them directs the airflow towards the rear wing.
    x,y,z = b.sample.T
    bay = b.view('lid',lambda p,uv:p[:,[0,2]],(b.grid[:,1]<18)&(y>770)&(z<-802)&(x<583))
    rim = rect(255,-1169,239,453,12)
    bezel(bay,rim,43,radius=8)
    lattice(bay,inset(rim,12),-32)
    for k in range(10):
        p = np.linspace(145,366,14)
        q = bay(np.c_[p,p*0-1364+43*k])
        b.m.grid(np.stack([q+[0,h,w] for w,h in
                          [(-19,-24),(7,3),(15,4),(18,-4)]],1),'black_gloss',mirror=True)
    seam(bay,[(0,-1476),(418,-1476),(439,-885),(0,-873)],bend=17)
    m = b.m
    # Thin visor with open sides along the edge of the roof.
    x = np.linspace(-538,538,44)
    m.grid(np.stack([xyz(x,1262-18*(x/530)**2+h,z) for z,h in
                     [(-693,0),(-734,11),(-888,2),(-891,-6),(-715,-15),(-693,0)]],1),
           'black_gloss',cap=True)


def rear(b):
    t,m = b.end(-1),b.m
    q = loop([(-839,543),(-740,792),(740,792),(839,543)],27)
    bezel(t,q,81,False,11,inside='lamp_black')
    planar(t,inset(q,14),-43,'black_gloss',False)
    bead(t,q,[(10,-18),(13,-7),(19,-5),(22,-22)],'black_plastic',False)
    # The long stop lights are three fluted cells behind one deep lens.
    red = loop([(271,645),(276,760),(707,760),(764,651)],14)
    # A long central brake filament with illuminated running cells on
    # either side and shallow ridges moulded into the cover.
    for x,kind in [(357,'emit_tail'),(504,'emit_brake'),(652,'emit_tail')]:
        pocket = rect(x,702,137,94,15)
        bead(t,pocket,[(0,-37),(3,-15),(8,-12),(13,-20)],'red')
        planar(t,inset(pocket,10),-14,kind,pitch=11)
    planar(t,red,-5,'lens_red',pitch=17)
    for j in np.arange(302,727,14):
        slats(t,660,747,[j],-6,1,'lens_red',vertical=True)
    rev = rect(367,592,171,56,9)
    for x in (318,413):
        optic(t,x,592,38,20,12,.54,'chrome')
    slats(t,573,611,np.arange(300,445,11),-5,1.75,'alu',vertical=True)
    planar(t,rev,-3,'lens')
    amber = loop([(475,565),(777,571),(761,617),(475,623)],8)
    for x in (541,697):
        optic(t,x,593,58,21,12,.45,'gold')
    planar(t,amber,-7,'lens_orange')
    register(t,0,664,385,141,-27)
    mark(t,'model',512,835,165,33,8,'chrome')
    mark(t,'brand',-442,835,253,36,9,'chrome')
    seam(t,[(0,517),(772,517),(914,505),(1157,482)],r=2.3,bend=22)
    # Thin rear extraction screen recessed under the bumper. The pipes
    # pass through a separate pocket and the tray rises behind the wheels.
    vent = Plane(m,[0,313,-1903],[-1,0,0],[0,1,.08])
    grille = rect(0,0,918,81,18)
    planar(vent,grille,-20,'black_plastic',False,shade=44)
    bead(vent,grille,[(0,-26),(1,-1),(5,5),(11,4),(12,-23)],'black_gloss',False)
    lattice(vent,inset(grille,11),-14,18,2,False)
    for x in [-614,-516]:
        tip(m.car,x,256,-2022,46,slash=.23)
    top = b.above(-1,1311)
    seam(top,[(0,-1497),(504,-1497),(620,-1517),(605,-1739)],bend=19)
    joint(b,[(top,605,-1739),(t,626,842),(t,626,797)])
    # Laser-cut brackets. Two cut holes in each support keep the light
    # visible under the blade in the chase view.
    from splines import triangulate
    from shapely import contains_xy
    from shapely.geometry import Polygon
    plate = loop([(-1574,900),(-1790,900),(-1926,1151),(-1741,1151)],16)
    holes = [circle(z,h,39,33,24) for z,h in [(-1722,980),(-1792,1082)]]
    pts,faces = triangulate(np.empty((0,2)),[plate,*holes],True)
    for hole in holes:
        faces = faces[~contains_xy(Polygon(hole),*pts[faces].mean(1).T)]
    for x,flip in [(444,False),(461,True)]:
        m.mesh(xyz(x,pts[:,1],pts[:,0]),xyz(pts[:,0]*0-1,0,0),faces,
               'black_gloss',mirror=True,flip=flip)
    for outline in [plate,*holes]:
        z,h = np.vstack([outline,outline[0]]).T
        m.grid(np.stack([xyz(x,h,z) for x in (444,461)],1),'steel',mirror=True)
    # Wrap the aluminium plates around an upper saddle and bolt their bases
    # to the deck. Both upper and lower fixings are visible in profile.
    m.box([452,911,-1689],[57,30,248],'black_plastic',mirror=True)
    m.box([452,1147,-1837],[59,25,176],'black_gloss',mirror=True)
    for z in (-1752,-1632):
        m.oval([466,939,z],[6,9,9],'chrome',sides=14,mirror=True)
        m.tube([[471,926,z],[471,935,z]],5,'steel',mirror=True)
    for z in (-1881,-1780):
        m.oval([481,1148,z],[5,7,7],'chrome',sides=14,mirror=True)
    wing_section(m,858,loop([(-126,20),(-76,16),(39,7),(116,-8),(117,-16),
                               (84,-23),(-12,-21),(-122,3)],7,12)[::-1],
                 lambda t:1166+12*t*t,lambda t:-1854+69*t*t,mat='carbon')
    cheek = loop([(-1933,1111),(-1665,1116),(-1618,1185),
                  (-1623,1225),(-1933,1244)],14)
    upright(m,cheek,[(849,1,0,0),(860,1,0,0)],'carbon')
    m.oval([862,1168,-1703],[4,9,9],'chrome',mirror=True,sides=12)


def floor(b):
    m = b.m
    for end,width in [(872,921),(-872,939)]:
        m.box([width-88,187,end],[176,116,12],'rubber',shade=64,mirror=True)
    # A straight front tray, then a soft rectangular sweep into the arch.
    line = np.array([(0,1988),(452,1987),(629,1983),(734,1975),(788,1956),
                     (826,1911),(844,1823),(858,1740),(913,1603)])
    k = np.arange(len(line))
    x,z = CubicSpline(k,line,bc_type='natural')(np.linspace(0,k[-1],87)).T
    sweep = fade(760,892,x)
    axis = xyz(sweep,0,1-sweep)
    rail = xyz(x,0,z)
    section = [(-108,177),(-99,123),(47,123),(68,129),(68,139),
               (61,151),(14,168),(-4,183),(-108,177)]
    m.grid(np.stack([rail+axis*d*(1-.89*sweep[:,None])+[0,y,0] for d,y in section],1),
           'carbon',mirror=True,cap=True,shade=[101,93,193,248,241,222,141,100,92])
    x = np.linspace(-719,719,55)
    b.m.grid(np.stack([xyz(x,h,z+x*x*.00018) for h,z in
                       [(143,-1210),(136,-1610),(199,-1797),(272,-1901),(325,-1882)]],1),
             'carbon',shade=[50,62,81,104,72])
    # Wheel-house returns below the overhanging rear bumper.
    for sign in (-1,1):
        yz = np.array([[-1607,264],[-1688,277],[-1822,294],[-1901,328]])
        h = yz[:,1]
        z = yz[:,0]
        half = np.array([919,892,858,756])
        top = xyz(sign*half,h,z)
        foot = xyz(sign*(half-106),h-[48,58,66,79],z+11)
        m.grid(np.stack([top,foot,foot-[sign*162,0,9]],1),
               'black_plastic',shade=[76,104,49],flip=sign<0)
    for x in (136,334):
        p = np.linspace(-1902,-1588,14)
        b.m.grid(np.stack([xyz(x+d,h-.21*(p+1549),p) for d,h in
                          [(-4,200),(-4,135),(4,135),(4,200)]],1),'carbon',mirror=True,shade=114)
    floorpan(b.m.car,607,1885,-1454)


def build(car):
    b = Patch(car.mesh,cage(),box_flares,34)
    for z in [1235,-1235]:
        wheel_opening(b.side(),arch(z,330,359,359,2.4,6))
    greenhouse(b)
    nose(b)
    doors(b)
    engine(b)
    rear(b)
    floor(b)
    b.draw(zones)
    measure(car,b,1243)
