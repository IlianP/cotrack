// Shared by the tests: the local worker started by test/run.mjs, both tokens, and small clients for the API and MCP.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";

export const BASE = process.env.COTRACK_TEST_URL;
export const USER = process.env.COTRACK_TEST_USER;
export const AI = process.env.COTRACK_TEST_AI;
if (!BASE || !USER || !AI) throw new Error("start the tests with `npm test` (test/run.mjs starts the local worker)");

// API call as the user (or with another token / extra headers). Returns { status, headers, body }.
export async function api(path, { method = "GET", body, token = USER, headers = {} } = {}) {
  const res = await fetch(BASE + "/api" + path, {
    method,
    headers: { authorization: "Bearer " + token, ...(body ? { "content-type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, headers: res.headers, body: data };
}

let rpc = 0;
// One MCP tool call as the AI. Returns { text, error }.
export async function mcp(name, args) {
  const res = await fetch(BASE + "/mcp", {
    method: "POST",
    headers: { authorization: "Bearer " + AI, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpc, method: "tools/call", params: { name, arguments: args } }),
  });
  const data = await res.json();
  return { text: data.result.content[0].text, error: !!data.result.isError };
}

export async function mcpRaw(method, params = {}) {
  const res = await fetch(BASE + "/mcp", {
    method: "POST",
    headers: { authorization: "Bearer " + AI, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpc, method, params }),
  });
  return (await res.json()).result;
}

// A project of its own for each test file, so files never see each other's items.
export async function freshProject(prefix, extra = {}) {
  const slug = `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
  const r = await api("/projects", { method: "POST", body: { slug, name: slug, ...extra } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return slug;
}

export const item = async (slug, ref) => (await api(`/projects/${slug}/items/${ref}`)).body.item;
export const events = async (slug, ref) => (await api(`/projects/${slug}/items/${ref}/events`)).body.events;
export const refOf = (text) => /^\[?([A-Z]+\d+)/.exec(text)?.[1]; // "[A7](https://…) angelegt: …"

/* OAuth, as an MCP client does it (src/oauth.js): register, let the human allow it on the consent page, swap the code. */
export const REDIRECT = "https://app.example/callback";

export async function oauthRegister(name = "Test app", extra = {}) {
  const res = await fetch(BASE + "/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: name, redirect_uris: [REDIRECT], ...extra }),
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
}

// The consent form as the browser sends it. Returns the response (302 back to the app, or the page again).
export async function oauthConsent(clientId, { token = USER, decision = "allow", verifier = randomBytes(32).toString("base64url") } = {}) {
  const form = new URLSearchParams({
    client_id: clientId, redirect_uri: REDIRECT, response_type: "code", state: "st1",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
    decision, token,
  });
  const res = await fetch(BASE + "/authorize", { method: "POST", body: form, redirect: "manual" });
  const location = res.headers.get("location");
  return { status: res.status, headers: res.headers, verifier, text: location ? "" : await res.text(), back: location ? new URL(location) : null };
}

export async function oauthToken(params) {
  const res = await fetch(BASE + "/token", { method: "POST", body: new URLSearchParams(params) });
  return { status: res.status, body: await res.json() };
}

// A complete connection: { client_id, access_token, refresh_token }. With clientId an already registered client connects
// once more (registrations are limited per hour, see LIMITS in src/oauth.js – tests share a client where they can).
export async function oauthConnect(name = "Test app", clientId = null) {
  if (!clientId) {
    const reg = await oauthRegister(name);
    assert.equal(reg.status, 201, JSON.stringify(reg.body));
    clientId = reg.body.client_id;
  }
  const consent = await oauthConsent(clientId);
  assert.equal(consent.status, 302, consent.text);
  const tok = await oauthToken({
    grant_type: "authorization_code", code: consent.back.searchParams.get("code"), code_verifier: consent.verifier,
    client_id: clientId, redirect_uri: REDIRECT,
  });
  assert.equal(tok.status, 200, JSON.stringify(tok.body));
  return { client_id: clientId, ...tok.body };
}

// An MCP call with any bearer token: the HTTP status tells whether the token is (still) accepted.
export async function mcpStatus(token) {
  const res = await fetch(BASE + "/mcp", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  await res.arrayBuffer();
  return res.status;
}
