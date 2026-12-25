import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { driveFiles, driveLevels, type DriveFrame } from '../../src/audio/drive.ts';
import { ALL_CARS } from '../../src/game/cars.ts';
import { canRead, clip, DIR } from './mixdown.ts';

function mix(frame: Partial<DriveFrame>, inside = false, pace = 1) {
  const values: Record<string, { gain: number; rate: number; pan: number }> = {};
  driveLevels({ volume: 1, speed: 28, ...frame }, inside, pace, (key, gain, rate, pan = 0) => {
    values[key] = { gain, rate, pan };
  });
  return values;
}

it('ships unique engine recordings for the whole fleet and every layer used in a frame', () => {
  const motors = ALL_CARS.map(c => `drive/${c.id}.flac`);
  const layers = Object.keys(mix({})).filter(k => k !== 'motor').map(k => `drive/${k}.flac`);
  expect([...driveFiles].sort()).toEqual([...motors, ...layers, 'drive/release.flac'].sort());
  for (const f of driveFiles) expect(existsSync(DIR + f), f).toBe(true);
  expect(new Set(motors.map(f => readFileSync(DIR + f).toString('base64'))).size).toBe(motors.length);
});

it('matches crank speed, ignition cut, boost, gearbox speed and camera', () => {
  expect(mix({ rpm: 4800 }).motor.rate).toBe(1);
  expect(mix({ rpm: 2400 }).motor.rate).toBe(0.5);
  expect(mix({ load: 1, cut: 1 }).motor.gain).toBeLessThan(mix({ load: 0 }).motor.gain);
  expect(mix({ turbo: 0 }).spool.gain).toBe(0);
  expect(mix({ turbo: 1 }).spool.gain).toBeGreaterThan(0);
  expect(mix({ shaft: 160 }, true).whine.gain).toBeGreaterThan(mix({ shaft: 160 }).whine.gain);
  expect(mix({ shaft: -160 }, true, 0.5).whine.rate).toBe(mix({ shaft: 80 }).whine.rate);
  expect(mix({ passL: 0.8 }).air.pan).toBeLessThan(0);
  expect(mix({ passR: 0.8 }).air.pan).toBeGreaterThan(0);
});

it('switches with wheel contact and puts slip on the correct side', () => {
  const tyres = ['gravel', 'slide', 'mud', 'brush', 'road', 'skid', 'ice', 'snow'];
  for (const key of tyres) {
    expect(mix({ contact: 0, slipL: 9 })[key].gain, key).toBe(0);
    expect(mix({ speed: 0 })[key].gain, key).toBe(0);
  }
  for (const [material, layer] of Object.entries({ wet: 'mud', verge: 'brush', tar: 'road', ice: 'ice', snow: 'snow' })) {
    const m = mix({ [material]: 1 });
    expect(m[layer].gain).toBeGreaterThan(0);
    expect(m.gravel.gain).toBe(0);
    expect(m.skid.gain).toBe(0);
  }
  const split = mix({ tar: 0.25, snow: 0.5, contact: 0.75, slipR: 9 });
  expect(split.road.gain).toBeCloseTo(mix({ tar: 1 }).road.gain / 4);
  expect(split.skid.pan).toBeGreaterThan(0);
  expect(split.gravel.gain).toBe(0);
  expect(mix({ slipL: 9 }).slide.pan).toBeLessThan(0);
});

it.skipIf(!canRead)('decodes clean loops and five separated menu cues', () => {
  for (const f of [...driveFiles, 'drive/menu.flac']) {
    const [x] = clip(f);
    let sum = 0, delta = 0, peak = 0;
    for (let i = 0; i < x.length; i++) {
      sum += x[i] ** 2;
      if (i) delta += (x[i] - x[i - 1]) ** 2;
      peak = Math.max(peak, Math.abs(x[i]));
    }
    expect(peak, f).toBeLessThan(0.99);
    expect(Math.sqrt(sum / x.length), f).toBeGreaterThan(0.03);
    if (f.endsWith('menu.flac')) {
      const slot = x.length / 5;
      for (let i = 0; i < 5; i++) {
        const part = x.slice(slot * i, slot * (i + 1));
        expect(Math.max(...part.slice(0, 960).map(Math.abs))).toBeGreaterThan(0.1);
        expect(Math.max(...part.slice(-240).map(Math.abs))).toBeLessThan(0.001);
      }
    } else {
      expect(Math.abs(x[0] - x[x.length - 1]), f).toBeLessThan(6 * Math.sqrt(delta / x.length));
    }
  }
}, 30_000);
