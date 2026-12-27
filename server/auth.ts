import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { type Client, type Db, transaction } from './db.ts';

export interface User { id: string; name: string }
/** Letters that the game can also write with a controller. */
const NAME = /^[A-Za-z0-9ÅÄÖåäö_-]{3,18}$/;
export const PASSWORD = { least: 8, most: 200 };
const N = 2 ** 15, R = 8, P = 1, LENGTH = 32;
/** How long a player stays logged in without coming back, in days. */
const DAYS = 90;

export const nameKey = (name: string): string => name.normalize('NFC').toLowerCase();
/** What is wrong with a new name or password, or null. */
export function objection(name: unknown, password: unknown, confirm: unknown): { field: 'username' | 'password' | 'confirm'; error: string } | null {
  if (typeof name !== 'string' || !NAME.test(name.normalize('NFC'))) return { field: 'username', error: 'A username has 3 to 18 letters, digits, - or _.' };
  if (typeof password !== 'string' || password.length < PASSWORD.least) return { field: 'password', error: `A password needs at least ${PASSWORD.least} characters.` };
  if (password.length > PASSWORD.most) return { field: 'password', error: 'This password is too long.' };
  if (nameKey(password) === nameKey(name)) return { field: 'password', error: 'The password must not be the username.' };
  if (password !== confirm) return { field: 'confirm', error: 'The two passwords are not the same.' };
  return null;
}

/** Too many at the door at once. */
export class Crowd extends Error {}
/** scrypt takes 32 MB and a while on purpose. Two at once: Node has four hands for such work, and the files of the game need some, too. */
let running = 0; const waiting: (() => void)[] = [];
async function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  if (waiting.length >= 60) throw new Crowd('too many passwords at once');
  if (running >= 2) await new Promise<void>(go => waiting.push(go)); else running++;
  try { return await new Promise((done, fail) => scrypt(password.normalize('NFC'), salt, LENGTH, { N: n, r, p, maxmem: 256 * n * r }, (e, k) => e ? fail(e) : done(k))); }
  finally { const next = waiting.shift(); if (next) next(); else running--; }
}
export async function hash(password: string): Promise<string> {
  const salt = randomBytes(16); return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${(await derive(password, salt, N, R, P)).toString('base64')}`;
}
/** Somebody who does not exist takes as long to refuse as a wrong password, so that nobody can find out who plays here. */
let nobody: Promise<string> | null = null;
export async function matches(password: string, stored: string | undefined): Promise<boolean> {
  const [, n, r, p, salt, key] = (stored ?? await (nobody ??= hash(randomBytes(16).toString('hex')).catch(e => { nobody = null; throw e; }))).split('$'), want = Buffer.from(key, 'base64');
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'base64'), Number(n), Number(r), Number(p)), want) && stored !== undefined;
}

/** Compares two words without telling by the time it takes how much of them is right. */
export const alike = (a: string, b: string): boolean => timingSafeEqual(digest(a), digest(b));
const digest = (token: string): Buffer => createHash('sha256').update(token).digest();
/** Starts a session and returns its token. The token itself is only in the player's browser. */
export async function open(db: Client, user: string): Promise<{ token: string; seconds: number }> {
  const token = randomBytes(32).toString('base64url');
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))', [digest(token), user, DAYS]);
  await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [user]);
  return { token, seconds: DAYS * 86400 };
}
/** Who this is. `renewed`: more than a day of the time was used up, it starts again. */
export async function whose(db: Db, token: string | undefined): Promise<{ user: User; renewed: number } | null> {
  if (!token || token.length > 100) return null; const key = digest(token);
  const r = (await db.query<User & { old: boolean }>("SELECT u.id, u.username AS name, s.expires_at < now() + make_interval(days => $2) AS old FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()", [key, DAYS - 1])).rows[0];
  if (!r) return null;
  if (r.old) await db.query('UPDATE sessions SET expires_at = now() + make_interval(days => $2) WHERE token_hash = $1', [key, DAYS]);
  return { user: { id: r.id, name: r.name }, renewed: r.old ? DAYS * 86400 : 0 };
}
export const close = async (db: Db | Client, token: string): Promise<void> => { await db.query('DELETE FROM sessions WHERE token_hash = $1', [digest(token)]); };

/** Lock the player before deleting sessions. Logins check the password hash again under this same lock. */
export async function resetPassword(db: Db, name: string, password: string): Promise<boolean> {
  const next = await hash(password);
  return transaction(db, async c => {
    const r = await c.query<{ id: string }>('UPDATE users SET password_hash = $2 WHERE username_key = $1 RETURNING id', [nameKey(name), next]);
    if (!r.rows[0]) return false;
    await c.query('DELETE FROM sessions WHERE user_id = $1', [r.rows[0].id]);
    return true;
  });
}

/** So many of a kind within a time. Kept in memory: good for one server, which is what this game has. */
export class Limiter {
  private seen = new Map<string, { n: number; until: number }>();
  private swept = 0;
  private oldest?: Iterator<string>;
  constructor(private most: number, private seconds: number, private clock: () => number = Date.now) {}
  private at(key: string): { n: number; until: number } {
    const now = this.clock(), e = this.seen.get(key);
    if (e && e.until > now) return e;
    if (e) this.seen.delete(key);
    if (this.seen.size > 10_000 && now - this.swept > 10_000) {
      this.swept = now;
      for (const [k, q] of this.seen) if (q.until <= now) this.seen.delete(k);
    }
    if (this.seen.size >= 50_000) {
      // A Map iterator sees later insertions. Starting a fresh one for each eviction
      // would scan the same deleted entries again and again.
      const oldest = (this.oldest ??= this.seen.keys()).next();
      if (!oldest.done) this.seen.delete(oldest.value);
    }
    const f = { n: 0, until: now + this.seconds * 1000 };
    this.seen.set(key, f);
    return f;
  }
  /** Seconds to wait, 0 if there is room. Asking leaves no trace. */
  wait(key: string): number { const e = this.seen.get(key); return e && e.until > this.clock() && e.n >= this.most ? Math.ceil((e.until - this.clock()) / 1000) : 0; }
  count(key: string): void { this.at(key).n++; }
  forget(key: string): void { this.seen.delete(key); }
}
