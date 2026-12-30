# Game stability audit

## Follow-up on `audit/game-stability` from `5d9e612`

This pass focuses on mid-drive flicker and on places where state can leak between races, saved games, and the benchmark. See the [rendering measurements](performance.md#follow-up-on-tree-transitions) for the comparison with the previous tree shader.

| Area | What changed and how to reproduce the original problem |
|---|---|
| Countdown | Press brake before throttle, or try to shift before Go. An automatic could engage reverse before the start. The countdown now holds first gear and still allows the driver to set launch revs. |
| Chase camera | Reverse past walking pace with a tiny amount of sideways movement. The previous camera could swing in front of the car. It now eases toward the car's heading at low speeds and in reverse. |
| Stage loading | Fail a stage request or serve a successful HTML response in place of stage data. The game cancels the other workers, returns to the garage and offers another attempt in the same tab. |
| Graphics loss | Losing the device stops the frame loop, releases controls, silences game audio and presents a reload button. Reloading abandons the current drive. |
| HUD and menus | Run the benchmark after taking a penalty or finishing a sector. It clears the old time, penalties and split display and shows the automatic driver's pedals. The display also handles full resolution, a space at the driver name limit and invalid finish camera names. |
| Timing | Race time counts physics steps. The clock rounds before separating minutes and seconds. An exact tie earns the medal even for older saves with floating-point drift. |
| Records | Finish a slower run in a second tab or load a partial save from before sectors existed. Records refresh at the start, splits and finish while the comparison splits stay fixed for that drive. |
| Ghosts | A damaged fast replay could evict the last usable ghost after twenty later finishes. Pruning checks a replacement before discarding the older recording. Completed saves release their in-memory copy. |

### Follow-up checks

The reviewer independently simulated 112 starts across all 28 stages in both directions with two cars. The largest displacement before Go was 1.33 cm. A separate IndexedDB check retained all four fallback recordings through 22 more saves and a reload, then accepted faster valid runs.

* The TypeScript check and production build passed. Vitest passed across 67 files in batches. The sandbox blocked FFmpeg during the full run. All 96 audio tests passed separately with the decoder available, including the loudness test after switching its logging option to one supported by older FFmpeg. The loudness and peak limits are unchanged.
* The 12 Chromium gameplay scenarios passed 232 checks across runs. Most used `GRUS_LOGIC_ONLY=1`. The stage round trip rendered four switches between Forest and Fast, holding 87 textures and settling at 364 geometries. The drive scenario also passed all 23 checks with the final WebGL draw enabled. That scenario hides vegetation after loading to focus on controls. The dedicated tree checks include vegetation.
* A drive during a preview rebuild reported six HTTP 404 responses. Repeating against a stable build cleared those errors. The test now logs failed URLs and checks the first three metres against race time, allowing up to 180 seconds of wall time for software rendering. The rendered run took 56 real seconds for 1.58 race seconds.
* Simulated controller navigation reached all 371 controls at 960×540 and 1100×680, and all 375 at 1920×1080. With storage, the controller API and audio worklets blocked, a benchmark drove 765 m, reached fifth gear and restored manual shifting.
* Chromium read 29 local music files and completed 40 consecutive track changes. The three browser memory samples were 336, 330 and 329 MB.
* Two rounds of WebGPU settings changes ended at the same 213 programs, 369 uniform buffers and 107 textures. The renderer reported 952 MB each time. This measures resource reuse. Severe host memory contention during the first round makes its timing unsuitable as a performance baseline.
* The recovery check passed a failed stage request, retry in the same tab, manual launch, benchmark, return to the stage and a real `WEBGL_lose_context` event. Input was released and the reload button appeared. A fresh stage also passed the isolated loss test. Two earlier attempts crashed the tab under heavy memory pressure. The final combined test hides vegetation during driving as in `play.ts`, and the game ignores pause requests triggered by releasing the pointer after device loss. This test covers a lost graphics context while the browser is still alive. A crashed tab requires a browser reload.

For browser commands see [Checks](../README.md#checks). Add `--loss-only` to `recovery.ts` to force context loss on a fresh stage. Run memory-intensive graphics checks one at a time on software renderers.

### Independent follow-up review

The Astra 6.3 reviewer using xhigh reasoning scored all 15 areas at 96 or above. The equally weighted mean is 96.47/100. These scores reflect the reviewer's judgment of the changes and available evidence.

| Area | Score out of 100 |
|---|---:|
| Startup and restricted browser APIs | 97 |
| Keyboard, gamepad and rumble handling | 96 |
| Menus, HUD and cameras | 97 |
| Vehicle physics | 96 |
| Stages, assets and course limits | 97 |
| Careers and rivals | 96 |
| Garage transitions | 96 |
| Workshop, setups and tyres | 96 |
| Records and storage | 97 |
| Ghosts and replay | 96 |
| Audio and music | 97 |
| Graphics settings and benchmark | 97 |
| WebGL and WebGPU resource stability | 97 |
| Tests, build and documentation | 96 |
| Environmental flicker while driving | 96 |

## Earlier audit from `0de9130`

The audit started from `develop` at `0de9130`. It covers a local production build in Chromium, simulated driving, saved progress, and failure cases that can interrupt play. The controls tests use real keyboard events and a simulated gamepad.

### What changed

| Area | Fix and regression coverage |
|---|---|
| Startup | Blocked browser storage, controller APIs and audio worklets no longer prevent a stage from starting. Recorded effects and keyboard input remain usable. |
| Driving | Disconnecting a pad releases the pedals and steering. The gearbox shortcut updates the settings. Returning to the road clears the steering and brake history. A hidden tab pauses a live run until the player resumes it. |
| Garage and workshop | Rapid preview changes keep the last selected car. Superseded physics worlds are released. Reusing a stage restores the correct tyres and ride height. A failed workshop test can be retried. |
| Saves and ghosts | Damaged settings and partial records retain valid entries. The game caches parsed times and sees edits from another tab. A late ghost load cannot override a newer choice. |
| Benchmark | The automatic driver can shift even with manual controls selected. A visible frame taking over a second no longer stalls progress. The benchmark excludes interruptions from switching tabs, shows rates below one frame per second as `<1` and identifies software rendering. |
| Rendering | Changing anti-aliasing now reuses the scene output layouts for each renderer. This prevents a fresh set of shader programs and uniform buffers from accumulating every cycle. |

When local storage is denied or full, new changes remain available in the current tab. The home screen warns that unsaved progress will disappear on reload or close. Ghost recordings use IndexedDB separately. When it is unavailable the game can reuse the fastest recordings from the current visit.

### Verification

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

### Independent review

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
