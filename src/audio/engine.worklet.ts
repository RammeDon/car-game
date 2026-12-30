import { CarSynth, Master, type SoundEvent, type SoundState, VOICES } from './synth.ts';
declare const sampleRate: number; declare function registerProcessor(n: string, c: unknown): void; declare class AudioWorkletProcessor { port: MessagePort; }
class CarProcessor extends AudioWorkletProcessor {
  private synth = new CarSynth(sampleRate);
  constructor() {
    super();
    // Decoding the banks can take longer than a frame. Stay silent until the first frame arrives.
    this.synth.s.volume = 0;
    this.synth.set({ volume: 0 });
    this.port.onmessage = e => {
      const m = e.data as { s?: Partial<SoundState>; e?: SoundEvent[]; car?: string; waves?: Float32Array<ArrayBuffer> };
      if (m.car && VOICES[m.car]) this.synth.voice(VOICES[m.car], m.waves);
      if (m.s) this.synth.set(m.s);
      if (m.e) for (const x of m.e) this.synth.event(x);
    };
  }
  process(_i: Float32Array[][], out: Float32Array[][]): boolean { const o = out[0]; this.synth.render(o[0], o[1] ?? o[0]); return true; }
}
registerProcessor('car-synth', CarProcessor);
/** Input 0 is the car with all crashes, input 1 the music. A message says how much the car makes room for loud music, 0-1. */
class MasterProcessor extends AudioWorkletProcessor {
  private master = new Master(sampleRate);
  constructor() { super(); this.master.yields = 0; this.port.onmessage = e => { this.master.yields = e.data as number; }; }
  process(inp: Float32Array[][], out: Float32Array[][]): boolean { const o = out[0]; this.master.mix(inp[0], inp[1], o[0], o[1] ?? o[0]); return true; }
}
registerProcessor('master', MasterProcessor);
