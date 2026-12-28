# The open world

A night city after Tokyo, about three by three kilometres: Shibuya, Kabukicho, Ginza, Shiba with its tower, the docks of Shibaura, Yamate on its hill, Daiba on an island in the bay, and an expressway on stilts around the middle. `src/city` holds what it is and what its rules are, without a word about pictures, so that all of it can be tested. `src/render/city` draws it. `src/game/city` lets one drive in it.

## What hangs on the map

| | Where | To win |
|---|---|---|
| Checkpoint | streets | reach every gate before the clock runs out; each gate adds seconds |
| Time attack | streets, circuits, rally stages | beat the time |
| Race | streets, street circuits, circuits | finish first against three cars of the same class |
| Drift | streets, circuits | reach the points on hard street tyres with little grip |

Ten events are drawn by lot from one number, at least one of each kind and never more than four. When all ten are won, a new number is drawn. Ten speed cameras come from a second number: two thirds of what a good car reaches there is one star, five sixths two, all of it three. A camera with three stars is taken down. When all ten are down, ten others go up. Events and cameras do not wait for each other.

Everything won is kept under `grus-city-1` and follows an account like the career does.

## Numbers

- A street time is what the car, as it is set up now, needs by calculation, times 1.36 on the easiest event and 1.17 on the hardest. Circuits ask for something between silver and gold, rally stages between bronze and silver.
- A checkpoint gives 1.24 to 1.11 times the seconds a good drive needs to the next one, and four seconds to begin with.
- Drift points: angle and speed, times a multiplier that grows with the length of the slide, up to five. A hit loses the slide, not the points already banked. A course asks for 1.7 to 3.4 points a metre, less for cars that are driven at the front. Whoever drives with full help gets the help for slides during these events.
- Rivals drive real cars with the physics of the player's, at 79 to 94 per cent of what the car can do.
- Rally stages are driven in the rally car chosen last, everything else in the street car.

## Checks

    npx vitest run tests/city                    the streets, the draw, the rules, and events driven from start to finish
    npx tsx tests/visual/play.ts <url> city      garage, city, map, camera, event, result and home with real keys
