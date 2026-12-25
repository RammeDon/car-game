# The championship and the menus around it

Built after the career of the DiRT Rally games, with the rules the players of this one asked for. Rules and numbers are in `src/game/career/`, the screens in `src/game/ui/career.ts`, the way from one to the next in `src/game/ui/ui.ts`.

## What was taken from DiRT Rally, and what was not

| DiRT Rally | GRUS |
|---|---|
| A championship is a row of rallies in different countries, four stages each (Open class of 2.0: six locations, four stages each) | Seven rallies, four stages each |
| The sum of the stage times is the result, results give points, points decide the championship | The same |
| Between the stages one is in the service area | Tyres, setup and workshop before every stage. There is no damage in this game, so nothing has to be repaired |
| Going back to the road costs time, starting again is possible but has a price | 10 s as before. Fresh starts are counted per rally |
| Five classes one climbs through by finishing in the top three | The player picks easy, medium or hard. Who ends a season in the top three is offered the next one |
| Credits, engineers, buying cars | Left out. One signs for a maker and has its car |
| Custom event: any road, any car | Single stage: alone, or against the same nineteen rivals |

## Rules

- **Contract:** a maker (five), a class (group Z, X or S) and a difficulty. All three hold for the season. "Leave the team" ends it, after asking twice, and nothing of it counts.
- **Field:** five teams of four, all in cars of the chosen group, twenty drivers with the player. The player has the seat of the maker's junior, so three of the nineteen rivals are team-mates.
- **Points:** 25, 18, 15, 12, 10, 8, 6, 4, 2, 1. The five quickest on the last stage of a rally get 5, 4, 3, 2, 1 on top. Level on points: more wins, then more second places, and so on.
- **Makers:** the two best of each team score on every rally.
- **Fresh starts:** easy as many as one likes, medium three per rally, hard one. Before the clock runs a new start is free. Leaving a running stage costs one as well; without one left the stage is given up: a minute behind the slowest of the field, or behind the own clock if that shows more.
- **Closing the page** costs nothing. The stage simply waits. It is a game for one, and a crash should not cost a rally.
- Every stage is driven forward, four of the 28 at night. No ghost: one drives against the others, not against oneself. Times still count for the records.

## Where the rivals' times come from

Nobody drives them while the player drives, so nineteen rivals cost nothing on the road. They are worked out before the start (`field.ts`) from

1. the target times of the stage (`ui/cards.json`), driven by the simulated player in the real physics,
2. what each car is better or worse at on that road (`career/pars.json`, all 15 cars on all 28 roads both ways, 840 drives), half of it,
3. the driver: pace, liking for a ground or for the night, how much the times go up and down,
4. a good or bad year, weekend and day, and now and then a mistake of 3 to 20 seconds.

Everything hangs on the seed of the season. The same stage has the same times however often one looks, and **nothing the player does changes them**: no field that waits, none that runs away (test K8).

| | Winner | 10th | Slowest |
|---|---|---|---|
| Easy | about a silver time | 1.18 x gold | about a bronze time |
| Medium | about a gold time | 1.05 x gold | silver and a little |
| Hard | 5 % under gold | 2 % under gold | 4 % over gold |

A gold time is 3 % over what the simulated driver needs at pace 0.93. The same driver gets round 5 % faster at pace 1.06 and 7 to 8 % faster at 1.18, so the winner of "hard" is possible, but only without a mistake. Over 60 simulated years at least four drivers become champion and none wins more than about half of the titles (K5). In a single year four different drivers win a rally on average, and thirteen of nineteen score.

## Saving

`grus-career-1` in localStorage: the running season and the last 40 finished ones, about 20 kB. A season keeps its own calendar, crew and all times driven, so a later version may change calendar, drivers or difficulty without touching a season on its way. What is damaged is left out up to the first hole, never more (K14).

## The roads

Every rally is one landscape. The new roads come from the same generators as the old ones (`tools/stage/`), which now take a plan per road: which corners, how long the straights, up or down, how wide, where snow and ice lie. Models, ground, sounds and trees are shared, so a new road costs a download of about 120 kB and nothing on the graphics card.

After a change to the physics, the roads or a car:

    npx tsx tools/stage/balance.ts all 0.93 3     every car on every road, about 20 minutes with three processes
    npx tsx tools/stage/cards.ts                  target times, about 40 minutes; `cards.ts <road>` for one, then `cards.ts join`
    npx tsx tools/stage/pars.ts 3                 what the rivals rest on, a minute

## Screens

    Home -> Career -> (maker -> contract ->) calendar -> weekend -> start page -> stage -> result -> weekend ... podium -> calendar ... end of the season
         -> Single stage -> country and road -> start page (car, direction, night, rivals, tyres, setup, ghost) -> stage -> result
         -> Garage -> maker -> car -> workshop

`Ui.event` says whose car, road and time of day count: those of the championship or the player's own. The two never mix, and the choice for single stages is still there after a season.
