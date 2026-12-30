"""73 · Mizuchi Tobiuo. Compact SW20-style mid-engine two-seater.

The T roof ends above the driver's shoulders. The buttresses keep going
around a recessed near-vertical rear screen and a vented engine cover.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from mesh import xyz, fade, bell, steps, unit, loop, circle, rect
from splines import Patch, sweep, rail, joint, panel_uv, deck_uv
from running import arch, wheel_opening, window, screen, fit, wipers, defrost, floorpan, measure, valance
from fittings import cockpit_badges, inset, planar, bead, seam, bezel, mark, lights, register, optic, slats, tip
from fittings import Plane, cast_mirror, lattice


# A low wedge, broadest just aft of the engine intake. The level of the
# inserted belt strip rises with the door and meets the tail lamp lens.
RIM = [(2114,0),(2106,215),(2081,410),(2033,606),(1957,734),
       (1840,823),(1685,862),(1460,881),(1240,886),(1060,880),
       (850,877),(643,873),(386,869),(143,867),(-125,867),(-374,871),
       (-616,880),(-828,891),(-1044,905),(-1240,913),(-1449,912),
       (-1667,901),(-1858,878),(-1978,830),(-2045,762),(-2081,623),
       (-2106,426),(-2120,219),(-2124,0)]
BEAK = [(183,123),(183,56),(193,19),(264,19),(337,39),(387,35),(412,0),
        (440,0),(455,11),(481,30),(507,57),(528,91),(545,135)]
FRONT = [(176,75),(181,23),(202,-2),(247,6),(357,19),(414,6),(461,0),
         (498,1),(504,7),(563,10),(632,23),(666,38),(694,61)]
DOOR = [(172,57),(183,22),(223,16),(263,13),(327,0),(375,11),(476,24),
        (522,5),(552,3),(657,1),(741,12),(796,33),(821,56)]
INLET = [(174,98),(179,49),(208,22),(269,14),(337,4),(382,2),(489,8),
         (531,-2),(569,0),(699,4),(809,10),(859,34),(888,61)]
REAR = [(249,187),(262,102),(286,57),(351,25),(440,4),(502,3),(529,12),
        (543,64),(590,75),(687,73),(809,90),(887,111),(915,160)]


def cage():
    bottom = sweep(RIM,[(0,BEAK),(3,BEAK),(6,FRONT),(7,FRONT),(10,DOOR),
                        (15,DOOR),(18,INLET),(21,INLET),(24,REAR),(28,REAR)])
    k = np.arange(29)
    def row(table):
        return CubicSpline([p[0] for p in table],rail([p[1:] for p in table]),bc_type='natural')(k)
    # Centre of the rear screen turns forward by half a metre in the
    # last six stations. The screen sits ahead of the aft axle line.
    foot = row([(0,1084,0,864),(2,1047,375,861),(4,920,677,837),
                (5,806,754,830),(7,608,789,835),(10,307,801,845),
                (14,-184,797,861),(17,-567,787,878),(19,-845,765,894),
                (21,-1123,723,907),(22,-1279,674,912),(23,-1285,604,913),
                (24,-1018,540,893),(25,-874,456,878),(26,-838,326,868),
                (27,-834,176,861),(28,-828,0,858)])
    targa = row([(0,318,0,1241),(2,297,282,1235),(4,228,531,1220),
                 (5,162,580,1211),(7,56,605,1215),(10,-89,610,1221),
                 (14,-296,609,1219),(17,-471,605,1208),(20,-622,595,1189),
                 (22,-699,564,1175),(24,-746,463,1170),(26,-755,263,1170),
                 (28,-756,0,1171)])
    # Finish the top of each wing independently of the lid between them.
    e = bottom[:,-1]
    e[5:23,1] = [644,704,736,757,770,787,802,813,824,
                 831,843,852,860,873,886,896,903,904]
    e[5:23,0] = [703,810,856,873,853,840,832,827,826,
                 826,831,838,849,861,868,861,842,811]
    for j in (1,2):
        bottom[5:23,-1-j,1] = e[5:23,1]-[0,26,69][j]
        bottom[5:23,-1-j,0] = e[5:23,0]+j*14
    decks = []
    for t in (.11,.36,.66,.91):
        p = e+t*(foot-e)
        z = p[:,2]
        front = fade(533,1070,z)
        p[:,1] = p[:,1]*(1-front)+front*(864-(z-1084)*.231-.000096*(z-1084)**2+
                                          16*bell((z-1421)/330))
        # Flat rear lid with a shallow rain gutter under the rear light.
        p[:,1] += 11*fade(-794,-1624,z)*np.sin(t*np.pi)
        p[:,1] += 5*fade(6,12,k)*fade(21,17,k)*np.sin(t*np.pi)
        decks.append(p)
    posts = []
    for t in (0,.08,.28,.66,.88,1):
        p = foot+t*(targa-foot)
        r = 4*t*(1-t)
        p += xyz(19*r*fade(2,7,k)*fade(26,22,k),5*r,
                 r*(18*fade(8,3,k)-15*fade(22,25,k)))
        posts.append(p)
    roof = []
    middle = np.interp(k,[0,4,9,16,23,28],[246,142,-33,-360,-623,-706])
    for t in (.91,.69,.34,0):
        z = middle+t*(targa[:,2]-middle)
        high = 1287-.000184*(z+143)**2-.00000024*np.maximum(0,-z-237)**3
        roof.append(xyz(targa[:,0]*t,high+t**2.5*(targa[:,1]-high),z))
    return np.concatenate([bottom,np.stack(decks+posts+roof,1)],1)


def press(p,u,v):
    x,y,z = p.T
    side = fade(609,819,x)
    # One rising crease flows from the amber marker to the engine scoop.
    h = 536-.047*z
    x += side*(6*bell((y-h)/29)-9*bell((y-441)/54)*fade(894,461,abs(z)))
    for axle,r in [(1240,942),(-1240,952)]:
        d = np.hypot(z-axle,np.maximum(0,y-336))-353
        strength = fade(221,8,d)*fade(786,685,y)*fade(13.5,10,v)
        x += side*strength*(r-12*fade(5,37,d)-.155*np.maximum(d,0)-x)
    y += 14*fade(1127,1418,z)*fade(2074,1796,z)*fade(456,535,y)*bell((x-548)/143)
    # Lift the short rear deck under the bridge.
    y += 20*fade(-1570,-2013,z)*fade(757,891,y)
    y += 58*fade(-1359,-1748,z)*fade(479,254,y)*fade(390,751,x)
    return p


def zones(p,uv):
    u,v = uv.T
    tag = np.where((v>12.5)&(p[:,1]>465),2,np.where((u>5)&(u<23),1,0))
    return tag,{0:{},1:dict(uv=graphics),2:dict(uv=deck_uv)}


def graphics(p,sign):
    # The factory strip passes through a blank band in the drawing between
    # the model name and the smaller engine designation.
    q = p.copy()
    band = np.interp(p[:,1],[210,364,428,476,509,552,584,718,811,905],
                     [200,329,399,443,450,457,469,611,776,905])
    q[:,1] += (band-p[:,1])*fade(-930,-635,p[:,2])
    return panel_uv(q,sign)


def cockpit(b):
    # Project on the OUTSIDE of the buttress on the quarter window, and
    # onto the recessed plane between the two buttresses for the rear light.
    x,y,z = b.sample.T
    u,v = b.grid.T
    s = b.view('quarter',lambda p,uv:p[:,[2,1]],(x>545)&(u<22)&(v>16.62))
    q = loop([(761,854),(-392,886),(-332,1191),(-95,1200),(99,1186),
              (235,1146),(448,1038),(650,924)], [29,19,24,51,60,78,64,43])
    window(s,q,rubber=17)
    vent = loop([(-454,891),(-1092,929),(-989,1003),(-788,1114),(-602,1171),
                 (-387,1191)],[17,56,39,65,58,22])
    window(s,vent,rubber=25)
    planar(s,loop([(-462,888),(-385,884),(-327,1195),(-394,1196)],11),2,'black_gloss')
    gill = loop([(-918,929),(-1088,936),(-1078,960),(-938,1030)],24)
    planar(s,gill,1,'black_plastic')
    for j in range(4):
        a = np.linspace(-946,-1071+j*31,14)
        b.m.tube(s(np.c_[a,951+j*17+a*0],5),4,'steel',mirror=True)
    front = screen(b,1,1049,.48)
    pane = loop([(-716,951),(-660,888),(0,857),(660,888),(716,951),
                 (616,1428),(582,1546),(513,1583),(0,1599),(-513,1583),
                 (-582,1546),(-616,1428)],55)
    window(front,pane,front=True,mirror=False,rubber=17,drop=3)
    wipers(front,[(-617,931),(-74,944)],553)
    rear = b.view('inset',lambda p,uv:p[:,[0,1]],(u>23.1)&(v>16.63)&(v<22.5))
    rear.reverse = -1
    pane = loop([(-537,968),(-475,935),(0,910),(475,935),(537,968),
                 (497,1118),(401,1145),(0,1150),(-401,1145),(-497,1118)],36)
    window(rear,pane,mirror=False,rubber=17)
    defrost(rear,np.arange(957,1133,26),lambda h:472)
    # Separate dark T-bar panels with a polished metal rail at the joint.
    roof = b.view('roof',lambda p,uv:p[:,[0,2]],(y>1150)&(v>21))
    q = loop([(57,-552),(420,-535),(549,-479),(557,69),(523,134),
              (317,192),(57,209)],[23,68,31,34,32,63,18])
    window(roof,q,rubber=14,drop=3)
    seam(s,[(-418,884),(-359,1191)],1.9,offset=4)
    car = b.m.car
    fit(car,b,front,(857,1598,(701,958)),(-852,842),eye_drop=235,pad_back=0,
        seat_z=-221,rear_view=(14,1168,332,209))
    # Place the caps directly on the slotted twin arms of the original
    # two-spoke wheel. The matching badge on the fuse panel is stationary.
    x,y,z = car.p.T
    buttons = (car.raw[:,18]==car.bone['steer'])&(car.raw[:,17]==car.material['red'])
    z[buttons] += .012
    y[buttons] -= .003*np.sign(y[buttons])
    pivot = car.s['steering']['at']
    pivot[2] = round(pivot[2]-.018,5)
    cockpit_badges(car,wheel=('yellow',15.0,45),
                   dash=('black_gloss',[-345.8,748.7,482.4],92,17))
    # Retain both edges of the bezel as the display moves inboard
    # to clear the wheel rim. Leave the round tachometer in place.
    case = ((car.raw[:,17]==car.material['black_plastic'])&(x>.25)&(x<.403)&
            (y>.855)&(y<.916)&(z>.42)&(z<.438))
    readout = case|(car.raw[:,17]==car.material['gauge'])
    x[readout] += .092*(.396-x[readout])
    y[readout] -= .005
    # Shift the entire timing unit inboard, including its little foot.
    box = (car.raw[:,17]==car.material['black_plastic'])&(x<-.221)&(y>.85)&(z>.2)
    timer = box|(car.raw[:,17]==car.material['trip'])
    x[timer] += .160
    # Advance the three gauge rims and the matching needles just clear
    # of the plane of the brushed metal panel beneath them.
    small = ((car.raw[:,18]==0)&(x>-.076)&(x<.219)&(y>.784)&
             (y<.85)&(z>.43)&np.isin(car.raw[:,17],[car.material['red'],car.material['black_gloss']]))
    z[small] -= .006
    # Close the mirror mount across the whole leading edge of the glass.
    foot = loop([(799,837),(539,844),(551,940),(651,944)],13)
    bead(s,foot,[(0,-26),(-1,-12),(0,4)],'black_plastic')
    planar(s,foot,4,'black_plastic',pitch=11)
    planar(s,foot,-26,'lining',inside=True)
    t = steps(37)[:-1]*np.pi*2
    rim = np.c_[np.cos(t),np.sin(t)]
    rim = np.sign(rim)*abs(rim)**.72*[103,52]
    rim[:,1] += .05*rim[:,0]
    cast_mirror(s,[642,886],[927,938,585],rim,
                [(.32,97),(.52,88),(.793,71),(.927,48),(.99,18),(1,-5),(.945,-28)],
                arm='paint',yaw=.29)


def lampdoors(b):
    from fittings import Hinge
    car,m = b.m.car,b.m
    top = b.above(1,1111)
    # Tapered rear-hinged lids. A black folded return on the bonnet side
    # surrounds the moving cover, whose crown follows the actual bonnet.
    ring = loop([(393,1429),(676,1429),(695,1742),(364,1796)],12,12)
    top.cut(ring)
    p = top(np.vstack([ring,ring[0]]))
    m.grid(np.stack([p,p-[0,19,0],p-[0,187,0]],1),'lamp_black',mirror=True,shade=[90,45,19])
    m.box([530,490,1608],[352,22,409],'black_plastic',mirror=True)
    shaft = Hinge(car,[0,top([531,1429])[1]-4,1429],.467)
    lid = inset(ring,5.3)
    planar(top,lid,1,'paint',pitch=18,front=True,uv=deck_uv)
    p = top(np.vstack([lid,lid[0]]),1)
    # The painted skin turns down into the return. Start the folded
    # dark steel below it to keep a gap after distance simplification.
    m.grid(np.stack([p,p-[0,4,0]],1),mirror=True,front=True,uv=deck_uv)
    inner_lip = p-xyz(0,10,8*fade(1555,1718,p[:,2]))
    inner_lip[:,0] = 530+(inner_lip[:,0]-530)*.965
    m.grid(np.stack([p-[0,4,0],p-[0,7,0],inner_lip],1),'black_gloss',mirror=True)
    shaft.raise_lids()
    # The cheeks taper to zero at the hinge. Set the lamp face back
    # from the leading edge, so it travels through the opening unhindered.
    edge = shaft.opened(p)
    depth = np.clip((p[:,2]-1434)/289,0,1)
    q = edge-xyz(0,depth*149+9,depth*35)
    # Recess the front wall behind the reflectors, leaving the leading
    # lip inside the painted lid at every angle.
    rebate = fade(1662,1719,p[:,2])
    inner = edge-xyz(0,depth*13+7,57*rebate)
    q -= xyz(0,0,35*rebate)
    # The mouth of the well is narrower at the hinge. Tuck both moving
    # cheeks inboard of the folded steel throughout the 26.8 degree sweep.
    cheeks = np.stack([edge-[0,7,0],inner,q],1)
    cheeks[...,0] = 530+(cheeks[...,0]-530)*.9375
    m.grid(cheeks,'black_plastic',mirror=True)
    m.grid(np.stack([edge-[0,7,0],cheeks[:,0]],1),'black_gloss',mirror=True)
    nose = shaft.opened(top([529,1762]))
    light = Plane(m,nose-[0,78,13],[1,0,-.165],[0,1,-.04])
    lamp = rect(0,0,284,132,19)
    bead(light,lamp,[(0,-57),(1,-3),(6,2),(11,3),(16,-1),(20,-24)],'black_gloss')
    planar(light,inset(lamp,8),-25,'lamp_black')
    optic(light,0,0,123,54,4,.32,sides=48)
    planar(light,inset(lamp,14),0,'lens',pitch=12)
    slats(light,-37,37,np.arange(-87,93,13),1,1.5,'lens',vertical=True)
    shaft.attach(light.base)


def vents(b):
    # Two throat openings in the rear fender behind a deeply scalloped door.
    s,m = b.side(),b.m
    q = loop([(-514,407),(-744,411),(-849,537),(-820,567),
              (-533,558),(-492,516)], [30,39,49,12,24,32])
    bezel(s,q,107,radius=17,inside='black_plastic')
    lattice(s,inset(q,18),-80,20,1.3)
    strip = loop([(-479,463),(-791,469),(-821,500),(-498,496)],12)
    bead(s,strip,[(0,-61),(1,0),(5,5),(9,6)],'paint')
    planar(s,inset(strip,8),6,'paint')
    seam(s,[(766,859),(806,746),(853,554),(846,333),(801,243),
            (-311,242),(-409,355),(-469,568),(-418,884)],bend=52)
    latch = rect(-303,751,167,61,28)
    bezel(s,latch,19,radius=9)
    bead(s,latch,[(11,-7),(14,-11)],'paint')
    pull = rect(-303,762,141,25,11)
    planar(s,pull,5,'paint')
    bead(s,pull,[(0,-11),(1,3),(5,6)],'paint')
    seam(s,[(-968,751),(-972,864),(-814,860),(-816,745)],2.3,25,closed=True,mirror=False)
    z = np.linspace(-968,909,178)
    h = 546-.047*z
    # Terminate the moulding at the edge of the rear wheel opening.
    keep = ((abs(z)-1240)**2+(h-336)**2>363**2)
    z,h = z[keep],h[keep]
    profile = [(-12,0),(-9,6),(5,8),(13,5),(15,-1)]
    m.grid(np.stack([s(np.c_[z,h+a],d) for a,d in profile],1),
           'black_gloss',mirror=True,cap=True)
    # Vented cover to the transverse engine rather than a second cabin.
    x,y,z = b.sample.T
    grate = b.view('motor',lambda p,uv:p[:,[0,2]],
                   (b.grid[:,1]<17.1)&(y>780)&(z<-780)&(x<619))
    panel = loop([(71,-1377),(356,-1381),(407,-1075),(333,-999),
                  (101,-998)],33)
    bezel(grate,panel,58,radius=14)
    for k in range(10):
        z = -1345+k*34
        x = np.linspace(95,347+k,19)
        p = grate(np.c_[x,x*0+z],5)
        m.grid(np.stack([p+[0,h,w] for w,h in
                         [(-19,-24),(1,2),(7,3),(14,1),(14,-5)]],1),'black_gloss',mirror=True)
    seam(grate,[(0,-1498),(438,-1498),(471,-1030),(383,-955),(0,-918)],bend=39)


def nose(b):
    front = b.end(1)
    # Amber lamps are set into the wraparound rubbing strip. No radiator
    # grille above the rub line on this mid-engine car.
    q = loop([(392,411),(421,483),(702,500),(977,505),(986,468),
              (766,460),(704,414)],14,12)
    bezel(front,q,42,radius=6)
    for x,w,y in [(502,65,448),(644,69,454),(828,72,482)]:
        optic(front,x,y,w,24 if x<710 else 14,12,.48,'gold')
    planar(front,inset(q,6),-3,'lens_orange',pitch=17)
    throat = loop([(-644,264),(-587,373),(-229,365),(0,371),(229,365),
                   (587,373),(644,264),(529,212),(-529,212)],49)
    bezel(front,throat,100,False,16,inside='black_plastic')
    lattice(front,inset(throat,21),-64,28,2,False)
    slats(front,-499,499,[279],-31,10,'paint',False)
    slats(front,222,353,[98,290],-41,5,vertical=True)
    fog = rect(498,289,191,97,32)
    bead(front,fog,[(0,-46),(2,-9),(6,-3),(13,-3),(18,-19)],'black_gloss')
    optic(front,498,289,83,41,9,.5,'chrome')
    planar(front,inset(fog,12),-2,'lens')
    mark(front,'crest',0,508,73,55,7,'chrome')
    seam(front,[(727,418),(765,453),(808,457),(965,463),(1184,474)],bend=26)
    top = b.above(1,703)
    seam(top,[(0,1925),(303,1906),(332,1823),(372,1424),(682,1407),
              (722,1140),(774,937),(617,1050),(246,1122),(0,1161)],bend=24)


def transom(b):
    back,m = b.end(-1),b.m
    # Wide full-width lamp panel with paired red lenses, amber corners
    # and a dark centre deep enough to hold the reverse lamp lenses.
    strip = loop([(-998,589),(-918,734),(-663,769),(-314,771),
                  (314,771),(663,769),(918,734),(998,589)],46)
    bezel(back,strip,65,False,9,inside='lamp_black')
    bead(back,strip,[(9,-13),(13,-6),(18,-7),(23,-30)],'black_gloss',False)
    # Warm incandescent chambers sit behind one continuous smoked cover.
    for x,w,mat in [(406,191,'emit_tail'),(626,207,'emit_brake')]:
        pocket = rect(x,676,w,126,37,11)
        bead(back,pocket,[(0,-46),(2,-24),(7,-11),(14,-16)],'red')
        planar(back,inset(pocket,13),-13,mat,pitch=13)
        slats(back,x-w*.42,x+w*.42,np.arange(636,721,11),-5,1.6,'lens_red')
    red = loop([(293,603),(290,756),(651,754),(749,742),(762,607)],15)
    planar(back,red,-2,'lens_red',pitch=19)
    amber = loop([(769,609),(757,743),(892,716),(974,606)],20)
    optic(back,837,669,65,43,9,.64,'gold')
    planar(back,amber,-4,'lens_orange')
    rev = rect(233,677,83,133,12)
    optic(back,233,677,35,55,11,.43,'alu')
    planar(back,rev,-3,'lens')
    centre = rect(0,679,359,148,19)
    planar(back,centre,-7,'black_gloss',False)
    mark(back,'model',0,681,252,46,5,'alu')
    mark(back,'crest',0,844,61,53,5)
    plate = loop([(-284,278),(-261,476),(261,476),(284,278)],18)
    bezel(back,plate,84,False,17)
    plate = Plane(m,[0,377,-2071],[1,0,0],[0,1,.04])
    register(plate,0,0,435,127)
    seam(back,[(0,558),(798,561),(972,582),(1349,595)],bend=40)
    # The boot opens independently of the engine cover. Its rear edge
    # follows the upper edge of the light bar.
    lid = b.above(-1,1332)
    seam(lid,[(0,-1535),(436,-1535),(568,-1561),(615,-1772),
              (605,-1914),(574,-1947)],bend=39)
    joint(b,[(lid,574,-1947),(back,595,875),(back,607,783)],2.5)
    seam(back,[(0,783),(321,782),(607,783)],r=2.2,bend=29)
    for x in (-595,595):
        tip(m.car,x,248,-2075,48)
    # The raised trailing lip rolls over and dives into the tips of the
    # quarters. The deck remains open under the whole middle of the blade.
    p = loop([(-91,10),(-95,18),(-61,24),(41,13),(95,-10),
              (103,-24),(66,-29),(-87,-14)],10,11)
    z,y = np.vstack([p,p[0]]).T
    t = np.linspace(-1,1,93)[:,None]
    edge = abs(t)**6
    factor = 1+.47*edge
    m.grid(xyz(764*t,1063+y*factor-156*edge,-1980+z*factor+134*edge),
           'paint',cap=True,flip=True,shade=240)
    # The outer roll meets the fender via a moulded foot rather than a
    # separate stanchion. Feet broaden towards the pressure side.
    a = loop([(-17,-67),(19,-44),(33,105),(-14,117),(-46,86)],24,14)
    dx,dz = np.vstack([a,a[0]]).T
    m.grid(np.stack([xyz(x+dx*k,h,z+dz*k) for x,h,z,k in
                     [(718,873,-1854,1.19),(721,920,-1863,1.08),
                      (728,953,-1888,.87),(703,982,-1912,.71),(672,1009,-1926,.58)]],1),
           mirror=True,cap=True,flip=True)
    x = np.linspace(27,251,26)
    m.tube(xyz(x,1060,-2075),6,'emit_brake',mirror=True)
    m.tube(xyz(x,1060,-2077),7,'lens_red',mirror=True)


def trim(b):
    valance(b,0,6.315,[(-82,11),(-47,-58),(27,-54),(37,-43),(19,-24),
                       (12,4),(-82,11)],taper=19,square=True,shade=[78,123,202,245,209,116,78])
    valance(b,9.873,17.21,[(-92,0),(-70,-50),(1,-53),(15,-46),
                           (13,-37),(10,1),(-92,0)],taper=8,square=True,shade=[77,119,155,227,245,159,77])
    valance(b,20.855,28,[(-87,6),(-39,-30),(10,-30),(13,-22),
                         (5,8),(-87,6)],taper=5,shade=128,square=True)
    for end,width in [(881,942),(-881,952)]:
        b.m.box([width-87,191,end],[174,111,12],'rubber',shade=64,mirror=True)
    b.m.box([843,183,1605],[181,109,14],'rubber',shade=64,mirror=True)
    b.m.box([839,233,-1621],[175,65,21],'rubber',shade=64,mirror=True)
    x = np.linspace(-697,697,48)
    b.m.grid(np.stack([xyz(x,h,z+x*x*.00018) for h,z in
                       [(143,-1210),(138,-1635),(177,-1878),(236,-2063),(311,-2002)]],1),
             'carbon',shade=97)
    floorpan(b.m.car,601,1860,-1501)


def build(car):
    b = Patch(car.mesh,cage(),press,33)
    for z in [1240,-1240]:
        wheel_opening(b.side(),arch(z,336,355,353,2.1,7))
    cockpit(b)
    lampdoors(b)
    nose(b)
    vents(b)
    transom(b)
    trim(b)
    b.draw(zones)
    measure(car,b,1087)
