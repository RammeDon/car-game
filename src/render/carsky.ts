import * as THREE from 'three/webgpu';
import { release, type SkyInfo } from './assets.ts';
import { Surroundings } from './carskin.ts';
import type { Land } from './lands.ts';

/** What the car reflects: sky above a wall of trees with a gap along the road, gravel below. */
function reflectionMap(sky: SkyInfo, imp: THREE.Texture, land: Land): THREE.DataTexture {
  const w = 1024, h = 512, src = sky.light!, sw = sky.texture.image.width >> 1, sh = sky.texture.image.height >> 1, sc = 3, out = new Float32Array(w * h * 4), c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true })!; let seed = 5; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const im = imp.userData.small as ImageBitmap, el = (y: number) => (0.5 - y / h) * Math.PI;
  for (const [n, d0, d1] of [[260, 40, 90], [170, 16, 40], [70, 8, 16]]) for (let i = 0; i < n * land.mirror.trees; i++) {
    const az = R() * 2 * Math.PI, dist = d0 + (d1 - d0) * R(), gap = Math.abs(Math.sin(az - Math.PI / 2)) ; // the road runs along the car's Z axis
    if (Math.abs(dist * Math.cos(az)) < 5.5 && gap > 0.2) continue;
    const row = land.grove === 'hellas' ? 3 + Math.floor(R() * 12) : Math.floor(R() * 6), H = row < 3 ? 15 : 12, top = Math.atan((H - 1) / dist), bot = Math.atan(-1 / dist), y0 = (0.5 - top / Math.PI) * h, y1 = (0.5 - bot / Math.PI) * h, ph = y1 - y0, pw = Math.max(ph * 0.5 , Math.atan(H * 0.25 / dist) / Math.PI * w * 0.5), x = az / (2 * Math.PI) * w, br = 0.20 + 0.30 * dist / 90;
    g.filter = `brightness(${br})`; for (const o of [-w, 0, w]) g.drawImage(im, Math.floor(R() * 8) * 128, row * 256, 128, 256, x - pw / 2 + o, y0, pw, ph);
  }
  const px = g.getImageData(0, 0, w, h).data, hz = sky.haze;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, s = (Math.min(sh - 1, Math.floor(y / h * sh)) * sw + Math.floor(x / w * sw)) * sc, a = px[i + 3] / 255, e = el(y);
    for (let k = 0; k < 3; k++) { const H = [hz.r, hz.g, hz.b][k]; let v = src[s + k]; if (e < 0.0) v = H * land.mirror.ground[k] * (0.55 + 0.45 * Math.min(1, -e * 2.5)); const t = (px[i + k] / 255) ** 2.2 * H * 0.85 + H * 0.02; out[i + k] = v * (1 - a) + t * a; } out[i + 3] = 1;
  }
  const t = new THREE.DataTexture(out as never, w, h, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** What cars mirror under each sky, worked out once. */
const known = new Map<SkyInfo, THREE.RenderTarget>();
/** Let go of what cars mirrored under a sky that is no longer over any stage. */
export function dropSky(sky: SkyInfo): void { known.get(sky)?.dispose(); known.delete(sky); }
/** Another sky or landscape: all cars mirror it from now on. */
export function surround(renderer: THREE.WebGPURenderer, sky: SkyInfo, imp: THREE.Texture, land: Land): void {
  let made = known.get(sky); if (!made) { const m = reflectionMap(sky, imp, land), tool = new THREE.PMREMGenerator(renderer as never) as unknown as { fromEquirectangular(t: THREE.Texture): THREE.RenderTarget; dispose(): void }; known.set(sky, made = tool.fromEquirectangular(m)); tool.dispose(); m.dispose(); (m.image as { data: unknown }).data = null; /* or three.js would keep 8 MB of it for every change of land */ release(sky); } const map = made.texture;
  if (Surroundings.sky === map) return; Surroundings.sky = map; for (const q of Surroundings.looks) q.value = map;
}
