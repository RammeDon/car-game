# Game stability audit

The audit started from `develop` at `0de9130`. It covers a local production build in Chromium, simulated driving, saved progress, and failure cases that can interrupt play. The controls tests use real keyboard events and a simulated gamepad.

## What changed

| Area | Fix and regression coverage |
|---|---|
| Startup | Blocked browser storage, controller APIs and audio worklets no longer prevent a stage from starting. Recorded effects and keyboard input remain usable. |
| Driving | Disconnecting a pad releases the pedals and steering. The gearbox shortcut updates the settings. Returning to the road clears the steering and brake history. A hidden tab pauses a live run until the player resumes it. |
| Garage and workshop | Rapid preview changes keep the last selected car. Superseded physics worlds are released. Reusing a stage restores the correct tyres and ride height. A failed workshop test can be retried. |
| Saves and ghosts | Damaged settings and partial records retain valid entries. The game caches parsed times and sees edits from another tab. A late ghost load cannot override a newer choice. |
| Benchmark | The automatic driver can shift even with manual controls selected. A visible frame taking over a second no longer stalls progress. The benchmark excludes interruptions from switching tabs, shows rates below one frame per second as `<1` and identifies software rendering. |
| Rendering | Changing anti-aliasing now reuses the scene output layouts for each renderer. This prevents a fresh set of shader programs and uniform buffers from accumulating every cycle. |

When local storage is denied or full, new changes remain available in the current tab. The home screen warns that unsaved progress will disappear on reload or close. Ghost recordings use IndexedDB separately. When it is unavailable the game can reuse the fastest recordings from the current visit.

## Verification

- All 784 Vitest checks passed across 64 files in two batches (162 in 13 files and 622 in 51). The TypeScript check and production build passed.
- All 232 checks in 12 gameplay scenarios passed. Most ran with the final 3D draw disabled. The drive and garage round trip also passed with WebGL drawing enabled. Switching stages four times kept the texture count at 87, and the final two transitions both ended at 364 geometries.
- Controller navigation reached all 371 available controls at 960×540 and 1100×680, and all 375 at 1920×1080. The game used a simulated controller for the driving and disconnection checks.
- Nine checks exercised the WebGL benchmark from menus through driving, recommendations, returning to a stage, confirmation and cancellation. A separate browser regression covers the result screen at 0.26 frames per second.
- The calendar checks cover 28 stages in both directions, 840 distinct car and route record keys, 5,040 rival fields, and 45 full careers with 1,260 stage saves and reloads. The centreline test samples the route every metre and checks limits and sector crossings.
- An independent simulation checked all 15 cars with five setups and two control configurations. It covered 90,000 physics steps and 15,000 replay samples. The largest measured position error after packing and unpacking was under 2 mm.
- The restricted-browser test starts a WebGL stage with local storage, IndexedDB, gamepad access and audio worklets blocked. In 20 simulated seconds the benchmark travelled 765 m, reached fifth gear and restored manual shifting on restart.
- The WebGPU test draws eight graphics configurations twice. Before the fix, memory went from 953 to 956 MB, above the 2 MB allowance. After the fix, both cycles ended at 213 programs, 369 uniform buffers, 107 textures and 952 MB, with no validation errors. The test now compares program and buffer counts as well as textures and total memory.
- One finish cue took 500 ms during simultaneous stress tests, exceeding the 400 ms limit. Four targeted repeats took 110–138 ms. All six finish cues on the final browser run took 99–112 ms. The outlier did not reproduce. The dropout test uses continuous audio so an intentional rest in a recording does not count as a playback failure.
- Chromium read all 29 music files and played a different song on each of 120 changes. Browser memory started at 471 MB, peaked at 476 MB in the samples, and ended at 472 MB.

## Independent review

The Astra 6.3 reviewer using xhigh reasoning graded the fixes and supporting tests **97/100 overall**, the rounded mean of 14 equally weighted areas. The scores reflect confidence in the evidence available here. They are separate from the automated pass counts.

| Area | Score out of 100 |
|---|---:|
| Startup and restricted browser APIs | 97 |
| Keyboard, gamepad and rumble handling | 96 |
| Menus, HUD and cameras | 97 |
| Vehicle physics | 97 |
| Stages, assets and course limits | 98 |
| Careers and rivals | 98 |
| Garage transitions | 97 |
| Workshop, setups and tyres | 97 |
| Records and storage | 98 |
| Ghosts and replay | 97 |
| Audio and music | 97 |
| Graphics settings and benchmark | 97 |
| WebGL and WebGPU resource stability | 97 |
| Tests, build and documentation | 97 |

## Hardware checks still needed

This machine used SwiftShader for WebGL and WebGPU. The resource counts above come from the renderer. They do not measure physical VRAM or predict frame rates on a gaming PC. For the project's 1440p target, use the built-in benchmark and a full run on a target GPU. Check frame times in a forest and on a snowy stage, in daylight and at night. Repeat car and graphics changes after warming up, then check a physical controller for disconnect, reconnect and rumble. The production build still warns about large chunks, including the main script at about 2.35 MB gzipped. Check a cold start on a representative network.

See [Checks](../README.md#checks) for the commands.
