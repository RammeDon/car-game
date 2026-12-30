import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { type Direction, wayOf } from '../../src/game/course.ts';
import { runKey } from '../../src/game/run.ts';
import { Recorder, type Run, type RunInfo } from '../../src/game/telemetry.ts';
import { cardOf } from '../../src/game/ui/cards.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { Api } from '../../server/app.ts';
import { env } from '../../server/config.ts';
import { connect, createDatabase, type Db } from '../../server/db.ts';
import { loadStage } from '../physics/stagedrive.ts';

/** Every test file gets a new, disposable database. Never default to the game's DATABASE_URL or empty an existing database. */
export async function database(part: string): Promise<{ url: string; db: Db } | null> {
  const { afterAll, afterEach, beforeEach, vi } = await import('vitest');
  // Local test servers should never inherit a deployed proxy configuration from .env.
  beforeEach(() => {
    for (const key of ['PROXY_SECRET', 'TRUST_PROXY', 'API_ONLY']) vi.stubEnv(key, '');
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  const explicit = env('TEST_DATABASE_URL'), at = new URL(explicit ?? 'postgres://localhost:5432/postgres');
  if (!['postgres:', 'postgresql:'].includes(at.protocol) || !/^[a-z0-9_]{1,24}$/.test(part)) throw new Error('Invalid test database settings');
  const name = `grus_test_${part}_${randomBytes(12).toString('hex')}`;
  at.pathname = '/' + name;
  let created: boolean;
  try { created = await createDatabase(at.href); } catch (e) {
    if (explicit) throw e; // A CI job that asked for Postgres must not silently skip integration tests.
    console.warn('Local PostgreSQL unavailable. Set TEST_DATABASE_URL to run the database tests.'); return null;
  }
  if (!created) throw new Error('Refusing to reuse a test database');
  const db = connect(at.href);
  afterAll(async () => {
    if (!db.ending) await db.end();
    const admin = new URL(at); admin.pathname = '/postgres';
    const maintenance = connect(admin.href);
    try { await maintenance.query(`DROP DATABASE "${name}"`); } finally { await maintenance.end(); }
  });
  const result = await db.query('SELECT current_database() AS name');
  if (result.rows[0].name !== name) throw new Error('Unexpected database selected for tests');
  return { url: at.href, db };
}
export async function serve(url: string): Promise<{ api: Api; server: Server; address: string }> {
  const api = new Api(() => connect(url), 1000), server = createServer((q, s) => void api.handle(q, s).then(d => { if (!d) { s.statusCode = 404; s.end(); } })); await new Promise<void>(r => server.listen(0, '127.0.0.1', r)); return { api, server, address: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}
/** A browser as far as the server can tell: it keeps its cookie. `down` pulls the plug. */
export class Browser {
  cookie = ''; down = false; asked: string[] = []; /** Answers whose address contains this break off in the middle. */ broken = ''; /** Something to do between the question and the answer. */ meanwhile: ((path: string) => void) | null = null;
  readonly fetch = (async (url: string, init: RequestInit = {}) => {
    if (this.down) throw new TypeError('Failed to fetch'); this.asked.push(`${init.method ?? 'GET'} ${new URL(url).pathname}`);
    const { keepalive: _k, ...rest } = init, r = await fetch(url, { ...rest, headers: { ...init.headers as Record<string, string>, ...(this.cookie ? { cookie: this.cookie } : {}) } }), c = r.headers.get('set-cookie'); if (c) this.cookie = /Max-Age=0/.test(c) ? '' : c.split(';')[0]; this.meanwhile?.(new URL(url).pathname);
    return this.broken && url.includes(this.broken) ? new Response(new ReadableStream({ pull(s) { s.error(new TypeError('network error')); } }), { status: r.status, headers: r.headers }) : r;
  }) as typeof fetch;
}
/** The whole of a stage, driven with the real physics and recorded as in the game. */
export async function lap(dir: Direction = 'forward', car = 'car17'): Promise<Run> {
  const st = loadStage(), way = wayOf(st, dir), sim = await Sim.create(st), c = sim.car, bot = new AutoDriver(way, c, 0.9), p = way.place(way.data.startS, 0), rec = new Recorder(); c.reset(p.x, p.z, p.yaw); let ticks = 0; const D = way.data, sectors: number[] = [];
  while (bot.s < D.finishS) { bot.update(DT); sim.step(); rec.step(sim, ticks * DT, bot.s, 0); ticks++; if (bot.s >= D.startS + (D.finishS - D.startS) * (sectors.length + 1) / 4) sectors.push(ticks * DT - sectors.reduce((a, b) => a + b, 0)); if (ticks * DT > 500) throw new Error('did not arrive'); }
  return rec.finish({ stage: 'forest', dir, car, night: false, key: runKey(cardOf('forest').key, dir, car), total: ticks * DT, penalty: 0, sectors, at: Date.now() - 1000, version: 1, event: 'single' });
}
let clock = Date.now() - 5_000_000;
/** The same drive as another run. `faster`: tenths of a second. */
export const like = (run: Run, o: Partial<RunInfo> = {}, faster = 0): Run => ({ ...run, info: { ...run.info, at: clock += 1000, total: run.info.total - faster, sectors: run.info.sectors.map((t, i) => i ? t : t - faster), ...o } });
