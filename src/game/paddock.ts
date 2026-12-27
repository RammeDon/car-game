import type { Obstacle } from '../physics/sim.ts';
import type { CrowdSpots, Seat } from './crowdspots.ts';
import { rng } from './layout.ts';
import type { Stage } from './stage.ts';

/** The start straight straddles the first and last samples. */
export const straight = (stage: Stage, s: number, d: number) => stage.place(s < 0 ? stage.n - 1 + s : s, d);
export const stand = { rows: 7, depth: 1.08, rise: 0.53, front: 13.5, length: 92 };

/** Same endpoints for the paint and for the solid concrete. Leave the infield
 * open except for the pits and outside of fast bends. */
export function barriers(stage: Stage): Obstacle[] {
  const end = stage.n - 1, pieces: Obstacle[] = [];
  for (const side of [-1, 1]) {
    const point = (s: number) => stage.place(s, side * (stage.w[s] / 2 + 4.2));
    for (let s = 0; s < end; s += 4) {
      if (s > 76 && s < end - 76 && stage.kv[s] * side > -0.0035) continue;
      const a = point(s), b = point(Math.min(s + 4, end)), dx = b.x - a.x, dz = b.z - a.z;
      const half = Math.hypot(dx, dz) / 2;
      pieces.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2 - 0.32,
        h: 1.36, r: half + 0.06, kind: 'wall', box: { hx: 0.24, hy: 0.68, hz: half + 0.025, yaw: Math.atan2(dx, dz) } });
    }
  }
  return pieces;
}

/** Give spectators the same risers the renderer uses, with friends in small groups. */
export function grandstand(stage: Stage): CrowdSpots {
  const seats: Seat[] = [], random = rng(stage.data.seed), a = stand;
  const centre = straight(stage, 0, a.front);
  for (let row = 0; row < a.rows; row++) for (let j = -44; j <= 44; j++) {
    if (j % 15 === 0 || random() < 0.28) continue;
    const d = a.front + (row + 0.5) * a.depth, s = j + (random() - 0.5) * 0.16, q = straight(stage, s, d);
    seats.push({ x: q.x, z: q.z, y: centre.y + (row + 1) * a.rise, yaw: q.yaw - Math.PI / 2 + (random() - 0.5) * 0.4,
      g: 0, job: 'fan', ax: Math.cos(q.yaw), az: -Math.sin(q.yaw), room: 0, rank: random(), s: s < 0 ? stage.n - 1 + s : s,
      e: d - stage.w[0] / 2, knot: Math.floor((j + 44) / 5), kx: q.x, kz: q.z });
  }
  return { seats, gatherings: [{ kind: 'start', s: 0, side: 1, x: centre.x, y: centre.y, z: centre.z, tape: [], first: 0, count: seats.length }] };
}
