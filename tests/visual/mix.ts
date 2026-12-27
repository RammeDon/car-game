/**
 * Renders the game's full sound mix (engine, gravel, recorded bangs and collisions) to WAV files, with the real mixer in a real browser.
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
const out = process.argv[2] ?? '.shots', names = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(SCENES); mkdirSync(out, { recursive: true });
const data: { name: string; inside: boolean; frames: Scene['frames']; car?: string }[] = [];
for (const name of names) {
  const [inside, generate] = SCENES[name], { frames, car } = await generate();
  data.push({ name, inside, frames, car });
}
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 64, height: 36 } }); await p.addInitScript('window.__name = f => f'); const errors: string[] = []; p.on('pageerror', (e: Error) => errors.push(e.message));
await p.goto((process.env.URL ?? 'http://localhost:4173/') + '?test&webgl&w=64&h=36&notaa&blur=0&quality=0.2&ground=256&shadow=512'); await p.waitForFunction('window.game && window.game.debug.Mixer', null, { timeout: 60_000 }); let bad = 0;
for (const d of data) {
  const r = await p.evaluate(async (d: { frames: any[]; inside: boolean; car?: string }) => {
    const { Mixer, fetchClips } = (window as any).game.debug, SR = 48000, c = new OfflineAudioContext(2, Math.ceil(d.frames.length / 60 * SR), SR), m = new Mixer(c); await m.load(await fetchClips());
    // The browser only hands over messages between steps, so stop the clock 60 times a second
    d.frames.forEach((f, i) => { void c.suspend(Math.round(i / 60 * SR / 128) * 128 / SR).then(async () => { m.place(f.state.echo ?? 1, 0); m.frame(f.state, f.synth, f.clips, d.inside, d.car); await new Promise(q => setTimeout(q, 0)); await c.resume(); }); });
    const x = await c.startRendering(), L = x.getChannelData(0), R = x.getChannelData(1), w = new Int16Array(L.length * 2); let pk = 0, flat = 0; for (let i = 0; i < L.length; i++) { pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); if (i && L[i] === L[i - 1] && Math.abs(L[i]) > 0.9) flat++; w[i * 2] = L[i] * 32767; w[i * 2 + 1] = R[i] * 32767; }
    const u = new Uint8Array(w.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { pk, flat, pcm: btoa(s) };
  }, { frames: d.frames, inside: d.inside, car: d.car });
  const pcm = Buffer.from(r.pcm, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); writeFileSync(`${out}/${d.name}.wav`, Buffer.concat([h, pcm]));
  const ok = r.pk < 0.995 && r.flat < 20 && r.pk > 0.05; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${d.name.padEnd(16)} ${(d.frames.length / 60).toFixed(1)} s, peak ${r.pk.toFixed(2)}, clipped samples ${r.flat}`);
}
await b.close(); if (errors.length) console.log(errors.slice(0, 4).join('\n')); process.exit(bad || errors.length ? 1 : 0);
