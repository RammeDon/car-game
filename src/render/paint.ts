import * as THREE from 'three/webgpu';
import type { Press } from './press.ts';

/** A picture with all its smaller versions, ready for the graphics card: four bytes a point. */
export interface Levels { width: number; height: number; data: Uint8Array[] }

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), BACK = Uint8Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); });
/** Decodes a picture and works out its smaller versions. For workers: it takes a tenth of a second or two. */
export async function decode(file: Blob): Promise<Levels> {
  let width = 0, height = 0, px: Uint8Array; const D = (globalThis as unknown as { ImageDecoder?: new (o: object) => { decode(): Promise<{ image: { displayWidth: number; displayHeight: number; copyTo(b: Uint8Array, o: object): Promise<unknown>; close(): void } }>; close(): void } }).ImageDecoder;
  try { // exact, also where the fourth channel is small
    if (!D) throw 0; const d = new D({ data: file.stream(), type: file.type || 'image/webp', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), { image } = await d.decode(); width = image.displayWidth; height = image.displayHeight; px = new Uint8Array(width * height * 4); await image.copyTo(px, { format: 'RGBA' }); image.close(); d.close();
  } catch { const b = await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); width = b.width; height = b.height; const g = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0); b.close(); px = new Uint8Array(g.getImageData(0, 0, width, height).data.buffer); }
  const data = [px]; let w = width, h = height, a = px; while (w > 1 || h > 1) { const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4), dx = w > 1 ? 4 : 0, dy = h > 1 ? w * 4 : 0; for (let y = 0, q = 0; y < H; y++) { let p = Math.min(h - 1, y * 2) * w * 4; for (let x = 0; x < W; x++, p += 8, q += 4) { const b = p + dx, c = p + dy, d = c + dx; o[q] = BACK[(LINEAR[a[p]] + LINEAR[a[b]] + LINEAR[a[c]] + LINEAR[a[d]]) * 1024 | 0]; o[q + 1] = BACK[(LINEAR[a[p + 1]] + LINEAR[a[b + 1]] + LINEAR[a[c + 1]] + LINEAR[a[d + 1]]) * 1024 | 0]; o[q + 2] = BACK[(LINEAR[a[p + 2]] + LINEAR[a[b + 2]] + LINEAR[a[c + 2]] + LINEAR[a[d + 2]]) * 1024 | 0]; o[q + 3] = (a[p + 3] + a[b + 3] + a[c + 3] + a[d + 3] + 2) >> 2; } } data.push(o); a = o; w = W; h = H; }
  return { width, height, data };
}

/** The browser waits at least until the next picture. */
export const nextPicture = (): Promise<void> => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 200); /* pictures stand still in a hidden tab */ });
const SLICE = 5e6;
/** A colour texture that comes onto the graphics card a slice per picture, so that nothing ever waits for it. WebGPU only. */
export class SlowTexture {
  readonly texture: THREE.Texture; private gpu: { destroy(): void }; private gone = false;
  constructor(private renderer: THREE.WebGPURenderer, private levels: Levels, name: string) {
    const d = (renderer.backend as unknown as { device: { createTexture(o: object): { destroy(): void } } }).device; this.gpu = d.createTexture({ label: name, size: [levels.width, levels.height], mipLevelCount: levels.data.length, format: 'rgba8unorm-srgb', usage: 0x04 | 0x02 }); // to be sampled and written to
    const t = this.texture = new THREE.ExternalTexture(this.gpu as never); t.name = name; t.image = { width: levels.width, height: levels.height } as never; t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; t.addEventListener('dispose', () => { if (!this.gone) { this.gone = true; this.gpu.destroy(); } });
  }
  /** Packs it into a quarter of its size, a stretch per picture, before anybody looks at it. */
  async pack(p: Press): Promise<void> { if (this.gone || !p.can(this.gpu)) return; const now = await p.pack(this.gpu, nextPicture, 160_000); if (this.gone) { now.destroy(); return; } this.gpu.destroy(); this.gpu = now; (this.texture as unknown as { sourceTexture: object }).sourceTexture = now; }
  /** Hands over everything, a few megabytes per picture. */
  async send(): Promise<void> {
    const q = (this.renderer.backend as unknown as { device: { queue: { writeTexture(...a: unknown[]): void } } }).device.queue, { width, height, data } = this.levels; let budget = SLICE;
    for (let l = data.length - 1; l >= 0; l--) { const w = Math.max(1, width >> l), h = Math.max(1, height >> l), row = w * 4, step = Math.max(1, Math.floor(SLICE / row)); for (let y = 0; y < h; y += step) { const n = Math.min(step, h - y); if (budget < n * row) { await nextPicture(); budget = SLICE; } if (this.gone) return; q.writeTexture({ texture: this.gpu, mipLevel: l, origin: [0, y] }, data[l], { offset: y * row, bytesPerRow: row }, [w, n]); budget -= n * row; } } this.levels = { width, height, data: [] };
  }
}
