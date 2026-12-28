import type { Sim } from '../physics/sim.ts';
import { type Bank, Crowd, Picker, type Voice } from './bank.ts';
import { RivalSound } from './rivals.ts';
import { CrowdSound } from './crowd.ts';
import { type ClipEvent, SoundFeed } from './feed.ts';
import { driveFiles, DriveSound, fallbackMotors, type DriveFrame } from './drive.ts';
import { streetProfile } from './street.ts';
import { ValveTrain } from './valvetrain.ts';
import type { SoundEvent } from './synth.ts';
import url from './engine.worklet.ts?worker&url';

const DIR = `${import.meta.env.BASE_URL}assets/sound/`;
/** Straight up to 0.72, which the engine never exceeds, then rounded: a shot may be loud, but it never cuts off hard. */
const knee = (): Float32Array<ArrayBuffer> => { const n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 3, a = Math.abs(x), k = 0.72; c[i] = Math.sign(x) * (a < k ? a : k + (0.985 - k) * Math.tanh((a - k) / (0.985 - k))); } return c; };
/** How the forest answers a crash: a few scattered reflections from the trunks, then a short, darkening tail. Left and right differ. */
function forest(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * 1.1), b = ctx.createBuffer(2, n, sr); let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let y = 0, z = 0; for (let i = 0; i < n; i++) { const t = i / sr, a = 0.10 + 0.55 * Math.exp(-t / 0.16); y += a * ((rnd() * 2 - 1) * 10 ** (-3 * t / 0.95) * Math.min(1, Math.max(0, (t - 0.016) / 0.05)) - y); z += 0.025 * (y - z); d[i] = (y - z) * 0.5; } // no bass comes back from trees
    for (let k = 0; k < 18; k++) { const at = Math.floor((0.014 + 0.17 * rnd()) * sr), g = (rnd() * 2 - 1) * 1.4 * Math.exp(-at / sr / 0.09), w = 3 + Math.floor(rnd() * 14); for (let i = 0; i < w; i++) d[at + i] += g / w * 3; }
  }
  return b;
}

/** How a rock face answers: a few clear slaps, each one duller and later than the last, then a long hollow tail out of the valley. */
function cliff(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * 1.9), b = ctx.createBuffer(2, n, sr); let seed = 23; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let y = 0, z = 0; for (let i = 0; i < n; i++) { const t = i / sr, a = 0.06 + 0.4 * Math.exp(-t / 0.3); y += a * ((rnd() * 2 - 1) * 10 ** (-3 * t / 1.7) * Math.min(1, Math.max(0, (t - 0.05) / 0.12)) - y); z += 0.02 * (y - z); d[i] = (y - z) * 0.42; }
    for (const [ms, g, w] of [[21, 0.95, 6], [47, 0.7, 11], [96, 0.6, 18], [171, 0.42, 30], [290, 0.27, 48], [455, 0.15, 70]]) { const at = Math.floor((ms + (c ? 5.5 : 0) + rnd() * 3) / 1000 * sr); for (let k = 0; k < 7; k++) { const o = at + Math.floor(rnd() * w * 6), h = g * (rnd() < 0.3 ? -1 : 1) * (0.4 + 0.6 * rnd()); for (let i = 0; i < w && o + i < n; i++) d[o + i] += h * Math.sin(Math.PI * (i + 0.5) / w) * 2 / w; } }
  }
  return b;
}

/**
 * The engine worklet and recorded layers share a bus for ducking. Impacts and shifts have their own buses. `Mixer` works on any audio
 * context, so the tests can render the same mix to a file.
 */
export class Mixer {
  private drive: DriveSound;
  private motorBytes = new Map<string, ArrayBuffer>();
  private retryMotor = new Map<string, number>();
  readonly out: GainNode; private engine: GainNode; /** The gearbox sits in the car: clear for the driver, faint from outside. */ private box: GainNode; private bangs: GainNode; private hits: GainNode; private filters: BiquadFilterNode[] = []; private clips = new Map<string, AudioBuffer>(); private picker: Picker | null = null; private node: AudioWorkletNode | null = null; private wasInside = -1; private crowd = new Crowd(24); private wood: GainNode; /** Where the music joins in: behind the curve that rounds off shots and crashes, so neither roughens the other. */ readonly side: GainNode; private sum: GainNode; private wool: BiquadFilterNode; private pace = 1; private last: AudioWorkletNode | null = null; private yields = 0;
  constructor(readonly ctx: BaseAudioContext) {
    const g = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; }, f = (type: BiquadFilterType, freq: number, gain = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.gain.value = gain; n.Q.value = 0.6; this.filters.push(n); return n; };
    // The curve covers -3 to 3, so the signal is scaled to fit it
    this.out = g(1 / 3); const shape = ctx.createWaveShaper(); shape.curve = knee(); this.wool = ctx.createBiquadFilter(); this.wool.type = 'lowpass'; this.wool.frequency.value = 20000; this.wool.Q.value = 0.5; this.sum = g(1); this.side = g(1); this.out.connect(shape).connect(this.wool).connect(this.sum); this.side.connect(this.sum); this.sum.connect(ctx.destination);
    this.engine = g(1); this.engine.connect(this.out); this.box = g(0); this.box.connect(this.out); this.bangs = g(0); this.hits = g(0);
    this.drive = new DriveSound(ctx, this.clips, this.engine, file => {
      if (ctx.currentTime >= (this.retryMotor.get(file) ?? 0)) void this.loadMotor(file);
    });
    this.bangs.connect(f('lowpass', 20000)).connect(f('lowshelf', 170)).connect(this.out); const wall = this.wall = f('lowpass', 20000); this.hits.connect(wall).connect(f('lowshelf', 150)).connect(this.out);
    const echo = ctx.createConvolver(); echo.buffer = forest(ctx); this.wood = g(0); this.hits.connect(echo).connect(this.wood).connect(wall);
  }
  /** One request per audible fallback. Populate the cache only. The next
   * frame decides whether this car is still selected and audible. */
  private async loadMotor(file: string): Promise<void> {
    this.retryMotor.set(file, Infinity);
    try {
      // Discard any supplied bytes after one try, even if they are corrupt.
      const supplied = this.motorBytes.get(file);
      this.motorBytes.delete(file);
      const bytes = supplied?.slice(0) ?? await (await get(file)).arrayBuffer();
      this.clips.set(file, await this.ctx.decodeAudioData(bytes));
      this.retryMotor.delete(file);
    } catch (error) {
      // Avoid issuing a request on every frame during a network failure.
      this.retryMotor.set(file, this.ctx.currentTime + 5);
      console.warn('Cannot load engine sound', file, error);
    }
  }
  async load(files: Clips | null): Promise<void> {
    const c = this.ctx;
    // Keep the plain output and recorded layers if worklets are blocked or unavailable.
    try {
      await c.audioWorklet.addModule(url);
      const engine = new AudioWorkletNode(c, 'car-synth', { numberOfInputs: 0, outputChannelCount: [2] });
      engine.onprocessorerror = () => {
        // A processor that throws outputs silence for the rest of its life.
        engine.disconnect();
        this.node = null;
      };
      engine.connect(this.engine);
      this.node = engine;
      const last = new AudioWorkletNode(c, 'master', { numberOfInputs: 2, outputChannelCount: [2] });
      last.onprocessorerror = () => {
        last.disconnect();
        this.last = null;
        this.sum.connect(c.destination);
      };
      this.wool.connect(last, 0, 0); this.side.connect(last, 0, 1); last.connect(c.destination);
      this.sum.disconnect(c.destination);
      this.last = last;
    } catch (error) {
      console.warn(this.node ? 'Audio master unavailable, using plain mix' : 'Audio worklets unavailable, using recorded sounds', error);
    }
    if (!files) return;
    this.picker = new Picker(files.bank);
    await Promise.all([...files.data].map(async ([k, v]) => {
      if (fallbackMotors.has(k)) { this.motorBytes.set(k, v); return; }
      try { this.clips.set(k, await c.decodeAudioData(v.slice(0))); }
      catch (error) { console.warn('Cannot decode sound', k, error); }
    }));
  }
  /** Inside the car everything from outside is duller and has more weight. */
  private seat(inside: boolean): void {
    if (this.wasInside === +inside) return; this.wasInside = +inside; const [a, b, c, d] = this.filters, t = this.ctx.currentTime, set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.03);
    set(a.frequency, inside ? 1900 : 20000); set(b.gain, inside ? 6 : 0); set(c.frequency, inside ? 4800 : 20000); set(d.gain, inside ? 2.5 : 0); this.throwBack();
  }
  private wall: BiquadFilterNode; private face: GainNode | null = null; private echo = 1; private rock = 0;
  /** What the surroundings throw back: `echo` how much, 1 = forest, `rock` 0-1 how much of it comes from rock and houses instead of trees. */
  place(echo: number, rock: number): void {
    if (Math.abs(echo - this.echo) < 0.03 && Math.abs(rock - this.rock) < 0.03) return; this.echo = echo; this.rock = rock; if (rock > 0.02 && !this.face) { const e = this.ctx.createConvolver(); e.buffer = cliff(this.ctx); this.face = this.ctx.createGain(); this.face.gain.value = 0; this.hits.connect(e); this.bangs.connect(e); e.connect(this.face).connect(this.wall); } this.throwBack();
  }
  private throwBack(): void { const t = this.ctx.currentTime, k = this.wasInside > 0 ? 0.3 : 0.8; this.wood.gain.setTargetAtTime(k * this.echo * (1 - 0.7 * this.rock), t, 0.12); this.face?.gain.setTargetAtTime(k * 0.85 * this.rock, t, 0.12); }
  /** Slow motion: 1 is real time. Everything but the music sounds as if from under water. */
  slow(pace: number): void { if (pace === this.pace) return; this.pace = pace; const t = this.ctx.currentTime, k = 1 - pace; this.wool.frequency.setTargetAtTime(20000 * (420 / 20000) ** Math.min(1, k * 1.25), t, 0.06); }
  private play(v: Voice, bus: AudioNode, at: number): void {
    const b = this.clips.get(v.file); if (!b) return; const from = at + v.delay, long = b.duration / (v.rate * this.pace ** 0.6), now = this.ctx.currentTime, s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    if (bus === this.hits && !this.crowd.add(now, from, long, v.gain, () => { const t = this.ctx.currentTime; g.gain.setTargetAtTime(0, t, 0.012); s.stop(Math.max(t, from) + 0.08); })) return;
    s.buffer = b; const rate = v.rate * this.pace ** 0.6; s.playbackRate.value = rate; g.gain.value = v.gain; p.pan.value = v.pan; if (v.to !== undefined) { p.pan.setValueAtTime(v.pan, from); p.pan.linearRampToValueAtTime(v.to, from + long * 0.8); }
    let n: AudioNode = s; if (v.tone && v.tone < 18000) { const l = this.ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = v.tone; l.Q.value = 0.3; n = s.connect(l); } n.connect(g).connect(p).connect(bus); s.start(from);
  }
  /** Silent at once, until the next picture. */ hush(): void { this.drive.hush(); this.node?.port.postMessage({ s: { volume: 0 }, e: [] }); const t = this.ctx.currentTime; for (const p of [this.bangs.gain, this.hits.gain, this.box.gain]) this.go(p, 0, t); }
  private car = 'car17'; /** What a level was last told to go to. An order that changes nothing still costs the sound thread a look at every sample. */ private told = new Map<AudioParam, number>();
  private go(p: AudioParam, v: number, t: number): void { if (this.told.get(p) === v) return; this.told.set(p, v); p.setTargetAtTime(v, t, 0.01); }
  frame(state: DriveFrame, synth: SoundEvent[], clips: ClipEvent[], inside: boolean, car = 'car17'): void {
    this.drive.frame(state, synth, car, inside, this.pace ** 0.6, this.node !== null);
    if (this.node && car !== this.car) {
      this.car = car;
      const profile = streetProfile(car);
      const waves = profile && ValveTrain.build(profile);
      this.node.port.postMessage({ s: state, e: synth, car, waves }, waves ? [waves.buffer] : []);
    } else {
      this.node?.port.postMessage({ s: state, e: synth });
    }
    const y = Math.round(Math.min(1, Math.abs(Number(state.speed) || 0) / 10) * 10) / 10; if (y !== this.yields) this.last?.port.postMessage(this.yields = y); this.seat(inside); const t = this.ctx.currentTime, vol = state.volume; this.go(this.bangs.gain, vol * (inside ? 1.0 : 1.12), t); this.go(this.hits.gain, vol * 1.15, t); this.go(this.box.gain, vol * (inside ? 0.62 : 0.30), t); if (!this.picker || vol <= 0) return;
    for (const e of clips) {
      const at = t + 0.004 + e.at, bang = e.type === 'bang'; if (e.type === 'shift') { for (const v of this.picker.shift(e.up, e.gap, car).voices) this.play(v, this.box, at); continue; } const r = bang ? this.picker.bang(e.amount) : this.picker.hit(e.kind, e.speed, e.side, e); for (const v of r.voices) this.play(v, bang ? this.bangs : this.hits, at);
      // The engine steps back for a moment, as an ear or a microphone does after a shot
      // Off the throttle, where most shots come in a row, only a little: or they would swallow the engine altogether
      const duck = r.duck * (bang && Number(state.throttle) < 0.2 ? 0.45 : 1); if (duck > 0) { const g = this.engine.gain; g.setTargetAtTime(1 - duck, at, 0.002); g.setTargetAtTime(1, at + 0.035, 0.05); }
    }
  }
}

async function get(file: string): Promise<Response> {
  const r = await fetch(DIR + file, { priority: 'low' } as RequestInit); // the car park is waited for, these are not
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r;
}

/** Fetches the recorded clips. */
export interface Clips { bank: Bank; data: Map<string, ArrayBuffer> }
export async function fetchClips(): Promise<Clips> {
  const bank = await (await get('bank.json')).json() as Bank, data = new Map<string, ArrayBuffer>();
  await Promise.all([...driveFiles, ...Object.values(bank).flat()].map(async f => {
    if (fallbackMotors.has(f)) return;
    try { data.set(f, await (await get(f)).arrayBuffer()); }
    catch (error) { console.warn('Cannot load sound', f, error); }
  }));
  return { bank, data };
}

/** The game's sound. Starts on the first click, as browsers require. */
export class Sound {
  // Fetch the tiny menu sprite first. The title screen can respond while the stage bank decodes.
  private menuFile = get('drive/menu.flac').then(r => r.arrayBuffer()).catch(() => null);
  private menu: Promise<AudioBuffer | null> | null = null;
  private menuBus: GainNode | null = null;
  private tick = 0;
  private lastMove = -1;
  private level = 0.8;
  get volume(): number { return this.level; }
  set volume(v: number) {
    this.level = v;
    if (this.ctx && this.menuBus) this.menuBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.008);
  }
  ctx: AudioContext | null = null; mixer: Mixer | null = null; /** Where the music joins in. */ out: AudioNode | null = null; /** The spectators. */ people: CrowdSound | null = null; /** The engines of the others in a race. */ rivals: RivalSound | null = null; /** Slow motion: 1 is real time. */ pace = 1; readonly feed = new SoundFeed(); private files: Promise<Clips | null> | null = fetchClips().catch((e: unknown) => { console.error('No recorded sounds', e); return null; }); private mute = 0; private hidden = false;
  async start(): Promise<void> {
    if (this.ctx) { if (!this.hidden && this.ctx.state === 'suspended') await this.ctx.resume().catch(() => undefined); return; }
    let c: AudioContext;
    try {
      c = new AudioContext({ latencyHint: 'interactive' }); if (c.sampleRate > 48000) { void c.close().catch(() => undefined); c = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }); } /* a sound card at 96 or 192 kHz would have the engine worked out two or four times as finely as anybody hears */
    } catch { return; } // Audio disabled. The next user gesture can try again.
    const m = new Mixer(c); this.ctx = c;
    this.menuBus = c.createGain();
    this.menuBus.gain.value = this.volume;
    this.menuBus.connect(m.out);
    this.menu = this.menuFile.then(b => b && c.decodeAudioData(b)).catch(() => null);
    this.out = m.side;
    this.people = new CrowdSound(c, m.out); this.rivals = new RivalSound(c, m.out);
    try { await m.load(await this.files); this.mixer = m; }
    finally { this.files = null; }
  }
  /** The tab goes out of sight: no pictures are drawn there and nothing would tell the engine to be quiet. Everything fades and rests until the player is back. */
  hide(hidden: boolean): void { this.hidden = hidden; const c = this.ctx; if (!c) return; if (!hidden) { void c.resume().catch(() => undefined); return; } this.mixer?.hush(); this.people?.level(0, false); setTimeout(() => { if (this.hidden) void c.suspend().catch(() => undefined); }, 400); }
  step(sim: Sim): void { this.feed.step(sim); }
  /** `level`: 0 silent, 1 as set by the player. */
  frame(sim: Sim, inside: boolean, level = 1): void { const e = this.feed.take(); if (level * this.volume > 0) this.mute = 0; else if (++this.mute > 90) return; /* a pause: everything has been told to be silent and is */ const s = this.feed.state(sim, inside), p = this.pace; if (p < 1) { s.rpm = s.rpm! * p ** 0.6; s.speed = s.speed! * p ** 0.6; } this.mixer?.slow(p); this.mixer?.place(this.feed.echo, this.feed.rock); this.people?.level(level * this.volume, inside); this.mixer?.frame({ ...s, volume: level * this.volume }, e.synth, e.clips, inside, sim.car.spec.id); }
  /** Five quarter-second slots: three short focus ticks, a latch and its release. */
  click(kind: 'move' | 'ok' | 'back'): void {
    const c = this.ctx, bus = this.menuBus;
    if (!c || !bus || this.hidden || this.volume <= 0) return;
    const at = c.currentTime;
    if (kind === 'move') {
      if (at - this.lastMove < 0.035) return;
      this.lastMove = at;
    }
    void this.menu?.then(buffer => {
      if (!buffer || this.hidden || !this.volume || c.currentTime - at > 0.15) return;
      const source = c.createBufferSource(), gain = c.createGain();
      source.buffer = buffer;
      const slot = kind === 'move' ? this.tick++ % 3 : kind === 'ok' ? 3 : 4;
      gain.gain.value = kind === 'move' ? 0.36 : 0.64;
      source.connect(gain).connect(bus);
      source.start(c.currentTime, slot * 0.25, kind === 'move' ? 0.07 : 0.24);
    });
  }
}
