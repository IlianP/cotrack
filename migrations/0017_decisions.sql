-- Decision log (CT:A92, decision D28, methodology v3.3): what was decided, why, and by whom. Three optional columns on items, used by
-- decisions (D) with status "done"; the outcome itself is the existing column `result` (migration 0016).
--   rationale    – why, including the options that were turned down.
--   decided_by   – 'user' | 'ai'. NULL = not recorded (decisions closed before this).
--   confirmed_by – 'user' once the human has said yes to a decision of the AI; until then it is provisional: it holds nothing up and
--                  waits in the review pile. No status of its own, so the CHECK on status stays as it is.
-- Without these columns everything works as before; only recording a decision answers 503 (decisions_unavailable).
ALTER TABLE items ADD COLUMN rationale TEXT;
ALTER TABLE items ADD COLUMN decided_by TEXT CHECK (decided_by IN ('user', 'ai'));
ALTER TABLE items ADD COLUMN confirmed_by TEXT CHECK (confirmed_by IN ('user'));
