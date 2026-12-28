#!/usr/bin/env node
/*
 * npm test – starts the worker locally (wrangler dev) on a fresh, temporary D1 database, runs test/*.test.mjs against it with
 * node:test and stops it again. No real data is touched: the database lives in a temporary folder, the tokens are test values
 * passed on the command line (they win over a .dev.vars), new for each run; port and start: server.mjs. Needs `npm install`
 * (wrangler); the browser tests also need Playwright and are skipped without it.
 *
 *   npm test                       all tests
 *   npm test -- test/api.test.mjs  only these files
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { newToken, startWorker } from "./server.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(root, "node_modules", ".bin", process.platform === "win32" ? "wrangler.cmd" : "wrangler");
if (!existsSync(wrangler)) {
  console.error("wrangler is missing – run `npm install` first.");
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "cotrack-test-"));
const user = newToken("test-user"), ai = newToken("test-ai");
const env = { ...process.env, CI: "1" }; // no prompts

let worker;
const stop = () => {
  worker?.stop();
  rmSync(dir, { recursive: true, force: true });
};
process.on("SIGINT", () => { stop(); process.exit(130); });

try {
  execFileSync(wrangler, ["d1", "migrations", "apply", "cotrack-db", "--local", "--persist-to", dir], { cwd: root, env, stdio: "pipe" });
  worker = await startWorker(wrangler, ["--persist-to", dir], { cwd: root, env, user, ai });
  await worker.ready();

  const asked = process.argv.slice(2);
  const files = asked.length ? asked : readdirSync(join(root, "test")).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => join("test", f));
  const test = spawn(process.execPath, ["--test", "--test-concurrency=1", ...files], { cwd: root, stdio: "inherit",
    env: { ...env, COTRACK_TEST_URL: worker.base, COTRACK_TEST_USER: user, COTRACK_TEST_AI: ai } });
  const code = await new Promise((r) => test.on("exit", r));
  stop();
  process.exit(code ?? 1);
} catch (err) {
  console.error(err.message || err);
  stop();
  process.exit(1);
}
