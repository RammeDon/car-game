import type { Voice } from './synth.ts';

/** Calibrations are in firing order. Banks give each pulse a collector,
 * separate from the crank angle. All intervals are seconds unless marked. */
export interface StreetProfile {
  firing: string;
  idle: number;
  /** Strength of uneven filling during cam overlap near idle. */
  lope: number;
  /** Fixed intake runner resonance and mouth resonance, in Hz. */
  inlet: [number, number];
  /** Valve seat overtones at idle, under midrange load, and near redline. */
  lift: [number, number, number];
  /** Exhaust layout, outlet length difference (m), crossover bleed and far tip level. */
  manifold?: { banks: string; extra: number; bleed: number; farGain?: number };
  /** Start of inlet restriction, in rpm, and the belt-driven fan blade order. */
  rolloff?: number;
  fan?: number;
  /** Gain of the existing sampled transients. Zero for atmospheric engines. */
  release: number; spool: number;
  /** Surge into boost, coast, peak blade pitch, release duration and vent filter. */
  turbo?: { onset: number; attack: number; coast: number; peak: number; decay: number; vent: number };
}
type StreetVoice = Voice & { street: StreetProfile };

/** Angles stay even. A cross-plane V8's uneven beats come from the routing
 * after the exhaust valves, not from moving the firing points. */
function engine(v: Omit<StreetVoice, 'order'>): StreetVoice {
  // Give every engine and profile the same property layout. Otherwise
  // switching between banks, turbo and fan configurations can force the JS
  // engine to recompile the hot sample loop on the audio thread.
  const p = v.street, count = p.firing.length;
  return {
    street: {
      firing: p.firing, idle: p.idle, lope: p.lope, inlet: p.inlet, lift: p.lift,
      manifold: p.manifold, rolloff: p.rolloff, fan: p.fan,
      release: p.release, spool: p.spool, turbo: p.turbo,
    },
    order: Array.from({ length: count }, (_, n) => 720 * n / count),
    pipes: v.pipes, gain: v.gain, dull: v.dull, top: v.top,
    turbine: v.turbine, open: v.open, floor: v.floor, tail: v.tail,
    rasp: v.rasp, bark: v.bark, body: v.body, intake: v.intake,
    gears: v.gears, valves: v.valves, level: v.level,
    overrun: v.overrun, secondary: v.secondary, twins: v.twins,
  };
}

export const streetVoices: Record<string, StreetVoice> = {
  // Hibiki, B-series hybrid, four open stacks and a second cam profile.
  car70: engine({
    street: { firing: '1342', idle: 1500, lope: 0.19, inlet: [482, 2270], lift: [0.03, 0.052, 0.14], release: 0, spool: 0 },
    pipes: [0.695, 0.813, 0.668, 0.826], gain: [1, 0.79, 0.98, 0.835], dull: [5900, 5390, 5780, 5520],
    top: 9000, turbine: 0, open: 1.31, floor: 91, tail: [0.0116, 0.00414],
    rasp: [2830, 1.35], bark: [730, 190, 1.31], body: [105, 179, 358, 712, 1610],
    intake: { low: [211, 176], roar: [512, 518], out: 1.44, in: 1.54, pulse: 1.66 },
    secondary: [6500, 165, 1540], gears: 0.43, valves: 1.07, level: 0.6368,
  }),
  // Taifu, early 4G63T. Short cast runners into a single turbine.
  car71: engine({
    street: { firing: '1342', idle: 1150, lope: 0.08, inlet: [323, 1640], lift: [0.043, 0.118, 0.06], release: 0.49, spool: 0.84,
      turbo: { onset: 3000, attack: 0.043, coast: 0.14, peak: 8690, decay: 0.132, vent: 3980 } },
    pipes: [0.35, 0.20, 0.31, 0.23], gain: [0.88, 1, 0.86, 0.95], dull: [2600, 3720, 2400, 3400],
    top: 7500, turbine: 0.92, open: 0.91, floor: 71, tail: [0.0128, 0.00505],
    rasp: [1700, 1.46], bark: [542, 110, 1.86], body: [89, 143, 257, 575, 924],
    intake: { low: [124, 84], roar: [313, 238], out: 1.3, in: 1.32, pulse: 2.26 },
    gears: 0.49, valves: 0.73, level: 0.5673,
  }),
  // Kiba, earlier RB26 on long tubular primaries with two larger turbos.
  car72: engine({
    street: { firing: '153624', idle: 1200, lope: 0.13, inlet: [498, 1930], lift: [0.046, 0.072, 0.112], release: 0.65, spool: 0.88,
      manifold: { banks: 'LRLRLR', extra: 0.312, bleed: 0.09 },
      turbo: { onset: 4000, attack: 0.129, coast: 0.237, peak: 6640, decay: 0.187, vent: 3160 } },
    pipes: [0.76, 0.61, 0.65, 0.705, 0.68, 0.74], gain: [0.91, 1, 0.99, 0.9, 0.94, 0.88], dull: [3680, 3420, 4100, 3350, 3800, 3080],
    top: 7900, turbine: 0.84, open: 1.08, floor: 85, tail: [0.0151, 0.00412],
    rasp: [2060, 1.41], bark: [1130, 330, 1.4], body: [90, 172, 282, 565, 1230],
    intake: { low: [161, 98], roar: [455, 357], out: 1.36, in: 1.41, pulse: 2.6 },
    twins: { changeover: 0, inlet: 1550, spool: 6640, split: 1.073, vent: 0.77 },
    gears: 0.62, valves: 0.93, level: 0.5858,
  }),
  // Tobiuo, 2.2-litre 5S-FE. Short exhaust, induction behind the seat.
  car73: engine({
    street: { firing: '1342', idle: 1050, lope: 0.32, inlet: [344, 1340], lift: [0.086, 0.09, 0.055], release: 0, spool: 0 },
    pipes: [0.535, 0.775, 0.51, 0.8], gain: [1, 0.81, 0.96, 0.82], dull: [3210, 2270, 3620, 2350],
    top: 8300, turbine: 0, open: 0.93, floor: 52, tail: [0.00645, 0.00295],
    rasp: [1220, 1.13], bark: [782, 140, 1.15], body: [77, 156, 251, 423, 870],
    intake: { low: [145, 105], roar: [293, 310], out: 1.61, in: 2.93, pulse: 2.4 },
    gears: 0.37, valves: 0.93, level: 0.7918,
  }),
  // Hachi, small turbo conversion. Compact hot side and a short open vent.
  car74: engine({
    street: { firing: '1342', idle: 1150, lope: 0.15, inlet: [660, 3040], lift: [0.046, 0.071, 0.145], release: 0.33, spool: 0.98,
      turbo: { onset: 3870, attack: 0.075, coast: 0.094, peak: 10550, decay: 0.054, vent: 5760 } },
    pipes: [0.336, 0.33, 0.313, 0.318], gain: [0.95, 1, 0.969, 0.99], dull: [3970, 5660, 4370, 4910],
    top: 7600, turbine: 0.68, open: 1.44, floor: 113, tail: [0.00518, 0.00188],
    rasp: [2350, 1.45], bark: [936, 221, 1.49], body: [137, 213, 412, 869, 1760],
    intake: { low: [242, 125], roar: [690, 527], out: 1.06, in: 2.24, pulse: 1.81 },
    gears: 0.54, valves: 1.18, overrun: 0.15, level: 0.7163,
  }),
  // Cottonmouth, ported GM 3800. The far bank goes round the sump.
  car75: engine({
    street: { firing: '165432', idle: 780, lope: 0.11, inlet: [322, 1430], lift: [0.09, 0.105, 0.067], release: 0, spool: 0,
      manifold: { banks: 'LRLRLR', extra: 0.44, bleed: 0.48 } },
    pipes: [0.42, 0.56, 0.345, 0.43, 0.49, 0.53], gain: [0.98, 0.84, 1, 0.92, 0.93, 0.82], dull: [3400, 2260, 3100, 2360, 2950, 2060],
    top: 6300, turbine: 0, open: 1.06, floor: 46, tail: [0.01472, 0.00473],
    rasp: [1450, 1.66], bark: [638, 207, 1.34], body: [64, 126, 207, 573, 1160],
    intake: { low: [125, 70], roar: [380, 273], out: 1.73, in: 1.64, pulse: 1.4 },
    gears: 0.35, valves: 0.79, level: 0.7670,
  }),
  // Boa, LS1. The adjacent 2/6 and 3/1 events hit the same collector.
  car76: engine({
    street: { firing: '18726543', idle: 760, lope: 0.2, inlet: [288, 1630], lift: [0.135, 0.166, 0.138], release: 0, spool: 0,
      manifold: { banks: 'LRLRRLRL', extra: 0.23, bleed: 0.33, farGain: 0.73 } },
    pipes: [0.86, 0.88, 0.85, 0.91, 0.862, 0.914, 0.83, 0.87], gain: [1, 0.83, 0.97, 0.89, 0.85, 0.95, 0.88, 0.99],
    dull: [4020, 3050, 3820, 3250, 2860, 4110, 2990, 3880],
    top: 6500, turbine: 0, open: 0.97, floor: 35, tail: [0.0148, 0.00624],
    rasp: [1300, 1.37], bark: [433, 113, 1.67], body: [57, 110, 231, 443, 873],
    intake: { low: [93, 98], roar: [312, 242], out: 1.33, in: 1.24, pulse: 1.67 },
    gears: 0.36, valves: 0.85, level: 0.5385,
  }),
  // Big Bend, flat-plane track V8. Matched headers, an X-pipe, alternating banks.
  car77: engine({
    street: { firing: '15483726', idle: 950, lope: 0.146, inlet: [571, 2730], lift: [0.07, 0.105, 0.156], release: 0, spool: 0,
      manifold: { banks: 'RLRLRLRL', extra: 0.037, bleed: 0.61 } },
    pipes: [0.609, 0.645, 0.598, 0.664, 0.622, 0.66, 0.614, 0.65], gain: [0.94, 1, 0.97, 0.96, 0.94, 0.98, 0.91, 0.97],
    dull: [5710, 6240, 5450, 5870, 5800, 6470, 5560, 6220],
    top: 8250, turbine: 0, open: 1.56, floor: 96, tail: [0.00935, 0.00391],
    rasp: [3230, 2.01], bark: [1520, 540, 1.89], body: [86, 186, 356, 733, 1450],
    intake: { low: [166, 142], roar: [628, 622], out: 1.4, in: 1.38, pulse: 1.56 },
    gears: 0.47, valves: 1.15, overrun: 0.15, level: 0.4518,
  }),
  // Six Gun, Buick LC2. The crossover feeds one large, slow turbine.
  car78: engine({
    street: { firing: '165432', idle: 950, lope: 0.17, inlet: [210, 1030], lift: [0.12, 0.145, 0.07], release: 0.25, spool: 0.83,
      manifold: { banks: 'LRLRLR', extra: 0.625, bleed: 0.7 },
      turbo: { onset: 3190, attack: 0.163, coast: 0.34, peak: 5390, decay: 0.175, vent: 2430 } },
    pipes: [0.32, 0.397, 0.455, 0.482, 0.37, 0.364], gain: [1, 0.76, 0.91, 0.77, 0.94, 0.87], dull: [2300, 1530, 2070, 1350, 2100, 1490],
    top: 6800, turbine: 1, open: 0.71, floor: 38, tail: [0.01591, 0.0071],
    rasp: [1040, 0.89], bark: [337, 66, 1.95], body: [52, 113, 174, 326, 740],
    intake: { low: [91, 64], roar: [265, 190], out: 1.32, in: 1.48, pulse: 1.9 },
    gears: 0.29, valves: 0.51, level: 0.5360,
  }),
  // Pike, Ford HO order. Loose cam, unequal paths, restricted upper range.
  car79: engine({
    street: { firing: '13726548', idle: 760, lope: 0.56, inlet: [207, 978], lift: [0.18, 0.152, 0.052], rolloff: 5100, release: 0, spool: 0,
      manifold: { banks: 'RRLRLLRL', extra: 0.351, bleed: 0.13, farGain: 0.54 } },
    pipes: [0.48, 0.679, 0.425, 0.747, 0.542, 0.68, 0.729, 0.49], gain: [0.83, 0.79, 1, 0.72, 0.93, 0.96, 0.77, 0.94],
    dull: [1770, 1610, 2440, 1740, 2190, 2070, 1530, 2350],
    top: 6500, turbine: 0, open: 0.78, floor: 27, tail: [0.0176, 0.0062],
    rasp: [942, 1.16], bark: [290, 122, 1.41], body: [50, 93, 158, 289, 688],
    intake: { low: [86, 50], roar: [230, 181], out: 1.21, in: 1.75, pulse: 2.07 },
    gears: 0.32, valves: 0.76, level: 0.5756,
  }),
  // Spuk, opposing banks, individual throttles. Eleven blades at 1.67x crank speed.
  car80: engine({
    street: { firing: '162435', idle: 1050, lope: 0.19, inlet: [425, 2170], lift: [0.09, 0.136, 0.128], fan: 18.37, release: 0, spool: 0,
      manifold: { banks: 'LRLRLR', extra: 0.073, bleed: 0.23 } },
    pipes: [0.665, 0.68, 0.57, 0.602, 0.633, 0.646], gain: [0.99, 0.91, 1, 0.96, 0.97, 0.88], dull: [4550, 3780, 5270, 4240, 4560, 4350],
    top: 8300, turbine: 0, open: 1.26, floor: 59, tail: [0.00691, 0.00282],
    rasp: [2410, 1.41], bark: [815, 207, 1.27], body: [81, 151, 320, 645, 1309],
    intake: { low: [217, 134], roar: [503, 477], out: 1.86, in: 2.45, pulse: 2.24 },
    gears: 0.46, valves: 1.32, level: 0.6074,
  }),
  // Sula, Audi 20V five. Five equally spaced events give the engine its 2.5 order.
  car81: engine({
    street: { firing: '12453', idle: 1100, lope: 0.15, inlet: [381, 1530], lift: [0.06, 0.11, 0.128], release: 0.48, spool: 0.75,
      turbo: { onset: 3650, attack: 0.092, coast: 0.192, peak: 7450, decay: 0.106, vent: 4090 } },
    pipes: [0.462, 0.483, 0.41, 0.436, 0.467], gain: [0.96, 0.98, 0.97, 0.94, 1], dull: [3090, 4120, 3710, 3450, 4390],
    top: 8000, turbine: 0.8, open: 1.18, floor: 58, tail: [0.01472, 0.00645],
    rasp: [1500, 1.36], bark: [399, 140, 1.61], body: [85, 166, 272, 633, 1250],
    intake: { low: [156, 99], roar: [445, 295], out: 1.42, in: 1.53, pulse: 1.95 },
    gears: 0.55, valves: 0.91, level: 0.4598,
  }),
  // Pique, 16V mechanical race cams. Rough below the power band, no VTEC step.
  car82: engine({
    street: { firing: '1342', idle: 1700, lope: 0.445, inlet: [588, 3320], lift: [0.078, 0.116, 0.17], release: 0, spool: 0 },
    pipes: [0.835, 0.808, 0.794, 0.82], gain: [1, 0.885, 0.99, 0.865], dull: [6420, 5970, 6680, 6220],
    top: 9600, turbine: 0, open: 1.43, floor: 67, tail: [0.00953, 0.00483],
    rasp: [2600, 1.93], bark: [1573, 388, 1.5], body: [115, 241, 391, 941, 1720],
    intake: { low: [238, 205], roar: [638, 603], out: 1.96, in: 2.09, pulse: 2.6 },
    gears: 0.49, valves: 1.35, overrun: 0.16, level: 0.5980,
  }),
  // Krahe, five valves per cylinder and a short recirculation path.
  car83: engine({
    street: { firing: '1342', idle: 1150, lope: 0.06, inlet: [335, 1700], lift: [0.059, 0.075, 0.091], release: 0.16, spool: 0.53,
      turbo: { onset: 3020, attack: 0.025, coast: 0.063, peak: 9520, decay: 0.042, vent: 2240 } },
    pipes: [0.231, 0.218, 0.221, 0.243], gain: [0.96, 0.97, 0.99, 1], dull: [3580, 3710, 3790, 3500],
    top: 7600, turbine: 0.97, open: 0.96, floor: 67, tail: [0.00823, 0.00332],
    rasp: [1550, 0.92], bark: [427, 131, 1.86], body: [106, 215, 381, 721, 1370],
    intake: { low: [188, 88], roar: [457, 318], out: 1.02, in: 2.42, pulse: 1.39 },
    gears: 0.34, valves: 0.66, level: 0.4913,
  }),
  // Riss, large competition turbine and an unequal two-into-one collector.
  car84: engine({
    street: { firing: '1342', idle: 1200, lope: 0.25, inlet: [283, 1130], lift: [0.085, 0.106, 0.123], release: 0.74, spool: 0.67,
      manifold: { banks: 'LRLR', extra: 0.207, bleed: 0.41 },
      turbo: { onset: 3710, attack: 0.11, coast: 0.163, peak: 6820, decay: 0.115, vent: 3420 } },
    pipes: [0.54, 0.61, 0.525, 0.66], gain: [0.98, 0.82, 1, 0.76], dull: [3230, 1900, 3470, 1750],
    top: 7900, turbine: 0.87, open: 0.84, floor: 37, tail: [0.01425, 0.00638],
    rasp: [1720, 1.88], bark: [491, 139, 1.66], body: [70, 135, 192, 456, 950],
    intake: { low: [117, 70], roar: [315, 215], out: 1.53, in: 2.09, pulse: 2.11 },
    gears: 0.44, valves: 0.82, level: 0.5630,
  }),
};

export function streetProfile(id: string): StreetProfile | undefined { return streetVoices[id]?.street; }
