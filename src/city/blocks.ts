import type { Obstacle } from '../physics/sim.ts';
import { rng } from '../game/layout.ts';
import { CELL, type Land, M, N, X0, Z0 } from './land.ts';
import { along, type Net, type Road, wrap } from './net.ts';
import { GARAGES, type P2, type Quarter, quarterAt, relief, shore, spot, TOWER } from './plan.ts';

/** One block of a house: half sizes across and along its own axes. Its street side looks along `yaw`. `style` 0-7 chooses the facade, `shop`: with lit windows on the ground floor. */
export interface Block { x: number; y: number; z: number; yaw: number; hx: number; hz: number; h: number; style: number; seed: number; shop: boolean; q: Quarter; /** Stands at the street. */ front: boolean }
/** A lit sign: `pic` is its picture in the atlas, `tall` hangs upright at a corner. Faces along `yaw`. */
export interface Sign { x: number; y: number; z: number; yaw: number; w: number; h: number; pic: number; tall: boolean; power: number; /** Shows on both sides, hung out over the street. */ out: boolean }
export interface Post { x: number; y: number; z: number; yaw: number; /** Metres of mast and arm. */ h: number; arm: number; glow: [number, number, number]; deck: boolean }
export interface Rail { x: number; y: number; z: number; yaw: number; half: number; h: number; kind: 'wall' | 'hedge' | 'deck' | 'coast' }
export interface Thing { x: number; y: number; z: number; yaw: number; kind: 'tree' | 'vending' | 'signal' | 'pole' | 'cone' | 'pillar'; h: number; seed: number }
export interface Den { id: number; name: string; /** Where the door is, and where a car stops in front of it. */ x: number; y: number; z: number; yaw: number; road: number; s: number; side: 1 | -1 }
export interface Town { blocks: Block[]; signs: Sign[]; posts: Post[]; rails: Rail[]; things: Thing[]; dens: Den[]; obstacles: Obstacle[] }
/** Pictures in the atlas: upright, wide, and big screens. */
export const TALL = 24, BROAD = 24, SCREENS = 8;

/** The famous wheel on the island. */
export const WHEEL: P2 = [-185, -1440];
/** Places that stay free of houses, with their size: something else stands there. */
const KEPT: [number, number, number][] = [[...spot(TOWER), 62], [...spot(WHEEL), 46]];
/** How far before a junction a road stops being only itself. */
export function setback(net: Net, r: Road, end: 0 | 1): number {
  const q = net.nodes[end ? r.b : r.a], h = end ? r.hd[r.n - 1] + Math.PI : r.hd[0]; let m = 3;
  for (const e of q.ends) { if (e.road === r.id && e.end === end) continue; const o = net.roads[e.road]; if (o.up) continue; const g = e.end ? o.hd[o.n - 1] + Math.PI : o.hd[0], a = Math.abs(wrap(g - h)), s = Math.max(0.45, Math.abs(Math.sin(a))); if (a > 2.6) continue; m = Math.max(m, (o.half + r.half * Math.abs(Math.cos(a))) / s + 1.5); } return Math.min(m, 34, r.len * 0.45);
}
/** Place in the city that is nearest to a point on the plan, on a road for driving. */
export function nearestRoad(net: Net, x: number, z: number, ok: (r: Road) => boolean = r => !r.up): { road: Road; s: number; d: number } { let best = 1e9, R = net.roads[0], i = 0; for (const r of net.roads) if (ok(r)) for (let k = 0; k < r.n; k += 2) { const d = (r.x[k] - x) ** 2 + (r.z[k] - z) ** 2; if (d < best) { best = d; R = r; i = k; } } const dx = x - R.x[i], dz = z - R.z[i]; return { road: R, s: i * R.step, d: dx * Math.cos(R.hd[i]) - dz * Math.sin(R.hd[i]) }; }

/** Everything that stands in the city. The same every time. */
export function settle(land: Land): Town {
  const net = land.net, r0 = rng(20030), T: Town = { blocks: [], signs: [], posts: [], rails: [], things: [], dens: [], obstacles: [] }, taken = new Uint8Array(N * M), tower = spot(TOWER);
  const cell = (x: number, z: number): number => { const i = Math.round((x - X0) / CELL), j = Math.round((z - Z0) / CELL); return i < 0 || j < 0 || i >= N || j >= M ? -1 : j * N + i; };
  /** Is there room for a house, and then it is taken. */
  const claim = (x: number, z: number, yaw: number, hx: number, hz: number, gap: number, keep = true): boolean => {
    const c = Math.cos(yaw), s = Math.sin(yaw), list: number[] = []; for (let a = -hx; a <= hx + 0.01; a += Math.min(1.5, hx)) for (let b = -hz; b <= hz + 0.01; b += Math.min(1.5, hz)) { const px = x + a * c + b * s, pz = z - a * s + b * c, k = cell(px, pz); if (k < 0 || taken[k] || land.free(px, pz) < gap || land.look(land.deck, px, pz) < 2.6 || shore(px, pz) < 7 || KEPT.some(q => Math.hypot(px - q[0], pz - q[1]) < q[2])) return false; list.push(k); } if (keep) for (const k of list) taken[k] = 1; return true;
  };
  const wall = (x: number, y: number, z: number, yaw: number, half: number, h: number, kind: Rail['kind'], thick = 0.3): void => { T.rails.push({ x, y, z, yaw, half, h, kind }); T.obstacles.push({ x, y, z, r: Math.hypot(half, thick), h: Math.max(h, 1.2), kind: kind === 'deck' || kind === 'coast' ? 'rail' : 'wall', box: { hx: thick, hy: Math.max(h, 1.2) / 2, hz: half, yaw } }); };

  // Garages first: they need their place
  GARAGES.forEach((g, id) => { const [x, z] = spot(g.at), n = nearestRoad(net, x, z), r = n.road, R = rng(77 + id); for (let t = 0; t < 60; t++) { const s = Math.max(16, Math.min(r.len - 16, n.s + (t % 2 ? 1 : -1) * Math.floor(t / 4) * 6)), side = (t >> 1) % 2 ? 1 : -1, p = along(r, s, side * (r.half + r.walk + 8.4)), yaw = p.yaw - side * Math.PI / 2; if (!claim(p.x, p.z, yaw, 11, 8, -0.2)) continue; const f = along(r, s, side * (r.half + r.walk)), y = relief(f.x, f.z); T.blocks.push({ x: p.x, y: y - 1, z: p.z, yaw, hx: 11, hz: 8, h: 11, style: 7, seed: R(), shop: false, q: quarterAt(-p.x, p.z), front: true }); T.dens.push({ id, name: g.name, x: f.x, y, z: f.z, yaw, road: r.id, s, side }); return; } throw new Error(`no room for ${g.name}`); });

  // Houses in rows along the streets, big ones first so that they get the corners
  const streets = net.roads.filter(r => !r.up).sort((a, b) => b.half - a.half || a.id - b.id);
  for (const r of streets) for (const side of [1, -1]) {
    let s = 4; while (s < r.len - 4) {
      const m = along(r, s, side * (r.half + r.walk + 12)), q = quarterAt(-m.x, m.z), low = q.tall[0], top = q.tall[1], rich = r.kind === 'avenue'; if (q.id === 'hills' && r0() < 0.55) { s += 14 + r0() * 20; continue; }
      const w = (q.id === 'docks' ? 16 + r0() * 18 : q.id === 'hills' ? 7 + r0() * 5 : rich ? 11 + r0() * 14 : 6.5 + r0() * 9) / 2, dep = (q.id === 'docks' ? 14 + r0() * 10 : q.id === 'hills' ? 7 + r0() * 4 : rich ? 14 + r0() * 11 : 9 + r0() * 8) / 2, p = along(r, s + w, side * (r.half + r.walk + 0.45 + dep)), yaw = p.yaw - side * Math.PI / 2;
      if (s + w * 2 > r.len + 6 || !claim(p.x, p.z, yaw, w - 0.15, dep, 0.1)) { s += 2.5; continue; }
      const floors = Math.max(1, Math.round((low + (top - low) * r0() ** (rich ? 2.2 : 3.6)) * (rich ? 1 : 0.72))), h = 1.2 + floors * 3.4, y = relief(p.x, p.z), seed = r0(), shop = q.id !== 'docks' && q.id !== 'hills' && r0() < 0.45 + q.neon * 0.5, style = q.id === 'docks' ? 6 : q.id === 'hills' ? 5 : Math.floor(r0() * 5);
      T.blocks.push({ x: p.x, y: y - 1.5, z: p.z, yaw, hx: w - 0.08, hz: dep, h: h + 1.5, style, seed, shop, q, front: true });
      if (floors > 5 && r0() < 0.5) T.blocks.push({ x: p.x, y: y + h, z: p.z, yaw, hx: w * (0.3 + r0() * 0.3), hz: dep * 0.5, h: 2.4 + r0() * 3, style: 6, seed: r0(), shop: false, q, front: false });
      hang(r, s + w, side, w, h, floors, y, q, shop, rich); s += w * 2 + (r0() < 0.12 ? 2.5 : 0.1);
    }
  }
  /** Signs on a house: upright ones out over the pavement, wide ones above the shop, screens on the big houses. */
  function hang(r: Road, s: number, side: number, w: number, h: number, floors: number, y: number, q: Quarter, shop: boolean, rich: boolean): void {
    const f = (a: number, out: number): { x: number; z: number; yaw: number } => { const p = along(r, s + a, side * (r.half + r.walk + 0.45 - out)); return { x: p.x, z: p.z, yaw: p.yaw - side * Math.PI / 2 }; };
    if (shop && r0() < 0.85) { const ww = Math.min(w * 1.7, 9), p = f(0, 0.18); T.signs.push({ ...p, y: y + 3.9, w: ww, h: ww / 4, pic: TALL + Math.floor(r0() * BROAD), tall: false, power: 0.8 + q.neon * 0.5, out: false }); }
    if (r0() < q.neon * 0.95 && h > 9) { const n = r0() < q.neon * 0.45 ? 2 : 1; for (let k = 0; k < n; k++) { const hh = Math.min(h - 5.5, 5 + r0() * 8), ww = hh / 5, a = (n > 1 ? (k ? 1 : -1) : r0() < 0.5 ? 1 : -1) * (w - 0.3), p = f(a, 0.35 + ww / 2); T.signs.push({ x: p.x, z: p.z, yaw: p.yaw + Math.PI / 2, y: y + 5.2 + hh / 2 + r0() * Math.max(0, h - hh - 6), w: ww, h: hh, pic: Math.floor(r0() * TALL), tall: true, power: 1 + q.neon * 0.6, out: true }); } }
    if (floors >= 5 && rich && r0() < q.neon * 0.5) { const ww = Math.min(w * 1.75, 16), hh = ww * 0.5625; if (h > hh + 8) { const p = f(0, 0.25); T.signs.push({ ...p, y: y + 7 + hh / 2 + r0() * Math.max(0, Math.min(12, h - hh - 9)), w: ww, h: hh, pic: TALL + BROAD + Math.floor(r0() * SCREENS), tall: false, power: 1.25, out: false }); } }
    else if (floors >= 4 && r0() < q.neon * 0.35 + 0.05) { const ww = Math.min(w * 1.7, 14), p = f(0, -1.2); T.signs.push({ ...p, y: y + h + ww / 8 + 1, w: ww, h: ww / 4, pic: TALL + Math.floor(r0() * BROAD), tall: false, power: 1.1, out: false }); }
  }
  // What stands behind them, and makes the skyline
  for (let k = 0; k < 9000; k++) { const x = X0 + 60 + r0() * (N * CELL - 120), z = Z0 + 60 + r0() * (M * CELL - 120), q = quarterAt(-x, z), R = land.street(x, z); if (q.id === 'hills' || relief(x, z) > 2) continue; const far = !R; if (far && r0() < 0.35) continue; const big = r0() < 0.4, hx = big ? 9 + r0() * 8 : 6 + r0() * 5, hz = big ? 9 + r0() * 7 : 6 + r0() * 4, yaw = R ? R.hd[0] : 0; if (!claim(x, z, yaw, hx, hz, 4)) continue; const f = Math.round(q.tall[0] + (q.tall[1] * 1.25 - q.tall[0]) * r0() ** (big ? 1.5 : 3)), h = f * 3.4 + 1; T.blocks.push({ x, y: relief(x, z) - 1.5, z, yaw, hx, hz, h: h + 1.5, style: q.id === 'docks' ? 6 : Math.floor(r0() * 5), seed: r0(), shop: false, q, front: false }); }

  /** Under or on a ramp, where a wall would stand in the way of those above. */
  const low = (x: number, z: number): boolean => { const u = land.over(x, z, 40, 0.9); return !!u && u.y - relief(x, z) < 5.6; };
  const lower = (x: number, z: number, y: number): boolean => !!land.over(x, z, y - 1, 1.2);
  // The edge of every pavement is closed: by a house, a wall, a hedge or a railing at the water
  for (const r of net.roads) { if (r.up) continue; for (const side of [1, -1]) for (let s = 2; s <= r.len - 1; s += 4) {
    const p = along(r, s, side * (r.half + r.walk + 0.3)); if (land.free(p.x, p.z) < -1.6 || low(p.x, p.z) || T.dens.some(d => Math.hypot(d.x - p.x, d.z - p.z) < 1)) continue; const b = along(r, s, side * (r.half + r.walk + 2.2)), k = cell(b.x, b.z), y = relief(p.x, p.z), yaw = p.yaw, house = k >= 0 && !!taken[k];
    if (house) T.obstacles.push({ x: p.x, y: y - 1, z: p.z, r: 2.4, h: 6, kind: 'wall', box: { hx: 0.3, hy: 3, hz: 2.2, yaw } }); else { const q = quarterAt(-p.x, p.z); wall(p.x, y - 0.5, p.z, yaw, 2.2, shore(b.x, b.z) < 34 ? 1.6 : q.id === 'hills' || Math.hypot(p.x - tower[0], p.z - tower[1]) < 130 ? 1.7 : 2.4, shore(b.x, b.z) < 34 ? 'coast' : q.id === 'hills' || Math.hypot(p.x - tower[0], p.z - tower[1]) < 130 ? 'hedge' : 'wall'); }
  } }
  // The expressway: walls on both sides, open where another deck joins, pillars below
  for (const r of net.roads) { if (!r.up) continue; for (const side of [1, -1]) for (let s = 1.5; s <= r.len; s += 3) {
    const p = along(r, s, side * (r.half + 0.28)), y = p.y, f = relief(p.x, p.z); if (y - f < 0.35) continue; let open = false; for (const o of net.roads) { if (!o.up || o === r) continue; for (let i = 0; i < o.n; i += 2) if (Math.abs(o.y[i] - y) < 1.6 && (o.x[i] - p.x) ** 2 + (o.z[i] - p.z) ** 2 < (o.half + 0.2) ** 2) { open = true; break; } if (open) break; } if (open) continue;
    const low = y - f < 5; wall(p.x, low ? f - 0.2 : y - 0.7, p.z, p.yaw, 1.62, (low ? y - f + 0.2 : 0.7) + 0.95, 'deck', 0.25);
  } for (let s = 14; s < r.len - 6; s += 28) { const p = along(r, s), f = relief(p.x, p.z), t = land.tar(p.x, p.z), wet = shore(p.x, p.z) < 0; if (p.y - f < 5.4 || r.kind === 'ramp' && t < 1.2 || r.name === 'Rainbow Bridge' && wet) continue; if (r.kind !== 'ramp' && lower(p.x, p.z, p.y)) continue; if (t > 0.9) pillar(p.x, f, p.z, p.yaw, p.y - f); else for (const d of [-1, 1]) for (let e = r.half; e < r.half + 16; e += 1.5) { const u = along(r, s, d * e); if (lower(u.x, u.z, p.y)) continue; if (land.tar(u.x, u.z) > 0.9 && land.free(u.x, u.z) < -0.7) { pillar(u.x, relief(u.x, u.z), u.z, p.yaw, p.y - f); break; } if (land.tar(u.x, u.z) > 0.9) break; } } }
  function pillar(x: number, y: number, z: number, yaw: number, h: number): void { T.things.push({ x, y, z, yaw, kind: 'pillar', h, seed: r0() }); T.obstacles.push({ x, y: y - 0.5, z, r: 0.75, h: h, kind: 'wall' }); }

  // Lamps, trees, signals and what else stands on a pavement
  const post = (r: Road, s: number, side: number, deck: boolean): void => { const o = r.half + (deck ? 0.25 : 0.75), p = along(r, s, side * o), f = deck ? p.y : relief(p.x, p.z), q = quarterAt(-p.x, p.z); if (!deck && (low(p.x, p.z) || land.tar(p.x, p.z) < 0.35 || land.look(land.deck, p.x, p.z) < 1)) return; const lane = r.kind === 'lane'; T.posts.push({ x: p.x, y: f, z: p.z, yaw: p.yaw - side * Math.PI / 2, h: deck ? 8.5 : lane ? 5.2 : r.kind === 'avenue' ? 9.5 : 7.4, arm: lane ? 0.9 : 2.4, glow: deck ? [1.0, 0.60, 0.26] : q.glow, deck }); if (!deck) T.obstacles.push({ x: p.x, y: f - 0.2, z: p.z, r: 0.11, h: 6, kind: 'wall' }); };
  for (const r of net.roads) { const gap = r.up ? 36 : r.kind === 'avenue' ? 34 : r.kind === 'street' ? 30 : 24, n = Math.max(1, Math.round((r.len - 20) / gap)); if (r.kind === 'ramp') { post(r, r.len * 0.5, 1, true); continue; } for (let k = 0; k < n; k++) { const s = 10 + (k + 0.5) * (r.len - 20) / n; if (r.kind === 'avenue') { post(r, s, 1, false); post(r, s, -1, false); } else post(r, s, k % 2 ? 1 : -1, r.up); }
    if (r.up) continue; const a = setback(net, r, 0) + 4, b = r.len - setback(net, r, 1) - 4;
    for (let s = a; s < b; s += 7 + r0() * 9) { const side = r0() < 0.5 ? 1 : -1, d = side * (r.half + (r.kind === 'avenue' ? 1.5 : 1.0)), p = along(r, s, d), q = quarterAt(-p.x, p.z), y = relief(p.x, p.z), near = T.posts.length && T.posts.slice(-40).some(o => Math.hypot(o.x - p.x, o.z - p.z) < 3), v = r0(); if (near || land.look(land.deck, p.x, p.z) < 3 || T.dens.some(g => Math.hypot(g.x - p.x, g.z - p.z) < 13)) continue;
      if (r.kind === 'avenue' && v < (q.id === 'ginza' || q.id === 'tower' || q.id === 'daiba' ? 0.75 : 0.4)) { T.things.push({ x: p.x, y, z: p.z, yaw: r0() * 6, kind: 'tree', h: 5.5 + r0() * 3, seed: r0() }); T.obstacles.push({ x: p.x, y: y - 0.2, z: p.z, r: 0.14, h: 4, kind: 'tree' }); }
      else if (v > 0.86 && r.walk > 2 && q.id !== 'hills') { const w = along(r, s, side * (r.half + r.walk - 0.5)); if (land.free(w.x, w.z) > -0.9) T.things.push({ x: w.x, y: y, z: w.z, yaw: w.yaw - side * Math.PI / 2, kind: 'vending', h: 1.9, seed: r0() }); } }
    if (r.kind !== 'avenue') { const side = r.id % 2 ? 1 : -1; for (let s = a; s < b; s += 27) { const p = along(r, s, side * (r.half + 0.45)); if (land.tar(p.x, p.z) > 0.2 && land.look(land.deck, p.x, p.z) > 4) { const y = relief(p.x, p.z); T.things.push({ x: p.x, y, z: p.z, yaw: p.yaw, kind: 'pole', h: 9.5, seed: r.id + side * 0.25 }); T.obstacles.push({ x: p.x, y: y - 0.2, z: p.z, r: 0.15, h: 6, kind: 'wall' }); } } }
    if (r.kind !== 'lane') for (const end of [0, 1] as const) { const node = net.nodes[end ? r.b : r.a]; if (node.ends.filter(e => net.roads[e.road].kind !== 'lane').length < 3) continue; const k = setback(net, r, end) + 1.5, p = along(r, end ? r.len - k : k, (end ? 1 : -1) * (r.half + 0.6)); if (land.tar(p.x, p.z) < 0.2 || low(p.x, p.z) || land.look(land.deck, p.x, p.z) < 0.5) continue; const y = relief(p.x, p.z); T.things.push({ x: p.x, y, z: p.z, yaw: p.yaw + (end ? Math.PI : 0), kind: 'signal', h: 5.4, seed: ((node.id * 0.37) % 1) * 0.5 + (Math.abs(Math.sin(p.yaw)) > 0.7 ? 0.5 : 0) }); T.obstacles.push({ x: p.x, y: y - 0.2, z: p.z, r: 0.1, h: 6, kind: 'wall' }); } }
  // Woods on the hill and the park at the foot of the tower: behind walls, so nobody runs into them
  for (let k = 0; k < 9000 && T.things.length < 7000; k++) { const hill = k % 5 > 0, x = hill ? 1390 + (r0() - 0.5) * 1000 : tower[0] + (r0() - 0.5) * 240, z = hill ? 800 + (r0() - 0.5) * 1000 : tower[1] + (r0() - 0.5) * 240, i = cell(x, z); if (hill ? relief(x, z) < 1.2 : Math.hypot(x - tower[0], z - tower[1]) > 118 || Math.hypot(x - tower[0], z - tower[1]) < 34) continue; if (i < 0 || taken[i] || land.free(x, z) < 1.6) continue; T.things.push({ x, y: relief(x, z) - 0.2, z, yaw: r0() * 6, kind: 'tree', h: 6 + r0() * 6, seed: hill ? 0.999 : r0() * 0.9 }); }
  return T;
}
