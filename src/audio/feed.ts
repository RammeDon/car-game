import type { Sim } from '../physics/sim.ts';
import type { SoundEvent, SoundState } from './synth.ts';

/** Turns physics into what the synthesiser needs. Shared by the game and the offline tests. */
export class SoundFeed {
  events: SoundEvent[] = []; private air = 0; private lastShift = 0; private vyMax = 0;
  /** After every physics step: catch short events. */
  step(sim: Sim): void {
    const c = sim.car, e = c.engine.events, push = (type: SoundEvent['type'], amount: number) => { if (this.events.length < 12) this.events.push({ type, amount }); };
    if (e.pops > 0) { push('pop', e.pops); e.pops = 0; } if (e.blowOff > 0) { push('blowoff', e.blowOff); e.blowOff = 0; } if (c.shiftCount !== this.lastShift) { this.lastShift = c.shiftCount; push('shift', 0.6); }
    const up = c.wheels.every(w => !w.contact); if (up) { this.air += 1 / 120; this.vyMax = Math.min(this.vyMax, c.vy); } else { if (this.air > 0.12) push('thump', Math.min(1.6, 0.25 - this.vyMax * 0.22)); this.air = 0; this.vyMax = 0; }
    for (const w of c.wheels) if (w.comp > 0.115 && w.compVel > 0.9) { push('thump', Math.min(0.8, w.compVel * 0.18)); break; } if (sim.lastImpact) { push('thump', Math.min(1.6, sim.lastImpact.speed * 0.3)); push('scrape', Math.min(1, sim.lastImpact.speed * 0.35)); }
  }
  state(sim: Sim, inside: boolean): Partial<SoundState> {
    const c = sim.car, w = c.wheels, d = c.drive, con = w.filter(q => q.contact).length / 4, g = w.reduce((a, q) => a + q.ground.loose, 0) / 4, wet = w.filter(q => q.ground.kind === 2).length / 4, bump = w.reduce((a, q) => a + Math.abs(q.compVel), 0) / 4;
    return { rpm: c.engine.rpm, load: c.engine.load, throttle: c.input.throttle, boost: c.engine.boost, turbo: c.engine.turbo, cut: c.engine.cut ? 1 : 0, shaft: d.inputSpeed() / Math.max(1, Math.abs(d.ratio()) || 1) * 4.44, torque: d.clutchTorque / 500, ratio: Math.abs(d.ratio()) / 4.44, speed: c.speed, slipL: (w[0].force.slipSpeed + w[2].force.slipSpeed) / 2, slipR: (w[1].force.slipSpeed + w[3].force.slipSpeed) / 2, loose: g, wet, contact: con, rough: Math.min(1, bump * 1.4), inside: inside ? 1 : 0 };
  }
  take(): SoundEvent[] { const e = this.events; this.events = []; return e; }
}
