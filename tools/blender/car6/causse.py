"""The marks of the maker Causse on number 6, the Marcassin: the boar as a badge in the grille and on the tailgate, the name of the car in raised
letters, the boar on the wheel caps and on the steering wheel. Nothing here changes the shape of the car. The drawings come from ../causse/kit.py;
number 17 brings a kit of the same name for its own maker, so this one is loaded beside it."""
import importlib.util, os, sys
import numpy as np
from carlib import Soup, box, cat, fix, lathe, tube
HERE = os.path.dirname(os.path.abspath(__file__)); KIT = os.path.join(HERE, '..', 'causse'); sys.path.append(KIT)
def load(name, file): s = importlib.util.spec_from_file_location(name, os.path.join(KIT, file)); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
other = sys.modules.get('kit'); sys.modules['kit'] = kit = load('causse_kit', 'kit.py'); bolton = load('causse_bolton', 'bolton.py')
if other is None: del sys.modules['kit']
else: sys.modules['kit'] = other

def cap(): return bolton.centre(.0690, .0250, .040)       # black disc and metal boar for the middle of the wheel, facing +y
def hub(): b = kit.relief(kit.emblem(.046, .012), .0018, .0003); return fix(Soup(np.stack([.0395 - b.P[..., 2], -b.P[..., 0], b.P[..., 1]], -1), np.stack([-b.N[..., 2], -b.N[..., 0], b.N[..., 1]], -1), b.U))     # steering wheel, facing the driver
def marks(add, C):
    """C: finder of points on the skin of the car."""
    p, n = C.front(0, .632); m1, e1 = bolton.place_badge((np.array(p), np.array(n)), .084, lift=.0045); m2, e2 = bolton.place_badge(C.back(0, ROW), .074, lift=.0010)
    word = lambda y, t: bolton.place_text(C.back, y, ROW, t, .024, track=.03); add('emblem_metal', cat(m1, m2, word(.250, 'CAUSSE'), word(-.262, 'MARCASSIN')), 'chrome'); add('emblem_enamel', cat(e1, e2, bolton.sit(box(0, 0, -.010, .036, .050, .028, .003), (np.array(p), np.array(n)))), 'black_gloss')
ROW = .992      # height of the name on the tailgate, over the lettering of the series
