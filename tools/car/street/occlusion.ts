/** Bake soft contact shadows into the exterior vertex colours. Each direction
 * uses an orthographic depth buffer. Work in metres with the assembled skin,
 * so the wing, undertray, seals and mirror stems all shade the adjacent paint.
 * Wheel and crew lighting comes from their separate Blender bakes.
 */
import { BONE, FLAG, MATERIALS } from '../../../src/render/carparts.ts';

export function bake(vertices: Uint8Array, lists: Uint32Array[], lo: number[], hi: number[]): void {
  const count = vertices.length / 20;
  const xyz = new Float32Array(count * 3), normals = new Float32Array(count * 3);
  const pos = new Uint16Array(vertices.buffer, vertices.byteOffset);
  const norm = new Int16Array(vertices.buffer, vertices.byteOffset);
  const body: number[] = [];
  for (let i = 0; i < count; i++) {
    const raw = 20 * i;
    if (vertices[raw + 18] !== BONE.body || (vertices[raw + 19] & FLAG.inside)) continue;
    body.push(i);
    for (let j = 0; j < 3; j++) xyz[i * 3 + j] = lo[j] + pos[i * 10 + j] * (hi[j] - lo[j]) / 65535;
    let x = norm[i * 10 + 4] / 32767, y = norm[i * 10 + 5] / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y), fold = Math.max(0, -z);
    x -= Math.sign(x) * fold;
    y -= Math.sign(y) * fold;
    const length = Math.hypot(x, y, z) || 1;
    normals.set([x / length, y / length, z / length], i * 3);
  }

  const solid: number[] = [];
  for (const list of lists.slice(0, 2)) {
    for (let j = 0; j < list.length; j += 3) {
      const o = list[j] * 20;
      if (vertices[o + 18] !== BONE.body || (vertices[o + 19] & FLAG.inside)) continue;
      solid.push(list[j], list[j + 1], list[j + 2]);
    }
  }
  const faces = Uint32Array.from(solid);
  const size = 768, scale = size / 5.85, depth = new Float32Array(size * size);
  const u = new Float32Array(count), v = new Float32Array(count), z = new Float32Array(count);
  const blocked = new Float32Array(count), total = new Float32Array(count);
  const directions = 48;
  for (let ray = 0; ray < directions; ray++) {
    // Fibonacci sphere. Radiance from below the horizon is lower.
    const a = ray * 2.39996323, s = Math.sin(a), c = Math.cos(a);
    const y = (ray + .5) * 2 / directions - 1, r = Math.sqrt(1 - y * y);
    const x = r * c, f = r * s;
    depth.fill(-10);
    for (const i of body) {
      const X = xyz[i * 3], Y = xyz[i * 3 + 1] - .68, Z = xyz[i * 3 + 2];
      u[i] = size / 2 + scale * (s * X - c * Z);
      v[i] = size / 2 + scale * (r * Y - y * (c * X + s * Z));
      z[i] = x * X + y * Y + f * Z;
    }
    for (let j = 0; j < faces.length; j += 3) {
      const i = faces[j], b = faces[j + 1], k = faces[j + 2];
      const p = u[i], q = v[i], bu = u[b] - p, bv = v[b] - q, ku = u[k] - p, kv = v[k] - q;
      const det = bu * kv - bv * ku;
      if (Math.abs(det) < .035) continue;
      const left = Math.ceil(Math.min(p, u[b], u[k])), right = Math.floor(Math.max(p, u[b], u[k]));
      const low = Math.ceil(Math.min(q, v[b], v[k])), high = Math.floor(Math.max(q, v[b], v[k]));
      for (let row = low; row <= high; row++) for (let col = left; col <= right; col++) {
        const t = ((col - p) * kv - (row - q) * ku) / det;
        const w = ((row - q) * bu - (col - p) * bv) / det;
        if (t < 0 || w < 0 || t + w > 1) continue;
        const at = row * size + col;
        depth[at] = Math.max(depth[at], z[i] + t * (z[b] - z[i]) + w * (z[k] - z[i]));
      }
    }
    for (const i of body) {
      const facing = x * normals[i * 3] + y * normals[i * 3 + 1] + f * normals[i * 3 + 2];
      if (facing < .06) continue;
      const weight = facing * (.78 + .22 * y);
      total[i] += weight;
      const hit = depth[Math.round(v[i]) * size + Math.round(u[i])] - z[i];
      if (hit > .004 + .005 / facing) blocked[i] += weight;
    }
  }
  // Diffuse the visibility estimate along each panel, respecting normal
  // splits and the gaps at doors, arches, and individual lamp components.
  const ao = new Float32Array(count), sum = new Float32Array(count), n = new Uint16Array(count);
  for (const i of body) ao[i] = blocked[i] / (total[i] || 1);
  for (let pass = 0; pass < 3; pass++) {
    n.fill(0);
    sum.fill(0);
    for (let j = 0; j < faces.length; j += 3) {
      const a = faces[j], b = faces[j + 1], c = faces[j + 2];
      const value = (ao[a] + ao[b] + ao[c]) / 3;
      sum[a] += value; sum[b] += value; sum[c] += value;
      n[a]++; n[b]++; n[c]++;
    }
    for (const i of body) if (n[i]) ao[i] = .34 * ao[i] + .66 * sum[i] / n[i];
  }
  const paint = MATERIALS.indexOf('paint');
  for (const i of body) {
    const o = i * 20;
    const ambient = .75 + .25 * Math.min(1, xyz[i * 3 + 1] * 2.12);
    const visibility = 1 - ao[i] * (vertices[o + 17] === paint ? .84 : .52);
    vertices[o + 16] = Math.round(vertices[o + 16] * ambient * visibility);
  }
}
