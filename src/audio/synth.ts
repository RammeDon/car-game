import { streetVoices, type StreetProfile } from './street.ts';
import { ValveTrain } from './valvetrain.ts';

/**
 * Engine, turbo, gears, tyres on gravel and wind, computed sample by sample. Bangs and collisions are recordings, see bank.ts.
 * Runs in an AudioWorklet in the game and as plain code in tests.
 */
export interface SoundState {
  rpm: number; load: number; throttle: number; boost: number; turbo: number; /** Share of the ignitions that are dropped: 1 while changing gear, about half on the rev limiter. */ cut: number;
  /** Driveline: gearbox output speed (rad/s), torque share 0-1, gear ratio. */
  shaft: number; torque: number; ratio: number;
  /** Loaded tarmac slip per side (-1 for scalar slip only), and its direction (-1 lock, 0 lateral, 1 power). */
  rubL: number; rubR: number; spinL: number; spinR: number;
  speed: number; slipL: number; slipR: number; loose: number; wet: number; contact: number; rough: number;
  /** 0 outside, 1 in the cockpit. */
  inside: number; volume: number;
  /** Speed effects: extra wind, and how closely trees and posts go by on each side, 0-1. */
  gale: number; passL: number; passR: number;
  /** Share of the wheels on dry tarmac, ice and snow, 0-1; the rest is gravel. */
  tar: number; ice: number; snow: number; /** How much the surroundings throw back, 1 = forest. */ echo: number;
}
export const defaultState = (): SoundState => ({ rpm: 1100, load: 0.1, throttle: 0, boost: 0, turbo: 0.1, cut: 0, shaft: 0, torque: 0, ratio: 1, speed: 0, rubL: -1, rubR: -1, spinL: 0, spinR: 0, slipL: 0, slipR: 0, loose: 0.4, wet: 0, contact: 1, rough: 0, inside: 0, volume: 0.8, gale: 0, passL: 0, passR: 0, tar: 0, ice: 0, snow: 0, echo: 1 });
const STATE_KEYS = Object.keys(defaultState()) as (keyof SoundState)[];
export type SoundEvent = { type: 'blowoff'; amount: number };

const TAU = 2 * Math.PI;
/** The engine off the throttle: how strong the pumping is, how much more at high revs, how uneven, how seldom a fat pulse comes (1 = never), and what makes up for the missing highs. */
export const OFF = { base: 0.50, revs: 0.18, uneven: 0.30, rare: 0.93, lift: 0.25 };
/** Road noise. `top`, `wind`: how loud tyres and wind can get, in units of 144 km/h. `slide`: the scrubbing of a sliding tyre. `inside`: how much of it all comes through the floor. */
export const ROAD = { top: 0.75, wind: 1.05, slide: 0.55, outside: 0.92, inside: 0.62 };
/** What makes one engine sound unlike another. */
export interface Voice {
  /** Optional street valvetrain and induction system for builds 70–84. */
  street?: StreetProfile;
  /** Crank angle of each exhaust pulse (0-720), length of each header pipe (m), strength, and how much of the highs it lets through (Hz). */
  order: number[]; pipes: number[]; gain: number[]; dull: number[];
  /** Red line, and rpm at which a rev-dependent sound is at its fullest. */ top: number;
  /** Turbine in the way: 1 smooths the pulses, 0 lets them out bare. */ turbine: number; /** Openness of the exhaust in the highs, and lowest note it carries (Hz). */ open: number; floor: number;
  /** Two echoes in the exhaust (seconds). */ tail: [number, number]; /** Roughness: pitch (Hz) and strength. */ rasp: [number, number]; /** The bark of the exhaust: pitch, its rise with revs, strength. */ bark: [number, number, number];
  /** Intake: pitch of the low note and the roar at idle, their rise with revs, loudness outside and inside. */ intake: { low: [number, number]; roar: [number, number]; out: number; in: number; pulse: number };
  /** Extra air pumped through the exhaust at full revs on overrun, relative to the standard exhaust. */
  overrun?: number;
  /** Secondary intake passages. Centre of the transition (rpm), its half-width and the high-flow resonance (Hz). */
  secondary?: [number, number, number];
  /** Two three-cylinder collectors feeding a pair of turbochargers. The
   * optional changeover is zero for parallel flow, otherwise in rpm. */
  twins?: { changeover: number; inlet: number; spool: number; split: number; vent: number };
  /** Compressor on a belt: turns of its rotors' lobes per turn of the crank, and how loud it whines. */ blower?: [number, number];
  /** Cabin resonances (Hz). */ body: number[]; /** Straight-cut gears against number 17, valve gear likewise. */ gears: number; valves: number; /** Overall level, so that all cars are equally loud. */ level: number;
}
/** Number 17: four cylinders lying flat. One bank has short pipes, the other the long way round under the engine: that is the uneven beat. */
export const BOXER_VOICE: Voice = { order: [0, 180, 360, 540], pipes: [0.34, 0.41, 0.98, 0.83], gain: [1.0, 0.93, 0.59, 0.69], dull: [3200, 2800, 1100, 1400], top: 7000, turbine: 1, open: 1, floor: 55, tail: [0.0112, 0.0047], rasp: [1900, 1], bark: [1050, 0, 1], intake: { low: [120, 95], roar: [430, 460], out: 1, in: 1, pulse: 1 }, body: [72, 138, 235, 480, 940], gears: 1, valves: 1, level: 1 };
/**
 * Number 30: a big four in line. Its cylinders leave the engine in pairs, one pair through a longer pipe, which gives an even beat a hoarse
 * edge. Deep and gruff below 4000, then a hard brassy howl, with four open throttles roaring over it.
 */
export const HOWL_VOICE: Voice = { order: [0, 180, 360, 540], pipes: [0.60, 0.80, 0.61, 0.82], gain: [1.0, 0.80, 0.96, 0.77], dull: [4300, 3300, 4400, 3200], top: 8100, turbine: 0.18, open: 1.12, floor: 62, tail: [0.0104, 0.0043], rasp: [1650, 1.35], bark: [560, 430, 1.55], intake: { low: [130, 120], roar: [330, 560], out: 3.4, in: 2.4, pulse: 2.6 }, body: [84, 160, 270, 520, 980], gears: 0.9, valves: 1.2, level: 0.74 };
/**
 * Number 6: a small four in line, all four pipes equally long and short. Nothing below, nothing uneven, only one clear note that climbs into
 * a piercing scream. (Its gears once whined three times as loud as in the other cars. Their pitch follows the road and not the engine, so it was
 * like a propeller beside the car.)
 */
export const SCREAM_VOICE: Voice = { order: [0, 180, 360, 540], pipes: [0.40, 0.405, 0.398, 0.402], gain: [0.97, 1.0, 0.94, 0.99], dull: [8200, 8000, 8300, 7900], top: 9400, turbine: 0, open: 2.2, floor: 165, tail: [0.0052, 0.0023], rasp: [3900, 1.9], bark: [1650, 1500, 1.7], intake: { low: [300, 260], roar: [980, 1650], out: 2.0, in: 1.7, pulse: 1.7 }, body: [140, 290, 540, 1080, 2050], gears: 0.95, valves: 2.2, level: 0.70 };
const four = [0, 180, 360, 540];
/** Number 41: a big four behind a turbo, all pipes of one length. Slow, round pulses, more chest than voice. */
const ANVIL_VOICE: Voice = { order: four, pipes: [0.62, 0.64, 0.63, 0.65], gain: [1.0, 0.93, 0.98, 0.90], dull: [1900, 1750, 1850, 1700], top: 6800, turbine: 0.72, open: 0.78, floor: 42, tail: [0.0142, 0.0061], rasp: [1250, 0.85], bark: [390, 170, 1.9], intake: { low: [105, 80], roar: [300, 320], out: 0.9, in: 1.0, pulse: 1.1 }, body: [62, 118, 205, 430, 860], gears: 0.9, valves: 0.9, level: 0.62 };
/** Number 33: two litres that breathe through open trumpets. The intake sings louder than the exhaust, a hard hollow vowel over the revs. */
const NAGI_VOICE: Voice = { order: four, pipes: [0.48, 0.56, 0.47, 0.57], gain: [1.0, 0.90, 0.98, 0.88], dull: [5600, 5000, 5700, 4900], top: 8900, turbine: 0, open: 1.45, floor: 105, tail: [0.0076, 0.0031], rasp: [2700, 1.2], bark: [980, 760, 1.2], intake: { low: [190, 200], roar: [640, 1050], out: 4.4, in: 3.0, pulse: 3.2 }, body: [110, 215, 390, 780, 1500], gears: 0.95, valves: 1.7, level: 0.66 };
/** Number 63: six cylinders lying flat, three a side, each side with its own pipe. Two threes that weave into one dense metallic howl. */
const FANG_VOICE: Voice = { order: [0, 120, 240, 360, 480, 600], pipes: [0.58, 0.72, 0.60, 0.74, 0.59, 0.73], gain: [1.0, 0.78, 0.95, 0.76, 0.98, 0.74], dull: [4700, 3500, 4600, 3400, 4800, 3500], top: 8200, turbine: 0.08, open: 1.25, floor: 78, tail: [0.0091, 0.0039], rasp: [2100, 1.5], bark: [700, 640, 1.5], intake: { low: [150, 150], roar: [420, 700], out: 2.6, in: 2.6, pulse: 1.9 }, body: [90, 175, 320, 640, 1240], gears: 1.0, valves: 1.6, level: 0.565 };
/** Number 8: a small engine blown up like a balloon. Thin and nasal without boost, a dry hammering with it. */
const RAGOT_VOICE: Voice = { order: four, pipes: [0.34, 0.62, 0.36, 0.60], gain: [1.0, 0.66, 0.96, 0.62], dull: [4300, 2500, 4200, 2600], top: 7500, turbine: 0.35, open: 1.05, floor: 120, tail: [0.0049, 0.0021], rasp: [2350, 1.2], bark: [1720, 140, 2.1], intake: { low: [170, 130], roar: [560, 520], out: 1.3, in: 1.6, pulse: 1.2 }, body: [100, 205, 350, 700, 1400], gears: 1.05, valves: 1.3, level: 0.7 };
/** Number 12: an even four with a big quiet turbo. Smooth, tight, a rushing growl. */
const NOWAKI_VOICE: Voice = { order: four, pipes: [0.50, 0.52, 0.51, 0.53], gain: [1.0, 0.97, 0.99, 0.96], dull: [2500, 2400, 2450, 2350], top: 7400, turbine: 1, open: 0.92, floor: 74, tail: [0.0079, 0.0031], rasp: [1500, 0.8], bark: [930, 200, 1.4], intake: { low: [135, 110], roar: [480, 430], out: 1.1, in: 1.2, pulse: 1.0 }, body: [80, 152, 262, 540, 1050], gears: 1.05, valves: 1.0, level: 0.69 };
/** Number 2: hardly a silencer, the engine right behind the seats. A deep, torn roar. */
const REV_VOICE: Voice = { order: four, pipes: [0.44, 0.80, 0.46, 0.82], gain: [1.0, 0.62, 0.92, 0.56], dull: [3000, 1700, 2900, 1600], top: 7800, turbine: 0.42, open: 0.95, floor: 46, tail: [0.0122, 0.0052], rasp: [1300, 2.1], bark: [430, 190, 2.0], intake: { low: [125, 115], roar: [380, 520], out: 1.7, in: 2.4, pulse: 1.5 }, body: [74, 146, 250, 505, 990], gears: 1.1, valves: 1.3, level: 0.54 };
/** Number 10: five cylinders through pipes that are anything but equal. The offbeat warble nobody forgets, half a V10. */
const HEULER_VOICE: Voice = { order: [0, 144, 288, 432, 576], pipes: [0.50, 0.78, 0.46, 0.70, 0.60], gain: [1.0, 0.70, 0.96, 0.76, 0.88], dull: [4000, 2600, 4200, 2900, 3400], top: 7900, turbine: 0.38, open: 1.18, floor: 68, tail: [0.0108, 0.0045], rasp: [1900, 1.7], bark: [820, 330, 1.7], intake: { low: [130, 120], roar: [430, 560], out: 1.4, in: 1.5, pulse: 1.4 }, body: [78, 150, 285, 570, 1100], gears: 1.15, valves: 1.2, level: 0.605 };
/** Number 21: short pipes straight up from behind the doors. High, dry, tearing, like cloth. */
const SOLITAIRE_VOICE: Voice = { order: four, pipes: [0.30, 0.33, 0.31, 0.34], gain: [1.0, 0.94, 0.98, 0.93], dull: [6200, 5800, 6100, 5700], top: 7800, turbine: 0.28, open: 1.6, floor: 140, tail: [0.0058, 0.0025], rasp: [3500, 2.2], bark: [1750, 620, 1.8], intake: { low: [200, 150], roar: [720, 640], out: 1.5, in: 2.2, pulse: 1.4 }, body: [118, 240, 430, 880, 1700], gears: 1.25, valves: 1.5, level: 0.675 };
/** Number 3: over everything the whine of the compressor, straight from the crank. Underneath a hoarse four that never catches its breath. */
const KOGARASHI_VOICE: Voice = { order: four, pipes: [0.40, 0.58, 0.42, 0.57], gain: [1.0, 0.88, 0.97, 0.86], dull: [4600, 3300, 4500, 3200], top: 8400, turbine: 0.34, open: 1.28, floor: 100, tail: [0.0085, 0.0037], rasp: [2050, 1.6], bark: [1080, 300, 1.4], intake: { low: [145, 140], roar: [500, 700], out: 1.6, in: 2.0, pulse: 1.5 }, blower: [5.6, 5.5], body: [88, 172, 300, 610, 1180], gears: 1.2, valves: 1.3, level: 0.55 };
/**
 * A V8 fires every 90 degrees of the crank, whatever its crank looks like. What one hears is in which bank: each side has a pipe of its own. On a crank with two planes two shots follow each other on the same
 * side and then none for a while, and that limp is the burble. On a flat one left and right take turns, and it is two fast fours singing together.
 */
const eight = [0, 90, 180, 270, 360, 450, 540, 630], banks = (sides: string, l: number[], r: number[]): number[] => { let a = 0, b = 0; return [...sides].map(s => s === 'L' ? l[a++ % l.length] : r[b++ % r.length]); };
/** Number 38: a V6 with even beats, but one side of the exhaust is longer than the other. A coarse, open snarl on top of a drone. */
const COPPERHEAD_VOICE: Voice = { order: [0, 120, 240, 360, 480, 600], pipes: banks('LRLRLR', [0.62, 0.70, 0.66], [1.00, 1.12, 1.06]), gain: banks('LRLRLR', [1.0, 0.90, 0.96], [0.66, 0.74, 0.60]), dull: banks('LRLRLR', [2900, 2600, 2800], [1700, 1500, 1600]), top: 6300, turbine: 0.24, open: 0.98, floor: 46, tail: [0.0128, 0.0056], rasp: [1380, 1.7], bark: [470, 210, 1.7], intake: { low: [112, 96], roar: [320, 380], out: 1.9, in: 1.7, pulse: 1.9 }, body: [66, 128, 226, 460, 900], gears: 0.85, valves: 1.0, level: 0.58 };
/** Number 57: a crank with two planes. Left, right, left, right, right, left, right, left would be even; this is 1-8-7-2-6-5-4-3, and it rolls like a drum on a cart. */
const SIDEWINDER_VOICE: Voice = { order: eight, pipes: banks('LRLRRLRL', [0.70, 0.74, 0.68, 0.76], [1.16, 1.24, 1.12, 1.20]), gain: banks('LRLRRLRL', [1.0, 0.86, 0.96, 0.90], [0.50, 0.44, 0.52, 0.46]), dull: banks('LRLRRLRL', [2300, 2000, 2200, 2100], [1100, 1000, 1150, 1050]), top: 6500, turbine: 0.16, open: 0.86, floor: 34, tail: [0.0164, 0.0072], rasp: [980, 1.6], bark: [300, 150, 2.2], intake: { low: [92, 76], roar: [270, 300], out: 1.8, in: 1.8, pulse: 2.0 }, body: [54, 104, 188, 390, 780], gears: 0.8, valves: 0.9, level: 0.50 };
/** Number 52: the same angles on a flat crank. Both banks beat evenly against each other, an octave up it is one hard, metallic scream. */
const DIAMONDBACK_VOICE: Voice = { order: eight, pipes: banks('LRLRLRLR', [0.52, 0.54, 0.53, 0.55], [0.60, 0.62, 0.61, 0.63]), gain: banks('LRLRLRLR', [1.0, 0.95, 0.98, 0.93], [0.80, 0.76, 0.82, 0.78]), dull: banks('LRLRLRLR', [5000, 4700, 4900, 4800], [3900, 3700, 3800, 3600]), top: 8250, turbine: 0.05, open: 1.38, floor: 64, tail: [0.0088, 0.0038], rasp: [2300, 1.9], bark: [620, 560, 1.8], intake: { low: [128, 134], roar: [380, 620], out: 2.6, in: 2.4, pulse: 2.2 }, body: [76, 150, 282, 590, 1160], gears: 0.95, valves: 1.4, level: 0.46 };
export const VOICES: Record<string, Voice> = { car17: BOXER_VOICE, car30: HOWL_VOICE, car6: SCREAM_VOICE, car41: ANVIL_VOICE, car33: NAGI_VOICE, car63: FANG_VOICE, car8: RAGOT_VOICE, car12: NOWAKI_VOICE, car2: REV_VOICE, car10: HEULER_VOICE, car21: SOLITAIRE_VOICE, car3: KOGARASHI_VOICE, car38: COPPERHEAD_VOICE, car57: SIDEWINDER_VOICE, car52: DIAMONDBACK_VOICE };
// Short-stroke 16-valve four. Each number is in firing order (1-3-4-2).
// The primaries from 1/4 and 3/2 pair up at slightly different distances.
// The second inlet on each cylinder opens in the middle of the rev range.
const TSURU_VOICE: Voice = {
  order: [0, 180, 360, 540], pipes: [0.652, 0.748, 0.638, 0.773], gain: [1, 0.923, 0.986, 0.913],
  dull: [5900, 5450, 5750, 5380], top: 7600, turbine: 0, open: 1.23, floor: 62,
  tail: [0.0105, 0.0040], rasp: [2260, 1.23], bark: [1060, 245, 0.72],
  intake: { low: [173, 147], roar: [412, 379], out: 1.12, in: 1.46, pulse: 1.58 },
  secondary: [4350, 240, 1110], body: [103, 197, 308, 605, 1210], gears: 0.27, valves: 1.16, level: 0.94,
};
// Six exhaust events every 720 degrees in 1-5-3-6-2-4 order. Alternate
// events go through different three-into-one manifolds. Use the runner
// lengths in firing order, so a change in bank is audible at the outlet.
const ARASHI_VOICE: Voice = {
  order: [0, 120, 240, 360, 480, 600], pipes: [0.47, 0.485, 0.464, 0.486, 0.46, 0.49],
  gain: [1, 0.986, 0.992, 0.976, 0.985, 0.995], dull: [6300, 4860, 5450, 4690, 5730, 5190],
  top: 8000, turbine: 0.90, open: 1.45, floor: 121, tail: [0.0107, 0.00272],
  rasp: [3010, 1.37], bark: [2440, 380, 1.73], body: [102, 190, 310, 730, 1500],
  intake: { low: [234, 162], roar: [682, 660], out: 1.14, in: 1.7, pulse: 1.42 },
  twins: { changeover: 0, inlet: 2360, spool: 8730, split: 1.042, vent: 0.68 },
  gears: 0.74, valves: 1.15, level: 0.558, overrun: 0.29,
};
const HAYATE_VOICE: Voice = {
  order: [0, 120, 240, 360, 480, 600], pipes: [0.51, 0.722, 0.459, 0.755, 0.477, 0.678],
  gain: [1, 0.82, 0.966, 0.793, 0.995, 0.845], dull: [3850, 3050, 3900, 2850, 4080, 3260],
  top: 6800, turbine: 0.89, open: 0.94, floor: 52, tail: [0.01285, 0.00565],
  rasp: [1650, 0.94], bark: [710, 128, 1.43], body: [72, 131, 259, 482, 810],
  intake: { low: [119, 111], roar: [342, 370], out: 1.42, in: 1.32, pulse: 1.23 },
  twins: { changeover: 4000, inlet: 1180, spool: 6920, split: 0.934, vent: 1.16 },
  gears: 0.39, valves: 0.84, level: 0.601,
};
Object.assign(VOICES, {
  car86: TSURU_VOICE, car87: ARASHI_VOICE, car88: HAYATE_VOICE,
  ...streetVoices,
});
class Rand { s = 22222; next(): number { this.s = (Math.imul(this.s, 1664525) + 1013904223) | 0; return this.s / 2147483648; } }
/** One-pole low-pass. */
class LP { y = 0; a = 0; constructor(sr: number, f: number) { this.set(sr, f); } set(sr: number, f: number): void { this.a = 1 - Math.exp(-TAU * Math.min(f, sr * 0.45) / sr); } run(x: number): number { return this.y += this.a * (x - this.y); } }
/** State-variable filter: band output normalised to unit gain at the centre. */
class SVF {
  a = 0; b = 0; g = 0; k = 0; d = 0; lo = 0; constructor(sr: number, f: number, q: number) { this.set(sr, f, q); }
  set(sr: number, f: number, q: number): void { this.g = Math.tan(Math.PI * Math.min(f, sr * 0.45) / sr); this.k = 1 / q; this.d = 1 / (1 + this.g * (this.g + this.k)); }
  band(x: number): number { const h = (x - this.a * (this.g + this.k) - this.b) * this.d, v = this.g * h + this.a; this.a = this.g * h + v; this.lo = this.g * v + this.b; this.b = this.g * v + this.lo; return v * this.k; }
}
class Delay { buf: Float32Array; i = 0; mask: number; constructor(n: number) { let m = 1; while (m < n + 4) m *= 2; this.buf = new Float32Array(m); this.mask = m - 1; } push(x: number): void { this.i = (this.i + 1) & this.mask; this.buf[this.i] = x; } read(d: number): number { const f = d | 0, t = d - f, a = this.buf[(this.i - f) & this.mask], b = this.buf[(this.i - f - 1) & this.mask]; return a + (b - a) * t; } }
/** A struck panel: a few decaying resonances. */
class Modes { private r: { a: number; b: number; g: number; y1: number; y2: number }[]; constructor(sr: number, m: [number, number, number][]) { this.r = m.map(([f, t, g]) => { const r = Math.exp(-1 / (t * sr)); return { a: 2 * r * Math.cos(TAU * f / sr), b: -r * r, g: g * Math.sin(TAU * f / sr), y1: 0, y2: 0 }; }); } run(x: number): number { let o = 0; for (const q of this.r) { const y = q.a * q.y1 + q.b * q.y2 + x * q.g; q.y2 = q.y1; q.y1 = y; o += y; } return o; } }

/**
 * Keeps peaks below a ceiling without anyone hearing it work. The sound waits 4 ms, so the gain can go down smoothly before a peak arrives
 * instead of jumping at it, which roughened every loud noise at high speed. Afterwards it comes back slowly.
 */
export class Limiter {
  /** Gain right now, 1 = untouched. */ gain = 1; private n: number; private l: Float32Array; private r: Float32Array; private i = 0; private need: Float32Array; private at: Int32Array; private head = 0; private tail = 0; private t = 0; private box: Float32Array; private sum: number; private slow = 1; private back: number;
  constructor(sr: number, private ceiling: number, ahead = 0.004, release = 0.25) { const n = this.n = Math.round(sr * ahead); this.l = new Float32Array(n); this.r = new Float32Array(n); this.need = new Float32Array(n + 2); this.at = new Int32Array(n + 2); this.box = new Float32Array(n).fill(1); this.sum = n; this.back = 1 / (sr * release); }
  /** Reads and writes sample `k` of both sides. */
  run(L: Float32Array, R: Float32Array, k: number): void {
    const n = this.n, m = n + 2, a = L[k], b = R[k], pk = Math.max(Math.abs(a), Math.abs(b)), g = pk > this.ceiling ? this.ceiling / pk : 1, t = this.t++;
    // Smallest gain wanted by anything that is still on its way: a queue with rising values
    let tail = this.tail;
    while (tail !== this.head) {
      const prev = tail === 0 ? m - 1 : tail - 1;
      if (!(this.need[prev] >= g)) break;
      tail = prev;
    }
    this.need[tail] = g; this.at[tail] = t; this.tail = tail + 1 === m ? 0 : tail + 1;
    if (this.at[this.head] <= t - n) this.head = this.head + 1 === m ? 0 : this.head + 1;
    const low = this.need[this.head]; this.slow = low < this.slow ? low : this.slow + (low - this.slow) * this.back; const i = this.i; this.sum += this.slow - this.box[i]; this.box[i] = this.slow; this.gain = Math.min(1, this.sum / n);
    L[k] = this.l[i] * this.gain; R[k] = this.r[i] * this.gain; this.l[i] = a; this.r[i] = b; this.i = i + 1 === n ? 0 : i + 1; if (i === 0) { let q = 0; for (let j = 0; j < n; j++) q += this.box[j]; this.sum = q; } // no drift
  }
}

/**
 * The last stop before the speakers: the car and the music come in side by side and leave as one sound that never exceeds the ceiling. At usual levels it adds
 * them up and nothing else. Music that has been turned up a lot gets room in two slow steps, or the limiter would dip the engine with every bass drum:
 * the car steps back by as much as the music is above LOUD, 4 dB at most, and if single beats still go over the top, everything together is turned down a little.
 */
export class Master {
  /** Gains right now, 1 = untouched. */ car = 1; all = 1; /** How much of its step back the car takes, 0-1: all of it at speed, none while it stands in the garage or at the start line, where it is what the player listens to. */ yields = 1; private limiter: Limiter; private power = 0; private tops = new Float32Array(4); private at = 0; private music: number; private down: number; private up: number;
  /** Effective level of the music from which the car makes room, and the ceiling for everything. */ static readonly LOUD = 0.095; static readonly TOP = 0.96;
  constructor(private sr: number, block = 128) { const near = (sec: number) => 1 - Math.exp(-block / (sr * sec)); this.limiter = new Limiter(sr, Master.TOP, 0.004, 0.4); this.music = near(1.2); this.down = near(0.4); this.up = near(3); }
  /** What the limiter does right now, 1 = nothing. */ get lim(): number { return this.limiter.gain; }
  /** One block. An input that is missing is silent, one with a single channel goes to both sides. */
  mix(car: Float32Array[], music: Float32Array[], L: Float32Array, R: Float32Array): void {
    const n = L.length, a = car[0], b = car[1] ?? a, c = music[0], d = music[1] ?? c, T = this.tops; let e = 0; if (c) for (let i = 0; i < n; i++) e += c[i] * c[i] + d[i] * d[i]; this.power += (e / (2 * n) - this.power) * this.music;
    // A level that was reached in each of the last three half seconds: beats count, a single crash is left to the limiter
    const beat = Math.min(T[1], T[2], T[3]), g0 = this.car, a0 = this.all, room = 1 - this.yields * (1 - Math.max(0.63, Math.min(1, Master.LOUD / Math.sqrt(this.power + 1e-9)))), low = beat > Master.TOP ? Master.TOP / beat : 1; this.car += (room - g0) * this.down; this.all += (low - a0) * (low < a0 ? this.down : this.up);
    for (let i = 0; i < n; i++) { const t = i / n, g = g0 + (this.car - g0) * t, k = a0 + (this.all - a0) * t, l = (a ? a[i] * g : 0) + (c ? c[i] : 0), r = (b ? b[i] * g : 0) + (d ? d[i] : 0), pk = Math.max(Math.abs(l), Math.abs(r)); if (pk > T[0]) T[0] = pk; L[i] = l * k; R[i] = r * k; this.limiter.run(L, R, i); }
    if ((this.at += n) >= this.sr / 2) { this.at = 0; T.copyWithin(1, 0); T[0] = 0; }
  }
}

interface Cylinder { right: boolean; phase: number; delay: number; gain: number; age: number; amp: number; rise: number; fall: number; line: Delay; lp: LP; jitter: number }

/** Normalised shaft speed of the second turbo. The sequential exhaust
 * bypass starts opening before changeover. On lift the shaft can coast
 * even if the engine is still fast enough to hold the bypass open. */
export function secondarySpool(speed: number, turbo: number, rpm: number, changeover: number, seconds: number): number {
  const t = Math.max(0, Math.min(1, (rpm - changeover + 510) / 800));
  const target = changeover ? turbo * t * t * (3 - 2 * t) : turbo;
  const tau = changeover ? (target > speed ? 0.095 : 0.165) : 0.042;
  return speed + (target - speed) * (1 - Math.exp(-seconds / tau));
}

export class CarSynth {
  /** Set to 0 to measure how loud the wind is. */
  windLevel = 1;
  s = defaultState(); private t = defaultState(); private rnd = new Rand(); private crank = 0; private cyl: Cylinder[]; private pipe: Delay; private pipe2: Delay; private pLP: LP; private p2LP: LP; private turboLP: LP; private out: LP; private outHP: LP; private body: SVF[]; private flowBP: SVF; private raspBP: SVF; private intakeA: SVF; private intakeB: SVF; private mechBP: SVF; private inLP: LP; private inLP2: LP; private bark: SVF;
  private bo = 0; private boPhase = 0; private boBP: SVF; private wp1 = 0; private wp2 = 0; private wnBP: SVF; private wnLow: SVF; private wander = 0; private boHi: SVF; private boAge = 0; private boSize = 0; private air2 = new Rand(); private gp = 0; private dp = 0; private lobe = 0; private gearLP: LP;
  private roll: { lo: SVF; mid: SVF; hi: SVF; scrub: SVF; pan: Modes; tick: SVF; hit: number; crunch: number; lp: LP; hum: SVF; whine: SVF; cry: SVF; hiss: SVF; scratch: SVF; press: SVF; grain: LP; grip: number; ring: SVF; grit: SVF; patch: number; sway: number; brake: number; drive: number; crush: number }[]; private wind: LP; private wind2: SVF; private air = new Rand(); private rushL: SVF; private rushR: SVF; private gust = 0; private gustTo = 0; private tail: Delay[]; /** Samples until the trees answer, for each of the four echoes. */ private away: number[]; private tailLP: LP[]; private hush = 0; private dcL = 0; private dcR = 0; private dxL = 0; private dxR = 0; private limiter: Limiter; private idleHunt = 0; /** What the limiter does right now, 1 = nothing. */ get lim(): number { return this.limiter.gain; }

  constructor(readonly sr: number, private v: Voice = BOXER_VOICE) {
    this.limiter = new Limiter(sr, 0.72); const v0 = v;
    this.cyl = this.cylinders(v0);
    this.compressor = new SVF(sr, 3700, 9); this.throat = new SVF(sr, 1420, 1.6);
    this.plenum = new SVF(sr, 415, 3.8); this.trumpet = new SVF(sr, 1830, 2.4);
    this.streetMotor(v0);
    this.pipe = new Delay(sr * 0.05); this.pipe2 = new Delay(sr * 0.05); this.pLP = new LP(sr, 1500); this.p2LP = new LP(sr, 2400); this.turboLP = new LP(sr, 1500); this.out = new LP(sr, 5200); this.outHP = new LP(sr, v0.floor);
    this.body = [2.4, 3.0, 3.2, 2.0, 1.6].map((q, i) => new SVF(sr, v0.body[i], q)); this.flowBP = new SVF(sr, 900, 0.7); this.raspBP = new SVF(sr, 2700, 0.9); this.intakeA = new SVF(sr, 165, 2.2); this.intakeB = new SVF(sr, 620, 1.1); this.mechBP = new SVF(sr, 3400, 1.2); this.inLP = new LP(sr, 900); this.inLP2 = new LP(sr, 1500); this.bark = new SVF(sr, 1050, 0.9);
    this.boBP = new SVF(sr, 1900, 0.9); this.wnBP = new SVF(sr, 7000, 9); this.wnLow = new SVF(sr, 3500, 7); this.boHi = new SVF(sr, 6000, 0.7); this.air2.s = 4242; this.gearLP = new LP(sr, 3800);
    // Stones against the floor: short and dry. Long ringing here sounds like someone hitting a bucket, most of all off the throttle
    const pan = (k: number): [number, number, number][] => [[172 * k, 0.0085, 0.8], [318 * k, 0.0065, 0.7], [540 * k, 0.0050, 0.6], [910 * k, 0.0040, 0.5], [1650 * k, 0.0030, 0.4]];
    this.roll = [1, 1.09].map(k => ({ lo: new SVF(sr, 105 * k, 0.8), mid: new SVF(sr, 760 * k, 0.6), hi: new SVF(sr, 3100 * k, 0.7), scrub: new SVF(sr, 520 * k, 0.9), pan: new Modes(sr, pan(k)), tick: new SVF(sr, 4300 * k, 1.4), hit: 0, crunch: 0, lp: new LP(sr, 6500), hum: new SVF(sr, 240, 0.8), whine: new SVF(sr, 330, 7), cry: new SVF(sr, 900, 9), hiss: new SVF(sr, 5200, 0.6), scratch: new SVF(sr, 2600, 1.1), press: new SVF(sr, 520, 0.7), grain: new LP(sr, 1500), grip: 0, ring: new SVF(sr, 1530, 7), grit: new SVF(sr, 420, 2), patch: 0, sway: 0, brake: 0, drive: 0, crush: 0 }));
    this.air.s = 777; this.rushL = new SVF(sr, 600, 0.8); this.rushR = new SVF(sr, 600, 0.8); this.wind = new LP(sr, 420); this.wind2 = new SVF(sr, 1100, 0.5);
    this.away = [1511, 1867, 2293, 2777].map(n => Math.round(n * sr / 48000)); this.tail = this.away.map(n => new Delay(n + 8)); this.tailLP = this.tail.map((_, i) => new LP(sr, 2600 - i * 300));
  }
  // The inlet and the tailpipe radiate from opposite ends of the car.
  // Second shaft and compressor of the twin-turbo sixes.
  private spool2 = 0;
  private compressor: SVF;
  private throat: SVF;
  // The small four's resonant airbox has a fixed frequency and bandwidth.
  private plenum: SVF;
  private trumpet: SVF;
  private valves?: ValveTrain;
  private collectors?: { line: Delay; delay: number; bleed: number; farGain: number };
  private streetMotor(v: Voice, waves?: Float32Array<ArrayBuffer>): void {
    if (this.valves || v.street) {
      this.bo = this.boAge = this.boPhase = this.boSize = 0;
      const inlet = v.street?.inlet;
      this.plenum.set(this.sr, inlet?.[0] ?? 415, inlet ? 3.2 : 3.8);
      this.trumpet.set(this.sr, inlet?.[1] ?? 1830, inlet ? 2.45 : 2.4);
    }
    this.valves = v.street ? new ValveTrain(v.street, v.top, waves) : undefined;
    const m = v.street?.manifold;
    this.collectors = m ? { line: new Delay(this.sr * 0.003), delay: this.sr * m.extra / 520, bleed: m.bleed, farGain: m.farGain ?? 1 } : undefined;
  }
  private cylinders(v: Voice): Cylinder[] { return v.order.map((o, i) => ({ right: v.street?.manifold?.banks[i] === 'R', phase: o / 720, delay: v.pipes[i] / 520 * this.sr, gain: v.gain[i], age: 1e9, amp: 0, rise: 1, fall: 1, line: new Delay(this.sr * 0.01), lp: new LP(this.sr, v.dull[i]), jitter: 0 })); }
  /** Another car. */
  voice(v: Voice, waves?: Float32Array<ArrayBuffer>): void {
    if (v === this.v) return;
    this.v = v;
    this.spool2 = 0;
    this.streetMotor(v, waves);
    this.compressor.a = this.compressor.b = this.throat.a = this.throat.b = 0;
    this.plenum.a = this.plenum.b = this.trumpet.a = this.trumpet.b = 0; this.cyl = this.cylinders(v); this.outHP.set(this.sr, v.floor); [2.4, 3.0, 3.2, 2.0, 1.6].forEach((q, i) => this.body[i].set(this.sr, v.body[i], q)); }
  set(s: Partial<SoundState>): void {
    Object.assign(this.t, s);
    // Standalone synth clients can supply scalar slip without axle telemetry.
    if (s.slipL !== undefined && (s.rubL ?? -1) < 0) this.t.rubL = Math.max(0, Math.min(1, (s.slipL - 1.3) / 6));
    if (s.slipR !== undefined && (s.rubR ?? -1) < 0) this.t.rubR = Math.max(0, Math.min(1, (s.slipR - 1.3) / 6));
  }
  event(e: SoundEvent): void { this.bo = this.boSize = Math.max(this.bo, e.amount); this.boPhase = this.boAge = 0; }

  // Keep the irregular ignition and pressure-release events separate
  // from the continuous loop so a new cut or vent needn't recompile it.
  private openValve(c: Cylinder, rpm: number, dph: number, fire: number, lowRev: number,
                    load: number, off: number, pressure: number, noise: number): void {
    const { rnd, sr, valves } = this, cut = this.s.cut;
    const miss = cut && (cut >= 1 || Math.abs(rnd.next()) < cut) ? 0.05 : 1;
    const uneven = (this.v.secondary ? 0.135 : 0.07) + 0.22 * lowRev + OFF.uneven * off;
    c.age = 0;
    c.amp = c.gain * miss * fire * (1 + rnd.next() * uneven) * (off > 0.3 && !cut && rnd.next() > OFF.rare ? 1.7 : 1);
    const deg = 1 / (rpm * 6) * sr;
    c.rise = Math.max(3, deg * (13 - 7 * Math.min(1, load)));
    c.fall = deg * 27 + sr * 0.00038;
    c.jitter = rnd.next() * (0.7 + 3 * lowRev) * 0.004 / Math.max(1e-7, dph) * 0.02;
    if (valves) {
      // Long cams make low-speed filling uneven while preserving crank order.
      c.amp *= pressure * (1 + valves.overlap * (0.53 * Math.sin(TAU * c.phase) + noise * 0.71));
      c.rise *= 1 + valves.overlap * 0.4;
    }
  }

  private vent(i: number): number {
    const p = this.bo, sr = this.sr, build = this.v.street, turbo = build?.turbo;
    this.boAge += 1 / sr;
    const noise = this.air2.next(), open = Math.min(1, this.boAge / 0.006);
    if ((i & 31) === 0) {
      this.boBP.set(sr, turbo ? turbo.vent * (0.36 + 0.64 * p) : 1500 + 3600 * p, 0.55);
      this.boHi.set(sr, 4200 + 4300 * p, 0.7);
    }
    this.boPhase += (15 + 13 * p) / sr;
    const flutter = this.boSize < 0.5 ? 0.30 + 0.70 * Math.max(0, Math.sin(TAU * this.boPhase + 1.2)) ** 0.7 : 1;
    const blow = (this.boBP.band(noise) + this.boHi.band(noise) * 0.62) * open * p * flutter;
    const decay = turbo ? turbo.decay * (0.63 + 0.37 * this.boSize) : 0.10 + 0.13 * this.boSize;
    this.bo -= (this.bo + 0.05) / (sr * decay);
    return build && turbo ? blow * (0.3 + 0.81 * build.release) : blow;
  }

  render(L: Float32Array, R: Float32Array, n = L.length): void {
    // Turned down completely, in the menus and in a pause: once the last of it has died away nothing is worked out until somebody listens again
    if (this.t.volume === 0 && this.s.volume < 1e-5) { if ((this.hush += n) > this.sr * 0.2) { L.fill(0, 0, n); R.fill(0, 0, n); Object.assign(this.s, this.t); this.bo = 0; return; } } else this.hush = 0;
    const s = this.s, t = this.t, sr = this.sr, rnd = this.rnd, V = this.v, I = V.intake, k = 1 - Math.exp(-n / sr / 0.018), kf = 1 - Math.exp(-n / sr / 0.010); const rpm0 = s.rpm;
    for (const q of STATE_KEYS) s[q] += (t[q] - s[q]) * (q === 'rpm' ? kf : k); s.cut = t.cut;
    // Combustion never repeats exactly; idle hunts a little
    this.idleHunt += (rnd.next() - this.idleHunt) * 0.05; const lowRev = Math.max(0, 1 - (s.rpm - 900) / 1800), load = Math.max(0, Math.min(1.15, s.load)), rev = s.rpm / V.top, ins = s.inside,
      // Off the throttle there is no fire, but the pistons still pump air: a duller, deeper and uneven burble. In a recording of a real Impreza WRX
      // the sound falls by only 2 to 4 dB while the revs drop
      off = Math.max(0, 1 - load / 0.30), pump = (OFF.base + OFF.revs * rev) * (1 + (V.overrun ?? 0) * off * rev) * Math.min(1, 0.35 + Math.max(0, s.rpm - 1000) / 2600 * 7000 / V.top), fire = 0.12 + 0.88 * load + pump * Math.max(0, 1 - load) ** 1.5;
    this.turboLP.set(sr, 520 + 2300 * load + (1500 - 500 * off) * rev); this.out.set(sr, (1500 - 500 * off + 5200 * load + (2400 - 1100 * off) * rev) * V.open); this.flowBP.set(sr, 520 + 1100 * rev, 0.7); this.raspBP.set(sr, V.rasp[0] + V.rasp[0] * 0.895 * rev, 0.9); this.intakeA.set(sr, I.low[0] + I.low[1] * rev, 2.2); this.intakeB.set(sr, I.roar[0] + I.roar[1] * rev, 1.0); if (V.bark[1]) this.bark.set(sr, V.bark[0] + V.bark[1] * rev, 0.9);
    const valves = this.valves, routed = this.collectors, boost = V.street?.turbo;
    const line = routed?.line, delay = routed?.delay ?? 0, bleed = routed?.bleed ?? 0;
    const farGain = routed?.farGain ?? 1, twinVent = V.twins?.vent ?? 1;
    const fan = V.street?.fan, detailGain = 0.82 + 0.54 * ins;
    // More air through the compressor brings out the intake edge under boost.
    const demand = load * (0.29 + 0.71 * s.throttle) * (boost ? 1 + 0.18 * Math.min(1.6, Math.max(0, s.boost)) : 1);
    // Part throttle reduces the pressure pulse even while the engine is
    // spinning freely. Leave pumping on a closed throttle intact.
    const pressure = valves ? 1 - (0.3 + valves.profile.lope) * Math.min(0.7, 1 - s.throttle) * Math.min(1, load * 3) : 1;
    let shaft = s.turbo;
    if (valves) {
      valves.update(s.rpm, load, s.throttle, s.turbo, n / sr);
      // A conversion has no factory compressor model. Use actual turbo speed
      // from the engine instead of the dormant valve-train shaft.
      if (boost) shaft = valves.shaft;
    }
    // Crossfade the second runner as the changeover valves open. Pulses
    // are phase-locked to the crank. Only an open throttle excites the roar.
    const inlet = V.secondary;
    let induction = 0;
    if (inlet) {
      const t = Math.max(0, Math.min(1, (s.rpm - inlet[0] + inlet[1]) / (2 * inlet[1])));
      induction = t * t * (3 - 2 * t) * Math.max(0, Math.min(1, s.throttle)) * load;
      this.intakeB.set(sr, I.roar[0] + I.roar[1] * rev + induction * (inlet[2] - I.roar[0] - I.roar[1] * rev), 1.5 + induction);
    }
    // A sequential system pre-spools the second wheel before the bypass
    // opens. Its whistle can lag the throttle through an upshift. The two
    // parallel turbines track together with slightly different blade rates.
    const twins = V.twins;
    let secondary = 0;
    if (twins) {
      const charge = Math.min(1, Math.max(0, s.boost / 1.2));
      this.spool2 = secondarySpool(this.spool2, shaft, s.rpm, twins.changeover, n / sr);
      secondary = this.spool2 * (0.32 + 0.68 * charge);
      this.compressor.set(sr, 1800 + twins.spool * this.spool2 * twins.split, 8);
      this.throat.set(sr, twins.inlet * (0.85 + 0.18 * rev), 1.9);
    }
    // Tyres and wind get louder up to about 120 km/h and then hardly any more: beyond that they used to drown the engine, sliding at 200 km/h by 5 dB
    // outside and 8 dB inside. What still tells of speed is their pitch
    const sp = s.speed, spN = Math.min(1.4, sp / 40), ride = spN / Math.cbrt(1 + (spN / ROAD.top) ** 3), blast = spN / Math.sqrt(Math.sqrt(1 + (spN / ROAD.wind) ** 4)), con = s.contact, whistle = (twins ? 1800 : 2500) + (boost?.peak ?? twins?.spool ?? 8300) * Math.min(1.05, shaft), wAmp = Math.max(0, shaft - 0.16) ** 1.5 * (0.30 + 0.70 * load) * 0.050 * (V.street?.spool || 1); this.wnBP.set(sr, whistle, 11); this.wnLow.set(sr, whistle * 0.5, 7); this.wander += (rnd.next() * 0.016 - this.wander) * 0.12;
    const mesh = Math.abs(s.shaft) * 19 / TAU, diff = Math.abs(s.shaft) * 9 / TAU, gAmp = Math.min(1, Math.abs(s.shaft) / 120) * (0.25 + 0.75 * Math.min(1, Math.abs(s.torque))) * (s.ratio > 2.8 ? 1.5 : 1), hitRate = con * s.loose * (0.4 + 1.6 * ride) * ride * 46 / sr, crunchRate = con * (0.25 + s.loose) * ride * 1040 / sr;
    const dryness = 1 - 0.75 * s.wet; this.wind.set(sr, 160 + 520 * spN);
    // Air: own noise source, so that everything else sounds exactly the same with and without it
    const flow = s.gale + s.passL + s.passR > 1e-4 ? 1 : 0; if (flow) { if (this.air.next() > 0.93) this.gustTo = this.air.next() * 0.35; this.gust += (this.gustTo - this.gust) * 0.03; this.rushL.set(sr, 330 + 1000 * s.passL, 0.75); this.rushR.set(sr, 330 + 1000 * s.passR, 0.75); }
    // Other ground than gravel. Tarmac: a deep hum and the tread blocks singing at the pitch of the wheel, a cry when it slides. Ice: hardly
    // anything, a hiss and a scratch. Snow: creaking and pressing, all highs swallowed
    const winter = s.tar + s.ice + s.snow > 0.004, gravel = Math.max(0, 1 - s.tar - s.ice - s.snow * 0.92), tread = 40 + sp * 10.5;
    // Controls are smoothed once per audio block. Keep those coefficients outside
    // the sample loop, preserving the order of the filter and random updates.
    if (winter) for (let q = 0; q < 2; q++) {
      const z = this.roll[q], k = q ? 1.05 : 1, slip = q ? s.slipR : s.slipL;
      const spin = q ? s.spinR : s.spinL, rubber = q ? s.rubR : s.rubL;
      z.drive = Math.max(0, spin);
      z.brake = Math.max(0, -spin);
      // A loaded patch grips, breaks loose and grips again. Excite two
      // independent tyre modes with road grain. The rotating tread sings
      // higher than a locked contact patch dragging across the road.
      z.sway += (rnd.next() * 0.13 - z.sway) * 0.14;
      const pitch = (825 + 205 * z.drive - 188 * z.brake + Math.min(130, slip * 8)) * k * (1 + z.sway);
      z.grip = Math.min(1, s.tar * 4) * Math.min(1, con * 4) * Math.max(0, rubber) ** 1.25;
      z.hum.set(sr, (130 + 5.5 * sp) * k, 0.8); z.whine.set(sr, tread * k, 9);
      z.cry.set(sr, pitch, 28 + 14 * z.drive - 11 * z.brake);
      z.ring.set(sr, (1470 + 300 * z.drive - 225 * z.brake) * k * (1 - z.sway), 16 + 6 * z.drive);
      z.grit.set(sr, (340 + 4 * sp) * k, 1.5);
      z.press.set(sr, 420 + 7 * sp + 40 * slip, 0.8);
    }
    const beltRevs = V.blower ? Math.min(1, 0.12 + rev) ** 1.2 : 0;
    for (let i = 0; i < n; i++) {
      const rpm = rpm0 + (s.rpm - rpm0) * i / n, w = rnd.next(), dph = rpm / 120 / sr; let ph = this.crank + dph; if (ph >= 1) ph -= 1; const last = this.crank; this.crank = ph;
      // ---- Exhaust pulses ----
      let ex = 0, right = 0, flow = 0, inEv = 0;
      for (let j = 0; j < this.cyl.length; j++) {
        const c = this.cyl[j]; let p = c.phase + c.jitter * dph; if (p >= 1) p -= 1; else if (p < 0) p += 1;
        if (last <= ph ? (p > last && p <= ph) : (p > last || p <= ph)) { // exhaust valve opens
          this.openValve(c, rpm, dph, fire, lowRev, load, off, pressure, w);
        }
        let v = 0; if (c.age < c.rise + c.fall * 7) { const a = c.age++; v = a < c.rise ? 0.5 - 0.5 * Math.cos(Math.PI * a / c.rise) : Math.exp(-(a - c.rise) / c.fall) * (1 - 0.35 * Math.sin(Math.min(3, (a - c.rise) / c.fall))); v *= c.amp; flow += v; if (a < c.rise * 2) inEv += c.amp; }
        c.line.push(v);
        const pulse = c.lp.run(c.line.read(c.delay));
        if (c.right) right += pulse;
        else ex += pulse;
      }
      if (line) {
        // Each collector saturates before the crossover. Adjacent firings
        // in one bank hit the same pressure column. The far outlet arrives
        // later, with some of both paths arriving via the balance pipe.
        const left = Math.tanh(ex * 1.22), far = Math.tanh(right * 1.22);
        line.push(far);
        ex = left + line.read(delay) * farGain * (1 - bleed) + far * bleed;
      }
      let x = this.turboLP.run(ex) * 0.75 * V.turbine + ex * (1 - 0.75 * V.turbine); // the turbine smooths the pulses
      x += this.flowBP.band(w) * flow * (0.30 + 0.75 * load); // turbulent gas, loudest inside each pulse
      // Exhaust pipe: waves run to the open end, flip and come back
      const d1 = sr * V.tail[0], d2 = sr * V.tail[1], back = this.pLP.run(this.pipe.read(d1)), mid = this.p2LP.run(this.pipe2.read(d2)); const inp = x - 0.52 * back - 0.22 * mid; this.pipe.push(inp); this.pipe2.push(inp + 0.2 * back); let e = inp + back * 0.30;
      e = Math.tanh(e * (0.95 + 0.85 * load)) * 0.80; const hp = e - this.outHP.run(e); e = this.out.run(hp); const rasp = this.raspBP.band(hp * hp * Math.sign(hp)) * (0.18 + 0.85 * load * rev) * V.rasp[1];
      const cab = this.body[0].band(e) * 1.15 + this.body[1].band(e) * 0.95 + this.body[2].band(e) * 0.62 + this.body[3].band(e) * 0.46 + this.body[4].band(e) * 0.62;
      // ---- Intake, valve gear, turbo ----
      let intake = (this.intakeA.band(inEv * 0.5 * I.pulse + w * 0.25) * 0.9 + this.intakeB.band(w * (0.3 + inEv) + inEv * (0.35 * (I.pulse - 1) + 1.12 * induction)) * (0.9 + 0.45 * induction)) * (0.10 + 0.90 * load + 0.22 * off) * (0.25 + 0.75 * rev); const mech = this.mechBP.band(w * (0.35 + 1.4 * inEv)) * (0.030 + 0.075 * rev) * V.valves;
      if (inlet && !valves) {
        const mouth = this.plenum.band(inEv + 0.42 * flow * w);
        const edge = this.trumpet.band(w * (0.32 + flow) + inEv * 0.26);
        intake += (mouth * 1.52 + edge * (0.28 + 0.87 * induction)) * load * (0.46 + 0.86 * rev);
      }
      if (valves) {
        const air = this.plenum.band(inEv + 0.5 * w * flow);
        const lip = this.trumpet.band(0.31 * inEv + (0.16 + flow) * w);
        intake += demand * (air * 1.24 + lip * (0.39 + 1.51 * induction)) * (0.45 + rev);
        intake *= valves.breathing;
      }
      if (twins) {
        const opened = load * (0.28 + 0.72 * s.throttle);
        const path = this.throat.band(flow * w + inEv * 0.68);
        intake += path * opened * (twins.changeover ? 0.36 + secondary * 0.78 : 1.12);
      }
      // The whistle is mostly rushing air at the pitch of the shaft, with a thin unsteady tone inside, not a clean sine
      const wf = whistle * (1 + this.wander); this.wp1 += wf / sr; if (this.wp1 > 1) this.wp1 -= 1; this.wp2 += wf * 0.5 / sr; if (this.wp2 > 1) this.wp2 -= 1; let blow = 0; const tb = wAmp <= 0 ? 0 : (Math.sin(TAU * this.wp1) * 0.26 + Math.sin(TAU * this.wp2) * 0.12 + this.wnBP.band(w) * 2.9 + this.wnLow.band(w) * 0.9) * wAmp;
      if (this.bo > 0.004) blow = this.vent(i);
      if (twins) {
        blow *= twinVent;
        blow += this.compressor.band(w) * secondary * (0.024 + 0.072 * load);
      }
      // Compressor: its lobes chop the air in step with the crank, so it sings at a fixed interval above the engine
      let belt = 0; if (V.blower) { this.lobe += rpm / 60 * V.blower[0] / sr; if (this.lobe > 1) this.lobe -= 1; const p = TAU * this.lobe; belt = (Math.sin(p + 0.5 * Math.sin(p * 0.5)) * 0.42 + Math.sin(2 * p + 0.7) * 0.40 + Math.sin(3 * p) * 0.17 + Math.sin(4 * p + 1.1) * 0.10 + w * 0.05) * V.blower[1] * (0.35 + 0.65 * load) * beltRevs * (1 - 0.35 * Math.min(1, s.turbo)); }
      // ---- Straight-cut gears ----
      this.gp += mesh / sr; if (this.gp > 1) this.gp -= 1; this.dp += diff / sr; if (this.dp > 1) this.dp -= 1; const g1 = Math.sin(TAU * this.gp + 0.35 * Math.sin(TAU * this.dp)), gear = this.gearLP.run((g1 * 0.55 + Math.sin(TAU * 2 * this.gp + 0.6) * 0.30 + Math.sin(TAU * 3 * this.gp) * 0.13 + Math.sin(TAU * this.dp) * 0.35) * gAmp);
      // ---- Road: rolling roar, crunch, stones against the floor ----
      let rl = 0, rr = 0;
      for (let q = 0; q < 2; q++) {
        const z = this.roll[q], slip = q ? s.slipR : s.slipL, wn = rnd.next(), sl = Math.min(1.2, slip / 9); if (Math.abs(rnd.next()) < crunchRate + sl * 0.05) z.crunch = rnd.next() * (0.5 + 0.5 * Math.abs(rnd.next())); z.crunch *= 0.80; if (Math.abs(rnd.next()) < hitRate * (1 + 1.9 * sl)) z.hit = (0.12 + 0.88 * Math.abs(rnd.next()) ** 3) * Math.sign(wn) * (0.35 + 0.65 * ride);
        const h = z.hit; z.hit = 0; const lo = z.lo.band(wn) * ride * (0.9 + 1.2 * s.rough) * con, md = z.mid.band(z.crunch * 1.6 + wn * 0.22) * (0.16 + 0.9 * ride) * Math.min(1, sp / 3) * con, hi = z.hi.band(z.crunch) * ride * dryness * con, sc = z.scrub.band(wn * 0.7 + z.crunch) * sl * ROAD.slide * con * (0.55 + 0.45 * s.loose), pan = z.pan.run(h * 5.2), tick = z.tick.band(h * 9) * dryness;
        const out = (lo * (0.50 + 0.75 * ins) + md * (0.60 - 0.22 * ins) + hi * (0.55 - 0.35 * ins) + sc * 0.95 + pan * (0.085 + 0.09 * ins) + tick * (0.40 + 0.25 * ins)) * (ROAD.outside + (ROAD.inside - ROAD.outside) * ins); let all = out * gravel;
        if (winter) {
          const wn2 = rnd.next();
          // Under hard braking the broad scrape dominates. A spinning
          // tyre has a tighter squeal, modulated by uneven tread loading.
          let cry = 0;
          if (z.grip > 0.0001) {
            const grit = z.grit.band(wn), chatter = Math.min(1.5, 0.65 + Math.abs(grit) * 4);
            // Short friction feedback sustains the carcass mode until
            // the patch releases. Limit it before the filter can ring out.
            const feedback = z.patch * (1.34 + 0.06 * z.drive - 0.08 * z.brake);
            z.patch = z.cry.band(wn2 * 0.34 + feedback / (1 + 34 * feedback * feedback));
            const tone = z.patch * (2.1 + 0.45 * z.drive) + z.ring.band(wn) * (1.03 + 0.4 * z.drive);
            cry = tone * chatter + grit * (0.3 + 0.76 * z.brake) + z.scrub.band(wn2) * (0.15 + 0.29 * z.brake);
          }
          const tar = s.tar > 0.004 ? s.tar * con * (z.hum.band(wn) * ride * (0.36 + 0.5 * s.rough) + z.whine.band(wn2) * ride * ride * 0.30) + cry * Math.min(1, z.grip) * 0.97 : 0, ice = s.ice > 0.004 ? s.ice * con * (z.hiss.band(wn2) * ride * 0.13 + z.hum.band(wn) * ride * 0.10 + z.scratch.band(wn) * Math.min(1, slip / 7) * 0.34) : 0;
          if (Math.abs(rnd.next()) < con * s.snow * ride * 900 / sr) z.crush = rnd.next(); z.crush *= 0.90; const snow = s.snow > 0.004 ? s.snow * con * (z.grain.run(z.crush * 0.85 + wn * 0.07) * (0.35 + 0.65 * ride) * Math.min(1, sp / 2) + z.press.band(wn2) * (ride * 0.07 + sl * 0.52)) : 0; all += (tar + ice * 1.0 + snow) * (0.95 - 0.25 * ins);
        }
        if (q) rr = z.lp.run(all); else rl = z.lp.run(all);
      }
      // ---- Wind ----
      const wd = (this.wind.run(w) * 1.6 + this.wind2.band(w) * 0.12) * blast * blast * (0.126 + 0.050 * ins) * (1 + s.gale * (1 + this.gust)) * this.windLevel; const pl = flow ? this.rushL.band(this.air.next()) * s.passL * blast * (0.62 - 0.22 * ins) : 0, pr = flow ? this.rushR.band(this.air.next()) * s.passR * blast * (0.62 - 0.22 * ins) : 0;
      // ---- Mix ----
      let detail = 0;
      if (valves) {
        detail = valves.sample(ph) * (1 + w * 0.11) * detailGain;
        if (fan) detail += valves.fan(dph * 2, rev, w);
      }
      const bk = this.bark.band(e) * (1 - 0.5 * off) * V.bark[2], exOut = e * 0.95 + bk * 1.5 + rasp * 0.55, engIn = this.inLP.run(e) * 0.42 + bk * 2.0 + cab * 0.85 + this.inLP2.run(intake) * 0.55 * I.in + rasp * 0.10, eng = (exOut * (1 - ins) + engIn * ins + intake * (0.32 * (1 - ins)) * I.out + mech * (0.14 + 0.60 * ins) + detail) * (1 + OFF.lift * off) * V.level, common = eng * 0.66 + tb * (2.6 - 1.45 * ins) + blow * (0.45 - 0.06 * ins) + gear * (0.045 + 0.155 * ins) * V.gears + belt * (0.085 + 0.045 * ins) + wd;
      // Trees around the road scatter the sound back, only heard outside
      let wet = 0; const dry = (exOut * 0.5 + (rl + rr) * 0.12) * (1 - ins); for (let q = 0; q < 4; q++) { const y = this.tailLP[q].run(this.tail[q].read(this.away[q])); this.tail[q].push(dry * 0.5 + y * 0.46 * (q & 1 ? -1 : 1) + wet * 0.12); wet += y * (q < 2 ? 1 : 0.8); }
      const around = wet * s.echo; let l = common + rl * 0.80 + rr * 0.30 + around * 0.11 + pl + pr * 0.18, r = common + rr * 0.80 + rl * 0.30 + around * -0.09 + pr + pl * 0.18;
      // Remove DC, then the limiter, which only has work to do in the loudest moments
      const yl = l - this.dxL + 0.9985 * this.dcL; this.dxL = l; this.dcL = yl; const yr = r - this.dxR + 0.9985 * this.dcR; this.dxR = r; this.dcR = yr; l = yl * s.volume * 0.65; r = yr * s.volume * 0.65; L[i] = l; R[i] = r; this.limiter.run(L, R, i);
    }
  }
}
