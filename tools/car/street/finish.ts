/** Final metalwork on the assembled, painted street car, before generating LODs.
 * Pass the lossless index lists and the packed vertex attributes through NumPy.
 * A separate input directory lets the shop iterate without re-running Cycles.
 *
 * node --import tsx tools/car/street/finish.ts .cache/car car70 [--from-glb]
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { pack } from '../pack.ts';
import { simpler } from '../lod.ts';
import { bake } from './occlusion.ts';
import builds from '../../../src/physics/street.json';
import { MATERIALS, BONE, FLAG } from '../../../src/render/carparts.ts';

interface Header {
  id: string; stride: number; points: number; sizes: number[]; lists: number[];
  lo: number[]; hi: number[]; more?: number[]; coachwork?: number;
}

export async function finish(input: string, id: string, output: string): Promise<void> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const source = join(input, id), file = readFileSync(source + '.car');
  const start = file.readUInt32LE(4) + 8;
  const header: Header = JSON.parse(file.toString('utf8', 8, start));
  if (!Object.hasOwn(builds, id) || header.id !== id || header.stride !== 20 || header.coachwork)
    throw new Error(`${id} requires a fresh street pack from the Blender export`);
  let offset = start;
  const chunks = header.sizes.map(length => file.subarray(offset, offset += length));
  const vertices = Buffer.alloc(header.points * header.stride);
  MeshoptDecoder.decodeVertexBuffer(vertices, header.points, header.stride, chunks[0]);
  const faces = header.lists.map((count, i) => {
    const indices = Buffer.alloc(4 * count);
    MeshoptDecoder.decodeIndexBuffer(indices, count, 4, chunks[i + 1]);
    return indices;
  });
  const sourceShape = JSON.parse(readFileSync(source + '.json', 'utf8'));
  if (sourceShape.id !== id || !sourceShape.streetTread) throw new Error('Mismatched street measurements for ' + id);
  const spec = JSON.stringify({ header, shape: sourceShape, MATERIALS, BONE, FLAG });
  const run = spawnSync(process.env.PYTHON ?? 'python', [join(import.meta.dirname, 'coachwork.py')], {
    input: Buffer.concat([Buffer.from(spec + '\n'), vertices, ...faces]),
    maxBuffer: 64 * 1024 * 1024, windowsHide: true,
  });
  if (run.error) throw run.error;
  if (run.status) throw new Error(run.stderr.toString());
  const end = run.stdout.indexOf(10);
  const { header: h, shape } = JSON.parse(run.stdout.toString('utf8', 0, end)) as { header: Header; shape: object };
  offset = end + 1;
  // The length of the JSON line need not be a multiple of four.
  const take = (n: number) => new Uint8Array(run.stdout.subarray(offset, offset += n));
  const assembled = take(h.points * h.stride);
  const lists = h.lists.map(count => new Uint32Array(take(4 * count).buffer));
  bake(assembled, lists, h.lo, h.hi);
  const data = [
    MeshoptEncoder.encodeVertexBuffer(assembled, h.points, h.stride),
    ...lists.map(list => MeshoptEncoder.encodeIndexBuffer(new Uint8Array(list.buffer), list.length, 4)),
  ];
  if (offset !== run.stdout.length) throw new Error(`Incomplete ${id} assembly`);
  delete h.more;
  const json = Buffer.from(JSON.stringify({ ...h, coachwork: 3, sizes: data.map(q => q.length) }));
  const prefix = Buffer.alloc(8);
  prefix.write('GCAR');
  prefix.writeUInt32LE(json.length, 4);
  const target = join(output, id);
  writeFileSync(target + '.car', Buffer.concat([prefix, json, ...data]));
  writeFileSync(target + '.json', JSON.stringify(shape, null, 1));
  console.log(await simpler(target + '.car'));
}

if (process.argv[1]?.endsWith('finish.ts')) {
  const [input, ...args] = process.argv.slice(2);
  const ids = args.filter(a => a !== '--from-glb');
  if (!input || !ids.length) throw new Error('Supply the directory of unmodified street packs and the car ID');
  for (const id of ids) {
    if (!Object.hasOwn(builds, id)) throw new Error('Expected a street build');
    const base = join(input, id);
    if (args.includes('--from-glb')) console.log(await pack(id, base + '.glb', base + '.car', base + '.json'));
    await finish(resolve(input), id, 'public/assets/car');
  }
}
