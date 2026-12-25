import { type GroundSample, KIND, SURFACES } from './surface.ts';

/**
 * Gravel tyre: combined slip with relaxation length, load sensitivity and
 * ploughing of loose stone.
 *
 * Slip is relative to the faster of road speed and tread speed, so launch
 * wheelspin, locked wheels and standstill all stay well defined.
 */
export interface TyreParams {
  radius: number;
  /** Relaxation lengths in metres. */
  relaxLong: number;
  relaxLat: number;
  /** Factor on all grip. */
  grip: number;
  /** Nominal load and friction loss per doubling of load. */
  fz0: number;
  loadSens: number;
  /** Vertical stiffness and damping. */
  kz: number;
  cz: number;
  /** Set in the workshop. Pressure in steps from the factory's: more helps on hard ground, less on loose. Wheel tilt: more grip across against less along. */
  press?: number; lat?: number; long?: number;
}
/** What `n` steps of pressure do to the grip on this ground. */
export function pressed(n: number, g: Pick<GroundSample, 'mu' | 'loose'>): number {
  const t = Math.max(0, Math.min(1, (g.mu - 0.82) / 0.2)), hard = (-0.35 - 0.65 * g.loose) * (1 - t) + (1 - 2.4 * g.loose) * t; return 1 + 0.0040 * n * hard - 0.00015 * n * n;
}

/** Where street tyres stand on tarmac, 0-1, for the shape of their grip. */
const PAVED = SURFACES[KIND.asphalt].street;
/**
 * The same ground under street tyres. On tarmac they hold more, hold it at a smaller angle, and let go little by little: rubber that lies flat does not walk on its blocks as a rally tyre does.
 * On everything loose, on snow and on ice there is only less of everything. Changes the sample, so that hands, feet, simulated drivers and sound all meet the ground as this car does.
 */
export function onStreet(g: GroundSample): void {
  const t = Math.max(0, Math.min(1, (g.street - 1) / (PAVED - 1))); g.mu *= g.street; g.latPeak *= 1 - 0.14 * t; g.longPeak *= 1 - 0.06 * t; g.residual += (0.90 - g.residual) * t; g.bite += (1.04 - g.bite) * t; g.plow *= 0.8;
}

export const GRAVEL_TYRE: TyreParams = {
  grip: 1,
  radius: 0.322, relaxLong: 0.11, relaxLat: 0.19, fz0: 3400, loadSens: 0.085, kz: 235_000, cz: 900,
};

export interface TyreState { sx: number; sy: number }
export interface TyreForce { fx: number; fy: number; mz: number; slip: number; slipSpeed: number }

/** Pull lost by a wheel that spins 14 m/s too fast. */
const DIG = 0.10;
/**
 * Normalised friction curve: 1 at s = 1, falls to `res` for large s.
 * Same shape as the magic formula with C and B solved from the peak and residual.
 */
export function frictionCurve(s: number, res: number): number {
  const C = 2 - (2 / Math.PI) * Math.asin(res);
  const B = Math.tan(Math.PI / (2 * C));
  return Math.sin(C * Math.atan(B * s));
}

/**
 * @param st   relaxed slip state, updated in place
 * @param vx   contact patch speed along the wheel heading
 * @param vy   contact patch speed to the wheel's left
 * @param vt   tread speed (angular velocity x radius)
 * @param camberSlip small slip offset from camber
 */
export function tyreForce(
  p: TyreParams, g: GroundSample, st: TyreState, vx: number, vy: number, vt: number,
  fz: number, camberSlip: number, h: number, out: TyreForce,
): void {
  if (fz <= 0) {
    st.sx *= 0.98; st.sy *= 0.98;
    out.fx = out.fy = out.mz = out.slip = 0; out.slipSpeed = 0;
    return;
  }
  const svx = vt - vx, svy = -vy;
  const vr = Math.max(Math.abs(vx), Math.abs(vt), 0.45 * Math.abs(vy));
  st.sx = (st.sx + svx * h / p.relaxLong) / (1 + vr * h / p.relaxLong);
  st.sy = (st.sy + svy * h / p.relaxLat) / (1 + vr * h / p.relaxLat);
  if (st.sx > 1.2) st.sx = 1.2; else if (st.sx < -1.2) st.sx = -1.2;
  if (st.sy > 2.2) st.sy = 2.2; else if (st.sy < -2.2) st.sy = -2.2;

  const sx = st.sx, sy = st.sy + camberSlip;
  const nx = sx / g.longPeak, ny = sy / g.latPeak;
  const s = Math.hypot(nx, ny);
  const slipSpeed = Math.hypot(svx, svy);
  out.slip = s; out.slipSpeed = slipSpeed;

  // Gravel gives way under extreme load: past about twice the normal wheel load the ground shears off instead of holding. Without this a
  // wheel landing sideways in a ditch holds with 5 g and trips the car over
  const load = fz / p.fz0, held = load > 1.9 ? 1.9 + 0.8 * (1 - Math.exp((1.9 - load) / 0.8)) : load, fh = held * p.fz0;
  const mu = g.mu * p.grip * (p.press ? pressed(p.press, g) : 1) * (1 - p.loadSens * Math.log2(Math.max(held, 0.15)));
  let fx = 0, fy = 0;
  if (s > 1e-6) {
    const f = mu * fh * frictionCurve(s, g.residual);
    // Below the peak the force follows normalised slip, when sliding it opposes the real sliding direction.
    const w = Math.min(1, Math.max(0, (s - 1) / 2.5));
    let dx = nx / s, dy = ny / s;
    const m = Math.hypot(sx, sy) || 1;
    dx = dx * (1 - w) + (sx / m) * w; dy = dy * (1 - w) + (sy / m) * w;
    const n = Math.hypot(dx, dy) || 1;
    fx = f * dx / n; fy = f * dy / n;
    // A wheel that spins much faster than the car moves digs in or smokes instead of pulling
    const over = Math.abs(vt) - Math.abs(vx); if (over > 5 && vt * vx > -1) fx *= 1 - DIG * Math.min(1, (over - 5) / 9);
    if (svx * vx < 0) fx *= g.bite; // turning slower than the road goes by: braking
  }
  // Ploughing: a sliding tyre pushes a wedge of loose stone in front of it.
  if (g.plow > 0 && slipSpeed > 0.3) {
    const amount = Math.min(1, Math.max(0, (s - 0.5) / 1.1)) * Math.min(1, slipSpeed / 4);
    const pf = g.plow * fh * amount * Math.sqrt(Math.max(held, 0.2)) / slipSpeed;
    fx += pf * svx * 0.7; fy += pf * svy;
  }
  if (p.lat !== undefined) { fx *= p.long!; fy *= p.lat; }
  // Damping for a calm standstill.
  const slow = Math.max(0, 1 - Math.hypot(vx, vy) / 1.5);
  if (slow > 0) {
    const lim = mu * fz * 0.25, c = 1800 * slow;
    fx += Math.max(-lim, Math.min(lim, svx * c)); fy += Math.max(-lim, Math.min(lim, svy * c));
  }
  out.fx = fx; out.fy = fy;
  // Self-aligning moment: the pneumatic trail collapses as the tyre slides.
  const trail = 0.045 * Math.max(0, 1 - Math.abs(ny) / 1.6);
  out.mz = -fy * trail;
}
