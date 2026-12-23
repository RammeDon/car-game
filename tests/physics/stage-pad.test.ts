import { expect, it } from 'vitest';
import { drive } from './stagedrive.ts';
it('simulated gamepad player drives the stage cleanly', async () => {
  const r = await drive('pad', 0.85);
  expect(r.nan).toBe(false); expect(r.finished).toBe(true); expect(r.resets).toBe(0); expect(r.sent).toBe(0); expect(r.maxOff).toBeLessThan(3);
}, 60_000);
