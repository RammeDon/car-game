import { expect, it } from 'vitest';
import { LEVELS, lookKeys, LOOKS, PAGES, PRESETS } from '../../src/game/graphics.ts';
import { ALL, Settings } from '../../src/game/ui/settings.ts';

const shelf = (start: Record<string, string> = {}) => { const m: Record<string, string> = { 'gravel-settings': JSON.stringify(start) }; return { m, getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; } }; };
it('Q1 a quality sets the whole page, a single change makes it custom, and changing it back finds the quality again', () => {
  const told: string[] = [], s = new Settings(shelf(), k => told.push(k)); expect(s.v.quality).toBe('auto'); s.set('quality', 'low'); expect(s.v.gCrowd).toBe('few'); expect(s.v.gMirror).toBe('0'); expect(told).toContain('gShadow'); s.set('gCrowd', 'off'); expect(s.v.quality).toBe('custom'); s.set('gCrowd', 'few'); expect(s.v.quality).toBe('low');
});
it('Q2 the limit for the graphics card is left alone by the qualities and stays between 40 and 100 %', () => { const s = new Settings(shelf(), () => undefined), l = ALL.find(q => q.key === 'gCard')!; expect(Number(s.v.gCard)).toBe(0.7); for (let i = 0; i < 20; i++) s.move(l, -1); expect(Number(s.v.gCard)).toBe(0.4); s.set('quality', 'ultra'); expect(Number(s.v.gCard)).toBe(0.4); for (let i = 0; i < 20; i++) s.move(l, 1); expect(Number(s.v.gCard)).toBe(1); });
it('Q3 stepping through the qualities never lands on "Custom" as long as there is no mix of one\'s own', () => { const s = new Settings(shelf(), () => undefined), q = ALL.find(x => x.key === 'quality')!, seen = new Set<string>(); for (let i = 0; i < 13; i++) { s.move(q, 1); seen.add(s.v.quality); } expect([...seen].sort()).toEqual(['auto', 'extreme', 'high', 'low', 'medium', 'ultra']); });
it('Q4 settings from the version before are taken over', () => { const s = new Settings(shelf({ quality: 'medium', musicDrive: '1', help: 'full' }), () => undefined); expect(s.v.gMost).toBe('0.8'); expect(s.v.musicDrive).toBe('1.25'); const off = new Settings(shelf({ musicDrive: '0' }), () => undefined); expect(off.v.musicDrive).toBe('0'); });
it('Q5 everything on the page says what it does, and is remembered', () => { for (const g of PAGES) for (const s of g.list) expect(s.say.length, s.key).toBeGreaterThan(20); const box = shelf(), a = new Settings(box, () => undefined); a.set('gSharp', '0.80'); expect(new Settings(box, () => undefined).v.gSharp).toBe('0.80'); });

const make = (start = {}) => { const box = shelf(start), told: string[] = []; return { box, told, s: new Settings(box, k => told.push(k)), again: () => new Settings(box, () => undefined) }; };
it('Q6 the automatic never touches what was set by hand, neither now nor after a visit', () => {
  const { s, again } = make(); s.advise(6); expect(s.v.gForest).toBe('1.4'); s.set('gForest', '0.6'); s.set('gCrowd', 'off'); expect(s.v.quality).toBe('auto'); for (let l = 0; l < LEVELS.length; l++) { s.advise(l); expect([s.v.gForest, s.v.gCrowd]).toEqual(['0.6', 'off']); expect(s.v.gShadow).toBe(LEVELS[l].set.gShadow); }
  const b = again(); expect([...b.hand].sort()).toEqual(['gCrowd', 'gForest']); expect(b.v.gForest).toBe('0.6'); b.release('gForest'); expect(b.v.gForest).toBe(LEVELS[8].set.gForest); expect(b.v.gCrowd).toBe('off');
});
it('Q7 the benchmark changes nothing for whom has chosen a quality or a mix', () => { const { s, told } = make(); for (const q of ['medium', 'ultra']) { s.set('quality', q); told.length = 0; expect(s.advise(0)).toBe(false); expect(s.v.gForest).toBe(PRESETS[q as 'ultra'].gForest); expect(told).toEqual(['gLevel']); } s.set('gDust', '0.4'); expect(s.v.quality).toBe('custom'); const was = JSON.stringify(lookKeys.map(k => s.v[k])); s.advise(8); expect(JSON.stringify(lookKeys.map(k => s.v[k]))).toBe(was); });
it('Q8 a mix of one\'s own survives a look at the qualities and comes back with "Custom"', () => { const { s, again } = make(); s.set('quality', 'high'); s.set('gBeams', '0'); s.set('gCrowd', 'few'); s.set('quality', 'low'); expect(s.v.gBeams).toBe('0'); s.set('quality', 'extreme'); expect([s.v.gBeams, s.v.gCrowd]).toEqual(['2', 'many']); expect(s.hand.size).toBe(0); const b = again(), q = ALL.find(x => x.key === 'quality')!; b.move(q, 1); expect(b.v.quality).toBe('custom'); expect([b.v.gBeams, b.v.gCrowd, b.v.gForest]).toEqual(['0', 'few', '1']); expect(b.hand.has('gBeams')).toBe(true); });
it('Q15 a look at the qualities and back to Automatic: what was set by hand is still there. Only "recommended" lets go of it', () => { const { s } = make(); s.advise(6); s.set('gCrowd', 'off'); s.set('gBeams', '0'); for (const q of ['low', 'extreme', 'auto']) s.set('quality', q); expect([s.v.gCrowd, s.v.gBeams, s.v.gForest]).toEqual(['off', '0', '1.4']); expect(s.hand.size).toBe(2); s.recommended(); expect([s.v.gCrowd, s.v.gBeams]).toEqual(['many', '1']); s.set('quality', 'low'); s.set('quality', 'auto'); expect(s.hand.size).toBe(0); s.set('quality', 'custom'); expect(s.v.gCrowd).toBe('off'); });
it('Q9 who played before there was an automatic keeps exactly the old picture, and nothing is adjusted unasked', () => {
  const old = { gBeat: '1', gMost: '1', gAuto: '1', gSharp: '0.55', gGrain: '0', gSmear: '1', gShadow: '2', gForest: '1', gCrowd: 'many', gMirror: '1', gTouch: '1', gBeams: '1', gCard: '0.70' }, { s } = make({ ...old, quality: 'high', volume: '0.8' }); expect(s.from).toBe('before'); expect(s.v.quality).toBe('high'); expect(s.v.gAdapt).toBe('0'); for (const [k, v] of Object.entries(old)) expect(s.v[k], k).toBe(v);
  const mix = make({ ...old, quality: 'custom', gForest: '0.6', gMirror: '0', gSharp: '0.80' }).s; expect([mix.v.quality, mix.v.gForest, mix.v.gMirror, mix.v.gSharp]).toEqual(['custom', '0.6', '0', '0.80']); expect([...mix.hand].sort()).toEqual(['gForest', 'gMirror']); mix.advise(8); expect(mix.v.gForest).toBe('0.6'); expect(make().s.from).toBe('new'); expect(make().s.v.gAdapt).toBe('1');
});
it('Q10 High and Ultra are what the game had before there was a choice, value for value', () => {
  const before = { gMost: '1', gSmear: '1', gCrowd: 'many', gMirror: '1', gTouch: '1', gBeams: '1', gPixels: '2560', gSmooth: 'taa', gTrees: '1', gPlants: '1', gMeadow: '135', gShape: '1', gRelief: '1', gStones: '1', gTex: '1', gAniso: '8', gCar: '0.6', gCabin: '1', gThings: '1', gPeople: '1', gReach: '46', gWet: '1', gGlow: '1', gFine: '13', gDust: '1', gBits: '1', gAir: '1' }; expect(PRESETS.high).toEqual({ ...before, gShadow: '2', gForest: '1' }); expect(PRESETS.ultra).toEqual({ ...before, gShadow: '3', gForest: '1.4' });
  for (const k of lookKeys) if (!/^(gCar)$/.test(k) && Number(PRESETS.ultra[k]) >= 0 && k !== 'gPixels') expect(Number(PRESETS.extreme[k]), k).toBeGreaterThanOrEqual(Number(PRESETS.ultra[k]));
});
it('Q11 every quality and every level names every look, with values that are on the page; what a page starts with is High', () => { for (const set of [...Object.values(PRESETS), ...LEVELS.map(l => l.set)]) { expect(Object.keys(set).sort()).toEqual([...lookKeys].sort()); for (const [k, v] of Object.entries(set)) expect(LOOKS.get(k)!.options!.map(o => o[0]), k).toContain(v); } for (const k of lookKeys) expect(LOOKS.get(k)!.start, k).toBe(PRESETS.high[k]); expect(new Set(PAGES.flatMap(p => p.list).map(l => l.key)).size).toBe(PAGES.flatMap(p => p.list).length); });
it('Q12 "recommended" brings back the automatic and its rules but leaves matters of taste; "reset" brings back everything', () => { const { s } = make(); s.advise(5); for (const [k, v] of [['gSharp', '0.90'], ['gView', '8'], ['gAdapt', '0'], ['gCard', '1.00'], ['gShadow', '0']]) s.set(k, v); s.set('quality', 'low'); s.recommended(); expect([s.v.quality, s.v.gAdapt, s.v.gCard, s.v.gShadow, s.v.gSharp, s.v.gView]).toEqual(['auto', '1', '0.70', '2', '0.90', '8']); s.defaults(); expect([s.v.gSharp, s.v.gView, s.v.quality]).toEqual(['0.55', '0', 'auto']); });
it('Q13 a resolution picked by hand is not adjusted, visibly so, until the switch is turned on again', () => { const { s, told } = make(); s.set('gMost', '0.8'); expect(s.v.gAuto).toBe('0'); expect(told).toContain('gAuto'); s.set('gAuto', '1'); expect([s.v.gMost, s.v.gAuto]).toEqual(['0.8', '1']); });
it('Q16 dynamic resolution comes back with the resolution it was switched off for, unless the player has had a say in it', () => { const { s } = make(); s.set('gMost', '0.8'); expect(s.v.gAuto).toBe('0'); s.release('gMost'); expect([s.v.gMost, s.v.gAuto]).toEqual(['1', '1']); s.set('gMost', '0.8'); s.set('quality', 'high'); expect(s.v.gAuto).toBe('1'); s.set('gMost', '0.5'); s.set('gAuto', '1'); s.set('gAuto', '0'); s.set('quality', 'low'); expect(s.v.gAuto).toBe('0'); });
it('Q17 an old mix and what is set by hand under Automatic are kept apart', () => { const { s, again } = make(); s.set('quality', 'high'); s.set('gBeams', '0'); s.set('quality', 'auto'); s.set('gShadow', '0'); s.set('quality', 'custom'); expect([s.v.gBeams, s.v.gShadow]).toEqual(['0', '2']); s.set('quality', 'auto'); expect([s.v.gBeams, s.v.gShadow]).toEqual(['1', '0']); expect([...s.hand]).toEqual(['gShadow']); const b = again(); b.set('quality', 'custom'); expect(b.v.gBeams).toBe('0'); });
it('Q14 damaged or unknown values fall back, one by one', () => { const { s } = make({ quality: 'custom', gLevel: '99', gHand: 'gForest', gForest: 'huge', gSharp: 'NaN', gShadow: '3' }); expect([s.v.gForest, s.v.gSharp, s.v.gShadow, s.v.gLevel]).toEqual(['1', '0.55', '3', String(LEVELS.length - 1)]); });

it('recovers valid choices when controls, sound or a saved graphics mix are damaged', () => {
  const start = { help: 'custom', aidBrake: 'oops', volume: 'oops', rumble: '4', gearbox: 'manual', gHand: [], driver: 1, gOwn: '{}', gKept: 'null' };
  const s = new Settings({ getItem: () => JSON.stringify(start), setItem() {} }, () => {});
  expect(s.v).toMatchObject({ aidBrake: '1', volume: '0.8', rumble: '1', driver: 'You', gearbox: 'manual', gOwn: '', gKept: '' });
  s.set('quality', 'custom'); s.set('quality', 'auto');
  expect(s.hand.size).toBe(0);
});

it('restores only supported manual overrides from older graphics mixes', () => {
  const { s } = make({ gOwn: JSON.stringify({ hand: 'removed,gCrowd,gBeams', set: { gCrowd: 'few', gBeams: 'broken' } }) });
  s.set('quality', 'custom');
  expect([...s.hand]).toEqual(['gCrowd']);
  expect(s.v.gCrowd).toBe('few');
});

it('keeps a rally pair and a street pair through a reload and drops cross-discipline values', () => {
  const { s, again } = make({ stage: 'forest', car: 'car12' });
  s.set('track', 'brume');
  s.set('streetCar', 'car80');
  expect(again().v).toMatchObject({ stage: 'forest', car: 'car12', track: 'brume', streetCar: 'car80' });
  const bad = make({ stage: 'brume', car: 'car80', track: 'forest', streetCar: 'car12' }).s.v;
  expect(bad).toMatchObject({ car: 'car17', streetCar: 'car70', track: 'sunbank' });
  expect(bad.stage).toBeUndefined();
});
