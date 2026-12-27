"""The coachbuilder's cut list, shared by the paint booth and the mesh builder."""
from typing import NamedTuple
from pathlib import Path
import json

class Kit(NamedTuple):
    name: str
    mark: str
    base: str
    stripe: str
    accent: str
    rim: str
    spokes: int
    aero: str
    height: float      # blade height above deck
    chord: float
    span: float        # half-span in metres
    livery: str
    metallic: int     # texture alpha, 64 = plain vinyl, 255 = polished metal
    registration: str

KITS = {
    70: Kit('HIBIKI', 'OROSHI', 'ece7d9', 'a0232c', '252735', 'd7d4cb', 6, 'pedestal', .196, .204, .78, 'cut', 169, 'KZM  70'),
    71: Kit('TAIFU', 'OROSHI', '174589', 'e2b14e', 'e2e8e4', 'd99c44', 5, 'bridge', .237, .229, .86, 'wind', 204, 'GUN  71'),
    72: Kit('KIBA', 'MIZUCHI', '39245b', '5cb4b1', 'e2e5e9', 'b7bfcc', 10, 'gt', .316, .258, .91, 'wave', 207, 'YKH  72'),
    73: Kit('TOBIUO', 'MIZUCHI', '167b70', '142537', 'e9e9d8', 'd9d4c2', 7, 'bridge', .148, .214, .81, 'fish', 194, 'MIE  73'),
    74: Kit('HACHI', 'SAIKA', 'ab2750', '381e3b', 'efc273', 'fbefde', 5, 'gt', .196, .284, .85, 'sun', 182, 'SKI  74'),
    75: Kit('COTTONMOUTH', 'HARLAN', '195946', '101f21', 'dccfaf', '303538', 5, 'duck', .103, .188, .81, 'fang', 198, 'HLC  75'),
    76: Kit('BOA', 'HARLAN', 'be351e', '1b2025', 'edc588', 'c5b7a6', 6, 'bridge', .165, .240, .86, 'single', 172, 'TUL  76'),
    77: Kit('BIG BEND', 'BENTON', 'dfa022', '1c1e22', 'f1e7cf', '363135', 5, 'gt', .285, .279, .95, 'twin', 177, 'BNV  77'),
    78: Kit('SIX GUN', 'BENTON', '2e303c', 'bb915b', 'ebdbb8', 'd9a24e', 10, 'duck', .125, .235, .87, 'pin', 194, 'BNT  78'),
    79: Kit('PIKE', 'BENTON', '8e2333', '202026', 'dfc28e', 'baa895', 5, 'pedestal', .128, .203, .8, 'boss', 194, 'DAL  79'),
    80: Kit('SPUK', 'ISEGRIM', 'e8bf37', '222329', 'ac4226', '293032', 8, 'whale', .181, .353, .87, 'panel', 170, 'WG  SP 80'),
    81: Kit('SULA', 'SKARV', '3284a4', '113251', 'e1e9d8', 'ebeee0', 6, 'gt', .179, .250, .88, 'speed', 193, 'H  SU 81'),
    82: Kit('PIQUE', 'CAUSSE', 'b72835', '242d3d', 'efe3c9', 'e8d1a1', 8, 'duck', .091, .215, .75, 'offset', 170, 'AW  PI 82'),
    83: Kit('KRAHE', 'RABE', '719331', '191f20', 'e8e6d9', '2b3136', 6, 'whale', .098, .213, .733, 'checker', 201, 'B  KR 83'),
    84: Kit('RISS', 'RABE', 'c7c9cd', '222b35', '90b530', '798383', 10, 'gt', .143, .208, .795, 'raven', 216, 'B  RS 84'),
    86: Kit('TSURU', 'SAIKA', 'eceadf', '171a20', 'be322c', '303137', 8, 'duck', .080, .150, .71, 'panda', 155, '86'),
    87: Kit('ARASHI', 'MIZUCHI', '1748a6', '101d39', 'e2edf4', '515560', 6, 'gt', .263, .242, .88, 'bolt', 210, '87'),
    88: Kit('HAYATE', 'OROSHI', 'e4641c', '35212b', 'ffdfa6', 'bbb6ac', 10, 'bridge', .224, .198, .76, 'gust', 194, '88'),
}

OUT = Path('public/assets/car')
BUILDS = json.load(open('src/physics/street.json'))


# Driver shell and race suit patch in 4096 px image coordinates, top-left
# origin. Each tuple is left, top, width, height. Source placements come from
# crewstyle.py and each Blender platform’s ATLAS or BOX table.
CREW_UV = {
    2: ((20, 10, 1080, 380), (3500, 40, 440, 90)),
    3: ((20, 10, 1040, 360), (3500, 1740, 440, 90)),
    6: ((20, 10, 1040, 380), (3500, 1540, 440, 90)),
    8: ((20, 10, 1040, 360), (3500, 1740, 440, 90)),
    10: ((20, 8, 1040, 380), (3590, 1480, 440, 90)),
    12: ((20, 10, 1080, 380), (3300, 12, 440, 90)),
    17: ((20, 10, 1080, 380), (3630, 1092, 440, 90)),
    21: ((20, 10, 1040, 360), (3600, 1960, 440, 90)),
    30: ((20, 10, 1080, 380), (3100, 3900, 440, 90)),
    33: ((20, 10, 1040, 360), (3200, 3600, 440, 90)),
    38: ((16, 3704, 1040, 380), (2130, 3704, 440, 90)),
    41: ((20, 10, 1080, 380), (3110, 3890, 440, 90)),
    52: ((3062, 3420, 1024, 330), (16, 3830, 440, 90)),
    57: ((16, 3704, 1040, 380), (2130, 3704, 440, 90)),
    63: ((20, 8, 1000, 380), (3590, 1480, 440, 90)),
}
DRIVER_UV = ((3472, 3468, 608, 216), (3472, 3696, 608, 126))
