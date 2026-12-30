import type { LandName } from '../layout.ts';

/** What a driver is good at. Numbers are shares of a stage time: 0.005 is half a second in a hundred. */
export interface Driver {
  id: string; name: string; /** Whose car: the id of a maker, see brands.ts. */ brand: string; /** Where somebody comes from, in three letters. */ from: string; /** One line for the team page. */ line: string;
  /** 0 the quickest of the field, 1 the slowest. */ pace: number; /** How much the times go up and down. */ wild: number; /** Faster (negative) or slower where the ground is like this. */ likes?: Partial<Record<LandName, number>>; /** Faster or slower in the dark. */ night?: number;
}
/** Four to a team. The last of each is the junior: whoever signs for that maker gets the seat. All invented. */
export const DRIVERS: Driver[] = [
  { id: 'lindqvist', name: 'Ebba Lindqvist', brand: 'skarv', from: 'SWE', line: 'Won her first rally in her aunt\'s car. Gave it back washed.', pace: 0.03, wild: 0.0050, likes: { midvinter: -0.008, touge: 0.005 } },
  { id: 'frisk', name: 'Torsten Frisk', brand: 'skarv', from: 'SWE', line: 'Has driven every road in Småland, some of them forwards.', pace: 0.36, wild: 0.0035, likes: { forest: -0.007, hellas: 0.004 } },
  { id: 'oberg', name: 'Malin Öberg', brand: 'skarv', from: 'SWE', line: 'Quick in the dark. Will not say why.', pace: 0.58, wild: 0.0065, night: -0.012 },
  { id: 'rask', name: 'Jonte Rask', brand: 'skarv', from: 'SWE', line: 'The junior. Knows all the numbers and none of the ditches.', pace: 0.88, wild: 0.0095 },
  { id: 'vogt', name: 'Konrad Vogt', brand: 'isegrim', from: 'GER', line: 'Drives the same time twice and is annoyed by the difference.', pace: 0.05, wild: 0.0022, likes: { alps: -0.004 } },
  { id: 'reuter', name: 'Anke Reuter', brand: 'isegrim', from: 'GER', line: 'Brakes last. Measured, not claimed.', pace: 0.24, wild: 0.0048, likes: { touge: -0.006, midvinter: 0.005 } },
  { id: 'holz', name: 'Dietmar Holz', brand: 'isegrim', from: 'GER', line: 'Twenty-two seasons, one roll, and he still talks about it.', pace: 0.70, wild: 0.0030 },
  { id: 'brandis', name: 'Falk Brandis', brand: 'isegrim', from: 'GER', line: 'The junior. Fast on paper, and the paper is very neat.', pace: 0.84, wild: 0.0080 },
  { id: 'marsal', name: 'Lucien Marsal', brand: 'causse', from: 'FRA', line: 'Learned on the plateau, behind sheep. Overtook them.', pace: 0.20, wild: 0.0055, likes: { alps: -0.008, forest: 0.003 } },
  { id: 'ferrand', name: 'Odile Ferrand', brand: 'causse', from: 'FRA', line: 'Her notes say "flat" where others write a prayer.', pace: 0.06, wild: 0.0072, likes: { alps: -0.003, hellas: 0.004 } },
  { id: 'roche', name: 'Bastien Roche', brand: 'causse', from: 'FRA', line: 'Wins or walks home. Good shoes.', pace: 0.48, wild: 0.0110 },
  { id: 'caylar', name: 'Mathis Caylar', brand: 'causse', from: 'FRA', line: 'The junior. The baker\'s grandson, still smells of bread.', pace: 0.92, wild: 0.0085 },
  { id: 'arakawa', name: 'Kenji Arakawa', brand: 'oroshi', from: 'JPN', line: 'Knows forty-three corners by heart and distrusts all others.', pace: 0.02, wild: 0.0040, likes: { touge: -0.010, hellas: 0.005 }, night: -0.004 },
  { id: 'shirase', name: 'Naomi Shirase', brand: 'oroshi', from: 'JPN', line: 'Weighs her gloves before a rally.', pace: 0.30, wild: 0.0038, likes: { touge: -0.005, midvinter: -0.003 } },
  { id: 'kuroda', name: 'Tetsuo Kuroda', brand: 'oroshi', from: 'JPN', line: 'Night shift, third year. Drives after work, to relax.', pace: 0.52, wild: 0.0060, night: -0.010 },
  { id: 'minase', name: 'Haru Minase', brand: 'oroshi', from: 'JPN', line: 'The junior. Asked for less weight and got less salary.', pace: 0.86, wild: 0.0075 },
  { id: 'whitlock', name: 'Dale Whitlock', brand: 'harlan', from: 'USA', line: 'Says corners are a kind of slow straight.', pace: 0.10, wild: 0.0062, likes: { hellas: -0.007, alps: 0.005 } },
  { id: 'calloway', name: 'June Calloway', brand: 'harlan', from: 'USA', line: 'Test driver at the forge. Has bent more steel than they have cast.', pace: 0.16, wild: 0.0050, likes: { forest: -0.004, hellas: -0.004 } },
  { id: 'tuttle', name: 'Wes Tuttle', brand: 'harlan', from: 'USA', line: 'Never lifts on a jump. Never.', pace: 0.64, wild: 0.0100, likes: { forest: -0.005, midvinter: 0.006 } },
  { id: 'barlow', name: 'Cody Barlow', brand: 'harlan', from: 'USA', line: 'The junior. Saw snow for the first time last week.', pace: 0.96, wild: 0.0090, likes: { midvinter: 0.008 } },
];
/** How the player is called in the tables of the field. */ export const YOU = 'you';
export const driverOf = (id: string): Driver | undefined => DRIVERS.find(d => d.id === id);
/** Whose seat one gets at a maker. */
export const seatOf = (brand: string): Driver => DRIVERS.filter(d => d.brand === brand).at(-1)!;
/** Those one drives against: everybody except the one whose seat is taken. */
export const rivalsOf = (brand: string): Driver[] => { const s = seatOf(brand); return DRIVERS.filter(d => d !== s); };
