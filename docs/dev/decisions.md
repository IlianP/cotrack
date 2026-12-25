# Decision log

Developer notes for A92 (decision D28, methodology v3.3, migration 0017): a closed decision says what was decided, why and by whom; one the AI
made is provisional until the human confirms it.

- **Fields** on a D with status `done`: `result` (outcome; the column of migration 0016), `rationale`, `decided_by` (`user` | `ai`),
  `confirmed_by` (`user`, only next to `ai`). No status of its own: *provisional* = done + by the AI + not confirmed (`isProvisional`, worker and
  page, sync test). So it holds nothing up, is not counted as open, and needs no new CHECK on `status`.
- **`decisionChanges`** (worker, for create, update and convert) holds the rules: `decided_by` closes the decision; what the AI records of its own
  needs `result` and `rationale`; an outcome from the AI must say who decided. **Closed without a word = decided by whoever closed it**, so with the
  AI token provisional (also through `convertItem`, or added as `done`), even without an outcome – sessions that do not know the log close that way.
  `confirmed: true` (or `confirmed_by`) confirms, on an open decision it is a 400; the human changing outcome or rationale confirms, the AI
  changing them makes it provisional again. **For the AI `decided_by: "user"` is never inherited:** changing the outcome or an existing rationale of
  the human's decision needs `decided_by` in the same request (400 `missing_field`), and taken over as `ai` it needs a rationale of its own. Only
  adding a missing rationale to an outcome goes without. Reopened, `decided_by` and `confirmed_by` go, while `result` and `rationale` stay to read ("Bisher entschieden") until the next closing starts with an empty log. An undo
  brings back exactly what was there. NULL in `decided_by` on a closed D = closed before the log existed, never
  backfilled: the list and `decisions.md` show the "Entschieden …" / "Ergebnis …" paragraph of its description instead (`oldOutcome`, worker and
  page, sync test).
- **"laut KI"**: `annotateSaidBy` adds `said_by` (`user` | `ai`) to decisions that carry the human's word – decided by them, or confirmed –: the actor
  of the latest event that set outcome, `decided_by` or `confirmed_by` (a rationale counts only from the human). No column of its own; an event
  notes `decided_by` also when it was sent and stayed the same. Read for single items, the item lists and `decisions.md`, not for the footers.
- **Review pile**: `buildFooter` counts provisional ones in `toReview` and names them under "zur Abnahme" in the short line – also one that
  lost its confirmation or was the human's before –, a confirmation under "erledigt" (`changedSince` looks for `confirmed_by` and `decided_by` in the
  event data, whatever their value); `src/next-footer.js` likewise. Lists leave them out of
  `status=open|review` unless `pile=1` is sent – the web app always does, `cotrack_list` with `status review`, too. `cotrack_status` adds them itself.
- **Search** (`q`) covers `result` and `rationale`, which used to be part of the description; before migrations 0016/0017 `listItems` repeats the
  query without them (`noLog`, which also drops `pile`).
- **MCP**: `result`, `rationale`, `decided_by` on add (= already made) and update, `confirmed` for the yes; `decisionHint` tells the AI to name a
  provisional one to the user and what to send for yes and no, asks for a missing outcome (and says that the decision counts as the AI's), reminds
  it that a yes takes the user's word (`confirmed: false` takes it back) and so does `decided_by: "user"`, from open or from `ai`, and – when it
  changes or reopens what the user decided – whose decision it was. Text lists: `[vorläufig]`, `= outcome`.
- **Web app**: `inPile` = in review or provisional (board order, `☑ n` toggle, Next's second tab, overview); `reviewActions` and `reviewLine` know both,
  `confirmDecision` and `backFields` (objection = open, owner user, `review_note`) do the rest. "Passt" sends what the card showed (`expect` from
  `seenDecision`: outcome and rationale, without an outcome the description); on 409 nothing is confirmed, the card or dialog shows the new state
  and says so – the dialog in itself, a toast would lie behind it (one with something typed in stays as it is). `decisionBox` at the top of a D's dialog, the outcome field
  in Next writes `result` (before migration 0017 the description, as before). ☰ → Entscheidungen: `openDecisions`, `GET …/decisions.md`
  (`buildDecisionsMarkdown`).
- **Going back**: the columns can stay; a worker before this version shows provisional decisions simply as done – and **nowhere the outcome and
  rationale** recorded since, which live in the columns only. For a short way back that does not matter. For a longer one, before deploying the
  old version: list what still waits for a yes (nothing will show that any more), then copy outcome and rationale into the description. The second
  statement can be repeated, it adds each outcome once; back on the new version, the columns count again.

  ```sql
  SELECT project_slug, 'D' || seq AS ref, title, result FROM items
    WHERE kind = 'D' AND status = 'done' AND decided_by = 'ai' AND confirmed_by IS NULL;
  UPDATE items SET body = COALESCE(NULLIF(rtrim(body, char(10) || ' '), '') || char(10) || char(10), '')
      || 'Entschieden: ' || result || COALESCE(char(10) || 'Begründung: ' || rationale, '')
      || CASE WHEN decided_by = 'ai' THEN char(10) || 'Entschieden von der KI' || CASE WHEN confirmed_by IS NULL THEN ', nicht bestätigt' ELSE '' END ELSE '' END
    WHERE kind = 'D' AND status = 'done' AND result IS NOT NULL AND instr(COALESCE(body, ''), 'Entschieden: ' || result) = 0;
  ```
