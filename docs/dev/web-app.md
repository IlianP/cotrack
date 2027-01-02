# Web app

Developer notes moved out of `CLAUDE.md` (A174): overview, quick access, board layouts and density, chains, project order, filters, the edit dialog, version check, PWA. The guard rails stay in `CLAUDE.md`.

- Overview (decision D34): the logo (`#homeBtn`, also ☰ and quick access) opens `#home` – `openHome`/`closeHome`,
  `homeModel`, `renderHome`, `homeCard` in `src/ui.html`; like the statistics it replaces bar and board (`body.home-mode`)
  and follows the poll. It reads the open items of all projects and the newest events, ranks "your turn" with
  `nextQueue(items, true)` (the Next order, without "Später" and the time filter). "New" = changes by the other side since
  the overview was last left (localStorage `cotrack.homeSeen`; the first time: 24 hours).
- Quick access and links to items (D34): `#pal` (Ctrl/⌘+K, ☰) – `openPal`, `palMatches`, `palCommands` in `src/ui.html`;
  items of all projects come from one `GET /api/items?status=all` per opening and are matched in the browser. The address
  `#slug/A14` opens that item (`hashTarget`, `openHashItem`, `openItemKey`); the edit dialog copies it (`itemUrl`) and
  `cotrack_get` (`src/mcp.js`) names it as `Link:`. References in pills open their item (`refLink`).
- Board layout (decision D30, landscape changed with A136): `layoutBoard` in `src/ui.html` picks one of three by the screen
  (`boardLayout`) – `fit` (landscape and portrait with room for two columns: the board fills the screen, `fitPlan` spreads the
  categories over the columns by item count, each scrolls on its own; the last column ends above the floating "+"), `page`
  (only landscape screens lower than 500px – phones held sideways – or with room for one column: the page scrolls, columns
  fill the width up to `BOARD_MAX` each, extra categories go under the shortest column, `packBoard`) and `swipe` (phones: one category per screen, one swipe = exactly one category (`scroll-snap-stop`); the
  neighbours are only hinted – faded, their items take no taps, a tap there jumps to them (class `cur`, `syncLaneChips`);
  the item lists contain only vertical overscroll, otherwise the sideways swipe is swallowed; the category toggles jump there
  instead of filtering). Column scroll positions survive live updates (`boardSig`).
- Compact board (D34, three steps since A135): `#denseBtn` steps `state.density` through `DENSITIES` – cards · `wrap`
  (whole title, no description; reference and title flow like a sentence, the signs float right of the first line) ·
  `line` (one line; a title that does not fit gives way to its short label, `fitTitles` after layout and resize – A138) –
  rendered in `renderItem`; localStorage `cotrack.dense` = `wrap` | `1` (= line, as before).
  A prerequisite that is done shows as ✓ instead of ⏸: `stillOpen` (open in the list, or in `ext_open`) – `GET /api/items`
  therefore annotates `ext_open`/`ext_next` like the project lists. Footer and text lists for the AI (`itemsAsText`) likewise
  drop ⏸ for blockers that are done or dropped (`blockerOpen` in `src/worker.js`, I23).
- Phone search row (A170): below 700px `.bar-view` scrolls sideways instead of squeezing sort and density next to an open
  search (test in `test/ui.test.mjs`).
- Filter bar short of room (A176): `fitFilterBar` tries `BAR_FITS` in order and keeps the first arrangement in which nothing is cut
  or covered (`arrangeBar`, `rowFits`): as always · 👤 🤖 (`#ownerChips`) at the end of `.bar-view`, the row above · one button with a
  menu (`#ownerBtn`, `#ownerPop`), in the filter row or above · one button, no counts (`tight`), a long label cut. Du/KI gives way
  before anything else. The review pile ☑ (A89) moves along but stays a button of its own beside the single one. An open
  search takes the room above, the bar rearranges by itself.
- Menus under a button (sort, Du/KI, labels; A177): `followPops` keeps an open one at its button on scroll, resize and
  rearranging; a scroll never closes it – a render gives scrolled columns their place back (`kept`), and that scroll closed the label
  menu after every tick. Closed by a tap beside it, its button, Escape, or when its button is gone.
- Search for one item with its project (A178): "CT:I29" (code or slug; `searchTarget`, `runSearch`) selects that project, says so in
  a toast and shows the item; filters that would hide it are lifted for this look only (`cotrack.filters` keeps them). The
  server's `q` matches a whole reference too (`queryItems`), not only texts that mention it.
- Chain order and filter (D41, A143): Ketten reuses the board's sort button with a list of its own – `DEPS_SORTS`,
  `state.depsSort`, localStorage `cotrack.depsSort`; `sortSpec` in `src/ui.html` picks the list by mode. `depsCompare`
  orders the chains ("rank": cycle, unknown reference, free, most open items behind (`v.behind`, the same count as
  "Auffällig"), then highest benefit and earliest due date of an open item; in "Erledigt" the latest finished first; every other order falls back to it). The chips in the "Auffällig"
  heading are buttons (`depsFilter`, `deps.noteFilter`, this page only): only chains with an item of that note.
  Within a chain's columns `depsOrder` (A160) places the cards so that few arrows cross: first pass as before, then sweeps
  both ways and neighbour swaps; an order replaces the first only with strictly fewer crossings (test in `test/ui.test.mjs`).
- Project order (D37, A120): the server lists projects by `updated_at` (every item change, by user or AI). The web app
  re-sorts on each device (`state.projectSort`, localStorage `cotrack.projectSort`; `sortProjects`, `PROJECT_SORTS` in
  `src/ui.html`): changed · name · opened (`noteProjectOpened`, localStorage `cotrack.projectOpened`). Chosen with the
  button in the picker's "Alle Projekte" row (`projectSortBtn`, `#projectSortPop`); every `state.projects` list follows it.
- Filters per project (this device): view (open · closed · all), Du/KI, category and – since D45 – density and the two sort
  orders (board `sort`, Ketten `depsSort`) are remembered for each project ("Alle Projekte" = `*` included) in localStorage
  `cotrack.filters` (`{slug: {view, owner, kind, density, sort, depsSort, labels}}`, `loadFilters`/`saveFilters`/`applyFilters` in
  `src/ui.html`) and applied when the project is opened (`selectProject`, boot). Saved on every change of one of them; a project
  without a record starts with `open`, no Du/KI, no category, and density/sort it lacks (also records from before D45) follow
  the device's last choice (`cotrack.dense`, `cotrack.sort`, `cotrack.depsSort` – still written on every change). The
  overview's tiles set filters on purpose and skip the stored ones (`homeGo(…, keepFilters)`) without saving them. Search text
  and the mode (Board · Next · Ketten) are not part of it.
- Empty fields in the edit dialog (I34): every optional field (sub-items, effort/benefit, short form, waiting on, source,
  due, labels, also in) sits in a cell of its own (`optCell`, `.opt[data-field]` in `src/ui.html`); empty, the cell holds a
  slim dashed "+ <label>" button that opens the field in place. Fixed order and pairs whatever is set – status and owner
  (always set) share the first pair, then source (nearly always set, full width), waiting on | due
  (mostly both empty – D42), labels | also in (D48); a pair with both empty keeps its two columns on phones too. Nothing moves or reorders.
  The short form (`short`) is called "Kurz"/"Short" in the UI, not "label" (that is D48), and sits right below the title (A185).
- Head and foot of the edit dialog (A186): reference + title and the link to the item are copied by two icons at the top right
  (`.head-copy`); the foot (`.edit-foot`) holds only delete, cancel and save, so that they share one row on every phone.
- Web app version (A124): the worker hashes `src/ui.html` (`UI_VERSION`, `fnv1a`) and writes it into the page (placeholder in
  `const UI_VERSION` in `src/ui.html` – keep exactly one occurrence). `json()`/`plain()` send it as `x-cotrack-ui`; `api()` in the
  page sends its own and calls `uiOutdated` on a mismatch (reloads when no dialog is open and nothing is typed, at most once a
  minute, otherwise a toast with "Neu laden"). Writes to `/api` from an outdated page – a different `x-cotrack-ui`, or none with
  `Sec-Fetch-Site: same-origin` (pages from before the check) – get 409 `client_outdated` (`outdatedPage`). Scripts and MCP send
  neither and are not affected. Reason: an old page's single-line source field merged two sources into one line (D36).
- Installable app (PWA): manifest and icons in `src/pwa.js`, served publicly by `src/worker.js`; no service worker (not needed
  for installing, and the app only works online anyway). Install entry: ☰ → Dieses Gerät, shown when the browser offers it.
- Retired categories (`kinds.active = 0`, e.g. T from methodology v1) never appear in the web app's filter or board, unless
  they still hold open items; their closed items stay in the database as history. The API no longer accepts new ones.
