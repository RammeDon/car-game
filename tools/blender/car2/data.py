"""Number 2: measurements for the game, in its axes (X left, Y up, Z forward)."""
from shape import *
DX, DZ = .030, -.045   # the crew sits lower and a little further forward than in number 17
MAT = {'rim_sea': {'color': [.035, .125, .155], 'roughness': .36, 'metalness': 0.25}, 'shell': {'color': [.44, .43, .39], 'roughness': .56, 'metalness': 0.0}, 'suit': {'color': [.30, .275, .215], 'roughness': .94, 'metalness': 0}, 'signal': {'color': [.66, .42, .012], 'roughness': .46, 'metalness': 0.0}, 'seat_cloth': {'color': [.045, .043, .040], 'roughness': .95, 'metalness': 0.0}}
def game(p): return [round(float(p[1]), 3), round(float(p[2]), 3), round(float(p[0]), 3)]
def both(*p): return [[s * x, y, z] for x, y, z in p for s in (1, -1)]
PODS = [(1.985, .165), (1.950, .460)]   # x and y of the auxiliary lamps
def data():
    from body import EX, on_nose, MID
    lamp_ = game(on_nose(np.array([[.6325, MID, .014]]))[0]); pods = [[s * y, round(float(top(x - .06, y)) + .092, 3), round(x + .020, 3)] for x, y, s in [(*PODS[1], 1), (*PODS[0], 1), (*PODS[0], -1), (*PODS[1], -1)]]
    return {'id': 'car2', 'wheelbase': 2 * WB, 'trackF': TF, 'trackR': TR, 'tyreRadius': RW, 'tyreWidth': TW, 'length': 4.00, 'width': 1.803, 'height': 1.32,
        'steering': {'at': [.37, round(.880 + DZ, 3), round(.330 + DX, 3)], 'tilt': .38}, 'shoulder': [.195, round(.945 + DZ, 3), round(-.285 + DX, 3)], 'eye': [.37, round(1.150 + DZ, 3), round(-.255 + DX, 3)], 'bonnetCam': [0, 1.000, 1.12],
        'tailpipes': EX.tailpipes(), 'headlamps': [lamp_, [-lamp_[0], lamp_[1], lamp_[2]]], 'pods': pods, 'arches': {'front': WB, 'rear': -WB}, 'wipers': [[0, .925, .56], [0, .925, .56]], 'glass': {'wind': {'bottom': .912, 'top': 1.235}},
        'touch': both((.45, .200, 2.050), (.80, .204, 1.850), (.70, .204, 1.640), (.875, .205, .760), (.875, .205, -.760), (.55, .318, -1.900), (.82, .322, -1.760), (.900, .550, .860), (.900, .550, -.860), (.800, .420, 1.950), (.800, .480, -1.860), (.700, .700, 1.960), (.860, .800, -.300), (.780, .880, -1.840), (.510, 1.255, .480), (.580, 1.290, -.100), (.300, 1.405, .100), (.715, 1.400, -1.950)) + [[0, .178, 1.100], [0, .205, 0], [0, .205, -1.265]],
        'lower': both((.70, .204, 1.750), (.70, .220, -1.650), (.80, .400, 1.960), (.80, .470, -1.880), (.89, .640, 1.700), (.89, .800, -1.650), (.72, .690, 1.990), (.76, .910, -1.880)), 'cabin': both((.77, .840, .900), (.77, .900, -1.650), (.52, 1.265, .480), (.59, 1.300, -.100), (.56, 1.290, -.640), (.30, 1.405, .150), (.30, 1.400, -.400)), 'materials': MAT}
