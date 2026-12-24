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

