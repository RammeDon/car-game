/**
 * The gravel roads of Rally Skogslandet: a search strings corners together until they fit the map, then the road is laid into the hills that are there.
 * npx tsx tools/stage/build.ts [forest|kvarn|alg|mosse] [first seed]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildLayout, setTerrain, type Style } from '../../src/game/layout.ts';
/** `origin`: which piece of the endless hills it lies in. */
const PLANS: Record<string, { file: string; target: number; seed: number; tries: number; hairs?: number; origin?: [number, number]; style?: Style }> = {
  forest: { file: 'stage.json', target: 4900, seed: 1, tries: 400000 },
  // Down along a mill brook: one corner opens into the next, and a third of them are hairpins or nearly
  kvarn: { file: 'kvarn.json', target: 4050, seed: 260000, tries: 400000, hairs: 6, origin: [21700, 8450], style: { mix: [0.17, 0.24, 0.25, 0.17, 0.11, 0.06], straights: [0.55, 0.96], wider: -0.25, mud: 1.3, jumps: 0, fast: -1 } },
  // Over the shoulder of a hill where the moose cross: medium fast, with the road falling away behind every second crest
  alg: { file: 'alg.json', target: 5700, seed: 200000, tries: 400000, hairs: 1, origin: [47300, 15200], style: { mix: [0.04, 0.10, 0.17, 0.26, 0.25, 0.18], straights: [0.20, 0.66], wider: 0.35, mud: 0.5, jumps: 3 } },
  // Round the black bog: long bends, water in every hollow
  mosse: { file: 'mosse.json', target: 5150, seed: 310000, tries: 400000, hairs: 2, origin: [12600, 39100], style: { mix: [0.06, 0.11, 0.22, 0.28, 0.22, 0.11], straights: [0.34, 0.88], wider: 0.1, mud: 3.2, jumps: 1 } },
};
const t = performance.now(), name = process.argv[2] ?? 'forest', P = PLANS[name]; if (!P) throw new Error(`which one? ${Object.keys(PLANS).join(' ')}`); setTerrain(P.origin);
const d = buildLayout(P.target, Number(process.argv[3] ?? P.seed), P.tries, P.hairs ?? 3, P.style); if (P.origin) d.origin = P.origin;
mkdirSync('public/assets/stage', { recursive: true }); writeFileSync(`public/assets/stage/${P.file}`, JSON.stringify(d));
const g = [0, 0, 0, 0, 0, 0, 0]; d.notes.forEach(n => { if (n.dir) g[n.grade]++; });
console.log(`${name}: seed ${d.seed}, ${d.length} m, corners by grade`, g.join('/'), 'crests', d.notes.filter(n => n.extra === 'crest').length, 'jumps', d.notes.filter(n => n.extra === 'jump').length, 'elev', Math.min(...d.y).toFixed(1), Math.max(...d.y).toFixed(1), 'mud share', (d.mud.filter(m => m > 0.3).length / d.mud.length).toFixed(2), `${((performance.now() - t) / 1000).toFixed(1)} s`);
