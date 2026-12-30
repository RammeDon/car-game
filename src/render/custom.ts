import * as THREE from 'three/webgpu';
import { FACTORY } from './stock.ts';

export interface StreetLook {
  paint: string; rimColor: string; neon: string; finish: number;
  vinyl: number; vinyl2: number; vinyl3: number; vinyl4: number;
  vinylColor: string; vinylColor2: string; vinylColor3: string; vinylColor4: string;
  rims: number; front: number; rear: number; skirts: number; hood: number;
  roof: number; spoiler: number; exhaust: number; tint: number; lights: number; arches: number;
}

export const paintColor = (id: string, look: Partial<StreetLook>) => new THREE.Color(look.paint || FACTORY[id][0]);

/** One composited print for either side. The centre stripes are projected
 * separately in the shader so they continue over the bonnet and roof. */
export function graphics(look: Partial<StreetLook>): THREE.Texture {
  if (![look.vinyl, look.vinyl2, look.vinyl3, look.vinyl4].some(v => v && v > 1)) {
    const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    blank.needsUpdate = true;
    return blank;
  }
  const panel = document.createElement('canvas');
  panel.width = 2048; panel.height = 512;
  const g = panel.getContext('2d')!;
  const polygon = (s: string) => g.fill(new Path2D(s));
  for (const suffix of ['', '2', '3', '4'] as const) {
    const kind = look[`vinyl${suffix}`];
    g.fillStyle = look[`vinylColor${suffix}`] || '#eeeeee';
    if (kind === 2) {
      for (let i = 0; i < 3; i++) {
        g.save(); g.translate(i * 156, -i * 34);
        polygon('M480 356 L994 280 1312 86 1031 306 Z M829 327 L1044 311 1160 228 1048 320 Z');
        g.restore();
      }
    } else if (kind === 3) {
      polygon('M0 400 V104 C320 85 384 226 737 89 C562 256 990 166 1193 84 C859 313 754 87 583 275 C819 197 953 320 1512 137 C1195 356 954 212 987 320 C1052 353 1185 310 1333 289 C1054 395 740 290 790 364 Q861 384 1061 381 Z');
    } else if (kind === 4) {
      g.save(); g.transform(1, -.14, -.4, 1, 183, 142);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 29; x++) {
        const d = Math.min(1, (29 - x) / 8) * 55;
        if ((x + y) % 2) g.fillRect(355 + x * 55, 152 + y * 55, d, d);
      }
      g.restore();
    } else if (kind === 5) {
      polygon('M0 318 Q982 460 1350 205 Q1580 43 2048 80 L2048 155 Q1666 77 1362 256 Q1014 473 0 337 Z M0 355 Q988 475 1371 269 Q1654 99 2048 172 V180 Q1654 110 1376 280 Q988 484 0 365 Z');
    }
  }
  const t = new THREE.CanvasTexture(panel);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return t;
}

export function stripes(look: Partial<StreetLook>): string {
  for (const suffix of ['4', '3', '2', ''] as const)
    if (look[`vinyl${suffix}`] === 1) return look[`vinylColor${suffix}`] || '#eeeeee';
  return '';
}
