"""Street press tools. Coordinates are metres forward, left, up.

The profiles act on the assembled panels, seals, glass and substructure.
A single continuous map keeps a shut line in register even when the sides
have different tessellations. Hub and steering assemblies stay in local space.
"""
from typing import NamedTuple
import numpy as np


class Profile(NamedTuple):
    # Signed station movements in mm. Positive x is towards the grille.
    crown: int     # peak of the roof
    waist: int     # base of side glass
    header: int    # A pillar at roof
    scuttle: int   # foot of windscreen
    cant: int      # C pillar at roof
    sail: int      # bottom of rear screen
    nose: int      # front overhang
    chin: int      # bonnet height at headlamps
    tail: int      # rear overhang
    deck: int      # boot lid height
    wrap: int      # round the corners in plan
    tuck: int      # inward return of the rockers
    camber: int    # transverse roof curvature


PROFILES = {
    #                              roof   wind      rear       nose     tail    section
    70: Profile( 80, -56,    22,  86,   131,-132,    70,-38,   65,-65,  86,36,23),
    71: Profile( 66, -46,    38,  14,   -45, -42,    46, -9,   56,-39,  48,29,25),
    72: Profile( 36, -65,   -53, -46,   114, -62,   -69,-45,  -63,-43,  76,42,29),
    73: Profile( 52, -64,  -158, 118,    59, -41,   145,-66,  113,-34, 157,58,39),
    74: Profile( 10, -48,   -32,  83,   153, -16,   107, -8,  101,-79, 107,34,32),
    75: Profile( 52, -81,   -80, 142,    77,-241,  -124,-43,  -99,-63, 117,57,38),
    76: Profile( 76, -67,   -42,  42,   -96, 142,  -164, 23, -215,-15,  73,47,25),
    77: Profile( 29, -79,  -107, -56,    82,-136,   -32,-69, -134,-52,  97,62,38),
    78: Profile( 40, -41,   -45,  54,    18, -52,    85,-47,   88,-14,  61,42,18),
    79: Profile( 34, -49,   -85,  55,    96,-170,    -5,-68,   92,-50, 106,48,26),
    80: Profile( 23, -49,  -104, -90,   122,  74,   -64,-28,  -74,-76, 158,54,47),
    81: Profile( 61, -58,   -34,  54,    82,-191,  -189,-43, -107,-63,  73,42,24),
    82: Profile( 24, -48,   -25,  65,    21, -23,    30,  8,   48,-41,  48,27,17),
    83: Profile( 43, -30,  -137, 165,   115,-135,   244,-73,  210,-57,  84,35,27),
    84: Profile( 30, -40,   -48, 110,   162, -50,   140,-47,  158,-98, 102,40,36),
    86: Profile( 32, -53,   -63,  89,    25, -77,    44,-15,   50,-55,  57,36,17),
    87: Profile(  9, -59,   -58, -66,    74, -90,    46,-34,   61,-30,  64,37,25),
    88: Profile(  12, -66,   -62, -20,    84, -77,    -9,-49,   12,-37,  99,45,43),
}

# The initial clearance at the top and the sides of each wheelhouse.
# Measured on the stamped parts before adding the street suspension.
# Front & rear crown heights, half openings, front & rear inset (mm).
WELLS = {
    70:(726,703,384,368, 5,15), 71:(736,719,396,379, 0, 0),
    72:(709,709,386,391, 9,18), 73:(782,745,384,368, 0, 0),
    74:(740,719,400,382,17,10), 75:(740,724,408,397,28,32),
    76:(752,733,415,396,34,37), 77:(774,755,428,401,25,19),
    78:(750,714,380,374,29,33), 79:(743,700,364,356,23,17),
    80:(760,758,390,388,31, 8), 81:(761,760,423,401,38,47),
    82:(728,688,409,369,29,28), 83:(720,704,385,370,23,35),
    84:(739,725,400,384,12,22), 86:(670,659,330,322,16,14),
    87:(688,677,369,364, 0, 0), 88:(683,677,361,358,27,27),
}


def ramp(a,b,x):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def bell(x):
    return np.exp(-x*x)


class Press:
    def __init__(self,n,s):
        self.n = n
        self.p = Profile(*(d*.001 for d in PROFILES[n]))
        self.wb = s['wheelbase']/2
        self.r = s['tyreRadius']
        self.height = s['height']

    def __call__(self,points):
        x,y,z = points.T
        p,n = self.p,self.n
        a = abs(y)
        side = ramp(.42,.77,a)
        dx = abs(x)-self.wb
        fore = ramp(self.wb+.265,self.wb+.94,x)
        aft = ramp(-self.wb-.245,-self.wb-.97,x)
        shoulder = ramp(.34,.84,z)
        glass = ramp(.86,self.height+.025,z)
        cabin = ramp(-2.20,-.61,x)*ramp(1.91,.54,x)
        front = ramp(-.49,.18,x)
        back = ramp(-.30,-1.03,x)
        top = ramp(.56,.94,z)

        # The roof, cowl and rear quarters have independent stations.
        # Bow the leading and trailing edges round the corners of the glass.
        roof = (p.crown - p.camber*(a/.64)**2)*glass
        belt = p.waist*shoulder*(1-glass)
        dz = (belt+roof)*cabin
        move = front*ramp(1.38,.66,x)*(p.header*glass+p.scuttle*(1-glass))
        move += back*ramp(-1.97,-1.34,x)*(p.cant*glass+p.sail*(1-glass))
        move += .031*(front-back)*bell((z-1.10)/.22)*(1-(a/.68)**2)
        X = x+move*top

        # Strake and plan view. A rounded nose and a separate return
        # under each bumper let the chin tuck behind the bumper crown.
        corner = (a/.91)**2.4
        sweep = ramp(.42,1.04,dx)
        direction = np.sign(x)
        X += p.nose*fore-p.tail*aft
        X -= direction*sweep*(p.wrap*corner+.030*ramp(.405,.16,z))
        dz += p.chin*ramp(.41,.70,z)*ramp(.68,2.01,x)
        dz += p.deck*ramp(.54,.91,z)*ramp(-.77,-1.88,x)
        # Crest above each wheel with a valley across the centre of the hood.
        wing = bell((a-.665)/.178)
        dz += ramp(.485,.78,z)*ramp(.53,1.3,x)*(
            (.023+.13*p.wrap)*wing-.009*bell(a/.43)-.029*corner)
        dz += .021*wing*bell((x+self.wb)/.48)*ramp(.60,.99,z)
        dz -= .028*corner*aft*shoulder

        # The flank rolls in underneath the door, then swells over each
        # wheel. Spread the lower shoulder while keeping the roof narrow.
        mid = bell((x+.10)/.89)
        under = ramp(.61,.20,z)
        tuck = p.tuck*under
        tuck += (.031+.32*p.tuck)*glass*ramp(-2,-1,x)
        tuck += .024*top*(1-glass)*mid
        tuck += .043*corner*sweep
        flute = .015*bell((z-.485+.044*x)/.164)
        crease = .012*bell((z-.748+.048*x)/.098)
        Y = a + side*((crease-flute)*mid-tuck)
        Y += .014*side*bell(dx/.46)*bell((z-.79)/.144)

        # Concentric press around the two axles. Only the outer shell and
        # its liners move. At the crown leave room for the static drop
        # and a visible reveal, with extra steering clearance at the front.
        h1,h2,w1,w2,i1,i2 = WELLS[n]
        h = np.where(x>0,h1,h2)*.001
        w = np.where(x>0,w1,w2)*.001
        inset = np.where(x>0,i1,i2)*.001
        rise = np.clip((z-.35)/(h-.35),0,1)
        radius = np.hypot(dx/w,rise)
        weight = ramp(.46,.79,a)*ramp(1.64,1.04,radius)*ramp(h+.156,h,z)
        # Keep the whole curve of the lip in the target arc. 73's original
        # returns were almost rectangular so pull in the two diagonals too.
        rear_clearance = .063 if n in (75,77,81) else .049
        crown = (2*self.r+np.where(x>0,.055,rear_clearance))-h
        clear = self.r+np.where(x>0,.047,.037)
        shrink = np.minimum(.995,clear/w)-1
        if n == 73:
            bend = .59*rise**2*(1-rise**2)
            shrink -= bend
            crown -= bend*.27
        if n == 86:
            weight *= ramp(1.54,1.35,x)
        X += weight*dx*direction*shrink
        dz += weight*(crown*rise-dz)
        Y += weight*(a-inset-Y)

        # Distinctive long sweeps and overhangs.
        if n in (73,74):
            dz -= .046*bell((x+1.21)/.57)*ramp(.85,1.22,z)
            Y -= .037*glass*side
            if n==73:
                dz -= .025*fore*bell((z-.48)/.25)
                X -= .061*fore*ramp(.49,.76,z)
        if n in (75,77):
            dz += .040*bell((x-1.32)/.64)*bell(a/.32)*ramp(.51,.81,z)
        if n in (83,84):
            # Three-door and long liftback. Lean the C-pillars forward.
            X += (.11 if n==84 else .119)*ramp(-.77,-1.55,x)*glass
            dz -= (.083 if n==84 else .048)*ramp(-.66,-1.69,x)*glass
        if n==83:
            dz -= .035*bell((x-1.32)/.44)*ramp(.68,.86,z)
            dz -= .028*ramp(-.55,-1.62,x)*top
            X += .049*fore
        if n in (80,88):
            dz += (.020 if n==80 else .025)*bell((x+1.03)/.49)*top
            dz -= .023*bell((x-.12)/.41)*glass
            Y -= .042*bell((x+.06)/.92)*side*top
        if n==80:
            dz += .061*bell((x-1.87)/.57)*wing*ramp(.36,.74,z)
            X -= .030*fore*bell((z-.73)/.2)
            Y += .010*side*bell((x+1.18)/.55)*bell((z-.87)/.148)
        if n==86:
            # The entire headlamp bucket and its mating hole translate
            # rigidly, preserving the pivot arc and the closed lid fit.
            keep = ramp(1.14,1.46,x)*ramp(.515,.67,z)*ramp(.819,.695,a)
            X += keep*(x+p.nose-X)
            Y += keep*(a-Y)
            dz += keep*(p.chin-dz)
        return np.stack((X,np.sign(y)*Y,z+dz),1)

    def finish(self,objects,s):
        """Stamp the assembled shell and transport the custom split normals.
        The cross products are the columns of the cofactor matrix. This
        preserves the analytic highlights across a curved panel even at a
        split in the UV chart. A negative determinant means a folded panel.
        """
        from export_ import HUB, LOOSE
        fixed = set(HUB+LOOSE) | {
            'seat_shell','seat_pad','seat_rails','hans','hans_pads','belts',
            'belt_metal','belt_turn','belt_box','badges','suitL','bootsL',
            'dash','gauge_face','gauge_box','trip_face','console','switches',
            'toggles','red_bits','levers','knobs','pedals','dials','dial_rims',
            'dial_needles',
        }
        # Dials and switches stay in the driver's frame. Only the leading
        # edge of the dash and its outer cheeks need to meet the new glass.
        if self.n not in (72,73,79,81,83,84,86):
            fixed.remove('dash')
        parts = {}
        for o in objects:
            if o.name in fixed or o.name.startswith(('helmet','visor','headL','head_')) and o.name.endswith('L'):
                continue
            p = np.empty((len(o.data.vertices),3),'f')
            if not len(p): continue
            o.data.vertices.foreach_get('co',p.ravel())
            parts[o] = p

        flip = np.array([-1.,1.,1.])
        points = np.concatenate(list(parts.values()))[:,[1,0,2]]*flip
        q = self(points)
        tangent = [(self(points+d)-q)/.00005 for d in np.eye(3)*.00005]
        basis = [np.cross(tangent[k-2],tangent[k-1]) for k in range(3)]
        if (basis[0]*tangent[0]).sum(1).min() <= 0 or not np.isfinite(q).all():
            raise ValueError(f'car{self.n}: folded panel')
        start = 0
        bounds = {}
        for obj,verts in parts.items():
            me = obj.data
            stop = start+len(verts)
            idx = np.empty(len(me.loops),'i')
            normals = np.empty((len(idx),3),'f')
            me.loops.foreach_get('vertex_index',idx)
            me.corner_normals.foreach_get('vector',normals.ravel())
            old = normals[:,[1,0,2]]*flip
            updated = sum(axis[start:stop][idx]*old[:,i:i+1] for i,axis in enumerate(basis))
            updated /= np.maximum(1e-12,np.linalg.norm(updated,axis=1,keepdims=True))
            pos = q[start:stop]
            if obj.name=='dash':
                base = points[start:stop]
                x,y,z = base.T
                edge = ramp(.52,.69,abs(y))
                cowl = ramp(.525,.737,x)
                blend = np.maximum(edge,cowl) * ramp(.69,.86,z)
                pos[:] = base + (pos-base)*blend[:,None]
                pos[:,1] -= .025*np.sign(y)*edge
                pos[:,2] -= .021*blend
                updated = old+(updated-old)*blend[idx,None]
            bounds[obj.name] = (pos.min(0),pos.max(0))
            verts[:] = pos[:,[1,0,2]]*[1,-1,1]
            me.vertices.foreach_set('co',verts.ravel())
            me.update()
            me.normals_split_custom_set((updated[:,[1,0,2]]*[1,-1,1]).tolist())
            start = stop

        def match(rows):
            return self(np.array(rows)[:,[2,0,1]])[:,[1,2,0]].round(5).tolist()

        for key in ('tailpipes','headlamps','touch','lower','cabin'):
            s[key] = match(s[key])
        if 'popups' in s:
            s['popups']['at'] = match([s['popups']['at']])[0]
        s['bonnetCam'] = match([s['bonnetCam']])[0]
        wind = bounds['glass_wind']
        previous = s['glass']['wind']
        s['wipers'] = [[x,round(float(z+wind[0][2]-previous['bottom']),5),length]
                       for x,z,length in s['wipers']]
        s['glass']['wind'] = dict(bottom=round(float(wind[0][2]),5),top=round(float(wind[1][2]),5))
        body = [bounds[k] for k in ('body','pillars','blisters','bumpers','chin_blade','blade','valance','airdam','skirt') if k in bounds]
        lo = np.min([a for a,b in body],0)
        hi = np.max([b for a,b in body],0)
        s.update(length=round(float(hi[0]-lo[0]),5),width=round(float(hi[1]-lo[1]),5),
                 height=round(float(hi[2]),5))
