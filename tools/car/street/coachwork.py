"""Assemble a new shell and the reusable mechanical and driver assemblies.

No donor exterior vertices enter the new model. Each car has its own drawing
in models/carNN.py. The workshop receives the wheels and cockpit in metres.
"""
import json
import sys
import importlib
import numpy as np
from mesh import unit, fade, Mesh


def unfold(q):
    xy = q.astype(float)/32767
    z = 1-np.abs(xy).sum(axis=1, keepdims=True)
    return unit(np.column_stack([xy+np.sign(xy)*np.minimum(z, 0), z]))


def fold(v):
    p = v/np.maximum(np.abs(v).sum(axis=1, keepdims=True), 1e-12)
    xy = p[:, :2]
    return np.rint(32767*np.where(p[:, 2:] < 0, (1-abs(xy[:, ::-1]))*np.where(xy < 0, -1, 1), xy))


class Car:
    def __init__(self, stream):
        data = json.loads(stream.readline())
        self.h, self.s = h, s = data['header'], data['shape']
        self.n = int(s['id'][3:])
        self.material = {k:i for i,k in enumerate(data['MATERIALS'])}
        self.bone, self.flag = data['BONE'], data['FLAG']
        raw = np.frombuffer(stream.read(h['points']*20),'u1').reshape(-1,20)
        faces = [np.frombuffer(stream.read(n*4),'<u4').reshape(-1,3) for n in h['lists']]
        p = raw.view('<u2')[:,:3]/65535*(np.array(h['hi'])-h['lo'])+h['lo']
        x,y,z = p.T
        bone,mat = raw[:,18],raw[:,17]
        # Retain wheels, uprights, driver, seats and functional controls only.
        rig = (bone!=0) & (bone!=self.bone['popups'])
        inside = ((raw[:,19] & self.flag['inside'])!=0)
        remove = [self.material[k] for k in ('paint','lining','cage','glass_front','mirror')]
        if 'shell' in h['own']:
            remove.append(len(self.material)+2*h['own'].index('shell'))
        cab = inside & ~np.isin(mat,remove) & (abs(x)<.697) & (z>-.95) & (z<.795)
        # Discard the old windscreen banner backing and overhead mirror
        # fittings. They belong to the now discarded passenger cell.
        overhead = np.isin(mat,[self.material['black_plastic'],self.material['alu']])
        # The timing pod on a high dashboard can reach the same height
        # as the old mirror stem. Keep its surround with the display.
        screen = mat==self.material['trip']
        clock = screen.copy()
        if screen.any():
            mid = p[screen].mean(0)
            clock |= (mat==self.material['black_plastic']) & np.all(
                abs(p-mid)<[.115,.096,.112],axis=1)
        cab &= ~(overhead & (y>.995) & (z>-.015) & ~clock)
        # The old door tops on the mid-engine hatch were part of the
        # dashboard mesh. The new door cards replace both side strips.
        if self.n==83:
            cab &= ~((abs(x)>.575) & (mat==self.material['dash']))
        cab &= (y<1.145) | (z<-.03)
        take = rig | cab
        indices = np.cumsum(take)-1
        self.lists = [indices[f[take[f].all(1)]] for f in faces]
        self.timer = clock[take]
        self.raw = raw[take].copy()
        self.p = p[take]
        self.norm = unfold(self.raw.view('<i2')[:,4:6])
        self.extra = []
        self.mesh = Mesh(self)

    def seat(self,height,header,cowl,belt,foot,bow=135,crown=63,eye_drop=218,pad_back=47,seat_z=None):
        # The driver sits lower in the road buckets. Hands and steering
        # wheel are in local space and are placed by the renderer.
        s = self.s
        height,header,cowl,belt,foot,bow,crown,eye_drop = np.array([height,header,cowl,belt,foot,bow,crown,eye_drop])/1000
        b = self.raw[:,18]
        shift = height-eye_drop-s['eye'][1]
        fore = min(.034,header+.175) if seat_z is None else seat_z*.001-s['eye'][2]
        self.p[(b==0)|(b==self.bone['head'])] += [0,shift,fore]
        # The retained electronics must sit below the new windscreen.
        # Move the pod and its display together, then trim the leading
        # edge of the dash and pad the seats under the roof rails.
        x,y,z = self.p.T
        # Use a short damper and spring in the shallow road-car towers.
        # The rally-length struts otherwise pierce several bonnets under
        # load. Leave brakes, hubs and the contact radius unchanged.
        spring = (b==self.bone['hub']) & (y>.172)
        if spring.any():
            factor = min(1.,.103/(y[spring].max()-.172))
            y[spring] = .172+(y[spring]-.172)*factor
            self.norm[spring,1] /= factor
            self.norm[spring] = unit(self.norm[spring])
        static = b==self.bone['body']
        y[static] = np.minimum(y[static],height-.081-.079*fade(.465,.675,abs(x[static])))
        pad = static & (z>0) & (y>belt-.075)
        t = np.clip((y[pad]-belt)/(height-belt-crown),0,1)
        glass = cowl+(header-cowl)*t+bow*(1-(abs(x[pad])/foot)**2)*(1-.55*t)
        z[pad] = np.minimum(z[pad]-pad_back*.001,glass-.058)
        if self.n in (79,82,86):
            # Put the bottom spoke at six o'clock. The rim, top marker,
            # emblem and both animated hands keep their original axes.
            mat = self.raw[:,17]
            radius = np.hypot(x,y)
            wheel = b==self.bone['steer']
            spokes = wheel & (mat==self.material['black_gloss'])
            # Pair the lower fixings on the vertical spoke. The upper
            # two already straddle the hub on the 30-degree arms.
            bolts = wheel & ~spokes & (radius>.048) & (radius<.09) & (y<0)
            x[bolts] -= .021*np.sign(x[bolts])
            y[bolts] -= .006
            ca,sa = np.cos(-np.pi/6),np.sin(-np.pi/6)
            turn = np.array([[ca,sa],[-sa,ca]])
            self.p[spokes,:2] = self.p[spokes,:2]@turn
            self.norm[spokes,:2] = self.norm[spokes,:2]@turn
        inset = {71:.006,78:.017,80:.005,81:.005,82:.006,87:.013}.get(self.n)
        if inset:
            ids = np.where(self.raw[:,17]==self.material['gauge'])[0]
            panel = self.p[ids]
            center = panel.mean(0)
            order = np.argsort(np.arctan2(panel[:,1]-center[1],panel[:,0]-center[0]))
            rim = panel[np.r_[order,order[0]]]
            lip = rim-[0,0,inset]
            self.mesh.grid(1000*np.stack([rim,lip,center+(lip-center)*[1.04,1.08,1.0]],1),
                                'black_plastic',inside=True,shade=87)
            self.p[ids,2] -= inset
        if self.n in (72,80):
            # Leave clearance behind the shallow steering boss. The gauge
            # and physical dial cluster have separate material assignments.
            dash = static & (self.raw[:,17]==self.material['dash']) & (z>.025)
            z[dash] = np.maximum(.473,z[dash])
        # Driver helmet, visible forearms and steering pivot retain the
        # same relative placement in the re-seated cockpit.
        for v in [s['eye'],s['shoulder'],s['steering']['at']]:
            v[1] = round(v[1]+shift,5)
            v[2] = round(v[2]+fore,5)

    def save(self, stream):
        p, norm, raw = self.p, self.norm, self.raw
        if self.extra:
            p, norm, raw = (np.concatenate([base, *items]) for base,items in
                            zip((p,norm,raw),zip(*self.extra)))
        if not (np.isfinite(p).all() and np.isfinite(norm).all()):
            raise ValueError('Non-finite mesh')
        used = np.zeros(len(p),bool)
        for faces in self.lists:
            used[faces] = True
        index = (np.cumsum(used)-1).astype('<u4')
        p, norm, raw = p[used], norm[used], raw[used]
        lo, hi = p.min(axis=0), p.max(axis=0)
        raw.view('<u2')[:,:3] = np.rint((p-lo)/(hi-lo)*65535)
        raw.view('<i2')[:,4:6] = fold(norm)
        # Coincident points may appear at a fillet pole after quantising.
        # Drop collapsed triangles before simplifying the detail levels.
        q = raw.view('<u2')[:,:3].astype(np.int64)
        lists = []
        for faces in self.lists:
            ids = index[faces]
            a,b,c = (q[col] for col in ids.T)
            lists.append(ids[np.any(np.cross(b-a,c-a),axis=1)])
        self.h.update(points=len(p), lists=[a.size for a in lists], lo=lo.tolist(), hi=hi.tolist())
        stream.write((json.dumps(dict(header=self.h,shape=self.s))+'\n').encode())
        stream.write(raw.tobytes())
        for faces in lists:
            stream.write(faces.tobytes())


if __name__ == '__main__':
    car = Car(sys.stdin.buffer)
    importlib.import_module('models.'+car.s['id']).build(car)
    car.mesh.close()
    car.save(sys.stdout.buffer)
