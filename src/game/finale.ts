import * as THREE from 'three/webgpu';
import type { Way } from './stage.ts';

/** Seconds on the player's clock: until the slow motion is there, until time starts to stop, until the result shows, until the picture stands still. */
export const TAKE = { slow: 0.22, hold: 4.3, result: 5.0, still: 9 };
/** The car as a shot sees it: `F` and `L` are level, forwards along the way it travels and to its left. */
export interface Scene { P: THREE.Vector3; F: THREE.Vector3; L: THREE.Vector3; ground(x: number, z: number): number; /** Middle of the finish line, the way along the road there, and half the road's width. */ gate: { P: THREE.Vector3; F: THREE.Vector3; L: THREE.Vector3; w: number } }
/** Where the camera is, what it looks at, how wide it sees (degrees), how far it leans (radians). */
export interface Frame { eye: THREE.Vector3; at: THREE.Vector3; fov: number; tilt: number }
/** `k` runs from 0 to 1 during the slow motion and creeps on afterwards. `side` is 1 for the car's left, -1 for its right. */
type Shot = (s: Scene, k: number, side: number) => Frame;

const mix = (a: number, b: number, k: number): number => a + (b - a) * k, ease = (k: number): number => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const off = (s: Scene, ahead: number, left: number, up: number): THREE.Vector3 => s.P.clone().addScaledVector(s.F, ahead).addScaledVector(s.L, left).setY(s.P.y + up);
const around = (s: Scene, deg: number, far: number, up: number): THREE.Vector3 => off(s, Math.cos(deg / 57.3) * far, Math.sin(deg / 57.3) * far, up);
/** The lens follows: as wide as it takes to fill the picture with the car, from tele to wide. */
const zoom = (eye: THREE.Vector3, s: Scene, metres: number): number => Math.max(11, Math.min(52, 2 * Math.atan(metres / 2 / Math.max(2, eye.distanceTo(s.P))) * 57.3));
/** P is the car's centre of gravity, 0.44 m above the road. */
export const SHOTS: Record<string, Shot> = {
  /** Down at the front wheel, falling back along the side. */
  wheel: (s, k, d) => ({ eye: off(s, mix(3.3, 1.9, k), d * mix(1.9, 2.15, k), -0.10), at: off(s, mix(0.9, 0.2, k), d * 0.55, 0.02), fov: 40, tilt: d * 0.05 }),
  /** Beside the car, sliding slowly from the tail to the nose. */
  side: (s, k, d) => ({ eye: off(s, mix(-2.6, 2.9, ease(k * 0.9)), d * 4.6, mix(0.25, 0.42, k)), at: off(s, mix(-0.7, 0.7, k), 0, 0.10), fov: 43, tilt: 0 }),
  /** From the road in front up over the roof. */
  crane: (s, k, d) => ({ eye: off(s, mix(6.2, 4.2, k), d * mix(1.1, 2.6, k), mix(-0.12, 4.3, ease(k))), at: off(s, 0, 0, mix(0.15, 0.0, k)), fov: 44, tilt: 0 }),
  /** Half way round, from the front corner to the tail. */
  orbit: (s, k, d) => ({ eye: around(s, d * mix(28, 158, ease(k * 0.92)), 5.6, mix(0.45, 1.05, k)), at: off(s, 0, 0, 0.12), fov: 44, tilt: 0 }),
  /** High behind, sinking towards the tail. */
  drone: (s, k, d) => ({ eye: off(s, mix(-10.5, -5.2, ease(k)), d * mix(3.0, 1.7, k), mix(7.4, 2.5, ease(k))), at: off(s, mix(1.4, 0.2, k), 0, 0), fov: 42, tilt: 0 }),
  /** Stands beside the finish and watches the car go. */
  gate: (s, k, d) => { const eye = s.gate.P.clone().addScaledVector(s.gate.F, -4.2).addScaledVector(s.gate.L, d * (s.gate.w + 0.3)).setY(s.gate.P.y + mix(0.95, 1.6, k)); return { eye, at: off(s, 0, 0, 0.15), fov: zoom(eye, s, 5.2), tilt: 0 }; },
  /** Lies in the verge ahead, the car comes past. */
  pass: (s, k, d) => { const eye = s.gate.P.clone().addScaledVector(s.gate.F, 17).addScaledVector(s.gate.L, d * (s.gate.w + 0.1)).setY(s.gate.P.y + 0.55); return { eye, at: off(s, 0, 0, 0.15), fov: zoom(eye, s, mix(5.6, 4.4, k)), tilt: d * 0.035 }; },
  /** Close behind the rear wheel, with the exhaust in the picture. */
  tail: (s, k, d) => ({ eye: off(s, mix(-3.4, -4.6, k), d * mix(1.75, 1.25, k), mix(-0.12, 0.10, k)), at: off(s, 0.5, -d * 0.1, 0.12), fov: 46, tilt: -d * 0.045 }),
  /** Straight at the nose, low, leaning. */
  nose: (s, k, d) => ({ eye: off(s, mix(4.0, 5.2, k), d * mix(0.75, 0.15, k), mix(-0.20, -0.10, k)), at: off(s, 0, 0, 0.18), fov: 38, tilt: d * mix(0.16, 0.07, k) }),
  /** From straight above, turning. */
  top: (s, k, d) => ({ eye: around(s, 180 - d * mix(4, 38, k), 2.6, mix(7.6, 6.0, k)), at: off(s, 0.4, 0, 0), fov: 46, tilt: 0 }),
  /** Long lens from the front corner: flat and heavy. */
  lens: (s, k, d) => ({ eye: around(s, d * mix(34, 22, k), 13.5, mix(1.0, 1.25, k)), at: off(s, mix(0.4, 0, k), 0, 0.12), fov: mix(21, 17.5, ease(k)), tilt: d * -0.03 }),
};

/**
 * After the finish line: time slows down, a camera shot is picked that can be seen well here and was not used lately, then time stops.
 * Knows the car only by its place, so it can be tested without a picture.
 */
export class Finale {
  /** Seconds since the line on the player's clock. */ t = 0; name = ''; private side = 1; private slowest: number; private static last: string[] = []; private F = new THREE.Vector3(0, 0, 1); private skipped = false;
  private gate: Scene['gate'];
  /** `room`: metres of road behind the line. `clear`: distance to the next tree, post, wall or house at a place, less than 0 inside it. */
  constructor(private stage: Way, finishS: number, speed: number, room: number, private clear: (x: number, z: number, y: number) => number, forced = '', random: () => number = Math.random) {
    const g = stage.place(finishS, 0), F = new THREE.Vector3(Math.sin(g.yaw), 0, Math.cos(g.yaw)); this.gate = { P: new THREE.Vector3(g.x, g.y, g.z), F, L: new THREE.Vector3(F.z, 0, -F.x), w: stage.at(stage.w, finishS) / 2 };
    // However fast the car is, it only gets a part of the road that is left
    this.slowest = Math.max(0.05, Math.min(0.20, Math.min(40, room * 0.62) / Math.max(8, speed) / (TAKE.hold + 0.4))); this.F.copy(F); this.pick(finishS, speed, Object.hasOwn(SHOTS, forced) ? forced : '', random);
  }
  /** How fast time runs, 1 is real. */
  get pace(): number { const t = this.t, m = this.slowest; if (t < TAKE.slow) return 1 + (m - 1) * ease(t / TAKE.slow); if (t < TAKE.hold) return m; if (t < TAKE.result) return mix(m, 0.012, ease((t - TAKE.hold) / (TAKE.result - TAKE.hold))); return 0.012 * Math.max(0, 1 - (t - TAKE.result) / (TAKE.still - TAKE.result)); }
  get done(): boolean { return this.t >= TAKE.result; } get still(): boolean { return this.t >= TAKE.still; }
  /** Straight to the result. */
  skip(): void { if (this.t > 0.8 && this.t < TAKE.hold) { this.t = TAKE.hold; this.skipped = true; } }
  update(dt: number): void { this.t += dt; }
  private get k(): number { return Math.min(1, this.t / TAKE.result) + Math.max(0, 1 - Math.exp(-(this.t - TAKE.result) / 9)) * 0.10 * (this.t > TAKE.result ? 1 : 0); }
  private scene(P: THREE.Vector3): Scene { return { P, F: this.F, L: new THREE.Vector3(this.F.z, 0, -this.F.x), ground: (x, z) => this.stage.shape(x, z), gate: this.gate }; }
  /** The picture for a car at `P` that moves along (vx, vz). */
  frame(P: THREE.Vector3, vx: number, vz: number, dt: number): Frame {
    const l = Math.hypot(vx, vz); if (l > 2) this.F.lerp(new THREE.Vector3(vx / l, 0, vz / l), 1 - Math.exp(-dt * 1.2)).normalize(); const f = SHOTS[this.name](this.scene(P.clone()), this.k, this.side); f.eye.y = Math.max(f.eye.y, this.stage.shape(f.eye.x, f.eye.z) + 0.16); return f;
  }
  /** Tries every shot on both sides with the car where it will be, and leaves out those that end up in a tree or look through one. */
  private pick(finishS: number, speed: number, forced: string, random: () => number): void {
    const way = (t: number): number => { let x = 0; const was = this.t; for (let q = 0; q < t; q += 0.05) { this.t = q; x += this.pace * speed * 0.05; } this.t = was; return x; }, times = [0.1, 0.7, 1.3, 1.9, 2.5, 3.1, 3.7, 4.4, 5.1], good: [string, number][] = [];
    for (const name of forced ? [forced] : Object.keys(SHOTS)) for (const side of [1, -1]) {
      let free = 9; for (const t of times) { if (free <= 0.25) break;
        const g = this.stage.place(finishS + way(t), 0), F = new THREE.Vector3(Math.sin(g.yaw), 0, Math.cos(g.yaw)), P = new THREE.Vector3(g.x, g.y + 0.44, g.z), s: Scene = { P, F, L: new THREE.Vector3(F.z, 0, -F.x), ground: () => 0, gate: this.gate }, f = SHOTS[name](s, t / TAKE.result, side);
        const floor = this.stage.shape(f.eye.x, f.eye.z); if (floor > f.eye.y + 0.5) free = -1; // the hill is in the way
        const n = Math.ceil(f.eye.distanceTo(P) / 0.9), q = new THREE.Vector3(); /* a post or a parked car is not wide */
        for (let i = 0; i <= n * 0.84; i++) { q.lerpVectors(f.eye, P, i / n); const up = q.y - this.stage.shape(q.x, q.z); if (up < 5) free = Math.min(free, this.clear(q.x, q.z, q.y)); if (i && up < -0.15) free = -1; }
      } if (free > 0.25 || forced && side === 1) good.push([name, side]);
    }
    const last = Finale.last, names = [...new Set(good.map(g => g[0]))], fresh = names.filter(n => !last.includes(n)), from = fresh.length ? fresh : names.filter(n => n !== last[last.length - 1]); this.name = (from.length ? from : names.length ? names : ['crane'])[Math.floor(random() * (from.length || names.length || 1))];
    const sides = good.filter(g => g[0] === this.name).map(g => g[1]); this.side = sides.length ? sides[Math.floor(random() * sides.length)] : 1; last.push(this.name); if (last.length > 4) last.shift();
  }
  static forget(): void { Finale.last.length = 0; }
}
