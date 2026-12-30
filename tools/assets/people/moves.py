"""What people do: movements recorded for Rocketbox, cut into loops, and others made out of them by leading hands and feet to where they belong."""
import numpy as np
from scipy.spatial.transform import Rotation as Ro, Slerp
from mesh import B, BONES, LEAD, person

CLIPS = '.cache/crowd/clips/'
PARENT = {'Pelvis': None, 'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck', 'Jaw': 'Head'}
for s in 'LR': PARENT.update({f'{s} Clavicle': 'Neck', f'{s} UpperArm': f'{s} Clavicle', f'{s} Forearm': f'{s} UpperArm', f'{s} Hand': f'{s} Forearm', f'{s} Thumb': f'{s} Hand', f'{s} Finger': f'{s} Hand', f'{s} Tips': f'{s} Finger', f'{s} Thigh': 'Spine', f'{s} Calf': f'{s} Thigh', f'{s} Foot': f'{s} Calf', f'{s} Toe': f'{s} Foot'})
ORDER = sorted(BONES, key=lambda b: (lambda f: f(f, b))(lambda f, b: 0 if PARENT[b] is None else 1 + f(f, PARENT[b])))
BELOW = {b: [B[c] for c in BONES if (lambda f: f(f, c))(lambda f, c: c == b or (PARENT[c] is not None and f(f, PARENT[c])))] for b in BONES}
BIND = {'m': person('Male_Adult_05')['bind'], 'f': person('Female_Adult_07')['bind']}
JOINT = {k: b[:, :3, 3] for k, b in BIND.items()}
AXES = {k: Ro.from_matrix(b[:, :3, :3] / np.linalg.norm(b[:, :3, :3], axis=1, keepdims=True)) for k, b in BIND.items()}
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


class Move:
    """q (frames, bones, 4): turn of every bone out of the bind pose. p: where its joint is. fps."""
    def __init__(s, sex, q, p, fps=30): s.sex, s.q, s.p, s.fps = sex, q, p, fps
    def copy(s): return Move(s.sex, s.q.copy(), s.p.copy(), s.fps)
    def __len__(s): return len(s.q)
    def j(s, b): return s.p[:, B[b]]
    def turn(s, bone, r, pivot=None):
        """Turn a bone and all that hangs on it. r: one rotation or one per frame."""
        piv = (s.j(bone) if pivot is None else pivot)[:, None]; r = r if len(np.atleast_2d(r.as_quat())) > 1 else Ro.from_quat(np.repeat(np.atleast_2d(r.as_quat()), len(s), 0))
        for b in BELOW[bone]: s.q[:, b] = (r * Ro.from_quat(s.q[:, b])).as_quat(); s.p[:, b] = piv[:, 0] + r.apply(s.p[:, b] - piv[:, 0])
        return s
    def shift(s, d): s.p += np.asarray(d)[..., None, :] if np.ndim(d) == 2 else np.asarray(d); return s
    def reach(s, limb, target, hint, tip=None, amount=1.0):
        """Two bones to a target, one per frame. limb: ('L UpperArm', 'L Forearm', 'L Hand'). hint: which way the elbow or knee points."""
        a, b, c = limb; t = np.broadcast_to(np.asarray(target, float), (len(s), 3)); A = s.j(a).copy(); t = s.j(c) * (1 - amount) + t * amount if np.ndim(amount) == 0 and amount < 1 else t; l1, l2 = np.linalg.norm(s.j(b) - A, axis=1), np.linalg.norm(s.j(c) - s.j(b), axis=1); d = np.clip(np.linalg.norm(t - A, axis=1), .12, (l1 + l2) * .995); way = unit(t - A); h = np.broadcast_to(np.asarray(hint, float), (len(s), 3)); side = unit(h - way * (h * way).sum(1, keepdims=True)); x = (d * d + l1 * l1 - l2 * l2) / (2 * d); y = np.sqrt(np.maximum(0, l1 * l1 - x * x)); K = A + way * x[:, None] + side * y[:, None]
        # the plane in which the limb bends comes along, so that sleeves and trousers do not twist
        def frame(u, n): n = unit(n - u * (n * u).sum(1, keepdims=True)); return Ro.from_matrix(np.stack([u, n, np.cross(u, n)], 2))
        u0, v0 = unit(s.j(b) - A), unit(s.j(c) - s.j(b)); n0 = np.cross(u0, v0); weak = np.linalg.norm(n0, axis=1) < .05; n1 = np.cross(way, side) * -1
        g = Ro.from_quat(s.q[:, B[a]]); bend = {'L UpperArm': [0, 0, -1.], 'R UpperArm': [0, 0, 1.]}.get(a, [1., 0, 0]); ref = np.where(weak[:, None], g.apply(np.repeat([bend], len(s), 0)), n0); sgn = np.sign((np.cross(u0, v0) * ref).sum(1) + 1e-9)[:, None]; n0 = np.where(weak[:, None], ref, n0 * sgn); u1 = unit(K - A); v1 = unit(t * 0 + A + way * d[:, None] - K); n1 = np.cross(u1, v1); n1 = np.where(np.linalg.norm(n1, axis=1, keepdims=True) < .02, np.cross(way, side), n1); s.turn(a, frame(u1, n1) * frame(u0, n0).inv()); v0 = unit(s.j(c) - s.j(b)); s.turn(b, frame(v1, n1) * frame(v0, n1).inv())
        return s
    def hand(s, side, fingers, palm):
        """Point the fingers one way and the palm another (both one per frame or fixed)."""
        J = JOINT[s.sex]; f0 = unit(J[B[f'{side} Tips']] - J[B[f'{side} Hand']]); th = J[B[f'{side} Thumb']] - J[B[f'{side} Hand']]; n0 = np.cross(f0, th) * (1 if side == 'L' else -1); n0 = unit(n0 - f0 * (n0 @ f0)); f1 = unit(np.broadcast_to(np.asarray(fingers, float), (len(s), 3))); n1 = np.broadcast_to(np.asarray(palm, float), (len(s), 3)); n1 = unit(n1 - f1 * (n1 * f1).sum(1, keepdims=True)); M0 = np.stack([f0, n0, np.cross(f0, n0)], 1); M1 = np.stack([f1, n1, np.cross(f1, n1)], 2); want = Ro.from_matrix(M1 @ M0.T); return s.turn(f'{side} Hand', want * Ro.from_quat(s.q[:, B[f'{side} Hand']]).inv())
    def grip(s, side, close=1.0, thumb=1.0):
        """Close the hand round a stick (1) or hold it flat (0), starting from the open hand of the bind pose."""
        J = JOINT[s.sex]; h = B[f'{side} Hand']; f0 = unit(J[B[f'{side} Tips']] - J[h]); th = J[B[f'{side} Thumb']] - J[h]; n0 = np.cross(f0, th) * (1 if side == 'L' else -1); ax = unit(np.cross(f0, n0)); H = Ro.from_quat(s.q[:, h])
        for b, a in ((f'{side} Finger', 75), (f'{side} Tips', 85), (f'{side} Thumb', 0)):   # start flat
            i = B[b]; par = B[PARENT[b]]; s.q[:, i] = H.as_quat() if b.endswith(('Finger', 'Thumb')) else s.q[:, par]; s.p[:, i] = s.p[:, par] + Ro.from_quat(s.q[:, par]).apply(J[i] - J[par])
            if a: s.turn(b, Ro.from_rotvec(H.apply(ax) * np.radians(a * close)))
        s.turn(f'{side} Thumb', Ro.from_rotvec(H.apply(unit(f0)) * np.radians(38 * thumb) * (1 if side == 'L' else -1)) * Ro.from_rotvec(H.apply(ax) * np.radians(25 * thumb))); return s
    def jaw(s, deg):
        """Open the mouth: degrees, one or one per frame."""
        a = np.broadcast_to(np.asarray(deg, float), len(s)); H = Ro.from_quat(s.q[:, B['Head']]); s.q[:, B['Jaw']] = H.as_quat(); s.p[:, B['Jaw']] = s.j('Head') + H.apply(JOINT[s.sex][B['Jaw']] - JOINT[s.sex][B['Head']]); return s.turn('Jaw', Ro.from_rotvec(H.apply([1., 0, 0]) * np.radians(a)[:, None]))
    def cut(s, t0, t1=None, blend=.6):
        """A piece that runs in a circle: its end melts into what came before its beginning."""
        a, b, n = int(t0 * s.fps), int((t1 or 1e9) * s.fps), int(blend * s.fps); b = min(b, len(s)); n = min(n, a); o = Move(s.sex, s.q[a:b].copy(), s.p[a:b].copy(), s.fps)
        if n: w = np.linspace(0, 1, n + 1)[1:]; w = (w * w * (3 - 2 * w))[:, None, None]; o.q[-n:] = near(o.q[-n:], s.q[a - n:a], w); o.p[-n:] = o.p[-n:] * (1 - w) + s.p[a - n:a] * w
        return o
    def at(s, t):
        """The movement at other times (seconds, any order, clamped)."""
        x = np.clip(np.asarray(t) * s.fps, 0, len(s) - 1.001); i = x.astype(int); w = (x - i)[:, None, None]; return Move(s.sex, near(s.q[i], s.q[i + 1], w), s.p[i] * (1 - w) + s.p[i + 1] * w, s.fps)
    def rate(s, fps): n = max(2, int(round(len(s) / s.fps * fps))); o = s.at(np.arange(n) / n * len(s) / s.fps) if fps != s.fps else s.copy(); o.fps = fps; return o


def near(a, b, w):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); return unit(a * (1 - w) + b * w)


def load(name, sex, src=None):
    """A recorded movement for the man's or the woman's skeleton. src: whose recording, if not one's own."""
    k = src or sex; z = np.load(f'{CLIPS}{k}_{name}.npz'); names = [str(b) for b in z['bones']]; G = z['G'][:, [names.index(LEAD[b]) for b in BONES]]; R = G[..., :3, :3] / np.linalg.norm(G[..., :3, :3], axis=2, keepdims=True); F = len(G); q = np.zeros((F, len(BONES), 4)); p = np.zeros((F, len(BONES), 3)); J = JOINT[sex]
    for i in range(len(BONES)): q[:, i] = (Ro.from_matrix(R[:, i]) * AXES[sex][i].inv()).as_quat()
    k1 = J[B['Pelvis'], 1] / JOINT[k][B['Pelvis'], 1]
    for b in ORDER:
        i = B[b]
        if PARENT[b] is None: p[:, i] = G[:, i, :3, 3] * k1
        else: j = B[PARENT[b]]; p[:, i] = p[:, j] + Ro.from_quat(q[:, j]).apply(J[i] - J[j])
    return Move(sex, q, p)


def join(*ms): return Move(ms[0].sex, np.concatenate([m.q for m in ms]), np.concatenate([m.p for m in ms]), ms[0].fps)
def mix(a, b, bones):
    """Movement a, but the bones below `bones` from b (same length)."""
    o = a.copy(); n = len(a); q, p = b.q[np.arange(n) % len(b)], b.p[np.arange(n) % len(b)]
    for top in bones:
        i0 = B[top]; pa = B[PARENT[top]]; r = Ro.from_quat(a.q[:, pa]) * Ro.from_quat(q[:, pa]).inv(); base = o.p[:, i0].copy()
        for i in BELOW[top]: o.q[:, i] = (r * Ro.from_quat(q[:, i])).as_quat(); o.p[:, i] = base + r.apply(p[:, i] - p[:, i0])
    return o
def side(s): return (f'{s} UpperArm', f'{s} Forearm', f'{s} Hand')
def leg(s): return (f'{s} Thigh', f'{s} Calf', f'{s} Foot')


def feet(m, base):
    """Keep the feet where they are in `base` after the hips have been moved: the knees give."""
    for s in 'LR':
        t = base.j(f'{s} Foot'); q0 = base.q[:, [B[f'{s} Foot'], B[f'{s} Toe']]].copy(); m.reach(leg(s), t, [(.12 if s == 'L' else -.12), 0, 1]); m.q[:, B[f'{s} Foot']] = q0[:, 0]; m.p[:, B[f'{s} Toe']] = m.j(f'{s} Foot') + Ro.from_quat(q0[:, 0]).apply(JOINT[m.sex][B[f'{s} Toe']] - JOINT[m.sex][B[f'{s} Foot']]); m.q[:, B[f'{s} Toe']] = q0[:, 1]
    return m


def eu(axes, deg): a = np.asarray(deg, float); return Ro.from_euler(axes, a[:, None] if a.ndim == 1 and len(axes) == 1 else a, degrees=True)
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
def wob(n, fps, seed, slow=1.0):
    """Unrest of a hand that is held still: closes on itself after n frames."""
    R = np.random.default_rng(seed); t = np.arange(n) / n * 2 * np.pi; o = np.zeros((n, 3)); d = n / fps
    for k in range(1, 7): f = max(1, round(k * d / 5 * slow)); o += R.normal(0, 1, 3) / k * np.sin(f * t[:, None] + R.uniform(0, 6.28, 3))
    return o / 1.5


def everything(sex):
    """name -> (movement, loops). Times are of the recordings."""
    L = lambda n, **k: load(n, sex, **k); M = sex == 'm'; O = {}; idle = L('idle_neutral_01'); h = JOINT[sex][B['Head']][1]; sh = JOINT[sex][B['L UpperArm']]; wide, high = sh[0], sh[1]
    O['idle'] = idle.cut(0, None, 0).jaw(0); O['idle2'] = L('idle_neutral_05').cut(1.5, 16.5, 1.2).jaw(0); O['wait'] = (L('idle_waiting_01').cut(3, 21, 1.4) if M else L('idle_waiting_01').cut(4, 22, 1.4)).jaw(0)
    lk = [L(f'idle_look_around_0{k}') for k in (1, 2, 3)]; O['look'] = join(*lk).jaw(0)
    b = L('idle_neutral_03').cut(1.2, 11.2, 1.1); n = len(b); w = wob(n, 30, 3, .6) * .006; p = b.copy()   # hands in the pockets of the jacket
    for s, k in (('L', 1), ('R', -1)): hip = b.j('Pelvis'); p.reach(side(s), hip + [k * (.180 if M else .165), .085, .075] + w, [k * 1.0, -.1, -.9]); p.hand(s, [-k * .34, -.78, .42], [-k * .75, .1, -.55]); p.grip(s, .35, .3)
    O['pockets'] = p.jaw(0)
    b = L('idle_neutral_02').cut(1.2, 10.6, 1.0); n = len(b); c = b.copy(); w = wob(n, 30, 4, .6) * .004; ch = b.j('Spine2') * .5 + b.j('Spine1') * .5   # arms folded
    c.reach(side('R'), ch + [.085, .045, .205] + w, [-1, -.55, .15]); c.hand('R', [.96, .24, -.12], [-.1, -.35, -.9]); c.reach(side('L'), ch + [-.075, .005, .235] + w, [1, -.55, .15]); c.hand('L', [-.95, .20, -.28], [.05, .3, -.9]); c.grip('L', .25, .3); c.grip('R', .22, .3); O['folded'] = c.jaw(0)
    talk = lambda m, seed: m.jaw(np.maximum(0, wob(len(m), 30, seed, 9)[:, 0]) * 5 * (wob(len(m), 30, seed + 1, 1)[:, 1] > -.3)); O['talk'] = talk(L('gestic_talk_excited_01').cut(2, 14, .8), 1); O['talk2'] = talk(L('gestic_talk_relaxed_01').cut(2, 13, .8), 5); O['listen'] = L('gestic_listen_neutral_01').cut(1.5, 11.5, .9).jaw(0); O['laugh'] = (lambda m: m.jaw(3 + 6 * np.abs(np.sin(np.arange(len(m)) / 30 * 2 * np.pi * 2.3))))(L('gestic_laugh_loud').cut(1.5, 8.5, .8)); O['text'] = L('cell_phone_textmessage').cut(3, 12, .8).jaw(0)
    yell = lambda m, seed, a=9: m.jaw(np.clip(a * (.75 + .6 * wob(len(m), 30, seed, 3)[:, 0]), 0, 14))
    O['clap'] = L('claphands_01').cut(1.7 if M else 2.0, 4.6 if M else 6.6, .4).jaw(2); O['clap2'] = yell(L('claphands_02').cut(2.2, 8.2, .5), 11, 6)
    O['cheer'] = yell(L('cheer_01').cut(1.2, 9.5, .6) if M else L('cheer_01').cut(1.2, 9.8, .6), 12); O['cheer2'] = yell(L('cheer_05', src=None).cut(.5, 5.7, .4), 13)
    up = L('cheer_04', src='m'); fists = up.cut(1.0, 3.55, .5); O['wave2'] = yell(L('wave_02', src='m').cut(1.3, 4.9, .5) if M else L('wave_02').cut(1.4, 3.6, .45), 14); O['wave'] = (L('wave_01').cut(.95, 1.95, .28) if M else L('wave_01').cut(1.35, 2.5, .3)).jaw(4)
    # Both fists up, and jumping: knees give, off the ground, land again
    T = .6; n = 54; t = np.arange(n) / 30; ph = (t / T) % 1; f = fists.at((np.arange(n) / n) * (len(fists) - 1) / 30); f.p -= (f.j('Pelvis') - f.j('Pelvis').mean(0))[:, None] * [1, 0, 1]; base = idle.at(np.full(n, .5)); air = np.clip((ph - .30) / .45, 0, 1); hop = .17 * 4 * air * (1 - air); dip = -.085 * (sm(ph / .15) * (1 - sm((ph - .15) / .15))) - .10 * sm((ph - .75) / .10) * (1 - sm((ph - .85) / .15)); f = mix(base, f, ['Spine1']); g = f.copy(); d = np.zeros((n, 3)); d[:, 1] = hop + dip; g.shift(d); lead = f.copy(); lift = np.zeros((n, 3)); lift[:, 1] = hop; lead.shift(lift); feet(g, lead); g.turn('Spine1', eu('x', (np.degrees(dip) * .9))); pump = -14 * np.cos(2 * np.pi * ph)
    for s in 'LR': g.turn(f'{s} UpperArm', eu('x', pump)); g.grip(s, 1, 1)
    for s in 'LR': [g.turn(f'{s} Foot', eu('x', 28 * np.sin(np.pi * air)))]
    O['jump'] = yell(g, 15, 11); u = fists.copy(); n = len(u); pump = -12 * np.cos(2 * np.pi * 5 * np.arange(n) / n)
    for s in 'LR': u.turn(f'{s} UpperArm', eu('x', pump)); u.grip(s, 1, 1)
    O['fists'] = yell(u, 16, 10)
    # Filming: with both hands in front of the face, and with one arm stretched up over the others
    hold = L('take_picture').cut(2.4, 4.3, .5) if M else L('take_picture').cut(2.3, 5.2, .6); b = idle.cut(0, 8, 0); n = len(b); c = b.copy(); e = b.j('Head') + [0, .075, .10]; w = wob(n, 30, 6, 1.0) * .007; ph1 = e + [0, -.045, .285] + w
    for s, k in (('L', 1), ('R', -1)): c.reach(side(s), ph1 + [k * .078, -.045, -.035], [k * .75, -1, -.1]); c.hand(s, [-k * .62, .48, .62], [-k * .55, .25, -.62]); c.grip(s, .45, .5)
    O['film'] = c.jaw(0); O['photo'] = hold.jaw(0); b = L('idle_neutral_02').cut(1.0, 9.0, .8); n = len(b); c = b.copy(); w = wob(n, 30, 7, 1.0) * .010; c.reach(side('R'), b.j('Head') + [-.10, .27, .34] + w, [-1, -.35, .1]); c.hand('R', [.10, .93, .22], [.2, -.2, 1]); c.grip('R', .55, .6); c.turn('Head', eu('x', -10)); O['film2'] = c.jaw(0)
    # Pointing up the road, arm out to the left or right of straight ahead
    b = L('gestic_listen_neutral_01').cut(1.5, 5.5, .6); n = len(b); t = np.arange(n) / n; c = b.copy(); w = wob(n, 30, 8, 1.5) * .02; c.reach(side('R'), b.j('R UpperArm') + [-.34, .06, .46] + w, [-.3, -1, -.1]); c.hand('R', [-.58, .10, .80], [0, -1, .1]); O['point'] = yell(c, 18, 5)
    # Swinging a flag on a pole with both hands, figure of eight
    b = idle.cut(0, 2.9, 0); n = len(b); t = np.arange(n) / n * 2 * np.pi; c = b.copy(); sway = np.stack([.34 * np.sin(t), .10 * np.sin(2 * t) + .02, .06 * np.cos(t)], 1); hip = np.zeros((n, 3)); hip[:, 0] = .035 * np.sin(t); c.shift(hip); feet(c, b); c.turn('Spine1', eu('yz', np.stack([12 * np.sin(t), -7 * np.sin(t)], 1))); g = b.j('Spine2').mean(0) + [0, .30, .33] + sway; lean = np.stack([.62 * np.sin(t + .35), np.full(n, 1.0), .30 + .12 * np.cos(2 * t)], 1); lean = unit(lean)
    c.reach(side('R'), g + lean * .10, [-1, -.8, 0]); c.reach(side('L'), g - lean * .13, [1, -.8, 0])
    for s, k in (('R', -1), ('L', 1)): fw = np.cross(lean, [0, 0, 1.]) * (1 if s == 'R' else -1); c.hand(s, unit(fw * .55 + [0, 0, .8]), unit(np.cross(lean, unit(fw * .55 + [0, 0, .8])) * (1 if s == 'R' else -1) * 0 + -fw * .8 + [0, 0, .55])); c.grip(s, 1.0, 1.0)
    O['flag'] = yell(c, 19, 8)
    # One arm up: a flare or a torch swung slowly; a cowbell shaken; an air horn held up
    b = L('idle_neutral_02').cut(1, 4.4, .6); n = len(b); t = np.arange(n) / n * 2 * np.pi; c = b.copy(); a = 32 * np.sin(2 * t) / 57.3; r = .47 if M else .43; tgt = b.j('R UpperArm') + np.stack([-.06 + r * np.sin(a) * .9, r * np.cos(a) * .92, np.full(n, .14)], 1); c.reach(side('R'), tgt, [-.7, -.1, -.6]); f = unit(np.stack([np.sin(a) * .9, np.cos(a), np.full(n, .15)], 1)); c.hand('R', unit(np.cross(f, [0, 0, 1.]) * -.4 + [0, .1, 1]), [1, 0, .2]); c.grip('R', 1, 1); c.turn('Spine1', eu('z', -6 * np.sin(2 * t))); O['swing'] = yell(c, 20, 6)
    b = idle.cut(0, 2.0, 0); n = len(b); t = np.arange(n) / n * 2 * np.pi; c = b.copy(); k = np.sin(8 * t); tgt = b.j('R UpperArm') + np.stack([-.10 + .05 * k, .10 + .03 * np.sin(2 * t) + .02 * np.abs(k), .34 + .02 * np.sin(2 * t)], 1); c.reach(side('R'), tgt, [-.8, -1, -.2]); c.hand('R', np.stack([.5 + .45 * k, np.full(n, .25), np.full(n, .7)], 1), [.6, -.3, -.4]); c.grip('R', 1, 1); O['bell'] = yell(c, 21, 7)
    b = idle.cut(0, 4.0, 0); n = len(b); c = b.copy(); w = wob(n, 30, 9, 1.4) * .012; c.reach(side('R'), b.j('R UpperArm') + [-.05, .44, .16] + w, [-1, -.2, -.3]); c.hand('R', [.75, .1, .55], [.5, .1, -.8]); c.grip('R', .9, .3); c.turn('Head', eu('z', 7)); O['horn'] = c.jaw(3)
    O['drink'] = L('drink_drinking').cut(1.0, 11.0, .8).jaw(0)
    for k in ('drink',): O[k].grip('R', .72, .8)
    wk = L('walk_neutral_01'); O['walk'] = cycle(wk).jaw(0)
    # Startled, backwards: short quick steps, the body thrown back, arms up in front
    v = O['walk']; n = len(v); c = Move(sex, v.q[::-1].copy(), v.p[::-1].copy(), v.fps); c.turn('Spine', eu('x', -9)); a = np.sin(np.arange(n) / n * 2 * np.pi) * .03
    for s, k in (('L', 1), ('R', -1)): c.reach(side(s), c.j('Spine2') + np.stack([np.full(n, k * .22), .10 + k * a, np.full(n, .33)], 1), [k * 1, -.7, 0]); c.hand(s, [-k * .15, .95, .15], [-k * .1, 0, 1]); c.grip(s, .15, .1)
    O['back'] = c.jaw(7)
    b = L('idle_neutral_03').cut(1.2, 8.2, 1.0); n = len(b); c = b.copy(); w = wob(n, 30, 10, .8) * .005; c.reach(side('R'), b.j('Head') + [-.115, .005, .125] + w, [-.8, -1, 0]); c.hand('R', [.45, .80, -.05], [.5, -.1, -.8]); c.grip('R', .7, .6); O['radio'] = c.jaw(np.maximum(0, wob(n, 30, 31, 8)[:, 0]) * 4)
    b = O['wait'].copy(); b.grip('R', 1, 1); O['hold'] = b; O['umbrella'] = L('umbrella_idle_01').cut(1.5, 12.5, 1.0).jaw(0); O['umbrella'].grip('L', 1, 1); O['sit'] = L('sit_chair_idle_neutral_01').cut(1.5, 11.5, 1.0).jaw(0)
    return O


def cycle(m):
    """The recorded double step, on the spot: its last picture is the first one again."""
    v = m.j('Pelvis').copy(); n = len(m); d = v[-1] - v[0]; m.p[:, :, [0, 2]] -= (d * (np.arange(n) / (n - 1))[:, None])[:, None][:, :, [0, 2]]; o = Move(m.sex, m.q[:-1], m.p[:-1], m.fps); o.stride = float(np.hypot(d[0], d[2])); return o


FPS = {'clap': 30, 'clap2': 30, 'bell': 30, 'jump': 24, 'back': 24, 'walk': 24, 'cheer': 20, 'cheer2': 20, 'wave2': 20, 'fists': 24, 'wave': 24, 'flag': 20, 'swing': 20, 'laugh': 20}


def bake():
    """The table of movements, and turn and shift of every bone in every picture: (men and women, rows, bones, 7), translation such that x' = turn(x) + shift."""
    out, table = {}, {}
    for sex in 'mf':
        rows = []; at = 0
        for name, m in everything(sex).items():
            r = m.rate(FPS.get(name, 12)); q = r.q.copy()
            for i in range(1, len(q)): q[i] = np.where((q[i] * q[i - 1]).sum(-1, keepdims=True) < 0, -q[i], q[i])
            q = np.concatenate([q, np.where((q[:1] * q[-1]).sum(-1, keepdims=True) < 0, -q[:1], q[:1])]); r.p = np.concatenate([r.p, r.p[:1]])   # the first picture once more: from the last to the first runs like any other step
            t = r.p - Ro.from_quat(q.reshape(-1, 4)).apply(np.broadcast_to(JOINT[sex], r.p.shape).reshape(-1, 3)).reshape(r.p.shape); table.setdefault(name, {})[sex] = [at, len(q) - 1, r.fps]; rows.append(np.concatenate([q, t], 2)); at += len(q)
            if name == 'walk': table[name]['stride_' + sex] = round(m.stride, 3)
        out[sex] = np.concatenate(rows)
    return table, out
