import * as THREE from 'three/webgpu';
import { setback } from '../../city/blocks.ts';
import { CELL, type Land, M as ROWS, N as COLS, X0, Z0 } from '../../city/land.ts';
import { along, type Net, type Road } from '../../city/net.ts';
import { CROSSING, relief, shore, spot } from '../../city/plan.ts';
import { noiseAt } from '../ground.ts';
import { carShade, type N, U, underglow } from '../shared.ts';
import { attribute, cameraPosition, float, floor, Fn, fract, If, mix, normalize, positionWorld, reflector, smoothstep, step, vec2, vec3, vec4 } from '../tsl.ts';
import { die } from './houses.ts';
import { air, beams, type CityMaps, plain, skyOn } from './light.ts';

/** The wet surface of a street seen from here: tar, light on it, and the town upside down in it. `L` is the lamp light, `wet` 0-1. */
export const GLOSSY = 5; /** What only the mirror sees: the same without looks of its own, for a mirror cannot see itself. */ export const MATT = 6;
export class Mirror {
  readonly node: N; readonly target: THREE.Object3D; private flat: N; readonly base: { resolutionScale: number };
  constructor(scale: number) { const R = this.node = reflector({ resolutionScale: scale, generateMipmaps: true, bounces: false }); this.base = R.reflector; this.target = R.target; this.target.rotateX(-Math.PI / 2); this.flat = R.uvNode; }
  /** Tells the camera of the player what it sees, and the one in the street what it does not. */
  tune(cam: THREE.Camera): void { cam.layers.enable(GLOSSY); const v = (this.base as unknown as { getVirtualCamera(c: THREE.Camera): THREE.Camera }).getVirtualCamera(cam); v.layers.disable(GLOSSY); v.layers.enable(MATT); }
  /** Rough tar smears lights towards the viewer, so the looks are spread upwards. `rough` 0 puddle to 1 dry. */
  look(rough: N, bump: N): N { const spread = mix(float(0.004), float(0.075), rough).toVar(), level = mix(float(0.6), float(3.1), rough).toVar(), shift = bump.mul(mix(float(0.010), float(0.05), rough)).toVar(); let s: N = vec3(0), w = 0; for (const [o, k] of [[-1, 0.5], [-0.42, 0.9], [0, 1], [0.42, 0.9], [1, 0.5]]) { s = s.add(this.node.sample(this.flat.add(shift).add(vec2(0, spread.mul(o)))).level(level).xyz.min(vec3(7)).mul(k)); w += k; } return s.div(w); }
}
/** Asphalt under lamps. Gives the finished colour of the street. */
function tar(maps: CityMaps, mirror: Mirror | null, L: N, p: N, tint: N, puddle: N): N {
  const g1 = noiseAt(p.xz.mul(0.9)).toVar(), g0 = noiseAt(vec2(p.x.mul(0.8).add(p.z.mul(0.6)), p.z.mul(0.8).sub(p.x.mul(0.6))).mul(2.13)).toVar(), g3 = noiseAt(vec2(p.x.mul(0.6).sub(p.z.mul(0.8)), p.z.mul(0.6).add(p.x.mul(0.8))).mul(1.27)).toVar(), g2 = noiseAt(p.xz.mul(0.071)).toVar(), v = cameraPosition.sub(p).toVar(), far = v.length().toVar(), look = v.div(far), f = float(1).sub(look.y.max(0)).pow(5).toVar(), grain = mix(g0.w.mul(0.42).add(g3.w.mul(0.42)).add(g1.x.mul(0.16)), float(0.5), smoothstep(9, 45, far)), rough = mix(float(0.85), float(0.10), puddle).toVar();
  const albedo = tint.mul(grain.mul(1.1).add(0.42)).mul(g2.y.mul(0.32).add(0.84)).mul(mix(float(1), float(0.55), puddle)), up = vec3(0, 1, 0), shade = carShade(p), bump = g1.yz.sub(0.5).mul(smoothstep(80, 10, far)).toVar();
  const lit: N = albedo.mul(L.mul(shade).add(skyOn(up).mul(shade)).add(beams(p, up).mul(1.5)).add(underglow(p).mul(1.6))); if (!mirror) return lit; const glossy = mirror.look(rough, bump).mul(f.mul(0.92).add(0.055)).mul(mix(float(0.62), float(1.35), puddle));
  return lit.add(glossy.mul(U.mirrors.mul(0.7).add(0.3)));
}
/** Where water stands: long patches along the kerb and in worn tracks. */
const pools = (p: N, low: N | number): N => smoothstep(0.50, 0.70, noiseAt(p.xz.mul(0.021)).x.mul(0.62).add(noiseAt(p.xz.mul(0.093)).y.mul(0.38)).add(low));

/** The land: one sheet with a fine net only where the hill is. Its map says what is street, kerb, pavement, plot or water. */
export function floorOf(land: Land, maps: CityMaps, mirror: Mirror | null): THREE.Mesh {
  const P: number[] = [], I: number[] = [], S = 64, quad = (x: number, z: number, s: number): void => { const k = P.length / 3; for (const [a, b] of [[0, 0], [s, 0], [s, s], [0, s]]) P.push(x + a, relief(x + a, z + b), z + b); I.push(k, k + 2, k + 1, k, k + 3, k + 2); };
  for (let z = Z0; z < Z0 + ROWS * CELL; z += S) for (let x = X0; x < X0 + COLS * CELL; x += S) { let hill = false; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) hill ||= relief(x + a * S / 4, z + b * S / 4) > 0; if (!hill) quad(x, z, S); else for (let a = 0; a < S; a += 4) for (let b = 0; b < S; b += 4) quad(x + a, z + b, 4); }
  const B = 5200; for (const [x, z, w, h] of [[-B, -B, 2 * B, B + Z0], [-B, Z0 + Math.ceil(ROWS * CELL / S) * S, 2 * B, B], [-B, Z0, B + X0, ROWS * CELL + S], [X0 + Math.ceil(COLS * CELL / S) * S, Z0, B, ROWS * CELL + S]]) { const k = P.length / 3; P.push(x, 0, z, x + w, 0, z, x + w, 0, z + h, x, 0, z + h); I.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const c = Fn(() => {
    const p = positionWorld.toVar(), M = maps.planAt(p.xz).toVar(), d = M.x, L = maps.lightAt(p.xz).toVar(), far = cameraPosition.sub(p).length().toVar(), up = vec3(0, 1, 0), px = far.mul(0.0012).div(cameraPosition.y.sub(p.y).abs().div(far).max(0.05)).max(0.02), out = vec3(0).toVar();
    If(M.z.lessThan(0), () => { // the bay: black water that carries the lights of the town
      const w = noiseAt(p.xz.mul(0.045).add(U.time.mul(vec2(0.010, 0.006)))).xy.add(noiseAt(p.xz.mul(0.16).sub(U.time.mul(vec2(0.014, 0.019)))).yz).sub(1).toVar(), v = normalize(cameraPosition.sub(p)), f = float(1).sub(v.y.max(0)).pow(4).mul(0.9).add(0.04); out.assign((mirror ? mirror.look(float(0.42), w.mul(1.6)) : vec3(0.05, 0.035, 0.03)).mul(f).mul(1.15).add(vec3(0.004, 0.006, 0.010)));
    }).Else(() => {
      const wear = noiseAt(p.xz.mul(0.017)).z, street = tar(maps, mirror, L, p, mix(vec3(0.088, 0.087, 0.092), vec3(0.125, 0.120, 0.118), wear), pools(p, smoothstep(-2.6, -0.2, d).mul(0.10))).toVar(), patch = smoothstep(0.02, 0.0, noiseAt(p.xz.mul(0.0061).add(0.3)).w.sub(0.5).abs().sub(0.012)); street.mulAssign(patch.mul(-0.25).add(1));
      If(d.greaterThan(0), () => {
        const plot = smoothstep(-0.05, 0.05, M.y), kerb = smoothstep(0.24, 0.20, d), stone = p.xz.div(0.62), joint = smoothstep(0.47, 0.5, fract(stone.x).sub(0.5).abs()).max(smoothstep(0.47, 0.5, fract(stone.y).sub(0.5).abs())).mul(smoothstep(28, 9, far)), tone = die(floor(stone)).mul(0.22).mul(smoothstep(40, 12, far)).add(0.86), slab = mix(vec3(0.235, 0.215, 0.20), vec3(0.20, 0.205, 0.215), step(0.5, noiseAt(p.xz.mul(0.0023)).x)).mul(tone).mul(joint.mul(-0.55).add(1)).mul(noiseAt(p.xz.mul(0.11)).x.mul(0.4).add(0.75));
        // The yellow line for those who cannot see, along every wide pavement
        const guide = smoothstep(px, px.negate(), d.sub(1.75).abs().sub(0.16)).mul(step(3.5, M.w)), dots = smoothstep(0.13, 0.09, fract(p.xz.mul(8)).sub(0.5).length().mul(0.3)).mul(smoothstep(12, 4, far)).mul(0.25).add(0.85), hill = smoothstep(0.6, 3, p.y), park = maps.planAt(p.xz).y.greaterThan(4), soil = mix(vec3(0.075, 0.072, 0.070), vec3(0.045, 0.062, 0.028), hill).mul(noiseAt(p.xz.mul(0.24)).x.add(0.5)); void park;
        const flat = mix(mix(mix(slab, vec3(0.62, 0.46, 0.06).mul(dots), guide), vec3(0.36, 0.35, 0.33), kerb), soil, plot), f = float(1).sub(cameraPosition.y.sub(p.y).div(far).max(0)).pow(5), wet = pools(p, 0).mul(plot.oneMinus()), shade = carShade(p), side: N = !mirror ? vec3(0) : mirror.look(mix(float(0.95), float(0.22), wet), noiseAt(p.xz.mul(0.9)).yz.sub(0.5).mul(smoothstep(60, 10, far))).mul(f.mul(0.75).add(0.03)).mul(plot.oneMinus());
        const walk = flat.mul(wet.mul(-0.35).add(1)).mul(L.mul(shade).add(skyOn(up)).add(beams(p, up).mul(1.4)).add(underglow(p))).add(side), gutter = smoothstep(0.0, 0.03, d); out.assign(mix(street, walk, gutter));
      }).Else(() => { out.assign(street.mul(smoothstep(0, -0.16, d).mul(0.4).add(0.6))); });
    }); return air(out);
  })();
  const mesh = new THREE.Mesh(g, plain(c)); mesh.name = 'floor'; if (mirror) mesh.layers.set(GLOSSY); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; return mesh;
}

/** The expressway: slabs on stilts with their own light. */
export function decks(land: Land, maps: CityMaps, mirror: Mirror | null): THREE.Mesh {
  const P: number[] = [], W: number[] = [], T: number[] = [], I: number[] = []; for (const r of land.net.roads) if (r.up) {
    const h = r.half + 0.5, cut: [number, number, number, number, number][] = [[-h, 0, 0, 1, 0], [h, 0, 0, 1, 0], [h, 0, 1, 0, 1], [h, -0.75, 1, 0, 1], [h, -0.75, 0, -1, 2], [h * 0.55, -1.5, 0, -1, 2], [h * 0.55, -1.5, 0, -1, 2], [-h * 0.55, -1.5, 0, -1, 2], [-h * 0.55, -1.5, 0, -1, 2], [-h, -0.75, 0, -1, 2], [-h, -0.75, -1, 0, 1], [-h, 0, -1, 0, 1]], step0 = 4, n = Math.max(2, Math.ceil(r.len / step0) + 1), k0 = P.length / 3; // r.id is part of the height: where two decks lie in the same place one of them wins everywhere
    for (let i = 0; i < n; i++) { const s = r.len * i / (n - 1), q = along(r, s), c = Math.cos(q.yaw), z = -Math.sin(q.yaw), lift = r.kind === 'ramp' ? 0.004 : r.name === 'Rainbow Bridge' ? 0.008 : 0.012, f = relief(q.x, q.z); for (const [d, y, nx, ny, kind] of cut) { P.push(q.x + c * d, Math.max(f - 0.3, q.y + y + lift * (y === 0 ? 1 : 0)), q.z + z * d); T.push(nx * c, ny, nx * z); W.push(d, s, r.half, kind); } }
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < cut.length; j += 2) { const a = k0 + i * cut.length + j, b = a + cut.length; I.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('way', new THREE.Float32BufferAttribute(W, 4)); g.setAttribute('face', new THREE.Float32BufferAttribute(T, 3)); g.setIndex(I);
  const c = Fn(() => {
    const w = attribute('way', 'vec4').toVar(), n = normalize(attribute('face', 'vec3')).toVar(), p = positionWorld.toVar(), out = vec3(0).toVar(), far = cameraPosition.sub(p).length();
    If(w.w.lessThan(0.5), () => { const L = deckLight(w.y, w.x), seam = smoothstep(0.10, 0.04, fract(w.y.div(28)).sub(0.5).abs().mul(28)).mul(smoothstep(90, 30, far)); out.assign(tar(maps, mirror, L, p, vec3(0.098, 0.095, 0.095), pools(p, -0.10)).mul(seam.mul(-0.5).add(1))); })
      .Else(() => { const L = maps.lightAt(p.xz), low = smoothstep(14, 3, p.y), stain = noiseAt(vec2(w.y.mul(0.05), p.y.mul(0.03))).x.mul(0.6).add(0.62); out.assign(vec3(0.30, 0.30, 0.29).mul(stain).mul(L.mul(low.mul(0.42).add(0.18)).add(skyOn(n)).add(beams(p, n)))); });
    return air(out);
  })();
  const mesh = new THREE.Mesh(g, plain(c, { side: THREE.DoubleSide })); mesh.name = 'decks'; mesh.layers.set(mirror ? GLOSSY : MATT); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; return mesh;
}
/** Sodium light on the expressway: a lamp every 36 metres. */
export const deckLight = (s: N, d: N): N => { const u = fract(s.div(36)).sub(0.5).mul(36), q = u.mul(u).add(d.mul(d).mul(0.6)); return vec3(1.0, 0.60, 0.26).mul(float(1.15).div(q.div(70).add(1)).add(0.10)); };

/** All paint on the streets: lines, stripes for those on foot, stop lines and arrows. Lies a finger's breadth above the tar. */
export function paint(net: Net, maps: CityMaps): THREE.Mesh {
  const P: number[] = [], C: number[] = [], I: number[] = [];
  /** A strip from `a` to `b` along a road, `d` to the left, `w` wide. Colour 0 white, 1 yellow. */
  const strip = (r: Road, a: number, b: number, d: number, w: number, colour: number): void => { const n = Math.max(1, Math.ceil((b - a) / 5)); let k = P.length / 3; for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; for (const e of [d + w / 2, d - w / 2]) { const q = along(r, s, e); P.push(q.x, (r.up ? q.y + 0.03 : relief(q.x, q.z) + 0.018), q.z); C.push(colour, r.up ? 1 : 0, s, e); } if (i) { I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); k += 2; } } };
  const dashes = (r: Road, a: number, b: number, d: number, on: number, off: number, colour: number): void => { for (let s = a; s + on < b; s += on + off) strip(r, s, s + on, d, 0.16, colour); };
  const quad = (x: number, z: number, yaw: number, w: number, l: number): void => { const c = Math.cos(yaw), s = Math.sin(yaw), k = P.length / 3; for (const [a, b] of [[w / 2, -l / 2], [-w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]]) { const px = x + a * c + b * s, pz = z - a * s + b * c; P.push(px, relief(px, pz) + 0.019, pz); C.push(0, 0, a, b); } I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); };
  const cross = spot(CROSSING); for (const r of net.roads) {
    if (r.up) { const a = r.kind === 'ramp' ? 6 : 1, b = r.len - a; for (const d of [-1, 1]) strip(r, a, b, d * (r.half - 0.7), 0.18, 0); if (r.kind === 'express') { dashes(r, a, b, r.half / 2 - 0.2, 6, 9, 0); dashes(r, a, b, -r.half / 2 + 0.2, 6, 9, 0); strip(r, a, b, 0.16, 0.13, 1); strip(r, a, b, -0.16, 0.13, 1); } continue; }
    const a = setback(net, r, 0) + 1, b = r.len - setback(net, r, 1) - 1; if (b - a < 12) continue; const big = (end: 0 | 1): boolean => net.nodes[end ? r.b : r.a].ends.filter(e => net.roads[e.road].kind !== 'lane').length > 2 && r.kind !== 'lane', A = big(0) ? a + 6.2 : a, B = big(1) ? b - 6.2 : b;
    if (r.kind === 'lane') { for (const d of [-1, 1]) strip(r, a, b, d * (r.half - 1.0), 0.14, 0); }
    else { for (const d of [-1, 1]) strip(r, A, B, d * (r.half - 0.55), 0.14, 0); if (r.kind === 'avenue') { strip(r, A, B, 0.17, 0.14, 1); strip(r, A, B, -0.17, 0.14, 1); for (const d of [-1, 1]) dashes(r, A + 3, B - 3, d * r.half * 0.49, 5, 5, 0); } else if (r.name.startsWith('Yamate')) strip(r, A, B, 0, 0.16, 1); else dashes(r, A + 2, B - 2, 0, 5, 5, 0); }
    for (const end of [0, 1] as const) if (big(end)) { const s0 = end ? b - 1.8 : a + 1.8, dir = end ? -1 : 1; for (let d = -r.half + 0.75; d < r.half - 0.4; d += 0.95) { const q = along(r, s0, d); quad(q.x, q.z, q.yaw, 0.47, 3.6); } const lane = along(r, s0 + dir * 3.4, -dir * r.half / 2); quad(lane.x, lane.z, lane.yaw, r.half - 0.7, 0.42); if (r.kind === 'avenue') for (const d of [0.25, 0.74]) { const q = along(r, s0 + dir * 11, -dir * r.half * d), yaw = q.yaw + (end ? 0 : Math.PI); arrow(q.x, q.z, yaw); } }
  }
  function arrow(x: number, z: number, yaw: number): void { const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, b: number): [number, number] => [x + a * c + b * s, z - a * s + b * c]; quad(...at(0, -0.9), yaw, 0.16, 3); const k = P.length / 3; for (const [a, b] of [[0.48, 0.55], [-0.48, 0.55], [0, 2.1]]) { const [px, pz] = at(a, b); P.push(px, relief(px, pz) + 0.019, pz); C.push(0, 0, a, b); } I.push(k, k + 2, k + 1); }
  // The scramble: stripes in all directions, also straight across the middle
  for (const [yaw, l] of [[Math.PI / 4 + 0.05, 30], [-Math.PI / 4 + 0.05, 30]] as const) for (let u = -l / 2; u <= l / 2; u += 0.95) { const c = Math.cos(yaw), s = Math.sin(yaw); quad(cross[0] + u * c, cross[1] - u * s, yaw, 0.47, 4.4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('ink', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const ink = attribute('ink', 'vec4'), p = positionWorld, wear = noiseAt(p.xz.mul(0.62)).x.mul(0.6).add(noiseAt(p.xz.mul(0.07)).y.mul(0.4)), colour = mix(vec3(0.60, 0.60, 0.58), vec3(0.62, 0.40, 0.05), ink.x), L = mix(maps.lightAt(p.xz), deckLight(ink.z, ink.w), ink.y), up = vec3(0, 1, 0), v = cameraPosition.sub(p), far = v.length(), f = float(1).sub(v.y.div(far).max(0)).pow(5), c = colour.mul(L.add(skyOn(up)).mul(carShade(p)).add(beams(p, up).mul(1.6)).add(underglow(p))).add(f.mul(0.10).mul(L.add(0.1)));
  const m = plain(c, { transparent: true, clear: true, side: THREE.DoubleSide }); m.colorNode = vec4(air(c), smoothstep(0.34, 0.50, wear).mul(0.62).add(0.10)); m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; const mesh = new THREE.Mesh(g, m); mesh.name = 'paint'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; return mesh;
}
export { shore };
