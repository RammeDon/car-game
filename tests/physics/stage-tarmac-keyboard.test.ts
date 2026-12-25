/** Kazemori Pass with the keyboard, on both kinds of tyres: hairpins of 12 m between rails, with keys that know only all or nothing and hands that are a fifth of a second late. */
import { expect, it } from 'vitest';
import { drive } from './stagedrive.ts';
for (const dir of ['forward', 'back']) for (const car of ['car17', 'car57']) for (const street of ['', '1']) it(`${car} ${dir}, ${street ? 'street' : 'rally'} tyres`, async () => {
  Object.assign(process.env, { STAGE: 'kazemori', DIR: dir, CAR: car, STREET: street }); const r = await drive('keyboard', 0.74); delete process.env.STREET;
  expect(r.finished).toBe(true); expect(r.spins).toBe(0); expect(r.sent + r.resets).toBeLessThan(3);
}, 90_000);
