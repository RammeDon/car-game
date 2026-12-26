/**
 * Do trees keep their brightness and colour while one drives past them? Every pixel is given to the tree that stands there, and every tree is compared with itself, so that what merely moves does not count:
 *  - hand: the same camera, trees 40 to 50 m away once as models and once as pictures. What a tree changes when it turns from one into the other
 *  - map: the same camera just before and just after the sharp shadow map is drawn at its next place, which happens every nine metres. Trees, and the ground in fields of 16 x 16 pixels
 *  - drive: pictures at 100 km/h and 60 a second, smoothed over time as in the game, the same points of a tree from each picture to the next, added up over a tenth of a second, against what it does in the tenths before and after
 * Figures are steps of lightness and colour (CIE Lab): 1 can just be seen, 3 is plain. tsx tests/visual/flicker.ts [address] [--gpu] [--night] [--out dir] [--drive pictures] [--only] [--still] [stage ...]. --only: nothing but the drive
 * --still: on the drive every tree keeps the shape, the picture and the side it has at the start, and only the large shadow map counts, which never moves. What is left then is what cannot be cured
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), args = process.argv.slice(2), flag = (k: string): boolean => { const i = args.indexOf(k); if (i >= 0) args.splice(i, 1); return i >= 0; }, opt = (k: string, d: string): string => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
const gpu = flag('--gpu'), night = flag('--night'), only = flag('--only'), still = flag('--still'), out = opt('--out', ''), drive = Number(opt('--drive', '50')), url = args[0]?.startsWith('http') ? args.shift()! : 'http://localhost:4173/', stages = args.length ? args : ['kazemori', 'givre', 'neiges'], W = 480, H = 270; if (out) mkdirSync(out, { recursive: true });
if (!Number.isInteger(drive) || (drive !== 0 && drive < 19) || (only && !drive))
  throw new Error('Use at least 19 drive frames to compare three consecutive six-frame intervals');
/** What may be left: hand-over, step of the map on trees and on the ground. */
const MOST = { hand: 9, map: 0.3, ground: 1.6 };
/**
 * The figure of the drive never comes to nothing: trees pass behind each other and behind rails and posts, and needles are finer than a pixel. So much of it is there when no tree changes its shape and the sharp map is off, the lower one of two
 * measurements: --still, and nothing but models all the way. Three tenths more are let through for what
 * a model that slowly turns into its picture, and a picture that turns its next side, still add. Before the trees were made to keep still they stood 40, 58 and 125 % above it, see docs/performance.md
 */
const FLOOR: Record<string, number> = { kazemori: 0.83, givre: 1.58, neiges: 0.95 };
const b = await chromium.launch({ args: gpu ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
/* eslint-disable @typescript-eslint/no-explicit-any */
async function inPage([W, H, drive, only, still]: [number, number, number, boolean, boolean]): Promise<{ hand: number; map: number; ground: number; drive: number; worst: number; profile: string; blend: number[][]; sheets: string[] }> {
  const g = (window as any).game, v = g.view, V = v.vegetation, { U, THREE: T } = g.debug, S = T.TSL, st = g.stage, t = v.world.scatter.trees as Float32Array, gl = v.backend !== 'WebGPU', c = g.sim.car, C = v.camera, sheets: string[] = []; type Shot = { c: Uint8Array; d: Float32Array; id: Int32Array; P: Float32Array; vp: number[]; eye: number[] }; type Lab = [number, number, number];
  g.loop = () => undefined; g.state = 'ready'; v.dynamic = false; v.car.root.visible = false; for (const q of ['.ui', '.hud']) document.querySelector<HTMLElement>(q)!.hidden = true;
  if (!v.target) { v.target = new T.RenderTarget(W, H, { type: T.UnsignedByteType, format: T.RGBAFormat, depthBuffer: false }); v.renderer.setOutputRenderTarget(v.target); }
  let quad: any; const far = new T.RenderTarget(W, H, { type: T.FloatType, format: T.RGBAFormat, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), watch = (): void => { const look = new T.NodeMaterial(); look.fragmentNode = S.vec4(S.texture(v.post.scenePass.getTexture('depth'), S.uv()).r, 0, 0, 1); look.depthTest = look.depthWrite = false; quad = new T.QuadMesh(look); }; watch();
  // A camera above the middle of the road that looks 16 m ahead, turned to the side by `turn`; the car goes along with it, `behind` metres back
  let s = 0, turn = 0; const mean = (at: number, f: (q: { x: number; y: number; z: number }) => number): number => { let a = 0; for (let i = -4; i <= 4; i++) a += f(st.place(at + i * 1.7, 0)) / 9; return a; };
  v.cameras.update = (): void => { const e = st.place(s, 0); C.position.set(e.x, mean(s, q => q.y) + 1.9, e.z); C.up.set(0, 1, 0); C.lookAt(mean(s + 16, q => q.x), mean(s + 16, q => q.y) + 1.4, mean(s + 16, q => q.z)); C.rotateY(turn); C.fov = 62; C.near = 0.12; C.updateProjectionMatrix(); C.updateMatrixWorld(true); };
  const go = (at: number, behind = 0): void => { s = at; const p = st.place(at - behind, 0), a = p.yaw, q = { px: p.x, py: p.y + 0.5, pz: p.z, qx: 0, qy: Math.sin(a / 2), qz: 0, qw: Math.cos(a / 2) }; g.s = at; Object.assign(c, q, { vx: Math.sin(a) * 27.8, vy: 0, vz: Math.cos(a) * 27.8 }); Object.assign(g.prev, q); c.F[0] = Math.sin(a); c.F[1] = 0; c.F[2] = Math.cos(a); };
  const draw = async (dt = 1e-4): Promise<void> => { await new Promise(q => requestAnimationFrame(q)); v.frame(g.sim, g.prev, 1, dt, { distance: 0, time: 0, s }); if (gl) v.renderer.backend.gl.finish(); else await v.renderer.backend.device.queue.onSubmittedWorkDone(); };
  // Which tree stands at a pixel: the one whose trunk is nearest to the point in the world that is seen there
  const cells = new Map<number, number[]>(); for (let i = 0; i < t.length; i += 8) { const k = Math.floor(t[i] / 8) * 4096 + Math.floor(t[i + 2] / 8); if (!cells.has(k)) cells.set(k, []); cells.get(k)!.push(i); }
  const shoot = async (): Promise<Shot> => {
    const R = v.renderer, up = <A extends Uint8Array | Float32Array>(a: A, k: number, step: number): A => { const o = new (a.constructor as new (n: number) => A)(W * H * k); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let e = 0; e < k; e++) o[(y * W + x) * k + e] = a[((gl ? H - 1 - y : y) * W + x) * step + e]; return o; };
    const col = up(await R.readRenderTargetPixelsAsync(v.target, 0, 0, W, H) as Uint8Array, 4, 4); R.setOutputRenderTarget(null); R.setRenderTarget(far); quad.render(R); R.setRenderTarget(null); R.setOutputRenderTarget(v.target); const raw = await R.readRenderTargetPixelsAsync(far, 0, 0, W, H) as Float32Array, d = up(raw, 1, raw.length / (W * H));
    const id = new Int32Array(W * H).fill(-1), P = new Float32Array(W * H * 3), p = new T.Vector3(); for (let i = 0; i < W * H; i++) { if (d[i] > 0.99999) continue; p.set((i % W + 0.5) / W * 2 - 1, 1 - (Math.floor(i / W) + 0.5) / H * 2, gl ? d[i] * 2 - 1 : d[i]).applyMatrix4(U.invViewProj.value).toArray(P, i * 3); let best = 1; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of cells.get((Math.floor(p.x / 8) + a) * 4096 + Math.floor(p.z / 8) + b) ?? []) { const tall = V.tall[t[o + 5]] * t[o + 3], y = p.y - t[o + 1], r = Math.hypot(p.x - t[o], p.z - t[o + 2]) / (tall * 0.33); if (y > tall * 0.12 && y < tall * 1.05 && r < best) { best = r; id[i] = o; } } }
    return { c: col, d, id, P, vp: U.viewProj.value.elements.slice(), eye: U.eye.value.toArray() };
  };
  const lab = (q: number[], at: number, n: number): Lab => { const f = (x: number): number => { const y = x / n / 255; return y <= 0.04045 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }, h = (x: number): number => x > 0.008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116, r = f(q[at]), G = f(q[at + 1]), B = f(q[at + 2]), X = h((0.4124 * r + 0.3576 * G + 0.1805 * B) / 0.9505), Y = h(0.2126 * r + 0.7152 * G + 0.0722 * B), Z = h((0.0193 * r + 0.1192 * G + 0.9505 * B) / 1.089); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
  const apart = (q: number[], n: number): number => { const a = lab(q, 0, n), b = lab(q, 3, n); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }, rms = (l: number[][]): number => Math.sqrt(l.reduce((a, [e, n]) => a + e * e * n, 0) / Math.max(1, l.reduce((a, q) => a + q[1], 0)));
  const each = (m: Map<number, number[]>, least: number, B: Shot, lo = 0, hi = 1e9): number[][] => [...m].filter(([o, q]) => { const d = Math.hypot(t[o] - B.eye[0], t[o + 1] - B.eye[1], t[o + 2] - B.eye[2]); return q[6] >= least && d >= lo && d <= hi; }).map(([, q]) => [apart(q, q[6]), q[6]]);
  const add = (m: Map<number, number[]>, k: number, A: Shot, i: number, B: Shot, j: number): void => { let q = m.get(k); if (!q) m.set(k, q = [0, 0, 0, 0, 0, 0, 0]); q[6]++; for (let e = 0; e < 3; e++) { q[e] += A.c[i * 4 + e]; q[e + 3] += B.c[j * 4 + e]; } };
  /** Two pictures of the same camera: trees, and the ground by fields. */
  const same = (A: Shot, B: Shot, lo: number, hi: number): [number[][], number[][]] => { const m = new Map<number, number[]>(), f = new Map<number, number[]>(); for (let i = 0; i < W * H; i++) { if (A.id[i] >= 0) add(m, A.id[i], A, i, B, i); if (B.id[i] >= 0 && B.id[i] !== A.id[i]) add(m, B.id[i], A, i, B, i); if (A.id[i] < 0 && B.id[i] < 0 && A.d[i] < 0.99999) add(f, (Math.floor(i / W) >> 4) * 256 + (i % W >> 4), A, i, B, i); } return [each(m, 40, B, lo, hi), [...f.values()].filter(q => q[6] >= 120).map(q => [apart(q, q[6]), q[6]])]; };
  const paper = (...l: Shot[]): void => { const k = document.createElement('canvas'), x = k.getContext('2d')!; k.width = W * l.length; k.height = H; l.forEach((q, i) => { const I = x.createImageData(W, H); I.data.set(q.c); x.putImageData(I, i * W, 0); }); sheets.push(k.toDataURL('image/png').split(',')[1]); };
  const hand: number[][] = [], map: number[][] = [], ground: number[][] = [], moving: number[][] = [], n = st.n, zoom = async (z: number): Promise<Shot> => { V.want.trees = z; v.opt.quality = 1 / z; V.again(); await draw(); await draw(); return shoot(); };
  if (!only) for (const part of [0.12, 0.3, 0.52, 0.76]) for (turn of [0, 1.2, -1.2]) {
    go(n * part, 8.9); v.shadows.renew(); await draw(); go(n * part); await draw(); { const A = await shoot(); v.shadows.renew(); await draw(); const B = await shoot(), [a, f] = same(A, B, 20, 80); map.push(...a); ground.push(...f); if (!turn) paper(A, B); }
    { const A = await zoom(1.35), B = await zoom(0.85); hand.push(...same(A, B, 40, 50)[0]); if (!turn) paper(A, B); V.want.trees = v.opt.quality = 1; V.again(); await draw(); }
  }
  // Separately track tree-frame pairs around the 34–45 m transition, including
  // a small shoulder on either side. Use the same distance window for both builds.
  const blend: number[][] = [];
  let triangles = 0, calls = 0, frames = 0;
  turn = 0; if (drive) {
    v.opt.taa = true; v.apply({ ...v.want }, v.governor.limits); watch(); const SPAN = 6; for (const part of [0.115, 0.3, 0.6]) { const first = n * part, steps = new Map<number, number[][]>(); let was: Shot | null = null; if (still) delete U.judge.value.copy; go(first); v.shadows.renew(); await draw(1); /* eyes get used to the light of the place */ if (still) { const J = U.judge.value; J.copy(C.position); J.copy = () => J; V.again(); v.shadows.reach(9.5); } v.cut(); for (let k = -10; k < drive; k++) {
      go(first + k * 27.8 / 60); await draw(1 / 60); if (k < 0) continue;
      frames++;
      triangles += v.renderer.info.render.triangles; calls += v.renderer.info.render.drawCalls;
      const B = await shoot(); if (was) { const A: Shot = was, m = new Map<number, number[]>(), e = A.vp;
        for (let i = 0; i < W * H; i++) { if (B.id[i] < 0) continue; const x = B.P[i * 3], y = B.P[i * 3 + 1], z = B.P[i * 3 + 2], w = e[3] * x + e[7] * y + e[11] * z + e[15], X = Math.floor(((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * W), Y = Math.floor((0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5) * H); if (X >= 0 && Y >= 0 && X < W && Y < H && A.id[Y * W + X] === B.id[i]) add(m, B.id[i], A, Y * W + X, B, i); }
        for (const [o, q] of m) { if (q[6] < 200 || Math.hypot(t[o] - B.eye[0], t[o + 2] - B.eye[2]) < 12) continue; /* what rushes past is a blur anyway */ const a = lab(q, 0, q[6]), c = lab(q, 3, q[6]); if (!steps.has(o)) steps.set(o, []); const delta = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          steps.get(o)!.push([k, ...delta, q[6]]);
          const distance = Math.hypot(t[o] - B.eye[0], t[o + 1] - B.eye[1], t[o + 2] - B.eye[2]);
          if (distance >= 32 && distance <= 48) blend.push([Math.hypot(...delta), q[6], part, k, o]); } } was = B; }
      for (const l of steps.values()) for (let i = SPAN; i + 2 * SPAN <= l.length; i++) { if (l[i + 2 * SPAN - 1][0] - l[i - SPAN][0] !== 3 * SPAN - 1) continue; const sum = (at: number, e: number): number => { let a = 0; for (let j = 0; j < SPAN; j++) a += l[at + j][e]; return a; }; moving.push([Math.hypot(...[1, 2, 3].map(e => sum(i, e) - (sum(i - SPAN, e) + sum(i + SPAN, e)) / 2)), l[i][4]]); } if (was) paper(was); } }
  if (!only && [hand, map, ground].some(samples => !samples.length || !Number.isFinite(rms(samples))))
    throw new Error('No valid samples for a tree or shadow comparison');
  if (drive && [moving, blend].some(samples => !samples.length || !Number.isFinite(rms(samples))))
    throw new Error('No valid matched tree samples on the drive');
  const profile = frames ? JSON.stringify({
    frames, driveSamples: moving.length, treeFramePairs: blend.length, delta: blend.length ? rms(blend) : null, drive: rms(moving),
    triangles: Math.round(triangles / frames), calls: calls / frames,
  }) : '';
  return { profile, blend, hand: rms(hand), map: rms(map), ground: rms(ground), drive: rms(moving), worst: moving.length ? moving.map(q => q[0]).sort((a, b) => b - a)[Math.floor(moving.length * 0.02)] : 0, sheets };
}
for (const stage of stages) {
  const p = await b.newPage({ viewport: { width: W, height: H } }), wrong: string[] = []; p.on('pageerror', (e: Error) => wrong.push(e.message)); p.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error') wrong.push(m.text().slice(0, 300)); }); await p.addInitScript('window.__name = f => f');
  await p.goto(`${url}?test&offscreen&w=${W}&h=${H}${gpu ? '' : '&webgl'}&notaa&blur=0&crowd=off&ground=512&stage=${stage}${night ? '&night=1' : ''}`); await p.waitForFunction('window.ready||window.failed', null, { timeout: 200_000 });
  const r = await p.evaluate(inPage, [W, H, drive, only, still] as [number, number, number, boolean, boolean]) as Awaited<ReturnType<typeof inPage>>, over = night ? [] : [...(['hand', 'map', 'ground'] as const).filter(k => !only && r[k] > MOST[k]), ...(drive && !still && r.drive > (FLOOR[stage] ?? Infinity) * 1.3 ? ['drive'] : [])]; if (over.length || wrong.length) bad++;
  console.log(`${stage}${night ? ' night' : ''}, ${gpu ? 'WebGPU' : 'WebGL2'}: ${only ? '' : `model to picture ${r.hand.toFixed(1)}, step of the shadow map ${r.map.toFixed(2)} on trees and ${r.ground.toFixed(2)} on the ground`}${only || !drive ? '' : ', '}${drive ? `on the drive ${r.drive.toFixed(2)}, ${r.worst.toFixed(1)} for the worst fiftieth` : ''}${over.length ? `  FAIL: ${over.join(', ')}` : ''}`); for (const w of wrong.slice(0, 3)) console.log('   ', w);
  if (r.profile) console.log(r.profile);
  // The same tree may pass the 200-pixel cutoff in only one build. Keep the
  // identities so comparisons can use the intersection of both sets of samples.
  if (out && drive) writeFileSync(`${out}/${stage}${night ? '_night' : ''}_trees.json`, JSON.stringify(r.blend.map(
    ([delta, pixels, part, frame, tree]) => ({ part, frame, tree, delta, pixels }))));
  if (out) r.sheets.forEach((q, i) => writeFileSync(`${out}/${stage}${night ? '_night' : ''}_${i >= r.sheets.length - (drive ? 3 : 0) ? 'drive' : i % 2 ? 'hand' : 'map'}_${i}.png`, Buffer.from(q, 'base64'))); await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
