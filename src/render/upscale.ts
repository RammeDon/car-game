import * as THREE from 'three/webgpu';
import TAAUNode from 'three/addons/tsl/display/TAAUNode.js';
import { type N, U } from './shared.ts';
import { context, float, Fn, getViewPosition, If, ivec2, luminance, max, mix, OnAfterRenderPipeline, OnBeforeRenderPipeline, projectionDepth, safeHalfFloat, uv, vec2, vec3, vec4, viewZToPerspectiveDepth } from './tsl.ts';

/**
 * Smoothing over time and enlarging in one: every picture is drawn with a slightly shifted grid, and this adds them up along the motion of every point.
 *
 * The frame of it, with its textures and shifts, is the TAAU of three.js (MIT, after Karis 2014 and FSR 2). The sum itself is written anew for this game:
 *  - what travels with the car keeps its history. three.js assumes that only the camera moves, which throws away the smoothing on the car and the cockpit
 *  - a step in depth counts relative to its distance, or a tree 100 m away and the sky behind it would be one surface
 *  - the depths around a pixel are read once for everything, not once for each question
 *  - how fast a pixel moves goes along in the fourth channel, so that the motion blur need not look it up for each of its samples
 */
export class Upscaler extends (TAAUNode as unknown as new (color: N, depth: N, velocity: N, camera: THREE.Camera) => N) {
  /** Share of a new picture in the sum. */ weight: N = float(0.03);
  setup(b: N): N {
    for (const n of [this.depthNode, this.velocityNode, this.beautyNode]) n.build(b);
    if (b.renderPipeline && !b.context.renderPipelineState.viewOffsetOwner) {
      b.context.renderPipelineState.viewOffsetOwner = this;
      OnBeforeRenderPipeline(() => { const t = this.beautyNode.passNode.renderTarget.texture; this.setViewOffset(t.width, t.height); }); OnAfterRenderPipeline(() => { this.clearViewOffset(); });
    }
    const R = this._reprojection, H = this._historyTextureNode, nf = this._cameraNearFar;
    const resolve = Fn(() => {
      const at = uv(), size = ivec2(this.beautyNode.size()).toVar(), sizeF = vec2(size).toVar(), p = at.mul(sizeF).toVar(), tapF = p.sub(vec2(0.5).add(this._jitterOffset)).round().toVar(), tap = ivec2(tapF).toVar(), zero = ivec2(0), top = size.sub(1).toVar();
      // Nearest and farthest of the nine around it, and where the nearest is
      const near = vec3(2, 0, 0).toVar(), far = float(-1).toVar();
      // WebGPU gathers four neighbours at a texel boundary, in BL, BR, TR, TL
      // order. The sampler clamps at the edge, just like the WebGL integer loads.
      // Visit in the original order so a depth tie keeps the same motion vector.
      const gather = (x: number, y: number): N => this.depthNode.sample(tapF.add(vec2(x, y)).div(sizeF)).gather(0).toVar();
      let depths: N[][] | undefined;
      // In compatibility mode Three declares this depth as texture_2d<f32>.
      // Its depth gather lacks the component argument that float textures need.
      if (b.renderer.backend.isWebGPUBackend && !b.renderer.backend.compatibilityMode) {
        const a = gather(0, 0), b = gather(1, 0), c = gather(0, 1), d = gather(1, 1);
        depths = [[a.w, a.z, b.z], [a.x, a.y, b.y], [c.x, c.y, d.y]];
      }
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const q = tap.add(ivec2(x, y)).clamp(zero, top).toVar();
        const raw = depths ? depths[y + 1][x + 1] : this.depthNode.load(q).r;
        const d = projectionDepth(raw, nf.x, nf.y).toVar();
        near.assign(d.lessThan(near.x).select(vec3(d, vec2(q)), near));
        far.assign(far.max(d));
      }
      const flow = this.velocityNode.load(ivec2(near.yz)).xy, was = at.sub(flow.mul(vec2(0.5, -0.5))).toVar(), inside = was.greaterThanEqual(0).all().and(was.lessThanEqual(1).all()).toVar(), share = near.x.oneMinus().toVar(), most = share.mul(0.009).add(2e-6).toVar(), before = this.depthBefore(R, was, nf).toVar();
      const edge = far.sub(near.x).greaterThan(share.mul(0.12).add(3e-6)), known = inside.and(edge.or(near.x.sub(before).greaterThan(most).not())).toVar();
      // The nine colours, weighted by how close they came to the middle of this pixel
      const scale = known.select(vec2(H.size()).div(sizeF).min(1.99), vec2(1)).toVar(), sum = vec3(0).toVar(), w = float(0).toVar(), m1 = vec3(0).toVar(), m2 = vec3(0).toVar(), lo = vec3(65504).toVar(), hi = vec3(0).toVar(), centre = vec3(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const q = tap.add(ivec2(x, y)), d = p.sub(vec2(q).add(vec2(0.5).add(this._jitterOffset))).mul(scale).toVar(), d2 = d.dot(d).toVar(), t = d2.mul(0.25).oneMinus().max(0).toVar(), k = d2.oneMinus().mul(t.mul(t)).mul(t).toVar(), c = safeHalfFloat(this.beautyNode.load(q.clamp(zero, top))).xyz.toVar();
        if (!x && !y) centre.assign(c); lo.assign(lo.min(c)); hi.assign(hi.max(c)); sum.addAssign(c.mul(k)); w.addAssign(k); m1.addAssign(c); m2.addAssign(c.mul(c));
      }
      const covered = w.greaterThan(1e-5), now = covered.select(sum.div(w.max(1e-5)).clamp(lo, hi), centre).toVar(), mean = m1.div(9).toVar(), rush = at.sub(was).mul(sizeF).length().div(128).saturate().toVar(), wide = m2.div(9).sub(mean.mul(mean)).max(0).sqrt().mul(mix(0.5, 1, rush.oneMinus().mul(rush.oneMinus()))).toVar();
      // What the sum says so far, pulled towards the colours that are there now. Thin bright or dark lines on a surface that was there before are left alone
      const old = this.history(H, was, rush).toVar(), off = old.sub(mean).toVar(), out = off.abs().div(wide.add(1e-7)).toVar(), far1 = out.x.max(out.y).max(out.z).max(1), held = mean.add(off.div(far1)), lm = luminance(mean).toVar(), thin = luminance(now).sub(lm).abs().div(lm.max(1e-5)).smoothstep(0, 0.2), lock = inside.and(near.x.sub(before).abs().lessThanEqual(most)).select(thin, float(0)), past = mix(held, old, lock).toVar();
      const add = known.select(covered.select(w.mul(scale.x.mul(scale.y)), float(0)).mul(this.weight).add(rush).saturate(), float(1)).toVar();
      // Averaged in a scale where a single bright spot does not count for more than all the rest
      const cw = add.div(luminance(now.div(max(now.x, now.y, now.z).add(1))).add(1)).toVar(), pw = add.oneMinus().div(luminance(past.div(max(past.x, past.y, past.z).add(1))).add(1)).toVar(), res = now.mul(cw).add(past.mul(pw)).div(cw.add(pw).max(1e-5));
      return vec4(res, this.velocityNode.load(ivec2(p).clamp(zero, top)).xy.length());
    });
    const shared = context(b.getSharedContext()); this._resolveMaterial.contextNode = shared; this._resolveMaterial.fragmentNode = resolve(); this._seedMaterial.contextNode = shared; this._seedMaterial.fragmentNode = this.beautyNode.sample(uv()); return this._textureNode;
  }
  /**
   * The sum so far, between its pixels. It is read again with every picture, and reading it with straight lines between the pixels would blur it a little more each time; a curve through four by
   * four pixels keeps it sharp (Catmull-Rom, the corners left out, five looks for sixteen). Never beyond what the five say, or bright lines would grow a dark rim. What rushes past is blurred anyway.
   */
  private history(H: N, at: N, rush: N): N {
    const out = vec3(0).toVar(); If(rush.lessThan(0.30), () => {
      const size = vec2(H.size()).toVar(), p = at.mul(size).toVar(), c = p.sub(0.5).floor().add(0.5).toVar(), f = p.sub(c).toVar(), f2 = f.mul(f).toVar(), f3 = f2.mul(f).toVar(), w0 = f2.sub(f3.add(f).mul(0.5)).toVar(), w1 = f3.mul(1.5).sub(f2.mul(2.5)).add(1).toVar(), w3 = f3.sub(f2).mul(0.5).toVar(), w2 = w0.add(w1).add(w3).oneMinus().toVar(), w12 = w1.add(w2).toVar();
      const m = c.add(w2.div(w12)).div(size).toVar(), a = c.sub(1).div(size).toVar(), b = c.add(2).div(size).toVar(), t = (x: N, y: N): N => safeHalfFloat(H.sample(vec2(x, y)).level(0)).xyz.toVar(), mid = t(m.x, m.y), up = t(m.x, a.y), down = t(m.x, b.y), left = t(a.x, m.y), right = t(b.x, m.y);
      const kc = w12.x.mul(w12.y), ku = w12.x.mul(w0.y), kd = w12.x.mul(w3.y), kl = w0.x.mul(w12.y), kr = w3.x.mul(w12.y), sum = mid.mul(kc).add(up.mul(ku)).add(down.mul(kd)).add(left.mul(kl)).add(right.mul(kr)).div(kc.add(ku).add(kd).add(kl).add(kr));
      out.assign(sum.clamp(mid.min(up).min(down).min(left).min(right), mid.max(up).max(down).max(left).max(right)));
    }).Else(() => { out.assign(safeHalfFloat(H.sample(at).level(0)).xyz); }); return out;
  }
  /** Depth that the surface of the last picture should have now. Whatever was inside the car has moved along with it. */
  private depthBefore(r: N, at: N, nf: N): N {
    const p = r.previousCameraWorldMatrix.mul(vec4(getViewPosition(at, projectionDepth(r.previousDepthNode.sample(at).r, nf.x, nf.y), r.previousCameraProjectionMatrixInverse), 1)).xyz.toVar(), q = U.carPrevInv.mul(vec4(p, 1)).xyz.toVar();
    const inCar = q.x.abs().lessThan(1.15).and(q.y.greaterThan(q.z.abs().sub(1.6).max(0).mul(0.16).add(0.10))).and(q.y.lessThan(1.95)).and(q.z.abs().lessThan(2.34)), now = inCar.select(U.carNow.mul(vec4(q, 1)).xyz, p);
    return viewZToPerspectiveDepth(r.cameraViewMatrix.mul(vec4(now, 1)).z, nf.x, nf.y);
  }
}
