// Warnings in the web app (A91): signs on the board, the box in the dialog (settled, accepted, link a measure), undo.
// Skipped when Playwright is not installed (see test/ui.test.mjs).
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { BASE, USER, api, freshProject, item } from "./helpers.mjs";

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch {}
const skip = chromium ? false : "Playwright is not installed";

describe("web app: warnings (A91)", { skip }, () => {
  let browser;
  before(async () => { browser = await chromium.launch(); });
  after(async () => { await browser?.close(); });

  async function open(path, viewport = { width: 1280, height: 900 }) {
    const ctx = await browser.newContext({ viewport, locale: "de-DE" });
    await ctx.addInitScript((t) => { try { localStorage.setItem("cotrack.token", t); } catch {} }, USER);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${BASE}/?t=${Math.random()}#${path}`);
    return { page, errors, close: () => ctx.close() };
  }
  const add = async (p, body) => (await api(`/projects/${p}/items`, { method: "POST", body })).body.item;
  const until = async (check, what) => {
    for (let i = 0; i < 50; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 100)); }
    assert.fail("timed out: " + what);
  };
  const card = (page, ref) => page.locator(".item", { has: page.locator(".ref", { hasText: new RegExp(`^${ref}$`) }) });

  it("links a measure from the warning; the board shows it, undo takes it back; done, the warning asks", async () => {
    const p = await freshProject("wlink");
    const w = await add(p, { kind: "W", title: "Datenverlust" });
    await add(p, { kind: "A", title: "Anderes", owner: "ai" });
    const a = await add(p, { kind: "A", title: "Backup <i>einrichten</i>", owner: "ai" });
    const { page, errors, close } = await open(p);
    assert.equal(await card(page, w.ref).locator(".pill.w-open").textContent(), "ungeklärt");
    await card(page, w.ref).locator(".title").click();
    const box = page.locator("dialog[open] .w-box");
    await box.getByRole("button", { name: "Maßnahme verknüpfen …" }).click();
    await page.keyboard.type("backup");
    await box.locator("li[role=option]").first().click();
    await until(async () => (await item(p, a.ref)).mitigates === w.ref, "linked");
    await box.locator("li", { hasText: "Backup <i>einrichten</i> · offen" }).waitFor();
    // nothing unsaved is left behind: the dialog closes without asking
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await until(async () => (await card(page, w.ref).locator(".pill", { hasText: "🛡" }).textContent()) === `🛡 ${a.ref}`, "sign on the warning");
    assert.equal(await card(page, a.ref).locator(".pill", { hasText: "🛡" }).textContent(), `🛡 ${w.ref}`);
    await page.locator("#toast button").click();
    await until(async () => (await item(p, a.ref)).mitigates === null, "undone");
    // linked again, and finished
    await api(`/projects/${p}/items/${a.ref}`, { method: "PATCH", body: { mitigates: w.ref, status: "done" } });
    await card(page, w.ref).locator(".pill.w-check").waitFor({ timeout: 15000 });
    assert.match(await card(page, w.ref).locator(".pill.w-check").textContent(), /entschärft\?/);
    await card(page, w.ref).locator(".title").click();
    await page.locator("dialog[open] .w-box.ask").getByRole("button", { name: "Entschärft" }).click();
    await until(async () => (await item(p, w.ref)).resolution === "mitigated", "settled");
    // the page shows it a moment after the server has saved
    await until(async () => /W1 entschärft/.test(await page.locator("#toast").textContent()), "toast: W1 entschärft");
    assert.deepEqual(errors, []);
    await close();
  });

  it("accepts with a reason and a date; the closed card says so; undo opens it again", async () => {
    const p = await freshProject("waccept");
    const w = await add(p, { kind: "W", title: "Nur ein Token" });
    const { page, errors, close } = await open(`${p}/${w.ref}`, { width: 390, height: 844 });
    const box = page.locator("dialog[open] .w-box");
    await box.getByRole("button", { name: "Akzeptieren …" }).click();
    await box.getByRole("button", { name: "Akzeptieren", exact: true }).click();
    assert.equal((await item(p, w.ref)).status, "open", "not without a reason");
    await box.locator("textarea").fill("Nur ich nutze es");
    await box.locator("input[type=date]").fill("2027-02-17");
    await box.getByRole("button", { name: "Akzeptieren", exact: true }).click();
    await until(async () => (await item(p, w.ref)).status === "done", "accepted");
    const it1 = await item(p, w.ref);
    assert.deepEqual([it1.resolution, it1.result, it1.due], ["accepted", "Nur ich nutze es", "2027-02-17"]);
    assert.match(await page.locator("#toast").textContent(), /W1 akzeptiert/);
    await page.locator("#toast button").click();
    await until(async () => (await item(p, w.ref)).status === "open", "undone");
    const it2 = await item(p, w.ref);
    assert.deepEqual([it2.resolution, it2.result, it2.due], [null, null, null]);
    await api(`/projects/${p}/items/${w.ref}`, { method: "PATCH", body: { resolution: "accepted", result: "Nur ich nutze es", due: "2027-02-17" } });
    await page.click('[data-view="closed"]');
    await card(page, w.ref).waitFor();
    assert.equal(await card(page, w.ref).locator(".desc").textContent(), "Begründung: Nur ich nutze es");
    assert.deepEqual((await card(page, w.ref).locator(".pill").allTextContents()), ["akzeptiert", "↻ 17.2.27"]);
    assert.deepEqual(errors, []);
    await close();
  });

  it("a status picked by hand wins over a typed reason, and a click that saved nothing leaves nothing behind", async () => {
    const p = await freshProject("wkeep");
    const a = await add(p, { kind: "W", title: "Verwerfen" }), b = await add(p, { kind: "W", title: "Leerer Titel" });
    const { page, errors, close } = await open(`${p}/${a.ref}`);
    const box = page.locator("dialog[open] .w-box");
    await box.getByRole("button", { name: "Akzeptieren …" }).click();
    await box.locator("textarea").fill("Egal");
    await page.locator('dialog[open] select:has(option[value="dropped"])').selectOption("dropped");
    await page.locator("dialog[open] button[type=submit]").click();
    await until(async () => (await item(p, a.ref)).status === "dropped", "dropped as picked");
    assert.equal((await item(p, a.ref)).resolution, null);

    await page.goto(`${BASE}/?t=2#${p}/${b.ref}`);
    await page.locator("dialog[open] input[required]").fill("");
    await box.getByRole("button", { name: "Entschärft" }).click(); // the browser asks for the title
    await page.locator("dialog[open] input[required]").fill("Wieder da");
    await page.locator("dialog[open] button[type=submit]").click();
    await until(async () => (await item(p, b.ref)).title === "Wieder da", "saved");
    assert.equal((await item(p, b.ref)).status, "open");
    assert.deepEqual(errors, []);
    await close();
  });

  it("an action's dialog names the warnings it is against; without open warnings the field is not there", async () => {
    const p = await freshProject("wfield");
    const a = await add(p, { kind: "A", title: "Härten", owner: "ai" });
    const { page, errors, close } = await open(`${p}/${a.ref}`);
    await page.locator("dialog[open]").waitFor();
    assert.equal(await page.locator('dialog[open] [data-field="mitigates"]').isVisible(), false);
    await add(p, { kind: "W", title: "Angriff" });
    await add(p, { kind: "W", title: "Kosten" });
    await page.goto(`${BASE}/?t=2#${p}/${a.ref}`);
    const cell = page.locator('dialog[open] [data-field="mitigates"]');
    await cell.waitFor();
    // the last of the optional fields, a slim button like the others while empty (I34)
    assert.deepEqual(await page.$$eval("dialog[open] .opt:not([hidden])", (els) => els.map((c) => c.dataset.field)),
      ["short", "checks", "effort", "benefit", "source", "waiting_on", "due", "labels", "also_in", "mitigates"]);
    assert.ok((await cell.boundingBox()).height <= 34);
    await cell.getByRole("button", { name: "+ Maßnahme gegen" }).click();
    await page.keyboard.type("W2,");
    await page.locator("dialog[open] button[type=submit]").click();
    await until(async () => (await item(p, a.ref)).mitigates === "W2", "saved");
    await page.goto(`${BASE}/?t=3#${p}/${a.ref}`);
    await page.locator("dialog[open] .ihist summary").click();
    await page.locator(".ihist-tab td.a", { hasText: "Maßnahme gegen" }).waitFor();
    assert.deepEqual(errors, []);
    await close();
  });
});
