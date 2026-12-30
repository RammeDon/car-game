"""Running gear the cars of Skarv share: brakes, suspension, lettering on the tyre."""
from kit import *

def brake(DR=.1560, y=0.):
    # Brake: vented disc on a black-red bell, four-piston caliper in the yellow of the maker
    vanes = ring(box(.125, .0040, 0, .056, .0125, .0035), 24); disc = cat(lathe([(.0840, .0215), (.0840, .0215), (DR - .001, .0215), (DR, .0205), (DR, .0095), (DR, .0095), (.0840, .0095)], 60), lathe([(.0840, -.0015), (.0840, -.0015), (DR, -.0015), (DR, -.0125), (DR - .001, -.0135), (.0840, -.0135)], 60), vanes, lathe([(.0, .0410), (.0660, .0410), (.0740, .0370), (.0790, .0260), (.0800, .0215), (.0860, .0215)], 40))
    slot = box(0, .0217, 0, .0018, .0006, .050).rot('y', 30).move(.120, 0, 0); hole = disk(.0036, .0219, 7); add('disc', disc.move(0, y, 0), 'steel'); add('disc_holes', cat(ring(slot, 10), ring(hole.move(.0815, 0, 0), 10, start=9)).move(0, y, 0), 'black_plastic')
    sect = lambda r0, r1, a0, a1, n=12: [(r1 * math.cos(t), r1 * math.sin(t)) for t in np.linspace(a0, a1, n)] + [(r0 * math.cos(t), r0 * math.sin(t)) for t in np.linspace(a1, a0, n)]; A = math.radians(33); cal = [extrude(sect(.108, .1780, -A, A), .0250, .0400, .003), extrude(sect(.108, .1780, -A, A), -.0370, -.0170, .003)]
    for a0, a1 in ((-A, -A + .16), (-.05, .05), (A - .16, A)): cal.append(extrude(sect(.1600, .1810, a0, a1, 5), -.0360, .0390, .002))
    for t in (-.30, .30): cal.append(lathe([(0, .0420), (.0150, .0420), (.0170, .0400), (.0170, .0380)], 18).move(.134 * math.cos(t), 0, .134 * math.sin(t)))
    add('caliper', cat(*cal).rot('y', 180).move(0, y, 0), 'signal'); add('knuckle', cat(box(0, -.055, 0, .085, .055, .16, .018), lathe([(0, -.014), (.052, -.014), (.052, -.10), (.032, -.12), (0, -.12)], 24)), 'steel')
def bent_word(t, cap, r0, start, wall_=((.2310, .1088), (.2560, .1083), (.2790, .1048))):
    """Raised letters on the tyre wall, bent round the axle."""
    L, w = glyphs(t, SAIRA, cap, .003); s = cat(*[solid(l, 0, .0006) for l in L]); s = Soup(s.P[(s.N[..., 2] > .5).all(1)], s.N[(s.N[..., 2] > .5).all(1)], s.U[(s.N[..., 2] > .5).all(1)]); r = r0 + s.P[..., 1]; a = start + s.P[..., 0] / r0; P = np.stack([np.cos(a) * r, np.interp(r, *np.array(wall_).T) + .0006, np.sin(a) * r], -1); return fix(Soup(P, np.tile([0, 1.0, 0], (len(P), 3, 1)), s.U * 0))
def struts():
    top_ = (-.018, -.215, .480); add('damper', cat(tube([(0, -.105, .01), (-.006, -.142, .17)], .029, 16), tube([(-.006, -.142, .17), top_], .013, 10), lathe([(0, .004), (.050, .004), (.058, 0), (.050, -.006), (0, -.006)], 20).rot('x', 90).rot('x', 12).move(-.0045, -.134, .135)), 'alu'); add('spring', spring((-.005, -.137, .142), top_, wire=.0066, turns=6.4), 'signal')
    add('arms', cat(tube([(0, -.07, -.085), (.03, -.42, -.050)], .017, 8), tube([(.01, -.09, -.085), (-.26, -.40, -.050)], .015, 8), tube([(0, -.07, 0), (0, -.46, .018)], .015, 10), tube([(-.10, -.08, .02), (-.11, -.44, .03)], .010, 8), lathe([(.0, -.115), (.036, -.12), (.043, -.16), (.034, -.20), (.017, -.22)], 16)), 'black_plastic')
