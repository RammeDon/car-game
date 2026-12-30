# Circuit time attack

Select **Circuits** at home, choose a track and pick a street build. The clock starts from rest and stops when the car crosses the stripe after one lap. Either direction is available by day or at night. Keep the centre of the car on the tarmac at the stripe. More than three metres beyond a track edge, a shortcut or backing up more than fifteen metres past the start triggers a return.

## The ten drawings

The courses total 65.901 km in one direction. Relief is the difference between the highest and lowest road samples. Each track has its own set of tangents, corner radii, width, banking and hills in [the drawing file](../tools/stage/circuits.ts). The menu map and elevation graph come from the same centreline as the tyres and timing system.

| Course | Length | Turns | Relief | Reference and design choice |
| --- | ---: | ---: | ---: | --- |
| Sunbank Speedway | 6.478 km | 18 | 5.9 m | Daytona International Speedway's road course inspired a slow infield inside the speedway, an offset bus stop and two high banks with an 18% cross slope. |
| Duinmeer | 6.024 km | 18 | 25.4 m | Circuit Zandvoort inspired a turn back alongside the pit straight and a banked final curve. The eastern loop crests twice. |
| Autodromo Torrente | 5.438 km | 15 | 39.6 m | Imola's alternating turns over the hillside lead into the long braking zones and sweeping home turn of Autodromo Nazionale Monza. |
| Écluse Saint-Paul | 3.987 km | 14 | 12.7 m | Circuit Gilles Villeneuve inspired a narrow island outline with offset approaches to a 30 m radius hairpin. |
| High Rock | 5.866 km | 18 | 112.5 m | Mount Panorama Circuit inspired two straights joined by a climb and a series of short changes of direction across the summit. |
| Lagoa Alta | 7.296 km | 18 | 51.5 m | Interlagos inspired a downhill opening S and a winding centre section inside the fast perimeter. |
| Les Aubiers | 5.621 km | 18 | 30.6 m | Circuit de la Sarthe inspired the twin speed checks on the highway leg and a much more technical return to the stripe. |
| Mizuki Circuit | 6.383 km | 19 | 35.6 m | Suzuka Circuit inspired the linked esses and double apex. The return folds round the first leg so every ground position has a single road height. |
| Val de Brume | 8.568 km | 21 | 60.5 m | Circuit de Spa-Francorchamps inspired a tight opening turn and an uphill change of direction out of a hollow. |
| Falkenwald | 10.240 km | 41 | 62.0 m | The Nürburgring Nordschleife inspired a long lap over successive ridges with a steeply banked bowl and a fast return. |

### Map research

We plotted the following track surveys for visual reference. The game ships independently drawn layouts and terrain.

* [TUMFTM racetrack database, track centre lines](https://github.com/TUMFTM/racetrack-database/tree/e59595d1f3573b30d1ded6a08984935b957688e0/tracks) covers Zandvoort, Monza, Montréal, São Paulo, Suzuka and Spa.
* The [Race Studio GPS point collection](https://github.com/meowmachine/racing-track-maps-vector/tree/b182cb7faeda236cce740530e52f3774364f3c0b/from-racestudio3/output) covers Daytona Road Course (`DaytonaRd`), Imola (`Imola`), Mount Panorama (`Bathurst`), the full Le Mans circuit (`LeMans24H`) and the Nordschleife (`Nurburg Nsch`).

## Rebuilding and verifying

Run from the repository root with Node 24 and the locked dependencies installed.

```sh
node --import tsx tools/stage/circuits.ts
node --import tsx tools/stage/qualify.ts --circuits
node --import tsx tools/stage/cards.ts
npm test -- tests/physics/circuits.test.ts
```

The first command samples each closed drawing every metre and writes the ten assets under `public/assets/stage/`. Each final sample repeats the start. The next command replays all 60 standing laps in the physics engine and checks the result against [the reference runs](../tools/stage/circuitQualifying.json). Pass a comma-separated selection such as `--circuits locks,highrock` to check fewer tracks.

After a deliberate change in geometry or handling, run the qualification command with `--write` to update times, then rebuild the cards. The generator records one clean run for each direction and car group. It allows 0.4% over that time for gold and rounds up to the next five hundredths of a second. Silver and bronze use the same margins as the rally roads. Advance a modified course's seed if a change would make its old ghosts or records incompatible.
