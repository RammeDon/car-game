"""Names of makers and models as outlines, each in the lettering of its maker, together with the emblems: src/game/brandart.json for menu, neon sign and
rev counter. So the game needs none of the fonts.

    python tools/brands/words.py [harlan ...]      after emblems.py; fonts in .cache/fonts (Barlow Condensed, Saira Condensed, Exo 2, Alfa Slab One, all OFL).
                                                   With names only these makers are drawn anew, the others stay as they are
"""
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from emblems import EMBLEMS, TOP, path, rings

F = TOP + '/.cache/fonts/'
#           font, extra space between letters (share of the letter height), slant
HAND = dict(skarv=('saira-condensed-latin-800-normal.ttf', .085, 0), isegrim=('barlow-condensed-800.ttf', -.004, 0), causse=('exo-2-latin-900-italic.ttf', -.012, 0), oroshi=('barlow-condensed-600.ttf', .045, .14), harlan=('alfa-slab-one-400.ttf', .010, .18))
CARS = dict(skarv=dict(car41='FYR', car17='KULING', car2='REV'), isegrim=dict(car30='RUDEL', car63='FANG', car10='HEULER'), causse=dict(car6='MARCASSIN', car8='RAGOT', car21='SOLITAIRE'), oroshi=dict(car33='NAGI', car12='NOWAKI', car3='KOGARASHI'), harlan=dict(car38='COPPERHEAD', car57='SIDEWINDER', car52='DIAMONDBACK'))
def word(text, font, space, slant):
    """Outline 100 units high from the foot of the capitals to their top, y down, and its width."""
    f = TTFont(F + font); gs, cmap = f.getGlyphSet(), f.getBestCmap(); cap = f['OS/2'].sCapHeight or 700; k = 100 / cap; x = 0; out = []
    kern = {}
    for c in text:
        g = cmap[ord(c)]; pen = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); gs[g].draw(TransformPen(pen, (k, 0, slant * k, -k, x, 100))); out.append(pen.getCommands()); x += (gs[g].width + space * cap) * k
    return dict(d=''.join(out), w=round(x - space * 100 + slant * 100, 1))
if __name__ == '__main__':
    OUT = TOP + '/src/game/brandart.json'; art = json.load(open(OUT)) if sys.argv[1:] else {}
    for b in sys.argv[1:] or HAND: art[b] = dict(emblem=path(rings(EMBLEMS[b])), word=word(b.upper(), *HAND[b]), cars={c: word(t, *HAND[b]) for c, t in CARS[b].items()})
    json.dump(art, open(OUT, 'w'), separators=(',', ':')); print({b: (len(json.dumps(a)), a['word']['w']) for b, a in art.items()})
