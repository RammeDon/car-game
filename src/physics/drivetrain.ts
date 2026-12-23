/**
 * Driveline solved with clamped impulses: engine - clutch - gearbox - planetary centre differential - plated front and rear LSDs - four
 * wheels. A front share of 0 or 1 makes it a car with one driven axle: nothing reaches the other one.
 * Every coupling removes a speed difference but never exceeds its torque capacity,
 * so locked, slipping and open states need no special cases.
 */
export interface DrivetrainParams {
  gears: number[]; reverse: number; final: number;
  /** Torque share to the front axle through the centre differential. */
  frontShare: number;
  /** Lock torque: preload plus a share of the input torque, power and coast side. */
  frontLsd: { preload: number; power: number; coast: number };
  rearLsd: { preload: number; power: number; coast: number };
  /** Centre lock capacity in Nm at 100 %. */
  centreMax: number; centrePreload: number;
  clutchMax: number; wheelInertia: number; gearboxInertia: number; efficiency: number;
}

export const RALLY_DRIVETRAIN: DrivetrainParams = {
  gears: [3.2, 2.2, 1.68, 1.35, 1.12, 0.96], reverse: 3.3, final: 4.44,
  frontShare: 0.45,
  frontLsd: { preload: 60, power: 0.22, coast: 0.10 },
  rearLsd: { preload: 90, power: 0.42, coast: 0.30 },
  centreMax: 1500, centrePreload: 80,
  clutchMax: 950, wheelInertia: 1.25, gearboxInertia: 0.012, efficiency: 0.92,
};

/** Number 30: rear wheels only, a hard-working differential. */
export const REAR_DRIVE: DrivetrainParams = {
  gears: [3.40, 2.48, 1.93, 1.57, 1.31, 1.11], reverse: 3.4, final: 4.55, frontShare: 0,
  frontLsd: { preload: 0, power: 0, coast: 0 }, rearLsd: { preload: 85, power: 0.44, coast: 0.24 },
  centreMax: 0, centrePreload: 0, clutchMax: 620, wheelInertia: 1.10, gearboxInertia: 0.010, efficiency: 0.93,
};
/** Number 6: front wheels only, short gears for an engine that needs revs. */
export const FRONT_DRIVE: DrivetrainParams = {
  gears: [3.50, 2.57, 2.00, 1.61, 1.33, 1.11], reverse: 3.5, final: 5.15, frontShare: 1,
  frontLsd: { preload: 100, power: 0.36, coast: 0.12 }, rearLsd: { preload: 0, power: 0, coast: 0 },
  centreMax: 0, centrePreload: 0, clutchMax: 430, wheelInertia: 1.0, gearboxInertia: 0.007, efficiency: 0.93,
};

export class Drivetrain {
  /** Wheel speeds FL, FR, RL, RR in rad/s. */
  w = new Float64Array(4);
  gear = 1;
  /** Torque carried by the clutch and by each lock, for telemetry and sound. */
  clutchTorque = 0; centreTorque = 0;
  axleTorque: [number, number] = [0, 0];
  centreLock = 0;
  private lastIn = 0;
  constructor(public p: DrivetrainParams = RALLY_DRIVETRAIN) {}

  ratio(g = this.gear): number { return g === 0 ? 0 : (g > 0 ? this.p.gears[g - 1] : -this.p.reverse) * this.p.final; }

  /** Gearbox input speed implied by the wheels. */
  inputSpeed(share = this.p.frontShare, g = this.gear): number {
    const w = this.w;
    return this.ratio(g) * (share * (w[0] + w[1]) * 0.5 + (1 - share) * (w[2] + w[3]) * 0.5);
  }

  /**
   * @param ext    external wheel torques (tyre reaction, rolling resistance)
   * @param brake  brake torque capacity per wheel
   * @returns new engine speed
   */
  solve(h: number, engineW: number, engineInertia: number, engineTorque: number, clutch: number,
    ext: Float64Array, brake: Float64Array, centreCmd: number, handbrake: boolean): number {
    const p = this.p, w = this.w;
    const G = this.ratio();
    const share = handbrake && p.frontShare > 0 ? 1 : p.frontShare; // the handbrake opens the centre differential, where there is one
    const iw = 1 / (p.wheelInertia + p.gearboxInertia * G * G * 0.25);
    engineW += engineTorque / engineInertia * h;
    for (let i = 0; i < 4; i++) w[i] += ext[i] * iw * h;

    const cf = G * share * 0.5, cr = G * (1 - share) * 0.5;
    const invE = 1 / engineInertia;
    const invD = (2 * cf * cf + 2 * cr * cr) * iw;
    const clutchLim = p.clutchMax * clutch * h;
    const tin = Math.abs(this.lastIn);
    const powerSide = this.lastIn >= 0;
    const inF = tin * Math.abs(G) * share, inR = tin * Math.abs(G) * (1 - share);
    const limF = (p.frontLsd.preload + inF * (powerSide ? p.frontLsd.power : p.frontLsd.coast)) * h;
    const limR = (p.rearLsd.preload + inR * (powerSide ? p.rearLsd.power : p.rearLsd.coast)) * h;
    const limC = handbrake ? 0 : (p.centrePreload + p.centreMax * centreCmd) * h;
    this.centreLock = handbrake ? 0 : centreCmd;

    let jc = 0, jf = 0, jr = 0, jx = 0;
    const jb0 = brake[0] * h, jb1 = brake[1] * h, jb2 = brake[2] * h, jb3 = brake[3] * h;
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (let it = 0; it < 6; it++) {
      if (G !== 0 && clutchLim > 0) {
        const wd = cf * (w[0] + w[1]) + cr * (w[2] + w[3]);
        let j = (engineW - wd) / (invE + invD);
        const n = Math.max(-clutchLim, Math.min(clutchLim, jc + j)); j = n - jc; jc = n;
        engineW -= j * invE;
        w[0] += cf * j * iw; w[1] += cf * j * iw; w[2] += cr * j * iw; w[3] += cr * j * iw;
      }
      { // centre lock couples the axle speeds
        let j = ((w[2] + w[3]) - (w[0] + w[1])) * 0.5 / iw;
        const n = Math.max(-limC, Math.min(limC, jx + j)); j = n - jx; jx = n;
        w[0] += 0.5 * j * iw; w[1] += 0.5 * j * iw; w[2] -= 0.5 * j * iw; w[3] -= 0.5 * j * iw;
      }
      { let j = (w[0] - w[1]) * 0.5 / iw; const n = Math.max(-limF, Math.min(limF, jf + j)); j = n - jf; jf = n; w[0] -= j * iw; w[1] += j * iw; }
      { let j = (w[2] - w[3]) * 0.5 / iw; const n = Math.max(-limR, Math.min(limR, jr + j)); j = n - jr; jr = n; w[2] -= j * iw; w[3] += j * iw; }
      { let j = -w[0] / iw; const n = Math.max(-jb0, Math.min(jb0, b0 + j)); w[0] += (n - b0) * iw; b0 = n; }
      { let j = -w[1] / iw; const n = Math.max(-jb1, Math.min(jb1, b1 + j)); w[1] += (n - b1) * iw; b1 = n; }
      { let j = -w[2] / iw; const n = Math.max(-jb2, Math.min(jb2, b2 + j)); w[2] += (n - b2) * iw; b2 = n; }
      { let j = -w[3] / iw; const n = Math.max(-jb3, Math.min(jb3, b3 + j)); w[3] += (n - b3) * iw; b3 = n; }
    }
    this.clutchTorque = jc / h; this.centreTorque = jx / h;
    this.axleTorque[0] = (jc * G * share + jx) / h; this.axleTorque[1] = (jc * G * (1 - share) - jx) / h;
    this.lastIn += (this.clutchTorque - this.lastIn) * Math.min(1, h / 0.02);
    return engineW;
  }
}
