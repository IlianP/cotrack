# Where the rules for the AI live

Developer notes moved out of `CLAUDE.md` (A174): which working rules sit in the MCP answers and descriptions instead of the prompt. The guard rails stay in `CLAUDE.md`.

- Rules with the start (methodology v2.19, D43 step 1): `cotrack_status` answers with a "Regeln:"/"Rules:" line right after the
  version (`rules` in `MSG`, `src/mcp.js`; at most 800 characters, test in `api.test.mjs`) – the working rules reach chat clients that
  drop the instructions. The prompt's part 2 only covers the entry point (project, `cotrack_status`, fallback); a rule that changes
  when the AI adds, closes or shows the footer goes into that line (both languages), not back into the prompt.
- "Stand?" / "Übergabe" reconcile the session first (I31 → A175, methodology v3.2): one sentence each in `INSTRUCTIONS` and the rules line, the
  full rule (does itself · only suggests · never) in the description of `cotrack_footer`, the tool the AI calls at that moment – both texts
  above have no room for it. Test in `test/api.test.mjs`.
- References as links (A184, methodology v3.5): `cotrack_status` gives the pattern in a line of its own (`links` in `MSG`; the rules line is full), with
  the slug of every other project named in the answer; one sentence in `INSTRUCTIONS`; `cotrack_add`/`_update`/`_convert` answer with the
  finished link. Lists (`itemsAsText`) stay plain to save tokens. Test in `test/footer.test.mjs`.
- Decisions of the AI (A92, methodology v3.3): one sentence in `INSTRUCTIONS`, when and how in the description of `decided_by`, what to do with it in
  the answer (`decisionHint` in `src/mcp.js`) – no room in the rules line. `INSTRUCTIONS` is full (close to 4,000): shorten before adding.
- No test tasks for trifles (methodology v2.18): the AI does not add an A for the user to test/try out/review what it can test
  itself – the result goes into the chat. The rule lives in `INSTRUCTIONS` and the `owner` description of `cotrack_add`
  (`src/mcp.js`, test in `test/api.test.mjs`); what only the user can check goes into the review pile (A89, `docs/dev/review.md`). Likewise no A that only deletes a branch
  (the user's decision, CT:A165): stale branches do no harm here – the rule sits in the `owner` description and the rules line.
- Adding and asking (D28, D44, D52, A94/A95, methodology v2.21, v3.4): add only what outlasts the conversation; ideas only on request
  (`ideaHint` in `src/mcp.js` from `IDEA_HINT_AT` = 15 open ideas); questions stay in the chat, a D when work stalls without an answer (the AI cannot know whether a session goes on);
  always ask when unsure, on sensitive topics, on contradicting the user's settled choices. In `INSTRUCTIONS` (close to the
  4,000 limit – shorten elsewhere before adding), the `rules` line and `kind` of `cotrack_add`; test in `test/api.test.mjs`.
