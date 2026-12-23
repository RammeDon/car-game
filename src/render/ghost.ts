import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pose } from '../game/telemetry.ts';
import type { VehicleParams } from '../physics/vehicle.ts';
import { loadGLB, tex } from './assets.ts';
import { INSIDE, OTHER } from './carmodel.ts';
import { type CarShape, loadShape } from './carshape.ts';
import { dither, type N, U } from './shared.ts';
import { cameraPosition, float, luminance, mix, mrt, normalize, normalWorld, positionWorld, smoothstep, texture, uniform, uv, vec3, vec4, vertexColor } from './tsl.ts';

/** What of a car the ghost consists of: its outside, without glass, crew and small parts, and of the inside only what shows through the windows. */
const SHOWN = new Set(['paint', 'black_gloss', 'black_plastic', 'flap', 'lens', 'lens_red', 'lens_orange']), EXTRA = new Set(['cage', 'seat_shell', 'helmetL', 'helmetR', 'exhaust']), SMALL = /_in$|mesh|pin|screw|seal|louvre|wiper|tray|floor|^pod|plate/, WHEEL = new Set(['tyre', 'rim']);
const outside = (name: string, material: string): boolean => EXTRA.has(name) || SHOWN.has(material) && !INSIDE.has(name) && !OTHER.has(name) && !SMALL.test(name);

/**
 * The best run so far, as a pale car of light. It has no weight and no shadow, one can drive through it, and it makes way where it would
 * block the view. Its holes are punched pixel by pixel and smoothed over time, so that nothing behind it needs sorting.
 */
export class Ghost {
  readonly root = new THREE.Group(); private hubs: THREE.Group[] = []; private spin = 0; private shape: CarShape | null = null; private p: VehicleParams | null = null; private want = ''; private livery: THREE.Texture | null = null; private near = 0;
  private now = uniform(new THREE.Matrix4()); private inv = uniform(new THREE.Matrix4()); private prev = uniform(new THREE.Matrix4()); private strength = uniform(0); private glow = uniform(new THREE.Color(0.3, 0.6, 1)); private brake = uniform(0);
  constructor() { this.root.visible = false; }
  get loaded(): string { return this.shape?.id ?? ''; }
  /** `color`: the neon of the car, linear. */
  async load(id: string, p: VehicleParams, color: THREE.Color): Promise<void> {
    if (this.want === id) return; this.want = id; const [shape, m, livery] = await Promise.all([loadShape(id), loadGLB(`car/${id}.glb`), tex(`car/${id}.webp`, true, false)]); if (this.want !== id) { livery.dispose(); return; } this.clear(); this.want = id; this.shape = shape; this.p = p; this.livery = livery; this.glow.value.copy(color);
    const plain = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const q = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); return q; }, parts: THREE.BufferGeometry[] = [], flat: THREE.BufferGeometry[] = [], wheel: THREE.BufferGeometry[] = [];
    for (const [n, q] of m) if (WHEEL.has(n)) wheel.push(plain(q.geometry)); else { const mat = (q.material as THREE.Material).name; if (outside(n, mat)) (mat === 'paint' ? parts : flat).push(plain(q.geometry)); }
    const body = new THREE.Group(); body.position.set(0, (p.ride ?? 0) - p.cgHeight, p.wheelbase * (1 - p.frontWeight) - p.wheelbase / 2); const add = (g: THREE.BufferGeometry[], paint: boolean, to: THREE.Object3D) => { if (!g.length) return; const o = new THREE.Mesh(mergeGeometries(g, false)!, this.material(paint)); o.frustumCulled = false; o.renderOrder = 4; to.add(o); }; add(parts, true, body); add(flat, false, body); this.root.add(body);
    for (let i = 0; i < 4; i++) { const h = new THREE.Group(), t = new THREE.Group(); if (i % 2) t.rotation.y = Math.PI; h.add(t); add(wheel, false, t); this.root.add(h); this.hubs.push(h); }
  }
  private clear(): void { this.root.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); this.root.clear(); this.hubs = []; this.livery?.dispose(); this.livery = null; this.shape = null; }
  private material(paint: boolean): THREE.Material {
    const m = new THREE.MeshBasicNodeMaterial({ fog: false }), look = normalize(cameraPosition.sub(positionWorld)), edge = float(1).sub(normalWorld.dot(look).abs()).pow(2.2).toVar(), light = U.haze.mul(U.ambient).mul(normalWorld.y.mul(0.35).add(0.65)), c = paint ? texture(this.livery!, uv()).xyz : vec3(0.05);
    // Rims of light, a hint of the paint inside
    m.colorNode = vec4(mix(mix(vec3(luminance(c)), c, 0.65).mul(light).mul(0.65), this.glow.mul(U.haze.mul(U.ambient).mul(0.8).add(0.05)), 0.36).add(this.glow.mul(edge).mul(U.haze.mul(U.ambient).mul(1.6).add(0.10))).mul(vertexColor().x.mul(0.5).add(0.5)), 1);
    // Away close to the lens, thinner on the faces than along the edges
    const close = smoothstep(1.6, 5.5, positionWorld.sub(cameraPosition).length()), share = mix(float(0.62), float(0.98), edge).mul(close).mul(this.strength); m.opacityNode = share.greaterThan(dither()).select(float(1), float(0)); m.alphaTest = 0.5;
    const a = U.viewProj.mul(vec4(positionWorld, 1)) as N, b = U.prevViewProj.mul(this.prev.mul(this.inv).mul(vec4(positionWorld, 1))) as N; (m as unknown as { mrtNode: N }).mrtNode = mrt({ velocity: vec4(a.xy.div(a.w).sub(b.xy.div(b.w)), 0, 1) }); return m;
  }
  /** `me`: the player's car. `show` false hides it, for instance after its finish. */
  update(q: Pose | null, me: THREE.Vector3, dt: number, show: boolean): void {
    const S = this.shape, p = this.p; if (!q || !S || !p) { this.root.visible = false; this.near = 0; return; } const r = this.root, d = Math.hypot(q.x - me.x, q.y - me.y, q.z - me.z); this.near += ((show ? Math.max(0.22, Math.min(1, (d - 1.5) / 6)) : 0) - this.near) * Math.min(1, dt * 5); this.strength.value = this.near; r.visible = this.near > 0.01; if (!r.visible) return;
    this.prev.value.copy(r.matrixWorld); r.position.set(q.x, q.y, q.z); r.quaternion.set(q.qx, q.qy, q.qz, q.qw); this.spin = (this.spin + q.kmh / 3.6 / S.tyreRadius * dt) % (Math.PI * 2); const a = p.wheelbase * (1 - p.frontWeight), b = p.wheelbase * p.frontWeight, y = S.tyreRadius - p.cgHeight - 0.015;
    this.hubs.forEach((h, i) => { const f = i < 2; h.position.set((i % 2 ? -0.5 : 0.5) * (f ? p.trackF : p.trackR), y + q.comp[i], f ? a : -b); h.rotation.set(0, f ? q.steer : 0, 0); h.rotateX(this.spin); }); r.updateMatrixWorld(true); this.now.value.copy(r.matrixWorld); this.inv.value.copy(r.matrixWorld).invert(); this.brake.value = q.brake;
  }
}
