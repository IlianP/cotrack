# cotrack as an MCP server

**English** · [Deutsch](MCP.md)

## What is MCP?

The **Model Context Protocol** is a power socket for AI assistants. An MCP server describes a handful of
**tools** (name, purpose, parameters). Claude, ChatGPT & co. read these descriptions and call the tools on their own
when it fits – nobody has to write `curl` commands.

Technically these are just JSON messages (JSON-RPC 2.0) sent over HTTP to **one** address:

| Step | Message from the AI client | Answer from cotrack |
|---|---|---|
| 1. Handshake | `initialize` | protocol version, name, short usage note (`instructions`) |
| 2. Tool list | `tools/list` | the tools below, with parameters |
| 3. Use | `tools/call` with name + arguments | short text, e.g. `A11 created: …` |

The whole server is in [`src/mcp.js`](../src/mcp.js) (no library, easy to read).

## Tools

| Tool | Purpose | reads/writes |
|---|---|---|
| `cotrack_projects` | projects (slug, code, repositories) with the number of open items; with `repo` only the project for that repository (a project can have several), with `archived` archived ones too | reads |
| `cotrack_project_create` | create a project, with your slug and code (only when you ask for it) | writes |
| `cotrack_project_update` | rename a project, set its repositories (`repo`: one or more `owner/name`, comma separated, the first is the main one; replaces the whole list – also on `cotrack_project_create`), add a code, archive or restore it (`archived`) | writes |
| `cotrack_status` | session start: footer + open items + version number; 📝 = the item has a description; `[for review]` = you check; `[provisional]` = decided by the AI, not confirmed by you yet; `= …` = the outcome; `↩` = needs work, what is missing; `🛡` = measure (on a warning its measures, on A/I the warnings); accepted warnings due for another look get a line of their own; `#name` = label; items of other projects shown here carry their code ("FIN:W3"); if the project has labels, a "Labels:" line names them with their number of open items; the "Links:" line shows the AI how to link references in the chat; `label` = only items with that label | reads |
| `cotrack_list` | filtered list (status, category, owner, `label`, search – `q` searches labels, outcome and rationale too, "#puz" labels only) | reads |
| `cotrack_get` | one item with its description, labels, due date, session link and the link that opens it in the web app | reads |
| `cotrack_add` | add a new item – short title (at most 80 characters), brief description (about five lines, details via a link in `source` – normally one source, up to 3, one per line); from 100 characters of title or 600 of description the server answers with a note; for A and I with estimated effort (`effort` XS–XL) and benefit (`benefit` low/medium/high); `due` = a real date (YYYY-MM-DD), always set when one is named, never estimated – when only the text names one, the answer points it out; `session` = the address of its own session, with every change when the AI knows it (Claude Code), never guessed – also on `cotrack_update` and `cotrack_convert`; when the AI changes an item last worked on in Claude Code without `session`, the answer reminds it; the server records the origin itself (which client, e.g. "via claude.ai") – from the connection's `clientInfo` and the name of its OAuth registration, "unknown" for fixed tokens | writes |
| `cotrack_update` | change, close (`done`), drop (`dropped`), hand over for review (`review` with `review_note`); close a warning with its outcome (`resolution`, `result`); close a decision with `result`, `rationale` and `decided_by`, mark it as confirmed with `confirmed`; `mitigates` = warnings an A/I helps against (also on `cotrack_add`); `check`/`uncheck` ticks sub-items of an action; change `effort`/`benefit`; set or clear `due`; `also_in` = further projects where the item is shown as well; `labels` = the item's labels (replaces all, empty clears) – both also on `cotrack_add` | writes |
| `cotrack_convert` | accept an idea → A or D (labels always move along, effort and benefit into an action) | writes |
| `cotrack_footer` | only the footer, every reference as a Markdown link to the item; several projects (comma) = short form: with `since` one line per project this session changed, plus up to three next items (nothing changed = no footer), without `since` one line of numbers per project – the full list per project only with `layout` = `multi` or `single`; `delta` = only "new/for review/done" since `since` (the version number from `cotrack_status`, or an ISO time), `layout` = `multi` (one line per group), `single` or `changes` (this session's changes and the next steps, with links); `session` = the address of its own session, tells its own changes from others with `changes` and with several projects; without `layout` the web app setting applies (☰ → Chat footer → Customize); `lang` = `de` or `en`; `label` = only items with that label | reads |
| `cotrack_labels` | a project's labels with the number of open items and of all items; with `from` and `to` renames a label on every item (if `to` is already in use, the two merge), with `from` and an empty `to` removes it everywhere – only when the user asks | reads; with `from` writes |
| `cotrack_changes` | only the changes since a version number (saves tokens in follow-up sessions); including those of items shown here or linked across projects | reads |

Deliberately **no deleting** by the AI – items are dropped with `status: "dropped"`, projects archived, so nothing is lost.
A project's slug and code are fixed: references like "CT:A4" in chats and documents stay valid.

Wherever `project` is required, the **slug or the code** works (`cotrack` or `CT`). `cotrack_get`, `cotrack_update`
and `cotrack_convert` also take a **qualified reference** (`ref: "CT:A4"`); `project` may then be omitted.

**Across projects (decision D26):** an item belongs to exactly one project. With `also_in` (e.g. `"IMM"`) it appears in further
projects as well – in `cotrack_status`, `cotrack_list` and the footer, there with its code ("FIN:W3"); in its own project
`⇄IMM` shows that it is shared. `waiting_on` takes references of other projects (`"IMM:A2"`). While working in IMM, the AI may
send `project: "IMM"` with `cotrack_update` for FIN:W3, as long as the item is shown there.

**Review pile (decision D28):** when the AI has delivered and only you can check, it sets its own action to `status: "review"`
("for review") and writes one sentence into `review_note`: where and how you check – without it the server refuses. If there was
no item yet, `cotrack_add` with `review_note` adds it directly for review. When you say it is fine in the chat, the AI sets it
to `done`; when you say what is missing, to `open` with `review_note` = what is missing. `cotrack_list` with `status: "review"`
shows the pile. If it adds an action like "Review and merge PR #12" for you anyway, the answer points to the review pile.

**Warnings (decision D28):** `mitigates: "W1"` on an action or idea makes it a measure against W1. When the AI finishes the last
measure, the answer tells it to ask you whether that settles W1 – nothing closes by itself. `resolution` closes the warning:
`mitigated`, `occurred` or `accepted`; the AI may accept only when you say so, with `result` (the reason, required) and, if you
like, `due` (when to look again).

**Decisions (decision D28):** `decided_by` (`user` or `ai`) with `result` and `rationale` closes a D; `cotrack_add` adds one already made
that way. One by the AI needs both texts and is provisional: `cotrack_status` shows it as `[provisional]`, it counts in "☑ n to review"
and appears in `cotrack_list` with `status: "review"`; the answer tells the AI to name it to you. If you agree, it sends `confirmed: true`;
if you object, the decision is open again, for you, with `review_note` = your objection. When the AI closes a D without `decided_by`
(converting it included), it counts as the AI's, so it is provisional; the answer asks for the outcome and who decided.
`decided_by: "user"` only counts when you said so: the answer reminds the AI, and the entry is marked "according to the AI". To change the
outcome or rationale of a decision of yours, the AI has to send `decided_by` along, otherwise the server refuses (`missing_field`).

**Labels (decision D48):** labels divide a project into parts, e.g. the games in a project "games". `labels` on
`cotrack_add`/`cotrack_update` sets them (comma separated, at most 5, lower case, without "#"), `label` filters
`cotrack_status`, `cotrack_list` and `cotrack_footer` (several separated by commas: items with any of them). If `COTRACK.md`
has a `label:` line, the AI passes that label there and sets it on new items; otherwise it uses existing labels and creates
a new one only when needed. If a label is new in the project and resembles an existing one ("puzzles" next to
"puzzle"), the answer says so; a brand-new label in a project that already has labels gets a note listing the existing ones.

## Language

The server speaks German or English – the usage note (`instructions`), the tool descriptions, the answers and error
messages. MCP itself does not tell the server which language the user speaks, so you choose it once for your
installation: in the web app ☰ → **Language** (`DE` / `EN`) – the same setting as the web app's own language, on every
device. It applies to every connected AI from the next request on; without a choice ("Auto") the AI gets German.

Exception: `cotrack_footer` has its own `lang` – for a conversation in the other language (`new / done` vs.
`neu / erledigt`). The English prompt ([PROMPT.en.md](PROMPT.en.md)) always sets `lang "en"`.

The same setting is the default for the API's text answers (`format=text`, `status.md`, footer); there, too, `lang=de|en`
in a request wins. Item titles stay as you wrote them.

## Which project belongs to the conversation?

The AI decides that, not the server: the MCP server cannot see which repository the conversation is about.
To make this reliable, three layers work together:

1. **The server's `instructions`** – cotrack sends a usage note when connecting that describes the assignment
   (read `COTRACK.md`, otherwise `cotrack_projects` with `repo`, otherwise ask). Clients that pass it on (Claude Code does)
   need nothing else.
2. **Custom prompt** ([PROMPT.en.md](PROMPT.en.md): part 1 base + part 2 cotrack addendum) – applies in every chat, also where
   a client does not show the server's note (claude.ai, ChatGPT). Since v2.19 it only covers the entry point; the working rules come with the answer of `cotrack_status`. Why it is needed next to the server and who controls what:
   [PROMPT.en.md → Why a prompt?](PROMPT.en.md#why-a-prompt--who-controls-what)
3. **A note in the repository** (optional) – one line in `CLAUDE.md` or `AGENTS.md`, e.g. "Open points: cotrack project, see COTRACK.md".
   Claude Code loads these files by itself; that way it also works without the prompt.

`COTRACK.md` in the repository root is the mapping (template in the [README](../README.md#linking-a-repository)). If it is
missing, the project's `repo` field is the fallback; it may name several repositories. If several repositories share one
project, an optional `label:` line names the part the repository works on – the AI then sees and keeps the items with that
label (see Labels above).

## Connecting

`<your-address>` is the address of your cotrack installation, e.g. `https://cotrack.your-name.workers.dev` – you get it
during setup ([SETUP.md](SETUP.md), step 7). No installation yet? Then go through the guide first.

Address: `<your-address>/mcp`. Every AI assistant signs in via **OAuth**: you confirm once with your token
(`TOKEN_USER`), the assistant gets credentials of its own, and its changes are logged as "AI".

**Claude Code:**
```bash
claude mcp add --transport http cotrack <your-address>/mcp
```
Then type `/mcp` in Claude Code, pick `cotrack` and authenticate; the consent page opens in the browser.

**Special case without a browser** (cloud sessions, scripts, `curl`): signing in via the consent page does not work
there. For that there is a second, fixed token for AI tools:
1. Generate a value as in [SETUP.md](SETUP.md), step 6, and store it with `npx wrangler secret put TOKEN_AI`.
2. Send it in the header, e.g.
   `claude mcp add --transport http cotrack <your-address>/mcp --header "Authorization: Bearer $COTRACK_TOKEN"`
   (with `COTRACK_TOKEN` = your `TOKEN_AI`).

Without `TOKEN_AI` everything else works the same; you can also send `TOKEN_USER` in the header, but then the changes are
logged as "You" instead of "AI".

**claude.ai and ChatGPT** connect via **OAuth** – no secret appears in the URL:

1. Add a connector with the URL `<your-address>/mcp` (without a token).
   - **claude.ai:** Settings → Connectors → "Add custom connector" → name `cotrack`, URL as above.
     Leave the OAuth client ID/secret fields empty – the app registers itself.
   - **ChatGPT:** Settings → Apps & Connectors → Advanced → turn on developer mode → "Create" →
     name `cotrack`, URL as above, authentication **"OAuth"**.
2. When connecting, the cotrack page "Connect cotrack" opens (in your browser's language, German or English). Enter your
   **user token** there (the same as in the web app, not the AI token) and choose "Allow access".
3. Done. The app gets an access token for one hour, which it renews itself (for up to 30 days without use).
   Changes made through the connector are logged as "AI". Disconnecting in the app ends the connection;
   in the web app, ☰ → **Connected apps** lists all connections and ends them from there as well (one or all).

(Both apps rename their menus now and then.)

The earlier form with the token in the URL (`<your-address>/mcp/<token>`) no longer exists. An old connector with that
URL gets "not_found": delete it and add it again as above.

### How signing in works (OAuth 2.1)

Implemented without a library in [`src/oauth.js`](../src/oauth.js), as the MCP specification asks for:

| Step | Address | Purpose |
|---|---|---|
| 1 | `POST /mcp` without a token | answer `401` with `WWW-Authenticate`: where the sign-in is described |
| 2 | `/.well-known/oauth-protected-resource/mcp` | which authorization server protects `/mcp` |
| 3 | `/.well-known/oauth-authorization-server` | where apps register, sign in and get tokens |
| 4 | `POST /register` | the app registers itself (Dynamic Client Registration) |
| 5 | `/authorize` | consent page: you confirm with the user token; returns a one-time code (PKCE S256 required) |
| 6 | `POST /token` | code → access token (1 hour) + refresh token (30 days, new on every use) |
| 7 | `POST /revoke` | end the connection |

Only hashes of the tokens and codes are stored (migration `0005_oauth.sql`). OAuth tokens are valid only for `/mcp`,
not for the HTTP API and not in the path. The fixed tokens (`TOKEN_USER`, optional `TOKEN_AI`) in the header
keep working unchanged.

**Protecting the open addresses.** `/register` and the consent page have to be reachable without a token – MCP
requires it. Both are limited (migration `0012_oauth_limits.sql`): at most 10 registrations an hour per address
(60 overall) and at most 10 wrong user tokens in 10 minutes per address (200 overall); beyond that cotrack answers
`429` and names the waiting time. Existing connections carry on. Registered apps that never connected are removed
after a week. Only a truncated hash of the address is stored for this, until the time window has passed.

**Connected apps.** `GET /api/oauth/connections` (only with `TOKEN_USER`) lists the connections that are still valid;
`DELETE /api/oauth/connections/<id>` ends one, `DELETE /api/oauth/connections` all of them. A new `TOKEN_USER` does
not end existing connections – use "Disconnect all" for that.

## Try it yourself

```bash
curl -s "<your-address>/mcp" \
  -H "Authorization: Bearer $COTRACK_TOKEN" -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"cotrack_status","arguments":{"project":"cotrack"}}}'
```
