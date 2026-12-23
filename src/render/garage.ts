import * as THREE from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { BASE, tex } from './assets.ts';
import { noiseAt } from './ground.ts';
import { carShade, type N, U } from './shared.ts';
import { attribute, cameraPosition, float, Fn, mix, normalize, positionWorld, reflector, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4 } from './tsl.ts';

/** Where the camera stands on each screen: angle around the car from its nose (degrees, positive to its left), height, distance, what it looks at, and how far the car moves aside for the text. */
export interface Angle { turn: number; lift: number; far: number; at: [number, number, number]; fov: number; aside: number }
export const ANGLES: Record<string, Angle> = {
  title: { turn: 24, lift: 4, far: 6.9, at: [0, 0.30, 0], fov: 40, aside: 0 }, home: { turn: 27, lift: 5, far: 6.9, at: [0, 0.98, 0], fov: 38, aside: 1.55 },
  stages: { turn: -34, lift: 9, far: 8.6, at: [0, 0.4, 0], fov: 42, aside: 0 }, car: { turn: 62, lift: 5, far: 6.6, at: [0, 0.78, -0.1], fov: 36, aside: 1.55 },
  music: { turn: 212, lift: 6, far: 6.4, at: [0, 0.8, 0], fov: 38, aside: 1.7 }, options: { turn: 52, lift: 1.5, far: 3.5, at: [0.7, 0.42, 1.25], fov: 36, aside: 1.0 },
  controls: { turn: -128, lift: 10, far: 7.0, at: [0, 0.6, 0], fov: 40, aside: 1.9 }, credits: { turn: 3, lift: 4, far: 8.0, at: [0, 1.55, -1], fov: 40, aside: 0 }, loading: { turn: 8, lift: 1.5, far: 4.6, at: [0, 0.75, 0], fov: 34, aside: 0 },
};

/**
 * The home screen's garage. Its light was computed beforehand (tools/blender/garage.py), one set for the cold tubes and one for the amber
 * lamps, so it costs next to nothing to draw and both can be switched. Only the car and the wet floor are worked out live.
 */
export class Garage {
  readonly scene = new THREE.Scene(); /** How bright each group is, 0-1. */ readonly cold = uniform(0); readonly warm = uniform(0);
  private angle: Angle = { ...ANGLES.title }; private want: Angle = ANGLES.title; private speed = 1.6; private t = 0; private on = 0; /** The player's own turn of the car, radians, and how far they came closer. */ private spin = 0; private tip = 0; free = false;
  private at = new THREE.Vector3(); private side = new THREE.Vector3(); private maps: THREE.Texture[] = [];

  async load(renderer: THREE.WebGPURenderer): Promise<void> {
    const info = await (await fetch(BASE + 'garage/garage.json')).json() as Record<string, { vertices: number; triangles: number; at: number; min: number[]; max: number[]; colors?: number[][]; cold?: number; warm?: number }> & { scale: Record<string, number> };
    const map = (n: string) => tex(`garage/${n}.webp`, true, false), [bin, hallColor, propColor, hc, hw, pc, pw, fc, fw, sky, floor, floorN] = await Promise.all([fetch(BASE + 'garage/garage.bin').then(r => r.arrayBuffer()), map('color_hall'), map('color_props'), map('hall_cold'), map('hall_warm'), map('props_cold'), map('props_warm'), map('floor_cold'), map('floor_warm'), new HDRLoader().setDataType(THREE.HalfFloatType).loadAsync(BASE + 'garage/sky.hdr'), tex('garage/concrete.webp', true), tex('garage/concrete_n.webp', false)]);
    const env = (new THREE.PMREMGenerator(renderer as never) as unknown as { fromEquirectangular(t: THREE.Texture): THREE.RenderTarget }).fromEquirectangular(sky).texture; this.scene.userData.hall = { map: env, gain: this.cold.mul(1.15).add(this.warm.mul(0.70)) }; sky.dispose();
    this.maps = [hallColor, propColor, hc, hw, pc, pw, fc, fw, floor, floorN];
    const lit = (cold: THREE.Texture, warm: THREE.Texture, a: number, b: number, at: N): N => texture(cold, at).xyz.mul(this.cold.mul(a)).add(texture(warm, at).xyz.mul(this.warm.mul(b)));
    const part = (name: string, m: THREE.Material): THREE.Mesh => {
      const q = info[name], n = q.vertices, g = new THREE.BufferGeometry(), size = q.max.map((v, i) => v - q.min[i]), pos = new Uint16Array(bin, q.at, n * 3), o = q.at + Math.ceil(n * 6 / 4) * 4, second = new Uint16Array(bin, o, n * 2), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = q.min[i % 3] + pos[i] / 65535 * size[i % 3];
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); if (q.colors) { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(q.colors[second[i * 2]], i * 3); g.setAttribute('glow', new THREE.BufferAttribute(c, 3)); } else if (q.cold) for (const k of ['cold', 'warm'] as const) g.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(bin, q[k], n * 4), 4, true)); else g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(second, v => v / 65535), 2));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, o + n * 4, q.triangles * 3), 1)); const mesh = new THREE.Mesh(g, m); mesh.name = name; mesh.matrixAutoUpdate = false; this.scene.add(mesh); return mesh;
    };
    const S = info.scale, at = vec2(uv().x, uv().y.oneMinus()), plain = (c: N): THREE.MeshBasicNodeMaterial => { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }); m.colorNode = vec4(this.haze(c), 1); return m; };
    part('hall', plain(texture(hallColor, at).xyz.mul(S.color_hall).mul(lit(hc, hw, S.hall_cold, S.hall_warm, at)))); part('props', plain(texture(propColor, at).xyz.mul(S.color_props).mul(lit(pc, pw, S.props_cold, S.props_warm, at))));
    const pt = (k: string): N => attribute(k, 'vec4').xyz.pow(2); part('dense', plain(varying(pt('cold').mul(this.cold.mul(S.dense_cold)).add(pt('warm').mul(this.warm.mul(S.dense_warm))))));
    part('glow_cold', plain(attribute('glow', 'vec3').mul(this.cold))); part('glow_warm', plain(attribute('glow', 'vec3').mul(this.warm)));
    // Wet concrete: puddles are mirrors, damp patches smear what they show, dry concrete hardly shines
    const p = positionWorld.xz, wide = noiseAt(p.mul(0.045)).x, fine = noiseAt(p.mul(0.31)).y, wet = smoothstep(0.42, 0.66, wide.mul(0.72).add(fine.mul(0.28))).toVar(), tile = p.mul(1 / 2.6), rough = texture(floorN, tile).toVar(), bump = rough.xy.sub(0.5).toVar();
    const R = reflector({ resolutionScale: 0.6, generateMipmaps: true, bounces: false }); R.target.rotateX(-Math.PI / 2); this.scene.add(R.target); const base = R.uvNode;
    const mirror = Fn(() => { const shift = bump.mul(mix(float(0.05), float(0.008), wet)), blur = mix(float(3.6), float(0.5), wet); let s: N = vec3(0); for (const [x, y] of [[0, 0], [0.004, 0.011], [-0.004, -0.011], [0.005, -0.006], [-0.005, 0.006]]) s = s.add(R.sample(base.add(shift).add(vec2(x, y).mul(wet.oneMinus().mul(1.4).add(0.15)))).level(blur).xyz); return s.div(5); })();
    const look = normalize(cameraPosition.sub(positionWorld)), f = float(1).sub(look.y.max(0)).pow(5).mul(0.94).add(0.05), light = lit(fc, fw, S.floor_cold, S.floor_warm, at).mul(carShade(positionWorld).mul(0.35).add(0.65));
    // Yellow and black border around the car's place, worn by tyres
    const d = vec2(p.x.abs().sub(1.72), p.y.abs().sub(2.95)), edge = d.x.max(d.y), line = smoothstep(0.012, 0.0, edge.abs().sub(0.055)), stripe = smoothstep(0.48, 0.52, p.x.add(p.y).mul(2.6).fract()), worn = smoothstep(0.30, 0.52, noiseAt(p.mul(0.52)).z.mul(0.6).add(rough.z.mul(0.5)));
    const stone = mix(texture(floor, tile).xyz.mul(0.62), mix(vec3(0.012), vec3(0.50, 0.29, 0.02), stripe), line.mul(worn)).mul(mix(float(1), float(0.55), wet)); part('floor', plain(stone.mul(light).add(mirror.mul(f).mul(mix(float(0.55), float(1.15), wet)))));
    this.beams(); this.dust();
  }
  /** Air: a little blue haze towards the far walls. */
  private haze(c: N): N { const far = positionWorld.sub(cameraPosition).length(); return mix(c, vec3(0.020, 0.030, 0.045).mul(this.cold).add(vec3(0.040, 0.020, 0.006).mul(this.warm)), smoothstep(5, 26, far).mul(0.42)); }
  /** Light hanging in the air in front of the work lamps. */
  private beams(): void {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), v = uv().y, n = noiseAt(vec2(positionWorld.x.add(positionWorld.z).mul(0.10).add(U.time.mul(0.004)), positionWorld.y.mul(0.13).sub(U.time.mul(0.006)))).x; m.colorNode = vec4(vec3(1.0, 0.46, 0.12).mul(this.warm).mul(v.pow(2.6)).mul(n.mul(0.9).add(0.35)).mul(0.055), 1);
    for (const [x, z, turn] of [[-3.55, -3.5, 1.05], [4.1, -2.4, -1.05], [-4.3, 5.6, 2.45]]) { const L = 5.2, g = new THREE.CylinderGeometry(0.16, 1.5, L, 28, 1, true); g.translate(0, -L / 2, 0); const b = new THREE.Mesh(g, m); b.position.set(x, 1.78, z); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(Math.sin(turn), -0.22, Math.cos(turn)).normalize()); b.renderOrder = 6; b.layers.set(0); this.scene.add(b); }
  }
  /** Specks of dust floating through the light. */
  private dust(): void {
    const n = 150, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = (Math.random() - 0.5) * 9; P[i * 3 + 1] = 0.2 + Math.random() * 2.8; P[i * 3 + 2] = (Math.random() - 0.5) * 11; } const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('speck', new THREE.InstancedBufferAttribute(P, 3)); g.instanceCount = n;
    const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), s = attribute('speck', 'vec3'), t = U.time.mul(0.10); m.positionNode = s.add(vec3(t.add(s.y.mul(7)).sin().mul(0.35), t.mul(1.3).add(s.x.mul(5)).sin().mul(0.22), t.mul(0.8).add(s.z.mul(3)).cos().mul(0.35))); m.scaleNode = vec2(0.006); const r = uv().sub(0.5).length(); m.colorNode = vec4(mix(vec3(0.6, 0.8, 1.0).mul(this.cold), vec3(1.0, 0.6, 0.25).mul(this.warm), smoothstep(-2, 2, s.x)).mul(smoothstep(0.5, 0.1, r)).mul(0.30), 1);
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7; this.scene.add(mesh);
  }

  /** Give the graphics memory back while the player is out on a stage. Everything is sent there again on the way back. */
  sleep(): void { for (const t of this.maps) t.dispose(); }
  /** Go to the place for a screen. `at once` for the first look and after a drive. */
  show(screen: string, atOnce = false): void { const a = ANGLES[screen]; if (!a) return; this.want = a; this.speed = 0.3; if (atOnce) { this.angle = { ...a, at: [...a.at] }; this.spin = this.tip = 0; } }
  /** Lights out, then the tubes come on one after another. */
  wake(): void { this.on = 0; this.cold.value = this.warm.value = 0; }
  /** `x`, `y`: turning the car by stick or mouse, radians per second. */
  turn(x: number, y: number, dt: number): void { if (this.free) { this.spin += x * dt; this.tip = Math.max(-0.10, Math.min(0.75, this.tip + y * dt)); } }
  update(dt: number, cam: THREE.PerspectiveCamera): void {
    this.t += dt; this.on += dt; const o = this.on, flick = (a: number, seed: number) => o < a ? 0 : o < a + 0.55 ? (Math.sin((o - a) * 71 + seed) + Math.sin((o - a) * 113 + seed * 2) > 0.2 ? 0.75 : 0.06) : 1; this.cold.value = Math.max(this.cold.value * Math.exp(-dt * 22), flick(0.15, 1)); this.warm.value += ((o > 0.95 ? 1 : 0) - this.warm.value) * Math.min(1, dt * 3.2);
    if (!this.free) { this.spin -= Math.round(this.spin / (2 * Math.PI)) * 2 * Math.PI; const k = Math.exp(-dt * 3); this.spin *= k; this.tip *= k; }
    this.speed = Math.min(3.4, this.speed + dt * 5); const k = 1 - Math.exp(-dt * this.speed), a = this.angle, w = this.want, go = (p: number, q: number) => p + (q - p) * k; let d = (w.turn - a.turn) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; a.turn += d * k; a.lift = go(a.lift, w.lift); a.far = go(a.far, w.far); a.fov = go(a.fov, w.fov); a.aside = go(a.aside, w.aside); a.at = a.at.map((v, i) => go(v, w.at[i])) as Angle['at'];
    // A slow drift, so the picture is never quite still
    const yaw = a.turn * Math.PI / 180 + this.spin + Math.sin(this.t * 0.13) * 0.075, up = Math.max(0.012, a.lift * Math.PI / 180 + this.tip + Math.sin(this.t * 0.17 + 1) * 0.012), wide = Math.max(1, 1.6 / cam.aspect), far = a.far * wide + Math.sin(this.t * 0.11) * 0.12;
    cam.up.set(0, 1, 0); this.side.set(-Math.cos(yaw), 0, Math.sin(yaw)); this.at.set(a.at[0], a.at[1], a.at[2]).addScaledVector(this.side, a.aside); cam.position.set(this.at.x + Math.sin(yaw) * Math.cos(up) * far, Math.max(0.28, this.at.y + Math.sin(up) * far), this.at.z + Math.cos(yaw) * Math.cos(up) * far);
    // Stay inside the hall
    cam.position.x = Math.max(-5.6, Math.min(5.6, cam.position.x)); cam.position.z = Math.max(-6.2, Math.min(7.9, cam.position.z)); cam.lookAt(this.at); cam.fov = a.fov; cam.near = 0.1; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  }
}
