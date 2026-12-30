import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BONE, FLAG, MATERIALS } from './carparts.ts';
import { stripKit } from './stock.ts';

/** One car as it comes from tools/car/pack.ts, unpacked and with all four wheels. */
export interface CarPack {
  id: string; /** Corners of the box all positions are measured in. */ lo: number[]; hi: number[]; /** Names of this car's own materials. */ own: string[];
  points: number; pos: Uint16Array; nor: Int16Array; tex: Uint16Array; /** Per point: shade 0-255, material, bone, flags. */ info: Uint8Array;
  /** Triangles seen from the front only, from both sides, glass, what throws a shadow, and what the ghost consists of. The numbered ones are simpler versions for a car a few metres (1) and many metres (2) away, see tools/car/lod.ts. */ lists: { front: Uint32Array; both: Uint32Array; glass: Uint32Array; shadow: Uint32Array; ghost: Uint32Array; front1: Uint32Array; both1: Uint32Array; front2: Uint32Array; both2: Uint32Array };
  /** Centres of the brake lamps, in metres. */ lamps: [number, number, number][];
}
interface Head { points: number; stride: number; lists: number[]; lo: number[]; hi: number[]; own: string[]; sizes: number[]; /** Lengths of the simpler lists: near, far, shadow. */ more?: number[] }

/** Unpacks a file. Runs in a worker, so that nothing in the picture waits for it. */
export async function unpack(id: string, buf: ArrayBuffer): Promise<CarPack> {
  await MeshoptDecoder.ready; if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'GCAR') throw new Error(`${id}.car is no car`); const n0 = new DataView(buf).getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n0))) as Head; let at = 8 + n0; const chunk = (i: number): Uint8Array => { const c = new Uint8Array(buf, at, h.sizes[i]); at += h.sizes[i]; return c; };
  const raw = new Uint8Array(h.points * h.stride); MeshoptDecoder.decodeVertexBuffer(raw, h.points, h.stride, chunk(0)); const lists = [...h.lists, ...h.more ?? []].map((n, i) => { const a = new Uint32Array(n); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(a.buffer), n, 4, chunk(i + 1)); return a; });
  stripKit(id, raw, lists, h.lo, h.hi);
  // The file holds one wheel. Its points are written three times more, each hanging on a wheel of its own; what is fixed on the right side is mirrored, so its triangles turn round
  const u16 = new Uint16Array(raw.buffer), i16 = new Int16Array(raw.buffer), wheel: number[] = [], again = new Int32Array(h.points).fill(-1); for (let i = 0; i < h.points; i++) if (raw[i * 20 + 18] === BONE.spin || raw[i * 20 + 18] === BONE.hub) { again[i] = wheel.length; wheel.push(i); }
  const N = h.points + wheel.length * 3, pos = new Uint16Array(N * 4), nor = new Int16Array(N * 2), tex = new Uint16Array(N * 2), info = new Uint8Array(N * 4); const copy = (from: number, to: number, bone: number): void => { const a = from * 10; pos[to * 4] = u16[a]; pos[to * 4 + 1] = u16[a + 1]; pos[to * 4 + 2] = u16[a + 2]; nor[to * 2] = i16[a + 4]; nor[to * 2 + 1] = i16[a + 5]; tex[to * 2] = u16[a + 6]; tex[to * 2 + 1] = u16[a + 7]; const b = from * 20 + 16; info[to * 4] = raw[b]; info[to * 4 + 1] = raw[b + 1]; info[to * 4 + 2] = bone; info[to * 4 + 3] = raw[b + 3]; };
  for (let i = 0; i < h.points; i++) copy(i, i, raw[i * 20 + 18]); for (let w = 1; w < 4; w++) for (let k = 0; k < wheel.length; k++) copy(wheel[k], h.points + (w - 1) * wheel.length + k, raw[wheel[k] * 20 + 18] + w);
  const [front, both, glass, front1 = front, both1 = both, front2 = front, both2 = both, shade] = lists.map(l => { let m = 0; for (let i = 0; i < l.length; i += 3) if (again[l[i]] >= 0) m += 3; const o = new Uint32Array(l.length + m * 3); o.set(l); let q = l.length; for (let w = 1; w < 4; w++) for (let i = 0; i < l.length; i += 3) { if (again[l[i]] < 0) continue; const base = h.points + (w - 1) * wheel.length, turn = w % 2 === 1 && raw[l[i] * 20 + 18] === BONE.hub; o[q++] = base + again[l[i]]; o[q++] = base + again[l[i + (turn ? 2 : 1)]]; o[q++] = base + again[l[i + (turn ? 1 : 2)]]; } return o; });
  const only = (flag: number, from: Uint32Array[]): Uint32Array => { let n = 0; for (const l of from) for (let i = 0; i < l.length; i += 3) if (info[l[i] * 4 + 3] & flag) n += 3; const o = new Uint32Array(n); n = 0; for (const l of from) for (let i = 0; i < l.length; i += 3) if (info[l[i] * 4 + 3] & flag) { o[n++] = l[i]; o[n++] = l[i + 1]; o[n++] = l[i + 2]; } return o; };
  // Brake lamps: points of their material, split where there is a gap of more than 5 cm across the car
  const brake = MATERIALS.indexOf('emit_brake'), P: [number, number, number][] = [], lamps: [number, number, number][] = []; for (let i = 0; i < h.points; i++) if (info[i * 4 + 1] === brake) P.push([0, 1, 2].map(k => h.lo[k] + pos[i * 4 + k] / 65535 * (h.hi[k] - h.lo[k])) as [number, number, number]); P.sort((a, b) => a[0] - b[0]);
  for (let a = 0, i = 1; i <= P.length; i++) if (i === P.length || P[i][0] - P[i - 1][0] > 0.05) { const g = P.slice(a, i); if (g.length) lamps.push([0, 1, 2].map(k => { let lo = 1e9, hi = -1e9; for (const p of g) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); } return (lo + hi) / 2; }) as [number, number, number]); a = i; }
  return { id, lo: h.lo, hi: h.hi, own: h.own, points: N, pos, nor, tex, info, lists: { front, both, glass, shadow: shade ?? only(FLAG.shadow, [front, both]), ghost: only(FLAG.ghost, [front1, both1, glass]), front1, both1, front2, both2 }, lamps };
}
export const parcels = (p: CarPack): ArrayBuffer[] => [...new Set([p.pos, p.nor, p.tex, p.info, ...Object.values(p.lists)].map(a => a.buffer as ArrayBuffer))]; // each one only once: a file from before the simpler shapes has several names for the same list
