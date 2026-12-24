"""Cuts the pictures of distant trees to shape: for every kind and each of its eight sides the narrowest outline of three trapezoids that holds the tree. Trees
fill a fifth of their rectangles, and the empty corners would be worked on for thousands of them behind each other. Writes "hull" into public/assets/trees/imp.json:
per side the heights of the two inner edges (0-1), then how far the outline reaches to the left and to the right at the foot, at both inner edges and at the top, as
shares of the picture's width.

    python tools/assets/hulls.py [grove]        after every change to imp.webp, or to imp_<grove>.webp
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.optimize import linprog

D = Path(__file__).resolve().parents[2] / 'public/assets/trees'
NAME = 'imp' + (f'_{sys.argv[1]}' if len(sys.argv) > 1 else ''); meta = json.loads((D / f'{NAME}.json').read_text()); a = np.asarray(Image.open(D / f'{NAME}.webp').convert('RGBA'))[:, :, 3]; H = a.shape[0] // 15; W = a.shape[1] // 8; N = 96; total = []
y = (np.arange(N) + 0.5) / N; CUTS = [(p, q) for p in np.arange(0.08, 0.7, 0.08) for q in np.arange(0.2, 0.97, 0.08) if q - p > 0.1]
def basis(p, q):
    B = np.zeros((N, 4)); t = y / p; k = y <= p; B[k, 0] = 1 - t[k]; B[k, 1] = t[k]; t = (y - p) / (q - p); k = (y > p) & (y <= q); B[k, 1] = 1 - t[k]; B[k, 2] = t[k]; t = (y - q) / (1 - q); k = y > q; B[k, 2] = 1 - t[k]; B[k, 3] = t[k]; return B
BASIS = [basis(p, q) for p, q in CUTS]
def reach(seen, side):  # how far the tree reaches to one side at each height, with four pixels to spare for the smaller versions of the picture
    x = ((np.arange(W) + 0.5) / W - 0.5) * side; r = np.where(seen.any(1), np.where(seen, x, -9).max(1) + 5 / W, 0.); r = np.array([r[max(0, i - 5):i + 6].max() for i in range(H)]); return np.clip([r[int(i * H / N):int((i + 1) * H / N) + 1].max() for i in range(N)], 0, 0.5)
for kind, m in meta.items():
    if 'hull' in m and NAME != 'imp': continue   # the same picture as in the first forest
    m['hull'] = []
    for v in range(8):
        cell = a[m['row'] * H:(m['row'] + 1) * H, v * W:(v + 1) * W][::-1]; seen = cell > 58; need = [reach(seen, -1), reach(seen, 1)]; best = (9., None)
        for (p, q), B in zip(CUTS, BASIS):
            c = [p / 2, q / 2, (1 - p) / 2, (1 - q) / 2]; out = [linprog(c, A_ub=-B, b_ub=-n, bounds=[(0, 0.5)] * 4, method='highs') for n in need]
            if all(o.success for o in out) and sum(o.fun for o in out) < best[0]: best = (sum(o.fun for o in out), [round(float(k), 3) for k in (p, q, *out[0].x, *out[1].x)])
        m['hull'].append(best[1] or [0.33, 0.66] + [0.5] * 8); total.append(min(1., best[0]))
    print(kind, np.round(total[-8:], 2), m['hull'][0], flush=True)
(D / f'{NAME}.json').write_text(json.dumps(meta)); print(f'{np.mean(total):.2f} of the area')
