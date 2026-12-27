# Accounts, saves and leaderboards

Without an account the game works as it always did: everything stays in the browser and nothing about the player is sent. The game only knocks at `/api/health` once, so that a server that sleeps is up when somebody wants to log in. With one, the browser's save is kept alike on the server, and every finished run goes on the leaderboards.

## Setting it up

Needs Node 24 and PostgreSQL 13 or newer.

    npm ci
    cp .env.example .env          # Set DATABASE_URL in .env before continuing
    npm run db:setup              # Create the database and its tables. Safe to run again.
    npm run dev                   # Game and API on http://localhost:5173

A password can stand in `DATABASE_URL` or in `~/.pgpass`. If the role may not create databases, create an empty one by hand and run `db:setup` all the same.

## Putting it online

For Vercel or Cloudflare, Render and Neon, follow the [hosting guide](hosting.md). To serve the game on a machine of your own, run

    npm ci && npm run build
    npm start                     # Game and API on PORT, default 8080

One Node process serves both, so there is one address and no CORS. `npm start` brings the tables up to date before it listens. If the database is away, the game is served all the same, without accounts and leaderboards, until it is back. Put a proxy with HTTPS in front (Caddy, nginx, or what the host brings) and set `TRUST_PROXY=1`: then the session cookie is marked `Secure`
and the limits on attempts count the visitor's address, not the proxy's. Never set it without a proxy. The static files may also come from a CDN, as long as `/api` on the same address reaches this process. Back up the database (`pg_dump`): it is the only place where a player's save is safe.

With the files somewhere else, `API_ONLY=1` serves the API alone. `PROXY_SECRET` then keeps out everybody but the proxy that knows it (`api/grus.ts` or `deploy/worker.ts`), and that proxy is believed about the visitor's address in `X-Grus-Ip`. `/api/up` says whether the process lives and `/api/health` whether the database does; only the second one wakes the database.

The limits on attempts live in memory. That is right for one process; with several, each counts for itself.

## Who runs the server

    npm run player -- list
    npm run player -- password USERNAME   # Generate a new password and revoke all sessions
    npm run player -- delete USERNAME     # Permanently delete the player, times and saves

Replace `USERNAME` with the player's name. Only the operator can reset a password. The game collects no email addresses.

## What is kept

| Table | |
|---|---|
| `users` | Name and password hash (scrypt with a salt). "Ramme" and "ramme" are the same player |
| `sessions` | Hashes of the tokens in the players' cookies. 90 days, renewed by playing |
| `saves` | Five parts per player as JSON, each with a revision: `times`, `career`, `setups`, `settings`, `music` |
| `laps` | Every finished run: stage, direction, car, day or night, default or own tune, tyres, single stage or championship, time, penalty, sectors |
| `ghosts` | The recording of the best run for each stage, direction and car |

Changes to the tables go into a new numbered file in `server/migrations`. Never change one that has been published.

**Graphics settings stay in the browser**, with the measured speed of the computer: they fit the machine and not the player. Sharpness, mist, field of view and the other matters of taste do travel.

## How two browsers stay alike

The game reads and writes the browser's storage as before, so it never waits for a connection. `src/game/cloud.ts` watches what is written:

- A changed part is sent about a second later, never while somebody drives, and again until it has worked, also after the page was closed.
- The server takes a part only on top of the revision the browser knows. If another device was quicker, `src/game/saves.ts` puts both together: of times the best, of setups all that were not deleted, of the championship the side that has driven on, of settings what was changed.
- What other devices have done is fetched at the start, on the way back to the main menu, and when the tab is looked at again. A save is only exchanged on screens where nothing is being worked with.
- The answer to a login holds the whole save, so the game changes from one player to the other in a single step. If the response is lost, the browser keeps its current save. The server may already have created a session. Retrying registration with the same details can recover that account.
- Two tabs of one browser hear each other's changes and read them again before they write.
- Every account has its own save in the browser. Logging out sends pending changes and clears synced data. If a second tab writes during logout, its pending changes stay under that account until the next login. Explicitly discarding unsaved progress removes it. What was driven without an account stays apart. It comes along when a new account is registered; at a login the game asks. Only a championship stays behind if the account has one on its way already, and is there again after logging out.

## Leaderboards

For every stage, direction and car, or a group of cars, or all of them; by day, by night or both; with the default tune, an own one or both. Everybody counts once, with the best time that fits.

- **Default tune** is every setup that comes with the cars (Factory, Tarmac, Gravel, Ice, Drift). **Own tune** is anything the player has changed. The choice of tyres alone does not make a tune an own one; tyres that are unusual for the road are named.
- Penalties are part of the time. A stage of the championship that was given up is not a run and does not count.
- The browser sends the recording of the run and the server reads the time out of it (`server/laps.ts`). It refuses a run whose recording does not cover the whole road, has the wrong length, jumps without a penalty, or is a quarter faster than gold.
- **This is not proof against cheating.** The game runs in the player's browser, so somebody who changes the program can still forge a recording. For that the server would have to drive the run again from the inputs. Until then `npm run player -- delete` or a line of SQL has to do.

## Checks

Use Node 24 and run `npm ci`. Set `TEST_DATABASE_URL` to a **local test cluster** with a role that can connect to `postgres` and create databases. Each test file creates and drops its own randomly named database. The suite never derives test destinations from the game's `DATABASE_URL`. An explicit connection failure fails the suite. Without the variable it tries localhost and skips database tests if unavailable.

    TEST_DATABASE_URL=postgres://localhost:5432/postgres npm run test:server
    TEST_DATABASE_URL=postgres://localhost:5432/postgres npm test
    npm run test:routes

For browser checks, install Playwright locally (`npm install --no-save --package-lock=false playwright`) and use `npx playwright install chromium` or set `CHROMIUM_PATH` to an installed Chromium executable. Use a disposable database for this separate test server. The browser test creates accounts, saves and runs.

    npm run build
    export DATABASE_URL=postgres://localhost:5432/grus_e2e
    npm run db:setup
    HOST=127.0.0.1 PORT=4173 npm start

In another terminal run the following. On slower hosts run the account scenarios separately by appending `forms`, `tabs` or `drive`.

    npx tsx tests/visual/accounts.ts http://127.0.0.1:4173/
    npx tsx tests/visual/boot.ts http://127.0.0.1:4173/
