/**
 * Keeps the graphics card below a share of its power and the pictures evenly spaced. It knows three things: how long the card and the processor work on a
 * picture, and how often the screen can show one. From these it chooses every how many-th refresh gets a new picture, and at which resolution.
 *
 * An even 72 pictures a second look smoother than 72 to 144 in turn, so it never aims between the screen's beats.
 */
export interface Limits { /** Largest resolution, 1 = every pixel of the screen. */ most: number; /** Smallest it may go down to by itself. */ least: number; /** Share of the graphics card's time, 0-1. */ card: number; /** A picture at most every so many refreshes of the screen: 1 all of them, 2 every other one. */ beat: number }
const SLOWEST = 1 / 48;

export class Governor {
  scale: number; /** A new picture every so many refreshes of the screen. */ beat = 1; /** Seconds between two refreshes. */ refresh = 1 / 60; changes = 0;
  private spans: number[] = []; private wait = 1.5; private late = 0; private seen = 0; private easy = 0; private patience = 3; private rose = -1;
  constructor(public limits: Limits) { this.scale = limits.most; }
  set(l: Limits): void { this.limits = l; this.scale = Math.max(l.least, Math.min(l.most, this.scale)); if (l.least === l.most) this.scale = l.most; this.wait = 0.4; this.easy = 0; this.patience = 3; }
  /** Start over after a pause or on another scene. */ rest(): void { this.wait = 1.2; this.late = this.seen = this.easy = 0; this.rose = -1; }
  /** Every refresh of the screen, whether it gets a picture or not. The usual gap between two of them is the beat of the screen. */
  tick(gap: number): void { if (gap < 0.002 || gap > 0.05) return; this.spans.push(gap); if (this.spans.length < 90) return; const s = this.spans.sort((a, b) => a - b), q = s[Math.floor(s.length * 0.2)]; this.refresh = Math.abs(q / this.refresh - 1) > 0.03 ? q : this.refresh * 0.9 + q * 0.1; this.spans = []; }
  /** Is it time for a new picture? By the clock, because work can swallow a refresh. `calm`: in a menu, where a very fast screen gets every other picture only. `still`: next to nothing moves, 30 to 40 pictures a second are plenty. */
  due(since: number, calm = false, still = false): boolean { const n = still ? Math.max(this.beat, Math.floor(1 / 29 / this.refresh)) : this.beat * (calm && this.refresh < 1 / 100 && this.beat === 1 ? 2 : 1); this.eased = n > this.beat; this.aim = n * this.refresh; return since > this.aim - 0.4 * this.refresh; }
  /** Seconds between pictures that are aimed for. */ aim = 1 / 60; /** Fewer pictures than there could be, on purpose: then only the resolution is adjusted, for there is no telling what pace could be held. */ private eased = false;
  /** After every picture: seconds since the last one, and the working time of card and processor in seconds (card 0 if unknown). True when the resolution changed. */
  picture(gap: number, card: number, processor: number): boolean {
    const L = this.limits, low = L.beat; if (this.beat < low) { this.beat = low; this.wait = 0.5; } this.wait -= gap; if (this.rose >= 0) this.rose += gap; if (this.wait > 0 || gap > 0.25) { this.late = this.seen = 0; return false; }
    this.seen += gap; if (gap > this.aim + this.refresh * 0.55) this.late += gap; if (this.seen < 0.7) return false; const missed = this.late / this.seen; this.late = this.seen = 0; const room = this.aim * L.card, busy = card / room, slow = !this.eased && (this.beat + 1) * this.refresh <= SLOWEST;
    // The processor cannot keep the beat: the next slower one, held evenly. Less resolution would not help
    if (processor > this.aim * 0.92 && missed > 0.12 && slow) return this.step(this.beat + 1, this.scale);
    // The card works too much, or cannot be asked and pictures come late: first a little less resolution, then a slower beat with all of it back
    if (busy > 1.04 || card <= 0 && missed > 0.2) {
      const want = card > 0 ? this.scale * Math.sqrt(Math.max(0.4, (1 / busy * 0.97 - 0.25) / 0.75)) : this.scale - 0.08, soft = Math.max(L.least, L.most * 0.72); /* about a quarter of the work does not depend on the pixels */
      if (want >= soft || !slow) { const s = Math.max(L.least, Math.round(want * 50) / 50); return s < this.scale - 0.005 ? this.step(this.beat, s) : false; } return this.step(this.beat + 1, L.most);
    }
    // Room to spare for a while: resolution first, then a faster beat, if card and processor would manage that
    const up = this.scale < L.most - 0.005 ? card > 0 ? busy * (0.25 + 0.75 * ((this.scale + 0.06) / this.scale) ** 2) < 0.94 : missed < 0.02 : !this.eased && this.beat > low && (card > 0 ? card < (this.beat - 1) * this.refresh * L.card * 0.90 : missed < 0.02) && processor < (this.beat - 1) * this.refresh * 0.78; this.easy = up ? this.easy + 0.7 : 0;
    if (this.easy < this.patience) return false; if (this.scale < L.most - 0.005) return this.step(this.beat, Math.min(L.most, this.scale + 0.06), true); return this.step(this.beat - 1, L.most, true);
  }
  private step(beat: number, scale: number, rise = false): boolean { if (!rise && this.rose >= 0 && this.rose < 8) this.patience = Math.min(60, this.patience * 2.5); /* what did not last is not tried again soon */ this.rose = rise ? 0 : -1; const s = scale !== this.scale; this.beat = beat; this.scale = scale; this.wait = 0.8; this.easy = 0; this.changes++; return s; }
}
