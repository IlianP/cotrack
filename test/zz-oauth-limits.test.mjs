// Limits of the OAuth endpoints anyone can reach (W6, I25; LIMITS in src/oauth.js). This file uses the limits up for the
// rest of the run, so it has to run last – hence its name (test/run.mjs runs the files in alphabetical order).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { oauthRegister, oauthConsent, oauthConnect, oauthToken, mcpStatus } from "./helpers.mjs";

describe("OAuth limits", () => {
  it("wrong tokens on the consent page: after ten the page refuses, also the right token, and says for how long", async () => {
    const app = await oauthConnect("Before the limit");
    const { body } = await oauthRegister("Guessing");
    let refused = null;
    for (let i = 0; i < 12 && !refused; i++) {
      const r = await oauthConsent(body.client_id, { token: "guess-" + i });
      if (r.status === 429) refused = r; else assert.equal(r.status, 401);
    }
    assert.ok(refused, "no 429 after twelve wrong tokens");
    const wait = Number(refused.headers.get("retry-after"));
    assert.ok(wait > 0 && wait <= 600, "retry-after within the ten-minute window: " + wait);
    assert.match(refused.text, /Too many failed attempts|Zu viele Fehlversuche/);
    const right = await oauthConsent(body.client_id);
    assert.equal(right.status, 429, "the right token does not get through while the limit holds");
    // Nobody is locked out of what already works: the connected app goes on and renews its tokens.
    assert.equal(await mcpStatus(app.access_token), 200);
    const again = await oauthToken({ grant_type: "refresh_token", refresh_token: app.refresh_token, client_id: app.client_id });
    assert.equal(again.status, 200, JSON.stringify(again.body));
  });

  it("registering: at most ten clients an hour from one address, invalid requests do not count", async () => {
    for (let i = 0; i < 15; i++) assert.equal((await oauthRegister("Bad", { redirect_uris: ["ftp://nope"] })).status, 400);
    let ok = 0, refused = null;
    for (let i = 0; i < 12 && !refused; i++) {
      const r = await oauthRegister("Many " + i);
      if (r.status === 429) refused = r; else { assert.equal(r.status, 201, JSON.stringify(r.body)); ok++; }
    }
    assert.ok(refused, "no 429 after twelve registrations");
    assert.ok(ok <= 10, "registered " + ok);
    assert.equal(refused.body.error, "temporarily_unavailable");
    const wait = Number(refused.headers.get("retry-after"));
    assert.ok(wait > 0 && wait <= 3600, "retry-after within the hour: " + wait);
  });
});
