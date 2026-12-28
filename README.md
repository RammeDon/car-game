# GRUS

Browser racing with 33 cars by nine makers. Drive 28 rally stages or take 18 customizable street cars to ten closed circuits. Both disciplines offer day and night driving in either direction and a ghost of your best run. "Grus" is Swedish for gravel.

[Host the game on Vercel with Render and Neon](docs/hosting.md). Friends can compare times on shared leaderboards. For a local game, use Node 24 and run

    npm ci
    cp .env.example .env      # Set DATABASE_URL in .env before continuing
    npm run db:setup
    npm run dev

Open http://localhost:5173. Needs a recent Chrome or Edge. It uses WebGPU and falls back to WebGL2. Without a database everything works but accounts and leaderboards.

See the [sound inventory](docs/audio.md) for the engine, road, menu and spectator effects and their playback checks. The [street engine guide](docs/street-audio.md) explains the 18 builds and how to compare their sounds.

## Open world

The game begins in the garage. **Open world** comes first there: pick **Drive out** to cruise through a night city after Tokyo, or choose one of its events from the list and start it at once. Out in the streets every event has its sign and its place on the map (**Tab**); drive there and press **Enter**. Ten events hang on the map at a time: checkpoint runs, time attacks, races against three cars of your class, and drift events, in the streets, on the circuits and on rally stages. Win all ten and ten new ones are drawn. Ten speed cameras give up to three stars each; with three a camera is gone, and when all are gone ten new ones appear. Six garages in the city change cars. How it is made and what the numbers mean: [docs/open-world.md](docs/open-world.md).

## Circuit time attack

Open **Circuits** and pick one of the ten [tracks](docs/circuits.md). Each run is one standing lap. The chequered line marks both the start and the finish. The map follows your progress, and the 100 and 50 boards mark metres to the next braking corner. Stay on the asphalt through the finish. Going more than three metres beyond a track edge costs a reset and ten seconds.

Choose **Street garage** to inspect the [18 cars](docs/streetcars.md). Select **Customize** to open the [street workshop](docs/street-workshop.md) for bodywork, paint, vinyls, underglow, upgrades and dyno tuning. Hold **Z** or press the right stick to use fitted nitrous. The collection has eight Japanese imports, five American muscle cars and five German tuners. Press **L** in the Tsuru’s car viewer to raise or lower the lights. Mizuchi, Saika, Benton and Rabe join the five returning makers. The garage remembers your street car separately from your rally car.

Select **Records** or **Leaderboard** and open **Circuits I** or **Circuits II** to compare laps by track, direction, performance group or individual car. Use `npm run test:routes -- --circuits` to simulate both directions and check the recordings against the server rules offline.

## Career and single stages

**Career:** sign for one of five makers, pick a class and a difficulty, and drive seven rallies of four stages against four other teams and your own team-mates, twenty drivers in cars of the same class. The four times of a weekend are added up, the first ten get points, the five
quickest on the last stage a few more. The season is kept in the browser. Rules, and where the rivals' times come from: [docs/career.md](docs/career.md).

**Single stage:** any road, any car, both ways, day or night, alone against medals and your own ghost, or against the same nineteen rivals on Easy, Medium, Hard or Extreme. A gold medal takes a near-perfect run. On Extreme, the leaders can beat gold.

**Accounts and leaderboards:** a username and a password, and the save follows the player into every browser. Every finished run, circuit, single stage or championship, goes on the leaderboard of its road, direction and car, marked with day or night and default or own tune. How it works, and how to run the server: [docs/accounts.md](docs/accounts.md).

## Graphics

On the first visit the game looks at the computer, measures it for a moment behind the title and picks the best picture it can hold; the first drive in each landscape checks that on the road itself. While driving, adaptive
graphics keeps the pace even: a little less resolution, then an even slower beat, then less detail far away, and all of it back as soon as there is room. Options, Graphics has 46 settings on six pages, five qualities, the
benchmark, and what each setting costs. What a player sets by hand nobody else changes. How it works: [docs/graphics.md](docs/graphics.md).

## The long benchmark

Open http://localhost:5173/?bench&stage=fast in a full-screen window and leave it in front for about three minutes. The car drives itself for 100
seconds, then stands at a few places while one part of the picture after the other is left out. The browser saves `benchmark.json`: time of the
graphics card for whole pictures and single passes, time of the processor, draw calls, triangles, memory. Add `&fixed` to switch off dynamic
resolution, `&webgl` to test the fallback, `&short` to leave out the second part.

What the game costs, what was done about it, and what the picture gained for it: [docs/performance.md](docs/performance.md).

The [launch readiness audit](docs/readiness-performance.md) compares rendering work, stage loading, physics, replay and audio costs. It includes a paired benchmark for checking High graphics on the same GPU across builds.

## Controls

| Keyboard and mouse | Controller (Xbox / PlayStation) | |
|---|---|---|
| Arrows or WASD | Left stick, RT / R2, LT / L2 | Steer, throttle, brake |
| Space | A / Cross | Handbrake |
| N, B, M | D-pad right, left, down | Next song, song before, music on or off |
| E or left Shift | B / Circle, or RB / R1 | Gear up |
| Q | X / Square | Gear down |
| X | LB / L1 | Clutch, on or off |
| Enter | D-pad up | Open world: start the event, enter the garage |
| Tab or V | Left stick, pressed | Open world: the map |
| Mouse | Right stick | Look around |
| C | Y / Triangle | Camera |
| L | D-pad up | Lamps |
| R | View / Create | Back to the road, 10 s penalty |
| P or Esc | Menu / Options | Pause |
| T | | Ghost: off, this car, any car |
| H, G | | Driving help, gearbox |
| F, I | | Full screen, performance (off, frame rate, everything) |

On the start line the throttle sets the revs, a green arc at the rev counter shows the best ones. On the keyboard both pedals together hold them.
Triggers work like pedals: half the way is half the pull or half the braking. Two arcs at the rev counter show both.
Other controllers use the same places. The controls screen has a drawing for each make. Every menu works with controller, keyboard and mouse.

Leaving the road by more than 15 m, taking a shortcut or lying on the roof for three seconds brings the car back as well, also for 10 s each.
Driving help: "Full" keeps the car tidy, "Slides" lets it hang out and holds it there, "Off" leaves everything to you. Every part can be set on its own.
Vibration is made of what happens to the car: ground, spinning and locked wheels, gear changes, landings, and hits from the side they came from. Its slider goes to 150 %.
Xbox triggers vibrate too where the browser allows it. Firefox has no controller vibration.

## Rally cars

Fifteen cars by five invented makers, in three groups. Within a group all are within 1 % of each other over all stages, and each group is about 3 % faster than the one below.
Makers, emblems, stories and cars are in `src/game/brands.ts` and `src/game/cars.ts`, how the cars drive in `src/physics/fleet.ts`.

| Group | Car | Number | Drive | Engine sits | Engine | |
|---|---|---|---|---|---|---|
| Z | Skarv Fyr | 41 | rear | front | 2.3 straight four, turbo | 285 hp, 1290 kg |
| Z | Isegrim Rudel | 30 | rear | front | 2.3 straight four | 303 hp, 1200 kg |
| Z | Causse Marcassin | 6 | front | front | 1.6 straight four | 219 hp, 1160 kg |
| Z | Oroshi Nagi | 33 | front | front | 2.0 straight four | 267 hp, 1130 kg |
| Z | Harlan Copperhead Z | 38 | rear | front | 3.8 V6 | 301 hp, 1430 kg |
| X | Skarv Kuling | 17 | four wheels | front | 2.0 flat four, turbo | 352 hp, 1390 kg |
| X | Isegrim Fang | 63 | rear | rear | 3.6 flat six | 388 hp, 1230 kg |
| X | Causse Ragot | 8 | rear | mid | 1.4 straight four, turbo | 355 hp, 1010 kg |
| X | Oroshi Nowaki | 12 | four wheels | front | 2.0 straight four, turbo | 363 hp, 1370 kg |
| X | Harlan Sidewinder X | 57 | rear | front | 5.7 V8, cross-plane crank | 421 hp, 1560 kg |
| S | Skarv Rev | 2 | four wheels | mid | 2.1 straight four, turbo | 453 hp, 1180 kg |
| S | Isegrim Heuler | 10 | four wheels | front | 2.1 straight five, turbo | 479 hp, 1230 kg |
| S | Causse Solitaire | 21 | four wheels | mid | 1.8 straight four, turbo | 445 hp, 1070 kg |
| S | Oroshi Kogarashi | 3 | four wheels | mid | 1.8 straight four, compressor and turbo | 490 hp, 1060 kg |
| S | Harlan Diamondback S | 52 | rear | front | 5.2 V8, flat-plane crank | 572 hp, 1480 kg |

The three Harlans are American: wide, heavy, all their pull at the rear wheels, and only as fast as their driver is patient with the throttle. The one with the flat crank fires left and right in turns and
sings, the other V8 fires two on the same side in a row and rumbles.

## Workshop

Every car can be set up, about as deep as in the street racing games of the 2000s: tyre pressure, all gears, boost, engine, springs, dampers, anti-roll bars,
wheel tilt, ride height, differentials, brakes and steering. Every change has a price. A test track in the background drives the car with the real physics after
every change and shows what it gained and lost against the factory. Five setups are ready, twenty per car can be saved under own names. They live in the browser, each
complete with an id of its own (`src/game/setups.ts`), and with an account on the server as well. Times driven with an own setup carry a small wrench.

**Tyres.** Every car has rally tyres and street tyres. Street tyres hold a quarter more on tarmac and answer at once, and are lost on gravel, snow and ice. On circuits, street cars start on ordinary road tyres with factory suspension and gear ratios. On the tarmac rally stages, Col du Givre and Kazemori Pass, every rally car
stands on them by itself, with the ready setup for tarmac: low, stiff, short gears. Everywhere else it comes as it was built. Tyres and setup can be changed on the way to the start line (Race, stage) or in the workshop,
and what a player chooses is kept for tarmac and for loose roads separately. Which road counts as which stands in `src/game/stages.ts`, what the tyres do in `src/physics/tyre.ts` and in the column `street` of `surface.ts`.

## Stages

Seven rallies, each through a landscape of its own, four roads each. Names, order and texts are in `src/game/stages.ts`.

| Rally | Roads (km) | |
|---|---|---|
| Skogslandet, Sweden | Kvarnbäcken 4.1, Älgpasset 5.9, Svartmossen 5.2, Skogslandet 5.0 | Narrow gravel in the forest: hairpins, crests, mud |
| Xerolithia, Greece | Lithari 5.1, Kakovouni 4.3, Meltemi 6.3, Xerolithia 5.3 | Deep loose stone that holds the wheels, rocks, small jumps |
| Långåsen, Sweden | Flygrakan 5.7, Storsvängen 5.1, Sju Backar 5.6, Långåsen 5.5 | Fast gravel, long straights, jumps up to 60 m |
| Kazemori, Japan | Yonaki 4.5, Takigawa 5.8, Tengu Line 5.5, Kazemori Pass 5.2 | Dry tarmac on a mountain pass, rails, concrete gutters, rows of hairpins |
| Givre, France | Les Lacets 4.1, Gorges Bleues 5.9, Descente de la Combe 5.6, Col du Givre 5.1 | Winter tarmac with small patches of ice on the straights |
| Neiges, France | Sous le Glacier 4.9, Col Blanc 4.7, Le Refuge 4.4, Route des Neiges 4.8 | Tarmac below, deep snow above |
| Midvinter, Sweden | Isälven 4.6, Vargspåret 5.3, Norrskenet 6.0, Midvinter 5.2 | Snow between high banks, under five metres wide |

Ice lies only where the road is straight, never in a corner or close before one, and always leaves dry road beside it. The crew announces it (`tools/stage/ice.ts`).

Every stage runs forward and backward, by day or by night. Four sectors, and target times for bronze, silver and gold for each car and direction. Times are kept in the
browser, separately for each stage, direction and car. A moon marks runs at night. Every finished run is recorded; the best of each list and the last twenty are kept,
and the best one drives along as a ghost.
The options have a setting for the speed effects (strong, normal, off). Their strengths are in `src/game/speedfeel.ts`.

## Checks

See the [stability audit](docs/stability-audit.md) for the scope of the checks and the remaining hardware tests.
The browser scripts need Playwright and its Chromium build. Sound tests also use FFmpeg.
On machines with software rendering, `GRUS_LOGIC_ONLY=1` skips the final 3D draw in `play.ts` except during the round trip, which measures GPU allocations.

    npm test                                                            physics, stage drives, sound, frame pacing, server
    npm run test:server                                                 accounts, saves and leaderboards against a real Postgres
    npm run build && npx vite preview --port 4173                       needed for the checks below
    npx tsx tests/visual/play.ts                                        plays the game with real key presses (add the address and `menu`, `city`, `career`, `team`, `drive`, `pad`, `limits`, `fast`, `round`, `setup`, `tyres`, `shop` or `reach` for one part)
    npx tsx tests/visual/accounts.ts                                    registers, drives a stage onto the leaderboard and goes on in a second browser
    npx tsx tests/visual/boot.ts                                        the first screen on a phone, on a bad line, without graphics, after an update and after an error
    npx tsx tests/visual/resilience.ts                                  stage startup with restricted browser access, cached tyres and a manual gearbox during benchmarking
    npx tsx tests/visual/recovery.ts                                    retry a failed stage, check countdown and benchmark state, then lose the graphics context
    npx tsx tests/visual/screens.ts                                     pictures of every screen (add names for single ones)
    npx tsx tests/visual/smoothing.ts                                   is the moving car as smooth as the parked one
    npx tsx tests/visual/handoff.ts                                     check tree fades, angle changes and texture scales (add `--gpu` or `--compare original-url --rounds 0` for a sequential comparison)
    npx tsx tests/visual/flicker.ts                                     do trees keep their brightness and colour while one drives past them. After every change to trees or shadows (add an address, `--gpu`, `--night` and stages for a part)
    npx tsx tests/visual/shots.ts --taa sweeper                         a picture from a fixed place
    npx tsx tests/visual/mix.ts out                                     the game's sound in many scenes as WAV files
    npx tsx tests/visual/music.ts                                       the soundtrack in a real browser: playing, crossfades, memory (needs no build)
    python tools/assets/music.py check                                  loudness, peaks and tags of the songs
    npx tsx tests/visual/carchange.ts                                   how long a car change takes and how long the picture stands still
    npx tsx tests/visual/finale.ts                                      pictures of the slow motion after the finish
    npx tsx tests/visual/tour.ts                                        twelve pictures along the stage
    npx tsx tests/visual/load.ts                                        draw commands and triangles at twelve places on every road. After every new road (add stages for a part)
    npx tsx tests/visual/weight.ts "stage=givre&car=car41"               how much is downloaded and how much memory a stage takes
    npx tsx tests/visual/tour-lands.ts                                  through all landscapes in one session and back: errors, and memory that stays behind
    npx tsx tests/visual/hitches.ts "stage=forest&car=car12"             script time of every picture along a stage, and the slowest ones
    npx tsx tests/visual/graphics.ts                                    first visit, graphics pages, adaptive graphics, benchmark and WebGPU resource use (add the address and `first`, `page`, `adapt`, `bench` or `card` for one part)
    npx tsx tests/visual/prices.ts                                      what every graphics setting costs on the software card
    npx tsx tests/visual/varyings.ts                                    does every material fit into what WebGPU promises, in all landscapes by day and night. After every change to a material (add an address and stages for a part)
    npx tsx tests/visual/passes.ts "stage=forest&car=car12" --at 1480    what every pass of a picture costs on the software card, and how many triangles and draw commands it takes
    npx tsx tests/visual/page.ts                                        what clock, dial and bars cost the page around the picture
    npx tsx tests/visual/twins.ts a b                                   how alike two folders of pictures are
    npx tsx tests/audio/cost.ts                                         processor time of the car's sound
    npx tsx tests/visual/parcels.ts                                     is the picture the same when all its passes are sent together. After every update of three.js

## Building the parts again

    npx tsx tools/assets/fetch.ts                                       source models and materials (CC0) into .cache
    python tools/blender/car_export.py                                  number 17; the others: tools/blender/<car>/export.py, their pictures: livery.py beside it
    npx tsx tools/car/pack.ts car12                                     packs a car for the game, then `npx tsx tools/car/bodies.ts` for its shape in the physics
    npx tsx tools/car/lod.ts                                            simpler shapes of a car for a distance (pack.ts calls it)
    npx tsx tools/assets/levels.ts                                      simpler shapes of trees and plants, after every change to their models
    python tools/assets/hulls.py                                        outlines of the pictures of distant trees, after every change to them
    npx tsx tools/car/facts.ts                                          the figures on the car screen, measured in the simulation
    npx tsx tools/stage/balance.ts                                      every car on every stage, both ways, with its usual tyres and setup: how even the groups are
    npx tsx tools/assets/squeeze.ts <file.glb>                          packs trees, props and roadside models for the download, once after building them
    python tools/assets/alps.py                                         mountain textures, then tools/blender/alps.py, then `alps.py pack`
    python tools/assets/peaks.py                                        the mountains on the horizon, or `touge` and `hellas` for those of the other lands
    python tools/blender/carpark.py bake model                          the car park, then its light: see the head of that file
    python tools/assets/garage.py                                       puts the light together for the game
    npx tsx tools/stage/build.ts kvarn                                  a road of Rally Skogslandet (the results are in public/assets/stage; without a name each tool lists what it knows)
    npx tsx tools/stage/fast.ts flygrakan                               a road of Rally Långåsen
    npx tsx tools/stage/alps.ts lacets                                  a road of the two French rallies
    npx tsx tools/stage/roads.ts tengu                                  a road in Japan, Greece or the Swedish winter
    npx tsx tools/stage/qualify.ts --write                              replay the qualifying drives and update their times
    npx tsx tools/stage/cards.ts                                        regenerate routes, heights and medal times from the stage assets and qualifying drives
    npx tsx tools/stage/pars.ts                                         what the rivals' times rest on, after balance.ts
    python tools/assets/alps_ground.py ground                           winter ground; `touge` and `hellas` for the other lands, `sky` and `newsky` for the skies
    python tools/assets/groves.py touge                                 grows the trees of a land: `touge`, `hellas` or `midvinter`. What has to follow stands in the head of that file
    python tools/assets/signs.py                                        road signs, billboards, arches
    npx tsx tools/assets/licences.ts                                    licence texts for public/licences.txt

## Putting it online

`npm run build` writes the whole game into `dist`, about 380 MB. A first visit loads about 80 MB: the car park first, the materials of the forest while the player looks around. The first stage adds about 20 MB. Songs follow
one at a time, about 4 MB each, the other landscapes (the mountains about 60 MB, Japan and Greece about 40 MB each, the Swedish winter about 15 MB, or 45 MB without the mountains before it) and the other cars (2.5 MB each) when they are chosen. The browser keeps them for the next visit.

The [hosting guide](docs/hosting.md) covers Vercel or Cloudflare for game files, Render for the API and Neon for PostgreSQL.
For [self-hosting](docs/accounts.md), `npm start` serves the built game and API on one address.

Keep the credits screen and `licences.txt`: the songs under CC BY may be used for free, also commercially, but only with their authors named.

[PLAN.md](PLAN.md) has the goals, [PROGRESS.md](PROGRESS.md) the log, [CREDITS.md](CREDITS.md) the sources and licences.
