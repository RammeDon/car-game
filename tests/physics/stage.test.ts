import { expect, it } from 'vitest';
import { drive } from './stagedrive.ts';
it('H11 scripted driver finishes the stage cleanly', async () => {
  const a = await drive('ideal', 0.8);
  expect(a.nan).toBe(false); expect(a.finished).toBe(true); expect(a.resets).toBe(0); expect(a.maxOff).toBeLessThan(6);
}, 60_000);
