/** Keep the outline seen through the windows. The exterior, wheels, lamp
 * hinges and glass retain their original vertices in every detail level.
 * Run after generating the distance meshes, before publishing a car. */
import { readFileSync, writeFileSync } from 'node:fs';
import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { BONE, FLAG, MATERIALS } from '../../src/render/carparts.ts';
import type { CarShape } from '../../src/render/carshape.ts';

interface Header {
  points: number; stride: number; lo: number[]; hi: number[]; own: string[];
  lists: number[]; more: number[]; sizes: number[]; exterior?: boolean;
}

// Pose the low-detail sleeves once at export. Keep the driver's silhouette
// behind the glass without a steering rig or a per-frame arm solver.
function seated({ steering, shoulder }: CarShape): Map<number, Matrix4> {
  const x = new Vector3(1, 0, 0), z = new Vector3(0, 0, 1);
  const hub = new Vector3(...steering.at);
  const pose = new Map<number, Matrix4>([[BONE.steer, new Matrix4().makeRotationX(steering.tilt).setPosition(hub)]]);
  const sleeve = (start: Vector3, end: Vector3) => {
    const d = end.clone().sub(start), scale = new Vector3(1, 1, d.length() * 1.03);
    return new Matrix4().compose(start, new Quaternion().setFromUnitVectors(z, d.normalize()), scale);
  };
  for (const side of [1, -1]) {
    const first = BONE.arms + (side > 0 ? 0 : 3);
    const hand = new Vector3(side * 0.164, 0.037, -0.012).applyAxisAngle(x, steering.tilt).add(hub);
    const arm = new Vector3(hub.x + side * shoulder[0], shoulder[1], shoulder[2]);
    const axis = hand.clone().sub(arm), length = Math.min(0.581, axis.length());
    const reach = (0.3 ** 2 - 0.285 ** 2 + length ** 2) / (2 * length);
    const bend = new Vector3(side * 0.55, -1, -0.1).projectOnPlane(axis).normalize();
    const elbow = arm.clone().addScaledVector(axis.normalize(), reach).addScaledVector(bend, Math.sqrt(Math.max(0, 0.3 ** 2 - reach ** 2)));
    const forward = hand.clone().sub(elbow).normalize(), wrist = hand.clone().addScaledVector(forward, -0.118);
    const palm = new Vector3(-side * 0.219, 0.976, 0).applyAxisAngle(x, steering.tilt).projectOnPlane(forward).normalize();
    if (side > 0) palm.negate();
    pose.set(first, sleeve(arm, elbow));
    pose.set(first + 1, sleeve(elbow, wrist));
    pose.set(first + 2, new Matrix4().makeBasis(palm, forward.clone().cross(palm), forward).scale(new Vector3(-side, 1, 1)).setPosition(hand));
  }
  return pose;
}

function bakePose(h: Header, raw: Uint8Array, shape: CarShape): Float32Array {
  const pose = seated(shape), normal = new Map<number, Matrix3>();
  for (const [bone, m] of pose) normal.set(bone, new Matrix3().getNormalMatrix(m));
  const pos = new Float32Array(h.points * 3), p = new Vector3(), n = new Vector3();
  const u = new Uint16Array(raw.buffer), s = new Int16Array(raw.buffer);
  for (let i = 0; i < h.points; i++) {
    const a = i * 10, bone = raw[i * 20 + 18], transform = pose.get(bone);
    for (let k = 0; k < 3; k++) pos[3 * i + k] = h.lo[k] + (h.hi[k] - h.lo[k]) * u[a + k] / 65535;
    if (!transform) continue;
    p.fromArray(pos, 3 * i).applyMatrix4(transform).toArray(pos, 3 * i);
    for (let k = 0; k < 3; k++) {
      const t = (pos[3 * i + k] - h.lo[k]) / (h.hi[k] - h.lo[k]);
      if (t < 0 || t > 1) throw Error(shape.id + ' driver outside pack bounds');
      u[a + k] = Math.round(t * 65535);
    }
    // Rotate the octahedrally encoded normal with the vertex.
    let x = s[a + 4] / 32767, y = s[a + 5] / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(0, -z);
    n.set(x + (x < 0 ? t : -t), y + (y < 0 ? t : -t), z).applyMatrix3(normal.get(bone)!);
    n.divideScalar(n.manhattanLength() || 1);
    x = n.z >= 0 ? n.x : (1 - Math.abs(n.y)) * (n.x < 0 ? -1 : 1);
    y = n.z >= 0 ? n.y : (1 - Math.abs(n.x)) * (n.y < 0 ? -1 : 1);
    s[a + 4] = Math.round(x * 32767); s[a + 5] = Math.round(y * 32767);
  }
  return pos;
}

export async function exterior(file: string): Promise<string> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const source = readFileSync(file);
  let at = 8 + source.readUInt32LE(4);
  const h: Header = JSON.parse(source.toString('utf8', 8, at));
  if (h.exterior) return file + ' already reduced';
  if (source.toString('ascii', 0, 4) !== 'GCAR' || h.stride !== 20 || h.more?.length !== 5) throw Error('Expected a car with distance meshes');
  const chunks = h.sizes.map(length => source.subarray(at, at += length));
  const raw = new Uint8Array(h.points * h.stride);
  MeshoptDecoder.decodeVertexBuffer(raw, h.points, h.stride, chunks[0]);
  const lists = [...h.lists, ...h.more].map((count, i) => {
    const result = new Uint32Array(count);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(result.buffer), count, 4, chunks[i + 1]);
    return result;
  });
  const shape: CarShape = JSON.parse(readFileSync(file.replace(/\.car$/, '.json'), 'utf8'));
  const pos = bakePose(h, raw, shape), interior = new Uint8Array(h.points);
  const visible = new Set(['lining', 'fabric', 'suit', 'glove', 'helmet', 'glass', 'cage', 'dash', 'carbon', 'harness']);
  for (let i = 0; i < h.points; i++) {
    const a = i * 20, bone = raw[a + 18], mat = raw[a + 17];
    if (!(raw[a + 19] & FLAG.inside) && !(bone >= BONE.head && bone < BONE.spin)) continue;
    const name = MATERIALS[mat] ?? h.own[(mat - MATERIALS.length) >> 1];
    // 1 removes the part. 2 retains a coarse shell. 3 also reduces the
    // arm geometry, which in the original packs is full detail at all distances.
    if (bone >= BONE.arms) interior[i] = 3;
    else if (bone === BONE.steer) interior[i] = name === 'suede' ? 2 : 1;
    else interior[i] = visible.has(name) || name?.startsWith('seat_') || (bone === BONE.head && name === 'black_plastic') ? 2 : 1;
    if (bone >= BONE.steer && bone < BONE.spin) {
      raw[a + 18] = BONE.body;
      raw[a + 19] = FLAG.inside;
    }
  }
  const select = (list: Uint32Array, kind: number): Uint32Array => {
    const out = new Uint32Array(list.length);
    let at = 0;
    for (let i = 0; i < list.length; i += 3) {
      if (interior[list[i]] !== kind) continue;
      out[at++] = list[i]; out[at++] = list[i + 1]; out[at++] = list[i + 2];
    }
    return out.slice(0, at);
  };
  const output = lists.map(l => select(l, 0));
  for (const [far, targets] of [[5, [0, 3, 5]], [6, [1, 4, 6]], [2, [2]]] as const) {
    const shell = select(lists[far], 2), arms = select(lists[far], 3);
    const sleeves = arms.length ? MeshoptSimplifier.simplify(arms, pos, 3, 900, 0.008, ['ErrorAbsolute', 'Permissive', 'Prune'])[0] : arms;
    for (const slot of targets) {
      const outside = output[slot], next = new Uint32Array(outside.length + shell.length + sleeves.length);
      next.set(outside); next.set(shell, outside.length); next.set(sleeves, outside.length + shell.length);
      output[slot] = next;
    }
  }
  // Compact across all distance levels and the exterior shadow mesh.
  const map = new Uint32Array(h.points);
  for (const list of output) for (const i of list) map[i] = 1;
  let points = 0;
  for (let i = 0; i < map.length; i++) if (map[i]) {
    raw.copyWithin(points * 20, i * 20, i * 20 + 20);
    map[i] = points++;
  }
  const data = [MeshoptEncoder.encodeVertexBuffer(raw.subarray(0, points * 20), points, 20)];
  for (const list of output) {
    for (let i = 0; i < list.length; i++) list[i] = map[list[i]];
    data.push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(list.buffer), list.length, 4));
  }
  const counts = output.map(l => l.length);
  const head = Buffer.from(JSON.stringify({ ...h, points, exterior: true, lists: counts.slice(0, 3), more: counts.slice(3), sizes: data.map(q => q.length) }));
  const prefix = Buffer.from(source.subarray(0, 8));
  prefix.writeUInt32LE(head.length, 4);
  const result = Buffer.concat([prefix, head, ...data]);
  writeFileSync(file, result);
  const sum = (ns: number[]) => ns.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
  return shape.id + ' triangles ' + sum(h.lists) + ' -> ' + sum(counts) + ', bytes ' + source.length + ' -> ' + result.length;
}

if (process.argv[1]?.endsWith('exterior.ts')) {
  for (const file of process.argv.slice(2)) console.log(await exterior(file));
}
