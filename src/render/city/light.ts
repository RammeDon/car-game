import * as THREE from 'three/webgpu';
import type { Town } from '../../city/blocks.ts';
import { CELL, type Land, M, N, X0, Z0 } from '../../city/land.ts';
import { shore } from '../../city/plan.ts';
import { noiseAt } from '../ground.ts';
import { common, dither, type N as Node, U } from '../shared.ts';
import { cameraPosition, float, Fn, mix, normalize, positionWorld, smoothstep, texture, varying, vec2, vec3, vec4 } from '../tsl.ts';

/** Colours of the night: the air over the roofs, the sky above, and what the town throws up against the clouds. */
export const AIR = common(new THREE.Vector3(0.050, 0.034, 0.041)), ZENITH = common(new THREE.Vector3(0.010, 0.008, 0.014)), GLOW = common(new THREE.Vector3(0.115, 0.066, 0.052));
/** Metres until a third of the picture is left. */ export const FAR = common(780);
/** Kept as the square root of the light over this. */ const MOST = 3.2;

/** What the city knows of every two metres of its ground: distances for the streets, and the light that falls on them. */
export class CityMaps {
  /** x metres to the tarmac, y metres behind the pavement, z metres inside the shore, w a slow noise. */ readonly plan: THREE.DataTexture; /** Light on the ground, root of a share of MOST. */ readonly light: THREE.DataTexture; /** The lamps themselves, as the bodywork of a car mirrors them. */ readonly lamps: THREE.DataTexture; private lit: Float32Array;
  constructor(land: Land, town: Town, colours: (pic: number) => [number, number, number]) {
    const n = N * M, H = THREE.DataUtils.toHalfFloat, plan = new Uint16Array(n * 4), roads = land.net.roads; for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < N; i++, k++) { const d = land.road[k], w = land.near[k] < 0 ? 3 : roads[land.near[k]].walk, x = X0 + i * CELL, z = Z0 + j * CELL; plan[k * 4] = H(d); plan[k * 4 + 1] = H(d - w); plan[k * 4 + 2] = H(z > -860 ? 60 : Math.max(-60, Math.min(60, shore(x, z)))); plan[k * 4 + 3] = H(w); }
    this.plan = this.make(plan, THREE.HalfFloatType);
    const L = this.lit = new Float32Array(n * 3), P = new Float32Array(n * 3), splat = (x: number, z: number, r: number, c: readonly number[], power: number, dx = 0, dz = 0): void => { const ci = (x - X0) / CELL, cj = (z - Z0) / CELL, R = Math.ceil(r / CELL), r2 = r * r; for (let j = Math.max(0, Math.floor(cj - R)); j <= Math.min(M - 1, cj + R); j++) for (let i = Math.max(0, Math.floor(ci - R)); i <= Math.min(N - 1, ci + R); i++) { const ax = (i - ci) * CELL, az = (j - cj) * CELL, q = (ax * ax + az * az) / r2; if (q >= 1) continue; const side = dx || dz ? Math.max(0, 0.35 + (ax * dx + az * dz) / (Math.sqrt(ax * ax + az * az) + 1.5)) : 1, e = power * (1 - q) * (1 - q) / (1 + q * 9) * side, k = (j * N + i) * 3; L[k] += c[0] * e; L[k + 1] += c[1] * e; L[k + 2] += c[2] * e; } };
    const dot = (x: number, z: number, c: readonly number[], p: number): void => { const i = Math.round((x - X0) / CELL), j = Math.round((z - Z0) / CELL); for (const [a, b, w] of [[0, 0, 1], [1, 0, 0.4], [-1, 0, 0.4], [0, 1, 0.4], [0, -1, 0.4]]) { const k = ((j + b) * N + i + a) * 3; if (k >= 0 && k < n * 3) for (let q = 0; q < 3; q++) P[k + q] += c[q] * p * w; } };
    for (const q of town.posts) { const hx = q.x + Math.sin(q.yaw) * q.arm, hz = q.z + Math.cos(q.yaw) * q.arm; if (!q.deck) splat(hx, hz, q.h * 2.9, q.glow, 1.25); dot(hx, hz, q.glow, 1); }
    for (const b of town.blocks) if (b.shop) { const d = b.hz + 1, c = b.seed < 0.5 ? [1, 0.93, 0.80] : b.seed < 0.8 ? [0.86, 0.95, 1] : [1, 0.75, 0.5]; splat(b.x + Math.sin(b.yaw) * d, b.z + Math.cos(b.yaw) * d, 7 + b.hx * 0.7, c, 0.55, Math.sin(b.yaw), Math.cos(b.yaw)); }
    for (const s of town.signs) { const c = colours(s.pic), low = Math.max(0.15, 1.25 - s.y / 26), big = Math.sqrt(s.w * s.h), nx = Math.sin(s.yaw), nz = Math.cos(s.yaw); splat(s.x, s.z, 7 + big * 1.9, c, 0.13 * big * low * s.power, s.out ? 0 : nx, s.out ? 0 : nz); dot(s.x + nx * 2, s.z + nz * 2, c, 0.35 * low); }
    for (const v of town.things) if (v.kind === 'vending') splat(v.x + Math.sin(v.yaw), v.z + Math.cos(v.yaw), 5, [0.8, 0.95, 1], 0.7, Math.sin(v.yaw), Math.cos(v.yaw));
    for (const d of town.dens) splat(d.x, d.z, 16, [0.25, 1, 0.35], 1.6);
    const pack = (a: Float32Array, most: number): Uint8Array => { const o = new Uint8Array(n * 4); for (let k = 0; k < n; k++) { for (let q = 0; q < 3; q++) o[k * 4 + q] = Math.min(255, Math.round(255 * Math.sqrt(Math.min(1, a[k * 3 + q] / most)))); o[k * 4 + 3] = 255; } return o; }; this.light = this.make(pack(L, MOST), THREE.UnsignedByteType); this.lamps = this.make(pack(P, 1.4), THREE.UnsignedByteType);
  }
  private make(a: Uint16Array | Uint8Array, type: THREE.TextureDataType): THREE.DataTexture { const t = new THREE.DataTexture(a as never, N, M, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t; }
  /** How bright it is somewhere, for the car. */
  bright(x: number, z: number): [number, number, number] { const i = Math.max(0, Math.min(N - 1, Math.round((x - X0) / CELL))), j = Math.max(0, Math.min(M - 1, Math.round((z - Z0) / CELL))), k = (j * N + i) * 3; return [this.lit[k], this.lit[k + 1], this.lit[k + 2]]; }
  static uv(xz: Node): Node { return xz.sub(vec2(X0 - CELL / 2, Z0 - CELL / 2)).div(vec2(N * CELL, M * CELL)); }
  planAt(xz: Node): Node { return texture(this.plan, CityMaps.uv(xz)).level(0); }
  lightAt(xz: Node): Node { const c = texture(this.light, CityMaps.uv(xz)).level(0).xyz; return c.mul(c).mul(MOST); }
  /** What a polished surface at `p` sees of the lamps in the direction `d`: they hang in a sheet some eight metres up. */
  lampsSeen(p: Node, d: Node): Node { const up = d.y.max(0.02), t = float(8.2).div(up), q = p.xz.add(d.xz.mul(t)), c = texture(this.lamps, CityMaps.uv(q)).level(0).xyz; return c.mul(c).mul(smoothstep(0.05, 0.22, d.y)).mul(smoothstep(170, 60, t)); }
}

/** Light of the sky on a surface that faces `n`: the clouds glow over the whole town. */
export const skyOn = (n: Node): Node => mix(GLOW.mul(0.42), AIR.mul(1.0).add(ZENITH), n.y.mul(0.5).add(0.5)).mul(0.85);
/** The air between here and there. What shines far away is veiled by the brown light of the town. */
export const air = (c: Node, k: Node | number = 1): Node => { const v = positionWorld.sub(cameraPosition), l = v.length(), a = float(1).sub(l.div(FAR).mul(k as never).pow(1.25).negate().exp()), y = v.y.div(l.max(1)); return mix(c, heaven(y, null), a.clamp(0, 0.97)); };
/** Colour of the night sky by how high one looks. */
export const heaven = (y: Node, dir: Node | null): Node => { const low = smoothstep(0.42, -0.03, y).toVar(); let c: Node = mix(ZENITH, AIR, low).add(GLOW.mul(low.pow(4)).mul(0.62)); if (dir) { const u = dir.xz.div(dir.y.max(0.03).add(0.22)), a = noiseAt(u.mul(0.045).add(U.time.mul(0.0004))).x, b = noiseAt(u.mul(0.13).sub(U.time.mul(0.0007))).y, cloud = smoothstep(0.38, 0.78, a.mul(0.68).add(b.mul(0.32))); c = c.add(mix(GLOW.mul(0.40), AIR.mul(0.55), smoothstep(0, 0.55, y)).mul(cloud).mul(smoothstep(-0.01, 0.16, y))); } return c; };
/** The lamps of the car on whatever is in front of it: two beams with a sharp upper edge, and the red of its tail. `n`: which way the surface faces. */
export const beams = (p: Node, n: Node): Node => Fn(([w, m]: [Node, Node]) => {
  const q = U.carInv.mul(vec4(w, 1)).xyz.toVar(), f = U.carInv.mul(vec4(m, 0)).xyz, one = (x: number): Node => { const a = q.sub(vec3(x, 0.66, 1.9)).toVar(), l = a.length().max(0.6), z = a.z.max(0.01), wide = a.x.div(z.mul(0.30).add(0.35)), high = a.y.div(z), face = f.dot(a.div(l).negate()).mul(1.4).add(f.y.abs().mul(0.5)).clamp(0, 1); return wide.mul(wide).negate().exp().mul(smoothstep(0.035, -0.012, high).mul(0.94).add(0.06)).mul(smoothstep(0.1, 2.4, a.z)).mul(z.mul(-0.042).exp()).mul(face); };
  const b = q.sub(vec3(0, 0.7, -2.1)), l2 = b.dot(b), red = smoothstep(0.35, -0.5, b.z).mul(U.brake.mul(1.5).add(0.26)).div(l2.mul(0.75).add(0.8)); return vec3(1, 0.95, 0.86).mul(one(0.62).add(one(-0.62))).mul(0.72).mul(U.beam).add(vec3(1, 0.035, 0.018).mul(red).mul(0.75));
})(p, n);
/** Flat paint that takes nothing but its own colour and the air. */
export function plain(c: Node, more: Partial<{ side: THREE.Side; transparent: boolean; add: boolean; test: Node; clear: boolean }> = {}): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ fog: false, side: more.side ?? THREE.FrontSide, transparent: !!(more.transparent || more.add), depthWrite: !(more.transparent || more.add), blending: more.add ? THREE.AdditiveBlending : THREE.NormalBlending }); m.colorNode = more.clear ? c : vec4(c, 1); if (more.test) { m.opacityNode = more.test; m.alphaTest = 0.5; } return m;
}
/** A number that belongs to a whole instance. Mixed between corners it would be a hair off, and every die cast with it would fall differently from pixel to pixel. */
export const flat = (n: Node): Node => { const v = varying(n) as Node; v.setInterpolation('flat', 'first'); return v; };
export const eye = (): Node => normalize(cameraPosition.sub(positionWorld));
export { dither };
