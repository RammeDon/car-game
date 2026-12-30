import { expect, it } from 'vitest';
import { drive } from './stagedrive.ts';
it('simulated keyboard player finishes the stage', async () => {
  const r = await drive('keyboard', 0.8);
  expect(r.nan).toBe(false); expect(r.finished).toBe(true);
  expect(r.resets).toBe(0); expect(r.sent).toBe(0);
}, 60_000);
