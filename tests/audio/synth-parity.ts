/**
 * Compare actual float bits on the same JS runtime, including car changes, limiter
 * release, changing grip, blow-off events and different audio block sizes.
 * git show b447430:src/audio/synth.ts > /tmp/old-synth.mts
 * node --import tsx tests/audio/synth-parity.ts /tmp/old-synth.mts
 * Add --preserved for the 15 rally cars and three unchanged street builds.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as current from '../../src/audio/synth.ts';

type Audio = typeof current;
assert.ok(process.argv[2], 'Supply the previous synth module as the first argument');
const baseline: Audio = await import(pathToFileURL(resolve(process.argv[2])).href);
const stereo = (length: number) => [new Float32Array(length), new Float32Array(length)] as const;
const preserved = process.argv.includes('--preserved');
const ids = Object.keys(current.VOICES).filter(id => !preserved || !/^car(7\d|8[0-4])$/.test(id));
if (preserved) assert.equal(ids.length, 18);
let samples = 0;
for (const rate of [44100, 48000, 96000]) {
  const block = 128, sources = [baseline, current].map(m => ({
    voices: m.VOICES, synth: new m.CarSynth(rate), mix: new m.Master(rate), car: [...stereo(block)], output: [...stereo(block)],
  }));
  const transient = [...stereo(block)];
  for (const voice of ids) {
    for (const source of sources) source.synth.voice(source.voices[voice]);
    for (let b = 0; b < 192; b++) {
      const n = [128, 128, 64, 97][b % 4];
      const input = {
        rpm: 900 + (b * 109 % 6900), load: (b % 25) / 22, shaft: 3 * b - 140, torque: 0.9,
        speed: 0.28 * b, slipL: b % 10, slipR: (b + 3) % 12, turbo: b / 192, inside: b > 80 ? 1 : 0,
        tar: b < 40 ? 0 : b < 120 ? 1 : 0.2, snow: b < 120 ? 0 : 0.5, ice: b < 120 ? 0 : 0.3,
        gale: 0.6, loose: 0.7, passL: b % 8 / 8, passR: b % 7 / 7, cut: b % 9 === 2 ? 0.6 : 0,
        contact: b % 11 === 8 ? 0 : 1, volume: b < 170 ? 2 : 0,
      };
      for (let i = 0; i < block; i++) {
        transient[0][i] = (b * block + i) % 441 < 5 ? 2.8 : 0;
        transient[1][i] = (b * block + i) % 257 === 42 ? -1.7 : 0;
      }
      for (const { synth, mix, car, output } of sources) {
        synth.set(input);
        if (b === 9 || b === 116) synth.event({ type: 'blowoff', amount: b === 9 ? 0.28 : 0.9 });
        synth.render(car[0], car[1], n);
        mix.mix(car, transient, output[0], output[1]);
      }
      for (const key of ['car', 'output'] as const) for (const side of [0, 1]) {
        const a = sources[0][key][side], b1 = sources[1][key][side];
        assert.ok(Buffer.from(a.buffer).equals(Buffer.from(b1.buffer)), `${voice}, ${rate} Hz, block ${b}, ${key} channel ${side}`);
        samples += key === 'car' ? n : block;
      }
    }
  }
}
console.log(samples, 'identical channel samples across', ids.length, 'cars');
if (preserved) process.exit(0);

function bench(m: Audio, voice: string, tar: number, muted: boolean) {
  const synth = new m.CarSynth(48000, m.VOICES[voice]), master = new m.Master(48000), car = [...stereo(128)], side = [...stereo(128)];
  synth.set({ rpm: 6000, load: 1, throttle: 1, speed: 30, slipL: 4, slipR: 4, loose: 1 - tar, tar, shaft: 100, torque: 1, turbo: 1, boost: 1, volume: muted ? 0 : 0.8 });
  return () => {
    const start = process.threadCpuUsage();
    for (let i = 0; i < 750; i++) {
      synth.render(car[0], car[1]);
      master.mix(car, side, car[0], car[1]);
    }
    const cpu = process.threadCpuUsage(start);
    return (cpu.user + cpu.system) / 2000; // milliseconds per second of audio
  };
}
for (const [voice, tar, muted] of [['car17', 0, false], ['car17', 1, false], ['car3', 1, false], ['car57', 0, false], ['car17', 0, true]] as const) {
  const pair = [baseline, current].map(m => bench(m, voice, tar, muted)), results: number[][] = [[], []];
  for (let round = -2; round < 8; round++) for (const index of round % 2 ? [1, 0] : [0, 1]) {
    const elapsed = pair[index]();
    if (round >= 0) results[index].push(elapsed);
  }
  const [before, after] = results.map(times => {
    times.sort((a, b) => a - b);
    return (times[3] + times[4]) / 2;
  });
  console.log(voice, muted ? 'muted' : tar ? 'tarmac' : 'gravel', { before, after, savingsPercent: 100 * (1 - after / before) });
}
