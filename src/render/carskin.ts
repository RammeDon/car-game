import * as THREE from 'three/webgpu';
import { type CarPack } from './carpack.ts';
import { graphics, paintColor, stripes, type StreetLook } from './custom.ts';
import { BONE, MATERIALS, OWN, TITANIUM } from './carparts.ts';
import type { CarShape } from './carshape.ts';
import { noiseAt } from './ground.ts';
import { dither, moved, type N, toView, U } from './shared.ts';
import { abs, attribute, cameraPosition, dFdx, dFdy, float, Fn, frontFacing, If, int, luminance, max, metalness, mix, mrt, normalGeometry, normalize, normalLocal, normalWorld, clearcoatRoughness, pmremTexture, positionGeometry, roughness, sharedUniformGroup, positionWorld, sin, smoothstep, step, texture, uniform, uniformArray, varying, vec2, vec3, vec4 } from './tsl.ts';

/** One material: colour, roughness, metal; then lacquer, how much dirt sticks, gain of the surroundings, and what is special about it. */
interface Look { c: [number, number, number]; r: number; m?: number; coat?: number; dirt?: number; gain?: number; /** 1 takes its colour from the livery with metal under lacquer, 2 from the livery without (helmets), 3 lacquer and vinyl on a street build. */ livery?: number; /** Glass shares the livery slot for its lens flute pitch in cycles per metre. */ flutes?: number; /** 1 cloth and worn panels in the cabin, 2 smooth, 3 overalls, 4 gloves, 5 external carbon twill. */ cloth?: number; /** 1 tyre, 2 metal: the dust of wheels. */ dust?: number; /** See GLOW. */ glow?: number }
const GLOW = { none: 0, head: 1, tail: 2, brake: 3, disc: 4, pipe: 5, lensRed: 8 };
const LOOKS: Record<string, Look> = {
  paint: { c: [1, 1, 1], r: 0.42, coat: 1, livery: 1 }, black_plastic: { c: [0.016, 0.016, 0.016], r: 0.62 }, black_gloss: { c: [0.014, 0.014, 0.014], r: 0.20, coat: 0.6 }, rubber: { c: [0.021, 0.020, 0.019], r: 0.88 }, gold: { c: [0.62, 0.40, 0.13], r: 0.34, m: 0.95 }, steel: { c: [0.40, 0.40, 0.41], r: 0.36, m: 1 }, alu: { c: [0.68, 0.68, 0.70], r: 0.40, m: 1 },
  red: { c: [0.46, 0.022, 0.016], r: 0.48 }, chrome: { c: [0.86, 0.87, 0.88], r: 0.10, m: 1, dirt: 0 }, mirror: { c: [0.9, 0.9, 0.9], r: 0.13, m: 1, dirt: 0.3 }, flap: { c: [0.20, 0.013, 0.011], r: 0.7 }, lamp_black: { c: [0.02, 0.02, 0.02], r: 0.35, dirt: 0 },
  carbon: { c: [0.036, 0.036, 0.038], r: 0.42, dirt: 0, cloth: 1, gain: 1.6 }, dash: { c: [0.032, 0.031, 0.030], r: 0.95, dirt: 0, cloth: 1, gain: 1.6 }, lining: { c: [0.052, 0.053, 0.056], r: 0.92, dirt: 0, cloth: 1, gain: 1.6 }, fabric: { c: [0.036, 0.036, 0.036], r: 0.95, dirt: 0, cloth: 1, gain: 1.6 }, harness: { c: [0.42, 0.02, 0.018], r: 0.8, dirt: 0, cloth: 1, gain: 1.6 },
  cage: { c: [0.085, 0.088, 0.096], r: 0.58, dirt: 0, cloth: 2, gain: 0.8 }, suede: { c: [0.018, 0.018, 0.018], r: 0.96, dirt: 0, cloth: 1, gain: 1.6 }, yellow: { c: [0.75, 0.62, 0.03], r: 0.6, dirt: 0, cloth: 1, gain: 1.6 }, suit: { c: [0.021, 0.031, 0.088], r: 0.94, dirt: 0, cloth: 3, gain: 1.15 }, glove: { c: [0.040, 0.041, 0.045], r: 0.80, dirt: 0, cloth: 4, gain: 1.6 },
  helmet: { c: [0.78, 0.79, 0.80], r: 0.18, dirt: 0, coat: 1, livery: 2 }, white: { c: [0.72, 0.72, 0.72], r: 0.7, dirt: 0, cloth: 1, gain: 1.6 }, emit_head: { c: [1, 1, 1], r: 0.3, dirt: 0, glow: GLOW.head }, emit_tail: { c: [0.35, 0.01, 0.008], r: 0.35, dirt: 0, glow: GLOW.tail }, emit_brake: { c: [0.35, 0.01, 0.008], r: 0.35, dirt: 0, glow: GLOW.brake },
  disc: { c: [0.30, 0.295, 0.29], r: 0.38, m: 0.9, dirt: 0.25, glow: GLOW.disc }, pipe: { c: [0.30, 0.285, 0.27], r: 0.42, m: 1, glow: GLOW.pipe }, gauge: { c: [0.01, 0.01, 0.01], r: 0.25, dirt: 0 }, trip: { c: [0.01, 0.01, 0.01], r: 0.25, dirt: 0 }, tyre: { c: [0.020, 0.019, 0.018], r: 0.90, dirt: 0, dust: 1 }, gold_w: { c: [0.62, 0.40, 0.13], r: 0.34, m: 0.9, dirt: 0, dust: 2 },
  // Glass: colour of the tint, and in place of metal how solid it is
  glass: { c: [0.004, 0.004, 0.004], r: 0.03, m: 0.42, dirt: 0.6 }, glass_front: { c: [0.006, 0.006, 0.006], r: 0.03, m: 0.10, dirt: 0.5 }, lens: { c: [0.02, 0.02, 0.02], r: 0.03, m: 0.10, dirt: 0.6 }, lens_red: { c: [0.16, 0.003, 0.003], r: 0.03, m: 0.55, dirt: 0.6, glow: GLOW.lensRed }, lens_orange: { c: [0.8, 0.22, 0.02], r: 0.03, m: 0.7, dirt: 0.6 },
};
// Only the rebuilt cars have moulded sidewalls, clear-coated exterior
// carbon and a separate vinyl mask. The rally finishes remain unchanged.
const STREET: Record<string, Look> = {
  paint: { ...LOOKS.paint, livery: 3 },
  carbon: { c: [0.020, 0.023, 0.026], r: 0.38, m: 0.26, coat: 0.54, cloth: 5 },
  tyre: { ...LOOKS.tyre, r: 0.78 },
  glass: { ...LOOKS.glass, c: [0.003, 0.009, 0.012], m: 0.30 },
  lens: { ...LOOKS.lens, c: [0.013, 0.017, 0.022], m: 0.16, flutes: 88 },
  lens_red: { ...LOOKS.lens_red, c: [0.105, 0.0015, 0.0025], m: 0.64, flutes: 112 },
  lens_orange: { ...LOOKS.lens_orange, flutes: 118 },
};

const ROOM = TITANIUM + 1, V4 = () => new THREE.Vector4(), M4 = () => new THREE.Matrix4();

/** One tile of the noise is this share of a metre long: 55.6 m of trees, then the same again. */ export const NOISE = 0.018;
/** What differs from car to car, as numbers and pictures. One set serves the car on the stage, another one could serve a second car. */
export class CarValues {
  /** The table of materials only goes to the graphics card when another car brings another one, not with every picture. */ private readonly once: N = sharedUniformGroup('look'); readonly a = this.table(); readonly b = this.table(); readonly c = this.table(); private table(): N { return uniformArray(Array.from({ length: ROOM }, V4), 'vec4').setGroup(this.once); }
  /** Where every moving thing is, in the space of the body: now, for normals, and in the last picture. */ readonly bones = uniformArray(Array.from({ length: BONE.count }, M4), 'mat4'); readonly turns = uniformArray(Array.from({ length: BONE.count }, M4), 'mat4'); readonly before = uniformArray(Array.from({ length: BONE.count }, M4), 'mat4');
  /** Heat of the four discs and the tailpipe, 0-1. */ readonly heat = uniformArray([0, 0, 0, 0, 0], 'float');
  /** Street tyre conversion on a rally mesh (1 or 0), radius and half the width of a tyre. */ readonly shod = uniform(new THREE.Vector3(0, 0.32, 0.11));
  readonly lo = uniform(new THREE.Vector3()); readonly size = uniform(new THREE.Vector3(1, 1, 1));
  /** Front and rear axle, half the length, and the end of the tailpipe, along the car. */ readonly spots = uniform(new THREE.Vector4()); readonly wiperA = uniform(new THREE.Vector3()); readonly wiperB = uniform(new THREE.Vector3());
  livery: N;
  readonly factory = uniform(new THREE.Vector4());
  readonly stripes = uniform(new THREE.Vector4());
  readonly pearl = uniform(0);
  readonly head = uniform(new THREE.Color(1, .96, .86));
  readonly decals = texture(new THREE.DataTexture(new Uint8Array(4), 1, 1), vec2(0));
  private printKey = '[]';
  customize(id: string, look: Partial<StreetLook>): void {
    const colour = paintColor(id, look), f = look.finish || 0;
    this.a.array[0].set(colour.r, colour.g, colour.b, [.33, .24, .81, .28][f]);
    this.b.array[0].set([.12, .76, .07, .35][f], f === 2 ? .035 : 1, 1, 1);
    this.pearl.value = +(f === 3);
    const rim = new THREE.Color(look.rimColor || (look.rims ? '#bec6d1' : '#afb2b4'));
    this.a.array[MATERIALS.indexOf('gold_w')].set(rim.r, rim.g, rim.b, .28);
    const tint = look.tint || 0, glass = MATERIALS.indexOf('glass');
    this.a.array[glass].set(...(tint === 3 ? [.064, .028, .009] : [.003, .009, .012]), .03);
    this.b.array[glass].x = [.30, .58, .91, .68][tint];
    this.head.value.fromArray([[1, .96, .86], [.34, .68, 1], [1, .42, .065], [.58, .24, 1]][look.lights || 0]);
    const key = !look.vinyl && !look.vinyl2 && !look.vinyl3 && !look.vinyl4 ? '[]' : JSON.stringify([look.vinyl, look.vinyl2, look.vinyl3, look.vinyl4, look.vinylColor, look.vinylColor2, look.vinylColor3, look.vinylColor4]);
    if (key !== this.printKey) {
      this.printKey = key;
      const line = stripes(look), c = new THREE.Color(line || '#ffffff');
      this.stripes.value.set(c.r, c.g, c.b, +!!line);
      this.decals.value.dispose();
      this.decals.value = graphics(look);
    }
    this.once.needsUpdate = true;
  }
  constructor() { const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true; this.livery = blank; this.decals.value.needsUpdate = true; }
  private node: N | null = null;
  /** The livery as every shader reads it: pointing it at another picture changes all of them. */ get paint(): N { return this.node ??= texture(this.livery, vec2(0)); }
  /** Take over the numbers of a car. */
  wear(p: Pick<CarPack, 'lo' | 'hi' | 'own'>, s: CarShape, livery: THREE.Texture): void {
    const put = (i: number, L: Look) => { this.a.array[i].set(...L.c, L.r); this.b.array[i].set(L.m ?? 0, L.coat ?? 0, L.dirt ?? 1, L.gain ?? 1); this.c.array[i].set(L.livery ?? L.flutes ?? 0, L.cloth ?? 0, L.dust ?? 0, L.glow ?? 0); };
    const stock = s.streetTread ? paintColor(s.id, {}) : new THREE.Color(0);
    this.factory.value.set(stock.r, stock.g, stock.b, +!!s.streetTread);
    this.head.value.setRGB(1, .96, .86); const preset = s.streetTread ? STREET : LOOKS;
    MATERIALS.forEach((n, i) => put(i, preset[n] ?? LOOKS[n]));
    put(TITANIUM, { c: [.094, .176, .84], m: .85, r: .23, coat: .45, glow: GLOW.pipe });
    p.own.slice(0, OWN).forEach((n, i) => { const q = s.materials[n], L: Look = { c: q.color, r: q.roughness, m: q.metalness, ...(LOOKS[n]?.cloth ? { cloth: LOOKS[n].cloth, gain: 1.6, dirt: 0 } : {}) }; put(MATERIALS.length + i * 2, L); put(MATERIALS.length + i * 2 + 1, { ...L, dirt: 0, dust: 2 }); });
    this.lo.value.fromArray(p.lo); this.size.value.set(p.hi[0] - p.lo[0], p.hi[1] - p.lo[1], p.hi[2] - p.lo[2]); this.spots.value.set(s.arches.front, s.arches.rear, s.length / 2, s.tailpipes[0][2]); this.shod.value.y = s.tyreRadius; this.shod.value.z = s.tyreWidth / 2; this.wiperA.value.set(...s.wipers[0]); this.wiperB.value.set(...s.wipers[1]); this.livery = livery; this.paint.value = livery; this.once.needsUpdate = true;
  }
}

/** The position of a point in the car, with everything that moves. Fills in the normal for whoever asks. */
const info = (): N => attribute('info', 'vec4'), boneOf = (): N => int(info().z.mul(255).add(0.5)), raw = (V: CarValues): N => shod(V, positionGeometry.mul(V.size).add(V.lo));
/** On rally models, press the blocks flat for a street compound. Dedicated road meshes keep their own grooves and shoulder blocks. */
const shod = (V: CarValues, at: N): N => Fn(() => {
  const p = at.toVar(); If(V.shod.x.mul(step(0.5, V.c.element(int(info().y.mul(255).add(0.5))).z)).mul(step(V.c.element(int(info().y.mul(255).add(0.5))).z, 1.5)).greaterThan(0.5), () => {
    const r = p.yz.length().toVar(), low = V.shod.y.sub(0.024); If(r.greaterThan(low), () => { const crown = V.shod.y.sub(0.0015).sub(smoothstep(V.shod.z.mul(0.80), V.shod.z.mul(1.03), p.x.abs()).mul(0.013)), high = r.sub(low).div(0.022).clamp(0, 1); p.assign(vec3(p.x, p.yz.mul(crown.sub(high.oneMinus().mul(0.0024)).div(r)))); });
  }); return p;
})();
const unfold = (): N => Fn(() => { const o = normalGeometry.xy.toVar(), n = vec3(o.x, o.y, float(1).sub(abs(o.x)).sub(abs(o.y))).toVar(), t = n.z.negate().clamp(0, 1).toVar(); return normalize(vec3(n.x.sub(n.x.greaterThanEqual(0).select(t, t.negate())), n.y.sub(n.y.greaterThanEqual(0).select(t, t.negate())), n.z)); })();
const posed = (V: CarValues): N => Fn(() => { const b = boneOf().toVar(); normalLocal.assign(normalize(V.turns.element(b).mul(vec4(unfold(), 0)).xyz)); return V.bones.element(b).mul(vec4(raw(V), 1)).xyz; })();
/** Motion of a point: that of the body and its own, so that wheels and hands are smoothed and blurred as they really move. */
/** What belongs to one car alone, by the names it has for the player's. Any other car brings its own and shares the rest of the world. */
export type Own = typeof U;
export const ownCar = (): Own => ({ ...U, carInv: uniform(new THREE.Matrix4()), carNow: uniform(new THREE.Matrix4()), carPrev: uniform(new THREE.Matrix4()), carPrevInv: uniform(new THREE.Matrix4()), brake: uniform(0), lamps: uniform(1), dirt: uniform(0.04), wet: uniform(0), axle: uniform(0), travel: uniform(0), neon: uniform(new THREE.Color(0)) }) as unknown as Own;
const motion = (V: CarValues, U: Own): N => moved(positionWorld, U.carPrev.mul(vec4(V.before.element(boneOf()).mul(vec4(raw(V), 1)).xyz, 1)).xyz);

/**
 * Light from the surroundings, turned into the car's own frame. Diffuse light, metallic base and lacquer each ask for
 * their own direction and sharpness through the build context, so the lacquer mirrors the trees while the base stays soft.
 */
export class Surroundings extends (THREE as unknown as { Node: new (type: string) => any }).Node {
  /** What cars mirror right now, and every lookup into it, to be pointed at another sky. */ static sky: THREE.Texture | null = null; static readonly looks = new Set<{ value: THREE.Texture }>();
  constructor(private gain: N, private own: Own = U) { super('vec3'); }
  /** A scene may bring its own surroundings: the car park does. The shader is built for each scene on its own. */
  setup(b: { scene?: THREE.Scene; context: { getUV(n: unknown, b: unknown): N; getTextureLevel(n: unknown): N } }): N {
    const U = this.own, hall = b.scene?.userData.hall as { map: THREE.Texture; gain: N; /** What moves past on top of that: lamps over the street. */ more?: (p: N, dir: N) => N } | undefined, level = b.context.getTextureLevel(this), d = U.carInv.mul(vec4(b.context.getUV(this, b), 0)).xyz.toVar(); if (hall) { // so close and so still that single flakes of metal in the paint catch the light
      const p = U.carInv.mul(vec4(positionWorld, 1)).xyz, flakes: N = level === roughness ? smoothstep(0.58, 0.80, noiseAt(vec2(p.x.add(p.y.mul(0.7)), p.z.sub(p.y.mul(0.6))).mul(3.3)).w).mul(metalness).mul(1.5).add(1) : float(1); const seen = pmremTexture(hall.map, d, level).mul(this.gain).mul(hall.gain).mul(flakes); return hall.more && level === clearcoatRoughness ? seen.add(hall.more(positionWorld, b.context.getUV(this, b)).mul(this.gain)) : seen;
    }
    let shade: N = float(1); if (level === roughness || level === clearcoatRoughness) { // what is mirrored, as opposed to soft light from all around
      // The picture shows a dense forest. Where it opens the trees stand further off, and more sky shows in the doors. The lacquer also sees single tree tops stream past
      const f = d.xz.length().max(1e-3).toVar(), rise = smoothstep(0, 0.12, d.y.div(f)).mul(U.canopy.sub(0.45).div(0.55)).mul(0.9).toVar(), L = U.carInv.mul(vec4(positionWorld, 1)).xyz; if (level === clearcoatRoughness) rise.addAssign(noiseAt(vec2(d.z.div(d.x.abs().max(0.15)).mul(9).add(U.travel).mul(NOISE), d.x.sign().mul(0.19))).x.sub(0.5).mul(0.8).mul(smoothstep(0.15, 0.4, d.x.abs().div(f))));
      // Low down the sides mirror the ground beside the car, and right next to it that lies in the car's own shade
      const out = L.x.abs().add(d.x.abs().div(d.y.negate().max(0.02)).mul(L.y.max(0))).sub(U.carHalf.x); shade = d.y.lessThan(0).select(mix(float(0.15), float(1), smoothstep(-0.1, 0.9, out)), float(1)); d.y.addAssign(rise.mul(f));
    }
    const look = pmremTexture(Surroundings.sky, d, level); Surroundings.looks.add(look as unknown as { value: THREE.Texture });
    return look.mul(this.gain).mul(shade).mul(U.canopy).add(vec3(0.036, 0.033, 0.029).mul(U.beam).mul(this.gain)); /* at night: what the lit road ahead throws back */
  }
}

const shared: Own = U;
/** The three materials all cars share. Built once; another car only brings other numbers. */
export class CarSkin {
  readonly front: THREE.Material; readonly both: THREE.Material; readonly glass: THREE.Material; readonly shadow: THREE.Material;
  constructor(V: CarValues, private own: Own = U) { this.front = this.solid(V, THREE.FrontSide); this.both = this.solid(V, THREE.DoubleSide); this.glass = this.clear(V); const s = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); s.positionNode = posed(V); this.shadow = s; }
  /** Dirt thrown up behind the wheels and along the sills, settling on flat surfaces, caked at the tail. */
  private dirt(V: CarValues, L: N) {
    const U = this.own;
    const n1 = noiseAt(vec2(L.x.add(L.z), L.y).mul(0.55)).toVar(), n2 = noiseAt(vec2(L.z.sub(L.x.mul(0.7)), L.y.mul(1.2)).mul(2.6)).toVar(), down = (hi: number, lo: number, x: N): N => float(1).sub(smoothstep(lo, hi, x)), arch = (z: N) => down(0.62, 0.30, vec2(L.z.sub(z), L.y.sub(0.80)).length()).mul(smoothstep(0.5, 0.75, L.x.abs()));
    const low = down(0.78, 0.20, L.y).add(arch(V.spots.x.sub(0.22)).mul(0.9)).add(arch(V.spots.y.sub(0.28)).mul(1.1)).add(float(1).sub(smoothstep(V.spots.z.negate().sub(0.02), V.spots.z.negate().add(0.48), L.z)).mul(0.75)).add(smoothstep(0.55, 1, normalWorld.y).mul(0.30));
    const amount = U.dirt.mul(low.mul(1.25).add(0.10)).toVar(), dirt = smoothstep(0.30, 0.95, amount.mul(n1.x.mul(0.9).add(0.45)).add(n2.y.mul(amount).mul(0.45))).mul(0.93).toVar(), mud = mix(vec3(0.255, 0.215, 0.160), vec3(0.130, 0.103, 0.072), U.wet).mul(U.salt.oneMinus()).add(vec3(0.30, 0.305, 0.31).mul(U.salt)).mul(n2.x.mul(0.5).add(0.75)).toVar(); return { n1, n2, amount, dirt, mud };
  }
  private table(V: CarValues) { const m = int(info().y.mul(255).add(0.5)); return { A: varying(V.a.element(m)), B: varying(V.b.element(m)), C: varying(V.c.element(m)), own: varying(raw(V)), /** Shade, heat of this wheel's disc, and the place on the livery. */ mix4: varying(vec4(info().x, V.heat.element(boneOf().sub(BONE.spin).clamp(0, 3)), attribute('tex', 'vec2'))) }; }
  private solid(V: CarValues, side: THREE.Side): THREE.Material {
    const U = this.own, m = new THREE.MeshPhysicalNodeMaterial({ side }), L = U.carInv.mul(vec4(positionWorld, 1)).xyz.toVar(), { A, B, C, own: P, mix4 } = this.table(V), ao = mix4.x, at = mix4.zw, is = (v: N, k: number): N => step(k - 0.5, v).mul(step(v, k + 0.5)), { n2, amount, dirt, mud } = this.dirt(V, L); m.positionNode = posed(V); if (U !== shared) m.userData.mate = true;
    const street = is(C.x, 3).toVar(), carbon = is(C.y, 5).toVar();
    const paint = is(C.x, 1).add(street).toVar(), lid = is(C.x, 2).toVar(), print = step(0.5, C.x).toVar(), cabin = step(0.5, C.y).sub(carbon).toVar(), tyre = is(C.z, 1).toVar(), rim = is(C.z, 2).toVar(), disc = is(C.w, GLOW.disc).toVar(), pipe = is(C.w, GLOW.pipe).toVar(), k = dirt.mul(B.z).toVar();
    // Metallic base under lacquer: darker and deeper at glancing angles; stickers stay flat colour
    const lt = V.paint.sample(at), facing = abs(normalWorld.dot(normalize(cameraPosition.sub(positionWorld))));
    // Keep the registration patch and the driver's original atlas. Project
    // vinyl in body space so adjacent panels and new parts line up.
    const plate = step(.018, at.x).mul(step(at.x, .127)).mul(step(.018, at.y)).mul(step(at.y, .066)).mul(step(1.4, P.z.abs()));
    const custom = street.mul(plate.oneMinus()).toVar();
    const panel = V.decals.sample(vec2(float(.5).sub(P.z.div(V.spots.z.mul(2))), float(1).sub(P.y)));
    const sideMask = panel.a.mul(smoothstep(.55, .74, P.x.abs())).toVar();
    const dx = P.x.abs().sub(.14).abs(), line = smoothstep(.090, .093, dx).oneMinus().add(smoothstep(.103, .106, dx).mul(smoothstep(.117, .120, dx).oneMinus())).mul(V.stripes.w);
    const pearl = A.xyz.add(A.zxy.mul(facing.oneMinus().pow(2)).mul(V.pearl).mul(.85));
    const printColor = mix(mix(pearl, panel.rgb, sideMask), V.stripes.xyz, line);
    const bare = max(line, sideMask).oneMinus().toVar();
    const metal = mix(lt.w.sub(.25).div(.75).clamp(0, 1), B.x.mul(bare), custom).toVar();
    const livery = mix(lt.xyz, printColor, custom).mul(mix(float(1), mix(float(1), facing.mul(.7875).add(.5775), metal), paint));
    // Two diagonals form the reflection of a woven carbon sheet in the
    // part's own coordinates. Fade the weave before it aliases at distance.
    const warp = vec2(P.x.add(P.z).add(P.y.mul(0.6)), P.z.sub(P.x).sub(P.y)).mul(155).toVar();
    const span = max(dFdx(warp).length(), dFdy(warp).length());
    const weave = sin(warp.x.mul(6.283)).mul(sin(warp.y.mul(6.283))).mul(smoothstep(0.12, 0.47, span).oneMinus()).mul(carbon).toVar();
    const finish = A.xyz.mul(weave.mul(0.34).add(1));
    // Tyres pick up the road colour on the tread, wheels get dusty
    const dusty = U.dirt.mul(n2.x.mul(0.6).add(0.45)).min(0.85).mul(rim).toVar(), tread = smoothstep(0.70, 0.95, at.y).mul(0.55).add(0.28).mul(U.dirt.mul(0.8).add(0.35)).min(0.9).mul(n2.x.mul(0.6).add(0.55)).min(1).mul(tyre), worn0 = mix(mix(mix(finish, livery, print), A.xyz, cabin), mud.mul(mix(float(1), float(0.85), tyre)), max(dusty, tread));
    // Street compound on a rally mesh gets three grooves and pale flank markings.
    const shoe = (c: N): N => { const r = P.yz.length(), w = P.x.abs().div(V.shod.z), on = V.shod.x.mul(tyre).toVar(), top = smoothstep(V.shod.y.sub(0.020), V.shod.y.sub(0.012), r), cut = float(1).sub(smoothstep(0.028, 0.050, w.sub(0.40).abs())).max(float(1).sub(smoothstep(0.028, 0.050, w))).mul(top), h = r.div(V.shod.y), arc = smoothstep(0.30, 0.34, P.y.div(r).abs()), line = smoothstep(0.782, 0.788, h).mul(float(1).sub(smoothstep(0.822, 0.828, h))).mul(arc).max(smoothstep(0.862, 0.866, h).mul(float(1).sub(smoothstep(0.872, 0.876, h)))).mul(smoothstep(0.55, 0.75, w)); return mix(c.mul(cut.mul(on).mul(0.75).oneMinus()), vec3(0.50, 0.49, 0.45), line.mul(on).mul(0.85)); }, base = shoe(worn0);
    m.colorNode = vec4(mix(base, mud, k), 1); m.roughnessNode = mix(mix(mix(mix(A.w, float(0.88), lid.mul(lt.w.oneMinus())) /* cloth, skin and paper of the crew share the helmets' picture */, float(0.30), metal.mul(paint)), float(0.9), dusty), float(0.93), k); m.metalnessNode = mix(B.x, metal.mul(0.78), paint).mul(k.oneMinus()); m.aoNode = mix(ao.mul(0.86).add(0.14), ao.mul(0.72).add(0.26), cabin).mul(U.ambient);
    const flip = side === THREE.DoubleSide ? frontFacing.select(float(1), float(-1)) : float(1), n = varying(normalize(U.carNow.mul(vec4(Fn(() => V.turns.element(boneOf()).mul(vec4(unfold(), 0)).xyz)(), 0)).xyz)).mul(flip); m.normalNode = toView(normalize(n));
    // Lower gloss on cut vinyl and satin carbon than on the painted panels.
    const vinyl = custom.mul(bare.oneMinus()).toVar();
    const gloss = float(0.035).add(street.mul(0.039)).add(vinyl.mul(0.15)).add(carbon.mul(0.11)).add(weave.mul(0.055));
    m.clearcoatNormalNode = toView(n); m.envNode = new Surroundings(B.w, U) as N; m.clearcoatNode = B.y.mul(k.oneMinus()).mul(mix(float(1), lt.w, lid)).mul(vinyl.mul(0.62).oneMinus()); m.clearcoatRoughnessNode = mix(gloss, float(0.5), dirt.add(amount.mul(0.12)).min(1));
    // What shines by itself. Metal that starts to glow: dark red first, then orange
    const extra = noiseAt(disc.greaterThan(0.5).select(P.yz.mul(2.6), L.xz.mul(2.1))).x.toVar();
    const ember = (h: N): N => mix(vec3(1, 0.018, 0.002), vec3(1, 0.20, 0.022), h.pow(1.4)).mul(h.pow(1.35)).mul(2.3), hub = P.yz.length(), ring = smoothstep(0.070, 0.112, hub).mul(float(1).sub(smoothstep(0.138, 0.158, hub)).mul(0.55).add(0.45)).mul(extra.mul(0.75).add(0.55)); /* hottest where the pads run, uneven, cool at the hub */
    const warm = mix4.y, hot = V.heat.element(int(4)), end = float(1).sub(smoothstep(0.02, 0.36, L.z.sub(V.spots.w).abs())), glowing = ember(warm.mul(ring.min(1.15)).mul(disc).add(hot.mul(end).mul(extra.mul(0.35).add(0.75)).mul(pipe)).clamp(0, 1).max(1e-4)).mul(disc.add(pipe.mul(0.8)));
    m.emissiveNode = glowing.add(V.head.mul(U.lamps.mul(9)).mul(is(C.w, GLOW.head))).add(vec3(1, 0.030, 0.012).mul(U.lamps.mul(1.5)).mul(is(C.w, GLOW.tail))).add(vec3(1, 0.055, 0.025).mul(U.brake.mul(17)).mul(is(C.w, GLOW.brake))).mul(k.mul(0.8).oneMinus());
    (m as unknown as { mrtNode: N }).mrtNode = mrt({ velocity: vec4(motion(V, U), 0, 1) }); return m;
  }
  private clear(V: CarValues): THREE.Material {
    const U = this.own, m = new THREE.MeshStandardNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }), L = U.carInv.mul(vec4(positionWorld, 1)).xyz.toVar(), { A, B, C } = this.table(V), { amount, dirt, mud } = this.dirt(V, L), nv = varying(normalize(U.carNow.mul(vec4(Fn(() => V.turns.element(boneOf()).mul(vec4(unfold(), 0)).xyz)(), 0)).xyz)).mul(frontFacing.select(float(1), float(-1))); m.positionNode = posed(V);
    // Moulded headlight and tail lenses. Keep the optical ridges on the
    // vehicle as it turns and filter them out before they can shimmer.
    const prism = L.x.add(L.z.mul(0.58)).mul(C.x).toVar();
    const footprint = max(abs(dFdx(prism)), abs(dFdy(prism)));
    const ridges = sin(prism.mul(6.283)).mul(smoothstep(0.1, 0.48, footprint).oneMinus()).toVar();
    const relief = U.carNow.mul(vec4(ridges.mul(0.045), 0, ridges.mul(0.026), 0)).xyz;
    m.normalNode = toView(nv.add(relief));
    // Seen from inside the glass is nearly clear
    const f = float(1).sub(abs(normalize(nv).dot(normalize(cameraPosition.sub(positionWorld))))).max(0).pow(5).mul(0.96).add(0.04), k = dirt.mul(B.z).add(amount.mul(0.10)).min(0.8).toVar(), out = frontFacing.select(float(1), float(0.12)).toVar(), body = max(max(f.mul(out), B.x.mul(out.mul(0.75).add(0.25))), k.mul(0.75)).toVar();
    // Windscreen (its solidity is 0.10 and its tint darker than that of the lamps): two clean fans left by the wipers, fine arcs inside them, dust and dried drops everywhere else
    const screen = varying(step(info().y.mul(255), MATERIALS.indexOf('glass_front') + 0.5).mul(step(MATERIALS.indexOf('glass_front') - 0.5, info().y.mul(255)))), fan = (w: N): N => vec2(L.x.sub(w.x), L.y.sub(w.y).mul(1.12)).length(), fa = fan(V.wiperA), fb = fan(V.wiperB), clean = (d: N, r: N): N => float(1).sub(smoothstep(r.sub(0.01), r.add(0.01), d)), wiped = max(clean(fa, V.wiperA.z), clean(fb, V.wiperB.z)), arcs = noiseAt(vec2(fa.min(fb).mul(5.5), 0.37)).x, spots = noiseAt(vec2(L.x, L.y).mul(2.3)).y, drops = smoothstep(0.66, 0.80, spots), film = noiseAt(vec2(L.x, L.y).mul(0.9)).x;
    const soil = mix(film.mul(0.26).add(0.10).add(drops.mul(0.30)), smoothstep(0.50, 0.85, arcs).mul(0.050).add(drops.mul(0.10)).add(0.012), wiped).mul(U.dirt.mul(1.6).add(0.35)).min(0.75).mul(screen).toVar(), share = soil.div(body.add(soil).max(0.001)).toVar();
    m.colorNode = vec4(mix(mix(A.xyz.mul(ridges.mul(0.17).add(1)), mud, k), mud, share), body.add(soil).min(mix(float(1), float(0.85), screen))); m.roughnessNode = mix(float(0.03), float(0.9), k); m.metalnessNode = float(0); m.envNode = new Surroundings(out, U) as N; m.aoNode = U.ambient; m.emissiveNode = U.haze.mul(vec3(0.62, 0.56, 0.47)).mul(share).mul(0.42).add(vec3(1, 0.012, 0.006).mul(U.brake.mul(0.10).add(U.lamps.mul(0.022))).mul(step(GLOW.lensRed - 0.5, C.w)));
    (m as unknown as { mrtNode: N }).mrtNode = mrt({ velocity: vec4(0, 0, 0, 0) }); /* what is behind the glass keeps its own motion */ return m;
  }
}

/** The ghost: rims of light with a hint of the paint inside. Its points move like those of any other car. */
export function pale(V: CarValues, o: { glow: N; strength: N; now: N; prev: N }): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ fog: false }), n = varying(normalize(o.now.mul(vec4(Fn(() => V.turns.element(boneOf()).mul(vec4(unfold(), 0)).xyz)(), 0)).xyz)), look = normalize(cameraPosition.sub(positionWorld)), edge = float(1).sub(normalize(n).dot(look).abs()).pow(2.2).toVar(), light = U.haze.mul(U.ambient).mul(n.y.mul(0.35).add(0.65)), mat = varying(info().y.mul(255)), t = varying(vec3(info().x, attribute('tex', 'vec2'))), c = mix(vec3(0.05), mix(V.paint.sample(t.yz).xyz, V.factory.xyz, V.factory.w), step(mat, 0.5)); m.positionNode = posed(V);
  m.colorNode = vec4(mix(mix(vec3(luminance(c)), c, 0.65).mul(light).mul(0.65), o.glow.mul(U.haze.mul(U.ambient).mul(0.8).add(0.05)), 0.36).add(o.glow.mul(edge).mul(U.haze.mul(U.ambient).mul(1.6).add(0.10))).mul(t.x.mul(0.5).add(0.5)), 1);
  // Away close to the lens, thinner on the faces than along the edges
  const close = smoothstep(1.6, 5.5, positionWorld.sub(cameraPosition).length()), share = mix(float(0.62), float(0.98), edge).mul(close).mul(o.strength); m.opacityNode = share.greaterThan(dither()).select(float(1), float(0)); m.alphaTest = 0.5;
  const old = varying(o.prev.mul(vec4(V.before.element(boneOf()).mul(vec4(raw(V), 1)).xyz, 1)).xyz), a = U.viewProj.mul(vec4(positionWorld, 1)), b = U.prevViewProj.mul(vec4(old, 1)); (m as unknown as { mrtNode: N }).mrtNode = mrt({ velocity: vec4(a.xy.div(a.w).sub(b.xy.div(b.w)), 0, 1) }); return m;
}
