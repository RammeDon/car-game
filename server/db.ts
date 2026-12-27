import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { databaseUrl, ROOT } from './config.ts';

export type Db = pg.Pool;
export type Client = pg.PoolClient;
const FOLDER = join(ROOT, 'server/migrations');

/** Creates the tables, or brings them up to date. Every file in `migrations` runs once, in the order of its name. Two servers that start together do not get in each other's way. */
export async function migrate(db: Db): Promise<string[]> {
  const done: string[] = [];
  await transaction(db, async c => {
    await c.query('SELECT pg_advisory_xact_lock(7205501)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const known = new Set((await c.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map(r => r.name));
    for (const name of readdirSync(FOLDER).filter(f => f.endsWith('.sql')).sort()) {
      if (known.has(name)) continue;
      await c.query(readFileSync(join(FOLDER, name), 'utf8'));
      await c.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      done.push(name);
    }
  });
  return done;
}

/** All of it or nothing. */
export async function transaction<T>(db: Db, work: (c: Client) => Promise<T>): Promise<T> {
  const c = await db.connect(); let broken: Error | undefined;
  // The pool listens for a lost connection only while nobody uses it. Unheard, the error would end the whole server
  const lost = (e: Error): void => { broken = e; }; c.on('error', lost);
  try {
    await c.query('BEGIN');
    const out = await work(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch((r: Error) => { broken = r; });
    throw e;
  } finally { c.off('error', lost); c.release(broken); }
}

export function connect(url = databaseUrl()): Db {
  const db = new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30_000, statement_timeout: 15_000, query_timeout: 20_000 }); // the second one is ours, for poolers that ignore the first
  // An idle connection that breaks must not take the server with it. The next query opens another one.
  db.on('error', e => console.error('Database connection lost:', e.message));
  return db;
}

/** Creates the database itself if the server does not have it yet. Returns whether it did. */
export async function createDatabase(url = databaseUrl()): Promise<boolean> {
  const at = new URL(url), name = decodeURIComponent(at.pathname.slice(1));
  if (!name) throw new Error('DATABASE_URL has no name of a database at its end');
  at.pathname = '/postgres';
  const c = new pg.Client({ connectionString: at.href, connectionTimeoutMillis: 5000 }); await c.connect();
  try {
    if ((await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])).rowCount) return false;
    await c.query(`CREATE DATABASE ${c.escapeIdentifier(name)} ENCODING 'UTF8' TEMPLATE template0`);
    return true;
  } finally { await c.end(); }
}
