"""Finds what sticks out through the skin although it belongs inside: floor, linings, cage, crew. Reads the finished raw model.

    python tools/blender/harlan/poke.py car57 [...]      prints part, how many corners, the worst one: how far out and where"""
import importlib, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); TOP = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
INSIDE = ('floor', 'dark', 'tub', 'lining', 'sills_top', 'door_cards', 'cage', 'struts', 'cooler', 'dash', 'console', 'suit', 'helmet', 'seat', 'belts', 'head_house', 'tail_house', 'gauge', 'sunstrip_in', 'int_mirror', 'muffler', 'exhaust_run', 'heatshield', 'hans', 'door_strap')
if __name__ == '__main__':
    if len(sys.argv) > 2: [os.system(f'{sys.executable} {__file__} {c}') for c in sys.argv[1:]]; sys.exit()
    c = sys.argv[1]; sys.path[:0] = [os.path.join(os.path.dirname(HERE), c), HERE, os.path.dirname(HERE)]
    import numpy as np, quick, shape as S
    from mathutils import Vector
    from skin import Caster
    t = Caster(S.SKIN.sheet(.014)).t; print(c); xb = min(S.PLAN[:, 0])
    for n, (q, _) in quick.from_glb(f'{TOP}/.cache/car/{c}.glb').items():
        if not n.startswith(INSIDE): continue
        P = np.unique(np.round(q.P.reshape(-1, 3), 4), axis=0); worst, k = (0,), 0
        for p in P:
            if p[2] < .34 or any(np.hypot(p[0] - a, p[2] - b) < R + .012 for a, b, R in S.ARCH) and abs(p[1]) > .6: continue     # below the car, or in the mouth of an arch
            h = t.find_nearest(Vector((p[0], abs(p[1]), p[2]))); d = (np.array([p[0], abs(p[1]), p[2]]) - np.array(h[0])) @ np.array(h[1])
            if .0015 < d < .12: k += 1; worst = max(worst, (round(float(d), 4), p.tolist()))
        if k: print('  ', n, k, *worst)
