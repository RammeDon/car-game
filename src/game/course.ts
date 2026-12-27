import type { Note } from './layout.ts';
import type { RoadPoint, Stage, Way } from './stage.ts';

export type Direction = 'forward' | 'back';
/** Metres of road in front of the start line and behind the finish line, for the way back. */
const BEFORE = 45, BEHIND = 90;

/**
 * A stage driven the other way round. The ground stays exactly as it is, down to the last rut: only distances, sides and signs are turned.
 */
export class Backward implements Way {
  readonly n: number; readonly data: Way['data']; readonly px: Float64Array; readonly py: Float64Array; readonly pz: Float64Array; readonly hd: Float64Array; readonly kv: Float64Array; readonly w: Float64Array; readonly mud: Float64Array; readonly line: Float64Array;
  constructor(readonly stage: Stage) {
    const S = stage, n = this.n = S.n, turn = (a: ArrayLike<number>, k = 1, plus = 0) => Float64Array.from({ length: n }, (_, i) => a[n - 1 - i] * k + plus);
    this.px = turn(S.px); this.py = turn(S.py); this.pz = turn(S.pz); this.hd = turn(S.hd, 1, Math.PI); this.kv = turn(S.kv, -1); this.w = turn(S.w); this.mud = turn(S.mud); this.line = turn(S.line, -1);
    if (S.grip) this.grip = street => S.grip!(street).slice().reverse(); this.data = { seed: S.data.seed, origin: S.data.origin, land: S.data.land, circuit: S.data.circuit, startS: S.data.circuit ? 0 : BEFORE, finishS: n - 1 - (S.data.circuit ? 0 : BEHIND), notes: S.data.notes.map(q => this.note(q)).filter(q => S.data.circuit || q.s > 20 && q.s < n - 1 - BEHIND).sort((a, b) => a.s - b.s) };
  }
  /** A corner is announced where it begins, and that is now its other end. */
  private note(q: Note): Note {
    if (!q.dir) return { ...q, s: this.n - 1 - q.s - (q.extra === 'ice' ? q.radius : 0) }; const kv = this.stage.kv; let i = Math.min(this.n - 2, Math.round(q.s) + 4), top = 0; while (i < this.n - 2) { const k = kv[i] * q.dir; top = Math.max(top, k); if (top > 0.002 && k < Math.max(0.0008, top * 0.06)) break; i++; } return { ...q, s: this.n - 1 - i, dir: -q.dir as Note['dir'] };
  }
  at(a: ArrayLike<number>, s: number): number { return this.stage.at(a, s); }
  project(x: number, z: number, out: RoadPoint): boolean { const ok = this.stage.project(x, z, out); if (ok) { out.s = this.n - 1 - out.s; out.i = this.n - 1 - out.i; out.d = -out.d; } return ok; }
  place(s: number, d: number): { x: number; z: number; yaw: number; y: number } { const q = this.stage.place(this.n - 1 - s, -d); q.yaw += Math.PI; return q; }
  shape(x: number, z: number): number { return this.stage.shape(x, z); }
  readonly grip?: (street?: boolean) => Float32Array;
}
export const wayOf = (stage: Stage, d: Direction): Way => d === 'back' ? new Backward(stage) : stage;
