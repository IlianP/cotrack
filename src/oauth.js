/**
 * OAuth 2.1 for the MCP server (decided 2026-11-08, D11) – without a library, like the rest of cotrack.
 *
 * Why: claude.ai and ChatGPT cannot send an Authorization header from their connector dialogs, so until now
 * the AI token had to sit in the URL (/mcp/<token>, removed since). With OAuth the connector URL is just /mcp; on connecting,
 * the client opens a cotrack consent page once, the human confirms with their user token, and the client
 * receives short-lived tokens. No secret appears in the URL.
 *
 * The flow, as the MCP specification (2025-06-18) asks for it:
 *   1. POST /mcp without a token → 401 with "WWW-Authenticate: Bearer resource_metadata=…"
 *   2. GET  /.well-known/oauth-protected-resource[/mcp]   → which authorization server protects /mcp (RFC 9728)
 *   3. GET  /.well-known/oauth-authorization-server       → where to register, authorize and get tokens (RFC 8414)
 *   4. POST /register                                     → the client registers itself (RFC 7591)
 *   5. GET  /authorize  → consent page; POST /authorize   → after the user token: redirect with a code (PKCE S256)
 *   6. POST /token      → code → access token (1 h) + refresh token (30 days, rotated on every use)
 *   7. POST /mcp with "Authorization: Bearer cto_…"       → actor "ai"
 *   (POST /revoke ends a connection, RFC 7009.)
 *
 * Only the human can authorize (TOKEN_USER); tokens issued here always act as "ai", so changes made through a
 * connector are attributed to the AI as before. Secrets are stored as SHA-256 hashes only (migrations/0005_oauth.sql).
 *
 * Two of these endpoints answer anyone, as the specification requires: /register and the consent page. Both are limited
 * (LIMITS, migrations/0012_oauth_limits.sql), and clients that never completed a connection are removed after a week.
 * The human sees the connections in the web app (☰ → Verbundene Apps) and can end them there (listConnections,
 * endConnections; routes in src/worker.js).
 */
import { tokenActor, preferredLang } from "./worker.js";

const SCOPE = "mcp";
const CODE_TTL = 120; // seconds
const ACCESS_TTL = 3600;
const REFRESH_TTL = 30 * 24 * 3600;
const AUTH_METHODS = ["none", "client_secret_post", "client_secret_basic"];
const PKCE_RE = /^[A-Za-z0-9\-._~]{43,128}$/;
// The only request parameters carried through the consent page. Anything else (e.g. "decision" or "token" smuggled
// into the authorization URL) is dropped, so a client cannot pre-fill the user's choice.
// What anyone can do without a token is limited per address and for the instance as a whole (W6, I25): registering clients
// (each one is a row in oauth_clients) and wrong user tokens on the consent page. A window is counted in oauth_limits.
// The total keeps the table and the database's write quota safe even against many addresses; reaching it only delays new
// connections – existing ones refresh their tokens at /token, which is not limited here.
const LIMITS = {
  register: { window: 3600, perAddress: 10, total: 60 },
  consent: { window: 600, perAddress: 10, total: 200 },
};
const UNUSED_CLIENT_TTL = 7 * 24 * 3600; // a registered client that never received a token
const AUTHORIZE_PARAMS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "scope", "resource"];

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, mcp-protocol-version",
};

// The consent page speaks the browser's language (Accept-Language, same rule as the web app: German or English).
// Only the page is translated; error codes and descriptions for the client stay English, as OAuth expects.
const PAGE_TEXT = {
  de: {
    title: "cotrack verbinden",
    someApp: "Eine App",
    intro: (name) =>
      `<strong>${name}</strong> möchte auf deine offenen Punkte in cotrack zugreifen – lesen und ändern.
Änderungen über diese Verbindung werden als <strong>KI</strong> protokolliert.`,
    redirect: "Weiterleitung danach zu:",
    tokenLabel: "Dein Nutzer-Token (derselbe wie in der Web-App)",
    wrongToken: "Der Token stimmt nicht. Nur der Nutzer-Token ist hier gültig, nicht der KI-Token.",
    tooMany: (min) => `Zu viele Fehlversuche. Bitte in ${min} ${min === 1 ? "Minute" : "Minuten"} noch einmal versuchen.`,
    allow: "Zugriff erlauben",
    deny: "Ablehnen",
    notYou: "Nicht du hast die Verbindung gestartet? Dann ablehnen.",
    fatal: {
      invalid_request: "Ungültige Anfrage.",
      unknown_client: "Unbekannter Client. Bitte die Verbindung in der App neu einrichten.",
      unregistered_redirect: "Die Weiterleitungsadresse ist für diesen Client nicht registriert.",
    },
  },
  en: {
    title: "Connect cotrack",
    someApp: "An app",
    intro: (name) =>
      `<strong>${name}</strong> wants to access your open points in cotrack – to read and change them.
Changes made through this connection are logged as <strong>AI</strong>.`,
    redirect: "Afterwards you are sent back to:",
    tokenLabel: "Your user token (the same as in the web app)",
    wrongToken: "That token is not correct. Only the user token works here, not the AI token.",
    tooMany: (min) => `Too many failed attempts. Please try again in ${min} ${min === 1 ? "minute" : "minutes"}.`,
    allow: "Allow access",
    deny: "Deny",
    notYou: "You did not start this connection? Then deny it.",
    fatal: {
      invalid_request: "Invalid request.",
      unknown_client: "Unknown client. Please set up the connection in the app again.",
      unregistered_redirect: "The redirect address is not registered for this client.",
    },
  },
};

/** Handles the OAuth endpoints; returns null for any other path. */
export async function handleOAuth(request, env, url) {
  const path = url.pathname;
  const route =
    path === "/.well-known/oauth-protected-resource" || path.startsWith("/.well-known/oauth-protected-resource/")
      ? "prm"
      : path === "/.well-known/oauth-authorization-server" || path.startsWith("/.well-known/oauth-authorization-server/")
        ? "asm"
        : { "/register": "register", "/authorize": "authorize", "/token": "token", "/revoke": "revoke" }[path];
  if (!route) return null;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  const origin = url.origin;
  try {
    if (route === "prm" && request.method === "GET") return metadata(protectedResourceMetadata(origin));
    if (route === "asm" && request.method === "GET") return metadata(authorizationServerMetadata(origin));
    if (route === "register" && request.method === "POST") return await register(request, env.DB);
    const lang = preferredLang(request.headers.get("accept-language"));
    if (route === "authorize" && request.method === "GET") return await authorizeGet(env.DB, url, lang);
    if (route === "authorize" && request.method === "POST") return await authorizePost(request, env, origin, lang);
    if (route === "token" && request.method === "POST") return await token(request, env.DB, origin);
    if (route === "revoke" && request.method === "POST") return await revoke(request, env.DB);
    return new Response("Method Not Allowed", { status: 405, headers: CORS });
  } catch (err) {
    console.error(err);
    // Also reached when migration 0005 has not been applied yet: OAuth is then unavailable, the static tokens keep working.
    return oauthError("server_error", "OAuth is not available right now", 500);
  }
}

/**
 * An OAuth access token on /mcp: { actor, clientId } – the client it was issued to tells where a change came from (D47) –
 * or null. Never throws (e.g. before migration 0005 is applied).
 */
export async function oauthAuth(db, token) {
  if (!token || !token.startsWith("cto_")) return null;
  try {
    const row = await db
      .prepare("SELECT actor, client_id, expires_at FROM oauth_tokens WHERE hash = ? AND kind = 'access'")
      .bind(await sha256hex(token))
      .first();
    return row && row.expires_at > nowSec() ? { actor: row.actor, clientId: row.client_id } : null;
  } catch (err) {
    console.error(err);
    return null;
  }
}

/** Actor for an OAuth access token on /mcp, or null. */
export async function oauthActor(db, token) {
  return (await oauthAuth(db, token))?.actor ?? null;
}

/*
 * Where a change came from (decision D47). MCP clients name themselves ("clientInfo": {name, version}) only in the initialize
 * request; /mcp is stateless, so a later tools/call does not carry it. saveClientInfo keeps the latest one at the OAuth client
 * the token belongs to (migration 0013), clientOrigin reads it back together with the client_name of the registration.
 * Both are what the client said about itself – nothing is inferred (no User-Agent or the like). Neither ever throws: the
 * origin is a note, a failure must not stop the request.
 */
const CLIENT_INFO_MAX = { name: 100, version: 50 };
const cleanInfo = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "");

/** The clientInfo of an initialize request, trimmed: { name, version? } or null when it names nothing. */
export function normClientInfo(info) {
  if (!info || typeof info !== "object" || Array.isArray(info)) return null;
  const name = cleanInfo(info.name, CLIENT_INFO_MAX.name);
  if (!name) return null;
  const version = cleanInfo(info.version, CLIENT_INFO_MAX.version);
  return { name, ...(version ? { version } : {}) };
}

/** Stores the clientInfo at the client (only when it changed, so repeated initialize requests do not write). */
export async function saveClientInfo(db, clientId, info) {
  const clean = normClientInfo(info);
  if (!clientId || !clean) return;
  const value = JSON.stringify(clean);
  try {
    await db.prepare("UPDATE oauth_clients SET client_info = ? WHERE client_id = ? AND client_info IS NOT ?").bind(value, clientId, value).run();
  } catch (err) {
    console.error(err); // e.g. before migration 0013 – then only client_name is known
  }
}

/** { name?, version?, app? } of an OAuth client: name/version from its clientInfo, app = the client_name it registered. null when neither is known. */
export async function clientOrigin(db, clientId) {
  if (!clientId) return null;
  let row = null;
  try {
    row = await db.prepare("SELECT client_name, client_info FROM oauth_clients WHERE client_id = ?").bind(clientId).first();
  } catch {
    try {
      row = await db.prepare("SELECT client_name FROM oauth_clients WHERE client_id = ?").bind(clientId).first(); // before migration 0013
    } catch (err) {
      console.error(err);
    }
  }
  if (!row) return null;
  let info = null;
  try {
    info = row.client_info ? normClientInfo(JSON.parse(row.client_info)) : null;
  } catch {}
  const app = cleanInfo(row.client_name, CLIENT_INFO_MAX.name);
  if (!info && !app) return null;
  return { ...(info || {}), ...(app ? { app } : {}) };
}

/** WWW-Authenticate header for a 401 on /mcp: tells the client where to start the OAuth flow. */
export function wwwAuthenticate(origin, invalidToken = false) {
  const meta = `${origin}/.well-known/oauth-protected-resource/mcp`;
  return `Bearer resource_metadata="${meta}"${invalidToken ? ', error="invalid_token"' : ""}`;
}

/* ------------------------------------------------------------ metadata */

function protectedResourceMetadata(origin) {
  return {
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "cotrack",
  };
}

function authorizationServerMetadata(origin) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/authorize`,
    token_endpoint: `${origin}/token`,
    registration_endpoint: `${origin}/register`,
    revocation_endpoint: `${origin}/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: AUTH_METHODS,
    revocation_endpoint_auth_methods_supported: AUTH_METHODS,
    scopes_supported: [SCOPE],
    authorization_response_iss_parameter_supported: true,
  };
}

/* -------------------------------------------- dynamic client registration */

async function register(request, db) {
  let body;
  try {
    body = await request.json();
  } catch {
    return oauthError("invalid_client_metadata", "JSON body expected");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return oauthError("invalid_client_metadata", "JSON object expected");

  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(validRedirectUri)) {
    return oauthError("invalid_redirect_uri", "redirect_uris: 1-10 https URLs (http only for localhost), without fragment");
  }
  // RFC 7591 would default to client_secret_basic; MCP clients are usually public clients with PKCE.
  const method = body.token_endpoint_auth_method ?? "none";
  if (!AUTH_METHODS.includes(method)) return oauthError("invalid_client_metadata", "unsupported token_endpoint_auth_method");
  if (body.grant_types !== undefined && !(Array.isArray(body.grant_types) && body.grant_types.every((g) => ["authorization_code", "refresh_token"].includes(g)))) {
    return oauthError("invalid_client_metadata", "grant_types: authorization_code, refresh_token");
  }
  if (body.response_types !== undefined && !(Array.isArray(body.response_types) && body.response_types.every((r) => r === "code"))) {
    return oauthError("invalid_client_metadata", "response_types: code");
  }
  const name = typeof body.client_name === "string" ? body.client_name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100) : null;

  // Only a valid registration writes a row, so only those are counted – and refused beyond the limit.
  const { wait } = await reserve(db, request, "register");
  if (wait) return tooManyRequests("too many registrations, try again later", wait);

  const clientId = randomToken("ctc_");
  const secret = method === "none" ? null : randomToken("cts_");
  const t = nowSec();
  await db.batch([
    db
      .prepare("INSERT INTO oauth_clients (client_id, secret_hash, auth_method, client_name, redirect_uris, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(clientId, secret ? await sha256hex(secret) : null, method, name || null, JSON.stringify(uris), t),
    // Housekeeping: a client nobody ever connected with is of no use; one that was connected stays, also after "Trennen".
    db.prepare("DELETE FROM oauth_clients WHERE last_used_at IS NULL AND created_at < ?").bind(t - UNUSED_CLIENT_TTL),
  ]);
  return oauthJson(
    {
      client_id: clientId,
      client_id_issued_at: t,
      ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
      client_name: name || undefined,
      redirect_uris: uris,
      token_endpoint_auth_method: method,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: SCOPE,
    },
    201,
  );
}

// https anywhere; plain http only for loopback addresses (native apps, local tools). No fragments, no other schemes.
function validRedirectUri(u) {
  if (typeof u !== "string" || u.length > 2000) return false;
  let p;
  try {
    p = new URL(u);
  } catch {
    return false;
  }
  if (p.hash || u.includes("#")) return false;
  if (p.protocol === "https:") return true;
  return p.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(p.hostname);
}

/* ------------------------------------------------------------- authorize */

async function authorizeGet(db, url, lang) {
  const p = pickAuthorizeParams((key) => url.searchParams.get(key));
  const check = await checkAuthorizeRequest(db, p, url.origin);
  if (check.fatal) return consentPage({ fatal: check.fatal, lang }, 400);
  if (check.error) return redirectTo(check.redirectUri, { ...check.error, state: p.state, iss: url.origin });
  return consentPage({ params: p, client: check.client, redirectUri: check.redirectUri, lang });
}

async function authorizePost(request, env, origin, lang) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return consentPage({ fatal: "invalid_request", lang }, 400);
  }
  const p = pickAuthorizeParams((key) => form.get(key));
  const check = await checkAuthorizeRequest(env.DB, p, origin);
  if (check.fatal) return consentPage({ fatal: check.fatal, lang }, 400);
  if (check.error) return redirectTo(check.redirectUri, { ...check.error, state: p.state, iss: origin });

  // Exactly one decision, and it must be "allow"; anything else counts as a refusal.
  const decisions = form.getAll("decision");
  if (decisions.length !== 1 || decisions[0] !== "allow") {
    return redirectTo(check.redirectUri, { error: "access_denied", error_description: "The user denied access.", state: p.state, iss: origin });
  }
  // Guessing the user token is slowed down: after too many wrong ones the page refuses for the rest of the window –
  // before looking at the token, so a right guess does not get through either. Every attempt takes one of those left
  // before the token is looked at (parallel guesses cannot pass together); a right token gives it back.
  const page = { params: p, client: check.client, redirectUri: check.redirectUri, lang };
  const attempt = await reserve(env.DB, request, "consent");
  if (attempt.wait) return consentPage({ ...page, tooMany: attempt.wait }, 429);
  // Only the human may connect a client: the AI token is deliberately not accepted here.
  const userToken = form.get("token");
  if (typeof userToken !== "string" || (await tokenActor(userToken.trim(), env)) !== "user") {
    return consentPage({ ...page, wrongToken: true }, 401);
  }
  await attempt.release();

  const code = randomToken("ctk_");
  await env.DB
    .prepare(
      "INSERT INTO oauth_codes (hash, client_id, redirect_uri, code_challenge, scope, resource, actor, expires_at) VALUES (?, ?, ?, ?, ?, ?, 'ai', ?)",
    )
    .bind(await sha256hex(code), check.client.client_id, check.redirectUri, p.code_challenge, SCOPE, check.resource, nowSec() + CODE_TTL)
    .run();
  return redirectTo(check.redirectUri, { code, state: p.state, iss: origin });
}

function pickAuthorizeParams(get) {
  const p = {};
  for (const key of AUTHORIZE_PARAMS) {
    const v = get(key);
    if (typeof v === "string" && v !== "") p[key] = v;
  }
  return p;
}

/**
 * Validates an authorization request. Problems with client or redirect URI are shown on the page ("fatal", a key of
 * PAGE_TEXT.*.fatal) and never redirected, so cotrack cannot be abused as an open redirector; everything else goes back
 * to the client as an error.
 */
async function checkAuthorizeRequest(db, p, origin) {
  const client = p.client_id ? await getClient(db, p.client_id) : null;
  if (!client) return { fatal: "unknown_client" };
  const registered = JSON.parse(client.redirect_uris);
  const redirectUri = p.redirect_uri ?? (registered.length === 1 ? registered[0] : null);
  if (!redirectUri || !registered.includes(redirectUri)) return { fatal: "unregistered_redirect" };

  if (p.response_type !== "code") return { redirectUri, error: { error: "unsupported_response_type" } };
  if (p.code_challenge_method !== "S256" || !PKCE_RE.test(p.code_challenge || "")) {
    return { redirectUri, error: { error: "invalid_request", error_description: "PKCE with S256 is required" } };
  }
  let resource = `${origin}/mcp`;
  if (p.resource) {
    let r;
    try {
      r = new URL(p.resource);
    } catch {
      r = null;
    }
    if (!r || r.origin !== origin) return { redirectUri, error: { error: "invalid_target", error_description: "unknown resource" } };
    resource = p.resource;
  }
  return { client, redirectUri, resource };
}

function consentPage({ params, client, redirectUri, wrongToken = false, tooMany = 0, fatal = null, lang = "en" }, status = 200) {
  const T = PAGE_TEXT[lang] || PAGE_TEXT.en;
  let body;
  if (fatal) {
    body = `<h1>${esc(T.title)}</h1><p class="err">${esc(T.fatal[fatal] || T.fatal.invalid_request)}</p>`;
  } else {
    const hidden = Object.entries(params)
      .filter(([k]) => AUTHORIZE_PARAMS.includes(k) && k !== "redirect_uri")
      .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
      .join("");
    const name = client.client_name || T.someApp;
    // The client name is chosen by whoever registered the client: always escaped, like every other value here.
    body = `<h1>${esc(T.title)}</h1>
<p>${T.intro(esc(name))}</p>
<p class="muted">${esc(T.redirect)} ${esc(new URL(redirectUri).host)}</p>
<form method="post" action="/authorize">
${hidden}<input type="hidden" name="redirect_uri" value="${esc(redirectUri)}">
<label for="token">${esc(T.tokenLabel)}</label>
<input id="token" name="token" type="password" autocomplete="current-password" required autofocus>
${wrongToken ? `<p class="err">${esc(T.wrongToken)}</p>` : ""}${tooMany ? `<p class="err">${esc(T.tooMany(Math.ceil(tooMany / 60)))}</p>` : ""}
<div class="row"><button type="submit" name="decision" value="allow">${esc(T.allow)}</button>
<button type="submit" name="decision" value="deny" formnovalidate class="sec">${esc(T.deny)}</button></div>
</form>
<p class="muted">${esc(T.notYou)}</p>`;
  }
  const html = `<!doctype html><html lang="${lang === "de" ? "de" : "en"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(T.title)}</title>
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--fg:#1d2127;--card:#fff;--muted:#5f6670;--acc:#2f6fde;--err:#b42318}
@media (prefers-color-scheme:dark){:root{--bg:#14171c;--fg:#e8eaed;--card:#1d2127;--muted:#9aa1ab;--acc:#6b9cf5;--err:#f97066}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif;display:flex;justify-content:center;padding:32px 16px}
main{background:var(--card);max-width:440px;width:100%;padding:24px;border-radius:12px;box-shadow:0 1px 3px #0002}
h1{font-size:1.3rem;margin:0 0 12px}label{display:block;margin:16px 0 6px;font-weight:600}
input[type=password]{width:100%;box-sizing:border-box;padding:10px;font:inherit;border:1px solid var(--muted);border-radius:8px;background:transparent;color:inherit}
.row{display:flex;gap:8px;margin-top:16px}button{flex:1;padding:10px;font:inherit;border:0;border-radius:8px;background:var(--acc);color:#fff;cursor:pointer}
button.sec{background:transparent;color:var(--fg);border:1px solid var(--muted)}.muted{color:var(--muted);font-size:.9rem}.err{color:var(--err)}
</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-language": lang === "de" ? "de" : "en",
      vary: "accept-language",
      ...(tooMany ? { "retry-after": String(tooMany) } : {}),
      // No form-action: browsers apply it to the redirect after the POST, which goes to the client's own URL.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      "x-frame-options": "DENY",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}

/* ----------------------------------------------------------------- token */

async function token(request, db, origin) {
  const p = await readParams(request);
  const auth = await authenticateClient(request, db, p);
  if (auth.error) return auth.error;
  const client = auth.client;
  const t = nowSec();

  if (p.grant_type === "authorization_code") {
    if (!p.code || !PKCE_RE.test(p.code_verifier || "")) return oauthError("invalid_request", "code and code_verifier are required");
    const hash = await sha256hex(p.code);
    const row = await db.prepare("SELECT * FROM oauth_codes WHERE hash = ?").bind(hash).first();
    // A code is gone after its first use, whether that use succeeds or not.
    const refuse = async (description) => {
      await db.prepare("DELETE FROM oauth_codes WHERE hash = ?").bind(hash).run();
      return oauthError("invalid_grant", description);
    };
    if (!row || row.expires_at <= t || row.client_id !== client.client_id) return refuse("code is invalid or expired");
    if (p.redirect_uri !== undefined && p.redirect_uri !== row.redirect_uri) return refuse("redirect_uri does not match");
    if ((await sha256b64url(p.code_verifier)) !== row.code_challenge) return refuse("PKCE verification failed");
    const issued = await issueTokens(db, { clientId: client.client_id, actor: row.actor, resource: row.resource, grantId: randomToken("g_") }, { code: hash });
    return issued || oauthError("invalid_grant", "code is invalid or expired");
  }

  if (p.grant_type === "refresh_token") {
    if (!p.refresh_token) return oauthError("invalid_request", "refresh_token is required");
    // Rotation: every refresh token works once; using it ends the old access token of the same connection.
    const hash = await sha256hex(p.refresh_token);
    const row = await db.prepare("SELECT * FROM oauth_tokens WHERE hash = ? AND kind = 'refresh'").bind(hash).first();
    if (!row) return oauthError("invalid_grant", "refresh_token is invalid or expired");
    if (row.expires_at <= t || row.client_id !== client.client_id) {
      // As before: a refresh token presented once is gone, also when it was of no use.
      await db.prepare("DELETE FROM oauth_tokens WHERE hash = ?").bind(hash).run();
      return oauthError("invalid_grant", "refresh_token is invalid or expired");
    }
    const issued = await issueTokens(db, { clientId: client.client_id, actor: row.actor, resource: row.resource, grantId: row.grant_id }, { refresh: hash });
    return issued || oauthError("invalid_grant", "refresh_token is invalid or expired");
  }

  return oauthError("unsupported_grant_type", "authorization_code or refresh_token");
}

/**
 * The token pair of a connection, in exchange for what the client presented (`spent`: the hash of its code or of its
 * refresh token). New tokens are written only while that is still there, and it goes in the same transaction: it works
 * once even under parallel requests, and a connection ended in the meantime (☰ → Verbundene Apps, /revoke) is not
 * brought back by a refresh that was already on its way. Returns null when it was gone.
 */
async function issueTokens(db, { clientId, actor, resource, grantId }, spent) {
  const t = nowSec();
  const access = randomToken("cto_");
  const refresh = randomToken("ctr_");
  const [accessHash, refreshHash] = [await sha256hex(access), await sha256hex(refresh)];
  const stillThere = spent.code ? "SELECT 1 FROM oauth_codes WHERE hash = ?" : "SELECT 1 FROM oauth_tokens WHERE hash = ? AND kind = 'refresh'";
  const spentHash = spent.code || spent.refresh;
  const insert = db.prepare(
    `INSERT INTO oauth_tokens (hash, kind, grant_id, client_id, actor, scope, resource, expires_at, created_at)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (${stillThere})`,
  );
  const [written] = await db.batch([
    insert.bind(accessHash, "access", grantId, clientId, actor, SCOPE, resource, t + ACCESS_TTL, t, spentHash),
    insert.bind(refreshHash, "refresh", grantId, clientId, actor, SCOPE, resource, t + REFRESH_TTL, t, spentHash),
    // What the new pair replaces – only if it was written: the code, or the connection's tokens so far.
    spent.code
      ? db.prepare("DELETE FROM oauth_codes WHERE hash = ?").bind(spentHash)
      : db
          .prepare("DELETE FROM oauth_tokens WHERE grant_id = ? AND hash NOT IN (?, ?) AND EXISTS (SELECT 1 FROM oauth_tokens WHERE hash = ?)")
          .bind(grantId, accessHash, refreshHash, refreshHash),
    // Housekeeping: expired codes and tokens are of no use to anyone.
    db.prepare("DELETE FROM oauth_tokens WHERE expires_at <= ?").bind(t),
    db.prepare("DELETE FROM oauth_codes WHERE expires_at <= ?").bind(t),
  ]);
  if (!written.meta.changes) return null;
  return oauthJson({ access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL, refresh_token: refresh, scope: SCOPE });
}

/* ---------------------------------------------------------------- revoke */

async function revoke(request, db) {
  const p = await readParams(request);
  const auth = await authenticateClient(request, db, p);
  if (auth.error) return auth.error;
  if (p.token) {
    const row = await db
      .prepare("SELECT grant_id FROM oauth_tokens WHERE hash = ? AND client_id = ?")
      .bind(await sha256hex(p.token), auth.client.client_id)
      .first();
    // Revoking either token of a connection ends the whole connection.
    if (row) await db.prepare("DELETE FROM oauth_tokens WHERE grant_id = ?").bind(row.grant_id).run();
  }
  // RFC 7009: unknown tokens are not an error.
  return new Response(null, { status: 200, headers: { "cache-control": "no-store", ...CORS } });
}

/* ---------------------------------------------------------------- limits */

/**
 * Takes one of the attempts left in the current window – for the caller's address and for the instance. Returns
 * { wait: 0, release } when there was one (release gives it back), otherwise { wait: seconds until the window ends }.
 * Each counter is checked and counted in one statement, so requests arriving together cannot pass together. A refused
 * request writes nothing: the limit also bounds the writes an attacker can cause. Windows are fixed (they end at a
 * multiple of the window length); rows of past windows go with the next count. Without migration 0012 there is no
 * limit, as before.
 */
async function reserve(db, request, what) {
  const { window, perAddress, total } = LIMITS[what];
  const free = { wait: 0, release: async () => {} };
  try {
    const t = nowSec();
    const until = (Math.floor(t / window) + 1) * window;
    const [all, address] = await limitKeys(request, what);
    // The address first, and only while the instance has room: a refused address must not use up what is left for all.
    const mine = await db
      .prepare(
        `INSERT INTO oauth_limits (key, until, n)
         SELECT ?1, ?2, 1 WHERE COALESCE((SELECT n FROM oauth_limits WHERE key = ?3 AND until = ?2), 0) < ?4
         ON CONFLICT (key, until) DO UPDATE SET n = n + 1 WHERE oauth_limits.n < ?5
         RETURNING n`,
      )
      .bind(address, until, all, total, perAddress)
      .first();
    if (!mine) return { wait: until - t };
    const [everyone] = await db.batch([
      db
        .prepare(
          `INSERT INTO oauth_limits (key, until, n) VALUES (?1, ?2, 1)
           ON CONFLICT (key, until) DO UPDATE SET n = n + 1 WHERE oauth_limits.n < ?3
           RETURNING n`,
        )
        .bind(all, until, total),
      db.prepare("DELETE FROM oauth_limits WHERE until <= ?").bind(t),
    ]);
    // Full in the meantime (requests arriving together): refused; the address keeps its count, which errs on the safe side.
    if (!everyone.results.length) return { wait: until - t };
    return {
      wait: 0,
      release: async () => {
        try {
          await db.prepare("UPDATE oauth_limits SET n = n - 1 WHERE until = ? AND key IN (?, ?) AND n > 0").bind(until, all, address).run();
        } catch (err) {
          console.error(err);
        }
      },
    };
  } catch (err) {
    console.error(err);
    return free;
  }
}

// [instance-wide, this address]. The address is stored as a hash only and leaves with its window.
async function limitKeys(request, what) {
  const address = request.headers.get("cf-connecting-ip") || "unknown";
  return [`${what}:*`, `${what}:${(await sha256hex("cotrack:" + address)).slice(0, 32)}`];
}

function tooManyRequests(description, wait) {
  const res = oauthError("temporarily_unavailable", description, 429);
  res.headers.set("retry-after", String(wait));
  return res;
}

/* ----------------------------------------------------------- connections */

/**
 * The connections that still work (W7): one per grant, i.e. per consent – with the app's name as it registered, where it
 * sends the human back to, and when it last fetched new tokens (an app in use does so about hourly). For the web app,
 * user token only (src/worker.js). `available` is false before migration 0005.
 */
export async function listConnections(db) {
  try {
    const { results } = await db
      .prepare(
        `SELECT t.grant_id, t.created_at, t.expires_at, c.client_name, c.redirect_uris
         FROM oauth_tokens t LEFT JOIN oauth_clients c ON c.client_id = t.client_id
         WHERE t.kind = 'refresh' AND t.expires_at > ? ORDER BY t.created_at DESC, t.grant_id`,
      )
      .bind(nowSec())
      .all();
    const iso = (sec) => new Date(sec * 1000).toISOString();
    return {
      available: true,
      connections: results.map((r) => ({
        id: r.grant_id,
        name: r.client_name || null,
        host: redirectHost(r.redirect_uris),
        last_active: iso(r.created_at),
        expires: iso(r.expires_at),
      })),
    };
  } catch (err) {
    console.error(err);
    return { available: false, connections: [] };
  }
}

/** Ends one connection (its grant id) or, without an id, all of them and every pending code. Returns how many ended. */
export async function endConnections(db, grantId = null) {
  const count = "SELECT COUNT(DISTINCT grant_id) AS n FROM oauth_tokens WHERE kind = 'refresh'";
  if (grantId) {
    const [before] = await db.batch([
      db.prepare(count + " AND grant_id = ?").bind(grantId),
      db.prepare("DELETE FROM oauth_tokens WHERE grant_id = ?").bind(grantId),
    ]);
    return before.results[0].n;
  }
  const [before] = await db.batch([db.prepare(count), db.prepare("DELETE FROM oauth_tokens"), db.prepare("DELETE FROM oauth_codes")]);
  return before.results[0].n;
}

function redirectHost(urisJson) {
  try {
    return new URL(JSON.parse(urisJson)[0]).host;
  } catch {
    return null;
  }
}

/* --------------------------------------------------------------- helpers */

// Client authentication at /token and /revoke: public clients send only client_id; confidential clients
// prove themselves with the secret from registration (in the body or via HTTP Basic).
async function authenticateClient(request, db, p) {
  let clientId = p.client_id;
  let secret = p.client_secret;
  let viaBasic = false;
  const basic = (request.headers.get("authorization") || "").match(/^Basic\s+(\S+)\s*$/i);
  if (basic) {
    try {
      const [id, ...rest] = atob(basic[1]).split(":");
      clientId = decodeURIComponent(id);
      secret = decodeURIComponent(rest.join(":"));
      viaBasic = true;
    } catch {
      return { error: oauthError("invalid_client", "malformed Basic credentials", 401) };
    }
  }
  const client = clientId ? await getClient(db, clientId) : null;
  if (!client) return { error: oauthError("invalid_client", "unknown client", 401) };
  if (client.auth_method !== "none") {
    const ok =
      typeof secret === "string" &&
      secret !== "" &&
      (client.auth_method === "client_secret_basic" ? viaBasic : true) &&
      (await hashEqual(await sha256hex(secret), client.secret_hash));
    if (!ok) return { error: oauthError("invalid_client", "client authentication failed", 401) };
  }
  return { client };
}

async function getClient(db, clientId) {
  if (typeof clientId !== "string" || clientId.length > 100) return null;
  return db.prepare("SELECT * FROM oauth_clients WHERE client_id = ?").bind(clientId).first();
}

// Token endpoint parameters: form-encoded per spec; JSON is accepted as well for lenient clients.
async function readParams(request) {
  const type = request.headers.get("content-type") || "";
  try {
    if (type.includes("application/json")) {
      const v = await request.json();
      return v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string")) : {};
    }
    const form = await request.formData();
    const out = {};
    for (const [k, v] of form.entries()) if (typeof v === "string") out[k] = v;
    return out;
  } catch {
    return {};
  }
}

function redirectTo(uri, params) {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.searchParams.set(k, v);
  return new Response(null, { status: 302, headers: { location: u.toString(), "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}

function metadata(data) {
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300", ...CORS },
  });
}

function oauthJson(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", pragma: "no-cache", ...CORS },
  });
}

function oauthError(error, description, status = 400) {
  return oauthJson({ error, error_description: description }, status);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(prefix) {
  return prefix + b64url(crypto.getRandomValues(new Uint8Array(32)));
}

async function sha256(str) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)));
}

async function sha256hex(str) {
  return [...(await sha256(str))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256b64url(str) {
  return b64url(await sha256(str));
}

async function hashEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  const enc = new TextEncoder();
  return crypto.subtle.timingSafeEqual(enc.encode(a), enc.encode(b));
}
