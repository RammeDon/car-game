import * as THREE from 'three/webgpu';
import type { Stage } from '../game/stage.ts';
import { DT, type Sim } from '../physics/sim.ts';
import { loadGround, loadSky, noiseTexture, type Progress, tex, type World } from './assets.ts';
import { Cameras } from './cameras.ts';
import { CarModel } from './carmodel.ts';
import { Mirror } from './mirror.ts';
import { Effects } from './effects.ts';
import { Felled } from './felled.ts';
import { Flames } from './flames.ts';
import type { Snap } from '../physics/sim.ts';
import { furniture } from './furniture.ts';
import { Road, setGround, Terrain } from './ground.ts';
import { Post } from './post.ts';
import { ResolutionScaler } from './scaler.ts';
import { hazeAmount, hazeColor, setWorld, U } from './shared.ts';
import { StageShadowNode } from './sky.ts';
import { Streaks } from './streaks.ts';
import { cameraPosition, float, fog, luminance, mix, normalize, positionWorld, smoothstep, texture, vec3, vec4, equirectUV } from './tsl.ts';
import { pebbles } from './pebbles.ts';
import { Vegetation } from './vegetation.ts';

export interface Options { webgl: boolean; scale: number; quality: number; taa: boolean; blur: number; shadow: { car: number; near: number; far: number }; ground: number; offscreen: boolean }
export const DEFAULTS: Options = { webgl: false, scale: 0.77, quality: 1, taa: true, blur: 13, shadow: { car: 1024, near: 3072, far: 8192 }, ground: 2048, offscreen: false };

export class View {
  readonly renderer: THREE.WebGPURenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 3200);
  cameras!: Cameras; car = new CarModel(); effects!: Effects; streaks!: Streaks; flames!: Flames; felled!: Felled; private vel = new THREE.Vector3(); /** Posts, signs and boards beside the road, for the sound of passing them. */ posts: { x: number; z: number }[] = []; vegetation = new Vegetation(); private terrain!: Terrain; private road!: Road; private sun!: THREE.DirectionalLight; private shadows!: StageShadowNode; post!: Post; private exposure = 1; world!: World; target: THREE.RenderTarget | null = null; scaleNow: number;
  private pos = new THREE.Vector3(); private quat = new THREE.Quaternion(); private sinceShadow = 0;
  constructor(canvas: HTMLCanvasElement, readonly opt: Options) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: opt.webgl, powerPreference: 'high-performance', trackTimestamp: new URLSearchParams(location.search).has('bench') } as never); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.info.autoReset = false; this.scaleNow = opt.scale; this.scaler = new ResolutionScaler(opt.scale);
  }
  get backend(): string { return (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2'; }

  async load(world: World, stage: Stage, sim: Sim, progress: Progress): Promise<void> {
    this.world = world; const R = this.renderer; await R.init(); progress('graphics', 0.2);
    const [sky, ground, impTex] = await Promise.all([loadSky(), loadGround(this.opt.ground, progress), tex('trees/imp.webp', true, false)]); setWorld(world, sky); setGround(ground, noiseTexture());
    const S = this.scene; S.environment = sky.texture; S.environmentIntensity = 1; const dir = normalize(positionWorld.sub(cameraPosition));
    // A real dome far away instead of a background, so the sky has correct motion for anti-aliasing and blur
    const dm = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); const photo = texture(sky.texture, equirectUV(dir)).xyz; // thin high cloud: paler and brighter than the photographed blue
    dm.colorNode = vec4(mix(mix(photo, vec3(luminance(photo)), 0.62).mul(1.22), hazeColor(dir), smoothstep(0.16, -0.02, dir.y)), 1); this.dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), dm); this.dome.frustumCulled = false; this.dome.renderOrder = 5; /* last: most of the sky is hidden */ S.add(this.dome); S.fogNode = fog(hazeColor(dir), hazeAmount(positionWorld)) as never;
    const ys = world.stage.y; U.fogHeight.value = Math.min(...ys);
    // Sun: warm, softened by the mist
    const e = (sky.haze.r + sky.haze.g + sky.haze.b) / 3, sun = this.sun = new THREE.DirectionalLight(sky.sunColor, e * 5.4); U.sunColor.value.copy(sky.sunColor).multiplyScalar(e * 1.35); sun.position.copy(sky.sun).multiplyScalar(100); sun.castShadow = true;
    const box = new THREE.Box3(); for (let i = 0; i < stage.n; i += 10) box.expandByPoint(new THREE.Vector3(stage.px[i], stage.py[i], stage.pz[i])); this.shadows = new StageShadowNode(sun, sky.sun, this.opt.shadow, box); (sun.shadow as unknown as { shadowNode: unknown }).shadowNode = this.shadows; S.add(sun, sun.target);
    this.terrain = new Terrain(); this.road = new Road(world.strip); const things = furniture(stage); this.posts = things.userData.posts; S.add(this.terrain.group, this.road.group, pebbles(), things); await Promise.all([this.vegetation.load().then(() => progress('forest', 1)), this.car.load(R, sky, impTex, sim.car).then(() => progress('car', 1))]); S.add(this.vegetation.group, this.car.root);
    this.effects = new Effects((x, z) => stage.shape(x, z)); S.add(this.effects.group); this.flames = new Flames((x, z) => stage.shape(x, z), (x, y, z, vx, vy, vz, a) => this.effects.puff(x, y, z, vx, vy, vz, a)); S.add(this.flames.group); this.felled = new Felled(this.vegetation, (x, z) => stage.shape(x, z)); this.streaks = new Streaks(this.car.tailLamps); S.add(this.streaks.group); this.mirror = new Mirror(R); Mirror.show(this.dome, this.terrain.group, this.road.group, this.vegetation.far, this.effects.group, this.flames.group, sun, sun.target); const sc = world.scatter; this.cameras = new Cameras(this.camera, stage, (x, z) => { let m = 99; const c = Math.floor((x + 1024) / 32), r = Math.floor((z + 1024) / 32); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (r + a) * 64 + c + b; for (let i = sc.treeStart[k]; i < sc.treeStart[k + 1]; i++) { const h = sc.trees[i * 8 + 3]; m = Math.min(m, Math.hypot(sc.trees[i * 8] - x, sc.trees[i * 8 + 2] - z) - (sc.trees[i * 8 + 5] > 2 ? 2.4 * Math.min(1.3, h) : 0.4)); } } return m; }); this.vegetation.warm = this.effects.warm = this.streaks.warm = true; this.post = new Post(R, S, this.camera, { taa: this.opt.taa, samples: this.opt.blur, scale: this.opt.scale }); progress('graphics', 1);
  }

  /** A small tree has been run over. */
  snap(s: Snap): void { this.felled.add(s); this.effects.shed(s.x, s.y, s.z, s.h, s.vx, s.vz); this.cameras.bump(0.10 + s.loss * 0.14); }
  /** The picture jumps: start the smoothing afresh. */
  cut(): void { this.sinceCut = 0; }
  resize(w: number, h: number, ratio: number): void { this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  setScale(s: number): void { if (Math.abs(s - this.scaleNow) < 0.01) return; this.scaleNow = s; this.post.setScale(s); }

  /** a = 0..1 between the last two physics states. */
  private scaler!: ResolutionScaler; dynamic = true;
  frame(sim: Sim, prev: PoseState, a: number, dt: number, info: { distance: number; time: number; s: number }): void {
    const c = sim.car, P = this.pos.set(prev.px + (c.px - prev.px) * a, prev.py + (c.py - prev.py) * a, prev.pz + (c.pz - prev.pz) * a), Q = this.quat.set(prev.qx, prev.qy, prev.qz, prev.qw).slerp(new THREE.Quaternion(c.qx, c.qy, c.qz, c.qw), a);
    U.time.value += dt; this.car.update(c, P, Q, c.wheels.map((w, i) => prev.comp[i] + (w.comp - prev.comp[i]) * a), c.wheels.map((w, i) => prev.spin[i] + (w.spin - prev.spin[i]) * a), dt, info);
    if (sim.lastImpact) this.cameras.bump(sim.lastImpact.speed * 0.2); this.cameras.update(c, P, Q, info.s, dt); this.car.setView(this.cameras.mode === 'cockpit'); this.felled.update(dt, this.camera.position); this.flames.update(dt, this.car.body.matrixWorld, this.vel.set(c.vx, c.vy, c.vz)); const k = this.cameras.amount; this.post.rush.value = this.effects.amount = k; this.streaks.update(dt, this.camera, this.car.body.matrixWorld, c.speed, k, U.brake.value, this.cameras.mode === 'chase');
    // After a camera change the smoothing starts afresh: every frame counts equally until enough have been collected
    const cam = this.camera; if (cam.position.distanceTo(this.lastEye) > 8) this.sinceCut = 0; this.lastEye.copy(cam.position); this.post.blend.value = Math.max(0.03, 1 / (++this.sinceCut)); U.prevViewProj.value.copy(U.viewProj.value); U.viewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); U.invViewProj.value.copy(U.viewProj.value).invert(); U.eye.value.copy(cam.position);
    // The mirrors, 30 times a second. Also once behind the loading screen, so that the first look costs nothing
    const inside = this.cameras.mode === 'cockpit'; this.mirror.enabled = inside; if (inside && this.drawn % 2 === 0 || this.drawn === 1) this.mirror.render(this.scene, P, Q, (e, f) => { this.dome.position.copy(e); this.terrain.update(e, f); this.road.update(e, f); this.effects.update(0, e); this.vegetation.picturesOnly(true); this.vegetation.face(-2 * (Q.x * Q.z + Q.w * Q.y), -(1 - 2 * (Q.x * Q.x + Q.y * Q.y))); }), this.vegetation.picturesOnly(false);
    this.dome.position.copy(cam.position); this.frustum.setFromProjectionMatrix(U.viewProj.value, this.renderer.coordinateSystem); this.terrain.update(cam.position, this.frustum); this.road.update(cam.position, this.frustum); this.effects.update(dt, cam.position);
    const moved = this.shadows.follow(P, new THREE.Vector3(c.F[0], c.F[1], c.F[2])); this.vegetation.update(cam, U.viewProj.value, moved ? this.shadows.nearCentre : null, this.opt.quality);
    // Eyes adapt to how much sky is above; the car's ambient light follows the clearing it is in
    const sky = this.skyAt(P.x, P.z), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), ahead = (d: number) => this.skyAt(cam.position.x + fwd.x * d, cam.position.z + fwd.z * d), se = ahead(0) * 0.35 + ahead(14) * 0.35 + ahead(34) * 0.30, into = Math.max(0, fwd.dot(U.sunDir.value) - 0.45) / 0.55, want = 1.0 / (0.30 + 0.70 * se) / (1 + 1.7 * into * (0.3 + 0.7 * se)); this.exposure += (want - this.exposure) * Math.min(1, dt * 1.6 + (this.sinceShadow++ < 3 ? 1 : 0)); U.ambient.value = 1; this.post.exposure.value = this.exposure * this.exposureBase; this.carSky(sky); this.post.setShutter(dt);
    this.renderer.info.reset(); this.post.render(); if (this.drawn++ === 0) this.post.enableShafts(this.shadows, this.backend === 'WebGL2'); if (this.drawn === 3) this.vegetation.warm = this.effects.warm = this.streaks.warm = false; if (this.dynamic && this.scaler.update(dt)) this.setScale(this.scaler.scale);
  }
  private frustum = new THREE.Frustum(); private drawn = 0; private lastEye = new THREE.Vector3(1e9, 0, 0); private sinceCut = 0; private dome!: THREE.Mesh; private mirror!: Mirror;
  exposureBase = 1.20;
  private carSky(v: number): void { this.car.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardNodeMaterial | undefined; if (m && 'envMapIntensity' in m) m.envMapIntensity = 0.45 + 0.55 * v; }); }
  private skyAt(x: number, z: number): number { const n = 1024, i = Math.max(0, Math.min(n - 1, Math.floor((x + 1024) / 2))), j = Math.max(0, Math.min(n - 1, Math.floor((z + 1024) / 2))); return this.world.scatter.sky[j * n + i] / 255; }
}

export interface PoseState { px: number; py: number; pz: number; qx: number; qy: number; qz: number; qw: number; comp: number[]; spin: number[] }
export const makePose = (): PoseState => ({ px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, qw: 1, comp: [0, 0, 0, 0], spin: [0, 0, 0, 0] });
export function savePose(sim: Sim, p: PoseState): void { const c = sim.car; p.px = c.px; p.py = c.py; p.pz = c.pz; p.qx = c.qx; p.qy = c.qy; p.qz = c.qz; p.qw = c.qw; for (let i = 0; i < 4; i++) { p.comp[i] = c.wheels[i].comp; p.spin[i] = c.wheels[i].spin; } }
export { DT, float };
