"""
Things beside a closed public road: signs, barriers, billboards, parked cars, cottages and what a rally puts up -> public/assets/road.

    python tools/blender/road/build.py                    everything: textures, models, things.glb, things.json
    python tools/blender/road/build.py textures           only the two atlases
    python tools/blender/road/build.py van cone           only these models; the others are taken from the last time
    python tools/blender/road/look.py out.png van:5 ...   pictures to judge them by, see there

Needs Python with bpy, numpy, scipy and Pillow. Photographed surfaces are fetched from Poly Haven (CC0) into .cache/src/tex.
`things.json` says for every model: its box, triangles, parts, print areas, lamps, what is solid, and for vehicles seats and wheels.
"""
import json, os, pickle, sys, time
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/../../..'); sys.path.insert(0, 'tools/blender/road')
import atlas, kit
import signs
for extra in ('vehicles', 'buildings', 'rally'):
    if os.path.exists(f'tools/blender/road/{extra}.py'): __import__(extra)
OUT, KEEP = 'public/assets/road/', atlas.BUILD + 'models/'

def main():
    want = sys.argv[1:]; os.makedirs(OUT, exist_ok=True); os.makedirs(KEEP, exist_ok=True); table = pickle.dumps(kit.AT); old = open(KEEP + '.regions', 'rb').read() if os.path.exists(KEEP + '.regions') else b''
    if not want or 'textures' in want: atlas.fetch(); atlas.save(OUT)
    if want == ['textures'] and old == table: return
    if old != table: [os.remove(KEEP + f) for f in os.listdir(KEEP)]; open(KEEP + '.regions', 'wb').write(table)   # the regions have moved: everything has to be made again
    everything = []
    for n, m in kit.MODELS.items():
        f = KEEP + n
        if not want or n in want or m['group'] in want or not os.path.exists(f):
            t0 = time.time(); q = kit.build(n); [setattr(t, a, None) for t in q for a in ('tree', 'parts', 'rng')]; pickle.dump([dict(name=t.name, group=t.group, meshes=t.meshes, low=t.low, high=t.high, tris=t.tris, info=t.info) for t in q], open(f, 'wb')); print(f'{n:16s} {q[0].tris:6d} {q[1].tris:5d}  {(q[0].high - q[0].low).round(2)}  {time.time() - t0:.1f} s', flush=True)
        everything += [type('T', (), d) for d in pickle.load(open(f, 'rb'))]
    v = kit.write(everything, OUT + 'things.glb'); r = lambda a: [round(float(x), 3) for x in a]; js = {}
    for t in everything:
        parts = [t.name if i == 0 else f'{t.name}__{m}' for i, m in enumerate(sorted(t.meshes, key=kit.ORDER.index))]
        if t.name.endswith('_far'): js[t.name[:-4]] |= dict(far=t.tris, far_parts=parts)
        else: js[t.name] = dict(group=t.group, size=r(t.high - t.low), low=r(t.low), high=r(t.high), triangles=t.tris, parts=parts, **t.info)
    open(OUT + 'things.json', 'w').write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(d, ensure_ascii=False)}' for k, d in js.items()) + '\n}\n'); print(len(js), 'models,', sum(t.tris for t in everything), 'triangles,', v, 'corners,', os.path.getsize(OUT + 'things.glb') // 1024, 'kB')
if __name__ == '__main__': main()
