/**
 * For whoever runs the server. There are no mail addresses, so a forgotten password can only be replaced here.
 * npm run player -- list | password <name> | delete <name>
 */
import { randomBytes } from 'node:crypto';
import { hash, nameKey } from './auth.ts';
import { connect, migrate } from './db.ts';

const [what, name = ''] = process.argv.slice(2), db = connect(); await migrate(db);
if (what === 'list') {
  console.table((await db.query("SELECT username, created_at::date::text AS since, last_login_at::date::text AS last_login, (SELECT count(*)::int FROM laps l WHERE l.user_id = u.id) AS laps FROM users u ORDER BY created_at")).rows);
  console.log(`The database takes ${(Number((await db.query<{ n: string }>('SELECT pg_database_size(current_database()) AS n')).rows[0].n) / 1e6).toFixed(0)} MB. Most of it are the recordings, about 0.1 MB for each player's best run on a road with a car.`);
} else if (what === 'password' && name) {
  const password = randomBytes(9).toString('base64url'), r = await db.query('UPDATE users SET password_hash = $2 WHERE username_key = $1 RETURNING id', [nameKey(name), await hash(password)]);
  if (r.rowCount) { await db.query('DELETE FROM sessions WHERE user_id = $1', [r.rows[0].id]); console.log(`New password for ${name}: ${password}\nLogged out everywhere.`); } else { console.error(`Nobody is called ${name}`); process.exitCode = 1; }
} else if (what === 'delete' && name) {
  const r = await db.query('DELETE FROM users WHERE username_key = $1', [nameKey(name)]); if (r.rowCount) console.log(`${name} is gone, with all times and saves.`); else { console.error(`Nobody is called ${name}`); process.exitCode = 1; }
} else { console.error('npm run player -- list | password <name> | delete <name>'); process.exitCode = 1; }
await db.end();
