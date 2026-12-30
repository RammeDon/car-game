import { outlets } from './bodykit.ts';
import * as THREE from 'three/webgpu';
import { Pool } from './effects.ts';
import { noiseAt } from './ground.ts';
import { type N, noMotionMRT, U } from './shared.ts';
import { attribute, cameraPosition, cameraViewMatrix, mix, mrt, positionGeometry, positionWorld, smoothstep, step, uv, varying, vec2, vec3, vec4 } from './tsl.ts';

interface Burst { age: number; life: number; a: number; seed: number; /** From the pipe on the other side. */ other: boolean }
const BALLS = 7, MOST = 7, JET = 16, MAX_PIPES = 4;
/** A picture part that lives for a few frames only: tells the smoothing to take it as it is, see post.ts. */
const freshMRT = (mask: N): N => mrt({ velocity: vec4(9, 9, 0, mask) });

/** Unburnt fuel going off behind the tailpipe: a short fireball on every bang, its light on road and bumper, a little smoke. */
export class Flames {
  private jets: THREE.Vector3[] = [];
  private readonly origin = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private phase = 0;
  readonly group = new THREE.Group(); /** Middle of the tailpipe opening, in the car's own space. */ readonly pipe = new THREE.Vector3(-0.52, 0.275, -2.29); /** The one on the other side, for engines with an exhaust to each: shots come from either. */ private other: THREE.Vector3 | null = null; private bursts: Burst[] = []; private balls: Pool; private light: Pool; private seed = 7;
  constructor(private ground: (x: number, z: number) => number, private smoke: (x: number, y: number, z: number, vx: number, vy: number, vz: number, a: number) => void) {
    const right = vec3(cameraViewMatrix[0].x, cameraViewMatrix[1].x, cameraViewMatrix[2].x), up = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y), a = attribute('ia', 'vec4') as N, b = attribute('ib', 'vec4') as N, plane = new THREE.PlaneGeometry(2, 2);
    // Fireballs along the jet. Each is eaten away by its own moving noise, white-hot inside, orange at the rim
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), q = positionGeometry.xy; m.positionNode = a.xyz.add(right.mul(q.x).add(up.mul(q.y)).mul(a.w));
    const p = uv().sub(0.5).mul(2) as N, seed = varying(b.y) as N, heat = varying(b.x) as N, blue = varying(b.z) as N, n = noiseAt(p.mul(0.11).add(vec2(seed.mul(0.37), seed.mul(0.61).sub(U.time.mul(1.9))))).x.mul(0.62).add(noiseAt(p.mul(0.29).add(vec2(seed.mul(0.83), U.time.mul(2.6)))).y.mul(0.38));
    const d = smoothstep(0.95, 0.10, p.length().add(n.sub(0.5).mul(1.55))).toVar(), near = smoothstep(0.35, 1.2, positionWorld.sub(cameraPosition).length()), hot = d.mul(heat).toVar(), col = mix(mix(vec3(1, 0.16, 0.015), vec3(1, 0.46, 0.09), smoothstep(0.10, 0.45, hot)), vec3(1, 0.83, 0.52), smoothstep(0.42, 0.95, hot));
    // The fourth channel selects a steady blue jet without another shader or draw call.
    const fire = mix(col, vec3(0.20, 0.38, 1), blue.mul(d.oneMinus()));
    const jet = mix(vec3(0.002, 0.030, 0.80), vec3(0.034, 0.36, 1), smoothstep(0.34, 0.88, hot));
    m.colorNode = vec4(mix(fire, jet, varying(b.w)).mul(d.pow(2.2)).mul(heat).mul(6.5).mul(near), 1); (m as unknown as { mrtNode: N }).mrtNode = freshMRT(step(0.34, d.mul(heat))); // only the bright core goes past the smoothing: taken raw, its faint rim would crackle
    this.balls = new Pool(plane, m, Math.max(BALLS * MOST, JET * MAX_PIPES)); this.balls.mesh.renderOrder = 14;
    // Light: one patch on the road, one on the bumper
    const lm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide }), flat = b.w; lm.positionNode = a.xyz.add(mix(right.mul(q.x).add(up.mul(q.y)), vec3(q.x, 0, q.y), flat).mul(a.w));
    const l = p.length().oneMinus().max(0).pow(2.2).mul(varying(b.x)); lm.colorNode = vec4(mix(vec3(1, 0.40, 0.11), vec3(0.005, 0.14, 0.94), varying(b.z)).mul(l), 1); (lm as unknown as { mrtNode: N }).mrtNode = noMotionMRT(); /* soft and wide: the smoothing follows it by itself, and the road keeps its motion blur */ this.light = new Pool(plane, lm, MOST * 2); this.light.mesh.renderOrder = 13; this.group.add(this.light.mesh, this.balls.mesh);
  }
  private R(): number { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  /** Where the shots of this car come from. */
  fit(pipes: [number, number, number][], exhaust = 0): void {
    this.jets = exhaust
      ? outlets(pipes, exhaust === 3).map(({ x, y, z }) => new THREE.Vector3(x, y, z - 0.093))
      : pipes.map(p => new THREE.Vector3(...p));
    this.pipe.copy(this.jets[0]);
    this.other = this.jets.find(p => p.x * this.pipe.x < 0) ?? null;
  }
  /** In step with the sound: `a` is how hard the shot was, 0-1. */
  bang(a: number): void { if (this.bursts.length >= MOST) this.bursts.shift(); this.bursts.push({ age: 0, life: 0.055 + 0.085 * a + 0.02 * this.R(), a, seed: this.R() * 40, other: !!this.other && this.R() < 0.5 }); }
  clear(): void { this.bursts.length = 0; }
  get count(): number { return this.bursts.length; }

  /** A continuous column attached to each outlet. Never enqueue bursts or smoke per frame. */
  private spray(dt: number, body: THREE.Matrix4, speed: number): void {
    this.phase = (this.phase + dt * 48) % (20 * Math.PI);
    const e = body.elements;
    let n = 0, k = 0;
    for (const pipe of this.jets) {
      const t = this.phase + pipe.x * 17;
      const len = 0.66 + Math.min(speed, 65) * 0.004 + 0.05 * Math.sin(t) + 0.04 * Math.sin(t * 1.7);
      const tip = this.origin.copy(pipe).applyMatrix4(body);
      for (let i = 0; i < JET; i++) {
        const f = i / (JET - 1), wave = Math.sin(t - f * 8);
        const p = this.point.copy(pipe);
        p.z -= len * f;
        p.y += f * f * (0.068 + 0.032 * wave);
        p.x += 0.024 * f * Math.sin(t * 1.3 - f * 7);
        p.applyMatrix4(body);
        const width = 0.065 + 0.043 * Math.sin(Math.PI * f) - 0.047 * f + 0.011 * wave;
        this.balls.put(n++, p.x, p.y, p.z, width, (0.86 - 0.63 * f) * (1 + 0.1 * wave), i * 0.22 + pipe.x, 0, 1);
      }
      this.light.put(k++, tip.x, tip.y, tip.z, 0.44, 0.44, 0, 1, 0);
      const x = tip.x - e[8] * len * 0.45, z = tip.z - e[10] * len * 0.45;
      this.light.put(k++, x, this.ground(x, z) + 0.045, z, 1.15, 0.34, 0, 1, 1);
    }
    this.balls.flush(n);
    this.light.flush(k);
  }

  update(dt: number, body: THREE.Matrix4, v: THREE.Vector3, nitrous = false): void {
    if (nitrous) {
      this.bursts.length = 0;
      this.spray(dt, body, v.length());
      return;
    }
    if (!this.bursts.length) {
      this.balls.flush(0);
      this.light.flush(0);
      return;
    }
    let n = 0, k = 0; const own = this.pipe.clone().applyMatrix4(body), far = this.other?.clone().applyMatrix4(body), e = body.elements, F = new THREE.Vector3(e[8], e[9], e[10]), Up = new THREE.Vector3(e[4], e[5], e[6]), L = new THREE.Vector3(e[0], e[1], e[2]), c = new THREE.Vector3(), speed = v.length();
    for (const q of this.bursts) {
      const tip = q.other && far ? far : own, fresh = q.age === 0, x = Math.min(1, q.age / q.life), glow = (x < 0.22 ? 0.55 + 0.45 * x / 0.22 : ((1 - x) / 0.78) ** 1.25) * (0.35 + 0.65 * q.a), len = (0.15 + 0.94 * q.a) * (0.45 + 0.55 * Math.min(1, x * 3.2)) * (1 + Math.min(0.35, speed * 0.008)), wide = 0.036 + 0.084 * q.a;
      // A jet that opens into a ball and curls up a little
      for (let i = 0; i < BALLS; i++) { const f = i / (BALLS - 1), w = Math.sin((0.16 + 0.80 * f) * Math.PI) ** 0.75, wob = Math.sin(q.seed * 3 + i * 2.4) * 0.05 * (0.3 + q.a); c.copy(tip).addScaledVector(F, -len * (f + x * 0.35)).addScaledVector(Up, len * f * f * 0.20 + wob * f).addScaledVector(L, (Math.cos(q.seed + i * 1.9) * 0.06 - 0.04) * f * (0.4 + q.a)); this.balls.put(n++, c.x, c.y, c.z, wide * (0.40 + 0.95 * w) * (0.8 + 0.5 * x), glow * (1.12 - 0.62 * f * (0.4 + x)), q.seed + i * 1.7, i < 2 ? 0.9 * (1 - x) : 0, 0); }
      c.copy(tip).addScaledVector(F, -0.05); this.light.put(k++, c.x, c.y, c.z, 0.26 + 0.34 * q.a, glow * 0.34 * q.a, 0, 0, 0); c.copy(tip).addScaledVector(F, -len * 0.6); this.light.put(k++, c.x, this.ground(c.x, c.z) + 0.045, c.z, 0.7 + 1.3 * q.a, glow * 0.30 * q.a, 0, 0, 1);
      if (fresh && q.a > 0.3) for (let i = 0; i < 1 + Math.round(q.a * 2); i++) this.smoke(tip.x - F.x * 0.3 * i, tip.y, tip.z - F.z * 0.3 * i, v.x * 0.45 - F.x * 2.5 + this.R() - 0.5, 0.5 + this.R() * 0.5, v.z * 0.45 - F.z * 2.5 + this.R() - 0.5, q.a);
      q.age += dt;
    }
    this.bursts = this.bursts.filter(q => q.age < q.life); this.balls.flush(n); this.light.flush(k);
  }
}
