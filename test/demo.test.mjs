// The demo data (demo/data.mjs, demo/data.en.mjs): both languages side by side in one database (A132).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDemo, DEMO_SLUGS } from "../demo/data.mjs";
import { contentAll, contentEn, DEMO_SLUGS_ALL, SLUGS_EN } from "../demo/data.en.mjs";

describe("demo data", () => {
  const d = buildDemo(Date.now(), contentAll);

  it("holds the German and the English projects, English ones as en-…", () => {
    assert.deepEqual(d.slugs, DEMO_SLUGS_ALL);
    assert.deepEqual(DEMO_SLUGS_ALL, [...DEMO_SLUGS, ...SLUGS_EN]);
    assert.ok(SLUGS_EN.every((s) => s.startsWith("en-")), "the web app tells the languages apart by the prefix");
    assert.ok(DEMO_SLUGS.every((s) => !s.startsWith("en-")));
  });

  it("gives every project its own code", () => {
    const codes = d.projects.map((p) => p.code);
    assert.equal(new Set(codes).size, codes.length, codes.join());
  });

  it("links only within the same language", () => {
    const lang = (slug) => (slug.startsWith("en-") ? "en" : "de");
    for (const i of d.items) {
      for (const w of (i.waiting_on || "").split(",").filter((x) => x.includes(":"))) {
        assert.equal(lang(w.split(":")[0]), lang(i.project_slug), `${i.project_slug}:${i.kind}${i.seq} waits on ${w}`);
        assert.ok(d.slugs.includes(w.split(":")[0]), `unknown project in ${w}`);
      }
      for (const a of (i.also_in || "").split(",").filter(Boolean)) {
        assert.equal(lang(a), lang(i.project_slug), `${i.project_slug}:${i.kind}${i.seq} also in ${a}`);
      }
    }
  });

  it("labels (D48): the same items in both languages, stored as the worker stores them", () => {
    const labelled = (slugs) => d.items.filter((i) => slugs.includes(i.project_slug) && i.labels)
      .map((i) => `${slugs.indexOf(i.project_slug)}:${i.kind}${i.seq}`).sort();
    assert.ok(labelled(DEMO_SLUGS).length > 5, "the demo shows labels");
    assert.deepEqual(labelled(SLUGS_EN), labelled(DEMO_SLUGS));
    for (const i of d.items.filter((x) => x.labels)) {
      const list = i.labels.split(",");
      assert.ok(list.length <= 5 && list.every((l) => l === l.toLowerCase() && /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(l) && l.length <= 30), i.labels);
    }
  });

  it("decision log (A92): every closed decision has an outcome, each language one of the AI still to confirm", () => {
    const made = d.items.filter((i) => i.kind === "D" && i.status === "done");
    assert.ok(made.length >= 12 && made.every((i) => i.result && i.decided_by), "outcome and who decided");
    const open = (slugs) => made.filter((i) => slugs.includes(i.project_slug) && i.decided_by === "ai" && !i.confirmed_by).map((i) => `${slugs.indexOf(i.project_slug)}:D${i.seq}`);
    assert.equal(open(DEMO_SLUGS).length, 1);
    assert.deepEqual(open(SLUGS_EN), open(DEMO_SLUGS));
    assert.ok(made.every((i) => i.decided_by !== "ai" || i.rationale));
  });

  it("builds the English projects alone too (the screenshots)", () => {
    assert.deepEqual(buildDemo(Date.now(), contentEn).slugs, SLUGS_EN);
  });
});
