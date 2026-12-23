/** How each landscape is lit and seen. Forest values are those the first two stages were made with. */
export interface Land {
  sky: string; /** Factor on the photographed sky, so that all skies are about equally bright. */ gain: number;
  /** Direct sunlight against the haze around it, and its colour. */ sun: number; sunColor: [number, number, number];
  /** Share of thin cloud over the photographed blue, and its brightness. */ veil: number; lift: number;
  exposure: number; fog: number; /** Sunbeams in the air. */ beams: number;
  /** Mountains on the horizon, 0-1. */ peaks: number;
  /** Snow on trees and plants below and above the snow line, 0-1. */ frost: [number, number]; /** Snowflakes in the air at the top, 0-1. */ flakes: number;
  ground: string[]; /** What a car's paint mirrors: share of the trees that stand around it in the forest, and the ground against the haze. */ mirror: { trees: number; ground: [number, number, number] };
}
export const ALPS_LAYERS = ['alps/asphalt', 'alps/snow', 'alps/rock', 'alps/ice', 'alps/alpgrass', 'alps/scree'];
const FOREST = ['packed', 'loose', 'stones', 'mud', 'grass', 'forest'];
export const LANDS: Record<'forest' | 'givre' | 'neiges', Land> = {
  forest: { sky: 'sky/sky.hdr', gain: 1, sun: 5.4, sunColor: [1, 0.95, 0.875], veil: 0.62, lift: 1.22, exposure: 1.20, fog: 0.0021, beams: 0.014, peaks: 0, frost: [0, 0], flakes: 0, ground: FOREST, mirror: { trees: 1, ground: [0.30, 0.285, 0.245] } },
  // Clear, cold afternoon: long shadows, deep blue shade
  givre: { sky: 'sky/givre.hdr', gain: 2.7, sun: 6.6, sunColor: [1, 0.86, 0.68], veil: 0.10, lift: 1.05, exposure: 0.92, fog: 0.0011, beams: 0.006, peaks: 1, frost: [0.35, 0.95], flakes: 0, ground: ALPS_LAYERS, mirror: { trees: 0.30, ground: [0.36, 0.37, 0.40] } },
  // The weather closes in: soft light through cloud
  neiges: { sky: 'sky/neiges.hdr', gain: 1.25, sun: 2.6, sunColor: [1, 0.93, 0.84], veil: 0.15, lift: 1.0, exposure: 0.88, fog: 0.0019, beams: 0.004, peaks: 0.8, frost: [0.45, 1], flakes: 1, ground: ALPS_LAYERS, mirror: { trees: 0.25, ground: [0.50, 0.52, 0.55] } },
};
export type LandId = keyof typeof LANDS;
/** The same places without a sun: stars, a trace of light in the sky, and otherwise only lamps. */
export const NIGHT: Pick<Land, 'sky' | 'gain' | 'sunColor' | 'veil' | 'lift' | 'exposure' | 'fog' | 'mirror'> & { air: [number, number, number] } = { sky: 'sky/night.hdr', gain: 0.0035, sunColor: [0, 0, 0], veil: 0.25, lift: 7, exposure: 1.0, fog: 0.0016, mirror: { trees: 0.6, ground: [0.2, 0.2, 0.2] }, air: [0.0016, 0.0021, 0.0034] };
