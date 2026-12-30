import { alpScatter } from './alpscatter.ts';
import { landScatter } from './landscatter.ts';
import { baseHeight, rng, vnoise, WORLD } from './layout.ts';
import type { Obstacle } from '../physics/sim.ts';
import { roadWorld } from './roadworld.ts';
import type { RoadPoint, Stage } from './stage.ts';

/** Tree kinds in the order of the impostor atlas rows. */
export const TREE_KINDS = ['fir_a', 'fir_b', 'fir_c', 'spruce_a', 'spruce_b', 'spruce_c', 'pine_a', 'pine_b', 'pine_c', 'tall_a', 'tall_b', 'tall_c', 'larch_a', 'larch_b', 'larch_c'];
export const TREE_HEIGHT = [18.9, 14.0, 14.5, 8.8, 7.8, 5.8, 20.3, 14.8, 17.5, 17.5, 15.5, 11.5, 17.5, 15.5, 11.5];
export const PLANT_KINDS = ['grass_0', 'grass_1', 'grass_2', 'grass_3', 'fern_0', 'fern_1', 'fern_2', 'fern_3', 'shrub_0', 'shrub_1', 'shrub_2', 'shrub_3',
  'rock1_0', 'rock1_1', 'rock1_2', 'rock1_3', 'rock1_4', 'rock1_5', 'rock2_0', 'rock2_1', 'rock2_2', 'rock2_3', 'rock2_4', 'rock2_5', 'rock2_6',
  'stump1_0', 'stump2_0', 'log1_0', 'log2_0', 'branch_0', 'branch_1', 'branch_2'];
/** Floats per item: x, y, z, scale, yaw, kind, tint, number of the breakable tree (0 = solid). */
export const STRIDE = 8;
/** Trees up to this far from the road edge can be hit: a little beyond the stage limit, so nobody slips through. */
export const SOLID = 18;
/** Trees closer to the road edge than this are small and break when hit. */
export const SMALL = 8;
export const CHUNK = 32;
export const CHUNKS = WORLD / CHUNK;

export interface Scatter {
  trees: Float32Array; treeStart: Uint32Array;
  plants: Float32Array; plantStart: Uint32Array;
  obstacles: Obstacle[];
  /** Open sky fraction on a 2 m grid, 0-255. */
  sky: Uint8Array;
}

export function sortChunks(items: number[]): { data: Float32Array; start: Uint32Array } {
  const n = items.length / STRIDE, key = new Uint32Array(n), start = new Uint32Array(CHUNKS * CHUNKS + 1);
  for (let i = 0; i < n; i++) { const c = Math.floor((items[i * STRIDE] + WORLD / 2) / CHUNK), r = Math.floor((items[i * STRIDE + 2] + WORLD / 2) / CHUNK); key[i] = Math.max(0, Math.min(CHUNKS - 1, r)) * CHUNKS + Math.max(0, Math.min(CHUNKS - 1, c)); start[key[i] + 1]++; }
  for (let i = 0; i < CHUNKS * CHUNKS; i++) start[i + 1] += start[i];
  const at = start.slice(), data = new Float32Array(items.length);
  for (let i = 0; i < n; i++) { const o = at[key[i]]++ * STRIDE; for (let k = 0; k < STRIDE; k++) data[o + k] = items[i * STRIDE + k]; }
  return { data, start };
}

/** Forest character: 0 open felling, 1 dense. */
export function forestDensity(x: number, z: number): number {
  const a = vnoise(x / 210, z / 210, 41), b = vnoise(x / 60, z / 60, 42);
  return Math.max(0, Math.min(1, 0.80 + 0.95 * a + 0.30 * b));
}

/** Open sky over every place: less under crowns and beside walls of trees. */
export function openSky(trees: number[]): Uint8Array {
  const half = WORLD / 2;
  // Canopy density to open-sky fraction, two blur radii: the crowns overhead and the walls of trees beside
  const gn = WORLD / 2, dens = new Float32Array(gn * gn);
  for (let i = 0; i < trees.length; i += STRIDE) {
    const h = TREE_HEIGHT[trees[i + 5]] * trees[i + 3], rad = Math.max(1, Math.round(h * 0.11)), cx = Math.floor((trees[i] + half) / 2), cz = Math.floor((trees[i + 2] + half) / 2), amt = Math.min(1, h / 15) * 1.1 / (rad * rad + 1);
    for (let b = -rad; b <= rad; b++) for (let a = -rad; a <= rad; a++) { const x = cx + a, z = cz + b; if (x >= 0 && z >= 0 && x < gn && z < gn && a * a + b * b <= rad * rad) dens[z * gn + x] += amt; }
  }
  const blur = (src: Float32Array, r: number) => {
    const t = new Float32Array(src.length), o = new Float32Array(src.length), n = 2 * r + 1;
    for (let z = 0; z < gn; z++) { let s = 0; for (let x = -r; x < gn; x++) { if (x + r < gn) s += src[z * gn + x + r]; if (x - r - 1 >= 0) s -= src[z * gn + x - r - 1]; if (x >= 0) t[z * gn + x] = s / n; } }
    for (let x = 0; x < gn; x++) { let s = 0; for (let z = -r; z < gn; z++) { if (z + r < gn) s += t[(z + r) * gn + x]; if (z - r - 1 >= 0) s -= t[(z - r - 1) * gn + x]; if (z >= 0) o[z * gn + x] = s / n; } }
    return o;
  };
  const b1 = blur(blur(dens, 1), 2), b2 = blur(blur(dens, 5), 5), sky = new Uint8Array(gn * gn);
  for (let i = 0; i < sky.length; i++) sky[i] = Math.round(255 * Math.max(0.10, Math.min(1, Math.exp(-0.9 * b1[i]) * (0.35 + 0.65 * Math.exp(-1.6 * b2[i])))));
  return sky;
}

export function buildScatter(stage: Stage): Scatter {
  if (stage.alps) return stage.land === 'alps' ? alpScatter(stage) : landScatter(stage);
  const R = rng(stage.data.seed + 99), half = WORLD / 2, trees: number[] = [], plants: number[] = [], obstacles: Obstacle[] = [];
  const p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 };
  // Coarse distance to the road for the hills beyond the corridor
  const cs = 16, cn = WORLD / cs, far = new Float32Array(cn * cn).fill(1e9), reach = 24;
  for (let i = 0; i < stage.n; i += 6) {
    const cx = Math.floor((stage.px[i] + half) / cs), cz = Math.floor((stage.pz[i] + half) / cs);
    for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) { const x = cx + a, z = cz + b; if (x < 0 || z < 0 || x >= cn || z >= cn) continue; const d = Math.hypot(x * cs + 8 - half - stage.px[i], z * cs + 8 - half - stage.pz[i]); if (d < far[z * cn + x]) far[z * cn + x] = d; }
  }
  const spectators = (s: number) => Math.abs(s - stage.data.startS) < 14 || Math.abs(s - stage.data.finishS) < 14;
  // Trees on a jittered grid, thinner far away
  const tree = (x: number, z: number, y: number, kind: number, scale: number, edge: number) => {
    void edge; trees.push(x, y - 0.12 * scale, z, scale, R() * 6.2832, kind, R(), 0);
  };
  const step = 2.9;
  for (let gz = -half + 8; gz < half - 8; gz += step) for (let gx = -half + 8; gx < half - 8; gx += step) {
    const fd = far[Math.floor((gz + half) / cs) * cn + Math.floor((gx + half) / cs)]; if (fd > 330) continue;
    const r1 = R(), x = gx + (R() - 0.5) * step * 0.95, z = gz + (R() - 0.5) * step * 0.95;
    const near = stage.project(x, z, p);
    if (!near && r1 > (fd < 150 ? 0.30 : 0.17)) continue;
    const e = near ? p.dist - stage.at(stage.w, p.s) / 2 : fd;
    if (e < 2.3 || (near && spectators(p.s) && e < 7)) continue;
    const den = forestDensity(x, z), edgeFade = e < 5 ? 0.42 : 0.72;
    if (near && r1 > den * edgeFade) continue;
    if (!near && R() > 0.35 + 0.65 * den) continue;
    const y = near ? stage.shape(x, z) : baseHeight(x, z), stand = vnoise(x / 130, z / 130, 44), t = R();
    let kind: number, scale: number;
    if (e < 4.5) { kind = 3 + Math.floor(R() * 3); scale = 0.35 + R() * 0.75; }
    else if (!near) { const m = stand + (R() - 0.5) * 0.6; if (m > 0.12) { kind = 6 + Math.floor(R() * 3); scale = 0.85 + R() * 0.4; } else if (m > -0.2) { kind = Math.floor(R() * 3); scale = 0.85 + R() * 0.4; } else { kind = 9 + Math.floor(R() * 3); scale = 0.75 + R() * 0.45; } }
    else if (den < 0.42) { kind = 3 + Math.floor(R() * 3); scale = 0.3 + R() * 0.7; }
    else if (stand > 0.02 ? t < 0.72 : t < 0.36) { kind = Math.floor(R() * 2.6); scale = 0.78 + R() * 0.42; }
    else { kind = 9 + Math.floor(R() * 3); scale = 0.62 + R() * 0.5; }
    tree(x, z, y, kind, scale, e);
  }
  // Young trees where the forest leaves a gap beside the road, and a loose stand of them over the open fellings. Own random numbers: everything else stays where it is
  const Y = rng(stage.data.seed + 501), stumps: number[] = [], bins = Math.ceil(stage.n / 6), taken = [new Uint8Array(bins), new Uint8Array(bins)];
  const young = (x: number, z: number, scale: number, e: number) => { trees.push(x, stage.shape(x, z) - 0.12 * scale, z, scale, Y() * 6.2832, 3 + Math.floor(Y() * 3), Y(), 0); void e; };
  for (let i = 0; i < trees.length; i += STRIDE) if (stage.project(trees[i], trees[i + 2], p) && p.dist - stage.at(stage.w, p.s) / 2 < 14) taken[p.d > 0 ? 1 : 0][Math.floor(p.s / 6)] = 1;
  for (let s = 6; s < stage.n - 6; s += 2) for (const side of [-1, 1]) {
    if (spectators(s)) continue; const w = stage.at(stage.w, s) / 2, b = Math.floor(s / 6), T = taken[side > 0 ? 1 : 0], gap = !T[b] && !T[b - 1] && !T[b + 1], e = gap ? 4.5 + Y() * 8 : 7 + Y() * 33, q = stage.place(s, side * (w + e)), u = Y();
    if (!stage.project(q.x, q.z, p) || Math.abs(p.dist - stage.at(stage.w, p.s) / 2 - e) > 1) continue; const den = forestDensity(q.x, q.z);
    if (gap) { if (u < 0.5) { young(q.x, q.z, 0.45 + Y() * 0.6, e); T[b] = 1; } } else if (den < 0.42 && u < 0.8) { if (Y() < 0.8) young(q.x, q.z, 0.28 + Y() * Y() * 0.85, e); else stumps.push(q.x, q.z); }
  }
  // Right beside the road only young trees of 1.5 to 4.5 m, a few more of them than there were big ones. Behind them the solid forest
  const S = rng(stage.data.seed + 733); let id = 0;
  for (let s = 8; s < stage.n - 8; s += 3) for (const side of [-1, 1]) { const e = 2.4 + 5.4 * S() ** 0.75, q = stage.place(s + S() * 3, side * (stage.at(stage.w, s) / 2 + e)), u = S(); if (spectators(s) || u > 0.16 + 0.42 * forestDensity(q.x, q.z)) continue; trees.push(q.x, 0, q.z, 1, S() * 6.2832, 3, S(), 0); }
  for (let i = 0; i < trees.length; i += STRIDE) {
    const x = trees[i], z = trees[i + 2]; if (!stage.project(x, z, p)) continue; const e = p.dist - stage.at(stage.w, p.s) / 2; if (e >= SOLID) continue; const g = stage.shape(x, z);
    if (e < SMALL) { const kind = 3 + Math.floor(S() * 3), tall = 1.5 + 3.0 * S() ** 1.35 * Math.min(1, 0.45 + e / 9), scale = tall / TREE_HEIGHT[kind]; trees[i + 1] = g - 0.10 * scale; trees[i + 3] = scale; trees[i + 5] = kind; trees[i + 7] = ++id; obstacles.push({ x, y: g, z, r: 0.03 + 0.012 * tall, h: tall, id }); }
    else { const kind = trees[i + 5], scale = trees[i + 3]; obstacles.push({ x, y: g - 0.5, z, r: kind < 3 || kind > 5 ? 0.17 * scale : 0.095 * scale, h: 4 }); }
  }
  // Undergrowth along both sides of the road
  const plant = (x: number, z: number, y: number, kind: number, scale: number) => plants.push(x, y, z, scale, R() * 6.2832, kind, R(), 0);
  for (let s = 4; s < stage.n - 4; s++) for (const side of [-1, 1]) {
    const w = stage.at(stage.w, s) / 2, yaw = stage.hd[s], cx = stage.px[s], cz = stage.pz[s], start = spectators(s);
    const put = (n: number, e0: number, e1: number, f: (x: number, z: number, y: number, e: number, m: number) => void) => {
      const c = Math.floor(n) + (R() < n % 1 ? 1 : 0);
      for (let k = 0; k < c; k++) {
        const e = e0 + (e1 - e0) * R(), d = side * (w + e), u = R(), x = cx + Math.cos(yaw) * d + Math.sin(yaw) * u, z = cz - Math.sin(yaw) * d + Math.cos(yaw) * u;
        if (!stage.project(x, z, p) || p.dist < stage.at(stage.w, p.s) / 2 + e0 * 0.8 - 0.1) continue;
        f(x, z, stage.shape(x, z), e, vnoise(x / 7, z / 7, 51));
      }
    };
    const lush = 0.75 + 0.5 * vnoise(s / 60, side * 9.1, 52);
    put(2.2 * lush, 0.05, 0.7, (x, z, y, _e, m) => { if (m > -0.45) plant(x, z, y - 0.01, 3, 0.7 + R() * 0.9); });
    put((start ? 3 : 11) * lush, 0.55, 3.6, (x, z, y, e, m) => { if (m > -0.62) { const dry = vnoise(x / 23, z / 23, 53) + (R() - 0.5) * 0.9; plant(x, z, y - 0.02, start ? 3 : dry > 0.25 ? 2 : dry > -0.35 ? 1 : 0, (0.65 + R() * 0.6) * (e < 1 ? 0.75 : 1)); } });
    put(9 * lush, 3.4, 9, (x, z, y, _e, m) => { const den = forestDensity(x, z); if (R() < 1.1 - den * 0.75 && m > -0.5) plant(x, z, y - 0.02, R() < 0.5 ? 0 : 1, 0.6 + R() * 0.6); });
    put(1.9, 2.4, 15, (x, z, y, _e, m) => { if (m > 0.0) plant(x, z, y - 0.02, 4 + Math.floor(R() * 4), 0.8 + R() * 0.9); });
    put(0.42, 1.6, 14, (x, z, y, e) => plant(x, z, y - 0.03, 8 + Math.floor(R() * 4), (0.35 + R() * 0.65) * (e < 3 ? 0.6 : 1)));
    put(0.055, 0.9, 4, (x, z, y) => { const sc = 0.10 + R() * R() * 0.32; plant(x, z, y - 0.02, 12 + Math.floor(R() * 13), sc); if (sc > 0.24) obstacles.push({ x, y: y - 0.3, z, r: sc * 0.75, h: 0.3 + sc * 0.9 }); });
    put(0.07, 4, 16, (x, z, y) => plant(x, z, y - 0.05, 12 + Math.floor(R() * 13), 0.2 + R() * R() * 0.7));
    put(0.035, 3, 14, (x, z, y) => plant(x, z, y - 0.02, 25 + Math.floor(R() * 2), 0.5 + R() * 0.45));
    put(0.012, 4, 14, (x, z, y) => plant(x, z, y - 0.02, 27 + Math.floor(R() * 2), 0.9 + R() * 0.6));
    put(0.10, 2, 12, (x, z, y) => plant(x, z, y, 29 + Math.floor(R() * 3), 0.7 + R() * 0.8));
  }
  // The forest floor farther in: thinner, more fern and bushes under dense trees, more grass in the open
  for (let i = 0; i < stumps.length; i += 2) plants.push(stumps[i], stage.shape(stumps[i], stumps[i + 1]) - 0.02, stumps[i + 1], 0.5 + Y() * 0.45, Y() * 6.2832, 25 + Math.floor(Y() * 2), Y(), 0);
  for (let s = 4; s < stage.n - 4; s++) for (const side of [-1, 1]) for (let k = 0, m9 = stage.place(s, side * 20), tries = forestDensity(m9.x, m9.z) < 0.45 ? 24 : 9; k < tries; k++) {
    const e = 9 + 27 * Y() ** 1.25, t = Y(), sc = Y(), q = stage.place(s + Y() - 0.5, side * (stage.at(stage.w, s) / 2 + e)); if (!stage.project(q.x, q.z, p) || Math.abs(p.dist - stage.at(stage.w, p.s) / 2 - e) > 1.5) continue;
    const den = forestDensity(q.x, q.z), m = vnoise(q.x / 7, q.z / 7, 51), y = stage.shape(q.x, q.z) - 0.02; let kind: number, scale: number;
    if (t < 0.10) { if (m < -0.25) continue; kind = 4 + Math.floor(Y() * 4); scale = 0.8 + sc * 0.9; } else if (t < 0.155) { kind = 8 + Math.floor(Y() * 4); scale = 0.4 + sc * 0.7; }
    else { if (m < -0.35 || Y() > 1.12 - den * 0.8) continue; kind = vnoise(q.x / 23, q.z / 23, 53) + (Y() - 0.5) * 0.9 > 0.3 ? 2 : Y() < 0.5 ? 0 : 1; scale = (den < 0.42 ? 0.85 : 0.7) + sc * 0.65; }
    plants.push(q.x, y, q.z, scale, Y() * 6.2832, kind, Y(), 0);
  }
  // Tall grass, ferns and twigs right at the edge, close enough to rush past the window
  for (let s = 6; s < stage.n - 6; s++) for (const side of [-1, 1]) {
    if (spectators(s)) continue; for (let k = 0; k < 3; k++) {
      const u = Y(), e = u < 0.80 ? 0.35 + Y() * 0.75 : 0.9 + Y() * 1.4, q = stage.place(s + Y() - 0.5, side * (stage.at(stage.w, s) / 2 + e)), m = vnoise(q.x / 7, q.z / 7, 51); if (m < -0.4 || !stage.project(q.x, q.z, p) || p.dist < stage.at(stage.w, p.s) / 2 + 0.3) continue;
      const kind = u < 0.80 ? (vnoise(q.x / 23, q.z / 23, 53) + (Y() - 0.5) > 0 ? 2 : 1) : u < 0.90 ? 4 + Math.floor(Y() * 4) : u < 0.95 ? 8 + Math.floor(Y() * 4) : 29 + Math.floor(Y() * 3); plants.push(q.x, stage.shape(q.x, q.z) - 0.02, q.z, kind < 3 ? 0.95 + Y() * 0.45 : kind < 8 ? 0.7 + Y() * 0.5 : 0.35 + Y() * 0.4, Y() * 6.2832, kind, Y(), 0);
    }
  }
  // Side roads and their yards are kept clear. Taken out at the end, so that everything else stays where it was
  if (stage.lanes.length) {
    const clear = (l: number[], room: (i: number) => number) => { let n = 0; for (let i = 0; i < l.length; i += STRIDE) { if (stage.laneRoom(l[i], l[i + 2]) < room(i)) continue; for (let k = 0; k < STRIDE; k++) l[n + k] = l[i + k]; n += STRIDE; } l.length = n; };
    clear(trees, i => trees[i + 5] > 2 && trees[i + 5] < 6 ? 0.5 + 0.9 * trees[i + 3] : 1.3); clear(plants, i => plants[i + 5] < 4 ? -0.1 : 0.5); for (let i = obstacles.length - 1; i >= 0; i--) if (stage.laneRoom(obstacles[i].x, obstacles[i].z) < 0.5 + (obstacles[i].id ? 0.4 : 0.8)) obstacles.splice(i, 1);
  }
  const sky = openSky(trees);
  const t = sortChunks(trees), q = sortChunks(plants);
  const out = { trees: t.data, treeStart: t.start, plants: q.data, plantStart: q.start, obstacles, sky }; obstacles.push(...roadWorld(stage, out).solid); return out;
}
