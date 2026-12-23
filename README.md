# car-game

A photorealistic gravel rally stage in the browser: one car inspired by the 2004 Impreza rally cars, one 5 km forest stage.

    npm install
    npm run dev

Open http://localhost:5173. Needs a recent Chrome or Edge. It uses WebGPU and falls back to WebGL2.

## Benchmark

Open http://localhost:5173/?bench in a full-screen 1920x1080 window and leave it alone for 100 seconds. The car drives itself and the
browser saves `benchmark.json`. Add `&fixed` to switch off dynamic resolution, `&webgl` to test the fallback.

## Controls

| Key | Gamepad | |
|---|---|---|
| Arrows / WASD | Left stick, triggers | Steer, throttle, brake |
| Space | A / B | Handbrake |
| E / Q | RB, X / LB | Gear up / down |
| C | Y | Camera: chase, cockpit, bonnet, trackside |
| R | View | Back to the road, 10 s penalty |
| P / Esc | Menu | Pause |
| M, H, L, F | | Gearbox, steering help, lamps, frame rate |

## Checks

    npm test                                                            physics, stage drives, sound, dynamic resolution
    npm run build && npx vite preview --port 4173                       needed for the checks below
    npx tsx tests/visual/play.ts                                        plays the game with real key presses
    npx tsx tests/visual/smoothing.ts                                   is the moving car as smooth as the parked one
    npx tsx tests/visual/shots.ts --taa sweeper                         a picture from a fixed place
    npx tsx tests/visual/mix.ts out                                     the game's sound in ten scenes as WAV files
    npx tsx tests/visual/tour.ts                                        twelve pictures along the stage

[PLAN.md](PLAN.md) has the goals, [PROGRESS.md](PROGRESS.md) the log, [CREDITS.md](CREDITS.md) the sources and licences.
