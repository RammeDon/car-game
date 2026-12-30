import * as THREE from 'three/webgpu';
import { CHUNK, CHUNKS, PLANT_KINDS, STRIDE, TREE_KINDS } from '../game/scatter.ts';
import { WORLD } from '../game/layout.ts';
import { BASE, loadGLB, loadLevels, retex, stack, tex } from './assets.ts';
import { noiseAt, where } from './ground.ts';
import { angleDither, bundle, common, dither, heightAt, mapUV, type N, RoughMaterial, skyAt, toView, U, W } from './shared.ts';
import { Cells } from './cells.ts';
import { commandsAllowed, drop, Flock, Herd } from './herd.ts';
import { LAYER_FAR, LAYER_NEAR, LEAFY } from './sky.ts';
import { attribute, cameraPosition, cos, cross, dFdx, dFdy, float, floor, Fn, fract, If, int, max, mix, normalize, normalGeometry, positionGeometry, positionWorld, sin, smoothstep, step, texture, uniformArray, uv, varying, vec2, vec3, vec4, vertexColor } from './tsl.ts';

/** Trees turn from meshes into pictures over this distance, where a picture has as many pixels as the screen shows. Long lenses push it out. */
const FADE = { from: 34, to: 45 }, fadeU = common(new THREE.Vector2(FADE.from, FADE.to));
// A constant rate keeps the middle of the change from going by 50% faster.
// Both representations must test the same pixel with complementary inequalities.
const treeFade = (distance: N): N => distance.sub(fadeU.x).div(fadeU.y.sub(fadeU.x)).saturate();
const GRASS = { from: 22, to: 27 };
/** A tree passes from one shape into the next, whose twigs are fewer, over so many metres. Both stand there for that while, told apart by eighths added to their kind: 1 the full one, 2 the next, 3 the simplest. Where that begins, for the second and for the third. */
const PASS = 2, passU = common(new THREE.Vector2(16, 28)), STEPS = [1 / 8, 2 / 8, 3 / 8, 0]; /** Metres above its foot from which the distance of a tree is taken for that. */ const HIGH = 4;

/** Eight numbers per copy, as the materials read them: position + scale, cos, sin, tint, kind. */
const ROW = 8;
function rows(list: Float32Array): Float32Array<ArrayBuffer> { const n = list.length / STRIDE, r = new Float32Array(n * ROW); for (let i = 0; i < n; i++) { const o = i * STRIDE, q = i * ROW; r[q] = list[o]; r[q + 1] = list[o + 1]; r[q + 2] = list[o + 2]; r[q + 3] = list[o + 3]; r[q + 4] = Math.cos(list[o + 4]); r[q + 5] = Math.sin(list[o + 4]); r[q + 6] = list[o + 6]; r[q + 7] = list[o + 5]; } return r; }
/** For trees the seventh number says three things more than their tint, in steps before the point: from which side the open sky shines in (64 directions, 16 strengths), and how open it is above (32 steps). */
function toLight(R: Float32Array, sky: Uint8Array): void {
  const n = Math.sqrt(sky.length), at = (x: number, z: number): number => sky[Math.max(0, Math.min(n - 1, Math.floor((z + WORLD / 2) / 2))) * n + Math.max(0, Math.min(n - 1, Math.floor((x + WORLD / 2) / 2)))] / 255;
  for (let q = 0; q < R.length; q += ROW) { const x = R[q], z = R[q + 2], gx = at(x + 9, z) - at(x - 9, z) + at(x + 4, z) - at(x - 4, z), gz = at(x, z + 9) - at(x, z - 9) + at(x, z + 4) - at(x, z - 4), a = Math.round((Math.atan2(gz, gx) / (2 * Math.PI) + 1) * 64) % 64, s = Math.min(15, Math.round(Math.hypot(gx, gz) * 15)), o = Math.round((at(x, z) * 2 + at(x + 3, z) + at(x - 3, z) + at(x, z + 3) + at(x, z - 3)) / 6 * 31); R[q + 6] = Math.min(0.996, R[q + 6]) + a + 64 * s + 1024 * o; }
}
/** The same, taken apart: how open the sky is above a tree, and a flat arrow to where it is most open. */
const lightOf = (): { open: N; side: N } => { const n = floor(ib().z).add(0.5), a = n.mod(64).floor().mul(Math.PI / 32), s = n.div(64).floor().mod(16).div(15); return { open: n.div(1024).floor().div(31), side: varying(vec3(a.cos(), 0, a.sin()).mul(s)) }; };
/** A tree gets more light on the side of the road than on that of the forest. */
const facing = (n: N, side: N): N => n.dot(side).mul(0.75).add(1).clamp(0.3, 1.6);
/** A long list of copies that never changes, apart from single trees that are taken out of it. */
class Fixed {
  readonly mesh: THREE.Mesh; private a: THREE.InstancedInterleavedBuffer;
  constructor(base: THREE.BufferGeometry, material: THREE.Material, data: Float32Array) { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]); this.a = new THREE.InstancedInterleavedBuffer(data, ROW, 1); g.setAttribute('ia', new THREE.InterleavedBufferAttribute(this.a, 4, 0)); g.setAttribute('ib', new THREE.InterleavedBufferAttribute(this.a, 4, 4)); g.instanceCount = data.length / ROW; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; }
  /** Take a copy out of the picture, or put it back. */
  hide(i: number, scale: number): void { (this.a.array as Float32Array)[i * ROW + 3] = scale; this.a.addUpdateRange(i * ROW + 3, 1); this.a.needsUpdate = true; }
}

const ia = (): N => attribute('ia', 'vec4'), ib = (): N => attribute('ib', 'vec4');
const rotY = (p: N, b: N): N => vec3(p.x.mul(b.x).add(p.z.mul(b.y)), p.y, p.z.mul(b.x).sub(p.x.mul(b.y)));

/** Air the car drags along: what grows beside the road is pressed outwards and forwards as it rushes past, flutters behind it and comes to rest. `root`: where the plant stands. In metres for the most pliable tip. */
const stirred = (root: N): N => { const q = U.carInv.mul(vec4(root, 1)).xyz.toVar(), side = q.x.abs().sub(1).max(0).div(2.2), k = side.mul(side).negate().exp().mul(smoothstep(2.5, -1, q.z)).mul(smoothstep(-16, -2, q.z)).mul(U.wake).toVar(), t = U.time.mul(21).add(root.x.mul(3)).add(root.z.mul(5)); return U.carNow.mul(vec4(q.x.sign().mul(t.sin().mul(0.45).add(0.75)), 0, t.mul(0.83).cos().mul(0.4).add(0.35), 0)).xyz.mul(k.mul(0.36)); };
/** World position of a copy, bent by the wind. `flex` 0-1 comes from the vertex colours. `low`: small enough to be stirred by the car. */
function place(flex: N, amount: number, low = false): N {
  const lean = leaning; return Fn(() => {
    const a = ia(), b = ib(), p = rotY(positionGeometry, b).mul(a.w).toVar(), ph = b.z.fract().mul(6.28).add(a.x.mul(0.07)).add(a.z.mul(0.05)), t = U.time;
    const gust = sin(t.mul(0.9).add(a.x.mul(0.045)).add(a.z.mul(0.03))).mul(0.5).add(0.75), sway = sin(t.mul(1.7).add(ph)).mul(0.6).add(sin(t.mul(4.3).add(ph.mul(2.3)).add(p.y.mul(1.3))).mul(0.35)).mul(gust);
    const k = flex.mul(flex).mul(amount); const at = p.add(vec3(U.wind.x, 0, U.wind.y).mul(sway.mul(k))).add(a.xyz); return lean ? tip(p).add(a.xyz) : low ? at.add(stirred(a.xyz).mul(flex.mul(flex))) : at;
  })();
}
/** Tip around the break, a hand above the ground, towards the direction of the fall. Set while the materials for fallen trees are made. */
let leaning = false;
const tip = (p: N, at = 0.16): N => { const c = attribute('ic', 'vec4'), k = vec3(c.y, 0, c.x.negate()), q = p.sub(vec3(0, at, 0)), cs = cos(c.z), sn = sin(c.z), r = q.mul(cs).add(cross(k, q).mul(sn)).add(k.mul(k.dot(q)).mul(cs.oneMinus())).add(vec3(0, at, 0)); return at > 0 ? p.y.lessThan(at).select(p, r) : r; };
const facingRaw = (): N => leaning ? tip(rotY(normalGeometry, ib()), 0) : rotY(normalGeometry, ib()), worldNormal = (): N => varying(facingRaw());

/** By how much a picture is larger than it is shown: 0 one to one, 1 twice, 2 four times. */
const coarse = (u: N, size: N): N => { const t = u.mul(size), dx = dFdx(t), dy = dFdy(t); return max(dx.dot(dx), dy.dot(dy)).max(1e-4).log2().mul(0.5); };
/**
 * Alpha cut-off for needles. Far away a texture averages needles and gaps to one value, and a fixed cut-off turns whole twigs
 * into solid patches. There the cut-off varies from cell to cell, about one pixel each and fixed to the twig, so the share of gaps survives.
 */
const hash = (p: N) => fract(p.dot(vec2(12.9898, 78.233)).sin().mul(43758.5453));
/** A whole tree card can cross a mip boundary at once. Interpolate adjacent
 * hash grids, then restore their uniform distribution so the crown doesn't
 * thicken and thin halfway between each pair. */
const cardHash = (texel: N, level: N): N => {
  const cell = floor(texel.div(level.floor().exp2())).toVar();
  const f = level.fract().toVar(), x = mix(hash(cell), hash(floor(cell.mul(0.5))), f).toVar();
  const a = f.min(f.oneMinus()).toVar(), tail = x.min(x.oneMinus()).toVar(), q = tail.min(a).toVar();
  const y = tail.sub(q).add(q.mul(q).div(a.mul(2).max(1e-6))).div(a.oneMinus()).toVar();
  return x.lessThan(0.5).select(y, y.oneMinus());
};
const cutoff = (u: N, size: N, lod: N = coarse(u, size).toVar(), loose = false): N => {
  // Individual 3D twigs cross levels independently. Keep their original
  // grain and wider threshold range, with only one hash per fragment.
  const level = lod.max(0).toVar(), texel = u.mul(size);
  const h = loose ? hash(floor(texel.div(level.ceil().exp2()))) : cardHash(texel, level);
  return mix(float(0.42), loose ? h.mul(0.64).add(0.10) : h.mul(0.40).add(0.24), smoothstep(1.8, 3.6, lod));
};
/** Conifers are greyer and more olive than the scans. */
const olive = (c: N): N => mix(c, vec3(c.dot(vec3(0.3, 0.6, 0.1))).mul(vec3(1.0, 1.04, 0.80)), 0.30);
/** Winter: how much snow lies on something that faces `up` (1 = straight up) at a place. Always 0 in the forests. */
const SNOW = vec3(0.76, 0.82, 0.90);
/** Snow lies on the outside of a branch, under the open sky: in the shade it is blue, not black. */
const snowlit = (ao: N, white: N): N => mix(ao, ao.mul(0.45).add(0.50), white);
const snowOn = (up: N, wp: N): N => Fn(() => { const s = float(0).toVar(); If(U.frost.x.add(U.frost.y).greaterThan(0), () => { s.assign(mix(U.frost.x, U.frost.y, smoothstep(U.snowline.sub(80), U.snowline.add(30), wp.y)).mul(smoothstep(-0.10, 0.62, up.add(noiseAt(wp.xz.mul(0.23).add(wp.y.mul(0.31))).x.sub(0.5).mul(1.1)))).clamp(0, 1)); }); return s; })();
/** Light that shines through leaves and needles when looking towards the sun. */
const backlit = (wp: N, amount: number, open: N): N => normalize(wp.sub(cameraPosition)).dot(U.sunDir).max(0).pow(3).mul(amount * 0.42).mul(open.pow(1.4));
/** `gleam`: how much of it, from `backlit` at the corners. It changes too little across a twig to ask at every pixel. */
const through = (color: N, gleam: N): N => color.mul(U.sunColor).mul(gleam).min(vec3(1.4));

/** Bare larch twigs keep their own brown and yellow. */
/** How much light of the sky reaches the branches at a place: deep in the forest still about a quarter, or near trees in the shade turn into black shapes. */
const under = (open: N): N => open.pow(1.15).mul(0.82).add(0.18);
/** Trees standing together: the tops reach the open sky, down among the trunks it gets dark, the more so the denser they stand. `h`: 0 at the ground, 1 at the top. `sky`: how much of it is seen up there, `foot`: the light that leaves, also between the trunks. Asked at the corners. */
const amid = (open: N, h: N): { up: N; sky: N; foot: N } => { const up = h.mul(h), sky = mix(open, float(0.95), up); return { up, sky, foot: under(sky).mul(mix(mix(float(0.5), float(1), smoothstep(0, 0.35, h)), float(1), open)) }; };
/** Height of every kind of tree in metres, the size of its picture, and the outline of its eight sides: of the grove that stands now. */
const HEIGHTS = uniformArray(new Array<number>(TREE_KINDS.length).fill(15), 'float'), SIZES = uniformArray(Array.from({ length: TREE_KINDS.length }, () => new THREE.Vector4(10, 20, 18, 4)), 'vec4'), HULLS = uniformArray(Array.from({ length: TREE_KINDS.length * 48 }, () => new THREE.Vector4()), 'vec4');
const outline = (m: ImpMeta): number[][] => m.hull ?? /* an old file from the browser's cache: the whole picture */ Array.from({ length: 8 }, () => [1 / 3, 2 / 3, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
/** The outline around two neighbouring pictures, as both are on one card while the tree passes from one to the other. */
export function around(a: number[], b: number[]): number[] {
  const wide = (h: number[], side: number, y: number): number => { const Y = [0, h[0], h[1], 1], i = y < h[0] ? 0 : y < h[1] ? 1 : 2, t = (y - Y[i]) / Math.max(1e-6, Y[i + 1] - Y[i]); return h[2 + side * 4 + i] * (1 - t) + h[3 + side * 4 + i] * t; }, all = [...new Set([0, a[0], a[1], b[0], b[1], 1])]; let best: number[] | null = null, least = Infinity;
  for (const y1 of all) for (const y2 of all) { if (y1 <= 0.01 || y2 - y1 < 0.02 || y2 >= 0.99) continue; const Y = [0, y1, y2, 1], out = [y1, y2]; let area = 0; for (const side of [0, 1]) { const w = Y.map(y => Math.max(wide(a, side, y), wide(b, side, y))); for (const y of all) for (const h of [a, b]) for (let i = 0; i < 3; i++) if (y > Y[i] && y < Y[i + 1]) { const t = (y - Y[i]) / (Y[i + 1] - Y[i]), more = wide(h, side, y) - w[i] * (1 - t) - w[i + 1] * t; if (more > 0) { w[i] = Math.min(0.5, w[i] + more); w[i + 1] = Math.min(0.5, w[i + 1] + more); if (w[i] * (1 - t) + w[i + 1] * t < wide(h, side, y) - 1e-6) w[i] = w[i + 1] = 0.5; } } for (let i = 0; i < 3; i++) area += (w[i] + w[i + 1]) / 2 * (Y[i + 1] - Y[i]); out.push(...w); } if (area < least) { least = area; best = out; } } return best ?? [1 / 3, 2 / 3, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
}
/** Of all pictures of all kinds, then of every one together with the next. */
const hulls = (meta: Record<string, ImpMeta>): THREE.Vector4[] => [...TREE_KINDS.flatMap(k => outline(meta[k])), ...TREE_KINDS.flatMap(k => outline(meta[k]).map((h, i, l) => around(h, l[(i + 1) % 8])))].flatMap(h => [new THREE.Vector4(h[0], h[1], h[2], h[6]), new THREE.Vector4(h[3], h[7], h[4], h[8]), new THREE.Vector4(h[5], h[9], 0, 0)]);
/** Models of all trees of a grove, their simpler shapes, and what is known about their pictures. */
interface Trees { fir: Map<string, THREE.Mesh>; spruce: Map<string, THREE.Mesh>; tall: Map<string, THREE.Mesh>; larch: Map<string, THREE.Mesh>; less: (name: string, level: string) => Uint32Array; meta: Record<string, ImpMeta> }
/** What a land brings along itself. Everything else is as in the first forest. */
const GROVES: Record<string, { twigs: string[]; glb: ('spruce' | 'tall' | 'larch')[] }> = { touge: { twigs: ['spruce', 'larch'], glb: ['spruce', 'tall', 'larch'] }, hellas: { twigs: ['spruce', 'larch'], glb: ['spruce', 'tall', 'larch'] }, midvinter: { twigs: ['larch'], glb: ['larch'] } };
/** Where the pictures and models of a land's trees lie, the forest's for what it has none of. */
export const groveFiles = (name: string) => { const G = GROVES[name], twig = (k: string): string => G?.twigs.includes(k) ? `trees/${name}_${k}_twig.webp` : `trees/${k}_twig.webp`, end = name && `_${name}`; return { imp: `trees/imp${end}.webp`, impN: `trees/imp${end}_n.webp`, twig, all: ['fir', 'spruce', 'tall', 'larch'].map(k => (G?.glb as string[] | undefined)?.includes(k) ? `trees/${name}_${k}.glb` : `trees/${k}.glb`) }; };
/** The same open sky, asked at the corners of something small instead of at each of its pixels. */
const skyOver = (xz: N, level: number): N => varying(texture(W.skyTex, mapUV(xz)).level(level).r);
/** Through a long lens a single blade right in front of it would fill the picture: what stands within the first metres is left out there, the more so the longer the lens. Nothing with the usual one. */
const before = (d: N): N => { const near = float(1).div(U.lens).sub(1).mul(1.8).toVar(); return smoothstep(near.add(0.02), near.mul(0.6), d).mul(step(0.05, near)); };
const openAt = (level: number): N => texture(W.skyTex, mapUV(ia().xz)).level(level).r;
const BARE = (tint: N): N => mix(vec3(0.42, 0.42, 0.37), vec3(0.58, 0.54, 0.41), tint);
/** Broad leaves and pines of the later lands: one middle green on the pass, olive to yellow under the Greek sun. Birches in winter are not green at all. */
const GREEN = (tint: N): N => mix(mix(vec3(0.35, 0.43, 0.31), vec3(0.49, 0.52, 0.34), tint), mix(vec3(0.46, 0.46, 0.33), vec3(0.60, 0.55, 0.38), tint), U.parched), broad = (): N => U.lush.mul(U.birch.oneMinus());
/**
 * A tree further away throws its shadow as a card that stands in the middle of its crown, and that card would cut the crown itself in two: one half in the sun, one in the dark. So it asks for its shadow in front of the
 * crown, on the side of the light, where only other trees count, and how much its own leaves hide is worked out from the way they face (`own`). Only for the sun: the lamps of the car shine from where one looks.
 * First what a corner says: how far in front that is, and whether it is done at all (0-1), then the place for a pixel. Without `always` it begins where the sharp map no longer holds every leaf of the tree.
 */
const infront = (always: boolean): [N, N] => { const a = ia(), s = U.sunDir.xz, l = s.dot(s).max(0.04), R = SIZES.element(int(ib().w.add(0.5))).w.mul(a.w); return [R.div(l.sqrt()).add(a.xz.dot(s).div(l)), U.beam.greaterThan(0).select(float(0), always ? float(1) : smoothstep(U.sharp.x.sub(8), U.sharp.x, a.xz.sub(U.focus.xz).length()))]; };
const outside = (at: N, far: N, k: N): N => Fn(() => { const p = vec3(at), s = U.sunDir, l = s.xz.dot(s.xz).max(0.04); return p.add(s.mul(far.sub(p.xz.dot(s.xz).div(l))).mul(k)); })();
function treeMaterials(kind: 'fir' | 'spruce' | 'larch', t: Record<string, THREE.Texture>, fade: boolean): { wood: THREE.Material; leaf: THREE.Material } {
  const vc = vertexColor(), wood = Object.assign(new RoughMaterial(), { leafy: true }), leaf = Object.assign(new RoughMaterial({ side: THREE.DoubleSide }), { leafy: true }), far = ia().xyz.sub(U.judge).length(), high = ia().xyz.add(vec3(0, HIGH, 0)).sub(U.judge).length(), shape = ib().w.fract().mul(8), second = smoothstep(passU.x, passU.x.add(PASS), high), third = smoothstep(passU.y, passU.y.add(PASS), high),
    /* 0 to 1: so much of it has gone, below 0: so much has come, less one */ share = shape.lessThan(0.5).select(float(0), shape.lessThan(1.5).select(second, shape.greaterThan(2.5).select(third.negate().sub(1), third.greaterThan(0).select(third, second.negate().sub(1))))), [dist, front, apart, part] = bundle(far, ...infront(false), share), /* out of the picture before anybody asks for its pixels */ standing = (at: N): N => fade ? far.greaterThanEqual(fadeU.y).or(share.greaterThanEqual(1)).or(share.greaterThan(-1.001).and(share.lessThan(-0.999))).select(ia().xyz.sub(vec3(0, 50, 0)), at) : at;
  const cut = fade ? dither().greaterThanEqual(treeFade(dist)).and(part.lessThan(-0.5).select(dither().lessThan(part.negate().sub(1)), dither().greaterThanEqual(part))) : float(1).greaterThan(0.5);
  wood.positionNode = standing(place(vc.y.mul(0.5), 0.20)); const bark = texture(t.bark, uv()), wp = varying(place(vc.y.mul(0.5), 0));
  // Moss creeps up the shady side
  const tall = HEIGHTS.element(int(ib().w.add(0.5))).mul(ia().w), wn = worldNormal(), moss = smoothstep(0.45, 0.75, noiseAt(wp.xz.mul(0.31).add(wp.y.mul(0.23))).x.add(wn.z.mul(-0.12))).mul(smoothstep(4.5, 0.2, wp.y.sub(varying(ia().y)))).mul(0.75);
  for (const m of [wood, leaf]) (m as unknown as { receivedShadowPositionNode: N }).receivedShadowPositionNode = outside(positionWorld, front, apart); wood.own = () => mix(float(1), float(0.55), apart); /* needles let most of it through, a crown of broad leaves is only bright where it faces the sun */ leaf.own = h => mix(float(1), kind === 'fir' ? float(0.87) : mix(float(0.87), h.mul(0.80).add(vc.x.mul(0.64)).sub(0.42).clamp(0, 1), broad()), apart);
  /* the last three kinds are birches in the Swedish winter: white, with dark scars across */ const birch = varying(U.birch.mul(step(11.5, ib().w))), scars = smoothstep(0.64, 0.70, where(birch.greaterThan(0), () => [noiseAt(vec2(wp.y.mul(2.7), uv().x.mul(1.3).add(wp.y.mul(0.05))))])[0].x).toVar(); wood.colorNode = vec4(mix(mix(mix(bark.xyz.mul(vec3(0.92, 0.86, 0.78)), mix(vec3(0.60, 0.585, 0.56), vec3(0.045, 0.040, 0.038), scars), birch), vec3(0.075, 0.095, 0.022), moss.mul(birch.oneMinus())), SNOW, snowOn(wn.y.sub(0.45), wp).mul(birch.mul(0.6).oneMinus()).mul(0.9)), 1); // Ridges of the bark, up close
  { const q = uv(), dx = dFdx(q), dy = dFdy(q), n = normalize(wn).toVar(); wood.normalNode = toView(Fn(() => { const o = n.toVar(); If(dist.lessThan(20), () => { const d = texture(t.bark_n, q).grad(dx, dy).xy.sub(0.5).mul(2).mul(smoothstep(20, 14, dist)).toVar(), side = normalize(cross(vec3(0.02, 1, 0.01), n)).toVar(); o.addAssign(side.mul(d.x).add(cross(n, side).mul(d.y)).mul(1.15)); }); return o; })()); } wood.roughnessNode = float(0.9); const sun = lightOf(); { const s = amid(sun.open, place(vc.y.mul(0.5), 0).y.sub(ia().y).div(tall).clamp(0, 1)); wood.aoNode = vc.x.mul(varying(s.foot)).mul(facing(wn, sun.side)).mul(U.ambient); } if (fade) wood.maskNode = cut;
  leaf.positionNode = standing(place(vc.y, 0.34)); const c = texture(t[kind + '_twig'], uv()), wl = varying(place(vc.y, 0)), age = vc.z, l0 = amid(sun.open, place(vc.y, 0).y.sub(ia().y).div(tall).clamp(0, 1)), [tint, gleam, up, foot] = bundle(ib().z.fract(), backlit(place(vc.y, 0), 0.60, l0.sky), l0.up, l0.foot);
  const old = kind === 'larch' ? BARE(tint) : mix(vec3(0.36, 0.45, 0.44), vec3(0.54, 0.55, 0.42), tint), full = c.xyz.mul(kind === 'fir' ? old : varying(mix(old, GREEN(tint), broad()))).mul(kind === 'fir' ? 1.05 : 0.95).mul(mix(float(0.75), float(1.12), age)).mul(vc.x.mul(0.62).add(0.38)).mul(kind === 'fir' ? 1 : kind === 'larch' ? U.leaves.y : U.leaves.x), dapple = smoothstep(0.36, 0.62, noiseAt(vec2(wl.x.add(wl.z.mul(0.6)).mul(0.83), wl.y.add(wl.z.mul(0.35)).mul(0.71))).x).mul(0.62).add(0.46), col = (kind === 'larch' ? full : olive(full)).mul(dapple).toVar();
  const white = snowOn(worldNormal().y.abs().mul(0.9).sub(0.12).add(U.birch.mul(0.20)), wl).mul(mix(float(1), smoothstep(0.22, 0.70, vc.x), U.lush)).toVar(); leaf.colorNode = vec4(mix(col, SNOW, white), 1);  leaf.normalNode = toView(worldNormal()); leaf.corner = normalize(facingRaw()); leaf.roughnessNode = float(0.72); leaf.aoNode = snowlit(mix(vc.x.mul(vc.x.mul(0.4).add(0.6)).mul(0.82).add(0.18), vc.x.mul(0.45).add(0.55), up).mul(foot).mul(facing(worldNormal(), sun.side)), white).mul(U.ambient); leaf.emissiveNode = through(col, gleam).mul(vc.x).mul(white.oneMinus()); /* broad leaves seen from their edge would be blades of paper */ const across = kind === 'fir' ? float(1) : mix(float(1), smoothstep(0.08, 0.34, normalize(cross(dFdx(positionWorld), dFdy(positionWorld))).dot(normalize(cameraPosition.sub(positionWorld))).abs()), U.lush); leaf.maskNode = cut.and(c.w.mul(across).greaterThan(cutoff(uv(), vec2(2048, 2048), undefined, true)));
  return { wood, leaf };
}




interface ImpMeta { row: number; h: number; w: number; H: number; /** Outline for each of eight sides, see tools/assets/hulls.py. */ hull: number[][] }
/** The card of a distant tree: an outline of three trapezoids, whose corners are moved to where the tree ends, and a plain rectangle for those far away. x: side, y: which edge from below, z: 1 for the rectangle. */
function treeCard(): THREE.BufferGeometry {
  const p: number[] = [], idx: number[] = []; for (let l = 0; l < 4; l++) p.push(-1, l, 0, 1, l, 0); for (let l = 0; l < 3; l++) idx.push(l * 2, l * 2 + 1, l * 2 + 3, l * 2, l * 2 + 3, l * 2 + 2); p.push(-1, 0, 1, 1, 0, 1, 1, 3, 1, -1, 3, 1); idx.push(8, 9, 10, 8, 10, 11);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 2 ? 1 : 0), 3)); g.setIndex(idx); return g;
}
/** Only the outline, for shadows. */
function cutCard(): THREE.BufferGeometry { const g = treeCard(); g.setIndex([...g.index!.array].slice(0, CUT)); return g; }
/** Its triangles: outline, rectangle. Metres from which the rectangle does. */
const CUT = 18, PLAIN = 6, PLAIN_FROM = 330;
/** Around the middle between two of the eight pictures of a tree, the share of the way on either side in which one takes over from the other. */
const TURNING = 0.25;
// The alpha hash uses the source atlas grid. Explicit texture samples, however,
// need the mip of the resident image. Colour and normals can resize on different frames.
const atlasLevel = (map: THREE.Texture, lod: N): N =>
  lod.add(float(texture(map).size().x).div(2048).log2());
/** All distant trees as one draw call: camera-facing pictures taken from 8 sides, lit with their own normals. */
function impostorMaterial(alb: THREE.Texture, nor: THREE.Texture, forShadow: boolean, sun: ((p: N) => N) | null = null): THREE.MeshStandardNodeMaterial {
  const hull = HULLS;
  const m = Object.assign(new RoughMaterial({ side: THREE.DoubleSide }), { leafy: true }), rows = TREE_KINDS.length, S = SIZES;
  const a = ia(), b = ib(), kind = b.w;
  const size = S.element(int(kind.add(0.5)));
  const toCam = forShadow ? /* towards the light: the sun, by night the car's lamps */ U.beam.greaterThan(0).select(U.carNow.mul(vec4(0, 0.7, 2, 1)).xyz.sub(a.xyz), U.sunDir) : normalize(cameraPosition.sub(a.xyz).mul(vec3(1, 0, 1))), flat = normalize(toCam.mul(vec3(1, 0, 1)));
  // Azimuth in the tree's own frame picks the picture: the one it has turned past, and how far it is on its way to the next
  const seen = forShadow ? flat : normalize(U.judge.sub(a.xyz).mul(vec3(1, 0, 1))), lx = seen.x.mul(b.x).sub(seen.z.mul(b.y)), lz = seen.z.mul(b.x).add(seen.x.mul(b.y)), turn = fract(lx.atan(lz).div(6.28318)).mul(8), first = turn.floor().mod(8), next = first.add(1).mod(8), past = turn.fract(), view = past.lessThan(0.5).select(first, next), both = forShadow ? float(0).greaterThan(1) : past.sub(0.5).abs().lessThan(TURNING);
  const right = vec3(flat.z, 0, flat.x.negate()), d = U.judge.sub(a.xyz).length();
  // Pine trees have no near mesh. A long lens must not make their only shape fade away.
  const cardOnly = kind.sub(TREE_KINDS.indexOf('pine_b')).abs().lessThan(1.5);
  // Where this corner lies on the picture: at one of four edges, as far to its side as the tree reaches there, while one picture passes into the next in both of them
  const g: N = Fn(() => { const q = positionGeometry, i = int(kind.add(0.5)).mul(8).add(int(both.select(first, view).add(0.5))).mod(int(TREE_KINDS.length * 8)).add(both.select(int(TREE_KINDS.length * 8), int(0))).mul(3).toVar(), A = hull.element(i).toVar(), B = hull.element(i.add(1)).toVar(), C = hull.element(i.add(2)), l = q.y, half = l.lessThan(0.5).select(A.zw, l.lessThan(1.5).select(B.xy, l.lessThan(2.5).select(B.zw, C.xy))), high = l.lessThan(0.5).select(float(0), l.lessThan(1.5).select(A.x, l.lessThan(2.5).select(A.y, float(1)))), wide = q.x.lessThan(0).select(half.x.negate(), half.y); return q.z.greaterThan(0.5).select(vec2(q.x.mul(0.5), l.div(3)), vec2(wide, high)); })().toVar();
  const pos = Fn(() => { const h = g.y.mul(size.y).sub(size.z.mul(0.02)), p = a.xyz.add(right.mul(g.x.mul(size.x)).add(vec3(0, 1, 0).mul(h)).mul(a.w)).toVar(); const keep = forShadow ? float(1) : cardOnly.select(float(1), step(fadeU.x, d)); return mix(a.xyz.sub(vec3(0, 50, 0)), p, keep); })();
  m.positionNode = pos; const cell = (view: N): N => view.add(g.x.add(0.5).mul(0.996).add(0.002)).div(8), row = kind.add(g.y.oneMinus().mul(0.996).add(0.002)).div(rows);
  if (forShadow) { m.colorNode = vec4(0, 0, 0, texture(alb, varying(vec2(cell(view), row))).bias(-0.35).w); m.alphaTest = 0.4; return m; }
  // Halfway to the next picture one takes over from the other, pixel by pixel. Switched at once, a whole crown would jump, and every tree one drives past does that several times
  // The angle mask stays fixed even while TAA sweeps the distance mask.
  const sides = varying(vec4(cell(first), row, cell(next), past.sub(0.5 - TURNING).div(2 * TURNING).saturate())), size2 = vec2(2048, 512 * rows), lod = coarse(sides.xy, size2).toVar() /* by hand, as neighbouring pixels may show different pictures */, u = vec2(angleDither().lessThan(sides.w).select(sides.z, sides.x), sides.y).toVar(), c = texture(alb, u).level(atlasLevel(alb, lod).sub(0.35)).toVar(), n = texture(nor, u).level(atlasLevel(nor, lod)).xyz.toVar(), facing2 = varying(flat.xz); const nx = n.x.sub(0.5).mul(2), ny = n.y.sub(0.5).mul(2), nz = float(1).sub(nx.mul(nx)).sub(ny.mul(ny)).max(0.05).sqrt(), vr = vec3(facing2.y, 0, facing2.x.negate()), vf = vec3(facing2.x, 0, facing2.y), wn = vr.mul(nx).add(vec3(0, ny, 0)).add(vf.mul(nz));
  const light = lightOf(), s0 = amid(light.open, g.y.mul(size.y).sub(size.z.mul(0.02)).div(size.z).clamp(0, 1)), [front, day] = infront(true), [grown, bare, vd, gleam, up, foot, tone, ahead, share, close, sunny] = bundle(U.lush.mul(step(mix(float(2.5), float(11.5), U.birch), kind)), step(11.5, kind), cardOnly.select(float(1), treeFade(d)), backlit(pos, 0.58, s0.sky), s0.up, s0.foot, /* the first three kinds are firs everywhere */ mix(float(1), mix(U.leaves.z, U.leaves.w, step(11.5, kind)), step(2.5, kind)), front, sun ? sun(outside(pos, front, day)) : float(1), mix(float(0.6), float(1), smoothstep(200, 60, d)), day), wp = positionWorld, col = c.xyz.mul(varying(mix(mix(mix(vec3(0.36, 0.45, 0.44), vec3(0.54, 0.55, 0.42), b.z.fract()), BARE(b.z.fract()), step(11.5, kind)), GREEN(b.z.fract()), broad().mul(step(2.5, kind))))).mul(tone).toVar(); if (sun) m.sunShare = share; /* one answer per corner: tops in the sun, feet in the shade */ (m as unknown as { receivedShadowPositionNode: N }).receivedShadowPositionNode = outside(positionWorld, ahead, sunny);
  // How a tree takes the light must not change when it turns from a model into its picture, `close`. Compared tree by tree, alone in front of the sky and from all sides of the sun: leaves and needles face every way and let light through, so models
  // are about as bright from behind as from the front, and in the sun a good half of a crown lies in its own shade. Far away, where no model stands beside them, pictures may be a little brighter
  m.own = () => mix(float(1), mix(vec3(0.1, 2.0, -0.10), vec3(0.2, 1.25, -0.80), leaves).dot(vec3(normalize(wn).dot(U.sunDir), n.z, 1)).clamp(0, 1), close);
  // The cut-off varies with noise fixed to the tree, which breaks up solid outlines. Noise fixed to the screen would leave dots against the sky
  /* pictures made by groves.py tell the depth of a crown on another scale than those of the first forest: brought to the same, or they have no shade inside. The deepest gaps are sky */ const nz0 = mix(n.z, n.z.mul(n.z).mul(0.55), grown).toVar(), gap = mix(float(1), smoothstep(0.035, 0.105, nz0), grown);
  const loaded = close.mul(U.lush.oneMinus()), leaves = grown.mul(U.birch.oneMinus()), white = snowOn(mix(wn.y.add(0.03), wn.y.abs(), loaded).sub(0.05).add(U.birch.mul(0.36)), wp).mul(mix(nz0.mul(0.5).add(0.5), float(1), loaded)).mul(mix(float(1), smoothstep(0.03, 0.27, nz0).mul(bare.mul(U.birch).mul(0.55).oneMinus()), U.lush)).toVar(); const deep0 = smoothstep(0.02, 0.42, nz0).mul(0.62).add(0.38), deep = mix(deep0, deep0.sqrt(), up).toVar(); m.colorNode = vec4(mix(mix(olive(col), col, bare), SNOW, white).mul(mix(deep, deep.mul(0.35).add(0.65), white)).mul(/* the same by the light of the lamps, which find more to shine on in a flat picture than between real twigs */ mix(float(1), mix(float(0.62), float(0.50), white), sunny.oneMinus().mul(close))), 1); m.maskNode = dither().lessThan(vd).and(c.w.mul(bare.mul(U.birch).mul(0.30).oneMinus()).mul(gap).greaterThan(cutoff(u, size2, lod).add(close.mul(0.12)))); m.normalNode = toView(wn.add(U.sunDir.mul(sunny.mul(close).mul(1.2)))); m.roughnessNode = float(0.8); m.aoNode = snowlit(mix(nz0.mul(0.88).add(0.12), nz0.mul(0.45).add(0.55), up).mul(foot).mul(facing(wn, light.side)), white).mul(U.ambient).mul(mix(float(1), mix(mix(mix(float(1.05), float(0.80), leaves), float(0.65), white), float(1.2), bare.mul(U.birch)), close)); m.emissiveNode = through(col, gleam).mul(nz0).mul(white.oneMinus()); return m;
}

/** Grass is not equally green everywhere: drier and lusher patches some tens of metres wide, the same near and far. Per plant, from its own tint. */
const patches = (tint: N): N => tint.mul(0.5).add(noiseAt(ia().xz.mul(0.011)).level(0).y.sub(0.5).mul(1.5)).add(0.25).clamp(0, 1);
function cardMaterial(alb: THREE.Texture, nor: THREE.Texture): THREE.MeshStandardNodeMaterial {
  const m = Object.assign(new RoughMaterial({ side: THREE.DoubleSide }), { leafy: true }), b = ib(), k = b.w, cell = varying(vec2(k.mod(4), k.div(4).floor())), u = vec2(uv().x.mul(0.99).add(0.005), uv().y.oneMinus().mul(0.99).add(0.005)), c = texture(alb, cell.add(u).div(vec2(4, 2)));
  const h = uv().y, wp = varying(place(h, 0)), d = varying(ia().xyz.sub(cameraPosition).length()); m.positionNode = Fn(() => { const q = place(h, 0.12).toVar(), here = b.z.mul(97).fract().lessThanEqual(U.dense); return here.select(vec3(q.x, q.y.add(heightAt(q.xz).sub(ia().y).clamp(-0.45, 0.45).sub(0.03)), q.z), ia().xyz.sub(vec3(0, 50, 0))); })(); /* the foot follows the slope, but no plant is smeared down a cliff */ const leafy = varying(step(3.5, k).mul(U.lush)); // ferns and shrubs of the new lands: as bright from afar as their models are close by
  const n = texture(nor, cell.add(u).div(vec2(4, 2))), wn = varying(rotY(normalGeometry, b)); const meadow = c.xyz.mul(mix(vec3(0.54, 0.60, 0.51), vec3(0.76, 0.70, 0.58), varying(patches(b.z)))).toVar(); m.colorNode = vec4(mix(mix(meadow, vec3(meadow.dot(vec3(0.3, 0.6, 0.1))).mul(vec3(1.95, 1.50, 0.82)), max(U.parched.mul(0.92), U.birch.mul(0.85)).mul(leafy.oneMinus())).mul(leafy.mul(0.75).add(1)), SNOW, U.birch.mul(smoothstep(0.05, 0.55, h)).mul(leafy.mul(0.30).add(0.58))) /* snow on low bushes, frost on dead grass */, c.w.mul(smoothstep(-0.02, 0.20, h.add(noiseAt(wp.xz.mul(0.7).add(uv().x.mul(0.35))).x.sub(0.5).mul(0.35))))); m.alphaTest = 0.35;
  const open = skyOver(ia().xz, 0); m.maskNode = dither().lessThan(smoothstep(GRASS.from, GRASS.to, d).mul(smoothstep(U.meadow, U.meadow.sub(13), d))); m.normalNode = toView(vec3(wn.x.mul(0.3).add(n.x.sub(0.5).mul(0.8)), 1, wn.z.mul(0.3))); m.roughnessNode = float(0.85); m.aoNode = mix(n.z, n.z.mul(0.35).add(0.65), leafy).mul(open).mul(h.mul(0.6).add(0.4)).mul(U.ambient); /* dark down between the blades */ m.emissiveNode = through(c.xyz, varying(backlit(place(h, 0), 0.7, openAt(0)))).mul(h); return m;
}

function grassMaterial(): THREE.MeshStandardNodeMaterial {
  const m = Object.assign(new RoughMaterial({ side: THREE.DoubleSide }), { leafy: true }), vc = vertexColor(), b = ib(), wp = varying(place(vc.w, 0)), d = varying(ia().xyz.sub(cameraPosition).length()); m.positionNode = place(vc.w, 0.13, true);
  const green = vc.xyz.mul(mix(vec3(0.55, 0.60, 0.50), vec3(0.77, 0.70, 0.58), varying(patches(b.z)))), col = mix(green, vec3(green.dot(vec3(0.3, 0.6, 0.1))).mul(vec3(1.55, 1.18, 0.66)), U.frost.y.min(1).mul(0.85).max(U.parched.mul(0.92))).mul(U.birch.mul(vc.w).mul(0.9).add(1)).toVar(); // dead and yellow in winter, straw after a summer without rain
  m.colorNode = vec4(col, 1); m.maskNode = dither().greaterThanEqual(smoothstep(GRASS.from, GRASS.to, d).max(before(d))); m.normalNode = toView(worldNormal().mul(vec3(0.7, 1, 0.7)).add(vec3(0, 0.6, 0))); m.corner = normalize(facingRaw().mul(vec3(0.7, 1, 0.7)).add(vec3(0, 0.6, 0))); m.roughnessNode = float(0.62); const open = skyOver(ia().xz, 0); m.aoNode = vc.w.mul(0.75).add(0.25).mul(open).mul(U.ambient); m.emissiveNode = through(col, varying(backlit(place(vc.w, 0), 0.9, openAt(0)))).mul(vc.w); return m;
}
function leafyMaterial(map: THREE.Texture, tint: N, flex: number): THREE.MeshStandardNodeMaterial {
  const m = Object.assign(new RoughMaterial({ side: THREE.DoubleSide }), { leafy: true }), vc = vertexColor(), wp = varying(place(vc.y, 0)), c0 = texture(map, uv()).xyz.mul(tint), c = mix(c0, SNOW, snowOn(worldNormal().y.abs().mul(0.8), wp).mul(U.birch)).toVar(), d = varying(ia().xyz.sub(cameraPosition).length()); m.positionNode = place(vc.y, flex, true);
  m.colorNode = vec4(c, 1); m.maskNode = dither().greaterThanEqual(smoothstep(GRASS.from, GRASS.to, d).max(before(d))); m.normalNode = toView(worldNormal().add(vec3(0, 0.5, 0))); m.corner = normalize(facingRaw().add(vec3(0, 0.5, 0))); m.roughnessNode = float(0.6); const open = skyOver(ia().xz, 0); m.aoNode = vc.x.mul(open).mul(U.ambient); m.emissiveNode = through(c, varying(backlit(place(vc.y, 0), 0.7, openAt(0)))).mul(vc.x); return m;
}
/** Rocks, stumps, logs and branches, all with one material: which layer of the picture they show, and how much moss they carry. */
const SOLID: [string, number][] = [['rock1', 0.85], ['rock2', 0.85], ['stump1', 0.55], ['stump2', 0.55], ['log1', 0.55], ['log2', 0.55], ['branch', 0.2]], solidOf = (k: string): number => SOLID.findIndex(([n]) => k.split('_')[0] === n);
/** Under a hard sun rocks are bleached limestone. Stumps and logs keep their colour. */
const stony = (c: N, kind: N): N => mix(c, vec3(c.dot(vec3(0.3, 0.6, 0.1))).mul(vec3(3.9, 3.35, 2.40)).add(0.06), U.parched.mul(step(kind, 1.5)));
function solidMaterial(maps: THREE.DataArrayTexture): THREE.MeshStandardNodeMaterial {
  const look = varying(uniformArray(PLANT_KINDS.map(k => new THREE.Vector2(Math.max(0, solidOf(k)), SOLID[solidOf(k)]?.[1] ?? 0)), 'vec2').element(int(ib().w.add(0.5)))), mossy = look.y, m = Object.assign(new RoughMaterial(), { airy: true }), vc = vertexColor(), wp = varying(place(float(0), 0)), wn = worldNormal(); m.positionNode = place(float(0), 0);
  const moss = smoothstep(0.45, 0.72, wn.y.mul(0.55).add(noiseAt(wp.xz.mul(0.55)).x.mul(0.6)).sub(0.12)).mul(mossy); const winter = U.frost.y.min(1); m.colorNode = vec4(mix(mix(stony(texture(maps, uv()).depth(int(look.x.add(0.5))).xyz, look.x), vec3(0.085, 0.10, 0.025).mul(noiseAt(wp.xz.mul(2.1)).y.add(0.5)), moss.mul(max(winter, U.parched).oneMinus())), SNOW, snowOn(wn.y.sub(mix(float(0.35), float(-0.12), U.birch)), wp)), 1); m.normalNode = toView(wn); m.corner = normalize(facingRaw()); m.roughnessNode = float(0.88); m.aoNode = vc.x.mul(skyOver(ia().xz, 0)).mul(U.ambient); return m;
}

function quad(crossed: number, w = 1): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], t: number[] = [], idx: number[] = [];
  for (let k = 0; k < crossed; k++) { const a = k * Math.PI / crossed, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, o = p.length / 3; p.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); for (let i = 0; i < 4; i++) n.push(-s * 2 / w, 0.2, c * 2 / w); t.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(idx); return g;
}

const CARD_W = [1.25, 1.25, 1.25, 1.25, 1.6, 1.6, 1.8, 1.6];
const CARD_OF = [[2, 2], [0, 1], [3, 0], [2, 2], [5, 5], [4, 4], [4, 5], [5, 5], [6, 6], [7, 7], [6, 7], [7, 6]];

/** What there is of a kind of tree: which shapes in the herds of wood and of needles, near, further away, far away, and for its shadow. */
interface Kind { wood: number[]; leaves: number; leaf: number[]; radius: number }
/** The trunk is the pivot. Use the widest branch across all rotations and levels. */
export function crownRadius(geometry: THREE.BufferGeometry): number {
  const pos = geometry.getAttribute('position');
  let r2 = 0;
  for (let i = 0; i < pos.count; i++) r2 = Math.max(r2, pos.getX(i) ** 2 + pos.getZ(i) ** 2);
  return Math.sqrt(r2);
}
const SWAY = 0.45;
/** Metres from which the simplest shape of a tree is used. What was left out there is smaller than a pixel. */
const THIRD = 28;
/** Metres of travel and degrees of turning after which the plants are picked afresh. What is picked reaches a little further than what is seen. */
/** Which plants go first when there should be fewer: a number of its own for each, 0-1, the same for the processor and for the graphics card. */
const rank = (tint: number): number => { const v = tint * 97; return v - Math.floor(v); };
const ZOOM_EPS = 0.01, STEP = 1.5, TURN = Math.cos(3 / 57.3), WIDER = 1.17;

export class Vegetation {
  readonly group = new THREE.Group(); stats = { trees: 0, plants: 0 };
  /** From the graphics page, 1 = as the game has always been: distance of full trees, share of the undergrowth, metres to the last of it, and half the side of the sharp shadow map. */ readonly want = { trees: 1, plants: 1, meadow: 135, shadow: 46 };
  private reach = 1; private found: { d: number; i: number }[] = []; private kinds: (Kind | undefined)[] = []; private wood!: Herd; private leaves: Herd[] = []; private woodShade!: Herd; private leafShade: Herd[] = []; private shade!: Herd; private cards!: Herd; /** With lists of commands all cards of a stage lie on the graphics card for good. */ private meadow: Cells | null = null; private cardMat!: THREE.Material; /** Rocks, stumps and logs by chunk: few, but seen from afar. */ private big = new Uint32Array(0); private bigStart = new Uint32Array(0); /** Kinds of plants: their herd, their shape in it, and by how much further on the simpler shapes for 13 and for 20 metres are. */ private plants: { herd: Herd; shape: number; kinds: number }[] = []; private plantHerds: Herd[] = [];
  private treeRows: Float32Array = new Float32Array(0); private plantRows: Float32Array = new Float32Array(0); private cardRows: Float32Array = new Float32Array(0);
  private frustum = new THREE.Frustum(); private box = new THREE.Box3(); private wide = new THREE.PerspectiveCamera(); private last = { x: 1e9, y: 0, z: 0, dir: new THREE.Vector3(), zoom: 0, aspect: 0, fov: 0 }; /** Something has changed: pick everything again. */ private stale = true;

  /** Breakable trees: where each one sits in the long lists, which are down, and the fallen ones by kind. */
  private spots = new Map<number, { i: number; at: [Fixed | Cells, number][] }>(); private down = new Set<number>(); fallen!: [Herd, Herd]; get rowsOfTrees(): Float32Array { return this.treeRows; }
  /** Take a broken tree out of all pictures. Returns its place in the tree list, or -1. */
  fell(id: number): number { const s = this.spots.get(id); if (!s || this.down.has(id)) return -1; this.down.add(id); this.stale = true; for (const [c, i] of s.at) c.hide(i, 0); return s.i; }
  regrow(): void { this.stale = true; for (const id of this.down) { const s = this.spots.get(id)!; for (const [c, i] of s.at) c.hide(i, W.scatter.trees[s.i * STRIDE + 3]); } this.down.clear(); }
  /** Pick everything afresh. */ again(): void { this.stale = true; }
  set warm(on: boolean) { Herd.warm = on; this.stale = true; }
  /** `imp`: the pictures of all trees. The reflections of the car are made of them as well, so they are there already. `sun`: share of the sun at the corners of a card, where the graphics card can say that. */
  async load(imp: THREE.Texture, sun: ((p: N) => N) | null, grove = ''): Promise<void> {
    const names = ['trees/bark.jpg', 'trees/fir_twig.webp', 'trees/spruce_twig.webp', 'trees/larch_twig.webp', 'props/fern.jpg', 'props/shrub.jpg', 'trees/bark_n.jpg'], own = groveFiles(grove);
    const [solids, trees, less, props, impN, cards, cardsN, , ...maps] = await Promise.all([stack(SOLID.map(([n]) => `props/${n}.jpg`), 1024, 'solids'), this.trees(grove), this.levels(), loadGLB('props/props.glb'), tex(own.impN, false, false), tex('props/cards.webp', true, false), tex('props/cards_n.webp', false, false), grove ? retex(imp, own.imp, true) : null, ...names.map(n => tex(n.endsWith('_twig.webp') ? own.twig(n.slice(6, -10)) : n, !n.endsWith('_n.jpg')))]);
    this.pictures = { imp, impN: impN as THREE.Texture }; const T: Record<string, THREE.Texture> = {}; names.forEach((n, i) => { T[n.replace(/.*\//, '').replace(/\..*/, '')] = maps[i] as THREE.Texture; });
    this.looks = { wood: treeMaterials('fir', T, true).wood, leaf: (['fir', 'spruce', 'larch'] as const).map(k => treeMaterials(k, T, true).leaf), woodShade: treeMaterials('spruce', T, false).wood, leafShade: (['fir', 'spruce', 'larch'] as const).map(k => treeMaterials(k, T, false).leaf), fallen: (() => { leaning = true; const m = treeMaterials('spruce', T, false); leaning = false; return m; })() }; this.twigs = T; this.stand(trees); this.stands = grove;
    this.farMats = [impostorMaterial(imp, impN as THREE.Texture, false, sun), impostorMaterial(imp, impN as THREE.Texture, true)]; this.group.add(this.far); this.shade = this.shaded(new Herd(new Flock([cutCard()]), this.farMats[1], [3000]));
    const sort: [string, (k: string) => boolean, THREE.Material, number][] = [['grass', k => k.startsWith('grass'), grassMaterial(), 2600], ['fern', k => k.startsWith('fern'), leafyMaterial(T.fern, vec3(0.95, 1.0, 0.62), 0.10), 260], ['shrub', k => k.startsWith('shrub'), leafyMaterial(T.shrub, mix(vec3(1.55, 0.80, 0.34), vec3(0.95, 0.98, 0.55), smoothstep(0.25, 0.75, varying(ib().z))), 0.05), 160], ['solid', k => solidOf(k) >= 0, solidMaterial(solids), 160]];
    for (const [name, has, material, most] of sort) { const mine = PLANT_KINDS.filter(has), h = new Herd(new Flock(mine.map(k => props.get(k)!.geometry), ['mid', 'far'].flatMap(level => mine.map((k, i) => ({ of: i, index: less(k, level) })))), material, [1, 2, 3].flatMap(() => mine.map(() => most))).addTo(this.group); mine.forEach((k, i) => { this.plants[PLANT_KINDS.indexOf(k)] = { herd: h, shape: i, kinds: mine.length }; }); this.plantHerds.push(h); if (!['grass', 'fern', 'shrub'].includes(name)) h.each(m => { m.castShadow = true; m.layers.enable(LAYER_NEAR); }); }
    this.cards = new Herd(new Flock([quad(2)]), this.cardMat = cardMaterial(cards as THREE.Texture, cardsN as THREE.Texture), [commandsAllowed() ? 1 : 14000]).each(m => { m.renderOrder = 3; }).addTo(this.group);
  }
  /** Set up the models of a grove: which shapes there are for every kind of tree. Materials, and the places for pictures on the graphics card, stay what they are. */
  private stand({ fir, spruce, tall, larch, less, meta }: Trees): void {
    for (const h of [this.wood, this.woodShade, ...this.leaves, ...this.leafShade, ...(this.fallen ?? [])]) if (h) h.each(drop); this.leaves = []; this.leafShade = []; this.kinds = []; HEIGHTS.array = TREE_KINDS.map(k => meta[k]?.H ?? 15); HULLS.array = hulls(meta); SIZES.array = TREE_KINDS.map(k => new THREE.Vector4(meta[k].w, meta[k].h, meta[k].H, Math.max(...outline(meta[k]).map(h => Math.max(h[3], h[4], h[7], h[8]))) * meta[k].w)); this.tall = TREE_KINDS.map(k => Math.max(meta[k]?.h ?? 20, meta[k]?.w ?? 20));
    // Bark is the same for all, needles come in three kinds
    const src = { fir, spruce, tall, larch }, geo = (kind: keyof typeof src, l: string, L: number, p: string): THREE.BufferGeometry => src[kind].get(`${kind}_${l}_L${L}_${p}`)!.geometry, twigs: { look: 'fir' | 'spruce' | 'larch'; list: THREE.BufferGeometry[]; names: string[] }[] = [{ look: 'fir', list: [], names: [] }, { look: 'spruce', list: [], names: [] }, { look: 'larch', list: [], names: [] }], woods: { list: THREE.BufferGeometry[]; names: string[] } = { list: [], names: [] };
    for (const kind of ['fir', 'spruce', 'tall', 'larch'] as const) for (const l of 'abc') {
      const t = kind === 'fir' ? 0 : kind === 'larch' ? 2 : 1;
      let radius = 0;
      for (const [set, p] of [[woods, 'wood'], [twigs[t], 'leaf']] as const) {
        const full = geo(kind, l, 0, p), reduced = geo(kind, l, 1, p);
        radius = Math.max(radius, crownRadius(full), crownRadius(reduced));
        set.list.push(full, reduced); set.names.push(`${kind}_${l}`);
      }
      this.kinds[TREE_KINDS.indexOf(`${kind}_${l}`)] = { wood: [], leaves: t, leaf: [], radius };
    }
    // Of every kind four shapes one after the other in a flock: all the near ones, all the next ones, all the far ones, all for shadows
    const flock = ({ list, names }: { list: THREE.BufferGeometry[]; names: string[] }, p: 'wood' | 'leaf'): Flock => { const n = names.length; names.forEach((k, i) => { this.kinds[TREE_KINDS.indexOf(k)]![p] = [0, 1, 2, 3].map(l => l * n + i); }); return new Flock([...list.filter((_, i) => i % 2 === 0), ...list.filter((_, i) => i % 2 === 1)], ['L2', 'shade'].flatMap(level => names.map((k, i) => ({ of: n + i, index: less(`${k}_L1_${p}`, level) })))); };
    const cap = (f: Flock, ...most: number[]) => f.shapes.map((_, i) => most[Math.floor(i / (f.shapes.length / 4))]), shaded = this.shaded, wf = flock(woods, 'wood'), L = this.looks!;
    const passing = (h: Herd): Herd => { const n = h.counts.length; h.marks = Float32Array.from({ length: n }, (_, i) => STEPS[Math.floor(i / n * 4)]); return h.addTo(this.group); }; this.wood = passing(new Herd(wf, L.wood, cap(wf, 500, 700, 1100, 1))); this.woodShade = shaded(new Herd(wf, L.woodShade, cap(wf, 1, 1, 1, 500)));
    twigs.forEach((t, i) => { const f = flock(t, 'leaf'); this.leaves.push(passing(new Herd(f, L.leaf[i], cap(f, 500, 700, 1100, 1)))); this.leafShade.push(shaded(new Herd(f, L.leafShade[i], cap(f, 1, 1, 1, 500)))); });
    const abc = (p: string) => new Flock([...'abc'].map(l => geo('spruce', l, 1, p))); this.fallen = [new Herd(abc('wood'), L.fallen.wood, [90, 90, 90], true).addTo(this.group), new Herd(abc('leaf'), L.fallen.leaf, [90, 90, 90], true).addTo(this.group)]; this.stale = true;
  }
  private shaded = (h: Herd): Herd => h.each(m => { m.layers.set(LAYER_NEAR); m.castShadow = true; m.receiveShadow = false; }).addTo(this.group);
  /** What every grove shares: the materials, and the textures that are written over when another one comes. */
  private looks: { wood: THREE.Material; leaf: THREE.Material[]; woodShade: THREE.Material; leafShade: THREE.Material[]; fallen: { wood: THREE.Material; leaf: THREE.Material } } | null = null; private twigs: Record<string, THREE.Texture> = {}; private pictures: { imp: THREE.Texture; impN: THREE.Texture } | null = null; private stands = '';
  /** Models of the forest and their simpler shapes, fetched when the first land asks for them. One that failed is asked for again. */ private forest = new Map<string, Promise<unknown>>();
  private once<T>(key: string, get: () => Promise<T>): Promise<T> { let p = this.forest.get(key) as Promise<T> | undefined; if (!p) { p = get(); this.forest.set(key, p); p.catch(() => this.forest.delete(key)); } return p; }
  private levels = () => this.once('levels', () => loadLevels());
  /** All trees of a land: its own, and those of the forest for what it has none of. */
  private async trees(name: string): Promise<Trees> {
    const own = GROVES[name]?.glb ?? [], get = (k: 'fir' | 'spruce' | 'tall' | 'larch') => own.includes(k as 'spruce') ? loadGLB(`trees/${name}_${k}.glb`) : this.once(k, () => loadGLB(`trees/${k}.glb`)), [base, less, meta, fir, spruce, tall, larch] = await Promise.all([this.levels(), own.length ? loadLevels(`${name}.levels.bin`) : null, fetch(`${BASE}trees/imp${name && `_${name}`}.json`).then(r => r.json() as Promise<Record<string, ImpMeta>>), get('fir'), get('spruce'), get('tall'), get('larch')]);
    return { fir, spruce, tall, larch, meta, less: (n, level) => less && own.some(k => n.startsWith(`${k}_`)) ? less(n, level) : base(n, level) };
  }
  /** Plant another land's trees in the places of those that stand now, '' for the first forest. Nothing on the graphics card grows: pictures are written over those that are there, and the shapes before are let go. */
  async grove(name: string): Promise<void> {
    if (this.stands === name) return; const own = groveFiles(name), was = GROVES[this.stands]?.twigs ?? [], next = await this.trees(name);
    await Promise.all([retex(this.pictures!.imp, own.imp, true), retex(this.pictures!.impN, own.impN), ...['fir', 'spruce', 'larch'].filter(k => GROVES[name]?.twigs.includes(k) || was.includes(k)).map(k => retex(this.twigs[`${k}_twig`], own.twig(k)))]); this.stand(next); this.stands = name;
  }
  private farMats: THREE.Material[] = []; private sunward: THREE.Mesh | null = null;
  /** Every tree of a stage as a picture, and once more facing the sun for the far shadow map. In place of the stage before. */
  private crownMargin = 4;
  plant(): void {
    this.spots.clear(); this.down.clear(); this.stale = true; for (const m of [...this.far.children, ...(this.sunward ? [this.sunward] : [])]) drop(m);
    const all = W.scatter.trees, n = all.length / STRIDE, [farMat, sunMat] = this.farMats, R = rows(all); toLight(R, W.scatter.sky); const sh = new Fixed(cutCard(), sunMat, R.slice()); this.sunward = sh.mesh; this.treeRows = R; const P = W.scatter.plants; this.plantRows = rows(P);
    this.crownMargin = 4;
    for (let o = 0; o < all.length; o += STRIDE) {
      const kind = this.kinds[all[o + 5]];
      if (kind) this.crownMargin = Math.max(this.crownMargin, kind.radius * all[o + 3] + SWAY);
    }
    const S = W.scatter.plantStart, list: number[] = [], start = [0];
    for (let q = 0; q < S.length - 1; q++) {
      for (let i = S[q]; i < S[q + 1]; i++) if (P[i * STRIDE + 5] >= 12) list.push(i);
      start.push(list.length);
    }
    this.big = Uint32Array.from(list); this.bigStart = Uint32Array.from(start);
    this.meadow?.dispose(); this.meadow = null;
    // The WebGL herd addresses cards by plant index. WebGPU only needs the rows selected
    // for the static meadow. Compact them in place before sorting, then release the source.
    const C = this.plantRows.slice(), fixed = commandsAllowed();
    let used = 0;
    for (let i = 0; i < P.length / STRIDE; i++) {
      const k = P[i * STRIDE + 5];
      if (k >= 12 || fixed && i % 5 >= 2 && k <= 3) continue;
      const v = CARD_OF[k][i & 1], from = i * ROW;
      C[from + 3] *= CARD_W[v] * (k === 3 ? 0.42 : k > 3 ? 0.95 : 0.9);
      C[from + 7] = v;
      if (fixed) {
        C.copyWithin(used, from, from + ROW);
        used += ROW;
      }
    }
    if (fixed && used) {
      this.meadow = new Cells(quad(2), this.cardMat, C.subarray(0, used), 0, 1, () => 1.2, 32, 136);
      this.meadow.mesh.renderOrder = 3; this.group.add(this.meadow.mesh);
    }
    this.cardRows = fixed ? C.slice(0, ROW) : C; // one row for shader warmup
    const remember = (c: Fixed | Cells, slot: number, i: number) => { const id = all[i * STRIDE + 7]; if (id) { let l = this.spots.get(id); if (!l) this.spots.set(id, l = { i, at: [] }); l.at.push([c, slot]); } }; for (let i = 0; i < n; i++) remember(sh, i, i);
    // Eight copies of the list, each sorted along one compass direction. Drawn front to back, hidden trees cost next to nothing; in storage order the screen was shaded up to 15 times over
    this.lists = Array.from({ length: 8 }, (_, k) => { const f = new Cells(treeCard(), farMat, R, Math.sin(k * Math.PI / 4), Math.cos(k * Math.PI / 4), r => this.tall[R[r + 7]], 64, Infinity, { near: CUT, far: PLAIN, from: PLAIN_FROM }, remember); f.mesh.renderOrder = 4; this.far.add(f.mesh); return f; }); sh.mesh.layers.set(LAYER_FAR); sh.mesh.castShadow = true; sh.mesh.receiveShadow = false; this.group.add(sh.mesh); this.face(0, 1);
  }

  private chunks(c: THREE.Vector3, r: number, cull: boolean, f: (chunk: number) => void, margin = 4): void {
    const h = WORLD / 2, x0 = Math.max(0, Math.floor((c.x - r + h) / CHUNK)), x1 = Math.min(CHUNKS - 1, Math.floor((c.x + r + h) / CHUNK)), z0 = Math.max(0, Math.floor((c.z - r + h) / CHUNK)), z1 = Math.min(CHUNKS - 1, Math.floor((c.z + r + h) / CHUNK));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (cull) { this.box.min.set(x * CHUNK - h - margin, c.y - 60, z * CHUNK - h - margin); this.box.max.set((x + 1) * CHUNK - h + margin, c.y + 60, (z + 1) * CHUNK - h + margin); if (!this.frustum.intersectsBox(this.box)) continue; }
      f(z * CHUNKS + x);
    }
  }

  /** The mirrors only draw trees as pictures, also close by. */
  picturesOnly(on: boolean): void { if (on) { this.keep.copy(fadeU.value); fadeU.value.set(2, 4); } else fadeU.value.copy(this.keep); }
  /** Everything a mirror shows of the forest. */
  readonly far = new THREE.Group(); private keep = new THREE.Vector2();
  private lists: Cells[] = []; /** Height or width of a tree's picture at scale 1, by kind. */ private tall: number[] = [];
  /** Commands of the list on show that draw nothing: not to be counted. */ get gaps(): number { return (this.lists.find(l => l.mesh.visible)?.gaps ?? 0) + (this.meadow?.gaps ?? 0); }
  /** Use the list sorted for this viewing direction. `view`: of it only what is in view. */
  face(x: number, z: number, view?: THREE.Frustum, eye?: THREE.Vector3): void { const k = Math.round(Math.atan2(x, z) / (Math.PI / 4)) & 7, L = this.lists[k]; if (view) L.look(view, eye); this.lists.forEach((l, i) => { l.mesh.visible = i === k; }); }
  /** Pick what to draw. `shadowAt` refreshes the casters of the near shadow map. */
  update(cam: THREE.PerspectiveCamera, shadowAt: THREE.Vector3 | null, quality = 1, view?: THREE.Frustum, lamps?: { at: THREE.Vector3; ahead: THREE.Vector3 } | null): void {
    const m = cam.matrixWorld.elements, e = cam.position, L = this.last, zoom = Math.max(1, Math.min(1.8, 0.55 / Math.tan(cam.fov * Math.PI / 360))) * this.reach * this.want.trees, fx = -m[8], fy = -m[9], fz = -m[10]; this.face(fx, fz, view, e); if (this.meadow) this.meadow.reach = this.want.meadow + 1; if (view) this.meadow?.look(view, e); fadeU.value.set(FADE.from * zoom, FADE.to * zoom);
    if (this.stale || cam.aspect !== L.aspect || Math.abs(cam.fov - L.fov) > 1 || (e.x - L.x) ** 2 + (e.y - L.y) ** 2 + (e.z - L.z) ** 2 > STEP * STEP || L.dir.x * fx + L.dir.y * fy + L.dir.z * fz < TURN || Math.abs(zoom / L.zoom - 1) > ZOOM_EPS) { L.x = e.x; L.y = e.y; L.z = e.z; L.dir.set(fx, fy, fz); L.zoom = zoom; L.aspect = cam.aspect; L.fov = cam.fov; this.stale = Herd.warm; this.pick(cam, zoom, quality); } if (shadowAt) this.casters(shadowAt, lamps ?? null);
  }
  /** Grass, ferns and shrubs by distance, so that near blades are drawn before those behind them. */ private bands: number[][] = [[], [], [], []];
  private pick(cam: THREE.PerspectiveCamera, zoom: number, quality: number): void {
    const e = cam.position, { trees, treeStart, plants, plantStart } = W.scatter, l0 = 16 * quality * zoom, end = FADE.to * zoom * (1 + ZOOM_EPS) + STEP + 0.01, w = this.wide, dir = this.last.dir; w.aspect = cam.aspect; w.fov = Math.atan(Math.tan(cam.fov * Math.PI / 360) * WIDER) * 360 / Math.PI; w.near = 0.1; w.far = 900; w.updateProjectionMatrix(); w.quaternion.copy(cam.quaternion); w.position.copy(e).addScaledVector(dir, -STEP); w.updateMatrixWorld(true); this.frustum.setFromProjectionMatrix(w.projectionMatrix.clone().multiply(w.matrixWorldInverse));
    // Seen from above: is a thing of radius r between the two sides of the picture? Not asked when the camera looks steeply up or down
    const flat = Math.hypot(dir.x, dir.z), fx = dir.x / (flat || 1), fz = dir.z / (flat || 1), level = flat > 0.8, half = Math.atan(Math.tan(w.fov * Math.PI / 360) * w.aspect / Math.max(0.8, flat)), sn = Math.sin(half), cs = Math.cos(half), ox = w.position.x, oz = w.position.z, seen = (x: number, z: number, r: number): boolean => { if (!level) return true; const dx = x - ox, dz = z - oz, a = dx * fx + dz * fz, s = Math.abs(dx * fz - dz * fx); return s * cs - a * sn < r; };
    const T = this.treeRows, P = this.plantRows, down = this.down; this.wood.begin(T); for (const h of this.leaves) h.begin(T); for (const h of this.plantHerds) h.begin(P); this.cards.begin(this.cardRows); let nt = 0, np = 0; const end2 = end * end, J = U.judge.value;
    // Visibility is measured from the root in both shaders. Only the twig detail
    // uses the elevated point. Allow for movement and zoom before the next pick.
    this.chunks(J, end, true, q => {
      for (let i = treeStart[q]; i < treeStart[q + 1]; i++) {
        const o = i * STRIDE;
        const kind = this.kinds[trees[o + 5]];
        if (!kind || trees[o + 7] && down.has(trees[o + 7])) continue;
        const dx = trees[o] - J.x, dy = trees[o + 1] - J.y, dz = trees[o + 2] - J.z, flat2 = dx * dx + dz * dz;
        if (flat2 + dy * dy > end2 || !seen(trees[o], trees[o + 2], Math.max(4, kind.radius * trees[o + 3] + SWAY))) continue;
        const f = this.found[nt++] ??= { d: 0, i: 0 };
        f.d = flat2 + (dy + HIGH) ** 2; f.i = i;
      }
    }, this.crownMargin);
    const near = this.found.slice(0, nt).sort((a, b) => a.d - b.d), l3 = Math.max(THIRD * zoom, l0 + PASS), /* a little more than is seen, until this is asked again */ from = (l: number): number => Math.max(0, l - STEP) ** 2, to = (l: number): number => (l + PASS + STEP) ** 2, lo = to(l0), l1 = from(l0), l2 = to(l3), l4 = from(l3); passU.value.set(l0, l3); for (const { d, i } of near) { const k = this.kinds[trees[i * STRIDE + 5]]!, put = (L: number): void => { this.wood.push(k.wood[L], i); this.leaves[k.leaves].push(k.leaf[L], i); }; if (d < lo) put(0); if (d >= l1 && d < l2) put(1); if (d >= l4) put(2); }
    const W2 = this.want, few = W2.plants < 1 ? W2.plants : 2, pr = GRASS.to + STEP, cr = 136, far = W2.meadow + 1, pr2 = pr * pr, cr2 = cr * cr, far2 = far * far, lo2 = (GRASS.from - STEP - 0.01) ** 2, /* a long lens needs the full shapes further out */ sharp = 160 * zoom * zoom / (this.reach * W2.trees) ** 2;
    const cards = !this.meadow; this.chunks(e, cards ? far : pr, true, q => { for (let i = plantStart[q]; i < plantStart[q + 1]; i++) {
      const o = i * STRIDE, k = plants[o + 5]; if (k >= 12 || few < 1 && rank(plants[o + 6]) > few) continue; const dx = plants[o] - e.x, dz = plants[o + 2] - e.z, d = dx * dx + dz * dz; if (d > far2 || !seen(plants[o], plants[o + 2], 1.6)) continue;
      // Both shaders use 3D distance. On a bank the card can become visible
      // well before it would on the flat. Only nearby plants need the height test.
      const distance2 = d < pr2 ? d + (plants[o + 1] - e.y) ** 2 : d;
      if (distance2 < pr2) { this.bands[d < sharp / 4 ? 0 : d < sharp ? 1 : d < sharp * 2.5 ? 2 : 3].push(i); np++; }
      if (cards && distance2 > lo2 && (i % 5 < 2 || k > 3)) this.cards.push(0, i);
    } });
    const { big, bigStart } = this; this.chunks(e, cr, true, q => { for (let j = bigStart[q]; j < bigStart[q + 1]; j++) { const i = big[j], o = i * STRIDE, dx = plants[o] - e.x, dz = plants[o + 2] - e.z, d = dx * dx + dz * dz; if (d > cr2 || d >= 3600 && plants[o + 3] <= 0.3 || !seen(plants[o], plants[o + 2], 1.6)) continue; const v = this.plants[plants[o + 5]]; v.herd.push(v.shape + v.kinds * (d < sharp ? 0 : d < sharp * 2.5 ? 1 : 2), i); np++; } });
    this.bands.forEach((b, near) => { for (const i of b) { const v = this.plants[plants[i * STRIDE + 5]]; v.herd.push(v.shape + v.kinds * Math.max(0, near - 1), i); } b.length = 0; });
    this.wood.end(); for (const h of this.leaves) h.end(); for (const h of this.plantHerds) h.end(); this.cards.end(); const cost = this.wood.triangles + this.leaves.reduce((a, h) => a + h.triangles, 0);
    // Keep the near trees inside their triangle budget by drawing in the switch to pictures a little
    const most = Math.max(1, W2.trees * W2.trees * Math.max(1, quality / 1.4)); this.reach = cost > 2.35e6 * most ? Math.max(0.5, this.reach * 0.90) : cost < 2.0e6 * most ? Math.min(1, this.reach * 1.02) : this.reach; this.stats.trees = nt; this.stats.plants = np;
  }
  /** What throws a shadow into the sharp map around the car, or by night into that of its lamps: only what stands in their beam, with room for the car to turn before this is asked again. */
  private casters(at: THREE.Vector3, lamps: { at: THREE.Vector3; ahead: THREE.Vector3 } | null): void {
    const { trees, treeStart } = W.scatter, s = U.sunDir.value, c = lamps ? lamps.at.clone().addScaledVector(lamps.ahead, 38) : at.clone().add(new THREE.Vector3(s.x, 0, s.z).multiplyScalar(18)), wide = Math.cos(64 / 57.3), R = this.want.shadow + 26, lit = (x: number, z: number): boolean => { if (!lamps) return true; const dx = x - lamps.at.x, dz = z - lamps.at.z, d = Math.hypot(dx, dz); return d < 9 || d < 92 && dx * lamps.ahead.x + dz * lamps.ahead.z > d * wide; }; this.woodShade.begin(this.treeRows); for (const h of this.leafShade) h.begin(this.treeRows); this.shade.begin(this.treeRows);
    // Trees up to a shadow's length towards the sun can still reach the map
    this.chunks(c, R, false, q => { for (let i = treeStart[q]; i < treeStart[q + 1]; i++) { const o = i * STRIDE; if (Math.hypot(trees[o] - c.x, trees[o + 2] - c.z) > R || !lit(trees[o], trees[o + 2]) || trees[o + 7] && this.down.has(trees[o + 7])) continue; const k = this.kinds[trees[o + 5]];
      // Full shape only where its shadow falls close to the car, a picture facing the sun elsewhere
      if (!k || (lamps ? Math.hypot(trees[o] - lamps.at.x, trees[o + 2] - lamps.at.z) > LEAFY.night : Math.hypot(trees[o] - at.x, trees[o + 2] - at.z) > LEAFY.day)) { this.shade.push(0, i); continue; } this.woodShade.push(k.wood[3], i); this.leafShade[k.leaves].push(k.leaf[3], i); } });
    this.woodShade.end(); for (const h of this.leafShade) h.end(); this.shade.end();
  }
}
