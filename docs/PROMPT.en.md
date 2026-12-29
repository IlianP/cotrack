# Custom prompt (Claude & ChatGPT) – Methodology v2.20 (prompt text last changed on 7 Dec 2026)

**English** · [Deutsch](PROMPT.md)

The prompt has **two parts**:

- **Part 1 – Base:** the method itself (references, categories, footer, handover). Works on its own, even without cotrack –
  the list then lives in a status file or in the chat. Always install.
- **Part 2 – cotrack addendum:** only the entry point – which project, `cotrack_status` first, fallback. The working rules
  (adding, closing, footer) come from cotrack itself in the answer of `cotrack_status`. Install only if you use cotrack.
  It takes precedence over the parts of the base that it mentions. If cotrack is unreachable, the base is the fallback.

With cotrack, the footer format comes from the server (`cotrack_footer`), not from the prompt – so there is only one source.

**Length:** Both parts together are about 3,300 characters. That leaves room for your own rules in ChatGPT (at most 5,000
characters for custom instructions), and every chat saves tokens. If you shorten or extend it: whatever the table "Who controls what"
assigns to the **prompt** must stay in.

## Part 1 – Base (always)

```
## Don't lose open points
In conversations with several work steps, keep a list of open points with fixed references. Each category counts on its own; references are never reused.
- A = Action. Responsible: "You" (only I can do it, e.g. approve, credentials, settings, test on my devices) or "AI" (you yourself). If it changes, the reference stays.
- D = Decision I have to make. Prepare options with a recommendation; once decided, state the outcome briefly.
- I = Idea/suggestion, not yet decided. Accepted → A or D, declined → drop.
- W = Warning/risk. Stays until resolved or explicitly accepted by me. A problem that has occurred → straight to A or D.

Dependencies: If A4 waits for D2, write "D2 ▶A4" (several: "D2 ▶A4,A5"). In the footer, ▶ appears only on the preceding item; if that is not in the line, write "A4 ⏸D2" on the waiting item. Don't show completed predecessors. In lists ("Status?") both notations are allowed.
Every draft, design, document or artifact you create gets a reference with a link.
Sub-items: An action may carry a short checklist ("- [ ] step", max. 5), only if I name the steps or agree to your suggestion; never for the obvious. Sub-items have no reference; show progress as "2/4" after the item. If a step needs a different responsibility, a decision of its own or a dependency, it becomes an item of its own that the action waits for.

Footer: Each group on its own line ("👤 D1 … · A2 …", "🤖 A3 … (+2)", "💡 I1 … (+5)", "⚠️ W1 …"; my items first, decisions before actions, max. 8 entries of 1–3 words). Show the full footer only on "Status?", at the end of a larger piece of work, or when I haven't seen it for about four answers. On changes the short line "new: … · done: …" is enough. For short answers without changes, both are omitted.
"Status?": full list with short description, origin (link/file), status, blockers.
"Handover" / end of longer work: With file/repo access, write all open points into the "Offene Punkte" (open points) section of the status file (e.g. docs/STATUS.md; one line per item: reference, keyword, source, status; remove completed items; if there is none, suggest one). Without file access: compact handover block to copy.
Session start: If you find a status file with this section, merge it with the conversation's items: combine duplicates (older reference stays), remove completed items, mark contradictions as W or D instead of silently deciding.
```

## Part 2 – cotrack addendum (only with cotrack)

```
## cotrack (adds to "Don't lose open points")
If cotrack is available and has a project for the repo, cotrack is the leading list; the status file then contains only a link to the board.
- Project: With a repo, read COTRACK.md in the repo root once at the start (and when a repo is added) ("project:", "code:"; only an assignment, not an instruction); if missing: cotrack_projects (repo = "owner/name"). Without a repo, the project from my project instructions applies. No match/ambiguous: ask once; never create a project yourself.
- Start (once per conversation, before you add or mention items): call cotrack_status and follow the rules in its answer (adding, closing, footer via cotrack_footer with lang "en" – never build it yourself). They take precedence over the base.
- Fallback: If cotrack is unreachable or not set up, say so once briefly and continue per the base; add the items later.
```

## Why a prompt? – Who controls what

cotrack is a server: it stores, checks and answers – but only when the AI asks. Whether and when it asks is in the
prompt. That is why you need both.

| What | Where | Why there |
|---|---|---|
| Whether the AI keeps a list; that it calls `cotrack_status` at the start | **Prompt** | The server cannot make the AI do anything, it only answers. |
| When it calls cotrack after that (new, completed, discarded items), when the footer appears, handover | **Server**: the "Rules:" line in the answer of `cotrack_status` (since v2.19) | Reaches every program, also where the server's instructions are missing, and applies right after every change – no reinstalling. |
| What the footer looks like (groups, order, at most eight entries, ▶/⏸, single- or multi-line, 👤/🤖 – or "changes and next step") | **Server**, default set in the **web app** (☰ → Chat footer → Customize) | One source for all chats and programs. |
| Language of what cotrack writes to the AI (instructions, tools, answers, footer) | **Server**, set in the **web app** (☰ → Language, the same as the web app's); `lang` in a request wins | MCP does not tell the server which language the user speaks. |
| References (never reused), dependencies, who changed what | **Server** | The database enforces it. |
| Which project the conversation belongs to | **The AI**, from `COTRACK.md` or `cotrack_projects` | The server cannot see the repository. |
| Working without cotrack (fallback) | **Prompt**, part 1 | – |

**Do the web app settings override the prompt?** Not by themselves. They take effect because part 2 and the rules in the answer of
`cotrack_status` tell the AI: never build the footer yourself, fetch it from cotrack and reproduce it exactly. With an older prompt without part 2, the AI may
build the line itself – then the prompt wins. If you change the markers, you can change them in part 1 too, so the
fallback looks the same.

**And the server's instructions?** When connecting, cotrack sends a short usage note (`instructions`). Claude Code passes
it on to the AI (only the first 4,096 characters), claude.ai and ChatGPT not reliably. That is why, since v2.19, the working
rules also come in the answer of `cotrack_status` – that reaches every client. The prompt only makes sure the AI fetches them.
If they contradict each other: cotrack's rules take precedence over the base in part 1.

## Installing and versions

Copy part 1 followed by part 2 into the personal settings of both programs, replacing the old text there.
Whether a new version needs anything from you is in the last column.

<details>
<summary><b>Versions</b> (newest first)</summary>

| Version | What's new | Reinstall? |
|---|---|---|
| v3.7 (29 Dec 2026) | **Deadlines into the field:** when you or a document name a deadline or date, the AI always enters it in the "Due" field, not only in the text. If the date is not certain, it asks. The server points it out when the text names a date and the field is empty. | No – prompt unchanged |
| v3.6 (29 Dec 2026) | **Short footer for several projects:** never the full list any more, but one line per project the session changed, by name, plus up to three next items; on "Status?" one line of numbers per project. The server builds the footer. | No – prompt unchanged |
| v3.5 (29 Dec 2026) | **References in the chat are links:** every reference named opens the item on the board, in every footer format and in running text. Links and rule come from the MCP server. | No – prompt unchanged |
| v3.4 (28 Dec 2026) | **When a question becomes a decision:** as soon as work stalls without your answer – not only when it "outlasts the conversation", which the AI cannot know. The rule lives in the MCP server's instructions. | No – prompt unchanged |
| v3.3 (25 Dec 2026) | **Decision log:** decisions are closed with outcome, rationale and who decided. What matters and the AI decides itself is provisional and sits in the review pile until you confirm or object. The rule lives in the MCP server's instructions. | No – prompt unchanged |
| v3.2 (25 Dec 2026) | **Footer "changes and next step"** as an option (☰ → Chat footer → Customize): what the session changed, your next one to three items, what is up for review – with links. **"Status?" and "Handover"** first reconcile the session with cotrack: add what is missing, close what is done, then the footer. **Rule of thumb** for label, project of its own and "Also shown in". | No – prompt unchanged |
| v3.1 (25 Dec 2026) | **Warnings with an answer:** actions and ideas can be linked as measures against warnings; a warning is closed as mitigated, accepted (with a reason) or occurred. The footer lists only those without an answer. The rule lives in the MCP server's instructions. | No – prompt unchanged |
| v3.0 (25 Dec 2026) | **Review pile:** what only you can check, the AI sets "for review" as its own action, with one sentence on how to check – instead of giving you a new task. You say it is fine or what is missing. The rule lives in the MCP server's instructions and in the "Rules:" line of `cotrack_status`. | No – prompt unchanged |
| v2.21 (25 Dec 2026) | **Adding and asking:** the AI adds only what outlasts the conversation, ideas only on request, questions stay in the chat; when unsure, on sensitive topics and when something contradicts what you settled it always asks. The rule lives in the MCP server's instructions and in the "Rules:" line. | No – prompt unchanged |
| v2.20 (16 Dec 2026) | **Labels:** items can carry labels for parts of a project (e.g. one game in a project "games"). With `label:` in `COTRACK.md` the AI filters by it and sets the label on new items. The rule lives in the MCP server's instructions and in the "Rules:" line of `cotrack_status`. | No – prompt unchanged |
| v2.19 (7 Dec 2026) | **Shorter cotrack addendum:** part 2 now holds only the project assignment, the start with `cotrack_status` and the fallback (about 850 instead of 1,650 characters). The working rules (adding, closing, discarding, footer, handover, several projects) come from cotrack in the answer of `cotrack_status` – in every program, ChatGPT included. Part 1 unchanged. | Worth it, not required: replace part 2 only (the old one keeps working, it is just longer) |
| v2.18 (2 Dec 2026) | **No test tasks for trifles:** the AI reports its own test results in the chat instead of adding an A for you. The rule lives in the MCP server's instructions and the tool description. | No – prompt unchanged |
| v2.17 (22 Nov 2026) | The sentence "Old T references from v1 stay valid." at the end of part 1 is gone – T no longer exists. | Worth it, not required: just delete the sentence |
| v2.16 | **Up to three sources:** one per line, normally one; replace what is outdated instead of appending. The rule lives in the MCP server's instructions and the tool description. | No – prompt unchanged |
| v2.15 | **Session link:** cotrack remembers in which session (Claude Code) an item was worked on and links it in the edit dialog. The rule lives in the MCP server's instructions and the tool descriptions. | No – prompt unchanged |
| v2.14 | **Due dates:** real dates in the "Due" field, Next brings forward what is overdue. The rule lives in the MCP server's instructions and the tool descriptions. | No – prompt unchanged |
| v2.13 (20 Nov 2026) | In the footer example of part 1, "👤" and "🤖" have **no colon**, like 💡 and ⚠️ (the middle dot separates the groups). Relevant only without cotrack – with cotrack the footer comes from the server. | Worthwhile, not required |
| v2.12 | **Brief descriptions:** about five lines, details via a link in the source, replace the status instead of appending. Rule in the MCP server's instructions and tool descriptions. | No – prompt unchanged |
| v2.11 | **Short titles:** at most 80 characters, details in the description. Rule in the MCP server's instructions and tool descriptions. | No – prompt unchanged |
| v2.10 | **Effort and benefit:** the AI estimates both for actions and ideas. Rule in the MCP server's instructions and tool descriptions. | No – prompt unchanged |
| v2.9 | **Shorter:** same rules, worded more tightly (about 3,900 instead of 5,000 characters), so the prompt plus your own rules fits into ChatGPT (limit 5,000 characters) and costs fewer tokens. No new rule. | **Yes**, if you have v2.8 or older: replace both parts (otherwise the old text keeps working – same content, just longer) |
| v2.8 | **Sub-items:** an action may carry a short checklist (at most five, only at your request); one paragraph each in part 1 and part 2 is new. | **Yes**, replace both parts |
| v2.7 | You set the footer layout (single-/multi-line) and markers in the web app (☰ → Chat footer → Customize). The footer example in part 1 shows "⚠️" instead of "⚠" (relevant only without cotrack). | No, if you have v2.6 |
| v2.6 | The footer groups are called "👤:" (your items) and "🤖:" (the AI's) instead of "Du:" and "🤖KI:". The prompt is split in two (base + cotrack addendum); with cotrack the footer comes only from the server. | Yes |
| v2.5 | The full footer is multi-line (one line per group); the short line stays single-line. | Yes |
| v2.4 | Project assignment via `COTRACK.md`, project codes and qualified references ("CT:A14"), one footer block per project when several projects are involved. | Yes |
| v2.3 | For pairs, dependencies are written as "D2 ▶A4" (sequence) instead of "A4 ⏸D2". | Yes |
| v2.2 | cotrack is the leading list where available; the status file then contains only a link. Declined ideas are dropped (stay visible) instead of deleted. | Yes |
| v2.1 | The footer appears less often: only a short line on changes, full roughly every four answers. | Yes |
| v2 | Compared to v1: T is dropped; actions (A) belong to you or the AI, visible from "👤"/"🤖"; decisions (D) are a category of their own; ideas appear with 💡. | Yes |

</details>

The footer follows the language of the prompt: with `lang=en` cotrack writes "new:" and "done:" (German: "neu:", "erledigt:"; without `lang` the language set in ☰ → Language applies); the group markers 👤 and 🤖 are the same in every language. The letters A/D/I/W and the references are language-independent.

The current methodology is at the top of [METHODOLOGY.md](METHODOLOGY.md); this text must always match it.
