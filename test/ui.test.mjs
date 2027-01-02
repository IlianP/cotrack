// The web app in a real browser (Playwright): several sources in the edit dialog (D36), what an outdated page does (A124),
// the item history after a change was set back or undone (D22, D33), the layout of top bar and board on a monitor turned upright (A127) and on a tablet (A134–A136).
// Skipped when Playwright is not installed (`npm i -D playwright` and `npx playwright install chromium` to run them).
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { BASE, USER, AI, api, freshProject, item, events, oauthConnect, mcpStatus } from "./helpers.mjs";

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch {}
const skip = chromium ? false : "Playwright is not installed";

const TWO = "https://github.com/IlianP/cotrack/pull/50\nhttps://github.com/IlianP/cotrack/pull/51";

describe("web app", { skip }, () => {
  let browser, p;
  before(async () => {
    browser = await chromium.launch();
    p = await freshProject("ui", { repo: "ilianp/cotrack" });
  });
  after(async () => { await browser?.close(); });

  // A signed-in page; serve() may replace the page itself (an outdated version), api() may rewrite API answers.
  // noAutoReload: as if the page had just reloaded itself (it does so at most once a minute), so it stays as it is.
  // storage: further localStorage entries for this device (density, footer bar, …).
  async function open(path, { serve, apiHeader, noAutoReload, locale = "de-DE", viewport = { width: 1000, height: 900 }, dense, storage } = {}) {
    const ctx = await browser.newContext({ viewport, locale });
    await ctx.addInitScript((t) => { try { localStorage.setItem("cotrack.token", t); } catch {} }, USER);
    if (dense) await ctx.addInitScript(() => { try { localStorage.setItem("cotrack.dense", "1"); } catch {} });
    if (storage) await ctx.addInitScript((s) => { try { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } catch {} }, storage);
    if (noAutoReload) await ctx.addInitScript(() => { try { sessionStorage.setItem("cotrack.reloadAt", String(Date.now())); } catch {} });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // The page polls: a request may still be in flight when the test closes the context ("Request context disposed", A133).
    // So every route handler swallows its errors, and ctx.close() first removes the routes, ignoring the handlers still running.
    if (serve) {
      await page.route((url) => url.pathname === "/", async (route) => {
        try {
          const res = await route.fetch();
          await route.fulfill({ response: res, body: serve(await res.text()) });
        } catch {}
      });
    }
    if (apiHeader) {
      await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
        try {
          const res = await route.fetch();
          const v = apiHeader();
          await route.fulfill({ response: res, headers: { ...res.headers(), ...(v ? { "x-cotrack-ui": v } : {}) } });
        } catch {}
      });
    }
    const close = ctx.close.bind(ctx);
    ctx.close = async (...a) => { await page.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {}); return close(...a); };
    await page.goto(`${BASE}/?t=${Math.random()}#${path}`);
    return { page, ctx, errors };
  }
  const dialogSource = (page) => page.evaluate(() => document.querySelector("dialog[open] .src-input")?.value);

  it("shows two sources as two lines and keeps them on save", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Zwei Quellen", source: TWO } })).body.item.ref;
    const { page, ctx, errors } = await open(`${p}/${ref}`);
    await page.waitForSelector("dialog[open] .src-input");
    assert.equal(await dialogSource(page), TWO, "the field shows each source on its own line");
    assert.equal(await page.locator("dialog[open] .src-open a").count(), 2, "a link per source beside the field");
    await page.click("dialog[open] button.primary");
    await page.waitForTimeout(600);
    assert.equal((await item(p, ref)).source, TWO, "saving the dialog unchanged keeps both lines");
    // the card: two links
    await page.goto(`${BASE}/?t=${Math.random()}#${p}`);
    await page.waitForSelector("li.item");
    const links = await page.evaluate((r) => {
      const li = [...document.querySelectorAll("li.item")].find((x) => x.querySelector(".ref")?.textContent === r);
      return [...li.querySelectorAll(".meta .pill a")].map((a) => a.href);
    }, ref);
    assert.deepEqual(links, TWO.split("\n"));
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("keeps each source on one line in a small font – no wrapping that makes the field tall", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Lange Adressen", source: TWO } })).body.item.ref;
    const { page, ctx } = await open(`${p}/${ref}`);
    await page.waitForSelector("dialog[open] .src-input");
    await page.waitForTimeout(100);
    const m = await page.evaluate(() => {
      const t = document.querySelector("dialog[open] .src-input"), cs = getComputedStyle(t);
      const lines = (t.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / parseFloat(cs.lineHeight);
      return { lines: Math.round(lines), font: parseFloat(cs.fontSize), cut: t.scrollHeight > t.clientHeight + 1, value: t.value };
    });
    assert.equal(m.lines, 2, "two sources, two lines – long addresses do not wrap");
    assert.ok(m.font <= 13, `small font (${m.font}px)`);
    assert.equal(m.cut, false, "nothing cut off vertically");
    assert.equal(m.value, TWO);
    await ctx.close();
  });

  it("puts a small ↗ beside each source line, without a row of its own (A182)", async () => {
    const source = ["https://claude.ai/artifact/6Da1uksdpgNe8", "nur Text", "https://claude.ai/artifact/Q9jW4WLENh1p"].join("\n");
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Drei Quellen", short: "Drei", source } })).body.item.ref;
    for (const viewport of [{ width: 1000, height: 900 }, { width: 390, height: 844 }]) {
      const { page, ctx, errors } = await open(`${p}/${ref}`, { viewport });
      await page.waitForSelector("dialog[open] .src-input");
      await page.waitForTimeout(100);
      const measure = () => page.evaluate(() => {
        const t = document.querySelector("dialog[open] .src-input"), cs = getComputedStyle(t), r = t.getBoundingClientRect();
        const lh = parseFloat(cs.lineHeight), top = r.top + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop) - t.scrollTop;
        return { links: [...document.querySelectorAll("dialog[open] .src-open a")].map((a) => {
            const b = a.getBoundingClientRect();
            return { href: a.href, name: a.getAttribute("aria-label"), line: (b.top - top) / lh, h: b.height, beside: b.left >= r.right - 1 };
          }) };
      });
      const m = await measure();
      assert.deepEqual(m.links.map((l) => l.href), [source.split("\n")[0], source.split("\n")[2]]);
      assert.deepEqual(m.links.map((l) => Math.round(l.line * 10) / 10), [0, 2], "each ↗ is level with its own line, plain text has none");
      assert.ok(m.links.every((l) => l.beside && l.h >= 24 && l.name.includes(l.href)), JSON.stringify(m.links));
      // more lines than fit (blank ones count): the ↗ scroll along
      await page.fill("dialog[open] .src-input", "\n".repeat(9) + source.split("\n")[0]);
      await page.evaluate(() => { const t = document.querySelector("dialog[open] .src-input"); t.scrollTop = t.scrollHeight; });
      await page.waitForTimeout(100);
      const [last] = (await measure()).links;
      assert.equal(Math.round(last.line * 10) / 10, 9, "still beside its line after scrolling");
      await page.fill("dialog[open] .src-input", "nur Text");
      assert.equal(await page.locator("dialog[open] .src-open").isVisible(), false, "no link, no column");
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  });

  it("makes the description as high as its text, up to half the screen (no dragging the corner)", async () => {
    const long = Array.from({ length: 40 }, (_, i) => `Zeile ${i + 1}`).join("\n");
    const mid = Array.from({ length: 8 }, (_, i) => `Zeile ${i + 1}`).join("\n");
    const mk = async (title, body) => (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title, body } })).body.item.ref;
    const [rShort, rMid, rLong] = [await mk("Kurz", "nur eine Zeile"), await mk("Mittel", mid), await mk("Lang", long)];
    const height = async (ref) => {
      const { page, ctx } = await open(`${p}/${ref}`, { viewport: { width: 400, height: 800 } });
      await page.waitForSelector("dialog[open] .body-input");
      await page.waitForTimeout(150);
      const m = await page.evaluate(() => {
        const t = document.querySelector("dialog[open] .body-input");
        return { h: t.offsetHeight, cut: t.scrollHeight > t.clientHeight + 1 };
      });
      if (ref === rMid) { // typing grows it, deleting shrinks it again
        await page.fill("dialog[open] .body-input", long);
        await page.dispatchEvent("dialog[open] .body-input", "input");
        m.typed = await page.evaluate(() => document.querySelector("dialog[open] .body-input").offsetHeight);
        await page.fill("dialog[open] .body-input", "x");
        await page.dispatchEvent("dialog[open] .body-input", "input");
        m.cleared = await page.evaluate(() => document.querySelector("dialog[open] .body-input").offsetHeight);
      }
      await ctx.close();
      return m;
    };
    const a = await height(rShort), b = await height(rMid), c = await height(rLong);
    assert.ok(a.h >= 90 && a.h <= 100, `a short text keeps the minimum (${a.h}px)`);
    assert.ok(b.h > 150 && !b.cut, `eight lines show completely (${b.h}px)`);
    assert.ok(c.h <= 400 && c.h >= 380 && c.cut, `a long text stops at half the screen and scrolls (${c.h}px)`);
    assert.ok(b.typed > b.h && b.typed <= 400, `typing more grows the field (${b.typed}px)`);
    assert.ok(b.cleared < b.h && b.cleared >= 90, `deleting text shrinks it again (${b.cleared}px)`);
  });

  it("blocks saving a fourth source in the dialog", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Vier", source: TWO } })).body.item.ref;
    const { page, ctx } = await open(`${p}/${ref}`);
    await page.waitForSelector("dialog[open] .src-input");
    await page.fill("dialog[open] .src-input", "a.md\nb.md\nc.md\nd.md");
    await page.click("dialog[open] button.primary");
    await page.waitForTimeout(400);
    assert.equal(await page.locator("dialog[open] .src-input").count(), 1, "the dialog stays open");
    assert.equal((await item(p, ref)).source, TWO);
    await ctx.close();
  });

  // Empty fields (I34): a slim "+ Feld" button in the field's own cell – same cells in the same order and columns as a
  // filled item, on a wide screen and on a phone; a tap opens the field right there.
  it("edit dialog: empty fields are slim buttons in their own place, filled ones are shown as fields", async () => {
    const empty = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Leer" } })).body.item.ref;
    const full = (await api(`/projects/${p}/items`, { method: "POST", token: AI, body: { kind: "A", owner: "ai", title: "Voll",
      short: "Voll", body: "Text\n\n- [ ] eins", source: "docs/x.md", due: "2026-12-01", effort: "S", benefit: "high",
      waiting_on: empty, also_in: "", labels: "spiel", session: "https://claude.ai/code/session_01ABC" } })).body.item.ref;
    // "Maßnahme gegen" (A91) is a further cell at the end, only in projects with open warnings – none here, so it must not show
    assert.equal((await api(`/projects/${p}/items?kind=W`)).body.items.length, 0);
    const cells = (page) => page.$$eval("dialog[open] .opt:not([hidden])", (els) => els.map((c) => {
      const btn = c.querySelector(":scope > .ai-add:not([hidden])"), r = c.getBoundingClientRect();
      return { f: c.dataset.field, slim: !!btn, h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top) };
    }));
    const order = ["short", "checks", "effort", "benefit", "source", "waiting_on", "due", "labels", "also_in"];
    for (const viewport of [{ width: 1000, height: 1200 }, { width: 390, height: 1400 }]) {
      const a = await open(`${p}/${empty}`, { viewport });
      await a.page.waitForSelector("dialog[open] .opt");
      const e = await cells(a.page);
      assert.deepEqual(e.map((c) => c.f), order, "fixed order");
      assert.ok(e.every((c) => c.slim && c.h <= 34), `every empty field is a slim button (${viewport.width}px)`);
      // pairs stay side by side, also on a phone: same row, left one first
      for (const [l, r] of [["effort", "benefit"], ["waiting_on", "due"], ["labels", "also_in"]]) {
        const [cl, cr] = [e.find((c) => c.f === l), e.find((c) => c.f === r)];
        assert.ok(cl.y === cr.y && cl.x < cr.x, `${l} | ${r} side by side (${viewport.width}px)`);
      }
      const b = await open(`${p}/${full}`, { viewport });
      await b.page.waitForSelector("dialog[open] .opt");
      const g = await cells(b.page);
      assert.deepEqual(g.map((c) => c.f), order, "same cells in the same order when filled");
      // "Kurz" (not "Kurzlabel", labels are something else) directly below the title, above the description (A185)
      assert.deepEqual(await b.page.$eval('dialog[open] .opt[data-field="short"]', (c) => [c.querySelector("label").firstChild.textContent,
        c.previousElementSibling.firstChild.textContent, c.nextElementSibling.firstChild.textContent]), ["Kurz", "Titel", "Beschreibung"]);
      assert.ok(g.filter((c) => c.f !== "also_in").every((c) => !c.slim), "filled fields are shown as fields");
      if (viewport.width > 560) assert.deepEqual(g.map((c) => c.x), e.map((c) => c.x), "each field keeps its column");
      // the session is a line of links above the history, not a field (A152); none known: no line
      assert.equal(await a.page.$("dialog[open] .sess-line"), null, "no session line without a session");
      assert.deepEqual(await b.page.$eval("dialog[open] .sess-line", (l) => [l.textContent, l.querySelector("a").href,
        !!l.closest("dialog").querySelector('input[type="url"]'), l.nextElementSibling.classList.contains("ihist")]),
        ["Bearbeitet in Claude Code ↗", "https://claude.ai/code/session_01ABC", false, true]);
      // two sessions: named by role, the one it was created in first (D46)
      if (viewport.width > 560) {
        const two = (await api(`/projects/${p}/items`, { method: "POST", token: AI, body: { kind: "I", title: "Zwei", session: "https://claude.ai/code/session_01ONE" } })).body.item.ref;
        await api(`/projects/${p}/items/${two}`, { method: "PATCH", token: AI, body: { title: "Zwei Sessions", session: "https://claude.ai/code/session_01TWO" } });
        const c = await open(`${p}/${two}`, { viewport });
        await c.page.waitForSelector("dialog[open] .sess-line");
        assert.deepEqual(await c.page.$eval("dialog[open] .sess-line", (l) => [l.textContent, [...l.querySelectorAll("a")].map((x) => x.href)]),
          ["Angelegt in Claude Code ↗ · zuletzt bearbeitet in Claude Code ↗", ["https://claude.ai/code/session_01ONE", "https://claude.ai/code/session_01TWO"]]);
        await c.ctx.close();
      }
      // a tap opens the field in its cell
      await a.page.click('dialog[open] .opt[data-field="due"] > .ai-add');
      assert.equal(await a.page.evaluate(() => {
        const c = document.querySelector('dialog[open] .opt[data-field="due"]');
        return c.querySelector('input[type="date"]').checkVisibility() && document.activeElement.type;
      }), "date");
      await a.page.click('dialog[open] .opt[data-field="checks"] > .ai-add');
      assert.equal(await a.page.evaluate(() => document.activeElement.classList.contains("check-add")), true, "the sub-item field opens and has the focus");
      assert.deepEqual([...a.errors, ...b.errors], []);
      await a.ctx.close(); await b.ctx.close();
    }
  });

  // The rows of the item history in the open edit dialog (D22), newest first.
  async function histRows(page) {
    await page.click("dialog[open] .ihist summary");
    await page.waitForSelector("dialog[open] .ihist-tab");
    return page.$$eval("dialog[open] .ihist-tab td.a", (tds) => tds.map((td) => td.textContent));
  }
  const byAi = async (body) => (await api(`/projects/${p}/items`, { method: "POST", token: AI, body: { kind: "A", owner: "user", ...body } })).body.item.ref;
  const patch = (ref, body) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body });

  it("history: what was set back within minutes leaves no row – done and reopened, a tick, a deletion", async () => {
    const ref = await byAi({ title: "Erledigt und zurück", body: "- [ ] eins" });
    await patch(ref, { status: "done" });
    await patch(ref, { status: "open" }); // by hand, as before undo noted itself (the reported case)
    await patch(ref, { check: "1" });
    await patch(ref, { uncheck: "1" });
    await api(`/projects/${p}/items/${ref}`, { method: "DELETE" });
    await api(`/projects/${p}/items/${ref}/restore`, { method: "POST" });
    const { page, ctx, errors } = await open(`${p}/${ref}`);
    await page.waitForSelector("dialog[open] .ihist");
    assert.deepEqual(await histRows(page), ["angelegt"]);
    assert.equal(await page.textContent("dialog[open] .ihist-toggle"), "Verlauf (1)");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("undo in the web app leaves no trace: no history row (even where the log lacks the value before), changed time as before", async () => {
    const ref = await byAi({ title: "Rückgängig", body: "Alt" }); // the creation event does not record the body
    const created = await item(p, ref);
    const { page, ctx, errors } = await open(`${p}/${ref}`);
    await page.waitForSelector("dialog[open] .ihist");
    await page.fill("dialog[open] textarea:not(.src-input)", "Neu");
    await page.click("dialog[open] button.primary");
    await page.waitForSelector("#toast.show button");
    await page.click("#toast button");
    await page.waitForFunction(() => /rückgängig gemacht/.test(document.querySelector("#toast")?.textContent || ""));
    assert.equal((await item(p, ref)).body, "Alt");
    assert.deepEqual((await events(p, ref))[0].data.undo, { at: created.updated_at, by: "ai" }, "the undo notes itself and the stamp it set back");
    const after = await item(p, ref);
    assert.deepEqual([after.updated_at, after.updated_by], [created.updated_at, "ai"], "changed time and author as before");
    await page.goto(`${BASE}/?t=${Math.random()}#${p}/${ref}`);
    await page.waitForSelector("dialog[open] .ihist");
    assert.deepEqual(await histRows(page), ["angelegt"]);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("history: steps with the same text are counted as logged, never netted (D39)", async () => {
    const ref = await byAi({ title: "Zwillinge", body: "- [ ] gleich\n- [x] gleich\n- [ ] anders" });
    await patch(ref, { check: "1" });
    await patch(ref, { uncheck: "2" }); // the other step of the same text – two changes, not one taken back
    await patch(ref, { check: "3" });
    const { page, ctx } = await open(`${p}/${ref}`);
    await page.waitForSelector("dialog[open] .ihist");
    assert.deepEqual(await histRows(page), ["2 Teilpunkte abgehakt, Häkchen entfernt", "angelegt"]);
    await ctx.close();
  });

  it("history: what changed in the end stays named – the latest status, a field set back whose old value is unknown", async () => {
    const ref = await byAi({ title: "Bleibt", body: "Alt" });
    await patch(ref, { status: "done" });
    await patch(ref, { status: "open" });
    await patch(ref, { status: "doing" });
    await patch(ref, { body: "Neu" });
    await patch(ref, { body: "Alt" }); // by hand: the log cannot tell it is the old text, so it stays named
    const { page, ctx } = await open(`${p}/${ref}`);
    await page.waitForSelector("dialog[open] .ihist");
    assert.deepEqual(await histRows(page), ["Status: in Arbeit, Beschreibung", "angelegt"]);
    await ctx.close();
  });

  it("history: the origin (D47) stands next to the session link, read as a product; unknown is not shown", async () => {
    const ref = await byAi({ title: "Herkunft", body: "- [ ] eins" });
    // alternating hands, so each change is a row of its own
    await patch(ref, { status: "doing", session: "https://claude.ai/code/session_01VIA" });
    await api(`/projects/${p}/items/${ref}`, { method: "PATCH", token: AI, body: { check: "1" } });
    await patch(ref, { owner: "ai" });
    // The events as the MCP server notes them: the API itself names no client, so they are set here.
    const clients = [{ name: "openai-mcp", version: "1.0.0", app: "ChatGPT" }, { name: "my-agent", version: "0.3" },
      { name: "claude-code", version: "2.1.0", app: "Claude Code (cotrack)" }, "unknown"];
    const { page, ctx, errors } = await open(p);
    await page.route((url) => url.pathname.endsWith(`/items/${ref}/events`), async (route) => {
      try {
        const res = await route.fetch();
        const body = await res.json();
        body.events.forEach((e, i) => { if (clients[i] !== undefined) e.data = { ...(e.data || {}), client: clients[i] }; });
        await route.fulfill({ response: res, json: body });
      } catch {}
    });
    await page.goto(`${BASE}/?t=${Math.random()}#${p}/${ref}`);
    await page.waitForSelector("dialog[open] .ihist");
    await page.click("dialog[open] .ihist summary");
    await page.waitForSelector("dialog[open] .ihist-tab");
    const rows = await page.$$eval("dialog[open] .ihist-tab tr", (trs) => trs.map((tr) => {
      const via = tr.querySelector("td.s .via");
      return [tr.querySelector("td.a").textContent, via?.textContent ?? null, via?.title ?? null, tr.querySelector("td.s a")?.href ?? null];
    }));
    assert.deepEqual(rows, [
      ["Verantwortlich: KI", "über ChatGPT", "Herkunft: openai-mcp 1.0.0 · OAuth: ChatGPT", null],
      ["Teilpunkt abgehakt", "über my-agent", "Herkunft: my-agent 0.3", null],
      ["Status: in Arbeit", "über Claude Code", "Herkunft: claude-code 2.1.0 · OAuth: Claude Code (cotrack)", "https://claude.ai/code/session_01VIA"],
      ["angelegt", null, null, null],
    ]);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("history: changes from two clients within minutes stay two rows, each with its origin (D47)", async () => {
    const ref = await byAi({ title: "Zwei Clients" });
    await api(`/projects/${p}/items/${ref}`, { method: "PATCH", token: AI, body: { title: "Zwei Clients, geändert" } });
    await api(`/projects/${p}/items/${ref}`, { method: "PATCH", token: AI, body: { status: "doing" } });
    // newest first: status and title by ChatGPT, the creation by Claude Code – all by the AI within five minutes
    const clients = [{ name: "openai-mcp", app: "ChatGPT" }, { name: "openai-mcp", app: "ChatGPT" }, { name: "claude-code", version: "2.1.0" }];
    const { page, ctx, errors } = await open(p);
    await page.route((url) => url.pathname.endsWith(`/items/${ref}/events`), async (route) => {
      try {
        const res = await route.fetch();
        const body = await res.json();
        body.events.forEach((e, i) => { if (clients[i]) e.data = { ...(e.data || {}), client: clients[i] }; });
        await route.fulfill({ response: res, json: body });
      } catch {}
    });
    await page.goto(`${BASE}/?t=${Math.random()}#${p}/${ref}`);
    await page.waitForSelector("dialog[open] .ihist");
    await page.click("dialog[open] .ihist summary");
    await page.waitForSelector("dialog[open] .ihist-tab");
    const rows = await page.$$eval("dialog[open] .ihist-tab tr", (trs) => trs.map((tr) =>
      [tr.querySelector("td.a").textContent, tr.querySelector("td.s .via")?.textContent ?? null]));
    assert.deepEqual(rows, [["Status: in Arbeit, Titel", "über ChatGPT"], ["angelegt", "über Claude Code"]]);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("reloads by itself when a newer version is live and nothing is open", async () => {
    let fake = null; // the API starts naming another version once the page is up
    const { page, ctx } = await open(p, { apiHeader: () => fake });
    await page.waitForSelector("li.item");
    // the reload is allowed once a minute per tab – clear the mark a previous test may have left
    await page.evaluate(() => sessionStorage.removeItem("cotrack.reloadAt"));
    await page.evaluate(() => { window.__before = true; }); // gone only when a new document was loaded
    fake = "ffffffff";
    // the next poll (every 4 s) notices it
    await page.waitForFunction(() => !window.__before && document.readyState === "complete", null, { timeout: 15000 });
    await ctx.close();
  });

  it("closing a page while its routed requests are in flight leaves no unhandled error (A133)", async () => {
    const seen = [];
    const note = (e) => seen.push(String(e?.message || e));
    process.on("unhandledRejection", note);
    try {
      for (let i = 0; i < 6; i++) {
        const { page, ctx } = await open(p, { apiHeader: () => null, serve: (html) => html });
        await page.waitForSelector("li.item");
        // many API requests and a reload of the page itself, then close at once – the handlers are still fetching
        page.evaluate(() => { for (let k = 0; k < 20; k++) fetch("/api/projects").catch(() => {}); location.reload(); }).catch(() => {});
        await page.waitForTimeout(i * 15);
        await ctx.close();
      }
      await new Promise((r) => setTimeout(r, 500));
    } finally { process.off("unhandledRejection", note); }
    assert.deepEqual(seen, []);
  });

  it("does not reload while quick add holds a title without the focus, and does once it is empty", async () => {
    let fake = null;
    const { page, ctx } = await open(p, { apiHeader: () => fake });
    await page.waitForSelector("li.item");
    await page.evaluate(() => sessionStorage.removeItem("cotrack.reloadAt"));
    // a title typed into quick add, then the focus went elsewhere
    await page.evaluate(() => { const t = document.querySelector("#addTitle"); t.value = "Halb getippt"; t.blur(); window.__before = true; });
    fake = "ffffffff";
    await page.waitForFunction(() => /aktualisiert/.test(document.querySelector("#toast")?.textContent || ""), null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__before && document.querySelector("#addTitle").value), "Halb getippt", "title kept, no reload");
    await page.evaluate(() => { document.querySelector("#addTitle").value = ""; });
    await page.waitForFunction(() => !window.__before && document.readyState === "complete", null, { timeout: 15000 });
    await ctx.close();
  });

  it("an outdated page with an open dialog does not reload, and its save is refused", async () => {
    const ref = (await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Veraltet", source: TWO } })).body.item.ref;
    // a page from an older version: same code, different version
    const { page, ctx } = await open(`${p}/${ref}`, { noAutoReload: true,
      serve: (html) => html.replace(/const UI_VERSION = "[0-9a-f]{8}"/, 'const UI_VERSION = "00000000"') });
    await page.waitForSelector("dialog[open] .src-input");
    await page.evaluate(() => { window.__before = true; });
    await page.fill("dialog[open] .src-input", "https://example.com/neu");
    await page.click("dialog[open] button.primary");
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => window.__before), true, "no reload while the dialog is open – the input stays");
    assert.equal(await page.locator("dialog[open] .src-input").count(), 1);
    const toast = await page.textContent("#toast");
    assert.match(toast, /nicht gespeichert/);
    assert.equal(await page.locator("#toast button").count(), 1, "the toast offers a reload");
    assert.equal((await item(p, ref)).source, TWO, "nothing was saved");
    await ctx.close();
  });

  // A monitor turned upright (the user's: 1193 × 1770), German labels and two-digit counts.
  describe("portrait monitor", () => {
    const UPRIGHT = { width: 1193, height: 1770 };
    let lp;
    before(async () => {
      lp = await freshProject("ui-layout");
      for (const [kind, n] of [["D", 12], ["A", 14], ["I", 12], ["W", 7]]) {
        for (let i = 1; i <= n; i++) await api(`/projects/${lp}/items`, { method: "POST", body: { kind, title: `${kind} Punkt ${i}` } });
      }
    });
    const topBar = (page) => page.evaluate(() => ({
      inTop: document.querySelector("#bar").parentElement === document.querySelector(".top"),
      menuRight: document.querySelector("#menuBtn").getBoundingClientRect().right,
      width: innerWidth, pageWidth: document.documentElement.scrollWidth,
    }));

    it("fits the filter bar into the top bar in one row, with ☰ on screen", async () => {
      const { page, ctx, errors } = await open(lp, { viewport: UPRIGHT });
      await page.waitForSelector("#kindChips .tg");
      let t = await topBar(page);
      assert.equal(t.inTop, true, "one row: the filter bar sits in the top bar (a little tighter)");
      assert.ok(t.menuRight <= t.width, `☰ ends at ${t.menuRight}px in a ${t.width}px window`);
      assert.equal(t.pageWidth, t.width, "no sideways scrolling");
      // the open search needs more room: the bar goes into its own row instead of pushing ☰ out
      await page.click("#searchBtn");
      t = await topBar(page);
      assert.ok(t.menuRight <= t.width, `with the search open ☰ ends at ${t.menuRight}px`);
      assert.equal(await page.evaluate(() => document.activeElement?.id), "search", "the field keeps the cursor");
      await page.keyboard.type("Punkt");
      await page.waitForTimeout(400);
      assert.equal(await page.inputValue("#search"), "Punkt");
      assert.deepEqual(errors, []);
      await ctx.close();
    });

    it("keeps the filter bar in its own row when even the tighter top bar is too narrow", async () => {
      const { page, ctx } = await open(lp, { viewport: { width: 1100, height: 1700 } });
      await page.waitForSelector("#kindChips .tg");
      const t = await topBar(page);
      assert.equal(t.inTop, false);
      assert.ok(t.menuRight <= t.width);
      await ctx.close();
    });

    it("compact board: a category sharing a column ends after its items, no empty box above the next one", async () => {
      const { page, ctx } = await open(lp, { viewport: UPRIGHT, dense: true });
      await page.waitForSelector("#board.fit .fitcol section.col li.item");
      const boxes = await page.evaluate(() => [...document.querySelectorAll("#board .fitcol")]
        .filter((col) => col.children.length > 1)
        .flatMap((col) => [...col.children].map((s) => {
          // where its content ends: the last item plus the list's padding (the list itself may be stretched)
          const ul = s.querySelector(".items"), last = ul.lastElementChild;
          return { kind: s.dataset.kind, bottom: s.getBoundingClientRect().bottom,
            content: last.getBoundingClientRect().bottom + parseFloat(getComputedStyle(ul).paddingBottom) };
        })));
      assert.ok(boxes.length >= 2, "at least one column holds two categories");
      for (const b of boxes) assert.ok(b.bottom <= b.content + 4, `${b.kind}: box ends at ${b.bottom}px, its items at ${b.content}px`);
      await ctx.close();
    });
  });

  // A tablet: the user's Redmi Pad 2 Pro, about 1280 × 800 CSS px, minus the browser's bars – long titles, a long category.
  describe("tablet", () => {
    const LAND = { width: 1280, height: 720 }, PORT = { width: 800, height: 1200 };
    const LONG = "Impressum und Datenschutzerklärung an die neue Adresse anpassen";
    let tp;
    before(async () => {
      tp = await freshProject("ui-tablet");
      for (const [kind, n] of [["D", 3], ["A", 30], ["I", 4], ["W", 2]]) {
        for (let i = 1; i <= n; i++) await api(`/projects/${tp}/items`, { method: "POST", body: { kind, title: `${LONG} ${i}` } });
      }
    });
    const board = (page) => page.evaluate(() => {
      const cols = [...document.querySelectorAll("#board section.col")], a = document.querySelector('#board section.col[data-kind="A"] .items');
      return { layout: document.querySelector("#board").className, page: document.documentElement.scrollHeight - innerHeight,
        lefts: new Set(cols.map((s) => Math.round(s.getBoundingClientRect().left))).size, scrolls: a.scrollHeight > a.clientHeight + 1 };
    });

    it("landscape: every category scrolls on its own, the others stay in view (A136)", async () => {
      const { page, ctx, errors } = await open(tp, { viewport: LAND });
      await page.waitForSelector("#board section.col li.item");
      const b = await board(page);
      assert.match(b.layout, /\bfit\b/);
      assert.equal(b.lefts, 4, "four categories side by side");
      assert.ok(b.page <= 0, `the page itself does not scroll (${b.page}px)`);
      assert.ok(b.scrolls, "the long category scrolls inside its column");
      const top = () => page.evaluate(() => document.querySelector('#board section.col[data-kind="D"]').getBoundingClientRect().top);
      const before = await top();
      await page.mouse.move(400, 500); // over the second column (A)
      await page.mouse.wheel(0, 900);
      await page.waitForTimeout(300);
      assert.ok(await page.evaluate(() => document.querySelector('#board section.col[data-kind="A"] .items').scrollTop) > 0, "A scrolled");
      assert.equal(await top(), before, "D did not move");
      assert.deepEqual(errors, []);
      await ctx.close();
    });

    it("portrait: two columns that scroll on their own; a phone held sideways keeps the scrolling page", async () => {
      let { page, ctx } = await open(tp, { viewport: PORT });
      await page.waitForSelector("#board section.col li.item");
      let b = await board(page);
      assert.match(b.layout, /\bfit\b/);
      assert.equal(b.lefts, 2);
      await ctx.close();
      ({ page, ctx } = await open(tp, { viewport: { width: 844, height: 390 } }));
      await page.waitForSelector("#board section.col li.item");
      b = await board(page);
      assert.match(b.layout, /\bpage\b/, "too low for columns that scroll");
      await ctx.close();
    });

    it("density: one button steps through cards → whole title → one line and remembers it (A135)", async () => {
      const { page, ctx, errors } = await open(tp, { viewport: LAND });
      await page.waitForSelector("#board li.item");
      const look = () => page.evaluate(() => {
        const li = document.querySelector('#board section.col[data-kind="A"] li.item'), t = li.querySelector(".title");
        const r = li.getBoundingClientRect(), last = [...t.getClientRects()].pop();
        return { cls: li.className, saved: localStorage.getItem("cotrack.dense"), label: document.querySelector("#denseBtn").getAttribute("aria-label"),
          desc: !!li.querySelector(".desc, .meta"), cut: getComputedStyle(t).whiteSpace === "nowrap" && t.scrollWidth > t.clientWidth + 1,
          lines: t.getClientRects().length, inside: last.bottom <= r.bottom && last.right <= r.right };
      });
      let s = await look();
      assert.ok(!/\bdense\b/.test(s.cls), "starts with cards");
      assert.match(s.label, /Karten.*Kompakt, ganzer Titel/);
      await page.click("#denseBtn");
      s = await look();
      assert.match(s.cls, /\bdense\b.*\bwrap\b/);
      assert.equal(s.saved, "wrap");
      assert.equal(s.desc, false, "no description, no pills");
      assert.equal(s.cut, false, "the title is not cut");
      assert.ok(s.lines >= 2 && s.inside, `the whole title over ${s.lines} lines inside the item`);
      await page.click("#denseBtn");
      s = await look();
      assert.match(s.cls, /\bdense\b/);
      assert.ok(!/\bwrap\b/.test(s.cls));
      assert.equal(s.saved, "1", "one line – stored as before, so older pages and this one agree");
      assert.equal(s.cut, true, "one line: the long title is cut");
      await page.reload();
      await page.waitForSelector("#board li.item.dense");
      await page.click("#denseBtn");
      s = await look();
      assert.ok(!/\bdense\b/.test(s.cls), "back to cards");
      assert.equal(s.saved, null);
      assert.deepEqual(errors, []);
      await ctx.close();
    });

    it("one line: a title that does not fit shows its short label, one that fits stays (A138)", async () => {
      // four categories, so the columns are narrow on the tablet and wide on a large screen
      const sp = await freshProject("ui-short"), MID = "Impressum und Datenschutz anpassen";
      await api(`/projects/${sp}/items`, { method: "POST", body: { kind: "A", title: MID, short: "Impressum" } });
      await api(`/projects/${sp}/items`, { method: "POST", body: { kind: "A", title: `${MID} ohne Kurzform` } });
      await api(`/projects/${sp}/items`, { method: "POST", body: { kind: "A", title: "Kurz genug", short: "Anderes Label" } });
      for (const kind of ["D", "I", "W"]) await api(`/projects/${sp}/items`, { method: "POST", body: { kind, title: "Noch einer" } });
      const titles = (page) => page.evaluate(() => [...document.querySelectorAll('#board section.col[data-kind="A"] li.item')]
        .map((li) => ({ text: li.querySelector(".title").textContent, tip: li.title })));
      const { page, ctx, errors } = await open(sp, { viewport: LAND, storage: { "cotrack.dense": "1" } });
      await page.waitForSelector("#board li.item.dense");
      let t = await titles(page);
      assert.deepEqual(t.map((x) => x.text), ["Impressum", `${MID} ohne Kurzform`, "Kurz genug"]);
      assert.equal(t[0].tip, MID, "the tooltip keeps the whole title");
      // wide enough for the title: it comes back
      await page.setViewportSize({ width: 2400, height: 900 });
      await page.waitForTimeout(400);
      t = await titles(page);
      assert.equal(t[0].text, MID);
      // the other compact step shows the whole title anyway
      await page.setViewportSize(LAND);
      await page.click("#denseBtn"); // line → cards
      await page.click("#denseBtn"); // → whole title
      await page.waitForSelector("#board li.item.wrap");
      t = await titles(page);
      assert.equal(t[0].text, MID);
      assert.deepEqual(errors, []);
      await ctx.close();
    });

    it("footer bar: off by default, ☰ turns it on for this device, its references open the item (A134)", async () => {
      const { page, ctx, errors } = await open(tp, { viewport: LAND });
      await page.waitForSelector("#board li.item");
      assert.equal(await page.isVisible(".footline"), false, "no bar by default");
      const fill = () => page.evaluate(() => innerHeight - document.querySelector("#board").getBoundingClientRect().bottom);
      const free = await fill();
      await page.click("#menuBtn");
      await page.click("dialog[open] button:text-is('Je Gruppe')");
      await page.waitForSelector(".footline.multi #footerText .reflink");
      assert.equal(await page.evaluate(() => localStorage.getItem("cotrack.boardFooter")), "multi");
      assert.equal(await page.evaluate(() => document.querySelector("#footerText").textContent.split("\n").length), 3, "one line per group: 👤, 💡, ⚠️");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      const foot = await page.evaluate(() => document.querySelector(".footline").offsetHeight);
      assert.ok(Math.abs(await fill() - free - foot) <= 2, "the board ends above the bar");
      const ref = await page.textContent("#footerText .reflink");
      await page.click("#footerText .reflink");
      await page.waitForSelector("dialog[open] input");
      assert.equal(await page.inputValue("dialog[open] input"), (await item(tp, ref)).title, `the bar's ${ref} opens ${ref}`);
      await page.keyboard.press("Escape");
      await page.reload();
      await page.waitForSelector(".footline.multi #footerText .reflink");
      await page.click("#menuBtn");
      await page.click("dialog[open] button:text-is('Aus')");
      await page.waitForTimeout(200);
      assert.equal(await page.isVisible(".footline"), false);
      assert.equal(await page.evaluate(() => localStorage.getItem("cotrack.boardFooter")), null);
      assert.deepEqual(errors, []);
      await ctx.close();
    });

    it("footer bar: references of categories with longer codes open too, other words stay text", async () => {
      // categories are instance-wide: one of its own, retired again at the end (it then shows only where it holds items)
      const kind = { code: "TBUG", name: "Fehler", actionable: true, sort_order: 90 };
      assert.equal((await api("/kinds", { method: "POST", body: kind })).status, 200);
      try {
        const fp = await freshProject("ui-footer");
        await api(`/projects/${fp}/items`, { method: "POST", body: { kind: "TBUG", title: "Absturz beim Speichern", short: "Absturz" } });
        await api(`/projects/${fp}/items`, { method: "POST", body: { kind: "W", title: "Export veraltet", short: "HTML5 Export" } });
        const { page, ctx } = await open(fp, { viewport: LAND, storage: { "cotrack.boardFooter": "single" } });
        await page.waitForSelector("#footerText .reflink");
        const links = await page.evaluate(() => [...document.querySelectorAll("#footerText .reflink")].map((b) => b.textContent));
        assert.deepEqual(links, ["TBUG1", "W1"], "TBUG1 is a link, HTML5 is not");
        await page.click("#footerText .reflink");
        await page.waitForSelector("dialog[open] input");
        assert.equal(await page.inputValue("dialog[open] input"), "Absturz beim Speichern");
        await ctx.close();
      } finally {
        await api("/kinds", { method: "POST", body: { ...kind, active: false } });
      }
    });
  });

  it("Ketten: the order within the columns avoids crossing arrows (A160)", async () => {
    const dp = await freshProject("ui-deps-cross");
    const add = async (kind, title, waiting_on) =>
      (await api(`/projects/${dp}/items`, { method: "POST", body: { kind, title, ...(waiting_on ? { waiting_on } : {}) } })).body.item.ref;
    // the chain from VB that crossed: starting cards that stand further right (A45, A103) sank to the bottom
    const a107 = await add("A", "Start erledigt");
    const w12 = await add("W", "W zwölf", a107), w15 = await add("W", "W fünfzehn", a107); await add("W", "W achtzehn", a107);
    const d19 = await add("D", "Fristen"), w9 = await add("W", "Zugänge"), w13 = await add("W", "Vor Aktivierung");
    const a45 = await add("A", "AVV"), a103 = await add("A", "Fassung");
    await add("D", "Kontexte", `${d19}, ${w13}, ${w9}`);
    const a38 = await add("A", "Gate", `${w12}, ${a103}`);
    await add("A", "Mailversand", `${a45}, ${d19}, ${w15}`);
    await add("D", "Annahmen", a38);
    assert.equal((await api(`/projects/${dp}/items/${a107}`, { method: "PATCH", body: { status: "done" } })).status, 200);
    const { page, ctx, errors } = await open(dp, { viewport: { width: 1400, height: 900 }, storage: { "cotrack.mode": "deps" } });
    await page.waitForSelector("#deps .dg-chain");
    // crossings between neighbouring columns, counted from the drawn order (stops of longer arrows included)
    const crossings = await page.evaluate(() => {
      const ch = deps.chains[0], col = new Map(), pos = new Map();
      ch.cols.forEach((c, i) => c.forEach((x, j) => { col.set(x, i); pos.set(x, j); }));
      const arrows = ch.edges.filter((e) => !e.back && e.a !== e.b).flatMap((e) => {
        const pts = [e.a, ...e.via, e.b];
        return pts.slice(1).map((q, n) => [pts[n], q]);
      });
      let n = 0;
      for (let i = 0; i < arrows.length; i++) for (let j = i + 1; j < arrows.length; j++) {
        const [a, b] = arrows[i], [c, d] = arrows[j];
        if (col.get(a) === col.get(c) && (pos.get(a) - pos.get(c)) * (pos.get(b) - pos.get(d)) < 0) n++;
      }
      return n;
    });
    assert.equal(crossings, 0, "this chain can be drawn without crossings");
    // a large chain whose crossings cannot all be avoided stays quick (it is ordered while the page renders)
    const ms = await page.evaluate(() => {
      let seed = 1;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const cols = [0, 1, 2].map((c) => Array.from({ length: 40 }, (_, i) => ({ key: `c${c}:${i}`, post: new Set() })));
      const lpre = new Map(cols.flat().map((x) => [x, []]));
      for (let c = 1; c < 3; c++) for (const x of cols[c]) for (let k = 0; k < 7; k++) {
        const p = cols[c - 1][Math.floor(rnd() * 40)];
        if (!lpre.get(x).includes(p)) { lpre.get(x).push(p); p.post.add(x); }
      }
      const t = performance.now();
      depsOrder(cols, lpre);
      return performance.now() - t;
    });
    assert.ok(ms < 1000, `120 cards with about 500 arrows are ordered in ${Math.round(ms)} ms`);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("Ketten: sort menu orders the chains, the chips in „Auffällig“ filter them (D41)", async () => {
    const dp = await freshProject("ui-deps");
    const add = async (body) => (await api(`/projects/${dp}/items`, { method: "POST", body: { kind: "A", ...body } })).body.item.ref;
    // chain 1: A1 ← A2 ← A3 (A1 holds up two, one directly); chain 2: A4 ← A5, A4 ← A6 (two directly); chain 3: A7 done ← A8 (free)
    const a1 = await add({ title: "Eins" }); const a2 = await add({ title: "Zwei", waiting_on: a1 }); await add({ title: "Drei", waiting_on: a2 });
    const a4 = await add({ title: "Vier" }); await add({ title: "Fünf", waiting_on: a4, benefit: "high" }); await add({ title: "Sechs", waiting_on: a4 });
    const a7 = await add({ title: "Sieben" }); await add({ title: "Acht", waiting_on: a7 });
    // chains 4 and 5: equal up to the due date (4b) – A9 is due soon, A11 has no date
    const soon = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
    const a9 = await add({ title: "Neun", due: soon }); await add({ title: "Zehn", waiting_on: a9 });
    const a11 = await add({ title: "Elf" }); await add({ title: "Zwölf", waiting_on: a11 });
    assert.equal((await api(`/projects/${dp}/items/${a7}`, { method: "PATCH", body: { status: "done" } })).status, 200);
    const { page, ctx, errors } = await open(dp, { storage: { "cotrack.mode": "deps" } });
    await page.waitForSelector("#deps .dg-chain");
    // each chain by its smallest reference
    const order = () => page.evaluate(() => [...document.querySelectorAll("#deps .dg-chain")].map((c) =>
      [...c.querySelectorAll("[data-key]")].map((el) => el.dataset.key.split(":").pop()).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0]));
    assert.deepEqual(await order(), ["A7", "A4", "A1", "A9", "A11"],
      "Wichtig: free first, then what holds up most counted behind (A1 = A4 = 2), then benefit (A5 high), then due date, then the number");
    assert.equal(await page.isVisible("#sortBtn"), true, "the sort button is there in Ketten");
    await page.click("#sortBtn");
    assert.deepEqual(await page.$$eval("#sortPop [role=menuitemradio] .sl", (b) => b.map((x) => x.textContent)),
      ["Wichtig", "Nummer", "Größe", "Zuletzt geändert", "Fälligkeit", "Nutzen"]);
    await page.click("#sortPop [role=menuitemradio]:has(.sl:text-is('Nummer'))");
    assert.deepEqual(await order(), ["A1", "A4", "A7", "A9", "A11"]);
    assert.equal(await page.evaluate(() => localStorage.getItem("cotrack.depsSort")), "num");
    assert.equal(await page.evaluate(() => localStorage.getItem("cotrack.sort")), null, "the board's order stays");
    await page.click("#sortBtn");
    await page.click("#sortPop [role=menuitemradio]:has(.sl:text-is('Nutzen'))");
    assert.deepEqual(await order(), ["A4", "A7", "A1", "A9", "A11"], "the chain with the high benefit first, the rest by Wichtig");
    // filter: "Frei" → only the chain with the freed item, again → all; the panel stays folded
    await page.click("#deps .dg-fchip[data-note=freed]");
    assert.deepEqual(await order(), ["A7"]);
    assert.equal(await page.getAttribute("#deps .dg-fchip[data-note=freed]", "aria-pressed"), "true");
    assert.equal(await page.evaluate(() => document.querySelector("#deps .dg-side").open), false, "a chip does not unfold the panel");
    assert.match(await page.textContent("#deps .dg-head"), /1 Kette .*nur „Frei“/);
    await page.click("#deps .dg-unfilter");
    assert.equal((await order()).length, 5);
    // the board keeps its own menu
    await page.reload();
    await page.waitForSelector("#deps .dg-chain");
    assert.deepEqual(await order(), ["A4", "A7", "A1", "A9", "A11"], "remembered on this device");
    await page.click("#modeSwitch [data-mode=board]");
    await page.click("#sortBtn");
    assert.equal(await page.locator("#sortPop [role=menuitemradio]").count(), 4);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("project picker: as wide as its longest row but at most 380px, long repositories are cut, the width stays while filtering", async () => {
    const long = "SehrLangerOrganisationsname/ein-extrem-langer-repository-name-der-nicht-in-das-menue-passt";
    const q = await freshProject("ui-pick", { repo: long });
    for (const viewport of [{ width: 1000, height: 900 }, { width: 425, height: 800 }]) {
      const { page, ctx, errors } = await open(q, { viewport });
      await page.waitForSelector("#projectBtn");
      await page.click("#projectBtn");
      await page.waitForSelector("#projectPop:not([hidden])");
      const box = () => page.evaluate(() => {
        const pop = document.querySelector("#projectPop").getBoundingClientRect();
        const repo = [...document.querySelectorAll("#projectList .psel-repo")].find((el) => el.textContent.startsWith("SehrLanger"));
        return { width: pop.width, right: pop.right, cut: repo ? repo.scrollWidth > repo.clientWidth : null, title: repo?.title };
      });
      const all = await box();
      assert.ok(all.width <= 380.5, `the list is ${all.width}px wide (${viewport.width}px window)`);
      assert.ok(all.right <= viewport.width, "stays on screen");
      assert.equal(all.cut, true, "the long repository is cut");
      assert.equal(all.title, long, "its full name is the tooltip");
      await page.fill("#projectSearch", q);
      await page.waitForTimeout(100);
      assert.equal((await box()).width, all.width, "same width while filtering");
      // the window gets narrower while the list is open (phone turned): it follows
      await page.setViewportSize({ width: 340, height: 800 });
      const narrow = await box();
      assert.ok(narrow.right <= 340, `after narrowing the list ends at ${narrow.right}px in a 340px window`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  });

  it("an open, empty search does not swallow the first click on a category toggle (A107)", async () => {
    const slug = await freshProject("ui-search");
    await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title: "Aufgabe offen" } });
    await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "I", title: "Idee offen" } });
    const { page, ctx, errors } = await open(slug);
    await page.waitForSelector("#kindChips .tg");
    await page.click("#searchBtn");
    await page.waitForSelector("#searchBox.open");
    // a real click with the time a hand needs: the search loses the focus on mousedown, closes and the toggles move
    await page.locator('#kindChips .tg[data-kind="I"]').click({ delay: 80 });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => document.querySelector('#kindChips .tg[data-kind="I"]').getAttribute("aria-pressed")), "true", "the first click sets the filter");
    assert.equal(await page.evaluate(() => document.querySelector("#searchBox").classList.contains("open")), false, "the empty search closed");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("filters per project: view, Du/KI and category come back when the project is opened again", async () => {
    const small = await freshProject("ui-fsmall"), big = await freshProject("ui-fbig");
    for (const slug of [small, big]) {
      await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title: "Aufgabe offen" } });
      await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "I", title: "Idee offen" } });
    }
    const { page, ctx, errors } = await open(small);
    await page.waitForSelector("#kindChips .tg");
    const pressed = (sel) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.view || b.dataset.owner || b.dataset.kind), sel);
    const filters = async () => ({ view: await pressed("#viewChips button"), owner: await pressed("#ownerChips [data-owner]"), kind: await pressed("#kindChips .tg") });
    const go = async (slug) => { await page.evaluate((x) => { location.hash = x; }, slug); await page.waitForTimeout(500); };
    assert.deepEqual(await filters(), { view: ["open"], owner: [], kind: [] }, "a project without a record starts with the open items");
    // small project: everything, only ideas
    await page.click('#viewChips [data-view="all"]');
    await page.click('#kindChips .tg[data-kind="I"]');
    assert.deepEqual(await filters(), { view: ["all"], owner: [], kind: ["I"] });
    // the other project has its own: nothing carries over, then it gets its own choice (Du, open)
    await go(big);
    assert.deepEqual(await filters(), { view: ["open"], owner: [], kind: [] }, "the other project is not touched");
    await page.click('#ownerChips [data-owner="user"]');
    assert.deepEqual(await filters(), { view: ["open"], owner: ["user"], kind: [] });
    // back: each project shows what it showed the last time
    await go(small);
    assert.deepEqual(await filters(), { view: ["all"], owner: [], kind: ["I"] });
    await go(big);
    assert.deepEqual(await filters(), { view: ["open"], owner: ["user"], kind: [] });
    // and after a reload
    await page.reload();
    await page.waitForSelector("#kindChips .tg");
    assert.deepEqual(await filters(), { view: ["open"], owner: ["user"], kind: [] }, "reload keeps the project's filters");
    await go(small);
    assert.deepEqual(await filters(), { view: ["all"], owner: [], kind: ["I"] });
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("density and sort per project (D45): each project keeps its own, one without a record follows the device's last choice", async () => {
    const a = await freshProject("ui-da"), b = await freshProject("ui-db"), c = await freshProject("ui-dc");
    for (const slug of [a, b, c]) await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title: "Aufgabe" } });
    const { page, ctx, errors } = await open(a);
    await page.waitForSelector("li.item");
    const look = () => page.evaluate(() => ({ density: state.density, sort: state.sort, dense: document.querySelector("#denseBtn").classList.contains("on"),
      sortOn: document.querySelector("#sortBtn").classList.contains("on") }));
    const go = async (slug) => { await page.evaluate((x) => { location.hash = x; }, slug); await page.waitForTimeout(500); };
    const sortBy = async (name) => { await page.click("#sortBtn"); await page.click(`#sortPop [role=menuitemradio]:has-text('${name}')`); };
    // a: one line, sorted by change
    await page.click("#denseBtn"); await page.click("#denseBtn");
    await sortBy("Zuletzt geändert");
    assert.deepEqual(await look(), { density: "line", sort: "changed", dense: true, sortOn: true });
    // b has no record: it follows the device's last choice, then gets its own (cards, by number)
    await go(b);
    assert.deepEqual(await look(), { density: "line", sort: "changed", dense: true, sortOn: true }, "no record: the device's last choice");
    await page.click("#denseBtn");
    await sortBy("Nummer");
    assert.deepEqual(await look(), { density: "", sort: "num", dense: false, sortOn: false });
    // "Alle Projekte" is a project of its own here too
    await go("*");
    await page.click("#denseBtn");
    assert.equal((await look()).density, "wrap");
    // back and forth: each shows what it showed the last time
    await go(a);
    assert.deepEqual(await look(), { density: "line", sort: "changed", dense: true, sortOn: true }, "a keeps one line and its sort");
    await go(b);
    assert.deepEqual(await look(), { density: "", sort: "num", dense: false, sortOn: false }, "b keeps cards and number");
    await go("*");
    assert.equal((await look()).density, "wrap", "Alle Projekte keeps its own");
    // after a reload, and a record from before D45 (only view/owner/kind) falls back to the device as well
    await page.evaluate((x) => { const all = JSON.parse(localStorage.getItem("cotrack.filters")); all[x] = { view: "open", owner: "", kind: "" }; localStorage.setItem("cotrack.filters", JSON.stringify(all)); }, c);
    await page.reload();
    await page.waitForSelector("#kindChips .tg");
    assert.equal((await look()).density, "wrap", "reload keeps Alle Projekte's density");
    await go(a);
    assert.deepEqual(await look(), { density: "line", sort: "changed", dense: true, sortOn: true }, "reload keeps a's");
    await go(c);
    assert.deepEqual(await look(), { density: "wrap", sort: "num", dense: true, sortOn: false }, "an old record: density and sort from the device");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("connected apps (W7): the menu lists an OAuth connection and ends it; the AI token gets no entry", async () => {
    const app = await oauthConnect("Browser app");
    const { page, ctx, errors } = await open(p);
    await page.waitForSelector("#kindChips .tg");
    await page.click("#menuBtn");
    await page.click('dialog[open] button:has-text("Verbundene Apps")');
    const row = page.locator("dialog[open] .conn", { hasText: "Browser app" });
    await row.waitFor();
    assert.match(await row.innerText(), /app\.example · zuletzt aktiv/);
    await row.locator("button").click();
    await page.waitForFunction(() => ![...document.querySelectorAll("dialog[open] .conn")].some((el) => el.textContent.includes("Browser app")));
    assert.equal(await mcpStatus(app.access_token), 401, "the app is cut off at once");
    assert.deepEqual(errors, []);
    await ctx.close();

    // Signed in with the AI token: managing connections is the human's.
    const ai = await open(p, { storage: { "cotrack.token": AI } });
    await ai.page.waitForSelector("#kindChips .tg");
    await ai.page.click("#menuBtn");
    await ai.page.waitForSelector("dialog[open] .menu-list");
    assert.equal(await ai.page.locator('dialog[open] button:has-text("Verbundene Apps")').count(), 0);
    await ai.ctx.close();
  });

  it("filters per project: a project replaced by the first one (archived while open) shows the filters of the new one", async () => {
    const gone = await freshProject("ui-fgone"), next = await freshProject("ui-fnext");
    const { page, ctx, errors } = await open(gone, { storage: { "cotrack.filters": JSON.stringify({ [gone]: { view: "all", owner: "ai", kind: "" }, [next]: { view: "closed", owner: "", kind: "" } }) } });
    await page.waitForSelector("#kindChips .tg");
    const view = () => page.evaluate(() => [...document.querySelectorAll("#viewChips button")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.view));
    assert.deepEqual(await view(), ["all"]);
    assert.equal((await api(`/projects/${gone}`, { method: "PATCH", body: { archived: true } })).status, 200);
    await page.waitForFunction((slug) => location.hash === "#" + slug || document.querySelector("#projectBtn")?.getAttribute("aria-label")?.includes(slug), next, { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => [...document.querySelectorAll("#viewChips button")].some((b) => b.getAttribute("aria-pressed") === "true" && b.dataset.view !== "all"), null, { timeout: 15000 });
    assert.deepEqual(await view(), ["closed"], "the new project's own view, not the archived one's");
    await page.waitForFunction(() => !document.querySelector('#ownerChips [aria-pressed="true"]'), null, { timeout: 15000 }).catch(() => {}); // the bar follows with the next render
    assert.equal(await page.evaluate(() => document.querySelector('#ownerChips [aria-pressed="true"]')?.dataset.owner || ""), "", "no Du/KI of the archived project");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // Labels (D48): the filter shows only in a project that has labels; one or several filter the board; a label on a card filters to it;
  // the search finds labels; the edit dialog suggests labels by part of the name and creates new ones; ✎ merges two labels.
  const refsShown = (page) => page.$$eval("li.item .ref", (els) => els.map((e) => e.textContent).sort());
  it("labels: the filter appears only with labels, filters by one or several, a card's label filters to it, the search finds them", async () => {
    const none = await freshProject("ui-nolbl");
    await api(`/projects/${none}/items`, { method: "POST", body: { kind: "A", title: "Ohne Label" } });
    const a = await open(none);
    await a.page.waitForSelector("li.item");
    await a.page.waitForTimeout(300);
    assert.equal(await a.page.evaluate(() => document.querySelector("#labelBox").hidden), true, "no labels: no filter in the bar");
    await a.ctx.close();

    const slug = await freshProject("ui-lbl");
    const add = async (title, labels) => (await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title, labels } })).body.item.ref;
    const mm = await add("Stollen graben", "megaminer"), sw = await add("Sterne zeichnen", "starworlds"), both = await add("Gemeinsames Menü", "megaminer starworlds");
    const plain = await add("Ohne alles", "");
    const { page, ctx, errors } = await open(slug);
    await page.waitForSelector("li.item");
    await page.waitForFunction(() => !document.querySelector("#labelBox").hidden);
    assert.deepEqual(await refsShown(page), [mm, sw, both, plain].sort());
    // the menu: every label with its open count
    await page.click("#labelBtn");
    await page.waitForSelector("#labelPop:not([hidden]) [role=menuitemcheckbox]");
    assert.deepEqual(await page.$$eval("#labelPop [role=menuitemcheckbox]", (els) => els.map((e) => e.textContent)), ["#megaminer2", "#starworlds2"]);
    assert.equal(await page.$eval("#labelPop", (p) => [...p.childNodes].some((n) => n.nodeType === 3)), false, "no stray text (a null shown as \"null\")");
    await page.click('#labelPop [role=menuitemcheckbox]:has-text("#megaminer")');
    assert.deepEqual(await refsShown(page), [mm, both].sort(), "one label: only its items");
    assert.equal(await page.textContent("#labelBtn"), "#megaminer");
    await page.click('#labelPop [role=menuitemcheckbox]:has-text("#starworlds")');
    assert.deepEqual(await refsShown(page), [mm, sw, both].sort(), "several labels: items with any of them");
    assert.equal(await page.textContent("#labelBtn"), "# 2");
    await page.click("#labelPop .lp-clear");
    assert.deepEqual(await refsShown(page), [mm, sw, both, plain].sort());
    await page.click('#labelPop [role=menuitemcheckbox]:has-text("#megaminer")');
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.querySelector("#labelPop").hidden), true, "Escape closes the menu after a click in it");
    await page.click("#labelBtn");
    await page.click("#labelPop .lp-clear");
    await page.keyboard.press("Escape");
    // a label on a card: only that label
    await page.click(`li.item:has(.ref:text-is("${sw}")) .pill.lbl`);
    assert.deepEqual(await refsShown(page), [sw, both].sort(), "the card's label filters to it");
    assert.equal(await page.getAttribute("#labelBtn", "aria-pressed"), "true");
    // kept for the project
    await page.reload();
    await page.waitForSelector("li.item");
    await page.waitForFunction(() => document.querySelector("#labelBtn").textContent === "#starworlds");
    assert.deepEqual(await refsShown(page), [sw, both].sort(), "the label filter comes back with the project");
    await page.click("#labelBtn");
    await page.click("#labelPop .lp-clear");
    await page.keyboard.press("Escape");
    // the search covers labels: part of a name, or "#" for labels only
    await page.click("#searchBtn");
    await page.fill("#search", "miner");
    await page.waitForTimeout(400);
    assert.deepEqual(await refsShown(page), [mm, both].sort(), "the search finds part of a label");
    await page.fill("#search", "#star");
    await page.waitForTimeout(400);
    assert.deepEqual(await refsShown(page), [sw, both].sort(), "# searches the labels");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("labels: Next shows only the filtered label's items, and counts the AI's open items of it alone", async () => {
    const slug = await freshProject("ui-lblnext");
    const add = (title, owner, labels) => api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", owner, title, labels } });
    await add("Mein Spiel", "user", "spiel"); await add("Meine Grafik", "user", "grafik");
    await add("KI Spiel", "ai", "spiel"); await add("KI Grafik eins", "ai", "grafik"); await add("KI Grafik zwei", "ai", "grafik");
    const { page, ctx, errors } = await open(slug, { storage: { "cotrack.filters": JSON.stringify({ [slug]: { view: "open", owner: "", kind: "", labels: ["spiel"] } }) } });
    await page.waitForSelector("li.item");
    await page.click('[data-mode="next"]');
    await page.waitForSelector("#next .nx-head");
    const text = await page.textContent("#next");
    assert.match(text, /Mein Spiel/);
    assert.doesNotMatch(text, /Meine Grafik/, "the other label's item is not in the queue");
    assert.match(text, /KI: 1 offen/, "the AI's count follows the filter");
    assert.equal(await page.textContent("#next .nx-lbl"), "#spiel ×");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("labels: Ketten searches \"#…\" in the labels only, like the board; the history names a label change", async () => {
    const slug = await freshProject("ui-lbldeps");
    const add = async (body) => (await api(`/projects/${slug}/items`, { method: "POST", token: AI, body: { kind: "A", owner: "ai", ...body } })).body.item.ref;
    const a1 = await add({ title: "Spielstart", labels: "spiel" }); const a2 = await add({ title: "Level zwei", waiting_on: a1, labels: "spiel" });
    const a3 = await add({ title: "Grafik spiel-nah" }); const a4 = await add({ title: "Grafik fertig", waiting_on: a3, labels: "grafik" });
    const { page, ctx, errors } = await open(slug, { storage: { "cotrack.mode": "deps" } });
    await page.waitForSelector("#deps .dg-chain");
    const keys = () => page.$$eval("#deps [data-key]", (els) => els.map((el) => el.dataset.key.split(":").pop()).sort());
    await page.click("#searchBtn");
    await page.fill("#search", "#spiel");
    await page.waitForFunction(() => document.querySelectorAll("#deps .dg-chain").length === 1);
    assert.deepEqual(await keys(), [a1, a2].sort(), "only the chain with the label, not the title that contains the word");
    // a change of the labels is named in the item's history
    await api(`/projects/${slug}/items/${a4}`, { method: "PATCH", body: { labels: "grafik, spiel" } });
    const b = await open(`${slug}/${a4}`);
    await b.page.waitForSelector("dialog[open] .ihist");
    const rows = await histRows(b.page);
    assert.match(rows[0], /Labels/, `the newest row names the labels (${rows.join(" | ")})`);
    assert.deepEqual([...errors, ...b.errors], []);
    await ctx.close(); await b.ctx.close();
  });

  it("labels in the edit dialog: part of a name suggests the label, a new one is created, saving keeps them", async () => {
    const slug = await freshProject("ui-lbledit");
    await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title: "Schon da", labels: "megaminer, starworlds" } });
    const ref = (await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title: "Noch ohne" } })).body.item.ref;
    const { page, ctx, errors } = await open(`${slug}/${ref}`);
    await page.waitForSelector('dialog[open] .opt[data-field="labels"] > .ai-add');
    await page.waitForTimeout(300);
    await page.click('dialog[open] .opt[data-field="labels"] > .ai-add');
    const input = 'dialog[open] .opt[data-field="labels"] input[role=combobox]';
    const options = () => page.$$eval("#lbList [role=option]", (els) => els.map((e) => e.querySelector(".psel-name").textContent));
    await page.fill(input, "Miner");
    assert.deepEqual(await options(), ["#megaminer", "Neues Label: #miner"], "part of the name finds the label; a new one is offered last");
    assert.ok(await page.$$eval("#lbList .psel-name", (els) => els.every((e) => e.scrollWidth <= e.clientWidth)), "the suggestions are not cut in the half-wide field");
    await page.keyboard.press("Enter");
    await page.fill(input, "Grafik");
    assert.deepEqual(await options(), ["Neues Label: #grafik"]);
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.$$eval('dialog[open] .opt[data-field="labels"] .ai-chip-code', (els) => els.map((e) => e.textContent)), ["#megaminer", "#grafik"]);
    await page.click("dialog[open] button.primary");
    await page.waitForTimeout(600);
    assert.equal((await item(slug, ref)).labels, "megaminer,grafik");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("labels: ✎ renames a label everywhere, a name that exists merges after asking", async () => {
    const slug = await freshProject("ui-lblren");
    const one = (await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title: "Eins", labels: "mega-miner" } })).body.item.ref;
    const two = (await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title: "Zwei", labels: "megaminer" } })).body.item.ref;
    const { page, ctx, errors } = await open(slug);
    await page.waitForFunction(() => !document.querySelector("#labelBox").hidden);
    await page.click("#labelBtn");
    await page.click('#labelPop .lp-row:has-text("#mega-miner") .lp-edit');
    await page.fill("#labelPop .lp-ren input", "megaminer");
    await page.keyboard.press("Enter");
    await page.waitForSelector("#ask[open]");
    assert.match(await page.textContent("#ask h3"), /#mega-miner mit #megaminer zusammenlegen/);
    await page.click("#ask button.primary");
    await page.waitForFunction(() => !document.querySelector("#labelPop .lp-ren") && document.querySelectorAll("#labelPop [role=menuitemcheckbox]").length === 1);
    assert.deepEqual(await page.$$eval("#labelPop [role=menuitemcheckbox]", (els) => els.map((e) => e.textContent)), ["#megaminer2"]);
    assert.deepEqual([(await item(slug, one)).labels, (await item(slug, two)).labels], ["megaminer", "megaminer"]);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // A170: on a phone the open search took the room of the sort and density buttons and squeezed them; now the row scrolls sideways.
  it("phone: the open search leaves the buttons beside it their size, the row scrolls sideways (A170)", async () => {
    const slug = await freshProject("ui-phonesearch");
    await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title: "Etwas", labels: "megaminer" } });
    const { page, ctx, errors } = await open(slug, { viewport: { width: 412, height: 915 } });
    await page.waitForSelector("li.item");
    await page.waitForFunction(() => !document.querySelector("#labelBox").hidden);
    const widths = () => page.evaluate(() => ["#sortBtn", "#denseBtn", "#searchBtn"].map((q) => Math.round(document.querySelector(q)?.getBoundingClientRect().width || 0)));
    const [sort0, dense0] = await widths();
    assert.ok(sort0 > 20 && dense0 > 20, `buttons are there (${sort0}, ${dense0})`);
    await page.click("#searchBtn");
    await page.waitForSelector("#searchBox.open");
    await page.fill("#search", "e");
    const [sort1, dense1] = await widths();
    assert.deepEqual([sort1, dense1], [sort0, dense0], "sort and density keep their width");
    const s = await page.evaluate(() => { const r = document.querySelector("#searchBox").getBoundingClientRect(); return Math.round(r.width); });
    assert.ok(s >= 130, `the search field keeps room to type (${s}px)`);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // A177: a column that is scrolled down gets its place back after every render; that scroll closed the menu after each tick.
  it("the label menu stays open while several labels are picked, also with a column scrolled down (A177)", async () => {
    const slug = await freshProject("ui-lblopen");
    for (const [kind, title, labels] of [["D", "Entscheiden", "spiel"], ["A", "Bauen", "spiel"], ["A", "Malen", "grafik"], ...Array.from({ length: 40 }, (_, i) => ["W", `Achtung ${i}`, i % 2 ? "grafik" : "spiel"])]) {
      await api(`/projects/${slug}/items`, { method: "POST", body: { kind, title, labels } });
    }
    const { page, ctx, errors } = await open(slug, { viewport: { width: 412, height: 915 } });
    await page.waitForSelector("li.item");
    await page.waitForFunction(() => !document.querySelector("#labelBox").hidden);
    await page.click('#kindChips [data-kind="W"]');
    await page.waitForTimeout(700);
    const down = () => page.evaluate(() => { const ul = document.querySelector('.col[data-kind="W"] .items'); ul.scrollTop = 300; return ul.scrollTop; });
    assert.ok(await down() > 100, "the column scrolls");
    await page.waitForTimeout(150);
    await page.click("#labelBtn");
    for (const l of ["#spiel", "#grafik", "#spiel"]) {
      await page.click(`#labelPop [role=menuitemcheckbox]:has-text("${l}")`, { timeout: 3000 });
      await page.waitForTimeout(250);
      assert.equal(await page.evaluate(() => document.querySelector("#labelPop").hidden), false, `still open after ${l}`);
    }
    // another filter starts the columns at the top, like the category and Du/KI
    assert.equal(await page.evaluate(() => document.querySelector('.col[data-kind="W"] .items').scrollTop), 0);
    // a change from elsewhere (the AI) arrives while it is open; the column keeps its place then
    await down();
    await api(`/projects/${slug}/items`, { method: "POST", token: AI, body: { kind: "A", title: "Von der KI", labels: "grafik" } });
    await page.waitForFunction(() => /Von der KI/.test(document.querySelector("#board").textContent), null, { timeout: 15000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => document.querySelector("#labelPop").hidden), false, "still open after a live update");
    assert.ok(await page.evaluate(() => document.querySelector('.col[data-kind="W"] .items').scrollTop) > 100, "a live update keeps the column's place");
    await page.mouse.click(200, 850);
    assert.equal(await page.evaluate(() => document.querySelector("#labelPop").hidden), true, "a tap beside it closes it");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // A176: a picked label took the room of 👤 🤖 and covered them. The bar now takes the first arrangement that fits.
  it("phone: nothing in the filter bar covers anything else; Du/KI moves up or becomes one button first (A176)", async () => {
    const slug = await freshProject("ui-tightbar");
    for (const [kind, title, owner] of [["A", "Meins", "user"], ["A", "Der KI", "ai"], ["D", "Wählen", "user"], ["I", "Idee"], ["W", "Achtung"]]) {
      await api(`/projects/${slug}/items`, { method: "POST", body: { kind, title, labels: "minecraft", ...(owner ? { owner } : {}) } });
    }
    const look = (page) => page.evaluate(() => {
      const seen = (el) => el.getClientRects().length > 0;
      const box = (el) => { const r = el.getBoundingClientRect(); return { id: el.id || el.dataset.kind || el.dataset.owner, l: r.left, r: r.right, t: r.top, b: r.bottom }; };
      const all = [...document.querySelectorAll("#viewChips, #searchBox, #sortBtn, #denseBtn, #filterBar .tg, #ownerChips .tg")].filter(seen).map(box);
      const hits = [];
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5 && a.id !== b.id) hits.push(a.id + "/" + b.id); }));
      return { hits: [...new Set(hits)], out: all.filter((a) => a.r > innerWidth - 15.5 || a.l < 15.5).map((a) => a.id),
        up: !document.querySelector("#filterBar").contains(document.querySelector("#ownerChips")),
        one: seen(document.querySelector("#ownerBtn")), counts: seen(document.querySelector("#kindChips .n")) };
    });
    for (const width of [360, 375, 390, 412, 424, 440, 600]) {
      const { page, ctx, errors } = await open(slug, { viewport: { width, height: 900 }, storage: { "cotrack.filters": JSON.stringify({ [slug]: { view: "all", labels: ["minecraft"] } }) } });
      await page.waitForSelector("li.item");
      await page.waitForFunction(() => document.querySelector("#labelBtn").textContent === "#minecraft");
      const s = await look(page);
      assert.deepEqual([s.hits, s.out], [[], []], `${width}px: no overlap, nothing outside (${JSON.stringify(s)})`);
      if (width >= 375) assert.equal(s.counts, true, `${width}px: the counts stay as long as Du/KI can give way (${JSON.stringify(s)})`);
      if ([424, 440].includes(width)) assert.deepEqual([s.up, s.one], [true, false], `${width}px: room in the upper row, both buttons go there`);
      if (width === 390) assert.deepEqual([s.up, s.one], [false, true], "too little room there for both: one button, in its usual place");
      if (width === 375) assert.deepEqual([s.up, s.one], [true, true], "one button, in the upper row");
      if (width === 600) assert.deepEqual([s.up, s.one], [false, false], "enough room: as always");
      // without the label everything fits in its usual place again
      if (width >= 390) {
        await page.click("#labelBtn"); await page.click("#labelPop .lp-clear"); await page.keyboard.press("Escape");
        const t = await look(page);
        assert.deepEqual([t.hits, t.out, t.up, t.one, t.counts], [[], [], false, false, true], `${width}px without a label: the usual arrangement`);
      }
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    // the review pile (A89) takes room too and is never hidden behind the single button
    const rev = (await api(`/projects/${slug}/items`, { method: "POST", token: AI, body: { kind: "A", title: "Zu prüfen", owner: "ai", labels: "minecraft" } })).body.item.ref;
    await api(`/projects/${slug}/items/${rev}`, { method: "PATCH", token: AI, body: { status: "review", review_note: "Kurz ansehen" } });
    for (const width of [360, 390, 424, 600]) {
      const { page, ctx, errors } = await open(slug, { viewport: { width, height: 900 }, storage: { "cotrack.filters": JSON.stringify({ [slug]: { view: "all", labels: ["minecraft"] } }) } });
      await page.waitForSelector("li.item");
      await page.waitForFunction(() => document.querySelector("#labelBtn").textContent === "#minecraft");
      const s = await look(page);
      assert.deepEqual([s.hits, s.out], [[], []], `${width}px with ☑: no overlap, nothing outside (${JSON.stringify(s)})`);
      assert.equal(await page.isVisible('#ownerChips [data-owner="review"]'), true, `${width}px: ☑ stays visible`);
      if (width === 600) assert.deepEqual([s.up, s.one], [false, false]);
      await page.click('#ownerChips [data-owner="review"]');
      assert.deepEqual(await page.$$eval("li.item .title", (els) => els.map((e) => e.textContent)), ["Zu prüfen"]);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  });

  it("phone: the single Du/KI button opens a menu, shows the choice, and lifts it again (A176)", async () => {
    const slug = await freshProject("ui-onebtn");
    for (const [title, owner] of [["Meins", "user"], ["Der KI", "ai"]]) await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title, owner, labels: "minecraft" } });
    const { page, ctx, errors } = await open(slug, { viewport: { width: 375, height: 800 }, storage: { "cotrack.filters": JSON.stringify({ [slug]: { view: "open", labels: ["minecraft"] } }) } });
    await page.waitForSelector("li.item");
    await page.waitForSelector("#ownerBtn", { state: "visible" });
    const titles = () => page.$$eval("li.item .title", (els) => els.map((e) => e.textContent).sort());
    const pick = async (n) => { await page.click("#ownerBtn"); await page.click(`#ownerPop [role=menuitemradio] >> nth=${n}`); };
    assert.equal(await page.getAttribute("#ownerBtn", "aria-pressed"), "false");
    await pick(2);
    assert.deepEqual(await titles(), ["Der KI"]);
    assert.equal(await page.evaluate(() => document.querySelector("#ownerPop").hidden), true, "one choice: the menu closes");
    assert.equal(await page.textContent("#ownerBtn"), "🤖");
    assert.equal(await page.getAttribute("#ownerBtn", "aria-pressed"), "true");
    await pick(1);
    assert.deepEqual(await titles(), ["Meins"]);
    await pick(0);
    assert.deepEqual(await titles(), ["Der KI", "Meins"], "everyone again");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("search: from Ketten, \"CODE:A1\" stays there while the item's chain is in view, otherwise it opens the board (A178)", async () => {
    const other = await freshProject("ui-chfrom"), slug = await freshProject("ui-chto");
    await api(`/projects/${other}/items`, { method: "POST", body: { kind: "A", title: "Im anderen Projekt" } });
    const add = async (body) => (await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", owner: "ai", ...body } })).body.item.ref;
    const done = await add({ title: "Schon fertig" }), next = await add({ title: "Danach", waiting_on: done });
    await add({ title: "Ganz zuletzt", waiting_on: next });
    await api(`/projects/${slug}/items/${done}`, { method: "PATCH", body: { status: "done" } });
    // "closed" shows only chains without open items: the finished item's chain is not among them
    for (const [view, ref, mode] of [["closed", done, "board"], ["open", next, "deps"]]) {
      const { page, ctx, errors } = await open(other, { storage: { "cotrack.mode": "deps", "cotrack.filters": JSON.stringify({ [slug]: { view } }) } });
      await page.waitForSelector("#deps:not([hidden])");
      await page.click("#searchBtn");
      await page.fill("#search", `${slug}:${ref}`);
      await page.waitForFunction((s) => location.hash === "#" + s, slug, { timeout: 5000 });
      await page.waitForSelector(mode === "deps" ? `#deps [data-key$=":${ref}"]` : `li.item .ref:text-is("${ref}")`, { timeout: 5000 });
      await page.waitForTimeout(400);
      assert.equal(await page.getAttribute(`#modeSwitch [data-mode="${mode}"]`, "aria-pressed"), "true", `${view}: ${mode}`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  });

  // A178: a reference with its project's code, pasted into the search of another project
  it("search: \"CODE:A1\" switches to that project, shows the item although it is closed or filtered out, and says so (A178)", async () => {
    const letters = () => Array.from({ length: 4 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");
    const code = letters(), other = await freshProject("ui-srcfrom"), slug = await freshProject("ui-srcto", { code });
    await api(`/projects/${other}/items`, { method: "POST", body: { kind: "A", title: "Im anderen Projekt" } });
    const add = async (title, owner) => (await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "A", title, owner } })).body.item.ref;
    const first = await add("Offener Punkt", "user"), done = await add("Längst erledigt", "ai");
    await api(`/projects/${slug}/items/${done}`, { method: "PATCH", body: { status: "done" } });
    const stored = { [slug]: { view: "open", owner: "user", kind: "" } };
    const { page, ctx, errors } = await open(other, { viewport: { width: 412, height: 915 }, storage: { "cotrack.filters": JSON.stringify(stored) } });
    await page.waitForSelector("li.item");
    await page.click("#searchBtn");
    // an ordinary search with a colon stays where it is
    await page.fill("#search", "anderen:");
    await page.waitForTimeout(900);
    assert.equal(await page.evaluate(() => location.hash), "#" + other);
    await page.fill("#search", `${code.toLowerCase()}:${done.toLowerCase()}`);
    await page.waitForFunction((s) => location.hash === "#" + s, slug, { timeout: 5000 });
    await page.waitForFunction((r) => [...document.querySelectorAll("li.item .ref")].some((e) => e.textContent === r), done, { timeout: 5000 });
    assert.deepEqual(await refsShown(page), [done], "exactly the item, closed and the AI's");
    assert.match(await page.textContent("#toast"), new RegExp(code), "the toast names the project");
    assert.equal(await page.inputValue("#search"), done, "the field shows what is searched here");
    assert.deepEqual(await page.evaluate((s) => { const f = JSON.parse(localStorage.getItem("cotrack.filters"))[s]; return [f.view, f.owner]; }, slug), ["open", "user"], "the project's own filters stay remembered");
    // with the code of the project in view, and Enter
    await page.fill("#search", `${code}:${first}`);
    await page.press("#search", "Enter");
    await page.waitForFunction((r) => document.querySelector("li.item .ref")?.textContent === r, first, { timeout: 5000 });
    // an item that does not exist: the project stays, a toast says so
    await page.fill("#search", `${other}:A99`);
    await page.waitForFunction(() => /A99/.test(document.querySelector("#toast").textContent), null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => location.hash), "#" + slug);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("edit dialog: reference + title are copied at the top, the three buttons share one row on a phone (A186)", async () => {
    const slug = await freshProject("ui-headcopy");
    const { ref } = (await api(`/projects/${slug}/items`, { method: "POST", body: { kind: "W", title: "Nur ein Titel" } })).body.item;
    for (const locale of ["de-DE", "en-US"]) for (const width of [431, 412, 390, 360, 320]) {
      const { page, ctx, errors } = await open(`${slug}/${ref}`, { viewport: { width, height: 900 }, locale });
      await page.waitForSelector("#dlg .head-copy");
      await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copied = text; }; });
      await page.click("#dlg .head-copy button >> nth=0");
      assert.match(await page.evaluate(() => window.copied), new RegExp(`^(\\w+:)?${ref} Nur ein Titel$`));
      await page.click("#dlg .head-copy button >> nth=1");
      assert.match(await page.evaluate(() => window.copied), new RegExp(`#${slug}/${ref}$`), "the link stays beside it");
      const at = `${locale}, ${width} px`;
      const top = await page.$$eval("#dlg h3 > *, #dlg .head-copy button", (els) => els.map((e) => e.getBoundingClientRect()).map((r) => r.top + r.height / 2));
      assert.ok(Math.max(...top) - Math.min(...top) < 2, `${at}: the head is one row`);
      const foot = await page.$$eval("#dlg .edit-foot button", (els) => els.map((e) => e.getBoundingClientRect().top));
      assert.equal(foot.length, 3, at);
      assert.equal(new Set(foot).size, 1, `${at}: one row`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  });
});
