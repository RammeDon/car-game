/**
 * Keeps the graphics card below a share of its power and the pictures evenly spaced. It knows three things: how long the card and the processor work on a
 * picture, and how often the screen can show one. From these it chooses every how many-th refresh gets a new picture, at which resolution, and how much simpler
 * things that hardly anybody looks at may get for a while.
 *
 * An even 72 pictures a second look smoother than 72 to 144 in turn, so it never aims between the screen's beats.
 *
 * What it gives up, in this order: a little resolution; pictures per second, down to the rate the player wants held; far detail (`ease`); the rest of the resolution. It comes back the other way round.
 */
export interface Limits { /** Largest resolution, 1 = every pixel of the screen. */ most: number; /** Smallest it may go down to by itself. */ least: number; /** Share of the graphics card's time, 0-1. */ card: number; /** A picture at most every so many refreshes of the screen: 1 all of them, 2 every other one. */ beat: number; /** Longest gap between two pictures that is accepted before the picture itself gets simpler, in seconds. */ floor?: number; /** May the picture get simpler? */ ease?: boolean }
const SLOWEST = 1 / 48, STEP = 0.25;

export class Governor {
  scale: number; /** A new picture every so many refreshes of the screen. */ beat = 1; /** How much simpler the picture is right now than the player's choice, 0-1. The view glides there. */ ease = 0; /** Seconds between two refreshes. */ refresh = 1 / 60; /** The screen has been watched long enough to know that. */ sure = false; changes = 0;
  private gpuTotal = 0; private gpuSamples = 0;
  private spans: number[] = []; private wait = 1.5; private late = 0; private seen = 0; private easy = 0; private patience = 3; private rose = -1; /** Work of card and processor before the last step of `ease`, and how much less a step has turned out to be. */ private before: { card: number; processor: number } | null = null; private gain = { card: 1.1, processor: 1.08 }; private places = new Map<string, { scale: number; beat: number; ease: number }>(); private at = '';
  constructor(public limits: Limits) { this.scale = limits.most; }
  set(l: Limits): void { this.limits = l; this.scale = Math.max(l.least, Math.min(l.most, this.scale)); if (l.least === l.most) this.scale = l.most; if (!l.ease) this.ease = 0; if (this.beat > l.beat && !this.may(this.beat)) this.beat = l.beat; this.before = null; this.wait = 0.4; this.easy = 0; this.patience = 3; }
  private get slowest(): number { return this.limits.floor ?? SLOWEST; }
  /** Is a picture every `n` refreshes still often enough? */ private may(n: number): boolean { return n * this.refresh <= this.slowest * 1.02; }
  /** Start over after a pause or on another scene. What had to be found out in a place is still known when the player comes back to it. */
  rest(place = this.at): void { if (place !== this.at) { if (this.at) this.places.set(this.at, { scale: this.scale, beat: this.beat, ease: this.ease }); const was = this.places.get(place), L = this.limits; this.at = place; this.scale = Math.max(L.least, Math.min(L.most, was?.scale ?? L.most)); this.beat = Math.max(L.beat, was?.beat ?? 1); this.ease = L.ease ? was?.ease ?? 0 : 0; this.before = null; } this.wait = 1.2; this.late = this.seen = this.easy = 0; this.rose = -1; }
  /** Other settings, so nothing that was found out counts any more. */ fresh(): void { this.places.clear(); this.scale = this.limits.most; this.beat = this.limits.beat; this.ease = 0; this.before = null; this.wait = 0.8; this.easy = 0; this.patience = 3; }
  /** Every refresh of the screen, whether it gets a picture or not. The usual gap between two of them is the beat of the screen. */
  tick(gap: number): void { if (gap < 0.002 || gap > 0.05) return; this.spans.push(gap); if (this.spans.length < 90) return; const s = this.spans.sort((a, b) => a - b), q = s[Math.floor(s.length * 0.2)]; this.refresh = Math.abs(q / this.refresh - 1) > 0.03 ? q : this.refresh * 0.9 + q * 0.1; this.spans = []; this.sure = true; }
  /** Is it time for a new picture? By the clock, because work can swallow a refresh. `calm`: in a menu, where a very fast screen gets every other picture only. `still`: next to nothing moves, 30 to 40 pictures a second are plenty. */
  due(since: number, calm = false, still = false): boolean { const n = still ? Math.max(this.beat, Math.floor(1 / 29 / this.refresh)) : this.beat * (calm && this.refresh < 1 / 100 && this.beat === 1 ? 2 : 1); this.fewer = n > this.beat; this.aim = n * this.refresh; return since > this.aim - 0.4 * this.refresh; }
  /** Seconds between pictures that are aimed for. */ aim = 1 / 60; /** Fewer pictures than there could be, on purpose: then only the resolution is adjusted, for there is no telling what pace could be held. */ private fewer = false;
  /** After every picture: seconds since the last one, and the working time of card and processor in seconds (card 0 if unknown). True when the resolution changed. */
  picture(gap: number, card: number, processor: number): boolean {
    const L = this.limits, low = L.beat; if (this.beat < low) { this.beat = low; this.wait = 0.5; } this.wait -= gap; if (this.rose >= 0) this.rose += gap; if (this.wait > 0 || gap > 0.25) { this.late = this.seen = 0; return false; }
    // Judge GPU load over the same window as missed refreshes. Using just
    // the last reading let a brief spike halve the frame rate for seconds.
    if (!this.seen) this.gpuTotal = this.gpuSamples = 0;
    if (card > 0) { this.gpuTotal += card; this.gpuSamples++; }
    this.seen += gap;
    if (gap > this.aim + this.refresh * 0.55) this.late += gap;
    if (this.seen < 0.7) return false;
    const missed = this.late / this.seen;
    this.late = this.seen = 0;
    if (this.gpuSamples) card = this.gpuTotal / this.gpuSamples;
    const room = this.aim * L.card, busy = card / room, slow = !this.fewer && this.may(this.beat + 1), simpler = !!L.ease && !this.fewer && this.ease < 1 && this.at !== 'garage' /* nothing of it stands there */, soft = Math.max(L.least, L.most * 0.72);
    if (this.before) { /* what has the last step of `ease` brought? */ const learn = (was: number, now: number, old: number): number => was > 0 && now > 0 ? old + (Math.max(1.02, Math.min(1.5, was / now)) - old) * 0.5 : old, b = this.before; this.before = null; this.gain = { card: learn(b.card, card, this.gain.card), processor: learn(b.processor, processor, this.gain.processor) }; }
    // The processor cannot keep the beat: the next slower one, held evenly. Less resolution would not help, but fewer things would
    if (processor > this.aim * 0.92 && missed > 0.12) { if (slow) return this.step(this.beat + 1, this.scale); if (simpler) return this.simpler(card, processor, processor / this.aim > 1.25); }
    // The card works too much, or cannot be asked and pictures come late: first a little less resolution, then a slower beat with all of it back, then less detail far away, then whatever resolution it takes
    if (busy > 1.04 || card <= 0 && missed > 0.2) {
      const want = card > 0 ? this.scale * Math.sqrt(Math.max(0.4, (1 / busy * 0.97 - 0.25) / 0.75)) : this.scale - 0.08; /* about a quarter of the work does not depend on the pixels */
      const to = (least: number): boolean => { const s = Math.max(least, Math.round(want * 50) / 50); return s < this.scale - 0.005 ? this.step(this.beat, s) : false; };
      if (want >= soft) return to(soft); if (slow) return this.step(this.beat + 1, L.most); if (simpler) { if (this.scale > soft + 0.005) return this.step(this.beat, soft); return this.simpler(card, processor, busy > 1.35); } return to(L.least);
    }
    // Room to spare for a while: back the way it came
    const share = (k: number): boolean => card > 0 ? busy * k < 0.94 : missed < 0.02, sharper = (s: number): boolean => share(0.25 + 0.75 * (s / this.scale) ** 2), think = (k: number, at = this.aim): boolean => processor * k < at * 0.85, g = this.gain, near = Math.min(L.most, this.scale + 0.06);
    let next: (() => boolean) | null = null; if (this.scale < soft - 0.005) { if (sharper(near)) next = () => this.step(this.beat, near, true); } else if (this.ease > 0) { if (share(g.card) && think(g.processor)) next = () => this.richer(); } else if (this.scale < L.most - 0.005) { if (sharper(near)) next = () => this.step(this.beat, near, true); }
    else if (!this.fewer && this.beat > low && (card > 0 ? card < (this.beat - 1) * this.refresh * L.card * 0.90 : missed < 0.02) && processor < (this.beat - 1) * this.refresh * 0.78) next = () => this.step(this.beat - 1, L.most, true);
    this.easy = next ? this.easy + 0.7 : 0; if (!next || this.easy < this.patience) return false; return next();
  }
  /** Everything as the player has chosen it, at the best pace. */ get full(): boolean { return this.ease === 0 && this.scale > this.limits.most - 0.005; }
  /** The next steps of `ease` wait until the view has glided there and the clocks have calmed down. */
  private simpler(card: number, processor: number, far: boolean): boolean { this.before = far ? null : { card, processor }; this.ease = Math.min(1, this.ease + STEP * (far ? 2 : 1)); this.step(this.beat, this.scale); this.wait = 2.6; return false; }
  private richer(): boolean { this.ease = Math.max(0, this.ease - STEP); this.step(this.beat, this.scale, true); this.wait = 2.6; return false; }
  private step(beat: number, scale: number, rise = false): boolean { if (!rise && this.rose >= 0 && this.rose < 8) this.patience = Math.min(60, this.patience * 2.5); /* what did not last is not tried again soon */ this.rose = rise ? 0 : -1; const s = scale !== this.scale; this.beat = beat; this.scale = scale; this.wait = 0.8; this.easy = 0; this.changes++; return s; }
}
