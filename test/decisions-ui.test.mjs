// The decision log in the web app (A92): record an outcome, confirm or object to a decision of the AI, the list of decisions.
// Skipped when Playwright is not installed (see test/ui.test.mjs).
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { BASE, USER, AI, api, freshProject, item } from "./helpers.mjs";

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch {}
const skip = chromium ? false : "Playwright is not installed";
const MADE = { result: "Ohne <b>Kürzel</b>", rationale: "Kurz; mit Kürzel verworfen.", decided_by: "ai" };

describe("web app: decision log (A92)", { skip }, () => {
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
    // stale: the page no longer hears of changes (its poll fails), as in the seconds before the next one
    const stale = () => page.route(/\/version(\?|$)/, (r) => r.abort().catch(() => {}));
    return { page, errors, stale, close: async () => { await page.unrouteAll({ behavior: "ignoreErrors" }); await ctx.close(); } };
  }
  const add = async (p, body, token = AI) => (await api(`/projects/${p}/items`, { method: "POST", body, token })).body.item;
  const until = async (check, what) => {
    for (let i = 0; i < 50; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 100)); }
    assert.fail("timed out: " + what);
  };

  it("board: a decision of the AI is first in its column; the round button confirms it, undo brings it back", async () => {
    const p = await freshProject("decboard");
    await add(p, { kind: "D", title: "Offene Wahl" });
    const d = await add(p, { kind: "D", title: "Adressen", ...MADE });
    const { page, errors, close } = await open(p);
    const first = page.locator('#board section[data-kind="D"] .item').first();
    await first.waitFor();
    assert.equal(await first.locator(".title").textContent(), "Adressen");
    assert.equal(await first.locator(".pill.st-review").textContent(), "vorläufig");
    assert.equal(await first.locator(".rv-how").textContent(), "Die KI hat entschieden: Ohne <b>Kürzel</b>", "as text; the rationale is in the dialog");
    assert.equal(await page.locator('#ownerChips [data-owner="review"]').textContent(), "☑ 1");
    await first.locator(".check").click();
    await until(async () => (await item(p, d.ref)).confirmed_by === "user", "confirmed");
    await until(async () => (await page.locator("#board .item").count()) === 1, "gone from the open items");
    assert.match(await page.locator("#toast").textContent(), new RegExp(`${d.ref} bestätigt`));
    await page.locator("#toast button").click();
    await until(async () => (await item(p, d.ref)).confirmed_by === null, "undone");
    await until(async () => (await page.locator("#board .item").count()) === 2, "back");
    assert.deepEqual(errors, []);
    await close();
  });

  it("Next: in the review tab with its rationale; an objection opens it again for the human, undo restores the decision", async () => {
    const p = await freshProject("decnext");
    const d = await add(p, { kind: "D", title: "Adressen", ...MADE });
    await add(p, { kind: "A", title: "Weiterleitungen", owner: "user", waiting_on: d.ref });
    const { page, errors, close } = await open(p + "/review");
    const card = page.locator("#next .rv-card");
    await card.waitFor();
    assert.match(await card.locator(".rv-how").textContent(), /Die KI hat entschieden: Ohne .*Begründung: Kurz; mit Kürzel verworfen\./);
    assert.match(await page.locator('#next [data-tab="queue"]').textContent(), /1/, "what waited for it is free");
    await card.getByRole("button", { name: "Einspruch …" }).click();
    await card.locator("textarea").fill("Englisch kommt doch");
    await card.getByRole("button", { name: "Wieder öffnen" }).click();
    await until(async () => (await item(p, d.ref)).status === "open", "open again");
    const it1 = await item(p, d.ref);
    assert.deepEqual([it1.owner, it1.review_note, it1.decided_by, it1.result], ["user", "Englisch kommt doch", null, MADE.result]);
    assert.match(await page.locator("#toast").textContent(), /ist wieder offen/);
    // now it is the human's to decide, with the objection and the old outcome in view
    await until(async () => (await page.locator("#next .nx-title").first().textContent()) === "Adressen", "in the queue");
    assert.match(await page.locator("#next .rv-how.back").textContent(), /Dein Einwand: Englisch kommt doch/);
    await page.locator("#toast button").click();
    await until(async () => (await item(p, d.ref)).decided_by === "ai", "undone");
    const back = await item(p, d.ref);
    assert.deepEqual([back.status, back.result, back.review_note, back.confirmed_by], ["done", MADE.result, null, null]);
    assert.deepEqual(errors, []);
    await close();
  });

  it("Next: the outcome of a decision goes into its log, not into the description", async () => {
    const p = await freshProject("decout");
    const d = await add(p, { kind: "D", title: "Name", body: "a) Eins\nb) Zwei" });
    const { page, errors, close } = await open(p + "/next");
    await page.locator("#next .nx-card textarea").fill("Zwei");
    await page.getByRole("button", { name: "Entschieden", exact: true }).click();
    await until(async () => (await item(p, d.ref)).status === "done", "decided");
    const it1 = await item(p, d.ref);
    assert.deepEqual([it1.result, it1.body, it1.decided_by], ["Zwei", "a) Eins\nb) Zwei", "user"]);
    // undo: open again without an outcome, what was typed is back in the field
    await page.locator("#toast button").click();
    await until(async () => (await item(p, d.ref)).status === "open", "undone");
    const back = await item(p, d.ref);
    assert.deepEqual([back.result, back.decided_by, back.closed_at, back.updated_at], [null, null, null, d.updated_at]);
    await until(async () => (await page.locator("#next .nx-card textarea").inputValue().catch(() => "")) === "Zwei", "the draft");
    assert.deepEqual(errors, []);
    await close();
  });

  it("dialog: decide with a rationale, correct it later, confirm one of the AI; the history names it", async () => {
    const p = await freshProject("decdlg");
    const d = await add(p, { kind: "D", title: "Schrift" }), a = await add(p, { kind: "D", title: "Adressen", ...MADE });
    const { page, errors, close } = await open(`${p}/${d.ref}`);
    const dlg = page.locator("dialog[open]");
    // openItemKey takes an item the page has loaded as it is, so first wait until the page has seen the latest change
    const show = async (ref) => {
      const at = (await item(p, ref)).updated_at;
      await until(() => page.evaluate(([r, t]) => state.items.every((i) => i.ref !== r || i.updated_at === t), [ref, at]), "the page is up to date");
      await page.evaluate((k) => openItemKey(k), `${p}:${ref}`);
    };
    await dlg.waitFor();
    await dlg.getByRole("button", { name: "Entscheiden …" }).click();
    const [result, why] = [dlg.locator(".w-box textarea").nth(0), dlg.locator(".w-box textarea").nth(1)];
    await result.fill("Inter");
    await why.fill("Frei und gut lesbar");
    // "Speichern" at the bottom counts as well
    await dlg.getByRole("button", { name: "Speichern", exact: true }).last().click();
    await until(async () => (await item(p, d.ref)).status === "done", "decided");
    assert.deepEqual([(await item(p, d.ref)).result, (await item(p, d.ref)).rationale], ["Inter", "Frei und gut lesbar"]);
    // closed: readable and correctable, an untouched save changes nothing
    await show(d.ref);
    await until(async () => /Ergebnis: Inter/.test(await dlg.locator(".w-box").textContent()), "the outcome");
    assert.match(await dlg.locator(".w-box").textContent(), /Entschieden von dir/);
    const was = (await item(p, d.ref)).updated_at;
    await dlg.getByRole("button", { name: "Speichern", exact: true }).last().click();
    await until(async () => !(await dlg.count()), "saved");
    assert.equal((await item(p, d.ref)).updated_at, was);
    await show(d.ref);
    await dlg.getByRole("button", { name: "Ändern …" }).click();
    await result.fill("Inter Tight");
    await dlg.locator(".w-box .primary").click();
    await until(async () => (await item(p, d.ref)).result === "Inter Tight", "corrected");
    // the AI's: confirm in the dialog
    await show(a.ref);
    await dlg.locator(".rv-box").getByRole("button", { name: "Passt" }).click();
    await until(async () => (await item(p, a.ref)).confirmed_by === "user", "confirmed");
    await show(a.ref);
    await until(async () => /von dir bestätigt/.test(await dlg.locator(".w-box").textContent()), "says so");
    await dlg.locator("details.item-hist summary, .item-hist summary, summary").last().click();
    await until(async () => /bestätigt/.test((await dlg.locator("table").allTextContents()).join()), "in the history");
    assert.deepEqual(errors, []);
    await close();
  });

  const change = (p, ref, body, token = AI) => api(`/projects/${p}/items/${ref}`, { method: "PATCH", body, token });
  const REFUSED = /^Nicht bestätigt: \S+ hat sich inzwischen geändert – bitte neu ansehen$/;

  it("Passt on the board: a decision the AI has changed since is not confirmed but shown anew", async () => {
    const p = await freshProject("decstale");
    const d = await add(p, { kind: "D", title: "Adressen", ...MADE });
    const old = await add(p, { kind: "D", title: "Von früher", body: "Entschieden: Petrol" });
    await change(p, old.ref, { status: "done" });
    const { page, errors, stale, close } = await open(p);
    const card = (title) => page.locator("#board .item", { hasText: title });
    await card("Adressen").waitFor();
    await stale();
    await change(p, d.ref, { result: "Mit Kürzel", rationale: "Englisch kommt doch" });
    await card("Adressen").locator(".check").click();
    await until(async () => /Mit Kürzel/.test(await card("Adressen").textContent()), "the new outcome");
    assert.match(await page.locator("#toast span").textContent(), REFUSED);
    assert.equal((await item(p, d.ref)).confirmed_by, null);
    await card("Adressen").locator(".check").click(); // seen now
    await until(async () => (await card("Adressen").count()) === 0, "confirmed, and the board loaded anew"); // before the next change, or it would see that one
    assert.equal((await item(p, d.ref)).confirmed_by, "user");
    // closed without a word, the description is what was seen
    await change(p, old.ref, { body: "Entschieden: Terrakotta" });
    await card("Von früher").locator(".check").click();
    await until(async () => /Terrakotta/.test(await card("Von früher").textContent()), "the new description");
    assert.match(await page.locator("#toast span").textContent(), REFUSED);
    assert.equal((await item(p, old.ref)).confirmed_by, null);
    assert.deepEqual(errors, []);
    await close();
  });

  it("Passt in the dialog: changed since, it opens again as it is now; what was typed is not lost", async () => {
    const p = await freshProject("decstaledlg");
    const d = await add(p, { kind: "D", title: "Adressen", ...MADE });
    const { page, errors, stale, close } = await open(`${p}/${d.ref}`);
    const dlg = page.locator("dialog[open]"), ok = dlg.locator(".rv-box").getByRole("button", { name: "Passt" });
    await ok.waitFor();
    await stale();
    await change(p, d.ref, { result: "Mit Kürzel", rationale: "Englisch kommt doch", title: "Adressen der Seiten" });
    await ok.click();
    await until(async () => /Mit Kürzel.*Englisch kommt doch/.test(await dlg.locator(".rv-how").textContent()), "the new outcome in the dialog");
    // said where it can be seen: a toast would lie behind the dialog
    const said = async () => {
      await dlg.locator(".stale").waitFor();
      assert.match((await dlg.locator(".stale").allTextContents()).join("|"), REFUSED);
      assert.ok(await dlg.locator(".stale").evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.x + 5, r.y + r.height / 2) === el; }), "nothing covers it");
    };
    await said();
    assert.equal(await dlg.locator("input").first().inputValue(), "Adressen der Seiten", "all of it is fresh");
    assert.deepEqual([(await item(p, d.ref)).confirmed_by, (await item(p, d.ref)).title], [null, "Adressen der Seiten"]);
    // typed something: the dialog stays as it is
    await dlg.locator("input").first().fill("Mein Titel");
    await page.evaluate(() => document.querySelector("#dlg .stale").remove());
    await change(p, d.ref, { result: "Doch ohne" });
    await ok.click();
    await until(async () => (await dlg.locator(".stale").count()) === 1, "refused");
    await new Promise((r) => setTimeout(r, 300));
    await said();
    assert.equal(await dlg.locator("input").first().inputValue(), "Mein Titel");
    assert.deepEqual([(await item(p, d.ref)).confirmed_by, (await item(p, d.ref)).title], [null, "Adressen der Seiten"]);
    assert.deepEqual(errors, []);
    await close();
  });

  it("closed by the AI without an outcome: the card says so, or what the description tells; the pill of a converted one", async () => {
    const p = await freshProject("decbareui");
    const [a, b, c] = [await add(p, { kind: "D", title: "Eins" }), await add(p, { kind: "D", title: "Zwei", body: "a) x\n\nEntschieden: Petrol\n\nNebenbei" }), await add(p, { kind: "D", title: "Drei" })];
    for (const { ref } of [a, b]) await change(p, ref, { status: "done" });
    const to = (await api(`/projects/${p}/items/${c.ref}/convert`, { method: "POST", body: { kind: "A" }, token: AI })).body.to;
    const { page, errors, close } = await open(p + "/review");
    const cards = page.locator("#next .rv-card");
    await cards.first().waitFor();
    assert.deepEqual(await cards.locator(".rv-how").allTextContents(),
      ["Von der KI geschlossen: Kein Ergebnis festgehalten", "Von der KI geschlossen: Entschieden: Petrol", "Von der KI geschlossen: Kein Ergebnis festgehalten"]);
    assert.match(await cards.nth(2).locator(".nx-top").textContent(), new RegExp(`→ ${to.ref}`));
    await cards.first().getByRole("button", { name: "Passt" }).click();
    await until(async () => (await item(p, a.ref)).confirmed_by === "user", "a yes needs no outcome");
    assert.deepEqual(errors, []);
    await close();
    // the compact board has it in the tooltip
    const board = await open(p, { dense: "1" });
    const signs = board.page.locator('#board section[data-kind="D"] .pill.rv');
    await signs.first().waitFor();
    assert.deepEqual(await signs.evaluateAll((l) => l.map((x) => x.title)), ["Von der KI geschlossen: Entschieden: Petrol", "Von der KI geschlossen: Kein Ergebnis festgehalten"]);
    await board.page.evaluate(() => openDecisions());
    const rows = board.page.locator("dialog[open] .dec-list li");
    await rows.first().waitFor();
    const row = async (title) => (await rows.allTextContents()).find((t) => t.includes(title));
    assert.match(await row("Drei"), /DreiKein Ergebnis festgehaltenEntschieden von der KI · .*vorläufig$/);
    assert.match(await row("Eins"), /EinsEntschieden von der KI, von dir bestätigt · /);
    assert.deepEqual(board.errors, []);
    await board.close();
  });

  it("the human's word written down by the AI says so in the list and the dialog, until the human changes it", async () => {
    const p = await freshProject("decsaidui");
    const d = await add(p, { kind: "D", title: "Farbe", result: "Petrol", decided_by: "user" });
    const own = await add(p, { kind: "D", title: "Schrift" });
    await change(p, own.ref, { status: "done", result: "Inter" }, USER);
    const { page, errors, close } = await open(`${p}/${d.ref}`);
    const dlg = page.locator("dialog[open]");
    await dlg.locator(".w-box").waitFor();
    assert.match(await dlg.locator(".w-box").textContent(), /Entschieden von dir \(laut KI\)/);
    await page.evaluate(() => { closeDialog(); openDecisions(); });
    const by = page.locator("dialog[open] .dec-by");
    await until(async () => (await by.count()) === 2, "the list");
    assert.deepEqual((await by.allTextContents()).map((t) => t.split(" · ")[0]), ["Entschieden von dir", "Entschieden von dir (laut KI)"]);
    await page.locator("dialog[open] .dec-list li").nth(1).locator(".ref").click();
    await dlg.getByRole("button", { name: "Ändern …" }).click();
    await dlg.locator(".w-box textarea").nth(1).fill("Passt zum Logo");
    await dlg.locator(".w-box .primary").click();
    await until(async () => (await item(p, d.ref)).rationale === "Passt zum Logo", "saved");
    await page.evaluate(() => openDecisions());
    await until(async () => (await by.allTextContents()).map((t) => t.split(" · ")[0]).join() === "Entschieden von dir,Entschieden von dir", "both are the human's now");
    assert.deepEqual(errors, []);
    await close();
  });

  it("the list of decisions: newest first, with who decided, and a link to each", async () => {
    const p = await freshProject("declist");
    const d = await add(p, { kind: "D", title: "Alt" });
    await api(`/projects/${p}/items/${d.ref}`, { method: "PATCH", body: { status: "done" } });
    const before = await add(p, { kind: "D", title: "Von früher", body: "Vor- und Nachteile\n\nEntschieden (3.11.): " + "Petrol, ".repeat(60) });
    await api(`/projects/${p}/items/${before.ref}`, { method: "PATCH", body: { status: "done", undo: true } }); // nobody is noted, as before the log
    const a = await add(p, { kind: "D", title: "Neu", ...MADE });
    const { page, errors, close } = await open(p, { viewport: { width: 390, height: 844 } });
    await page.locator("#board .item").first().waitFor();
    await page.evaluate(() => openDecisions());
    const rows = page.locator("dialog[open] .dec-list li");
    await rows.first().waitFor();
    assert.deepEqual(await rows.locator(".dec-top b").allTextContents(), ["Neu", "Von früher", "Alt"]);
    assert.match(await rows.nth(0).textContent(), /Ohne <b>Kürzel<\/b>.*Kurz; mit Kürzel verworfen\..*Entschieden von der KI.*vorläufig/);
    // one from before there was a log: its outcome from the description, shortened
    assert.match(await rows.nth(1).textContent(), /Von früherEntschieden \(3\.11\.\): Petrol, .{100,230} …Ergebnis steht in der Beschreibung · /);
    assert.match(await rows.nth(2).textContent(), /Entschieden von dir/);
    assert.ok(await page.evaluate(() => { const d = document.querySelector("dialog[open]"); return d.scrollWidth <= d.clientWidth; }), "fits the phone");
    await rows.nth(0).locator(".ref").click();
    await page.locator("dialog[open] .rv-box").waitFor();
    assert.equal(a.ref, "D3");
    assert.deepEqual(errors, []);
    await close();
  });
});
