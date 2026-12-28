import type { Vehicle } from '../physics/vehicle.ts';

/** Half a car: across, along, and how far its middle lies ahead of the centre of gravity. */
export interface Hull { x: number; z: number; at: number }
export const hullOf = (c: Vehicle): Hull => { let x = 0.8, a = -2, b = 2; for (const [px, , pz] of [...c.spec.body.lower]) { x = Math.max(x, Math.abs(px)); a = Math.min(a, pz); b = Math.max(b, pz); } const off = c.p.wheelbase * (1 - c.p.frontWeight) - c.p.wheelbase / 2; return { x, z: (b - a) / 2, at: (a + b) / 2 + off }; };
/** Something heavy with a shape: a car, or a van in the traffic. */
export interface Body { px: number; py: number; pz: number; vx: number; vz: number; wy: number; yaw: number; mass: number; turn: number; hull: Hull }
export interface Clash { speed: number; x: number; y: number; z: number; nx: number; nz: number; /** Which side of the first it came from: -1 left to 1 right. */ side: number }

/** Two boxes seen from above. Gives the way out of `a`, how deep, and where they touch, or null. */
export function overlap(a: Body, b: Body): { nx: number; nz: number; deep: number; x: number; z: number } | null {
  const A = frame(a), B = frame(b), dx = B.x - A.x, dz = B.z - A.z; if (dx * dx + dz * dz > (A.r + B.r) ** 2 || Math.abs(a.py - b.py) > 1.7) return null; let deep = 1e9, nx = 0, nz = 0;
  for (const [ux, uz] of [[A.sx, A.sz], [A.fx, A.fz], [B.sx, B.sz], [B.fx, B.fz]]) { const d = dx * ux + dz * uz, ra = a.hull.x * Math.abs(A.sx * ux + A.sz * uz) + a.hull.z * Math.abs(A.fx * ux + A.fz * uz), rb = b.hull.x * Math.abs(B.sx * ux + B.sz * uz) + b.hull.z * Math.abs(B.fx * ux + B.fz * uz), o = ra + rb - Math.abs(d); if (o <= 0) return null; if (o < deep) { deep = o; const s = d >= 0 ? 1 : -1; nx = ux * s; nz = uz * s; } }
  // Where: the middle of all corners that lie inside the other
  let x = 0, z = 0, n = 0; for (const [P, p, Q, q] of [[A, a, B, b], [B, b, A, a]] as const) for (const i of [-1, 1]) for (const k of [-1, 0, 1]) { const cx = P.x + P.sx * p.hull.x * i + P.fx * p.hull.z * k, cz = P.z + P.sz * p.hull.x * i + P.fz * p.hull.z * k, u = (cx - Q.x) * Q.sx + (cz - Q.z) * Q.sz, v = (cx - Q.x) * Q.fx + (cz - Q.z) * Q.fz; if (Math.abs(u) <= q.hull.x + 0.02 && Math.abs(v) <= q.hull.z + 0.02) { x += cx; z += cz; n++; } }
  return n ? { nx, nz, deep, x: x / n, z: z / n } : { nx, nz, deep, x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
}
const frame = (b: Body): { x: number; z: number; fx: number; fz: number; sx: number; sz: number; r: number } => { const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw); return { x: b.px + fx * b.hull.at, z: b.pz + fz * b.hull.at, fx, fz, sx: fz, sz: -fx, r: Math.hypot(b.hull.x, b.hull.z) }; };
/** Pushes two bodies apart and exchanges their speed, as sheet metal does: little bounce, some friction. `hold` 1: the second does not give way. */
export function clash(a: Body, b: Body): Clash | null {
  const o = overlap(a, b); if (!o) return null; const { nx, nz } = o, ia = 1 / a.mass, ib = 1 / b.mass, sum = ia + ib, out = Math.max(0, o.deep - 0.01) * 0.6; a.px -= nx * out * ia / sum; a.pz -= nz * out * ia / sum; b.px += nx * out * ib / sum; b.pz += nz * out * ib / sum;
  const ax = o.x - a.px, az = o.z - a.pz, bx = o.x - b.px, bz = o.z - b.pz, rvx = (b.vx + b.wy * bz) - (a.vx + a.wy * az), rvz = (b.vz - b.wy * bx) - (a.vz - a.wy * ax), vn = rvx * nx + rvz * nz, side = Math.max(-1, Math.min(1, -(ax * Math.cos(a.yaw) - az * Math.sin(a.yaw)) / 0.9)), told = { x: o.x, y: a.py, z: o.z, nx, nz, side }; if (vn >= 0) return { speed: 0, ...told };
  const arm = (rx: number, rz: number, ux: number, uz: number, turn: number): number => (rz * ux - rx * uz) ** 2 / turn, j = -(1 + 0.12) * vn / (sum + arm(ax, az, nx, nz, a.turn) + arm(bx, bz, nx, nz, b.turn)), tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, jt = Math.max(-0.22 * j, Math.min(0.22 * j, -vt / (sum + arm(ax, az, tx, tz, a.turn) + arm(bx, bz, tx, tz, b.turn)))), ix = nx * j + tx * jt, iz = nz * j + tz * jt;
  a.vx -= ix * ia; a.vz -= iz * ia; a.wy -= (az * ix - ax * iz) / a.turn; b.vx += ix * ib; b.vz += iz * ib; b.wy += (bz * ix - bx * iz) / b.turn; return { speed: j * ia, ...told };
}
const box = new WeakMap<Vehicle, Hull>();
/** A car as such a body, and back again. */
export const bodyOf = (c: Vehicle): Body => { let h = box.get(c); if (!h) box.set(c, h = hullOf(c)); return { px: c.px, py: c.py, pz: c.pz, vx: c.vx, vz: c.vz, wy: c.wy, yaw: c.yaw, mass: c.p.mass, turn: c.p.inertia[1], hull: h }; };
export function put(c: Vehicle, b: Body): void { if (![b.px, b.pz, b.vx, b.vz, b.wy].every(Number.isFinite)) return; c.px = b.px; c.pz = b.pz; c.vx = b.vx; c.vz = b.vz; c.wy = Math.max(-5, Math.min(5, b.wy)); const q = c.body; if (!q) return; q.setTranslation({ x: c.px, y: c.py, z: c.pz }, true); q.setLinvel({ x: c.vx, y: c.vy, z: c.vz }, true); q.setAngvel({ x: c.wx, y: c.wy, z: c.wz }, true); }
