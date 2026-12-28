/**
 * Adds simpler versions of a car to its file, all of them made of the points that are there already: two for the picture, for a car that is a few
 * metres and many metres away, and one for its shadow, whose map cannot show anything finer than 7 mm.
 *
 *     npx tsx tools/car/lod.ts [car17 ...]      changes public/assets/car/<id>.car. Runs after pack.ts, which leaves them out; running it twice changes nothing
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder as D, MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';
import { exterior } from './exterior.ts';
import { FLAG, MATERIALS } from '../../src/render/carparts.ts';

/** How far a surface may move, in metres, for the two pictures and the shadow. */
export const OFF = [0.0016, 0.007, 0.006] as const;
interface Head { exterior?: boolean; v: number; points: number; stride: number; lists: number[]; lo: number[]; hi: number[]; own: string[]; sizes: number[]; more?: number[] }
/** Shared materials that mirror their surroundings. */
const GLOSS = new Set(['paint', 'black_gloss', 'gold', 'steel', 'alu', 'chrome', 'mirror', 'helmet', 'gold_w', 'lamp_black']);

/** Flat pieces no larger than a hand, and all points of what they lie on within three centimetres of them. */
function laid(lists: Uint32Array[], raw: Uint8Array, pos: Float32Array, n: number): { flat: Uint8Array; near: Uint8Array } {
  const root = Uint32Array.from({ length: n }, (_, i) => i), top = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, at = new Map<string, number>(), key = (i: number) => `${raw[i * 20 + 17]} ${raw[i * 20 + 18]} ${Math.round(pos[i * 3] * 2e4)} ${Math.round(pos[i * 3 + 1] * 2e4)} ${Math.round(pos[i * 3 + 2] * 2e4)}`;
  for (let i = 0; i < n; i++) { const k = key(i), o = at.get(k); if (o === undefined) at.set(k, i); else root[top(i)] = top(o); } for (const l of lists) for (let i = 0; i < l.length; i += 3) { root[top(l[i + 1])] = top(l[i]); root[top(l[i + 2])] = top(l[i]); }
  const parts = new Map<number, number[]>(), used = new Uint8Array(n); for (const l of lists) for (const i of l) used[i] = 1; for (let i = 0; i < n; i++) if (used[i]) { const r = top(i), q = parts.get(r); if (q) q.push(i); else parts.set(r, [i]); }
  const flat = new Uint8Array(n), near = new Uint8Array(n), cell = new Map<string, number[]>(), C = 0.03, where = (i: number, a = 0, b = 0, c = 0) => `${raw[i * 20 + 18]} ${Math.floor(pos[i * 3] / C) + a} ${Math.floor(pos[i * 3 + 1] / C) + b} ${Math.floor(pos[i * 3 + 2] / C) + c}`; for (let i = 0; i < n; i++) if (used[i]) { const k = where(i), q = cell.get(k); if (q) q.push(i); else cell.set(k, [i]); }
  for (const p of parts.values()) { if (p.length < 4) continue; // thickness: how far its points leave the plane through three of them that lie far apart
    const P = (i: number) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], a = P(p[0]), far = (o: number[]) => p.reduce((m, i) => { const q = P(i), d = Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]); return d > m.d ? { d, i } : m; }, { d: 0, i: p[0] }), b = P(far(a).i), size = far(b); if (size.d > 0.16 || size.d < 0.004) continue; const c = P(size.i), u = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]; let N = [0, 0, 0], best = 0; for (const i of p) { const q = P(i), v = [q[0] - b[0], q[1] - b[1], q[2] - b[2]], x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(x[0], x[1], x[2]); if (l > best) { best = l; N = x.map(k => k / l); } } if (!best) continue;
    let lo = 0, hi = 0; for (const i of p) { const q = P(i), d = (q[0] - b[0]) * N[0] + (q[1] - b[1]) * N[1] + (q[2] - b[2]) * N[2]; lo = Math.min(lo, d); hi = Math.max(hi, d); } if (hi - lo > 0.004) continue; for (const i of p) { flat[i] = 1; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const j of cell.get(where(i, x, y, z)) ?? []) if (!near[j]) { const q = P(j), d = (q[0] - b[0]) * N[0] + (q[1] - b[1]) * N[1] + (q[2] - b[2]) * N[2]; if (d > lo - 0.0025 && d < hi + 0.0025) near[j] = 1; } } }
  return { flat, near };
}

export async function simpler(file: string): Promise<string> {
  await Promise.all([D.ready, E.ready, S.ready]); const b = readFileSync(file), n0 = b.readUInt32LE(4), h = JSON.parse(b.subarray(8, 8 + n0).toString('utf8')) as Head; let at = 8 + n0; const parts = h.sizes.slice(0, 1 + h.lists.length).map(n => b.subarray(at, at += n));
  if (h.exterior) return file + ' already reduced';
  const raw = new Uint8Array(h.points * h.stride); D.decodeVertexBuffer(raw, h.points, h.stride, parts[0]); const lists = h.lists.map((n, i) => { const a = new Uint32Array(n); D.decodeIndexBuffer(new Uint8Array(a.buffer), n, 4, parts[i + 1]); return a; });
  const u16 = new Uint16Array(raw.buffer), i16 = new Int16Array(raw.buffer), pos = new Float32Array(h.points * 3), more = new Float32Array(h.points * 6);
  for (let i = 0; i < h.points; i++) { const a = i * 10; for (let k = 0; k < 3; k++) pos[i * 3 + k] = h.lo[k] + u16[a + k] / 65535 * (h.hi[k] - h.lo[k]); let x = i16[a + 4] / 32767, y = i16[a + 5] / 32767; const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(0, -z); x -= x >= 0 ? t : -t; y -= y >= 0 ? t : -t; const l = Math.hypot(x, y, z) || 1; more.set([x / l, y / l, z / l, u16[a + 6] / 65535, u16[a + 7] / 65535, raw[i * 20 + 16] / 255], i * 6); }
  // What mirrors shows every wrong degree of its surface, so there a normal counts for five times as much as on rubber and cloth
  const own = JSON.parse(readFileSync(file.replace(/\.car$/, '.json'), 'utf8')).materials as Record<string, { roughness: number; metalness: number }>, names = h.own.flatMap(n => [n, n]), shiny = (i: number): boolean => { const m = raw[i * 20 + 17], q = own[names[m - MATERIALS.length]]; return m < MATERIALS.length ? GLOSS.has(MATERIALS[m]) : q.roughness < 0.4 || q.metalness > 0.5; };
  for (let i = 0; i < h.points; i++) if (shiny(i)) for (let k = 0; k < 3; k++) more[i * 6 + k] *= 5;
  // Letters, badges and stickers lie half a millimetre above what carries them. They stay as they are, and so does every point around them, or paint and rubber would swallow them
  const { flat, near } = laid(lists.slice(0, 2), raw, pos, h.points);
  // Triangles in an order the graphics card likes, still made of the old points
  const tidy = (l: Uint32Array): Uint32Array => { const q = l.slice(), [rm] = E.reorderMesh(q, true, true), back = new Uint32Array(h.points); rm.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; }); return q.map(v => back[v]); };
  const less = (l: Uint32Array, off: number): Uint32Array => { const keep: number[] = [], rest: number[] = []; for (let i = 0; i < l.length; i += 3) (flat[l[i]] ? keep : rest).push(l[i], l[i + 1], l[i + 2]); const n = off * 7.5; return tidy(Uint32Array.from([...S.simplifyWithAttributes(Uint32Array.from(rest), pos, 3, more, 6, [n, n, n, 3, 3, off * 3], near, 0, off, ['ErrorAbsolute', 'Prune'])[0], ...keep])); };
  const solid = lists.slice(0, 2).map(l => { const o: number[] = []; for (let i = 0; i < l.length; i += 3) if (raw[l[i] * 20 + 19] & FLAG.shadow) o.push(l[i], l[i + 1], l[i + 2]); return o; }).flat();
  const extra = [less(lists[0], OFF[0]), less(lists[1], OFF[0]), less(lists[0], OFF[1]), less(lists[1], OFF[1]), tidy(S.simplify(Uint32Array.from(solid), pos, 3, 0, OFF[2], ['ErrorAbsolute', 'Prune', 'Permissive'])[0])];
  const packed = extra.map(l => E.encodeIndexBuffer(new Uint8Array(l.buffer), l.length, 4)), head = Buffer.from(JSON.stringify({ ...h, v: 2, more: extra.map(l => l.length), sizes: [...parts.map(p => p.length), ...packed.map(p => p.length)] })), top = Buffer.alloc(8); top.write('GCAR'); top.writeUInt32LE(head.length, 4); const out = Buffer.concat([top, head, ...parts, ...packed]); writeFileSync(file, out);
  const report = await exterior(file);
  return `${file.split('/').pop()}: ${lists.slice(0, 2).map(l => l.length / 3).join(' + ')} triangles; near ${extra[0].length / 3} + ${extra[1].length / 3}, far ${extra[2].length / 3} + ${extra[3].length / 3}, shadow ${solid.length / 3} -> ${extra[4].length / 3} (one wheel counted); ${(b.length / 1e6).toFixed(2)} -> ${(out.length / 1e6).toFixed(2)} MB before stripping. ${report}`;
}
if (process.argv[1]?.endsWith('lod.ts')) { const dir = new URL('../../public/assets/car/', import.meta.url).pathname, ids = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(dir).filter(f => f.endsWith('.car')).map(f => f.slice(0, -4)); for (const id of ids) console.log(await simpler(`${dir}${id}.car`)); }
