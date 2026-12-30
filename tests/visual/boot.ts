/**
 * What somebody sees before the game: on a phone, on a bad line, without a graphics card, and after something has broken. Needs the built game on an address.
 * npx tsx tests/visual/boot.ts [address] [folder for pictures]
 */
import { createRequire } from 'node:module';
interface Route { request(): { url(): string }; abort(why?: string): Promise<void>; continue(): Promise<void>; fulfill(o: object): Promise<void> }
type Page = any; // Playwright is not among the packages of the game
const { chromium, devices } = createRequire(import.meta.url)('playwright'), url = process.argv[2] ?? 'http://localhost:4173/', out = process.argv[3]; let bad = 0;
const check = (what: string, ok: boolean, more = ''): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !more ? '' : `: ${more}`}`); if (!ok) bad++; };
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), small = '?webgl&notaa&blur=0&quality=0.2&ground=256&look=low&shadow=256&w=200&h=112';
const boot = (p: Page): Promise<string> => p.evaluate(() => document.querySelector('#boot')?.textContent ?? ''), shot = async (p: Page, name: string): Promise<void> => { if (out) await p.screenshot({ path: `${out}/${name}.png` }); };

const phone = async (): Promise<void> => { // A phone hears what the game needs, and does not download it
  const c = await b.newContext({ ...devices['iPhone 14'] }), p = await c.newPage(); let files = 0; p.on('request', (r: { url(): string }) => { if (/main-|\/assets\/(sky|car|sound|garage)\//.test(r.url())) files++; }); await p.goto(url); await p.waitForTimeout(1500);
  check('a phone is told to use a computer', /needs a computer/.test(await boot(p)), await boot(p)); check('and downloads nothing', files === 0, `${files} files`); await shot(p, 'phone');
  await p.getByRole('button', { name: /controller/ }).tap(); await p.waitForTimeout(1500); check('with a controller it may go on', files > 0); await c.close();
};
const script = async (): Promise<void> => { // The script does not arrive
  const p = await b.newPage(); await p.route(/main-[\w-]+\.js/, (r: Route) => r.abort()); await p.goto(url); await p.waitForTimeout(800); check('a script that does not arrive: a sentence and a button', /could not be loaded/.test(await boot(p)) && await p.getByRole('button', { name: 'Try again' }).isVisible(), await boot(p)); await shot(p, 'broken'); await p.close();
};
const card = async (): Promise<void> => { // No way to draw
  const p = await b.newPage(); await p.addInitScript(() => { delete (Navigator.prototype as { gpu?: unknown }).gpu; const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...a: unknown[]) { return /webgl/.test(k) ? null : g.call(this, k as '2d', ...a as []); } as never; }); await p.goto(url); await p.waitForTimeout(500); check('without graphics: what to switch on', /hardware acceleration/.test(await boot(p)), await boot(p)); await p.close();
};
const line = async (): Promise<void> => { // A bad line: every seventh file breaks off once. Then a stage of an old version, and an error nobody has foreseen
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), once = new Set<string>(); let n = 0; await p.route(/\/assets\/(?!main|index).*\.(glb|webp|hdr|car|json|bin|flac)$/, (r: Route) => { const u = r.request().url(); if (n++ % 7 === 0 && !once.has(u)) { once.add(u); return r.abort('connectionreset'); } return r.continue(); });
  await p.goto(url + small); check('the start screen comes over a bad line', await p.waitForFunction("window.game?.state === 'garage' && window.game.ui.ready", null, { timeout: 100_000 }).then(() => true, () => false), await boot(p)); check(`${once.size} files had broken off`, once.size > 3); check('the first word has gone', await p.locator('#boot').count() === 0); await p.keyboard.press('Enter'); await p.waitForTimeout(500); await shot(p, 'home');
  await p.unroute(/\/assets\/(?!main|index).*\.(glb|webp|hdr|car|json|bin|flac)$/); await p.route(/world\.worker/, (r: Route) => r.fulfill({ status: 404 })); await p.route((u: URL) => u.pathname === '/' && !u.searchParams.has('webgl'), (r: Route) => r.fulfill({ contentType: 'text/html', body: '<script type="module" crossorigin src="/assets/index-NEWER123.js"></script>' }));
  await p.evaluate("window.game.ui.event = 'single'; window.game.drive('fast')"); check('after an update of the game: reload', await p.locator('dialog.failure').filter({ hasText: 'new version' }).waitFor({ timeout: 40_000 }).then(() => true, () => false)); await p.close();
};
const crash = async (): Promise<void> => { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.goto(url + small + '&test'); await p.waitForFunction('window.ready', null, { timeout: 100_000 }); await p.evaluate("window.game.tick = () => { throw new Error('a test'); }; window.game.start()"); check('an error in the middle: a sentence, not a still picture', await p.locator('dialog.failure').filter({ hasText: 'went wrong' }).waitFor({ timeout: 10_000 }).then(() => true, () => false)); check('with the simpler graphics only where they are not on yet', await p.getByRole('button', { name: /simpler/ }).count() === 0); await shot(p, 'crash'); await p.close(); };
await Promise.all([(async () => { await phone(); await script(); await card(); })(), line(), crash()]); await b.close(); console.log(bad ? `${bad} failed` : 'All fine'); process.exit(bad ? 1 : 0);
