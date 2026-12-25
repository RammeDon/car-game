const mid = (a: number[], q = 0.5): number => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : 0, mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
/** What a drive with the player's own settings was like. */
export interface Drive { /** Pictures per second, on the whole and in the slowest hundredth. */ fps: number; low: number; /** Milliseconds a picture took the card and the processor. 0 if the card does not say. */ card: number; processor: number }

/** The benchmark of the graphics page: a few stretches of a road, driven by itself and in step with the screen as in the game. Nothing is adjusted meanwhile. For the long one with a report see bench.ts. */
export class Trial {
  private gaps: number[] = []; private card: number[] = []; private processor: number[] = []; private leg = -1; private t = 0; private told = -1;
  /** `go`: puts the car at a place. `tell`: what is going on, and how many seconds are left. */
  constructor(private spots: number[], private go: (s: number) => void, private tell: (what: string, left: number) => void, private each = 5.5) { this.next(); }
  private next(): boolean { this.leg++; this.t = 0; if (this.leg >= this.spots.length) return true; this.go(this.spots[this.leg]); return false; }
  /** After every picture: seconds since the one before, milliseconds of card and processor. True when it is over. */
  frame(gap: number, card: number, processor: number): boolean {
    if (gap > 1) return false; /* another window lay on top */ this.t += gap; const left = Math.ceil((this.spots.length - this.leg) * this.each - this.t); if (left !== this.told) { this.told = left; this.tell('Driving with your settings', left); }
    if (this.t > 0.7) { this.gaps.push(gap); this.processor.push(processor); if (card) this.card.push(card); } return this.t > this.each && this.next();
  }
  result(): Drive { const g = [...this.gaps].sort((a, b) => a - b), worst = g.slice(Math.min(g.length - 1, Math.floor(g.length * 0.99))); return { fps: 1 / (mean(g) || 1), low: 1 / (mean(worst) || 1), card: mid(this.card), processor: mid(this.processor) }; }
}
