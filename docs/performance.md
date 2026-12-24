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
