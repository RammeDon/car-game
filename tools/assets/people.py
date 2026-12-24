"""
The spectators: people from Microsoft Rocketbox (MIT, Copyright (c) 2020 Microsoft), dressed for the forest and for the mountain, and everything they do.

    python tools/assets/people.py fetch [clone]   the avatars and movements into .cache/crowd (from a clone without contents, or from GitHub)
    python tools/assets/people.py read            FBX to arrays, with Blender as a module (pip install bpy)
    python tools/assets/people.py build           writes public/assets/crowd: people.bin, moves.bin, people.webp, relief.webp

people/load.py reads the files, mesh.py thins them out, clothes.py makes jackets, hats and bags to measure, atlas.py the picture, moves.py the movements, props.py what is held.
"""
import glob, json, os, struct, subprocess, sys, zlib
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + '/people')
import numpy as np

SRC, OUT = '.cache/crowd/', 'public/assets/crowd/'
REPO = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
CLIPS = ['cheer_01', 'cheer_04', 'cheer_05', 'claphands_01', 'claphands_02', 'wave_01', 'wave_02', 'take_picture', 'cell_phone_textmessage', 'drink_drinking', 'idle_neutral_01', 'idle_neutral_02', 'idle_neutral_03', 'idle_neutral_05', 'idle_waiting_01', 'idle_look_around_01', 'idle_look_around_02', 'idle_look_around_03', 'gestic_talk_excited_01', 'gestic_talk_relaxed_01', 'gestic_listen_neutral_01', 'gestic_laugh_loud', 'umbrella_idle_01', 'sit_chair_idle_neutral_01', 'walk_neutral_01']


def fetch(clone=None):
    from atlas import NAMES
    def get(path, to):
        if os.path.exists(to) and os.path.getsize(to): return
        os.makedirs(os.path.dirname(to), exist_ok=True)
        with open(to, 'wb') as f: subprocess.run(['git', '-C', clone, 'show', 'HEAD:' + path] if clone else ['curl', '-sSfL', '-A', 'asset-fetch/1.0', REPO + path.replace(' ', '%20')], stdout=f, check=True)
    for code, name in NAMES.items():
        d = f"Assets/Avatars/{'Adults' if 'Adult' in name else 'Professions'}/{name}/"; get(f'{d}Export/{name}.fbx', f'{SRC}src/{name}/{name}.fbx')
        for part in ('body', 'head', 'opacity', 'hat'):
            for kind in ('color', 'normal', 'specular'):
                f = f"{code}_{part}_{kind}{'_blue' if (part, kind) == ('body', 'color') and code in ('m154', 'f154') else ''}.tga"
                try: get(f'{d}Textures/{f}', f'{SRC}src/{name}/{f}')
                except subprocess.CalledProcessError: os.path.exists(f'{SRC}src/{name}/{f}') and os.remove(f'{SRC}src/{name}/{f}')   # not everybody has every part
    for c in CLIPS:
        for s in 'mf': get(f"Assets/Animations/all_animations_max_motextr_{'xy' if c.startswith('walk') else 'static'}/{s}_{c}.max.fbx", f'{SRC}anim/{s}_{c}.fbx')


def read():
    for what, files in (('avatars', f'{SRC}src/*/*.fbx'), ('clips', f'{SRC}anim/*.fbx')): subprocess.run([sys.executable, HERE + '/people/load.py', what, *sorted(glob.glob(files))], check=True)


def octa(n):
    n = np.where(np.abs(n).sum(1, keepdims=True) < 1e-6, [[0, 1, 0]], n); n = n / np.abs(n).sum(1, keepdims=True); p = n[:, :2]; s = np.where(p >= 0, 1, -1); return np.where(n[:, 2:] < 0, (1 - np.abs(p[:, ::-1])) * s, p)


def shade(p, rays=26, reach=.35):
    """How open every corner of a mesh is: folds, armpits and the inside of a hood are darker."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    t = BVHTree.FromPolygons([Vector(q) for q in p.v], p.tri.tolist()); k = np.arange(rays) + .5; ph = k * np.pi * (3 - 5 ** .5); z = np.sqrt(1 - k / rays * .97); d = np.stack([np.cos(ph) * np.sqrt(1 - z * z), np.sin(ph) * np.sqrt(1 - z * z), z], 1); n = np.zeros_like(p.v)
    for c in range(3): np.add.at(n, p.tri[:, c], p.n[:, c])
    n /= np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True)); out = np.ones(len(p.v))
    for i, (v, m) in enumerate(zip(p.v, n)):
        a = np.cross(m, [0, 1, 0] if abs(m[1]) < .9 else [1, 0, 0]); a /= np.linalg.norm(a) + 1e-9; w = d @ np.stack([a, np.cross(m, a), m]); s = 0.; o = Vector(v + m * .006)
        for q in w: h = t.ray_cast(o, Vector(q), reach); s += 1 if h[0] is None else (h[3] / reach) ** .6
        out[i] = s / rays
    return out


def corners(p, ao, bones=3):
    """Vertices as the graphics card wants them: split where the picture has a seam."""
    from mesh import limit
    uv = np.round(np.clip(p.uv.reshape(-1, 2), 0, 1) * 65535).astype(np.int64); v = p.tri.reshape(-1); slot = np.repeat(p.slot, 3); n = p.n.reshape(-1, 3); key = np.stack([v, uv[:, 0], uv[:, 1], slot], 1); u, i = np.unique(key, axis=0, return_inverse=True); i = i.reshape(-1); N = np.zeros((len(u), 3)); np.add.at(N, i, n); N /= np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True)); k = u[:, 0]; b, x = limit(p.w[k], bones); x = np.round(x * 255).astype(int); far = getattr(p, 'far', None)
    if far is not None: x[:, 1] = np.round(far[k] * 255)
    tri = i.reshape(-1, 3); good = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])
    return dict(pos=np.round(p.v[k] * 15000).astype('<i2'), nor=np.round(octa(N) * 127).astype('i1'), uv=u[:, 1:3].astype('<u2'), bone=b[:, :3].astype('u1'), wei=x[:, :2].astype('u1'), slot=u[:, 3].astype('u1'), ao=np.round(ao[k] * 255).astype('u1'), tri=tri[good].astype('<u2'))


def packed(head, arrays, name):
    """Header and arrays, squeezed. The browser unpacks them with DecompressionStream."""
    at = 0; head['arrays'] = {}
    for k, a in arrays.items(): head['arrays'][k] = [a.dtype.str.lstrip('<|'), at, int(a.size)]; at += (a.nbytes + 3) // 4 * 4
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); raw = struct.pack('<I', len(j)) + j + b''.join(a.tobytes() + b'\0' * (-a.nbytes % 4) for a in arrays.values()); z = zlib.compress(raw, 9); open(OUT + name, 'wb').write(z); print(name, len(raw), '->', len(z))


def build():
    import atlas, models, moves, props
    os.makedirs(OUT, exist_ok=True); col, rel = atlas.build(lambda *a: None); a = np.array(col); a[..., 3] = np.round(38 + a[..., 3] / 255 * 217); from PIL import Image
    Image.fromarray(a, 'RGBA').save(OUT + 'people.webp', quality=92, alpha_quality=90, method=6, exact=True); rel.save(OUT + 'relief.webp', quality=88, method=6)
    parts, cast, things = [], [], []; add = lambda p, k: (parts.append(corners(p, shade(p) if k else np.ones(len(p.v)), 3)), len(parts) - 1)[1]
    for name, (land, how) in models.CAST.items(): lv = models.person_model(**how); cast.append(dict(name=name, sex=0 if how['head'][0] == 'm' else 1, land=land, crew=name in models.CREW, face=how['head'], levels=[add(p, True) for p in lv]))
    both = [props.build(s) for s in 'mf']
    for name in both[0]: things.append(dict(name=name, levels=[add(b[name], False) for b in both]))
    keys = ('pos', 'nor', 'uv', 'bone', 'wei', 'slot', 'ao', 'tri'); nv = [len(p['pos']) for p in parts]; nt = [len(p['tri']) for p in parts]; table, frames = moves.bake(); most = [max(nt[c['levels'][k]] for c in cast) for k in range(3)]; most[2] = max(most[2], max(nt[k] for t in things for k in t['levels']))
    packed(dict(people=cast, things=things, vertices=nv, triangles=nt, most=most, bones=len(moves.BONES)), {k: np.concatenate([p[k] for p in parts]) for k in keys}, 'people.bin'); print('triangles', most, 'vertices', sum(nv), 'models', len(cast), 'things', len(things))
    out = {}; joints = {s: moves.JOINT[k] for s, k in ((0, 'm'), (1, 'f'))}
    for s, k in ((0, 'm'), (1, 'f')):   # along time, the change from picture to picture: much smaller
        f = frames[k]; q = np.round(np.concatenate([f[..., :4] * 32000, f[..., 4:] * 8000], 2)).astype(np.int32); q = np.concatenate([q[:1], np.diff(q, axis=0)]).transpose(1, 2, 0).reshape(-1); q = ((q + 32768) & 65535).astype(np.uint16) - 32768 & 65535; out['lo' + k] = (q & 255).astype('u1'); out['hi' + k] = (q >> 8).astype('u1')
    lead = {n: moves.B[n] for n in ('Pelvis', 'Spine2', 'Neck', 'Head', 'R Hand', 'L Hand')}
    packed(dict(moves=table, rows=[len(frames['m']), len(frames['f'])], joints={n: [[round(float(x), 4) for x in joints[s][i]] for s in (0, 1)] for n, i in lead.items()}, bone=lead), out, 'moves.bin')
    for f in sorted(os.listdir(OUT)):
        if os.path.isfile(OUT + f): print(f, os.path.getsize(OUT + f))


if __name__ == '__main__': {'fetch': fetch, 'read': read, 'build': build}[sys.argv[1]](*sys.argv[2:])
