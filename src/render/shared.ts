import * as THREE from 'three/webgpu';
import { cameraPosition, cameraViewMatrix, diffuseColor, diffuseContribution, Fn, floor, float, fract, If, ivec2, mat4, metalness, mix, mrt, normalize, normalView, normalWorld, positionViewDirection, positionWorld, renderGroup, roughness, screenCoordinate, smoothstep, texture, textureLoad, uniform, specularColor, specularColorBlended, specularF90, vec2, vec3, vec4 } from './tsl.ts';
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
  carInv: common(new THREE.Matrix4()), carPrev: common(new THREE.Matrix4()), carNow: common(new THREE.Matrix4()), carPrevInv: common(new THREE.Matrix4()), carOn: common(1), /** Half the car's width and length, for its shade. */ carHalf: common(new THREE.Vector2(0.78, 2.10)),
  viewProj: common(new THREE.Matrix4()), prevViewProj: common(new THREE.Matrix4()),
  invViewProj: common(new THREE.Matrix4()), eye: common(new THREE.Vector3()), /** Below 1 through a long lens: things look so much closer. */ lens: common(1), dirt: common(0), wet: common(0), brake: common(0), lamps: common(1),
  /** Winter: snow on what grows, below and above the snow line (metres). Zero in the forests. */ frost: common(new THREE.Vector2(0, 0)), snowline: common(1e4), peaks: common(0), /** The car's lamps at night: 0 by day or switched off. */ beam: common(0), /** What sticks to the car: 0 earth, 1 the grey film of salt and slush. */ salt: common(0), /** How much of the sky reaches the car, 1 in the open. */ canopy: common(1),
};

/** The light the whole sky throws on a matt surface, by the way the surface faces: nine colours (spherical harmonics) say it as well as a blurred picture of the sky. */
const SKY = Array.from({ length: 9 }, () => common(new THREE.Vector3()));
export function skyLight(n: N): N { const x = n.x, y = n.y, z = n.z; return SKY[0].add(SKY[1].mul(y)).add(SKY[2].mul(z)).add(SKY[3].mul(x)).add(SKY[4].mul(x.mul(y))).add(SKY[5].mul(y.mul(z))).add(SKY[6].mul(z.mul(z).mul(3).sub(1))).add(SKY[7].mul(x.mul(z))).add(SKY[8].mul(x.mul(x).sub(y.mul(y)))).max(0); }
class SkyLight extends THREE.LightingNode { override setup(b: N): undefined { const e = skyLight(normalWorld).toVar(); b.context.irradiance.addAssign(e); return undefined; } }
/** Light that bounces about in a hollow: dark corners of pale things are less dark. As in three.js. */
const bounced = (open: N, c: N): N => open.mul(c.mul(2.0404).sub(0.3324)).add(c.mul(-4.7951).add(0.6417)).mul(open).add(c.mul(2.7552).add(0.6903)).mul(open).max(open);
/**
 * How a matt surface throws light back. The usual model of three.js with everything left out that only polished things need: the table of a second and third
 * bounce between scratches, and shares of light that are below one step of the screen here. Needles, grass, earth and bark fill most of the picture.
 */
class Matt extends (THREE as unknown as { LightingModel: new () => { start(b: N): void } }).LightingModel {
  private nv!: N; private back!: N; private f0!: N; private f90!: N;
  constructor(private shine: N) { super(); }
  override start(b: N): void {
    this.nv = normalView.dot(positionViewDirection).clamp().toVar(); this.f90 = float(this.shine).toVar(); this.f0 = this.f90.mul(0.04);
    // Share of the sky's light that is mirrored, all directions together: two curves through the table of three.js, good to 0.01 for everything rougher than 0.3
    const v = this.nv, r = roughness, straight = r.mul(1.039).add(v.mul(0.7832)).sub(r.mul(v).mul(1.5282)).add(v.mul(v).mul(0.1741)).sub(r.mul(r).mul(0.6492)).add(0.3993), grazing = r.mul(-6.5136).sub(v.mul(3.892)).add(r.mul(v).mul(0.7808)).sub(v.mul(v).mul(6.0354)).add(r.mul(r).mul(0.7072)).add(0.6855).exp2(); this.back = this.f0.mul(straight).add(this.f90.mul(grazing)).toVar(); super.start(b);
  }
  direct({ lightDirection: L, lightColor, reflectedLight }: N): void {
    const nl = normalView.dot(L).clamp().toVar(), e = nl.mul(lightColor).toVar(), H = normalize(L.add(positionViewDirection)).toVar(), nh = normalView.dot(H).clamp().toVar(), vh = positionViewDirection.dot(H).clamp().toVar(), fr = vh.mul(-5.55473).sub(6.98316).mul(vh).exp2().toVar(), F = this.f0.mul(fr.oneMinus()).add(this.f90.mul(fr)).toVar(), a = roughness.mul(roughness).toVar(), a2 = a.mul(a).toVar(), nv = this.nv;
    const V = float(0.5).div(nl.mul(a2.add(a2.oneMinus().mul(nv.mul(nv))).sqrt()).add(nv.mul(a2.add(a2.oneMinus().mul(nl.mul(nl))).sqrt())).max(1e-6)), d = nh.mul(nh).mul(a2.sub(1)).add(1).toVar(), D = a2.div(d.mul(d)).mul(1 / Math.PI);
    reflectedLight.directDiffuse.addAssign(e.mul(diffuseContribution).mul(F.oneMinus()).mul(1 / Math.PI)); reflectedLight.directSpecular.addAssign(e.mul(F.mul(V).mul(D)));
  }
  indirect(b: N): void { const { ambientOcclusion: ao, irradiance, reflectedLight } = b.context; reflectedLight.indirectDiffuse.addAssign(irradiance.mul(bounced(ao, diffuseContribution)).mul(diffuseContribution).mul(this.back.oneMinus()).mul(1 / Math.PI)); reflectedLight.indirectSpecular.addAssign(irradiance.mul(this.back).mul(ao).mul(1 / Math.PI)); }
}
/**
 * Standard material whose surface shine can be turned down. Needles, grass and gravel shade their own highlights; at full strength a low sun in front
 * of the lens turns them all white. Unless it is `glossy`, it takes the light of the sky from nine numbers instead of several lookups per pixel.
 */
export class RoughMaterial extends THREE.MeshStandardNodeMaterial {
  shine: N = 0.2; glossy = false; /** Fine and busy, like needles: its shadows make do with fewer samples. */ leafy = false; /** Share of the sun it gets by the big shadow map, if it does not ask that pixel by pixel. */ sunShare: N = null;
  setupSpecular(): void { const s = float(this.shine).toVar(), f = vec3(0.04).mul(s); specularColor.assign(f); specularColorBlended.assign(f); specularF90.assign(s); }
  setupLightingModel(): N { return this.glossy ? (super.setupLightingModel as () => N)() : new Matt(this.shine); }
  /** Without the extra roughness three.js gives to edges of polished things. */
  setupVariants(b: N): void { if (this.glossy) { (super.setupVariants as (b: N) => void)(b); return; } metalness.assign(float(0)); roughness.assign(float(this.roughnessNode ?? 1).max(0.045)); diffuseContribution.assign(diffuseColor.xyz); }
  setupEnvironment(b: N): N { return this.glossy ? (super.setupEnvironment as (b: N) => N)(b) : new SkyLight(); }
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
export const toView = (n: N): N => normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);

/** Motion vectors from world position: exact for everything static, and for the car through its own previous pose. */
const motion = (prevWorld: N): N => { const a = U.viewProj.mul(vec4(positionWorld, 1)), b = U.prevViewProj.mul(vec4(prevWorld, 1)); return a.xy.div(a.w).sub(b.xy.div(b.w)); };
export const staticVelocity = (): N => motion(positionWorld);
export const carVelocity = (): N => motion(U.carPrev.mul(U.carInv).mul(vec4(positionWorld, 1)).xyz);
export const carMRT = (): N => mrt({ velocity: vec4(carVelocity(), 0, 1) });
export const noMotionMRT = (): N => mrt({ velocity: vec4(0, 0, 0, 0) });

/** Screen-door fade that temporal anti-aliasing turns into a smooth blend. */
export const dither = (): N => fract(vec3(0.06711056, 0.00583715, 52.9829189).x.mul(screenCoordinate.x).add(float(0.00583715).mul(screenCoordinate.y)).fract().mul(52.9829189).add(U.time.mul(7.13)));

/** Haze: thicker low down, brighter towards the sun. */
export const hazeColor = (dir: N): N => { const s = dir.dot(U.sunDir).max(0).toVar(); return mix(U.haze, U.glow, s.pow(6).mul(0.40)).mul(mix(float(1), float(0.86), smoothstep(0.02, 0.45, dir.y))); };
export const hazeAmount = (p: N): N => Fn(([w]: [N]) => {
  const d = w.sub(cameraPosition).toVar(), l = d.length().toVar(), k = float(0.030), h0 = cameraPosition.y.sub(U.fogHeight).max(-10).toVar(), dy = d.y.mul(k).toVar();
  const slope = dy.abs().greaterThan(1e-3).select(float(1).sub(dy.negate().exp()).div(dy), float(1)); // height falloff integrated along the ray
  return float(1).sub(l.mul(U.fogDensity).mul(h0.mul(k).negate().exp()).mul(slope).negate().exp()).clamp(0, 0.985);
})(p);

/** Darkening of the ground under and beside the car. */
export const carShade = (p: N): N => Fn(([w]: [N]) => {
  const q = U.carInv.mul(vec4(w, 1)).xyz.toVar(), d = vec2(q.x.abs().sub(U.carHalf.x), q.z.abs().sub(U.carHalf.y)).max(0).length(), up = smoothstep(0.75, -0.05, q.y.abs());
  return mix(float(1), smoothstep(-0.16, 0.90, d).mul(0.95).add(0.05), up.mul(U.carOn));
})(p);
export { mat4 };
