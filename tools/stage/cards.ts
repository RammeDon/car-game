/**
 * What the stage choice shows about each stage: route, heights, numbers and the times to beat, small enough to load at once.
 * Writes src/game/ui/cards.json. The medal times are driven by the simulated player at three paces, see MEDALS. tsx tools/stage/cards.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { AutoDriver } from '../../src/game/autodriver.ts';
import type { StageData } from '../../src/game/layout.ts';
import { Stage } from '../../src/game/stage.ts';
import { STAGES } from '../../src/game/stages.ts';
import type { Card } from '../../src/game/ui/cards.ts';
import { DT, Sim } from '../../src/physics/sim.ts';

/** Pace of the simulated driver for bronze, silver and gold, and seconds added because it neither hesitates nor makes mistakes. */
const MEDALS = [{ pace: 0.62, slack: 1.10 }, { pace: 0.78, slack: 1.06 }, { pace: 0.93, slack: 1.03 }], P = 170;
const only = process.argv[2], cards: Card[] = [];
for (const s of STAGES) {
  if (only && s.id !== only) continue; const D = JSON.parse(readFileSync(new URL(`../../public/assets/stage/${s.file}`, import.meta.url), 'utf8')) as StageData, a = D.startS, b = D.finishS, at = (i: number) => Math.round(a + (b - a) * i / (P - 1));
  let climb = 0, run = 0, straight = 0; for (let i = a + 1; i <= b; i++) { climb += Math.max(0, D.y[i] - D.y[i - 1]); run = Math.abs(D.curv[i]) < 1 / 700 ? run + 1 : 0; straight = Math.max(straight, run); }
  const medals: number[] = []; let top = 0; for (const m of MEDALS) { const st = new Stage(D), sim = await Sim.create(st), c = sim.car, p = st.place(a, 0), bot = new AutoDriver(st, c, m.pace); c.reset(p.x, p.z, p.yaw, 0, 1); const r = { s: 0, d: 0, i: 0, dist: 0 }; let t = 0; while (t < 700) { bot.update(DT); sim.step(); t += DT; top = Math.max(top, c.speed * 3.6); if (st.project(c.px, c.pz, r) && r.s >= b) break; } medals.push(Math.ceil(t * m.slack)); }
  cards.push({ id: s.id, key: `${D.seed}-${D.length}`, km: +((b - a) / 1000).toFixed(1), corners: D.notes.filter(n => n.dir).length, jumps: D.notes.filter(n => n.extra === 'jump' || n.extra === 'big').length, climb: Math.round(climb), straight: Math.round(straight / 10) * 10, route: Array.from({ length: P }, (_, i) => [Math.round(D.x[at(i)]), Math.round(D.z[at(i)])]), heights: Array.from({ length: P }, (_, i) => +D.y[at(i)].toFixed(1)), medals, top: Math.round(top) }); console.log(s.id, JSON.stringify({ ...cards.at(-1), route: 0, heights: 0 }));
}
if (!only) writeFileSync(new URL('../../src/game/ui/cards.json', import.meta.url), JSON.stringify(cards));
