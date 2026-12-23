# Progress log

## Round 0: setup
- Skeleton, goals, reference footage reviewed (kept outside the repository, used for critique only).
- What the footage shows: narrow road with two pale polished wheel tracks and dark loose gravel between and outside,
  dense dark conifers right at the edge, tall yellow grass banks, bright flat sky, strong motion blur at the sides.

## Round 0b: physics, stage, forest assets
- Physics: 0-100 km/h 4.3 s, 100-0 km/h 54 m, 30 degree slide caught in 1.25 s, 0.71 g cornering, about 0.1 ms per frame.
- Bug found by driving the stage: a tipped car's wheel deep in a bank acted as a spring and threw the car at 900 km/h. Force now capped.
- Full brake locked all wheels, so the car could not turn into hairpins. Added a brake foot that eases off, and moved bias to 66 % front.
- Keyboard: keys now ask for a corner instead of a wheel angle. The simulated keyboard player went from not finishing to
  finishing, but still needs 4-7 resets. Not good enough yet.
- Stage: 5.09 km, 31 corners (3 hairpins), 11 crests, one jump. Road widened from 4.7 to 5.6 m after the first drives.
- Trees: thin branches turned into dark triangles when simplified, so they are rebuilt as clean tubes.
