import * as THREE from 'three/webgpu';
import type { Obstacle } from '../physics/sim.ts';
import { STREET_BRANDS } from '../game/brands.ts';
import { CIRCUITS } from '../game/stages.ts';
import { stand, straight } from '../game/paddock.ts';
import type { Stage, Way } from '../game/stage.ts';
import { Still } from './herd.ts';
import { glow, type Lamp } from './roadside.ts';
import { RoughMaterial } from './shared.ts';
import { LAYER_NEAR } from './sky.ts';
import { float, texture, uv, vec4, vertexColor } from './tsl.ts';

// The pits, control room and gantry wear the local colours. Pair the wooded
// hill circuits with afternoon light and the open courses with a lower skyline.
const venues: Record<string, { color: string; sky: 'touge' | 'forest' | 'hellas'; partner: string; floors: number; span: number }> = {
  sunbank:    { color: '#347dcc', sky: 'forest', partner: 'benton',  floors: 4, span: 10 },
  duinmeer:   { color: '#ff7035', sky: 'forest', partner: 'skarv',   floors: 2, span: 14 },
  torrente:   { color: '#dd322c', sky: 'hellas', partner: 'isegrim', floors: 2, span: 32 },
  locks:      { color: '#d62c47', sky: 'forest', partner: 'harlan',  floors: 1, span: 38 },
  highrock:   { color: '#ffba28', sky: 'hellas', partner: 'benton',  floors: 2, span: 12 },
  lagoa:      { color: '#14995f', sky: 'hellas', partner: 'saika',   floors: 3, span: 22 },
  aubiers:    { color: '#277cbd', sky: 'forest', partner: 'causse',  floors: 2, span: 50 },
  mizuki:     { color: '#e74564', sky: 'touge',  partner: 'mizuchi', floors: 3, span: 18 },
  brume:      { color: '#f0aa24', sky: 'touge',  partner: 'oroshi',  floors: 1, span: 28 },
  falkenwald: { color: '#18a892', sky: 'touge',  partner: 'rabe',    floors: 3, span: 12 },
};
export const circuitSky = (id: string) => venues[id].sky;
const rows = Math.ceil((16 + STREET_BRANDS.length) / 4);
let paint: RoughMaterial, signs: RoughMaterial;
/** Shared across tracks and both directions, including after a graphics change. */
function materials(): void {
  if (paint) return;
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = rows * 256;
  const g = canvas.getContext('2d')!;
  const titles = [...CIRCUITS.map(c => c.name.toUpperCase()), '100', '50', 'GRUS', 'TIME ATTACK', '» » »', '« « «'];
  titles.forEach((name, i) => {
    g.save(); g.translate((i % 4) * 512, Math.floor(i / 4) * 256);
    const brake = i === 10 || i === 11;
    g.fillStyle = brake ? '#ffffff' : '#121721'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = i < CIRCUITS.length ? venues[CIRCUITS[i].id].color : '#ffcd31'; g.fillRect(0, 0, 512, 16); g.fillRect(0, 240, 512, 16);
    g.fillStyle = brake ? '#070b11' : i >= 14 ? '#ffcd31' : '#ffffff';
    g.font = 'italic 900 ' + (brake || i >= 14 ? 220 : 155) + 'px Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 256, 143, 464);
    g.restore();
  });
  STREET_BRANDS.forEach((brand, i) => {
    const cell = i + 16;
    g.save(); g.translate((cell % 4) * 512, Math.floor(cell / 4) * 256);
    g.fillStyle = '#10141b'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = brand.neon; g.fillRect(0, 232, 512, 24);
    g.translate(94, 122); g.scale(0.72, 0.72); g.fill(new Path2D(brand.emblem), 'evenodd');
    const k = Math.min(1.45, 416 / brand.word.w);
    g.translate(137, -50 * k); g.scale(k, k);
    g.fillStyle = '#ffffff'; g.fill(new Path2D(brand.word.d), 'evenodd');
    g.restore();
  });
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  paint = new RoughMaterial(); paint.colorNode = vec4(vertexColor().xyz, 1); paint.roughnessNode = float(0.74);
  signs = new RoughMaterial(); const print = texture(map, uv()).xyz;
  signs.colorNode = vec4(print, 1); signs.emissiveNode = print.mul(glow).mul(0.64); signs.roughnessNode = float(0.5);
}

type Position = { x: number; y: number; z: number; yaw: number };
type Part = { geometry: THREE.BufferGeometry; group: string };
/** A small number of culled draws, irrespective of how many sectors are furnished. */
export function circuitFurniture(stage: Stage, way: Way, obstacles: Obstacle[]): THREE.Group {
  materials();
  const group = new THREE.Group(), still: Still[] = [], lamps: Lamp[] = [];
  group.userData = { still, lamps, posts: [] };
  const id = CIRCUITS.findIndex(c => c.id === stage.data.circuit), venue = venues[CIRCUITS[id].id];
  const { color, floors, span } = venue, partner = 16 + STREET_BRANDS.findIndex(b => b.id === venue.partner);
  const white = '#e6e5dd', ink = '#252b32', steel = '#8b9094', concrete = '#b1b1a9';
  const parts: Part[] = [], prints: Part[] = [], cube = new THREE.BoxGeometry(), plane = new THREE.PlaneGeometry();
  const chunk = (p: Position) => Math.round(p.x / 110) + ',' + Math.round(p.z / 110);
  const box = (p: Position, up: number, x: number, y: number, z: number, tint: string, lean = 0) => {
    const geometry = cube.clone().scale(x, y, z).rotateZ(lean).rotateY(p.yaw).translate(p.x, p.y + up, p.z);
    const c = new THREE.Color(tint), rgb = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push({ geometry, group: chunk(p) });
  };
  const panel = (p: Position, up: number, w: number, h: number, cell: number, turn = Math.PI) => {
    const geometry = plane.clone().scale(w, h, 1).rotateY(p.yaw + turn).translate(p.x, p.y + up, p.z);
    const t = geometry.attributes.uv;
    for (let k = 0; k < t.count; k++) t.setXY(k, (cell % 4 + 0.01 + 0.98 * t.getX(k)) / 4, (rows - 1 - Math.floor(cell / 4) + 0.01 + 0.98 * t.getY(k)) / rows);
    prints.push({ geometry, group: chunk(p) });
  };
  // Collision boxes come from the scatter worker. Follow their actual extents.
  for (const o of obstacles) if (o.kind === 'wall' && o.box) {
    const p = { x: o.x, z: o.z, y: o.y, yaw: o.box.yaw }, len = o.box.hz * 2;
    box(p, 0.68, 0.48, 1.36, len, concrete);
    box(p, 1.1, 0.49, 0.35, len, parts.length % 8 < 4 ? color : white);
  }
  const at = (s: number, d = 0) => straight(stage, s, d);
  const a = stand;
  // Raked spectator stand and cantilevered roof opposite the pit garages.
  for (let r = 0; r < a.rows; r++) {
    const height = a.rise * (r + 1), p = at(0, a.front + (r + 0.5) * a.depth);
    box(p, height / 2 - 0.2, a.depth, height + 0.4, a.length, r % 2 ? steel : concrete);
    box(p, height - 0.14, a.depth + 0.02, 0.16, a.length, color);
  }
  for (let s = -45; s <= 45; s += 9) {
    box(at(s, 21.3), 4, 0.45, 9.2, 0.45, ink);
    box(at(s, 17.4), 7.7, 11.6, 0.26, 0.32, steel, -0.12);
  }
  box(at(0, 17.4), 7.97, 11.7, 0.24, 94, white, -0.12);
  box(at(0, 11.6), 8.57, 0.16, 0.66, 94, color);
  for (let s = -44; s <= 44; s += 8) {
    box(at(s, -18), 2.85, 7.2, 6.7, 8, concrete);
    box(at(s, -14.36), 1.76, 0.16, 3.52, 7.16, ink);
    for (let k = 0; k < 8; k++) box(at(s, -14.25), 0.24 + 0.42 * k, 0.1, 0.38, 6.8, steel);
    box(at(s, -14.31), 5, 0.28, 1.72, 7.86, '#324653');
    for (const dz of [-3, -1, 1, 3]) box(at(s + dz, -14.14), 5, 0.08, 1.74, 0.085, ink);
    if (s % 16 === 4) panel(at(s, 13.42), 0.83, 6.6, 1.1, 12, -Math.PI / 2);
    panel(at(s, -13.94), 3.88, 5.2, 0.65, (s + 44) % 16 ? 12 : 13, Math.PI / 2);
  }
  box(at(0, -17.45), 6.38, 8.5, 0.36, 98, color);
  box(at(0, -16.85), 3.85, 5.6, 0.55, 96, white);
  // Glazed race control above the pit boxes, with a projecting roof and a radio mast.
  const tower = at(0, -17.7);
  for (let floor = 0; floor < floors; floor++) {
    const y = 6.55 + floor * 3;
    box(tower, y + 1.5, 6.6, 3, span, '#253646');
    box(tower, y + 0.36, 7.1, 0.8, span + 0.55, floor ? white : color);
    for (let k = -span / 2; k <= span / 2; k += 2) box(at(k, -14.36), y + 1.7, 0.14, 2.45, 0.13, ink);
  }
  const roof = 6.55 + 3 * floors;
  box(tower, roof, 8.8, 0.46, span + 1.6, color);
  box(at(-span / 3, -18), roof + 2.3, 0.16, 5, 0.16, steel);
  for (const y of [2.4, 3.3, 4.2]) box(at(-span / 3, -18), roof + y, 0.1, 0.12, 1.35, ink);
  // One timing bridge, readable from either direction. Keep it a little
  // beyond the stripe so that the launch camera sees the whole banner.
  const extent = stage.w[0] / 2 + 4.65;
  const line = way.place(15, 0);
  for (const side of [-1, 1]) {
    const leg = way.place(15, side * extent);
    box(leg, 3.15, 0.6, 7.2, 1.3, ink);
    box(leg, 3, 0.62, 3.6, 1.32, color);
  }
  box(line, 6.4, extent * 2 + 0.8, 2.1, 1.6, ink);
  for (const dir of [-1, 1]) {
    const s = 15 + dir * 0.81, turn = dir < 0 ? Math.PI : 0;
    panel(way.place(s, 0), 6.4, 12, 2, id, turn);
    for (const side of [-1, 1]) panel(way.place(s, side * 8.5), 6.4, 4.6, 2, partner, turn);
  }
  // Braking distances measured in the direction of travel.
  let previous = -Infinity;
  for (const n of way.data.notes) {
    if (!n.dir || n.grade > 4 || n.s - previous < 145) continue;
    previous = n.s;
    for (const gap of [100, 50]) {
      const s = n.s - gap;
      if (s < 30) continue;
      const p = way.place(s, -n.dir * (way.at(way.w, s) / 2 + 3.4));
      box(p, 0.7, 0.12, 1.7, 0.12, steel);
      panel(p, 1.65, 1.65, 0.96, gap === 100 ? 10 : 11);
    }
    if (n.grade <= 3) for (const offset of [9, 20, 31]) {
      const s = n.s + offset, p = way.place(s, -n.dir * (way.at(way.w, s) / 2 + 4.2));
      box(p, 1.24, 0.1, 1.5, 0.1, ink);
      panel(p, 1.85, 2.4, 1, n.dir > 0 ? 15 : 14);
    }
  }
  // White pools at the pits, then alternating lights round the lap.
  for (let s = 0; s < stage.n - 25; s += 52) {
    const side = (s / 52) % 2 ? 1 : -1;
    const p = stage.place(s, side * (stage.w[s] / 2 + 4.85));
    box(p, 3.5, 0.14, 7.5, 0.14, steel);
    box(p, 7.1, 0.68, 0.52, 1.52, ink);
    box(p, 7.06, 0.72, 0.39, 1.36, white);
    lamps.push({ x: p.x, y: p.y + 7, z: p.z, yaw: p.yaw - side * Math.PI / 2, kind: 'flood' });
  }
  for (const [partsOf, material] of [[parts, paint], [prints, signs]] as const) {
    const batch = new Still(partsOf, material, LAYER_NEAR, 900, true);
    still.push(batch); group.add(batch.group);
  }
  return group;
}
