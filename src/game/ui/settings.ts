import { PRESET_SETTINGS } from '../aids.ts';

/** One line on the options screen. A `bar` runs from 0 to 1. */
export interface Setting { key: string; name: string; start: string; options?: [value: string, name: string][]; bar?: boolean; /** End of the bar, 1 if not given. */ most?: number }
const on: [string, string][] = [['1', 'On'], ['0', 'Off']];
export const GROUPS: { name: string; list: Setting[] }[] = [
  { name: 'Driving', list: [
    { key: 'help', name: 'Driving help', start: 'full', options: [['full', 'Full'], ['slides', 'Slides'], ['off', 'Off'], ['custom', 'Custom']] }, { key: 'ghost', name: 'Ghost', start: 'car', options: [['off', 'Off'], ['car', 'This car'], ['any', 'Any car']] }, { key: 'gearbox', name: 'Gearbox', start: 'auto', options: [['auto', 'Automatic'], ['manual', 'Manual']] },
    { key: 'aidCounter', name: 'Countersteering', start: '1', options: [['0', 'Off'], ['0.25', 'Little'], ['0.5', 'Some'], ['0.85', 'Strong'], ['1', 'Full']] }, { key: 'aidAngle', name: 'Slide angle', start: 'small', options: [['small', 'Small'], ['large', 'Large'], ['free', 'Very large']] },
    { key: 'aidLimit', name: 'Steering limit', start: '1', options: [['0', 'Off'], ['0.4', 'Little'], ['0.75', 'Some'], ['1', 'Full']] }, { key: 'aidBrake', name: 'Anti-lock brakes', start: '1', options: [['0', 'Off'], ['0.5', 'Some'], ['1', 'On']] }, { key: 'aidTraction', name: 'Traction control', start: '0', options: [['0', 'Off'], ['0.5', 'Some'], ['1', 'Full']] },
    { key: 'rumble', name: 'Vibration', start: '1', bar: true, most: 1.5 },
  ] },
  { name: 'Picture', list: [{ key: 'full', name: 'Full screen', start: '0', options: on }, { key: 'quality', name: 'Quality', start: 'high', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] }, { key: 'feel', name: 'Speed effects', start: 'strong', options: [['off', 'Off'], ['normal', 'Normal'], ['strong', 'Strong']] }] },
  { name: 'Sound', list: [{ key: 'volume', name: 'Car and world', start: '0.8', bar: true }, { key: 'music', name: 'Music volume', start: '0.8', bar: true }, { key: 'style', name: 'Soundtrack', start: 'mix', options: [['techno', 'Techno'], ['hiphop', 'Hip-hop'], ['mix', 'Mix']] }, { key: 'musicDrive', name: 'Music while driving', start: '1', options: on }] },
];
/** Chosen on the way to a stage, kept like everything else. */
const HIDDEN: Setting[] = [{ key: 'dir', name: 'Direction', start: 'forward', options: [['forward', 'Forward'], ['back', 'Backward']] }, { key: 'car', name: 'Car', start: 'car17', options: [['car17', 'Number 17'], ['car30', 'Number 30'], ['car6', 'Number 6']] }, { key: 'night', name: 'Time of day', start: '0', options: [['0', 'Day'], ['1', 'Night']] }];
export const ALL = [...GROUPS.flatMap(g => g.list), ...HIDDEN];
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
    const v = this.v; if (!v.help) { const old = v.assistKeys ?? v.assistPad2, pad = v.assistPad2 ?? old; v.help = old === '0' || pad === '0' ? 'off' : 'full'; } delete v.assistKeys; delete v.assistPad2; if (v.help !== 'custom') Object.assign(v, PRESET_SETTINGS[v.help] ?? PRESET_SETTINGS.full); for (const s of ALL) v[s.key] ??= s.start;
  }
  /** Choosing a preset fills in the single aids; touching one of those finds the preset that fits, or calls it custom. */
  set(key: string, value: string): void {
    const v = this.v, tell = [key]; v[key] = value; if (key === 'help' && value !== 'custom') for (const [a, x] of Object.entries(PRESET_SETTINGS[value])) { v[a] = x; tell.push(a); }
    if (key.startsWith('aid')) { v.help = Object.keys(PRESET_SETTINGS).find(p => Object.entries(PRESET_SETTINGS[p]).every(([a, x]) => v[a] === x)) ?? 'custom'; tell.push('help'); }
    try { this.store?.setItem('gravel-settings', JSON.stringify(v)); } catch { /* settings last until the page is closed */ } for (const k of tell) this.changed(k, v[k]);
  }
  /** One step up or down. Lists go round, except that nobody steps into "Custom". */
  move(s: Setting, d: number): void { if (s.bar) { this.set(s.key, Math.max(0, Math.min(s.most ?? 1, Number(this.v[s.key]) + d * 0.05)).toFixed(2)); return; } const l = s.options!.map(o => o[0]).filter(o => s.key !== 'help' || o !== 'custom'), i = l.indexOf(this.v[s.key]); this.set(s.key, l[(i + d + l.length) % l.length]); }
}
