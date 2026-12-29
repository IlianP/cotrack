<h1 align="center">cotrack</h1>

<p align="center">
  <b>Tie up loose ends – together.</b><br>
  One live list of open points per project – shared by you and your AI assistants.
</p>

<p align="center">
  <a href="https://cotrack-demo.ilianos1.workers.dev"><b>▶ Try the live demo</b></a> – no sign-up &nbsp;·&nbsp;
  <a href="docs/SETUP.md">Run your own</a> &nbsp;·&nbsp;
  <a href="docs/MCP.en.md">Connect your AI</a> &nbsp;·&nbsp;
  <a href="README.de.md"><img src="docs/img/flag-de.svg" height="12" alt=""> Deutsch</a>
</p>

<p align="center">
  <img src="docs/img/tour.en.gif" width="900" alt="cotrack in 20 seconds: the board of a project; the AI adds a warning through MCP and starts on a task; the user ticks an item off; then the views Next, Chains and Overview">
</p>

When you work with Claude, ChatGPT & co. across long conversations, things get lost: decisions you still have to make,
tasks the AI promised to do, ideas, risks. *cotrack* keeps these open points in **one live list per project** – you work
on it in the web app, your AI reads and updates the very same list through an [MCP server](docs/MCP.en.md) (or the HTTP API).

- 🤖 **Your AI keeps the list up to date.** It loads the status at the start of a session, adds items as they come up and
  closes what is done – no copying back and forth, no "where were we?".
- 🔖 **Stable references.** Every item has a reference like `A4` or `D2` that is **never reused**, so you can name it in
  any chat – and every new session starts with the same picture.
- 🧭 **You see what is next.** Board, *Next* (one item at a time, by benefit and effort), dependency chains and an
  overview of all projects – on the desktop, tablet and phone.
- ☁️ **Yours.** Runs on your own Cloudflare account (the free plan is enough): one Worker, one D1 database, no build step,
  no dependencies, MIT-licensed.

Every AI answer can end with the same one-glance status, the *chat footer* – yours first, then the AI's, then ideas and
warnings:

```
👤 D5 Choose license · A13 Install prompt
🤖 A6 Save tokens · A7 Rework README (+1)
💡 I10 Sub-items (+5)
⚠️ W1 Auth · W3 Rotate tokens
```

## A closer look

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/img/next.en.png" alt="The view Next: one item with effort, benefit and its checklist, the next items beside it"><br>
      <b>Next</b> – one item at a time: what you started first, then what is due, then the most benefit for the least
      effort. Effort and benefit are set with one tap.
    </td>
    <td width="50%" valign="top">
      <img src="docs/img/chains.en.png" alt="The view Chains: arrows from each prerequisite to the items waiting for it"><br>
      <b>Chains</b> – what waits for what. The item that is free to start stands out, and “Worth a look” names what
      holds up the most.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/img/overview.en.png" alt="The overview: four figures and one card per project"><br>
      <b>Overview</b> – every project on one page: your turn, overdue, with the AI, new for you – projects that need you
      come first.
    </td>
    <td width="50%" valign="top">
      <img src="docs/img/phones.en.png" alt="cotrack on two phones: the board in light mode, Next in dark mode"><br>
      <b>On the phone</b> – one category per swipe, dark mode follows the system, and it installs as an app.
    </td>
  </tr>
</table>

All pictures show the invented projects of the [public demo](https://cotrack-demo.ilianos1.workers.dev) – in English or
German, whichever your browser speaks. Change whatever you like in it – it is reset every night.

> The methodology behind cotrack (categories, rules, relation to PRINCE2/RAID) is described in
> [docs/METHODOLOGY.md](docs/METHODOLOGY.md), the matching prompt for Claude and ChatGPT in
> [docs/PROMPT.en.md](docs/PROMPT.en.md). (German: [METHODIK.md](docs/METHODIK.md), [PROMPT.md](docs/PROMPT.md).)

## How it works

1. **One list per project.** A project is usually a GitHub repository. Items are grouped in four categories:
   **A** action (yours or the AI's) · **D** decision · **I** idea (💡) · **W** warning (⚠️).
2. **Both sides write to it.** You use the web app; the AI calls tools such as `cotrack_status` at the start of a
   session and `cotrack_add` / `cotrack_update` while it works. Every change records who made it.
3. **Sessions stay in sync.** A new conversation loads a compact status (or only the changes since the last one),
   so it knows what is open without you re-explaining.

## Features

Everything cotrack does – from sub-items, due dates and undo to statistics and the installable app:

<details>
<summary><b>All features</b></summary>

- **Categories** – the default set above; configurable (`/api/kinds`).
- **Stable references** per project and category, never renumbered or reused. Accepting an idea *converts* it
  (`I3` → `A7`); the idea stays visible with a link. Dropped ideas are kept as "verworfen", not deleted.
- **Dependencies** – `D1 ▶A2` = D1 first, then A2; `A2 ⏸D1` = A2 waits for D1. Stored one way, computed both ways.
- **Sub-items** – an action (A) can carry a short checklist (`- [ ] step` in its description, at most 8). No references of
  their own; board, lists and footer show the progress (`A17 Post 2/4`), and the AI ticks a step with `cotrack_update check`.
- **Review pile** – when the AI has delivered and only you can check (your phone, your account, your approval), it sets its own
  action to "for review", with one sentence on how to check – instead of giving you a new task. On the board these items come
  first (`☑ 3` in the filter bar shows only them), and Next has a tab "To check": *Looks good* closes the item, *Needs work …*
  hands it back to the AI with what is missing. The footer only counts them: `☑ 3 to review`.
- **Warnings with an answer** – link an action or idea as a measure against warnings; the warning shows it (`🛡 A7`) and asks
  "settled?" once it is done. Instead of leaving it open forever, you can also accept a warning deliberately – with a reason
  and, if you like, a date to look again. The footer lists only warnings that have no answer yet.
- **Decision log** – a decision is closed with its outcome, the rationale and who made it. What the AI decides itself (only what matters and
  is hard to undo) is *provisional*: it blocks nothing and waits in the review pile until you say *Looks good* or object, which opens
  it again for you. ☰ → Decisions lists them all, newest first, and copies them as Markdown.
- **Effort and benefit** – optional, coarse values for actions and ideas: effort `XS` (≤ 5 min) · `S` (≤ 30 min) · `M` (≤ 2 h) ·
  `L` (≤ 1 day) · `XL`, benefit low · medium · high. The AI estimates both when it adds an item (shown dashed / with "?" until you
  confirm or change them with one tap); decisions inherit the benefit of what waits for them. Next sorts by them, and the
  statistics have a tab of their own.
- **Projects** – one per GitHub repository (or anything else; a project can also cover several repositories), plus a
  cross-project view. Each has a unique slug and an optional 2–4 character **code** you choose (e.g. `CT`), used for
  qualified references like `CT:A14` when one conversation spans several projects.
- **Repository link** – a `COTRACK.md` in the repo root tells AI assistants which project the repo belongs to
  ([details below](#linking-a-repository)).
- **Labels** – free labels such as `#puzzle` on any item, for parts of a project (e.g. one game in a project "games");
  at most five per item, lower case. A project's labels come from its items – there is no list to keep. The `#` filter next
  to You/AI (shown only while the project has labels) picks one or several; board, Next, Chains and statistics follow it,
  and a label on a card filters to it. The edit dialog suggests labels as you type (part of the name is enough); ✎ in the
  filter menu renames, merges or removes a label on every item. Search and quick access find labels (`#puz` searches
  labels only). The AI sets them with `labels` and takes a repository's label from its `COTRACK.md` (`label:`).
- **MCP server** – works with Claude (claude.ai, Claude Code) and ChatGPT; answers are compact text to save tokens.
- **Live** – the web app picks up changes made by you or an AI within a few seconds.
- **A board for every screen** – the board fits on one screen and every category scrolls on its own, so the others stay in
  view: in landscape the columns fill the whole width, upright (monitor, tablet) small categories share a column. On phones
  you swipe from category to category, and a tap on D, A, I or W jumps right there.
- **Overview** – a tap on the logo shows all projects on one page: four figures across all projects (your turn, overdue,
  with the AI, new for you – each leads to the matching view) and one card per project with its open items by category,
  your next three items, what waits or sits with the AI, and what is due. Projects that need you come first.
- **Quick access and links to items** – Ctrl+K / ⌘K (or ☰) opens one field for everything: an item of any project by
  reference ("A14", "WEB:A14") or keyword, a project, a view. Every item has a link (`…/#project/A14`, copied in the edit
  dialog; `cotrack_get` tells the AI), and references on the cards (⏸ A10, ▶ A16) open the item they name. The board's
  search takes "WEB:A14" too: it switches to that project and shows the item.
- **Sort and compact view** – the icon next to the search sorts the board by number (default), by last change, by date
  added or by due date. Sorted by time, each card shows how long ago it was (who: in the tooltip), and what changed in the
  last 24 hours is tinted. The icon next to it steps through cards, a compact view with the whole title (for narrow
  columns, e.g. on a tablet) and one line per item (a title that does not fit shows its short label instead). A
  prerequisite that is done shows as ✓ instead of ⏸. Remembered on each device.
- **Project order** – the button in the "All projects" row of the project list chooses how projects are listed: recently
  changed (default; by you or the AI), by name (A–Z) or recently opened on this device. Applies to every list of projects
  in the web app, remembered on each device.
- **Due dates** – a date on an item shows the weekday and how far away it is ("Thu, 19/11 · 2 days overdue"), amber from
  two days before, red after. The AI sets it only for real dates (`due`), never estimated.
- **Sources as links** – up to three per item, one per line (normally one). With a GitHub repository on the project,
  "PR #7", "#12", commit hashes and file paths in an item's source open the matching page. With several repositories they
  go to the first one; "name#7" or "name PR #7" opens the repository with that name.
- **Session links** – Claude Code sends the address of its session with every change; the edit dialog links the session an
  item was last worked on (and the first one), the history every step. Chats (claude.ai, ChatGPT) do not know their address, so those items carry none.
- **Chat footer** – the summary above, one line per group or everything in one line – your choice in the web app
  (☰ → Chat footer → Customize), as are the markers 👤 / 🤖; a short "new / done" line for answers that change things. With
  several projects in play it stays short: one line per project the session changed, plus your next one to three items. In the chat every reference is a link that opens the item. If you would rather keep the overview on the board, choose *Changes and next step*:
  what the session changed, your next one to three items and what is up for review, each a link into cotrack. On the board it shows as a bar at the bottom only if you turn it on (☰ → Chat footer
  → On the board, per device: one line or one line per group); its references open the item.
- **PrioFlow** – a skill that has the AI rate the open items and guide you through the next ones
  ([details below](#prioflow-what-is-next)).
- **Next** – a view that shows one of your items at a time: first what you have started, then what is overdue or due
  within two days, then benefit relative to effort
  (an item is worth at least as much as what waits for it), decisions before actions, oldest first. A time filter
  (5 min · 30 min · 2 h) shows only what fits. Set or confirm effort and benefit right on the card. *Done* (decisions with an
  optional outcome), *Later*, undo in the toast.
- **Undo** – after your own changes in the web app (done or reopened, saved in the edit dialog, deleted, quickly added,
  effort and benefit set) the toast offers *Undo*, also with Ctrl+Z / ⌘Z while it is shown. Only fields nobody else changed
  since are put back. Deleting asks no question any more: a deleted item can also be restored later in the history panel,
  under its own reference.
- **Chains** – the third view (switch at the top: Board · Next · Chains) shows what waits for what: arrows from the
  prerequisite to the waiting item, done prerequisites dashed, freed-up items highlighted, cycles and unknown references in
  red; plus "Worth a look" (freed up, holds up the most, your turn). Filters and search only fold items away ("⋯ 2"), the
  chain stays whole. Its chips filter the chains (only those with something freed up, for example). The sort button orders the
  chains: Important (cycles and unknown references, then what is free, then what holds up most, then benefit and due date), Number, Size, Recently
  changed, Due date or Benefit – remembered on each device. On phones held upright a chain is a list, one card per line, with
  the arrows running along the left side.
- **STATUS.md export** – the "Offene Punkte" section for handovers.
- **Audit trail and history** – every change is logged with who made it (you or the AI); the clock in the top bar shows
  it, marks what the AI changed since you last looked and counts it on the button. Each item's edit dialog has a
  collapsible history of its own (when · who · which fields, changes within 5 minutes combined – only what changed in
  the end: a change you undid or set back leaves no row), including the idea or warning it was converted from.
- **Statistics** – ☰ → *Statistics*, for one project or all: an overview (key figures, created and done per day,
  open by category, lead times, activity by weekday and hour), a weekly report (with streak, records and what becomes of
  ideas; copyable as text), flow & age (cumulative flow, the age of every open item, waiting times) and effort & benefit
  (a benefit × effort matrix with quick wins and time sinks, benefit done per week, lead time per effort class, a rough forecast).
- **Installable as an app** – Chrome/Edge on Android and the desktop: ☰ → *Install as app*; cotrack then runs in its own
  window with its own entry in the app switcher, and on Android links to it open in the app. iOS: Share → *Add to Home Screen*.
- **Token for another device** – ☰ → *Show token* shows the token this device signed in with (hidden until asked) and copies
  it; Cloudflare never shows a secret again.
- **Connected apps** – ☰ → *Connected apps* lists the AI apps connected through OAuth (claude.ai, ChatGPT, Claude Code …)
  and disconnects one or all of them, without opening the app itself.
- Responsive (phone, tablet, desktop), dark mode (follows the system, or set light/dark in ☰), **no build step, no dependencies** (plain Cloudflare Worker + D1).
- **German and English – for you and your AI** – ☰ → *Language* sets one language for the web app on every device and for
  what cotrack tells Claude, ChatGPT & co. (instructions, tool descriptions, answers, footer). Without a choice ("Auto") the
  web app follows the browser language and the AI gets German.

</details>

> **Status:** early and used daily by its author. Access is protected by a single secret token only (no login, no roles) –
> fine for personal use, not for sharing a deployment with strangers. See the roadmap. Everything is available in German and
> English: the web app and what the AI gets from cotrack (MCP, text answers, footer – one setting, ☰ → *Language*), the
> consent page (browser language) and the docs; code and API field names are English. This README is available in English
> and [German](README.de.md).

## Architecture

```
Browser (src/ui.html) ────────┐
                              ├─► Cloudflare Worker ─► D1 (SQLite)
AI (MCP or HTTP API) ─────────┘   src/worker.js · src/mcp.js · src/oauth.js
                                  Bearer token or OAuth → actor "user" | "ai"
```

## Self-hosting

**New to Cloudflare?** Follow the step-by-step guide [docs/SETUP.md](docs/SETUP.md): it covers creating a free account,
deploying (in a terminal or only in the browser), your token and connecting your AI – and which steps your AI assistant
can do for you. cotrack runs on **your own Cloudflare account**; the free plan is enough for personal use.

Short version for those who know Cloudflare (requirements: a Cloudflare account and Node.js 22+):

```bash
npm install
npx wrangler login
npx wrangler d1 create cotrack-db          # put the id into wrangler.toml
npm run db:migrate
npm run deploy                             # prints your address, e.g. https://cotrack.<you>.workers.dev
npx wrangler secret put TOKEN_USER         # your token, e.g. openssl rand -hex 24
```

Open your worker address, enter your token, create a project. Connect your AI with `<your-address>/mcp` (OAuth; you confirm
once with your token). Optional `TOKEN_AI`: a fixed token for AI tools without a browser, see [docs/MCP.en.md](docs/MCP.en.md).
Language for the web app and your AI assistants: ☰ → *Language* (`EN` for English; without a choice the AI gets German).
Footer layout and markers: ☰ → *Chat footer → Customize* in the web app.
After pulling updates, run `npm run db:migrate` again before deploying – new versions may add migrations.
An open web app notices an update and reloads by itself as soon as no dialog is open; until then the server refuses its
changes (409 `client_outdated`), so an outdated page cannot damage data stored by the new version. Scripts and MCP are not affected.

**Tests:** `npm test` starts the worker locally on a fresh, temporary database (`wrangler dev`, test tokens – your data and
`.dev.vars` stay untouched) and runs `test/*.test.mjs` against it: API, MCP and – when Playwright is installed – the web app
in a real browser. Every fix gets a test that fails without it.

**Screenshots:** `node demo/screenshots.mjs` renews the pictures in `docs/img/` (clip and screenshots, German and English)
from a local instance with the demo projects – after visible changes to the web app. Needs Playwright and ffmpeg.

## Connect your AI (MCP)

`POST /mcp` speaks the Model Context Protocol
(Streamable HTTP, stateless, implemented without a library in [`src/mcp.js`](src/mcp.js)). Tools: `cotrack_projects`, `cotrack_project_create`, `cotrack_project_update`,
`cotrack_status`, `cotrack_list`, `cotrack_get`, `cotrack_add`, `cotrack_update`, `cotrack_convert`, `cotrack_footer`,
`cotrack_labels`, `cotrack_changes`. There is deliberately no delete tool: the AI drops items (`status: "dropped"`), nothing is lost.

Claude Code, for example (then `/mcp` → `cotrack` → authenticate):

```bash
claude mcp add --transport http cotrack <your-address>/mcp
```

**claude.ai and ChatGPT** connect via **OAuth** ([`src/oauth.js`](src/oauth.js), no library): add a connector with the
URL `<your-address>/mcp`; cotrack opens a consent page once, you confirm with your token, and the app gets
short-lived tokens that act as `ai`. No secret appears in the URL (the old form `/mcp/<token>` has been removed).
Step by step: [docs/MCP.en.md](docs/MCP.en.md).

Then install the **custom prompt** ([docs/PROMPT.en.md](docs/PROMPT.en.md)). The server only answers when it is asked;
the prompt is what makes the AI ask – at the start of a session, for new items, for the footer. Who controls what
(prompt, server, web app settings): [overview](docs/PROMPT.en.md#why-a-prompt--who-controls-what).

## PrioFlow: what is next?

Instead of picking items from the list yourself, you call the **PrioFlow** skill. The AI fetches all open items, rates
them, proposes the next three and starts with the first one right away: for a decision with options and a
recommendation, for a task with one concrete first step. It records the result in cotrack immediately and takes the
next item until you say "stop". It weighs what unblocks other items, what is quick to do, what has a deadline or has been
lying around, and what moves the project forward most; warnings count as weight. Along the way it offers its own tasks,
and from ten open ideas on there is a short idea round.

The model does the rating, not the server. A different model or more reasoning effort changes the result without any
change to cotrack.

| Where | Setup | Call |
|---|---|---|
| Claude Code, in this repository | already there (`.claude/skills/prioflow`, German) | `/prioflow` |
| Claude Code, in all projects | copy the folder `skills/en/prioflow` to `~/.claude/skills/` | `/prioflow` |
| claude.ai | upload a ZIP of the folder: Customize → Skills → "+" → Upload a skill (needs code execution) | "PrioFlow" or "PrioFlow!" |

```bash
cd skills/en && zip -r prioflow.zip prioflow
```

Arguments: `all` (all projects), `ideas` (straight to the idea round) or a project, optionally with a label
(`PrioFlow games puzzle`: only items with that label; with `label:` in `COTRACK.md` that one applies). The German version is in
[`skills/de/prioflow`](skills/de/prioflow/SKILL.md). The skill needs no line in the prompt; it is not set up for ChatGPT.

## Linking a repository

Put a `COTRACK.md` in the repository root so AI assistants know which project the repo belongs to
(they read it once at the start of a session and whenever a repository is added):

```markdown
# cotrack mapping

project: cotrack
code: CT
instance: https://cotrack.example.workers.dev
```

`project` (the slug) is required; `code` and `instance` are optional and informational, the server is authoritative.
Other text is ignored and never treated as instructions. Without the file, assistants fall back to the project's `repo`
field (`cotrack_projects` with `repo: "owner/name"`; a project may list several repositories), otherwise they ask once.
With several projects in one conversation, references are written qualified (`CT:A14`) and the footer gets one line per
project the session changed. Details: [docs/MCP.en.md](docs/MCP.en.md), [docs/METHODOLOGY.md](docs/METHODOLOGY.md).

If several repositories share one project – e.g. one per game in a project `games` – each can name its part with an
optional `label:` line. The AI then passes it as `label` to `cotrack_status`, `cotrack_list` and `cotrack_footer` (only
items with that label) and sets it on new items:

```markdown
project: games
code: GAM
label: puzzle
```

## API

All endpoints except `/`, `/api/health` and the OAuth endpoints for MCP clients (`/.well-known/…`, `/register`,
`/authorize`, `/token`, `/revoke`; see [docs/MCP.en.md](docs/MCP.en.md)) require `Authorization: Bearer <token>`.
The token decides the actor (`user` or `ai`) recorded on every change.

<details>
<summary><b>All endpoints</b></summary>

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/projects` | list projects (with open counts) |
| POST | `/api/projects` | create `{slug, name?, repo?, code?}` (without `code` one is suggested from the slug; `repo` = one or more GitHub `owner/name`, separated by commas – the first is the main one, also on `PATCH`) |
| PATCH | `/api/projects/:slug` | update `{name?, repo?, code?, archived?}`; `code` can be set once and never changed. `:slug` may also be the code |
| GET | `/api/code-suggestion?slug=` | first free code for a slug (initials, then first 2–4 letters) |
| GET | `/api/projects/:slug/items?status=open\|closed\|all&kind=&owner=&label=&q=&format=text&lang=de\|en` | list items (`format=text`: one compact line per item, for AI assistants); includes items of other projects shown here (`also_in`, with `ext_open`/`ext_next` for links outside the list) unless `shared=0`; `label=a,b`: only items with one of these labels; `q` searches labels, outcome and rationale too, `q=#puz` only labels; `pile=1` with `status=open` or `status=review` adds the AI's provisional decisions |
| POST | `/api/projects/:slug/items` | create `{kind, title, short?, body?, owner?, status?, waiting_on?, also_in?, labels?, source?, session?, due?, effort?, benefit?, review_note?, mitigates?, seq?}` – `waiting_on` may name items of other projects (`"IMM:A2"`), `also_in` lists further projects that show the item (`"IMM"`); `labels` = up to 5 labels, a string (separated by comma, space or semicolon) or an array – stored lower case without "#", letters and digits first, then also `.` `_` `-`, at most 30 characters each; empty clears (on `PATCH` too); `source` = up to 3 sources, one per line; `session` = the https address of the chat or coding session the change comes from (kept as `first_session`/`last_session`, on `PATCH` and `convert` too; empty clears it); `effort` `XS\|S\|M\|L\|XL`, `benefit` `low\|medium\|high`, only for A and I; `sized_by` records who set them (`ai` = estimate); `confirmed: true` marks values the user named or confirmed in a chat; `review_note` (at most 500 characters) goes with `status: "review"`: how to check it – required from the AI, and on `PATCH` with another open status it says what is missing; `mitigates` (A and I only): warnings of the same project the item helps against (`"W1, W6"`); `decided_by` (D only, `user\|ai`) with `result` and `rationale` adds a decision already made (`done`) |
| GET / PATCH / DELETE | `/api/projects/:slug/items/:ref` | read / update / delete, e.g. `.../items/A3` or qualified `.../items/CT:A3`; `PATCH {check: 2}` / `{uncheck: "text"}` ticks a sub-item of an action (number, `"2,3"` or text) without rewriting the body; `PATCH {effort, benefit}` sets them – sending them again unchanged confirms an estimate (with the user token, `sized_by: "ai"` keeps them an estimate, used by undo); `PATCH {resolution, result, due?}` closes a warning with its outcome: `accepted` (needs `result`; `due` = when to look again), `mitigated` or `occurred`; `PATCH {decided_by, result, rationale}` closes a decision (one by the AI needs both texts and stays provisional until `{confirmed: true}`, stored as `confirmed_by: "user"`; closed without `decided_by`, it is recorded as decided by whoever closed it, so with the AI token as provisional; to change the outcome or rationale of a decision of the user, the AI token has to send `decided_by`; `said_by: "ai"` in the answers = the AI wrote down the user's word); open warnings carry `measures: [{ref, kind, status, title}]` in the answers; `expect: {status: "done", …}` writes only if the item still holds these values, otherwise 409 `conflict`; `undo: true` notes on the event that it puts back an earlier change (the web app's undo); when it puts back all of the item's latest change, the item's changed time and author (and a closing time) return to what they were before, noted on the event as `undo: {at, by}` |
| POST | `/api/projects/:slug/items/:ref/restore` | bring a deleted item back under its own reference, from the snapshot in its last event (only while the deletion is its latest event) |
| POST | `/api/projects/:slug/items/:ref/convert` | accept an idea: `{kind: "A"}` → new item (labels move along), idea closed with link |
| GET / PATCH | `/api/projects/:slug/labels[/:label]` | the project's labels, taken from its items: `{labels: [{label, open, total}]}`; `PATCH …/labels/:label {to}` renames the label on every item – if `to` is already in use the two are merged, an empty `to` removes it everywhere |
| GET | `/api/projects/:slug/footer?format=text&since=1492&max=8&delta=1&layout=multi\|single\|changes&lang=de\|en&label=&session=&links=1` | chat footer (`since`: a version number, e.g. from `/version` or `cotrack_status` – or an ISO time; `layout=multi`: one line per group, `single`: one line, `changes`: changes and next step with Markdown links, where `session` tells the session's own changes from others – without `layout` the web app setting applies; `delta=1`: only `new: … · for review: … · done: …`; `lang`: `new / done` or `neu / erledigt`; `label`: only items with that label; `links=1`: every reference as a Markdown link to its item, as over MCP) |
| GET | `/api/footer?projects=CT,TEST&format=text&since=1492&delta=1&layout=&session=&links=1` | footer for several projects: with `since` one line per project the AI changed since then, by name (`session` as above), plus up to three next items (empty when nothing changed), without `since` one line of numbers per project; `layout=changes`: the same with links; `layout=multi\|single`: the full footer, one block each (`CT ▸ …`); `links=1` as above |
| GET | `/api/projects/:slug/status.md?lang=de\|en` | "Open points" section for `docs/STATUS.md` |
| GET | `/api/projects/:slug/decisions.md?lang=de\|en` | the decision log as Markdown, newest first: outcome, rationale, who decided |
| GET | `/api/projects/:slug/events?after=&before=&limit=` | change log, newest first, with the item's current title (`before`: page back, `limit` ≤ 500, default 100) |
| GET | `/api/events?after=&before=&limit=` | change log across all projects |
| GET | `/api/projects/:slug/items/:ref/events` | one item's change log, newest first (≤ 500): `{ref, from, events}` – `from` = the items it was converted from (nearest first, `deleted: true` if removed since), whose events are included |
| GET | `/api/stats?project=&tz=&label=` | statistics for the web app (per day, open by category, lead times, streaks, records, ideas, waiting times, activity by weekday and hour, effort & benefit); without `project` across all projects; `tz` = the browser's `getTimezoneOffset()`; `label` = only items with one of these labels |
| GET | `/api/items?owner=user&status=open&format=text` | items across all projects (as JSON with `ext_open`/`ext_next` like the project lists) |
| GET / POST | `/api/kinds` | list / create-or-update categories |
| GET / DELETE | `/api/oauth/connections[/:id]` | connected apps (OAuth, see [docs/MCP.en.md](docs/MCP.en.md)): `GET` lists `{connections: [{id, name, host, last_active, expires}]}`, `DELETE` ends one (`/:id`) or all; only with `TOKEN_USER` |
| GET / PATCH | `/api/settings` | instance settings `{footer_layout: "multi"\|"single"\|"changes", footer_label_user, footer_label_ai, language: "de"\|"en"}` (defaults `multi`, `👤`, `🤖`, `de`); `null` or `""` restores the default; `PATCH` only with `TOKEN_USER` |

</details>

Text answers (`format=text`, `status.md`, footer) are written in the instance language (`language` in `/api/settings`)
unless the request has `lang=de|en`.

Status values: `open`, `doing`, `blocked`, `review` (for review, A only), `done`, `dropped`. Owners: `user`, `ai` or any name (default: the creator).
`seq` lets you import an existing reference (e.g. `A3` from a chat); a reference that was ever used is rejected.

```bash
export COTRACK_URL=https://cotrack.example.workers.dev COTRACK_TOKEN=...
curl -s -H "Authorization: Bearer $COTRACK_TOKEN" "$COTRACK_URL/api/projects/cotrack/footer?format=text"
curl -s -X POST -H "Authorization: Bearer $COTRACK_TOKEN" -H 'content-type: application/json' \
  "$COTRACK_URL/api/projects/cotrack/items" -d '{"kind":"D","title":"Lizenz","owner":"user"}'
curl -s -X PATCH -H "Authorization: Bearer $COTRACK_TOKEN" -H 'content-type: application/json' \
  "$COTRACK_URL/api/projects/cotrack/items/D1" -d '{"status":"done"}'
```

## Roadmap

- Sync with `docs/STATUS.md` in GitHub repositories
- WebSocket live updates (Durable Objects) instead of polling
- Proper login (Cloudflare Access / OAuth) and multi-user support
- Per-pull-request preview deployments with a separate test database

The open points of this project are tracked in cotrack itself – see [docs/STATUS.md](docs/STATUS.md).

## License

[MIT](LICENSE)
