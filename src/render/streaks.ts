import * as THREE from 'three/webgpu';
import { FEEL } from '../game/speedfeel.ts';
import { rng } from '../game/layout.ts';
import { type N, noMotionMRT, skyAt, U } from './shared.ts';
import { lampLight } from './night.ts';
import { attribute, cameraPosition, cross, Fn, mix, normalize, positionGeometry, positionWorld, smoothstep, step, uniform, varying, vec3, vec4 } from './tsl.ts';

const LAMPS = 4, SEG = 22, KEEP = 64, SPECKS = 900, BOX = [46, 7.5, 46];

/** What speed leaves in the air: light trails behind the tail lamps, and specks of dust and needles rushing past the lens. */
export class Streaks {
  readonly group = new THREE.Group(); private ribbon: THREE.Mesh; private pos: Float32Array; private lamps: THREE.Vector3[] = []; private past: { p: THREE.Vector3[] }[] = []; private power = uniform(0); private hot = uniform(0);
  private specks: THREE.Mesh; private corner = uniform(new THREE.Vector3()); private rel = uniform(new THREE.Vector3(0, 0, 1)); private show = uniform(0); /** Snowfall, 0-1, and how far wind and weight have carried everything in the air so far. */ private fall = uniform(0); private drift = uniform(new THREE.Vector3()); snow = 0; private eye = new THREE.Vector3(); private v = new THREE.Vector3(); warm = false;

  /** Share of the specks and flakes that is drawn. */ set many(v: number) { this.some = Math.round(SPECKS * v); (this.specks.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.max(1, this.some); } private some = SPECKS;
  /** Rear lamps of the car on show. Up to four leave a trail. */
  setLamps(l: THREE.Vector3[]): void { this.lamps = l.slice(0, LAMPS); this.past.length = 0; this.pos.fill(0); }
  constructor() {
    const n = LAMPS, g = new THREE.BufferGeometry(), pos = this.pos = new Float32Array(n * SEG * 6), at = new Float32Array(n * SEG * 4), idx: number[] = [];
    for (let l = 0; l < n; l++) for (let i = 0; i < SEG; i++) { const o = (l * SEG + i) * 2; at.set([i / (SEG - 1), -1, i / (SEG - 1), 1], o * 2); if (i < SEG - 1) idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('along', new THREE.BufferAttribute(at, 2)); g.setIndex(idx);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false }), a = varying(attribute('along', 'vec2')) as N, t = a.x, across = a.y.mul(a.y).oneMinus().max(0);
    // Bright at the lamp, thinning out backwards, a hotter thread in the middle. Gone before it reaches the lens
    const fall = t.mul(-3.4).exp().mul(smoothstep(1.0, 0.55, t)), thread = across.pow(9), near = smoothstep(0.7, 2.4, positionWorld.sub(cameraPosition).length()); m.colorNode = vec4(mix(vec3(1, 0.022, 0.010), vec3(1, 0.13, 0.055), thread.mul(this.hot)).mul(across.pow(3).mul(0.42).add(thread.mul(0.38))).mul(fall).mul(near).mul(this.power), 1); (m as unknown as { mrtNode: N }).mrtNode = noMotionMRT();
    this.ribbon = new THREE.Mesh(g, m); this.ribbon.frustumCulled = false; this.ribbon.renderOrder = 12; this.ribbon.visible = false; this.group.add(this.ribbon);
    // Specks hang still in the world. A box of them travels with the camera, and what leaves it at the back comes in again at the front
    const R = rng(31), seed = new Float32Array(SPECKS * 4).map(() => R()), q = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1); q.index = plane.index; q.setAttribute('position', plane.attributes.position); q.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); q.instanceCount = SPECKS;
    const sm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), s = attribute('seed', 'vec4') as N, box = vec3(...BOX as [number, number, number]);
    const centre: N = s.xyz.add(this.drift.add(vec3(s.w.mul(40).add(U.time.mul(0.9)).sin(), 0, s.w.mul(77).add(U.time.mul(0.7)).cos()).mul(this.fall.mul(0.35))).div(box)).sub(this.corner.div(box)).fract().mul(box).add(this.corner);
    sm.positionNode = Fn(() => { const c = centre.toVar(), to = normalize(cameraPosition.sub(c)), l = this.rel.length().max(0.001).toVar(), ax = this.rel.div(l).toVar(), sd = normalize(cross(ax, to)); return c.add(ax.mul(positionGeometry.y.mul(l.mul(0.007).mul(s.w.add(0.5)).add(this.fall.mul(0.012).add(0.012))))).add(sd.mul(positionGeometry.x.mul(s.w.mul(0.007).add(0.005)).mul(this.fall.mul(1.5).add(1)))); })();
    const d = varying(centre.sub(cameraPosition).length()) as N, w = varying(s.w) as N, needle = step(0.72, w).mul(this.fall.oneMinus()), lit = skyAt(varying(centre.xz)).mul(0.9).add(0.1), pg = varying(positionGeometry.xy) as N, soft = pg.y.abs().mul(2).oneMinus().max(0).pow(0.7).mul(pg.x.abs().mul(2).oneMinus().max(0));
    sm.colorNode = vec4(mix(U.haze.mul(this.fall.mul(0.75).add(1.15)).add(U.sunColor.mul(this.fall.mul(0.25).add(0.10))).add(lampLight(positionWorld).mul(0.9)), vec3(0.085, 0.060, 0.026).mul(U.haze), needle).mul(lit), soft.mul(this.show).mul(smoothstep(1.6, 4.0, d)).mul(smoothstep(23, 12, d)).mul(needle.mul(0.6).add(w.mul(0.9)).add(0.25)).clamp(0, 0.85)); (sm as unknown as { mrtNode: N }).mrtNode = noMotionMRT();
    this.specks = new THREE.Mesh(q, sm); this.specks.frustumCulled = false; this.specks.renderOrder = 11; this.specks.visible = false; this.group.add(this.specks);
  }

  /** `amount`: speed effects 0..1, `trails`: whether this camera sees them. */
  update(dt: number, cam: THREE.Camera, body: THREE.Matrix4, speed: number, amount: number, brake: number, trails: boolean): void {
    // Where the lamps were
    const now = this.lamps.map(l => l.clone().applyMatrix4(body)), last = this.past[0]; if (last && last.p[0].distanceTo(now[0]) > 6) this.past.length = 0; this.past.unshift({ p: now }); if (this.past.length > KEEP) this.past.pop();
    const on = trails && amount > 0.004 && this.past.length > 3, len = Math.min(FEEL.trailMax, FEEL.trail * speed) * (0.35 + 0.65 * amount); this.ribbon.visible = on || this.warm; this.hot.value += (brake - this.hot.value) * Math.min(1, dt * 14); this.power.value = on ? Math.min(1, amount * 1.7) * U.lamps.value * (0.22 + 0.6 * this.hot.value) : 0;
    if (on) { const eye = cam.position, P = this.pos, side = new THREE.Vector3(), c = new THREE.Vector3(), tan = new THREE.Vector3(), to = new THREE.Vector3();
      this.lamps.forEach((_, l) => {
        let k = 0, gone = 0, seg = this.past[0].p[l].distanceTo(this.past[1].p[l]);
        for (let i = 0; i < SEG; i++) {
          const want = len * (i / (SEG - 1)) ** 1.25; while (want > gone + seg && k < this.past.length - 2) { gone += seg; k++; seg = this.past[k].p[l].distanceTo(this.past[k + 1].p[l]); }
          const a = this.past[k].p[l], b = this.past[k + 1].p[l], f = seg > 1e-5 ? Math.min(1, (want - gone) / seg) : 0; c.lerpVectors(a, b, f); tan.subVectors(a, b); if (tan.lengthSq() < 1e-8) tan.set(0, 0, 1); side.crossVectors(tan, to.subVectors(eye, c)).normalize().multiplyScalar(0.082 - 0.030 * (i / (SEG - 1)));
          const o = (l * SEG + i) * 6; P[o] = c.x - side.x; P[o + 1] = c.y - side.y; P[o + 2] = c.z - side.z; P[o + 3] = c.x + side.x; P[o + 4] = c.y + side.y; P[o + 5] = c.z + side.z;
        }
      }); this.ribbon.geometry.attributes.position.needsUpdate = true; }
    // Specks stretch along the camera's own movement
    const e = cam.position, move = this.v.subVectors(e, this.eye).divideScalar(Math.max(dt, 1e-3)); if (move.length() < 90) this.rel.value.lerp(move, Math.min(1, dt * 20)); this.eye.copy(e); const z = cam.matrixWorld.elements, fx = -z[8], fz = -z[10], fl = Math.hypot(fx, fz) || 1;
    this.corner.value.set(e.x + fx / fl * 13 - BOX[0] / 2, e.y - 2.6, e.z + fz / fl * 13 - BOX[2] / 2); this.fall.value += (this.snow - this.fall.value) * Math.min(1, dt * 0.7); const f = this.fall.value; this.drift.value.x += (0.55 + 0.4 * f) * dt; this.drift.value.y += (0.05 - 1.5 * f) * dt; this.drift.value.z += (0.35 + 0.3 * f) * dt; this.show.value = Math.max(FEEL.specks * amount * (1 - f), f * 0.8); this.specks.visible = this.show.value > 0.004 && this.some > 0 || this.warm;
  }
}
