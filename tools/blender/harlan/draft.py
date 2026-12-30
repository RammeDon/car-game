"""First look at a shape: the bare skin of a car with its openings coloured in, no panels cut, a few seconds. Also measures where the tyres come too close.

    python tools/blender/harlan/draft.py car57 <out prefix> front side rear [zebra=1] [cols=2] [size=800x450]"""
import importlib, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); a = [x for x in sys.argv[1:] if '=' not in x]; o = dict(x.split('=') for x in sys.argv[1:] if '=' in x); sys.path[:0] = [os.path.join(os.path.dirname(HERE), a[0]), HERE, os.path.dirname(HERE)]
import numpy as np
from carlib import cat, lathe
import shape as S
import quick

def tyres(S):
    """How much air there is between a tyre that has come up 145 mm, or stands at full lock, and the skin above and beside it. Negative: it comes through."""
    from skin import Caster
    C = Caster(S.SKIN.sheet(.02)); t = np.radians(np.linspace(0, 180, 37))
    for i, (x0, tr) in enumerate(((S.WB, S.TF), (-S.WB, S.TR))):
        for nm, bump, lock in (('full bump', .145, 0.), ('half bump, half lock', .07, .35), ('rest, full lock', 0., .70)):
            if i and lock: continue
            worst = (9., None); cx, cz, R = S.ARCH[i]
            for w in np.linspace(-.5, .5, 7) * S.TYRE:
                for q in t:
                    a, b = S.RW * math.cos(q), w; x = x0 + a * math.cos(lock) - b * math.sin(lock); y = tr / 2 + a * math.sin(lock) + b * math.cos(lock); z = S.RW + bump + S.RW * math.sin(q)
                    if z < .5: continue
                    try: top = C.top(x, y)[0][2] - z
                    except ValueError: top = -1.
                    try: side = C.side(x, z)[0][1] - y
                    except ValueError: side = -1.
                    if side < 0 and math.hypot(x - cx, z - cz) < R: continue     # in the open mouth of the arch it may look out
                    d = min(top, side) if min(top, side) > 0 else max(min(top, 0), min(side, 0)); worst = min(worst, (round(float(d), 4), (round(x, 2), round(y, 2), round(z, 2))))
            print(['front', 'rear'][i], nm, *worst)

if __name__ == '__main__':
    q = S.SKIN.sheet(.016); parts = {}
    for k, (f, m) in S.PAINTED.items():
        c, q = q.split(f)
        if m and len(c): parts[k] = (c.both(), m)
    parts['body'] = (q.both(), 'white'); T = lathe([(.17, .0), (.19, S.TYRE * .42), (.21, S.TYRE * .47), (S.RW - .03, S.TYRE * .5), (S.RW, S.TYRE * .40), (S.RW, -S.TYRE * .40), (S.RW - .03, -S.TYRE * .5)], 48)
    parts['tyre'] = (T, 'rubber'); parts['rim'] = (lathe([(0, .02), (.17, .03), (.20, S.TYRE * .44)], 40), 'alu'); J = dict(wheelbase=2 * S.WB, trackF=S.TF, trackR=S.TR, tyreRadius=S.RW)
    P = parts['body'][0].P.reshape(-1, 3); print('length %.3f width %.3f height %.3f' % tuple(np.ptp(P, 0)[[0, 1]].tolist() + [P[:, 2].max()]), 'x', P[:, 0].min().round(3), P[:, 0].max().round(3)); tyres(S)
    quick.VIEWS.update(getattr(S, 'VIEWS', {})); quick.shots(parts, a[1], a[2:], None, J, tuple(int(v) for v in o.get('size', '800x450').split('x')), sheet=int(o.get('cols', 0)), lock=float(o.get('lock', 0)), bump=float(o.get('bump', 0)), **({'zebra': True} if 'zebra' in o else {}))
