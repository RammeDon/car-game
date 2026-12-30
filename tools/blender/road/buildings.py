"""Group `buildings`: red cottages, a grey shed, a wood store, a bus shelter, a snack stall. The front looks towards +z."""
import math
import numpy as np
from kit import *

PITCH = atlas.REGIONS['falu']['m'][1] / 4   # width of one board in the texture; the battens stand on the joints
def ids(T): T.count = getattr(T, 'count', -1) + 1; return T.count
def clad_wall(T, o, r, outline, holes=(), key='falu', battens=True, every=1):
    """A wall of upright boards seen from outside: o its lower left corner, r to the right. Battens cover the joints and stop at the holes."""
    o, r = np.asarray(o, float), unit(r); n = np.cross(r, vec(0, 1, 0))
    if T.far: p = np.asarray(outline, float); lo, hi = p.min(0), p.max(0); q = o + p[:, :1] * r + p[:, 1:] * vec(0, 1, 0); u = Reg(key + '_far').full((p[:, 0] - lo[0]) / (hi[0] - lo[0]), (p[:, 1] - lo[1]) / (hi[1] - lo[1])); f = [[0, i, i + 1] for i in range(1, len(p) - 1)]; T.add('things', q[f], u[f], None, 5); return
    T.wall(key, o, r, (0, 1, 0), outline, holes, grain=1)
    if not battens: return
    p = np.asarray(outline, float); xs = np.arange(p[:, 0].min() + PITCH * every, p[:, 0].max() - .03, PITCH * every); R = Reg(key)
    for x in xs:
        ys = []
        for a, b in zip(p, np.roll(p, -1, 0)):
            if (a[0] - x) * (b[0] - x) < 0: ys.append(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]))
        if len(ys) < 2: continue
        spans = [(min(ys), max(ys))]
        for h in holes:
            if h[0] - .02 < x < h[2] + .02: spans = [q for a, b in spans for q in ((a, min(b, h[1])), (max(a, h[3]), b)) if q[1] - q[0] > .02]
        for a, b in spans:
            q = [o + r * (x + dx) + vec(0, y, 0) + n * dz for y in (a, b) for dx, dz in ((-.026, 0), (-.022, .022), (.022, .022), (.026, 0))]; s_, v = T.rng.uniform(0, 8), T.rng.uniform(.02, .12); T.quads('things', [[q[k], q[k + 1], q[k + 5], q[k + 4]] for k in range(3)], [[R.uv(s_ + a, v + .03 * (3 - k)), R.uv(s_ + a, v + .03 * (2 - k)), R.uv(s_ + b, v + .03 * (2 - k)), R.uv(s_ + b, v + .03 * (3 - k))] for k in range(3)], None, 10)
def board(T, o, r, x0, x1, y0, y1, z0, z1, key='white_wood', grain=None, bevel=0, skip='z'):
    """A board on a wall: ranges to the right, up and out of the wall."""
    r = unit(r); yaw = math.degrees(math.atan2(-r[2], r[0]))
    with T.at(*o, yaw=yaw): T.box(key, (x0, x1), (y0, y1), (z0, z1), bevel, skip=skip, keep=not T.far, grain=grain)
def casement(T, o, r, x, y, w, h, cols=2, rows=3, key='white_wood', deep=.07, sill=True, case=.11, colour=None):
    """A window: casing, frame, glazing bars, the pane behind them. (x, y): lower left corner of the opening. Returns the hole to leave in the wall."""
    B = lambda *a, **k: board(T, o, r, *a, key=key, **k); hole = (x, y, x + w, y + h); r = unit(r); n = np.cross(r, vec(0, 1, 0)); O = np.asarray(o, float); P = lambda a, b, z: O + r * a + vec(0, b, 0) + n * z; i = ids(T)
    z = -deep if not T.far else .020; T.quads('window', [P(x, y, z), P(x + w, y, z), P(x + w, y + h, z), P(x, y + h, z)], np.array([[.01, 1], [.99, 1], [.99, 0], [.01, 0]]) + [i, 0])
    if T.far:
        flat = lambda a, b, c, d, z: T.quads('things', [P(a, c, z), P(b, c, z), P(b, d, z), P(a, d, z)], np.tile(Reg(key).uv(3, .05), (4, 1))); flat(x - case, x + w + case, y - .08, y + h + case, .012); cols > 1 and flat(x + w / 2 - .035, x + w / 2 + .035, y, y + h, .026); return hole
    c = Reg(key).uv(3, .05); T.quads('things', [[P(x, y, 0), P(x, y, -deep), P(x, y + h, -deep), P(x, y + h, 0)], [P(x + w, y, -deep), P(x + w, y, 0), P(x + w, y + h, 0), P(x + w, y + h, -deep)], [P(x, y + h, -deep), P(x + w, y + h, -deep), P(x + w, y + h, 0), P(x, y + h, 0)], [P(x, y, 0), P(x + w, y, 0), P(x + w, y, -deep), P(x, y, -deep)]], np.tile(c, (16, 1)), None, 5)
    f = .055; a = -deep + .002; b = -deep + .045
    for q in ((x, x + w, y, y + f), (x, x + w, y + h - f, y + h)): B(*q, a, b)
    for q in ((x, x + f, y + f, y + h - f), (x + w - f, x + w, y + f, y + h - f)): B(*q, a, b, skip='zyY')
    for k in range(1, cols): u = x + w * k / cols; B(u - .035, u + .035, y + f, y + h - f, a, b + .008, skip='zyY')
    for k in range(1, rows): v = y + h * k / rows; B(x + f, x + w - f, v - .011, v + .011, a, a + .022, skip='zxX')
    for q in ((x - case, x, y - .02, y + h), (x + w, x + w + case, y - .02, y + h)): B(*q, 0, .030, skip='zy')
    B(x - case - .03, x + w + case + .03, y + h, y + h + case + .02, 0, .036); B(x - case - .04, x + w + case + .04, y + h + case + .02, y + h + case + .045, 0, .065); sill and B(x - case - .02, x + w + case + .02, y - .10, y - .02, 0, .034); sill and board(T, o, r, x - case, x + w + case, y - .022, y - .004, -.05, .075, key='galv'); return hole
def tiles(T, eave, ridge, along, length, key='roof', course=.345, wave=True, seed=1, under=.02):
    """One slope of a tiled roof: courses that lie over each other, the lowest with the round ends of its tiles showing. `eave`, `ridge`: points on the left edge, `along`: the way to the right seen from outside."""
    e, g, a = np.asarray(eave, float), np.asarray(ridge, float), unit(along); s = g - e; L = np.linalg.norm(s); s = s / L; n = unit(np.cross(a, s)); m = max(1, round(L / course)) if not T.far else 1; d = L / m; R = Reg(key); hr = R.mh / 3
    if T.far: k = max(1, round(L / R.mh)); q = [[e + s * L * i / k, e + a * length + s * L * i / k, e + a * length + s * L * (i + 1) / k, e + s * L * (i + 1) / k] for i in range(k)]; T.quads('things', q, [[R.uv(0, .005), R.uv(length, .005), R.uv(length, R.mh - .005), R.uv(0, R.mh - .005)]] * k, None, 5); return
    lift = .035
    for i in range(m):
        o = T.rng.integers(0, 40) * R.mw / 44; row = i % 3; lo, hi = row * hr + .006, (row + 1) * hr - .006; p0, p1 = e + s * (d * i - (.045 if i == 0 else 0)) + n * lift, e + s * min(d * (i + 1) + .05, L) + n * .006; q = [p0, p0 + a * length, p1 + a * length, p1]; T.quads('things', q, [R.uv(o, lo), R.uv(o + length, lo), R.uv(o + length, hi), R.uv(o, hi)], None, 5)
        if i: T.quads('things', [p0 - n * lift, p0 + a * length - n * lift, p0 + a * length, p0], [R.uv(o, lo), R.uv(o + length, lo), R.uv(o + length, lo + .02), R.uv(o, lo + .02)], None, 5)
        else:   # tile ends: half round, one by one
            w = R.mw / 44 * (1 if wave else 6); k = max(1, int(length / w)); m_ = 2 if wave else 1; x = np.linspace(0, length, k * m_ + 1); h = np.array([.0, .032] if wave else [.012])[np.arange(k * m_ + 1) % m_]; top = p0 + x[:, None] * a + h[:, None] * n; back = p0 + s * .16 + x[:, None] * a + n * .004; low = p0 + x[:, None] * a - n * .035; U = lambda v: R.uv(o + x, np.full(len(x), v)); T.sheet_raw('things', np.stack([top, back], 1), np.stack([U(lo), U(lo + .12)], 1), None, 60); T.sheet_raw('things', np.stack([low, top], 1), np.stack([U(lo), U(lo + .03)], 1), None, 20)
def peak(T, p, n, a, w=.17):
    """The small board that covers the joint of two barge boards. `a`: pitch of the roof."""
    if T.far: return
    p, n = np.asarray(p, float), unit(n); yaw = math.degrees(math.atan2(n[0], n[2])); k = math.tan(math.radians(a)) * w
    with T.at(*p, yaw=yaw): T.prism('white_wood', [(-w, -k - .16), (0, -.24), (w, -k - .16), (w, -k + .06), (0, .075), (-w, -k + .06)], -.02, .030, 0)
def gable_roof(T, x0, x1, z0, z1, y, h, over=.35, key='roof', barge='white_wood'):
    """A roof whose ridge runs along x: tiles, boards along the gables, a board and a gutter under the eaves, ridge tiles."""
    zc, d = (z0 + z1) / 2, (z1 - z0) / 2; k = h / d; y0 = y - over * k; W = x1 - x0; ridge = y + h + .02
    tiles(T, (x0, y0 + .04, z1 + over), (x0, ridge, zc), (1, 0, 0), W, key); tiles(T, (x1, y0 + .04, z0 - over), (x1, ridge, zc), (-1, 0, 0), W, key, wave=False)
    T.tube('rooftile', [(x0 - .02, ridge + .015, zc), (x1 + .02, ridge + .015, zc)], .095, T.n(8, 4), caps=(True, True), keep=True, phase=math.pi / 8)
    a = math.degrees(math.atan2(h, d)); L = math.hypot(d + over, h + over * k)
    for x, sg in ((x0, -1), (x1, 1)):
        peak(T, (x + sg * .004, ridge - .01, zc), (sg, 0, 0), a)
        for s in (-1, 1):
            with T.at(x, y0, zc + s * (d + over), pitch=(a if s < 0 else -a)): T.box(barge, (-.018, .018), (-.16, .055), (0, L) if s < 0 else (-L, 0), 0, keep=True, grain='z'); T.far or T.box(barge, (min(-sg * .02, sg * .10), max(-sg * .02, sg * .10)), (.052, .072), (0, L) if s < 0 else (-L, 0), 0, grain='z')
    for s in (-1, 1):
        z = zc + s * (d + over); T.far or T.box(barge, (x0, x1), (y0 - .10, y0 + .035), (z - s * .03 - .012, z - s * .03 + .012), 0, grain='x'); q = [[(x0, y0 - .02, z), (x1, y0 - .02, z), (x1, y - .02, zc + s * d), (x0, y - .02, zc + s * d)]]; q = np.array(q)[:, ::s]; T.quads('things', q[:, ::-1] if np.cross(q[0, 1] - q[0, 0], q[0, 2] - q[0, 0])[1] > 0 else q, np.tile(Reg('white_wood').uv(2, .1), (4, 1)), None, 5)
        if not T.far: P = np.array([[(xx, y0 - .01 - .055 * math.sin(t), z + s * (.075 - .06 * math.cos(t))) for t in np.linspace(0, math.pi, 5)] for xx in (x0 - .03, x1 + .03)]); U = np.tile(Reg('dark').full(.5, .5), (*P.shape[:2], 1)); T.sheet_raw('things', P, U, None, 60); T.sheet_raw('things', P, U, None, 60, flip=True); xx = x1 - .10 if s > 0 else x0 + .10; T.tube('dark', [(xx, y0 - .06, z + s * .07), (xx, y0 - .20, z + s * .05), (xx, y - .30, zc + s * (d + .07)), (xx, .25, zc + s * (d + .07)), (xx, .12, zc + s * (d + .17))], .038, 6)
def chimney(T, x, z, y0, y1, w=.62, d=.50):
    T.box('brick', (x - w / 2, x + w / 2), (y0, y1), (z - d / 2, z + d / 2), 0, skip='yY', keep=True, faces={k: 'brick' for k in 'xXzZ'}); T.box('concrete', (x - w / 2 - .05, x + w / 2 + .05), (y1, y1 + .07), (z - d / 2 - .05, z + d / 2 + .05), .01, keep=True); T.box('galv', (x - w / 2 - .06, x + w / 2 + .06), (y0, y0 + .30), (z - d / 2 - .06, z + d / 2 + .06), 0, skip='yY') if not T.far else None
    if not T.far: [T.box('dark', (x + a - .012, x + a + .012), (y1 + .07, y1 + .25), (z + b - .012, z + b + .012)) for a in (-.22, .22) for b in (-.16, .16)]; T.box('dark', (x - .33, x + .33), (y1 + .25, y1 + .265), (z - .27, z + .27)); T.lathe('rust', [(.10, y1 + .05), (.10, y1 + .17), (.08, y1 + .17)], 8, x, 0, z)
def corner(T, x, z, y0, y1, sx, sz, w=.13, key='white_wood'):
    """The white boards that meet at the corner of a house."""
    T.box(key, (x - sx * (w - .03), x + sx * .030), (y0, y1), (z, z + sz * .030), 0, skip='yY', keep=True); T.box(key, (x, x + sx * .030), (y0, y1), (z - sz * (w - .03), z), 0, skip='yY', keep=True)
def railing(T, a, b, y0, h=.85, key='white_wood', step=.13):
    """Turned into straight bars: a rail on top, one below, square balusters."""
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); yaw = math.degrees(math.atan2(-(b - a)[2], (b - a)[0]))
    with T.at(*a, yaw=yaw):
        T.box(key, (0, L), (y0 + h - .045, y0 + h), (-.045, .045), .006, keep=True); T.box(key, (0, L), (y0 + .09, y0 + .14), (-.02, .02), keep=True)
        if T.far: return
        n = max(1, round(L / step))
        for i in range(1, n): x = i * L / n; T.box(key, (x - .019, x + .019), (y0 + .14, y0 + h - .045), (-.012, .012), skip='yY')
def door(T, o, r, x, y, w, h, key='door_green'):
    """A panelled front door in its casing."""
    r = unit(r); n = np.cross(r, vec(0, 1, 0)); O = np.asarray(o, float); P = lambda a, b, z: O + r * a + vec(0, b, 0) + n * z; z = -.05 if not T.far else .012; T.quads('things', [P(x, y, z), P(x + w, y, z), P(x + w, y + h, z), P(x, y + h, z)], Reg(key).full([0, 1, 1, 0], [0, 0, 1, 1]))
    if T.far: return (x, y, x + w, y + h)
    B = lambda *a, **k: board(T, o, r, *a, **k); c = .11; [B(a, b, y, y + h, 0, .03, skip='zy') for a, b in ((x - c, x), (x + w, x + w + c))]; B(x - c - .03, x + w + c + .03, y + h, y + h + .13, 0, .036); B(x - c - .04, x + w + c + .04, y + h + .13, y + h + .155, 0, .07); T.quads('things', [[P(x, y, 0), P(x, y, -.05), P(x, y + h, -.05), P(x, y + h, 0)], [P(x + w, y, -.05), P(x + w, y, 0), P(x + w, y + h, 0), P(x + w, y + h, -.05)], [P(x, y + h, -.05), P(x + w, y + h, -.05), P(x + w, y + h, 0), P(x, y + h, 0)]], np.tile(Reg('white_wood').uv(3, .05), (12, 1)), None, 5); B(x - .04, x + w + .04, y - .05, y, -.05, .10, key='grey_wood'); p = P(x + w * .90, y + h * .47, -.03); T.tube('brass', [p, p + n * .05, p + n * .05 - r * .11], .010, 5); return (x, y, x + w, y + h)
def lantern(T, p, n):
    """A lamp beside a door."""
    p, n = np.asarray(p, float), unit(n); T.far or T.tube('dark', [p, p + n * .10 + vec(0, .10, 0), p + n * .17 + vec(0, .08, 0)], .010, 5); c = p + n * .17; T.lathe('dark', [(.085, .05), (.03, .09), (0, .095)], 8, *c); T.lathe(None, [(.035, -.12), (.055, .05)], T.n(8, 4), *c, mat='lamp', colour=(1, .72, .42), keep=True); T.lathe('dark', [(0, -.135), (.045, -.13), (.040, -.115)], 8, *c); T.lamp(c - vec(0, .04, 0), (1, .72, .42), 'window')
def plinth(T, x0, x1, z0, z1, y): 
    for r, o, w in (((1, 0, 0), (x0, -.35, z1), x1 - x0), ((-1, 0, 0), (x1, -.35, z0), x1 - x0), ((0, 0, -1), (x1, -.35, z1), z1 - z0), ((0, 0, 1), (x0, -.35, z0), z1 - z0)):
        n = max(1, round(w / 1.1)) if not T.far else 1
        for i in range(n): a = np.asarray(o, float) + np.array(r) * w * i / n; T.quads('things', [a, a + np.array(r) * w / n, a + np.array(r) * w / n + vec(0, y + .35, 0), a + vec(0, y + .35, 0)], Reg('granite').full([0, 1, 1, 0], [0, 0, 1, 1]), None, 5)

@model('cottage_a', 'buildings', reach=2.5)
def cottage_a(T):
    """A red cottage of one floor and an attic: five windows to the front, a veranda with a small gable over the door."""
    X, Z, y0, H, h = 3.7, 2.55, .34, 2.95, 2.35; plinth(T, -X + .03, X - .03, -Z + .03, Z - .03, y0)
    front, back, left, right = ((-X, 0, Z), (1, 0, 0)), ((X, 0, -Z), (-1, 0, 0)), ((-X, 0, -Z), (0, 0, 1)), ((X, 0, Z), (0, 0, -1)); L, D = 2 * X, 2 * Z; gable = [(0, y0), (D, y0), (D, H), (D / 2, H + h), (0, H)]
    f = [casement(T, *front, x, 1.12, 1.0, 1.28) for x in (.62, 5.78)] + [casement(T, *front, x, 1.12, .62, 1.28, 1) for x in (2.12, 4.66)]; f.append(door(T, *front, 3.24, .42, .92, 2.05)); clad_wall(T, *front, rect(0, y0, L, H), f)
    b = [casement(T, *back, x, 1.12, 1.0, 1.28) for x in (.9, 3.2, 5.5)]; clad_wall(T, *back, rect(0, y0, L, H), b, every=2)
    for s, xs in ((left, (.75, 3.35)), (right, (.75, 3.35))): q = [casement(T, *s, x, 1.12, 1.0, 1.28) for x in xs] + [casement(T, *s, D / 2 - .45, 3.30, .90, 1.0, 2, 2)]; clad_wall(T, *s, gable, q, every=2 if s is left else 1)
    for sx in (-1, 1):
        for sz in (-1, 1): corner(T, sx * X, sz * Z, y0, H - .02, sx, sz)
    gable_roof(T, -X - .32, X + .32, -Z, Z, H, h); chimney(T, .55, -.35, H + h - .75, H + h + .62)
    # Veranda: deck, posts, railings, its own little roof
    vx, vz = 1.35, Z + 1.55; T.box('grey_wood', (-vx, vx), (.28, .36), (Z, vz), .006, keep=True, skip='z', grain='x'); T.box('white_wood', (-vx + .02, vx - .02), (.02, .28), (Z, vz - .03), skip='zyY', keep=True)
    for i, (d, y) in enumerate(((.62, .12), (.34, .24))): T.box('granite', (-.62, .62), (-.1, y), (vz - .02, vz + d), .02, keep=not i)
    for sx in (-1, 1):
        T.box('white_wood', (sx * vx - .055, sx * vx + .055), (.36, 2.62), (vz - .11, vz), .010, skip='yY', keep=True); T.box('white_wood', (sx * vx - .055, sx * vx + .055), (.36, 2.62), (Z, Z + .06), skip='yYz'); T.far or T.box('white_wood', (sx * .70 - .045, sx * .70 + .045), (.36, 2.62), (vz - .10, vz - .01), .006, skip='yY')
        railing(T, (sx * vx, 0, vz - .055), (sx * vx, 0, Z + .05), .36); railing(T, *(((-vx, 0, vz - .055), (-.70, 0, vz - .055)) if sx < 0 else ((.70, 0, vz - .055), (vx, 0, vz - .055))), .36)
        for x_, s_ in ((sx * vx, -sx), (sx * .70, sx)): T.far or T.prism('white_wood', [(x_, 2.62), (x_ + s_ * .30, 2.62), (x_ + s_ * .24, 2.54), (x_ + s_ * .10, 2.44), (x_, 2.26)], vz - .075, vz - .045, 0)
    for z in (vz - .055, Z + .05): T.box('white_wood', (-vx - .06, vx + .06), (2.62, 2.78), (z - .055, z + .055), .008, keep=z > Z + .1)
    for sx in (-1, 1): T.box('white_wood', (sx * vx - .05, sx * vx + .05), (2.62, 2.78), (Z, vz), keep=True, skip='zZ')
    hh = .85; ov = .25; clad_wall(T, (-vx, 2.78, vz - .02), (1, 0, 0), [(0, 0), (2 * vx, 0), (vx, hh)], (), battens=False)
    for sx in (-1, 1): tiles(T, (sx * (vx + ov), 2.78 - ov * hh / vx + .03, vz + .22 if sx > 0 else Z - 1.2), (0, 2.78 + hh + .03, vz + .22 if sx > 0 else Z - 1.2), (0, 0, -sx), vz + .22 - Z + 1.2, wave=False)
    a = math.degrees(math.atan2(hh, vx)); L_ = math.hypot(vx + ov, hh * (vx + ov) / vx)
    for sx in (-1, 1):
        with T.at(sx * (vx + ov), 2.78 - ov * hh / vx, vz + .22, roll=-sx * a): T.box('white_wood', (0, -sx * L_), (-.13, .05), (-.015, .02), grain='x', keep=True)
    peak(T, (0, 2.78 + hh, vz + .225), (0, 0, 1), a, .15); T.tube('rooftile', [(0, 2.80 + hh + .02, vz + .24), (0, 2.80 + hh + .02, Z - .6)], .085, T.n(7, 3), keep=True); T.quads('things', [[(-vx, 2.70, vz), (-vx, 2.70, Z), (vx, 2.70, Z), (vx, 2.70, vz)][::-1]], np.tile(Reg('white_wood').uv(2, .1), (4, 1)))
    lantern(T, (.80, 2.05, Z + .02), (0, 0, 1))
    if not T.far:
        with T.at(-.98, .36, Z + .55, yaw=72): T.box('white_wood', (-.55, .55), (.40, .44), (-.20, .20), .008); [T.box('white_wood', (x - .03, x + .03), (0, .40), (z - .03, z + .03)) for x in (-.50, .50) for z in (-.16, .16)]; T.box('white_wood', (-.55, .55), (.62, .84), (-.23, -.20)); [T.box('white_wood', (x - .03, x + .03), (.44, .84), (-.23, -.19)) for x in (-.5, .5)]
        for x, k in ((.98, .20), (-.50, .15)): T.lathe('rust', [(k * .62, .36), (k * .85, .36 + k * 1.2), (k * .92, .36 + k * 1.25), (k * .80, .36 + k * 1.2)], 9, x, 0, vz - .32); [stone_like(T, (x + dx, .36 + k * 1.55, vz - .32 + dz), k * .55, i) for i, (dx, dz) in enumerate(((.05, 0), (-.06, .04), (0, -.06)))]
        T.box('dark', (-.42, .42), (.361, .375), (Z + .10, Z + .55)); T.tube('white', [(-X - .05, 3.0, 1.0), (-X - .10, 3.05, 1.0)], .02, 5)
    T.hull((X, 2.2, Z), (0, 2.2, 0)); T.hull((vx, 1.4, .8), (0, 1.4, Z + .8)); T.info['door'] = [0, .36, Z]; T.info['chimney'] = [.55, round(H + h + .9, 2), -.35]
def stone_like(T, c, s, seed):
    """A small bush in a pot: a rough green ball."""
    n, m = 6, 3; w, v = np.linspace(0, TAU, n + 1), np.linspace(-1, 1, m + 1) * math.pi / 2; P = np.array([[(math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b)) for b in v] for a in w]); k = 1 + .45 * wobble(P * 3, seed + 90); T.sheet_raw('things', P * k[..., None] * s + np.asarray(c), Reg('leaves').full(np.repeat(np.linspace(0, 1, n + 1)[:, None], m + 1, 1), np.repeat(np.linspace(0, 1, m + 1)[None], n + 1, 0)), None, 20)

@model('cottage_b', 'buildings', reach=2.5)
def cottage_b(T):
    """A larger one: a cross gable over a glazed porch, green door, an outside stair, a flagpole bracket."""
    X, Z, y0, H, h = 4.4, 2.75, .42, 3.05, 2.55; plinth(T, -X + .03, X - .03, -Z + .03, Z - .03, y0); L, D = 2 * X, 2 * Z
    front, back, left, right = ((-X, 0, Z), (1, 0, 0)), ((X, 0, -Z), (-1, 0, 0)), ((-X, 0, -Z), (0, 0, 1)), ((X, 0, Z), (0, 0, -1)); gable = [(0, y0), (D, y0), (D, H), (D / 2, H + h), (0, H)]; G = 1.55   # half width of the cross gable
    f = [casement(T, *front, x, 1.22, 1.05, 1.32) for x in (.95, 6.80)]; clad_wall(T, *front, rect(0, y0, L, H), f)
    b = [casement(T, *back, x, 1.22, 1.05, 1.32) for x in (.9, 5.2, 6.95)] + [door(T, *back, 3.3, .46, .90, 2.0)]; clad_wall(T, *back, rect(0, y0, L, H), b, every=2)
    for s in (left, right): q = [casement(T, *s, x, 1.22, 1.05, 1.32) for x in (.85, 3.6)] + [casement(T, *s, D / 2 - .5, 3.45, 1.0, 1.10, 2, 2)]; clad_wall(T, *s, gable, q, every=2 if s is left else 1)
    for sx in (-1, 1):
        for sz in (-1, 1): corner(T, sx * X, sz * Z, y0, H - .02, sx, sz)
    gable_roof(T, -X - .34, X + .34, -Z, Z, H, h); chimney(T, -1.9, -.30, H + h - .85, H + h + .66); chimney(T, 2.3, -.30, H + h - .85, H + h + .50, .50, .46) if not T.far else None
    # Cross gable: front wall flush with the house, its own roof that runs back into the big one
    gy, gh = 4.25, 1.55; zf = Z + .02; c = (-G, H - .30, zf); w = casement(T, c, (1, 0, 0), G - .60, .55, 1.20, 1.15); clad_wall(T, c, (1, 0, 0), [(0, 0), (2 * G, 0), (2 * G, gy - H + .30), (G, gy - H + .30 + gh), (0, gy - H + .30)], [w])
    for sx in (-1, 1): clad_wall(T, (sx * G, H - .2, zf if sx > 0 else 0), (0, 0, -sx), rect(0, 0, zf, gy - H + .2), (), battens=False); T.box('white_wood', (sx * G - (.10 if sx > 0 else .03), sx * G + (.03 if sx > 0 else .10)), (H - .28, gy), (zf, zf + .03), skip='yYz', keep=True)
    ov = .28; ze = zf + .30; back_ = -.35
    for sx in (-1, 1):
        tiles(T, (sx * (G + ov), gy - ov * gh / G + .03, ze if sx > 0 else back_), (0, gy + gh + .03, ze if sx > 0 else back_), (0, 0, -sx), ze - back_, wave=False); a = math.degrees(math.atan2(gh, G)); L_ = math.hypot(G + ov, gh * (G + ov) / G)
        with T.at(sx * (G + ov), gy - ov * gh / G, ze, roll=-sx * a): T.box('white_wood', (0, -sx * L_), (-.15, .055), (-.018, .022), grain='x', keep=True)
    peak(T, (0, gy + gh, ze + .005), (0, 0, 1), a, .18); T.tube('rooftile', [(0, gy + gh + .05, ze + .02), (0, gy + gh + .05, back_)], .092, T.n(8, 3), keep=True)
    # Glazed porch with a flat roof that serves as a balcony
    px, pz = 1.45, Z + 1.70; T.box('granite', (-px, px), (-.35, .40), (Z, pz), .02, skip='zyY', keep=True) if T.far else plinth(T, -px + .02, px - .02, Z - .1, pz - .02, .42)
    pf, pl, pr = ((-px, 0, pz), (1, 0, 0)), ((-px, 0, Z), (0, 0, 1)), ((px, 0, pz), (0, 0, -1)); d_ = door(T, *pf, px - .46, .46, .92, 2.05, 'door_glass'); q = [casement(T, *pf, x, 1.30, .68, 1.12, 2, 3, case=.07) for x in (.17, 2.05)] + [d_]; clad_wall(T, *pf, rect(0, .42, 2 * px, 2.85), q); D2 = pz - Z
    for s in (pl, pr): clad_wall(T, *s, rect(0, .42, D2, 2.85), [casement(T, *s, .24, 1.30, 1.20, 1.12, 3, 3, case=.07)])
    for sx in (-1, 1): corner(T, sx * px, pz, .42, 2.85, sx, 1, .11)
    T.box('white_wood', (-px - .12, px + .12), (2.83, 3.00), (Z, pz + .12), .010, keep=True, skip='z'); T.box('galv', (-px - .14, px + .14), (3.00, 3.02), (Z, pz + .14), 0, skip='zy', keep=True)
    for sx in (-1, 1): railing(T, (sx * px, 0, pz), (sx * px, 0, Z + .05), 3.02, .80); T.box('white_wood', (sx * px - .05, sx * px + .05), (3.02, 3.92), (pz - .05, pz + .05), .008, keep=True); T.far or T.ball('white', (sx * px, 3.96, pz), .055, 8)
    railing(T, (-px, 0, pz), (px, 0, pz), 3.02, .80)
    for i, (d, y) in enumerate(((.95, .14), (.62, .28), (.30, .42))): T.box('granite', (-.75, .75), (-.1, y), (pz - .02, pz + d), .015, keep=i != 1)
    lantern(T, (0, 2.80, pz + .06), (0, 0, 1))
    if not T.far:
        T.box('grey_wood', (-3.9, -2.3), (.44, .49), (Z + .16, Z + .56), .006); [T.box('grey_wood', (x - .03, x + .03), (0, .44), (Z + .20, Z + .52)) for x in (-3.75, -2.45)]; T.box('grey_wood', (-3.9, -2.3), (.72, .92), (Z + .18, Z + .21)); [T.box('grey_wood', (x - .03, x + .03), (.44, .90), (Z + .145, Z + .18)) for x in (-3.70, -2.50)]
        [T.lathe('rust', [(.10, 0), (.14, .22), (.155, .23), (.13, .22)], 9, x, 0, Z + 1.35) or [stone_like(T, (x + dx, .32, Z + 1.35 + dz), .10, i) for i, (dx, dz) in enumerate(((.05, 0), (-.05, .04)))] for x in (-1.85, 1.85)]
    T.hull((X, 2.3, Z), (0, 2.3, 0)); T.hull((px, 1.5, .87), (0, 1.5, Z + .87)); T.info['door'] = [0, .42, pz]; T.info['chimney'] = [-1.9, round(H + h + .95, 2), -.30]

@model('shed', 'buildings', reach=1.8)
def shed(T):
    """An old shed of grey boards with a sheet roof, a sagging door, tools and a ladder along the wall."""
    X, Z, H, h = 1.75, 1.30, 2.05, .95; L, D = 2 * X, 2 * Z; front, back, left, right = ((-X, 0, Z), (1, 0, 0)), ((X, 0, -Z), (-1, 0, 0)), ((-X, 0, -Z), (0, 0, 1)), ((X, 0, Z), (0, 0, -1)); y0 = .14; gable = [(0, y0), (D, y0), (D, H), (D / 2, H + h), (0, H)]
    for x in (-X + .15, 0, X - .15):
        for z in (-Z + .15, Z - .15): T.box('granite', (x - .16, x + .16), (-.25, .16), (z - .15, z + .15), .03) if not T.far else None
    w = casement(T, *front, 2.45, 1.15, .55, .55, 2, 1, 'grey_wood', case=.07); d = (.55, .20, 1.45, 1.98); clad_wall(T, *front, rect(0, y0, L, H), [w, d], 'grey_wood', every=2); clad_wall(T, *back, rect(0, y0, L, H), (), 'grey_wood', every=2); [clad_wall(T, *s, gable, (), 'grey_wood', every=2) for s in (left, right)]
    with T.at(-X + .55, .20, Z, yaw=-14): T.wall('grey_wood', (0, 0, .03), (1, 0, 0), (0, 1, 0), rect(0, 0, .90, 1.76), grain=1); T.wall('grey_wood', (.9, 0, -.005), (-1, 0, 0), (0, 1, 0), rect(0, 0, .90, 1.76), grain=1); T.box('grey_wood', (0, .90), (0, 1.76), (-.005, .03), skip='zZ'); [T.box('grey_wood', (.02, .88), (y, y + .12), (.03, .055)) for y in (.25, 1.35)]; T.far or T.tube('grey_wood', [(.06, .42, .045), (.84, 1.32, .045)], .05, 4, flat=.4, smooth=10); [T.box('rust', (-.06, .46), (y + .035, y + .085), (.055, .062)) for y in (.25, 1.35)]; T.tube('rust', [(.80, .95, .03), (.80, .95, .075), (.80, .83, .075), (.80, .83, .03)], .007, 4)
    T.quads('things', [[(-X + .55, .2, Z - .06), (-X + 1.45, .2, Z - .06), (-X + 1.45, 1.98, Z - .06), (-X + .55, 1.98, Z - .06)]], np.tile(Reg('ink').full(.5, .5), (4, 1)))
    for sx in (-1, 1):
        for sz in (-1, 1): T.box('grey_wood', (sx * X - .06, sx * X + .06), (0, H), (sz * Z - .06, sz * Z + .06), .006, skip='yY', keep=True)
    # Corrugated sheet: a wave along x
    ov = .22; k = h / Z; n = T.n(38, 1); xs = np.linspace(-X - .22, X + .22, n + 1); wv = .012 * np.cos(np.arange(n + 1) * math.pi) if not T.far else np.zeros(n + 1); R = Reg('rustsheet')
    for s in (-1, 1):
        ys = np.array([0, 1.0]); P = np.array([[(x, (H - ov * k + .05) + (h + ov * k) * t + v, s * ((Z + ov) * (1 - t))) for t in ys] for x, v in zip(xs, wv)]); U = R.full(np.repeat(((xs - xs[0]) / np.ptp(xs))[:, None], 2, 1), np.repeat(ys[None], n + 1, 0)); T.sheet_raw('things', P, U, None, 70, flip=s < 0); T.sheet_raw('things', P - vec(0, .006, 0), U, None, 70, flip=s > 0)
        for x in (-X - .19, X + .19): a = math.degrees(math.atan2(h, Z)); T.tube('grey_wood', [(x, H - ov * k - .02, s * (Z + ov)), (x, H + h - .02, 0)], .055, 4, phase=math.pi / 4, smooth=10, keep=True)
    T.prism('galv', [(-.16, H + h - .045), (0, H + h + .075), (.16, H + h - .045), (0, H + h + .055)], -X - .24, X + .24, 0, plane='zy') if not T.far else None
    if not T.far:
        for dx in (-.19, .19): T.tube('grey_wood', [(X - .55 + dx, 0, Z + .62), (X - .55 + dx * .85, 2.35, Z + .14)], .026, 5)
        for i in range(8): t = .08 + i * .12; T.rod('grey_wood', (X - .55 - .19, 2.35 * t, Z + .62 - .48 * t), (X - .55 + .19, 2.35 * t, Z + .62 - .48 * t), .014, 5, caps=(False, False))
        T.lathe('blue', [(0, .0), (.27, .0), (.275, .30), (.285, .32), (.275, .60), (.285, .62), (.28, .88), (.265, .88), (.26, .80), (0, .80)], 14, -X - .36, 0, .5); T.tube('grey_wood', [(X + .10, 0, .7), (X + .06, 1.35, .62)], .016, 5); T.box('steel', (X + .04, X + .08), (0, .30), (.58, .82), .004); T.box('tar_wood', (-X - .30, -X - .06), (0, .22), (-.9, -.2), .02)
        a = np.linspace(0, TAU, 15); T.tube('rust', np.c_[np.sin(a) * .24 + .28, np.cos(a) * .24 + 1.55, 0 * a + Z + .05], .012, 5, closed=True)
    T.hull((X, 1.2, Z), (0, 1.2, 0))

@model('woodstore', 'buildings', reach=1.0)
def woodstore(T):
    """Firewood for the winter under a lean-to roof: split birch and pine, bark outwards here and there."""
    X, Z, y0 = 1.55, .50, .12; r = np.random.default_rng(12)
    for x in (-X, 0, X):
        for z, h in ((Z - .05, 1.98), (-Z + .05, 1.72)): T.box('grey_wood', (x - .045, x + .045), (-.2, h), (z - .045, z + .045), .006, skip='yY', keep=True)
    for z in (-Z + .15, Z - .15): T.box('grey_wood', (-X, X), (.05, y0), (z - .05, z + .05), .004, keep=z > 0)
    for i in range(T.n(5, 0)): T.box('grey_wood', (-X - .02, X + .02), (.30 + i * .32, .40 + i * .32), (-Z + .0, -Z + .02))
    for s in (-1, 1): [T.box('grey_wood', (s * X - .02 + s * .055, s * X + s * .055), (.35 + i * .42, .46 + i * .42), (-Z, Z)) for i in range(T.n(4, 0))]
    a = math.degrees(math.atan2(.26, 2 * Z - .1))
    with T.at(0, 2.06, Z + .20, pitch=a): T.wall('grey_wood', (-X - .2, .025, 0), (1, 0, 0), (0, 0, -1), rect(0, 0, 2 * X + .4, 1.42), grain=1); T.quads('things', [[(-X - .2, 0, -1.42), (X + .2, 0, -1.42), (X + .2, 0, 0), (-X - .2, 0, 0)]], Reg('grey_wood').uv([0, 3.5, 3.5, 0], [.6, .6, .02, .02])); T.box('grey_wood', (-X - .2, X + .2), (-.05, .035), (-.01, .015), keep=True); [T.box('grey_wood', (x - .03, x + .03), (-.09, -.0), (-1.40, -.02)) for x in (-X, 0, X)]; T.far or T.box('tar', (-X - .2, X + .2), (.028, .034), (-1.42, -.02))
    if T.far: T.box('logs', (-X + .05, X - .05), (y0, 1.50), (-Z + .06, Z - .10), faces=dict(Z='logs'), keep=True, skip='y'); T.hull((X, 1.0, Z), (0, 1.0, 0)); return
    ring = lambda q, k, w0: [(q * r.uniform(.86, 1.12) * math.cos(t), q * r.uniform(.86, 1.12) * math.sin(t)) for t in np.linspace(0, TAU, k + 1)[:-1] + w0]; B, E = Reg('birch'), Reg('endgrain')
    for bay in (-1, 1):
        x0, x1 = (-X + .05, -.05) if bay < 0 else (.05, X - .05); T.box('logs', (x0, x1), (y0, 1.36 if bay < 0 else 1.10), (-Z + .06, Z - .16), faces=dict(Z='logs', Y='birch'), skip='y'); y, row = y0, 0; top = 1.52 if bay < 0 else 1.22
        while y < top - .06:
            x = x0 + r.uniform(0, .05)
            while x < x1 - .05:
                q = r.uniform(.066, .108); w0 = r.uniform(0, 6); split = r.random() < .80; p = np.array(ring(q, 7, w0)) if not split else np.array([(0, 0), *[(1.55 * q * math.cos(t), 1.55 * q * math.sin(t)) for t in np.linspace(w0, w0 + math.radians(r.uniform(75, 105)), 4)]]); p -= p.mean(0) if split else 0; w_ = np.ptp(p[:, 0]); cx, cy = x + w_ / 2, y + .078 + r.normal(0, .010); x += w_ * .93
                if x > x1 + .03: break
                z1 = Z - .10 + r.uniform(-.035, .045); z0 = z1 - (.35 if y > top - .25 else .12); c3 = np.c_[p + [cx, cy], np.full(len(p), z1)]; b3 = np.c_[p + [cx, cy], np.full(len(p), z0)]; k = len(p); t0 = r.uniform(0, 6); R_ = np.array([[math.cos(t0), -math.sin(t0)], [math.sin(t0), math.cos(t0)]]); u = (p - p[0] * split) @ R_ / (q * 4.2) + (.42, .5); f = [[0, i, i + 1] for i in range(1, k - 1)]; U = E.full(u[:, 0], u[:, 1]); area = np.cross(c3[f[0][1]] - c3[f[0][0]], c3[f[0][2]] - c3[f[0][0]])[2]; f = f if area > 0 else [g[::-1] for g in f]; T.add('things', c3[f], U[f], None, 5)
                for i in range(k): j = (i + 1) % k; bark = not split or 0 < i < k - 1; reg_ = B if bark else E; v0 = r.uniform(0, .5); u_ = reg_.full([v0, v0 + .4, v0 + .4, v0], [.05, .05, .9, .9]) if bark else E.full([.2, .8, .8, .2], [.45, .45, .5, .5]); qd = [b3[i], b3[j], c3[j], c3[i]]; T.quads('things', [qd if area > 0 else qd[::-1]], u_ if area > 0 else u_[::-1], None, 35)
            y += .142; row += 1
    T.tube('grey_wood', [(X + .16, .0, .30), (X + .10, .80, .22)], .016, 5); T.prism('steel', [(X - .02, .74), (X + .16, .70), (X + .17, .86), (X + .0, .80)], .205, .235, .004); T.lathe('tar_wood', [(.20, -.05), (.19, .30), (.18, .305), (0, .305)], 10, X + .62, 0, .55); T.hull((X, 1.0, Z), (0, 1.0, 0))

@model('bus_shelter', 'buildings', reach=1.6)
def bus_shelter(T):
    """The wooden shelter at a country bus stop: open to the road, a bench, a timetable, a waste bin."""
    X, Z, H = 1.45, .80, 2.25; L, D = 2 * X, 2 * Z; hb = .32; T.box('concrete', (-X - .15, X + .15), (-.25, .10), (-Z - .12, Z + .35), .02, keep=True, skip='y')
    back, left, right = ((X, 0, -Z), (-1, 0, 0)), ((-X, 0, -Z), (0, 0, 1)), ((X, 0, Z), (0, 0, -1)); side = lambda flip: [(0, .14), (D, .14), (D, H), (0, H - hb)] if not flip else [(0, .14), (D, .14), (D, H - hb), (0, H)]
    clad_wall(T, *back, rect(0, .14, L, H - hb)); wl = (.45, 1.05, 1.15, 1.70); wr = (.45, 1.05, 1.15, 1.70); clad_wall(T, *left, side(False), [wl]); clad_wall(T, *right, side(True), [wr])
    for o, r, outline, holes in (((-X + .03, 0, -Z + .03), (1, 0, 0), rect(0, .14, L - .06, H - hb), []), ((X - .03, 0, -Z), (0, 0, 1), side(False), [wl]), ((-X + .03, 0, Z), (0, 0, -1), side(True), [wr])): T.wall('timber', o, r, (0, 1, 0), outline, holes, grain=1)
    if not T.far:
        for o, r, w in ((*left, wl), (*right, wr)):
            for q in ((w[0] - .07, w[2] + .07, w[3], w[3] + .07), (w[0] - .07, w[2] + .07, w[1] - .07, w[1])): board(T, o, r, *q, 0, .025)
            for q in ((w[0] - .07, w[0], w[1], w[3]), (w[2], w[2] + .07, w[1], w[3])): board(T, o, r, *q, 0, .025)
            board(T, o, r, w[0], w[2], w[1], w[1] + .02, -.04, 0); board(T, o, r, w[0], w[2], w[3] - .02, w[3], -.04, 0)
            n = np.cross(unit(r), vec(0, 1, 0)); O = np.asarray(o, float) - n * .015; r_ = unit(r); T.quads('glass', [O + r_ * w[0] + vec(0, w[1], 0), O + r_ * w[2] + vec(0, w[1], 0), O + r_ * w[2] + vec(0, w[3], 0), O + r_ * w[0] + vec(0, w[3], 0)], np.zeros((4, 2)))
    for sx in (-1, 1): T.box('white_wood', (sx * X - .06, sx * X + .06), (.10, H), (Z - .06, Z + .06), .008, skip='yY', keep=True); corner(T, sx * X, -Z, .14, H - hb, sx, -1, .11); T.far or T.prism('white_wood', [(sx * X, H - .02), (sx * (X - .34), H - .02), (sx * (X - .28), H - .10), (sx * X, H - .40)], Z - .02, Z + .02, 0)
    T.box('white_wood', (-X, X), (H - .16, H + .02), (Z - .05, Z + .05), .006, keep=True)
    a = math.degrees(math.atan2(hb, D)); Lr = (D + .62) / math.cos(math.radians(a))
    with T.at(0, H + .055, Z + .36, pitch=a):
        T.wall('grey_wood', (-X - .25, .0, 0), (1, 0, 0), (0, 0, -1), rect(0, 0, L + .5, Lr), grain=1); T.quads('things', [[(-X - .25, -.03, -Lr), (X + .25, -.03, -Lr), (X + .25, -.03, 0), (-X - .25, -.03, 0)]], Reg('timber').uv([0, 3.4, 3.4, 0], [.48, .48, .02, .02]))
        for q in (((-X - .27, X + .27), (-.15, .03), (-.005, .022)), ((-X - .27, X + .27), (-.15, .03), (-Lr - .02, -Lr))): T.box('white_wood', *q, keep=True, grain='x')
        for x in (-X - .26, X + .26): T.box('white_wood', (x - .014, x + .014), (-.15, .03), (-Lr, 0), keep=True, grain='z')
        for i in range(T.n(5, 0)): x = -X + i * L / 4; T.box('timber', (x - .025, x + .025), (-.11, -.03), (-Lr + .05, -.05), skip='Y')
    for i in range(T.n(4, 1)): T.box('grey_wood', (-X + .06, X - .06), (.50, .535), (-Z + .08 + i * .11, -Z + (.17 if not T.far else .50) + i * .11), .004, keep=True)
    for x in (-X + .25, 0, X - .25): T.box('grey_wood', (x - .03, x + .03), (.10, .50), (-Z + .08, -Z + .46), skip='yY')
    T.box('alu', (-.95, -.47), (1.15, 1.80), (-Z + .032, -Z + .055), .004, faces=dict(Z='timetable'), keep=True); T.box('grey', (X - .36, X - .06), (.42, .92), (Z - .62, Z - .34), .02); T.box('ink', (X - .33, X - .09), (.86, .925), (Z - .59, Z - .37)); T.box('steel', (X - .09, X - .05), (.40, 1.0), (Z - .50, Z - .46))
    if not T.far: T.sign('things', (.30, 1.22, -Z + .035), (1, .02, 0), (-.02, 1, 0), .30, .42, 'poster'); T.sign('things', (.72, 1.30, -Z + .035), (1, -.05, 0), (.05, 1, 0), .21, .30, 'note'); T.box('offwhite', (-.30, -.22), (.102, .106), (-.1, .02)); T.lathe('red', [(.0, .10), (.033, .10), (.033, .215), (0, .215)], 8, .92, 0, -.42)
    T.info['bench'] = [0, .54, -Z + .28]; T.info['timetable'] = [-.71, 1.47, -Z + .055]; T.hull((X, 1.1, .05), (0, 1.1, -Z)); [T.hull((.05, 1.1, Z), (s * X, 1.1, 0)) for s in (-1, 1)]

@model('kiosk', 'buildings', reach=1.6)
def kiosk(T):
    """A snack stall on wheels: hatch open, awning over the counter, menu, mustard and ketchup, a coffee urn, lamps on a string."""
    X, Z, y0, H = 1.55, 1.0, .42, 2.55; L = 2 * X; hole = (.35, 1.30, 2.75, 2.18)
    W = Reg('panel'); P = lambda o, r, w, h: T.quads('tint', [np.asarray(o, float), np.asarray(o, float) + np.array(r) * w, np.asarray(o, float) + np.array(r) * w + vec(0, h, 0), np.asarray(o, float) + vec(0, h, 0)], W.full([0, 1, 1, 0], [0, 0, 1, 1]), None, 5)
    x0, x1 = -X + hole[0], -X + hole[2]; P((-X, y0, Z), (1, 0, 0), L, hole[1] - y0); P((-X, hole[1], Z), (1, 0, 0), hole[0], hole[3] - hole[1]); P((x1, hole[1], Z), (1, 0, 0), X - x1, hole[3] - hole[1]); P((-X, hole[3], Z), (1, 0, 0), L, H - hole[3]); P((X, y0, Z), (0, 0, -1), 2 * Z, H - y0); P((X, y0, -Z), (-1, 0, 0), L, H - y0); P((-X, y0, -Z), (0, 0, 1), 2 * Z, H - y0)
    for sx in (-1, 1):
        for sz in (-1, 1): T.box('alu', (sx * X - .025, sx * X + .025), (y0, H), (sz * Z - .025, sz * Z + .025), .006, skip='yY', keep=True)
    T.box('alu', (-X - .03, X + .03), (H - .05, H + .05), (-Z - .03, Z + .03), .012, keep=True); T.box('alu', (-X - .03, X + .03), (y0 - .05, y0 + .03), (-Z - .03, Z + .03), .008, keep=True)
    # Inside: back wall with shelves, worktop, urn, fryer
    i = [[(-X + .03, .9, -Z + .04), (X - .03, .9, -Z + .04), (X - .03, H - .06, -Z + .04), (-X + .03, H - .06, -Z + .04)], [(-X + .04, .9, Z), (-X + .04, .9, -Z), (-X + .04, H - .06, -Z), (-X + .04, H - .06, Z)], [(X - .04, .9, -Z), (X - .04, .9, Z), (X - .04, H - .06, Z), (X - .04, H - .06, -Z)], [(-X, H - .06, -Z), (X, H - .06, -Z), (X, H - .06, Z), (-X, H - .06, Z)], [(-X, .95, Z), (X, .95, Z), (X, .95, -Z), (-X, .95, -Z)]]; T.quads('things', i, np.tile(Reg('offwhite').full(.5, .5), (20, 1)), None, 5)
    if not T.far:
        T.box('alu', (-X + .05, X - .05), (1.02, 1.06), (-Z + .04, -Z + .60)); T.lathe('chrome', [(.15, 1.06), (.15, 1.50), (.10, 1.55), (.10, 1.60), (0, 1.61)], 12, -.85, 0, -Z + .32); T.box('ink', (-.87, -.83), (1.12, 1.18), (-Z + .47, -Z + .55)); T.box('chrome', (-.35, .25), (1.06, 1.28), (-Z + .10, -Z + .55), .01); T.box('ink', (-.30, .20), (1.275, 1.285), (-Z + .14, -Z + .50)); T.box('red', (.55, 1.05), (1.06, 1.72), (-Z + .08, -Z + .50), .012); T.box('ink', (.58, 1.02), (1.10, 1.66), (-Z + .50, -Z + .505))
        for y in (1.80, 2.12):
            T.box('timber', (-X + .1, .45), (y, y + .02), (-Z + .04, -Z + .26))
            for k in range(8): x = -X + .22 + k * .22; c = ('red', 'yellow', 'white', 'orange', 'green', 'blue', 'brown', 'offwhite')[(k * 3 + int(y * 10)) % 8]; T.lathe(c, [(.040, y + .02), (.040, y + .15), (.018, y + .18), (0, y + .18)], 6, x, 0, -Z + .15)
    # Counter board, flap that is held up as an awning
    T.box('timber', (x0 - .05, x1 + .05), (hole[1] - .035, hole[1] + .005), (Z - .18, Z + .34), .008, keep=True); [T.tube('steel', [(x, 1.0, Z), (x, hole[1] - .04, Z + .28)], .010, 4) for x in (x0 + .1, x1 - .1)]
    n = T.n(12, 1); w_ = x1 - x0 + .24; xs = np.linspace(x0 - .12, x1 + .12, n + 1); m = T.n(4, 1); ts = np.linspace(0, 1, m + 1); R = Reg('awning'); y_, zz, rch, dr = 2.26, Z, 1.12, .42; A = np.array([[(x, y_ - dr * t - .05 * math.sin(math.pi * t) + (0 if T.far else .010 * math.cos((x - xs[0]) / (w_ / 6) * TAU) * t), zz + rch * t) for t in ts] for x in xs]); U = R.full(np.repeat(((xs - xs[0]) / w_)[:, None], m + 1, 1), np.repeat(1 - ts[None] * .82, n + 1, 0)); T.sheet_raw('things', A, U, None, 70, flip=True); T.sheet_raw('things', A - vec(0, .004, 0), U, None, 70)
    k = n * 2 if not T.far else 1; x2 = np.linspace(xs[0], xs[-1], k + 1); e = np.array([[(x, y_ - dr + (0 if s_ else -.17 + (.03 * abs(math.sin((x - xs[0]) / (w_ / 12) * math.pi)) if not T.far else 0) * -1), zz + rch + .004) for s_ in (0, 1)] for x in x2]); U = R.full(np.repeat(((x2 - x2[0]) / w_)[:, None], 2, 1), np.repeat(np.array([[.0, .18]]), k + 1, 0)); T.sheet_raw('things', e, U, None, 60); T.sheet_raw('things', e - vec(0, 0, .004), U, None, 60, flip=True)
    T.tube('alu', [(xs[0], y_ - dr, zz + rch), (xs[-1], y_ - dr, zz + rch)], .014, 5); [T.tube('alu', [(x, 1.55, Z + .01), (x, y_ - dr, zz + rch)], .010, 4) for x in (xs[0] + .02, xs[-1] - .02)]
    T.box('dark', (-.52, .52), (H + .05, H + .52), (Z - .12, Z - .06), .006, faces=dict(Z='kiosk_sign'), keep=True); T.box('timber', (-X - .42, -X + .22), (.02, .98), (Z + .42, Z + .45), .004, faces=dict(Z='menu', z='menu'), keep=True); T.far or T.tube('timber', [(-X - .10, .55, Z + .42), (-X - .10, .0, Z + .12)], .018, 4)
    if not T.far:
        for x, c, z in ((-.95, 'red', .20), (-.86, 'yellow', .22), (.55, 'red', .20), (.64, 'yellow', .19)): y = hole[1] + .005; T.lathe(c, [(.030, y), (.033, y + .02), (.033, y + .13), (.014, y + .16), (.006, y + .20), (0, y + .20)], 8, x, 0, Z + z)
        y = hole[1] + .005; T.box('chrome', (-.65, -.50), (y, y + .12), (Z + .14, Z + .26), .008); T.box('offwhite', (-.635, -.515), (y + .02, y + .13), (Z + .15, Z + .25)); [T.lathe('offwhite', [(.026, y), (.036, y + .10), (.033, y + .10)], 8, x, 0, Z + .12) for x in (.10, .19, .28)]; T.lathe('green', [(0, y), (.09, y), (.10, y + .10), (0, y + .13)], 10, .92, 0, Z + .16)
        q = sag((x0 - .1, y_ - dr + .03, zz + rch + .02), (x1 + .1, y_ - dr + .03, zz + rch + .02), .10, 12); T.tube('ink', q, .004, 3, caps=(False, False))
        for p in q[1:-1:2]: T.lathe(None, [(0, -.075), (.024, -.055), (.018, -.015)], 6, *p, mat='lamp', colour=(1, .78, .48))
        T.lathe('grey', [(.24, 0), (.27, .80), (.29, .82), (.25, .80), (0, .78)], 12, X + .45, 0, Z + .10); T.box('orange', (X - .55, X - .10), (0, .30), (-Z - .42, -Z - .08), .03); T.lathe('steel', [(.11, 0), (.12, .02), (.12, .50), (.05, .60), (.04, .64), (0, .64)], 10, X - .3, 0, -Z - .65)
    T.lamp((0, 2.30, 0), (1, .82, .56), 'window'); T.lathe(None, [(0, 2.34), (.13, 2.36), (.13, 2.40)], T.n(8, 4), 0, 0, -.1, mat='lamp', colour=(1, .82, .56), keep=True)
    # It stands on a trailer: wheels, draw bar, props
    import bodywork
    for sg in (-1, 1): bodywork.wheel(T, sg * (X - .16), -.10, .29, .17, 'w_van', .60, side=sg, n=14, dish=.02); T.box('ink', (sg * X - .012, sg * X + .012), (.30, .66), (-.50, .30), .01)
    T.tube('steel', [(-X, .42, .55), (-X - 1.05, .42, .02)], .030, 4); T.tube('steel', [(-X, .42, -.55), (-X - 1.05, .42, -.02)], .030, 4); T.box('steel', (-X - 1.22, -X - 1.0), (.38, .47), (-.05, .05), .01); T.tube('steel', [(-X - .85, 0, 0), (-X - .85, .62, 0)], .025, 6); T.box('steel', (-X - .92, -X - .78), (0, .015), (-.07, .07))
    for sx in (-1, 1):
        for z in (-Z + .15, Z - .15): T.box('steel', (sx * (X - .15) - .02, sx * (X - .15) + .02), (.0, .40), (z - .02, z + .02), 0, keep=True); T.box('timber', (sx * (X - .15) - .10, sx * (X - .15) + .10), (0, .03), (z - .10, z + .10))
    T.info['tints'] = ['e4e0d2', 'c8d6d2', 'e3c04a', 'b5402c']; T.info['counter'] = [0, hole[1], Z + .30]; T.info['sign'] = [0, H + .28, Z - .06]; T.hull((X, 1.1, Z), (0, 1.45, 0))
