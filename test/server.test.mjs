// How the tests and the pictures start their worker (server.mjs): on a free port, and only a server of our own counts.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { BASE, USER, AI } from "./helpers.mjs";
import { freePorts, newToken, whoAnswers } from "./server.mjs";

// A server that gives the same answer to everything.
async function answering(status, body) {
  const s = createServer((req, res) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); });
  await new Promise((r) => { s.listen(0, r); });
  const { port } = s.address();
  return { port, base: `http://localhost:${port}`, close: () => new Promise((r) => { s.close(r); s.closeAllConnections(); }) };
}

describe("a worker of our own for the tests (server.mjs)", () => {
  it("gets ports nobody listens on, each one different", async () => {
    const busy = await answering(200, { ok: true });
    const ports = await freePorts(30);
    assert.equal(new Set(ports).size, 30);
    assert.ok(!ports.includes(busy.port) && !ports.includes(Number(new URL(BASE).port)));
    await busy.close();
  });

  it("takes only the server that accepts its own token – the worker of another checkout answers as well", async () => {
    assert.equal(await whoAnswers(BASE, USER), "ours");
    assert.equal(await whoAnswers(BASE, newToken("test-user")), "foreign", "started with other tokens");
    assert.equal(await whoAnswers(BASE, AI), "foreign", "not the human's token");
    for (const [status, body, who] of [[200, { ok: true }, "foreign"], [200, { actor: "user", guest: true }, "foreign"], [404, {}, "foreign"], [503, {}, null]]) {
      const s = await answering(status, body);
      assert.equal(await whoAnswers(s.base, USER), who, `${status} ${JSON.stringify(body)}`);
      await s.close();
    }
    const [nobody] = await freePorts(1);
    assert.equal(await whoAnswers(`http://localhost:${nobody}`, USER), null);
  });
});
