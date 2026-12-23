import * as THREE from 'three/webgpu';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { taau } from 'three/addons/tsl/display/TAAUNode.js';
import { FEEL } from '../game/speedfeel.ts';
import { type N, staticVelocity, U } from './shared.ts';
import { convertToTexture, getViewPosition, projectionDepth, viewZToPerspectiveDepth, dot, float, Fn, fract, Loop, luminance, mix, mrt, normalize, output, pass, renderOutput, rtt, screenCoordinate, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from './tsl.ts';
import type { StageShadowNode } from './sky.ts';

/**
 * Depth that last frame's surface should have now. three.js assumes that nothing moves but the camera, which throws away the
 * smoothing on everything that travels with it: the car, and the whole cockpit. Whatever was inside the car now moves along with it.
 */
function depthBefore(r: N, at: N, nf: N): N {
  const p = r.previousCameraWorldMatrix.mul(vec4(getViewPosition(at, projectionDepth(r.previousDepthNode.sample(at).r, nf.x, nf.y), r.previousCameraProjectionMatrixInverse), 1)).xyz.toVar(), q = U.carPrevInv.mul(vec4(p, 1)).xyz.toVar();
  const inCar = q.x.abs().lessThan(1.15).and(q.y.greaterThan(q.z.abs().sub(1.6).max(0).mul(0.16).add(0.10))).and(q.y.lessThan(1.95)).and(q.z.abs().lessThan(2.34)), now = inCar.select(U.carNow.mul(vec4(q, 1)).xyz, p);
  return viewZToPerspectiveDepth(r.cameraViewMatrix.mul(vec4(now, 1)).z, nf.x, nf.y);
}

/** Scene at reduced resolution -> temporal upscaling -> motion blur -> bloom -> film response -> lens and grain. */
export class Post {
  readonly pipeline: THREE.RenderPipeline; private scenePass: N; private compose: (shafts: N | null) => N; private depthTex: N; private shutter = uniform(0.34); /** Speed effects, 0..1. */ readonly rush = uniform(0); /** Share of each new frame in the smoothed picture. */ readonly blend = uniform(0.03); readonly exposure = uniform(1); private grain = uniform(0.5); scale = 1;
  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, opt: { taa: boolean; samples: number; scale: number }) {
    const sp = this.scenePass = pass(scene, camera, { samples: 0 }); // Motion follows each material's own blending, so see-through dust can leave the motion behind it untouched
    const targets = mrt({ output, velocity: vec4(staticVelocity(), 0, 1) }); targets.setBlendMode('velocity', new (THREE as unknown as { BlendMode: new (b: number) => object }).BlendMode((THREE as unknown as { MaterialBlending: number }).MaterialBlending)); sp.setMRT(targets); this.setScale(opt.scale);
    const col = sp.getTextureNode('output'), depth = sp.getTextureNode('depth'), vel = sp.getTextureNode('velocity');
    const aa: N = opt.taa ? (taau as unknown as (...a: N[]) => N)(col, depth, vel, camera) : col, src = opt.taa ? aa.getTextureNode() : col; if (opt.taa) { // A depth step counts relative to its distance. The fixed limits would take a tree 100 m away and the sky behind it for one surface
      // Taken from the nearest thing around the pixel, so that the gaps between branches keep their history too
      const px = vec2(1).div(vec2(depth.size())), near = [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => depth.sample(screenUV.add(px.mul(vec2(x, y)))).r as N).reduce((a, b) => a.min(b)), share = float(1).sub(near).toVar(); aa.depthThreshold = share.mul(0.009).add(2e-6); aa.edgeDepthDiff = share.mul(0.12).add(3e-6); aa.currentFrameWeight = this.blend; aa._reprojection.getPreviousDepth = (at: N, nf: N): N => depthBefore(aa._reprojection, at, nf); }
    // Motion blur: samples along the pixel's own motion, ignoring things that move much less (the car against the background)
    const n = opt.samples, blurred = Fn(() => {
      // Speed: longer streaks towards the edges, along the real motion, so the middle of the road stays sharp
      const eu = screenUV.sub(0.5).mul(vec2(1.25, 1)), more = smoothstep(0.16, 0.62, eu.length()).mul(this.rush.mul(FEEL.edge)).add(1).mul(this.shutter).toVar(), cap = this.rush.mul(FEEL.streak).add(0.055).toVar(), vs = vel.sample(screenUV).xy.toVar(), /* parts marked as new, see flames.ts, stay as they are */ v0 = vs.length().greaterThan(5).select(vec2(0), vs).mul(vec2(0.5, -0.5)).mul(more).toVar(), l = v0.length().toVar(), v = v0.mul(l.min(cap).div(l.max(1e-5))).toVar(), j = fract(dot(screenCoordinate.xy, vec2(0.7548, 0.5698)).add(U.time.mul(3.7))).sub(0.5).toVar(), len = v.length().toVar(), fast = smoothstep(0.005, 0.014, len).toVar(), /* strongly blurred parts read the plain picture: ground that was hidden a frame ago carries the upscaler's grid */ c = src.sample(screenUV).toVar(), sum = c.xyz.toVar(), wt = float(1).toVar();
      for (let i = 0; i < n; i++) { const o = screenUV.add(v.mul(float((i + 0.5) / n - 0.5).add(j.div(n)))), vo = vel.sample(o).xy.length(), w = smoothstep(0.25, 0.6, vo.greaterThan(5).select(float(0), vo.mul(0.5).mul(more)).min(cap).div(len.max(1e-5))).mul(smoothstep(0.0004, 0.0012, len)); sum.addAssign(mix(src.sample(o).xyz, col.sample(o).xyz, fast).mul(w)); wt.addAssign(w); }
      return vec4(sum.div(wt), 1);
    })();
    const base: N = n > 0 ? convertToTexture(blurred) : src, glow = (bloom as unknown as (...a: N[]) => N)(base, 0.16, 0.55, 1.6);
    this.depthTex = depth;
    this.compose = (shafts: N | null) => Fn(() => {
      const u = screenUV.sub(0.5).toVar(), r2 = dot(u, u).toVar(), ca = u.mul(r2).mul(this.rush.mul(FEEL.fringe).add(0.0045)); const c = vec3(base.sample(screenUV.add(ca)).x, base.sample(screenUV).y, base.sample(screenUV.sub(ca)).z).add(glow.xyz).toVar();
      if (shafts) { const px = vec2(1).div(vec2(shafts.size())).toVar(), s = vec3(0).toVar(); for (const [x, y] of [[-1.2, -0.5], [0.5, -1.2], [1.2, 0.5], [-0.5, 1.2], [0, 0]]) s.addAssign(shafts.sample(screenUV.add(px.mul(vec2(x, y)))).xyz); c.addAssign(s.mul(0.145)); }
      c.mulAssign(this.exposure.mul(float(1).sub(r2.mul(this.rush.mul(FEEL.vignette).add(0.55)))));
      const o = renderOutput(vec4(c, 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).xyz.toVar();
      // Grade: deeper shadows, a little more colour, warm highlights
      const g0 = o.sub(0.47).mul(1.41).add(0.466).clamp(0, 1).toVar(), g = g0.add(smoothstep(0.60, 0.92, luminance(g0)).mul(0.09)).min(1).toVar(), y = luminance(g), s = mix(vec3(y), g, 0.98).mul(mix(vec3(0.91, 1.0, 1.07), vec3(0.985, 1.0, 1.01), smoothstep(0.0, 0.7, y))).toVar();
      const h = fract(vec3(screenCoordinate.xyx).mul(vec3(0.1031, 0.1030, 0.0973)).add(U.time.mul(vec3(1.7, 2.3, 3.1)))).toVar(), k = h.add(dot(h, h.yzx.add(33.33))), gn = fract(k.x.add(k.y).mul(k.z)).sub(0.5);
      return vec4(s.add(gn.mul(0.055).mul(this.grain).mul(y.oneMinus().mul(0.7).add(0.3))), 1);
    })();
    const dbg = new URLSearchParams(location.search).get('dbg'), shown: N = dbg === 'vel' ? vec4(vel.sample(screenUV).xy.abs().mul(4), 0, 1) : dbg === 'raw' ? renderOutput(vec4(col.sample(screenUV).xyz.mul(this.exposure), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace) : this.compose(null);
    this.pipeline = new THREE.RenderPipeline(renderer, shown as never); this.pipeline.outputColorTransform = false; this.debug = !!dbg && dbg !== 'shafts'; this.showShafts = dbg === 'shafts';
  }
  private debug = false; private showShafts = false;
  /** Sunbeams: walk along each view ray and add up the haze that direct sun reaches. Half resolution. */
  enableShafts(shadows: StageShadowNode, webgl: boolean): void {
    if (this.debug) return; const steps = 14, reach = 64;
    const beam = Fn(() => {
      const d = this.depthTex.sample(screenUV).x, q = U.invViewProj.mul(vec4(screenUV.x.mul(2).sub(1), screenUV.y.oneMinus().mul(2).sub(1), webgl ? d.mul(2).sub(1) : d, 1)), ray = q.xyz.div(q.w).sub(U.eye).toVar(), len = ray.length().toVar(), dir = normalize(ray).toVar(), far = len.min(reach).toVar(), sum = float(0).toVar();
      const jit = fract(dot(screenCoordinate.xy, vec2(0.75487766, 0.56984029)).add(U.time.mul(5.1))).toVar();
      Loop(steps, ({ i }: { i: N }) => { const t = float(i).add(jit).div(steps).toVar(), dist = far.mul(t.pow(1.35)), p = U.eye.add(dir.mul(dist)); sum.addAssign(shadows.airLight(p).mul(t.pow(0.35).mul(1.35)).mul(dist.mul(-0.020).exp())); });
      // Mist scatters mostly forwards, so beams glow when looking towards the sun
      const g = float(0.72), cs = dir.dot(U.sunDir), phase = g.mul(g).oneMinus().div(g.mul(g).add(1).sub(g.mul(cs).mul(2)).pow(1.5)).mul(0.0796); return vec4(U.glow.mul(U.sunColor.div(U.sunColor.x)).mul(sum.div(steps)).mul(far).mul(phase).mul(this.beamStrength), 1);
    })();
    const half = rtt(beam, null, null, { resolutionScale: 0.5, depthBuffer: false }); this.pipeline.outputNode = (this.showShafts ? vec4(half.sample(screenUV).xyz.mul(2), 1) : this.compose(half)) as never; this.pipeline.needsUpdate = true;
  }
  readonly beamStrength = uniform(0.014);
  setScale(s: number): void { this.scale = s; this.scenePass.setResolutionScale(s); }
  setShutter(frameTime: number): void { this.shutter.value = Math.min(0.9, 0.5 * (1 / 80) / Math.max(1 / 240, frameTime)); }
  render(): void { this.pipeline.render(); }
  /** Point the whole chain at another scene. The same buffers serve the garage and the stages. */
  show(scene: THREE.Scene): void { (this.scenePass as { scene: THREE.Scene }).scene = scene; }
}
