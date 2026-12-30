import { pedalFor } from '../physics/engine.ts';
import { DT, Sim } from '../physics/sim.ts';
import { KIND, TestGround } from '../physics/surface.ts';
import type { CarPhysics, Vehicle } from '../physics/vehicle.ts';

/** What the test bench found out. Seconds, km/h, metres, g. */
export interface Measured { to60: number; to100: number; top: number; stop: number; grip: number; /** Lifting off in a corner: below 0 the nose pushes wide, above 0 the tail comes round. */ lift: number; /** The same with the foot down. */ power: number; /** Seconds until the car follows the steering wheel. */ answer: number }
export const GROUNDS: Record<string, { name: string; kind: number; rough: number }> = { gravel: { name: 'Gravel', kind: KIND.packed, rough: 1 }, tarmac: { name: 'Tarmac', kind: KIND.asphalt, rough: 1 }, snow: { name: 'Snow', kind: KIND.snow, rough: 1 }, ice: { name: 'Ice', kind: KIND.ice, rough: 1 } };
const hands = (c: Vehicle) => Math.max(-1, Math.min(1, (c.driftAngle * 1.4 - c.yawRate * 0.15 - c.yaw * 0.5) / c.p.maxSteer)), run = (s: Sim, t: number, f?: (t: number) => void) => { for (let i = 0; i < t / DT; i++) { f?.(i * DT); s.step(); } };

/** Drives the car through a fixed programme on a flat piece of ground, with the physics of the game. */
export async function measure(car: CarPhysics, ground = 'gravel'): Promise<Measured> {
  const G = GROUNDS[ground] ?? GROUNDS.gravel, slippery = G.kind === KIND.ice || G.kind === KIND.snow, make = async () => Sim.create(new TestGround(G.kind, G.rough), { car });
  /** A foot that lets the wheels spin a little, not a lot. */
  const foot = (c: Vehicle, most: number): number => { const a = c.p.frontShare === 1 ? 0 : 2; let spin = 0; for (const k of c.p.frontShare > 0 && c.p.frontShare < 1 ? [0, 2] : [a]) spin = Math.max(spin, ((c.drive.w[k] + c.drive.w[k + 1]) / 2 * c.tyre.radius - c.speedForward) / Math.max(4, c.speedForward)); return Math.max(0.15, Math.min(1, 1 - (spin - most) * 6)); };
  // From standstill
  let s = await make(), c = s.car; c.reset(0, 0, 0); c.input.handbrake = 1; c.input.throttle = pedalFor(car.engine.launch, car.engine); run(s, 1.6); c.input.handbrake = 0; let t = 0, to60 = 0; const slow = slippery ? 60 : 100;
  while (c.speedForward < slow / 3.6 && t < 25) { c.input.throttle = foot(c, car.vehicle.frontShare > 0 && car.vehicle.frontShare < 1 && !slippery ? 9 : 0.16); c.input.steer = hands(c); s.step(); t += DT; if (!to60 && c.speedForward > 60 / 3.6) to60 = t; } const to100 = slippery ? 0 : t; s.world.free();
  // Flat out: from high speed until nothing more comes
  s = await make(); c = s.car; c.reset(0, 0, 0, 44, 5); c.input.throttle = 1; run(s, 26, () => { c.input.steer = hands(c); }); const top = c.speedForward * 3.6; s.world.free();
  // To a stop, with a brake foot that keeps the wheels turning
  s = await make(); c = s.car; const v0 = slippery ? 60 : 100; c.reset(0, 0, 0, v0 / 3.6 + 1, 3); run(s, 0.3); while (c.speedForward > v0 / 3.6) s.step(); let z = c.pz, ease = 1; t = 0;
  while (c.speedForward > 0.5 && t < 20) { const v = Math.max(1, c.speedForward), slip = Math.max(1 - Math.min(c.drive.w[0], c.drive.w[1]) * c.tyre.radius / v, 1 - Math.min(c.drive.w[2], c.drive.w[3]) * c.tyre.radius / v); ease = Math.max(0.15, Math.min(1, ease + Math.max(-10, Math.min(5, (0.17 - slip) * 45)) * DT)); c.input.brake = ease; c.input.steer = hands(c); s.step(); t += DT; } const stop = c.pz - z; s.world.free();
  // Round a circle faster and faster until it holds no more
  s = await make(); c = s.car; const R = 45, f = G.kind === KIND.ice ? 0.55 : G.kind === KIND.snow ? 0.72 /* or studded tyres never come to their limit */ : 1; c.reset(R, 0, 0, 11 * f, 2); let g = 0, grip = 0; for (let i = 0; i < 22 / DT; i++) {
    const r = Math.hypot(c.px, c.pz), err = r - R, want = -Math.atan2(c.pz, c.px) - Math.atan(err * 0.12), vy = Math.atan2(c.vx, c.vz), e = Math.atan2(Math.sin(want - vy), Math.cos(want - vy)); c.input.steer = Math.max(-1, Math.min(1, (e * 1.6 + c.driftAngle * 0.9 - Math.atan(c.p.wheelbase / R)) / c.p.maxSteer)); c.input.throttle = Math.max(0, Math.min(1, (f * (11 + i * DT * 0.6) - c.speed) * 0.5 + 0.22));
    const ux = c.vx, uz = c.vz; s.step(); g += (-((c.vx - ux) * c.px + (c.vz - uz) * c.pz) / r / DT / 9.81 - g) * 0.006; if (Math.abs(err) < 5 && i > 500) grip = Math.max(grip, g); if (Math.abs(err) > 14) break;
  } s.world.free();
  // The steering wheel jerked round at 80 km/h, and full throttle in a steady corner
  s = await make(); c = s.car; const kmh = slippery ? 50 : 80; c.reset(0, 0, 0, kmh / 3.6, 3); c.input.throttle = 0.25; run(s, 0.5); let answer = 1; const lim = c.p.maxSteer, turn = (slippery ? 0.12 : 0.16) / lim; const rate: number[] = []; run(s, 1.2, () => { c.input.steer = turn; rate.push(c.yawRate); }); const end = Math.max(...rate); answer = rate.findIndex(v => v > end * 0.7) * DT; s.world.free();
  // A steady corner close to the limit, then only one thing changes: the foot comes off, or goes down
  const corner = async (gas: number): Promise<number> => {
    const q = await make(), d = q.car, r = slippery ? 60 : 38, v = Math.sqrt(Math.min(G.kind === KIND.asphalt ? 1.3 : 1.05, grip) * 9.81 * r) * 0.92; d.reset(0, 0, 0, v, 2); let st = 0; run(q, 3.5, () => { st = Math.max(-1, Math.min(1, st + Math.max(-0.02, Math.min(0.02, (1 / r - d.yawRate / Math.max(3, d.speed)) * 1.2)))); d.input.steer = st; d.input.throttle = Math.max(0, Math.min(1, 0.22 + (v - d.speed) * 0.35)); });
    const k = d.yawRate / Math.max(3, d.speed) || 1; let slide = 0, turn = 0; run(q, gas ? 1.1 : 1.4, t => { d.input.throttle = gas; if (!gas) d.input.steer = Math.min(1, st * 1.15); slide = Math.max(slide, Math.abs(d.driftAngle) * 57.3); if (t > 0.5) turn = Math.max(turn, d.yawRate / Math.max(3, d.speed) / k); }); if (gas) turn = d.yawRate / Math.max(3, d.speed) / k; q.world.free(); return Math.max(-1, Math.min(1, (turn - (gas ? 1 : 1.35)) * 0.9 + Math.max(0, slide - (gas ? 8 : 3)) / (gas ? 80 : 22)));
  };
  return { to60, to100, top, stop, grip, lift: await corner(0), power: await corner(1), answer };
}
