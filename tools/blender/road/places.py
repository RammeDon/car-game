"""
What places the three later lands, beside their roads -> public/assets/road/{midvinter,hellas,touge}.glb. Only that land loads its file.

    python tools/blender/road/places.py                 all three
    python tools/blender/road/places.py touge           one of them

Everything is painted with the atlas that is there already (atlas.py is only asked where its regions lie), so there is no picture to load. Snow is geometry of its own: it lies on the
cottages and cars of things.glb, which are read back for that, and is drawn with one plain material. `places.json` says how large everything is.
"""
import json, math, os, subprocess, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/../../..'); sys.path.insert(0, 'tools/blender/road')
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import atlas, kit
from kit import *
from buildings import board, casement, chimney, clad_wall, corner, door, gable_roof, ids, tiles
kit.ORDER += ('snow', 'archtint'); OUT = 'public/assets/road/'
atlas.REGIONS['plaster'] = dict(atlas.REGIONS['paint'], m=(9.0, 3.9)); kit.AT['plaster'] = kit.AT['paint']; atlas.REGIONS['lime'] = dict(atlas.REGIONS['white'], m=(9.0, 3.9)); kit.AT['lime'] = kit.AT['white']   # the limewash of the atlas a second time, stretched so that the highest gable fits on it once: it is dirty along its lower edge. And lime that is new
FONT = [None]
def text(T, s, o, r, u, size, key, mat='things', step=1.0, down=False):
    """Writing as flat shapes, for want of room in the atlas. `o`: middle of the first sign."""
    if FONT[0] is None: FONT[0] = bpy.data.fonts.load(os.path.abspath('.cache/fonts/noto-sans-jp-700.ttf'))   # as for the signs, see tools/assets/signs.py
    o, r, u = np.asarray(o, float), unit(r), unit(u); uv = Reg(key).full(.5, .5)
    for i, ch in enumerate(s):
        c = bpy.data.curves.new('t', 'FONT'); c.font = FONT[0]; c.body = ch; c.size = size; c.resolution_u = 1 if T.far else 2; c.align_x = 'CENTER'; q = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(q); bpy.context.view_layer.update(); m = q.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.calc_loop_triangles(); V = np.array([v.co[:2] for v in m.vertices]); F = np.array([t.vertices for t in m.loop_triangles])
        p = o + (-u if down else r) * (i * size * step); P = p + V[:, :1] * r + (V[:, 1:] - size * .36) * u; n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) @ np.cross(r, u); F[n < 0] = F[n < 0][:, ::-1]; T.add(mat, P[F], np.broadcast_to(uv, (len(F), 3, 2)), None, 5); bpy.data.objects.remove(q)

# ---- Snow ----
def pillow(T, base, up, tu, tv, thick, seed=1, mat='snow'):
    """A blanket over a grid of points (`base`, `up`: which way it grows), round at its rims. `tu`, `tv`: share of its thickness along both sides of the grid."""
    P = np.asarray(base, float); k = np.minimum(np.asarray(tu)[:, None], np.asarray(tv)[None]); h = thick * k * (1 + .16 * wobble(P, seed, .8)); P = P + np.asarray(up, float) * h[..., None]; n = np.cross(P[1:, :-1] - P[:-1, :-1], P[:-1, 1:] - P[:-1, :-1]); T.sheet_raw(mat, P, np.zeros((*P.shape[:2], 2)), None, 75, flip=(n * np.broadcast_to(np.asarray(up, float), P.shape)[:-1, :-1]).sum() < 0)
def rim(L, out=.07, n=3):
    """Places along a side of length L and the share of the thickness there: it hangs over a little and is full a hand's breadth further in."""
    a = np.array([.02, -out, -out * .6, .10, .34]); f = np.array([0, .30, .72, .95, 1.0]); m = np.linspace(.34, L - .34, n + 2)[1:-1] if L > 1.2 else np.zeros(0); return np.r_[a, m, (L - a)[::-1]], np.r_[f, np.ones(len(m)), f[::-1]]
def snowroof(T, x0, x1, prof, thick=.30, seed=1, lift=.045):
    """Snow on a roof whose ridge runs along x. `prof`: (z, y) from the eave behind over the ridge to the eave in front."""
    if T.far: lift += .02
    p = np.array([(0, y, z) for z, y in prof], float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; v, fv = rim(L[-1], n=T.n(3, 1)); r = L[1:-1]; v = np.r_[v, r, r - .28, r + .28]; o = np.argsort(v, kind='stable'); fv = np.r_[fv, np.ones(3 * len(r))][o]; v = v[o]; d = np.array([[np.interp(s, L, p[:, k]) for k in range(3)] for s in v]); e = unit(np.diff(p, axis=0)); d += e[0] * np.minimum(v, 0)[:, None] + e[-1] * np.maximum(v - L[-1], 0)[:, None]
    n = np.cross(vec(-1, 0, 0), e); n = n * np.sign(n[:, 1:2]); at = [np.searchsorted(L[1:-1], s, 'right') for s in v]; N = np.array([n[k] for k in at]); N[[i for i, s in enumerate(v) if len(r) and abs(s - r).min() < 1e-6]] = vec(0, 1, 0); d = d + N * lift; u, fu = rim(x1 - x0, n=T.n(4, 1)); xs = x0 + u; B = np.broadcast_to(d, (len(xs), *d.shape)).copy(); B[..., 0] = xs[:, None]; pillow(T, B, np.broadcast_to(N, B.shape), fu, fv, thick, seed)
def slab(T, x0, x1, z0, z1, y, thick=.25, seed=1):
    """Snow on something level."""
    u, fu = rim(x1 - x0, .03, T.n(1, 0)); v, fv = rim(z1 - z0, .03, T.n(1, 0)); X, Z = np.meshgrid(x0 + u, z0 + v, indexing='ij'); small = min(x1 - x0, z1 - z0) < .75
    if small: u, v = np.array([0, .12, .5, .88, 1]), np.array([0, .12, .5, .88, 1]); fu = fv = np.array([0, .8, 1, .8, 0]); X, Z = np.meshgrid(x0 + u * (x1 - x0), z0 + v * (z1 - z0), indexing='ij')
    pillow(T, np.stack([X, np.full(X.shape, y), Z], -1), vec(0, 1, 0), fu, fv, thick, seed)
def drift(T, hx, hz, high=.40, wide=1.3, cx=0, cz=0, seed=3, gap=None):
    """Snow blown against something on all sides. It goes well into the ground, so that it meets it on a slope too. `gap`: where somebody has shovelled, (x from, x to) in front."""
    n = T.n(6, 2); side = lambda a, b, m: np.linspace(a, b, m + 1)[:-1]; turn_ = lambda x, z, a: [(x, z, math.sin(math.radians(a + d)), math.cos(math.radians(a + d))) for d in ((0, 22, 45, 68) if not T.far else (0, 45))]
    q = [(hx, z, 1, 0) for z in side(hz, -hz, n)] + turn_(hx, -hz, 90) + [(x, -hz, 0, -1) for x in side(hx, -hx, n)] + turn_(-hx, -hz, 180) + [(-hx, z, -1, 0) for z in side(-hz, hz, n)] + turn_(-hx, hz, 270) + [(x, hz, 0, 1) for x in side(-hx, hx, n)] + turn_(hx, hz, 0); q = np.array(q + q[:1], float)
    out, up = np.array([-.10, .22, .62, 1.0, 1.35]) * wide, np.array([1.0, .82, .36, .02, -.9]) * high; k = 1 + .45 * wobble(np.c_[q[:, 0], np.zeros(len(q)), q[:, 1]], seed, .7); k[-1] = k[0]
    if gap: k = k * (1 - .92 * ((q[:, 0] > gap[0]) & (q[:, 0] < gap[1]) & (q[:, 1] > hz - .01)))
    P = np.array([[(cx + x + a * o * (.75 + .25 * f), y * (f if y > 0 else 1), cz + z + b * o * (.75 + .25 * f)) for o, y in zip(out, up)] for (x, z, a, b), f in zip(q, k)]); T.sheet_raw('snow', P, np.zeros((*P.shape[:2], 2)), None, 80, flip=True)
def skirt(T, x0, x1, z0, z1, y0, y1=-1.5, key='concrete'):
    """What a house stands on where the ground falls away."""
    for o, r, w in (((x0, y1, z1), (1, 0, 0), x1 - x0), ((x1, y1, z0), (-1, 0, 0), x1 - x0), ((x1, y1, z1), (0, 0, -1), z1 - z0), ((x0, y1, z0), (0, 0, 1), z1 - z0)): T.wall(key, o, r, (0, 1, 0), rect(0, 0, w, y0 - y1), grain=0)

CAR, UNPACK = {}, """import { readFileSync } from 'node:fs'; import { MeshoptDecoder as M } from 'meshoptimizer'; await M.ready;
const b = readFileSync(process.argv[1]), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n), out = {};
const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], e = v.extensions.EXT_meshopt_compression, t = new Uint8Array(e.count * e.byteStride); M.decodeGltfBuffer(t, e.count, e.byteStride, new Uint8Array(bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength)), e.mode, e.filter); return Array.from(new ({ 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array })[a.componentType](t.buffer)); };
for (const q of j.nodes) if (process.argv.slice(2).includes(q.name.split('__')[0])) { const p = j.meshes[q.mesh].primitives[0], o = out[q.name.split('__')[0]] ??= { v: [], f: [] }, k = o.v.length / 3; o.v.push(...read(p.attributes.POSITION)); o.f.push(...read(p.indices).map(i => i + k)); } console.log(JSON.stringify(out));"""
PARKED = dict(estate_80s=.22, hatch_90s=.21, suv_10s=.22, van_closed=.24)
def shape_of(name):
    """The triangles of a car that has been built already, out of the packed file."""
    if not CAR: CAR.update(json.loads(subprocess.run(['node', '--input-type=module', '-e', UNPACK, OUT + 'things.glb', *PARKED], capture_output=True, text=True, check=True).stdout))
    V = [Vector(v) for v in np.reshape(CAR[name]['v'], (-1, 3))]; return V, BVHTree.FromPolygons(V, np.reshape(CAR[name]['f'], (-1, 3)).tolist())
def buried(T, name, thick=.21, floor=.70, step=.72):
    """A parked car after some days of snow: a blanket over all that looks up, as wide as the roof where there is a roof and as wide as the car elsewhere, and a drift around it."""
    V, tree = shape_of(name); lo, hi = np.min([tuple(v) for v in V], 0), np.max([tuple(v) for v in V], 0); T.lone = True
    def top(x, z): h = tree.ray_cast(Vector((x, 5, z)), Vector((0, -1, 0)))[0]; return h.y if h is not None else -1
    def reach(z):
        c = max(top(x, z) for x in (-.3, 0, .3)); a = [x for x in np.arange(.2, 1.15, .02) if top(x, z) > max(floor, c - step * .45) and top(-x, z) > max(floor, c - step * .45)]; return (max(a) if a else 0), c
    zs = [z for z in np.arange(lo[2], hi[2], .02) if reach(z)[1] > floor and reach(z)[0] > .45]; z0, z1 = min(zs), max(zs); n = T.n(19, 9); Z = np.r_[z0, np.linspace(z0 + .05, z1 - .05, n), z1]; w = np.array([reach(z)[0] for z in Z]); us = np.array([-1, -1.0, -.90, -.55, 0, .55, .90, 1.0, 1]) if not T.far else np.array([-1, -.94, 0, .94, 1]); fu = np.array([0, .55, .92, 1, 1.05, 1, .92, .55, 0]) if not T.far else np.array([0, .8, 1, .8, 0]); w = np.minimum(w, np.convolve(np.r_[w[0], w, w[-1]], [.25, .5, .25], 'valid') + .03)
    H = np.array([[top(u * (b - .025), z) for u in us] for z, b in zip(Z, w)]); H = np.maximum(H, np.median(H, 1, keepdims=True) - .16); H = np.maximum(H, (np.r_[H[:1], H[:-1]] + np.r_[H[1:], H[-1:]]) / 2 - .02); out = np.where(np.abs(us) >= 1, np.where(fu > 0, .035, .0), 0); P = np.array([[(u * b + math.copysign(o, u), h - .02 * (f == 0), z) for u, o, h, f in zip(us, out, row, fu)] for z, b, row in zip(Z, w, H)]); fz = np.r_[0, .8, np.ones(n - 2), .8, 0]; flat = np.clip(1.12 - np.abs(np.gradient(H[:, len(us) // 2], Z)) * .55, .45, 1); pillow(T, P, vec(0, 1, 0), fz * flat, fu, thick, 7)
    drift(T, hi[0] - .06, (hi[2] - lo[2]) / 2 - .08, .34, 1.0, 0, (hi[2] + lo[2]) / 2, 5)

def snow(name, **info):
    """On top of another model, in the same place."""
    return model(name, 'midvinter', reach=1.2, **info)
@snow('snow_cottage_a')
def _(T):
    X, Z, H, h, k = 3.7, 2.55, 2.95, 2.35, 2.35 / 2.55; T.lone = True; e = (H - .35 * k + .04); snowroof(T, -X - .32, X + .32, [(-Z - .35, e), (0, H + h + .02), (Z + .35, e)], .32, 1); vx, vz = 1.35, Z + 1.55
    with T.at(yaw=90): snowroof(T, -(vz + .22), -(Z - .35), [(-vx - .25, 2.65), (0, 3.66), (vx + .25, 2.65)], .26, 2)   # along x there is minus z here
    slab(T, .55 - .37, .55 + .37, -.35 - .31, -.35 + .31, H + h + .62 + .265, .24); skirt(T, -X + .05, X - .05, -Z + .05, Z - .05, .30); T.box('concrete', (-vx + .04, vx - .04), (-1.5, .05), (Z, vz - .05), skip='yYz', keep=True); T.box('concrete', (-.60, .60), (-1.5, -.02), (vz - .05, vz + .58), skip='yYz', keep=True); drift(T, X, Z, .52, 1.5, gap=(-1.6, 1.6), seed=11)
@snow('snow_cottage_b')
def _(T):
    X, Z, H, h, k = 4.4, 2.75, 3.05, 2.55, 2.55 / 2.75; T.lone = True; e = (H - .35 * k + .04); snowroof(T, -X - .34, X + .34, [(-Z - .35, e), (0, H + h + .02), (Z + .35, e)], .33, 4); G, gy, gh, ov = 1.55, 4.25, 1.55, .28; px, pz = 1.45, Z + 1.70
    with T.at(yaw=90): snowroof(T, -(Z + .32), .10, [(-G - ov, gy - ov + .03), (0, gy + gh + .03), (G + ov, gy - ov + .03)], .27, 5)
    slab(T, -px + .06, px - .06, Z + .1, pz - .06, 3.02, .34); slab(T, -1.9 - .37, -1.9 + .37, -.61, .01, H + h + .66 + .265, .24); slab(T, 2.3 - .37, 2.3 + .37, -.61, .01, H + h + .50 + .265, .22) if not T.far else None
    skirt(T, -X + .05, X - .05, -Z + .05, Z - .05, .38); T.box('concrete', (-px + .04, px - .04), (-1.5, .30), (Z, pz - .04), skip='yYz', keep=True); T.box('concrete', (-.72, .72), (-1.5, -.02), (pz - .05, pz + .90), skip='yYz', keep=True); drift(T, X, Z, .55, 1.6, gap=(-2.0, 2.0), seed=12)
@snow('snow_shed')
def _(T): X, Z, H, h = 1.75, 1.30, 2.05, .95; T.lone = True; e = H - .22 * h / Z + .05; snowroof(T, -X - .22, X + .22, [(-Z - .22, e), (0, H + h + .05), (Z + .22, e)], .30, 6); skirt(T, -X + .04, X - .04, -Z + .04, Z - .04, .16); drift(T, X, Z, .50, 1.3, gap=(-1.6, .0), seed=13)
@snow('snow_woodstore')
def _(T):
    T.lone = True
    with T.at(0, 2.06, .70, pitch=math.degrees(math.atan2(.26, .90))): snowroof(T, -1.75, 1.75, [(-1.42, .035), (-.71, .035), (0, .035)], .27, 8, .005)
    drift(T, 1.55, .50, .34, 1.0, seed=14); skirt(T, -1.5, 1.5, -.45, .45, .10, -1.0, 'grey_wood')
for n, t in PARKED.items(): snow('snow_' + n)(lambda T, n=n, t=t: buried(T, n, t))
for n in (6, 7, 8):   # on the piles of timber: as many logs in the lowest row, five rows. See furniture.ts
    def pile(T, n=n):
        T.lone = True; w, y, L = (n - 4) * .37, .14 + 4 * .30 + .13, 2.15; o = -.185; s = lambda k: [(o - w / 2 - .185 * k, y - .30 * k), (o - w / 2 - .04 * k, y - .30 * k + .10)]; prof = [(o - w / 2 - .52, y - .62), (o - w / 2 - .30, y - .20), (o - w / 2 + .10, y), (o + w / 2 - .10, y), (o + w / 2 + .30, y - .20), (o + w / 2 + .52, y - .62)]; snowroof(T, -L, L, prof, .24, 20 + n, .02); drift(T, L - .15, n * .185 + .05, .34, 1.0, 0, -.185, 30 + n)
    snow(f'snow_pile_{n}')(pile)

@model('barn', 'midvinter', reach=2.5)
def barn(T):
    """Red like the house it belongs to: white corners, a wide door for the tractor and a small one, windows of the cowshed, snow on the roof."""
    X, Z, y0, H, h = 5.6, 3.6, .30, 3.5, 3.0; L, D = 2 * X, 2 * Z; front, back, left, right = ((-X, 0, Z), (1, 0, 0)), ((X, 0, -Z), (-1, 0, 0)), ((-X, 0, -Z), (0, 0, 1)), ((X, 0, Z), (0, 0, -1)); gable = [(0, y0), (D, y0), (D, H), (D / 2, H + h), (0, H)]; skirt(T, -X + .02, X - .02, -Z + .02, Z - .02, y0 + .02, -1.6)
    for x, w, g in ((4.3, 3.0, 2.9), (8.6, .95, 2.05)):   # doors of upright boards in a white frame, the large one in two halves with a cross
        clad_wall(T, (-X + x, y0, Z + .02), (1, 0, 0), rect(0, 0, w, g), key='falu', battens=False)
        for q in ((x - .13, x, y0, y0 + g), (x + w, x + w + .13, y0, y0 + g), (x - .13, x + w + .13, y0 + g, y0 + g + .15), *([(x + w / 2 - .05, x + w / 2 + .05, y0, y0 + g), (x, x + w, y0 + 1.35, y0 + 1.47), (x, x + w, y0 + .02, y0 + .14)] if w > 2 else [(x, x + w, y0 + .95, y0 + 1.05)])): board(T, *front, *q, .02, .055)
        if w > 2 and not T.far:
            for a in (x, x + w / 2): T.quads('things', [[(-X + a + .04, y0 + .16, Z + .05), (-X + a + .18, y0 + .16, Z + .05), (-X + a + w / 2 - .04, y0 + 1.33, Z + .05), (-X + a + w / 2 - .18, y0 + 1.33, Z + .05)]], np.tile(Reg('white_wood').uv(3, .1), (4, 1)))
        T.box('grey_wood', (-X + x - .1, -X + x + w + .1), (-.9, y0 + .02), (Z, Z + 1.3 if w > 2 else Z + .6), .01, skip='yz', keep=True)
    clad_wall(T, *front, rect(0, y0, L, H), [casement(T, *front, x, 1.35, .95, .70, 2, 1, case=.10) for x in (.9, 2.5)], every=3, battens=not T.far); clad_wall(T, *back, rect(0, y0, L, H), [casement(T, *back, x, 1.35, .95, .70, 2, 1, case=.10) for x in (1.5, 5.2, 8.9)], battens=False)
    for s in (left, right): clad_wall(T, *s, gable, [casement(T, *s, D / 2 - .45, 4.2, .9, 1.0, 2, 2), casement(T, *s, 1.2, 1.35, .95, .70, 2, 1, case=.10)], every=3, battens=not T.far)
    for sx in (-1, 1):
        for sz in (-1, 1): corner(T, sx * X, sz * Z, y0, H - .02, sx, sz, .20)
    k = h / Z; e = H - .40 * k
    for s in (-1, 1):
        a = math.degrees(math.atan2(h, Z)); W = math.hypot(Z + .4, h + .4 * k); q = np.array([(-X - .4, e, s * (Z + .4)), (X + .4, e, s * (Z + .4)), (X + .4, H + h, 0), (-X - .4, H + h, 0)]); T.quads('things', [q if s > 0 else q[::-1], (q if s < 0 else q[::-1]) - vec(0, .05, 0)], np.tile(Reg('grey_wood').uv([0, 8, 8, 0], [.02, .02, .6, .6]), (2, 1)))
        for x in (-X - .4, X + .4):
            with T.at(x, e, s * (Z + .4), pitch=(a if s < 0 else -a)): T.box('white_wood', (-.02, .02), (-.20, .06), (0, W) if s < 0 else (-W, 0), keep=True, grain='z')
    snowroof(T, -X - .4, X + .4, [(-Z - .4, e), (0, H + h), (Z + .4, e)], .36, 9); drift(T, X, Z, .62, 1.7, gap=(-1.6, 4.2), seed=15); T.hull((X, 3, Z), (0, 3, 0))

# ---- Greece ----
def cross(T, x, y, z, s=.16, key='white', t=.018): T.box(key, (x - t, x + t), (y, y + s), (z - t, z + t), keep=True); T.box(key, (x - s * .33, x + s * .33), (y + s * .56, y + s * .56 + 2 * t), (z - t, z + t), keep=True)
def niche(T, w, h, y, z, frame='blue'):
    """The little door of a shrine: a frame, behind the glass the icon and an oil lamp that burns at night."""
    T.quads('things', [[(-w, y, z), (w, y, z), (w, y + h, z), (-w, y + h, z)]], np.tile(Reg('ink').full(.5, .5), (4, 1))); T.quads('things', [[(-w * .62, y + h * .30, z + .006), (w * .30, y + h * .30, z + .006), (w * .30, y + h * .88, z + .006), (-w * .62, y + h * .88, z + .006)]], np.tile(Reg('brass').full(.5, .5), (4, 1))); T.quads('things', [[(-w * .46, y + h * .38, z + .010), (w * .14, y + h * .38, z + .010), (w * .14, y + h * .80, z + .010), (-w * .46, y + h * .80, z + .010)]], np.tile(Reg('darkred').full(.5, .5), (4, 1)))
    T.lathe(None, [(0, y + h * .12), (w * .17, y + h * .20), (w * .17, y + h * .36), (0, y + h * .44)], T.n(6, 3), w * .55, 0, z + .03, mat='lamp', colour=(.55, .16, .03), keep=True); f = .022
    for q in (((-w - f, -w + f), (y - f, y + h + f)), ((w - f, w + f), (y - f, y + h + f)), ((-w, w), (y - f, y + f)), ((-w, w), (y + h - f, y + h + f))): T.box(frame, *q, (z - .01, z + .045), keep=True)
@model('shrine_a', 'hellas', reach=1.0)
def shrine_a(T):
    """A kandylaki built of brick and lime: a white chapel no larger than a bird house, on a white post beside the road."""
    T.box('granite', (-.50, .50), (-.9, .10), (-.46, .50), .02, skip='y', keep=True); T.box('plaster', (-.27, .27), (.10, 1.08), (-.24, .24), .02, skip='yY', keep=True, grain='x'); T.box('white', (-.36, .36), (1.08, 1.15), (-.32, .34), .012, keep=True); w, d, y, H, h = .28, .25, 1.15, .46, .20
    for o, r, L in (((-w, y, d), (1, 0, 0), 2 * w), ((w, y, -d), (-1, 0, 0), 2 * w)): T.wall('white', o, r, (0, 1, 0), [(0, 0), (L, 0), (L, H), (L / 2, H + h), (0, H)], grain=0)
    for o, r in (((-w, y, -d), (0, 0, 1)), ((w, y, d), (0, 0, -1))): T.wall('white', o, r, (0, 1, 0), rect(0, 0, 2 * d, H), grain=0)
    niche(T, .17, .34, y + .05, d + .004); a = math.degrees(math.atan2(h, w)); s_ = math.hypot(w + .07, (w + .07) * h / w)
    for s in (-1, 1):
        with T.at(0, y + H + h + .025, 0, roll=-s * a): R = Reg('roof'); T.box('rooftile', (0, s * s_), (-.030, 0), (-d - .06, d + .07), keep=True); T.quads('things', np.array([[(0, .004, d + .07), (s * s_, .004, d + .07), (s * s_, .004, -d - .06), (0, .004, -d - .06)]])[:, ::s], np.array([R.uv(0, .33), R.uv(0, .02), R.uv(.75, .02), R.uv(.75, .33)])[::s], None, 5)
    T.box('white', (-.05, .05), (y + H + h - .01, y + H + h + .09), (d - .06, d + .02), keep=True); cross(T, 0, y + H + h + .09, d - .02, .22)
    if not T.far: T.lathe('green', [(.045, 1.15), (.045, 1.30), (.016, 1.36), (.016, 1.41), (0, 1.41)], 7, .30, 0, .29); T.lathe('rust', [(.06, .10), (.08, .24), (.07, .24)], 7, .38, 0, .36); T.ball('leaves', (.38, .32, .36), .11, 6)
    T.hull((.35, .9, .35), (0, .9, 0))
@model('shrine_b', 'hellas', reach=1.0)
def shrine_b(T):
    """The other kind: a box of painted sheet iron with a small dome, on an iron post."""
    T.box('concrete', (-.30, .30), (-.8, .07), (-.30, .30), .02, skip='y', keep=True); T.box('steel', (-.045, .045), (.07, 1.05), (-.045, .045), keep=True); T.box('blue', (-.27, .27), (1.05, 1.09), (-.23, .25), keep=True); w, d, y, H = .23, .20, 1.09, .40; T.box('white', (-w, w), (y, y + H), (-d, d), keep=True, skip='y'); niche(T, .15, .29, y + .05, d + .004); T.box('blue', (-w - .05, w + .05), (y + H, y + H + .03), (-d - .05, d + .07), keep=True)
    T.lathe('white', [(.15, y + H + .03), (.15, y + H + .11)], T.n(10, 6), keep=True); T.lathe('blue', [(.175, y + H + .11), (.165, y + H + .18), (.11, y + H + .26), (0, y + H + .30)], T.n(10, 6), keep=True, smooth=80); cross(T, 0, y + H + .29, 0, .20); T.hull((.3, .9, .3), (0, .9, 0))
@model('chapel', 'hellas', reach=2.2)
def chapel(T):
    """A country chapel, limed every spring: one room under a tiled roof, a round apse, a bell in an arch above the door."""
    X, Z, H, h = 2.1, 3.0, 2.55, 1.10; L, D = 2 * X, 2 * Z; skirt(T, -X - .06, X + .06, -Z - .06, Z + .06, .12, -1.7); T.box('granite', (-X - .5, X + .5), (-1.3, .10), (Z, Z + 1.5), .02, skip='yz', keep=True); front, back, left, right = ((-X, 0, Z), (1, 0, 0)), ((X, 0, -Z), (-1, 0, 0)), ((-X, 0, -Z), (0, 0, 1)), ((X, 0, Z), (0, 0, -1)); gable = [(0, .1), (L, .1), (L, H), (X, H + h), (0, H)]; 
    A = [(math.cos(a) * .52, 1.72 + math.sin(a) * .52) for a in np.linspace(0, math.pi, T.n(9, 5))]   # the arch over the door
    T.wall('lime', *front, (0, 1, 0), gable, [(X - .52, .1, X + .52, 1.72)], grain=0); T.wall('lime', *back, (0, 1, 0), gable, grain=0); [T.wall('lime', *s, (0, 1, 0), rect(0, .1, D, H), [casement(T, *s, D / 2 - .22, 1.25, .44, .75, 1, 2, key='blue', case=.05, sill=False)], grain=0) for s in (left, right)]
    c = Reg('blue').full(.5, .5); z = Z - .12; T.quads('things', [[(-.52, .1, z), (.52, .1, z), (.52, 1.72, z), (-.52, 1.72, z)], [(-.52, .1, Z), (-.52, .1, z), (-.52, 1.72, z), (-.52, 1.72, Z)], [(.52, .1, z), (.52, .1, Z), (.52, 1.72, Z), (.52, 1.72, z)]], np.concatenate([np.tile(c, (4, 1)), np.tile(Reg('white').full(.5, .5), (8, 1))])); P = np.array([[(0, 1.72, Z + .012), (*A[i], Z + .012), (*A[i + 1], Z + .012)] for i in range(len(A) - 1)]); T.add('things', P, np.tile(c, (len(P), 3, 1)), None, 5); T.box('blue', (-.03, .03), (.1, 1.72), (z, z + .03), keep=True)
    for q in (((-.62, -.52), (.1, 1.72)), ((.52, .62), (.1, 1.72))): T.box('blue', *q, (Z, Z + .03), keep=True)
    tiles(T, (-X - .22, H - .12, -Z - .16), (0, H + h + .02, -Z - .16), (0, 0, 1), D + .30); tiles(T, (X + .22, H - .12, Z + .14), (0, H + h + .02, Z + .14), (0, 0, -1), D + .30); T.tube('rooftile', [(0, H + h + .05, -Z - .18), (0, H + h + .05, Z + .10)], .10, T.n(8, 4), keep=True); [T.box('white', (s * X - .02, s * (X + .17)), (H - .16, H - .08), (-Z - .12, Z + .10), keep=True) for s in (-1, 1)]
    T.lathe('white', [(1.18, -1.5), (1.18, 2.05)], T.n(14, 8), 0, 0, -Z, arc=(90, 270), keep=True); T.lathe('rooftile', [(1.32, 2.03), (0, 2.62)], T.n(14, 8), 0, 0, -Z, arc=(90, 270), keep=True, smooth=60)
    y = H + h - .12   # the bell
    for s in (-1, 1): T.box('white', (s * .30, s * .52), (y, y + .82), (Z - .30, Z + .02), keep=True)
    q = [(math.cos(t) * .30, y + .82 + math.sin(t) * .30) for t in np.linspace(0, math.pi, T.n(9, 5))]; [T.prism('white', [(q[i][0], q[i][1]), (q[i][0] * 1.75, y + 1.42 - abs(q[i][0]) * .74), (q[i + 1][0] * 1.75, y + 1.42 - abs(q[i + 1][0]) * .74), (q[i + 1][0], q[i + 1][1])], Z - .30, Z + .02) for i in range(len(q) - 1)]
    T.lathe('brass', [(.17, y + .38), (.13, y + .46), (.10, y + .66), (0, y + .72)], T.n(10, 6), 0, 0, Z - .14, keep=True); T.box('steel', (-.30, .30), (y + .72, y + .76), (Z - .16, Z - .12), keep=True); cross(T, 0, y + 1.38, Z - .14, .46, 'white', .032)
    if not T.far: T.lathe('white', [(.17, .10), (.22, .46), (.20, .46)], 9, -1.45, 0, Z + .55); T.ball('leaves', (-1.45, .68, Z + .55), .30, 8); T.lathe('white', [(.17, .10), (.22, .46), (.20, .46)], 9, 1.45, 0, Z + .55); T.ball('leaves', (1.45, .66, Z + .55), .27, 8); T.box('grey_wood', (1.0, 1.9), (.48, .53), (Z + .04, Z + .36), keep=True); [T.box('grey_wood', (x - .03, x + .03), (.1, .48), (Z + .08, Z + .32)) for x in (1.1, 1.8)]
    T.hull((X, 2, Z), (0, 2, 0))
@model('hives', 'hellas', reach=.8)
def hives(T):
    """Bee hives in every colour that was left over, on stones, as they stand on any hill where thyme grows."""
    for i, k in enumerate(('blue', 'white', 'yellow', 'offwhite', 'white')):
        x = (i - 2) * .86 + T.rng.uniform(-.06, .06)
        with T.at(x, 0, T.rng.uniform(-.08, .08), yaw=T.rng.uniform(-7, 7)): T.box('concrete', (-.20, .20), (-.45, .14), (-.18, .18), skip='yY', keep=True); T.box(k, (-.22, .22), (.14, .68), (-.27, .27), skip='y', keep=True); T.box('galv', (-.25, .25), (.66, .73), (-.30, .30), keep=True); T.box('ink', (-.14, .14), (.17, .20), (.271, .275), keep=not T.far); T.far or T.box('grey_wood', (-.18, .18), (.13, .155), (.27, .36), keep=True); T.ball('granite', (.05, .77, 0), (.12, .07, .10), 6)
    T.hull((2.1, .4, .3), (0, .4, 0))

# ---- The pass ----
def fluted(T, o, r, w, h, key='galv', n=9):
    """A rolled-down shutter: slats that catch the light."""
    o, r = np.asarray(o, float), unit(r); z = np.cross(r, vec(0, 1, 0)); R = Reg(key); k = 1 if T.far else n * 2; P = np.array([[o + r * a + vec(0, h * j / k, 0) + z * (.018 * (j % 2) if not T.far else 0) for j in range(k + 1)] for a in (0, w)]); U = np.array([[R.uv(a, .02 + .16 * j / k) for j in range(k + 1)] for a in (0, w)]); T.sheet_raw('things', P, U, None, 10)
@model('teahouse', 'touge', reach=2.4)
def teahouse(T):
    """The tea house of the pass, shut out of season: tin roof, sliding doors behind shutters, its name on a board along the eaves."""
    X, Z, H, h, y0 = 5.6, 3.1, 2.75, 1.05, .22; L, D = 2 * X, 2 * Z; front, back, left, right = ((-X, 0, Z), (1, 0, 0)), ((X, 0, -Z), (-1, 0, 0)), ((-X, 0, -Z), (0, 0, 1)), ((X, 0, Z), (0, 0, -1)); skirt(T, -X, X, -Z, Z, y0, -1.9); T.box('concrete', (-X - .3, X + .3), (-1.7, .16), (Z, Z + 1.7), .015, skip='yz', keep=True)
    # Front: five bays between posts, two of them shut, the others glass behind a wooden grid
    bay = L / 5
    for i in range(5):
        a = -X + i * bay + .07; w = bay - .14; id_ = ids(T); T.box('timber', (a, a + w), (y0, y0 + .12), (Z - .10, Z - .02), skip='yz', keep=True)
        if i in (1, 4): fluted(T, (a, y0 + .10, Z - .07), (1, 0, 0), w, 1.98)
        else:
            T.quads('window', [[(a, y0 + .12, Z - .09), (a + w, y0 + .12, Z - .09), (a + w, y0 + 2.05, Z - .09), (a, y0 + 2.05, Z - .09)]], np.array([[.36, 1], [.64, 1], [.64, 0], [.36, 0]]) + [(0, 0, 3, 5, 0)[i], 0]); T.wall('timber', (a, y0 + .12, Z - .07), (1, 0, 0), (0, 1, 0), rect(0, 0, w, .52), grain=1)
            for k in range(5 if not T.far else 3): x = a + w * k / (4 if not T.far else 2); T.box('tar_wood', (max(a, x - .035), min(a + w, x + .035)), (y0 + .12, y0 + 2.05), (Z - .09, Z - .03), skip='yYz', keep=True)
            for y in (1.15, 1.6): T.far or T.box('tar_wood', (a, a + w), (y0 + y - .015, y0 + y + .015), (Z - .09, Z - .05), skip='xXz', keep=True)
        T.box('tar_wood', (a - .14, a), (y0, H), (Z - .12, Z), skip='yYz', keep=True)
    T.box('tar_wood', (X - .07, X), (y0, H), (Z - .12, Z), skip='yY', keep=True); T.wall('plaster', (-X, y0 + 2.08, Z - .05), (1, 0, 0), (0, 1, 0), rect(0, 0, L, H - y0 - 2.08), grain=0, shift=.4)
    # The other sides: dark boards below, limewash above
    for s, w, g in ((back, L, 0), (left, D, 1), (right, D, 1)):
        wins = [casement(T, *s, w * .30, 1.35, 1.5, .85, 2, 1, 'grey_wood', case=.06)] + ([casement(T, *s, w * .64, 1.35, 1.5, .85, 2, 1, 'grey_wood', case=.06)] if w > 7 else []); T.wall('timber', *s, (0, 1, 0), rect(0, y0, w, 1.22), grain=1); T.wall('plaster', *s, (0, 1, 0), [(0, 1.22), (w, 1.22), (w, H), *([(w / 2, H + h)] if g else []), (0, H)], wins, grain=0); board(T, *s, 0, w, 1.18, 1.26, 0, .03, key='tar_wood')
    # Tin roof, deep eaves in front. Ribs every half metre
    zf, zb = Z + 1.25, -Z - .55; k = h / Z; yf, yb = H - 1.25 * k * .55, H - .55 * k; R = Reg('rustsheet'); mid = (H + h + .05, -.0)
    for (y1, z1), sg in (((yf, zf), 1), ((yb, zb), -1)):
        n = T.n(7, 2); xs = np.linspace(-X - .55, X + .55, n + 1)
        for a, b in zip(xs, xs[1:]): q = np.array([(a, y1, z1), (b, y1, z1), (b, mid[0], 0), (a, mid[0], 0)]); uv = R.full([.02, .98, .98, .02], [.05, .05, .95, .95]); T.quads('things', [q if sg > 0 else q[::-1]], uv if sg > 0 else uv[::-1]); T.quads('things', [(q[::-1] if sg > 0 else q) - vec(0, .05, 0)], np.tile(Reg('timber').uv([0, 1.8, 1.8, 0], [.02, .02, .4, .4]), (1, 1)))
        for x in np.linspace(-X - .53, X + .53, 27) if not T.far else (): p = np.array([(x, y1 + .02, z1), (x, mid[0] + .02, 0)]); T.tube('rust' if sg < 0 else 'galv', p, .022, 4, caps=(False, False), keep=True, smooth=10)
        T.box('tar_wood', (-X - .55, X + .55), (y1 - .16, y1 + .01), (z1 - .02, z1 + .02), keep=True)
    T.tube('galv', [(-X - .57, mid[0] + .04, 0), (X + .57, mid[0] + .04, 0)], .11, T.n(6, 4), keep=True, smooth=20); [T.prism('timber', [(z1 * -1, y - .13), (0, mid[0] - .16), (0, mid[0]), (z1 * -1, y + .02)], x - .02, x + .02, plane='zy') for x in (-X - .53, X + .53) for y, z1 in ((yf, zf), (yb, zb))]
    for i in range(4): x = -X + .1 + i * (L - .2) / 3; T.box('tar_wood', (x - .06, x + .06), (.16, yf - .02), (zf - .30, zf - .18), skip='yY', keep=True)
    # The name: the tea house on the pass
    y = yf + .62; T.box('white_wood', (-2.9, 2.9), (y - .46, y + .46), (zf - .16, zf - .10), .01, keep=True, grain='x'); [T.box('tar_wood', (x - .04, x + .04), (yf - .1, y + .46), (zf - .24, zf - .16), keep=True) for x in (-2.4, 0, 2.4)]; text(T, '峠の茶屋', (-1.62, y, zf - .092), (1, 0, 0), (0, 1, 0), .82, 'ink', step=1.32)
    if not T.far:
        [T.lathe('grey', [(.17, .16), (.175, .22), (.175, 1.22), (.12, 1.36), (.07, 1.38), (.07, 1.46), (0, 1.46)], 10, X + .38, 0, z) for z in (-1.9, -1.5)]; T.box('offwhite', (X + .06, X + .40), (.30, .92), (.2, 1.0), .01); T.lathe('ink', [(.24, 0), (.24, .008), (0, .008)], 12, X + .40, .61, .6, axis='x') ; T.tube('tar', [(-X - .08, H - .1, -Z + .5), (-X - .08, .1, -Z + .5)], .04, 6)
        for i, c in enumerate(('yellow', 'yellow', 'red')): T.box(c, (-X + .15, -X + .60), (.16 + i * .30, .44 + i * .30), (Z + .10, Z + .46), .008); T.box('ink', (-X + .19, -X + .56), (.43 + i * .30, .441 + i * .30), (Z + .14, Z + .42))
        T.box('brown', (1.9, 2.5), (.16, .52), (Z + .12, Z + .42), .02); T.ball('leaves', (2.2, .72, Z + .27), (.30, .24, .20), 8)
    T.hull((X, 1.8, Z), (0, 1.8, 0)); T.hull((X + .3, .5, .85), (0, -.3, Z + .85))
@model('vending', 'touge', reach=1.0)
def vending(T):
    """Two drinks machines side by side. Their fronts are lit from inside."""
    for i, (x, body, rows) in enumerate(((-.56, 'red', ('red', 'brown', 'green', 'orange', 'white', 'blue')), (.56, 'white', ('blue', 'green', 'yellow', 'darkblue', 'lime', 'brown')))):
        w, d, h = .50, .38, 1.83; T.box(body, (x - w, x + w), (.06, h), (-d, d), .02, skip='yZ', keep=True); T.box('ink', (x - w + .04, x + w - .04), (-.5, .07), (-d + .04, d - .05), skip='yY', keep=True); f = lambda a, b, y0, y1, z, key, mat='things': T.quads(mat, [[(x + a, y0, z), (x + b, y0, z), (x + b, y1, z), (x + a, y1, z)]], np.tile(Reg(key).full(.5, .5), (4, 1)))
        f(-w, w, .06, .62, d, body); f(-w, w, .62, h, d, 'white', 'archtint'); f(-w + .02, w - .02, 1.62, h - .03, d + .004, body if body != 'white' else 'blue', 'archtint'); f(-w + .12, w - .12, .18, .42, d + .004, 'ink')
        for r in range(3):
            y = .74 + r * .29; f(-w + .05, w - .05, y - .035, y, d + .006, 'grey'); n = 8
            for k in range(n if not T.far else 0): a = -w + .08 + k * (2 * w - .16) / n; c = rows[(k // 2 + r * 2) % 6]; f(a + .012, a + .085, y + .005, y + .17, d + .008, c, 'archtint'); f(a + .030, a + .066, y + .17, y + .20, d + .008, 'offwhite', 'archtint')
            if T.far: [f(-w + .08 + k * .28, -w + .30 + k * .28, y + .005, y + .18, d + .012, rows[(k + r * 2) % 6], 'archtint') for k in range(3)]
        T.far or f(w - .14, w - .06, .50, .60, d + .006, 'chrome')
    if not T.far: T.lathe('blue', [(.20, 0), (.22, .72), (.20, .76), (0, .76)], 10, 1.38, 0, .05)
    T.hull((1.1, .95, .4), (0, .95, 0))
@model('bench', 'touge', reach=.8)
def bench(T):
    """The low bench in front of a tea house, with its red cloth."""
    T.box('timber', (-.9, .9), (.34, .40), (-.45, .45), .008, keep=True); [T.box('timber', (x - .04, x + .04), (-.35, .34), (z - .04, z + .04), skip='yY', keep=True) for x in (-.78, .78) for z in (-.36, .36)]; T.box('red', (-.72, .72), (.40, .412), (-.47, .47), keep=True, skip='y'); [T.quads('things', np.array([[(-.72, .18, s * .475), (.72, .18, s * .475), (.72, .41, s * .47), (-.72, .41, s * .47)]])[:, ::s], np.tile(Reg('red').full(.5, .5), (4, 1))) for s in (-1, 1)]
@model('nobori', 'touge', reach=.6)
def nobori(T):
    """A tall banner on a pole: noodles."""
    T.tube('white', [(-.33, 0, 0), (-.33, 2.75, 0)], .014, 5, keep=True); T.tube('white', [(-.36, 2.62, 0), (.34, 2.62, 0)], .009, 4, keep=True); T.lathe('granite', [(.22, 0), (.20, .10), (0, .12)], 10, -.33, 0, 0, keep=True); n = T.n(8, 2); ys = np.linspace(.78, 2.60, n + 1); wv = .028 * np.sin(ys * 3.1); wv -= wv[-1]
    for s in (-1, 1): P = np.array([[(x, y, v * (x + .33) * 1.5 + s * .002) for y, v in zip(ys, wv)] for x in (-.31, .31)]); T.sheet_raw('things', P, np.tile(Reg('darkblue').full(.5, .5), (2, n + 1, 1)), None, 60, flip=s < 0)
    if not T.far: [text(T, 'そば', (0, 2.22, s * .055), (s, 0, 0), (0, 1, 0), .50, 'offwhite', down=True, step=1.15) for s in (-1, 1)]
@model('torii', 'touge', reach=1.4)
def torii(T):
    """The gate where the path to a shrine leaves the road: two leaning posts, a tie beam through them, a curved lintel with a black cap, a straw rope with paper."""
    R, k = 'red', 'ink'
    for s in (-1, 1): T.tube(R, [(s * 1.42, .30, 0), (s * 1.28, 2.86, 0)], [.135, .115], T.n(12, 6), caps=(False, False), keep=True); T.lathe(k, [(.17, -.9), (.17, .32), (.14, .34)], T.n(12, 6), s * 1.435, 0, 0, keep=True)
    T.box(R, (-1.82, 1.82), (2.10, 2.32), (-.065, .065), .01, keep=True, grain='x'); T.box(R, (-.13, .13), (2.32, 2.82), (-.05, .05), keep=True); n = T.n(8, 2); xs = np.linspace(-2.05, 2.05, n + 1); up = lambda x: .13 * (abs(x) / 2.05) ** 2.4
    for key, y0, y1, z, w in ((R, 2.82, 3.02, .13, 0), (k, 3.02, 3.13, .20, .12)):
        q = np.array([[(x * (1 + w / 2.05), y + up(x), zz) for y, zz in ((y0, -z), (y0, z), (y1, z + .02), (y1, -z - .02), (y0, -z))] for x in xs]); T.sheet_raw('things', q, np.tile(Reg(key).full(.5, .5), (*q.shape[:2], 1)), None, 8, flip=True); [T.quads('things', [q[e][:4] if e else q[e][:4][::-1]], np.tile(Reg(key).full(.5, .5), (4, 1))) for e in (0, -1)]
    p = sag((-1.30, 2.02, .10), (1.30, 2.02, .10), .22, T.n(8, 3)); T.tube('straw', p, np.interp(np.linspace(0, 1, len(p)), [0, .5, 1], [.03, .065, .03]), T.n(6, 4), keep=True)
    for x in (-.75, -.25, .25, .75): y = 2.02 - .22 * (1 - (x / 1.30) ** 2) - .04; T.far or [T.quads('things', [[(x - .05 + j * .035, y - .11 * (j + 1), .12 + e), (x + .05 + j * .035, y - .11 * (j + 1), .12 + e), (x + .05 + j * .035, y - .11 * j, .12 + e), (x - .05 + j * .035, y - .11 * j, .12 + e)][::g]], np.tile(Reg('white').full(.5, .5), (4, 1))) for j in range(3) for e, g in ((0, 1), (-.004, -1))]
    [T.hull((.15, 1.5, .15), (s * 1.38, 1.5, 0)) for s in (-1, 1)]
@model('stonestep', 'touge', reach=.6)
def stonestep(T): T.box('concrete', (-.85, .85), (-.55, .10), (-.24, .24), .03, skip='y', keep=True)
@model('stonelamp', 'touge', reach=.8)
def stonelamp(T):
    """A stone lantern beside a path."""
    n = 6; p = math.pi / 6
    with T.at(yaw=30): T.lathe('granite', [(.34, -.5), (.34, .12), (.26, .18), (.13, .26), (.12, .92), (.24, 1.02), (.25, 1.10), (.17, 1.11), (.17, 1.38), (.17, 1.40)], n, keep=True, smooth=20); T.lathe('granite', [(.17, 1.38), (.40, 1.40), (.36, 1.47), (.12, 1.64), (.07, 1.66), (.09, 1.74), (0, 1.84)], n, keep=True, smooth=20)
    for s in (-1, 1): T.quads('things', np.array([[(-.07, 1.17, s * .150), (.07, 1.17, s * .150), (.07, 1.33, s * .150), (-.07, 1.33, s * .150)]])[:, ::s], np.tile(Reg('ink').full(.5, .5), (4, 1)))
    T.hull((.3, .9, .3), (0, .9, 0))
@model('hokora', 'touge', reach=1.0)
def hokora(T):
    """The shrine itself, not much larger than a cupboard, under the trees."""
    T.box('granite', (-.75, .75), (-.8, .45), (-.65, .65), .03, skip='y', keep=True); T.box('grey_wood', (-.45, .45), (.45, 1.35), (-.38, .34), skip='yY', keep=True, faces={}); T.quads('things', [[(-.30, .60, .345), (.30, .60, .345), (.30, 1.22, .345), (-.30, 1.22, .345)]], np.tile(Reg('tar_wood').uv(2, .1), (4, 1))); [T.box('red', (x - .035, x + .035), (.45, 1.45), (.56, .63), keep=True, skip='yY') for x in (-.45, .45)]
    for s, w in ((1, .85), (-1, .62)): q = np.array([(-.68, 1.72 - w * .55, s * w), (.68, 1.72 - w * .55, s * w), (.68, 1.76, 0), (-.68, 1.76, 0)]); T.quads('things', [q if s > 0 else q[::-1], (q[::-1] if s > 0 else q) - vec(0, .05, 0)], np.tile(Reg('black').uv([0, 1.4, 1.4, 0], [.01, .01, .09, .09]), (2, 1)))
    T.tube('ink', [(-.72, 1.78, 0), (.72, 1.78, 0)], .06, T.n(6, 4), keep=True); T.hull((.7, .8, .6), (0, .8, 0))

def main():
    want = sys.argv[1:] or ['midvinter', 'hellas', 'touge']; f = OUT + 'places.json'; js = json.load(open(f)) if os.path.exists(f) else {}; r = lambda a: [round(float(x), 3) for x in a]
    for land in want:
        all_ = []; [js.pop(k) for k in [k for k, v in js.items() if v['land'] == land]]
        for n, m in kit.MODELS.items():
            if m['group'] != land: continue
            q = kit.build(n); all_ += q; js[n] = dict(land=land, low=r(q[0].low), high=r(q[0].high), triangles=q[0].tris, far=q[1].tris); print(f'{n:18s} {q[0].tris:5d} {q[1].tris:5d}  {(q[0].high - q[0].low).round(2)}', flush=True)
        kit.write(all_, f'{OUT}{land}.glb'); subprocess.run(['npx', 'tsx', 'tools/assets/squeeze.ts', f'{OUT}{land}.glb'], check=True)
    open(f, 'w').write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(d)}' for k, d in js.items()) + '\n}\n')
if __name__ == '__main__': main()
