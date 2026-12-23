import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { edgePieces, houses, type Piece } from '../game/edges.ts';
import { rng } from '../game/layout.ts';
import { type Stage, WALL } from '../game/stage.ts';
import { loadGLB, tex } from './assets.ts';
import { noiseAt } from './ground.ts';
import { type N, skyAt, toView, U } from './shared.ts';
import { LAYER_NEAR } from './sky.ts';
import { float, mix, normalWorld, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3, vec4, vertexColor } from './tsl.ts';

/** A lamp beside the road: where its light hangs. */
export interface Lamp { x: number; y: number; z: number; kind: 'street' | 'flood'; /** The way a floodlight looks. */ yaw: number }
/** How bright windows and lamp glasses are: 0 by day. */
export const glow = uniform(0);
type Things = Map<string, { geometry: THREE.BufferGeometry; material: string }>;

/** What stands beside the mountain road: walls, guard rails, rock, houses, lamps. Merged by material and stretch of road, so only what is near is drawn. */
export class Roadside {
  private things: Things | null = null; private looks: Record<string, THREE.Material> = {}; readonly lamps: Lamp[] = [];
  async load(): Promise<void> {
    if (this.things) return; const names = ['stone', 'rock', 'house', 'metal'], [glb, ...maps] = await Promise.all([loadGLB('alps/things.glb'), ...names.flatMap(n => [tex(`alps/${n}.webp`, true), tex(`alps/${n}_n.webp`, false)])]); const T: Record<string, [THREE.Texture, THREE.Texture]> = {}; names.forEach((n, i) => { T[n] = [maps[i * 2] as THREE.Texture, maps[i * 2 + 1] as THREE.Texture]; });
    this.things = new Map(); for (const [n, m] of glb) { const g = m.geometry; if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4)); this.things.set(n, { geometry: g, material: (m.material as THREE.Material).name }); }
    const look = (map: [THREE.Texture, THREE.Texture] | null, plain: [number, number, number], rough: number, metal = 0, white = 1): THREE.MeshStandardNodeMaterial => {
      const m = new THREE.MeshStandardNodeMaterial(), P = positionWorld, vc = vertexColor(), c: N = map ? texture(map[0], uv()).xyz : vec3(...plain), nt: N = map ? texture(map[1], uv()) : null, snow = smoothstep(0.45, 0.85, normalWorld.y.add(noiseAt(P.xz.mul(0.7)).x.sub(0.5).mul(0.5))).mul(U.frost.y).mul(white).toVar();
      m.colorNode = vec4(mix(c.mul(noiseAt(P.xz.mul(0.11).add(P.y.mul(0.2))).y.mul(0.3).add(0.85)), vec3(0.76, 0.82, 0.90), snow), 1); m.roughnessNode = mix(nt ? nt.z.mul(0.5).add(0.45) : float(rough), float(0.6), snow); m.metalnessNode = float(metal).mul(snow.oneMinus()); m.aoNode = vc.x.mul(skyAt(P.xz)).mul(U.ambient);
      if (nt) { const d = nt.xy.sub(0.5).mul(2), side = vec3(normalWorld.z, 0, normalWorld.x.negate()); m.normalNode = toView(normalWorld.add(side.mul(d.x.mul(0.8))).add(vec3(0, d.y.mul(0.8), 0)).normalize()); } return m;
    };
    this.looks = { stone: look(T.stone, [0.3, 0.29, 0.27], 0.9), rock: look(T.rock, [0.25, 0.24, 0.22], 0.9), plaster: look(T.house, [0.5, 0.47, 0.42], 0.9, 0, 0.3), timber: look(T.house, [0.12, 0.08, 0.05], 0.85, 0, 0.3), roof: look(T.house, [0.1, 0.09, 0.09], 0.8, 0, 1.2), metal: look(T.metal, [0.4, 0.41, 0.42], 0.45, 0.8, 0.5), paint: look(null, [0.55, 0.53, 0.5], 0.7, 0, 0.5), snow: look(null, [0.78, 0.83, 0.90], 0.6) };
    const lit = (c: [number, number, number], base: [number, number, number], strength: number): THREE.Material => { const m = new THREE.MeshStandardNodeMaterial(); m.colorNode = vec4(vec3(...base), 1); m.roughnessNode = float(0.2); m.aoNode = skyAt(positionWorld.xz).mul(U.ambient); m.emissiveNode = vec3(...c).mul(glow).mul(strength); return m; }; const pane = lit([1, 0.60, 0.26], [0.02, 0.025, 0.03], 1.1) as THREE.MeshStandardNodeMaterial, cell = noiseAt(vec2(positionWorld.x.add(positionWorld.z).mul(0.37), positionWorld.y.mul(0.21)).floor().mul(0.31)).x; pane.emissiveNode = vec3(1, 0.60, 0.26).mul(glow).mul(smoothstep(0.42, 0.5, cell)).mul(1.1); this.looks.window = pane; this.looks.lamp_glass = lit([1, 0.72, 0.42], [0.5, 0.48, 0.42], 14);
  }
  /** All of it for one stage. */
  build(stage: Stage): THREE.Group {
    const group = new THREE.Group(), R = rng(stage.data.seed + 41), T = this.things!, by = new Map<string, THREE.BufferGeometry[]>(); this.lamps.length = 0;
    const put = (name: string, x: number, y: number, z: number, yaw: number, pitch = 0, sx = 1, sy = 1, sz = 1): void => {
      const t = T.get(name); if (!t) return; const g = t.geometry.index ? t.geometry.clone() : t.geometry.clone(), m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, pitch, 'YZX')), new THREE.Vector3(sx, sy, sz)); g.applyMatrix4(m); if (sx * sy * sz < 0 && g.index) { const q = g.index; for (let i = 0; i < q.count; i += 3) { const a = q.getX(i); q.setX(i, q.getX(i + 1)); q.setX(i + 1, a); } } const k = `${t.material}|${Math.round(x / 130)}|${Math.round(z / 130)}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push(g);
    };
    // Pieces run along their own X axis; `yaw` of a piece is the way it runs, measured from Z
    const run = (p: Piece) => p.yaw - Math.PI / 2, pick = (l: string[]) => l[Math.floor(R() * l.length)]; let rockAt = -99;
    for (const p of edgePieces(stage)) {
      const flip = R() < 0.5 ? Math.PI : 0, pitch = flip ? -p.pitch : p.pitch, k = p.len / 4;
      if (p.kind === 'wall') { const v = pick(['a', 'b', 'c']); put(`wall_${v}`, p.x, p.y - 0.05, p.z, run(p) + flip, pitch, k * 1.01, 1, 1); if (stage.white(p.x, p.z, p.y) > 0.4 + R() * 0.4) put(`wall_snow_${v}`, p.x, p.y - 0.05, p.z, run(p) + flip, pitch, k * 1.01, 1, 1); }
      else if (p.kind === 'rail') { put('rail_beam', p.x, p.y, p.z, run(p) + (p.side > 0 ? 0 : Math.PI), p.side > 0 ? p.pitch : -p.pitch, k * 1.02, 1, 1); for (const o of [-1, 1]) put('rail_post', p.x + Math.sin(p.yaw) * o, p.y + Math.sin(p.pitch) * o, p.z + Math.cos(p.yaw) * o, run(p) + (p.side > 0 ? 0 : Math.PI)); }
      else if (p.kind === 'rock' && p.s - rockAt > 11 + R() * 22) { rockAt = p.s; const q = stage.place(p.s, p.side * (stage.at(stage.w, p.s) / 2 + WALL + 1.5 + R() * 0.6)), s = 0.7 + R() * 0.45; put(`rock_${pick(['a', 'b', 'c', 'd', 'e', 'f'])}`, q.x, stage.shape(q.x, q.z) - 1.6 - R(), q.z, run(p) + flip + (R() - 0.5) * 0.4, 0, s, s, s); }
    }
    for (const h of houses(stage)) put(['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'barn_a', 'chapel_a'][h.kind], h.x, h.y - 0.25, h.z, h.yaw);
    for (const l of stage.alps?.lamps ?? []) { const flood = l.s < stage.data.startS + 20 && l.s > stage.data.startS + 10 || l.s > stage.data.finishS - 10, q = stage.place(l.s, l.side * (stage.at(stage.w, l.s) / 2 + (flood ? 3.4 : 2.5))), y = stage.shape(q.x, q.z), yaw = q.yaw + (l.side > 0 ? -Math.PI / 2 : Math.PI / 2), out = flood ? 0.2 : 0.9; put(flood ? 'floodlight' : 'lamp_post', q.x, y - 0.05, q.z, yaw); this.lamps.push({ x: q.x + Math.sin(yaw) * out, y: y + (flood ? 5 : 4.6), z: q.z + Math.cos(yaw) * out, kind: flood ? 'flood' : 'street', yaw }); }
    for (let s = 60; s < stage.n - 60; s += 23 + R() * 20) { const side = R() < 0.5 ? 1 : -1, w = stage.at(stage.w, s) / 2, q = stage.place(s, side * (w + 0.55)); if (R() < 0.3) put('km_stone', q.x, stage.shape(q.x, q.z) - 0.05, q.z, q.yaw); else for (let k = 0; k < 2 + R() * 4; k++) { const e = stage.place(s + (R() - 0.5) * 5, side * (w + 0.25 + R() * 1.3)); put(`clod_${pick(['a', 'b', 'c'])}`, e.x, stage.shape(e.x, e.z), e.z, R() * 6.28, 0, 0.5 + R(), 0.5 + R(), 0.5 + R()); } }
    for (const [k, l] of by) { const m = new THREE.Mesh(mergeGeometries(l, false)!, this.looks[k.split('|')[0]] ?? this.looks.paint); m.receiveShadow = true; m.castShadow = true; m.layers.enable(LAYER_NEAR); group.add(m); } return group;
  }
}
