/** Chooses which recorded clips make up a bang or a collision, and how loud, how high and from which side. Plain code without audio, so it can be tested. */
export type ClipKind = 'bangL' | 'bangM' | 'bangS' | 'thud' | 'dent' | 'crash' | 'wood' | 'twig' | 'stone' | 'gravel' | 'knock' | 'scrape';
export type Bank = Record<ClipKind, string[]>;
export type HitKind = 'tree' | 'sapling' | 'rock' | 'ground' | 'land' | 'bottom';
/** One clip to play: gain, playback speed, left-right position (-1 to 1) and delay in seconds. */
export interface Voice { file: string; gain: number; rate: number; pan: number; delay: number }

export class Picker {
  private last = new Map<ClipKind, number>();
  constructor(private bank: Bank, private rnd: () => number = Math.random) {}
  /** A random clip of this kind, never the same one twice in a row. */
  private clip(k: ClipKind): string { const l = this.bank[k], p = this.last.get(k) ?? -1; let i = Math.floor(this.rnd() * (l.length - (p >= 0 && l.length > 1 ? 1 : 0))); if (p >= 0 && l.length > 1 && i >= p) i++; this.last.set(k, i); return l[i]; }
  private v(k: ClipKind, gain: number, pan = 0, delay = 0, spread = 0.07): Voice { return { file: this.clip(k), gain: gain * (0.88 + 0.24 * this.rnd()), rate: 1 + (this.rnd() * 2 - 1) * spread, pan: Math.max(-1, Math.min(1, pan)), delay }; }

  /** An exhaust shot, strength 0-1. Heavy ones are a different recording, not just a louder one. */
  bang(a: number): { voices: Voice[]; duck: number } {
    const pan = (this.rnd() - 0.5) * 0.24;
    if (a > 0.66) return { voices: [this.v('bangL', 0.80 + 0.35 * a, pan, 0, 0.09)], duck: 0.62 };
    if (a > 0.32) return { voices: [this.v('bangM', 0.42 + 0.62 * a, pan, 0, 0.10)], duck: 0.35 };
    return { voices: [this.v('bangS', 0.16 + 0.85 * a, pan, 0, 0.16)], duck: 0 };
  }

  /** A collision: `s` is the change of speed in m/s, `side` where it came from. */
  hit(kind: HitKind, s: number, side: number): { voices: Voice[]; duck: number } {
    const o: Voice[] = [], p = side * 0.75, a = Math.max(0.14, Math.min(1.15, (s / 8) ** 0.62)), add = (k: ClipKind, g: number, d = 0, pan = p) => { if (g > 0.03) o.push(this.v(k, g, pan, d)); }, soon = (x: number) => x * (0.5 + this.rnd());
    if (kind === 'tree') {
      add('thud', 1.05 * a); add('dent', 0.80 * a); if (s > 1.4) add('wood', 0.75 * a, soon(0.012)); if (s < 4) add('twig', 0.55 * a, soon(0.03));
      if (s > 4.5) { add('crash', 0.95 * a, 0.002); add('twig', 0.6 * a, soon(0.12)); } if (s > 6) { add('wood', 0.6 * a, soon(0.16)); add('gravel', 0.35 * a, soon(0.10)); }
    } else if (kind === 'sapling') { // a trunk as thick as an arm: crack, brushing twigs, a dull knock on the bumper
      const b = Math.max(0.3, Math.min(1, s / 2.4)); add('wood', 0.85 * b); add('twig', 0.85 * b, soon(0.015)); add('thud', 0.45 * b); if (s > 1.2) { add('dent', 0.30 * b, soon(0.01)); add('twig', 0.5 * b, soon(0.12)); }
    } else if (kind === 'rock') { add('stone', 1.15 * a); add('thud', 0.95 * a); add('dent', 0.75 * a, soon(0.006)); if (s > 3.5) add('crash', 0.75 * a, 0.004); add('scrape', 0.30 * a, soon(0.06)); }
    else if (kind === 'ground') { add('thud', 0.75 * a); add('gravel', 0.80 * a, soon(0.012)); add('scrape', 0.55 * a, soon(0.03)); if (s > 2.5) add('dent', 0.60 * a, soon(0.01)); if (s > 6) add('crash', 0.60 * a, 0.01); }
    else if (kind === 'land') { add('knock', 1.05 * a, 0, -0.35); add('knock', 0.95 * a, soon(0.018), 0.35); if (s > 1.0) add('thud', 1.55 * a, 0.002, 0); add('gravel', 0.95 * a, soon(0.015), -0.5); add('gravel', 0.85 * a, soon(0.05), 0.5); if (s > 2.5) add('dent', 0.60 * a, soon(0.008), 0); if (s > 4) add('thud', 0.8 * a, soon(0.03), 0); }
    else { add('knock', 0.62 * a); add('gravel', 0.28 * a, soon(0.02)); }
    return { voices: o, duck: Math.min(0.5, Math.max(0, (s - 2) * 0.09)) };
  }
}
