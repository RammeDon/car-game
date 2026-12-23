import * as THREE from 'three/webgpu';
import type { Stage } from '../game/stage.ts';
import { DT, type Sim } from '../physics/sim.ts';
import { loadGround, loadSky, noiseTexture, type Progress, tex, type World } from './assets.ts';
import { Cameras } from './cameras.ts';
import { CarModel } from './carmodel.ts';
import { Effects } from './effects.ts';
import { Road, setGround, Terrain } from './ground.ts';
import { Post } from './post.ts';
import { hazeAmount, hazeColor, setWorld, U } from './shared.ts';
import { StageShadowNode } from './sky.ts';
import { cameraPosition, float, fog, mix, normalize, positionWorld, smoothstep, texture, vec4, equirectUV } from './tsl.ts';
import { Vegetation } from './vegetation.ts';

export interface Options { webgl: boolean; scale: number; quality: number; taa: boolean; blur: number; shadow: { car: number; near: number; far: number }; ground: number; offscreen: boolean }
export const DEFAULTS: Options = { webgl: false, scale: 0.77, quality: 1, taa: true, blur: 9, shadow: { car: 1024, near: 3072, far: 8192 }, ground: 2048, offscreen: false };

export class View {
  readonly renderer: THREE.WebGPURenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 3200);
  cameras!: Cameras; car = new CarModel(); effects!: Effects; vegetation = new Vegetation(); private terrain!: Terrain; private road!: Road; private sun!: THREE.DirectionalLight; private shadows!: StageShadowNode; post!: Post; private exposure = 1; world!: World; target: THREE.RenderTarget | null = null; scaleNow: number;
  private pos = new THREE.Vector3(); private quat = new THREE.Quaternion(); private sinceShadow = 0;
  constructor(canvas: HTMLCanvasElement, readonly opt: Options) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: opt.webgl, powerPreference: 'high-performance', trackTimestamp: new URLSearchParams(location.search).has('bench') } as never); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.info.autoReset = false; this.scaleNow = opt.scale;
  }
  get backend(): string { return (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2'; }

  async load(world: World, stage: Stage, sim: Sim, progress: Progress): Promise<void> {
    this.world = world; const R = this.renderer; await R.init(); progress('graphics', 0.2);
    const [sky, ground, impTex] = await Promise.all([loadSky(), loadGround(this.opt.ground, progress), tex('trees/imp.webp', true, false)]); setWorld(world, sky); setGround(ground, noiseTexture());
    const S = this.scene; S.environment = sky.texture; S.environmentIntensity = 1; const dir = normalize(positionWorld.sub(cameraPosition));
    S.backgroundNode = mix(texture(sky.texture, equirectUV(dir)), vec4(hazeColor(dir), 1), smoothstep(0.16, -0.02, dir.y)); S.fogNode = fog(hazeColor(dir), hazeAmount(positionWorld)) as never;
    const ys = world.stage.y; U.fogHeight.value = Math.min(...ys);
    // Sun: warm, softened by the mist
    const e = (sky.haze.r + sky.haze.g + sky.haze.b) / 3, sun = this.sun = new THREE.DirectionalLight(sky.sunColor, e * 7.4); U.sunColor.value.copy(sky.sunColor).multiplyScalar(e * 1.55); sun.position.copy(sky.sun).multiplyScalar(100); sun.castShadow = true;
    const box = new THREE.Box3(); for (let i = 0; i < stage.n; i += 10) box.expandByPoint(new THREE.Vector3(stage.px[i], stage.py[i], stage.pz[i])); this.shadows = new StageShadowNode(sun, sky.sun, this.opt.shadow, box); (sun.shadow as unknown as { shadowNode: unknown }).shadowNode = this.shadows; S.add(sun, sun.target);
    this.terrain = new Terrain(); this.road = new Road(world.strip); S.add(this.terrain.group, this.road.group); await Promise.all([this.vegetation.load().then(() => progress('forest', 1)), this.car.load(R, sky, impTex, sim.car).then(() => progress('car', 1))]); S.add(this.vegetation.group, this.car.root);
    this.effects = new Effects((x, z) => stage.shape(x, z)); S.add(this.effects.group); this.cameras = new Cameras(this.camera, stage); this.post = new Post(R, S, this.camera, { taa: this.opt.taa, samples: this.opt.blur, scale: this.opt.scale }); progress('graphics', 1);
  }

  resize(w: number, h: number, ratio: number): void { this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  setScale(s: number): void { if (Math.abs(s - this.scaleNow) < 0.01) return; this.scaleNow = s; this.post.setScale(s); }

  /** a = 0..1 between the last two physics states. */
  private bucket = 0; private good = 0; private hold = 2; private fails = 0; dynamic = true;
  /** Keeps 60 fps by trading resolution. Drops quickly, recovers slowly, and stops retrying a level that failed. */
  private adapt(dt: number): void {
    if (!this.dynamic) return; this.hold -= dt; this.bucket += (dt - this.bucket) * 0.06; if (this.hold > 0) return; const max = this.opt.scale, min = 0.5;
    if (this.bucket > 0.0182 && this.scaleNow > min) { this.setScale(Math.max(min, this.scaleNow - 0.07)); this.hold = 1.2; this.good = 0; this.fails++; } else if (this.bucket < 0.0171 && this.scaleNow < max) { this.good += dt; if (this.good > 5 + this.fails * 6) { this.setScale(Math.min(max, this.scaleNow + 0.07)); this.hold = 1.5; this.good = 0; } } else this.good = 0;
  }
  frame(sim: Sim, prev: PoseState, a: number, dt: number, info: { distance: number; time: number; s: number }): void {
    const c = sim.car, P = this.pos.set(prev.px + (c.px - prev.px) * a, prev.py + (c.py - prev.py) * a, prev.pz + (c.pz - prev.pz) * a), Q = this.quat.set(prev.qx, prev.qy, prev.qz, prev.qw).slerp(new THREE.Quaternion(c.qx, c.qy, c.qz, c.qw), a);
    U.time.value += dt; this.car.update(c, P, Q, c.wheels.map((w, i) => prev.comp[i] + (w.comp - prev.comp[i]) * a), c.wheels.map((w, i) => prev.spin[i] + (w.spin - prev.spin[i]) * a), dt, info);
    if (sim.lastImpact) this.cameras.bump(sim.lastImpact.speed * 0.2); this.cameras.update(c, P, Q, info.s, dt); this.car.setView(this.cameras.mode === 'cockpit');
    const cam = this.camera; U.prevViewProj.value.copy(U.viewProj.value); U.viewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); U.eye.value.copy(cam.position);
    this.terrain.update(cam.position); this.road.update(cam.position); this.effects.update(dt, cam.position);
    const moved = this.shadows.follow(P, new THREE.Vector3(c.F[0], c.F[1], c.F[2])); this.vegetation.update(cam, U.viewProj.value, moved ? this.shadows.nearCentre : null, this.opt.quality);
    // Eyes adapt to how much sky is above; the car's ambient light follows the clearing it is in
    const sky = this.skyAt(P.x, P.z), se = this.skyAt(cam.position.x, cam.position.z), want = 1.0 / (0.30 + 0.70 * se); this.exposure += (want - this.exposure) * Math.min(1, dt * 1.6 + (this.sinceShadow++ < 3 ? 1 : 0)); U.ambient.value = 1; this.post.exposure.value = this.exposure * this.exposureBase; this.carSky(sky); this.post.setShutter(dt);
    this.renderer.info.reset(); this.post.render(); this.adapt(dt);
  }
  exposureBase = 1;
  private carSky(v: number): void { this.car.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardNodeMaterial | undefined; if (m && 'envMapIntensity' in m) m.envMapIntensity = 0.45 + 0.55 * v; }); }
  private skyAt(x: number, z: number): number { const n = 1024, i = Math.max(0, Math.min(n - 1, Math.floor((x + 1024) / 2))), j = Math.max(0, Math.min(n - 1, Math.floor((z + 1024) / 2))); return this.world.scatter.sky[j * n + i] / 255; }
}

export interface PoseState { px: number; py: number; pz: number; qx: number; qy: number; qz: number; qw: number; comp: number[]; spin: number[] }
export const makePose = (): PoseState => ({ px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, qw: 1, comp: [0, 0, 0, 0], spin: [0, 0, 0, 0] });
export function savePose(sim: Sim, p: PoseState): void { const c = sim.car; p.px = c.px; p.py = c.py; p.pz = c.pz; p.qx = c.qx; p.qy = c.qy; p.qz = c.qz; p.qw = c.qw; for (let i = 0; i < 4; i++) { p.comp[i] = c.wheels[i].comp; p.spin[i] = c.wheels[i].spin; } }
export { DT, float };
