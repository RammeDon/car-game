import type { Obstacle } from '../physics/sim.ts';
import { solidEdges } from './edges.ts';
import { baseHeight, rng, vnoise, WORLD } from './layout.ts';
import { openSky, type Scatter, SMALL, SOLID, sortChunks, TREE_HEIGHT } from './scatter.ts';
import { roadWorld } from './roadworld.ts';
import type { RoadPoint, Stage } from './stage.ts';

const sst = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Trees and undergrowth of the winter mountain: spruces up to the tree line, thinner on the open side of the road, dry grass between the snow, stones under the rock. */
export function alpScatter(stage: Stage): Scatter {
  const A = stage.alps!, D = stage.data, R = rng(D.seed + 99), half = WORLD / 2, trees: number[] = [], plants: number[] = [], obstacles: Obstacle[] = solidEdges(stage), p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; let id = 0;
  const cs = 16, cn = WORLD / cs, far = new Float32Array(cn * cn).fill(1e9), reach = 26; for (let i = 0; i < stage.n; i += 6) { const cx = Math.floor((stage.px[i] + half) / cs), cz = Math.floor((stage.pz[i] + half) / cs); for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) { const x = cx + a, z = cz + b; if (x < 0 || z < 0 || x >= cn || z >= cn) continue; const d = Math.hypot(x * cs + 8 - half - stage.px[i], z * cs + 8 - half - stage.pz[i]), k = z * cn + x; if (d < far[k]) far[k] = d; } }
  const town = (s: number) => A.lamps.length > 0 && s > A.houses[0].s - 25 && s < Math.max(...A.houses.map(h => h.s)) + 20, crowd = (s: number) => Math.abs(s - D.startS) < 14 || Math.abs(s - D.finishS) < 14, end = Math.max(...A.houses.map(h => h.s)) + 20, begin = Math.min(...A.houses.map(h => h.s)) - 25; void town; const village = (s: number) => s > begin && s < end;
  /** How wooded a place is, 0-1. */
  const wood = (x: number, z: number, y: number) => (1 - sst(A.treeline - 55, A.treeline + 25, y + 34 * vnoise(x / 90, z / 90, 45))) * Math.max(0, Math.min(1, 0.66 + 0.95 * vnoise(x / 150, z / 150, 41) + 0.35 * vnoise(x / 48, z / 48, 42)));
  /** Larches, bare in winter, stand in groups among the spruces and take over towards the tree line. Settled by the place alone, so that nothing else about the wood changes. */
  const larch = (x: number, z: number, kind: number, high: number) => (kind < 3 || kind > 5) && vnoise(x / 62, z / 62, 63) + 0.5 * vnoise(x / 5, z / 5, 64) + 0.45 * high > 0.32 ? 12 + kind % 3 : kind;
  const slope = (x: number, z: number, y: number) => Math.hypot(stage.shape(x + 0.6, z) - y, stage.shape(x, z + 0.6) - y) / 0.6, step = 3.3;
  for (let gz = -half + 8; gz < half - 8; gz += step) for (let gx = -half + 8; gx < half - 8; gx += step) {
    const fd = far[Math.floor((gz + half) / cs) * cn + Math.floor((gx + half) / cs)]; if (fd > 380) continue; const x = gx + (R() - 0.5) * step, z = gz + (R() - 0.5) * step, u = R(), near = stage.project(x, z, p); if (!near && u > (fd < 160 ? 0.34 : 0.20)) continue;
    const e = near ? p.dist - stage.at(stage.w, p.s) / 2 : fd; if (e < 2.6 || near && (village(p.s) && e < 26 || crowd(p.s) && e < 8)) continue; const y = near ? stage.shape(x, z) : baseHeight(x, z), den = wood(x, z, y);
    // The open side stays open: a drop with a view is worth more than a hedge
    if (near) { const drop = stage.shape(...at(stage, p.s, Math.sign(p.d) * (stage.at(stage.w, p.s) / 2 + 12))) < stage.at(stage.py, p.s) - 3; if (R() > den * (drop ? (e < 26 ? 0.10 : 0.34) : e < 6 ? 0.26 : 0.62)) continue; if (e < 22 && slope(x, z, y) > 1.15) continue; } else if (R() > 0.15 + 0.85 * den) continue;
    const high = sst(A.treeline - 90, A.treeline, y), t = R(); let kind: number, scale: number; if (!near) { kind = t < 0.55 ? 6 + Math.floor(R() * 3) : Math.floor(R() * 3); scale = (0.75 + R() * 0.45) * (1 - 0.45 * high); } else if (e < SMALL || t < 0.22 + 0.4 * high) { kind = 3 + Math.floor(R() * 3); scale = 0.45 + R() * 0.75; } else if (t < 0.80) { kind = Math.floor(R() * 2.9); scale = (0.62 + R() * 0.48) * (1 - 0.35 * high); } else { kind = 9 + Math.floor(R() * 3); scale = 0.55 + R() * 0.45; }
    if (near && e < SMALL) { kind = 3 + Math.floor(R() * 3); const tall = 1.4 + 2.8 * R(); scale = tall / TREE_HEIGHT[kind]; trees.push(x, y - 0.1 * scale, z, scale, R() * 6.2832, kind, R(), ++id); obstacles.push({ x, y, z, r: 0.03 + 0.012 * tall, h: tall, id }); continue; }
    trees.push(x, y - 0.14 * scale, z, scale, R() * 6.2832, larch(x, z, kind, high), R(), 0); if (near && e < SOLID) obstacles.push({ x, y: y - 0.5, z, r: kind < 3 || kind > 5 ? 0.17 * scale : 0.095 * scale, h: 4 });
  }
  const plant = (x: number, z: number, y: number, kind: number, scale: number) => plants.push(x, y, z, scale, R() * 6.2832, kind, R(), 0);
  for (let s = 5; s < stage.n - 5; s++) for (const side of [-1, 1]) {
    const w = stage.at(stage.w, s) / 2, put = (n: number, e0: number, e1: number, f: (x: number, z: number, y: number, e: number) => void) => { const c = Math.floor(n) + (R() < n % 1 ? 1 : 0); for (let k = 0; k < c; k++) { const e = e0 + (e1 - e0) * R(), q = stage.place(s + R() - 0.5, side * (w + e)); if (!stage.project(q.x, q.z, p) || Math.abs(p.dist - stage.at(stage.w, p.s) / 2 - e) > 0.8) continue; f(q.x, q.z, stage.shape(q.x, q.z), e); } }, bank = stage.banks[side > 0 ? 0 : 1][s] > 0.2;
    // Dry blades wherever snow has not covered them, fewer the whiter it is
    put(bank ? 1.6 : 4.2, bank ? 2.0 : 0.25, 5, (x, z, y, e) => { if (R() > stage.white(x, z, y) + (e < 0.9 && bank ? 1 : 0.02) && vnoise(x / 6, z / 6, 51) > -0.35 && slope(x, z, y) < 0.7) plant(x, z, y - 0.03, R() < 0.6 ? 2 : 3, 0.45 + R() * 0.55); });
    put(5, 5, 24, (x, z, y) => { if (R() > stage.white(x, z, y) * 0.9 && vnoise(x / 6, z / 6, 51) > -0.2 && slope(x, z, y) < 0.75) plant(x, z, y - 0.03, R() < 0.7 ? 2 : 1, 0.5 + R() * 0.6); });
    put(0.10, 2.4, 14, (x, z, y) => { if (R() > stage.white(x, z, y) * 0.7) plant(x, z, y - 0.04, 8 + Math.floor(R() * 4), 0.3 + R() * 0.45); });
    // Stones: small ones fallen onto the verge, larger ones farther out
    put(0.30, 0.15, 1.5, (x, z, y) => plant(x, z, y - 0.01, 12 + Math.floor(R() * 13), 0.035 + R() * R() * 0.09)); put(0.10, 3, 18, (x, z, y) => plant(x, z, y - 0.05, 12 + Math.floor(R() * 13), 0.2 + R() * R() * 0.9));
  }
  const sky = openSky(trees), t = sortChunks(trees), q = sortChunks(plants); const out = { trees: t.data, treeStart: t.start, plants: q.data, plantStart: q.start, obstacles, sky }; obstacles.push(...roadWorld(stage, out).solid); return out;
}
const at = (st: Stage, s: number, d: number): [number, number] => { const q = st.place(s, d); return [q.x, q.z]; };
