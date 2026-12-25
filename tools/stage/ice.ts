/**
 * Where ice lies on the winter mountains: single small patches, and only on straight road. Nobody has to turn or to brake for a corner on them, whichever way the stage is
 * driven: four cars drive the dry road both ways first, and where one of them brakes there is none. There is always dry road beside them. Called by alps.ts for a new mountain; on its
 * own it changes nothing but the ice of the stages that are there.
 *
 *     npx tsx tools/stage/ice.ts [givre neiges]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { type Direction, wayOf } from '../../src/game/course.ts';
import { type Alps, type Note, rng, type StageData } from '../../src/game/layout.ts';
import { Stage } from '../../src/game/stage.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';

/** Curvature from which a road counts as a corner, and metres of dry road kept before and behind each one. */
export const BEND = 1 / 450, CLEAR = 18;
/** `share`: how many of the straights get any at a point of the climb (0-1), `most`: patches on one straight. Above `until` there is snow instead. */
const PLANS: Record<string, { seed: number; share: (u: number) => number; most: (u: number) => number; until: number }> = {
  givre: { seed: 5017, share: () => 0.95, most: () => 3, until: 1 },
  // None in the valley, more with every hairpin
  neiges: { seed: 9017, share: u => u < 0.2 ? 0 : 1, most: u => u < 0.4 ? 3 : 6, until: 0.70 },
  lacets: { seed: 41017, share: () => 0.95, most: () => 3, until: 1 },
  // The last kilometre is steep and full of corners: dry
  combe: { seed: 43017, share: u => u < 0.80 ? 0.9 : 0, most: () => 4, until: 1 },
  gorges: { seed: 45017, share: () => 0.9, most: () => 3, until: 1 },
  colblanc: { seed: 47017, share: u => u < 0.05 ? 0 : 1, most: () => 5, until: 0.255 },
  glacier: { seed: 49017, share: u => u < 0.45 ? 0 : u < 0.85 ? 1 : 0, most: u => u < 0.62 ? 6 : 3, until: 1 },
  refuge: { seed: 51017, share: () => 0, most: () => 0, until: 0 },
};
/** Who tries the brakes: slow and fast, light and heavy, driven in front and behind. */
const CREW = ['car30', 'car17', 'car57', 'car2'];
/** Metres of the road, as it was built, on which somebody presses the brake by more than 30 % when it is dry. */
export async function braking(D: StageData, crew = CREW): Promise<Uint8Array> {
  const n = D.x.length, dry = new Stage({ ...D, notes: D.notes.filter(q => q.extra !== 'ice'), alps: { ...D.alps!, lumps: [], ice: new Array<number>(n).fill(0) } }), out = new Uint8Array(n);
  for (const dir of ['forward', 'back'] as Direction[]) for (const id of crew) {
    const way = wayOf(dry, dir), W = way.data, sim = await Sim.create(dry, { car: CAR_PHYSICS[id] }), c = sim.car, p = way.place(W.startS, 0), bot = new AutoDriver(way, c, 0.93), r = { s: 0, d: 0, i: 0, dist: 0 }; c.reset(p.x, p.z, p.yaw, 0, 1); let t = 0, home = false;
    while (t < 500 && !home) { bot.update(DT); sim.step(); t += DT; if (!way.project(c.px, c.pz, r)) continue; home = r.s >= W.finishS; if (c.input.brake > 0.3) { const s = Math.round(dir === 'back' ? n - 1 - r.s : r.s); out.fill(1, Math.max(0, s - 1), Math.min(n, s + 2)); } }
    sim.world.free(); if (!home) throw new Error(`${id} did not get home ${dir}`);
  } return out;
}
/** Stretches of road far enough from every corner, and from everywhere `no` says. */
export function straights(D: Pick<StageData, 'curv' | 'startS' | 'finishS'>, no?: Uint8Array): [number, number][] {
  const n = D.curv.length, free = no ? Uint8Array.from(no, v => v ? 0 : 1) : new Uint8Array(n).fill(1), out: [number, number][] = []; for (let i = 0; i < n; i++) if (Math.abs(D.curv[i]) > BEND) free.fill(0, Math.max(0, i - CLEAR), Math.min(n, i + CLEAR + 1));
  let a = -1; for (let i = 0; i <= n; i++) { if (i < n && free[i] && a < 0) a = i; if (a >= 0 && (i === n || !free[i])) { const from = Math.max(a, D.startS + 40), to = Math.min(i - 1, D.finishS - 20); if (to - from >= 7) out.push([from, to]); a = -1; } } return out;
}
export async function icing(D: StageData, name: string): Promise<void> {
  const no = await braking(D), A = D.alps as Alps, P = PLANS[name], R = rng(P.seed), n = D.x.length, lumps: [number, number, number, number][] = [], ice = new Array<number>(n).fill(0), notes: Note[] = D.notes.filter(q => q.extra !== 'ice').map(q => { const o = { ...q } as Note & { ice?: number }; delete o.ice; /* from before, when corners had ice */ return o; }); let side = 1;
  for (const [from, to] of straights(D, no)) {
    const u = ((from + to) / 2 - D.startS) / (D.finishS - D.startS); if (u > P.until || R() >= P.share(u)) continue; let s = from, left = P.most(u); const first = lumps.length;
    while (left-- > 0) {
      const l = Math.min((to - from) / 2.7, 2.4 + 2.2 * R()), w = 0.80 + 0.70 * R(), at = s + l * 1.35 + (first === lumps.length ? 0 : 5 + 6 * R()); if (at + l * 1.35 > to + 0.01) break;
      // On one side of the road, then on the other: two metres and more stay dry beside every patch
      const room = D.width[Math.round(at)] / 2 - w * 0.7, d = side * room * (0.35 + 0.65 * R()); side = -side; lumps.push([+at.toFixed(1), +d.toFixed(2), +l.toFixed(2), +w.toFixed(2)]); s = at + l * 1.35;
      for (let i = Math.floor(at - l); i <= at + l; i++) ice[i] = +Math.max(ice[i], 2 * w * Math.sqrt(Math.max(0, 1 - ((i - at) / l) ** 2)) / D.width[i]).toFixed(3);
    }
    const own = lumps.slice(first); if (own.length) { const a = own[0][0] - own[0][2], b = own[own.length - 1][0] + own[own.length - 1][2]; notes.push({ s: Math.round(a), dir: 0, grade: 6, angle: 0, radius: Math.round(b - a), extra: 'ice' }); }
  }
  A.lumps = lumps; A.ice = ice; D.notes = notes.sort((a, b) => a.s - b.s);
  const area = lumps.reduce((a, [, , l, w]) => a + Math.PI * l * w * 0.8, 0), road = D.width.slice(D.startS, D.finishS).reduce((a, w) => a + w, 0); console.log(`${name}: ${lumps.length} patches of ice on ${notes.filter(q => q.extra === 'ice').length} straights, ${(area / road * 100).toFixed(1)} % of the road`);
}
if (process.argv[1]?.endsWith('ice.ts')) for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(PLANS)) { const f = `public/assets/stage/${name}.json`, D = JSON.parse(readFileSync(f, 'utf8')) as StageData; await icing(D, name); writeFileSync(f, JSON.stringify(D)); }
