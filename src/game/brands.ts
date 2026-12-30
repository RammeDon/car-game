import art from './brandart.json';
import streetArt from './streetart.json';

/** The rally and street car makers, their stories, and the three groups their cars start in. All invented. */
export interface Word { d: string; w: number }
export interface Brand { id: string; name: string; land: string; since: number; town: string; /** Motto and what it means. */ motto: string; means: string; /** Its light, as a CSS colour. */ neon: string; /** One line for the choice of makers. */ line: string; story: string[]; /** How to know its cars. */ sign: string; cars: string[]; emblem: string; word: Word; models: Record<string, Word> }
type Art = Record<string, { emblem: string; word: Word; cars: Record<string, Word> }>;
const of = (id: string) => { const a = (art as Art)[id]; return { id, emblem: a.emblem, word: a.word, models: a.cars }; };

export const BRANDS: Brand[] = [
  {
    ...of('skarv'), name: 'Skarv', land: 'Sweden', since: 1934, town: 'Hamnvik', motto: 'Startar ändå.', means: 'Starts anyway.', neon: '#2f9bff', cars: ['car41', 'car17', 'car2'],
    line: 'Built by people who made boat engines and never trusted good weather.',
    story: [
      'Hamnvik lies where the road ends and the ice road begins. Skarv built engines for its fishing boats, and nothing else, until the winter of 1934, when three lorries refused to start and the catch froze on the quay. By spring the workshop had a car of its own. It was square, loud, and it started.',
      'The cormorant on the nose is the one that stands on the skerries in January with its wings open, as if the wind were doing it a favour. The company has changed hands twice. The test has not changed: a car stands on the quay for one night, and in the morning somebody turns the key. Once.',
    ],
    sign: 'Upright and square, straight lines, one thin line of light across the nose.',
  },
  {
    ...of('isegrim'), name: 'Isegrim', land: 'Germany', since: 1949, town: 'Wolfsgrund', motto: 'Im Rudel. Allein vorn.', means: 'In the pack. Alone in front.', neon: '#ff2a4d', cars: ['car30', 'car63', 'car10'],
    line: 'Mining engineers with a slide rule, a grudge and no taste for luck.',
    story: [
      'When the silver ran out, Wolfsgrund had a shaft four hundred metres deep, a winding engine, and eleven engineers with nothing to lift. In 1949 they put wheels on what they knew. The first cars were tested at night in the old galleries, because nobody down there could see them fail.',
      'Isegrim is the wolf in the old fables: clever, hungry, never invited. The works still files every part to the hundredth and writes down who did it. Ask why a car came second and you will be shown a drawing. Ask why it came first and you will be shown the same drawing.',
    ],
    sign: 'Two round eyes in a dark mask, edges as if folded from steel, arches screwed on.',
  },
  {
    ...of('causse'), name: 'Causse', land: 'France', since: 1956, town: 'Peyrelade', motto: 'Petit. Pas gentil.', means: 'Small. Not nice.', neon: '#ff7a1a', cars: ['car6', 'car8', 'car21'],
    line: 'Two farm boys, a delivery van and a hill that belonged to other people.',
    story: [
      'On the high plateau above Peyrelade there is limestone, thyme, and one road worth driving. Every August rich men came up from the valley to race on it. In 1956 the two sons of a man who mended pumps came along with the baker\'s van. It had a pump engine in it. The bread was still in the back. They won by nine seconds.',
      'Nobody has ever called a Causse handsome. They are as short as the law allows and wider than the road likes, and like the boar on the badge they do not turn away when something comes towards them. The brothers fell out in 1971 over a gear ratio and never spoke again. Both were right, says the factory, and builds both.',
    ],
    sign: 'Very short, very wide, round arches, lamps that slant like tusks.',
  },
  {
    ...of('oroshi'), name: 'Oroshi', land: 'Japan', since: 1962, town: 'Kazemori', motto: 'Kudari de katsu.', means: 'Win it downhill.', neon: '#2feec0', cars: ['car33', 'car12', 'car3'],
    line: 'From the foot of a pass where the wind arrives before the snow does.',
    story: [
      'An oroshi is the wind that falls down a mountain. In Kazemori it comes every night around ten, and since 1962 the night shift has gone out to meet it. The company made pumps for snow cannons. The pass above the factory had forty-three corners. One thing led to another.',
      'They weigh everything here: bolts, paint, excuses. A car leaves for the pass at midnight, comes back before the first bus, and what the driver says is written on a card and pinned above the bench. The oldest card still hangs there. It says: good. Lighter would be better.',
    ],
    sign: 'A clean wedge, lamps in two steps, large vents, and every one of them has a job.',
  },
  {
    ...of('harlan'), name: 'Harlan', land: 'USA', since: 1946, town: 'Bethel Forge', motto: 'Plenty is a start.', means: 'And it is never the end.', neon: '#ffc21a', cars: ['car38', 'car57', 'car52'],
    line: 'Forge people. They were told that corners exist and have asked to see one.',
    story: [
      'Bethel Forge, Ohio, cast crankshafts for river tugs. When the river trade went, the foundry kept the patterns and looked for something else to put them in. The first Harlan of 1946 was a pick-up with a tug engine. It could pull a barn. Nobody had asked it to, but there is a photograph.',
      'The rattlesnake on the badge is there for a reason: it warns you first. Every Harlan does. The engine stands in front of you and shakes the bonnet, the power goes to the wheels behind you, and between the two there is a lot of car. Engineers from other makers come to Ohio now and then and ask about weight. They get coffee, and a ride.',
    ],
    sign: 'A long flat bonnet with something on it, a dark nose with the lamps deep inside, broad hips, three bars of light at the back.',
  },
];
/** Keep the five works teams and their homologated entries separate from the
 * street shops. A returning maker keeps its sign and gets a new set of cars. */
const shops: Record<string, Omit<Brand, 'id' | 'emblem' | 'word' | 'cars' | 'models'>> = {
  mizuchi: {
    name: 'Mizuchi', land: 'Japan', town: 'Kawazu', since: 1978, neon: '#29d5ff',
    motto: 'Mizu no yō ni.', means: 'Like water.', line: 'The river garage. One car for each bank.',
    story: [
      'The first thing the brothers built together was a pump to get the river out of the garage. They painted the high water mark on the door. Everything that could get wet went below the line, everything electrical went above it.',
      'After the new bridge went in, one brother kept the shop. The other took the ferry shed across the water. They still test on the same road, setting off from opposite ends. There is a river dragon on both doors.',
    ],
    sign: 'A coiled river dragon, pearl paint, twin blades at the corners of the nose.',
  },
  saika: {
    name: 'Saika', land: 'Japan', town: 'Asahino', since: 1986, neon: '#ff54ab',
    motto: 'Asa made.', means: 'Until morning.', line: 'A hillclimb team that pays the bills with paint.',
    story: [
      'The workshop opens at dusk. On one side of the glass they paint helmets and motorcycle tanks. On the other they make little cars to carry them over the ridge.',
      'On a clear morning the sun first appears between the two summits at the top of the pass. Make it up there in time and the owner paints the sunrise on your key.',
    ],
    sign: 'A rising sun between two peaks, high roof, deep sill and one broad blade over the back.',
  },
  benton: {
    name: 'Benton', land: 'USA', town: 'Larkspur', since: 1967, neon: '#ffa168',
    motto: 'Run what you brung.', means: 'Drive it home too.', line: 'From the closing bell at the mill to the first light on the strip.',
    story: [
      'The night foreman of a Texas stamping mill bought the quarter mile of concrete between the loading dock and the county line. On Fridays he used it to find out who had done the best work on the line that week.',
      'The trophy was a spur punched out of a scrap of sheet steel. A few have made it into display cases. Most are still screwed to the cars.',
    ],
    sign: 'A steel spur, cut-off tail, wide rear tyres and a dark stripe over the bonnet.',
  },
  rabe: {
    name: 'Rabe', land: 'Germany', town: 'Schieferau', since: 1981, neon: '#b5ef50',
    motto: 'Spät bremsen.', means: 'Brake late.', line: 'Rear seats out, engine in. The family firm has two seats left.',
    story: [
      'On the way back from a hillclimb the mechanic stopped at a breaker’s yard for a gearbox. She left with a whole delivery car. Its little engine went into the yard crane and her race engine into the space behind the front seats.',
      'In Schieferau a raven drops walnuts over the tram lines to split them. The bird on the boot is that raven, an instant before it lets go.',
    ],
    sign: 'A diving raven, broad shoulders, vents behind the doors and a wing that almost hides the roof.',
  },
};
export const STREET_BRANDS: Brand[] = Object.entries(streetArt).map(([id, a]) => {
  const b = BRANDS.find(r => r.id === id);
  return { ...(b ?? shops[id]), id, emblem: b?.emblem ?? a.emblem, word: b?.word ?? a.word, models: a.cars, cars: Object.keys(a.cars) };
});
export const brandOf = (car: string): Brand => BRANDS.find(b => b.cars.includes(car)) ?? STREET_BRANDS.find(b => b.cars.includes(car)) ?? BRANDS[0];

export interface Group { id: 'Z' | 'X' | 'S'; name: string; about: string }
export const GROUPS: Group[] = [
  { id: 'Z', name: 'Group Z', about: 'Two driven wheels, 220 to 310 hp. No excuses.' },
  { id: 'X', name: 'Group X', about: '350 to 430 hp. Turbo or a big engine, quick everywhere.' },
  { id: 'S', name: 'Group S', about: '450 hp and far more. Four driven wheels and hardly a tonne, or two and a great deal of engine. Built when nobody asked whether one should.' },
];

const svg = (view: string, d: string, cls: string, label: string): string => `<svg class="${cls}" viewBox="${view}" role="img" aria-label="${label}"><path fill="currentColor" fill-rule="evenodd" d="${d}"/></svg>`;
export const emblem = (b: Brand, cls = 'emblem'): string => svg('-104 -104 208 208', b.emblem, cls, b.name);
export const word = (w: Word, label: string, cls = 'word'): string => svg(`0 -2 ${w.w} 104`, w.d, cls, label);
/** The emblem and the name side by side. */
export const mark = (b: Brand): string => `<span class="mark" style="--c:${b.neon}">${emblem(b)}${word(b.word, b.name)}</span>`;
