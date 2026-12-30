// Run from the repository root with the project dependencies installed.
// node --import tsx tools/car/street/check-clearance.mjs 73 120 all
// node --import tsx tools/car/street/check-clearance.mjs all 120 all
// Check the lifting headlamps against the packed
// rigid body, including glass and interior. This samples both endpoints.
// Bodies use three levels of detail. Point or coplanar contact and crossings
// between samples can be missed. Check the lamps visually in the garage too.
import { readFileSync } from 'node:fs';
import { unpack } from '../../../src/render/carpack.ts';
import { MATERIALS, BONE } from '../../../src/render/carparts.ts';

const [selected = 'all', n = '120', which = 'all'] = process.argv.slice(2);
const ids = selected === 'all' ? Object.keys(JSON.parse(readFileSync('src/physics/street.json','utf8'))) :
  selected.split(',').map(id => 'car' + id.replace(/^car/, ''));
const steps = Number(n);
if (!ids.length || ids.some(id => !/^car\d+$/.test(id)) ||
    !['0','1','2','all'].includes(which) || !Number.isInteger(steps) || steps < 1) {
  throw Error('Expected: node --import tsx tools/car/street/check-clearance.mjs 73 120 all');
}

// Spatial grid over the sampled sweep, with 25 mm cells.
function visit([a,b,c], callback) {
  const i = Math.floor(Math.min(a[0],b[0],c[0])*40), I = Math.floor(Math.max(a[0],b[0],c[0])*40);
  const j = Math.floor(Math.min(a[1],b[1],c[1])*40), J = Math.floor(Math.max(a[1],b[1],c[1])*40);
  const k = Math.floor(Math.min(a[2],b[2],c[2])*40), K = Math.floor(Math.max(a[2],b[2],c[2])*40);
  for(let x=i;x<=I;x++) for(let y=j;y<=J;y++) for(let z=k;z<=K;z++) callback(x*1048576+y*1024+z);
}

// Moller-Trumbore, accepting intersections strictly inside the segment.
function hit(P,Q,[a,b,c]) {
  const ex=b[0]-a[0], ey=b[1]-a[1], ez=b[2]-a[2];
  const fx=c[0]-a[0], fy=c[1]-a[1], fz=c[2]-a[2];
  const dx=Q[0]-P[0], dy=Q[1]-P[1], dz=Q[2]-P[2];
  const hx=dy*fz-dz*fy, hy=dz*fx-dx*fz, hz=dx*fy-dy*fx;
  const det=ex*hx+ey*hy+ez*hz;
  if (Math.abs(det)<1e-14) return null;
  const tx=P[0]-a[0], ty=P[1]-a[1], tz=P[2]-a[2];
  const u=(tx*hx+ty*hy+tz*hz)/det;
  if (u<0 || u>1) return null;
  const qx=ty*ez-tz*ey, qy=tz*ex-tx*ez, qz=tx*ey-ty*ex;
  const v=(dx*qx+dy*qy+dz*qz)/det;
  if (v<0 || u+v>1) return null;
  const r=(fx*qx+fy*qy+fz*qz)/det;
  return r>1e-6 && r<1-1e-6 ? [P[0]+r*dx,P[1]+r*dy,P[2]+r*dz] : null;
}
function cross(p,q) {
  return hit(p[0],p[1],q) || hit(p[1],p[2],q) || hit(p[2],p[0],q) ||
         hit(q[0],q[1],p) || hit(q[1],q[2],p) || hit(q[2],q[0],p);
}

for (const id of ids) {
  const file='public/assets/car/'+id;
  const spec=JSON.parse(readFileSync(file+'.json','utf8'));
  if (!spec.popups) continue;
  const buf=readFileSync(file+'.car');
  const pack=await unpack(id,buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
  check(pack, BONE.popups, headlights(spec.popups));
}

function headlights({at: [,y0,z0], close}) {
  return {
    name: 'headlamps',
    angle: close,
    move([,y,z], p, c, s) {
      // The packed lamps start open and rotate about the X axis.
      p[1]=y0+c*(y-y0)-s*(z-z0);
      p[2]=z0+s*(y-y0)+c*(z-z0);
    }
  };
}

// The housing moves with the lid. A test against the fixed body alone
// cannot catch a reflector sticking through the painted top. In the shut
// pose compare vertices and face centres to the actual triangles above
// them. Allow 0.5 mm for the quantised edge shared by cover and return.
function checkLid(faces, label) {
  const covers = faces.filter(f => f.mat === 'paint' && f.single);
  if (!covers.length) throw Error(label + ' missing painted lamp covers');
  const samples = new Set();
  for (const f of faces) if (!f.single) {
    for (const p of f.p) samples.add(p);
    samples.add([0,1,2].map(k => (f.p[0][k]+f.p[1][k]+f.p[2][k])/3));
  }
  const points = [...samples];
  let over = 0, tested = 0;
  for (const {p: [a,b,c]} of covers) {
    const x0 = Math.min(a[0],b[0],c[0]), x1 = Math.max(a[0],b[0],c[0]);
    const z0 = Math.min(a[2],b[2],c[2]), z1 = Math.max(a[2],b[2],c[2]);
    const bx=b[0]-a[0], bz=b[2]-a[2], cx=c[0]-a[0], cz=c[2]-a[2];
    const det = bx*cz-bz*cx;
    if (Math.abs(det)<1e-12) continue;
    for (const p of points) {
      if (p[0]<x0 || p[0]>x1 || p[2]<z0 || p[2]>z1) continue;
      const x=p[0]-a[0], z=p[2]-a[2];
      const u=(x*cz-z*cx)/det, v=(z*bx-x*bz)/det;
      if (u<0 || v<0 || u+v>1) continue;
      const y=(1-u-v)*a[1]+u*b[1]+v*c[1];
      over = Math.max(over,p[1]-y);
      tested++;
    }
  }
  if (!tested) throw Error(label + ' no lamp geometry below the lid');
  console.log(label, tested, 'samples under closed covers, protrusion', (over*1000).toFixed(2), 'mm');
  if (over > .0005) process.exitCode = 1;
}

function check(pack, movingBone, motion) {
  const bone = i => pack.info[4*i + 2];
  function material(i) {
    const n = pack.info[4*i+1];
    return MATERIALS[n] ?? pack.own[(n - MATERIALS.length) >> 1] ?? ('material' + n);
  }

  const moving = [];
  const points = Array.from({length: pack.points}, (_, i) => {
    const b = bone(i);
    if (b !== BONE.body && b !== movingBone) return null;
    if (b === movingBone) moving.push(i);
    return [0,1,2].map(k => pack.lo[k] + pack.pos[4*i+k] * (pack.hi[k]-pack.lo[k])/65535);
  });
  if (!moving.length) throw Error('No moving vertices on ' + motion.name);
  const posed = points.map(p => p && [...p]);
  function pose(step) {
    const a=motion.angle*step/steps, c=Math.cos(a), s=Math.sin(a);
    for (const i of moving) motion.move(points[i], posed[i], c, s);
  }
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let step=0; step<=steps; step++) {
    pose(step);
    for (const i of moving) for (let k=0; k<3; k++) {
      low[k] = Math.min(low[k], posed[i][k]);
      high[k] = Math.max(high[k], posed[i][k]);
    }
  }
  const coords = p => p.map(n => Math.round(n*1000));

  for (const level of which==='all' ? [0,1,2] : [Number(which)]) {
    const lists = pack.lists, suffix=level || '';
    const bins = new Map(), active=[];
    for (const list of [lists['front'+suffix], lists['both'+suffix], lists.glass]) {
      for(let i=0;i<list.length;i+=3) {
        const first=list[i], b=bone(first);
        if (b!==movingBone && b!==BONE.body) continue;
        const p=[posed[first], posed[list[i+1]], posed[list[i+2]]];
        if (!p[1] || !p[2] || bone(list[i+1])!==b || bone(list[i+2])!==b) throw Error('Triangle spans bones');
        const f={ p, mat:material(first), seen:0 };
        if (b===movingBone) {
          f.single = list === lists['front'+suffix];
          active.push(f);
          continue;
        }
        if ([0,1,2].some(k=>p.every(v=>v[k]<low[k]) || p.every(v=>v[k]>high[k]))) continue;
        visit(p,key=>{
          if (!bins.has(key)) bins.set(key,[]);
          bins.get(key).push(f);
        });
      }
    }
    if (!active.length) throw Error('Missing active geometry at LOD '+level);
    let stamp=0;
    const rows=new Map();
    for(let step=0;step<=steps;step++) {
      pose(step);
      const hits={};
      for (const f of active) {
        stamp++;
        visit(f.p,key=>{
          const group=bins.get(key);
          if (!group) return;
          for (const g of group) {
            if (g.seen===stamp) continue;
            g.seen=stamp;
            const h=cross(f.p,g.p);
            if (!h) continue;
            const pair=(movingBone===BONE.popups ? (h[0]>0?'+X ':'-X ') : '')+f.mat+' vs '+g.mat;
            const row=rows.get(pair) ?? {pair,first:step,last:step,peak:0,poses:0,lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};
            if (!hits[pair]) row.poses++;
            hits[pair]=(hits[pair]??0)+1;
            row.last=step;
            row.peak=Math.max(row.peak,hits[pair]);
            for(let k=0;k<3;k++){
              row.lo[k]=Math.min(row.lo[k],h[k]);
              row.hi[k]=Math.max(row.hi[k],h[k]);
            }
            rows.set(pair,row);
          }
        });
      }
    }
    const label=pack.id+' '+motion.name+' LOD '+level+', '+(steps+1)+' poses';
    if (movingBone === BONE.popups) checkLid(active, label);
    const contacts=[...rows.values()];
    console.log(label,contacts.length?'CROSSING '+contacts.map(r=>r.pair).join(', '):'clear');
    if (contacts.length) {
      console.table(contacts.map(({lo,hi,first,last,...r})=>({
        ...r,firstDeg:+((motion.angle*180/Math.PI)*first/steps).toFixed(2),lastDeg:+((motion.angle*180/Math.PI)*last/steps).toFixed(2),
        mmMin:coords(lo).join(','),mmMax:coords(hi).join(',')
      })));
      process.exitCode=1;
    }
  }
}
