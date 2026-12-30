# Hosting GRUS for friends

Use the **launch/readiness** branch at the repository root. Vercel hosts the Vite build and one same-origin gateway. One Render service runs the Node API, and Neon keeps the PostgreSQL data. Cloudflare can replace Vercel if preferred.

The [predeployment audit](hosting-audit.md) lists fixes, local test results and checks that need live services.

    Browser ── HTTPS ── Vercel
                         ├── dist/                  game and assets
                         └── /api/* → api/grus.ts → Render → Neon

Players share leaderboards, personal ghosts across devices and cloud saves. They drive separately. Anyone who can reach the game can register, and leaderboard names and times are public. Use the host's access controls if the site should be private. Recordings get plausibility checks, but a modified client can still submit false times.

The gateway keeps cookies on the game origin and forwards only the game headers and session cookie. Render checks a shared secret and uses the address supplied by the gateway for rate limiting. One API instance owns the connection pool and attempt counters. Keep it at one replica. Horizontal scaling would require shared limits.

## First deployment

1. **Neon** — Create a PostgreSQL database for this game, preferably in Frankfurt near the Render service. Use its direct connection string (no `-pooler`) with a role that can create tables and indexes. Replace the parameters after the database name with `?sslmode=verify-full`. Keep the credentials private. The API applies numbered migrations automatically.
2. **Render** — Create a Blueprint from `launch/readiness` using [render.yaml](../render.yaml). Supply the connection string as `DATABASE_URL`. Render generates `PROXY_SECRET`. Save that value for the next step. Keep `API_ONLY=1`. The process refuses to start without both secrets. Leave `TRUST_PROXY` unset. Check the service's own `/api/up` for HTTP 200 and `/api/health` for HTTP 403. The second check confirms that clients cannot contact the database through the untrusted origin.
3. **Vercel** — Import this Git repository as Vite, using the repository root and the settings in [vercel.json](../vercel.json). Select `launch/readiness` as the Production branch in the project's environment settings. Verify the selected commit before adding credentials. Use the Git integration for the large asset tree. No local upload is needed.
4. Set the following variables **only for Production** in Vercel. Redeploy that branch after changing any value. Keep production credentials away from previews and use separate services for any preview with accounts.

| Vercel variable | Value |
|---|---|
| `API_ORIGIN` | HTTPS origin from Render, e.g. `https://grus-api.onrender.com`, without `/api` |
| `PROXY_SECRET` | The generated value from Render, exactly as stored there |
| `SITE_URL` (optional) | Public HTTPS game origin for the link preview image |

Never put `DATABASE_URL` on Vercel, or prefix a secret with `VITE_`. Keep local secrets, Vercel metadata and database backups out of Git. The Vercel function handles JSON and binary recordings. It has a 90-second limit to allow a sleeping API to start. Game assets go directly to the CDN.

## Before sharing the link

- Open the **Vercel** URL and check `/api/health` for HTTP 200 and `{"ok":true}`. An unconfigured gateway returns 503. If the API was asleep, allow about a minute and retry. A 403 here usually means the two secrets differ. Use `/api/up` for liveness checks. Repeated health checks keep the database awake.
- Open the game on a desktop browser. Register, drive a stage, and find the result on its leaderboard. In a separate browser profile, log in, confirm the record and load its ghost. Change a setup, return to the first browser and verify it syncs. Log out and confirm that the guest has no account records.
- Check browser network responses for `Cache-Control: no-store` on API replies and a `Secure`, `HttpOnly`, `SameSite=Lax` session cookie. Check a byte-range request to a music file for HTTP 206. On a shared computer, wait for the account screen to report all changes saved before logging out.
- Check current provider quotas before inviting more people. The static build is about 380 MB. First visits download tens of MB, and additional stages and music add traffic. Host limits and free plans change. The game remains playable locally if the API sleeps or is unavailable. Wait for sync to finish before clearing browser storage.

## Releases and recovery

- Use Node 24, run `npm ci`, `npm run build`, and the [database and browser checks](accounts.md#checks). Run `npm run test:routes` to validate recordings from every stage in both directions. This slow simulation needs no database.
- Check both hosts after each push. For incompatible route or car changes, hold the new frontend until the matching API is healthy. Use backwards-compatible migrations so an older deployment can still run. Roll the two services back to compatible revisions together if needed.
- Back up before schema changes and on a regular schedule. Use a matching or newer `pg_dump` with a secure libpq connection to the direct database. For example, with `PGSERVICE` configured locally and credentials in `~/.pgpass`, run `pg_dump -Fc -f grus-$(date +%F).dump`. Store the backup privately off-host. Test restoration into an empty **separate** database with `pg_restore --exit-on-error --no-owner --no-acl -d <restore-database> <dump-file>`. Verify users, records, ghost counts and migrations there before switching the API. A restore can revive revoked sessions and older passwords. Invalidate sessions and reapply any intervening account changes before reopening access.
- Use [player administration](accounts.md#who-runs-the-server) from a trusted machine. The database is the only durable copy of synced progress after logout. A recording takes roughly 0.1 MB per personal best per road, direction and car. Check storage and bandwidth usage.

## Cloudflare alternative

Use the same Render and Neon steps. With Node 24, run `npm ci`, `npx wrangler@4 login` and `npm run deploy` (this command targets **Cloudflare only**). Run `npx wrangler@4 secret put API_ORIGIN` and `npx wrangler@4 secret put PROXY_SECRET` and enter the values when prompted. Set `SITE_URL` in the local build environment and repeat the deploy for link previews. The worker serves the same API and handles byte ranges for songs. Without the secrets the game runs in guest mode.
