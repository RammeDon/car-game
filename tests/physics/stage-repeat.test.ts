import { expect, it } from 'vitest';
import { drive } from './stagedrive.ts';
it('H11 the same drive gives the same result', async () => {
  const a = await drive('ideal', 0.8, 45), b = await drive('ideal', 0.8, 45);
  expect(a.s).toBeGreaterThan(500); expect(b.s).toBe(a.s); expect(b.end).toEqual(a.end);
}, 60_000);
