import { barriers } from './paddock.ts';
import type { Obstacle } from '../physics/sim.ts';
import { solidEdges } from './edges.ts';
import { baseHeight, rng, vnoise, WORLD } from './layout.ts';
import { openSky, type Scatter, SMALL, SOLID, sortChunks, TREE_HEIGHT } from './scatter.ts';
import { cleared, roadWorld } from './roadworld.ts';
import { type RoadPoint, type Stage, WALL } from './stage.ts';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Kinds of trees by their place in the picture of all trees. What stands in a place differs from land to land, see tools/assets/groves.py. */
const FIR = 0, SMALLS = 3, FARS = 6, TALL = 9, LAST = 12;
/** What a place gets: a kind and its size against the model. Null leaves it empty. */
type Pick = (q: { x: number; z: number; y: number; e: number; near: boolean; /** The ground falls away here, seen from the road. */ drop: boolean; steep: number; R: () => number }) => { kind: number; scale: number } | null;
interface Wood { step: number; /** Metres from the road up to which trees stand, and how many of the places far out are used. */ reach: number; far: [number, number]; /** Metres from the edge to the first tree. */ from: number; pick: Pick }

const pine = (R: () => number, k: number, lo: number, hi: number) => ({ kind: k + Math.floor(R() * 3), scale: lo + (hi - lo) * R() });
const WOODS: Record<'touge' | 'hellas' | 'midvinter', Wood> = {
  // Closed woods up and down the slope, with crowns that meet above the road. Conifers in patches, bushes wherever there is an edge
  touge: { step: 3.5, reach: 330, far: [0.30, 0.17], from: 2.7, pick: ({ x, z, e, near, drop, steep, R }) => {
    const den = clamp(0.80 + 0.55 * vnoise(x / 120, z / 120, 41) + 0.30 * vnoise(x / 40, z / 40, 42)), dark = vnoise(x / 95, z / 95, 44) > 0.04, t = R(); /* here and there nobody has let the slope below grow up, and one looks out over the valley */ if (near && drop && e < 34 && vnoise(x / 75, z / 75, 47) > 0.26) return t < 0.05 ? pine(R, SMALLS, 0.12, 0.26) : null; if (!near) return R() > 0.25 + 0.75 * den ? null : dark ? pine(R, FIR, 0.8, 1.15) : pine(R, FARS, 0.62, 0.98);
    if (e < SMALL) return e > 3.1 && steep < 1.4 && t < 0.42 * den ? pine(R, R() < 0.6 ? TALL : LAST, 0.85, 1.15) /* their crowns meet above the road */ : t < (drop ? 0.20 : 0.30) ? pine(R, SMALLS, 0.20, 0.52) : null;
    if (t > den * (e < 24 ? 0.38 : 0.56)) return null; return dark && R() < 0.75 ? pine(R, FIR, 0.75, 1.1) : R() < 0.20 ? pine(R, SMALLS, 0.35, 0.8) : pine(R, vnoise(x / 60, z / 60, 63) > 0.12 ? LAST : TALL, 0.72, 1.12);
  } },
  // Single pines, olives in groves, thorny scrub everywhere, all of it kept off by goats and rock
  hellas: { step: 4.4, reach: 420, far: [0.34, 0.20], from: 2.4, pick: ({ x, z, e, near, drop, steep, R }) => {
    const wood = clamp(0.14 + 0.95 * vnoise(x / 140, z / 140, 41) + 0.35 * vnoise(x / 45, z / 45, 42)), grove = vnoise(x / 80, z / 80, 44) > 0.32 && steep < 0.35, t = R(); if (!near) return R() < 0.04 + 0.40 * wood ? pine(R, FARS, 0.30, 0.54) : R() < 0.72 ? pine(R, SMALLS, 0.08, 0.28) : null;
    if (e < SMALL) return t < (drop ? 0.10 : 0.16) ? pine(R, SMALLS, 0.12, 0.34) : null; if (steep > 1.0) return t < 0.10 ? pine(R, SMALLS, 0.12, 0.35) : null;
    return t < 0.34 * wood * (drop && e < 24 ? 0.35 : 1) ? (R() < 0.38 ? pine(R, FIR, 0.30, 0.52) : pine(R, LAST, 0.34, 0.64)) : grove && t < 0.42 ? pine(R, TALL, 0.30, 0.48) : t > 0.62 ? pine(R, SMALLS, 0.10, 0.38) : null;
  } },
  // The forest of the first stage in January. Birches along the light, open white fields
  midvinter: { step: 3.3, reach: 320, far: [0.30, 0.17], from: 2.9, pick: ({ x, z, e, near, R }) => {
    const den = clamp(0.62 + 1.25 * vnoise(x / 170, z / 170, 41) + 0.30 * vnoise(x / 55, z / 55, 42)), t = R(), stand = vnoise(x / 120, z / 120, 44); if (!near) return R() > 0.22 + 0.78 * den ? null : pine(R, stand > 0.05 ? FIR : stand > -0.3 ? FARS : TALL, 0.75, 1.15);
    if (e < SMALL) return e > 4.6 && t < 0.055 ? pine(R, LAST, 0.42, 0.75) : t < 0.10 + 0.16 * den ? pine(R, SMALLS, 0.18, 0.55) : null; if (t < 0.085 + 0.06 * (1 - den) && e < 26) return pine(R, LAST, 0.55, 0.95); if (t > den * 0.60) return den < 0.4 && t > 0.965 ? pine(R, SMALLS, 0.25, 0.8) : null; return pine(R, stand > 0.02 ? (R() < 0.75 ? FIR : TALL) : R() < 0.55 ? TALL : FIR, 0.62, 1.12);
  } },
};

/** Trees, undergrowth and stones of the lands that came after the winter mountain. */
export function landScatter(stage: Stage): Scatter {
  const land = stage.land as keyof typeof WOODS, P = WOODS[land], D = stage.data, R = rng(D.seed + 99), half = WORLD / 2, trees: number[] = [], plants: number[] = [], obstacles: Obstacle[] = D.circuit ? barriers(stage) : solidEdges(stage), p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; let id = 0;
  const cs = 16, cn = WORLD / cs, far = new Float32Array(cn * cn).fill(1e9), reach = Math.ceil(P.reach / cs) + 1; for (let i = 0; i < stage.n; i += 6) { const cx = Math.floor((stage.px[i] + half) / cs), cz = Math.floor((stage.pz[i] + half) / cs); for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) { const x = cx + a, z = cz + b; if (x < 0 || z < 0 || x >= cn || z >= cn) continue; const d = Math.hypot(x * cs + 8 - half - stage.px[i], z * cs + 8 - half - stage.pz[i]), k = z * cn + x; if (d < far[k]) far[k] = d; } }
  const crowd = (s: number) => Math.abs(s - D.startS) < 14 || Math.abs(s - D.finishS) < 14, slope = (x: number, z: number, y: number) => Math.hypot(stage.shape(x + 0.6, z) - y, stage.shape(x, z + 0.6) - y) / 0.6, below = (s: number, d: number): boolean => { const q = stage.place(s, Math.sign(d) * (stage.at(stage.w, s) / 2 + 12)); return q.y < stage.at(stage.py, s) - 2.5; };
  const walled = [1, -1].map(sd => { const f = new Uint8Array(stage.n); for (const g of stage.alps!.edges) if (g.kind === 'wall' && g.side === sd) f.fill(1, Math.max(0, Math.round(g.from)), Math.round(g.to) + 1); return f; });
  // Every metre of the road once: is there a drop to its left, to its right?
  const drops = [1, -1].map(sd => Uint8Array.from({ length: stage.n }, (_, i) => below(i, sd) ? 1 : 0));
  for (let gz = -half + 8; gz < half - 8; gz += P.step) for (let gx = -half + 8; gx < half - 8; gx += P.step) {
    const fd = far[Math.floor((gz + half) / cs) * cn + Math.floor((gx + half) / cs)]; if (fd > P.reach) continue; const x = gx + (R() - 0.5) * P.step, z = gz + (R() - 0.5) * P.step, u = R(), near = stage.project(x, z, p); if (!near && u > (fd < 150 ? P.far[0] : P.far[1])) continue;
    if (D.circuit) {
      const open = ['sunbank', 'duinmeer', 'lagoa', 'locks'].includes(D.circuit);
      if (near && (p.dist < (crowd(p.s) || Math.min(p.s, stage.n - p.s) < 87 ? 34 : open ? 41 : 18) || open && u > 0.35)) continue;
    }
    const e = near ? p.dist - stage.at(stage.w, p.s) / 2 : fd; if (e < P.from || near && crowd(p.s) && e < 8) continue; const y = near ? stage.shape(x, z) : baseHeight(x, z), steep = near && e < 26 ? slope(x, z, y) : 0; if (steep > 1.9) continue; const q = P.pick({ x, z, y, e, near, drop: near && drops[p.d >= 0 ? 0 : 1][p.i] === 1, steep, R }); if (!q) continue;
    const small = near && e < SMALL && q.kind >= SMALLS && q.kind < FARS, tall = TREE_HEIGHT[q.kind] * q.scale; if (small) { id++; trees.push(x, y - 0.12 * q.scale, z, q.scale, R() * 6.2832, q.kind, R(), id); obstacles.push({ x, y, z, r: 0.03 + 0.012 * tall, h: tall, id }); continue; }
    trees.push(x, y - 0.14 * q.scale, z, q.scale, R() * 6.2832, q.kind, R(), 0); if (near && e < SOLID) obstacles.push({ x, y: y - 0.5, z, r: q.kind < SMALLS || q.kind >= FARS ? 0.19 * q.scale : 0.095 * q.scale, h: 4 });
  }
  const plant = (x: number, z: number, y: number, kind: number, scale: number) => plants.push(x, y, z, scale, R() * 6.2832, kind, R(), 0), boulder = (x: number, z: number, y: number, size: number, e: number): void => { if (slope(x, z, y) > 0.8) return; let foot = y; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) foot = Math.min(foot, stage.shape(x + a * size * 1.1, z + b * size * 1.1)); if (y - foot > size * 0.9) return; /* it lies as deep as its lowest side asks for: none hangs over an edge */ y = y * 0.35 + foot * 0.65; plant(x, z, y - 0.06 * size - 0.02, 12 + Math.floor(R() * 13), size); if (size > 0.24 && e < SOLID) obstacles.push({ x, y: y - 0.3, z, r: size * 0.75, h: 0.3 + size * 0.9, kind: 'rock' }); };
  for (let s = 5; !D.circuit && s < stage.n - 5; s++) for (const side of [-1, 1]) {
    const w = stage.at(stage.w, s) / 2, k = side > 0 ? 0 : 1, steep = stage.edgeRise({ s, d: side, i: s, dist: 0 }), start = crowd(s), put = (n: number, e0: number, e1: number, f: (x: number, z: number, y: number, e: number, m: number) => void) => { const c = Math.floor(n) + (R() < n % 1 ? 1 : 0); for (let q = 0; q < c; q++) { const e = e0 + (e1 - e0) * R(), a = stage.place(s + R() - 0.5, side * (w + e)); if (!stage.project(a.x, a.z, p) || Math.abs(p.dist - stage.at(stage.w, p.s) / 2 - e) > 0.8) continue; f(a.x, a.z, a.y, e, vnoise(a.x / 7, a.z / 7, 51)); } };
    if (land === 'touge') { // Behind the gutter or the rail everything grows at once
      const e0 = walled[k][s] ? 2.1 : stage.gutter[k][s] ? 0.92 : 0.45, lush = 0.85 + 0.45 * vnoise(s / 50, side * 9.1, 52); put((start ? 3 : 6) * lush, e0, 3.4, (x, z, y, e, m) => { if (m > -0.6) plant(x, z, y - 0.03, R() < 0.55 ? 0 : 1, (0.6 + R() * 0.65) * (e < 1.1 ? 0.75 : 1)); }); if (start) continue;
      put(6 * lush, e0 + 0.5, 9, (x, z, y, _e, m) => { if (m > -0.35) plant(x, z, y - 0.03, 4 + Math.floor(R() * 4), 0.75 + R() * 0.95); }); put(2.4, e0 + 0.8, 11, (x, z, y, e) => plant(x, z, y - 0.03, 8 + Math.floor(R() * 4), (0.45 + R() * 0.75) * (e < 2.5 ? 0.6 : 1))); put(4.5 * lush, 3.4, 15, (x, z, y, _e, m) => { if (m > -0.3) plant(x, z, y - 0.03, R() < 0.5 ? 0 : 1, 0.55 + R() * 0.6); }); put(0.05, 1.4, 14, (x, z, y, e) => boulder(x, z, y, 0.14 + R() * R() * 0.55, e)); put(0.03, 4, 16, (x, z, y) => plant(x, z, y - 0.02, 25 + Math.floor(R() * 7), 0.6 + R() * 0.6));
    } else if (land === 'hellas') { // Straw in tufts, scrub, and stones of every size
      const thin = 0.65 + 0.6 * vnoise(s / 40, side * 9.1, 52); put((start ? 2 : 8.0) * thin, 0.30, 5, (x, z, y, _e, m) => { if (m > -0.5) plant(x, z, y - 0.03, R() < 0.65 ? 2 : 3, 0.65 + R() * 0.7); }); put(3.2, 0.05, 1.7, (x, z, y) => plant(x, z, y - 0.01, 12 + Math.floor(R() * 13), 0.035 + R() * R() * 0.13)); if (start) continue;
      put(7.0 * thin, 5, 24, (x, z, y, _e, m) => { if (m > -0.35) plant(x, z, y - 0.03, R() < 0.7 ? 2 : 1, 0.5 + R() * 0.6); }); put(0.85, 1.2, 16, (x, z, y, e) => plant(x, z, y - 0.03, 8 + Math.floor(R() * 4), (0.35 + R() * 0.8) * (e < 2.5 ? 0.6 : 1))); put(0.085 + 0.09 * steep, 0.95, 3.2, (x, z, y, e) => boulder(x, z, y, 0.13 + R() * R() * 0.42, e)); put(0.48, 3, 24, (x, z, y, e) => boulder(x, z, y, 0.18 + R() ** 3 * 1.7, e)); put(0.02, 4, 16, (x, z, y) => slope(x, z, y) < 0.5 && plant(x, z, y - 0.02, 27 + Math.floor(R() * 5), 0.7 + R() * 0.6));
    } else { // Only what is taller than the snow
      put(0.45, 2.1, 7, (x, z, y, _e, m) => { if (m > 0.20) plant(x, z, y - 0.10, R() < 0.5 ? 2 : 3, 0.7 + R() * 0.6); }); put(0.4, 7, 22, (x, z, y, _e, m) => { if (m > 0.25) plant(x, z, y - 0.18, 2, 0.6 + R() * 0.5); }); put(0.10, 2.6, 16, (x, z, y) => plant(x, z, y - 0.12, 8 + Math.floor(R() * 4), 0.45 + R() * 0.7)); put(0.045, WALL + 1.4, 18, (x, z, y) => plant(x, z, y - 0.08, 12 + Math.floor(R() * 13), 0.2 + R() * R() * 0.8)); put(0.015, 5, 16, (x, z, y) => plant(x, z, y - 0.05, 25 + Math.floor(R() * 4), 0.6 + R() * 0.5));
    }
  }
  if (!D.circuit) cleared(stage, trees, plants, obstacles); const sky = openSky(trees), t = sortChunks(trees), q = sortChunks(plants), out = { trees: t.data, treeStart: t.start, plants: q.data, plantStart: q.start, obstacles, sky }; if (!D.circuit) obstacles.push(...roadWorld(stage, out).solid); return out;
}
