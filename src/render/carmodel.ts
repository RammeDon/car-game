import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mirrorLight } from './mirror.ts';
import type { Vehicle } from '../physics/vehicle.ts';
import type { CarShape } from './carshape.ts';
import { loadGLB, type SkyInfo, tex } from './assets.ts';
import { type Land, LANDS } from './lands.ts';
import { noiseAt } from './ground.ts';
import { carMRT, type N, noMotionMRT, toView, U } from './shared.ts';
import { LAYER_CAR } from './sky.ts';
import { abs, cameraPosition, float, frontFacing, max, mix, normalize, normalWorld, pmremTexture, positionGeometry, positionWorld, reflect, smoothstep, texture, uniform, uv, vec2, vec3, vec4, vertexColor } from './tsl.ts';

const HUB = ['tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms'], SPIN = new Set(['tyre', 'rim', 'nuts', 'disc', 'disc_holes']), STEER = ['steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons'], ARM = ['arm_upper', 'arm_fore', 'glove'];
export const INSIDE = new Set(['lining', 'door_cards', 'sills_top', 'dash', 'gauge_face', 'gauge_box', 'trip_face', 'console', 'switches', 'toggles', 'red_bits', 'levers', 'knobs', 'pedals', 'tub', 'int_mirror_body', 'int_mirror', 'seat_shell', 'seat_pad', 'seat_rails', 'belts', 'cage', 'notes', 'suitL', 'suitR', 'bootsL', 'bootsR', 'helmetL', 'helmetR', 'visorL', 'visorR', 'dials', 'dial_rims', 'dial_needles', 'door_shell', 'door_bits', 'door_pocket', 'door_strap', 'cage_pads', 'spare_tyre', 'spare_rim', 'spare_straps', 'sunstrip_in', 'headL', 'headR', 'head_trimL', 'head_trimR', 'head_metalL', 'head_metalR', 'head_padL', 'head_padR', 'head_collarL', 'head_collarR', 'hans', 'hans_pads', 'belt_metal', 'belt_box', 'belt_turn', 'badges', 'glovesR', 'notes_rings', 'notes_pen']);

/** Parts that move or belong to the hands: they are handled on their own. */
export const OTHER = new Set([...HUB, ...STEER, ...ARM]);
const CABIN = new Set(['carbon', 'cage', 'suit', 'glove', 'dash', 'lining', 'fabric', 'suede', 'yellow', 'harness', 'white']);

/**
 * Light from the surroundings, turned into the car's own frame. Diffuse light, metallic base and lacquer each ask for
 * their own direction and sharpness through the build context, so the lacquer mirrors the trees while the base stays soft.
 */
class Surroundings extends (THREE as unknown as { TempNode: new (type: string) => any }).TempNode {
  constructor(private env: THREE.Texture, private gain: N) { super('vec3'); }
  /** A scene may bring its own surroundings: the garage does. The shader is built for each scene on its own. */
  setup(b: { scene?: THREE.Scene; context: { getUV(n: unknown, b: unknown): N; getTextureLevel(n: unknown): N } }): N { const hall = b.scene?.userData.hall as { map: THREE.Texture; gain: N } | undefined, look = pmremTexture(hall?.map ?? CarModel.sky ?? this.env, U.carInv.mul(vec4(b.context.getUV(this, b), 0)).xyz, b.context.getTextureLevel(this)), l = look.mul(this.gain); if (!hall) CarModel.looks.add(look as unknown as { value: THREE.Texture }); return hall ? l.mul(hall.gain) : l.add(vec3(0.036, 0.033, 0.029).mul(U.beam).mul(this.gain)); /* at night: what the lit road ahead throws back */ }
}

/** What the car reflects: sky above a wall of trees with a gap along the road, gravel below. */
function reflectionMap(sky: SkyInfo, imp: THREE.Texture, land: Land): THREE.DataTexture {
  const w = 1024, h = 512, src = sky.texture.image.data as unknown as Float32Array, sw = sky.texture.image.width, sh = sky.texture.image.height, sc = src.length / (sw * sh), out = new Float32Array(w * h * 4), c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true })!; let seed = 5; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const im = imp.image as ImageBitmap, el = (y: number) => (0.5 - y / h) * Math.PI;
  for (const [n, d0, d1] of [[260, 40, 90], [170, 16, 40], [70, 8, 16]]) for (let i = 0; i < n * land.mirror.trees; i++) {
    const az = R() * 2 * Math.PI, dist = d0 + (d1 - d0) * R(), gap = Math.abs(Math.sin(az - Math.PI / 2)) ; // the road runs along the car's Z axis
    if (Math.abs(dist * Math.cos(az)) < 5.5 && gap > 0.2) continue;
    const row = Math.floor(R() * 6), H = row < 3 ? 15 : 12, top = Math.atan((H - 1) / dist), bot = Math.atan(-1 / dist), y0 = (0.5 - top / Math.PI) * h, y1 = (0.5 - bot / Math.PI) * h, ph = y1 - y0, pw = Math.max(ph * 0.5 , Math.atan(H * 0.25 / dist) / Math.PI * w * 0.5), x = az / (2 * Math.PI) * w, br = 0.20 + 0.30 * dist / 90;
    g.filter = `brightness(${br})`; for (const o of [-w, 0, w]) g.drawImage(im, Math.floor(R() * 8) * 256, row * 512, 256, 512, x - pw / 2 + o, y0, pw, ph);
  }
  const px = g.getImageData(0, 0, w, h).data, hz = sky.haze;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, s = (Math.min(sh - 1, Math.floor(y / h * sh)) * sw + Math.floor(x / w * sw)) * sc, a = px[i + 3] / 255, e = el(y);
    for (let k = 0; k < 3; k++) { const H = [hz.r, hz.g, hz.b][k]; let v = src[s + k]; if (e < 0.0) v = H * land.mirror.ground[k] * (0.55 + 0.45 * Math.min(1, -e * 2.5)); const t = (px[i + k] / 255) ** 2.2 * H * 0.85 + H * 0.02; out[i + k] = v * (1 - a) + t * a; } out[i + 3] = 1;
  }
  const t = new THREE.DataTexture(out as never, w, h, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class CarModel {
  constructor(readonly shape: CarShape) {}
  readonly root = new THREE.Group(); readonly body = new THREE.Group();
  private hubs: { pivot: THREE.Group; spin: THREE.Group; side: number }[] = []; private wheel = new THREE.Group(); private arms: { upper: THREE.Object3D; fore: THREE.Object3D; glove: THREE.Object3D; side: number }[] = []; private driverHead: THREE.Object3D[] = []; private pods: THREE.Object3D[] = [];
  private gauge!: CanvasRenderingContext2D; private gaugeTex!: THREE.CanvasTexture; private trip!: CanvasRenderingContext2D; private tripTex!: THREE.CanvasTexture; private gaugeClock = 0; private envAngle = 0;
  /** Car origin: on the ground, midway between the axles. The physics origin is the centre of gravity. */
  private offset = new THREE.Vector3(); private envM = U.carInv; private steerShown = 0;

  /** Centres of the four rear lamps, in the space of `body`. */
  readonly tailLamps: THREE.Vector3[] = [];
  private findLamps(g: THREE.BufferGeometry): void {
    const p = g.attributes.position, order = Array.from({ length: p.count }, (_, i) => i).sort((a, b) => p.getX(a) - p.getX(b)); let box = new THREE.Box3(), last = -1e9; const done = () => { if (!box.isEmpty()) this.tailLamps.push(box.getCenter(new THREE.Vector3())); box = new THREE.Box3(); };
    for (const i of order) { const x = p.getX(i); if (x - last > 0.05) done(); last = x; box.expandByPoint(new THREE.Vector3(x, p.getY(i), p.getZ(i))); } done();
  }
  async load(renderer: THREE.WebGPURenderer, sky: SkyInfo, imp: THREE.Texture, car: Vehicle, land: Land): Promise<void> {
    const [m, livery] = await Promise.all([loadGLB(`car/${this.shape.id}.glb`), tex(`car/${this.shape.id}.webp`, true, false)]); livery.flipY = false; livery.anisotropy = 16;
    const p = car.p; this.livery = livery; this.offset.set(0, -p.cgHeight, p.wheelbase * (1 - p.frontWeight) - p.wheelbase / 2);
    const env = CarModel.around(renderer, sky, imp, land);
    const mats = this.materials(livery, env); this.root.add(this.body); this.body.position.copy(this.offset);
    // Static parts are merged per material to keep draw calls low
    const groups = new Map<string, THREE.BufferGeometry[]>();
    for (const [name, mesh] of m) {
      if (HUB.includes(name) || STEER.includes(name) || ARM.includes(name)) continue; const mat = name.startsWith('exhaust') ? 'pipe' : (mesh.material as THREE.Material).name, solo = /^(helmet|visor|head)\w*L$/.test(name) ? 'headL' : name.startsWith('pod_') ? 'pod' : '', key = `${INSIDE.has(name) ? 'in' : 'out'}|${mat}|${solo}`; let l = groups.get(key); if (!l) groups.set(key, l = []); l.push(mesh.geometry);
    }
    for (const [key, list] of groups) {
      const [where, mat, solo] = key.split('|'), g = mergeGeometries(list, false)!, mesh = new THREE.Mesh(g, mats[mat] ?? mats.black_plastic); mesh.name = key; if (mat === 'emit_brake') this.findLamps(g); mesh.receiveShadow = true; mesh.frustumCulled = false;
      if (!mat.startsWith('glass') && !mat.startsWith('lens')) { mesh.castShadow = where === 'out' || ['cage', 'fabric', 'carbon', 'helmet', 'suit', 'lining'].includes(mat); mesh.layers.enable(LAYER_CAR); } else mesh.renderOrder = 5;
      this.body.add(mesh); if (solo === 'pod') this.pods.push(mesh); else if (solo) this.driverHead.push(mesh);
    }
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? 1 : -1, pivot = new THREE.Group(), spin = new THREE.Group(), fixed = new THREE.Group(); pivot.add(spin, fixed); if (side < 0) fixed.scale.x = -1; const turn = new THREE.Group(); if (side < 0) turn.rotation.y = Math.PI; spin.add(turn);
      const by = new Map<string, THREE.BufferGeometry[]>(); for (const n of HUB) { const q = m.get(n); if (!q) continue; const k = n === 'disc' ? `s|disc${i}` : (SPIN.has(n) ? 's|' : 'f|') + (q.material as THREE.Material).name; let l = by.get(k); if (!l) by.set(k, l = []); l.push(q.geometry); }
      for (const [k, l] of by) { const mesh = new THREE.Mesh(mergeGeometries(l, false)!, mats[k.slice(2) + '_w'] ?? mats[k.slice(2)]); mesh.castShadow = true; mesh.receiveShadow = true; mesh.layers.enable(LAYER_CAR); mesh.frustumCulled = false; (k[0] === 's' ? turn : fixed).add(mesh); }
      this.root.add(pivot); this.hubs.push({ pivot, spin, side });
    }
    for (const n of STEER) { const q = m.get(n)!, mesh = new THREE.Mesh(q.geometry, mats[(q.material as THREE.Material).name]); mesh.frustumCulled = false; this.wheel.add(mesh); }
    const holder = new THREE.Group(); holder.position.set(...this.shape.steering.at); holder.rotation.x = this.shape.steering.tilt; holder.add(this.wheel); this.body.add(holder);
    for (const side of [1, -1]) { const a = ARM.map(n => { const q = m.get(n)!, mesh = new THREE.Mesh(q.geometry, mats[(q.material as THREE.Material).name]); mesh.frustumCulled = false; mesh.receiveShadow = true; this.body.add(mesh); return mesh; }); this.arms.push({ upper: a[0], fore: a[1], glove: a[2], side }); }
  }

  private materials(livery: THREE.Texture, env: THREE.Texture): Record<string, THREE.Material> {
    const S = this.shape, L = U.carInv.mul(vec4(positionWorld, 1)).xyz, vc = vertexColor(), mrtN = carMRT();
    // Reflections turn with the car, so the gap in the trees stays along the road
    const surroundings = (gain: N = float(1)): N => new Surroundings(env, gain);
    // Dirt: thrown up behind the wheels and along the sills, settling on flat surfaces, caked at the tail
    const n1 = noiseAt(vec2(L.x.add(L.z), L.y).mul(0.55)), n2 = noiseAt(vec2(L.z.sub(L.x.mul(0.7)), L.y.mul(1.2)).mul(2.6)), arch = (z: number) => smoothstep(0.62, 0.30, vec2(L.z.sub(z), L.y.sub(0.80)).length()).mul(smoothstep(0.5, 0.75, L.x.abs()));
    const low = smoothstep(0.78, 0.20, L.y).add(arch(S.arches.front - 0.22).mul(0.9)).add(arch(S.arches.rear - 0.28).mul(1.1)).add(smoothstep(0.48 - S.length / 2, -0.02 - S.length / 2, L.z).mul(0.75)).add(smoothstep(0.55, 1, normalWorld.y).mul(0.30));
    const amount = U.dirt.mul(low.mul(1.25).add(0.10)).toVar(), dirt = smoothstep(0.30, 0.95, amount.mul(n1.x.mul(0.9).add(0.45)).add(n2.y.mul(amount).mul(0.45))).mul(0.93).toVar(), mud = mix(vec3(0.255, 0.215, 0.160), vec3(0.130, 0.103, 0.072), U.wet).mul(U.salt.oneMinus()).add(vec3(0.30, 0.305, 0.31).mul(U.salt)).mul(n2.x.mul(0.5).add(0.75));
    const M: Record<string, any> = {};
    const std = (name: string, col: N, rough: N, metal = 0, o: { dirt?: number; side?: THREE.Side; coat?: number; emissive?: N } = {}) => {
      const m = o.coat ? new THREE.MeshPhysicalNodeMaterial({ side: o.side ?? THREE.FrontSide }) : new THREE.MeshStandardNodeMaterial({ side: o.side ?? THREE.FrontSide }), k = dirt.mul(o.dirt ?? 1);
      m.colorNode = vec4(mix(col, mud, k), 1); m.roughnessNode = mix(typeof rough === 'number' ? float(rough) : rough, float(0.93), k); m.metalnessNode = float(metal).mul(k.oneMinus()); m.aoNode = (CABIN.has(name) ? vc.x.mul(0.72).add(0.26) : vc.x.mul(0.86).add(0.14)).mul(U.ambient); m.envNode = surroundings(); (m as { mrtNode: N }).mrtNode = mrtN;
      if (o.coat) { (m as THREE.MeshPhysicalNodeMaterial).clearcoatNode = float(o.coat).mul(k.oneMinus()); (m as THREE.MeshPhysicalNodeMaterial).clearcoatRoughnessNode = mix(float(0.035), float(0.5), dirt.add(amount.mul(0.12)).min(1)); }
      if (o.emissive) m.emissiveNode = o.emissive.mul(k.mul(0.8).oneMinus());
      if (CABIN.has(name)) { // Fabric, flock and worn paint: fine grain, scuffs, and road dust on everything that faces up
        const smooth = name === 'cage', G = positionGeometry, gp = vec2(G.x.add(G.z.mul(0.7)), G.y.sub(G.z.mul(0.6))).toVar(), wv = mix(noiseAt(gp.mul(5.3)), noiseAt(gp.yx.mul(17.9)), 0.5), big = noiseAt(vec2(G.z.add(G.y.mul(0.4)), G.x.sub(G.y.mul(0.8))).mul(1.7)), settled = smoothstep(0.35, 0.95, normalWorld.y).mul(big.x.mul(0.9).add(0.15)).mul(U.dirt.mul(0.7).add(0.30)).clamp(0, 0.6), worn = smoothstep(0.68, 0.82, big.y.mul(0.5).add(wv.x.mul(0.5))).mul(0.25);
        m.colorNode = vec4(mix(mix(smooth ? col : col.mul(wv.x.mul(0.45).add(0.78)), vec3(0.16, 0.155, 0.15), worn.mul(0.35)), vec3(0.150, 0.128, 0.098), settled), 1); m.normalNode = toView(normalize(normalWorld.add(vec3(wv.x.sub(0.5), wv.y.sub(0.5), wv.z.sub(0.5)).mul(smooth ? 0.03 : 0.38)))); m.envNode = surroundings(float(smooth ? 0.8 : name === 'suit' ? 1.15 : 1.6));
      }
      M[name] = m; return m;
    };
    const lt = texture(livery, uv()), lv = vec4(lt.xyz, lt.w.sub(0.25).div(0.75).clamp(0, 1)).toVar(), facing = abs(normalWorld.dot(normalize(cameraPosition.sub(positionWorld))));
    // Metallic base under lacquer: darker and deeper at glancing angles; stickers stay flat colour
    std('paint', lv.xyz.mul(mix(float(1), float(1.05), lv.w)).mul(mix(float(1), facing.mul(0.75).add(0.55), lv.w)), mix(float(0.42), float(0.30), lv.w), 0, { coat: 1 }); // Metallic base: most of what you see is the surroundings, coloured by the pigment
    M.paint.metalnessNode = lv.w.mul(0.78).mul(dirt.oneMinus()); M.paint.envNode = surroundings();
    std('black_plastic', vec3(0.016), 0.62); std('black_gloss', vec3(0.014), 0.20, 0, { coat: 0.6, side: THREE.DoubleSide }); std('rubber', vec3(0.021, 0.020, 0.019), 0.88, 0, { side: THREE.FrontSide }); std('gold', vec3(0.62, 0.40, 0.13), 0.34, 0.95); std('steel', vec3(0.40, 0.40, 0.41), 0.36, 1, { side: THREE.DoubleSide }); std('alu', vec3(0.68, 0.68, 0.70), 0.40, 1); std('red', vec3(0.46, 0.022, 0.016), 0.48); std('chrome', vec3(0.86, 0.87, 0.88), 0.10, 1, { dirt: 0, side: THREE.DoubleSide }); const ml = mirrorLight(L); std('mirror', vec3(0.9).mul(ml.on.mul(0.94).oneMinus()), 0.13, 1, { dirt: 0.3, emissive: ml.light });
    std('flap', vec3(0.20, 0.013, 0.011), 0.7, 0, { side: THREE.DoubleSide }); std('lamp_black', vec3(0.02), 0.35, 0, { dirt: 0, side: THREE.DoubleSide }); std('carbon', vec3(0.036, 0.036, 0.038), 0.42, 0, { dirt: 0, side: THREE.DoubleSide }); std('dash', vec3(0.032, 0.031, 0.030), 0.95, 0, { dirt: 0 }); std('lining', vec3(0.052, 0.053, 0.056), 0.92, 0, { dirt: 0, side: THREE.DoubleSide }); std('fabric', vec3(0.036), 0.95, 0, { dirt: 0, side: THREE.DoubleSide }); std('harness', vec3(0.42, 0.02, 0.018), 0.8, 0, { dirt: 0, side: THREE.DoubleSide }); std('cage', vec3(0.085, 0.088, 0.096), 0.58, 0, { dirt: 0 }); std('suede', vec3(0.018), 0.96, 0, { dirt: 0 }); std('yellow', vec3(0.75, 0.62, 0.03), 0.6, 0, { dirt: 0 });
    // The folds are in the shape of the sleeves; the cloth only adds weave and slight fading. Gloves have a red cuff band and paler fingertips
    const PG = positionGeometry, fade = noiseAt(vec2(PG.x.add(PG.y).mul(2.3), PG.z.mul(1.1))).x; std('suit', vec3(0.021, 0.031, 0.088).mul(fade.mul(0.6).add(0.70)), 0.94, 0, { dirt: 0 });
    std('glove', mix(mix(vec3(0.040, 0.041, 0.045), vec3(0.115, 0.112, 0.108), smoothstep(0.010, 0.024, PG.z)), vec3(0.36, 0.028, 0.022), smoothstep(-0.124, -0.121, PG.z).mul(smoothstep(-0.104, -0.107, PG.z))), 0.80, 0, { dirt: 0 }); (std('helmet', lv.xyz, mix(float(0.88), float(0.18), lv.w), 0, { dirt: 0, coat: 1 }) as THREE.MeshPhysicalNodeMaterial).clearcoatNode = lv.w; /* cloth, skin and paper are dull */ std('white', vec3(0.72), 0.7, 0, { dirt: 0 });
    // Tyres pick up the road colour on the tread, wheels get dusty
    const tr = uv().y, tyreDust = smoothstep(0.70, 0.95, tr).mul(0.55).add(0.28).mul(U.dirt.mul(0.8).add(0.35)).min(0.9); const tw = std('rubber_w', mix(vec3(0.020, 0.019, 0.018), mud.mul(0.85), tyreDust.mul(n2.x.mul(0.6).add(0.55)).min(1)), 0.90, 0, { dirt: 0 }); void tw; const gd = U.dirt.mul(n2.x.mul(0.6).add(0.45)).min(0.85); std('gold_w', mix(vec3(0.62, 0.40, 0.13), mud, gd), mix(float(0.34), float(0.9), gd), 0.9, { dirt: 0 }); for (const [k, q] of Object.entries(S.materials)) { std(k, vec3(...q.color), q.roughness, q.metalness); std(`${k}_w`, mix(vec3(...q.color), mud, gd), mix(float(q.roughness), float(0.9), gd), q.metalness, { dirt: 0 }); }
    std('emit_head', vec3(1), 0.3, 0, { dirt: 0, emissive: vec3(1, 0.96, 0.86).mul(U.lamps.mul(9)) }); std('emit_tail', vec3(0.35, 0.01, 0.008), 0.35, 0, { dirt: 0, emissive: vec3(1, 0.030, 0.012).mul(U.lamps.mul(1.5)) }); std('emit_brake', vec3(0.35, 0.01, 0.008), 0.35, 0, { dirt: 0, emissive: vec3(1, 0.055, 0.025).mul(U.brake.mul(17)) });
    // Metal that starts to glow: dark red first, then orange
    const ember = (h: N): N => mix(vec3(1, 0.018, 0.002), vec3(1, 0.20, 0.022), h.pow(1.4)).mul(h.pow(1.35)).mul(2.3), hub = positionGeometry.yz.length(), spots = noiseAt(positionGeometry.yz.mul(2.6)).x, ring = smoothstep(0.070, 0.112, hub).mul(smoothstep(0.158, 0.138, hub).mul(0.55).add(0.45)).mul(spots.mul(0.75).add(0.55)); /* hottest where the pads run, uneven, cool at the hub */ for (let i = 0; i < 4; i++) { const q = std(`disc${i}`, vec3(0.30, 0.295, 0.29), 0.38, 0.9, { dirt: 0.25, side: THREE.DoubleSide }); q.emissiveNode = ember(this.heat[i].mul(ring.min(1.15)).clamp(0, 1)); }
    const pipe = std('pipe', vec3(0.30, 0.285, 0.27), 0.42, 1, { side: THREE.DoubleSide }), tip = S.tailpipes[0]; pipe.emissiveNode = ember(this.heat[4].mul(smoothstep(0.36, 0.02, L.z.sub(tip[2]).abs())).mul(noiseAt(vec2(L.x, L.z).mul(2.1)).x.mul(0.35).add(0.75)).clamp(0, 1)).mul(0.8); // only its end
    const glass = (name: string, tint: N, alpha: number, o: { inside?: number; dirt?: number } = {}) => {
      const m = new THREE.MeshStandardNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }), nv = normalWorld, f = float(1).sub(abs(nv.dot(normalize(cameraPosition.sub(positionWorld))))).pow(5).mul(0.96).add(0.04), k = dirt.mul(o.dirt ?? 0.6).add(amount.mul(0.10)).min(0.8);
      // Seen from inside the glass is nearly clear
      const out = frontFacing.select(float(1), float(0.12)); m.colorNode = vec4(mix(tint, mud, k), max(f.mul(out), float(alpha).mul(out.mul(0.75).add(0.25)), k.mul(0.75))); m.roughnessNode = mix(float(0.03), float(0.9), k); m.metalnessNode = float(0); m.envNode = surroundings(out); m.aoNode = U.ambient; (m as { mrtNode: N }).mrtNode = noMotionMRT(); /* what is behind the glass keeps its own motion */ M[name] = m; return m;
    };
    glass('glass', vec3(0.004), 0.42); const gf = glass('glass_front', vec3(0.006), 0.10, { dirt: 0.5 });
    // Windscreen: two clean fans left by the wipers, fine arcs inside them, dust and dried drops everywhere else
    const fan = (w: number[]): N => vec2(L.x.sub(w[0]), L.y.sub(w[1]).mul(1.12)).length(), fa = fan(S.wipers[0]), fb = fan(S.wipers[1]), clean = (f: N, r: number): N => smoothstep(r + 0.01, r - 0.01, f), wiped = max(clean(fa, S.wipers[0][2]), clean(fb, S.wipers[1][2])), arcs = noiseAt(vec2(fa.min(fb).mul(5.5), 0.37)).x, drops = smoothstep(0.66, 0.80, noiseAt(vec2(L.x, L.y).mul(2.3)).y), film = noiseAt(vec2(L.x, L.y).mul(0.9)).x;
    const soil = mix(film.mul(0.26).add(0.10).add(drops.mul(0.30)), smoothstep(0.50, 0.85, arcs).mul(0.050).add(drops.mul(0.10)).add(0.012), wiped).mul(U.dirt.mul(1.6).add(0.35)).min(0.75), gc = gf.colorNode as N;
    gf.colorNode = vec4(mix(gc.xyz, mud, soil.div(gc.w.add(soil).max(0.001))), gc.w.add(soil).min(0.85)); gf.emissiveNode = U.haze.mul(vec3(0.62, 0.56, 0.47)).mul(soil.div(gc.w.add(soil).max(0.001))).mul(0.42); glass('lens', vec3(0.02), 0.10); const lr = glass('lens_red', vec3(0.16, 0.003, 0.003), 0.55); lr.emissiveNode = vec3(1, 0.012, 0.006).mul(U.brake.mul(0.10).add(U.lamps.mul(0.022))); glass('lens_orange', vec3(0.8, 0.22, 0.02), 0.7);
    const screen = (name: string, w: number, h: number): CanvasRenderingContext2D => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = std(name, vec3(0.01), 0.25, 0, { dirt: 0 }); m.emissiveNode = texture(t, vec2(uv().x, uv().y.oneMinus())).xyz.mul(1.1); if (name === 'gauge') this.gaugeTex = t; else this.tripTex = t; return c.getContext('2d')!; };
    this.gauge = screen('gauge', 512, 256); this.trip = screen('trip', 256, 96); void toView; return M;
  }

  private livery: THREE.Texture | null = null; private static env: { sky: SkyInfo; map: THREE.Texture } | null = null;
  /** What cars mirror right now. */ static get sky(): THREE.Texture | undefined { return this.env?.map; }
  /** The lookups into the surroundings in every car material, to be pointed at another sky. */ static readonly looks = new Set<{ value: THREE.Texture }>();
  /** Another landscape: all cars mirror it from now on. */
  static surround(renderer: THREE.WebGPURenderer, sky: SkyInfo, imp: THREE.Texture, land: Land): void { const was = this.env?.map; this.env = null; const map = this.around(renderer, sky, imp, land); for (const q of this.looks) q.value = map; was?.dispose(); }
  /** What all cars reflect under one sky. */
  private static around(renderer: THREE.WebGPURenderer, sky: SkyInfo, imp: THREE.Texture, land: Land = LANDS.forest): THREE.Texture { if (this.env?.sky !== sky) { const m = reflectionMap(sky, imp, land); this.env = { sky, map: (new THREE.PMREMGenerator(renderer as never) as unknown as { fromEquirectangular(t: THREE.Texture): THREE.RenderTarget }).fromEquirectangular(m).texture }; m.dispose(); } return this.env.map; }
  /** Takes the car off the graphics card. */
  dispose(): void { this.root.removeFromParent(); this.root.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const q of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) q.dispose(); }); this.livery?.dispose(); this.gaugeTex?.dispose(); this.tripTex?.dispose(); }
  setView(inside: boolean): void { for (const o of this.driverHead) o.visible = !inside; }
  /** How brightly the four discs and the tailpipe glow, 0-1. */ readonly heat = [0, 1, 2, 3, 4].map(() => uniform(0));
  setHeat(disc: number[], pipe: number): void { disc.forEach((v, i) => { this.heat[i].value = v; }); this.heat[4].value = pipe; }
  setPods(on: boolean): void { for (const o of this.pods) o.visible = on; }

  /** pose: interpolated physics state. */
  update(car: Vehicle, pos: THREE.Vector3, quat: THREE.Quaternion, comp: number[], spin: number[], dt: number, info: { distance: number; time: number }): void {
    const inv = U.carInv.value; U.carPrev.value.copy(this.body.matrixWorld); U.carPrevInv.value.copy(inv);
    this.root.position.copy(pos); this.root.quaternion.copy(quat);
    // Engine shake at low revs, transverse because the crank lies along the car
    const rpm = car.engine.rpm, shake = Math.max(0, 1 - (rpm - 900) / 2600) * 0.0009; this.body.rotation.z = Math.sin(performance.now() * 0.001 * rpm / 60 * 6.283) * shake;
    for (let i = 0; i < 4; i++) { const c = car.corners[i], w = car.wheels[i], h = this.hubs[i]; h.pivot.position.set(c.x, c.y + comp[i], c.z); h.pivot.rotation.set(0, w.steer, 0); h.pivot.rotateZ(-w.camber * h.side); h.spin.rotation.x = spin[i]; }
    this.steerShown += (car.steerAngle * 6.4 - this.steerShown) * Math.min(1, dt * 30); this.wheel.rotation.z = -0; this.wheel.rotation.set(0, 0, 0); this.wheel.rotateOnAxis(new THREE.Vector3(0, 0, 1), -this.steerShown); this.poseArms();
    this.root.updateMatrixWorld(true); U.carNow.value.copy(this.body.matrixWorld); inv.copy(this.body.matrixWorld).invert();
    U.brake.value = car.input.brake > 0.05 ? 1 : 0; this.gaugeClock -= dt; if (this.gaugeClock <= 0) { this.gaugeClock = 0.05; this.drawGauges(car, info); }
  }

  private v = Array.from({ length: 6 }, () => new THREE.Vector3()); private hub = new THREE.Vector3();
  /** Two-bone arms: shoulder fixed, hand on the rim, re-gripping past a quarter turn. */
  private poseArms(): void {
    const [S, H, E, D, P] = this.v, Q = this.shape; this.hub.set(...Q.steering.at); const a = this.steerShown;
    for (const arm of this.arms) {
      const base = arm.side > 0 ? 1.35 : -1.35; let ang = a; const lim = 1.75; ang = Math.abs(ang) > lim ? Math.sign(ang) * (lim - 0.35 * Math.sin((Math.abs(ang) - lim) * 1.6) ** 2) : ang; const th = base + ang;
      H.set(Math.sin(th) * 0.168, Math.cos(th) * 0.168, -0.012).applyAxisAngle(new THREE.Vector3(1, 0, 0), Q.steering.tilt).add(this.hub); S.set(Q.steering.at[0] + arm.side * Q.shoulder[0], Q.shoulder[1], Q.shoulder[2]); D.subVectors(H, S); const len = D.length(), u = 0.30, f = 0.285, m = Math.min(len, u + f - 0.004), k = (u * u - f * f + m * m) / (2 * m), hh = Math.sqrt(Math.max(0, u * u - k * k)); D.normalize(); P.set(arm.side * 0.55, -1, -0.1).addScaledVector(D, -P.set(arm.side * 0.55, -1, -0.1).dot(D)).normalize(); E.copy(S).addScaledVector(D, k).addScaledVector(P, hh);
      this.aim(arm.upper, S, E); this.aim(arm.fore, E, D.subVectors(H, E).setLength(Math.max(0.05, D.length() - 0.118)).add(E)); arm.glove.position.copy(H);
      // Knuckles in line with the rim, thumb towards the top, back of the hand outwards. The left hand is the right one mirrored
      const fz = new THREE.Vector3().subVectors(H, E).normalize(), fx = new THREE.Vector3(-arm.side * Math.cos(th), arm.side * Math.sin(th), 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), Q.steering.tilt); fx.addScaledVector(fz, -fx.dot(fz)).normalize(); if (arm.side > 0) fx.negate();
      arm.glove.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fx, new THREE.Vector3().crossVectors(fz, fx), fz)); arm.glove.scale.x = arm.side > 0 ? -1 : 1;
    }
  }
  private aim(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void { o.position.copy(a); const d = new THREE.Vector3().subVectors(b, a); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()); o.scale.set(1, 1, d.length() * 1.03); }

  private drawGauges(car: Vehicle, info: { distance: number; time: number }): void {
    const g = this.gauge, r = car.engine.rpm, lim = car.engine.limiter, W = 512, H = 256; g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 38; i++) { const v = i / 38 * (lim + 400), on = v < r; g.fillStyle = on ? (v > lim - 500 ? '#ff2a18' : v > lim - 1200 ? '#ffb31a' : '#e8f2ff') : '#1a222c'; g.fillRect(14 + i * 12.8, 14, 9.6, 34 + i * 0.7); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = r > lim - 400 ? '#ff5038' : '#ffffff'; g.font = '700 150px sans-serif'; g.fillText(car.gear > 0 ? String(car.gear) : car.gear < 0 ? 'R' : 'N', W / 2, 166);
    g.font = '600 64px sans-serif'; g.fillStyle = '#d6e2ee'; g.fillText(String(Math.round(Math.abs(car.speedForward) * 3.6)), 96, 150); g.font = '500 24px sans-serif'; g.fillStyle = '#7e90a2'; g.fillText('km/h', 96, 200); g.font = '600 48px sans-serif'; g.fillStyle = '#d6e2ee'; g.fillText(Math.max(0, car.engine.boost).toFixed(1), 416, 146); g.font = '500 24px sans-serif'; g.fillStyle = '#7e90a2'; g.fillText('bar', 416, 200); this.gaugeTex.needsUpdate = true;
    const t = this.trip; t.fillStyle = '#04140c'; t.fillRect(0, 0, 256, 96); t.fillStyle = '#63f0a4'; t.font = '700 44px monospace'; t.textAlign = 'right'; t.textBaseline = 'middle'; t.fillText((info.distance / 1000).toFixed(2), 244, 30); t.fillText(`${Math.floor(info.time / 60)}:${(info.time % 60).toFixed(1).padStart(4, '0')}`, 244, 72); this.tripTex.needsUpdate = true;
  }
}
