import type { Sim } from '../physics/sim.ts';
import { CARS } from './cars.ts';
import { STAGES } from './stages.ts';
import type { Choice } from './run.ts';

/** Samples per second. Between them the car moves along a smooth curve. */
export const RATE = 20;
/** What is recorded, and how finely: one unit is 1 / scale. Metres, share, km/h, seconds. */
const CHANNELS = { x: 500, y: 500, z: 500, qx: 16384, qy: 16384, qz: 16384, qw: 16384, s: 100, steer: 1000, c0: 1000, c1: 1000, c2: 1000, c3: 1000, throttle: 100, brake: 100, handbrake: 1, rpm: 0.2, gear: 1, kmh: 10, penalty: 1 } as const;
export type Channel = keyof typeof CHANNELS;
const NAMES = Object.keys(CHANNELS) as Channel[];
export interface RunInfo extends Choice { /** See run.ts. */ key: string; total: number; penalty: number; sectors: number[]; at: number; version: 1; /** Missing in runs from before there was a leaderboard. */ event?: 'single' | 'career'; /** What the car was set to, if not as it usually comes to this road. */ setup?: { name: string; tune: Record<string, number> } }
/** A finished run: what it was, and its recording. */
export interface Run { info: RunInfo; n: number; data: Record<Channel, Float32Array> }

// A block lasts 51 seconds. Record directly in replay channel order so the finish line
// doesn't trigger thousands of row allocations and a conversion of every number.
const BLOCK = 1024;
function channels(n: number): Run['data'] {
  const data = {} as Run['data'];
  for (const key of NAMES) data[key] = new Float32Array(n);
  return data;
}

/** Writes down a run while it is driven. */
export class Recorder {
  private blocks: Run['data'][] = [];
  private n = 0; private next = 0;
  // Keep the previous rotation at full precision for the sign choice, even across a block boundary.
  private qx = 0; private qy = 0; private qz = 0; private qw = 0;
  clear(): void { this.blocks.length = 0; this.n = this.next = 0; }
  get length(): number { return this.n; }
  /** After every physics step, with the running time, the distance along the stage and the penalty so far. */
  step(sim: Sim, time: number, s: number, penalty: number): void {
    if (time < this.next - 1e-6 || this.n > RATE * 1800) return;
    this.next = this.n === 0 ? time + 1 / RATE : this.next + 1 / RATE;
    const c = sim.car, w = c.wheels, i = this.n % BLOCK;
    const k = this.n && this.qx * c.qx + this.qy * c.qy + this.qz * c.qz + this.qw * c.qw < 0 ? -1 : 1;
    if (!i) this.blocks.push(channels(BLOCK));
    const a = this.blocks[this.blocks.length - 1];
    a.x[i] = c.px; a.y[i] = c.py; a.z[i] = c.pz;
    a.qx[i] = this.qx = c.qx * k; a.qy[i] = this.qy = c.qy * k;
    a.qz[i] = this.qz = c.qz * k; a.qw[i] = this.qw = c.qw * k;
    a.s[i] = s; a.steer[i] = c.steerAngle;
    a.c0[i] = w[0].comp; a.c1[i] = w[1].comp; a.c2[i] = w[2].comp; a.c3[i] = w[3].comp;
    a.throttle[i] = c.input.throttle; a.brake[i] = c.input.brake; a.handbrake[i] = c.input.handbrake > 0.5 ? 1 : 0;
    a.rpm[i] = c.engine.rpm; a.gear[i] = c.gear; a.kmh[i] = c.speedForward * 3.6; a.penalty[i] = penalty;
    this.n++;
  }
  finish(info: RunInfo): Run {
    const n = this.n, data = channels(n);
    for (let b = 0; b < this.blocks.length; b++) {
      const offset = b * BLOCK;
      for (const key of NAMES) data[key].set(this.blocks[b][key].subarray(0, n - offset), offset);
    }
    return { info, n, data };
  }
}

/** As bytes: whole numbers, second differences, as few bytes each as they need, then the browser's own compression. A run of four minutes takes about 90 kB. */
export async function pack(run: Run): Promise<Uint8Array> {
  // Most second differences fit in one byte. Grow only when needed and keep the bytes
  // in the format taken by CompressionStream, avoiding a second copy of a long replay.
  let out = new Uint8Array(Math.max(32, Math.ceil(run.n * NAMES.length * 1.25))), used = 0;
  const put = (v: number) => {
    let u = v < 0 ? -v * 2 - 1 : v * 2;
    do {
      if (used === out.length) { const larger = new Uint8Array(used * 2); larger.set(out); out = larger; }
      out[used++] = u > 127 ? u % 128 + 128 : u;
      u = Math.floor(u / 128);
    } while (u > 0);
  };
  for (const k of NAMES) { const a = run.data[k], q = CHANNELS[k]; let p = 0, d = 0; for (let i = 0; i < run.n; i++) { const v = Math.round(a[i] * q), e = v - p; put(e - d); d = e; p = v; } }
  const head = new TextEncoder().encode(JSON.stringify({ info: run.info, n: run.n, names: NAMES })), body = await squeeze(out.subarray(0, used), new CompressionStream('deflate-raw')), all = new Uint8Array(4 + head.length + body.length); new DataView(all.buffer).setUint32(0, head.length, true); all.set(head, 4); all.set(body, 4 + head.length); return all;
}
/** Throws when the bytes are not a run. */
export async function unpack(bytes: Uint8Array): Promise<Run> {
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true); if (len > 20_000 || len + 4 > bytes.length) throw new Error('not a recording'); const h = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + len))) as { info: RunInfo; n: number; names: Channel[] };
  const info = h.info;
  if (!Number.isInteger(h.n) || h.n < 2 || h.n >= RATE * 1801 || info?.version !== 1 ||
      !CARS.some(c => c.id === info.car) || !STAGES.some(s => s.id === info.stage) ||
      !['forward', 'back'].includes(info.dir) || typeof info.night !== 'boolean' ||
      typeof info.key !== 'string' || !info.key || !Number.isFinite(info.at) ||
      !Number.isFinite(info.total) || info.total <= 0 || !Number.isFinite(info.penalty) || info.penalty < 0 ||
      !Array.isArray(info.sectors) || !info.sectors.every(t => Number.isFinite(t) && t > 0) ||
      !Array.isArray(h.names) || new Set(h.names).size !== h.names.length ||
      !h.names.every(k => NAMES.includes(k)) || !h.names.includes('s') ||
      !h.names.includes('x') || !h.names.includes('z')) throw new Error('not a recording');
  const b = await squeeze(bytes.slice(4 + len), new DecompressionStream('deflate-raw'));
  let i = 0; const get = (): number => { let u = 0, m = 1; for (;;) { if (i >= b.length) throw new Error('recording cut short'); if (m > 2 ** 28) throw new Error('invalid recording delta'); const v = b[i++]; u += (v & 127) * m; if (v < 128) break; m *= 128; } return u % 2 ? -(u + 1) / 2 : u / 2; }, data = {} as Run['data'];
  for (const k of h.names) { const a = new Float32Array(h.n), q = CHANNELS[k] ?? 1; let p = 0, d = 0; for (let j = 0; j < h.n; j++) { d += get(); p += d; a[j] = p / q; } data[k] = a; } if (i !== b.length) throw new Error('extra recording data');
  for (const k of NAMES) data[k] ??= new Float32Array(h.n); return { info: h.info, n: h.n, data };
}
async function squeeze(b: Uint8Array, by: CompressionStream | DecompressionStream): Promise<Uint8Array> { return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(by as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer()); }

/** Where a recorded car is at a moment. */
export interface Pose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; steer: number; comp: number[]; kmh: number; brake: number; rpm: number; gear: number; s: number }
/** Plays a run back. */
export class Replay {
  readonly pose: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, steer: 0, comp: [0, 0, 0, 0], kmh: 0, brake: 0, rpm: 0, gear: 1, s: 0 }; /** Farthest point reached so far, per sample: going back does not count. */ private far: Float32Array;
  constructor(readonly run: Run) { const s = run.data.s, f = this.far = new Float32Array(run.n); let m = -1e9; for (let i = 0; i < run.n; i++) f[i] = m = Math.max(m, s[i]); }
  get length(): number { return (this.run.n - 1) / RATE; }
  /** The pose `t` seconds after the start. After the end it stays where the recording stops. */
  at(t: number): Pose {
    const D = this.run.data, n = this.run.n, u = Math.max(0, Math.min(n - 1, t * RATE)), i = Math.min(n - 2, Math.floor(u)), f = u - i, o = this.pose, lin = (a: Float32Array) => a[i] + (a[i + 1] - a[i]) * f;
    // A return to the road is a jump, everything else a smooth curve through the neighbours
    const jump = Math.hypot(D.x[i + 1] - D.x[i], D.z[i + 1] - D.z[i]) > 6, near = (a: Float32Array) => a[f < 0.5 ? i : i + 1], soft = (a: Float32Array) => { const p = a[Math.max(0, i - 1)], q = a[i], r = a[i + 1], s = a[Math.min(n - 1, i + 2)]; if (Math.abs(p - q) > 5 || Math.abs(s - r) > 5) return q + (r - q) * f; return q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p))); }, get = jump ? near : soft;
    o.x = get(D.x); o.y = get(D.y); o.z = get(D.z); const g = jump ? near : lin; o.qx = g(D.qx); o.qy = g(D.qy); o.qz = g(D.qz); o.qw = g(D.qw); const l = Math.hypot(o.qx, o.qy, o.qz, o.qw) || 1; o.qx /= l; o.qy /= l; o.qz /= l; o.qw /= l;
    o.steer = lin(D.steer); o.comp[0] = lin(D.c0); o.comp[1] = lin(D.c1); o.comp[2] = lin(D.c2); o.comp[3] = lin(D.c3); o.kmh = lin(D.kmh); o.brake = lin(D.brake); o.rpm = lin(D.rpm); o.gear = D.gear[i]; o.s = lin(D.s); return o;
  }
  /** On the clock with penalties: when this run was at distance `s` for the first time. Null before the start and after the end. */
  timeAt(s: number): number | null { const f = this.far, n = this.run.n; if (s < f[0] || s > f[n - 1]) return null; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (f[m] < s) a = m; else b = m; } const d = f[b] - f[a]; return (a + (d > 1e-6 ? (s - f[a]) / d : 0)) / RATE + this.run.data.penalty[b]; }
  /** Speed at distance `s`, for the comparison at the finish. */
  speedAt(s: number): number { const f = this.far, n = this.run.n; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (f[m] < s) a = m; else b = m; } return this.run.data.kmh[b]; }
}
