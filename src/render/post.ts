import * as THREE from 'three/webgpu';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { taau } from 'three/addons/tsl/display/TAAUNode.js';
import { type N, staticVelocity, U } from './shared.ts';
import { convertToTexture, dot, float, Fn, fract, luminance, mix, mrt, output, pass, renderOutput, screenCoordinate, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from './tsl.ts';

/** Scene at reduced resolution -> temporal upscaling -> motion blur -> bloom -> film response -> lens and grain. */
export class Post {
  readonly pipeline: THREE.RenderPipeline; private scenePass: N; private shutter = uniform(0.5); readonly exposure = uniform(1); private grain = uniform(0.5); scale = 1;
  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, opt: { taa: boolean; samples: number; scale: number }) {
    const sp = this.scenePass = pass(scene, camera, { samples: 0 }); // Motion follows each material's own blending, so see-through dust can leave the motion behind it untouched
    const targets = mrt({ output, velocity: vec4(staticVelocity(), 0, 1) }); targets.setBlendMode('velocity', new (THREE as unknown as { BlendMode: new (b: number) => object }).BlendMode((THREE as unknown as { MaterialBlending: number }).MaterialBlending)); sp.setMRT(targets); this.setScale(opt.scale);
    const col = sp.getTextureNode('output'), depth = sp.getTextureNode('depth'), vel = sp.getTextureNode('velocity');
    const aa: N = opt.taa ? (taau as unknown as (...a: N[]) => N)(col, depth, vel, camera) : col, src = opt.taa ? aa.getTextureNode() : col;
    // Motion blur: samples along the pixel's own motion, ignoring things that move much less (the car against the background)
    const n = opt.samples, blurred = Fn(() => {
      const v0 = vel.sample(screenUV).xy.mul(vec2(0.5, -0.5)).mul(this.shutter).toVar(), l = v0.length().toVar(), v = v0.mul(l.min(0.055).div(l.max(1e-5))).toVar(), j = fract(dot(screenCoordinate.xy, vec2(0.7548, 0.5698)).add(U.time.mul(3.7))).sub(0.5).toVar(), len = v.length().toVar(), c = src.sample(screenUV).toVar(), sum = c.xyz.toVar(), wt = float(1).toVar();
      for (let i = 0; i < n; i++) { const o = screenUV.add(v.mul(float((i + 0.5) / n - 0.5).add(j.div(n)))), w = smoothstep(0.25, 0.6, vel.sample(o).xy.mul(vec2(0.5, 0.5)).mul(this.shutter).length().min(0.055).div(len.max(1e-5))).mul(smoothstep(0.0004, 0.0012, len)); sum.addAssign(src.sample(o).xyz.mul(w)); wt.addAssign(w); }
      return vec4(sum.div(wt), 1);
    })();
    const base: N = n > 0 ? convertToTexture(blurred) : src, glow = (bloom as unknown as (...a: N[]) => N)(base, 0.16, 0.55, 1.6);
    const final = Fn(() => {
      const u = screenUV.sub(0.5).toVar(), r2 = dot(u, u).toVar(), ca = u.mul(r2).mul(0.0045); const c = vec3(base.sample(screenUV.add(ca)).x, base.sample(screenUV).y, base.sample(screenUV.sub(ca)).z).add(glow.xyz).mul(this.exposure).mul(float(1).sub(r2.mul(0.55)));
      const o = renderOutput(vec4(c, 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).xyz.toVar();
      // Grade: deeper shadows, a little more colour, warm highlights
      const g = o.sub(0.5).mul(1.16).add(0.485).clamp(0, 1).toVar(), y = luminance(g), s = mix(vec3(y), g, 1.22).mul(mix(vec3(0.985, 1.0, 1.02), vec3(1.02, 1.0, 0.965), y)).toVar();
      const h = fract(vec3(screenCoordinate.xyx).mul(vec3(0.1031, 0.1030, 0.0973)).add(U.time.mul(vec3(1.7, 2.3, 3.1)))).toVar(), k = h.add(dot(h, h.yzx.add(33.33))), gn = fract(k.x.add(k.y).mul(k.z)).sub(0.5);
      return vec4(s.add(gn.mul(0.030).mul(this.grain).mul(y.oneMinus().mul(0.7).add(0.3))), 1);
    })();
    const dbg = new URLSearchParams(location.search).get('dbg'), shown: N = dbg === 'vel' ? vec4(vel.sample(screenUV).xy.abs().mul(4), 0, 1) : dbg === 'raw' ? renderOutput(vec4(col.sample(screenUV).xyz.mul(this.exposure), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace) : final;
    this.pipeline = new THREE.RenderPipeline(renderer, shown as never); this.pipeline.outputColorTransform = false; void smoothstep;
  }
  setScale(s: number): void { this.scale = s; this.scenePass.setResolutionScale(s); }
  setShutter(frameTime: number): void { this.shutter.value = Math.min(1.2, 0.5 * (1 / 48) / Math.max(1 / 240, frameTime)); }
  render(): void { this.pipeline.render(); }
}
