# Street engine sound plan

The first listening test is a blind comparison of the two straight sixes. At the same rpm the Arashi should have a bright, continuous induction note. The Hayate should start deeper, then change character as the second turbo comes in. A listener should still hear the difference from the cockpit after matching loudness.

## What this build delivers

The three newest cars have individual combustion, inlet and exhaust models in `src/audio/synth.ts`. Their sounds are synthesized approximations. The engine names below identify reference hardware. Matching the original cars by ear still requires suitable real recordings.

| Build | Reference | What to listen for |
| --- | --- | --- |
| 86 Saika Tsuru | AE86 Sprinter Trueno, 16-valve 4A-GE | Quick blips from a 950 rpm idle. The second set of intake passages opens around 4,350 rpm under load. A dry, high four-cylinder note to the 7,900 rpm limiter. |
| 87 Mizuchi Arashi | R34 Skyline GT-R, RB26DETT | Short, closely matched runners and a pair of three-cylinder manifolds. Both turbines rise together. Listen for the upper harmonics and the sound of the engine pumping air on lift. |
| 88 Oroshi Hayate | 1998 A80 Supra Turbo, 2JZ-GTE | A lower exhaust resonance, the second turbine spinning up before the transition around 4,000 rpm and a longer wind-down on lift. |

The first 15 street cars currently have individually tuned profiles and loops. Many still share the same intake response and parts of the rally synthesis model. The next pass gives each its own load response, with the three cars above as the first candidates for comparison with real recordings. All 15 rally engines stay as they are.

Tyre sound is a separate system. On paved surfaces in both disciplines, a spinning wheel excites a higher, more continuous squeal while a locking wheel produces a lower, rougher scrape. Lateral slip blends between them. The game uses the strongest loaded contact on each side so one tyre can squeal even with three gripping. An airborne tyre contributes nothing.

## Listening targets for the next 15 builds

These are proposed references for the fictional tunes. The actual engine layout, boost, gearing and operating limits always come from the game.

| Build | Mechanical reference | Sound to reproduce |
| --- | --- | --- |
| 70 Hibiki | Honda B20/B18 hybrid with individual throttle bodies | Four sharp intake pulses per cycle. Above 6,500 rpm bring the high-cam intake forward and let it drop instantly on lift. |
| 71 Taifu | Early Mitsubishi 4G63T | Short runners with a tight midrange growl. Carry a little turbine speed through each upshift. |
| 72 Kiba | Earlier Skyline RB26, larger twin turbos | Longer, less even exhaust paths and a heavier boost threshold than the Arashi. Check these two together at part throttle. |
| 73 Tobiuo | SW20 MR2 with a cammed 2.2-litre 5S-FE | Emphasise induction immediately behind the driver. Keep the low-speed four distinct from the Hibiki. |
| 74 Hachi | 1.6-litre turbo conversion in the style of a 4A-GZE swap | Small, quick pulses under the cabin glass with a late rush of boost and a short pressure release. |
| 75 Cottonmouth | Ported GM 3800 V6 | Even firing, alternating banks and a broad midrange. Leave room for intake hiss on open throttle. |
| 76 Boa | GM LS1 with long headers | Cross-plane V8. Preserve the uneven pulse intervals within each bank before the two collectors mix. |
| 77 Big Bend | High-revving flat-plane V8 | Alternate banks evenly and bring out the upper register. Use a Ford 5.2 Voodoo as a modern acoustic reference for the fictional 5.4. |
| 78 Six Gun | Buick LC2 turbo V6 | Smooth the exhaust through a single turbine, delay boost on launch, then carry shaft speed into the shift. |
| 79 Pike | Fox-body Ford 5.0 HO with street cam | Cam overlap at idle, a deep two-bank exhaust and a shorter top end than the Boa. |
| 80 Spuk | Air-cooled 911 flat six with throttle bodies | Put the intake and cooling fan behind the driver. The fan follows crank speed even with the throttle closed. |
| 81 Sula | Audi 2.2 20V turbo five | Use 1-2-4-5-3 order and 144° spacing. Preserve the five-cylinder pulse as the turbo comes up. |
| 82 Pique | VW 1.8 16V with competition cams | A ragged idle settling into a hard high-cam note. Check valve noise and aliasing up to the tuned 9,600 rpm limit. |
| 83 Krahe | VW/Audi 1.8T conversion | A small turbine and short intake just behind the seats. Make the pressure release brief. |
| 84 Riss | Two-litre motorsport turbo conversion | A larger collector and lower resonances than the Krahe. Separate the exhaust pulse from the AWD gearbox whine. |

## Production sequence

1. **Capture the three reference cars.** Obtain cleared recordings with tachometer, load and boost traces and document the engine version, manifold, turbo, exhaust, mic placement and licence. Request separate intake, tailpipe and cabin channels at 48 kHz or higher, dry and without music. Record hot idle, blips, steady points every 500 rpm at light and full load, loaded pulls, coast-down, shifts and limiter. Add denser points at the Tsuru intake and Hayate turbine transitions. Mark any missing recording as an unverified synthesis target.
2. **Fit the model to engine speed.** Align combustion events to crank angle. Compare harmonic levels, runner delays, pressure release and response times against the recordings. Separate components that move with rpm from cabin and pipe resonances that stay at fixed frequencies. At 4,800 rpm the four-stroke firing rates for four, five, six and eight cylinders are 160, 200, 240 and 320 Hz respectively. Confirm the pulse pattern of each bank as well.
3. **Replace the single reference loop in stages.** The current `tools/car/street/motors.ts` renders a 4,800 rpm, 84% load bed. The player varies its playback speed. Pilot a small set of idle, midrange and high-speed residual layers after removing the pulses already supplied by the worklet. Synchronise periodic material to the same crank phase. Crossfade adjacent speeds and loads with continuous phase, and let non-periodic mechanical noise follow its own gain curve. Load only the selected build and keep the existing loop as a fallback.
4. **Roll out in listening groups.** Start with the Tsuru and the two straight sixes. Next compare the five remaining Japanese builds, then the five American cars in pairs by crank layout and aspiration, followed by the German group. Keep before and after clips for each stage. Change street-specific data only. Keep the existing implementation for a build until it clears the checks below.

## Release checks

- Match loudness before comparing. Randomise the order of exterior and cabin clips for a driver listening panel. Compare idle, 1,500–7,000 rpm pulls where the limiter allows, full-throttle shifts and lift. Check whether listeners can identify the intended reference and distinguish similar tunes in at least eight of ten trials. Record any audible loop seams or unwanted pitch jumps.
- Run the street, balance, start-line and playback tests with FFmpeg. Preserve the existing under-2 dB spread in average engine level, more than 4.5 dB separation between averaged spectral profiles and at least 8 dB of engine headroom over the whistle at launch. Check turbo coast and inlet changeover under moving throttle.
- Check 44.1 and 48 kHz playback in the browser. At 48 kHz a 128-sample block spans 2.67 ms. Profile worklet time, audio dropouts and memory while driving, switching cars and returning to the garage. Keep the cost inside that block budget on the minimum target device.
- Compare all rally engine assets byte for byte and replay identical engine-only inputs against the baseline. Test tyre contact separately on tarmac, a split surface and a jump. Verify that a tyre change has no effect on engine pitch or vehicle dynamics.
