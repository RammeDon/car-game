/** Checks that /?bench runs to the end and reports. The numbers from a machine without a graphics card mean nothing. */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } }); const bad: string[] = []; p.on('pageerror', (e: Error) => bad.push(e.message)); p.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error') bad.push(m.text().slice(0, 300)); });
await p.goto((process.argv[2] ?? 'http://localhost:4173/') + '?bench=9&webgl&w=320&h=180&ground=512&shadow=2048&blur=3&quality=0.3'); await p.waitForFunction('window.benchReport||window.failed', null, { timeout: 100_000 }).catch((e: Error) => bad.push(e.message));
const r = await p.evaluate('window.benchReport'); console.log(JSON.stringify(r)); if (!r || bad.length) { console.log('PROBLEMS', bad.slice(0, 5)); await b.close(); process.exit(1); } await b.close();
