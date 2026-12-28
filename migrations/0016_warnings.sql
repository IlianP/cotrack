-- Warnings get an answer (CT:A91, decision D28, methodology v3.1). Three optional columns on items:
--   mitigates  – on actions and ideas: the warnings of the same project they are a measure against, e.g. "W1,W6". A warning's
--                measures are computed from this, nothing is stored on the warning.
--   resolution – on a closed warning (status stays "done"): 'accepted' (deliberately, with a reason) | 'mitigated' | 'occurred'.
--   result     – the reason or outcome, one or two sentences; required for 'accepted'. When to look again is the existing due date.
-- NULL = none. Without these columns everything works as before; only setting one of them answers 503 (warnings_unavailable).
ALTER TABLE items ADD COLUMN mitigates TEXT;
ALTER TABLE items ADD COLUMN resolution TEXT CHECK (resolution IN ('accepted', 'mitigated', 'occurred'));
ALTER TABLE items ADD COLUMN result TEXT;
