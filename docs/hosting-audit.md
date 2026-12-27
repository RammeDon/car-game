# GRUS predeployment audit

Scope covers the changes on `launch/readiness` from `de37a59` for a small group of friends. The release target is a shared leaderboard, personal cloud saves and personal ghost replays. Drivers race separately.

## Release blockers addressed

| Finding | Change | Regression coverage |
| --- | --- | --- |
| The branch only configured Cloudflare for the frontend. The browser needs a same-origin API. | Added Vercel routes, a Node 24 gateway and a production branch selection for Render. Kept Render and Neon so one server owns the pool and rate limits. | Production build, gateway tests and Chromium through locally served build output |
| The proxy could pass unrelated cookies and headers. Missing configuration could expose the API. | Restricted forwarded headers, cookies, origins and response types. Required the API credentials at startup. Disabled API caching. | `tests/server/deploy.test.ts` |
| Registering, opening a session and reading saves could partially succeed. Password changes could race login. | Made account creation and session replacement transactional. Rechecked credentials under a row lock and revoked sessions as part of password resets. Cleared abandoned password fields. | `tests/server/api.test.ts` and `tests/visual/accounts.ts` |
| An account change could leave the previous driver's best sectors visible on the same road. | Reloaded records from the active player's storage. Refreshed sessions on return to a tab. | `tests/physics/stability.test.ts` and browser account scenarios |
| Concurrent tabs, a full browser store or interrupted requests could lose saves or pending recordings. | Preserved pending changes through conflicts and logout, recovered interrupted signups and invalidated stale ghost data. | `tests/server/sync.test.ts` and browser account scenarios |
| Retries with a skewed device clock could duplicate runs or replace a recording. | Kept a stable retry key, rejected mismatched duplicates, checked recording metadata and bounded simultaneous uploads. | API regression tests and `npm run test:routes` |
| Integration tests could erase an existing schema. | Stopped deriving test targets from the game's database URL. Tests create fresh databases with random names and remove only those created for the run. | PostgreSQL integration suite |

## Verification

- Node 24 type checking and the local Vercel CLI production build passed. Vercel reported zero output validation problems. Both npm dependency audits reported zero known vulnerabilities.
- All 79 server tests passed with local PostgreSQL 19. The production API started with only runtime dependencies installed, migrated the database and served the compiled gateway. Direct API access without the shared secret returned 403.
- All 56 simulated drives passed the recording checks, one forward and one reverse drive on each of 28 stages. This samples two cars across the routes.
- Chromium passed 53 checks for accounts, two tabs, saves, guest transfer, leaderboard filters and ghost retrieval across profiles. These scenarios suppress parts of rendering. A separate WebGL check rendered the menu and forest stage and tested keyboard acceleration. All 11 startup and recovery checks passed, including retries after 33 interrupted asset requests.
- The full run reported 884 passes and five timeouts under concurrent load. All 60 tests in the four affected files passed together on rerun at their original time limits. The sound-effect test helper now uses one FFmpeg decoding thread for short clips. No sound assets or physics settings changed.

## Limits and launch checks

The [hosting guide](hosting.md) includes setup, browser checks, backup and recovery. No provider resources or live data were used in the audit. Before sharing a link, verify production HTTPS cookies, API routing, leaderboard and ghost access from a second browser, and media range responses on the actual CDN. Test a backup restore in a separate database.

Anyone with site access can register. Use host access controls for a private game. Leaderboard names and times are public to visitors. Recording checks cannot establish whether a player modified their client. Keep one API replica while rate limits are in memory. Allow for cold starts and check bandwidth quotas for the roughly 380 MB static build.
