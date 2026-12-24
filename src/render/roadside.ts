import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { edgePieces, houses, type Piece } from '../game/edges.ts';
import { rng, vnoise } from '../game/layout.ts';
import { places } from '../game/places.ts';
import { type Stage, WALL } from '../game/stage.ts';
import { loadGLB, tex } from './assets.ts';
import { noiseAt } from './ground.ts';
import { Still } from './herd.ts';
import { common, heightAt, type N, RoughMaterial, skyAt, toView, U } from './shared.ts';
import { LAYER_NEAR } from './sky.ts';
import { float, mix, normalWorld, normalWorldGeometry, positionLocal, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3, vec4, vertexColor } from './tsl.ts';

/** A lamp beside the road: where its light hangs. */
export interface Lamp { x: number; y: number; z: number; kind: 'street' | 'flood'; /** The way a floodlight looks. */ yaw: number }
/** Colour of walls and cliffs against that of the winter mountain. */
const stoneTone = common(new THREE.Color(1, 1, 1));
/** How bright windows and lamp glasses are: 0 by day. */
export const glow = common(0);
/** A thing by its name; one that is made of several materials has a part for each (`house_a`, `house_a__roof` ...). */
type Things = Map<string, { geometry: THREE.BufferGeometry; material: string }[]>;

/** Pictures of walls, cliffs, houses and rails that a land has any use for: the pass has only feet of lamps, in the winter forest nothing is built. */
const NEEDS: Record<Stage['land'], string[]> = { forest: [], alps: ['stone', 'rock', 'house', 'metal'], touge: ['stone'], hellas: ['stone', 'rock', 'metal'], midvinter: [] };

/** What stands beside the mountain road: walls, guard rails, rock, houses, lamps. Merged by material and stretch of road, so only what is near is drawn. */
export class Roadside {
  private things: Things | null = null; private looks: Record<string, THREE.Material> = {}; readonly lamps: Lamp[] = [];
  private maps: Record<string, [THREE.Texture, THREE.Texture] | undefined> = {};
  /** Fetches what this land needs and was not there yet. */
  async load(land: Stage['land']): Promise<void> {
    const names = NEEDS[land].filter(n => !this.maps[n]); if (this.things && !names.length) return; const [glb, ...got] = await Promise.all([this.things ? null : loadGLB('alps/things.glb'), ...names.flatMap(n => [tex(`alps/${n}.webp`, true), tex(`alps/${n}_n.webp`, false)])]), T = this.maps; names.forEach((n, i) => { T[n] = [got[i * 2] as THREE.Texture, got[i * 2 + 1] as THREE.Texture]; }); for (const m of Object.values(this.looks)) m.dispose();
    if (glb) this.things = new Map(); if (glb) for (const [n, m] of glb) { const g = m.geometry; if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4)); const k = n.split('__')[0], l = this.things!.get(k) ?? []; l.push({ geometry: g, material: (m.material as THREE.Material).name }); this.things!.set(k, l); }
    const look = (map: [THREE.Texture, THREE.Texture] | null | undefined, plain: [number, number, number], rough: number, metal = 0, white = 1): THREE.MeshStandardNodeMaterial => {
      const own = map && (map === T.rock || map === T.stone) ? stoneTone : null, m = metal ? new THREE.MeshStandardNodeMaterial() : Object.assign(new RoughMaterial(), { shine: 1 }), P = positionWorld, vc = vertexColor(), c: N = map ? own ? texture(map[0], uv()).xyz.mul(own) : texture(map[0], uv()).xyz : vec3(...plain), nt: N = map ? texture(map[1], uv()) : null, snow = smoothstep(0.45, 0.85, normalWorld.y.add(noiseAt(P.xz.mul(0.7)).x.sub(0.5).mul(0.5))).mul(U.frost.y).mul(white).toVar();
      m.colorNode = vec4(mix(c.mul(noiseAt(P.xz.mul(0.11).add(P.y.mul(0.2))).y.mul(0.3).add(0.85)), vec3(0.76, 0.82, 0.90), snow), 1); m.roughnessNode = mix(nt ? nt.z.mul(0.5).add(0.45) : float(rough), float(0.6), snow); m.metalnessNode = float(metal).mul(snow.oneMinus()); m.aoNode = vc.x.mul(skyAt(P.xz)).mul(U.ambient);
      if (nt) { const d = nt.xy.sub(0.5).mul(2), side = vec3(normalWorldGeometry.z, 0, normalWorldGeometry.x.negate()); m.normalNode = toView(normalWorldGeometry.add(side.mul(d.x.mul(0.8))).add(vec3(0, d.y.mul(0.8), 0))); } return m;
    };
    this.looks = { stone: look(T.stone, [0.3, 0.29, 0.27], 0.9), rock: look(T.rock, [0.25, 0.24, 0.22], 0.9), plaster: look(T.house, [0.5, 0.47, 0.42], 0.9, 0, 0.3), timber: look(T.house, [0.12, 0.08, 0.05], 0.85, 0, 0.3), roof: look(T.house, [0.1, 0.09, 0.09], 0.8, 0, 1.2), metal: look(T.metal, [0.4, 0.41, 0.42], 0.45, 0.8, 0.5), paint: look(null, [0.55, 0.53, 0.5], 0.7, 0, 0.5), /* the pass: rails under many coats of white, walls of poured concrete */ enamel: look(null, [0.60, 0.61, 0.59], 0.42), concrete: (() => { const m = look(null, [0.30, 0.29, 0.26], 0.88), P = positionWorld, a = P.x.add(P.z.mul(0.8)), run = smoothstep(0.52, 0.78, noiseAt(vec2(a.mul(0.33), P.y.mul(0.035))).x.mul(0.6).add(noiseAt(vec2(a.mul(1.7), P.y.mul(0.11))).y.mul(0.4))), green = smoothstep(0.50, 0.80, noiseAt(vec2(a.mul(0.09), P.y.mul(0.21))).z); m.colorNode = vec4(vec3(0.285, 0.275, 0.245).mul(noiseAt(vec2(a.mul(0.9), P.y.mul(0.9))).y.mul(0.35).add(0.80)).mul(run.mul(0.55).oneMinus()).mul(mix(vec3(1), vec3(0.50, 0.62, 0.34), green.mul(0.7))), 1); return m; })(), snow: look(null, [0.78, 0.83, 0.90], 0.6), /* where cars are left beside the pass */ lot: look(null, [0.155, 0.147, 0.130], 0.95) };
    // Where a block of rock only just comes out of the hill it would show as torn shards: up to about 70 cm above the ground it is drawn back under it
    { const p = positionLocal, h = p.y.sub(heightAt(p.xz)); (this.looks.rock as THREE.MeshStandardNodeMaterial).positionNode = p.sub(vec3(0, smoothstep(0.3, 1.8, h).oneMinus().mul(0.9), 0)); }
    const lit = (c: [number, number, number], base: [number, number, number], strength: number): THREE.Material => { const m = new THREE.MeshStandardNodeMaterial(); m.colorNode = vec4(vec3(...base), 1); m.roughnessNode = float(0.2); m.aoNode = skyAt(positionWorld.xz).mul(U.ambient); m.emissiveNode = vec3(...c).mul(glow).mul(strength); return m; }; const pane = lit([1, 0.60, 0.26], [0.02, 0.025, 0.03], 1) as THREE.MeshStandardNodeMaterial, seen = vertexColor();
    // Behind a lit pane: a lamp in the room, and in most of them curtains that glow. Red in the vertices is how bright the room is, green whether it has curtains
    const wx = uv().x.fract(), drape = smoothstep(0.34, 0.27, wx).add(smoothstep(0.66, 0.73, wx)).clamp(0, 1).mul(seen.y), fold = wx.mul(88).sin().mul(0.16).add(0.84), room = vec2(wx.sub(0.5), uv().y.sub(0.32).mul(1.2)).length().pow(2).mul(-5).exp().mul(0.85).add(0.30);
    pane.colorNode = vec4(mix(vec3(0.02, 0.025, 0.03), vec3(0.20, 0.19, 0.17).mul(fold), drape), 1); pane.emissiveNode = mix(vec3(1, 0.62, 0.28).mul(room), vec3(1, 0.50, 0.19).mul(fold).mul(0.42), drape).mul(seen.x).mul(glow).mul(1.35); this.looks.window = pane; this.looks.lamp_glass = lit([1, 0.72, 0.42], [0.5, 0.48, 0.42], 14);
  }
  /** All of it for one stage. */
  build(stage: Stage): THREE.Group {
    const pass = stage.land === 'touge', dry = stage.land === 'hellas'; stoneTone.value.setRGB(...(dry ? [2.45, 2.02, 1.38] : [1, 1, 1]) as [number, number, number]); if (pass) this.things!.has('wall_poured') || this.things!.set('wall_poured', poured());
    const group = new THREE.Group(), R = rng(stage.data.seed + 41), T = this.things!, by = new Map<string, THREE.BufferGeometry[]>(); this.lamps.length = 0;
    const L = rng(stage.data.seed + 97), light = (g: THREE.BufferGeometry): void => { const id = g.attributes.uv, c = g.attributes.color, on = new Map<number, [number, number]>(); for (let i = 0; i < id.count; i++) { const k = Math.floor(id.getX(i)); if (!on.has(k)) on.set(k, [L() < 0.45 ? 0 : 0.45 + L() * 0.55, L() < 0.7 ? 1 : 0]); c.setXYZW(i, ...on.get(k)!, 1, 1); } };
    const put = (name: string, x: number, y: number, z: number, yaw: number, pitch = 0, sx = 1, sy = 1, sz = 1): void => {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, pitch, 'YZX')), new THREE.Vector3(sx, sy, sz));
      for (const t of T.get(name) ?? []) { const g = t.geometry.clone(); g.applyMatrix4(m); if (t.material === 'window') light(g); if (sx * sy * sz < 0 && g.index) { const q = g.index; for (let i = 0; i < q.count; i += 3) { const a = q.getX(i); q.setX(i, q.getX(i + 1)); q.setX(i + 1, a); } } const k = `${pass && t.material === 'metal' ? 'enamel' : t.material}|${Math.round(x / 130)}|${Math.round(z / 130)}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push(g); }
    };
    // Pieces run along their own X axis; `yaw` of a piece is the way it runs, measured from Z
    const run = (p: Piece) => p.yaw - Math.PI / 2, pick = (l: string[]) => l[Math.floor(R() * l.length)]; let rockAt = -99;
    const all = edgePieces(stage), joined = (a: Piece, b?: Piece) => !!b && a.kind === b.kind && a.side === b.side && Math.abs(a.s - b.s) < 7;
    for (const [i, p] of all.entries()) {
      const flip = R() < 0.5 ? Math.PI : 0, pitch = flip ? -p.pitch : p.pitch, k = p.len / 4;
      if (p.kind === 'wall' && pass) put('wall_poured', p.x, p.y, p.z, run(p) + (p.side > 0 ? 0 : Math.PI), p.side > 0 ? p.pitch : -p.pitch, k * 1.004, 0.9 + 0.2 * Math.abs(Math.sin(p.s * 0.03)), 1);
      else if (p.kind === 'wall') { const v = pick(['a', 'b', 'c']); put(`wall_${v}`, p.x, p.y - 0.05, p.z, run(p) + flip, pitch, k * 1.01, 1, 1); if (stage.white(p.x, p.z, p.y) > 0.4 + R() * 0.4) put(`wall_snow_${v}`, p.x, p.y - 0.05, p.z, run(p) + flip, pitch, k * 1.01, 1, 1); for (const o of [-1, 1]) if (!joined(p, all[i + o])) { const d = o * (p.len / 2 - 0.38); put('wall_end', p.x + Math.sin(p.yaw) * d, p.y - 0.05 + Math.tan(p.pitch) * d, p.z + Math.cos(p.yaw) * d, run(p), p.pitch); } }
      else if (p.kind === 'rail') { put(p.n % 7 === 3 ? 'rail_beam_b' : 'rail_beam', p.x, p.y, p.z, run(p) + (p.side > 0 ? 0 : Math.PI), p.side > 0 ? p.pitch : -p.pitch, k * (pass ? 1.05 : 1.02), 1, 1); for (const o of [-1, 1]) put('rail_post', p.x + Math.sin(p.yaw) * o, p.y + Math.sin(p.pitch) * o, p.z + Math.cos(p.yaw) * o, run(p) + (p.side > 0 ? 0 : Math.PI)); }
      else if (p.kind === 'rock' && p.s - rockAt > 11 + R() * 22) {
        // The middle of a piece's surface leans back 0.10 m per metre of height. At the ground it stands just behind what is solid, further up it comes out of the hill; where the hill is low it is sunk
        rockAt = p.s; const name = `rock_${pick(['a', 'b', 'c', 'd', 'e', 'f'])}`, s = 0.7 + R() * 0.45, w = stage.at(stage.w, p.s) / 2, g = T.get(name)?.[0].geometry; if (!g) continue; if (!g.boundingBox) g.computeBoundingBox(); const h = stage.place(p.s, p.side * (w + WALL + 4)), foot = stage.place(p.s, 0).y - 0.35, over = Math.max(0, foot + g.boundingBox!.max.y * s - stage.shape(h.x, h.z) - 0.6), bend = Math.max(0, stage.at(stage.kv, p.s) * p.side) * (3.4 * s) ** 2 / 2, q = stage.place(p.s, p.side * (w + WALL + 0.26 + bend - 0.10 * over));
        put(name, q.x, foot - over, q.z, run(p) + (p.side > 0 ? 0 : Math.PI) + (R() - 0.5) * 0.16, 0, flip ? -s : s, s, s);
      }
    }
    for (const h of houses(stage)) put(['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'barn_a', 'chapel_a'][h.kind], h.x, h.y - 0.25, h.z, h.yaw);
    for (const l of stage.alps?.lamps ?? []) { const flood = l.s < stage.data.startS + 20 && l.s > stage.data.startS + 10 || l.s > stage.data.finishS - 10, q = stage.place(l.s, l.side * (stage.at(stage.w, l.s) / 2 + (flood ? 3.4 : 2.5))), y = stage.shape(q.x, q.z), yaw = q.yaw + (l.side > 0 ? -Math.PI / 2 : Math.PI / 2), out = flood ? 0.2 : 0.9; put(flood ? 'floodlight' : 'lamp_post', q.x, y - 0.05, q.z, yaw); this.lamps.push({ x: q.x + Math.sin(yaw) * out, y: y + (flood ? 5 : 4.6), z: q.z + Math.cos(yaw) * out, kind: flood ? 'flood' : 'street', yaw }); }
    // Walls of a fold away from the road, and gravel in front of a house: a sheet that follows the ground and ends below it. See places.ts
    for (const [i, w] of places(stage).walls.entries()) put(`wall_${'abc'[i % 3]}`, w.x, w.y - 0.05, w.z, w.yaw - Math.PI / 2, w.pitch, 1.01, 1, 1); for (const l of places(stage).lots) by.set(`lot|${l.from}`, [spread(stage, l)]);
    if (stage.land === 'alps' || stage.land === 'midvinter') for (let s = 60; s < stage.n - 60; s += 23 + R() * 20) { const side = R() < 0.5 ? 1 : -1, w = stage.at(stage.w, s) / 2, q = stage.place(s, side * (w + 0.55)); if (R() < 0.3 && stage.land === 'alps') put('km_stone', q.x, stage.shape(q.x, q.z) - 0.05, q.z, q.yaw); else for (let k = 0; k < 2 + R() * 4; k++) { const e = stage.place(s + (R() - 0.5) * 5, side * (w + 0.25 + R() * 1.3)); const y = stage.shape(e.x, e.z); if (stage.white(e.x, e.z, y) > 0.3 || stage.banks[side > 0 ? 0 : 1][Math.round(s)] > 0.1) put(`clod_${pick(['a', 'b', 'c'])}`, e.x, y, e.z, R() * 6.28, 0, 0.4 + R() * 0.8, 0.4 + R() * 0.8, 0.4 + R() * 0.8); } }
    // One object per material, cut into stretches of road
    const mats = new Map<string, { geometry: THREE.BufferGeometry; group: string }[]>(), still: Still[] = group.userData.still = []; for (const [k, l] of by) { const [mat, ...at] = k.split('|'); let q = mats.get(mat); if (!q) mats.set(mat, q = []); for (const geometry of l) q.push({ geometry, group: at.join() }); } for (const [mat, l] of mats) { const q = new Still(l, this.looks[mat] ?? this.looks.paint, LAYER_NEAR); still.push(q); group.add(q.group); } return group;
  }
}
/** Trodden gravel beside the road, with a ragged rim. It lies three fingers above the ground, which is drawn in steps of half a metre. */
function spread(stage: Stage, l: { from: number; to: number; side: 1 | -1; e: [number, number] }): THREE.BufferGeometry {
  const nS = Math.ceil((l.to - l.from) * 1.2), nE = Math.ceil((l.e[1] - l.e[0]) * 1.4), pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []; for (let i = 0; i <= nS; i++) for (let k = 0; k <= nE; k++) {
    const rim = i === 0 || i === nS || k === 0 || k === nE, rag = vnoise(i * 0.7 + k * 0.7, k * 0.3 - i * 0.3, 91) * 0.7, s = l.from + (l.to - l.from) * i / nS + (i === 0 || i === nS ? rag * 0.8 : 0), e = l.e[0] + (l.e[1] - l.e[0]) * k / nE + (k === nE ? rag : 0), q = stage.place(s, l.side * (stage.at(stage.w, s) / 2 + e)), h = (x: number, z: number) => stage.shape(x, z), a = h(q.x - 0.5, q.z) - h(q.x + 0.5, q.z), b = h(q.x, q.z - 0.5) - h(q.x, q.z + 0.5), m = 1 / Math.hypot(a, 1, b); pos.push(q.x, q.y + (rim ? -0.10 : 0.055), q.z); nor.push(a * m, m, b * m); const v = 0.80 + 0.20 * vnoise(q.x / 1.7, q.z / 1.7, 92); col.push(v, v, v, 1); if (i < nS && k < nE) { const p = i * (nE + 1) + k, r = p + nE + 1; if (l.side > 0) idx.push(p, r, p + 1, p + 1, r, r + 1); else idx.push(p, p + 1, r, p + 1, r + 1, r); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); return g;
}
/** Four metres of retaining wall: it leans against the slope, has a joint at its end and drains with dark streaks below them. */
function poured(): { geometry: THREE.BufferGeometry; material: string }[] {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], P: [number, number, number][] = [[-0.25, 0.17, 0.55], [1.10, 0.02, 1], [1.17, -0.04, 1], [1.17, -0.30, 0.9]], xs = [-2, -1.985, -1.02, -0.98, 0.98, 1.02, 1.985, 2]; for (const x of xs) for (const [y, z, a] of P) { const joint = Math.abs(x) === 2, streak = Math.abs(Math.abs(x) - 1) < 0.03; pos.push(x, y, joint ? z - 0.015 : z); const v = a * (joint ? 0.35 : streak && y < 1 ? 0.55 : 1); col.push(v, v, v, 1); }
  for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < P.length - 1; k++) { const a = i * P.length + k, b = a + P.length; idx.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals(); return [{ geometry: g, material: 'concrete' }];
}
