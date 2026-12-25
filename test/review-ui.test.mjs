// The review pile in the web app (A89): on the board, in Next, in the item's dialog, with undo and history.
// Skipped when Playwright is not installed (see test/ui.test.mjs).
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { BASE, USER, AI, api, freshProject, item } from "./helpers.mjs";

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch {}
const skip = chromium ? false : "Playwright is not installed";

describe("web app: review pile (A89)", { skip }, () => {
  let browser;
  before(async () => { browser = await chromium.launch(); });
  after(async () => { await browser?.close(); });

  async function open(path, { viewport = { width: 1280, height: 850 }, mode = "board", dense } = {}) {
    const ctx = await browser.newContext({ viewport, locale: "de-DE" });
    await ctx.addInitScript(([t, m, d]) => {
      try { localStorage.setItem("cotrack.token", t); if (!localStorage.getItem("cotrack.mode")) localStorage.setItem("cotrack.mode", m); if (d) localStorage.setItem("cotrack.dense", d); } catch {}
    }, [USER, mode, dense]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${BASE}/?t=${Math.random()}#${path}`);
    return { page, errors, close: () => ctx.close() };
  }
  const add = async (p, body) => (await api(`/projects/${p}/items`, { method: "POST", body, token: AI })).body.item;
  const review = (p, title, note = "Seite am Handy öffnen", more = {}) => add(p, { kind: "A", title, owner: "ai", status: "review", review_note: note, ...more });
  const until = async (check, what) => {
    for (let i = 0; i < 50; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 100)); }
    assert.fail("timed out: " + what);
  };

  it("board: first in its column with sign and note; its toggle shows only that; the round button accepts, undo brings it back", async () => {
    const p = await freshProject("rvboard");
    await add(p, { kind: "A", title: "Erste", owner: "ai" });
    await add(p, { kind: "D", title: "Wahl" });
    const r = await review(p, "Neue Ansicht", "<b>Board</b> öffnen: wischt es?");
    const { page, errors, close } = await open(p);
    const first = page.locator('#board section[data-kind="A"] .item').first();
    await first.waitFor();
    assert.equal(await first.locator(".title").textContent(), "Neue Ansicht");
    assert.equal(await first.locator(".pill.st-review").textContent(), "zur Abnahme");
    assert.equal(await first.locator(".rv-how").textContent(), "So prüfst du: <b>Board</b> öffnen: wischt es?", "as text, no markup");
    const toggle = page.locator('#ownerChips [data-owner="review"]');
    assert.equal(await toggle.textContent(), "☑ 1");
    // yours, not the AI's
    await page.click('#ownerChips [data-owner="user"]');
    assert.deepEqual(await page.locator("#board .item .title").allTextContents(), ["Wahl", "Neue Ansicht"]);
    await page.click('#ownerChips [data-owner="ai"]');
    assert.deepEqual(await page.locator('#board section[data-kind="A"] .item .title').allTextContents(), ["Erste"]);
    await toggle.click();
    assert.deepEqual(await page.locator("#board .item .title").allTextContents(), ["Neue Ansicht"]);
    await page.click("#board .item .check");
    await until(async () => (await item(p, r.ref)).status === "done", "accepted");
    // the pile is empty: no toggle, no filter, everything back
    await until(async () => !(await toggle.isVisible()), "the toggle goes");
    await until(async () => (await page.locator("#board .item").count()) === 2, "the filter is lifted");
    assert.match(await page.locator("#toast").textContent(), /A2 abgenommen/);
    await page.locator("#toast button").click();
    await until(async () => (await item(p, r.ref)).status === "review", "undone");
    assert.deepEqual([(await item(p, r.ref)).review_note, (await item(p, r.ref)).updated_by], ["<b>Board</b> öffnen: wischt es?", "ai"]);
    assert.deepEqual(errors, []);
    await close();
  });

  it("Next: a tab with every check; needs work goes back to the AI with what is missing; a draft survives a live update", async () => {
    const p = await freshProject("rvnext");
    await add(p, { kind: "D", title: "Name wählen" });
    const a = await review(p, "Export"), b = await review(p, "Import");
    const { page, errors, close } = await open(p, { mode: "next" });
    assert.equal(await page.locator("#next .nx-title").first().textContent(), "Name wählen", "the usual Next first");
    assert.match(await page.locator('[data-tab="review"]').textContent(), /Prüfen2$/);
    await page.click('[data-tab="review"]');
    assert.deepEqual(await page.locator(".rv-card .nx-title").allTextContents(), ["Export", "Import"]);
    const card = page.locator(`.rv-card[data-key="${p}:${a.ref}"]`);
    await card.getByRole("button", { name: "Nacharbeit …" }).click();
    await page.keyboard.type("Umlaute sind ");
    await api(`/projects/${p}/items/${b.ref}`, { method: "PATCH", body: { title: "Import neu" }, token: AI });
    await page.locator(".rv-card .nx-title", { hasText: "Import neu" }).waitFor({ timeout: 15000 });
    await page.keyboard.type("kaputt");
    await card.getByRole("button", { name: "Zurück an die KI" }).click();
    await until(async () => (await item(p, a.ref)).status === "open", "sent back");
    assert.deepEqual([(await item(p, a.ref)).review_note, (await item(p, a.ref)).owner], ["Umlaute sind kaputt", "ai"]);
    assert.match(await page.locator("#toast").textContent(), /zurück an die KI/);
    await page.locator("#toast button").click();
    await until(async () => (await item(p, a.ref)).status === "review", "undone");
    assert.equal((await item(p, a.ref)).review_note, "Seite am Handy öffnen");
    // nothing else is yours: the pile opens by itself
    await api(`/projects/${p}/items/D1`, { method: "PATCH", body: { status: "done" } }); // (closed by the AI, it would join the pile, A92)
    await page.reload();
    await page.locator(".rv-card").first().waitFor();
    await page.locator(".rv-card").first().getByRole("button", { name: "Passt" }).click();
    await page.locator(".rv-card").nth(1).waitFor({ state: "detached" });
    await page.locator(".rv-card").first().getByRole("button", { name: "Passt" }).click();
    await page.locator(".nx-empty").waitFor();
    assert.deepEqual(errors, []);
    await close();
  });

  it("dialog: \"Passt\" also saves what else was changed; by hand the note appears with the status; ideas have no such status", async () => {
    const p = await freshProject("rvdialog");
    // closed with changes, "Speichern" in the question saves them and leaves the item in review
    const c = await review(p, "Alt");
    const first = await open(`${p}/${c.ref}`);
    await first.page.locator("dialog[open] input[required]").fill("Neu");
    await first.page.keyboard.press("Escape");
    await first.page.locator("#ask").getByRole("button", { name: "Speichern" }).click();
    await until(async () => (await item(p, c.ref)).title === "Neu", "saved from the question");
    assert.equal((await item(p, c.ref)).status, "review");
    assert.deepEqual(first.errors, []);
    await first.close();

    const a = await review(p, "Bericht"), b = await add(p, { kind: "A", title: "Von Hand", owner: "ai" }), i = await add(p, { kind: "I", title: "Idee" });
    const { page, errors, close } = await open(`${p}/${a.ref}`);
    await page.locator("dialog[open] .rv-box").waitFor();
    await page.locator("dialog[open] input[required]").fill("Bericht 2026");
    await page.locator("dialog[open] .rv-box").getByRole("button", { name: "Passt" }).click();
    await until(async () => (await item(p, a.ref)).status === "done", "accepted");
    assert.equal((await item(p, a.ref)).title, "Bericht 2026");

    await page.goto(`${BASE}/?t=2#${p}/${b.ref}`);
    const note = page.locator("dialog[open] .note-input");
    await page.locator("dialog[open]").waitFor();
    assert.equal(await note.isVisible(), false);
    // untouched, it closes without asking
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await page.goto(`${BASE}/?t=3#${p}/${b.ref}`);
    await page.locator("dialog[open]").waitFor();
    await page.locator('dialog[open] select:has(option[value="review"])').selectOption("review");
    await note.fill("Ansehen");
    await page.locator("dialog[open] button[type=submit]").click();
    await until(async () => (await item(p, b.ref)).status === "review", "saved");
    assert.equal((await item(p, b.ref)).review_note, "Ansehen");
    // the history names it
    await page.goto(`${BASE}/?t=4#${p}/${b.ref}`);
    await page.locator("dialog[open] .ihist summary").click();
    await page.locator(".ihist-tab td.a", { hasText: "Status: zur Abnahme, Prüfhinweis" }).waitFor();

    await page.goto(`${BASE}/?t=5#${p}/${i.ref}`);
    await page.locator("dialog[open]").waitFor();
    assert.equal(await page.locator('dialog[open] option[value="review"]').count(), 0);
    assert.deepEqual(errors, []);
    await close();
  });

  it("dialog: what is missing is never lost, and a click that saved nothing leaves nothing behind", async () => {
    const p = await freshProject("rvkeep");
    const fresh = async (title) => {
      const r = await review(p, title);
      const o = await open(`${p}/${r.ref}`);
      const box = o.page.locator("dialog[open] .rv-box");
      await box.waitFor();
      return { r, ...o, box, save: () => o.page.locator("dialog[open] button[type=submit]").click(),
        status: (v) => o.page.locator('dialog[open] select:has(option[value="review"])').selectOption(v) };
    };
    // typed, but the status set by hand and saved with "Speichern"
    const a = await fresh("Status von Hand");
    await a.box.getByRole("button", { name: "Nacharbeit …" }).click();
    await a.page.keyboard.type("Knopf fehlt");
    await a.status("doing");
    await a.save();
    await until(async () => (await item(p, a.r.ref)).status === "doing", "saved with the status chosen");
    assert.equal((await item(p, a.r.ref)).review_note, "Knopf fehlt");
    assert.deepEqual(a.errors, []);
    await a.close();

    // "Passt" fails (no connection), then the item is handed back instead: it must not end up accepted
    const b = await fresh("Netz weg");
    await b.page.route("**/api/projects/*/items/*", (route) => (route.request().method() === "PATCH" ? route.abort() : route.continue()));
    await b.box.getByRole("button", { name: "Passt" }).click();
    await until(async () => /Fehler/.test(await b.page.locator("#toast").textContent()), "says that it failed");
    await b.page.unrouteAll({ behavior: "ignoreErrors" });
    await b.box.getByRole("button", { name: "Nacharbeit …" }).click();
    await b.page.keyboard.type("Doch nicht gut");
    await b.box.getByRole("button", { name: "Zurück an die KI" }).click();
    await until(async () => (await item(p, b.r.ref)).status === "open", "handed back");
    assert.equal((await item(p, b.r.ref)).review_note, "Doch nicht gut");
    await b.close();

    // "Passt" with an empty title: the browser stops it. Filled in and saved, the item is still up for review
    const c = await fresh("Leerer Titel");
    await c.page.locator("dialog[open] input[required]").fill("");
    await c.box.getByRole("button", { name: "Passt" }).click();
    await c.page.locator("dialog[open] input[required]").fill("Neuer Titel");
    await c.save();
    await until(async () => (await item(p, c.r.ref)).title === "Neuer Titel", "saved");
    assert.equal((await item(p, c.r.ref)).status, "review");
    await c.close();
  });

  it("phone: the filter row fits with the review toggle; compact rows carry the sign; the overview leads to the pile", async () => {
    const p = await freshProject("rvphone");
    for (const kind of ["D", "I", "W"]) for (let n = 0; n < 12; n++) await add(p, { kind, title: `${kind} ${n}` });
    for (let n = 0; n < 11; n++) await review(p, `Prüfen ${n}`);
    const { page, errors, close } = await open(p, { viewport: { width: 390, height: 844 }, dense: "1" });
    await page.locator('#ownerChips [data-owner="review"]').waitFor();
    const box = await page.locator('#ownerChips [data-owner="review"]').boundingBox();
    assert.ok(box.x + box.width <= 390, `the toggle ends at ${box.x + box.width}`);
    await page.click('#ownerChips [data-owner="review"]');
    assert.equal(await page.locator("#board .item .pill.rv").first().textContent(), "prüfen");
    await page.click("#homeBtn");
    await page.locator(".hm-card", { hasText: p }).locator(".hm-rv").click();
    await page.locator(".rv-card").first().waitFor();
    assert.equal(await page.locator(".rv-card").count(), 11);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.equal(over, 0, "nothing sticks out sideways");
    assert.deepEqual(errors, []);
    await close();
  });
});
