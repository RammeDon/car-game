import { CIRCUITS, STAGES } from '../stages.ts';
import { CARS, STREET_CARS } from '../cars.ts';
import { PRESET_SETTINGS } from '../aids.ts';
import { LEVELS as GRADES } from '../career/field.ts';
import { HIGH, LEVELS, lookKeys, LOOKS, type Preset, PRESETS } from '../graphics.ts';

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
  { name: 'Picture', list: [LOOKS.get('full')!, LOOKS.get('quality')!, LOOKS.get('feel')!] },
  { name: 'Sound', list: [{ key: 'volume', name: 'Car and world', start: '0.8', bar: true }, { key: 'music', name: 'Music volume', start: '0.8', bar: true }, { key: 'style', name: 'Soundtrack', start: 'mix', options: [['techno', 'Techno'], ['hiphop', 'Hip-hop'], ['mix', 'Mix']] }, { key: 'musicDrive', name: 'Music while driving', start: '1.25', bar: true, most: 2 }] },
];
/** Chosen on the way to a stage, kept like everything else. */
const HIDDEN: Setting[] = [
  { key: 'streetCar', name: 'Street car', start: STREET_CARS[0].id, options: STREET_CARS.map(c => [c.id, c.name]) },
  { key: 'track', name: 'Circuit', start: CIRCUITS[0].id, options: CIRCUITS.map(c => [c.id, c.name]) },
  { key: 'dir', name: 'Direction', start: 'forward', options: [['forward', 'Forward'], ['back', 'Backward']] }, { key: 'car', name: 'Car', start: 'car17', options: CARS.map(c => [c.id, c.name] as [string, string]) }, { key: 'night', name: 'Time of day', start: '0', options: [['0', 'Day'], ['1', 'Night']] }, { key: 'rivals', name: 'Rivals', start: 'off', options: [['off', 'Nobody'], ...GRADES.map(l => [l.id, l.name] as [string, string])] }, { key: 'driver', name: 'Your name', start: 'You' }];
export const ALL: Setting[] = [...new Set([...GROUPS.flatMap(g => g.list), ...LOOKS.values(), ...HIDDEN])];
export const HELP_TEXT: Record<string, string> = {
  full: 'Tidy and safe. The car catches every slide by itself.', slides: 'Half steering is clean cornering, full steering throws the car into a slide and holds it there. Let go to straighten up.',
  off: 'Nothing steers or brakes for you. Full stick is just past the best grip, and in a slide there is always enough opposite lock.', custom: 'Your own mix of the settings below.',
};

function valid(setting: Setting, value: string): boolean {
  if (setting.bar) return !!value.trim() && Number(value) >= (setting.least ?? 0) && Number(value) <= (setting.most ?? 1);
  return !setting.options || setting.options.some(([option]) => option === value);
}

/** Settings and graphics snapshots are saved separately. A broken snapshot must not spoil the rest. */
function readSettings(raw: string): Record<string, string> {
  const values = JSON.parse(raw);
  if (!values || typeof values !== 'object' || Array.isArray(values)) return {};
  const v: Record<string, string> = {};
  for (const [k, x] of Object.entries(values)) if (typeof x === 'string' && k !== '__proto__') v[k] = x;
  for (const setting of ALL) if (v[setting.key] !== undefined && !valid(setting, v[setting.key])) delete v[setting.key];
  if (v.stage && !STAGES.some(s => s.id === v.stage)) delete v.stage;
  const manual = (keys: string) => keys.split(',').filter(k => lookKeys.includes(k)).join();
  v.gHand = manual(v.gHand ?? '');
  for (const k of ['gOwn', 'gKept']) {
    if (!v[k]) continue;
    try {
      const snapshot = JSON.parse(v[k]), set = k === 'gOwn' ? snapshot?.set : snapshot;
      const clean = Object.fromEntries(lookKeys.filter(key => typeof set?.[key] === 'string' && valid(LOOKS.get(key)!, set[key])).map(key => [key, set[key]]));
      if (!Object.keys(clean).length) delete v[k];
      else if (k === 'gKept') v[k] = JSON.stringify(clean);
      else {
        const hand = typeof snapshot.hand === 'string' ? manual(snapshot.hand).split(',').filter(key => key in clean).join() : '';
        v[k] = JSON.stringify({ hand, held: snapshot.held === '1' ? '1' : '', set: clean });
      }
    } catch { delete v[k]; }
  }
  return v;
}

/** Rules that say what the automatic may do. "Recommended" brings them back as well. */
const RULES = ['gAdapt', 'gAim', 'gBeat', 'gCard', 'gAuto', 'gLeast'], number = (l: string): boolean => LOOKS.has(l) && l !== 'full';
/**
 * What the player has chosen, kept in the browser.
 *
 * Graphics: `gHand` lists the settings the player has set by hand. The automatic fills in all the others and never one of these; adaptive graphics leaves them alone, too. Choosing a
 * quality is a choice about the whole page, so it empties the list, but nothing is lost: a mix of one's own is kept in `gOwn` and comes back with "Custom", what was set by hand under "Automatic" in `gKept` and comes back with that. `gLevel`: what the benchmark found.
 */
export class Settings {
  readonly v: Record<string, string> = {}; /** Settings of a version without an automatic were found: they stay as they are until the player says otherwise. */ from: 'new' | 'before' | 'known' = 'new';
  constructor(private store: Pick<Storage, 'getItem' | 'setItem'> | null, private changed: (key: string, value: string) => void) { this.load(); }
  /** Another player's settings, or the same ones changed on another device or in another tab. Tells what is different now. Full screen is a matter of this window alone. */
  reload(): void { const was = { ...this.v }; for (const k of Object.keys(was)) delete this.v[k]; this.load(); if (was.full !== undefined) this.v.full = was.full; for (const k of Object.keys(this.v)) if (this.v[k] !== was[k]) this.changed(k, this.v[k]); }
  private load(): void {
    try { Object.assign(this.v, readSettings(this.store?.getItem('gravel-settings') ?? '{}')); } catch { /* unreadable: start with the standard ones */ }
    // From the version with one steering help per device
    const v = this.v; if (!v.help) { const old = v.assistKeys ?? v.assistPad2, pad = v.assistPad2 ?? old; v.help = old === '0' || pad === '0' ? 'off' : 'full'; } delete v.assistKeys; delete v.assistPad2; if (v.help !== 'custom') Object.assign(v, PRESET_SETTINGS[v.help] ?? PRESET_SETTINGS.full); if (v.musicDrive === '1') delete v.musicDrive; /* used to be on or off */
    this.from = v.gLevel !== undefined ? 'known' : v.quality ? 'before' : 'new';
    if (this.from === 'before') { v.gAdapt = '0'; /* nobody has asked them yet */ if (v.quality === 'custom') v.gHand = lookKeys.filter(k => v[k] !== undefined && v[k] !== LOOKS.get(k)!.start).join(); }
    v.quality ??= 'auto'; v.gLevel = String(Math.max(0, Math.min(LEVELS.length - 1, Math.round(Number(v.gLevel ?? HIGH)) || 0))); v.gHand ??= ''; v.gOwn ??= ''; v.gKept ??= ''; v.gHeld ??= ''; for (const s of ALL) v[s.key] ??= s.start; this.fill();
  }
  /** Set by hand, and therefore nobody else's business. */
  get hand(): Set<string> { return new Set(this.v.gHand ? this.v.gHand.split(',') : []); }
  /** What the player has set by hand, with its values. */
  get own(): Record<string, string> { return Object.fromEntries([...this.hand].map(k => [k, this.v[k]])); }
  /** The values the chosen quality stands for, null for a mix of one's own. */
  private get base(): Record<string, string> | null { const q = this.v.quality; return q === 'auto' ? LEVELS[Number(this.v.gLevel)].set : PRESETS[q as Preset] ?? null; }
  /** Brings everything that is not set by hand to where the quality wants it. Returns what has changed. */
  private fill(): string[] { const b = this.base, v = this.v, hand = this.hand, out: string[] = []; if (b) for (const [k, x] of Object.entries(b)) if (!hand.has(k) && v[k] !== x) { v[k] = x; out.push(k); } return out; }
  /** What stands there now is worth keeping if there is anything of the player's own in it. `whole`: under the automatic as well as a mix, because it is about to be cleared for good. */
  private keep(whole = false): void { const v = this.v; if (v.quality === 'auto') v.gKept = v.gHand ? JSON.stringify(this.own) : ''; if (v.quality === 'custom' || whole && v.gHand) v.gOwn = JSON.stringify({ hand: v.gHand, held: v.gHeld, set: Object.fromEntries(lookKeys.map(k => [k, v[k]])) }); if (whole) v.gKept = ''; }
  /** Dynamic resolution was only switched off for the sake of a resolution picked by hand. That is over. */
  private loosen(): string[] { const v = this.v; if (v.gHeld !== '1' || this.hand.has('gMost')) return []; v.gHeld = ''; v.gAuto = '1'; return ['gAuto']; }
  private save(tell: string[]): void { try { this.store?.setItem('gravel-settings', JSON.stringify(this.v)); } catch { /* settings last until the page is closed */ } for (const k of new Set(tell)) this.changed(k, this.v[k]); }
  /** Set by the player. Choosing a preset fills in the single aids; touching one of those finds the preset that fits, or calls it custom. The same goes for the graphics, except that the automatic stays on for the rest. */
  set(key: string, value: string): void {
    const v = this.v, tell = [key]; if (key === 'quality') { this.quality(value); return; } const was = v[key]; v[key] = value; if (key === 'help' && value !== 'custom') for (const [a, x] of Object.entries(PRESET_SETTINGS[value])) { v[a] = x; tell.push(a); }
    if (key.startsWith('aid')) { v.help = Object.keys(PRESET_SETTINGS).find(p => Object.entries(PRESET_SETTINGS[p]).every(([a, x]) => v[a] === x)) ?? 'custom'; tell.push('help'); }
    if (LOOKS.get(key)?.kind === 'look') {
      v.gHand = [...this.hand.add(key)].join(); if (v.quality !== 'auto') { v.quality = Object.keys(PRESETS).find(p => Object.entries(PRESETS[p as Preset]).every(([a, x]) => v[a] === x)) ?? 'custom'; tell.push('quality'); }
      // Who picks a resolution wants to see it. The switch stands right below and says so
      if (key === 'gMost' && was !== value && v.gAuto === '1') { v.gAuto = '0'; v.gHeld = '1'; tell.push('gAuto'); }
    } else if (key === 'gAuto') v.gHeld = '';
    this.save(tell);
  }
  private quality(q: string): void {
    const v = this.v, tell = ['quality']; if (q === v.quality) return; const read = <T>(t: string): T | null => { try { return JSON.parse(t) as T; } catch { return null; /* there is none */ } }, own = read<{ hand: string; held?: string; set: Record<string, string> }>(v.gOwn); this.keep();
    const take = (set: Record<string, string>): string[] => { const known = Object.keys(set).filter(k => LOOKS.get(k)?.kind === 'look' && LOOKS.get(k)!.options!.some(o => o[0] === set[k])); for (const k of known) if (v[k] !== set[k]) { v[k] = set[k]; tell.push(k); } return known; }; v.quality = q;
    if (q === 'custom') { if (own) { v.gHand = own.hand; take(own.set); if (own.held === '1' && v.gAuto === '1') { v.gAuto = '0'; v.gHeld = '1'; tell.push('gAuto'); } } } else { v.gHand = q === 'auto' ? take(read<Record<string, string>>(v.gKept) ?? {}).join() : ''; tell.push(...this.fill()); } this.save([...tell, ...this.loosen()]);
  }
  /** Give a single setting back to the quality that is chosen. */
  release(key: string): void { const v = this.v, hand = this.hand; if (!hand.delete(key)) return; v.gHand = [...hand].join(); this.save([key, ...this.fill(), ...this.loosen()]); }
  /** The benchmark has found this level. Only the automatic takes it over, and only for what is not set by hand. Returns whether the picture changes. */
  advise(level: number): boolean { const v = this.v; v.gLevel = String(level); const out = v.quality === 'auto' ? this.fill() : []; this.save(['gLevel', ...out]); return out.length > 0; }
  /** Everything as the benchmark recommends it. Sharpness, brightness and other matters of taste stay. */
  recommended(): void { const v = this.v, tell = ['quality', ...RULES]; this.keep(true); v.quality = 'auto'; v.gHand = v.gHeld = ''; for (const k of RULES) v[k] = LOOKS.get(k)!.start; tell.push(...this.fill()); this.save(tell); }
  /** All graphics pages as on the first day. */
  defaults(): void { const v = this.v; this.keep(true); v.gHand = v.gHeld = ''; const all = [...LOOKS.keys()].filter(number); for (const k of all) v[k] = LOOKS.get(k)!.start; this.fill(); this.save(all); }
  /** One step up or down. Lists go round, except that nobody steps into "Custom", unless there is a mix of one's own to go back to. */
  move(s: Setting, d: number): void { if (s.bar) { this.set(s.key, Math.max(s.least ?? 0, Math.min(s.most ?? 1, Number(this.v[s.key]) + d * 0.05)).toFixed(2)); return; } const l = s.options!.map(o => o[0]).filter(o => o !== 'custom' || s.key === 'quality' && (this.v.gOwn || this.v.quality === 'custom')), i = l.indexOf(this.v[s.key]); this.set(s.key, l[(i + d + l.length) % l.length]); }
}
