# Footer

Developer notes moved out of `CLAUDE.md` (A174): the footer's delta, the footer bar in the board and the instance settings for its layout. The guard rails stay in `CLAUDE.md`.

- Footer delta (A121): `since` is either the version number from `cotrack_status` (the instance-wide newest event id,
  `latestEvent` in `src/mcp.js`, so it also fits a footer over several projects; digits = event id; `sinceVersion`,
  `changedSince` in `src/worker.js` – exact) or an ISO time (only as exact as the AI's clock). The MCP texts ask for the version.
  Each item appears once, in its latest state: one created and done since then is listed only under "erledigt" (`buildFooter`).
- Footer bar in the board (A134): off by default; ☰ → Chat-Fußzeile → Im Board (`boardFooterRow`) turns it on per device –
  `state.boardFooter`, localStorage `cotrack.boardFooter` = `single` | `multi` (`BOARD_FOOTERS`). `renderFooter` fetches only
  while it is shown; `footerNodes` turns the references in it into `refLink`s (`FOOTER_REF`, `footerKey`).
- Layout `changes` (D38, methodology v3.2), chosen in the settings, never the default: `changesFooter` in `src/next-footer.js`, called by
  `footerFor` (and by `cotrack_status`, which otherwise builds the footer from the items it already has). At most three lines with Markdown
  links – what the session changed, "Als Nächstes für dich", the review pile. `delta` returns the same lines, or nothing when nothing changed.
  - **Own or not** (`changesSince`): the event's `session` against the `session` of the request; where one side has none, the client (`client`
    from the OAuth token, D47); what cannot be told apart counts as own. Only events of actor `ai` count as changes by others.
  - **Next** (`nextItems`) is a second copy of the order in `nextQueue` (`src/ui.html`), without "Später" and the time filter – change both;
    `test/sync.test.mjs` compares the weights, `test/footer-ui.test.mjs` the order itself. "Due soon" goes by the UTC day.
  - The settings dialog opens for guests of the open demo as well – to look at the layouts, without "Speichern" (`canTry`).
  - Going back: a worker from before D38 does not know the stored value and shows everything in one line; choosing a layout there overwrites it.
  - Links: `#slug/A7`, and for the rest `#slug/next`, `#slug/review` (`*` = all projects) and `#/home` for the overview (`hashTarget`,
    `openHashView`). A page from before D38 just opens the project.
- References as links (A184, methodology v3.5): `refLink` in `src/worker.js` writes `[A7](origin/#slug/A7)` – always the slug, `hashTarget` does not
  know codes. `buildFooter` links every reference (entries, ▶ ⏸ ✓, short line) when it gets `linkOrigin`; MCP always passes it, the API only
  with `links=1`, because the board's own bar (`footerNodes`) and scripts read the plain text.
- Instance settings (table `settings`, migration 0006; web app ☰ → Chat-Fußzeile → Anpassen; `GET/PATCH /api/settings`) set the footer's
  default layout and group markers for API and MCP. Only the user token may change them; a `layout` in a request wins. A marker gets a ":" only when it ends in text ("Du:"), never after an emoji (`groupMark` in `src/worker.js`, `mark` in
  `src/ui.html` – keep both in sync).
  Who controls what (prompt vs. server vs. settings) is explained in `docs/PROMPT.md` → "Wozu der Prompt?".
