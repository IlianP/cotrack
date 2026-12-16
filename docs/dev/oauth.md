# OAuth: open endpoints and connected apps

Developer notes moved out of `CLAUDE.md` (A174): `src/oauth.js` is security-relevant – changes there go through a branch + PR. The guard rails stay in `CLAUDE.md`.

- OAuth: open endpoints and connected apps (W6, W7, I25, migration 0012). `/register` and the consent page answer anyone,
  so `src/oauth.js` limits them (`LIMITS`: registrations and wrong user tokens, per address and overall; `reserve` checks and
  counts in one statement per counter, so parallel requests cannot pass together; a right token gives its attempt back
  (`release`), a refused request writes nothing; without migration 0012 nothing is limited) and removes clients that
  never connected after a week. The human sees and ends connections in ☰ → Verbundene Apps (`openConnections` in `src/ui.html`;
  `GET/DELETE /api/oauth/connections[/:id]` in `src/worker.js`, user token only, never a guest; `listConnections`,
  `endConnections`). `issueTokens` writes a new token pair only while the code or refresh token it is given for still exists,
  in one transaction (`spent`) – an ended connection is not brought back by a refresh already on its way. Tests: `test/oauth.test.mjs`; `test/zz-oauth-limits.test.mjs` uses the limits up and must stay the last
  file (alphabetical order) – share one registered client per test file (`oauthConnect(name, clientId)`).
