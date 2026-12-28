"""71 · Oroshi Taifu. Three-box turbo saloon, inspired by the 1996 Evo IV.

The corner of the wraparound headlamp picks up the swage in the door.
The only crease low down is the narrow kick into the moulded rocker.
There are three separate windows on each side and a very short boot.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from fittings import Plane, cast_mirror, lattice, wing_section, upright, mount_switches
from mesh import xyz, fade, bell, steps, unit, loop, circle, rect, rounded
from splines import Patch, sweep, rail, panel_uv, deck_uv, joint, spline
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip


# Sill/chin, charge-air box, bumper ledge, front lamps and bonnet edge.
APRON = [(139,94),(146,6),(176,0),(199,0),(226,49),(257,61),(399,55),
         (479,48),(508,51),(529,81),(540,102),(576,114),(648,132),(672,140),
         (691,158),(702,196)]
CHEEK = [(144,107),(155,12),(170,-5),(204,3),(230,68),(254,74),(381,22),
         (491,3),(530,3),(548,9),(566,16),(621,20),(662,28),(716,23),(744,36),(752,49)]
DOOR = [(148,66),(153,-3),(171,-12),(202,-10),(224,12),(253,37),(405,6),
        (488,2),(497,-2),(508,3),(530,5),(702,0),(807,2),(818,12),(834,20),(851,32)]
DOGLEG = [(198,78),(208,12),(234,-9),(269,4),(293,41),(392,4),(497,2),
          (540,-1),(553,2),(570,12),(617,11),(743,12),(863,17),(879,25),(910,35),(934,54)]
BOOT = [(232,152),(233,44),(255,3),(291,1),(326,34),(373,13),(526,-5),
        (549,0),(570,12),(579,56),(618,69),(741,77),(847,93),(921,102),(958,120),(981,158)]

# Fore station, half width, and corresponding lower and upper glazing rails.
# Split stations on the rear quarter allow the upper corner of the lamps to
# curve around the C pillar without rounding off the three-box boot.
STATIONS = [
    (2200,0, 1002,0,921, 245,0,1361),
    (2197,182, 990,143,918, 241,134,1357),
    (2187,329, 974,301,910, 224,272,1352),
    (2172,500, 930,484,900, 194,413,1343),
    (2141,684, 880,635,890, 141,525,1330),
    (2087,799, 812,723,880, 82,587,1320),
    (2021,843, 730,770,876, 13,614,1321),
    (1905,863, 653,789,876, -53,624,1328),
    (1737,872, 551,797,878, -112,629,1334),
    (1536,874, 447,801,883, -168,633,1339),
    (1325,875, 346,801,886, -214,635,1344),
    (1134,872, 238,800,890, -273,636,1347),
    (907,866, 111,798,895, -341,637,1349),
    (652,866, -25,796,899, -414,637,1350),
    (405,865, -186,794,905, -496,637,1350),
    (120,866, -321,791,909, -578,636,1350),
    (-158,867, -473,789,915, -666,634,1349),
    (-421,870, -626,787,922, -749,632,1344),
    (-662,871, -775,784,928, -828,626,1339),
    (-850,874, -891,779,934, -891,616,1332),
    (-1019,876, -992,772,938, -951,604,1322),
    (-1181,878, -1099,763,942, -1000,588,1313),
    (-1325,880, -1194,751,947, -1040,571,1303),
    (-1494,880, -1286,737,953, -1075,547,1295),
    (-1660,881, -1373,720,959, -1100,513,1291),
    (-1840,881, -1465,699,965, -1121,475,1295),
    (-1960,874, -1551,659,971, -1134,422,1301),
    (-2055,853, -1620,608,979, -1147,364,1306),
    (-2110,802, -1679,538,983, -1157,300,1312),
    (-2140,722, -1712,452,987, -1165,238,1317),
    (-2169,576, -1739,344,990, -1170,176,1320),
    (-2189,401, -1752,218,992, -1173,113,1322),
    (-2206,204, -1760,109,994, -1176,55,1324),
    (-2210,0, -1762,0,995, -1177,0,1325)]


def cage():
    rows = np.array(STATIONS,float)
    k = np.arange(len(rows))
    panels = sweep(rows[:,:2],[(0,APRON),(4,APRON),(8,CHEEK),(10,CHEEK),
                               (13,DOOR),(18,DOOR),(23,DOGLEG),(26,DOGLEG),(29,BOOT),(33,BOOT)])
    ledge = rail(rows[:,2:5])
    cant = rail(rows[:,5:])
    # Keep a convex bonnet with a pronounced ridge either side. The lower
    # edge of the side glass curls out to meet the belt half way up a door.
    # Close spacing on the turned shoulder. The run of the bonnet crown
    # follows z, independently of the sweep into the raked windscreen.
    panels[7:18,-1,1] = [747,763,780,797,819,836,852,860,868,876,882]
    for j,diff in [(-2,17),(-3,34)]:
        panels[7:18,j,1] = panels[7:18,-1,1]-diff
    g = panels[:,-1]
    roofrail = fade(2,7,k)*fade(28,23,k)
    deck = np.stack([g+(ledge-g)*s for s in (.13,.56,.88)],1)
    line = CubicSpline([-560,-60,450,700,980,1325,1780,2060],
                       [929,899,880,882,914,849,737,681])
    low = CubicSpline([-560,-60,450,700,980,1325,1780,2060],
                      [896,874,859,849,830,797,757,699])
    for j,w in enumerate((.17,.58,.91)):
        z = deck[:,j,2]
        hood = fade(-600,-58,z)*fade(2160,1820,z)
        top = low(z)*(1-w)+line(z)*w
        deck[:,j,1] = deck[:,j,1]*(1-hood)+hood*top+9*fade(-1720,-2010,z)
        deck[:,j,0] -= [3,9,3][j]*fade(570,795,deck[:,j,0])*fade(100,990,z)
    bend = xyz(21*roofrail,8*(1-roofrail),7*fade(7,3,k)-15*fade(25,29,k))
    pillars = np.stack([ledge,ledge+.1*(cant-ledge)+bend*.28,
                        ledge+.56*(cant-ledge)+bend,cant-.12*(cant-ledge)+bend*.46,cant],1)
    ridge = np.interp(k,[0,3,7,15,21,25,30,33],[137,59,-148,-555,-873,-983,-1060,-1101])
    crown = CubicSpline([-1101,-890,-620,-263,-100,137],[1353,1392,1405,1409,1407,1381])
    roof = []
    for t in (.93,.82,.39,0):
        z = cant[:,2]*t+ridge*(1-t)
        h = crown(z)-(crown(cant[:,2])-cant[:,1])*(t**2.5)
        roof.append(xyz(cant[:,0]*t,h,z))
    return np.concatenate([panels,deck,pillars,np.stack(roof,1)],axis=1)


def stamp(p,u,v):
    x,y,z = p.T
    sides = fade(574,833,x)
    # The wheel bulges carry a narrow flat brow with a hard break at its
    # trailing end. The swage fades into the recess for the rear handle.
    for zp,reach in [(1325,951),(-1325,954)]:
        dz = z-zp
        d = (abs(dz/362)**2.23+(np.maximum(y-337,0)/356)**2.23)**(1/2.23)-1
        w = fade(.73,.03,d)*fade(828,678,y)*fade(16,12.4,v)
        crown = reach-15*fade(.038,.206,d)-39*fade(.16,.62,d)
        x += sides*w*(crown-x)
    belt = 787-.044*z
    x -= sides*6*fade(belt+11,belt+94,y)*fade(18,14,v)*fade(948,632,abs(z))
    x += sides*4*bell((belt-y)/25)*fade(1084,714,abs(z))
    x -= 18*sides*fade(315,244,y)*fade(982,581,abs(z))
    # The long folds in the bonnet run down to the grille.
    hood = fade(684,809,y)*fade(901,1166,z)*fade(2160,1925,z)
    y += hood*15*fade(410+.17*(1850-z),365+.17*(1850-z),x)
    y += 14*fade(1789,2044,-z)*fade(903,986,y)*fade(814,578,x)
    return p


def zones(p,uv):
    u,v = uv.T
    tag = np.where((v>15.5)&(p[:,1]>660),2,np.where((u>6)&(u<28),1,0))
    def stripes(q,sign):
        # Tuck the flagged tips below the rear pull and ahead of the filler.
        x,y,z = q.T
        return panel_uv(xyz(x,y+57*fade(-635,-994,z)*fade(578,787,y),
                            z-217*fade(-815,-1456,z)),sign)
    def bonnet(q,sign):
        x,y,z = q.T
        return deck_uv(xyz(x,y,z-84),sign)
    return tag,{0:{},1:dict(uv=stripes),2:dict(uv=bonnet)}


def saloon(b):
    s = b.view('windows',lambda p,uv:p[:,[2,1]],(b.sample[:,0]>443)&(b.grid[:,1]>=18.7))
    # Front door frame, full winding rear pane and the little fixed light
    # inside the rear door. The chunky C pillar sits outside all three.
    q = loop([(719,889),(-238,928),(-317,1320),(-115,1310),(85,1275),
              (238,1196),(490,1036)], [26,16,19,66,79,80,54])
    window(s,q,rubber=17)
    q = loop([(-292,929),(-932,955),(-975,1260),(-866,1300),
              (-650,1321),(-367,1323)], [14,12,23,46,74,14])
    window(s,q,rubber=13)
    q = loop([(-959,956),(-1288,974),(-1243,1081),(-1146,1171),(-1004,1249)],20)
    window(s,q,rubber=13)
    # Satin black B and quarter pillars, recessed handles in deep finger pulls.
    for rib in [[(-300,929),(-233,927),(-312,1320),(-373,1323)],
                [(-974,958),(-919,953),(-964,1268),(-1012,1245)]]:
        planar(s,loop(rib,7),2,'black_gloss')
    b.m.tube(s(np.c_[np.linspace(-264,-345,25),np.linspace(926,1323,25)],5),2.1,
             'rubber',mirror=True)
    door = b.side()
    seam(door,[(724,890),(789,813),(801,689),(797,366),(768,239),
               (720,227),(-216,238),(-253,368),(-264,926)],bend=40)
    seam(door,[(-212,238),(-800,250),(-888,327),(-934,482),(-1029,617),
               (-1139,684),(-1252,758),(-1291,832),(-1303,970)],bend=45)
    seam(s,[(724,890),(500,1054),(244,1221),(78,1297),(-98,1331),
            (-558,1349),(-848,1322),(-1015,1267),(-1199,1146),(-1284,1046),
            (-1303,970)],2.8,53)
    for z,y in [(-117,778),(-930,805)]:
        q = rect(z,y,175,55,26)
        bezel(door,q,20,radius=7,inside='black_plastic')
        p = rect(z,y+10,163,23,10)
        bead(door,p,[(0,-8),(1,5),(5,11),(6,11)],'paint')
        planar(door,inset(p,5),11,'paint')
        b.m.oval(door([z-55,y-12],0),[6,7,7],'chrome',13,mirror=True)
    seam(door,[(-1654,753),(-1654,875),(-1495,875),(-1495,753)],2,28,mirror=False,closed=True)
    # Wing repeaters in the narrow forward guard.
    signal = rect(939,665,92,37,18)
    planar(door,signal,3,'lamp_black')
    planar(door,inset(signal,4),5,'gold')
    planar(door,inset(signal,2),8,'lens_orange')
    wind = screen(b,1,950,.54)
    glass = loop([(-735,964),(-644,929),(0,920),(644,929),(735,964),
                  (622,1617),(585,1716),(454,1742),(0,1748),(-454,1742),
                  (-585,1716),(-622,1617)],57)
    window(wind,glass,front=True,mirror=False,rubber=19,drop=4)
    wipers(wind,[(-629,983),(-82,1002)],565)
    t = screen(b,-1,-1700,.62)
    back = loop([(-617,1050),(-542,1004),(0,998),(542,1004),(617,1050),
                 (548,1570),(480,1610),(0,1627),(-480,1610),(-548,1570)],49)
    window(t,back,mirror=False,rubber=22,drop=4)
    defrost(t,np.arange(1084,1567,40),lambda h:536-.141*(h-1080))
    car = b.m.car
    fit(car,b,wind,(922,1748,(698,966)),(-1692,955),eye_drop=241,
        pad_back=0,seat_z=-253,rear_view=(24,1247,291,226))
    # Recess the instrument hood and use a longer column behind the
    # wheel's deep centre boss. Do not move the hands off the rim.
    pivot = car.s['steering']['at']
    pivot[2] = round(pivot[2]-.016,5)
    shaft = (car.raw[:,18]==car.bone['steer'])&(car.p[:,2]>.055)
    car.p[shaft,2] += .034
    mount_switches(car)
    q = loop([(753,878),(474,889),(490,1001),(577,1004)],12)
    bead(s,q,[(0,-21),(-2,-6),(0,3)],'black_plastic')
    planar(s,q,6,'black_gloss',pitch=10)
    planar(s,q,-17,'lining',inside=True)
    a = 2*np.pi*steps(40)[:-1]
    frame = np.c_[np.cos(a),np.sin(a)]
    rim = np.sign(frame)*abs(frame)**.68*[104,57]
    rim[:,1] += .064*rim[:,0]
    cast_mirror(s,[563,924],[939,972,533],rim,
                [(.32,85),(.57,76),(.807,58),(.952,35),(1,3),(.947,-31)],
                arm='paint',yaw=.205)


def charge(b):
    f = b.end(1)
    # Trapezoidal top slot above the bridge. The lower opening has a
    # finned charge cooler, black wire guard and two stiffening ribs.
    centre = loop([(-317,666),(317,666),(238,554),(-238,554)],15)
    bezel(f,centre,44,False,7)
    planar(f,inset(centre,9),-29,'rubber',False,shade=36)
    lattice(f,inset(centre,10),-16,17,1.9,False,mat='black_gloss')
    mark(f,'crest',0,602,78,67,13,'red')
    core = loop([(-465,234),(-459,473),(-409,489),(409,489),
                 (459,473),(465,234),(389,222),(-389,222)],25)
    bezel(f,core,105,False,15)
    slats(f,-425,425,np.arange(248,470,11),-77,3.8,'steel',False)
    slats(f,248,467,[133,376],-61,9,'black_plastic',vertical=True)
    lattice(f,inset(core,19),-36,26,1.8,False,mat='black_gloss')
    # H4 reflectors lie in one-piece glass. An amber corner wraps along
    # the wing, almost to the front axle line.
    q = loop([(303,553),(339,662),(576,680),(825,693),(970,677),
              (1075,590),(1046,564),(626,549)], [11,21,34,41,23,29,17,31])
    bezel(f,q,60,radius=8)
    for x,w in [(426,87),(625,109)]:
        optic(f,x,609,w,49,11,.4)
    optic(f,826,618,87,40,9,.49,'gold')
    planar(f,inset(q,10),-6,'lens',pitch=17)
    side = loop([(734,561),(756,672),(909,678),(962,665),(1061,586),(1027,573)],16)
    # The amber reflector sits behind the fluted cover.
    slats(f,584,654,np.arange(771,939,11),-6,1.6,'gold',vertical=True)
    for x in range(940,1036,10):
        slats(f,584,652-.7*(x-937),[x],-6,1.6,'gold',vertical=True)
    slats(f,763,953,[590,609,629],-5,1.4,'lens_orange')
    planar(f,side,-2,'lens_orange',pitch=14)
    bead(f,side,[(0,-7),(3,-1),(5,-1)],'steel')
    lights(b.m.car,f,524,608)
    # Each large driving light has a separate circular moulded pod sitting
    # proud of the bumper cheek, with a duct around the outer half.
    brake = loop([(512,237),(494,441),(546,504),(761,487),
                  (902,442),(955,293),(936,252),(751,239)],34)
    bezel(f,brake,64,radius=10)
    lattice(f,inset(brake,16),-39,21,2,mat='black_plastic')
    fog = Plane(b.m,[624,365,2153],[1,0,-.076],[0,1,-.078])
    q = circle(643,370,142,137,58)
    base = f(np.vstack([q,q[0]]),-41)
    def circle_at(r,d):
        a = circle(0,0,r,r,58)
        return fog(np.vstack([a,a[0]]),d)
    wall = np.stack([base,circle_at(141,-73),circle_at(132,-13),circle_at(127,-3),
                     circle_at(115,1),circle_at(109,-1),circle_at(105,-5),circle_at(102,-36)],1)
    b.m.grid(wall,mirror=True,shade=[92,136,208,235,237,204,153,95])
    bead(fog,circle(0,0,108,108),[(0,-9),(6,-6),(10,-7),(12,-23)],'black_gloss')
    bead(fog,circle(0,0,103,103),[(0,-12),(2,-6),(5,-9)],'chrome')
    optic(fog,0,0,97,97,12,light='chrome',sides=48)
    planar(fog,circle(0,0,99,99),-6,'lens',pitch=17)
    for x in np.arange(-82,89,13):
        y = np.sqrt(96**2-x*x)
        slats(fog,-y,y,[x],-9,1.3,'chrome',vertical=True)
    # The outer lips abut a narrow slot that bleeds pressure from the duct.
    vent = loop([(493,198),(989,185),(862,218),(684,228)],10)
    planar(f,vent,3,'black_plastic',shade=97,pitch=11)
    # Raised bonnet ridges and actual recessed heat extractors below them.
    top = b.above(1,850)
    vent = loop([(54,1564),(66,1193),(260,1138),(322,1165),
                 (275,1447),(199,1564)],29)
    bezel(top,vent,52,radius=13)
    lattice(top,inset(vent,21),-39,22,1.4)
    for z,w in [(1263,216),(1393,189),(1505,139)]:
        p = np.linspace(74,w+74,16)
        p0 = top(np.c_[p,p*0+z],-6)
        b.m.grid(np.stack([p0+[0,y,d] for y,d in [(-13,-12),(0,-5),(2,0),(-18,37),(-23,37)]],1),
                 'black_gloss',mirror=True)
    seam(top,[(0,2000),(352,1989),(527,1947),(666,1737),(736,1181),(747,871),
              (626,935),(389,1012),(0,1069)],2.4,48)
    seam(f,[(316,546),(711,540),(980,553),(1291,555)],bend=36)


def boot(b):
    rear = b.end(-1)
    # The boot shut lines frame two outboard triangular clusters.
    panel = loop([(421,897),(696,895),(823,875),(958,757),
                  (1014,682),(570,680)],[20,20,45,43,22,18])
    bezel(rear,panel,58,radius=8)
    bead(rear,panel,[(9,-8),(13,-4),(18,-9),(21,-28)],'lamp_black')
    # Two filled red stop chambers above the reversing strip. The
    # lower running lamp tapers all the way around the corner.
    stop = loop([(488,809),(462,879),(776,871),(857,804)],15)
    running = loop([(566,696),(551,737),(946,731),(974,697)],12)
    for rim,metal in [(stop,'emit_brake'),(running,'emit_tail')]:
        bead(rear,rim,[(0,-44),(2,-22),(6,-13),(10,-19)],'red')
        planar(rear,inset(rim,8),-12,metal,pitch=11)
    slats(rear,801,879,[668],-7,1.9,'black_plastic',vertical=True)
    slats(rear,495,801,np.arange(818,868,11),-8,1.5,'lens_red')
    slats(rear,575,950,[706,717,728],-9,1.2,'lens_red')
    planar(rear,inset(panel,14),-5,'lens_red',pitch=13)
    stripe = loop([(542,750),(943,743),(888,783),(520,793)],9)
    # Three chromed and fluted cells, separated from the red lenses.
    for x,y in [(590,771),(707,769),(830,765)]:
        optic(rear,x,y,52,16,6,.45,'gold' if x>800 else 'chrome')
    strip = loop([(775,747),(943,743),(888,783),(775,786)],9)
    planar(rear,stripe,-2,'lens',pitch=13)
    for x in np.linspace(560,881,26):
        y = 771-(x-555)*.024
        slats(rear,y-15,y+15,[x],-4,2,'gold' if x>770 else 'alu',vertical=True)
    planar(rear,strip,-1,'lens_orange',pitch=13)
    val = loop([(-451,820),(451,820),(352,640),(-352,640)],23)
    bezel(rear,val,90,False,14)
    bead(rear,val,[(12,-10),(26,-31),(34,-45)],'paint',False)
    register(rear,0,730,409,116,-42)
    slats(rear,-351,351,[822],5,7,'black_gloss',False)
    for x0 in (-147,147):
        b.m.box(rear([x0,807],-5),[61,11,26],'black_plastic')
    mark(rear,'brand',276,877,209,29,6)
    mark(rear,'model',714,644,178,33,6)
    mark(rear,'crest',0,891,65,56,6,'red')
    seam(rear,[(0,610),(490,610),(573,612),(584,664),(521,711),(414,898)],bend=17,offset=2.2)
    seam(rear,[(576,611),(959,612),(1143,598),(1331,566)],bend=33)
    trim = loop([(623,407),(944,406),(893,431),(636,435)],12)
    planar(rear,trim,2,'lamp_black')
    planar(rear,inset(trim,5),4,'red')
    planar(rear,inset(trim,2),6,'lens_red')
    q = b.above(-1,1331)
    seam(q,[(0,-1785),(487,-1755),(649,-1706),(703,-1929)],bend=37)
    joint(b,[(q,703,-1929),(rear,743,925),(rear,695,895)])
    tip(b.m.car,566,213,-2201,62)


def bridge(b):
    # Deep hollow arches turn over into the tip of the wing. A narrow
    # centre web, rather than a second pair of uprights, carries its middle.
    foot = loop([(-1732,934),(-1822,1014),(-1943,1185),(-1971,1213),
                 (-2166,1220),(-2130,1138),(-2029,947)],36)
    upright(b.m,foot,[(669,.89,-8,0),(674,.99,-2,0),(688,1,0,0),
                      (723,1,0,0),(739,.96,-5,0),(745,.90,-13,0)])
    post = loop([(-1941,970),(-2010,1166),(-2148,1185),(-2039,968)],12)
    upright(b.m,post,[(-14,.94,0,0),(-11,1,0,0),(11,1,0,0),(14,.94,0,0)],mirror=False)
    wing_section(b.m,733,loop([(-100,9),(-95,25),(-69,27),(68,19),
                               (109,-1),(106,-13),(84,-18),(-93,-10)],10),
                 lambda t:1191+2*t*t-7*t**20,lambda t:-2096+40*t*t,scale=lambda t:1-.15*t**16)
    b.m.tube(xyz(np.linspace(43,293,23),1195,-2197),6,'emit_brake',mirror=True)
    b.m.tube(xyz(np.linspace(41,295,23),1195,-2200),8,'lens_red',mirror=True)


def kit(b):
    valance(b,0,8.28,[(-81,-11),(-73,-27),(19,-27),(29,-22),(30,-17),
                       (27,-11),(0,1),(-81,-11)],taper=29)
    # Blue sill over a carbon slide shoe with widened heel and toe.
    m = b.m
    z = np.linspace(-950,952,69)
    t = (abs(z)/958)**3.7
    p = [xyz(x+t*83,y+t*rise,z) for x,y,rise in
         [(799,237,53),(851,213,27),(872,182,14),(882,163,10),
          (881,132,5),(842,131,5),(792,152,5)]]
    m.grid(np.stack(p,1),mirror=True,cap=True)
    p = [xyz(x+t*70,y+t*5,z) for x,y in
         [(784,145),(783,117),(886,117),(895,123),(889,135),(813,148),(784,145)]]
    m.grid(np.stack(p,1),'carbon',mirror=True,cap=True)
    for end,width in [(956,951),(-956,954)]:
        m.box([width-81,190,end],[169,147,12],'rubber',mirror=True,shade=64)
    valance(b,24.23,33,[(-66,8),(-28,-19),(8,-18),(13,-14),(9,2),(-68,19),(-66,8)],
             'paint',taper=15)
    x = np.linspace(-766,766,56)
    p = [xyz(x,y,z+75*(x/770)**2) for y,z in
         [(144,-1376),(131,-1774),(183,-1993),(234,-2152),(271,-2089),(190,-1715)]]
    m.grid(np.stack(p,1),'carbon')
    for x0 in [236,412]:
        p = np.linspace(-2094,-1613,20)
        y = 133+.45*np.maximum(0,-p-1715)**.86
        m.grid(np.stack([xyz(x0+x,y+d,p) for x,d in
                         [(-5,83),(-5,0),(5,0),(5,83)]],1),'carbon',mirror=True)
    floorpan(m.car,591,1912,-1480)


def build(car):
    b = Patch(car.mesh,cage(),stamp,31)
    for z in [1325,-1325]:
        wheel_opening(b.side(),arch(z,337,362,356,2.23,7))
    saloon(b)
    charge(b)
    boot(b)
    bridge(b)
    kit(b)
    b.draw(zones)
    measure(car,b,1220)
