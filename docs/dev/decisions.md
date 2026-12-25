# Decision log

Developer notes for A92 (decision D28, methodology v3.3, migration 0017): a closed decision says what was decided, why and by whom; one the AI
made is provisional until the human confirms it.

- **Fields** on a D with status `done`: `result` (outcome; the column of migration 0016), `rationale`, `decided_by` (`user` | `ai`),
  `confirmed_by` (`user`, only next to `ai`). No status of its own: *provisional* = done + by the AI + not confirmed (`isProvisional`, worker and
  page, sync test). So it holds nothing up, is not counted as open, and needs no new CHECK on `status`.
- **`decisionChanges`** (worker, for create and update) holds the rules: `decided_by` closes the decision; by the AI it needs `result` and
  `rationale`; an outcome from the AI must say who decided; closed with the user token without a word = decided by the user. `confirmed: true`
  (or `confirmed_by`) confirms; the human changing outcome or rationale confirms, the AI changing them makes it provisional again. Reopened, `decided_by`
  and `confirmed_by` go, while `result` and `rationale` stay to read ("Bisher entschieden") until the next closing starts with an empty log. An undo
  brings back exactly what was there. NULL in `decided_by` on a closed D = closed before the log existed, never
  backfilled: the list and `decisions.md` show the "Entschieden …" / "Ergebnis …" paragraph of its description instead (`oldOutcome`, worker and
  page, sync test).
- **Review pile**: `buildFooter` counts provisional ones in `toReview` and names them under "zur Abnahme" in the short line – also one that
  lost its confirmation –, a confirmation under "erledigt" (`changedSince` looks for `confirmed_by` in the event data, whatever its value); `src/next-footer.js` likewise. Lists leave them out of
  `status=open|review` unless `pile=1` is sent – the web app always does, `cotrack_list` with `status review`, too. `cotrack_status` adds them itself.
- **Search** (`q`) covers `result` and `rationale`, which used to be part of the description; before migrations 0016/0017 `listItems` repeats the
  query without them (`noLog`, which also drops `pile`).
- **MCP**: `result`, `rationale`, `decided_by` on add (= already made) and update, `confirmed` for the yes; `decisionHint` tells the AI to name a
  provisional one to the user and what to send for yes and no, asks for a missing outcome, reminds it that a yes takes the
  user's word (`confirmed: false` takes it back), and – when it changes or reopens what the user decided – whose decision it was. Text lists: `[vorläufig]`, `= outcome`.
- **Web app**: `inPile` = in review or provisional (board order, `☑ n` toggle, Next's second tab, overview); `reviewActions` and `reviewLine` know both,
  `confirmDecision` and `backFields` (objection = open, owner user, `review_note`) do the rest. `decisionBox` at the top of a D's dialog, the outcome field
  in Next writes `result` (before migration 0017 the description, as before). ☰ → Entscheidungen: `openDecisions`, `GET …/decisions.md`
  (`buildDecisionsMarkdown`).
- **Going back**: the columns can stay; a worker before this version shows provisional decisions simply as done.
