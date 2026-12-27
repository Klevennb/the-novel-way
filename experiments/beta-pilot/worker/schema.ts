import { z } from "zod";

/**
 * The pilot's D1 tables. Chapters and pictures are content-addressed within a
 * round, so an unchanged chapter or picture costs nothing to share again.
 * `published_parts` makes "is this part in a published version?" one primary
 * key lookup, so readers can never fetch a part of an unpublished upload.
 */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS rounds (
    id TEXT PRIMARY KEY,
    author_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    state TEXT NOT NULL,
    created_at TEXT NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS chapters (
    round_id TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    body TEXT NOT NULL,
    PRIMARY KEY (round_id, sha256)
  ) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS pictures (
    round_id TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    size INTEGER NOT NULL,
    media_type TEXT NOT NULL,
    PRIMARY KEY (round_id, sha256)
  ) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS versions (
    round_id TEXT NOT NULL,
    number INTEGER NOT NULL,
    manifest TEXT NOT NULL,
    published_at TEXT NOT NULL,
    PRIMARY KEY (round_id, number)
  ) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS published_parts (
    round_id TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    PRIMARY KEY (round_id, sha256)
  ) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS readers (
    token_hash TEXT PRIMARY KEY,
    round_id TEXT NOT NULL,
    name TEXT NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS feedback (
    seq INTEGER PRIMARY KEY,
    round_id TEXT NOT NULL,
    reader_hash TEXT NOT NULL,
    client_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    body TEXT NOT NULL,
    received_at TEXT NOT NULL,
    UNIQUE (reader_hash, client_id)
  )`,
  `CREATE INDEX IF NOT EXISTS feedback_round ON feedback (round_id, seq)`,
  `CREATE TABLE IF NOT EXISTS burn (x INTEGER)`,
];

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const QUESTION_KINDS = [
  "long-text",
  "short-text",
  "rating",
  "yes-no-unsure",
  "single-choice",
  "multiple-choice",
] as const;

export const questionSchema = z.strictObject({
  id: z.string().min(1).max(64),
  kind: z.enum(QUESTION_KINDS),
  prompt: z.string().min(1).max(500),
  /** A chapter ID, or `end` for the end-of-selection questionnaire. */
  after: z.string().min(1).max(64),
  required: z.boolean(),
  choices: z.array(z.string().max(200)).max(20).optional(),
});

/** What readers of one version receive: chapter order, parts and questions. */
export const versionManifestSchema = z.strictObject({
  title: z.string().max(500),
  chapters: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(64),
        title: z.string().max(500),
        sha256,
        words: z.number().int().nonnegative(),
      }),
    )
    .min(1)
    .max(1000),
  pictures: z.array(sha256).max(2000),
  questions: z.array(questionSchema).max(200),
  message: z.string().max(2000).optional(),
});
export type VersionManifest = z.infer<typeof versionManifestSchema>;

const answer = z.strictObject({
  questionId: z.string().min(1).max(64),
  value: z.union([
    z.string().max(20_000),
    z.number().int().min(1).max(5),
    z.array(z.string().max(200)).max(20),
  ]),
});

/** One submission; `clientId` makes a retry after a lost reply harmless. */
export const feedbackSchema = z.strictObject({
  clientId: z.string().uuid(),
  version: z.number().int().positive(),
  chapterId: z.string().min(1).max(64).nullable(),
  text: z.string().max(20_000),
  answers: z.array(answer).max(200),
});
export type FeedbackSubmission = z.infer<typeof feedbackSchema>;

export const roundRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
});
