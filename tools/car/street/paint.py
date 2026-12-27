"""Street-car paint booth. Run from the repository root with .cache/fonts populated.

    python tools/car/street/paint.py [70 ...]

Coordinates on the side drawings are in metres from the wheelbase midpoint,
positive towards the nose. Atlas positions on the other panels match build.py.
Alpha is a material channel, NOT transparency (see src/render/carskin.ts).
"""
import json
import math
import sys
from functools import lru_cache

from PIL import Image, ImageChops, ImageDraw, ImageFont
from fontTools.svgLib.path import parse_path
from fontTools.pens.basePen import BasePen

from styles import KITS, BUILDS, OUT, CREW_UV, DRIVER_UV

with open('src/game/streetart.json') as f:
    models = json.load(f)
with open('src/game/brandart.json') as f:
    makes = {**models, **json.load(f)}

SPORT = 'exo-2-900-italic'
BLOCK = 'barlow-condensed-800'
SLAB = 'alfa-slab-one-400'


def pigment(rgb, metal=64):
    return (*bytes.fromhex(rgb), metal)


INK = pigment('181c24')
BLACK = pigment('11131a')
SILVER = pigment('c9cccf', 239)
CHROME = pigment('ebeeef', 252)
WHITE = pigment('edece7')


def tint(a, b, weight):
    return tuple(round(x + (y - x) * weight) for x, y in zip(a, b))


class Sign(BasePen):
    """Rasterise the in-game marque and model artwork, preserving counters."""
    def __init__(self, width, logo):
        super().__init__(None)
        self.offset = 104 if logo else 5
        self.mask = Image.new('1', (int(width + 10) * 2, (208 if logo else 110) * 2))

    def _moveTo(self, p):
        self.q = [p]

    def _lineTo(self, p):
        self.q.append(p)

    def _curveToOne(self, a, b, c):
        start = self.q[-1]
        for j in range(1, 13):
            t = j / 12
            self.q.append(tuple((1-t)**3*start[i] + 3*t*(1-t)**2*a[i] + 3*t*t*(1-t)*b[i] + t**3*c[i] for i in (0, 1)))

    def _closePath(self):
        m = Image.new('1', self.mask.size)
        ImageDraw.Draw(m).polygon([(2*(self.offset+x), 2*(self.offset+y)) for x, y in self.q], 1)
        self.mask = ImageChops.logical_xor(m, self.mask)


@lru_cache(None)
def artwork(n, part):
    key = KITS[n].mark.lower()
    if part == 'crest':
        path, width = makes[key]['emblem'], 198
    else:
        word = makes[key]['word'] if part == 'maker' else models[key]['cars'][f'car{n}']
        path, width = word['d'], word['w']
    pen = Sign(width, part == 'crest')
    parse_path(path, pen)
    return pen.mask.crop(pen.mask.getbbox()).convert('L')


@lru_cache(None)
def lettering(name, value):
    font = ImageFont.truetype('.cache/fonts/' + name + '.ttf', 110)
    x, y, w, h = font.getbbox(value)
    mask = Image.new('L', (w - x, h - y))
    ImageDraw.Draw(mask).text((-x, -y), value, 255, font)
    return mask.crop(mask.getbbox())


def print_at(im, mask, centre, width, height, colour, *, bonnet=False, raised=False):
    m = mask.resize((int(width), int(height)), Image.Resampling.LANCZOS)
    if bonnet:  # Atlas +U is aft and +V points to the right of the driver.
        m = m.transpose(Image.Transpose.TRANSVERSE)
    x, y = round(centre[0] - m.width / 2), round(centre[1] - m.height / 2)
    if raised:
        im.paste(BLACK, (x + 2, y + 3), m)
        im.paste(CHROME, (x, y - 1), m)
    im.paste(colour, (x, y), m)


def hardware(im, n, s, pale):
    """Separate flat UVs for the registration plate, sunstrip and GT wing cheeks."""
    draw = ImageDraw.Draw(im)
    # 2.4:1 plate image stretches to about 4.4:1 on the body.
    ink, face = (pigment('122e28'), WHITE) if n < 75 else (WHITE, INK) if n < 80 else (BLACK, WHITE)
    draw.rectangle((74, 74, 518, 266), ink)
    draw.rounded_rectangle((83, 85, 509, 255), radius=9, fill=face)
    draw.rounded_rectangle((89, 92, 503, 248), radius=7, outline=ink, width=3)
    if n >= 80:
        draw.rectangle((91, 94, 139, 246), pigment('253a78'))
        for i in range(12):
            t = i * math.pi / 6
            x, y = 115 + 16 * math.cos(t), 133 + 23 * math.sin(t)
            draw.ellipse((x-2, y-3, x+2, y+3), pigment('ffde68'))
        print_at(im, lettering(BLOCK, 'D'), (115, 201), 19, 38, WHITE)
        print_at(im, lettering(BLOCK, KITS[n].registration), (316, 170), 285, 96, ink)
    else:
        district = 'NIPPON' if n < 75 else 'GRUS   MOTOR CLUB'
        print_at(im, lettering(BLOCK, district), (296, 122), 81 if n < 75 else 171, 27, ink)
        print_at(im, lettering(BLOCK, KITS[n].registration), (296, 188), 269, 83, ink)
    for x in (108, 483):
        for y in (111, 231):
            draw.ellipse((x-5, y-8, x+5, y+8), fill=SILVER, outline=BLACK, width=2)
    draw.rectangle((1073, 19, 1987, 143), BLACK)
    draw.rectangle((1073, 123, 1987, 136), s)
    print_at(im, artwork(n, 'maker'), (1530, 75), 351, 56, WHITE)
    # Dark second vinyl on the Hibiki and Spuk would disappear on black.
    number_colour = WHITE if n in (70,80) else pale
    print_at(im, lettering(SPORT, str(n)), (1901, 76), 75, 58, number_colour)
    for flip, y in ((1, 345), (-1, 500)):
        draw.rectangle((73, y-78, 368, y+78), INK)
        draw.polygon([(220+flip*x, y+v) for x,v in [(-145,-78),(-97,-78),(-35,78),(-145,78)]], s)
        print_at(im, artwork(n, 'crest'), (220, y), 85, 82, WHITE)
    draw.rectangle((3610, 3300, 3720, 3410), s)
    draw.rectangle((3770, 3300, 3960, 3410), BLACK)


class Side:
    def __init__(self, im, side, n):
        self.im, self.side, self.n = im, side, n
        self.g = ImageDraw.Draw(im)

    def xy(self, x, z):
        return (round(2048-self.side*x*700), round((1000 if self.side > 0 else 2000)-z*570))

    def poly(self, colour, *points):
        self.g.polygon([self.xy(*p) for p in points], colour)

    def line(self, colour, width, *points):
        self.g.line([self.xy(*p) for p in points], fill=colour, width=width, joint='curve')

    def badge(self, which, x, z, width, height, colour, raised=False):
        print_at(self.im, artwork(self.n, which), self.xy(x, z), width, height, colour, raised=raised)

    def text(self, value, x, z, width, height, colour, font=BLOCK):
        print_at(self.im, lettering(font, value), self.xy(x, z), width, height, colour)

    def sweep(self, colour, p, q):
        def curve(points):
            for i in range(101):
                t = i / 100
                u = 1-t
                weights = (u**3, 3*t*u*u, 3*t*t*u, t**3)
                yield tuple(sum(p[j]*w for p,w in zip(points, weights)) for j in (0,1))
        self.poly(colour, *curve(p), *reversed(list(curve(q))))


def wave(side, base, s, a):
    """The Kiba has three staggered foil waves and a cut-back silver shadow."""
    side.sweep(tint(base, s, .32),
               [(1.08,.46), (-.36,.18), (-.56,.86), (-1.91,.854)],
               [(1.08,.26), (-.56,.21), (-.48,.61), (-1.91,.854)])
    side.sweep(s, [(1.04,.382), (-.81,.18), (-.40,.81), (-1.923,.855)],
                  [(1.04,.289), (-.81,.198), (-.48,.794), (-1.923,.855)])
    side.sweep(a, [(.98,.283), (-.72,.201), (-.48,.778), (-1.857,.821)],
                  [(.98,.266), (-.72,.183), (-.48,.72), (-1.857,.821)])
    side.sweep(tint(base, a, .31),
               [(.65,.377), (-.52,.377), (-.64,.915), (-1.794,.875)],
               [(.65,.372), (-.52,.343), (-.64,.843), (-1.794,.875)])
    # On the 4-door shell the vertical shut line lies 36 cm behind the datum.
    side.badge('maker', .145, .618, 546, 92, a)
    side.line(s, 6, (.533,.510), (-.232,.510))
    side.text('M O T O R   S P O R T S', .145,.462, 353, 28, WHITE, SPORT)
    side.badge('crest', -.623,.720, 104, 85, SILVER, True)
    side.text('TWIN TURBO', .897,.61, 143, 28, a, SPORT)
    side.text('2.6   /   4WD', .897,.555, 114, 20, s)


def japan(side, base, s, a):
    """Staggered vinyl cuts and coach lines on the five Japanese shells."""
    n = side.n
    if n == 70:
        # Four individual throttles, four cuts. End them below the rear glass.
        side.poly(a, (.823,.36),(-.25,.369),(-1.21,.784),(-1.13,.710),(-.31,.349),(.823,.348))
        for i in range(4):
            x = -.40 - .125*i
            side.poly(tint(s, BLACK, .13*i), (x+.27,.384),(x+.11,.38),(x-.49,.760),(x-.44,.789))
        side.poly(s,(.825,.398),(-.14,.381),(-1.01,.772),(-.09,.355),(.825,.38))
        side.line(s,5,(.63,.69),(.46,.69),(.414,.65))
        side.text('2.0',.522,.624,79,26,a,SPORT)
        side.badge('model',.14,.548,386,87,a)
        side.text('I N D I V I D U A L   T H R O T T L E',.14,.435,308,18,s,SPORT)
        side.badge('crest',.678,.541,76,61,s)
        side.text('OROSHI',.678,.449,96,20,a,SPORT)
        side.text('AKASAKA',.678,.411,79,14,a)
    elif n == 71:
        # A broken, folded ribbon follows the rear shoulder of the Taifu.
        side.sweep(tint(base,a,.20),
                   [(.89,.394),(-.11,.427),(-.63,.425),(-1.56,.853)],
                   [(.89,.285),(-.24,.317),(-.65,.352),(-1.56,.853)])
        side.poly(s,(.88,.34),(-.3,.355),(-1.66,.814),(-.44,.456),(-.68,.514),(-.31,.42))
        side.poly(a,(.64,.338),(-.3,.322),(-1.05,.562),(-.28,.302))
        for i in range(3):
            x = -.38 - .21*i
            side.poly(tint(s,WHITE,i*.16),(x,.454),(x-.092,.50),(x-.56,.818),(x-.42,.775))
        side.badge('crest',.46,.564,149,112,s)
        side.badge('maker',.041,.60,363,59,a)
        side.text('T A I F U   •   4 W D',.035,.496,259,30,s,SPORT)
        side.text('TURBO',-.573,.728,166,35,a,SPORT)
    elif n == 72:
        wave(side, base, s, a)
    elif n == 73:
        # A flying fish leaves three wakes, ending just at the side intake.
        side.sweep(s,[(.644,.431),(.2,.33),(-.17,.368),(-.513,.602)],
                     [(.644,.335),(.31,.299),(-.18,.342),(-.513,.406)])
        side.sweep(a,[(.634,.351),(.33,.323),(-.228,.349),(-.49,.491)],
                     [(.634,.34),(.33,.302),(-.228,.325),(-.49,.491)])
        side.poly(s,(-.23,.338),(-.527,.419),(-.507,.359))
        side.poly(a,(.612,.438),(.34,.379),(.568,.453))
        side.badge('model',.125,.533,461,74,a)
        side.text('M I D S H I P   /   2 . 2',.137,.422,255,21,a)
        side.badge('crest',.754,.547,62,51,WHITE)
        side.text('TWIN CAM',.754,.479,80,14,a,SPORT)
        for i in range(3):
            x = -1.196 - .092*i
            side.line(a if i==0 else s,9,(x,.726),(x-.193,.808))
    elif n == 74:
        # Sunset roundel. The eighth test shell won the road clearance trial.
        u,v = side.xy(-.31,.571)
        side.g.ellipse((u-127,v-103,u+127,v+103),fill=s)
        side.g.ellipse((u-116,v-94,u+116,v+94),fill=a)
        for i in range(7):
            x = .31+i*.053
            z = .501-i*.022
            side.line(s,3+i,(x,z),(-.471,z))
        side.text('8',-.31,.576,122,142,s,SPORT)
        side.badge('maker',.211,.633,300,58,WHITE)
        side.text('H A C H I   T U R B O', .214,.553,259,25,a,SPORT)
        side.poly(s,(.9,.378),(-.73,.378),(-1.002,.686),(-.713,.318),(.91,.351))
        for i in range(2):
            x = -.582 - i*.104
            side.poly(a if i==0 else s,(x,.433),(x-.39,.79),(x-.43,.79))
        side.line(a,5,(.6,.316),(-.7,.302))


def muscle(side, s, a):
    """Factory-style V6 pinstriping and bolder dealer V8 stripe packages."""
    n = side.n
    if n == 75:
        # Mirrored fangs, picked out in cream below the front quarter.
        for x in (.622,.803):
            side.poly(s,(x,.756),(x+.107,.756),(x-.213,.375),(x-.211,.465))
            side.line(a,5,(x+.115,.756),(x-.198,.375))
        side.sweep(s,[(.322,.368),(-.42,.335),(-.62,.374),(-1.04,.638)],
                   [(.322,.29),(-.42,.31),(-.62,.291),(-1.04,.638)])
        side.line(a,4,(.458,.401),(-.527,.401),(-.75,.46))
        side.badge('model',-.077,.53,533,62,a)
        side.text('P O R T E D   V 6',-.26,.449,205,20,WHITE)
        side.badge('crest',-.808,.647,96,79,SILVER,True)
    elif n == 76:
        side.line(s,46,(.854,.414),(-.944,.414))
        side.line(s,9,(.829,.351),(-.899,.351))
        side.line(a,4,(.83,.47),(-.942,.47))
        side.text('5 . 7   L I T R E    V 8',.408,.414,306,25,a)
        side.badge('model',.355,.605,345,96,s)
        side.badge('crest',.791,.742,72,61,SILVER,True)
        for i in range(3):
            x = -.447-.124*i
            side.poly(s,(x,.467),(x-.077,.467),(x-.276,.722),(x-.22,.722))
    elif n == 77:
        # The wide county-line bands continue over both bumpers. A thinner wash
        # of black along the sill keeps the flared wheel arches in body colour.
        side.poly(s,(.77,.398),(-.649,.398),(-.819,.504),(-.767,.329),(.77,.329))
        side.line(s,5,(.768,.416),(-.645,.416),(-.817,.522))
        side.line(a,4,(.768,.318),(-.763,.318))
        side.text('B E N T O N',.04,.682,227,22,s)
        side.badge('model',.04,.561,450,85,s)
        side.badge('crest',.466,.566,95,81,s)
        side.text('5.4',-.522,.602,118,50,s,SPORT)
        side.text('FLAT CRANK',-.522,.523,143,18,s,SPORT)
    elif n == 78:
        # A six-barrel pinstripe, purposely quiet on the charcoal saloon.
        side.line(s,5,(1.014,.762),(-1.003,.762))
        side.line(a,2,(.93,.75),(-.916,.75))
        side.line(s,19,(.946,.349),(-.941,.349))
        side.line(a,3,(.949,.316),(-.945,.316))
        side.line(s,5,(.949,.292),(-.946,.292))
        side.badge('model',-.174,.484,279,46,s,True)
        side.badge('crest',.74,.601,87,74,s,True)
        side.text('3.8 TURBO',.728,.504,149,25,a,SPORT)
        for i in range(6):
            x = -.91+i*.065
            side.line(s,12,(x,.415),(x+.055,.52))
    elif n == 79:
        # Hockey-stick graphic, shaped around the shut line and rear flare.
        side.poly(s,(.937,.469),(-.523,.469),(-.772,.716),(-.921,.716),
                  (-.816,.61),(-.813,.44),(-.62,.347),(.939,.347))
        side.line(a,5,(.94,.488),(-.524,.488),(-.757,.722))
        side.line(s,7,(.94,.323),(-.642,.323),(-.822,.411))
        side.badge('model',-.33,.41,250,42,a)
        side.badge('crest',.698,.593,76,62,SILVER,True)
        side.text('5.0',.446,.608,119,51,a,SLAB)
        side.text('S T R E E T    V 8',.475,.407,229,24,WHITE)


def bands(g, start, end, colour):
    """Match longitudinal stripes over each change of projection."""
    g.rectangle((240,2710+start,3880,2710+end),colour)
    for x, direction in ((870, -1), (2570, 1)):
        lo, hi = sorted((x+round(direction*offset*740/590) for offset in (start,end)))
        g.rectangle((lo,3430,hi,4095),colour)


def american_top(im,n,s,a):
    g = ImageDraw.Draw(im)
    if n == 75:
        for i in (-1,1):
            g.polygon([(x,2710+i*y) for x,y in [(624,162),(1354,75),(1380,238)]],s)
            g.line([(x,2710+i*y) for x,y in [(663,154),(1345,64)]],a,5)
        print_at(im,artwork(n,'maker'),(2570,3580),264,27,SILVER,raised=True)
        print_at(im,lettering(SPORT,'3.8    V6'),(2927,3788),151,25,a)
    elif n in (76,77):
        if n==76:
            bands(g,-131,131,s)
            bands(g,-152,-141,a)
            bands(g,141,152,a)
        else:
            for i in (-1,1):
                bands(g,*sorted((i*21,i*177)),s)
                bands(g,*sorted((i*188,i*197)),s)
        print_at(im,artwork(n,'model'),(2949,3754),177,31,INK if n==77 else SILVER,raised=True)
    elif n==78:
        for i in (-1,1):
            g.line([(x,2710+i*y) for x,y in [(1389,341),(667,295),(556,245),(556,-3)]],s,6)
            g.line([(x,2710+i*y) for x,y in [(1358,330),(670,285),(568,239),(568,-3)]],a,2)
        print_at(im,artwork(n,'model'),(2214,3688),154,31,s,raised=True)
        print_at(im,lettering(SPORT,'TURBO'),(2924,3689),124,25,s,raised=True)
    else:
        g.polygon([(621,2710),(1348,2476),(1391,2944)],s)
        g.line([(1340,2463),(584,2710),(1340,2957)],a,5)
        print_at(im,artwork(n,'model'),(2891,3593),152,27,SILVER,raised=True)


def german(side, base, s, a):
    """From a production-style RS script to a fully sign-written hillclimb car."""
    n = side.n
    if n == 80:
        side.line(s,75,(.635,.46),(-.637,.46))
        side.line(s,7,(.634,.55),(-.633,.55))
        side.line(s,7,(.636,.37),(-.635,.37))
        side.badge('model',.08,.46,411,58,pigment('ecc33a'))
        side.text('RS',-.397,.46,121,49,WHITE,SPORT)
        side.text('3.8',.386,.639,137,49,s,SPORT)
        side.text('R E N N S P O R T',-.229,.635,289,27,s)
        side.line(a,7,(-.493,.592),(-.497,.675))
        side.line(a,7,(-.452,.592),(-.456,.675))
    elif n == 81:
        # Five oblique blocks pick up the five-cylinder engine.
        side.poly(s,(.627,.478),(-.37,.478),(-.361,.372),(.627,.372))
        for i in range(5):
            x = -.217 - .079*i
            side.poly(tint(s,a,.18*i),(x,.36),(x-.05,.36),(x-.15,.725),(x-.097,.725))
        side.text('W O L F S G R U N D',.117,.438,328,28,a,SPORT)
        side.badge('maker',.134,.61,361,85,a)
        side.badge('crest',.503,.61,99,81,a)
        side.line(s,6,(.647,.501),(-.184,.501))
        side.line(s,6,(.645,.731),(-.184,.731))
    elif n == 82:
        side.poly(a,(.64,.496),(-.407,.496),(-.777,.714),(-.413,.391),(.637,.391))
        side.poly(s,(.64,.381),(-.43,.381),(-.825,.744),(-.493,.344),(.637,.344))
        side.text('S P O R T   1 6 V',.233,.441,352,32,s,SPORT)
        side.badge('model',.153,.609,382,76,a)
        side.badge('crest',-.304,.614,101,83,a)
        for i in range(3):
            x = -.591-.083*i
            side.line(s if i<2 else a,13,(x,.374),(x-.315,.735))
    elif n == 83:
        # Stagger the check pattern like a screen-printed fade.
        for i in range(13):
            for j in range(4):
                if (i+j)%2==0:
                    x = .721 - i*.099-j*.023
                    z = .329 + j*.078
                    colour = tint(s,base,min(.83,.095*j+.05*(12-i)))
                    side.poly(colour,(x,z),(x-.099,z),(x-.122,z+.078),(x-.023,z+.078))
        side.line(s,11,(.706,.306),(-.585,.306))
        side.badge('maker',.271,.606,363,94,s)
        side.text('K R A H E',.26,.485,273,31,WHITE,SPORT)
        side.poly(s,(-.124,.651),(-.386,.651),(-.352,.533),(-.09,.533))
        side.text('1.8T',-.239,.590,121,42,WHITE,SPORT)
    elif n == 84:
        # The raven's primaries flare up from the base of the intake.
        side.poly(s,(.537,.412),(-.382,.401),(-.461,.459),(-.448,.371),(.547,.381))
        for i in range(4):
            x = -.121-.082*i
            side.poly(s if i!=1 else a,(x,.405),(x-.058,.405),(x-.17,.733),(x-.138,.647))
        side.badge('maker',.18,.603,333,88,s)
        side.line(a,9,(.465,.491),(-.093,.491))
        side.text('T U R B O   4 W D',.176,.454,296,22,s,SPORT)


def european_top(im,n,s,a):
    g = ImageDraw.Draw(im)
    if n==80:
        print_at(im,artwork(n,'maker'),(2570,3580),388,47,s)
        print_at(im,lettering(SPORT,'RS 3.8'),(2948,3758),157,38,s)
    elif n==81:
        for i in range(5):
            x = 814 + i*91
            g.polygon([(x,2463),(x+31,2463),(x+141,2354),(x+68,2354)],tint(s,a,.16*i))
        print_at(im,artwork(n,'model'),(2944,3776),171,39,SILVER,raised=True)
        print_at(im,lettering(SPORT,'2.2 TURBO'),(2204,3776),168,28,a)
    elif n==82:
        bands(g,128,172,s)
        bands(g,182,242,a)
        print_at(im,artwork(n,'model'),(2268,3636),119,27,SILVER,raised=True)
        print_at(im,lettering(SPORT,'16V'),(2923,3638),68,23,WHITE)
    elif n==83:
        for i in (-1,1):
            g.line([(817,2710+i*229),(1384,2710+i*302)],s,17)
            g.line([(823,2710+i*253),(1384,2710+i*326)],a,5)
        print_at(im,artwork(n,'model'),(2570,3622),169,30,s)
    elif n==84:
        for i in (-1,1):
            g.polygon([(710,2710+i*188),(1318,2710+i*208),(1343,2710+i*312)],s)
            g.polygon([(833,2710+i*236),(1347,2710+i*331),(1347,2710+i*347)],a)
        print_at(im,artwork(n,'model'),(2570,3631),207,33,s)


def top(im, n, base, s, a):
    g = ImageDraw.Draw(im)
    if n>=80:
        european_top(im,n,s,a)
    elif n>=75:
        american_top(im,n,s,a)
    elif n in (70,71,73,74):
        for direction in (-1,1):
            def rail(colour, *pts):
                g.polygon([(x,2710+direction*y) for x,y in pts], colour)
            if n==70:
                rail(s,(800,186),(1386,293),(1417,345))
                rail(a,(788,171),(1373,274),(1366,286))
            elif n==71:
                rail(s,(780,234),(1361,313),(1143,309),(1308,386))
                rail(a,(779,228),(1281,285),(1390,309))
            elif n==73:
                rail(a,(731,271),(1292,294),(1321,316))
                rail(s,(665,260),(1213,266),(1298,289))
            else:
                rail(s,(770,176),(1242,267),(1337,337))
                rail(a,(780,193),(1297,330),(1304,348))
        if n==70:
            print_at(im, artwork(n, 'maker'),(984,2710),277,47,a,bonnet=True)
        if n==73:
            print_at(im, artwork(n,'maker'),(2570,3646),248,33,SILVER,raised=True)
            print_at(im, lettering(SPORT, 'TWIN CAM'),(2950,3824),145,25,WHITE)
        else:
            print_at(im, artwork(n,'model'), (2570,3580),201,32,a if n==70 else SILVER,raised=True)
            print_at(im, artwork(n,'maker'), (2570,3767 if n==74 else 3804),294,32 if n==74 else 42,a)
    elif n == 72:
        # A smoked centre panel and thin foil cut line, set inside the bonnet shut.
        for sign in (-1, 1):
            def strip(colour, *pts):
                g.polygon([(u, 2710+sign*v) for u, v in pts], fill=colour)
            strip(tint(base, BLACK,.52), (599,-1),(599,151),(1396,340),(1396,-1))
            strip(s, (605,161),(1355,373),(1419,363),(1417,345))
            strip(a, (780,220),(1417,390),(1417,384))
        print_at(im, artwork(n, 'crest'), (691,2710), 112,103, a, bonnet=True)
        print_at(im, artwork(n, 'model'), (808,2710), 298,74, a, bonnet=True)
        print_at(im, artwork(n, 'model'), (2772,3640), 123,26, SILVER, raised=True)
        print_at(im, lettering(SPORT, 'TWIN TURBO'), (2317,3640), 147,19, SILVER, raised=True)
        print_at(im, lettering(BLOCK, 'M I Z U C H I'), (2570,3835), 337,28, a)
        for c in (359,1381):
            print_at(im, lettering(SPORT, 'ASKA'), (c,3807), 91,24, WHITE)


def driver(im, n, base, stripe, accent):
    """Match the helmet and embroidered patches to this build.

    crew.helmet_uv wraps the seam around the back of the helmet, placing
    the visor midway along the chart. The face is a second mesh sampling
    the rectangular cutout under that visor. Preserve its eye and skin art.
    """
    shell = BUILDS[f'car{n}']['shell']
    (left, top, width, height), _ = CREW_UV[shell]
    (x, y, w, h), (tx, ty, tw, th) = DRIVER_UV
    lacquer = (*base[:3], 255)
    foil = (*stripe[:3], 255)
    piping = (*accent[:3], 255)
    helmet = Image.new('RGBA', (1080, 380), lacquer)
    g = ImageDraw.Draw(helmet)
    # Continuous crown panel and two wraparound arcs. The ends have matching
    # height and slope so the stripe closes cleanly behind the driver's head.
    g.rectangle((0, 0, 1080, 48), foil)
    g.rectangle((0, 48, 1080, 53), piping)
    for offset, colour, weight in ((0, BLACK, 84), (0, foil, 72),
                                   (-25, piping, 9), (50, piping, 6)):
        path = [(u, 243 + offset - 54*math.cos(u*math.pi/540)
                 - 35*math.cos(u*math.pi/270)) for u in range(-8, 1090, 3)]
        g.polygon([(u, v-weight//2) for u, v in path] +
                  [(u, v+weight//2) for u, v in reversed(path)], colour)
    number = lettering(SPORT, str(n))
    for sign in (-1, 1):
        cx = 540 + sign*233
        g.rounded_rectangle((cx-72, 65, cx+72, 138), 16, BLACK)
        print_at(helmet, number, (cx, 101), 100, 54, WHITE)
        print_at(helmet, artwork(n, 'crest'), (540+sign*332, 332), 73, 59,
                 BLACK if sum(base[:3]) > 409 else WHITE)
        g.rounded_rectangle((cx-50, 180, cx+50, 191), 5, BLACK)
        g.rounded_rectangle((cx-43, 195, cx+43, 203), 4, BLACK)
    g.polygon([(340,137),(540,124),(740,137),(740,197),(680,167),
               (400,167),(340,197)], BLACK)
    # In crew.face_uv the horizontal opening is ±56 degrees; the helmet's
    # cylindrical chart has 12 pixels of padding at either end.
    extent = (width-24)*56/360
    rect = (round(left+width/2-extent), round(top+.431*height),
            round(left+width/2+extent), round(top+.623*height))
    with Image.open(OUT / f'car{shell}.webp') as donor:
        eyes = donor.crop(rect).resize((328,73), Image.Resampling.LANCZOS)
        helmet.paste(eyes, (376,164))
    print_at(helmet, artwork(n, 'maker'), (540,146), 204, 24, WHITE)
    g.rounded_rectangle((466, 277, 614, 337), 14, BLACK)
    print_at(helmet, number, (540,307), 96, 46, WHITE)
    for cx in (99, 981):
        g.rounded_rectangle((cx-75, 235, cx+75, 281), 7, BLACK)
        print_at(helmet, artwork(n, 'model'), (cx,258), 128, 24, WHITE)
    im.paste(helmet.resize((w,h), Image.Resampling.LANCZOS), (x,y))

    # Locations inside the tag are prescribed by crew.STRIPE, NAME, BADGE
    # and C2. These are fabric, so all four patches have matte alpha.
    patch = Image.new('RGBA', (440,90), INK)
    g = ImageDraw.Draw(patch)
    for edge in (0,40):
        g.rectangle((0,edge,440,edge+3), stripe)
    print_at(patch, artwork(n, 'maker'), (220,22), 220, 29, WHITE)
    print_at(patch, artwork(n, 'model'), (95,69), 153, 27, WHITE)
    for cx in (226,396):
        print_at(patch, number, (cx,69), 48, 30, WHITE)
    im.paste(patch.resize((tw,th), Image.Resampling.LANCZOS), (tx,ty))


def finish(n):
    k = KITS[n]
    base, s, a = pigment(k.base, k.metallic), pigment(k.stripe), pigment(k.accent)
    im = Image.new('RGBA', (4096,4096), base)
    for direction in (1, -1):
        side = Side(im, direction, n)
        if n < 75:
            japan(side, base, s, a)
        elif n < 80:
            muscle(side, s, a)
        else:
            german(side, base, s, a)
    top(im, n, base, s, a)
    hardware(im, n, s, a)
    driver(im, n, base, s, a)
    dest = OUT / f'car{n}.webp'
    temp = dest.with_suffix('.webp.tmp')
    im.save(temp, format='WEBP', quality=94, method=4)
    temp.replace(dest)
    print(n, k.name, flush=True)


if __name__ == '__main__':
    for number in (map(int, sys.argv[1:]) if sys.argv[1:] else KITS):
        finish(number)
