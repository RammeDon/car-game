import { mkdirSync, writeFileSync } from 'node:fs';
import { buildLayout } from '../../src/game/layout.ts';
const t = performance.now(); const from = Number(process.argv[2] ?? 1);
const d = buildLayout(4900, from, 400000);
mkdirSync('public/assets/stage', { recursive: true });
writeFileSync('public/assets/stage/stage.json', JSON.stringify(d));
const g = [0, 0, 0, 0, 0, 0, 0]; d.notes.forEach(n => { if (n.dir) g[n.grade]++; });
console.log(`seed ${d.seed}, ${d.length} m, corners by grade`, g.join('/'), 'crests', d.notes.filter(n => n.extra).length, 'elev', Math.min(...d.y).toFixed(1), Math.max(...d.y).toFixed(1), 'mud share', (d.mud.filter(m => m > 0.3).length / d.mud.length).toFixed(2), `${((performance.now() - t) / 1000).toFixed(1)} s`);
