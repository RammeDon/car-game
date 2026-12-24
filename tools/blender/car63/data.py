"""Number 63: measurements for the game, in its axes (X left, Y up, Z forward)."""
from shape import *
DX, DZ = .010, -.034   # where the crew sits, measured from number 17: further forward and lower, there is an engine behind
ATLAS = {'L': (20, 8, 1000, 380), 'R': (2480, 1004, 1000, 380), 'tagL': (3590, 1480, 440, 90), 'tagR': (3590, 1580, 440, 90), 'page': (3590, 1680, 250, 170)}
DIALS = {'oil': (3650, 860, 80), 'water': (3830, 860, 80), 'fuel': (4005, 860, 80)}
def extra(): return {'rim_graph': {'color': [.070, .073, .080], 'roughness': .36, 'metalness': .55}, 'shell': {'color': [.62, .62, .60], 'roughness': .50, 'metalness': 0.0}, 'suit': {'color': [.20, .018, .012], 'roughness': .94, 'metalness': 0}, 'seat_grey': {'color': [.085, .088, .096], 'roughness': .95, 'metalness': 0}}
def game(p): return [round(float(p[1]), 3), round(float(p[2]), 3), round(float(p[0]), 3)]
def both(*p): return [[s * x, y, z] for x, y, z in p for s in (1, -1)]
POD = [(.115, 1.862, .0755), (.300, 1.838, .0755)]      # across, along, height over the bonnet of the four auxiliary lamps
def pod_at(k): y, x, h = POD[k]; return np.array([x + .010, y, float(top(x - .05, y)) + h])
def data():
    from body import EX, eye_front
    lamp = game(eye_front()); pods = [game(pod_at(k)) for k in (0, 1)]; pods = [[-a, b, c] for a, b, c in pods] + pods
    return {'id': 'car63', 'wheelbase': 2 * WB, 'trackF': TF, 'trackR': TR, 'tyreRadius': RW, 'tyreWidth': TW, 'length': 4.36, 'width': 1.83, 'height': 1.33,
        'steering': {'at': [.37, round(.880 + DZ, 3), round(.330 + DX, 3)], 'tilt': .38}, 'shoulder': [.195, round(.945 + DZ, 3), round(-.285 + DX, 3)], 'eye': [.37, round(1.150 + DZ, 3), round(-.255 + DX, 3)], 'bonnetCam': [0, 1.035, 1.16],
        'tailpipes': EX.tailpipes(), 'headlamps': [lamp, [-lamp[0], lamp[1], lamp[2]]], 'pods': pods, 'arches': {'front': WB, 'rear': -WB}, 'wipers': [[.10, .945, .500], [-.50, .945, .500]], 'glass': {'wind': {'bottom': .925, 'top': 1.262}},
        'touch': both((.45, .212, 2.125), (.82, .214, 1.900), (.875, .206, .620), (.875, .206, -.590), (.60, .312, -2.120), (.86, .316, -1.900), (.915, .550, .740), (.915, .550, -.690), (.915, .460, 1.640), (.915, .600, -1.640), (.78, .430, 2.010), (.78, .560, -2.060), (.700, .660, 1.960), (.720, .860, -2.030), (.480, 1.280, .240), (.540, 1.300, -.250), (.420, 1.230, -.840)) + [[0, .190, 1.000], [0, .210, 0], [0, .205, -1.250]],
        'lower': both((.76, .215, 1.850), (.72, .220, -1.700), (.80, .420, 2.060), (.82, .440, -2.100), (.90, .740, 1.500), (.90, .850, -1.550), (.72, .660, 1.990), (.72, .850, -2.050)), 'cabin': both((.73, .860, .900), (.70, .930, -1.100), (.52, 1.290, .240), (.48, 1.270, -.700), (.40, 1.000, -1.500)), 'materials': extra()}
