/**
 * Everything that makes speed felt, in one place. Up to 50 km/h nothing is added at all, from 140 km/h on it is all there.
 * The menu level scales it: off 0, normal 0.5, strong 1.
 */
export const LEVELS: Record<string, number> = { off: 0, normal: 0.5, strong: 1 };
export const FROM = 50 / 3.6, FULL = 140 / 3.6;
export const FEEL = {
  /** Lens: degrees wider. Camera: metres closer, and higher, so that the road ahead stays in view over the roof. */
  fov: 10, closer: 0.80, higher: 0.26, ahead: 2.2,
  /** Metres the camera falls back per m/s2 of acceleration, and closes in under braking. */
  spring: 0.055,
  /** Radians of lean per m/s2 in corners, fine shake from the gravel, slow sway, nod on gear changes and bangs. */
  lean: 0.0030, shake: 0.0024, sway: 0.0030, nod: 0.0060,
  /** Blur towards the edges of the picture: extra length there, and the longest streak as a share of the picture. */
  edge: 1.5, streak: 0.050, vignette: 0.28, fringe: 0.005,
  /** Tail lamps: seconds of light behind the car, longest in metres. */
  trail: 0.062, trailMax: 2.4,
  /** Specks in the air (how visible), leaves whirled up per second. */
  specks: 0.38, leaves: 30,
  /** Sound: extra wind, air rushing past trees and poles. */
  wind: 0.35, pass: 1,
};
/** 0..level for a speed in m/s. */
export function rush(speed: number, level = 1): number { const t = Math.max(0, Math.min(1, (speed - FROM) / (FULL - FROM))); return level * t * t * (3 - 2 * t); }
