-- Review pile (CT:A89, decision D28, methodology v3.0): a new status "review" ("zur Abnahme") for actions – the AI has delivered and
-- the human only has to check – and the field review_note: how to check it (one sentence). After "needs work" the item is open again
-- and review_note says what is missing. NULL = none.
--
-- SQLite cannot change a CHECK constraint, so the table is built anew with the same columns in the same order, plus review_note.
-- Rows (with their rowid), unique key and indexes stay as they are; events, counters, projects and their triggers are not touched,
-- and no other table refers to items. D1 runs a migration as one transaction: if a statement fails, nothing has changed. On purpose
-- there is no "DROP TABLE IF EXISTS items_new" – should that table ever be left over, the migration must stop, not delete it.
--
-- The worker before this version runs unchanged on the new table (it never writes "review"). Going back to it while items are in
-- review: the old version knows no such status and would hide them, so first (keeping the note, which would otherwise read as
-- "needs work" once the new version is back):
--   UPDATE items SET body = COALESCE(body || char(10), '') || 'Prüfhinweis: ' || review_note
--     WHERE status = 'review' AND review_note IS NOT NULL;
--   UPDATE items SET status = 'open', review_note = NULL WHERE status = 'review';
-- The table itself can stay. See docs/dev/review.md.
--
-- Only ever run this through `wrangler d1 migrations apply` (npm run db:migrate), which runs each file once. Run by hand a second
-- time it would drop every column added later without an error.
CREATE TABLE items_new (
  id            TEXT PRIMARY KEY,
  project_slug  TEXT NOT NULL REFERENCES projects(slug) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  seq           INTEGER NOT NULL,
  title         TEXT NOT NULL,
  short         TEXT,                           -- 1-3 word label for the footer line
  body          TEXT,
  owner         TEXT,                           -- 'user' | 'ai' | free text
  status        TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','doing','blocked','review','done','dropped')),
  waiting_on    TEXT,                           -- comma separated refs, e.g. "T2,A1" (other projects: "slug:A2")
  source        TEXT,                           -- link or file the item came from
  due           TEXT,                           -- YYYY-MM-DD
  converted_to  TEXT,                           -- e.g. idea I1 became A4
  created_by    TEXT NOT NULL,
  updated_by    TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  closed_at     TEXT,
  effort        TEXT CHECK (effort IN ('XS', 'S', 'M', 'L', 'XL')),       -- 0009
  benefit       TEXT CHECK (benefit IN ('low', 'medium', 'high')),
  sized_by      TEXT,
  also_in       TEXT,                           -- 0010
  first_session TEXT,                           -- 0011
  last_session  TEXT,
  labels        TEXT,                           -- 0014
  review_note   TEXT,                           -- 0015
  UNIQUE (project_slug, kind, seq)
);

INSERT INTO items_new (rowid, id, project_slug, kind, seq, title, short, body, owner, status, waiting_on, source, due, converted_to,
    created_by, updated_by, created_at, updated_at, closed_at, effort, benefit, sized_by, also_in, first_session, last_session, labels)
  SELECT rowid, id, project_slug, kind, seq, title, short, body, owner, status, waiting_on, source, due, converted_to,
    created_by, updated_by, created_at, updated_at, closed_at, effort, benefit, sized_by, also_in, first_session, last_session, labels
  FROM items;

DROP TABLE items;
ALTER TABLE items_new RENAME TO items;

CREATE INDEX items_project_status ON items(project_slug, status);
CREATE INDEX items_owner_status ON items(owner, status);
