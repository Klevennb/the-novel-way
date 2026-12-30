-- Existing links keep immediate entry. current_general_links selects g.*.
ALTER TABLE general_links ADD COLUMN approval INTEGER NOT NULL DEFAULT 0
  CHECK (approval IN (0, 1));

-- An application is not a reader. Only an approved applicant has a
-- credential in readers and consumes one of the round's general places.
CREATE TABLE access_requests (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES rounds (id),
  credential_hash TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  introduction TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  declined_at TEXT
);
CREATE INDEX access_requests_round ON access_requests (round_id, requested_at);

CREATE VIEW access_request_status AS
  SELECT a.*, CASE
    WHEN a.declined_at IS NOT NULL THEN 'declined'
    WHEN i.id IS NOT NULL THEN 'approved'
    ELSE 'pending' END AS status
  FROM access_requests a LEFT JOIN readers i
    ON i.credential_hash = a.credential_hash AND i.round_id = a.round_id;
