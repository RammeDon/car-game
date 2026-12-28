import { circuitFurniture, circuitSky } from './circuit.ts';
import * as THREE from 'three/webgpu';
import type { Amount } from '../game/crowdspots.ts';
import { eased, type Picture } from '../game/graphics.ts';
import type { Stage, Way } from '../game/stage.ts';
import { DT, type Sim } from '../physics/sim.ts';
import { mountainMaterial, tarmacMaterial } from './alps.ts';
import { dryHill, dryRoad, lapLength, passHill, passRoad, snowHill, snowRoad } from './newlands.ts';
import { BASE, blankWorld, finer, type GroundTextures, loadGround, loadSky, noiseTexture, packOn, pictures, type Progress, sharpen, type SkyInfo, tex, type World } from './assets.ts';
import { Cameras } from './cameras.ts';
import { Crowd } from './crowd.ts';
import { CarModel } from './carmodel.ts';
import { dropSky, surround } from './carsky.ts';
import { foresee, giveSlowly, leave, take } from './carstore.ts';
import { nameAll } from './onebuffer.ts';
import { nextPicture } from './paint.ts';
import { allowCommands, drop, forget, type Still } from './herd.ts';
import { RoadThings } from './roadthings.ts';
import { rallyBoards, roadWorld } from '../game/roadworld.ts';
import { loadShape } from './carshape.ts';
import { Dome } from './dome.ts';
import { type LandId, LANDS, NIGHT } from './lands.ts';
import { Night } from './night.ts';
import { Effects } from './effects.ts';
import { Felled } from './felled.ts';
import { Flames } from './flames.ts';
import { Garage } from './garage.ts';
import { City } from './city/city.ts';
import { Ghost } from './ghost.ts';
import type { Snap } from '../physics/sim.ts';
import { furniture } from './furniture.ts';
import { GpuClock } from './gpuclock.ts';
import { Parcel } from './parcel.ts';
import { Road, setGround, setNoise, Terrain } from './ground.ts';
import type { Vehicle } from '../physics/vehicle.ts';
import { Post } from './post.ts';
import { glow, type Lamp, Roadside } from './roadside.ts';
import { Governor, type Limits } from './governor.ts';
import { NOISE } from './carskin.ts';
import { hazeAmount, hazeColor, type N, RoughMaterial, setWorld, U } from './shared.ts';
import { StageShadowNode, Sun } from './sky.ts';
import { Streaks } from './streaks.ts';
import { cameraPosition, float, Fn, mix, normalize, output, positionWorld, texture, varying, vec4 } from './tsl.ts';
import { Pebbles } from './pebbles.ts';
import { groveFiles, Vegetation } from './vegetation.ts';

export interface Options { webgl: boolean; scale: number; quality: number; taa: boolean; blur: number; shadow: { car: number; near: number; far: number }; ground: number; offscreen: boolean }
const SHADOWS = [{ car: 512, near: 1536, far: 3072 }, { car: 1024, near: 2048, far: 4096 }, { car: 1024, near: 3072, far: 6144 }, { car: 2048, near: 4096, far: 8192 }];
export const DEFAULTS: Options = { webgl: false, scale: 1, quality: 1, taa: true, blur: 13, shadow: { car: 1024, near: 3072, far: 8192 }, ground: 2048, offscreen: false };

/** Let the page breathe between two long pieces of work, so the loading screen keeps moving. */
const pause = (): Promise<void> => new Promise(r => setTimeout(r, 0));

export class View {
  readonly renderer: THREE.WebGPURenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 3200);
  /** How long the graphics card works on a picture. */ readonly clock: GpuClock; /** Sends the passes of a picture together, WebGPU only. */ parcel: Parcel | null = null; /** Time single passes as well, for the benchmark. */ detail = false;
  cameras!: Cameras; car!: CarModel; effects!: Effects; streaks!: Streaks; flames!: Flames; felled!: Felled; private vel = new THREE.Vector3(); /** Posts, signs and boards beside the road, for the sound of passing them. */ posts: { x: number; z: number }[] = []; vegetation = new Vegetation(); terrain!: Terrain; road!: Road; private sun!: THREE.DirectionalLight; private shadows!: StageShadowNode; post!: Post; private exposure = 1; world!: World; target: THREE.RenderTarget | null = null; scaleNow: number;
  private pos = new THREE.Vector3(); private quat = new THREE.Quaternion(); private sinceShadow = 0;
  constructor(canvas: HTMLCanvasElement, readonly opt: Options) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: opt.webgl, powerPreference: 'high-performance' } as never); this.clock = new GpuClock(this.renderer); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.info.autoReset = false; /* a picture with two or three numbers per pixel still wants four from the shader, or see-through things cannot say how solid they are */ this.renderer.debug.onNodeBuilderCreated = ((b: { getOutputType(i?: number): string }, o: { camera?: THREE.PerspectiveCamera }) => { if (this.backend === 'WebGPU') nameAll(b as never, o.camera); const own = b.getOutputType; b.getOutputType = function (i) { const t = own.call(this, i); return t === 'vec2' || t === 'vec3' ? 'vec4' : t; }; }) as never; this.scaleNow = opt.scale; this.governor = new Governor({ most: opt.scale, least: opt.scale, card: 0.7, beat: 1 });
  }
  /** What was asked for on the graphics page last, and what of it the player has set by hand. */ private want: Picture | null = null; private own: ReadonlySet<string> = new Set(); /** How far adaptive graphics has come on its way to `governor.ease`. */ private glide = 0;
  get backend(): string { return (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2'; }

  private stage: Stage | null = null; private sky!: SkyInfo; private built = false; /** Everything that travels with the car, in the garage as on a stage. */ private crew = new THREE.Group();
  private ground = (x: number, z: number): number => this.town ? this.town.floor.height(x, z) : this.stage && this.crew.parent === this.scene ? this.stage.shape(x, z) : 0;
  /** Graphics, light and the car: enough for the garage. `car` only lends its measurements. */
  async prepare(car: Vehicle, progress: Progress): Promise<void> {
    const R = this.renderer; await R.init(); if (this.want) pictures(R, this.want.texture, this.want.aniso); else pictures(R, 1, 8); allowCommands(this.backend === 'WebGPU'); giveSlowly(this.backend === 'WebGPU' ? R : null); await packOn(this.backend === 'WebGPU' ? R : null); if (this.backend === 'WebGPU') this.parcel = new Parcel((R.backend as unknown as { device: { queue: ConstructorParameters<typeof Parcel>[0] } }).device.queue, [(globalThis as unknown as Record<string, { prototype: { destroy(): void } }>).GPUTexture.prototype, (globalThis as unknown as Record<string, { prototype: { destroy(): void } }>).GPUBuffer.prototype]); progress('graphics', 0.4); const [sky, impTex] = await Promise.all([this.skyOf('forest'), tex('trees/imp.webp', true, false, 'small')]); this.sky = sky; this.world = blankWorld(); setWorld(this.world, sky); setNoise(noiseTexture()); this.car = new CarModel(); /* its skin reads the noise */
    const S = this.scene; S.environment = sky.texture; RoughMaterial.under(sky.texture); S.environmentIntensity = 1; this.heaven = new Dome(sky.texture); this.heaven.show(sky.texture, LANDS.forest); this.dome = this.heaven.mesh; S.add(this.dome); S.fogNode = Fn((b: N) => { const air = (): N => vec4(hazeColor(normalize(positionWorld.sub(cameraPosition))), hazeAmount(positionWorld)); /* across a twig, the card of a tree or a cell of the ground the air hardly changes: there its corners are enough */ const a = b.material.airy || b.material.leafy ? varying(air()) : air().toVar(); return vec4(mix(output.xyz, a.xyz, a.w), output.w); })() as never;
    // Sun: warm, softened by the mist
    const e = (sky.haze.r + sky.haze.g + sky.haze.b) / 3, sun = this.sun = new Sun(sky.sunColor.clone(), e * LANDS.forest.sun); U.sunColor.value.copy(sky.sunColor).multiplyScalar(e * 1.35); sun.position.copy(sky.sun).multiplyScalar(100); sun.castShadow = true;
    this.shadows = new StageShadowNode(sun, U.sunDir.value, this.opt.shadow); (sun.shadow as unknown as { shadowNode: unknown }).shadowNode = this.shadows; S.add(sun, sun.target);
    this.impTex = impTex; surround(R, sky, impTex, LANDS.forest); await Promise.all([this.loadCar(car).then(() => progress('car', 1)), this.withGarage ? this.garage.load(R).then(() => progress('garage', 1)) : null]);
    this.effects = new Effects(this.ground, this.backend === 'WebGPU' ? p => this.shadows.cornerLight(p) : null); this.flames = new Flames(this.ground, (x, y, z, vx, vy, vz, a) => this.effects.puff(x, y, z, vx, vy, vz, a)); this.crew.add(this.effects.group, this.flames.group); S.add(this.crew); this.streaks = new Streaks(); this.wear(); S.add(this.streaks.group, this.ghost.root); this.night = new Night(this.opt.shadow.near / 2); this.night.join(S); this.night.wear(this.car.shape.headlamps);
    this.post = this.chain(); progress('graphics', 1);
  }
  private chain(): Post { const R = this.renderer, w = this.want; this.made = this.smooth; U.sweep.value = this.smooth === 'taa' ? 7.13 : 0; return new Post(R, this.scene, this.camera, { smooth: this.smooth, samples: w ? w.smear > 0 ? w.samples : 0 : this.opt.blur, webgl: this.backend === 'WebGL2', scale: this.scaleNow, slim: this.backend === 'WebGPU' && R.hasFeature('rg11b10ufloat-renderable') && !new URLSearchParams(location.search).has('fat') }); }
  /** How edges are smoothed. Switched off in the address for some tests. */ private get smooth(): Picture['smooth'] { return !this.opt.taa ? 'off' : this.want?.smooth ?? 'taa'; } private made: Picture['smooth'] = 'taa';
  /** Points a side that the ground on show has. */ private grain = 0;
  private heaven!: Dome; private skies = new Map<LandId | 'night', Promise<SkyInfo>>(); private land: LandId = 'forest'; private lit = 'forest day'; /** Which picture of mountains hangs on the horizon. */ private horizon = ''; /** The car's lamps in the dark, street lamps and stars. */ night!: Night; private soil: LandId | '' = ''; private earth: GroundTextures | null = null; /** The mountains on the horizon, once they were needed. */ private range: THREE.Texture | null = null; /** Hills and road of every land that has been driven so far. The forest's own come with the terrain. */ private soils = new Map<string, { hill: RoughMaterial; road: RoughMaterial }>();
  private soilOf(land: Stage['land'], circuit = false): { hill: RoughMaterial; road: RoughMaterial } | null { if (land === 'forest') return null; const key = circuit ? 'circuit' : land; let s = this.soils.get(key); if (!s) this.soils.set(key, s = land === 'touge' ? { hill: passHill(), road: passRoad(circuit) } : land === 'hellas' ? { hill: dryHill(), road: dryRoad() } : land === 'midvinter' ? { hill: snowHill(), road: snowRoad() } : { hill: mountainMaterial(), road: tarmacMaterial() }); return s; }
  private skyOf(id: LandId | 'night'): Promise<SkyInfo> { let s = this.skies.get(id); if (!s) this.skies.set(id, s = loadSky(id === 'night' ? NIGHT : LANDS[id])); return s; }
  /** Sky, light, air and ground of a landscape. The textures are written over those of the one before, so none needs memory of its own. */
  /** Pictures of the ground of a landscape. */ private soiling: Promise<void> = Promise.resolve(); private soften(L: typeof LANDS['forest'], id: LandId, progress: Progress): Promise<void> { /* one after the other: they all write into the same pictures */ return this.soiling = this.soiling.catch(() => undefined).then(() => this.till(L, id, progress)); }
  private async till(L: typeof LANDS['forest'], id: LandId, progress: Progress): Promise<void> { const n = this.opt.ground, g = L.ground.join(); if (this.soil && LANDS[this.soil].ground.join() === g && this.grain === n) return; this.grain = n; this.earth = await loadGround(n, progress, L.ground, this.earth ?? undefined); setGround(this.earth); this.soil = id; }
  private async landscape(id: LandId, progress: Progress): Promise<void> {
    const track = this.stage?.data.circuit, light = track ? circuitSky(track) : id;
    const L = LANDS[light];
    await Promise.all([this.skyOf(light), this.soften(LANDS[id], id, progress), L.peaks && this.horizon !== (L.horizon ?? 'peaks') ? tex(`sky/${L.horizon ?? 'peaks'}.webp`, false).then(t => { this.range?.dispose(); this.range = t; this.horizon = L.horizon ?? 'peaks'; this.heaven.mountains(t); }) : null]);
    this.land = light; await this.daylight(this.night.on);
  }
  /** Turn day into night or back, for the landscape that stands. */
  async daylight(dark: boolean): Promise<void> {
    const id = this.land, L = LANDS[id], name = `${id} ${dark ? 'night' : 'day'}`; if (this.lit === name) return; const [day, black] = await Promise.all([this.skyOf(id), dark ? this.skyOf('night') : null]), sky = black ?? day; this.lit = name; this.sky = sky; setWorld(this.world, sky); if (this.area) this.shadows.cover(this.area); this.scene.environment = sky.texture; RoughMaterial.under(sky.texture); this.heaven.show(sky.texture, dark ? { ...L, ...NIGHT } : L); surround(this.renderer, sky, this.impTex, dark ? { ...L, ...NIGHT } : L);
    /* skies of other lands: 29 MB each with what is worked out from them */ for (const [k, was] of [...this.skies]) if (k !== id && !(dark && k === 'night')) { this.skies.delete(k); void was.then(s => { dropSky(s); s.texture.dispose(); }, () => undefined); }
    const e = (day.haze.r + day.haze.g + day.haze.b) / 3; this.sun.visible = !dark; this.shadows.soften(L.soft); this.sun.color.copy(day.sunColor); this.sun.intensity = e * L.sun; this.sun.position.copy(day.sun).multiplyScalar(100); U.sunColor.value.copy(day.sunColor).multiplyScalar(dark ? 0 : e * 1.35 * L.sun / LANDS.forest.sun); this.air = dark ? NIGHT.fog : L.fog; U.fogDensity.value = this.air * (this.want?.mist ?? 1); this.exposureBase = dark ? NIGHT.exposure : L.exposure; this.beamsBase = dark ? 0 : L.beams; U.frost.value.set(...L.frost); U.parched.value = L.parched ?? 0; U.birch.value = L.grove === 'midvinter' ? 1 : 0; U.lush.value = L.grove ? 1 : 0; U.leaves.value.set(...(L.leaves ?? [1, 1, 1, 1] as const)); U.dust.value.setRGB(...(L.dust ?? [0.70, 0.625, 0.515])); if (dark) { U.haze.value.setRGB(...NIGHT.air); U.glow.value.setRGB(0, 0, 0); } this.night.set(dark); glow.value = dark ? 1 : 0; this.cut();
  }
  /** Thickness of the air in this landscape. */ private air = LANDS.forest.fog; private beamsBase = LANDS.forest.beams; /** Where the stage lies, for the map with the shadows of the whole forest. */ private area: THREE.Box3 | null = null;
  private impTex!: THREE.Texture; private carRequest = 0;
  /** Fetches the model for a car. The one before stays in the picture until it is there; when several are asked for, the last one counts. */
  async loadCar(v: Vehicle): Promise<boolean> {
    const id = v.spec.id, request = ++this.carRequest; if (this.car.id === id) { this.car.fit(v.p); this.dimTo = 1; return true; } if (this.car.id) this.dimTo = 0.05; let set; try { set = await take(id); } catch (e) { if (request === this.carRequest) this.dimTo = 1; throw e; } if (request !== this.carRequest) { leave(id); return false; }
    // Everything comes onto the graphics card in small steps while the car before is still being shown
    if (this.car.id && this.drawing) { await this.car.ready(set, nextPicture); if (request !== this.carRequest) { leave(id); return false; } } const was = this.car.id; this.car.put(set, v.p); if (was) leave(was); if (this.effects) this.wear(); this.dimTo = 1; this.flicker = 0.42; return true;
  }
  /** The car park goes dark for a change of cars and its tubes start again above the new one. */ private dim = 1; private dimTo = 1; private flicker = 0; /** Pictures are being drawn. */ private drawing = false;
  private light(dt: number): number { this.drawing = true; this.dim += (this.dimTo - this.dim) * Math.min(1, dt * (this.dimTo < this.dim ? 16 : 9)); this.flicker = Math.max(0, this.flicker - dt); const f = this.flicker; return this.dim * (f > 0.34 ? 0.55 : f > 0.29 ? 0.12 : f > 0.2 ? 0.8 : f > 0.16 ? 0.35 : 1); }
  /** Fetch cars that may be chosen next. */
  foresee(ids: string[]): void { void foresee(ids);
  }
  /** Everything that hangs on the car goes to where the new one has it. */
  private wear(): void { const s = this.car.shape; this.crew.add(this.car.root); this.flames.fit(s.tailpipes); this.streaks.setLamps(this.car.tailLamps); U.carHalf.value.set(s.width / 2 - 0.13, s.length / 2 - 0.13); this.night?.wear(s.headlamps); if (this.cameras) { this.cameras.bonnet = s.bonnetCam; } this.cut(); }
  /** Set to false where only a stage is wanted, as in the tests. */ withGarage = true; readonly garage = new Garage();
  /** Show the garage or the stage. The car goes along. */
  place(where: 'garage' | 'stage' | 'city'): void { const s = where === 'garage' ? this.garage.scene : where === 'city' ? this.city!.scene : this.scene; U.town.value.x = where === 'city' ? 1 : 0; this.streaks.group.removeFromParent(); (where === 'city' ? s : this.scene).add(this.streaks.group); if (this.crew.parent !== s) { s.add(this.crew); this.governor.rest(where); this.glide = this.tuned = this.governor.ease; if (this.want) this.tune(eased(this.want, this.glide, this.own)); if (this.dynamic) this.setScale(this.governor.scale); this.clock.clear(); this.effects.clear(); this.flames.clear(); this.cut(); if (where !== 'garage' && this.withGarage) this.garage.sleep(); } this.post.show(s); }
  /** One picture of the garage. */
  hall(sim: Sim, prev: PoseState, a: number, dt: number): void {
    const c = sim.car, cam = this.camera, P = this.pos.set(prev.px + (c.px - prev.px) * a, prev.py + (c.py - prev.py) * a, prev.pz + (c.pz - prev.pz) * a), Q = this.quat.set(c.qx, c.qy, c.qz, c.qw); U.time.value += dt; this.car.update(c, P, Q, c.wheels.map(w => w.comp), c.wheels.map(w => w.spin), dt); this.garage.update(dt, cam); this.car.detail(cam.position, this.sharp()); this.flames.update(dt, this.car.body.matrixWorld, this.vel.set(0, 0, 0)); this.effects.update(dt, cam.position); this.effects.amount = this.post.rush.value = 0; this.motion(cam); this.post.exposure.value = 1.42 * this.light(dt) * (this.want?.bright ?? 1); this.post.beamStrength.value = 0; this.post.setShutter(dt); this.renderer.info.reset(); this.clock.begin(); this.post.render(); this.clock.end();
  }
  /** Pixels a metre has at one metre from the lens. */
  sharp(): number { return this.renderer.domElement.height / 2 / Math.tan(this.camera.fov * Math.PI / 360); }
  /** Where everything was in the last picture and is now: for smoothing and motion blur. */
  private motion(cam: THREE.PerspectiveCamera): void {
    if (cam.position.distanceTo(this.lastEye) > 8) this.sinceCut = 0; this.lastEye.copy(cam.position); this.post.blend.value = Math.max(0.03, 1 / (++this.sinceCut)); U.prevViewProj.value.copy(U.viewProj.value); U.viewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); U.invViewProj.value.copy(U.viewProj.value).invert(); U.eye.value.copy(cam.position); U.judge.value.copy(cam.position); U.lens.value = Math.min(1, Math.tan(cam.fov * Math.PI / 360) / 0.554);
  }
  /** The big files every stage needs, fetched into the browser's cache while the player is still in the garage. */
  static preload(land: Stage['land']): void { const L = LANDS[land === 'alps' ? 'givre' : land], T = groveFiles(L.grove ?? ''); for (const f of [...L.ground.flatMap(k => [`ground/${k}.webp`, `ground/${k}_n.webp`, `ground/${k}_h.webp`]), ...T.all, T.impN, 'props/props.glb', 'props/cards.webp', 'props/cards_n.webp']) void fetch(BASE + f, { priority: 'low' } as RequestInit).then(r => r.arrayBuffer()).catch(() => undefined); }
  /** Put up the stage that has just been written into the world maps, in place of the one before. */
  async build(stage: Stage, progress: Progress, way: Way = stage): Promise<void> {
    const S = this.scene, world = this.world, first = !this.built; this.stage = stage; U.fogHeight.value = Math.min(...world.stage.y); const box = new THREE.Box3(); for (let i = 0; i < stage.n; i += 10) box.expandByPoint(new THREE.Vector3(stage.px[i], stage.py[i], stage.pz[i]));
    const id: LandId = stage.land === 'alps' ? (stage.alps!.snow.some(v => v > 0) ? 'neiges' : 'givre') : stage.land, L = LANDS[id]; U.snowline.value = stage.alps?.snowline ?? 1e4;
    // The ground has to be there before the first materials are made of it, the trees before the sky is worked out: cars mirror them
    if (first) { await this.soften(L, id, progress); this.terrain = new Terrain(); this.road = new Road(); S.add(this.terrain.group, this.road.group, (this.stones = new Pebbles()).mesh); await this.vegetation.load(this.impTex, this.backend === 'WebGPU' ? p => this.shadows.cornerLight(p) : null, L.grove); S.add(this.vegetation.group); this.felled = new Felled(this.vegetation, this.ground); }
    await this.vegetation.grove(L.grove ?? ''); await this.landscape(id, progress); /* only now the sun stands where it belongs */ this.area = box; this.shadows.cover(box);
    if (this.audience !== 'off') await this.crowd.load().catch((e: unknown) => console.warn('No spectators', e));
    if (!this.wayside.ready) await this.wayside.load().then(() => { S.add(this.wayside.group); }, (e: unknown) => console.warn('No road things', e)); await this.wayside.settle(stage.land); if (stage.alps && !stage.data.circuit) { const r = this.roadside ?? new Roadside(); await r.load(stage.land).then(() => { this.roadside = r; }, (e: unknown) => console.warn('No roadside', e)); } lapLength.value = stage.n - 1; const soil = this.soilOf(stage.land, !!stage.data.circuit); this.stones.here = stage.land === 'forest' || stage.land === 'hellas'; this.terrain.wear(soil?.hill ?? null, box.min.y - 260, box.max.y + 260); progress('ground', 1); this.road.lay(world.strip, soil?.road ?? null, !!stage.data.circuit); progress('forest', 0.4); await pause(); this.vegetation.plant(); this.felled.clear(); this.effects.clear(); this.flames.clear(); progress('forest', 1);
    if (!this.cameras) this.cameras = this.eyes(stage); if (this.want) { this.cameras.wide = this.want.view; this.terrain.fine = this.want.fineGround; this.stones.reach = this.want.stones; } this.cameras.stage = way; this.cameras.bonnet = this.car.shape.bonnetCam;
    this.built = true;
    this.warmStage();
  }

  /** Revisit all variants after a lighting or vehicle change, even on a
   * cached track. The last settling frame also retires the old meshes. */
  warmStage(): void {
    this.settling = 4;
    this.wayside.warm = this.vegetation.warm = this.effects.warm = this.streaks.warm = true;
    this.cut();
  }
  private eyes(way: Way): Cameras { return new Cameras(this.camera, way, (x, z) => this.town ? -this.town.land.free(x, z) : this.clearance(x, z)); }
  /** The city, once somebody has been out there. */ city: City | null = null; /** It is on show. */ private get town(): City | null { return this.city && this.crew.parent === this.city.scene ? this.city : null; }
  /** Builds the city, or only gets it ready again. Its night has its own light, so whatever a stage has set is put aside. */
  async openCity(progress: (share: number) => void): Promise<City> {
    this.city ??= new City(); await this.city.build(this.renderer, progress); const night = await this.skyOf('night'); setWorld(this.world, night); this.lit = ''; U.sunColor.value.setRGB(0, 0, 0); U.haze.value.setRGB(0.050, 0.036, 0.042); U.glow.value.setRGB(0, 0, 0); U.fogDensity.value = 0; U.canopy.value = 1; U.beam.value = 1; U.frost.value.set(0, 0); U.wake.value = 0; const flat = { shape: (x: number, z: number) => this.city!.floor.height(x, z) } as Way; this.cameras ??= this.eyes(flat); this.cameras.stage = flat; this.cameras.bonnet = this.car.shape.bonnetCam; if (this.want) this.cameras.wide = this.want.view; return this.city;
  }
  /** One picture of the city. */
  drive(sim: Sim, prev: PoseState, a: number, real: number, s: number, pace = 1): void {
    const T = this.city!, dt = real * pace, c = sim.car, cam = this.camera, P = this.pos.set(prev.px + (c.px - prev.px) * a, prev.py + (c.py - prev.py) * a, prev.pz + (c.pz - prev.pz) * a), Q = this.quat.set(prev.qx, prev.qy, prev.qz, prev.qw).slerp(this.turn.set(c.qx, c.qy, c.qz, c.qw), a); U.time.value += dt; U.travel.value = (U.travel.value + c.speedForward * dt + 1 / NOISE) % (1 / NOISE); this.car.update(c, P, Q, c.wheels.map((w, i) => prev.comp[i] + (w.comp - prev.comp[i]) * a), c.wheels.map((w, i) => prev.spin[i] + (w.spin - prev.spin[i]) * a), dt);
    if (sim.lastImpact) this.cameras.bump(sim.lastImpact.speed * 0.2); T.floor.level = c.py; const level = T.floor.height(P.x, P.z), up = level - T.land.floor(P.x, P.z) > 1; U.town.value.y = level; this.cameras.update(c, P, Q, s, real); if (this.settling > 0) this.car.use(this.settling % 3); else this.car.detail(cam.position, this.sharp()); this.flames.update(dt, this.car.body.matrixWorld, this.vel.set(c.vx, c.vy, c.vz), c.input.nitrous && c.nitrous > 0); const k = this.cameras.amount; this.post.rush.value = this.effects.amount = k; this.streaks.snow = 0; this.streaks.update(dt, cam, this.car.body.matrixWorld, c.speed, k, U.brake.value, this.cameras.mode === 'chase' && !this.cameras.shot);
    T.update(dt, cam, P.x, P.z, level, up); this.motion(cam); this.effects.update(dt, cam.position); this.post.exposure.value = City.EXPOSURE * (this.want?.bright ?? 1); this.post.beamStrength.value = 0; this.post.setShutter(real); this.renderer.info.reset(); this.clock.begin(this.detail); if (!this.detail && this.settling === 0) this.parcel?.begin(); this.post.render(); this.parcel?.end(); this.clock.end(); if (this.settling > 0 && --this.settling === 0) { this.effects.warm = this.streaks.warm = false; forget(); }
  }
  private turn = new THREE.Quaternion();
  /** Draws everything of the city once, so that no program is made while driving. */ warmCity(): void { this.settling = 4; this.effects.warm = this.streaks.warm = true; this.cut(); }
  /** Metres to the nearest tree or its lowest branches, below 0 inside them. */
  clearance(x: number, z: number): number { const sc = this.world.scatter; let m = 99; const c = Math.floor((x + 1024) / 32), r = Math.floor((z + 1024) / 32); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (r + a) * 64 + c + b; for (let i = sc.treeStart[k]; i < sc.treeStart[k + 1]; i++) { const h = sc.trees[i * 8 + 3]; m = Math.min(m, Math.hypot(sc.trees[i * 8] - x, sc.trees[i * 8 + 2] - z) - (sc.trees[i * 8 + 5] > 2 ? 2.4 * Math.min(1.3, h) : 0.4)); } } return m; }
  /** Signs, start and finish for the way the stage is driven, and everything else beside the road. */
  dress(stage: Stage, way: Way, dark = this.night.on): void {
    if (this.things) drop(this.things);
    const track = stage.data.circuit, scatter = this.world.scatter;
    if (track) this.wayside.build([], []);
    else {
      const w = roadWorld(stage, scatter);
      this.wayside.build([...w.things, ...rallyBoards(way, stage.land === 'alps')], w.wires);
    }
    this.crowd.build(stage, scatter, this.audience, dark);
    this.things = track ? circuitFurniture(stage, way, scatter.obstacles) : furniture(stage, way, this.crowd.places.gatherings);
    this.scene.add(this.crowd.group, this.things);
    this.still = [...this.things.userData.still];
    this.shadows.renew();
    if (!track && stage.alps && this.roadside) {
      const g = this.roadside.build(stage);
      this.things.add(g); this.still.push(...g.userData.still);
    }
    this.night.lay([...(!track && stage.alps ? this.roadside?.lamps ?? [] : []), ...(this.things.userData.lamps as Lamp[] | undefined ?? [])]);
    this.posts = [...this.things.userData.posts, ...this.wayside.posts, ...this.crowd.posts];
    if (this.cameras) this.cameras.stage = way;
  }
  /** Signs, barriers, parked cars, billboards. */ readonly wayside = new RoadThings();
  /** Spectators, and how many. After a change on a stage that stands, call `dress` again. */ readonly crowd = new Crowd(); audience: Amount = (['off', 'few', 'many'] as const).find(a => a === new URLSearchParams(location.search).get('crowd')) ?? 'many';
  readonly ghost = new Ghost(); private roadside: Roadside | null = null; private things: THREE.Group | null = null;
  /** Frames until every shader has been used once. */ private settling = 0;

  /** A small tree has been run over. */
  snap(s: Snap): void { this.felled.add(s); this.shadows.renew(); /* its shadow goes with it */ this.effects.shed(s.x, s.y, s.z, s.h, s.vx, s.vz); this.cameras.bump(0.10 + s.loss * 0.14); }
  /** The picture jumps: start the smoothing afresh. */
  cut(): void { this.sinceCut = 0; }
  resize(w: number, h: number, ratio: number): void {
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); if (this.opt.offscreen && !this.target) { const c = this.renderer.domElement; this.target = new THREE.RenderTarget(c.width, c.height, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false }); this.renderer.setOutputRenderTarget(this.target); } // for tests: a WebGPU canvas cannot be shown on a machine without a graphics card
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  setScale(s: number): void { if (Math.abs(s - this.scaleNow) < 0.01) return; this.scaleNow = s; this.post.setScale(s); this.garage.sharp(s * (this.want?.wet === false ? 0.5 : 1)); }

  /** a = 0..1 between the last two physics states. */
  readonly governor: Governor; dynamic = true;
  /** Everything from the graphics page, at any time. `own`: what the player has set by hand and nobody else may change. Some of it makes the browser translate drawing programs anew, so this is for the page and for loading, not for the drive. */
  apply(p: Picture, limits: Limits, own: ReadonlySet<string> = new Set()): void {
    const was = this.want, R = this.renderer, G = this.governor, work = (q: Picture, l: Limits): string => JSON.stringify([{ ...q, crisp: 0, grain: 0, bright: 0, fringe: 0, vignette: 0, mist: 0, view: 0 }, { ...l, floor: 0 }]), same = !!was && work(was, G.limits) === work(p, limits) && own.size === this.own.size; this.want = p; this.own = own;
    /* sharpness and the like cost nothing: what adaptive graphics has found out still holds */ G.set(limits); if (!same) { G.fresh(); this.glide = this.tuned = 0; }
    if (this.smooth !== this.made) { const old = this.post; this.post = this.chain(); this.post.show(this.crew.parent as THREE.Scene ?? this.scene); this.post.exposure.value = old.exposure.value; old.dispose(); this.cut(); }
    const P = this.post; P.crisp.value = p.crisp; P.grain.value = p.grain; P.smear.value = p.smear; P.fringe.value = p.fringe; P.vignette.value = p.vignette; U.fogDensity.value = this.air * p.mist; if (this.cameras) this.cameras.wide = p.view; this.compose();
    if (SHADOWS[p.shadow]) { this.opt.shadow = SHADOWS[p.shadow]; this.shadows.resize(this.opt.shadow); this.night.sharp(this.opt.shadow.near / 2); } this.shadows.reach(p.reach); this.vegetation.want.shadow = p.reach;
    U.mirrors.value = p.wet ? 1 : 0; this.terrain && (this.terrain.fine = p.fineGround); this.streaks.many = p.air; this.garage.sharp(this.scaleNow * (p.wet ? 1 : 0.5));
    if (p.crowd !== this.audience) { this.audience = p.crowd; if (this.stage && this.things) this.dress(this.stage, this.cameras.stage); }
    if (was?.pixels !== p.pixels) this.onSize?.(); if (this.dynamic) this.setScale(G.scale); sharpen(p.aniso); this.tune(eased(p, this.glide, own)); if (was && was.texture !== p.texture) this.retexture(p.texture); else if (!was) pictures(R, p.texture, p.aniso);
  }
  /** Before `prepare`: what the graphics page says, so that everything is loaded and made the right way from the start. */ begin(p: Picture): void { this.want = this.now = p; if (!this.fixedGround) this.opt.ground = 2048 * p.texture; }
  /** Widest finished picture that is wanted. */ get widest(): number | 'full' { const p = this.want?.pixels ?? 2560; return p === Infinity ? 'full' : p; }
  /** Forget what adaptive graphics has found out, and show everything as it was chosen. */ anew(): void { this.governor.fresh(); this.glide = this.tuned = 0; if (this.want) this.tune(this.want); }
  /** Pictures that are on their way at another size. */ fetched: Promise<unknown> = Promise.resolve();
  /** Asked when the size of the finished picture has to be worked out again. */ onSize: (() => void) | null = null;
  /** What the chain after the scene is made of right now. Sunbeams need the map of shadows, which is there after the first picture of a stage. */
  private compose(): void { const p = this.want; if (p) this.post.set({ blur: p.smear > 0 ? p.samples : 0, touch: p.touch, glow: p.glow, beams: p.beams > 0 && this.drawn > 0 && (this.post.beamsOn || !this.night.on) }, this.shadows); }
  /** Other sizes for the pictures on trees and ground, while the game goes on. */
  private retexture(k: number): void { if (!this.fixedGround) this.opt.ground = 2048 * k; this.fetched = Promise.all([this.fetched, finer(k, nextPicture).catch(e => console.warn('Pictures', e)), this.soil && this.terrain ? this.soften(LANDS[this.soil], this.soil, () => undefined).catch(e => console.warn('Ground', e)) : null]); }
  /** The address says how fine the ground is. */ fixedGround = false;
  /** Whatever is a mere number for the graphics card: distances, shares, steps. Called while driving as well, whenever adaptive graphics glides a little. */
  private tune(p: Picture): void {
    const V = this.vegetation, w = V.want; this.opt.quality = p.forest; w.trees = p.trees; w.plants = U.dense.value = p.plants; w.meadow = U.meadow.value = p.meadow; U.relief.value = p.relief; if (this.stones) this.stones.reach = p.stones; this.car.fault = p.car; this.wayside.reach = p.things; this.crowd.detail = p.people; this.effects.clouds = p.dust; this.effects.bits = p.bits; this.post.steps.value = Math.max(1, p.beams); this.now = p; V.again();
  }
  /** The picture as it is right now, with what adaptive graphics has taken back. */ now: Picture | null = null;
  /** How much simpler than chosen the picture is right now, 0-1. */ get eased(): number { return this.glide; }
  /** After every picture: how long since the last one, and how long the processor worked, in seconds. */
  pace(gap: number, processor: number): void {
    const G = this.governor; if (this.dynamic && G.picture(gap, this.clock.ms / 1000, processor)) { this.setScale(G.scale); this.clock.clear(); }
    // Adaptive graphics never jumps: from one end to the other it takes some eight seconds, and trees and grass that come or go do so one by one
    if (this.want && this.glide !== G.ease) { this.glide += Math.sign(G.ease - this.glide) * Math.min(Math.abs(G.ease - this.glide), 0.12 * Math.min(gap, 0.1)); if (Math.abs(this.glide - this.tuned) > 0.02 || this.glide === G.ease) { this.tuned = this.glide; this.tune(eased(this.want, this.glide, this.own)); } }
  }
  private tuned = 0;
  frame(sim: Sim, prev: PoseState, a: number, real: number, info: { distance: number; time: number; s: number }, pace = 1): void {
    const dt = real * pace; // everything that moves in the world. Eyes, cameras and smoothing stay on the player's clock
    const c = sim.car, P = this.pos.set(prev.px + (c.px - prev.px) * a, prev.py + (c.py - prev.py) * a, prev.pz + (c.pz - prev.pz) * a), Q = this.quat.set(prev.qx, prev.qy, prev.qz, prev.qw).slerp(new THREE.Quaternion(c.qx, c.qy, c.qz, c.qw), a);
    U.time.value += dt; U.wake.value = Math.min(1.2, (c.speed / 40) ** 2); U.travel.value = (U.travel.value + c.speedForward * dt + 1 / NOISE) % (1 / NOISE); this.car.update(c, P, Q, c.wheels.map((w, i) => prev.comp[i] + (w.comp - prev.comp[i]) * a), c.wheels.map((w, i) => prev.spin[i] + (w.spin - prev.spin[i]) * a), dt);
    if (sim.lastImpact) this.cameras.bump(sim.lastImpact.speed * 0.2); this.cameras.update(c, P, Q, info.s, real); if (this.settling > 0) this.car.use(this.settling % 3); else this.car.detail(this.camera.position, this.sharp()); this.felled.update(dt, this.camera.position); this.flames.update(dt, this.car.body.matrixWorld, this.vel.set(c.vx, c.vy, c.vz), c.input.nitrous && c.nitrous > 0); const k = this.cameras.amount; this.post.rush.value = this.effects.amount = k; this.streaks.update(dt, this.camera, this.car.body.matrixWorld, c.speed, k, U.brake.value, this.cameras.mode === 'chase' && !this.cameras.shot);
    { const L = LANDS[this.land]; this.streaks.snow = L.flakes ? L.flakes * Math.max(0, Math.min(1, (P.y - U.snowline.value + 30) / 90)) : 0; }
    this.night.update(this.car.body.matrixWorld, this.car.headlights);
    // After a camera change the smoothing starts afresh: every frame counts equally until enough have been collected
    const cam = this.camera; this.motion(cam); this.post.beamStrength.value = this.beamsBase;
    this.renderer.info.reset(); this.clock.begin(this.detail); if (!this.detail && this.settling === 0) this.parcel?.begin(); // not while a stopwatch runs on every pass, nor while programs are being built
    this.dome.position.copy(cam.position); this.frustum.setFromProjectionMatrix(U.viewProj.value, this.renderer.coordinateSystem); this.terrain.update(cam.position, this.frustum); this.road.update(cam.position, this.frustum); this.stones.update(cam.position, this.frustum, this.ground(cam.position.x, cam.position.z)); const moved = this.shadows.follow(P, this.ahead.set(c.F[0], c.F[1], c.F[2]), this.night.on ? 3.5 : this.now?.follow ?? 9, this.night.on), at = moved ? this.shadows.nearCentre : null; this.wayside.update(cam.position, moved ? null : this.frustum); for (const q of this.still) q.update(cam.position, this.frustum, at); this.effects.update(dt, cam.position);
    this.vegetation.update(cam, at, this.opt.quality, this.frustum, this.night.on ? { at: P, ahead: this.ahead } : null); this.crowd.update(dt, cam, c, this.night.on, moved, this.renderer.domElement.height * this.scaleNow);
    // Eyes adapt to how much sky is above; the car's ambient light follows the clearing it is in
    const sky = this.skyAt(P.x, P.z), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), ahead = (d: number) => this.skyAt(cam.position.x + fwd.x * d, cam.position.z + fwd.z * d), se = ahead(0) * 0.35 + ahead(14) * 0.35 + ahead(34) * 0.30, into = Math.max(0, fwd.dot(U.sunDir.value) - 0.45) / 0.55, want = this.night.on ? 1 : 1.0 / (0.30 + 0.70 * se) / (1 + (this.land === 'midvinter' ? 0.6 : 1.7) /* where all is white nobody needs to squint for the sun alone */ * into * (0.3 + 0.7 * se)); this.exposure += (want - this.exposure) * Math.min(1, real * 1.6 + (this.sinceShadow++ < 3 ? 1 : 0)); U.ambient.value = 1; this.post.exposure.value = this.exposure * this.exposureBase * (this.want?.bright ?? 1); this.carSky(sky); this.post.setShutter(real);
    this.post.render(); this.parcel?.end(); this.clock.end(); this.renderer.info.render.drawCalls -= this.vegetation.gaps; if (this.drawn++ === 0 || !this.post.beamsOn && !this.night.on) this.compose(); if (this.settling > 0 && --this.settling === 0) { this.wayside.warm = this.vegetation.warm = this.effects.warm = this.streaks.warm = false; forget(); }
  }
  private frustum = new THREE.Frustum(); private ahead = new THREE.Vector3(); /** Walls, fences, posts: drawn in stretches. */ private still: Still[] = []; private drawn = 0; private lastEye = new THREE.Vector3(1e9, 0, 0); private sinceCut = 0; private dome!: THREE.Mesh;
  exposureBase = LANDS.forest.exposure; private stones!: Pebbles;
  private carSky(v: number): void { U.canopy.value = 0.45 + 0.55 * v; }
  private skyAt(x: number, z: number): number { const n = 1024, i = Math.max(0, Math.min(n - 1, Math.floor((x + 1024) / 2))), j = Math.max(0, Math.min(n - 1, Math.floor((z + 1024) / 2))); return this.world.scatter.sky[j * n + i] / 255; }
}

export interface PoseState { px: number; py: number; pz: number; qx: number; qy: number; qz: number; qw: number; comp: number[]; spin: number[] }
export const makePose = (): PoseState => ({ px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, qw: 1, comp: [0, 0, 0, 0], spin: [0, 0, 0, 0] });
export function savePose(sim: Sim, p: PoseState): void { const c = sim.car; p.px = c.px; p.py = c.py; p.pz = c.pz; p.qx = c.qx; p.qy = c.qy; p.qz = c.qz; p.qw = c.qw; for (let i = 0; i < 4; i++) { p.comp[i] = c.wheels[i].comp; p.spin[i] = c.wheels[i].spin; } }
export { DT, float };
