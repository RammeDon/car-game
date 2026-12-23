# Plan and measurable goals

One car (own design inspired by a 2004 Impreza rally car), one gravel forest stage, in the browser.
Target machine: RTX 3060 Ti 8 GB, Ryzen 3600XT, 16 GB RAM, 1080p, 60 fps.
Priorities, in order: handling, visuals, sound.

## 1. Handling (tests in `tests/physics`, real game code run in Node)

Car data: 1230 kg empty, 300 hp, 588 Nm (published WRC2004 figures, juwra.com). About 1390 kg with crew and fuel.
No measured gravel 0-100 or braking figures were found, so these targets come from friction physics:
average gravel friction 0.6-0.8 gives 49-65 m from 100 km/h, and a traction limit near 4 s to 100 km/h.

| ID | Goal | Target |
|---|---|---|
| H1 | 0-100 km/h, gravel, standing start | 4.0-5.5 s |
| H2 | 100-0 km/h, gravel, full brake | 50-65 m |
| H3 | Catch a 30 degree slide at 80 km/h with countersteer | under 2.5 s, no spin |
| H4 | Lateral grip on gravel, steady state | 0.60-0.80 g |
| H5 | Weight transfer against hand calculation | within 5 % |
| H6 | Tyre peak slip angle on gravel | 12-25 degrees, and above 85 % of peak at 40 degrees |
| H7 | Turbo: 2500 rpm, closed to full throttle, time to 90 % boost | 0.5-1.6 s, shorter with anti-lag |
| H8 | Handbrake turn: heading change at 60 km/h | above 90 degrees in 3 s |
| H9 | Lift-off / flick in a fast corner rotates the car | yaw rate rises at least 15 % |
| H10 | Jump at 100 km/h lands without instability | settled within 1.5 s |
| H11 | Scripted driver finishes the whole stage | no NaN, no leaving the road by more than 6 m, repeatable |
| H12 | Physics cost | below 2 ms per 60 Hz frame |

## 2. Visuals (tests in `tests/visual`, fixed camera spots, both backends)

| ID | Goal | Target |
|---|---|---|
| V1 | Fixed shots render on WebGL2 and WebGPU | no console errors, no blank frame |
| V2 | Draw calls / triangles per frame, shadows included | at most 800 / 4 M |
| V3 | Estimated video memory | at most 5 GB |
| V4 | Main-thread time per frame, scene and physics | at most 6 ms |
| V5 | Download size | at most 300 MB |
| V6 | Blind before/after comparison by a fresh reviewer against real footage | new version preferred |

## 3. Sound (tests in `tests/audio`, offline renders)

| ID | Goal | Target |
|---|---|---|
| S1 | Firing frequency follows RPM (2 pulses per turn) | within 1 % |
| S2 | Boxer rumble: half-order energy below the firing order | above -14 dB of the firing order at 2000-4000 rpm |
| S3 | Load changes tone | spectral centroid rises at least 25 % from closed to full throttle |
| S4 | No clipping, no clicks | peak below -0.5 dBFS |
| S5 | Audio thread cost | below 25 % of real time on one core |

## Loop

Score handling, visuals, sound and cost, improve the weakest, run tests, take the fixed shots, critique against real footage,
check the budget, commit, log in PROGRESS.md. Stop after 3 rounds in a row without a clear improvement.
"Clear" means a target metric moves measurably closer, or a fresh reviewer prefers the new unlabelled images.

## What cannot be measured in the build environment

There is no graphics card in the build machine. Real frame rate must be measured on the target PC with `/?bench`.
