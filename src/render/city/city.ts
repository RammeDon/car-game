import * as THREE from 'three/webgpu';
import { settle, type Town } from '../../city/blocks.ts';
import { CityGround, Land } from '../../city/land.ts';
import { weave } from '../../city/net.ts';
import { CROSSING, spot } from '../../city/plan.ts';
import { type N, U } from '../shared.ts';
import { cameraPosition, normalize, positionWorld, uniform, vec4 } from '../tsl.ts';
import { Atlas } from './atlas.ts';
import { houses, signs } from './houses.ts';
import { CityMaps, heaven } from './light.ts';
import { decks, floorOf, MATT, Mirror, paint } from './streets.ts';
import { furniture, lamps, landmarks, rails, trees } from './things.ts';

const breath = (): Promise<void> => new Promise(f => setTimeout(f, 0));
/** The city at night as a picture. Made once, when somebody goes out for the first time. */
export class City {
  static readonly EXPOSURE = 1.5; readonly scene = new THREE.Scene(); /** Ground for the camera and for smoke. */ readonly floor: CityGround; readonly land: Land; readonly town: Town; maps!: CityMaps; atlas!: Atlas; mirror!: Mirror; private sky!: THREE.Mesh; /** The lamps overhead, for paint and rubber. */ private over = new THREE.DirectionalLight(0xffffff, 1); /** Light that falls on the car, following its place. */ readonly around = uniform(new THREE.Color(1, 1, 1)); ready = false; private lit = [0.3, 0.3, 0.3];
  constructor() { this.land = new Land(weave()); this.town = settle(this.land); this.floor = this.ground(); }
  /** Ground for one more car. */ ground(): CityGround { return new CityGround(this.land); }
  async build(renderer: THREE.WebGPURenderer, progress: (share: number) => void): Promise<void> {
    if (this.ready) return; const S = this.scene, add = (...o: THREE.Object3D[]): void => { for (const m of o) S.add(m); }; this.atlas = new Atlas(); progress(0.2); await breath(); this.maps = new CityMaps(this.land, this.town, p => this.atlas.colour(p)); progress(0.4); await breath(); this.mirror = new Mirror(0.4); add(this.mirror.target);
    add(houses(this.town, this.maps), signs(this.town, this.atlas, this.maps)); progress(0.5); await breath(); add(floorOf(this.land, this.maps, this.mirror), decks(this.land, this.maps, this.mirror), decks(this.land, this.maps, null), paint(this.land.net, this.maps)); progress(0.6); await breath(); add(...lamps(this.town, this.maps), rails(this.town, this.maps), trees(this.town, this.maps), ...furniture(this.town, this.land.net, this.atlas, this.maps), ...landmarks(this.land.net, this.maps)); progress(0.7); await breath();
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), d = normalize(positionWorld.sub(cameraPosition)); m.colorNode = vec4(heaven(d.y, d), 1); this.sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 40, 20), m); this.sky.frustumCulled = false; this.sky.renderOrder = 5; add(this.sky);
    // What bodywork mirrors: the crossing, seen once from the height of a car
    const cube = new THREE.CubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false }), eye = new THREE.CubeCamera(0.5, 3200, cube), [x, z] = spot(CROSSING), beam = U.beam.value, on = U.carOn.value; U.beam.value = 0; U.carOn.value = 0; U.eye.value.set(x, 2.2, z); eye.position.set(x, 2.2, z); eye.updateMatrixWorld(true); this.sky.position.copy(eye.position); this.sky.updateMatrixWorld(true); const dull = floorOf(this.land, this.maps, null); add(dull); eye.layers.enable(MATT); eye.update(renderer as never, S); S.remove(dull); U.beam.value = beam; U.carOn.value = on;
    const map = (new THREE.PMREMGenerator(renderer as never) as unknown as { fromCubemap(t: THREE.Texture): THREE.RenderTarget }).fromCubemap(cube.texture).texture; cube.dispose(); S.environment = map; S.add(this.over, this.over.target); S.userData.hall = { map, gain: this.around as N, more: (p: N, dir: N) => this.maps.lampsSeen(p, dir) }; progress(1); this.ready = true;
  }
  /** Before every picture. `level`: how high the ground under the car is, for the mirror in the street. */
  update(dt: number, cam: THREE.PerspectiveCamera, x: number, z: number, level: number, up: boolean): void {
    this.mirror.tune(cam); this.sky.position.copy(cam.position); this.sky.updateMatrixWorld(true); this.mirror.target.position.y = level + (up ? 0.012 : 0); this.mirror.target.updateMatrixWorld(true); const now = up ? [0.75, 0.5, 0.3] : this.maps.bright(x, z), k = 1 - Math.exp(-dt * 7); this.lit = this.lit.map((v, i) => v + (Math.min(1.6, now[i]) - v) * k); U.townLight.value.setRGB(this.lit[0] * 0.34, this.lit[1] * 0.34, this.lit[2] * 0.34); this.over.color.setRGB(this.lit[0], this.lit[1], this.lit[2]); this.over.intensity = 1.5; this.over.target.position.set(x, level, z); this.over.position.set(x + cam.matrixWorld.elements[8] * 2.2, level + 7, z + cam.matrixWorld.elements[10] * 2.2); this.over.updateMatrixWorld(); this.over.target.updateMatrixWorld(); this.around.value.setRGB(...this.lit.map(v => 0.55 + v * 0.85) as [number, number, number]);
  }
}
