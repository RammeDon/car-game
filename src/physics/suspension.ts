/** One MacPherson corner for gravel: long travel, progressive spring, digressive damper, bump and droop stops. */
export interface CornerParams {
  /** Hub position relative to the centre of gravity at static ride height. */
  x: number; y: number; z: number;
  /** Wheel rates. */
  spring: number; springProg: number; preload: number;
  bumpLow: number; bumpHigh: number; bumpKnee: number;
  reboundLow: number; reboundHigh: number; reboundKnee: number;
  bumpTravel: number; droopTravel: number;
  arb: number;
  /** Height of the roll centre and anti-dive / anti-squat ratio. */
  rollCentre: number; anti: number;
  /** Static camber (rad, negative leans in), camber and toe change per metre of compression. */
  camber: number; camberGain: number; toeGain: number;
  unsprung: number;
}

function damper(v: number, low: number, high: number, knee: number): number {
  return v < knee ? v * low : knee * low + (v - knee) * high;
}

/** Spring, damper and stop force on the chassis, positive pushes it up. c = compression from static, v = compression speed. */
export function strutForce(p: CornerParams, c: number, v: number): number {
  let f = p.preload + p.spring * c + (c > 0 ? p.springProg * c * c : 0);
  f += v > 0 ? damper(v, p.bumpLow, p.bumpHigh, p.bumpKnee) : -damper(-v, p.reboundLow, p.reboundHigh, p.reboundKnee);
  const bs = c - (p.bumpTravel - 0.045);
  if (bs > 0) f += 60_000 * bs + 3_200_000 * bs * bs + (v > 0 ? 2500 * v * Math.min(1, bs / 0.03) : 0);
  const ds = -(p.droopTravel - 0.02) - c;
  if (ds > 0) f -= 90_000 * ds + (v < 0 ? -2500 * v * Math.min(1, ds / 0.02) : 0);
  return f;
}
