import * as THREE from 'three/webgpu';
import { noiseAt } from './ground.ts';
import { heightAt, mapUV, type N, RoughMaterial, skyAt, toView, U, W } from './shared.ts';
import { float, floor, Fn, fract, instanceIndex, int, mix, normalGeometry, normalize, positionGeometry, smoothstep, step, texture, varying, vec2, vec3, vec4 } from './tsl.ts';

/**
 * Real stones on the loose parts of the road near the camera. Their places are computed from the
 * ground cell they fall in, so the field follows the camera without any work on the processor.
 */
export function pebbles(side = 72, cell = 0.36): THREE.Mesh {
  const base = new THREE.IcosahedronGeometry(1, 0), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); g.instanceCount = side * side;
  const hash = (p: N, k: number): N => { const q = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.1030, 0.0973)).add(k * 0.137)).toVar(), r = q.add(q.dot(q.yzx.add(33.33))); return fract(r.x.add(r.y).mul(r.z)); };
  const id = int(instanceIndex), gx = float(id.mod(side)), gz = float(id.div(side)), c = floor(U.eye.xz.div(cell)).add(vec2(gx, gz)).sub(side / 2).toVar(), w = c.add(4096);
  const h1 = hash(w, 1), h2 = hash(w, 2), h3 = hash(w, 3), h4 = hash(w, 4), xz = c.add(vec2(h1, h2)).mul(cell).toVar();
  const place = Fn(() => {
    const s = texture(W.surfTex, mapUV(xz)).level(0).toVar(), edge = smoothstep(0.02, 0.35, s.y).mul(smoothstep(0.98, 0.45, s.y)), loose = s.y.mul(s.x.oneMinus()).mul(0.55), keep = step(h3, edge.mul(0.85).add(loose).mul(s.z.oneMinus())), d = xz.sub(U.eye.xz).length();
    const size = float(0.010).add(h4.pow(3.4).mul(0.050)).mul(keep).mul(smoothstep(side * cell * 0.49, side * cell * 0.36, d)), a = h1.mul(6.283), p = positionGeometry.mul(vec3(h2.mul(0.7).add(0.8), h3.mul(0.35).add(0.45), 1)), q = vec3(p.x.mul(a.cos()).add(p.z.mul(a.sin())), p.y, p.z.mul(a.cos()).sub(p.x.mul(a.sin())));
    return vec3(xz.x, heightAt(xz).add(0.010), xz.y).add(q.mul(size)).add(vec3(0, size.mul(0.12), 0));
  });
  const m = new RoughMaterial(); m.shine = 1; m.positionNode = place(); const a = h1.mul(6.283), n = normalGeometry, wn = varying(normalize(vec3(n.x.mul(a.cos()).add(n.z.mul(a.sin())), n.y.mul(1.5), n.z.mul(a.cos()).sub(n.x.mul(a.sin()))))), t = varying(h4), v = varying(h2), p = varying(xz);
  m.colorNode = vec4(mix(vec3(0.085, 0.078, 0.068), vec3(0.235, 0.222, 0.20), v).mul(mix(vec3(1.05, 0.97, 0.86), vec3(0.94, 1.0, 1.05), t)).mul(noiseAt(p.mul(3.1)).x.mul(0.4).add(0.75)), 1); m.normalNode = toView(normalize(wn)); m.roughnessNode = float(0.9); m.aoNode = wn.y.mul(0.35).add(0.65).mul(skyAt(p));
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; return mesh;
}
