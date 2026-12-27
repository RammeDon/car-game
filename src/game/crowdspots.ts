import { grandstand } from './paddock.ts';
import type { Obstacle } from '../physics/sim.ts';
import { boxRoom, HOUSES, houses, solidEdges } from './edges.ts';
import { roadWorld } from './roadworld.ts';
import { rng, WORLD } from './layout.ts';
import { CHUNK, CHUNKS, type Scatter, STRIDE } from './scatter.ts';
import type { RoadPoint, Stage } from './stage.ts';

/** How many people stand beside the road: none, about 90 or about 320 per stage. */
export type Amount = 'off' | 'few' | 'many';
export const TOTAL: Record<Amount, number> = { off: 0, few: 90, many: 320 };
export type GatheringKind = 'start' | 'finish' | 'corner' | 'jump' | 'village' | 'pair';
/** Somebody's place. `ax`, `az`: the way out of danger, `room`: how many metres are free in that direction. `rank` 0-1 orders the people of a stage, so that a smaller crowd is a part of the larger one. */
export interface Seat { x: number; y: number; z: number; /** Facing the road. */ yaw: number; g: number; job: 'fan' | 'marshal' | 'medic'; ax: number; az: number; room: number; rank: number; /** Metres along the stage, and from the edge of the road. */ s: number; e: number; /** The knot of people this one belongs to, and where its middle is. */ knot: number; kx: number; kz: number }
export interface Post3 { x: number; y: number; z: number }
export interface Gathering { kind: GatheringKind; s: number; side: 1 | -1; /** Middle on the ground. */ x: number; y: number; z: number; /** Posts the tape hangs on, empty where a wall or rail does its work. */ tape: Post3[]; first: number; count: number }
export interface CrowdSpots { seats: Seat[]; gatherings: Gathering[] }

/** Closest to the edge of the road: in the open, behind a wall or rail, and where rock faces stand beside the road, which reach that far back. */
export const OPEN = 5, BEHIND = 2.75, ROCKY = 6.5;
/** Steepest ground anybody stands on (rise per metre): 25 degrees. */
export const STEEP = Math.tan(25 / 57.2958);
/** How far below the road somebody still sees it, and how far above it people climb. */
export const LOW = -1.7, HIGH = 8.5;
/** Which piles of timber lie in the forest: their middle, and which way they run. The furniture draws them, people keep away. */
export function piles(stage: Stage): { s: number; side: 1 | -1; x: number; y: number; z: number; yaw: number; n: number }[] {
  const out: ReturnType<typeof piles> = []; if (stage.alps && stage.land !== 'midvinter') return out; const R = rng(stage.data.seed + 77);
  for (let k = 0; k < 9; k++) { const s = 330 + k * 520 + R() * 120, side = R() < 0.5 ? 1 : -1, n = 6 + Math.floor(R() * 3); if (s > stage.n - 60) continue; const p = stage.place(s, side * (stage.at(stage.w, s) / 2 + 5.2)); out.push({ s, side, ...p, n }); } return out;
}

/** Height of the ground as it is drawn: the stage on the half-metre grid of world.worker.ts, straight in between. */
export function drawn(stage: Stage, x: number, z: number): number { const u = (x + WORLD / 2) * 2 - 0.5, v = (z + WORLD / 2) * 2 - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = (p: number, q: number) => stage.shape((p + 0.5) / 2 - WORLD / 2, (q + 0.5) / 2 - WORLD / 2); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }

/** Where on a stage a person can stand. Knows trees, rocks, walls, houses and every part of the road. */
export class Room {
  private p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; private boxes = new Map<number, Obstacle[]>(); private piles: ReturnType<typeof piles>; private barrier: [Uint8Array, Uint8Array]; private rock: [Uint8Array, Uint8Array]; private lamps: { x: number; z: number }[]; e = 0; s = 0; side: 1 | -1 = 1; y = 0;
  constructor(readonly stage: Stage, private scatter: Pick<Scatter, 'trees' | 'treeStart' | 'plants' | 'plantStart'>) {
    if (stage.alps) this.fill(solidEdges(stage));
    this.piles = piles(stage); this.barrier = [new Uint8Array(stage.n), new Uint8Array(stage.n)]; this.rock = [new Uint8Array(stage.n), new Uint8Array(stage.n)]; this.lamps = (stage.alps?.lamps ?? []).map(l => stage.place(l.s, l.side * (stage.at(stage.w, l.s) / 2 + (l.s < stage.data.startS + 20 && l.s > stage.data.startS + 10 || l.s > stage.data.finishS - 10 ? 3.4 : 2.5))));
    for (const g of stage.alps?.edges ?? []) if (g.kind === 'rock') this.rock[g.side > 0 ? 0 : 1].fill(1, Math.max(0, Math.round(g.from) - 5), Math.min(stage.n, Math.round(g.to) + 5));
    for (const g of stage.alps?.edges ?? []) if (g.kind === 'wall' || g.kind === 'rail') for (let i = Math.max(0, Math.round(g.from) + 1); i < Math.min(stage.n, g.to); i++) this.barrier[g.side > 0 ? 0 : 1][i] = 1;
  }
  /** More things to keep clear of. */
  fill(list: Obstacle[]): void {
    for (const o of list) for (let a = Math.floor((o.x - o.r - 4) / 16); a <= Math.floor((o.x + o.r + 4) / 16); a++) for (let b = Math.floor((o.z - o.r - 4) / 16); b <= Math.floor((o.z + o.r + 4) / 16); b++) { const k = a * 4096 + b; let l = this.boxes.get(k); if (!l) this.boxes.set(k, l = []); l.push(o); }
  }
  /** Is there a wall or rail between the road and this side, all along the metres around `s`? */
  walled(s: number, side: number, reach = 5): boolean { const b = this.barrier[side > 0 ? 0 : 1]; for (let i = Math.max(0, Math.round(s) - reach); i <= Math.min(this.stage.n - 1, Math.round(s) + reach); i++) if (!b[i]) return false; return true; }
  /** Closest allowed distance from the edge of the road at a place along it. */
  least(s: number, side: number): number { return this.rock[side > 0 ? 0 : 1][Math.max(0, Math.min(this.stage.n - 1, Math.round(s)))] ? ROCKY : this.walled(s, side) ? BEHIND : OPEN; }
  /** Metres to the nearest thing in the way, at most 4: trunks, low branches, rocks, stumps, timber, walls and houses. */
  gap(x: number, z: number): number {
    const { trees, treeStart, plants, plantStart } = this.scatter, c0 = Math.floor((x - 4 + 1024) / CHUNK), c1 = Math.floor((x + 4 + 1024) / CHUNK), r0 = Math.floor((z - 4 + 1024) / CHUNK), r1 = Math.floor((z + 4 + 1024) / CHUNK); let m = 4;
    for (let r = Math.max(0, r0); r <= Math.min(CHUNKS - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(CHUNKS - 1, c1); c++) {
      const k = r * CHUNKS + c;
      for (let i = treeStart[k] * STRIDE; i < treeStart[k + 1] * STRIDE; i += STRIDE) { const h = trees[i + 3], small = trees[i + 5] > 2 && trees[i + 5] < 6; m = Math.min(m, Math.hypot(trees[i] - x, trees[i + 2] - z) - (small ? Math.min(1.5, 1.7 * h + 0.10) : 0.24 * h + 0.05)); }
      for (let i = plantStart[k] * STRIDE; i < plantStart[k + 1] * STRIDE; i += STRIDE) { const kind = plants[i + 5], h = plants[i + 3], r = kind >= 12 && kind < 25 ? (h > 0.14 ? h * 1.0 : -1) : kind === 25 || kind === 26 ? h * 0.7 : kind === 27 || kind === 28 ? h * 1.6 : kind >= 8 && kind < 12 ? h * 0.35 : -1; if (r > 0) m = Math.min(m, Math.hypot(plants[i] - x, plants[i + 2] - z) - r); }
    }
    for (const q of this.piles) { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) + Math.abs(dz) < 14) { const c = Math.cos(q.yaw), n = Math.sin(q.yaw), u = Math.abs(dx * c - dz * n) - 2.5, v = Math.abs(dx * n + dz * c) - q.n * 0.2; m = Math.min(m, Math.hypot(Math.max(0, u), Math.max(0, v)) || Math.max(u, v)); } }
    for (const q of this.lamps) if (Math.abs(q.x - x) + Math.abs(q.z - z) < 6) m = Math.min(m, Math.hypot(q.x - x, q.z - z) - 0.5);
    const l = this.boxes.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)); return l ? Math.min(m, boxRoom(l, x, z, this.stage.shape(x, z) + 0.1)) : m;
  }
  /** Steepness of the ground, metres per metre, as wide as a person stands. */
  slope(x: number, z: number): number { const S = this.stage, r = 0.3; return Math.hypot(S.shape(x + r, z) - S.shape(x - r, z), S.shape(x, z + r) - S.shape(x, z - r)) / (2 * r); }
  /** May somebody stand here? Leaves the distance from the road in `e`, the metre and side in `s` and `side`, the height in `y`. */
  free(x: number, z: number, body = 0.34): boolean {
    const S = this.stage; if (!S.project(x, z, this.p)) return false; this.s = this.p.s; this.side = this.p.d >= 0 ? 1 : -1; this.e = this.p.dist - S.at(S.w, this.p.s) / 2; if (this.e < this.least(this.s, this.side)) return false; const rise = (this.y = S.shape(x, z)) - S.at(S.py, this.s); return rise > LOW && rise < HIGH && this.slope(x, z) <= STEEP && this.gap(x, z) >= body && Math.abs(drawn(S, x, z) - this.y) < 0.0899; // the ground is drawn a little coarser than it is
  }
}

interface Wish { kind: GatheringKind; s: number; side: 1 | -1; want: number }
const TIGHT = [26, 24, 20, 13, 9, 5, 0];
/** Where people like to gather on a stage, best places first come first served. Always worked out for the stage as it was built, so both directions share them. */
function wishes(stage: Stage, R: () => number): Wish[] {
  const D = stage.data, out: Wish[] = [], busy = (s: number, d: number) => out.some(w => Math.abs(w.s - s) < d), both = (kind: GatheringKind, s: number, a: number, b: number) => { const k = R() < 0.5 ? 1 : -1; out.push({ kind, s, side: k as 1 | -1, want: a }, { kind, s: s + (R() - 0.5) * 6, side: -k as 1 | -1, want: b }); };
  // Start and finish of both directions: what is the start one way is just behind the finish the other way
  both('start', D.startS + 5, 26, 18); both('finish', D.startS + 48, 9, 7); both('finish', D.finishS - 7, 28, 20); both('start', stage.n - 44, 9, 6);
  for (const n of D.notes) if (n.extra === 'jump' || n.extra === 'big') both('jump', n.s + 14, 17, 12);
  if (stage.alps?.houses.length) { const h = stage.alps.houses.map(q => q.s), a = Math.max(...h); for (let s = D.startS + 85; s < a; s += 42 + R() * 16) if (!busy(s, 30)) both('village', s, 8, 6); }
  // The middle of every bend, weighted by how tight it is
  const bends = D.notes.filter(n => n.dir && n.grade < 6).map(n => { let sum = 0, at = 0; for (let i = Math.round(n.s) - 5; i < Math.min(stage.n - 1, n.s + n.radius * n.angle / 57.3 + 45); i++) { const k = Math.max(0, stage.kv[Math.max(0, i)] * n.dir); sum += k; at += k * i; } return { n, s: sum > 0 ? at / sum : n.s }; }).sort((a, b) => a.n.grade - b.n.grade || b.n.angle - a.n.angle);
  let room = 12; for (const { n, s } of bends) { if (room <= 0 || s < 130 || s > stage.n - 160 || busy(s, 120)) continue; room--; const w = TIGHT[n.grade], out1 = -n.dir as 1 | -1; out.push({ kind: 'corner', s: s + (R() - 0.3) * 8, side: out1, want: w }); if (n.grade <= 2) out.push({ kind: 'corner', s: s + (R() - 0.5) * 16, side: n.dir as 1 | -1, want: Math.round(w * 0.45) }); }
  for (const n of D.notes) if (n.extra === 'crest' && !busy(n.s, 130) && R() < 0.6) out.push({ kind: 'jump', s: n.s + 10, side: R() < 0.5 ? 1 : -1, want: 6 });
  return out;
}

const cache = new WeakMap<Stage, CrowdSpots>();
/** The places of a full crowd. The same every time for the same stage. */
function everybody(stage: Stage, scatter: Pick<Scatter, 'trees' | 'treeStart' | 'plants' | 'plantStart'>): CrowdSpots {
  const known = cache.get(stage); if (known) return known;
  const R = rng(stage.data.seed + 4711), room = new Room(stage, scatter), world = roadWorld(stage, scatter), seats: Seat[] = [], gatherings: Gathering[] = [], bell = () => (R() + R() + R()) / 1.5 - 1; let knots = 0; room.fill(world.taken);
  const near = new Map<number, Seat[]>(), key = (x: number, z: number) => Math.floor((x + 1024) / 2) * 2048 + Math.floor((z + 1024) / 2), alone = (x: number, z: number, d: number) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of near.get(key(x + a * 2, z + b * 2)) ?? []) if (Math.hypot(q.x - x, q.z - z) < d) return false; return true; };
  const put = (x: number, z: number, g: number, job: Seat['job'], knot: number, kx: number, kz: number, turn: number, apart = 0.62): boolean => {
    if (!alone(x, z, apart) || !room.free(x, z)) return false; const { s, e, side } = room, q = stage.place(s, 0), yaw = q.yaw + side * -Math.PI / 2, ax = Math.cos(q.yaw) * side, az = -Math.sin(q.yaw) * side; let back = 0;
    for (let d = 0.5; d <= 4; d += 0.5) { const bx = x + ax * d, bz = z + az * d; if (room.gap(bx, bz) < 0.28 || room.slope(bx, bz) > 0.8) break; back = d; }
    const seat: Seat = { x, y: drawn(stage, x, z), z, yaw: yaw + turn, g, job, ax, az, room: back, rank: 0, s, e, knot, kx, kz }; seats.push(seat); const k = key(x, z); let l = near.get(k); if (!l) near.set(k, l = []); l.push(seat); return true;
  };
  const list = wishes(stage, R), pairs: Wish[] = []; for (let s = 170; s < stage.n - 170; s += 90 + R() * 160) if (!list.some(w => Math.abs(w.s - s) < 75)) pairs.push({ kind: 'pair', s, side: R() < 0.5 ? 1 : -1, want: 1 + Math.floor(R() * 2.6) });
  const spare = TOTAL.many - pairs.reduce((a, w) => a + w.want, 0) - 26, scale = spare * (stage.alps ? 1.25 : 1.15) / list.reduce((a, w) => a + w.want, 0); let left = TOTAL.many, owed = 0;
  for (const w of [...pairs, ...list.map(w => ({ ...w, want: Math.max(3, Math.round(w.want * scale)) }))]) {
    const g = gatherings.length, first = seats.length, pair = w.kind === 'pair', long = pair ? 3 : Math.min(38, 7 + w.want * 0.72), want = Math.min(left, w.want + (pair ? 0 : Math.min(owed, Math.ceil(w.want * 0.5)))); let tries = 0, got = 0, vain = 0; if (want <= 0) break;
    while (got < want && tries++ < 120 && vain < 26) {
      // A knot of friends: the best of a few places, up on a bank or right at the tape
      const size = Math.min(want - got, pair ? want : 1 + Math.floor(R() ** 1.3 * 5.2)); let best = -1e9, bx = 0, bz = 0; for (let t = 0; t < 7; t++) { const s = Math.max(6, Math.min(stage.n - 7, w.s + bell() * long * (0.5 + tries * 0.012))), e = room.least(s, w.side) + 0.35 + Math.abs(bell()) * (pair ? 5 : 4.2) + tries * 0.02, q = stage.place(s, w.side * (stage.at(stage.w, s) / 2 + e)); if (!room.free(q.x, q.z, 0.4)) continue; const rise = room.y - stage.at(stage.py, room.s), v = Math.max(-1.5, Math.min(2.6, rise)) * 0.55 - (room.e - room.least(room.s, room.side)) * 0.17 + R() * 0.8; if (v > best) { best = v; bx = q.x; bz = q.z; } }
      if (best < -1e8) { vain++; continue; } const knot = knots++, turn0 = R() * 6.28; for (let k = 0, t = 0; k < size && t < size * 5; t++) { const a = turn0 + t * 2.4 + R() * 0.7, r = size === 1 ? 0 : 0.36 + 0.16 * Math.sqrt(size) * (0.6 + R()) + t * 0.05; if (put(bx + Math.sin(a) * r, bz + Math.cos(a) * r, g, 'fan', knot, bx, bz, (R() - 0.5) * 0.5)) { k++; got++; } }
    }
    owed += w.want - got; if (!got) continue; left -= got; const here = seats.slice(first), lo = Math.min(...here.map(q => q.s)), hi = Math.max(...here.map(q => q.s)), mid = here.reduce((a, q) => [a[0] + q.x / got, a[1] + q.y / got, a[2] + q.z / got], [0, 0, 0]), tape: Post3[] = [];
    if (!pair) {
      const a = Math.max(4, lo - 1.6), b = Math.min(stage.n - 5, hi + 1.6), n = Math.max(2, Math.ceil((b - a) / 3.1)); for (let k = 0; k <= n; k++) { const s = a + (b - a) * k / n; if (room.walled(s, w.side, 1)) continue; const p = stage.place(s, w.side * (stage.at(stage.w, s) / 2 + room.least(s, w.side) - 0.55)); if (room.gap(p.x, p.z) > 0.12) tape.push({ x: p.x, y: drawn(stage, p.x, p.z), z: p.z }); }
      // Marshals keep an eye on both ends, two medics wait at the start
      const ends: ['marshal' | 'medic', number][] = [['marshal', a - 0.9]]; if (got > 9) ends.push(['marshal', b + 0.9]); if (w.kind === 'start' && got > 14) ends.push(['medic', b + 2.4], ['medic', b + 3.3]);
      for (const [job, s0] of ends) for (let t = 0; t < 14 && left > 0; t++) { const s = Math.max(3, Math.min(stage.n - 4, s0 + (t ? (R() - 0.5) * t * 0.7 : 0))), p = stage.place(s, w.side * (stage.at(stage.w, s) / 2 + room.least(s, w.side) + 0.25 + R() * (0.3 + t * 0.12))); if (put(p.x, p.z, g, job, knots, p.x, p.z, (R() - 0.5) * 0.3)) { knots++; left--; break; } }
    }
    gatherings.push({ kind: w.kind, s: w.s, side: w.side, x: mid[0], y: mid[1], z: mid[2], tape, first, count: seats.length - first });
  }
  // Who stays when only a few come: some of every gathering, whole knots of friends where possible, and always the marshals of the larger ones
  for (const q of gatherings) { const own = seats.slice(q.first, q.first + q.count), names = [...new Set(own.map(o => o.knot))].map(k => ({ k, v: R() })).sort((a, b) => a.v - b.v); let c = 0; for (const { k } of names) for (const o of own) if (o.knot === k) o.rank = (c++ + R() * 0.9) / q.count + (q.kind === 'pair' ? 0.12 : 0); for (const o of own) if (o.job === 'marshal' && q.count > 12) o.rank *= 0.12; }
  const all = { seats, gatherings }; cache.set(stage, all); return all;
}
/** Everybody's place for a stage. Works out the same crowd every time; `few` is a part of `many`. */
export function crowdSpots(stage: Stage, scatter: Pick<Scatter, 'trees' | 'treeStart' | 'plants' | 'plantStart'>, amount: Amount = 'many'): CrowdSpots {
  if (amount === 'off') return { seats: [], gatherings: [] }; const all = stage.data.circuit ? grandstand(stage) : everybody(stage, scatter); if (all.seats.length <= TOTAL[amount]) return all;
  const limit = [...all.seats].map(q => q.rank).sort((a, b) => a - b)[TOTAL[amount]], seats: Seat[] = [], gatherings: Gathering[] = []; for (const q of all.gatherings) { const own = all.seats.slice(q.first, q.first + q.count).filter(o => o.rank < limit); if (own.length) { const g = gatherings.length; gatherings.push({ ...q, first: seats.length, count: own.length }); for (const o of own) seats.push({ ...o, g }); } } return { seats, gatherings };
}
export { HOUSES };
