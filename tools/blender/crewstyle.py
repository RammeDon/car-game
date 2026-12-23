"""Who sits in which car: free places in the liveries (pixels: x, y, width, height), helmet designs, colour of the overalls."""
NAVY, SKY, YELLOW, WHITE, BLACK = (9, 26, 78), (38, 132, 226), (232, 226, 30), (234, 236, 238), (15, 15, 17)
BONE, RED, SMOKE = (226, 226, 221), (150, 12, 16), (74, 76, 80)
SLATE, ORANGE, SILVER = (35, 38, 45), (246, 66, 8), (176, 181, 187)
ATLAS = {'17': {'L': (20, 10, 1080, 380), 'R': (2520, 1090, 1080, 380), 'tagL': (3630, 1092, 440, 90), 'tagR': (3630, 1192, 440, 90), 'page': (3630, 1292, 250, 170)},
         '30': {'L': (20, 10, 1080, 380), 'R': (2440, 1050, 1080, 380), 'tagL': (3100, 3900, 440, 90), 'tagR': (3100, 3998, 440, 90), 'page': (3580, 3905, 250, 170)},
         '6': {'L': (20, 10, 1040, 380), 'R': (2390, 1088, 1040, 380), 'tagL': (3500, 1540, 440, 90), 'tagR': (3500, 1640, 440, 90), 'page': (3500, 1740, 250, 170)}}
A, B = 'M. LINDQVIST', 'E. HAAPALA'      # the names on the doors
CREW = {'17': dict(number='17', driver=dict(name=A, style='blade', colors=(NAVY, YELLOW, SKY, WHITE), ink=BLACK, numberink=WHITE, band=NAVY, bandink=YELLOW), codriver=dict(name=B, style='map', colors=(WHITE, SKY, YELLOW, (150, 156, 164)), ink=NAVY, band=NAVY, bandink=YELLOW, skin=(204, 158, 134), iris=(74, 56, 38), down=1.)),
        '30': dict(number='30', driver=dict(name=A, style='bars', colors=(BONE, RED, BLACK, SMOKE), ink=BLACK, band=RED, bandink=BONE), codriver=dict(name=B, style='split', colors=(BLACK, BONE, RED, RED), ink=RED, chinink=BONE, band=RED, bandink=BONE, skin=(204, 158, 134), iris=(74, 56, 38), down=1.)),
        '6': dict(number='6', driver=dict(name=A, style='arrow', colors=(SLATE, ORANGE, SILVER, WHITE), ink=WHITE, band=ORANGE, bandink=BLACK), codriver=dict(name=B, style='map', colors=((20, 21, 24), ORANGE, SILVER, (150, 156, 166)), ink=WHITE, band=ORANGE, bandink=BLACK, skin=(204, 158, 134), iris=(74, 56, 38), down=1.))}
SUIT = {'30': {'color': [.030, .030, .033], 'roughness': .94, 'metalness': 0}, '6': {'color': [.075, .080, .090], 'roughness': .94, 'metalness': 0}}     # number 17 keeps the navy blue of the game
