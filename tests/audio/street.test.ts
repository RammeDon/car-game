import { expect, it } from 'vitest';
import { SoundFeed } from '../../src/audio/feed.ts';
import { secondarySpool, VOICES } from '../../src/audio/synth.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround, KIND } from '../../src/physics/surface.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
import { usualCar } from '../../src/game/setups.ts';
import { hear } from './voices.ts';
import { streetPull } from './scenes.ts';
import { level, spectrum, SR } from './analyse.ts';

it('Tsuru fires twice per revolution, with a second induction path under load', () => {
  const voice = VOICES.car86;
  expect(voice.turbine).toBe(0);
  expect(voice.top).toBe(CAR_PHYSICS.car86.engine.limiter);
  const energy = (rpm: number, throttle: number) => {
    const { L } = hear(voice, { rpm, load: 1, turbo: 0, throttle }, 0.8);
    const f = rpm / 30;
    expect(level(L.slice(SR / 4), f)).toBeGreaterThan(level(L.slice(SR / 4), f / 2) * 3);
    return spectrum(L.slice(SR / 4)).slice(155, 244).reduce((a, b) => a + b);
  };
  expect(energy(3600, 1)).toBeCloseTo(energy(3600, 0), 5);
  expect(energy(6600, 1)).toBeGreaterThan(energy(6600, 0) * 1.08);
});

it('tells wheelspin from lock using actual tyre speed and ignores a lifted wheel', async () => {
  const sim = await Sim.create(new TestGround(KIND.asphalt, 0), { car: usualCar(CAR_PHYSICS.car77, 'tarmac') });
  const c = sim.car, feed = new SoundFeed();
  try {
    c.reset(0, 0, 0);
    let spin = 0, locked = 0;
    for (let n = 0; n < 7 / DT; n++) {
      const t = n * DT;
      c.input.handbrake = t < 1.55 || t > 5.34 ? 1 : 0;
      c.input.throttle = t > 0.35 && t < 4.96 ? 1 : 0;
      c.input.brake = t > 5.47 ? 1 : 0;
      sim.step();
      const f = feed.state(sim, false);
      if (f.rubL! > 0.5 && f.spinL! > 0.5 && !c.input.handbrake) spin++;
      if (f.rubL! > 0.5 && f.spinL! < -0.5 && c.input.brake) locked++;
    }
    expect(spin * DT).toBeGreaterThan(0.35);
    expect(locked * DT).toBeGreaterThan(0.35);
    // Only the left front has load on asphalt. A right wheel spinning
    // faster on gravel must leave the right-hand tarmac channel silent.
    const [left, right] = c.wheels;
    for (const w of c.wheels) {
      w.contact = true;
      w.fz = 0;
      w.force.slipSpeed = 12;
    }
    left.fz = right.fz = c.p.mass * 9.81 / 4;
    left.treadDelta = -12;
    right.ground.kind = KIND.loose;
    right.force.slipSpeed = right.treadDelta = 18;
    expect(feed.state(sim, false)).toMatchObject({ rubL: 1, spinL: -1, rubR: 0, spinR: 0 });
    for (const w of c.wheels) w.contact = false;
    expect(feed.state(sim, false)).toMatchObject({ rubL: 0, rubR: 0, spinL: 0, spinR: 0 });
  } finally { sim.world.free(); }
});

it('wheelspin sings higher than a locked tyre with equal slip speed', () => {
  const bands = (spin: number) => {
    const { L } = hear(VOICES.car86, { rpm: 950, load: 0.01, tar: 1, turbo: 0, speed: 20,
      slipL: 8, slipR: 8, spinL: spin, spinR: spin, rubL: 1, rubR: 1 }, 0.8);
    const p = spectrum(L.slice(SR / 4));
    const sum = (a: number, b: number) => p.slice(Math.floor(a * 8192 / SR), Math.ceil(b * 8192 / SR)).reduce((x, y) => x + y);
    return sum(990, 1350) / sum(535, 810);
  };
  expect(bands(1)).toBeGreaterThan(bands(-1) * 3);
});

it('separates the sixes at matched engine speed and pressure', () => {
  const rpm = 4800, firingHz = rpm * 3 / 60;
  const samples = ['car87', 'car88'].map(id => {
    const voice = VOICES[id], car = CAR_PHYSICS[id];
    expect(voice.order).toEqual([0, 120, 240, 360, 480, 600]);
    expect(voice.top).toBe(car.engine.limiter);
    expect(car.drive.gears).toHaveLength(6);
    const { L } = hear(voice, { rpm, load: 0.9, throttle: 1, turbo: 0.8, boost: 1.05 }, 1.2);
    const settled = L.slice(SR / 3);
    expect(level(settled, firingHz)).toBeGreaterThan(level(settled, 180) * 10);
    const p = spectrum(settled);
    const sum = (from: number, to: number) => p.slice(Math.floor(from * 8192 / SR), Math.ceil(to * 8192 / SR)).reduce((x, y) => x + y);
    return sum(1800, 4000) / sum(180, 850);
  });
  expect(VOICES.car87.twins?.changeover).toBe(0);
  expect(VOICES.car88.twins?.changeover).toBe(4000);
  expect(samples[0]).toBeGreaterThan(samples[1] * 1.5);
});

it('winds up the sequential turbine progressively and lets it coast through a high-rpm lift', () => {
  const staged = VOICES.car88.twins!.changeover, parallel = VOICES.car87.twins!.changeover;
  expect(secondarySpool(0, 1, 3300, staged, 0.5)).toBe(0);
  expect(secondarySpool(0, 1, 3300, parallel, 0.5)).toBeGreaterThan(0.99);
  let speed = 0;
  for (let rpm = 3500; rpm <= 4300; rpm += 10) {
    speed = secondarySpool(speed, 1, rpm, staged, 0.01);
    if (rpm === 3900) {
      expect(speed).toBeGreaterThan(0.25);
      expect(speed).toBeLessThan(0.5);
    }
  }
  expect(speed).toBeGreaterThan(0.9);
  expect(secondarySpool(speed, 0, 5400, staged, 0.165)).toBeCloseTo(speed / Math.E, 5);
});

it.each(['car87', 'car88'])('%s keeps the shift and lift sounds below the rally exhaust bursts', async id => {
  const { log } = await streetPull(id);
  const amounts = log.flatMap(({ e }) => e.type === 'bang' ? [e.amount] : []);
  expect(log.some(({ e }) => e.type === 'shift')).toBe(true);
  expect(amounts.length).toBeGreaterThan(0);
  // The middle and large samples duck the engine in Picker.bang.
  expect(Math.max(...amounts)).toBeLessThan(0.32);
});
