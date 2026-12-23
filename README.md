# GRUS

A gravel rally in the browser: one turbocharged four-wheel-drive car, a garage to show it in, two forest stages and one clock. "Grus" is Swedish for gravel.

    npm install
    npm run dev

Open http://localhost:5173. Needs a recent Chrome or Edge. It uses WebGPU and falls back to WebGL2.

## Benchmark

Open http://localhost:5173/?bench in a full-screen 1920x1080 window and leave it alone for 100 seconds. The car drives itself and the
browser saves `benchmark.json`. Add `&fixed` to switch off dynamic resolution, `&webgl` to test the fallback.

## Controls

| Keyboard and mouse | Controller (Xbox / PlayStation) | |
|---|---|---|
| Arrows or WASD | Left stick, RT / R2, LT / L2 | Steer, throttle, brake |
| Space | A / Cross | Handbrake |
| N, B, M | D-pad right, left, down | Next song, song before, music on or off |
| Left Shift or E | B / Circle, or RB / R1 | Gear up |
| Left Ctrl or Q | X / Square, or LB / L1 | Gear down |
| Mouse | Right stick | Look around |
| C | Y / Triangle | Camera |
| L | D-pad up | Lamps |
| R | View / Create | Back to the road, 10 s penalty |
| P or Esc | Menu / Options | Pause |
| H, G, F | | Driving help, gearbox, frame rate |

Triggers work like pedals: half the way is half the pull or half the braking. Two arcs at the rev counter show both.
Other controllers use the same places. The controls screen has a drawing for each make. Every menu works with controller, keyboard and mouse.

Leaving the road by more than 15 m, taking a shortcut or lying on the roof for three seconds brings the car back as well, also for 10 s each.
Driving help: "Full" keeps the car tidy, "Slides" lets it hang out and holds it there, "Off" leaves everything to you. Every part can be set on its own.
There are two stages: Skogslandet (5 km, twisty) and Långåsen (5.5 km, long straights, six jumps). Each has four sectors and target times for bronze, silver and gold. The best run is kept in the browser, and every sector shows gain or loss against it.
The options have a setting for the speed effects (strong, normal, off). Their strengths are in `src/game/speedfeel.ts`.

## Checks

    npm test                                                            physics, stage drives, sound, dynamic resolution
    npm run build && npx vite preview --port 4173                       needed for the checks below
    npx tsx tests/visual/play.ts                                        plays the game with real key presses (add the address and `menu`, `drive`, `pad`, `limits`, `fast` or `round` for one part)
    npx tsx tests/visual/screens.ts                                     pictures of every screen (add names for single ones)
    npx tsx tests/visual/smoothing.ts                                   is the moving car as smooth as the parked one
    npx tsx tests/visual/shots.ts --taa sweeper                         a picture from a fixed place
    npx tsx tests/visual/mix.ts out                                     the game's sound in many scenes as WAV files
    npx tsx tests/visual/music.ts                                       the soundtrack in a real browser: playing, crossfades, memory (needs no build)
    python tools/assets/music.py check                                  loudness, peaks and tags of the songs
    npx tsx tools/stage/fast.ts                                         builds the fast stage again (the result is in public/assets/stage)
    npx tsx tests/visual/tour.ts                                        twelve pictures along the stage

## Building the parts again

    npx tsx tools/assets/fetch.ts                                       source models and materials (CC0) into .cache
    python tools/blender/garage.py bake model                           the garage, then its light: see the head of that file
    python tools/assets/garage.py                                       puts the light together for the game
    npx tsx tools/stage/cards.ts                                        route, heights and target times for the stage choice
    npx tsx tools/assets/licences.ts                                    licence texts for public/licences.txt

## Putting it online

`npm run build` writes the whole game into `dist`, about 135 MB. A first visit loads about 95 MB (garage first, the rest while the player looks around), then the songs one at a time, about
4 MB each. The browser keeps them for the next visit. It is a static site, any host will do. 100 GB of traffic a month are about 900 first visits.

- **Cloudflare Pages:** `npx wrangler pages deploy dist`. Free plan: no file above 25 MB, which holds here.
- **Vercel:** connect the repository, build command `npm run build`, output `dist`. An upload by command line stops at 100 MB on the free plan, and that plan is
  for non-commercial use only. With advertising, donations or sales you need the paid one.

Keep the credits screen and `licences.txt`: the songs under CC BY 4.0 may be used for free, also commercially, but only with their authors named.

[PLAN.md](PLAN.md) has the goals, [PROGRESS.md](PROGRESS.md) the log, [CREDITS.md](CREDITS.md) the sources and licences.
