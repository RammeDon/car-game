# Street engine sound

All 18 street cars have individual combustion, inlet and exhaust models. Builds 70–84 use the new [street profiles](../src/audio/street.ts) and [valve model](../src/audio/valvetrain.ts). The Tsuru, Arashi and Hayate keep their earlier implementations in [synth.ts](../src/audio/synth.ts). All 15 rally builds keep their original engine data, recordings and mix.

The references below describe the hardware behind each fictional tune. The new waveforms are synthesized. They have not been fitted to licensed recordings of the named cars. Runner lengths, resonances, cam lift and turbo response are acoustic tuning values. The simulation supplies the actual engine speed, load, boost, throttle and ignition cuts. Changing the sound has no effect on torque, gearing or the limiter.

## Listening guide

| Build | Mechanical reference | What to listen for |
| --- | --- | --- |
| 70 Hibiki | Honda B20/B18 hybrid with individual throttle bodies | Four sharp intake pulses per cycle. The intake hardens above 6,500 rpm under load and drops back on lift. |
| 71 Taifu | Early Mitsubishi 4G63T | Short cast runners give a tight midrange growl. The turbine carries speed through an upshift. |
| 72 Kiba | Earlier Skyline RB26, larger twin turbos | Longer, less even exhaust paths and a later boost threshold than the Arashi. Compare them at part throttle. |
| 73 Tobiuo | SW20 MR2 with a cammed 2.2-litre 5S-FE | A low four-cylinder note with the intake close behind the driver. Compare with the Hibiki below 4,000 rpm. |
| 74 Hachi | 1.6-litre turbo conversion in the style of a 4A-GZE swap | Small, quick pulses under the cabin glass with a late rush of boost and a short pressure release. |
| 75 Cottonmouth | Ported GM 3800 V6 | Even firing, alternating banks and a broad midrange with intake hiss on open throttle. |
| 76 Boa | GM LS1 with long headers | Unevenly spaced pulses in each bank of a cross-plane V8. Listen for the long headers as the revs rise. |
| 77 Big Bend | High-revving flat-plane V8 | Alternating banks and an even, bright upper register. The Ford 5.2 Voodoo is a modern acoustic reference for the fictional 5.4. |
| 78 Six Gun | Buick LC2 turbo V6 | One large turbine rounds the exhaust note, comes on late at launch and carries speed into the shift. |
| 79 Pike | Fox-body Ford 5.0 HO with street cam | A loping idle, a deep two-bank exhaust and an intake that tails off sooner than the Boa’s. |
| 80 Spuk | Air-cooled 911 flat six with throttle bodies | The intake and fan sit behind the driver. Fan pitch follows crank speed even with the throttle closed. |
| 81 Sula | Audi 2.2 20V turbo five | The five-cylinder beat stays audible through boost. The firing order is 1-2-4-5-3 with events 144° apart. |
| 82 Pique | VW 1.8 16V with competition cams | A ragged idle settles into a hard high-cam note. Valve noise rises smoothly to the tuned 9,600 rpm limit. |
| 83 Krahe | VW/Audi 1.8T conversion | A small turbine, a short intake just behind the seats and a brief recirculation sound. |
| 84 Riss | Two-litre motorsport turbo conversion | A larger collector and lower resonances than the Krahe. Listen for the exhaust pulse below the AWD gearbox whine. |

## Three earlier builds

| Build | Reference | What to listen for |
| --- | --- | --- |
| 86 Saika Tsuru | AE86 Sprinter Trueno, 16-valve 4A-GE | Quick blips from a 950 rpm idle. The second set of intake passages opens around 4,350 rpm under load. A dry, high four-cylinder note to the 7,900 rpm limiter. |
| 87 Mizuchi Arashi | R34 Skyline GT-R, RB26DETT | Short, closely matched runners and a pair of three-cylinder manifolds. Both turbines rise together. Listen for the upper harmonics and the sound of the engine pumping air on lift. |
| 88 Oroshi Hayate | 1998 A80 Supra Turbo, 2JZ-GTE | A lower exhaust resonance, the second turbine spinning up before the transition around 4,000 rpm and a longer wind-down on lift. |

## How the new engines work

- **Combustion.** The crank covers 720° per cycle. At 4,800 rpm, fours, fives, sixes and eights fire at 160, 200, 240 and 320 Hz respectively. Each cylinder has its own delay, gain and high-frequency damping. On a cross-plane V8 successive firings can arrive in the same collector. Each bank saturates before its pulses reach the balance pipe. On the flat-plane Big Bend, banks alternate.
- **Intake.** Runner and inlet resonances stay at fixed frequencies while the firing harmonics rise with speed. Airflow follows the throttle plate, cylinder filling and pressure. Large cam overlap makes filling less even near idle. The Hibiki blends in a second intake profile around 6,500 rpm under load. Intake is particularly prominent from the seats in the mid- and rear-engine cars.
- **Mechanical detail.** When the car changes, the main thread builds six single-cycle tables of valve overtones at three speeds and two loads. It transfers one 12 KiB buffer to the worklet. The worklet interpolates across phase, speed and load, using the same crank as the combustion model. The camshaft keeps turning through a spark cut. The Spuk also has an eleven-blade fan geared to the crank.
- **Turbo response.** A separate shaft-speed envelope follows the simulated turbine with the attack and coast of that installation. Manifold pressure drives the inlet. A throttle lift vents pressure faster than the shaft slows. The shortest releases use only the live vent when the worklet is running. Exhaust crackles stay below the threshold at which large rally bursts duck the engine.
- **Playback.** Only one engine model runs at a time. Builds 70–84 play their 4,800 rpm FLAC only if the engine processor is unavailable. The mixer fetches that fallback on demand and checks the current selection on the next frame before playing it. The other 18 cars continue to use their existing recorded and live layers.

## Reproduction and checks

Use Node with the project dependencies and FFmpeg. These Bash commands rebuild only the 15 revised fallback files. The parity test compares unmodified engines and master output against the previous commit at 44.1, 48 and 96 kHz.

```sh
node --import tsx tools/car/street/motors.ts car{70..84}
npm run build
npm test -- --maxWorkers=2 tests/audio/{streetmotors,street,drive,balance,startline,spectrum,clips,crowd}.test.ts
git show 330df9d:src/audio/synth.ts > /tmp/previous-synth.mts
node --import tsx tests/audio/synth-parity.ts /tmp/previous-synth.mts --preserved
node --import tsx tests/audio/cost.ts --street
git diff --name-only 330df9d -- public/assets/sound
```

With a production preview on port 4173 and Playwright installed, render the full mixer from outside and inside. The `street` group covers builds 70–84. Specify a single scene such as `car81_cockpit` for a quicker check. Each run includes a blip, a launch at 3.12 seconds, full-throttle shifts and a lift at 10.25 seconds.

```sh
node --import tsx tests/visual/mix.ts .shots/street48 street
MIX_RATE=44100 node --import tsx tests/visual/mix.ts .shots/street44 street
MIX_LIVE=1 node --import tsx tests/visual/mix.ts .shots/live car72 car76_cockpit car81
MIX_LIVE=1 MIX_RATE=44100 node --import tsx tests/visual/mix.ts .shots/live car72 car76_cockpit car81
```

After the stage loads, the live mixer checks replay the three recorded physics traces through one interactive audio context. The game test mode suspends the 3D render loop. They measure the final mix before muting the speakers and write `playback-<rate>.json`. A processor failure, an unexpected silent frame under load or sustained sound after fade and mute fails the check. Browser-reported underruns and missed seconds are reported separately when supported. Review those numbers even when the signal check passes. A meter can see a valid waveform while the output device misses a deadline. Use an idle machine for comparisons and repeat with the same browser and device.

Check for clipping, worklet failures and unexpected pitch jumps. Require less than 2 dB spread in average engine level, more than 4.5 dB between averaged spectral profiles and at least 8 dB of engine headroom over the whistle at launch. At 48 kHz a 128-sample block spans 2.67 ms. Profile car selection, running cost and return to silence on the target device.

## Listening validation

Compare the Hibiki and Pique above 6,500 rpm, the Kiba and Arashi at partial throttle, the Boa and Pike at idle and the Hachi and Krahe on lift. Match perceived loudness and randomise presentation. Use the same camera for both cars in each trial. The listener target is eight correct identifications in ten attempts. Spectral separation alone cannot establish that result or verify a match to the reference cars.

For a recording-based pass, use cleared dry intake, tailpipe and cabin channels at 48 kHz or higher, with synchronized tachometer, load and boost. Document the engine version, manifold, turbo, exhaust, mic placement and licence. Compare hot idle, blips, light and full load every 500 rpm, loaded pulls, coast-down, shifts and limiter operation. Align combustion events to crank angle and compare harmonic levels, runner delays and release times. Keep recordings and listener results separate from automated tests.
