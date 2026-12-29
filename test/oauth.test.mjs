// OAuth for MCP clients (src/oauth.js): the flow itself and the connected apps (W7). The limits of the open endpoints
// are tested in zz-oauth-limits.test.mjs, which has to run last. Run with `npm test`.
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { BASE, USER, AI, api, REDIRECT, oauthRegister, oauthConsent, oauthToken, oauthConnect, mcpStatus, freshProject, events, refOf, mcp } from "./helpers.mjs";

const connections = async () => (await api("/oauth/connections")).body.connections;
// One registered client for most tests (registrations are limited); a further connection of it is a grant of its own.
let shared;
before(async () => { shared = (await oauthRegister("Shared app")).body.client_id; });
const connect = () => oauthConnect(null, shared);
// The connection that is new since `before` (a list of connections).
const added = async (before) => (await connections()).filter((x) => !before.some((b) => b.id === x.id));

describe("OAuth flow", () => {
  it("connects a client: register, consent with the user token, code for tokens, MCP as the AI", async () => {
    const c = await connect();
    assert.match(c.access_token, /^cto_/);
    assert.match(c.refresh_token, /^ctr_/);
    assert.equal(await mcpStatus(c.access_token), 200);
    // An OAuth token is valid on /mcp only, never on the API.
    assert.equal((await api("/me", { token: c.access_token })).status, 401);
  });

  it("refuses the AI token and a wrong token on the consent page, and a denial goes back to the app", async () => {
    for (const token of [AI, "wrong"]) {
      const r = await oauthConsent(shared, { token });
      assert.equal(r.status, 401);
      assert.equal(r.back, null, "no redirect, the page is shown again");
    }
    const denied = await oauthConsent(shared, { decision: "deny" });
    assert.equal(denied.status, 302);
    assert.equal(denied.back.searchParams.get("error"), "access_denied");
    assert.equal(denied.back.origin + denied.back.pathname, REDIRECT);
  });

  it("a code works once and only with its verifier; refreshing rotates the tokens", async () => {
    const consent = await oauthConsent(shared);
    const code = consent.back.searchParams.get("code");
    const swap = (verifier) => oauthToken({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: shared, redirect_uri: REDIRECT });
    assert.equal((await swap("x".repeat(43))).body.error, "invalid_grant", "wrong verifier");
    assert.equal((await swap(consent.verifier)).body.error, "invalid_grant", "the failed attempt used the code up");

    const c = await connect();
    const again = await oauthToken({ grant_type: "refresh_token", refresh_token: c.refresh_token, client_id: c.client_id });
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal(await mcpStatus(c.access_token), 401, "the old access token ends with the refresh");
    assert.equal(await mcpStatus(again.body.access_token), 200);
    const reuse = await oauthToken({ grant_type: "refresh_token", refresh_token: c.refresh_token, client_id: c.client_id });
    assert.equal(reuse.body.error, "invalid_grant", "a refresh token works once");
  });
});

describe("connected apps (W7)", () => {
  it("lists every connection with name and host, for the user token only", async () => {
    const c = await oauthConnect("Listed app");
    const mine = (await connections()).filter((x) => x.name === "Listed app");
    assert.equal(mine.length, 1);
    assert.equal(mine[0].host, "app.example");
    assert.ok(Date.now() - new Date(mine[0].last_active) < 60_000, mine[0].last_active);
    assert.ok(new Date(mine[0].expires) > Date.now());
    assert.ok(!JSON.stringify(mine[0]).includes(c.access_token) && !JSON.stringify(mine[0]).includes(c.refresh_token), "no secrets in the list");

    assert.equal((await api("/oauth/connections", { token: AI })).status, 403, "not for the AI token");
    assert.equal((await api("/oauth/connections", { token: c.access_token })).status, 401, "not for an OAuth token");
    assert.equal((await api("/oauth/connections/" + mine[0].id, { method: "DELETE", token: AI })).status, 403);
    assert.equal(await mcpStatus(c.access_token), 200, "a refused request ends nothing");
  });

  it("a refreshed connection stays one entry", async () => {
    const start = await connections();
    const c = await connect();
    const [mine] = await added(start);
    await oauthToken({ grant_type: "refresh_token", refresh_token: c.refresh_token, client_id: c.client_id });
    assert.deepEqual((await added(start)).map((x) => x.id), [mine.id]);
  });

  it("ending one connection cuts off its tokens at once and leaves the others", async () => {
    const start = await connections();
    const a = await connect();
    const [{ id }] = await added(start);
    const b = await connect();
    const r = await api("/oauth/connections/" + id, { method: "DELETE" });
    assert.deepEqual(r.body, { ended: 1 });
    assert.equal(await mcpStatus(a.access_token), 401);
    const refresh = await oauthToken({ grant_type: "refresh_token", refresh_token: a.refresh_token, client_id: a.client_id });
    assert.equal(refresh.body.error, "invalid_grant", "the app cannot renew either");
    assert.equal(await mcpStatus(b.access_token), 200);
    assert.ok(!(await connections()).some((x) => x.id === id));
    assert.deepEqual((await api("/oauth/connections/" + id, { method: "DELETE" })).body, { ended: 0 }, "ending it again is no error");
    // The way back: the same client connects again after a new consent.
    const consent = await oauthConsent(a.client_id);
    assert.equal(consent.status, 302);
  });

  it("a refresh on its way while the connection is ended does not bring it back", async () => {
    // Both at once, several times: whichever comes first, afterwards no token of that connection may work.
    for (let round = 0; round < 12; round++) {
      const start = await connections();
      const c = await connect();
      const [{ id }] = await added(start);
      const [refresh, end] = await Promise.all([
        oauthToken({ grant_type: "refresh_token", refresh_token: c.refresh_token, client_id: c.client_id }),
        api("/oauth/connections/" + id, { method: "DELETE" }),
      ]);
      assert.equal(end.status, 200);
      assert.ok(!(await connections()).some((x) => x.id === id), `round ${round}: the connection is still listed`);
      assert.equal(await mcpStatus(c.access_token), 401);
      if (refresh.status === 200) assert.equal(await mcpStatus(refresh.body.access_token), 401, `round ${round}: the renewed token still works`);
      else assert.equal(refresh.body.error, "invalid_grant");
    }
  });

  it("a refresh token used twice at once works once", async () => {
    const c = await connect();
    const use = () => oauthToken({ grant_type: "refresh_token", refresh_token: c.refresh_token, client_id: c.client_id });
    const results = await Promise.all([use(), use(), use(), use()]);
    const ok = results.filter((r) => r.status === 200);
    assert.equal(ok.length, 1, JSON.stringify(results.map((r) => r.status)));
    assert.equal(await mcpStatus(ok[0].body.access_token), 200, "the one renewal stays valid");
    assert.equal(await mcpStatus(c.access_token), 401, "the old access token is gone");
  });

  it("ending all connections leaves the fixed tokens working", async () => {
    const a = await connect(), b = await connect();
    const n = (await connections()).length;
    assert.ok(n >= 2);
    assert.deepEqual((await api("/oauth/connections", { method: "DELETE" })).body, { ended: n });
    assert.deepEqual(await connections(), []);
    assert.equal(await mcpStatus(a.access_token), 401);
    assert.equal(await mcpStatus(b.access_token), 401);
    assert.equal(await mcpStatus(AI), 200, "TOKEN_AI is not an OAuth connection");
    assert.equal((await api("/me")).status, 200);
  });
});

// Where a change came from (D47): /mcp is stateless, the client names itself only in initialize – kept at its OAuth client
// and looked up through the token for every write. Static tokens and the API name no client.
describe("origin of changes (D47)", () => {
  const S = "https://claude.ai/code/session_01ORIGIN";
  let p, app;
  let id = 0;
  const rpc = async (token, method, params = {}) => {
    const res = await fetch(BASE + "/mcp", {
      method: "POST",
      headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    });
    return (await res.json()).result;
  };
  const call = async (name, args) => (await rpc(app.access_token, "tools/call", { name, arguments: args })).content[0].text;
  const initialize = (clientInfo) => rpc(app.access_token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo });
  const latest = async (ref) => (await events(p, ref))[0];
  before(async () => {
    p = await freshProject("origin");
    app = await oauthConnect("Origin app"); // a client of its own: its clientInfo must not be set by another test
  });

  it("without clientInfo yet: the client_name of the registration", async () => {
    const ref = refOf(await call("cotrack_add", { project: p, kind: "A", title: "Nur App-Name" }));
    const ev = await latest(ref);
    assert.equal(ev.action, "created");
    assert.deepEqual(ev.data.client, { app: "Origin app" });
    assert.ok(!("session" in ev.data));
  });

  it("without session, with clientInfo from initialize: name and version, plus the registered name", async () => {
    const init = await initialize({ name: "claude-code", version: "2.1.0" });
    assert.equal(init.serverInfo.name, "cotrack");
    const ref = refOf(await call("cotrack_add", { project: p, kind: "A", title: "Mit clientInfo" }));
    await call("cotrack_update", { project: p, ref, status: "doing" });
    await call("cotrack_update", { project: p, ref, status: "done" });
    const evs = await events(p, ref);
    assert.deepEqual(evs.map((e) => e.action), ["done", "updated", "created"]);
    for (const e of evs) {
      assert.deepEqual(e.data.client, { name: "claude-code", version: "2.1.0", app: "Origin app" }, e.action);
      assert.ok(!("session" in e.data), e.action);
    }
    // a note, not a field: the item has no such column and the update named only status
    assert.deepEqual(Object.keys(evs[1].data).sort(), ["client", "status"]);
  });

  it("with session: both notes side by side, also for ticks and a conversion", async () => {
    const ref = refOf(await call("cotrack_add", { project: p, kind: "A", title: "Mit Session", body: "- [ ] eins", session: S }));
    await call("cotrack_update", { project: p, ref, check: "1", session: S });
    const tick = await latest(ref);
    assert.equal(tick.action, "checked");
    assert.equal(tick.data.session, S);
    assert.equal(tick.data.client.name, "claude-code");
    const idea = refOf(await call("cotrack_add", { project: p, kind: "I", title: "Idee" }));
    const conv = await call("cotrack_convert", { project: p, ref: idea, kind: "A", session: S });
    const target = refOf(conv.split(" → ")[1]);
    const [c] = await events(p, idea);
    assert.equal(c.action, "converted");
    assert.deepEqual([c.data.session, c.data.client.name], [S, "claude-code"]);
    const created = (await events(p, target)).find((e) => e.item_ref === target); // the list follows the conversion back to the idea
    assert.deepEqual([created.action, created.data.session, created.data.client.name], ["created", S, "claude-code"]);
  });

  it("a new initialize replaces the stored clientInfo; junk in it is trimmed or ignored", async () => {
    await initialize({ name: "  claude-code\u0007 ", version: "2.2.0" });
    let ref = refOf(await call("cotrack_add", { project: p, kind: "W", title: "Neue Version" }));
    assert.deepEqual((await latest(ref)).data.client, { name: "claude-code", version: "2.2.0", app: "Origin app" });
    await initialize({ name: "x".repeat(300) });
    ref = refOf(await call("cotrack_add", { project: p, kind: "W", title: "Langer Name" }));
    assert.deepEqual((await latest(ref)).data.client, { name: "x".repeat(100), app: "Origin app" });
    for (const junk of [undefined, "claude", { name: 5 }, { name: "  " }]) await initialize(junk); // nothing to keep: the last one stays
    ref = refOf(await call("cotrack_add", { project: p, kind: "W", title: "Unverändert" }));
    assert.equal((await latest(ref)).data.client.name, "x".repeat(100));
  });

  it("static token: unknown – nothing is guessed, not even from a User-Agent", async () => {
    const res = await fetch(BASE + "/mcp", {
      method: "POST",
      headers: { authorization: "Bearer " + AI, "content-type": "application/json", "user-agent": "claude-code/9.9" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", clientInfo: { name: "claude-code", version: "9.9" } } }),
    });
    assert.equal(res.status, 200);
    const ref = refOf((await mcp("cotrack_add", { project: p, kind: "A", title: "Statisch", session: S })).text);
    const ev = await latest(ref);
    assert.equal(ev.data.client, "unknown");
    assert.equal(ev.data.session, S);
    await mcp("cotrack_update", { project: p, ref, status: "done" });
    assert.equal((await latest(ref)).data.client, "unknown");
  });

  it("the web app and the API name no client, and a client in the request body is ignored", async () => {
    const r = await api(`/projects/${p}/items`, { method: "POST", body: { kind: "A", title: "Von Hand", client: { name: "faked" } } });
    assert.equal(r.status, 201);
    const ref = r.body.item.ref;
    assert.ok(!("client" in (await latest(ref)).data));
    await api(`/projects/${p}/items/${ref}`, { method: "PATCH", body: { status: "doing", client: { name: "faked" } } });
    assert.deepEqual((await latest(ref)).data, { status: "doing" });
  });

  it("footer and cotrack_changes work as before and do not show the note", async () => {
    const stand = Number((await mcp("cotrack_status", { project: p })).text.match(/(?:Stand|Version): (\d+)/)[1]);
    const ref = refOf(await call("cotrack_add", { project: p, kind: "A", title: "Nach dem Stand", owner: "ai", short: "Neu da" }));
    const done = refOf(await call("cotrack_add", { project: p, kind: "A", title: "Gleich fertig", owner: "ai", short: "Fertig" }));
    await call("cotrack_update", { project: p, ref: done, status: "done" });
    const delta = (await mcp("cotrack_footer", { project: p, since: String(stand), delta: true })).text;
    assert.match(delta, new RegExp(`(neu|new): \\[${ref}\\]\\(`));
    assert.match(delta, new RegExp(`(erledigt|done): \\[${done}\\]\\(`));
    const full = await call("cotrack_footer", { project: p });
    assert.match(full, new RegExp(`\\[${ref}\\]\\(${BASE}/#${p}/${ref}\\) Neu da`));
    const changes = (await mcp("cotrack_changes", { project: p, after: stand })).text;
    assert.match(changes, new RegExp(`^${ref} created \\((KI|AI)\\): Nach dem Stand`, "m"));
    assert.match(changes, new RegExp(`^${done} done \\((KI|AI)\\): status=done`, "m"));
    assert.doesNotMatch(changes, /client|claude-code|Origin app/);
    const api_ = await api(`/projects/${p}/footer?format=text&links=1&since=${stand}&delta=1`);
    assert.equal(api_.status, 200);
    assert.equal(api_.body.trim(), delta.trim());
  });
});
