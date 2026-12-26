import * as THREE from 'three/webgpu';
import type { Thing, Wire } from '../game/roadworld.ts';
import { BASE, loadGLB, tex } from './assets.ts';
import { glow } from './roadside.ts';
import { type N, RoughMaterial, skyAt, U } from './shared.ts';
import { LAYER_NEAR } from './sky.ts';
import { attribute, cameraPosition, float, fract, max, mix, normalMap, positionLocal, positionWorld, sin, smoothstep, step, texture, uniform, uv, varyingProperty, vec2, vec3, vec4, vertexColor } from './tsl.ts';

interface Part { geometry: THREE.BufferGeometry; material: string }
interface Faces { signs: Record<string, { at: [number, number, number, number]; shape: string }>; prints: Record<string, [number, number, number, number]> }
/** One copy of a thing: which entry it has in each batch, and the shapes to use close by and far away. */
interface Copy { x: number; y: number; z: number; bounds: THREE.Sphere; near2: number; far2: number; leaveNear2: number; leaveFar2: number; level: -1 | 0 | 1; at: { batch: THREE.BatchedMesh; id: number; near: number; far: number; on: boolean }[] }
/** Metres up to which the full model is shown, and up to which any at all, for a thing one metre in size. */
const NEAR = 26, FAR = 110, PICK_STEP = 3;
/** Lands with things of their own. */ const OWN = ['midvinter', 'hellas', 'touge'];

/**
 * Everything that stands beside a closed public road: signs, barriers, parked cars, cottages, billboards. All copies of all things that share a
 * material are one draw call; each copy is left out when it is out of view and simpler when it is far away.
 */
export class RoadThings {
  readonly group = new THREE.Group(); private models = new Map<string, Part[]>(); private faces: Faces | null = null; private looks: Record<string, THREE.Material> = {}; private batches: THREE.BatchedMesh[] = []; private copies: Copy[] = []; private eye = new THREE.Vector3(1e9, 0, 0); private wireMat: THREE.Material | null = null; private lines: THREE.Mesh | null = null;
  constructor() { this.group.name = 'road things'; }
  /** Things that make a sound when one rushes past them. */ readonly posts: { x: number; z: number }[] = [];
  /** What the clock at the start shows: seconds left, 0 for none. */ readonly clock = uniform(0);
  get ready(): boolean { return this.faces !== null; }
  async load(): Promise<void> {
    if (this.faces) return; const [glb, map, relief, signs, prints, faces] = await Promise.all([loadGLB('road/things.glb'), tex('road/things.webp', true), tex('road/things_n.webp', false), tex('road/signs.webp', true, false), tex('road/prints.webp', true, false), fetch(`${BASE}road/signs.json`).then(r => r.json() as Promise<Faces>)]);
    this.take(glb); this.dress(map, relief, signs, prints, faces); this.faces = faces;
  }
  /** Things that stand in one land only come in a file of their own, see tools/blender/road/places.py. They are painted with what is there already. */
  private own = new Set<string>(); async settle(land: string): Promise<void> { if (this.own.has(land) || !OWN.includes(land)) return; this.own.add(land); await loadGLB(`road/${land}.glb`).then(g => this.take(g), (e: unknown) => { this.own.delete(land); console.warn('Nothing beside the road that only this land has', e); }); }
  private take(glb: Awaited<ReturnType<typeof loadGLB>>): void { for (const [n, m] of glb) { const k = n.split('__')[0], l = this.models.get(k) ?? []; l.push({ geometry: even(m.geometry), material: (m.material as THREE.Material).name }); this.models.set(k, l); } }
  private dress(map: THREE.Texture, relief: THREE.Texture, signs: THREE.Texture, prints: THREE.Texture, faces: Faces): void {
    const vc = vertexColor(), P = positionWorld, sky = (): N => skyAt(P.xz).mul(U.ambient);
    const std = (color: N, rough: N, ao: N = vc.x, o: { side?: THREE.Side; metal?: number; /** Mirrors the sky. */ gloss?: boolean } = {}): THREE.MeshStandardNodeMaterial => { const m = o.gloss ? new THREE.MeshStandardNodeMaterial({ side: o.side ?? THREE.FrontSide }) : Object.assign(new RoughMaterial({ side: o.side ?? THREE.FrontSide }), { shine: 1 }); m.colorNode = vec4(color, 1); m.roughnessNode = typeof rough === 'number' ? float(rough) : rough; m.metalnessNode = float(o.metal ?? 0); m.aoNode = ao.mul(0.85).add(0.15).mul(sky()); return m; };
    const base = texture(map, uv()), nt = texture(relief, uv()), bump = (m: THREE.MeshStandardNodeMaterial): THREE.MeshStandardNodeMaterial => { const d = nt.xy.sub(0.5).mul(2); m.normalNode = normalMap(vec3(d, d.dot(d).oneMinus().max(0.05).sqrt()).mul(0.5).add(0.5)); return m; };
    // `tint` is multiplied by the colour of each copy, see BatchedMesh.setColorAt
    this.looks.things = bump(std(base.xyz, nt.z)); this.looks.tint = bump(std(base.xyz, nt.z, vc.x, { gloss: true })); this.looks.sign = std(texture(signs, uv()).xyz.mul(0.80), 0.42, vc.x); this.looks.print = std(texture(prints, uv()).xyz.mul(0.80), 0.62, vc.x, { side: THREE.DoubleSide });
    // Snow on roofs, cars and logs: as white and as rough as the ground
    this.looks.snow = std(vec3(0.76, 0.81, 0.89), 0.62);
    // The arches are lit from inside at night: the cloth glows in its own colour, the prints a little less
    { const lit = (m: THREE.MeshStandardNodeMaterial, c: N): THREE.Material => { m.emissiveNode = c.mul(glow); return m; }; this.looks.archtint = lit(bump(std(base.xyz, nt.z)), base.xyz.mul(varyingProperty('vec4', 'vBatchColor').xyz).mul(vec3(1, 0.90, 0.76)).mul(0.62)); this.looks.archprint = lit(std(texture(prints, uv()).xyz.mul(0.80), 0.62, vc.x, { side: THREE.DoubleSide }), texture(prints, uv()).xyz.mul(vec3(1, 0.90, 0.76)).mul(0.40)); }
    // Reflecting foil: in the beam of the car's lamps a sign shines back to where the light comes from
    const from = positionWorld.sub(cameraPosition).length(), foil = U.beam.mul(smoothstep(140, 20, from)).mul(0.55); (this.looks.sign as THREE.MeshStandardNodeMaterial).emissiveNode = texture(signs, uv()).xyz.mul(foil);
    const glass = std(vec3(0.010, 0.012, 0.013), 0.06, vc.x, { side: THREE.DoubleSide, gloss: true }); glass.transparent = glass.forceSinglePass = true; glass.depthWrite = false; glass.colorNode = vec4(vec3(0.010, 0.012, 0.013), 0.74); this.looks.glass = glass;
    // Lamps carry their own colour. Amber ones blink, day and night, each at its own moment
    const amber = step(0.35, vc.x).mul(step(0.15, vc.y)).mul(step(vc.z, 0.2)), blink = step(0.62, fract(U.time.mul(0.9).add(P.x.mul(0.37)).add(P.z.mul(0.53)))), lamp = std(vc.xyz.mul(0.5), 0.3, float(1)); lamp.emissiveNode = vc.xyz.mul(mix(glow.mul(9).add(0.05), blink.mul(glow.mul(6).add(1.6)), amber)); this.looks.lamp = lamp;
    const wx = fract(uv().x), pane = std(vec3(0.03, 0.033, 0.036), 0.12, vc.x, { gloss: true }); pane.emissiveNode = mix(vec3(1, 0.60, 0.26), vec3(1, 0.50, 0.19).mul(0.5), smoothstep(0.30, 0.36, wx.sub(0.5).abs())).mul(glow).mul(1.1).mul(step(0.42, fract(uv().x.floor().mul(0.618).add(0.21)))) /* not everybody is at home */; this.looks.window = pane;
    // Beach flags wave: more the farther from the pole and the higher up
    const flag = std(texture(prints, uv()).xyz.mul(0.80), 0.75, float(1), { side: THREE.DoubleSide }), far = vc.x /* where on its own cloth, see `faced` */, w = sin(U.time.mul(5.2).add(vc.y.mul(4)).add(far.mul(3.4)).add(positionLocal.x.mul(0.7))).mul(far).mul(0.085); flag.positionNode = positionLocal.add(vec3(w, w.mul(0.25), w.mul(0.8))); this.looks.flag = flag;
    // The clock at the start: counts down with the driver, else it shows zero
    const c = faces.prints.clock, screen = std(vec3(0.008), 0.25, float(1)); screen.emissiveNode = vec3(1, 0.13, 0.03).mul(texture(prints, vec2(uv().x.add(this.clock).div(6).mul(c[2]).add(c[0]), uv().y.mul(c[3]).add(c[1]))).x).mul(3.2).add(vec3(0.012)); this.looks.screen = screen;
    // Wires never get thinner than about half a pixel, or they would flicker
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), off = attribute('off', 'vec3'), d = positionLocal.sub(cameraPosition).length(); m.colorNode = vec4(vec3(0.022), 1); m.roughnessNode = float(0.7); m.positionNode = positionLocal.add(off.mul(max(float(0.010), d.mul(0.00042)))); this.wireMat = m;
  }
  /** Puts up the things of a stage in place of those before. Names without a model are left out. */
  build(things: Thing[], wires: Wire[]): void {
    this.clear(); if (!this.faces) return; const F = this.faces, by = new Map<string, { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null; thing: Thing; tint: boolean; copy: number }[]>(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color(), own = new Map<string, THREE.BufferGeometry>();
    const matrix = (t: Thing) => M.compose(V.set(t.x, t.y, t.z), Q.setFromEuler(E.set(t.pitch ?? 0, t.yaw, t.roll ?? 0, 'YXZ')), t.size ? S.set(...t.size) : S.set(1, 1, 1));
    // A face cuts its picture out of the sheet: a shape of its own for every sign, shared by all copies of it
    const faced = (g: THREE.BufferGeometry, t: Thing, name: string, mat: string): [THREE.BufferGeometry, string] => { const sg = F.signs[t.face ?? ''], r = sg ? sg.at : F.prints[t.face ?? ''] ?? F.prints.grus, key = `${name}|${t.face}|${t.crop}`; let q = own.get(key); if (!q) { q = g.clone(); const u = q.attributes.uv as THREE.BufferAttribute, [c0, c1] = t.crop ?? [0, 1], pad = 0.004; for (let i = 0; i < u.count; i++) u.setXY(i, r[0] + r[2] * (pad + u.getX(i) * (1 - 2 * pad)), r[1] + r[3] * (c0 + (c1 - c0) * (pad + u.getY(i) * (1 - 2 * pad)))); if (mat === 'flag') { const c = q.attributes.color as THREE.BufferAttribute, v = g.attributes.uv; for (let i = 0; i < c.count; i++) c.setXYZ(i, v.getX(i), v.getY(i), 1); } own.set(key, q); } return [q, mat === 'flag' ? mat : sg ? 'sign' : 'print']; };
    things.forEach(t => {
      const near = this.models.get(t.name), simple = this.models.get(`${t.name}_far`);
      if (!near) return;
      const k = this.copies.length, size = t.size ? Math.max(...t.size.map(Math.abs)) : 1;
      // Parts can be offset from the pivot (e.g. a sign on top of a pole).
      // Cull the union of both levels, keeping the original detail distances.
      const bounds = new THREE.Sphere();
      let r = 0;
      for (const parts of [near, simple]) if (parts) for (const p of parts) {
        p.geometry.boundingSphere ?? p.geometry.computeBoundingSphere();
        const sphere = p.geometry.boundingSphere!;
        bounds.union(sphere);
        if (parts === near) r = Math.max(r, sphere.radius * size);
      }
      bounds.radius += 0.15; // allow for the flag animation
      bounds.applyMatrix4(matrix(t));
      const fade = NEAR + r * 9, end = FAR + r * 170;
      this.copies.push({ x: t.x, y: t.y, z: t.z, bounds, near2: fade ** 2, far2: end ** 2,
        leaveNear2: (fade + PICK_STEP) ** 2, leaveFar2: (end + PICK_STEP) ** 2, level: 0, at: [] });
      for (const p of near) { let g = p.geometry, mat = p.material, f = simple?.find(q => q.material === p.material)?.geometry ?? null; if (mat === 'print' || mat === 'sign' || mat === 'flag') { [g, mat] = faced(g, t, `${t.name}.${near.indexOf(p)}`, mat); f = g; } else if (!simple) f = g; if (this.looks[`arch${mat}`] && t.name.startsWith('arch')) mat = `arch${mat}`; let l = by.get(mat); if (!l) by.set(mat, l = []); l.push({ near: g, far: f, thing: t, tint: mat.endsWith('tint'), copy: k }); } });
    for (const [mat, list] of by) {
      const shapes = new Map<THREE.BufferGeometry, number>(); let v = 0, n = 0; for (const e of list) for (const g of [e.near, e.far]) if (g && !shapes.has(g)) { shapes.set(g, -1); v += g.attributes.position.count; n += g.index!.count; }
      const b = new THREE.BatchedMesh(list.length, v, n, this.looks[mat] ?? this.looks.things); b.name = `road things: ${mat}`; b.sortObjects = false; b.receiveShadow = true; b.castShadow = mat !== 'glass' && mat !== 'sign'; b.layers.enable(LAYER_NEAR); b.frustumCulled = false; if (mat === 'glass') b.renderOrder = 4; for (const g of shapes.keys()) shapes.set(g, b.addGeometry(g));
      for (const e of list) { const t = e.thing, id = b.addInstance(shapes.get(e.near)!); b.setMatrixAt(id, matrix(t)); if (e.tint) b.setColorAt(id, C.setRGB(...(t.tint ?? [0.5, 0.5, 0.5]))); this.copies[e.copy].at.push({ batch: b, id, near: shapes.get(e.near)!, far: e.far ? shapes.get(e.far)! : -1, on: true }); } b.userData.shown = list.length; this.batches.push(b); this.group.add(b);
    }
    this.picked = false;
    this.posts.length = 0; for (const t of things) if (/^(sign_post|board|billboard|pole|banner|flagpole|van|estate|hatch|suv|pickup|camper|gazebo)/.test(t.name)) this.posts.push({ x: t.x, z: t.z });
    for (const g of own.values()) g.dispose(); if (wires.length) { this.lines = new THREE.Mesh(strung(wires), this.wireMat!); this.lines.receiveShadow = false; this.group.add(this.lines); } this.eye.set(1e9, 0, 0);
  }
  /** Which copies are shown, and how detailed. Only worked out again after the camera has moved a few metres. `view`: what the picture shows; not given while a shadow map is drawn, which looks to all sides. */
  update(eye: THREE.Vector3, view: THREE.Frustum | null): void {
    this.pick(eye); this.hide(view);
  }
  /** How far things are shown, against 1. */ private far = 1; set reach(v: number) { if (Math.abs(v - this.far) < 0.02) return; this.far = v; this.eye.set(1e9, 0, 0); }
  private picked = false;
  private pick(eye: THREE.Vector3): void {
    if (this.eye.distanceToSquared(eye) < PICK_STEP ** 2) return;
    this.eye.copy(eye);
    const k = this.far * this.far;
    for (const c of this.copies) {
      // Keep a visible level for one more selection interval on the way out.
      // Camera sway at the boundary can no longer repeatedly swap the model.
      const d = (c.x - eye.x) ** 2 + (c.y - eye.y) ** 2 + (c.z - eye.z) ** 2;
      const near = this.picked && c.level === 0 ? c.leaveNear2 : c.near2;
      const far = this.picked && c.level >= 0 ? c.leaveFar2 : c.far2;
      const l = d < near * k ? 0 : d < far * k ? 1 : -1;
      if (l === c.level) continue;
      for (const a of c.at) {
        const g = l === 0 ? a.near : a.far, on = l >= 0 && g >= 0;
        if (on && (!a.on || a.near !== a.far)) a.batch.setGeometryIdAt(a.id, g);
        if (on !== a.on) { a.batch.setVisibleAt(a.id, on); a.on = on; a.batch.userData.shown += on ? 1 : -1; }
      }
      c.level = l;
    }
    this.picked = true;
  }
  private loading = false; /** While true everything is drawn, so that all drawing programs are ready before the first picture. */ set warm(on: boolean) { this.loading = on; this.hide(null); }
  /** A batch with nothing to show would cost the processor as much as any other. */
  private hide(view: THREE.Frustum | null): void {
    if (this.loading || !view) { for (const b of this.batches) b.visible = this.loading || b.userData.shown > 0; return; } for (const b of this.batches) b.visible = false; let left = this.batches.length;
    for (const c of this.copies) { if (c.level < 0 || !c.at.some(a => a.on && !a.batch.visible)) continue; if (!view.intersectsSphere(c.bounds)) continue; for (const a of c.at) if (a.on && !a.batch.visible) { a.batch.visible = true; left--; } if (!left) break; }
  }
  private clear(): void { for (const b of this.batches) { b.removeFromParent(); b.dispose(); } this.batches.length = 0; this.copies.length = 0; if (this.lines) { this.lines.removeFromParent(); this.lines.geometry.dispose(); this.lines = null; } }
}
/** The same four attributes for every part, as a batch needs them. */
function even(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const q = new THREE.BufferGeometry(), n = g.attributes.position.count, plain = (k: string, size: number, fill: number): THREE.BufferAttribute => { const a = g.attributes[k] as THREE.BufferAttribute | undefined, o = new Float32Array(n * size).fill(fill); if (a) for (let i = 0; i < n; i++) for (let c = 0; c < Math.min(size, a.itemSize); c++) o[i * size + c] = a.getComponent(i, c); return new THREE.BufferAttribute(o, size); };
  for (const [k, size, fill] of [['position', 3, 0], ['normal', 3, 0], ['uv', 2, 0], ['color', 3, 1]] as const) q.setAttribute(k, plain(k, size, fill)); if (g.index) q.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1)); else q.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1)); return q;
}
/** Hanging wires as thin three-sided tubes; how thick they are is decided in the picture. */
function strung(wires: Wire[]): THREE.BufferGeometry {
  const n = 9, pos: number[] = [], off: number[] = [], idx: number[] = []; for (const w of wires) { const d = new THREE.Vector3(w.b[0] - w.a[0], w.b[1] - w.a[1], w.b[2] - w.a[2]).normalize(), s = new THREE.Vector3(d.z, 0, -d.x).normalize(), u = new THREE.Vector3().crossVectors(d, s), base = pos.length / 3; for (let i = 0; i <= n; i++) { const t = i / n; for (let k = 0; k < 3; k++) { const a = k * 2.0944; pos.push(w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t - w.sag * 4 * t * (1 - t), w.a[2] + (w.b[2] - w.a[2]) * t); off.push(s.x * Math.cos(a) + u.x * Math.sin(a), s.y * Math.cos(a) + u.y * Math.sin(a), s.z * Math.cos(a) + u.z * Math.sin(a)); if (i < n) { const p = base + i * 3 + k, q = base + i * 3 + (k + 1) % 3; idx.push(p, q, p + 3, q, q + 3, p + 3); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('off', new THREE.Float32BufferAttribute(off, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(off, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
