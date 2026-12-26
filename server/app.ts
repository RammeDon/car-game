import type { IncomingMessage, ServerResponse } from 'node:http';
import { CARS } from '../src/game/cars.ts';
import { STAGES } from '../src/game/stages.ts';
import { alike, close, Crowd, hash, Limiter, matches, nameKey, objection, open, PASSWORD, type User, whose } from './auth.ts';
import { behindProxy, proxySecret } from './config.ts';
import { connect, type Db, migrate, transaction } from './db.ts';
import { type Lap, MOST_BYTES, readLap, Refused } from './laps.ts';

/** An answer that is not the one hoped for. `error` is shown to the player as it stands. */
class Failure extends Error { constructor(readonly status: number, readonly error: string, readonly more: Record<string, unknown> = {}) { super(error); } }
interface Ask { req: IncomingMessage; res: ServerResponse; url: URL; ip: string; secure: boolean; db: Db }
type Answer = Record<string, unknown> | Buffer;

export const SLOTS = ['settings', 'times', 'setups', 'career', 'music'] as const;
/** The fullest list of times there can be is 1.2 MB: every road both ways with every car, ten runs each. The other parts stay far below their limit. */
const MOST_SAVE: Record<string, number> = { times: 1_500_000, setups: 500_000, career: 500_000, settings: 50_000, music: 50_000 }, COOKIE = 'grus_session', PAGE = 10;
const GROUPS = ['Z', 'X', 'S'];

async function body(req: IncomingMessage, most: number): Promise<Buffer> {
  const parts: Buffer[] = []; let n = 0;
  if (Number(req.headers['content-length']) > most) throw new Failure(413, 'Too large.');
  for await (const c of req) { n += (c as Buffer).length; if (n > most) throw new Failure(413, 'Too large.'); parts.push(c as Buffer); }
  return Buffer.concat(parts);
}
async function json(req: IncomingMessage, most = 10_000): Promise<Record<string, unknown>> {
  const b = await body(req, most); try { const q: unknown = JSON.parse(b.toString('utf8')); if (q && typeof q === 'object' && !Array.isArray(q)) return q as Record<string, unknown>; } catch { /* the same answer as below */ }
  throw new Failure(400, 'This request could not be read.');
}
const cookie = (req: IncomingMessage): string | undefined => req.headers.cookie?.split(';').map(c => c.trim()).find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
/** Whoever has an IPv6 address has a whole street of them: the first half is the house. */
export const house = (ip: string): string => { if (!ip.includes(':') || ip.includes('.')) return ip; const [a, b] = ip.split('::'), l = a.split(':'), r = b === undefined ? [] : b.split(':'); return [...l, ...Array<string>(Math.max(0, b === undefined ? 0 : 8 - l.length - r.length)).fill('0'), ...r].slice(0, 4).map(q => parseInt(q || '0', 16).toString(16)).join(':'); };
const setCookie = (a: Ask, token: string, seconds: number): void => { a.res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${a.secure ? '; Secure' : ''}`); };

/** All answers of `/api`. The database is opened, and its tables brought up to date, with the first question. */
export class Api {
  private ready: Promise<Db> | null = null;
  private wrong = new Limiter(10, 900); private wrongHere = new Limiter(50, 900); private joined: Limiter; private driven = new Limiter(400, 600); private written = new Limiter(300, 600);
  /** `joins`: new accounts an hour from one address. */
  constructor(private make: () => Db = connect, joins = 20) { this.joined = new Limiter(joins, 3600); }
  database(): Promise<Db> {
    return this.ready ??= (async () => { const db = this.make(); try { await migrate(db); return db; } catch (e) { this.ready = null; await db.end().catch(() => undefined); throw e; } })();
  }
  async stop(): Promise<void> { const r = this.ready; this.ready = null; await (await r?.catch(() => null))?.end(); }

  /** Answers everything under `/api`. Returns false for other addresses. */
  async handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    let url: URL; try { url = new URL(req.url ?? '/', 'http://game'); } catch { return false; }
    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) return false;
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (status: number, what: Answer): void => { if (res.headersSent) { res.end(); return; } res.statusCode = status; const raw = Buffer.isBuffer(what); res.setHeader('Content-Type', raw ? 'application/octet-stream' : 'application/json; charset=utf-8'); if (!req.complete) res.setHeader('Connection', 'close'); res.end(raw ? what : JSON.stringify(what)); };
    try {
      // For the host's own check whether this process lives. It must neither need the database nor wake it
      if (url.pathname === '/api/up') { send(200, { ok: true }); return true; }
      const word = proxySecret(), ours = word !== undefined && alike(String(req.headers['x-grus-proxy'] ?? ''), word); if (word !== undefined && !ours) throw new Failure(403, 'This address is not the game.');
      // A foreign page can make a browser send a form, but not with a header of its own
      if (req.method !== 'GET' && req.headers['x-grus'] !== '1') throw new Failure(403, 'This request did not come from the game.');
      let db: Db; try { db = await this.database(); } catch (e) { console.error('Database not available:', e instanceof Error ? e.message : e); throw new Failure(503, 'The server cannot reach its database right now.'); }
      const proxy = behindProxy(), last = (h: string): string | undefined => proxy ? String(req.headers[h] ?? '').split(',').pop()!.trim() || undefined : undefined;
      send(200, await this.answer({ req, res, url, db, ip: house(ours && String(req.headers['x-grus-ip'] ?? '') || last('x-forwarded-for') || req.socket.remoteAddress || ''), secure: ours || last('x-forwarded-proto') === 'https' }));
    } catch (e) {
      if (e instanceof Failure) send(e.status, { error: e.error, ...e.more });
      else if (e instanceof Crowd) send(503, { error: 'Many people are at the door right now. Try again in a moment.' });
      else { console.error(`${req.method} ${url.pathname}`, e); send(500, { error: 'Something went wrong on the server.' }); }
    }
    return true;
  }
  private answer(a: Ask): Promise<Answer> {
    const what = `${a.req.method} ${a.url.pathname.slice(4)}`;
    switch (what) {
      case 'GET /health': return a.db.query('SELECT 1').then(() => ({ ok: true }));
      case 'POST /register': return this.register(a);
      case 'POST /login': return this.login(a);
      case 'POST /logout': return this.logout(a);
      case 'GET /me': return this.maybe(a).then(user => ({ user }));
      case 'GET /saves': return this.saves(a);
      case 'POST /laps': return this.lap(a);
      case 'GET /leaderboard': return this.leaderboard(a);
      case 'GET /ghosts': return this.ghosts(a);
      case 'GET /ghost': return this.ghost(a);
    }
    const slot = /^PUT \/saves\/(\w+)$/.exec(what)?.[1]; if (slot && (SLOTS as readonly string[]).includes(slot)) return this.save(a, slot);
    throw new Failure(404, 'There is nothing here.');
  }

  // ---- Who is it ----
  private async maybe(a: Ask): Promise<User | null> { const token = cookie(a.req), w = await whose(a.db, token); if (w?.renewed) setCookie(a, token!, w.renewed); return w?.user ?? null; }
  /** The game says for which player it speaks. In another tab somebody else may have logged in since: their save must not be touched. */
  private async user(a: Ask): Promise<User> { const u = await this.maybe(a), as = a.req.headers['x-player']; if (!u || typeof as === 'string' && as !== u.id) throw new Failure(401, 'You are logged out.'); return u; }
  private async register(a: Ask): Promise<Answer> {
    const q = await json(a.req), no = objection(q.username, q.password, q.confirm); if (no) throw new Failure(422, no.error, { field: no.field });
    const wait = this.joined.wait(a.ip); if (wait) throw new Failure(429, 'Too many new accounts from here. Try again later.');
    const name = (q.username as string).normalize('NFC'), taken = (): Failure => new Failure(409, 'This username is taken.', { field: 'username' });
    if ((await a.db.query('SELECT 1 FROM users WHERE username_key = $1', [nameKey(name)])).rowCount) throw taken();
    if (this.joined.wait(a.ip)) throw new Failure(429, 'Too many new accounts from here. Try again later.'); this.joined.count(a.ip); // before the slow part, or many at once would slip through
    const r = await a.db.query<User>('INSERT INTO users (username, username_key, password_hash) VALUES ($1, $2, $3) ON CONFLICT (username_key) DO NOTHING RETURNING id, username AS name', [name, nameKey(name), await hash(q.password as string)]);
    if (!r.rows[0]) throw taken(); return this.enter(a, r.rows[0]);
  }
  private async login(a: Ask): Promise<Answer> {
    const q = await json(a.req); if (typeof q.username !== 'string' || typeof q.password !== 'string' || !q.username || !q.password) throw new Failure(422, 'Enter your username and password.', { field: q.username ? 'password' : 'username' });
    // By name and address together: nobody can lock somebody else out
    const who = `${nameKey(q.username).slice(0, 40)} ${a.ip}`, wait = this.wrongHere.wait(a.ip) || this.wrong.wait(who); if (wait) throw new Failure(429, `Too many attempts. Try again in ${Math.ceil(wait / 60)} minutes.`);
    this.wrong.count(who); this.wrongHere.count(a.ip); // counted before the slow check, or many at once would slip through
    const r = q.password.length <= PASSWORD.most ? (await a.db.query<User & { password_hash: string }>('SELECT id, username AS name, password_hash FROM users WHERE username_key = $1', [nameKey(q.username)])).rows[0] : undefined;
    if (!await matches(q.password.slice(0, PASSWORD.most), r?.password_hash)) throw new Failure(401, 'Wrong username or password.', { field: 'password' });
    this.wrong.forget(who); return this.enter(a, r!);
  }
  private async enter(a: Ask, u: User): Promise<Answer> {
    const old = cookie(a.req); if (old) await close(a.db, old); const s = await open(a.db, u.id); setCookie(a, s.token, s.seconds); return { user: { id: u.id, name: u.name }, saves: await this.kept(a.db, u.id) }; // all at once: a browser that knows who plays but not what is saved could overwrite it
  }
  private async logout(a: Ask): Promise<Answer> { const t = cookie(a.req), as = a.req.headers['x-player'], w = await whose(a.db, t); if (w && typeof as === 'string' && as !== w.user.id) return {}; /* another tab has logged somebody else in */ if (t) await close(a.db, t); setCookie(a, '', 0); return {}; }

  // ---- What a player has saved ----
  private async saves(a: Ask): Promise<Answer> {
    const u = await this.user(a); return { user: u, saves: await this.kept(a.db, u.id) };
  }
  private async kept(db: Db, id: string): Promise<Record<string, unknown>> { const r = await db.query<{ slot: string; rev: number; data: unknown }>('SELECT slot, rev, data FROM saves WHERE user_id = $1', [id]); return Object.fromEntries(r.rows.map(q => [q.slot, { rev: q.rev, data: q.data }])); }
  /** Written only on top of the state the browser knows. Otherwise it gets the newer one, puts both together and tries again. */
  private async save(a: Ask, slot: string): Promise<Answer> {
    const u = await this.user(a); if (this.written.wait(u.id)) throw new Failure(429, 'Too much at once.'); this.written.count(u.id); const q = await json(a.req, MOST_SAVE[slot]); if (!Number.isInteger(q.base) || (q.base as number) < 0 || !q.data || typeof q.data !== 'object' || Array.isArray(q.data)) throw new Failure(400, 'This request could not be read.');
    const data = JSON.stringify(q.data); if (/\\u(0000|d[89a-f]..)/i.test(data)) throw new Failure(400, 'This request could not be read.'); // Postgres cannot keep it
    const r = q.base === 0
      ? await a.db.query<{ rev: number }>('INSERT INTO saves (user_id, slot, data) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING rev', [u.id, slot, data])
      : await a.db.query<{ rev: number }>('UPDATE saves SET data = $3, rev = rev + 1, updated_at = now() WHERE user_id = $1 AND slot = $2 AND rev = $4 RETURNING rev', [u.id, slot, data, q.base]);
    if (r.rows[0]) return { rev: r.rows[0].rev };
    const now = (await a.db.query<{ rev: number; data: unknown }>('SELECT rev, data FROM saves WHERE user_id = $1 AND slot = $2', [u.id, slot])).rows[0];
    throw new Failure(409, 'Saved on another device in the meantime.', now ?? { rev: 0, data: null });
  }

  // ---- Laps ----
  private async lap(a: Ask): Promise<Answer> {
    const u = await this.user(a); if (this.driven.wait(u.id)) throw new Failure(429, 'Too many runs at once.'); this.driven.count(u.id);
    const bytes = await body(a.req, MOST_BYTES); let l: Lap; try { l = await readLap(bytes); } catch (e) { if (e instanceof Refused) throw new Failure(422, 'This run does not count.', { why: e.message }); throw e; }
    await transaction(a.db, async c => {
      await c.query('INSERT INTO laps (user_id, stage, dir, car, night, tune, setup_name, tyres, mode, total_ms, penalty_ms, sectors_ms, driven_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) ON CONFLICT (user_id, driven_at) DO NOTHING',
        [u.id, l.stage, l.dir, l.car, l.night, l.tune, l.setup, l.tyres, l.mode, l.total, l.penalty, l.sectors, new Date(l.at)]);
      await c.query('INSERT INTO ghosts AS g (user_id, key, total_ms, bytes) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, key) DO UPDATE SET total_ms = excluded.total_ms, bytes = excluded.bytes WHERE g.total_ms > excluded.total_ms', [u.id, l.key, l.total, bytes]);
    });
    const b = await this.board(a.db, u.id, { stage: l.stage, dir: l.dir, cars: [l.car], night: null, tune: null }, 0, 0);
    return { lap: { stage: l.stage, dir: l.dir, car: l.car, total: l.total }, rank: b.me?.rank ?? null, best: b.me?.total ?? null, players: b.players };
  }
  /** Everybody counts once, with the best time that fits. */
  private async board(db: Db, me: string | null, f: { stage: string; dir: string; cars: string[] | null; night: boolean | null; tune: string | null }, offset: number, limit: number) {
    const r = await db.query<{ rank: number; place: number; players: number; mine: boolean; name: string; car: string; night: boolean; tune: string; tyres: string; mode: string; total: number; penalty: number; at: Date }>(`
      WITH best AS (
        SELECT DISTINCT ON (user_id) * FROM laps
        WHERE stage = $1 AND dir = $2 AND ($3::text[] IS NULL OR car = ANY ($3)) AND ($4::boolean IS NULL OR night = $4) AND ($5::text IS NULL OR tune = $5)
        ORDER BY user_id, total_ms, driven_at, id
      ), ranked AS (
        SELECT *, (rank() OVER (ORDER BY total_ms))::int AS rank, (row_number() OVER (ORDER BY total_ms, driven_at, id))::int AS place, (count(*) OVER ())::int AS players FROM best
      )
      SELECT r.rank, r.place, r.players, r.user_id IS NOT DISTINCT FROM $6::uuid AS mine, u.username AS name, r.car, r.night, r.tune, r.tyres, r.mode, r.total_ms AS total, r.penalty_ms AS penalty, r.driven_at AS at
      FROM ranked r JOIN users u ON u.id = r.user_id
      WHERE r.place > $7 AND r.place <= $7 + $8 OR r.user_id = $6::uuid OR r.place = 1
      ORDER BY r.place`, [f.stage, f.dir, f.cars, f.night, f.tune, me, offset, limit]);
    const row = ({ players: _p, at, ...q }: typeof r.rows[0]) => ({ ...q, at: at.getTime() });
    return { players: r.rows[0]?.players ?? 0, first: r.rows[0]?.total ?? null, me: r.rows.filter(q => q.mine).map(row)[0] ?? null, rows: r.rows.filter(q => q.place > offset && q.place <= offset + limit).map(row) };
  }
  private async leaderboard(a: Ask): Promise<Answer> {
    const q = a.url.searchParams, stage = q.get('stage') ?? '', dir = q.get('dir') ?? 'forward', car = q.get('car') ?? 'all', light = q.get('light') ?? 'all', tune = q.get('tune') ?? 'all', offset = Number(q.get('offset') ?? 0);
    const cars = car === 'all' ? null : GROUPS.includes(car) ? CARS.filter(c => c.group === car).map(c => c.id) : CARS.some(c => c.id === car) ? [car] : undefined;
    if (!STAGES.some(s => s.id === stage) || !['forward', 'back'].includes(dir) || cars === undefined || !['all', 'day', 'night'].includes(light) || !['all', 'default', 'own'].includes(tune) || !Number.isInteger(offset) || offset < 0 || offset > 1e6) throw new Failure(400, 'There is no such leaderboard.');
    const me = await this.maybe(a); return { ...await this.board(a.db, me?.id ?? null, { stage, dir, cars, night: light === 'all' ? null : light === 'night', tune: tune === 'all' ? null : tune }, offset, PAGE), offset, page: PAGE };
  }
  /** Which of the player's best runs have a recording here. The recordings themselves are fetched one by one when they are wanted. */
  private async ghosts(a: Ask): Promise<Answer> {
    const u = await this.user(a), r = await a.db.query<{ key: string; total: number }>('SELECT key, total_ms AS total FROM ghosts WHERE user_id = $1', [u.id]); return { ghosts: Object.fromEntries(r.rows.map(g => [g.key, g.total])) };
  }
  private async ghost(a: Ask): Promise<Answer> {
    const u = await this.user(a), r = await a.db.query<{ bytes: Buffer }>('SELECT bytes FROM ghosts WHERE user_id = $1 AND key = $2', [u.id, a.url.searchParams.get('key') ?? '']); if (!r.rows[0]) throw new Failure(404, 'There is no such recording.'); return r.rows[0].bytes;
  }
}
