// API and MCP: session links (D35), several sources (D36), the web app's version check (A124). Run with `npm test`.
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { BASE, AI, api, mcp, mcpRaw, freshProject, item, events, refOf } from "./helpers.mjs";
import { namedDate } from "../src/named-date.js";

const S1 = "https://claude.ai/code/session_01AAA", S2 = "https://claude.ai/code/session_01BBB";
const S3 = "https://claude.ai/code/session_01CCC", S4 = "https://claude.ai/code/session_01DDD";
const TWO = "https://github.com/IlianP/cotrack/pull/50\nhttps://github.com/IlianP/cotrack/pull/51";

describe("session links (D35)", () => {
  let p;
  before(async () => { p = await freshProject("sess"); });

  it("add sets first and last session, the event notes it", async () => {
    const r = await mcp("cotrack_add", { project: p, kind: "A", title: "Sessions", body: "- [ ] one\n- [ ] two", session: S1 });
    assert.equal(r.error, false, r.text);
    const ref = refOf(r.text);
    const it = await item(p, ref);
    assert.equal(it.first_session, S1);
    assert.equal(it.last_session, S1);
    const [ev] = await events(p, ref);
    assert.equal(ev.action, "created");
    assert.equal(ev.data.session, S1);
  });

  it("an update moves the last session, keeps the first, and notes it without column names", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Move", session: S1 })).text);
    await mcp("cotrack_update", { project: p, ref, status: "doing", session: S2 });
    const it = await item(p, ref);
    assert.deepEqual([it.first_session, it.last_session], [S1, S2]);
    const [ev] = await events(p, ref);
    assert.equal(ev.data.session, S2);
    assert.equal(ev.data.status, "doing");
    assert.ok(!("last_session" in ev.data) && !("first_session" in ev.data));
    // the same session again with nothing changed: no new event
    const n = (await events(p, ref)).length;
    await mcp("cotrack_update", { project: p, ref, status: "doing", session: S2 });
    assert.equal((await events(p, ref)).length, n);
  });

  it("ticking in a new session stays a 'checked' event", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Tick", body: "- [ ] one", session: S1 })).text);
    await mcp("cotrack_update", { project: p, ref, check: "1", session: S3 });
    const [ev] = await events(p, ref);
    assert.equal(ev.action, "checked");
    assert.equal(ev.data.session, S3);
  });

  it("cotrack_get names both sessions", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Get", session: S1 })).text);
    await mcp("cotrack_update", { project: p, ref, session: S3 });
    const { text } = await mcp("cotrack_get", { project: p, ref });
    assert.match(text, new RegExp(`Session: ${S3}`));
    assert.match(text, new RegExp(`Erste Session: ${S1}|First session: ${S1}`));
  });

  it("refuses anything but an https address", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Bad" })).text);
    for (const bad of ["http://example.com/x", "javascript:alert(1)", "nope"]) {
      const r = await mcp("cotrack_update", { project: p, ref, session: bad });
      assert.equal(r.error, true, bad);
    }
    const r = await api(`/projects/${p}/items`, { method: "POST", body: { kind: "W", title: "W", session: 5 } });
    assert.equal(r.status, 400);
  });

  it("a session link in source gets a hint", async () => {
    const r = await mcp("cotrack_add", { project: p, kind: "I", title: "Hint", source: "https://claude.ai/code/session_01XYZ" });
    assert.match(r.text, /Session-Link|session link/);
    const r2 = await mcp("cotrack_add", { project: p, kind: "I", title: "No hint", source: "PR #7" });
    assert.doesNotMatch(r2.text, /Session-Link|session link/);
  });

  it("a conversion keeps the idea's first session, both get the new last one", async () => {
    const iref = refOf((await mcp("cotrack_add", { project: p, kind: "I", title: "Idea", session: S1 })).text);
    const r = await mcp("cotrack_convert", { project: p, ref: iref, kind: "A", session: S4 });
    assert.equal(r.error, false, r.text);
    const aref = r.text.match(/→ (\w+)/)[1];
    const a = await item(p, aref), i = await item(p, iref);
    assert.deepEqual([a.first_session, a.last_session], [S1, S4]);
    assert.deepEqual([i.first_session, i.last_session], [S1, S4]);
  });

  it("a refused conversion does not leave the idea claimed", async () => {
    const iref = refOf((await mcp("cotrack_add", { project: p, kind: "I", title: "Idea 2" })).text);
    const r = await mcp("cotrack_convert", { project: p, ref: iref, kind: "A", session: "nope" });
    assert.equal(r.error, true);
    assert.equal((await item(p, iref)).converted_to, null);
  });

  it("entered by hand, cleared, and kept through delete + restore", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "By hand" } })).body.item.ref;
    // the web app sends an empty field for an item without a link: no change
    await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { title: "By hand", session: "" } });
    assert.equal((await events(p, ref)).length, 1);
    const chat = "https://claude.ai/chat/1234-abcd";
    let it = (await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { session: chat } })).body.item;
    assert.deepEqual([it.first_session, it.last_session], [chat, chat]);
    assert.deepEqual((await events(p, ref))[0].data, { session: chat });
    it = (await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { session: "" } })).body.item;
    assert.deepEqual([it.first_session, it.last_session], [null, null]);
    await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { session: chat } });
    await api(`/projects/${p}/items/${ref}`, { method: "DELETE" });
    it = (await api(`/projects/${p}/items/${ref}/restore`, { method: "POST" })).body.item;
    assert.equal(it.last_session, chat);
  });

  it("undo's expect on last_session refuses a newer session (409)", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Expect", session: S1 })).text);
    const r = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { session: "", expect: { last_session: S2 } } });
    assert.equal(r.status, 409);
    assert.equal((await item(p, ref)).last_session, S1);
  });
});

describe("several sources (D36)", () => {
  let p;
  before(async () => { p = await freshProject("src", { repo: "ilianp/cotrack" }); });

  it("keeps two sources as two lines – through the API, MCP and cotrack_get", async () => {
    const r = await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Two", source: TWO } });
    assert.equal(r.status, 201);
    assert.equal(r.body.item.source, TWO);
    const { text } = await mcp("cotrack_get", { project: p, ref: r.body.item.ref });
    assert.match(text, /Quellen:\n- https:\/\/github.com\/IlianP\/cotrack\/pull\/50\n- https:\/\/github.com\/IlianP\/cotrack\/pull\/51|Sources:\n- /);
  });

  it("trims lines, drops blank lines and repeats", async () => {
    const r = await api(`/projects/${p}/items`, { method: "POST",
      body: { kind: "A", title: "Messy", source: "  docs/a.md \n\n PR #7\nPR #7\r\nhttps://example.com/x  " } });
    assert.equal(r.body.item.source, "docs/a.md\nPR #7\nhttps://example.com/x");
    const blank = await api(`/projects/${p}/items`, { method: "POST", body: { kind: "I", title: "Blank", source: "\n \n" } });
    assert.equal(blank.body.item.source, null);
  });

  it("refuses a fourth source and leaves the item as it was", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Max", source: TWO } })).body.item.ref;
    const r = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { source: "a\nb\nc\nd" } });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, "too_many_sources");
    const m = await mcp("cotrack_update", { project: p, ref, source: "a\nb\nc\nd" });
    assert.equal(m.error, true);
    assert.equal((await item(p, ref)).source, TWO);
  });

  it("one source stays a single line in cotrack_get", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "One", source: "PR #7" })).text);
    const { text } = await mcp("cotrack_get", { project: p, ref });
    assert.match(text, /(Quelle|Source): PR #7/);
    assert.doesNotMatch(text, /Quellen:|Sources:/);
  });

  it("text outputs stay one line per item or change", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Lines", source: "PR #7" } })).body.item.ref;
    await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { source: TWO } });
    const md = (await api(`/projects/${p}/status.md`)).body;
    const row = md.split("\n").find((l) => l.startsWith(`| ${ref} `));
    assert.ok(row && row.includes("pull/50 · https://github.com"), row);
    const changes = (await mcp("cotrack_changes", { project: p, after: 0 })).text.split("\n");
    const line = changes.find((l) => l.startsWith(`${ref} updated`) && l.includes("source="));
    assert.ok(line && line.includes("pull/50 · https://github.com"), changes.join("\n"));
    assert.ok(!changes.some((l) => l.startsWith("https://")), "no change spills onto a line of its own");
  });

  it("search finds text in the source", async () => {
    await api(`/projects/${p}/items`, { method: "POST", body: { kind: "I", title: "Findable", source: "docs/only-here-xyz.md" } });
    const { text } = await mcp("cotrack_list", { project: p, q: "only-here-xyz" });
    assert.match(text, /Findable/);
  });
});

describe("web app version (A124)", () => {
  let p, version, ref;
  before(async () => {
    p = await freshProject("ver");
    ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Guarded", source: TWO } })).body.item.ref;
    const html = await (await fetch(BASE + "/")).text();
    version = html.match(/const UI_VERSION = "([0-9a-f]{8})"/)?.[1];
  });

  it("the page carries its version, and every API answer names the same", async () => {
    assert.ok(version, "the page has no UI_VERSION – the server did not write it in");
    const r = await api("/projects");
    assert.equal(r.headers.get("x-cotrack-ui"), version);
    const err = await api(`/projects/${p}/items/A999`);
    assert.equal(err.headers.get("x-cotrack-ui"), version, "error answers name it too");
  });

  it("a write from the current page is accepted", async () => {
    const r = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { short: "ok" },
      headers: { "x-cotrack-ui": version, "sec-fetch-site": "same-origin" } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  });

  it("a write from an outdated page is refused and changes nothing", async () => {
    const r = await api(`/projects/${p}/items/${ref}`, { method: "PATCH",
      body: { source: TWO.replace("\n", "") }, headers: { "x-cotrack-ui": "00000000", "sec-fetch-site": "same-origin" } });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, "client_outdated");
    assert.equal((await item(p, ref)).source, TWO);
  });

  it("a page from before the version check (browser, no version) is refused as well", async () => {
    const r = await api(`/projects/${p}/items/${ref}`, { method: "PATCH",
      body: { source: TWO.replace("\n", "") }, headers: { "sec-fetch-site": "same-origin" } });
    assert.equal(r.status, 409);
    assert.equal((await item(p, ref)).source, TWO);
  });

  it("reads from an outdated page still work (it needs them to notice and reload)", async () => {
    const r = await api(`/projects/${p}/items/${ref}`, { headers: { "x-cotrack-ui": "00000000", "sec-fetch-site": "same-origin" } });
    assert.equal(r.status, 200);
  });

  it("scripts and MCP clients are not affected", async () => {
    const r = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { short: "script" } });
    assert.equal(r.status, 200);
    const m = await mcp("cotrack_update", { project: p, ref, short: "mcp" });
    assert.equal(m.error, false, m.text);
  });

  it("MCP announces the session and source rules", async () => {
    const init = await mcpRaw("initialize", { protocolVersion: "2025-06-18" });
    assert.match(init.instructions, /Session-Link:|Session link:/);
    assert.match(init.instructions, /bis zu drei, eine pro Zeile|up to three, one per line/);
    const tools = Object.fromEntries((await mcpRaw("tools/list")).tools.map((t) => [t.name, t]));
    for (const n of ["cotrack_add", "cotrack_update", "cotrack_convert"]) assert.ok(tools[n].inputSchema.properties.session, n);
  });
});

describe("instructions fit Claude Code's limit (A146)", () => {
  // Claude Code reads only the first 4,096 characters; the session rule sat at ~4,960 and never arrived.
  it("instructions and tool descriptions stay at most 4,000 characters, the session rule within the first 1,500", async () => {
    const before = (await api("/settings")).body;
    try {
      for (const language of ["de", "en"]) {
        assert.equal((await api("/settings", { method: "PATCH", body: { language } })).status, 200);
        const text = (await mcpRaw("initialize", { protocolVersion: "2025-06-18" })).instructions;
        assert.ok([...text].length <= 4000, `${language}: ${[...text].length} characters`);
        // Rule against test tasks for the user (A-owner user) – in the instructions and on cotrack_add's owner.
        assert.match(text, language === "de" ? /Keine A „testen\/prüfen“ für den Nutzer/ : /No A "test\/check" for the user/, `${language}: no-test-task rule`);
        const add = (await mcpRaw("tools/list")).tools.find((t) => t.name === "cotrack_add");
        assert.match(add.inputSchema.properties.owner.description, language === "de" ? /Kein owner user für „testen/ : /No owner user for "test/, `${language}: owner hint`);
        assert.match(add.inputSchema.properties.owner.description, language === "de" ? /Keine A nur zum Löschen eines Branches/ : /No A just to delete a branch/, `${language}: no branch-deletion task`);
        const at = text.search(/Session-Link:|Session link:/);
        assert.ok(at >= 0 && at < 1500, `${language}: session rule at ${at}`);
        // The same 4,096-character cut applies to each tool description.
        for (const t of (await mcpRaw("tools/list")).tools) assert.ok([...t.description].length <= 4000, `${language} ${t.name}: ${[...t.description].length}`);
      }
    } finally {
      await api("/settings", { method: "PATCH", body: { language: before.settings?.language ?? before.language ?? null } });
    }
  });
});

describe("deadlines go into the due field (A183)", () => {
  let p;
  before(async () => { p = await freshProject("deadlines"); });
  const HINT = /das Feld due ist leer|the field due is empty/;

  it("finds deadlines and coming dates in a text, not past dates or look-alikes", () => {
    const found = (text) => namedDate(text, "2026-12-29");
    for (const [text, want] of [
      ["Zahlungsfrist laut Schreiben: zwei Wochen ab Empfang", "Zahlungsfrist"],
      ["Rechnung fristgerecht begleichen", "fristgerecht"],
      ["Antwort bis 15.1. schicken", "bis 15.1."],
      ["Antwort bis zum 15.01.2027 schicken", "bis zum 15.01.2027"],
      ["Termin am 5. Januar", "am 5. Januar"],
      ["Treffen 2027-02-01", "2027-02-01"],
      ["Rückmeldung bis Freitag", "bis Freitag"],
      ["Kündigen bis Ende März", "bis Ende März"],
      ["Widerspruch innerhalb von 14 Tagen", "innerhalb von 14 Tagen"],
      ["Heute noch: bis 29.12.2026", "bis 29.12.2026"],
      ["Send the form by January 15", "by January 15"],
      ["Pay by Friday", "by Friday"],
      ["Reply within two weeks", "within two weeks"],
    ]) assert.equal(found(text), want, text);
    for (const text of [
      "Kostenrechnung vom 11.11.2026", "Am 20.11. besprochen", "Stand 29.12.2026: läuft", "Kurzfristig klären, unbefristet",
      "Keine Frist genannt", "Siehe Abschnitt 2.1. der Doku", "Methodik v3.4, bis zu drei Quellen", "Am Freitag besprochen",
      "https://example.com/2027-05-01/plan", "- [x] Antwort bis 15.1. schicken", "Bis 31.2.2027", "", null,
    ]) assert.equal(found(text), null, String(text));
  });

  it("add and update point out a date in the text while due is empty", async () => {
    const add = await mcp("cotrack_add", { project: p, kind: "A", title: "Pay the bill", body: "Zahlungsfrist: zwei Wochen ab Empfang" });
    assert.match(add.text, HINT);
    assert.match(add.text, /Zahlungsfrist/);
    const ref = add.text.match(/^A\d+/)[0];
    assert.doesNotMatch((await mcp("cotrack_update", { project: p, ref, status: "doing" })).text, HINT, "text untouched");
    assert.match((await mcp("cotrack_update", { project: p, ref, title: "Pay the court's bill" })).text, HINT);
    assert.doesNotMatch((await mcp("cotrack_update", { project: p, ref, body: "Zahlungsfrist: keine mehr", due: "" })).text, HINT, "cleared on purpose");
    assert.doesNotMatch((await mcp("cotrack_update", { project: p, ref, body: "Zahlungsfrist: 15.1.2099", due: "2099-01-15" })).text, HINT);
    assert.doesNotMatch((await mcp("cotrack_update", { project: p, ref, due: "", body: "bis 15.1.2099", status: "done" })).text, HINT);
    assert.doesNotMatch((await mcp("cotrack_add", { project: p, kind: "A", title: "No date at all" })).text, HINT);
  });

  it("converting takes the due date along, but not an accepted warning's date to look again", async () => {
    const idea = await mcp("cotrack_add", { project: p, kind: "I", title: "Apply", due: "2099-03-01" });
    const conv = await mcp("cotrack_convert", { project: p, ref: idea.text.match(/^I\d+/)[0], kind: "A", owner: "ai" });
    const ref = conv.text.match(/→ (A\d+)/)[1];
    assert.match((await mcp("cotrack_get", { project: p, ref })).text, /2099-03-01/);
    const w = (await mcp("cotrack_add", { project: p, kind: "W", title: "Risk" })).text.match(/^W\d+/)[0];
    await mcp("cotrack_update", { project: p, ref: w, status: "done", resolution: "accepted", result: "fine", due: "2099-04-01" });
    const conv2 = await mcp("cotrack_convert", { project: p, ref: w, kind: "A", owner: "ai" });
    assert.equal(conv2.error, false, conv2.text);
    assert.doesNotMatch((await mcp("cotrack_get", { project: p, ref: conv2.text.match(/→ (A\d+)/)[1] })).text, /2099-04-01/);
  });

  it("instructions, rules line and the title's description name the field, in both languages", async () => {
    const before = (await api("/settings")).body;
    try {
      for (const language of ["de", "en"]) {
        assert.equal((await api("/settings", { method: "PATCH", body: { language } })).status, 200);
        assert.match((await mcpRaw("initialize", { protocolVersion: "2025-06-18" })).instructions, language === "de" ? /immer in due/ : /always into the field due/);
        const add = (await mcpRaw("tools/list")).tools.find((t) => t.name === "cotrack_add");
        assert.match(add.inputSchema.properties.title.description, language === "de" ? /Fristen → due/ : /deadlines → due/);
        const { text } = await mcp("cotrack_status", { project: p });
        assert.match(text.split("\n").find((l) => /^(Regeln|Rules):/.test(l)), language === "de" ? /Fristen immer in due/ : /Deadlines always in due/);
      }
    } finally {
      await api("/settings", { method: "PATCH", body: { language: before.settings?.language ?? before.language ?? null } });
    }
  });
});

describe("add and question rules (A94, A95, D44)", () => {
  // Ideas only on request: from 15 open ideas on, a new one gets a note to review them first (saved anyway).
  let p;
  before(async () => { p = await freshProject("ideas"); });
  it("notes many open ideas only from 15 on, and only for ideas", async () => {
    for (let i = 1; i <= 14; i++) {
      const r = await mcp("cotrack_add", { project: p, kind: "I", title: `Idea ${i}` });
      assert.doesNotMatch(r.text, /offene Ideen|open ideas/, `idea ${i}`);
    }
    const r15 = await mcp("cotrack_add", { project: p, kind: "I", title: "Idea 15" });
    assert.match(r15.text, /15 (offene Ideen|open ideas)/);
    const a = await mcp("cotrack_add", { project: p, kind: "A", title: "Action" });
    assert.doesNotMatch(a.text, /offene Ideen|open ideas/);
    // dropped ideas no longer count
    await mcp("cotrack_update", { project: p, ref: "I1", status: "dropped" });
    await mcp("cotrack_update", { project: p, ref: "I2", status: "dropped" });
    const r16 = await mcp("cotrack_add", { project: p, kind: "I", title: "Idea 16" });
    assert.doesNotMatch(r16.text, /offene Ideen|open ideas/);
  });
  it("instructions and the rules line name when to ask, in both languages", async () => {
    const before = (await api("/settings")).body;
    try {
      for (const language of ["de", "en"]) {
        assert.equal((await api("/settings", { method: "PATCH", body: { language } })).status, 200);
        const text = (await mcpRaw("initialize", { protocolVersion: "2025-06-18" })).instructions;
        assert.match(text, language === "de" ? /Gesundheit, Geld, Streit/ : /health, money, conflict/);
        assert.match(text, language === "de" ? /Anlegen nur, was das Gespräch überdauert/ : /Add only what outlasts the conversation/);
        // D52: the AI cannot know whether a session goes on – a question that holds up work becomes a D at once.
        assert.match(text, language === "de" ? /D, wenn ohne Antwort Arbeit liegen bleibt/ : /a D when work stalls without an answer/);
        const add = (await mcpRaw("tools/list")).tools.find((t) => t.name === "cotrack_add");
        assert.match(add.inputSchema.properties.kind.description, language === "de" ? /ohne deren Antwort Arbeit liegen bleibt/ : /whose missing answer leaves work undone/);
        const { text: status } = await mcp("cotrack_status", { project: p });
        const line = status.split("\n").find((l) => /^(Regeln|Rules):/.test(l));
        assert.match(line, language === "de" ? /Gesundheit, Geld, Streit/ : /health, money, conflict/);
      }
    } finally {
      await api("/settings", { method: "PATCH", body: { language: before.settings?.language ?? before.language ?? null } });
    }
  });
});

describe("cotrack_status carries the working rules (D43, S2)", () => {
  // Chat clients may not pass on the server's instructions; the session start's answer reaches every client.
  let p;
  before(async () => { p = await freshProject("rules"); });
  it("names add, done, dropped, convert and the footer rules in both languages, kept short", async () => {
    const before = (await api("/settings")).body;
    try {
      for (const language of ["de", "en"]) {
        assert.equal((await api("/settings", { method: "PATCH", body: { language } })).status, 200);
        const { text, error } = await mcp("cotrack_status", { project: p });
        assert.equal(error, false, text);
        const line = text.split("\n").find((l) => /^(Regeln|Rules):/.test(l));
        assert.ok(line, `${language}: no rules line in\n${text}`);
        for (const word of ["cotrack_add", "cotrack_update", "\"done\"", "\"dropped\"", "cotrack_convert", "cotrack_footer", "since"]) {
          assert.ok(line.includes(word), `${language}: ${word} missing`);
        }
        assert.ok([...line].length <= 800, `${language}: ${[...line].length} characters`);
        assert.match(line, /Keine A nur zum Löschen eines Branches|No A just to delete a branch/, `${language}: no branch-deletion task`);
        // right after the version number it refers to ("since = this version number")
        const lines = text.split("\n");
        assert.match(lines[lines.indexOf(line) - 1], /^(Stand|Version): \d+/);
      }
    } finally {
      await api("/settings", { method: "PATCH", body: { language: before.settings?.language ?? before.language ?? null } });
    }
  });
});

describe("\"Stand?\" reconciles the session first (A175)", () => {
  let p;
  before(async () => { p = await freshProject("stand"); });
  it("instructions and the rules line send the AI to the full rule at cotrack_footer, in both languages", async () => {
    const before = (await api("/settings")).body;
    try {
      for (const language of ["de", "en"]) {
        assert.equal((await api("/settings", { method: "PATCH", body: { language } })).status, 200);
        const de = language === "de";
        const word = de ? /„Stand\?“[^.]*„Übergabe“[^.]*abgleichen[^.]*cotrack_footer/ : /"Status\?"[^.]*"Handover"[^.]*reconcile[^.]*cotrack_footer/;
        assert.match((await mcpRaw("initialize", { protocolVersion: "2025-06-18" })).instructions, word, `${language}: instructions`);
        assert.match((await mcp("cotrack_status", { project: p })).text.split("\n").find((l) => /^(Regeln|Rules):/.test(l)), word, `${language}: rules`);
        const { description } = (await mcpRaw("tools/list")).tools.find((t) => t.name === "cotrack_footer");
        // what it does itself, what it only suggests, what it never does
        for (const part of de ? ["cotrack_changes", "Selbst: Fehlendes anlegen", "Nur vorschlagen: Ideen", "Nie: Geschlossenes", "gilt"]
          : ["cotrack_changes", "Yourself: add what is missing", "Only suggest: converting ideas", "Never: reopen", "stands"]) {
          assert.ok(description.includes(part), `${language}: "${part}" missing`);
        }
      }
    } finally {
      await api("/settings", { method: "PATCH", body: { language: before.stored.includes("language") ? before.settings.language : null } });
    }
  });
});

describe("hint when a Claude Code item is changed without session (A146)", () => {
  let p;
  before(async () => { p = await freshProject("sesshint"); });
  it("update and convert without session get the hint, with session or a chat item not", async () => {
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Code item", session: S1 })).text);
    assert.match((await mcp("cotrack_update", { project: p, ref, status: "doing" })).text, /ohne session|without session/);
    assert.doesNotMatch((await mcp("cotrack_update", { project: p, ref, status: "open", session: S2 })).text, /ohne session|without session/);
    const plain = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Chat item" })).text);
    assert.doesNotMatch((await mcp("cotrack_update", { project: p, ref: plain, status: "doing" })).text, /ohne session|without session/);
    const idea = refOf((await mcp("cotrack_add", { project: p, kind: "I", title: "Idea", session: S1 })).text);
    assert.match((await mcp("cotrack_convert", { project: p, ref: idea, kind: "A" })).text, /ohne session|without session/);
  });
});

describe("statistics limited to some projects (A132)", () => {
  it("projects=a,b counts only those, without it every project", async () => {
    const a = await freshProject("stats"), b = await freshProject("stats");
    await api(`/projects/${a}/items`, { method: "POST", body: { kind: "A", title: "in a" } });
    await api(`/projects/${b}/items`, { method: "POST", body: { kind: "A", title: "in b" } });
    await api(`/projects/${b}/items`, { method: "POST", body: { kind: "I", title: "also in b" } });
    const only = (await api(`/stats?projects=${a}`)).body;
    assert.equal(only.items_total, 1);
    assert.equal((await api(`/stats?projects=${a},${b}`)).body.items_total, 3);
    assert.ok((await api("/stats")).body.items_total >= 3);
  });
});

describe("undo noted on the event (D33)", () => {
  let p;
  before(async () => { p = await freshProject("undo"); });

  it("undo: true lands in the event data as a note, not as a field; anything but a boolean is refused", async () => {
    const created = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Undo", body: "Alt" } })).body.item;
    const ref = created.ref;
    await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { body: "Neu" } });
    const r = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { body: "Alt", undo: true, expect: { body: "Neu" } } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.item.body, "Alt");
    const [ev, before] = await events(p, ref);
    assert.deepEqual(ev.data, { body: "Alt", undo: { at: created.updated_at, by: "user" } }, "with the stamp it set back");
    assert.equal(before.data.undo, undefined, "an ordinary change carries no note");
    const bad = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { title: "x", undo: "yes" } });
    assert.equal(bad.status, 400);
    assert.equal((await item(p, ref)).title, "Undo");
  });

  const patch = (ref, body, token) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body, token });

  it("an undo of the whole latest change puts back the changed time and author, the event keeps the real time", async () => {
    const created = (await api(`/projects/${p}/items`, { method: "POST", token: AI, body: { kind: "A", title: "Zeit", owner: "user" } })).body.item;
    await patch(created.ref, { status: "done" });
    const it = (await patch(created.ref, { status: "open", undo: true, expect: { status: "done" } })).body.item;
    assert.equal(it.status, "open");
    assert.equal(it.closed_at, null);
    assert.equal(it.updated_at, created.updated_at, "changed time as before the change");
    assert.equal(it.updated_by, "ai", "and its author");
    const [undo] = await events(p, created.ref);
    assert.deepEqual(undo.data.undo, { at: created.updated_at, by: "ai" });
    assert.ok(undo.at > created.updated_at, "the log still has the undo at its own time");
  });

  it("a second edit and undo goes back to the same stamp, not to the time of the first undo", async () => {
    const created = (await api(`/projects/${p}/items`, { method: "POST", token: AI, body: { kind: "A", title: "Zweimal", owner: "user" } })).body.item;
    for (const title of ["Eins", "Zwei"]) {
      await patch(created.ref, { title });
      const it = (await patch(created.ref, { title: "Zweimal", undo: true })).body.item;
      assert.deepEqual([it.updated_at, it.updated_by], [created.updated_at, "ai"], title);
    }
  });

  it("undoing a reopen closes the item again at the time it was closed before", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Wieder zu" } })).body.item.ref;
    const done = (await patch(ref, { status: "done" })).body.item;
    await patch(ref, { status: "open" });
    const it = (await patch(ref, { status: "done", undo: true })).body.item;
    assert.equal(it.closed_at, done.closed_at);
    assert.equal(it.updated_at, done.updated_at);
  });

  it("an undo that leaves part of the latest change, or comes after someone else's change, counts as a change of its own", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Teil", body: "x" } })).body.item.ref;
    const two = (await patch(ref, { title: "Teil 2", body: "y" })).body.item;
    let it = (await patch(ref, { title: "Teil", undo: true })).body.item;
    assert.ok(it.updated_at > two.updated_at, "only the title went back – a change of its own");
    assert.equal((await events(p, ref))[0].data.undo, true, "noted without a stamp");
    const ref2 = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Dazwischen" } })).body.item.ref;
    await patch(ref2, { status: "doing" });
    const ai = (await patch(ref2, { title: "Von der KI" }, AI)).body.item;
    it = (await patch(ref2, { status: "open", undo: true })).body.item;
    assert.ok(it.updated_at > ai.updated_at);
    assert.equal(it.updated_by, "user");
  });
});

describe("statistics and undo (A140)", () => {
  it("an undone completion is not counted as done, an undone reopening keeps the first completion", async () => {
    const p = await freshProject("stundo");
    const add = async (title) => (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title } })).body.item.ref;
    const patch = (ref, body) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body });
    const a = await add("Erledigt und zurück");
    await patch(a, { status: "done" });
    await patch(a, { status: "open", undo: true });
    const b = await add("Wieder geöffnet und zurück");
    await patch(b, { status: "done" });
    await patch(b, { status: "open" });
    await patch(b, { status: "done", undo: true });
    const today = (await api(`/stats?projects=${p}`)).body.days.at(-1);
    assert.deepEqual([today.created, today.done, today.open], [2, 1, 1]);
  });
});

describe("footer short line", () => {
  it("names an item added and finished since the version only under „erledigt“, not under „neu“ as well", async () => {
    const p = await freshProject("delta");
    const old = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Alt" } })).body.item.ref;
    const since = (await api("/version")).body.version;
    const open = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Neu offen" } })).body.item.ref;
    const both = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Neu und fertig" } })).body.item.ref;
    for (const ref of [old, both]) await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { status: "done" } });
    const line = async (q) => (await api(`/projects/${p}/footer?delta=1&lang=de&${q}`)).body.footer;
    assert.equal(await line(`since=${since}`), `neu: ${open} · erledigt: ${old}, ${both}`);
    assert.equal(await line(`since=${encodeURIComponent("2000-01-01T00:00:00Z")}`), `neu: ${open} · erledigt: ${old}, ${both}`, "an ISO time too");
  });
});

describe("text lists: ⏸ only for blockers still open (I23)", () => {
  it("drops done or dropped prerequisites, in this project and in others, like the footer", async () => {
    const p = await freshProject("waits"), o = await freshProject("waits-o");
    const add = async (slug, body) => (await api(`/projects/${slug}/items`, { method: "POST", body })).body.item.ref;
    const done = await add(p, { kind: "D", title: "Erledigt" }), dropped = await add(p, { kind: "D", title: "Verworfen" });
    const open = await add(p, { kind: "D", title: "Offen" });
    const xDone = await add(o, { kind: "A", title: "Fremd erledigt" }), xOpen = await add(o, { kind: "A", title: "Fremd offen" });
    await api(`/projects/${p}/items/${done}`, { method: "PATCH", body: { status: "done" } });
    await api(`/projects/${p}/items/${dropped}`, { method: "PATCH", body: { status: "dropped" } });
    await api(`/projects/${o}/items/${xDone}`, { method: "PATCH", body: { status: "done" } });
    const waiter = await add(p, { kind: "A", title: "Wartet", waiting_on: `${done},${dropped},${open},${o}:${xDone},${o}:${xOpen}` });
    const code = (await api(`/projects/${o}`)).body.project.code || o;
    const want = `⏸${open},${code}:${xOpen}`;
    const lineOf = (text) => text.split("\n").find((l) => l.includes("Wartet"));
    const texts = {
      list: (await api(`/projects/${p}/items?format=text`)).body,
      listAll: (await api(`/projects/${p}/items?format=text&status=all`)).body,
      own: (await api(`/projects/${p}/items?format=text&shared=0`)).body,
      search: (await api(`/projects/${p}/items?format=text&q=Wartet`)).body,
      across: (await api(`/items?format=text&q=Wartet`)).body,
      mcpList: (await mcp("cotrack_list", { project: p })).text,
      mcpStatus: (await mcp("cotrack_status", { project: p })).text.split("\n\n").slice(1).join("\n\n"),
    };
    for (const [name, text] of Object.entries(texts)) {
      const line = lineOf(text);
      assert.ok(line, `${name}: ${text}`);
      assert.ok(line.includes(want) && !/⏸.*⏸/.test(line), `${name}: ${line}`);
    }
    assert.ok(lineOf(texts.list).startsWith(`${waiter} `));
  });
});
