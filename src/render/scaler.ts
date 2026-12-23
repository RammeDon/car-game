/**
 * Holds 60 fps by trading internal resolution. Drops quickly, recovers slowly, and waits longer
 * each time a higher level turned out to be too expensive, so it does not swing back and forth.
 */
export class ResolutionScaler {
  scale: number; private avg = 1 / 60; private good = 0; private hold = 2; private patience = 5; private lastUp = -1; changes = 0;
  constructor(readonly max: number, readonly min = 0.5, private step = 0.07, private target = 1 / 60) { this.scale = max; }
  /** Feed the time of the last frame. Returns true when the scale changed. */
  update(dt: number): boolean {
    this.avg += (Math.min(dt, 0.1) - this.avg) * Math.min(1, dt * 4); this.hold -= dt; if (this.lastUp >= 0) this.lastUp += dt; if (this.hold > 0) return false;
    if (this.avg > this.target * 1.09 && this.scale > this.min + 1e-3) {
      // A large miss takes a larger step
      const n = this.avg > this.target * 1.6 ? 2 : 1; this.scale = Math.max(this.min, this.scale - this.step * n); this.hold = 1.0; this.good = 0; if (this.lastUp >= 0 && this.lastUp < 6) this.patience = Math.min(90, this.patience * 2.2); this.lastUp = -1; this.avg = this.target; this.changes++; return true;
    }
    if (this.avg < this.target * 1.03 && this.scale < this.max - 1e-3) { this.good += dt; if (this.good > this.patience) { this.scale = Math.min(this.max, this.scale + this.step); this.hold = 1.0; this.good = 0; this.lastUp = 0; this.changes++; return true; } } else this.good = 0;
    return false;
  }
}
