import type { Stage } from '../game/stage.ts';

/** What throws the sound back along a stage, per metre: `echo` how much altogether (1 = forest), `rock` how hard and clear it comes, 0-1. */
export interface Place { echo: Float32Array; rock: Float32Array }
/** How much the open land gives back where no rock stands: trees close by nearly everything, dry hills little. */
const BASE: Record<Exclude<Stage['land'], 'forest'>, number> = { alps: 0.30, touge: 0.78, hellas: 0.36, midvinter: 1.15 };
/** On the mountain: loud and clear under a rock face or between houses, hardly anything over a drop, and fresh snow swallows most of it. Null in the forests, where it is the same all over. */
export function placeOf(stage: Stage): Place | null {
  const A = stage.alps; if (!A) return null; const n = stage.n, base = BASE[stage.land as keyof typeof BASE], near = new Float32Array(n), rock = new Float32Array(n), echo = new Float32Array(n), R = 18;
  for (const e of A.edges) { const k = e.kind === 'rock' ? 0.7 : e.kind === 'house' ? 0.55 : e.kind === 'wall' ? 0.15 : 0; if (k) for (let i = Math.max(0, Math.round(e.from)); i <= Math.min(n - 1, e.to); i++) near[i] += k; }
  let sum = 0; for (let i = -R; i < n; i++) { if (i + R < n) sum += near[i + R]; if (i - R - 1 >= 0) sum -= near[i - R - 1]; if (i >= 0) { const soft = 1 - 0.55 * stage.snow[i]; rock[i] = Math.max(0, Math.min(1, sum / (2 * R + 1))) * soft; echo[i] = (base + 1.05 * rock[i]) * soft; } } return { echo, rock };
}
