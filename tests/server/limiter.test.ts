import { describe, expect, it } from 'vitest';
import { Limiter } from '../../server/auth.ts';

describe('rate limits', () => {
  it('counts attempts and forgets them in time', () => { let t = 0; const l = new Limiter(2, 60, () => t); l.count('a'); expect(l.wait('a')).toBe(0); l.count('a'); expect(l.wait('a')).toBe(60); expect(l.wait('b')).toBe(0); t = 61_000; expect(l.wait('a')).toBe(0); });
  it('stays quick with a crowd of names and evicts the oldest first', () => {
    const l = new Limiter(1, 60, () => 0), start = process.cpuUsage();
    for (let i = 0; i < 100_000; i++) { l.wait(`n${i}`); l.count(`n${i}`); }
    // Keep the 2s budget for work the limiter does, excluding time scheduled away
    // while other test workers are running physics, browser and audio checks.
    const cpu = process.cpuUsage(start);
    expect((cpu.user + cpu.system) / 1000).toBeLessThan(2000);
    expect(l.wait('n49999')).toBe(0);
    expect(l.wait('n50000')).toBe(60);
    expect(l.wait('n99999')).toBe(60);
  });
});
