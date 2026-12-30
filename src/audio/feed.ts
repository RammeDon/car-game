import { streetProfile } from './street.ts';
import type { Sim } from '../physics/sim.ts';
import { KIND, SURFACES } from '../physics/surface.ts';
import { FEEL, rush } from '../game/speedfeel.ts';
import type { HitKind } from './bank.ts';
import type { Passing } from './passing.ts';
import type { Place } from './place.ts';
import type { SoundEvent } from './synth.ts';
import type { DriveFrame } from './drive.ts';

/** Short events for the recorded clips. `at` is the time inside the current frame, so quick shots keep their rhythm. */
export type ClipEvent = { at: number } & ({ type: 'bang'; amount: number } | { type: 'shift'; up: boolean; /** Seconds until the gear is in. */ gap: number } | { type: 'hit'; kind: HitKind; speed: number; side: number; graze?: number; pace?: number; on?: 'tar' | 'snow' });

const STEP = 1 / 120;
/** Turns physics into what the synthesiser and the clip player need. Shared by the game and the offline tests. */
export class SoundFeed {
  /** Strength of the speed effects, and what stands beside the road. */
  level = 1; /** What throws the sound back: 1 the forest, less in the open, more under a rock face. */ echo = 1; rock = 0; /** The same for every metre of the stage, null where it never changes. */ place: Place | null = null;
  /** The car is `i` metres along the stage, counted forwards. */
  here(i: number): void { const P = this.place, k = Math.max(0, Math.min((P?.echo.length ?? 1) - 1, Math.round(i))), e = P ? P.echo[k] : 1, r = P ? P.rock[k] : 0; this.echo += (e - this.echo) * 0.02; this.rock += (r - this.rock) * 0.02; }
  passing: Passing | null = null;
  events: SoundEvent[] = []; clips: ClipEvent[] = []; private n = 0; private air = 0; private fall = 0; private lastShift = 0;
  /** One crash spreads over several physics steps: collect them for a moment, sound once, then ignore the rest unless it gets much worse. */
  private hits = new Map<HitKind, { sum: number; side: number; age: number; done: number; graze: number }>();
  /** How often each kind has sounded lately. A car that leans or hammers on a tree falls silent bit by bit, a real blow is always heard. */
  private worn = new Map<HitKind, number>();
  private hit(kind: HitKind, speed: number, side: number, graze = 0): void {
    if (kind === 'bottom' && this.hits.has('land')) return; // part of the landing
    const h = this.hits.get(kind); if (!h) { this.hits.set(kind, { sum: speed, side, age: 0, done: 0, graze }); return; }
    if (h.done && speed > 1.5 && (speed > h.done * 1.4 || h.age > 0.28)) { h.done = 0; h.sum = speed; h.side = side; h.age = 0; h.graze = graze; } else if (!h.done) { h.graze = (h.graze * h.sum + graze * speed) / (h.sum + speed); h.sum += speed; }
  }
  /** After every physics step: catch short events. */
  step(sim: Sim): void {
    const c = sim.car, e = c.engine.events, push = (type: SoundEvent['type'], amount: number) => { if (this.events.length < 12) this.events.push({ type, amount }); }, clip = (q: ClipEvent) => { if (this.clips.length < 16) this.clips.push(q); }, at = this.n++ * STEP;
    if (e.bangs.length) {
      // The road cars retain silencers. Keep the crackle on a hard shift
      // without ducking the engine for a full rally anti-lag burst.
      const build = streetProfile(c.spec.id);
      const gain = build ? (build.turbo ? 0.14 + build.release * 0.22 : 0.31) : 1;
      for (const a of e.bangs) {
        const amount = a * gain;
        if (!build || amount > 0.05) clip({ at, type: 'bang', amount });
      }
      e.bangs.length = 0;
    }
    if (e.blowOff > 0) { push('blowoff', e.blowOff); e.blowOff = 0; } if (c.shiftCount !== this.lastShift) { this.lastShift = c.shiftCount; clip({ at, type: 'shift', up: c.targetGear > c.gear, gap: Math.max(0, c.shiftTimer) }); }
    if (c.wheels.every(w => !w.contact)) { this.air += STEP; this.fall = Math.max(this.fall, -c.vy); } else { if (this.air > 0.12 && this.fall > 0.3) this.hit('land', this.fall, 0); this.air = this.fall = 0; }
    for (let i = 0; i < 4; i++) { const w = c.wheels[i]; if (w.comp > 0.115 && w.compVel > 0.9) { this.hit('bottom', w.compVel, i % 2 ? 0.7 : -0.7); break; } }
    // Every small tree is heard on its own
    for (const q of sim.snaps) clip({ at, type: 'hit', kind: 'sapling', speed: q.loss, side: q.side, pace: c.speed });
    const I = sim.lastImpact; if (I) this.hit(I.kind, I.speed, I.side, I.graze);
    for (const [k, w] of this.worn) this.worn.set(k, w * (1 - STEP / 1.6));
    for (const [k, h] of this.hits) {
      h.age += STEP; const solid = k !== 'land' && k !== 'bottom' && k !== 'sapling', w = solid ? this.worn.get(k) ?? 0 : 0;
      if (!h.done && h.age > 0.024) { h.done = Math.max(0.01, h.sum); h.age = 0; this.worn.set(k, w + 1); clip({ at, type: 'hit', kind: k, speed: h.sum < 2 ? h.sum / (1 + 0.5 * w) : h.sum, side: h.side, graze: h.graze, pace: c.speed, on: k === 'land' ? ({ asphalt: 'tar', ice: 'tar', snow: 'snow', deep: 'snow' } as const)[SURFACES[c.wheels[0].ground.kind].name] : undefined }); }
      else if (h.done && h.age > (k === 'bottom' ? 0.16 : 0.28 + 0.4 * Math.max(0, w - 0.5))) this.hits.delete(k);
    }
  }
  state(sim: Sim, inside: boolean): Partial<DriveFrame> {
    const k = rush(sim.car.speed, this.level); if (this.passing && k > 0) this.passing.update(sim.car);
    const c = sim.car, w = c.wheels, d = c.drive, con = w.filter(q => q.contact).length / 4, g = w.reduce((a, q) => a + q.ground.loose, 0) / 4, bump = w.reduce((a, q) => a + Math.abs(q.compVel), 0) / 4;
    const on = (kind: number) => w.filter(q => q.contact && q.ground.kind === kind).length / 4;
    // A single locked wheel must still be audible. Only include loaded
    // rubber on sealed road, even when the other side is on the verge.
    let rubL = 0, rubR = 0, spinL = 0, spinR = 0;
    for (let i = 0; i < w.length; i++) {
      const q = w[i];
      if (!q.contact || q.fz <= 0 || (q.ground.kind !== KIND.asphalt && q.ground.kind !== KIND.tarmac)) continue;
      const speed = q.force.slipSpeed, intensity = Math.min(1.25, Math.sqrt(4 * q.fz / (c.p.mass * 9.81)));
      const rub = Math.min(1, Math.max(0, (speed - 1.3) / 6)) * intensity;
      const spin = Math.max(-1, Math.min(1, q.treadDelta / Math.max(2, speed)));
      if (i % 2) {
        if (rub > rubR) { rubR = rub; spinR = spin; }
      } else if (rub > rubL) { rubL = rub; spinL = spin; }
    }
    return { rubL, rubR, spinL, spinR, verge: on(KIND.grass) + on(KIND.forest), tar: on(KIND.asphalt) + on(KIND.tarmac), ice: on(KIND.ice), snow: on(KIND.snow) + on(KIND.deep), echo: this.echo, rpm: c.engine.rpm, load: c.engine.load, throttle: c.input.throttle, boost: c.engine.boost, turbo: c.engine.spin, cut: c.engine.limiting && c.shiftTimer <= 0 ? 0.45 : c.engine.cut ? 1 : 0, shaft: d.inputSpeed() / Math.max(1, Math.abs(d.ratio()) || 1) * 4.44, torque: d.clutchTorque / (0.78125 * c.engine.p.peak), ratio: Math.abs(d.ratio()) / 4.44, speed: c.speed, slipL: (w[0].force.slipSpeed + w[2].force.slipSpeed) / 2, slipR: (w[1].force.slipSpeed + w[3].force.slipSpeed) / 2, loose: g, wet: on(KIND.mud), contact: con, rough: Math.min(1, bump * 1.4), inside: inside ? 1 : 0, gale: FEEL.wind * k, passL: (this.passing?.left ?? 0) * FEEL.pass * k, passR: (this.passing?.right ?? 0) * FEEL.pass * k };
  }
  take(): { synth: SoundEvent[]; clips: ClipEvent[] } { const r = { synth: this.events, clips: this.clips }; this.events = []; this.clips = []; this.n = 0; return r; }
}
