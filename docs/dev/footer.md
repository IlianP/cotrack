# Footer

Developer notes moved out of `CLAUDE.md` (A174): the footer's delta, the footer bar in the board and the instance settings for its layout. The guard rails stay in `CLAUDE.md`.

- Footer delta (A121): `since` is either the version number from `cotrack_status` (the instance-wide newest event id,
  `latestEvent` in `src/mcp.js`, so it also fits a footer over several projects; digits = event id; `sinceVersion`,
  `changedSince` in `src/worker.js` – exact) or an ISO time (only as exact as the AI's clock). The MCP texts ask for the version.
  Each item appears once, in its latest state: one created and done since then is listed only under "erledigt" (`buildFooter`).
- Footer bar in the board (A134): off by default; ☰ → Chat-Fußzeile → Im Board (`boardFooterRow`) turns it on per device –
  `state.boardFooter`, localStorage `cotrack.boardFooter` = `single` | `multi` (`BOARD_FOOTERS`). `renderFooter` fetches only
  while it is shown; `footerNodes` turns the references in it into `refLink`s (`FOOTER_REF`, `footerKey`).
- Several projects (D51, methodology v3.6; replaces the footer part of D4): `footerFor` with two or more different projects calls
  `projectsFooter` in `src/next-footer.js`, whatever layout is set in the web app – never the full lists. With `since` one line per
  project this session changed (`changesSince`, as below), by name, then up to three next steps (`nextItems`) from these projects;
  `delta` leaves the next steps out. Without `since` the server cannot know the session: one line of numbers per project
  (`countsLine`, the groups of `buildFooter`), then the next steps.
  - Way back to the full lists: `layout=multi` or `single` **in the request** (`buildMultiFooter`, a block per project as before). The
    setting does not count here; `changes` (request or setting) only turns the references into links.
  - Changes of other sessions are a number in the line of a project this session changed; alone they give a project no line. Nothing
    changed: empty; over MCP "(keine Änderungen)", also without `delta`, or how many items other sessions changed (`noOwnChanges`) –
    so a session that was not recognised does not pass for no work (`footerResult`: what an empty text means).
  - Sessions are compared by `sessionKey` (`src/worker.js`): closing slash, query or only `session_…` do not matter; stored as sent.
  - An item shown in several of the projects (`also_in`) belongs to its home, or to the first project asked for that shows it (`placed`);
    there it carries its code. Five changes per project are named (`CHANGES_MAX`) in the order of `changeRank`: up for review, new and theirs to react
    to (D, A of the user), new W, the rest; what is theirs beyond that is told in the count (`moreYours`).
  - Without links only what is new or up for review has its short label – what is finished was named in the conversation.
  - `projectName` cuts names at 40 characters, `atLineStart` escapes what Markdown would read as a heading, list or quote.
  - The web app is not affected: it only asks for the footer of one project.
- Layout `changes` (D38, methodology v3.2), chosen in the settings, never the default: `changesFooter` in `src/next-footer.js`, called by
  `footerFor` (and by `cotrack_status`, which otherwise builds the footer from the items it already has). At most three lines with Markdown
  links – what the session changed, "Als Nächstes für dich", the review pile. `delta` returns the same lines, or nothing when nothing changed.
  - **Own or not** (`changesSince`): the event's `session` against the `session` of the request; where one side has none, the client (`client`
    from the OAuth token, D47); what cannot be told apart counts as own. Only events of actor `ai` count as changes by others.
  - **Next** (`nextItems`) is a second copy of the order in `nextQueue` (`src/ui.html`), without "Später" and the time filter – change both;
    `test/sync.test.mjs` compares the weights, `test/footer-ui.test.mjs` the order itself. "Due soon" goes by the UTC day.
  - The settings dialog opens for guests of the open demo as well – to look at the layouts, without "Speichern" (`canTry`).
  - Going back: a worker from before D38 does not know the stored value and shows everything in one line; choosing a layout there overwrites it.
  - Links: `#slug/A7`, and for the rest `#slug/next`, `#slug/review` (`*` = all projects, no longer written since D51) and `#/home` for the overview (`hashTarget`,
    `openHashView`). A page from before D38 just opens the project.
- References as links (A184, methodology v3.5): `refLink` in `src/worker.js` writes `[A7](origin/#slug/A7)` – always the slug, `hashTarget` does not
  know codes. `buildFooter` links every reference (entries, ▶ ⏸ ✓, short line) when it gets `linkOrigin`, `projectsFooter` likewise (there the layout `changes` links reference and name together); MCP always passes it, the API only
  with `links=1`, because the board's own bar (`footerNodes`) and scripts read the plain text.
- Instance settings (table `settings`, migration 0006; web app ☰ → Chat-Fußzeile → Anpassen; `GET/PATCH /api/settings`) set the footer's
  default layout and group markers for API and MCP. Only the user token may change them; a `layout` in a request wins. A marker gets a ":" only when it ends in text ("Du:"), never after an emoji (`groupMark` in `src/worker.js`, `mark` in
  `src/ui.html` – keep both in sync).
  Who controls what (prompt vs. server vs. settings) is explained in `docs/PROMPT.md` → "Wozu der Prompt?".
