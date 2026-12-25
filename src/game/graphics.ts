import type { Amount } from './crowdspots.ts';
import type { Setting } from './ui/settings.ts';

/**
 * Everything the player can choose about the picture, what each quality stands for, and what it costs. Numbers and words only, no drawing: `View.apply` takes the result.
 *
 * Three kinds of settings:
 *  - looks: part of every quality, chosen by the automatic for whom wants that
 *  - rules: how the automatic works and what it aims for. No quality changes them
 *  - taste: sharpness, grain, brightness. Next to free, nobody but the player touches them
 *
 * `high` and `ultra` are the picture as it was before there was a choice. Nothing may be taken away from them; what is better still goes into `extreme`.
 */
export interface Look extends Setting { say: string; /** What it asks of the computer, in words for the page. */ impact: Impact; /** Which part of the computer that is. */ on?: 'card' | 'processor' | 'both'; kind: 'look' | 'rule' | 'taste' }
export type Impact = 'none' | 'low' | 'medium' | 'high';
export interface Page { id: string; name: string; list: Look[] }
type O = [value: string, name: string][];
const onOff: O = [['1', 'On'], ['0', 'Off']];
const look = (key: string, name: string, start: string, options: O, impact: Impact, say: string, on: Look['on'] = 'card'): Look => ({ key, name, start, options, impact, say, on, kind: 'look' });
const rule = (key: string, name: string, start: string, options: O, say: string): Look => ({ key, name, start, options, impact: 'none', say, kind: 'rule' });
const taste = (key: string, name: string, start: string, say: string, most = 1, least = 0): Look => ({ key, name, start, bar: true, most, least, impact: 'none', say, kind: 'taste' });

export const PAGES: Page[] = [
  { id: 'main', name: 'Overview', list: [
    { key: 'quality', name: 'Quality', start: 'auto', options: [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra'], ['extreme', 'Extreme'], ['custom', 'Custom']], impact: 'high', on: 'both', kind: 'rule', say: 'Automatic picks the best picture this computer can hold. The others set all following pages in one go. Change single lines as you like: what you set by hand stays that way, and Automatic does the rest.' },
    rule('gAdapt', 'Adaptive graphics', '1', onOff, 'When a stretch of road is too much, far trees, dust and the like get a little simpler, slowly and only as long as needed. Never better or worse than that, and never what you set by hand.'),
    rule('gAim', 'Frame rate to hold', 'auto', [['auto', 'Automatic'], ['30', '30'], ['40', '40'], ['60', '60'], ['72', '72'], ['90', '90'], ['120', '120'], ['144', '144'], ['limit', 'The limit']], 'As long as this rate is held the picture is left alone. Automatic looks for the best picture at about 60 and takes more where there is room.'),
    rule('gBeat', 'Frame rate limit', '1', [['1', 'As the screen'], ['2', 'Half of it'], ['3', 'A third'], ['4', 'A quarter']], 'Never more pictures than this. They always come in step with the screen, because an even pace looks smoother than a high but uneven one.'),
    { key: 'gCard', name: 'Limit for the graphics card', start: '0.70', bar: true, least: 0.4, impact: 'none', kind: 'rule', say: 'How much of its time the graphics card may work. Less means a cooler and quieter computer, more leaves room for a better picture.' },
    rule('gShow', 'Show performance', 'off', [['off', 'Off'], ['rate', 'Frame rate'], ['all', 'Everything']], 'In the corner while driving. The I key does the same.'),
  ] },
  { id: 'screen', name: 'Screen', list: [
    { key: 'full', name: 'Full screen', start: '0', options: onOff, impact: 'none', kind: 'rule', say: 'The whole screen for the game.' },
    look('gPixels', 'Display resolution', '2560', [['1280', '1280 wide'], ['1600', '1600 wide'], ['1920', '1920 wide'], ['2560', '2560 wide'], ['full', 'All of the screen']], 'high', 'Size of the finished picture. The more pixels, the finer every edge.'),
    look('gMost', 'Rendering resolution', '1', [['0.5', '50 %'], ['0.59', '59 %'], ['0.67', '67 %'], ['0.8', '80 %'], ['0.9', '90 %'], ['1', '100 %']], 'high', 'Share of those pixels that is really drawn, along each side. The rest is worked out from the pictures before. The strongest lever if the graphics card is the limit.'),
    rule('gAuto', 'Dynamic resolution', '1', onOff, 'Draws a few pixels less where a stretch of road is hard to draw, and brings them back afterwards. Hardly ever noticed.'),
    rule('gLeast', 'Lowest resolution', '0.5', [['0.5', '50 %'], ['0.6', '60 %'], ['0.7', '70 %'], ['0.8', '80 %'], ['0.9', '90 %']], 'How far dynamic resolution may go down, as a share of the rendering resolution.'),
    look('gSmooth', 'Anti-aliasing', 'taa', [['off', 'Off'], ['fxaa', 'Simple'], ['taa', 'Over time']], 'medium', 'Smooth edges. Over time gathers many pictures into one and also enlarges lower resolutions cleanly: by far the best. Without it leaves and shadows show grain. Switching takes a moment.'),
    taste('gSharp', 'Sharpness', '0.55', 'Brings out fine detail such as branches, gravel and writing.'), taste('gBright', 'Brightness', '1', 'Lighter or darker, for your screen and your room.', 1.5, 0.5),
    { key: 'gView', name: 'Field of view', start: '0', options: [['-8', '8° less'], ['-4', '4° less'], ['0', 'Normal'], ['4', '4° more'], ['8', '8° more'], ['12', '12° more']], impact: 'low', on: 'both', kind: 'taste', say: 'How much one sees to the sides. More makes speed feel higher and shows a little more forest at once.' },
  ] },
  { id: 'world', name: 'World', list: [
    look('gForest', 'Tree detail', '1', [['0.6', 'Low'], ['0.8', 'Medium'], ['1', 'High'], ['1.4', 'Ultra'], ['1.8', 'Extreme']], 'medium', 'Up to which distance trees show every needle and branch.'), look('gTrees', 'Tree distance', '1', [['0.7', 'Near'], ['0.85', 'Medium'], ['1', 'Far'], ['1.3', 'Very far']], 'medium', 'Where trees turn from full models into pictures of themselves. The forest reaches to the horizon at every setting.', 'both'),
    look('gPlants', 'Undergrowth', '1', [['0.45', 'Thin'], ['0.75', 'Medium'], ['1', 'Dense']], 'medium', 'How many blades of grass, ferns and shrubs grow beside the road.', 'both'), look('gMeadow', 'Undergrowth distance', '135', [['60', '60 m'], ['100', '100 m'], ['135', '135 m'], ['180', '180 m']], 'low', 'How far away grass and shrubs are still drawn.'),
    look('gShape', 'Shape of the ground', '1', [['0', 'Coarse'], ['1', 'Fine']], 'low', 'How closely hills, banks and ditches follow the real ground.'), look('gRelief', 'Road and ground relief', '1', [['0.4', 'Near'], ['0.7', 'Medium'], ['1', 'Far'], ['1.8', 'Very far']], 'medium', 'Up to which distance every stone and rut in the surface catches the light by itself.'),
    look('gStones', 'Loose stones', '1', [['0', 'Off'], ['0.6', 'Near'], ['1', 'All']], 'low', 'Real stones lying on the gravel around the car.'), look('gTex', 'Texture quality', '1', [['0.25', 'Low'], ['0.5', 'Medium'], ['1', 'High']], 'low', 'How fine the pictures on ground, bark and leaves are. Mostly a matter of memory: lower it on cards with 2 GB or less.'),
    look('gAniso', 'Texture filter', '8', [['1', 'Off'], ['2', '2x'], ['4', '4x'], ['8', '8x'], ['16', '16x']], 'medium', 'Keeps the road sharp where one looks along it at a flat angle.'),
  ] },
  { id: 'things', name: 'Cars and people', list: [
    look('gCar', 'Car detail', '0.6', [['3', 'Low'], ['1.5', 'Medium'], ['0.6', 'High'], ['0', 'Always full']], 'low', 'How soon the car gets a simpler shape with distance. On High nobody can tell.'), look('gCabin', 'Cabin detail', '1', [['0', 'Simple'], ['1', 'Full']], 'low', 'Seats, switches, belts and gloves in the cockpit view.'),
    look('gMirror', 'Mirrors', '1', [['0', 'Off'], ['0.5', 'Low'], ['1', 'Normal'], ['2', 'High']], 'medium', 'The view back in the cockpit. The road behind is drawn a second time for it.', 'both'), look('gThings', 'Things beside the road', '1', [['0.6', 'Near'], ['0.8', 'Medium'], ['1', 'Far'], ['1.5', 'Very far']], 'low', 'Up to which distance signs, barriers, parked cars and tents are shown in full.', 'both'),
    look('gCrowd', 'Spectators', 'many', [['off', 'Off'], ['few', 'Few'], ['many', 'Many']], 'medium', 'People beside the road: none, about 90 or about 320 on each stage.', 'both'), look('gPeople', 'Spectator detail', '1', [['0.6', 'Low'], ['0.8', 'Medium'], ['1', 'High'], ['1.5', 'Ultra']], 'low', 'From how far away faces, hands and clothes are fully modelled.'),
  ] },
  { id: 'light', name: 'Light and air', list: [
    look('gShadow', 'Shadow quality', '2', [['0', 'Low'], ['1', 'Medium'], ['2', 'High'], ['3', 'Ultra']], 'medium', 'How sharp shadows are, near and far, by day and in the light of the lamps.'), look('gReach', 'Sharp shadow distance', '46', [['30', '30 m'], ['46', '46 m'], ['64', '64 m']], 'medium', 'How far around the car shadows show single branches. Beyond that the whole forest still throws soft ones.', 'both'),
    look('gTouch', 'Contact shading', '1', [['0', 'Off'], ['0.5', 'Simple'], ['1', 'Full']], 'medium', 'Soft shade where things touch: under the car, at the foot of trees and stones, between the grass.'), look('gBeams', 'Sunbeams', '1', [['0', 'Off'], ['0.5', 'Simple'], ['1', 'Full'], ['2', 'Fine']], 'medium', 'Light that falls through the trees into the mist.'),
    look('gWet', 'Reflections', '1', [['0', 'Simple'], ['1', 'Full']], 'low', 'Sky and trees mirrored in wet roads, puddles and ice, and the hall in the floor of the car park.'), look('gGlow', 'Glow', '1', onOff, 'low', 'Halos around lamps, flames and the sun.'),
    taste('gMist', 'Mist', '1', 'How thick the air is. Thinner shows more of the hills, thicker more of the light.', 1.5, 0.25),
  ] },
  { id: 'speed', name: 'Speed and dust', list: [
    look('gSmear', 'Motion blur', '1', [['0', 'Off'], ['0.5', 'Little'], ['1', 'Normal']], 'low', 'Softens what rushes past, as a film camera does.'), look('gFine', 'Motion blur quality', '13', [['5', 'Low'], ['9', 'Medium'], ['13', 'High'], ['21', 'Ultra']], 'low', 'How even the blur is. Low can show single steps.'),
    { key: 'feel', name: 'Speed effects', start: 'strong', options: [['off', 'Off'], ['normal', 'Normal'], ['strong', 'Strong']], impact: 'none', kind: 'taste', say: 'Shaking camera, wide lens and streaks at high speed.' },
    look('gDust', 'Dust and smoke', '1', [['0.4', 'Little'], ['0.7', 'Medium'], ['1', 'Full']], 'medium', 'How many clouds the wheels throw up. They cover much of the picture, so they cost most in a slide.'), look('gBits', 'Stones, leaves, sparks', '1', [['0', 'Off'], ['0.5', 'Some'], ['1', 'All']], 'low', 'What flies away from the wheels, and from walls and rails.', 'both'),
    look('gAir', 'Specks and snowfall', '1', [['0', 'Off'], ['0.5', 'Some'], ['1', 'All']], 'low', 'Dust in the light and snowflakes in the air.'),
    taste('gVign', 'Dark corners', '1', 'The corners of the picture get a little darker, as with a real lens.', 1.5), taste('gFringe', 'Colour fringes', '1', 'A trace of red and blue at the edges of the picture, as in old lenses.', 1.5), taste('gGrain', 'Film grain', '0', 'At 0 the picture is clean.'),
  ] },
];
/** Every setting of the graphics pages, by key. */
export const LOOKS: ReadonlyMap<string, Look> = new Map(PAGES.flatMap(p => p.list).map(l => [l.key, l]));
export const lookKeys = [...LOOKS.values()].filter(l => l.kind === 'look').map(l => l.key);

type Set1 = Record<string, string>;
/** Low, medium, high, ultra, extreme, in this order. */
const TABLE: Record<string, [string, string, string, string, string]> = {
  gPixels: ['1920', '2560', '2560', '2560', 'full'], gMost: ['0.67', '0.8', '1', '1', '1'], gSmooth: ['taa', 'taa', 'taa', 'taa', 'taa'],
  gForest: ['0.6', '0.8', '1', '1.4', '1.8'], gTrees: ['0.7', '0.85', '1', '1', '1.3'], gPlants: ['0.45', '0.75', '1', '1', '1'], gMeadow: ['60', '100', '135', '135', '180'], gShape: ['0', '1', '1', '1', '1'], gRelief: ['0.4', '0.7', '1', '1', '1.8'], gStones: ['0', '0.6', '1', '1', '1'], gTex: ['0.5', '1', '1', '1', '1'], gAniso: ['2', '4', '8', '8', '16'],
  gCar: ['3', '1.5', '0.6', '0.6', '0'], gCabin: ['0', '1', '1', '1', '1'], gMirror: ['0', '0.5', '1', '1', '2'], gThings: ['0.6', '0.8', '1', '1', '1.5'], gCrowd: ['few', 'few', 'many', 'many', 'many'], gPeople: ['0.6', '0.8', '1', '1', '1.5'],
  gShadow: ['0', '1', '2', '3', '3'], gReach: ['30', '46', '46', '46', '64'], gTouch: ['0', '0.5', '1', '1', '1'], gBeams: ['0', '0.5', '1', '1', '2'], gWet: ['0', '1', '1', '1', '1'], gGlow: ['1', '1', '1', '1', '1'],
  gSmear: ['1', '1', '1', '1', '1'], gFine: ['5', '9', '13', '13', '21'], gDust: ['0.4', '0.7', '1', '1', '1'], gBits: ['0.5', '0.5', '1', '1', '1'], gAir: ['0.5', '0.5', '1', '1', '1'],
};
export const NAMES = ['low', 'medium', 'high', 'ultra', 'extreme'] as const;
export type Preset = typeof NAMES[number]; export const nameOf = (quality: string): string => LOOKS.get('quality')!.options!.find(o => o[0] === quality)?.[1] ?? '';
export const PRESETS = Object.fromEntries(NAMES.map((n, i) => [n, Object.fromEntries(Object.entries(TABLE).map(([k, l]) => [k, l[i]]))])) as Record<Preset, Set1>;

/** What the automatic chooses from, lightest first: the qualities, and steps between them that take the better half of the next one first: what one sees most of for its price. */
const STEPS: [name: string, set: Set1][] = [
  ['Lowest', { ...PRESETS.low, gPixels: '1280', gMost: '0.59', gCrowd: 'off', gTex: '0.25', gAniso: '1', gGlow: '0', gAir: '0', gStones: '0' }],
  ['Low', PRESETS.low],
  ['Low to medium', { ...PRESETS.low, gPixels: '2560', gTex: '1', gAniso: '4', gSmear: '1', gTouch: '0.5', gShadow: '1', gPlants: '0.75', gWet: '1', gCabin: '1', gShape: '1' }],
  ['Medium', PRESETS.medium],
  ['Medium to high', { ...PRESETS.medium, gMost: '0.9', gAniso: '8', gPlants: '1', gRelief: '1', gShadow: '2', gTouch: '1', gForest: '1', gStones: '1' }],
  ['High', PRESETS.high], ['Ultra', PRESETS.ultra],
  ['Ultra to extreme', { ...PRESETS.ultra, gAniso: '16', gRelief: '1.8', gTrees: '1.3', gThings: '1.5', gPeople: '1.5', gMirror: '2', gFine: '21', gCar: '0' }],
  ['Extreme', PRESETS.extreme],
];
export const LEVELS = STEPS.map(([name, set]) => ({ name, set }));
/** The level of the picture the game had before there was a choice. */ export const HIGH = STEPS.findIndex(s => s[0] === 'High');

// ---- What it costs ----
/**
 * Work of a picture in points, 100 for `high` at 1920 x 1080 in the forest: for each pixel that is drawn, for each pixel of the screen, and for what does not depend on pixels.
 * The large ones are measured on the software card with tests/visual/prices.ts, the small ones are judgement between those, see docs/graphics.md. What a point takes on this very computer is measured in the game, and a level that was
 * chosen by these prices is tried before it counts.
 */
const BASE = { drawn: 52, shown: 18, fixed: 30 };
/** Points more or less than `high`, by setting and value. */
const PRICE: Record<string, Record<string, Partial<typeof BASE>>> = {
  gSmooth: { off: { shown: -4 }, fxaa: { shown: -3 } }, gForest: { '0.6': { fixed: -2.5 }, '0.8': { fixed: -1.3 }, '1.4': { fixed: 4 }, '1.8': { fixed: 7 } }, gTrees: { '0.7': { fixed: -3.1, drawn: -1 }, '0.85': { fixed: -1.6, drawn: -0.5 }, '1.3': { fixed: 5, drawn: 2 } },
  gPlants: { '0.45': { fixed: -1.9, drawn: -2.5 }, '0.75': { fixed: -0.9, drawn: -1 } }, gMeadow: { '60': { fixed: -0.6, drawn: -0.5 }, '100': { drawn: -0.2 }, '180': { fixed: 0.5, drawn: 0.5 } }, gShape: { '0': { fixed: -0.9 } }, gRelief: { '0.4': { drawn: -3 }, '0.7': { drawn: -1.2 }, '1.8': { drawn: 3 } }, gStones: { '0': { fixed: -0.6 }, '0.6': { fixed: -0.3 } }, gTex: { '0.25': { drawn: -1 }, '0.5': { drawn: -0.5 } }, gAniso: { '1': { drawn: -4 }, '2': { drawn: -3 }, '4': { drawn: -1.5 }, '16': { drawn: 4 } },
  gCar: { '3': { fixed: -1.3 }, '1.5': { fixed: -0.6 }, '0': { fixed: 2 } }, gThings: { '0.6': { fixed: -0.6 }, '0.8': { fixed: -0.3 }, '1.5': { fixed: 1 } }, gCrowd: { off: { fixed: -1.6 }, few: { fixed: -0.9 } }, gPeople: { '0.6': { fixed: -0.4 }, '0.8': { fixed: -0.2 }, '1.5': { fixed: 0.8 } },
  gShadow: { '0': { fixed: -1.9 }, '1': { fixed: -0.9 }, '3': { fixed: 2.5 } }, gReach: { '30': { fixed: -0.9 }, '64': { fixed: 2 } }, gTouch: { '0': { shown: -3 }, '0.5': { shown: -1.5 } }, gBeams: { '0': { shown: -3.5 }, '0.5': { shown: -1.7 }, '2': { shown: 5 } }, gWet: { '0': { drawn: -0.8 } }, gGlow: { '0': { shown: -2 } },
  gSmear: { '0': { shown: -2.5 } }, gFine: { '5': { shown: -1.5 }, '9': { shown: -0.8 }, '21': { shown: 2.5 } }, gDust: { '0.4': { drawn: -1 }, '0.7': { drawn: -0.5 } }, gBits: { '0': { fixed: -0.2 } }, gAir: { '0': { drawn: -0.1 } },
};
/** The processor's work against `high` = 1: only what makes lists longer or shorter. */
const THINK: Record<string, Record<string, number>> = { gTrees: { '0.7': -0.04, '0.85': -0.02, '1.3': 0.05 }, gPlants: { '0.45': -0.05, '0.75': -0.02 }, gCrowd: { off: -0.08, few: -0.05 }, gThings: { '0.6': -0.01, '1.5': 0.01 }, gShape: { '0': -0.01 }, gStones: { '0': -0.03, '0.6': -0.015 }, gBits: { '0': -0.02 }, gDust: { '0.4': -0.02, '0.7': -0.01 } };
const sum = (v: Set1, k: keyof typeof BASE): number => Object.entries(PRICE).reduce((a, [q, l]) => a + (l[v[q]]?.[k] ?? 0), BASE[k]);
/** Points of work for the graphics card with these settings on a screen of so many pixels. `scale`: rendering resolution, if not that of the settings. */
export function cost(v: Set1, screen: { w: number; h: number }, scale = Number(v.gMost)): number { const M = canvasOf(v.gPixels, screen), px = M.w * M.h / (1920 * 1080); return Math.max(4, sum(v, 'drawn') * px * scale * scale + sum(v, 'shown') * px + sum(v, 'fixed')); }
/** The same for the processor, 1 = `high`. */
export const thought = (v: Set1): number => Object.entries(THINK).reduce((a, [q, l]) => a + (l[v[q]] ?? 0), 1);
/** Size of the finished picture for a choice of display resolution. `screen` in real pixels. */
export function canvasOf(choice: string, screen: { w: number; h: number }): { w: number; h: number } { const k = choice === 'full' ? 1 : Math.min(1, (Number(choice) || 2560) / screen.w); return { w: Math.round(screen.w * k), h: Math.round(screen.h * k) }; }

/** Seconds a picture may take: the slowest step of the screen that still holds the wanted rate. `refresh`: seconds between two of its pictures, `wish` see gAim, `beat` see gBeat. */
export function aimFor(refresh: number, wish: string, beat = 1): number { const least = wish === 'limit' ? 0 : wish === 'auto' ? 58 : Number(wish) * 0.97; if (!least) return beat * refresh; let n = beat; while (1 / ((n + 1) * refresh) >= least) n++; return n * refresh; }
/** Longest gap between two pictures that is accepted before the picture itself gets simpler. */
export const floorFor = (refresh: number, wish: string, beat = 1): number => wish === 'auto' ? 1 / 48 : wish === 'limit' ? beat * refresh : aimFor(refresh, wish, beat);

/** What is known about the speed of this computer: milliseconds of the card per point, and of the processor for a picture on `high`. */
export interface Speed { point: number; processor: number }
/** The best level that fits. `own`: what the player has set by hand, which is part of every level. `least`: the lowest that is asked for. A little room is left for places harder than those that were measured. */
export const ROOM = 0.92, THINKS = 0.85;
export function levelFor(s: Speed, o: { screen: { w: number; h: number }; aim: number; card: number; own?: Set1 }): number {
  for (let i = LEVELS.length - 1; i > 0; i--) { const v = { ...LEVELS[i].set, ...o.own }; if (cost(v, o.screen) * s.point <= o.aim * 1000 * o.card * ROOM && thought(v) * s.processor <= o.aim * 1000 * THINKS) return i; } return 0;
}
/** Pictures per second to expect on the road with these settings, held in step with the screen, and how busy the card is with them (0-1). */
export function expect(s: Speed, v: Set1, screen: { w: number; h: number }, refresh: number, beat = 1): { fps: number; busy: number; ms: number } { const ms = cost(v, screen) * s.point, need = Math.max(ms, thought(v) * s.processor) / 1000; let n = beat; while (n * refresh < need * 1.03 && n < 60) n++; return { fps: 1 / (n * refresh), busy: ms / 1000 / (n * refresh), ms }; }

// ---- For the picture ----
/** What the picture is told. Distances and shares are factors on what the game has always had, 1 = that. */
export interface Picture {
  crisp: number; grain: number; smear: number; bright: number; fringe: number; vignette: number; mist: number; /** Degrees added to every lens. */ view: number;
  /** Widest finished picture, Infinity for the whole screen. */ pixels: number; smooth: 'taa' | 'fxaa' | 'off'; /** Samples of the motion blur. */ samples: number;
  /** 0 low to 3 ultra, -1: as the address says. */ shadow: number; /** Half the side of the sharp map, metres. */ reach: number; /** Metres of driving before it is drawn again. */ follow: number;
  forest: number; trees: number; plants: number; /** Metres. */ meadow: number; fineGround: boolean; relief: number; stones: number; texture: number; aniso: number;
  /** Pixels the car's surface may be off. */ car: number; cabin: boolean; /** 0 none, else size of the picture. */ mirrors: number; /** One picture in the mirrors for so many on the screen. */ mirrorEvery: number; things: number; crowd: Amount; people: number;
  /** Looks around every point for contact shade, 0 none. */ touch: number; /** Steps along each ray of light, 0 none. */ beams: number; wet: boolean; glow: boolean; dust: number; bits: number; air: number;
}
export function pictureOf(v: Set1): Picture {
  const n = (k: string): number => Number(v[k]); return {
    crisp: n('gSharp'), grain: n('gGrain'), smear: n('gSmear'), bright: n('gBright'), fringe: n('gFringe'), vignette: n('gVign'), mist: n('gMist'), view: n('gView'), pixels: v.gPixels === 'full' ? Infinity : n('gPixels'), smooth: v.gSmooth as Picture['smooth'], samples: n('gFine'),
    shadow: n('gShadow'), reach: n('gReach'), follow: 9, forest: n('gForest'), trees: n('gTrees'), plants: n('gPlants'), meadow: n('gMeadow'), fineGround: v.gShape === '1', relief: n('gRelief'), stones: n('gStones'), texture: n('gTex'), aniso: n('gAniso'),
    car: n('gCar'), cabin: v.gCabin === '1', mirrors: n('gMirror'), mirrorEvery: v.gMirror === '2' ? 1 : v.gMirror === '0.5' ? 3 : 2, things: n('gThings'), crowd: v.gCrowd as Amount, people: n('gPeople'), touch: n('gTouch') * 10, beams: n('gBeams') * 14, wet: v.gWet === '1', glow: v.gGlow === '1', dust: n('gDust'), bits: n('gBits'), air: n('gAir'),
  };
}
/** How far adaptive graphics may take each thing down, as a share of what was chosen. All of these are numbers the card is given anyway: nothing is built anew, so nothing stutters. */
const GIVES: [key: string, ease: (p: Picture, e: (to: number) => number) => void][] = [
  ['gForest', (p, e) => { p.forest *= e(0.6); }], ['gTrees', (p, e) => { p.trees *= e(0.75); }], ['gPlants', (p, e) => { p.plants *= e(0.55); }], ['gMeadow', (p, e) => { p.meadow *= e(0.55); }], ['gRelief', (p, e) => { p.relief *= e(0.5); }], ['gStones', (p, e) => { p.stones *= e(0.6); }],
  ['gCar', (p, e) => { p.car = Math.max(p.car, p.car + (1 - e(0)) * 1.5); }], ['gMirror', (p, e) => { p.mirrorEvery += Math.round((1 - e(0)) * 2); }], ['gThings', (p, e) => { p.things *= e(0.7); }], ['gPeople', (p, e) => { p.people *= e(0.6); }],
  ['gReach', (p, e) => { p.follow += (1 - e(0)) * 5; }], ['gBeams', (p, e) => { p.beams = p.beams && Math.max(5, Math.round(p.beams * e(0.5))); }], ['gDust', (p, e) => { p.dust *= e(0.5); }], ['gBits', (p, e) => { p.bits *= e(0.5); }],
];
/** The picture as adaptive graphics shows it for now. `ease`: 0 as chosen to 1 as simple as it gets. What is in `own` was set by hand and stays. */
export function eased(p: Picture, ease: number, own: ReadonlySet<string>): Picture { if (ease <= 0) return p; const q = { ...p }, e = (to: number): number => 1 - (1 - to) * Math.min(1, ease); for (const [k, f] of GIVES) if (!own.has(k)) f(q, e); return q; }
/** What adaptive graphics may take back, by setting. */ export const GIVEN: ReadonlySet<string> = new Set(GIVES.map(g => g[0]));
/** Is there anything left that may be eased? */
export const canEase = (own: ReadonlySet<string>): boolean => GIVES.some(([k]) => !own.has(k));
