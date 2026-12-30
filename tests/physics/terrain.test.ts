/** The ground beside the road: no walls, no seams, nothing buried or floating. Checks the whole stage, not single places. */
import { beforeAll, describe, expect, it } from 'vitest';
import { baseHeight, setTerrain, WORLD } from '../../src/game/layout.ts';
import { buildScatter, STRIDE } from '../../src/game/scatter.ts';
import { loadStage } from './stagedrive.ts';
for (const name of ['stage', 'fast'] as const) describe(name, () => {
const st = loadStage(name), p = { s: 0, d: 0, i: 0, dist: 0 }, half = WORLD / 2 - 20;
/** The height that is drawn: src/render/world.worker.ts uses the stage's shape near the road and the natural hills elsewhere. */
const drawn = (x: number, z: number) => st.project(x, z, p) ? st.shape(x, z) : baseHeight(x, z);
describe('ground beside the road', () => {
  beforeAll(() => setTerrain(st.data.origin)); // both stages share the hills, each looks at its own piece
  it('T1 has no seams where two parts of the stage meet or the corridor ends', () => {
    // Wherever the nearest part of the road changes between two points 2 m apart, halve the way to the exact spot and compare the ground on both sides
    const id = (x: number, z: number) => st.project(x, z, p) ? p.s : -1e4; let worst = 0, n = 0, at = '';
    for (let z = -half; z < half; z += 2) { let prev = id(-half, z); for (let x = -half + 2; x < half; x += 2) { const c = id(x, z); if (Math.abs(c - prev) > 8) { let lo = x - 2, hi = x, il = prev; for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2, im = id(m, z); if (Math.abs(im - il) > Math.abs(im - c)) hi = m; else { lo = m; il = im; } } n++; const q = Math.abs(drawn(hi, z) - drawn(lo, z)); if (q > worst) { worst = q; at = `${lo.toFixed(1)}, ${z}`; } } prev = c; } }
    expect(n).toBeGreaterThan(1000); expect(worst, `at ${at}`).toBeLessThan(0.05);
  }, 60_000);
  it('T2 slopes like the natural hills', () => {
    const a: number[] = []; for (let s = 45; s < st.n - 60; s += 3) for (const side of [-1, 1]) for (let e = 3; e < 72; e += 2) { const q = st.place(s, side * (st.at(st.w, s) / 2 + e)); if (st.project(q.x, q.z, p) && p.dist - st.at(st.w, p.s) / 2 < 2.95) continue; /* road and ditch of another part */ const gx = (drawn(q.x + 0.6, q.z) - drawn(q.x - 0.6, q.z)) / 1.2, gz = (drawn(q.x, q.z + 0.6) - drawn(q.x, q.z - 0.6)) / 1.2; a.push(Math.atan(Math.hypot(gx, gz)) * 57.3); }
    a.sort((x, y) => x - y); expect(a.length).toBeGreaterThan(80_000); expect(a[a.length - 1]).toBeLessThan(40); expect(a[Math.floor(a.length * 0.99)]).toBeLessThan(32);
  }, 60_000);
  it('T3 is felt where it is drawn', () => { let worst = 0; for (let s = 45; s < st.n - 60; s += 7) for (const d of [-72, -55, -41, -39, -20, -9, 9, 20, 39, 41, 55, 72]) { const q = st.place(s, d); worst = Math.max(worst, Math.abs(st.height(q.x, q.z) - drawn(q.x, q.z))); } expect(worst).toBeLessThan(0.12); });
  it('T4 trees and plants stand on it, and no stretch is bare', () => {
    const S = buildScatter(st), near: { s: number; side: number }[] = []; let buried = 0, floating = 0; const look = (d: Float32Array, lo: number, hi: number) => { for (let i = 0; i < d.length; i += STRIDE) { const g = drawn(d[i], d[i + 2]), q = d[i + 1] - g; if (q < lo) buried++; if (q > hi) floating++; } };
    look(S.trees, -0.45, 0.1); look(S.plants, -0.35, 0.25); expect(buried).toBe(0); expect(floating).toBe(0);
    for (let i = 0; i < S.trees.length; i += STRIDE) if (st.project(S.trees[i], S.trees[i + 2], p) && p.dist - st.at(st.w, p.s) / 2 < 15) near.push({ s: p.s, side: Math.sign(p.d) });
    for (const side of [-1, 1]) { const at = near.filter(q => q.side === side && q.s > 40 && q.s < st.n - 60).map(q => q.s).sort((a, b) => a - b); let gap = 0; for (let i = 1; i < at.length; i++) gap = Math.max(gap, at[i] - at[i - 1]); expect(gap).toBeLessThan(30); }
  }, 60_000);
});
});
