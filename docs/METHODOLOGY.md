# Methodology: managing open points together

**English** · [Deutsch](METHODIK.md)

> The group markers `👤` and `🤖` are the same in every language. Only the short line differs: `neu: … · erledigt: …`
> (German) or `new: … · done: …` (`lang=en`); without `lang` the language set in the web app applies (☰ → Language,
> the same as the web app's; without a choice German). It also sets the language of the server's instructions, tool descriptions and answers. The letters A/D/I/W and the references are language-independent.
> The history sections below still show the earlier labels ("Du:", "KI:").

## Current: Methodology v3.7 (as of 29 December 2026)

| Letter | Meaning | Footer |
|---|---|---|
| **A** | Action – for you ("Du") or the AI; responsibility can change, the reference stays | under "👤" or "🤖" |
| **D** | Decision – yours to make, the AI prepares options; outcome, rationale and who decided are recorded | under "👤", before the actions |
| **I** | Idea – if accepted it becomes A or D, if declined it is "dropped" | 💡 |
| **W** | Warning/risk – stays until it has an answer: settled, explicitly accepted or occurred (then A/D) | ⚠️, listed only without a measure |

- **Numbering:** per category, never reused.
- **Dependencies:** only "A4 waits for D2" is stored. What is displayed is the sequence: **"D2 ▶A4"** (D2 first, then A4),
  with several successors "D2 ▶A4,A5". In the footer, ▶ appears only on the preceding item of a pair; **"A4 ⏸D2"** only if D2
  is not in the line. Completed predecessors disappear from the display. The successor is computed, not maintained.
- **Sub-items (v2.8, decision D16):** An action (A) may carry a short checklist – lines `- [ ] step` / `- [x] step` in its
  description. Sub-items get **no reference of their own**, no status, no responsibility and no dependency; only the progress
  is shown ("A17 Post 2/4" in the footer, without brackets – "(+7)" stays reserved for hidden items). Guard rails against
  over-splitting:
  - Useful only for **2–5 non-obvious steps** with the same responsibility, when the action spans several sessions and the
    progress is of interest. Never for the obvious ("code, test, PR"), never on I, D or W.
  - **At most five**; the server rejects more than eight.
  - The AI does **not create sub-items on its own**: only when you name the steps or agree to its suggestion. It may tick them
    itself (`cotrack_update` with `check`) once a step is done.
  - **An item of its own instead of a sub-item** when a step has a different responsibility, is a decision of its own, blocks
    or waits for another item, or must be referenced on its own: then A/D with "waits for"; the checklist keeps at most a
    pointer ("→A60").
  - Ticking the last box does not close the action, and an action may be closed with open boxes. A tick does not count as
    "done" in the short line. On `/convert` (I → A) the checklist moves along.
- **Footer:** full only on "Status?", at the end of larger pieces of work, or roughly every four answers;
  when items change just the short line "neu: … · zur Abnahme: … · erledigt: …" (only what there was); otherwise nothing at all. Each item appears in it once, in
  its latest state: added and already finished → only under "erledigt" (since 1 Dec 2026).
- **"Status?" reconciles first (v3.2, A175):** When you ask "Status?", "Where do we stand?" or "Handover", the AI first brings cotrack
  up to date with the session, then shows the footer and says in a sentence or two what it changed.
  - **Itself:** add what is missing (search first, nothing twice), close what the session finished, correct responsibility,
    "waiting for" and status, close what was decided in the chat with its result, including the follow-up action.
  - **Only suggest:** converting ideas you did not accept, dropping something, items outside the session, values you confirmed.
  - **Never:** reopen what is closed. What you or another session changed since the start stands.
  - Without cotrack, "Handover" still writes the status file. The rule lives in the server's instructions, the "Rules:" line and,
    in full, at `cotrack_footer`; prompt unchanged.
- **Group markers (v2.6):** The footer shows `👤` for your items and `🤖` for the AI's (instead of "Du:" and "🤖KI:") –
  language-independent and shorter. Since 20 Nov 2026 without a colon, like 💡 and ⚠️ (the middle dot separates the groups);
  only text markers ("Du", "KI") still get one. In the text, responsibility is still called "Du" (you) and "KI" (AI). Since v2.7 the
  markers can be changed in the web app (☰ → Chat footer → Customize, e.g. back to "Du"/"KI"); 👤/🤖 remains the default.
- **Multi-line footer (v2.5):** The full footer has one line per group (`👤`, `🤖`, `💡`, `⚠️`),
  followed if needed by the line "neu: … · erledigt: …". This is the default; single-line output is still available with `layout=single`. The short line is always one line. Since v2.7 you choose the
  default yourself in the web app (☰ → Chat footer → Customize, stored in cotrack); a `layout` in a single request wins.
  A new installation starts multi-line.
- **Footer "changes and next step" (v3.2, decision D38), optional:** With the overview on the board you do not need it in the
  chat as well. If you choose this format in the web app, the footer is at most three lines, every reference with its short
  name and a link:
  - **This session's changes:** "new: … · for review: … · done: … · dropped: … · changed: …", the latest five by name. What the
    AI changed in **other sessions** is only a number that links to the overview; what you changed on the board yourself is
    left out. The session link tells them apart, without one (claude.ai chat, ChatGPT) the program.
  - **"Next for you":** one to three items in the order of Next, the rest as a number.
  - **"☑ For review"** when something waits for your check.
  - With several projects the short form below applies since v3.6, here with links. When the footer appears stays the same; on
    "Status?" it shows the next step instead of the list of all items. The default stays "multi-line".
- **References in the chat are links (v3.5):** Every reference the AI names in the chat opens the item on the board with a click – in
  every footer format, in the short line, in running text, lists and tables. In code, commits and files it stays plain text. The
  footer and the answers to changes bring the links ready-made; for its own sentences `cotrack_status` gives the pattern ("Links:" line).
- **Who controls what (v2.7):** The **prompt** controls the AI's behaviour (whether and when it uses cotrack, when the footer
  appears, fallback without cotrack). The **server** controls what it can enforce itself (references, audit trail, the look of
  the footer). The **web app settings** set the default for that look. They do not override the prompt; they take effect
  because the cotrack addendum in the prompt hands the footer over to the server. Overview:
  [PROMPT.en.md → Why a prompt?](PROMPT.en.md#why-a-prompt--who-controls-what)
- **Leading list:** cotrack (web app + MCP connector). A repository's `docs/STATUS.md` contains only a link to the board, so
  nobody has to push a file on every change. Without cotrack, the list in `STATUS.md` remains authoritative.
- **Project code (v2.4):** Every project has a unique slug (identity) and optionally a **code** of 2–4 characters (two letters,
  then letters or digits) that you choose yourself; if you have no preference, one is suggested from the slug. It is set once
  and never changed. This gives the **qualified reference `CT:A14`**; `A14` alone stays valid as long as only one project is
  in the conversation.
- **Assigning a conversation to a project (v2.4):** The AI decides, not the server. Order: (1) `COTRACK.md` in the repo root
  (`project:`/`code:`, since v2.20 optionally `label:`), read once at the start and whenever a repository is added;
  (2) `cotrack_projects` with the repository (`owner/name`; a project can have several repositories); (3) without a
  repository, the project from the project instructions; (4) otherwise ask once. Never create a project on your own.
- **Footer for several projects (v3.6, decision D51):** From two projects on there is **never the full list**, whatever format is
  set in the web app. Replaces the footer part of D4 (v2.4): one block per project with its code (`CT ▸ 👤 … · 🤖 …`) – with six
  repositories that was about 30 lines without an overview.
  - **Only projects this session changed**, one line each with the name written out, then at most three next items from these
    projects: "cotrack – new: D53 Short titles · for review: A176 Filter bar · done: A177, A178", then "Next for you: cotrack D27 Routines? ·
    Timetracker A18 Check on phone". The short line on changes is just the lines of the projects.
  - **Nothing changed: no footer.** What other sessions changed is only a number at a project this session changed as well; what you
    changed on the board yourself is left out.
  - **At most five changes per project** with their reference, first what needs you: what waits for your check, then new decisions
    and actions for you, then new warnings, then everything else, the latest first within each. The rest is a number; if some of it still needs you, it
    says so: "+4 more, 2 of them for you". What is new or up for review carries its short name.
  - **"Status?" across several projects:** one line of numbers per project ("cotrack – 24 for you · 4 AI · 6 for review"), plus the
    three next items. Ideas and warnings are not counted there.
  - If you do want to see everything, say so in the chat ("full footer for all projects"): the AI then fetches it with `layout` = `multi`
    or `single`. Nothing changes for a single project. Prompt unchanged; the rule lives at `cotrack_footer`.
- **Several projects in one conversation (v2.4):** References in the text carry the code (`CT:A14`); for the footer see the point
  above (up to v3.5 it got one block per project). New items belong to the project of the repo being worked on; if unclear, ask. Since v2.13
  "waiting for" may also point to items of other projects (`IMM:A2`, see below).
- **Effort and benefit (v2.10, decision D21):** Actions (A) and ideas (I) can carry two optional, coarse values –
  **effort** as the time of whoever is responsible (`XS` ≤ 5 min · `S` ≤ 30 min · `M` ≤ 2 h · `L` ≤ 1 day · `XL` more) and
  **benefit** for the project goal (low · medium · high). Never required.
  - The **AI estimates both when it adds an item**. Its values count as an estimate (dashed in the web app, marked "?" in lists:
    `⏱S·★high?`) until you confirm or change them – with one tap in Next or in the item, or in the chat (the AI then saves them
    with `confirmed`). The AI changes confirmed values only when you ask.
  - **Decisions** get no values: they inherit the benefit of the items waiting for them (computed, not stored). Warnings stay
    out. With `/convert` the values move along into an action.
  - **Next** sorts by them: in progress first, then (since v2.14) what is overdue or due soon, then benefit relative to effort – an item is worth at least as much as what waits
    for it, plus a little for each item it holds up; without an estimate it counts as "medium" or M, decisions count as S. Plus a
    time filter (5 min · 30 min · 2 h). The statistics show a benefit × effort matrix, benefit done per week, lead time per effort
    class and a rough forecast.
  - Footer and prompt stay unchanged: the rule lives in the MCP server's instructions (no room left in the ChatGPT prompt).
    PrioFlow uses the stored values and fills in missing ones.
- **Short titles (v2.11, decision D23):** The title says in **at most 80 characters** what to do, decide or watch out for.
  Everything else goes into the description: for D the options with a recommendation, for A steps or instructions, for W impact
  and countermeasure, plus reasons, figures and progress (deadlines: the "Due" field) – progress is never appended to the title. Reason: an
  analysis on 15 November found titles over 100 characters in 169 of 231 open items, with the details in the title instead of
  the description.
  - No hard limit: from 100 characters on, the MCP server answers with a note (the item is saved anyway), and the web app counts
    along in the edit dialog from 80 characters on.
  - In item lists (`cotrack_status`, `cotrack_list`, `format=text`) **📝** shows that an item has a description; the AI fetches
    it with `cotrack_get` when needed. So nothing has to go into the title just so the next session sees it.
  - Like the footer, the prompt stays unchanged; the rule lives in the server's instructions and tool descriptions.
- **Brief descriptions (v2.12, decision D25):** cotrack is **tracking, not a knowledge base** – it records what is open, who is
  on it, in which order and where the details are. The description holds only what is needed to act, **about five lines**: for D
  the options with a recommendation (then the result), for A the goal or steps, for W impact and countermeasure. Details,
  measurements, research and history belong in the repository, PRs or documents; `source` points there. Progress is **one**
  line "Status: …" that is replaced on the next update instead of appended.
  - Why not drop descriptions altogether: the AIs (Claude Code, claude.ai, ChatGPT) cannot see each other's conversations;
    cotrack is the shared place. Your own actions need their steps where you read them on your phone.
  - No hard limit: from 600 characters on, the MCP server answers with a note, and the web app counts along in the edit dialog.
  - Existing items: no big clean-up. When the AI changes an item with a long description anyway, it condenses it to what is
    needed – and never deletes anything that exists nowhere else. Reason: on 17 November the median was about 200 characters;
    only 14 of 183 descriptions had more than 500.
  - The prompt stays unchanged; the rule lives in the server's instructions and tool descriptions.
- **Items that concern several projects (v2.13, decision D26):** Every item has **exactly one home project** and keeps its
  reference there. If it concerns another project as well, the AI enters it under **"Also shown in"** (`also_in`): the item
  then also appears there – in status, lists, footer and web app – with the code ("FIN:W3"). It exists only once, so it has one
  status; nothing is added twice or moved. Reason: overlaps between finances and real estate; six ways were rated (among them
  one item with its own number per project – rejected, because the same thing would then have two references).
  - **Dependencies across projects:** "waiting for" may point to items of other projects (`IMM:A2`). ⏸ and ▶ appear in both
    projects; references of other projects always carry the code.
  - In its home project, **⇄ IMM** shows where an item is shown as well. In a footer for several projects an item appears
    once, in the block of its home project.
  - The AI keeps the "Also shown in" field; in the edit dialog it only appears when it is set. To add a project yourself,
    use "+ Also shown in": type name, code or repository and pick from the suggestions (up to 5 projects).
- **Due dates (v2.14, decision D34):** If an item has a **real date** (deadline, event, commitment), it goes into the
  "Due" field (`due`, YYYY-MM-DD). The AI sets it when adding or changing the item – and **never estimates** a date;
  without a real date the field stays empty. Notes on the deadline may still go into the description.
  - **Always into the field (v3.7):** when a deadline or date is named, also in a document, it belongs in the field, not only in the
    text – otherwise neither the web app nor Next sees it. The AI works out relative ones ("two weeks from receipt") when the start is
    known, otherwise it asks you. When the text names a date and the field is empty, the server points it out to the AI. When an idea
    is converted, the due date moves along.
  - The web app shows the weekday and how far away it is ("Thu, 19/11 · 2 days overdue"), amber from two days before, red
    after. The board can be sorted by due date, the overview counts what is overdue across all projects. In the item
    lists the date reads `📅2026-11-24`.
  - **Next** brings forward what is overdue or due within two days – right after what is in progress and before benefit
    relative to effort.
  - Footer and prompt stay unchanged; the rule lives in the server's instructions and in the tool description.
- **Session link (v2.15, decision D35):** cotrack remembers **in which session** an item was worked on – the address of the
  chat or coding session (e.g. `https://claude.ai/code/session_…`). When the AI knows its address, it sends it as `session`
  with every add, change and conversion. The item keeps the **first** and the **last** session, the history every single
  one. So you jump from the item straight back into the session instead of starting a new one.
  - Session links do **not go into the source**: the source says where the details are (document, PR, research), the
    session where the work happened. If one lands in the source anyway, the MCP server answers with a note.
  - Only Claude Code knows its session address. claude.ai chats and ChatGPT do not give the model their address – there the
    item stays without one, and the AI never guesses. You cannot enter one by hand: only the AI fills it.
  - The edit dialog shows it as a small line of links just above the history, named by role and by where it leads
    ("Claude Code ↗", "claude.ai ↗", "ChatGPT ↗"): "Created in Claude Code ↗ · last worked on in Claude Code ↗", with a single
    session "Worked on in Claude Code ↗" (D46) – no session, no line; the history shows a ↗ per row. The board does not show it.
  - Footer and prompt stay unchanged; the rule lives in the server's instructions and in the tool descriptions.
- **Decision log (v3.3, decision D28, A92):** A decision is no longer closed with "Decided: …" in the description but with fields of its
  own: **outcome** (`result`), **rationale** including the options turned down (`rationale`) and **decided by** (`decided_by`: you
  or the AI). The description keeps the options.
  - **The AI decides too – provisionally:** it decides easily reversible things without an entry. What matters and is hard to undo, and
    critical assumptions, it records **sparingly** as a D already made, with outcome and rationale. It is **provisional**: nothing
    waits for it, but it sits in the review pile (`☑ n to review`, in lists `[provisional]`) until you say something.
  - **"Looks good"** confirms it. An **objection** opens it again, for you, with your reason (`↩`); the old outcome stays readable
    until you decide anew. If you change outcome or rationale yourself, that counts as confirmed; if the AI changes a
    confirmed decision, it goes back to the review pile.
  - **The AI has to say whose word it is:** a decision it closes without saying so counts as its own and sits in the review pile.
    When it records that you decided or agreed, the entry is marked **"according to the AI"** until you change something about it yourself.
  - What you have settled the AI still does not change on its own (v2.21): when something contradicts it, it asks. The server takes
    a new outcome or rationale for a decision of yours only when the AI says who has decided that now.
  - **Web app:** ☰ → Decisions lists them all, newest first, and copies them as Markdown (also `decisions.md` in the API). In Next
    and in the item you enter the outcome directly. Older decisions stay as they are; the list reads their outcome from the
    description ("Decided …", "Outcome …").
  - Prompt unchanged; the rule lives in the server's instructions and at `decided_by`.
- **Warnings get an answer (v3.1, decision D28, A91):** An open warning either has **no answer yet** or has a **measure**; it is
  closed with an **outcome**.
  - **Measure:** an action or idea names the warnings it helps against (`mitigates`, e.g. "W1, W6", in the same project). The
    warning shows its measures by itself (`🛡 A7`), also "idea only". When the idea is accepted, the link moves along.
  - **Measure done:** nothing closes by itself. The warning shows "settled?", and the AI asks you "Does that settle W1?" – if
    not, a further measure is linked.
  - **Outcome** (`resolution`, the status stays "done"): **mitigated** (settled) · **accepted** – only you, with a reason (`result`) and, if
    you like, a date to look again (the "Due" field) · **occurred**, when it becomes an action or a decision. Once that date has
    come, `cotrack_status` names the accepted warning again. Reopened, the outcome is gone.
  - **Footer:** only warnings without an answer and those whose measure is done are listed (`W1 ✓A7 Auth`); the others are
    counted: `⚠️ W4 Assignment (+1 with a measure)`.
  - The prompt is unchanged; the rule lives in the server's instructions and the tool descriptions.
- **Review pile (v3.0, decision D28, A89):** When you have to check or approve something, the AI adds **no new action for you**. It
  sets **its own** to the status **"for review"** (`review`) and says in one sentence **where and how you check** (`review_note`).
  What it can test itself (tests, build, container) it still tests itself.
  - The item stays **open until you say it is fine** – in the web app or in the chat – and holds up what waits for it until then.
  - **"Needs work"** opens it again, for the AI, with what is missing. Lists show that with `↩`; the AI does it first and then hands
    the item back with a new note on how to check it.
  - **Footer:** items for review are not listed one by one but counted at the end of your line: `👤 D9 … (+3) · ☑ 9 to review`.
    The short line names them when they are handed over: "new: … · for review: A75 · done: …".
  - **Web app:** on the board they come first in their column, with the note; `☑ 3` in the filter bar shows only them. Next has a
    tab "To check" with "Looks good" and "Needs work …", and the item itself offers both at the top. Everything can be undone.
  - Actions (A) only, since v3.3 also the provisional decisions of the AI. A checking action of its own for you exists only when you explicitly want one; if the AI adds one anyway
    ("Review and merge PR #12"), the server's answer points to the review pile.
  - The prompt is unchanged; the rule lives in the server's instructions, the "Rules:" line and the tool descriptions.
- **Adding and asking (v2.21, decisions D28 and D44, A94/A95):** The board is a **list of commitments**, not a work
  log: the AI adds only what outlasts the conversation. **Ideas (I)** only when you ask or accept its suggestion; from 15
  open ideas on, `cotrack_add` answers with a note to review them first. **Questions** stay in the chat, at most one per
  answer; a **D** when work stalls without an answer (since v3.4). The AI decides easily reversible things itself. It
  **always asks** when unsure how to file something, on sensitive topics (health, money, conflict) and when something
  contradicts what you settled – then you decide, not the newer information.
  The rule lives in the server's instructions, the "Rules:" line and `kind` of `cotrack_add`; the prompt is unchanged.
  Further server notes (similar open item, limit for your open items) follow separately.
  - **Why "stalls" (v3.4, decision D52):** It used to say "when the question outlasts the conversation". The AI cannot know that:
    many sessions run in parallel, some are never continued. Offers ("Shall I also …?") still do not become a D.
  - In addition, a weekly scheduled task can read the list of Claude Code sessions and add questions a session has been waiting on
    for more than a week and that are missing on the board – one task for all, instead of waking every session.
- **Rules come with the start (v2.19, step 1 of D43):** The working rules – add new items right away, close finished ones,
  set discarded ones to "dropped", convert ideas, tick sub-items, when and how the footer appears, handover, codes with several
  projects – are a "Rules:" line in the answer of `cotrack_status`. Reason: claude.ai chat and ChatGPT do not reliably pass on
  the server's instructions, Claude Code only their first 4,096 characters; a tool's answer reaches every client and is current
  right after each deploy. The prompt addendum (part 2) now only covers the entry point: find the project, call
  `cotrack_status`, fallback. The rules take precedence over the base (part 1).
- **No test tasks for trifles (v2.18, immediate rule ahead of D28/D44):** The AI does not add an A "test / try out / review
  PR" for you when it can test the change itself (tests, build, a run in the container). The result goes into the chat
  ("tests green, regression test added"). An A for you only if the test is possible **solely on your devices or accounts
  and** is more than a trifle (e.g. a tablet prototype, a larger feature), or you ask for it. Commitments ("I'll test it
  later") stay possible. The rule lives in the server's instructions and in the description of `owner` of `cotrack_add`;
  prompt unchanged. Since v3.0 the review pile (above) covers the rest – what only you can check.
- **Sources (v2.16, decision D36):** An item **normally has one** source – the place where the details are. Up to
  **three** are possible, one per line, but only when they hold different things (e.g. the concept and the PR that
  implements it). An outdated source is **replaced, not appended to**; session links never go into the source (v2.15).
  - The server refuses more than three. The card shows each source as a link of its own, the edit dialog has a multi-line
    field for them; the compact view still shows none.
  - Reason: when a new source came along (concept → PR), the AI overwrote the old one, and the first reference was lost.
  - Footer and prompt stay unchanged; the rule lives in the server's instructions and in the tool description.
- **Labels (v2.20, decision D48):** An item of any category can carry **labels** – free keywords such as `#puzzle` for
  parts of a project, e.g. one game in a project "games". **At most five** per item, lower case and without "#" (letters
  and digits first, then also `.` `_` `-`; at most 30 characters each). There is no list of its own: a project's labels
  come from its items.
  - **Rule of thumb (v3.2, decision D50):** **a project of its own** when something has its own goal or its own rhythm, or
    collects a great many items. **A label** when it is a part of the same goal (one game in "games"). **"Also shown in"**
    when a single item really concerns several projects, so it has to be done, decided or watched in each of them. When in
    doubt, start with a label: a project can still be created later, and its slug and code are fixed from then on.
  - If the repository's `COTRACK.md` has a **`label:`** line, the AI passes that label as a filter to `cotrack_status`,
    `cotrack_list` and `cotrack_footer` and sets it on new items. Otherwise it uses existing labels (`cotrack_status` names
    them) and creates a new one only when none fits. If a new label resembles an existing one ("puzzles" next to
    "puzzle"), the MCP server answers with a note.
  - The web app shows labels as a small "#name" on the card. The `#` filter next to You/AI appears only when the project
    has labels (one or several; board, Next, Chains and statistics follow it, remembered per project and device).
    Renaming, merging and removing work in the filter menu (✎), for all items at once. With `/convert` the labels move
    along.
  - The prompt stays unchanged; the rule lives in the server's instructions, in the "Rules:" line of `cotrack_status` and in
    the tool descriptions.
- **PrioFlow (optional, skill):** Instead of picking from the list yourself, you call the `prioflow` skill. The model rates
  the open items (unblocks others, quick to do, deadline and age, impact on the project goal; warnings as weight), proposes
  the next three and guides you through them one by one until you say "stop". The model does the rating, not the server –
  so you can choose the model and the reasoning effort freely. With a label ("PrioFlow games puzzle" or `label:` in
  `COTRACK.md`) it rates only the items with that label (since v2.20). Not part of the prompt:
  [skills/en/prioflow/SKILL.md](../skills/en/prioflow/SKILL.md).
- **Not adopted:** P (problem), L (lesson) in the footer, a running project-wide number.
- The corresponding prompt text: [PROMPT.en.md](PROMPT.en.md) – in two parts: base (usable without cotrack) and cotrack addendum (MCP only). Both files must always match.
  v3.7 does not change the prompt (the rule on deadlines is in the server's instructions, the "Rules:" line and at `due`).
  v3.6 does not change the prompt (the server builds the footer for several projects, the rule lives at `cotrack_footer`).
  v3.5 does not change the prompt (the links come from the server, the rule is in its instructions and in the answer of `cotrack_status`).
  v3.4 does not change the prompt (when a question becomes a D is in the server's instructions and at `kind`).
  v3.3 does not change the prompt (the decision log is in the server's instructions and at the parameters).
  v3.2 does not change the prompt (you choose the footer's format in the web app; reconciling on "Status?" is in the server's instructions and at `cotrack_footer`, the rule of thumb for labels at the parameters).
  v3.1 does not change the prompt (measures and outcomes of warnings live in the server's instructions).
  v3.0 does not change the prompt (the review pile lives in the server's instructions and the "Rules:" line).
  v2.21 does not change the prompt (the rules for adding and asking live in the server's instructions and the "Rules:" line).
  v2.20 does not change the prompt (the rule for labels lives in the server's instructions and in the "Rules:" line of `cotrack_status`).
  v2.19 shortens part 2 to the entry point (project, `cotrack_status`, fallback); the working rules come with the answer of `cotrack_status`.
  v2.18 does not change the prompt (the rule against test tasks lives in the server's instructions).
  v2.17 removes the sentence about old T references from v1 from the prompt (T no longer exists).
  v2.16 does not change the prompt (the rule for sources lives in the server's instructions).
  v2.15 does not change the prompt (the session link lives in the server's instructions).
  v2.14 does not change the prompt (due dates live in the server's instructions).
  v2.13 does not change the prompt (sharing items lives in the server's instructions).
  v2.12 does not change the prompt (the rule for brief descriptions lives in the server's instructions).
  v2.11 does not change the prompt (the title rule lives in the server's instructions).
  v2.10 does not change the prompt (effort and benefit are covered by the server's instructions).
  v2.9 adds no new rule: the prompt text is just shorter (about 3,900 characters, so together with your own rules it fits
  under ChatGPT's 5,000-character limit).

---

*The following sections document how this methodology came about (derivation and discussion). Note: they were written in
German first and refer to the situation at the time, including the old T references.*

## 1. Starting point – schema v1 (until 3 November)

| Letter | Meaning | Who |
|---|---|---|
| **T** | To-do – only the human can do it (decide, approve, credentials, tests). Decisions begin with "entscheiden:" (decide:) | You |
| **A** | Action – the AI can do it itself | AI |
| **I** | Idea – not yet decided; if accepted → A or T, if declined removed | – |
| **W** | Warning/risk – stays until resolved or explicitly accepted | – |

Rules: references are never reused · dependencies written as "A4 ⏸T2" ·
footer at the end of every answer · handover in `docs/STATUS.md` → "Offene Punkte" (open points).

**What works well:** fixed references, the footer as a constant overview, ⏸ for dependencies,
the clear separation of "you have to do this" vs. "I do this".

## 2. Weaknesses

1. **T and A mix two questions.** The letter says *what* it is (a task) and *who* does it (you/AI) at the same time.
   Consequences:
   - If a task moves from the AI to you (e.g. because access is missing), it needs a new reference.
   - Decisions hide as T with the prefix "entscheiden:"; the outcome of the decision is recorded nowhere.
2. **W mixes risk and problem.** "Might happen" (risk) and "has already happened" (problem/issue)
   are treated separately in all PM standards – different reaction, different urgency.
3. **No learning across projects.** Lessons ("next time clarify X earlier") are lost.
4. **No due dates/priorities.** In PM standards every task has exactly *one owner* and
   ideally *a due date*.
5. **Declined ideas are deleted.** That loses *that* and *why* something was dropped.

## 3. What the standards say (briefly)

- **PRINCE2** keeps several registers/logs next to the plan: *Daily Log* (informal tasks/notes),
  *Issue Register* (change requests, deviations, problems), *Risk Register*, *Lessons Log*, *Quality Register*.
  Decisions are made by project management or the steering committee ("manage by exception") –
  principles "defined roles and responsibilities" and "learn from experience".
- **PMBOK (PMI)** knows *Issue Log*, *Risk Register*, *Change Log*, *Decision Log*, *Lessons Learned Register*.
- **RAID log** (the most widespread in practice): **R**isks, **A**ctions (or Assumptions),
  **I**ssues, **D**ecisions (or Dependencies) – in effect a "light" version of the registers above.
- **Agile/Kanban:** ideas belong in a *backlog*; status columns instead of lists; "definition of done".

Common denominator: **type** (action, decision, risk, problem …) and **responsibility** (who)
are two separate properties.

## 4. Proposal: two axes – type × responsibility

### Option 1 – Minimal (keep v1, just sharpen)
T/A/I/W stay. Only additions: declined ideas become "dropped" instead of deleted, optional due date.
*Pro:* no change needed. *Con:* weaknesses 1–3 remain.

### Option 2 – Type × responsibility (recommended)

| Letter | Type | German | Typical responsibility | Corresponds to |
|---|---|---|---|---|
| **A** | Action | Aufgabe | You **or** AI (or another person) | RAID "Action", PRINCE2 Daily Log |
| **D** | Decision | Entscheidung | usually you – the AI prepares options | RAID "Decision", Decision Log |
| **I** | Idea | Idee | – | Backlog |
| **R** | Risk (might happen) | Risiko | – | Risk Register |
| **P** | Problem (has happened) | Problem/Issue | – | Issue Register |
| **L** | Lesson *(optional)* | Erkenntnis | – | Lessons Log |

The footer stays almost the same – grouping is still by **You / AI**:

```
Du: D1 Lizenz · A6 Tokens · 🤖KI: A2 ⏸D1 MCP-Server · 💡 I2 Sync · ⚠ R1 Auth · neu: A6 · erledigt: A1
```

Advantages:
- An action keeps its reference even when the owner changes.
- Decisions get an **outcome** when closed → automatically a decision log.
- A, I, R, P work in German and English; the only open question is D (Decision) vs. E (Entscheidung).

### Option 3 – Full RAID/PRINCE2 scope
Additionally assumptions, dependencies, change requests, quality checks.
*Too heavy for chats* – more something for a later "professional profile" per project.

### Status model (for all options)

`open` → `in progress` → (`for review`, since v3.0) → `done` · side paths: `blocked` (with ⏸ pointing to another reference) and
`dropped` (instead of deleting, so the history is kept). Ideas are **converted** when accepted
(I3 → A7); the idea remains with the pointer "→ A7".

## 5. Implementation in cotrack

Categories are **configurable** in the tool (table `kinds`, API `POST /api/kinds`). Responsibility is already
a field of its own (`owner`). All three options can therefore be modelled without code changes; v1 is
the preset. Switching to option 2 would mean: create kinds D, R, P (L), set A to "responsibility free",
deactivate T/W for new entries. Existing references stay valid.

## 6. Open questions to you (T4)

1. **Schema:** option 1, 2 or 3?
2. **Decisions:** a kind of their own (D) with a recorded outcome – or do they stay to-dos?
3. **Warnings:** separate risk and problem (R/P) – or keep a common W?
4. **Lessons (L):** wanted? Per project or across projects?
5. **Due date/priority:** mandatory, optional or not at all?
6. **Letters:** English (A/D/I/R/P/L) or German (A/E/I/R/P/L)?
7. **Declined ideas:** delete (as before) or keep as "dropped"?
8. **Owners:** are "You" and "AI" enough – or should further people, or Claude and ChatGPT separately, appear?

## 7. State of the discussion (4 November)

**Decided**
- Ideas are shown in the footer with 💡 instead of "Ideen:" (implemented).
- "Du:" and "KI:" stay as groups in the footer. No emojis for owners: two letters are clearer.
- Decisions get a category of their own, separate from actions.
- The categories are to be sharpened (so not option 1). How exactly is still open.

**Recommendation after follow-up questions**
- **No separate P (problem).** A problem that has already occurred almost always turns immediately into an
  action in a chat ("deployment fails" → A "fix deployment") or into a decision.
  The separation only pays off in large projects with their own issue register. Therefore **⚠ W** stays for everything
  that is *not yet* an action but has to be watched or knowingly accepted.
  - Typical W/risk: "token is in the chat history – could be misused", "free tier may not be enough".
  - Typical problem: "Codex found an error", "build is red". That becomes an A directly.
- **Lessons (L) not in the footer.** They are useful at the end of a piece of work (handover), not at every
  step. Possible implementation: at handover cotrack asks "what do we take with us?" and stores it
  across projects, but does not show it in the chat.

**Numbering** (decided: stays per category)
- Today every category counts on its own: T4, A4 and I4 can exist at the same time.
- When the category changes (an idea is accepted, an action moves from the AI to you) a new number is created.
- Alternative: **one running number per project** for all categories. The letter only shows the current state:
  💡 I7 becomes A7 when accepted, the number stays. "7" then always means the same item.
  Drawback: numbers grow faster and have gaps per category (A1, I2, W3, A4 …).

## 8. Requirement: several sessions, few tokens

Several conversations work on the same project. Each session has to know the state without using much context.
Principles:
1. **Session start:** load only the footer (one line, about 100 tokens), if needed the short list
   (`?format=text`, one line per item, without descriptions).
2. **Details only on request:** fetch the description of a single item on demand.
3. **Reload only changes:** since the last known state (`/events?after=<id>`).
4. **Writing is cheap:** a change is a short call with a reference, e.g. "A4 done".
5. The MCP server (A2) returns the same compact text formats by default, not verbose JSON.

## 9. Decision: Methodology v2 (4 November)

| Letter | Meaning | Footer |
|---|---|---|
| **A** | Action – for you or the AI | under "Du:" or "KI:" |
| **D** | Decision – yours to make, the AI prepares | under "Du:", before the actions |
| **I** | Idea | 💡 |
| **W** | Warning/risk | ⚠ |

- Every category counts on its own (no running project number).
- No separate P (problem) and no L (lesson) in the footer.
- Existing T references stay valid; open T items were converted to A/D in cotrack.
- New prompt text: [PROMPT.en.md](PROMPT.en.md).
