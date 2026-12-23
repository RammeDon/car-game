/** Driving help. Every value 0 = off. */
export interface Aids {
  /** How much opposite lock the car finds by itself when it slides, 0-1. At 0 the wheel does exactly what the player does. */
  counter: number;
  /** Slide angle (rad) that is allowed with the wheel held into the corner. */
  angle: number;
  /** 1: the wheel turns as far as corner and speed call for. 0: the hands alone, full stick reaches just past the best grip, see Control.range. */
  limit: number;
  /** 1: the brake pedal eases off before the wheels lock. */
  brake: number;
  /** 1: the throttle eases off when the wheels spin. */
  traction: number;
}
const S = (deg: number) => deg / 57.3;
export const ANGLES: Record<string, number> = { small: 0.32, large: S(58), free: S(75) };
export const PRESETS: Record<string, Aids> = {
  full: { counter: 1, angle: ANGLES.small, limit: 1, brake: 1, traction: 0 },
  slides: { counter: 0.85, angle: ANGLES.large, limit: 0.75, brake: 1, traction: 0 },
  off: { counter: 0, angle: ANGLES.free, limit: 0, brake: 0, traction: 0 },
};
/** The same as menu settings, so that picking a preset fills in the single settings below it. */
export const PRESET_SETTINGS: Record<string, Record<string, string>> = {
  full: { aidCounter: '1', aidAngle: 'small', aidLimit: '1', aidBrake: '1', aidTraction: '0' },
  slides: { aidCounter: '0.85', aidAngle: 'large', aidLimit: '0.75', aidBrake: '1', aidTraction: '0' },
  off: { aidCounter: '0', aidAngle: 'free', aidLimit: '0', aidBrake: '0', aidTraction: '0' },
};
export function aidsFrom(s: Record<string, string>): Aids {
  const p = PRESET_SETTINGS[s.help] ?? PRESET_SETTINGS.full, v = (k: string) => s.help === 'custom' ? s[k] ?? PRESET_SETTINGS.full[k] : p[k];
  return { counter: Number(v('aidCounter')), angle: ANGLES[v('aidAngle')] ?? ANGLES.small, limit: Number(v('aidLimit')), brake: Number(v('aidBrake')), traction: Number(v('aidTraction')) };
}
