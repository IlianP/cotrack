// The footer layout "changes" (D38): what this session changed and the next steps, with links; the other layouts stay as they are.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, mcp, mcpRaw, freshProject, refOf, oauthConnect, AI, BASE } from "./helpers.mjs";

const patch = (p, ref, body, token) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body, ...(token ? { token } : {}) });
const add = async (p, body, token) => (await api(`/projects/${p}/items`, { method: "POST", body, ...(token ? { token } : {}) })).body.item;
const footer = async (p, q = "") => (await api(`/projects/${p}/footer?lang=de&layout=changes${q}`)).body.footer;
const version = async () => (await api("/version")).body.version;
const S1 = "https://claude.ai/code/session_eins", S2 = "https://claude.ai/code/session_zwei";
const L = (p, it, label = it.short || it.title) => `[${it.ref} ${label}](${BASE}/#${p}/${it.ref})`;

describe("footer: changes and next step (D38)", () => {
  it("next steps: at most three, in the order of Next, without what waits, is the AI's or is up for review", async () => {
    const p = await freshProject("footnext");
    const a = await add(p, { kind: "A", title: "Groß und unwichtig", short: "Groß", owner: "user", effort: "XL", benefit: "low" });
    const b = await add(p, { kind: "A", title: "Klein und wichtig", short: "Klein", owner: "user", effort: "XS", benefit: "high" });
    const c = await add(p, { kind: "A", title: "Schon angefangen", short: "Angefangen", owner: "user", status: "doing" });
    const d = await add(p, { kind: "D", title: "Name wählen", short: "Name" });
    const e = await add(p, { kind: "A", title: "Logo", owner: "user", waiting_on: d.ref });
    await add(p, { kind: "A", title: "Der KI", owner: "ai" });
    await add(p, { kind: "I", title: "Idee" });
    assert.equal(await footer(p), `Als Nächstes für dich: ${L(p, c)} · ${L(p, b)} · ${L(p, d)} ([+1](${BASE}/#${p}/next))`);
    await patch(p, d.ref, { status: "done" });
    assert.ok(!(await footer(p)).includes(a.ref + " Groß"), "the rest is only counted");
    assert.match(await footer(p), new RegExp(`${e.ref} Logo`), "no longer held up");
    const soon = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    await patch(p, a.ref, { due: soon });
    assert.match(await footer(p), new RegExp(`${c.ref} Angefangen\\]\\([^)]*\\) · \\[${a.ref} Groß`), "due soon comes right after what is in progress");
  });

  it("names this session's changes, counts those of other sessions, leaves out the human's own", async () => {
    const p = await freshProject("footown");
    const [a, b, c, d, e] = await Promise.all(["Eins", "Zwei", "Drei", "Vier", "Fünf"].map((title) => add(p, { kind: "A", title, owner: "ai" })));
    const since = await version();
    const q = `&since=${since}&delta=1&session=${encodeURIComponent(S1)}`;
    assert.equal(await footer(p, q), "", "nothing changed");
    await patch(p, a.ref, { status: "done", session: S1 }, AI);
    await patch(p, b.ref, { title: "Zwei neu", session: S1 }, AI);
    await patch(p, c.ref, { status: "done", session: S2 }, AI);
    await patch(p, d.ref, { body: "x", session: S2 }, AI);
    await patch(p, e.ref, { short: "Mensch" });
    const line = await footer(p, q);
    assert.equal(line, `erledigt: ${L(p, a)} · geändert: ${L(p, b, "Zwei neu")} · [2 aus anderen Sessions](${BASE}/#/home)`);
    // seen from the other session it is the other way round
    assert.match(await footer(p, `&since=${since}&delta=1&session=${encodeURIComponent(S2)}`), new RegExp(`^erledigt: \\[${c.ref} Drei.* · \\[2 aus anderen Sessions`));
    // without a session nothing can be told apart: better too much than hiding the AI's own work
    assert.match(await footer(p, `&since=${since}&delta=1`), new RegExp(`${a.ref} Eins.*${c.ref} Drei`));
    const en = (await api(`/projects/${p}/footer?lang=en&layout=changes${q}`)).body.footer;
    assert.match(en, /^done: .* · changed: .* · \[2 from other sessions\]/);
    // an ISO time works as well
    assert.match(await footer(p, `&since=${new Date(Date.now() - 60000).toISOString()}&delta=1&session=${encodeURIComponent(S1)}`), new RegExp(`${a.ref} Eins`));
  });

  it("each item once in its latest state, an accepted idea by what it became, the latest five by name", async () => {
    const p = await freshProject("footlate");
    const idea = await add(p, { kind: "I", title: "Export" });
    const since = await version();
    const q = `&since=${since}&delta=1`;
    const x = await add(p, { kind: "A", title: "Neu und fertig", owner: "ai" }, AI);
    await patch(p, x.ref, { status: "done" }, AI);
    const conv = (await api(`/projects/${p}/items/${idea.ref}/convert`, { method: "POST", token: AI, body: { kind: "A", owner: "ai" } })).body.to;
    assert.equal(await footer(p, q), `neu: ${L(p, conv)} · erledigt: ${L(p, x)}`);
    await patch(p, conv.ref, { status: "review", review_note: "Ansehen" }, AI);
    assert.equal(await footer(p, q), `zur Abnahme: ${L(p, conv)} · erledigt: ${L(p, x)}`, "no second line for what was just named");
    const more = [];
    for (let n = 1; n <= 5; n++) more.push(await add(p, { kind: "A", title: `Teil ${n}`, owner: "ai" }, AI));
    const line = (await footer(p, q)).split("\n");
    assert.equal(line[0], `neu: ${more.map((i) => L(p, i)).join(", ")} · +2 weitere`);
    assert.equal(line[1], `☑ Zur Abnahme: ${L(p, conv)}`);
    await patch(p, x.ref, { status: "open" });
    await patch(p, x.ref, { status: "dropped" }, AI);
    assert.match(await footer(p, q), new RegExp(`verworfen: \\[${x.ref} `));
  });

  it("the review pile has a line of its own: one by name, several as a number that leads there", async () => {
    const p = await freshProject("footrev");
    const a = await add(p, { kind: "A", title: "Board", owner: "ai", status: "review", review_note: "Ansehen" }, AI);
    assert.equal(await footer(p), `☑ Zur Abnahme: ${L(p, a)}`);
    await add(p, { kind: "A", title: "Export", owner: "ai", status: "review", review_note: "Ansehen" }, AI);
    assert.equal(await footer(p), `☑ Zur Abnahme: [2 Punkte](${BASE}/#${p}/review)`);
  });

  it("nothing for the human says so and leads to the board; brackets in a label cannot end the link", async () => {
    const p = await freshProject("footnone");
    await add(p, { kind: "A", title: "Der KI", owner: "ai" });
    assert.equal(await footer(p), `Nichts offen für dich · [Board](${BASE}/#${p})`);
    const x = await add(p, { kind: "A", title: "t", short: "a](https://x.example) [b\\", owner: "user" });
    assert.equal(await footer(p), `Als Nächstes für dich: [${x.ref} a)(https://x.example) (b/](${BASE}/#${p}/${x.ref})`);
    await patch(p, x.ref, { short: "zwei\nZeilen" });
    assert.equal(await footer(p), `Als Nächstes für dich: [${x.ref} zwei Zeilen](${BASE}/#${p}/${x.ref})`);
  });

  it("several projects share the lines, with their codes; a label narrows them down", async () => {
    const [one, two] = ["QX", "QY"].map((c) => c + Math.random().toString(36).slice(2, 4).toUpperCase());
    const p = await freshProject("footone", { code: one }), q = await freshProject("foottwo", { code: two });
    const a = await add(p, { kind: "A", title: "Hier", owner: "user", labels: "web", also_in: two });
    const b = await add(q, { kind: "D", title: "Dort" });
    const line = (await api(`/footer?projects=${p},${q}&lang=de&layout=changes`)).body.footer;
    assert.equal(line, `Als Nächstes für dich: [${two}:${b.ref} Dort](${BASE}/#${q}/${b.ref}) · [${one}:${a.ref} Hier](${BASE}/#${p}/${a.ref})`);
    assert.equal(await footer(q, "&label=web"), `Als Nächstes für dich: [${one}:${a.ref} Hier](${BASE}/#${p}/${a.ref})`, "shown there as well, with its own project's code");
  });
});

describe("footer: changes and next step over MCP and as a setting (D38)", () => {
  let p, before0;
  before(async () => { p = await freshProject("footmcp"); before0 = (await api("/settings")).body; });
  after(async () => {
    const keep = (k) => (before0.stored.includes(k) ? before0.settings[k] : null);
    await api("/settings", { method: "PATCH", body: { footer_layout: keep("footer_layout"), language: keep("language") } });
  });

  it("the default stays one line per group; once chosen, cotrack_footer and cotrack_status use the new layout", async () => {
    assert.equal(before0.defaults.footer_layout, "multi");
    const d = await add(p, { kind: "D", title: "Name wählen" });
    assert.match((await mcp("cotrack_footer", { project: p })).text, new RegExp(`^👤 \\[${d.ref}\\]\\(${BASE}/#${p}/${d.ref}\\) Name wählen$`));
    assert.equal((await api("/settings", { method: "PATCH", body: { footer_layout: "quatsch" } })).status, 400);
    assert.equal((await api("/settings", { method: "PATCH", body: { footer_layout: "changes", language: "de" } })).body.settings.footer_layout, "changes");
    const next = `Als Nächstes für dich: ${L(p, d)}`;
    const status = (await mcp("cotrack_status", { project: p })).text;
    assert.ok(status.includes(`Fußzeile: ${next}\n`), status);
    const since = /Stand: (\d+)/.exec(status)[1];
    assert.equal((await mcp("cotrack_footer", { project: p })).text, next);
    assert.equal((await mcp("cotrack_footer", { project: p, since, delta: true })).text, "(keine Änderungen)");
    const a = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Export", owner: "ai", session: S1 })).text);
    await mcp("cotrack_add", { project: p, kind: "A", title: "Anderswo", owner: "ai", session: S2 });
    assert.equal((await mcp("cotrack_footer", { project: p, since, delta: true, session: S1 })).text,
      `neu: [${a} Export](${BASE}/#${p}/${a}) · [1 aus anderen Sessions](${BASE}/#/home)\n${next}`);
    // a format asked for in the conversation still wins, and so does the board's own bar
    assert.match((await mcp("cotrack_footer", { project: p, layout: "single" })).text, /^👤 .* · 🤖 /);
  });

  it("without a session link the client tells the changes apart (claude.ai chat, ChatGPT)", async () => {
    const conn = await oauthConnect("Chat app");
    const call = async (name, args) => {
      const res = await fetch(BASE + "/mcp", { method: "POST", headers: { authorization: "Bearer " + conn.access_token, "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
      return (await res.json()).result.content[0].text;
    };
    const since = String(await version());
    await mcp("cotrack_add", { project: p, kind: "A", title: "Aus Claude Code", owner: "ai", session: S1 });
    const mine = refOf(await call("cotrack_add", { project: p, kind: "A", title: "Aus dem Chat", owner: "ai" }));
    const line = (await call("cotrack_footer", { project: p, since, delta: true, layout: "changes" })).split("\n")[0];
    assert.equal(line, `neu: [${mine} Aus dem Chat](${BASE}/#${p}/${mine}) · [1 aus anderen Sessions](${BASE}/#/home)`);
  });

  it("the tool explains the layout and the session in both languages", async () => {
    for (const language of ["de", "en"]) {
      await api("/settings", { method: "PATCH", body: { language } });
      const tool = (await mcpRaw("tools/list")).tools.find((t) => t.name === "cotrack_footer");
      assert.deepEqual(tool.inputSchema.properties.layout.enum, ["multi", "single", "changes"]);
      assert.match(tool.description, language === "de" ? /Änderungen und nächster Schritt.*Links/ : /changes and next step.*links/);
      assert.match(tool.inputSchema.properties.session.description, language === "de" ? /anderer Sessions/ : /other sessions/);
    }
  });
});

describe("references in the chat are links (A184)", () => {
  let p, q, before0;
  const R = (slug, ref, code = "") => `[${code}${ref}](${BASE}/#${slug}/${ref})`;
  before(async () => { p = await freshProject("reflink"); q = await freshProject("reflinkb"); before0 = (await api("/settings")).body; });
  after(async () => { await api("/settings", { method: "PATCH", body: { language: before0.stored.includes("language") ? before0.settings.language : null } }); });

  it("every reference in the footer of the other layouts, markers and short line included – the API only with links=1", async () => {
    const d = await add(p, { kind: "D", title: "Name" }), a = await add(p, { kind: "A", title: "Logo", owner: "ai", waiting_on: d.ref });
    const plain = `👤 ${d.ref} ▶${a.ref} Name\n🤖 ${a.ref} Logo`, linked = `👤 ${R(p, d.ref)} ▶${R(p, a.ref)} Name\n🤖 ${R(p, a.ref)} Logo`;
    const get = async (more = "") => (await api(`/projects/${p}/footer?lang=de&layout=multi${more}`)).body.footer;
    assert.equal(await get(), plain, "the board's own bar and scripts keep the plain text");
    assert.equal(await get("&links=1"), linked);
    assert.equal((await mcp("cotrack_footer", { project: p, lang: "de", layout: "multi" })).text, linked);
    assert.equal((await mcp("cotrack_footer", { project: p, lang: "de", layout: "single" })).text, linked.replace("\n", " · "));
    const since = String(await version());
    const b = await add(p, { kind: "I", title: "Idee" });
    assert.equal((await mcp("cotrack_footer", { project: p, lang: "de", layout: "multi", since, delta: true })).text, `neu: ${R(p, b.ref)}`);
  });

  it("across projects the text has the code, the address the slug", async () => {
    const far = await add(q, { kind: "A", title: "Dort" });
    const here = await add(p, { kind: "A", title: "Hier", waiting_on: `${q}:${far.ref}` });
    const code = (await api("/projects")).body.projects.find((x) => x.slug === q).code;
    const { text } = await mcp("cotrack_footer", { project: p, lang: "de", layout: "multi" });
    assert.ok(text.includes(`${R(p, here.ref)} ⏸${R(q, far.ref, code + ":")} Hier`), text);
    const both = (await mcp("cotrack_footer", { project: `${p},${q}`, lang: "de", layout: "single" })).text;
    assert.ok(both.includes(`${code} ▸ 👤 ${R(q, far.ref)}`), both);
    // the session start gives the AI the pattern for its own sentences, for the other project too
    const line = (await mcp("cotrack_status", { project: p })).text.split("\n").find((l) => l.startsWith("Links:"));
    assert.ok(line.includes(`${R(p, "A7")}, ${R(q, far.ref, code + ":")}`), line);
  });

  it("the answers to a change and the instructions, in both languages", async () => {
    for (const language of ["de", "en"]) {
      await api("/settings", { method: "PATCH", body: { language } });
      const idea = (await mcp("cotrack_add", { project: p, kind: "I", title: "Knopf" })).text, ref = refOf(idea);
      assert.ok(idea.startsWith(`${R(p, ref)} `), idea);
      const upd = (await mcp("cotrack_update", { project: p, ref, short: "Knopf" })).text;
      assert.ok(upd.startsWith(`${R(p, ref)} `), upd);
      const conv = (await mcp("cotrack_convert", { project: p, ref, kind: "A" })).text;
      assert.match(conv, /^\[I\d+\]\([^)]+\) → \[A\d+\]\([^)]+\): Knopf/);
      const de = language === "de";
      assert.match((await mcp("cotrack_status", { project: p })).text, de ? /^Links: Jede Kennung.*Fließtext/m : /^Links: write every reference.*running text/m);
      assert.match((await mcpRaw("initialize", { protocolVersion: "2025-06-18" })).instructions, de ? /Kennungen im Chat immer als Link/ : /References in the chat always as links/);
    }
  });
});
