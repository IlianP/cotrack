-- Limits for the OAuth endpoints anyone can reach without a token (W6, I25): registering a client (/register) and
-- wrong user tokens on the consent page (POST /authorize). One row per key and window; src/oauth.js (LIMITS) counts
-- and reads them. Keys: "register:*" / "consent:*" for the instance, "register:<hash>" / "consent:<hash>" per address
-- (a truncated SHA-256 of the address, never the address itself). Rows of past windows are removed with the next count.
-- Without this table nothing is limited (as before).
CREATE TABLE IF NOT EXISTS oauth_limits (
  key    TEXT NOT NULL,
  until  INTEGER NOT NULL,                       -- end of the window, Unix seconds
  n      INTEGER NOT NULL,
  PRIMARY KEY (key, until)
);
