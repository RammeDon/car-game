# Graphics that fit the computer

How the game finds the best picture for a computer, keeps it even while driving, and leaves the last word to the player.

## 1. Rules

| Rule | How it is kept |
|---|---|
| Nothing the game had may get worse | `High` and `Ultra` are the picture from before, value for value (test Q10). Pictures of four places on `High`, before and after: 106 to 108 dB alike, which is rounding |
| What is set by hand belongs to the player | Such settings are listed (`gHand`), carry a mark on the page, and neither the automatic nor adaptive graphics touches them (Q6, Q7, B16) |
| Only as much simpler as needed, only for as long as needed | The governor gives way step by step and comes back the same way (G11, G12). Nothing is ever better or worse than between the player's choice and a fixed share of it (B15) |
| Nobody should notice | Adaptive graphics changes numbers the graphics card is given anyway. No drawing program is made anew, no picture loaded, and it glides: eight seconds from one end to the other |
| Nothing behind the player's back | The page names the level the automatic has chosen, says when something is held back, and keeps a mix of one's own when another quality is tried |

## 2. Four parts

**Looking at the hardware** (`src/render/hardware.ts`). On the first visit, behind the title: name and family of the graphics card, threads, WebGPU or WebGL2, size and rate of the screen. A list of cards gives a first guess. It is only a guess: the figures come from public tests of other games.

**Measuring** (`takeTime`, `src/game/bestfit.ts`). Three times, each better than the one before:

| When | What | Longest time |
|---|---|---|
| First visit, behind the title | The car park, as many pictures as fit | 1.6 s |
| First drive in each landscape, behind the loading screen | Three places of the road itself, with up to three levels | about 4 s |
| "Run the benchmark" on the graphics page | Three stretches driven with the player's own settings, then the search with more time | 16 s and about 14 s |

Pictures are drawn one after the other, not in step with the screen: a card that waits in between slows down and looks weaker than it is. Where the card has a clock (WebGPU with timestamps, or the WebGL2 extension) that is asked, elsewhere the time until everything is drawn counts.

From one measured level the prices of the others follow (section 4). The answer is not trusted but tried, and corrected if the clock says otherwise. Every drive then corrects what is known a little, so the next one starts in the right place. Day and night count as different roads. Everything is kept in the browser under `gravel-graphics`, and found out again with another graphics card.

**Adaptive graphics** (`src/render/governor.ts`, `View.pace`). What it gives up, in this order, and takes back the other way round:

1. A little resolution, down to 72 %
2. Pictures per second, in even steps of the screen, down to the rate the player wants held
3. Far detail: trees, undergrowth, relief, dust, people, roadside, sunbeams, how often mirrors and shadows are drawn
4. The rest of the resolution, down to the limit the player has set

If the processor is what cannot keep up, resolution is left alone and steps 2 and 3 come first. How much a step of detail saves is measured each time, so it is only taken back when there is really room. What did not last is not tried again soon.

**The pages** (`src/game/graphics.ts`, `src/game/ui/ui.ts`). 46 settings on six pages. Each says what it does, how much it costs and which part of the computer pays. In a paused run the road behind the page is drawn all the time, with the real cost beside it; in the car park the page says what to expect on the road. "Only the picture" hides the page while the setting can still be changed.

## 3. Qualities

| | Low | Medium | High | Ultra | Extreme |
|---|---|---|---|---|---|
| | For small laptops | | **As before** | **As before** | New: more than the game had |

Low has changed a little: it is lighter than it was, and got its motion blur back in a cheap version, because without it the smoothing leaves grain on the road behind the car.

Extreme adds: every pixel of a 4K screen, 16x filter, relief almost twice as far, full trees 30 % further, longer meadows, sharp shadows to 64 m, twice as many steps in the sunbeams, finer motion blur, mirrors twice as sharp and in every picture, the full car at any distance.

The automatic has nine levels: these five, one below Low, and three in between. Sharpness, brightness, field of view, mist, grain, fringes, dark corners and speed effects are matters of taste: no quality changes them.

Who has played before keeps their quality, and adaptive graphics stays off until they switch it on. The home screen tells them that there is something new.

## 4. Prices

The game has to know roughly what each setting is worth, or it could not say which level fits after measuring one. Prices are points, 100 for `High` at 1920 x 1080 in the forest, in three parts: for pixels that are drawn (52), for pixels of the
screen (18), and for what does not depend on pixels (30). How many milliseconds a point takes is measured on each computer.

`tests/visual/prices.ts` measures on the software card (WebGPU on the processor). That is honest about arithmetic and says nothing about milliseconds on a real card. What it could and could not tell:

| | |
|---|---|
| Clear | Rendering resolution, shadow quality (half the points a side: 66 % less for the maps), smoothing (24 % of everything after the scene), glow (23 %), sunbeams (19 %, twice the steps 38 % more), motion blur (14 %), relief, undergrowth |
| Lost in the noise | Car, people, roadside, stones, dust, reflections: below about 10 % of the scene two runs differ as much. Their prices are judgement, from the number of triangles and from what they cover |

What counts is whether the sum is right. Whole qualities, measured one after the other with `High` in between, against what the table says for the shares this card has:

| | Low | Medium | High | Ultra | Extreme |
|---|---|---|---|---|---|
| Measured, 640 x 360 | 42 % | 66 % | 100 % | 104 % | 141 % |
| By the table | 39 % | 65 % | 100 % | 107 % | 136 % |

The small prices were brought into line with this measurement, so it is a fit and no independent proof. A first table, added up from single settings, had put Low at 25 %.
The search does not depend on it: with prices that are wrong by up to a fifth, differently for every level, it still ends on a level that fits and is at most two steps below the best (B6).

## 5. Trying it

    npx vitest run tests/visual/settings.test.ts tests/visual/governor.test.ts tests/visual/bestfit.test.ts
    npx tsx tests/visual/graphics.ts                                    first visit, all pages, adaptive graphics, benchmark, and every switch on WebGPU; add `first`, `page`, `adapt`, `bench` or `card` for one part
    npx tsx tests/visual/prices.ts --levels --size 640x360              the last table, three minutes on a quiet machine; without --levels every setting, about ten

In the address: `&look=low` (or another quality) shows that quality whatever has been chosen, `&measure` measures even where the size of the picture is given, `&fixed` switches everything adaptive off.

## 6. Found on the way

| Found | Done |
|---|---|
| A level was drawn at the size of the level before, but priced at its own: on a 4K screen everything would have seemed to fit | The canvas follows the picture that is on show |
| What a drive had taught was written down for the landscape that came after it | Written down before the next one is built |
| Another texture size chosen behind the loading screen was fetched during the countdown | The loading screen waits for it |
| The result of the benchmark named a level that its button did not set | Both come from the same sum: nothing by hand, the usual rules |
| A strong card that has little to do slows down and would have looked weaker after every easy drive | Only a drive that kept it busy counts against it (B20) |
| The level that had been tried was not always the one worked out on the next visit | What is kept leads back to exactly that level (B6) |
| Stepping from Automatic to another quality and back lost what had been set by hand | Kept, and brought back |

Not part of this, and there before: at night on WebGPU the spruces and larches near the road had no needles. Their material handed 17 parcels from corner to pixel where a card promises 16, so the browser refused to draw it. The 17th was only there
for the car's lamps, which now get by with what is handed over anyway. `tests/visual/varyings.ts` counts them in every landscape, by day and by night: the needles stand at exactly 16.

## 7. What could not be checked here

There is no graphics card on the machine this was made on.

- How well the first guess and the measurement in the car park fit a real card. The factor between car park and road (`HALL`) comes from the software card, where the first answer then lay 7 % beside the second. The measurement on the road corrects it, so a wrong factor costs at most a first drive that starts a level or two off.
- Whether anybody notices adaptive graphics at work. By numbers it moves at most 12 % of its range per second.
- Changes to settings that need new drawing programs (anti-aliasing, contact shading, sunbeams, glow, motion blur quality) make the picture stand still for a moment. They only happen on the page and while loading.
