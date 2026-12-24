/** The stages to choose from. The file holds road and hills, see tools/stage. */
export interface StageInfo { id: string; file: string; name: string; short: string; about: string; /** Which landscape has to be loaded. */ land: 'forest' | 'alps' }
export const STAGES: StageInfo[] = [
  { id: 'forest', file: 'stage.json', name: 'Skogslandet', short: '5.1 km, twisty', about: 'Five kilometres of narrow gravel through the forest: 31 corners, hairpins, crests.', land: 'forest' },
  { id: 'fast', file: 'fast.json', name: 'Långåsen', short: '5.6 km, fast, big jumps', about: 'Five and a half kilometres flat out: long straights, fast bends, six jumps. The big ones carry you 40 to 60 metres.', land: 'forest' },
  { id: 'givre', file: 'givre.json', name: 'Col du Givre', short: '5.1 km, tarmac, a little ice', about: 'A hill climb on winter tarmac, 365 metres up. The corners are dry. On the straights lie single patches of ice, and there is always room beside them.', land: 'alps' },
  { id: 'neiges', file: 'neiges.json', name: 'Route des Neiges', short: '4.8 km, tarmac to snow', about: 'Dry road in the valley, a few patches of ice on the straights further up, deep winter at the top.', land: 'alps' },
];
export const stageOf = (id: string | null | undefined): StageInfo => STAGES.find(s => s.id === id) ?? STAGES[0];
