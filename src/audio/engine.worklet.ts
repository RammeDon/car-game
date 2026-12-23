import { CarSynth, type SoundEvent, type SoundState } from './synth.ts';
declare const sampleRate: number; declare function registerProcessor(n: string, c: unknown): void; declare class AudioWorkletProcessor { port: MessagePort; }
class CarProcessor extends AudioWorkletProcessor {
  private synth = new CarSynth(sampleRate);
  constructor() { super(); this.port.onmessage = e => { const m = e.data as { s?: Partial<SoundState>; e?: SoundEvent[] }; if (m.s) this.synth.set(m.s); if (m.e) for (const x of m.e) this.synth.event(x); }; }
  process(_i: Float32Array[][], out: Float32Array[][]): boolean { const o = out[0]; this.synth.render(o[0], o[1] ?? o[0]); return true; }
}
registerProcessor('car-synth', CarProcessor);
