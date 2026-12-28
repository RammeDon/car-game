import { expect, it } from 'vitest';
import { CarSynth, VOICES } from '../../src/audio/synth.ts';
import { streetVoices } from '../../src/audio/street.ts';
import { ValveTrain } from '../../src/audio/valvetrain.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
import { db, level, spectrum, SR } from './analyse.ts';
import { hear } from './voices.ts';

const ids = Array.from({ length: 15 }, (_, i) => 'car' + (i + 70));
const gas = { throttle: 1, load: 1, rpm: 4800, turbo: 0 };
const highBand = (x: Float32Array, lo: number, hi: number, rate = SR) => spectrum(x)
  .slice(Math.ceil(lo * 8192 / rate), Math.ceil(hi * 8192 / rate)).reduce((a, b) => a + b, 0);

it('only the 15 designated street builds receive the new motor and each follows the simulated engine', () => {
  expect(Object.keys(VOICES).filter(id => VOICES[id].street)).toEqual(ids);
  for (const id of ids) {
    const { engine } = CAR_PHYSICS[id], v = streetVoices[id], p = v.street, n = p.firing.length;
    expect([p.idle, v.top, Boolean(p.turbo)], id).toEqual([engine.idle, engine.limiter, Boolean(engine.press)]);
    expect([...p.firing].sort().join('')).toEqual('12345678'.slice(0, n));
    expect(v.order).toEqual(Array.from({ length: n }, (_, i) => i * 720 / n));
    for (const row of [v.pipes, v.dull, v.gain]) expect(row, id).toHaveLength(n);
    if (p.manifold) expect(p.manifold.banks).toHaveLength(n);
    if (!p.turbo) expect([v.turbine, p.release, p.spool], id).toEqual([0, 0, 0]);
  }
});

it.each(ids)('%s keeps its four-stroke firing frequency at 4,800 rpm', id => {
  const v = streetVoices[id], f = 40 * v.order.length;
  const x = hear(v, { ...gas, turbo: v.turbine ? 0.9 : 0 }, 0.8).L.slice(SR / 3);
  const dominant = Math.max(...Array.from({ length: 16 }, (_, i) => level(x, (i + 1) * 40)));
  expect(db(level(x, f) / dominant)).toBeGreaterThan(-9);
});

it('V8 collector arrivals follow cylinder numbering and retain the uneven beats of the two cross-plane cranks', () => {
  const halfOrders = (id: string, right: string) => {
    const v = streetVoices[id], p = v.street;
    expect([...p.firing].map(c => right.includes(c) ? 'R' : 'L').join('')).toBe(p.manifold!.banks);
    const x = hear(v, gas, 0.8).L.slice(SR / 3);
    return db((level(x, 120) + level(x, 200)) / level(x, 320));
  };
  const boa = halfOrders('car76', '2468'), pike = halfOrders('car79', '1234');
  const bend = halfOrders('car77', '1234');
  expect(Math.min(boa, pike) - bend).toBeGreaterThan(9);
  expect(pike).toBeGreaterThan(boa);
  const air = (id: string) => {
    const x = hear(streetVoices[id], gas, 0.8).L.slice(SR / 3);
    return highBand(x, 2000, 12000) / highBand(x, 30, 12000);
  };
  expect(air('car77')).toBeGreaterThan(air('car76') * 2);
});

it('the Sula retains its 144° beat and the first three firing harmonics on boost', () => {
  const v = streetVoices.car81;
  expect(v.street.firing).toBe('12453');
  const x = hear(v, { ...gas, turbo: 0.92, boost: 1.15 }, 0.8).L.slice(SR / 3);
  for (const f of [200, 400, 600]) {
    expect(db(level(x, f) / Math.max(level(x, f - 40), level(x, f + 40)))).toBeGreaterThan(8);
  }
});

it('the Hibiki gains a hard intake edge only on the high cam and under throttle', () => {
  const v = streetVoices.car70;
  const change = (rpm: number, throttle: number) => {
    const band = (switchAt: number) => highBand(hear({ ...v, secondary: [switchAt, 165, 1540] },
      { ...gas, rpm, throttle }, 0.8).L.slice(SR / 3), 2200, 4300);
    return db(band(v.secondary![0]) / band(15000));
  };
  expect(change(6100, 1)).toBeCloseTo(0, 5);
  expect(change(7200, 0)).toBeCloseTo(0, 5);
  expect(change(7200, 1)).toBeGreaterThan(1.7);
});

it('the Spuk cooling fan follows crank speed even when coasting', () => {
  const v = streetVoices.car80;
  for (const rpm of [3300, 5100]) {
    const tone = (fan?: number) => {
      const x = hear({ ...v, street: { ...v.street, fan } }, { rpm, load: 0, throttle: 0 }, 0.85).L.slice(SR / 3);
      return level(x, rpm / 60 * 11 * 1.67, 0.001);
    };
    expect(db(tone(v.street.fan) / tone())).toBeGreaterThan(10);
  }
});

it('turbine inertia separates a quick recirculation, a late twin and the slower Buick single', () => {
  function response(id: string) {
    const v = streetVoices[id], t = new ValveTrain(v.street, v.top);
    t.update(3150, 1, 1, 1, 0.1);
    const early = t.shaft;
    t.update(5400, 1, 1, 1, 1.6);
    t.update(4900, 0, 0, 0, 0.14);
    return { early, carry: t.shaft };
  }
  const small = response('car83'), twin = response('car72'), single = response('car78');
  expect(small.early).toBeGreaterThan(twin.early * 2);
  expect(single.carry).toBeGreaterThan(twin.carry);
  expect(twin.carry).toBeGreaterThan(small.carry * 3);
});

it('the short pressure dumps decay more rapidly in the rendered waveform', () => {
  const tail = (id: string) => {
    const a = new CarSynth(SR, VOICES[id]), b = new CarSynth(SR, VOICES[id]);
    const l = new Float32Array(128), r = l.slice(), ref = l.slice();
    a.event({ type: 'blowoff', amount: 1 });
    let head = 0, end = 0;
    for (let j = 0; j < 100; j++) {
      a.render(l, r);
      b.render(ref, r);
      for (let i = 0; i < l.length; i++) {
        const d = (l[i] - ref[i]) ** 2;
        if (j < 25) head += d;
        if (j >= 75) end += d;
      }
    }
    return db(end / head);
  };
  expect(Math.max(tail('car74'), tail('car83'))).toBeLessThan(tail('car72') - 15);
});

it('the Pique valve layer follows one crank cycle continuously through the interpolation points up to its rev limiter', () => {
  const v = streetVoices.car82, train = new ValveTrain(v.street, v.top);
  for (const rate of [44100, 48000]) {
    const midpoint = (v.top + v.street.idle) / 2;
    const at = (rpm: number, phase: number) => {
      train.update(rpm, 1, 1, 0, 128 / rate);
      return train.sample(phase);
    };
    expect(at(midpoint - 0.001, 0.435)).toBeCloseTo(at(midpoint + 0.001, 0.435), 5);
    expect(at(v.top, 0.99999999)).toBeCloseTo(at(v.top, 0), 5);
    const wave = Float32Array.from({ length: 16384 }, (_, i) => at(v.top, (v.top / 120 * i / rate) % 1));
    expect(highBand(wave, 12000, 21000, rate) / highBand(wave, 100, 8000, rate)).toBeLessThan(0.0001);
  }
});

it('returning to the Tsuru restores its original inlet and clears any pending vent', () => {
  const a = new CarSynth(SR), b = new CarSynth(SR);
  a.voice(VOICES.car72);
  a.event({ type: 'blowoff', amount: 0.94 });
  const render = (s: CarSynth) => {
    s.voice(VOICES.car86);
    s.set({ ...gas, rpm: 6500 });
    const l = new Float32Array(8192), r = l.slice();
    for (let i = 0; i < l.length; i += 128) s.render(l.subarray(i, i + 128), r.subarray(i, i + 128));
    return Buffer.from(l.buffer);
  };
  expect(render(a).equals(render(b))).toBe(true);
});
