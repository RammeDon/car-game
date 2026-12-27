# High graphics on modest hardware

Reference revision `b447430` on `launch/readiness`. The comparison keeps the existing presets, adaptive rules, render scale, scene density, tree silhouettes, shadows, effects, simulation rate and recording format. All browser checks here used software rendering in Chromium 156 on Linux. Submitted work, CPU time and image differences answer different questions. None predicts a particular physical GPU's frame rate.

## What was wasting work

| Area | Finding and change | Evidence |
| --- | --- | --- |
| WebGL2 forest | The fallback submitted all 93,533 distant tree cards, including those behind the camera. It now packs visible cells into the existing directional buffer, keeping front-to-back order and the full outline. | Mean distant tree triangles fell from 561,198 to 204,155 in 10,803 simulated views, down 63.6%. This is one component of the scene. |
| WebGL2 road and scenery | A single interval bridged invisible stretches. Use adjacent ranges with multi-draw or Three's drawElements fallback. Preserve even distant switchbacks inside the original interval. | Tests check disjoint sections, changed views, distance-only gaps and both index widths. |
| Terrain | Odd grid points at the outer edge already snap to even neighbours in the vertex shader. Weld identical points and drop collapsed triangles at construction. | Every visible quarter saves 684 triangles, from 8,192 to 7,508 at the centre or 6,510 to 5,826 on other rings. Tests compare all remaining ordered triangles. |
| Index buffers | Merged meshes always used 32 bits per index. Use 16 bits when the merged vertex count fits below the restart marker. | Half the index storage for qualifying meshes, including terrain. Larger meshes keep 32 bits. |
| Temporal anti-aliasing | Nine scalar depth loads on core WebGPU become four overlapping gathers. WebGPU compatibility mode and WebGL2 keep the original scalar loads. Preserve the nine sample positions, clamp and depth-tie order. On both backends only fetch bilinear history when the five-sample reconstruction is skipped. | Generated WGSL went from 21 load instructions to 12 loads and 4 gathers. The extra history lookup moved into the opposite branch. A gather returns four texels, so instruction count does not equal bandwidth saved. |
| Vegetation memory | WebGPU retained eight index permutations and the full meadow source after sorting. Register breakable tree slots during setup and keep only a warmup row. | Forest releases 10,424,228 bytes of typed arrays. This is CPU storage, calculated from array lengths. |
| Stage building | Each worker and the main thread built the same road grid. Clip the search to the corridor, use 16-bit nearest indices on short stages, then transfer one finished grid to the main thread. Reuse projections and transfer height views with their border instead of copying each strip. | In a 20-construction sample per path the median was 268 ms before, 194 ms for a new worker grid and 11.85 ms with a transferred grid. These are Node user CPU times excluding parsing and transfer. One 64 MiB intermediate copy per stage is gone. Each eligible grid saves 2 MiB. |
| Physics | Steering rack geometry was recalculated at each suspension substep. Compute it once per tick, keeping travel-dependent toe in the substeps. Reuse only heights sampled at the exact same contact and pressure. | 7,165,216 → 6,889,676 height queries across five 40-second drives. Six recorded fields matched bit for bit at 120 Hz. |
| Replay | The finish line converted an array of sample rows one number at a time. Record directly in typed channel blocks and pack into a growing byte buffer. Keep full precision for quaternion sign choices. | Synthetic 4-minute and 30-minute recordings matched in every channel and packed byte. Average finish CPU time fell from 8.00 to 0.094 ms and 56.23 to 0.666 ms respectively, excluding compression and saving. |

## What changed on screen

These are whole-frame submissions for three Forest captures with temporal anti-aliasing, four rendered frames per spot, at 640×360. They include other geometry, warmup and any shadow or mirror work on that frame. Both runs used the same default graphics settings. The WebGPU PNGs matched byte for byte. On WebGL2 the largest difference after a four-pixel blur was one code value. The number of draw calls stayed the same in all six comparisons.

| Backend and view | Triangles before | Triangles after | Reduction | Draw calls | RGB comparison |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebGL2, forest | 2,725,838 | 2,506,700 | 8.0% | 250 | 89.3 dB |
| WebGL2, cockpit | 1,978,732 | 1,547,022 | 21.8% | 134 | 86.7 dB |
| WebGL2, fast corner | 2,450,939 | 1,963,955 | 19.9% | 157 | 90.8 dB |
| WebGPU, forest | 2,303,052 | 2,281,848 | 0.9% | 334 | Identical |
| WebGPU, cockpit | 1,480,264 | 1,458,376 | 1.5% | 215 | Identical |
| WebGPU, fast corner | 1,944,231 | 1,922,343 | 1.1% | 192 | Identical |

WebGPU already culled distant tree cells. Gains there mainly come from terrain, buffer storage and shader work. The WebGL2 result is larger because that path used to process the entire forest.

On Route des Neiges, WebGL2 with `WEBGL_multi_draw` explicitly disabled needed extra calls to skip hidden geometry. The stationary view dropped from 3,038,936 to 2,568,058 triangles (265 to 277 calls). The cockpit dropped from 2,615,990 to 2,406,619 (274 to 280 calls). Whether those extra calls cost more than the saved work depends on the driver.

An initial cockpit comparison failed at 35.1 dB. The largest differences followed the windscreen pillar. At low RPM engine vibration depends on wall time. The capture tool now advances the clock only during the car model update, by 1/60 second per picture. With matching vibration on both builds, the stationary view reached 69.3 dB and the cockpit 79.7 dB. Brightness matched to one decimal place and the maximum blurred difference was one code value. Driving still uses the original clock.

## Audio

The worklet now computes tyre pitch, traction and compressor coefficients once per audio block. It reuses the control keys and wraps limiter indices without a per-sample remainder. Across 15 voices at 44.1, 48 and 96 kHz all 4,013,280 compared float samples matched, including limiter output. In eight alternating two-second trials after warmup, the largest measured change was car3 on tarmac, from 93.55 to 80.11 ms of thread CPU (user and system) per second of audio. Other active scenarios changed by 0.8–2.4%, small enough to be noise on this machine.

## Costs and limits

The tree change trades vertex processing for CPU searches and occasional uploads. A guard band allows reuse only when every currently required cell is present. For the Forest sweep at 100 km/h the median and 95th percentile of additional dirty bytes were zero. The mean was 34,019 bytes and the 99th percentile was 1,364,192 bytes. Selection took 0.021 ms median, 0.152 ms p95 and 1.70 ms p99 in one shared-VM run. Initial allocations are excluded. Camera cuts and fast turns can cost more. The sweep checks every tree's rectangular envelope against the frustum every 401 frames. Separate tests exercise alternating cropped mirrors, camera cuts, zoom, felling and regrowth.

The CPU comparisons used Node 24 on a shared four-vCPU machine. The five timed stages were Forest, Givre, Kazemori, Midvinter and Xerolithia. The pooled result hides substantial variation. For example, on Midvinter the four new cold builds ranged from 266 to 668 ms and the median rose from 393 to 435 ms. That stage still took only 17 ms median with the transferred grid. A separate correctness pass covered **all 28 stages**. Grid checks compare normalized nearest indices and blended heights. Raster checks sample first, interior and final four-row strips per stage. The first 40 seconds per stage yielded 134,400 matching simulation ticks across x, y, z, rpm, yaw rate and world-space z velocity. Both 30-line verification files (28 stages and two replay lengths) had SHA-256 `148899a328be3ade55534daab6c806dd5558fb547eb159059ade2d48aefc935c`. This covers sampled terrain and drives, not every possible route or collision.

A cancelled or failed stage now terminates the whole worker pool. A late message cannot write into the next stage's texture buffers. Tests exercise failed transfers, malformed replies, aborts, reuse and the final height strip finishing ahead of earlier strips.

### Script timing under load

The WebGPU script benchmark runs seven 100-frame intervals on Forest and discards the first five frames after each relocation. It keeps High scene detail with a tiny target, smaller ground and shadow maps, and temporal AA and blur disabled. After six GPU warmup frames it disables GPU queue submissions, including the submit function retained by the command batcher. Each timed frame still runs simulation, visibility, effects and draw preparation. This measures wall time inside the tick, including pauses when the operating system runs another process.

| Test order and load | Build | Median ms | p95 ms | p99 ms | Maximum ms |
| --- | --- | ---: | ---: | ---: | ---: |
| First pair under heavy contention | Reference | 23.6 | 86.7 | 155.4 | 251.2 |
| | Candidate | 10.4 | 45.9 | 67.1 | 261.9 |
| Reversed order with the test suite running | Candidate | 6.5 | 16.3 | 29.0 | 108.6 |
| | Reference | 6.6 | 16.7 | 30.8 | 65.3 |
| After the suite finished | Reference | 6.4 | 13.3 | 21.1 | 116.7 |
| | Candidate | 5.8 | 12.4 | 24.2 | 73.1 |

No measured frames created new shaders or textures. In the last pair, median and p95 times fell, but p99 increased by 3.1 ms. The candidate frame at that percentile spent 19 ms of its 24.2 ms in `Game.step()`, which includes physics, driver, effects and sound updates. The extremes shifted between locations, subsystems and test orders. With 665 frames per run the p99 is only the seventh slowest observation. These measurements do not establish a consistent reduction or increase in stutter. A real GPU and sustained runs are needed to measure player-visible frame pacing.

### Longer paired timing check

To investigate the p99 result, both builds were warmed up before measurement. They alternated which ran first on each of 42 road sections. The runner checked that the rounded distance along the stage matched at every measured frame and timed `Sim.step()` separately inside `Game.step()`. There were 3,990 measured frames per build. Neither built new shaders or textures in those frames.

| Build | Median ms | p95 ms | p99 ms | Maximum ms | Over 16.67 ms | Over 33.33 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reference | 4.5 | 9.7 | 19.6 | 163.1 | 48 | 22 |
| Candidate | 4.6 | 10.1 | 18.2 | 149.0 | 46 | 15 |

The longer comparison did not reproduce the p99 increase. Mean simulation time went from 1.07 to 0.98 ms, while draw preparation in the post pipeline went from 2.58 to 2.70 ms. The small median and p95 increases matter when interpreting the lower p99. Overall, script time looks similar on this machine. The clearest measured improvements are in the amount of geometry submitted, memory retained and duplicate work eliminated.

## Why these techniques

* [Godot's 3D optimization guide](https://docs.godotengine.org/en/stable/tutorials/performance/optimizing_3d_performance.html) and [GPU guide](https://docs.godotengine.org/en/stable/tutorials/performance/gpu_optimization.html) explain why off-screen geometry can still consume vertex work and why large batches can defeat culling. Cells and adjacent runs balance that trade-off.
* [WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) covers batching, memory and avoiding blocking calls. The game keeps static buffers where supported. The fallback uses dirty ranges. Readback and synchronization stay in the test tools.
* [meshoptimizer's pipeline](https://github.com/zeux/meshoptimizer#optimization-pipeline) describes indexing, redundant triangles and the hardware dependence of overdraw optimization. Only fully collapsed terrain geometry was removed. Winding, diagonals and transition vertices remain intact.
* [AMD FidelityFX FSR2's nearest-depth reconstruction](https://github.com/GPUOpen-Effects/FidelityFX-FSR2/blob/master/src/ffx-fsr2-api/shaders/ffx_fsr2_reconstruct_dilated_velocity_and_previous_depth.h) illustrates why the nearest depth and its location must travel together. The game keeps its own motion selection and history math. [WGSL textureGather](https://www.w3.org/TR/WGSL/#texturegather) supplies the four-texel footprint.
* [Godot's CPU optimization guide](https://docs.godotengine.org/en/stable/tutorials/performance/cpu_optimization.html) explains why contiguous data matters for cache locality and how thread coordination can erase speedups. Recording by channel makes finishing a series of bulk copies. For the road grid the [worker transfer rules](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects) matter because the sending worker loses access. Only the worker given the last queued strip transfers its grid. The main thread still assembles the strips into textures.
* [Box2D's contact solver](https://github.com/erincatto/box2d/blob/main/src/contact_solver.c) separates preparation from repeated solving and keeps inputs close to the work. For this vehicle the safe boundary is one steering rack calculation per tick. Contact pressure, tyre motion and suspension travel still change within the tick.
* [AudioWorklet processing](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletProcessor/process) distinguishes block values from sample values. Only calculations with inputs constant for the entire block move out of the synthesis loop. The loop still follows the actual output length.
* The installed Three.js r188 WebGL fallback takes indexed starts in bytes in both `WebGLBufferRenderer.renderMultiDraw` and `render`. The WebGPU merged-command path uses index units with this game's stride of one. Recheck these private interfaces when upgrading Three.

## Repeat the audit

The production build and type check passed. Across the separate runs, all 928 tests in 78 files passed. The main run covered 872 tests. Of these, 813 passed immediately, four exceeded their time limits while Chromium was busy and passed on a one-worker rerun, and 55 required PostgreSQL. All 79 server tests, including those 55, passed against a disposable local PostgreSQL 17 cluster. The separate audio suite contributed 39 tests and the new worker and hardware checks contributed 17. These counts describe the combined runs, with no test counted twice.

Use the locked dependencies and Node 24. Browser scripts use Playwright with Chromium, plus FFmpeg and ffprobe for image checks. Keep the two checkouts separate and use the same test runners for both builds.

```sh
git worktree add --detach ../readiness-base b447430
(cd ../readiness-base && npm ci && npm run build)
npm ci
npm run build
# Use the disposable local PostgreSQL setup in docs/accounts.md for server coverage.
npm test -- --maxWorkers=2 --testTimeout=180000 --hookTimeout=180000
# If Playwright isn't already provided by the test environment
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
node --import tsx tests/physics/efficiency.ts ../readiness-base
node --import tsx tests/physics/efficiency.ts .
node --import tsx tests/physics/efficiency.ts ../readiness-base --verify-all > /tmp/drive-reference.jsonl
node --import tsx tests/physics/efficiency.ts . --verify-all > /tmp/drive-candidate.jsonl
diff -u /tmp/drive-reference.jsonl /tmp/drive-candidate.jsonl
node --import tsx tests/audio/synth-parity.ts ../readiness-base/src/audio/synth.ts
node --import tsx tests/visual/foliage.ts
node --import tsx tests/visual/resolve.ts ../readiness-base
```

Compare the digests before interpreting timings. The isolated resolve test renders a moving camera and strong velocity changes at 321×181 with scales 1, 0.67, 0.5 and 0.9. All 16 frames matched exactly in each of WebGL2, core WebGPU and simulated WebGPU compatibility mode. The third run forces the compatibility shader generator on the same software device. Three r188 declares depth as a float texture on that path, so the component-free depth gather would generate invalid WGSL. Run the reference preview on 4173 and the candidate on 4180 in separate shells. Use empty capture directories. The comparator rejects empty, mismatched and differently sized sets. The project's historical visual threshold is 36 dB with mean brightness within one code value.

```sh
for port in 4173 4180; do
  for backend in gl gpu; do
    flag=''
    if [ "$backend" = gpu ]; then flag=--gpu; fi
    npm run shots -- --url http://localhost:$port/ --extra stage=forest $flag --taa --frames 4 --size 640x360 --out .shots/$backend-$port forest cockpit sweeper
  done
done
for backend in gl gpu; do
  node --import tsx tests/visual/twins.ts .shots/$backend-4173 .shots/$backend-4180 --check
done
for port in 4173 4180; do
  npm run shots -- --url http://localhost:$port/ --no-multi --extra 'stage=neiges&look=high&scale=0.67&shadow=1024' --taa --frames 2 --size 384x216 --out .shots/alps-$port --spot '{"summit":{"s":1552,"cam":"chase","kmh":0},"turn":{"s":1552,"cam":"cockpit","kmh":65}}' summit turn
done
node --import tsx tests/visual/twins.ts .shots/alps-4173 .shots/alps-4180 --check
for port in 4173 4180; do
  node --import tsx tests/visual/hitches.ts 'stage=forest&look=high&fixed' http://localhost:$port/ 700
done
node --import tsx tests/visual/hitches.ts 'stage=forest&look=high&fixed' http://localhost:4173/ 4200 http://localhost:4180/
```

## Physical GPU check

The local benchmark runner uses the two production previews above. On each target machine, keep the headed Chrome window in front and use the same power mode and driver. Set `CHROME_PATH` to a local Chrome executable if necessary. Run these on integrated graphics and a low-end discrete card.

```sh
for backend in WebGPU WebGL2; do
  for light in day night; do
    node --import tsx tests/visual/hardware.ts "$backend" forest "$light"
  done
done
```

Each command drives four 90-second pairs, alternating the starting build between pairs. It requires two distinct production builds, the same adapter and feature level, High graphics at 1920×1080 with scale locked at 1, the chase camera and at least 300 timed frames. It rejects hidden runs, software adapters, unidentified graphics devices and pairs that differ by more than 5% in road distance. A privacy-masked driver may fail identification. The built-in demo records pass timings every eighth frame and runs without player-activated audio. Also test a normal drive with sound.

Reports and paired medians are written under `.cache/hardware-<timestamp>`. Negative changes in frame time and positive changes in 1% low FPS mean improvement. GPU timings require timer support. Processor time is wall time spent in the game tick. Memory is the renderer's estimate of allocations and excludes other uses of VRAM. Record the driver version separately.

The equivalent single drive is `/?bench=90&short&fixed&look=high&stage=forest&w=1920&h=1080&scale=1&car=car17&dir=forward`. Add `&webgl` or `&night=1` as appropriate. Inspect cockpit turns, long views and sustained performance after the machine has warmed up. A drop in average work can coexist with worse p99 times, especially during fast turns. Compare those tails before recommending new defaults.
