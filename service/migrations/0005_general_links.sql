-- Personal invitations have no pseudonym and never use a general place.
ALTER TABLE readers ADD COLUMN pseudonym TEXT;
CREATE UNIQUE INDEX general_pseudonym ON readers (round_id, pseudonym)
  WHERE pseudonym IS NOT NULL;

-- Retired hashes still identify the round for returning readers.
CREATE TABLE general_links (
  round_id TEXT NOT NULL REFERENCES rounds (id),
  revision INTEGER NOT NULL CHECK (revision > 0),
  credential_hash TEXT NOT NULL UNIQUE,
  reader_limit INTEGER NOT NULL CHECK (reader_limit > 0),
  paused INTEGER NOT NULL CHECK (paused IN (0, 1)),
  PRIMARY KEY (round_id, revision)
);

CREATE VIEW current_general_links AS
  SELECT g.*,
    (SELECT count(*) FROM readers WHERE round_id = g.round_id
       AND pseudonym IS NOT NULL) AS admitted
  FROM general_links g
  WHERE g.revision = (SELECT max(revision) FROM general_links WHERE round_id = g.round_id);
