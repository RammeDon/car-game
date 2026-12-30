# Street workshop

Choose a street car and press **Enter**, or use **Customize** next to **Start lap**. Use **Q / E** or the shoulder buttons for categories, up and down to select a part, and left and right to change it. Drag the car, hold **J / K**, or move the right stick to inspect it.

Every street car starts on road tyres with its own [production-inspired specifications](street-specs.md). Parts are available immediately. Each car remembers its appearance separately from its mechanical setups.

- **Body** changes the front and rear bumpers, side skirts, hood, spoiler, exhaust, roof scoop, arches and wheels.
- **Paint** controls the body finish, wheel colour, tint, headlights and underglow. Choose Stock under Underglow to turn it off.
- **Vinyl** stacks up to four designs. Select a pattern and ink for each layer.
- **Performance** replaces the factory components with Street, Pro or Extreme packages. These levels replace each other. A turbo package can add boost to a naturally aspirated engine. The aero package controls downforce independently of cosmetic bodywork.
- **Dyno** compares the current power and torque curves against stock in dashes. Fit the corresponding package to unlock each adjustment. Moving all three ECU or boost bands equally has no effect. Raising the high band relative to the low band shifts the benefit towards redline.
- **Fine tuning & tests** adjusts individual gears, throttle, brakes, steering, suspension, tyre pressure and differentials. Compare simulated acceleration, braking and cornering against stock on the same surface. These tests run without nitrous.

With nitrous fitted, hold **Z** or press and hold the right stick while accelerating. The HUD shows the bottle level. Higher flow delivers more torque for less time. Road recovery preserves the remaining charge. Restarting the run fills it again.

Changes apply immediately. Use **Save as new** in Fine tuning to keep a named performance build before selecting another setup. Selecting Stock in the setup list keeps the paint and bodywork. **Restore stock** in the street workshop resets both after confirmation and preserves named setups.

## Design references

The [Underground 2 shop overview](https://nfs.place/articles/101) and [customization categories](https://gamesavelab.com/need-for-speed-underground-2/) informed the separation of body parts, paint, vinyl layers and three performance levels. The [dyno and tuning guide](https://nfs.place/articles/274) informed the power-band, aerodynamic and nitrous tradeoffs. The game uses its own fictional cars, parts geometry, graphics and physics. The workshop omits a purchase economy and interior accessories.

## Verification

Run `npm test` and `npm run build`. With Vite running and Playwright installed, run `node tests/visual/workshop.mjs` to check the interface, persistence and driving controls in Chromium. Use `npx tsx tools/stage/qualify.ts --circuits` to replay the 60 stock qualifying runs. If physics change, verify clean finishes and class ordering, use `--write` to save updated runs, then regenerate the medal cards with `npx tsx tools/stage/cards.ts`.
