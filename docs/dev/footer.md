# Footer

Developer notes moved out of `CLAUDE.md` (A174): the footer's delta, the footer bar in the board and the instance settings for its layout. The guard rails stay in `CLAUDE.md`.

- Footer delta (A121): `since` is either the version number from `cotrack_status` (the instance-wide newest event id,
  `latestEvent` in `src/mcp.js`, so it also fits a footer over several projects; digits = event id; `sinceVersion`,
  `changedSince` in `src/worker.js` – exact) or an ISO time (only as exact as the AI's clock). The MCP texts ask for the version.
  Each item appears once, in its latest state: one created and done since then is listed only under "erledigt" (`buildFooter`).
- Footer bar in the board (A134): off by default; ☰ → Chat-Fußzeile → Im Board (`boardFooterRow`) turns it on per device –
  `state.boardFooter`, localStorage `cotrack.boardFooter` = `single` | `multi` (`BOARD_FOOTERS`). `renderFooter` fetches only
  while it is shown; `footerNodes` turns the references in it into `refLink`s (`FOOTER_REF`, `footerKey`).
- Instance settings (table `settings`, migration 0006; web app ☰ → Chat-Fußzeile → Anpassen; `GET/PATCH /api/settings`) set the footer's
  default layout and group markers for API and MCP. Only the user token may change them; a `layout` in a request wins. A marker gets a ":" only when it ends in text ("Du:"), never after an emoji (`groupMark` in `src/worker.js`, `mark` in
  `src/ui.html` – keep both in sync).
  Who controls what (prompt vs. server vs. settings) is explained in `docs/PROMPT.md` → "Wozu der Prompt?".
