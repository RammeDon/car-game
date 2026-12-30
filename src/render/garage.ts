import * as THREE from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Album, BASE } from './assets.ts';
import type { Brand } from '../game/brands.ts';
import { noiseAt } from './ground.ts';
import { NeonSign } from './neonsign.ts';
import { underglow, carShade, type N, U } from './shared.ts';
import { attribute, cameraPosition, cross, dot, float, Fn, mat3, mix, normalize, positionWorld, reflector, smoothstep, step, texture, uniform, uv, varying, vec2, vec3, vec4 } from './tsl.ts';

/** Where the camera stands on each screen: angle around the car from its nose (degrees, positive to its left), height, distance, what it looks at, and how far the car moves aside for the text. */
export interface Angle { turn: number; lift: number; far: number; at: [number, number, number]; fov: number; aside: number }
export const ANGLES: Record<string, Angle> = {
  title: { turn: 17, lift: 6.5, far: 6.6, at: [0, -0.12, 0], fov: 41, aside: 0 }, home: { turn: 27, lift: 5, far: 7.6, at: [0, -0.05, 0], fov: 40, aside: 0.55 },
  career: { turn: -24, lift: 7, far: 8.2, at: [0, 0.6, 0], fov: 42, aside: 0 }, weekend: { turn: -38, lift: 5, far: 6.7, at: [0, 0.88, 0], fov: 38, aside: 1.6 }, standings: { turn: 112, lift: 6, far: 7.0, at: [0, 0.8, 0], fov: 42, aside: 0 }, sign: { turn: 41, lift: 3, far: 6.6, at: [0, 0.84, 0], fov: 38, aside: 1.7 }, podium: { turn: 14, lift: 2.5, far: 6.2, at: [0, 0.2, 0], fov: 40, aside: 0.4 }, champion: { turn: 14, lift: 2.5, far: 6.2, at: [0, 0.2, 0], fov: 40, aside: 0.4 },
  plan: { turn: -38, lift: 5, far: 6.7, at: [0, 0.88, 0], fov: 38, aside: 1.6 }, car: { turn: 56, lift: 1.5, far: 6.3, at: [0, 0.80, -0.1], fov: 36, aside: 1.65 },
  brands: { turn: 64, lift: 4, far: 5.9, at: [-1.7, 1.42, -0.1], fov: 40, aside: 0.15 }, music: { turn: 211, lift: 5, far: 6.8, at: [0, 0.88, 0], fov: 38, aside: 2.15 }, graphics: { turn: 47, lift: 2.5, far: 6.6, at: [0, 0.72, 0], fov: 38, aside: 0.35 }, verdict: { turn: 28, lift: 6, far: 5.6, at: [0, 0.8, 0], fov: 38, aside: 2.4 }, options: { turn: 52, lift: 1.5, far: 3.5, at: [0.7, 0.42, 1.25], fov: 36, aside: 1.0 },
  tune: { turn: 47, lift: 2.5, far: 6.6, at: [0, 0.72, 0], fov: 38, aside: 0.35 }, setups: { turn: 47, lift: 2.5, far: 6.6, at: [0, 0.72, 0], fov: 38, aside: 0.35 }, name: { turn: 47, lift: 2.5, far: 6.6, at: [0, 0.72, 0], fov: 38, aside: 0.35 },
  stages: { turn: -24, lift: 7, far: 8.2, at: [0, 0.6, 0], fov: 42, aside: 0 }, records: { turn: 112, lift: 6, far: 7.0, at: [0, 0.8, 0], fov: 42, aside: 0 }, controls: { turn: -128, lift: 9, far: 7.0, at: [0, 0.6, 0], fov: 40, aside: 1.9 }, credits: { turn: 3, lift: 3, far: 7.4, at: [0, 1.35, -1], fov: 40, aside: 0 }, loading: { turn: 8, lift: 1.5, far: 4.6, at: [0, 0.75, 0], fov: 34, aside: 0 },
};

/** Size of the mirrored picture in the floor, as a share of the whole. */ const MIRROR = 0.42;
/** Where the sign of the maker hangs: behind the bonnet, seen from where one looks at cars. */ const SIGN = { at: [-4.7, 1.93, -0.55] as [number, number, number], turn: 62 * Math.PI / 180 };

// Six groups of lamps, computed apart and only as brightness: tubes, the one that flickers, the town | neon, glow under the car, sodium lamps. Three share one map.

/** Colour of the light and how strong it is: tubes and the one that flickers a little green, the town violet, lamps of sodium. The neon follows the car. */
const TUBE = [0.78, 1.0, 0.84], CITY = [0.40, 0.42, 1.0], WARM = [1.0, 0.46, 0.13];
interface Part { vertices: number; triangles: number; index: number; min: number[]; max: number[]; /** Glass: brightest point of each group. */ top?: number[]; with: Record<string, [at: number, items: number, bytes: 1 | 2]> }
type Info = Record<string, Part> & { scale: Record<string, number[]>; lines: [group: number, power: number, wide: number, ...ends: number[]][] };
/** How strong each group is, set by eye after the light was computed. */ const GAIN = { tube: 1.0, flick: 1.1, city: 0.85, neon: 1.5, under: 1.2, warm: 2.4 };
/** What `tint` was asked for, as light. Reds and blues look darker than orange and get a little more. */
const light = (css: string): THREE.Color => { const c = new THREE.Color(css), l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; return c.multiplyScalar(Math.min(1.35, 0.30 / Math.max(l, 0.05))); };

/** Turns the three groups in the car's mirror map into colours. The town only shines from the ramp, so its violet is mixed in from there. */
class Colours extends (THREE as unknown as { TempNode: new (type: string) => any }).TempNode {
  constructor(private cold: N, private neon: N, private warm: N) { super('mat3'); }
  setup(b: { context: { getUV(n: unknown, b: unknown): N } }): N {
    const d = b.context.getUV(this, b), k = smoothstep(0.72, 0.97, dot(normalize(d), vec3(0.12, 0.06, -0.99))), c = mix(vec3(...TUBE), vec3(...CITY).mul(1.5), k).mul(this.cold).toVar(), n = this.neon, w = this.warm;
    return mat3(vec3(c.x, n.x, w.x), vec3(c.y, n.y, w.y), vec3(c.z, n.z, w.z));
  }
}

/**
 * The home screen: an underground car park at night. Its light was computed beforehand (tools/blender/carpark.py), six groups of lamps
 * apart, so it costs next to nothing to draw, every group can be switched and the neon takes the colour of the car. Only the car and the
 * wet floor are worked out live.
 */
export class Garage {
  readonly scene = new THREE.Scene(); /** How bright each group is, 0-1: tubes and town, sodium lamps, neon. */ readonly cold = uniform(0); readonly warm = uniform(0); readonly neon = uniform(0);
  private angle: Angle = { ...ANGLES.title }; private want: Angle = ANGLES.title; private speed = 1.6; private t = 0; private on = 0; /** The player's own turn of the car, radians, and how far they came closer. */ private spin = 0; private tip = 0; free = false;
  private at = new THREE.Vector3(); private side = new THREE.Vector3(); private maps = new Album(); private mirrored: { resolutionScale: number } | null = null;
  /** Colour of the neon now and where it is going. */ private hue = uniform(light('#2f9bff')); private next = this.hue.value.clone();
  /** The town at the top of the ramp and the tube that is about to die. */ private city = uniform(0); private flick = uniform(0); private under = uniform(0);
  /** Rows: colour times strength of each group. */ private groups = [uniform(new THREE.Matrix3()), uniform(new THREE.Matrix3())];

  /** The sign of the maker, hanging behind the car. */ private sign = new NeonSign(this.hue as N, this.neon as N);
  maker(b: Brand): void { this.sign.show(b); }
  /** The colour of all neon, any CSS colour. Fades over in half a second. May be called before `load`. */
  tint(css: string): void { this.next.copy(light(css)); if (!this.on) this.hue.value.copy(this.next); }

  async load(renderer: THREE.WebGPURenderer): Promise<void> {
    const map = (n: string, srgb = true, repeat = false) => this.maps.add(`garage/${n}.webp`, srgb, repeat, !/^(art|stains|props_c)$/.test(n)) /* what is painted can be packed. Soft light would show steps */, [info, bin, tiles, stains, art, ground, bump, hallA, hallB, propC, propA, propB, floorA, floorB, sky] = await Promise.all([fetch(BASE + 'garage/garage.json').then(r => r.json() as Promise<Info>), fetch(BASE + 'garage/garage.bin').then(r => r.arrayBuffer()), map('tiles', true, true), map('stains'), map('art'), map('ground', false), map('bump', false, true), map('hall_a'), map('hall_b'), map('props_c'), map('props_a'), map('props_b'), map('floor_a'), map('floor_b'), new HDRLoader().setDataType(THREE.HalfFloatType).loadAsync(BASE + 'garage/sky.hdr')]);
    const env = (new THREE.PMREMGenerator(renderer as never) as unknown as { fromEquirectangular(t: THREE.Texture): THREE.RenderTarget }).fromEquirectangular(sky).texture; sky.dispose();
    this.scene.userData.hall = { map: env, gain: new Colours(this.cold.mul(1.35), this.hue.mul(this.neon).mul(1.7), vec3(...WARM).mul(this.warm).mul(1.3)) };

    const part = (name: string, m: THREE.Material): THREE.Mesh => {
      const q = info[name], n = q.vertices, g = new THREE.BufferGeometry(), size = q.max.map((v, i) => v - q.min[i]), P = new Float32Array(n * 3), pos = new Uint16Array(bin, q.with.position[0], n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = q.min[k] + pos[i * 4 + k] / 65535 * size[k]; g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      for (const [k, [at, items, bytes]] of Object.entries(q.with)) if (k !== 'position') g.setAttribute(k, new THREE.BufferAttribute(bytes === 2 ? new Uint16Array(bin, at, n * items) : new Uint8Array(bin, at, n * items), items, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, q.index, q.triangles * 3), 1)); const mesh = new THREE.Mesh(g, m); mesh.name = name; mesh.matrixAutoUpdate = false; this.scene.add(mesh); return mesh;
    };
    const S = info.scale, [GA, GB] = this.groups as N[], down = (a: N): N => vec2(a.x, a.y.oneMinus()), at = down(uv()), plain = (c: N): THREE.MeshBasicNodeMaterial => { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }); m.colorNode = vec4(this.haze(c), 1); return m; }, lamps = (a: N, b: N, n: string): N => a.mul(vec3(...S[n + '_a'])).mul(GA).add(b.mul(vec3(...S[n + '_b'])).mul(GB));
    // Concrete: grey tiles laid on each wall, stains over them, then what was sprayed on it
    const kind = attribute('kind', 'vec4').mul(255), axis = kind.x, p = positionWorld, on = varying(mix(mix(p.zy, p.xz, step(0.5, axis)), p.xy, step(1.5, axis))).div(2.6), layer = [0, 1, 2].map(k => float(1).sub(kind.y.sub(k).abs()).max(0)), base = varying(vec3(0.235, 0.232, 0.225).mul(layer[0]).add(vec3(0.200, 0.198, 0.192).mul(layer[1])).add(vec3(0.150, 0.149, 0.146).mul(layer[2]))), pick = varying(vec3(layer[0], layer[1], layer[2]));
    const paint = texture(art, down(attribute('art', 'vec2'))), rough = dot(texture(tiles, on).xyz, pick).mul(2).toVar(), wall = mix(base.mul(rough).mul(texture(stains, at).xyz).mul(2), paint.xyz.mul(rough.mul(0.35).add(0.65)), paint.w); const gaze = normalize(cameraPosition.sub(p)), run = noiseAt(vec2(p.x.mul(0.33), p.z.mul(0.021))).x, sheen = pick.z.mul(float(1).sub(gaze.y.max(0)).pow(5)).mul(smoothstep(-15, -27, p.z).pow(1.5)).mul(run.mul(0.7).add(0.35)).mul(rough.mul(0.5).add(0.5)).mul(this.city).mul(0.22); /* the wet ramp throws the sky back */ part('hall', plain(wall.mul(lamps(texture(hallA, at).xyz, texture(hallB, at).xyz, 'hall')).add(vec3(0.52, 0.40, 1.0).mul(sheen))));
    part('props', plain(texture(propC, at).xyz.mul(S.props_c[0]).mul(lamps(texture(propA, at).xyz, texture(propB, at).xyz, 'props')))); const square = (k: string): N => attribute(k, 'vec4').xyz.pow(2); part('dense', plain(varying(square('tone').mul(lamps(square('a'), square('b'), 'dense')))));
    // Glass that shines: nearly white inside, the colour is in the air around it
    const G: N[] = [vec3(...TUBE).mul(this.cold).mul(0.36), vec3(...TUBE).mul(this.flick).mul(0.36), vec3(1).mul(this.city), mix(vec3(0.75), this.hue, 0.72).mul(this.neon).mul(0.45), vec3(0), vec3(...WARM).mul(this.warm).mul(0.2)], chosen = (g: N, top?: number[]): N => G.map((c, i) => c.mul(top?.[i] ?? 1).mul(float(1).sub(g.sub(i).abs()).max(0))).reduce((a, b) => a.add(b)), own = attribute('glow', 'vec4'); part('glow', plain(varying(own.xyz.pow(2).mul(chosen(own.w.mul(255), info.glow.top)))));
    this.halos(info.lines, chosen);

    // Wet concrete: puddles are mirrors, damp patches smear what they show, dry concrete hardly shines
    const q = positionWorld.xz, tile = q.mul(1 / 2.6), seen = texture(ground, at).toVar(), grain = texture(bump, tile).toVar(), turn = grain.xy.sub(0.5).toVar(), wet = smoothstep(0.40, 0.62, seen.y.add(grain.z.sub(0.5).mul(0.10))).toVar();
    // The mirrored hall is only ever seen blurred: 0.42 of the picture is enough
    const R = reflector({ resolutionScale: MIRROR, generateMipmaps: true, bounces: false }); this.mirrored = R.reflector; R.target.rotateX(-Math.PI / 2); this.scene.add(R.target); const flat = R.uvNode;
    const mirror = Fn(() => { const shift = turn.mul(mix(float(0.06), float(0.006), wet)), blur = mix(float(3.3), float(0.55), wet); let s: N = vec3(0); for (const [x, y] of [[0, 0], [0.004, 0.011], [-0.004, -0.011], [0.005, -0.006], [-0.005, 0.006]]) s = s.add(R.sample(flat.add(shift).add(vec2(x, y).mul(wet.oneMinus().mul(1.4).add(0.12)))).level(blur).xyz); return s.div(5); })();
    const look = normalize(cameraPosition.sub(positionWorld)), f = float(1).sub(look.y.max(0)).pow(5).mul(0.94).add(0.05), A = texture(floorA, at).xyz.mul(vec3(...S.floor_a)).mul(GA).mul(carShade(positionWorld).mul(0.35).add(0.65)), B = texture(floorB, at).xyz.mul(vec3(...S.floor_b)).mul(GB);
    const line = smoothstep(0.47, 0.53, seen.x).mul(0.80), dry = vec3(0.180, 0.179, 0.175).mul(texture(tiles, tile).z).mul(2).mul(seen.z.mul(2)), stone = mix(dry, vec3(0.34, 0.335, 0.32), line).mul(mix(float(1), float(0.5), wet)); part('floor', plain(stone.mul(A.add(B)).add(underglow(positionWorld).mul(this.under)).add(mirror.mul(f).mul(mix(float(0.34), float(1.12), wet)))));
    this.sign.group.position.set(...SIGN.at); this.sign.group.rotation.y = SIGN.turn; this.scene.add(this.sign.group); this.street(); this.dust();
  }
  /** Air: thin haze towards the far end, lit by what shines there. */
  private haze(c: N): N { const far = positionWorld.sub(cameraPosition).length(), back = smoothstep(2, -22, positionWorld.z); return mix(c, mix(this.hue.mul(this.neon).mul(0.020), vec3(...CITY).mul(this.city).mul(0.05), back).add(vec3(0.004, 0.006, 0.006).mul(this.cold)), smoothstep(4, 34, far).mul(0.45)); }
  /** Light in the damp air around every lamp: flat strips that always face the camera. */
  private halos(lines: Info['lines'], chosen: (g: N) => N): void {
    const n = lines.length, a = new Float32Array(n * 16), b = new Float32Array(n * 16), k = new Float32Array(n * 16), index: number[] = []; lines.forEach(([group, power, wide, ...e], i) => { for (let j = 0; j < 4; j++) { a.set([...e.slice(0, 3), j % 2 ? 1 : -1], (i * 4 + j) * 4); b.set([...e.slice(3, 6), j < 2 ? -1 : 1], (i * 4 + j) * 4); k.set([group, power, wide, Math.hypot(e[3] - e[0], e[4] - e[1], e[5] - e[2]) / 2], (i * 4 + j) * 4); } index.push(i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('endA', new THREE.BufferAttribute(a, 4)); g.setAttribute('endB', new THREE.BufferAttribute(b, 4)); g.setAttribute('lampK', new THREE.BufferAttribute(k, 4)); g.setIndex(index);
    const A = attribute('endA', 'vec4'), B = attribute('endB', 'vec4'), L = attribute('lampK', 'vec4'), axis = normalize(B.xyz.sub(A.xyz)), mid = A.xyz.add(B.xyz).mul(0.5), view = normalize(mid.sub(cameraPosition)), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false }), along = B.w.mul(L.w.add(L.z)), spot = mid.add(axis.mul(along)).toVar();
    m.positionNode = spot.add(normalize(cross(axis, view.add(vec3(0, 0.0001, 0)))).mul(A.w.mul(L.z))).sub(normalize(spot.sub(cameraPosition)).mul(L.z.mul(0.35))); const x = varying(along), y = varying(A.w.mul(L.z)), V = varying(L), far = vec2(x.abs().sub(V.w).max(0), y).length().div(V.z), c = varying(mix(chosen(L.x), this.hue.mul(this.neon).mul(0.8), float(1).sub(L.x.sub(3).abs()).max(0)).mul(L.y)); m.colorNode = vec4(c.mul(far.oneMinus().max(0).pow(3.5)).mul(0.045), 1);
    const mesh = new THREE.Mesh(g, m); mesh.name = 'halos'; mesh.frustumCulled = false; mesh.renderOrder = 6; this.scene.add(mesh);
  }
  /** Mist and rain where the ramp is open to the sky. */
  private street(): void {
    const g = new THREE.BufferGeometry(), P: number[] = [], T: number[] = [], I: number[] = []; for (const [i, z] of [-13.9, -16.5, -19.5, -23, -27].entries()) { const y = z > -13.5 ? 0 : (-13.5 - z) * 0.181; P.push(-1.2, y - 0.1, z, 4.6, y - 0.1, z, 4.6, y + 3.2, z, -1.2, y + 3.2, z); T.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(...[0, 1, 2, 0, 2, 3].map(k => k + i * 4)); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false }), p = positionWorld, w = noiseAt(vec2(p.x.mul(0.055).add(p.z.mul(0.31)).add(U.time.mul(0.004)), p.y.mul(0.075).add(U.time.mul(0.0035)))).x, v = noiseAt(vec2(p.x.mul(0.021).sub(U.time.mul(0.003)), p.y.mul(0.05).add(p.z.mul(0.17)))).y, e = uv(); m.colorNode = vec4(vec3(...CITY).mul(this.city).mul(w.mul(0.5).add(v.mul(0.5))).mul(smoothstep(0, 0.10, e.x)).mul(smoothstep(1, 0.90, e.x)).mul(smoothstep(1.0, 0.45, e.y)).mul(smoothstep(0, 0.06, e.y)).mul(0.045), 1); const mist = new THREE.Mesh(g, m); mist.renderOrder = 5; this.scene.add(mist);
    const n = 520, S = new Float32Array(n * 4), r = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); for (let i = 0; i < n; i++) S.set([-1.1 + Math.random() * 5.6, Math.random(), -14 - Math.random() * 16, 0.7 + Math.random() * 0.6], i * 4); r.index = q.index; r.setAttribute('position', q.attributes.position); r.setAttribute('uv', q.attributes.uv); r.setAttribute('drop', new THREE.InstancedBufferAttribute(S, 4)); r.instanceCount = n;
    const k = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), d = attribute('drop', 'vec4'), fall = d.y.add(U.time.mul(d.w).mul(1.15)).fract(); k.positionNode = vec3(d.x.add(fall.mul(0.25)), float(6.4).sub(fall.mul(6.4)), d.z); k.scaleNode = vec2(0.007, 0.34); k.colorNode = vec4(vec3(0.60, 0.62, 1.0).mul(this.city).mul(smoothstep(0.5, 0.1, uv().y.sub(0.5).abs())).mul(0.20), 1); const rain = new THREE.Mesh(r, k); rain.frustumCulled = false; rain.renderOrder = 7; this.scene.add(rain);
  }
  /** Specks of dust floating through the light. */
  private dust(): void {
    const n = 130, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = (Math.random() - 0.5) * 9; P[i * 3 + 1] = 0.2 + Math.random() * 2.3; P[i * 3 + 2] = (Math.random() - 0.5) * 11; } const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('speck', new THREE.InstancedBufferAttribute(P, 3)); g.instanceCount = n;
    const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), s = attribute('speck', 'vec3'), t = U.time.mul(0.10); m.positionNode = s.add(vec3(t.add(s.y.mul(7)).sin().mul(0.35), t.mul(1.3).add(s.x.mul(5)).sin().mul(0.22), t.mul(0.8).add(s.z.mul(3)).cos().mul(0.35))); m.scaleNode = vec2(0.005); const r = uv().sub(0.5).length(); m.colorNode = vec4(mix(vec3(0.7, 0.9, 0.85).mul(this.cold), this.hue.mul(this.neon), smoothstep(-2, 2, s.x)).mul(smoothstep(0.5, 0.1, r)).mul(0.20), 1);
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7; this.scene.add(mesh);
  }

  /** Give the memory back while the player is out on a stage. */
  sleep(): void { this.maps.sleep(); for (const t of (this.mirrored as unknown as { renderTargets: Map<unknown, THREE.RenderTarget> } | null)?.renderTargets.values() ?? []) t.setSize(1, 1); }
  /** All pictures are there again, and the hall can be shown. */ get ready(): boolean { return this.maps.ready; }
  /** At another resolution of the whole picture the mirror in the floor follows. */ sharp(scale: number): void { if (this.mirrored) this.mirrored.resolutionScale = MIRROR * scale; }
  /** The camera has arrived, the lamps are lit and nobody turns the car: very little moves now. */ get still(): boolean { const a = this.angle, w = this.want; return this.on > 3 && Math.abs((w.turn - a.turn + 540) % 360 - 180) < 0.05 && Math.abs(w.lift - a.lift) + Math.abs(w.far - a.far) + Math.abs(w.aside - a.aside) + Math.abs(this.spin) < 0.02; }
  /** Go to the place for a screen. `at once` for the first look and after a drive. */
  show(screen: string, atOnce = false): void { const a = ANGLES[screen]; if (!a) return; this.want = a; this.speed = 0.3; if (atOnce) { this.angle = { ...a, at: [...a.at] }; this.spin = this.tip = 0; } }
  /** Lights out: first only the glow from the street, then the neon strikes, then the tubes. */
  wake(): void { void this.maps.wake().catch(e => console.error('Garage', e)); this.on = 1e-6; this.cold.value = this.warm.value = this.neon.value = this.city.value = this.flick.value = this.under.value = 0; }
  /** `x`, `y`: turning the car by stick or mouse, radians per second. */
  turn(x: number, y: number, dt: number): void { if (this.free) { this.spin += x * dt; this.tip = Math.max(-0.10, Math.min(0.75, this.tip + y * dt)); } }
  update(dt: number, cam: THREE.PerspectiveCamera): void {
    this.t += dt; this.on += dt; const o = this.on, t = this.t, strike = (a: number, seed: number) => o < a ? 0 : o < a + 0.5 ? (Math.sin((o - a) * 71 + seed) + Math.sin((o - a) * 113 + seed * 2) > 0.2 ? 0.75 : 0.06) : 1, near = (u: { value: number }, v: number, speed: number) => { u.value += (v - u.value) * Math.min(1, dt * speed); }, fall = (u: { value: number }, v: number) => { u.value = Math.max(u.value * Math.exp(-dt * 22), v); };
    this.sign.update(dt); near(this.city, 1, 2.2); fall(this.neon, strike(0.30, 1)); fall(this.cold, strike(0.85, 4)); near(this.under, o > 1.0 ? 1 : 0, 3); near(this.warm, o > 0.6 ? 1 : 0, 2.6); this.hue.value.lerp(this.next, 1 - Math.exp(-dt / 0.16));
    // One tube never quite catches: a while of light, then a fit
    const fit = Math.sin(t * 0.61) + Math.sin(t * 0.27 + 2) > 0.55, spark = Math.sin(t * 47) + Math.sin(t * 73.3 + 1) + Math.sin(t * 11.7) > 0.4; fall(this.flick, o < 1.4 ? 0 : fit ? spark ? 0.9 : 0.05 : 0.8 + 0.05 * Math.sin(t * 90));
    const h = this.hue.value, [A, B] = this.groups, r = (c: number[], k: number) => c.map(v => v * k), a1 = r(TUBE, this.cold.value * GAIN.tube), a2 = r(TUBE, this.flick.value * GAIN.flick), a3 = r(CITY, this.city.value * GAIN.city), b1 = r([h.r, h.g, h.b], this.neon.value * GAIN.neon), b2 = r([h.r, h.g, h.b], this.under.value * GAIN.under * (U.axle.value ? 0 : 1)), b3 = r(WARM, this.warm.value * GAIN.warm); A.value.set(...[...a1, ...a2, ...a3] as Parameters<THREE.Matrix3['set']>); B.value.set(...[...b1, ...b2, ...b3] as Parameters<THREE.Matrix3['set']>);
    if (!this.free) { this.spin -= Math.round(this.spin / (2 * Math.PI)) * 2 * Math.PI; const k = Math.exp(-dt * 3); this.spin *= k; this.tip *= k; }
    this.speed = Math.min(3.4, this.speed + dt * 5); const k = 1 - Math.exp(-dt * this.speed), a = this.angle, w = this.want, go = (p: number, q: number) => p + (q - p) * k; let d = (w.turn - a.turn) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; a.turn += d * k; a.lift = go(a.lift, w.lift); a.far = go(a.far, w.far); a.fov = go(a.fov, w.fov); a.aside = go(a.aside, w.aside); a.at = a.at.map((v, i) => go(v, w.at[i])) as Angle['at'];
    // A slow drift, so the picture is never quite still
    const yaw = a.turn * Math.PI / 180 + this.spin + Math.sin(this.t * 0.13) * 0.075, up = Math.max(0.012, a.lift * Math.PI / 180 + this.tip + Math.sin(this.t * 0.17 + 1) * 0.012), wide = Math.max(1, 1.6 / cam.aspect), far = a.far * wide + Math.sin(this.t * 0.11) * 0.12;
    cam.up.set(0, 1, 0); this.side.set(-Math.cos(yaw), 0, Math.sin(yaw)); this.at.set(a.at[0], a.at[1], a.at[2]).addScaledVector(this.side, a.aside); cam.position.set(this.at.x + Math.sin(yaw) * Math.cos(up) * far, Math.min(2.25, Math.max(0.28, this.at.y + Math.sin(up) * far)), this.at.z + Math.cos(yaw) * Math.cos(up) * far);
    // Stay between the pillars, and below the pipes
    cam.position.x = Math.max(-5.3, Math.min(5.3, cam.position.x)); cam.position.z = Math.max(-6.2, Math.min(7.9, cam.position.z)); cam.lookAt(this.at); cam.fov = a.fov; cam.near = 0.1; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  }
}
