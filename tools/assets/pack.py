"""Turns the source and baked images into game textures under public/assets."""
import os, json, glob, shutil, sys
import numpy as np
from PIL import Image, ImageFilter
S, B, O = '.cache/src/', '.cache/build/', 'public/assets/'
for d in ('trees', 'props', 'ground', 'sky'): os.makedirs(O + d, exist_ok=True)
def bleed(im, it=6):
    """Push colour into transparent areas so mip levels do not get dark or bright fringes."""
    a = np.asarray(im.convert('RGBA')).astype('f'); al = a[..., 3:] / 255; acc = a[..., :3] * al; w = al.copy(); out = np.where(al > .5, a[..., :3], 0); have = al > .5; r = 1
    for k in range(it):
        s = 2 ** (k + 1); q = Image.fromarray(np.uint8(np.clip(acc / np.maximum(w, 1e-4), 0, 255))); h, W = a.shape[:2]
        c = np.stack([np.asarray(Image.fromarray(acc[..., i]).resize((max(1, W // s), max(1, h // s)), Image.BOX).resize((W, h), Image.BILINEAR)) for i in range(3)], -1); cw = np.asarray(Image.fromarray(w[..., 0]).resize((max(1, W // s), max(1, h // s)), Image.BOX).resize((W, h), Image.BILINEAR))[..., None]
        fill = ~have & (cw > 1e-3); out = np.where(fill, c / np.maximum(cw, 1e-3), out); have |= fill
    mean = acc.sum((0, 1)) / max(w.sum(), 1); out = np.where(have, out, mean); return Image.fromarray(np.uint8(np.clip(np.concatenate([out, a[..., 3:]], -1), 0, 255)), 'RGBA')
def save(im, p, q=90): im.save(O + p, quality=q, method=4) if p.endswith('webp') else im.save(O + p, quality=q); print(p, im.size, os.path.getsize(O + p) // 1024, 'KB')
what = sys.argv[1:] or ['trees', 'props', 'ground']
if 'trees' in what:
    T = S + 'model/{}/textures/{}_1k.png'
    for k in ('tall', 'larch'): shutil.copy(B + f'trees/{k}.glb', O + f'trees/{k}.glb')
    save(bleed(Image.open(B + 'alps/larch_twig.png'), 7), 'trees/larch_twig.webp', 92)
    for k, src, bark, twig in (('fir', 'fir_tree_01', 'fir_tree_01_bark', 'fir_tree_01_twig'), ('spruce', 'fir_sapling_medium', 'fir_sapling_medium_branches', 'fir_sapling_medium_twigs')):
        shutil.copy(B + f'trees/{k}.glb', O + f'trees/{k}.glb')
        if k == 'fir': save(Image.open(T.format(src, bark + '_diff')).convert('RGB'), 'trees/bark.jpg'); save(Image.open(T.format(src, bark + '_nor_gl')).convert('RGB'), 'trees/bark_n.jpg')
        F = S + 'fine/{}_2k.png'; c = Image.open(F.format(twig + '_diff')).convert('RGB'); a = Image.open(F.format(twig + '_alpha')).convert('L'); c.putalpha(a); save(bleed(c, 7), f'trees/{k}_twig.webp', 92)
    meta = {}; rows = [(s, l) for s in ('fir', 'spruce', 'pine', 'tall', 'larch') for l in 'abc']; A = Image.new('RGBA', (2048, 512 * len(rows))); N = Image.new('RGBA', (2048, 512 * len(rows)))
    for r, (s, l) in enumerate(rows):
        m = json.load(open(B + f'trees/{s}_imp.json'))[l]; meta[f'{s}_{l}'] = dict(row=r, **m)
        for v in range(8):
            for D, md in ((A, 'albedo'), (N, 'normal')): D.paste(bleed(Image.open(B + f'trees/imp/{s}_{l}_{v}_{md}.png')), (v * 256, r * 512))
    save(A, 'trees/imp.webp', 90); save(N.convert('RGB'), 'trees/imp_n.webp', 90); json.dump(meta, open(O + 'trees/imp.json', 'w'))
if 'props' in what:
    shutil.copy(B + 'props/props.glb', O + 'props/props.glb')
    for k, src in (('rock1', 'rock_moss_set_01'), ('rock2', 'rock_moss_set_02'), ('boulder', 'boulder_01'), ('stump1', 'tree_stump_01'), ('stump2', 'tree_stump_02'), ('log1', 'dead_tree_trunk'), ('log2', 'dead_tree_trunk_02'), ('branch', 'dry_branches_medium_01'), ('fern', 'fern_02'), ('shrub', 'shrub_02')):
        t = S + f'model/{src}/textures/{src}_'; z = 512 if k in ('branch', 'stump1', 'stump2', 'log1') else 1024
        for sfx, o in (('diff', ''), ('nor_gl', '_n')): save(Image.open(t + sfx + '_1k.jpg').convert('RGB').resize((z, z), Image.LANCZOS), f'props/{k}{o}.jpg')
    A = Image.new('RGBA', (2048, 1024)); N = Image.new('RGBA', (2048, 1024))
    for i in range(8):
        for D, md in ((A, 'albedo'), (N, 'normal')): D.paste(bleed(Image.open(B + f'props/card_{i}_{md}.png')), (i % 4 * 512, i // 4 * 512))
    save(A, 'props/cards.webp'); save(N.convert('RGB'), 'props/cards_n.webp')
if 'ground' in what:
    for k, src in (('packed', 'grass_path_3'), ('loose', 'forest_ground_04'), ('stones', 'brown_mud_rocks_01'), ('mud', 'brown_mud_03'), ('grass', 'forrest_ground_01'), ('forest', 'forest_leaves_02')):
        t = S + f'tex/{src}/'; f = lambda n: next(iter(glob.glob(t + n + '.*'))); d = Image.open(f('Diffuse')).convert('RGB'); n = Image.open(f('nor_gl')).convert('RGB'); arm = Image.open(f('arm')).convert('RGB'); h = Image.open(f('Displacement'))
        h = np.asarray(h).astype('f'); h = h[..., 0] if h.ndim == 3 else h; lo, hi = np.percentile(h, [.5, 99.5]); h = Image.fromarray(np.uint8(np.clip((h - lo) / (hi - lo + 1e-6), 0, 1) * 255)).resize(d.size)
        # Opaque images only: browsers premultiply alpha when pixels are read back
        save(d, f'ground/{k}.webp', 90); nx, ny, _ = n.split(); ao, ro, _ = arm.split(); save(Image.merge('RGB', (nx, ny, ro)), f'ground/{k}_n.webp', 92); save(Image.merge('RGB', (h, ao, h)), f'ground/{k}_h.webp', 85)
