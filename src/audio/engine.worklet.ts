import { CarSynth, Limiter, type SoundEvent, type SoundState, VOICES } from './synth.ts';
declare const sampleRate: number; declare function registerProcessor(n: string, c: unknown): void; declare class AudioWorkletProcessor { port: MessagePort; }
class CarProcessor extends AudioWorkletProcessor {
  private synth = new CarSynth(sampleRate);
  constructor() { super(); this.port.onmessage = e => { const m = e.data as { s?: Partial<SoundState>; e?: SoundEvent[]; car?: string }; if (m.car && VOICES[m.car]) this.synth.voice(VOICES[m.car]); if (m.s) this.synth.set(m.s); if (m.e) for (const x of m.e) this.synth.event(x); }; }
  process(_i: Float32Array[][], out: Float32Array[][]): boolean { const o = out[0]; this.synth.render(o[0], o[1] ?? o[0]); return true; }
}
registerProcessor('car-synth', CarProcessor);
/** The last stop before the speakers: car, crashes and music together. Has nothing to do unless all of them are loud at the same moment. */
class MasterProcessor extends AudioWorkletProcessor {
  private limiter = new Limiter(sampleRate, 0.96, 0.004, 0.4);
  process(inp: Float32Array[][], out: Float32Array[][]): boolean {
    const o = out[0], a = inp[0], L = o[0], R = o[1] ?? o[0]; if (a.length) { L.set(a[0]); R.set(a[1] ?? a[0]); } else { L.fill(0); R.fill(0); } for (let i = 0; i < L.length; i++) this.limiter.run(L, R, i); return true;
  }
}
registerProcessor('master', MasterProcessor);
