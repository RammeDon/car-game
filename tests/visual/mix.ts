/**
 * Renders the game's full sound mix (engine, gravel, recorded bangs and collisions) to WAV files, with the real mixer in a real browser.
 * MIX_LIVE=1 profiles real time and writes JSON instead of WAV.
 * Fails on hard clipping. tsx tests/visual/mix.ts outdir [scene...]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { crash, hits, jump, lift, revs, type Scene, stage, streetPull, thicket } from '../audio/scenes.ts';
const { chromium } = createRequire(import.meta.url)('playwright');
const SCENES: Record<string, [boolean, () => Promise<Scene>]> = {
  tsuru: [false, () => streetPull('car86')], tsuru_cockpit: [true, () => streetPull('car86', true)],
  arashi: [false, () => streetPull('car87')], arashi_cockpit: [true, () => streetPull('car87', true)],
  hayate: [false, () => streetPull('car88')], hayate_cockpit: [true, () => streetPull('car88', true)],
  tyres: [false, () => streetPull('car77', false, true)],
  bangs: [false, () => lift(11)], bangs_cockpit: [true, () => lift(11, 3.2, true)], stage: [false, () => stage(45, 24)], stage_cockpit: [true, () => stage(45, 24, true)],
  revs: [false, () => revs()], revs_cockpit: [true, () => revs(true)],
  fast: [false, () => stage(3320, 13)], fast_cockpit: [true, () => stage(3320, 13, true)],
  tree_25: [false, () => crash(25)], tree_60: [false, () => crash(60)], tree_60_cockpit: [true, () => crash(60, 'tree', 0.4, true)], rock_60: [false, () => crash(60, 'rock')], glance_70: [false, () => crash(70, 'tree', 1.0)], thicket: [false, () => thicket()], jump: [false, () => jump()], jump_cockpit: [true, () => jump(90, true)],
  hits: [false, () => hits()], hits_cockpit: [true, () => hits(false, true)], same: [false, () => hits(true)],
};
const rate = Number(process.env.MIX_RATE ?? 48000);
if (rate !== 48000 && rate !== 44100) throw Error('MIX_RATE must be 48000 or 44100');
// The full street set takes several minutes. Only expand it when requested.
const street = Array.from({ length: 15 }, (_, i) => 'car' + (i + 70));
for (const id of street) {
  SCENES[id] = [false, () => streetPull(id)];
  SCENES[id + '_cockpit'] = [true, () => streetPull(id, true)];
}
const live = process.env.MIX_LIVE === '1', out = process.argv[2] ?? '.shots';
const names = process.argv.length > 3 ? process.argv.slice(3).flatMap(n => n === 'street' ? street.flatMap(id => [id, id + '_cockpit']) : [n]) : Object.keys(SCENES).filter(n => !n.startsWith('car')); mkdirSync(out, { recursive: true });
const data: { name: string; inside: boolean; frames: Scene['frames']; car?: string }[] = [];
for (const name of names) {
  const [inside, generate] = SCENES[name], { frames, car } = await generate();
  data.push({ name, inside, frames, car });
}
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 64, height: 36 } }); await p.addInitScript('window.__name = f => f'); const errors: string[] = []; p.on('pageerror', (e: Error) => errors.push(e.message));
await p.goto((process.env.URL ?? 'http://localhost:4173/') + '?test&webgl&w=64&h=36&notaa&blur=0&quality=0.2&ground=256&shadow=512');
// The game exposes its debug API before the shaders and first stage are ready.
// Test mode already disables the render loop. Give startup its animation frames
// and keep it outside the measured driving interval.
await p.waitForFunction('window.ready || window.failed', null, { timeout: 180_000 });
const failed = await p.evaluate(() => (window as any).failed);
if (failed) { await b.close(); throw Error(failed); }
if (live) {
  // Unlike OfflineAudioContext, the device clock keeps advancing through
  // main-thread stalls. Run the same 60 Hz traces through one live mixer.
  const metrics = await p.evaluate(async ({ rate, data }: { rate: number; data: { name: string; frames: Scene['frames']; inside: boolean; car?: string }[] }) => {
    const { Mixer, fetchClips } = (window as any).game.debug;
    const clips = await fetchClips();
    const c = new AudioContext({ sampleRate: rate, latencyHint: 'interactive' });
    const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    try {
      await c.suspend();
      const m = new Mixer(c);
      await m.load(clips);
      if (!m.node || !m.last) throw Error('Expected both worklets');
      // Observe the signal before muting the speakers on a developer machine.
      const meter = c.createAnalyser(), mute = c.createGain();
      mute.gain.value = 0;
      m.last.disconnect();
      m.last.connect(meter).connect(mute).connect(c.destination);
      const samples = new Float32Array(meter.fftSize);
      const rms = () => {
        meter.getFloatTimeDomainData(samples);
        return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
      };
      const stats = () => (c as any).playbackStats?.toJSON();
      await c.resume();
      await pause(500);
      const reports = [];
      for (const { name, car, inside, frames } of data) {
        const before = stats(), start = performance.now();
        let peak = 0, gaps = 0;
        for (const [i, f] of frames.entries()) {
          const wait = start + i * 1000 / 60 - performance.now();
          if (wait > 0) await pause(wait);
          m.place(f.state.echo ?? 1, 0);
          m.frame(f.state, f.synth, f.clips, inside, car);
          const volume = rms();
          if (i > 15 && i < frames.length - 20 && Number(f.state.volume) > 0.1 && volume < 0.00001) gaps++;
          peak = Math.max(peak, volume);
        }
        const after = stats();
        if (!m.node || !m.last || !(peak > 0.003)) throw Error('Live audio stopped on ' + name);
        reports.push({
          name, peakRms: peak, silentFrames: gaps,
          underruns: after && before ? after.underrunEvents - before.underrunEvents : null,
          missedSeconds: after && before ? after.underrunDuration - before.underrunDuration : null,
        });
      }
      m.hush();
      await pause(800);
      return { rate: c.sampleRate, reports, mutedRms: rms() };
    } finally { await c.close(); }
  }, { rate, data });
  const result = JSON.stringify(metrics, null, 2);
  writeFileSync(out + '/playback-' + rate + '.json', result);
  console.log(result);
  await b.close();
  if (errors.length) throw Error(errors.join('\n'));
  if (metrics.mutedRms > 0.001 || metrics.reports.some((r: { silentFrames: number }) => r.silentFrames)) throw Error('Live output failed the continuity or mute check');
  process.exit(0);
}
let bad = 0;
for (const d of data) {
  const r = await p.evaluate(async (d: { rate: number; frames: any[]; inside: boolean; car?: string }) => {
    const { Mixer, fetchClips } = (window as any).game.debug, SR = d.rate, c = new OfflineAudioContext(2, Math.ceil(d.frames.length / 60 * SR), SR), m = new Mixer(c); const shared = (window as any).game.debug;
    shared.testClips ??= fetchClips();
    await m.load(await shared.testClips);
    if (!m.node || !m.last) throw Error('Expected the engine and master worklets to be active');
    // The browser only hands over messages between steps, so stop the clock 60 times a second
    d.frames.forEach((f, i) => { void c.suspend(Math.round(i / 60 * SR / 128) * 128 / SR).then(async () => { m.place(f.state.echo ?? 1, 0); m.frame(f.state, f.synth, f.clips, d.inside, d.car); await new Promise(q => setTimeout(q, 0)); await c.resume(); }); });
    const x = await c.startRendering();
    if (!m.node || !m.last) throw Error('A worklet failed during the pull');
    const L = x.getChannelData(0), R = x.getChannelData(1), w = new Int16Array(L.length * 2); let pk = 0, flat = 0; for (let i = 0; i < L.length; i++) { pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); if (i && L[i] === L[i - 1] && Math.abs(L[i]) > 0.9) flat++; w[i * 2] = L[i] * 32767; w[i * 2 + 1] = R[i] * 32767; }
    const u = new Uint8Array(w.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { pk, flat, pcm: btoa(s) };
  }, { rate, frames: d.frames, inside: d.inside, car: d.car });
  const pcm = Buffer.from(r.pcm, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); writeFileSync(`${out}/${d.name}.wav`, Buffer.concat([h, pcm]));
  const ok = r.pk < 0.995 && r.flat < 20 && r.pk > 0.05; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${d.name.padEnd(16)} ${(d.frames.length / 60).toFixed(1)} s, peak ${r.pk.toFixed(2)}, clipped samples ${r.flat}`);
}
await b.close(); if (errors.length) console.log(errors.slice(0, 4).join('\n')); process.exit(bad || errors.length ? 1 : 0);
