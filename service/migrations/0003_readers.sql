-- The name is a label. Only the secret in the personal link grants access.
CREATE TABLE readers (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  name TEXT NOT NULL,
  credential_hash TEXT NOT NULL UNIQUE,
  invited_at TEXT NOT NULL,
  FOREIGN KEY (round_id, version) REFERENCES versions (round_id, number)
);
CREATE INDEX readers_round ON readers (round_id);
