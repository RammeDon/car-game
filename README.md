# car-game

A photorealistic gravel rally stage in the browser: one car inspired by the 2004 Impreza rally cars, one 5 km forest stage.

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
| Left Shift or E | B / Circle, or RB / R1 | Gear up |
| Left Ctrl or Q | X / Square, or LB / L1 | Gear down |
| Mouse | Right stick | Look around |
| C | Y / Triangle | Camera |
| L | D-pad up | Lamps |
| R | View / Create | Back to the road, 10 s penalty |
| P or Esc | Menu / Options | Pause |
| H, M, F | | Driving help, gearbox, frame rate |

Other controllers use the same places. The start and pause screens show a drawing for each make. The menu also works with a controller.

Leaving the road by more than 15 m, taking a shortcut or lying on the roof for three seconds brings the car back as well, also for 10 s each.
Driving help: "Full" keeps the car tidy, "Slides" lets it hang out and holds it there, "Off" leaves everything to you. Every part can be set on its own.
There are two stages, chosen on the start screen: Skogslandet (5.1 km, twisty) and Långåsen (5.6 km, long straights, six jumps). Each has four sectors. The best run is kept in the browser, and every sector shows gain or loss against it.
The menu has a setting for the speed effects (strong, normal, off). Their strengths are in `src/game/speedfeel.ts`.

## Checks

    npm test                                                            physics, stage drives, sound, dynamic resolution
    npm run build && npx vite preview --port 4173                       needed for the checks below
    npx tsx tests/visual/play.ts                                        plays the game with real key presses (add `url menu.png` and `drive`, `pad`, `limits` or `fast` for one part)
    npx tsx tests/visual/smoothing.ts                                   is the moving car as smooth as the parked one
    npx tsx tests/visual/shots.ts --taa sweeper                         a picture from a fixed place
    npx tsx tests/visual/mix.ts out                                     the game's sound in ten scenes as WAV files
    npx tsx tools/stage/fast.ts                                         builds the fast stage again (the result is in public/assets/stage)
    npx tsx tests/visual/tour.ts                                        twelve pictures along the stage

[PLAN.md](PLAN.md) has the goals, [PROGRESS.md](PROGRESS.md) the log, [CREDITS.md](CREDITS.md) the sources and licences.
