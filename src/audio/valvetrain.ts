import type { StreetProfile } from './street.ts';

const N = 512, wrap = N - 1, TAU = Math.PI * 2;
const unit = (v: number) => Math.max(0, Math.min(1, v));
const sine = Float32Array.from({ length: N }, (_, i) => Math.sin(TAU * i / N));

/** Valve opening and seating detail for one 720-degree cycle. No fundamental
 * combustion pulse here. The cylinder model already supplies that. Keep
 * the highest order below 8 kHz at the top speed of any of these engines.
 * Only the selected build owns tables. Nothing is allocated while playing. */
export class ValveTrain {
  private a = 0;
  private b = 0;
  private blend = 0;
  private load = 0;
  private volume = 0;
  private fanPhase = 0;
  shaft = 0;
  overlap = 0;
  breathing = 1;

  constructor(readonly profile: StreetProfile, private top: number,
              private waves = ValveTrain.build(profile)) {}

  /** Construct on the main thread at selection time and transfer ownership
   * to the audio thread. Standalone renderers can use the same generator. */
  static build(profile: StreetProfile): Float32Array<ArrayBuffer> {
    const waves = new Float32Array(6 * N);
    const count = profile.firing.length;
    // The harmonics repeat whenever the cylinder train advances by a
    // whole number of events on a table boundary. A five needs all 512
    // samples, a six needs 256, and an eight needs only 64.
    let period = N;
    while (period > 1 && (period / 2 * count) % N === 0) period /= 2;
    for (let band = 0; band < 3; band++) {
      for (let load = 0; load < 2; load++) {
        const offset = (band * 2 + load) * N;
        // The seating edge sharpens as valve speed rises. The two edges
        // meet the air at a different angle on the opening and closing ramps.
        const tilt = 0.58 + 0.091 * band + load * 0.074;
        let gain = profile.lift[band] * (load ? 1 : 0.38);
        for (let h = 2; h <= 12; h++) {
          const order = count * h;
          const open = Math.round(N * order * (0.25 - profile.lope * 0.012));
          const seat = Math.round(N * order * (0.58 + profile.lope * 0.026));
          for (let i = 0; i < period; i++) {
            const j = i * order;
            waves[offset + i] += gain * (sine[(j - open) & wrap] - 0.64 * sine[(j - seat) & wrap]);
          }
          gain *= tilt;
        }
        for (let width = period; width < N; width *= 2) {
          waves.copyWithin(offset + width, offset, offset + width);
        }
      }
    }
    return waves;
  }

  /** Smooth shaft acceleration separately from the transient pressure in
   * the manifold, so dumping boost never drops the whistle an octave at once. */
  update(rpm: number, load: number, throttle: number, spin: number, dt: number): void {
    const p = this.profile, turbine = p.turbo;
    if (turbine) {
      const flow = unit((rpm - turbine.onset + 1170) / 1880);
      const target = spin * (0.36 + 0.64 * flow * flow * (3 - 2 * flow));
      this.shaft += (target - this.shaft) * (1 - Math.exp(-dt / (target > this.shaft ? turbine.attack : turbine.coast)));
    }
    const rev = unit((rpm - p.idle) / (this.top - p.idle));
    this.overlap = p.lope * Math.max(0, 1 - rev * 4.5) * (1 - 0.77 * unit(load));
    this.breathing = p.rolloff ? 1 - 0.49 * unit((rpm - p.rolloff) / (this.top - p.rolloff)) : 1;
    this.a = rev < 0.5 ? 0 : N * 2;
    this.b = this.a + N * 2;
    this.blend = 2 * rev - this.a / (2 * N);
    this.load = unit(load * (0.4 + 0.6 * throttle));
    // The cams keep turning when the ignition cuts during a shift.
    this.volume = (0.73 + 0.27 * rev) * this.breathing;
  }

  private at(i: number): number {
    const p = this.waves, a = i + this.a, b = i + this.b;
    const low = p[a] + (p[a + N] - p[a]) * this.load;
    const high = p[b] + (p[b + N] - p[b]) * this.load;
    return low + (high - low) * this.blend;
  }

  /** The only clock is the cylinder phase, including through an RPM sweep. */
  sample(phase: number): number {
    const x = phase * N, i = x | 0, a = this.at(i);
    return (a + (this.at((i + 1) & wrap) - a) * (x - i)) * this.volume;
  }

  /** Belt-driven fan remains audible on lift. Step is in crank revolutions. */
  fan(step: number, rev: number, noise: number): number {
    this.fanPhase += step * this.profile.fan!;
    this.fanPhase -= Math.floor(this.fanPhase);
    const x = this.fanPhase * N, i = x | 0;
    const blade = sine[i] + (sine[(i + 1) & wrap] - sine[i]) * (x - i);
    return (0.006 + 0.055 * rev * rev) * (blade * (1 + 0.23 * noise) + 0.31 * noise);
  }
}
