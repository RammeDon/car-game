"""Clothes and things that Rocketbox does not have: padded jackets, vests, beanies, scarves, rucksacks, sunglasses. Made to measure around the fine meshes."""
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from mesh import B, BONES, JACKET, OWN, SECOND, CLOTH, SHINY, Piece, fill, join, lathe, outermost, sheet, smooth
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
J = lambda bind, b: bind[B[b]][:3, 3]
def tree(p): return BVHTree.FromPolygons([Vector(q) for q in p.v], p.tri.tolist())
NECK = .82   # how far up the picture of a jacket its collar begins
ARM = [f'{s} {b}' for s in 'LR' for b in ('UpperArm', 'Forearm', 'Hand', 'Thumb', 'Finger', 'Tips')]


def torso_rays(bind, body, hem, rows, N, top=1.0, collar=None):
    """Rays from the spine outwards, from the hem up and over the shoulders to the neck, then straight up along the collar. t: 0 hem, 1 neck."""
    pel, chest, neck, head = J(bind, 'Pelvis'), J(bind, 'Spine2'), J(bind, 'Neck'), J(bind, 'Head'); arm = J(bind, 'L UpperArm')[1]; mid = body.v[(body.v[:, 1] > pel[1]) & (np.abs(body.v[:, 0]) < .2) & (body.v[:, 1] < arm)]; zc = np.median(mid[:, 2]); t = np.asarray(rows, float)
    y = np.where(t < .66, hem + (arm - .05 - hem) * t / .66, arm - .05 + .02 * sst(.66, 1, t)); e = np.radians(74) * np.clip((t - .62) / .38, 0, 1) ** .9; z = zc + (neck[2] - zc) * sst(.6, 1, t); up = np.zeros_like(t)
    if collar is not None: k = t > 1; y = np.where(k, neck[1] + (t - 1) * collar, y); e = np.where(k, 0, e); z = np.where(k, neck[2] + (head[2] - neck[2]) * np.clip((t - 1) * 1.2, 0, 1) + .012, z)
    a = np.arange(N) / N * 2 * np.pi - np.pi; o = np.stack([up, y, z], 1); w = np.stack([np.cos(e)[:, None] * np.sin(a), np.broadcast_to(np.sin(e)[:, None], (len(t), N)), np.cos(e)[:, None] * np.cos(a)], 2); return o, w, a


def quilt(x, n, sharp=.45):
    """Padding between seams: 0 at the seams, 1 between them. x: 0-1 along the cloth, n chambers."""
    return np.abs(np.sin(np.pi * x * n)) ** sharp


def coat(bind, body, head, style, rect, sleeve, fine=1.0):
    """A jacket over the whole upper body. style: puffer or shell. rect, sleeve: places in the picture of the clothes."""
    puffer = style == 'puffer'; hem = J(bind, 'Pelvis')[1] - (.055 if puffer else .10); n = 9 if puffer else 0; N = 20 if fine >= 1 else 12; per = 2 if fine >= 1 else 1
    if puffer: t = np.concatenate([[0], np.linspace(0, 1, n * per + 1)[1:]]) if per > 1 else np.linspace(0, 1, 8)
    else: t = np.linspace(0, 1, 14 if fine >= 1 else 7)
    ct = np.array([1.15, 1.6, 2.05] if fine >= 1 else [1.35, 2.0]); rows = np.concatenate([t, ct]); arms = body.weight(*ARM); T = join([body.pick((arms < .55)), head.pick(head.weight('Head', 'Jaw') < .97)]); o, w, a = torso_rays(bind, body, hem, rows, N, collar=.045); tr = tree(T); r = lathe(tr, o, w, 0, (1.0, 1.3))
    k = len(t); e = np.full(len(rows), .030 if puffer else .018); e[:k] *= np.where(t < .04, .45, 1); q = quilt(t, n) * .013 if puffer and per > 1 else 0 * t; r[:k] += (e[:k] + q)[:, None]
    # The belly of a padded jacket hangs a little over its hem; it never clings to the waist
    waist = r[:k]; low = t < .55; waist[low] = np.maximum(waist[low], (gaussian_filter1d(waist[low], 4, axis=0, mode='nearest') * .97))
    nr = r[k:].copy(); base = np.median(nr, 0); r[k:] = np.clip(base, .058, .085) + (.026 if puffer else .017) + (np.array([.005, .010, .0]) if fine >= 1 else np.array([.007, 0]))[:, None]; front = np.cos(a) > .2; r[k:, front] += .006
    P = o[:, None] + w * r[..., None]; lim = abs(J(bind, 'L UpperArm')[0]) + (.012 if puffer else .004); near = sst(J(bind, 'L UpperArm')[1] - .20, J(bind, 'L UpperArm')[1] - .08, P[..., 1]); P[..., 0] = P[..., 0] * (1 - near) + np.clip(P[..., 0], -lim, lim) * near   # the sleeves begin where the shoulders end
    lip = P[0] * [.86, 1, .86] + [0, .035, 0]; end = P[-1] * 1.0; mid = o[-1]; inner = mid + (end - mid) * .80 - [0, .02, 0]; P = np.concatenate([lip[None], P, inner[None]]); v = np.concatenate([[0], np.where(rows <= 1, .01 + rows * (NECK - .01), NECK + (rows - 1) / 1.05 * (.98 - NECK)), [1]]); up = join([body.pick(arms < .8), head.pick(head.weight('Head', 'Jaw') < .5)])
    out = [sheet(P, rect, v, JACKET, up)]
    for s in 'LR':
        sh, el, wr = J(bind, f'{s} UpperArm'), J(bind, f'{s} Forearm'), J(bind, f'{s} Hand'); L1, L2 = np.linalg.norm(el - sh), np.linalg.norm(wr - el); L = L1 + L2; m = 7 if puffer else 0; q = (np.concatenate([np.linspace(0, 1, m * per + 1), [1.02]]) if per > 1 else np.linspace(0, 1, 6)) if puffer else np.linspace(0, 1, 11 if fine >= 1 else 6); d = -.085 + (L + .085 + .026) * np.minimum(q, 1); M = 10 if fine >= 1 else 7
        c = np.where((d < L1)[:, None], sh + (el - sh) * (d / L1)[:, None], el + (wr - el) * ((d - L1) / L2)[:, None]); c = gaussian_filter1d(c, .8, axis=0, mode='nearest'); ax = np.gradient(c, axis=0); ax /= np.linalg.norm(ax, axis=1, keepdims=True); f = np.array([0, 0, 1.0]); f = f - ax * (ax @ f)[:, None]; f /= np.linalg.norm(f, axis=1, keepdims=True); g = np.cross(ax, f); b = np.arange(M) / M * 2 * np.pi; ways = f[:, None] * np.cos(b)[None, :, None] + g[:, None] * np.sin(b)[None, :, None]
        side = body.weight(*[f'{s} {x}' for x in ('UpperArm', 'Forearm', 'Clavicle')]) > .30; A = body.pick(side & (body.weight(f'{s} Hand', f'{s} Finger', f'{s} Tips', f'{s} Thumb') < .35)); r = lathe(tree(A), c, ways, 0, (1.2, 1.2), most=.13); r = np.minimum(r, .085); r += (.022 if puffer else .013) + (quilt(np.minimum(q, 1), m)[:, None] * .010 if puffer and per > 1 else 0); cuff = q > .97; r[cuff] = np.clip(r[cuff], .041, .046 if puffer else .043); P = c[:, None] + ways * r[..., None]; tip = c[-1] + (P[-1] - c[-1]) * .55 - ax[-1] * .02; root = c[0] + (P[0] - c[0]) * .35 - ax[0] * .015; P = np.concatenate([root[None], P, tip[None]]); v = np.concatenate([[0], .005 + np.minimum(q, 1) * .955, [1]])
        out.append(sheet(P, sleeve, v, JACKET, body.pick(body.weight(f'{s} Hand', f'{s} Finger', f'{s} Tips', f'{s} Thumb') < .5), inside=True))
    return join(out)


def vest(bind, body, head, rect, fine=1.0, ease=.014):
    """A thin warning vest over whatever is worn."""
    N = 24 if fine >= 1 else 14; t = np.linspace(.02, .93, 13 if fine >= 1 else 6); arms = body.weight(*ARM); o, w, a = torso_rays(bind, body, J(bind, 'Pelvis')[1] - .03, t, N); r = lathe(tree(body.pick(arms < .5)), o, w, ease, (1.0, 1.2)); low = t < .6; r[low] = np.maximum(r[low], gaussian_filter1d(r[low], 3, axis=0, mode='nearest')); P = o[:, None] + w * r[..., None]; lim = abs(J(bind, 'L UpperArm')[0]) + .035; P[..., 0] = np.clip(P[..., 0], -lim, lim); return sheet(P, rect, t, SECOND, body.pick(arms < .8))


SKULL = np.array([0, .100, .012])   # the middle of the head, above its joint
def brim(a): return .01 + .27 * np.cos(a) - .05 * np.abs(np.sin(a))   # how high a hat sits: over the forehead, half over the ears, low at the neck
def crown(bind, head, rows, N, drop=0.0):
    """Rays around the skull. e: 0 at the brim, 90 degrees at the top. The brim is higher over the eyes than at the neck."""
    c = J(bind, 'Head') + SKULL; a = np.arange(N) / N * 2 * np.pi - np.pi; e = np.asarray(rows)[:, None] * np.pi / 2 + (brim(a) - drop) * (1 - np.asarray(rows)[:, None]); w = np.stack([np.cos(e) * np.sin(a), np.sin(e), np.cos(e) * np.cos(a)], 2); return np.repeat(c[None], len(e), 0), w, a


def beanie(bind, head, rect, fine=1.0, pom=False, big=.132):
    """Returns the hat, and a test for what of the head is hidden under it."""
    N = 20 if fine >= 1 else 10; t = np.array([0, .07, .19, .25, .40, .58, .76, .90, 1.0] if fine >= 1 else [0, .2, .5, .8, 1.0]); o, w, a = crown(bind, head, t, N); r = lathe(tree(head), o, w, 0, (1.4, 1.6)); r = np.minimum(r, big - .02 * t[:, None]); r += .009 + .010 * sst(.27, .20, t)[:, None] + .016 * sst(.55, 1, t)[:, None]; r[-1] = r[-1].mean(); P = o[:, None] + w * r[..., None]; low = o[0] + (P[0] - o[0]) * .90 + [0, .012, 0]; P = np.concatenate([low[None], P]); v = np.concatenate([[0], .02 + t * .98]); out = [sheet(P, rect, v, SECOND, head.pick(head.weight('Head') > .9))]
    if pom:
        top = P[-1].mean(0) + [0, .018, 0]; q = np.linspace(-1, 1, 6 if fine >= 1 else 4); M = 10 if fine >= 1 else 6; b = np.arange(M) / M * 2 * np.pi; S = top + .036 * np.stack([np.cos(q * np.pi / 2)[:, None] * np.cos(b), np.broadcast_to(np.sin(q * np.pi / 2)[:, None], (len(q), M)), -np.cos(q * np.pi / 2)[:, None] * np.sin(b)], 2); out.append(sheet(S, rect, (q + 1) / 2, SECOND, head.pick(head.weight('Head') > .9)))
    c = o[0]; return join(out), lambda p: hidden(p, c)


def hidden(p, c, up=.16):
    """Triangles that lie under a hat: above its brim."""
    m = p.mid() - c; a = np.arctan2(m[:, 0], m[:, 2]); e = np.arctan2(m[:, 1], np.hypot(m[:, 0], m[:, 2])); return e > brim(a) + up


def scarf(bind, body, head, over, rect, fine=1.0, tail=True, seed=1):
    """A knitted scarf, wound once and hanging down in front. `over`: what is worn below it."""
    R = np.random.default_rng(seed); N, M = (18, 8) if fine >= 1 else (10, 5); a = np.arange(N) / N * 2 * np.pi - np.pi; nk = J(bind, 'Neck'); hd = J(bind, 'Head'); c = nk * .45 + hd * .55 + [0, -.012, .018]; tr = tree(join([body, head] + ([over] if over is not None else []))); r = np.array([np.nanmin([outermost(tr, c + [0, h, 0], np.array([np.sin(x), 0, np.cos(x)]), .22) for h in (-.01, .02)] or [np.nan]) for x in a]); r = np.where(np.isfinite(r), np.clip(r, .055, .092), .075); r = gaussian_filter1d(r, 1.5, mode='wrap') + .018
    lump = gaussian_filter1d(R.normal(0, 1, N), 1, mode='wrap') * .005; b = np.arange(M) / M * 2 * np.pi; P = np.zeros((N, M, 3))
    for i, x in enumerate(a): d = np.array([np.sin(x), 0, np.cos(x)]); P[i] = c + d * (r[i] + (.020 + lump[i]) * np.cos(b))[:, None] + np.array([0, 1, 0]) * ((.044 + lump[i]) * np.sin(b) - .014 * np.cos(x) - .004)[:, None]
    P = np.concatenate([P, P[:1]]); src = join([head.pick(head.weight('Neck', 'Head') > .6), body.pick(body.weight('Neck', 'Spine2') > .5)]); out = [sheet(P, rect, np.linspace(0, 1, N + 1), SECOND, src)]
    if tail:
        n = 8 if fine >= 1 else 4; ys = np.linspace(c[1] - .02, c[1] - .40, n); x0 = .035; m = 4; Q = np.zeros((n, m, 3))
        for j, y in enumerate(ys):
            for i in range(m): x = x0 + (i / (m - 1) - .5) * (.085 + .02 * j / n) + .02 * j / n; h = tr.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)), 1); z = h[0][2] if h[0] is not None else (Q[j - 1, i, 2] if j else .1); Q[j, i] = (x, y, z + .016 + .006 * (i % 3 > 0))
        Q[:, :, 2] = gaussian_filter1d(Q[:, :, 2], 1.0, axis=0, mode='nearest'); out.append(sheet(Q[::-1], rect, np.linspace(0, 1, n), SECOND, body.pick(body.weight('Spine1', 'Spine2', 'Neck') > .5), wrap=False))
    return join(out)


def glasses(bind, head, rect):
    """Wrapped sports sunglasses."""
    c = J(bind, 'Head') + [0, .098, 0]; a = np.radians([-66, -50, -36, -22, -9, 0, 9, 22, 36, 50, 66]); e = np.radians([-12, -4, 4, 9.5]); tr = tree(head); P = np.zeros((4, 11, 3))
    r = np.array([[outermost(tr, c, np.array([np.cos(y) * np.sin(x), np.sin(y), np.cos(y) * np.cos(x)]), .3) for x in a] for y in e]); r = np.where(np.isfinite(r), r, .09); r = np.maximum(gaussian_filter(r, (2, .8), mode='nearest'), gaussian_filter1d(r.max(0), .6, mode='nearest') - .004)
    for j, y in enumerate(e):
        for i, x in enumerate(a): d = abs(np.degrees(x)); s = np.interp(d, [0, 9, 22, 36, 50, 66], [.18, .62, 1, .92, .42, .16] if y < 0 else [.62, .85, 1, .95, .7, .45]); yy = y * s; P[j, i] = c + np.array([np.cos(yy) * np.sin(x), np.sin(yy), np.cos(yy) * np.cos(x)]) * (r[j, i] + .006)
    return sheet(P, rect, np.linspace(0, 1, 4), SHINY, head.pick(head.weight('Head') > .97), wrap=False)


def rucksack(bind, body, over, rect, strap, fine=1.0):
    """Sits on the back of what is worn, with two straps over the shoulders."""
    W = over if over is not None else body; tr = tree(W); c = J(bind, 'Spine2') + [0, -.05, 0]; h = tr.ray_cast(Vector((0, c[1], -.6)), Vector((0, 0, 1)), 1); back = h[0][2] if h[0] is not None else c[2] - .12; M, R = (16, 9) if fine >= 1 else (8, 6); b = np.arange(M) / M * 2 * np.pi; q = np.array([0, .04, .16, .32, .50, .68, .84, .95, 1.]) if fine >= 1 else np.array([0, .08, .35, .65, .92, 1.]); P = np.zeros((R, M, 3)); sq = lambda x, p: np.sign(x) * np.abs(x) ** p
    for j, s in enumerate(q): y = c[1] - .25 + .47 * s; k = (1 - abs(2 * s - 1) ** (5 if s < .5 else 3.2)) ** .5 * .86 + .14; wide, deep = .150 * k * (1 - .10 * s), k * (.105 + .030 * np.exp(-((s - .28) / .17) ** 2) - .030 * s); P[j] = np.stack([wide * sq(np.sin(b), .62), np.full(M, y), back - .008 - np.minimum(.07, deep) * .35 - deep * .75 + deep * sq(np.cos(b), .7)], 1)   # straight at the back, a pocket low in front, round at the top
    src = body.pick((body.weight('Spine1', 'Spine2') > .6)); out = [sheet(P, rect, q, SECOND, src, k=30)]
    for s in (1, -1):
        L = np.linspace(0, 1, 13 if fine >= 1 else 6); Q = np.zeros((len(L), 2, 3)); x0 = .085 * s; ang = np.radians(-75 + 250 * L); o = np.array([0, J(bind, 'L UpperArm')[1] - .11, J(bind, 'Spine2')[2]])
        for j, g in enumerate(ang):
            for i, dx in enumerate((-.026, .026)): d = np.array([0, np.sin(g), -np.cos(g)]); r = outermost(tr, o + [x0 + dx + .03 * s * np.sin(max(0, g)) * 0, 0, 0], d, .5); Q[j, i] = o + [x0 + dx, 0, 0] + d * ((r if np.isfinite(r) else .12) + .010)
        out.append(sheet(Q, strap, L, SECOND, body.pick(body.weight('Spine1', 'Spine2', 'Neck', 'L Clavicle', 'R Clavicle') > .6), wrap=False, k=12))
    return join(out)
