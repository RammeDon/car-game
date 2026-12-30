/**
 * Rebuild src/game/ui/cards.json from the stage assets and the qualifying runs.
 * Run tools/stage/qualify.ts first if car physics or stages have changed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CARS, STREET_CARS } from '../../src/game/cars.ts';
import type { StageData } from '../../src/game/layout.ts';
import { STAGES, CIRCUITS, type StageInfo } from '../../src/game/stages.ts';
import type { Card } from '../../src/game/ui/cards.ts';
import { DT } from '../../src/physics/sim.ts';
import qualifying from './qualifying.json';
import laps from './circuitQualifying.json';

const P = 170;
const runs: Record<string, { car: string; ticks: number }> = { ...qualifying, ...laps };
const url = (s: string) => new URL(`../../${s}`, import.meta.url);

function medalsFor(stage: StageInfo): Card['medals'] {
  const medals: Card['medals'] = {};
  for (const dir of ['forward', 'back']) for (const group of ['Z', 'X', 'S']) {
    const key = `${dir}/${group}`, run = runs[`${stage.id}/${key}`];
    if (!run || !(stage.circuit ? STREET_CARS : CARS).some(c => c.id === run.car && c.group === group) || !Number.isInteger(run.ticks) || run.ticks <= 0)
      throw new Error(`Invalid qualifying run for ${stage.id}/${key}`);
    // Five hundredths is exactly six physics ticks. The displayed time is attainable.
    const gold = Math.ceil(run.ticks * DT * 1.004 * 20) / 20;
    medals[key] = [Math.round(gold * 1.13), Math.round(gold * 1.055), gold];
  }
  return medals;
}

function card(s: StageInfo) {
  const D = JSON.parse(readFileSync(url(`public/assets/stage/${s.file}`), 'utf8')) as StageData, a = D.startS, b = D.finishS, at = (i: number) => Math.round(a + (b - a) * i / (P - 1));
  let climb = 0, fall = 0, run = 0, straight = 0; for (let i = a + 1; i <= b; i++) { climb += Math.max(0, D.y[i] - D.y[i - 1]); fall += Math.max(0, D.y[i - 1] - D.y[i]); run = Math.abs(D.curv[i]) < 1 / 700 ? run + 1 : 0; straight = Math.max(straight, run); }
  // The straight through a timing line is one piece on a closed course.
  if (s.circuit) {
    for (let i = a; i < b && Math.abs(D.curv[i]) < 1 / 700; i++) run++;
    straight = Math.max(straight, run);
  }
  const N = D.notes, card: Card = { id: s.id, key: `${D.seed}-${D.length}`, km: +((b - a) / 1000).toFixed(1), corners: N.filter(n => n.dir).length, hairpins: N.filter(n => n.dir && n.grade === 0).length, jumps: N.filter(n => n.extra === 'jump' || n.extra === 'big').length, climb: Math.round(climb), fall: Math.round(fall), straight: Math.round(straight / 10) * 10, route: Array.from({ length: P }, (_, i) => [Math.round(D.x[at(i)]), Math.round(D.z[at(i)])]), heights: Array.from({ length: P }, (_, i) => +D.y[at(i)].toFixed(1)), medals: medalsFor(s) };
  if (D.alps?.ice.some(v => v > 0)) { /* patches are smaller than a step: the widest of each step counts */ card.ice = Array.from({ length: P }, (_, i) => +Math.max(...D.alps!.ice.slice(at(Math.max(0, i - 0.5)), at(Math.min(P - 1, i + 0.5)) + 1)).toFixed(2)); card.snow = Array.from({ length: P }, (_, i) => +D.alps!.snow[at(i)].toFixed(2)); }
  return card;
}
writeFileSync(url('src/game/ui/cards.json'), JSON.stringify(STAGES.map(card)));
writeFileSync(url('src/game/ui/circuits.json'), JSON.stringify(CIRCUITS.map(card)));
