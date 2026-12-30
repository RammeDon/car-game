"""70 · Oroshi Hibiki. A 1997 front-drive club coupe.

The nose curves down over four separate round lamps. The windscreen starts
ahead of the door. A very thin B post divides the glass, then the waist
climbs to meet a long hatch under the swept stanchions. DC2 study.
"""
import numpy as np
from mesh import xyz, fade, bell, steps, unit, loop, circle, rect, rounded
from splines import Patch, sweep, rail, panel_uv, deck_uv, joint
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import mount_switches, cast_mirror


# Horizontal body sections in plan. Stations 9 and 21 sit over the wheels.
PLAN = [
    (2228,0),(2225,175),(2208,345),(2177,504),(2128,652),(2055,779),
    (1940,854),(1756,892),(1510,898),(1285,899),(1080,898),(865,894),
    (648,888),(420,887),(206,887),(-35,886),(-247,886),(-458,886),
    (-662,887),(-874,889),(-1088,891),(-1285,892),(-1477,893),(-1665,890),
    (-1860,876),(-2010,843),(-2090,775),(-2122,648),(-2148,476),(-2164,251),(-2170,0)]
NOSE = [(137,64),(139,11),(156,1),(182,0),(206,27),(275,24),(384,0),
        (430,-3),(452,-1),(463,22),(503,53),(543,71),(586,99),(608,102),(624,128)]
FRONT = [(140,62),(145,0),(164,-3),(197,1),(221,25),(283,24),(406,0),
         (455,0),(487,0),(503,0),(557,1),(626,8),(680,29),(702,46),(716,68)]
SIDE = [(143,61),(146,0),(162,-5),(188,-3),(204,5),(279,16),(354,11),
        (404,6),(421,2),(431,8),(540,0),(688,0),(721,5),(730,11),(790,48)]
REAR = [(212,95),(229,32),(252,11),(301,3),(344,2),(410,0),(473,0),
        (500,1),(516,5),(531,10),(579,6),(699,0),(761,1),(774,6),(864,24)]
TAIL = [(252,151),(266,86),(297,33),(347,9),(367,2),(453,0),(479,2),
        (491,18),(494,95),(519,107),(580,102),(730,116),(873,127),(914,134),(935,145)]
# Cowl bends, side-window ledge and rear glass runout.
FOOT = [
    (881,0,842),(879,148,841),(859,300,837),(832,452,831),(790,590,824),
    (725,697,815),(626,761,807),(536,782,807),(431,787,810),
    (325,791,812),(208,794,815),(80,796,818),(-47,797,821),(-180,798,825),
    (-306,797,829),(-434,796,834),(-558,793,839),(-697,789,844),
    (-835,783,850),(-974,775,854),(-1111,764,859),(-1243,750,866),
    (-1374,731,872),(-1495,708,879),(-1599,680,887),(-1691,636,917),
    (-1752,555,923),(-1798,440,927),(-1822,287,928),(-1836,144,931),(-1840,0,932)]
# The little jog between the A post and roof is a moving tangency.
HEAD = [
    (111,0,1255),(108,116,1253),(96,239,1247),(74,373,1234),(34,482,1216),
    (-25,550,1204),(-104,581,1206),(-162,589,1214),(-216,594,1223),
    (-268,597,1228),(-320,598,1232),(-375,598,1235),(-429,596,1236),(-487,593,1237),
    (-540,591,1235),(-593,588,1231),(-647,584,1227),(-697,580,1222),
    (-747,574,1215),(-797,568,1206),(-845,560,1195),(-890,550,1183),
    (-929,535,1174),(-967,514,1169),(-1000,482,1171),(-1023,425,1176),
    (-1041,355,1182),(-1054,272,1186),(-1063,179,1192),(-1068,89,1195),(-1070,0,1196)]


def cage():
    lo = sweep(PLAN,[(0,NOSE),(3,NOSE),(7,FRONT),(9,FRONT),(12,SIDE),
                     (18,SIDE),(22,REAR),(24,REAR),(27,TAIL),(30,TAIL)])
    foot,head = rail(FOOT),rail(HEAD)
    # Drop the bonnet between the tops of the front guards. Keep the deck
    # almost horizontal behind the glass. The door shoulder has a tight radius.
    k = np.arange(len(PLAN))
    # Keep the front wing clear of the scuttle as its width comes down.
    lo[10:14,14,0] = [862,866,865,860]
    lo[10:14,13,0] = [877,881,880,878]
    shoulder = lo[:,-1]
    out = fade(6,11,k)*fade(25,21,k)
    def deck(t,lift):
        p = shoulder*(1-t)+foot*t
        p[:,1] += lift*(1-out)+out*8
        return p
    def pillar(t,bow):
        p = foot*(1-t)+head*t
        p[:,0] += bow*np.sin(np.pi*k/30)**.6
        p[:,1] += bow*(1-out)*.54
        return p
    z = np.interp(k,[0,4,11,18,26,30],[48,-14,-283,-573,-881,-987])
    spine = xyz(0,np.interp(z,[-987,-860,-650,-427,-222,-55,48],
                             [1228,1264,1299,1310,1308,1292,1274]),z)
    curl = pillar(1,0)*.91+spine*.09
    curl[:,1] += 18*out+4
    crown = head*.56+spine*.44
    crown[:,1] += 21*out+5
    inner = head*.27+spine*.73
    inner[:,1] += 13*out+4
    return np.concatenate([lo,np.stack([deck(.09,10),deck(.4,16),deck(.82,3),foot,
         pillar(.058,4),pillar(.35,16),pillar(.74,12),pillar(.92,5),head,
         curl,crown,inner,spine],1)],axis=1)


def press(p,u,v):
    x,y,z = p.T
    flank = fade(552,814,x)
    x -= 23*flank*fade(18,12,v)*fade(4,7,u)*fade(27,24,u)
    # A shallow taper under the door break. Two rolled arches, with the
    # front arch leaving a short flat over the wide driveshafts.
    swell = np.zeros_like(y)
    for axle,peak in [(1285,955),(-1285,944)]:
        dz = z-axle
        d = np.hypot(dz,np.maximum(0,y-330))-349
        bend = np.maximum(0,d-15)
        width = peak-37*fade(12,142,d)-.12*bend
        w = fade(209,37,d)*fade(792,698,y)
        swell += (width-x)*w
    x += flank*swell
    # Let the light break on two continuous side pressings, as it
    # does along the bottom of the latch and through the fuel flap.
    line = y-706+.035*z
    x += (3.4*bell(line/15)-7*fade(4,63,line))*flank*fade(1815,1414,z)*fade(-2066,-1840,z)
    x += 5.3*bell((y-331+z*.007)/19)*fade(963,780,abs(z))*flank
    # Tuck the rear corners under the body, well aft of the wheel.
    rear = fade(-1637,-1847,z)*fade(377,209,y)
    x -= 24*rear*flank
    z += 65*rear*fade(235,692,x)
    y += 17*bell((z+1450)/629)*fade(10,14,v)*fade(19,15,v)
    # Two shallow character lines along the shoulders of the bonnet.
    t = fade(850,1080,z)*fade(2220,1945,z)*fade(542,719,y)
    y += t*(11*bell((x-(651-.10*(z-850)))/58)+7*fade(512,285,x))
    y += 8*fade(1700,2130,z)*fade(540,677,y)*fade(635,797,x)
    z += 13*fade(1790,2100,z)*fade(190,239,y)*bell((y-413)/55)
    return p


def paint(p,uv):
    u,v = uv.T
    # Keep vinyl on the dedicated side and top drawings in the paint atlas.
    i = np.where((v>=15)&(p[:,1]>645),1,np.where((u>6)&(u<25),2,0))
    def door(q,sign):
        # End the red keyline 30 mm before the forward shut line.
        return panel_uv(xyz(q[:,0],q[:,1],q[:,2]+128*fade(-621,687,q[:,2])),sign)
    return i,{0:{},1:dict(uv=deck_uv),2:dict(uv=door)}


def glasshouse(body):
    side = body.view('profile',lambda p,uv:p[:,[2,1]],
                     (body.sample[:,0]>440)&(body.grid[:,1]>=17.9))
    door = loop([(612,828),(-511,852),(-594,1212),(-302,1210),(-171,1208),
                 (-16,1170),(161,1089),(404,946)], [28,15,37,48,62,81,73,44])
    rear = loop([(-575,854),(-1268,902),(-1355,931),(-1276,1007),(-1109,1106),(-944,1183),
                 (-815,1202),(-653,1211)],[18,62,54,60,90,89,77,24])
    window(side,door,rubber=14)
    window(side,rear,rubber=19)
    pillar = loop([(-580,853),(-504,851),(-585,1212),(-663,1212)],6,10)
    bead(side,pillar,[(0,-9),(1,4),(4,6)],'black_plastic')
    planar(side,inset(pillar,4),6,'black_gloss',pitch=17)
    m = body.m
    m.tube(side(np.c_[np.linspace(-542,-624,26),np.linspace(854,1212,26)],8),2.1,
           'rubber',mirror=True)
    seam(side,[(620,821),(399,964),(144,1101),(-51,1191),(-184,1225),(-319,1233),
               (-539,1232),(-766,1226),(-867,1210)],2.5,71,offset=1.65)
    wind = screen(body,1,840,.5)
    ring = loop([(-707,919),(-644,869),(0,859),(644,869),(707,919),
                 (585,1511),(558,1588),(480,1614),(0,1633),(-480,1614),
                 (-558,1588),(-585,1511)],[49,45,33,45,49,39,68,72,65,72,68,39])
    window(wind,ring,front=True,mirror=False,rubber=17,drop=3)
    wipers(wind,[(-548,917),(-8,930)],516)
    tail = screen(body,-1,-1810,.56)
    glass = loop([(-575,983),(-509,941),(0,922),(509,941),(575,983),
                  (502,1505),(444,1569),(0,1599),(-444,1569),(-502,1505)],60)
    window(tail,glass,mirror=False,rubber=26)
    defrost(tail,np.arange(997,1529,48),lambda y:505-.117*(y-997))
    fit(m.car,body,wind,(859,1633,(662,914)),(-1720,856),pad_back=21,
        seat_z=-318,rear_view=(36,1166,187,209))
    # Set the entire visor, instruments and dash forward by 26 mm.
    # A short dish on the steering hub leaves the column seated.
    pivot = m.car.s['steering']['at']
    pivot[2] = round(pivot[2]-.015,5)
    mount_switches(m.car,height=0)


def nose(body):
    m = body.m
    f = body.end(1)
    # No upper grille. Four individually tunnelled lamps, each with a
    # rolled painted lip and a stepped silver barrel in a dark well.
    for x,y,r in [(483,536,78),(683,543,86)]:
        w = r*(1.065 if x<600 else 1.15)
        q = circle(x,y,w,r*.90,52)
        q[:,0] += .153*(q[:,1]-y)
        bezel(f,q,60,radius=13)
        bead(f,q,[(13,-14),(16,-23),(19,-24),(20,-30)],'lamp_black')
        optic(f,x,y,w-19,.9*r-18,24)
        bead(f,q,[(17,-20),(19,-16),(23,-16),(25,-21)],'chrome')
        planar(f,inset(q,15),-14,'lens',pitch=13)
    lights(m.car,f,680,542,-16)
    turn = loop([(507,295),(864,310),(934,353),(912,384),(515,371)],[16,23,22,18,13])
    bezel(f,turn,34,radius=7)
    for x,y in [(582,330),(702,338),(833,345)]:
        optic(f,x,y,53,24,11,.48,'gold',sides=20)
    planar(f,inset(turn,7),-4,'lens_orange',pitch=19)
    slats(f,319,359,np.arange(537,878,24),-7,1.1,'gold',vertical=True)
    mouth = loop([(-493,223),(-467,382),(-377,394),(377,394),(467,382),(493,223)],42)
    bezel(f,mouth,91,False,16,inside='black_plastic')
    inner = inset(mouth,21)
    bead(f,inner,[(0,-26),(5,-28),(11,-61)],'black_plastic',False)
    slats(f,-453,453,np.arange(251,383,13),-71,2.7,'steel',False)
    slats(f,236,373,np.arange(45,459,74),-46,3.8,vertical=True)
    x = np.linspace(-484,484,63)
    q = np.c_[x,298-6*(x/484)**2]
    base = f(q,-11)
    m.grid(np.stack([base+[0,y,z] for y,z in [(-9,-32),(-9,0),(-4,5),(5,5),(9,0),(9,-32)]],1))
    mark(f,'crest',0,526,70,56,6,'red')
    mark(f,'model',254,515,155,32,5,'steel')


def back(body):
    t = body.end(-1)
    q = loop([(179,634),(818,630),(874,648),(802,752),(689,788),(212,781),
              (167,768)],[28,22,26,53,47,38,27])
    bezel(t,q,41,radius=6)
    bead(t,q,[(6,-6),(10,0),(15,0),(17,-19)],'black_gloss')
    # Three broad incandescent cells, behind a single dark red
    # lens. The inside compartment contains a small reverse bulb.
    reverse = rect(255,707,116,101,27)
    planar(t,reverse,-23,'steel')
    optic(t,254,707,50,43,11,.48,'chrome')
    planar(t,inset(reverse,5),-6,'lens',pitch=12)
    for x,w,mat in [(413,177,'emit_tail'),(594,164,'emit_brake')]:
        chamber = rect(x,706,w,114,29,10)
        bead(t,chamber,[(0,-30),(3,-15),(8,-12),(13,-16)],'red')
        planar(t,inset(chamber,10),lambda q:-10-5*(((q[:,0]-x)/w)**2+((q[:,1]-706)/114)**2),
               mat,pitch=16)
    corner = loop([(683,650),(816,650),(766,724),(689,750)],16)
    planar(t,corner,-18,'red')
    optic(t,724,688,36,32,8,.49,'gold',sides=24)
    slats(t,207,766,np.arange(666,741,10),-4,1.3,'lens_red')
    slats(t,662,750,[317,507,678],-8,3.8,'black_gloss',vertical=True)
    planar(t,inset(q,14),-1,'lens_red',pitch=15)
    seam(t,[(0,693),(172,693)])
    seam(t,[(0,532),(738,534),(853,552),(1244,545),(1326,545)],2.33,26,1.55)
    mark(t,'crest',0,788,70,57,6,'red')
    body.m.oval(t([[0,649]],3)[0],[10,10,5],'chrome',sides=14)
    body.m.oval(t([[0,649]],7)[0],[2.5,6,2],'black_plastic',sides=10)
    mark(t,'brand',538,825,209,36,7)
    mark(t,'model',384,582,180,42,6)
    q = loop([(-250,285),(-257,434),(-231,464),(231,464),(257,434),(250,285)],24)
    bezel(t,q,68,False,12)
    register(t,0,377,387,123,-26)
    # Slim raised lip over the number plate and a deep pocket return.
    slats(t,-221,221,[447],-5,5,'black_plastic',False)
    tip(body.m.car,-556,246,-2176,55)


def shutlines(body):
    side = body.side()
    seam(side,[(734,688),(749,462),(733,267),(714,221),
               (-462,221),(-521,264),(-551,557),(-542,854)],2.3,36)
    seam(side,[(734,688),(723,736),(703,772),(680,795),(648,811),(620,821)],bend=9)
    joint(body,[(body.above(1,561),611.5,1885),(4.68,14.68),(5.4,14.25),
                (5.98,13.43),(side,1891,617),(side,1862,555),
                (side,1835,523),(side,1753,504),(side,1591,496)])
    seam(side,[(-1811,678),(-1811,809),(-1669,809),(-1669,678)],2.1,31,
         mirror=False,closed=True)
    seam(side,[(-933,212),(0,206),(933,199)],1.8,offset=1.6)
    # Discreet handles recessed in the break above the waist.
    q = loop([(-473,743),(-315,741),(-267,779),(-356,793),(-482,785)],23)
    bezel(side,q,17,True,6,inside='steel')
    bead(side,q,[(6,-7),(11,-8),(12,-17)],'paint')
    planar(side,inset(q,10),-14,'black_plastic')
    bar = rect(-386,775,151,15,7)
    bead(side,bar,[(0,-9),(1,4),(3,7)],'paint')
    planar(side,inset(bar,2),7,'paint')
    body.m.oval(side([[-459,754]],-1)[0],[5,7,7],'chrome',sides=12,mirror=True)
    # Bonnet wraps across the nose directly above the lamps.
    top = body.above(1,561)
    seam(top,[(0,2072),(402,2025),(592,1957),(688,1603),(724,1154),
              (732,759),(548,826),(290,890),(0,912)],bend=58)
    top = body.above(-1,890)
    joint(body,[(side,-867,1210),(top,490,-949),(top,506,-1029),(top,528,-1086)],r=2.3)
    seam(top,[(528,-1086),(631,-1718),(653,-1932)],bend=36)
    t = body.end(-1)
    joint(body,[(top,653,-1932),(top,649,-1972),(t,690,913),(t,693,790)])


def mirrors(body):
    side = body.side()
    gasket = loop([(651,813),(374,822),(409,956),(450,957)],12)
    bead(side,gasket,[(0,-26),(-2,-8),(1,5)],'rubber')
    planar(side,gasket,4,'black_gloss')
    planar(side,gasket,-26,'lining',inside=True,shade=77)
    a = 2*np.pi*steps(42)[:-1]
    frame = np.c_[np.cos(a),np.sin(a)]
    frame = np.sign(frame)*abs(frame)**.68*[108,55]
    frame[:,1] += .069*frame[:,0]
    cast_mirror(side,[478,856],[934,905,456],frame,
                [(.32,85),(.6,78),(.76,65),(.93,41),(.986,23),
                 (1,-13),(.972,-27),(.941,-35)],arm='paint',yaw=.205)


def spoiler(body):
    m = body.m
    top = body.above(-1,1310)
    # Blade and pylons have the same section at their join. Sweep the
    # trailing edge aft as the uprights rise and lean towards the centre.
    for width,z,mat in [(684,-1827,'black_plastic'),(682,-1827,'paint')]:
        shape = loop([(-38,-112),(26,-112),(40,-79),(36,86),(-22,194),(-42,131)],18,21)
        x = shape[:,0]+width
        q = np.c_[x,shape[:,1]+z]
        base = top(q,0)
        base = np.vstack([base,base[0]])
        if mat=='black_plastic':
            m.grid(np.stack([base,base+[0,7,0]],1),mat,mirror=True)
            continue
        def row(t):
            r = base-[width,914,z]
            q = xyz(width-46*t-11*np.sin(t*np.pi),914+188*t,z-175*t)
            return q+r*[1-.35*np.sin(t*np.pi),1-t,1-.40*t-.17*np.sin(t*np.pi)]
        m.grid(np.stack([row(t) for t in steps(19)],1),mirror=True,cap=True)
    u = steps(56)[:,None]
    profile = loop([(-98,9),(-89,15),(-37,18),(41,13),(95,-5),
                    (97,-14),(75,-19),(6,-13),(-68,-7),(-97,1)],6,10)
    z,y = np.vstack([profile,profile[0]]).T
    p = xyz(u*690,1102+y*1.24+14*(1-u*u),-2045+z+62*u**2)
    m.grid(p,mirror=True,cap=True)
    # Two brake-only light guides cast into the underside of the aerofoil.
    # The gap is a structural web, so there is no centre parking-light glow.
    x = np.linspace(37,192,21)
    z = -2143+62*(x/690)**2
    m.tube(xyz(x,1114,z),8,'lamp_black',mirror=True)
    m.tube(xyz(x,1114,z-6),5,'emit_brake',mirror=True)
    m.tube(xyz(x,1114,z-9),6.1,'lens_red',mirror=True)


def skirts(body):
    m = body.m
    valance(body,0,7.49,[(-95,3),(-82,-26),(13,-26),(23,-22),(24,-14),
                          (21,-7),(6,2),(-17,5),(-95,3)])
    valance(body,10.72,19.19,[(-80,0),(-64,-25),(12,-24),(18,-19),
                              (19,-11),(17,-9),(1,3),(-80,0)])
    valance(body,22.86,30,[(-50,8),(-40,-20),(13,-20),(18,-14),(13,-7),(-5,9),(-50,8)])
    for end,width in ((932,956),(-932,945)):
        m.box([width-87,183,end],[178,103,10],'rubber',mirror=True,shade=68)
    x = np.linspace(-631,631,52)
    m.grid(np.stack([xyz(x,h,z+57*(x/630)**2) for h,z in [(134,-1340),(145,-1672),(193,-1901),
                          (237,-2021),(290,-1931),(228,-1646)]],1),'carbon',shade=[50,62,81,104,72,41])
    floorpan(m.car,586,2010,-1510)


def build(car):
    b = Patch(car.mesh,cage(),press,29)
    for z in [1285,-1285]:
        wheel_opening(b.side(),arch(z,330,348,343,2.01,6))
    glasshouse(b)
    nose(b)
    back(b)
    shutlines(b)
    mirrors(b)
    spoiler(b)
    skirts(b)
    b.draw(paint)
    measure(car,b,1138)
