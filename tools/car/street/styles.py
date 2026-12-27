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

KITS = {
    70: Kit('HIBIKI', 'OROSHI', 'f7f1df', 'e71944', '181e2d', 'd7d4cb', 6, 'pedestal', .196, .204, .78, 'cut'),
    71: Kit('TAIFU', 'OROSHI', '1063dd', 'fbd32d', 'f2f2eb', 'd99c44', 5, 'bridge', .237, .229, .86, 'wind'),
    72: Kit('KIBA', 'MIZUCHI', '6933af', '2be1dc', 'e2e8fa', 'b7bfcc', 10, 'gt', .316, .258, .91, 'wave'),
    73: Kit('TOBIUO', 'MIZUCHI', '19c8ae', '162b3c', 'fafff0', 'd9d4c2', 7, 'bridge', .148, .214, .81, 'fish'),
    74: Kit('HACHI', 'SAIKA', 'ff467d', '591e66', 'ffcb51', 'fbefde', 5, 'gt', .196, .284, .85, 'sun'),
    75: Kit('COTTONMOUTH', 'HARLAN', '39bd6a', '102225', 'f5f2d5', '303538', 5, 'duck', .103, .188, .81, 'fang'),
    76: Kit('BOA', 'HARLAN', 'fc401f', '151920', 'ffd72d', 'c5b7a6', 6, 'bridge', .165, .240, .86, 'single'),
    77: Kit('BIG BEND', 'BENTON', 'ffb622', '1d1b20', 'faefe4', '363135', 5, 'gt', .285, .279, .95, 'twin'),
    78: Kit('SIX GUN', 'BENTON', '343344', 'ca9b52', 'fff3c9', 'd9a24e', 10, 'duck', .125, .235, .87, 'pin'),
    79: Kit('PIKE', 'BENTON', 'ac1839', '191b20', 'f5cc8d', 'baa895', 5, 'pedestal', .170, .203, .8, 'boss'),
    80: Kit('SPUK', 'ISEGRIM', 'ffd634', '18191b', 'fc6632', '293032', 8, 'whale', .181, .353, .87, 'panel'),
    81: Kit('SULA', 'SKARV', '43bfd7', '133555', 'd0f675', 'ebeee0', 6, 'gt', .179, .250, .88, 'speed'),
    82: Kit('PIQUE', 'CAUSSE', 'd92c3f', '242533', 'fff1cd', 'e8d1a1', 8, 'duck', .091, .215, .75, 'offset'),
    83: Kit('KRAHE', 'RABE', '83d52e', '192128', 'ffffff', '2b3136', 6, 'whale', .182, .315, .84, 'checker'),
    84: Kit('RISS', 'RABE', 'e7e8ee', '212b33', 'a4e928', '798383', 10, 'gt', .253, .292, .92, 'raven'),
}

OUT = Path('public/assets/car')
BUILDS = json.load(open('src/physics/street.json'))
