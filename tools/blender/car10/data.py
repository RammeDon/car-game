"""Number 10: measurements for the game, in its axes (X left, Y up, Z forward)."""
from shape import *
DX, DZ = -.055, -.022   # where the crew sits, measured from number 17
ATLAS = {'L': (20, 8, 1040, 380), 'R': (2440, 1004, 1040, 380), 'tagL': (3590, 1480, 440, 90), 'tagR': (3590, 1580, 440, 90), 'page': (3590, 1680, 250, 170)}      # free places in the livery for helmets, badges and pace notes
DIALS = {'tach': (3700, 640, 130), 'boost': (3970, 640, 110), 'oil': (3650, 860, 80), 'water': (3830, 860, 80), 'fuel': (4005, 860, 80), 'temp': (3650, 1040, 80)}   # middle and radius of the drawn dials
def extra(): return {'rim_white': {'color': [.70, .70, .68], 'roughness': .34, 'metalness': 0.0}, 'shell': {'color': [.26, .265, .275], 'roughness': .55, 'metalness': 0.0}, 'suit': {'color': [.16, .165, .175], 'roughness': .94, 'metalness': 0}, 'seat_red': {'color': [.115, .012, .010], 'roughness': .95, 'metalness': 0}}
def game(p): return [round(float(p[1]), 3), round(float(p[2]), 3), round(float(p[0]), 3)]
def both(*p): return [[s * x, y, z] for x, y, z in p for s in (1, -1)]
POD_Y, POD_Z, POD_R = (.128, .384, .640), .474, .0745
def pod_at(y): """Middle of the glass of an auxiliary lamp."""; from body import on_bump; from foldkit import np; return on_bump(np.array([[y * 1.012, POD_Z, .066]]))[0]
def data():
    from body import EX, eye_front
    lamp = game(eye_front()); pods = [game(pod_at(y)) for y in POD_Y]; pods = [[-a, b, c] for a, b, c in pods] + pods
    return {'id': 'car10', 'wheelbase': 2 * WB, 'trackF': TF, 'trackR': TR, 'tyreRadius': RW, 'tyreWidth': TW, 'length': 4.24, 'width': 1.86, 'height': 1.35,
        'steering': {'at': [.37, round(.880 + DZ, 3), round(.330 + DX, 3)], 'tilt': .38}, 'shoulder': [.195, round(.945 + DZ, 3), round(-.285 + DX, 3)], 'eye': [.37, round(1.150 + DZ, 3), round(-.255 + DX, 3)], 'bonnetCam': [0, 1.055, .95],
        'tailpipes': EX.tailpipes(), 'headlamps': [lamp, [-lamp[0], lamp[1], lamp[2]]], 'pods': pods, 'arches': {'front': WB, 'rear': -WB}, 'wipers': [[.10, .972, .470], [-.50, .972, .470]], 'glass': {'wind': {'bottom': .955, 'top': 1.290}},
        'touch': both((.45, .212, 2.125), (.84, .214, 1.900), (.890, .206, .600), (.890, .206, -.590), (.60, .320, -2.030), (.88, .324, -1.800), (.930, .550, .690), (.930, .550, -.690), (.930, .560, 1.560), (.930, .600, -1.560), (.80, .480, 2.000), (.80, .560, -1.990), (.730, .770, 1.940), (.750, .960, -1.950), (.500, 1.300, .180), (.555, 1.325, -.250), (.500, 1.310, -.740)) + [[0, .190, 1.000], [0, .210, 0], [0, .205, -1.150]],
        'lower': both((.78, .215, 1.850), (.72, .220, -1.650), (.82, .420, 2.060), (.84, .440, -2.030), (.92, .760, 1.500), (.92, .880, -1.500), (.74, .780, 1.980), (.76, .960, -1.980)), 'cabin': both((.74, .880, .640), (.74, .940, -1.240), (.54, 1.320, .180), (.54, 1.320, -.760)), 'materials': extra()}
