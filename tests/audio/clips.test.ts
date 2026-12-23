import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Bank, Picker } from '../../src/audio/bank.ts';
import { crash, jump, lift, stage } from './scenes.ts';
const bank = JSON.parse(readFileSync('public/assets/sound/bank.json', 'utf8')) as Bank;
const bangs = (s: Awaited<ReturnType<typeof lift>>) => s.log.filter(q => q.e.type === 'bang').map(q => ({ t: q.t, a: (q.e as { amount: number }).amount }));
const hits = (s: Awaited<ReturnType<typeof lift>>) => s.log.filter(q => q.e.type === 'hit').map(q => ({ t: q.t, ...(q.e as { kind: string; speed: number; side: number }) }));
describe('bangs like a WRC car', () => {
  it('S6 lifting off gives an irregular burst that starts hard and dies away', async () => {
    const all = bangs(await lift(27)), counts: number[] = [], gaps: number[] = []; let hardFirst = 0;
    for (let k = 0; k < 5; k++) { const t0 = k * 5.4 + 3.2, b = all.filter(q => q.t >= t0 && q.t < t0 + 1.3 && q.a > 0.2); /* shots, not every small crackle */ counts.push(b.length); expect(b.length).toBeGreaterThanOrEqual(2); expect(b.length).toBeLessThanOrEqual(8); if (b[0].a >= Math.max(...b.map(q => q.a)) - 0.12) hardFirst++; for (let i = 1; i < b.length; i++) gaps.push(b[i].t - b[i - 1].t); expect(all.filter(q => q.t > t0 + 1.6 && q.t < t0 + 2.2).length).toBeLessThanOrEqual(3); }
    expect(hardFirst).toBeGreaterThanOrEqual(4); expect(new Set(counts).size).toBeGreaterThan(1); const m = gaps.reduce((a, v) => a + v, 0) / gaps.length; expect(Math.sqrt(gaps.reduce((a, v) => a + (v - m) ** 2, 0) / gaps.length) / m).toBeGreaterThan(0.35);
  });
  it('S7 most full-throttle gear changes bang, steady driving does not', async () => { const s = await stage(45, 30), b = bangs(s); expect(b.length).toBeGreaterThan(6); expect(b.length).toBeLessThan(110); expect(b.filter(q => q.a > 0.66).length).toBeGreaterThan(3); }, 30_000);
});
describe('collisions', () => {
  it('S8 one crash is one sound, harder at speed, and knows what was hit', async () => {
    for (const kind of ['tree', 'rock'] as const) { const a = hits(await crash(25, kind)).filter(h => h.kind === kind), b = hits(await crash(80, kind)).filter(h => h.kind === kind); expect(a.length).toBeGreaterThan(0); expect(a.length).toBeLessThanOrEqual(3); expect(b.length).toBeLessThanOrEqual(4); expect(b[0].speed).toBeGreaterThan(a[0].speed * 1.5); }
  });
  it('S8b comes from the side that was hit', async () => { const l = hits(await crash(40, 'tree', 0.75))[0], r = hits(await crash(40, 'tree', -0.75))[0]; expect(l.side).toBeLessThan(-0.3); expect(r.side).toBeGreaterThan(0.3); });
  it('S8c the jump ends in one landing', async () => { const h = hits(await jump()).filter(q => q.kind === 'land'), big = h.filter(q => q.speed > 1.5); expect(big.length).toBeGreaterThan(0); expect(h.length).toBeLessThanOrEqual(4); });
});
describe('clip choice', () => {
  it('S9 never the same clip twice in a row, heavier events are louder and richer', () => {
    let seed = 1; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, p = new Picker(bank, rnd); let last = ''; for (let i = 0; i < 200; i++) { const f = p.bang(0.9).voices[0].file; expect(f).not.toBe(last); last = f; }
    const sum = (k: 'tree' | 'rock' | 'ground' | 'land' | 'bottom', s: number) => { let g = 0, n = 0; for (let i = 0; i < 40; i++) { const v = p.hit(k, s, 0).voices; n += v.length; g += Math.sqrt(v.reduce((a, q) => a + q.gain ** 2, 0)); } return [g / 40, n / 40]; };
    for (const k of ['tree', 'rock', 'ground', 'land'] as const) { const a = sum(k, 0.6), b = sum(k, 7); expect(b[0]).toBeGreaterThan(a[0] * 1.8); expect(b[1]).toBeGreaterThanOrEqual(a[1]); }
    for (const e of [p.bang(0.1), p.bang(0.5), p.hit('tree', 9, -1), p.hit('land', 5, 0)]) for (const v of e.voices) { expect(Math.abs(v.pan)).toBeLessThanOrEqual(1); expect(v.rate).toBeGreaterThan(0.8); expect(v.rate).toBeLessThan(1.2); }
  });
});
