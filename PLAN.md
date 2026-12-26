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
| H2 | 100-0 km/h, gravel, full brake | 34-39 m (50-65 m at first, 43-52 m after the first test drive) |
| H2b | Braking at full steering, through the player's controls | at least 60 % of the force, path turns at least 12 degrees in 1 s, no spin |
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
| S6 | Lift-off at high revs | burst of 2-8 shots, hardest first, irregular spacing, then dying away |
| S7 | Gear changes at full throttle | most of them bang, steady driving does not |
| S8 | Collision | one sound per crash, louder with speed, from the side that was hit, tree, rock and landing differ |
| S9 | Clips | never the same one twice in a row; no single tone above 20 % of the energy (`tools/assets/sounds.py check`) |

## Added after the second feedback round

| | Ground (`tests/physics/terrain.test.ts`), stage limit (`tests/physics/limits.test.ts`), speed (`tests/visual/speed.test.ts`) | Goal |
|---|---|---|
| T1 | Seams where two parts of the stage meet or the corridor ends | below 5 cm, everywhere |
| T2 | Slopes beside the road | below 40 degrees, 99 % below 32 |
| T3 | Ground you see against ground the tyres feel | within 12 cm |
| T4 | Trees and plants | none buried or floating, no gap without a tree above 30 m |
| L1-L3 | Leaving the road | warning at 11 m, back at 15 m, running wide is free, crossing a hairpin is not |
| L4-L5 | Roof, return | after 3 s; the car moves once, while the picture is black |
| V1-V2 | Speed effects up to 50 km/h | exactly none, in every camera |
| V6 | Extra wind and passing trees | none up to 50 km/h or when switched off |

## Added after the third feedback round

| | `tests/physics/aids.test.ts`, `tests/visual/controls.test.ts`, `tests/visual/speed.test.ts`, `tests/audio/balance.test.ts` | Goal |
|---|---|---|
| A1 | "Slides", full stick and throttle for 5 s | slide of 30-45 degrees held while the car speeds up, straight 1.4 s after letting go |
| A2-A4 | Flick, half stick, handbrake in "Slides" | above 33 degrees; clean below 16; above 38 and caught again |
| A5 | "Off" | the wheel follows the hands exactly, whatever the car does |
| A8 | Simulated keyboard player in "Slides" | whole stage without a reset |
| V3 | Picture rushing past at 140 km/h | at least 10 % faster than without effects (was 22 %: the camera now sits higher) |
| V7 | Road hidden by the car's own roof | below 16 m at 140 km/h, on five places uphill and down |
| S10 | Wind, weighted like ears hear | at least 12 LU below the car on the throttle, 6 off it |
| S11 | Turbo from outside | 7-15 LU below everything together |
| C1-C6 | Xbox, PlayStation, Nintendo, unknown controllers | same places do the same things, menus included |
| C8-C9 | Sectors | gain and loss right, best run survives a reload and damaged storage |

## Loop

Score handling, visuals, sound and cost, improve the weakest, run tests, take the fixed shots, critique against real footage,
check the budget, commit, log in PROGRESS.md. Stop after 3 rounds in a row without a clear improvement.
"Clear" means a target metric moves measurably closer, or a fresh reviewer prefers the new unlabelled images.

## What cannot be measured in the build environment

There is no graphics card in the build machine. Real frame rate must be measured on the target PC with `/?bench`.

## Added after the fourth feedback round

Measured the way the player drives: controller, every aid off (`tests/physics/bite.test.ts`), plus `engine`, `trees`, `fast` and `tests/audio/balance.test.ts`.

| | What | Goal |
|---|---|---|
| B1 | Full stick at 80 km/h | 0.6 g within 0.18 s (loose 0.2 s), 0.95-1.12 g in the corner |
| B2, B8 | Stick | the whole travel is of use; half of it gives about half the cornering at any speed |
| B3 | Full brake with half stick from 90 km/h | path turns 8 degrees in 1 s (loose 5), front wheels keep rolling |
| B4, B7 | Calm by itself | no spin at full stick, lifting off or braking; straight again 0.55 s after a jerk at 170 km/h |
| B5 | Still gravel | handbrake and flick bring the tail round |
| B6 | Simulated driver with human reactions, no aids | whole stage without a reset |
| E1-E5 | Engine | 3rd gear pulls at least twice as hard at 4500 as at 2500 rpm; right gear and shift point pay off |
| S13-S14 | Turbo | whistle climbs up to 7000 rpm; blow-off above the coasting car, below full throttle, before the first bang |
| F1-F5 | Small trees | 1.5-4.5 m within 8 m of the road, 2-9 km/h each, all back after starting over |
| J1-J4 | Fast stage | 5-6 km, four straights over 350 m, three jumps of 42 m and more, every landing on the wheels, first stage unchanged |

## Added after the fifth feedback round

| | What | Goal |
|---|---|---|
| P1 | Triggers | what the controller reports, also where the browser says "pressed" from 12 % on |
| P2, P4 | Half a pedal | half the pull at any engine speed, half the braking force, each within 5 points |
| P3, P5 | Part throttle | also counts while the turbo winds up; the automatic gearbox does not hunt |
| S15, S16 | Engine off the throttle | 5 to 9 dB below full throttle at any speed, no hole after lifting off |
| S6 and on | Crashes | twenty of the same kind all differ; wood in trees, stone in rocks, scraping in glances; light, medium and hard are different sounds |
| M | Music | every song credited, with a master checksum for generated music or a dated licence for third-party tracks, all at -14 LUFS, no gap between two |
| U1-U4 | Screens | figures of the car, stage cards, medals and settings are true and tested |
| | Garage | costs less to draw than driving; home, stage, home, other stage without a reload and without growing memory (`play.ts round`) |

## Added after the sixth feedback round

| | What | Goal |
|---|---|---|
| S17, S18 | Sound at top speed | limiter practically idle at any speed, gravel and wind at least 3 dB below the engine, no distortion, music untouched by crashes |
| S19 | Tarmac, ice, snow | each its own sound, none drowns the engine; tyres cry on tarmac, ice is quiet, snow is dull |
| S20, S21 | Three engines | the boxer beats unevenly, the two straight fours fire evenly and are no twins: 30 deep and hoarse to 8300 rpm, 6 pure and piercing to 9600 |
| | Crashes | wall, rail, rock, snow bank and tree each have their own |
| R1-R5 | Vibration | ground, spin, lock, shifts, landings and hits all feel different; hits come from their side |
| K1-K6 | Three cars | 30 throws its tail out on power, 6 pushes wide and turns in on lifting, 17 slides on all four; number 17 drives exactly as before |
| X | Every car, every stage, both ways | round without a return: controller, keyboard, and without any help |
| Y1-Y8 | Mountain stages | uphill all the way, the promised shares of tarmac, ice and snow, no steps in the ground, solid walls, every car starts on the steepest ice, snow banks give the car back to the road |
| W1-W3 | Backwards | the ground is the same to the millimetre; signs, corner notes, start and finish are turned round |
| G1-G7 | Recording and ghost | replay within 10 cm of the run, survives a reload, storage full or blocked does no harm |
| Z1-Z4 | Finish | eleven camera shots, never the same twice in a row, none with something in the way, the car never reaches the end of the road |
| | Night | black but for stars, own lamps and lamps by the road; brakes and exhaust glow with heat |
| | Downloads | first visit stays near 100 MB; stages, cars and songs load when they are needed; no file above 25 MB |

## Added with the championship

| | What | Goal |
|---|---|---|
| R1, R2 | Roads | 28, four to a weekend, no two alike, each keeps what its line on the screen says |
| R3, R4 | Ground of the new roads | no steps, no seam above 5 cm, nothing on the road, no more trees and plants than on the roads of old |
| R5 | Every new road, both ways | home without being sent back, with number 17 and with number 52 |
| K1-K5 | Field | nineteen others in cars of one group, easy, medium and hard as they say, on every road and in every group; several champions over the years |
| K6-K11 | Season | everything adds up, the others never react to the player, fresh starts counted right |
| K12-K15 | Keeping it | goes on exactly where it was; damage costs what is damaged and nothing else |
| | Cost | nothing per picture for the rivals; a new road asks the graphics card for no more than the old ones of its landscape |
