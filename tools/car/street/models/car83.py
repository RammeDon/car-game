"""83 · Rabe Krahe, a turbo engine in the back of a supermini.

The engine breathes through a pair of tall intakes between the door and
the back wheel. Above them is a narrow, upright two-seater. The waist has
a pronounced step in plan where the whole rear clip becomes wider, right
out to the vents either side of the rear light clusters.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from mesh import xyz, unit, steps, fade, loop, rect, rounded, circle
from splines import Patch, sweep, rail, spline, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges, lattice, wing_section, upright


PLAN = [
    (1891,0),(1889,301),(1879,548),(1868,728),(1844,812),(1804,850),
    (1711,869),(1469,878),(1225,880),(1013,878),(886,857),(804,792),
    (718,769),(342,769),(-34,769),(-346,770),(-454,774),(-523,791),
    (-593,878),(-693,952),(-886,973),(-1225,975),(-1462,968),
    (-1577,955),(-1646,922),(-1687,851),(-1709,736),(-1739,570),
    (-1758,316),(-1767,0)]
CHIN = [(148,53),(161,19),(185,21),(269,14),(315,7),(336,-4),(399,0),
        (434,3),(463,13),(467,48),(497,59),(704,112),(728,127),(750,174)]
FRONT = [(176,53),(191,14),(213,8),(302,4),(417,2),(532,-1),(652,2),
         (691,20),(707,72),(723,93),(760,97),(808,104),(830,114),(842,137)]
CABIN = [(173,32),(192,14),(224,15),(245,6),(294,0),(437,-2),(547,-2),
         (657,0),(731,0),(793,1),(835,7),(854,17),(862,29),(865,35)]
REAR = [(184,74),(199,22),(277,19),(345,13),(478,8),(571,6),(637,3),
        (723,2),(811,17),(851,53),(866,115),(865,184),(883,222),(892,244)]
TAIL = [(244,96),(265,37),(303,19),(333,14),(380,4),(436,0),(461,8),
        (484,57),(521,74),(573,77),(611,95),(652,123),(778,212),(877,305)]


def cage():
    lo = sweep(PLAN,[(0,CHIN),(4,CHIN),(7,FRONT),(10,FRONT),(12,CABIN),
                     (17,CABIN),(20,REAR),(23,REAR),(26,TAIL),(29,TAIL)])
    k = np.arange(len(PLAN))
    # Press the crown of the front fender out of the side, and preserve
    # the darker cut between the nose moulding and the main body.
    lo[5,5:7,1] = [352,395]
    lo[6,5:7,1] = [378,461]
    lo[5,7:] = rail([(1801,846,431),(1797,841,468),(1778,831,494),
                     (1765,824,531),(1718,807,693),(1692,788,735),(1624,743,746)])
    lo[6,7:] = rail([(1709,861,512),(1701,858,582),(1670,846,655),
                     (1640,825,694),(1603,794,731),(1575,773,751),(1536,738,761)])
    for i in range(7,12):
        h = [701,728,722,703,681][i-7]
        z = PLAN[i][0]
        lo[i,6:10,1] = [h-48,h-18,h+1,h+14]
        lo[i,6:10,0] = [PLAN[i][1]-1,PLAN[i][1]-12,PLAN[i][1]-62,767]
        y = 847-(z-798)*.126
        lo[i,10:,1] = [h+(y-h)*.38,y-17,y-5,y]
        lo[i,10:,0] = [759,754,743,722]
    lo[12:17,-1,1] = [845,850,857,863,869]
    lo[12:17,-2,1] = lo[12:17,-1,1]-9
    lo[12:17,-3,1] = lo[12:17,-1,1]-18
    lo[12:17,-4,1] = lo[12:17,-1,1]-42
    lo[10:12,8,0] = [804,778]
    lo[9:12,10:,1] -= [6,9,10,10]
    lo[8:14,-1,0] = [754,752,749,746,741,737]
    lo[7,-1,0] = 747
    lo[7:12,-2,0] = lo[7:12,-1,0]+7
    lo[7:12,-3,0] = lo[7:12,-1,0]+11
    lo[7:12,-4,0] = lo[7:12,-1,0]+15
    lo[7:12,-5,0] = lo[7:12,-1,0]+21
    # The upper radius of the rear box separates two flat surfaces. Its
    # plan tapers sharply past the inlet while the glass stays parallel.
    for i in range(17,25):
        x,z = lo[i,7,[0,2]]
        belt = 879+.012*(-z-512)
        inside = [736,732,730,727,722,715,693,671][i-17]
        lo[i,7:,1] = [700,794,838,850,858,belt-6,belt]
        lo[i,7:,0] = x-(x-inside)*np.array([0,.034,.116,.302,.813,.974,1])
    lo[23,9:,2] += [6,17,45,91,143]
    lo[24,7:] = rail([(-1633,923,660),(-1618,902,772),(-1584,868,823),
                      (-1567,827,842),(-1533,768,846),(-1489,705,870),(-1446,666,890)])
    lo[25,7:] = rail([(-1636,842,562),(-1627,822,615),(-1609,802,684),
                      (-1578,771,769),(-1535,724,819),(-1494,680,869),(-1461,640,890)])
    lo[26,7:] = rail([(-1655,722,491),(-1641,703,524),(-1630,696,574),
                      (-1607,679,617),(-1589,662,652),(-1526,634,779),(-1458,574,879)])
    def line(rows):
        return PchipInterpolator([a[0] for a in rows],rail([a[1:] for a in rows]))(k)
    waist = line([(0,843,0,895),(2,819,471,887),(4,774,645,869),
                  (7,621,712,858),(10,390,714,865),(14,-56,719,868),
                  (18,-744,716,885),(21,-1148,696,899),(23,-1281,671,903),
                  (25,-1367,604,903),(27,-1416,421,904),(29,-1434,0,904)])
    cant = line([(0,367,0,1287),(2,348,435,1281),(3,306,538,1276),
                 (5,186,584,1270),(9,14,593,1272),(13,-367,596,1274),
                 (18,-851,593,1271),(22,-1055,582,1269),(24,-1132,554,1267),
                 (26,-1167,462,1266),(29,-1186,0,1271)])
    roof = []
    for t in (.16,.5,.882):
        p = (1-t)*lo[:,-1]+t*waist
        z = p[:,2]
        p[:,1] += np.sin(t*np.pi)*(22*fade(804,1275,z)-6*fade(-997,-1451,z))
        p[:,1] += (853-.143*(z-815)-p[:,1])*fade(7.5,10,k)*fade(12.1,10.5,k)*fade(650,893,z)
        p[:,2] += 9*np.sin(np.pi*t)*fade(-1485,-1369,z)*fade(-1035,-1312,z)
        roof.append(p)
    for t in (0,.032,.24,.68,.94,1):
        p = waist*(1-t)+cant*t
        p[:,0] += 9*np.sin(t*np.pi)*fade(0,5,k)*fade(28,24,k)
        p[:,2] += np.sin(t*np.pi)*(12*fade(7,3,k)-4*fade(20,26,k))
        roof.append(p)
    mid = np.interp(k,[0,3,7,11,15,20,25,29],[294,207,31,-217,-557,-873,-992,-1101])
    for t in (.981,.94,.71,.46,.12,0):
        z = t*cant[:,2]+(1-t)*mid
        y = 1324-.000043*(z+372)**2
        roof.append(xyz(t*cant[:,0],cant[:,1]*t**7+y*(1-t**7),z))
    return np.concatenate([lo,np.stack(roof,1)],1)


def press(p,u,v):
    x,y,z = p.T
    # Front wheels have a rolled lip. The rears sit in a squared box,
    # whose lower wall steps in to meet the full-depth sill.
    d = np.hypot(z-1225,np.maximum(0,y-330))-340
    x += (885-x)*fade(86,10,d)*fade(722,665,y)*fade(710,837,x)
    d = np.hypot(z+1225,np.maximum(0,y-334))-347
    x += (953-x)*fade(141,32,d)*fade(734,670,y)*fade(771,916,x)
    x -= 12*fade(291,169,y)*fade(545,710,x)
    # Twin folds either side of the air exit are pressed into the lid.
    scuttle = fade(6,9,u)*fade(13,11,u)*fade(11.9,14,v)*fade(17,15,v)
    y += (846-.138*(z-815)-np.maximum(0,785-z)*.124-y)*scuttle
    h = fade(799,972,z)*fade(1727,1494,z)*fade(684,779,y)
    y += h*(12*fade(288,342,x)*fade(393,361,x)-9*fade(333,261,x))
    return p


def zones(p,uv):
    u,v = uv.T
    i = np.where((v>12)&(p[:,1]>716),2,np.where((u>6)&(u<23),1,0))
    def door(q,sign):
        z = q[:,2]
        # Fit the checkers on the door, ending just before the cut line.
        return panel_uv(xyz(q[:,0],q[:,1],1.23*z-147),sign)
    def bonnet(q,sign):
        # The paired lines end inside the perimeter of the lid.
        z = q[:,2]
        return deck_uv(xyz(q[:,0],q[:,1],z+119*fade(1020,1610,z)),sign)
    return i,{0:{},1:dict(uv=door),2:dict(uv=bonnet)}


def glass(b):
    side = b.view('quarter',lambda p,uv:p[:,[2,1]],
                  (b.sample[:,0]>525)&(b.grid[:,1]>16.51))
    window(side,loop([(632,871),(-352,893),(-354,1256),(33,1254),
                      (169,1248),(554,959)],[23,11,26,43,72,48]),rubber=17)
    # This side window is over the rear compartment. The hatch has
    # almost no metal pillar above the vents, just a black finish.
    rear = loop([(-396,893),(-1209,914),(-1186,978),(-927,1251),(-398,1258)],
                [18,48,31,56,22])
    window(side,rear,rubber=17)
    pillar = loop([(-332,894),(-336,1256),(-416,1257),(-410,894)],9)
    planar(side,pillar,3,'black_gloss')
    b.m.tube(side(np.c_[np.linspace(-382,-371,29),np.linspace(890,1264,29)],4),2.6,'rubber',mirror=True)
    seam(side,[(668,867),(187,1275),(-574,1281),(-1054,1264)],2.6,65)
    # The triangular mirror mount overlaps the front window seal and
    # returns all the way to the door card, even from the driver's eye.
    frame = loop([(651,857),(379,868),(471,990),(530,1006)],12)
    planar(side,frame,5,'black_plastic')
    bead(side,frame,[(0,5),(-1,1),(-1,-18),(0,-24)],'black_plastic')
    planar(side,frame,-24,'lining',inside=True)
    view = screen(b,1,843,.42)
    win = loop([(-669,962),(-600,906),(0,908),(600,906),(669,962),(575,1435),
                (514,1461),(0,1476),(-514,1461),(-575,1435)],35)
    window(view,win,front=True,mirror=False,rubber=22,drop=6,bright=True)
    wipers(view,[(-578,966),(-61,966)],495)
    hatch = screen(b,-1,-1434,.51)
    opening = loop([(-519,935),(0,923),(519,935),(562,966),(496,1327),
                    (445,1356),(0,1369),(-445,1356),(-496,1327),(-562,966)],39)
    window(hatch,opening,mirror=False,rubber=23,drop=6)
    defrost(hatch,np.arange(976,1347,40),lambda h:533-.218*(h-942))
    b.m.tube(hatch(rounded([(0,829),(54,903),(97,993)],7),14),9,'black_plastic')
    b.m.tube(hatch(rounded([(-59,949),(339,1059)],9),10),7,'black_plastic')
    b.m.oval(hatch([0,829],13),[18,16,19],'black_gloss')
    fit(b.m.car,b,view,(908,1476,(648,960)),(-1352,882),eye_drop=216,pad_back=0,seat_z=-146)
    cockpit_badges(b.m.car,wheel=('yellow',-35,40))
    # Narrow black housings project on stalks mounted to the doors.
    rim = loop([(-100,-47),(88,-52),(107,57),(-102,55)],31)
    cast_mirror(b.side(),[508,844],[889,914,500],rim,
                [(.43,66),(.69,62),(.83,54),(.95,36),(1,5),(.994,-24),(.943,-31)],
                'black_plastic',yaw=.22)


def ducts(b):
    s,m = b.side(),b.m
    # The inlet straddles the change in section. Louvres follow that
    # section and a vertical splitter continues into the duct behind them.
    for left,right in [
        ([(497,-469),(776,-458)],[(497,-741),(776,-797)]),
        ([(244,-494),(470,-470)],[(244,-707),(470,-736)])]:
        (y0,a),(y1,c) = left
        (y2,d),(y3,e) = right
        intake = loop([(a,y0),(d,y2),(e,y3),(c,y1)],13)
        bezel(s,intake,87,radius=9,material='black_plastic')
        planar(s,inset(intake,14),-39,'black_plastic',shade=41)
        # Form a rectangular mesh of thin vertical ribs and rounded vanes.
        t = steps(21)
        for h in np.arange(y0+17,y1-9,31):
            r = (h-y0)/(y1-y0)
            z = np.linspace((1-r)*d+r*e+8,(1-r)*a+r*c-8,28)
            m.grid(np.stack([s(np.c_[z,z*0+h+dy],depth) for dy,depth in
                             [(-7,-28),(-4,-6),(-2,-4),(2,-4),(5,-24)]],1),
                   'black_plastic',flip=True,mirror=True)
        for u in np.linspace(.14,.86,5):
            z = (1-u)*(a*(1-t)+c*t)+u*(d*(1-t)+e*t)
            m.tube(s(np.c_[z,y0+8+(y1-y0-16)*t],-7),3,'black_gloss',mirror=True)
    # The intercooler and intake manifold are visible through the hatch.
    m.box([0,768,-1053],[1030,94,524],'black_plastic',shade=69)
    cover = loop([(-1290,822),(-1243,858),(-894,868),(-839,820)],28)
    upright(m,cover,[(0,1,0,0),(433,1,0,0),(473,.9,-8,0)],'carbon')
    for x in range(41,394,48):
        m.tube([[x,856,-1222],[x,866,-919]],6,'alu',mirror=True,shade=121)
    for z in range(-1199,-920,75):
        m.tube([[435,799,z],[470,858,z],[542,847,z],[582,781,z]],24,'black_gloss',mirror=True)
    # Filler recessed into the top of the left-hand wheel box.
    top = b.above(-1,520)
    # Front lip of the flat fender top sits at x = 814.
    cap = circle(837,-1016,51,54,38)
    bead(top,cap,[(0,-1),(3,7),(9,9),(12,4)],'black_gloss',False)
    planar(top,inset(cap,10),6,'alu',False)
    m.tube([top([819,-1028],10),top([852,-1002],10)],6,'steel')


def sides(b):
    s,m = b.side(),b.m
    seam(s,[(666,862),(725,782),(759,661),(762,242),
            (-424,238),(-426,684),(-411,823),(-379,900)],bend=40)
    # Pressed metal door latch with a small key barrel immediately below.
    aperture = rect(-342,794,100,41,12)
    bezel(s,aperture,18,radius=5,material='black_plastic')
    tab = rect(-343,801,93,22,6)
    bead(s,tab,[(0,-7),(3,7),(7,10)],'black_gloss')
    planar(s,inset(tab,6),10,'chrome')
    m.oval(s([-358,748],4),[9,15,15],'alu',mirror=True,sides=13)
    for z,h in [(1512,667),(-1449,727)]:
        q = rect(z,h,120,34,11)
        planar(s,q,2,'black_plastic')
        planar(s,inset(q,3),4,'gold' if z>0 else 'red')
        planar(s,inset(q,3),7,'lens_orange' if z>0 else 'lens_red')
    # A shallow, painted rolled return on the cut edge of each extension.
    for axle,w,power in [(1225,343,2.38),(-1225,354,2.49)]:
        path = arch(axle,325,w,341,power,9)
        wheel_opening(s,path,16)
        p = path[path[:,1]>218]
        tangent = unit(np.gradient(p,axis=0))
        out = tangent[:,[1,0]]*[1,-1]
        m.grid(np.stack([s(p+out*w,off) for w,off in
                         [(0,-9),(0,3),(5,5),(21,4),(27,1),(32,-3)]],1),
               mirror=True,cap=True)
    # Air exits the front heat exchanger through the bonnet, between the
    # two thin pinstripes. The vent's leading edge is higher than its back.
    top = b.above(1,667)
    seam(top,[(0,1688),(629,1675),(665,1560),(662,802),(528,884),(0,952)],bend=35)
    duct = loop([(-277,1093),(-222,1507),(222,1507),(277,1093)],17)
    bezel(top,duct,59,False,11)
    lattice(top,inset(duct,14),-48,27,1.8,False,mat='black_plastic')
    for z in np.linspace(1123,1479,9):
        x = np.linspace(0,262-.14*(z-1123),24)
        p = top(np.c_[x,x*0+z])
        m.grid(np.stack([p+[0,y,d] for y,d in
                         [(-38,-13),(4,9),(5,13),(0,16),(-41,1)]],1),'black_gloss',mirror=True)
    # Aft bonnet locks and drain slots.
    for x in range(50,436,37):
        planar(top,rect(x,1007-.00025*x*x,14,59,5),3,'black_plastic')
    for x,z in [(589,986),(578,1570)]:
        planar(top,circle(x,z,22,22,20),4,'steel')
        m.tube([top([x-13,z+11],7),top([x+13,z-11],9)],4,'chrome',mirror=True)


def nose(b):
    f,m = b.end(1),b.m
    # Inset trapezoidal lamp pods alongside a low, narrow inlet.
    radiator = loop([(-458,480),(-446,588),(446,588),(458,480)],7)
    bezel(f,radiator,85,False,6,material='black_plastic')
    slats(f,-432,432,np.arange(491,584,9),-67,2.2,'black_plastic',False)
    # A black backing prevents the light footwell from filling the grille.
    m.box([0,487,1664],[1260,356,38],'black_plastic',shade=34)
    slats(f,482,587,[83,242,383],-23,5,'black_plastic',vertical=True)
    slats(f,-451,451,[499,528,557,584],-7,5.5,'black_gloss',False)
    mark(f,'crest',0,650,95,88,7,'alu')
    lamp = loop([(466,483),(457,690),(727,688),(766,483)],23)
    bezel(f,lamp,88,radius=8,material='black_plastic')
    bead(f,lamp,[(8,-49),(9,-5),(15,-4),(18,-12)],'chrome')
    optic(f,599,587,126,90,17,.46)
    slats(f,511,661,np.arange(489,708,13),-8,1.8,'lens',vertical=True)
    slats(f,502,699,[526,647],-6,1.9,'steel')
    planar(f,inset(lamp,12),-2,'lens',pitch=13)
    lights(m.car,f,599,588)
    # A thin horizontal break sits above the body-colour bumper. The
    # amber outer half of the flashers follows the radius of the corner.
    seam(f,[(0,458),(781,458),(1148,458)],3.3,17,offset=2)
    bar = rect(590,383,367,79,9)
    bezel(f,bar,43,radius=6,material='black_plastic')
    optic(f,506,383,80,31,9,.44,'chrome')
    optic(f,678,383,77,31,9,.35,'gold')
    slats(f,355,412,np.arange(422,764,11),-6,1.5,'lens',vertical=True)
    for x,mat in [(502,'lens'),(680,'lens_orange')]:
        planar(f,rect(x,383,172,66,8),-2,mat)
    center = rect(0,384,755,87,7)
    bezel(f,center,79,False,6,material='black_plastic')
    slats(f,-372,372,[364,387,410],-17,4,'black_plastic',False)
    slats(f,340,427,[134,359],-4,9,'black_gloss',vertical=True)
    # Four short cooling galleries share a bright aluminium backing. The
    # opening at either end carries an exposed rectangular fog lamp.
    for x in (123,371):
        l = loop([(x-102,200),(x-120,306),(x+111,306),(x+103,200)],7)
        bezel(f,l,74,radius=7)
        slats(f,x-93,x+92,np.arange(211,300,11),-61,2.1,'black_gloss')
        lattice(f,inset(l,11),-24,24,1.5,mat='black_plastic')
    recess = rect(610,253,218,122,16)
    bezel(f,recess,74,radius=9)
    fog = rect(613,251,198,103,17)
    bead(f,fog,[(0,-42),(1,12),(7,15),(12,11),(13,-15)],'rubber')
    optic(f,613,251,86,40,4,.46,'gold')
    slats(f,218,283,np.arange(543,691,12),5,1.4,'gold',vertical=True)
    planar(f,inset(fog,11),11,'lens_orange')


def rear(b):
    r,m = b.end(-1),b.m
    # Cooling vents on the back of the fenders, one either side of the
    # narrow liftgate. The rear lamps tip forward with the glass.
    vent = loop([(808,581),(977,600),(916,827),(813,852)],18)
    bezel(r,vent,48,radius=8,material='black_plastic')
    for h in range(604,837,26):
        u = np.linspace(815,965-.259*(h-590),17)
        m.grid(np.stack([r(np.c_[u,u*0+h+y],off) for y,off in
                         [(-8,-27),(-4,-9),(1,-7),(4,-11),(6,-29)]],1),
               'black_gloss',mirror=True,flip=True)
    bank = loop([(608,568),(610,864),(803,864),(795,568)],10)
    bezel(r,bank,58,radius=7,material='black_plastic')
    # A deep red lower cell and a separate amber indicator. Faceted
    # optical ribs run across both lenses and wrap onto the return.
    lamp = rect(702,651,173,149,11)
    planar(r,lamp,-35,'red')
    planar(r,rect(661,651,73,137,8),-15,'emit_tail')
    planar(r,rect(743,651,79,136,9),-15,'emit_brake')
    slats(r,629,779,np.arange(594,719,11),-9,1.5,'lens_red')
    planar(r,lamp,-5,'lens_red')
    turn = rect(704,792,175,124,10)
    planar(r,turn,-33,'gold')
    optic(r,704,792,78,53,14,.36,'gold')
    slats(r,745,844,np.arange(632,787,12),-6,1.75,'gold',vertical=True)
    planar(r,turn,-4,'lens_orange')
    # A tall louvred upright frames each side of the hatch.
    sky = screen(b,-1,-1434,.51)
    flank = loop([(596,944),(638,945),(573,1328),(522,1333),(581,982)],10,8)
    planar(sky,flank,5,'black_plastic',pitch=10)
    for h in np.arange(970,1324,21):
        x = 611-.165*(h-952)
        m.tube(sky(np.array([[x-18,h],[x+17,h]]),8),2.6,'black_gloss',mirror=True)
    seam(r,[(0,500),(568,500),(601,576),(597,861)],2.3,13)
    seam(r,[(0,466),(847,464),(1028,474)],2.8,16)
    # A raised competition plate with side-mounted lamps. The release
    # barrel remains on the original lower edge.
    well = loop([(-345,617),(-311,787),(311,787),(345,617)],18)
    bezel(r,well,66,False,11)
    register(r,0,696,461,105,-15)
    light = rect(282,695,59,106,13)
    bead(r,light,[(0,-51),(1,3),(8,7)],'black_plastic')
    planar(r,inset(light,6),7,'black_gloss')
    rev = rect(410,700,109,66,10)
    bezel(r,rev,32,radius=4,material='black_plastic')
    optic(r,410,700,48,29,8,.41,'chrome')
    planar(r,inset(rev,5),-2,'lens')
    mark(r,'brand',450,631,180,31,5,'alu')
    mark(r,'model',-450,631,175,31,5,'alu')
    m.oval(r([0,569],6),[13,14,7],'steel',sides=14)
    # Low, full-width black rubbing rail. One large pipe emerges on
    # the left with its shield behind the gear case.
    rub = rect(0,380,2060,86,12)
    bead(r,rub,[(0,-4),(3,7),(9,9),(16,6)],'black_plastic',False)
    planar(r,inset(rub,13),6,'black_gloss',False,pitch=17)
    tag = rect(776,380,146,46,8)
    planar(r,tag,10,'black_plastic')
    planar(r,inset(tag,5),14,'red')
    planar(r,inset(tag,6),18,'lens_red')
    tip(m.car,511,192,-1777,58,slash=-.05)
    # Slightly dropped corners keep spray off the side of the backlight.
    foil = loop([(-146,8),(-140,18),(-119,23),(-28,19),(172,4),
                 (165,-18),(126,-54),(-31,-39),(-128,-18)],12,12)[::-1]
    wing_section(m,631,foil,lambda t:1298-39*t**4,lambda t:-1290+9*t*t,
                 lambda t:1-.031*t*t,mat='black_gloss')
    rib = loop([(-1296,1259),(-1082,1273),(-1127,1188),(-1186,1188)],11)
    upright(m,rib,[(531,1,0,0),(554,1,-2,0),(573,.95,-10,5)],'black_gloss')


def ground(b):
    m = b.m
    # Separate rolled edge around the front air dam. It terminates at
    # the front wheel centreline return, well short of the contact patch.
    side = spline([(0,1931),(322,1927),(645,1909),(781,1896),(852,1861),
                   (879,1770),(892,1662),(891,1579)],75)
    q = np.vstack([side[:0:-1]*[-1,1],side])
    lower = []
    for h,d in [(207,-127),(134,-142),(103,-24),(108,-8),(114,0),
                (127,-1),(149,-20),(179,-43),(207,-58),(207,-127)]:
        lower.append(xyz(q[:,0]*(1+d/884),h,q[:,1]+d*fade(1550,1870,q[:,1])))
    m.grid(np.stack(lower,1),'carbon',cap=True,
           shade=[51,63,109,194,249,225,222,204,107,51])
    z = np.linspace(-862,874,106)
    x = 816+126*fade(-457,-821,z)+64*fade(466,848,z)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-139,234),(-71,239),(-43,207),(-16,199),
                      (-5,183),(-6,134),(-102,134),(-139,234)]],1),mirror=True,cap=True)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-116,155),(-118,111),(0,110),(6,113),(4,127),(-9,138),
                      (-97,145),(-116,155)]],1),'carbon',mirror=True,cap=True,
           shade=[52,81,119,226,217,129,75,52])
    for width,end in [(881,873),(948,-862)]:
        m.box([width-88,181,end],[175,140,14],'rubber',shade=64,mirror=True)
    m.box([812,190,1581],[139,74,14],'rubber',shade=61,mirror=True)
    x = np.linspace(-837,837,61)
    m.grid(np.stack([xyz(x,h,z+x*x*.00018) for z,h in
                     [(-968,147),(-1470,124),(-1646,149),(-1710,181),(-1762,260),(-1698,336)]],1),
           'carbon',shade=[55,76,93,122,167,59])
    # Lower gearbox guard with pressed strengthening ribs.
    guard = Plane(m,[0,201,-1752],[-1,0,0],[0,1,-.22])
    flat = rect(0,0,790,114,11)
    bead(guard,flat,[(0,-32),(2,-9),(8,-3),(12,-4)],'steel',False)
    planar(guard,inset(flat,10),-4,'steel',False,shade=132)
    for x in [63,193,318]:
        for h in [-28,0,28]:
            planar(guard,rect(x,h,89,13,5),1,'black_plastic',True)
    floorpan(m.car,678,1731,-1523)


def build(car):
    b = Patch(car.mesh,cage(),press,34)
    glass(b)
    sides(b)
    ducts(b)
    nose(b)
    rear(b)
    ground(b)
    b.draw(zones)
    measure(car,b,1321)
