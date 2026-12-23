/** The stages to choose from. The file holds road and hills, see tools/stage. */
export interface StageInfo { id: string; file: string; name: string; short: string; about: string }
export const STAGES: StageInfo[] = [
  { id: 'forest', file: 'stage.json', name: 'Skogslandet', short: '5.1 km, twisty', about: 'Five kilometres of narrow gravel through the forest: 31 corners, hairpins, crests.' },
  { id: 'fast', file: 'fast.json', name: 'Långåsen', short: '5.6 km, fast, big jumps', about: 'Five and a half kilometres flat out: long straights, fast bends, six jumps. The big ones carry you 40 to 60 metres.' },
];
export const stageOf = (id: string | null | undefined): StageInfo => STAGES.find(s => s.id === id) ?? STAGES[0];
