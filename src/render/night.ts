import * as THREE from 'three/webgpu';
import { WORLD } from '../game/layout.ts';
import { noiseAt } from './ground.ts';
import { heightAt, mapUV, type N, U } from './shared.ts';
import { LAYER_NEAR, softEdge, softness } from './sky.ts';
import type { Lamp } from './roadside.ts';
import { attribute, cameraPosition, cameraViewMatrix, float, Fn, If, lightViewPosition, mix, normalize, positionGeometry, positionWorld, smoothstep, texture, uv, varying, vec3, vec4 } from './tsl.ts';

const WARM = [1.0, 0.63, 0.30], COOL = [0.92, 0.96, 1.0], SIZE = 1024, REACH: Record<Lamp['kind'], number> = { street: 21, flood: 40 };
/** All lamps beside the road as one light: a map says for every two metres how bright it is, from where, and how warm. However many lamps there are, it costs one look into the map. */
class Field extends THREE.Light { readonly soft = true; constructor(readonly map: THREE.DataTexture) { super(0xffffff, 1); } }
const Analytic = (THREE as unknown as { AnalyticLightNode: new (l: THREE.Light) => { light: Field; colorNode: N; setupDirect(b: unknown): unknown } }).AnalyticLightNode;
class FieldNode extends Analytic {
  setupDirect(): unknown {
    const p = positionWorld, s = texture(this.light.map, mapUV(p.xz)).toVar(), way = s.xy.sub(0.5).mul(2).mul(24), h: N = Fn(() => { const y = float(0).toVar(); If(s.z.greaterThan(0), () => { y.assign(p.y.sub(heightAt(p.xz))); }); /* most of a stage lies far from any lamp */ return y; })().toVar(), up = float(4.7).sub(h).max(0.35), dir = normalize(vec3(way.x, up, way.y));
    return { lightDirection: cameraViewMatrix.mul(vec4(dir, 0)).xyz.normalize(), lightColor: this.colorNode.mul(s.z.mul(s.z)).mul(mix(vec3(...COOL as [number, number, number]), vec3(...WARM as [number, number, number]), s.w)).mul(smoothstep(11, 4.5, h)) };
  }
}
/** What the lit road ahead throws back into the forest, and what the tail lamps throw behind the car. One soft light without a shadow of its own: without it the night would be a bright hole in black. */
class Spill extends THREE.Light { readonly soft = true; }
class SpillNode extends Analytic {
  setupDirect(): unknown {
    const q = U.carInv.mul(vec4(positionWorld, 1)).xyz.toVar(), red = smoothstep(-0.9, -1.7, q.z).toVar(), way = mix(vec3(0, 0.5, 13), vec3(0, 0.75, -2.15), red).sub(q).toVar(), d2 = way.dot(way).toVar();
    return { lightDirection: cameraViewMatrix.mul(vec4(U.carNow.mul(vec4(way, 0)).xyz, 0)).xyz.normalize(), lightColor: mix(this.colorNode.mul(vec3(1, 0.86, 0.66)).div(d2.add(60)), vec3(1, 0.05, 0.02).mul(U.brake.mul(2.6).add(0.55)).mul(U.beam).div(d2.add(0.9)), red) };
  }
}
/**
 * The car's lamps. They sit so low that their light only grazes the road, and by the book the road would stay black beside glaring grass.
 * Eyes make up for that; here the light arrives a little more from above than it really does.
 */
class Head extends THREE.SpotLight {}
const Spot = (THREE as unknown as { SpotLightNode: new (l: THREE.Light) => { setupDirect(b: unknown): { lightColor: N; lightDirection: N } } }).SpotLightNode;
class HeadNode extends Spot {
  /** From the place in the world, which every material hands over anyway. three.js would send the place before the camera as well, and needles are full: a card promises 16 parcels from corner to pixel, and that was the 17th. */
  getLightVector(): N { return lightViewPosition((this as unknown as { light: THREE.Light }).light).sub(cameraViewMatrix.mul(vec4(positionWorld, 1)).xyz); }
  setupDirect(b: unknown): { lightColor: N; lightDirection: N } { const d = super.setupDirect(b), up = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz; d.lightDirection = normalize(d.lightDirection.add(up.mul(0.22)));
    // Another car right in front would be a white patch: eyes and cameras close up when something bright fills them
    if ((b as { material?: THREE.Material }).material?.userData.mate) d.lightColor = d.lightColor.mul(this.getLightVector().length().div(55).min(1).pow(1.8)); return d; } }
let known = false;

/** The beam of a rally car's lamps as a picture: a long narrow core, a wide spread to the sides, less light the closer the road is, almost none above the trees. */
function beamPicture(): THREE.DataTexture {
  const n = 256, d = new Uint8Array(n * n * 4), half = Math.tan(BEAM); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = Math.atan(((i + 0.5) / n * 2 - 1) * half) * 57.3, y = Math.atan(((j + 0.5) / n * 2 - 1) * half) * 57.3 + DIP, g = (v: number, s: number) => Math.exp(-((v / s) ** 2)), low = y < 0 ? (1 + (-y / 2.2) ** 1.45) ** -1 : 1, high = y > 0 ? Math.exp(-((y / 8.5) ** 1.6)) : 1;
    const rim = Math.max(0, Math.min(1, (45 - Math.hypot(x, y)) / 24)), v = (0.72 * g(x, 10) + 0.27 * g(x, 26) + 0.14 * g(x, 48)) * low * high * rim * rim * (3 - 2 * rim) * (1 + 0.05 * Math.sin(x * 1.9) * Math.sin(y * 2.7 + 1)), k = (j * n + i) * 4, q = Math.round(255 * Math.min(1, v) ** (1 / 2.2)); d[k] = q; d[k + 1] = q; d[k + 2] = q; d[k + 3] = 255;
  } const t = new THREE.DataTexture(d as never, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** Half opening of the beam (radians), and how far it is tilted down (degrees). */
const BEAM = 0.80, DIP = 1.3; /** Strength of the light the road throws back. */ const SPILL = 1600;

/** Night: no sun, no sky light, only the car's own lamps, lamps beside the road, and stars. */
export class Night {
  readonly head = new Head(new THREE.Color(1, 0.91, 0.77), 0, 340, BEAM, 0.35, 1.6); private field: Field; private spill = new Spill(0xffffff, 0); readonly halos = new THREE.Group(); on = false; private aim = new THREE.Vector3(); private nose = new THREE.Vector3(0, 0.72, 2.25);
  private spots: THREE.InstancedBufferAttribute; private halo: THREE.Mesh; private cones: THREE.Mesh;
  constructor(shadow: number) {
    const map = new THREE.DataTexture(new Uint8Array(SIZE * SIZE * 4) as never, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType); map.colorSpace = THREE.NoColorSpace; map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true; this.field = new Field(map);
    if (!known) { known = true; for (const [L, n] of [[Field, FieldNode], [Head, HeadNode], [Spill, SpillNode]] as unknown as [{ registerNode(n: unknown): void }, unknown][]) L.registerNode(n); }
    const h = this.head, s = h.shadow; h.castShadow = true; h.map = beamPicture(); s.mapSize.set(shadow, shadow); s.camera.near = 0.4; s.camera.far = 90; s.bias = -0.0012; s.normalBias = 0.05; s.radius = 2; (s as unknown as { filterNode: N }).filterNode = softEdge; s.camera.layers.set(LAYER_NEAR); h.visible = this.field.visible = this.spill.visible = false; this.halos.visible = false;
    // Glare around every lamp, seen from afar as a star of light
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); this.spots = new THREE.InstancedBufferAttribute(new Float32Array(96 * 4), 4); g.setAttribute('spot', this.spots); g.instanceCount = 0;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), a = attribute('spot', 'vec4') as N, right = vec3(cameraViewMatrix[0].x, cameraViewMatrix[1].x, cameraViewMatrix[2].x), up = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y), flood = a.w, far = a.xyz.sub(cameraPosition).length(), size = mix(float(0.9), float(1.6), flood).add(far.mul(0.012)); m.positionNode = a.xyz.add(right.mul(positionGeometry.x).add(up.mul(positionGeometry.y)).mul(size));
    const r = uv().sub(0.5).mul(2).length(), k = r.oneMinus().max(0), c = mix(vec3(...WARM as [number, number, number]), vec3(...COOL as [number, number, number]), varying(flood)); m.colorNode = vec4(c.mul(k.pow(3).mul(0.55).add(k.pow(14).mul(5))), 1); this.halo = new THREE.Mesh(g, m); this.halo.frustumCulled = false; this.halo.renderOrder = 12; this.halos.add(this.halo);
    // The air in front of the lamps: faint, thicker in the mist of the valley
    const cg = new THREE.CylinderGeometry(0.10, 3.1, 15, 24, 6, true); cg.translate(0, -7.5, 0); cg.rotateX(-Math.PI / 2 - 0.03); const cm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), v = uv().y, near = smoothstep(1.0, 5, positionWorld.sub(cameraPosition).length()); cm.colorNode = vec4(vec3(1, 0.92, 0.80).mul(v.pow(3.2)).mul(U.beam).mul(near).mul(noiseAt(positionWorld.xz.mul(0.09).add(positionWorld.y.mul(0.13)).add(U.time.mul(0.012))).x.mul(1.5).add(0.25)).mul(0.030), 1); /* the lamps show how uneven the mist is */ this.cones = new THREE.Mesh(cg, cm); this.cones.frustumCulled = false; this.cones.renderOrder = 11; this.halos.add(this.cones);
  }
  /** Size of the shadow map of the lamps. */
  sharp(size: number): void { const s = this.head.shadow; if (s.mapSize.x === size) return; s.mapSize.set(size, size); softness(s).value = s.radius / size; s.needsUpdate = true; }
  /** Add to the scene once; `set` then switches between day and night. */
  join(scene: THREE.Scene): void { scene.add(this.head, this.head.target, this.field, this.spill, this.halos); }
  set(on: boolean): void { this.on = on; this.head.visible = this.field.visible = this.spill.visible = this.halos.visible = on; if (!on) U.beam.value = 0; }
  /** Where the lamps of the car on show are: the light comes from the middle between them. */
  wear(lamps: [number, number, number][]): void { const n = lamps.length; this.nose.set(0, lamps.reduce((a, l) => a + l[1], 0) / n + 0.06, Math.max(...lamps.map(l => l[2])) + 0.16); }
  /** Works out the light of all lamps along a stage. */
  lay(lamps: Lamp[]): void {
    const d = this.field.map.image.data as unknown as Uint8Array, half = WORLD / 2, n = SIZE, sum = new Map<number, [number, number, number, number]>(); d.fill(0); for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = 128;
    for (const l of lamps) { const R = REACH[l.kind], cx = Math.floor((l.x + half) / 2), cz = Math.floor((l.z + half) / 2), r = Math.ceil(R / 2); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const x = cx + a, z = cz + b; if (x < 0 || z < 0 || x >= n || z >= n) continue; const dx = l.x - (x * 2 + 1 - half), dz = l.z - (z * 2 + 1 - half), q = Math.hypot(dx, dz); if (q > R) continue; const face = l.kind === 'flood' ? Math.max(0.12, -(dx * Math.sin(l.yaw) + dz * Math.cos(l.yaw)) / Math.max(1, q)) : 1, v = (l.kind === 'flood' ? 1.9 : 1) * 17 / (q * q + 17) * (1 - (q / R) ** 2) ** 2 * face, k = z * n + x, o = sum.get(k) ?? [0, 0, 0, 0]; o[0] += v * dx; o[1] += v * dz; o[2] += v; o[3] += l.kind === 'street' ? v : 0; sum.set(k, o); } }
    for (const [k, o] of sum) { const w = o[2] || 1, c = (v: number) => Math.max(0, Math.min(255, Math.round((v / 24 * 0.5 + 0.5) * 255))); d[k * 4] = c(o[0] / w); d[k * 4 + 1] = c(o[1] / w); d[k * 4 + 2] = Math.min(255, Math.round(Math.sqrt(Math.min(1, o[2] / 2.2)) * 255)); d[k * 4 + 3] = Math.round(o[3] / w * 255); } this.field.map.needsUpdate = true;
    const near = lamps.slice(0, 96); near.forEach((l, i) => this.spots.setXYZW(i, l.x, l.y, l.z, l.kind === 'flood' ? 1 : 0)); this.spots.needsUpdate = true; (this.halo.geometry as THREE.InstancedBufferGeometry).instanceCount = near.length;
  }
  /** How bright the lamps beside the road are, 1 as usual. The night races of the city have more light than a training lap. */ gala = 1;
  /** Follow the car. `lamps` is the exposed share of the beam, from 0 to 1. */
  update(body: THREE.Matrix4, lamps: number): void {
    if (!this.on) return; const h = this.head; h.position.copy(this.nose).applyMatrix4(body); this.aim.set(this.nose.x, this.nose.y - Math.tan(DIP / 57.3) * 20, this.nose.z + 20).applyMatrix4(body); h.target.position.copy(this.aim); h.updateMatrixWorld(true); h.target.updateMatrixWorld(true); h.intensity = lamps * 5200; this.field.intensity = 3.4 * this.gala; this.spill.intensity = lamps * SPILL; U.beam.value = lamps; this.cones.visible = lamps > 0; this.cones.position.copy(h.position); this.cones.quaternion.setFromRotationMatrix(body);
  }
}
/** What the car's lamps throw on dust, snow and fog at a place: white ahead, red behind. Not blocked by anything. Zero by day. */
export const lampLight = (p: N): N => Fn(([w]: [N]) => {
  const q = U.carInv.mul(vec4(w, 1)).xyz.toVar(), a = q.sub(vec3(0, 0.75, 2.1)).toVar(), la = a.length().max(0.3).toVar(), cone = smoothstep(0.78, 0.985, a.z.div(la)), b = q.sub(vec3(0, 0.78, -2.05)).toVar(), lb = b.length().max(0.25).toVar(), back = smoothstep(-0.1, 0.8, b.z.negate().div(lb));
  return vec3(1, 0.92, 0.80).mul(cone.mul(26).div(la.mul(la).add(14))).add(vec3(1, 0.045, 0.02).mul(back.mul(U.brake.mul(0.9).add(0.22))).div(lb.mul(lb).add(0.8))).mul(U.beam);
})(p);
