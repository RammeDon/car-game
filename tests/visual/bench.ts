/** Checks that /?bench runs to the end and reports. The numbers from a machine without a graphics card mean nothing. */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 160, height: 90 } }); const bad: string[] = []; p.on('pageerror', (e: Error) => bad.push(e.message)); p.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error') bad.push(m.text().slice(0, 300)); });
await p.goto((process.argv[2] ?? 'http://localhost:4173/') + `?bench=${process.argv[3] ?? 40}&short&webgl&w=160&h=90&ground=256&shadow=1024&blur=3&quality=0.2`); await p.waitForFunction('window.benchReport||window.failed', null, { timeout: 400_000 }).catch((e: Error) => bad.push(e.message));
const r = await p.evaluate('window.benchReport'); console.log(JSON.stringify(r)); if (r && r.frames < 20) bad.push('only ' + r.frames + ' frames'); if (!r || bad.length) { console.log('PROBLEMS', bad.slice(0, 5)); await b.close(); process.exit(1); } await b.close();
