import * as THREE from 'three/webgpu';
import { CHUNK, CHUNKS, PLANT_KINDS, STRIDE, TREE_KINDS } from '../game/scatter.ts';
import { WORLD } from '../game/layout.ts';
import { BASE, loadGLB, tex } from './assets.ts';
import { noiseAt } from './ground.ts';
import { common, dither, heightAt, type N, RoughMaterial, skyAt, toView, U, W } from './shared.ts';
import { Flock, Herd } from './herd.ts';
import { LAYER_FAR, LAYER_NEAR } from './sky.ts';
import { attribute, cameraPosition, cos, cross, dFdx, dFdy, float, floor, Fn, fract, max, mix, normalize, normalGeometry, positionGeometry, sin, smoothstep, step, texture, uv, varying, vec2, vec3, vec4, vertexColor } from './tsl.ts';

/** Trees turn from meshes into pictures over this distance, where a picture has as many pixels as the screen shows. Long lenses push it out. */
const FADE = { from: 39.5, to: 45 }, fadeU = common(new THREE.Vector2(FADE.from, FADE.to));

/** Eight numbers per copy, as the materials read them: position + scale, cos, sin, tint, kind. */
const ROW = 8;
function rows(list: Float32Array): Float32Array<ArrayBuffer> { const n = list.length / STRIDE, r = new Float32Array(n * ROW); for (let i = 0; i < n; i++) { const o = i * STRIDE, q = i * ROW; r[q] = list[o]; r[q + 1] = list[o + 1]; r[q + 2] = list[o + 2]; r[q + 3] = list[o + 3]; r[q + 4] = Math.cos(list[o + 4]); r[q + 5] = Math.sin(list[o + 4]); r[q + 6] = list[o + 6]; r[q + 7] = list[o + 5]; } return r; }
/** A long list of copies that never changes, apart from single trees that are taken out of it. */
class Fixed {
  readonly mesh: THREE.Mesh; private a: THREE.InstancedInterleavedBuffer;
  constructor(base: THREE.BufferGeometry, material: THREE.Material, data: Float32Array) { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]); this.a = new THREE.InstancedInterleavedBuffer(data, ROW, 1); g.setAttribute('ia', new THREE.InterleavedBufferAttribute(this.a, 4, 0)); g.setAttribute('ib', new THREE.InterleavedBufferAttribute(this.a, 4, 4)); g.instanceCount = data.length / ROW; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; }
  /** Take a copy out of the picture, or put it back. */
  hide(i: number, scale: number): void { (this.a.array as Float32Array)[i * ROW + 3] = scale; this.a.addUpdateRange(i * ROW + 3, 1); this.a.needsUpdate = true; }
}

const ia = (): N => attribute('ia', 'vec4'), ib = (): N => attribute('ib', 'vec4');
const rotY = (p: N, b: N): N => vec3(p.x.mul(b.x).add(p.z.mul(b.y)), p.y, p.z.mul(b.x).sub(p.x.mul(b.y)));

/** World position of a copy, bent by the wind. `flex` 0-1 comes from the vertex colours. */
function place(flex: N, amount: number): N {
  const lean = leaning; return Fn(() => {
    const a = ia(), b = ib(), p = rotY(positionGeometry, b).mul(a.w).toVar(), ph = b.z.mul(6.28).add(a.x.mul(0.07)).add(a.z.mul(0.05)), t = U.time;
    const gust = sin(t.mul(0.9).add(a.x.mul(0.045)).add(a.z.mul(0.03))).mul(0.5).add(0.75), sway = sin(t.mul(1.7).add(ph)).mul(0.6).add(sin(t.mul(4.3).add(ph.mul(2.3)).add(p.y.mul(1.3))).mul(0.35)).mul(gust);
    const k = flex.mul(flex).mul(amount); return lean ? tip(p).add(a.xyz) : p.add(vec3(U.wind.x, 0, U.wind.y).mul(sway.mul(k))).add(a.xyz);
  })();
}
/** Tip around the break, a hand above the ground, towards the direction of the fall. Set while the materials for fallen trees are made. */
let leaning = false;
const tip = (p: N, at = 0.16): N => { const c = attribute('ic', 'vec4'), k = vec3(c.y, 0, c.x.negate()), q = p.sub(vec3(0, at, 0)), cs = cos(c.z), sn = sin(c.z), r = q.mul(cs).add(cross(k, q).mul(sn)).add(k.mul(k.dot(q)).mul(cs.oneMinus())).add(vec3(0, at, 0)); return at > 0 ? p.y.lessThan(at).select(p, r) : r; };
const worldNormal = (): N => varying(leaning ? tip(rotY(normalGeometry, ib()), 0) : rotY(normalGeometry, ib()));

/**
 * Alpha cut-off for needles. Far away a texture averages needles and gaps to one value, and a fixed cut-off turns whole twigs
 * into solid patches. There the cut-off varies from cell to cell, about one pixel each and fixed to the twig, so the share of gaps survives.
 */
const cutoff = (u: N, size: N): N => {
  const t = u.mul(size), dx = dFdx(t), dy = dFdy(t), lod = max(dx.dot(dx), dy.dot(dy)).max(1e-4).log2().mul(0.5), cell = floor(t.div(lod.max(0).ceil().exp2())), h = fract(cell.dot(vec2(12.9898, 78.233)).sin().mul(43758.5453));
  return mix(float(0.42), h.mul(0.40).add(0.24), smoothstep(1.8, 3.6, lod));
};
/** Conifers are greyer and more olive than the scans. */
const olive = (c: N): N => mix(c, vec3(c.dot(vec3(0.3, 0.6, 0.1))).mul(vec3(1.0, 1.04, 0.80)), 0.30);
/** Winter: how much snow lies on something that faces `up` (1 = straight up) at a place. Always 0 in the forests. */
const SNOW = vec3(0.76, 0.82, 0.90);
/** Snow lies on the outside of a branch, under the open sky: in the shade it is blue, not black. */
const snowlit = (ao: N, white: N): N => mix(ao, ao.mul(0.45).add(0.50), white);
const snowOn = (up: N, wp: N): N => mix(U.frost.x, U.frost.y, smoothstep(U.snowline.sub(80), U.snowline.add(30), wp.y)).mul(smoothstep(-0.10, 0.62, up.add(noiseAt(wp.xz.mul(0.23).add(wp.y.mul(0.31))).x.sub(0.5).mul(1.1)))).clamp(0, 1);
/** Light that shines through leaves and needles when looking towards the sun. */
function through(color: N, wp: N, amount: number): N {
  const v = normalize(wp.sub(cameraPosition)), f = v.dot(U.sunDir).max(0).pow(3); return color.mul(U.sunColor).mul(f.mul(amount * 0.42)).mul(skyAt(wp.xz).pow(1.4)).min(vec3(1.4));
}

/** Bare larch twigs keep their own brown and yellow. */
/** How much light of the sky reaches the branches at a place: deep in the forest still about a quarter, or near trees in the shade turn into black shapes. */
const under = (xz: N): N => skyAt(xz).pow(1.15).mul(0.78).add(0.27);
const BARE = (tint: N): N => mix(vec3(0.42, 0.42, 0.37), vec3(0.58, 0.54, 0.41), tint);
function treeMaterials(kind: 'fir' | 'spruce' | 'larch', t: Record<string, THREE.Texture>, fade: boolean): { wood: THREE.Material; leaf: THREE.Material } {
  const vc = vertexColor(), wood = new RoughMaterial(), leaf = new RoughMaterial({ side: THREE.DoubleSide }), dist = varying(ia().xyz.sub(cameraPosition).length());
  const cut = fade ? dither().greaterThan(smoothstep(fadeU.x, fadeU.y, dist)) : float(1).greaterThan(0.5);
  wood.positionNode = place(vc.y.mul(0.5), 0.20); const bark = texture(t.bark, uv()), wp = varying(place(vc.y.mul(0.5), 0));
  // Moss creeps up the shady side
  const wn = worldNormal(), moss = smoothstep(0.45, 0.75, noiseAt(wp.xz.mul(0.31).add(wp.y.mul(0.23))).x.add(wn.z.mul(-0.12))).mul(smoothstep(4.5, 0.2, wp.y.sub(varying(ia().y)))).mul(0.75);
  wood.colorNode = vec4(mix(mix(bark.xyz.mul(vec3(0.92, 0.86, 0.78)), vec3(0.075, 0.095, 0.022), moss), SNOW, snowOn(wn.y.sub(0.45), wp).mul(0.9)), 1); wood.normalNode = toView(wn); wood.roughnessNode = float(0.9); wood.aoNode = vc.x.mul(skyAt(wp.xz)).mul(U.ambient); if (fade) wood.maskNode = cut;
  leaf.positionNode = place(vc.y, 0.34); const c = texture(t[kind + '_twig'], uv()), tint = varying(ib().z), wl = varying(place(vc.y, 0)), age = vc.z;
  const full = c.xyz.mul(kind === 'larch' ? BARE(tint) : mix(vec3(0.36, 0.45, 0.44), vec3(0.54, 0.55, 0.42), tint)).mul(kind === 'fir' ? 1.05 : 0.95).mul(mix(float(0.75), float(1.12), age)).mul(vc.x.mul(0.62).add(0.38)), dapple = smoothstep(0.36, 0.62, noiseAt(vec2(wl.x.add(wl.z.mul(0.6)).mul(0.83), wl.y.add(wl.z.mul(0.35)).mul(0.71))).x).mul(0.62).add(0.46), col = (kind === 'larch' ? full : olive(full)).mul(dapple).toVar();
  const white = snowOn(worldNormal().y.abs().mul(0.9).sub(0.12), wl).toVar(); leaf.colorNode = vec4(mix(col, SNOW, white), 1);  leaf.normalNode = toView(normalize(worldNormal())); leaf.roughnessNode = float(0.72); leaf.aoNode = snowlit(vc.x.mul(vc.x.mul(0.4).add(0.6)).mul(0.82).add(0.18).mul(under(wl.xz)), white).mul(U.ambient); leaf.emissiveNode = through(col, wl, 0.60).mul(vc.x).mul(white.oneMinus()); leaf.maskNode = cut.and(c.w.greaterThan(cutoff(uv(), vec2(2048, 2048))));
  return { wood, leaf };
}




interface ImpMeta { row: number; h: number; w: number; H: number }
/** All distant trees as one draw call: camera-facing pictures taken from 8 sides, lit with their own normals. */
function impostorMaterial(alb: THREE.Texture, nor: THREE.Texture, meta: Record<string, ImpMeta>, forShadow: boolean): THREE.MeshStandardNodeMaterial {
  const m = new RoughMaterial({ side: THREE.DoubleSide }), rows = TREE_KINDS.length, S = Array.from({ length: rows }, (_, i) => { const q = meta[TREE_KINDS[i]]; return vec3(q.w, q.h, q.H); });
  const a = ia(), b = ib(), kind = b.w;
  const size = Fn(() => { let r: N = S[0]; for (let i = 1; i < rows; i++) r = mix(r, S[i], step(i - 0.5, kind)); return r; })();
  const toCam = forShadow ? U.sunDir : normalize(cameraPosition.sub(a.xyz).mul(vec3(1, 0, 1))), flat = normalize(toCam.mul(vec3(1, 0, 1)));
  // Azimuth in the tree's own frame picks the picture
  const lx = flat.x.mul(b.x).sub(flat.z.mul(b.y)), lz = flat.z.mul(b.x).add(flat.x.mul(b.y)), view = fract(lx.atan(lz).div(6.28318)).mul(8).add(0.5).floor().mod(8);
  const right = vec3(flat.z, 0, flat.x.negate()), d = cameraPosition.sub(a.xyz).length();
  const pos = Fn(() => { const g = positionGeometry, h = g.y.mul(size.y).sub(size.z.mul(0.02)), p = a.xyz.add(right.mul(g.x.mul(size.x)).add(vec3(0, 1, 0).mul(h)).mul(a.w)).toVar(); const keep = forShadow ? float(1) : step(fadeU.x.sub(3), d); return mix(a.xyz.sub(vec3(0, 50, 0)), p, keep); })();
  m.positionNode = pos; const u = varying(vec2(view.add(positionGeometry.x.add(0.5).mul(0.996).add(0.002)).div(8), kind.add(positionGeometry.y.oneMinus().mul(0.996).add(0.002)).div(rows))), c = texture(alb, u).bias(-0.35);
  if (forShadow) { m.colorNode = vec4(0, 0, 0, c.w); m.alphaTest = 0.4; return m; }
  const n = texture(nor, u).xyz.toVar(), nx = n.x.sub(0.5).mul(2), ny = n.y.sub(0.5).mul(2), nz = float(1).sub(nx.mul(nx)).sub(ny.mul(ny)).max(0.05).sqrt(), vr = varying(right), vf = varying(flat), wn = vr.mul(nx).add(vec3(0, ny, 0)).add(vf.mul(nz));
  const tint = varying(b.z), wp = varying(pos), bare = varying(step(11.5, kind)), col = c.xyz.mul(mix(mix(vec3(0.36, 0.45, 0.44), vec3(0.54, 0.55, 0.42), tint), BARE(tint), bare)).toVar(), vd = varying(d);
  // The cut-off varies with noise fixed to the tree, which breaks up solid outlines. Noise fixed to the screen would leave dots against the sky
  const white = snowOn(wn.y.sub(0.02), wp).mul(n.z.mul(0.5).add(0.5)).toVar(); const deep = smoothstep(0.02, 0.42, n.z).mul(0.62).add(0.38); m.colorNode = vec4(mix(mix(olive(col), col, bare), SNOW, white).mul(mix(deep, deep.mul(0.35).add(0.65), white)), 1); m.maskNode = dither().lessThan(smoothstep(fadeU.x, fadeU.y, vd)).and(c.w.greaterThan(cutoff(u, vec2(2048, 512 * rows)))); m.normalNode = toView(normalize(wn)); m.roughnessNode = float(0.8); m.aoNode = snowlit(n.z.mul(0.88).add(0.12).mul(under(wp.xz)), white).mul(U.ambient); m.emissiveNode = through(col, wp, 0.58).mul(n.z).mul(white.oneMinus()); return m;
}

function cardMaterial(alb: THREE.Texture, nor: THREE.Texture): THREE.MeshStandardNodeMaterial {
  const m = new RoughMaterial({ side: THREE.DoubleSide }), b = ib(), k = b.w, cell = varying(vec2(k.mod(4), k.div(4).floor())), u = vec2(uv().x.mul(0.99).add(0.005), uv().y.oneMinus().mul(0.99).add(0.005)), c = texture(alb, cell.add(u).div(vec2(4, 2)));
  const h = uv().y, wp = varying(place(h, 0)), d = varying(ia().xyz.sub(cameraPosition).length()); m.positionNode = Fn(() => { const q = place(h, 0.12).toVar(); return vec3(q.x, q.y.add(heightAt(q.xz).sub(ia().y).sub(0.03)), q.z); })(); // the foot follows the slope
  const n = texture(nor, cell.add(u).div(vec2(4, 2))), wn = varying(rotY(normalGeometry, b)); m.colorNode = vec4(c.xyz.mul(mix(vec3(0.54, 0.60, 0.51), vec3(0.76, 0.70, 0.58), varying(b.z))), c.w.mul(smoothstep(-0.02, 0.20, h.add(noiseAt(wp.xz.mul(0.7).add(uv().x.mul(0.35))).x.sub(0.5).mul(0.35))))); m.alphaTest = 0.35;
  m.maskNode = dither().lessThan(smoothstep(23.5, 25.5, d).mul(smoothstep(135, 122, d))); m.normalNode = toView(normalize(vec3(wn.x.mul(0.3).add(n.x.sub(0.5).mul(0.8)), 1, wn.z.mul(0.3)))); m.roughnessNode = float(0.85); m.aoNode = n.z.mul(skyAt(wp.xz)).mul(U.ambient); m.emissiveNode = through(c.xyz, wp, 0.7).mul(h); return m;
}

function grassMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new RoughMaterial({ side: THREE.DoubleSide }), vc = vertexColor(), b = ib(), wp = varying(place(vc.w, 0)), d = varying(ia().xyz.sub(cameraPosition).length()); m.positionNode = place(vc.w, 0.13);
  const green = vc.xyz.mul(mix(vec3(0.55, 0.60, 0.50), vec3(0.77, 0.70, 0.58), varying(b.z))), col = mix(green, vec3(green.dot(vec3(0.3, 0.6, 0.1))).mul(vec3(1.55, 1.18, 0.66)), U.frost.y.min(1).mul(0.85)).toVar(); // dead and yellow in winter
  m.colorNode = vec4(col, 1); m.maskNode = dither().greaterThan(smoothstep(23.5, 25.5, d)); m.normalNode = toView(normalize(worldNormal().mul(vec3(0.7, 1, 0.7)).add(vec3(0, 0.6, 0)))); m.roughnessNode = float(0.62); m.aoNode = vc.w.mul(0.75).add(0.25).mul(skyAt(wp.xz)).mul(U.ambient); m.emissiveNode = through(col, wp, 0.9).mul(vc.w); return m;
}
function leafyMaterial(map: THREE.Texture, tint: N, flex: number): THREE.MeshStandardNodeMaterial {
  const m = new RoughMaterial({ side: THREE.DoubleSide }), vc = vertexColor(), wp = varying(place(vc.y, 0)), c = texture(map, uv()).xyz.mul(tint).toVar(), d = varying(ia().xyz.sub(cameraPosition).length()); m.positionNode = place(vc.y, flex);
  m.colorNode = vec4(c, 1); m.maskNode = dither().greaterThan(smoothstep(23.5, 25.5, d)); m.normalNode = toView(normalize(worldNormal().add(vec3(0, 0.5, 0)))); m.roughnessNode = float(0.6); m.aoNode = vc.x.mul(skyAt(wp.xz)).mul(U.ambient); m.emissiveNode = through(c, wp, 0.7).mul(vc.x); return m;
}
function solidMaterial(map: THREE.Texture, mossy: number): THREE.MeshStandardNodeMaterial {
  const m = new RoughMaterial(), vc = vertexColor(), wp = varying(place(float(0), 0)), wn = worldNormal(); m.positionNode = place(float(0), 0);
  const moss = smoothstep(0.45, 0.72, wn.y.mul(0.55).add(noiseAt(wp.xz.mul(0.55)).x.mul(0.6)).sub(0.12)).mul(mossy); const winter = U.frost.y.min(1); m.colorNode = vec4(mix(mix(texture(map, uv()).xyz, vec3(0.085, 0.10, 0.025).mul(noiseAt(wp.xz.mul(2.1)).y.add(0.5)), moss.mul(winter.oneMinus())), SNOW, snowOn(wn.y.sub(0.35), wp)), 1); m.normalNode = toView(normalize(wn)); m.roughnessNode = float(0.88); m.aoNode = vc.x.mul(skyAt(wp.xz)).mul(U.ambient); return m;
}

function quad(crossed: number, w = 1): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], t: number[] = [], idx: number[] = [];
  for (let k = 0; k < crossed; k++) { const a = k * Math.PI / crossed, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, o = p.length / 3; p.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); for (let i = 0; i < 4; i++) n.push(-s * 2 / w, 0.2, c * 2 / w); t.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(idx); return g;
}

const CARD_W = [1.25, 1.25, 1.25, 1.25, 1.6, 1.6, 1.8, 1.6];
const CARD_OF = [[2, 2], [0, 1], [3, 0], [2, 2], [5, 5], [4, 4], [4, 5], [5, 5], [6, 6], [7, 7], [6, 7], [7, 6]];

/** What there is of a kind of tree: which shapes in the herds of wood and of needles. The finer shape is followed by the simpler one. */
interface Kind { wood: number; leaves: number; leaf: number }
/** Metres of travel and degrees of turning after which the plants are picked afresh. What is picked reaches a little further than what is seen. */
const STEP = 1.5, TURN = Math.cos(3 / 57.3), WIDER = 1.17;

export class Vegetation {
  readonly group = new THREE.Group(); stats = { trees: 0, plants: 0 };
  private reach = 1; private found: { d: number; i: number }[] = []; private kinds: (Kind | undefined)[] = []; private wood!: Herd; private leaves: Herd[] = []; private woodShade!: Herd; private leafShade: Herd[] = []; private shade!: Herd; private cards!: Herd; private plants: { herd: Herd; shape: number }[] = []; private plantHerds: Herd[] = [];
  private treeRows: Float32Array = new Float32Array(0); private plantRows: Float32Array = new Float32Array(0); private cardRows: Float32Array = new Float32Array(0);
  private frustum = new THREE.Frustum(); private box = new THREE.Box3(); private wide = new THREE.PerspectiveCamera(); private last = { x: 1e9, y: 0, z: 0, dir: new THREE.Vector3(), zoom: 0 }; /** Something has changed: pick everything again. */ private stale = true;

  /** Breakable trees: where each one sits in the long lists, which are down, and the fallen ones by kind. */
  private spots = new Map<number, { i: number; at: [Fixed, number][] }>(); private down = new Set<number>(); fallen!: [Herd, Herd]; get rowsOfTrees(): Float32Array { return this.treeRows; }
  /** Take a broken tree out of all pictures. Returns its place in the tree list, or -1. */
  fell(id: number): number { const s = this.spots.get(id); if (!s || this.down.has(id)) return -1; this.down.add(id); this.stale = true; for (const [c, i] of s.at) c.hide(i, 0); return s.i; }
  regrow(): void { this.stale = true; for (const id of this.down) { const s = this.spots.get(id)!; for (const [c, i] of s.at) c.hide(i, W.scatter.trees[s.i * STRIDE + 3]); } this.down.clear(); }
  /** Pick everything afresh. */ again(): void { this.stale = true; }
  set warm(on: boolean) { Herd.warm = on; this.stale = true; }
  async load(): Promise<void> {
    const names = ['trees/bark.jpg', 'trees/fir_twig.webp', 'trees/spruce_twig.webp', 'trees/larch_twig.webp', 'props/fern.jpg', 'props/shrub.jpg', 'props/rock1.jpg', 'props/rock2.jpg', 'props/stump1.jpg', 'props/stump2.jpg', 'props/log1.jpg', 'props/log2.jpg', 'props/branch.jpg'];
    const [fir, spruce, tall, larch, props, meta, imp, impN, cards, cardsN, ...maps] = await Promise.all([loadGLB('trees/fir.glb'), loadGLB('trees/spruce.glb'), loadGLB('trees/tall.glb'), loadGLB('trees/larch.glb'), loadGLB('props/props.glb'), fetch(BASE + 'trees/imp.json').then(r => r.json()), tex('trees/imp.webp', true, false), tex('trees/imp_n.webp', false, false), tex('props/cards.webp', true, false), tex('props/cards_n.webp', false, false), ...names.map(n => tex(n, true))]);
    const T: Record<string, THREE.Texture> = {}; names.forEach((n, i) => { T[n.replace(/.*\//, '').replace(/\..*/, '')] = maps[i] as THREE.Texture; });
    // Bark is the same for all, needles come in three kinds
    const src = { fir, spruce, tall, larch }, geo = (kind: keyof typeof src, l: string, L: number, p: string): THREE.BufferGeometry => src[kind].get(`${kind}_${l}_L${L}_${p}`)!.geometry, woods: THREE.BufferGeometry[] = [], twigs: { look: 'fir' | 'spruce' | 'larch'; list: THREE.BufferGeometry[] }[] = [{ look: 'fir', list: [] }, { look: 'spruce', list: [] }, { look: 'larch', list: [] }];
    for (const kind of ['fir', 'spruce', 'tall', 'larch'] as const) for (const l of 'abc') { const t = kind === 'fir' ? 0 : kind === 'larch' ? 2 : 1; this.kinds[TREE_KINDS.indexOf(`${kind}_${l}`)] = { wood: woods.length, leaves: t, leaf: twigs[t].list.length }; for (const L of [0, 1]) { woods.push(geo(kind, l, L, 'wood')); twigs[t].list.push(geo(kind, l, L, 'leaf')); } }
    /* the fine shapes stand near the camera */ const fine = (n: number): number[] => [...Array(n).keys()].sort((a, b) => a % 2 - b % 2 || a - b);
    const cap = (n: number, fine: number, plain: number) => Array.from({ length: n }, (_, i) => i % 2 ? plain : fine), shaded = (h: Herd): Herd => h.each(m => { m.layers.set(LAYER_NEAR); m.castShadow = true; m.receiveShadow = false; }).addTo(this.group), wf = new Flock(woods), plain = treeMaterials('spruce', T, false);
    this.wood = new Herd(wf, treeMaterials('fir', T, true).wood, cap(woods.length, 160, 700), false, fine(woods.length)).addTo(this.group); this.woodShade = shaded(new Herd(wf, plain.wood, cap(woods.length, 1, 500)));
    for (const { look, list } of twigs) { const f = new Flock(list); this.leaves.push(new Herd(f, treeMaterials(look, T, true).leaf, cap(list.length, 160, 700), false, fine(list.length)).addTo(this.group)); this.leafShade.push(shaded(new Herd(f, treeMaterials(look, T, false).leaf, cap(list.length, 1, 500)))); }
    leaning = true; const fm0 = treeMaterials('spruce', T, false); leaning = false; const abc = (p: string) => new Flock([...'abc'].map(l => geo('spruce', l, 1, p))); this.fallen = [new Herd(abc('wood'), fm0.wood, [90, 90, 90], true).addTo(this.group), new Herd(abc('leaf'), fm0.leaf, [90, 90, 90], true).addTo(this.group)];
    this.farMats = [impostorMaterial(imp as THREE.Texture, impN as THREE.Texture, meta, false), impostorMaterial(imp as THREE.Texture, impN as THREE.Texture, meta, true)]; this.group.add(this.far); this.shade = shaded(new Herd(new Flock([quad(1)]), this.farMats[1], [1600]));
    const sort: [string, (k: string) => boolean, THREE.Material, number][] = [['grass', k => k.startsWith('grass'), grassMaterial(), 2600], ['fern', k => k.startsWith('fern'), leafyMaterial(T.fern, vec3(0.95, 1.0, 0.62), 0.10), 260], ['shrub', k => k.startsWith('shrub'), leafyMaterial(T.shrub, mix(vec3(1.55, 0.80, 0.34), vec3(0.95, 0.98, 0.55), smoothstep(0.25, 0.75, varying(ib().z))), 0.05), 160], ...['rock1', 'rock2', 'stump1', 'stump2', 'log1', 'log2', 'branch'].map(n => [n, (k: string) => k.split('_')[0] === n, solidMaterial(T[n], n.startsWith('rock') ? 0.85 : n === 'branch' ? 0.2 : 0.55), 160] as [string, (k: string) => boolean, THREE.Material, number])];
    for (const [name, has, material, most] of sort) { const mine = PLANT_KINDS.filter(has), h = new Herd(new Flock(mine.map(k => props.get(k)!.geometry)), material, mine.map(() => most)).addTo(this.group); mine.forEach((k, i) => { this.plants[PLANT_KINDS.indexOf(k)] = { herd: h, shape: i }; }); this.plantHerds.push(h); if (!['grass', 'fern', 'shrub'].includes(name)) h.each(m => { m.castShadow = true; m.layers.enable(LAYER_NEAR); }); }
    this.cards = new Herd(new Flock([quad(2)]), cardMaterial(cards as THREE.Texture, cardsN as THREE.Texture), [14000]).each(m => { m.renderOrder = 3; }).addTo(this.group);
  }
  private farMats: THREE.Material[] = []; private sunward: THREE.Mesh | null = null;
  /** Every tree of a stage as a picture, and once more facing the sun for the far shadow map. In place of the stage before. */
  plant(): void {
    this.spots.clear(); this.down.clear(); this.stale = true; for (const m of [...this.far.children, ...(this.sunward ? [this.sunward] : [])] as THREE.Mesh[]) { m.removeFromParent(); m.geometry.dispose(); }
    const all = W.scatter.trees, n = all.length / STRIDE, [farMat, sunMat] = this.farMats, R = rows(all), sh = new Fixed(quad(1), sunMat, R.slice()); this.sunward = sh.mesh; this.treeRows = R; const P = W.scatter.plants; this.plantRows = rows(P);
    { const C = this.cardRows = this.plantRows.slice(); for (let i = 0; i < P.length / STRIDE; i++) { const k = P[i * STRIDE + 5]; if (k >= 12) continue; const v = CARD_OF[k][i & 1]; C[i * ROW + 3] *= CARD_W[v] * (k === 3 ? 0.42 : k > 3 ? 0.95 : 0.9); C[i * ROW + 7] = v; } }
    const remember = (c: Fixed, slot: number, i: number) => { const id = all[i * STRIDE + 7]; if (id) { let l = this.spots.get(id); if (!l) this.spots.set(id, l = { i, at: [] }); l.at.push([c, slot]); } }; for (let i = 0; i < n; i++) remember(sh, i, i);
    // Eight copies of the list, each sorted along one compass direction. Drawn front to back, hidden trees cost next to nothing; in storage order the screen was shaded up to 15 times over
    for (let k = 0; k < 8; k++) { const dx = Math.sin(k * Math.PI / 4), dz = Math.cos(k * Math.PI / 4), depth = new Float32Array(n), order = new Uint32Array(n), D = new Float32Array(n * ROW); for (let i = 0; i < n; i++) { depth[i] = all[i * STRIDE] * dx + all[i * STRIDE + 2] * dz; order[i] = i; } order.sort((a, b) => depth[a] - depth[b]); for (let s = 0; s < n; s++) for (let q = 0; q < ROW; q++) D[s * ROW + q] = R[order[s] * ROW + q]; const f = new Fixed(quad(1), farMat, D); order.forEach((i, slot) => remember(f, slot, i)); f.mesh.renderOrder = 4; this.far.add(f.mesh); } sh.mesh.layers.set(LAYER_FAR); sh.mesh.castShadow = true; sh.mesh.receiveShadow = false; this.group.add(sh.mesh); this.face(0, 1);
  }

  private chunks(c: THREE.Vector3, r: number, cull: boolean, f: (chunk: number) => void): void {
    const h = WORLD / 2, x0 = Math.max(0, Math.floor((c.x - r + h) / CHUNK)), x1 = Math.min(CHUNKS - 1, Math.floor((c.x + r + h) / CHUNK)), z0 = Math.max(0, Math.floor((c.z - r + h) / CHUNK)), z1 = Math.min(CHUNKS - 1, Math.floor((c.z + r + h) / CHUNK));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (cull) { this.box.min.set(x * CHUNK - h - 4, c.y - 60, z * CHUNK - h - 4); this.box.max.set((x + 1) * CHUNK - h + 4, c.y + 60, (z + 1) * CHUNK - h + 4); if (!this.frustum.intersectsBox(this.box)) continue; }
      f(z * CHUNKS + x);
    }
  }

  /** The mirrors only draw trees as pictures, also close by. */
  picturesOnly(on: boolean): void { if (on) { this.keep.copy(fadeU.value); fadeU.value.set(2, 4); } else fadeU.value.copy(this.keep); }
  /** Everything a mirror shows of the forest. */
  readonly far = new THREE.Group(); private keep = new THREE.Vector2();
  /** Use the list sorted for this viewing direction. */
  face(x: number, z: number): void { const k = Math.round(Math.atan2(x, z) / (Math.PI / 4)) & 7; this.far.children.forEach((m, i) => { m.visible = i === k; }); }
  /** Pick what to draw. `shadowAt` refreshes the casters of the near shadow map. */
  update(cam: THREE.PerspectiveCamera, shadowAt: THREE.Vector3 | null, quality = 1): void {
    const m = cam.matrixWorld.elements, e = cam.position, L = this.last, zoom = Math.max(1, Math.min(1.8, 0.55 / Math.tan(cam.fov * Math.PI / 360))) * this.reach, fx = -m[8], fy = -m[9], fz = -m[10]; this.face(fx, fz); fadeU.value.set(FADE.from * zoom, FADE.to * zoom);
    if (this.stale || (e.x - L.x) ** 2 + (e.y - L.y) ** 2 + (e.z - L.z) ** 2 > STEP * STEP || L.dir.x * fx + L.dir.y * fy + L.dir.z * fz < TURN || Math.abs(zoom / L.zoom - 1) > 0.01) { L.x = e.x; L.y = e.y; L.z = e.z; L.dir.set(fx, fy, fz); L.zoom = zoom; this.stale = Herd.warm; this.pick(cam, zoom, quality); } if (shadowAt) this.casters(shadowAt);
  }
  /** Grass, ferns and shrubs by distance, so that near blades are drawn before those behind them. */ private bands: number[][] = [[], [], [], []];
  private pick(cam: THREE.PerspectiveCamera, zoom: number, quality: number): void {
    const e = cam.position, { trees, treeStart, plants, plantStart } = W.scatter, l0 = 16 * quality * zoom, end = FADE.to * zoom + 2 + STEP, w = this.wide, dir = this.last.dir; w.aspect = cam.aspect; w.fov = Math.atan(Math.tan(cam.fov * Math.PI / 360) * WIDER) * 360 / Math.PI; w.near = 0.1; w.far = 900; w.updateProjectionMatrix(); w.quaternion.copy(cam.quaternion); w.position.copy(e).addScaledVector(dir, -STEP); w.updateMatrixWorld(true); this.frustum.setFromProjectionMatrix(w.projectionMatrix.clone().multiply(w.matrixWorldInverse));
    // Seen from above: is a thing of radius r between the two sides of the picture? Not asked when the camera looks steeply up or down
    const flat = Math.hypot(dir.x, dir.z), fx = dir.x / (flat || 1), fz = dir.z / (flat || 1), level = flat > 0.8, half = Math.atan(Math.tan(w.fov * Math.PI / 360) * w.aspect / Math.max(0.8, flat)), sn = Math.sin(half), cs = Math.cos(half), ox = w.position.x, oz = w.position.z, seen = (x: number, z: number, r: number): boolean => { if (!level) return true; const dx = x - ox, dz = z - oz, a = dx * fx + dz * fz, s = Math.abs(dx * fz - dz * fx); return s * cs - a * sn < r; };
    const T = this.treeRows, P = this.plantRows, down = this.down; this.wood.begin(T); for (const h of this.leaves) h.begin(T); for (const h of this.plantHerds) h.begin(P); this.cards.begin(this.cardRows); let nt = 0, np = 0; const end2 = end * end;
    this.chunks(e, end, true, q => { for (let i = treeStart[q]; i < treeStart[q + 1]; i++) { const o = i * STRIDE; if (!this.kinds[trees[o + 5]] || trees[o + 7] && down.has(trees[o + 7])) continue; const dx = trees[o] - e.x, dy = trees[o + 1] + 4 - e.y, dz = trees[o + 2] - e.z, d = dx * dx + dy * dy + dz * dz; if (d > end2 || !seen(trees[o], trees[o + 2], 4)) continue; const f = this.found[nt] ??= { d: 0, i: 0 }; f.d = d; f.i = i; nt++; } });
    const near = this.found.slice(0, nt).sort((a, b) => a.d - b.d), l2 = l0 * l0; for (const { d, i } of near) { const k = this.kinds[trees[i * STRIDE + 5]]!, L = d < l2 ? 0 : 1; this.wood.push(k.wood + L, i); this.leaves[k.leaves].push(k.leaf + L, i); }
    const pr = 28 + STEP, cr = 136, pr2 = pr * pr, cr2 = cr * cr, lo2 = (20 - STEP) ** 2;
    this.chunks(e, cr, true, q => { for (let i = plantStart[q]; i < plantStart[q + 1]; i++) {
      const o = i * STRIDE, k = plants[o + 5], dx = plants[o] - e.x, dz = plants[o + 2] - e.z, d = dx * dx + dz * dz; if (d > cr2 || !seen(plants[o], plants[o + 2], 1.6)) continue; const v = this.plants[k];
      if (k < 12) { if (d < pr2) { this.bands[d < 40 ? 0 : d < 160 ? 1 : d < 400 ? 2 : 3].push(i); np++; } if (d > lo2 && (i % 5 < 2 || k > 3)) this.cards.push(0, i); } else if (d < 3600 || plants[o + 3] > 0.3) { v.herd.push(v.shape, i); np++; }
    } });
    for (const b of this.bands) { for (const i of b) { const v = this.plants[plants[i * STRIDE + 5]]; v.herd.push(v.shape, i); } b.length = 0; }
    this.wood.end(); for (const h of this.leaves) h.end(); for (const h of this.plantHerds) h.end(); this.cards.end(); const cost = this.wood.triangles + this.leaves.reduce((a, h) => a + h.triangles, 0);
    // Keep the near trees inside their triangle budget by drawing in the switch to pictures a little
    this.reach = cost > 2.35e6 ? Math.max(0.5, this.reach * 0.90) : cost < 2.0e6 ? Math.min(1, this.reach * 1.02) : this.reach; this.stats.trees = nt; this.stats.plants = np;
  }
  /** What throws a shadow into the sharp map around the car. */
  private casters(at: THREE.Vector3): void {
    const { trees, treeStart } = W.scatter, s = U.sunDir.value, c = at.clone().add(new THREE.Vector3(s.x, 0, s.z).multiplyScalar(18)); this.woodShade.begin(this.treeRows); for (const h of this.leafShade) h.begin(this.treeRows); this.shade.begin(this.treeRows);
    // Trees up to a shadow's length towards the sun can still reach the map
    this.chunks(c, 72, false, q => { for (let i = treeStart[q]; i < treeStart[q + 1]; i++) { const o = i * STRIDE; if (Math.hypot(trees[o] - c.x, trees[o + 2] - c.z) > 72 || trees[o + 7] && this.down.has(trees[o + 7])) continue; const k = this.kinds[trees[o + 5]];
      // Full shape only where its shadow falls close to the car, a picture facing the sun elsewhere
      if (!k || Math.hypot(trees[o] - at.x, trees[o + 2] - at.z) > 27) { this.shade.push(0, i); continue; } this.woodShade.push(k.wood + 1, i); this.leafShade[k.leaves].push(k.leaf + 1, i); } });
    this.woodShade.end(); for (const h of this.leafShade) h.end(); this.shade.end();
  }
}
