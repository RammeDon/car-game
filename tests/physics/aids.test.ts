/** Driving aids: "Full" keeps the car tidy, "Slides" lets it hang out and holds it there, "Off" leaves everything to the player. */
import { describe, expect, it } from 'vitest';
import { type Aids, aidsFrom, PRESET_SETTINGS, PRESETS } from '../../src/game/aids.ts';
import { Control, type RawInput } from '../../src/game/control.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { drive } from './stagedrive.ts';
const keep: Sim[] = [], raw = (o: Partial<RawInput>): RawInput => ({ left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: true, steer: 0, throttle: 0, brake: 0, ...o });
async function run(aids: Aids, kmh: number, secs: number, plan: (t: number) => Partial<RawInput>, surface = 0, each?: (t: number, c: Sim['car'], ctl: Control) => void) {
  const sim = await Sim.create(new TestGround(surface, 1)); keep.push(sim); const c = sim.car, ctl = new Control(); ctl.aids = { ...aids }; c.reset(0, 0, 0, kmh / 3.6, kmh > 95 ? 4 : kmh > 60 ? 3 : kmh > 35 ? 2 : 1); const slide: number[] = [], speed: number[] = [];
  for (let i = 0; i < secs / DT; i++) { ctl.update(c, raw(plan(i * DT)), DT); sim.step(); slide.push(-c.driftAngle * 57.3); speed.push(c.speed * 3.6); each?.(i * DT, c, ctl); } return { slide, speed, at: (t: number) => Math.min(slide.length - 1, Math.round(t / DT)), max: (a: number, b: number) => Math.max(...slide.slice(Math.round(a / DT), Math.round(b / DT))) };
}
const flick = (t: number) => t < 0.45 ? { steer: -1 } : { steer: 1, throttle: t > 0.9 ? 1 : 0 };
describe('driving aids', () => {
  for (const [name, surface, kmh] of [['packed', 0, 45], ['packed', 0, 75], ['loose', 1, 75]] as const) it(`A1 Slides: full stick and throttle hold a big slide under power, ${name} ${kmh} km/h`, async () => {
    const r = await run(PRESETS.slides, kmh, 7, t => ({ steer: t < 5 ? 1 : 0, throttle: 1 }), surface), a = r.slide.slice(r.at(2), r.at(5)), m = a.reduce((x, y) => x + y, 0) / a.length;
    expect(m).toBeGreaterThan(28); expect(m).toBeLessThan(46); expect(Math.max(...a) - Math.min(...a)).toBeLessThan(18); expect(r.speed[r.at(5)]).toBeGreaterThan(kmh < 60 ? r.speed[0] + 5 : r.speed[0] - 14); /* cornering at 1 g costs speed */ expect(Math.max(...r.slide.slice(r.at(6.4)).map(Math.abs))).toBeLessThan(8);
  });
  it('A2 a flick swings the car round in Slides, Full catches it', async () => { const s = await run(PRESETS.slides, 85, 3, flick), f = await run(PRESETS.full, 85, 3, flick); expect(s.max(0.45, 2.4)).toBeGreaterThan(30); expect(s.max(0, 3)).toBeLessThan(62); expect(f.max(0.45, 3)).toBeLessThan(s.max(0.45, 3) - 5); });
  it('A3 half a stick is clean cornering in Slides', async () => { const r = await run(PRESETS.slides, 75, 4, () => ({ steer: 0.5, throttle: 0.5 })); expect(r.max(0.5, 4)).toBeLessThan(16); });
  it('A4 the handbrake brings the tail round, and it can be caught', async () => { const r = await run(PRESETS.slides, 60, 4.5, t => ({ steer: t < 1.1 ? 1 : 0, handbrake: t > 0.25 && t < 0.95 ? 1 : 0, throttle: t > 0.95 ? 1 : 0 }), 1); expect(r.max(0, 2)).toBeGreaterThan(38); expect(r.max(0, 4.5)).toBeLessThan(80); expect(Math.abs(r.slide[r.slide.length - 1])).toBeLessThan(8); });
  it('A5 Off: nothing is steered without the hands, and the hands always get what they ask for', async () => {
    let worst = 0; const r = await run(PRESETS.off, 70, 3, t => ({ steer: t < 0.8 ? 0.7 : 0, throttle: 1 }), 0, (t, c, ctl) => { if (t > 0.2 && t < 0.8) expect(ctl.steer).toBeGreaterThan(0.15); if (t > 1.1) worst = Math.max(worst, Math.abs(ctl.steer)); /* hands off: straight wheels, however far the car slides */ expect(c.input.throttle).toBe(1); }); expect(worst).toBeLessThan(0.02); void r;
  });
  it('A6 brake help and traction control are separate switches', async () => {
    const slip = async (brake: number, traction: number, plan: Partial<RawInput>, kmh: number) => { let m = 0; await run({ ...PRESETS.full, brake, traction }, kmh, 1.2, () => plan, 1, (t, c) => { if (t > 0.5) m += Math.abs(c.drive.w[0] + c.drive.w[2] - 2 * c.speedForward / c.tyre.radius) / 2 * DT; }); return m; };
    expect(await slip(0, 0, { brake: 1 }, 80)).toBeGreaterThan(await slip(1, 0, { brake: 1 }, 80) * 1.1); expect(await slip(1, 0, { throttle: 1 }, 30)).toBeGreaterThan(await slip(1, 1, { throttle: 1 }, 30) * 1.25);
  });
  it('A7 menu settings and presets agree', () => { for (const k of Object.keys(PRESETS)) { const a = aidsFrom({ help: 'custom', ...PRESET_SETTINGS[k] }); for (const q of Object.keys(a) as (keyof Aids)[]) expect(a[q]).toBeCloseTo(PRESETS[k][q], 6); expect(aidsFrom({ help: k })).toEqual(a); } expect(aidsFrom({})).toEqual(aidsFrom({ help: 'full' })); });
  it('A8 a keyboard player gets round the stage in Slides', async () => { const r = await drive('keyboard', 0.84, 420, false, {}, undefined, PRESETS.slides); expect(r.finished).toBe(true); expect(r.resets).toBe(0); expect(r.sent).toBe(0); expect(r.slideShare).toBeGreaterThan(0.05); }, 60_000);
});
