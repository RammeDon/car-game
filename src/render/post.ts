import * as THREE from 'three/webgpu';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { FEEL } from '../game/speedfeel.ts';
import { noiseAt } from './ground.ts';
import { type N, staticVelocity, U } from './shared.ts';
import { dot, If, float, Fn, fract, Loop, luminance, mix, mrt, normalize, output, pass, renderOutput, rtt, screenCoordinate, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from './tsl.ts';
import type { StageShadowNode } from './sky.ts';
import { Upscaler } from './upscale.ts';

/** How gently the darkest and the brightest tones run out. */
const TOE = 0.05, SHOULDER = 0.045;
/** What the chain is made of. A change here means putting it together anew, so it only happens on the graphics page and while loading. */
export interface Parts { /** Motion blur, and its samples. */ blur: number; /** Looks around every point for contact shade, 0 none. */ touch: number; glow: boolean; /** Sunbeams, once there is a map of shadows to ask. */ beams: boolean }
// Three keys the render context by MRT node id. Rebuilding the same node on each
// anti-aliasing switch keeps another set of scene programs and uniform buffers alive.
// Only the output layout is shared. Each pass still owns and disposes its textures.
const outputs = new WeakMap<THREE.WebGPURenderer, Map<boolean, N>>();
function sceneOutputs(renderer: THREE.WebGPURenderer, slim: boolean): N {
  let layouts = outputs.get(renderer);
  if (!layouts) { layouts = new Map(); outputs.set(renderer, layouts); }
  if (layouts.has(slim)) return layouts.get(slim);
  // Add half a step of grain to the packed output to avoid bands in the sky.
  const step = fract(fract(screenCoordinate.x.mul(0.06711056).add(screenCoordinate.y.mul(0.00583715))).mul(52.9829189).add(U.time.mul(23.7))).sub(0.25);
  const targets = mrt({
    output: slim ? vec4(output.xyz.mul(vec3(1 / 85, 1 / 85, 1 / 43).mul(step).add(1)), output.w) : output,
    velocity: vec4(staticVelocity(), 0, 1),
  });
  // Motion follows each material's blending so dust can leave the motion behind it untouched.
  targets.setBlendMode('velocity', new (THREE as unknown as { BlendMode: new (b: number) => object }).BlendMode((THREE as unknown as { MaterialBlending: number }).MaterialBlending));
  layouts.set(slim, targets);
  return targets;
}

/** Scene at reduced resolution -> temporal upscaling -> motion blur -> bloom -> film response -> lens and grain. */
export class Post {
  readonly pipeline: THREE.RenderPipeline; private scenePass: N; private compose: (shafts: N | null) => N; private depthTex: N; private shutter = uniform(0.34); /** Speed effects, 0..1. */ readonly rush = uniform(0); /** Share of each new frame in the smoothed picture. */ readonly blend = uniform(0.03); readonly exposure = uniform(1); /** Film grain, 0 none. */ readonly grain = uniform(0); /** How much fine detail is brought out, 0-1. */ readonly crisp = uniform(0.55); /** Motion blur, 1 = as a film camera. */ readonly smear = uniform(1); /** Colour fringes and dark corners, 1 = as a usual lens. */ readonly fringe = uniform(1); readonly vignette = uniform(1); /** Steps along each sunbeam. */ readonly steps = uniform(14, 'int'); scale = 1;
  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, private opt: { smooth: 'taa' | 'fxaa' | 'off'; samples: number; webgl: boolean; scale: number; /** The card can draw into packed colours. */ slim: boolean }) {
    const taa = opt.smooth === 'taa', slim = opt.slim && taa;
    const sp = this.scenePass = pass(scene, camera, slim ? { samples: 0, type: THREE.UnsignedInt101111Type } : { samples: 0 });
    if (slim) sp.renderTarget.texture.format = THREE.RGBFormat;
    sp.setMRT(sceneOutputs(renderer, slim)); this.setScale(opt.scale);
    const col = sp.getTextureNode('output'), depth = sp.getTextureNode('depth'), vel = sp.getTextureNode('velocity');
    // Motion has two numbers, not four: half the memory and half the traffic
    { const t = sp.getTexture('velocity') as THREE.Texture; t.format = THREE.RGFormat; t.type = THREE.HalfFloatType; }
    const aa: N = this.aa = taa ? new Upscaler(col, depth, vel, camera) : null, src = taa ? aa.getTextureNode() : col; if (aa) aa.weight = this.blend;
    // Motion blur: samples along the pixel's own motion, ignoring things that move much less (the car against the background). Where nothing moves the picture is passed on as it is
    this.blurOf = (n: number) => { const blurred = Fn(() => {
      // Speed: longer streaks towards the edges, along the real motion, so the middle of the road stays sharp
      const eu = screenUV.sub(0.5).mul(vec2(1.25, 1)), more = smoothstep(0.16, 0.62, eu.length()).mul(this.rush.mul(FEEL.edge)).add(1).mul(this.shutter).mul(this.smear).toVar(), cap = this.rush.mul(FEEL.streak).add(0.055).toVar(), vs = vel.sample(screenUV).level(0).xy.toVar(), /* parts marked as new, see flames.ts, stay as they are */ v0 = vs.length().greaterThan(5).select(vec2(0), vs).mul(vec2(0.5, -0.5)).mul(more).toVar(), l = v0.length().toVar(), v = v0.mul(l.min(cap).div(l.max(1e-5))).toVar(), len = v.length().toVar(), c = src.sample(screenUV).level(0).toVar(), sum = c.xyz.toVar(), wt = float(1).toVar();
      If(len.greaterThan(0.0005), () => { const j = fract(dot(screenCoordinate.xy, vec2(0.7548, 0.5698)).add(U.time.mul(3.7))).sub(0.5).toVar(), some = smoothstep(0.0004, 0.0012, len).toVar();
        for (let i = 0; i < n; i++) { const o = screenUV.add(v.mul(float((i + 0.5) / n - 0.5).add(j.div(n)))).toVar(), s = src.sample(o).level(0).toVar(), /* the smoothed picture carries the speed of each pixel in its fourth channel */ vo = (aa ? s.w : vel.sample(o).level(0).xy.length()).toVar(), w = smoothstep(0.25, 0.6, vo.greaterThan(5).select(float(0), vo.mul(0.5).mul(more)).min(cap).div(len)).mul(some).toVar(); sum.addAssign(s.xyz.mul(w)); wt.addAssign(w); } });
      return vec4(sum.div(wt), 1);
    })(); return rtt(blurred, null, null, { depthBuffer: false } as never) as N; };
    this.sharp = this.base = src; this.depthTex = depth; this.parts = { blur: 0, touch: 0, glow: true, beams: false }; if (opt.samples > 0) { this.parts.blur = opt.samples; this.blurred = this.base = this.blurOf(opt.samples); }
    this.compose = (shafts: N | null) => {
      const base = this.base;
      const { haze, glow } = this.lights(shafts), dim = this.dim; const out = Fn(() => {
        const px = vec2(1).div(vec2(base.size())).toVar(), u = screenUV.sub(0.5).toVar(), r2 = dot(u, u).toVar(), ca = u.mul(r2).mul(this.rush.mul(FEEL.fringe).add(0.0030)).mul(this.fringe), at = (x: number, y: number): N => base.sample(screenUV.add(px.mul(vec2(x, y)))).xyz;
        // Fine detail that smoothing has softened is brought out again, never beyond what lies around it. In a scale where highlights do not count more than shadows
        const flat = (q: N): N => q.div(luminance(q).add(0.6)), m = at(0, 0).toVar(), N0 = flat(at(0, -1)).toVar(), S0 = flat(at(0, 1)).toVar(), W0 = flat(at(-1, 0)).toVar(), E0 = flat(at(1, 0)).toVar(), M0 = flat(m).toVar(), lo = N0.min(S0).min(W0).min(E0).toVar(), hi = N0.max(S0).max(W0).max(E0).toVar(), lum4 = luminance(N0.add(S0).add(W0).add(E0)).mul(0.25), room = lo.min(M0).div(hi.max(M0).max(1e-3)).toVar(), edge = float(1).sub(luminance(hi.sub(lo)).div(luminance(hi).add(0.02))).clamp(0, 1), k = this.crisp.mul(0.9).mul(edge.mul(0.6).add(0.4)).mul(luminance(room).mul(0.6).add(0.4)), gain = luminance(M0).add(luminance(M0).sub(lum4).mul(k)).clamp(luminance(lo).min(luminance(M0)).mul(0.92), luminance(hi).max(luminance(M0)).mul(1.06)).div(luminance(M0).max(1e-3));
        const lit = float(1).toVar(); if (dim) { // four by four pixels of shade, only those that lie as far away as this one
          const ds = vec2(dim.size()).toVar(), o = screenUV.mul(ds).sub(0.5).floor().sub(1).toVar(), own = dim.sample(screenUV).level(0).y.toVar(), sum = float(0).toVar(), w = float(1e-4).toVar();
          if (opt.webgl) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const q = dim.sample(o.add(vec2(x + 0.5, y + 0.5)).div(ds)).level(0).xy, k = float(1).sub(q.y.sub(own).abs().div(own.mul(0.035).add(0.05))).max(0.02); sum.addAssign(q.x.mul(k)); w.addAssign(k); }
          else for (const [x, y] of [[1, 1], [3, 1], [1, 3], [3, 3]]) { const u = o.add(vec2(x, y)).div(ds).toVar(), k = float(1).sub(dim.sample(u).gather(1).sub(own).abs().div(own.mul(0.035).add(0.05))).max(0.02).toVar(); /* four at once */ sum.addAssign(dot(dim.sample(u).gather(0), k)); w.addAssign(dot(k, vec4(1))); }
          // Sunlight is not held back by what stands close, only the light of the sky
          lit.assign(mix(float(1), sum.div(w), this.contact.mul(float(1).sub(smoothstep(0.5, 2.2, luminance(m)).mul(0.6))))); }
        const c = vec3(base.sample(screenUV.add(ca)).x.sub(m.x), 0, base.sample(screenUV.sub(ca)).z.sub(m.z)).mul(smoothstep(0.02, 0.12, r2)).add(m).max(0).mul(gain).mul(lit).add(glow ? glow.sample(screenUV).xyz : vec3(0)).toVar();
        if (haze) { const hp = vec2(1).div(vec2(haze.size())).toVar(), s = float(0).toVar(); for (const [x, y] of [[-1.2, -0.5], [0.5, -1.2], [1.2, 0.5], [-0.5, 1.2], [0, 0]]) s.addAssign(haze.sample(screenUV.add(hp.mul(vec2(x, y)))).level(0).w); c.addAssign(U.glow.mul(U.sunColor.div(U.sunColor.x.max(1e-3))).mul(s.mul(0.145))); }
        c.mulAssign(this.exposure.mul(float(1).sub(r2.mul(this.rush.mul(FEEL.vignette).add(0.55)).mul(this.vignette))));
        const o = renderOutput(vec4(c, 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).xyz.toVar();
        // Grade: strong contrast in the middle, but as on film shadows and highlights run out softly. Cut off hard, clouds would be a white sheet and every shade a black hole
        const l = o.sub(0.47).mul(1.41).add(0.466).toVar(), a = l.add(l.mul(l).add(4 * TOE * TOE).sqrt()).mul(0.5).sub(o.oneMinus().mul(0.012)).max(0).oneMinus().toVar(), g0 = a.add(a.mul(a).add(4 * SHOULDER * SHOULDER).sqrt()).mul(0.5).oneMinus().toVar(), g = g0.add(smoothstep(0.60, 0.92, luminance(g0)).mul(0.02)).min(1).toVar(), y = luminance(g), s = mix(vec3(y), g, 0.98).mul(mix(vec3(0.91, 1.0, 1.07), vec3(0.985, 1.0, 1.01), smoothstep(0.0, 0.7, y))).toVar();
        // The city at night has a film stock of its own: green in the shade, sodium yellow in the light, deep colours
        const rich = mix(vec3(luminance(s)), s, 1.16), town = rich.mul(mix(vec3(0.86, 1.06, 0.88), vec3(1.05, 1.02, 0.88), smoothstep(0.02, 0.62, y))).add(vec3(0.008, 0.015, 0.008).mul(y.oneMinus())).clamp(0, 1); s.assign(mix(s, town, U.town.x));
        // Half a step of noise hides the bands of an 8-bit picture; more of it is film grain, a matter of taste
        const h = fract(vec3(screenCoordinate.xyx).mul(vec3(0.1031, 0.1030, 0.0973)).add(U.time.mul(vec3(1.7, 2.3, 3.1)))).toVar(), q = h.add(dot(h, h.yzx.add(33.33))), gn = fract(q.x.add(q.y).mul(q.z)).sub(0.5);
        return vec4(s.add(gn.mul(this.grain.mul(0.055).mul(y.oneMinus().mul(0.7).add(0.3)).add(1 / 255))), 1);
      })();
      if (opt.smooth !== 'fxaa') return out; const whole = rtt(out, null, null, { depthBuffer: false, type: THREE.UnsignedByteType } as never) as N; this.made.push(whole); return fxaa(whole);
    };
    const dbg = new URLSearchParams(location.search).get('dbg'), shown: N = dbg === 'vel' ? vec4(vel.sample(screenUV).xy.abs().mul(4), 0, 1) : dbg === 'raw' ? renderOutput(vec4(col.sample(screenUV).xyz.mul(this.exposure), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace) : this.compose(null);
    this.pipeline = new THREE.RenderPipeline(renderer, shown as never); this.pipeline.outputColorTransform = false; this.debug = !!dbg && dbg !== 'shafts'; this.showShafts = dbg === 'shafts';
  }
  /** The smoothed picture before and after motion blur. */ private sharp!: N; private blurred: N | null = null; private blurOf!: (samples: number) => N; private aa: N = null; private debug = false; private showShafts = false; private base!: N; private beam: N | null = null; /** How dark the light gets where things touch, 0-1. */ readonly contact = uniform(0.85);
  /** The picture of contact shade, and small pictures the present chain is made of. */ private dim: N | null = null; private made: N[] = []; private parts!: Parts;
  /** Everything after the smoothing, put together anew. What the chain before was made of is given back. */
  private wire(old: N[] = []): void { if (this.debug) return; old.push(...this.made); this.made = []; queueMicrotask(() => { for (const n of old) n.dispose(); }); this.pipeline.outputNode = (this.showShafts && this.beam ? vec4(vec3(this.beam.mul(2)), 1) : this.compose(this.beam)) as never; this.pipeline.needsUpdate = true; }
  /** Which parts there are. What nobody needs is left out altogether, not turned to zero. `shadows`: where the sunbeams ask what is in the sun. Puts the chain together at most once. */
  set(want: Parts, shadows: StageShadowNode | null): void {
    const w = { ...want, beams: want.beams && !!shadows }, p = this.parts; if (this.debug && !this.showShafts || w.blur === p.blur && w.touch === p.touch && w.glow === p.glow && w.beams === p.beams) return; const old: N[] = [];
    if (w.blur !== p.blur) { if (this.blurred) old.push(this.blurred); this.blurred = w.blur > 0 ? this.blurOf(w.blur) : null; this.base = this.blurred ?? this.sharp; } if (w.touch !== p.touch) { if (this.dim) old.push(this.dim); this.dim = w.touch > 0 ? this.shade(w.touch) : null; } if (w.beams !== p.beams) this.beam = w.beams ? this.shafts(shadows!) : null; this.parts = w; this.wire(old);
  }
  /** Sunbeams are part of the chain. */ get beamsOn(): boolean { return this.parts.beams; }
  /** Its pictures go back to the graphics card. For when another one takes over. */
  dispose(): void { for (const n of [...this.made, this.blurred, this.dim, this.aa, this.scenePass]) n?.dispose?.(); this.made = []; this.pipeline.dispose(); }
  /**
   * Shade where things touch: under the car, in the wheel arches, at the foot of trees and stones, between blades of grass. At half size, ten looks (`n`)
   * around every point at the depth of the picture: whatever rises above the surface nearby takes away sky. The looks turn by sixteen fixed steps
   * from pixel to pixel, and adding up four by four pixels afterwards takes that pattern out again, so nothing flickers. x: light left, y: distance.
   */
  private shade(n: number): N {
    const at = (u: N): N => { const d = this.depthTex.sample(u).level(0).x, q = U.invViewProj.mul(vec4(u.x.mul(2).sub(1), u.y.oneMinus().mul(2).sub(1), this.opt.webgl ? d.mul(2).sub(1) : d, 1)); return q.xyz.div(q.w).sub(U.eye); }, full = vec2(this.depthTex.size());
    const f = Fn(() => {
      const cell = screenCoordinate.xy.floor().toVar(), /* this picture is half as large as the window, but the depth is as large as the scene was drawn, and that changes with the load of the card. Counted in its own pixels the shade would lie beside what throws it, as a ghost of the car up and to the left */ u = screenUV.mul(full).sub(0.5).floor().add(0.5).div(full).toVar(), p = at(u).toVar(), far = p.length().toVar(), out = vec4(1, far, 0, 1).toVar(); /* what lies far away gets none, and asks for none */
      If(far.lessThan(70), () => {
        const px = vec2(1).div(full), r1 = at(u.add(vec2(px.x, 0))).toVar(), l1 = at(u.sub(vec2(px.x, 0))).toVar(), b1 = at(u.add(vec2(0, px.y))).toVar(), t1 = at(u.sub(vec2(0, px.y))).toVar(), far1 = (q: N): N => q.sub(p).dot(q.sub(p));
        const dx = far1(r1).lessThan(far1(l1)).select(r1.sub(p), p.sub(l1)), dy = far1(t1).lessThan(far1(b1)).select(t1.sub(p), p.sub(b1)), n0 = normalize(dx.cross(dy)).toVar(), n1 = n0.mul(n0.dot(p).greaterThan(0).select(float(-1), float(1))).toVar();
        const turn = fract(cell.x.mod(4).mul(4).add(cell.y.mod(4)).mul(0.4375)).mul(6.2832).toVar(), wide = float(0.55).add(far.mul(0.012)).toVar(), size = wide.div(far).mul(0.62).min(0.085).toVar(), aspect = full.y.div(full.x), sum = float(0).toVar();
        for (let i = 0; i < n; i++) { const a = turn.add(i * 2.3999632), r = Math.sqrt((i + 0.6) / n), v = at(u.add(vec2(a.cos().mul(aspect), a.sin()).mul(size.mul(r)))).sub(p).toVar(), vv = v.dot(v).toVar(), up = v.dot(n1).sub(far.mul(0.0016).add(0.012)); sum.addAssign(up.max(0).div(vv.sqrt().add(0.03)).mul(float(1).sub(vv.div(wide.mul(wide))).max(0))); }
        out.x.assign(mix(float(1).sub(sum.mul(n === 10 ? 0.26 : 2.6 / n)).clamp(0, 1), float(1), smoothstep(32, 68, far)));
      });
      return out;
    })(); return rtt(f, null, null, { resolutionScale: 0.5, depthBuffer: false, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as never) as N;
  }
  /** What is added on top of the picture: glow around bright things, and sunbeams. Both are gathered at half size in one go. The graphics card halves the result again and again by itself, and a small picture adds those up into soft halos of every width. */
  private lights(beam: N | null): { haze: N | null; glow: N | null } {
    if (!this.parts.glow) { if (!beam) return { haze: null, glow: null }; const only = rtt(vec4(vec3(0), beam), null, null, { resolutionScale: 0.5, depthBuffer: false } as never) as N; this.made.push(only); return { haze: only, glow: null }; }
    const bright = Fn(() => { const c = this.base.sample(screenUV).level(0).xyz.min(vec3(60)).toVar(), y = luminance(c); /* only what is above the brightest white glares: a pale sky would otherwise lie over everything in front of it like milk */ return vec4(c.mul(y.sub(1.5).max(0).div(y.max(1e-3))), beam ?? float(0)); })(), half = rtt(bright, null, null, { resolutionScale: 0.5, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter } as never) as N;
    // Four samples give a smooth bell over four by four points, so the coarse levels leave no blocks
    const bell = (level: number): N => { const size = vec2(half.size()).div(2 ** level).floor().max(1), p = screenUV.mul(size).sub(0.5), i = p.floor(), f = p.sub(i), f2 = f.mul(f), f3 = f2.mul(f), a = float(1).sub(f), b0 = a.mul(a).mul(a).div(6), b1 = f3.mul(3).sub(f2.mul(6)).add(4).div(6), b2 = f3.mul(-3).add(f2.mul(3)).add(f.mul(3)).add(1).div(6), b3 = f3.div(6), g0 = b0.add(b1), g1 = b2.add(b3), h0 = b1.div(g0).sub(1).add(i).add(0.5).div(size), h1 = b3.div(g1).add(1).add(i).add(0.5).div(size), t = (x: N, y: N): N => half.sample(vec2(x, y)).level(level).xyz; return t(h0.x, h0.y).mul(g0.x).add(t(h1.x, h0.y).mul(g1.x)).mul(g0.y).add(t(h0.x, h1.y).mul(g0.x).add(t(h1.x, h1.y).mul(g1.x)).mul(g1.y)); };
    const sum = Fn(() => { const s = vec3(0).toVar(); for (const [l, w] of [[1, 0.42], [2, 0.42], [3, 0.42], [4, 0.36], [5, 0.24], [6, 0.13], [7, 0.08]]) s.addAssign(bell(l).mul(w * 0.16)); return vec4(s, 1); })(); const glow = rtt(sum, null, null, { resolutionScale: 0.25, depthBuffer: false } as never) as N; this.made.push(half, glow); return { haze: beam ? half : null, glow };
  }
  /** Sunbeams: walk along each view ray and add up the haze that direct sun reaches. */
  private shafts(shadows: StageShadowNode): N {
    const reach = 64, webgl = this.opt.webgl, steps = float(this.steps);
    const beam = Fn(() => {
      const d = this.depthTex.sample(screenUV).level(0).x, q = U.invViewProj.mul(vec4(screenUV.x.mul(2).sub(1), screenUV.y.oneMinus().mul(2).sub(1), webgl ? d.mul(2).sub(1) : d, 1)), ray = q.xyz.div(q.w).sub(U.eye).toVar(), len = ray.length().toVar(), dir = normalize(ray).toVar(), far = len.min(reach).toVar(), sum = float(0).toVar();
      const jit = fract(dot(screenCoordinate.xy, vec2(0.75487766, 0.56984029)).add(U.time.mul(5.1))).toVar();
      // Mist scatters mostly forwards, so beams glow when looking towards the sun. With the sun in the back they are far too faint to be told apart, and what they come to on average is enough
      const g = 0.72, cs = dir.dot(U.sunDir), phase = float((1 - g * g) * 0.0796).div(cs.mul(-2 * g).add(1 + g * g).pow(1.5)).toVar(), seen = smoothstep(0.011, 0.020, phase).toVar(), /* mist is never even: thicker and thinner patches drift through the light */ patchy = noiseAt(U.eye.xz.add(dir.xz.mul(far.mul(0.5))).mul(0.013).add(U.time.mul(vec2(0.004, 0.0027)))).x.mul(1.1).add(0.45), strength = phase.mul(far).mul(this.beamStrength).mul(patchy).toVar(), plain = float(0.42).div(far.mul(0.0145).add(1));
      If(seen.greaterThan(0).and(strength.greaterThan(0)), () => { Loop({ start: 0, end: this.steps, type: 'int', condition: '<' }, ({ i }: { i: N }) => { const t = float(i).add(jit).div(steps).toVar(), dist = far.mul(t.pow(1.35)), p = U.eye.add(dir.mul(dist)); sum.addAssign(shadows.airLight(p).mul(t.pow(0.35).mul(1.35)).mul(dist.mul(-0.020).exp())); }); });
      return mix(plain, sum.div(steps), seen).mul(strength);
    })();
    return beam;
  }
  readonly beamStrength = uniform(0.014);
  setScale(s: number): void { this.scale = s; this.scenePass.setResolutionScale(s); }
  setShutter(frameTime: number): void { this.shutter.value = Math.min(0.9, 0.5 * (1 / 80) / Math.max(1 / 240, frameTime)); }
  render(): void { this.pipeline.render(); }
  /** Point the whole chain at another scene. The same buffers serve the garage and the stages. */
  show(scene: THREE.Scene): void { (this.scenePass as { scene: THREE.Scene }).scene = scene; }
}
