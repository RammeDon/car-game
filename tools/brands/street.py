"""Street division. Draw the four badges and outline their names like words.py.
    python tools/brands/street.py
"""
from words import HAND, TOP, word
import json

# A river dragon curling back on itself, rising sun behind two peaks, a
# three-pronged iron spur and a raven in a dive. All fit the 208-unit neon.
logos = {
    'mizuchi': 'M-86 24 Q-101-15-72-60 Q-40-102 21-88 L2-72 56-72 95-28 43-14 17-28 43-37 33-44 Q-20-62-49-25 Q-75 7-49 42 Q-18 77 25 57 Q63 40 56 13 L25 26 37 2 88-10 Q104 50 42 82 Q-32 119-86 24 Z M51-59 70-41 54-45Z M-31 31 Q-58-1-19-26 L9-16-9-5 Q-16 7 9 10L-7 30 18 42 Q-10 53-31 31Z',
    'saika': 'M-70 3 A71 71 0 1 1 70 3 L33-27 4 1-27-39Z M-99 54-29-12 3 26 37-3 100 54 62 54 36 33 11 54-13 54-32 29-59 54Z M-64 67H65L41 83H-42Z',
    'benton': 'M-101-57H-36L-14-36V-84H14V-36L36-57H101L87-32H50L14 0V64L0 90-14 64V0L-50-32H-87Z M-85-17H-52L-28 3V51L-48 38V14L-71 6Z M85-17H52L28 3V51L48 38V14L71 6Z',
    'rabe': 'M-98-60-35-32 11-71 94-47 41-34 91-25 46-9 11 44-6 97-15 35-55 22-95-26-49-9Z M-13-24 19-44 37-42 12-24Z M-32-3-7 8-20 13Z M14 62 56 6 90-5 72 22Z',
}
hands = {
    **HAND,
    'mizuchi': ('exo-2-latin-900-italic.ttf', .028, .07),
    'saika': ('saira-condensed-latin-800-normal.ttf', .125, .20),
    'benton': ('alfa-slab-one-400.ttf', .016, 0),
    'rabe': ('barlow-condensed-800.ttf', .19, .10),
}
models = {
    'oroshi': {70: 'HIBIKI', 71: 'TAIFU', 88: 'HAYATE'},
    'mizuchi': {72: 'KIBA', 73: 'TOBIUO', 87: 'ARASHI'},
    'saika': {74: 'HACHI', 86: 'TSURU'},
    'harlan': {75: 'COTTONMOUTH', 76: 'BOA'},
    'benton': {77: 'BIG BEND', 78: 'SIX GUN', 79: 'PIKE'},
    'isegrim': {80: 'SPUK'},
    'skarv': {81: 'SULA'},
    'causse': {82: 'PIQUE'},
    'rabe': {83: 'KRAHE', 84: 'RISS'},
}
art = {b: dict(emblem=logos.get(b, ''), word=word(b.upper(), *hands[b]), cars={f'car{n}': word(m, *hands[b]) for n, m in cars.items()}) for b, cars in models.items()}
with open(TOP + '/src/game/streetart.json', 'w') as f:
    json.dump(art, f, separators=(',', ':'))
