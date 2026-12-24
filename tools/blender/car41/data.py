"""Number 41: measurements for the game, in its axes (X left, Y up, Z forward)."""
from shape import *
DX, DZ = -.045, 0.   # the crew sits a little further back than in number 17
MAT = {'rim_sand': {'color': [.52, .48, .40], 'roughness': .40, 'metalness': 0.0}, 'shell': {'color': [.36, .365, .345], 'roughness': .58, 'metalness': 0.0}, 'suit': {'color': [.012, .060, .078], 'roughness': .94, 'metalness': 0}, 'signal': {'color': [.66, .42, .012], 'roughness': .46, 'metalness': 0.0}, 'seat_cloth': {'color': [.012, .048, .062], 'roughness': .95, 'metalness': 0.0}}
def game(p): return [round(float(p[1]), 3), round(float(p[2]), 3), round(float(p[0]), 3)]
def both(*p): return [[s * x, y, z] for x, y, z in p for s in (1, -1)]
def data():
    from body import EX, on_nose, MID
    lamp_ = game(on_nose(np.array([[.6325, MID, .014]]))[0]); pods = [[y, round(float(top(1.95, abs(y))) + .108, 3), round(2.060 - y * y * .20 + .020, 3)] for y in (.490, .165, -.165, -.490)]
    return {'id': 'car41', 'wheelbase': 2 * WB, 'trackF': TF, 'trackR': TR, 'tyreRadius': RW, 'tyreWidth': TW, 'length': 4.62, 'width': 1.78, 'height': 1.40,
        'steering': {'at': [.37, round(.880 + DZ, 3), round(.330 + DX, 3)], 'tilt': .38}, 'shoulder': [.195, round(.945 + DZ, 3), round(-.285 + DX, 3)], 'eye': [.37, round(1.150 + DZ, 3), round(-.255 + DX, 3)], 'bonnetCam': [0, 1.055, 1.02],
        'tailpipes': EX.tailpipes(), 'headlamps': [lamp_, [-lamp_[0], lamp_[1], lamp_[2]]], 'pods': pods, 'arches': {'front': WB, 'rear': -WB}, 'wipers': [[.10, .955, .50], [-.53, .955, .50]], 'glass': {'wind': {'bottom': .945, 'top': 1.325}},
        'touch': both((.45, .204, 2.160), (.80, .208, 1.930), (.72, .206, 1.690), (.850, .205, .760), (.850, .205, -.780), (.60, .318, -2.330), (.80, .322, -2.100), (.888, .550, .900), (.888, .550, -.900), (.780, .445, 2.110), (.790, .500, -2.310), (.730, .770, 2.020), (.740, .920, -2.260), (.540, 1.335, .300), (.600, 1.360, -.450), (.540, 1.330, -1.220)) + [[0, .178, 1.100], [0, .210, 0], [0, .205, -1.330]],
        'lower': both((.70, .206, 1.800), (.70, .220, -1.720), (.78, .420, 2.120), (.78, .470, -2.330), (.86, .760, 1.750), (.86, .880, -2.000), (.70, .760, 2.080), (.72, .930, -2.300)), 'cabin': both((.77, .860, .720), (.77, .920, -1.660), (.56, 1.350, .300), (.57, 1.385, -.500), (.56, 1.345, -1.260)), 'materials': MAT}
