import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { around } from '../../src/render/vegetation.ts';

/** While one picture of a tree passes into the next, both have to fit on the card, or the crown would be cut. */
const reach = (h: number[], from: number, y: number): number => { const Y = [0, h[0], h[1], 1], i = y < h[0] ? 0 : y < h[1] ? 1 : 2, t = (y - Y[i]) / (Y[i + 1] - Y[i]); return h[from + i] * (1 - t) + h[from + i + 1] * t; };
const area = (h: number[]): number => [2, 6].reduce((a, k) => a + [0, 1, 2].reduce((b, i) => b + (h[k + i] + h[k + i + 1]) / 2 * ([0, h[0], h[1], 1][i + 1] - [0, h[0], h[1], 1][i]), 0), 0);
test.each(['imp', 'imp_touge', 'imp_hellas', 'imp_midvinter'])('the outline around two neighbouring pictures of %s holds both and is hardly larger', file => {
  const meta = JSON.parse(readFileSync(new URL(`../../public/assets/trees/${file}.json`, import.meta.url), 'utf8')) as Record<string, { hull: number[][] }>; let one = 0, two = 0;
  for (const { hull } of Object.values(meta)) hull.forEach((h, i) => { const n = hull[(i + 1) % 8], u = around(h, n); one += area(h); two += area(u); for (let y = 0.005; y < 1; y += 0.01) for (const k of [2, 6]) expect(reach(u, k, y)).toBeGreaterThanOrEqual(Math.max(reach(h, k, y), reach(n, k, y)) - 1e-6); });
  expect(two / one).toBeLessThan(1.2);
});
