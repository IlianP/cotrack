# Item fields

Developer notes moved out of `CLAUDE.md` (A174): sub-items, effort and benefit, titles and descriptions, items across projects, due dates, labels, sources and repositories. The guard rails stay in `CLAUDE.md`.

- Sub-items (decision D16, methodology v2.8): a checklist `- [ ] step` in the body of an action (A) – no table, no refs of
  their own. Parsed in `src/worker.js` (`parseChecks`, `checkProgress`, `PATCH {check|uncheck}`) and in `src/ui.html` (same
  regex) – keep both in sync. Max 8 on the server; the methodology asks for at most 5 and only on the user's request.
- Effort and benefit (decision D21, methodology v2.10, migration 0009): optional `effort` (XS–XL) and `benefit` (low/medium/high)
  on actions and ideas only; `sized_by` = who set them (`ai` = estimate, `user` = confirmed; the AI may send `confirmed: true`
  only when the user named or confirmed them). Decisions inherit benefit via chains (computed in Next, `src/ui.html`). The lists
  `SIZED_KINDS`/`EFFORTS`/`BENEFITS` exist in `src/worker.js` and `src/ui.html` – keep both in sync. The rule for the AI lives in
  the MCP instructions (`src/mcp.js`), not in the prompt (ChatGPT length limit).
- Short titles (decision D23, methodology v2.11): at most 80 characters (`TITLE_TARGET`), details in the body. No hard limit:
  the MCP answer of `cotrack_add`/`cotrack_update` carries a note from `TITLE_HINT_AT` (100) on (`titleHint` in `src/mcp.js`),
  the edit dialog counts from 80 on, and text lists mark items with a description with 📝 (`hasDetails` in `src/worker.js`).
  `TITLE_TARGET` exists in `src/mcp.js` and `src/ui.html` – keep both in sync. Never export plain numbers or strings from
  `src/worker.js`: as the Worker's main module, its named exports must be handlers (functions) or objects.
- Brief descriptions (decision D25, methodology v2.12): cotrack is tracking, not a knowledge base – a body holds what is needed
  to act (about five lines), details live in the linked `source`, progress is one replaced "Stand:" line. No hard limit: a note in
  the MCP answer from `BODY_HINT_AT` (600) on (`bodyHint` in `src/mcp.js`), a counter in the edit dialog, whose description
  field grows with its text up to half the screen (`fitBody`, D40). `BODY_HINT_AT` exists
  in `src/mcp.js` and `src/ui.html` – keep both in sync.
- Items across projects (decision D26, methodology v2.13, migration 0010): an item has one home project; `also_in` (slugs)
  shows it in further projects under its qualified reference ("FIN:W3"). `waiting_on` stores plain refs for the same project
  and `slug:REF` for others (input may use the code). Keys are `slug:REF` everywhere (`itemKey`, `waitKeys`, `keyLabel` in
  `src/worker.js`; `waitKey`, `keyRef` in `src/ui.html` – keep both in sync). `projectItems` loads a project's view (own +
  shared items) and adds `ext_open`/`ext_next` for links to items outside it; `linkedScope` widens versions and
  `cotrack_changes` to what a project shows or is linked to. The edit dialog shows "Auch angezeigt in" only when it is set (otherwise a small
  button opens it): chips plus a search field with suggestions, same matching as the project search (`projectMatches`,
  the list opens upward and fits the visible dialog, keyboard included – `place`;
  `alsoInPicker` in `src/ui.html`; `MAX_ALSO_IN` exists there and in `src/worker.js` – keep both in sync).
- Due dates (D34, methodology v2.14): `due` (YYYY-MM-DD) is shown by `duePill` (`dueDays`, `dueRel`; amber from `DUE_SOON`
  = 2 days before, red after), sorts the board (`SORTS` → `due`) and brings items forward in Next (`dueUrgent` in
  `nextQueue`). The AI sets it via `cotrack_add`/`cotrack_update` only for real dates (`dueParam` and the instructions in
  `src/mcp.js`). A183 (methodology v3.6): the AI hardly used the field, because the title rule sent deadlines into the body. Now the
  instructions, the rules line, `title` and `dueParam` name `due`, and `dueHint` answers an add or a change of title/body whose text
  names a coming date or a deadline (`namedDate` in `src/named-date.js`; past dates, links and ticked sub-items do not count) while `due` is empty. Converting
  takes `due` along, except from an accepted warning (there it is the date to look again). `demo/seed.mjs` writes due dates relative to today (`due(days)`).
- Labels (decision D48, methodology v2.20, migration 0014): free labels on items of every kind, column `labels` = comma list,
  lower case, no "#", at most `MAX_LABELS` (5) of at most `LABEL_MAX` (30) characters matching `LABEL_RE` – all three in
  `src/worker.js` and `src/ui.html` (sync test). `normLabels`/`labelList`/`labelFilter` in `src/worker.js`; a project's labels
  are derived from its own items (`projectLabels`, `GET …/labels`), `PATCH …/labels/:label {to}` renames on every item through
  `updateItem` (an existing name merges, empty removes – `renameLabel`). Filters: `label` (any of them) on items, footer,
  text list and stats; search `q` covers labels, `q=#…` labels only. Without migration 0014 lists work and label filters
  match nothing (`noLabels`). MCP: `labels` on add/update, `label` on status/list/footer, `cotrack_labels`, a "Labels:" line
  in `cotrack_status`, hints for a new label that resembles one (`similarLabel`, `labelHint` in `src/mcp.js`); `label:` in
  COTRACK.md is handled by the INSTRUCTIONS and the rules line, not the prompt. Web app: the "#" toggle (`#labelBox`) shows
  only while the project has labels (`syncLabelBtn`), its menu `#labelPop` (`renderLabelPop`; ✎ = `labelRenameRow`, asks via
  `askYes`) filters board, Next, Ketten and statistics (`labelOk`, `state.labels`, per project in `cotrack.filters`); the edit
  dialog's `labelPicker` (generic `chipPicker`, shared with `alsoInPicker`) suggests by part of the name (`labelMatches`).
  Sort and label menus are `position: fixed` popovers outside the bars (`placePop`), which would clip them. When to use a
  label, a project of its own or "also in" (D50): the rule of thumb is in the methodology and in the descriptions of `labels`, `also_in` and
  `cotrack_project_create` (test in `test/labels.test.mjs`).
- Several sources (decision D36, methodology v2.16): `source` holds up to `MAX_SOURCES` (3) lines, one source each – `normSource`
  in `src/worker.js` trims, drops blank lines and repeats, refuses more (400 `too_many_sources`); `sourceLines` in `src/ui.html`.
  `MAX_SOURCES` exists in both – keep them in sync. Card and Next show one link per line, the edit dialog a multi-line field
  (`src-input`: one line per source, no wrapping, small font; beside each line that leads somewhere a ↗ in `srcOpen`, A182 – the column shares
  `--src-line`, padding and border width with the field, change them together); the compact board shows none. The rule for the AI (normally one, replace instead of
  append) lives in `INSTRUCTIONS` and the `source` description in `src/mcp.js`, not in the prompt.
- Sources as links (D34): `sourceLink` in `src/ui.html` turns "PR #7", "#12", a commit hash or a repository path into a
  GitHub link when the project has a `repo` (the first of several, A168; "Name#7" / "Name PR #7" link into the repository of
  that name); full addresses get a readable label.
- Several repositories per project (A168): `repo` holds any number of `owner/name` (no fixed limit, the user's decision; only the field length), stored as "a/b, c/d"
  (`normRepos`, `repoList` in `src/worker.js`; `repoList` in `src/ui.html`); `cotrack_projects` with `repo` matches any of them.
