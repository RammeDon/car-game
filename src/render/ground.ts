import * as THREE from 'three/webgpu';
import { STRIDE } from '../game/scatter.ts';
import type { GroundTextures, StripData } from './assets.ts';
import { Flock, Herd, type Piece, Pieces } from './herd.ts';
import { underglow, carShade, heightAt, mapNormal, mapUV, type N, RoughMaterial, skyAt, toView, U, W } from './shared.ts';
import { attribute, cameraPosition, dFdx, dFdy, dot, float, floor, Fn, fract, If, int, mat4, max, mix, normalize, positionGeometry, positionWorld, reflect, smoothstep, texture, varying, vec2, vec3, vec4 } from './tsl.ts';
void STRIDE; void reflect;

let G!: GroundTextures, noise!: THREE.Texture;
export function setGround(g: GroundTextures): void { G = g; }
export function setNoise(n: THREE.Texture): void { noise = n; }
export const noiseAt = (p: N): N => texture(noise, p);

export interface Layer { a: N; b: N }
/** How much of the relief is worth looking up: beyond some forty metres, further through a long lens, a pixel covers so many bumps that only their average is left, and that can be had for next to nothing. */
const relief = (): N => smoothstep(50, 36, positionWorld.sub(cameraPosition).length().mul(U.lens).div(U.relief)).toVar();
/** Below this weight a layer cannot be seen. */
const SEEN = 0.004;
/**
 * One ground layer. `free` breaks up the tiling by blending two random offsets. `when` is its weight: where that is nothing, nothing is read. Each of
 * these reads is an expensive one (large pictures seen at a flat angle), and most places show one layer of six.
 */
export function layer(i: number, p: N, scale: number, free: boolean, when?: N): Layer {
  const q = p.mul(1 / scale).toVar(), dx = dFdx(q).toVar(), dy = dFdy(q).toVar(), w = when ?? float(1), s = (tx: THREE.Texture, u: N) => texture(tx, u).depth(i).grad(dx, dy), plain = (): N => vec4(0.5, 0.5, 0.6, 1), close = relief();
  // Both pictures behind one question, so that the noise that moves them is asked once. Relief fades into its own average, the smallest version of the picture
  const pair = (read: (tx: THREE.Texture) => N): Layer => { const m = Fn(() => { const a = plain().toVar(), b = plain().toVar(); If(w.greaterThan(SEEN), () => { a.assign(read(G.a)); If(close.greaterThan(0), () => { b.assign(read(G.b)); }); If(close.lessThan(1), () => { b.assign(mix(texture(G.b, q).depth(i).level(9), b, close)); }); }); return mat4(a, b, vec4(0), vec4(0)); })().toVar(); return { a: m.element(int(0)), b: m.element(int(1)) }; };
  if (!free) return pair(tx => s(tx, q));
  const k = noiseAt(p.mul(0.021 + i * 0.0017)).x.mul(9).toVar(), f = fract(k), ia = floor(k), off = (n: N) => vec2(n.mul(3.17).sin(), n.mul(7.31).sin()).mul(0.5).add(n.mul(0.37)), oa = q.add(off(ia)).toVar(), ob = q.add(off(ia.add(1))).toVar(), t = smoothstep(0.25, 0.75, f).toVar();
  return pair(tx => { const v = vec4(0).toVar(); If(t.lessThan(0.99), () => { v.addAssign(s(tx, oa).mul(t.oneMinus())); }); If(t.greaterThan(0.01), () => { v.addAssign(s(tx, ob).mul(t)); }); return v.div(t.lessThan(0.99).select(t.oneMinus(), float(0)).add(t.greaterThan(0.01).select(t, float(0)))); });
}
export const lum = (c: N): N => dot(c, vec3(0.299, 0.587, 0.114));
/** Weight layers by their height so stones stick out of dirt instead of cross-fading. */
export const hblend = (w: N, h: N, k = 0.45): N => max(0, w.add(h.sub(0.5).mul(k)).mul(smoothstep(0, 0.06, w)));

/** `low`: height against the average of its kind, for the sun: at a flat angle it does not reach down between the stones. `sky`: how open the sky is there, if that has been looked up already. */
export interface Surface { color: N; normal: N; rough: N; ao: N; low?: N; sky?: N }
/** Average height of each kind of forest ground, in the order of its layers, measured from the pictures. */
export const MEAN = [0.46, 0.34, 0.55, 0.51, 0.53, 0.42];
/** Shade between stones and grains, from their height against the average of their kind. It comes to 1 over a whole patch, so the tone of the road stays the same where single stones can no longer be seen. */
export const hollow = (rel: N): N => mix(float(0.64), float(1.13), smoothstep(0, 1.5, rel));
export function finish(m: RoughMaterial, s: Surface, p: N, extraAO: N, shine: N = 0.25): void {
  m.emissiveNode = underglow(positionWorld); m.shine = shine; m.airy = true; if (s.low) m.low = s.low; const sky = (s.sky ?? skyAt(p)).toVar(); if (m.glossy) m.open = sky;
  // Right under the car even the low sun hardly gets in
  m.colorNode = vec4(s.color.mul(extraAO.mul(0.62).add(0.38)), 1); m.normalNode = toView(s.normal); m.roughnessNode = s.rough; m.metalnessNode = float(0);
  m.aoNode = s.ao.mul(sky).mul(extraAO).mul(U.ambient);
}
export const nrm = (base: N, d: N, k: N): N => normalize(vec3(base.x.add(d.x.sub(0.5).mul(2).mul(k)), base.y, base.z.sub(d.y.sub(0.5).mul(2).mul(k))));

/** Works something out only where it can be seen at all, otherwise all of it is 0. Up to four parcels of four numbers. Where its share just begins neighbouring points may read a little wrong, but there it counts for nothing yet. `shared`: what others need as well, worked out before in any case. */
export const where = (seen: N, make: () => N[], ...shared: N[]): N[] => { const first = shared.length ? seen.and(shared.reduce((a: N, q: N) => a.add(vec4(q).x), float(0)).greaterThan(-1e9)) : seen /* a bare toVar() is not written down before the branch; being part of the question is */, m = Fn(() => { const c = [0, 1, 2, 3].map(() => vec4(0).toVar()); If(first, () => { make().forEach((v, i) => { c[i].assign(v); }); }); return mat4(c[0], c[1], c[2], c[3]); })().toVar(); return [0, 1, 2, 3].map(i => m.element(int(i))); };

/** Verge, ditch and forest floor. Shared by the terrain and the edge of the road strip. */
function wild(p: N, nMap: N, grassW: N, extra?: { stones: N; lane?: N; /** Share of this ground in the picture, 1 if not given. */ share?: N }): { a: N; b: N; rough: N; rel: N } {
  const big = noiseAt(p.mul(0.0061)), mid = noiseAt(p.mul(0.037)), share = extra?.share ?? float(1);
  const steep = smoothstep(0.90, 0.72, nMap.y).toVar(), sw = max(steep.mul(0.95), extra ? extra.stones : float(0)).mul(mid.y.add(0.55).min(1)).toVar();
  const gw = grassW.mul(mid.x.mul(1.3).add(0.35)).clamp(0, 1).mul(sw.oneMinus()).toVar(), fw = gw.oneMinus().mul(sw.oneMinus()).toVar();
  const st = layer(2, p, 2.7, false, sw.mul(share)), gr = layer(4, p, 3.1, true, gw.mul(share)), fo = layer(5, p, 3.4, true, fw.mul(share));
  const ws = hblend(sw, st.a.w), wg = hblend(gw, gr.a.w), wf = hblend(fw, fo.a.w), t = ws.add(wg).add(wf).max(1e-3);
  // Late-summer palette: tired green and straw, brown needles and moss
  const cs = mix(st.a.xyz.mul(vec3(1.0, 0.94, 0.86)).mul(1.15), /* a side road: driven gravel, greyer and lighter */ mix(st.a.xyz, lum(st.a.xyz).mul(vec3(1.0, 0.98, 0.93)), 0.6).mul(1.42), extra?.lane ?? float(0)), cg = mix(gr.a.xyz.mul(vec3(0.54, 0.60, 0.40)), lum(gr.a.xyz).mul(vec3(0.70, 0.62, 0.44)), big.y.mul(0.8)).mul(0.85), cf = mix(fo.a.xyz.mul(vec3(0.55, 0.52, 0.38)), lum(fo.a.xyz).mul(vec3(0.42, 0.52, 0.18)), smoothstep(0.45, 0.8, big.x.add(mid.z.mul(0.3)).sub(0.15))).mul(0.80);
  const a = cs.mul(ws).add(cg.mul(wg)).add(cf.mul(wf)).div(t).mul(big.z.mul(0.5).add(0.75)), b = st.b.mul(ws).add(gr.b.mul(wg)).add(fo.b.mul(wf)).div(t), rel = st.a.w.mul(ws).add(gr.a.w.mul(wg)).add(fo.a.w.mul(wf)).div(ws.mul(MEAN[2]).add(wg.mul(MEAN[4])).add(wf.mul(MEAN[5])).max(1e-3)).toVar();
  return { a: a.mul(hollow(rel)).toVar(), b: b.toVar(), rough: b.z.mul(0.35).add(0.62), rel };
}

/** Stones spilled over the road edge. The same on both sides of the seam between road strip and terrain. */
const verge = (road: N): N => smoothstep(0.0, 0.7, road).mul(0.5);

// The shader blends odd grid points into their even neighbours at the edge of a ring.
// Once the blend reaches one they are identical, including the sampled height and rock
// displacement. Weld only those points. Keep the original diagonals through the blend.
const JOIN = 0.94;
export function terrainQuarter(h: number, hole: number, qx: number, qz: number): THREE.BufferGeometry {
  const side = 2 * h + 1, start = Math.ceil(h * JOIN), ids = new Int32Array(side * side).fill(-1);
  const points: number[] = [], indices: number[] = [];
  function vertex(x: number, z: number): number {
    if (Math.max(Math.abs(x), Math.abs(z)) >= start) {
      x -= x % 2;
      z -= z % 2;
    }
    const key = (z + h) * side + x + h;
    if (ids[key] < 0) {
      ids[key] = points.length / 3;
      points.push(x, 0, z);
    }
    return ids[key];
  }
  function triangle(a: number, b: number, c: number): void {
    if (a !== b && b !== c && a !== c) indices.push(a, b, c);
  }
  for (let z = (qz - 1) * h; z < qz * h; z++) for (let x = (qx - 1) * h; x < qx * h; x++) {
    if (Math.abs(x + 0.5) < hole && Math.abs(z + 0.5) < hole) continue;
    const a = vertex(x, z), b = vertex(x, z + 1), c = vertex(x + 1, z), d = vertex(x + 1, z + 1);
    if ((x + z) & 1) { triangle(a, b, c); triangle(c, b, d); }
    else { triangle(a, b, d); triangle(a, d, c); }
  }
  const g = new THREE.BufferGeometry(), normals = new Float32Array(points.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
}

/** Rings of terrain around the camera, finer near it. Vertices read the height map. Every quarter of a ring is a copy: where it lies, and how large its cells are. */
export class Terrain {
  readonly group = new THREE.Group(); private herd: Herd; private rows: Float32Array; private rings: { cell: number; qx: number; qz: number; shape: number }[] = []; private box = new THREE.Box3(); private forest: RoughMaterial; /** Where a corner of the net lies: for every material that is laid over the hills. */ private corner: (rocky: boolean) => N; /** Lowest and highest ground, to skip what is out of view. */ private low = -70; private high = 80; private sum = -1;
  /** Cells of 25 cm around the camera, or twice as large and one ring less. */ private net = 1; set fine(on: boolean) { const n = on ? 1 : 2; if (n !== this.net) { this.net = n; this.sum = -1; } }
  constructor(private levels = 8, private half = 64) {
    const m = this.forest = new RoughMaterial(), at = (): N => attribute('ia', 'vec4');
    const wp = (rocky: boolean): N => Fn(() => {
      const g = positionGeometry.toVar(), d = max(g.x.abs(), g.z.abs()).div(half), t = smoothstep(0.72, JOIN, d), odd = fract(vec2(g.x, g.z).mul(0.5)).mul(2), q = vec2(g.x, g.z).sub(odd.mul(t).mul(vec2(g.x, g.z).sign())).toVar(), cell = at().w;
      const w = q.mul(cell).add(at().xz).toVar(), road = texture(W.surfTex, mapUV(w)).level(cell.max(0.5).log2().add(1)).y;
      // Tuck the terrain under the road strip
      const sink = mix(smoothstep(0.30, 0.80, road), smoothstep(0.01, 0.18, road), smoothstep(0.3, 0.9, cell)).mul(cell.mul(0.24).add(0.20));
      if (!rocky) return vec3(w.x, heightAt(w).sub(sink), w.y);
      // Steep rock is broken into ribs and notches, always a little back from where it is felt. Close by only, further away it would be smaller than a cell
      const n = texture(W.normalTex, mapUV(w)).level(0).xy.sub(0.5).mul(2).toVar(), l = n.length().max(1e-3).toVar(), bite = smoothstep(0.72, 0.86, l).mul(smoothstep(120, 80, w.sub(cameraPosition.xz).length())).toVar(), y = heightAt(w).toVar(), off = vec2(0).toVar(); If(bite.greaterThan(0), () => { const deep = noiseAt(vec2(w.x.add(w.y.mul(0.6)).mul(0.043), y.mul(0.031))).level(0).x.mul(0.6).add(noiseAt(vec2(w.y.sub(w.x.mul(0.5)).mul(0.13), y.mul(0.09))).level(0).y.mul(0.4)), in1 = n.div(l).mul(deep.oneMinus().mul(bite).mul(0.75)); off.assign(in1); });
      return vec3(w.x.sub(off.x), y.sub(sink), w.y.sub(off.y));
    })();
    this.corner = wp; m.positionNode = wp(false);
    const p = positionWorld.xz, nMap = mapNormal(p).toVar(), sf = texture(W.surfTex, mapUV(p)).toVar(), w = wild(p, nMap, sf.w, { stones: max(verge(sf.y), sf.x), lane: sf.x }), cav = texture(W.normalTex, mapUV(p)).z;
    finish(m, { color: w.a, normal: nrm(nMap, w.b, float(0.9)), rough: w.rough, ao: w.b.w.mul(cav.mul(0.9).add(0.55).min(1)), low: w.rel }, p, carShade(positionWorld));
    // Quarters, so the part behind the camera is skipped. The innermost net has no hole
    const Q = [[0, 0], [1, 0], [0, 1], [1, 1]], shapes = [0, half / 2 - 3].flatMap(hole => Q.map(([qx, qz]) => terrainQuarter(half, hole, qx, qz))); for (let l = 0; l < levels; l++) Q.forEach(([qx, qz], i) => this.rings.push({ cell: 0.25 * 2 ** l, qx, qz, shape: (l ? 4 : 0) + i })); this.rows = new Float32Array(this.rings.length * 8);
    this.herd = new Herd(new Flock(shapes), m, shapes.map((_, i) => i < 4 ? 1 : levels - 1)).each(o => { o.renderOrder = 2; o.castShadow = false; }).addTo(this.group);
  }
  /** Cover the hills with another material, null for the forest floor. `low`, `high`: how far they reach. */
  wear(m: RoughMaterial | null, low = -70, high = 80): void { if (m && !m.positionNode) m.positionNode = this.corner(true); this.herd.each(o => { o.material = m ?? this.forest; }); this.low = low; this.high = high; this.sum = -1; }
  update(cam: THREE.Vector3, view: THREE.Frustum): void {
    const h = this.half, R = this.rows, seen: number[] = []; let sum = 7; const net = this.net, last = 0.25 * 2 ** (this.levels - 1); this.rings.forEach(({ cell: c, qx, qz }, i) => { if (net > 1 && c === last) return; const cell = c * net, s = cell * 2, x = Math.round(cam.x / s) * s, z = Math.round(cam.z / s) * s; this.box.min.set(x + (qx - 1) * h * cell, this.low, z + (qz - 1) * h * cell); this.box.max.set(x + qx * h * cell, this.high, z + qz * h * cell); if (!view.intersectsBox(this.box)) return; seen.push(i); R[i * 8] = x; R[i * 8 + 2] = z; R[i * 8 + 3] = cell; sum = (sum * 31 + i * 7919 + x * 13 + z * 101) % 1e12; });
    if (sum === this.sum) return; this.sum = sum; this.herd.begin(R); for (const i of seen) this.herd.push(this.rings[i].shape, i); this.herd.end();
  }
}

/** Half-metre samples near the car. Distant circuit sections use one-metre
 * spacing and share the same endpoints, normals and paint coordinates.
 * Both lists are contiguous, so neighbouring ranges still merge. */
export function roadRanges({ nA, nS, pos }: StripData, circuit: boolean) {
  const seg = 128, rows = nS - 1;
  const idx = new Uint32Array((rows + (circuit ? Math.ceil(rows / 2) : 0)) * (nA - 1) * 6);
  const parts: Piece[] = [], v = new THREE.Vector3();
  let k = 0;
  function range(first: number, last: number, step: number) {
    const start = k;
    for (let j = first; j < last; j += step) {
      const next = Math.min(j + step, last) * nA;
      for (let i = 0; i < nA - 1; i++) {
        const a = j * nA + i, b = next + i;
        idx[k++] = a; idx[k++] = b; idx[k++] = a + 1;
        idx[k++] = a + 1; idx[k++] = b; idx[k++] = b + 1;
      }
    }
    return { start, count: k - start };
  }
  for (let j = 0; j < rows; j += seg) {
    const last = Math.min(rows, j + seg), box = new THREE.Box3();
    for (let q = j * nA; q < (last + 1) * nA; q++) box.expandByPoint(v.fromArray(pos, q * 3));
    parts.push({ ...range(j, last, 1), ball: box.getBoundingSphere(new THREE.Sphere()) });
  }
  if (circuit) parts.forEach((p, i) => { p.distant = range(i * seg, Math.min(rows, (i + 1) * seg), 2); });
  return { idx, parts };
}

/** The road itself, with coordinates along and across, so wheel lines, loose ridges and puddles stay sharp. */
export class Road {
  readonly group = new THREE.Group(); private strip: Pieces | null = null;
  readonly material = Object.assign(new RoughMaterial(), { glossy: true });
  constructor() {
    const m = this.material, r = varying(attribute('road', 'vec4')), p = positionWorld.xz, s = r.x, x = r.y, w = r.w, e = r.z.abs().sub(w).toVar();
    const sf = texture(W.surfTex, mapUV(p)).toVar(), nMap = mapNormal(p).toVar(), n1 = noiseAt(vec2(s.mul(0.013), x.mul(0.55))), n2 = noiseAt(vec2(s.mul(0.045), x.mul(1.9))), n3 = noiseAt(p.mul(0.09)), n4 = noiseAt(p.mul(0.011));
    const wob = n1.x.sub(0.5).mul(0.35).add(n1.w.sub(0.5).mul(0.15)).toVar();
    const g = (c: number, wd: number) => x.sub(c).add(wob).div(wd).pow(2).pow(1.6).negate().exp();
    // Wheel lines swept clean by traffic, streaky along the road
    const lines = g(0.80, 0.50).add(g(-0.80, 0.50)).add(g(0, 1.55).mul(0.32)).clamp(0, 1).mul(n2.y.mul(0.50).add(0.80)).clamp(0, 1).toVar();
    const edge = smoothstep(-0.35, 0.55, e.add(n3.x.sub(0.5).mul(1.5)).add(n2.w.sub(0.5).mul(0.5))).toVar(), mud = sf.z.mul(edge.oneMinus()).toVar();
    const vl = sf.x.mul(smoothstep(0.1, 0.7, e)).toVar(), beside = where(edge.greaterThan(SEEN), () => { const v = wild(p, nMap, sf.w, { stones: max(verge(sf.y), vl), lane: vl, share: edge }); return [vec4(v.a, v.rel), v.b]; }, nMap, sf, vl), vg = { a: beside[0].xyz, rel: beside[0].w, b: beside[1] };
    const berm = smoothstep(0.62, 0.18, e.abs()).add(smoothstep(0.34, 0.10, x.add(wob).abs()).mul(0.6)).mul(n2.x.add(0.35)).clamp(0, 1).toVar();
    const mudW = smoothstep(0.30, 0.75, mud.add(n3.y.sub(0.5).mul(0.5))).toVar(), road = edge.oneMinus().toVar();
    const kp = lines.mul(mudW.oneMinus()).mul(road).toVar(), kl = lines.oneMinus().mul(berm.mul(0.75).oneMinus()).mul(mudW.oneMinus()).mul(road).toVar(), kn = berm.mul(lines.oneMinus()).mul(mudW.oneMinus()).mul(road).toVar(), km = mudW.mul(road).toVar(), pk = layer(0, p, 2.3, true, kp), lo = layer(1, p, 2.0, true, kl), sn = layer(2, p, 1.7, false, kn), mu = layer(3, p, 2.6, false, max(km, mud.sub(0.2)));
    const wp = hblend(kp, pk.a.w, 0.5), wl = hblend(kl, lo.a.w, 0.6), wn = hblend(kn, sn.a.w, 0.7), wm = hblend(km, mu.a.w, 0.4), wv = hblend(edge, vg.b.w, 0.3), t = wp.add(wl).add(wn).add(wm).add(wv).max(1e-3);
    const grey = (c: N, k: number, tint: N) => mix(c, lum(c).mul(tint), k);
    const cp = grey(pk.a.xyz, 0.66, vec3(1.03, 1.0, 0.94)).mul(1.46), cl = grey(lo.a.xyz, 0.52, vec3(1.02, 0.99, 0.93)).mul(0.86), cn = grey(sn.a.xyz, 0.70, vec3(1.02, 1.0, 0.94)).mul(1.35), cm = mu.a.xyz.mul(vec3(0.80, 0.70, 0.58)).mul(0.85);
    const damp = smoothstep(0.38, 0.78, n4.x.add(n1.z.mul(0.25))).mul(0.40).mul(road).toVar();
    // Dark between the stones and grains, or it would look like cast concrete
    const wr = wp.add(wl).add(wn).add(wm), rel = pk.a.w.mul(wp).add(lo.a.w.mul(wl)).add(sn.a.w.mul(wn)).add(mu.a.w.mul(wm)).div(wp.mul(MEAN[0]).add(wl.mul(MEAN[1])).add(wn.mul(MEAN[2])).add(wm.mul(MEAN[3])).max(1e-3)).toVar(), shade = mix(float(1), hollow(rel), wr.div(t)).toVar();
    let c: N = cp.mul(wp).add(cl.mul(wl)).add(cn.mul(wn)).add(cm.mul(wm)).mul(hollow(rel)).add(vg.a.mul(wv)).div(t); const b = pk.b.mul(wp).add(lo.b.mul(wl)).add(sn.b.mul(wn)).add(mu.b.mul(wm)).add(vg.b.mul(wv)).div(t).toVar();
    c = c.mul(mix(float(1), n4.y.mul(0.35).add(0.83).mul(n2.z.mul(0.28).add(0.86)).mul(damp.oneMinus()), road)); // beside the road exactly as the hills are, or the seam between the two shows
    // Standing water in the lowest parts of the muddy sections
    const pud = smoothstep(0.71, 0.87, n3.z.mul(0.62).add(n1.y.mul(0.30)).add(mu.a.w.oneMinus().mul(0.20)).add(lines.mul(0.10))).mul(smoothstep(0.25, 0.6, mud)).toVar();
    // Morning damp gives the swept lines a sheen against the sky
    const rough = mix(mix(b.z.mul(0.30).add(0.66), mix(float(0.40), float(0.52), mudW), mudW.mul(0.8).add(damp.mul(1.1)).add(lines.mul(0.28)).min(1)), float(0.10), pud);
    finish(m, { color: mix(c, vec3(0.030, 0.026, 0.020), pud.mul(0.85)), normal: nrm(mix(nMap, vec3(0, 1, 0), pud.mul(0.8)), b, /* seen along the ground bumps hide one another; taken in full they would look like waves on water */ smoothstep(0, 0.17, cameraPosition.sub(positionWorld).normalize().y).mul(0.6).add(0.4).mul(pud.oneMinus()).mul(mix(float(1.45), float(2.0), wn.div(t))).mul(mix(float(1), n2.y.mul(0.35).add(0.16), mudW)).mul(road).add(edge.mul(0.9))), rough, ao: mix(b.w.mul(shade.min(1)), float(1), pud), low: mix(mix(vg.rel, rel, wr.div(t)), float(1), pud) }, p, carShade(positionWorld), max(mix(lines.mul(0.42).add(damp.mul(0.5)).add(0.26), float(0.42), mudW), pud.mul(0.8)));
  }
  /** Lay the road of a stage, in place of the one before. `over`: another material than gravel. */
  lay(d: StripData, over: THREE.Material | null = null, circuit = false): void {
    this.strip?.dispose();
    const geo = new THREE.BufferGeometry(), { idx, parts } = roadRanges(d, circuit);
    geo.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3)); geo.setAttribute('road', new THREE.BufferAttribute(d.road, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.strip = new Pieces(geo, over ?? this.material, parts, 620, circuit); this.strip.mesh.renderOrder = 1; this.strip.mesh.receiveShadow = true; this.group.add(this.strip.mesh);
  }
  update(cam: THREE.Vector3, view: THREE.Frustum): void { this.strip?.update(cam, view); }
}
export { cameraPosition, vec3 };
