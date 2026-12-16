-- Labels (decision D48): free tags on items, e.g. one per game in a project "games" that gathers several small games.
-- Comma separated, lower case, without "#" ("megaminer,touch"); at most five per item (normLabels in src/worker.js).
-- NULL = no label. There is no list of labels: a project's labels are the ones its items carry (projectLabels).
-- The web app shows the label filter only while the project has one; COTRACK.md may name the label of a repository
-- ("label: megaminer"), which the AI then passes to cotrack_status, cotrack_list and cotrack_footer and sets on new items.
ALTER TABLE items ADD COLUMN labels TEXT;
