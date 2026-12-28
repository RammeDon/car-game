"""79 · Benton Pike. Short notchback, 5.0 litre street coupe.

Fox-body LX study. Low closed nose with a narrow grille, three-section
flush headlamps, pronounced bodyside rub rails and a black sail appliqué.
The boot lid turns down just aft of its little pedestal spoiler.
"""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from mesh import xyz, fade, steps, unit, loop, circle, rect, rounded, bell
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges, lattice, wing_section, upright


PLAN = [
    (2271,0),(2264,205),(2252,383),(2236,556),(2214,708),(2177,794),
    (2110,847),(2023,872),(1842,887),(1649,892),(1468,893),(1305,893),
    (1088,889),(881,886),(611,882),(344,880),(110,877),(-144,877),
    (-384,878),(-639,881),(-903,885),(-1138,888),(-1305,890),(-1516,884),
    (-1688,879),(-1911,872),(-2090,855),(-2191,817),(-2234,753),
    (-2259,632),(-2269,471),(-2277,304),(-2281,154),(-2282,0)]
BEAM = [(160,111),(169,22),(201,12),(231,55),(338,6),(399,0),
        (475,0),(486,27),(495,99),(559,119),(644,157),(681,177),
        (707,213),(715,269)]
WHEEL = [(181,84),(189,35),(218,28),(305,14),(368,4),(398,-5),
         (463,-2),(471,7),(503,7),(644,13),(706,25),(751,42),(763,59),(774,78)]
DOOR = [(190,78),(194,44),(216,30),(296,17),(378,11),(411,-3),
        (475,-6),(489,5),(595,3),(720,0),(749,3),(765,15),(846,56),(867,78)]
ARCH = [(198,86),(211,40),(258,20),(324,4),(364,1),(397,-4),
        (472,-5),(481,0),(503,0),(711,4),(789,11),(814,21),(878,45),(902,67)]
TAIL = [(225,131),(248,56),(271,29),(331,7),(362,0),(414,-6),
        (473,-3),(494,13),(501,83),(544,98),(727,96),(786,124),(821,164),(847,224)]


def cage():
    lo = sweep(PLAN,[(0,BEAM),(4,BEAM),(8,WHEEL),(11,WHEEL),
                     (14,DOOR),(18,DOOR),(21,ARCH),(25,ARCH),(28,TAIL),(33,TAIL)])
    u = np.arange(34)
    e = lo[:,-1]
    # The long pointed hood meets two crisp brows. The ledge behind the
    # rear glass remains straight for 360 mm, then turns down quite quickly.
    e[5:28,0] = [703,749,778,805,818,823,825,819,813,809,806,806,
                  806,805,808,813,819,823,821,818,807,793,751]
    e[5:28,1] = [723,738,759,786,813,822,829,843,852,856,862,867,
                  873,879,882,886,890,895,896,895,886,868,849]
    for j,d,h in [(1,21,13),(2,43,52)]:
        lo[5:28,-1-j,0] = np.minimum(e[5:28,0]+d,np.array(PLAN)[5:28,1]-4)
        lo[5:28,-1-j,1] = e[5:28,1]-h
    def line(table):
        return PchipInterpolator([q[0] for q in table],rail([q[1:] for q in table]))(u)
    ledge = line([(0,879,0,912),(3,832,453,901),(5,748,704,886),
                  (7,593,763,879),(12,208,776,883),(17,-354,777,894),
                  (21,-898,775,904),(24,-1269,757,911),(26,-1514,698,915),
                  (28,-1583,590,916),(31,-1602,259,919),(33,-1604,0,921)])
    ledge[:,2] += 91*fade(20,27,u)
    head = line([(0,138,0,1316),(3,97,414,1309),(5,29,568,1295),
                 (7,-56,604,1290),(12,-269,610,1298),(18,-617,611,1299),
                 (21,-822,605,1297),(24,-988,588,1287),(26,-1056,543,1284),
                 (28,-1095,437,1292),(31,-1110,184,1297),(33,-1112,0,1298)])
    shoulders = []
    for t in (.15,.58,.91):
        p = e+t*(ledge-e)
        z = p[:,2]
        w = fade(516,1045,z)
        p[:,1] += w*(np.interp(z,[490,841,1379,1632,1857,2025,2197],
                  [885,913,871,839,795,731,668])-p[:,1])
        p[:,0] -= 18*fade(793,1243,z)*fade(468,710,p[:,0])*t
        shoulders.append(p)
    for t in (0,.055,.34,.82,.962,1):
        p = ledge+(head-ledge)*t
        p += xyz(12*np.sin(t*np.pi)*fade(1,6,u)*fade(32,25,u),
                 6*np.sin(t*np.pi),0)
        shoulders.append(p)
    mid = np.interp(u,[0,3,7,18,24,30,33],[58,-14,-136,-568,-886,-993,-1045])
    for t in (.963,.83,.44,0):
        z = head[:,2]*t+mid*(1-t)
        y = 1342-.000059*(z+430)**2
        shoulders.append(xyz(head[:,0]*t,head[:,1]*t**3+y*(1-t**3),z))
    return np.concatenate([lo,np.stack(shoulders,1)],1)


def press(p,u,v):
    x,y,z = p.T
    out = fade(583,824,x)
    # A small rolled lip on the arch with a flat face. Finished in paint.
    for axle,edge in ((1305,910),(-1305,921)):
        d = np.hypot(z-axle,np.maximum(0,y-323))-346
        x += out*(edge-x-15*fade(10,58,d)-18*fade(35,119,d))*fade(143,5,d)
    x -= out*6*bell((y-581)/108)
    x -= out*11*fade(730,764,y)*fade(906,830,y)*fade(1534,877,abs(z))
    z -= 29*fade(363,213,y)*fade(1700,1990,z)
    y += 11*fade(895,1269,z)*fade(2111,1837,z)*fade(633,783,y)*fade(451,347,x)
    # A pressed crease running back along either side of the bonnet.
    y += 6*bell((x-514+.12*(z-1473))/44)*fade(912,1120,z)*fade(1921,1575,z)*fade(682,812,y)
    return p


def zones(p,uv):
    u,v = uv.T
    tag = np.where((v>=12.5)&(p[:,1]>660),2,np.where((u>6)&(u<26),1,0))
    return tag,{0:{},1:dict(uv=graphics),2:dict(uv=deck_uv)}


def graphics(p,sign):
    # Put the crest on the front guard and keep PIKE within the door.
    a = p.copy()
    a[:,2] -= 108*fade(554,743,p[:,2])*fade(489,552,p[:,1])
    a[:,2] -= 54*fade(27,-149,p[:,2])*fade(-905,-605,p[:,2])
    return panel_uv(a,sign)


def windows(b):
    s = b.view('glass',lambda p,uv:p[:,[2,1]],
               (b.sample[:,0]>524)&(b.grid[:,1]>16.35))
    q = loop([(634,903),(-495,918),(-537,1284),(-101,1280),
              (17,1252),(369,1052)],[18,10,19,42,38,26])
    window(s,q,rubber=17)
    # Large black ceramic area at the back of the quarter pane.
    quarter = loop([(-534,919),(-1158,939),(-965,1269),(-599,1284)],13)
    window(s,quarter,rubber=28)
    back = loop([(-1138,942),(-956,1257),(-781,1263),(-902,937)],13)
    planar(s,back,-2,'black_gloss',shade=84)
    planar(s,loop([(-558,919),(-486,916),(-532,1286),(-606,1285)],8),2,'black_gloss')
    seam(s,[(-513,916),(-563,1287)],2.1,offset=4)
    rail = rounded([(683,890),(179,1181),(34,1265),(-82,1309),
                    (-985,1301),(-1186,929)],43)
    b.m.tube(s(rail,4),5,'black_plastic',mirror=True)
    front = screen(b,1,872,.5)
    wind = loop([(-724,965),(-653,922),(0,920),(653,922),(724,965),
                 (600,1541),(535,1631),(371,1653),(0,1661),
                 (-371,1653),(-535,1631),(-600,1541)],52)
    window(front,wind,front=True,mirror=False,rubber=20,drop=4)
    wipers(front,[(-639,985),(-55,974)],565)
    rear = screen(b,-1,-1496,.5)
    glass = loop([(-645,982),(-599,937),(0,939),(599,937),(645,982),
                  (562,1380),(508,1439),(0,1473),(-508,1439),(-562,1380)],44)
    window(rear,glass,mirror=False,rubber=26)
    defrost(rear,np.arange(1012,1405,42),lambda y:579-.183*(y-1014))
    fit(b.m.car,b,front,(919,1662,(711,967)),(-1435,907),eye_drop=231,pad_back=0)
    cockpit_badges(b.m.car,wheel=('alu',39,44))
    triangle = loop([(662,890),(441,901),(461,980)],15)
    planar(s,triangle,4,'black_gloss')
    planar(s,triangle,-14,'lining',inside=True)
    outline = loop([(-109,-44),(-110,38),(-55,54),(68,53),(99,32),(103,-44)],18,12)
    cast_mirror(s,[528,933],[930,932,507],outline,
                [(.02,105),(.66,75),(.98,31),(.99,-21),(.94,-40)],'black_plastic',yaw=.25)


def panels(b):
    s,m = b.side(),b.m
    # Lower door corners follow the rocker, below the badge stripe.
    seam(s,[(669,885),(711,824),(732,716),(737,421),(677,246),
            (-465,243),(-505,315),(-515,918)],bend=29)
    q = rect(-353,801,164,50,12)
    bezel(s,q,25,radius=6,material='black_plastic')
    tab = rect(-352,811,144,20,7)
    bead(s,tab,[(0,-9),(2,6),(4,9)],'black_gloss')
    planar(s,inset(tab,4),9,'black_plastic')
    m.oval(s([-476,797],3),[7,10,10],'chrome',mirror=True,sides=13)
    fuel = rect(-1820,644,143,147,21)
    b.gap(s.locate(fuel),2.1,1.5,False,True)
    # Running rail in matching paint extends across the front and back caps.
    for start,end in ((-972,-520),(-510,740),(748,967)):
        z = np.linspace(start,end,round((end-start)/14))
        path = np.stack([s(np.c_[z,491-.015*z+y],d) for y,d in
                         [(-16,-1),(-11,9),(-5,12),(11,12),(17,4),(18,-1)]],1)
        m.grid(path,mirror=True,cap=True,flip=True)
        m.tube(path[:,3],1.7,'black_plastic',mirror=True)
    front = b.above(1,597)
    seam(front,[(0,2023),(524,1998),(621,1975),(698,1389),
                (731,757),(556,837),(0,938)],bend=39)
    rear = b.above(-1,1388)
    seam(rear,[(0,-1569),(567,-1545),(648,-1541),(681,-1941),(673,-2044)],bend=30)
    joint(b,[(rear,673,-2044),(b.end(-1),714,792),(b.end(-1),733,713)])


def lamps(b):
    f,m = b.end(1),b.m
    # Wraparound three-piece headlamp. A fluted inboard parking lamp,
    # large rectangular main reflector and amber corner share a gasket.
    outline = loop([(254,500),(311,659),(376,690),(700,696),(852,662),
                    (956,567),(935,517),(781,503)],[12,37,41,57,51,43,21,28])
    bezel(f,outline,79,radius=9,material='black_plastic')
    bead(f,outline,[(9,-12),(13,-5),(17,-8),(20,-31)],'steel')
    inner = loop([(285,519),(336,650),(427,661),(410,521)],13)
    main = loop([(425,521),(443,670),(706,675),(694,520)],11)
    corner = loop([(711,522),(723,674),(832,648),(934,568),(916,533)],19)
    optic(f,357,585,49,58,14,.43,'alu')
    optic(f,563,597,121,68,16,.32)
    optic(f,801,592,73,53,16,.58,'gold')
    planar(f,inset(corner,7),-6,'gold',pitch=17,shade=147)
    slats(f,547,613,np.arange(750,860,14),-5,1.2,'gold',vertical=True)
    for cell,mat in [(inner,'lens'),(main,'lens'),(corner,'lens_orange')]:
        bead(f,cell,[(0,-11),(2,-6),(5,-9)],'chrome')
        planar(f,inset(cell,3),-4,mat,pitch=11)
    slats(f,333,412,np.arange(537,644,10),-6,1.5,'chrome')
    slats(f,540,650,np.arange(470,686,11),-5,1.4,'lens',vertical=True)
    lights(m.car,f,564,598)
    # Narrow body-colour grille with a single horizontal blade.
    slot = loop([(-211,505),(211,505),(248,611),(-248,611)],17)
    bezel(f,slot,65,False,13)
    u = np.linspace(-224,224,43)
    p = f(np.c_[u,u*0+555],-8)
    m.grid(np.stack([p+[0,h,w] for h,w in
                     [(-11,-31),(-11,1),(-7,6),(7,6),(11,1),(11,-31)]],1))
    badge = circle(0,556,69,34,40)
    bead(f,badge,[(0,-12),(0,9),(3,12),(7,11),(8,2)],'chrome',False)
    planar(f,inset(badge,6),10,'black_gloss',False)
    mark(f,'crest',0,556,68,40,17)
    # Low intake. The plate sits between two raised bumper strips.
    mouth = loop([(-696,198),(-645,284),(645,284),(696,198)],29)
    bezel(f,mouth,75,False,12,material='black_plastic')
    lattice(f,inset(mouth,13),-39,20,2.1,False,mat='black_gloss')
    m.box([0,237,2108],[1301,119,71],'black_plastic',shade=44)
    for end,start,stop in [(f,210,1330),(b.end(-1),0,1363)]:
        u = np.linspace(start,stop,97)
        level = 421+26*fade(724,1297,u)
        w = fade(stop,stop-83,u)
        if start:
            w *= fade(start,start+52,u)
        p = np.stack([end(np.c_[u,level+h*w],d*w-1) for h,d in
                      [(-36,-1),(-30,9),(-21,15),(21,15),(32,6),(36,-2)]],1)
        m.grid(p,mirror=True,flip=end.reverse<0)
        m.tube(p[:,3],1.8*w+.1,'black_plastic',mirror=True)
    seam(f,[(0,486),(721,489),(1219,491),(1373,492)],bend=31)
    mark(f,'brand',0,432,251,29,6,'black_gloss')
    holder = Plane(m,[0,302,2282],[1,0,0],[0,1,-.068])
    holder.reverse = 1
    m.box([0,317,2256],[379,149,52],'black_gloss')
    register(holder,0,0,344,119,4)


def rear(b):
    rear,m = b.end(-1),b.m
    # Ribbed LX lamps wrap over the squared rear corner. Long reversing
    # strip in smoke, two red bars and a separate outside reflex panel.
    panel = loop([(-1045,527),(-1023,716),(-759,732),(759,732),
                  (1023,716),(1045,527)],16)
    bezel(rear,panel,70,False,9,material='black_gloss')
    bead(rear,panel,[(9,-12),(13,-5),(17,-9),(21,-24)],'black_gloss',False)
    for y,h in [(565,39),(688,37)]:
        q = rect(613,y,712,h,7)
        planar(rear,inset(q,9),-12,'emit_brake',pitch=14)
        bead(rear,q,[(0,-17),(2,-12),(6,-11),(8,-16)],'emit_tail')
        planar(rear,inset(q,1),-4,'lens_red')
    q = rect(495,628,491,72,8)
    for x in [309,432,555,678]:
        optic(rear,x,629,57,31,12,.36,'steel')
    slats(rear,264,736,np.arange(599,663,10),-7,1.9,'alu')
    planar(rear,q,-2,'lens')
    q = rect(882,629,246,79,11)
    optic(rear,874,628,109,33,12,.31,'red')
    planar(rear,q,-5,'lens_red',pitch=13)
    holder = Plane(m,[0,623,-2164],[1,0,0],[0,1,-.034])
    register(holder,0,0,396,136)
    mark(rear,'brand',503,788,206,34,8)
    mark(rear,'model',-524,789,152,36,8)
    seam(rear,[(0,507),(737,506),(981,513),(1391,492)],bend=17)
    m.oval(rear([0,781],2),[13,14,7],'chrome',sides=14)
    for x in (-675,675):
        tip(m.car,x,242,-2256,43,ratio=1.03)


def spoiler(b):
    top = b.above(-1,1562)
    m = b.m
    # Small cast pylons on wide, tapering feet. All seats follow the slope
    # of the trunk lid, with the horizontal plane level above both.
    base = rect(556,-1917,73,186,26)
    a = top(np.vstack([base,base[0]]),-4)
    def row(t):
        k = (.93-.51*np.sin(t*np.pi)**.72)
        v = (a-[556,0,-1917])*[k,0,k]
        return xyz(556-21*t,a[:,1]*(1-t)+984*t,-1917-74*t)+v
    m.grid(np.stack([row(t) for t in steps(19)],1),mirror=True,cap=True)
    bead(top,base,[(0,-7),(0,3),(5,5),(11,6)],'rubber')
    wing_section(m,772,loop([(-89,13),(-86,26),(-19,22),(82,5),(94,-12),
                               (84,-21),(-46,-11),(-87,1)],8,10)[::-1],
                 lambda t:989-13*t**4,lambda t:-2016+59*t*t)
    m.tube(xyz(np.linspace(31,181,17),999,-2107),6,'emit_brake',mirror=True)
    m.tube(xyz(np.linspace(28,182,17),999,-2110),7,'lens_red',mirror=True)


def skirt(b):
    m = b.m
    valance(b,0,8.91,[(-66,11),(-64,-56),(25,-55),(40,-46),(40,-40),
                       (21,-26),(0,0),(-66,11)],taper=33,
             shade=[54,95,142,201,245,219,129,53])
    z = np.linspace(-946,948,79)
    w = 862+41*fade(687,954,abs(z))
    m.grid(np.stack([xyz(w+h,y,z) for h,y in [(-83,261),(-30,251),
           (5,212),(11,169),(-72,155)]],1),mirror=True,cap=True)
    m.grid(np.stack([xyz(w+h,y,z) for h,y in [(-77,178),(-70,143),
           (9,143),(17,152),(14,162),(0,170),(-77,178)]],1),
           'carbon',mirror=True,cap=True,shade=[48,93,145,219,239,130,62])
    for end in (-1,1):
        m.box([859,196,end*949],[102,103,10],'rubber',shade=59,mirror=True)
    x = np.linspace(-654,654,45)
    m.grid(np.stack([xyz(x,h,z+x*x*.00023) for h,z in
                     [(143,-1340),(146,-1741),(208,-1951),(264,-2200),(305,-2178)]],1),
           'carbon',shade=82)
    floorpan(m.car,623,2023,-1647)


def build(car):
    b = Patch(car.mesh,cage(),press,34)
    for z in [1305,-1305]:
        wheel_opening(b.side(),arch(z,323,344,346,2.1,14))
    windows(b)
    panels(b)
    lamps(b)
    rear(b)
    spoiler(b)
    skirt(b)
    b.draw(zones)
    measure(car,b,1013)
