"""Pictures of a car while it is being built, without export: python tools/blender/harlan/peek.py car57 <out prefix> body[,parts[,interior]] <views ...> [livery=x.webp] [size=] [cols=] [lock=] [bump=] [cull=1]"""
import importlib, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); a = [x for x in sys.argv[1:] if '=' not in x]; o = dict(x.split('=') for x in sys.argv[1:] if '=' in x); sys.path[:0] = [os.path.join(os.path.dirname(HERE), a[0]), HERE, os.path.dirname(HERE)]
import bpy, kit, quick
import shape as S
if __name__ == '__main__':
    t = time.time(); [importlib.import_module(m).build() for m in a[2].split(',')]; n = {k: len(q) for k, (q, _) in kit.PARTS.items()}; print(sum(n.values()), 'triangles', '%.0fs' % (time.time() - t), sorted(((v, k) for k, v in n.items()), reverse=True)[:14])
    J = dict(wheelbase=2 * S.WB, trackF=S.TF, trackR=S.TR, tyreRadius=S.RW, steering=S.STEERING, materials=S.MATERIALS); quick.VIEWS.update(getattr(S, 'VIEWS', {})); P = dict(kit.PARTS); [P.pop(k) for h in ((o.get('hide', '') + (',' + quick.HEAD if 'eyes' in o else '')).split(',')) for k in list(P) if h and k.startswith(h)]
    quick.shots(P, a[1], a[3:], o.get('livery'), J, tuple(int(v) for v in o.get('size', '800x450').split('x')), cull='cull' in o, sheet=int(o.get('cols', 0)), lock=float(o.get('lock', 0)), bump=float(o.get('bump', 0)), mesh='mesh' in o, zebra='zebra' in o)
