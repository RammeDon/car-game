"""Number 30: measurements for the game, in its axes (X left, Y up, Z forward)."""
from shape import *
from crewstyle import SUIT
DX, DZ = -.070, -.025   # the crew sits further back and lower than in number 17
def extra(): return {'rim_white': {'color': [.70, .70, .68], 'roughness': .34, 'metalness': 0.0}, 'shell': {'color': [.30, .305, .31], 'roughness': .58, 'metalness': 0.0}, 'suit': SUIT['30']}
def game(p): return [round(float(p[1]), 3), round(float(p[2]), 3), round(float(p[0]), 3)]
def both(*p): return [[s * x, y, z] for x, y, z in p for s in (1, -1)]
def data():
    from body import EX, on_nose
    lamp = game(on_nose(np.array([[.582, .619, .012]]))[0]); pods = [[y, round(float(top(1.95, abs(y))) + .100, 3), round(2.068 - y * y * .22 + .016, 3)] for y in (.455, .155, -.155, -.455)]
    return {'id': 'car30', 'wheelbase': 2 * WB, 'trackF': TF, 'trackR': TR, 'tyreRadius': RW, 'tyreWidth': TW, 'length': 4.36, 'width': 1.736, 'height': 1.369,
        'steering': {'at': [.37, round(.880 + DZ, 3), round(.330 + DX, 3)], 'tilt': .38}, 'shoulder': [.195, round(.945 + DZ, 3), round(-.285 + DX, 3)], 'eye': [.37, round(1.150 + DZ, 3), round(-.255 + DX, 3)], 'bonnetCam': [0, 1.045, 1.02],
        'tailpipes': EX.tailpipes(), 'headlamps': [lamp, [-lamp[0], lamp[1], lamp[2]]], 'pods': pods, 'arches': {'front': WB, 'rear': -WB}, 'wipers': [[.10, .950, .495], [-.53, .950, .495]], 'glass': {'wind': {'bottom': .935, 'top': 1.300}},
        'touch': both((.45, .213, 2.130), (.78, .216, 1.900), (.70, .212, 1.640), (.830, .205, .760), (.830, .205, -.780), (.60, .318, -2.090), (.79, .322, -1.880), (.868, .550, .880), (.868, .550, -.880), (.760, .450, 2.030), (.770, .470, -2.030), (.700, .730, 1.980), (.720, .970, -2.020), (.500, 1.320, .070), (.555, 1.335, -.450), (.500, 1.318, -.920)) + [[0, .180, 1.100], [0, .210, 0], [0, .205, -1.300]],
        'lower': both((.70, .215, 1.750), (.70, .220, -1.650), (.76, .420, 2.090), (.77, .440, -2.090), (.84, .740, 1.700), (.84, .860, -1.900), (.68, .700, 2.060)), 'cabin': both((.76, .860, .720), (.76, .900, -1.500), (.54, 1.335, .060), (.54, 1.330, -.920)), 'materials': extra()}
