import { type Ears, heard } from './crowd.ts';
import { CarSynth, VOICES } from './synth.ts';

/** Another car, as far as one can hear it. */
export interface Heard { id: string; x: number; z: number; vx: number; vz: number; rpm: number; /** 0-1. */ throttle: number }
/** Revs at which a loop is recorded: the middle of what a racing engine does. */
export const LOOP_RPM = 4800; const CYCLES = 64, BLEND = 0.12;
/** An engine that turns evenly, as a loop without a seam: a whole number of its cycles, with the end blended into what came before the beginning. */
export function engineLoop(id: string, sr: number): Float32Array {
  const voice = VOICES[id], y = voice ? new CarSynth(sr, voice) : new CarSynth(sr), n = Math.round(CYCLES * 120 / LOOP_RPM * sr), b = Math.round(BLEND * sr), lead = Math.round(0.25 * sr) + b, all = n + lead, L = new Float32Array(all), R = new Float32Array(all), s = { rpm: LOOP_RPM, load: 0.85, throttle: 0.9, boost: 0.5, turbo: 0.6, volume: 0.8, speed: 0, contact: 0, echo: 0, tar: 1, loose: 0 };
  y.windLevel = 0; Object.assign(y.s, s); y.set(s); for (let i = 0; i < all; i += 128) y.render(L.subarray(i, Math.min(all, i + 128)), R.subarray(i, Math.min(all, i + 128)));
  const out = new Float32Array(n); let sum = 0; for (let i = 0; i < n; i++) { const k = i - (n - b), v = (L[lead + i] + R[lead + i]) / 2; if (k < 0) out[i] = v; else { const t = k / b, w = (L[lead - b + k] + R[lead - b + k]) / 2; out[i] = v * Math.cos(t * Math.PI / 2) ** 2 + w * Math.sin(t * Math.PI / 2) ** 2; } sum += out[i] ** 2; } const g = 0.16 / Math.max(1e-4, Math.sqrt(sum / n)); for (let i = 0; i < n; i++) out[i] *= g; return out;
}
/** What a car passing by does to its pitch: `away` is how fast it moves off, in m/s. */
export const doppler = (away: number): number => 343 / Math.max(240, 343 + away);

interface Channel { id: string; from: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode }
/** The engines of the others: each one a loop that follows the revs, the distance and the side it comes from. */
export class RivalSound {
  private loops = new Map<string, AudioBuffer>(); private on: Channel[] = []; private at = { gain: 0, pan: 0, tone: 0 };
  constructor(private ctx: BaseAudioContext, private out: AudioNode) {}
  /** Works out the loops of these cars. A tenth of a second each, so while loading. */
  load(ids: readonly string[]): void { for (const id of ids) if (!this.loops.has(id)) { const a = engineLoop(id, this.ctx.sampleRate), b = this.ctx.createBuffer(1, a.length, this.ctx.sampleRate); b.copyToChannel(a as Float32Array<ArrayBuffer>, 0); this.loops.set(id, b); } }
  private open(id: string): Channel { const C = this.ctx, from = C.createBufferSource(), gain = C.createGain(), tone = C.createBiquadFilter(), pan = C.createStereoPanner(); from.buffer = this.loops.get(id)!; from.loop = true; gain.gain.value = 0; tone.type = 'lowpass'; tone.Q.value = 0.4; from.connect(tone).connect(gain).connect(pan).connect(this.out); from.start(0, Math.random() * from.buffer.duration); return { id, from, gain, tone, pan }; }
  private shut(c: Channel): void { c.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04); c.from.stop(this.ctx.currentTime + 0.3); c.from.onended = () => c.pan.disconnect(); }
  /** `level` 0: silent, as in a pause. */
  frame(list: readonly Heard[], e: Ears & { vx: number; vz: number }, level: number): void {
    const n = this.ctx.currentTime, H = this.at; while (this.on.length > list.length) this.shut(this.on.pop()!); list.forEach((q, i) => {
      if (this.on[i]?.id !== q.id) { if (!this.loops.has(q.id)) return; if (this.on[i]) this.shut(this.on[i]); this.on[i] = this.open(q.id); } const c = this.on[i], dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz) + 0.01; heard(e, q.x, q.z, H);
      c.gain.gain.setTargetAtTime(level * H.gain * (0.42 + 0.58 * q.throttle) * 0.85, n, 0.05); c.pan.pan.setTargetAtTime(H.pan, n, 0.05); c.tone.frequency.setTargetAtTime(H.tone * (0.35 + 0.65 * q.throttle), n, 0.05); c.from.playbackRate.setTargetAtTime(Math.max(0.15, q.rpm / LOOP_RPM) * doppler(((q.vx - e.vx) * dx + (q.vz - e.vz) * dz) / d), n, 0.03);
    });
  }
}
