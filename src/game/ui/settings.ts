import { CARS } from '../cars.ts';
import { PRESET_SETTINGS } from '../aids.ts';

/** One line on the options screen. A `bar` runs from `least` or 0 to `most` or 1. */
export interface Setting { key: string; name: string; start: string; options?: [value: string, name: string][]; bar?: boolean; /** End of the bar, 1 if not given. */ most?: number; least?: number; /** What it does and what it costs. */ say?: string }
const on: [string, string][] = [['1', 'On'], ['0', 'Off']];
export const GROUPS: { name: string; list: Setting[] }[] = [
  { name: 'Driving', list: [
    { key: 'help', name: 'Driving help', start: 'full', options: [['full', 'Full'], ['slides', 'Slides'], ['off', 'Off'], ['custom', 'Custom']] }, { key: 'ghost', name: 'Ghost', start: 'car', options: [['off', 'Off'], ['car', 'This car'], ['any', 'Any car']] }, { key: 'gearbox', name: 'Gearbox', start: 'auto', options: [['auto', 'Automatic'], ['manual', 'Manual']] },
    { key: 'aidCounter', name: 'Countersteering', start: '1', options: [['0', 'Off'], ['0.25', 'Little'], ['0.5', 'Some'], ['0.85', 'Strong'], ['1', 'Full']] }, { key: 'aidAngle', name: 'Slide angle', start: 'small', options: [['small', 'Small'], ['large', 'Large'], ['free', 'Very large']] },
    { key: 'aidLimit', name: 'Steering limit', start: '1', options: [['0', 'Off'], ['0.4', 'Little'], ['0.75', 'Some'], ['1', 'Full']] }, { key: 'aidBrake', name: 'Anti-lock brakes', start: '1', options: [['0', 'Off'], ['0.5', 'Some'], ['1', 'On']] }, { key: 'aidTraction', name: 'Traction control', start: '0', options: [['0', 'Off'], ['0.5', 'Some'], ['1', 'Full']] },
    { key: 'rumble', name: 'Vibration', start: '1', bar: true, most: 1.5 },
  ] },
  { name: 'Picture', list: [{ key: 'full', name: 'Full screen', start: '0', options: on }, { key: 'quality', name: 'Graphics', start: 'high', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra'], ['custom', 'Custom']] }, { key: 'feel', name: 'Speed effects', start: 'strong', options: [['off', 'Off'], ['normal', 'Normal'], ['strong', 'Strong']] }] },
  { name: 'Sound', list: [{ key: 'volume', name: 'Car and world', start: '0.8', bar: true }, { key: 'music', name: 'Music volume', start: '0.8', bar: true }, { key: 'style', name: 'Soundtrack', start: 'mix', options: [['techno', 'Techno'], ['hiphop', 'Hip-hop'], ['mix', 'Mix']] }, { key: 'musicDrive', name: 'Music while driving', start: '1.25', bar: true, most: 2 }] },
];
/** The page behind "Graphics". Everything here takes effect at once. */
export const GRAPHICS: { name: string; list: Setting[] }[] = [
  { name: 'Speed', list: [
    { key: 'gCard', name: 'Limit for the graphics card', start: '0.70', bar: true, least: 0.4, say: 'How much of its time the graphics card may work. Above the limit the resolution goes down a little, then the frame rate. Less means a cooler and quieter PC.' },
    { key: 'gBeat', name: 'Frame rate', start: '1', options: [['1', 'As the screen'], ['2', 'Half of it'], ['3', 'A third']], say: 'Pictures always come in step with the screen, because an even pace looks smoother than a high but uneven one.' },
    { key: 'gMost', name: 'Resolution', start: '1', options: [['0.5', '50 %'], ['0.67', '67 %'], ['0.8', '80 %'], ['1', '100 %']], say: 'Share of the pixels of your screen, along each side. 100 % is the sharpest.' },
    { key: 'gAuto', name: 'Adjust resolution', start: '1', options: on, say: 'Lowers the resolution a little where a stretch of road is hard to draw, and brings it back afterwards.' },
  ] },
  { name: 'Lens', list: [
    { key: 'gSharp', name: 'Sharpness', start: '0.55', bar: true, say: 'Brings out fine detail such as branches, gravel and writing.' }, { key: 'gGrain', name: 'Film grain', start: '0', bar: true, say: 'A matter of taste. At 0 the picture is clean.' }, { key: 'gSmear', name: 'Motion blur', start: '1', options: [['0', 'Off'], ['0.5', 'Little'], ['1', 'Normal']], say: 'Softens what rushes past, as a film camera does.' },
  ] },
  { name: 'World', list: [
    { key: 'gShadow', name: 'Shadows', start: '2', options: [['0', 'Low'], ['1', 'Medium'], ['2', 'High'], ['3', 'Ultra']], say: 'How sharp shadows are, near and far.' }, { key: 'gForest', name: 'Trees and plants', start: '1', options: [['0.6', 'Low'], ['0.8', 'Medium'], ['1', 'High'], ['1.4', 'Ultra']], say: 'Up to which distance trees and undergrowth are drawn in full.' },
    { key: 'gCrowd', name: 'Spectators', start: 'many', options: [['off', 'Off'], ['few', 'Few'], ['many', 'Many']], say: 'People beside the road: none, about 90 or about 320 on each stage.' }, { key: 'gMirror', name: 'Mirrors', start: '1', options: on, say: 'The view back in the cockpit. The road behind is drawn a second time for it.' }, { key: 'gTouch', name: 'Contact shading', start: '1', options: on, say: 'Soft shade where things touch: under the car, at the foot of trees and stones, between the grass.' }, { key: 'gBeams', name: 'Sunbeams', start: '1', options: on, say: 'Light that falls through the trees into the mist.' },
  ] },
];
const LOOK = GRAPHICS.flatMap(g => g.list);
/** What each quality stands for. The limit for the graphics card is the player's own and in none of them. */
const QUALITY: Record<string, Record<string, string>> = {
  low: { gBeat: '1', gMost: '0.67', gAuto: '1', gSharp: '0.55', gGrain: '0', gSmear: '0', gShadow: '0', gForest: '0.6', gCrowd: 'few', gMirror: '0', gTouch: '0', gBeams: '0' }, medium: { gBeat: '1', gMost: '0.8', gAuto: '1', gSharp: '0.55', gGrain: '0', gSmear: '1', gShadow: '1', gForest: '0.8', gCrowd: 'few', gMirror: '1', gTouch: '1', gBeams: '1' },
  high: { gBeat: '1', gMost: '1', gAuto: '1', gSharp: '0.55', gGrain: '0', gSmear: '1', gShadow: '2', gForest: '1', gCrowd: 'many', gMirror: '1', gTouch: '1', gBeams: '1' }, ultra: { gBeat: '1', gMost: '1', gAuto: '1', gSharp: '0.55', gGrain: '0', gSmear: '1', gShadow: '3', gForest: '1.4', gCrowd: 'many', gMirror: '1', gTouch: '1', gBeams: '1' },
};
/** Chosen on the way to a stage, kept like everything else. */
const HIDDEN: Setting[] = [{ key: 'dir', name: 'Direction', start: 'forward', options: [['forward', 'Forward'], ['back', 'Backward']] }, { key: 'car', name: 'Car', start: 'car17', options: CARS.map(c => [c.id, c.name] as [string, string]) }, { key: 'night', name: 'Time of day', start: '0', options: [['0', 'Day'], ['1', 'Night']] }];
export const ALL = [...GROUPS.flatMap(g => g.list), ...LOOK, ...HIDDEN];
export const HELP_TEXT: Record<string, string> = {
  full: 'Tidy and safe. The car catches every slide by itself.', slides: 'Half steering is clean cornering, full steering throws the car into a slide and holds it there. Let go to straighten up.',
  off: 'Nothing steers or brakes for you. Full stick is just past the best grip, and in a slide there is always enough opposite lock.', custom: 'Your own mix of the settings below.',
};

/** What the player has chosen, kept in the browser. */
export class Settings {
  readonly v: Record<string, string> = {};
  constructor(private store: Pick<Storage, 'getItem' | 'setItem'> | null, private changed: (key: string, value: string) => void) {
    try { Object.assign(this.v, JSON.parse(store?.getItem('gravel-settings') ?? '{}')); } catch { /* unreadable: start with the standard ones */ }
    // From the version with one steering help per device
    const v = this.v; if (!v.help) { const old = v.assistKeys ?? v.assistPad2, pad = v.assistPad2 ?? old; v.help = old === '0' || pad === '0' ? 'off' : 'full'; } delete v.assistKeys; delete v.assistPad2; if (v.help !== 'custom') Object.assign(v, PRESET_SETTINGS[v.help] ?? PRESET_SETTINGS.full); if (v.musicDrive === '1') delete v.musicDrive; /* used to be on or off */ v.quality ??= 'high'; if (v.quality !== 'custom') Object.assign(v, QUALITY[v.quality] ?? QUALITY[v.quality = 'high']); for (const s of ALL) v[s.key] ??= s.start;
  }
  /** Choosing a preset fills in the single aids; touching one of those finds the preset that fits, or calls it custom. */
  set(key: string, value: string): void {
    const v = this.v, tell = [key]; v[key] = value; if (key === 'help' && value !== 'custom') for (const [a, x] of Object.entries(PRESET_SETTINGS[value])) { v[a] = x; tell.push(a); }
    if (key.startsWith('aid')) { v.help = Object.keys(PRESET_SETTINGS).find(p => Object.entries(PRESET_SETTINGS[p]).every(([a, x]) => v[a] === x)) ?? 'custom'; tell.push('help'); }
    if (key === 'quality' && QUALITY[value]) for (const [a, x] of Object.entries(QUALITY[value])) { v[a] = x; tell.push(a); }
    if (key in QUALITY.high) { v.quality = Object.keys(QUALITY).find(p => Object.entries(QUALITY[p]).every(([a, x]) => Number.isNaN(Number(x)) ? v[a] === x : Number(v[a]) === Number(x))) ?? 'custom'; tell.push('quality'); }
    try { this.store?.setItem('gravel-settings', JSON.stringify(v)); } catch { /* settings last until the page is closed */ } for (const k of tell) this.changed(k, v[k]);
  }
  /** One step up or down. Lists go round, except that nobody steps into "Custom". */
  move(s: Setting, d: number): void { if (s.bar) { this.set(s.key, Math.max(s.least ?? 0, Math.min(s.most ?? 1, Number(this.v[s.key]) + d * 0.05)).toFixed(2)); return; } const l = s.options!.map(o => o[0]).filter(o => o !== 'custom'), i = l.indexOf(this.v[s.key]); this.set(s.key, l[(i + d + l.length) % l.length]); }
}
