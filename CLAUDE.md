# cotrack – notes for AI assistants

Details of the features live in `docs/dev/` – read the matching file there before working on a feature. This file keeps
the guard rails: what breaks silently when it is missed.

## Ground rules

- Plain Cloudflare Worker, **no build step**: `src/worker.js` (API + routing) imports `src/ui.html` as text.
  MCP server in `src/mcp.js`; OAuth 2.1 for MCP clients (claude.ai, ChatGPT) in `src/oauth.js` – security-relevant:
  changes there go through a branch + PR. OAuth tokens only ever act as `ai` and are valid only on `/mcp`.
  Schema in `migrations/` (D1). Keep it dependency-free.
- Live instance: https://cotrack.ilianos1.workers.dev – project slug `cotrack` tracks this repo's own open points.
  Demo instance (invented data, own tokens): https://cotrack-demo.ilianos1.workers.dev – `docs/dev/demo.md`; never take
  pictures of the live instance.
- `COTRACK.md` (repo root) maps this repo to its cotrack project (`project:` = slug; `code:` = short code once set; optional
  `label:` for a repo that is one part of a shared project, D48). Keep it in sync with the board.
- Open points of this project live in cotrack itself (project `cotrack`), never in `docs/STATUS.md` (that file only
  links to the board). Use the cotrack MCP tools if connected, otherwise the API with `COTRACK_TOKEN`:
  `curl -s -H "Authorization: Bearer $COTRACK_TOKEN" "https://cotrack.ilianos1.workers.dev/api/projects/cotrack/footer?format=text&links=1"`
- Keep references stable: never renumber, never reuse. Accepted ideas are converted (`/convert`), not edited.
- All user text in the UI must be rendered via `textContent` (the `h()` helper) – never `innerHTML`.
- Never export plain numbers or strings from `src/worker.js`: as the Worker's main module, its named exports must be
  handlers (functions) or objects.
- MCP instructions length (A146): Claude Code reads only the first 4,096 characters of `INSTRUCTIONS` – each language stays at
  most 4,000 (test in `test/api.test.mjs`), the core (how to work, session link) at the top; details go into tool/parameter
  descriptions or tool answers (`titleHint`, `bodyHint`, `sessionHint` in `src/mcp.js`).
- Rules for the AI go into the server, not the prompt: the "Regeln:"/"Rules:" line of `cotrack_status` (`rules` in `MSG`,
  at most 800 characters, both languages), `INSTRUCTIONS` and tool descriptions – `docs/dev/ai-rules.md`.

## Tests

- Tests: `npm test` (`test/run.mjs`) starts `wrangler dev` on a temporary D1 with test tokens and runs `test/*.test.mjs` with
  node:test – `api.test.mjs` (API + MCP), `ui.test.mjs` (Playwright, skipped without it). Start a local worker only through
  `test/server.mjs` (free port from the system, ready once it accepts its own new token) – other checkouts may run one, too. Add a test for every fix and check it
  fails without the fix. Each test file uses a project of its own (`freshProject`). In `ui.test.mjs`, route handlers swallow
  their errors and `open()`'s `ctx.close()` first calls `unrouteAll` – a poll in flight must not fail the file (A133).
  `sync.test.mjs` (I30) reads the sources only and checks the "keep in sync" pairs of this file: texts in both languages
  (`STRINGS`, `MSG`, `TEXT`, `PAGE_TEXT`, every `tr("…")`/`data-t` key), constants held twice, and the outline of the
  documents that exist in German and English – add a new pair there when you add one here. Tests run **locally only – never in GitHub
  Actions or any other CI** (the user's decision: Actions minutes cost real money); do not add workflows that run them.
- `test/migration.test.mjs` fills a demo database with the schema of 0014, runs the new worker on it, applies the later migrations and
  compares every row; it also runs the demo's nightly reset. A migration that touches `items` must keep it green.
- `test/zz-oauth-limits.test.mjs` uses the limits up and must stay the last file (alphabetical order) – share one registered
  client per test file (`oauthConnect(name, clientId)`).

## Two languages – change both together

- One language for everything (decision D19, setting `language`; how it is chosen and stored: `docs/dev/language.md`).
  Every UI text lives in `STRINGS` in `src/ui.html` – add new texts in both languages (static markup: `data-t` /
  `data-t-attr`); built-in category names are translated client-side (`KIND_EN`). Code and API are English. What cotrack
  tells the AI is bilingual too: `INSTRUCTIONS`, `toolList`, `MSG` in `src/mcp.js` and `TEXT` in `src/worker.js` – change
  both languages together; likewise the OAuth consent page (`PAGE_TEXT` in `src/oauth.js`).
- Documents in German and English – **change both together**: `README.md` ↔ `README.de.md`, `docs/METHODOLOGY.md` ↔
  `docs/METHODIK.md` (current rules at the top of the methodology), `docs/PROMPT.en.md` ↔ `docs/PROMPT.md`,
  `docs/MCP.en.md` ↔ `docs/MCP.md`, `docs/SETUP.md` ↔ `docs/SETUP.de.md`. The notes in `docs/dev/` are English only.
- PrioFlow skill (the model rates open items and guides the user; no server logic): `skills/de/prioflow/SKILL.md` ↔
  `skills/en/prioflow/SKILL.md` – keep in sync. `.claude/skills/prioflow` is a symlink to the German one for sessions in this repo.
  Folder name must stay `prioflow` (= `name:` in the frontmatter, required for the claude.ai upload).
- Setup guide for people new to Cloudflare in both languages: `docs/SETUP.md` ↔ `docs/SETUP.de.md` – keep in sync. User-facing
  setup docs use the placeholder `<your-address>` / `<deine-adresse>`, never the author's instance.
- Held twice – keep in sync (`src/worker.js` ↔ `src/ui.html` unless named): `SIZED_KINDS`/`EFFORTS`/`BENEFITS`;
  `REVIEW_KINDS`, `REVIEW_NOTE_MAX`, `MEASURE_KINDS`, `RESOLUTIONS`, `warningState`, the statuses (also `STATUS` in `src/mcp.js`); `MAX_SOURCES`; `MAX_ALSO_IN`; `MAX_LABELS`/`LABEL_MAX`/`LABEL_RE`; the sub-item regex `CHECK_LINE_RE`
  (`parseChecks`); the order of Next (`nextItems` in `src/next-footer.js` ↔ `nextQueue`); reference keys (`itemKey`, `waitKeys`, `keyLabel` ↔ `waitKey`, `keyRef`); `repoList`; footer markers
  (`groupMark` ↔ `mark`); `TITLE_TARGET` and `BODY_HINT_AT` (`src/mcp.js` ↔ `src/ui.html`);
  `DECISION_KIND`/`DECIDERS`/`isProvisional`/`oldOutcome`; `UNDO_FIELDS` (page) ⊆ `EXPECT_COLS` (worker); `const UI_VERSION` in `src/ui.html` holds its placeholder exactly once; `demo/data.mjs` ↔
  `demo/data.en.mjs`; `demo/data.mjs` ↔ the event format in `src/worker.js`.

## Features – read the file in `docs/dev/` first

- Demo instance, open guest mode, README pictures (A114, A130, A132) – rerun `node demo/screenshots.mjs` after visible
  changes to the web app: `docs/dev/demo.md` (`demo/`, `[env.demo]` in `wrangler.toml`, `guestGuard` in `src/worker.js`).
- OAuth endpoints, limits, connected apps (W6, W7, I25, migration 0012) – `issueTokens` writes only while its code or
  refresh token still exists: `docs/dev/oauth.md` (`src/oauth.js`).
- Review pile A89 (migration 0015) – status `review` + `review_note`, open until the user says it is fine; the worker must run
  without the migration; statuses are listed in five places (sync test): `docs/dev/review.md`.
- Warnings A91 (migration 0016) – `mitigates` on A/I, `resolution`/`result` on a closed W; a warning's measures are computed, nothing
  closes by itself: `docs/dev/warnings.md`.
- Sub-items D16 – a checklist in the body of an action, max 8 on the server: `docs/dev/items.md` (`parseChecks`).
- Effort and benefit D21 – A and I only; `confirmed` only when the user named them: `docs/dev/items.md`.
- Short titles D23 and brief descriptions D25 – hints, no hard limits: `docs/dev/items.md` (`titleHint`, `bodyHint`).
- Items across projects D26 – keys are `slug:REF` everywhere: `docs/dev/items.md` (`projectItems`, `linkedScope`).
- Due dates – only real dates, always in `due` when one is named (A183): `docs/dev/items.md` (`duePill`, `dueParam`, `dueHint`, `src/named-date.js`).
- Labels D48 (migration 0014) – lists work without the migration, label filters match nothing: `docs/dev/items.md`.
- Sources D36 and source links – at most 3 lines, never a session link: `docs/dev/items.md` (`normSource`, `sourceLink`).
- Several repositories per project (A168): `docs/dev/items.md` (`normRepos`, `repoList`).
- History per item D22 – a row names only its net change: `docs/dev/history.md` (`itemHistory`, `itemHistRows`).
- Undo D33 and restoring deleted items – undo sends `expect`, the worker compares inside the UPDATE: `docs/dev/history.md`
  (`revertChange`, `updateItem`, `undoStamp`, `restoreItem`).
- Session links D35 (migration 0011) – never a field change in the events, never in `source`: `docs/dev/history.md`.
- Origin of changes D47 (migration 0013) – `client` comes from the OAuth client, never from a request body or guessed:
  `docs/dev/history.md` (`clientOrigin`, `clientLabel`).
- Overview and quick access D34 – `docs/dev/web-app.md` (`openHome`, `openPal`, `hashTarget`).
- Board layout D30, compact board, phone search row (A135, A136, A138, A170): `docs/dev/web-app.md` (`layoutBoard`,
  `DENSITIES`).
- Filter bar short of room, menus under a button, search with a project code (A176–A178): `docs/dev/web-app.md`
  (`BAR_FITS`, `followPops` – never close a menu on scroll, `searchTarget`).
- Chain order and filter D41 (A143, A160) – `depsOrder` only takes an order with strictly fewer crossings:
  `docs/dev/web-app.md`.
- Project order D37 and filters per project D45 (localStorage): `docs/dev/web-app.md` (`sortProjects`, `loadFilters`).
- Empty fields in the edit dialog I34 – fixed order, nothing moves: `docs/dev/web-app.md` (`optCell`).
- Web app version A124 – keep exactly one placeholder; outdated pages get 409 `client_outdated`: `docs/dev/web-app.md`.
- Installable app (PWA), retired categories: `docs/dev/web-app.md` (`src/pwa.js`).
- Decision log A92 (migration 0017) – a decision of the AI is `done` but in the review pile until confirmed (`isProvisional`); lists take it along
  with `pile=1`: `docs/dev/decisions.md` (`decisionChanges`, `decisionBox`).
- Footer delta A121, footer bar in the board A134, layout "changes" D38, several projects D51 (never the full lists unless the request names
  `multi`/`single`), instance settings: `docs/dev/footer.md` (`buildFooter`, `groupMark`, `src/next-footer.js`).
  Who controls what (prompt vs. server vs. settings) is explained in `docs/PROMPT.md` → "Wozu der Prompt?".
