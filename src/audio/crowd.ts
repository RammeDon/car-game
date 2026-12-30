import type { CrowdSpots } from '../game/crowdspots.ts';
import { type CrowdLife, MOVES } from '../game/crowdlife.ts';

const DIR = `${import.meta.env?.BASE_URL ?? '/'}assets/sound/crowd/`;
type Kind = 'cheer' | 'murmur' | 'claps' | 'yell' | 'whistle' | 'bell' | 'horn';
/** Where the ears are: the camera, and which way is right and ahead (unit vectors on the ground). */
export interface Ears { x: number; z: number; rx: number; rz: number; fx: number; fz: number }

/** How loud and from which side something at a place is heard, and how much of its treble is left (Hz). Fades faster once it lies behind. */
export function heard(e: Ears, x: number, z: number, out: { gain: number; pan: number; tone: number }): void {
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) + 0.01, ahead = (dx * e.fx + dz * e.fz) / d, back = Math.max(0, -ahead), far = d * (1 + 0.7 * back); out.gain = (1 - 0.22 * back) / (1 + (far / 15) ** 1.6) * Math.max(0, Math.min(1, (190 - far) / 60)); out.pan = Math.max(-0.9, Math.min(0.9, (dx * e.rx + dz * e.rz) / Math.max(5, d))); out.tone = Math.max(1100, 15000 / (1 + far / 26) * (1 - 0.45 * back));
}
/** Loudness of a gathering's voices, hands and talk from how many cheer, clap and are there. Twice as many people are not twice as loud. */
export function voices(joy: number, claps: number, count: number, out: { cheer: number; claps: number; murmur: number }): void { out.cheer = Math.min(1, (Math.max(0, joy - 0.4) / 13) ** 0.62); out.claps = Math.min(1, Math.sqrt(Math.max(0, claps - 0.3) / 9)); out.murmur = Math.min(1, Math.sqrt(count / 22)) * (1 - 0.6 * out.cheer); }

/** A gathering that is heard now: three endless recordings with a place. */
interface Stand { g: number; /** Silent since; 0 while it is heard. Its recordings then lead nowhere and cost nothing. */ idle: number; in: { cheer: GainNode; claps: GainNode; murmur: GainNode }; all: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode; swap: number }
const STANDS = 3, LOUD = { cheer: 1.25, claps: 0.80, murmur: 0.62, yell: 0.80, whistle: 0.40, bell: 0.50, horn: 0.72 };
const BELL = MOVES.indexOf('bell'), HORN = MOVES.indexOf('horn');

/** The spectators as they are heard from the car: murmur, cheering that swells as it comes, single voices, whistles, cowbells and air horns. */
export class CrowdSound {
  private master: GainNode; private wall: BiquadFilterNode; private clips = new Map<string, AudioBuffer>(); private list: Record<Kind, string[]> | null = null; private stands: Stand[] = []; private loading = false; private at = { gain: 0, pan: 0, tone: 0 }; private v = { cheer: 0, claps: 0, murmur: 0 }; private seen = 0; private known: CrowdLife | null = null; private next = 0; private busy: number[] = []; private last: Partial<Record<Kind, number>> = {}; private rung = new Map<number, number>(); private when = -9; private wasInside = -1; private order: { g: number; d: number }[] = [];
  private was = 0; private heardAt = 0; private linked = true;
  constructor(private ctx: BaseAudioContext, private out: AudioNode) { this.master = ctx.createGain(); this.master.gain.value = 0; this.wall = ctx.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.frequency.value = 16000; this.wall.Q.value = 0.4; this.master.connect(this.wall).connect(out); }
  /** Fetched the first time somebody stands beside the road. */
  private async load(): Promise<void> {
    this.loading = true; const get = async (f: string) => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; }, list = await (await get('list.json')).json() as Record<Kind, string[]>; await Promise.all(Object.values(list).flat().map(async f => { this.clips.set(f, await this.ctx.decodeAudioData(await (await get(f)).arrayBuffer())); }));
    const C = this.ctx, gain = (v = 0) => { const n = C.createGain(); n.gain.value = v; return n; }; for (let i = 0; i < STANDS; i++) {
      const all = gain(), tone = C.createBiquadFilter(), pan = C.createStereoPanner(), inn = { cheer: gain(), claps: gain(), murmur: gain() }; tone.type = 'lowpass'; tone.Q.value = 0.3; for (const k of ['cheer', 'claps', 'murmur'] as const) { const s = C.createBufferSource(), b = this.clips.get(list[k][i % list[k].length])!; s.buffer = b; s.loop = true; s.playbackRate.value = 0.96 + 0.04 * i; s.connect(inn[k]).connect(all); s.start(0, b.duration * (0.37 * i % 1)); } all.connect(tone).connect(pan); this.stands.push({ g: -1, idle: 1, in: inn, all, tone, pan, swap: 0 });
    }
    this.list = list;
  }
  /** Volume as set by the player, 0 while the game is paused. Silent as well when nobody has listened for a moment, as in the garage. */
  level(volume: number, inside: boolean): void {
    const t = this.ctx.currentTime, on = t - this.when < 0.3 ? volume : 0, to = on * (inside ? 0.42 : 1); if (to !== this.was) { this.was = to; this.master.gain.setTargetAtTime(to, t, 0.06); } if (on > 0) { this.heardAt = t; if (!this.linked) { this.linked = true; this.wall.connect(this.out); } } else if (this.linked && t - this.heardAt > 1) { this.linked = false; this.wall.disconnect(this.out); } /* what leads nowhere is not worked out */ if (this.wasInside !== +inside) { this.wasInside = +inside; this.wall.frequency.setTargetAtTime(inside ? 1500 : 16000, t, 0.05); }
  }
  /** What the spectators do, heard from the camera. `m`: the camera's place in the world. */
  hear(life: CrowdLife | null, places: CrowdSpots, m: ArrayLike<number>): void {
    if (!life || !life.n) return; const t = this.when = this.ctx.currentTime; if (!this.loading) void this.load().catch((e: unknown) => console.warn('No sound of spectators', e)); if (!this.list) return; if (life !== this.known) { this.known = life; this.seen = life.heard; this.rung.clear(); } if (t < this.next) return; this.next = t + 0.045;
    const f = Math.hypot(m[8], m[10]) || 1, E = this.ears; E.x = m[12]; E.z = m[14]; E.fx = -m[8] / f; E.fz = -m[10] / f; E.rx = -E.fz; E.rz = E.fx; const G = places.gatherings, O = this.order; while (O.length < G.length) O.push({ g: 0, d: 0 }); O.length = G.length; G.forEach((g, i) => { O[i].g = i; O[i].d = Math.hypot(g.x - E.x, g.z - E.z); }); O.sort((a, b) => a.d - b.d);
    // The nearest gatherings get a stand each; one that is taken over fades out first
    for (let i = 0; i < Math.min(STANDS, O.length); i++) { const g = O[i].g; if (O[i].d > 190 || this.stands.some(s => s.g === g)) continue; let s = this.stands[0], far = -1; for (const q of this.stands) { const d = q.g < 0 ? 1e9 : Math.hypot(G[q.g].x - E.x, G[q.g].z - E.z); if (d > far) { far = d; s = q; } } if (s.g >= 0 && s.swap === 0) { s.swap = t + 0.25; s.all.gain.setTargetAtTime(0, t, 0.06); continue; } if (t < s.swap) continue; s.swap = 0; s.g = g; }
    for (const s of this.stands) {
      const far = s.g < 0 || s.g >= G.length || O.find(o => o.g === s.g)!.d > 260; if (far) { if (!s.idle) { s.idle = t; s.all.gain.setTargetAtTime(0, t, 0.1); } else if (s.idle > 1 && t - s.idle > 1) { s.idle = 1; s.pan.disconnect(); } s.g = -1; continue; } if (s.idle) { if (s.idle === 1) s.pan.connect(this.master); s.idle = 0; } if (s.swap) continue; const g = G[s.g], q = this.at, v = this.v; heard(E, g.x, g.z, q); voices(life.joy[s.g], life.claps[s.g], g.count, v); s.all.gain.setTargetAtTime(q.gain, t, 0.05); s.pan.pan.setTargetAtTime(q.pan, t, 0.04); s.tone.frequency.setTargetAtTime(q.tone, t, 0.05); for (const k of ['cheer', 'claps', 'murmur'] as const) { const to = v[k] * LOUD[k], p = s.in[k].gain; p.setTargetAtTime(to, t, to > p.value ? 0.16 : 0.55); }
      // Cowbells ring as long as their arms go up and down
      for (let i = g.first; i < g.first + g.count; i++) if (life.now[i] === BELL && (this.rung.get(i) ?? 0) < t) { this.rung.set(i, t + 1.9 + Math.random() * 0.3); this.call('bell', life, i, E); }
    }
    for (; this.seen < life.heard; this.seen++) { const i = life.calls[this.seen % 64], a = life.now[i]; if (a === BELL) continue; if (a === HORN) this.call('horn', life, i, E); else { const u = Math.random(); if (u < 0.34) this.call('yell', life, i, E); else if (u < 0.41) this.call('whistle', life, i, E); } }
  }
  private ears: Ears = { x: 0, z: 0, rx: 1, rz: 0, fx: 0, fz: 1 };
  /** One voice, whistle, bell or horn from where somebody stands. */
  private call(k: Kind, life: CrowdLife, i: number, E: Ears): void {
    const t = this.ctx.currentTime, C = this.ctx, q = this.at; this.busy = this.busy.filter(e => e > t); if (this.busy.length >= 7 || t - (this.last[k] ?? -9) < (k === 'horn' ? 0.5 : 0.14)) return; const p = life.seats[i]; heard(E, p.x, p.z, q); if (q.gain < 0.012) return; this.last[k] = t; const l = this.list![k], b = this.clips.get(l[Math.floor(Math.random() * l.length)])!, s = C.createBufferSource(), g = C.createGain(), f = C.createBiquadFilter(), n = C.createStereoPanner(); s.buffer = b; s.playbackRate.value = k === 'horn' ? 0.95 + ((i * 7) % 5) * 0.025 : 0.90 + Math.random() * 0.22; g.gain.value = LOUD[k] * q.gain * (0.75 + Math.random() * 0.4); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = q.tone; n.pan.value = q.pan; s.connect(g).connect(f).connect(n).connect(this.master); s.start(); this.busy.push(t + b.duration / s.playbackRate.value);
  }
}
