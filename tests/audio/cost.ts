/**
 * How much of one processor core the computed car sound takes, per car and kind of road, and while nothing is to be heard.
 * npx tsx tests/audio/cost.ts [--street]
 */
import { ValveTrain } from '../../src/audio/valvetrain.ts';
import { streetVoices } from '../../src/audio/street.ts';
import { CarSynth, Master, VOICES } from '../../src/audio/synth.ts';

const SR = 48000, N = 128, SEC = 6, scenes = { gravel: { rpm: 6000, load: 1, throttle: 1, speed: 30, slipL: 4, slipR: 4, loose: 1, shaft: 100, torque: 1, turbo: 1, boost: 1 }, tarmac: { rpm: 6000, load: 1, throttle: 1, speed: 30, slipL: 4, slipR: 4, loose: 0, tar: 1, shaft: 100, torque: 1, turbo: 1, boost: 1 }, silent: { rpm: 1100, volume: 0 } };
const run = (car: string, s: object): number => { const c = new CarSynth(SR, VOICES[car]), m = new Master(SR), l = new Float32Array(N), r = new Float32Array(N), a = new Float32Array(N), b = new Float32Array(N); c.set(s); const go = (sec: number) => { for (let i = 0; i < sec * SR / N; i++) { c.render(l, r); m.mix([l, r], [a, b], l, r); } }; go(3); const t = performance.now(); go(SEC); return (performance.now() - t) / SEC / 10; };
if (process.argv.includes('--street')) {
  // Time the worklet side of a selection and the 128-frame blocks separately.
  // Leave the main-thread table builder out of the audio deadline.
  const c = new CarSynth(SR), m = new Master(SR);
  const car = [new Float32Array(N), new Float32Array(N)], side = car.map(x => x.slice());
  const blocks: number[] = [], changes: number[] = [];
  // Thread CPU timers on some hosts update more slowly than a block.
  const clock = () => performance.now();
  for (const v of Object.values(streetVoices)) {
    const waves = ValveTrain.build(v.street);
    const start = clock();
    c.voice(v, waves);
    changes.push(clock() - start);
    c.set(scenes.tarmac);
    for (let b = 0; b < SEC * SR / N; b++) {
      if (b % 6 === 0) c.set({ rpm: v.street.idle + (v.top - v.street.idle) * b * N / (SEC * SR), inside: b > SR * 3 / N ? 1 : 0 });
      const now = clock();
      c.render(car[0], car[1]);
      m.mix(car, side, car[0], car[1]);
      blocks.push(clock() - now);
    }
  }
  blocks.sort((a, b) => a - b);
  console.log('Elapsed ms (including scheduling)', {
    deadline: N / SR * 1000, blocks: blocks.length,
    p50: blocks[Math.floor(blocks.length * 0.5)], p99: blocks[Math.floor(blocks.length * 0.99)],
    maxSelect: Math.max(...changes), overBudget: blocks.filter(t => t > N / SR * 1000).length,
  });
} else for (const [n, s] of Object.entries(scenes)) console.log(n.padEnd(8), ['car17', 'car12', 'car63', 'car10', 'car3'].map(c => `${c} ${run(c, s).toFixed(1)} %`).join('  '));
