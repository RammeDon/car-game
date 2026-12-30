"""Number 2: where everything lies in the livery, and who sits in the car."""
from kit import Atlas
ATLAS = Atlas(2.09, 1.35, 962, .905, 1916, 16, 1580, 3459, .710, .935, {'base': (4022, 1300), 'petrol': (4022, 1420), 'yellow': (4022, 1540), 'black': (4022, 1660), 'white': (4022, 1780), 'grey': (4022, 1900), 'deep': (4022, 2020)}, half=.91, x1=1.96)
DIALS = {'tach': (3640, 1420, 130), 'boost': (3630, 1660, 90), 'oil': (3850, 1660, 90), 'water': (3630, 1860, 90), 'fuel': (3850, 1860, 90)}   # centre and radius
BOX = {'L': (20, 10, 1080, 380), 'R': (2352, 966, 1080, 380), 'tagL': (3500, 40, 440, 90), 'tagR': (3500, 150, 440, 90), 'page': (3500, 260, 250, 170)}
PETROL, DEEP, SHALLOW, SAND, YELLOW, WHITE, BLACK, GREY = (9, 60, 76), (6, 30, 44), (96, 146, 150), (206, 197, 176), (245, 178, 12), (236, 236, 231), (15, 16, 18), (92, 98, 100)
A, B = 'A. STORMDAL', 'J. EKHOLMEN'
CREW = dict(number='2', driver=dict(name=A, style='arrow', colors=(SAND, PETROL, YELLOW, DEEP), ink=BLACK, chinink=BLACK, band=DEEP, bandink=SAND, iris=(66, 98, 120)), codriver=dict(name=B, style='split', colors=(SAND, PETROL, YELLOW, DEEP), ink=DEEP, chinink=YELLOW, numberink=BLACK, stripink=YELLOW, band=DEEP, bandink=SAND, skin=(204, 158, 134), iris=(74, 60, 38), down=1.))
