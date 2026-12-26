# Progress log

## Round 0: setup
- Skeleton, goals, reference footage reviewed (kept outside the repository, used for critique only).
- What the footage shows: narrow road with two pale polished wheel tracks and dark loose gravel between and outside,
  dense dark conifers right at the edge, tall yellow grass banks, bright flat sky, strong motion blur at the sides.

## Round 0b: physics, stage, forest assets
- Physics: 0-100 km/h 4.3 s, 100-0 km/h 54 m, 30 degree slide caught in 1.25 s, 0.71 g cornering, about 0.1 ms per frame.
- Bug found by driving the stage: a tipped car's wheel deep in a bank acted as a spring and threw the car at 900 km/h. Force now capped.
- Full brake locked all wheels, so the car could not turn into hairpins. Added a brake foot that eases off, and moved bias to 66 % front.
- Keyboard: keys now ask for a corner instead of a wheel angle. The simulated keyboard player went from not finishing to
  finishing, but still needs 4-7 resets. Not good enough yet.
- Stage: 5.09 km, 31 corners (3 hairpins), 11 crests, one jump. Road widened from 4.7 to 5.6 m after the first drives.
- Trees: thin branches turned into dark triangles when simplified, so they are rebuilt as clean tubes.

## First complete version
- Renderer: terrain rings, road strip with its own coordinates, 92,000 trees (meshes near, pictures far), plants, dust, stones, tyre marks,
  temporal upscaling, motion blur, bloom, film response. Sun shadows of the forest are drawn once, only the car's every frame.
- WebGPU and WebGL2 give the same picture. WebGPU can only be tested off-screen here.
- Sound: every cylinder's pressure pulse is simulated, the boxer rumble comes from unequal exhaust lengths. No recordings used.
- Bugs found by looking closely: tyres, cage and arms were modelled inside-out; the picture format erased the door numbers.

## Round 1: handling (clear improvement)
- Motion blur smeared everything: nearly invisible dust in front of the lens overwrote the motion data of the whole picture. Fixed.
- Landings could end in a 23 m/s kick from the collision solver. Ground contacts now only push along the ground with limited friction.
- Physics cost on the real stage was 5 ms per frame because 6,355 tree colliders were always active. Now only nearby ones: 0.6 ms.
- Keyboard player: 0 resets at 70 and 75 % pace, 6 in total over six paces up to 95 % (before: 3-13 per run).
- Scripted driver: 0 m off the road at 90 % pace (before: up to 12 m).

## Round 2: visuals
- Sunbeams through the mist (half resolution), real stones on loose gravel near the camera, denser and brighter dust that thins in front of the lens,
  darker and cooler conifers, road strip widened past the ditch so its edge no longer steps.
- Dynamic resolution rewritten and tested against simulated graphics cards. All shaders are prepared behind the loading screen.

## Round 3: visuals, judged blind (clear improvement)
- A fresh reviewer compared round 1 and 2 without labels: preferred new in 2 of 3 decided pairs. The trackside dust had become a flat dome, a step back.
- Then: darker and colder forest, brighter sky, ragged tree tops, billowing dust, grass that follows the slope, damp sheen, signs, tape, timber, spectators.
- Second blind review: new version preferred in all 4 pairs (three with medium or higher confidence, one only slightly).
- The sky had no motion data, which streaked the tree tops when turning. It is now a dome 3 km away.

## Round 4: handling and trees
- **Phantom bumps.** The body collided with a coarse mesh that stuck up through the road in places and could flip the car on a normal stretch.
  The body now tests against the exact ground function, like the wheels. No more collision mesh.
- Gamepad: tested for the first time and was much worse than the keyboard (11-13 resets). Caster now always pulls the wheels towards the
  direction of travel, and the help level sets how large a slide may get.
- Result: keyboard, gamepad and scripted driver all finish with 0 resets and 0-1.4 m off the road, at paces from 70 to 95 %.
- Tall spruces rebuilt with needles at real size. They used to be saplings scaled up two times.

## Round 5: cost, then a look at full 1080p frames
- Triangles per frame: median 3.0 M, worst 3.8 M (budget 4 M). Distant trees in the near shadow map are now pictures facing the sun, and terrain
  and road pieces outside the view are skipped. About 290-325 draw calls, estimated 1.3 GB of graphics memory.
- CPU per frame here: physics about 1.1 ms, scene preparation under 1 ms.
- The first full-size frames showed what the small test pictures hid: paper-cut edges on distant trees, stones too pale and even, flat paint.
- Every car material took its ambient light from the wrong direction, and the lacquer mirrored the same blurred picture as the metallic base.
  Each lighting term now looks up its own direction and sharpness, so the paint reflects the trees sharply.
- Trees: pictures and meshes with ray-traced shade between the branches, needle textures at twice the resolution, and narrow pointed tops.
- Writing on bonnet, roof and boot was mirrored. Long lenses drew 7.4 M triangles, now limited. Real mirrors in the cockpit. Wiped, dusty windscreen.
- Play-through test with real key presses: 18 of 18 steps pass. Benchmark mode ran for 107 frames and wrote a full report.
- WebGPU re-tested off-screen with all of this, still and moving: no errors, same picture as WebGL2.
- Third blind review (round 4 against this): new preferred in 2 of 4 pairs (medium confidence), old in 1 (low), 1 undecided.

## Round 6: what the reviewer pointed at
- **The moving car was never smoothed.** The upscaler of three.js treats everything that travels with the camera as newly appeared and throws its
  history away, so car and cockpit had jagged edges and dotted panel gaps at any speed. The depth check now follows the car.
- **My upscaled test pictures were wrong.** three.js counts browser frames, and the screenshot script never let the browser tick, so "9 frames" were
  one or two. The pictures of rounds 3 to 5 therefore showed more jagged edges than the game has. Fixed in `shots.ts`.
- Dark backing behind panel gaps, wet road as a smooth film instead of glossy lumps, darker and greyer conifers, more contrast, tail lights with
  bright cores, lower dust. The picture settles quickly after a camera change. Exposure closes when looking into the sun.
- Fourth blind review (round 5 against round 6, both photographed with the corrected script): new preferred in all 4 pairs (1 high, 2 medium, 1 low).

## Round 7: cockpit, low sun, forest tone
- **The landscape seen through the windscreen had no motion data.** The glass overwrote it with the car's own motion, which left trails and black
  dots on trees and switched off motion blur in the cockpit. Glass no longer writes motion.
- The upscaler's fixed depth limits took a tree 100 m away and the sky behind it for one surface. They are now relative to distance.
- Needles, grass and gravel had the shine of smooth plastic, so a low sun turned everything white. New material with adjustable shine: mud now
  shows ruts and glinting puddles instead of a white sheet.
- Cabin: woven sleeves with creases, worn panels, settled dust, more light. Exposure looks at the road ahead, not at the sky above the camera.
- Sound: more energy between 600 and 2500 Hz. Outside now within about 1 dB of a real onboard clip in that range. One attempt weakened the boxer
  rumble, the test caught it, and the difference between the exhaust banks was restored.
- New check `tests/visual/smoothing.ts`: is the car as smooth at speed as when parked?
- Fifth blind review (round 6 against round 7): new preferred in 3 of 4 pairs (1 high, 2 medium), old in 1 (low: lime green branches).

## Round 8: colour and speed
- **Distant trees were drawn in storage order.** Calculated for eight places on the stage, the screen was shaded up to 15 times over, depending on
  the driving direction. Eight lists sorted by compass direction bring that to about 1.1 times. Terrain and sky are now drawn after what hides them.
- Greyer, more olive conifers, muted straw, cooler film look, calmer road patches. No red ghost trail behind the mud flaps any more.
- Sixth blind review (round 7 against round 8): new preferred in all 4 pairs (1 high, 2 medium-high, 1 low).
- New check `tests/visual/tour.ts`: twelve small pictures along the whole stage. No broken places found.

## Round 9: cockpit
- Sleeves with folds in the model instead of painted stripes, gloves with fingers and cuffs, display moved out from under the dash hood.
- Paler and brighter sky, duller blue, softer edges on puddles, a little more film grain.
- Seventh blind review (round 8 against round 9): new preferred for the cockpit (high), leaning new in the other three (low), which the reviewer
  called nearly identical.

## Round 10: hands, light
- Hands grip the rim, thumbs on top, fingers round the inside. Darker roll cage.
- Weaker, whiter sun through the mist, softer shadow edges, dappled light inside branches. Closer to the overcast light of the footage.
- **Both dash displays were upside down** since they were built. The 3 for third gear looks the same either way, which hid it.
- Eighth blind review (round 9 against round 10): new preferred in all 4 pairs (1 high for the cockpit, 1 low to medium, 2 low).

## Round 11: small faults named in every review
- **Speckle on the car's paint and a woven pattern on the road** came from the shadow filter of three.js. Its noise is fixed to the screen, and so is the
  car, so it never averaged out. New filter with six samples whose pattern turns every frame.
- Needles far away no longer merge into solid patches: the alpha cut-off varies per cell, fixed to the twig.
- Ninth blind review (round 10 against round 11): the display fix wins the cockpit (high). For scenery the old version leads in 2 pairs (low), 1 undecided:
  near branches had become too ragged. **Counted as the first round without a clear gain.**

## Round 12: undoing and tidying
- Needle cut-off softened. Strongly blurred parts of the picture read the plain image, which removes the woven pattern on the road behind the car.
  (A first theory, that the box around the car was too long, was tested and turned out wrong.)
- Darker wheel tracks with more sky sheen. A larger door mirror glass stuck out of its housing and was replaced by one with rounded corners and a frame.
- Tenth blind review (round 11 against round 12): "nearly identical", leaning new in 3 pairs (all low), 1 undecided. **Second round without a clear gain.**

## Round 13: the remarks all reviewers shared
- Darker cabin, fists instead of single fingers, olive instead of golden grass, light on the rear wing, darker mud flaps.
- Eleventh blind review (round 12 against round 13): no clear difference in 3 pairs (high confidence); new preferred in the cockpit (medium), but only
  because it repairs the door mirror broken in round 12. **Third round in a row without a clear gain, so the loop stops here.**
- Taken back in part after that review: the cabin was so dark that two wheel spokes disappeared.

## State at hand-over
- 28 of 28 automated tests, 18 of 18 steps of the play-through and the smoothing check pass. WebGPU and WebGL2 give the same picture without errors
  (WebGPU off-screen only).
- Measured here: 0-100 km/h 4.3 s, 100-0 km/h 54 m, 0.71 g cornering, 30 degree slide caught in 1.25 s. About 3.4 M triangles, 260-320 draw calls,
  1.3 GB graphics memory, 65 MB of assets.
- **Not measured: frame rate on a real graphics card.** `/?bench` writes `benchmark.json` for that.

### Still looks, sounds or feels fake
- Trees up close and against the sky: flat twigs, cut-out outlines. Named in every review.
- Cockpit: smooth tubes, simple hands, bare dash panels.
- Wet road in low sun: hard white glare, stones like clay. Dry road: chalky patches.
- Dust is made of flat pictures: no real volume, and it does not react to the car driving through it.
- No body damage, no broken parts. Trees do not move when hit. Spectators stand still.
- Sound is computed, not recorded. Its tone was compared with real clips by measurement only; nobody has listened to it yet. No co-driver voice.

### Could not be verified here
- 60 fps at 1080p, stutter, loading time and heat on the target PC. WebGPU drawing to a visible window.
- Flicker and trails in real motion: only single pictures and short frame series were examined.
- How the car feels. The drivers in the tests are programs. Real gamepads and vibration are untested.

## Feedback round 1, after the first real test drive
The player liked the engine, the gravel and the handling. To fix: bangs like a bucket, collisions that go "bonk", brakes slightly too weak.
- **The bucket was mostly not the exhaust.** The simulated stones against the floor rang at five fixed tones, about 15 times a second, and off the
  throttle were 11 dB louder than everything else together. Now short and dry. The gearbox knock had the same fault and rang louder than the engine.
- **Bangs** are layered from real gunshots with a forest echo, in three sizes. Pattern of a WRC car: one on most full-throttle gear changes, an irregular
  burst on lift-off, then crackles. The old pops had 20 % of their energy in one tone, the new ones 4 %, and the spectrum matches a real shotgun recording.
- **Collisions** know what was hit, how hard and on which side, and are layered from real crashes, wood, stones and gravel. A tree hit and a landing used to
  be 73-75 % one single tone, now 4-7 %. One crash makes one sound.
- The guess in the plan that bangs need 15 % of their energy above 4 kHz was wrong: real shots have 3-5 %. The real recordings became the yardstick.
- **Brakes:** they were limited by tyre grip, so more brake force would have done nothing. Tyres now bite while braking (packed gravel +18 %, loose +17 %).
  100-0 km/h: packed 54 to 46 m, loose 55 to 48 m. Cornering and acceleration are unchanged.
- The brake foot of the driving aid let go when the unloaded inner front wheel locked. It now weighs every wheel by its load and watches both axles.
  Braking at full steering: 0.57 to 0.74 g on packed, 0.53 to 0.64 g on loose gravel. That is 84 and 80 % of straight-line braking; the goal was 85 %.
  Pushing it further made the tail step out, so it stays there.
- The first version made the simulated keyboard player spin more often under braking. Brake balance moved from 66 to 70 % front; over eight extra paces it now
  needs 3 resets, exactly as many as before.

## Feedback round 2: walls, stage limit, sense of speed
- **The earth walls** came from one term in the ground formula. The road has a slight crown, so its height falls with the square of the distance from the middle.
  That was never limited to the road: 40 m out the ground lay 19 m too low, and there the drawing changed over to the natural hills. 88 % of the roadside had
  a step of more than 10 m. The tyres followed the low ground, the eyes saw the high one. My tests only looked at the road itself, so I never noticed.
- Now the crown ends with the road, and drawing and tyres use one rule everywhere. Between two legs of a hairpin the ground passes smoothly from one road height
  to the other. About 4,000 places where parts of the stage meet fit within 1 cm.
- About 20,000 trees that were buried in the walls stand on the hills again. Clearings are overgrown with grass, young trees and stumps. Plants reach 36 m instead
  of 15 m. The longest stretch without a tree went from 90 m to under 30 m.
- **Stage limit:** warning at 11 m from the road edge, fade and return at 15 m, +10 s. The same for shortcuts (more than 30 m gained), three seconds on the roof, and the
  R key. Split times include penalties. The simulated keyboard and gamepad players are never sent back.
- **Speed:** every strength is in `src/game/speedfeel.ts`. Zero up to 50 km/h, complete at 140. Compared with the version before: camera identical at 30 and 50 km/h,
  the picture rushes past 14 % faster at 100 and 28 % faster at 140 km/h. Engine and gravel sound are identical sample by sample.
- First try of the light trails looked like laser beams (too long, hard edges). Now soft, fading within 2.4 m, brighter under braking.
- Passing trees were first 20 dB too quiet to hear beside the engine. Measured and raised.
- Cost: 7 to 29 % more triangles than before, draw calls about the same. The real frame rate only shows on the player's PC.

## Feedback round 3: slides, controllers, sectors, flames, balance
- **Slides.** The player was right: with steering help "off" the car still countersteered, and a flick that swings a raw car to 40-80 degrees was caught at 20.
  Driving help is now five separate settings with three presets. "Off" is raw: the wheel follows the hands. "Slides" is new: half stick corners cleanly, full stick asks
  for a slide angle, and the hands build it up and hold it (37 degrees, steady to 2) while the car speeds up. The first tries spun the simulated keyboard player: the car swung
  back faster than hands can catch. Capping the turning speed fixed it. Keyboard and gamepad players now finish without a reset at every pace tried; the keyboard player
  is up to 7 s faster than with full help. "Off" is hard: a simulated skilled driver with 0.15 s reaction time needs two or three resets.
- **Wind.** I had measured plain level, which says little about broadband noise. Weighted like ears hear it, the wind in the cockpit at 140 km/h was louder than everything else
  together. Now 7 to 26 dB below, depending on speed, throttle and seat. Passing trees are about 14 dB quieter. The turbo is 10 dB louder outside.
- **Camera.** At 140 km/h the car's own roof hid 29 to more than 90 m of road; now 9 to 14 m. The camera rises with speed and no longer sinks on climbs. The picture rushes past 12 %
  slower than in round 2 at that speed, still 12 % faster than without effects.
- **Revving after the finish:** the car was braked to a stop, then the held brake selected reverse and became the throttle. After the finish the car now steers and stops by
  itself and idles, whatever is held down.
- **Controllers** of every make use the same places; the menu shows a drawing for each and can be used with a controller. Tested with made-up devices only, no real one was connected.
- **Sectors:** four, with the best run stored in the browser. Best times from the version before are kept as total times.
- **Exhaust flames** follow the same events as the bangs. The smoothing over frames would have swallowed them, so their pixels are marked as new and shown at full strength.

## Feedback round 4: grip, engine, turbo, trees, rev counter, fast stage
- **"Like driving on ice"** had three causes, measured with a controller and every aid off. Tyres only gripped fully at 14 degrees of slip. Full stick turned the wheels
  36 degrees, so two thirds of its travel only scraped. Full brake locked the front wheels, and the path turned 1 degree in a second.
- Now: 30 % more grip, best at 8.5 degrees, reaction almost twice as quick, brakes matched to the grip, and an even stick. At 80 km/h full stick turns 21 instead of
  16 degrees per second, 0.6 g comes after 0.13 instead of 0.28 s, 100-0 takes about 38 instead of 46 m.
- More grip brought two new problems. The raw car swung out by itself under power: more grip at the rear and an even torque split fixed it. And it rolled over in
  ditches, because the tyre model held with 5 g on a hard landing. Gravel now shears off under extreme load, soil beside the road is soft, the car is 6 cm lower.
  There is also a hold against tipping beyond 17 degrees of roll. That last one is not physics, it is there to keep the game friendly.
- A simulated driver with human reactions and no aids gets round the first stage without a reset, 211 s instead of 274 s with three. One who never countersteers lost the
  car 43 times with the new grip alone, 20 times after the balance work, and not at all with the even stick and the final brakes.
- **Engine:** was 293-326 hp from 3500 to 6500 rpm, so the gear did not matter. Now about 80 hp at 2500, 350 from 4500 to 6000, 255 at 7000.
- **Turbo:** the whistle used to fall above 4500 rpm. In a recording of a real Impreza WRX (Freesound 273334, CC0, used for measuring only) it runs from 5.5 to 17 kHz and winds
  down with a time constant of 0.46 s. The game's follows the same law, one step lower so it stays pleasant.
- **Small trees** within 8 m of the road break. Found on the way: exactly on a grid line the search for nearby trees skipped a cell, for the big ones as well. Fixed.
- **Second stage** Långåsen: 5.6 km, average about 140 km/h for a quick simulated driver, over 200 at the top. The first attempts let the hills decide how far a car flies (37 to 74 m). Now the
  road is a straight even slope through every jump. Big ones: 49-62 m, landings up to 7 g.
- On the fast stage the simulated keyboard player steered itself off the edge of the jumps. A held key now winds the steering on more slowly above 100 km/h. Twenty-four
  keyboard drives over both stages and all paces: no reset.
- Drawing load against round 2: 4 to 11 % more triangles at three fixed places.
- The stage of the first rounds is unchanged, byte for byte.

## Feedback round 5: pedals, engine off throttle, crashes, home screen, music
- **Pedals:** browsers call a trigger "pressed" from about 12 % on, and the game took that for 100 %. Now it reads the way itself. Half a pedal used to give 77 % of the
  pull, now 50. Two things leaned on the old curve and got weaker without notice: idle control and the throttle blip on a downshift, which keeps the front wheels
  turning under hard braking. A test for braking in a corner showed it.
- **Engine off the throttle** was 22 dB below full throttle, close to silent. In a recording of a real rally-type car it falls by 2 to 4 dB while the revs drop. Now 6 to 8.
- **Crashes:** the old clips were mono, half of them from old tape, without bass, and every big one contained the same two hits. 123 new clips from 84 CC0 recordings. Each
  crash is a blow, then damage, then what falls down. Groaning and buckling metal is partly put together from small pieces, no free recording was good enough.
- **Home screen:** a garage modelled from scanned CC0 models, its light computed beforehand in two groups. First try of the light: the floor came out black, because it faced
  downwards. A flat stand-in for the light showed that before hours of computing were wasted.
- **Stages** now change without reloading the page: all of them are written into the same maps. The picture stands still during a pause, which also rests the graphics card.
- **Music:** ten songs under CC0 or CC BY 4.0. Seven were dropped because page, file or album contradicted each other about the licence.
- **For a public site:** one invented sponsor name turned out to be a real tyre brand and was replaced. The screen font had never been shipped, everybody saw a stand-in.


## Feedback round 6: mountains, three cars, night, ghost, new look
- **Distorted sound at top speed** had two causes. The limiter worked up to 100 % of the time and pulled everything down in jumps, and the music ran through the same curve
  that rounds off crashes. Now there is headroom at every speed, the limiter looks 4 ms ahead, and the music joins in behind the curve. Sliding gravel was up to 8 dB louder
  than the engine in the cockpit at 210 km/h, now it is at least 3 dB below it.
- **Vibration** was two values with wheel slip capped at half. Now it is a sum of separate effects, stronger, and adjustable to 150 %.
- **Finish:** at the line the driver lets go, time slows to a fifth, one of eleven cameras takes over and a song starts at its hardest moment. The picture freezes behind the result.
- **Mountain stages:** the mountain is shaped around the road, not the other way round. First attempts put a flat slope across the hairpins and left seams between two legs of
  the road. The map that says where the ice lies is the same for the tyres and for the picture.
- **Snow banks** began as solid ground. A simulated driver of number 6 went up one like a ramp and tipped over, and at a lower speed it hung on top with its driven wheel in the
  air. Found because the tool for the medal times never came back. Now wheels sink in, and the flank holds the car and gives it back to the road.
- **Horizon:** mountains drawn from noise looked like a curtain. Now a landscape 64 km wide is carved by simulated gullies and seen once all the way round, a picture of 0.3 MB.
- **Three cars** share all code. What differs is data: engine, driven wheels, springs, weight, voice, body. Number 17 is guarded by a test that compares it with its own numbers from before.
- **Two straight fours** sounded alike at first. Number 30 now has its pipes in unequal pairs and roars from open throttles, number 6 has four equal short ones. Their level at
  the first order differs by more than 12 dB.
- **Backwards** is a turned view on the same ground, so nothing is stored twice.
- **Recording:** 20 samples a second as second differences, squeezed by the browser: about 90 kB for four minutes. The replay stays within 10 cm.
- **Night:** by the book, lamps 72 cm above the road only graze it and leave it black beside glaring grass. Their light now arrives a little more from above than it really does.
- **Look:** slanted letters, amber slabs and paint splashes are gone. Black, concrete, one thin neon tube in the colour of the car, and a sprayed name.
- **Medal times** are now driven by the simulated player for every car and both ways, 72 drives. For number 17 forwards on the two old stages they came out exactly as before.
- **Car park** in place of the garage. Its light is computed in six groups and stored as brightness only, so one set of pictures serves the neon of every car. All graffiti is
  painted by code, without a font. Fewer files (10 instead of 14 MB), less graphics memory and as many draw calls as the garage.
- **Automatic gearbox:** with the throttle coming and going in pulses, 30 and 6 shifted twice a second. Seen in a picture of the engine sound, not while driving. They now hold a
  gear for 1.3 s unless the engine really asks for another. Number 17 still shifts as before, because it was promised to stay as it is.
- **Number 6 had "a propeller at high speed" beside it.** That was the whine of its gears, 7 to 9 dB louder than in the other cars. Their pitch follows the road, so it climbed through every
  gear change. Now as quiet as the others, with a test.
- **Drawing load** against round 5: forest the same (3.30 instead of 3.29 M triangles), mountains about half of that (1.6 to 1.8 M). Graphics memory for textures 1.31 GB in the forest
  (was 1.26), 1.42 on the mountains, about 0.3 GB less at night.
- **No recordings** of the two new engines were found that may be used, not even for measuring. They are built from theory: firing order, pipe lengths, revs.


## Feedback round 7: driving feel, tuning, living roadside, sharper picture, twelve cars
- **The benchmark never measured the graphics card.** three.js had removed the call it used and returned nothing. It now times whole pictures and single passes, then leaves out one
  part of the picture after the other.
- **What the player's PC showed** (RTX 3060 Ti, Ryzen, two screens): the processor needs 8.6 ms per picture and sets the pace. The graphics card is as fast at half the resolution.
  And the picture was enlarged twice on the 1440p screen, from 1478 pixels to 1920 by the game and to 2560 by the browser: a third of the pixels. So: fewer draw calls first, then
  real resolution.
- **Engine at the start line:** the limiter dropped every ignition, which left the engine 11 dB below the shots from the exhaust. Now it drops about every second one and is 16 dB above them.
- **Launch revs did not matter at first,** because the automatic clutch waited for good revs whatever the driver did. Now it closes at once, and wheels that spin far too fast dig in.
- **Engine braking** is about twice as strong off the throttle. The automatic uses it: from 120 km/h at 40 % pedal the car stops 17 m sooner. It gives way before the driven wheels lock.
- **Number 17's automatic** keeps its gear longer, like the others. Its frantic shifting had worked like a hidden traction control, so it slides more on full throttle than before.
- **Number 30 on ice** got into trouble at three of four speeds in a simulated descent, also before this round. The help now catches its tail earlier and brings the throttle in with care.
- **Gear change:** the old sound was three low tones, a bonk. Now two clicks from recordings of a real gear lever and of rifle bolts, at the moments when lever and gear really move.
- **Menus:** left and right changed values and up and down never left their column, so half of the options could not be reached with a controller. A test now walks to every button.
- **Tuning:** the figures beside the sliders are measured, not made up. A worker drives the car round a test track after every change, which takes about a second.
- **Car change:** every car brought about 40 materials, and the browser translated them anew each time while the picture stood still. Now all cars share three materials that read their
  colours from a table, and wheels, hands and steering wheel are moved by the graphics card. On the test machine the longest standstill fell from 4 to 10 seconds to that of an ordinary
  picture. The files shrank from 9.6 to 2 MB, are unpacked beside the game, and the cars next to the chosen one are fetched ahead. Draw calls in the car park: 46 instead of 218.
- **Lost dirt:** after the change the cars were spotless. They had been made before the noise picture that shapes the dirt. Only the comparison with the old pictures showed it.
- **The car under trees** now really gets darker. The value that should do it had no effect in three.js, found by the audit.
- **Car change, second try:** it still took seconds on the player's computer. The cause was not the car but the queue: everything a new car needs went to the card in one lump. Now it is handed
  over in portions between pictures, small lists first, and the neon signs of all makers are ready from the start. A loading sign shows when something is still on its way.
- **Vibration** follows the revs now: almost nothing when rolling, strong in the top tenth, hardest on landings, and growing with the angle of a slide.
- **Music:** thirteen hard techno songs came in, the slow driving songs went out. One was dropped again because its origin could not be proved. A slider makes the music louder while driving only.
- **Roadside:** closed junctions with marshals, barriers and side roads, signs, billboards of the makers, parked cars, tents, arches over start and finish with a clock that counts down. Spectators
  stand where people would stand: outside of corners, behind tapes, at junctions. They turn their heads after the car, cheer, film and step back. Everybody can be switched off.
- **Groups:** the first balance had group S only 1 % ahead of X, because the simulated driver did not use its grip. Now the four cars of each group are within 1.0, 0.7 and 0.5 % over all eight
  ways, with about 3.5 % between the groups. 96 drives, everybody home.
- **Nine new cars** from four makers, each built by script like the first three. What went wrong most often: roofs that folded over at the pillars, tyres through the wings at full bump, lamp boxes
  in the driver's view, crews that all wore the blue of number 17 because shared colours won over a car's own.
- **Audit** of the whole game: [docs/audit.md](docs/audit.md), with what was measured, what studios do, plan, review, results and what was left out. Main memory on a stage 624 to 187 MB.
- **A check that proved nothing:** sending all passes of a picture together gave equal pictures at the first try, because in those pictures nothing had been collected yet. The direct
  comparison then showed 14 to 32 % wrong values. Reason and cure are in the audit; the comparison is now a script.
- **Balance runs with the wrong pace** looked like two cars that could not stay on the road. The pace had been typed as 1 instead of 0.93.
- **Not measured:** the game on a real graphics card since the changes. That needs a new benchmark from the player's computer.


## Feedback round 9: a ghost of the car, calmer vibration, less ice, three roads, three American cars
- **A second car on the screen** at certain angles was the shade in the corners between things. Its pattern counted in its own half-size pixels, which only fits as long as the game draws in
  full size. As soon as the resolution went down to hold the speed, the shade of the car lay a hand's width up and to the left of it, and looked like a reflection.
- **Vibration by revs** starts at half of the scale and grows steeply: 8 % of it at three quarters of the scale, 36 % at nine tenths, all of it only at the very top.
- **Ice** covered 38 and 27 % of the two mountain roads, and more than half of their corners. Now four cars drive the dry road both ways first, and ice lies only on straights where none of them brakes: 16 and 12 small patches, half a per cent of the
  road, never on the way into a corner. The first version kept only 18 m away from corners and left a third of the patches in braking zones. A reviewer drove it and noticed, the test had not.
- **Kazemori Pass** after Mount Haruna: down all the way, 43 corners, five hairpins in a row, rails wherever the ground falls away, concrete gutters under the slope, convex mirrors, black arcs of rubber.
- **Xerolithia** after the Acropolis Rally: broken stone that holds little and brakes a lot, washboard before the corners, rock faces and dry-stone walls, 29 jumps and crests.
- **Midvinter** after Värmland: under five metres of packed snow between banks one can lean on. Its first version was, metre for metre, the road of the first stage with other hills: the search for a road does
  not look at the hills. Nobody had compared them; now a test does.
- **Wheels lost the road for a moment**, on every stage since the first: exactly half way between two metres the search for the nearest place went back and forth between them and mixed the two answers. 21 of
  94,000 look-ups on one run through the forest were a metre off, with phantom steps of up to 30 cm. The drawn road samples exactly there, so its surface was rougher than meant. Found because a white line
  on tarmac looked wavy. The two recorded runs that guard the physics of number 17 were recorded anew for this.
- **The crown of the road** changed in one step as soon as a corner began to lean, 2 to 5 cm under the wheels. Smooth now on the mountain and on the new roads. The two forest stages keep it: on gravel it is
  lost among the stones, and their physics were to stay as they are.
- **Trees of the new lands** are grown by a script into the places the forest has on the graphics card: other pictures and shapes, no more room. At first their cards were half empty, and leaves cost 2.4
  times as many pixels as in the forest. Cut to the twig they cost a third less, and look the same.
- **Harlan** of Bethel Forge, Ohio: a V6, a V8 with a cross-plane crank and one with a flat one, all driven at the rear. In the sound the two V8s differ only by which side fires when, and that is all it takes.
- **After the ice had gone** the two front-drive cars were 2 % behind their group, because ice had been their strength. A little more grip brought them back; all fifteen are within 1 % again on all seven stages.
- **Skies of lands one has left**, and shapes of trees, roads and walls of stages before, stayed in memory for good. Now they are let go of.
- **Five rounds with a strict critic.** Another run of the same AI, which had not seen my opinion, graded pictures of the new roads against photographs. The first verdict was 45 to 56 of 100, the last 66 to 70, where the old forest gets 70 and the old mountain 58. The first was right: snowy Alps on the
  horizon of Japan and Greece, ferns that turned black 25 m away, snow on the undersides of branches, Greek rock standing like planks, a winter without a shadow. Each of these had a cause of one or two lines, and none of
  the cures costs anything to draw: horizons of their own, thinner birches, beds of stone that lie, a sun three times as strong under a flat sky, woods that close above the pass.
- **Places** beside the new roads, found by a search over the ground: red homesteads in the snow, a chapel, shrines and a goat fold, a tea house with vending machines and a gate to a shrine in the forest.
- **Pictures for judging** are better taken with WebGPU, although it is slow without a graphics card. The way through WebGL shows steps in the shade on the car that the other one does not have.
- **Not measured:** the game on a real graphics card and with a real controller. The vibration was only checked as numbers.


## Graphics that fit the computer
- **What was asked:** look at the hardware, measure it, keep the pace while driving without anybody noticing, and give players control over everything, without taking anything from the picture there was.
- **High and Ultra are untouched:** 106 to 108 dB alike on four places, same draw commands, same triangles. Above them there is now Extreme, below them real savings: Low asks for 42 % of the work.
- **Automatic** measures three times: the car park behind the title, the road behind the first loading screen, and every drive. The benchmark can be run from the page at any time.
- **Adaptive graphics** gives way in a fixed order (a little resolution, an even slower beat, far detail, the rest of the resolution) and takes it back the other way round. It only changes numbers, so nothing is translated or loaded while driving.
- **By hand stays by hand.** 46 settings on six pages, with a mark on what the player has set, what it costs, and the road behind the page while a run is paused.
- **A second reader** found twelve mistakes in the first version, five of them serious. All are mended, see docs/graphics.md.
- **Not measured:** any of it on a real graphics card.
- **Trees without needles at night:** on WebGPU the near spruces and larches stood there as bare trunks in every landscape, because their material had one parcel too many for the card. Found by a complaint in the log, now with a test that counts.

## Feedback round 10: tarmac, a cool exhaust, a box on the loading screen
- **"Rally cars are very slidey on tarmac"** had two causes, and tyres were only one of them. The hands of the driving help gave the front wheels 18 degrees of extra lock at full stick, wherever the car was. On gravel that does no
  harm. On tarmac the tyre is best at 7 degrees, so at full stick it stood at three times that and ploughed on. Now a full stick asks for just past the best angle, and half a stick is half a corner, with "Full" and with "Slides". With the same rally tyres, the front wheels
  of a simulated player on Kazemori slide during 0 instead of 4 to 11 % of the corners. On loose ground nothing has changed, number to number.
- **Street tyres** hold a quarter more on tarmac, answer in two thirds of the way and let go little by little. On gravel and snow they hold a fifth to two fifths less. The first version tipped five cars over: with that much grip a light, tall
  car lifts its inner wheels before it slides. Their rubber now gains less from load, measured against the car's own weight, its height and how far it leans, and all fifteen slide first, whatever the stick or the workshop does. That is a test.
- **A setup for each kind of road.** The game picks tyres and setup for the road, the player may think otherwise, and both choices are kept side by side. Who had chosen the tarmac setup for all roads finds it on the tarmac roads now,
  not under street tyres in the gravel. Route des Neiges stays with rally tyres: timed with four cars both ways, street tyres win below and lose more in the snow above, about 4 % over the whole stage. Only number 52 comes out even.
- All fifteen cars are 9 to 15 % faster on both tarmac stages, number 52, which used to spin there, even more, and they are still within 1 % of each other in their groups over all stages. Medal times there were driven anew, about 20 s shorter. Medals won before stay: every run now remembers its tyres, and one that does not is judged by the old times.
- The simulated drivers had to learn the new tyres: they turned in as early as for gravel and hit the inner rail.
- **The exhaust** began to glow after 4 s in first gear and then shone for 41 to 99 % of a run, mostly more than 75. Measured over 16 drives it now stays dark in ordinary ones, shows a dull red at the end of a long climb at gold pace, and a clear glow only after half a minute flat out.
- **The empty box** that sometimes stood on the loading screen was the light that passes between two screens. It shared the class `go` with the Start button, took over its frame and its padding, and shrank to 112 pixels. It
  flashed by at every change of screen; while a stage loaded it stood still. It is a light across the whole screen again, and none passes before loading.
- **A second reader** of the same AI found twelve mistakes in the first version of all this: a raised car could still tip over, "Slides" ploughed on as before, one car started worse on street tyres because its engine drowned, the test track of the workshop stayed on the ground of the stage before. All are mended, most of them with a test.
- **Hairpins with the keyboard.** Every check above was driven with a simulated controller. With simulated keys Kazemori was bad before and a little worse now: a key let go straightened the car in a fifth of a second, and a tap of full throttle added 15 km/h. In a hairpin on tarmac
  the steering now winds on, off and back equally fast, and the foot gives as much throttle as the bend leaves over (not with "Slides" or without help). Driven in pieces of 150 m, number 17 goes wrong on 3 % of them, before all this on 8. The whole pass takes 222 to 308 s instead of 354 to more than 420, one run of eight 408. On the six tarmac roads that came with the championship it goes wrong on 2 % of the pieces instead of 7. It costs up to 8 % of time on pieces that went well before. Times with a controller are the same to the hundredth, so medals and rivals stand.
- **A freeze** as old as the controls themselves turned up on the way: whoever stood against a rail with the wheels still spinning fast in second gear and braked made the gearbox refuse a lower gear, and the game asked again for ever. It asks once a step now.
- **"The trees constantly flicker and change colour"** on the mountain. Models and the flat pictures that stand for them further away took the light differently, up to 1.7 times on the pass; shadows jumped along every nine metres; and trees changed their shape and their side at once.
  All of that now glides or passes over pixel by pixel. What is left on the drive is what trees show that never change at all: they pass behind each other and are finer than a pixel. It costs 4 to 5.5 % of a picture on the software card. Figures, and what remains, in `docs/performance.md`, chapter 9.

## A championship, twenty-one roads, menus around both
- **What was asked:** three to four stages in every country, a career like that of DiRT Rally (one maker, one class, weekends, points, three difficulties, as many teams as makers with four drivers each), single races alone or against others, and menus to match. The rules are in docs/career.md.
- **Roads:** 21 new ones from the generators that were there, each with a plan of its own: a mill road of corners, an airstrip, ten jumps in a row, eleven hairpins, a road from snow down to dry tarmac, one above the trees. The seven old ones are the same to the byte.
  A road is thrown away if the ground has a seam above 5 cm. The first mill road had 7, its third successor has 2. Two of the fast roads took only two minutes and got another kilometre each.
- **Rivals cost nothing while driving.** Their times come from 840 drives of all cars over all roads in the real physics, the medals, and what kind of driver somebody is. They never react to the player.
- **Whole seasons were simulated to set the difficulty.** The first version had one driver win 28 of 40 championships and one maker 39. Now four drivers share the titles. "Hard" began at 4 % under gold; the simulated driver showed that 7 to 8 % is possible, so it now asks for 5.
- **Menus:** three slabs instead of a list of seven lines, a calendar like a row of door plates, tables with all twenty names on one screen. Everything works with keys, controller and mouse, and a test presses its way to every button on three window sizes.
- **Mistakes found on the way:** from the calendar "back" led to the result of the last stage instead of the main menu; the car was fetched twice on the way back to the car park; the benchmark was a free way out of a stage; who gave up was told how far it was to bronze.
- **Who drives the new roads:** all fifteen cars both ways at the pace the medals are made for, and a simulated player with a controller, who gets round all 21 forwards without a single return. The one with a keyboard leaves the tarmac passes now and then on street tyres,
  on the old Kazemori Pass more often than on any new one.
- **What the new roads cost to draw:** counted at twelve places on all 28. Draw commands are the same (at most 249, before 248). In triangles the forest and snow roads lie where the old ones lay. Two Greek roads and the two downhill passes in Japan have about 15 % more on average, at 40 places no more at the worst one.
  Gorges Bleues had 12 % too many until its forest ended lower on the mountain.
- **A second reader** found eleven mistakes, among them: the pause on the start line threatened a price that was never charged, "The other way" could load another road, a stage that was given up went on being drawn behind the result. All are mended.
- **Not measured:** whether the times of the three difficulties fit real players. They rest on the simulated one. The pace of each is one line in `LEVELS` (src/game/career/field.ts). Nor has any of this run on a real graphics card.

## Accounts, saves that follow the player, leaderboards
- **What was asked:** Postgres behind the game, a plain login with name and password, everything that was kept in the browser kept for the player, and leaderboards for every road, direction and car, marked with day or night and default or own tune. How it works is in docs/accounts.md.
- **The browser stays the first place.** The game reads and writes what it always did and never waits for a connection. A part of the save that has changed is sent when nobody is driving, and two browsers that both went on are put together instead of one winning.
- **The server reads the time out of the recording**, not out of a number the browser claims. That stops made-up times and broken runs, not somebody who forges a whole recording. For that the server would have to drive the run again.
- **Graphics settings do not travel.** They fit a computer, not a player.
- **Mistakes found on the way:** two browsers that had never met both held the standard settings, and those won against a choice made in the other one; from the result of a stage the login led back to that result, with the stage already gone; the table on the result sheet ran out of the bottom of the screen.
- **A second reader** of the same AI found some twenty mistakes. The worst: a login whose line broke at the wrong moment wrote a guest's championship over the one in the account, an older tab deleted what a newer one had saved, and a database connection lost during an upload ended the whole server. A login now changes the player in one step or not at all, and these cases are tests.
- **Left as it is:** if the clock of a computer is ahead, a run that has to be sent twice can stand twice among the laps. On the leaderboard everybody counts once anyway.

## Ready for the first players
- **What was asked:** put the game online for a few people without paying for it, find what stands in the way, and mend it. Where it runs and how to put it there is in docs/hosting.md.
- **Three hosts, one address.** The files go to Cloudflare, because a first visit loads 80 MB and nobody else gives that away without a limit. The API needs a real processor for passwords and recordings and runs on Render, the database on Neon. A worker of thirty lines joins them, so the cookie and the rule against foreign pages stay as they were.
- **Behind that worker every player had the same address.** Fifty wrong passwords of one would have locked out all for a quarter of an hour. The worker now passes the visitor's address on, and a shared word proves that it is the worker who says so.
- **A free server sleeps, and takes a minute to get up.** The game gave up after 20 seconds, and a registration that did get through was then called taken. It now knocks as soon as the page opens, waits 75 seconds, says what it waits for, and recognises its own registration.
- **What a first visitor met:** a phone loaded the whole game and then stood at a start line without pedals. A slow line showed black. A file that broke off, one of about sixty, ended in a reload. Ctrl was gear down and W the throttle, which together close the tab. An error in the picture loop froze the game without a word. After an update an open game asked for files that were gone and blamed the connection. Nobody said which keys to press. All of that is mended, and `tests/visual/boot.ts` plays most of it.
- **What can be stored** had no sensible limit: one account could have filled the free database in minutes. Each part of a save has its own limit now.
- **Songs start in their middle at the finish**, and for that a browser asks for parts of a file. Cloudflare's own tools answer with the whole one, so the worker cuts it.
- **Left as it is:** a phone without a controller cannot play. Loading the page again in the middle of a championship stage is still a free fresh start. A forged recording can still get onto the leaderboard, as before.
- **Not measured:** Safari, a real graphics card, and the three hosts themselves, which need the accounts of whoever runs the game. The setup was rehearsed on one computer with Cloudflare's local tools, and Firefox loads and drives a stage there without an error.
