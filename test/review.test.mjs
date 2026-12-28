// The review pile (A89, D28): status "review" with review_note, its footer counter and short line, what the AI is told.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, mcp, mcpRaw, freshProject, item, events, refOf, AI } from "./helpers.mjs";

const patch = (p, ref, body, token) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body, ...(token ? { token } : {}) });
const add = async (p, body, token) => (await api(`/projects/${p}/items`, { method: "POST", body, ...(token ? { token } : {}) })).body.item;
const footer = async (p, q = "") => (await api(`/projects/${p}/footer?lang=de${q}`)).body.footer;

describe("review pile (A89)", () => {
  let p;
  before(async () => { p = await freshProject("review"); });

  it("the AI hands over its action with a note; it stays open and is only counted in the human's line", async () => {
    const a = await add(p, { kind: "A", title: "Board auf dem Handy", owner: "ai" });
    const b = await add(p, { kind: "A", title: "Texte schreiben", owner: "user" });
    const c = await add(p, { kind: "A", title: "Go-Live", owner: "ai", waiting_on: a.ref });
    assert.equal(a.review_note, null);
    const no = await patch(p, a.ref, { status: "review" }, AI);
    assert.equal(no.status, 400);
    assert.match(no.body.detail, /review_note/);
    const r = await mcp("cotrack_update", { project: p, ref: a.ref, status: "review", review_note: "Board am Handy öffnen: eine Spalte je Wisch?" });
    assert.equal(r.error, false, r.text);
    const it1 = await item(p, a.ref);
    assert.deepEqual([it1.status, it1.owner, it1.closed_at], ["review", "ai", null]);
    assert.equal(it1.review_note, "Board am Handy öffnen: eine Spalte je Wisch?");
    // open: in the open list, still holding up what waits for it, counted for the project
    const open = (await api(`/projects/${p}/items?status=open`)).body.items.map((i) => i.ref);
    assert.ok(open.includes(a.ref));
    assert.deepEqual((await api(`/projects/${p}/items?status=review`)).body.items.map((i) => i.ref), [a.ref]);
    assert.equal((await api("/projects")).body.projects.find((x) => x.slug === p).open_count, 3);
    assert.equal(await footer(p), `👤 ${b.ref} Texte schreiben · ☑ 1 prüfen\n🤖 ${c.ref} ⏸${a.ref} Go-Live`);
    assert.equal(await footer(p, "&layout=single"), `👤 ${b.ref} Texte schreiben · ☑ 1 prüfen · 🤖 ${c.ref} ⏸${a.ref} Go-Live`);
    assert.match((await api(`/projects/${p}/footer?lang=en`)).body.footer, /· ☑ 1 to review\n/);
  });

  it("the counter gets the human's marker when nothing else is theirs, and stays outside the entry limit", async () => {
    const q = await freshProject("reviewonly");
    for (const n of [1, 2]) await add(q, { kind: "A", title: `Teil ${n}`, owner: "ai", status: "review", review_note: "Ansehen" }, AI);
    assert.equal(await footer(q), "👤 ☑ 2 prüfen");
    await add(q, { kind: "D", title: "Name wählen" });
    await add(q, { kind: "D", title: "Farbe wählen" });
    assert.equal(await footer(q, "&max=1"), "👤 D1 Name wählen (+1) · ☑ 2 prüfen");
    const many = (await api(`/footer?projects=${p},${q}&lang=de&layout=single`)).body.footer;
    assert.equal(many.split("\n").filter((l) => l.includes("prüfen")).length, 2, many);
  });

  it("the short line names what went into review – once, in its latest state", async () => {
    const since = (await api("/version")).body.version;
    const x = await add(p, { kind: "A", title: "Neu und geliefert", owner: "ai" });
    const y = await add(p, { kind: "A", title: "Nur neu", owner: "ai" });
    await patch(p, x.ref, { status: "review", review_note: "Ansehen" }, AI);
    assert.equal(await footer(p, `&since=${since}&delta=1`), `neu: ${y.ref} · zur Abnahme: ${x.ref}`);
    assert.match(await footer(p, `&since=${new Date(Date.now() - 60000).toISOString()}&delta=1`), new RegExp(`zur Abnahme: .*${x.ref}`));
    await patch(p, x.ref, { status: "done" });
    assert.equal(await footer(p, `&since=${since}&delta=1`), `neu: ${y.ref} · erledigt: ${x.ref}`);
    await patch(p, y.ref, { status: "dropped" });
  });

  it("fine: done keeps how it was checked, and undo puts it back into review with the note", async () => {
    const a = await add(p, { kind: "A", title: "Export", owner: "ai" });
    const rev = (await patch(p, a.ref, { status: "review", review_note: "Datei öffnen" }, AI)).body.item;
    const done = (await patch(p, a.ref, { status: "done" })).body.item;
    assert.equal(done.review_note, "Datei öffnen");
    const undone = (await patch(p, a.ref, { status: "review", undo: true, expect: { status: "done" } })).body.item;
    assert.deepEqual([undone.status, undone.review_note, undone.closed_at], ["review", "Datei öffnen", null]);
    assert.deepEqual([undone.updated_at, undone.updated_by], [rev.updated_at, "ai"], "as if nothing had happened");
    // reopened for work: the old check no longer applies
    await patch(p, a.ref, { status: "done" });
    assert.equal((await patch(p, a.ref, { status: "open" })).body.item.review_note, null);
  });

  it("needs work: open again for the AI, the note says what is missing and shows in cotrack_status until it is delivered", async () => {
    const a = await add(p, { kind: "A", title: "Filter", owner: "ai" });
    await patch(p, a.ref, { status: "review", review_note: "Filter antippen" }, AI);
    const back = (await patch(p, a.ref, { status: "open", owner: "ai", review_note: "Auf dem Tablet ist der Knopf abgeschnitten" })).body.item;
    assert.deepEqual([back.status, back.review_note], ["open", "Auf dem Tablet ist der Knopf abgeschnitten"]);
    const { text } = await mcp("cotrack_status", { project: p });
    assert.match(text.split("\n").find((l) => l.startsWith(a.ref + " ")), /↩ Auf dem Tablet ist der Knopf abgeschnitten/);
    assert.match((await mcp("cotrack_get", { project: p, ref: a.ref })).text, /(Nacharbeit gewünscht|Needs work): Auf dem Tablet/);
    assert.equal((await patch(p, a.ref, { status: "doing" }, AI)).body.item.review_note, "Auf dem Tablet ist der Knopf abgeschnitten", "stays while the AI works on it");
    assert.equal((await patch(p, a.ref, { status: "review" }, AI)).status, 400, "delivered again: how to check it is asked for anew");
    const again = (await patch(p, a.ref, { status: "review", review_note: "Am Tablet ansehen" }, AI)).body.item;
    assert.equal(again.review_note, "Am Tablet ansehen");
    assert.equal((await patch(p, a.ref, { status: "review", review_note: "" }, AI)).status, 400, "the AI cannot empty the note by sending the same status along");
    assert.equal((await patch(p, a.ref, { review_note: "" }, AI)).status, 400, "the AI cannot take the note away while it is in review");
    assert.equal((await patch(p, a.ref, { status: "doing" }, AI)).body.item.review_note, null, "taken back by the AI: nothing is missing");
    const log = (await events(p, a.ref)).filter((e) => e.data && "review_note" in e.data).map((e) => e.data.review_note);
    assert.deepEqual(log, [null, "Am Tablet ansehen", "Auf dem Tablet ist der Knopf abgeschnitten", "Filter antippen"]);
  });

  it("only actions, a short note, and the human may set it without one", async () => {
    const i = await add(p, { kind: "I", title: "Idee" });
    assert.equal((await patch(p, i.ref, { status: "review", review_note: "x" })).status, 400);
    const a = await add(p, { kind: "A", title: "Von Hand", owner: "ai" });
    assert.equal((await patch(p, a.ref, { status: "review", review_note: "x".repeat(501) })).status, 400);
    const byHand = (await patch(p, a.ref, { status: "review" })).body.item;
    assert.deepEqual([byHand.status, byHand.review_note], ["review", null]);
    assert.equal((await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Notiz ohne Abnahme", review_note: "x" } })).status, 400);
  });

  it("a deleted item comes back into review with its note", async () => {
    const a = await add(p, { kind: "A", title: "Gelöscht", owner: "ai", status: "review", review_note: "Ansehen" }, AI);
    await api(`/projects/${p}/items/${a.ref}`, { method: "DELETE" });
    const r = await api(`/projects/${p}/items/${a.ref}/restore`, { method: "POST" });
    assert.deepEqual([r.body.item.status, r.body.item.review_note], ["review", "Ansehen"]);
  });

  it("statistics count it as open; the forecast leaves its effort out", async () => {
    const q = await freshProject("reviewstats");
    await add(q, { kind: "A", title: "Geliefert", owner: "ai", effort: "L", status: "review", review_note: "Ansehen" }, AI);
    const s = (await api(`/stats?project=${q}`)).body;
    assert.equal(s.days.at(-1).open, 1);
    assert.equal(s.sizing.forecast.ai.open_hours, 0);
  });
});

describe("review pile over MCP (A89)", () => {
  let p, before0;
  before(async () => { p = await freshProject("reviewmcp"); before0 = (await api("/settings")).body; });
  after(async () => { await api("/settings", { method: "PATCH", body: { language: before0.stored.includes("language") ? before0.settings.language : null } }); });

  it("cotrack_add with review_note adds what was delivered without an item, as the AI's", async () => {
    const { text, error } = await mcp("cotrack_add", { project: p, kind: "A", title: "Kleine Korrektur (PR #5)", review_note: "Seite öffnen, Knopf antippen" });
    assert.equal(error, false, text);
    const it1 = await item(p, refOf(text));
    assert.deepEqual([it1.status, it1.owner, it1.review_note], ["review", "ai", "Seite öffnen, Knopf antippen"]);
    assert.match((await mcp("cotrack_list", { project: p, status: "review" })).text, /\[(zur Abnahme|for review)\]/);
  });

  it("a checking task for the user gets a note pointing to the review pile, other tasks do not", async () => {
    const hint = async (title, owner = "user") => /review_note/.test((await mcp("cotrack_add", { project: p, kind: "A", title, owner })).text);
    for (const t of ["PR #77 (Methodik) prüfen und mergen", "Neue Ansicht am Handy ausprobieren", "Try out the new filter", "Review pull request 12"]) assert.equal(await hint(t), true, t);
    for (const t of ["Versicherung prüfen", "Testament aufsetzen", "Preise vergleichen", "Vertrag testweise kündigen"]) assert.equal(await hint(t), false, t);
    assert.equal(await hint("PR #78 prüfen", "ai"), false, "the AI's own");
  });

  it("the AI closing its own review is reminded that this takes the user's word", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Selbst abgenommen", review_note: "Ansehen" })).text);
    assert.match((await mcp("cotrack_update", { project: p, ref, status: "done" })).text, /„Passt“|they said it is fine/);
    const plain = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Ohne Abnahme", owner: "ai" })).text);
    assert.doesNotMatch((await mcp("cotrack_update", { project: p, ref: plain, status: "done" })).text, /\n/);
  });

  it("a note without the status says so", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Bericht", owner: "ai" })).text);
    assert.match((await mcp("cotrack_update", { project: p, ref, review_note: "Ansehen" })).text, /status "review"/);
    assert.doesNotMatch((await mcp("cotrack_update", { project: p, ref, status: "review", review_note: "Ansehen" })).text, /\n/);
  });

  it("instructions, the rules line and the tools explain it in both languages", async () => {
    for (const language of ["de", "en"]) {
      await api("/settings", { method: "PATCH", body: { language } });
      const text = (await mcpRaw("initialize", { protocolVersion: "2025-06-18" })).instructions;
      assert.match(text, /status "review"[^.]*review_note/, `${language}: instructions`);
      const line = (await mcp("cotrack_status", { project: p })).text.split("\n").find((l) => /^(Regeln|Rules):/.test(l));
      assert.match(line, /"review"/, `${language}: rules`);
      const tools = Object.fromEntries((await mcpRaw("tools/list")).tools.map((t) => [t.name, t.inputSchema.properties]));
      assert.ok(tools.cotrack_update.status.enum.includes("review") && tools.cotrack_list.status.enum.includes("review"));
      assert.match(tools.cotrack_update.status.description, language === "de" ? /zur Abnahme/ : /for review/);
      assert.ok(tools.cotrack_add.review_note && tools.cotrack_update.review_note);
    }
  });
});
