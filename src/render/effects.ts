import * as THREE from 'three/webgpu';
import type { Vehicle } from '../physics/vehicle.ts';
import { DT } from '../physics/sim.ts';
import { KIND } from '../physics/surface.ts';
import { heightAt, mapUV, type N, noMotionMRT, RoughMaterial, skyAt, U, W } from './shared.ts';
import { lampLight } from './night.ts';
import { attribute, cameraPosition, cameraViewMatrix, float, Fn, mix, normalize, positionGeometry, positionWorld, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from './tsl.ts';
import { FEEL } from '../game/speedfeel.ts';
import { noiseAt } from './ground.ts';

/** Soft billowing puffs: four variants in one texture. Red = density, green = how much light reaches in from the top. */
function puffTexture(): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d')!, im = g.createImageData(S * 2, S * 2); let seed = 11; const R = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let q = 0; q < 4; q++) {
    const n = 46, bx = Array.from({ length: n }, () => { const a = R() * 6.283, r = Math.sqrt(R()) * 0.29; return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.05 + R() * 0.13 * (1 - r * 1.6)]; }), d = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (const [u, w, r] of bx) { const e = ((x / S - u) ** 2 + (y / S - w) ** 2) / (r * r); if (e < 4) v += Math.exp(-e * 1.7) * 0.42; } const ed = Math.hypot(x / S - 0.5, y / S - 0.5); d[y * S + x] = (1 - Math.exp(-v)) * Math.max(0, 1 - (ed / 0.49) ** 4); }
    for (let x = 0; x < S; x++) { let sh = 0; for (let y = 0; y < S; y++) { const v = d[y * S + x]; sh = sh * 0.975 + v * 0.028; const o = ((y + (q >> 1) * S) * S * 2 + x + (q & 1) * S) * 4; im.data[o] = v * 255; im.data[o + 1] = 255 * Math.exp(-sh * 1.25); im.data[o + 2] = 0; im.data[o + 3] = 255; } }
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.flipY = false; return t;
}

/** Drops what is over from a list, in place. */
function keep<T>(l: T[], f: (v: T) => boolean): void { let n = 0; for (let i = 0; i < l.length; i++) if (f(l[i])) l[n++] = l[i]; l.length = n; }

export class Pool {
  readonly mesh: THREE.Mesh; readonly a: THREE.InstancedBufferAttribute; readonly b: THREE.InstancedBufferAttribute; readonly geo: THREE.InstancedBufferGeometry; n = 0;
  constructor(base: THREE.BufferGeometry, mat: THREE.Material, readonly cap: number) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('ia', this.a); g.setAttribute('ib', this.b); g.instanceCount = 0; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  put(i: number, x: number, y: number, z: number, s: number, p: number, q: number, r: number, t: number): void { const a = this.a.array as Float32Array, b = this.b.array as Float32Array; i *= 4; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; b[i] = p; b[i + 1] = q; b[i + 2] = r; b[i + 3] = t; }
  static warm = false;
  flush(n: number): void { this.geo.instanceCount = Pool.warm ? Math.max(1, n) : n; this.mesh.visible = n > 0 || Pool.warm; if (n) for (const q of [this.a, this.b]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; } }
}

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; s0: number; s1: number; rot: number; vr: number; a: number; f: number; wet: number }
interface Leaf { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; s: number; r: number; vr: number; t: number }
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number }
interface Stone { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; s: number; r: number; vr: number; /** Snow or ice. */ white?: boolean }

export class Effects {
  readonly group = new THREE.Group(); private puffs: P[] = []; private stones: Stone[] = []; private leaves: Leaf[] = []; private sparks: Spark[] = []; private fire: Pool; private leafAcc = 0; private litter: Pool; private readonly maxLeaves = 300; /** Speed effects, 0..1. */ amount = 0; private dust: Pool; private rocks: Pool; private acc = [0, 0, 0, 0]; private sacc = [0, 0, 0, 0]; private seed = 3;
  /** Tyre marks: four ribbons one after the other in one mesh. */ private marks!: THREE.Mesh; private trail: { pos: Float32Array; col: Float32Array; from: number; head: number; last: THREE.Vector3 }[] = []; readonly maxPuffs = 640; private order = new Uint16Array(this.maxPuffs + 16); private away = new Uint16Array(this.maxPuffs + 16); private counts16 = new Uint16Array(514); readonly SEG = 360;
  /** Share of the clouds and of the small things that fly, 1 = all. */ clouds = 1; bits = 1;
  /** Wind carries the dust sideways between the trees. */
  drift = new THREE.Vector3(0.55, 0, 0.35);
  /** `sun`: share of the sun at a corner, where the graphics card can say that. */
  constructor(private ground: (x: number, z: number) => number, sun: ((p: N) => N) | null = null) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), a = attribute('ia', 'vec4'), b = attribute('ib', 'vec4'), q = positionGeometry.xy, c = b.x.cos(), s = b.x.sin(), r = vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)));
    const right = vec3(cameraViewMatrix[0].x, cameraViewMatrix[1].x, cameraViewMatrix[2].x), up = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y), corner = a.xyz.add(right.mul(r.x).add(up.mul(r.y).mul(0.74)).mul(a.w)); m.positionNode = corner;
    const f = varying(b.z), t = texture(puffTexture(), vec2(f.mod(2), f.div(2).floor()).add(vec2(uv().x, uv().y.oneMinus()).mul(0.984).add(0.008)).mul(0.5)), wet = varying(b.w), v = normalize(positionWorld.sub(cameraPosition)), cs = v.dot(U.sunDir), g = float(0.62), hg = float(1).sub(g.mul(g)).div(float(1).add(g.mul(g)).sub(g.mul(cs).mul(2)).pow(1.5)).mul(0.25);
    // Lit by the open sky and, against the sun, glowing through
    const pw = positionWorld, bil = noiseAt(vec2(pw.x.add(pw.z.mul(0.6)).mul(0.13), pw.y.mul(0.19).sub(U.time.mul(0.018)))).x, fine = noiseAt(vec2(pw.z.sub(pw.x.mul(0.7)).mul(0.41), pw.y.mul(0.52).sub(U.time.mul(0.05)))).y, puffy = bil.mul(0.65).add(fine.mul(0.35)).toVar();
    // Light and height above the ground are the same for a whole puff but for its corners, so only those ask
    const sky = varying(mix(texture(W.skyTex, mapUV(corner.xz)).level(0).r, float(0.9), U.town.x)), beam = sun ? varying(sun(corner)).mul(0.92).add(0.08) : sky.pow(1.6), high = varying(corner.y.sub(mix(heightAt(corner.xz), U.town.y, U.town.x))), body = mix(mix(U.dust, vec3(0.34, 0.30, 0.25), wet.min(1)), vec3(0.92, 0.95, 1.0), wet.sub(1).clamp(0, 1)), // dust, mud, snow and tyre smoke
    light = U.haze.mul(sky.mul(0.85).add(0.10)).mul(t.y.mul(0.50).add(0.50)).mul(puffy.mul(1.25).add(0.38)).add(U.sunColor.mul(beam).mul(hg.mul(1.25).add(0.30)).mul(t.y)).add(varying(lampLight(corner)).mul(puffy.mul(0.8).add(0.35))).add(U.townLight.mul(U.town.x).mul(puffy.mul(0.8).add(0.35)).mul(t.y.mul(0.5).add(0.5)));
    // Every puff is eaten away from its edge inwards by its own noise, so the cloud ends in wisps instead of a dome
    const own = vec2(uv().x.add(f.mul(0.31)), uv().y.add(varying(b.x).mul(0.17))), eat = noiseAt(own.mul(0.55)).x.mul(0.6).add(noiseAt(own.mul(1.7)).y.mul(0.4)), dens = smoothstep(0.0, 0.62, t.x.sub(eat.oneMinus().mul(0.62)).add(0.06));
    // Thin out in front of the lens, so a slide never hides the car from the chase camera
    const away = positionWorld.sub(cameraPosition).length().toVar(), near = smoothstep(1.2, 6.5, away).mul(0.96).add(0.04).mul(smoothstep(7, 14, away).mul(0.55).add(1)); /* and soft where it meets the ground, or every puff would end in a straight line there */ m.colorNode = vec4(body.mul(light), dens.mul(varying(b.y)).mul(near).mul(smoothstep(-0.05, 0.42, high)).mul(smoothstep(0.22, 0.72, puffy).mul(1.05).add(0.10))); m.fog = true; (m as unknown as { mrtNode: N }).mrtNode = noMotionMRT();
    const plane = new THREE.PlaneGeometry(1, 1); this.dust = new Pool(plane, m, this.maxPuffs); this.dust.mesh.renderOrder = 10; this.group.add(this.dust.mesh);
    const sm = Object.assign(new RoughMaterial(), { shine: 1 }); sm.roughnessNode = float(0.9); sm.positionNode = Fn(() => { const p = positionGeometry, an = b.x, y = p.y.mul(an.cos()).sub(p.z.mul(an.sin())), z = p.y.mul(an.sin()).add(p.z.mul(an.cos())); return vec3(p.x, y, z).mul(a.w).mul(vec3(1.25, 0.75, 1)).add(a.xyz); })(); sm.colorNode = vec4(vec3(0.20, 0.185, 0.16).mul(varying(b.y)), 1); sm.aoNode = skyAt(positionWorld.xz); this.rocks = new Pool(new THREE.IcosahedronGeometry(1, 0), sm, 260); this.rocks.mesh.receiveShadow = true; this.group.add(this.rocks.mesh);
    // Leaves, needles and grass whirled up behind the car: small tumbling flakes
    const lm = Object.assign(new RoughMaterial({ side: THREE.DoubleSide }), { shine: 1 }); lm.roughnessNode = float(0.85); lm.positionNode = Fn(() => { const p = positionGeometry, u = b.x, w = b.x.mul(0.73).add(b.y.mul(6.3)), y1 = p.y.mul(u.cos()), z1 = p.y.mul(u.sin()); return vec3(p.x.mul(w.cos()).add(z1.mul(w.sin())), y1, z1.mul(w.cos()).sub(p.x.mul(w.sin()))).mul(a.w).add(a.xyz); })(); const lt = varying(b.y); lm.colorNode = vec4(mix(mix(vec3(0.26, 0.17, 0.05), vec3(0.16, 0.075, 0.03), smoothstep(0.35, 0.45, lt)), vec3(0.10, 0.13, 0.04), smoothstep(0.70, 0.78, lt)), 1); lm.aoNode = skyAt(positionWorld.xz); const flake = new THREE.PlaneGeometry(1, 0.55, 2, 1); { const p = flake.attributes.position; for (let i = 0; i < p.count; i++) { p.setZ(i, Math.abs(p.getX(i)) * 0.35); if (Math.abs(p.getX(i)) > 0.4) p.setY(i, p.getY(i) * 0.25); } flake.computeVertexNormals(); } this.litter = new Pool(flake, lm, this.maxLeaves); this.group.add(this.litter.mesh);
    // Sparks where metal drags over stone or tarmac: short streaks along their own flight, white hot at first
    const fm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }), along = b.xyz, across = normalize(along.cross(a.xyz.sub(cameraPosition)).add(vec3(1e-5, 0, 0))), age = varying(a.w); fm.positionNode = a.xyz.add(along.mul(positionGeometry.y)).add(across.mul(positionGeometry.x).mul(float(0.009).add(cameraPosition.sub(a.xyz).length().mul(0.0011)))); fm.colorNode = vec4(mix(vec3(1.0, 0.26, 0.04), vec3(1.0, 0.80, 0.42), age).mul(age.mul(age)).mul(smoothstep(0.5, 0.1, uv().x.sub(0.5).abs())).mul(26), 1); fm.fog = false; (fm as unknown as { mrtNode: N }).mrtNode = noMotionMRT(); this.fire = new Pool(new THREE.PlaneGeometry(1, 1), fm, 320); this.fire.mesh.renderOrder = 11; this.group.add(this.fire.mesh);
    // Tyre marks: a ribbon behind each wheel that darkens and streaks the road
    const tm = Object.assign(new RoughMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), { shine: 1 }), k = attribute('mark', 'vec4'), kv = varying(k), n = noiseAt(vec2(kv.y.mul(0.8), kv.x.mul(0.4))), rib = smoothstep(0.05, 0.35, kv.x.abs().oneMinus()).mul(n.x.mul(1.1).add(0.25)); tm.colorNode = vec4(mix(mix(mix(vec3(0.105, 0.092, 0.072), vec3(0.060, 0.048, 0.034), kv.w.min(1)), vec3(0.016, 0.016, 0.017), kv.w.sub(1).clamp(0, 1)), vec3(0.42, 0.50, 0.59), kv.w.sub(2).clamp(0, 1)), rib.mul(kv.z).clamp(0, 0.85)); /* dust, mud, rubber, pressed snow */ tm.roughnessNode = mix(float(0.92), float(0.5), kv.w.min(1)); tm.aoNode = skyAt(positionWorld.xz); tm.normalNode = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    const S = this.SEG, g2 = new THREE.BufferGeometry(), all = new Float32Array(S * 24), col = new Float32Array(S * 32), idx: number[] = []; for (let i = 0; i < 4; i++) for (let j = 0, o = i * S * 2; j < S - 1; j++) idx.push(o + j * 2, o + j * 2 + 2, o + j * 2 + 1, o + j * 2 + 1, o + j * 2 + 2, o + j * 2 + 3);
    g2.setAttribute('position', new THREE.BufferAttribute(all, 3)); g2.setAttribute('mark', new THREE.BufferAttribute(col, 4)); g2.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(S * 24).map((_, q) => q % 3 === 1 ? 1 : 0), 3)); g2.setIndex(idx); this.marks = new THREE.Mesh(g2, tm); this.marks.frustumCulled = false; this.marks.receiveShadow = true; this.marks.renderOrder = 1; this.group.add(this.marks);
    for (let i = 0; i < 4; i++) this.trail.push({ pos: all.subarray(i * S * 6, (i + 1) * S * 6), col: col.subarray(i * S * 8, (i + 1) * S * 8), from: i * S * 2, head: 0, last: new THREE.Vector3(1e9, 0, 0) });
  }
  /** Points `at` (two of them) of a ribbon are new: only those go to the graphics card. */
  private inked(t: { from: number }, at: number): void { const g = this.marks.geometry.attributes, p = g.position as THREE.BufferAttribute, m = g.mark as THREE.BufferAttribute; p.addUpdateRange((t.from + at) * 3, 6); m.addUpdateRange((t.from + at) * 4, 8); p.needsUpdate = m.needsUpdate = true; }
  set warm(on: boolean) { Pool.warm = on; }
  private R(): number { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }

  clear(): void { this.puffs.length = this.stones.length = this.leaves.length = this.sparks.length = 0; for (const t of this.trail) { t.pos.fill(0); t.col.fill(0); t.last.set(1e9, 0, 0); } for (const k of ['position', 'mark']) { const a = this.marks.geometry.attributes[k] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, a.array.length); a.needsUpdate = true; } }

  /** Needles and twigs from a small tree that has just been hit. */
  shed(x: number, y: number, z: number, tall: number, vx: number, vz: number): void {
    const R = () => this.R(), n = Math.round((14 + tall * 9) * this.bits); for (let i = 0; i < n; i++) { if (this.leaves.length >= this.maxLeaves - 5) this.leaves.shift(); const twig = R() < 0.22, k = 0.25 + R() * 0.65, a = R() * 6.28, w = R() * 0.26 * tall; this.leaves.push({ x: x + Math.cos(a) * w, y: y + 0.25 + R() * tall * 0.75, z: z + Math.sin(a) * w, vx: vx * k + (R() - 0.5) * 6, vy: 1.2 + R() * 4.2, vz: vz * k + (R() - 0.5) * 6, age: 0, life: 1.0 + R() * 1.6, s: twig ? 0.07 + R() * 0.10 : 0.02 + R() * 0.035, r: R() * 6.28, vr: (R() - 0.5) * 30, t: twig ? 0.5 + R() * 0.15 : 0.74 + R() * 0.26 }); }
  }
  /** Sparks from a place, flying on with what made them. */
  strike(x: number, y: number, z: number, vx: number, vy: number, vz: number, n: number): void { const R = () => this.R(); n = Math.round(n * this.bits); for (let i = 0; i < n; i++) { if (this.sparks.length >= 318) this.sparks.shift(); const k = 0.35 + R() * 0.6; this.sparks.push({ x: x + (R() - 0.5) * 0.3, y: y + (R() - 0.5) * 0.12, z: z + (R() - 0.5) * 0.3, vx: vx * k + (R() - 0.5) * 5, vy: vy * k + 0.4 + R() * R() * 4.5, vz: vz * k + (R() - 0.5) * 5, age: 0, life: 0.22 + R() * R() * 0.75 }); } }
  /** The car has hit or scraped along something: stone and steel strike sparks, stone also gives off dust, snow flies. `side` -1 to 1, right is positive. */
  scrape(car: Vehicle, kind: string, side: number, speed: number, graze: number): void {
    const R = () => this.R(), F = car.F, sp = car.speed, along = (R() - 0.35) * 2.6, half = 0.84 * Math.sign(side || 1), x = car.px + F[0] * along - car.L[0] * half, z = car.pz + F[2] * along - car.L[2] * half, y = car.py + 0.05 + R() * 0.25;
    if ((kind === 'wall' || kind === 'rail' || kind === 'rock') && sp > 3) this.strike(x, y, z, car.vx, car.vy, car.vz, Math.round(Math.min(46, 4 + sp * (0.4 + graze) + speed * 3) * (kind === 'rail' ? 1 : 0.65)));
    if (kind === 'wall' || kind === 'rock' || kind === 'snow') for (let i = 0; i < Math.min(10, 2 + speed * 1.5) * this.clouds; i++) if (this.puffs.length < this.maxPuffs) this.puffs.push({ x, y: y + R() * 0.3, z, vx: car.vx * 0.3 + (R() - 0.5) * 2, vy: 0.6 + R() * (kind === 'snow' ? 3 : 1.2), vz: car.vz * 0.3 + (R() - 0.5) * 2, age: 0, life: 0.9 + R() * 1.4, s0: 0.35, s1: 1.1 + R() * 1.6, rot: R() * 6.28, vr: R() - 0.5, a: kind === 'snow' ? 0.8 : 0.36, f: Math.floor(R() * 4), wet: kind === 'snow' ? 2 : 0 });
  }
  /** A small dark puff, for the exhaust. */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, a: number): void { if (this.puffs.length < this.maxPuffs) this.puffs.push({ x, y, z, vx, vy, vz, age: 0, life: 0.7 + this.R() * 0.6, s0: 0.16, s1: 0.75 + 0.5 * a, rot: this.R() * 6.28, vr: this.R() - 0.5, a: 0.30 * a, f: Math.floor(this.R() * 4), wet: 1 }); }
  /** Called after every physics step. */
  emit(car: Vehicle): void {
    const R = () => this.R(), sp = car.speed;
    if (this.amount > 0 && car.wheels.some(w => w.contact)) {
      const off = car.wheels.filter(w => w.contact && w.ground.kind > 2 && w.ground.kind < KIND.asphalt).length / 4, bare = car.wheels.filter(w => w.ground.kind >= KIND.asphalt).length / 4; this.leafAcc += FEEL.leaves * this.bits * this.amount * (0.45 + 1.6 * off) * (1 - bare) * DT;
      while (this.leafAcc > 1) { this.leafAcc -= 1; if (this.leaves.length >= this.maxLeaves - 5) this.leaves.shift(); const w = car.wheels[2 + (R() < 0.5 ? 0 : 1)], k = 0.42 + R() * 0.3; this.leaves.push({ x: w.px + (R() - 0.5) * 0.9 - car.F[0] * 0.5, y: w.py + 0.08 + R() * 0.25, z: w.pz + (R() - 0.5) * 0.9 - car.F[2] * 0.5, vx: car.vx * k + (R() - 0.5) * 3.2, vy: 1.4 + R() * 2.6, vz: car.vz * k + (R() - 0.5) * 3.2, age: 0, life: 1.3 + R() * 1.3, s: off > 0.2 && R() < 0.6 ? 0.025 + R() * 0.035 : 0.018 + R() * 0.030, r: R() * 6.28, vr: (R() - 0.5) * 26, t: off > 0.2 ? 0.45 + R() * 0.55 : R() * 0.8 }); }
    }
    // Hard on the bump stops on a road that does not give: the sump guard touches
    if (sp > 14) for (const w of car.wheels) if (w.contact && w.comp > 0.118 && w.compVel > 0.7 && w.ground.kind === KIND.asphalt) this.strike(car.px + car.F[0] * 0.6, w.py + 0.05, car.pz + car.F[2] * 0.6, car.vx, 0, car.vz, 5);
    for (let i = 0; i < 4; i++) {
      const w = car.wheels[i]; if (!w.contact) { this.trail[i].last.set(1e9, 0, 0); continue; }
      if (w.ground.kind >= KIND.asphalt) { this.winter(car, i); continue; }
      const g = w.ground, wet = g.kind === 2 ? 1 : 0, slip = w.force.slipSpeed, dry = Math.min(1, 0.30 + g.loose) * (1 - wet * 0.85), rear = i > 1 ? 1 : 0.55, rate = dry * rear * (Math.min(1, sp / 24) * 40 + Math.min(1, slip / 9) * 60 + (sp > 6 ? 6 : 0));
      this.acc[i] += rate * this.clouds * DT;
      while (this.acc[i] > 1) {
        this.acc[i] -= 1; if (this.puffs.length >= this.maxPuffs) this.puffs.shift(); const h = Math.min(1, slip / 10), k = 0.10 + 0.14 * R(), up = 0.35 + R() * (0.55 + h * 0.9), arid = U.parched.value as number; // after a summer without rain a car drags a cloud behind it
        this.puffs.push({ x: w.px + (R() - 0.5) * 0.35 - car.F[0] * 0.25, y: w.py + 0.14 + R() * 0.12, z: w.pz + (R() - 0.5) * 0.35 - car.F[2] * 0.25, vx: car.vx * k + w.slipX * -0.16 + (R() - 0.5) * 1.5, vy: up, vz: car.vz * k + w.slipZ * -0.16 + (R() - 0.5) * 1.5, age: 0, life: (2.6 + R() * 3.4) * (1 + 0.35 * arid), s0: 0.60 + R() * 0.45, s1: (2.0 + R() * R() * 3.4 + h * 0.8) * (1 + 0.45 * arid), rot: R() * 6.28, vr: (R() - 0.5) * 0.7, a: Math.min(0.95, (0.42 + 0.40 * R()) * (0.66 + 0.34 * h) * dry * (0.45 + 0.55 * Math.min(1, sp / 18)) * (1 + 0.4 * arid)), f: Math.floor(R() * 4), wet });
      }
      this.sacc[i] += g.loose * (Math.min(1, slip / 8) * 40 + (sp > 12 ? 3 : 0)) * this.bits * DT;
      while (this.sacc[i] > 1) { this.sacc[i] -= 1; if (this.stones.length > 250) this.stones.shift(); const v = 1.5 + slip * 0.55 * R() + sp * 0.12, l = Math.hypot(w.slipX, w.slipZ) || 1; this.stones.push({ x: w.px, y: w.py + 0.05, z: w.pz, vx: car.vx * 0.35 - w.slipX / l * v + (R() - 0.5) * 2.4, vy: 1.2 + R() * (1.6 + slip * 0.22), vz: car.vz * 0.35 - w.slipZ / l * v + (R() - 0.5) * 2.4, age: 0, s: 0.005 + R() ** 3 * 0.015, r: R() * 6, vr: (R() - 0.5) * 40 }); }
      // Tyre mark
      const t = this.trail[i], d = Math.hypot(w.px - t.last.x, w.pz - t.last.z);
      if (d > 0.22) {
        const fresh = d > 3, dx = fresh ? car.F[0] : (w.px - t.last.x) / d, dz = fresh ? car.F[2] : (w.pz - t.last.z) / d, half = 0.095 + Math.min(0.05, slip * 0.006), h = t.head, S = this.SEG, str = g.kind > 2 ? 0.25 : Math.min(1, 0.16 + slip * 0.10) * (0.55 + 0.45 * g.loose), lx = dz * half, lz = -dx * half, y = 0.022;
        const set = (j: number, sd: number, k: number) => { const q = (j * 2 + (sd > 0 ? 0 : 1)); t.pos[q * 3] = w.px + lx * sd; t.pos[q * 3 + 1] = this.ground(w.px + lx * sd, w.pz + lz * sd) + y; t.pos[q * 3 + 2] = w.pz + lz * sd; t.col[q * 4] = sd; t.col[q * 4 + 1] = (t.col[(((j + S - 1) % S) * 2) * 4 + 1] || 0) % 4000 + d % 3; t.col[q * 4 + 2] = k; t.col[q * 4 + 3] = wet; };
        set(h, 1, fresh ? 0 : str); set(h, -1, fresh ? 0 : str); const nx = (h + 1) % S; for (const q of [nx * 2, nx * 2 + 1]) { t.pos[q * 3] = w.px; t.pos[q * 3 + 1] = w.py; t.pos[q * 3 + 2] = w.pz; t.col[q * 4 + 2] = 0; } t.head = nx; t.last.set(w.px, 0, w.pz); this.inked(t, h * 2); this.inked(t, nx * 2);
      }
    }
  }

  /** On the mountain: smoke from sliding tyres on tarmac, splinters from ice, clouds and lumps from snow. */
  private winter(car: Vehicle, i: number): void {
    const R = () => this.R(), w = car.wheels[i], g = w.ground, slip = w.force.slipSpeed, sp = car.speed, k = g.kind, soft = k === KIND.snow || k === KIND.deep, rear = i > 1 ? 1 : 0.55, F = car.F;
    this.acc[i] += (soft ? rear * (Math.min(1, sp / 24) * (k === KIND.deep ? 70 : 34) + Math.min(1, slip / 9) * 60) : k === KIND.ice ? Math.max(0, Math.min(1, (slip - 2) / 8)) * 14 : k === KIND.rock ? 0 : Math.max(0, Math.min(1, (slip - 4.5) / 9)) * 46) * this.clouds * DT;
    while (this.acc[i] > 1) { this.acc[i] -= 1; if (this.puffs.length >= this.maxPuffs) this.puffs.shift(); const h = Math.min(1, slip / 10), q = 0.10 + 0.16 * R(), smoke = !soft && k !== KIND.ice; this.puffs.push({ x: w.px + (R() - 0.5) * 0.32 - F[0] * 0.25, y: w.py + 0.10 + R() * 0.12, z: w.pz + (R() - 0.5) * 0.32 - F[2] * 0.25, vx: car.vx * q + w.slipX * -0.18 + (R() - 0.5) * 1.3, vy: smoke ? 0.5 + R() * 0.6 : 0.5 + R() * (0.8 + h * 1.6), vz: car.vz * q + w.slipZ * -0.18 + (R() - 0.5) * 1.3, age: 0, life: smoke ? 1.3 + R() * 1.6 : soft ? 0.9 + R() * 1.5 : 0.5 + R() * 0.5, s0: smoke ? 0.35 + R() * 0.2 : 0.45 + R() * 0.4, s1: smoke ? 1.5 + R() * 1.6 : 1.4 + R() * 1.7, rot: R() * 6.28, vr: (R() - 0.5) * 0.7, a: smoke ? 0.10 + 0.22 * h : soft ? 0.34 + 0.40 * R() : 0.20, f: Math.floor(R() * 4), wet: 2 }); }
    this.sacc[i] += (soft ? Math.min(1, slip / 7) * 46 + (sp > 10 ? (k === KIND.deep ? 22 : 5) : 0) : k === KIND.ice ? Math.min(1, slip / 9) * 7 : k === KIND.rock ? Math.min(1, slip / 8) * 22 : 0) * this.bits * DT;
    while (this.sacc[i] > 1) { this.sacc[i] -= 1; if (this.stones.length > 250) this.stones.shift(); const v = 1.2 + slip * 0.5 * R() + sp * 0.10, l = Math.hypot(w.slipX, w.slipZ) || 1, white = k !== KIND.rock; this.stones.push({ x: w.px, y: w.py + 0.05, z: w.pz, vx: car.vx * 0.35 - w.slipX / l * v + (R() - 0.5) * 2.2, vy: 1.1 + R() * (1.5 + slip * 0.2), vz: car.vz * 0.35 - w.slipZ / l * v + (R() - 0.5) * 2.2, age: 0, s: (white ? 0.008 : 0.005) + R() ** 3 * (white ? 0.034 : 0.018), r: R() * 6.28, vr: (R() - 0.5) * 30, white }); }
    // Black lines from locked and spinning wheels on tarmac, pressed tracks in snow, scratches in ice
    const t = this.trail[i], d = Math.hypot(w.px - t.last.x, w.pz - t.last.z); if (d <= 0.22) return; const fresh = d > 3, dx = fresh ? F[0] : (w.px - t.last.x) / d, dz = fresh ? F[2] : (w.pz - t.last.z) / d, half = 0.09 + Math.min(0.03, slip * 0.003), h = t.head, S = this.SEG, str = soft ? 0.30 + Math.min(0.25, slip * 0.04) : k === KIND.ice ? Math.min(0.12, slip * 0.012) : Math.max(0, Math.min(0.85, (slip - 2.5) * 0.13)), lx = dz * half, lz = -dx * half;
    for (const sd of [1, -1]) { const q = h * 2 + (sd > 0 ? 0 : 1); t.pos[q * 3] = w.px + lx * sd; t.pos[q * 3 + 1] = this.ground(w.px + lx * sd, w.pz + lz * sd) + 0.018; t.pos[q * 3 + 2] = w.pz + lz * sd; t.col[q * 4] = sd; t.col[q * 4 + 1] = (t.col[(((h + S - 1) % S) * 2) * 4 + 1] || 0) % 4000 + d % 3; t.col[q * 4 + 2] = fresh ? 0 : str; t.col[q * 4 + 3] = soft ? 3 : 2; }
    const nx = (h + 1) % S; for (const q of [nx * 2, nx * 2 + 1]) { t.pos[q * 3] = w.px; t.pos[q * 3 + 1] = w.py; t.pos[q * 3 + 2] = w.pz; t.col[q * 4 + 2] = 0; } t.head = nx; t.last.set(w.px, 0, w.pz); this.inked(t, h * 2); this.inked(t, nx * 2);
  }

  update(dt: number, cam: THREE.Vector3): void {
    const D = this.drift, k = Math.exp(-dt * 1.7), sink = Math.exp(-dt * 1.3), far = this.away; let n = 0;
    for (const p of this.puffs) {
      p.age += dt; p.vx = D.x + (p.vx - D.x) * k; p.vz = D.z + (p.vz - D.z) * k; p.vy = 0.04 + (p.vy - 0.04) * sink; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt * Math.exp(-p.age);
    }
    keep(this.puffs, p => p.age < p.life); const m = this.puffs.length, o = this.order, C = this.counts16.fill(0); // from far to near, by counting how many lie in each of 512 rings of 25 cm
    for (let i = 0; i < m; i++) { const p = this.puffs[i], x = p.x - cam.x, y = p.y - cam.y, z = p.z - cam.z, r = 511 - Math.min(511, Math.sqrt(x * x + y * y + z * z) * 4 | 0); far[i] = r; C[r + 1]++; } for (let r = 1; r < 513; r++) C[r] += C[r - 1]; for (let i = 0; i < m; i++) o[C[far[i]]++] = i;
    for (let j = 0; j < m; j++) { const p = this.puffs[o[j]], t = p.age / p.life, s = p.s0 + (p.s1 - p.s0) * (1 - Math.exp(-p.age * 1.7)), al = p.a * Math.min(1, p.age * 9) * (1 - t) ** 2.1; this.dust.put(n++, p.x, p.y + s * 0.08, p.z, s, p.rot, al, p.f, p.wet); } this.dust.flush(n); n = 0;
    for (const q of this.stones) { q.age += dt; q.vy -= 9.81 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.r += q.vr * dt; if (q.vy < 0) { const h = this.ground(q.x, q.z) + q.s * 0.6; if (q.y < h) { q.y = h; q.vy *= -0.32; q.vx *= 0.55; q.vz *= 0.55; q.vr *= 0.5; } } }
    keep(this.stones, q => q.age < 2.2); for (const q of this.stones) this.rocks.put(n++, q.x, q.y, q.z, q.s, q.r, q.white ? 4.2 : 0.7 + (q.s * 731 % 0.6), 0, 0); this.rocks.flush(n); n = 0;
    // Flakes slow down quickly and then flutter to the ground
    for (const q of this.leaves) { q.age += dt; const h = Math.exp(-dt * 2.4); q.vx = D.x + (q.vx - D.x) * h; q.vz = D.z + (q.vz - D.z) * h; q.vy += (-9.81 - q.vy * 7) * dt; const fl = Math.min(1, q.age * 2) * 0.7; q.x += (q.vx + Math.sin(q.age * 9 + q.r) * fl) * dt; q.y += q.vy * dt; q.z += (q.vz + Math.cos(q.age * 8 + q.t * 9) * fl) * dt; q.r += q.vr * dt * Math.exp(-q.age * 0.6); const g = this.ground(q.x, q.z) + 0.012; if (q.y < g) { q.y = g; q.vx *= 0.8; q.vz *= 0.8; q.vy = 0; q.vr *= 0.7; } }
    for (const q of this.sparks) { q.age += dt; const h = Math.exp(-dt * 1.4); q.vx *= h; q.vz *= h; q.vy -= 9.81 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const g = this.ground(q.x, q.z) + 0.015; if (q.y < g) { q.y = g; q.vy *= -0.42; q.vx *= 0.75; q.vz *= 0.75; } } keep(this.sparks, q => q.age < q.life); let f = 0; for (const q of this.sparks) this.fire.put(f++, q.x, q.y, q.z, 1 - q.age / q.life, q.vx * 0.022, q.vy * 0.022, q.vz * 0.022, 0); this.fire.flush(f);
    keep(this.leaves, q => q.age < q.life); for (const q of this.leaves) this.litter.put(n++, q.x, q.y, q.z, q.s * Math.min(1, (q.life - q.age) * 5), q.r, q.t, 0, 0); this.litter.flush(n);
  }
  get counts(): { puffs: number; stones: number; leaves: number } { return { puffs: this.puffs.length, stones: this.stones.length, leaves: this.leaves.length }; }
}
export type { N };
