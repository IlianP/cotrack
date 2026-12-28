/*
 * A worker of our own, started locally with `wrangler dev` – for the tests (run.mjs, migration.test.mjs) and the README pictures
 * (demo/screenshots.mjs). Several checkouts run side by side on one machine, so nothing may end up talking to somebody else's server
 * (it did, with ports drawn at random): the port is a free one from the system, and the server counts as ready only once it accepts
 * the token it was started with – a new one each time.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";

// n different ports nobody listens on: the system hands them out (port 0), all are held until the last one is known.
export async function freePorts(n) {
  const held = await Promise.all(Array.from({ length: n }, () => new Promise((resolve, reject) => {
    const s = createServer().once("error", reject);
    s.listen(0, () => resolve(s));
  })));
  const ports = held.map((s) => s.address().port);
  await Promise.all(held.map((s) => new Promise((r) => { s.close(r); })));
  return ports;
}

export const newToken = (who) => `${who}-${randomBytes(24).toString("hex")}`;

// Who answers there? "ours" = accepts the token as the human's (an open demo answers anyone, but as a guest), "foreign" = somebody
// else's server, null = nobody yet, or a server that is still starting.
export async function whoAnswers(base, token) {
  try {
    const res = await fetch(base + "/api/me", { headers: { authorization: "Bearer " + token }, signal: AbortSignal.timeout(20000) });
    if (res.status >= 500) return null;
    const me = await res.json().catch(() => null);
    return res.ok && me?.actor === "user" && !me.guest ? "ours" : "foreign";
  } catch {
    return null;
  }
}

// args: further arguments for `wrangler dev --local`. Returns { base, ready(), stop() }: ready() waits until our server answers and
// throws with its log if it does not; stop() ends it and resolves when it is gone.
export async function startWorker(wrangler, args, { cwd, env, user, ai }) {
  const [port, inspector] = await freePorts(2);
  const base = `http://localhost:${port}`;
  const server = spawn(wrangler, ["dev", "--local", "--port", String(port), "--inspector-port", String(inspector), ...args,
    "--var", `TOKEN_USER:${user}`, "--var", `TOKEN_AI:${ai}`], { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  for (const s of [server.stdout, server.stderr]) s.on("data", (d) => { log += d; });
  let running = true;
  const gone = new Promise((r) => server.once("exit", () => { running = false; r(); }));
  const fail = (why) => new Error(`${why}:\n${log.slice(-2000)}`);
  return {
    base,
    async ready() {
      for (let i = 0; i < 120 && running; i++) {
        const who = await whoAnswers(base, user);
        if (who === "ours") return;
        if (who === "foreign") throw fail(`another server answers on ${base}`);
        await new Promise((r) => setTimeout(r, 500));
      }
      throw fail("the local worker did not start");
    },
    stop() {
      if (running) try { process.kill(-server.pid, "SIGTERM"); } catch { server.kill("SIGTERM"); }
      return gone;
    },
  };
}
