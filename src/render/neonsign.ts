import * as THREE from 'three/webgpu';
import { type Brand, BRANDS, STREET_BRANDS } from '../game/brands.ts';
import type { N } from './shared.ts';
import { float, mix, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from './tsl.ts';

const W = 640, H = 800, COLS = 5;
const makers = [...BRANDS, ...STREET_BRANDS.filter(b => !BRANDS.some(r => r.id === b.id))];
const rows = Math.ceil(makers.length / COLS);
/**
 * The sign of the maker whose car stands in the hall: emblem and name as bent glass tubes on a dark plate that hangs from the beam. The outline is
 * drawn on a small picture (red: the tube, green: the light around it, blue: the plate behind). All makers lie side by side on it from the start, so
 * a change of maker costs nothing.
 */
export class NeonSign {
  readonly group = new THREE.Group(); private canvas = document.createElement('canvas'); private map: THREE.CanvasTexture; private on = uniform(0); private cell = uniform(new THREE.Vector2()); private want: Brand | null = null; private shown: Brand | null = null; private t = 9;
  constructor(hue: N, neon: N) {
    this.canvas.width = W * COLS; this.canvas.height = H * rows; this.map = new THREE.CanvasTexture(this.canvas); this.map.generateMipmaps = true; this.map.minFilter = THREE.LinearMipmapLinearFilter; this.map.anisotropy = 4; this.map.colorSpace = THREE.NoColorSpace;
    makers.forEach((b, i) => this.draw(b, i)); this.map.needsUpdate = true; this.map.onUpdate = () => { this.map.image = { width: this.canvas.width, height: this.canvas.height } as never; this.canvas.width = this.canvas.height = 1; }; /* painted once, pixels nobody needs any more */ const s = texture(this.map, uv().add(this.cell).div(vec2(COLS, rows))), k = this.on.mul(neon), glow = mix(hue, vec3(1), s.x.pow(6).mul(0.10)).mul(s.x.pow(1.3)).mul(1.15).add(hue.mul(s.y.pow(1.3)).mul(s.x.oneMinus()).mul(2.6)).mul(k), dead = vec3(0.05, 0.052, 0.055).mul(s.x) /* glass that is off */, edge = smoothstep(0.5, 0.497, uv().sub(0.5).abs().x).mul(smoothstep(0.5, 0.497, uv().sub(0.5).abs().y));
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, forceSinglePass: true, transparent: true, fog: false, depthWrite: false }); m.colorNode = vec4(vec3(0.010, 0.011, 0.012).add(hue.mul(k).mul(0.012)).mul(s.z).add(glow).add(dead), s.z.mul(0.80).add(s.y.mul(this.on)).add(s.x).min(1).mul(edge)); m.premultipliedAlpha = false; const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.5), m); plate.renderOrder = 4; plate.name = 'sign'; this.group.add(plate);
    // The air around it
    const h = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false }), r = uv().sub(0.5).mul(vec2(2, 2)).length(); h.colorNode = vec4(hue.mul(k).mul(float(1).sub(r).max(0).pow(2.2)).mul(0.24), 1); const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), h); halo.renderOrder = 6; halo.position.z = 0.03; this.group.add(halo);
    // Two steel cables up to the ceiling
    const steel = new THREE.MeshBasicNodeMaterial({ fog: false }); steel.colorNode = vec4(vec3(0.02).add(hue.mul(neon).mul(0.03)), 1); for (const x of [-0.5, 0.5]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.62, 5), steel); c.position.set(x, 1.05, 0); this.group.add(c); }
  }
  show(b: Brand): void { if (b === this.want) return; this.want = b; this.t = 0; }
  private draw(b: Brand, cell: number): void {
    const g = this.canvas.getContext('2d')!, line = (w: number, c: string, blur = 0): void => { g.lineWidth = w; g.strokeStyle = c; g.shadowBlur = blur; g.shadowColor = c; }; g.save(); g.setTransform(1, 0, 0, 1, cell % COLS * W, Math.floor(cell / COLS) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#0000ff'; g.beginPath(); g.roundRect(10, 10, W - 20, H - 20, 26); g.fill(); g.globalCompositeOperation = 'lighter'; g.lineJoin = g.lineCap = 'round';
    const put = (d: string, x: number, y: number, k: number, wide: number): void => { const p = new Path2D(), q = new Path2D(d); p.addPath(q, new DOMMatrix([k, 0, 0, k, x, y])); for (const [w, a, blur] of [[wide * 6, 0.05, 40], [wide * 3.2, 0.12, 18], [wide * 1.7, 0.30, 7]]) { line(w, `rgba(0,255,0,${a})`, blur); g.stroke(p); } line(wide, 'rgba(255,60,0,1)', 2); g.stroke(p); };
    put(b.emblem, W / 2, 330, 2.55, 7); const k = Math.min(0.95, (W - 130) / b.word.w); put(b.word.d, (W - b.word.w * k) / 2, 660, k, 4.6); g.restore();
  }
  update(dt: number): void {
    this.t += dt; const t = this.t; if (this.want !== this.shown) { this.on.value *= Math.exp(-dt * 26); if (this.on.value < 0.02 || t > 0.16) { this.on.value = 0; this.shown = this.want; const i = Math.max(0, makers.findIndex(b => b.id === this.want?.id)); this.cell.value.set(i % COLS, rows - 1 - Math.floor(i / COLS)); this.t = 0.2; } return; }
    // New gas needs a few tries before it stays lit
    const u = t - 0.2, fit = u < 0.55 ? (Math.sin(u * 67) + Math.sin(u * 109 + 1) > 0.1 ? 0.85 : 0.08) : 1; this.on.value = Math.max(this.on.value * Math.exp(-dt * 24), fit * (0.985 + 0.015 * Math.sin(t * 100)));
  }
}
