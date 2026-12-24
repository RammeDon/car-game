"""Everybody who can stand beside the road: who wears what, in three levels of detail."""
import numpy as np
import clothes as K
from atlas import H as AH, W as AW, cell, rect, swatch, NAMES
from mesh import B, BONES, CLOTH, GLOVES, GLOW, JACKET, OWN, SECOND, SHINY, TROUSERS, Piece, join, person, thin

LEVELS = ((2050, 760, 300, 1), (640, 260, 90, .5), (230, 70, 0, .5))   # triangles for body, head and hair, fineness of the clothes
TOTAL = (4000, 1360, 400)


def fit_hat(src, dst, p, k=1.0, up=0.0):
    """Move a hat from one skull to another."""
    a, b = K.J(person(NAMES[src])['bind'], 'Head'), K.J(person(NAMES[dst])['bind'], 'Head'); q = p.copy(); q.v = (q.v - a - [0, .09, .01]) * k + b + [0, .09 + up, .01]; q.w[:] = 0; q.w[:, B['Head']] = 1; q.slot[:] = SECOND; return q


dark = (lambda q: (q[0] - .002, q[1], q[0] + .002, q[1]))(swatch('glass'))


def person_model(body, head, wear=None, hat=None, scarf=None, bag=False, glasses=False, sleeves=None, vest=False):
    """body, head: avatar codes. wear: puffer or shell over it. hat: beanie, pom, cap. Returns the three levels."""
    P, Q = person(NAMES['m154' if body == 'm154p' else body]), person(NAMES[head]); bind = P['bind']; full, skull = P['body'], Q['head']; same = Q['bind'][B['Head']][:3, 3] - bind[B['Head']][:3, 3]; assert np.abs(same).max() < .002, (body, head)
    if 'opacity' in Q: o = Q['opacity']; big = o.pick(np.array(['opacity' in c for c in o.cell])); lash = big.mid() - K.J(bind, 'Head'); hair0 = big.pick(~((lash[:, 2] > .075) & (lash[:, 1] < .115)))
    else: hair0 = None
    if head == 'm004': hair0 = None   # only a few loose strands
    if body == 'f170': full = full.pick(~((full.uv.mean(1)[:, 0] > .36) & (full.uv.mean(1)[:, 0] < .62) & (full.uv.mean(1)[:, 1] < .165)))   # no holster
    mouth = (skull.uv.mean(1)[:, 0] < .2) & (skull.uv.mean(1)[:, 1] < .30) if head != 'm022' else (skull.uv.mean(1)[:, 0] < .2) & (skull.uv.mean(1)[:, 1] < .375) & ~((skull.uv.mean(1)[:, 0] > .13) & (skull.uv.mean(1)[:, 1] > .23)); inner, face0 = skull.pick(mouth), skull.pick(~mouth); out = []
    if sleeves is not None: full = full.copy(); arm = full.weight('L UpperArm', 'L Forearm', 'R UpperArm', 'R Forearm') > .5; full.slot[(full.slot == JACKET) & arm] = sleeves
    code = body
    for lod, (nb, nh, no, fine) in enumerate(LEVELS):
        b, h, hair, over, extra = full.copy(), face0, hair0, None, []
        if code == 'm154p': b.cell[:] = 'body:m154p'
        if body == 'f154': b.cell[:] = 'body:m154p'
        if wear: over = K.coat(bind, full, skull, wear, rect(wear), rect(wear + '_arm'), fine); b = b.pick(b.slot != JACKET); h = h.pick(h.mid()[:, 1] > K.J(bind, 'Neck')[1] - .005); extra.append(over)
        if vest: over = K.vest(bind, full, skull, rect('vest'), fine); extra.append(over)
        if hat in ('beanie', 'pom'):
            g, hid = K.beanie(bind, skull.pick(skull.slot != SECOND), rect('knit'), fine, hat == 'pom'); extra.append(g); h = h.pick(~hid(h)); hair = hair.pick(~hid(hair)) if hair is not None and not hid(hair).all() else None
        elif hat == 'cap':
            C = person(NAMES['f170'])['hat']; g = fit_hat('f170', head, C, 1.045 if head[0] == 'm' else 1.02); g.cell[:] = 'cap'; extra.append(thin(g, (300, 110, 40)[lod])); c = K.J(bind, 'Head') + K.SKULL; hid = lambda p: K.hidden(p, c, up=.34); h = h.pick(~hid(h)); hair = hair.pick(~hid(hair)) if hair is not None and not hid(hair).all() else None
        if scarf is not None: extra.append(K.scarf(bind, full, skull, over, rect('scarf'), fine, tail=scarf > 0, seed=scarf + 1))
        if bag: extra.append(K.rucksack(bind, full, over, rect('bag'), rect('strap'), fine))
        if glasses and lod < 2: extra.append(K.glasses(bind, skull, dark))
        for e in extra:
            if lod == 2: pass
        E = join(extra) if extra else None; used = len(E.tri) if E else 0
        if lod == 2 and E is not None and used > 200: E = thin(E, 200); used = len(E.tri)
        left = TOTAL[lod] - used - (40 if lod == 0 else 0); hn = min(no, len(hair.tri)) if hair is not None and no else 0; share = (b.pick(b.slot != JACKET) if wear else b); nb2 = min(nb, int((left - hn) * (.62 if wear else .74))); nh2 = min(nh, left - hn - nb2); parts = [thin(share, nb2), thin(h, nh2)]
        if lod == 0: parts.append(thin(inner, 40))
        if hn: parts.append(thin(hair, hn))
        if E is not None: parts.append(E)
        out.append(finish(join(parts)))
    return out


def finish(p):
    """Texture places in the common picture (v downwards), and hair marked as cut-out."""
    p = p.copy()
    for c in np.unique(p.cell):
        i = p.cell == c
        if c == 'acc': continue
        if c == 'cap': x, y, w, h = K_ACC['cap']
        else: x, y, w, h = cell(*c.split(':'))
        uv = np.clip(p.uv[i], .002, .998); p.uv[i] = np.stack([(x + uv[..., 0] * w) / AW, (y + (1 - uv[..., 1]) * h) / AH], 2)
        if c.startswith('opacity'): p.slot[i] = 8
    return p
from atlas import ACC as K_ACC

# name: for which land, and what it is made of
CAST = {
    'afro': ('forest', dict(body='m006', head='m006')), 'fisher': ('forest', dict(body='m009', head='m009', sleeves=SECOND, hat='cap')), 'blue': ('both', dict(body='m022', head='m022')), 'track': ('forest', dict(body='m024', head='m024')), 'logger': ('both', dict(body='m112', head='m112')), 'hoodie': ('forest', dict(body='m023', head='m023')),
    'argyle': ('forest', dict(body='m010', head='m012')), 'denim': ('forest', dict(body='m007', head='m007')), 'farmer': ('forest', dict(body='m106', head='m004', hat='cap')), 'coat': ('both', dict(body='m154p', head='m010')), 'packer': ('forest', dict(body='m006', head='m010', bag=True)),
    'leather': ('forest', dict(body='f004', head='f004')), 'boots': ('forest', dict(body='f007', head='f007')), 'shorts': ('forest', dict(body='f012', head='f012')), 'wrap': ('forest', dict(body='f017', head='f017')), 'soft': ('both', dict(body='f170', head='f005')), 'hiker': ('forest', dict(body='f004', head='f019', wear='shell', bag=True)), 'capgirl': ('forest', dict(body='f007', head='f012', hat='cap')),
    'puff': ('alps', dict(body='m010', head='m024', wear='puffer', hat='beanie')), 'puffold': ('alps', dict(body='m009', head='m009', wear='puffer', hat='beanie', scarf=1)), 'puffbag': ('alps', dict(body='m023', head='m007', wear='puffer', hat='pom', bag=True)), 'shell': ('alps', dict(body='m022', head='m006', wear='shell', hat='beanie', glasses=True)), 'shellold': ('alps', dict(body='m024', head='m004', wear='shell', scarf=0)), 'puffcap': ('alps', dict(body='m006', head='m012', wear='puffer', hat='cap')), 'coatman': ('alps', dict(body='m154p', head='m009', hat='beanie')),
    'pom': ('alps', dict(body='f007', head='f012', wear='puffer', hat='pom')), 'puffscarf': ('alps', dict(body='f170', head='f017', wear='puffer', hat='beanie', scarf=2)), 'puffblond': ('alps', dict(body='f017', head='f004', wear='puffer', glasses=True)), 'coatwoman': ('alps', dict(body='f154', head='f019', hat='pom', scarf=3)), 'softwinter': ('alps', dict(body='f170', head='f007', hat='beanie', bag=True)), 'shellwoman': ('alps', dict(body='f007', head='f005', wear='shell', hat='beanie', glasses=True)),
    'marshal': ('both', dict(body='m154', head='m012', hat='cap')), 'marshalwoman': ('both', dict(body='f170', head='f019', vest=True, hat='cap')), 'marshalvest': ('both', dict(body='m023', head='m023', vest=True)), 'medic': ('both', dict(body='m154', head='m010')),
}
CREW = ('marshal', 'marshalwoman', 'marshalvest', 'medic')
