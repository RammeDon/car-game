"""72 · Mizuchi Kiba. A broad-shouldered early twin-turbo six.

BNR32 study. Long frameless door, short quarter glass, low level intake,
flush teardrop indicators, divided cooling slots and four equal round tails.
The black boot garnish rolls all the way around the corner lamps. The
rear blade rides on two swept body-colour fins, well outboard of the glass.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from mesh import xyz, fade, bell, steps, unit, loop, circle, rect
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges, lattice, wing_section, upright


# Plan at the line that runs from the amber lens to the top of the wheel.
WAIST = [(2265,0),(2264,196),(2257,401),(2240,588),(2211,734),
         (2150,831),(2054,882),(1910,897),(1744,903),(1560,910),
         (1360,915),(1163,913),(926,902),(711,893),(449,886),(143,882),
         (-165,881),(-464,883),(-712,891),(-919,908),(-1139,920),(-1360,925),
         (-1553,925),(-1762,922),(-1968,911),(-2116,883),(-2217,825),
         (-2270,717),(-2295,557),(-2307,370),(-2316,196),(-2319,0)]
# The face steps back at lamp height. A deep valance rolls underneath the boot.
JAW = [(160,113),(168,53),(193,48),(227,34),(309,2),(375,-5),
       (421,1),(457,-2),(497,-1),(526,5),(539,32),(539,99),
       (583,110),(645,130),(662,145),(676,185)]
BROW = [(169,77),(175,20),(207,18),(268,16),(344,6),(399,3),
        (440,2),(484,0),(534,0),(552,2),(567,5),(609,11),
        (663,16),(703,24),(725,39),(744,66)]
SILL = [(162,65),(166,16),(185,6),(212,17),(275,19),(345,9),
        (357,2),(368,6),(395,6),(514,0),(643,1),(711,4),
        (733,13),(786,24),(828,47),(853,68)]
HIP = [(270,153),(274,71),(294,35),(334,22),(366,14),(393,7),
       (411,1),(480,-1),(599,0),(673,2),(738,3),(794,5),
       (839,9),(894,18),(935,42),(952,68)]
STERN = [(254,204),(259,124),(277,94),(320,59),(391,15),(505,-3),
         (551,-10),(573,0),(585,91),(634,111),(728,99),(820,107),
         (838,107),(905,121),(947,151),(966,189)]


def cage():
    bottom = sweep(WAIST,[(0,JAW),(4,JAW),(7,BROW),(10,BROW),(13,SILL),
                          (17,SILL),(21,HIP),(24,HIP),(27,STERN),(31,STERN)])
    s = np.arange(32)
    def line(rows):
        return CubicSpline([r[0] for r in rows],rail([r[1:] for r in rows]),bc_type='natural')(s)
    # Belt rails. The flat above the rear wheel grows out of the side of
    # the door below the smoked quarterlight, then pinches into the lamp.
    e = bottom[:,-1]
    e[7:22,1] = [719,750,771,789,798,806,819,831,842,856,867,879,892,907,919]
    e[7:22,0] = [816,844,864,875,868,858,852,847,844,843,845,850,858,864,865]
    for j in (1,2):
        bottom[7:22,-1-j,1] = e[7:22,1]-[0,21,52][j]
        bottom[7:22,-1-j,0] = e[7:22,0]+j*16
    ledge = line([(0,907,0,905),(2,890,341,900),(4,815,641,879),
                  (5,745,746,872),(7,595,801,873),(12,185,813,878),
                  (16,-317,808,893),(20,-831,798,912),(23,-1194,773,929),
                  (25,-1407,719,937),(26,-1498,633,942),(28,-1587,408,953),
                  (30,-1620,132,960),(31,-1623,0,961)])
    # Raised wheel tops either side of the lower bonnet centre.
    hood = []
    for t in (.15,.45,.72,.92):
        row = e+(ledge-e)*t
        z = row[:,2]
        low = np.interp(z,[-1950,-1430,-570,0,700,1100,1600,1930,2157],
                           [948,922,872,849,820,800,762,711,668])
        edge = np.interp(z,[-1950,-1623,-920,-215,330,640,890,1360,1750,2130],
                            [962,961,916,890,876,872,899,831,758,679])
        weight = fade(-1890,-1530,z)*fade(2213,1960,z)
        row[:,1] = row[:,1]*(1-weight)+weight*(low+t*(edge-low))
        hood.append(row)
    cap = line([(0,137,0,1302),(2,121,263,1293),(4,56,509,1279),
                (5,-15,573,1270),(7,-144,608,1277),(11,-321,611,1286),
                (16,-574,610,1290),(20,-786,606,1279),(23,-937,594,1260),
                (24,-978,577,1253),(25,-1008,543,1248),
                (27,-1054,391,1254),(31,-1081,0,1262)])
    # Side glass leans in strongly. The roof retains a wide, flat centre.
    incl = fade(1,7,s)*fade(31,24,s)
    hoop = []
    for t,h in ((0,0),(.09,9),(.4,22),(.82,14),(1,0)):
        hoop.append(ledge+(cap-ledge)*t+xyz(h*incl,h*.49,h*(1-2*fade(7,22,s))*(1-incl)))
    top = CubicSpline([-1081,-940,-760,-505,-265,-101,137],[1262,1311,1331,1347,1345,1339,1302])
    ridge = np.interp(s,[0,3,7,14,20,24,29,31],[46,-34,-167,-451,-711,-894,-961,-983])
    for t in (.91,.66,.28,0):
        z = ridge+(cap[:,2]-ridge)*t
        y = top(z)*(1-t**3.1)+cap[:,1]*t**3.1
        hoop.append(xyz(cap[:,0]*t,y,z))
    return np.concatenate([bottom,np.stack(hood+hoop,axis=1)],1)


def press(p,u,v):
    x,y,z = p.T
    # A long muscular rear shoulder with a second low crease and a much
    # smaller pull at the front. A folded metal brow follows each tyre.
    flank = fade(670,842,x)
    x += 24*flank*fade(-535,-956,z)*fade(-2180,-1822,z)*fade(456,739,y)*fade(948,846,y)
    for axle,edge in ((1360,959),(-1360,968)):
        dr = np.hypot(z-axle,np.maximum(0,y-340))-356
        broad = 198 if axle>0 else 226
        strength = fade(broad,6,dr)*fade(841,708,y)*fade(16,12,v)
        x += flank*strength*(edge-x-12*fade(11,63,dr)-.155*np.maximum(dr,0))
    x -= flank*12*bell((y-251)/69)*fade(1140,661,abs(z))
    # A shallow cheek above the lower lip softens the transition from
    # the nearly flat front bumper to the rounded fender surface.
    x -= 24*fade(1723,1987,z)*fade(704,877,x)*fade(418,211,y)
    z -= 17*fade(2007,2192,z)*fade(527,809,x)*fade(493,288,y)
    z -= 17*fade(1720,2160,z)*fade(722,869,x)*fade(172,427,y)
    z += 45*fade(-1720,-2140,z)*fade(467,264,y)*fade(339,864,x)
    # A tiny downturn above the headlights, pressed bonnet and raised edge
    # of the boot. The two retaining pins sit on undisturbed paint.
    y += 14*fade(874,1196,z)*fade(2130,1794,z)*fade(696,766,y)*fade(527,471,x+.14*(z-1210))
    y += 19*fade(-1738,-2110,z)*fade(839,968,y)
    return p


def zones(p,uv):
    u,v = uv.T
    tag = np.where((v>15.5)&(p[:,1]>645),2,np.where((u>6)&(u<26),1,0))
    def bonnet(q,sign):
        x,y,z = q.T
        return deck_uv(xyz(x,y,z-121*fade(1513,960,z)),sign)
    return tag,{0:{},1:dict(uv=panel_uv),2:dict(uv=bonnet)}


def controls(car):
    # The donor Y spokes sit a quarter turn out. Clock the arms and boss
    # without changing the straight-ahead stripe, hand rests or shaft.
    x,y,z = car.p.T
    wheel = car.raw[:,18]==car.bone['steer']
    mat = car.raw[:,17]
    arms = wheel & (mat==car.material['black_gloss'])
    rotation = np.array([[0,1],[-1,0]])
    car.p[arms,:2] = car.p[arms,:2]@rotation
    car.norm[arms,:2] = car.norm[arms,:2]@rotation
    switch = wheel & (mat==car.material['red'])
    lower = switch & (y<0)
    x[lower] -= .021*np.sign(x[lower])
    y[lower] -= .006
    cockpit_badges(car,wheel=('yellow',38.7,46))
    # Fit the instruments as units. The display, its surround and the
    # housing are a single assembly fixed well behind the steering wheel.
    case = (car.raw[:,18]==0)&(mat==car.material['black_plastic'])&(y>.85)&(x>.246)&(z>.15)
    display = mat==car.material['gauge']
    trip = mat==car.material['trip']
    timer = (car.raw[:,18]==0)&(mat==car.material['black_plastic'])&(y>.85)&(x<-.25)&(z>.15)
    def map_range(mask,axis,low,high):
        a = car.p[mask,axis]
        car.p[mask,axis] = low+(high-low)*(a-a.min())/np.ptp(a)
    map_range(display,1,.915,.967)
    map_range(display,2,.459,.465)
    map_range(case,1,.903,.977)
    map_range(case,2,.469,.536)
    # A thin reveal connects the actual digital readout to its case.
    c = car.mesh
    c.box([397,941,473],[202,70,13],'black_plastic',inside=True)
    c.box([397,896,506],[215,32,60],'dash',inside=True)
    # The timing display sits to the right of the driver's instruments.
    x[timer|trip] += .219
    map_range(trip,1,.910,.948)
    z[trip] = .466
    map_range(timer,1,.900,.957)
    map_range(timer,2,.468,.535)
    c.box([-146,892,507],[174,31,54],'dash',inside=True)


def windows(b):
    side = b.view('greenhouse',lambda p,uv:p[:,[2,1]],(b.sample[:,0]>486)&(b.grid[:,1]>18.82))
    q = loop([(676,892),(-653,922),(-448,1272),(-174,1263),(-54,1233),
              (153,1142),(438,1007)], [26,16,24,76,83,60,46])
    window(side,q,rubber=17)
    vent = loop([(-701,927),(-1256,952),(-1101,1093),(-903,1220),
                 (-762,1255),(-501,1271)],[12,37,42,66,54,18])
    window(side,vent,rubber=21)
    planar(side,loop([(-709,927),(-641,922),(-440,1272),(-510,1273)],8),2,'black_gloss')
    seam(side,[(-678,923),(-477,1272)],2,offset=4)
    wind = screen(b,1,900,.50)
    front = loop([(-733,943),(-681,908),(0,895),(681,908),(733,943),
                  (615,1482),(572,1618),(499,1656),(0,1674),(-499,1656),
                  (-572,1618),(-615,1482)],64)
    window(wind,front,front=True,mirror=False,rubber=19,drop=3)
    wipers(wind,[(-590,968),(-17,978)],545)
    rear = screen(b,-1,-1619,.64)
    back = loop([(-645,1021),(-556,972),(0,974),(556,972),(645,1021),
                 (548,1510),(461,1544),(0,1571),(-461,1544),(-548,1510)],60)
    window(rear,back,mirror=False,rubber=24,drop=4)
    defrost(rear,np.arange(1046,1507,52),lambda y:578-(y-1046)*.141)
    fit(b.m.car,b,wind,(895,1674,(712,963)),(-1510,932),eye_drop=238,
        pad_back=0,seat_z=-303,rear_view=(34,1198,232,218))
    controls(b.m.car)
    # A triangular mirror foot behind the forward corner of the glass.
    triangle = loop([(722,882),(463,887),(477,989),(531,987)],11)
    bead(side,triangle,[(0,-27),(-1,-18),(0,4)],'black_plastic')
    planar(side,triangle,5,'black_gloss',pitch=11)
    planar(side,triangle,-27,'lining',inside=True)
    t = steps(41)[:-1]*np.pi*2
    outline = np.c_[np.cos(t),np.sin(t)]
    outline = np.sign(outline)*abs(outline)**.669*[106,52]
    outline[:,1] += .059*outline[:,0]
    cast_mirror(side,[576,921],[931,965,513],outline,
                [(.31,91),(.58,85),(.76,72),(.91,46),(.98,19),(1,-5),(.92,-36)],
                'paint','paint',.25)


def handles(b):
    s,m = b.side(),b.m
    # Lower shut line returns towards the latch at the base of the B post.
    seam(s,[(680,891),(691,809),(718,672),(710,305),(671,237),
            (-523,246),(-689,410),(-751,627),(-740,760),(-678,923)],bend=52)
    latch = rect(-456,800,167,47,19)
    bezel(s,latch,21,radius=7,inside='black_plastic')
    p = rect(-448,808,138,18,8)
    bead(s,p,[(0,-8),(1,0),(4,6)],'paint')
    planar(s,inset(p,4),6,'paint')
    m.oval(s([-532,798],1),[4,11,11],'chrome',mirror=True,sides=13)
    # A narrow crease stamped into the skirt. The trim strip follows the
    # curved door rather than bridging over it.
    z = np.linspace(-996,995,88)
    q = np.stack([s(np.c_[z,369-z*.016+y],x) for y,x in
                  [(-8,-1),(-6,4),(-3,6),(5,5),(8,0)]],1)
    m.grid(q,'paint',mirror=True,uv=panel_uv)
    seam(s,[(-956,221),(0,202),(980,212)],r=1.8,bend=61)
    q = rect(967,714,82,33,16)
    planar(s,q,3,'lamp_black')
    planar(s,inset(q,4),6,'gold')
    planar(s,inset(q,3),9,'lens_orange')
    seam(s,[(-1889,666),(-1889,806),(-1721,806),(-1721,666)],2.3,36,mirror=False,closed=True)


def intake(b):
    f,m = b.end(1),b.m
    # A raked grille sits almost completely under the plane of the bonnet.
    slot = loop([(-332,654),(332,654),(292,535),(-292,535)],10,11)
    bezel(f,slot,46,False,6,inside='black_plastic')
    for y in (577,613):
        x = np.linspace(-316,316,37)
        q = f(np.c_[x,y+x*0],-8)
        m.grid(np.stack([q+[0,h,d] for h,d in
                         [(-7,-16),(-7,1),(-4,5),(5,5),(7,0),(7,-17)]],1),'black_gloss')
    mark(f,'crest',137,594,66,62,9,'chrome')
    # A single round main optic, adjacent fluted driving beam and the
    # tapered amber side indicator, flush with the edge of the fender.
    shell = loop([(323,538),(373,647),(439,659),(668,657),
                  (754,635),(758,535)], [11,21,30,27,19,9])
    bezel(f,shell,66,radius=7)
    optic(f,453,595,72,48,16,.47)
    optic(f,632,594,66,49,10,1)
    planar(f,inset(shell,8),-5,'lens',pitch=14)
    slats(f,563,627,np.arange(398,521,10),-9,1.1,'lens',vertical=True)
    q = loop([(772,538),(765,633),(783,638),(943,621),(1032,578),
              (1044,551),(981,541)],[9,9,13,39,33,22,18])
    bezel(f,q,34,radius=5)
    optic(f,848,583,68,31,9,.45,'gold')
    optic(f,967,570,47,18,7,.55,'gold')
    planar(f,inset(q,6),-1,'lens_orange',pitch=15)
    lights(m.car,f,614,595)
    seam(f,[(336,528),(721,528),(1031,535),(1362,549)],bend=16,offset=1.8)
    # Pair of small ducts on top of the bumper.
    slot = loop([(148,422),(416,420),(433,487),(159,490)],11)
    bezel(f,slot,52,radius=6)
    slats(f,159,426,[444,462],-8,3.8)
    mouth = loop([(-494,215),(-443,363),(-391,382),(391,382),
                  (443,363),(494,215)],21,13)
    bezel(f,mouth,106,False,10,inside='black_plastic')
    slats(f,-446,446,np.arange(235,365,12),-72,3.8,'black_plastic',False)
    lattice(f,inset(mouth,15),-36,22,1.8,False,mat='black_plastic')
    # Flanking duct with a circular amber pilot and a separate oil cooler.
    side = loop([(536,227),(474,367),(514,378),(822,365),
                 (827,236),(780,222)],21)
    bezel(f,side,71,radius=12)
    slats(f,524,669,[296],-19,5,'black_gloss')
    optic(f,717,298,43,43,26,light='gold')
    bead(f,circle(717,298,50,50),[(0,-18),(5,-9),(10,-13),(13,-25)],'black_plastic')
    planar(f,circle(717,298,40,41),-14,'lens_orange')
    aux = loop([(913,230),(921,380),(1085,403),(1087,241)],14)
    bezel(f,aux,59,radius=9)
    slats(f,932,1071,np.arange(253,380,14),-21,2.6,'black_plastic')
    # Slim surround carries the shop mark. The two steel bonnet pins are
    # called out in the car's workshop story.
    plate = Plane(b.m,[0,424,2293],[1,0,0],[0,1,-.06])
    plate.reverse = 1
    m.box([0,426,2269],[310,112,37],'black_plastic')
    register(plate,0,0,297,100,2)
    top = b.above(1,649)
    seam(top,[(0,2071),(393,2054),(622,2013),(702,1739),(753,1169),
              (767,835),(649,898),(331,979),(0,1010)],bend=51)
    pin = circle(564,1846,24,26,23)
    planar(top,pin,2,'black_plastic')
    planar(top,inset(pin,3),5,'chrome')
    p = top([564,1846])
    m.tube([p,p+[0,17,0]],5,'steel',mirror=True)
    ring = circle(564,1846,13,17,21)
    m.tube(top(ring,12),2.1,'chrome',mirror=True,closed=True)
    # A dark, slightly lifted leading edge at speed.
    a = np.linspace(0,601,50)
    m.tube(top(np.c_[a,2071-57*(a/605)**2],1),3.7,'rubber',mirror=True)


def twin_rings(b):
    rear,m = b.end(-1),b.m
    # One dark smoked panel between the bumper step and upper bootlid.
    garnish = loop([(-915,616),(-883,777),(-795,848),(-518,856),
                    (-110,855),(110,855),(518,856),(795,848),(883,777),
                    (915,616)],47)
    bezel(rear,garnish,51,False,7)
    bead(rear,garnish,[(8,-23),(11,-6),(15,-4),(18,-14)],'black_gloss',False)
    planar(rear,inset(garnish,13),-37,'black_gloss',False,pitch=17)
    # Four similar diameter bowls on a dark panel. Deep red faceted
    # outer reflectors surround the independent central stop lights.
    for x,w in [(421,112),(705,127)]:
        y = 735
        p = circle(x,y,w,106,52)
        bead(rear,p,[(0,-41),(0,-8),(4,-2),(10,-2),(14,-8),(15,-31)],'lamp_black')
        rim = circle(x,y,w-17,91,51)
        bead(rear,rim,[(0,-26),(2,-9),(6,-13),(12,-23)],'red')
        bead(rear,rim,[(7,-14),(13,-7),(33,-6),(39,-17)],'emit_tail')
        core = circle(x,y,(w-17)*.535,49,42)
        planar(rear,core,-11,'emit_brake',pitch=14)
        # Three concentric ridges and a circular dome break up the
        # highlight from the garage lamps, even when the bulbs are dark.
        for k in (20,38,55):
            bead(rear,p,[(k,-2),(k+1,2),(k+3,1)],'lens_red')
        planar(rear,inset(p,12),lambda a:
               6-7*np.sum(((a-[x,y])/[w-12,94])**2,axis=1),'lens_red',pitch=13)
    mark(rear,'brand',0,684,467,45,-19,'steel')
    mark(rear,'model',194,808,135,40,-16,'chrome')
    mark(rear,'crest',0,898,69,55,5)
    rev = rect(563,732,43,76,13)
    planar(rear,rev,-11,'alu')
    slats(rear,546,579,np.arange(706,767,12),-8,2,'chrome')
    planar(rear,rev,-7,'lens')
    centre = loop([(-299,279),(-290,484),(-246,502),(246,502),
                   (290,484),(299,279)],34)
    bezel(rear,centre,104,False,16,inside='black_plastic')
    plate = Plane(b.m,[0,372,-2216],[1,0,0],[0,1,.04])
    register(plate,0,0,385,137)
    slats(rear,-151,151,[487],-26,9,'black_gloss',False)
    # Rolled edge and short vertical rebates on the corners of the apron.
    seam(rear,[(0,591),(716,584),(1017,589),(1172,564),(1424,536)],bend=36)
    seam(rear,[(923,649),(962,594),(1007,561),(1042,435),(1058,287)],bend=27)
    band = loop([(354,341),(387,382),(739,383),(844,362),(825,342)],13)
    bezel(rear,band,30,radius=5,inside='black_plastic')
    slats(rear,393,786,[353,365],-16,3,'black_gloss')
    rev = rect(456,362,113,28,8)
    planar(rear,rev,-8,'alu',shade=149)
    planar(rear,rev,-4,'lens')
    slats(rear,0,314,[761],-24,3.1,'black_plastic')
    top = b.above(-1,1161)
    seam(top,[(0,-1694),(481,-1642),(568,-1622),(704,-1789),(723,-2038)],bend=41)
    joint(b,[(top,723,-2038),(rear,743,901),(rear,749,855)])
    tip(b.m.car,595,224,-2295,59)
    m.oval([595,219,-2061],[85,74,151],'pipe',power=.53,shade=117)


def tailplane(b):
    # Swept bridges, short vertical outer end fences and a thin trailing lip.
    profile = loop([(-1833,951),(-1973,1090),(-2020,1117),(-2272,1127),
                    (-2255,1063),(-2110,962)],28)
    upright(b.m,profile,[(647,.83,2,0),(652,.97,0,0),(662,1,1,0),
                         (691,.98,0,0),(698,.86,0,0)],'paint')
    plate = loop([(-1858,964),(-1988,1108),(-2040,1126),(-2267,1136),
                  (-2243,1063),(-2111,966)],21)
    upright(b.m,plate,[(694,.92,0,0),(702,1,0,0),(708,.98,0,0)],'paint')
    wing_section(b.m,674,loop([(-106,6),(-104,16),(-56,15),(60,7),(114,-8),
                                (110,-17),(78,-19),(-67,-10)],7),
                 lambda t:1109-11*t*t,lambda t:-2150+12*t*t,mat='paint')
    m = b.m
    foot = rect(674,-1977,79,264,25)
    top = b.above(-1,1283)
    bead(top,foot,[(0,-7),(0,4),(5,7),(12,9)],'rubber')
    m.tube(xyz(np.linspace(45,235,23),1118,-2256),5.5,'emit_brake',mirror=True)
    m.tube(xyz(np.linspace(42,238,23),1119,-2260),6,'lens_red',mirror=True)


def aero(b):
    m = b.m
    # Deep, kick-up carbon bumper shoe with a thin colour key.
    valance(b,0,8.32,[(-87,15),(-82,-51),(11,-51),(20,-44),(24,-34),
                       (8,6),(-6,15),(-87,15)],taper=38,shade=[83,112,187,228,254,243,167,83])
    valance(b,0,8.32,[(1,-2),(13,-4),(15,3),(11,9),(-2,13)],'black_gloss',taper=11)
    m.box([864,183,1731],[164,103,10],'black_plastic',shade=64,mirror=True)
    z = np.linspace(-990,990,71)
    w = 888+60*(abs(z)/992)**3.8
    m.grid(np.stack([xyz(w+d,h,z) for d,h in [(-88,207),(-25,205),(5,178),
                  (11,165),(8,145),(-74,143),(-88,207)]],1),mirror=True,cap=True)
    m.grid(np.stack([xyz(w+d,h,z) for d,h in [(-107,153),(-97,128),(5,128),
                    (12,134),(12,143),(2,149),(-107,153)]],1),'carbon',mirror=True,cap=True,
           shade=[73,72,187,245,230,167,75])
    for end,width in [(993,959),(-994,968)]:
        m.box([width-88,180,end],[176,122,12],'rubber',shade=64,mirror=True)
    # Continuous dark return under the painted rear. There is only
    # one recess for a tailpipe. The valance sits above a shallow tray.
    u = np.linspace(0,1346,106)
    edge = b.end(-1)(np.c_[u,u*0+275])
    normal = unit(np.gradient(edge[:,[0,2]],axis=0))[:,[1,0]]*[1,-1]
    normal[0] = [0,-1]
    for sign in (-1,1):
        port = bell((edge[:,0]-596)/95) if sign>0 else 0
        section = []
        for d,h in [(-66,305),(-19,283),(5,274),(8,261),
                    (7,242),(-3,218),(-19,197),(-56,186)]:
            x,z = (edge[:,[0,2]]+normal*d).T
            section.append(xyz(x*sign,h+104*port*fade(342,182,h),
                               z+61*port*fade(224,306,h)))
        m.grid(np.stack(section,1),'black_plastic',flip=sign<0,shade=[63,84,135,168,128,121,84,47])
    x = np.linspace(-756,756,58)
    m.grid(np.stack([xyz(x,h,z+x*x*.00018) for h,z in [(141,-1326),(137,-1774),
                (157,-1973),(191,-2108),(224,-2077),(198,-1602)]],1),
           'carbon',shade=[50,62,81,114,94,47])
    for x in (198,388):
        p = np.linspace(-2159,-1690,30)
        y = 139+.18*(-p-1690)
        m.grid(np.stack([xyz(x+d,y+h,p) for d,h in [(-4,101),(-4,0),(4,0),(4,101)]],1),
               'carbon',mirror=True,shade=100)
    floorpan(m.car,577,2066,-1627)


def build(car):
    b = Patch(car.mesh,cage(),press,34)
    for z in [1360,-1360]:
        wheel_opening(b.side(),arch(z,339,360,354,2.1,8))
    windows(b)
    handles(b)
    intake(b)
    twin_rings(b)
    tailplane(b)
    aero(b)
    b.draw(zones)
    measure(car,b,1134)
