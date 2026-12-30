"""81 · Skarv Sula, turbo five, 1994 hillclimb conversion.

An Ur-quattro silhouette. The rectangular wheel boxes are straight folded
metal, separate from the round cutouts in them. A horizontal grille let
into the front air dam exposes the intercooler. The rear glass runs from
the end of the almost level roof right down to the hatch spoiler.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from mesh import xyz, fade, steps, unit, loop, circle, rect, rounded
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges, lattice, wing_section, upright


PLAN = [
    (2211,0),(2209,201),(2202,432),(2195,641),(2182,793),(2152,870),
    (2102,904),(1996,919),(1792,929),(1540,936),(1270,938),(1067,935),
    (844,927),(762,882),(690,826),(356,823),(35,822),(-286,823),
    (-423,828),(-542,886),(-680,919),(-924,928),(-1270,931),(-1599,928),
    (-1858,919),(-2010,901),(-2084,865),(-2113,782),(-2128,612),
    (-2137,429),(-2146,237),(-2151,0)]
NOSE = [(154,84),(159,35),(188,28),(247,54),(305,40),(355,11),(392,-1),
        (482,0),(496,13),(501,90),(538,99),(694,114),(714,124),(736,181)]
BOX = [(173,87),(181,18),(228,7),(341,6),(421,5),(476,3),(499,0),
       (533,1),(668,1),(696,6),(716,97),(736,106),(782,117),(812,143)]
DOOR = [(174,39),(182,-16),(229,-13),(254,1),(366,5),(468,1),(484,0),
        (497,5),(652,0),(684,0),(706,7),(735,22),(804,39),(834,63)]
REAR = [(230,159),(243,59),(284,31),(315,18),(359,-9),(454,-7),(479,0),
        (494,72),(531,104),(594,111),(755,122),(837,127),(870,139),(884,164)]


def cage():
    lo = sweep(PLAN,[(0,NOSE),(4,NOSE),(7,BOX),(12,BOX),(14,DOOR),(18,DOOR),
                     (20,BOX),(24,BOX),(27,REAR),(31,REAR)])
    k = np.arange(32)
    # The upper metal is much narrower than the turrets. Match the upper
    # crease across the door even where the box flares step out underneath.
    waist = lo[:,-1]
    waist[5:27,0] = [737,780,802,811,811,809,806,799,790,783,778,776,
                      777,778,780,783,787,791,793,793,788,767]
    waist[5:27,1] = [740,751,765,781,805,824,842,856,860,864,867,870,
                      873,877,882,885,888,892,892,891,890,889]
    for j in range(5,27):
        offset = 0 if j>14 and j<19 else 12
        z = PLAN[j][0]
        lo[j,-2,:] = waist[j]+[14,-16,0]
        lo[j,-3,:] = [min(836,waist[j,0]+26+offset),741-.019*z,z]
        lo[j,-4,:] = [min(843,waist[j,0]+32+offset),710-.023*z,z]
        lo[j,-5,1] = 679-.023*z
        lo[j,-6,1] = 657-.023*z
    # Curved returns on the two ends of the wheel boxes. Do not carry
    # their full widths across the tighter plan of the upper cabin.
    for i,(w,z) in enumerate([(722,2028),(773,2013),(801,1981),(810,1925)],4):
        for j in range(10,14):
            lo[i,j,0] = w+15*(13-j)
            lo[i,j,2] = z+15*(13-j)
    for i,(w,z) in enumerate([(795,-1834),(791,-1908),(781,-1940),(734,-1955)],24):
        for j in range(10,14):
            lo[i,j,0] = w+14*(13-j)
            lo[i,j,2] = z-11*(13-j)
    # Carry the full lamp rails to the return before starting the fold.
    for j in (4,5,6):
        lo[j,8:,1] = [496,507,540,691,710,734+4*(j-4)]
    lo[5,8:,0] = [864,848,837,834,820,783]
    lo[6,8:,0] = [897,891,887,886,862,809]
    lo[5,8:,2] = [2135,2093,2081,2066,2049,2005]
    lo[6,8:,2] = [2104,2072,2060,2047,2028,1980]
    lo[7,8:,1] = [510,577,657,702,738,767]
    lo[7,8:,2] = [1984,1983,1975,1956,1944,1920]
    lo[6,7,1] = 467
    lo[5,7,1] = 476
    lo[26,8:10,0] = 844
    lo[26,7:12,1] = [499,568,631,749,837]
    lo[26,7:12,2] = [-1994,-1988,-1983,-1975,-1962]
    lo[25,7:12,2] += [35,49,56,17,15]
    lo[11:17,-1,0] = [801,799,798,795,786,781]
    lo[11:17,-2,0] = lo[11:17,-1,0]+15
    lo[10:22,-1,1] -= 18
    lo[10:22,-2,1] -= 18
    # Keep the width of the box past the crown of the front wheel.
    crease = np.array([694,709,714,718,721,725])
    lo[7:13,8,1] = crease-19
    lo[7:13,9,1] = crease
    lo[7:13,10,1] = crease+14
    lo[7:13,11,1] = crease+27
    def rail_knots(table):
        return PchipInterpolator([q[0] for q in table],rail([q[1:] for q in table]))(k)
    sill = rail_knots([(0,973,0,894),(2,958,355,891),(4,884,651,876),
                       (5,828,711,865),(7,694,745,862),(13,112,757,869),
                       (17,-505,758,882),(21,-1130,751,898),(23,-1398,735,905),
                       (25,-1639,656,913),(27,-1805,556,919),
                       (30,-1886,182,926),(31,-1889,0,927)])
    upper = rail_knots([(0,236,0,1278),(2,214,317,1272),(4,158,563,1263),
                        (6,48,614,1262),(12,-210,620,1266),(18,-573,619,1265),
                        (22,-810,613,1261),(25,-970,600,1250),(27,-1028,523,1249),
                        (30,-1056,206,1259),(31,-1059,0,1261)])
    roof = []
    for t in (.15,.58,.9):
        p = (1-t)*waist+t*sill
        z = p[:,2]
        p[:,0] -= 18*fade(410,771,z)*fade(1685,1168,z)*fade(554,778,p[:,0])*t
        p[:,1] += fade(738,1056,z)*(np.interp(z,[700,966,1284,1791,2135],
                                            [863,889,861,801,715])-p[:,1])
        roof.append(p)
    for t in (0,.056,.38,.84,.97,1):
        p = (1-t)*sill+t*upper
        p[:,0] += 11*4*t*(1-t)*fade(2,6,k)*fade(31,26,k)
        p[:,1] += 5*np.sin(t*np.pi)
        roof.append(p)
    crown_z = np.interp(k,[0,3,7,17,25,30,31],[164,87,-42,-494,-843,-935,-976])
    for t in (.98,.91,.47,0):
        z = crown_z+t*(upper[:,2]-crown_z)
        top = 1316-.000047*(z+335)**2
        roof.append(xyz(upper[:,0]*t,upper[:,1]*t**5+top*(1-t**5),z))
    return np.concatenate([lo,np.stack(roof,1)],1)


def press(p,u,v):
    x,y,z = p.T
    # Pull the nose back above its bumper blade. The return folds squarely
    # at the lamps, which stand in a separate black surround.
    y += 14*fade(1063,1445,z)*fade(2026,1844,z)*fade(612,780,y)*fade(591,440,x)
    x -= 9*fade(650,821,x)*fade(312,176,y)
    # The leading and trailing parts of the flat fender face meet the
    # wheel opening exactly at full track width.
    for axle,edge in ((1270,945),(-1270,939)):
        d = np.hypot(z-axle,np.maximum(0,y-330))-358
        x += (edge-x)*fade(83,2,d)*fade(745,694,y)*fade(656,817,x)
    return p


def zones(p,uv):
    u,v = uv.T
    i = np.where((v>12)&(p[:,1]>701),2,np.where((u>6)&(u<26),1,0))
    return i,{0:{},1:dict(uv=panel_uv),2:dict(uv=deck_uv)}


def windows(b):
    s = b.view('greenhouse',lambda p,uv:p[:,[2,1]],
               (b.sample[:,0]>527)&(b.grid[:,1]>16.72))
    front_pane = loop([(719,879),(-295,904),(-324,1247),(21,1244),
                       (96,1220),(613,951)],[12,9,16,27,42,21])
    quarter = loop([(-367,903),(-1239,924),(-1268,976),(-878,1244),(-393,1246)],13)
    window(s,front_pane,rubber=17)
    window(s,quarter,rubber=19)
    pillar = loop([(-374,903),(-288,901),(-318,1246),(-403,1246)],7)
    planar(s,pillar,3,'black_plastic')
    seam(s,[(-330,906),(-356,1248)],2.3,offset=5)
    seam(s,[(715,868),(57,1252),(-922,1260),(-1310,983)],r=3,bend=29)
    wind = screen(b,1,969,.52)
    glass = loop([(-722,964),(-652,912),(0,904),(652,912),(722,964),
                  (603,1558),(531,1625),(0,1647),(-531,1625),(-603,1558)],40)
    window(wind,glass,front=True,mirror=False,rubber=21,drop=4)
    wipers(wind,[(-632,969),(-51,977)],554)
    rear = screen(b,-1,-1850,.55)
    hatch = loop([(-588,1039),(-555,953),(0,952),(555,953),(588,1039),
                  (554,1567),(481,1657),(0,1676),(-481,1657),(-554,1567)],43)
    window(rear,hatch,mirror=False,rubber=18,drop=4)
    defrost(rear,np.arange(1016,1635,42),lambda y:532-.079*(y-1016))
    fit(b.m.car,b,wind,(904,1645,(690,979)),(-1737,881),eye_drop=222,pad_back=0)
    # Dish the hub towards the driver to clear the visor through a full turn.
    at = b.m.car.s['steering']['at']
    at[2] = round(at[2]-.054,5)
    cockpit_badges(b.m.car,wheel=('alu',23.8,32))
    triangle = loop([(756,869),(530,881),(527,974)],10)
    planar(s,triangle,3,'black_plastic')
    planar(s,triangle,-28,'lining',inside=True)
    rim = loop([(-125,-60),(-117,54),(61,63),(125,43),(122,-62)],15)
    cast_mirror(s,[601,924],[936,928,576],rim*.89,
                [(.05,79),(.47,74),(.89,56),(.98,32),(1,3),(.947,-37)],'black_plastic',yaw=.19)


def surfaces(b):
    s,m = b.side(),b.m
    # Long frameless door set back between the projecting wheel boxes.
    seam(s,[(704,868),(657,740),(676,555),(668,246),
            (-318,244),(-365,488),(-335,909)],bend=17)
    latch = rect(-159,769,164,45,13)
    bezel(s,latch,20,radius=5,material='black_plastic')
    tab = rect(-157,775,130,23,11)
    bead(s,tab,[(0,-8),(1,3),(4,8)],'black_gloss')
    planar(s,inset(tab,4),8,'steel')
    m.oval(s([-131,732],2),[7,10,10],'chrome',sides=14,mirror=True)
    # Three pressure outlets in the base of the sail behind the glass.
    vents = loop([(-1814,849),(-1355,853),(-1357,893),(-1770,892)],6)
    planar(s,vents,2,'black_plastic')
    slats(s,-1764,-1365,[860,873,886],5,2.8,'black_gloss')
    seam(s,[(-1391,753),(-1382,841),(-1517,841),(-1526,754)],2.1,13,
         closed=True,mirror=False)
    # Level rub strip. Its upper edge leads into the two bumper returns.
    z = np.linspace(-938,938,143)
    p = np.stack([s(np.c_[z,498+z*0+y],x) for y,x in [(-8,-1),(-7,6),(0,8),(9,2)]],1)
    m.grid(p,'black_plastic',mirror=True,flip=True)
    m.tube(p[:,2],1.7,'steel',mirror=True)
    # A thin dark hem on the edge of each pressed wheel arch.
    for z in [1270,-1270]:
        path = arch(z,333,359,360,2.17,11)
        path = path[path[:,1]>202]
        normal = unit(np.gradient(path,axis=0))[:,[1,0]]*[1,-1]
        m.grid(np.stack([s(path+normal*i,h) for i,h in
                         [(0,-9),(0,2),(4,3),(7,-1)]],1),'rubber',mirror=True)
    # Bonnet vents and clips. Keep the paint's five diagonal marks.
    top = b.above(1,694)
    seam(top,[(0,2020),(567,2008),(732,1949),(712,886),(555,993),(0,1064)],bend=17)
    aperture = loop([(71,1720),(301,1704),(358,1152),(103,1126)],25)
    bezel(top,aperture,58,radius=7,material='black_plastic')
    lattice(top,inset(aperture,11),-38,17,1.8)
    for h in np.linspace(1201,1664,7):
        u = np.linspace(116-(h-1184)*.042,336-(h-1184)*.099,25)
        base = top(np.c_[u,h+u*0])
        m.grid(np.stack([base+[0,y,z] for y,z in
                         [(-42,-40),(13,8),(16,17),(14,24),(-36,1)]],1),'carbon',mirror=True)
    for x,z in [(586,1815),(566,1025)]:
        planar(top,circle(x,z,24,24,23),4,'steel')
        m.tube([top([x-15,z-8],7),top([x+14,z+8],9)],4,'chrome',mirror=True)


def cooler(b):
    f,m = b.end(1),b.m
    # A single squared fascia. Nine gloss louvres and a grille badge
    # between two deep glass-clad headlight assemblies.
    plane = b.view('front',lambda p,uv:p[:,[0,1]],b.sample[:,2]>1916)
    plane.reverse = 1
    profile = rect(0,615,1624,181,9,13)
    bezel(plane,profile,89,False,7,material='black_plastic')
    bead(plane,profile,[(5,-10),(8,-2),(14,-2),(19,-14)],'black_gloss',False)
    block = rect(0,613,860,165,5)
    m.box([0,615,2031],[876,194,12],'black_plastic',shade=43)
    lattice(plane,block,-53,18,1.4,False,mat='black_plastic')
    slats(plane,-438,438,np.linspace(546,683,9),-8,5.6,'black_gloss',False)
    slats(plane,541,690,[137,271,418],-31,5.4,'black_plastic',vertical=True)
    mark(plane,'crest',0,615,114,106,12,'chrome')
    lamp = rect(605,614,367,151,9)
    planar(plane,lamp,-56,'lamp_black')
    bead(plane,lamp,[(0,-49),(1,-7),(6,-3),(11,-9)],'steel')
    for x,w in [(498,67),(673,94)]:
        optic(plane,x,613,w,64,16,.47)
    slats(plane,537,691,[569],-10,4,vertical=True)
    slats(plane,555,668,np.arange(463,779,9),-6,1.4,'lens',vertical=True)
    planar(plane,inset(lamp,7),-3,'lens',pitch=13)
    lights(m.car,plane,659,615)
    marker = rect(917,614,91,157,9)
    bezel(f,marker,28,radius=6,material='black_gloss')
    planar(f,inset(marker,6),-10,'alu')
    planar(f,inset(marker,6),-3,'lens')
    seam(f,[(0,508),(768,508),(1464,501)],bend=22)
    marker = rect(1815,430,89,40,9)
    planar(b.side(),marker,2,'rubber')
    planar(b.side(),inset(marker,4),5,'gold')
    planar(b.side(),inset(marker,3),7,'lens_orange')
    # The stone guard and silver fins sit behind a three-part cutout.
    mouth = loop([(-481,193),(-530,321),(530,321),(481,193)],14)
    bezel(f,mouth,99,False,11)
    slats(f,-497,497,np.arange(208,311,9),-73,3.2,'steel',False)
    m.box([0,255,2011],[1640,139,92],'black_plastic',shade=33)
    lattice(f,inset(mouth,14),-38,24,1.9,False,mat='black_plastic')
    side = loop([(538,196),(586,317),(861,316),(856,197)],12)
    bezel(f,side,62,radius=10)
    lattice(f,inset(side,14),-29,23,1.7)
    # Carry the slats around both side apertures as one air dam.
    for h in (233,283):
        x = np.linspace(0,864,71)
        p = f(np.c_[x,x*0+h],2)
        m.grid(np.stack([p+[0,y,z] for y,z in [(-6,-19),(-6,2),(-3,6),
                            (4,6),(6,2),(6,-19)]],1),mirror=True)
    q = rect(566,386,183,52,10)
    bezel(f,q,29,radius=5)
    optic(f,565,386,73,18,9,.32,'gold')
    planar(f,inset(q,6),-3,'lens_orange')
    # Pair of steel tow eyes fastened through the cooling tray.
    a = f([668,252],17)
    m.tube(a+xyz(27*np.cos(2*np.pi*steps(32)),30*np.sin(2*np.pi*steps(32)),0),
           6,'red',mirror=True)
    m.tube([a+[0,30,0],a+[0,66,-56]],7,'steel',mirror=True)


def hatch(b):
    rear,m = b.end(-1),b.m
    # Amber corners, deep red stops and a full ribbed rear garnish. The
    # horizontal ribs line up with the vents below the large quarterlights.
    face = loop([(-1026,551),(-904,829),(904,829),(1026,551)],15)
    bezel(rear,face,85,False,7,material='black_plastic')
    centre = rect(0,682,1144,258,8)
    planar(rear,centre,-43,'lamp_black',False)
    slats(rear,-582,582,np.arange(687,822,12),-8,4.7,'black_gloss',False)
    strip = rect(0,604,1165,87,9)
    planar(rear,strip,-16,'red',False,shade=117)
    planar(rear,strip,-6,'lens_red',False)
    plate = Plane(m,[0,721,-2018],[1,0,0],[0,1,.05])
    register(plate,0,0,469,119)
    mark(rear,'brand',0,598,339,41,3,'chrome')
    bank = loop([(602,581),(933,581),(906,664),(602,664)],13)
    bead(rear,bank,[(0,-26),(5,-9),(16,-8),(23,-23)],'emit_tail')
    planar(rear,inset(bank,21),-14,'emit_brake')
    planar(rear,inset(bank,3),-3,'lens_red')
    turn = loop([(596,686),(924,686),(868,817),(596,817)],13)
    for x in [665,820]:
        optic(rear,x,749,62,47,19,.47,'gold')
    slats(rear,711,791,np.arange(622,863,11),-7,1.3,'alu',vertical=True)
    planar(rear,turn,-4,'lens_orange')
    rev = rect(665,723,109,43,9)
    optic(rear,665,723,48,20,3,.32,'chrome')
    slats(rear,709,738,np.arange(621,715,9),-1,1.5,'alu',vertical=True)
    planar(rear,inset(rev,2),1,'lens')
    seam(rear,[(0,523),(758,521),(969,515),(1359,498)],bend=17)
    m.oval(rear([0,850],5),[9,11,6],'chrome',sides=14)
    tag = rect(708,386,175,46,6)
    planar(rear,tag,3,'black_plastic')
    planar(rear,inset(tag,3),6,'red')
    planar(rear,inset(tag,4),9,'lens_red')
    for x in (480,588):
        tip(m.car,x,259,-2146,46,slash=.22)
    # A two-element wing with broad swept uprights extending back from
    # either side of the glass. The lower airfoil closes the edge of the lid.
    foot = loop([(-1678,843),(-1922,1107),(-2156,1119),(-2077,869)],16)
    upright(m,foot,[(678,.98,0,0),(688,1,1,0),(728,1,1,0),(733,.96,2,0)])
    wing_section(m,727,loop([(-78,12),(-61,17),(80,7),(84,-10),(3,-24),(-79,-18)],9,13)[::-1],
                 lambda t:952+6*t*t,lambda t:-2020+16*t*t)
    wing_section(m,849,loop([(-122,17),(-69,19),(112,0),(109,-12),(41,-19),(-122,3)],6,10)[::-1],
                 lambda t:1113+4*t*t,lambda t:-2096+47*t*t,mat='carbon')
    cheek = loop([(-2218,1053),(-1896,1044),(-1886,1106),
                  (-2127,1171),(-2218,1171)],12)
    upright(m,cheek,[(842,.96,0,0),(852,1,0,0)])
    for z in (-1978,-2116):
        m.oval([853,1114,z],[5,7,7],'steel',mirror=True,sides=12)


def floor(b):
    valance(b,0,8.56,[(-96,12),(-95,-48),(57,-49),(65,-43),
                       (58,-23),(22,-10),(4,7),(-96,12)],taper=62,
             shade=[55,95,167,240,240,193,118,55])
    z = np.linspace(-900,902,91)
    w = b.side()(np.c_[z,z*0+218])[:,0]+3
    m = b.m
    m.grid(np.stack([xyz(w+d,h,z) for d,h in [(-91,235),(-41,229),
                    (7,188),(0,157),(-85,153)]],1),mirror=True,cap=True)
    m.grid(np.stack([xyz(w+d,h,z) for d,h in [(-84,151),(-79,120),
                    (7,119),(12,127),(12,146),(-45,164)]],1),'carbon',mirror=True,
           shade=[61,73,137,231,211,97],cap=True)
    for end,width in [(-900,939),(900,945)]:
        b.m.box([width-39,181,end],[89,111,12],'rubber',shade=67,mirror=True)
    valance(b,23.18,31,[(-77,0),(-38,-31),(15,-34),(27,-21),
                         (19,-10),(-27,13),(-77,0)],taper=20)
    x = np.linspace(-722,722,48)
    m.grid(np.stack([xyz(x,h,z+x*x*.00023) for h,z in
                     [(143,-1260),(142,-1644),(160,-1774),(255,-2110),(310,-2070)]],1),
           'carbon',shade=104)
    floorpan(m.car,651,1980,-1641)


def build(car):
    b = Patch(car.mesh,cage(),press,34)
    for z in [1270,-1270]:
        wheel_opening(b.side(),arch(z,333,359,360,2.17,11))
    windows(b)
    surfaces(b)
    cooler(b)
    hatch(b)
    floor(b)
    b.draw(zones)
    measure(car,b,1171)
