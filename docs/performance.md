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
