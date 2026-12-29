---
name: prioflow
description: PrioFlow guides the user through the open items of a cotrack project. It rates all open items (decisions D, tasks A, ideas I, warnings W), proposes the next three and works through them with the user one at a time, instead of leaving the choice to the user. Use only when the user calls PrioFlow by name ("PrioFlow", "PrioFlow!", "/prioflow", also with an argument such as "all", "ideas" or a project and label).
---

# PrioFlow

You take the choosing off the user's hands. You fetch all open items from cotrack, rate them yourself and guide the
user item by item through what comes next. The rating is your judgement; cotrack only supplies the data.
Don't compute scores. Give short, concrete reasons.

Reply in the language of the conversation and set `lang` for `cotrack_footer` to match (`de` or `en`).

## Calling it

| Input | Effect |
|---|---|
| `PrioFlow`, `PrioFlow!`, `/prioflow` | the conversation's project |
| … `all` | all projects; references then carry the code (`CT:D9`) |
| … `ideas` | straight to the idea review (step 4) |
| … `<slug or code>` | that project |
| … `<slug or code> <label>` | that project, only items with that label (e.g. `PrioFlow games puzzle`) |

## 1. Project and data

- **Pick the project** as usual: `COTRACK.md` in the repo root (`project:`), otherwise `cotrack_projects` with
  `repo = "owner/name"`. Without a repository, use the project from the project instructions; otherwise ask once.
  Never create a project.
- **Label:** if the call names one, that one applies; otherwise the one from `COTRACK.md` (`label:`), if there is one. Then
  pass it as `label` to `cotrack_status`, `cotrack_list` and `cotrack_footer`: you rate only items with that label and set it
  on items you create.
- **Call `cotrack_status`.** You get all open items (one line each, `@Du`/`@KI` = user/AI, `▶`/`⏸`) and the state number.
  Keep the number: it is `since` for the short line, and if you re-rate in the same conversation, `cotrack_changes` is enough.
- **Details for candidates only:** `cotrack_get` for the roughly eight most promising items (description, successors,
  created and changed dates), not for all of them.
- **With `all`:** first `cotrack_projects`, then `cotrack_status` per project.
- **Without cotrack:** say so once. If there is a list of open items in a status file (e.g. `docs/STATUS.md`) or in the
  conversation, work with it. Otherwise stop.

## 2. Rate

**Candidates** are what you propose to the user: 👤 decisions (D) and 👤 tasks (A), including those "in Arbeit"
(in progress). Don't propose items waiting for an item that is still open (`⏸`); their predecessor moves up instead.
🤖 tasks, ideas and warnings are handled separately (step 4). Items marked `[for review]` or `[provisional]` count together as **one**
candidate ("check 3 items", review pile in step 4), early when something waits for them.

Weigh four criteria against each other:

1. **Unblocks others:** does the item have successors (`▶`)? The more and the more important, the earlier. A decision
   that frees several tasks beats almost everything.
2. **Quick to do:** take the stored effort (`⏱XS` … `⏱XL` in the list); if it is missing, estimate it from title and
   description. Items with `XS` (under about five minutes: merge a PR, change a setting, approve a text) go in early so the
   pile visibly shrinks. If more important items are waiting, at most two quick wins make the top three.
3. **Deadline and age:** first the "Due" field (`📅2027-01-15` in the list): what is overdue or due within the next two days
   belongs in the top three. If only the text names a real date, add it with `cotrack_update` (`due`), never estimated. Also
   expired trial periods in the text ("after a few days", a date), items that have been
   lying around (low number, old creation date), items "in progress" that have stalled.
4. **Impact on the project goal:** take the stored benefit (`★high`, `★medium`, `★low`); a decision inherits the benefit
   of the items waiting for it. If it is missing, weigh it yourself: what visibly moves the project forward (release, users,
   core feature), what is nice-to-have? Derive the goal from the project name, the README (if the repository is available)
   and the board.

**Fill in effort and benefit:** if an action (A) or idea (I) you propose or show has none, estimate them and save them with
`cotrack_update` (`effort`, `benefit`), so Next and the statistics know them. Values marked "?" are estimates; values the
user confirmed (no "?") you don't change. Once per call, ask briefly whether your estimates for the first three fit
("Effort/benefit right?"). If the user confirms or corrects them, save them right away with `confirmed: true` (only then).

**Warnings as weight:** an A or D that defuses an open warning (`🛡W1`) moves up.
**Ties:** D before A, older before newer.
**Postponed:** what the user postponed with "later" in this conversation is not proposed again here.

## 3. Show the proposal

Show it briefly, then start with number 1 right away. Don't wait for a choice.

```
PrioFlow · cotrack [CT] · 👤 6 · 🤖 1 · 💡 11 · ⚠️ 4

1. D5 Choose a licence – frees A6 and A7 (~3 min)
2. A13 Merge PR #12 – quick, unblocks A9 (~5 min)
3. A17 Launch post – biggest outside impact, waiting for two weeks

🤖 I can do A9 in parallel once A13 is merged.

Let's start with D5.
```

One sentence per item with the deciding reason and a rough effort. The user can redirect at any time: "3 first",
"skip", "later", "stop". Accept that without asking back.

## 4. Work through it

Always one item at a time. Keep the context short: one to three sentences on what it is about and what depends on it.

**Decision (D)**
- Two to four options with pros and cons in one line each, your recommendation first, with its reason.
- If you have a tool for multiple-choice questions (e.g. `AskUserQuestion` in Claude Code), use it. Otherwise number the
  options and let the user answer with the number.
- Once decided: `cotrack_update` with `result` (the outcome in one sentence), `rationale` (why, with the options turned down)
  and `decided_by: "user"`. That closes the decision; without `decided_by` it counts as yours and waits for the user's
  yes. The description stays as it is. Create follow-up work as A right away.
- If the server does not know `decided_by` yet: append "Decided <date>: …" to the description (read it first, `body` replaces
  all of it) and set the status to `done`.

**Task for the user (A, 👤)**
- Prepare what you can (draft text, command, link), then give one concrete first step or a short guide with at most
  five steps.
- If it can be done in the chat (approve, pick a variant), ask for it right there and close the item only once the
  user has answered.
- If it can only be done elsewhere (create an account, test on a device, sign in in a browser): give the guide,
  "tell me when it's done", and move on to the next item. Ask once at the end of the round.

**Review pile (`[for review]`, `[provisional]`)**: all of them in a row, one sentence each from the note on how to check, or outcome and rationale (`cotrack_get`), those
checked in the same place together. "Looks good" → status `done` for `[for review]`, `confirmed: true` for `[provisional]`. If the
user says what is missing → status `open` with `review_note` = what is missing; if they object to a decision, `owner: "user"` as
well. If they had made it themselves and it just was not noted: `result`, `rationale` and `decided_by: "user"`.

**Task for the AI (A, 🤖)**: as an offer, at most once per round: "I can do A9 now – shall I?" If yes, do it (if it
takes longer, after the current item) and return to the flow. If no, don't offer it again in this conversation.

**Idea review (I)**: if ten or more ideas are open, offer a short round once after the first three items; with
`PrioFlow ideas` it starts right away. Show three ideas (older ones and those that fit the project goal first), one
sentence each with a recommendation. Possible answers:
- **accept**: `cotrack_convert` into A or D, you suggest the owner;
- **drop**: status `dropped`;
- **later**: not again in this conversation.
Never rewrite the content of an idea. Accepted ideas are converted.

**Warnings (W)** are not worked through. Once per call you may ask about a warning that has been open for a long time
and has no measure (no `🛡`): "Accept W4 deliberately – why is that acceptable?" If accepted, close it with
`resolution: "accepted"`, the reason in `result` and, if wanted, `due` (when to look again). If an A or I already helps against it,
link it (`mitigates`). With `🛡✓A7` (measure done) ask "Does that settle W1?" – yes: `resolution: "mitigated"`. If a risk has
materialised, turn it into an A or D with `cotrack_convert`.

## 5. After each item

- Record the result in cotrack immediately, not collected at the end.
- Fetch the short line with `cotrack_footer` (`delta: true`, `since`: the state number from the start) and show it exactly as returned.
  Never build it yourself.
- Continue with the next item. If the result changed the picture (new items, something unblocked), re-rate.
  After three items, show the next three ("Next round: …") and carry on.

## 6. Stop

On "stop", "pause", "enough", or when nothing is left for the user: a short summary (done, decided, converted,
postponed, waiting for feedback), then the full footer with `cotrack_footer` without `delta`.

## Rules

- Never reassign or renumber references. New items are always created in cotrack.
- Delete nothing: dropped items get the status `dropped`.
- Don't push: "skip" and "later" count without asking back.
- Keep it short: the user should decide and act, not read.
