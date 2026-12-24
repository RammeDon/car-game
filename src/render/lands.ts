/** How each landscape is lit and seen. Forest values are those the first two stages were made with. */
export interface Land {
  sky: string; /** What the ground throws back up, against the haze: forest floor little, snow nearly everything. */ bounce: [number, number, number]; /** Width of the soft edge of nearby shadows: small under a low, clear sun, wide under cloud. */ soft: number; /** Factor on the photographed sky, so that all skies are about equally bright. */ gain: number;
  /** Direct sunlight against the haze around it, and its colour. */ sun: number; sunColor: [number, number, number];
  /** Share of thin cloud over the photographed blue, and its brightness. */ veil: number; lift: number;
  exposure: number; fog: number; /** Sunbeams in the air. */ beams: number;
  /** Mountains on the horizon, 0-1. */ peaks: number; /** Another picture of them than the winter Alps, see tools/assets/peaks.py, and its colour. */ horizon?: string; range?: [number, number, number];
  /** Snow on trees and plants below and above the snow line, 0-1. */ frost: [number, number]; /** Snowflakes in the air at the top, 0-1. */ flakes: number;
  /** Least height of the sun in degrees: one that stands on the horizon lights nothing. */ sunAbove?: number; /** Trees of its own, see tools/assets/groves.py. */ grove?: 'touge' | 'hellas' | 'midvinter'; /** How dead and yellow the grass is, 0-1, and the colour of dust. Grass is straw in winter anyway. */ parched?: number; dust?: [number, number, number]; /** See U.leaves. */ leaves?: [number, number, number, number];
  ground: string[]; /** What a car's paint mirrors: share of the trees that stand around it in the forest, and the ground against the haze. */ mirror: { trees: number; ground: [number, number, number] };
}
export const ALPS_LAYERS = ['alps/asphalt', 'alps/snow', 'alps/rock', 'alps/ice', 'alps/alpgrass', 'alps/scree'];
const FOREST = ['packed', 'loose', 'stones', 'mud', 'grass', 'forest'];
const PASS = ['asphalt', 'concrete', 'rock', 'leaves', 'green', 'moss'].map(k => `touge/${k}`), DRY = ['packed', 'loose', 'stones', 'rock', 'earth', 'grass'].map(k => `hellas/${k}`);
export const LANDS: Record<'forest' | 'givre' | 'neiges' | 'touge' | 'hellas' | 'midvinter', Land> = {
  forest: { sky: 'sky/sky.hdr', bounce: [0.20, 0.19, 0.13], soft: 4.5, gain: 1, sun: 5.4, sunColor: [1, 0.95, 0.875], veil: 0.45, lift: 0.92, exposure: 1.22, fog: 0.0021, beams: 0.014, peaks: 0, frost: [0, 0], flakes: 0, ground: FOREST, mirror: { trees: 1, ground: [0.30, 0.285, 0.245] } },
  // Clear, cold afternoon: long shadows, deep blue shade
  givre: { sky: 'sky/givre.hdr', bounce: [0.42, 0.41, 0.40], soft: 2.2, gain: 2.7, sun: 6.6, sunColor: [1, 0.86, 0.68], veil: 0.10, lift: 1.05, exposure: 1.02, fog: 0.0011, beams: 0.006, peaks: 1, frost: [0.35, 0.95], flakes: 0, ground: ALPS_LAYERS, mirror: { trees: 0.30, ground: [0.36, 0.37, 0.40] } },
  // The weather closes in: soft light through cloud
  neiges: { sky: 'sky/neiges.hdr', bounce: [0.70, 0.73, 0.78], soft: 8, gain: 1.25, sun: 2.6, sunColor: [1, 0.93, 0.84], veil: 0.15, lift: 1.0, exposure: 0.88, fog: 0.0019, beams: 0.004, peaks: 0.8, frost: [0.45, 1], flakes: 1, ground: ALPS_LAYERS, mirror: { trees: 0.25, ground: [0.50, 0.52, 0.55] } },
  // A late summer afternoon after rain: the sun comes in flat between the trunks
  touge: { sky: 'sky/touge.hdr', bounce: [0.27, 0.32, 0.18], soft: 1.7, gain: 3.6, sun: 4.3, sunColor: [1, 0.885, 0.70], veil: 0.08, lift: 0.80, exposure: 1.42, fog: 0.0017, beams: 0.010, peaks: 1, horizon: 'peaks_touge', range: [0.74, 0.96, 0.42], frost: [0, 0], flakes: 0, sunAbove: 31, grove: 'touge', leaves: [0.72, 0.68, 0.46, 0.42], ground: PASS, mirror: { trees: 1, ground: [0.22, 0.23, 0.18] } },
  // Noon in September: hard light, short shadows, dust in the air
  hellas: { sky: 'sky/hellas.hdr', bounce: [0.50, 0.42, 0.30], soft: 2.4, gain: 1.0, sun: 4.3, sunColor: [1, 0.955, 0.86], veil: 0.06, lift: 0.95, exposure: 1.34, fog: 0.0013, beams: 0.003, peaks: 1, horizon: 'peaks_hellas', range: [1.42, 1.10, 0.62], frost: [0, 0], flakes: 0, grove: 'hellas', leaves: [1.02, 0.84, 0.72, 0.46], parched: 1, dust: [0.90, 0.76, 0.56], ground: DRY, mirror: { trees: 0.30, ground: [0.52, 0.43, 0.30] } },
  // A February noon in Värmland: the sun gets as far as the tops of the trees and between them, and no further
  midvinter: { sky: 'sky/midvinter.hdr', bounce: [0.54, 0.54, 0.57], soft: 2.0, gain: 0.82, sun: 19, sunColor: [1, 0.86, 0.70], veil: 0.0, lift: 1.0, exposure: 0.60, fog: 0.0017, beams: 0.0010, peaks: 0, frost: [0.62, 0.92], flakes: 0, sunAbove: 19, grove: 'midvinter', leaves: [1, 1, 1, 0.8], ground: ALPS_LAYERS, mirror: { trees: 0.9, ground: [0.52, 0.54, 0.60] } },
};
export type LandId = keyof typeof LANDS;
/** The same places without a sun: stars, a trace of light in the sky, and otherwise only lamps. */
export const NIGHT: Pick<Land, 'sky' | 'bounce' | 'gain' | 'sunColor' | 'veil' | 'lift' | 'exposure' | 'fog' | 'mirror'> & { air: [number, number, number] } = { sky: 'sky/night.hdr', bounce: [0.20, 0.19, 0.13], gain: 0.0035, sunColor: [0, 0, 0], veil: 0.25, lift: 7, exposure: 1.0, fog: 0.0016, mirror: { trees: 0.6, ground: [0.2, 0.2, 0.2] }, air: [0.0016, 0.0021, 0.0034] };
