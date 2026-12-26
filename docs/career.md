# The championship and the menus around it

Built after the career of the DiRT Rally games, with the rules the players of this one asked for. Rules and numbers are in `src/game/career/`, the screens in `src/game/ui/career.ts`, the way from one to the next in `src/game/ui/ui.ts`.

## What was taken from DiRT Rally, and what was not

| DiRT Rally | GRUS |
|---|---|
| A championship is a row of rallies in different countries, four stages each (Open class of 2.0: six locations, four stages each) | Seven rallies, four stages each |
| The sum of the stage times is the result, results give points, points decide the championship | The same |
| Between the stages one is in the service area | Tyres, setup and workshop before every stage. There is no damage in this game, so nothing has to be repaired |
| Going back to the road costs time, starting again is possible but has a price | 10 s as before. Fresh starts are counted per rally |
| Five classes one climbs through by finishing in the top three | The player picks Easy, Medium, Hard or Extreme. Who ends a season in the top three is offered the next one |
| Credits, engineers, buying cars | Left out. One signs for a maker and has its car |
| Custom event: any road, any car | Single stage: alone, or against the same nineteen rivals |

## Rules

- **Contract:** a maker (five), a class (group Z, X or S) and a difficulty. All three hold for the season. "Leave the team" ends it, after asking twice, and nothing of it counts.
- **Field:** five teams of four, all in cars of the chosen group, twenty drivers with the player. The player has the seat of the maker's junior, so three of the nineteen rivals are team-mates.
- **Points:** 25, 18, 15, 12, 10, 8, 6, 4, 2, 1. The five quickest on the last stage of a rally get 5, 4, 3, 2, 1 on top. Level on points: more wins, then more second places, and so on.
- **Makers:** the two best of each team score on every rally.
- **Fresh starts** are unlimited on Easy. Medium allows three per rally, Hard and Extreme one each. Before the clock runs a new start is free. Leaving a running stage costs one. With none left the player retires from that stage and gets a minute added to the slower of their current time and the last rival’s time.
- **Closing the page** costs nothing. The stage simply waits. It is a game for one, and a crash should not cost a rally.
- Every stage is driven forward, four of the 28 at night. No ghost: one drives against the others, not against oneself. Times still count for the records.

## Medal times

Every direction and car class has its own qualifying run. The 168 runs in `tools/stage/qualifying.json` record the car, pace, driving line, any early lifts and elapsed physics ticks. Each is a single continuous run with a standing start, the usual setup for that surface, automatic shifting, obstacles and stage limits. The driver uses direct steering and pedals. The tool rejects resets, limit warnings, spins, large excursions, felled trees and significant collisions. Small grazes can count.

Gold allows 0.4% over that run, rounded up to the next 0.05 seconds so the target lies on a 120 Hz tick. A 3-minute qualifying run sets gold at 3:00.75. Silver and bronze allow 5.5% and 13% over gold, rounded to the nearest second. A tie earns the medal. The 10-second return penalty counts toward the time.

The reference shows that at least one standard car in the group can beat the time. A different car, tuning or driving line may be quicker. These are simulated benchmarks, with no human leaderboard data.

## Where the rivals' times come from

Career and Single Stage use the same pace model in `src/game/career/field.ts`. Each driver starts at a percentage of the gold time for that class, direction and stage. The game accounts for the car's pace relative to its class on that road, the driver's surface and night preferences and their form that year, weekend and day. The fastest drivers face tighter limits on those adjustments so even a great day leaves room for the qualifying drive to win. A mistake can still cost 3 to 20 seconds in one sector.

The field is determined before the start. Single Stage repeats the same field for a given event and difficulty. Career uses the season seed. Player performance never changes the rivals' times.

| Difficulty | Winner relative to gold | 10th relative to gold |
|---|---:|---:|
| Easy | about 9% slower | 15% slower |
| Medium | about 5% slower | 9% slower |
| Hard | about 1–2% slower | 5% slower |
| Extreme | within a few tenths of a percent | 2% slower |

## Saving

`grus-career-1` in localStorage: the running season and the last 40 finished ones, about 20 kB. A season keeps its own calendar, crew and all times driven, so a later version may change calendar, drivers or difficulty without touching a season on its way. What is damaged is left out up to the first hole, never more (K14).

## The roads

Every rally is one landscape. The new roads come from the same generators as the old ones (`tools/stage/`), which now take a plan per road: which corners, how long the straights, up or down, how wide, where snow and ice lie. Models, ground, sounds and trees are shared, so a new road costs a download of about 120 kB and nothing on the graphics card.

## Recalibrating

Run these commands from the project root after changing physics, road layouts or cars.

    npx tsx tools/stage/balance.ts all 0.93 3
    npx tsx tools/stage/pars.ts 3
    npx tsx tools/stage/qualify.ts --write
    npx tsx tools/stage/cards.ts
    npm test -- tests/physics/qualifying.test.ts tests/physics/career.test.ts tests/physics/calendar.test.ts

The first two steps update relative car speeds and sector shares from 840 car and route combinations. The next two replay qualifying runs and regenerate the menu cards. To verify a single stage without writing anything, run `npx tsx tools/stage/qualify.ts forest`. If a run fails, use the reported distance to try an earlier lift or adjust the line in the recipe. Check that the selected run stays competitive with other cars and adjacent classes.

## Screens

    Home -> Career -> (maker -> contract ->) calendar -> weekend -> start page -> stage -> result -> weekend ... podium -> calendar ... end of the season
         -> Single stage -> country and road -> start page (car, direction, night, rivals, tyres, setup, ghost) -> stage -> result
         -> Garage -> maker -> car -> workshop

`Ui.event` says whose car, road and time of day count: those of the championship or the player's own. The two never mix, and the choice for single stages is still there after a season.
