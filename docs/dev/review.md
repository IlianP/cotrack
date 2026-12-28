# Review pile

Developer notes for A89 (decision D28, methodology v3.0, migration 0015): the AI hands its own action over for review instead of adding a
checking task for the user.

- **Status `review`** ("zur Abnahme" / "for review"), actions only (`REVIEW_KINDS`). It is an *open* status everywhere (`OPEN`, `OPEN_SQL`,
  `isOpenItem` in `src/worker.js`; `isOpen` in the page): the item still blocks what waits for it, counts as open in statistics – only the
  forecast leaves its effort out. Whose turn: the human's, whoever is `owner` (`turnOf` in `src/ui.html`); the API's `owner` filter and the
  stored owner stay the AI's, `status=review` lists the pile.
- **Also in the pile, without the status:** the AI's provisional decisions (A92, `docs/dev/decisions.md`) – closed, but waiting for a yes
  (`isProvisional`, in the page `inPile`; lists take them along with `pile=1`).
- **`review_note`** (`REVIEW_NOTE_MAX`): one text with two meanings, told apart by the status – in review how to check, on an item open
  again what is missing ("Nacharbeit", `↩` in text lists, `needsWork` in the page). On a closed item: how it was checked.
  `keepsNote` decides whether it survives a status change that sends none: review ↔ closed and work → work keep it, everything else clears
  it. The AI must send one with `review` (400 otherwise), the human may leave it out. The event data logs both fields; no event action of
  its own ("updated" with `status`).
- **Footer**: `buildFooter` counts review items (`FOOTER_REVIEW`, outside `max`) at the end of the human's group; the short line lists them
  under "zur Abnahme" – by version from events whose data sets the status (`changedSince`), by ISO time from `updated_at`.
- **MCP**: `review_note` on add (= created right in review, owner `ai`) and update; the rule in `INSTRUCTIONS`, the rules line and the
  `owner`/`status` descriptions; `checkTaskHint` answers an A for the user that only asks to test or merge something (`CHECK_TASK_RE`,
  deliberately narrow), `reviewOnlyNote` a note without the status.
- **Web app**: board – review items first in number order (`sortItems`), sign, note instead of description (`reviewLine`), the `☑ n` toggle
  (`state.owner = "review"`, never saved with the filters, gone when the pile is empty); Next – second tab (`state.nextTab`,
  `renderReview`, `reviewCard`), opened by itself when nothing else is yours; dialog – `rvBox` at the top, its buttons save the whole
  dialog (`act(fields)`: valid for that one attempt, never by changing the form fields); otherwise the note is a field below the status. `reviewActions` is shared by Next and dialog. Undo needs nothing special:
  `review_note` is in `UNDO_FIELDS`/`EXPECT_COLS`. Overview: one row per project leads to the pile.
- **Migration 0015** builds `items` anew (SQLite cannot change a CHECK constraint); a further status needs the same again – copy the current
  column list, and `test/migration.test.mjs` tells whether anything got lost. The deploy runs it before the new worker
  (`npm run db:migrate` = build command), and either order works: the old worker runs on the new table, the new worker on the old one
  (only setting `review` answers 503 `review_unavailable`, `missingReview`).
- **Never run 0015 by hand** (`d1 execute --file`), only through `npm run db:migrate`, which applies each file once: a second run builds the
  table from its own column list and so drops every column added later, without an error.
- **Going back** to a worker without the status, which would neither list nor count such items: first the two statements below, then
  deploy the old version. The table can stay. The note moves into the description – left in `review_note`, it would read as "needs work"
  once the new version is back.

  ```sql
  UPDATE items SET body = COALESCE(body || char(10), '') || 'Prüfhinweis: ' || review_note
    WHERE status = 'review' AND review_note IS NOT NULL;
  UPDATE items SET status = 'open', review_note = NULL WHERE status = 'review';
  ```
