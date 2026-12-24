"""Quick pictures of a car without a path tracer: a small rasteriser with soft light from 40 directions of the sky and reflections of a
studio with light strips, so that dents and creases show. Two seconds a picture; the last word has car30/look.py (Cycles).

    import quick; quick.shots({'body': (soup, 'paint'), ...}, 'out', ['front', 'side'], livery='x.webp', J=measurements)
    python quick.py <car.glb> <livery|-> <car.json> <out prefix> <view> [...] [size=960x540]"""
import math, os, sys
import numpy as np
from numba import njit, prange
HUB = ['tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms']; SPIN = HUB[:5]; STEER = ['steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons', 'steer_badge']; ARM = ['arm_upper', 'arm_fore', 'glove']
HEAD = 'helmetL,visorL,headL,head_trimL,head_metalL,head_padL,head_collarL'     # to hide for the views out of the driver's eyes
VIEWS = {'over': ((-3.9, .3, 2.4), (-1.4, 0, .9), 45), 'over2': ((3.7, .5, 2.3), (1.2, 0, .7), 45), 'face': ((3.6, .55, .80), (2.0, .28, .52), 62), 'mate': ((-.255, .37, 1.15), (.05, -.60, .92), 21), 'eyes': ((-.255, .37, 1.15), (1.345, .27, .915), 17), 'inside': ((-.95, 1.9, 1.5), (.1, 0, .85), 60), 'cpillar': ((-2.0, 1.75, 1.45), (-1.0, .55, 1.12), 65), 'header': ((1.05, 1.15, 1.62), (.10, .50, 1.32), 70), 'scuttle': ((1.5, 1.25, 1.35), (.45, .55, 1.0), 60), 'tailc': ((-3.2, .5, 1.25), (-2.1, .25, .90), 60), 'front': ((4.6, 3.3, 1.25), (.30, 0, .60), 42), 'rear': ((-4.8, 3.2, 1.75), (-.25, 0, .60), 42), 'side': ((0, 9.5, .95), (0, 0, .70), 62), 'right': ((0, -9.5, .95), (0, 0, .70), 62), 'top': ((-.4, 1.6, 6.6), (0, 0, .5), 42), 'nose': ((4.9, .9, .95), (1.2, 0, .58), 55), 'tail': ((-4.9, .8, 1.2), (-1.2, 0, .62), 50), 'chase': ((-5.9, 0, 2.35), (1.5, 0, .85), 32), 'ahead': ((9.5, 0, .85), (0, 0, .66), 70), 'behind': ((-9.5, 0, .85), (0, 0, .66), 70), 'plan': ((0, .001, 9), (0, 0, 0), 62),
    'lamp': ((3.25, 1.05, .85), (1.95, .50, .60), 50), 'lamp2': ((3.0, 1.7, 1.0), (1.85, .55, .62), 60), 'wheelF': ((2.1, 2.5, .60), (1.28, .72, .42), 60), 'wheelR': ((-2.3, 2.5, .65), (-1.28, .72, .45), 60), 'taill': ((-3.4, 1.15, 1.05), (-2.0, .35, .70), 48), 'taill2': ((-3.3, 1.7, 1.2), (-2.0, .5, .80), 55), 'wing': ((-3.2, 1.7, 1.75), (-1.85, 0, 1.1), 50), 'low': ((3.7, 2.3, .42), (.6, 0, .55), 42), 'front2': ((4.9, -2.6, 1.6), (.2, 0, .55), 45), 'rearlow': ((-4.0, -1.9, .55), (-1.0, 0, .60), 45), 'glass': ((1.9, 2.4, 1.55), (.1, .3, 1.05), 55), 'under': ((2.8, 1.2, -.9), (0, 0, .3), 35),
    'bonnetc': ((1.02, 0, 1.045), (4.0, 0, .75), 20), 'bon': ((3.1, 1.0, 2.0), (1.35, 0, .80), 50), 'flank': ((1.9, 2.6, .85), (.75, .8, .60), 50), 'cock': ((-.27, .37, 1.13), (1.4, .26, .90), 17), 'dials': ((-.30, .37, 1.10), (.36, .37, .88), 40), 'badgeF': ((2.9, .22, .95), (2.05, .0, .66), 80), 'badgeR': ((-3.0, .25, 1.1), (-2.1, .0, .83), 60)}
P_ = dict(black_plastic=((.016,) * 3, .62, 0, 0), black_gloss=((.014,) * 3, .20, 0, .6), rubber=((.022,) * 3, .88, 0, 0), gold=((.62, .40, .13), .34, .95, 0), steel=((.40, .40, .41), .36, 1, 0), alu=((.68, .68, .70), .40, 1, 0), red=((.46, .022, .016), .48, 0, 0), chrome=((.86, .87, .88), .10, 1, 0), mirror=((.9,) * 3, .05, 1, 0), flap=((.20, .013, .011), .7, 0, 0), lamp_black=((.02,) * 3, .35, 0, 0), carbon=((.036,) * 3, .42, 0, .3), dash=((.032,) * 3, .95, 0, 0), lining=((.052,) * 3, .92, 0, 0), fabric=((.036,) * 3, .95, 0, 0), harness=((.42, .02, .018), .8, 0, 0), cage=((.085, .088, .096), .58, 0, 0), suede=((.018,) * 3, .96, 0, 0), yellow=((.75, .62, .03), .6, 0, 0), suit=((.021, .031, .088), .94, 0, 0), glove=((.05, .05, .052), .8, 0, 0), white=((.72,) * 3, .7, 0, 0),
    emit_head=((.9, .9, .88), .3, 0, 0), emit_tail=((.55, .02, .015), .35, 0, 0), emit_brake=((.60, .03, .02), .35, 0, 0), gauge=((.02, .03, .04), .25, 0, 0), trip=((.02, .10, .05), .25, 0, 0), paint=((.42, .035, .03), .35, 0, 1), helmet=((.78, .79, .80), .18, 0, 1), floor=((.20, .19, .175), .9, 0, 0))
DOUBLE = {'black_gloss', 'steel', 'chrome', 'flap', 'lamp_black', 'carbon', 'lining', 'fabric', 'harness', 'floor'}     # drawn from both sides in the game
CLEAR = dict(glass=((.004,) * 3, .45), glass_front=((.006,) * 3, .16), lens=((.02,) * 3, .12), lens_red=((.20, .004, .004), .55), lens_orange=((.8, .22, .02), .7))

@njit(cache=True, fastmath=True)
def raster(S, W, H, z, tid, bu, bv):
    """S (n, 3, 3): screen x, y and 1/depth. Nearest triangle per pixel."""
    for t in range(S.shape[0]):
        x0, y0, w0, x1, y1, w1, x2, y2, w2 = S[t, 0, 0], S[t, 0, 1], S[t, 0, 2], S[t, 1, 0], S[t, 1, 1], S[t, 1, 2], S[t, 2, 0], S[t, 2, 1], S[t, 2, 2]
        if w0 <= 0 or w1 <= 0 or w2 <= 0: continue
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-9: continue
        ax, bx, ay, by = max(0, int(math.ceil(min(x0, x1, x2) - .5))), min(W - 1, int(math.floor(max(x0, x1, x2) - .5))), max(0, int(math.ceil(min(y0, y1, y2) - .5))), min(H - 1, int(math.floor(max(y0, y1, y2) - .5)))
        for j in range(ay, by + 1):
            for i in range(ax, bx + 1):
                px, py = i + .5, j + .5; a = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / den; b = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / den; c = 1 - a - b
                if a < -1e-6 or b < -1e-6 or c < -1e-6: continue
                w = a * w0 + b * w1 + c * w2
                if w > z[j, i]: z[j, i] = w; tid[j, i] = t; bu[j, i] = a * w0 / w; bv[j, i] = b * w1 / w

@njit(cache=True, fastmath=True)
def depthmap(Q, W, z):
    for t in range(Q.shape[0]):
        x0, y0, w0, x1, y1, w1, x2, y2, w2 = Q[t, 0, 0], Q[t, 0, 1], Q[t, 0, 2], Q[t, 1, 0], Q[t, 1, 1], Q[t, 1, 2], Q[t, 2, 0], Q[t, 2, 1], Q[t, 2, 2]; den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-9: continue
        ax, bx, ay, by = max(0, int(math.ceil(min(x0, x1, x2) - .5))), min(W - 1, int(math.floor(max(x0, x1, x2) - .5))), max(0, int(math.ceil(min(y0, y1, y2) - .5))), min(W - 1, int(math.floor(max(y0, y1, y2) - .5)))
        for j in range(ay, by + 1):
            for i in range(ax, bx + 1):
                a = ((y1 - y2) * (i + .5 - x2) + (x2 - x1) * (j + .5 - y2)) / den; b = ((y2 - y0) * (i + .5 - x2) + (x0 - x2) * (j + .5 - y2)) / den; c = 1 - a - b
                if a < 0 or b < 0 or c < 0: continue
                w = a * w0 + b * w1 + c * w2
                if w > z[j, i]: z[j, i] = w
@njit(cache=True, fastmath=True, parallel=False)
def lit(P, N, R, z, W, sc, ox, oy, bias, out, weight):
    """Adds the light from one direction to every point that it reaches, softened over four texels."""
    for k in range(P.shape[0]):
        c = N[k, 0] * R[2, 0] + N[k, 1] * R[2, 1] + N[k, 2] * R[2, 2]
        if c <= 0: continue
        px, py, pz = P[k, 0] + N[k, 0] * .004, P[k, 1] + N[k, 1] * .004, P[k, 2] + N[k, 2] * .004; u = (px * R[0, 0] + py * R[0, 1] + pz * R[0, 2]) * sc + ox; v = (px * R[1, 0] + py * R[1, 1] + pz * R[1, 2]) * sc + oy; d = px * R[2, 0] + py * R[2, 1] + pz * R[2, 2] + bias; i, j = int(math.floor(u - .5)), int(math.floor(v - .5)); fx, fy = u - .5 - i, v - .5 - j; s = 0.
        for a in range(2):
            for b in range(2):
                q = ((1 - fx) if a == 0 else fx) * ((1 - fy) if b == 0 else fy); ii, jj = i + a, j + b
                if ii < 0 or jj < 0 or ii >= W or jj >= W or z[jj, ii] <= d: s += q
        out[k] += weight * c * s

def env(d):
    """Studio: bright horizon, darker zenith, dark ground, long light strips overhead and one low at the side."""
    x, y, z = d[:, 0], d[:, 1], d[:, 2]; t = np.clip(z, 0, 1); sky = np.stack([.62 - .42 * t ** .6, .68 - .40 * t ** .6, .78 - .34 * t ** .6], 1); g = np.clip(-z, 0, 1); gr = np.stack([.20 - .08 * g] * 3, 1) * [1, .97, .92]; m = np.clip(z / .035 + .5, 0, 1)[:, None]; c = gr * (1 - m) + sky * m
    with np.errstate(divide='ignore', invalid='ignore'): a, b = x / np.maximum(z, 1e-3), y / np.maximum(z, 1e-3)
    e = lambda v, w, s: np.clip((w - np.abs(v)) / s + .5, 0, 1); up = z > .02
    for c0 in (-1.25, .0, 1.25): c = c + (up * e(b - c0, .16, .05) * e(a, 2.6, .1))[:, None] * np.array([1.9, 1.9, 1.85])
    return c

def view_matrix(eye, at):
    f = np.array(at, float) - eye; f /= np.linalg.norm(f); r = np.cross(f, [0, 0, 1.]); r /= np.linalg.norm(r); return np.stack([r, np.cross(r, f), f])

class Scene:
    def __init__(s, parts, livery=None, materials={}):
        """parts: name -> (soup or (P, N, U), material)."""
        T = {k: v for k, v in P_.items()}; T.update({k: (tuple(v['color']), v['roughness'], v['metalness'], 0) for k, v in materials.items()}); s.names = []; s.mats = list(T); op, cl = [], []
        for n, (q, m) in parts.items():
            P, N, U = (q.P, q.N, q.U) if hasattr(q, 'P') else q
            if m in CLEAR: cl.append((P, N, U, np.full(len(P), list(CLEAR).index(m)))); continue
            m = m if m in T else 'black_plastic'; op.append((P, N, U, np.full(len(P), s.mats.index(m))))
        n = 41; a, b = np.meshgrid(np.linspace(-15, 15, n), np.linspace(-15, 15, n), indexing='ij'); g = np.stack([a, b, 0 * a], -1); fl = np.concatenate([np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:]], 2).reshape(-1, 3, 3), np.stack([g[:-1, :-1], g[1:, 1:], g[:-1, 1:]], 2).reshape(-1, 3, 3)]); s.nf = len(fl); op.append((fl, np.tile([0, 0, 1.], (len(fl), 3, 1)), np.zeros((len(fl), 3, 2)), np.full(len(fl), s.mats.index('floor'))))
        s.op = [np.concatenate(z) for z in zip(*op)]; s.cl = [np.concatenate(z) for z in zip(*cl)] if cl else None; s.tab = np.array([[*T[k][0], *T[k][1:]] for k in s.mats]); s.ct = np.array([[*CLEAR[k][0], CLEAR[k][1]] for k in CLEAR]); s.im = None
        if livery and livery != '-':
            from PIL import Image
            a = np.asarray(Image.open(livery).convert('RGBA'), 'f') / 255; a[..., :3] = np.where(a[..., :3] < .04045, a[..., :3] / 12.92, ((a[..., :3] + .055) / 1.055) ** 2.4); s.im = a
        # Depth maps of the car from many directions of the sky
        n = 40; k = np.arange(n) + .5; cz = 1 - k / n * .97; ph = k * 2.399963; D = np.stack([np.sqrt(1 - cz * cz) * np.cos(ph), np.sqrt(1 - cz * cz) * np.sin(ph), cz], 1); s.maps = []; car = s.op[0][:-s.nf]; W = 700
        for d in D:
            a = np.cross(d, [0, 0, 1.] if d[2] < .95 else [1., 0, 0]); a /= np.linalg.norm(a); R = np.stack([a, np.cross(d, a), d]); Q = car @ R.T; lo, hi = Q.reshape(-1, 3).min(0), Q.reshape(-1, 3).max(0); sc = (W - 4) / max(hi[0] - lo[0], hi[1] - lo[1]); ox, oy = 2 - lo[0] * sc, 2 - lo[1] * sc; Q = np.stack([Q[..., 0] * sc + ox, Q[..., 1] * sc + oy, Q[..., 2]], -1); z = np.full((W, W), -1e9); depthmap(Q, W, z); s.maps.append((R, z, W, sc, ox, oy))
    def light(s, P, N):
        o = np.zeros(len(P))
        for i, (R, z, W, sc, ox, oy) in enumerate(s.maps): lit(P, N, R, z, W, sc, ox, oy, .006, o, 2 / len(s.maps))
        return o
    def project(s, P, M, eye, F, W, H): q = (P - eye) @ M.T; w = np.where(q[..., 2] > .02, 1 / np.maximum(q[..., 2], .02), 0); return np.stack([W / 2 + q[..., 0] * w * F, H / 2 - q[..., 1] * w * F, w], -1)
    def look(s, eye, at, f, size=(960, 540), ss=2, cull=False, zebra=False, mesh=False):
        W, H = size[0] * ss, size[1] * ss; eye = np.array(eye, float); M = view_matrix(eye, at); F = f / 36 * W
        def buffers(T, z0=None):
            P = T[0]; keep = np.ones(len(P), bool)
            if cull and z0 is None: g = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); keep = (((eye - P[:, 0]) * g).sum(1) > 0) | np.isin(T[3], [i for i, k in enumerate(s.mats) if k in DOUBLE])
            i = np.flatnonzero(keep); z = np.zeros((H, W)) if z0 is None else z0.copy(); t, a, b = np.full((H, W), -1), np.zeros((H, W)), np.zeros((H, W)); raster(s.project(P[i], M, eye, F, W, H), W, H, z, t, a, b); m = t >= 0; t = i[t[m]]; a, b = a[m][:, None], b[m][:, None]; c = 1 - a - b; mix = lambda X: X[t, 0] * a + X[t, 1] * b + X[t, 2] * c; N = mix(T[1]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; Q = mix(P); V = eye - Q; V /= np.linalg.norm(V, axis=1, keepdims=True); N = np.where((N * V).sum(1, keepdims=True) < -.15, -N, N); s.tri = t; return z, m, Q, N, V, mix(T[2]), T[3][t]
        z, m, Q, N, V, U, k = buffers(s.op); T = s.tab[k]; col, ro, me, co = T[:, :3].copy(), T[:, 3].copy(), T[:, 4], T[:, 5].copy()
        if s.im is not None:
            p = (k == s.mats.index('paint')) | (k == s.mats.index('helmet')); h, w = s.im.shape[:2]; q = s.im[np.clip(((1 - U[p, 1]) * h).astype(int), 0, h - 1), np.clip((U[p, 0] * w).astype(int), 0, w - 1)]; col[p] = q[:, :3]; dull = np.clip((1 - q[:, 3]) / .75, 0, 1); co[p] = 1 - .8 * dull; ro[p] = .35 + .3 * dull
        L = s.light(Q, N); nv = np.clip((N * V).sum(1), 0, 1); R = 2 * (N * V).sum(1, keepdims=True) * N - V; amb = np.stack([.62 + .10 * N[:, 2]] * 3, 1) * L[:, None] + .055 * (1.2 - N[:, 2:3])
        if zebra: e = np.stack([(np.sin(np.arctan2(R[:, 2], np.hypot(R[:, 0], R[:, 1])) * 44) > 0) * 1.] * 3, 1)
        else: e = env(R)
        occ = np.clip(L * 1.3 + .10, 0, 1)[:, None]; blur = ro[:, None]; er = e * (1 - blur) ** 1.5 + (1 - (1 - blur) ** 1.5) * amb; fr = .04 + .96 * (1 - nv) ** 5; out = col * (1 - me[:, None]) * amb * 1.05 + er * col * me[:, None] * occ + (er * fr[:, None] * (1 - ro[:, None] * .7) * occ) * (1 - me[:, None]) + e * (fr * co)[:, None] * occ * .8
        if zebra: out = np.where((co > .5)[:, None], .15 + .7 * e, out)
        if mesh: h = (s.tri * 2654435761 % 4294967296) / 4294967296; out = out * 0 + np.stack([h, (h * 7) % 1, (h * 13) % 1], 1) * (.35 + .5 * nv[:, None])
        I = np.zeros((H, W, 3)); I[:] = (.55, .60, .68); I[m] = out
        if s.cl is not None:
            _, m, Q, N, V, U, k = buffers(s.cl, z); T = s.ct[k]; nv = np.clip(np.abs((N * V).sum(1)), 0, 1); R = 2 * (N * V).sum(1, keepdims=True) * N - V; fr = (.05 + .95 * (1 - nv) ** 5)[:, None]; a = T[:, 3:]; I[m] = I[m] * (1 - a) * (1 - fr) + T[:, :3] * a * .8 + env(R) * fr * .9
        I = I.reshape(H // ss, ss, W // ss, ss, 3).mean((1, 3)); I = I * 1.15; I = I * (2.51 * I + .03) / (I * (2.43 * I + .59) + .14); return (np.clip(I, 0, 1) ** (1 / 2.2) * 255).astype('u1')

def placed(parts, J, lock=0., bump=0.):
    """Copies of the wheels at the four corners and the steering wheel in its place."""
    from types import SimpleNamespace as NS; out = {k: v for k, v in parts.items() if k not in HUB + STEER + ARM}; half = J['wheelbase'] / 2
    for n in HUB:
        if n not in parts: continue
        q, m = parts[n]
        for i, x in enumerate((half, -half)):
            for sg in (1, -1):
                # car axes: X forward, Y left; hub made with outside = +Y
                P, N = q.P.copy(), q.N.copy()
                if sg < 0:
                    if n in SPIN: P, N = P * [-1, -1, 1], N * [-1, -1, 1]
                    else: P, N = (P * [1, -1, 1])[:, ::-1], (N * [1, -1, 1])[:, ::-1]
                if i == 0 and lock: a = math.radians(lock); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); P, N = P @ R.T, N @ R.T
                out[f'{n}_{i}{sg}'] = (NS(P=P + [x, sg * J['trackF' if i == 0 else 'trackR'] / 2, J['tyreRadius'] + bump], N=N, U=q.U[:, ::-1] if sg < 0 and n not in SPIN else q.U), m)
    S = J.get('steering')
    if S:
        a = S['tilt']; R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])   # the rim leans back at the top
        for n in STEER:
            if n in parts: q, m = parts[n]; out['p_' + n] = (NS(P=q.P @ R.T + [S['at'][2], S['at'][0], S['at'][1]], N=q.N @ R.T, U=q.U), m)
    return out

def shots(parts, out, views, livery=None, J=None, size=(960, 540), materials={}, **k):
    from PIL import Image
    if J: materials = {**J.get('materials', {}), **materials}; parts = placed(parts, J, k.pop('lock', 0.), k.pop('bump', 0.))
    cols = k.pop('sheet', 0); s = Scene(parts, livery, materials); views = views if isinstance(views, dict) else {v: VIEWS[v] for v in views}; im = [Image.fromarray(s.look(*q, size=size, **k)) for q in views.values()]
    if not cols: return [i.save(f'{out}_{v}.png') for i, v in zip(im, views)]
    w, h = size; big = Image.new('RGB', (w * cols, h * -(-len(im) // cols))); [big.paste(i, (w * (j % cols), h * (j // cols))) for j, i in enumerate(im)]; big.save(f'{out}_sheet.png')

def from_glb(f):
    """Named parts of a .glb in car axes."""
    import json, struct; from types import SimpleNamespace as NS; b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); bin_ = b[28 + n:]; out = {}
    def get(i): A = J['accessors'][i]; V = J['bufferViews'][A['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[A['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[A['type']]; return np.frombuffer(bin_, t, A['count'] * c, V.get('byteOffset', 0) + A.get('byteOffset', 0)).reshape(-1, c)
    for q in J['nodes']:
        if 'mesh' not in q: continue
        for p in J['meshes'][q['mesh']]['primitives']: a = p['attributes']; i = get(p['indices']).ravel(); ax = lambda X: np.stack([X[:, 2], X[:, 0], X[:, 1]], 1)[i].reshape(-1, 3, 3).astype(float); uv = get(a['TEXCOORD_0'])[i].reshape(-1, 3, 2).astype(float) if 'TEXCOORD_0' in a else np.zeros((len(i) // 3, 3, 2)); uv[..., 1] = 1 - uv[..., 1]; out[q['name']] = (NS(P=ax(get(a['POSITION'])), N=ax(get(a['NORMAL'])), U=uv), J['materials'][p['material']]['name'])
    return out

def seated(J):
    """Views out of the driver's eyes, from the measurements of the car."""
    y, z, x = J['eye']; return {'eye': ((x, y, z), (x + 1.6, y - .11, z - .25), 17), 'dial': ((x - .02, y, z - .06), (x + .66, y - .20, z - .27), 28), 'doorin': ((x, y, z), (x + .71, y + .43, z - .37), 24), 'head2': ((x, y, z), (x + .33, y - .27, z + .165), 24), 'wide': ((x - .50, 0, z + .04), (x + .70, 0, z - .28), 20), 'mirrorL': ((x, y, z), (x + .75, .93, z - .10), 45)}

if __name__ == '__main__':
    import json; a = sys.argv[1:]; o = dict(x.split('=') for x in a if '=' in x); glb, livery, js, out, *views = [x for x in a if '=' not in x]
    VIEWS.update(seated(json.load(open(js)))); parts = from_glb(glb); [parts.pop(k) for h in ((o.get('hide', '') + (',' + HEAD if 'eyes' in o else '')).split(',')) for k in list(parts) if h and k.startswith(h)]
    shots(parts, out, views, livery, json.load(open(js)), tuple(int(v) for v in o.get('size', '960x540').split('x')), cull='cull' in o, sheet=int(o.get('cols', 0)), mesh='mesh' in o, lock=float(o.get('lock', 0)), bump=float(o.get('bump', 0)))
