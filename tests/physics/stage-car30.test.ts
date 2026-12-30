/** Number 30 all the way round, driven as people drive: controller, keyboard, and without any help. */
import { expect, it } from 'vitest';
import { PRESETS } from '../../src/game/aids.ts';
import { drive } from './stagedrive.ts';
const car = 'car30'; for (const [kind, pace, aids] of [['pad', 0.84, PRESETS.full], ['keyboard', 0.78, PRESETS.full], ['skilled', 0.82, PRESETS.off]] as const) it(`X ${car}, ${kind}`, async () => { process.env.CAR = car; const r = await drive(kind, pace, 420, false, {}, undefined, aids); expect(r.finished).toBe(true); expect(r.resets).toBe(0); expect(r.sent).toBe(0); expect(r.spins).toBe(0); expect(r.maxOff).toBeLessThan(4); }, 90_000);
