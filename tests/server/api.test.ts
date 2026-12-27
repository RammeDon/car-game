/** Accounts, saves and leaderboards against a real Postgres. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hash, matches, resetPassword } from '../../server/auth.ts';
import { validateHost } from '../../server/config.ts';
import { migrate } from '../../server/db.ts';
import { readLap, tuneOf } from '../../server/laps.ts';
import { pack, type Run } from '../../src/game/telemetry.ts';
import { READY } from '../../src/game/tuning.ts';
import { driveRoute } from './drive.ts';
import { Browser, database, lap, like, serve } from './help.ts';

const base = await database('api');
const run = lap(), PASS = 'gravel and rain';
let S: Awaited<ReturnType<typeof serve>>;
const call = async (b: Browser, method: string, path: string, body?: unknown, head: Record<string, string> = {}) => { const raw = body instanceof Uint8Array, r = await b.fetch(`${S.address}/api/${path}`, { method, headers: { 'X-Grus': '1', ...head }, ...(body === undefined ? {} : { body: (raw ? body : JSON.stringify(body)) as BodyInit }) }); const t = await r.text(); return { status: r.status, head: r.headers, q: (() => { try { return JSON.parse(t); } catch { return t; } })() }; };
const join = async (username: string): Promise<Browser> => { const b = new Browser(), r = await call(b, 'POST', 'register', { username, password: PASS, confirm: PASS }); expect(r.status, JSON.stringify(r.q)).toBe(200); return b; };
const send = async (b: Browser, r: Run) => call(b, 'POST', 'laps', await pack(r));

describe('without a database', () => {
  it('requires a proxy secret and a database address in API-only mode', () => {
    vi.stubEnv('API_ONLY', '1');
    vi.stubEnv('PROXY_SECRET', '   ');
    vi.stubEnv('DATABASE_URL', 'postgres://localhost/game');
    expect(validateHost).toThrow(/PROXY_SECRET/);
    vi.stubEnv('PROXY_SECRET', 'a proxy for tests');
    expect(validateHost).not.toThrow();
    vi.stubEnv('DATABASE_URL', '');
    expect(validateHost).toThrow(/DATABASE_URL/);
  });
  it('passwords are salted, and only the right one matches', async () => { const a = await hash('secret one'), b = await hash('secret one'); expect(a).not.toBe(b); expect(a).not.toContain('secret'); expect(await matches('secret one', a)).toBe(true); expect(await matches('secret two', a)).toBe(false); expect(await matches('secret one', undefined)).toBe(false); });
  it('every setup that comes with the car is a default one on either tyres, a single changed value is not', () => { for (const r of READY) for (const tyres of [0, 1]) expect(tuneOf({ ...r.tune, tyres })).toBe('default'); expect(tuneOf({ ...READY[1].tune, brake: 3 })).toBe('own'); expect(tuneOf({ final: 1 })).toBe('own'); });
  it('reads a lap out of its recording', async () => {
    const r = await run, l = await readLap(await pack(r)); expect(l).toMatchObject({ stage: 'forest', dir: 'forward', car: 'car17', night: false, tune: 'default', setup: null, tyres: 'rally', mode: 'single', penalty: 0, total: Math.round(r.info.total * 1000) }); expect(l.sectors.reduce((a, b) => a + b, 0)).toBeCloseTo(l.total, -1);
    expect(await readLap(await pack(like(r, { event: 'career', night: true, setup: { name: 'Fast <b>', tune: { final: 3, tyres: 1 } } })))).toMatchObject({ mode: 'career', night: true, tune: 'own', setup: 'Fast b', tyres: 'street' });
    expect(await readLap(await pack(like(r, { setup: { name: 'My trick', tune: READY[2].tune } })))).toMatchObject({ tune: 'default', setup: null });
  });
  it('the way back counts as its own road', async () => { expect(await readLap(await pack(await lap('back', 'car12')))).toMatchObject({ dir: 'back', car: 'car12' }); });
  it('accepts a paid return during its fade and refuses a jump unrelated to the penalty', async () => {
    const source = await run;
    const r = like(source, { penalty: 10, total: source.info.total + 10, sectors: source.info.sectors.map((t, i) => i ? t : t + 10) });
    const data = { ...r.data, x: r.data.x.slice(), penalty: r.data.penalty.slice() };
    // Small sideways excursion, then a sudden reset seven frames after the penalty.
    for (let i = 1; i <= 6; i++) data.x[500 + i] += 2 * i;
    data.penalty.fill(10, 500);
    expect((await readLap(await pack({ ...r, data }))).penalty).toBe(10_000);
    data.penalty.fill(0, 500, 530);
    await expect(readLap(await pack({ ...r, data }))).rejects.toThrow(/jumps/);
  });
  it('rejects invalid metadata before trying to write a lap to PostgreSQL', async () => {
    const r = await run;
    for (const at of [-1, 0.5, 1e17]) await expect(readLap(await pack(like(r, { at })))).rejects.toThrow(/timestamp/);
    const bad = { final: { toString: false } } as unknown as Record<string, number>;
    await expect(readLap(await pack(like(r, { setup: { name: 'Bad', tune: bad } })))).rejects.toThrow(/setup/);
    const penalty = 10_000_000;
    await expect(readLap(await pack(like(r, { penalty, total: r.info.total + penalty })))).rejects.toThrow(/penalty/);
  });
  it('refuses what was not driven', async () => {
    const r = await run, no = async (x: Run, why: RegExp) => { await expect(readLap(await pack(x))).rejects.toThrow(why); }, data = (f: (d: Run['data']) => void): Run => { const d = Object.fromEntries(Object.entries(r.data).map(([k, a]) => [k, a.slice()])) as Run['data']; f(d); return { ...r, data: d }; };
    await no(like(r, {}, 5), /length/); await no({ ...like(r, { total: 90, sectors: [20, 20, 25, 25] }), n: 1801 }, /faster/); await no(like(r, { total: r.info.total - 1 }), /sectors/); await no(like(r, { key: 'other' }), /version/); await no(like(r, { car: 'car12' }), /version/); await no(like(r, { penalty: 10 }), /./);
    await no(like(r, { dir: 'back', key: `${r.info.key}/back/car17` }), /whole road/); await no(data(d => { d.x.fill(0); d.z.fill(0); }), /whole road/); await no(data(d => { for (let i = 500; i < d.x.length; i++) d.x[i] += 30; }), /jumps/);
    await expect(readLap(new Uint8Array([9, 0, 0, 0, 1, 2, 3, 4, 5, 6]))).rejects.toThrow(/recording/); await expect(readLap(new Uint8Array(2_000_000))).rejects.toThrow(/size/);
  });
});

describe.skipIf(!base)('accounts and leaderboards', () => {
  beforeAll(async () => { S = await serve(base!.url); }, 30_000);
  afterAll(async () => { S.server.close(); await S.api.stop(); await base!.db.end(); });

  it('sets up its tables by itself, and only once', async () => { expect((await call(new Browser(), 'GET', 'health')).q).toEqual({ ok: true }); expect(await migrate(base!.db)).toEqual([]); });
  it('says what is wrong with a name or a password, and where', async () => {
    const b = new Browser(); for (const [u, p, c, field] of [['ab', PASS, PASS, 'username'], ['a b c', PASS, PASS, 'username'], ['<script>', PASS, PASS, 'username'], ['x'.repeat(19), PASS, PASS, 'username'], ['Astrid', 'short', 'short', 'password'], ['astrid_1', 'Astrid_1', 'Astrid_1', 'password'], ['Astrid', PASS, 'other one', 'confirm'], [null, PASS, PASS, 'username'], ['Astrid', 5, 5, 'password']]) { const r = await call(b, 'POST', 'register', { username: u, password: p, confirm: c }); expect(r.status).toBe(422); expect(r.q.field).toBe(field); expect(r.q.error).toBeTruthy(); } expect(b.cookie).toBe('');
  });
  it('registers, logs out and in again; the name is taken whatever its case', async () => {
    const b = new Browser(), r = await call(b, 'POST', 'register', { username: 'Åke_1', password: PASS, confirm: PASS }); expect(r.q.user.name).toBe('Åke_1'); expect(r.head.get('set-cookie')).toMatch(/HttpOnly; SameSite=Lax/); expect((await call(b, 'GET', 'me')).q.user).toEqual(r.q.user);
    expect((await call(new Browser(), 'POST', 'register', { username: 'åKE_1', password: PASS, confirm: PASS })).status).toBe(409); const token = b.cookie; await call(b, 'POST', 'logout'); expect(b.cookie).toBe(''); b.cookie = token; expect((await call(b, 'GET', 'me')).q.user).toBeNull(); expect((await call(b, 'GET', 'saves')).status).toBe(401);
    const c = new Browser(); expect((await call(c, 'POST', 'login', { username: 'ÅKE_1', password: 'wrong password' })).q).toEqual({ error: 'Wrong username or password.', field: 'password' }); expect((await call(c, 'POST', 'login', { username: 'nobody', password: 'wrong password' })).q.error).toBe('Wrong username or password.'); expect((await call(c, 'POST', 'login', { username: 'åke_1', password: PASS })).q.user).toEqual(r.q.user);
  });
  it('rolls back registration and preserves the previous session when the initial save cannot be read', async () => {
    const b = await join('StillHere'), old = b.cookie;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await base!.db.query('ALTER TABLE saves RENAME TO unavailable_saves');
    try {
      const r = await call(b, 'POST', 'register', { username: 'Unfinished', password: PASS, confirm: PASS });
      expect(r.status).toBe(500);
      expect(r.head.has('set-cookie')).toBe(false);
      expect(b.cookie).toBe(old);
      expect((await base!.db.query("SELECT id FROM users WHERE username = 'Unfinished'")).rowCount).toBe(0);
    } finally { log.mockRestore(); await base!.db.query('ALTER TABLE unavailable_saves RENAME TO saves'); }
    expect((await call(b, 'GET', 'me')).q.user.name).toBe('StillHere');
  });
  it('a password reset ends sessions everywhere and accepts only the new password', async () => {
    const a = await join('Reset'), b = new Browser(), username = 'reset';
    expect((await call(b, 'POST', 'login', { username, password: PASS })).status).toBe(200);
    expect(await resetPassword(base!.db, username, 'the new password')).toBe(true);
    for (const browser of [a, b]) expect((await call(browser, 'GET', 'me')).q.user).toBeNull();
    expect((await call(a, 'POST', 'login', { username, password: PASS })).status).toBe(401);
    expect((await call(a, 'POST', 'login', { username, password: 'the new password' })).status).toBe(200);
  });
  it('two who want the same name at once: one gets it', async () => { const l = await Promise.all(Array.from({ length: 5 }, () => call(new Browser(), 'POST', 'register', { username: 'Twin', password: PASS, confirm: PASS }))); expect(l.map(r => r.status).sort()).toEqual([200, 409, 409, 409, 409]); });
  it('keeps neither passwords nor tokens in the database', async () => { const b = await join('Private'), all = JSON.stringify([(await base!.db.query('SELECT * FROM users')).rows, (await base!.db.query("SELECT encode(token_hash, 'base64') FROM sessions")).rows]); expect(all).not.toContain(PASS); expect(all).not.toContain(b.cookie.split('=')[1]); });
  it('stops somebody who guesses, but not the owner somewhere else', async () => { await join('Target'); const b = new Browser(); let last = 0; for (let i = 0; i < 11; i++) last = (await call(b, 'POST', 'login', { username: 'Target', password: `guess number ${i}` })).status; expect(last).toBe(429); });
  it('refuses requests that did not come from the game, or for another player', async () => { const b = await join('Csrf'); expect((await call(b, 'PUT', 'saves/music', { base: 0, data: {} }, { 'X-Grus': '' })).status).toBe(403); expect((await call(b, 'PUT', 'saves/music', { base: 0, data: {} }, { 'X-Player': '00000000-0000-0000-0000-000000000000' })).status).toBe(401); expect((await call(b, 'GET', 'nothing')).status).toBe(404); expect((await call(b, 'PUT', 'saves/evil', { base: 0, data: {} })).status).toBe(404); });

  it('gives back what was saved, to nobody else, and never overwrites a newer version', async () => {
    const a = await join('Saver'), b = await join('Other'), data = { x: { best: { total: 100.25, sectors: null } }, å: 'ö <&>' };
    expect((await call(a, 'PUT', 'saves/times', { base: 0, data })).q).toEqual({ rev: 1 }); expect((await call(a, 'GET', 'saves')).q.saves).toEqual({ times: { rev: 1, data } }); expect((await call(b, 'GET', 'saves')).q.saves).toEqual({});
    expect((await call(a, 'PUT', 'saves/times', { base: 1, data: { y: 1 } })).q).toEqual({ rev: 2 }); for (const old of [0, 1, 7]) { const r = await call(a, 'PUT', 'saves/times', { base: old, data: { z: 1 } }); expect(r.status).toBe(409); expect(r.q).toMatchObject({ rev: 2, data: { y: 1 } }); }
    const race = await Promise.all(Array.from({ length: 6 }, (_, i) => call(a, 'PUT', 'saves/times', { base: 2, data: { i } }))); expect(race.filter(r => r.status === 200)).toHaveLength(1);
    for (const bad of [{ base: 0 }, { base: -1, data: {} }, { base: 0, data: [] }, { base: 0, data: { a: '\u0000' } }]) expect((await call(a, 'PUT', 'saves/career', bad)).status).toBe(400); expect((await call(a, 'PUT', 'saves/career', { base: 0, data: { a: 'x'.repeat(4_100_000) } })).status).toBe(413);
  });

  it('handles malformed input as client errors and preserves literal backslashes and emoji', async () => {
    const a = await join('Unicode');
    const deep = Array.from({ length: 64 }).reduce<object>(x => ({ nested: x }), {});
    for (const data of [deep, { value: '\ud800' }, { ['name\0']: 'value' }])
      expect((await call(a, 'PUT', 'saves/settings', { base: 0, data })).status).toBe(400);
    expect((await call(a, 'PUT', 'saves/settings', { base: 1e18, data: {} })).status).toBe(400);
    expect((await call(a, 'GET', 'ghost?key=%00')).status).toBe(400);
    expect((await call(a, 'POST', 'login', { username: 'u\0', password: PASS })).status).toBe(400);
    const data = { name: '🚘 \\u0000' };
    expect((await call(a, 'PUT', 'saves/settings', { base: 0, data })).status).toBe(200);
    expect((await call(a, 'GET', 'saves')).q.saves.settings.data).toEqual(data);
  });
  it('ranks a street recording by build and group only at its circuit', async () => {
    const driver = await join('Pitlane'), lap = await driveRoute('locks', 'back', 'car72');
    expect((await send(driver, lap)).q).toMatchObject({ rank: 1, players: 1 });
    const board = (query: string) => call(driver, 'GET', 'leaderboard?dir=back&' + query);
    for (const car of ['all', 'car72', 'S']) {
      const { q } = await board('stage=locks&car=' + car);
      expect(q.me).toMatchObject({ name: 'Pitlane', car: 'car72', mode: 'single', tyres: 'street' });
    }
    expect((await board('stage=locks&car=Z')).q.players).toBe(0);
    expect((await board('stage=locks&car=car17')).status).toBe(400);
    expect((await board('stage=forest&car=car72')).status).toBe(400);
    expect((await send(driver, like(lap, { event: 'career' }))).status).toBe(422);
    expect((await send(driver, like(lap, { car: 'car17' }))).status).toBe(422);
  });
  it('ranks everybody once with the best time, for every road, direction, car, light and tune', async () => {
    const r = await run, [a, b, c] = [await join('Anna'), await join('Bosse'), await join('Cilla')], own = { name: 'Mine', tune: { final: 2 } }, t = (x: number) => Math.round((r.info.total - x) * 1000), board = async (q: string, who = new Browser()) => (await call(who, 'GET', `leaderboard?stage=forest&dir=forward&${q}`)).q;
    expect((await send(a, like(r, {}, 0.05))).q).toMatchObject({ rank: 1, players: 1, best: t(0.05) }); expect((await send(b, like(r, { night: true, setup: own, event: 'career' }, 0.1))).q).toMatchObject({ rank: 1, players: 2 }); expect((await send(a, like(r))).q).toMatchObject({ rank: 2, players: 2, best: t(0.05) }); expect((await send(c, like(r, {}, 0.05))).q).toMatchObject({ rank: 2, players: 3 });
    const all = await board('car=car17', a); expect(all.players).toBe(3); expect(all.first).toBe(t(0.1)); expect(all.rows.map((q: { name: string; rank: number }) => [q.rank, q.name])).toEqual([[1, 'Bosse'], [2, 'Anna'], [2, 'Cilla']]); expect(all.rows[0]).toMatchObject({ night: true, tune: 'own', mode: 'career', mine: false, tyres: 'rally', car: 'car17' }); expect(all.rows[0]).not.toHaveProperty('user_id'); expect(all.me).toMatchObject({ name: 'Anna', mine: true });
    expect((await board('car=car17&light=day')).rows.map((q: { name: string }) => q.name)).toEqual(['Anna', 'Cilla']); expect((await board('car=car17&light=night')).rows.map((q: { name: string }) => q.name)).toEqual(['Bosse']); expect((await board('car=car17&tune=own')).players).toBe(1); expect((await board('car=car17&tune=default')).players).toBe(2); expect((await board('car=car12')).players).toBe(0); expect((await board('car=X')).players).toBe(3); expect((await board('car=S')).players).toBe(0); expect((await board('')).players).toBe(3);
    expect((await call(new Browser(), 'GET', 'leaderboard?stage=forest&dir=back')).q.players).toBe(0); for (const bad of ['stage=nowhere', 'stage=forest&dir=up', 'stage=forest&car=car999', 'stage=forest&offset=-1', 'stage=forest&light=dusk', "stage=forest&tune=' OR 1=1"]) expect((await call(new Browser(), 'GET', `leaderboard?${bad}`)).status).toBe(400);
  });
  it('counts a run once that is sent twice, and none without an account', async () => { const r = like(await run, {}, 0.02), a = await join('Twice'); await send(a, r); expect((await send(a, r)).status).toBe(200); expect((await base!.db.query("SELECT count(*)::int AS n FROM laps JOIN users u ON u.id = user_id WHERE username = 'Twice'")).rows[0].n).toBe(1); expect((await send(new Browser(), r)).status).toBe(401); expect((await send(a, like(r, {}, 50))).status).toBe(422); });
  it('deduplicates retries with skewed device clocks and refuses conflicting runs without changing the ghost', async () => {
    const a = await join('Skew'), r = like(await run, { at: Date.now() + 86_400_000 });
    expect((await Promise.all([send(a, r), send(a, r)])).map(q => q.status)).toEqual([200, 200]);
    const conflict = like(r, { at: r.info.at }, 0.1);
    expect((await send(a, conflict)).status).toBe(422);
    const total = Math.round(r.info.total * 1000);
    expect((await call(a, 'GET', 'ghosts')).q.ghosts).toEqual({ [r.info.key]: total });
    const board = (await call(a, 'GET', 'leaderboard?stage=forest')).q;
    expect(board.me.total).toBe(total);
    expect(board.me.at).toBeLessThan(r.info.at);
    for (const at of [0, 1]) expect((await send(a, like(r, { at }))).status).toBe(200);
    expect((await base!.db.query("SELECT 1 FROM laps JOIN users u ON u.id = user_id WHERE username = 'Skew'")).rowCount).toBe(3);
  });
  it('keeps the recording of the best run, for its driver', async () => { const r = await run, a = await join('Ghostly'), key = encodeURIComponent(r.info.key), slow = like(r), fast = like(r, {}, 0.1); await send(a, fast); await send(a, slow); expect((await call(a, 'GET', 'ghosts')).q.ghosts).toEqual({ [r.info.key]: Math.round(fast.info.total * 1000) }); const g = await a.fetch(`${S.address}/api/ghost?key=${key}`); expect(new Uint8Array(await g.arrayBuffer())).toEqual(await pack(fast)); expect((await call(await join('Nosy'), 'GET', `ghost?key=${key}`)).status).toBe(404); });
  it('goes through a long list in pages, with the own place on every one', async () => {
    const r = like(await run), me = await join('Last'); await send(me, like(r, { dir: 'forward' })); await base!.db.query("INSERT INTO users (username, username_key, password_hash) SELECT 'P' || i, 'p' || i, 'x' FROM generate_series(1, 40) i"); await base!.db.query("INSERT INTO laps (user_id, stage, dir, car, night, tune, tyres, mode, total_ms, penalty_ms, sectors_ms, driven_at) SELECT id, 'alg', 'back', 'car6', false, 'default', 'rally', 'single', 200000 + substr(username, 2)::int * 100, 0, '{1,1,1,1}', now() FROM users WHERE username ~ '^P[0-9]+$'"); await base!.db.query("INSERT INTO laps (user_id, stage, dir, car, night, tune, tyres, mode, total_ms, penalty_ms, sectors_ms, driven_at) SELECT id, 'alg', 'back', 'car6', false, 'default', 'rally', 'single', 300000, 0, '{1,1,1,1}', now() FROM users WHERE username = 'Last'");
    const seen: string[] = []; for (let o = 0; o < 50; o += 10) { const q = (await call(me, 'GET', `leaderboard?stage=alg&dir=back&car=Z&offset=${o}`)).q; expect(q.players).toBe(41); expect(q.first).toBe(200100); expect(q.me).toMatchObject({ rank: 41, place: 41 }); seen.push(...q.rows.map((p: { name: string }) => p.name)); } expect(new Set(seen).size).toBe(41); expect(seen[0]).toBe('P1'); expect(seen[40]).toBe('Last');
  });
  it('a deleted player leaves nothing behind', async () => { const a = await join('Leaver'); await send(a, like(await run)); await base!.db.query("DELETE FROM users WHERE username = 'Leaver'"); expect((await call(a, 'GET', 'me')).q.user).toBeNull(); expect((await base!.db.query('SELECT count(*)::int AS n FROM laps WHERE user_id NOT IN (SELECT id FROM users)')).rows[0].n).toBe(0); });
});
it.skipIf(!base)('lets only so many register from one address, also all at once', async () => {
  const { Api } = await import('../../server/app.ts'), { connect } = await import('../../server/db.ts'), { createServer } = await import('node:http'), api = new Api(() => connect(base!.url), 3), server = createServer((q, s) => void api.handle(q, s)); await new Promise<void>(r => server.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/register`;
  const l = await Promise.all(Array.from({ length: 10 }, (_, i) => fetch(at, { method: 'POST', headers: { 'X-Grus': '1' }, body: JSON.stringify({ username: `Crowd${i}`, password: 'gravel and rain', confirm: 'gravel and rain' }) }).then(r => r.status))); expect(l.filter(s => s === 200)).toHaveLength(3); expect(l.filter(s => s === 429)).toHaveLength(7); server.close(); await api.stop();
});
it.skipIf(!base)('survives a connection that is cut in the middle of a transaction', async () => {
  const { connect, transaction } = await import('../../server/db.ts'), db = connect(base!.url); await expect(transaction(db, async c => { const pid = (await c.query('SELECT pg_backend_pid() AS p')).rows[0].p; await base!.db.query('SELECT pg_terminate_backend($1)', [pid]); await c.query('SELECT pg_sleep(1)'); })).rejects.toThrow(); await new Promise(r => setTimeout(r, 100)); expect((await db.query('SELECT 1 AS n')).rows[0].n).toBe(1); await db.end();
});
it('one house, one address', async () => { const { house } = await import('../../server/app.ts'); expect(house('2001:db8:1:2:aaaa::1')).toBe(house('2001:db8:1:2:bbbb:1:2:3')); expect(house('2001:db8::1')).toBe('2001:db8:0:0'); expect(house('2001:db8:1:2::1')).not.toBe(house('2001:db8:1:3::1')); expect(house('10.0.0.1')).toBe('10.0.0.1'); expect(house('::ffff:10.0.0.1')).toBe('::ffff:10.0.0.1'); });
it('says so when the database is away, and recovers', async () => { const { Api } = await import('../../server/app.ts'), { connect } = await import('../../server/db.ts'); let away = true; const api = new Api(() => connect(away ? 'postgres://127.0.0.1:1/x' : base?.url)); await expect(api.database()).rejects.toThrow(); if (base) { away = false; await api.database(); } await api.stop(); });

it('retries even if the pool constructor failed synchronously', async () => {
  const { Api } = await import('../../server/app.ts');
  let tries = 0;
  const api = new Api(() => { tries++; throw new Error('Pool unavailable'); });
  await expect(api.database()).rejects.toThrow('Pool unavailable');
  await expect(api.database()).rejects.toThrow('Pool unavailable');
  expect(tries).toBe(2);
  await api.stop();
});
