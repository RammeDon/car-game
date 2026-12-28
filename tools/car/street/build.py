"""Re-cut a bare platform, install the circuit kit, bake AO and export a named GLB.
blender -b -t 2 -P tools/car/street/build.py -- 70
"""
import sys, json
from pathlib import Path
import bpy, bmesh
import numpy as np

lib = Path(__file__).resolve().parents[2] / 'blender'
n = int(sys.argv[-1])
six = n in (87,88)
family = 'harlan' if six else 'causse' if n in (83,84) else 'oroshi'
sys.path[:0] = [str(Path(__file__).parent), str(lib), str(lib / family), str(Path('.cache/street/python').resolve())]
from styles import KITS, BUILDS, OUT, CREW_UV, DRIVER_UV
from mechanics import emblem, forged
from aero import Coachwork, windscreen, signboard, skirts
from forming import Press
from export_ import HUB, LOOSE
from lighting import apply_light
from glb import slim

if n in (79,86):
    import tsuru
if six:
    import sixes
id = f'car{n}'
b = BUILDS[id]
k = KITS[n]
source = b['shell']
s = json.load(open(OUT / f'car{source}.json'))
if source == 17:
    # The first car predates the JSON hull export. Its measurements live
    # directly in vehicle.ts. Use the same points as the simulator.
    import subprocess
    data = subprocess.check_output(['node','--import','tsx','--input-type=module','-e',
        "import {CAR17} from './src/physics/vehicle.ts';console.log(JSON.stringify(CAR17.body))"])
    s.update(json.loads(data))
    s['glass'] = {'wind':{'bottom':.986,'top':1.321}}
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
        if n == 74 and o.name in ('int_mirror','int_mirror_body'):
            xyz[:,1] += .066
            xyz[:,2] -= .022
        if n == 72:
            # Follow the inside of the new Kiba pillars. The old cage
            # elbows sat on the outside of the roof seam.
            if o.name == 'cage':
                upper = np.clip((xyz[:,2]-.65)/.49,0,1)
                xyz[:,0] *= 1-.08*upper
                xyz[:,2] -= .030*upper
            elif o.name == 'sills_top':
                xyz[:,0] *= .907
                xyz[:,2] -= .042
            elif o.name in ('dash','gauge_face','trip_face','switches','toggles','console'):
                xyz[:,1] += .046
                xyz[:,2] -= .058
                xyz[:,0] -= np.sign(xyz[:,0])*.055*np.clip((abs(xyz[:,0])-.52)/.205,0,1)
        if n == 74 and o.name.startswith('airbox'):
            # Replace the vertical wall behind the door with low side ducts.
            x = -xyz[:,1]
            floor = .936 - .019*(x+.65)
            xyz[:,2] = floor + (xyz[:,2]-floor)*(.40+.25*np.exp(-((x+.73)/.32)**2))
        if n == 86:
            tsuru.fastback(o.name,xyz)
            tsuru.reshape(o.name,xyz)
    me.vertices.foreach_set('co', xyz.ravel())
    me.update()

# A single driver. Remove the map light accessories, high auxiliary lamp pods,
# works decals, mud flaps and old spoilers. Keep the two seats and full cage.
strip = ('wing', 'pod_', 'note', 'badge_', 'emblem_', 'mudflap', 'roofvent', 'name_', 'spare_', 'spoiler')
remove = {'panel_words', 'flap_words', 'boot_lip', 'helmR', 'suitR', 'bootsR', 'glovesR', 'rim', 'splitter', 'struts', 'sunstrip', 'sunstrip_in',
          'canards', 'splitter_rods', 'nuts', 'tyre', 'disc', 'disc_holes', 'caliper'}
if n in (83,84):
    import rabe
    rabe.install(source)
if n == 80:
    import spuk
    spuk.install(s)
if n == 73:
    remove.update(('airbox','airbox_in','airbox_mesh'))
if n in (79,86):
    tsuru.rolled_arch()
if n == 86:
    remove.update(('head_house','head_bulb','head_reflector','head_indicator','corner_ribs','nose_shield','tail_shield','pins'))
if six:
    sixes.install(n, source, s)
# Several donors split the top of the windshield off to print a rally
# banner. Restore that part of the glass before laminating a slimmer band.
if 'sunstrip' in bpy.data.objects:
    pane = bpy.data.objects['glass_wind']
    stamp = bpy.data.objects['sunstrip']
    stamp.data.materials[0] = pane.data.materials[0]
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = pane
    pane.select_set(True)
    stamp.select_set(True)
    bpy.ops.object.join()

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
    # The outer returns of these two donor shells are exposed beyond the
    # wheel wells. Finish the hidden side of the panels as black liners.
    if (n==73 and key=='tub') or (n==81 and key=='body'):
        me=o.data
        liner=len(me.materials)
        me.materials.append(bpy.data.materials['black_plastic'])
        for face in me.polygons:
            x,y,z=face.center
            front_wall = n==73 and abs(x)>.70 and y<-.744
            rear_return = n==81 and y>1.75 and z<.322
            if front_wall or rear_return:
                face.material_index=liner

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
if n == 86:
    tsuru.lamps(shop,s)
    tsuru.panel_details(shop)
shop.badge(metal)
if n==86:
    tsuru.chin()
    tsuru.sills()
    tsuru.valance()
else:
    skirts(shop)
    shop.diffuser()
shop.exhaust()
signboard()
windscreen()

# Project the livery per triangle. All three corners use the same atlas row,
# including the ones that straddle the centreline of the bonnet or rear deck.
def project(o):
    me = o.data
    if not len(me.vertices) or o.name in ('plates','sunstrip','front_register'):
        return
    mat = me.materials[0].name
    if mat not in ('paint','helmet'):
        return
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
        if n==86 and o.name in ('body','blisters'):
            top_view &= np.repeat(np.add.reduceat(z,first)/counts>.57,counts)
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
            if o.name=='skirt' and (k.aero=='gt' or shop.hatch or shop.rebate):
                # Black end caps face the tyre cavities, including the rebate.
                tex[end] = (3860,3350)
                if shop.rebate:
                    tex[np.repeat(np.minimum.reduceat(np.abs(x), first)>wb-.435,counts)] = (3860,3350)
        elif o.name in ('plate','roofvent_in','handles'):
            tex[:] = (3860,3350)
        if o.name in ('front_panel','lamp_wings'):
            tex[:] = (50,50)
        if six and o.name in ('arch_wing','flush_latch'):
            tex[:] = (50,50)
        if n==86:
            if o.name in ('lip','bumpers','airdam','skirt','mirrors','aerofoil'):
                tex[:] = (3670,3350)
            elif o.name=='popup_lids':
                tex[:] = (50,50)
            elif o.name=='pillars':
                tex[:] = (50,50)
        tex[:, 0] /= 4096
        tex[:, 1] = 1-tex[:, 1]/4096
    uv.foreach_set('uv',tex.ravel())

# Form the panels with their graphics already registered to the shut
# lines. Fit the wing last, on the finished deck, so its plane stays true.
for o in bpy.data.objects:
    project(o)
Press(n,s).finish(bpy.data.objects,s)
shop = Coachwork(n,k,b,s)
existing = set(bpy.data.objects)
blade = tsuru.ducktail if n==86 else sixes.arch_wing if n==88 else Coachwork.wing
s['heightWing'] = round(blade(shop),4)
for o in set(bpy.data.objects)-existing:
    project(o)

# The GLB and its unformed measurements are a pair. Keep them together
# so repeated packing always starts with the same coordinates.
out = Path('.cache/car').resolve()
out.mkdir(parents=True,exist_ok=True)
with (out / f'{id}.json').open('w') as f:
    json.dump(s,f,indent=1)
glb = str(out / f'{id}.glb')
objects = {o.name:o for o in bpy.data.objects}
print('KIT',id,len(objects),'nose',shop.front,'tail',shop.rear,'wing',s['heightWing'],flush=True)
apply_light(objects)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=glb, use_selection=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_materials='EXPORT', export_yup=True)
slim(glb)
print('Exported',glb)
