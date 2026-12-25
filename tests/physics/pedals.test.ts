import { afterEach, describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/game/aids.ts';
import { Control } from '../../src/game/control.ts';
import { readPad, travel } from '../../src/game/input.ts';
import { Engine } from '../../src/physics/engine.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';

const keep: Sim[] = []; afterEach(() => { for (const s of keep.splice(0)) s.world.free(); });
/** A controller as browsers show it: a trigger counts as "pressed" from 12 % on. */
const pad = (left: number, right: number) => ({ id: 'Xbox Wireless Controller', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => { const value = i === 6 ? left : i === 7 ? right : 0; return { value, pressed: value > 0.117 }; }) });
const raw = (throttle: number, brake: number) => ({ left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: true, steer: 0, throttle, brake });

describe('pedals', () => {
  it('P1 a slight pull is a slight pull', () => {
    for (const v of [0.12, 0.25, 0.5, 0.75]) { const s = readPad(pad(v, v)); expect(Math.abs(s.b[6] - v), `${v}`).toBeLessThan(0.05); expect(Math.abs(s.b[7] - v)).toBeLessThan(0.05); }
    const rest = readPad(pad(0.02, 0.02)), full = readPad(pad(0.97, 1)); expect([rest.b[6], rest.b[7], full.b[6], full.b[7]]).toEqual([0, 0, 1, 1]); expect(travel(0, true), 'a trigger that is only a switch').toBe(1);
  });
  it('P2 half the pedal is half the pull, at any engine speed', () => {
    const at = (rpm: number, p: number) => { const e = new Engine(); let t = 0; for (let i = 0; i < 3600; i++) { e.omega = rpm * Math.PI / 30; t = e.update(1 / 1200, p, false); } return t; };
    for (const rpm of [2500, 4500, 6500]) for (const p of [0.25, 0.5, 0.75, 1]) expect(Math.abs(at(rpm, p) / at(rpm, 1) - p), `${rpm} rpm, pedal ${p}`).toBeLessThan(0.05);
  });
  it('P3 the pedal also has a say while the turbo still winds up', () => {
    const early = (p: number) => { const e = new Engine(); let t = 0; for (let i = 0; i < 300; i++) { e.omega = 4500 * Math.PI / 30; t = e.update(1 / 1200, p, false); } return t; }; const f = early(1);
    expect(early(0.25) / f).toBeLessThan(0.4); expect(early(0.5) / f).toBeGreaterThan(0.3); expect(early(0.5) / f).toBeLessThan(0.7); expect(early(0.75) / f).toBeLessThan(0.95);
  });
  it('P4 braking grows evenly with the pedal', async () => {
    const g = async (b: number) => { const s = await Sim.create(new TestGround(0, 0)); keep.push(s); const c = s.car, k = new Control(); k.aids = { ...PRESETS.off }; c.autoShift = false; /* the pedal alone, without the engine's help in a lower gear */ c.reset(0, 0, 0, 27, 4); const run = (t: number, p: number) => { for (let i = 0; i < t / DT; i++) { k.update(c, raw(0, p), DT); s.step(); } }; run(0.3, 0); run(0.25, b); const v = c.speedForward; run(0.6, b); return (v - c.speedForward) / 0.6 / 9.81; };
    const none = await g(0), full = await g(1) - none; for (const b of [0.25, 0.5, 0.75]) expect(Math.abs((await g(b) - none) / full - b), `pedal ${b}`).toBeLessThan(0.05); expect(full + none).toBeGreaterThan(0.95);
  });
  it('P5 the automatic gearbox holds a steady speed with a light foot, without hunting between gears', async () => {
    const s = await Sim.create(new TestGround(0, 0)); keep.push(s); const c = s.car, k = new Control(); k.aids = { ...PRESETS.off }; c.reset(0, 0, 0, 16, 2); for (let i = 0; i < 6 / DT; i++) { k.update(c, raw(0.3, 0), DT); s.step(); } const n = c.shiftCount; for (let i = 0; i < 6 / DT; i++) { k.update(c, raw(0.3, 0), DT); s.step(); } expect(c.shiftCount - n).toBeLessThan(3); expect(c.speed).toBeGreaterThan(16);
  });
  it('P6 braking against a rail with the wheels still spinning does not stop the game, and finds reverse once they have slowed down', async () => {
    const s = await Sim.create(new TestGround(0, 0)); keep.push(s); const c = s.car, k = new Control(); c.reset(0, 0, 0, 0, 2); for (let i = 0; i < 4; i++) c.drive.w[i] = 75; /* first gear would tear the engine apart */
    let asked = 0; const shift = c.shift.bind(c); c.shift = d => { if (++asked > 1000) throw new Error('asks for a lower gear for ever'); shift(d); };
    for (let i = 0; i < 2 / DT; i++) { asked = 0; k.update(c, raw(0, 1), DT); s.step(); } expect(c.gear).toBe(-1);
  });
});
