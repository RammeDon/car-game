/** Downloads the CC0 source assets from Poly Haven into .cache/src. Usage: tsx tools/assets/fetch.ts [group...] */
import { createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const ROOT = '.cache/src';
export const TEXTURES = ['grass_path_3', 'forest_ground_04', 'brown_mud_rocks_01', 'brown_mud_03', 'forrest_ground_01', 'forest_leaves_02', 'mud_forest', 'rocky_trail', 'grass_path_2', 'pine_bark'];
export const MODELS_GLTF = ['fern_02', 'grass_medium_01', 'grass_medium_02', 'rock_moss_set_01', 'rock_moss_set_02', 'tree_stump_01', 'tree_stump_02', 'dead_tree_trunk', 'dead_tree_trunk_02', 'dry_branches_medium_01', 'shrub_02', 'shrub_03', 'shrub_04', 'nettle_plant', 'weed_plant_02', 'boulder_01', 'root_cluster_01'];
export const MODELS_BLEND = ['fir_tree_01', 'pine_tree_01', 'fir_sapling_medium', 'fir_sapling'];
/** Finer versions of single textures. */
const FINE: [string, string[]][] = [['fir_tree_01', ['twig_diff', 'twig_alpha', 'twig_nor_gl']], ['fir_sapling_medium', ['twigs_diff', 'twigs_alpha', 'twigs_nor_gl']]];
const HDRIS = ['kloofendal_28d_misty_puresky'];

async function get(url: string, file: string): Promise<void> {
  if (existsSync(file)) return;
  mkdirSync(dirname(file), { recursive: true });
  for (let k = 0; k < 4; k++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'asset-fetch/1.0' } });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      await pipeline(Readable.fromWeb(r.body as never), createWriteStream(file + '.part'));
      renameSync(file + '.part', file); return;
    } catch (e) { if (k === 3) throw e; await new Promise(s => setTimeout(s, 1000 * 2 ** k)); }
  }
}
type Files = Record<string, any>;
const files = async (id: string): Promise<Files> => (await fetch(`https://api.polyhaven.com/files/${id}`, { headers: { 'User-Agent': 'asset-fetch/1.0' } })).json() as Promise<Files>;

const jobs: Record<string, () => Promise<void>> = {};
for (const id of TEXTURES) jobs['tex:' + id] = async () => {
  const f = await files(id);
  for (const m of ['Diffuse', 'nor_gl', 'arm', 'Displacement']) { const e = f[m]?.['2k']?.jpg ?? f[m]?.['2k']?.png; if (e) await get(e.url, join(ROOT, 'tex', id, m + (e.url.endsWith('png') ? '.png' : '.jpg'))); }
};
for (const id of MODELS_GLTF) jobs['gltf:' + id] = async () => {
  const g = (await files(id)).gltf['1k'].gltf, d = join(ROOT, 'model', id);
  await get(g.url, join(d, id + '.gltf')); for (const [p, v] of Object.entries<any>(g.include)) await get(v.url, join(d, p));
};
for (const id of MODELS_BLEND) jobs['blend:' + id] = async () => {
  const b = (await files(id)).blend['1k'].blend, d = join(ROOT, 'model', id);
  await get(b.url, join(d, id + '.blend')); for (const [p, v] of Object.entries<any>(b.include ?? {})) await get(v.url, join(d, p));
};
for (const [id, want] of FINE) jobs['fine:' + id] = async () => { const inc = (await files(id)).blend['2k'].blend.include as Record<string, { url: string }>; for (const [p, v] of Object.entries(inc)) if (want.some(w => p.includes(w))) await get(v.url, join(ROOT, 'fine', p.replace(/.*\//, ''))); };
for (const id of HDRIS) jobs['hdri:' + id] = async () => { const f = await files(id); await get(f.hdri['4k'].hdr.url, join(ROOT, 'hdri', id + '.hdr')); };

const want = process.argv.slice(2), list = Object.keys(jobs).filter(k => !want.length || want.some(w => k.startsWith(w)));
let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < list.length) { const k = list[i++]; try { await jobs[k](); console.log('ok', k); } catch (e) { console.log('FAIL', k, String(e)); } } }));
