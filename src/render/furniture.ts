import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../game/layout.ts';
import type { Stage, Way } from '../game/stage.ts';
import { glow, type Lamp } from './roadside.ts';
import { type N, skyAt, toView } from './shared.ts';
import { LAYER_NEAR } from './sky.ts';
import { normalWorld, positionWorld, texture, uv, vec3, vec4, vertexColor, float } from './tsl.ts';

/** Atlas of printed boards, 4 x 4 cells. */
function boards(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d')!, cell = (i: number, f: () => void) => { g.save(); g.translate((i % 4) * 512, Math.floor(i / 4) * 256); g.beginPath(); g.rect(0, 0, 512, 256); g.clip(); f(); g.restore(); };
  const fill = (s: string) => { g.fillStyle = s; g.fillRect(0, 0, 512, 256); }, word = (t: string, size: number, col: string, y = 132, st = 'italic 900') => { g.font = `${st} ${size}px "Arial Narrow", Arial, sans-serif`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, y, 490); };
  for (const [i, dir] of [[0, 1], [1, -1]]) cell(i, () => { fill('#16181a'); g.fillStyle = '#e8d21c'; for (let k = -1; k < 4; k++) { const x = 60 + k * 150; g.beginPath(); const p = dir > 0 ? [[x, 14], [x + 66, 14], [x + 140, 128], [x + 66, 242], [x, 242], [x + 74, 128]] : [[x + 140, 14], [x + 74, 14], [x, 128], [x + 74, 242], [x + 140, 242], [x + 66, 128]]; p.forEach(([a, b], n) => n ? g.lineTo(a, b) : g.moveTo(a, b)); g.fill(); } });
  cell(2, () => { fill('#f1f1ec'); word('START', 170, '#b81c1c'); }); cell(3, () => { fill('#f1f1ec'); word('MÅL', 190, '#111'); }); cell(4, () => { fill('#0b2f7a'); word('GRUS SERIEN', 104, '#fff'); }); cell(5, () => { fill('#e6d81e'); word('BOREAL OIL', 96, '#101f55'); }); cell(6, () => { fill('#f4f4f0'); word('KORPILA', 112, '#c21d1d', 132, '900'); }); cell(7, () => { fill('#c4231f'); word('GRUSKRAFT', 100, '#fff'); });
  cell(8, () => { fill('#c4231f'); word('FARLIGT', 84, '#fff', 86, '900'); word('OMRÅDE', 84, '#fff', 172, '900'); }); cell(9, () => { fill('#f4f4f0'); word('RALLY SKOGSLANDET', 66, '#101f55', 96); word('SS 7', 84, '#c21d1d', 180); }); cell(10, () => fill('#c4a13a'));
  // For the mountain: ice ahead, and start and finish in the language of the place
  cell(11, () => { fill('#f2f2ee'); g.strokeStyle = '#b81c1c'; g.lineWidth = 18; g.strokeRect(9, 9, 494, 238); g.save(); g.translate(104, 128); g.strokeStyle = '#14202b'; g.lineWidth = 11; g.lineCap = 'round'; for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -78); for (const y of [-34, -56]) { g.moveTo(0, y); g.lineTo(18, y - 17); g.moveTo(0, y); g.lineTo(-18, y - 17); } g.stroke(); } g.restore(); g.font = '800 92px "Arial Narrow", Arial, sans-serif'; g.fillStyle = '#14202b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VERGLAS', 336, 134, 290); });
  cell(12, () => { fill('#f1f1ec'); word('DÉPART', 150, '#b81c1c'); }); cell(13, () => { fill('#f1f1ec'); word('ARRIVÉE', 140, '#111'); }); cell(14, () => { fill('#f4f4f0'); word('COURSE DE CÔTE', 70, '#101f55', 96); word('GRUS SERIEN', 70, '#c21d1d', 180); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t;
}

const M4 = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

/** Marker boards, tape, banners, timber piles and spectators: what a forest stage has beside the road. */
/** Everything beside the road. Signs, start and finish follow the way it is driven, the rest stays where it is. */
export function furniture(stage: Stage, way: Way = stage): THREE.Group {
  const R = rng(77), solid: THREE.BufferGeometry[] = [], print: THREE.BufferGeometry[] = [], group = new THREE.Group();
  const paint = (g: THREE.BufferGeometry, col: number[], m: THREE.Matrix4) => { const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(m); const n = q.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(col, i * 3); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.deleteAttribute('uv'); solid.push(q); };
  const board = (i: number, w: number, h: number, m: THREE.Matrix4, both = false) => { for (const back of [false, true]) { const c = back && !both ? 10 : i, g = new THREE.PlaneGeometry(w, h).toNonIndexed(), t = g.attributes.uv; for (let k = 0; k < t.count; k++) t.setXY(k, (c % 4 + 0.01 + t.getX(k) * 0.98) / 4, (Math.floor(c / 4) + 0.01 + (1 - t.getY(k)) * 0.98) / 4); g.translate(0, 0, 0.012); if (back) g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)); g.applyMatrix4(m); print.push(g); } };
  const box = new THREE.BoxGeometry(1, 1, 1), pole = new THREE.CylinderGeometry(1, 1, 1, 7), wood = [0.23, 0.17, 0.105], white = [0.62, 0.62, 0.60], red = [0.52, 0.035, 0.03];
  const at = (s: number, d: number) => stage.place(s, d);
  const posts: { x: number; z: number }[] = group.userData.posts = [];
  const post = (x: number, y: number, z: number, h: number, col = wood, r = 0.03) => { posts.push({ x, z }); stake(x, y, z, h, col, r); };
  const stake = (x: number, y: number, z: number, h: number, col = wood, r = 0.03) => paint(pole, col, M4(x, y + h / 2 - 0.1, z, 0, r, h, r, (R() - 0.5) * 0.08, (R() - 0.5) * 0.08));
  // Arrow boards on the outside of tighter corners, facing the oncoming car
  for (const n of way.data.notes) if (n.dir && n.grade <= 4) {
    const w = way.at(way.w, n.s) / 2; for (let k = 0; k < (n.grade <= 2 ? 4 : 2); k++) { const s = n.s + 12 + k * (n.grade <= 2 ? 5 : 11), p = way.place(s, -n.dir * (w + 2.1)), y0 = p.y; board(n.dir > 0 ? 1 : 0, 1.15, 0.48, M4(p.x, y0 + 0.98, p.z, p.yaw + Math.PI - n.dir * 0.35)); const c = Math.cos(p.yaw), sn = Math.sin(p.yaw); for (const o of [-0.42, 0.42]) post(p.x + c * o + sn * 0.05, y0, p.z - sn * o + c * 0.05, 1.3); }
  }
  // Where the road is icy behind the corner sign: a warning, in time to brake
  if (stage.alps) for (const n of way.data.notes) if (n.dir && (n.ice ?? 0) > 0.25) { const s = Math.max(12, n.s - 38), w = way.at(way.w, s) / 2, p = way.place(s, -(w + 0.95)), c = Math.cos(p.yaw), sn = Math.sin(p.yaw); board(11, 1.0, 0.5, M4(p.x, p.y + 1.45, p.z, p.yaw + Math.PI - 0.12)); post(p.x + sn * 0.05, p.y, p.z + c * 0.05, 1.8, [0.30, 0.31, 0.32], 0.026); }
  // Snow poles
  for (let s = 70; s < stage.n - 90; s += 46) { const side = (s / 46 | 0) % 2 ? 1 : -1, w = stage.at(stage.w, s) / 2, p = at(s + R() * 8, side * (w + 0.75 + R() * 0.25)); post(p.x, p.y, p.z, 1.25, [0.60, 0.26, 0.045], 0.018); paint(pole, white, M4(p.x, p.y + 1.02, p.z, 0, 0.0195, 0.14, 0.0195)); }
  // And one more between every two, on the other side: near things rushing past are what speed looks like. Own random numbers, so everything else stays put
  { const Q = rng(78); for (let s = 93; s < stage.n - 90; s += 46) { const side = ((s - 23) / 46 | 0) % 2 ? -1 : 1, w = stage.at(stage.w, s) / 2, p = at(s + Q() * 8, side * (w + 0.75 + Q() * 0.25)); posts.push({ x: p.x, z: p.z }); paint(pole, [0.60, 0.26, 0.045], M4(p.x, p.y + 0.525, p.z, 0, 0.018, 1.25, 0.018, (Q() - 0.5) * 0.08, (Q() - 0.5) * 0.08)); paint(pole, white, M4(p.x, p.y + 1.02, p.z, 0, 0.0195, 0.14, 0.0195)); } }
  // Start and finish: posts with a banner across the road, boards beside it
  for (const [s, i] of [[way.data.startS + 7, stage.alps ? 12 : 2], [way.data.finishS, stage.alps ? 13 : 3]]) {
    const w = way.at(way.w, s) / 2 + 1.1, a = way.place(s, w), b = way.place(s, -w), y = Math.max(a.y, b.y) + 4.5, mid = way.place(s, 0); for (const p of [a, b]) paint(pole, [0.32, 0.33, 0.34], M4(p.x, (p.y + y) / 2 + 0.2, p.z, 0, 0.06, y - p.y + 0.9, 0.06)); board(i, w * 2 - 0.2, 1.05, M4(mid.x, y, mid.z, mid.yaw + Math.PI), true); for (const [d, q] of [[w + 0.4, stage.alps ? 14 : 9], [-w - 0.4, 4]]) { const p = way.place(s - 9, d); board(q, 2.2, 0.95, M4(p.x, p.y + 0.62, p.z, p.yaw + Math.PI + (d > 0 ? 0.45 : -0.45)), true); }
  }
  // In the forest too, floodlights show the start and the finish at night. The mountain has its own, see roadside.ts
  const lamps: Lamp[] = group.userData.lamps = [], glass: THREE.BufferGeometry[] = []; if (!stage.alps) for (const s of [way.data.startS + 16, way.data.finishS - 5, way.data.finishS + 17]) for (const side of [1, -1] as const) {
    const w = way.at(way.w, s) / 2, p = way.place(s, side * (w + 3.3)), yaw = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2), c = Math.cos(yaw), sn = Math.sin(yaw); paint(pole, [0.20, 0.21, 0.22], M4(p.x, p.y + 2.5, p.z, 0, 0.045, 5.2, 0.045)); for (const o of [-0.34, 0.34]) { paint(box, [0.05, 0.05, 0.055], M4(p.x + c * o, p.y + 5.02, p.z - sn * o, yaw, 0.52, 0.34, 0.20)); const g = new THREE.PlaneGeometry(0.46, 0.28); g.applyMatrix4(M4(p.x + c * o + sn * 0.107, p.y + 5.02, p.z - sn * o + c * 0.107, yaw)); glass.push(g); }
    lamps.push({ x: p.x + sn * 0.2, y: p.y + 5.0, z: p.z + c * 0.2, kind: 'flood', yaw });
  }
  if (glass.length) { lampGlass ??= (() => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = vec4(vec3(0.92, 0.96, 1).mul(glow.mul(11).add(0.35)), 1); return m; })(); const m = new THREE.Mesh(mergeGeometries(glass, false)!, lampGlass); group.add(m); }
  // Timber piles at clearings, cut ends facing the road. None on the mountain
  const cut = [0.50, 0.36, 0.20], bark = [0.15, 0.115, 0.085], logG = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), endG = new THREE.CircleGeometry(1, 10);
  for (let k = 0; k < (stage.alps ? 0 : 9); k++) { const s = 330 + k * 520 + R() * 120, side = R() < 0.5 ? 1 : -1, w = stage.at(stage.w, s) / 2, p = at(s, side * (w + 5.2)), n = 6 + Math.floor(R() * 3); for (let row = 0; row < 5; row++) for (let i = 0; i < n - row; i++) { const r = 0.13 + R() * 0.07, o = (i - (n - row) / 2) * 0.37 + row * 0.0, y = p.y + 0.14 + row * 0.30, c = Math.cos(p.yaw), sn = Math.sin(p.yaw), x = p.x + sn * o, z = p.z + c * o, j = (R() - 0.5) * 0.35; paint(logG, bark, M4(x + c * j, y, z - sn * j, p.yaw, 4.2, r, r).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2))); for (const e of [-1, 1]) paint(endG, cut.map(v => v * (0.8 + R() * 0.4)), M4(x + c * (j + e * 2.1), y, z - sn * (j + e * 2.1), p.yaw + e * Math.PI / 2, r, r, 1)); } }
  // Spectators behind tape, on the outside or on banks, never close to the road
  const cap = new THREE.CapsuleGeometry(1, 1, 3, 8), ball = new THREE.SphereGeometry(1, 10, 8), jackets = [[0.42, 0.04, 0.03], [0.03, 0.09, 0.28], [0.52, 0.40, 0.04], [0.05, 0.05, 0.055], [0.07, 0.19, 0.08], [0.55, 0.20, 0.03], [0.20, 0.22, 0.24], [0.04, 0.24, 0.30], [0.45, 0.46, 0.46]], trousers = [[0.035, 0.045, 0.08], [0.05, 0.05, 0.05], [0.11, 0.09, 0.06], [0.07, 0.08, 0.05]], skin = [0.46, 0.30, 0.22];
  const person = (x: number, y: number, z: number, yaw: number) => {
    const h = 1.62 + R() * 0.24, k = h / 1.75, J = jackets[Math.floor(R() * jackets.length)], T = trousers[Math.floor(R() * trousers.length)], base = M4(x, y, z, yaw + (R() - 0.5) * 0.5, k, k, k), put = (g: THREE.BufferGeometry, c: number[], m: THREE.Matrix4) => paint(g, c, base.clone().multiply(m)), pose = R();
    for (const q of [-1, 1]) { put(cap, T, M4(q * 0.10, 0.44, (R() - 0.5) * 0.08, 0, 0.085, 0.40, 0.095)); put(box, [0.03, 0.028, 0.025], M4(q * 0.10, 0.045, 0.045, 0, 0.10, 0.09, 0.27)); }
    put(cap, J, M4(0, 1.13, 0, 0, 0.195, 0.29, 0.135)); put(ball, skin, M4(0, 1.615, 0.01, 0, 0.088, 0.115, 0.10)); put(ball, R() < 0.6 ? J.map(v => v * 0.7) : [0.05, 0.035, 0.025], M4(0, 1.665, -0.008, 0, 0.10, 0.088, 0.112));
    for (const q of [-1, 1]) { const up = pose < 0.28 || (pose < 0.42 && q > 0); if (up) { put(cap, J, M4(q * 0.23, 1.29, 0.12, 0, 0.05, 0.145, 0.05, -1.15, q * -0.25)); put(cap, J, M4(q * 0.15, 1.42, 0.27, 0, 0.043, 0.12, 0.043, -0.35, q * 0.5)); } else { put(cap, J, M4(q * 0.235, 1.15, 0, 0, 0.055, 0.15, 0.058, 0, q * 0.12)); put(cap, J, M4(q * 0.255, 0.90, 0.05, 0, 0.045, 0.14, 0.047, -0.35)); } }
  };
  const spots = [stage.data.startS + 2, stage.data.finishS - 12, ...stage.data.notes.filter(n => (n.dir && n.grade <= 2) || n.extra === 'jump' || n.extra === 'big').map(n => n.s + (n.extra ? 22 : 16)), 1510, 3340];
  spots.forEach((s, i) => {
    const kv = stage.at(stage.kv, s), side = Math.abs(kv) > 0.004 ? (i % 2 ? -Math.sign(kv) : Math.sign(kv)) : i % 2 ? 1 : -1, w = stage.at(stage.w, s) / 2, n = i < 2 ? 14 : 6 + Math.floor(R() * 7), d0 = w + 5.4, len = 7 + n * 0.55; let prev: { x: number; y: number; z: number } | null = null;
    for (let q = 0; q <= 5; q++) { const p = at(s - len / 2 + len * q / 5, side * (d0 - 0.9)); post(p.x, p.y, p.z, 1.15); if (prev) { const L = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z), dir = Math.atan2(p.x - prev.x, p.z - prev.z), pit = -Math.asin((p.y - prev.y) / L); for (let z = 0; z < 8; z++) paint(box, z % 2 ? white : red, M4(prev.x + (p.x - prev.x) * (z + 0.5) / 8, prev.y + 0.92 + (p.y - prev.y) * (z + 0.5) / 8 - 0.05 * Math.sin(Math.PI * (z + 0.5) / 8), prev.z + (p.z - prev.z) * (z + 0.5) / 8, dir, 0.004, 0.065, L / 8, pit)); } prev = p; }
    for (let q = 0; q < n; q++) { const p = at(s + (R() - 0.5) * len, side * (d0 + R() * 2.6)); person(p.x, p.y - 0.02, p.z, p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2)); } const b = at(s - len / 2 - 1.5, side * (d0 - 0.8)); board(8, 0.75, 0.5, M4(b.x, b.y + 1.0, b.z, b.yaw + Math.PI), true); post(b.x, b.y, b.z, 1.1);
    if (i > 1) { const v = at(s + len / 2 + 2.2, side * (d0 - 1.6)); board(4 + i % 4, 2.6, 0.9, M4(v.x, v.y + 0.6, v.z, v.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (side > 0 ? -0.5 : 0.5)), true); }
  });
  const mk = (list: THREE.BufferGeometry[], m: THREE.MeshStandardNodeMaterial) => {
    // Split by position so that only nearby groups are drawn
    const by = new Map<string, THREE.BufferGeometry[]>(); for (const g of list) { g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new THREE.Vector3()), k = `${Math.round(c.x / 160)},${Math.round(c.z / 160)}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push(g); }
    for (const l of by.values()) { const mesh = new THREE.Mesh(mergeGeometries(l, false)!, m); mesh.receiveShadow = true; mesh.castShadow = true; mesh.layers.enable(LAYER_NEAR); group.add(mesh); }
  };
  const [sm, pm] = looks ??= materials(); mk(solid, sm); mk(print, pm); return group;
}
let looks: THREE.MeshStandardNodeMaterial[] | undefined, lampGlass: THREE.Material | undefined;
/** Painted things and printed boards. Made once, every stage uses them. */
function materials(): THREE.MeshStandardNodeMaterial[] {
  const sm = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), sky = (): N => skyAt(positionWorld.xz); sm.colorNode = vec4(vertexColor().xyz, 1); sm.roughnessNode = float(0.85); sm.aoNode = normalWorld.y.mul(0.25).add(0.75).mul(sky());
  const pm = new THREE.MeshStandardNodeMaterial(); pm.colorNode = vec4(texture(boards(), uv()).xyz.mul(0.82), 1); pm.roughnessNode = float(0.6); pm.aoNode = sky(); void toView; return [sm, pm];
}
