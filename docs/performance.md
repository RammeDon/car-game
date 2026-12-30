# Lighter game, better picture: round 8

Two jobs, one after the other. First make the game cost as little as possible without a visible loss and without touching the physics. Then raise the picture as far as it goes without giving that back.
How it was measured, what was planned, what came out, and how it was graded.

## 1. How it is measured

There is no graphics card on the machine this was made on, so nothing here claims milliseconds on a real one. What can be measured honestly:

| Measure | What it says | Tool |
|---|---|---|
| Triangles, copies, draw commands, texture reads per pixel | Exact, the same on every card | `tests/visual/passes.ts`, the shaders themselves |
| Time of every pass on the software card (WebGPU on the processor) | How much arithmetic and reading a pass asks for. Good for comparing before with after, says nothing about pictures per second | `tests/visual/passes.ts` |
| Memory asked of the graphics card, by kind | Exact | `tests/visual/weight.ts` |
| Script time and rubbish made per picture | Real, on this processor | `tests/visual/hitches.ts` |
| Processor time of the sound | Real, on this processor | `tests/audio/cost.ts` |
| Difference between two pictures | Real | `tests/visual/twins.ts` |

The benchmark in the game (`?bench`) on the player's computer has the last word.

## 2. What was found

The earlier audit (`audit.md`) had already taken care of the number of draw commands and of main memory. A closer look with new tools showed where the work still went:

| Found | How |
|---|---|
| All 92,000 distant trees went through the graphics card for every picture, also those behind the camera: two thirds of all work on corners | Pictures of 64 x 36 pixels, one part left out at a time |
| Their cards are rectangles, but a tree fills 8 to 27 % of its rectangle. The rest still ran the whole shader | Outline of the pictures measured |
| The car is 361,000 triangles from any distance, and its shadow another 288,000 for a map that shows nothing finer than 7 mm | Counted |
| The picture for the three mirrors cost as much as the whole view through the windscreen. The glasses can show a fifth of it | Points of the glasses of all twelve cars looked up in the picture |
| The page around the game (clock, dial, bars) took as much of the processor as drawing the scene: 3.4 ms per picture on this machine, never measured before because it does not count as script. Part of it is painting that a real graphics card would do | `tests/visual/page.ts` |
| The smoothing read the same nine depths twice, the motion blur looked up the speed for each of its samples, two passes kept a depth buffer nobody used | The generated shaders |
| Every material got its own copy of camera, light and time: 166 writes to the graphics card per picture | Writes counted |
| At night the lamps' shadow map drew 550,000 triangles of trees per picture, also those the lamps do not reach | Counted |
| The car's sound was worked out in full while nobody could hear it | `tests/audio/cost.ts` |
| Unpacked pictures stayed in the browser's memory after they had been handed over, about half a gigabyte by their sizes (worked out, not measured) | Reading |

## 3. Plan and sheet for the grade

Areas and points were set down before the work. They are a judgement, not a measurement: how much an area can matter for how light the game is, on strong and weak machines together.

| | Area | Points |
|---|---|---|
| A | Corners and triangles: what is out of view, too fine for its distance, or drawn for shadows only | 22 |
| B | Pixels: reads and arithmetic in the materials | 22 |
| C | Post chain | 16 |
| D | Memory and traffic of the graphics card | 16 |
| E | Processor: scripts, page, garbage | 12 |
| F | Sound | 6 |
| G | Evenness: work that comes in lumps | 6 |

Rules from the start: no visible loss, nothing in the physics may change (the tests for that compare to the last digit), and what brings no measurable gain is taken out again. What counts as no visible loss was only put into numbers on the way, after the first pictures had been compared: matched pictures at least 36 dB alike, brightness within one step of 255.

## 4. What was done

**A. Corners and triangles**
- Distant trees lie in cells. Eight lists, one per direction, name only the cells in view, front to back, with one command per run of neighbours (`cells.ts`). Meadows beside the road the same way.
- Every distant tree is cut out along its own outline, so the empty corners of its picture are no longer looked up. The outlines are measured from the pictures (`tools/assets/hulls.py`).
- Simpler shapes for cars, trees and plants. They are only lists of triangles over the points that are there already, so they cost half a megabyte per car and nothing to switch (`tools/car/lod.ts`, `tools/assets/levels.ts`). Which one is shown follows from its size on the screen; a surface moves by less than a pixel.
- Shadow maps get shapes of their own, and are drawn again after 9 m instead of 7. At night only trees the lamps can reach throw a shadow.
- Pebbles: the processor names the cells in view, a quarter of them.

**B. Pixels**
- Matt things (needles, grass, earth, bark: most of the picture) have a light model of their own, without what only polished surfaces need. Light of the sky comes from nine numbers instead of two looks into a picture.
- Shadow maps: one turn of the pattern for all samples, only the map that counts, none for what faces away from the sun. Trees beyond the fine map ask once per corner.
- Relief beyond some 40 m (further through a long lens) fades into its own average instead of being looked up.
- Motion, air, backlight and the soft light of the sky on leaves are worked out at the corners. The normal is no longer turned into the camera's space and back.

**C. Post chain**
- Own sum in the smoothing: the depths around a pixel are read once, and the speed of each pixel travels in the fourth channel, so the motion blur need not look it up for each of its samples.
- Contact shade reads four values at once; sunbeams walk along the ray only where they can be seen; passes nobody needs are taken out, not turned to zero.

**D. Memory and traffic**
- Colour pictures are packed on the graphics card, by the graphics card (BC7, `press.ts`): a quarter of the memory, while the download stays webp.
- Colours of the scene in 32 bits instead of 64, motion in 32 instead of 64, the sky in 32 instead of 128 bits per point, shadow maps in 16 bits.
- Mirrors: only the part of their picture that the glasses can show.
- What has been handed over is let go of. While driving, the car park exists only as its files.

**E. Processor**
- One buffer for camera, light and time, shared by all materials: 166 writes per picture became 81 (`onebuffer.ts`).
- Instruments: text at 30 Hz, everything that never changes on a sheet of its own, glow painted once instead of blurred anew for each picture.
- Lists of dust, leaves and sparks change in place, no rubbish. A resting menu draws 30 to 40 pictures a second.

**F. Sound**
- The engine sleeps when nobody can hear it. Crowds that are out of earshot, music at volume 0 and a hidden tab cost nothing. Sound cards above 48 kHz no longer double the work.

**G. Evenness**
- The pictures of the ground are unpacked and put together in a worker. Cars and paint come onto the card in slices. Packing gives way to pictures in between.

## 5. What came out

Before is the branch `develop` as it was, after is the game as it is now, **with the better picture of the second round already in it**.

Time of a whole picture on the software card at 1280 x 720, both versions measured one right after the other. Only the ratio means something:

| Place | Before | After | |
|---|---|---|---|
| Forest, behind the car | 13,567 | 8,631 | 36 % less |
| Forest, from the driver's seat with mirrors | 21,249 | 11,675 | 45 % less |
| Forest at night | 15,626 | 9,722 | 38 % less |
| Mountain road | 6,469 | 4,717 | 27 % less |
| Mountain in the snow | 6,230 | 4,772 | 23 % less |

One measurement each, and this machine is not always equally fast: a few per cent either way mean nothing. In a small window the gain is larger, because corners count for more there.

| | Before | After |
|---|---|---|
| Memory asked of the graphics card, forest | 1,368 MB | 830 MB |
| The same, mountain | 1,611 MB | 945 MB |
| The same, car park | 303 MB | 203 MB |
| Triangles per picture, forest / cockpit / night | 2.74 / 2.76 / 3.37 million | 1.88 / 2.10 / 2.30 million |
| Writes to the graphics card per picture | 166 | 81 |
| Bind groups, vertex buffers and pipelines set per picture | 93, 165, 50 | 54, 122, 42 |
| Draw commands per picture | 130 to 170 | 190 to 240 |
| Script time per picture on this machine, middle of two runs in turns | 2.8 and 3.0 ms | 2.6 and 2.6 ms |
| The page around the picture, with clock and dial | 7.3 ms | 5.5 to 6.2 ms |
| Sound while nobody can hear the engine | 4 % of a core | 0.2 % |

Two of these are less than one would wish, and should be said:
- **Script time has gained little.** About a tenth in the last runs, nothing at all in one before them. What was saved on lists and buffers partly went into choosing cells and levels, which spares the card. The rest is spread over dozens of small steps inside three.js and the ground under the tyres, which must stay the same to the last digit. Where the processor is the limit, as in the player's first benchmark, the pictures per second will rise by less than the first table suggests.
- **There are more draw commands**, because only what is in view is named and shapes come in levels. They are the cheapest of the calls listed; all calls together are fewer than before.

The memory was measured with packing switched on (`?press`), as on a real card. Cards that cannot read packed pictures keep more. How much is downloaded is not compared here: part of it now arrives in workers, where the tool does not count it. The files for cars grew by about half a megabyte each.

Pictures of twelve places before and after the first round: 36.4 to 48.7 dB alike, no place brighter or darker by more than one step of 255. The physics were not touched: the tests that compare whole drives to the last digit pass.

## 6. What was left out, and why

| | Why |
|---|---|
| Relief maps of the ground and light maps of the car park packed | Three things that have nothing to do with each other share a picture; packed they come out at 28 to 32 dB |
| Hiding trees behind hills before they are drawn | Needs a depth picture read back or commands written by the card, which browsers do not let through yet. The hidden ones already cost only their corners |
| Recorded bundles of commands | The lists change with every picture, and three.js would still walk through every object |
| Faster lookups of the ground under the tyres | Tried by unrolling the noise functions: no gain. A table would change the physics |
| Cutting into three.js to skip its checks per object | Perhaps 0.2 ms here, and a trap with every update |

### Grade

| | Area | Points | Given | What is missing |
|---|---|---|---|---|
| A | Corners and triangles | 22 | 21 | Trees hidden behind hills |
| B | Pixels | 22 | 21.5 | The car keeps the full light model, on purpose |
| C | Post chain | 16 | 15.5 | |
| D | Memory and traffic | 16 | 15 | Relief maps of the ground, now the largest picture on the card |
| E | Processor | 12 | 10.5 | See above: three.js and the ground under the tyres |
| F | Sound | 6 | 6 | |
| G | Evenness | 6 | 5.5 | What cars mirror is still worked out in one go while loading |
| | **Sum** | **100** | **95** | |

## 7. Second round: the picture

The rule: what the efficiency round won stays won. Everything new has to be paid for by something that is taken away, and the whole must not cost more than after the first round.

### What gave it away

Twelve fixed places were looked at in full size, like a photographer would, and the numbers behind them measured. Worst first:

| What one saw | Where it came from |
|---|---|
| The sky a white sheet, shade a black hole | The film curve cut off everything 2.5 stops above and 3.5 stops below middle grey |
| Milk over everything in front of a bright sky | Bloom spread all of the sky, not only what glares |
| Trees lit upside down, crowns black and feet bright | Openness of the ground was used for the whole height, and the pictures of the trees are darkest at the top |
| Road like cast concrete | No shade between stones; the height of every grain was there but only used for blending |
| Wet road mirrors white sky where trees stand | Reflections knew nothing of what stands beside the road |
| Paint like matt plastic | The mirrored trees reached 45 to 60 degrees up everywhere, so doors showed black, and nothing ever moved in them |
| Fireball and laser lines behind the car | Set too strong, and the raw edge of the flame flickered |
| Night: a bright hole in black | Light of the lamps ended where it fell |

### What was done, and what it costs

| | Change | Cost |
|---|---|---|
| 1 | Film curve with a soft toe and shoulder. Contrast in the middle is as before | Two roots per point of the screen |
| 2 | Glare only from what is brighter than white, and narrow | None |
| 3 | Bounced light of each landscape: snow throws nearly everything back, forest floor little. Shadow edges sharp under a clear low sun, wide under cloud | None |
| 4 | Trees: crowns in the light, trunks in the dark, and brighter on the side of the road than on that of the forest. Worked out once per tree and packed into a number it carries anyway | Saves a look into a map per point of a needle |
| 5 | Shade between stones, grains and in snow from the height that is read anyway, and a flat sun no longer reaches into the hollows. Comes to 1 on average, so the tone does not change with distance | Arithmetic only |
| 6 | Wet gravel, puddles and ice mirror the trees that stand there, and keep the bright streak for the gap of the road. A light model of their own, simpler than the one before | Saves two looks into the sky, adds one into the map |
| 7 | Paint: the line of mirrored trees sinks where the forest opens, tree tops stream past in the lacquer, and the lower doors mirror the car's own shade | One look into the noise on lacquer |
| 8 | Smoothing keeps the picture sharp in motion: the sum so far is read along a curve instead of straight lines | Four more reads per point where the picture is not rushing by anyway |
| 9 | Dust fades out where it meets the ground, stands in the shade or the sun, and is thicker behind the car where it does not hide the road | Saves a read per point and layer |
| 10 | Banks of mist in the hollows | Arithmetic, mostly at corners |
| 11 | Bark with relief close by; needles instead of grass and less snow under trees; rock with ribs instead of a smooth edge; grass pressed aside and stirred by the car | One read up close; the rest at corners |
| 12 | Night: the lit road lights the trees beside it, tail lamps the road behind, and the beams show how uneven the mist is | One simple light, only at night |
| 13 | Flames narrower and brighter without a crackling rim, light trails behind the tail lamps cut to a third, patches of drier and greener grass, flakes of metal in the paint under the garage lights | Next to none |

### Paid for with

- Motion of every point, air, backlight and the soft light of the sky on leaves are worked out at the corners.
- Normals are no longer turned into the camera's space and back, the sun's direction is looked up instead of worked out, all shadow maps share one turn of their pattern.
- What belongs to the verge is only worked out at the verge, snow crystals only where there is snow close by, mountains in the sky only where there are mountains.
- Soft light at night leaves no highlight on matt things, and the lamps' shadow takes two sines and cosines instead of ten.

### Does the rule hold?

First round against the finished game, software card, one right after the other:

| Place, 1280 x 720 | After the first round | Finished | |
|---|---|---|---|
| Forest | 10,166 | 9,798 | 4 % less |
| Forest at night | 11,886 | 11,195 | 6 % less |
| Mountain road | 6,105 | 6,271 | 3 % more; 2 % less in another run, so about the same |
| Mountain in the snow | 6,220 | 5,833 | 6 % less |

Differences this small are at the edge of what this machine can tell. What they do say: the better picture is not dearer. After this measurement two trifles were added, patches in the grass (one look per corner of a blade) and uneven mist in the beams at night.

The snow stage was 18 % over at first. The reason was a finer filter for the ground, sixteen samples instead of eight, which every snowfield paid for. It was taken out again.

### What was left out, and why

| | Why |
|---|---|
| Ray towards the sun in the finished picture, for shade under small things | Once the light is on, nobody knows how much of a point is sun. It would darken by guesswork, with noise. The shade between stones does it inside the light, for nothing |
| Shadows of clouds drifting over the hills | One look into a picture for every point in the sun, and most roads here lie in the shade of trees |
| Sharper mirrors | They looked bad for lack of contrast, not of points. The film curve cured that |
| Relief on rocks, stumps and logs | 37 MB for less than a hundredth of the picture |
| Finer filter for the ground | Tried, see above: 18 % more on snow for a road that is a little sharper far away |
| Blur in front of and behind what the lens looks at | Costs at every point, and a driver wants to see everything |

### Grade

About forty ideas came from two looks at the game, mine and that of a second reviewer (another run of the same AI, which only judged the pictures and the code). 32 are in. Six are listed above as not worth their price or their memory, the finer filter for the ground among them. Left undone: relief on needles, which would need a new picture for every kind of twig.

| Area | Points | Given | What is missing |
|---|---|---|---|
| Film response and light | 22 | 21.5 | |
| Trees and plants | 18 | 17 | Needles have no relief of their own |
| Ground, rock, water, snow | 18 | 17 | Rocks beside the road without relief |
| Car | 12 | 11 | Paint is seen under a layer of dirt most of the time |
| Air, dust, fire | 10 | 9.5 | |
| Night | 10 | 9.5 | The light that the road throws back casts no shadow |
| Sharpness in motion | 10 | 9.5 | |
| **Sum** | **100** | **95** | |

Both sheets are a judgement by the one who did the work. The benchmark in the game (`?bench`) on a real card, and a look at the screen while driving, are worth more than either.

## 8. Third round: three more landscapes, three more cars

The rule again: what was won stays won. A new road may cost what the old ones cost, not more, and the old ones must not pay for it.

### How three landscapes fit into the room of one

| | |
|---|---|
| Trees | Every land plants its own models and pictures into the same fifteen places, written over those that were there. No land needs more room on the card than another |
| Ground | Six layers for each land in the same texture array, read only where they can be seen |
| Materials | Two for each land, made when somebody drives there for the first time |
| Horizon | One picture at a time |
| Things beside the road | The materials and pictures of the forest and the mountain. New shapes come in a file of their own per land, 90 to 260 kB |
| Rubber on the pass, concrete up to the wall | In channels of a map that is read anyway |

### What a review of the first version found

Two reviewers (other runs of the same AI) read the code without knowing what I thought of it. What they found was measured again before anything was changed.

| Found | Done |
|---|---|
| Leafy trees asked for 2.4 times as many leaf pixels as the forest: a third of every card was empty | Cards cut to the twig on them. Same number of triangles, a third fewer pixels |
| Noise was read for paint, rubber and leaves where none of it can be | Asked first whether it counts: 39 % fewer small reads on the road of the pass, 31 % on the snow road. The old roads gain 1 to 1.6 reads as well |
| Skies of lands one had left stayed on the card, 29 MB each | Let go of |
| Shapes of trees and roads of the stage before stayed in main memory, because three.js remembers everything it has drawn | It is told when a thing is gone |
| Pictures of houses and rocks were loaded where none stand, and trees of the forest where others grow | Each land fetches what it uses: 7 MB less on the way to a new land |
| The shadows of the far forest came from the sun of the land before, after every change of land. Older than this round | They wait for the right sun |

### What came out

Time of a whole picture on the software card, 640 x 360, one after the other on a quiet machine, sum of two places (1480 m and 3860 m). Old stages twice, mean of both runs:

| Stage | Before | Now | |
|---|---|---|---|
| Skogslandet | 7,440 | 7,690 | 3 % more. Two runs of the same version lie up to 5 % apart, so: the same |
| Col du Givre | 3,920 | 3,980 | 2 % more, the same |
| Kazemori Pass | | 6,580 | 12 % less than the old forest |
| Xerolithia | | 4,020 | 46 % less |
| Midvinter | | 3,440 | 54 % less |

After this measurement Xerolithia got larger clouds of dust (as many, half as wide again) and larger pebbles, Midvinter a third of its tufts of grass. Neither was timed again.

| | Skogslandet before | now | Kazemori | Xerolithia | Midvinter | Givre before |
|---|---|---|---|---|---|---|
| Triangles, million, two places | 1.91 / 1.92 | 1.91 / 1.92 | 1.94 / 1.65 | 1.22 / 1.41 | 0.98 / 0.70 | 0.91 / 1.88 |
| Draw commands | 194 / 222 | 194 / 222 | 214 / 160 | 159 / 172 | 139 / 146 | 141 / 192 |
| Memory asked of the graphics card | 828 MB | 831 MB | 891 MB | 902 MB | 824 MB | 944 MB |
| Script time per picture, middle | 3.5 ms | 3.4 ms | 3.1 ms | 3.5 ms | 3.3 ms | |

The two old landscapes look as they did: pictures of the same places are 61 to 82 dB alike.

The memory that stayed behind with every change of landscape is the largest single gain of this round, and it is an old one: `tests/visual/tour-lands.ts` drives forest, mountain, forest, mountain, forest and counts.

| Main memory held by data, after | Before | Now |
|---|---|---|
| First forest | 172 MB | 177 MB |
| Second time in the forest | 312 MB | 172 MB |
| Third time in the forest | 446 MB | 172 MB |

(Before with the mountain in between, now with the pass, because the old game has no pass.)

### What it costs

- **Download:** Japan and Greece bring about 40 MB of their own, the Swedish winter 13 MB and what it shares with the mountains. The whole game in `dist` has grown from 260 to 370 MB.
- **Loading:** places for houses and shrines are searched for on the ground, 45 to 110 ms per stage.
- **Main memory** grows by the numbers of each stage visited, about 7 MB, and stays there: they are not fetched twice.

### Grade

**Efficiency**

| Area | Points | Given | What is missing |
|---|---|---|---|
| Cost of a picture against the forest | 25 | 25 | |
| Old stages not heavier | 15 | 15 | |
| Memory of the graphics card | 15 | 14.5 | Pictures of walls and rock stay once the mountain has been driven |
| Main memory | 15 | 15 | |
| Processor | 10 | 9.5 | |
| Download | 15 | 12.5 | 40 MB for a new land |
| Evenness | 5 | 4.5 | |
| **Sum** | **100** | **96** | |

**The three roads and the three cars**, against the standard of the game itself, not against photographs:

| Area | Points | Given | What is missing |
|---|---|---|---|
| Roads to drive: layout, surface, rhythm | 25 | 24 | Only the simulated driver has driven them |
| Likeness to the places | 25 | 23.5 | Old cedar woods in Japan; bedrock in the Greek road |
| Picture beside the old stages | 20 | 19 | Broad crowns at middle distance are flatter than the firs |
| Cars: look, sound, character | 15 | 14.5 | All four wheels are equally wide |
| No faults, tests | 15 | 14 | Not seen on a real graphics card |
| **Sum** | **100** | **95** | |

This is the judgement of the one who did the work. A stricter one came from other runs of the same AI, which saw only pictures and photographs and knew nothing of each other. Theirs is a scale on which the old stages do not
reach 95 either:

| Round | Kazemori | Xerolithia | Midvinter | Old forest | Old mountain |
|---|---|---|---|---|---|
| 1 | 53 | 45 | 56 | | |
| 2 | 58 | 55 | 56 | 68 | |
| 3 | 60 | 57 | 55 | 66 | 61 |
| 4 | 66 | 61 | 65 | 66 | 55 |
| 5 | 70 | 66 | 69 | 70 | 58 |

What the fifth found missing (dust, loose stones, tufts like litter) was mended afterwards and not graded again.


## 9. Trees that keep still

A player on the mountain stages: "the trees would constantly flicker and change colour as you were driving past them". `tests/visual/flicker.ts` was written to see that in numbers: it knows which tree stands at every pixel, and compares each
tree with itself. Figures are steps of lightness and colour (CIE Lab): 1 can just be seen, 3 is plain.

### What it was, largest first

| | Cause | Cure |
|---|---|---|
| 1 | At 40 to 45 m a tree turns from a model into its picture, and the two did not take the light alike. On the pass pictures were 1.7 times as bright in the sun, because they knew nothing of the shade in their own crown. In the Alps they were half as bright, up to seven times darker against the sun, one half of every crown black, and brown where the model was white | Both ask for their shadow in front of the crown and get the shade of their own leaves from the way these face (`own` in `RoughMaterial`). Snow and the light of the sky are brought together the same way. Fitted tree by tree, alone in front of the sky, from four sides of the sun, then checked on the road |
| 2 | The sharp shadow map is drawn again every nine metres. The ring in which it passes into the large one was counted from the middle of the map and jumped along, three times a second at 100 km/h, and trees at 27 m changed between a leafy shadow and that of a card. On the road whole patches of sun came and went | Counted from a point that glides along with the car. Leafy shadows reach 34 m, further than where they count |
| 3 | A picture shows one of eight sides, and changed it at once. 3 to 5 for a usual tree, 24 for single ones, several times while one drives past | The next side takes over pixel by pixel over 15 degrees. The outline of the card holds both for that while |
| 4 | At 16 and 28 m a tree gets fewer twigs, and got them from one picture to the next, right beside the car | Both shapes stand there for two metres, and one takes over pixel by pixel |
| 5 | Needles got thinner with distance, as the cut-off took more from a twig than the gaps in it | Cut-offs spread so that as much is left of a twig as its needles cover |

### What came out

| | Kazemori | Givre | Neiges | Forest | Xerolithia | Midvinter |
|---|---|---|---|---|---|---|
| Model into picture, before | 13.4 | 13.1 | 13.6 | 9.7 | 7.8 | 11.2 |
| after | 7.5 | 7.5 | 3.9 | 4.4 | 3.4 | 8.6 |
| Step of the shadow map on trees, before | 0.77 | 0.62 | 0.22 | 0.33 | 0.30 | 0.51 |
| after | 0.09 | 0.11 | 0.05 | 0.12 | 0.03 | 0.16 |
| On the ground, before | 2.26 | 0.44 | 0.18 | 1.07 | 0.17 | 0.43 |
| after | 0.21 | 0.07 | 0.09 | 0.72 | 0.06 | 0.33 |
| On the drive, before | 1.16 | 2.50 | 2.14 | | | |
| after | 0.93 | 1.72 | 1.19 | | | |
| Where no tree changes at all | 0.83 | 1.58 to 1.92 | 0.95 to 1.55 | | | |
| Worst fiftieth on the drive, before | 4.7 | 7.5 | 5.5 | | | |
| after | 3.3 | 4.5 | 2.9 | | | |
| Where no tree changes at all | 3.6 to 3.8 | 3.6 to 5.6 | 3.0 to 3.1 | | | |

The drive cannot come to nothing. Trees pass behind each other and behind rails and posts, and a needle is finer than a pixel. How much that is was measured in two ways: every tree keeps the shape, the picture and the side it has at the start
(`--still`), and models all the way without any pictures. The drive now lies at the lower of the two or a little above: 12 % on the pass, 9 % on Givre, 25 % on Neiges. The shadow map and the shapes at 16 and 28 m add nothing to it any more. What is left
on Neiges is the slow change from a model into its picture (held still, the figure falls to 1.03) and from side to side (1.08). The trees of the worst fiftieth are small ones, mostly under 500 pixels, half hidden behind a rail or another tree; none of
them jumps. WebGPU gives the same as WebGL2: 0.94 and 3.2 on Kazemori.

By the light of the lamps models and pictures lie 2.1 apart on Kazemori and 3.2 on Givre, before 5.4 and 7.5 (`--night`).

### What it was not

Adaptive graphics glides, and its budget for near trees is never reached on these stages (0.14 of 2.35 million triangles on the pass). Eyes getting used to the light move by 0.02 stops a second in the middle and 0.14 at most places. The values
packed into the number of a tree are only taken apart at its corners.

### What it costs

On the software card (WebGPU, 960 x 540, Kazemori, high), old and new in two windows that took turns picture by picture, so that a slower minute of the machine counts for both:

| | Before | After | |
|---|---|---|---|
| 600 m | 3,338 ms | 3,521 ms | 5.5 % more |
| 1500 m | 6,008 ms | 6,240 ms | 3.9 % more |
| Every nine metres, when the shadow map is drawn again, 600 m | 4,332 ms | 4,766 ms | 0.4 % more, spread over the 19 pictures in between at 100 km/h |
| Triangles, 600 m / 1500 m, in a picture with the shadow map | 1.10 / 1.93 million | 1.17 / 1.98 million | |
| Draw commands | 172 / 257 | 184 / 263 | |

A first version cost 15 to 18 %. Nearly all of it was twigs beside the car: leafy trees kept all their cards beyond 28 m (4 %), and near trees stood there in two shapes for six metres of road (7 %). They lose a third of their cards again, but over
two metres instead of at once, and a shape that has gone or not yet come is taken out before its pixels are asked for. What was given up for that: the crowns of the pass are a little thinner between 30 and 45 m than their pictures, which costs 0.2 in the
first line of the table above.

There was no real graphics card on the machine this was made on: nobody has seen yet what it costs there, nor how it looks at 1440 lines in motion.

## Tree and roadside transitions at `5d9e612`

The 36–45 m tree transition now hands over the same fraction of pixels per metre. The earlier curve put half as much again into the middle of the change. The two shapes test opposite sides of the same threshold. Pines without a model keep their picture. Zoom and graphics settings still scale the distances.

A flat picture can change texture level across its entire crown at once. Its alpha test now blends the noise from adjacent levels and corrects the distribution to keep the same expected coverage. The 3D branches retain their original alpha test. Applying the same blend to them in an early experiment cost one larch 7.5% of its visible area.

Grass changes over 22–27 m, with distance measured up the slope as well as along the ground. Roadside batches use bounds that include offset and rotated parts. A short margin on departure keeps camera sway from repeatedly switching models. Spectators and props fade in at their existing distance limits. If only one of two spectator models fits, that model gets all the pixels.

### Repeat the checks

Use production previews of the current code on port 4173 and the reference build (`2853a80`) on 4180. Run the tests one at a time for timing comparisons. Repeat the last command against port 4180 with `--out .shots/base`.

```sh
npm test -- tests/visual
npx tsx tests/visual/handoff.ts http://localhost:4173/ --compare http://localhost:4180/ --rounds 64
npx tsx tests/visual/handoff.ts http://localhost:4173/ --gpu --compare http://localhost:4180/ --rounds 64
npx tsx tests/visual/flicker.ts http://localhost:4173/ --only --drive 26 --out .shots/new midvinter forest neiges
```

The fixed-camera test uses four trees, steps of 0.5 m, fixed light and no temporal AA. It counts changed pixels and checks each tree's area at both ends of the fade. A separate pine exposes missing trees and measures how many pixels switch between sky and foliage across the third mip level.

| Check | WebGL2 | WebGPU |
|---|---:|---:|
| Most pixels changed in a single 0.5 m step | 1,166 → 807 | 1,165 → 806 |
| Total pixel changes across the fade | 14,452 → 14,454 | 14,449 → 14,452 |
| Pixels changed by bringing the pine closer in the detail calculation | 2,787 → 0 | 2,786 → 0 |
| Pixels that flipped between foliage and sky across mip 3 | 60 → 6 | 61 → 6 |

The worst step accounted for about 5.6% of the change, down from 8.1%. All four 3D silhouettes had the same measured area as before. The flat pictures were within 0.7% of the original areas.

### Driving with temporal AA

Each WebGL run covers three stretches per stage with 26 measured frames each, at 480 × 270 and a simulated 100 km/h. Values show the reference build followed by the new build. Lower is better for the three colour measures. The drive score tracks changes over tenths of a second. The 98th percentile is over tracked tree samples. The last colour column measures the size of one-frame changes for trees 32–48 m away. A tree needs at least 200 matched pixels to count.

| Stage | Drive | 98th percentile | 32–48 m change | Mean triangles per frame | Mean draw calls |
|---|---:|---:|---:|---:|---:|
| Midvinter | 1.971 → 1.960 | 5.4 → 5.2 | 0.856 → 0.857 | 1,191,271 → 1,173,905 | 99.3 → 98.5 |
| Forest | 1.387 → 1.368 | 6.7 → 6.2 | 0.669 → 0.667 | 2,053,186 → 2,012,308 | 139.0 → 138.9 |
| Neiges | 1.077 → 1.094 | 3.7 → 3.6 | 0.740 → 0.838 | 813,074 → 802,895 | 92.7 → 91.8 |

Neiges passed the existing 1.235 drive limit but had larger one-frame changes. Repeating the test with `--out` and matching the tree, stretch and frame gave 230 common pairs. Weighting each by the smaller pixel count produced 0.742 → 0.838, with the median going from 0.303 to 0.292. Nine samples of one turning tree on the third stretch accounted for 95% of the rise in weighted squared error. The remaining 221 pairs went from 0.502 to 0.510.

For a separate check, starting on that third stretch at the same animation phase for both variants, the original angle mask multiplier of 17 scored 1.502 in the transition window. The new multiplier of 19 scored 1.461. Both scored 1.18 on the drive. The new setting avoids the 1.21 Hz beat with temporal AA at 60 and 120 Hz. Some changes remain visible as large trees rotate and change detail together.

A separate sweep sampled geometry selection every 0.463 m with a 58° camera, looking 16 m ahead. Across 10,703 positions on Forest and 11,099 on Midvinter, average tree mesh triangles fell 2.0–5.4% over six combinations of tree detail and distance. No run reduced its automatic draw distance. These counts exclude shadows and the rest of the scene.

### Timing limits

The timing test alternates the order of the two builds and waits for pixel readback after 12 draws. In a short 16-round run, median times increased 3.5% on WebGL2 and 5.3% on WebGPU. The longer run used two warm-up rounds and 64 measured rounds on each backend, with no driving benchmarks running. WebGL2 medians were 297.6 → 298.3 ms per batch. WebGPU medians were 299.6 → 297.0 ms. Both arithmetic means were within 1% of the reference in that longer run.

These software rendering tests used Chromium with SwiftShader. The measurements show no consistent timing change in the isolated scene. They cannot establish frame rates, frame pacing or the cost of the new card shader on physical graphics hardware. Use the in-game benchmark on the target machine.


## Follow-up on tree transitions

A tree changes in two ways. It can switch between a textured plane and a 3D model as the car approaches. It can also change which of eight photographs it shows as the viewing angle changes. Both can happen at once.

* The distance fade now runs from 34 to 45 m at standard range. Both representations still use complementary masks. The outer mesh distance stays at 45 m.
* The angle transition spreads over 22.5° with a constant rate. A separate screen-space pattern chooses the picture. Time no longer changes that choice on a stationary camera. Temporal smoothing can still vary the distance mask.
* Colour and normal texture samples account for each resident atlas width. At half and quarter resolution this corrects a one- or two-level mismatch. The alpha test stays anchored to the original grid.
* The near-tree visibility test includes the widest branch across both mesh levels, scaled for each tree. The old 4 m margin could hide a broad Japanese larch at the screen edge. A change of aspect ratio or a material change in field of view refreshes the visible set even when the camera is stationary.

### Repeating the follow-up

Use the current production preview on port 4180 and the previous renderer from `5d9e612` on port 4173. Zero timing rounds close the first tab before loading the reference. The isolated test reads real rendered pixels, with wind, parallax and temporal averaging disabled. It measures the largest fraction of changed pixels in one 0.5 m step and the largest fraction of absolute RGB change in one 1.875° step. The stationary test advances the temporal mask over six frames at a simulated 60 Hz. The separate drive uses temporal AA, a moving camera and three stretches of each stage.

```sh
npx tsx tests/visual/handoff.ts http://localhost:4180/ --compare http://localhost:4173/ --rounds 0
npx tsx tests/visual/handoff.ts http://localhost:4180/ --gpu --rounds 0
npx tsx tests/visual/flicker.ts http://localhost:4180/ --only --drive 26 --out .shots/new neiges forest
```

### Isolated results

Chromium with SwiftShader, 480×270. Both WebGL2 runs used the same game code outside the renderer except for unrelated replay, camera and HUD fixes. The test controls the camera directly. The earlier build uses the tree shader from `5d9e612`.

| Measurement | Previous WebGL2 | New WebGL2 | New WebGPU |
|---|---:|---:|---:|
| Peak share of pixel changes in a distance step | 5.58% | 4.62% | 4.61% |
| Peak share of RGB change in an angular step | 17.10% | 8.95% | 8.95% |
| Stationary pixel changes summed across six frames | 11,968 | 0 | 0 |
| Silhouette mismatch at half width | 24.84% | 0.32% | 0.00% |
| Silhouette mismatch at quarter width | 55.48% | 0.97% | 0.97% |

All eight WebGL2 endpoint areas matched exactly. The angle test initially counted every changed pixel equally, including single-code differences caused by interpolation when the outline changes. That gave an 18.1% peak on the revised WebGL2 shader. Summing absolute channel differences on both builds measures the size of the change. The distance test retains the original binary pixel count. These isolated checks exclude jitter from temporal AA and cannot predict frame rate.

### Moving camera with temporal AA

The current run recorded 78 frames per stage at a simulated 100 km/h. The previous figures come from the earlier audit above. A lower colour difference is better. These stage averages use each run's own matched samples. They can change slightly with which trees meet the 200-pixel cutoff.

| Stage | Drive score | 98th percentile | 32–48 m change | Matched tree/frame pairs | Mean triangles | Draw calls |
|---|---:|---:|---:|---:|---:|---:|
| Neiges | 1.094 → 1.071 | 3.6 → 3.6 | 0.838 → 0.776 | 233 | 812,810 | 92.9 |
| Forest | 1.368 → 1.360 | 6.2 → 6.3 | 0.667 → 0.667 | 397 | 2,037,914 | 140.5 |

The snowy stage stayed inside the existing 1.235 limit. Forest has no fixed pass threshold. Both drive scores improved slightly. The change on Forest is small, and the 98th percentile rose by 0.1. Some shimmer remains visible. Wider bounds keep more branches on screen and raise submitted triangles by about 1.2–1.3% in these samples. The test now rejects drives shorter than 19 frames and measurements with no matching trees.
