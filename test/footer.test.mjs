// The footer layout "changes" (D38): what this session changed and the next steps, with links; the other layouts stay as they are.
// Several projects (D51): never the full lists, one line per project the session changed – whatever the layout set in the web app.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, mcp, mcpRaw, freshProject, refOf, oauthConnect, AI, BASE } from "./helpers.mjs";

const patch = (p, ref, body, token) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body, ...(token ? { token } : {}) });
const add = async (p, body, token) => (await api(`/projects/${p}/items`, { method: "POST", body, ...(token ? { token } : {}) })).body.item;
const footer = async (p, q = "") => (await api(`/projects/${p}/footer?lang=de&layout=changes${q}`)).body.footer;
const version = async () => (await api("/version")).body.version;
const S1 = "https://claude.ai/code/session_eins", S2 = "https://claude.ai/code/session_zwei";
const codes = (n) => Array.from({ length: n }, (_, i) => "QXYZ"[i] + Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 1).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase());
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

  it("an item of another project shown here carries its code; a label narrows the lines down", async () => {
    const [one, two] = codes(2);
    const p = await freshProject("footone", { code: one }), q = await freshProject("foottwo", { code: two });
    const a = await add(p, { kind: "A", title: "Hier", owner: "user", labels: "web", also_in: two });
    await add(q, { kind: "D", title: "Dort" });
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

describe("footer: several projects (D51)", () => {
  // Alpha, Beta and Gamma with something open each; the session changes Alpha and Beta.
  let p, q, r, C, since, before0;
  const it0 = {}, now = {};
  const several = async (more = "", keys = [p, q, r]) => (await api(`/footer?projects=${keys.join(",")}&lang=de${more}`)).body.footer;
  const mine = (more = "") => `&since=${since}&session=${encodeURIComponent(S1)}${more}`;
  before(async () => {
    before0 = (await api("/settings")).body;
    C = codes(3);
    [p, q, r] = await Promise.all(["Alpha", "Beta", "Gamma"].map((name, i) => freshProject("multi", { name, code: C[i] })));
    it0.a1 = await add(p, { kind: "A", title: "Export", owner: "ai" });
    it0.a2 = await add(p, { kind: "A", title: "Import", owner: "ai" });
    it0.d1 = await add(p, { kind: "D", title: "Routinen?" });
    it0.i1 = await add(p, { kind: "I", title: "Später mal" });
    it0.b1 = await add(q, { kind: "A", title: "Abnahme Handy", owner: "user", effort: "XS", benefit: "high" });
    it0.b2 = await add(q, { kind: "A", title: "Aufräumen", owner: "ai" });
    it0.g1 = await add(r, { kind: "A", title: "Tablet-Test", owner: "user", effort: "XS", benefit: "high" });
    since = await version();
  });
  after(async () => {
    const keep = (k) => (before0.stored.includes(k) ? before0.settings[k] : null);
    await api("/settings", { method: "PATCH", body: { footer_layout: keep("footer_layout"), language: keep("language") } });
  });

  it("without since: one line of numbers per project, then the next three across them; delta alone knows nothing", async () => {
    const m = await add(p, { kind: "A", title: "Texte", owner: "Maria" });
    const rev = await add(p, { kind: "A", title: "Board", owner: "ai", status: "review", review_note: "Ansehen" }, AI);
    const next = `Als Nächstes für dich: Beta ${it0.b1.ref} Abnahme Handy · Gamma ${it0.g1.ref} Tablet-Test · Alpha ${it0.d1.ref} Routinen?`;
    assert.equal(await several(), `Alpha – 1 für dich · 2 KI · 1 Maria · 1 zur Abnahme\nBeta – 1 für dich · 1 KI\nGamma – 1 für dich\n${next}`);
    assert.equal(await several("&delta=1"), "");
    for (const i of [m, rev]) await patch(p, i.ref, { status: "dropped" });
    // the same numbers as in the full footer: what it shows plus what it hides
    assert.equal(await several("&layout=multi", [p, p, q]),
      `${C[0]} ▸\n👤 ${it0.d1.ref} Routinen?\n🤖 ${it0.a1.ref} Export · ${it0.a2.ref} Import\n💡 ${it0.i1.ref} Später mal\n${C[1]} ▸\n👤 ${it0.b1.ref} Abnahme Handy\n🤖 ${it0.b2.ref} Aufräumen`);
    assert.match(await several(), /^Alpha – 1 für dich · 2 KI\nBeta – 1 für dich · 1 KI\n/);
    const idle = await freshProject("multiidle", { name: "Leer" });
    await add(idle, { kind: "I", title: "Nur eine Idee" });
    assert.equal(await several("", [idle, r]), `Leer – nichts zu tun\nGamma – 1 für dich\nAls Nächstes für dich: Gamma ${it0.g1.ref} Tablet-Test`);
    since = await version();
  });

  it("nothing changed: no footer, also when only another session or the human changed something", async () => {
    assert.equal(await several(mine()), "");
    assert.equal(await several(mine("&delta=1")), "");
    await patch(r, it0.g1.ref, { body: "Vom Menschen" });
    await patch(r, it0.g1.ref, { body: "Andere Session", session: S2 }, AI);
    assert.equal(await several(mine()), "", "a project other sessions changed gets no line of its own");
  });

  it("two of three projects changed: a line each by name, what is new with its label, and the next steps in these two only", async () => {
    now.d = await add(p, { kind: "D", title: "Titel kürzen und Regeln prüfen", short: "Titelkurz", session: S1 }, AI);
    await patch(p, it0.a1.ref, { status: "review", review_note: "Ansehen", session: S1 }, AI);
    await patch(p, it0.a2.ref, { status: "done", session: S1 }, AI);
    await patch(q, it0.b2.ref, { status: "done", session: S1 }, AI);
    const lines = `Alpha – neu: ${now.d.ref} Titelkurz · zur Abnahme: ${it0.a1.ref} Export · erledigt: ${it0.a2.ref}\nBeta – erledigt: ${it0.b2.ref}`;
    const next = `Als Nächstes für dich: Beta ${it0.b1.ref} Abnahme Handy · Alpha ${it0.d1.ref} Routinen? · Alpha ${now.d.ref} Titelkurz`;
    assert.equal(await several(mine()), `${lines}\n${next}`);
    assert.equal(await several(mine("&delta=1")), lines, "delta: only the lines of the projects");
    // changes of another session are a number in the line of a project changed here
    await patch(p, it0.i1.ref, { body: "x", session: S2 }, AI);
    assert.equal(await several(mine("&delta=1")), lines.replace("\n", " · 1 aus anderen Sessions\n"));
    assert.equal(await several(`&since=${since}&session=${encodeURIComponent(S2)}&delta=1`),
      `Alpha – geändert: ${it0.i1.ref} · 3 aus anderen Sessions\nGamma – geändert: ${it0.g1.ref}`, "seen from the other session");
    // who asks is not known: everything the AI changed since then
    assert.equal(await several(`&since=${since}&delta=1`),
      `Alpha – neu: ${now.d.ref} Titelkurz · zur Abnahme: ${it0.a1.ref} Export · erledigt: ${it0.a2.ref} · geändert: ${it0.i1.ref}\nBeta – erledigt: ${it0.b2.ref}\nGamma – geändert: ${it0.g1.ref}`);
    assert.equal(await several(`&since=${since}&delta=1`, [r, p]).then((t) => t.split("\n").map((l) => l.split(" ")[0]).join()), "Gamma,Alpha", "in the order asked for");
  });

  it("in English", async () => {
    const en = async (more) => (await api(`/footer?projects=${p},${q},${r}&lang=en${more}`)).body.footer;
    assert.equal(await en(mine()), `Alpha – new: ${now.d.ref} Titelkurz · for review: ${it0.a1.ref} Export · done: ${it0.a2.ref} · 1 from other sessions\nBeta – done: ${it0.b2.ref}\n`
      + `Next for you: Beta ${it0.b1.ref} Abnahme Handy · Alpha ${it0.d1.ref} Routinen? · Alpha ${now.d.ref} Titelkurz`);
    assert.match(await en(""), /^Alpha – 2 for you · 1 for review\nBeta – 1 for you\nGamma – 1 for you\nNext for you: /);
  });

  it("layout changes: the same lines, every reference named and a link", async () => {
    const link = (slug, it, text) => `[${text}](${BASE}/#${slug}/${it.ref})`;
    const want = `Alpha – neu: ${L(p, now.d)} · zur Abnahme: ${L(p, it0.a1)} · erledigt: ${L(p, it0.a2)} · [1 aus anderen Sessions](${BASE}/#/home)\nBeta – erledigt: ${L(q, it0.b2)}`;
    const next = `Als Nächstes für dich: ${link(q, it0.b1, `Beta ${it0.b1.ref} Abnahme Handy`)} · ${link(p, it0.d1, `Alpha ${it0.d1.ref} Routinen?`)} · ${link(p, now.d, `Alpha ${now.d.ref} Titelkurz`)}`;
    assert.equal(await several(mine("&layout=changes")), `${want}\n${next}`);
    assert.equal(await several(mine("&layout=changes&delta=1")), want);
    assert.match(await several("&layout=changes"), new RegExp(`^Alpha – 2 für dich · 1 zur Abnahme\nBeta – 1 für dich\nGamma – 1 für dich\nAls Nächstes für dich: \\[Beta ${it0.b1.ref} Abnahme Handy\\]\\(`));
  });

  it("a layout asked for (multi, single) still gives the full footer with a block per project", async () => {
    const full = await several("&layout=multi");
    assert.equal(full, `${C[0]} ▸\n👤 ${it0.d1.ref} Routinen? · ${now.d.ref} Titelkurz · ☑ 1 prüfen\n💡 ${it0.i1.ref} Später mal\n${C[1]} ▸\n👤 ${it0.b1.ref} Abnahme Handy\n${C[2]} ▸\n👤 ${it0.g1.ref} Tablet-Test`);
    assert.equal(await several("&layout=single", [q, r]), `${C[1]} ▸ 👤 ${it0.b1.ref} Abnahme Handy\n${C[2]} ▸ 👤 ${it0.g1.ref} Tablet-Test`);
    assert.equal(await several(`&layout=multi&delta=1&since=${since}`, [q, r]), `${C[1]} ▸ erledigt: ${it0.b2.ref}`);
  });

  it("one project stays as it was, also when it is named twice", async () => {
    const one = `👤 ${it0.b1.ref} Abnahme Handy`;
    assert.equal((await api(`/projects/${q}/footer?lang=de`)).body.footer, one);
    assert.equal(await several("", [q]), one);
    assert.equal(await several("", [q, C[1]]), one);
    assert.equal(await several(mine(), [q]), `${one}\nerledigt: ${it0.b2.ref}`);
    assert.equal(await several(mine("&delta=1"), [q]), `erledigt: ${it0.b2.ref}`);
  });

  it("an item shown in several of the projects counts once: at home, or in the first one that shows it", async () => {
    const [H, G, K] = codes(3);
    const [h, g, k] = [await freshProject("shome", { name: "Haus", code: H }), await freshProject("sguest", { name: "Garten", code: G }), await freshProject("sother", { name: "Keller", code: K })];
    const from = await version();
    const x = await add(h, { kind: "A", title: "Zaun", owner: "user", also_in: `${G},${K}`, session: S1 }, AI);
    const q2 = `&since=${from}&session=${encodeURIComponent(S1)}`;
    assert.equal(await several(q2, [g, h, k]), `Haus – neu: ${x.ref} Zaun\nAls Nächstes für dich: Haus ${x.ref} Zaun`);
    assert.equal(await several("", [g, h, k]), `Garten – nichts zu tun\nHaus – 1 für dich\nKeller – nichts zu tun\nAls Nächstes für dich: Haus ${x.ref} Zaun`);
    // its home was not asked for: with its code, as everywhere outside its project
    assert.equal(await several(q2, [g, k]), `Garten – neu: ${H}:${x.ref} Zaun\nAls Nächstes für dich: Garten ${H}:${x.ref} Zaun`);
  });

  it("many changes: five are named, the rest is a number; a label narrows everything down", async () => {
    const m = await freshProject("multimany", { name: "Viele" });
    const from = await version();
    const made = [];
    for (let n = 1; n <= 7; n++) made.push(await add(m, { kind: "A", title: `Teil ${n}`, owner: "ai", session: S1, ...(n === 7 ? { labels: "web" } : {}) }, AI));
    const q2 = `&since=${from}&session=${encodeURIComponent(S1)}&delta=1`;
    assert.equal(await several(q2, [m, r]), `Viele – neu: ${made.slice(2).map((i) => `${i.ref} ${i.title}`).join(", ")} · +2 weitere`);
    assert.equal(await several(`${q2}&label=web`, [m, r]), `Viele – neu: ${made[6].ref} Teil 7`);
    assert.equal(await several("&label=web", [m, r]), "Viele – 1 KI\nGamma – nichts zu tun");
    // what waits for the human's check is named even when it is the oldest change
    await patch(m, made[0].ref, { status: "review", review_note: "Ansehen", session: S1 }, AI);
    for (const i of made.slice(1)) await patch(m, i.ref, { status: "done", session: S1 }, AI);
    assert.equal(await several(q2, [m, r]), `Viele – zur Abnahme: ${made[0].ref} Teil 1 · erledigt: ${made.slice(3).map((i) => i.ref).join(", ")} · +2 weitere`);
  });

  it("what needs the human is never lost behind the number: review, new questions and actions of theirs, new warnings, then the latest", async () => {
    const m = await freshProject("multiask", { name: "Eins" });
    for (const title of ["Alt 1", "Alt 2", "Alt 3"]) await add(m, { kind: "D", title });
    const work = [];
    for (let n = 1; n <= 6; n++) work.push(await add(m, { kind: "A", title: `Schritt ${n}`, owner: "ai" }));
    const from = await version();
    const mk = (body) => add(m, { ...body, session: S1 }, AI);
    const line = async (lang = "de") => (await api(`/footer?projects=${m},${r}&lang=${lang}&delta=1&since=${from}&session=${encodeURIComponent(S1)}`)).body.footer;
    const ask = await mk({ kind: "D", title: "Neue Frage" }), risk = await mk({ kind: "W", title: "Neues Risiko" });
    for (const i of work) await patch(m, i.ref, { status: "done", session: S1 }, AI);
    const refs = (list) => list.map((i) => i.ref).join(", ");
    assert.equal(await line(), `Eins – neu: ${ask.ref} Neue Frage, ${risk.ref} Neues Risiko · erledigt: ${refs(work.slice(3))} · +3 weitere`);
    // an action of theirs comes before the warning, one of the AI's and an idea do not
    const theirs = await mk({ kind: "A", title: "Zugang anlegen", owner: "user" });
    const more = [await mk({ kind: "A", title: "Der KI", owner: "ai" }), await mk({ kind: "I", title: "Idee" }), await mk({ kind: "D", title: "Zweite Frage" })];
    const named = (await line()).split(" · ");
    assert.deepEqual([named.length, named.at(-1)], [2, "+7 weitere"]);
    for (const i of [ask, theirs, more[2], risk, more[1]]) assert.ok(named[0].includes(`${i.ref} ${i.title}`), `${i.ref} ${i.title} in ${named[0]}`);
    // more than five of them: the number says how many are theirs
    for (const i of work.slice(0, 3)) await patch(m, i.ref, { status: "review", review_note: "Ansehen", session: S1 }, AI);
    assert.equal(await line(), `Eins – neu: ${more[2].ref} Zweite Frage, ${theirs.ref} Zugang anlegen · zur Abnahme: ${work.slice(0, 3).map((i) => `${i.ref} ${i.title}`).join(", ")} · +7 weitere, davon 1 für dich`);
    assert.match(await line("en"), / · \+7 more, 1 of them for you$/);
    const all = await freshProject("multiall", { name: "Alles" });
    const from2 = await version();
    for (let n = 1; n <= 7; n++) await add(all, { kind: "D", title: `Frage ${n}`, session: S1 }, AI);
    assert.match(await several(`&since=${from2}&session=${encodeURIComponent(S1)}&delta=1`, [all, r]), /^Alles – neu: \S+ Frage 3, .* Frage 7 · \+2 weitere für dich$/);
  });

  it("the session is recognised in other spellings; when nothing is this session's, the answer says what others changed", async () => {
    const [m, n] = [await freshProject("multisess", { name: "Eins" }), await freshProject("multisess", { name: "Zwei" })];
    const from = String(await version());
    const a = await add(m, { kind: "A", title: "Mit Link", owner: "ai", session: S1 }, AI);
    const b = await add(m, { kind: "A", title: "Mit Schrägstrich", owner: "ai", session: `${S1}/` }, AI);
    const ask = async (session, more = {}) => (await mcp("cotrack_footer", { project: `${m},${n}`, since: from, delta: true, lang: "de", session, ...more })).text;
    for (const s of [S1, `${S1}/`, `${S1}?x=1`, `${S1}#oben`, "session_eins", ` ${S1} `]) {
      assert.equal((await ask(s, { layout: "changes" })).replace(/\]\([^)]*\)/g, "").replace(/\[/g, ""), `Eins – neu: ${a.ref} Mit Link, ${b.ref} Mit Schrägstrich`, s);
    }
    await add(n, { kind: "A", title: "Drüben", owner: "ai", session: "https://chat.example/c/7?a=1" }, AI);
    assert.match(await ask("https://chat.example/c/7", { layout: "changes" }), /^Zwei – neu: \[A1 Drüben\]/, "other addresses: without the query");
    for (const delta of [true, false]) assert.equal(await ask(S2, { delta }), "(keine Änderungen aus dieser Session; 3 aus anderen)");
    await api("/settings", { method: "PATCH", body: { language: "en" } });
    assert.equal(await ask(S2, { lang: "en" }), "(no changes from this session; 3 from others)");
    await api("/settings", { method: "PATCH", body: { language: "de" } });
    assert.equal(await ask(S2, { since: String(await version()) }), "(keine Änderungen)", "nobody changed anything");
    assert.equal((await api(`/footer?projects=${m},${n}&since=${from}&session=${encodeURIComponent(S2)}`)).body.footer, "", "the API stays empty");
  });

  it("a project named twice counts as one, also in the answer when there is nothing", async () => {
    const code = codes(1)[0], e = await freshProject("multitwice", { name: "Leer", code });
    const since0 = String(await version());
    await api("/settings", { method: "PATCH", body: { language: "de" } });
    assert.equal((await mcp("cotrack_footer", { project: e, since: since0 })).text, "(nichts offen)");
    assert.equal((await mcp("cotrack_footer", { project: `${e},${code}`, since: since0 })).text, "(nichts offen)");
  });

  it("long names are cut, and a name never starts a heading or a list", async () => {
    const start = async (name) => (await several("", [await freshProject("multiname", { name }), r])).split("\n")[0];
    assert.equal(await start("Ein Projektname, der für das Handy viel zu lang ist"), "Ein Projektname, der für das Handy viel… – nichts zu tun");
    assert.equal(await start("x".repeat(40)), `${"x".repeat(40)} – nichts zu tun`);
    for (const [name, want] of [["# Raute", "\\# Raute"], ["1. Umzug", "1\\. Umzug"], ["2) Bad", "2\\) Bad"], ["- Strich", "\\- Strich"], ["> Zitat", "\\> Zitat"], ["#1 Laden", "#1 Laden"], ["3D-Druck", "3D-Druck"]]) {
      assert.equal(await start(name), `${want} – nichts zu tun`);
    }
  });

  it("over MCP, whatever layout is set in the web app: the short form, nothing changed in words, and the rule in the tool", async () => {
    const project = `${C[0]},${C[1]},${C[2]}`;
    for (const footer_layout of ["multi", "single", "changes"]) {
      await api("/settings", { method: "PATCH", body: { footer_layout, language: "de" } });
      const line = (await mcp("cotrack_footer", { project, since: String(since), delta: true, session: S1 })).text;
      assert.equal(line.replace(/\]\([^)]*\)/g, "").replace(/\[/g, ""), footer_layout === "changes"
        ? `Alpha – neu: ${now.d.ref} Titelkurz · zur Abnahme: ${it0.a1.ref} Export · erledigt: ${it0.a2.ref} Import · 1 aus anderen Sessions\nBeta – erledigt: ${it0.b2.ref} Aufräumen`
        : `Alpha – neu: ${now.d.ref} Titelkurz · zur Abnahme: ${it0.a1.ref} Export · erledigt: ${it0.a2.ref} · 1 aus anderen Sessions\nBeta – erledigt: ${it0.b2.ref}`, footer_layout);
      const latest = String(await version());
      for (const delta of [true, false]) assert.equal((await mcp("cotrack_footer", { project, since: latest, delta, session: S1 })).text, "(keine Änderungen)", `${footer_layout}, delta ${delta}`);
      assert.match((await mcp("cotrack_footer", { project, layout: "multi" })).text, new RegExp(`^${C[0]} ▸\n👤 `));
    }
    for (const language of ["de", "en"]) {
      await api("/settings", { method: "PATCH", body: { language } });
      const { description, inputSchema } = (await mcpRaw("tools/list")).tools.find((t) => t.name === "cotrack_footer");
      assert.match(description, language === "de" ? /Mehrere Projekte[^\n]*nie die volle Liste[^\n]*Ohne since/ : /Several projects[^\n]*never the full list[^\n]*Without since/);
      assert.match(inputSchema.properties.session.description, language === "de" ? /mehreren Projekten/ : /several projects/);
      assert.match(inputSchema.properties.layout.description, language === "de" ? /volle Liste je Projekt/ : /full list per project/);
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
    // the short form for several projects (D51): references are links in every layout, also in the next steps
    const since = String(await version());
    await api(`/projects/${q}/items/${far.ref}`, { method: "PATCH", body: { short: "Fern", session: S1 }, token: AI });
    const name = async (slug) => (await api("/projects")).body.projects.find((x) => x.slug === slug).name;
    const short = async (more) => (await mcp("cotrack_footer", { project: `${p},${q}`, lang: "de", session: S1, ...more })).text;
    assert.equal(await short({ since }), `${await name(q)} – geändert: ${R(q, far.ref)}\nAls Nächstes für dich: ${await name(q)} ${R(q, far.ref)} Fern`);
    assert.ok((await api(`/footer?projects=${p},${q}&lang=de&delta=1&since=${since}`)).body.footer.endsWith(`geändert: ${far.ref}`), "the API stays plain");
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
