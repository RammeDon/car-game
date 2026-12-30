/** On ice with the keyboard, where the throttle is all or nothing: full help brings every car up Col du Givre in one piece. */
import { expect, it } from 'vitest';
import { drive } from './stagedrive.ts';
for (const car of ['car17', 'car30', 'car6']) it(`X ${car}, keyboard on ice`, async () => { Object.assign(process.env, { STAGE: 'givre', DIR: 'forward', CAR: car }); const r = await drive('keyboard', 0.62, 460); expect(r.finished).toBe(true); expect(r.resets).toBe(0); expect(r.sent).toBe(0); expect(r.spins).toBe(0); expect(r.maxDrift).toBeLessThan(60); }, 120_000);
