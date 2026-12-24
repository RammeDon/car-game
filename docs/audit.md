# Audit of the whole game, round 7

What was measured, how studios solve the same problems, what was done about it and what was left out on purpose.
The target is a steady 144 pictures per second at 1440p on a mid-range card from 2020, with at most 70 % of the card in use, about 1 GB of main memory, and no loss in the picture.

## 1. Measured

All numbers come from scripts in `tests/visual` and can be repeated: `weight.ts` (downloads and memory), `cost.ts` (time per part), `bench.ts` (the benchmark the player can run with `?bench`), `carchange.ts` (pauses in the menu).
There is no graphics card on the machine this was made on. Sizes, counts and processor times are real. Times of the graphics card can only come from the benchmark on a real computer.

| | Before the audit | Goal |
|---|---|---|
| Data held in main memory during a stage, forest / mountain | 624 / 705 MB | under 250 MB |
| Memory asked of the graphics card, forest / mountain | 1464 / 1707 MB | under 1500 MB |
| First visit until the car park | 89 MB | not more |
| Draw commands per picture | 123 to 144 | fewer |
| Script time per picture (this machine, best) | 3.5 ms | under 3 ms |

From the player's first benchmark: the time per picture did not depend on the resolution or on the number of trees. The processor was the limit, not the card. That is why the steps before this audit went into fewer draw commands, cheaper physics (2.5 to 1.3 ms) and fewer uploads.

## 2. How studios do it

| Technique | What it is for | Here |
|---|---|---|
| One draw command for many things, lists of commands the card works through | Processor time | In use for trees, plants, signs, spectators and the car |
| Near, middle and far versions of models, flat pictures for distant trees | Triangles | In use: two leaf models, pictures from 45 m |
| Shadows in several rings; far ring drawn rarely | Shadow cost | In use: far ring only when the car has moved on |
| Light of the sky as a few numbers for matt surfaces | Lookups per pixel | Missing, done in this audit |
| Freeing the copy in main memory after upload | Memory | Missing, done in this audit |
| Compressed pictures on the card (BC7) | Memory, bandwidth | Left out, see below |
| Depth first, then colour, for leaves | Work on hidden pixels | Not tested, left out, see below |
| Upscaling over several pictures | Sharpness at lower cost | In use, setting in the menu |
| Preparing all drawing programs before the first picture | Hitches | In use behind the loading screen |
| Work spread over several pictures | Hitches | In use for car changes |

## 3. Plan

Sorted by what it brings for what it risks. "Gain" is what was expected before the work; what came out is in section 5.

| | Step | Expected gain | Risk | Effort |
|---|---|---|---|---|
| 1 | Free the main-memory copy of pictures and models once the card has them | 400 MB of main memory | Going back to a stage or a sky could miss data | Medium |
| 2 | Sky light on matt surfaces from nine numbers instead of several picture lookups | Fewer lookups on most pixels | Brightness could shift | Medium |
| 3 | Shadow maps with 16 instead of 32 bits | 150 MB on the card, less traffic | Stripes in shadows | Small |
| 4 | Models packed for the download | 11 MB per first stage | Tiny shifts of corners | Small |
| 5 | Reflections of a sky worked out once and kept | Faster change of stage | None | Small |
| 6 | All passes of a picture sent together | Work in the browser, about ten times per picture | A pass could see a value meant for another | Medium |
| 7 | Groups at the roadside with nothing in sight are skipped | A few draw commands | A stutter when something appears for the first time | Small |
| 8 | Trees change to their distant picture over a longer way | Calmer picture | A few more leaves drawn | Small |
| 9 | More light in the shade of trees, blue instead of black snow | Detail where the picture was black | Mood of the forest | Small |

## 4. Review of the plan

Every step had to answer three questions before it was let in.

- **Does it touch what really limits the game?** On the player's computer that was the processor and the waiting between passes, not the pixels. Steps 1, 5, 6 and 7 aim there. Steps 2 and 3 help the card and matter at full resolution and on weaker machines.
- **Can it be proved here, without a graphics card?** Sizes, counts, script time and equal pictures can. Milliseconds on the card cannot. Where only that would show a gain, the step stays out, however good it sounds.
- **Does the picture stay the same or get better?** Steps 1 to 7 have to give the same picture, which is checked against the state before. Steps 8 and 9 change it on purpose and were judged side by side.

Step 6 was the one with a real trap: values written to the card count at once, while commands only count when they are sent. The collecting therefore notes what was written and sends early when a value is about to be overwritten. With that condition the plan was approved.
