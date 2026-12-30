import type { StreetLook } from '../render/custom.ts';
import { PARTS } from '../physics/performance.ts';
import { MAPS, type Tune } from './tuning.ts';

// Save indices, never CSS supplied by a save file.
const palette = {
  Stock: '', Arctic: '#eeeeeb', Graphite: '#454951', Onyx: '#121318', Silver: '#aeb6bf',
  Scarlet: '#eb212b', Copper: '#c95b26', Tangerine: '#ff7514', Sunburst: '#ffcb13',
  Lime: '#aaff12', Jade: '#06c47c', Lagoon: '#008485', Cyan: '#00edff',
  Glacier: '#6dbafa', Cobalt: '#164fff', Indigo: '#3824ac', Violet: '#923aff',
  Fuchsia: '#ff18bc', Rose: '#ff81ab', Champagne: '#cfb482', Bronze: '#92562f',
};
export const colours = Object.values(palette);
const swatches = Object.keys(palette);
export interface Choice { key: string; label: string; picks: string[]; colour?: boolean; requires?: string }
const part = (key: string, label: string, ...options: string[]): Choice => ({ key, label, picks: ['Stock', ...options] });
const colour = (key: string, label: string): Choice => ({ key, label, picks: swatches, colour: true });
const names = { engine: 'Engine', ecu: 'ECU', turbo: 'Turbo', transmission: 'Transmission', suspension: 'Suspension', tyres: 'Tyres', brakes: 'Brakes', weight: 'Weight reduction', nitrous: 'Nitrous', aero: 'Aerodynamics' };
const maps = ['ECU / Low rpm', 'ECU / Mid rpm', 'ECU / High rpm', 'Boost / Low rpm', 'Boost / Mid rpm', 'Boost / High rpm', 'Front downforce', 'Rear downforce', 'Nitrous strength'];
export const sections: Record<string, Choice[]> = {
  Body: [
    part('front', 'Front bumper', 'Street lip', 'Carbon splitter', 'GT air dam'),
    part('rear', 'Rear bumper', 'Valance', 'Diffuser', 'Race diffuser'),
    part('skirts', 'Side skirts', 'Painted', 'Carbon', 'Stepped'),
    part('hood', 'Hood', 'Twin vents', 'Ram intake', 'Carbon vented'),
    part('spoiler', 'Spoiler', 'Low bridge', 'GT wing', 'Double deck'),
    part('exhaust', 'Exhaust', 'Chrome', 'Burnt titanium', 'Twin tips'),
    part('roof', 'Roof scoop', 'Low scoop', 'Twin scoop', 'Carbon scoop'),
    part('arches', 'Wide arches', 'Painted flares', 'Carbon flares'),
    part('rims', 'Rims', 'Five spoke', 'Split spoke', 'Mesh', 'Turbine'),
  ],
  Paint: [
    colour('paint', 'Body paint'), { key: 'finish', label: 'Finish', picks: ['Gloss', 'Metallic', 'Matte', 'Pearl'] },
    colour('rimColor', 'Rim paint'), part('tint', 'Window tint', 'Smoke', 'Midnight', 'Bronze'),
    part('lights', 'Headlights', 'Ice', 'Amber', 'Violet'), colour('neon', 'Underglow'),
  ],
  Vinyl: ['', '2', '3', '4'].flatMap((suffix, i) => [
    part('vinyl' + suffix, 'Layer ' + (i + 1), 'Stripes', 'Slash', 'Flames', 'Checkers', 'Sweep'),
    colour('vinylColor' + suffix, 'Ink ' + (i + 1)),
  ]),
  Performance: PARTS.map(k => part('part_' + k, names[k], 'Street', 'Pro', 'Extreme')),
  Dyno: MAPS.map((k, i) => ({ key: 'map_' + k, label: maps[i], picks: [],
    requires: 'part_' + (i < 3 ? 'ecu' : i < 6 ? 'turbo' : i < 8 ? 'aero' : 'nitrous') })),
};
export const visual = [...sections.Body, ...sections.Paint, ...sections.Vinyl];
export function index(item: Choice, data: Tune): number {
  const n = data[item.key];
  return Number.isInteger(n) && n >= 0 && n < item.picks.length ? n : 0;
}
export function appearance(data: Tune): Partial<StreetLook> {
  const result: Record<string, string | number> = {};
  for (const item of visual) {
    const n = index(item, data);
    if (n) result[item.key] = item.colour ? colours[n] : n;
  }
  return result;
}
