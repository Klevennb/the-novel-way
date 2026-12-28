-- Publishing and closing rounds (beta reading ticket 04). Migration 0001
-- created `rounds` with no route that could add a row, so every existing
-- table is empty; the columns below are added rather than the table rebuilt,
-- so no row could be lost even if one existed.

-- A round's state. `uploading` and `discarding` rounds are invisible to
-- readers; only `open` rounds may ever be read, and `closed` ones keep the
-- author's record. name_key is the trimmed, lowercased name, unique among a
-- book's published rounds.
ALTER TABLE rounds ADD COLUMN name_key TEXT NOT NULL DEFAULT '';
ALTER TABLE rounds ADD COLUMN state TEXT NOT NULL DEFAULT 'uploading'
  CHECK (state IN ('uploading', 'discarding', 'open', 'closed'));
ALTER TABLE rounds ADD COLUMN closed_at TEXT;
CREATE UNIQUE INDEX rounds_published_name ON rounds (book_id, name_key)
  WHERE state IN ('open', 'closed');

-- A shared version: its manifest as the author confirmed it, and its hash,
-- so a repeated request is recognized and a different one refused. The
-- counts summarize it without reading the manifest. published_at stays NULL
-- until every part has arrived.
CREATE TABLE versions (
  round_id TEXT NOT NULL REFERENCES rounds (id),
  number INTEGER NOT NULL CHECK (number > 0),
  manifest TEXT NOT NULL,
  manifest_hash TEXT NOT NULL,
  chapters INTEGER NOT NULL,
  words INTEGER NOT NULL,
  pictures INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  published_at TEXT,
  PRIMARY KEY (round_id, number)
);

-- The parts a version names, so an upload is accepted only for them and the
-- service can say what is still missing.
CREATE TABLE version_parts (
  round_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('chapter', 'picture')),
  media_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  PRIMARY KEY (round_id, number, sha256),
  FOREIGN KEY (round_id, number) REFERENCES versions (round_id, number)
);

-- Parts a round has fully received, scoped to that round: no other round can
-- read them, even with the same content. A chapter's JSON is kept here; a
-- picture's bytes are in KV under rounds/<round>/<sha256>, written before
-- this row, so a row always means the part is complete.
CREATE TABLE round_parts (
  round_id TEXT NOT NULL REFERENCES rounds (id),
  sha256 TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('chapter', 'picture')),
  media_type TEXT NOT NULL,
  body TEXT,
  stored_at TEXT NOT NULL,
  PRIMARY KEY (round_id, sha256)
);
