import type { LandName } from './layout.ts';

/** What a car has to be set up for. Everything that is not tarmac nearly all the way belongs to rally tyres: with snow on the upper third they win on the Route des Neiges, too. */
export type Road = 'loose' | 'tarmac';
/** The stages to choose from. The file holds road and hills, see tools/stage. */
export interface StageInfo { id: string; file: string; name: string; short: string; about: string; /** Which landscape has to be loaded. */ land: LandName; /** Missing: loose. */ road?: Road; circuit?: boolean }
/**
 * A weekend: four roads through one landscape, driven in this order. The one it is named after comes last and gives extra points. `night`: driven in the dark in the championship.
 * `month` is only for the calendar on the screens.
 */
export interface RallyInfo { id: string; name: string; /** For a tab or a plate. */ short: string; place: string; country: string; month: string; surface: string; about: string; stages: { id: string; night?: boolean }[] }

export const STAGES: StageInfo[] = [
  { id: 'kvarn', file: 'kvarn.json', name: 'Kvarnbäcken', short: 'Tight, hairpins', about: 'Along the mill brook. One corner opens into the next, four of them are hairpins, and the road is never wider than it has to be.', land: 'forest' },
  { id: 'alg', file: 'alg.json', name: 'Älgpasset', short: 'Crests, medium fast', about: 'Over the shoulder of the hill where the moose cross. The road falls away behind the crests, three of them far enough to fly.', land: 'forest' },
  { id: 'mosse', file: 'mosse.json', name: 'Svartmossen', short: 'Mud, long bends', about: 'Round the black bog. Long bends and water in the hollows: a quarter of the road is mud, and mud does not answer the wheel at once.', land: 'forest' },
  { id: 'forest', file: 'stage.json', name: 'Skogslandet', short: 'Twisty, narrow', about: 'Five kilometres of narrow gravel through the forest: 31 corners, hairpins, crests.', land: 'forest' },

  { id: 'lithari', file: 'lithari.json', name: 'Lithari', short: 'Downhill, narrow', about: 'Down from the quarry, three hundred metres of fall between dry walls. Everything on this road would like to be somewhere lower.', land: 'hellas' },
  { id: 'kakovouni', file: 'kakovouni.json', name: 'Kakovouni', short: 'Uphill, hairpins', about: 'The bad mountain. Uphill from the first metre to the last, eight hairpins, and loose stone where one would like to put the power down.', land: 'hellas' },
  { id: 'meltemi', file: 'meltemi.json', name: 'Meltemi', short: 'Fast ridge, jumps', about: 'Along the ridge where the wind comes from. Wide and fast, and every jump goes a little further than it looks.', land: 'hellas' },
  { id: 'xerolithia', file: 'xerolithia.json', name: 'Xerolithia', short: 'Rough, jumps', about: 'Dry Greek hills. Loose stone that holds little and slows a lot, rocks at the edge, and a small jump behind nearly every bend.', land: 'hellas' },

  { id: 'flygrakan', file: 'flygrakan.json', name: 'Flygrakan', short: 'Three long straights', about: 'An airstrip in the woods that was never finished. Three straights to run out of gears on, and at the end of each a corner that has seen it before.', land: 'forest' },
  { id: 'storsvangen', file: 'storsvangen.json', name: 'Storsvängen', short: 'Long fast bends', about: 'Hardly a straight in it. Long bends that never quite end, taken with the car already leaning towards the next one.', land: 'forest' },
  { id: 'sjubackar', file: 'sjubackar.json', name: 'Sju Backar', short: 'Ten jumps', about: 'Seven hills, says the name. Whoever counted was not driving: there are ten jumps, and the last is the longest.', land: 'forest' },
  { id: 'fast', file: 'fast.json', name: 'Långåsen', short: 'Flat out, big jumps', about: 'Five and a half kilometres flat out: long straights, fast bends, six jumps. The big ones carry you 40 to 60 metres.', land: 'forest' },

  { id: 'yonaki', file: 'yonaki.json', name: 'Yonaki', short: 'Uphill, tight', about: 'The way up to the pass, named after a stone that cries at night. Tight corners first, then four hairpins one above the other.', land: 'touge', road: 'tarmac' },
  { id: 'takigawa', file: 'takigawa.json', name: 'Takigawa', short: 'Downhill, flowing', about: 'Beside the falling river: open, fast bends, 380 metres of fall, and only three places where one really has to brake.', land: 'touge', road: 'tarmac' },
  { id: 'tengu', file: 'tengu.json', name: 'Tengu Line', short: 'Downhill, 46 corners', about: 'It has everything the other three have, one after the other: 46 corners, and by the end the brakes know every one.', land: 'touge', road: 'tarmac' },
  { id: 'kazemori', file: 'kazemori.json', name: 'Kazemori Pass', short: 'Downhill, 43 corners', about: 'The pass above the Oroshi works: dry tarmac, white rails, 43 corners downhill, five of them hairpins in a row. Take it at night once.', land: 'touge', road: 'tarmac' },

  { id: 'lacets', file: 'lacets.json', name: 'Les Lacets', short: 'Uphill, eleven hairpins', about: 'Laced up like a boot: eleven hairpins in four kilometres. First gear, second gear, and again.', land: 'alps', road: 'tarmac' },
  { id: 'gorges', file: 'gorges.json', name: 'Gorges Bleues', short: 'Flowing, beside the drop', about: 'Along the gorge. Hardly any hairpins, one bend flows into the next, and on one side there is a wall and on the other there is nothing.', land: 'alps', road: 'tarmac' },
  { id: 'combe', file: 'combe.json', name: 'Descente de la Combe', short: 'Downhill into the village', about: 'Down from the pass, 360 metres of fall, and a finish between the houses. The brakes have the hardest day of all.', land: 'alps', road: 'tarmac' },
  { id: 'givre', file: 'givre.json', name: 'Col du Givre', short: 'Uphill, a little ice', about: 'A hill climb on winter tarmac, 360 metres up. The corners are dry. On the straights lie single patches of ice, and there is always room beside them.', land: 'alps', road: 'tarmac' },

  { id: 'glacier', file: 'glacier.json', name: 'Sous le Glacier', short: 'Downhill, snow to tarmac', about: 'It begins in deep snow and ends on dry road, and all of it goes downhill. Rally tyres: they have to live through both.', land: 'alps' },
  { id: 'colblanc', file: 'colblanc.json', name: 'Col Blanc', short: 'Uphill, mostly snow', about: 'The snow begins behind the last houses and does not end any more. Whoever is fast here was patient below.', land: 'alps' },
  { id: 'refuge', file: 'refuge.json', name: 'Le Refuge', short: 'Snow, above the trees', about: 'Above the trees from the first metre: snow, sky and a road up to a hut that has been closed since October.', land: 'alps' },
  { id: 'neiges', file: 'neiges.json', name: 'Route des Neiges', short: 'Uphill, tarmac to snow', about: 'Dry road in the valley, a few patches of ice on the straights further up, deep winter at the top. Rally tyres: the top decides.', land: 'alps' },

  { id: 'isalven', file: 'isalven.json', name: 'Isälven', short: 'Snow, fast and flowing', about: 'Along a river that has stopped for the winter. No hairpins, open bends, and just enough room to let the tail out.', land: 'midvinter' },
  { id: 'vargsparet', file: 'vargsparet.json', name: 'Vargspåret', short: 'Snow, very narrow', about: 'Where the wolf went. The narrowest road of all: forty corners, five hairpins, and the wolf never went straight.', land: 'midvinter' },
  { id: 'norrsken', file: 'norrsken.json', name: 'Norrskenet', short: 'Snow, long, crests', about: 'Six kilometres over the open hill, crest after crest between white walls. At night one drives from one lamp to the next.', land: 'midvinter' },
  { id: 'midvinter', file: 'midvinter.json', name: 'Midvinter', short: 'Snow, narrow, quick', about: 'A narrow, fast road through the forest in January: packed snow from start to finish, long studs, and a white wall on both sides to lean on.', land: 'midvinter' },
];
/** The calendar: it begins in the summer forest and ends in the deepest winter. */
export const RALLIES: RallyInfo[] = [
  { id: 'skogslandet', name: 'Rally Skogslandet', short: 'Skogslandet', place: 'Småland', country: 'Sweden', month: 'May', surface: 'Gravel', about: 'Where the series was born: narrow gravel, spruce on both sides, coffee at the finish.', stages: [{ id: 'kvarn' }, { id: 'alg' }, { id: 'mosse', night: true }, { id: 'forest' }] },
  { id: 'xerolithia', name: 'Rally Xerolithia', short: 'Xerolithia', place: 'Thessaly', country: 'Greece', month: 'June', surface: 'Rough gravel', about: 'Broken stone, dust and goats. Nobody wins it in the first hour, but many have lost it there.', stages: [{ id: 'lithari' }, { id: 'kakovouni' }, { id: 'meltemi' }, { id: 'xerolithia' }] },
  { id: 'langasen', name: 'Rally Långåsen', short: 'Långåsen', place: 'Dalarna', country: 'Sweden', month: 'August', surface: 'Fast gravel', about: 'The fastest weekend of the year. The jumps have names, and so do some of the ditches.', stages: [{ id: 'flygrakan' }, { id: 'storsvangen' }, { id: 'sjubackar' }, { id: 'fast' }] },
  { id: 'kazemori', name: 'Kazemori Touge', short: 'Kazemori', place: 'Gunma', country: 'Japan', month: 'September', surface: 'Tarmac', about: 'Four roads over one pass. The night shift of the Oroshi works has closed them, and stands along them.', stages: [{ id: 'yonaki', night: true }, { id: 'takigawa' }, { id: 'tengu' }, { id: 'kazemori' }] },
  { id: 'givre', name: 'Rallye du Givre', short: 'Givre', place: 'Savoie', country: 'France', month: 'November', surface: 'Tarmac, ice', about: 'Dry road, cold shade, and here and there a patch that was wet yesterday.', stages: [{ id: 'lacets' }, { id: 'gorges' }, { id: 'combe', night: true }, { id: 'givre' }] },
  { id: 'neiges', name: 'Rallye des Neiges', short: 'Neiges', place: 'Hautes-Alpes', country: 'France', month: 'December', surface: 'Tarmac to snow', about: 'One set of tyres for tarmac and for deep snow. They are wrong for both, and that is the point.', stages: [{ id: 'glacier' }, { id: 'colblanc' }, { id: 'refuge' }, { id: 'neiges' }] },
  { id: 'midvinter', name: 'Rally Midvinter', short: 'Midvinter', place: 'Värmland', country: 'Sweden', month: 'January', surface: 'Snow', about: 'The last one, in the deepest cold. Long studs, white walls, and somebody becomes champion.', stages: [{ id: 'isalven' }, { id: 'vargsparet' }, { id: 'norrsken', night: true }, { id: 'midvinter' }] },
];
// A closed lap belongs in the time trial list, never in the rally calendar.
export interface CircuitInfo extends StageInfo { circuit: true; country: string }
function circuit(id: string, name: string, country: string, short: string, about: string): CircuitInfo {
  return { id, file: id + '.json', name, country, short, about, land: 'touge', road: 'tarmac', circuit: true };
}
export const CIRCUITS: CircuitInfo[] = [
  circuit('sunbank', 'Sunbank Speedway', 'United States', 'Banking, infield', 'Off the banking and straight into the infield. Save some road on the way out of the horseshoe for the long run back up the bank.'),
  circuit('duinmeer', 'Duinmeer', 'Netherlands', 'Dunes, banked turns', 'A tight turn at the end of the straight, then up into the dunes. The last bend leans so far over you can get on the power halfway round.'),
  circuit('torrente', 'Autodromo Torrente', 'Italy', 'Chicanes, fast sweepers', 'A pair of chicanes on the way out and two quick bends on the way home. Leave the brakes alone through the big curve by the pits.'),
  circuit('locks', 'Écluse Saint-Paul', 'Canada', 'Stop and go', 'Along the old lock gates. The hairpin is so slow you can see the other end of the island before you get the wheel straight.'),
  circuit('highrock', 'High Rock', 'Australia', 'Mountain, long straights', 'All the way up the mountain in a handful of turns. Over the top the road folds back on itself, then drops into the longest straight of the lap.'),
  circuit('lagoa', 'Lagoa Alta', 'Brazil', 'Downhill S, uphill finish', 'Down the steps to the lake, then back up through the infield. Save some road for the last right. Its exit sets up the climb back to the stripe.'),
  circuit('aubiers', 'Les Aubiers', 'France', 'Long straight, heavy braking', 'Two chicanes break up the old highway. Brake while the car is straight. At the far end of the lap the bends come in pairs.'),
  circuit('mizuki', 'Mizuki Circuit', 'Japan', 'Linked esses, double apex', 'One turn too deep in the esses and you pay for it three corners later. Two bites at the far bend, then hold your nerve on the run back.'),
  circuit('brume', 'Val de Brume', 'Belgium', 'Steep climb, fast valley', 'The road plunges from a hairpin into a hollow. Pick a line up the other side before the crest hides the turn.'),
  circuit('falkenwald', 'Falkenwald', 'Germany', 'Endurance, blind crests', 'One long ribbon of tarmac over the forest ridges. Remember where the road goes after the crests. The reward is the long straight home.'),
];
export const ROADS: StageInfo[] = [...STAGES, ...CIRCUITS];
export const stageOf = (id: string | null | undefined): StageInfo => ROADS.find(s => s.id === id) ?? STAGES.find(s => s.id === 'forest')!;
export const roadOf = (id: string | null | undefined): Road => stageOf(id).road ?? 'loose';
/** The weekend a stage belongs to. */
export const rallyOf = (stage: string | null | undefined): RallyInfo => RALLIES.find(r => r.stages.some(s => s.id === stage)) ?? RALLIES[0];
export const rallyById = (id: string): RallyInfo => RALLIES.find(r => r.id === id) ?? RALLIES[0];
