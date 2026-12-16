# History, undo, session links and origin

Developer notes moved out of `CLAUDE.md` (A174): what the events record and how the web app reads them back. The guard rails stay in `CLAUDE.md`.

- History per item (decision D22): the edit dialog's "Angelegt … · geändert …" line opens a compact table (when · who ·
  which fields; status and owner with value; same actor within 5 minutes = one row), loaded from
  `GET …/items/:ref/events` (`itemHistory` in `src/worker.js`), which follows conversions back (`from`) via the `converted` events, so deleted sources keep their history. UI:
  `itemHistory`/`itemHistRows` in `src/ui.html`. A row names only its net change (`itemHistRow`): a field that ends where it
  started (done and reopened, a change and its undo), a tick taken back or a deletion restored is left out, an empty row
  disappears. Event data holds new values only, so `itemHistBefore` replays the log for the value before each change
  (`HIST_UNKNOWN` where it cannot tell, e.g. a body set at creation – then the field stays named); the web app's undo
  sends `undo: true`, noted on the event (`data.undo`, like `session` not a field), which tells the value before the
  change it reverts. Ticks are logged by step text: a step ticked and unticked nets out, steps whose text occurs twice
  in the body (`twins`) are counted as logged (D39). Statistics (`stats` in `src/worker.js`): a reopening by undo uncounts
  the closing, a closing by undo uncounts the reopening (A140).
- Undo (decision D33): your own changes in the web app get "Rückgängig" in the toast (`undoToast`; Ctrl+Z / ⌘Z while shown;
  only the latest toast counts). `revertChange(before, after)` in `src/ui.html` puts back only fields still as that change
  left them (`UNDO_FIELDS`), and sends what it read as `expect` – `updateItem` compares it inside the UPDATE (`EXPECT_COLS`,
  409 `conflict`, undo then reads again). Deleting has no confirm: `POST …/items/:ref/restore` (`restoreItem` in `src/worker.js`) brings
  the item back from the snapshot in its "deleted" event (event "restored"); the history panel offers it as well.
  Undo sends `undo: true` (noted as `data.undo`). When it puts back all of the item's latest change (same actor, that
  change set `updated_at`), `undoStamp` in `src/worker.js` returns `updated_at`/`updated_by` (and `closed_at` when it
  closes again) to the change before – read from the events, one per write (`eventStamp`: its own time and actor, or for
  an undo that set a stamp back, `data.undo = {at, by}`). The UPDATE takes the stamp only while `updated_at` is still as
  read (CASE in the statement), and only then does the event note it. The undo's event keeps its real time; polling goes
  by event ids, not `updated_at`, so others still see it.
- Session links (decision D35, methodology v2.15, migration 0011): `first_session`/`last_session` on items. Every write may
  carry `session` (https address of the chat or coding session, `normSession` in `src/worker.js`): creating sets both, an
  update sets the last (and the first while none is known), empty clears the last (the first too if it is the same link), a
  conversion keeps the idea's first. The event data records `session` as a note on where the change was made – never as a
  field change (`SESSION_COLS` are stripped from it). Without migration 0011 the columns are skipped (`sessionColumns`) and
  only the events keep it. MCP: `session` on add/update/convert, the rule in `INSTRUCTIONS`, `sourceHint` when a session link
  lands in `source`, `sessionHint` when update/convert without `session` touch an item last worked on in Claude Code. UI: `sessionLink`/`sessionAnchor`, in `openEdit` a line of links just above the history
  (`sessLine`, named by role – D46: "Angelegt in … ↗ · zuletzt bearbeitet in … ↗", one session "Bearbeitet in … ↗"; only when known – no input, the AI fills it; A152), a ↗ column in `itemHistTable`; undo restores it via
  `last_session` in `UNDO_FIELDS`/`EXPECT_COLS`, sent back as `session`. Session links never go into `source`; search (`q`) covers `source` as well.
- Origin of changes (decision D47, migration 0013): every item write through MCP notes where it came from – `client` in the
  event data, next to `session` and like it never a field change (`clientNote`/`normClient` in `src/worker.js`, passed as an
  option to `createItem`/`updateItem`/`convertItem`, never read from a request body; the API and the web app note none). /mcp is
  stateless and `clientInfo` arrives only with `initialize`, so `saveClientInfo` keeps it at the OAuth client
  (`oauth_clients.client_info`) and `clientOrigin` reads it back with the registered `client_name` (`app`) through the token
  (`oauthAuth`, `clientOf` in `src/mcp.js`, read once per request and only when a tool writes). Static tokens or nothing known →
  `"unknown"`. Never guessed (no User-Agent); old events are not backfilled. UI: `clientLabel`/`clientVia` in `src/ui.html`
  ("über claude.ai" next to the ↗ in the item history; `CLIENT_NAMES` maps known names, otherwise the raw name; unknown not shown).
