# Accounts, saves and leaderboards

Without an account the game works as it always did: everything stays in the browser and nothing about the player is sent. The game only knocks at `/api/health` once, so that a server that sleeps is up when somebody wants to log in. With one, the browser's save is kept alike on the server, and every finished run goes on the leaderboards.

## Setting it up

Needs Node 22 or newer and PostgreSQL 13 or newer.

    cp .env.example .env          then put the address of the database into DATABASE_URL
    npm run db:setup              creates the database and its tables; safe to run again
    npm run dev                   the game with its API on http://localhost:5173

A password can stand in `DATABASE_URL` or in `~/.pgpass`. If the role may not create databases, create an empty one by hand and run `db:setup` all the same.

## Putting it online

For free, on three hosts: [hosting.md](hosting.md). On a machine of your own:

    npm ci && npm run build
    npm start                     game and API on PORT, 8080 if nothing is set

One Node process serves both, so there is one address and no CORS. `npm start` brings the tables up to date before it listens. If the database is away, the game is served all the same, without accounts and leaderboards, until it is back. Put a proxy with HTTPS in front (Caddy, nginx, or what the host brings) and set `TRUST_PROXY=1`: then the session cookie is marked `Secure`
and the limits on attempts count the visitor's address, not the proxy's. Never set it without a proxy. The static files may also come from a CDN, as long as `/api` on the same address reaches this process. Back up the database (`pg_dump`): it is the only place where a player's save is safe.

With the files somewhere else, `API_ONLY=1` serves the API alone. `PROXY_SECRET` then keeps out everybody but the proxy that knows it (`deploy/worker.ts`), and that proxy is believed about the visitor's address in `X-Grus-Ip`. `/api/up` says whether the process lives and `/api/health` whether the database does; only the second one wakes the database.

The limits on attempts live in memory. That is right for one process; with several, each counts for itself.

## Who runs the server

    npm run player -- list
    npm run player -- password <name>     a new random password, and logged out everywhere
    npm run player -- delete <name>       with all times and saves

There are no mail addresses, so nobody can reset a password but you.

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
- The answer to a login holds the whole save, so the game changes from one player to the other in a single step. If that answer does not arrive, nothing has happened.
- Two tabs of one browser hear each other's changes and read them again before they write.
- Every account has its own save in the browser. Logging out sends everything first, then removes it. What was driven without an account stays apart. It comes along when a new account is registered; at a login the game asks. Only a championship stays behind if the account has one on its way already, and is there again after logging out.

## Leaderboards

For every stage, direction and car, or a group of cars, or all of them; by day, by night or both; with the default tune, an own one or both. Everybody counts once, with the best time that fits.

- **Default tune** is every setup that comes with the cars (Factory, Tarmac, Gravel, Ice, Drift). **Own tune** is anything the player has changed. The choice of tyres alone does not make a tune an own one; tyres that are unusual for the road are named.
- Penalties are part of the time. A stage of the championship that was given up is not a run and does not count.
- The browser sends the recording of the run and the server reads the time out of it (`server/laps.ts`). It refuses a run whose recording does not cover the whole road, has the wrong length, jumps without a penalty, or is a quarter faster than gold.
- **This is not proof against cheating.** The game runs in the player's browser, so somebody who changes the program can still forge a recording. For that the server would have to drive the run again from the inputs. Until then `npm run player -- delete` or a line of SQL has to do.

## Checks

    npm run test:server                       API and sync against a real Postgres. They use databases of their own, `<name>_test_api` and `<name>_test_sync`, and empty them. Without Postgres they are left out
    npx vitest run tests/server/deploy.test.ts   the worker in front of the API: who is let in, and whose attempts are counted
    npx tsx tests/visual/accounts.ts          the same in a browser: drives a whole stage, registers, looks for the time, logs in somewhere else, opens two tabs. See the head of the file
