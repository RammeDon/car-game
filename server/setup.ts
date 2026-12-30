/** Creates the database and its tables, or brings them up to date. Safe to run again at any time. npm run db:setup */
import { databaseUrl } from './config.ts';
import { connect, createDatabase, migrate } from './db.ts';

const at = new URL(databaseUrl()), name = at.pathname.slice(1);
try {
  console.log(await createDatabase() ? `Created the database ${name}` : `The database ${name} is there`);
  const db = connect(), done = await migrate(db); await db.end();
  console.log(done.length ? `Applied ${done.join(', ')}` : 'All tables are up to date');
} catch (e) { console.error(`Could not set up ${name} on ${at.host}: ${e instanceof Error ? e.message || (e as { code?: string }).code : e}\nCheck DATABASE_URL, see .env.example`); process.exit(1); }
