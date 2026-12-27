"""Re-cut a bare platform, install the circuit kit, bake AO and export a named GLB.
blender -b -t 2 -P tools/car/street/build.py -- 70
"""
import sys, json
from pathlib import Path
import bpy, bmesh
import numpy as np

lib = Path(__file__).resolve().parents[2] / 'blender'
sys.path[:0] = [str(Path(__file__).parent), str(lib), str(lib / 'oroshi'), str(Path('.cache/street/python').resolve())]
from styles import KITS, BUILDS, OUT, CREW_UV, DRIVER_UV
from mechanics import emblem, forged
from aero import Coachwork, windscreen, signboard
from export_ import HUB, LOOSE
from lighting import apply_light
from glb import slim

n = int(sys.argv[-1])
id = f'car{n}'
b = BUILDS[id]
k = KITS[n]
source = b['shell']
s = json.load(open(OUT / f'car{source}.json'))
bpy.ops.wm.open_mainfile(filepath=str(Path(f'.cache/street/{source}.blend').resolve()))
wide, long, roof = b['width'], b['wheelbase'] / s['wheelbase'], b['roof']
height = lambda z: np.minimum(.78, z) + np.maximum(z-.78, 0) * roof
half, wb = s['width'] * wide / 2, b['wheelbase'] / 2

def change(o):
    """Lower the glasshouse and widen both tracks. Stretch panel, glass and
    cabin in the same frame so seams and cut-outs remain aligned."""
    me = o.data
    xyz = np.empty((len(me.vertices), 3), 'f')
    me.vertices.foreach_get('co', xyz.ravel())
    if o.name in HUB:
        xyz[:, 0] *= wide
    elif o.name not in LOOSE:
        xyz[:, 0] *= wide
        xyz[:, 1] *= long
        xyz[:, 2] = height(xyz[:, 2])
    me.vertices.foreach_set('co', xyz.ravel())
    me.update()

# A single driver. Remove the map light accessories, high auxiliary lamp pods,
# works decals, mud flaps and old spoilers. Keep the two seats and full cage.
strip = ('wing', 'pod_', 'note', 'badge_', 'emblem_', 'mudflap', 'roofvent', 'name_', 'spare_', 'spoiler')
remove = {'panel_words', 'flap_words', 'boot_lip', 'helmR', 'suitR', 'bootsR', 'glovesR', 'rim', 'splitter', 'struts', 'sunstrip', 'sunstrip_in',
          'canards', 'splitter_rods', 'nuts', 'tyre', 'disc', 'disc_holes', 'caliper'}
for o in list(bpy.data.objects):
    key = o.name
    if key.startswith(strip) or key in remove or (key.startswith(('head','helmet','visor')) and key.endswith('R')):
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    if key in ('hans', 'hans_pads', 'belts', 'belt_metal', 'belt_turn', 'belt_box', 'badges'):
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x < 0], context='VERTS')
        bm.to_mesh(o.data)
        bm.free()
    if key=='mirror_arm' and n==80:
        # The old placeholder for the alternate mirror is a metre underground.
        bm=bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z<0],context='VERTS')
        bm.to_mesh(o.data)
        bm.free()
    if key=='spring':
        o.data.materials[0]=bpy.data.materials.get('black_gloss') or bpy.data.materials.new('black_gloss')
    change(o)

def point(v):
    x,y,z = v
    return [round(float(x*wide),5), round(float(height(y)),5), round(float(z*long),5)]
for key in ('tailpipes','headlamps','touch','lower','cabin'):
    if key in s: s[key] = [point(v) for v in s[key]]
for key in ('shoulder','eye','bonnetCam'):
    s[key] = point(s[key])
s['steering']['at'] = point(s['steering']['at'])
s['wipers'] = [[x*wide,float(height(y)),l*long] for x,y,l in s['wipers']]
s.update(id=id, wheelbase=b['wheelbase'], width=2*half, length=s['length']*long, height=float(height(s['height'])), trackF=s['trackF']*wide, trackR=s['trackR']*wide, tyreWidth=s['tyreWidth']*wide, streetTread=True, pods=[], arches={'front':wb,'rear':-wb})
if 'glass' in s:
    for key,v in s['glass']['wind'].items(): s['glass']['wind'][key]=float(height(v))

metal = emblem(k.mark)
forged(n, k, s, metal)
shop = Coachwork(n,k,b,s)
shop.badge(metal)
s['length'] += shop.nose()
shop.rockers()
shop.diffuser()
s['heightWing'] = round(shop.wing(),4)
signboard()
windscreen()

# Project the livery per triangle. All three corners use the same atlas row,
# including the ones that straddle the centreline of the bonnet or rear deck.
for o in bpy.data.objects:
    me = o.data
    if not len(me.vertices) or o.name in ('plates','sunstrip'):
        continue
    mat = me.materials[0].name
    if mat not in ('paint','helmet'):
        continue
    uv = me.uv_layers.active.data
    tex = np.empty((len(uv),2),'f')
    if mat == 'helmet':
        uv.foreach_get('uv',tex.ravel())
        # Reproject the helmet shell and suit patch individually. The input
        # and output rectangles use image pixels measured from the top left.
        part = int(o.name == 'badges')
        l,t,w,h = CREW_UV[source][part]
        x,y,a,d = DRIVER_UV[part]
        tex[:, 0] = (x + (4096*tex[:, 0]-l)*a/w)/4096
        tex[:, 1] = 1 - (y + (4096*(1-tex[:, 1])-t)*d/h)/4096
    else:
        pos = np.empty((len(me.vertices),3),'f')
        me.vertices.foreach_get('co',pos.ravel())
        idx = np.empty(len(me.loops),'i')
        me.loops.foreach_get('vertex_index',idx)
        counts = np.empty(len(me.polygons),'i')
        me.polygons.foreach_get('loop_total', counts)
        normals = np.empty((len(counts),3),'f')
        me.polygons.foreach_get('normal',normals.ravel())
        ax = np.repeat(np.argmax(np.abs(normals),axis=1),counts)
        y,x,z = pos[idx].T
        x = -x
        first = np.cumsum(counts)-counts
        left = np.repeat(np.add.reduceat(y,first)>0,counts)
        tex[:,0] = 2048 - np.where(left,1,-1)*x*700
        tex[:,1] = np.where(left, 1000, 2000) - z*570
        top_view = ax==2
        tex[top_view,0] = 2048 - x[top_view]*700
        tex[top_view,1] = 2710-y[top_view]*590
        end = ax==1
        nose = np.repeat(np.add.reduceat(x,first)>0,counts)
        tex[end,0] = np.where(nose[end], 870+740*y[end], 2570-740*y[end])
        tex[end,1] = 4050-z[end]*490
        if o.name in ('lip','diffuser_edge'):
            tex[:] = (3670, 3350)
        elif o.name=='endplates':
            tex[:,0] = 80+280*np.where(left,x.max()-x,x-x.min())/np.ptp(x)
            tex[:,1] = np.where(left,270,425)+150*(z.max()-z)/np.ptp(z)
        elif o.name in ('airdam','skirt','pylons','aerofoil'):
            tex[:] = (50,50)
            if o.name=='skirt' and (k.aero=='gt' or shop.hatch):
                # GT and hatch kits use black end caps facing the tyres.
                tex[end] = (3860,3350)
        elif o.name in ('plate','roofvent_in','handles'):
            tex[:] = (3860,3350)
        tex[:, 0] /= 4096
        tex[:, 1] = 1-tex[:, 1]/4096
    uv.foreach_set('uv',tex.ravel())

with (OUT / f'{id}.json').open('w') as f:
    json.dump(s,f,indent=1)

out = Path('.cache/car').resolve()
out.mkdir(parents=True,exist_ok=True)
glb = str(out / f'{id}.glb')
objects = {o.name:o for o in bpy.data.objects}
print('KIT',id,len(objects),'nose',shop.front,'tail',shop.rear,'wing',s['heightWing'],flush=True)
apply_light(objects)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=glb, use_selection=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_materials='EXPORT', export_yup=True)
slim(glb)
print('Exported',glb)
