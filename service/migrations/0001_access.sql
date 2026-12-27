-- Author access (beta reading ticket 03). Every secret is stored only as the
-- hex SHA-256 of what the client sent: a code, an installation credential, a
-- recovery key or a book grant. None of them can be recovered from this data.

-- One-time activation codes, issued from the command line.
CREATE TABLE activation_codes (
  code_hash TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  issued_at TEXT NOT NULL,
  redeemed_at TEXT,
  installation_hash TEXT
);

-- An activated browser installation. It may enable sharing for new books.
CREATE TABLE installations (
  credential_hash TEXT PRIMARY KEY,
  activated_at TEXT NOT NULL
);

-- A book enabled for sharing. portable_id is the book's portable identity,
-- which grants nothing: it only stops a key restoring control onto another book.
CREATE TABLE books (
  id TEXT PRIMARY KEY,
  portable_id TEXT NOT NULL,
  recovery_hash TEXT NOT NULL,
  enabled_by TEXT NOT NULL,
  enabled_at TEXT NOT NULL,
  recovery_replaced_at TEXT
);

-- One browser's control of one book, from enabling it or from its recovery key.
CREATE TABLE book_grants (
  credential_hash TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books (id),
  granted_at TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('enabled', 'recovered'))
);
CREATE INDEX book_grants_book ON book_grants (book_id);

-- A book's beta reading rounds. Ticket 04 creates and publishes them; here
-- they exist so recovery can show exactly the matching book's rounds.
CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books (id),
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX rounds_book ON rounds (book_id);
