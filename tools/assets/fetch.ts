/** Downloads the CC0 source assets from Poly Haven into .cache/src. Usage: tsx tools/assets/fetch.ts [group...] */
import { createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const ROOT = '.cache/src';
export const TEXTURES = ['grass_path_3', 'forest_ground_04', 'brown_mud_rocks_01', 'brown_mud_03', 'forrest_ground_01', 'forest_leaves_02', 'mud_forest', 'rocky_trail', 'grass_path_2', 'pine_bark'];
export const MODELS_GLTF = ['fern_02', 'grass_medium_01', 'grass_medium_02', 'rock_moss_set_01', 'rock_moss_set_02', 'tree_stump_01', 'tree_stump_02', 'dead_tree_trunk', 'dead_tree_trunk_02', 'dry_branches_medium_01', 'shrub_02', 'shrub_03', 'shrub_04', 'nettle_plant', 'weed_plant_02', 'boulder_01', 'root_cluster_01'];
/** The garage of the home screen, see tools/blender/garage.py. */
export const GARAGE_TEXTURES = ['garage_floor', 'factory_brick', 'painted_worn_brick', 'corrugated_iron_02', 'concrete_wall_006', 'painted_metal_shutter', 'rusty_metal_02', 'metal_plate', 'hangar_concrete_floor'];
export const GARAGE_MODELS = ['metal_tool_chest', 'metal_toolbox', 'drill_press_01', 'bench_vice_01', 'hand_truck', 'metal_jerrycan', 'old_tyre', 'overhead_crane', 'portable_searchlight', 'mounted_fluorescent_lights', 'caged_hanging_light', 'rollershutter_door', 'old_military_compressor', 'portable_generator', 'portable_welding_cart', 'korean_fire_extinguisher_01', 'barrel_03', 'Barrel_01', 'industrial_storage_cart', 'power_box_01', 'modular_industrial_pipes_01', 'modular_electric_cables', 'metal_stool_01', 'ladder_sectioned_01', 'plastic_crate_01', 'cardboard_box_01', 'propane_tank', 'metal_trash_can', 'industrial_wall_lamp', 'Drill_01', 'pipe_wrench', 'ratchet_wrench', 'lubricant_spray', 'oil_tin', 'metal_office_desk', 'drawer_cabinet', 'garden_hose_wall_mounted_01', 'boombox'];
export const MODELS_BLEND = ['fir_tree_01', 'pine_tree_01', 'fir_sapling_medium', 'fir_sapling'];
/** Finer versions of single textures. */
const FINE: [string, string[]][] = [['fir_tree_01', ['twig_diff', 'twig_alpha', 'twig_nor_gl']], ['fir_sapling_medium', ['twigs_diff', 'twigs_alpha', 'twigs_nor_gl']]];
/** The winter mountain: see tools/assets/alps_ground.py. */
export const ALPS_TEXTURES = ['asphalt_02', 'snow_02', 'rock_face_03', 'snow_floor', 'withered_grass', 'gravel_floor_02'];
/** Walls, houses and cliffs beside the mountain roads, see tools/assets/alps.py and tools/blender/alps.py. */
const ALPS_MODEL_TEXTURES = ['stone_wall', 'marble_cliff_02', 'rock_face_03', 'rock_boulder_dry', 'plaster_stone_wall_02', 'concrete_wall_003', 'weathered_planks', 'weathered_brown_planks', 'roof_slates_02', 'green_rough_planks', 'rough_pine_door', 'pine_bark', 'corrugated_iron', 'plastered_wall_04', 'rusty_metal_02'];
const ALPS_MODELS = ['rock_face_01', 'rock_face_02', 'mountainside', 'namaqualand_cliff_02', 'coastal_cliff_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_06'];
const HDRIS = ['kloofendal_28d_misty_puresky', 'syferfontein_18d_clear_puresky', 'snow_field_puresky', 'qwantani_night_puresky'];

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
for (const [id, group] of [...TEXTURES.map(t => [t, 'tex']), ...GARAGE_TEXTURES.map(t => [t, 'garage-tex']), ...ALPS_TEXTURES.map(t => [t, 'alps-tex']), ...ALPS_MODEL_TEXTURES.map(t => [t, 'alps-model-tex'])]) jobs[`${group}:${id}`] = async () => {
  const f = await files(id);
  for (const m of ['Diffuse', 'nor_gl', 'arm', 'Displacement']) { const e = f[m]?.['2k']?.jpg ?? f[m]?.['2k']?.png; if (e) await get(e.url, join(ROOT, 'tex', id, m + (e.url.endsWith('png') ? '.png' : '.jpg'))); }
};
for (const [id, group] of [...MODELS_GLTF.map(t => [t, 'gltf']), ...GARAGE_MODELS.map(t => [t, 'garage-gltf']), ...ALPS_MODELS.map(t => [t, 'alps-gltf'])]) jobs[`${group}:${id}`] = async () => {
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
