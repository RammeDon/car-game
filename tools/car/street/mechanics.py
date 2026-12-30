"""Street running gear. Axes are forward, left, up. Rim, rotor and tyre
turn together, while the caliper stays fixed to the hub."""
import json
from math import pi
import bpy
import numpy as np
from carlib import Soup, add, box, cat, extrude, fix, lathe, smooth, tube
from kit import lettering, relief
from fontTools.pens.basePen import BasePen
from fontTools.svgLib.path import parse_path
from shapely.geometry import Polygon

def batch(parts):
    """Combine large runs of identical fasteners with one allocation."""
    parts = list(parts)
    return Soup(*(np.concatenate([getattr(q, key) for q in parts]) for key in ('P', 'N', 'U')))

def around(part, count, offset=0):
    return batch(part.rot('y', offset + i*360/count) for i in range(count))

def assembly(name, parts):
    """One bone per glTF node. Keep each metal finish in a separate primitive."""
    bpy.ops.object.select_all(action='DESELECT')
    for i, (mat, q) in enumerate(parts):
        part = add(name if i == 0 else f'{name}_detail{i}', q, mat, tol=2e-5)
        part.select_set(True)
        if i == 0:
            bpy.context.view_layer.objects.active = part
    bpy.ops.object.join()

def linear(hx):
    return [round((int(hx[i:i+2],16)/255)**2.2,4) for i in (0,2,4)]

class Enamel(BasePen):
    """Turn the exact neon maker's mark into a physical relief."""
    def __init__(self):
        super().__init__(None)
        self.shape = Polygon()
    def _moveTo(self, p): self.q = [p]
    def _lineTo(self, p): self.q.append(p)
    def _curveToOne(self, a, b, c):
        start = self.q[-1]
        for t in np.linspace(.125, 1, 8):
            self.q.append(tuple((1-t)**3*start[i]+3*t*(1-t)**2*a[i]+3*t*t*(1-t)*b[i]+t**3*c[i] for i in (0,1)))
    def _closePath(self):
        if len(self.q)>2:
            self.shape = self.shape.symmetric_difference(Polygon(self.q).buffer(0))

def emblem(mark):
    data = {**json.load(open('src/game/streetart.json')),**json.load(open('src/game/brandart.json'))}
    pen = Enamel()
    parse_path(data[mark.lower()]['emblem'], pen)
    shape = pen.shape.simplify(1.0, preserve_topology=True)
    path = lambda q: np.array(q.coords)[:-1]*[.0005,-.0005]
    pieces = list(shape.geoms) if hasattr(shape, 'geoms') else [shape]
    return relief([(path(p.exterior), [path(h) for h in p.interiors]) for p in pieces],.0018,.00012)

def sidewall(text, height, radius, width, angle):
    logo = relief(lettering(text,height,'barlow-condensed-800.ttf',.08,.085,2),.0008,.0001)
    keep = (logo.N[...,2]>.9).all(1)
    logo = Soup(logo.P[keep],logo.N[keep],logo.U[keep])
    a = angle+logo.P[...,0]/radius
    r = radius+logo.P[...,1]
    pts = np.stack([-np.sin(a)*r,np.full_like(r,width+.0006),np.cos(a)*r],-1)
    return fix(Soup(pts,np.tile([0,1.,0],(len(logo),3,1)),logo.U))

def tyres(R, width, bead):
    # The street carcass carries two side ribs, moulding rings, an inset bead,
    # four rain channels and directional shoulder blocks. The "streetTread"
    # flag keeps this profile intact when the game deforms a loaded tyre.
    W = width
    mid = (bead+R-.024)/2
    side = [(bead-.013,W*.76),(bead-.005,W*.882),(bead+.002,W*.937),
            (bead+.007,W*.945),(bead+.011,W*.98),(bead+.014,W),
            (R-.034,W),(R-.029,W*.979),(R-.021,W*.94),(R-.008,W*.86)]
    tread = [(R-.006,-W*.82)]
    for x in (-.57,-.185,.185,.57):
        tread += [(R-.003,W*x-.005),(R-.01,W*x-.004),(R-.01,W*x+.004),(R-.003,W*x+.005)]
    profile = [(r,-y) for r,y in side]+tread+[(R-.006,W*.82)]+side[::-1]
    rings = [lathe([(r-.001,W-.0007),(r-.0005,W+.0007),(r+.0005,W+.0012),(r+.001,W-.0007)],92)
             for r in (bead+.014,R-.035)]
    shoulder = extrude([(R-.023,-.010),(R-.003,-.017),(R-.002,.014),(R-.021,.019)],W*.75,W*.925,.001)
    band = around(shoulder,48)
    tyre = cat(lathe(profile,96),*rings,band,band.mirror().rot('y',3.75))
    add('tyre',tyre,'rubber',lambda p,n,u: np.stack([np.zeros(len(p)),np.clip((np.hypot(p[:,0],p[:,2])-bead)/(R-bead),0,1)],1))
    aspect = 5*round((R-bead+.006)/(2*W)*20)
    marking = f'{10*round(200*W-.5)+5}/{aspect} ZR{round((bead-.006)/.0127)}'
    letters = cat(sidewall('GRUS SPORT',.0175,mid,W,0),sidewall(marking,.012,mid,W,pi),
                  sidewall('RADIAL',.007,mid,W,pi*.5),sidewall('TUBELESS',.007,mid,W,pi*1.5))
    return letters

def forged(n, k, s, badge):
    """The centre sits inboard of the lip. Three patterns use split forgings,
    tapering turbine blades and broad relieved muscle spokes respectively."""
    R, W = s['tyreRadius'],s['tyreWidth']*.5
    # Outside radius includes the 6 mm rolled edge. Leave enough rubber
    # above the alloy for a 1990s 15–18 inch wheel and its shoulder.
    inch = {70:16,71:17,72:18,73:16,74:17,75:17,76:17,77:18,
            78:16,79:16,80:18,81:17,82:16,83:16,84:17,
            86:15,87:18,88:18}[n]
    bead = inch*.0127+.006
    letters = tyres(R,W,bead)
    face = W-.027
    depth = (.020 if n in (71,72,78,79,80,86,88) else .009)
    lip = W-.003
    end = bead-.019
    barrel = lathe([(bead-.009,-W*.92),(bead,-W*.94),(bead+.002,-W*.87),
                    (bead-.003,-W*.7),(bead-.004,lip-.012),(bead,lip-.003),
                    (bead-.003,lip),(bead-.008,lip),(bead-.011,lip-.003),
                    (end+.006,lip-.011),(end+.004,lip-.013-depth),(end,lip-.021-depth),
                    (end-.006,lip-.029-depth),(end-.017,.018),(end-.016,-W*.6),
                    (end,-W*.85),(bead-.009,-W*.92)],80)
    diamond = lathe([(bead-.011,lip-.003),(bead-.008,lip+.001),(bead-.003,lip+.001),
                     (bead+.002,lip-.002),(bead+.002,lip-.006),(bead-.003,lip-.004)],96)
    hub = lathe([(0,face),(.034,face),(.037,face-.003),(.055,face-.003),(.063,face),
                 (.072,face),(.078,face-.007),(.078,face-.017),(.063,.043),
                 (.045,.034),(.018,.034),(0,.035)],48)
    def forged_blade(polygon):
        q = extrude(polygon,-.019,.005,.0032)
        r = np.hypot(q.P[...,0],q.P[...,2])
        rise = smooth(.062,end,r)
        p = q.P.copy()
        p[...,1] += face+(lip-.016-depth-face)*rise+.008*np.sin(rise*pi)
        return Soup(p,q.N,q.U)
    count=k.spokes
    if n in (72,78,84,88):
        branch = forged_blade([(.049,-.003),(.094,-.004),(.153,.017),(end+.006,.032),
                               (end+.008,.058),(.158,.039),(.098,.021),(.054,.021)])
        split = cat(branch,branch.scale(1,1,-1))
        pattern = around(split,count//2,8)
    elif n==87:
        # Broad forged six-spokes with a flat, angled outer shoulder.
        spoke = forged_blade([(.050,-.017),(.105,-.023),(end-.015,-.017),
                             (end+.006,-.030),(end+.009,.024),(end-.022,.022),
                             (.105,.029),(.05,.022)])
        pattern = around(spoke,count,30)
    elif n in (75,76,77,79,80,86):
        shoulder = .039 if count<=5 else .028
        relief_spoke = forged_blade([(.043,-.022),(.08,-.027),(.115,-.019),
                                  (end+.008,-shoulder),(end+.007,shoulder),(.115,.019),
                                  (.08,.027),(.043,.022)])
        pattern = around(relief_spoke,count,90)
    else:
        sweep = 1 if n%2 else -1
        spoke = forged_blade([(.048,-.014),(.079,-.020),(.145,-.009),(end+.009,-.010),
                              (end+.008,.026),(.136,.019),(.086,.024),(.046,.016)])
        pattern = around(spoke.scale(1,1,sweep),count,17)
    bowl = lathe([(.068,face+.0003),(.064,face+.0006),(.062,face-.0008)],60)
    # Recessed bores, tapered seats, hex wheel nuts and a separate centre cap.
    lugs=4 if n in (70,74,79,82,86) else 5
    def lug(q): return around(q.move(.050,0,0),lugs,19)
    holes = lug(lathe([(0,face+.005),(.012,face+.005),(.0147,face+.003),(.016,face-.005)],18))
    seats = lug(lathe([(.009,face+.006),(.0127,face+.006),(.0139,face+.003),(.013,face+.002)],16))
    nuts = lug(lathe([(0,face+.0155),(.008,face+.0155),(.0102,face+.013),(.0102,face+.004)],6))
    tools = lug(lathe([(0,face+.0164),(.0055,face+.0164),(.006,face+.015)],6))
    cap = lathe([(0,face+.009),(.025,face+.009),(.028,face+.006),(.030,face-.003)],44)
    bright = lathe([(.028,face+.008),(.030,face+.010),(.032,face+.009),(.033,face)],44)
    crest = badge.scale(.446).rot('x',-90).move(0,face+.0092)
    bolts = around(lathe([(0,lip-.005),(.0038,lip-.005),(.0045,lip-.007),(.0045,lip-.023)],6).move(end+.007),32,3.8)
    stem = tube([(0,lip-.019,-end-.004),(0,lip-.004,-end+.012)],.0042,9).rot('y',36)
    cap_valve = tube([(0,lip-.007,-end+.009),(0,lip+.001,-end+.016)],.0048,8).rot('y',36)
    assembly('rim',[('street_alloy',cat(barrel,hub,pattern)),('chrome',cat(diamond,bowl,bright,crest,cap_valve)),
                    ('black_gloss',cat(holes,cap,stem,tools)),('steel',cat(seats,bolts)),('sidewall_ink',letters)])
    add('nuts',nuts,'gold' if n in (72,75,77,79,81) else 'steel')
    s['materials']['street_alloy']=dict(color=linear(k.rim),roughness=.28,metalness=.83)
    s['materials']['sidewall_ink']=dict(color=[.205,.204,.197],roughness=.81,metalness=.02)
    brakes(n, end, face)

def brakes(n, edge, face):
    r = edge-.028
    # Twin friction rings, directional cooling vanes, offset drilled faces,
    # floating bobbins, then a six-piston caliper with external bridge bolts.
    wheel = lathe([(.084,.038),(r-.001,.038),(r,.036),(r,.029),(r-.002,.028),(.084,.028)],68)
    hat = lathe([(0,.041),(.077,.041),(.082,.038),(.091,.036),(.092,.020),(.078,.008),(.040,.004)],46)
    vane = around(box(r-.013,.0225,0,.025,.013,.003),44)
    add('disc',cat(wheel,wheel.move(y=-.021),vane,hat),'steel')
    hole = lathe([(0,.039),(.0032,.039),(.0037,.037)],7)
    perforations=around(cat(*(hole.move(r-.010-i*.014).rot('y',2.4*i) for i in range(4))),30)
    ring=lathe([(0,.0395),(.006,.0395),(.006,.035)],10).move(.089)
    bell=lathe([(.051,.042),(.078,.042),(.084,.040),(.087,.037)],42)
    assembly('disc_holes',[('black_plastic',cat(perforations,around(ring,12),bell)),
                           ('alu',around(hole.move(.089,.002),12))])
    side=face-.018
    frame=extrude([(r-.046,-.074),(r-.016,-.087),(r+.011,-.051),
                   (r+.014,.049),(r-.014,.086),(r-.050,.073)],.043,side,.006)
    frame=cat(frame,box(r+.006,.025,0,.016,.063,.071,.004),
              box(r-.019,-.005,0,.056,.013,.122,.005))
    pistons=cat(*(lathe([(0,side+.004),(.015,side+.004),(.019,side+.002),(.020,.043)],16).move(r-.022,0,x) for x in (-.046,0,.046)))
    pins=cat(*(lathe([(0,side+.004),(.004,side+.004),(.005,side)],6).move(r-.024,0,x) for x in (-.069,.069)))
    logo=relief(lettering('GRUS',.011,'barlow-condensed-800.ttf',.07,.08,2),.0009,.0001)
    logo=logo.rot('x',-90).rot('y',90).move(r-.012,side+.004,0)
    angle=163 if n%2 else 196
    assembly('caliper', [('yellow' if n in (73,76,78,81,83) else 'red',cat(frame,pistons).rot('y',angle)),
                         ('alu',cat(logo,pins).rot('y',angle))])
