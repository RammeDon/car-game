"""Lacquer, graphics, team marks and driver for all circuit cars.
    python tools/car/street/paint.py [70 ...]
"""
import sys, json, math
from PIL import Image, ImageDraw, ImageFont
from fontTools.svgLib.path import parse_path
from fontTools.pens.basePen import BasePen
from styles import KITS, BUILDS, OUT

class Sign(BasePen):
    """Rasterise a badge, including the cut-outs in the metal."""
    def __init__(self):
        super().__init__(None)
        self.mask = Image.new('1', (208,208))
    def _moveTo(self, p): self.q = [p]
    def _lineTo(self, p): self.q.append(p)
    def _curveToOne(self, a, b, c):
        start = self.q[-1]
        for j in range(1,13):
            t = j/12
            self.q.append(tuple((1-t)**3*start[i]+3*t*(1-t)**2*a[i]+3*t*t*(1-t)*b[i]+t**3*c[i] for i in (0,1)))
    def _closePath(self):
        from PIL import ImageChops
        m = Image.new('1',self.mask.size)
        ImageDraw.Draw(m).polygon([(104+x,104+y) for x,y in self.q],1)
        self.mask = ImageChops.logical_xor(m,self.mask)

art = {**json.load(open('src/game/streetart.json')),**json.load(open('src/game/brandart.json'))}

def finish(n):
    k = KITS[n]
    b,s,a = ['#'+v for v in (k.base,k.stripe,k.accent)]
    im = Image.new('RGB',(4096,4096),b)
    g = ImageDraw.Draw(im)
    sign = Sign()
    parse_path(art[k.mark.lower()]['emblem'],sign)
    badge = sign.mask.convert('L').resize((84,84),Image.Resampling.LANCZOS)
    for side, base in [(1,1000),(-1,2000)]:
        def xy(x,y): return (2048-side*x*700,base-y*570)
        def poly(c,*q): g.polygon([xy(*p) for p in q],c)
        def stripe(c,y,w,x0=-1.98,x1=1.98):
            poly(c,(x0,y),(x1,y),(x1,y+w),(x0,y+w))
        if k.livery=='cut':
            for j in range(4):
                z = .202+.062*j
                poly(s if j<3 else a, (.88,z), (-.8,z+.027*j), (-1.84,z+.38),(-1.88,z+.39+.051),(-.78,z+.041+.027*j),(.8,z+.014))
        elif k.livery=='wind':
            poly(s,(1,.282),(-.58,.309),(-1.85,.95),(-1.22,.83),(-.26,.431),(.5,.316))
            poly(a,(1,.236),(-.77,.248),(-1.62,.73),(-.61,.269))
            poly(a,(-.63,.606),(-1.29,.89),(-1.07,.864))
        elif k.livery=='wave':
            for j in range(4):
                points=[]
                for i in range(100):
                    x=-1.93+i*.028
                    z=.234+j*.061+(.38-.069*j)*math.exp(-((x+.93)/.55)**2)
                    points.append(xy(x,z))
                g.line(points,s if j!=2 else a,width=23-j*4,joint='curve')
        elif k.livery=='fish':
            poly(s,(1,.30),(.3,.22),(-.59,.22),(-1.29,.827),(-.75,.569),(-.95,.735),(-.31,.334))
            poly(a,(.87,.322),(-.33,.368),(-.875,.73),(-.342,.417))
        elif k.livery=='sun':
            for j in range(18):
                p=math.pi*(j+.16)/18
                poly(s if j%3 else a,(-.94,.343),(-.94+.72*math.cos(p),.343+.59*math.sin(p)),(-.94+.72*math.cos(p+.099),.343+.59*math.sin(p+.099)))
            stripe(s,.225,.046)
        elif k.livery in ('twin','single','fang','pin'):
            stripe(s,.254,.077)
            stripe(a,.346,.009)
            if k.livery=='fang':
                for x in (.47,.7):
                    poly(s,(x-.18,.29),(x-.087,.29),(x+.46,.835),(x+.304,.835))
            elif k.livery=='pin':
                stripe(s,.735,.012)
                stripe(s,.762,.007)
        elif k.livery=='panel':
            stripe(s,.235,.133,-.86,.86)
            stripe(a,.381,.014,-.86,.86)
            for x in (-1.81,-1.69,-1.57):
                poly(s,(x,.5),(x+.067,.5),(x+.335,.765),(x+.26,.765))
        elif k.livery=='boss':
            stripe(s,.27,.078)
            stripe(a,.36,.011)
            poly(s,(-.8,.29),(-.54,.29),(-.95,.74),(-1.97,.78),(-2,.645),(-1,.625))
        elif k.livery=='speed':
            stripe(s,.242,.062)
            for j in range(3):
                x=-.22-j*.29
                poly(a if j==1 else s,(x,.28),(x-.23,.28),(x-.865,.89),(x-.639,.89))
        elif k.livery=='offset':
            stripe(a,.246,.035)
            stripe(s,.294,.095)
            stripe(s,.761,.012)
        elif k.livery=='checker':
            stripe(s,.232,.043)
            for i in range(-9,9):
                for j in range(2):
                    if (i+j)%2:
                        x=.088*i-.047*j
                        y=.275+.084*j
                        poly(s,(x,y),(x+.088,y),(x+.041,y+.084),(x-.047,y+.084))
        elif k.livery=='raven':
            for j in range(3):
                x=.72-j*.4
                poly(a if j==1 else s,(x,.19),(x-.33,.19),(-1.86,.554+j*.203),(-.4,.31+j*.037))
        # One small sign and the complete tuning-shop name on the door.
        cx,cy=xy(-.10,.537)
        im.paste(s,(int(cx-189),int(cy-42),int(cx-105),int(cy+42)),badge)
        g.text((cx-90,cy-8),k.mark,font=ImageFont.truetype('.cache/fonts/barlow-condensed-800.ttf',64),anchor='lm',fill=s)
        g.text((cx-86,cy+29),k.name+'   /   '+str(n),font=ImageFont.truetype('.cache/fonts/saira-condensed-latin-500-normal.ttf',24),anchor='lm',fill=a if n in (71,72,78,79) else s)
    # Top and ends share the centre lines. Keep track numbers off the bonnet.
    if k.livery=='twin':
        for j in (-1,1):
            t = 2710+j*101
            g.rectangle([40,t-72,4056,t+72],s)
            g.rectangle([40,t+j*83-3,4056,t+j*83+3],a)
            for centre in (870,2570):
                t = centre+j*126
                g.rectangle([t-91,3450,t+91,4060],s)
                g.rectangle([t+j*104-4,3450,t+j*104+4,4060],a)
    elif k.livery=='fang':
        for j in (-1,1):
            g.polygon([(456,2710+j*222),(1387,2710+j*71),(1387,2710+j*314)],s)
            g.line([(456,2710+j*204),(1387,2710+j*58)],a,width=6)
    elif k.livery in ('single','offset'):
        y=2710 if n==76 else 2420
        width=129 if n==76 else 49
        g.rectangle((40,y-width,4056,y+width),s)
        g.rectangle((40,y+width+13,4056,y+width+29),a)
        for centre,sign_x in ((870,1),(2570,-1)):
            u=centre+sign_x*round((2710-y)*740/590)
            w=round(width*740/590)
            g.rectangle((u-w,3450,u+w,4060),s)
            t=u-sign_x*(w+26)
            g.rectangle((t-10,3450,t+10,4060),a)
    elif k.livery=='pin':
        for j in (-1,1):
            g.line([(430,2710+j*211),(1400,2710+j*236)],s,width=12)
            g.line([(430,2710+j*192),(1400,2710+j*219)],s,width=4)
    elif n in (71,72,74,81,84):
        for j in (-1,1):
            t=2710+j*227
            g.polygon([(530,t),(1460,t+58*j),(1460,t+37*j)],s)
            g.line([(600,t-8*j),(1460,t+15*j)],a,width=6)
    g.rectangle([3610,3300,3720,3410],s)
    g.rectangle([3770,3300,3960,3410],'#151920')
    # Preserve the detailed eyes, fabric stitching and visor in the small
    # surviving piece of the donor's helmet atlas, without its body graphics.
    helmet=Image.open(OUT / ('car%d.webp'%BUILDS['car'+str(n)]['shell'])).resize((608,608),Image.Resampling.LANCZOS)
    im=im.convert('RGBA')
    im.paste(helmet,(3472,3468))
    im.resize((3072,3072),Image.Resampling.LANCZOS).save(OUT / f'car{n}.webp', quality=94, method=4)
    print(n,k.name,flush=True)

if __name__ == '__main__':
    for n in (map(int,sys.argv[1:]) if sys.argv[1:] else KITS):
        finish(n)
