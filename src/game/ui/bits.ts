import { emblem, word } from '../brands.ts';
import { carOf } from '../cars.ts';
import { signed } from '../sectors.ts';
import type { Road } from '../stages.ts';
import { swoosh } from './art.ts';
import { cardOf } from './cards.ts';

/** Small parts that several screens share: names of buttons, badges, lists and tables. */
export { clock } from '../run.ts';

export const DEVICES: [string, string][] = [['keys', 'Keyboard'], ['xbox', 'Xbox'], ['playstation', 'PlayStation'], ['nintendo', 'Nintendo'], ['other', 'Other']];
/** The two other buttons on the right: left and top of the four. And the shoulders. */
export const ALT: Record<string, [string, string]> = { keys: ['Del', 'T'], xbox: ['X', 'Y'], playstation: ['□', '△'], nintendo: ['Y', 'X'], other: ['3', '4'] }, SHOULDER: Record<string, [string, string]> = { keys: ['Q', 'E'], xbox: ['LB', 'RB'], playstation: ['L1', 'R1'], nintendo: ['L', 'R'], other: ['L1', 'R1'] };
/** Left and right trigger. */
export const TRIGGERS: Record<string, [string, string]> = { xbox: ['LT', 'RT'], playstation: ['L2', 'R2'], nintendo: ['ZL', 'ZR'], other: ['L2', 'R2'] };
export const BUTTONS: Record<string, [ok: string, back: string]> = { keys: ['Enter', 'Esc'], xbox: ['A', 'B'], playstation: ['✕', '○'], nintendo: ['B', 'A'], other: ['1', '2'] };
/** Shown while a stage loads: some for everyone, some for the car or the ground that is waiting. */
export const TIPS: { all: string[]; night: string[]; alone: string[]; career: string[] } & Record<string, string[]> = {
  all: ['On the start line the throttle sets the revs. Too few and the engine bogs down, too many and the wheels spin.', 'A stab at the clutch with the foot down kicks the tail out, even in a tall gear.', 'Shift down while you brake: the engine helps to slow the car.', 'Brake in a straight line, then let the brake go as you turn in.', 'Look where you want to go: right stick or mouse.', 'Going back to the road costs ten seconds. Sometimes the ditch is quicker.'],
  circuits: ['A standing start and one lap. Cross the chequered line on the asphalt.', 'Keep the centre of the car within three metres of the white line on the run-off.', 'The 100 and 50 boards count down to the next braking corner.'],
  alone: ['The ghost is your best run. T changes whose, or sends it home.', 'Nineteen others have driven every road. Rivals, on the page before the start, puts their times beside yours.'],
  career: ['Four stages make a rally. Three good ones and a ditch make tenth place.', 'The quickest five on the last stage of a rally get extra points.', 'The others have driven already. Nothing you do makes them faster or slower.', 'The two best of each team score for the maker. Your team-mates are rivals until Sunday evening.', 'Tyres and setup can be changed before every stage.'],
  forest: ['A flick the wrong way just before a tight corner brings the tail round.', 'Small trees break, but every one costs you speed.', 'Take jumps with the wheels straight and the foot down.'],
  alps: ['Ice lies only on the straights, and there is always dry road beside it.', 'The corners are dry. Brake as late as you dare.', 'The snow banks are soft. The walls are not.', 'A board with a flake on it: ice on the next straight.', 'Street tyres are quickest where the road is dry. Where snow lies at the top, stay on rally tyres.'],
  midvinter: ['Lean the tail on the snow bank and keep the foot in. It gives way, but it holds.', 'Every car runs on long studs here. They bite best when the wheels turn a little faster than the road.', 'Turn in early. On snow the car does what you asked for half a second ago.'],
  touge: ['Brake in a straight line, downhill twice as early as you think.', 'Watch your brakes: at night one can see how hot they are.', 'The gutter on the inside of a bend is as deep as a hand. Some say it holds a wheel.', 'Hairpins come in rows here. The way out of one is the way into the next.', 'Street tyres hold most just before they slide. Half a turn of the wheel is often enough.'],
  hellas: ['Loose stone holds little and slows a lot. Keep to the swept lines.', 'Take the small jumps with the wheels straight, and brake before them, not on them.', 'The rocks at the edge have been there longer than you.', 'Slow into a corner with the throttle, the gravel does the rest.'],
  night: ['At night the brakes tell you how hard you have used them. Look at the wheels.', 'L switches the lamps off, if you dare.'],
};
/** The two kinds of road a car can be set up for. */
export const ROADS: Record<Road, string> = { loose: 'gravel and snow', tarmac: 'tarmac' };
export const cap = (t: string): string => t[0].toUpperCase() + t.slice(1);
export const list = (items: [does: string, name: string, about?: string][], cls = ''): string => `<nav class="list ${cls}">${items.map(([d, n, a], i) => `<button data-do="${d}" style="--i:${i + 2}">${n}${a ? `<small>${a}</small>` : ''}</button>`).join('')}</nav>`;
export const sectors = (rows: { name: string; time: string; best: string; diff: number | null }[]): string => rows.length ? `<table class="times"><tr><th></th><th>This run</th><th>Best run</th><th></th></tr>${rows.map(r => `<tr${r.name === 'Stage' ? ' class="sum"' : ''}><td>${r.name}</td><td>${r.time}</td><td>${r.best}</td><td class="${r.diff === null ? '' : r.diff < 0 ? 'gain' : 'loss'}">${r.diff === null ? '' : signed(r.diff)}</td></tr>`).join('')}</table>` : '<p class="soft">Sector times appear here as soon as the first quarter of the stage is done.</p>';
/** A car by its number, in its own light. */
export const num = (car: string): string => { const c = carOf(car); return `<i class="num" style="--c:${c.neon}" title="${c.name}">${c.number}</i>`; };
/** In capitals this narrow the font puts the ring of the Å beside the letter, so it is drawn here. */
export const big = (t: string): string => t.replace(/[åÅ]/g, '<span class="ring" aria-label="å">a</span>');
export const logo = `<div class="logo">GRUS${swoosh}</div>`;
/** Which way round, and on the mountain roads whether that is up or down. */
export const way = (stage: string, dir: string): string => { const c = cardOf(stage), back = dir === 'back', up = back ? c.fall : c.climb, down = back ? c.climb : c.fall; return `${back ? 'Backward' : 'Forward'}${up > 150 && down < up / 6 ? ', uphill' : down > 150 && up < down / 6 ? ', downhill' : ''}`; };

/** The badge of the group a car starts in. */
export const cls = (g: string): string => `<i class="cls" title="Group ${g}">${g}</i>`;
/** The maker's emblem, the name of the car in the maker's lettering and its number. */
export const plate = (car: string): string => { const c = carOf(car); return `<span class="plate" style="--c:${c.neon}">${emblem(c.brand)}${word(c.brand.models[c.id], c.name)}</span>`; };
