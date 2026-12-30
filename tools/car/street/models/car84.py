"""84 · Rabe Riss. A broad mid-engine, four-wheel-drive liftback.

A Corrado-like roof tracing with a straight cant rail, a steep cut at the
back of the quarterlight and a shallow rear screen between broad shoulders.
The engine sits below that screen. Air reaches it through two diagonal
inlets, one in each of the widened rear wings.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from mesh import xyz, unit, steps, fade, loop, rect, rounded, circle
from splines import Patch, sweep, rail, spline, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges, mount_switches, lattice, wing_section, upright


PLAN = [
    (2102,0),(2101,171),(2096,420),(2082,659),(2062,784),(2034,837),
    (1991,874),(1897,890),(1778,898),(1536,904),(1285,907),(1007,903),
    (904,887),(793,859),(583,852),(151,852),(-296,851),(-483,851),
    (-608,861),(-814,926),(-1048,948),(-1285,952),(-1574,944),
    (-1733,933),(-1840,909),(-1905,855),(-1933,767),(-1952,552),
    (-1964,259),(-1966,0)]
NOSE = [(172,119),(194,94),(206,23),(230,4),(307,-1),(439,0),(473,12),
        (482,52),(502,61),(543,62),(671,89),(704,107),(734,190),(767,315)]
FENDER = [(171,31),(200,27),(217,13),(239,6),(298,5),(436,1),(464,2),
          (491,0),(620,-5),(722,-3),(753,8),(773,34),(814,63),(838,94)]
DOOR = [(190,45),(198,31),(230,22),(265,12),(357,5),(448,1),(475,6),
        (508,1),(606,0),(657,3),(696,14),(792,26),(841,37),(856,64)]
HIP = [(171,53),(200,27),(212,17),(249,12),(318,8),(475,2),(503,7),
       (533,1),(653,-5),(737,-4),(779,6),(812,49),(895,90),(928,146)]
TAIL = [(227,123),(243,59),(284,23),(373,1),(468,-4),(524,0),(544,42),
        (552,70),(580,76),(661,80),(764,101),(887,116),(973,135),(998,168)]


def cage():
    lo = sweep(PLAN,[(0,NOSE),(4,NOSE),(8,FENDER),(12,FENDER),(13,DOOR),
                     (18,DOOR),(20,HIP),(23,HIP),(26,TAIL),(29,TAIL)])
    k = np.arange(len(PLAN))
    # Front return. The long ridge over each wheel dips to follow the
    # bonnet and runs out exactly at the forward door shut.
    lo[4,7:] = rail([(2015,766,482),(2001,761,503),(1994,760,541),
                     (1966,751,666),(1947,747,696),(1898,740,723),(1796,723,754)])
    lo[5,7:] = rail([(2004,817,481),(1981,808,511),(1967,799,543),
                     (1941,789,663),(1917,781,703),(1868,776,730),(1756,753,754)])
    lo[6,7:] = rail([(1971,854,483),(1940,850,511),(1926,843,561),
                     (1894,837,660),(1862,826,707),(1830,808,733),(1724,782,755)])
    lo[7,7:] = rail([(1889,887,484),(1865,884,559),(1840,877,627),
                     (1824,865,696),(1803,851,721),(1751,826,746),(1668,788,767)])
    for i in range(8,14):
        z,x = PLAN[i]
        h = np.interp(z,[790,1090,1310,1536,1778],[849,828,810,781,748])
        peak = np.interp(z,[790,1080,1285,1536,1778],[698,737,749,732,685])
        lo[i,8:,1] = [peak-117,peak-39,peak-9,peak+6,.5*(peak+h)+8,h]
        lo[i,8:,0] = [x+3,x+7,x-4,x-26,min(836,x-43),791+.007*(z-815)]
    lo[8,13,2] -= 115
    lo[9:14,-1,0] = [799,802,800,798,793]
    lo[13,-2,1] += 28
    lo[13,-1,1] += 2
    lo[13,-2,0] += 4
    lo[14:19,10:,1] += np.linspace(-9,33,5)[:,None]
    # The rear pressing rises up to a deep waist at the corner of the
    # lamp. The lower ledge pulls in beneath the hatch on both sides.
    for i in range(18,25):
        x = PLAN[i][1]
        h = [890,899,912,932,953,972,991][i-18]
        shoulder = [799,807,815,820,822,816,782][i-18]
        lo[i,-1,0] = shoulder
        lo[i,-1,1] = h
        lo[i,-2,0] = shoulder+.32*(x-shoulder)
        lo[i,-2,1] = h-20
        lo[i,-3,0] = shoulder+.71*(x-shoulder)
        lo[i,-3,1] = h-68
    lo[23,10:,2] += [15,25,40,61]
    lo[24,7:] = rail([(-1785,899,556),(-1777,899,696),(-1765,884,766),
                      (-1759,866,874),(-1744,855,925),(-1723,819,967),(-1711,774,984)])
    lo[25,7:] = rail([(-1843,836,554),(-1836,833,608),(-1829,824,665),
                      (-1818,809,767),(-1807,802,894),(-1784,790,964),(-1763,731,992)])
    lo[26,-1,:] = [676,994,-1786]
    lo[26,-2,:] = [714,966,-1805]
    def rail_knots(table):
        return PchipInterpolator([q[0] for q in table],rail([q[1:] for q in table]))(k)
    waist = rail_knots([(0,918,0,892),(2,890,402,885),(4,811,688,869),
                        (6,699,745,866),(10,310,758,873),(14,-151,762,882),
                        (17,-595,763,894),(20,-1034,759,922),(23,-1398,753,959),
                        (25,-1585,701,989),(27,-1707,536,1005),(29,-1723,0,1009)])
    header = rail_knots([(0,176,0,1270),(2,143,388,1264),(4,80,559,1252),
                         (6,-25,597,1252),(10,-198,607,1258),(15,-516,609,1257),
                         (20,-776,604,1250),(23,-888,589,1238),(26,-970,543,1230),
                         (28,-1004,317,1244),(29,-1014,0,1248)])
    roof = []
    lip = lo[:,-1]
    for t in (.11,.36,.755,.942):
        q = lip+t*(waist-lip)
        z = q[:,2]
        curve = 903-.049*(z-771)-.000076*(z-771)**2
        q[:,1] += fade(738,1022,z)*fade(810,590,q[:,0])*(curve-q[:,1])
        q[:,1] += 10*np.sin(np.pi*t)*fade(850,1462,z)
        roof.append(q)
    for t in (0,.056,.311,.702,.924,.979,1):
        q = waist+t*(header-waist)
        q[:,0] += np.sin(t*np.pi)*19*fade(3,8,k)*fade(27,24,k)
        q[:,1] += 11*np.sin(t*np.pi)
        roof.append(q)
    mid = np.interp(k,[0,3,7,17,22,25,29],[88,38,-116,-554,-706,-775,-908])
    for t in (.966,.897,.61,.251,0):
        z = t*header[:,2]+(1-t)*mid
        y = 1308-.000068*(z+338)**2
        roof.append(xyz(header[:,0]*t,header[:,1]*t**5+y*(1-t**5),z))
    return np.concatenate([lo,np.stack(roof,1)],1)


BONNET = PchipInterpolator([400,742,904,1021,1285,1536,1781],
                            [875,863,841,824,806,776,742])


def press(p,u,v):
    x,y,z = p.T
    # The wheel openings have a pressed lip with a long soft shoulder,
    # distinct from the very flat door pressing between the two arches.
    for axle,edge in ((1285,930),(-1285,964)):
        d = np.hypot(z-axle,np.maximum(0,y-336))-351
        x += (edge-x)*fade(112,6,d)*fade(750,680,y)*fade(714,837,x)
    # Blend the outer edge of the bonnet into the crease through the
    # scuttle. This rail is considerably straighter than the arch below.
    t = fade(6,8.5,u)*fade(14,12,u)*fade(11.9,13.2,v)*fade(17,15,v)
    h = BONNET(np.clip(z,400,1781))
    y += t*(h+(808-x)*.14-y)
    # Keep the tyres tucked just inside the rolled lip. Maintain the
    # straight sill under the scoop without carrying a second flare.
    x -= (13*fade(786,1191,z)+29*fade(-675,-1018,z))*fade(851,952,x)
    x += 7*fade(681,808,x)*fade(593,669,y)*fade(756,686,y)
    # Deform the actual skin into a tapering duct entry. The deep wall
    # forms the forward face of the rear fender.
    x -= 59*fade(-189,-538,z)*fade(-778,-523,z)*fade(289,432,y)*fade(812,673,y)*fade(640,766,x)
    # A shallow raised centre in the front bonnet.
    y += 13*fade(355,259,x)*fade(895,1152,z)*fade(1951,1626,z)*fade(631,769,y)
    return p


def zones(p,uv):
    u,v = uv.T
    # Vinyl belongs on the flat door, between the rubbing rail and latch.
    def side(q,sign):
        return panel_uv(xyz(q[:,0],(q[:,1]-243)/.721,q[:,2]-77),sign)
    i = np.where((v>12)&(p[:,1]>681),2,np.where((u>7)&(u<24),1,0))
    return i,{0:{},1:dict(uv=side),2:dict(uv=deck_uv)}


def panes(b):
    side = b.view('upper',lambda p,uv:p[:,[2,1]],
                  (b.sample[:,0]>527)&(b.grid[:,1]>17.44))
    main = loop([(682,884),(-461,913),(-446,1237),(-177,1238),(-44,1226),
                 (30,1195),(543,959)],[8,6,25,46,54,24,30])
    fixed = loop([(-522,913),(-1303,970),(-789,1221),(-513,1237)],[8,27,64,14])
    window(side,main,rubber=17)
    window(side,fixed,rubber=20)
    # This thick gloss pillar and the wedge of dark glass behind it
    # form one outline on the outside of the car.
    cap = loop([(-436,909),(-418,1243),(-528,1242),(-546,913)],7)
    bead(side,cap,[(0,-9),(1,3),(4,5)],'black_plastic')
    planar(side,inset(cap,2),5,'black_gloss')
    b.m.tube(side(np.c_[np.linspace(-499,-477,28),np.linspace(915,1236,28)],7),
             2.4,'rubber',mirror=True)
    seam(side,[(727,875),(40,1237),(-99,1264),(-802,1257),(-1348,979)],2.3,52)
    # The inner plate closes onto the A pillar and the upper door card.
    quarter = loop([(708,875),(458,881),(474,1007),(508,1005)],13)
    planar(side,quarter,4,'black_plastic')
    bead(side,quarter,[(0,4),(0,-26)],'rubber')
    planar(side,quarter,-26,'lining',inside=True)
    frame = loop([(-108,-47),(94,-61),(121,2),(109,36),(38,58),(-113,53)],31)
    cast_mirror(side,[568,922],[919,931,546],frame,
                [(.19,85),(.44,82),(.7,69),(.906,48),(.986,23),(1,-12),(.938,-34)],yaw=.32)
    wind = screen(b,1,913,.53)
    glass = loop([(-696,983),(-646,926),(0,921),(646,926),(696,983),
                  (593,1544),(513,1621),(0,1651),(-513,1621),(-593,1544)],49)
    window(wind,glass,front=True,mirror=False,rubber=19,drop=5)
    wipers(wind,[(-618,988),(-69,991)],544)
    hatch = screen(b,-1,-1715,.65)
    screen_loop = loop([(-660,1102),(-616,1037),(0,1033),(616,1037),(660,1102),
                        (567,1605),(497,1671),(0,1688),(-497,1671),(-567,1605)],39)
    window(hatch,screen_loop,mirror=False,rubber=24,drop=5)
    defrost(hatch,np.arange(1090,1638,43),lambda y:629-.201*(y-1069))
    b.m.tube(hatch(rounded([(128,1016),(50,1105),(-118,1121)],9),14),9,'black_plastic')
    b.m.tube(hatch(rounded([(-424,1148),(81,1114)],8),11),7,'black_gloss')
    b.m.oval(hatch([128,1016],13),[16,13,16],'rubber',sides=15)
    fit(b.m.car,b,wind,(921,1651,(680,996)),(-1644,987),
        eye_drop=217,pad_back=0,seat_z=-243)
    cockpit_badges(b.m.car,wheel=('yellow',-37,40))
    # Bulkhead window between the compartment and the engine bay.
    b.m.box([0,850,-865],[1312,107,48],'lining',shade=73,inside=True)
    for x in [-611,611]:
        b.m.tube([[x,771,-867],[x*.86,1213,-951]],19,'black_plastic',inside=True)
    b.m.tube([[-555,1209,-932],[555,1209,-932]],16,'black_plastic',inside=True)
    # A ribbed alloy plenum visible under the back window.
    m = b.m
    m.box([0,927,-1270],[1049,37,561],'black_plastic',shade=69)
    m.oval([0,964,-1134],[392,44,114],'alu',32,.38)
    for z in range(-1199,-1062,23):
        m.tube([[-321,1006,z],[321,1006,z]],5,'steel')
    for x in (93,263):
        m.tube([[x,969,-1203],[x,979,-1271],[x,971,-1382],[x,887,-1458]],
               41,'black_gloss',mirror=True)
        for z in [-1279,-1336]:
            m.tube([[x,977,z],[x,976,z-13]],43,'alu',mirror=True)


def doors(b):
    s,m = b.side(),b.m
    seam(s,[(727,875),(768,743),(749,294),(-409,286),(-487,496),
            (-510,750),(-498,913)],bend=40)
    pocket = loop([(-447,770),(-440,807),(-405,825),(-235,825),
                   (-209,779),(-231,761),(-405,759)],14)
    bezel(s,pocket,25,radius=6)
    latch = rect(-328,801,221,31,9)
    bead(s,latch,[(0,-15),(1,6),(5,11)],'black_plastic')
    planar(s,inset(latch,4),11,'black_gloss')
    m.oval(s([-415,802],13),[7,10,10],'steel',mirror=True,sides=13)
    for a,c in [(-488,748),(755,877)]:
        u = np.linspace(a,c,max(8,round((c-a)/19)))
        h = 475-.009*u
        m.grid(np.stack([s(np.c_[u,h+y],d) for y,d in
                         [(-16,-8),(-16,4),(-8,9),(9,9),(15,6),(17,-9)]],1),
               'black_plastic',cap=True,flip=True,mirror=True)
    # A single diagonal opening rather than the Krahe's square boxes.
    # Three guide vanes curl back under the widening rear quarter panel.
    duct = loop([(-548,351),(-634,307),(-831,366),(-901,702),
                 (-851,781),(-768,788),(-598,637)],[27,38,26,34,27,23,36])
    bezel(s,duct,98,radius=13)
    lattice(s,inset(duct,24),-64,28,2.1,mat='black_gloss')
    lip = loop([(-791,357),(-841,396),(-898,686),(-860,765),
                (-833,758),(-804,665)],18)
    bead(s,lip,[(0,-38),(1,9),(7,18),(14,20)],'black_plastic')
    planar(s,inset(lip,10),19,'carbon')
    for row in (392,496,604):
        t = steps(17)
        z = (-568-.21*(row-392))*(1-t)+(-819-.16*(row-392))*t
        y = row+39*t-17*t*t
        p = s(np.c_[z,y])
        m.grid(np.stack([p+[x,dy,0] for x,dy in
                         [(-51,-9),(-7,-7),(2,-3),(2,3),(-6,7),(-47,12)]],1),
               'carbon',mirror=True)
    # The filler is a flush rounded rectangle just behind the back hub.
    seam(s,[(-1434,811),(-1453,918),(-1618,932),(-1609,822)],2,25,
         mirror=False,closed=True)
    marker = circle(829,513,31,27,26)
    bead(s,marker,[(0,1),(3,6),(6,4)],'rubber')
    planar(s,inset(marker,6),4,'steel')
    planar(s,inset(marker,5),6,'lens')
    for axle,w,power in [(1285,362,2.06),(-1285,368,2.13)]:
        path = arch(axle,338,w,348,power,5)
        wheel_opening(s,path,15)
        path = path[path[:,1]>193]
        out = unit(np.gradient(path,axis=0))[:,[1,0]]*[1,-1]
        m.grid(np.stack([s(path+out*i,d) for i,d in
                         [(0,-9),(0,3),(4,5),(21,4),(26,-1)]],1),mirror=True)
    top = b.above(1,667)
    seam(top,[(0,1948),(698,1919),(736,1831),(707,867),(518,955),(0,1013)],bend=39)
    # Dark scuttle return between the trailing edge of the bonnet and
    # the glass. Pins are outboard of the feather graphics.
    trim = loop([(-511,925),(0,956),(511,925),(487,949),(0,985),(-487,949)],10)
    planar(top,trim,3,'black_plastic',False)
    for x,z in [(607,1680),(614,1114)]:
        planar(top,circle(x,z,19,19,19),4,'alu')
        m.tube([top([x-9,z-9],8),top([x+11,z+13],7)],4,'chrome',mirror=True)


def face(b):
    front,m = b.end(1),b.m
    # Nose cut in three segments, with a single straight top line.
    grille = loop([(-411,508),(-431,680),(431,680),(411,508)],10)
    bezel(front,grille,91,False,7,material='black_plastic')
    slats(front,-403,403,np.arange(518,672,12),-66,2.1,'black_plastic',False)
    slats(front,511,679,[124,292,395],-26,5,'black_gloss',vertical=True)
    for h in (547,595,643):
        t = np.linspace(0,407+.11*(h-516),32)
        m.grid(np.stack([front(np.c_[t,t*0+h+dy],d) for dy,d in
                         [(-7,-39),(-11,-17),(-10,-5),(-6,0),(7,-2),(14,-25),(9,-39)]],1),
               'black_gloss',mirror=True,cap=True)
        m.tube(front(np.c_[t,t*0+h+4],0),2.6,'steel',mirror=True)
    badge = circle(0,594,63,64,38)
    bead(front,badge,[(0,-21),(0,10),(5,14),(9,9)],'black_gloss',False)
    planar(front,inset(badge,6),10,'black_plastic',False)
    mark(front,'crest',0,594,92,87,16,'alu')
    lamp = loop([(423,505),(440,682),(846,679),(849,506)],9)
    bezel(front,lamp,87,radius=6,material='black_plastic')
    bead(front,lamp,[(6,-61),(7,-9),(13,-5),(17,-9)],'steel')
    # One low-beam projector and a broader main beam inside the same
    # fluted housing. A separate little pilot light sits inboard.
    optic(front,549,594,85,72,17,.4)
    optic(front,736,594,83,74,14,.82)
    optic(front,458,538,13,16,12,.85,'gold')
    slats(front,533,655,np.arange(467,821,11),-7,1.3,'lens',vertical=True)
    slats(front,469,818,[540,653],-8,2,'alu')
    planar(front,inset(lamp,10),-3,'lens',pitch=12)
    lights(m.car,front,723,593)
    seam(front,[(0,488),(763,487),(1076,488),(1269,469)],2.8,bend=11)
    # Set the radiator and lower tray back in shadow. Keep them behind
    # the opaque front bezel, so no light leaks under the intake mesh.
    m.box([0,592,1887],[1080,233,35],'black_plastic',shade=38)
    m.box([0,317,1959],[1369,234,42],'black_plastic',shade=51)
    # Clear rectangular fog lamps and amber repeaters under the main units.
    lower = loop([(401,327),(391,449),(793,448),(824,325)],18)
    bezel(front,lower,76,radius=11)
    housing = loop([(415,340),(406,436),(777,436),(798,337)],9)
    bead(front,housing,[(0,-38),(4,-11),(9,-9)],'steel')
    optic(front,528,388,108,43,23,.4,'chrome')
    optic(front,710,386,66,42,18,.4,'gold')
    slats(front,351,421,np.arange(426,771,11),-12,1.7,'lens',vertical=True)
    planar(front,inset(housing,6),-6,'lens')
    tab = rect(1805,387,139,47,9)
    planar(b.side(),tab,3,'rubber')
    planar(b.side(),inset(tab,4),6,'gold')
    planar(b.side(),inset(tab,4),8,'lens_orange')
    # Recessed plate pad, with a longer lower grille above the lip.
    pad = rect(0,384,534,122,12)
    bezel(front,pad,29,False,5,inside='black_plastic')
    register(front,0,383,476,97,-7)
    lower_mouth = loop([(-618,222),(-671,289),(671,289),(618,222)],25)
    bezel(front,lower_mouth,84,False,8,material='black_plastic')
    slats(front,-618,618,[231,246,262,278],-52,3,'black_plastic',False)
    slats(front,221,289,[97,373,568],-18,6,'black_plastic',vertical=True)
    lattice(front,inset(lower_mouth,11),-19,25,1.6,False,mat='black_gloss')


def hatch(b):
    m,r = b.m,b.end(-1)
    # Wide smoked lamps with two horizontal cells. A central satin
    # number plate panel bridges the banks across the back of the hatch.
    middle = rect(0,776,798,248,11)
    bezel(r,middle,61,False,7,material='black_gloss')
    planar(r,inset(middle,7),-24,'black_plastic',False)
    register(r,0,772,484,114,-8)
    for x in [295,343]:
        slats(r,679,872,[x],-19,4,'black_gloss',vertical=True)
    pocket = loop([(408,652),(441,901),(1017,896),(1125,652)],16)
    bezel(r,pocket,40,radius=7,material='black_plastic')
    red = loop([(425,666),(437,770),(1066,770),(1106,666)],13)
    # Broad incandescent chambers separated by internal ribs.
    for a,c,mat in [(447,622,'emit_tail'),(632,856,'emit_brake'),(863,1059,'emit_tail')]:
        slab = rect((a+c)/2,718,c-a,89,13)
        planar(r,slab,-34,'red',shade=109)
        bead(r,slab,[(0,-32),(4,-17),(9,-14)],'red')
        planar(r,inset(slab,8),-17,mat)
    slats(r,454,1061,np.arange(677,766,10),-6,1.6,'lens_red')
    planar(r,red,-2,'lens_red',pitch=14)
    smoked = loop([(438,787),(449,889),(1013,886),(1050,784)],11)
    amber = loop([(762,790),(756,887),(1009,884),(1042,788)],7)
    planar(r,smoked,-37,'red',shade=101)
    optic(r,536,838,76,41,18,.36,'chrome')
    optic(r,890,838,110,40,16,.47,'gold')
    planar(r,amber,-11,'lens_orange')
    slats(r,456,1014,[797,808,820,832,843,855,866,876],-7,2.1,'black_gloss')
    planar(r,smoked,-2,'lens',pitch=14)
    seam(r,[(0,559),(657,561),(741,575),(762,655)],bend=17)
    screen_view = screen(b,-1,-1715,.65)
    seam(screen_view,[(705,838),(689,920),(682,1096),(636,1412),
                      (589,1623),(524,1704),(0,1734)],2.2,bend=32)
    seam(r,[(0,538),(849,534),(1203,509)],2.5)
    mark(r,'brand',463,605,259,34,6,'steel')
    mark(r,'model',-523,606,167,34,6,'steel')
    mark(r,'crest',0,605,65,58,8,'alu')
    # The low wing follows the curve of the liftgate. Two exposed
    # links locate the raised blade above its dark recessed seat.
    top = b.above(-1,1522)
    base = rect(0,-1753,1236,65,21)
    planar(top,base,6,'black_plastic',False)
    for z in (-1773,-1735):
        m.tube([[493,993,z],[514,1040,z-72]],14,'steel',mirror=True)
        m.tube([[493,993,z],[503,1015,z-36]],21,'black_gloss',mirror=True)
    blade = loop([(-105,11),(-101,21),(-80,22),(74,-4),(90,-19),
                  (59,-26),(-61,-19),(-105,-7)],8,11)[::-1]
    wing_section(m,724,blade,lambda t:1060-29*t*t,lambda t:-1858+69*t*t,
                 lambda t:1-.26*t**6)
    wing_section(m,709,blade,lambda t:1045-29*t*t,lambda t:-1867+69*t*t,
                 lambda t:.87-.26*t**6,mat='black_gloss')
    third = rect(0,936,331,26,10)
    bead(r,third,[(0,-5),(3,3),(4,5)],'black_gloss',False)
    planar(r,inset(third,4),5,'red',False)
    planar(r,rect(93,936,125,16,5,8),7,'emit_brake')
    planar(r,inset(third,5),9,'lens_red',False)
    # A shallow black panel below the bumper and twin rolled outlets.
    tag = rect(792,399,157,49,9)
    bezel(r,tag,23,radius=5)
    planar(r,inset(tag,6),-11,'red')
    planar(r,inset(tag,6),-6,'lens_red')
    for x in [465,564]:
        tip(m.car,x,193,-1974,45,slash=.26)


def underside(b):
    # The inner edge rises behind the cooling intake, with a plain
    # continuous lower rim around each of the two wide front fenders.
    m = b.m
    s = spline([(0,2116),(385,2107),(712,2088),(821,2068),(872,2024),
                (900,1934),(923,1768),(924,1659)],89)
    line = np.vstack([s[:0:-1]*[-1,1],s])
    tray = []
    for h,d in [(218,-155),(113,-127),(109,-12),(116,-2),
                (124,0),(137,-11),(163,-39),(198,-55),(214,-73),(218,-155)]:
        tray.append(xyz(line[:,0]*(1+d/884),h,line[:,1]+d*fade(1600,2080,line[:,1])))
    m.grid(np.stack(tray,1),'carbon',cap=True,
           shade=[61,89,122,216,248,182,156,129,111,61])
    z = np.linspace(-907,916,85)
    x = 861+59*fade(-456,-822,z)+47*fade(628,889,z)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-106,254),(-33,232),(-9,204),(-6,166),(-1,145),(-74,146),(-106,254)]],1),
           mirror=True,cap=True)
    m.grid(np.stack([xyz(x+w,h,z) for w,h in
                     [(-108,143),(-89,113),(4,112),(11,118),(10,132),(-13,151),
                      (-97,150),(-108,143)]],1),'carbon',mirror=True,cap=True,
           shade=[45,75,136,208,235,174,88,45])
    for width,end in [(912,914),(924,-907)]:
        m.box([width-88,178,end],[176,122,16],'rubber',shade=64,mirror=True)
    m.box([823,175,1663],[167,104,14],'rubber',shade=61,mirror=True)
    m.box([807,187,-1666],[177,71,16],'rubber',shade=61,mirror=True)
    x = np.linspace(-855,855,66)
    m.grid(np.stack([xyz(x,h,z+x*x*.00021) for z,h in
                     [(-941,153),(-1421,128),(-1728,143),(-1919,215),
                      (-1949,258),(-1871,335)]],1),'carbon',shade=[55,76,94,129,176,61])
    strake = loop([(-1631,126),(-1864,147),(-1932,239),(-1675,196)],9)
    for w in (128,317,667):
        upright(m,strake,[(w-5,1,1,w*w*.00021),(w+5,1,1,w*w*.00021)],'carbon')
    floorpan(m.car,718,1871,-1440)


def build(car):
    b = Patch(car.mesh,cage(),press,34)
    panes(b)
    mount_switches(car)
    doors(b)
    face(b)
    hatch(b)
    underside(b)
    b.draw(zones)
    measure(car,b,1082)
