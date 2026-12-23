/** Chooses which recorded clips make up a bang or a collision, and how loud, how high and from which side. Plain code without audio, so it can be tested. */
export type ClipKind = 'bangL' | 'bangM' | 'bangS'
  /* the blow: weight, a dull bump, one panel, a real dent, the front folding up, rock */ | 'thud' | 'knock' | 'dent' | 'crunch' | 'crash' | 'stone'
  /* the damage: buckling sheet, groaning metal (short to long), the bumper, a window, dragging along */ | 'crumple' | 'warp' | 'plastic' | 'glass' | 'scrape'
  /* wood: a trunk cracks, a thin one breaks, branches, leaves along the car */ | 'wood' | 'snap' | 'twig' | 'brush'
  /* what comes down and comes to rest */ | 'rain' | 'trickle' | 'gravel' | 'rattle'
  /* a gear change: the lever leaves its notch, the teeth of the next gear lock in */ | 'lever' | 'dog';
export type Bank = Record<ClipKind, string[]>;
export type HitKind = 'tree' | 'sapling' | 'rock' | 'ground' | 'land' | 'bottom' | 'wall' | 'rail' | 'snow';
/** One clip to play: gain, playback speed, left-right position (-1 to 1) and delay in seconds. `to`: where it has moved by its end. `tone`: nothing above this many Hz, so the same clip can sound duller. */
export interface Voice { file: string; gain: number; rate: number; pan: number; delay: number; to?: number; tone?: number }
/** More about a hit: `graze` 0 head-on to 1 along the surface, `pace` the speed of the car in m/s. */
export interface HitMore { graze?: number; pace?: number; /** What the wheels stand on, for landings: loose ground if not given. */ on?: 'tar' | 'snow' }

/** How each gearbox sounds: pitch and strength. A number can be missing, then it is an ordinary one. */
export const BOXES: Record<string, [rate: number, gain: number]> = { car17: [0.92, 1.05], car30: [1.0, 1.0], car6: [1.13, 0.92] };
/** The blow itself always comes at full strength; everything around it varies freely. */
const FIRM = new Set<ClipKind>(['thud', 'knock', 'crunch', 'crash', 'stone', 'snap']);

export class Picker {
  private last = new Map<ClipKind, number[]>();
  constructor(private bank: Bank, private rnd: () => number = Math.random) {}
  /** A random clip of this kind, never one of the last two. `near` 0-1 stays close to that place in the list, for kinds that are sorted by length. */
  private clip(k: ClipKind, near = -1): string {
    const l = this.bank[k], old = this.last.get(k) ?? [], keep = Math.min(2, l.length - 1), c = near < 0 ? 0 : Math.round(near * (l.length - 1)); let free: number[] = [];
    for (let i = 0; i < l.length; i++) if ((near < 0 || Math.abs(i - c) <= 2) && !old.slice(-keep || old.length).includes(i)) free.push(i); if (!free.length) free = [0];
    const i = free[Math.floor(this.rnd() * free.length)]; this.last.set(k, [...old, i].slice(-2)); return l[i];
  }
  private v(k: ClipKind, gain: number, pan = 0, delay = 0, spread = 0.07, near = -1): Voice { return { file: this.clip(k, near), gain: gain * (0.88 + 0.24 * this.rnd()), rate: 1 + (this.rnd() * 2 - 1) * spread, pan: Math.max(-1, Math.min(1, pan)), delay }; }

  /** An exhaust shot, strength 0-1. Heavy ones are a different recording, not just a louder one. */
  bang(a: number): { voices: Voice[]; duck: number } {
    const pan = (this.rnd() - 0.5) * 0.24;
    if (a > 0.66) return { voices: [this.v('bangL', 0.80 + 0.35 * a, pan, 0, 0.09)], duck: 0.62 };
    if (a > 0.32) return { voices: [this.v('bangM', 0.42 + 0.62 * a, pan, 0, 0.10)], duck: 0.35 };
    return { voices: [this.v('bangS', 0.16 + 0.85 * a, pan, 0, 0.16)], duck: 0 };
  }

  /** A gear change, up or down. `gap`: seconds until the gear is in. The two halves are never the same pair twice in a row. */
  shift(up: boolean, gap: number, car = ''): { voices: Voice[]; duck: number } {
    const [rate, gain] = BOXES[car] ?? [1, 1], a = this.v('lever', (up ? 0.62 : 0.74) * gain, 0.06, 0, 0.05), b = this.v('dog', (up ? 1.0 : 0.86) * gain, 0.02, Math.max(0.03, gap - 0.004), 0.05); a.rate *= rate; b.rate *= rate * (up ? 1 : 0.95); return { voices: [a, b], duck: 0 };
  }

  /**
   * A collision: `s` is the change of speed in m/s, `side` where it came from. Built from a blow, the damage and what falls down afterwards.
   * Three sizes with sounds of their own: a touch (below 2 m/s), a dent (to 6 m/s) and a crash.
   */
  hit(kind: HitKind, s: number, side: number, more: HitMore = {}): { voices: Voice[]; duck: number } {
    const o: Voice[] = [], r = this.rnd, a = Math.max(0.12, Math.min(1.12, (s / 8) ** 0.53)), late = 0.45 + 0.55 * a, p = side * 0.75, g = more.graze ?? 0, pace = more.pace ?? 15, big = s > 6, mid = s > 2, huge = s > 13;
    const between = (x: number, y: number) => x + (y - x) * r(), cut = (x: number) => Math.max(0, Math.min(1, x));
    /** A soft touch wakes only the low tones of a panel, a hard one all of them. */
    const bright = () => Math.min(20000, (3200 + 1500 * Math.min(12, s)) * 2 ** between(-0.4, 0.8)), deep = 1 - 0.09 * cut((s - 3) / 12);
    /** Part of the blow or the metal: placed where it was hit. */
    const add = (k: ClipKind, gain: number, d0 = 0, d1 = d0, q: { pan?: number; near?: number; spread?: number; to?: number; tone?: number } = {}): void => {
      if (gain < 0.03) return; const v = this.v(k, gain, (q.pan ?? p) + between(-0.12, 0.12), between(d0, d1), q.spread ?? 0.08, q.near); v.rate *= deep; v.tone = q.tone ?? bright(); if (!FIRM.has(k)) v.gain *= between(0.70, 1.22); // one crash is mostly glass, the next mostly bending metal
      if (q.to !== undefined) v.to = Math.max(-1, Math.min(1, q.to)); o.push(v);
    };
    /** Aftermath: spread around the car, clear, and more freely varied. */
    const after = (k: ClipKind, gain: number, d0: number, d1: number, pan = between(-0.7, 0.7)): void => { if (gain < 0.03) return; const v = this.v(k, gain, pan, between(d0, d1), 0.15); v.tone = between(9000, 20000); v.gain *= between(0.70, 1.22); o.push(v); };
    /** Now and then the tail swings round and hits as well. */
    const swing = (): void => { if (r() < 0.45) { const d = between(0.18, 0.5); add('crunch', 0.55 * a, d, d, { pan: -p }); add('thud', 0.50 * a, d, d + 0.01, { pan: -p }); } };
    /** How long metal groans grows with the blow. */
    const groan = (gain: number, d0: number, d1: number) => add('warp', gain, d0, d1, { near: cut((s - 3) / 12), spread: 0.12, pan: p * 0.6 });
    const drag = (gain: number, d0: number, d1: number) => add('scrape', gain * between(0.85, 1.15), d0, d1, { to: p * 0.3 + between(-0.2, 0.2), spread: 0.12 });

    if ((kind === 'tree' || kind === 'rock') && g > 0.6 && s < 7) { // only along the side: it scrapes, nothing is stopped
      const e = Math.max(a, Math.min(0.75, pace / 40)); drag(1.75 * e, 0, 0.004); add('dent', 0.65 * a, 0, 0.02); if (mid) add('crumple', 0.45 * a, 0.02, 0.07); if (s > 3.5) add('plastic', 0.45 * a, 0.01, 0.05);
      if (kind === 'tree') { add('brush', 1.15 * e, 0, 0.03, { pan: p * 0.5, to: p * 1.3 }); after('twig', 0.70 * e, 0.03, 0.12, p); after('rain', 0.55 * late, 0.25, 0.5, p); } else { after('trickle', 0.75 * late, 0.08, 0.25, p); }
    } else if (kind === 'tree') {
      if (!mid) { add('knock', 1.15 * a); add('dent', 0.90 * a, 0, 0.004); after('twig', 0.80 * a, 0.02, 0.07, p); if (s > 0.9) after('rain', 0.60 * a, 0.18, 0.4, p); }
      else {
        add('thud', 1.15 * a, 0, 0, { pan: p * 0.4 }); add(big ? 'crash' : 'crunch', (big ? 1.10 : 1.40) * a, 0, 0.003); add('wood', (big ? 0.95 : 1.10) * a, 0.004, 0.022); add('plastic', 0.65 * a, 0.008, 0.035);
        after('twig', 0.80 * a, 0.05, 0.14, p); after('rain', 1.0 * late, 0.22, 0.42, p); if (s > 3.5) { add('crumple', (big ? 0.75 : 0.65) * a, 0.05, 0.12); groan((big ? 0.80 : 0.65) * a, 0.09, 0.24); }
        if (big) { after('rain', 0.85 * late, 0.65, 1.1, -p); after('twig', 0.70 * late, 0.32, 0.65); swing(); if (s > 7.5) add('glass', 0.75 * a, 0.02, 0.07); if (s > 9 || r() < 0.4) after('rattle', 0.55 * late, 0.4, 0.75); }
        if (huge) { add('crunch', 0.60 * a, 0.09, 0.20); add('crumple', 0.55 * a, 0.28, 0.50); add('wood', 0.55 * a, 0.12, 0.30); } // the car folds on and the crown whips
      }
    } else if (kind === 'sapling') { // a trunk as thick as an arm: it breaks, brushes along the car and knocks on the bumper
      const b = 0.78 * Math.max(0.85, Math.min(1.5, 1.3 * (s / 1.8) ** 0.4)), w = Math.max(0.6, Math.min(1.5, 15 / Math.max(6, pace)));
      add('snap', 1.15 * b, 0, 0, { spread: 0.12 }); add('knock', 0.62 * b, 0.001, 0.006); add('brush', 1.40 * b, 0.015 * w, 0.045 * w, { pan: p * 0.35, to: p * 1.35, spread: 0.14, tone: between(7000, 20000) }); if (s > 0.8) after('twig', 1.05 * b, 0.05 * w, 0.17 * w, p); if (s > 1.3) add('dent', 0.45 * b, 0.004, 0.02); if (s > 1.6) add('plastic', 0.30 * b, 0.01, 0.03);
    } else if (kind === 'rock') {
      add('stone', 1.35 * a); if (!mid) { add('knock', 0.85 * a); add('dent', 0.70 * a, 0.002, 0.012); after('trickle', 0.45 * a, 0.08, 0.25, p); }
      else {
        add('thud', 1.10 * a, 0, 0, { pan: p * 0.4 }); add(big ? 'crash' : 'crunch', (big ? 1.0 : 1.25) * a, 0.002, 0.008); drag(0.60 * a, 0.05, 0.11); after('trickle', 1.0 * late, 0.14, 0.32, p); if (s > 3.5) { groan((big ? 0.75 : 0.60) * a, 0.06, 0.18); add('crumple', 0.60 * a, 0.05, 0.12); }
        if (big) { swing(); add('plastic', 0.60 * a, 0.01, 0.04); after('trickle', 0.7 * late, 0.45, 0.8); if (huge) add('crumple', 0.55 * a, 0.25, 0.45); if (s > 8.5) add('glass', 0.65 * a, 0.03, 0.08); if (s > 9 || r() < 0.4) after('rattle', 0.50 * late, 0.4, 0.7); }
      }
    } else if (kind === 'wall') { // mortared stone: heavy and dead, stones break out and roll away; along it the joints knock one after the other
      const low = (k: ClipKind, gain: number, d0: number, d1: number, rate: number, tone: number, pan = p) => { add(k, gain, d0, d1, { pan, tone }); if (o.length) o[o.length - 1].rate *= rate; };
      if (g > 0.6 && s < 7) { const e = Math.max(a, Math.min(0.85, pace / 32)); drag(1.60 * e, 0, 0.004); low('stone', 0.80 * e, 0, 0.01, 0.82, 5200); for (let k = 1; k <= 3; k++) low('stone', (0.62 - 0.12 * k) * e, k * 1.4 / Math.max(5, pace), k * 1.7 / Math.max(5, pace), 0.9 + 0.2 * r(), 6500, p * (1 - 0.35 * k)); add('dent', 0.60 * a, 0, 0.02); if (mid) add('crumple', 0.45 * a, 0.02, 0.07); after('trickle', 0.60 * late, 0.10, 0.3, p); }
      else {
        low('stone', 1.30 * a, 0, 0.002, 0.74, 4200); add('thud', 1.25 * a, 0, 0, { pan: p * 0.4, tone: 5000 }); if (!mid) { add('knock', 0.8 * a); after('trickle', 0.4 * a, 0.1, 0.3, p); }
        else { add(big ? 'crash' : 'crunch', (big ? 1.05 : 1.25) * a, 0.002, 0.008); low('stone', 0.75 * a, 0.10, 0.20, 0.95, 7000, p * 0.5); low('stone', 0.55 * a, 0.26, 0.46, 1.1, 9000, -p * 0.3); after('trickle', 0.95 * late, 0.12, 0.3, p); add('plastic', 0.60 * a, 0.008, 0.035); if (s > 3.5) { groan(0.65 * a, 0.07, 0.2); add('crumple', 0.65 * a, 0.05, 0.12); } }
        if (big) { swing(); low('stone', 0.6 * late, 0.5, 0.9, 1.05, 9000, between(-0.6, 0.6)); after('trickle', 0.7 * late, 0.5, 0.9); if (s > 8) add('glass', 0.65 * a, 0.03, 0.08); after('rattle', 0.45 * late, 0.4, 0.8); }
      }
    } else if (kind === 'rail') { // a long springy sheet: it booms, sings and shakes on its posts
      const sing = (gain: number, d0: number, d1: number, rate: number) => { add('warp', gain, d0, d1, { near: between(0.5, 1), spread: 0.10, to: p * 0.2 }); if (o.length) o[o.length - 1].rate *= rate; }, sheet = (gain: number, d0: number, d1: number, rate: number) => { add('dent', gain, d0, d1); if (o.length) o[o.length - 1].rate *= rate; };
      if (g > 0.6 && s < 7) { const e = Math.max(a, Math.min(0.9, pace / 30)); drag(1.75 * e, 0, 0.004); sheet(0.95 * e, 0, 0.006, 0.72); sing(0.50 * e, 0.02, 0.08, 1.35); for (let k = 1; k <= 3; k++) { add('knock', (0.65 - 0.12 * k) * e, k * 1.8 / Math.max(5, pace), k * 2.1 / Math.max(5, pace), { pan: p * (1 - 0.3 * k) }); } after('rattle', 0.45 * e, 0.12, 0.35, p); }
      else { sheet(1.30 * a, 0, 0.003, 0.62); add('thud', 0.90 * a, 0, 0, { pan: p * 0.4 }); sing(0.80 * a, 0.02, 0.07, 1.30); after('rattle', 0.75 * late, 0.08, 0.2, p); if (!mid) add('knock', 0.7 * a); else { add(big ? 'crash' : 'crunch', (big ? 1.0 : 1.1) * a, 0.002, 0.010); add('crumple', 0.75 * a, 0.03, 0.10); drag(0.65 * a, 0.05, 0.12); add('plastic', 0.55 * a, 0.01, 0.04); sheet(0.6 * a, 0.16, 0.30, 0.8); } if (big) { swing(); sing(0.55 * a, 0.30, 0.55, 1.1); after('rattle', 0.55 * late, 0.5, 0.9); if (s > 8) add('glass', 0.6 * a, 0.03, 0.08); } }
    } else if (kind === 'snow') { // everything is swallowed: a dull push and snow pouring over the bonnet
      const soft = (k: ClipKind, gain: number, d0: number, d1: number, rate: number, tone: number, pan = p * 0.5) => { add(k, gain, d0, d1, { pan, tone }); if (o.length) o[o.length - 1].rate *= rate; }; soft('thud', 1.15 * a, 0, 0.004, 0.80, 900); soft('gravel', 1.05 * a, 0.004, 0.02, 0.62, 1900); soft('brush', 0.90 * a, 0.02, 0.06, 0.70, 2600, p); if (mid) { soft('gravel', 0.8 * late, 0.10, 0.22, 0.55, 1500, -p * 0.4); add('knock', 0.55 * a, 0.004, 0.02, { tone: 1800 }); } if (big) { add('dent', 0.55 * a, 0.01, 0.05, { tone: 3500 }); add('plastic', 0.45 * a, 0.02, 0.06, { tone: 5000 }); soft('gravel', 0.7 * late, 0.3, 0.6, 0.6, 1800, between(-0.5, 0.5)); }
    } else if (kind === 'ground') {
      add('gravel', 1.25 * a, 0, 0.008); if (!mid) { add('knock', 0.95 * a); if (g > 0.5) drag(0.60 * a, 0.01, 0.03); if (r() < 0.5) add('dent', 0.45 * a, 0.004, 0.03); after('trickle', 0.45 * a, 0.08, 0.25); }
      else {
        add('thud', 1.20 * a, 0, 0, { pan: p * 0.4 }); add(big ? 'crash' : 'dent', (big ? 0.90 : 1.15) * a, 0.003, 0.012); add('crumple', (big ? 0.75 : 0.65) * a, 0.03, 0.10); drag(0.60 * a, 0.03, 0.09); after('trickle', 0.9 * late, 0.12, 0.35); if (s > 3.5) groan((big ? 0.75 : 0.60) * a, 0.07, 0.20);
        if (big) { add('plastic', 0.55 * a, 0.01, 0.05); after('gravel', 0.65 * late, 0.10, 0.24, -p); if (s > 7.5) add('glass', 0.70 * a, 0.03, 0.09); if (r() < 0.6) after('rattle', 0.50 * late, 0.35, 0.7); }
      }
    } else if (kind === 'land') { // weight on the springs and gravel flying, no broken metal unless it is really hard
      add('knock', 1.05 * a, 0, 0, { pan: -0.4 }); add('knock', 0.95 * a, 0.010, 0.030, { pan: 0.4 }); if (s > 0.9) add('thud', 1.45 * a, 0.002, 0.006, { pan: 0, tone: between(2500, 9000) }); if (more.on === 'tar') { add('scrape', 0.55 * a, 0.004, 0.02, { pan: -0.4, near: 0 }); add('dent', 0.45 * a, 0.01, 0.03, { pan: 0.3 }); } else { const t = more.on === 'snow' ? 1800 : undefined; add('gravel', 1.10 * a, 0.004, 0.02, { pan: -0.55, tone: t }); add('gravel', 0.95 * a, 0.02, 0.06, { pan: 0.55, tone: t }); }
      if (mid && !more.on) after('trickle', 0.55 * late, 0.10, 0.28); if (s > 3) add('knock', 0.55 * a, 0.09, 0.15, { pan: 0 }); if (s > 4.5) add('dent', 0.40 * a, 0.006, 0.02, { pan: 0 }); if (s > 7) { add('crumple', 0.45 * a, 0.03, 0.08, { pan: 0 }); after('rattle', 0.40 * late, 0.2, 0.4); }
    } else { add('knock', 0.85 * a); add('gravel', 0.40 * a, 0.004, 0.02); if (s > 3) add('thud', 0.80 * a, 0, 0.004, { tone: between(1500, 5000) }); if (s > 6) add('dent', 0.35 * a, 0.002, 0.012); }
    return { voices: o, duck: kind === 'sapling' ? Math.min(0.35, 0.15 + s * 0.08) : kind === 'land' || kind === 'bottom' ? Math.min(0.5, Math.max(0, (s - 2) * 0.09)) : Math.min(0.55, Math.max(0, (s - 1) * 0.09)) };
  }
}

/** Keeps a pile-up clean: at most `max` clips at once. When it is full the one that adds least makes room, which can be the new one. */
export class Crowd {
  private on: { from: number; end: number; gain: number; stop: () => void }[] = [];
  constructor(readonly max = 24) {}
  /** May this clip play? Loud and fresh ones count more than those that are fading. */
  add(now: number, from: number, length: number, gain: number, stop: () => void): boolean {
    this.on = this.on.filter(q => q.end > now); const left = (q: { from: number; end: number; gain: number }) => q.gain * Math.min(1, (q.end - now) / Math.max(0.05, q.end - q.from)) ** 1.5, me = { from, end: from + length, gain, stop };
    if (this.on.length >= this.max) { let w = this.on[0]; for (const q of this.on) if (left(q) < left(w)) w = q; if (left(w) >= left(me)) return false; w.stop(); this.on.splice(this.on.indexOf(w), 1); }
    this.on.push(me); return true;
  }
  get size(): number { return this.on.length; }
}
