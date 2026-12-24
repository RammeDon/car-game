"""Number 41: where everything lies in the livery, and who sits in the car."""
from kit import Atlas
ATLAS = Atlas(2.25, 1.41, 1041, .82, 2082, 16, 1560, 3484, .805, .960, {'base': (4022, 2140), 'sand': (4022, 2260), 'yellow': (4022, 2380), 'black': (4022, 2500), 'white': (4022, 2620), 'grey': (4022, 2740)}, x1=2.44)
DIALS = {'tach': (1452, 2425, 104), 'speed': (1452, 2650, 104), 'boost': (1452, 2860, 80), 'oil': (1452, 3040, 80), 'water': (3212, 2430, 80)}   # centre and radius, where the windows have no paint
BOX = {'L': (20, 10, 1080, 380), 'R': (2900, 1050, 1080, 380), 'tagL': (3110, 3890, 440, 90), 'tagR': (3560, 3890, 440, 90), 'page': (3800, 3710, 250, 170)}
PETROL, SAND, YELLOW, WHITE, BLACK, GREY = (9, 52, 66), (200, 190, 168), (245, 178, 12), (236, 236, 231), (15, 16, 18), (92, 98, 100)
A, B = 'N. SJÖDAHL', 'K. VESTERLUND'
CREW = dict(number='41', driver=dict(name=A, style='bars', colors=(SAND, PETROL, YELLOW, WHITE), ink=BLACK, chinink=YELLOW, band=PETROL, bandink=SAND, iris=(70, 92, 84)), codriver=dict(name=B, style='map', colors=(PETROL, SAND, YELLOW, (40, 96, 112)), ink=SAND, chinink=PETROL, stripink=YELLOW, band=PETROL, bandink=SAND, skin=(208, 160, 134), iris=(58, 78, 104), down=1.))
