/** The stage limit: who is sent back to the road, and who is not. */
import { expect, it } from 'vitest';
import { LIMIT, Limits, Return, type Verdict } from '../../src/game/limits.ts';
import { DT } from '../../src/physics/sim.ts';
import { loadStage } from './stagedrive.ts';
const st = loadStage(), up = [0, 1, 0];
/** Moves a point along a path at 15 m/s and returns every verdict on the way. */
function walk(path: [number, number][], s: number, U = up): { seen: Verdict[]; last: Verdict; edge: number; L: Limits } {
  const L = new Limits(st), seen: Verdict[] = []; L.reset(s); let last: Verdict = 'ok';
  for (let i = 1; i < path.length; i++) { const [ax, az] = path[i - 1], [bx, bz] = path[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / (15 * DT))); for (let k = 1; k <= n; k++) { const t = k / n; last = L.update({ px: ax + (bx - ax) * t, pz: az + (bz - az) * t, vx: (bx - ax) / (n * DT), vz: (bz - az) / (n * DT), U }, DT); if (seen[seen.length - 1] !== last) seen.push(last); if (last !== 'ok' && last !== 'warn') return { seen, last, edge: L.edge, L }; } }
  return { seen, last, edge: L.edge, L };
}
const at = (s: number, d: number): [number, number] => { const q = st.place(s, d); return [q.x, q.z]; }, W = (s: number) => st.at(st.w, s) / 2, bend = (s: number, w: number) => { let m = 0; for (let k = Math.max(0, s - w); k < Math.min(st.n, s + w); k++) m = Math.max(m, Math.abs(st.kv[k])); return m; };
const hairpins = st.data.notes.filter(n => n.dir && n.grade === 0);

it('L1 leaving the road by 15 m is noticed everywhere, with a warning first', () => {
  let n = 0; for (let s = 60; s < st.n - 90; s += 35) for (const side of [-1, 1]) { if (bend(s, 40) > 0.02) continue; const r = walk([at(s, 0), at(s, side * (W(s) + 30))], s); n++; expect(r.seen, `at ${s}`).toEqual(['ok', 'warn', 'left']); expect(r.edge).toBeGreaterThan(LIMIT.out); expect(r.edge).toBeLessThan(LIMIT.out + 0.3); expect(Math.abs(r.L.s - s)).toBeLessThan(3); } expect(n).toBeGreaterThan(100);
});
it('L2 running wide and coming back is free, the warning goes away', () => {
  for (let s = 60; s < st.n - 120; s += 35) for (const side of [-1, 1]) { if (bend(s + 20, 60) > 0.02) continue; const r = walk([at(s, 0), at(s + 15, side * (W(s) + 13.5)), at(s + 34, 0)], s); expect(r.seen, `at ${s}`).toEqual(['ok', 'warn', 'ok']); }
});
it('L3 cutting a corner a little is allowed, crossing from one leg of a hairpin to the other is not', () => {
  expect(hairpins.length).toBeGreaterThan(1);
  for (const h of hairpins) {
    const len = h.radius * h.angle / 57.3, inside: [number, number][] = []; for (let s = h.s - 8; s < h.s + len + 16; s += 1) inside.push(at(s, h.dir * (W(s) + 2.5 * Math.min(1, Math.min(s - h.s + 8, h.s + len + 16 - s) / 8) - 1))); expect(walk(inside, h.s - 8).last, `inside line at ${h.s}`).toBe('ok');
    const mid = h.s + len / 2 + 3, far = len / 2 + 34; expect(['left', 'shortcut'], `across at ${h.s}`).toContain(walk([at(mid - far, 0), at(mid + far, 0)], mid - far).last);
  }
});
it('L4 on the roof for 3 seconds, not for a quick roll', () => {
  const [px, pz] = at(300, 0), body = (y: number) => ({ px, pz, vx: 0, vz: 0, U: [0, y, 0] }), L = new Limits(st); L.reset(300); let t = 0; for (; t < 2.8; t += DT) expect(L.update(body(-1), DT)).toBe('ok'); expect(L.update(body(1), DT)).toBe('ok');
  t = 0; let v: Verdict = 'ok'; while (t < 5 && v === 'ok') { v = L.update(body(-1), DT); t += DT; } expect(v).toBe('roof'); expect(t).toBeCloseTo(3, 1);
});
it('L5 the fade puts the car back exactly once, while the picture is black', () => {
  const R = new Return(); let puts = 0, at0 = -1, peak = 0, v = 0; R.begin(); for (let i = 0; i < 240; i++) { v = R.update(DT, () => { puts++; at0 = i * DT; }); peak = Math.max(peak, v); } expect(puts).toBe(1); expect(peak).toBe(1); expect(v).toBe(0); expect(at0).toBeGreaterThan(Return.OUT - 0.02); expect(R.active).toBe(false);
});
