"""87 · Mizuchi Arashi, the wide-track 1999 six.

R34 proportions. The bonnet has a shallow raised centre between two
straight ribs. A ridge starts inside the door skin, then runs the full
length of the rear fender. Short, almost upright quarter glass and two
different diameters of tail lamp distinguish it from the earlier Kiba.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from mesh import xyz, unit, steps, fade, loop, rect, rounded, circle, bell
from splines import Patch, sweep, rail, spline, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, cockpit_badges, mount_switches, lattice, wing_section, upright


PLAN = [
    (2271,0),(2267,222),(2251,426),(2246,517),(2242,577),(2230,735),
    (2202,857),(2176,892),(2096,934),(1948,954),(1736,961),(1534,964),
    (1332,964),(1136,958),(963,928),(792,891),(562,873),(103,872),
    (-271,871),(-511,879),(-627,906),(-837,948),(-1079,969),(-1333,982),
    (-1559,981),(-1821,973),(-1991,966),(-2148,947),(-2246,909),
    (-2298,823),(-2329,713),(-2346,492),(-2352,216),(-2354,0)]
BREATH = [(156,48),(167,12),(203,1),(225,24),(233,19),(258,3),(383,4),
          (494,-4),(525,14),(542,50),(560,64),(697,90),(727,104),(751,165)]
CHEEK = [(158,44),(164,7),(204,5),(228,13),(241,7),(275,-4),(415,6),
         (498,12),(533,28),(545,52),(566,61),(706,96),(747,133),(778,182)]
FRONT = [(176,54),(199,27),(259,13),(297,9),(421,5),(480,6),(526,5),
         (547,0),(562,2),(667,-3),(724,4),(763,28),(803,74),(835,119)]
DOOR = [(193,43),(209,19),(243,5),(284,23),(301,13),(398,7),(451,6),
        (470,10),(495,4),(568,6),(752,7),(841,17),(879,41),(887,66)]
REAR = [(169,45),(206,23),(238,1),(285,6),(318,10),(455,6),(479,5),
        (497,5),(627,1),(753,-3),(801,1),(827,14),(931,91),(960,141)]
STERN = [(194,120),(235,62),(251,45),(295,31),(359,28),(447,1),(564,-1),
         (584,7),(600,24),(672,37),(831,51),(965,70),(1015,94),(1043,154)]


def cage():
    lo = sweep(PLAN,[(0,BREATH),(3,BREATH),(4,CHEEK),(7,CHEEK),(10,FRONT),
                     (13,FRONT),(16,DOOR),(19,DOOR),(22,REAR),(26,REAR),
                     (29,STERN),(33,STERN)])
    k = np.arange(len(PLAN))
    # A full-depth centre aperture in the bumper. The sides tuck back
    # almost 150 mm from the front corners of the headlamp units.
    lo[7,7:] = rail([(2156,886,496),(2134,872,548),(2101,854,554),
                     (2086,844,571),(2047,823,709),(2011,804,758),(1980,766,787)])
    lo[8,7:] = rail([(2081,923,546),(2056,898,553),(2047,891,570),
                     (2006,875,653),(1988,855,732),(1941,832,772),(1901,791,796)])
    lo[9,7:] = rail([(1958,942,550),(1931,935,559),(1929,922,621),
                     (1908,911,705),(1889,897,762),(1854,847,793),(1810,810,808)])
    for i in range(10,17):
        z,x = PLAN[i]
        h = 900-.000045*(z-426)**2
        shoulder = np.interp(z,[562,923,1300,1600,1736],[826,790,797,782,762])
        lo[i,9:,1] = [shoulder-77,shoulder-13,shoulder+9,.69*h+.31*shoulder,h]
        lo[i,9:,0] = [x-7,x-16,x-33,.5*(x+790),803+.008*(z-713)]
    lo[6:10,-1,0] = [768,791,801,809]
    lo[6:10,-2,0] = [798,818,842,868]
    lo[6:10,-3,0] = [822,842,862,894]
    lo[16:21,-1,1] = [896,905,914,922,928]
    lo[16:21,-2,1] = lo[16:21,-1,1]-17
    # Model the marked change of curvature across the rear haunch.
    # This ridge is straight in elevation and pronounced in plan.
    for i in range(19,28):
        z,x = PLAN[i]
        top = 926+(-z-520)*.044
        y = 787+(-z-537)*.015
        w = np.interp(z,[-2148,-1821,-1234,-691,-511],[798,837,834,822,805])
        lo[i,8:,1] = [663,y-43,y-6,y+14,top-29,top]
        lo[i,8:,0] = [x-4,x+2,x+4,x-2,w+(x-w)*.58,w]
    lo[26,-1,2] += 13
    lo[27,8:] = rail([(-2139,938,655),(-2137,935,773),(-2125,928,812),
                      (-2122,916,857),(-2116,877,975),(-2102,793,1011)])
    lo[28,8:] = rail([(-2218,893,607),(-2211,889,685),(-2203,882,824),
                      (-2194,869,937),(-2173,841,994),(-2160,768,1021)])
    lo[29,11:,0] = [790,773,729]
    lo[29,11:,2] = [-2230,-2214,-2182]
    # Tie the two skins across the sill of the glass, keeping the rear
    # screen separate from the horizontal boot lid.
    def line(table):
        return PchipInterpolator([a[0] for a in table],rail([a[1:] for a in table]))(k)
    waist = line([(0,889,0,932),(2,868,363,924),(4,818,603,911),
                  (6,732,731,901),(9,624,761,904),(13,257,773,912),
                  (17,-367,776,924),(20,-768,773,936),(23,-1048,753,956),
                  (25,-1219,725,965),(27,-1418,691,978),(30,-1662,534,992),
                  (32,-1720,216,999),(33,-1729,0,1000)])
    header = line([(0,182,0,1292),(2,144,394,1286),(5,47,579,1271),
                   (8,-77,618,1274),(12,-238,624,1276),(17,-565,628,1275),
                   (21,-769,620,1262),(24,-875,594,1242),(26,-921,553,1240),
                   (29,-980,440,1247),(32,-1032,175,1260),(33,-1034,0,1264)])
    roof = []
    for t in (.096,.29,.585,.818,.949):
        q = lo[:,-1]*(1-t)+waist*t
        z = q[:,2]
        q[:,1] += 22*np.sin(t*np.pi)*fade(721,1184,z)
        q[:,1] += (1011-.036*(z+2011)-q[:,1])*fade(-1254,-1741,z)*fade(824,677,q[:,0])
        roof.append(q)
    for t in (0,.064,.276,.653,.898,.974,1):
        q = (1-t)*waist+t*header
        q[:,1] += 10*np.sin(np.pi*t)
        q[:,0] += 19*fade(3,8,k)*fade(32,26,k)*np.sin(np.pi*t)
        q[:,2] += (9*fade(8,3,k)-15*fade(25,31,k))*np.sin(t*np.pi)
        roof.append(q)
    axis = np.interp(k,[0,3,10,14,20,24,28,33],[85,32,-185,-348,-619,-738,-825,-930])
    for t in (.981,.925,.76,.495,.212,0):
        z = header[:,2]*t+(1-t)*axis
        top = 1337-.000086*(z+395)**2
        roof.append(xyz(header[:,0]*t,header[:,1]*t**5+top*(1-t**5),z))
    return np.concatenate([lo,np.stack(roof,1)],1)


def press(p,u,v):
    x,y,z = p.T
    # Hood cross section. The sharp upper corners of the grille meet
    # a pair of swages running back towards the windshield pillars.
    t = fade(10.2,13.4,v)*fade(684,1037,z)*fade(919,776,x)
    h = 936-.053*(z-852)-.000071*(z-852)**2-.000042*x*x
    ridge = 458+(2056-z)*.156
    bonnet = 17*bell((x-ridge)/56)-11*fade(ridge-52,ridge-128,x)
    y += t*(h+bonnet*fade(2145,1732,z)-y)
    x += 16*fade(780,922,x)*fade(711,845,y)*fade(955,870,y)*fade(-533,-1135,z)*fade(-2194,-1872,z)
    for axle,edge in ((1332.5,957),(-1332.5,984)):
        d = np.hypot(z-axle,np.maximum(0,y-343))-371
        x += (edge-x)*fade(125,29,d)*fade(773,697,y)*fade(777,896,x)
    # A fine crease runs out of the side indicator, below the beltline.
    x += 6*bell((y-573+.03*z)/24)*fade(772,850,x)*fade(-1750,-983,z)
    x -= 16*fade(394,207,y)*fade(716,835,x)
    return p


def zones(p,uv):
    u,v = uv.T
    i = np.where((v>12)&(p[:,1]>721),2,np.where((u>8)&(u<28),1,0))
    return i,{0:{},1:dict(uv=panel_uv),2:dict(uv=deck_uv)}


def windows(b):
    s = b.view('upper',lambda p,uv:p[:,[2,1]],
               (b.sample[:,0]>524)&(b.grid[:,1]>18.76))
    # A long door with an almost vertical trailing shut. The upper glass
    # follows the broad curve of the header and meets the gloss B pillar.
    front = loop([(692,921),(-586,947),(-516,1255),(-219,1258),
                  (-60,1242),(86,1199),(586,979)],[17,9,13,39,66,46,26])
    quarter = loop([(-644,947),(-1104,977),(-1098,1032),
                    (-850,1213),(-741,1248),(-567,1254)],[12,37,44,55,50,12])
    window(s,front,rubber=17)
    window(s,quarter,rubber=19)
    pillar = loop([(-567,943),(-648,943),(-572,1259),(-497,1259)],7)
    bead(s,pillar,[(0,-9),(1,4),(5,7)],'black_gloss')
    planar(s,inset(pillar,4),7,'carbon')
    b.m.tube(s(np.c_[np.linspace(-606,-530,20),np.linspace(947,1254,20)],9),
             2.4,'rubber',mirror=True)
    seam(s,[(719,909),(56,1226),(-137,1271),(-753,1265),(-1173,997)],
         r=2.2,bend=[9,117,78,56,4])
    # Mirror foot closes against the forward seal. A painted arm
    # continues into a wraparound mirror with a separate dark gutter.
    foot = loop([(718,908),(463,917),(488,1003),(525,1033)],11)
    planar(s,foot,4,'black_plastic')
    bead(s,foot,[(0,4),(0,-24)],'rubber')
    planar(s,foot,-24,'lining',inside=True)
    angle = steps(46)[:-1]*np.pi*2
    circle_xy = np.c_[np.cos(angle),np.sin(angle)]
    frame = np.sign(circle_xy)*np.abs(circle_xy)**.67*[111,61]
    frame[:,1] += 4+.061*frame[:,0]
    cast_mirror(s,[563,953],[942,970,518],frame,
                [(.36,83),(.58,78),(.76,67),(.91,46),(.982,20),
                 (1,0),(.991,-15),(.945,-35)],arm='paint',yaw=.22)
    wind = screen(b,1,890,.51)
    glass = loop([(-715,990),(-659,954),(0,948),(659,954),(715,990),
                  (616,1559),(546,1627),(0,1647),(-546,1627),(-616,1559)],51)
    window(wind,glass,front=True,mirror=False,rubber=19,drop=6)
    wipers(wind,[(-629,1002),(-54,1012)],562)
    rear = screen(b,-1,-1729,.6)
    light = loop([(-629,1095),(-574,1031),(0,1020),(574,1031),(629,1095),
                  (535,1586),(477,1642),(0,1665),(-477,1642),(-535,1586)],46)
    window(rear,light,mirror=False,rubber=22,drop=6)
    defrost(rear,np.arange(1080,1614,43),lambda h:589-.155*(h-1080))
    m = b.m
    # Rear wiper in the narrow gap between the wing feet and the glass.
    m.tube(rear(rounded([(-211,990),(-113,1092),(112,1116)],13),14),9,'black_plastic')
    m.tube(rear(rounded([(-94,1073),(387,1151)],9),10),7,'black_gloss')
    m.oval(rear([-212,987],12),[18,12,16],'rubber',sides=15)
    fit(m.car,b,wind,(948,1647,(693,993)),(-1594,968),eye_drop=224,pad_back=0,seat_z=-316)
    pivot = m.car.s['steering']['at']
    pivot[2] = round(pivot[2]-.013,5)
    cockpit_badges(m.car,wheel=('white',-36,41))
    mount_switches(m.car)


def flanks(b):
    s,m = b.side(),b.m
    # The trailing corner is round at the sill, straight through the
    # beltline. Match the top and the B pillar to the window cutouts.
    seam(s,[(719,909),(751,803),(763,637),(753,351),
            (690,301),(-468,297),(-581,431),(-629,773),(-605,944)],
         bend=[14,61,73,53,41,86,56,47,19])
    # Flush elliptical pull and a separate key bore.
    pocket = loop([(-541,828),(-468,843),(-315,840),(-289,820),
                   (-326,771),(-479,772)],33)
    bezel(s,pocket,27,radius=6)
    tab = loop([(-526,817),(-495,831),(-317,828),(-304,799),(-505,796)],11)
    bead(s,tab,[(0,-15),(1,5),(6,11)],'paint')
    planar(s,inset(tab,4),11,'paint')
    m.oval(s([-476,812],12),[5,10,10],'steel',mirror=True,sides=13)
    # A level pressed crease which rolls out just before the front wheel.
    edge = rect(855,717,86,48,13)
    planar(s,edge,2,'black_plastic')
    planar(s,inset(edge,4),6,'chrome')
    planar(s,inset(edge,6),10,'lens')
    scale = rect(853,458,52,61,12)
    planar(s,scale,3,'black_gloss')
    planar(s,inset(scale,5),6,'red')
    # A rounded rectangular filler halfway down the high rear fender.
    seam(s,[(-1621,824),(-1627,937),(-1822,945),(-1811,800),(-1620,785)],
         2.2,24,closed=True,mirror=False)
    for axle,w,power in [(1332.5,367,2.1),(-1332.5,374,2.16)]:
        path = arch(axle,344,w,350,power,9)
        wheel_opening(s,path,15)
        path = path[path[:,1]>205]
        out = unit(np.gradient(path,axis=0))[:,[1,0]]*[1,-1]
        m.grid(np.stack([s(path+out*i,d) for i,d in
                         [(0,-9),(0,4),(4,7),(15,5),(27,-2)]],1),
               mirror=True,cap=True)
        m.tube(s(path+out*.6,2),1.6,'black_plastic',mirror=True)
    # The upper step rises towards both arch mouldings. Its inner
    # edge follows the paint instead of standing proud of the door.
    z = np.linspace(-923,908,94)
    raised = fade(559,841,np.abs(z))
    h = 271+raised*51
    x = s(np.c_[z,h])[:,0]
    taper = 17*fade(798,909,np.abs(z))
    m.grid(np.stack([xyz(x+d-taper,h+y,z) for d,y in
                     [(-18,-5),(0,1),(9,-5),(14,-16),(23,-58),(12,-79),(-19,-87)]],1),
           mirror=True,cap=True)


def bonnet(b):
    top,m = b.above(1,694),b.m
    seam(top,[(0,2120),(434,2109),(571,1988),(687,915),(541,950),(0,994)],bend=17)
    # Form a deep offset cooling scoop, with a lowered floor that
    # rises back to the bonnet at its small end. No graphics on the floor.
    scoop = loop([(118,1121),(289,1152),(319,1219),(203,1422),
                  (147,1456),(91,1424),(132,1324)],20)
    bezel(top,scoop,64,radius=7,mirror=False)
    # The body is a single mirrored stamping. Retain the original skin
    # at the same outline on the other side of this asymmetric cut.
    planar(top,scoop*[-1,1],0,'paint',False,uv=deck_uv,pitch=21)
    floor = inset(scoop,10)
    planar(top,floor,lambda q:-12-42*fade(1366,1151,q[:,1]),'carbon',False,pitch=16)
    for x in (154,195,236,277):
        m.tube([top([x,1161],-53),top([x,1161],-9)],4,'black_plastic')
    for x in [358,562]:
        m.oval(top([x,1016],5),[15,6,9],'black_plastic',sides=16,mirror=True)
    # Narrow black trim along the trailing edge behind the jets.
    seam(top,[(0,969),(478,931),(635,903)],3.3,36)


def lamps(b):
    front = b.end(1)
    # The leading corner of the long housing points down beside the
    # grille. Its other end curves around into a small silver side marker.
    window = loop([(463,567),(493,695),(557,728),(778,749),
                   (919,744),(996,701),(1009,576),(807,569)],
                  [11,34,41,83,53,66,34,41],10)
    bezel(front,window,96,radius=7,material='black_plastic')
    bead(front,window,[(7,-49),(9,-8),(15,-5),(23,-22)],'black_gloss')
    # Individual polished reflector cups, with a wider main beam, a
    # fluted inner projector and an outer clear corner unit.
    for x,y,w,h,exp in [(570,634,72,49,.62),(745,652,94,71,.88)]:
        optic(front,x,y,w,h,18,exp,sides=44)
    optic(front,904,655,68,70,23,.66,'chrome')
    slats(front,608,704,np.arange(866,951,9),-12,1.7,'alu',vertical=True)
    slats(front,609,668,[531,547,569,591,607],-5,1.4,'lens',vertical=True)
    slats(front,550,922,[592,599],-7,1.7,'chrome')
    planar(front,inset(window,13),-1,'lens',pitch=13)
    lights(b.m.car,front,744,657)
    # The small mouth stops above the intercooler. Deep folded black
    # reveals create a separate recess for the crimson nose badge.
    ring = loop([(-411,530),(-435,673),(-389,703),(0,713),
                 (389,703),(435,673),(411,530)],19)
    bezel(front,ring,81,False,12,inside='rubber')
    bead(front,ring,[(11,-16),(15,-19),(21,-24),(24,-53)],'black_gloss',False)
    lattice(front,inset(ring,23),-39,24,2.4,False,mat='black_plastic')
    slats(front,537,698,[75,344],-56,6,'black_plastic',vertical=True)
    badge = loop([(-53,584),(0,554),(54,584),(70,666),(-70,666)],9)
    planar(front,badge,-22,'black_plastic',False)
    bead(front,badge,[(0,-46),(1,-18),(5,-16),(8,-24)],'chrome',False)
    mark(front,'crest',0,620,92,81,-11,'red')
    seam(front,[(1008,553),(1213,551),(1450,546)],r=2.3,bend=41)
    seam(front,[(0,512),(424,518),(475,550),(1008,553)],r=2.5,bend=12)


def nose(b):
    front,m = b.end(1),b.m
    # A bumper bar let around the charge cooler with a shallow notch
    # along the top of the exposed core. Alloy fins sit behind a stone net.
    mouth = loop([(-454,252),(-476,485),(-236,485),(-231,502),
                  (231,502),(236,485),(476,485),(454,252)],15)
    bezel(front,mouth,135,False,14)
    cooler = Plane(m,[0,367,2157],[1,0,0],[0,1,-.027])
    planar(cooler,rect(0,0,914,255,7),-15,'black_plastic',False)
    slats(cooler,-429,429,np.arange(-118,120,14),-1,3.1,'steel',False)
    slats(cooler,-128,128,[414,432,449],-1,8,'alu',vertical=True)
    lattice(front,inset(mouth,21),-39,26,2.2,False,mat='black_gloss')
    # The shallow slots below the main corner ducts turn in plan around
    # the edge of the splitter. Follow the top edge of the air dam.
    u = np.linspace(463,995,55)
    m.grid(np.stack([front(np.c_[u,u*0+235+y],off) for y,off in
                     [(-13,-11),(-11,6),(-4,11),(3,12),(9,3),(15,-8)]],1),mirror=True)
    duct = loop([(517,278),(559,378),(845,380),(956,266),
                 (574,263)],[14,12,27,19,17],11)
    bezel(front,duct,91,radius=13,inside='black_plastic')
    lattice(front,inset(duct,14),-38,24,1.8,mat='black_plastic')
    u = np.linspace(526,891,54)
    m.grid(np.stack([front(np.c_[u,382-.00024*(u-649)**2+y],off) for y,off in
                     [(-11,-9),(-5,12),(3,16),(8,11),(13,-1)]],1),mirror=True)
    slot = loop([(552,166),(572,218),(855,216),(832,170)],10,11)
    bezel(front,slot,47,radius=6,material='black_plastic')
    slats(front,166,218,[706],-3,6,'black_plastic',vertical=True)
    signal = rect(753,464,187,94,22)
    bezel(front,signal,61,radius=11)
    optic(front,757,463,73,35,23,.36,'chrome')
    slats(front,432,496,np.arange(699,817,10),-9,1.8,'lens',vertical=True)
    planar(front,inset(signal,11),-7,'lens')
    # A second turned inlet along the leading face of each arch. The
    # divider and sidewall trace the main fairing as it tapers out.
    gill = loop([(1061,243),(1148,495),(1314,524),(1248,248)],19)
    bezel(front,gill,62,radius=9)
    lattice(front,inset(gill,13),-39,24,1.4,mat='black_gloss')
    u = steps(24)
    edge = np.c_[1142+77*u,246+251*u]
    m.grid(np.stack([front(edge+[x,0],h) for x,h in
                     [(-13,-46),(-11,2),(-6,9),(3,11),(9,8),(13,-49)]],1),
           mirror=True,cap=True)
    seam(front,[(954,242),(1088,232),(1386,216)],r=1.8,bend=42)


def rear(b):
    r,m = b.end(-1),b.m
    # A stamped perimeter around each lamp pair, separate from the
    # centre lid. The outer cell is substantially larger than its mate.
    top = b.above(-1,1386)
    seam(r,[(0,651),(307,651),(334,877),(375,945),(509,969)],r=2.5,bend=29)
    joint(b,[(r,509,969),(r,624,987),(r,720,993),(top,731,-2220)],r=2.5)
    seam(r,[(312,650),(866,628),(956,624)],r=2.2,bend=28)
    seam(r,[(0,603),(867,594),(1233,571),(1539,551)],r=2.3,bend=21)
    # Smoked red lenses cover a reflector, an annular running lamp
    # and a central brake bulb. Facets are centred on the reflector.
    for x,y,rad,stop in [(452,792,91,False),(710,814,129,True)]:
        q = circle(x,y,rad*1.019,rad,56)
        bezel(r,q,68,radius=6,material='black_gloss')
        bead(r,q,[(5,-51),(6,-14),(9,-6),(12,-4),(15,-13)],'black_gloss')
        bead(r,q,[(14,-21),(16,-14),(18,-16),(20,-31),(25,-35)],'red')
        bead(r,q,[(20,-13),(23,-8),(rad*.39,-7),(rad*.456,-13)],'emit_tail')
        # A family of concentric steps breaks the reflected horizon
        # across the inner surface of the lens.
        for scale in (.55,.71,.83):
            t = 2*np.pi*steps(45)
            u = np.c_[x+rad*scale*np.cos(t),y+rad*scale*np.sin(t)]
            m.tube(r(u,-4),1.2,'lens_red',sides=5,mirror=True)
        mid = circle(x,y,rad*.535,rad*.53,43)
        if stop:
            planar(r,mid,-12,'emit_brake')
        else:
            optic(r,x,y,rad*.52,rad*.52,12,1,'gold')
            planar(r,mid,-3,'lens_orange')
        pane = inset(q,10)
        planar(r,pane,lambda a:6-9*np.sum((a-[x,y])**2,axis=1)/rad**2,
               'lens_red',pitch=13)
    # Long deck and the inset name along the rear crosspiece.
    mark(r,'crest',0,808,102,83,6,'alu')
    mark(r,'model',0,625,331,28,5,'steel')
    m.oval(r([-249,821],6),[13,14,9],'chrome',sides=15)
    # Restrict the third lamp to the vertical rear face. Its height also
    # occurs farther forward, on the nearly level top of the boot lid.
    lip = b.view('lamp',lambda p,uv:p[:,[0,1]],(b.sample[:,2]<-2226)&(b.sample[:,1]>906))
    lip.reverse = -1
    pad = rect(0,983,247,34,11)
    bead(lip,pad,[(0,-8),(2,3),(4,5)],'black_plastic',False)
    planar(lip,inset(pad,4),5,'red',False,pitch=11)
    planar(lip,rect(73,983,84,21,6),8,'emit_brake',pitch=8)
    planar(lip,inset(pad,5),11,'lens_red',False,pitch=10)
    # Rear plate recess with an upper ledge, flanked by clear reversers.
    channel = loop([(-416,405),(-415,509),(415,509),(416,405),
                    (226,405),(207,278),(-207,278),(-226,405)],16)
    bezel(r,channel,83,False,10)
    plate = Plane(m,[0,398,-2308],[1,0,0],[0,1,-.085])
    register(plate,0,0,337,163,-4)
    optic(r,237,456,41,38,23,.37,'chrome')
    optic(r,344,456,55,38,23,.35,'chrome')
    planar(r,rect(301,457,209,77,12),-9,'lens')
    # The bumper is cut away over the diffuser. Make the dark insert
    # follow that cut, including the raised shoulders beside the plate.
    cut = rounded([(0,244),(201,244),(257,343),(678,341),
                   (774,288),(815,195)],24,12)
    uv = r.locate(cut)
    uv[-1,1] = 0
    b.punch(np.vstack([uv,uv[-1]-[0,1],uv[0]-[0,6]]))
    p = b.at(uv)
    for h in (6,17,32):
        b.trace(r.locate(cut+[0,h]))
    t = np.linspace(0,1,len(p))
    up = unit(np.gradient(p,axis=0))[:,[1,0,2]]*[-1,1,0]
    lip = p+[0,0,-13]
    shelf = p+[0,0,19]-up*13
    m.grid(np.stack([p+up*16+[0,0,6],p+up*10+[0,0,-7],lip,
                     p-up*6+[0,0,-9],shelf],1),mirror=True)
    under = xyz(shelf[:,0],165+31*fade(.63,1,t),-2281+shelf[:,0]**2*.000185)
    m.grid(np.stack([shelf,shelf+[0,0,20],under,under+[0,37,42]],1),
           'carbon',mirror=True,shade=[124,82,72,54])
    # A large left-hand rolled tailpipe, heat shield and dark diffuser.
    m.oval([578,246,-2123],[112,86,142],'pipe',power=.55,shade=155)
    tip(m.car,574,239,-2364,76,slash=-.11)
    seam(top,[(0,-1746),(553,-1702),(694,-1628),(741,-1944),
              (743,-2172),(731,-2220)],r=2.3,bend=22)


def wing(b):
    top,m = b.above(-1,1557),b.m
    # Short stanchions with bolted fairings and a high, thin carbon
    # blade. The blade ends in the deep blue swept section of each tip.
    foot = rect(551,-2082,118,264,31)
    bead(top,foot,[(0,-9),(1,3),(6,7)],'rubber')
    planar(top,inset(foot,5),6,'black_plastic')
    post = loop([(-2196,1029),(-1991,999),(-2139,1165),(-2110,1203),
                 (-2304,1226),(-2298,1185),(-2160,1136)],14)
    upright(m,post,[(507,.96,2,1),(512,1,1,0),(586,.99,0,0),(595,.95,0,-1)])
    lip = loop([(-169,17),(-170,25),(-119,23),(59,-7),(102,-5),(125,-17),
                (109,-31),(27,-36),(-63,-25),(-149,-4)],9,16)[::-1]
    wing_section(m,858,lip,lambda t:1226+7*t*t,lambda t:-2221+107*t*t,
                 lambda t:1-.23*t**4,mat='carbon',n=39)
    cheek = loop([(-2252,1145),(-2107,1159),(-1966,1194),
                   (-1968,1247),(-2173,1295),(-2261,1297)],21)
    upright(m,cheek,[(842,.937,0,0),(851,1,0,0),(877,1,0,0),(886,.95,2,0)])
    for z in (-2181,-2055):
        m.oval([886,1222,z],[6,9,9],'black_plastic',sides=15,mirror=True)
        m.oval([890,1222,z],[4,6,6],'steel',sides=11,mirror=True)
    for x,z in [(515,-1992),(588,-2006),(519,-2174),(581,-2175)]:
        m.oval(top([x,z],8),[9,9,9],'steel',sides=12,mirror=True)


def floor(b):
    m = b.m
    # A two-stage carbon front tray. The lower edge flashes at the lip
    # then disappears under the two front wheels.
    arc = spline([(0,2332),(409,2320),(639,2310),(805,2284),(910,2244),
                  (952,2167),(966,1991),(970,1820),(964,1715)],91)
    path = np.vstack([arc[:0:-1]*[-1,1],arc])
    tray = []
    for h,d in [(190,-145),(114,-161),(109,-12),(112,0),(123,2),
                (134,-5),(138,-26),(156,-39),(197,-49),(190,-145)]:
        tray.append(xyz(path[:,0]*(1+d/924),h,path[:,1]+d*fade(1724,2258,path[:,1])))
    m.grid(np.stack(tray,1),'carbon',cap=True,shade=[55,76,108,186,248,203,156,132,109,55])
    for offset in (53,321):
        m.box([offset,157,2266],[24,56,39],'black_plastic',mirror=True)
    z = np.linspace(-943,960,126)
    w = 882+79*fade(688,952,z)+94*fade(-562,-934,z)
    rail = [(-176,245),(-45,225),(-8,206),(-7,190),(-1,186),(0,144),
            (-43,141),(-157,159),(-176,245)]
    m.grid(np.stack([xyz(w+d,h,z) for d,h in rail],1),mirror=True,cap=True)
    m.grid(np.stack([xyz(w+d,h,z) for d,h in [(-132,164),(-110,113),
                    (11,115),(13,126),(9,137),(-22,146),(-132,164)]],1),
           'carbon',mirror=True,cap=True,shade=[55,76,135,229,221,167,55])
    for x,end in [(958,959),(981,-944)]:
        m.box([x-91,181,end],[182,132,13],'rubber',shade=64,mirror=True)
    m.box([871,175,1713],[173,90,12],'black_plastic',shade=64,mirror=True)
    # The rear floor has two separate channels either side of the pipe,
    # and a centre ramp with four vertical fences.
    x = np.linspace(-850,850,82)
    m.grid(np.stack([xyz(x,h,z+x*x*.00023) for z,h in
                     [(-1163,154),(-1542,129),(-1838,142),
                      (-2078,184),(-2254,232),(-2214,294)]],1),'carbon',
           shade=[55,69,87,165,184,78])
    fin = loop([(-1814,145),(-2133,128),(-2293,195),(-2259,241),(-1910,205)],11)
    for w in [148,389,766]:
        upright(m,fin,[(w-5,1,1,w*w*.00021),(w+5,1,1,w*w*.00021)],'carbon')
    u = np.linspace(829,1447,57)
    q = b.end(-1)
    h = 213+48*fade(1063,830,u)
    run = fade(838,936,u)*fade(1460,1406,u)
    m.grid(np.stack([q(np.c_[u,h+y],d-19*(1-run)) for y,d in
                     [(56,-16),(39,7),(15,12),(6,9),(-4,-7)]],1),
           mirror=True,cap=True)
    m.grid(np.stack([q(np.c_[u,h+9],-21)+xyz(0,y*(.1+.9*run),0) for y in [10,-14,-39]],1),
           'carbon',mirror=True,cap=True)
    floorpan(m.car,758,2137,-1513)


def build(car):
    b = Patch(car.mesh,cage(),press,37)
    windows(b)
    flanks(b)
    bonnet(b)
    lamps(b)
    nose(b)
    rear(b)
    wing(b)
    floor(b)
    b.draw(zones)
    measure(car,b,1298)
