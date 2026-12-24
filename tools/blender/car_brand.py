"""The marks of the maker Skarv on number 17, the Kuling: badge on nose and tail, name plate, the thin line of light in the grille, the bird on wheel
caps and steering wheel. Nothing here changes the shape of the car. The drawings come from car41/kit.py."""
import importlib.util, os
import numpy as np
# By its file, not by its name: every maker has a kit.py of its own, and the cars of the others load this module too, for the seats of number 17
_spec = importlib.util.spec_from_file_location('skarv_kit', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'car41', 'kit.py')); kit = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(kit)
badge, bird, word, flip_a, fix = kit.badge, kit.bird, kit.word, kit.flip_a, kit.fix
from carlib import *
from car_shape import *
from scipy.interpolate import LinearNDInterpolator

def cap(): b = bird(.0420, .0730, .0752, .0003, .012); return fix(Soup(b.P[..., [0, 2, 1]] * [-1, 1, 1], b.N[..., [0, 2, 1]] * [-1, 1, 1], b.U))     # wheel cap, facing +y
def hub(): b = bird(.0480, 0, .0015, 0, .012); return fix(Soup(np.stack([.0395 - b.P[..., 2], -b.P[..., 0], b.P[..., 1]], -1), np.stack([-b.N[..., 2], -b.N[..., 0], b.N[..., 1]], -1), b.U))     # steering wheel, facing the driver
def skin():
    """x of nose and tail over (y, z), from the plain body sheet."""
    B = sheet(body_ctrl(), 8, 6, flare).P.reshape(-1, 3); B = np.unique(np.round(np.concatenate([B, B * [1, -1, 1]]), 6), axis=0); f, r = B[(B[:, 0] > 1.80) & (B[:, 2] < .735) & (B[:, 2] > .40)], B[(B[:, 0] < -1.90) & (B[:, 2] < .955) & (B[:, 2] > .50)]; return LinearNDInterpolator(f[:, 1:], f[:, 0]), LinearNDInterpolator(r[:, 1:], r[:, 0])

def marks(paint):
    """paint: uv of a patch in the blue of the car."""
    front, rear = skin(); nose = lambda q: np.stack([front(q[:, 0], q[:, 1]) + q[:, 2], q[:, 0], q[:, 1]], 1); tail = lambda q: np.stack([rear(q[:, 0], q[:, 1]) - q[:, 2], q[:, 0], q[:, 1]], 1)
    # A glass rod between two rails across the grille, a little in front of the mesh, and the badge before it on the driver's side
    rod = kit.slats(nose, 0, .392, [.6450], .0085, .0068, 0, -.0060, .030); rail = cat(*[kit.slats(nose, 0, .392, [.6450 + s * .0060], .0280, .0030, 0, -.0085, .05) for s in (1, -1)], *[kit.boxb(nose, a, .6450, -.030, .004, .100, .012) for a in (.130, .260)]); add('line_light', rod.both(), 'emit_head'); add('line_rail', rail.both(), 'black_gloss')
    e, m = badge(.074); go = lambda q: q.move(.205, .6450, .0030); add('badge_nose', kit.bend(go(e), nose), 'paint', paint); add('badge_nose_m', cat(kit.bend(go(m), nose), kit.boxb(nose, .205, .6450, -.014, .020, .026, .030)), 'chrome')
    e, m = badge(.070); go = lambda q: flip_a(q).move(.410, .8650, .0040); add('badge_tail', kit.bend(go(e), tail), 'paint', paint); add('badge_tail_m', kit.bend(go(m), tail), 'chrome'); add('name_tail', kit.bend(flip_a(word('KULING', .034, -.004, .0034, .011, bevel=.0004)).move(-.350, .8650, 0), tail), 'chrome')
