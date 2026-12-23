import type { Sim } from '../physics/sim.ts';
import { SoundFeed } from './feed.ts';
import url from './engine.worklet.ts?worker&url';

/** Feeds the synthesiser from the physics. Starts on the first click, as browsers require. */
export class Sound {
  private ctx: AudioContext | null = null; private node: AudioWorkletNode | null = null; private feed = new SoundFeed(); volume = 0.8;
  async start(): Promise<void> {
    if (this.ctx) { void this.ctx.resume(); return; } const c = this.ctx = new AudioContext({ latencyHint: 'interactive' }); await c.audioWorklet.addModule(url); this.node = new AudioWorkletNode(c, 'car-synth', { numberOfInputs: 0, outputChannelCount: [2] }); this.node.connect(c.destination);
  }
  step(sim: Sim): void { this.feed.step(sim); }
  frame(sim: Sim, inside: boolean, muted: boolean): void { const e = this.feed.take(); this.node?.port.postMessage({ s: { ...this.feed.state(sim, inside), volume: muted ? 0 : this.volume }, e }); }
}
