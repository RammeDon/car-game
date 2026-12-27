/** The published game: the files of `dist` and the API behind it, on one address. npm run build && npm start
 * With API_ONLY=1 only the API: the files come from somewhere else, see docs/hosting.md. */
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { Api } from './app.ts';
import { apiOnly, env, ROOT, validateHost } from './config.ts';
import { file } from './files.ts';

const dist = join(ROOT, 'dist'), port = Number(env('PORT') ?? 8080), host = env('HOST') ?? '0.0.0.0', api = new Api(), alone = apiOnly();
validateHost();
if (!alone && !existsSync(join(dist, 'index.html'))) { console.error('The game is not built yet. Run: npm run build'); process.exit(1); }
// Without its database the game can still be played, and every question to the API tries again
await api.database().catch(e => console.error(`The database cannot be reached: ${e instanceof Error ? e.message : e}\nThere are no accounts and leaderboards until it can. If this is the first start: set DATABASE_URL (see .env.example) and run npm run db:setup`));
const server = createServer((req, res) => { void api.handle(req, res).then(done => { if (done) return; if (!alone) return file(dist, req, res); res.statusCode = 404; res.end('Not found'); }).catch(e => { console.error(e); res.destroy(); }); });
// A proxy keeps its lines open and uses them again. It must be the one that closes them, or now and then a question meets a closed door
server.keepAliveTimeout = 120_000; server.headersTimeout = 125_000;
server.listen(port, host, () => console.log(alone ? `The API of GRUS listens on port ${port}` : `GRUS is on http://localhost:${port}`));
// A new version is being put online, or somebody pressed Ctrl+C: finish what has been asked, then go
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => { server.close(() => void api.stop().then(() => process.exit(0))); server.closeIdleConnections(); setTimeout(() => process.exit(0), 8000).unref(); });
