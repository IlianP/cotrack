// The footer layout "changes" (D38) in the web app: chosen in the settings dialog, its links into the app, and the same order as Next.
// Skipped when Playwright is not installed (see test/ui.test.mjs).
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { BASE, USER, AI, api, freshProject } from "./helpers.mjs";

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch {}
const skip = chromium ? false : "Playwright is not installed";

describe("web app: footer with changes and next step (D38)", { skip }, () => {
  let browser, before0;
  before(async () => { browser = await chromium.launch(); before0 = (await api("/settings")).body; });
  after(async () => {
    await browser?.close();
    await api("/settings", { method: "PATCH", body: { footer_layout: before0.stored.includes("footer_layout") ? before0.settings.footer_layout : null } });
  });

  async function open(path, { viewport = { width: 1280, height: 850 } } = {}) {
    const ctx = await browser.newContext({ viewport, locale: "de-DE" });
    await ctx.addInitScript((t) => { try { localStorage.setItem("cotrack.token", t); } catch {} }, USER);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${BASE}/?t=${Math.random()}#${path}`);
    return { page, errors, close: () => ctx.close() };
  }
  const add = async (p, body, token = USER) => (await api(`/projects/${p}/items`, { method: "POST", body, token })).body.item;
  const until = async (check, what) => {
    for (let i = 0; i < 50; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 100)); }
    assert.fail("timed out: " + what);
  };

  it("the settings dialog offers it with a preview; the default stays until it is saved, the markers survive", async () => {
    const p = await freshProject("fuset");
    await add(p, { kind: "D", title: "Name wählen" });
    const { page, errors, close } = await open(p);
    await page.locator("#board .item").first().waitFor();
    await page.evaluate(() => openFooterSettings());
    const dlg = page.locator("dialog[open]"), select = dlg.locator("select");
    await select.waitFor();
    assert.equal(await select.inputValue(), "multi");
    assert.deepEqual(await select.locator("option").evaluateAll((o) => o.map((x) => x.value)), ["multi", "single", "changes"]);
    const height = (await dlg.boundingBox()).height;
    await select.selectOption("changes");
    const preview = await dlg.locator(".preview").textContent();
    assert.match(preview, /^neu: A9 Export .*\nAls Nächstes für dich: .*\n☑ Zur Abnahme: 2 Punkte$/);
    assert.equal(await dlg.locator(".preview .lnk").count(), 7);
    assert.equal(await dlg.locator("input:disabled").count(), 2, "no groups, no markers");
    assert.ok(Math.abs((await dlg.boundingBox()).height - height) < 40, "the dialog keeps its size, more or less");
    await select.selectOption("single");
    assert.equal(await dlg.locator("input:disabled").count(), 0);
    assert.match(await dlg.locator(".preview").textContent(), /^👤 .* · 🤖 /);
    await select.selectOption("changes");
    await dlg.locator("button.primary").click();
    await until(async () => (await api("/settings")).body.settings.footer_layout === "changes", "saved");
    assert.equal((await api(`/projects/${p}/footer?lang=de`)).body.footer, `Als Nächstes für dich: [D1 Name wählen](${BASE}/#${p}/D1)`);
    assert.deepEqual(errors, []);
    await close();
  });

  it("a guest of the open demo can look at the layouts, but not save", async () => {
    const p = await freshProject("fuguest");
    await add(p, { kind: "D", title: "Name wählen" });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
    const page = await ctx.newPage();
    const errors = [], writes = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // as the demo worker answers someone without a token (this one has no DEMO_OPEN)
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      try {
        const req = route.request();
        if (req.method() !== "GET") writes.push(req.url());
        if (new URL(req.url()).pathname === "/api/me") return await route.fulfill({ json: { actor: "user", guest: true } });
        await route.fulfill({ response: await route.fetch({ headers: { ...req.headers(), authorization: "Bearer " + USER } }) });
      } catch {} // the page polls: a request may still be under way at the end
    });
    await page.goto(`${BASE}/?t=${Math.random()}#${p}`);
    await page.locator("#board .item").first().waitFor();
    await page.click("#menuBtn");
    await page.getByRole("button", { name: "Anpassen", exact: false }).click();
    const dlg = page.locator("dialog[open]"), select = dlg.locator("select");
    await select.selectOption("changes");
    assert.match(await dlg.locator(".preview").textContent(), /Als Nächstes für dich/);
    assert.match(await dlg.locator("#settingsGuest").textContent(), /gespeichert wird nichts/);
    assert.equal(await dlg.locator("button.primary").count(), 0);
    assert.equal(await dlg.getByRole("button", { name: "Standard", exact: true }).count(), 0);
    await dlg.getByRole("button", { name: "Schließen" }).click();
    assert.deepEqual([errors, writes], [[], []]);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await ctx.close();
  });

  it("the links lead to the item, to Next, to the review pile and to the overview", async () => {
    const p = await freshProject("fulink");
    await add(p, { kind: "A", title: "Meins", owner: "user" });
    for (const n of [1, 2]) await add(p, { kind: "A", title: `Geliefert ${n}`, owner: "ai", status: "review", review_note: "Ansehen" }, AI);
    const { page, errors, close } = await open(`${p}/review`);
    await until(async () => (await page.locator("#next .rv-card").count()) === 2, "the review tab");
    assert.equal(await page.evaluate(() => location.hash), "#" + p, "a reload shows the project");
    await page.evaluate((h) => { location.hash = h; }, `${p}/next`);
    await until(async () => (await page.locator("#next .nx-title").first().textContent()) === "Meins", "the queue");
    await page.evaluate(() => { location.hash = "/home"; });
    await until(() => page.evaluate(() => document.body.classList.contains("home-mode")), "the overview");
    await page.evaluate((h) => { location.hash = h; }, `${p}/A1`);
    await page.locator("dialog[open]").waitFor();
    assert.deepEqual(errors, []);
    await close();
    // and in a new tab
    const two = await open("/home");
    await until(() => two.page.evaluate(() => document.body.classList.contains("home-mode")), "the overview in a new tab");
    assert.deepEqual(two.errors, []);
    await two.close();
    const three = await open("*/next");
    await until(async () => (await three.page.locator("#next .nx-title").count()) > 0, "Next over all projects");
    assert.equal(await three.page.evaluate(() => state.project), "*");
    await three.close();
  });

  it("the next steps come in the order of Next", async () => {
    const p = await freshProject("fuorder"), q = await freshProject("fuorder2");
    const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const mine = (body) => add(p, { kind: "A", owner: "user", ...body });
    const d = await add(p, { kind: "D", title: "D hält zwei auf" });
    await mine({ title: "hoch, wartet", waiting_on: d.ref, effort: "S", benefit: "high" });
    const low = await mine({ title: "niedrig, hält hoch auf", effort: "L", benefit: "low" });
    await add(p, { kind: "A", owner: "ai", title: "KI, wartet", waiting_on: low.ref, benefit: "high" });
    await mine({ title: "ohne Werte" });
    await mine({ title: "klein", effort: "XS" });
    await mine({ title: "riesig", effort: "XL", benefit: "high" });
    await mine({ title: "in Arbeit", status: "doing", effort: "XL" });
    await mine({ title: "überfällig", due: day(-3) });
    await mine({ title: "bald", due: day(1), effort: "XL" });
    await mine({ title: "später", due: day(30) });
    await mine({ title: "blockiert", status: "blocked" });
    const far = await mine({ title: "hält anderes Projekt auf" });
    await add(q, { kind: "A", owner: "user", title: "dort", waiting_on: `${p}:${far.ref}` });
    await add(p, { kind: "D", title: "D allein" });
    const { page, close } = await open(p);
    await until(async () => (await page.locator("#board .item").count()) > 10, "the board");
    for (let left = 14; left > 0; left--) {
      const { items } = (await api(`/projects/${p}/items?status=open`)).body;
      const queue = await page.evaluate((list) => nextQueue(list, true).queue.map((i) => i.ref), items);
      const { footer } = (await api(`/projects/${p}/footer?lang=de&layout=changes`)).body;
      const line = footer.split("\n").find((l) => l.startsWith("Als Nächstes")) || "";
      assert.deepEqual([...line.matchAll(/\[([AD]\d+) /g)].map((m) => m[1]), queue.slice(0, 3), `${left}: ${queue}`);
      if (!queue.length) break;
      await api(`/projects/${p}/items/${queue[0]}`, { method: "PATCH", body: { status: "done" } });
    }
    await close();
  });
});
