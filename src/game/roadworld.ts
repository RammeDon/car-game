import type { Obstacle } from '../physics/sim.ts';
import { piles, Room } from './crowdspots.ts';
import { BAY, type Lane, onLane, YARD } from './lanes.ts';
import { type LandName, rng } from './layout.ts';
import { foldWalls, places } from './places.ts';
import type { Scatter } from './scatter.ts';
import type { Stage, Way } from './stage.ts';
export { cleared } from './places.ts';

/** One thing beside the road, by the name of its model in public/assets/road/things.glb. */
export interface Thing { name: string; x: number; y: number; z: number; yaw: number; pitch?: number; roll?: number; size?: [number, number, number]; /** Colour of the painted parts, linear. */ tint?: [number, number, number]; /** Face of a sign or print of a board, by its name in signs.json, and the part of the picture's height that is used. */ face?: string; crop?: [number, number] }
export interface Wire { a: [number, number, number]; b: [number, number, number]; sag: number }
export interface RoadWorld { things: Thing[]; wires: Wire[]; /** What stops a car. */ solid: Obstacle[]; /** Where nobody can stand. */ taken: Obstacle[] }

/** Half sizes (across, up, along) of things nobody can walk through, and whether they stop a car. */
/** These always come in the same paint, linear: a yellow ambulance, a cream camper. */
const LIVERY: Record<string, [number, number, number]> = { ambulance: [0.69, 0.57, 0.012], camper: [0.69, 0.65, 0.54] };
const BOX: Record<string, [number, number, number, boolean]> = {
  estate_80s: [0.88, 0.75, 2.45, true], hatch_90s: [0.86, 0.75, 1.9, true], suv_10s: [0.95, 0.84, 2.28, true], pickup: [0.96, 0.88, 2.66, true], van: [1.03, 1.2, 2.7, true], van_closed: [1.03, 1.2, 2.7, true], camper: [1.12, 1.5, 3.0, true], ambulance: [1.03, 1.35, 2.8, true], trailer_open: [1.22, 0.5, 3.4, true], tractor: [0.95, 1.3, 1.8, true],
  cottage_a: [4.1, 3.0, 3.6, true], cottage_b: [4.7, 3.2, 3.9, true], shed: [2.0, 1.5, 1.6, true], woodstore: [1.9, 1.1, 0.7, true], bus_shelter: [1.65, 1.2, 0.95, true], kiosk: [2.1, 1.4, 1.4, true], barrier: [1.0, 0.5, 0.25, true], block_red: [0.6, 0.4, 0.25, true], block_white: [0.6, 0.4, 0.25, true], gate: [2.6, 0.5, 0.15, true],
  gazebo: [1.6, 1.3, 1.6, true], table: [0.9, 0.4, 0.4, false], mast: [0.9, 1.0, 1.5, true], tyre_stack: [0.3, 0.46, 0.3, true], bale: [0.65, 0.65, 0.65, true], crates: [0.8, 0.4, 0.5, false], pole_wood: [0.14, 4, 0.14, true], cabinet: [0.4, 0.6, 0.2, true], bin_glass: [0.8, 0.8, 0.8, true], billboard_wood: [2.2, 1.6, 0.5, true], billboard_steel: [3.1, 2.4, 0.5, true], letterbox_b: [0.8, 0.6, 0.2, false],
  /* only in one land each, see places.ts */ barn: [5.8, 3.2, 3.8, true], chapel: [2.2, 2.0, 3.6, true], shrine_a: [0.42, 1.0, 0.42, true], shrine_b: [0.28, 1.0, 0.28, true], hives: [2.2, 0.4, 0.35, true], teahouse: [5.6, 2.0, 3.6, true], vending: [1.15, 0.95, 0.42, true], bench: [0.9, 0.3, 0.45, true], nobori: [0.4, 1.3, 0.25, false], hokora: [0.75, 1.1, 0.65, true], stonelamp: [0.34, 0.9, 0.34, true], stonestep: [0.85, 0.1, 0.3, false],
};
const PAINT: [number, number, number][] = [[0.42, 0.43, 0.44], [0.62, 0.62, 0.60], [0.030, 0.032, 0.036], [0.33, 0.030, 0.026], [0.045, 0.085, 0.19], [0.055, 0.115, 0.075], [0.40, 0.34, 0.24], [0.12, 0.13, 0.145], [0.30, 0.16, 0.05], [0.10, 0.20, 0.24]];
const PLATE = { round: 'plate_round', triangle: 'plate_triangle', square: 'plate_square', wide: 'plate_wide', diamond: 'plate_square' } as const; export type Shape = keyof typeof PLATE;
/** Heights of the clamps behind each plate, see things.json. */
const CLAMPS: Record<Shape, number[]> = {round: [-0.13, 0.13], triangle: [-0.26, 0.11], square: [-0.18, 0.18], wide: [-0.13, 0.13], diamond: [-0.18, 0.18]};
const shapeOf = (f: string): Shape => /^jp_(left|right|bends|rocks)$/.test(f) ? 'diamond' : /_(\d\d|closed)$|^chains$/.test(f) ? 'round' : /_(left|right|bends|narrow|ice|moose|cross|steep|rocks)$/.test(f) ? 'triangle' : /place|ways|private|shut|public|danger/.test(f) ? 'wide' : 'square';

/** Collects things, sees to it that none stand in each other, in a tree or on the road. */
class Site {
  readonly things: Thing[] = []; readonly wires: Wire[] = []; readonly solid: Obstacle[] = []; readonly taken: Obstacle[] = [];
  constructor(readonly stage: Way, readonly room: Room | null) {}
  y(x: number, z: number): number { return this.stage.shape(x, z); }
  /** Metres to the nearest side road, for everything that does not belong on one. */ lanes: ((x: number, z: number) => number) | null = null;
  /** Is there room for a circle of this size? */
  free(x: number, z: number, r: number): boolean { if (this.lanes && this.lanes(x, z) < r + 0.3) return false; if (this.taken.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r)) return false; return !this.room || this.room.gap(x, z) >= Math.min(3.9, r); }
  /** Does this thing fit here, along its whole length and with `air` around it? */
  fits(name: string, x: number, z: number, yaw: number, air = 0.25): boolean { const b = BOX[name], r = Math.min(b[0], b[2]) + air, long = Math.max(b[0], b[2]) + air - r, a = b[2] >= b[0] ? yaw : yaw + Math.PI / 2, n = Math.max(1, Math.ceil(long / 0.8)); for (let i = -n; i <= n; i++) { const u = long * i / n; if (!this.free(x + Math.sin(a) * u, z + Math.cos(a) * u, r)) return false; } return true; }
  add(name: string, x: number, z: number, yaw: number, o: Partial<Thing> = {}): Thing {
    const t: Thing = { name, x, y: this.y(x, z), z, yaw, ...o, ...(LIVERY[name] ? { tint: LIVERY[name] } : {}) }, b = BOX[name], k = o.size ?? [1, 1, 1]; this.things.push(t); if (b) { const q: Obstacle = { x, y: t.y - 0.3, z, r: Math.hypot(b[0] * k[0], b[2] * k[2]), h: b[1] * 2 * k[1] + 0.3, kind: 'wall', box: { hx: b[0] * k[0], hy: b[1] * k[1] + 0.15, hz: b[2] * k[2], yaw } }; this.taken.push(q); if (b[3]) this.solid.push(q); } return t;
  }
  /** A thing with wheels stands as the ground does. */
  park(name: string, x: number, z: number, yaw: number, tint?: [number, number, number]): void { const f = [Math.sin(yaw) * 1.4, Math.cos(yaw) * 1.4], l = [Math.cos(yaw) * 0.75, -Math.sin(yaw) * 0.75], pitch = -Math.atan2(this.y(x + f[0], z + f[1]) - this.y(x - f[0], z - f[1]), 2.8), roll = Math.atan2(this.y(x + l[0], z + l[1]) - this.y(x - l[0], z - l[1]), 1.5); this.add(name, x, z, yaw, { pitch, roll, tint }); }
  /** A post with signs, top one first. `yaw`: the way they look. */
  post(x: number, z: number, yaw: number, faces: string[], back: string[] = []): void {
    const y = this.y(x, z); this.add('sign_post', x, z, yaw, { y: y - 0.05 }); let h = 2.62; for (const list of [faces, back]) { h = 2.62; const turn = list === back ? Math.PI : 0; for (const f of list) { const s = shapeOf(f), H = { round: 0.62, triangle: 0.80, square: 0.62, wide: 0.55, diamond: 0.86 }[s], a = yaw + turn; const mid = y + h - H / 2, k = s === 'wide' ? 1.1 : 1; this.add(PLATE[s], x, z, a, { y: mid, face: f, ...(s === 'diamond' ? { roll: Math.PI / 4 } : {}), ...(k > 1 ? { size: [k, k, 1] as [number, number, number] } : {}) }); for (const c of CLAMPS[s]) this.add('sign_clamp', x, z, a, { y: mid + c * k }); h -= H + 0.06; } }
  }
  /** A low board on two stakes, to be read by those who come along. */
  board(x: number, z: number, yaw: number, face: string): void { this.add('board_small', x, z, yaw, { face, crop: [0, 1] }); }
}

/** What differs from country to country: the signs, how far from the road they stand, who advertises, and whether there is room for more than that beside the road. */
interface Country { left: string; right: string; slow: string; mid: string; free: string; shut: string; off: number[]; prints: string[]; boards: number; roomy: boolean }
const SPONSORS = ['boreal', 'skarv', 'gruskraft', 'isegrim', 'hjulspor', 'korpila', 'causse', 'aska', 'harlan', 'oroshi', 'vintersol', 'grus'], COUNTRY: Record<LandName, Country> = {
  forest: { left: 'se_left', right: 'se_right', slow: 'se_30', mid: 'se_50', free: 'se_70', shut: 'se_shut', off: [1.5, 1.9, 2.4], prints: SPONSORS, boards: 9, roomy: true },
  midvinter: { left: 'se_left', right: 'se_right', slow: 'se_30', mid: 'se_50', free: 'se_70', shut: 'se_shut', off: [2.2, 2.6, 3.0], prints: ['vintersol', 'aska', 'skarv', 'gruskraft', 'korpila', 'harlan', 'isegrim', 'grus', 'boreal', 'causse', 'oroshi'], boards: 7, roomy: true },
  alps: { left: 'fr_left', right: 'fr_right', slow: 'fr_30', mid: 'fr_50', free: 'fr_70', shut: 'fr_shut', off: [0.95, 0.8], prints: ['causse', 'cote', 'oroshi', 'korpila', 'skarv', 'boreal', 'isegrim', 'harlan', 'grus', 'aska'], boards: 6, roomy: false },
  touge: { left: 'jp_left', right: 'jp_right', slow: 'jp_30', mid: 'jp_40', free: 'jp_40', shut: 'jp_shut', off: [0.95, 0.85], prints: ['oroshi', 'tofu', 'hjulspor', 'harlan', 'aska', 'skarv', 'isegrim', 'causse', 'grus', 'boreal'], boards: 5, roomy: false },
  hellas: { left: 'se_left', right: 'se_right', slow: 'fr_30', mid: 'fr_50', free: 'fr_70', shut: 'gr_shut', off: [1.5, 1.9, 2.4], prints: ['elies', 'causse', 'harlan', 'korpila', 'hjulspor', 'isegrim', 'boreal', 'skarv', 'oroshi', 'grus'], boards: 8, roomy: true },
};
const cache = new WeakMap<Stage, RoadWorld>();
/** All that belongs to the public road and its closure: the same for both ways, worked out once per stage. */
export function roadWorld(stage: Stage, scatter: Pick<Scatter, 'trees' | 'treeStart' | 'plants' | 'plantStart'>): RoadWorld {
  const known = cache.get(stage); if (known) return known; const S = new Site(stage, new Room(stage, scatter)), R = rng(stage.data.seed + 3301), D = stage.data, C = COUNTRY[stage.land], se = C.roomy, land = stage.land, pick = <T>(l: readonly T[]): T => l[Math.floor(R() * l.length)];
  // What only this land has comes first: it needs the most room. Snow lies on a thing in the same pose; the gate of the shrine stops a car with its two posts
  for (const t of places(stage).things) { if (t.wheels) S.park(t.name, t.x, t.z, t.yaw, t.tint); else S.add(t.name, t.x, t.z, t.yaw, { y: t.y, ...(t.tint ? { tint: t.tint } : {}) }); const last = S.things[S.things.length - 1]; if (t.over) S.things.push({ ...last, name: t.over }); if (t.name === 'torii') for (const u of [-1.4, 1.4]) { const q: Obstacle = { x: t.x + Math.cos(t.yaw) * u, y: t.y - 0.4, z: t.z - Math.sin(t.yaw) * u, r: 0.24, h: 3.4, kind: 'wall', box: { hx: 0.17, hy: 1.7, hz: 0.17, yaw: t.yaw } }; S.solid.push(q); S.taken.push(q); } }
  { const w = foldWalls(stage); S.solid.push(...w); S.taken.push(...w); } if (land === 'midvinter') for (const p of piles(stage)) S.things.push({ name: `snow_pile_${p.n}`, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
  const edge = (s: number, side: number, e: number) => stage.place(s, side * (stage.at(stage.w, s) / 2 + e)), open = (s: number, side: number): boolean => land === 'forest' || land === 'midvinter' || !S.room!.walled(s, side, 2) && stage.at(stage.banks[side > 0 ? 0 : 1], s) < 0.2 && !stage.alps!.edges.some(q => q.side === side && q.kind !== 'bank' && s > q.from - 3 && s < q.to + 3);
  /** A sign for those who drive along (`dir` 1) or against the stage: on their right-hand side. Looks up and down the road for a free spot. */
  const sign = (s0: number, dir: 1 | -1, faces: string[], back: string[] = []): boolean => { const side = -dir; for (let k = 0; k < 9; k++) { const s = s0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 5; if (s < 8 || s > stage.n - 8) continue; /* on the mountain between the tarmac and the wall */ for (const e of C.off) { const p = edge(s, side, e); if (Math.abs(p.y - stage.at(stage.py, s)) < 1.1 && S.free(p.x, p.z, se ? 0.35 : 0.2)) { S.post(p.x, p.z, p.yaw + (dir > 0 ? Math.PI : 0) + dir * 0.10, faces, back); return true; } } } return false; };

  // ---- Junctions: closed, with what people left there ----
  const cars = ['estate_80s', 'hatch_90s', 'suv_10s', 'pickup', 'estate_80s', 'hatch_90s', 'van_closed', 'camper'] as const;
  stage.lanes.forEach((l: Lane, k) => {
    const at = (t: number, d: number) => onLane(l, t, d), a = at(4.4, 0), help = k === Math.floor(stage.lanes.length / 2);
    if (k % 3 === 2) { const g = at(5.2, 0); S.add('gate', g.x, g.z, g.yaw); for (const d of [-1, 1]) for (const o of d > 0 ? [0, 0.72] : [0]) { const q = at(4.0 - o * 0.3, d * (3.1 + o)); if (S.free(q.x, q.z, 0.4)) S.add('tyre_stack', q.x, q.z, R() * 6.28, { tint: [[0.52, 0.52, 0.49], [0.44, 0.03, 0.025]][o ? 1 : 0] as [number, number, number] }); } } else for (const d of [-1.15, 1.15]) { const q = at(4.4 + R() * 0.4, d * 1.12); S.add('barrier', q.x, q.z, a.yaw + (R() - 0.5) * 0.16); }
    { const q = at(6.0, 0.1), y = S.y(q.x, q.z); for (const o of [-0.5, 0.5]) S.add('tape_post', q.x + Math.cos(q.yaw) * o, q.z - Math.sin(q.yaw) * o, q.yaw); for (const turn of [0, Math.PI]) S.add('plate_wide', q.x, q.z, q.yaw + turn, { y: y + 0.95, face: 'se_shut', size: [1.3, 1.3, 1] }); }
    for (const d of [-3.6, 3.6]) { const q = at(1.6, d * (0.9 + R() * 0.2)); S.add('cone', q.x, q.z, R() * 6.28); } { const q = at(9, -(l.half + 0.9)); if (S.free(q.x, q.z, 0.3)) S.post(q.x, q.z, q.yaw, ['se_closed'], l.home ? ['se_private'] : []); }
    if (l.home) { const q = at(3.2, 4.9); if (S.free(q.x, q.z, 0.6)) S.add(R() < 0.6 ? 'letterbox_b' : 'letterbox_a', q.x, q.z, l.hd[0] + Math.PI + 0.2); } else if (k % 4 === 1) { const q = at(8.5, l.half + 2.1); if (S.free(q.x, q.z, 1.1)) S.add('bin_glass', q.x, q.z, q.yaw + Math.PI / 2); }
    // Parked in the lay-by, nose out or in, not quite in line
    let t = BAY.from + 2.6; for (let i = 0; i < 4 && t < BAY.to - 1.5; i++) { const name = help && i === 0 ? 'ambulance' : k % 3 === 0 && i === 0 ? 'van' : pick(cars), long = BOX[name][2]; t += long; if (t > BAY.to + 0.5) break; if (R() < 0.82 || i < 2) { const q = at(t, l.bay * (l.half + 1.25 + R() * 0.25)); const yaw = q.yaw + (R() < 0.5 ? Math.PI : 0) + (R() - 0.5) * 0.09, tint = pick(PAINT); if (S.fits(name, q.x, q.z, yaw, 0.1)) S.park(name, q.x, q.z, yaw, tint); } t += long + 0.9 + R() * 1.6; }
    if (help) { const q = at(7.5, -l.bay * (l.half + 2.0)); if (S.free(q.x, q.z, 0.4)) S.post(q.x, q.z, l.hd[0] + Math.PI, ['radio']); }
    if (l.home) { // A cottage on its yard, seen between the trees
      const e = at(l.n - 1, 0), h = l.hd[l.n - 1], c = { x: e.x + Math.sin(h) * (YARD - 3.4), z: e.z + Math.cos(h) * (YARD - 3.4) }; S.add(k % 4 === 0 ? 'cottage_a' : 'cottage_b', c.x, c.z, h + Math.PI + (R() - 0.5) * 0.3, { y: S.y(e.x, e.z) - 0.05 }); const side = l.bay; const inward = (name: string, t: number, d: number, yaw: number, o: Partial<Thing> = {}, wheels = false) => { for (let k = 0; k < 9; k++) { const q = at(t, d * (1 - k * 0.07)); if (!S.fits(name, q.x, q.z, yaw, 0.1)) continue; if (wheels) S.park(name, q.x, q.z, yaw, o.tint); else S.add(name, q.x, q.z, yaw, o); return; } }; inward('shed', l.n - 3, side * (YARD - 1.2), h - side * Math.PI / 2, { y: S.y(e.x, e.z) - 0.05 }); inward('woodstore', l.n - 5, -side * (YARD - 2), h + side * Math.PI / 2); inward(R() < 0.4 ? 'tractor' : pick(cars), l.n - 2, -side * 3.6, h + 0.6 + R(), { tint: pick(PAINT) }, true);
    } else { const q = at(BAY.to + 5, 0); const name = k % 2 ? 'trailer_open' : 'pickup'; if (S.fits(name, q.x, q.z, q.yaw, 0.1)) S.park(name, q.x, q.z, q.yaw + Math.PI, pick(PAINT)); }
    // Told in good time on the road itself, both ways
    S.lanes = (x, z) => stage.laneRoom(x, z); sign(l.s - 95, 1, ['se_cross']); sign(l.s + 95, -1, ['se_cross']); const right = l.side < 0; sign(l.s - 13, 1, [right ? 'se_ways1' : 'se_ways2']); sign(l.s + 13, -1, [right ? 'se_ways2' : 'se_ways1']); S.lanes = null;
  });

  // ---- Signs of a public road ----
  S.lanes = (x, z) => stage.laneRoom(x, z);
  const last = [-999, -999]; const once = (s: number, dir: 1 | -1, gap: number) => { const i = dir > 0 ? 0 : 1; if (Math.abs(s - last[i]) < gap) return false; last[i] = s; return true; };
  for (const n of D.notes) if (n.dir && n.grade <= 4) { const end = Math.min(stage.n - 10, n.s + n.radius * n.angle / 57.3); if (once(n.s, 1, 170)) sign(n.s - 62, 1, [n.dir > 0 ? C.left : C.right, ...(n.grade <= 2 ? [C.slow] : n.grade === 3 ? [C.mid] : [])]); if (once(end, -1, 170)) sign(end + 62, -1, [n.dir > 0 ? C.right : C.left, ...(n.grade <= 2 ? [C.slow] : [])]); }
  for (let s = 300; s < stage.n - 200; s += 780 + R() * 260) { sign(s, 1, [C.free]); sign(s + 60, -1, [C.free]); }
  if (land === 'touge') { sign(D.startS + 70, 1, ['jp_place2'], ['jp_place1']); sign(D.finishS - 70, 1, ['jp_place2'], ['jp_place1']); for (const f of [0.28, 0.52, 0.81]) { sign(stage.n * f, 1, ['jp_rocks']); sign(stage.n * f + 170, 1, ['jp_bends']); sign(stage.n * f - 120, -1, ['jp_bends']); } }
  else if (land === 'hellas') { sign(D.startS + 74, 1, ['gr_place1'], ['gr_place1']); sign(D.finishS - 74, 1, ['gr_place1'], ['gr_place1']); for (const f of [0.18, 0.44, 0.77]) { sign(stage.n * f, 1, ['fr_rocks']); sign(stage.n * f + 210, -1, ['fr_rocks']); sign(stage.n * f + 330, 1, ['se_bends']); } }
  else if (se) { for (const f of [0.22, 0.63]) { sign(stage.n * f, 1, ['se_moose']); sign(stage.n * f + 420, -1, ['se_moose']); } sign(D.startS + 78, 1, ['se_place1'], ['se_place2']); sign(D.finishS - 78, 1, ['se_place2'], ['se_place1']); sign(stage.n * 0.41, 1, ['se_meet']); sign(stage.n * 0.77, -1, ['se_meet']); }
  else { const H = stage.alps!.houses.map(h => h.s), top = Math.max(0, ...H); sign(12, 1, ['fr_place1', 'fr_50']); if (top) { sign(top + 26, -1, ['fr_place1', 'fr_50']); sign(top + 40, 1, ['chains', 'fr_ice']); } for (const f of [0.35, 0.72]) { sign(stage.n * f, -1, ['fr_steep']); sign(stage.n * f + 130, 1, ['fr_rocks']); sign(stage.n * f + 200, 1, ['fr_ways1']); sign(stage.n * f - 160, -1, ['fr_ways2']); } sign(D.finishS + 40, 1, ['fr_place2']); }

  // ---- Bus stop: a shelter on a straight, forest only ----
  if (land === 'forest') for (let t = 0; t < 60; t++) { const s = 380 + R() * (stage.n - 760), side = R() < 0.5 ? 1 : -1, p = edge(s, side, 3.4); if (Math.abs(stage.at(stage.kv, s)) > 0.004 || Math.abs(p.y - stage.at(stage.py, s)) > 0.6 || !S.fits('bus_shelter', p.x, p.z, p.yaw + Math.PI / 2, 0.3) || stage.lanes.some(l => Math.abs(l.s - s) < 22)) continue; S.add('bus_shelter', p.x, p.z, p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2)); const q = edge(s + 4, side, 1.6); S.post(q.x, q.z, q.yaw + (side < 0 ? Math.PI : 0), ['se_bus'], ['se_bus']); break; }

  // ---- Billboards where one sees them coming, for each way about the same number ----
  const prints = C.prints; let turn = Math.floor(R() * prints.length); const boards = C.boards, gapS = (stage.n - 420) / boards;
  for (let k = 0; k < boards; k++) { let best: { s: number; side: number; e: number; v: number } | null = null; const dir = k % 2 ? -1 : 1; for (let t = 0; t < 60; t++) { const s = 200 + (k + R()) * gapS, side = R() < 0.5 ? 1 : -1, e = 5.5 + R() * 8; if (!open(s, side)) continue; const p = edge(s, side, e), h = p.y - stage.at(stage.py, s); if (h < -1.5 || h > 3.5 || !S.free(p.x, p.z, 2.3)) continue; let v = R() * 0.6 - Math.abs(h) * 0.35 - e * 0.05; for (let q = 1; q <= 7; q++) { const a = edge(Math.max(2, Math.min(stage.n - 3, s - dir * q * 6)), side, e * (1 - q / 8)); v += Math.min(1.2, S.room!.gap(a.x, a.z)) * 0.5; } if (!best || v > best.v) best = { s, side, e, v }; } if (!best || best.v < 1.6) continue; const p = edge(best.s, best.side, best.e), big = best.e > 8.5 && k % 3 === 0; S.add(big ? 'billboard_steel' : 'billboard_wood', p.x, p.z, p.yaw + (dir > 0 ? Math.PI : 0) - best.side * dir * -0.30, { face: prints[turn++ % prints.length], ...(big ? {} : { size: [1.2, 0.9, 1] }) }); }

  // ---- Telephone lines: two stretches of poles where the forest leaves room ----
  if (land !== 'alps') for (const part of land === 'touge' ? [0.08, 0.36, 0.62] : [0.12, 0.55]) { let best: { x: number; z: number; yaw: number }[] = [], top = -1; for (let t = 0; t < 40; t++) { const side = R() < 0.5 ? 1 : -1, s0 = stage.n * (part + R() * 0.26), row: typeof best = []; let v = 0; for (let i = 0; i < 9; i++) { const s = s0 + i * 41; if (s > stage.n - 60) break; let got = null; for (const e of land === 'touge' ? [2.5, 3.1, 3.8, 4.6] : [5.2, 6.1, 7, 4.5]) { const p = edge(s, side, e); if (S.free(p.x, p.z, land === 'touge' ? 0.4 : 0.7)) { got = { x: p.x, z: p.z, yaw: p.yaw }; break; } } if (!got) break; row.push(got); const m = edge(s + 20, side, 5.6); v += 1 + Math.min(1.5, S.room!.gap(m.x, m.z)); } if (row.length > 4 && v > top) { top = v; best = row; } }
    best.forEach((p, i) => { S.add('pole_wood', p.x, p.z, p.yaw); if (!i) return; const q = best[i - 1]; for (const o of [-0.55, 0, 0.55]) { const y = (w: typeof p) => S.y(w.x, w.z) + (o ? 7.25 : 7.75); S.wires.push({ a: [q.x + Math.cos(q.yaw) * o, y(q), q.z - Math.sin(q.yaw) * o], b: [p.x + Math.cos(p.yaw) * o, y(p), p.z - Math.sin(p.yaw) * o], sag: 0.75 }); } }); }

  // ---- Both ends of the closed piece: blocks across the road, cars of those who wait or work here, tents, timing, light ----
  for (const end of [0, 1]) {
    const s = end ? stage.n - 7 : 6, dir = end ? 1 : -1, w = stage.at(stage.w, s) / 2; for (let i = 0, d = -w - 0.4; d < w + 0.6; i++, d += 1.24) { const p = stage.place(s, d + 0.3); S.add(i % 2 ? 'block_white' : 'block_red', p.x, p.z, p.yaw + (R() - 0.5) * 0.06); } for (const q of [-1, 1]) { const p = stage.place(s - dir * 1.3, q * (w + 0.2)); S.board(p.x, p.z, p.yaw + (end ? 0 : Math.PI), C.shut); S.board(p.x, p.z, p.yaw + (end ? Math.PI : 0), C.shut); }
    const mid = end ? stage.n - 44 : D.startS, spot = (name: string, s0: number, e0: number, r: number, turnTo: number, o: Partial<Thing> = {}, wheels = false): boolean => { for (let t = 0; t < 40; t++) { const side = (t + end) % 2 ? 1 : -1, s1 = Math.max(9, Math.min(stage.n - 9, s0 + (R() - 0.5) * (6 + t))), e = e0 + R() * (0.6 + t * 0.12), p = edge(s1, side, e); if (!open(s1, side) || Math.abs(p.y - stage.at(stage.py, s1)) > 1.3 || !S.free(p.x, p.z, r)) continue; const yaw = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + turnTo; if (!S.fits(name, p.x, p.z, yaw, 0.15)) continue; if (wheels) S.park(name, p.x, p.z, yaw, o.tint); else S.add(name, p.x, p.z, yaw, o); return true; } return false; };
    if (spot('gazebo', mid - dir * 2, 4.6, 1.9, 0, { tint: [0.52, 0.035, 0.03] })) { const g = S.things[S.things.length - 1], y = g.yaw; S.add('table', g.x + Math.sin(y) * 0.5, g.z + Math.cos(y) * 0.5, y); S.add('crates', g.x - Math.sin(y) * 1.0 + Math.cos(y) * 0.8, g.z - Math.cos(y) * 1.0 - Math.sin(y) * 0.8, y + 0.4); S.add('extinguisher', g.x + Math.sin(y) * 1.5 + Math.cos(y) * 1.4, g.z + Math.cos(y) * 1.5 - Math.sin(y) * 1.4, y); }
    spot('van', mid - dir * -16, 4.8, 1.6, Math.PI / 2, { tint: PAINT[1] }, true); spot('ambulance', mid - dir * -26, 4.9, 1.6, -Math.PI / 2, {}, true); spot('mast', mid - dir * 12, 4.6, 1.2, 0.3); if (se) { spot('kiosk', mid - dir * -34, 5.2, 1.9, 0); spot('estate_80s', mid - dir * -40, 4.8, 1.4, Math.PI / 2 + 0.05, { tint: pick(PAINT) }, true); }
    if (!se) for (const [name, o] of [['van', 7], ['ambulance', 14]] as const) { const p = stage.place(s - dir * o, dir * (w - 1.25)); S.park(name, p.x, p.z, p.yaw + (end ? Math.PI : 0), name === 'van' ? PAINT[1] : undefined); }
    if (se) for (const q of [-1, 1]) for (const o of [0, 3.15, 6.3]) { const s1 = mid + 12 + o, p = edge(s1, q, 1.9); if (open(s1, q) && S.free(p.x, p.z, 0.5) && Math.abs(p.y - stage.at(stage.py, s1)) < 0.7) S.add('banner_fence', p.x, p.z, p.yaw + (q > 0 ? -Math.PI / 2 : Math.PI / 2), { face: prints[(turn++) % prints.length], crop: [0.12, 0.72] }); }
  }
  // ---- The mountain has no room beside its road: banners along walls and rails where people watch, cars in the few level pockets ----
  if (!se) {
    const spots = [D.startS + 12, D.finishS - 16, ...D.notes.filter(n => n.dir && n.grade <= 2).map(n => n.s + n.radius * n.angle / 57.3 / 2)]; for (const s0 of spots) for (const side of [1, -1]) for (let k = -2; k <= 2; k++) { const s = s0 + k * 3.2 / Math.max(0.4, 1 - stage.at(stage.kv, s0) * side * stage.at(stage.w, s0) / 2); if (s < 6 || s > stage.n - 6 || !S.room!.walled(s, side, 2)) continue; const p = edge(s, side, 1.12); S.add('banner_fence', p.x, p.z, p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2), { face: prints[(turn + k + 7) % prints.length], crop: [0.12, 0.72] }); if (k === 2) turn++; }
    let was = -200; for (let s = 90; s < stage.n - 90; s++) for (const side of [1, -1]) { if (s - was < 130 || !open(s, side)) continue; let level = true; for (let a = -3; a <= 3 && level; a += 1.5) for (const e of [2.6, 4, 5.4]) { const q = edge(s + a, side, e); if (Math.abs(q.y - stage.at(stage.py, s + a)) > 0.75) level = false; } const p = edge(s, side, 4.1); if (!level || !S.free(p.x, p.z, 1.3)) continue; was = s; S.park(pick(['estate_80s', 'hatch_90s', 'suv_10s', 'van_closed'] as const), p.x, p.z, p.yaw + (R() < 0.5 ? Math.PI : 0), pick(PAINT)); const q = edge(s + 4.6, side, 3.8); if (S.free(q.x, q.z, 1.3)) S.park(pick(['hatch_90s', 'suv_10s', 'camper'] as const), q.x, q.z, q.yaw + (R() - 0.5) * 0.1, pick(PAINT)); }
  }
  const out = { things: S.things, wires: S.wires, solid: S.solid, taken: S.taken }; cache.set(stage, out); return out;
}

/** What tells the crew about the stage: it stands the way that is driven. Arch, clock, light beams and the boards every rally driver knows. */
export function rallyBoards(way: Way, alps: boolean): Thing[] {
  const S = new Site(way, null), D = way.data, at = (s: number, side: number, e: number) => way.place(Math.max(2, Math.min(way.n - 3, s)), side * (way.at(way.w, s) / 2 + e));
  for (const [s, f] of [[D.startS - 26, 'clock'], [D.startS - 3, 'flag_start'], [D.finishS - 96, 'flag_yellow'], [D.finishS, 'flag_red'], [D.finishS + 62, 'stop']] as const) if (s > 4 && s < way.n - 5) for (const side of [1, -1]) { const p = at(s, side, 1.45); S.post(p.x, p.z, p.yaw + Math.PI + side * 0.12, [f]); }
  { const p = at(D.startS + 0.5, 1, 1.0); S.add('clock', p.x, p.z, p.yaw + Math.PI - 0.55); } for (const s of [D.startS + 4.6, D.finishS]) for (const side of [1, -1]) { const p = at(s, side, 0.55); S.add('beam', p.x, p.z, p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2)); }
  for (const a of arches(way, alps)) { S.add('arch', a.x, a.z, a.yaw, { y: a.y, size: a.size, face: a.face, tint: a.end ? [0.62, 0.62, 0.59] : [0.40, 0.022, 0.018] }); S.add('arch_legs', a.x, a.z, a.yaw, { y: a.y, size: a.size, face: 'leg' }); for (const d of [1, -1]) { const q = at(a.s - 3.2, d, alps ? 0.75 : 2.4); if (Math.abs(q.y - way.at(way.py, a.s - 3.2)) < 0.9) S.add('flagpole', q.x, q.z, q.yaw + Math.PI + d * 0.2, { face: d > 0 ? 'feather_red' : 'feather_dark' }); } }
  return S.things;
}
/** The blown-up arches over the start and the finish. On narrow roads they are a little slimmer, and they stand so deep that no leg floats on a slope. */
export function arches(way: Way, alps: boolean): { s: number; x: number; y: number; z: number; yaw: number; size: [number, number, number]; face: string; end: boolean }[] {
  const D = way.data; return [D.startS + 7, D.finishS].map((s, i) => { const k = way.at(way.w, s) > 6.6 ? 1 : 0.9, p = way.place(s, 0), legs = [1, -1].map(d => { const q = way.place(s, d * LEG * k); return way.shape(q.x, q.z); }); return { s, x: p.x, y: Math.min(p.y - 0.05, Math.min(...legs) + 0.35), z: p.z, yaw: p.yaw + Math.PI, size: [k, 1, 1], face: alps ? ['depart', 'arrivee'][i] : ['start', 'finish'][i], end: i > 0 }; });
}
/** Metres from the middle of the road to the middle of a leg. */ const LEG = 5.26;
/** Their legs, for the physics: which end has which arch depends on the way the stage is driven. */
export function archLegs(way: Way, alps: boolean): Obstacle[] { return arches(way, alps).flatMap(a => [1, -1].map((d): Obstacle => { const q = way.place(a.s, d * LEG * a.size[0]); return { x: q.x, y: a.y - 0.4, z: q.z, r: 0.75, h: 4.6, kind: 'wall', box: { hx: 0.5, hy: 2.3, hz: 0.52, yaw: a.yaw } }; })); }
