import * as THREE from 'three/webgpu';
import { cameraViewMatrix, Fn, If, float, fract, ivec2, min, mix, positionWorld, screenCoordinate, shadow, smoothstep, step, texture, vec2, vec4 } from './tsl.ts';
import { common, facingOf, type N, U } from './shared.ts';

/** The sun. It shines the same way everywhere, so where it stands is looked up instead of worked out again for each pixel. */
export class Sun extends THREE.DirectionalLight {}
class SunNode extends (THREE as unknown as { DirectionalLightNode: new (l: THREE.Light) => { colorNode: N; setupDirect(): unknown } }).DirectionalLightNode { override setupDirect(): unknown { return { lightDirection: cameraViewMatrix.mul(vec4(U.sunDir, 0)).xyz, lightColor: this.colorNode }; } }
(Sun as unknown as { registerNode(n: unknown): void }).registerNode(SunNode);
class LwLight extends THREE.Object3D { target = new THREE.Object3D(); shadow!: THREE.DirectionalLightShadow; castShadow = true; }

/**
 * Soft shadow edge from six samples. The pattern turns every frame: three.js keeps it fixed to the screen, and as the car also
 * stands still on the screen, its paint would carry the same speckle for as long as you drive.
 */
/** Width of the soft edge as a share of the map, which may change its size. */
const widths = new WeakMap<object, N>(); export const softness = (s: THREE.LightShadow): N => { let u = widths.get(s); if (!u) widths.set(s, u = common(s.radius / s.mapSize.x)); return u; };
const spun = (): N => { const a = fract(fract(screenCoordinate.x.mul(0.06711056).add(screenCoordinate.y.mul(0.00583715))).mul(52.9829189).add(U.time.mul(37.08))).mul(6.28319).toVar(); return vec2(a.cos(), a.sin()).toVar(); };
/** The turn of this pixel, shared by all maps it asks, for every shader that is being put together. */ const turns = new WeakMap<object, N>();
export const softEdge = Fn(({ depthTexture, shadowCoord, shadow: s }: { depthTexture: THREE.DepthTexture; shadowCoord: N; shadow: THREE.DirectionalLightShadow }, b: { material: { leafy?: boolean } }) => {
  /* needles and grass hide the grain of three samples, and the smoothing adds up thirty pictures anyway */ const n6 = b.material.leafy ? 3 : 6;
  const turn = turns.get(b) ?? spun(), r = softness(s), c = turn.x.mul(r).toVar(), n = turn.y.mul(r).toVar(); let sum: N = float(0);
  for (let i = 0; i < n6; i++) { const a = i * 2.39996, d = Math.sqrt((i + 0.5) / n6), x = Math.cos(a) * d, y = Math.sin(a) * d; /* one turn for all six */ sum = sum.add(texture(depthTexture, shadowCoord.xy.add(vec2(c.mul(x).sub(n.mul(y)), n.mul(x).add(c.mul(y))))).compare(shadowCoord.z)); }
  return sum.div(n6);
});

/** Render layers used only by shadow cameras. */
export const LAYER_CAR = 2, LAYER_NEAR = 3, LAYER_FAR = 4;
/** Metres from the middle of the sharp map, by night from the car, in which trees throw their shadow with all their leaves and not as a card. */
export const LEAFY = { day: 34, night: 24 };

/**
 * Sun shadows for a world where only the car moves:
 *  - far:  the whole forest, drawn once
 *  - near: sharp shadows around the car, redrawn only after it has moved a few metres
 *  - car:  a tight map around the car, every frame
 */
export class StageShadowNode extends (THREE as unknown as { ShadowBaseNode: new (l: THREE.Light) => any }).ShadowBaseNode {
  private maps: { light: LwLight; node: N; half: number }[] = [];
  /** Half the side of the sharp map, metres. */ private nearHalf = 46; private soft = 4.5;
  private last = new THREE.Vector3(1e9, 0, 0);
  constructor(private sun: THREE.DirectionalLight, private dir: THREE.Vector3, sizes: { car: number; near: number; far: number }) {
    super(sun);
    const mk = (half: number, size: number, layer: number, bias: number, normalBias: number, depth: number, radius: number) => {
      const l = new LwLight(), s = l.shadow = sun.shadow.clone() as THREE.DirectionalLightShadow, c = s.camera; s.mapSize.set(size, size); s.bias = bias; s.normalBias = normalBias; s.radius = radius; (s as unknown as { filterNode: N }).filterNode = softEdge;
      c.left = c.bottom = -half; c.right = c.top = half; c.near = 0; c.far = depth; c.layers.set(layer); c.updateProjectionMatrix(); s.autoUpdate = false; s.needsUpdate = true;
      this.maps.push({ light: l, node: null, half }); return l;
    };
    mk(3.6, sizes.car, LAYER_CAR, -0.0016, 0.034, 24, 1.6); mk(this.nearHalf, sizes.near, LAYER_NEAR, -0.0011, 0.05, 260, 4.5); mk(1000, sizes.far, LAYER_FAR, -0.0010, 0.25, 2600, 1.2);
  }
  /** Other sizes for the maps, drawn afresh with the next picture. */
  resize(sizes: { car: number; near: number; far: number }): void { [sizes.car, sizes.near, sizes.far].forEach((n, i) => { const s = this.maps[i].light.shadow; if (s.mapSize.x === n) return; s.mapSize.set(n, n); softness(s).value = s.radius / n; s.needsUpdate = true; }); this.renew(); }
  /** Width of the soft edge near the car. It stays the same on the ground, however far the map reaches. */
  soften(radius: number): void { this.soft = radius; const s = this.maps[1].light.shadow; s.radius = radius * 46 / this.nearHalf; softness(s).value = s.radius / s.mapSize.x; }
  /** How far the sharp shadows reach, metres to each side. */
  reach(half: number): void { if (half === this.nearHalf) return; this.nearHalf = this.maps[1].half = half; const c = this.maps[1].light.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); this.soften(this.soft); this.renew(); }
  /** Fit the big map to a stage and draw it afresh. */
  cover(box: THREE.Box3): void {
    const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), m = this.maps[2], s = m.light.shadow, cam = s.camera; m.half = Math.max(sz.x, sz.z) / 2 + 40; cam.left = cam.bottom = -m.half; cam.right = cam.top = m.half; cam.updateProjectionMatrix(); this.place(2, c, 1300); s.needsUpdate = true; this.last.set(1e9, 0, 0);
  }
  private place(i: number, c: THREE.Vector3, back: number): void {
    const { light, half } = this.maps[i], s = light.shadow, m = new THREE.Matrix4().lookAt(this.dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inv = m.clone().invert(), q = c.clone().applyMatrix4(inv), tx = 2 * half / s.mapSize.x;
    q.x = Math.round(q.x / tx) * tx; q.y = Math.round(q.y / tx) * tx; q.applyMatrix4(m); light.position.copy(q).addScaledVector(this.dir, back); light.target.position.copy(q); light.updateMatrixWorld(true); light.target.updateMatrixWorld(true);
  }
  /** Follow the car. Returns true when the near map was moved and its casters need refreshing. */
  follow(car: THREE.Vector3, ahead: THREE.Vector3, step = 9, /** By the light of the lamps. */ dark = false): boolean {
    this.place(0, car, 12); this.maps[0].light.shadow.needsUpdate = true; // once per picture: the mirrors make do with the one before
    const c = car.clone().addScaledVector(ahead, 14); U.focus.value.copy(dark ? car : c); U.sharp.value.set((dark ? LEAFY.night : LEAFY.day) - step, this.nearHalf - step);
    if (c.distanceTo(this.last) < step) return false;
    this.last.copy(c); this.place(1, c, 130); this.maps[1].light.shadow.needsUpdate = true; return true;
  }
  get nearCentre(): THREE.Vector3 { return this.last; }
  /** Draw the map around the car afresh at the next chance. */
  renew(): void { this.last.set(1e9, 0, 0); }
  /** Share of sunlight reaching a point in the air, 0 or 1 softened by the map filter. The map of the whole forest is fine enough for that. Usable once it has been drawn. */
  airLight(p: N): N { const s = this.maps[2].light.shadow, c = common(s.matrix).mul(vec4(p, 1)); return texture((s.map as unknown as { depthTexture: THREE.DepthTexture }).depthTexture, vec2(c.x, c.y.oneMinus())).compare(c.z.sub(0.0012)); }
  /** The same for the corners of something, soft over a metre and a half: for what is so far away or so soft that one answer per corner is enough. May be asked for before the map exists, until then everything is in the sun. */
  cornerLight(p: N): N {
    const s = this.maps[2].light.shadow, t = texture(this.blank), c = common(s.matrix).mul(vec4(p, 1)).toVar(), at = vec2(c.x, c.y.oneMinus()).toVar(), size = vec2(t.size()).toVar(), z = c.z.sub(0.0011); this.asked.push(t); let sum: N = float(0);
    for (const [x, y] of [[-2.2, -1.1], [1.1, -2.2], [2.2, 1.1], [-1.1, 2.2]]) sum = sum.add(step(z, t.load(ivec2(at.mul(size).add(vec2(x, y)).clamp(vec2(0), size.sub(1)))).r)); const out = at.sub(0.5).abs(); return out.x.max(out.y).greaterThan(0.5).select(float(1), sum.mul(0.25));
  }
  private asked: { value: THREE.Texture }[] = []; private blank = new THREE.DepthTexture(1, 1);
  setup(builder: N): N {
    const share = builder.material.sunShare as N, low = builder.material.low as N, own = builder.material.own as ((high: N) => N) | null; // some know for themselves how much sun they get out where only the big map counts
    if (this.maps[0].node === null) for (const m of this.maps) { const n = m.node = (shadow as N)(m.light, m.light.shadow), make = n.setupRenderTarget.bind(n); /* 16 bits are 4 cm of depth in the map of the whole forest and 4 mm around the car: half the memory, nothing to see */ n.setupRenderTarget = (...a: unknown[]) => { const r = make(...a); r.depthTexture.type = THREE.UnsignedShortType; return r; }; }
    const [car, near, far] = this.maps.map(m => m.node);
    return Fn((b: N) => {
      this.setupShadowPosition(b);
      // What faces away from the sun is dark without asking a map. Elsewhere only the map that counts at this place is read, two only in the narrow ring where one passes into the other. The car's own is part of the near one
      const lit = float(1).toVar(), high = facingOf(b).dot(U.sunDir).toVar(); If(high.greaterThan(0), () => {
        turns.set(b, spun());
        // Counted from a point that glides along, not from the middle of the map: that jumps, and with it a whole ring of trees would become darker or brighter three times a second
        const t = smoothstep(U.sharp.y.mul(0.72), U.sharp.y, positionWorld.sub(U.focus).length()).toVar();
        If(t.lessThan(1), () => { lit.assign(near); If(lit.greaterThan(0), () => { lit.assign(min(lit, car)); }); }); If(t.greaterThan(0), () => { lit.assign(mix(lit, share ?? far, t)); }); }); /* a flat sun leaves the hollows between stones dark */ if (low) lit.mulAssign(high.mul(1.4).add(low.mul(0.85)).sub(0.28).clamp(0, 1)); if (own) lit.mulAssign(own(high)); return lit;
    })();
  }
  updateBefore(): void {
    const far = this.maps[2].light.shadow.map as unknown as { depthTexture: THREE.DepthTexture } | null; if (this.asked.length && far) { for (const t of this.asked) t.value = far.depthTexture; this.asked.length = 0; }
    const parent = this.sun.parent; if (!parent) return;
    for (const { light } of this.maps) if (!light.parent) { parent.add(light); parent.add(light.target); }
  }
}
export { float, vec4 };
