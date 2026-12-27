import { CAR_PHYSICS, type CarPhysics } from '../physics/vehicle.ts';
import { type Brand, brandOf, type Group } from './brands.ts';
import FACTS from './carfacts.json';

/** Figures as the simulation drives them, measured by tools/car/facts.ts; tests/physics/facts.test.ts measures them again. */
export interface CarFacts { hp: number; hpAt: number; nm: number; nmAt: number; kg: number; /** Seconds, metres, km/h. */ to100: number; stop: number; top: number }
export interface Gauge { top: number; red: number; shift: number; boost: number }
export interface CarInfo {
  street?: 'JDM' | 'Muscle' | 'German';
  id: string; number: number; /** Maker and model, and the model alone. */ name: string; model: string; brand: Brand; group: Group['id']; /** Year the works first ran it. */ year: number;
  /** Which wheels are driven, where the engine sits. */ drive: string; engine: string; place: 'Front' | 'Mid' | 'Rear'; /** One line on how it drives, and its story. */ about: string; story: string; tips: string[];
  /** Its light in the menus, as a CSS colour: that of its maker. */ neon: string; /** Rev counter: end of the scale, start of the red, and when to shift; end of the boost scale in bar, 0 without a turbo. */ gauge: Gauge; facts: CarFacts; physics: CarPhysics;
}
type Entry = Omit<CarInfo, 'name' | 'brand' | 'neon' | 'facts' | 'physics'>;
const AWD = 'Four-wheel drive', RWD = 'Rear-wheel drive', FWD = 'Front-wheel drive';

const LIST: Entry[] = [
  { id: 'car41', number: 41, model: 'Fyr', group: 'Z', year: 1983, drive: RWD, engine: '2.3 straight four, turbo', place: 'Front', gauge: { top: 8000, red: 6500, shift: 6000, boost: 1.5 },
    about: 'A square saloon with a long breath. Patient below 3000, then it leans on the rear tyres and keeps leaning.',
    story: 'Doctors drove it, and vicars, and the woman who ran the post boat. Then a mechanic in Hamnvik put a lorry turbo on the family car to pull a boat out of the ice, and forgot to take it off. A fyr is a lighthouse: tall, upright, impossible to miss, and always in the same place on Monday. On Sundays it was sideways.', tips: ['Skarv Fyr: open the throttle early. The turbo needs a second, the corner does not last longer.', 'Skarv Fyr: the long wheelbase forgives. Hold the slide and wait.'] },
  { id: 'car17', number: 17, model: 'Kuling', group: 'X', year: 2001, drive: AWD, engine: '2.0 flat four, turbo', place: 'Front', gauge: { top: 8000, red: 6800, shift: 6100, boost: 2 },
    about: 'Grip out of every corner and a turbo that hits at 3500 rpm. Slides on all four wheels.',
    story: 'Kuling is what the shipping forecast says before it says storm. Four cylinders lying flat, two and two, because the man who drew it had spent his life with boat engines and saw no reason to start again. It was meant to be the sensible one. It has been fished out of more ditches than any other Skarv, and it started every time.', tips: ['The Kuling is strongest from 4000 to 6000 rpm. Too high a gear means waiting for the turbo.'] },
  { id: 'car2', number: 2, model: 'Rev', group: 'S', year: 1985, drive: AWD, engine: '2.1 straight four, turbo', place: 'Mid', gauge: { top: 9000, red: 7500, shift: 7200, boost: 2.5 },
    about: 'Drawn as a rally car from the first line. The weight sits in the middle, so it turns like a coin.',
    story: 'A rev is a reef, the kind that is not on the chart. For once Hamnvik started with an empty sheet: engine behind the seats, gearbox between the driver\'s feet and the front wheels, nothing carried over but the light across the nose. The rules changed before it had finished its second winter. One stood on the quay for years under a tarpaulin. Every January somebody turned the key.', tips: ['Skarv Rev: brake hard and late. The weight sits right, all four tyres work.', 'Skarv Rev: below 3500 rpm there is nothing. Take one gear lower than you think.'] },
  { id: 'car30', number: 30, model: 'Rudel', group: 'Z', year: 1987, drive: RWD, engine: '2.3 straight four', place: 'Front', gauge: { top: 9000, red: 8000, shift: 7700, boost: 0 },
    about: 'No turbo, no front drive, no mercy. The throttle steers the tail, so wait until the car points straight.',
    story: 'The Wolfsgrund night shift built the engine first and looked for a car afterwards. Four cylinders, each with a throttle of its own, balanced by hand until a coin stood on the cam cover at eight thousand. Rudel means pack, and they were sold in packs: every village had three, and on Saturday evenings all three were on the same road.', tips: ['Isegrim Rudel: straighten the wheel first, then open the throttle.', 'The Rudel pulls hardest between 6000 and 8000 rpm. Hold on to the gear.'] },
  { id: 'car63', number: 63, model: 'Fang', group: 'X', year: 1999, drive: RWD, engine: '3.6 flat six', place: 'Rear', gauge: { top: 9000, red: 8100, shift: 7750, boost: 0 },
    about: 'Hangs behind the rear axle: endless traction out of a bend, and a pendulum for those who lift.',
    story: 'Every engineer in Wolfsgrund can prove that the engine is in the wrong place. The proof fills a folder. The folder has stood in the driver\'s footwell since 1963 as a door wedge, because every one who took the car out to finish the argument came back late, muddy and quiet. Fang is the tooth. It is also what one does with something that comes flying.', tips: ['Isegrim Fang: brake in a straight line, turn in, then throttle. Never lift in the middle.', 'The Fang has little weight on the front wheels. Trail the brake into the corner and it bites.'] },
  { id: 'car10', number: 10, model: 'Heuler', group: 'S', year: 1984, drive: AWD, engine: '2.1 straight five, turbo', place: 'Front', gauge: { top: 9000, red: 7600, shift: 7250, boost: 2.5 },
    about: 'Five cylinders ahead of the front axle and a chassis cut short to make it turn at all. It has to be thrown.',
    story: 'It would not turn, so they sawed thirty centimetres out of the middle. It would still not turn, so they gave it more power. Somewhere in between it became the fastest thing on loose ground, and the loudest: the five-cylinder beat carried across two valleys, and people were at the roadside ten minutes before the car was. Heuler: the one that howls.', tips: ['Isegrim Heuler: it wants to go straight on. Flick it the wrong way first, then in.', 'The Heuler turns best with the left foot on the brake and the right one down.'] },
  { id: 'car6', number: 6, model: 'Marcassin', group: 'Z', year: 1998, drive: FWD, engine: '1.6 straight four', place: 'Front', gauge: { top: 10000, red: 9300, shift: 9050, boost: 0 },
    about: 'Small, light, nervous. Lives between 6500 and 9500 rpm, pulls wide on power and turns in the moment you lift.',
    story: 'A marcassin is a wild boar in its first summer: striped, thirty centimetres high, and convinced of itself. This one began as the car for people who could not afford a Causse. The younger brother gave it an engine that does nothing at all until the needle has passed the vertical, and told the customers to stop being shy.', tips: ['Causse Marcassin: when it pushes wide, lift. The nose comes back at once.', 'The Marcassin only wakes up at 6500 rpm. Let it scream.', 'Causse Marcassin: a tug at the handbrake turns it into a hairpin.'] },
  { id: 'car8', number: 8, model: 'Ragot', group: 'X', year: 1981, drive: RWD, engine: '1.4 straight four, turbo', place: 'Mid', gauge: { top: 8000, red: 7200, shift: 6900, boost: 2.5 },
    about: 'A small engine under huge pressure where the back seat used to be. Nothing, nothing, then all of it at once.',
    story: 'The older brother took the shopping car, threw out the back seat and put the engine there. His wife asked where the children were supposed to sit. He is said to have looked at the car for a long time. A ragot is a boar of two, no longer with the family and not yet wise. It is also the French word for gossip, and there has been plenty.', tips: ['Causse Ragot: the turbo arrives late and all at once. Point the car first.', 'The Ragot is short. It spins faster than you think, and catches faster too.'] },
  { id: 'car21', number: 21, model: 'Solitaire', group: 'S', year: 1986, drive: AWD, engine: '1.8 straight four, turbo', place: 'Mid', gauge: { top: 9000, red: 7500, shift: 7250, boost: 2.5 },
    about: 'Short, broad and light, the engine across behind the seats. Changes its mind faster than its driver.',
    story: 'The only car both brothers signed, in different rooms. One wanted it lighter, the other wanted it wider, so it is both. An old boar that lives alone is called a solitaire, and the hunters on the plateau leave it in peace. In its last season it won on tarmac, on gravel and in snow, and was then forbidden. The factory framed the letter.', tips: ['Causse Solitaire: small movements. It has turned before you have finished asking.', 'The Solitaire sends two thirds of its power to the rear. On ice, half the pedal is plenty.'] },
  { id: 'car33', number: 33, model: 'Nagi', group: 'Z', year: 2000, drive: FWD, engine: '2.0 straight four', place: 'Front', gauge: { top: 10000, red: 8800, shift: 8550, boost: 0 },
    about: 'Wide shoulders over the front wheels that do all the work. Two litres that sing to 9000.',
    story: 'Nagi is the calm between two winds, the half hour in which the smoke in Kazemori stands straight up. The engineers gave the name to a quiet coupe. Then the night shift found out that the rules allowed twenty more centimetres of width and forgot to forbid the rest. It is still the calmest car they make. That says something about the others.', tips: ['Oroshi Nagi: brake early, turn in, and pull it out with the throttle. The front does everything.', 'The Nagi sings above 7000 rpm. Shift at the last light.'] },
  { id: 'car12', number: 12, model: 'Nowaki', group: 'X', year: 2002, drive: AWD, engine: '2.0 straight four, turbo', place: 'Front', gauge: { top: 8000, red: 7000, shift: 6500, boost: 2 },
    about: 'Four doors, one turbo, and a differential between the axles that pulls it round the bend.',
    story: 'Nowaki is the old word for the autumn storm that parts the grass on the fields. It takes the children to school, says the brochure, and that is true, with four doors and a boot. The eighth version differs from the seventh in eleven parts, none of which can be seen. Each has a card above the bench. Ten of them say: good. One says: why did we not do this before.', tips: ['Oroshi Nowaki: turn in on the brake, then throttle early. The centre pulls it straight.', 'The Nowaki sits on its front wheels. Let the brake go before you ask it to turn hard.'] },
  { id: 'car3', number: 3, model: 'Kogarashi', group: 'S', year: 1985, drive: AWD, engine: '1.8 straight four, compressor and turbo', place: 'Mid', gauge: { top: 9000, red: 8100, shift: 7850, boost: 2.5 },
    about: 'Compressor for below, turbo for above, so there is no gap and no warning. The lightest and the angriest.',
    story: 'The kogarashi is the first wind of winter, the one that takes the last leaves. A turbo comes too late, a compressor gives up too soon, so somebody on the night shift bolted on both and went home. The driver\'s card from the first run has one line on it, and the handwriting is not steady. It says: lighter is not necessary.', tips: ['Oroshi Kogarashi: it pulls from idle. There is no need for the lowest gear, and no forgiveness in it.', 'The whine is the compressor. When it goes quiet, the turbo has taken over, so hold on.'] },
  { id: 'car38', number: 38, model: 'Copperhead', group: 'Z', year: 1996, drive: RWD, engine: '3.8 V6', place: 'Front', gauge: { top: 8000, red: 6100, shift: 5750, boost: 0 },
    about: 'Six cylinders that pull from idle and a tail that follows the throttle. Heavy, friendly, never quite straight.',
    story: 'The sensible Harlan, for people who had written to say that eight cylinders were two too many. The factory answered every letter by hand, and the answers were short. It has the smallest engine they ever made and they still apologise for it. A copperhead is the snake that does not rattle. You notice it when it has already happened.', tips: ['Harlan Copperhead: use the torque. A gear higher than you think keeps the tail in line.', 'The Copperhead is heavy. Brake early, turn once, then let the throttle do the steering.'] },
  { id: 'car57', number: 57, model: 'Sidewinder', group: 'X', year: 1999, drive: RWD, engine: '5.7 V8', place: 'Front', gauge: { top: 8000, red: 6300, shift: 5950, boost: 0 },
    about: 'Eight cylinders, a crank from a tugboat and 600 Nm for two tyres. It turns in when it is ready and leaves sideways.',
    story: 'A sidewinder crosses hot sand by going across the direction it wants to travel in. The test driver named it after the first afternoon. The bonnet is so long that there are two holes in it, one for each side of the engine, and the windscreen lies so flat that the wipers were bought from a railway. At idle the whole car leans a little to the left with every beat. Leave it there for a minute and it will have moved.', tips: ['Harlan Sidewinder: half the pedal is most of the engine. Feed it in.', 'The Sidewinder likes third gear. It likes it in places where others use first.', 'Harlan Sidewinder: the slide is not a mistake. Steer into it, keep the foot steady and count to three.'] },
  { id: 'car52', number: 52, model: 'Diamondback', group: 'S', year: 2008, drive: RWD, engine: '5.2 V8, flat crank', place: 'Front', gauge: { top: 9000, red: 8000, shift: 7750, boost: 0 },
    about: 'A flat crank, 8200 rpm and nearly 600 hp for the rear wheels alone. Every other car in its group has twice the driven wheels.',
    story: 'One winter somebody in the forge laid a crankshaft down flat, all the throws in one plane, as they do it in Italy, to show the apprentices why nobody does. It ran. It ran to eight thousand two hundred, and the windows in the pattern shop fell out. The old men went outside, stood in the snow and listened, and one of them is supposed to have said that it did not sound like Ohio. Then he asked how soon.', tips: ['Harlan Diamondback: it lives above 5000 rpm. Below that it is only a very strong car.', 'The Diamondback has two driven wheels against four. Win on the brakes and on the straight, not at the exit.', 'Harlan Diamondback: straighten the wheel before you open the throttle. All of it takes longer than you think.'] },
];
/** The circuit paddock. Track groups stay compatible with the workshop and dash. */
const STREET: Entry[] = [];
function build(number: number, model: string, group: Group['id'], year: number, engine: string, place: CarInfo['place'], about: string, story: string, tip: string) {
  const id = 'car' + number, { engine: e, drive: d } = CAR_PHYSICS[id];
  const drive = d.frontShare === 1 ? FWD : d.frontShare === 0 ? RWD : AWD;
  const gauge = { top: Math.ceil((e.limiter + 300) / 1000) * 1000, red: e.limiter - 300, shift: e.shift.up[0] + e.shift.up[1], boost: e.press ? Math.ceil((Math.max(...e.press) - 1) * 2) / 2 : 0 };
  STREET.push({ id, number, model, group, year, engine, place, drive, gauge, about, story, tips: [model + ' · ' + tip], street: number < 75 || number >= 86 ? 'JDM' : number < 80 ? 'Muscle' : 'German' });
}
build(70, 'Hibiki', 'Z', 1997, '2.0 straight four, four throttles', 'Front',
  'Close ratios, wide front track and a second wind at seven thousand.',
  'A brass band practised above the shop. The first time they heard the new intake they came downstairs to find the other trumpet. Hibiki means resonance.',
  'Keep it above 6500 and let the front tyres finish turning before you use all four throttles.');
build(71, 'Taifu', 'X', 1996, '2.0 straight four, turbo', 'Front',
  'Bigger intercooler, shorter pipes. It hooks up as soon as the wheel is straight.',
  'Four doors were essential. At the end of the month the whole pit crew drove home in the car, with the old turbo still hot in a biscuit tin.',
  'Brake early, clip the first kerb and let the centre differential bring the nose round.');
build(72, 'Kiba', 'S', 1999, '2.6 straight six, twin turbo', 'Front',
  'Two turbines, a deep front tray and enough sixth gear to chase the horizon.',
  'At full boost the first bonnet lifted by the width of a finger. They fitted a pair of steel pins and kept the gap to draw hot air out. Kiba is a fang.',
  'Choose your exit gear before the apex. The long ratios punish a late change.');
build(73, 'Tobiuo', 'Z', 1992, '2.2 straight four, high cams', 'Mid',
  'A short wheelbase and a light flywheel. Turns on a breath of throttle.',
  'The ferry shed built this one around two seats salvaged from a speedboat. Tobiuo is a flying fish. The rear wing went through three revisions before it stopped living up to its name.',
  'Brake straight and hold a little throttle all the way through the bend.');
build(74, 'Hachi', 'X', 1995, '1.6 straight four, turbo', 'Mid',
  'The light shell changes direction twice while the big turbo catches up.',
  'There were seven test shells. The eighth was the first to clear the tram tracks without leaving its splitter behind. Hachi means eight.',
  'Wind on the boost in third. Second needs a very straight road.');
build(75, 'Cottonmouth', 'Z', 1994, '3.8 V6, ported heads', 'Front',
  'A broad spread of torque under a long, low bonnet. Easy to place on the brakes.',
  'The apprentice got the six nobody wanted. He spent the winter with a die grinder and a flow bench. In spring there was a queue at his door, all carrying cylinder heads.',
  'Change up at 5700. It has already done the hard work by then.');
build(76, 'Boa', 'X', 1998, '5.7 V8, long headers', 'Front',
  'Half a pedal will turn the rear wheels loose. The tall gears are your friends.',
  'Every pipe had to be the same length. The one behind the steering box took a very long way round and gave the car its name.',
  'Let third do the work out of slow corners. Straighten the wheel as the revs climb.');
build(77, 'Big Bend', 'S', 1999, '5.4 V8, flat crank', 'Front',
  'Six hundred horses, a deep splitter and a high wing built for the fastest sweepers.',
  'The two paint stripes were meant to be the width of the county line. The foreman measured the line where the painter had stopped for lunch.',
  'Get the braking done early. Keep fourth through the long turns and lean on the wing.');
build(78, 'Six Gun', 'X', 1990, '3.8 V6, turbo', 'Front',
  'A single big turbo on a square saloon. Docile until the needle swings past three.',
  'The boost gauge sits where the clock used to be. The owner says he can still tell when it is a quarter past twelve. It is the moment the rear wheels catch up.',
  'Squeeze the pedal before you want the torque and be ready to unwind the steering.');
build(79, 'Pike', 'Z', 1991, '5.0 V8, street cam', 'Front',
  'The short gears and the big engine make it quick from a slow corner.',
  'The nose came from a parts car. The boot came from another. The number stamped into the block belongs to a pick-up that is still in regular use.',
  'Short-shift on corner exits. Even at 3000 the rear tyres have their hands full.');
build(80, 'Spuk', 'S', 1997, '3.8 flat six, individual throttles', 'Rear',
  'A narrow waist, huge rear tyres and a pendulum beyond the back axle.',
  'Spuk is a haunting. The first owner paid for a spare set of keys so the mechanic could run the engine in overnight. Nobody has ever seen the second set.',
  'Trail the brake to settle the nose, then drive it out. A sudden lift swaps ends.');
build(81, 'Sula', 'S', 1994, '2.2 straight five, turbo', 'Front',
  'A German hillclimb shop put a five into a Skarv shell. The boost lasts halfway down the next straight.',
  'They built the intercooler first and took a saw to the front of the car until it fitted. The offcuts hang on the workshop wall in Wolfsgrund.',
  'Turn in off the gas. Get the nose in place before all four tyres start pulling.');
build(82, 'Pique', 'Z', 1993, '1.8 straight four, race cams', 'Front',
  'A French hatch on German coilovers. It nips through gaps the big cars have to go round.',
  'A Nürburg suspension fitter kept a Pique to collect customers from the station. The detour back to the workshop became so popular that people began taking the train.',
  'Ask for the next gear at nine thousand. Lifting a fraction tucks the nose in.');
build(83, 'Krahe', 'X', 1995, '1.8 straight four, turbo', 'Mid',
  'An engine where the rear seats used to be. An eager tail and a fierce rush on boost.',
  'The original drawing shows a shopping basket above the gearbox. It survived until the first test, when the milk boiled on the way home.',
  'Keep your steering quiet over a crest. The short wheelbase magnifies every move.');
build(84, 'Riss', 'S', 1998, '2.0 straight four, turbo', 'Mid',
  'Wide tracks, a close six-speed and four driven wheels. The fastest way through a tight chicane.',
  'Riss means a crack. The first one appeared in the old roller shutter when the car returned with its new arches. The door is wider now.',
  'Take the first apex gently so you can use full throttle before the second.');

build(86, 'Tsuru', 'Z', 1994, '1.6 twin cam, 16 valves', 'Front',
  'A featherweight liftback with pop-up lights. Five close ratios and a limited-slip diff.',
  'The first thing the painter taught the apprentice was how to fold a paper crane. Ten winters later he still folds one before he mixes the white for a Tsuru. The first pair went home inside the headlamp covers.',
  'Keep it above 4500. Lift briefly to tuck the nose in, then feed the power back in as the tail comes round.');

build(87, 'Arashi', 'S', 1999, '2.6 straight six, parallel twins', 'Front',
  'Six throttles and two turbos. Nearly two thirds of the torque goes to the rear tyres.',
  'On the first night the new boost gauge misted up. The mechanic rode along with his ear against the bulkhead, listening for the two turbines to rise together. Arashi means storm.',
  'Keep it over 4000 and unwind the steering as the second half of the rev counter lights up.');
build(88, 'Hayate', 'S', 1998, '3.0 straight six, sequential twins', 'Front',
  'Plenty of torque down low, then a second push at four thousand. All of it goes to the rear wheels.',
  'The first turbo gets the car out of town. The second cuts in just beyond the last streetlight. Nobody in Kazemori has ever needed a map to find that stretch of road.',
  'Short-shift on tight exits. Let the second turbo take over once the rear tyres have settled.');

/** Cars whose 3D model is there. */
const BUILT = ['car17', 'car30', 'car6', 'car12', 'car41', 'car3', 'car2', 'car33', 'car10', 'car63', 'car8', 'car21', 'car38', 'car57', 'car52'];
export const ALL_CARS: CarInfo[] = [...LIST, ...STREET].map(e => { const brand = brandOf(e.id); return { ...e, name: `${brand.name} ${e.model}`, brand, neon: brand.neon, facts: (FACTS as Record<string, CarFacts>)[e.id], physics: CAR_PHYSICS[e.id] }; });
/** In the order of the menu: maker by maker, from Group Z to S. */
export const CARS = ALL_CARS.filter(c => BUILT.includes(c.id));
export const STREET_CARS = ALL_CARS.filter(c => c.street);
export const carOf = (id: string | null | undefined): CarInfo => ALL_CARS.find(c => c.id === id) ?? CARS.find(c => c.id === 'car17')!;
