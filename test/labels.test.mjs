// Labels on items (decision D48) and several repositories per project (A168): API and MCP.
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { api, mcp, mcpRaw, freshProject, item, events, refOf } from "./helpers.mjs";

const add = (slug, body) => api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", owner: "ai", ...body } });
const refs = (items) => items.map((i) => i.ref).sort();

describe("labels (D48)", () => {
  let p;
  before(async () => { p = await freshProject("labels"); });

  it("are normalised: lower case, without #, no repeats; at most five, no spaces inside", async () => {
    const r = await add(p, { title: "Scheinwerfer", labels: "#MegaMiner, touch megaminer" });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.item.labels, "megaminer,touch");
    const arr = await add(p, { title: "Array", labels: ["StarWorlds"] });
    assert.equal(arr.body.item.labels, "starworlds");
    assert.equal((await add(p, { title: "Zu viele", labels: "a,b,c,d,e,f" })).status, 400);
    assert.equal((await add(p, { title: "Falsch", labels: "-minus" })).status, 400);
    assert.equal((await add(p, { title: "Zu lang", labels: "x".repeat(31) })).status, 400);
    assert.equal((await add(p, { title: "Umlaut", labels: "größe" })).body.item.labels, "größe");
  });

  it("are replaced by an update, cleared with an empty value, and logged in the item's history", async () => {
    const ref = (await add(p, { title: "Ändern", labels: "touch" })).body.item.ref;
    const up = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { labels: "megaminer, touch" } });
    assert.equal(up.body.item.labels, "megaminer,touch");
    const ev = (await events(p, ref)).find((e) => e.action === "updated");
    assert.equal(ev.data.labels, "megaminer,touch");
    const cleared = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { labels: "" } });
    assert.equal(cleared.body.item.labels, null);
    // undo compares labels like any other field (expect)
    const stale = await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { labels: "x", expect: { labels: "touch" } } });
    assert.equal(stale.status, 409);
  });

  it("filter the list (any of several) and are found by the search; \"#…\" searches the labels only", async () => {
    const q = await freshProject("labelq");
    await add(q, { title: "Erz schmelzen", labels: "megaminer" });
    await add(q, { title: "Zerg-Welle", labels: "starworlds" });
    await add(q, { title: "Allgemein: Spielstände für megaminer" });
    const one = (await api(`/projects/${q}/items?label=megaminer`)).body.items;
    assert.deepEqual(refs(one), ["A1"]);
    const both = (await api(`/projects/${q}/items?label=megaminer,%23StarWorlds`)).body.items;
    assert.deepEqual(refs(both), ["A1", "A2"]);
    const found = (await api(`/projects/${q}/items?q=miner`)).body.items;
    assert.deepEqual(refs(found), ["A1", "A3"], "a label matches a part of the search text too");
    const tagOnly = (await api(`/projects/${q}/items?q=${encodeURIComponent("#miner")}`)).body.items;
    assert.deepEqual(refs(tagOnly), ["A1"]);
    // "_" is no wildcard in a label filter
    await add(q, { title: "Unterstrich", labels: "a_b" });
    await add(q, { title: "Bindestrich", labels: "axb" });
    assert.deepEqual((await api(`/projects/${q}/items?label=a_b`)).body.items.map((i) => i.title), ["Unterstrich"]);
  });

  it("the search finds an item by its whole reference, next to the texts that mention it (A178)", async () => {
    const q = await freshProject("refq");
    for (let i = 1; i <= 11; i++) await add(q, { title: `Punkt ${"x".repeat(i)}`, ...(i === 5 ? { body: "siehe A1" } : {}) });
    assert.deepEqual(refs((await api(`/projects/${q}/items?q=a1`)).body.items), ["A1", "A5"], "A1, not A10 and A11");
    assert.deepEqual(refs((await api(`/projects/${q}/items?q=A11`)).body.items), ["A11"]);
    assert.deepEqual(refs((await api(`/projects/${q}/items?q=A1&kind=D`)).body.items), [], "the other filters still hold");
  });

  it("are listed per project with counts, renamed, merged and removed on every item", async () => {
    const q = await freshProject("labelren");
    await add(q, { title: "Eins", labels: "mega-miner" });
    await add(q, { title: "Zwei", labels: "megaminer, touch" });
    const done = (await add(q, { title: "Drei", labels: "megaminer", status: "done" })).body.item.ref;
    let { labels } = (await api(`/projects/${q}/labels`)).body;
    assert.deepEqual(labels, [
      { label: "megaminer", open: 1, total: 2 },
      { label: "mega-miner", open: 1, total: 1 },
      { label: "touch", open: 1, total: 1 },
    ]);
    // merge: mega-miner → megaminer
    const merged = await api(`/projects/${q}/labels/mega-miner`, { method: "PATCH", body: { to: "MegaMiner" } });
    assert.equal(merged.status, 200, JSON.stringify(merged.body));
    assert.deepEqual(merged.body, { from: "mega-miner", to: "megaminer", items: ["A1"] });
    assert.equal((await item(q, "A1")).labels, "megaminer");
    // rename on a closed item too, and the two labels of one item stay unique
    await api(`/projects/${q}/labels/touch`, { method: "PATCH", body: { to: "megaminer" } });
    assert.equal((await item(q, "A2")).labels, "megaminer");
    await api(`/projects/${q}/labels/megaminer`, { method: "PATCH", body: { to: "spiel" } });
    assert.equal((await item(q, done)).labels, "spiel");
    // remove everywhere
    const gone = await api(`/projects/${q}/labels/spiel`, { method: "PATCH", body: { to: "" } });
    assert.deepEqual(gone.body.items, ["A1", "A2", "A3"]);
    ({ labels } = (await api(`/projects/${q}/labels`)).body);
    assert.deepEqual(labels, []);
  });

  it("travel with a conversion and show in the text list; the footer filters by label", async () => {
    const q = await freshProject("labelconv");
    const idea = (await api(`/projects/${q}/items`, { method: "POST", body: { kind: "I", title: "Idee", labels: "starworlds" } })).body.item;
    const conv = await api(`/projects/${q}/items/${idea.ref}/convert`, { method: "POST", body: { kind: "A", owner: "ai" } });
    assert.equal(conv.body.to.labels, "starworlds");
    await add(q, { title: "Anderes Spiel", short: "Anderes", labels: "megaminer" });
    const text = (await api(`/projects/${q}/items?format=text`)).body;
    assert.match(text, /A1 Idee #starworlds/);
    const filtered = (await api(`/projects/${q}/items?format=text&label=starworlds`)).body;
    assert.doesNotMatch(filtered, /#starworlds/, "the label filtered by is not repeated on every line");
    assert.doesNotMatch(filtered, /Anderes Spiel/);
    const footer = (await api(`/projects/${q}/footer?format=text&label=megaminer`)).body;
    assert.match(footer, /A2 Anderes/);
    assert.doesNotMatch(footer, /A1/);
  });
});

describe("labels over MCP (D48)", () => {
  let p;
  before(async () => { p = await freshProject("labelmcp"); });

  it("cotrack_add sets labels; a new label similar to an existing one gets a note", async () => {
    const first = await mcp("cotrack_add", { project: p, kind: "A", owner: "ai", title: "Erster", labels: "megaminer" });
    assert.equal(first.error, false, first.text);
    assert.doesNotMatch(first.text, /Hinweis: Label|Note: the label/, "the first label of a project is always new");
    const similar = await mcp("cotrack_add", { project: p, kind: "A", owner: "ai", title: "Zweiter", labels: "mega-miner" });
    assert.match(similar.text, /„mega-miner“ ist neu im Projekt und ähnelt „megaminer“|"mega-miner" is new in this project and resembles "megaminer"/);
    const other = await mcp("cotrack_update", { project: p, ref: refOf(similar.text), labels: "starworlds" });
    assert.match(other.text, /„starworlds“ ist neu im Projekt \(vorhanden: [^)]*megaminer|"starworlds" is new in this project \(existing: [^)]*megaminer/);
    const known = await mcp("cotrack_add", { project: p, kind: "I", title: "Dritter", labels: "starworlds" });
    assert.doesNotMatch(known.text, /Hinweis: Label|Note: the label/);
  });

  it("cotrack_status lists the labels and filters by one; cotrack_list and cotrack_footer take label", async () => {
    const status = await mcp("cotrack_status", { project: p });
    assert.match(status.text, /^Labels: starworlds 2 · megaminer 1 \((Zahl = offen|number = open)/m);
    assert.match(status.text, /A1 Erster #megaminer/);
    const only = await mcp("cotrack_status", { project: p, label: "megaminer" });
    assert.match(only.text, /(Gefiltert nach Label|Filtered by label): megaminer/);
    assert.match(only.text, /A1 Erster/);
    assert.doesNotMatch(only.text, /A2 Zweiter/);
    // the rules line stays right after the version number
    const lines = only.text.split("\n");
    assert.match(lines[lines.findIndex((l) => /^(Regeln|Rules):/.test(l)) - 1], /^(Stand|Version): \d+/);
    const list = await mcp("cotrack_list", { project: p, status: "all", label: "starworlds" });
    assert.match(list.text, /A2 Zweiter/);
    assert.match(list.text, /I1 Dritter/);
    assert.doesNotMatch(list.text, /A1 Erster/);
    const footer = await mcp("cotrack_footer", { project: p, label: "megaminer" });
    assert.match(footer.text, /A1/);
    assert.doesNotMatch(footer.text, /A2/);
    const got = await mcp("cotrack_get", { project: p, ref: "A1" });
    assert.match(got.text, /^Labels: megaminer$/m);
  });

  it("cotrack_labels lists the labels and renames or removes one", async () => {
    const list = await mcp("cotrack_labels", { project: p });
    assert.match(list.text, /starworlds: 2 (offen|open), 2 (insgesamt|in all)/);
    const ren = await mcp("cotrack_labels", { project: p, from: "starworlds", to: "megaminer" });
    assert.equal(ren.error, false, ren.text);
    assert.match(ren.text, /starworlds.*megaminer.*A2, I1/);
    assert.equal((await item(p, "I1")).labels, "megaminer");
    const del = await mcp("cotrack_labels", { project: p, from: "megaminer", to: "" });
    assert.match(del.text, /(entfernt|removed)/);
    assert.match((await mcp("cotrack_labels", { project: p })).text, /keine Labels|no labels/);
  });
});

describe("label, project of its own or also_in (D50)", () => {
  it("the rule of thumb stands where the AI decides, in both languages", async () => {
    const before0 = (await api("/settings")).body;
    try {
      for (const language of ["de", "en"]) {
        await api("/settings", { method: "PATCH", body: { language } });
        const tools = Object.fromEntries((await mcpRaw("tools/list")).tools.map((t) => [t.name, t]));
        const de = language === "de";
        for (const name of ["cotrack_add", "cotrack_update"]) {
          const { labels, also_in } = tools[name].inputSchema.properties;
          assert.match(labels.description, de ? /Teilbereich innerhalb des Projektziels.*eigenes Projekt/ : /part within the project's goal.*project of its own/, `${language} ${name}`);
          assert.match(also_in.description, de ? /nicht für bloß verwandte Themen/ : /not for merely related topics/, `${language} ${name}`);
        }
        assert.match(tools.cotrack_project_create.description, de ? /Faustregel: eigenes Projekt/ : /Rule of thumb: a project of its own/);
      }
    } finally {
      await api("/settings", { method: "PATCH", body: { language: before0.stored.includes("language") ? before0.settings.language : null } });
    }
  });
});

describe("several repositories per project (A168)", () => {
  it("are stored as a list and each one finds the project", async () => {
    const p = await freshProject("repos", { repo: "IlianP/MegaMiner, ilianp/StarWorlds\nIlianP/megaminer" });
    const project = (await api(`/projects/${p}`)).body.project;
    assert.equal(project.repo, "IlianP/MegaMiner, ilianp/StarWorlds", "repeats (any case) are dropped");
    for (const repo of ["ilianp/starworlds", "IlianP/MegaMiner"]) {
      const r = await mcp("cotrack_projects", { repo });
      assert.match(r.text, new RegExp(`^${p} `), `${repo}: ${r.text}`);
    }
    assert.equal((await api(`/projects/${p}`, { method: "PATCH", body: { repo: "kein repo" } })).status, 400);
    // no fixed number: a collection such as "Games" keeps growing
    const many = Array.from({ length: 30 }, (_, i) => `IlianP/Game${i + 1}`);
    const big = await api(`/projects/${p}`, { method: "PATCH", body: { repo: many.join(", ") } });
    assert.equal(big.status, 200);
    assert.equal(big.body.project.repo, many.join(", "));
    const up = await api(`/projects/${p}`, { method: "PATCH", body: { repo: "IlianP/SumFuse" } });
    assert.equal(up.body.project.repo, "IlianP/SumFuse");
  });
});
