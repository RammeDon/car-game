"""75 · Harlan Cottonmouth, a 1994 V6 with an early fourth-gen F-body profile.

Nearly a single curve from the painted nose through the windscreen. The
black roof ends in a wraparound hatch with a short, upturned blade. Each
front lamp sits at the back of an open pocket, above a body-colour shelf.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from mesh import xyz, fade, steps, bell, unit, loop, circle, rect
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, lattice, mount_switches


# Fuse the body-colour moulded bumper into the pointed plan. The door
# skin is nearly flat below the crease. The rear valance is much deeper.
RIM = [
    (2313,0),(2306,166),(2287,334),(2256,485),(2210,635),
    (2143,742),(2027,836),(1854,888),(1627,913),(1340,921),
    (1120,920),(899,910),(663,904),(376,900),(92,900),(-192,901),
    (-474,906),(-717,915),(-927,928),(-1116,935),(-1340,938),
    (-1579,931),(-1789,923),(-1990,910),(-2164,877),(-2264,814),
    (-2322,696),(-2354,532),(-2370,369),(-2378,188),(-2382,0)]
BEAK = [(183,97),(191,27),(218,8),(302,2),(381,-1),(415,0),
        (431,4),(449,12),(483,32),(528,76),(570,156),(594,233)]
QUARTER = [(177,85),(184,24),(216,13),(308,6),(420,0),(464,0),
           (501,1),(563,7),(625,19),(697,37),(737,59),(756,87)]
DOOR = [(173,93),(185,57),(216,43),(318,23),(454,8),(512,0),
        (522,5),(627,1),(730,10),(807,27),(844,52),(855,82)]
HIP = [(217,117),(223,41),(261,21),(419,6),(511,0),(531,1),
       (547,0),(683,5),(767,15),(849,30),(894,49),(912,77)]
BUMPER = [(270,178),(280,91),(317,45),(398,13),(489,0),(539,5),
          (567,38),(591,104),(629,141),(712,154),(833,173),(894,201)]


def cage():
    lo = sweep(RIM,[(0,BEAK),(3,BEAK),(8,QUARTER),(10,QUARTER),
                    (13,DOOR),(16,DOOR),(20,HIP),(22,HIP),(26,BUMPER),(30,BUMPER)])
    u = np.arange(31)
    def arc(rows):
        return CubicSpline([q[0] for q in rows],rail([q[1:] for q in rows]),bc_type='natural')(u)
    ledge = arc([(0,1086,0,939),(2,1044,347,925),(4,878,656,895),
                 (5,727,748,876),(7,490,791,870),(10,170,811,872),
                 (14,-324,817,884),(17,-788,812,895),(20,-1224,795,894),
                 (22,-1484,767,890),(23,-1605,726,888),(25,-1764,557,889),
                 (28,-1852,228,898),(30,-1869,0,901)])
    roof = arc([(0,17,0,1278),(2,-9,259,1271),(4,-91,495,1254),
                (5,-164,578,1241),(7,-252,606,1244),(10,-368,615,1252),
                (14,-539,621,1258),(17,-702,621,1256),(19,-821,614,1250),
                (21,-944,600,1234),(23,-1035,560,1217),(25,-1116,445,1214),
                (28,-1168,195,1216),(30,-1175,0,1217)])
    edge = lo[:,-1]
    edge[5:25,0] = [668,731,789,826,844,846,839,831,829,831,835,841,
                     849,856,863,862,855,847,823,781]
    # The upper sweep from the headlamp brows through the doors. The rear
    # shoulder flattens into the integrated spoiler end.
    edge[5:25,1] = [621,668,707,757,794,820,841,850,858,861,868,872,
                     874,871,869,869,867,864,873,886]
    for j in (1,2):
        lo[5:25,-1-j,1] = edge[5:25,1]-[0,21,79][j]
        lo[5:25,-1-j,0] = edge[5:25,0]+j*24
    panels = []
    for t in (.15,.45,.82):
        row = edge+(ledge-edge)*t
        z = row[:,2]
        low = np.interp(z,[560,900,1350,1700,1940,2150],[854,845,793,740,671,581])
        high = 936-.169*(z-1086)-.000143*(z-1086)**2
        k = fade(494,1057,z)
        row[:,1] = row[:,1]*(1-k)+k*(high+(low-high)*fade(1,8,u)*(1-t))
        row[:,0] -= 29*fade(546,1620,z)*fade(490,716,row[:,0])
        panels.append(row)
    # A low roof and a very expansive, heavily bowed single rear pane.
    for t in (0,.08,.33,.68,.94,1):
        p = ledge+(roof-ledge)*t
        f = np.sin(np.pi*t)
        p[:,0] += 18*f*fade(0,7,u)*fade(30,23,u)
        p[:,1] += 29*f*(fade(9,4,u)+fade(19,26,u))
        p[:,2] -= 41*f*fade(18,25,u)
        panels.append(p)
    centre = np.interp(u,[0,3,7,17,23,27,30],[-109,-172,-303,-620,-874,-1010,-1063])
    for t in (.94,.78,.40,0):
        z = roof[:,2]*t+centre*(1-t)
        y = 1320-38*((z+405)/447)**2-19*fade(-665,-1110,z)
        panels.append(xyz(roof[:,0]*t,y+t**2.5*(roof[:,1]-y),z))
    return np.concatenate([lo,np.stack(panels,axis=1)],1)


def press(p,u,v):
    x,y,z = p.T
    sides = fade(651,824,x)
    # These are quiet, continuous fenders, without a separate arch lip.
    for axle,radius in [(1340,942),(-1340,954)]:
        d = np.hypot(z-axle,np.maximum(0,y-330))-353
        if axle>0:
            # One continuous turn through the crown into the hood.
            roll = 33*(1-np.exp(-(np.maximum(0,d+18)/110)**1.55))
            k = fade(233,15,d)*fade(843,663,y)*fade(13,9,v)
        else:
            roll = 10*fade(7,46,d)+23*fade(32,163,d)
            k = fade(233,15,d)*fade(829,683,y)*fade(13,9,v)
        x += sides*(radius-x-roll)*k
    x -= 9*bell((y-384)/88)*sides*fade(1110,611,abs(z))
    z += 45*fade(-1700,-2180,z)*fade(467,285,y)*fade(318,795,x)
    y += 38*fade(-1600,-2160,z)*fade(444,290,y)*fade(285,852,x)
    y += 13*fade(433,631,y)*fade(1200,1554,z)*fade(2230,1988,z)*bell((x-367+.11*(z-1450))/84)
    y += 17*fade(-1823,-2248,z)*fade(762,886,y)
    z -= 43*fade(-1752,-2150,z)*fade(695,860,y)*fade(866,713,x)
    return p


def zones(p,uv):
    u,v = uv.T
    area = np.where((v>=11.4)&(p[:,1]>562),2,np.where((u>6)&(u<25),1,0))
    area[v>15.16] = 3
    return area,{0:{},1:dict(uv=panel_uv),2:dict(uv=deck_uv),3:dict(mat='black_gloss')}


def canopy(b):
    # No separate quarterlight. The long back window curves round both
    # rear shoulders to the wide black hoop behind the side glass.
    x,y,z = b.sample.T
    u,v = b.grid.T
    s = b.view('door',lambda p,uv:p[:,[2,1]],(x>514)&(v>14.83)&(u<19.5))
    pane = loop([(675,892),(-831,915),(-678,1235),(-365,1239),(-203,1218),
                 (-73,1174),(218,1069),(466,972)],[25,19,32,61,73,71,65,56])
    window(s,pane,rubber=17)
    front = screen(b,1,1086,.54)
    glass = loop([(-755,1046),(-716,997),(-443,943),(0,912),
                  (443,943),(716,997),(755,1046),(614,1697),(535,1817),
                  (351,1842),(0,1844),(-351,1842),(-535,1817),(-614,1697)],64)
    window(front,glass,front=True,mirror=False,rubber=25,drop=4)
    wipers(front,[(-624,1048),(-54,1026)],604)
    rear = screen(b,-1,-1800,.57)
    hatch = loop([(-715,1268),(-669,1112),(-543,1008),(-307,944),(0,927),
                  (307,944),(543,1008),(669,1112),(715,1268),
                  (686,1446),(569,1515),(333,1557),(0,1565),(-333,1557),
                  (-569,1515),(-686,1446)],91)
    window(rear,hatch,mirror=False,rubber=24,drop=3)
    defrost(rear,np.arange(991,1501,44),lambda y:np.interp(y,[990,1100,1325,1505],[324,561,658,447]))
    car = b.m.car
    fit(car,b,front,(915,1842,(746,1046)),(-1702,861),eye_drop=238,
        seat_z=-319,pad_back=0,rear_view=(28,1176,217,216))
    # A short extension behind the two-spoke wheel seats the tilt
    # column under the instrument panel, clear of the deep visor.
    wheel = car.s['steering']
    wheel['at'][2] = round(wheel['at'][2]-.006,5)
    origin = np.array(wheel['at'])*1000
    axis = xyz(0,-np.sin(wheel['tilt']),np.cos(wheel['tilt']))
    car.mesh.tube([origin+axis*d for d in (135,146,153,243)],
                  [30,33,32,31],'black_plastic',sides=18,inside=True)
    mount_switches(car,height=0)
    car.p[car.timer,0] += .182
    # The long fall to the nose needs a camera nearer the base of the
    # windscreen to keep both fender crowns in the bonnet view.
    b.m.car.s['bonnetCam'] = [0,1.043,1.31]
    # Quarter-window surround, black pedestal and flush teardrop mirror.
    sail = loop([(702,885),(353,892),(370,1016),(498,970)],14)
    bead(s,sail,[(0,-18),(-1,-6),(0,5)],'rubber')
    planar(s,sail,5,'black_gloss')
    planar(s,sail,-16,'lining',inside=True)
    outline = loop([(-114,-31),(-114,23),(-52,55),(36,59),(110,37),
                    (121,-41),(104,-49),(-68,-46)],32)
    cast_mirror(s,[526,919],[919,950,476],outline,
                [(.04,131),(.59,97),(.91,54),(1,3),(.98,-28),(.94,-36)],
                'black_gloss','black_gloss',.33)
    # A narrow cut at the back edge of the large liftgate.
    seam(rear,[(0,912),(317,927),(549,987),(685,1083),(747,1245),(711,1448),
               (569,1540)],2.5,73)


def panels(b):
    side,m = b.side(),b.m
    seam(side,[(668,873),(732,777),(768,537),(735,240),(712,206),
               (-666,215),(-761,317),(-836,605),(-846,911)],bend=40)
    s = b.view('door',None,None)
    seam(s,[(-846,911),(-764,1135),(-675,1258)],bend=37)
    palm = rect(-667,745,202,63,18)
    bezel(side,palm,22,radius=6)
    pull = rect(-665,753,178,28,8)
    bead(side,pull,[(0,-9),(1,3),(4,7)],'black_gloss')
    planar(side,inset(pull,4),7,'black_plastic')
    b.m.oval(side([-794,747],3),[6,11,11],'chrome',mirror=True,sides=12)
    z = np.linspace(-1199,1194,139)
    # Thin protective moulding. Feather it into each fender rather than
    # ending a black painted line in the wheel-arch highlight.
    h = 676-.001*z
    w = fade(1199,1034,abs(z))
    p = [side(np.c_[z,h+y],d*w-1.6*(1-w)) for y,d in
         [(-7,-2),(-5,2),(-2,3),(4,3),(6,-1)]]
    m.grid(np.stack(p,1),mirror=True,uv=panel_uv,shade=[89,146,186,238,202])
    fuel = circle(-1807,703,72,72,43)
    b.gap(side.locate(fuel),2.3,1.3,False,True)
    rear = rect(-1959,452,136,35,13)
    planar(side,rear,2,'lamp_black')
    planar(side,inset(rear,4),4,'red')
    planar(side,inset(rear,3),5,'lens_red')


def pockets(b):
    m,f = b.m,b.end(1)
    # A deep chamfered well with a painted lower pan, not a black decal or
    # a row of projectors behind a flat mask.
    q = loop([(299,468),(334,536),(417,612),(558,636),(766,626),
              (878,601),(815,482),(688,468)],[19,28,44,55,47,19,23,29],12)
    f.cut(q)
    bead(f,q,[(0,0),(3,-1),(6,-6)],'paint')
    p = f(inset(q,6),-5)
    p = np.vstack([p,p[0]])
    # Narrow the rear of the well around a standing pair of sealed beams.
    r = xyz(542+(p[:,0]-542)*.95,545+(p[:,1]-545)*.96,1952-.071*(p[:,0]-540))
    shell = np.stack([p,p*.85+r*.15,p*.22+r*.78,r],1)
    m.grid(shell,'paint',mirror=True,flip=True,shade=[230,203,106,38])
    wall = Plane(m,[546,538,2031],[1,0,-.209],[0,1,-.083])
    surround = rect(0,0,374,143,17)
    planar(wall,rect(0,0,507,183,18),-87,'black_plastic',shade=34)
    bead(wall,surround,[(0,-21),(2,-5),(7,1),(14,-6)],'lamp_black')
    for x0 in [-85,85]:
        unit_rim = rect(x0,0,161,96,11)
        bead(wall,unit_rim,[(0,-18),(0,1),(2,4),(7,4),(9,2)],'black_gloss')
        optic(wall,x0,0,73,42,3,.29)
        slats(wall,-30,30,np.arange(x0-61,x0+67,9),4,1.4,'lens',vertical=True)
        planar(wall,inset(unit_rim,8),4,'lens',pitch=11)
    m.car.s['headlamps'] = [[.546,.538,2.035],[-.546,.538,2.035]]
    # Wrap the long amber marker round to the side of the nose.
    band = loop([(537,328),(864,342),(1071,371),(1090,407),
                 (836,396),(531,383)],22)
    bezel(f,band,37,radius=7)
    for x0,w,y in [(621,69,355),(769,70,363),(934,81,378)]:
        optic(f,x0,y,w,19,11,.4,'gold')
    planar(f,inset(band,7),-5,'lens_orange')
    # One low oval mouth, painted license plate plinth and corner lamps.
    q = loop([(-484,248),(-488,349),(-430,379),(-224,387),(224,387),
              (430,379),(488,349),(484,248),(401,228),(-401,228)],36)
    bezel(f,q,97,False,16,inside='black_plastic')
    slats(f,-428,428,[266,298,331],-61,6,'black_plastic',False)
    fog = rect(368,303,169,74,26)
    bead(f,fog,[(0,-48),(1,-16),(7,-11),(12,-19)],'black_gloss')
    optic(f,368,303,72,31,16,.47,'chrome')
    planar(f,inset(fog,8),-10,'lens')
    holder = Plane(m,[0,312,2291],[1,0,0],[0,1,-.075])
    holder.reverse = 1
    m.box([0,317,2267],[378,144,39],'black_gloss')
    register(holder,0,0,356,124,3)
    mark(f,'crest',0,521,63,52,5,'chrome')
    seam(f,[(0,416),(674,425),(918,442),(1281,466)],2.3,21)
    # Twin cold air slots at the base of the screen and the domed hood.
    top = b.above(1,856)
    intake = loop([(149,1227),(527,1177),(505,1269),(163,1303)],29)
    bezel(top,intake,53,radius=10)
    lattice(top,inset(intake,16),-28,16,1.8)
    for i in (0,1):
        x = np.linspace(163,514,26)
        z = 1242+i*31-.117*(x-170)
        m.tube(top(np.c_[x,z],-5),4.6,'black_gloss',mirror=True)
    seam(top,[(0,1970),(330,1946),(594,1912),(706,1638),(738,1166),
              (710,938),(496,1058),(0,1166)],bend=54)


def ducktail(b):
    rear,m = b.end(-1),b.m
    # Narrow outer points, a rounded inner end, and a raised white band
    # which falls away towards the edge of the quarter.
    q = loop([(347,654),(389,615),(691,620),(911,634),(1047,673),
              (917,752),(679,802),(419,806),(353,763)],
             [52,46,74,60,101,63,59,48,38],14)
    bezel(rear,q,53,radius=9)
    bead(rear,q,[(8,-8),(12,-4),(18,-6),(20,-20)],'black_gloss')
    # Three pressed-glass chambers under a single red lens, with a
    # white reverse window above the low inner end. The outboard pair
    # fill the tapered point over the returning bumper.
    red = loop([(374,677),(401,637),(711,643),(902,660),(968,684),
                (869,727),(698,748),(540,704),(397,707)],52)
    bead(rear,red,[(0,-26),(3,-15),(6,-13),(8,-25)],'red')
    planar(rear,inset(red,7),-23,'red',pitch=11)
    stop = loop([(392,668),(411,648),(543,650),(553,695),(405,695)],16)
    inner = loop([(561,651),(693,653),(712,735),(569,697)],13)
    point = loop([(714,653),(897,669),(943,684),(864,717),(728,735)],17)
    for aperture,material in [(stop,'emit_brake'),(inner,'emit_tail'),(point,'emit_tail')]:
        bead(rear,aperture,[(0,-23),(1,-14),(4,-11),(6,-15)],'red')
        planar(rear,inset(aperture,4),-14,material,pitch=11)
    slats(rear,416,872,np.arange(659,691,8),-9,1.3,'lens_red')
    clear = loop([(380,728),(389,779),(456,789),(713,780),
                  (647,748),(521,722),(415,715)],16)
    for x in (454,561):
        optic(rear,x,756,50,24,17,.4,'alu')
    planar(rear,red,-5,'lens_red',pitch=12)
    slats(rear,403,583,np.arange(736,776,8),-5,2.2,'chrome')
    planar(rear,clear,-1,'lens',pitch=16)
    mark(rear,'model',0,714,442,44,6,'steel')
    mark(rear,'brand',528,847,165,27,6)
    plate = loop([(-235,312),(-221,483),(221,483),(235,312)],22)
    bezel(rear,plate,66,False,11)
    frame = Plane(m,[0,399,-2336],[1,0,0],[0,1,.04])
    register(frame,0,0,373,125)
    seam(rear,[(0,596),(744,595),(894,594),(1091,539),(1469,520)],bend=40)
    # The hollow lip grows out of the upper quarter behind the hatch.
    top = b.above(-1,1584)
    t = np.linspace(-1,1,113)
    x = 798*t
    line = -1938+178*t*t
    attach = top(np.c_[abs(x),line])
    attach[:,0] = x
    # Roll the spoiler into the metal on the outside of each tail lamp.
    # A recessed dark channel occupies the full width under the centre.
    rise = 1-.49*t**6
    profile = [(44,-14),(41,2),(-71,41),(-220,76),(-329,86),(-358,80),
               (-352,61),(-336,45),(-308,42),(-302,-21),(-224,-58)]
    lip = np.stack([attach+xyz(0,h*rise,d*(1-.07*t**2)) for d,h in profile],1)
    m.grid(lip[:,:8],mirror=False)
    m.grid(lip[:,7:],'black_plastic',shade=[103,74,55,47])
    # Extend the cap over the tops of the rear fenders and close the ends.
    end = lip[-1]-attach[-1]
    m.grid(np.stack([attach[-1]+[x,y,z]+end*[1,h,d] for x,y,z,h,d in
                     [(0,0,0,1,1),(17,-2,9,.91,.98),(26,-9,16,.7,.95),
                      (33,-22,27,.28,.90),(32,-42,33,.12,.87)]],0),cap=True,mirror=True)
    joint(b,[(top,651,-1758),(top,682,-1968),(top,681,-2119),
             (rear,773,884),(rear,754,793)],2.3)
    for h,mat,r in [(62,'emit_brake',7),(62,'lens_red',9)]:
        u = np.linspace(31,204,21)
        a = np.interp(u,x,attach[:,1])+h
        z = np.interp(u,x,attach[:,2])-353-(mat=='lens_red')*4
        m.tube(xyz(u,a,z),r,mat,mirror=True)
    m.tube(xyz(np.linspace(-204,204,44),965,-2296),9.2,'lens_red')
    # Single broad rolled tip at the driver's rear corner.
    tip(m.car,572,267,-2301,48,ratio=1.48,slash=.26)


def trim(b):
    m = b.m
    # Modest road kit on the six. Sills roll underneath at both ends.
    valance(b,0,7.62,[(-102,9),(-96,-41),(11,-41),(35,-32),(38,-22),
                       (21,-12),(-20,11),(-102,9)],taper=34,
             shade=[68,147,192,241,239,196,82,68])
    # Close the returns below the factory wheel tubs. At axle height
    # their dark end caps run inside the folded wheel opening.
    for z,outer,floor in [(1707,935,156),(973,932,152),(-973,942,155)]:
        m.box([outer-92,floor+49,z],[184,98,11],'rubber',shade=64,mirror=True)
    z = np.linspace(-976,976,71)
    w = 870+67*(abs(z)/973)**4
    m.grid(np.stack([xyz(w+d,y,z) for d,y in
                     [(-74,236),(1,204),(4,174),(1,158),(-22,154),(-89,154)]],1),
           'paint',mirror=True,cap=True)
    m.grid(np.stack([xyz(w+d,y,z) for d,y in
                     [(-112,162),(-94,136),(-4,137),(11,140),(13,149),(7,158),(-112,162)]],1),
           'carbon',mirror=True,cap=True,shade=[79,116,194,249,238,167,76])
    x = np.linspace(-712,712,50)
    m.grid(np.stack([xyz(x,h,z+x*x*.00017) for h,z in
                     [(144,-1370),(146,-1741),(176,-1816),(241,-1887),(317,-1995)]],1),
           'carbon',shade=65)
    m.grid(np.stack([xyz(x,h,z+x*x*.00026) for h,z in
                     [(136,-1731),(165,-1844),(225,-1974),(283,-2256),
                      (330,-2291),(376,-2167)]],1),'black_plastic',shade=74)
    floorpan(m.car,641,2155,-1555)


def build(car):
    b = Patch(car.mesh,cage(),press,33)
    for z in [1340,-1340]:
        wheel_opening(b.side(),arch(z,337,356,352,2.04,8))
    canopy(b)
    panels(b)
    pockets(b)
    ducktail(b)
    trim(b)
    b.draw(zones)
    measure(car,b,990)
