/** xerolithia, forward: with four, with two wrong and with two right driven wheels, driven like a person with a controller and like a machine, without leaving the road. */
import { expect, it } from 'vitest';
import { drive } from './stagedrive.ts';
for (const car of ['car17', 'car6', 'car57']) for (const [kind, pace] of [['ideal', 0.85], ['pad', 0.76]] as const) it(`${car} ${kind}`, async () => { Object.assign(process.env, { STAGE: 'xerolithia', DIR: 'forward', CAR: car }); const r = await drive(kind, pace, 420); expect(r.finished).toBe(true); expect(r.resets).toBe(0); expect(r.sent).toBe(0); expect(r.spins).toBe(0); }, 90_000);
