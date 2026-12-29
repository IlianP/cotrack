// The decision log (A92, D28): outcome, rationale, who decided; a decision of the AI is provisional until the human confirms it.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, mcp, mcpRaw, freshProject, item, events, refOf, AI, BASE } from "./helpers.mjs";

const patch = (p, ref, body, token) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body, ...(token ? { token } : {}) });
const add = async (p, body, token) => (await api(`/projects/${p}/items`, { method: "POST", body, ...(token ? { token } : {}) })).body.item;
const footer = async (p, q = "") => (await api(`/projects/${p}/footer?lang=de${q}`)).body.footer;
const log = (i) => [i.status, i.result, i.rationale, i.decided_by, i.confirmed_by];
const MADE = { result: "Astro", rationale: "Schnell und ohne Server; WordPress braucht Pflege.", decided_by: "ai" };

describe("decision log (A92)", () => {
  let p;
  before(async () => { p = await freshProject("decide"); });

  it("the human decides: closed without a word it is theirs, with an outcome it is kept", async () => {
    const a = await add(p, { kind: "D", title: "CMS wählen" });
    assert.deepEqual(log(a), ["open", null, null, null, null]);
    assert.deepEqual(log((await patch(p, a.ref, { status: "done" })).body.item), ["done", null, null, "user", null]);
    const b = await add(p, { kind: "D", title: "Hosting wählen" });
    const done = (await patch(p, b.ref, { status: "done", result: "Cloudflare", rationale: "Kostet nichts" })).body.item;
    assert.deepEqual(log(done), ["done", "Cloudflare", "Kostet nichts", "user", null]);
    // decided in the chat, written down by the AI: naming who decided closes it
    const c = await add(p, { kind: "D", title: "Farbe" });
    assert.deepEqual(log((await patch(p, c.ref, { result: "Petrol", decided_by: "du" }, AI)).body.item), ["done", "Petrol", null, "user", null]);
    const [e] = await events(p, c.ref);
    assert.deepEqual([e.action, e.data.result, e.data.decided_by], ["done", "Petrol", "user"]);
  });

  it("the AI decides: needs outcome and rationale, holds nothing up, waits in the review pile until confirmed", async () => {
    const q = await freshProject("provisional");
    const d = await add(q, { kind: "D", title: "Framework" });
    const next = await add(q, { kind: "A", title: "Bauen", owner: "ai", waiting_on: d.ref });
    assert.equal((await patch(q, d.ref, { decided_by: "ai", result: "Astro" }, AI)).status, 400, "no rationale");
    assert.equal((await patch(q, d.ref, { status: "done", result: "Astro" }, AI)).status, 400, "who decided?");
    assert.deepEqual(log((await patch(q, d.ref, MADE, AI)).body.item), ["done", MADE.result, MADE.rationale, "ai", null]);
    // counted for the human in every layout, no longer in the way of what waited for it, not open
    assert.equal(await footer(q), `👤 ☑ 1 prüfen\n🤖 ${next.ref} Bauen`);
    assert.equal(await footer(q, "&layout=changes"), `☑ Zur Abnahme: [${d.ref} Framework](${BASE}/#${q}/${d.ref})`);
    assert.equal((await api("/projects")).body.projects.find((x) => x.slug === q).open_count, 1);
    const refs = async (s) => (await api(`/projects/${q}/items?${s}`)).body.items.map((i) => i.ref);
    assert.deepEqual(await refs("status=open"), [next.ref]);
    assert.deepEqual((await refs("status=open&pile=1")).sort(), [next.ref, d.ref].sort());
    assert.deepEqual(await refs("status=review"), []);
    assert.deepEqual(await refs("status=review&pile=1"), [d.ref]);
    assert.deepEqual(await refs("status=done&pile=1"), [d.ref]);
    // yes
    const ok = (await patch(q, d.ref, { confirmed_by: "user" })).body.item;
    assert.deepEqual(log(ok), ["done", MADE.result, MADE.rationale, "ai", "user"]);
    assert.equal(await footer(q), `🤖 ${next.ref} Bauen`);
    // … and taken back
    const undone = (await patch(q, d.ref, { confirmed_by: null, undo: true, expect: { confirmed_by: "user" } })).body.item;
    assert.deepEqual([undone.confirmed_by, undone.updated_by], [null, "ai"], "as if nothing had happened");
  });

  it("an objection opens it for the human, with the old outcome still readable; undo and a new decision", async () => {
    const d = await add(p, { kind: "D", title: "Schrift", ...MADE }, AI);
    assert.deepEqual(log(d), ["done", MADE.result, MADE.rationale, "ai", null], "added as made");
    const open = (await patch(p, d.ref, { status: "open", owner: "user", review_note: "Zu teuer" })).body.item;
    assert.deepEqual(log(open), ["open", MADE.result, MADE.rationale, null, null]);
    const { text } = await mcp("cotrack_status", { project: p });
    const line = text.split("\n").find((l) => l.startsWith(d.ref + " "));
    assert.match(line, /↩ (Einwand|objection): Zu teuer/);
    assert.doesNotMatch(line, /= Astro/, "no longer the outcome");
    assert.match((await mcp("cotrack_get", { project: p, ref: d.ref })).text, /(Bisheriges Ergebnis|Earlier outcome).*: Astro/);
    const back = (await patch(p, d.ref, { status: "done", decided_by: "ai", review_note: null, undo: true })).body.item;
    assert.deepEqual(log(back), log(d));
    await patch(p, d.ref, { status: "open" });
    assert.deepEqual(log((await patch(p, d.ref, { status: "done" })).body.item), ["done", null, null, "user", null], "the old outcome is not taken over");
  });

  it("changing it: by the human it is confirmed, by the AI it waits again", async () => {
    const d = await add(p, { kind: "D", title: "Ton", ...MADE }, AI);
    assert.equal((await patch(p, d.ref, { result: "Astro 5" })).body.item.confirmed_by, "user");
    assert.equal((await patch(p, d.ref, { title: "Tonfall" }, AI)).body.item.confirmed_by, "user", "another field changes nothing");
    assert.equal((await patch(p, d.ref, { result: "Hugo" }, AI)).body.item.confirmed_by, null);
    assert.equal((await patch(p, d.ref, { confirmed: true }, AI)).body.item.confirmed_by, "user", "the user said yes in the chat");
  });

  it("a confirmed decision the AI changes is back in the review pile, and the short line says so", async () => {
    const q = await freshProject("decagain");
    const d = await add(q, { kind: "D", title: "Ton", ...MADE }, AI);
    await patch(q, d.ref, { confirmed_by: "user" });
    const since = (await api("/version")).body.version, before = new Date().toISOString();
    const delta = async (more) => (await footer(q, `&delta=1${more}`)).split("\n")[0].replace(/\]\([^)]*\)/g, "]");
    assert.equal(await delta(`&since=${since}`), "");
    await patch(q, d.ref, { result: "Hugo" }, AI);
    assert.equal(await delta(`&since=${since}`), `zur Abnahme: ${d.ref}`);
    assert.equal(await delta(`&since=${since}&layout=changes`), `zur Abnahme: [${d.ref} Ton]`);
    assert.equal(await delta(`&since=${before}`), `zur Abnahme: ${d.ref}`, "with a time as well");
    // confirmed again in the same session: done, once
    await patch(q, d.ref, { confirmed: true }, AI);
    assert.equal(await delta(`&since=${since}`), `erledigt: ${d.ref}`);
    assert.equal(await delta(`&since=${since}&layout=changes`), `erledigt: [${d.ref} Ton]`);
    // an objection to a confirmed one: open again, neither done nor up for review
    await patch(q, d.ref, { status: "open", owner: "user", review_note: "Doch nicht" });
    assert.equal(await delta(`&since=${since}`), "");
    assert.equal(await delta(`&since=${since}&layout=changes`), `geändert: [${d.ref} Ton]`);
  });

  it("the AI closes one without a word: it counts as its own and waits in the review pile, with or without an outcome", async () => {
    const q = await freshProject("decbare");
    const bare = [null, null, "ai", null];
    const [a, b, c] = [await add(q, { kind: "D", title: "Eins" }), await add(q, { kind: "D", title: "Zwei" }), await add(q, { kind: "D", title: "Drei" })];
    const since = (await api("/version")).body.version;
    // closed as sessions do that do not know the log, converted, or added as done
    assert.deepEqual(log((await patch(q, a.ref, { status: "done" }, AI)).body.item), ["done", ...bare]);
    const conv = (await api(`/projects/${q}/items/${b.ref}/convert`, { method: "POST", body: { kind: "A" }, token: AI })).body;
    assert.deepEqual([...log(conv.from), conv.from.converted_to], ["done", ...bare, conv.to.ref]);
    const d = await add(q, { kind: "D", title: "Vier", status: "done" }, AI);
    assert.deepEqual(log(d), ["done", ...bare]);
    const pile = async () => (await api(`/projects/${q}/items?status=review&pile=1`)).body.items.map((i) => i.ref).sort();
    assert.deepEqual(await pile(), [a.ref, b.ref, d.ref].sort());
    assert.match(await footer(q, `&since=${since}&delta=1`), new RegExp(`zur Abnahme: ${a.ref}, ${b.ref}, ${d.ref}$`));
    assert.match((await footer(q, `&since=${since}&delta=1&layout=changes`)).split("\n")[0].replace(/\]\([^)]*\)/g, "]"),
      new RegExp(`zur Abnahme: \\[${a.ref} Eins\\], \\[${b.ref} Zwei\\], \\[${d.ref} Vier\\]`), "the converted one is named as well");
    // the human does the same: theirs
    assert.deepEqual(log((await patch(q, c.ref, { status: "done" })).body.item), ["done", null, null, "user", null]);
    assert.deepEqual(log(await add(q, { kind: "D", title: "Fünf", status: "done" })), ["done", null, null, "user", null]);
    const e = await add(q, { kind: "D", title: "Sechs" });
    assert.equal((await api(`/projects/${q}/items/${e.ref}/convert`, { method: "POST", body: { kind: "A" } })).body.from.decided_by, "user");
    // the yes needs no outcome, neither does taking it back; what the AI writes about its own decision is complete or refused
    assert.equal((await patch(q, a.ref, { confirmed_by: "user" })).body.item.confirmed_by, "user");
    assert.equal((await patch(q, a.ref, { confirmed: false }, AI)).body.item.confirmed_by, null);
    for (const half of [{ result: "Astro" }, { rationale: "Schnell" }, { result: "Astro", decided_by: "ai" }]) assert.equal((await patch(q, a.ref, half, AI)).status, 400, JSON.stringify(half));
    assert.deepEqual(log((await patch(q, a.ref, { result: MADE.result, rationale: MADE.rationale }, AI)).body.item), ["done", MADE.result, MADE.rationale, "ai", null]);
    // … or it was the user's after all
    assert.deepEqual(log((await patch(q, d.ref, { result: "Hugo", decided_by: "user" }, AI)).body.item), ["done", "Hugo", null, "user", null]);
    // the human may correct one with an outcome alone
    assert.deepEqual(log((await patch(q, b.ref, { result: "Umziehen" })).body.item), ["done", "Umziehen", null, "ai", "user"]);
    assert.deepEqual(await pile(), [a.ref]);
  });

  it("what the human decided: the AI rewrites it only by saying whose word that is now", async () => {
    const q = await freshProject("dectheirs");
    const make = async (body) => {
      const d = await add(q, { kind: "D", title: "Hosting" });
      return (await patch(q, d.ref, { status: "done", ...body })).body.item;
    };
    const d = await make({ result: "Cloudflare", rationale: "Kostet nichts" });
    for (const body of [{ result: "Vercel" }, { rationale: "Anders" }, { result: "" }, { result: "Vercel", rationale: "Neu" }, { result: "Vercel", confirmed: true }]) {
      const r = await patch(q, d.ref, body, AI);
      assert.deepEqual([r.status, r.body.error], [400, "missing_field"], JSON.stringify(body));
      assert.match(r.body.detail, /^decided_by – the user made this decision/);
    }
    assert.deepEqual(log(await item(q, d.ref)), log(d), "nothing changed");
    // what does not touch the decision goes on working – as does a rationale that was missing
    assert.equal((await patch(q, d.ref, { title: "Hosting wählen", status: "done", result: "Cloudflare" }, AI)).body.item.title, "Hosting wählen");
    const bare = await make({ result: "Cloudflare" });
    assert.deepEqual(log((await patch(q, bare.ref, { rationale: "Kostet nichts" }, AI)).body.item), log(d));
    const click = await make({}); // closed with a click: a rationale alone would say what they decided
    assert.equal((await patch(q, click.ref, { rationale: "Er will Cloudflare" }, AI)).body.error, "missing_field");
    // the AI's own decision instead: with a reason of its own, provisional, and the short line names it
    const since = (await api("/version")).body.version;
    assert.equal((await patch(q, d.ref, { result: "Vercel", decided_by: "ai" }, AI)).status, 400, "not with the human's reason");
    assert.deepEqual(log((await patch(q, d.ref, { result: "Vercel", rationale: "Schneller", decided_by: "ai" }, AI)).body.item), ["done", "Vercel", "Schneller", "ai", null]);
    assert.equal(await footer(q, `&since=${since}&delta=1`), `zur Abnahme: ${d.ref}`);
    assert.match(await footer(q, `&since=${since}&delta=1&layout=changes`), new RegExp(`^zur Abnahme: \\[${d.ref} Hosting`));
    // the human's word, as the AI has it
    assert.deepEqual(log((await patch(q, bare.ref, { result: "Vercel", decided_by: "user" }, AI)).body.item), ["done", "Vercel", "Kostet nichts", "user", null]);
    // an undo in the web app writes back what was there, without naming anyone
    const back = await patch(q, bare.ref, { result: "Cloudflare", undo: true, expect: { result: "Vercel" } });
    assert.deepEqual(log(back.body.item), log(d));
  });

  it("the human's word written down by the AI is marked as such, until the human touches it", async () => {
    const q = await freshProject("decsaid");
    const said = async (ref) => {
      const one = await item(q, ref);
      for (const path of [`/projects/${q}/items?status=closed&kind=D&shared=0`, `/projects/${q}/items?status=all`, "/items?status=done&kind=D"]) {
        const it1 = (await api(path)).body.items.find((i) => i.project_slug === q && i.ref === ref);
        assert.equal(it1.said_by, one.said_by, path);
      }
      const md = (await api(`/projects/${q}/decisions.md?lang=de`)).body.split(`## ${ref} `)[1].split("## ")[0];
      assert.equal(/Entschieden von .*\(laut KI\) · /.test(md), one.said_by === "ai", md);
      assert.equal(/\((laut KI|according to the AI)\)/.test((await mcp("cotrack_get", { project: q, ref })).text), one.said_by === "ai");
      return one.said_by;
    };
    const d = await add(q, { kind: "D", title: "Farbe" });
    await patch(q, d.ref, { result: "Petrol", decided_by: "user" }, AI);
    assert.equal(await said(d.ref), "ai");
    await patch(q, d.ref, { rationale: "Passt zum Logo" });
    assert.equal(await said(d.ref), "user", "the human has been at it");
    // their own decision: a missing rationale from the AI changes nothing about it, another outcome or reason does
    const own = await add(q, { kind: "D", title: "Schrift" });
    await patch(q, own.ref, { status: "done", result: "Inter" });
    assert.equal(await said(own.ref), "user");
    await patch(q, own.ref, { rationale: "Frei" }, AI);
    await patch(q, own.ref, { title: "Schriftart" }, AI);
    assert.equal(await said(own.ref), "user");
    await patch(q, own.ref, { rationale: "Gut lesbar", decided_by: "user" }, AI);
    assert.equal(await said(own.ref), "ai");
    await patch(q, own.ref, { result: "Inter Tight" });
    await patch(q, own.ref, { result: "Inter Display", decided_by: "user" }, AI);
    assert.equal(await said(own.ref), "ai");
    // a yes: from the chat, or by a click
    const a = await add(q, { kind: "D", title: "Ton", ...MADE }, AI);
    assert.equal(await said(a.ref), undefined, "nobody has said anything yet");
    await patch(q, a.ref, { confirmed: true }, AI);
    assert.equal(await said(a.ref), "ai");
    await patch(q, a.ref, { confirmed: false }, AI);
    await patch(q, a.ref, { confirmed_by: "user" });
    assert.equal(await said(a.ref), "user");
    // deleted and restored by the human: still the AI's version of it
    const e = await add(q, { kind: "D", title: "Name", result: "Zwei", decided_by: "user" }, AI);
    await api(`/projects/${q}/items/${e.ref}`, { method: "DELETE" });
    await api(`/projects/${q}/items/${e.ref}/restore`, { method: "POST" });
    assert.equal(await said(e.ref), "ai");
  });

  it("a yes holds only for what was seen: changed since, it is refused", async () => {
    const d = await add(p, { kind: "D", title: "Ablage", ...MADE }, AI);
    const seen = { result: d.result, rationale: d.rationale };
    await patch(p, d.ref, { result: "Hugo", rationale: "Noch schneller" }, AI);
    const no = await patch(p, d.ref, { confirmed_by: "user", expect: seen });
    assert.deepEqual([no.status, no.body.error, (await item(p, d.ref)).confirmed_by], [409, "conflict", null]);
    assert.equal((await patch(p, d.ref, { confirmed_by: "user", expect: { result: "Hugo", rationale: "Noch schneller" } })).body.item.confirmed_by, "user");
  });

  it("only for decisions, only when made", async () => {
    const a = await add(p, { kind: "A", title: "Aufgabe" }), d = await add(p, { kind: "D", title: "Offen" });
    for (const body of [{ rationale: "x" }, { decided_by: "ai" }, { result: "x" }, { confirmed_by: "user" }]) assert.equal((await patch(p, a.ref, { status: "done", ...body })).status, 400, JSON.stringify(body));
    assert.equal((await patch(p, d.ref, { status: "open", result: "x" })).status, 400);
    assert.equal((await patch(p, d.ref, { rationale: "x" })).status, 400);
    assert.equal((await patch(p, d.ref, { decided_by: "Maria", result: "x" })).status, 400);
    assert.equal((await patch(p, d.ref, { resolution: "mitigated" })).status, 400);
    // a yes to one that is still open has nothing to confirm – said instead of answered as if it had worked
    const yes = await mcp("cotrack_update", { project: p, ref: d.ref, confirmed: true });
    assert.ok(yes.error && /invalid_field: confirmed: only for a decision that is made/.test(yes.text), yes.text);
    assert.equal((await patch(p, d.ref, { status: "open", confirmed: false }, AI)).status, 200, "a no may come along with an objection");
    assert.equal((await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "x", ...MADE } })).status, 400);
    assert.equal((await api(`/projects/${p}/items`, { method: "POST", token: AI, body: { kind: "D", title: "x", decided_by: "ai", result: "x" } })).status, 400);
    assert.deepEqual(log(await item(p, d.ref)), ["open", null, null, null, null], "nothing half saved");
    // the most likely slip of an AI is named: an outcome without who decided
    const slip = await mcp("cotrack_add", { project: p, kind: "D", title: "Ohne Angabe", result: "x" });
    assert.ok(slip.error && /missing_field: decided_by \(user or ai\)/.test(slip.text), slip.text);
  });

  it("the search finds an outcome and its rationale, which are no longer in the description", async () => {
    const q = await freshProject("decsearch");
    const d = await add(q, { kind: "D", title: "Framework", ...MADE }, AI), w = await add(q, { kind: "W", title: "Kosten" });
    await patch(q, w.ref, { resolution: "accepted", result: "Astronomisch, aber einmalig" });
    const find = async (text, more = "") => (await api(`/projects/${q}/items?status=all&q=${encodeURIComponent(text)}${more}`)).body.items.map((i) => i.ref).sort();
    assert.deepEqual(await find("astro"), [d.ref, w.ref].sort());
    assert.deepEqual(await find("ohne Server"), [d.ref]);
    assert.deepEqual(await find("#astro"), [], "labels only");
    assert.deepEqual((await api(`/projects/${q}/items?status=open&pile=1&q=astro`)).body.items.map((i) => i.ref), [d.ref], "together with the review pile");
  });

  it("deleted and restored it keeps its log; the short line names it in its latest state", async () => {
    const q = await freshProject("declog");
    const since = (await api("/version")).body.version;
    const d = await add(q, { kind: "D", title: "Name", ...MADE }, AI);
    assert.equal(await footer(q, `&since=${since}&delta=1`), `zur Abnahme: ${d.ref}`);
    assert.match(await footer(q, `&since=${since}&delta=1&layout=changes`), new RegExp(`^zur Abnahme: \\[${d.ref} Name\\]\\([^)]*\\)$`));
    await api(`/projects/${q}/items/${d.ref}`, { method: "DELETE" });
    assert.deepEqual(log((await api(`/projects/${q}/items/${d.ref}/restore`, { method: "POST" })).body.item), log(d));
    const later = (await api("/version")).body.version;
    await patch(q, d.ref, { confirmed: true }, AI);
    for (const s of [since, later]) assert.equal(await footer(q, `&since=${s}&delta=1`), `erledigt: ${d.ref}`);
    assert.match(await footer(q, `&since=${later}&delta=1&layout=changes`), new RegExp(`^erledigt: \\[${d.ref} Name`));
  });

  it("decisions.md: newest first, with outcome, rationale and who decided", async () => {
    const q = await freshProject("decmd");
    assert.match((await api(`/projects/${q}/decisions.md?lang=de`)).body, /Noch keine Entscheidungen\./);
    const a = await add(q, { kind: "D", title: "Erste" });
    await patch(q, a.ref, { status: "done", result: "So\nund so" });
    const b = await add(q, { kind: "D", title: "Zweite", ...MADE }, AI);
    const c = await add(q, { kind: "D", title: "Verworfen" });
    await patch(q, c.ref, { status: "dropped" });
    const md = (await api(`/projects/${q}/decisions.md?lang=de`)).body;
    assert.deepEqual([...md.matchAll(/^## (\S+)/gm)].map((m) => m[1]), [b.ref, a.ref]);
    assert.match(md, /- \*\*Ergebnis:\*\* Astro\n- \*\*Begründung:\*\* Schnell und ohne Server.*\n- Entschieden von der KI – vorläufig, noch nicht bestätigt · \d{4}-/);
    assert.match(md, /- \*\*Ergebnis:\*\* So und so\n- Entschieden von dir · /);
    assert.match((await api(`/projects/${q}/decisions.md?lang=en`)).body, /^# Decisions[\s\S]*Decided by the AI – provisional/);
  });

  it("decisions closed before there was a log: the outcome is read from their description, nothing is written", async () => {
    const q = await freshProject("decold");
    const old = async (body) => {
      const d = await add(q, { kind: "D", title: "Alt", body });
      await patch(q, d.ref, { status: "done", undo: true }); // an undo writes only what it names – as before the log, nobody is noted
      return d.ref;
    };
    // as they look on a board that has been in use
    const cases = [
      ["Entschieden (16.12.): A – freie Labels je Punkt; Filter nur, wenn genutzt.\nUmsetzung: A167.", "Entschieden (16.12.): A – freie Labels je Punkt; Filter nur, wenn genutzt. Umsetzung: A167."],
      ["a) Eins\nb) Zwei\n\nErgebnis (11.12.2026): Zwei\n\nNebenbei: x", "Ergebnis (11.12.2026): Zwei"],
      ["Entschieden 11.12. (Nutzer: „gut“), jeweils die Empfehlung:\n1. Alles\n2. Nacheinander", "Entschieden 11.12. (Nutzer: „gut“), jeweils die Empfehlung: 1. Alles 2. Nacheinander"],
      ["Outcome: teal", "Outcome: teal"],
      ["Entscheidung: Petrol", "Entscheidung: Petrol"],
      ["Entscheidungen brauchen Zeit.\nEntscheidung nötig bis Freitag\nErgebnisse folgen", null],
      [null, null],
    ];
    for (const [body, want] of cases) {
      const ref = await old(body);
      const md = (await api(`/projects/${q}/decisions.md?lang=de`)).body.split(`## ${ref} `)[1].split("\n");
      assert.equal(md[2], `- ${want ?? "Kein Ergebnis festgehalten."}`);
      assert.match(md[3], /^- \d{4}-\d\d-\d\d · /, "not said who");
      assert.deepEqual(log(await item(q, ref)), ["done", null, null, null, null], "left as it is");
    }
  });
});

describe("decision log over MCP (A92)", () => {
  let p, before0;
  before(async () => { p = await freshProject("decmcp"); before0 = (await api("/settings")).body; });
  after(async () => { await api("/settings", { method: "PATCH", body: { language: before0.stored.includes("language") ? before0.settings.language : null } }); });

  it("cotrack_add records a decision already made and tells the AI to name it; cotrack_list review shows it", async () => {
    await api("/settings", { method: "PATCH", body: { language: "de" } });
    const { text, error } = await mcp("cotrack_add", { project: p, kind: "D", title: "Datenbank: D1 statt Postgres", ...MADE });
    assert.equal(error, false, text);
    const ref = refOf(text);
    assert.match(text, new RegExp(`Hinweis: ${ref} gilt vorläufig.*Prüfstapel`));
    for (const t of [(await mcp("cotrack_status", { project: p })).text, (await mcp("cotrack_list", { project: p, status: "review" })).text]) {
      assert.match(t.split("\n").find((l) => l.startsWith(ref + " ")), /\[vorläufig\] = Astro$/);
    }
    assert.doesNotMatch((await mcp("cotrack_list", { project: p })).text, new RegExp(ref), "not open");
    assert.match((await mcp("cotrack_get", { project: p, ref })).text, /Ergebnis: Astro\nBegründung: .*\nEntschieden von: KI – vorläufig/);
    const yes = await mcp("cotrack_update", { project: p, ref, confirmed: true });
    assert.match(yes.text, /Hinweis: Bestätigt\. Das gilt nur, wenn der Nutzer zugestimmt hat/);
    assert.doesNotMatch(yes.text, /gilt vorläufig/);
    assert.match((await mcp("cotrack_update", { project: p, ref, confirmed: false })).text, /gilt vorläufig/, "taken back");
    assert.equal((await item(p, ref)).confirmed_by, null);
    await mcp("cotrack_update", { project: p, ref, confirmed: true });
    assert.match((await mcp("cotrack_get", { project: p, ref })).text, /Entschieden von: KI, vom Nutzer bestätigt/);
    assert.match((await mcp("cotrack_changes", { project: p, after: 0 })).text, /confirmed_by=user/);
  });

  it("an objection in the chat: open again for the user with their reason, which the lists name", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "D", title: "Hosting", ...MADE })).text);
    const no = await mcp("cotrack_update", { project: p, ref, status: "open", owner: "user", review_note: "Lieber beim alten Anbieter" });
    assert.equal(no.error, false, no.text);
    const it1 = await item(p, ref);
    assert.deepEqual([it1.status, it1.owner, it1.decided_by, it1.review_note], ["open", "user", null, "Lieber beim alten Anbieter"]);
    assert.match((await mcp("cotrack_get", { project: p, ref })).text, /Einwand des Nutzers: Lieber beim alten Anbieter\nBisheriges Ergebnis \(gilt nicht mehr\): Astro/);
    assert.match((await mcp("cotrack_list", { project: p })).text, /↩ Einwand: Lieber beim alten Anbieter/);
    // decided anew in the chat: the objection is dealt with
    await mcp("cotrack_update", { project: p, ref, result: "Beim alten Anbieter bleiben", rationale: "Kein Umzug nötig", decided_by: "user" });
    assert.deepEqual([...log(await item(p, ref)), (await item(p, ref)).review_note], ["done", "Beim alten Anbieter bleiben", "Kein Umzug nötig", "user", null, null]);
  });

  const hints = async (args) => (await mcp("cotrack_update", { project: p, ...args })).text.split("\n").slice(1);
  const SAID = /^Hinweis: Als Entscheidung des Nutzers festgehalten, mit dem Zusatz „laut KI“\. Das gilt nur, wenn er es im Gespräch gesagt hat – sonst zurück auf decided_by "ai"/;

  it("the AI passes its own provisional decision off as the user's: it is told what that takes, and the short line names it", async () => {
    const q = await freshProject("decpass");
    const d = await add(q, { kind: "D", title: "Framework", ...MADE }, AI);
    const since = (await api("/version")).body.version;
    const [hint, ...more] = (await mcp("cotrack_update", { project: q, ref: d.ref, decided_by: "user" })).text.split("\n").slice(1);
    assert.match(hint, SAID);
    assert.deepEqual(more, []);
    assert.deepEqual([...log(await item(q, d.ref)), (await item(q, d.ref)).said_by], ["done", MADE.result, MADE.rationale, "user", null, "ai"]);
    assert.equal(await footer(q, `&since=${since}&delta=1`), `erledigt: ${d.ref}`);
    assert.match(await footer(q, `&since=${since}&delta=1&layout=changes`), new RegExp(`^erledigt: \\[${d.ref} Framework`));
    // the user had not said so: back to the AI's, which waits for them again
    const later = (await api("/version")).body.version;
    assert.match((await mcp("cotrack_update", { project: q, ref: d.ref, decided_by: "ai" })).text, /gilt vorläufig/);
    assert.equal(await footer(q, `&since=${later}&delta=1`), `zur Abnahme: ${d.ref}`);
    // a new one recorded as the user's gets the same note
    assert.match((await mcp("cotrack_add", { project: q, kind: "D", title: "Farbe", result: "Petrol", decided_by: "user" })).text.split("\n")[1], SAID);
  });

  it("closing one: without an outcome the AI is asked for it, and told that it counts as its own", async () => {
    const [bare, named, full] = [await add(p, { kind: "D", title: "Eins" }), await add(p, { kind: "D", title: "Zwei" }), await add(p, { kind: "D", title: "Drei" })];
    const [ask, ...more] = await hints({ ref: bare.ref, status: "done" });
    assert.match(ask, /ohne Ergebnis geschlossen\. Sie gilt deshalb als deine: vorläufig, im Prüfstapel\. Bitte nachtragen: .*decided_by \("user", wenn/);
    assert.deepEqual(more, []);
    // completed: now it is named to the user, once
    assert.match((await hints({ ref: bare.ref, ...MADE })).join("\n"), /^Hinweis: \S+ gilt vorläufig und liegt im Prüfstapel[^\n]*$/);
    assert.deepEqual(await hints({ ref: bare.ref, ...MADE, result: "Astro 5" }), []);
    // said to be the user's: only when they said so
    const said = await hints({ ref: named.ref, status: "done", decided_by: "user" });
    assert.match(said[0], SAID);
    assert.match(said[1], /ohne Ergebnis geschlossen\. Bitte nachtragen/);
    assert.equal((await hints({ ref: full.ref, result: "Ja", decided_by: "user" })).length, 1);
    assert.deepEqual(await hints({ ref: full.ref, title: "Drei!" }), [], "nothing more to say later");
  });

  it("an open decision the AI converts is closed without a word as well", async () => {
    const d = await add(p, { kind: "D", title: "Umziehen?" });
    const { text } = await mcp("cotrack_convert", { project: p, ref: d.ref, kind: "A" });
    assert.match(text, /^\[D\d+\]\([^)]+\) → \[A\d+\]\([^)]+\): Umziehen\?\nHinweis: Entscheidung ohne Ergebnis geschlossen\. Sie gilt deshalb als deine/);
    assert.deepEqual(log(await item(p, d.ref)), ["done", null, null, "ai", null]);
  });

  it("what the user decided: changing or reopening it reminds the AI whose decision it was", async () => {
    const d = await add(p, { kind: "D", title: "Preis" });
    await patch(p, d.ref, { status: "done", result: "390 €" });
    const says = async (args) => /hatte der Nutzer entschieden/.test((await hints({ ref: d.ref, ...args })).join());
    assert.equal(await says({ rationale: "Üblich für einen halben Tag" }), false, "adding the reason is fine");
    assert.equal(await says({ title: "Preis pro Person" }), false);
    assert.equal(await says({ result: "490 €", decided_by: "user" }), true);
    assert.equal(await says({ rationale: "Weil", decided_by: "user" }), true);
    assert.equal(await says({ status: "open" }), true);
    await patch(p, d.ref, { status: "done", result: "390 €" });
    const own = (await mcp("cotrack_update", { project: p, ref: d.ref, ...MADE })).text; // taken over by the AI
    assert.match(own, /hatte der Nutzer entschieden[\s\S]*gilt vorläufig/);
  });

  it("instructions and parameters explain it in both languages", async () => {
    for (const language of ["de", "en"]) {
      await api("/settings", { method: "PATCH", body: { language } });
      const de = language === "de";
      assert.match((await mcpRaw("initialize", { protocolVersion: "2025-06-18" })).instructions, de ? /als D mit decided_by "ai": vorläufig/ : /as D with decided_by "ai": provisional/);
      const tools = Object.fromEntries((await mcpRaw("tools/list")).tools.map((t) => [t.name, t.inputSchema.properties]));
      for (const name of ["cotrack_add", "cotrack_update"]) {
        assert.deepEqual(tools[name].decided_by.enum, ["user", "ai"]);
        assert.match(tools[name].decided_by.description, de ? /sparsam.*vorläufig/ : /sparingly.*provisional/);
        assert.ok(tools[name].rationale && tools[name].result);
      }
      assert.match(tools.cotrack_update.confirmed.description, de ? /vorläufige Entscheidung/ : /provisional decision/);
    }
  });
});
