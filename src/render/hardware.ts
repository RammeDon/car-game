import type * as THREE from 'three/webgpu';
import type { GpuClock } from './gpuclock.ts';

/** What the browser tells about this computer. `power`: how fast its graphics card should be, 1 = GeForce RTX 3060 Ti. A guess from the name, only good for the first picture: what counts is measured. */
export interface Machine { card: string; kind: 'dedicated' | 'integrated' | 'phone' | 'software' | 'unknown'; power: number; /** Threads of the processor, 0 if the browser keeps that to itself. */ threads: number; /** Main memory in GB, at most what the browser says. */ memory: number; backend: string }
type Row = [RegExp, number];
/** Cards by name, the first match counts. Rounded figures from public tests of games, all against the 3060 Ti. */
const DEDICATED: Row[] = [
  [/RTX ?5090/, 3.2], [/RTX ?5080/, 2.1], [/RTX ?5070 ?Ti/, 1.8], [/RTX ?5070/, 1.45], [/RTX ?5060 ?Ti/, 1.15], [/RTX ?5060/, 1], [/RTX ?5050/, 0.75], [/RTX ?4090/, 2.6], [/RTX ?4080/, 1.95], [/RTX ?4070 ?Ti/, 1.6], [/RTX ?4070 ?S/, 1.5], [/RTX ?4070/, 1.3], [/RTX ?4060 ?Ti/, 1.1], [/RTX ?4060/, 0.92], [/RTX ?4050/, 0.75], [/RTX ?3090/, 1.55], [/RTX ?3080/, 1.4], [/RTX ?3070/, 1.13], [/RTX ?3060 ?Ti/, 1], [/RTX ?3060/, 0.77], [/RTX ?3050/, 0.55],
  [/RTX ?2080 ?Ti/, 1.12], [/RTX ?2080/, 0.95], [/RTX ?2070/, 0.8], [/RTX ?2060/, 0.67], [/RTX ?2050/, 0.42], [/GTX ?1660/, 0.52], [/GTX ?1650/, 0.36], [/GTX ?1630/, 0.2], [/GTX ?1080 ?Ti/, 0.85], [/GTX ?1080/, 0.66], [/GTX ?1070/, 0.55], [/GTX ?1060/, 0.4], [/GTX ?1050 ?Ti/, 0.24], [/GTX ?1050/, 0.2], [/GTX ?9[78]0/, 0.38], [/GTX ?9[56]0/, 0.2], [/GTX ?[67]\d0/, 0.16], [/GeForce MX|GT ?10[13]0|GT ?[67]\d0/, 0.1], [/RTX ?A?[4-6]000/, 1.4], [/RTX ?A?[23]000/, 0.7], [/Quadro|T[1-6]00\b/, 0.25],
  [/RX ?9070 ?XT/, 1.9], [/RX ?9070/, 1.65], [/RX ?9060/, 1.1], [/RX ?7900/, 2], [/RX ?7800/, 1.4], [/RX ?7700/, 1.2], [/RX ?7600/, 0.85], [/RX ?6[89]\d0/, 1.4], [/RX ?67\d0/, 0.95], [/RX ?66\d0/, 0.7], [/RX ?6[345]\d0/, 0.32], [/RX ?5700/, 0.72], [/RX ?5600/, 0.62], [/RX ?5[35]00/, 0.37], [/Radeon VII/, 0.75], [/Vega ?(56|64)/, 0.56], [/RX ?5[789]0/, 0.38], [/RX ?4[78]0/, 0.34], [/RX ?[45][56]0/, 0.17], [/Arc.*B5[78]0/, 0.95], [/Arc.*A7[57]0/, 0.72], [/Arc.*A[35]\d\d/, 0.32],
];
const INTEGRATED: Row[] = [
  [/8060S|8050S/, 0.6], [/(890|880)M/, 0.27], [/(780|760)M/, 0.22], [/(680|660)M/, 0.18], [/740M|610M/, 0.08], [/Radeon.*(Vega|Graphics)/, 0.08], [/Arc/, 0.24], [/Iris.*Xe/, 0.11], [/Iris/, 0.07], [/UHD/, 0.045], [/HD Graphics/, 0.03],
  [/M\d+ Ultra/, 1.7], [/M[34] Max/, 1.15], [/M\d+ Max/, 0.85], [/M\d+ Pro/, 0.5], [/M[45]\b/, 0.36], [/M3\b/, 0.32], [/M2\b/, 0.28], [/M1\b/, 0.22],
];
const PHONE: Row[] = [[/Adreno.*X1/, 0.14], [/Adreno.*[78]\d\d/, 0.12], [/Adreno/, 0.05], [/Mali-G7[1-9]\d|Immortalis/, 0.1], [/Mali|PowerVR|Xclipse/, 0.05], [/Apple GPU/, 0.25]];
/** What WebGPU says where the name is kept back: only the family of the chip. */
const FAMILY: [RegExp, number, Machine['kind']][] = [[/blackwell/, 1.45, 'dedicated'], [/lovelace/, 1.15, 'dedicated'], [/ampere/, 0.9, 'dedicated'], [/turing/, 0.6, 'dedicated'], [/pascal/, 0.45, 'dedicated'], [/maxwell/, 0.25, 'dedicated'], [/kepler|fermi/, 0.1, 'dedicated'], [/rdna-4/, 1.5, 'dedicated'], [/rdna-3/, 1, 'dedicated'], [/rdna-2/, 0.8, 'dedicated'], [/rdna-1/, 0.6, 'dedicated'], [/gcn-[45]/, 0.25, 'dedicated'], [/gcn|terascale/, 0.1, 'dedicated'], [/xe-2?hpg/, 0.7, 'dedicated'], [/xe-2?lpg/, 0.2, 'integrated'], [/gen-12/, 0.1, 'integrated'], [/gen-/, 0.04, 'integrated'], [/common-3|apple/, 0.3, 'integrated'], [/adreno|qualcomm/, 0.1, 'phone'], [/valhall|bifrost|mali/, 0.06, 'phone']];

/** The name as it stands on the box, out of what the browser says. */
export function tidy(raw: string): string {
  const m = /^ANGLE \(([^,]*), (.*)\)$/.exec(raw); let s = m ? m[2] : raw; s = s.replace(/^ANGLE Metal Renderer: /, '').replace(/, or similar$/, '').replace(/\s*\(0x[0-9a-f]+\).*$/i, '').replace(/\s*(Direct3D|OpenGL|Vulkan|D3D|vs_|ps_).*$/, '').replace(/,\s*(Unspecified Version|Version .*)$/, '').replace(/\((R|TM|C)\)/gi, '').replace(/\/PCIe.*|\/SSE2.*/, '').replace(/^NVIDIA (?=NVIDIA|GeForce|RTX|GTX)/, '').replace(/^NVIDIA /, '').replace(/,.*$/, ''); return s.replace(/\s+/g, ' ').trim();
}
export function powerOf(name: string, family = ''): { power: number; kind: Machine['kind'] } {
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name + family)) return { power: 0.002, kind: 'software' }; const at = (l: Row[]): number | undefined => l.find(([r]) => r.test(name))?.[1];
  const d = at(DEDICATED); if (d) return { power: d * (/laptop|mobile|max-q/i.test(name) ? 0.78 : 1), kind: 'dedicated' }; const p = at(PHONE); if (p) return { power: p, kind: 'phone' }; const i = at(INTEGRATED); if (i) return { power: i, kind: 'integrated' };
  const f = FAMILY.find(([r]) => r.test(family.toLowerCase())); if (f) return { power: f[1], kind: f[2] }; return { power: 0.3, kind: 'unknown' };
}
/** Asks the browser. The small WebGL picture is only there to read the name, WebGPU mostly keeps that back. */
export function lookAround(renderer: THREE.WebGPURenderer): Machine {
  const B = renderer.backend as unknown as { isWebGPUBackend?: boolean; adapter?: { info?: GPUInfo }; device?: { adapterInfo?: GPUInfo } }, info = B.device?.adapterInfo ?? B.adapter?.info, family = [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' '); let raw = '';
  try { const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), ext = gl?.getExtension('WEBGL_debug_renderer_info'); raw = String(gl?.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* then without a name */ }
  // On a computer with two cards the two may have been given different ones: the one that draws the game counts
  const vendor = /nvidia|amd|intel|apple|qualcomm|arm/i.exec(info?.vendor ?? '')?.[0].toLowerCase(), says = raw.toLowerCase(), soft = powerOf(raw, family).kind === 'software', same = !vendor || says.includes(vendor) || vendor === 'amd' && /radeon|ati/.test(says) || !says, name = same ? tidy(raw) : '', n = navigator as Navigator & { deviceMemory?: number };
  return { card: soft ? 'No graphics card in use' : name || (info?.description || [info?.vendor, info?.architecture].filter(Boolean).join(' ') || 'Unknown graphics card'), ...powerOf(soft ? raw + family : name, family), threads: n.hardwareConcurrency || 0, memory: n.deviceMemory || 0, backend: B.isWebGPUBackend ? 'WebGPU' : 'WebGL2' };
}
interface GPUInfo { vendor?: string; architecture?: string; description?: string }

/** What drawing a picture has taken: milliseconds of the card and of the processor, the middle of all that were measured. */
export interface Taken { card: number; processor: number; pictures: number }
/**
 * Draws pictures as fast as it goes, one after the other, and takes the time. Not in step with the screen: a card that waits in between slows its clocks down and looks weaker than it is.
 * `card`: asks the card's own clock where there is one (`clock`), otherwise the time until everything has been drawn, less what the processor needed.
 */
export async function takeTime(renderer: THREE.WebGPURenderer, clock: Pick<GpuClock, 'every' | 'works' | 'onSample'>, draw: () => void, o: { skip: number; pictures: number; seconds: number }): Promise<Taken> {
  const R = renderer as unknown as { _animation?: { updateFrame?(): void }; backend: { device?: { queue: { onSubmittedWorkDone(): Promise<unknown> } }; gl?: WebGL2RenderingContext } }, own: number[] = [], till: number[] = [], think: number[] = [], start = performance.now(), was = { every: clock.every, sample: clock.onSample }; let counting = false;
  clock.every = 1; clock.onSample = s => { if (counting) own.push(s.ms); };
  try {
    for (let i = 0; i < o.skip + o.pictures; i++) {
      // Now and then the page gets a turn, so that the loading screen moves and the picture reaches the screen. In between three.js is told that a new one begins
      if (i % 6 === 0 || !R._animation?.updateFrame) await new Promise(r => requestAnimationFrame(r)); else R._animation.updateFrame(); if (i === o.skip) counting = true;
      const t0 = performance.now(); draw(); const t1 = performance.now(); await finished(R.backend); const t2 = performance.now(); if (i >= o.skip) { think.push(t1 - t0); till.push(Math.max(0.1, t2 - t1)); } if (t2 - start > o.seconds * 1000 && think.length) break;
    }
    await new Promise(r => setTimeout(r, 30));
  } finally { clock.every = was.every; clock.onSample = was.sample; }
  const mid = (a: number[]): number => a.sort((x, y) => x - y)[a.length >> 1] ?? 0; return { card: clock.works && own.length >= Math.min(3, think.length) ? mid(own) : mid(till), processor: mid(think), pictures: think.length };
}
/** The card has done everything it was given. */
export function finished(b: { device?: { queue: { onSubmittedWorkDone(): Promise<unknown> } }; gl?: WebGL2RenderingContext }): Promise<unknown> {
  if (b.device) return b.device.queue.onSubmittedWorkDone(); const gl = b.gl; if (!gl) return Promise.resolve(); const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!s) return Promise.resolve();
  return new Promise<void>(ok => { const c = new MessageChannel(), t0 = performance.now(); c.port1.onmessage = () => { const q = gl.clientWaitSync(s, 0, 0); if (q === gl.TIMEOUT_EXPIRED && performance.now() - t0 < 8000) c.port2.postMessage(0); else { gl.deleteSync(s); c.port1.close(); ok(); } }; c.port2.postMessage(0); });
}
