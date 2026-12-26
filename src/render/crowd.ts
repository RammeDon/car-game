import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Vehicle } from '../physics/vehicle.ts';
import { type Amount, crowdSpots, type CrowdSpots } from '../game/crowdspots.ts';
import { CrowdLife, type Move, MOVES } from '../game/crowdlife.ts';
import { rng } from '../game/layout.ts';
import type { Scatter } from '../game/scatter.ts';
import type { Stage } from '../game/stage.ts';
import { BASE, once, tex } from './assets.ts';
import { LAYER_MIRROR } from './mirror.ts';
import { dither, heightAt, type N, RoughMaterial, skyAt, toView, U } from './shared.ts';
import { LAYER_NEAR } from './sky.ts';
import { attribute, cameraPosition, cameraViewMatrix, cross, dFdx, dFdy, float, Fn, frontFacing, If, ivec2, mix, normalize, positionGeometry, positionWorld, sin, smoothstep, texture, textureLoad, uv, varying, vec3, vec4, vertexIndex } from './tsl.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const { varyingProperty, uint, int } = TSL as any;
/** The surfaces of tools/assets/people/mesh.py: own picture, then what takes a person's colours, then cloth in the wind, lights, glass and hair. */
const SLOT = { own: 0, jacket: 1, trousers: 2, second: 3, gloves: 4, cloth: 5, glow: 6, shiny: 7, hair: 8 }, WIDE = 11, POSES = 64, MEAN = 0.42, FLOATS = 20;
/** Height on the screen, in pixels, at which the finest and the middle mesh take over, and from which things in the hand are drawn. */
const FINE = 100, MIDDLE = 34, HANDS = 17, FLAGS = 7, BUDGET = 330_000;
// Bring distant silhouettes and carried objects in over a short span of screen
// sizes. Stay within the existing draw range and never submit a zero mask.
const PERSON = 3.2;
const appear = (px: number, threshold: number) => Math.min(1, (px - threshold) / (threshold * 0.18));


interface Header { arrays: Record<string, [string, number, number]> }
interface PeopleFile extends Header { people: { name: string; sex: number; land: 'forest' | 'alps' | 'both'; crew: boolean; /** Two with the same face should not stand side by side. */ face: string; levels: number[] }[]; things: { name: string; levels: number[] }[]; vertices: number[]; triangles: number[]; most: number[]; bones: number }
interface MovesFile extends Header { moves: Record<Move, { m: [number, number, number]; f: [number, number, number]; stride_m?: number; stride_f?: number }>; rows: number[]; joints: Record<string, [number[], number[]]>; bone: Record<string, number> }

/** Unpacks a file of tools/assets/people.py: a header and arrays, squeezed. */
async function unpack<T extends Header>(file: string): Promise<[T, (name: string) => any]> {
  const r = await fetch(BASE + file); if (!r.ok || !r.body) throw new Error(`${file}: ${r.status}`); const b = await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as T, kinds: Record<string, any> = { i2: Int16Array, u2: Uint16Array, i1: Int8Array, u1: Uint8Array };
  return [h, name => { const [k, at, size] = h.arrays[name]; return new kinds[k](b, 4 + n + at, size); }];
}
function table(d: Float32Array | Uint16Array, wide: number, channels: 1 | 4, name: string): THREE.DataTexture {
  const t = new THREE.DataTexture(d as never, wide, d.length / channels / wide, channels === 4 ? THREE.RGBAFormat : THREE.RedFormat, d instanceof Uint16Array ? THREE.HalfFloatType : THREE.FloatType); t.name = name; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return once(t);
}

/** Colours of clothes as they are seen beside a stage: mostly dark and muted, now and then something loud. Linear, with how common they are. */
type Paint = [number, number, number, number];
const JACKETS: Paint[] = [[0.024, 0.040, 0.088, 4], [0.033, 0.033, 0.037, 5], [0.060, 0.061, 0.067, 3.4], [0.062, 0.070, 0.034, 3.6], [0.022, 0.060, 0.034, 2.4], [0.26, 0.022, 0.018, 3], [0.105, 0.014, 0.020, 2], [0.36, 0.105, 0.018, 1.6], [0.26, 0.165, 0.035, 1.2], [0.028, 0.080, 0.23, 1.8], [0.020, 0.105, 0.130, 2], [0.165, 0.168, 0.172, 1.6], [0.25, 0.205, 0.14, 1.4], [0.14, 0.20, 0.28, 1], [0.40, 0.40, 0.385, 0.8], [0.090, 0.055, 0.033, 2], [0.080, 0.028, 0.105, 0.7], [0.45, 0.33, 0.03, 0.6]];
const TROUSERS: Paint[] = [[0.045, 0.066, 0.115, 5], [0.022, 0.032, 0.060, 4], [0.105, 0.145, 0.205, 2], [0.033, 0.033, 0.036, 5], [0.062, 0.062, 0.066, 2], [0.170, 0.128, 0.078, 2], [0.075, 0.075, 0.042, 2], [0.080, 0.055, 0.036, 1.4]];
const SECOND: Paint[] = [[0.032, 0.032, 0.035, 4], [0.055, 0.056, 0.062, 3], [0.24, 0.024, 0.020, 2.4], [0.020, 0.044, 0.130, 3], [0.33, 0.33, 0.315, 1.6], [0.34, 0.215, 0.030, 1.3], [0.030, 0.095, 0.085, 1.4], [0.34, 0.10, 0.018, 1], [0.100, 0.018, 0.028, 1.2], [0.025, 0.070, 0.036, 1.2], [0.16, 0.13, 0.095, 1.4]];
const GLOVES: Paint[] = [[0.018, 0.018, 0.020, 6], [0.045, 0.045, 0.050, 3], [0.06, 0.04, 0.026, 2], [0.15, 0.02, 0.018, 0.8], [0.02, 0.04, 0.10, 1]];
const HIVIS: [number, number, number] = [0.50, 0.125, 0.010], LIME: [number, number, number] = [0.36, 0.44, 0.025], RESCUE: [number, number, number] = [0.022, 0.055, 0.19];
const pack = (r: number, g: number, b: number): number => { const c = (v: number) => Math.round(Math.sqrt(Math.max(0, Math.min(1, v))) * 255); return c(r) * 65536 + c(g) * 256 + c(b); };
/** Which flags people bring. In Japan and Greece only those of the series: there is no picture of theirs. */
const COLOURS: Record<Stage['land'], string> = { forest: 'se', midvinter: 'se', alps: 'fr', touge: 'grus', hellas: 'grus' };
/** What is held during a movement. The name of a flag is completed with its colours. */
const HELD: Partial<Record<Move, string>> = { film: 'phone', film2: 'phone2', text: 'text', photo: 'camera', flag: 'flag_', bell: 'bell', horn: 'horn', drink: 'cup', radio: 'radio', umbrella: 'umbrella', sit: 'chair' };

/** Many people with one mesh: the numbers per person go to the graphics card as one block. */
class Batch {
  readonly mesh: THREE.Mesh; readonly data: Float32Array; count = 0; private buffer: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry();
  constructor(material: THREE.Material, corners: number, readonly cap: number) {
    this.data = new Float32Array(cap * FLOATS); const b = this.buffer = new THREE.InstancedInterleavedBuffer(this.data, FLOATS, 1); b; this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners * 3), 3)); 'abcde'.split('').forEach((k, i) => this.geo.setAttribute('p' + k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, material); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
  }
  /** `warm`: draw one of nobody, so that the shader is ready before it is needed. */
  end(warm: boolean): void { this.geo.instanceCount = warm ? Math.max(1, this.count) : this.count; this.mesh.visible = this.count > 0 || warm; if (!this.count) return; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, this.count * FLOATS); this.buffer.needsUpdate = true; }
}

/** The spectators: who they are, what is drawn of them, and in which detail. What they do comes from CrowdLife. */
export class Crowd {
  readonly group = new THREE.Group(); life: CrowdLife | null = null; places: CrowdSpots = { seats: [], gatherings: [] }; stats = { fine: 0, middle: 0, small: 0, things: 0, triangles: 0, ms: 0 };
  private people!: PeopleFile; private moves!: MovesFile; private loading: Promise<void> | null = null; private ready = false; private first: number[][] = [[], [], []]; private hands!: Float32Array; private low: Batch[] = []; private shade!: Batch; private seen!: Batch; private spots!: THREE.InstancedBufferAttribute; private sprites!: THREE.Mesh; private blobs!: THREE.Mesh; private blobData!: THREE.InstancedBufferAttribute; private warm = 0; private land: 'forest' | 'alps' = 'forest';
  /** Per person: mesh, size, girth, colours, first rows of the movements. */ private who = new Uint8Array(0); private size = new Float32Array(0); private paint = new Float32Array(0); private glow = new Float32Array(0); private from = new Float32Array(0); private flag: string[] = []; private fires: number[][] = []; private lit = new Float32Array(0); private things: { x: number; y: number; z: number; yaw: number; id: number; seat: number }[] = []; private rows = new Float32Array(0); private led = new Uint8Array(0);
  private frustum = new THREE.Frustum(); private m4 = new THREE.Matrix4(); private ball = new THREE.Sphere(new THREE.Vector3(), 1.3); private car = { x: 0, z: 0, vx: 0, vz: 0 }; private strain = 1; private ground: (x: number, z: number) => number = () => 0;

  /** From how far away people are fully modelled, against 1. */ detail = 1;
  /** The files, once, when the first stage with spectators is put up. */
  load(): Promise<void> { return this.loading ??= this.fetch(); }
  private async fetch(): Promise<void> {
    const [[P, get], [Q, moved], map, relief] = await Promise.all([unpack<PeopleFile>('crowd/people.bin'), unpack<MovesFile>('crowd/moves.bin'), tex('crowd/people.webp', true, false), tex('crowd/relief.webp', false, false)]); this.people = P; this.moves = Q;
    // Every vertex takes three texels: place and bones, normal and picture, weights and surface
    const pos = get('pos'), nor = get('nor'), uvs = get('uv'), bone = get('bone'), wei = get('wei'), slot = get('slot'), ao = get('ao'), tri = get('tri'), n = slot.length, wide = 1 << WIDE, V = new Float32Array(Math.ceil(n * 3 / wide) * wide * 4), turnC = (b: number) => b >= 29 ? 0 : b === 0 ? 0 : b === 1 ? 0.18 : b === 2 ? 0.5 : b >= 20 && b < 28 ? 0 : 1, turnH = (b: number) => b === 5 || b === 28 ? 1 : b === 4 ? 0.4 : 0;
    for (let i = 0; i < n; i++) {
      const k = i * 12, w0 = wei[i * 2] / 255, cloth = slot[i] === SLOT.cloth, w1 = cloth ? 0 : wei[i * 2 + 1] / 255, w2 = Math.max(0, 1 - w0 - w1), b0 = bone[i * 3], b1 = bone[i * 3 + 1], b2 = bone[i * 3 + 2], c = turnC(b0) * w0 + turnC(b1) * w1 + turnC(b2) * w2, h = turnH(b0) * w0 + turnH(b1) * w1 + turnH(b2) * w2;
      V[k] = pos[i * 3] / 15000; V[k + 1] = pos[i * 3 + 1] / 15000; V[k + 2] = pos[i * 3 + 2] / 15000; V[k + 3] = b0 + b1 * 64 + b2 * 4096; V[k + 4] = nor[i * 2] / 127; V[k + 5] = nor[i * 2 + 1] / 127; V[k + 6] = uvs[i * 2] / 65535; V[k + 7] = uvs[i * 2 + 1] / 65535; V[k + 8] = w0; V[k + 9] = w1; V[k + 10] = slot[i] + ao[i] / 255 * 0.9; V[k + 11] = cloth ? wei[i * 2 + 1] / 255 : Math.round(c * 63) + 64 * Math.round(h * 63);
    }
    // One list of corners per level, every mesh filled up to the same length, so that everybody of a level is one draw call
    const v0: number[] = [], t0: number[] = []; let a = 0, b = 0; P.vertices.forEach((c, i) => { v0.push(a); t0.push(b); a += c; b += P.triangles[i]; }); const parts: [number, number, number][] = []; for (const q of P.people) q.levels.forEach((part, l) => parts.push([l, part, 0])); for (const q of P.things) q.levels.forEach(part => parts.push([2, part, 0])); parts.sort((x, y) => x[0] - y[0]); let total = 0; for (const p of parts) { p[2] = total; total += P.most[p[0]] * 3; }
    const I = new Float32Array(Math.ceil(total / wide) * wide), at = new Map<string, number>(); for (const [l, part, o] of parts) { at.set(`${l}:${part}`, o); const s = t0[part] * 3, e = P.triangles[part] * 3; for (let i = 0; i < e; i++) I[o + i] = v0[part] + tri[s + i]; I.fill(v0[part], o + e, o + P.most[l] * 3); }
    P.people.forEach((q, i) => q.levels.forEach((part, l) => { this.first[l][i] = at.get(`${l}:${part}`)!; })); const mine = P.people.length; P.things.forEach((q, i) => { this.first[2][mine + i * 2] = at.get(`2:${q.levels[0]}`)!; this.first[2][mine + i * 2 + 1] = at.get(`2:${q.levels[1]}`)!; });
    // Turn and shift of every bone, men on the left and women on the right half of the table. The right hands stay readable here, for the lights they hold
    const high = Math.max(...Q.rows), T = new Uint16Array(POSES * 2 * high * 4), half = THREE.DataUtils.toHalfFloat, one = half(1), hand = this.hands = new Float32Array(high * 14), H = Q.bone['R Hand'];
    for (const s of [0, 1]) { const lo = moved(s ? 'lof' : 'lom'), hi = moved(s ? 'hif' : 'him'), rows = Q.rows[s]; let k = 0; for (let j = 0; j < P.bones; j++) for (let c = 0; c < 7; c++) { const d = ((c < 4 ? 0 : 1) + j * 2 + s * POSES) * 4 + (c < 4 ? c : c - 4), g = c < 4 ? 1 / 32000 : 1 / 8000; let v = 0; for (let r = 0; r < rows; r++, k++) { v = (v + lo[k] + hi[k] * 256) << 16 >> 16; T[r * POSES * 8 + d] = half(v * g); if (j === H) hand[(r * 2 + s) * 7 + c] = v * g; } } for (let r = 0; r < high; r++) T[(r * POSES * 2 + P.bones * 2 + s * POSES) * 4 + 3] = one; }
    this.materials(table(V, wide, 4, 'crowd-vertices'), table(I, wide, 1, 'crowd-corners'), table(T, POSES * 2, 4, 'crowd-poses'), map, relief); this.ready = true;
  }

  private materials(verts: THREE.Texture, list: THREE.Texture, poses: THREE.Texture, map: THREE.Texture, relief: THREE.Texture): void {
    const J = this.moves.joints, A = (k: string): N => attribute(k, 'vec4'), pick = (t: THREE.Texture, k: N): N => textureLoad(t, ivec2(int(k.bitAnd(uint((1 << WIDE) - 1))), int(k.shiftRight(uint(WIDE)))), 0);
    const vN = varyingProperty('vec3', 'vCrowdN'), vTint = varyingProperty('vec4', 'vCrowdTint'), vUv = varyingProperty('vec4', 'vCrowdUv'), vMix = varyingProperty('vec4', 'vCrowdMix'), around = (p: N, a: N, at: N): N => { const c = a.cos().toVar(), s = a.sin().toVar(), q = p.sub(at).toVar(); return vec3(q.x.mul(c).add(q.z.mul(s)), q.y, q.z.mul(c).sub(q.x.mul(s))).add(at); };
    /** Where a corner of a person is. `bones`: how many lead it. `cast`: for the shadow map. */
    const body = (bones: number, cast = false): N => Fn(() => {
      const pa = A('pa'), pb = A('pb'), pc = A('pc'), pd = A('pd'), pe = A('pe'), id = uint(pick(list, uint(pb.w).add(uint(vertexIndex))).r.add(0.5)).mul(uint(3)).toVar(), t0 = pick(verts, id).toVar(), t1 = pick(verts, id.add(uint(1))).toVar(), t2 = pick(verts, id.add(uint(2))).toVar(), sex = int(pd.w.add(0.5)).mul(POSES), codes = uint(t0.w.add(0.5)).toVar(), slot = t2.z.floor().toVar();
      const o = t1.xy.toVar(), nz = o.x.abs().add(o.y.abs()).oneMinus().toVar(), k = nz.negate().max(0).toVar(), n0 = normalize(vec3(o.x.sub(k.mul(o.x.greaterThanEqual(0).select(1, -1))), o.y.sub(k.mul(o.y.greaterThanEqual(0).select(1, -1))), nz)).toVar(), w2 = float(1).sub(t2.x).sub(t2.y).toVar(), weights: N[] = [t2.x, t2.y, w2], sum = bones === 2 ? t2.x.add(t2.y).max(0.01).toVar() : float(1);
      const pose = (row: N, p: N, n: N): void => {
        const r = int(row.floor()).toVar(), f = row.fract().toVar(); for (let i = 0; i < bones; i++) {
          const x = int(codes.shiftRight(uint(i * 6)).bitAnd(uint(63))).mul(2).add(sex).toVar(), get = (a: number): N => mix(textureLoad(poses, ivec2(x.add(a), r), 0), textureLoad(poses, ivec2(x.add(a), r.add(1)), 0), f), q = normalize(get(0)).toVar(), s = get(1).xyz, turn = (v: N): N => { const c = cross(q.xyz, v).mul(2).toVar(); return v.add(c.mul(q.w)).add(cross(q.xyz, c)); }, w = weights[i].div(sum); p.addAssign(turn(t0.xyz).add(s).mul(w)); if (!cast) n.addAssign(turn(n0).mul(w));
        }
      };
      const p = vec3(0).toVar(), n = vec3(0).toVar(); pose(pc.x, p, n); If(pc.z.greaterThan(0.004), () => { const p1 = vec3(0).toVar(), n1 = vec3(0).toVar(); pose(pc.y, p1, n1); p.assign(mix(p, p1, pc.z)); n.assign(mix(n, n1, pc.z)); });
      // Flags move in the wind, more the further out
      If(slot.sub(SLOT.cloth).abs().lessThan(0.5), () => { const f = t2.w, w = U.time.mul(7.3).add(pa.x.mul(3.1)), wave = sin(w.sub(f.mul(5.2))).mul(0.085).add(sin(w.mul(1.63).sub(f.mul(9)).add(t0.y.mul(7))).mul(0.035)).mul(f.mul(0.75).add(0.25)).mul(f.greaterThan(0.01).select(1, 0)); p.addAssign(normalize(n).mul(wave)); p.y.subAssign(f.mul(f).mul(0.10)); n.addAssign(vec3(sin(w.sub(f.mul(5.2)).add(1.57)).mul(0.45), 0, 0)); });
      // Chest and head follow the car: turned about the spine, and the head once more about the neck
      const both = slot.sub(SLOT.cloth).abs().lessThan(0.5).select(float(63), t2.w), headW = both.div(64).floor().toVar(), chestW = both.sub(headW.mul(64)).div(63), nk = (sex.equal(0)).select(vec3(...J.Neck[0]), vec3(...J.Neck[1])).toVar(), low = vec3(0, 0, -0.02), ta = pb.z.mul(0.42).mul(chestW).toVar(), th = pb.z.mul(0.58).mul(headW.div(63)).toVar(); const pivot = around(nk, pb.z.mul(0.42), low); p.assign(around(around(p, ta, low), th, pivot)); n.assign(around(n, ta.add(th), vec3(0)));
      const g = p.mul(vec3(pe.w, 1, pe.w)).mul(pa.w).toVar(), wp = vec3(g.x.mul(pb.x).add(g.z.mul(pb.y)), g.y, g.z.mul(pb.x).sub(g.x.mul(pb.y))).add(pa.xyz).toVar(), wn = vec3(n.x.mul(pb.x).add(n.z.mul(pb.y)), n.y, n.z.mul(pb.x).sub(n.x.mul(pb.y)));
      // Soles lie on the slope they stand on, and the legs give
      wp.y.addAssign(heightAt(wp.xz).sub(pa.y).mul(smoothstep(0.85, 0.05, g.y))); if (cast) { const lamp = U.carNow.mul(vec4(0, 0.7, 2, 1)).xyz, away = U.beam.greaterThan(0).select(normalize(wp.sub(lamp)), U.sunDir.negate()); wp.addAssign(away.mul(smoothstep(0.05, 0.9, g.y).mul(0.26))); return wp; } // a little behind the person as the sun or the car's lamps see it: a map that waits for the car to move must not draw old arms across moving chests
      const three = (c: N): N => { const v = c.toVar(), r = v.div(65536).floor().toVar(), b = v.sub(r.mul(65536)).toVar(), gg = b.div(256).floor().toVar(), q = vec3(r, gg, b.sub(gg.mul(256))).div(255); return q.mul(q); };
      const is = (s: number): N => slot.sub(s).abs().lessThan(0.5); vN.assign(wn); vUv.assign(vec4(t1.zw, slot, t2.z.fract().div(0.9))); vTint.assign(vec4(is(SLOT.jacket).select(three(pd.x), is(SLOT.trousers).select(three(pd.y), is(SLOT.gloves).select(three(pe.z), three(pd.z)))), is(SLOT.gloves).select(pe.z.greaterThan(0.5).select(2, 0), slot.greaterThan(0.5).and(slot.lessThan(3.5)).select(1, 0)))); vMix.assign(vec4(pe.x, pe.y, wp.y.sub(pa.y), pc.w)); return wp;
    })();
    const look = (bones: number): THREE.Material => {
      const m = new RoughMaterial({ side: THREE.DoubleSide }); m.positionNode = body(bones); const P = positionWorld, slot = vUv.z, is = (s: number): N => slot.sub(s).abs().lessThan(0.5), c = texture(map, vUv.xy).bias(-0.6).toVar(), rel = texture(relief, vUv.xy).toVar(), own = c.w.sub(38 / 255).div(217 / 255).clamp(0, 1).toVar(), tint = vTint.xyz, y = c.xyz.dot(vec3(0.2126, 0.7152, 0.0722));
      const cloth = c.xyz.mul(mix(vec3(1), tint.div(MEAN), own)), glove = tint.mul(y.mul(3.2).clamp(0.45, 1.5)), way = vTint.w, base = way.greaterThan(1.5).select(glove, way.greaterThan(0.5).select(cloth, c.xyz)).toVar();
      // Relief: the slope of the picture on the surface, from how both change across the screen
      const n = normalize(vN).toVar(), dp1 = dFdx(P).toVar(), dp2 = dFdy(P).toVar(), d1 = dFdx(vUv.xy).toVar(), d2 = dFdy(vUv.xy).toVar(), q1 = cross(dp2, n).toVar(), q2 = cross(n, dp1).toVar(), tx = q1.mul(d1.x).add(q2.mul(d2.x)).toVar(), ty = q1.mul(d1.y).add(q2.mul(d2.y)).toVar(), inv = tx.dot(tx).max(ty.dot(ty)).max(1e-12).inverseSqrt(), s = rel.xy.sub(0.5).mul(2).toVar(), bumped = normalize(n.add(tx.mul(inv).mul(s.x)).sub(ty.mul(inv).mul(s.y))).toVar(), up = is(SLOT.hair).or(frontFacing).select(bumped, bumped.negate()).toVar();
      const shut = smoothstep(0.62, 0.0, vMix.z).mul(0.22).oneMinus(), fade = vMix.x, sky = skyAt(P.xz), open = vUv.w.mul(shut); m.colorNode = vec4(base, 1); m.normalNode = toView(up); m.roughnessNode = is(SLOT.shiny).select(0.16, rel.z.mul(-0.75).add(0.95)); m.shine = is(SLOT.shiny).select(1, rel.z.mul(1.1).add(0.12)); m.aoNode = open.mul(sky).mul(U.ambient);
      // Light that comes back from the snow all around, fires held by somebody near, and what shines of itself: screens, lamps, flames
      const fire = normalize(vec3(vMix.w.sin(), 0.55, vMix.w.cos())), warm = vec3(1, 0.10, 0.035).mul(vMix.y.mul(5.5)).mul(up.dot(fire).mul(0.5).add(0.5).pow(1.8)).mul(open), lifted = base.mul(0.8).add(0.018), shine = is(SLOT.glow).select(1, 0); const snow = U.haze.mul(U.frost.y.min(1)).mul(up.y.oneMinus().mul(0.19)).mul(open.mul(0.5).add(0.5)).mul(sky); m.emissiveNode = base.mul(snow).add(lifted.mul(warm)).add(c.xyz.mul(shine).mul(U.beam.greaterThan(0).select(1.4, 0.5)));
      m.maskNode = fade.greaterThan(0).select(dither().lessThan(fade), dither().greaterThanEqual(fade.negate())).and(is(SLOT.hair).not().or(own.greaterThan(0.36))); return m;
    };
    const most = this.people.most, G = this.group; this.low = [new Batch(look(3), most[0] * 3, 120), new Batch(look(2), most[1] * 3, 260), new Batch(look(2), most[2] * 3, 620)]; for (const b of this.low) G.add(b.mesh);
    const sm = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }); sm.positionNode = body(2, true); this.shade = new Batch(sm, most[2] * 3, 200); this.shade.mesh.layers.set(LAYER_NEAR); this.shade.mesh.castShadow = true; this.shade.mesh.receiveShadow = false; G.add(this.shade.mesh);
    this.seen = new Batch(this.low[2].mesh.material as THREE.Material, most[2] * 3, 200); this.seen.mesh.layers.set(LAYER_MIRROR); G.add(this.seen.mesh);
    // The dark place under everybody's feet
    const quad = new THREE.PlaneGeometry(1, 1, 5, 5); quad.rotateX(-Math.PI / 2); const instanced = (n: number): [THREE.InstancedBufferGeometry, THREE.InstancedBufferAttribute] => { const g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a; g.setAttribute('spot', a); g.instanceCount = 0; return [g, a]; };
    { const [g, a] = instanced(220), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), s = attribute('spot', 'vec4') as N, w = positionGeometry.xz.mul(s.y).add(s.xz), red = varying(s.y.greaterThan(2).select(1, 0)); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); m.positionNode = vec3(w.x, heightAt(w).add(0.025), w.y); const r = uv().sub(0.5).mul(2).length(); const e = r.oneMinus().max(0), shade = e.pow(1.2).mul(0.55).add(smoothstep(0.50, 0.10, r).mul(0.40)), shine = e.mul(e).mul(0.42); m.colorNode = vec4(vec3(0.34, 0.035, 0.012).mul(red).mul(e.mul(e).mul(1.6).add(0.4)), mix(shade, shine, red).mul(varying(s.w))); this.blobs = new THREE.Mesh(g, m); this.blobData = a; this.blobs.frustumCulled = false; this.blobs.renderOrder = 2; G.add(this.blobs); }
    // Lights in the dark: phones, torches, flares and the flash of a camera, seen as small stars. w: kind and strength
    { const [g, a] = instanced(140), q = new THREE.PlaneGeometry(2, 2), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), s = attribute('spot', 'vec4') as N, kind = s.w.floor(), power = s.w.fract(), V = cameraViewMatrix, right = vec3(V[0].x, V[1].x, V[2].x), upw = vec3(V[0].y, V[1].y, V[2].y), far = s.xyz.sub(cameraPosition).length(), size = kind.lessThan(0.5).select(0.10, kind.lessThan(1.5).select(0.26, kind.lessThan(2.5).select(0.85, 0.75))).mul(power.mul(0.5).add(0.6)).add(far.mul(0.0028)); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); m.positionNode = s.xyz.add(right.mul(positionGeometry.x).add(upw.mul(positionGeometry.y)).mul(size)); const k = varying(kind), pw = varying(power), r = uv().sub(0.5).mul(2).length(), e = r.oneMinus().max(0), tone = k.greaterThan(1.5).and(k.lessThan(2.5)).select(vec3(1, 0.12, 0.05), k.lessThan(1.5).select(vec3(0.9, 0.95, 1), vec3(1))); m.colorNode = vec4(tone.mul(e.pow(k.lessThan(1.5).select(5, 3)).mul(0.42).add(e.pow(14).mul(6))).mul(pw).mul(k.greaterThan(2.5).select(3.2, 1.5)), 1); this.sprites = new THREE.Mesh(g, m); this.spots = a; this.sprites.frustumCulled = false; this.sprites.renderOrder = 12; G.add(this.sprites); }
  }

  private plan = 0;
  /** Invite everybody to a stage. Also when the player changes how many there should be. If the files are still on their way, people appear as soon as they are there. */
  build(stage: Stage, scatter: Scatter, amount: Amount, night: boolean): void {
    const spots = this.places = crowdSpots(stage, scatter, amount), plan = ++this.plan; this.life = null; this.group.visible = false; if (amount === 'off') return; if (!this.ready) { void this.load().then(() => { if (plan === this.plan) this.build(stage, scatter, amount, night); }, () => undefined); return; } this.group.visible = true; const S = spots.seats, n = S.length, R = rng(stage.data.seed + 60 + (night ? 1 : 0)), P = this.people, winter = stage.land === 'alps' || stage.land === 'midvinter', snow = winter && stage.alps!.snow.some(v => v > 0); this.land = winter ? 'alps' : 'forest'; this.ground = (x, z) => stage.shape(x, z);
    const L = this.life = new CrowdLife(S, spots.gatherings, { night, winter, snow }, stage.data.seed); this.who = new Uint8Array(n); this.size = new Float32Array(n * 2); this.paint = new Float32Array(n * 4); this.glow = new Float32Array(n); this.from = new Float32Array(n); this.flag = []; this.led = new Uint8Array(n); this.things = []; this.lit = new Float32Array(spots.gatherings.length); this.fires = spots.gatherings.map(() => []);
    const cast = P.people.map((q, i) => ({ ...q, i })), fans = cast.filter(q => !q.crew && (q.land === this.land || q.land === 'both')), crew = cast.filter(q => q.crew), used = new Map<string, number>(), draw = (l: Paint[]): Paint => { let v = R() * l.reduce((a, q) => a + q[3], 0); for (const q of l) if ((v -= q[3]) <= 0) return q; return l[0]; }, own = (l: Paint[], g = -1): number => { let c = draw(l); for (let t = 0; t < 5 && g >= 0 && (used.get(`c${g} ${l.indexOf(c)}`) ?? 0) > t * 0.6; t++) c = draw(l); if (g >= 0) used.set(`c${g} ${l.indexOf(c)}`, (used.get(`c${g} ${l.indexOf(c)}`) ?? 0) + 1); const k = (winter ? 0.95 : 0.6) + R() * 0.4, y = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, a = 0.06 + R() * 0.16; return pack((c[0] + (y - c[0]) * a) * k, (c[1] + (y - c[1]) * a) * k, (c[2] + (y - c[2]) * a) * k); };
    S.forEach((q, i) => {
      let c = fans[0]; if (q.job === 'medic') c = crew.find(o => o.name === 'medic')!; else if (q.job === 'marshal') c = crew.filter(o => o.name !== 'medic')[Math.floor(R() * 3)]; else { let best = 1e9; for (let t = 0; t < 8; t++) { const o = fans[Math.floor(R() * fans.length)], v = (used.get(`${q.g} ${o.face}`) ?? 0) + (used.get(`k${q.knot} ${o.face}`) ?? 0) * 3 + R() * 0.3; if (v < best) { best = v; c = o; } } used.set(`${q.g} ${c.face}`, (used.get(`${q.g} ${c.face}`) ?? 0) + 1); used.set(`k${q.knot} ${c.face}`, 1); }
      this.who[i] = c.i; this.size[i * 2] = (c.sex ? 0.975 : 1.0) + (R() + R() - 1) * 0.055; this.size[i * 2 + 1] = 1 + (R() + R() - 0.8) * 0.085; const o = i * 4; this.paint[o] = own(JACKETS, q.g); this.paint[o + 1] = own(TROUSERS); this.paint[o + 2] = own(SECOND); this.paint[o + 3] = winter && R() < 0.72 ? own(GLOVES) : 0;
      if (c.name === 'marshal') { this.paint[o] = this.paint[o + 1] = pack(...HIVIS); this.paint[o + 2] = pack(...HIVIS); } else if (c.crew && c.name !== 'medic') { this.paint[o + 2] = pack(...(R() < 0.5 ? HIVIS : LIME)); this.paint[o] = pack(0.03, 0.035, 0.05); } else if (c.name === 'medic') this.paint[o] = this.paint[o + 1] = pack(...RESCUE);
      this.flag[i] = R() < 0.28 ? 'grus' : COLOURS[stage.land]; this.led[i] = R() < 0.42 ? 1 : 0; const role = L.role[i]; if (role === 'flare') this.fires[q.g].push(i);
      if (role === 'sit') this.things.push({ x: q.x, y: q.y, z: q.z, yaw: q.yaw, id: this.thing('chair', c.sex), seat: i }); else if (q.job === 'fan' && q.room >= 1 && R() < 0.055) { const x = q.x + q.ax * 0.62, z = q.z + q.az * 0.62; this.things.push({ x, y: stage.shape(x, z), z, yaw: q.yaw + R() * 3, id: this.thing(R() < 0.45 ? 'coolbox' : 'bagdown', 0), seat: i }); }
    });
    S.forEach((q, i) => { let best = 0; for (const f of this.fires[q.g]) { const dx = S[f].x + Math.sin(S[f].yaw) * 0.4 - q.x, dz = S[f].z + Math.cos(S[f].yaw) * 0.4 - q.z, d = Math.hypot(dx, dz), v = Math.max(0, 1 - d / 9) / (0.55 + d * d * 0.22); this.glow[i] += v; if (v > best) { best = v; this.from[i] = Math.atan2(dx, dz); } } this.glow[i] = Math.min(1.5, this.glow[i]); });
    // First row, length and pace of every movement, for men and for women
    this.rows = new Float32Array(MOVES.length * 6); MOVES.forEach((m, i) => { const q = this.moves.moves[m]; this.rows.set([...q.m, ...q.f], i * 6); }); this.warm = 6; this.strain = 1; this.known.clear();
  }
  private thing(name: string, sex: number): number { const i = this.people.things.findIndex(q => q.name === name); return i < 0 ? -1 : this.people.people.length + i * 2 + sex; }
  /** Back to waiting, for a new start. */
  clear(): void { this.life?.clear(); }
  /** Everybody's place, for whatever must not run into them. */
  get posts(): { x: number; z: number }[] { return this.places.seats; }

  /** Which picture of a movement is on show now, as a row of the table. */
  private row(move: number, sex: number, i: number, began: number): number { const L = this.life!, k = move * 6 + sex * 3, n = this.rows[k + 1], t = (L.time - began) * L.pace[i] * this.rows[k + 2]; return this.rows[k] + (t - Math.floor(t / n) * n); }
  private write(b: Batch, i: number, first: number, fade: number, sex: number): void {
    if (b.count >= b.cap) return; const L = this.life!, S = L.seats[i], D = b.data, o = b.count++ * FLOATS, p = i * 4, y = L.yaw[i], rest = L.rest(i), x = S.x + L.ox[i], z = S.z + L.oz[i];
    D[o] = x; D[o + 1] = L.ox[i] || L.oz[i] ? this.ground(x, z) : S.y; D[o + 2] = z; D[o + 3] = this.size[i * 2]; D[o + 4] = Math.cos(y); D[o + 5] = Math.sin(y); D[o + 6] = L.look[i]; D[o + 7] = first; D[o + 8] = this.row(L.now[i], sex, i, L.began[i]); D[o + 9] = rest > 0.004 ? this.row(L.before[i], sex, i, L.began0[i]) : 0; D[o + 10] = rest; D[o + 11] = this.from[i];
    D[o + 12] = this.paint[p]; D[o + 13] = this.paint[p + 1]; D[o + 14] = this.paint[p + 2]; D[o + 15] = sex; D[o + 16] = fade; D[o + 17] = this.glow[i] * this.lit[S.g] * (0.82 + 0.18 * Math.sin(L.time * 23 + i)); D[o + 18] = this.paint[p + 3]; D[o + 19] = this.size[i * 2 + 1];
  }
  /** If either batch fills up, leave the other shape intact. A partial mask
   * with no second shape behind it makes holes in spectators. */
  private pair(i: number, who: number, sex: number, level: 0 | 1, fraction: number): void {
    const near = this.low[level], far = this.low[level + 1];
    const a = near.count < near.cap, b = far.count < far.cap;
    if (a) this.write(near, i, this.first[level][who], b ? fraction : 1, sex);
    if (b) this.write(far, i, this.first[level + 1][who], a ? -fraction : 1, sex);
  }
  /** One picture. `moved`: the map of near shadows is about to be drawn again. `high`: lines of the picture as it is drawn. */
  update(dt: number, cam: THREE.PerspectiveCamera, v: Pick<Vehicle, 'px' | 'pz' | 'vx' | 'vz'>, night: boolean, moved: boolean, high: number, mirror = false): void {
    const L = this.life; if (!L) return; const t0 = performance.now(), C = this.car; C.x = v.px; C.z = v.pz; C.vx = v.vx; C.vz = v.vz; L.step(dt, C); const { x: ex, y: ey, z: ez } = cam.position, S = L.seats, [fine, middle, small] = this.low, F = this.frustum, B = this.ball, warm = this.warm > 0; if (warm) this.warm--;
    this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); F.setFromProjectionMatrix(this.m4, cam.coordinateSystem); const scale = 1.8 * cam.projectionMatrix.elements[5] * high / 2, f0 = FINE * this.strain / this.detail, f1 = MIDDLE * this.strain / this.detail; fine.count = middle.count = small.count = this.seen.count = 0; if (moved) this.shade.count = 0; let blobs = 0, lights = 0, hands = 0; const O = this.blobData.array as Float32Array, Q = this.spots.array as Float32Array, people = this.people.people, mine = people.length;
    if (night) for (let g = 0; g < this.lit.length; g++) { let on = 0; for (const f of this.fires[g]) if (MOVES[L.now[f]] === 'swing') on = 1; this.lit[g] += (on - this.lit[g]) * Math.min(1, dt * 3); }
    for (let i = 0; i < L.n; i++) {
      const s = S[i], x = s.x + L.ox[i], z = s.z + L.oz[i], dx = x - ex, dz = z - ez, dy = s.y + 1 - ey, d = Math.sqrt(dx * dx + dz * dz + dy * dy), who = this.who[i], sex = people[who].sex;
      if (moved) { const cx = x - v.px, cz = z - v.pz; if (cx * cx + cz * cz < 3600) this.write(this.shade, i, this.first[2][who], 1, sex); }
      if (mirror && d < 110) this.write(this.seen, i, this.first[2][who], 1, sex);
      const px = scale / Math.max(1, d); if (px <= PERSON) continue; B.center.set(x, s.y + 1, z); if (!F.intersectsSphere(B)) continue;
      // Near the change from one mesh to the next both are drawn, each with its share of the pixels
      const a = (px / f0 - 0.93) / 0.14, b = (px / f1 - 0.93) / 0.14;
      // A prop must never outlive its owner when a dense crowd fills multiple batches.
      if (small.count === small.cap && !(b > 0 && middle.count < middle.cap) && !(a > 0 && fine.count < fine.cap)) continue;
      if (a >= 1 && fine.count < fine.cap) this.write(fine, i, this.first[0][who], 1, sex);
      else if (a > 0 && (fine.count < fine.cap || middle.count < middle.cap)) this.pair(i, who, sex, 0, a);
      else if (b >= 1 && middle.count < middle.cap) this.write(middle, i, this.first[1][who], 1, sex);
      else if (b > 0) this.pair(i, who, sex, 1, b);
      else this.write(small, i, this.first[2][who], appear(px, PERSON), sex);
      if (px > 24 && blobs < 220) { O[blobs * 4] = x; O[blobs * 4 + 1] = 1.2; O[blobs * 4 + 2] = z; O[blobs * 4 + 3] = Math.min(1, (px - 24) / 20); blobs++; }
      // What is held shows as long as its movement does
      const now = MOVES[L.now[i]], role = L.role[i], k = L.rest(i) < 0.55 ? L.now[i] : L.before[i], id = this.heldBy(i, k, role, sex);
      const threshold = k === FLAG || role === 'umbrella' ? FLAGS : HANDS;
      if (id >= 0 && px > threshold && small.count < small.cap) {
        this.write(small, i, this.first[2][id], appear(px, threshold), sex); hands++;
      }
      if (night && lights < 139) {
        const kind = now === 'swing' && role === 'flare' ? 2 : now === 'swing' && role === 'torch' ? 1 : (now === 'film' || now === 'film2') && this.led[i] ? 0 : -1, burst = L.time - L.flash[i]; if (kind === 2 && blobs < 220) { O[blobs * 4] = x + Math.sin(L.yaw[i]) * 0.5; O[blobs * 4 + 1] = 9.5; O[blobs * 4 + 2] = z + Math.cos(L.yaw[i]) * 0.5; O[blobs * 4 + 3] = 0.8 + 0.15 * Math.sin(L.time * 27 + i); blobs++; } if (kind >= 0) this.star(Q, lights++, i, sex, kind, kind === 2 ? 0.75 + 0.2 * Math.sin(L.time * 31 + i * 7) : 0.7); if (burst >= 0 && burst < 0.075 && lights < 139) this.star(Q, lights++, i, sex, 3, 0.9);
      }
    }
    for (const q of this.things) { const dx = q.x - ex, dz = q.z - ez, d = Math.sqrt(dx * dx + dz * dz), px = scale / Math.max(1, d); if (px <= HANDS || q.id < 0) continue; B.center.set(q.x, q.y + 0.4, q.z); if (!F.intersectsSphere(B)) continue; const at = small.count, sex = people[this.who[q.seat]].sex; this.write(small, q.seat, this.first[2][q.id], appear(px, HANDS), sex); if (small.count === at) continue; const D = small.data, o = at * FLOATS; D[o] = q.x; D[o + 1] = q.y; D[o + 2] = q.z; D[o + 4] = Math.cos(q.yaw); D[o + 5] = Math.sin(q.yaw); D[o + 6] = 0; hands++; }
    const T = this.people.most, tri = fine.count * T[0] + middle.count * T[1] + small.count * T[2]; const most = BUDGET * Math.max(1, this.detail); this.strain = tri > most ? Math.min(3, this.strain * 1.04) : tri < most * 0.8 ? Math.max(1, this.strain * 0.99) : this.strain;
    fine.end(warm); middle.end(warm); small.end(warm); this.seen.end(warm); if (moved || warm) this.shade.end(warm); this.show(this.blobs, this.blobData, blobs, warm); this.show(this.sprites, this.spots, lights, warm);
    const W = this.stats; W.fine = fine.count; W.middle = middle.count; W.small = small.count - hands; W.things = hands; W.triangles = tri; W.ms += (performance.now() - t0 - W.ms) * 0.05;
  }
  private show(m: THREE.Mesh, a: THREE.InstancedBufferAttribute, n: number, warm: boolean): void { (m.geometry as THREE.InstancedBufferGeometry).instanceCount = warm ? Math.max(1, n) : n; m.visible = n > 0 || warm; if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
  private known = new Map<number, number>();
  private heldBy(i: number, move: number, role: string, sex: number): number {
    const key = move * 128 + (ROLES.indexOf(role) + 1) * 4 + sex * 2 + (this.flag[i] === 'grus' ? 1 : 0), old = this.known.get(key); if (old !== undefined) return old;
    const m = MOVES[move]; let name = HELD[m], id = -1; if (m === 'sit') name = undefined; else if (m === 'swing') name = role === 'torch' ? 'torch' : role === 'flare' ? 'flare' : role === 'small' ? 'small_' : undefined; else if (m === 'hold') name = role === 'marshal' ? 'yellow' : undefined; if (name) id = this.thing(name.endsWith('_') ? name + this.flag[i] : name, sex); this.known.set(key, id); return id;
  }
  /** A light in the right hand of somebody. */
  private star(Q: Float32Array, n: number, i: number, sex: number, kind: number, power: number): void {
    const L = this.life!, s = L.seats[i], H = this.hands, k = (Math.floor(this.row(L.now[i], sex, i, L.began[i])) * 2 + sex) * 7, j = this.moves.joints['R Hand'][sex], turn = L.yaw[i] + L.look[i] * 0.42, up = kind === 2 ? 0.27 : kind === 1 ? 0.14 : 0.05, x = H[k], y = H[k + 1], z = H[k + 2], w = H[k + 3], vx = j[0], vy = j[1], vz = j[2], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx), lx = vx + w * tx + y * tz - z * ty + H[k + 4], ly = vy + w * ty + z * tx - x * tz + H[k + 5], lz = vz + w * tz + x * ty - y * tx + H[k + 6] + (kind === 0 || kind === 3 ? 0.08 : 0), c = Math.cos(turn), q = Math.sin(turn), g = this.size[i * 2];
    Q[n * 4] = s.x + L.ox[i] + (lx * c + lz * q) * g; Q[n * 4 + 1] = s.y + ly * g + up; Q[n * 4 + 2] = s.z + L.oz[i] + (lz * c - lx * q) * g; Q[n * 4 + 3] = kind + Math.min(0.99, power);
  }
}
const FLAG = MOVES.indexOf('flag'), ROLES: readonly string[] = ['clap', 'cheer', 'jump', 'wave', 'cool', 'film', 'film2', 'photo', 'flag', 'small', 'bell', 'horn', 'sit', 'umbrella', 'torch', 'flare', 'marshal'];
