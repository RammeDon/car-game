import { rng } from './layout.ts';
import type { Gathering, Seat } from './crowdspots.ts';

/** Everything people do. The names are those of public/assets/crowd/moves.bin. */
export const MOVES = ['idle', 'idle2', 'wait', 'look', 'pockets', 'folded', 'talk', 'talk2', 'listen', 'laugh', 'text', 'clap', 'clap2', 'cheer', 'cheer2', 'wave2', 'wave', 'jump', 'fists', 'film', 'photo', 'film2', 'point', 'flag', 'swing', 'bell', 'horn', 'drink', 'walk', 'back', 'radio', 'hold', 'umbrella', 'sit'] as const;
export type Move = typeof MOVES[number];
const M = Object.fromEntries(MOVES.map((m, i) => [m, i])) as Record<Move, number>;
/** What somebody came for. */
export type Role = 'clap' | 'cheer' | 'jump' | 'wave' | 'cool' | 'film' | 'film2' | 'photo' | 'flag' | 'small' | 'bell' | 'horn' | 'sit' | 'umbrella' | 'torch' | 'flare' | 'marshal' | 'radio' | 'medic';
export const enum Mood { calm, alert, cheer, after, back, home }
/** The car, as far as spectators care. */
export interface Passer { x: number; z: number; vx: number; vz: number }
interface Setting { night: boolean; winter: boolean; /** Snow is falling. */ snow: boolean }

type Pick = [Move, number][];
const CALM: Pick = [['idle', 1.3], ['idle2', 1.5], ['wait', 1.6], ['look', 0.9], ['pockets', 1.3], ['folded', 1], ['text', 0.5], ['drink', 0.45]], CHAT: Pick = [['talk', 1.6], ['talk2', 1.5], ['listen', 2.2], ['laugh', 0.6], ['folded', 0.9], ['pockets', 0.8], ['idle2', 0.6]], WATCH: Pick = [['look', 0.5], ['idle2', 1], ['wait', 0.8], ['point', 0.55], ['folded', 0.4], ['pockets', 0.5], ['clap', 0.25]];
const JOY: Record<Role, Pick> = {
  clap: [['clap', 3], ['clap2', 2.4], ['cheer', 0.7], ['wave', 0.4]], cheer: [['cheer', 2.4], ['cheer2', 1.6], ['fists', 1.8], ['wave2', 1.2], ['clap2', 1]], jump: [['jump', 3.4], ['fists', 1.4], ['wave2', 1.2], ['cheer', 0.7]], wave: [['wave2', 2.6], ['wave', 2], ['clap2', 0.8], ['cheer', 0.8]], cool: [['folded', 2], ['clap', 1.2], ['pockets', 1.4], ['point', 0.6], ['idle2', 0.7]],
  film: [['film', 1]], film2: [['film2', 1]], photo: [['photo', 1]], flag: [['flag', 1]], small: [['swing', 1]], bell: [['bell', 5], ['cheer2', 0.6]], horn: [['horn', 2], ['fists', 1], ['cheer', 0.8]], sit: [['sit', 1]], umbrella: [['umbrella', 1]], torch: [['swing', 1]], flare: [['swing', 1]], marshal: [['hold', 1]], radio: [['radio', 1]], medic: [['folded', 1], ['wait', 1], ['clap', 0.6]],
};
const AFTER: Pick = [['clap', 1.6], ['clap2', 0.8], ['laugh', 1], ['talk', 1], ['point', 0.7], ['cheer', 0.5], ['wave', 0.6], ['look', 0.6]];
/** How long one movement goes on before the next, seconds. */
const LONG: Partial<Record<Move, [number, number]>> = { jump: [1.8, 4.5], fists: [1.5, 3.5], cheer: [3, 7], cheer2: [2.5, 5], wave: [1.8, 4], wave2: [2, 4.5], clap: [2.5, 6], clap2: [2.5, 6], horn: [0.9, 2.2], bell: [2.5, 6], point: [1.6, 3.2], laugh: [2.5, 5], look: [6, 14] };

const TWO = Math.PI * 2, wrap = (a: number): number => a - TWO * Math.round(a / TWO), clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

/**
 * What everybody beside the road is doing. Plain code without graphics: the picture reads the arrays. Each person thinks for himself a
 * few times a second and never at the same moment as his neighbour; only what moves smoothly is worked out in every picture.
 */
export class CrowdLife {
  readonly n: number; time = 0;
  /** Movement now and before, when each began (seconds of `time`), and how fast this person moves. */ readonly now: Uint8Array; readonly before: Uint8Array; readonly began: Float32Array; readonly began0: Float32Array; readonly pace: Float32Array; /** Seconds the change from the one to the other takes. */ readonly melt: Float32Array;
  /** Where the body faces, how much further the upper body and head are turned, and the way walked from one's place. */ readonly yaw: Float32Array; readonly look: Float32Array; readonly ox: Float32Array; readonly oz: Float32Array;
  readonly mood: Uint8Array; readonly role: Role[]; /** 0 calm by nature, 1 wild. */ readonly fire: Float32Array; /** `time` of the last flash of a camera. */ readonly flash: Float32Array;
  /** Per gathering, 0-1: how loud they cheer, how many clap, and how many are there to talk. */ readonly joy: Float32Array; readonly claps: Float32Array;
  /** Bells, horns and shouts that have just begun: kind and person. Written round and round; `heard` counts them all. */ readonly calls = new Int16Array(64); heard = 0;
  private next: Float32Array; private until: Float32Array; private hear: Float32Array; private near: Float32Array; private aim: Float32Array; private gaze: Float32Array; private wish: Float32Array; private fear: Float32Array; private pushX: Float32Array; private pushZ: Float32Array; private R: () => number; private tick = 0; private sumJoy: Float32Array; private sumClap: Float32Array; private last: Float32Array; private vx = 0; private vz = 0; private ax = 0; private az = 0;
  constructor(readonly seats: Seat[], readonly groups: Gathering[], private set: Setting, seed = 1) {
    const n = this.n = seats.length, f = () => new Float32Array(n), R = this.R = rng(seed + 991); this.now = new Uint8Array(n); this.before = new Uint8Array(n); this.began = f(); this.began0 = f(); this.pace = f(); this.melt = f().fill(0.3); this.yaw = f(); this.look = f(); this.ox = f(); this.oz = f(); this.mood = new Uint8Array(n); this.fire = f(); this.flash = f().fill(-9); this.next = f(); this.until = f(); this.hear = f(); this.near = f(); this.aim = f(); this.gaze = f(); this.wish = f(); this.fear = f(); this.pushX = f(); this.pushZ = f(); this.last = f(); this.role = [];
    this.joy = new Float32Array(groups.length); this.claps = new Float32Array(groups.length); this.sumJoy = new Float32Array(groups.length); this.sumClap = new Float32Array(groups.length); const used = new Map<string, number>();
    seats.forEach((q, i) => {
      this.fire[i] = R(); this.pace[i] = 0.88 + 0.26 * R(); this.hear[i] = 105 + 65 * R(); this.near[i] = 34 + 34 * R() + 26 * this.fire[i]; this.yaw[i] = this.aim[i] = q.yaw; const max = (k: string, m: number) => { const c = used.get(q.g + k) ?? 0; if (c >= m) return false; used.set(q.g + k, c + 1); return true; }, size = groups[q.g].count, u = R(); let r: Role;
      if (q.job === 'medic') r = 'medic'; else if (q.job === 'marshal') r = R() < 0.6 ? 'marshal' : 'radio';
      else if (set.night && u < 0.08 && max('flare', size > 14 ? 2 : 1)) r = 'flare'; else if (set.night && u < 0.17 && max('torch', 3)) r = 'torch'; else if (set.snow && !set.night && u < 0.035) r = 'umbrella'; else if (u < 0.22 && size > 6 && max('flag', size > 16 ? 2 : 1)) r = 'flag'; else if (u < 0.30 && size > 4 && max('bell', size > 16 ? 2 : 1)) r = 'bell'; else if (u < 0.34 && size > 6 && max('horn', 1)) r = 'horn'; else if (u < 0.385 && q.room > 1 && size > 5 && max('sit', 2)) r = 'sit';
      else { const v = R(); r = v < 0.15 ? 'film' : v < 0.23 ? 'film2' : v < 0.30 ? 'photo' : v < 0.36 ? 'small' : v < 0.52 ? 'clap' : v < 0.71 ? 'cheer' : v < 0.80 ? 'jump' : v < 0.90 ? 'wave' : 'cool'; if (this.fire[i] < 0.2 && (r === 'jump' || r === 'cheer')) r = 'clap'; }
      this.role.push(r); this.now[i] = this.before[i] = this.choose(i, Mood.calm); this.began[i] = this.began0[i] = -40 * R(); this.next[i] = R() * 9; this.last[i] = -0.2 * R();
    });
  }
  private from(l: Pick): number { let s = 0; for (let i = 0; i < l.length; i++) s += l[i][1]; let v = this.R() * s; for (let i = 0; i < l.length; i++) if ((v -= l[i][1]) <= 0) return M[l[i][0]]; return M[l[0][0]]; }
  /** What to do next in a mood. */
  private choose(i: number, mood: Mood): number {
    const r = this.role[i], q = this.seats[i], u = this.R(); if (r === 'sit') return M.sit; if (r === 'umbrella') return M.umbrella;
    if (r === 'marshal') return u < 0.75 ? M.hold : M.wait; if (r === 'radio') return mood === Mood.alert || u < 0.35 ? M.radio : u < 0.6 ? M.folded : M.wait;
    if (mood === Mood.cheer) return this.from(JOY[r]); if (mood === Mood.after) return r === 'flag' || r === 'bell' || r === 'flare' ? this.from(JOY[r]) : this.from(AFTER);
    if (mood === Mood.alert) { if (r === 'film' || r === 'film2' || r === 'photo') return this.from(JOY[r]); if (r === 'bell' && u < 0.5) return M.bell; if (r === 'flag' && u < 0.7) return M.flag; if ((r === 'flare' || r === 'torch') && u < 0.6) return M.swing; return this.from(WATCH); }
    if (r === 'flare' && u < 0.25) return M.swing; if (r === 'flag' && u < 0.18) return M.flag; const friends = Math.abs(q.kx - q.x) + Math.abs(q.kz - q.z) > 0.12; return this.from(friends && u < 0.62 ? CHAT : CALM);
  }
  /** Begin a movement; the one before melts into it. */
  private start(i: number, move: number, melt = 0.32): void {
    const t = this.time; if (move === this.now[i]) return; this.before[i] = this.now[i]; this.began0[i] = this.began[i]; this.now[i] = move; this.began[i] = t - this.R() * (move === M.back || move === M.walk ? 0 : 6); this.melt[i] = melt; this.last[i] = t; if (move === M.bell || move === M.horn || move === M.cheer || move === M.fists || move === M.jump) { this.calls[this.heard++ % 64] = i; }
  }
  /** How much of the movement before is left, 1 to 0. */
  rest(i: number): number { const v = 1 - (this.time - this.last[i]) / this.melt[i]; return v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v); }
  /** Mood, movement and gaze of one person, decided a few times a second. */
  private think(i: number, car: Passer, speed: number): void {
    const q = this.seats[i], t = this.time, x = q.x + this.ox[i], z = q.z + this.oz[i], dx = car.x - x, dz = car.z - z, d = Math.hypot(dx, dz) + 0.01, closing = -(dx * car.vx + dz * car.vz) / d, standing = speed < 2.5, heard = d < this.hear[i] && (closing > 2 || d < 48 && standing || d < 30), soon = d < this.near[i] || closing > 6 && d / closing < 1.8; let m = this.mood[i] as Mood;
    if (m === Mood.back || m === Mood.home) return;
    if (m === Mood.calm || m === Mood.after && closing > 4 && d > 30) { if (heard && (d < 45 || this.R() < 0.4)) m = Mood.alert; } else if (m === Mood.alert) { if (soon) m = Mood.cheer; else if (!heard && t > this.until[i]) m = Mood.calm; } else if (m === Mood.cheer) { if (closing < -1 && d > 14 + 26 * this.fire[i]) { m = Mood.after; this.until[i] = t + 1.5 + 9 * this.fire[i] * this.R() + (this.R() < 0.2 ? 4 : 0); } else if (d > this.hear[i] * 1.1) m = Mood.calm; } else if (m === Mood.after && t > this.until[i]) m = Mood.calm;
    if (m !== this.mood[i]) { this.mood[i] = m; if (m === Mood.alert) this.until[i] = t + 4; this.next[i] = t + (m === Mood.cheer ? this.R() * 0.5 : m === Mood.alert ? this.R() * 1.1 : m === Mood.after ? 0.4 + this.R() * 2 : this.R() * 1.5); }
    if (t >= this.next[i]) {
      // A car that only stands there is applauded, but nobody jumps for minutes
      const mood = m === Mood.cheer && standing && this.R() > 0.25 + 0.4 * this.fire[i] ? Mood.alert : m, move = this.choose(i, mood), l = LONG[MOVES[move]] ?? (mood === Mood.calm ? [5, 14] : [3, 7]); this.start(i, move, mood === Mood.calm ? 0.55 : 0.3); this.next[i] = t + (l[0] + (l[1] - l[0]) * this.R()) * (mood === Mood.cheer ? 0.85 : 1);
    }
    // Where to look and stand: friends turn to each other, everybody else follows the car
    const act = this.now[i], chat = m === Mood.calm && (act === M.talk || act === M.talk2 || act === M.listen || act === M.laugh), follow = m !== Mood.calm && (d < this.hear[i] * 1.15), to = follow ? Math.atan2(dx, dz) : chat ? Math.atan2(q.kx - q.x, q.kz - q.z) : q.yaw + (act === M.look || act === M.text ? 0 : this.wish[i]); if (m === Mood.calm && this.R() < 0.02) this.wish[i] = (this.R() - 0.5) * 1.1;
    const still = act === M.sit, err = wrap(to - this.aim[i]), limit = follow ? 1.05 : 1.3; if (!still && Math.abs(err) > (follow ? 0.42 : 0.55)) this.aim[i] = q.yaw + clamp(wrap(to - q.yaw - err * 0.15), -limit, limit); this.gaze[i] = to;
    if (act === M.photo && this.set.night && m !== Mood.calm && t - this.flash[i] > 1.2 && this.R() < 0.10) this.flash[i] = t;
  }
  /** One picture. `dt` seconds have passed in the world. */
  step(dt: number, car: Passer): void {
    const t = this.time += dt, n = this.n, speed = Math.hypot(car.vx, car.vz), slot = this.tick++ % 8, S = this.seats, hx = speed > 1 ? car.vx / speed : 0, hz = speed > 1 ? car.vz / speed : 0;
    // How the car is being turned and slowed down, to see where it goes
    if (dt > 1e-4) { const w = Math.min(1, dt * 12), ax = (car.vx - this.vx) / dt, az = (car.vz - this.vz) / dt, k = Math.min(1, 22 / (Math.hypot(ax, az) + 0.01)); this.ax += (ax * k - this.ax) * w; this.az += (az * k - this.az) * w; this.vx = car.vx; this.vz = car.vz; }
    for (let i = 0; i < n; i++) {
      const q = S[i], x = q.x + this.ox[i], z = q.z + this.oz[i], dx = x - car.x, dz = z - car.z, d2 = dx * dx + dz * dz; if ((i & 7) === slot) this.think(i, car, speed); if (d2 > 160000 && this.mood[i] < Mood.back) continue;
      // Will it come here? Where the car will be over the next second if it goes on turning and braking as it does now
      let danger = false; if (d2 < 1600 && (speed > 3.5 || d2 < 7)) for (let k = 1; k <= 5 && !danger; k++) { const u = k * 0.2, px = dx - car.vx * u - this.ax * u * u / 2, pz = dz - car.vz * u - this.az * u * u / 2; danger = px * px + pz * pz < 5.8; }
      let mood = this.mood[i]; if (danger) { this.fear[i] = t; if (mood !== Mood.back) { this.mood[i] = mood = Mood.back; this.start(i, M.back, 0.16); } }
      if (mood === Mood.back) {
        const gone = this.ox[i] * q.ax + this.oz[i] * q.az, calm = t - this.fear[i], far = Math.min(q.room, 1.6 + 2.2 * this.fire[i]), v = calm < 0.35 && gone < far ? 2.5 + 1.3 * this.fire[i] : 0; this.pushX[i] += (q.ax * v - this.pushX[i]) * Math.min(1, dt * 9); this.pushZ[i] += (q.az * v - this.pushZ[i]) * Math.min(1, dt * 9); if (calm > 0.5 && this.now[i] === M.back) this.start(i, this.R() < 0.5 ? M.look : M.idle2, 0.35); if (calm > 2.5 + 3 * this.fire[i] && d2 > 196) { this.mood[i] = mood = Mood.home; this.start(i, M.walk, 0.3); }
      } else if (mood === Mood.home) {
        const l = Math.hypot(this.ox[i], this.oz[i]); if (l < 0.06) { this.ox[i] = this.oz[i] = this.pushX[i] = this.pushZ[i] = 0; this.mood[i] = Mood.after; this.until[i] = t + 3; this.next[i] = t + 0.1; } else { const v = Math.min(1.05, l * 2.5 + 0.15); this.pushX[i] = -this.ox[i] / l * v; this.pushZ[i] = -this.oz[i] / l * v; this.aim[i] = Math.atan2(-this.ox[i], -this.oz[i]); this.gaze[i] = this.aim[i]; }
      }
      if (mood === Mood.back || mood === Mood.home) {
        this.ox[i] += this.pushX[i] * dt; this.oz[i] += this.pushZ[i] * dt;
        // Whatever happens, the car never touches anybody: closer than an arm's length they are out of its way in time
        const cx = q.x + this.ox[i] - car.x, cz = q.z + this.oz[i] - car.z, c = Math.hypot(cx, cz); if (c < 2.7) { const side = cx * hz - cz * hx >= 0 ? 1 : -1, ux = c > 0.3 ? cx / c : hz * side, uz = c > 0.3 ? cz / c : -hx * side, push = Math.min(2.7 - c, Math.max(speed, 5) * 1.6 * dt); this.ox[i] += ux * push; this.oz[i] += uz * push; }
      }
      const ea = wrap(this.aim[i] - this.yaw[i]); if (ea > 0.002 || ea < -0.002) { const w = mood === Mood.home ? 5 : mood === Mood.calm ? 1.1 : 2.4; this.yaw[i] += clamp(ea * Math.min(1, dt * 5), -w * dt, w * dt); }
      const g = clamp(wrap(this.gaze[i] - this.yaw[i]), -1.45, 1.45), k = mood === Mood.calm ? 2.2 : 9; this.look[i] += (g - this.look[i]) * Math.min(1, dt * k);
    }
    if (slot === 0) { // how loud each gathering is
      const J = this.sumJoy, C = this.sumClap; J.fill(0); C.fill(0); for (let i = 0; i < n; i++) { const a = this.now[i], g = S[i].g, m = this.mood[i]; if (a === M.clap || a === M.clap2) C[g]++; if (m === Mood.cheer || m === Mood.after) J[g] += a === M.cheer || a === M.cheer2 || a === M.jump || a === M.fists || a === M.wave2 ? 1 : a === M.clap2 || a === M.flag ? 0.6 : 0.25; }
      for (let g = 0; g < J.length; g++) { this.joy[g] += (J[g] - this.joy[g]) * 0.22; this.claps[g] += (C[g] - this.claps[g]) * 0.3; }
    }
  }
  /** Everybody back to waiting, for a new start. */
  clear(): void { for (let i = 0; i < this.n; i++) { this.ox[i] = this.oz[i] = this.pushX[i] = this.pushZ[i] = 0; this.mood[i] = Mood.calm; this.aim[i] = this.yaw[i] = this.seats[i].yaw; this.look[i] = 0; this.start(i, this.choose(i, Mood.calm)); this.next[i] = this.time + this.R() * 8; } }
}
