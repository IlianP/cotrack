# Warnings: measures and outcome

Developer notes for A91 (decision D28, methodology v3.1, migration 0016): an open warning has a measure or no answer yet; closed, it says how
it ended.

- **`mitigates`** on actions and ideas (`MEASURE_KINDS`): plain references of warnings of the *same* project, "W1,W6" (`normMitigates` – unknown
  or foreign warnings are refused, except what the item already names and on undo). Nothing is stored on the warning: `annotateMeasures`
  adds `measures: [{ref, kind, status, title}]` to every warning in a list (called by `annotateLinks`) and to a single item. Dropped items and
  converted ideas do not count; `createItem` hands the link on through `inherit`, so the action an idea became carries it.
- **Across projects**: a warning shown elsewhere (`also_in`) names its measures with their code there; `linkedScope` adds its measures to that
  project's version and changes, and `mitigates_was` on the event covers a link taken away.
- **`warningState`** (worker and page, same steps – sync test): `open` = no answer yet, `idea` = only ideas, `measure` = under way, `check` = all
  measures done, so it asks. null when closed or before the migration.
- **`resolution`** (`accepted` | `mitigated` | `occurred`) and **`result`** (reason, `RESULT_MAX`) belong to a warning with status `done`;
  sending a resolution closes it. `accepted` needs a result; `due` then means "look again". Reopening or dropping clears both, and the date of an
  accepted one (`resolutionChanges`). Converting a warning sets `occurred` (and clears
  the reason and date of an accepted one). `result` is a general column: A92 uses it for decisions – loosen the
  kind check in `resolutionChanges` there.
- **Footer**: `idea` and `measure` are only counted (`g.covered`, `FOOTER_COVERED`), `check` carries "✓A7" in front of its label.
- **MCP**: `settledHint` after the last measure, `resolutionHint` for a warning closed without an outcome, a line in `cotrack_status` for accepted
  warnings whose date has come (`recheck`); text lists show `🛡`.
- **Web app**: `measurePill` on cards, `warningBox` at the top of a warning's dialog (settled · accept · link; the first two save the whole dialog
  through `act`, a typed reason counts with "Speichern" too unless another status was picked; linking writes to the other item right away), `againstPicker` in the dialog of an action or idea (only while the project has open
  warnings). Both search with `itemPicker` (a `chipPicker`; `onPick` acts at once instead of collecting chips) over `openItemsOf`.
- **Going back**: the columns can stay; a worker before this version ignores them and shows closed warnings simply as done.
