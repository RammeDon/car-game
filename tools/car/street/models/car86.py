"""86 · Saika Tsuru, pearl over charcoal with a folded red crane.

Rear-drive twin-cam liftback. The bonnet descends to a narrow black
nose, with retractable sealed beams just behind the leading edge. The
passenger cell is a trapezoid on a very straight waist. A long stretch of
glass, a small kick-up and a near-vertical light panel finish the hatch.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from mesh import xyz, unit, steps, fade, loop, rect, rounded, circle
from splines import Patch, sweep, rail, spline, panel_uv, deck_uv, apron_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges, lattice, wing_section, Hinge


PLAN = [
    (2031,0),(2026,232),(2020,490),(2013,681),(1996,783),(1961,835),
    (1910,849),(1784,852),(1515,859),(1200,862),(951,853),(857,828),
    (756,802),(439,803),(107,804),(-267,807),(-615,810),(-804,846),
    (-983,861),(-1200,865),(-1464,862),(-1646,840),(-1844,832),
    (-2013,829),(-2072,791),(-2088,708),(-2103,561),(-2116,341),(-2120,0)]
CHIN = [(161,76),(177,43),(229,63),(279,93),(296,57),(333,4),(445,0),
        (470,9),(488,22),(494,64),(502,104),(586,107),(614,124),(637,159)]
SIDE = [(174,37),(196,27),(228,29),(245,22),(323,12),(423,2),(451,2),
        (488,8),(521,0),(540,0),(637,7),(754,19),(810,31),(830,50)]
ARCH = [(188,44),(213,20),(247,15),(286,15),(323,11),(426,2),(459,0),
        (487,6),(510,4),(575,0),(669,11),(707,23),(758,74),(780,99)]
STERN = [(221,146),(240,69),(256,61),(336,34),(371,3),(442,0),(471,7),
         (507,21),(519,74),(565,101),(646,108),(822,132),(895,158),(926,199)]


def cage():
    lo = sweep(PLAN,[(0,CHIN),(5,CHIN),(7,ARCH),(10,ARCH),(12,SIDE),
                     (16,SIDE),(18,ARCH),(20,ARCH),(22,SIDE),(25,STERN),(28,STERN)])
    k = np.arange(len(PLAN))
    # Keep the trailing edge of the bumper below the pop-up housings.
    # Viewed in plan, the tops of the fenders stay straight past the lids.
    lo[4,9:] = rail([(1933,759,493),(1894,745,503),(1899,740,577),
                     (1893,735,598),(1856,728,628)])
    lo[5,9:] = rail([(1900,817,495),(1881,802,504),(1879,799,573),
                     (1868,791,596),(1840,771,626)])
    lo[6,8:] = rail([(1918,846,472),(1879,836,501),(1836,833,539),
                     (1805,827,603),(1779,810,631),(1755,791,650)])
    lo[6,7,1] = 443
    lo[7,7:] = rail([(1776,844,479),(1761,841,506),(1741,834,549),
                     (1713,826,620),(1687,816,647),(1668,808,663),(1643,785,682)])
    lo[8,9:] = rail([(1510,849,595),(1497,834,663),(1482,818,694),
                     (1469,803,709),(1455,781,729)])
    lo[9,10:] = rail([(1200,832,686),(1200,816,739),
                      (1200,794,762),(1200,771,776)])
    lo[10,10:] = rail([(951,829,687),(951,811,769),(951,784,800),(951,757,811)])
    lo[11,10:] = rail([(857,813,678),(857,797,781),(857,779,813),(857,747,828)])
    for i in range(12,24):
        z,x = PLAN[i]
        h = 854-.021*z+.025*max(0,-900-z)
        w = np.interp(z,[-2013,-1646,-1200,-619,440,756],[732,754,754,749,746,748])
        lo[i,-1] = [w,h,z]
        lo[i,-2] = [w+28,h-18,z]
        lo[i,-3] = [min(x-13,w+46),h-80,z]
        lo[i,-4,1] = h-159
    lo[6,-1,0] = 780
    lo[7:14,-1,0] = [781,779,777,776,775,773,770]
    lo[7:14,-2,0] = [809,805,798,793,793,787,784]
    lo[22,10:,2] += [4,9,24,49]
    lo[23,8:] = rail([(-1994,817,526),(-1988,804,581),(-1984,803,659),
                      (-1962,795,810),(-1932,776,893),(-1885,714,917)])
    lo[24,8:] = rail([(-1995,764,526),(-1993,758,583),(-1986,747,650),
                      (-1965,741,817),(-1935,711,894),(-1905,661,920)])
    def line(rows):
        return PchipInterpolator([q[0] for q in rows],rail([q[1:] for q in rows]))(k)
    sill = line([(0,867,0,882),(2,826,442,875),(4,757,652,862),
                 (7,458,705,861),(11,51,710,862),(14,-460,714,861),
                 (17,-956,716,871),(20,-1335,706,894),(22,-1520,687,918),
                 (24,-1685,629,939),(26,-1822,454,961),(28,-1854,0,967)])
    crown = line([(0,143,0,1275),(2,127,352,1273),(4,55,564,1265),
                  (6,-78,587,1264),(11,-267,591,1265),(15,-526,591,1265),
                  (19,-726,587,1261),(22,-812,577,1250),(25,-918,539,1243),
                  (27,-940,314,1250),(28,-943,0,1255)])
    def bonnet(p):
        x,y,z = p.T
        l = np.maximum(0,z-862)
        h = 874-.155*l-.000076*l*l-.000057*x*x
        y += (h-y)*fade(510,950,z)
        return p
    top = []
    for t in (.086,.22,.426,.68,.921):
        q = (1-t)*lo[:,-1]+t*sill
        q[:,1] += 5*np.sin(np.pi*t)*fade(-1601,-1868,q[:,2])
        top.append(bonnet(q))
    for t in (0,.066,.288,.633,.908,.98,1):
        p = sill+t*(crown-sill)
        p[:,0] += 10*np.sin(t*np.pi)*fade(1,6,k)*fade(27,21,k)
        p[:,1] += 9*np.sin(t*np.pi)
        top.append(p)
    mid = np.interp(k,[0,3,7,12,16,20,24,28],[53,15,-174,-386,-537,-693,-773,-863])
    for t in (.976,.928,.661,.35,0):
        z = mid*(1-t)+crown[:,2]*t
        y = 1316-.000047*(z+338)**2
        top.append(xyz(crown[:,0]*t,crown[:,1]*t**6+y*(1-t**6),z))
    return np.concatenate([lo,np.stack(top,1)],1)


def press(p,u,v):
    x,y,z = p.T
    # Broad, shallow stamp around the edges of the pearl bonnet. Both
    # lids will be taken from this same surface rather than two flat plates.
    hood = fade(613,682,y)*fade(830,1063,z)*fade(812,720,x)
    h = 875-.154*(z-875)-.000071*(z-875)**2-.000041*x*x
    y += (h-y)*hood
    scuttle = fade(5,7,u)*fade(13,11,u)*fade(12,14,v)*fade(18.9,16.3,v)
    dz = .5*(z-848+np.hypot(z-848,95))
    y += scuttle*(848-.157*dz-.000066*dz**2+.11*(768-x)-y)
    y += 14*fade(458,369,x)*fade(807,1219,z)*fade(1862,1583,z)*fade(608,759,y)
    # Sides are nearly flat between the wheel arches with a straight
    # character line that runs from bumper to bumper.
    for axle,edge in ((1200,882),(-1200,887)):
        d = np.hypot(z-axle,np.maximum(0,y-330))-344
        x += (edge-x)*fade(111,15,d)*fade(729,681,y)*fade(637,802,x)
    x -= 9*fade(350,204,y)*fade(638,817,x)
    return p


def zones(p,uv):
    u,v = uv.T
    q = np.where((v>12)&(p[:,1]>605),2,np.where((u>6.27)&(u<22.79),1,0))
    # Keep the capacity script above the black moulding. Place the
    # maker, model and small rear crane on the narrow tail panel.
    def side(points,sign):
        x,y,z = points.T
        k = fade(-435,-556,z)*fade(545,616,y)
        return panel_uv(xyz(x,y-48*k,z+64*k),sign)
    def end(points,sign):
        x,y,z = points.T
        return apron_uv(xyz(x,y+(47+.39*(y-884))*fade(-1623,-1899,z)*fade(754,859,y),z),sign)
    q = np.where((p[:,2]<-1835)&(u>23.3)&(p[:,1]<930),0,q)
    return q,{0:dict(uv=end),1:dict(uv=side),2:dict(uv=deck_uv)}


def lamps(b):
    top = b.above(1,1111)
    m,car = b.m,b.m.car
    # A complete well in each wing. Fold the last part of the liner
    # away from the cheeks so the whole bucket can swing through.
    opening = loop([(423,1471),(726,1471),(726,1844),(699,1860),(423,1874)],
                   [9,9,16,14,9],10)
    top.cut(opening)
    p = top(np.vstack([opening,opening[0]]))
    m.grid(np.stack([p,p-[0,14,0],p-[0,72,0],xyz(p[:,0],423,p[:,2])],1),
           'lamp_black',mirror=True,shade=[81,56,33,23])
    m.box([575,424,1670],[325,14,417],'black_plastic',shade=52,mirror=True)
    # The upper pivot is just above the inner corner of the cover.
    hinge = Hinge(car,[0,754,1472],.513)
    lid = inset(opening,4.6)
    planar(top,lid,.85,'paint',pitch=17,front=True,uv=deck_uv)
    p = top(np.vstack([lid,lid[0]]),.85)
    # A rolled leading edge tapers out at the pivot. The inner fold
    # returns towards the ribs under the enamel, in the resting pose.
    lip = fade(1496,1711,p[:,2])
    outer = p-xyz(0,7+9*lip,1*lip)
    inner = outer.copy()
    inner[:,0] += .047*(575-outer[:,0])
    inner[:,2] -= 8*lip
    m.grid(np.stack([p,p-[0,4,0],outer,inner],1),'black_gloss',mirror=True)
    hinge.raise_lids()
    edge = hinge.opened(p)
    t = np.clip((p[:,2]-1478)/368,0,1)
    relief = fade(1804,1842,p[:,2])
    cheek = np.stack([edge-[0,6,0],edge-xyz(0,20*t+3,64*relief),
                      edge-xyz(0,196*t+7,19*t+65*relief)],1)
    cheek[...,0] = 575+(cheek[...,0]-575)*.936
    m.grid(cheek,'black_plastic',mirror=True)
    m.grid(np.stack([edge-[0,4,0],cheek[:,0]],1),'black_gloss',mirror=True)
    # A deep, bevelled rubber surround. Fresnel flutes and a bright
    # rolled rim sit in front of one rectangular, domed reflector.
    light = Plane(m,[574,722,1827],[1,-.027,-.058],[0,1,-.036])
    bezel_shape = rect(0,0,269,184,22,10)
    bead(light,bezel_shape,[(0,-47),(0,-18),(3,0),(8,6),(15,5),(21,0),(25,-18)],
         'black_plastic')
    planar(light,inset(bezel_shape,15),-47,'lamp_black')
    ring = rect(0,0,232,152,28,12)
    bead(light,ring,[(0,-29),(2,-6),(6,-3),(11,-8)],'steel')
    optic(light,0,0,108,68,11,.383,sides=48)
    slats(light,-53,51,np.arange(-88,98,11),-5,1.5,'lens',vertical=True)
    slats(light,-83,86,[-42,-35,31,43],-6,1.4,'lens')
    planar(light,inset(ring,8),lambda q:-1.6-.00028*q[:,0]**2,'lens',pitch=11)
    for x in (-117,117):
        for y in (-74,74):
            m.oval(light(np.array([x,y]),4),[4,4,2],'alu',mirror=True,sides=10)
    # The painter's pair of cranes, printed on the outside cheek of
    # each bucket. The rest of the metalwork hides them with the lids shut.
    u,v = np.meshgrid(np.linspace(-1,1,7),np.linspace(-1,1,6))
    plate = xyz(713.4,744+25*v,1703+37*u)
    m.grid(plate,'black_plastic',mirror=True)
    m.grid(plate+[.65,0,0],uv=np.stack([881+30*v,2710+45*u],-1),mirror=True)
    hinge.attach(light.base)


def cabin(b):
    s = b.view('upper',lambda p,uv:p[:,[2,1]],
               (b.sample[:,0]>503)&(b.grid[:,1]>18.71))
    door = loop([(645,875),(-518,881),(-434,1247),(-137,1246),
                 (2,1227),(534,962)],[10,9,21,34,58,27])
    quarter = loop([(-621,886),(-1432,923),(-1485,985),
                    (-786,1237),(-519,1246)],[12,31,29,53,11])
    window(s,door,rubber=17)
    window(s,quarter,rubber=20)
    # Body-coloured centre pillar with a slim dark outer edge on the
    # driver's door, steeply raked in contrast to the front pillar.
    seam(s,[(-547,875),(-452,1268),(-76,1264),(55,1238),(685,866)],2.3,36)
    # The black mirror foot, gasket and return wall are one assembly.
    mount = loop([(672,863),(378,878),(425,976),(479,1006)],12)
    planar(s,mount,3,'black_plastic')
    bead(s,mount,[(0,3),(-2,-2),(-2,-17),(0,-25)],'rubber')
    planar(s,mount,-25,'lining',inside=True)
    rim = loop([(-113,-52),(101,-54),(114,61),(3,64),(-98,56)],26)
    cast_mirror(s,[480,912],[863,938,476],rim,
                [(.32,76),(.61,71),(.8,63),(.938,41),(1,8),(.96,-28)],
                'black_plastic',yaw=.17)
    wind = screen(b,1,864,.53)
    glass = loop([(-672,958),(-623,905),(0,902),(623,905),(672,958),
                  (568,1571),(524,1621),(0,1647),(-524,1621),(-568,1571)],32)
    window(wind,glass,front=True,mirror=False,rubber=22,drop=6)
    wipers(wind,[(-604,969),(-75,972)],507)
    hatch = screen(b,-1,-1851,.62)
    opening = loop([(-584,1080),(-539,1026),(0,1017),(539,1026),(584,1080),
                    (525,1728),(465,1787),(0,1802),(-465,1787),(-525,1728)],36)
    window(hatch,opening,mirror=False,rubber=24,drop=5)
    defrost(hatch,np.arange(1078,1754,54),lambda y:551-.085*(y-1068))
    seam(hatch,[(0,981),(614,997),(639,1089),(560,1796),(450,1840),(0,1851)],
         bend=39)
    m = b.m
    m.tube(hatch(rounded([(271,996),(217,1084),(-32,1140)],9),15),9,'black_plastic')
    m.tube(hatch(rounded([(-319,1138),(174,1148)],9),11),7,'black_gloss')
    m.oval(hatch([270,992],13),[18,12,16],'rubber',sides=15)
    fit(m.car,b,wind,(902,1646,(652,973)),(-1682,934),eye_drop=213,pad_back=0,seat_z=-331)
    pivot = m.car.s['steering']['at']
    pivot[2] = round(pivot[2]-.014,5)
    cockpit_badges(m.car,wheel=('alu',38.9,45))


def skin(b):
    s,m = b.side(),b.m
    seam(s,[(685,866),(718,726),(713,297),(678,222),
            (-492,225),(-552,492),(-547,875)],bend=52)
    handle = rect(-363,793,143,45,11)
    bezel(s,handle,24,radius=5,material='black_plastic')
    grip = rect(-363,802,126,22,6)
    bead(s,grip,[(0,-8),(1,7),(4,10)],'black_plastic')
    planar(s,inset(grip,4),11,'black_gloss')
    m.oval(s([-441,730],3),[9,15,15],'steel',mirror=True,sides=13)
    # The old rectangular filler door straddles both colours on one side.
    seam(s,[(-1607,499),(-1618,687),(-1752,687),(-1758,499)],1.9,19,closed=True,mirror=False)
    # Crisp black belt with a pearl stripe on the bumpers. The atlas
    # supplies the lower paint, the crane and the twin cam lettering.
    for a,c in [(-914,-557),(-547,705),(716,922)]:
        u = np.linspace(a,c,max(12,round((c-a)/17)))
        h = 553-.004*u
        m.grid(np.stack([s(np.c_[u,h+y],d) for y,d in
                         [(-22,-7),(-21,3),(-18,6),(14,7),(20,3),(20,-8)]],1),
               'black_gloss',flip=True,cap=True,mirror=True)
    for axle in (1200,-1200):
        q = arch(axle,329,353,340,2.117,17)
        wheel_opening(s,q,14)
        q = q[q[:,1]>185]
        v = unit(np.gradient(q,axis=0))[:,[1,0]]*[1,-1]
        m.grid(np.stack([s(q+v*t,x) for t,x in
                         [(0,-9),(0,7),(6,12),(16,13),(27,11),(37,9),(43,7),(47,5),(49,-4)]],1),
               'black_plastic',mirror=True,shade=[61,135,234,232,217,198,181,137,67],cap=True)
    # The bonnet follows the inside edge of the lamp doors. The short
    # extension outboard runs only between the shaft line and the cowl.
    top = b.above(1,676)
    seam(top,[(0,1873),(411,1867),(412,1458),(725,1458),
              (695,817),(531,880),(0,976)],bend=8)
    for x in [454,571]:
        m.oval(top([x,951],3),[15,5,11],'black_gloss',mirror=True,sides=12)
    # Narrow cast corner lights wrap down the sides, level with the
    # black short edge of each closed pop-up.
    f = b.end(1)
    lamp = loop([(799,519),(818,591),(1044,584),(1055,523)],8)
    bezel(f,lamp,28,radius=5,material='rubber')
    planar(f,inset(lamp,6),-11,'gold')
    slats(f,539,575,np.arange(835,1038,9),-6,1.2,'lens_orange',vertical=True)
    planar(f,inset(lamp,5),-3,'lens_orange')


def bumper(b):
    front,m = b.end(1),b.m
    # The upper air slot and the dark strips immediately below the lids
    # share the same height as the corner lamps. The bumper steps forward
    # at the white stripe and carries a second, deeper radiator opening.
    inlet = rect(0,554,802,69,8)
    bezel(front,inlet,60,False,6,material='black_plastic',inside='black_plastic')
    slats(front,-392,392,[545,565],-8,3.8,'black_gloss',False)
    slats(front,524,586,[104,273],-14,4,'black_plastic',vertical=True)
    mask = loop([(411,513),(420,603),(789,591),(793,514)],8)
    bead(front,mask,[(0,-5),(3,4),(7,6)],'black_plastic')
    planar(front,inset(mask,6),6,'black_plastic',pitch=11)
    tail = loop([(1061,530),(1060,578),(1272,566),(1281,531)],6)
    planar(front,tail,3,'black_gloss')
    # Colour-keyed upper lip, continuous to the arch mouldings.
    u = np.linspace(0,1239,117)
    m.grid(np.stack([front(np.c_[u,u*0+y],d) for y,d in
                     [(448,-8),(455,10),(471,13),(481,9),(488,2),(491,-8)]],1),
           mirror=True,cap=True)
    # Horizontal grille and a hand-cut centre wordmark. The air inlet
    # beneath it sits behind the licence plate and auxiliary lights.
    opening = rect(0,389,838,102,7)
    bezel(front,opening,64,False,6,material='black_plastic')
    slats(front,-414,414,[354,386,419],-6,3,'black_gloss',False)
    slats(front,343,433,np.arange(35,392,67),-12,3.7,'black_plastic',vertical=True)
    pad = rect(0,388,247,57,6)
    planar(front,pad,1,'black_plastic',False)
    mark(front,'model',0,389,219,38,7,'alu')
    lamp = loop([(427,339),(424,440),(919,440),(929,337)],9)
    bezel(front,lamp,56,radius=6,material='black_plastic')
    amber = rect(549,389,234,86,8)
    optic(front,491,389,48,38,14,.42,'gold')
    optic(front,599,389,61,38,16,.47,'gold')
    planar(front,amber,-4,'lens_orange')
    rev = loop([(676,345),(675,432),(911,432),(915,345)],9)
    optic(front,785,389,105,39,12,.49,'chrome')
    slats(front,356,422,np.arange(458,912,13),-6,1.3,'lens',vertical=True)
    planar(front,rev,-3,'lens')
    seam(front,[(0,314),(793,314),(1211,323)],r=2.3)
    lower = loop([(-584,193),(-645,286),(645,286),(584,193)],18)
    bezel(front,lower,76,False,7,material='black_plastic',inside='black_plastic')
    slats(front,-577,577,[212,237,262],-22,4,'black_plastic',False)
    slats(front,196,283,[92,254,434],-30,5,'black_gloss',vertical=True)
    plate = Plane(m,[0,235,2023],[1,0,0],[0,1,-.116])
    plate.reverse = 1
    m.box([0,236,1984],[321,141,74],'black_plastic',shade=73)
    register(plate,0,0,332,157,5)
    # The two amber fog lamps are bracketed under the bumper bar.
    bracket = Plane(m,[535,242,2022],[1,0,-.074],[0,1,0])
    support = rect(0,0,162,112,18)
    m.tube([[535,283,1991],[535,304,1972],[535,344,1955]],12,'steel',mirror=True)
    bead(bracket,support,[(0,-73),(0,-14),(3,1),(9,5),(15,0),(16,-19)],'black_plastic')
    planar(bracket,inset(support,7),-39,'lamp_black')
    optic(bracket,0,0,67,44,3,.44,'gold')
    slats(bracket,-33,34,np.arange(-57,62,11),0,1.5,'gold',vertical=True)
    planar(bracket,inset(support,12),2,'lens_orange')


def rear(b):
    r,m = b.end(-1),b.m
    # Two black and red lamp banks on a common fascia. The thin running
    # light is continuous over the recessed licence plate.
    wide = loop([(-1032,607),(-964,842),(964,842),(1032,607)],9)
    bezel(r,wide,63,False,6,material='black_plastic')
    ribbon = loop([(-961,774),(-945,830),(945,830),(961,774)],6)
    planar(r,ribbon,-18,'red',False)
    planar(r,inset(ribbon,4),-12,'emit_tail',False)
    planar(r,ribbon,-3,'lens_red',False)
    for h in [782,792,802,812,822]:
        slats(r,-946,946,[h],-6,1.25,'lens_red',False)
    brake = rect(544,693,339,121,13)
    bead(r,brake,[(0,-43),(3,-20),(8,-15),(16,-17)],'red')
    planar(r,inset(brake,14),-10,'emit_brake')
    slats(r,398,703,np.arange(648,747,9),-8,1.5,'lens_red')
    planar(r,brake,-3,'lens_red')
    amber = loop([(725,627),(728,756),(971,756),(1011,623)],8)
    optic(r,833,686,106,58,14,.38,'gold')
    slats(r,641,746,np.arange(742,966,13),-7,1.8,'gold',vertical=True)
    planar(r,amber,-4,'lens_orange')
    rev = rect(304,690,118,123,9)
    optic(r,304,693,55,56,19,.4,'chrome')
    planar(r,rev,-5,'lens')
    # Smoked horizontal ribs reduce glare without masking the brake cells.
    slats(r,268,949,[628,754,762],-3,3,'black_gloss')
    register(r,0,688,336,154,-9)
    # Continue the black equator around the back of the liftgate.
    belt = loop([(-1339,534),(-1325,574),(-775,579),(-751,598),
                 (751,598),(775,579),(1325,574),(1339,534)],9)
    planar(r,belt,3,'black_gloss',False,pitch=14)
    u = np.linspace(0,1298,121)
    m.grid(np.stack([r(np.c_[u,u*0+y],d) for y,d in
                     [(463,-6),(473,3),(499,6),(510,4),(519,-4)]],1),
           mirror=True,flip=True,cap=True)
    seam(r,[(0,343),(839,343),(1274,326)],2.2,bend=31)
    seam(r,[(0,529),(728,528),(770,599)],2.2,bend=11)
    seam(r,[(757,845),(711,908)],2.3)
    # Close the inner face of the lamp panel and the bottom of the
    # parcel shelf below the glass. Only dark trim faces the occupants.
    u,h = np.meshgrid(np.linspace(-783,783,63),np.linspace(788,941,17))
    liner = r(np.stack([u,h],2),-25)
    m.grid(liner,'lining',inside=True,shade=64)
    x = np.linspace(-619,619,43)
    m.grid(np.stack([xyz(x,884,-1565),xyz(x,905,-1809),
                       xyz(x,897,-1924)],1),'lining',inside=True,shade=72)
    # A short upswept blade, wedged onto the outer trailing edge of
    # the liftgate in one piece. The deck carries the crane emblem.
    section = loop([(-105,43),(-97,52),(11,35),(86,12),(123,-14),
                    (36,-38),(-55,-43),(-78,12)],10,11)[::-1]
    wing_section(m,697,section,lambda t:968-38*t*t,lambda t:-1901+43*t*t,
                 lambda t:1-.06*t**4,mat='black_gloss')
    m.oval(r([0,928],5),[12,11,7],'steel',sides=14)
    # Single round outlet with a brushed canister behind it.
    m.oval([571,204,-1862],[78,64,178],'pipe',power=.56,shade=108)
    tip(m.car,571,196,-2138,54,slash=.05)


def lower(b):
    m = b.m
    side = spline([(0,2055),(347,2047),(607,2037),(754,2026),(819,2012),
                   (841,1984),(853,1859),(883,1568)],85)
    path = np.vstack([side[:0:-1]*[-1,1],side])
    pts = []
    for h,d in [(207,-128),(137,-177),(119,-15),(123,-4),(133,0),
                (144,-6),(149,-38),(162,-54),(199,-73),(207,-128)]:
        pts.append(xyz(path[:,0]*(1+d/884),h,path[:,1]+d*fade(1550,2019,path[:,1])))
    m.grid(np.stack(pts,1),'carbon',cap=True,shade=[51,70,114,208,248,213,147,132,88,51])
    z = np.linspace(-839,839,91)
    x = 809+70*fade(589,831,np.abs(z))
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-113,242),(-23,241),(-4,206),(0,192),(2,154),(-89,154),(-113,242)]],1),
           'black_plastic',mirror=True,cap=True)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-97,150),(-97,126),(7,123),(16,129),(15,138),
                      (5,145),(-18,171),(-97,150)]],1),
           'carbon',mirror=True,cap=True,shade=[55,76,119,222,239,164,92,55])
    for end in (-841,841):
        m.box([791,182,end],[187,128,14],'rubber',shade=78,mirror=True)
    m.box([792,181,1571],[183,99,15],'rubber',shade=71,mirror=True)
    # Dark rear valance with a folded lower edge ending at the arch.
    x = np.linspace(-801,801,61)
    m.grid(np.stack([xyz(x,h,z+x*x*.00018) for z,h in
                     [(-789,157),(-1427,133),(-1688,146),(-1968,195),
                      (-2078,238),(-2021,299)]],1),
           'carbon',shade=[55,76,93,155,183,59])
    floorpan(m.car,666,1849,-1523)


def build(car):
    b = Patch(car.mesh,cage(),press,34)
    cabin(b)
    lamps(b)
    skin(b)
    bumper(b)
    rear(b)
    lower(b)
    b.draw(zones)
    measure(car,b,1021)
