import * as THREE from 'three/webgpu';
import { cameraPosition, cameraViewMatrix, dFdx, dFdy, diffuseColor, diffuseContribution, Fn, floor, float, fract, If, ivec2, mat4, metalness, mix, mrt, normalize, normalView, normalWorld, pmremTexture, positionViewDirection, positionWorld, reflect, renderGroup, roughness, screenCoordinate, smoothstep, texture, textureLoad, uniform, varying, specularColor, specularColorBlended, specularF90, vec2, vec3, vec4 } from './tsl.ts';
import { WORLD } from '../game/layout.ts';
import { sharedByAll } from './onebuffer.ts';
import { MAP_N, type SkyInfo, type World } from './assets.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type N = any;

/** A value that is the same for everything in a picture. It is sent once per pass; without a group of its own every single object would get a copy of it. */
export const common = (v: unknown): N => sharedByAll(uniform(v).setGroup(renderGroup));
/** What all materials share. */
export const U = {
  time: common(0), wind: common(new THREE.Vector2(0.8, 0.6)),
  sunDir: common(new THREE.Vector3(0, 1, 0)), sunColor: common(new THREE.Color(1, 1, 1)), haze: common(new THREE.Color(1, 1, 1)), glow: common(new THREE.Color(1, 1, 1)), zenith: common(new THREE.Color(1, 1, 1)),
  fogDensity: common(0.0021), fogHeight: common(0), ambient: common(1),
  /** World to car and back for reflections, contact shade and motion. */
  carInv: common(new THREE.Matrix4()), carPrev: common(new THREE.Matrix4()), carNow: common(new THREE.Matrix4()), carPrevInv: common(new THREE.Matrix4()), carOn: common(1), neon: common(new THREE.Color(0)), axle: common(0), /** Half the car's width and length, for its shade. */ carHalf: common(new THREE.Vector2(0.78, 2.10)),
  viewProj: common(new THREE.Matrix4()), prevViewProj: common(new THREE.Matrix4()),
  invViewProj: common(new THREE.Matrix4()), eye: common(new THREE.Vector3()), /** Below 1 through a long lens: things look so much closer. */ lens: common(1), dirt: common(0), wet: common(0), brake: common(0), lamps: common(1),
  /** Winter: snow on what grows, below and above the snow line (metres). Zero in the forests. */ frost: common(new THREE.Vector2(0, 0)), snowline: common(1e4), peaks: common(0), /** The car's lamps at night: 0 by day or switched off. */ beam: common(0), /** What sticks to the car: 0 earth, 1 the grey film of salt and slush. */ salt: common(0), /** Grass burnt by the sun, 0-1, and the colour of dust. */ parched: common(0), /** The bare trees are birches, 0 or 1. */ birch: common(0), /** 1 in the lands with groves of their own, whose woods are drawn a little differently. */ lush: common(0), /** Tone of the trees of a land against their pictures: leafy ones and those of the last kinds close by, then the same two far away. 1 in the forest. */ leaves: common(new THREE.Vector4(1, 1, 1, 1)), dust: common(new THREE.Color(0.70, 0.625, 0.515)), /** How much of the sky reaches the car, 1 in the open. */ canopy: common(1), /** How strongly the car drags the air along, 0-1. */ wake: common(0), /** Metres driven, starting again wherever the noise does. */ travel: common(0), /** How fast the pattern of things that fade changes, 0 where no smoothing over time adds it up. */ sweep: common(7.13),
  /** In the city: 1 there and 0 elsewhere, and how high the ground under the car is; and the light of its lamps around the car. */ town: common(new THREE.Vector2(0, 0)), townLight: common(new THREE.Color(0, 0, 0)),
  /** From where trees choose their shape, their picture and its side: the camera. tests/visual/flicker.ts holds it still. */ judge: common(new THREE.Vector3()),
  /** The middle of what gets sharp shadows. It glides along with the car, while the map itself is only drawn again every few metres. */ focus: common(new THREE.Vector3()), /** Metres from there in which every tree is sure to stand in that map with all its leaves, and in which there is sure to be a map at all. */ sharp: common(new THREE.Vector2(25, 37)),
  /** From the graphics page. How far relief reaches, against 1; metres to the last grass; share of the undergrowth that is shown; how far the loose stones reach, against 1; wet roads mirror sky and trees, 0 or 1. */ relief: common(1), meadow: common(135), dense: common(1), pebbles: common(1), mirrors: common(1),
};

/** The light the whole sky throws on a matt surface, by the way the surface faces: nine colours (spherical harmonics) say it as well as a blurred picture of the sky. */
const SKY = Array.from({ length: 9 }, () => common(new THREE.Vector3()));
export function skyLight(n: N): N { const x = n.x, y = n.y, z = n.z; return SKY[0].add(SKY[1].mul(y)).add(SKY[2].mul(z)).add(SKY[3].mul(x)).add(SKY[4].mul(x.mul(y))).add(SKY[5].mul(y.mul(z))).add(SKY[6].mul(z.mul(z).mul(3).sub(1))).add(SKY[7].mul(x.mul(z))).add(SKY[8].mul(x.mul(x).sub(y.mul(y)))).max(0); }
class SkyLight extends THREE.LightingNode { override setup(b: N): undefined { const m = b.material as RoughMaterial, e = m.corner ? varying(skyLight(m.corner)) : skyLight(facingOf(b)).toVar(); b.context.irradiance.addAssign(e); return undefined; } }
/** Light that bounces about in a hollow: dark corners of pale things are less dark. As in three.js. */
const bounced = (open: N, c: N): N => open.mul(c.mul(2.0404).sub(0.3324)).add(c.mul(-4.7951).add(0.6417)).mul(open).add(c.mul(2.7552).add(0.6903)).mul(open).max(open);
/**
 * How a matt surface throws light back. The usual model of three.js with everything left out that only polished things need: the table of a second and third
 * bounce between scratches, and shares of light that are below one step of the screen here. Needles, grass, earth and bark fill most of the picture.
 */
class Matt extends (THREE as unknown as { LightingModel: new () => { start(b: N): void } }).LightingModel {
  protected nv!: N; protected back!: N; protected f0!: N; protected f90!: N;
  constructor(private shine: N) { super(); }
  override start(b: N): void {
    this.nv = normalView.dot(positionViewDirection).clamp().toVar(); this.f90 = float(this.shine).toVar(); this.f0 = this.f90.mul(0.04);
    // Share of the sky's light that is mirrored, all directions together: two curves through the table of three.js, good to 0.01 for everything rougher than 0.3
    this.back = this.thrown().toVar(); super.start(b);
  }
  /** Share of the surroundings' light that comes back without going into the surface. */
  protected thrown(): N {
    const v = this.nv, r = roughness, straight = r.mul(1.039).add(v.mul(0.7832)).sub(r.mul(v).mul(1.5282)).add(v.mul(v).mul(0.1741)).sub(r.mul(r).mul(0.6492)).add(0.3993), grazing = r.mul(-6.5136).sub(v.mul(3.892)).add(r.mul(v).mul(0.7808)).sub(v.mul(v).mul(6.0354)).add(r.mul(r).mul(0.7072)).add(0.6855).exp2(); return this.f0.mul(straight).add(this.f90.mul(grazing));
  }
  /** Soft light that comes from many places at once leaves no highlight on something matt. */ protected dull = true;
  direct({ lightDirection: L, lightColor, reflectedLight, lightNode }: N): void {
    const nl = normalView.dot(L).clamp().toVar(), e = nl.mul(lightColor).toVar(); if (this.dull && lightNode?.light?.soft) { reflectedLight.directDiffuse.addAssign(e.mul(diffuseContribution).mul(1 / Math.PI)); return; }
    const H = normalize(L.add(positionViewDirection)).toVar(), nh = normalView.dot(H).clamp().toVar(), vh = positionViewDirection.dot(H).clamp().toVar(), fr = vh.mul(-5.55473).sub(6.98316).mul(vh).exp2().toVar(), F = this.f0.mul(fr.oneMinus()).add(this.f90.mul(fr)).toVar(), a = roughness.mul(roughness).toVar(), a2 = a.mul(a).toVar(), nv = this.nv;
    const V = float(0.5).div(nl.mul(a2.add(a2.oneMinus().mul(nv.mul(nv))).sqrt()).add(nv.mul(a2.add(a2.oneMinus().mul(nl.mul(nl))).sqrt())).max(1e-6)), d = nh.mul(nh).mul(a2.sub(1)).add(1).toVar(), D = a2.div(d.mul(d)).mul(1 / Math.PI);
    reflectedLight.directDiffuse.addAssign(e.mul(diffuseContribution).mul(F.oneMinus()).mul(1 / Math.PI)); reflectedLight.directSpecular.addAssign(e.mul(F.mul(V).mul(D)));
  }
  indirect(b: N): void { const { ambientOcclusion: ao, irradiance, reflectedLight } = b.context; reflectedLight.indirectDiffuse.addAssign(irradiance.mul(bounced(ao, diffuseContribution)).mul(diffuseContribution).mul(this.back.oneMinus()).mul(1 / Math.PI)); reflectedLight.indirectSpecular.addAssign(irradiance.mul(this.back).mul(ao).mul(1 / Math.PI)); }
}
/**
 * Wet gravel, puddles, ice and old tarmac: matt as above, but smooth enough to mirror. A mirror this flat never shows the sky that stands over a wall of trees. So the map of
 * the open sky is asked a little way ahead in the direction that is mirrored, and where trees stand there the road mirrors them, dark, and keeps its bright streak
 * for the gap in which the road runs on.
 */
class Wet extends Matt {
  protected override dull = false;
  constructor(shine: N, private open: N) { super(shine); }
  /** After Karis: right for all degrees of smoothness. */
  protected override thrown(): N { const q = roughness.mul(vec4(-1, -0.0275, -0.572, 0.022)).add(vec4(1, 0.0425, 1.04, -0.04)).toVar(), a = q.x.mul(q.x).min(this.nv.mul(-9.28).exp2()).mul(q.x).add(q.y).toVar(); return this.f0.mul(a.mul(-1.04).add(q.z)).add(this.f90.mul(a.mul(1.04).add(q.w))); }
  override indirect(b: N): void {
    const { ambientOcclusion: ao, irradiance, reflectedLight } = b.context, n = facingOf(b), R = reflect(positionWorld.sub(cameraPosition).normalize(), n).toVar(), f = R.xz.length().max(0.05).toVar(), up = R.y.max(0.01).div(f).toVar(), there = texture(W.skyTex, mapUV(positionWorld.xz.add(R.xz.div(f).mul(18)))).level(2).r, w = roughness.mul(0.6).add(0.10).toVar(), tops = smoothstep(0.75, 0.25, there).mul(0.95).toVar(), free = smoothstep(tops.sub(w), tops.add(w), up);
    const look = pmremTexture(RoughMaterial.sky, vec3(R.x, R.y.max(0.02), R.z), roughness), above = vec3(0).toVar(); RoughMaterial.looks.add(look as unknown as { value: THREE.Texture }); If(U.mirrors.greaterThan(0.5), () => { above.assign(look); }).Else(() => { above.assign(skyLight(vec3(R.x, R.y.max(0.02), R.z)).mul(1 / Math.PI)); }); /* the sky without its clouds */ const own = ao.div(this.open.max(0.05)).min(1).toVar(), held = this.nv.add(own).pow(roughness.mul(-16).sub(1).exp2()).sub(1).add(own).clamp(0, 1);
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(bounced(ao, diffuseContribution)).mul(diffuseContribution).mul(this.back.oneMinus()).mul(1 / Math.PI)); reflectedLight.indirectSpecular.addAssign(mix(U.haze.mul(vec3(0.16, 0.18, 0.15)), above, free).mul(this.back).mul(held).mul(U.ambient));
  }
}
/**
 * Standard material whose surface shine can be turned down. Needles, grass and gravel shade their own highlights; at full strength a low sun in front
 * of the lens turns them all white. Unless it is `glossy`, it takes the light of the sky from nine numbers instead of several lookups per pixel.
 */
export class RoughMaterial extends THREE.MeshStandardNodeMaterial {
  /** What wet roads mirror right now, and every lookup into it, to be pointed at another sky. */ static sky: THREE.Texture | null = null; static readonly looks = new Set<{ value: THREE.Texture }>(); static under(sky: THREE.Texture): void { this.sky = sky; for (const q of this.looks) q.value = sky; }
  shine: N = 0.2; /** Smooth enough to mirror. */ glossy = false; /** Height of the ground against its average, see StageShadowNode. */ low: N = null; /** Which way its corners face, if nothing finer turns the surface: then they are enough for the soft light of the sky. */ corner: N = null; /** How open the sky is above. */ open: N = null; /** Fine and busy, like needles: its shadows make do with fewer samples. */ leafy = false; /** Its corners lie so close together that the air in front of it can be worked out there. */ airy = false; /** Share of the sun it gets by the big shadow map, if it does not ask that pixel by pixel. */ sunShare: N = null; /** Share of the sun that is left by its own leaves, by how squarely it faces the sun. For trees whose shadow map does not know that. */ own: ((high: N) => N) | null = null;
  setupSpecular(): void { const s = float(this.shine).toVar(), f = vec3(0.04).mul(s); specularColor.assign(f); specularColorBlended.assign(f); specularF90.assign(s); }
  setupLightingModel(): N { return this.glossy ? new Wet(this.shine, this.open ?? float(1)) : new Matt(this.shine); }
  /** Without the extra roughness three.js gives to edges of polished things. */
  setupVariants(b: N): void {
    metalness.assign(float(0)); diffuseContribution.assign(diffuseColor.xyz); const r = float(this.roughnessNode ?? 1).max(0.045); if (!this.glossy) { roughness.assign(r); return; }
    // Bumps smaller than a pixel make it rougher instead of glittering
    const n = facingOf(b), dx = dFdx(n).toVar(), dy = dFdy(n).toVar(); roughness.assign(r.pow(4).add(dx.dot(dx).add(dy.dot(dy)).mul(0.5).min(0.18)).sqrt().sqrt());
  }
  setupEnvironment(): N { return new SkyLight(); }
}

export let W!: World;
export function setWorld(w: World, sky: SkyInfo): void { W = w; U.sunDir.value.copy(sky.sun); U.haze.value.copy(sky.haze).multiply(new THREE.Color(0.95, 1.0, 1.05)); U.glow.value.copy(sky.glow); U.zenith.value.copy(sky.zenith); SKY.forEach((u, i) => u.value.copy(sky.matt[i])); }

const HALF = WORLD / 2, CELL = WORLD / MAP_N;
export const mapUV = (xz: N): N => xz.add(HALF).div(WORLD);

/** Ground height with manual filtering, so it works in vertex shaders on both backends. */
export const heightAt = (xz: N): N => Fn(([p]: [N]) => {
  const t = p.add(HALF).div(CELL).sub(0.5).toVar(), i = floor(t).toVar(), f = fract(t).toVar(), b = ivec2(i).toVar(), m = ivec2(MAP_N - 1), z = ivec2(0);
  const L = (x: number, y: number) => textureLoad(W.heightTex, b.add(ivec2(x, y)).clamp(z, m), 0).r;
  return mix(mix(L(0, 0), L(1, 0), f.x), mix(L(0, 1), L(1, 1), f.x), f.y);
})(xz);

/** Terrain normal in world space, from the map. */
export const mapNormal = (xz: N): N => { const n = texture(W.normalTex, mapUV(xz)).xy.sub(0.5).mul(2).toVar(); return vec3(n.x, n.dot(n).oneMinus().max(0.04).sqrt(), n.y); };
export const skyAt = (xz: N): N => texture(W.skyTex, mapUV(xz)).r;
/** A direction in the world, of any length, as the normal of a material. It is kept as it was in `world`, so that nobody has to turn it back. */
export const toView = (n: N): N => { const world = normalize(n).toVar(); return Object.assign(cameraViewMatrix.mul(vec4(world, 0)).xyz, { world }); };
/** Which way the surface faces in the world. */
export const facingOf = (b: N): N => b.material.normalNode?.world ?? normalWorld;
/** Several numbers that only change from corner to corner, four to a parcel: a card has just sixteen places for such parcels. */
export const bundle = (...x: N[]): N[] => { const out: N[] = []; for (let i = 0; i < x.length; i += 4) { const q = [0, 1, 2, 3].map(k => x[i + k] ?? float(0)), v = varying(vec4(q[0], q[1], q[2], q[3])); out.push(v.x, v.y, v.z, v.w); } return out.slice(0, x.length); };

/** Motion vectors from world position: exact for everything static, and for the car through its own previous pose. */
export const moved = (now: N, was: N): N => { const a = varying(U.viewProj.mul(vec4(now, 1)).xyw), b = varying(U.prevViewProj.mul(vec4(was, 1)).xyw); /* before the division both are straight lines across a triangle, so its corners say it exactly */ return a.xy.div(a.z).sub(b.xy.div(b.z)); };
const motion = (prevWorld: N): N => moved(positionWorld, prevWorld);
export const staticVelocity = (): N => motion(positionWorld);
export const carVelocity = (): N => motion(U.carPrev.mul(U.carInv).mul(vec4(positionWorld, 1)).xyz);
export const carMRT = (): N => mrt({ velocity: vec4(carVelocity(), 0, 1) });
export const noMotionMRT = (): N => mrt({ velocity: vec4(0, 0, 0, 0) });

/** Screen-door fade that temporal anti-aliasing turns into a smooth blend. Without that its pattern stands still, or everything that fades would seethe. */
const gradientNoise = (x: N, y: N): N => x.mul(0.06711056).add(y.mul(0.00583715)).fract().mul(52.9829189);
export const dither = (): N => fract(gradientNoise(screenCoordinate.x, screenCoordinate.y).add(U.time.mul(U.sweep)));
/** Independent of the temporal distance mask. A fixed camera keeps the same side of each tree. */
export const angleDither = (): N => fract(gradientNoise(screenCoordinate.y, screenCoordinate.x.negate()));

/** Haze: thicker low down, brighter towards the sun. */
export const hazeColor = (dir: N): N => { const s = dir.dot(U.sunDir).max(0).toVar(); return mix(U.haze, U.glow, s.pow(6).mul(0.40)).add(U.glow.mul(s.pow(90).mul(0.7))).mul(mix(float(1), float(0.86), smoothstep(0.02, 0.45, dir.y))); };
export const hazeAmount = (p: N): N => Fn(([w]: [N]) => {
  const d = w.sub(cameraPosition).toVar(), l = d.length().toVar(), k = float(0.030), h0 = cameraPosition.y.sub(U.fogHeight).max(-10).toVar(), dy = d.y.mul(k).toVar();
  const slope = dy.abs().greaterThan(1e-3).select(float(1).sub(dy.negate().exp()).div(dy), float(1)); // height falloff integrated along the ray
  // Banks of mist drift slowly through the hollows, none close by and none up on the slopes
  const bank = w.x.mul(0.031).add(w.z.mul(0.017).sin().mul(1.9)).add(U.time.mul(0.03)).sin().mul(w.z.mul(0.027).add(w.x.mul(0.013).sin().mul(1.7)).sub(U.time.mul(0.02)).sin()), more = smoothstep(25, 90, l).mul(w.y.sub(U.fogHeight).max(0).mul(-0.10).exp()).mul(bank.mul(0.6).add(0.6)).add(1);
  return float(1).sub(l.mul(U.fogDensity).mul(more).mul(h0.mul(k).negate().exp()).mul(slope).negate().exp()).clamp(0, 0.985);
})(p);

/** Darkening of the ground under and beside the car. */
export const carShade = (p: N): N => Fn(([w]: [N]) => {
  const q = U.carInv.mul(vec4(w, 1)).xyz.toVar(), d = vec2(q.x.abs().sub(U.carHalf.x), q.z.abs().sub(U.carHalf.y)).max(0).length(), up = smoothstep(0.75, -0.05, q.y.abs());
  return mix(float(1), smoothstep(-0.16, 0.90, d).mul(0.95).add(0.05), up.mul(U.carOn));
})(p);
export { mat4 };


/** Irradiance from a rectangular bank of tubes, evaluated on the actual
 * receiving surface so the pool follows uneven tarmac and fades on jumps. */
export function underglow(p: N): N {
  const local = U.carInv.mul(vec4(p, 1)).xyz.toVar();
  const edge = local.xz.abs().sub(U.carHalf).add(.08);
  const reach = edge.max(0).length().toVar();
  const wheel = vec2(local.x.abs().sub(U.carHalf.x), local.z.abs().sub(U.axle)).length();
  return U.neon.mul(smoothstep(.15,.55,wheel)).mul(float(1).div(reach.mul(reach).mul(19).add(1)))
    .mul(smoothstep(.35, 1.15, reach).oneMinus()).mul(smoothstep(.06, .48, local.y.abs()).oneMinus()).mul(U.carOn);
}
