import * as THREE from 'three/webgpu';
import type { CarSet } from './carstore.ts';
import { BONE, MATERIALS, TITANIUM } from './carparts.ts';
import type { StreetLook } from './custom.ts';

type Shell = Pick<CarSet, 'front' | 'pack' | 'shape'>;
type Point = [number, number, number];
type Path = Point[];
const tau = Math.PI * 2;
const rows = <T>(n: number, f: (t: number) => T) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();

/** Batch the kit into the same shading and bone format as the packed
 * shell. Floating-point positions allow extensions beyond its original box. */
class Parts {
  pos: number[] = []; normal: number[] = []; info: number[] = []; indices: number[] = [];
  bone = BONE.body;
  constructor(readonly car: Shell) {}
  grid(material: string, lines: Path[], shade = 231): void {
    const { lo, hi } = this.car.pack, m = material === 'titanium' ? TITANIUM : MATERIALS.indexOf(material);
    for (let i = 1; i < lines.length; i++) for (let j = 1; j < lines[i].length; j++) {
      const p = lines[i - 1][j - 1], q = lines[i][j - 1], r = lines[i][j], s = lines[i - 1][j];
      v.fromArray(p); a.fromArray(q).sub(v); b.fromArray(s).sub(v); a.cross(b);
      if (a.lengthSq() < 1e-18) a.fromArray(r).sub(v).cross(b);
      a.divideScalar(a.manhattanLength() || 1);
      const x = a.z < 0 ? (1 - Math.abs(a.y)) * (a.x < 0 ? -1 : 1) : a.x;
      const y = a.z < 0 ? (1 - Math.abs(a.x)) * (a.y < 0 ? -1 : 1) : a.y;
      const h = this.pos.length / 4;
      for (const pt of [p, q, r, s]) {
        for (let k = 0; k < 3; k++) this.pos.push((pt[k] - lo[k]) / (hi[k] - lo[k]));
        this.pos.push(0); this.info.push(shade, m, this.bone, 0); this.normal.push(x, y);
      }
      this.indices.push(h, h + 1, h + 2, h, h + 2, h + 3);
    }
  }
  box(m: string, center: Point, size: Point, lean = 0): void {
    const line = (k: number) => [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,z]): Point =>
      [center[0]+x*size[0]/2, center[1]+k*size[1]/2, center[2]+z*size[2]/2+k*lean/2]);
    const lo = line(-1), hi = line(1);
    this.grid(m, [lo, hi]);
    for (const l of [lo, hi]) this.grid(m, [[l[0], l[1]], [l[3], l[2]]]);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 4));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 2));
    g.setAttribute('info', new THREE.Uint8BufferAttribute(this.info, 4, true));
    g.setAttribute('tex', new THREE.BufferAttribute(new Uint16Array(this.normal.length), 2, true));
    g.setIndex(this.indices); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
    return g;
  }
}

function wheels(p: Parts, kind: number): void {
  const { tyreWidth, id } = p.car.shape;
  // Bead sizes match mechanics.py. The coupe castings, pressed hatch
  // wheels and deep-dish muscle wheels use different factory sections.
  const [inch, spokes, width, sweep, dish] = ({
    car70: [16,6,20,6,3], car71: [17,5,28,0,3], car72: [18,10,14,0,6],
    car73: [16,7,23,14,4], car74: [17,5,29,18,4], car75: [17,5,31,0,10],
    car76: [17,6,25,0,13], car77: [18,5,34,11,7], car78: [16,12,13,0,15],
    car79: [16,5,26,0,14], car80: [18,5,35,7,7], car81: [17,6,23,9,4],
    car82: [16,8,21,0,4], car83: [16,6,21,23,3], car84: [17,10,14,9,3],
    car86: [15,8,17,0,11], car87: [18,6,23,0,6], car88: [18,5,31,5,5],
  } as Record<string, number[]>)[id];
  const R = inch * .0127 + .006, lip = tyreWidth / 2 - .003, hub = lip - .024;
  const count = [spokes,5,6,10,12][kind], finish = 'gold_w';
  for (let i = 0; i < 4; i++) {
    p.bone = BONE.spin + i;
    const ring = (mat: string, profile: number[][], n = 48) => p.grid(mat, rows(n, t =>
      profile.map(([x, r]): Point => [x, r * Math.cos(t * tau), r * Math.sin(t * tau)])));
    ring('steel', [[-lip*.94,R-.006], [lip-.01,R], [lip-.005,R-.015], [-lip*.94,R-.015]]);
    ring(kind || dish>=10 ? 'chrome' : finish, [[lip-.01,R],[lip,R+.002],[lip+.002,R-.006],[lip-.012,R-.017]]);
    ring(finish, [[.04,.046],[hub,.071],[hub+.009,.064],[hub+.01,0]], 24);
    ring('black_gloss', [[hub+.011,.031],[hub+.015,.026],[hub+.015,0]], 20);
    ring('chrome', [[hub+.016,.021],[hub+.016,.018]], 20);
    for (let j = 0; j < 5; j++) p.grid('steel', rows(6,t => {
      const y = Math.cos(tau*j/5)*.045, z = Math.sin(tau*j/5)*.045;
      return [[hub+.009,.009],[hub+.017,.008],[hub+.018,0]].map(([x,r]):Point => [x, y+r*Math.cos(t*tau), z+r*Math.sin(t*tau)]);
    }));
    for (let j = 0; j < count; j++) for (const fork of kind === 2 || kind === 3 ? [-1,1] : [0]) {
      const angle = j*tau/count, c = Math.cos(angle), s = Math.sin(angle);
      const spoke = (t: number): Path => {
        const d = .052 + (R - .061) * t;
        const w = [width*.001,.033,.011,.007,.018][kind] * (kind ? 1 - t * .24 : 1 + .46*t);
        const offset = !kind ? sweep*t*t*.001 : kind === 4 ? .057*t*t : fork * (kind === 3 ? .073*t : .036*t*t);
        const x = hub + .007 + t*.008 + Math.sin(t*Math.PI)*(kind ? .009 : .007-dish*.001);
        return [[-.9,0],[.9,0],[1,-.004],[1,-.024],[-1,-.024],[-1,-.004],[-.9,0]].map(([k,h]):Point =>
          [x+h,c*d-s*(offset+k*w),s*d+c*(offset+k*w)]);
      };
      p.grid(finish, rows(4, spoke));
    }
  }
  p.bone = BONE.body;
}

export function factoryWheels(car: Shell): THREE.BufferGeometry {
  const p = new Parts(car);
  wheels(p, 0);
  return p.build();
}

/** Adjacent factory pipes exit one bumper cutout. Treat them as a bank
 * so a twin conversion yields two outlets per cutout, even on a quad. */
export function outlets(anchors: Path, twin: boolean) {
  const banks: Path[] = [];
  for (const point of [...anchors].sort((a,b) => a[0]-b[0])) {
    const bank = banks.at(-1);
    if (bank && point[0]-bank[0][0] < .17) bank.push(point);
    else banks.push([point]);
  }
  return banks.flatMap(bank => {
    const [x,y,z] = bank[0], half = (bank.at(-1)![0]-x)/2;
    const gap = Math.max(.051, half);
    return (twin ? [-gap, gap] : [0]).map(offset => ({
      x: x + half + offset, y, z, r: twin ? .046 : .067,
      width: twin ? .046 : .067 + half*.63,
    }));
  });
}

/** Sample the real panels once per car. All mounting heights are in
 * body coordinates, including when a setup changes ride height. */
export class Fitting {
  private panels: Path = [];
  private tops: Path = [];
  constructor(private car: Shell) {
    const { lo, hi } = car.pack, pos = car.front.getAttribute('position'), info = car.front.getAttribute('info');
    for (let i = 0; i < pos.count; i++) {
      const m = info.array[4*i+1];
      if (info.array[4*i+2] !== 0 || !(m === 0 || m === 2 || m === 12 || m === 33)) continue;
      const x = pos.getX(i)*(hi[0]-lo[0])+lo[0], y = pos.getY(i)*(hi[1]-lo[1])+lo[1], z = pos.getZ(i)*(hi[2]-lo[2])+lo[2];
      if (x < -.001) continue;
      if (y > .45 && x < .70) this.tops.push([Math.abs(x),y,z]);
      if (!m && y < .9) this.panels.push([Math.abs(x), y, z]);
    }
  }
  private above(x: number, z: number): number {
    let best = 0;
    for (const [px,y,pz] of this.tops) best = Math.max(best, y - .78 * Math.sqrt((px-Math.abs(x))**2+(pz-z)**2));
    return best;
  }
  make(look: Partial<StreetLook>): THREE.BufferGeometry {
    const p = new Parts(this.car), s = this.car.shape;
    wheels(p, look.rims || 0);
    if (look.spoiler) {
      const type = look.spoiler, hatch = ['car82','car83'].includes(s.id);
      const z = hatch ? -1.02 : -s.length/2 + .32, x = hatch ? .49 : .55, base = this.above(x,z);
      const h = Math.max(this.above(0,z-.1),base) + [0,.117,.26,.34][type];
      const width = s.width * [.4,.38,.45,.48][type], mat = type === 1 ? 'paint' : 'carbon';
      for (const side of [-1,1]) {
        p.box('black_plastic',[x*side,base-.009,z],[.089,.075,.19]);
        p.box(type===1 ? 'paint' : 'black_gloss',[x*side,(h+base)/2-.02,z-.077],[type===1?.066:.029,h-base+.057,.134],-.154);
        if (type>1) {
          p.box('paint',[side*width,h-(type===3?.061:0),z-.176],[.017,type===3?.228:.143,.249],.061);
          for (const offset of [-.04,.056]) p.box('steel',[side*(width+.009),h,z-.14+offset],[.005,.014,.014]);
        }
      }
      for (const drop of type===3 ? [0,.126] : [0]) {
        p.grid(mat, rows(32, t => {
          const u=t*2-1;
          return [[-.098,.019],[-.082,.025],[.06,.006],[.101,-.008],[.088,-.019],[-.08,-.009],[-.098,.019]].map(([d,y]): Point =>
            [u*width,h+y-drop-.014*u*u,z-.173+d+.043*u*u]);
        }));
      }
    }
    for (const [roof, kind] of [[false,look.hood],[true,look.roof]] as const) {
      if (!kind) continue;
      const twin = roof ? kind===2 : kind!==2, length = roof ? .37 : .51;
      const z = roof ? -.27 : s.wheelbase*.54, w = twin ? .116 : .211;
      const material = kind===3 ? 'carbon' : 'paint';
      for (const x of twin ? [-.256,.256] : [0]) {
        const form = rows(9, t => {
          const at = z+(t-.5)*length, y = this.above(x,at), rise = (.026+.079*t)*(twin?.71:1);
          return [[-1,-.086],[-1,.012],[-.83,rise-.009],[-.71,rise],[.71,rise],[.83,rise-.009],[1,.012],[1,-.086]].map(([k,d]): Point => [x+k*w*(.64+.36*t),y+d,at]);
        });
        p.grid(material,form);
        const face = form.at(-1)!;
        p.grid('lamp_black', [face,face.map(([x,y,z])=>[x,y-.1,z-.012])],72);
        for (const d of [.017,.032,.047]) p.box('steel',[x,face[3][1]-d,face[3][2]+.002],[1.45*w,.004,.014]);
        if (twin && !roof) for (const row of form.slice(4,8))
          p.box('black_gloss',[x,row[3][1]+.001,row[3][2]],[w*1.04,.012,.026]);
      }
    }
    this.lower(p,look);
    return p.build();
  }
  private lower(p: Parts, look: Partial<StreetLook>): void {
    const s = this.car.shape, axle = s.wheelbase/2, R = s.tyreRadius, W = s.width/2;
    for (const side of [-1,1]) {
      if (look.skirts) {
        const kind = look.skirts, w = kind===3?.066:.036;
        p.grid(kind===2?'carbon':'paint',rows(26,t => {
          const z=(t*2-1)*(axle-R-.059), end = Math.pow(2*t-1,6);
          let x = W-.127;
          for (const [px,y,pz] of this.panels) if (Math.abs(pz-z)<.102 && y<.39) x=Math.max(x,px);
          return [[-.088,.221],[.006,.189+.075*end],[w,.121+.019*end],[w,.097],[-.102,.099],[-.088,.221]].map(([d,y]):Point => [(x+d)*side,y,z]);
        }));
        if (kind===3) p.box('carbon',[side*(W-.022),.093,0],[.156,.027,2*(axle-R-.06)]);
      }
      if (look.arches) for (const z of [-axle,axle]) {
        const r = R+.032;
        const path = rows(38,t => {
          const theta = -.36 + (Math.PI+.72)*t, c = Math.cos(theta), k = Math.sin(theta);
          const y = R + k*r, at = z + r*c;
          let x=W-.087;
          for (const [px,py,pz] of this.panels) if (Math.abs(pz-at)<.09 && Math.abs(py-y)<.11) x=Math.max(x,px);
          const flare=.062*(.45+.55*Math.sin(t*Math.PI));
          return [[-.1,0],[flare-.016,0],[flare,.018],[flare-.012,.048],[-.082,.088]].map(([d,h]):Point => [(x+d)*side,y+k*h,at+c*h]);
        });
        p.grid(look.arches===2?'carbon':'paint',path);
      }
    }
    for (const sign of [-1,1]) {
      const kind = sign===1 ? look.front : look.rear;
      if (!kind) continue;
      const shape = rows(42,t => {
        const x = (2*t-1)*(W-.068);
        let edge = axle+R+.04, bottom = .30;
        for (const [px,y,z] of this.panels) if (Math.abs(px-Math.abs(x))<.055 && y<.47 && z*sign>axle+R) {
          edge=Math.max(edge,z*sign); bottom=Math.min(bottom,y);
        }
        const tip = Math.pow(2*t-1,10);
        const base = Math.max(.078, Math.min(.152, bottom-.045))+.029*tip;
        const d = [0,.038,.089,.092][kind]*(sign===1?1:.62)-.078*tip;
        const rise = kind===3 ? .105 : kind===2 ? .035 : .067;
        const top = sign===1 ? base+rise : Math.max(bottom+.024,base+.044);
        return [[-.173,top],[-.028,top],[.009,base+.046],[d-.009,base+.029],[d,base+.019],[d-.006,base],[-.17,base],[-.173,top]].map(([offset,y]):Point=>[x,y,sign*(edge+offset)]);
      });
      const mat = kind===2 || (kind===3 && sign<0) ? 'carbon':'paint';
      p.grid(mat,shape);
      for (const l of [shape[0],shape.at(-1)!]) p.grid(mat,[[l[0],l[1],l[2],l[3]],[l[6],l[5],l[4],l[4]]]);
      if (kind===3 && sign===1) p.grid('carbon',shape.map(l=>l.slice(4,6).map(([x,y,z]):Point=>[x,y,z+.003])));
      if (kind>1 && sign<0) {
        for (let i=6;i<=36;i+=kind===3?5:10) {
          const [x,y,z] = shape[i][5];
          if (s.tailpipes.some(([px])=>Math.abs(px-x)<.081)) continue;
          p.box('carbon',[x,y+.005,z+.137],[.014,.094,.316],.047);
        }
      }
      if (kind>1 && sign>0) for (const i of [4,38]) {
        const [x,y,z] = shape[i][3];
        p.box('carbon',[x,y+.05,z-.142],[.016,.134,.287],-.049);
      }
    }
    if (look.exhaust) for (const {x,y,z,r,width} of outlets(s.tailpipes,look.exhaust===3)) {
      const tip = (m:string, profile:number[][]) => p.grid(m,rows(32,t=>profile.map(([d,h]):Point=>[x+Math.cos(t*tau)*width*h,y+Math.sin(t*tau)*r*h,z-d])));
      tip('chrome',[[-.122,.88],[.032,1]]);
      tip(look.exhaust===2 ? 'titanium' : 'chrome',[[.032,1],[.088,1],[.093,.94],[.087,.87]]);
      tip('lamp_black',[[.087,.87],[.021,.83],[.018,0]]);
    }
  }
}
