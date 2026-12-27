"""Re-cut a bare platform, install the circuit kit, transfer AO and export a named GLB.
blender -b -t 2 -P tools/car/street/build.py -- 70
"""
import sys, json
from pathlib import Path
import bpy, bmesh
import numpy as np
from mathutils.bvhtree import BVHTree

lib = Path(__file__).resolve().parents[2] / 'blender'
sys.path[:0] = [str(Path(__file__).parent), str(lib), str(lib / 'oroshi'), str(Path('.cache/street/python').resolve())]
from styles import KITS, BUILDS, OUT
from carlib import add, box, cat, extrude, lathe, tube
from export_ import HUB, LOOSE
from scipy.spatial import cKDTree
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

# Existing panels keep their occlusion in local coordinates. The new aero
# components receive an underside gradient, darkest near the ground.
baked = np.fromfile(f'.cache/street/{source}.ao', dtype='f').reshape(-1,4)
light = cKDTree(baked[:, :3])

def shade(me, values):
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    rgba = np.ones((len(values), 4), 'f')
    rgba[:, :3] = values[:, None]
    a.data.foreach_set('color', rgba.ravel())
    me.color_attributes.active_color = a

def change(o):
    """Lower the glasshouse and widen both tracks. Stretch panel, glass and
    cabin in the same frame so seams and cut-outs remain aligned."""
    me = o.data
    xyz = np.empty((len(me.vertices), 3), 'f')
    me.vertices.foreach_get('co', xyz.ravel())
    shade(me, baked[light.query(xyz[:, [0,2,1]] * [1,1,-1])[1], 3])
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
remove = {'panel_words', 'flap_words', 'boot_lip', 'helmR', 'suitR', 'bootsR', 'glovesR', 'rim', 'splitter', 'struts'}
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
    change(o)

body = bpy.data.objects['body']
tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
nose, tail = -body.bound_box[0][1], -body.bound_box[6][1]

def top(x, y, fallback):
    hit = tree.ray_cast((y, -x, 2), (0, 0, -1))[0]
    return hit[2] if hit and hit[2] > .62 else fallback

def face(y, z, fallback):
    hit = tree.ray_cast((y, -4, z), (0, 1, 0))[0]
    return -hit[1] if hit and -hit[1] > wb+.2 else fallback

def plate(points, z, thick, bevel=.004):
    return extrude(points, -z-thick, -z, bevel, 'xy')

# A swept, upturned splitter, a painted air dam between the lip and bumper,
# two tension struts, paired canards and a kick-up ahead of each rear wheel.
p = np.array([(face(y, .31, nose - .23*(y/half)**4), y) for y in np.linspace(0, half*.94, 21)])
p[:, 0] = np.maximum.accumulate(p[::-1, 0])[::-1]
p[:, 0] = np.interp(p[:, 1], p[::4,1], p[::4,0])
depth = .063 + b['splitter'] * .149
p[:, 0] += depth
p[-1, 0] = min(p[-1, 0], nose-.092)
p = np.vstack([p, (max(wb + .43, nose-.39), half*.991)])
z = .116
positive = np.vstack([p, [wb+.385, half*.94], [wb+.39, 0]])
add('blade', plate(positive, z, .026).both(), 'carbon')
add('lip', tube([(x-.013, y, z+.026) for x,y in p], .008, 7).both(), 'paint')
dam = [(x-.065, y*.986) for x,y in p] + [(x-.172, y*.955) for x,y in p[::-1]]
add('airdam', plate(dam, z+.025, .095, .009).both(), 'paint')
r = p[11]
add('ties', tube([(r[0]-.01,r[1],z+.017), (r[0]-.196,r[1]-.042,.355)], .007, 10).both(), 'steel')
if k.aero in ('gt', 'whale', 'pedestal') or k.mark == 'MIZUCHI':
    fin = [(nose-.50, half*.895), (nose-.41, half*1.005), (nose-.09,half*.950), (nose+.015,half*.74), (nose-.29,half*.61)]
    add('diveplanes', cat(*(plate(fin, .223+i*.088, .014).move(x=-.12*i) for i in range(2 if k.aero=='gt' or k.mark=='MIZUCHI' else 1))).both(), 'carbon')

a = wb-.404
skirt = [(-a,.14), (a,.14), (a,.246), (a-.116,.224), (-a+.32,.227), (-a,.303)]
add('skirt', extrude(skirt, half-.245, half-.036, .01).both(), 'paint')
add('floor_edge', extrude([(-a,.122),(a,.122),(a,.146),(-a+.23,.146),(-a,.210)],half-.12, half+.007,.004).both(),'carbon')
add('kick', extrude([(-a,.13), (-a+.24,.14), (-a,.288)], half-.05, half-.018,.004).both(),'black_gloss')
# A diffuser with a rising floor, vanes, and a narrow painted lower edge.
d = tail-.021
diff = [(d,.17),(-wb-.30,.126),(-wb-.30,.22),(d+.1,.274),(d,.265)]
add('valance', extrude(diff,-half*.79,half*.79,.008), 'carbon')
vane = [(d-.039,.108),(d+.29,.113),(-wb-.35,.15),(d,.213)]
add('diffuser', cat(*(extrude(vane, side-.007,side+.007,.003) for side in np.linspace(.165,.68,3))).both(),'black_gloss')
add('diffuser_edge', box(d-.002,0,.195,.015,half*1.55,.018,.004), 'paint')

# A different amount of camber, rake, span, chord and rise for each body.
# Cast down onto the boot lid or hatch to pick up the actual mounting surface.
hatch = n in (74,81,82,83,84)
x = tail + (.385 if hatch else .219)
feet = min(k.span-.13, .57) if k.aero == 'bridge' else .43
base = top(x, feet, s['height']-.09 if hatch else .91)
h = max(base, height(s['height'])-.072 if hatch else base) + k.height
aft, front = x-.106-k.chord*.45, x-.106+k.chord*.55
if hatch:
    aft -= .09
    front -= .09
profile = [(aft, h+.036), (aft+.018,h+.018), (front-.063,h-.025), (front-.019,h-.019), (front,h-.006), (front-.023,h+.005), (front-.105,h+.013)]
add('aerofoil', extrude(profile, -k.span, k.span,.005), 'carbon' if k.aero in ('gt','whale') else 'paint')
if k.aero == 'gt':
    cheek = [(aft-.049,h+.141),(aft-.036,h-.049),(front-.031,h-.069),(front+.036,h-.018),(front-.027,h+.057)]
    add('endplates', extrude(cheek,k.span-.006,k.span+.009,.004).both(), 'paint')
    add('gurney', box(aft+.008,0,h+.044,.014,2*k.span,.029,.004),'black_gloss')
    add('bolts_aero',cat(*(tube([(u,k.span+.004,v),(u,k.span+.016,v)],.008,8) for u,v in [(aft+.03,h+.019),(front-.04,h-.006)])).both(),'steel')
if k.aero in ('duck','whale'):
    add('tail_ramp', extrude([(aft+.006,h+.022),(x-.086,base-.12),(x+.118,base-.076),(front-.014,h-.014)],-.90*k.span,.90*k.span,.012),'paint')
else:
    rail = [(x-.098,base-.14), (x+.061,base-.14), (front-.034,h-.001), (aft+.039,h+.021)]
    add('pylons',extrude(rail,feet-.02,feet+.02,.006).both(), 'carbon' if k.aero=='gt' else 'paint')

# Deep-dish wheels. Each rim is spun once around the hub by the renderer.
rim = s['tyreWidth']*wide/2
edge = .219 if n in (72,76,77,80,81) else .204
barrel = lathe([(edge-.014,-rim*.77),(edge-.004,-rim*.79),(edge+.010,-rim*.69),(edge+.010,rim*.92),(edge+.006,rim),(edge-.007,rim),(edge-.012,rim-.005),(edge-.014,-rim*.77)],48)
hub = lathe([(.005,.051),(.054,.053),(.063,.071),(.062,.089),(.052,.094),(.005,.094)],30)
blade = extrude([(.035,-.021),(.052,.017),(edge-.015,.029),(edge,.026),(edge,-.008),(.13,-.007)],.063,.089,.005)
sweep = 1 if n%2 else -1
blades = [blade.rot('y',i*360/k.spokes+sweep*9) for i in range(k.spokes)]
add('rim',cat(barrel,hub,*blades),'street_alloy')
def linear(hx):
    return [round((int(hx[i:i+2],16)/255)**2.2,4) for i in (0,2,4)]
s['materials']['street_alloy'] = dict(color=linear(k.rim), roughness=.24, metalness=.76)

# Re-project the paint by panel normal onto five orthographic drawings. Work per
# face corner so that no triangle can interpolate across a row of the atlas.
for o in bpy.data.objects:
    me = o.data
    if not len(me.vertices):
        continue
    mat = me.materials[0].name
    if mat not in ('paint','helmet'):
        continue
    uv = me.uv_layers.active.data
    tex = np.empty((len(uv),2),'f')
    if mat == 'helmet':
        uv.foreach_get('uv',tex.ravel())
        tex[:, 0] = (3472+tex[:,0]*608)/4096
        tex[:, 1] = (20+tex[:,1]*608)/4096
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
        tex[:,0] = 2048 - np.sign(y)*x*700
        tex[:,1] = np.where(y>0, 1000, 2000) - z*570
        top_view = ax==2
        tex[top_view,0] = 2048 - x[top_view]*700
        tex[top_view,1] = 2710-y[top_view]*590
        end = ax==1
        tex[end,0] = np.where(x[end]>0, 870+740*y[end], 2570-740*y[end])
        tex[end,1] = 4050-z[end]*490
        if o.name in ('lip','diffuser_edge','endplates'):
            tex[:] = (3670, 3350)
        elif o.name in ('sunstrip','plates','plate','roofvent_in'):
            tex[:] = (3860,3350)
        tex[:, 0] /= 4096
        tex[:, 1] = 1-tex[:, 1]/4096
    uv.foreach_set('uv',tex.ravel())

def point(v):
    x,y,z = v
    return [round(float(x*wide),5), round(float(height(y)),5), round(float(z*long),5)]
for key in ('tailpipes','headlamps','touch','lower','cabin'):
    if key in s: s[key] = [point(v) for v in s[key]]
for key in ('shoulder','eye','bonnetCam'):
    s[key] = point(s[key])
s['steering']['at'] = point(s['steering']['at'])
s['wipers'] = [[x*wide,float(height(y)),l*long] for x,y,l in s['wipers']]
s.update(id=id, wheelbase=b['wheelbase'], width=2*half, length=s['length']*long+depth, height=float(height(s['height'])), trackF=s['trackF']*wide, trackR=s['trackR']*wide, tyreWidth=s['tyreWidth']*wide, heightWing=round(h+(.141 if k.aero=='gt' else .043),4), pods=[], arches={'front':wb,'rear':-wb})
if 'glass' in s:
    for key,v in s['glass']['wind'].items(): s['glass']['wind'][key]=float(height(v))
with (OUT / f'{id}.json').open('w') as f:
    json.dump(s,f,indent=1)

out = Path('.cache/car').resolve()
out.mkdir(parents=True,exist_ok=True)
glb = str(out / f'{id}.glb')
objects = {o.name:o for o in bpy.data.objects}
print('KIT',id,len(objects),'nose',nose,'tail',tail,'deck',base,'blade',h,flush=True)
for o in objects.values():
    me = o.data
    if not me.color_attributes:
        shade(me, np.array([min(1.0, .74 + v.normal.z * .19 + min(.12, v.co.z*.21)) for v in me.vertices]))
    me.validate()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=glb, use_selection=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_materials='EXPORT', export_yup=True)
slim(glb)
print('Exported',glb)
