# Hosting for nothing

Three free plans, each for what it is good at. Checked against the providers' own pages in December 2026; look again before you rely on a number.

| Part | Where | Why there | What the free plan allows |
|---|---|---|---|
| The game, 370 MB of files | [Cloudflare Workers](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | A first visit loads about 80 MB. Here the files cost nothing, however many come | Files without a limit, 25 MB each, 20,000 of them. 100,000 questions to the API a day |
| The API, one Node process | [Render](https://render.com/docs/free) | Passwords and recordings take more processor time than a free Worker gives | 750 hours a month, 512 MB, 5 GB of traffic a month. Sleeps after 15 minutes, up in about a minute |
| PostgreSQL | [Neon](https://neon.com/docs/introduction/plans) | Render deletes its own free database after 30 days | 1 GB of data. A month: 5 GB of traffic and 100 CU-hours, which are 400 hours awake at the smallest size. Sleeps after 5 minutes, up in a moment |

    browser ── https://grus.<you>.workers.dev ── files: Cloudflare
                                              └─ /api: deploy/worker.ts ── Render ── Neon

The browser knows one address, so the session cookie stays as it is and there is no CORS. The worker and the API share a word, `PROXY_SECRET`: the API answers nobody without it, and believes only the worker about the visitor's address, which the limits on attempts count.

**What a sleeping server means.** The game itself never waits for it. It wakes the API as soon as somebody opens the page, so it is mostly up before anybody has typed a name. Whoever is quicker reads that the server is being woken. Runs and saves wait in the browser until they have arrived.

## Setting it up, once

Do it in this order. About half an hour, most of it waiting.

1. **Neon.** Create a project, PostgreSQL 17 or newer, in Frankfurt (AWS eu-central-1). Copy the connection string, the direct one without `-pooler`, and replace everything from the `?` on with `?sslmode=verify-full`. There is nothing to set up inside: the API makes its tables when it starts.
2. **Render.** New, Blueprint, choose this repository and the branch to publish. It reads `render.yaml` and asks for `DATABASE_URL`: the string from Neon. When it is up, open `https://<name>.onrender.com/api/up`; it should say `{"ok":true}`. Copy the value of `PROXY_SECRET` from the page Environment.
3. **Cloudflare.** On your own computer:

        npm ci
        npx wrangler@4 login
        npm run deploy
        npx wrangler@4 secret put API_ORIGIN
        npx wrangler@4 secret put PROXY_SECRET

   The last two ask for a value: first `https://<name>.onrender.com`, then the word from Render. Nothing else goes on those lines. The first upload takes a few minutes, later ones send only what has changed, and at its end stands the address of the game.
   For the picture that chat programs show beside a link, write that address into `.env` as `SITE_URL=https://grus.<you>.workers.dev` and run `npm run deploy` once more.
4. **Try it.** Open the address, register, drive a stage, find yourself on the leaderboard. `/api/health` says whether the database answers. Do not let a monitor ask it: the database would never sleep and use up its hours.

## A new version

Push the branch first: Render takes it by itself if something under `server` or `src` has changed. When it is up, `npm run deploy`. In the other order the API may not know a new road or car yet and would refuse runs on it. A game that is open somewhere asks its player to reload when it needs files that are gone.

## Looking after it

- **Back up the database.** Neon's free plan can go back 6 hours and no more. Once a week, and before every change to the tables, with a `pg_dump` at least as new as the database:

        pg_dump "postgresql://…/neondb?sslmode=verify-full&sslrootcert=system" -Fc -f grus-$(date +%F).dump

  The end `&sslrootcert=system` is for `pg_dump` alone and does not belong into `DATABASE_URL`.
- **Players.** `DATABASE_URL="<connection string>" npm run player -- list` shows them and how full the database is. The same with `password <name>` and `delete <name>`: there are no mail addresses, so only you can help somebody who has forgotten a password.
- **Room.** A recording is about 0.1 MB, and one is kept for each player's best run on a road, direction and car. 1 GB holds about 9,000 of them.
- **Behind the free plans.** When Render or Neon has used up its month, accounts and leaderboards are away until the next one, and the game goes on without them. The first thing worth paying for is an API that does not sleep.

## The other ways

- **Your own computer and a tunnel:** `npm run build && TRUST_PROXY=1 npm start`, then `cloudflared tunnel --url http://localhost:8080`. No accounts anywhere, good for one evening with friends. The address changes every time, and it is only there while the computer is on.
- **A free machine at Oracle:** everything in one place and never asleep, but you look after Linux, Postgres and HTTPS yourself. It wants a credit card, was cut to half its size in 2026, and idle machines may be taken back.
- **Everything on Render:** 5 GB a month are about 60 first visits.
- **Without accounts:** Cloudflare alone, without the two secrets. Accounts and leaderboards then say that they are not set up.
