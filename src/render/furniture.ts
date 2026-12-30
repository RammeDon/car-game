import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Gathering, piles } from '../game/crowdspots.ts';
import { rng } from '../game/layout.ts';
import type { Stage, Way } from '../game/stage.ts';
import { Still } from './herd.ts';
import { glow, type Lamp } from './roadside.ts';
import { type N, RoughMaterial, skyAt, toView } from './shared.ts';
import { LAYER_NEAR } from './sky.ts';
import { normalWorld, positionWorld, texture, uv, vec3, vec4, vertexColor, float } from './tsl.ts';

/** Atlas of printed boards, 4 x 4 cells. */
function boards(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d')!, cell = (i: number, f: () => void) => { g.save(); g.translate((i % 4) * 512, Math.floor(i / 4) * 256); g.beginPath(); g.rect(0, 0, 512, 256); g.clip(); f(); g.restore(); };
  const fill = (s: string) => { g.fillStyle = s; g.fillRect(0, 0, 512, 256); }, word = (t: string, size: number, col: string, y = 132, st = 'italic 900') => { g.font = `${st} ${size}px "Arial Narrow", Arial, sans-serif`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, y, 490); };
  for (const [i, dir] of [[0, 1], [1, -1]]) cell(i, () => { fill('#16181a'); g.fillStyle = '#e8d21c'; for (let k = -1; k < 4; k++) { const x = 60 + k * 150; g.beginPath(); const p = dir > 0 ? [[x, 14], [x + 66, 14], [x + 140, 128], [x + 66, 242], [x, 242], [x + 74, 128]] : [[x + 140, 14], [x + 74, 14], [x, 128], [x + 74, 242], [x + 140, 242], [x + 66, 128]]; p.forEach(([a, b], n) => n ? g.lineTo(a, b) : g.moveTo(a, b)); g.fill(); } });
  cell(4, () => { fill('#0b2f7a'); word('GRUS SERIEN', 104, '#fff'); }); cell(5, () => { fill('#e6d81e'); word('BOREAL OIL', 96, '#101f55'); }); cell(6, () => { fill('#f4f4f0'); word('KORPILA', 112, '#c21d1d', 132, '900'); }); cell(7, () => { fill('#c4231f'); word('GRUSKRAFT', 100, '#fff'); });
  cell(8, () => { fill('#c4231f'); word('FARLIGT', 84, '#fff', 86, '900'); word('OMRÅDE', 84, '#fff', 172, '900'); }); cell(9, () => { fill('#f4f4f0'); word('RALLY SKOGSLANDET', 66, '#101f55', 96); word('SS 7', 84, '#c21d1d', 180); }); cell(10, () => fill('#c4a13a'));
  // For the mountain: ice ahead, and the name of the event
  cell(11, () => { fill('#f2f2ee'); g.strokeStyle = '#b81c1c'; g.lineWidth = 18; g.strokeRect(9, 9, 494, 238); g.save(); g.translate(104, 128); g.strokeStyle = '#14202b'; g.lineWidth = 11; g.lineCap = 'round'; for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -78); for (const y of [-34, -56]) { g.moveTo(0, y); g.lineTo(18, y - 17); g.moveTo(0, y); g.lineTo(-18, y - 17); } g.stroke(); } g.restore(); g.font = '800 92px "Arial Narrow", Arial, sans-serif'; g.fillStyle = '#14202b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VERGLAS', 336, 134, 290); });
  cell(14, () => { fill('#f4f4f0'); word('COURSE DE CÔTE', 70, '#101f55', 96); word('GRUS SERIEN', 70, '#c21d1d', 180); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; t.onUpdate = () => { t.image = { width: 2048, height: 1024 } as never; c.width = c.height = 1; }; return t;
}

const M4 = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

/** Everything beside the road: marker boards, banners, timber piles, and the tape in front of the spectators. Signs, start and finish follow the way it is driven, the rest stays where it is. */
export function furniture(stage: Stage, way: Way = stage, crowd: Gathering[] = []): THREE.Group {
  const R = rng(77), solid: THREE.BufferGeometry[] = [], print: THREE.BufferGeometry[] = [], group = new THREE.Group();
  const paint = (g: THREE.BufferGeometry, col: number[], m: THREE.Matrix4) => { const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(m); const n = q.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(col, i * 3); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.deleteAttribute('uv'); solid.push(q); };
  const board = (i: number, w: number, h: number, m: THREE.Matrix4, both = false) => { for (const back of [false, true]) { const c = back && !both ? 10 : i, g = new THREE.PlaneGeometry(w, h).toNonIndexed(), t = g.attributes.uv; for (let k = 0; k < t.count; k++) t.setXY(k, (c % 4 + 0.01 + t.getX(k) * 0.98) / 4, (Math.floor(c / 4) + 0.01 + (1 - t.getY(k)) * 0.98) / 4); g.translate(0, 0, 0.012); if (back) g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)); g.applyMatrix4(m); print.push(g); } };
  const box = new THREE.BoxGeometry(1, 1, 1), pole = new THREE.CylinderGeometry(1, 1, 1, 7), wood = [0.23, 0.17, 0.105], white = [0.62, 0.62, 0.60], red = [0.52, 0.035, 0.03];
  const at = (s: number, d: number) => stage.place(s, d);
  const posts: { x: number; z: number }[] = group.userData.posts = [];
  const post = (x: number, y: number, z: number, h: number, col = wood, r = 0.03) => { posts.push({ x, z }); stake(x, y, z, h, col, r); };
  const stake = (x: number, y: number, z: number, h: number, col = wood, r = 0.03) => paint(pole, col, M4(x, y + h / 2 - 0.1, z, 0, r, h, r, (R() - 0.5) * 0.08, (R() - 0.5) * 0.08));
  /** Does a wall or rail of the pass or the Greek road stand on this side? Boards there have to look over it. */
  const barred = (s: number, side: number): boolean => { if (stage.land !== 'touge' && stage.land !== 'hellas') return false; const back = way.data !== stage.data, q = back ? stage.n - 1 - s : s, sd = back ? -side : side; return stage.alps!.edges.some(e => e.kind !== 'rock' && e.side === sd && q > e.from - 2 && q < e.to + 2); };
  // Arrow boards on the outside of tighter corners, facing the oncoming car
  for (const n of way.data.notes) if (n.dir && n.grade <= 4) {
    const w = way.at(way.w, n.s) / 2; for (let k = 0; k < (n.grade <= 2 ? 4 : 2); k++) { const s = n.s + 12 + k * (n.grade <= 2 ? 5 : 11), p = way.place(s, -n.dir * (w + 2.1)), y0 = p.y + (barred(s, -n.dir) ? 0.55 : 0) /* over the wall or the rail in front of it */; board(n.dir > 0 ? 1 : 0, 1.15, 0.48, M4(p.x, y0 + 0.98, p.z, p.yaw + Math.PI - n.dir * 0.35)); const c = Math.cos(p.yaw), sn = Math.sin(p.yaw); for (const o of [-0.42, 0.42]) post(p.x + c * o + sn * 0.05, y0, p.z - sn * o + c * 0.05, 1.3); }
  }
  // Before straights with ice on them, but not at every one: a warning in good time
  let warned = -999; if (stage.alps) for (const n of way.data.notes) if (n.extra === 'ice' && n.s - warned > 260) { warned = n.s; const s = Math.max(12, n.s - 38), w = way.at(way.w, s) / 2, p = way.place(s, -(w + 0.95)), c = Math.cos(p.yaw), sn = Math.sin(p.yaw); board(11, 1.0, 0.5, M4(p.x, p.y + 1.45, p.z, p.yaw + Math.PI - 0.12)); post(p.x + sn * 0.05, p.y, p.z + c * 0.05, 1.8, [0.30, 0.31, 0.32], 0.026); }
  // Snow poles where there is snow, white posts with a reflector on the pass, nothing in Greece
  const rod = stage.land === 'touge' ? white : [0.60, 0.26, 0.045], mark = stage.land === 'touge' ? [0.62, 0.20, 0.02] : white, off = stage.land === 'touge' ? 1.62 : stage.land === 'midvinter' ? 1.30 : 0.75; if (stage.land !== 'hellas') for (let s = 70; s < stage.n - 90; s += 46) { const side = (s / 46 | 0) % 2 ? 1 : -1, w = stage.at(stage.w, s) / 2, p = at(s + R() * 8, side * (w + off + R() * (off > 1 ? 0.05 : 0.25))); post(p.x, p.y, p.z, off === 1.30 ? 1.75 : 1.25, rod, 0.018); paint(pole, mark, M4(p.x, p.y + (off === 1.30 ? 1.5 : 1.02), p.z, 0, 0.0195, 0.14, 0.0195)); }
  // And one more between every two, on the other side: near things rushing past are what speed looks like. Own random numbers, so everything else stays put
  if (stage.land !== 'hellas') { const Q = rng(78); for (let s = 93; s < stage.n - 90; s += 46) { const side = ((s - 23) / 46 | 0) % 2 ? -1 : 1, w = stage.at(stage.w, s) / 2, p = at(s + Q() * 8, side * (w + off + Q() * (off > 1 ? 0.05 : 0.25))); posts.push({ x: p.x, z: p.z }); paint(pole, rod, M4(p.x, p.y + 0.525, p.z, 0, 0.018, off === 1.30 ? 1.75 : 1.25, 0.018, (Q() - 0.5) * 0.08, (Q() - 0.5) * 0.08)); paint(pole, mark, M4(p.x, p.y + 1.02, p.z, 0, 0.0195, 0.14, 0.0195)); } }
  // Round mirrors on orange poles, outside of every bend one cannot see through. They stand where both ways can look into them
  const domes: THREE.BufferGeometry[] = []; if (stage.land === 'touge') { const cap = new THREE.SphereGeometry(0.62, 18, 8, 0, Math.PI * 2, 0, 0.70), rim = new THREE.CylinderGeometry(0.43, 0.43, 0.09, 20, 1, true), orange = [0.60, 0.17, 0.012]; for (const n of stage.data.notes) if (n.dir && n.grade <= 4) { const s = n.s + n.radius * n.angle / 57.3 * 0.5 + 6, side = -n.dir, p = at(s, side * (stage.at(stage.w, s) / 2 + 1.85)), inward = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2); post(p.x, p.y, p.z, 2.9, orange, 0.042); for (const turn of [-0.62, 0.62]) { const a = inward + turn, fx = Math.sin(a), fz = Math.cos(a), x = p.x + Math.cos(inward) * turn * 0.72 + fx * 0.06, z = p.z - Math.sin(inward) * turn * 0.72 + fz * 0.06, y = p.y + 2.45, m = M4(x, y, z, a, 1, 1, 1, Math.PI / 2 + 0.10); paint(rim, orange, m); const g = cap.clone().toNonIndexed(); g.translate(0, -0.47, 0); g.applyMatrix4(m); domes.push(g); } } }
  // The arches at start and finish: roadworld.ts
  // In the forest too, floodlights show the start and the finish at night. The mountain has its own, see roadside.ts
  const lamps: Lamp[] = group.userData.lamps = [], glass: THREE.BufferGeometry[] = []; if (!stage.alps) for (const s of [way.data.startS - 3, way.data.startS + 16, way.data.finishS - 5, way.data.finishS + 17]) for (const side of [1, -1] as const) {
    const w = way.at(way.w, s) / 2, p = way.place(s, side * (w + 3.3)), yaw = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2), c = Math.cos(yaw), sn = Math.sin(yaw); paint(pole, [0.20, 0.21, 0.22], M4(p.x, p.y + 2.5, p.z, 0, 0.045, 5.2, 0.045)); for (const o of [-0.34, 0.34]) { paint(box, [0.05, 0.05, 0.055], M4(p.x + c * o, p.y + 5.02, p.z - sn * o, yaw, 0.52, 0.34, 0.20)); const g = new THREE.PlaneGeometry(0.46, 0.28); g.applyMatrix4(M4(p.x + c * o + sn * 0.107, p.y + 5.02, p.z - sn * o + c * 0.107, yaw)); glass.push(g); }
    lamps.push({ x: p.x + sn * 0.2, y: p.y + 5.0, z: p.z + c * 0.2, kind: 'flood', yaw });
  }
  if (glass.length) { lampGlass ??= (() => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = vec4(vec3(0.92, 0.96, 1).mul(glow.mul(11).add(0.35)), 1); return m; })(); const m = new THREE.Mesh(mergeGeometries(glass, false)!, lampGlass); group.add(m); }
  // Timber piles at clearings, cut ends facing the road. None on the mountain
  const cut = [0.50, 0.36, 0.20], bark = [0.15, 0.115, 0.085], logG = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), endG = new THREE.CircleGeometry(1, 10);
  for (const p of piles(stage)) { const n = p.n; for (let row = 0; row < 5; row++) for (let i = 0; i < n - row; i++) { const r = 0.13 + R() * 0.07, o = (i - (n - row) / 2) * 0.37 + row * 0.0, y = p.y + 0.14 + row * 0.30, c = Math.cos(p.yaw), sn = Math.sin(p.yaw), x = p.x + sn * o, z = p.z + c * o, j = (R() - 0.5) * 0.35; paint(logG, bark, M4(x + c * j, y, z - sn * j, p.yaw, 4.2, r, r).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2))); for (const e of [-1, 1]) paint(endG, cut.map(v => v * (0.8 + R() * 0.4)), M4(x + c * (j + e * 2.1), y, z - sn * (j + e * 2.1), p.yaw + e * Math.PI / 2, r, r, 1)); } }
  // Red and white tape in front of the spectators, yellow in Greece, a board with a warning at its end, now and then a banner on it. Who stands behind it: crowd.ts
  const strip = stage.land === 'hellas' ? [[0.66, 0.43, 0.012], [0.60, 0.385, 0.012]] : [red, white], W = rng(79), flags = [[[0.012, 0.085, 0.29], [0.72, 0.47, 0.012], null], [[0.68, 0.68, 0.66], [0.016, 0.075, 0.33], null], [[0.50, 0.018, 0.026], [0.68, 0.68, 0.66], [0.010, 0.035, 0.19]]] as const;
  crowd.forEach((g, i) => {
    let prev: { x: number; y: number; z: number } | null = null; for (const p of g.tape) { post(p.x, p.y, p.z, 1.15); if (prev && Math.hypot(p.x - prev.x, p.z - prev.z) < 6.5) { const L = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z), dir = Math.atan2(p.x - prev.x, p.z - prev.z), pit = -Math.asin((p.y - prev.y) / L); for (let z = 0; z < 8; z++) paint(box, strip[z % 2], M4(prev.x + (p.x - prev.x) * (z + 0.5) / 8, prev.y + 0.92 + (p.y - prev.y) * (z + 0.5) / 8 - 0.05 * Math.sin(Math.PI * (z + 0.5) / 8), prev.z + (p.z - prev.z) * (z + 0.5) / 8, dir, 0.004, 0.065, L / 8, pit)); } prev = p; }
    // Those who came by car have stuck flags into the bank: Swedes most of them, some Finns and Norwegians
    if (stage.land === 'midvinter') g.tape.forEach((p, k) => { if (k % 3 !== 1) return; const [cloth, bar, core] = flags[W() < 0.6 ? 0 : W() < 0.5 ? 1 : 2], x = p.x + (W() - 0.5) * 0.3, z = p.z + (W() - 0.5) * 0.3, h = 1.75 + W() * 0.5, a = 0.9 + (W() - 0.5) * 0.7, dip = -0.16 - W() * 0.2, part = (col: readonly number[], u: number, v: number, w: number, t: number, d: number) => paint(box, [...col], M4(x, p.y + h, z, a).multiply(new THREE.Matrix4().makeRotationZ(dip)).multiply(M4(u, v, 0, 0, w, t, d))); paint(pole, wood, M4(x, p.y + h / 2, z, 0, 0.011, h + 0.4, 0.011)); part(cloth, 0.28, 0, 0.54, 0.34, 0.004); part(bar, 0.21, 0, 0.085, 0.34, 0.008); part(bar, 0.28, 0, 0.54, 0.075, 0.008); if (core) { part(core, 0.21, 0, 0.042, 0.34, 0.012); part(core, 0.28, 0, 0.54, 0.037, 0.012); } });
    const T = g.tape; if (T.length < 3) return; const b = T[0], face = Math.atan2(T[1].x - b.x, T[1].z - b.z), yaw = at(g.s, 0).yaw, along = Math.cos(face - yaw) > 0 ? 1 : -1; if (!stage.alps) { board(8, 0.75, 0.5, M4(b.x, b.y + 1.32, b.z, yaw + (along > 0 ? Math.PI : 0)), true); post(b.x, b.y, b.z, 1.6); }
    if (T.length > 4 && g.kind !== 'start') { const k = Math.floor(T.length / 2), p = T[k - 1], q = T[k], L = Math.hypot(q.x - p.x, q.z - p.z); if (L < 4 && L > 2) board(4 + (i * 3 + 1) % 4, Math.min(2.6, L - 0.15), 0.72, M4((p.x + q.x) / 2, (p.y + q.y) / 2 + 0.46, (p.z + q.z) / 2, yaw + (g.side > 0 ? -Math.PI / 2 : Math.PI / 2)), true); }
  });
  // Cut into stretches, so that only what is in view is drawn
  const mk = (list: THREE.BufferGeometry[], m: THREE.Material): void => { if (!list.length) return; const c = new THREE.Vector3(), q = new Still(list.map(g => { g.computeBoundingBox(); g.boundingBox!.getCenter(c); return { geometry: g, group: `${Math.round(c.x / 110)},${Math.round(c.z / 110)}` }; }), m, LAYER_NEAR); still.push(q); group.add(q.group); };
  const still: Still[] = group.userData.still = [];
  const [sm, pm] = looks ??= materials(); mk(solid, sm); mk(print, pm); if (domes.length) { mirrorLook ??= Object.assign(new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), { colorNode: vec4(0.80, 0.82, 0.83, 1), roughnessNode: float(0.06), metalnessNode: float(1) }); mk(domes, mirrorLook); } return group;
}
let mirrorLook: THREE.MeshStandardNodeMaterial | undefined, looks: THREE.MeshStandardNodeMaterial[] | undefined, lampGlass: THREE.Material | undefined;
/** Painted things and printed boards. Made once, every stage uses them. */
function materials(): THREE.MeshStandardNodeMaterial[] {
  const sm = new RoughMaterial({ side: THREE.DoubleSide }), sky = (): N => skyAt(positionWorld.xz); sm.colorNode = vec4(vertexColor().xyz, 1); sm.roughnessNode = float(0.85); sm.aoNode = normalWorld.y.mul(0.25).add(0.75).mul(sky());
  const pm = new RoughMaterial(); sm.shine = pm.shine = 1; pm.colorNode = vec4(texture(boards(), uv()).xyz.mul(0.82), 1); pm.roughnessNode = float(0.6); pm.aoNode = sky(); void toView; return [sm, pm];
}
