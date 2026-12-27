import { baseHeight, vnoise, WORLD } from '../game/layout.ts';
import { buildScatter, forestDensity } from '../game/scatter.ts';
import { type Cover, type RoadPoint, Stage, WALL } from '../game/stage.ts';

/** Turns the stage into GPU data: height, normal and surface maps, plants, the road strip. */
const N = 4096, CELL = WORLD / N, half = WORLD / 2;
const post = (m: unknown, t: Transferable[]) => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t);
const sst = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const cov: Cover = { ice: 0, snow: 0 }, BANKED = 1.9;
function raster(stage: Stage, r0: number, r1: number, last: boolean): void {
  const rows = r1 - r0, g0 = Math.max(0, r0 - 1), g1 = Math.min(N, r1 + 1), gr = g1 - g0;
  const H = new Float32Array(gr * N), S = new Uint8Array(rows * N * 4), p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 };
  // Natural ground on a 2 m grid, smoothly interpolated
  const bn = WORLD / 2 + 3, b0 = Math.floor(g0 / 4) - 1, br = Math.ceil(gr / 4) + 4, B = new Float32Array(bn * br);
  for (let j = 0; j < br; j++) for (let i = 0; i < bn; i++) B[j * bn + i] = baseHeight((i - 1) * 2 + 0.25 - half, (j + b0) * 2 + 0.25 - half);
  const w4 = (t: number) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], W = [0, 0.25, 0.5, 0.75].map(w4);
  for (let j = 0; j < gr; j++) {
    const zi = j + g0, z = (zi + 0.5) * CELL - half, bj = Math.floor(zi / 4) - b0, wz = W[zi & 3];
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * CELL - half; let h: number; let done = false;
      if (stage.project(x, z, p)) { h = stage.projectedShape(p, x, z); done = true; } /* the same rule as the tyres feel, everywhere it applies */ else {
        const bi = (i >> 2) + 1, wx = W[i & 3]; h = 0;
        for (let b = 0; b < 4; b++) { const o = Math.max(0, Math.min(br - 1, bj + b - 1)) * bn + bi - 1; h += wz[b] * (B[o] * wx[0] + B[o + 1] * wx[1] + B[o + 2] * wx[2] + B[Math.min(o + 3, B.length - 1)] * wx[3]); }
      }
      H[j * N + i] = h;
      const r = zi - r0; if (r < 0 || r >= rows) continue;
      const k = (r * N + i) * 4; let packed = 0, road = 0, mud = 0, grass = 0.12;
      if (stage.land === 'touge' || stage.land === 'hellas') { // concrete or nothing, road, loose stones, what grows: see newlands.ts
        const pass = stage.land === 'touge'; let e = 40; if (done) e = p.dist - stage.at(stage.w, p.s) / 2; const near = sst(9, 2, e + 2.5 * vnoise(x / 6, z / 6, 62)), rock = done ? stage.edgeRise(p) : 0;
        S[k] = pass && done && e < 3 ? stage.at(stage.gutter[p.d >= 0 ? 0 : 1], p.s) * 255 : 0; const wall = pass && S[k] ? (e < 3 && held(stage)[p.d >= 0 ? 0 : 1][p.i] ? 1.80 : 0.62) : 0; /* the strip of the road carries the gutter too: the hills keep clear of it */ S[k + 1] = (done ? 1 - sst(-0.10 + wall, (pass ? 0.22 : 0.5) + wall * 1.3, e + (pass ? 0 : 0.22 * vnoise(x / 1.1, z / 1.1, 61))) : 0) * 255; S[k + 2] = pass ? (done && e < 0.1 ? rubber(stage)[p.i] * 255 : 0) : sst(-0.4, 0.6, e) * Math.max((1 - sst(1.2, 3.4, e)) * 0.85, rock * (1 - sst(3, 8, e))) * 255; S[k + 3] = (pass ? (wall > 1 ? 0 : 0.35 + 0.65 * near) : 0.25 + 0.55 * sst(-0.35, 0.35, vnoise(x / 17, z / 17, 63) + 0.4 * vnoise(x / 5, z / 5, 64))) * 255; continue;
      }
      if (stage.alps) { // the mountain: ice, tarmac, snow (on the road and beside it), loose stones
        let ice = 0, tar = 0, snow = 0, stones = 0; if (done) {
          const w = stage.at(stage.w, p.s) / 2, e = p.dist - w; tar = 1 - sst(-0.10, 0.22, e + 0.10 * vnoise(x / 0.9, z / 0.9, 61)); if (e < 0.6) { stage.cover(p, x, z, cov); ice = cov.ice; snow = cov.snow; } const b = stage.at(stage.banks[p.d >= 0 ? 0 : 1], p.s);
          if (e > -0.3) snow = Math.max(snow * (1 - sst(0, 0.5, e)), sst(-0.1, 0.35, e) * Math.max(sst(0.08, 0.3, b) * (1 - sst(BANKED, BANKED + 0.8, e)), stage.white(x, z, h), stage.at(stage.snow, p.s))); stones = sst(0, 0.5, e) * (1 - sst(WALL + 1.5, WALL + 6, e));
        } else snow = stage.white(x, z, h);
        S[k] = ice * 255; S[k + 1] = tar * 255; S[k + 2] = snow * 255; S[k + 3] = stones * 255; continue;
      }
      if (done) {
        const w = stage.at(stage.w, p.s) / 2, e = p.dist - w; packed = e < 0.5 ? stage.packed(p) : 0; road = 1 - sst(-0.05, 0.75, e + 0.25 * vnoise(x / 1.1, z / 1.1, 61)); mud = stage.at(stage.mud, p.s) * (1 - sst(0.5, 2.5, e));
        grass = (1 - sst(3.0, 9.0, e + 2.0 * vnoise(x / 6, z / 6, 62))) * 0.95 + 0.05;
      }
      // Where the forest was felled, grass has taken over
      const open = 1 - sst(0.28, 0.72, forestDensity(x, z) + 0.16 * vnoise(x / 9, z / 9, 63)); grass = Math.max(grass, 0.10 + 0.74 * open);
      // Side roads use the first channel, where the stage itself has its wheel lines: it lies under the road strip there
      if (done && p.dist - stage.at(stage.w, p.s) / 2 > 0.15) { const g = stage.gravel(x, z); packed = g; grass *= 1 - 0.85 * g; }
      S[k] = packed * 255; S[k + 1] = road * 255; S[k + 2] = mud * 255; S[k + 3] = Math.min(1, grass) * 255;
    }
  }
  // Normals and hollows
  const Q = new Uint8Array(rows * N * 4);
  for (let r = 0; r < rows; r++) {
    const j = r + r0 - g0, up = Math.max(0, j - 1) * N, dn = Math.min(gr - 1, j + 1) * N, c = j * N;
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), dx = (H[c + b] - H[c + a]) / (2 * CELL), dz = (H[dn + i] - H[up + i]) / (2 * CELL), l = 1 / Math.sqrt(1 + dx * dx + dz * dz), k = (r * N + i) * 4;
      const lap = (H[c + b] + H[c + a] + H[dn + i] + H[up + i] - 4 * H[c + i]);
      Q[k] = (-dx * l * 0.5 + 0.5) * 255; Q[k + 1] = (-dz * l * 0.5 + 0.5) * 255; Q[k + 2] = Math.max(0, Math.min(255, 128 - lap * 420)); Q[k + 3] = 255;
    }
  }
  // The receiver copies only the view. Transfer the existing buffer including the border rows.
  const height = H.subarray((r0 - g0) * N, (r1 - g0) * N);
  const grid = last ? stage.roadGrid() : undefined;
  post({ type: 'raster', r0, height, surface: S, normal: Q, grid },
    [H.buffer, S.buffer, Q.buffer, ...(grid ? [grid.near.buffer, grid.around.buffer] : [])]);
}

/** Metres of the pass where a wall holds the slope, left and right: there the concrete of the gutter runs up to its foot. The shader knows them by an undergrowth of nothing. */
let walls: [Uint8Array, Uint8Array] | null = null;
function held(stage: Stage): [Uint8Array, Uint8Array] { if (walls?.[0].length === stage.n) return walls; walls = [new Uint8Array(stage.n), new Uint8Array(stage.n)]; for (const g of stage.alps!.edges) if (g.kind === 'wall') walls[g.side > 0 ? 0 : 1].fill(1, Math.round(g.from), Math.round(g.to) + 1); return walls; }
/** Where tyres have left their marks on the pass, per metre: in every tight bend, and before it from either side. */
let marks: Float32Array | null = null;
function rubber(stage: Stage): Float32Array { if (marks?.length === stage.n) return marks; const m = marks = new Float32Array(stage.n), R = 26; for (let i = 0; i < stage.n; i++) { const k = sst(0.010, 0.040, Math.abs(stage.kv[i])); if (k > 0) for (let j = Math.max(0, i - R); j <= Math.min(stage.n - 1, i + R); j++) m[j] = Math.max(m[j], k * (1 - Math.abs(j - i) / (R + 1))); } return m; }

/** Road strip with along / across coordinates in the vertices. */
function strip(stage: Stage): void {
  const across = stage.land === 'touge' ? [-2.4, -1.4, -0.66, -0.54, -0.42, -0.34, -0.26, -0.14, -0.02, 0.0, 0.12, 0.32, 0.5, 0.68, 0.88, 1.0, 1.02, 1.14, 1.26, 1.34, 1.42, 1.54, 1.66, 2.4, 3.4] : [-2.4, -1.6, -1.05, -0.65, -0.30, 0.0, 0.12, 0.22, 0.32, 0.42, 0.5, 0.58, 0.68, 0.78, 0.88, 1.0, 1.30, 1.65, 2.05, 2.6, 3.4], nA = across.length, ds = 0.5, nS = stage.data.circuit ? (stage.n - 1) / ds + 1 : Math.floor((stage.n - 3) / ds);
  const pos = new Float32Array(nS * nA * 3), road = new Float32Array(nS * nA * 4), nor = new Float32Array(nS * nA * 3), p = { s: 0, d: 0, i: 0, dist: 0 };
  for (let j = 0; j < nS; j++) for (let a = 0; a < nA; a++) {
    const s = (stage.data.circuit ? 0 : 1) + j * ds, w = stage.at(stage.w, s) / 2, u = across[a], d = u <= 0 ? w * -1 + u : u >= 1 ? w + (u - 1) : -w + 2 * w * u;
    const q = stage.place(s, d), k = (j * nA + a), e = 0.2, dx = (stage.shape(q.x + e, q.z) - stage.shape(q.x - e, q.z)) / (2 * e), dz = (stage.shape(q.x, q.z + e) - stage.shape(q.x, q.z - e)) / (2 * e), l = 1 / Math.sqrt(1 + dx * dx + dz * dz);
    pos.set([q.x, q.y + (a === 0 || a === nA - 1 ? -0.02 : 0.012), q.z], k * 3); nor.set([-dx * l, l, -dz * l], k * 3); road.set([s, d - stage.at(stage.line, s), d, w], k * 4); void p;
  }
  post({ type: 'strip', pos, nor, road, nA, nS }, [pos.buffer, nor.buffer, road.buffer]);
}

let stage: Stage;
self.onmessage = (e: MessageEvent) => {
  const m = e.data; if (m.stage) { stage = new Stage(m.stage); marks = walls = null; } // comes with the first piece of work
  if (m.job === 'raster') raster(stage, m.r0, m.r1, m.last);
  else if (m.job === 'strip') strip(stage);
  else { const s = buildScatter(stage); post({ type: 'scatter', ...s }, [s.trees.buffer, s.treeStart.buffer, s.plants.buffer, s.plantStart.buffer, s.sky.buffer]); }
};
