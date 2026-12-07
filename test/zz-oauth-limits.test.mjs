// Limits of the OAuth endpoints anyone can reach (W6, I25; LIMITS in src/oauth.js). This file uses the limits up for the
// rest of the run, so it has to run last – hence its name (test/run.mjs runs the files in alphabetical order).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { oauthRegister, oauthConsent, oauthConnect, oauthToken, mcpStatus } from "./helpers.mjs";

describe("OAuth limits", () => {
  it("wrong tokens on the consent page: at most ten, also when they arrive together; then the right token is refused too", async () => {
    const app = await oauthConnect("Before the limit");
    const { body } = await oauthRegister("Guessing");
    // The right token does not count, however often: after twelve of them the wrong ones still get their answer.
    // (One after the other: each attempt holds its place until the token has been looked at.)
    for (let i = 0; i < 12; i++) assert.equal((await oauthConsent(body.client_id)).status, 302, "right token no. " + (i + 1));
    // Thirty guesses at once: checking and counting are one step, so they cannot all pass before the first is counted.
    const guesses = await Promise.all(Array.from({ length: 30 }, (_, i) => oauthConsent(body.client_id, { token: "guess-" + i })));
    const wrong = guesses.filter((r) => r.status === 401).length, refused = guesses.filter((r) => r.status === 429);
    assert.equal(wrong + refused.length, 30, JSON.stringify(guesses.map((r) => r.status)));
    assert.ok(wrong >= 1 && wrong <= 10, "wrong tokens that got an answer: " + wrong);
    const wait = Number(refused[0].headers.get("retry-after"));
    assert.ok(wait > 0 && wait <= 600, "retry-after within the ten-minute window: " + wait);
    assert.match(refused[0].text, /Too many failed attempts|Zu viele Fehlversuche/);
    assert.equal((await oauthConsent(body.client_id)).status, 429, "the right token does not get through while the limit holds");
    // Nobody is locked out of what already works: the connected app goes on and renews its tokens.
    assert.equal(await mcpStatus(app.access_token), 200);
    const again = await oauthToken({ grant_type: "refresh_token", refresh_token: app.refresh_token, client_id: app.client_id });
    assert.equal(again.status, 200, JSON.stringify(again.body));
  });

  it("registering: at most ten clients an hour from one address, also at once; invalid requests do not count", async () => {
    for (let i = 0; i < 15; i++) assert.equal((await oauthRegister("Bad", { redirect_uris: ["ftp://nope"] })).status, 400);
    const all = await Promise.all(Array.from({ length: 30 }, (_, i) => oauthRegister("Many " + i)));
    const ok = all.filter((r) => r.status === 201).length, refused = all.filter((r) => r.status === 429);
    assert.equal(ok + refused.length, 30, JSON.stringify(all.map((r) => r.status)));
    // The files before this one registered a few clients in the same hour, so fewer than ten are left – but some.
    assert.ok(ok >= 1 && ok <= 10, "registered " + ok);
    assert.equal(refused[0].body.error, "temporarily_unavailable");
    const wait = Number(refused[0].headers.get("retry-after"));
    assert.ok(wait > 0 && wait <= 3600, "retry-after within the hour: " + wait);
    assert.equal((await oauthRegister("One more")).status, 429);
  });
});
