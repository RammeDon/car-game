"""80 · Isegrim Spuk. A rear-engined 3.8-litre, air-cooled special.

993 study. The front lamp pods are pressed into the wings on either side
of a much lower luggage lid. The body narrows at the doors then swells over
the rear tyres. The deck falls to the wraparound light strip below the
grilled engine lid and a deeply undercut whale tail.
"""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from mesh import xyz, fade, steps, unit, loop, circle, rect, rounded, bell
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, lattice


# Front body sections stop at the seam just below the lamps. The edges
# of the luggage compartment and both fender crests have their own rails.
PLAN = [
    (2102,0),(2092,171),(2059,349),(2003,519),(1934,662),(1857,779),
    (1749,863),(1612,911),(1427,927),(1205,925),(1013,909),(843,878),
    (667,852),(494,836),(280,826),(56,822),(-170,826),(-354,842),
    (-539,878),(-696,914),(-853,954),(-1024,973),(-1205,981),(-1372,978),
    (-1559,956),(-1752,925),(-1928,866),(-2054,765),(-2130,641),
    (-2184,494),(-2211,322),(-2225,158),(-2229,0)]
NOSE = [(161,76),(165,11),(187,2),(218,24),(270,31),(321,26),
        (371,14),(434,0),(487,0),(521,6),(545,30),(561,59)]
BROW = [(164,107),(171,27),(195,1),(245,9),(285,16),(336,9),
        (381,1),(437,0),(490,5),(529,10),(542,17),(549,28)]
FRONT = [(176,80),(184,25),(234,13),(269,14),(295,7),(389,0),
         (526,0),(614,10),(685,36),(723,60),(740,96),(747,133)]
DOOR = [(183,61),(197,8),(224,-3),(268,20),(288,18),(351,9),
        (557,0),(692,5),(783,14),(825,30),(849,59),(854,84)]
FLARE = [(196,126),(217,57),(257,24),(336,7),(439,0),(534,1),
         (649,4),(732,14),(797,26),(835,45),(856,82),(869,131)]
TAIL = [(210,182),(213,116),(243,48),(312,20),(407,8),(513,0),
        (556,5),(593,35),(613,58),(691,103),(731,143),(751,198)]


def cage():
    lo = sweep(PLAN,[(0,NOSE),(3,NOSE),(6,BROW),(9,FRONT),(12,DOOR),
                     (16,DOOR),(21,FLARE),(23,FLARE),(26,TAIL),(32,TAIL)])
    k = np.arange(len(PLAN))
    def line(table):
        return PchipInterpolator([q[0] for q in table],rail([q[1:] for q in table]))(k)
    # First three transverse rails carry the headlamp pod shoulders back
    # to the cowl. Drawing the pocket in the elevation of the bonnet would
    # flatten these surfaces.
    lo[:12,-1] = np.array([
        (2036,558,0),(2023,555,164),(1999,551,327),(1967,551,501),
        (1916,546,639),(1834,545,760),(1727,554,845),(1594,652,878),
        (1424,756,864),(1205,800,837),(1013,819,799),(846,832,774)])[:,::-1]  # z, y, x on the elevation
    lo[12:26,-1,0] = [794,781,774,771,776,789,798,813,842,853,852,841,824,790]
    lo[12:26,-1,1] = [831,841,845,849,855,862,869,879,888,887,876,867,839,795]
    lo[10:12,-1,0] = [819,806]
    for j in range(7,26):
        lo[j,-2,0] = min(PLAN[j][1]-7,lo[j,-1,0]+40)
        lo[j,-2,1] = lo[j,-1,1]-19
        lo[j,-3,1] = lo[j,-1,1]-61
        lo[j,-3,0] = min(PLAN[j][1]-2,lo[j,-1,0]+73)
    ledge = line([(0,852,0,913),(2,814,330,900),(4,743,604,878),
                  (5,667,687,863),(7,538,728,857),(10,310,735,861),
                  (15,-176,738,869),(18,-530,738,877),(21,-934,725,884),
                  (23,-1154,704,882),(25,-1377,655,880),(27,-1554,564,875),
                  (30,-1665,261,881),(32,-1678,0,881)])
    hoop = line([(0,115,0,1263),(2,106,237,1254),(4,62,451,1234),
                 (5,12,513,1224),(7,-88,557,1228),(12,-261,567,1240),
                 (16,-403,563,1246),(20,-556,553,1240),(23,-668,532,1226),
                 (25,-721,490,1217),(27,-776,412,1209),(30,-814,202,1211),
                 (32,-824,0,1212)])
    panels = []
    # Stations on the nose: (fore, left, up). The low centre rises from
    # the hood badge to the screen, between two much higher arched brows.
    brows = [
        [(1969,0,579),(1954,159,578),(1910,314,573),(1867,486,594),
         (1830,643,636),(1761,742,656),(1671,814,685),(1556,852,737),
         (1411,831,793),(1200,808,828),(991,779,843),(822,754,850)],
        [(1675,0,649),(1660,146,651),(1644,294,650),(1630,438,670),
         (1610,594,759),(1574,687,803),(1491,762,817),(1398,804,823),
         (1277,798,838),(1117,786,852),(923,762,857),(764,742,859)],
        [(1318,0,771),(1300,153,766),(1266,303,753),(1223,459,761),
         (1180,583,816),(1136,682,863),(1084,735,873),(1009,759,870),
         (922,771,863),(801,763,863),(690,746,858),(601,736,858)],
        [(963,0,881),(946,160,876),(919,320,857),(868,467,847),
         (798,591,854),(735,671,868),(673,708,865),(615,734,861),
         (557,742,859),(479,744,860),(379,741,861),(289,736,862)]]
    for row,t in zip(brows,[.14,.41,.69,.9]):
        p = lo[:,-1]+(ledge-lo[:,-1])*t
        p[:12] = rail(row)
        x,y,z = p.T
        w = fade(6,9,k)*fade(21,17,k)
        out = np.interp(z,lo[::-1,-1,2],lo[::-1,-1,0])
        width = out-t*np.interp(z,[-994,-433,174,443,711,1080,1441],[85,54,43,47,63,75,84])
        x[:] += (width-x)*w
        y[:] += (np.interp(z,lo[::-1,-1,2],lo[::-1,-1,1])*(1-t)+
                 np.interp(z,[-1022,-384,311,644,941,1191,1504],[883,872,861,863,875,869,829])*t-y)*w
        p[:,1] += 18*np.sin(t*np.pi)*fade(-1254,-1892,p[:,2])
        panels.append(p)
    # Very round roof, shallow arch over the two rows of seats and a
    # steeply inclined backlight. No horizontal break at a boot shelf.
    for t in (0,.056,.25,.62,.86,.964,1):
        p = ledge+(hoop-ledge)*t
        f = 4*t*(1-t)
        p += xyz(27*f*fade(0,7,k)*fade(32,26,k),19*f,
                 19*f*fade(9,4,k)-61*f*fade(22,28,k))
        panels.append(p)
    z0 = np.interp(k,[0,3,7,18,24,30,32],[44,-11,-123,-423,-609,-709,-751])
    for t in (.92,.72,.44,.22,0):
        z = z0+(hoop[:,2]-z0)*t
        y = 1316-.000296*(z+296)**2
        panels.append(xyz(hoop[:,0]*t,hoop[:,1]*t**2.25+y*(1-t**2.25),z))
    return np.concatenate([lo,np.stack(panels,1)],1)


def lamp_frame(m):
    return Plane(m,[664,676,1729],[1,0,-.17],[0,1,-1.12])


def swell(p,u,v):
    x,y,z = p.T
    sides = fade(632,833,x)
    for axle,reach in [(1205,946),(-1205,981)]:
        d = np.hypot(z-axle,np.maximum(0,y-336))-356
        w = fade(203,9,d)*fade(813,708,y)
        x += sides*w*(reach-x-9*fade(15,77,d)-.10*np.maximum(d,0))
    x -= 22*sides*fade(858,314,abs(z))*bell((y-477)/219)
    x += 39*fade(570,822,x)*bell((z+1121)/607)*bell((y-751)/158)
    # Turn each lamp pod onto its own inclined seating plane. Blend
    # the outer shoulder back into the crown and into the luggage lid.
    plane = lamp_frame(None)
    q = p-plane.base
    d = np.hypot(q@plane.right,q@plane.up)
    depth = q@plane.normal
    weight = fade(315,133,d)*fade(1170,1460,z)*fade(452,508,y)
    p += plane.normal*(weight*(7-depth))[:,None]
    y += 11*bell((z-1494)/302)*bell((x-676)/196)*fade(690,789,y)*fade(131,216,d)
    return p


def zones(p,uv):
    u,v = uv.T
    mask = (u>7.5)&(u<25)&(v<13)&(p[:,0]>667)
    return mask.astype(int),{0:{},1:dict(uv=side_art)}


def side_art(p,sign):
    q = p.copy()
    q[:,2] = p[:,2]*1.18-115
    return panel_uv(q,sign)


def glass(b):
    x,y,z = b.sample.T
    s = b.view('quarter',lambda p,uv:p[:,[2,1]],(x>459)&(b.grid[:,1]>15.63))
    # The upper run leaves the B pillar tangent to the circular roof arch.
    door = loop([(574,883),(-445,898),(-343,1222),(-145,1213),(-46,1190),
                 (78,1134),(298,1026)],[49,16,19,63,75,64,76])
    quarter = loop([(-478,898),(-1034,898),(-1186,922),(-1182,967),
                    (-1097,1026),(-888,1133),(-665,1203),(-386,1225)],
                   [17,71,51,43,66,117,129,24])
    window(s,door,rubber=17)
    window(s,quarter,rubber=18)
    planar(s,loop([(-486,897),(-439,897),(-337,1221),(-392,1226)],10),2,'black_plastic')
    seam(s,[(-467,899),(-368,1226)],2.1,offset=4)
    front = screen(b,1,840,.5)
    pane = loop([(-684,970),(-622,919),(0,895),(622,919),(684,970),
                 (567,1509),(495,1573),(298,1607),(0,1612),
                 (-298,1607),(-495,1573),(-567,1509)],64)
    window(front,pane,front=True,mirror=False,rubber=22,drop=4)
    wipers(front,[(-559,981),(-27,982)],534)
    back = screen(b,-1,-1663,.68)
    pane = loop([(-509,1079),(-466,1008),(-297,973),(0,950),
                 (297,973),(466,1008),(509,1079),(487,1381),(425,1591),
                 (257,1699),(0,1721),(-257,1699),(-425,1591),(-487,1381)],99)
    window(back,pane,mirror=False,rubber=21)
    defrost(back,np.arange(1044,1645,54),lambda h:np.interp(h,[1044,1189,1511,1642],[410,464,411,273]))
    fit(b.m.car,b,front,(898,1611,(677,974)),(-1510,817),eye_drop=231,pad_back=0)
    b.m.car.s['bonnetCam'] = [0,1.046,1.068]
    # The donor's long visor used to pass through the top of the tilted
    # wheel. Return that lip towards the windscreen above the gauges.
    car = b.m.car
    # Short spacer keeps the rotating spokes clear of the gauge glass.
    car.s['steering']['at'][2] = round(car.s['steering']['at'][2]-.015,5)
    x,y,z = car.p.T
    visor = ((car.raw[:,18]==car.bone['body'])&(car.raw[:,17]==car.material['black_plastic'])&
             (abs(x-car.s['eye'][0])<.17)&(y>.945)&(z>.33)&(z<.60))
    z[visor] += .069*fade(.945,.956,y[visor])*fade(.60,.429,z[visor])
    # The curved mirror cap has a narrow painted plinth set on the door,
    # leaving a small gap below the mirror glass.
    rim = loop([(-106,-46),(-101,14),(-56,65),(11,69),(90,38),(121,-19),
                (94,-48),(12,-56)],39)
    cast_mirror(b.side(),[521,835],[889,932,470],rim,
                [(.02,103),(.49,90),(.88,59),(.97,23),(1,-5),(.92,-29),(.86,-36)],
                'paint','paint',.28)
    a = steps(30)*2*np.pi
    p = xyz(36*np.cos(a),0,61*np.sin(a))
    b.m.grid(np.stack([p*r+[x,h,z] for r,x,h,z in
                       [(1.07,762,803,530),(1,772,834,524),(.69,788,872,513),
                        (.72,819,896,495),(1,853,912,477)]]),mirror=True)


def headlamps(b):
    m = b.m
    plane = lamp_frame(m)
    def project(p,uv):
        q = p-plane.base
        return np.c_[q@plane.right,q@plane.up]
    v = b.view('buckets',project,(b.sample[:,2]>1320)&(b.sample[:,1]>460))
    # The lens edge, rolled metal rim and reflector all have the same normal.
    rim = circle(0,0,133,141,72)
    v.cut(rim)
    bead(v,rim,[(0,0),(2.3,-1),(4,-4),(6,-41)],'paint')
    bead(plane,rim,[(2,0),(3,7),(6,9),(10,7),(11,2)],'rubber')
    bead(plane,rim,[(9,3),(10,9),(12,11),(16,11),(19,7),(24,-7),(30,-45)],'chrome')
    planar(plane,inset(rim,15),-59,'lamp_black',pitch=20)
    bead(plane,rim,[(19,5),(21,4),(25,-6),(35,-32),(61,-43)],'steel')
    optic(plane,0,33,67,65,6,1,sides=54)
    optic(plane,0,-61,81,35,7,.66,'chrome',sides=40)
    for x in (-62,62):
        p = circle(x,-13,28,21,24)
        bead(plane,p,[(0,-26),(5,-1),(8,-8)],'alu')
    # A shallow spherical dome, not a flat disk. The clear outer glass has
    # a continuous reflection over the two distinct inner projector bowls.
    a = 2*np.pi*steps(68)[:,None]
    r = np.linspace(.001,1,14)[None,:]
    pts = np.stack([r*120*np.cos(a),r*127*np.sin(a)],axis=-1)
    lens = plane(pts,(8+23*(1-r*r))[...,None])
    m.grid(lens,'lens',mirror=True,flip=True)
    m.car.s['headlamps'] = [[.664,.704,1.718],[-.664,.704,1.718]]
    # Washer jet on the lower painted lip.
    m.oval(v([7,-157],6),[13,10,12],'black_plastic',mirror=True,sides=14)


def front(b):
    f = b.end(1)
    # Clear rectangular indicator around the corner of each bumper with a
    # pair of small inboard round driving lamps in the same recess.
    q = loop([(392,372),(425,357),(922,370),(977,415),
              (951,452),(433,457),(384,444)],34)
    bezel(f,q,60,radius=8)
    slat = loop([(658,375),(919,379),(955,411),(943,444),(653,445)],15)
    for x in [735,854]:
        optic(f,x,411,58,27,12,.49,'gold' if x>800 else 'chrome')
    slats(f,386,433,np.arange(673,913,10),-6,1.5,'alu',vertical=True)
    planar(f,slat,-3,'lens',pitch=15)
    insert = rect(523,409,249,84,38)
    planar(f,insert,-15,'paint')
    for x in [470,578]:
        bead(f,circle(x,408,39,35),[(0,-9),(6,-6),(10,-29)],'black_gloss')
        optic(f,x,408,28,29,1,light='chrome')
        planar(f,circle(x,408,30,30),1,'lens')
    centre = loop([(-429,323),(-399,219),(-310,206),(310,206),(399,219),(429,323)],39)
    bezel(f,centre,99,False,14)
    slats(f,-396,396,np.arange(231,318,14),-49,4,'black_plastic',False)
    side = loop([(476,326),(677,326),(639,220),(494,217)],35)
    bezel(f,side,82,radius=12)
    slats(f,484,648,np.arange(236,319,14),-44,3,'black_plastic')
    seam(f,[(0,534),(368,526),(536,502),(748,496),(1004,508),(1236,538)],bend=52)
    top = b.above(1,518)
    badge = Plane(b.m,top([0,1794]),[1,0,0],[0,.31,-1])
    badge.reverse = 1
    mark(badge,'crest',0,0,68,73,4,'steel')
    seam(top,[(0,1941),(366,1938),(447,1891),(493,1636),(562,1018),
              (631,762),(458,866),(0,957)],bend=68)


def flank(b):
    s,m = b.side(),b.m
    # Forward corner of the door runs very close to the back of the wing.
    seam(s,[(621,860),(677,785),(699,593),(693,291),
            (-284,286),(-393,545),(-469,889)],bend=45)
    seam(s,[(789,286),(416,282),(-356,283),(-828,308)],1.8,bend=61)
    q = rect(-277,795,165,44,21)
    bezel(s,q,16,radius=5,inside='black_plastic')
    p = loop([(-348,779),(-358,805),(-306,820),(-194,819),(-176,792),(-212,785)],16)
    bead(s,p,[(0,-9),(2,6),(4,18),(9,20)],'paint')
    planar(s,inset(p,9),19,'paint')
    m.oval(s([-332,799],21),[4,8,8],'steel',mirror=True,sides=12)
    # Fuel filler is on the luggage side of the car.
    fuel = loop([(824,707),(869,795),(1021,792),(1033,735),(985,704)],36)
    b.gap(s.locate(fuel),2.1,1.3,False,True)
    p = s([866,606],6)
    m.oval(p,[7,15,34],'gold',power=.6,mirror=True)
    m.oval(p+[3,0,0],[6,14,35],'lens_orange',power=.6,mirror=True)


def rear(b):
    rear,m = b.end(-1),b.m
    # Red reflecting band across the full width of the engine compartment.
    q = loop([(-1138,616),(-1044,721),(-651,734),(0,739),
              (651,734),(1044,721),(1138,616),(629,610),(-629,610)],18)
    bezel(rear,q,43,False,6,material='black_plastic')
    centre = loop([(-507,623),(-483,720),(483,720),(507,623)],11)
    planar(rear,centre,-12,'red',False,shade=148)
    slats(rear,-495,495,np.arange(636,710,13),-9,1.8,'steel',False)
    planar(rear,centre,-4,'lens_red',False)
    bank = loop([(532,640),(513,712),(879,700),(895,637)],12)
    bead(rear,bank,[(0,-14),(4,-10),(12,-9),(13,-15)],'emit_tail')
    planar(rear,inset(bank,14),-16,'emit_brake')
    planar(rear,inset(bank,3),-5,'lens_red',pitch=14)
    end = loop([(937,623),(901,711),(1035,702),(1116,626)],13)
    for x in (963,1040):
        optic(rear,x,664,35,29,13,.44,'gold')
    planar(rear,end,-6,'lens_orange')
    rev = rect(409,676,121,34,11)
    optic(rear,410,675,51,13,3,.42,'chrome')
    slats(rear,665,687,np.arange(359,463,9),-3,1.2,'chrome',vertical=True)
    planar(rear,inset(rev,1),-1,'lens')
    seam(rear,[(0,591),(756,591),(1419,599)],2.3,bend=47,offset=2)
    well = rect(0,434,519,203,26)
    bezel(rear,well,65,False,18)
    register(rear,0,435,458,119,-26)
    # Rounded body-colour over-riders and twin elliptical heat shields.
    bump = rect(333,426,110,156,43)
    bead(rear,bump,[(0,-1),(6,11),(12,26),(21,33)],'paint')
    planar(rear,inset(bump,20),33,'paint')
    # Actual cutouts in the rolled bumper instead of external black patches.
    port = circle(687,322,118,81,56)
    bezel(rear,port,103,radius=12,inside='black_plastic')
    bead(rear,port,[(10,-8),(14,-14),(19,-17),(24,-34)],'lamp_black')
    for x in (-665,665):
        tip(m.car,x,322,-2112,54,ratio=1.35)


def tray(b):
    top = b.above(-1,1522)
    m = b.m
    # Broad, integral wing on a hollow skirt. The grille follows the slope
    # of the engine cover. The outside edge sweeps forward over the hips.
    t = np.linspace(-1,1,93)
    x = t*742
    def line(z,y):
        h = y-27*t**2-39*t**6
        return xyz(x,h,z+196*t**2+71*t**4+112*t**4*fade(890,763,h))
    profile = [(-1573,874),(-1627,909),(-1713,963),
               (-1810,974),(-1911,966),(-2010,957),(-2091,960),(-2148,975),
               (-2181,970),(-2187,949),(-2164,927),(-2103,904),(-2072,814),(-2012,717)]
    rows = np.stack([line(z,h) for z,h in profile],1)
    # The central portion at the front is a real opening between the
    # shoulders of the wing, backed by louvres and a dark fan shroud.
    left = 16
    right = len(t)-left
    m.grid(rows[:,:3],shade=237)
    m.grid(rows[:left+1,2:6],shade=238)
    m.grid(rows[right-1:,2:6],shade=238)
    m.grid(rows[:,5:],shade=239)
    # A rounded end on each side tapers into a continuous support under
    # the lip. The last row is buried below the crown of the rear fender.
    outer = rows[-1]
    end = []
    for dx,dz,k,dh in [(0,0,1,0),(16,7,.98,-4),(28,15,.88,-14),
                        (37,30,.71,-28),(38,67,.53,-73),(18,129,.41,-137)]:
        h = 798+(outer[:,1]-798)*k+dh
        end.append(xyz(742+dx,h,outer[:,2]+dz+108*fade(867,743,h)*fade(0,37,dx)))
    m.grid(np.stack(end),mirror=True)
    m.grid(rows[:,7:10]+[0,2,-3],'rubber')
    width = x[right-1]
    sub = rows[left:right,2:6]
    m.grid(sub-[0,54,0],'black_plastic',shade=56)
    for i in [0,-1]:
        m.grid(np.stack([sub[i],sub[i]-[0,68,0]],1),'black_plastic')
    for j in [0,-1]:
        m.grid(np.stack([sub[:,j],sub[:,j]-[0,68,0]],1),'black_plastic')
    for z in np.linspace(-1721,-1984,11):
        y = 954+(z+2010)*.05
        q = line(z,y)[left:right]
        m.grid(np.stack([q+[0,h,w] for w,h in
                         [(5,-28),(11,-1),(6,3),(-7,1),(-9,-7)]],1),'black_gloss')
    for x0 in np.linspace(-width*.94,width*.94,7):
        m.tube([[x0,947-16*(x0/width)**2,-1705+78*(x0/width)**2],
                [x0,926-16*(x0/width)**2,-2010+78*(x0/width)**2]],4,'steel')
    badge = Plane(m,[0,859,-2089],[-1,0,0],[0,1,-.32])
    badge.reverse = 1
    mark(badge,'model',0,0,246,41,7,'black_gloss')
    seam(top,[(0,-1680),(446,-1576),(575,-1483)],2.5,35)


def lower(b):
    valance(b,0,7.16,[(-84,6),(-73,-39),(16,-46),(36,-43),
                       (39,-33),(29,-22),(6,2),(-84,6)],taper=29,
             shade=[54,93,154,215,249,217,129,62])
    z = np.linspace(-841,838,90)
    w = b.side()(np.c_[z,z*0+224])[:,0]+2
    q = [xyz(w+x,h,z) for x,h in [(-99,259),(-23,250),(1,211),(3,183),
                                     (-27,162),(-95,162)]]
    b.m.grid(np.stack(q,1),mirror=True,cap=True)
    b.m.grid(np.stack([xyz(w+x,h,z) for x,h in
                       [(-101,175),(-91,143),(0,141),(6,151),(2,165),(-87,167)]],1),
             'carbon',mirror=True,cap=True,shade=[54,94,152,236,237,85])
    for end,width in [(-840,976),(837,938)]:
        b.m.box([width-47,192,end],[96,101,12],'rubber',mirror=True,shade=77)
    x = np.linspace(-731,731,52)
    b.m.grid(np.stack([xyz(x,h,z+x*x*.00029) for h,z in
                       [(143,-1206),(139,-1599),(180,-1834),(219,-2085),(276,-2057)]],1),
             'carbon',shade=96)
    floorpan(b.m.car,593,1822,-1533)


def build(car):
    b = Patch(car.mesh,cage(),swell,31)
    for z in [1205,-1205]:
        wheel_opening(b.side(),arch(z,336,356,357,2.01,8))
    glass(b)
    headlamps(b)
    front(b)
    flank(b)
    rear(b)
    tray(b)
    lower(b)
    b.draw(zones)
    measure(car,b,975)
