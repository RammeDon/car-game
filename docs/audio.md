# GRUS sound inventory

The effects live in [public/assets/sound](../public/assets/sound). The game plays the checked-in FLACs directly. The soundtrack, its controls and its mix settings are unchanged.

## Where the sounds play

| Player action or scene | What plays | Source |
|---|---|---|
| Title, home, stage and car pickers, records, workshop, options, controls, credits, soundtrack controls, pause and results | Focus, tabs, adjusting values and typing use three rotating switch ticks. Accepting a choice uses a double latch. Back uses a slower, lower release. | [UI](../src/game/ui/ui.ts) calls [Sound.click](../src/audio/sound.ts). The five slots in `drive/menu.flac` start every 250 ms. |
| Car viewer in the garage | Idle, throttle blips, limiter, exhaust shots, and boost release on applicable cars. The concrete room adds reflections. | [Game.hallTick](../src/game/main.ts), [Mixer](../src/audio/sound.ts) |
| Stage start, countdown, driving and benchmark | Engine under load and coasting, intake, valves, boost, compressor, straight-cut gears and differential. The countdown itself is visual. | [SoundFeed](../src/audio/feed.ts), [CarSynth](../src/audio/synth.ts) and [DriveSound](../src/audio/drive.ts) |
| Gear changes, rev limiter and lifting off | Lever disengagement and gear engagement separated by the actual shift time. Exhaust crackles, medium pops and full backfires. Turbo release follows pressure. | `lever`, `dog`, `bangS`, `bangM`, `bangL`, `drive/release` |
| Packed dirt, loose gravel, scree, mud, grass and forest floor | Rolling crunch, stones under the floor, tyre scrub, wet spray and brush. Slip moves the scrub toward the sliding wheels. | `drive/gravel`, `slide`, `mud`, `brush` |
| Asphalt, test tarmac, ice, packed and deep snow | Road hum, sliding rubber, stud scratches and snow compression. Each wheel contributes a quarter of its surface. Airborne wheels stop contributing. | `drive/road`, `skid`, `ice`, `snow` |
| Speed and roadside objects | Wind and the left or right rush past trees, signs and posts follow speed and the speed-effects setting. | `drive/air`, [Passing](../src/audio/passing.ts) |
| Jumps, bottoming out, rolling over and hitting the ground | Suspension knocks, chassis weight and a surface-dependent spray or scrape on touchdown. | `land`, `bottom`, `ground` in [Picker.hit](../src/audio/bank.ts) |
| Trees and saplings | Trunk impact, cracking timber, snapping branches, leaves brushing by and fragments falling on the roof. | `wood`, `snap`, `twig`, `brush`, `rain` |
| Rock, masonry, rail and snowbank | A hard stone strike and loose debris, repeating wall joints, ringing metal or muffled powder. A glancing scrape follows the hit side. | `stone`, `trickle`, `gravel`, `scrape`, `warp` plus the body layers |
| Body damage across all collision types | Weight, suspension, panel dents, crushing, buckling, plastic, broken glass and settling parts. Severity and impact angle select the layers. | `thud`, `knock`, `dent`, `crunch`, `crash`, `crumple`, `plastic`, `glass`, `rattle` |
| Roadside spectators | Three looping beds for talk, cheers and clapping. Individual whoops, whistles, cowbells and air horns follow crowd actions, camera direction and distance. | [CrowdSound](../src/audio/crowd.ts), [crowd/list.json](../public/assets/sound/crowd/list.json) |
| Cockpit, exterior, forest, open road, cliffs and finish | Camera filtering, forest reflections and cliff echoes shape the same sounds. Finish slow motion lowers pitch and rolls off treble. Pause, still results and tab hiding quiet the drive. | [Place](../src/audio/place.ts), [Mixer](../src/audio/sound.ts), [Game](../src/game/main.ts) |

## Cars

The [street engine guide](street-audio.md) describes the mechanical references, calibration and listening tests for all 18 builds. Numbers 70–84 use individual [street profiles](../src/audio/street.ts), with crank-synchronized valve layers generated when a car is selected. Numbers 86–88 keep their separate inlet and turbine models in [synth.ts](../src/audio/synth.ts).

On paved roads the game compares wheel speed with road speed at each loaded contact patch. Power slip, sideways scrub and a locked wheel excite different blends of two rubber resonances and noise. The left and right sides respond independently. The same effect applies to a paved rally stage.

Each car has a loop at `drive/car<number>.flac` aligned to a common 4,800 rpm reference. For builds 70–84 the mixer downloads and plays that loop only as a fallback if the engine worklet is unavailable. The 15 rally cars and builds 86–88 retain their recorded and synthesized layers together. Shared layers add valve chatter, shaft whine and turbo spool according to the simulated drivetrain.

| Number | Car | Engine character |
|---|---|---|
| 41 | Fyr | Low, rounded turbo four |
| 17 | Kuling | Uneven boxer burble |
| 2 | Rev | Ragged mid-engine turbo four |
| 30 | Rudel | Brassy open throttles |
| 63 | Fang | Flat-six howl |
| 10 | Heuler | Five-cylinder warble |
| 6 | Marcassin | Bright, high-revving four |
| 8 | Ragot | Small, nasal boosted four |
| 21 | Solitaire | Short, sharp exhaust |
| 33 | Nagi | Resonant intake trumpets |
| 12 | Nowaki | Smooth turbo growl |
| 3 | Kogarashi | Compressor whine and turbo |
| 38 | Copperhead | Coarse V6 |
| 57 | Sidewinder | Rolling cross-plane V8 |
| 52 | Diamondback | Flat-plane V8 howl |

## Editing and verification

The 152 entries in [bank.json](../public/assets/sound/bank.json) blend generated transients and textures with the original stereo recordings. The 22 spectator files combine newly cut calls with remixed crowd beds. The 47 files under `drive/` include the engine loops, valve release and menu cues. Spectator files load on demand.

The older `tools/assets/sounds.py`, `crashes.py` and `crowdsounds.py` build the source layers. Running them in place will overwrite mastered files. Keep the final FLACs under version control. The [credits](../CREDITS.md#sounds) identify the original material.

Run `npm run build` and the non-music tests below. FFmpeg enables waveform checks. With a preview on port 4173 and Playwright installed, the second command renders 26 scenes through the browser mixer. Append `street` to render 30 additional pulls for builds 70–84, or `tsuru arashi hayate tyres` for the three later builds and a wheelspin and lock-up test. Each engine scene also has a `_cockpit` version.

```sh
npx vitest run tests/audio --exclude tests/audio/music.test.ts --exclude tests/audio/loud.test.ts
npx tsx tests/visual/mix.ts .shots/sound
```

For listening checks, move between menu rows quickly, accept and back out, then rev in the car viewer. Drive with the effects volume at its default and compare cockpit and chase views. Listen for changes at wheel slip, lift-off, landing, snow and tarmac transitions. Pause under boost, resume, and try the effects slider at zero.
