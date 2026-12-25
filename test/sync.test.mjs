/*
 * Things that exist twice and must stay in step (I30): texts in both languages, constants and rules that the worker, the MCP
 * server and the web app each hold a copy of, and the documents that come in German and English. Reads the sources only –
 * no server, no browser – and names the place that drifted. CLAUDE.md lists these pairs as "keep in sync".
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(join(root, file), "utf8");
const src = { worker: read("src/worker.js"), mcp: read("src/mcp.js"), oauth: read("src/oauth.js"), ui: read("src/ui.html"), footer: read("src/next-footer.js") };

// The expression a top-level `const NAME = …` is set to, cut out of the source: from the "=" to the end of the statement
// (";" or the "," before the next name of the same declaration), skipping strings, templates, regular expressions, comments.
function initializer(code, name, file) {
  const m = new RegExp(`^(?:export )?const (?:[^\\n]*?, )?${name} = `, "m").exec(code);
  assert.ok(m, `${file}: const ${name} not found`);
  let i = m.index + m[0].length, depth = 0, prev = "=";
  const start = i;
  for (; i < code.length; i++) {
    const c = code[i];
    if (c === '"' || c === "'" || c === "`") {
      for (i++; code[i] !== c; i++) if (code[i] === "\\") i++;
    } else if (c === "/" && code[i + 1] === "/") {
      while (code[i] !== "\n") i++;
      continue;
    } else if (c === "/" && code[i + 1] === "*") {
      i = code.indexOf("*/", i) + 1;
      continue;
    } else if (c === "/" && /[=(,:;!&|?{}[\n]/.test(prev)) {
      // a regular expression (a division follows a value)
      for (i++; code[i] !== "/"; i++) {
        if (code[i] === "\\") i++;
        else if (code[i] === "[") while (code[i] !== "]") i += code[i] === "\\" ? 2 : 1;
      }
    } else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (!depth && (c === ";" || c === ",")) break;
    if (!/\s/.test(code[i])) prev = code[i];
  }
  return code.slice(start, i);
}

// Its value. Names the expression uses but that are defined elsewhere in the file stand in as harmless stubs: the texts call
// helpers only inside their functions, which this test never runs.
function valueOf(code, name, file) {
  const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : stub), apply: () => stub });
  const scope = new Proxy({}, {
    has: (t, k) => typeof k === "string" && !(k in globalThis),
    get: (t, k) => (k === Symbol.unscopables ? undefined : stub),
  });
  return new Function("scope", `with (scope) { return (${initializer(code, name, file)}); }`)(scope);
}

// Every path to a text, with its kind: "title:string", "homeScope:function/2", "density.wrap:string".
function shape(value, path = "") {
  if (typeof value === "function") return [`${path}:function/${value.length}`];
  if (Array.isArray(value)) return [`${path}:array/${value.length}`];
  if (value && typeof value === "object") return Object.keys(value).flatMap((k) => shape(value[k], path ? `${path}.${k}` : k));
  return [`${path}:${typeof value}`];
}
const onlyIn = (a, b) => a.filter((x) => !b.includes(x));

function assertBothLanguages(code, name, file) {
  const texts = valueOf(code, name, file);
  assert.deepEqual(Object.keys(texts).sort(), ["de", "en"], `${file}: ${name} has German and English`);
  const de = shape(texts.de), en = shape(texts.en);
  assert.deepEqual(
    { onlyGerman: onlyIn(de, en), onlyEnglish: onlyIn(en, de) },
    { onlyGerman: [], onlyEnglish: [] },
    `${file}: ${name} differs between the languages (missing text, or a text in one language and a function in the other)`,
  );
  return texts;
}

describe("texts exist in both languages", () => {
  it("web app: STRINGS", () => {
    assertBothLanguages(src.ui, "STRINGS", "src/ui.html");
  });

  it("web app: every text the page asks for exists", () => {
    const de = valueOf(src.ui, "STRINGS", "src/ui.html").de;
    const asked = new Set();
    for (const m of src.ui.matchAll(/\btr\("([A-Za-z0-9_]+)"\s*[,)]/g)) asked.add(m[1]); // not tr("depsTag_" + kind)
    const markup = src.ui.replace(/<script>[\s\S]*?<\/script>/g, ""); // the fixed texts of the page (applyStaticTexts)
    for (const m of markup.matchAll(/\bdata-t="([^"]+)"/g)) asked.add(m[1]);
    for (const m of markup.matchAll(/\bdata-t-attr="([^"]+)"/g)) for (const pair of m[1].split(";")) asked.add(pair.split(":")[1]);
    assert.ok(asked.size > 100 && asked.has("homeOpen"), "found the calls and the markup");
    assert.deepEqual([...asked].filter((k) => !(k in de)), [], "texts used in the page but missing in STRINGS");
  });

  it("MCP server: instructions, answers and tools", () => {
    assertBothLanguages(src.mcp, "MSG", "src/mcp.js");
    const instructions = valueOf(src.mcp, "INSTRUCTIONS", "src/mcp.js");
    assert.deepEqual(Object.keys(instructions).sort(), ["de", "en"]);
    // toolList(lang) builds the tools from one list of texts per language: each tool and parameter in both.
    const tools = /^function toolList\(lang\) \{\n([\s\S]*?)\n\}\n/m.exec(src.mcp);
    assert.ok(tools, "toolList found");
    const pick = [...tools[1].matchAll(/\bde: (["`])/g)].length, pickEn = [...tools[1].matchAll(/\ben: (["`])/g)].length;
    assert.equal(pick, pickEn, "toolList: as many German as English texts");
  });

  it("API text answers and the consent page", () => {
    assertBothLanguages(src.worker, "TEXT", "src/worker.js");
    assertBothLanguages(src.footer, "TEXT", "src/next-footer.js");
    assertBothLanguages(src.oauth, "PAGE_TEXT", "src/oauth.js");
  });
});

describe("copies of the same rule agree", () => {
  const same = (name, a, b) => {
    assert.deepEqual(valueOf(src[a], name, a), valueOf(src[b], name, b), `${name} differs between ${a} and ${b}`);
  };

  it("effort and benefit: worker and web app", () => {
    for (const name of ["SIZED_KINDS", "EFFORTS", "BENEFITS"]) same(name, "worker", "ui");
  });

  it("the order of Next: the weights in the footer and in the web app", () => {
    for (const name of ["BENEFIT_PTS", "EFFORT_COST", "DUE_SOON"]) same(name, "footer", "ui");
  });

  it("limits: sources, further projects, labels, title and description lengths", () => {
    same("MAX_SOURCES", "worker", "ui");
    same("MAX_LABELS", "worker", "ui");
    same("LABEL_MAX", "worker", "ui");
    assert.equal(String(valueOf(src.worker, "LABEL_RE", "worker")), String(valueOf(src.ui, "LABEL_RE", "ui")), "LABEL_RE differs");
    same("MAX_ALSO_IN", "worker", "ui");
    same("TITLE_TARGET", "mcp", "ui");
    same("BODY_HINT_AT", "mcp", "ui");
  });

  it("review pile: which kinds, how long the note, and the same statuses everywhere", () => {
    same("REVIEW_KINDS", "worker", "ui");
    same("REVIEW_NOTE_MAX", "worker", "ui");
    const statuses = valueOf(src.worker, "STATUSES", "worker");
    assert.deepEqual(valueOf(src.mcp, "STATUS", "mcp"), statuses);
    assert.deepEqual(Object.keys(valueOf(src.ui, "STRINGS", "ui").de.statuses).sort(), [...statuses].sort());
    assert.deepEqual(Object.keys(valueOf(src.worker, "TEXT", "worker").de.statuses).sort(), [...statuses].sort());
    // the table's own list (the newest migration that defines it)
    const table = readdirSync(join(root, "migrations")).sort().map((f) => /CHECK \(status IN \(([^)]*)\)\)/.exec(read(`migrations/${f}`))?.[1]).filter(Boolean).at(-1);
    assert.deepEqual(table.split(",").map((x) => x.trim().replace(/'/g, "")).sort(), [...statuses].sort());
  });

  it("warnings: which kinds are measures, how a warning ends, and where an open one stands", () => {
    same("MEASURE_KINDS", "worker", "ui");
    same("RESOLUTIONS", "worker", "ui");
    for (const [file, name] of [["worker", "TEXT"], ["ui", "STRINGS"]]) {
      assert.deepEqual(Object.keys(valueOf(src[file], name, file).de.resolutions), valueOf(src.worker, "RESOLUTIONS", "worker"), `${file}: ${name}.resolutions`);
    }
    // warningState: the same steps, apart from how each file names "open" and the warning's letter
    const body = (code) => /function warningState\(it\) \{\n([\s\S]*?)\n\}/.exec(code)[1].replace(/WARNING_KIND/g, '"W"').replace(/isOpenItem/g, "isOpen");
    assert.equal(body(src.ui), body(src.worker));
  });

  it("decision log: who may decide, and which decisions are provisional", () => {
    same("DECISION_KIND", "worker", "ui");
    same("DECIDERS", "worker", "ui");
    const body = (code, name) => new RegExp(`function ${name}\\(it\\) \\{\\n([\\s\\S]*?)\\n\\}`).exec(code)[1];
    for (const name of ["isProvisional", "oldOutcome"]) assert.equal(body(src.ui, name), body(src.worker, name), name);
  });

  it("sub-items: worker and web app read the same lines", () => {
    // The worker keeps more groups (it rewrites the line); what matches is the same.
    const plain = (re) => re.source.replace(/(?<!\\)[()]/g, "") + "/" + re.flags;
    assert.equal(plain(valueOf(src.worker, "CHECK_LINE_RE", "worker")), plain(valueOf(src.ui, "CHECK_LINE_RE", "ui")));
  });

  it("undo: every field the web app puts back is compared by the worker", () => {
    const expect = valueOf(src.worker, "EXPECT_COLS", "worker");
    assert.deepEqual(valueOf(src.ui, "UNDO_FIELDS", "ui").filter((f) => !expect.includes(f)), []);
  });

  it("footer markers: the same rule for the colon", () => {
    const rule = (code, name) => new RegExp(`\\bconst ${name} = \\(label\\) => \\((/.+?/u)\\.test\\(label\\)`).exec(code)?.[1];
    assert.ok(rule(src.worker, "groupMark"), "groupMark found");
    assert.equal(rule(src.ui, "mark"), rule(src.worker, "groupMark"));
  });

  it("the page holds the version placeholder exactly once", () => {
    assert.equal(src.ui.split("__UI_VERSION__").length - 1, 1);
  });

  it("the worker exports no plain numbers or strings (its named exports must be handlers or objects)", () => {
    const plain = [...src.worker.matchAll(/^export (?:const|let|var) (\w+) = (?=["'`\d-])/gm)].map((m) => m[1]);
    assert.deepEqual(plain, []);
  });

  it("migrations are numbered without gaps or repeats", () => {
    const numbers = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort().map((f) => Number(f.slice(0, 4)));
    assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
  });
});

describe("documents in two languages have the same structure", () => {
  // Not the wording – only what a forgotten section, table row or example would change.
  const outline = (file) => {
    const lines = read(file).split("\n");
    const count = (re) => lines.filter((l) => re.test(l)).length;
    return { h1: count(/^# /), h2: count(/^## /), h3: count(/^### /), codeFences: count(/^```/), tableRows: count(/^\|/) };
  };
  const pairs = [
    ["README.md", "README.de.md"],
    ["docs/MCP.en.md", "docs/MCP.md"],
    ["docs/METHODOLOGY.md", "docs/METHODIK.md"],
    ["docs/PROMPT.en.md", "docs/PROMPT.md"],
    ["docs/SETUP.md", "docs/SETUP.de.md"],
    ["skills/en/prioflow/SKILL.md", "skills/de/prioflow/SKILL.md"],
  ];
  for (const [en, de] of pairs) {
    it(`${en} ↔ ${de}`, () => {
      assert.deepEqual(outline(en), outline(de), `${en} and ${de}: sections, examples or table rows differ`);
    });
  }

  it("the prompt names the same methodology version in both languages", () => {
    const version = (file) => /\bv(\d+\.\d+)\b/.exec(read(file))?.[1];
    assert.ok(version("docs/METHODIK.md"), "a version in the methodology");
    assert.equal(version("docs/METHODOLOGY.md"), version("docs/METHODIK.md"));
  });
});
