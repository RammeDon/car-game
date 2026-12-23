import * as THREE from 'three/webgpu';
import { CHUNK, CHUNKS, PLANT_KINDS, STRIDE, TREE_KINDS } from '../game/scatter.ts';
import { WORLD } from '../game/layout.ts';
import { BASE, loadGLB, tex } from './assets.ts';
import { noiseAt } from './ground.ts';
import { dither, heightAt, type N, RoughMaterial, skyAt, toView, U, W } from './shared.ts';
import { LAYER_FAR, LAYER_NEAR } from './sky.ts';
import { abs, attribute, cameraPosition, cos, cross, dFdx, dFdy, float, floor, Fn, fract, max, mix, normalize, normalGeometry, positionGeometry, sin, smoothstep, step, texture, uv, varying, vec2, vec3, vec4, vertexColor, uniform } from './tsl.ts';

/** Trees turn from meshes into pictures over this distance, where a picture has as many pixels as the screen shows. Long lenses push it out. */
const FADE = { from: 42, to: 44.5 }, fadeU = uniform(new THREE.Vector2(FADE.from, FADE.to));

/** Many copies of one mesh. Per copy: a = position + scale, b = cos, sin, tint, kind. */
export class Copies {
  /** Direction of the fall (x, z) and its angle, only for trees that have been knocked over. */
  tip: THREE.InstancedBufferAttribute | null = null;
  readonly mesh: THREE.Mesh; readonly a: THREE.InstancedBufferAttribute; readonly b: THREE.InstancedBufferAttribute; count = 0; private geo: THREE.InstancedBufferGeometry;
  constructor(base: THREE.BufferGeometry, material: THREE.Material, readonly cap: number, dynamic = true) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    if (dynamic) { this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); }
    g.setAttribute('ia', this.a); g.setAttribute('ib', this.b); g.instanceCount = 0; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
  }
  /** Give every copy a lean of its own. */
  leaning(): this { this.tip = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('ic', this.tip); return this; }
  /** Take a copy that never moves out of the picture, or put it back. */
  hide(i: number, scale: number): void { (this.a.array as Float32Array)[i * 4 + 3] = scale; this.a.addUpdateRange(i * 4 + 3, 1); this.a.needsUpdate = true; }
  begin(): void { this.count = 0; }
  push(d: Float32Array, o: number): void {
    if (this.count >= this.cap) return; const k = this.count++ * 4, a = this.a.array as Float32Array, b = this.b.array as Float32Array;
    a[k] = d[o]; a[k + 1] = d[o + 1]; a[k + 2] = d[o + 2]; a[k + 3] = d[o + 3]; b[k] = Math.cos(d[o + 4]); b[k + 1] = Math.sin(d[o + 4]); b[k + 2] = d[o + 6]; b[k + 3] = d[o + 5];
  }
  /** While set, every kind is drawn at least once so that all shaders are ready before the drive. */
  static warm = false;
  end(): void { this.geo.instanceCount = Copies.warm ? Math.max(1, this.count) : this.count; this.mesh.visible = this.count > 0 || Copies.warm; if (!this.count) return; for (const q of this.tip ? [this.a, this.b, this.tip] : [this.a, this.b]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.count * 4); q.needsUpdate = true; } }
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
const snowOn = (up: N, wp: N): N => mix(U.frost.x, U.frost.y, smoothstep(U.snowline.sub(80), U.snowline.add(30), wp.y)).mul(smoothstep(-0.10, 0.62, up.add(noiseAt(wp.xz.mul(0.23).add(wp.y.mul(0.31))).x.sub(0.5).mul(1.1)))).clamp(0, 1);
/** Light that shines through leaves and needles when looking towards the sun. */
function through(color: N, wp: N, amount: number): N {
  const v = normalize(wp.sub(cameraPosition)), f = v.dot(U.sunDir).max(0).pow(3); return color.mul(U.sunColor).mul(f.mul(amount * 0.42)).mul(skyAt(wp.xz).pow(1.4)).min(vec3(1.4));
}

/** Bare larch twigs keep their own brown and yellow. */
const BARE = (tint: N): N => mix(vec3(0.42, 0.42, 0.37), vec3(0.58, 0.54, 0.41), tint);
function treeMaterials(kind: 'fir' | 'spruce' | 'larch', t: Record<string, THREE.Texture>, fade: boolean): { wood: THREE.Material; leaf: THREE.Material } {
  const vc = vertexColor(), wood = new THREE.MeshStandardNodeMaterial(), leaf = new RoughMaterial({ side: THREE.DoubleSide }), dist = varying(ia().xyz.sub(cameraPosition).length());
  const cut = fade ? dither().greaterThan(smoothstep(fadeU.x, fadeU.y, dist)) : float(1).greaterThan(0.5);
  wood.positionNode = place(vc.y.mul(0.5), 0.20); const bark = texture(t.bark, uv()), wp = varying(place(vc.y.mul(0.5), 0));
  // Moss creeps up the shady side
  const wn = worldNormal(), moss = smoothstep(0.45, 0.75, noiseAt(wp.xz.mul(0.31).add(wp.y.mul(0.23))).x.add(wn.z.mul(-0.12))).mul(smoothstep(4.5, 0.2, wp.y.sub(varying(ia().y)))).mul(0.75);
  wood.colorNode = vec4(mix(mix(bark.xyz.mul(vec3(0.92, 0.86, 0.78)), vec3(0.075, 0.095, 0.022), moss), SNOW, snowOn(wn.y.sub(0.45), wp).mul(0.9)), 1); wood.normalNode = toView(wn); wood.roughnessNode = float(0.9); wood.aoNode = vc.x.mul(skyAt(wp.xz)).mul(U.ambient); if (fade) wood.maskNode = cut;
  leaf.positionNode = place(vc.y, 0.34); const c = texture(t[kind + '_twig'], uv()), tint = varying(ib().z), wl = varying(place(vc.y, 0)), age = vc.z;
  const full = c.xyz.mul(kind === 'larch' ? BARE(tint) : mix(vec3(0.36, 0.45, 0.44), vec3(0.54, 0.55, 0.42), tint)).mul(kind === 'fir' ? 1.05 : 0.95).mul(mix(float(0.75), float(1.12), age)).mul(vc.x.mul(0.62).add(0.38)), dapple = smoothstep(0.36, 0.62, noiseAt(vec2(wl.x.add(wl.z.mul(0.6)).mul(0.83), wl.y.add(wl.z.mul(0.35)).mul(0.71))).x).mul(0.62).add(0.46), col = (kind === 'larch' ? full : olive(full)).mul(dapple).toVar();
  const white = snowOn(worldNormal().y.abs().mul(0.9).sub(0.12), wl).toVar(); leaf.colorNode = vec4(mix(col, SNOW, white), 1);  leaf.normalNode = toView(normalize(worldNormal())); leaf.roughnessNode = float(0.72); leaf.aoNode = vc.x.mul(vc.x.mul(0.6).add(0.4)).mul(skyAt(wl.xz).pow(1.35).mul(0.80).add(0.08)).mul(U.ambient); leaf.emissiveNode = through(col, wl, 0.60).mul(vc.x).mul(white.oneMinus()); leaf.maskNode = cut.and(c.w.greaterThan(cutoff(uv(), vec2(2048, 2048))));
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
  const white = snowOn(wn.y.sub(0.02), wp).mul(n.z.mul(0.5).add(0.5)).toVar(); m.colorNode = vec4(mix(mix(olive(col), col, bare), SNOW, white).mul(smoothstep(0.02, 0.42, n.z).mul(0.62).add(0.38)), 1); m.maskNode = dither().lessThan(smoothstep(fadeU.x, fadeU.y, vd)).and(c.w.greaterThan(cutoff(u, vec2(2048, 512 * rows)))); m.normalNode = toView(normalize(wn)); m.roughnessNode = float(0.8); m.aoNode = n.z.mul(skyAt(wp.xz).pow(1.35).mul(0.80).add(0.08)).mul(U.ambient); m.emissiveNode = through(col, wp, 0.58).mul(n.z).mul(white.oneMinus()); return m;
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

export class Vegetation {
  readonly group = new THREE.Group();
  private reach = 1; private found: { d: number; o: number }[] = []; private near: { L0: [Copies, Copies]; L1: [Copies, Copies]; S: [Copies, Copies] }[] = []; private byKind: (typeof this.near)[number][] = []; private plants: Copies[] = []; private cards!: Copies; private shade!: Copies; private cardData = new Float32Array(STRIDE);
  private frustum = new THREE.Frustum(); private box = new THREE.Box3(); stats = { trees: 0, plants: 0 };

  /** Breakable trees: where each one sits in every list, which are down, and the fallen ones by kind. */
  private spots = new Map<number, { o: number; at: [Copies, number][] }>(); private down = new Set<number>(); readonly fallen: [Copies, Copies][] = [];
  /** Take a broken tree out of all pictures. Returns where its data starts in the tree list, or -1. */
  fell(id: number): number { const s = this.spots.get(id); if (!s || this.down.has(id)) return -1; this.down.add(id); for (const [c, i] of s.at) c.hide(i, 0); return s.o; }
  regrow(): void { for (const id of this.down) { const s = this.spots.get(id)!; for (const [c, i] of s.at) c.hide(i, W.scatter.trees[s.o + 3]); } this.down.clear(); }
  set warm(on: boolean) { Copies.warm = on; }
  async load(): Promise<void> {
    const names = ['trees/bark.jpg', 'trees/fir_twig.webp', 'trees/spruce_twig.webp', 'trees/larch_twig.webp', 'props/fern.jpg', 'props/shrub.jpg', 'props/rock1.jpg', 'props/rock2.jpg', 'props/stump1.jpg', 'props/stump2.jpg', 'props/log1.jpg', 'props/log2.jpg', 'props/branch.jpg'];
    const [fir, spruce, tall, larch, props, meta, imp, impN, cards, cardsN, ...maps] = await Promise.all([loadGLB('trees/fir.glb'), loadGLB('trees/spruce.glb'), loadGLB('trees/tall.glb'), loadGLB('trees/larch.glb'), loadGLB('props/props.glb'), fetch(BASE + 'trees/imp.json').then(r => r.json()), tex('trees/imp.webp', true, false), tex('trees/imp_n.webp', false, false), tex('props/cards.webp', true, false), tex('props/cards_n.webp', false, false), ...names.map(n => tex(n, true))]);
    const T: Record<string, THREE.Texture> = {}; names.forEach((n, i) => { T[n.replace(/.*\//, '').replace(/\..*/, '')] = maps[i] as THREE.Texture; });
    for (const kind of ['fir', 'spruce', 'tall', 'larch'] as const) {
      const src = { fir, spruce, tall, larch }[kind], look = kind === 'tall' ? 'spruce' : kind, mat = treeMaterials(look, T, true), smat = treeMaterials(look, T, false);
      for (const l of 'abc') {
        const g = (L: number, p: string) => src.get(`${kind}_${l}_L${L}_${p}`)!.geometry, mk = (L: number, cap: number, m: typeof mat): [Copies, Copies] => [new Copies(g(L, 'wood'), m.wood, cap), new Copies(g(L, 'leaf'), m.leaf, cap)];
        const e = { L0: mk(0, 160, mat), L1: mk(1, 700, mat), S: mk(1, 500, smat) }; this.near.push(e); this.byKind[TREE_KINDS.indexOf(`${kind}_${l}`)] = e; for (const c of [...e.L0, ...e.L1]) this.group.add(c.mesh); for (const c of e.S) { c.mesh.layers.set(LAYER_NEAR); c.mesh.castShadow = true; c.mesh.receiveShadow = false; this.group.add(c.mesh); }
      }
    }
    leaning = true; const fm0 = treeMaterials('spruce', T, false); leaning = false; for (const l of 'abc') { const g = (p: string) => spruce.get(`spruce_${l}_L1_${p}`)!.geometry, pair: [Copies, Copies] = [new Copies(g('wood'), fm0.wood, 90).leaning(), new Copies(g('leaf'), fm0.leaf, 90).leaning()]; this.fallen.push(pair); for (const c of pair) this.group.add(c.mesh); }
    this.farMats = [impostorMaterial(imp as THREE.Texture, impN as THREE.Texture, meta, false), impostorMaterial(imp as THREE.Texture, impN as THREE.Texture, meta, true)]; this.group.add(this.far);
    this.shade = new Copies(quad(1), this.farMats[1], 1600); this.shade.mesh.layers.set(LAYER_NEAR); this.shade.mesh.castShadow = true; this.shade.mesh.receiveShadow = false; this.group.add(this.shade.mesh);
    const gm = grassMaterial(), fm = leafyMaterial(T.fern, vec3(0.95, 1.0, 0.62), 0.10), sm = leafyMaterial(T.shrub, mix(vec3(1.55, 0.80, 0.34), vec3(0.95, 0.98, 0.55), smoothstep(0.25, 0.75, varying(ib().z))), 0.05), solid: Record<string, THREE.Material> = {};
    for (const k of PLANT_KINDS) {
      const base = k.split('_')[0], m = base === 'grass' ? gm : base === 'fern' ? fm : base === 'shrub' ? sm : (solid[base] ??= solidMaterial(T[base], base.startsWith('rock') ? 0.85 : base === 'branch' ? 0.2 : 0.55)), c = new Copies(props.get(k)!.geometry, m, base === 'grass' ? 2600 : base === 'fern' ? 260 : 160); this.plants.push(c); this.group.add(c.mesh);
      if (!['grass', 'fern', 'shrub'].includes(base)) { c.mesh.castShadow = true; c.mesh.layers.enable(LAYER_NEAR); }
    }
    this.cards = new Copies(quad(2), cardMaterial(cards as THREE.Texture, cardsN as THREE.Texture), 14000); this.cards.mesh.renderOrder = 3; this.group.add(this.cards.mesh);
  }
  private farMats: THREE.Material[] = []; private sunward: THREE.Mesh | null = null;
  /** Every tree of a stage as a picture, and once more facing the sun for the far shadow map. In place of the stage before. */
  plant(): void {
    this.spots.clear(); this.down.clear(); for (const m of [...this.far.children, ...(this.sunward ? [this.sunward] : [])] as THREE.Mesh[]) { m.removeFromParent(); m.geometry.dispose(); }
    const all = W.scatter.trees, n = all.length / STRIDE, [farMat, sunMat] = this.farMats, sh = new Copies(quad(1), sunMat, n, false); this.sunward = sh.mesh;
    const remember = (c: Copies, slot: number, o: number) => { const id = all[o + 7]; if (id) { let l = this.spots.get(id); if (!l) this.spots.set(id, l = { o, at: [] }); l.at.push([c, slot]); } }; for (let i = 0; i < n; i++) { sh.push(all, i * STRIDE); remember(sh, i, i * STRIDE); } sh.end();
    // Eight copies of the list, each sorted along one compass direction. Drawn front to back, hidden trees cost next to nothing; in storage order the screen was shaded up to 15 times over
    for (let k = 0; k < 8; k++) { const dx = Math.sin(k * Math.PI / 4), dz = Math.cos(k * Math.PI / 4), depth = new Float32Array(n), order = new Uint32Array(n); for (let i = 0; i < n; i++) { depth[i] = all[i * STRIDE] * dx + all[i * STRIDE + 2] * dz; order[i] = i; } order.sort((a, b) => depth[a] - depth[b]); const f = new Copies(quad(1), farMat, n, false); order.forEach((i, slot) => { f.push(all, i * STRIDE); remember(f, slot, i * STRIDE); }); f.end(); f.mesh.renderOrder = 4; this.far.add(f.mesh); } sh.mesh.layers.set(LAYER_FAR); sh.mesh.castShadow = true; sh.mesh.receiveShadow = false; this.group.add(sh.mesh); this.face(0, 1);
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
  /** Pick what to draw this frame. `shadowAt` refreshes the casters of the near shadow map. */
  update(cam: THREE.PerspectiveCamera, viewProj: THREE.Matrix4, shadowAt: THREE.Vector3 | null, quality = 1): void {
    this.frustum.setFromProjectionMatrix(viewProj); this.face(-cam.matrixWorld.elements[8], -cam.matrixWorld.elements[10]); const e = cam.position, { trees, treeStart, plants, plantStart } = W.scatter, zoom = Math.max(1, Math.min(1.8, 0.55 / Math.tan(cam.fov * Math.PI / 360))) * this.reach, l0 = 16 * quality * zoom, end = FADE.to * zoom + 2; fadeU.value.set(FADE.from * zoom, FADE.to * zoom);
    for (const t of this.near) for (const c of [...t.L0, ...t.L1]) c.begin(); for (const c of this.plants) c.begin(); this.cards.begin(); let nt = 0, np = 0;
    this.chunks(e, end, true, q => { for (let i = treeStart[q]; i < treeStart[q + 1]; i++) { const o = i * STRIDE, k = trees[o + 5]; if (!this.byKind[k] || trees[o + 7] && this.down.has(trees[o + 7])) continue; const d = Math.hypot(trees[o] - e.x, trees[o + 1] + 4 - e.y, trees[o + 2] - e.z); if (d > end) continue; this.found[nt] ??= { d: 0, o: 0 }; this.found[nt].d = d; this.found[nt++].o = o; } });
    const near = this.found.slice(0, nt).sort((a, b) => a.d - b.d); for (const { d, o } of near) { const q = this.byKind[trees[o + 5]], s = d < l0 ? q.L0 : q.L1; s[0].push(trees, o); s[1].push(trees, o); }
    const pr = 28, cr = 136, D = this.cardData;
    this.chunks(e, cr, true, q => { for (let i = plantStart[q]; i < plantStart[q + 1]; i++) {
      const o = i * STRIDE, k = plants[o + 5], d = Math.hypot(plants[o] - e.x, plants[o + 2] - e.z);
      if (k < 12) { if (d < pr) { this.plants[k].push(plants, o); np++; } if (d > 20 && d < cr && (i % 5 < 2 || k > 3)) { const v = CARD_OF[k][i & 1]; for (let j = 0; j < STRIDE; j++) D[j] = plants[o + j]; D[3] *= CARD_W[v] * (k === 3 ? 0.42 : k > 3 ? 0.95 : 0.9); D[5] = v; this.cards.push(D, 0); } }
      else if (d < (plants[o + 3] > 0.3 ? cr : 60)) { this.plants[k].push(plants, o); np++; }
    } });
    for (const t of this.near) for (const c of [...t.L0, ...t.L1]) c.end(); for (const c of this.plants) c.end(); this.cards.end(); let cost = 0; for (const t of this.near) for (const c of [...t.L0, ...t.L1]) cost += c.count * (c.mesh.geometry.index!.count / 3);
    // Keep the near trees inside their triangle budget by drawing in the switch to pictures a little
    this.reach = cost > 2.35e6 ? Math.max(0.5, this.reach * 0.94) : cost < 2.0e6 ? Math.min(1, this.reach * 1.01) : this.reach; this.stats.trees = nt; this.stats.plants = np;
    if (shadowAt) {
      for (const t of this.near) for (const c of t.S) c.begin(); this.shade.begin();
      // Trees up to a shadow's length towards the sun can still reach the map
      const s = U.sunDir.value, c = shadowAt.clone().add(new THREE.Vector3(s.x, 0, s.z).multiplyScalar(18)); this.chunks(c, 72, false, q => { for (let i = treeStart[q]; i < treeStart[q + 1]; i++) { const o = i * STRIDE, k = trees[o + 5]; const d = Math.hypot(trees[o] - c.x, trees[o + 2] - c.z); if (d > 72 || trees[o + 7] && this.down.has(trees[o + 7])) continue;
        // Full shape only where its shadow falls close to the car, a picture facing the sun elsewhere
        if (!this.byKind[k] || Math.hypot(trees[o] - shadowAt.x, trees[o + 2] - shadowAt.z) > 27) { this.shade.push(trees, o); continue; } this.byKind[k].S[0].push(trees, o); this.byKind[k].S[1].push(trees, o); } });
      for (const t of this.near) for (const q of t.S) q.end(); this.shade.end();
    }
  }
}
export { abs, cos, cross, max, uniform };
