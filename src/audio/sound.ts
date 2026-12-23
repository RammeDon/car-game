import type { Sim } from '../physics/sim.ts';
import { type Bank, Picker, type Voice } from './bank.ts';
import { type ClipEvent, SoundFeed } from './feed.ts';
import url from './engine.worklet.ts?worker&url';

const DIR = `${import.meta.env.BASE_URL}assets/sound/`;
/** Straight up to 0.72, which the engine never exceeds, then rounded: a shot may be loud, but it never cuts off hard. */
const knee = (): Float32Array<ArrayBuffer> => { const n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 3, a = Math.abs(x), k = 0.72; c[i] = Math.sign(x) * (a < k ? a : k + (0.985 - k) * Math.tanh((a - k) / (0.985 - k))); } return c; };

/**
 * Everything you hear: the engine synthesiser, and recorded clips for bangs and collisions beside it. `Mixer` works on any audio
 * context, so the tests can render the same mix to a file.
 */
export class Mixer {
  readonly out: GainNode; private engine: GainNode; private bangs: GainNode; private hits: GainNode; private filters: BiquadFilterNode[] = []; private clips = new Map<string, AudioBuffer>(); private picker: Picker | null = null; private node: AudioWorkletNode | null = null; private wasInside = -1;
  constructor(readonly ctx: BaseAudioContext) {
    const g = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; }, f = (type: BiquadFilterType, freq: number, gain = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.gain.value = gain; n.Q.value = 0.6; this.filters.push(n); return n; };
    // The curve covers -3 to 3, so the signal is scaled to fit it
    this.out = g(1 / 3); const shape = ctx.createWaveShaper(); shape.curve = knee(); this.out.connect(shape); shape.connect(ctx.destination);
    this.engine = g(1); this.engine.connect(this.out); this.bangs = g(0); this.hits = g(0);
    this.bangs.connect(f('lowpass', 20000)).connect(f('lowshelf', 170)).connect(this.out); this.hits.connect(f('lowpass', 20000)).connect(f('lowshelf', 150)).connect(this.out);
  }
  async load(files: Clips | null): Promise<void> {
    const c = this.ctx as BaseAudioContext & { audioWorklet: AudioWorklet }; await c.audioWorklet.addModule(url); this.node = new AudioWorkletNode(c, 'car-synth', { numberOfInputs: 0, outputChannelCount: [2] }); this.node.connect(this.engine);
    if (!files) return; // the engine still runs
    this.picker = new Picker(files.bank); await Promise.all([...files.data].map(async ([k, v]) => { this.clips.set(k, await c.decodeAudioData(v.slice(0))); }));
  }
  /** Inside the car everything from outside is duller and has more weight. */
  private seat(inside: boolean): void {
    if (this.wasInside === +inside) return; this.wasInside = +inside; const [a, b, c, d] = this.filters, t = this.ctx.currentTime, set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.03);
    set(a.frequency, inside ? 1900 : 20000); set(b.gain, inside ? 6 : 0); set(c.frequency, inside ? 4800 : 20000); set(d.gain, inside ? 5 : 0);
  }
  private play(v: Voice, bus: AudioNode, at: number): void {
    const b = this.clips.get(v.file); if (!b) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = v.rate; g.gain.value = v.gain; p.pan.value = v.pan; s.connect(g).connect(p).connect(bus); s.start(at + v.delay);
  }
  frame(state: Record<string, unknown> & { volume: number }, synth: unknown[], clips: ClipEvent[], inside: boolean): void {
    this.node?.port.postMessage({ s: state, e: synth }); this.seat(inside); const t = this.ctx.currentTime, vol = state.volume; this.bangs.gain.setTargetAtTime(vol * (inside ? 1.0 : 1.12), t, 0.01); this.hits.gain.setTargetAtTime(vol * 1.15, t, 0.01); if (!this.picker || vol <= 0) return;
    for (const e of clips) {
      const at = t + 0.004 + e.at, bang = e.type === 'bang', r = bang ? this.picker.bang(e.amount) : this.picker.hit(e.kind, e.speed, e.side); for (const v of r.voices) this.play(v, bang ? this.bangs : this.hits, at);
      // The engine steps back for a moment, as an ear or a microphone does after a shot
      if (r.duck > 0) { const g = this.engine.gain; g.setTargetAtTime(1 - r.duck, at, 0.002); g.setTargetAtTime(1, at + 0.045, 0.07); }
    }
  }
}

/** Fetches the recorded clips. */
export interface Clips { bank: Bank; data: Map<string, ArrayBuffer> }
export async function fetchClips(): Promise<Clips> {
  const get = async (f: string) => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; }, bank = await (await get('bank.json')).json() as Bank, data = new Map<string, ArrayBuffer>(); await Promise.all(Object.values(bank).flat().map(async f => { data.set(f, await (await get(f)).arrayBuffer()); })); return { bank, data };
}

/** The game's sound. Starts on the first click, as browsers require. */
export class Sound {
  ctx: AudioContext | null = null; mixer: Mixer | null = null; readonly feed = new SoundFeed(); private files = fetchClips().catch((e: unknown) => { console.error('No recorded sounds', e); return null; }); volume = 0.8;
  async start(): Promise<void> { if (this.ctx) { void this.ctx.resume(); return; } const c = this.ctx = new AudioContext({ latencyHint: 'interactive' }), m = new Mixer(c); await m.load(await this.files); this.mixer = m; }
  step(sim: Sim): void { this.feed.step(sim); }
  frame(sim: Sim, inside: boolean, muted: boolean): void { const e = this.feed.take(); this.mixer?.frame({ ...this.feed.state(sim, inside), volume: muted ? 0 : this.volume }, e.synth, e.clips, inside); }
}
