import type { Ground, GroundSample } from '../physics/surface.ts';
import { KIND, noise2, setSurface } from '../physics/surface.ts';
import { type Net, type Road, sst } from './net.ts';
import { relief, shore } from './plan.ts';

/** The city on squared paper: `N` by `M` cells of `CELL` metres, beginning at `X0`, `Z0`. */
export const CELL = 2, X0 = -1760, Z0 = -1800, N = 1760, M = 1640;
/** Height of a kerb, and over how many metres it rises under a wheel. */
export const KERB = 0.11, LIP = 0.22;

/** Metres from every point to the edge of the tarmac (negative on it), and what else one has to know to build beside it. */
export class Land {
  /** At the corners of the cells. */ readonly road = new Float32Array(N * M).fill(60); /** Metres to the middle of anything on stilts, less half its width. */ readonly deck = new Float32Array(N * M).fill(60);
  private cells = new Map<number, number[]>(); /** Which road runs closest, for lamps and names. -1 far from all. */ readonly near = new Int16Array(N * M).fill(-1);
  constructor(readonly net: Net) {
    const raw = this.road, K = 5; // roads melt into one another over a few metres, which rounds the corners of the kerbs
    const own = new Float32Array(N * M).fill(1e6);
    for (const r of net.roads) {
      const reach = r.half + 26, local = new Map<number, number>();
      for (let i = 0; i < r.n; i += 1) { if (i % 6 && i !== r.n - 1) continue; const cx = (r.x[i] - X0) / CELL, cz = (r.z[i] - Z0) / CELL, R = Math.ceil(reach / CELL), hs = Math.sin(r.hd[i]), hc = Math.cos(r.hd[i]);
        for (let b = Math.max(0, Math.floor(cz - R)); b <= Math.min(M - 1, cz + R); b++) for (let a = Math.max(0, Math.floor(cx - R)); a <= Math.min(N - 1, cx + R); a++) { const dx = X0 + a * CELL - r.x[i], dz = Z0 + b * CELL - r.z[i], u = dx * hs + dz * hc; if (Math.abs(u) > 3.6 && i > 0 && i < r.n - 1) continue; const k = b * N + a; let d = 1e9; for (let j = Math.max(0, i - 4); j < Math.min(r.n - 1, i + 4); j++) { const ex = r.x[j + 1] - r.x[j], ez = r.z[j + 1] - r.z[j], px = X0 + a * CELL - r.x[j], pz = Z0 + b * CELL - r.z[j], t = Math.max(0, Math.min(1, (px * ex + pz * ez) / (ex * ex + ez * ez))), q = Math.hypot(px - ex * t, pz - ez * t); if (q < d) d = q; } const was = local.get(k); if (was === undefined || d < was) local.set(k, d); } }
      for (const [k, d0] of local) {
        const d = d0 - r.half; if (r.up) { if (d < this.deck[k]) this.deck[k] = d; if (r.kind !== 'ramp' && r.name !== 'Rainbow Bridge') continue; /* the foot of a ramp is part of the street */ const x = X0 + (k % N) * CELL, z = Z0 + Math.floor(k / N) * CELL; if (this.heightNear(r, x, z) > relief(x, z) + 0.5) continue; }
        if (d < own[k]) { own[k] = d; this.near[k] = r.id; } const a = raw[k]; if (a >= 59) raw[k] = d; else { const h = Math.max(K - Math.abs(a - d), 0) / K; raw[k] = Math.min(a, d) - h * h * K * 0.25 * (Math.min(a, d) > -3 ? 1 : 0); }
      }
      if (r.up) for (let i = 0; i < r.n; i += 4) { const key = this.key(r.x[i], r.z[i]); for (const q of [0, 1, -1, 512, -512, 513, -513, 511, -511]) { let l = this.cells.get(key + q); if (!l) this.cells.set(key + q, l = []); l.push(r.id * 65536 + i); } }
    }
  }
  private key(x: number, z: number): number { return (Math.floor(x / 16) + 256) * 512 + Math.floor(z / 16) + 256; }
  private heightNear(r: Road, x: number, z: number): number { let b = 1e9, y = 0; for (let i = 0; i < r.n; i += 3) { const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < b) { b = d; y = r.y[i]; } } return y; }
  look(map: Float32Array, x: number, z: number): number { const u = Math.max(0, Math.min(N - 1.001, (x - X0) / CELL)), v = Math.max(0, Math.min(M - 1.001, (z - Z0) / CELL)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * N + i; return (map[k] * (1 - f) + map[k + 1] * f) * (1 - g) + (map[k + N] * (1 - f) + map[k + N + 1] * f) * g; }
  /** Metres to the tarmac of a street, negative on it. */ tar(x: number, z: number): number { return this.look(this.road, x, z); }
  /** Metres behind the pavement: from 0 on there may be houses. */ free(x: number, z: number): number { return this.tar(x, z) - (this.street(x, z)?.walk ?? 3); }
  /** The street that runs closest. */ street(x: number, z: number): Road | null { const i = Math.round((x - X0) / CELL), j = Math.round((z - Z0) / CELL); if (i < 0 || j < 0 || i >= N || j >= M) return null; const k = this.near[j * N + i]; return k < 0 ? null : this.net.roads[k]; }
  /** The deck above or below a place: the highest one that is not over `y`. Null where there is none. */
  over(x: number, z: number, y: number, margin = 0.5): { y: number; d: number; road: Road; i: number; slope: number } | null {
    let best = null as { y: number; d: number; road: Road; i: number; slope: number } | null; const l = this.cells.get(this.key(x, z)); if (!l) return null; let id = -1, at = -1, least = 1e9;
    const take = (): void => { if (id < 0) return; const r = this.net.roads[id]; let i = at, b = least; for (let j = Math.max(0, at - 3); j <= Math.min(r.n - 1, at + 3); j++) { const d = (r.x[j] - x) ** 2 + (r.z[j] - z) ** 2; if (d < b) { b = d; i = j; } } const dx = x - r.x[i], dz = z - r.z[i], hs = Math.sin(r.hd[i]), hc = Math.cos(r.hd[i]), u = dx * hs + dz * hc, d = dx * hc - dz * hs; if (Math.abs(d) > r.half + margin || Math.abs(u) > 1.2) return; const j = Math.max(0, Math.min(r.n - 2, Math.floor(i + u / r.step))), f = Math.max(0, Math.min(1, i + u / r.step - j)), h = r.y[j] + (r.y[j + 1] - r.y[j]) * f, a = Math.max(0, j - 2), c = Math.min(r.n - 1, j + 3); if (h <= y && (!best || h > best.y)) best = { y: h, d, road: r, i, slope: (r.y[c] - r.y[a]) / ((c - a) * r.step) }; };
    for (const q of l) { const r = Math.floor(q / 65536), i = q % 65536; if (r !== id) { take(); id = r; least = 1e9; at = -1; } const R = this.net.roads[r], d = (R.x[i] - x) ** 2 + (R.z[i] - z) ** 2; if (d < least) { least = d; at = i; } } take(); return best;
  }
  /** Height of the street, the pavement or the land, without anything on stilts. */
  floor(x: number, z: number): number { const d = this.tar(x, z); return relief(x, z) + KERB * sst(0, LIP, d) - (shore(x, z) < 0 ? 3 : 0); }
}

/** The ground as one car feels it: `level` is how high that car is, so that it finds the road it stands on and not the one above. */
export class CityGround implements Ground {
  level = 0; constructor(readonly land: Land) {}
  /** The car is here now. Before every step. */ follow(car: { py: number }): void { this.level = car.py; }
  height(x: number, z: number): number { const u = this.land.over(x, z, this.level + 0.9); const f = this.land.floor(x, z); return u && u.y > f ? u.y : f; }
  sample(x: number, z: number, out: GroundSample, _pressed?: boolean, height?: number): void {
    const u = this.land.over(x, z, this.level + 0.9), f = this.land.floor(x, z), deck = !!u && u.y > f; out.height = height ?? (deck ? u!.y : f); let dx: number, dz: number;
    if (deck) { const h = u!.road.hd[u!.i]; dx = Math.sin(h) * u!.slope; dz = Math.cos(h) * u!.slope; } else { const e = 0.12; dx = (this.land.floor(x + e, z) - this.land.floor(x - e, z)) / (2 * e); dz = (this.land.floor(x, z + e) - this.land.floor(x, z - e)) / (2 * e); const m = Math.hypot(dx, dz); if (m > 0.5) { dx *= 0.5 / m; dz *= 0.5 / m; } }
    const l = 1 / Math.sqrt(1 + dx * dx + dz * dz); out.nx = -dx * l; out.ny = l; out.nz = -dz * l; setSurface(out, KIND.asphalt);
    // Puddles: a wet film takes a little of the grip, unevenly
    const wet = deck ? 0.35 : 0.5 + 0.5 * noise2(x * 0.11, z * 0.11); out.mu *= 0.985 - 0.035 * wet;
  }
}
