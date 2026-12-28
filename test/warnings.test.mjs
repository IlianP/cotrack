// Warnings get an answer (A91, D28): measures (mitigates), how a warning ended (resolution, result), footer and what the AI is told.
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { api, mcp, freshProject, item, events, refOf, AI } from "./helpers.mjs";

const patch = (p, ref, body, token) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body, ...(token ? { token } : {}) });
const add = async (p, body) => { const r = await api(`/projects/${p}/items`, { method: "POST", body }); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body.item; };
const footer = async (p, q = "") => (await api(`/projects/${p}/footer?lang=de${q}`)).body.footer;
const listed = async (p, ref, status = "open") => (await api(`/projects/${p}/items?status=${status}`)).body.items.find((i) => i.ref === ref);

describe("measures against a warning (A91)", () => {
  let p;
  before(async () => { p = await freshProject("measures"); for (const t of ["Auth", "Kosten", "Zuordnung"]) await add(p, { kind: "W", title: t }); });

  it("an action or idea names its warnings; the warning shows its measures, the footer only what has no answer", async () => {
    assert.equal(await footer(p), "⚠️ W1 Auth · W2 Kosten · W3 Zuordnung");
    assert.deepEqual((await listed(p, "W1")).measures, []);
    const a = await add(p, { kind: "A", title: "Login einbauen", owner: "ai", mitigates: "w1, W2" });
    assert.equal(a.mitigates, "W1,W2");
    const i = await add(p, { kind: "I", title: "Budget-Alarm", mitigates: "W2" });
    assert.deepEqual((await listed(p, "W2")).measures, [{ ref: a.ref, kind: "A", status: "open", title: "Login einbauen" }, { ref: i.ref, kind: "I", status: "open", title: "Budget-Alarm" }]);
    assert.deepEqual((await item(p, "W2")).measures.map((m) => m.ref), [a.ref, i.ref], "a single item too");
    assert.match(await footer(p), /⚠️ W3 Zuordnung \(\+2 mit Maßnahme\)$/);
    assert.match(await footer(p, "&max=1"), /^🤖 A1 Login einbauen\n💡|⚠️/);
    assert.match((await api(`/projects/${p}/footer?lang=en`)).body.footer, /⚠️ W3 Zuordnung \(\+2 with a measure\)$/);
    // all have one: only the number
    await patch(p, i.ref, { mitigates: "W3" });
    assert.match(await footer(p), /⚠️ 3 mit Maßnahme$/);
    // dropped measures do not count
    await patch(p, i.ref, { status: "dropped" });
    assert.match(await footer(p), /⚠️ W3 Zuordnung \(\+2 mit Maßnahme\)$/);
    const text = (await api(`/projects/${p}/items?format=text&lang=de`)).body.split("\n");
    assert.match(text.find((l) => l.startsWith("W1")), /🛡A1$/);
    assert.match(text.find((l) => l.startsWith("A1")), /🛡W1,W2/);
    assert.doesNotMatch(text.find((l) => l.startsWith("W3")), /🛡/);
  });

  it("the measure is done: the warning stays open and asks; the AI gets the question to put", async () => {
    const r = await mcp("cotrack_update", { project: p, ref: "A1", status: "done" });
    assert.match(r.text, /„W1, W2 damit entschärft\?“|settle W1, W2\?/);
    assert.equal((await item(p, "W1")).status, "open", "nothing closes by itself");
    assert.match(await footer(p), /⚠️ W1 ✓A1 Auth · W2 ✓A1 Kosten · W3 Zuordnung$/);
    // a second measure under way: no question yet
    const b = await add(p, { kind: "A", title: "Zweiter Faktor", owner: "ai", mitigates: "W1" });
    assert.match(await footer(p), /⚠️ W2 ✓A1 Kosten · W3 Zuordnung \(\+1 mit Maßnahme\)$/);
    assert.match((await mcp("cotrack_get", { project: p, ref: "W1" })).text, new RegExp(`(Maßnahmen|Measures): A1 \\(done\\), ${b.ref} \\(open\\)`));
  });

  it("an accepted idea hands the link on", async () => {
    const i = await add(p, { kind: "I", title: "Regel im Prompt", mitigates: "W3" });
    const r = await api(`/projects/${p}/items/${i.ref}/convert`, { method: "POST", body: { kind: "A" } });
    assert.equal(r.body.to.mitigates, "W3");
    assert.deepEqual((await listed(p, "W3")).measures.map((m) => m.ref), [r.body.to.ref], "the converted idea no longer counts");
  });

  it("shown in another project: references carry the code, and that project notices changes of the measures", async () => {
    const code = () => "X" + Math.random().toString(36).replace(/[^a-z]/g, "").toUpperCase().slice(0, 3).padEnd(3, "Q");
    const [cf, ci] = [code(), code()];
    const f = await freshProject("wfrom", { code: cf }), i = await freshProject("winto", { code: ci });
    await add(f, { kind: "W", title: "Geteilt", also_in: i });
    await add(i, { kind: "A", title: "Etwas ganz anderes", owner: "ai" });
    await add(i, { kind: "W", title: "Eigene" });
    const version = async () => (await api(`/projects/${i}/version`)).body.version;
    let v = await version();
    const moved = async (what) => { const n = await version(); assert.ok(n > v, what); v = n; };
    const m = await add(f, { kind: "A", title: "Maßnahme", owner: "ai", mitigates: "W1" });
    await moved("a new measure");
    await patch(f, m.ref, { also_in: i });
    v = await version();
    const text = (await api(`/projects/${i}/items?format=text&lang=de`)).body.split("\n");
    assert.match(text.find((l) => l.startsWith(`${cf}:W1`)), new RegExp(`🛡${cf}:A1`));
    assert.match(text.find((l) => l.startsWith(`${cf}:A1`)), new RegExp(`🛡${cf}:W1`));
    await patch(f, m.ref, { also_in: "" });
    v = await version();
    await patch(f, m.ref, { status: "done" });
    await moved("a finished measure");
    assert.match(await footer(i), new RegExp(`${cf}:W1 ✓${cf}:A1 Geteilt`));
    assert.match((await mcp("cotrack_changes", { project: i, after: v - 1 })).text, new RegExp(`${cf}:A1 done`));
    await patch(f, m.ref, { mitigates: "" });
    await moved("a link taken away");
    await patch(f, m.ref, { title: "Hat nichts mehr damit zu tun" });
    assert.equal(await version(), v, "no longer linked: not this project's business");
    await patch(f, m.ref, { mitigates: "W1" });
    v = await version();
    await api(`/projects/${f}/items/${m.ref}`, { method: "DELETE" });
    await moved("a deleted measure");
  });

  it("refuses what cannot be a measure: typos, other kinds, other projects", async () => {
    const a = await add(p, { kind: "A", title: "x", owner: "ai" });
    for (const mitigates of ["W99", "A1", "Quatsch"]) assert.equal((await patch(p, a.ref, { mitigates })).status, 400, mitigates);
    const q = await freshProject("measures2");
    await add(q, { kind: "W", title: "Andere" });
    assert.equal((await patch(p, a.ref, { mitigates: `${q}:W1` })).status, 400);
    assert.equal((await patch(p, a.ref, { mitigates: `${p}:W1` })).body.item.mitigates, "W1", "its own project by name");
    assert.equal((await patch(p, a.ref, { mitigates: "" })).body.item.mitigates, null);
    assert.equal((await patch(p, "W1", { mitigates: "W2" })).status, 400);
    const d = await add(p, { kind: "D", title: "Wahl" });
    assert.equal((await patch(p, d.ref, { mitigates: "W1" })).status, 400);
  });
});

describe("how a warning ended (A91)", () => {
  let p;
  before(async () => { p = await freshProject("resolution"); });

  it("accepted: closes it with a reason and a date to look again; reopening clears both, undo brings them back", async () => {
    const w = await add(p, { kind: "W", title: "Nur ein Token" });
    assert.equal((await patch(p, w.ref, { resolution: "accepted" })).status, 400, "a reason is needed");
    const done = (await patch(p, w.ref, { resolution: "accepted", result: "Nur ich nutze es", due: "2027-02-17" })).body.item;
    assert.deepEqual([done.status, done.resolution, done.result, done.due], ["done", "accepted", "Nur ich nutze es", "2027-02-17"]);
    assert.ok(done.closed_at);
    assert.match((await api(`/projects/${p}/items?status=closed&format=text&lang=de`)).body, /\[akzeptiert\] 📅2027-02-17/);
    assert.equal((await patch(p, w.ref, { result: "" })).status, 400, "still accepted, so the reason stays");
    const open = (await patch(p, w.ref, { status: "open" })).body.item;
    assert.deepEqual([open.resolution, open.result, open.due], [null, null, null]);
    // the dialog sends the date it shows: unchanged, it goes as well; a new one stays
    await patch(p, w.ref, { resolution: "accepted", result: "Doch", due: "2027-02-17" });
    assert.equal((await patch(p, w.ref, { status: "open", due: "2027-02-17" })).body.item.due, null);
    await patch(p, w.ref, { resolution: "accepted", result: "Doch", due: "2027-02-17" });
    assert.equal((await patch(p, w.ref, { status: "open", due: "2027-03-01" })).body.item.due, "2027-03-01");
    await patch(p, w.ref, { resolution: "accepted", result: "Nur ich nutze es", due: "2027-02-17" });
    const last = (await patch(p, w.ref, { status: "open" })).body.item;
    assert.equal(last.status, "open");
    const back = (await patch(p, w.ref, { status: "done", resolution: "accepted", result: "Nur ich nutze es", due: "2027-02-17", undo: true })).body.item;
    assert.deepEqual([back.status, back.resolution, back.due, back.result], ["done", "accepted", "2027-02-17", "Nur ich nutze es"]);
    const log = (await events(p, w.ref)).map((e) => e.data?.resolution);
    assert.deepEqual([log[0], log[1], log.at(-2), log.at(-1)], ["accepted", null, "accepted", undefined]);
    assert.ok((await events(p, w.ref))[0].data.undo?.at, "undone as a whole: changed time as before");
  });

  it("only on warnings, only when closed", async () => {
    const a = await add(p, { kind: "A", title: "Aufgabe", owner: "ai" }), w = await add(p, { kind: "W", title: "Risiko" });
    assert.equal((await patch(p, a.ref, { resolution: "mitigated" })).status, 400);
    assert.equal((await patch(p, a.ref, { result: "x" })).status, 400);
    assert.equal((await patch(p, w.ref, { resolution: "mitigated", status: "open" })).status, 400);
    assert.equal((await patch(p, w.ref, { resolution: "egal" })).status, 400);
    assert.equal((await patch(p, w.ref, { result: "x" })).status, 400, "still open");
    assert.equal((await api(`/projects/${p}/items`, { method: "POST", body: { kind: "W", title: "x", resolution: "accepted", result: "y" } })).status, 400);
    assert.equal((await patch(p, w.ref, { resolution: "mitigated" })).body.item.status, "done", "no reason needed");
  });

  it("turned into an action, it has occurred", async () => {
    const w = await add(p, { kind: "W", title: "Tritt ein" });
    const r = await api(`/projects/${p}/items/${w.ref}/convert`, { method: "POST", body: { kind: "A" } });
    assert.deepEqual([r.body.from.resolution, r.body.from.status, r.body.to.mitigates], ["occurred", "done", null]);
    // one accepted before: the reason and the date to look again belonged to accepting it
    const x = await add(p, { kind: "W", title: "Doch noch" });
    await patch(p, x.ref, { resolution: "accepted", result: "Unwahrscheinlich", due: "2027-02-17" });
    const c = (await api(`/projects/${p}/items/${x.ref}/convert`, { method: "POST", body: { kind: "A" } })).body.from;
    assert.deepEqual([c.resolution, c.result, c.due], ["occurred", null, null]);
  });

  it("the AI: closing without an outcome gets a note; accepted warnings come back in cotrack_status when their date has come", async () => {
    const q = await freshProject("recheck");
    for (const title of ["Später", "Jetzt", "Einfach zu"]) await add(q, { kind: "W", title });
    assert.match((await mcp("cotrack_update", { project: q, ref: "W3", status: "done" })).text, /resolution/);
    assert.match((await mcp("cotrack_update", { project: q, ref: "W1", resolution: "accepted" })).text, /result/);
    const ok = await mcp("cotrack_update", { project: q, ref: "W1", resolution: "accepted", result: "Geht so", due: "2099-01-01" });
    assert.doesNotMatch(ok.text, /\n/);
    await mcp("cotrack_update", { project: q, ref: "W2", resolution: "accepted", result: "Geht so", due: "2026-01-01" });
    const { text } = await mcp("cotrack_status", { project: q });
    assert.match(text, /(erreichtem Prüftermin|due for another look).*W2 Jetzt \(2026-01-01\)/);
    assert.doesNotMatch(text, /W1 Später/);
    assert.match((await mcp("cotrack_get", { project: q, ref: "W2" })).text, /(Ausgang: akzeptiert|Outcome: accepted) – Geht so/);
  });

  it("a deleted warning comes back with its outcome", async () => {
    const w = await add(p, { kind: "W", title: "Weg" });
    await patch(p, w.ref, { resolution: "accepted", result: "Klein" });
    await api(`/projects/${p}/items/${w.ref}`, { method: "DELETE" });
    const r = (await api(`/projects/${p}/items/${w.ref}/restore`, { method: "POST" })).body.item;
    assert.deepEqual([r.resolution, r.result], ["accepted", "Klein"]);
  });
});
