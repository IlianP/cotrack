// Migrations on a database that is in use (A89): 0015 builds the items table anew because SQLite cannot change a CHECK constraint.
// A demo database as it looks in practice – demo projects, a copied project, its snapshot tables (demo_snap_*) – is filled with
// the schema of 0014; the new worker must run on it as it is, the migrations must keep every row, and the nightly reset of the demo
// worker (resetDemo) must work afterwards. Uses [env.demo] with a temporary local database; nothing remote is touched.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, readdirSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDemo } from "../demo/data.mjs";
import { contentAll } from "../demo/data.en.mjs";
import { newToken, startWorker } from "./server.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(root, "node_modules", ".bin", process.platform === "win32" ? "wrangler.cmd" : "wrangler");
const OLD = 14; // the last migration before the items table is built anew
const COPIED = "copied-project";
const USER = newToken("demo-user"), AI = newToken("demo-ai"); // of its own: run.mjs has a worker running as well

const dir = mkdtempSync(join(tmpdir(), "cotrack-migration-"));
const app = join(dir, "app"), state = join(dir, "state"), migrations = join(app, "migrations");
const env = { ...process.env, CI: "1" };
const run = (...args) => execFileSync(wrangler, args, { cwd: app, env, stdio: "pipe", maxBuffer: 64e6 }).toString();
const apply = () => run("d1", "migrations", "apply", "cotrack-demo-db", "--local", "--persist-to", state);
const lit = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
function exec(sql) {
  const file = join(dir, "run.sql");
  writeFileSync(file, sql);
  return run("d1", "execute", "cotrack-demo-db", "--local", "--persist-to", state, "--file", file);
}
function query(sql) {
  const out = run("d1", "execute", "cotrack-demo-db", "--local", "--persist-to", state, "--json", "--command", sql);
  return JSON.parse(out.slice(out.indexOf("[")))[0].results;
}
// Everything the database holds: each table's rows with their rowid, and the schema of tables, indexes and triggers.
function dump() {
  const schema = query("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE '_cf_%' AND name NOT LIKE 'sqlite_%' AND name != 'd1_migrations' ORDER BY type, name");
  const rows = {};
  for (const t of schema.filter((x) => x.type === "table").map((x) => x.name)) rows[t] = query(`SELECT rowid AS _rowid, * FROM ${t} ORDER BY rowid`);
  return { schema, rows };
}

// The demo worker on this database. Returns { call, stop }.
async function serve() {
  const worker = await startWorker(wrangler, ["--env", "demo", "--persist-to", state, "--test-scheduled"], { cwd: root, env, user: USER, ai: AI });
  try { await worker.ready(); } catch (err) { await worker.stop(); throw err; }
  const { base, stop } = worker;
  return {
    base, stop,
    async call(path, { method = "GET", body, token = USER } = {}) {
      const res = await fetch(base + path, { method, headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined });
      const text = await res.text();
      try { return { status: res.status, body: JSON.parse(text) }; } catch { return { status: res.status, body: text }; }
    },
  };
}

describe("migrations on a database in use (A89)", () => {
  let all;
  before(() => {
    mkdirSync(migrations, { recursive: true });
    const id = /\[\[env\.demo\.d1_databases\]\][\s\S]*?database_id = "([^"]+)"/.exec(readFileSync(join(root, "wrangler.toml"), "utf8"))[1];
    writeFileSync(join(app, "wrangler.toml"), `name = "cotrack-demo"\ncompatibility_date = "2025-10-01"\n[[d1_databases]]\nbinding = "DB"\n` +
      `database_name = "cotrack-demo-db"\ndatabase_id = "${id}"\nmigrations_dir = "migrations"\n`);
    all = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort();
    for (const f of all.filter((x) => Number(x.slice(0, 4)) <= OLD)) copyFileSync(join(root, "migrations", f), join(migrations, f));
    apply();

    // The demo projects as they were stored before: no review status and none of the columns that came later.
    const cols = new Set(query("SELECT name FROM pragma_table_info('items')").map((c) => c.name));
    const d = buildDemo(Date.now(), contentAll);
    const insert = (table, row) => `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(lit).join(", ")});`;
    const old = (i) => ({ ...Object.fromEntries(Object.entries(i).filter(([c]) => cols.has(c))), status: i.status === "review" ? "doing" : i.status });
    // … and a copied project with what the demo content does not have: session links, a retired category, awkward texts,
    // gaps in the rows (deleted items), a free-text owner.
    const t = "2026-11-20T10:00:00.000Z";
    const item = (kind, seq, more) => ({ id: `${COPIED}-${kind}${seq}`, project_slug: COPIED, kind, seq, title: `${kind}${seq}`, status: "open",
      created_by: "user", updated_by: "ai", created_at: t, updated_at: t, ...more });
    const copied = [
      item("A", 1, { title: "O'Neill; -- \"quoted\" 🧵", body: "Zeile 1\nZeile 2\n- [x] fertig\n", short: "ß", labels: "vor-ort,ümlaut", due: "2027-02-28" }),
      item("A", 2, { status: "blocked", waiting_on: "D1,website:A4", also_in: "website", effort: "XL", benefit: "low", sized_by: "user", owner: "Maria" }),
      item("A", 3, { status: "done", closed_at: t, first_session: "https://claude.ai/code/session_a", last_session: "https://claude.ai/code/session_b", source: "a\nb\nc" }),
      item("D", 1, { status: "dropped", closed_at: t, body: "x".repeat(20000) }),
      item("I", 1, { status: "done", closed_at: t, converted_to: "A1" }),
      item("T", 7, { status: "doing" }),
      item("W", 1, {}),
    ];
    exec([
      "CREATE TABLE demo_instance (note TEXT NOT NULL);",
      ...d.projects.map((r) => insert("projects", r)),
      insert("projects", { slug: COPIED, name: "Copied", repo: "a/b", archived: 0, created_at: t, updated_at: t, code: "CP" }),
      ...d.counters.map((r) => insert("counters", r)), insert("counters", { project_slug: COPIED, kind: "A", last_seq: 9 }),
      ...d.items.map((r) => insert("items", old(r))), ...copied.map((r) => insert("items", r)),
      `DELETE FROM items WHERE project_slug = '${COPIED}' AND kind = 'W';`,
      ...d.events.map((r) => insert("events", r)),
      insert("events", { project_slug: COPIED, item_ref: "W1", action: "deleted", actor: "user", data: JSON.stringify({ kind: "W", seq: 1, title: "W1", status: "open", created_by: "user", created_at: t }), at: t }),
      insert("settings", { key: "footer_layout", value: "single", updated_at: t, updated_by: "user" }),
      // the snapshot as ensureSnapshot takes it: a plain copy, made with the columns of that time
      `CREATE TABLE demo_snap_projects AS SELECT * FROM projects WHERE slug = '${COPIED}';`,
      ...["items", "counters", "events"].map((x) => `CREATE TABLE demo_snap_${x} AS SELECT * FROM ${x} WHERE project_slug = '${COPIED}';`),
    ].join("\n"));
  });
  after(() => { rmSync(dir, { recursive: true, force: true }); });

  it("the new worker runs before the migration: everything as before, only the review pile says what is missing", async () => {
    const w = await serve();
    try {
      const path = `/api/projects/${COPIED}/items`;
      const open = await w.call(path);
      assert.equal(open.status, 200);
      assert.deepEqual(open.body.items.map((i) => i.ref).sort(), ["A1", "A2", "T7"]);
      assert.match((await w.call(`/api/projects/${COPIED}/footer?format=text`)).body, /A1/);
      const a = await w.call(path, { method: "POST", body: { kind: "A", title: "Neu", owner: "ai" } });
      assert.equal(a.status, 201, JSON.stringify(a.body));
      const at = `${path}/${a.body.item.ref}`;
      for (const status of ["doing", "done", "open"]) assert.equal((await w.call(at, { method: "PATCH", body: { status, review_note: "" } })).status, 200, status);
      const rev = await w.call(at, { method: "PATCH", body: { status: "review", review_note: "Ansehen" } });
      assert.deepEqual([rev.status, rev.body.error], [503, "review_unavailable"]);
      assert.equal((await w.call(path, { method: "POST", body: { kind: "A", title: "x", status: "review" } })).status, 503);
      assert.equal((await w.call(at)).body.item.status, "open", "nothing half saved");
      // warnings (0016): as before, without signs; only a measure or an outcome needs the migration
      const risk = await w.call(path, { method: "POST", body: { kind: "W", title: "Risiko" } });
      assert.equal(risk.body.item?.status, "open", JSON.stringify(risk.body));
      const ref = risk.body.item.ref;
      assert.equal((await w.call(path)).body.items.find((i) => i.ref === ref).measures, undefined);
      assert.match((await w.call(`/api/projects/${COPIED}/footer?format=text&lang=de`)).body, new RegExp(`⚠️ .*${ref} Risiko`));
      assert.equal((await w.call(at, { method: "PATCH", body: { mitigates: ref } })).body.error, "warnings_unavailable");
      assert.equal((await w.call(`${path}/${ref}`, { method: "PATCH", body: { resolution: "mitigated" } })).body.error, "warnings_unavailable");
      const done = await w.call(`${path}/${ref}`, { method: "PATCH", body: { status: "done" } });
      assert.equal(done.body.item?.status, "done", JSON.stringify(done.body));
      assert.equal((await w.call(`${path}/${ref}`, { method: "PATCH", body: { status: "open" } })).body.item?.status, "open");
      const conv = await w.call(`${path}/${ref}/convert`, { method: "POST", body: { kind: "A" } });
      assert.equal(conv.body.from?.status, "done", JSON.stringify(conv.body));
      // decisions (0017): decided, reopened and listed as before; only an outcome needs the migration
      const dec = (await w.call(path, { method: "POST", body: { kind: "D", title: "Wahl", seq: 5 } })).body.item; // (its counter is not in the copied data)
      const d1 = `${path}/${dec.ref}`;
      const noLog = await w.call(d1, { method: "PATCH", body: { status: "done", decided_by: "user" } });
      assert.deepEqual([noLog.status, noLog.body.error], [503, "decisions_unavailable"]);
      assert.equal((await w.call(path, { method: "POST", body: { kind: "D", title: "x", decided_by: "user" } })).body.error, "decisions_unavailable");
      for (const status of ["done", "open", "done"]) assert.equal((await w.call(d1, { method: "PATCH", body: { status } })).body.item?.status, status);
      assert.ok((await w.call(`${path}?status=open&pile=1`)).body.items.length > 2);
      assert.deepEqual((await w.call(`${path}?status=all&q=wahl`)).body.items.map((i) => i.ref), [dec.ref], "the search, without the outcomes");
      assert.match((await w.call(`/api/projects/${COPIED}/decisions.md?lang=de`)).body, new RegExp(`## ${dec.ref} Wahl`));
      assert.match((await w.call(`/api/projects/${COPIED}/footer?format=text&lang=de&layout=changes&since=0`)).body, /Als Nächstes für dich|Nichts offen/);
      assert.equal((await w.call(at, { method: "DELETE" })).status, 200);
      assert.equal((await w.call(at + "/restore", { method: "POST" })).status, 201);
    } finally { await w.stop(); }
  });

  it("the migrations keep every row, its rowid, the indexes, triggers and all other tables", () => {
    const was = dump();
    for (const f of all.filter((x) => Number(x.slice(0, 4)) > OLD)) copyFileSync(join(root, "migrations", f), join(migrations, f));
    apply();
    const is = dump();
    assert.ok(was.rows.items.length > 80 && was.rows.events.length > 200, "a filled database");
    const known = Object.keys(was.rows.items[0]);
    assert.deepEqual(is.rows.items.map((r) => Object.fromEntries(known.map((c) => [c, r[c]]))), was.rows.items);
    const added = Object.keys(is.rows.items[0]).filter((c) => !known.includes(c));
    for (const c of ["review_note", "mitigates", "resolution", "result", "rationale", "decided_by", "confirmed_by"]) assert.ok(added.includes(c), c);
    assert.ok(is.rows.items.every((r) => added.every((c) => r[c] === null)), "new columns are empty");
    for (const t of Object.keys(was.rows)) if (t !== "items") assert.deepEqual(is.rows[t], was.rows[t], t);
    const others = (d) => d.schema.filter((x) => !(x.type === "table" && x.name === "items"));
    assert.deepEqual(others(is), others(was), "indexes, triggers and other tables");
    assert.deepEqual(query("PRAGMA foreign_key_check"), []);
    // the rules of the table still hold, with the new status among the allowed ones
    const add = (id, seq, status) => exec(`INSERT INTO items (id, project_slug, kind, seq, title, status, created_by, updated_by, created_at, updated_at)
      VALUES ('${id}', '${COPIED}', 'A', ${seq}, 'x', '${status}', 'ai', 'ai', '', '');`);
    add("m1", 101, "review");
    assert.throws(() => add("m2", 102, "nonsense"), "unknown status");
    assert.throws(() => add("m3", 101, "open"), "a reference only once");
    exec("DELETE FROM items WHERE id = 'm1';");
  });

  it("the way back in docs/dev/review.md opens what is in review and keeps the note in the description", () => {
    const sql = /```sql\n([\s\S]*?)```/.exec(readFileSync(join(root, "docs/dev/review.md"), "utf8"))[1];
    const plain = (t) => t.replace(/^\s*(--)?\s*/gm, "").trim();
    assert.ok(plain(readFileSync(join(root, "migrations/0015_review.sql"), "utf8")).includes(plain(sql)), "the same statements in the migration");
    const add = (n, body) => `INSERT INTO items (id, project_slug, kind, seq, title, body, status, review_note, created_by, updated_by, created_at, updated_at)
      VALUES ('b${n}', '${COPIED}', 'A', ${200 + n}, 'x', ${lit(body)}, 'review', ${n === 3 ? "NULL" : "'Ansehen'"}, 'ai', 'ai', '', '');`;
    exec(add(1, "Text") + add(2, null) + add(3, "Ohne") + sql);
    assert.deepEqual(query("SELECT id, status, body, review_note FROM items WHERE id IN ('b1', 'b2', 'b3') ORDER BY id"), [
      { id: "b1", status: "open", body: "Text\nPrüfhinweis: Ansehen", review_note: null },
      { id: "b2", status: "open", body: "Prüfhinweis: Ansehen", review_note: null },
      { id: "b3", status: "open", body: "Ohne", review_note: null },
    ]);
    exec("DELETE FROM items WHERE id IN ('b1', 'b2', 'b3');");
  });

  it("the way back in docs/dev/decisions.md lists what is provisional and copies outcome and rationale into the description, once", () => {
    const [list, copy] = /```sql\n([\s\S]*?)```/.exec(readFileSync(join(root, "docs/dev/decisions.md"), "utf8"))[1].split(";").map((x) => x.trim());
    const add = (n, body, { by = null, yes = null, why = null, result = "Zwei", status = "done" }) => `INSERT INTO items (id, project_slug, kind, seq, title, body, status,
      result, rationale, decided_by, confirmed_by, created_by, updated_by, created_at, updated_at) VALUES ('d${n}', '${COPIED}', 'D', ${300 + n}, 'x', ${lit(body)}, '${status}',
      ${lit(result)}, ${lit(why)}, ${lit(by)}, ${lit(yes)}, 'ai', 'ai', '', '');`;
    exec(add(1, "a) Eins\nb) Zwei\n", { by: "user", why: "Weil" }) + add(2, null, { by: "ai" }) + add(3, "", { by: "ai", yes: "user", why: "Weil" })
      + add(4, "Text", { status: "open" }) + add(5, "Text", { by: "ai", result: null }));
    assert.deepEqual(query(list).map((r) => r.ref), ["D302", "D305"]);
    const bodies = () => query("SELECT body FROM items WHERE id IN ('d1', 'd2', 'd3', 'd4', 'd5') ORDER BY id").map((r) => r.body);
    const want = ["a) Eins\nb) Zwei\n\nEntschieden: Zwei\nBegründung: Weil", "Entschieden: Zwei\nEntschieden von der KI, nicht bestätigt",
      "Entschieden: Zwei\nBegründung: Weil\nEntschieden von der KI", "Text", "Text"];
    exec(copy + ";");
    assert.deepEqual(bodies(), want);
    exec(copy + ";");
    assert.deepEqual(bodies(), want, "the second time changes nothing");
    exec("DELETE FROM items WHERE id IN ('d1', 'd2', 'd3', 'd4', 'd5');");
  });

  it("the nightly reset works on it: demo projects with their review pile, the copied project from its older snapshot", async () => {
    const snap = query("SELECT * FROM demo_snap_items ORDER BY rowid");
    const w = await serve();
    try {
      await w.call(`/api/projects/${COPIED}/items/A1`, { method: "PATCH", token: null, body: { title: "Von einem Gast geändert" } });
      const res = await fetch(w.base + "/__scheduled?cron=41+2+*+*+*");
      assert.equal(res.status, 200, await res.text());
      let items = [];
      for (let i = 0; i < 40 && !items.length; i++) {
        items = (await w.call("/api/items?status=review", { token: null })).body.items;
        if (!items.length) await new Promise((r) => setTimeout(r, 250));
      }
      assert.ok(items.some((i) => i.project_slug === "website") && items.some((i) => i.project_slug === "en-website"), "review items in both languages");
      assert.ok(items.every((i) => i.review_note && i.owner === "ai"));
      const copied = (await w.call(`/api/projects/${COPIED}/items?status=all&shared=0`)).body.items;
      const known = Object.keys(snap[0]);
      const plain = (list) => list.map((r) => Object.fromEntries(known.map((c) => [c, r[c]]))).sort((a, b) => a.id.localeCompare(b.id));
      assert.deepEqual(plain(copied), plain(snap));
      // a guest tries it: fine, and back
      const it1 = items.find((i) => i.project_slug === "website");
      const path = `/api/projects/website/items/${it1.ref}`;
      assert.equal((await w.call(path, { method: "PATCH", token: null, body: { status: "done" } })).body.item?.status, "done");
      const back = await w.call(path, { method: "PATCH", token: null, body: { status: "review", undo: true } });
      assert.deepEqual([back.body.item?.status, back.body.item?.review_note], ["review", it1.review_note]);
    } finally { await w.stop(); }
  });
});
