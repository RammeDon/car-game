import type { LandName } from './layout.ts';

/** What a car has to be set up for. Everything that is not tarmac nearly all the way belongs to rally tyres: with snow on the upper third they win on the Route des Neiges, too. */
export type Road = 'loose' | 'tarmac';
/** The stages to choose from. The file holds road and hills, see tools/stage. */
export interface StageInfo { id: string; file: string; name: string; short: string; about: string; /** Which landscape has to be loaded. */ land: LandName; /** Missing: loose. */ road?: Road }
export const STAGES: StageInfo[] = [
  { id: 'forest', file: 'stage.json', name: 'Skogslandet', short: '5.1 km, twisty', about: 'Five kilometres of narrow gravel through the forest: 31 corners, hairpins, crests.', land: 'forest' },
  { id: 'fast', file: 'fast.json', name: 'Långåsen', short: '5.6 km, fast, big jumps', about: 'Five and a half kilometres flat out: long straights, fast bends, six jumps. The big ones carry you 40 to 60 metres.', land: 'forest' },
  { id: 'midvinter', file: 'midvinter.json', name: 'Midvinter', short: '5.2 km, snow, narrow', about: 'A narrow, fast road through the forest in January: packed snow from start to finish, long studs, and a white wall on both sides to lean on.', land: 'midvinter' },
  { id: 'givre', file: 'givre.json', name: 'Col du Givre', short: '5.1 km, tarmac, a little ice', about: 'A hill climb on winter tarmac, 365 metres up. The corners are dry. On the straights lie single patches of ice, and there is always room beside them.', land: 'alps', road: 'tarmac' },
  { id: 'neiges', file: 'neiges.json', name: 'Route des Neiges', short: '4.8 km, tarmac to snow', about: 'Dry road in the valley, a few patches of ice on the straights further up, deep winter at the top. Rally tyres: the top decides.', land: 'alps' },
  { id: 'kazemori', file: 'kazemori.json', name: 'Kazemori Pass', short: '5.2 km, tarmac, downhill', about: 'The pass above the Oroshi works: dry tarmac, white rails, 43 corners downhill, five of them hairpins in a row. Take it at night once.', land: 'touge', road: 'tarmac' },
  { id: 'xerolithia', file: 'xerolithia.json', name: 'Xerolithia', short: '5.3 km, rough gravel, jumps', about: 'Dry Greek hills. Loose stone that holds little and slows a lot, rocks at the edge, and a small jump behind nearly every bend.', land: 'hellas' },
];
export const stageOf = (id: string | null | undefined): StageInfo => STAGES.find(s => s.id === id) ?? STAGES[0];
export const roadOf = (id: string | null | undefined): Road => stageOf(id).road ?? 'loose';
