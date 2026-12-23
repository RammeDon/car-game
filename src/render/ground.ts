import * as THREE from 'three/webgpu';
import { STRIDE } from '../game/scatter.ts';
import type { GroundTextures, StripData } from './assets.ts';
import { carShade, heightAt, mapNormal, mapUV, type N, RoughMaterial, skyAt, toView, U, W } from './shared.ts';
import { attribute, cameraPosition, dFdx, dFdy, dot, float, floor, Fn, fract, max, mix, modelWorldMatrix, normalize, positionGeometry, positionWorld, reflect, smoothstep, texture, varying, vec2, vec3, vec4 } from './tsl.ts';
void STRIDE; void reflect;

let G!: GroundTextures, noise!: THREE.Texture;
export function setGround(g: GroundTextures): void { G = g; }
export function setNoise(n: THREE.Texture): void { noise = n; }
export const noiseAt = (p: N): N => texture(noise, p);

export interface Layer { a: N; b: N }
/** One ground layer. `free` breaks up the tiling by blending two random offsets. */
export function layer(i: number, p: N, scale: number, free: boolean): Layer {
  const q = p.mul(1 / scale).toVar();
  if (!free) return { a: texture(G.a, q).depth(i), b: texture(G.b, q).depth(i) };
  const k = noiseAt(p.mul(0.021 + i * 0.0017)).x.mul(9).toVar(), f = fract(k), ia = floor(k), off = (n: N) => vec2(n.mul(3.17).sin(), n.mul(7.31).sin()).mul(0.5).add(n.mul(0.37));
  const dx = dFdx(q).toVar(), dy = dFdy(q).toVar(), oa = q.add(off(ia)).toVar(), ob = q.add(off(ia.add(1))).toVar(), t = smoothstep(0.25, 0.75, f).toVar();
  const s = (tx: THREE.Texture, u: N) => texture(tx, u).depth(i).grad(dx, dy);
  return { a: mix(s(G.a, oa), s(G.a, ob), t).toVar(), b: mix(s(G.b, oa), s(G.b, ob), t).toVar() };
}
export const lum = (c: N): N => dot(c, vec3(0.299, 0.587, 0.114));
/** Weight layers by their height so stones stick out of dirt instead of cross-fading. */
export const hblend = (w: N, h: N, k = 0.45): N => max(0, w.add(h.sub(0.5).mul(k)).mul(smoothstep(0, 0.06, w)));

export interface Surface { color: N; normal: N; rough: N; ao: N }
export function finish(m: RoughMaterial, s: Surface, p: N, extraAO: N, shine: N = 0.25): void {
  m.shine = shine;
  // Right under the car even the low sun hardly gets in
  m.colorNode = vec4(s.color.mul(extraAO.mul(0.62).add(0.38)), 1); m.normalNode = toView(s.normal); m.roughnessNode = s.rough; m.metalnessNode = float(0);
  m.aoNode = s.ao.mul(skyAt(p)).mul(extraAO).mul(U.ambient); m.envMapIntensity = 1;
}
export const nrm = (base: N, d: N, k: N): N => normalize(vec3(base.x.add(d.x.sub(0.5).mul(2).mul(k)), base.y, base.z.sub(d.y.sub(0.5).mul(2).mul(k))));

/** Verge, ditch and forest floor. Shared by the terrain and the edge of the road strip. */
function wild(p: N, nMap: N, grassW: N, extra?: { stones: N; lane?: N }): { a: N; b: N; rough: N } {
  const st = layer(2, p, 2.7, false), gr = layer(4, p, 3.1, true), fo = layer(5, p, 3.4, true), big = noiseAt(p.mul(0.0061)), mid = noiseAt(p.mul(0.037));
  const steep = smoothstep(0.90, 0.72, nMap.y).toVar(), sw = max(steep.mul(0.95), extra ? extra.stones : float(0)).mul(mid.y.add(0.55).min(1)).toVar();
  const gw = grassW.mul(mid.x.mul(1.3).add(0.35)).clamp(0, 1).mul(sw.oneMinus()).toVar(), fw = gw.oneMinus().mul(sw.oneMinus()).toVar();
  const ws = hblend(sw, st.a.w), wg = hblend(gw, gr.a.w), wf = hblend(fw, fo.a.w), t = ws.add(wg).add(wf).max(1e-3);
  // Late-summer palette: tired green and straw, brown needles and moss
  const cs = mix(st.a.xyz.mul(vec3(1.0, 0.94, 0.86)).mul(1.15), /* a side road: driven gravel, greyer and lighter */ mix(st.a.xyz, lum(st.a.xyz).mul(vec3(1.0, 0.98, 0.93)), 0.6).mul(1.42), extra?.lane ?? float(0)), cg = mix(gr.a.xyz.mul(vec3(0.54, 0.60, 0.40)), lum(gr.a.xyz).mul(vec3(0.70, 0.62, 0.44)), big.y.mul(0.8)).mul(0.85), cf = mix(fo.a.xyz.mul(vec3(0.55, 0.52, 0.38)), lum(fo.a.xyz).mul(vec3(0.42, 0.52, 0.18)), smoothstep(0.45, 0.8, big.x.add(mid.z.mul(0.3)).sub(0.15))).mul(0.80);
  const a = cs.mul(ws).add(cg.mul(wg)).add(cf.mul(wf)).div(t).mul(big.z.mul(0.5).add(0.75)), b = st.b.mul(ws).add(gr.b.mul(wg)).add(fo.b.mul(wf)).div(t);
  return { a: a.toVar(), b: b.toVar(), rough: b.z.mul(0.35).add(0.62) };
}

/** Stones spilled over the road edge. The same on both sides of the seam between road strip and terrain. */
const verge = (road: N): N => smoothstep(0.0, 0.7, road).mul(0.5);

/** Rings of terrain around the camera, finer near it. Vertices read the height map. */
export class Terrain {
  readonly group = new THREE.Group(); private rings: { mesh: THREE.Mesh; cell: number; qx: number; qz: number }[] = []; private box = new THREE.Box3(); private forest: RoughMaterial; /** Where a corner of the net lies: for every material that is laid over the hills. */ private corner: N; /** Lowest and highest ground, to skip what is out of view. */ private low = -70; private high = 80;
  constructor(levels = 8, private half = 64) {
    const m = this.forest = new RoughMaterial();
    const wp = Fn(() => {
      const g = positionGeometry.toVar(), d = max(g.x.abs(), g.z.abs()).div(half), t = smoothstep(0.72, 0.94, d), odd = fract(vec2(g.x, g.z).mul(0.5)).mul(2), q = vec2(g.x, g.z).sub(odd.mul(t).mul(vec2(g.x, g.z).sign())).toVar(), cell = modelWorldMatrix[0].x;
      const w = modelWorldMatrix.mul(vec4(q.x, 0, q.y, 1)).xyz.toVar(), road = texture(W.surfTex, mapUV(w.xz)).level(cell.max(0.5).log2().add(1)).y;
      // Tuck the terrain under the road strip
      const sink = mix(smoothstep(0.30, 0.80, road), smoothstep(0.01, 0.18, road), smoothstep(0.3, 0.9, cell)).mul(cell.mul(0.24).add(0.20));
      return vec3(q.x, heightAt(w.xz).sub(sink), q.y);
    });
    this.corner = wp; m.positionNode = wp();
    const p = positionWorld.xz, nMap = mapNormal(p).toVar(), sf = texture(W.surfTex, mapUV(p)).toVar(), w = wild(p, nMap, sf.w, { stones: max(verge(sf.y), sf.x), lane: sf.x }), cav = texture(W.normalTex, mapUV(p)).z;
    finish(m, { color: w.a, normal: nrm(nMap, w.b, float(0.9)), rough: w.rough, ao: w.b.w.mul(cav.mul(0.9).add(0.55).min(1)) }, p, carShade(positionWorld));
    // Quarters, so the part behind the camera is skipped
    for (let l = 0; l < levels; l++) for (const [qx, qz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const mesh = new THREE.Mesh(this.ring(l === 0 ? 0 : half / 2 - 3, qx, qz), m), cell = 0.25 * 2 ** l; mesh.scale.set(cell, 1, cell); mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; this.group.add(mesh); this.rings.push({ mesh, cell, qx, qz });
    }
  }
  /** Cover the hills with another material, null for the forest floor. `low`, `high`: how far they reach. */
  wear(m: RoughMaterial | null, low = -70, high = 80): void { if (m && !m.positionNode) m.positionNode = this.corner(); for (const r of this.rings) r.mesh.material = m ?? this.forest; this.low = low; this.high = high; }
  private ring(hole: number, qx: number, qz: number): THREE.BufferGeometry {
    const h = this.half, n = 2 * h + 1, pos = new Float32Array(n * n * 3), idx: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { pos[(j * n + i) * 3] = i - h; pos[(j * n + i) * 3 + 2] = j - h; }
    for (let j = qz * h; j < h + qz * h; j++) for (let i = qx * h; i < h + qx * h; i++) { if (hole && Math.abs(i - h + 0.5) < hole && Math.abs(j - h + 0.5) < hole) continue; const a = j * n + i; if ((i + j) & 1) idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); else idx.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); return g;
  }
  update(cam: THREE.Vector3, view: THREE.Frustum): void { const h = this.half; for (const { mesh, cell, qx, qz } of this.rings) { const s = cell * 2, x = Math.round(cam.x / s) * s, z = Math.round(cam.z / s) * s; mesh.position.set(x, 0, z); this.box.min.set(x + (qx - 1) * h * cell, this.low, z + (qz - 1) * h * cell); this.box.max.set(x + qx * h * cell, this.high, z + qz * h * cell); mesh.visible = view.intersectsBox(this.box); } }
}

/** The road itself, with coordinates along and across, so wheel lines, loose ridges and puddles stay sharp. */
export class Road {
  readonly group = new THREE.Group(); private parts: { mesh: THREE.Mesh; c: THREE.Vector3; r: number }[] = [];
  readonly material = new RoughMaterial(); private ball = new THREE.Sphere();
  constructor() {
    const m = this.material, r = varying(attribute('road', 'vec4')), p = positionWorld.xz, s = r.x, x = r.y, w = r.w, e = r.z.abs().sub(w).toVar();
    const sf = texture(W.surfTex, mapUV(p)).toVar(), nMap = mapNormal(p).toVar(), n1 = noiseAt(vec2(s.mul(0.013), x.mul(0.55))), n2 = noiseAt(vec2(s.mul(0.045), x.mul(1.9))), n3 = noiseAt(p.mul(0.09)), n4 = noiseAt(p.mul(0.011));
    const wob = n1.x.sub(0.5).mul(0.35).add(n1.w.sub(0.5).mul(0.15)).toVar();
    const g = (c: number, wd: number) => x.sub(c).add(wob).div(wd).pow(2).pow(1.6).negate().exp();
    // Wheel lines swept clean by traffic, streaky along the road
    const lines = g(0.80, 0.50).add(g(-0.80, 0.50)).add(g(0, 1.55).mul(0.32)).clamp(0, 1).mul(n2.y.mul(0.50).add(0.80)).clamp(0, 1).toVar();
    const edge = smoothstep(-0.35, 0.55, e.add(n3.x.sub(0.5).mul(1.5)).add(n2.w.sub(0.5).mul(0.5))).toVar(), mud = sf.z.mul(edge.oneMinus()).toVar();
    const pk = layer(0, p, 2.3, true), lo = layer(1, p, 2.0, true), sn = layer(2, p, 1.7, false), mu = layer(3, p, 2.6, false), vl = sf.x.mul(smoothstep(0.1, 0.7, e)).toVar(), vg = wild(p, nMap, sf.w, { stones: max(verge(sf.y), vl), lane: vl });
    const berm = smoothstep(0.62, 0.18, e.abs()).add(smoothstep(0.34, 0.10, x.add(wob).abs()).mul(0.6)).mul(n2.x.add(0.35)).clamp(0, 1).toVar();
    const mudW = smoothstep(0.30, 0.75, mud.add(n3.y.sub(0.5).mul(0.5))).toVar(), road = edge.oneMinus().toVar();
    const wp = hblend(lines.mul(mudW.oneMinus()).mul(road), pk.a.w, 0.5), wl = hblend(lines.oneMinus().mul(berm.mul(0.75).oneMinus()).mul(mudW.oneMinus()).mul(road), lo.a.w, 0.6), wn = hblend(berm.mul(lines.oneMinus()).mul(mudW.oneMinus()).mul(road), sn.a.w, 0.7), wm = hblend(mudW.mul(road), mu.a.w, 0.4), wv = hblend(edge, vg.b.w, 0.3), t = wp.add(wl).add(wn).add(wm).add(wv).max(1e-3);
    const grey = (c: N, k: number, tint: N) => mix(c, lum(c).mul(tint), k);
    const cp = grey(pk.a.xyz, 0.80, vec3(1.0, 1.0, 0.98)).mul(1.52), cl = grey(lo.a.xyz, 0.55, vec3(1.02, 0.99, 0.94)).mul(0.86), cn = grey(sn.a.xyz, 0.70, vec3(1.02, 1.0, 0.94)).mul(1.35), cm = mu.a.xyz.mul(vec3(0.80, 0.70, 0.58)).mul(0.85);
    const damp = smoothstep(0.38, 0.78, n4.x.add(n1.z.mul(0.25))).mul(0.40).mul(road).toVar();
    let c: N = cp.mul(wp).add(cl.mul(wl)).add(cn.mul(wn)).add(cm.mul(wm)).add(vg.a.mul(wv)).div(t); const b = pk.b.mul(wp).add(lo.b.mul(wl)).add(sn.b.mul(wn)).add(mu.b.mul(wm)).add(vg.b.mul(wv)).div(t).toVar();
    c = c.mul(n4.y.mul(0.35).add(0.83)).mul(n2.z.mul(0.28).add(0.86)).mul(damp.oneMinus());
    // Standing water in the lowest parts of the muddy sections
    const pud = smoothstep(0.71, 0.87, n3.z.mul(0.62).add(n1.y.mul(0.30)).add(mu.a.w.oneMinus().mul(0.20)).add(lines.mul(0.10))).mul(smoothstep(0.25, 0.6, mud)).toVar();
    // Morning damp gives the swept lines a sheen against the sky
    const rough = mix(mix(b.z.mul(0.30).add(0.66), mix(float(0.40), float(0.52), mudW), mudW.mul(0.8).add(damp.mul(1.1)).add(lines.mul(0.28)).min(1)), float(0.10), pud);
    finish(m, { color: mix(c, vec3(0.030, 0.026, 0.020), pud.mul(0.85)), normal: nrm(mix(nMap, vec3(0, 1, 0), pud.mul(0.8)), b, pud.oneMinus().mul(mix(float(1.45), float(2.0), wn.div(t))).mul(mix(float(1), n2.y.mul(0.35).add(0.16), mudW))), rough, ao: mix(b.w, float(1), pud) }, p, carShade(positionWorld), max(mix(lines.mul(0.42).add(damp.mul(0.5)).add(0.26), float(0.42), mudW), pud.mul(0.8)));
  }
  /** Lay the road of a stage, in place of the one before. `over`: another material than gravel. */
  lay(d: StripData, over: THREE.Material | null = null): void {
    for (const q of this.parts) { this.group.remove(q.mesh); q.mesh.geometry.dispose(); } this.parts.length = 0; const m = over ?? this.material, { nA, nS } = d, seg = 128;
    for (let j0 = 0; j0 < nS - 1; j0 += seg) {
      const j1 = Math.min(nS - 1, j0 + seg), rows = j1 - j0 + 1, a = j0 * nA, z = (j1 + 1) * nA, geo = new THREE.BufferGeometry(), idx: number[] = [];
      geo.setAttribute('position', new THREE.BufferAttribute(d.pos.slice(a * 3, z * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(d.nor.slice(a * 3, z * 3), 3)); geo.setAttribute('road', new THREE.BufferAttribute(d.road.slice(a * 4, z * 4), 4));
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < nA - 1; i++) { const q = j * nA + i; idx.push(q, q + nA, q + 1, q + 1, q + nA, q + nA + 1); }
      geo.setIndex(idx); geo.computeBoundingSphere(); const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 1; mesh.receiveShadow = true; this.group.add(mesh); this.parts.push({ mesh, c: geo.boundingSphere!.center, r: geo.boundingSphere!.radius });
    }
  }
  update(cam: THREE.Vector3, view: THREE.Frustum): void { for (const q of this.parts) { this.ball.set(q.c, q.r); q.mesh.visible = q.c.distanceTo(cam) - q.r < 620 && view.intersectsSphere(this.ball); } }
}
export { cameraPosition, vec3 };
