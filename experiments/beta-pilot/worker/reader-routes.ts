import { pictureKey } from "./author-routes";
import {
  boundedJson,
  bytes,
  HttpError,
  json,
  LIMITS,
  SHA256,
  sha256Hex,
  type Context,
} from "./http";
import { feedbackSchema } from "./schema";

interface ReaderRow {
  token_hash: string;
  round_id: string;
  name: string;
  state: string;
}

/**
 * Resolve the reader's personal token to an active round. Closing a round
 * ends every reader request, including withdrawal, as the design requires.
 */
async function activeReader(context: Context): Promise<ReaderRow> {
  if (!context.credential) throw new HttpError(401, "reader-token-required");
  const [reader] = await context.storage.query<ReaderRow>(
    `SELECT r.token_hash, r.round_id, r.name, o.state
       FROM readers r JOIN rounds o ON o.id = r.round_id
      WHERE r.token_hash = ?`,
    await sha256Hex(context.credential),
  );
  if (!reader) throw new HttpError(404, "invitation-not-found");
  if (reader.state !== "active") throw new HttpError(410, "round-closed");
  return reader;
}

/** Readers can fetch a part only once a published version names it. */
async function requirePublished(
  context: Context,
  roundId: string,
  sha: string,
) {
  if (!SHA256.test(sha)) throw new HttpError(400, "invalid-hash");
  const [row] = await context.storage.query<{ sha256: string }>(
    "SELECT sha256 FROM published_parts WHERE round_id = ? AND sha256 = ?",
    roundId,
    sha,
  );
  if (!row) throw new HttpError(404, "not-shared");
}

export async function readManifest(context: Context) {
  const reader = await activeReader(context);
  const [latest] = await context.storage.query<{
    number: number;
    manifest: string;
  }>(
    "SELECT number, manifest FROM versions WHERE round_id = ? ORDER BY number DESC LIMIT 1",
    reader.round_id,
  );
  if (!latest) throw new HttpError(404, "nothing-shared-yet");
  return json(context.storage, {
    reader: reader.name,
    version: latest.number,
    manifest: JSON.parse(latest.manifest) as unknown,
  });
}

export async function readChapter(context: Context) {
  const reader = await activeReader(context);
  const sha = context.params[0] ?? "";
  await requirePublished(context, reader.round_id, sha);
  const [row] = await context.storage.query<{ body: string }>(
    "SELECT body FROM chapters WHERE round_id = ? AND sha256 = ?",
    reader.round_id,
    sha,
  );
  if (!row) throw new HttpError(404, "not-shared");
  return bytes(
    context.storage,
    new TextEncoder().encode(row.body).buffer,
    "application/json",
  );
}

export async function readPicture(context: Context) {
  const reader = await activeReader(context);
  const sha = context.params[0] ?? "";
  await requirePublished(context, reader.round_id, sha);
  const [row] = await context.storage.query<{ media_type: string }>(
    "SELECT media_type FROM pictures WHERE round_id = ? AND sha256 = ?",
    reader.round_id,
    sha,
  );
  const body =
    row && (await context.storage.getPicture(pictureKey(reader.round_id, sha)));
  if (!row || !body) throw new HttpError(404, "not-shared");
  return bytes(context.storage, body, row.media_type);
}

/**
 * Accept one submission. A retry with the same client ID returns the original
 * receipt rather than storing a second copy.
 */
export async function submitFeedback(context: Context) {
  const reader = await activeReader(context);
  const parsed = feedbackSchema.safeParse(
    await boundedJson(context.request, LIMITS.feedbackBytes),
  );
  if (!parsed.success) throw new HttpError(400, "invalid-feedback");
  const submission = parsed.data;
  const [version] = await context.storage.query<{ number: number }>(
    "SELECT number FROM versions WHERE round_id = ? AND number = ?",
    reader.round_id,
    submission.version,
  );
  if (!version) throw new HttpError(404, "version-not-found");
  await context.storage.write([
    `INSERT OR IGNORE INTO feedback (round_id, reader_hash, client_id, version, body, received_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    reader.round_id,
    reader.token_hash,
    submission.clientId,
    submission.version,
    JSON.stringify(submission),
    new Date().toISOString(),
  ]);
  const [receipt] = await context.storage.query<{
    seq: number;
    received_at: string;
  }>(
    "SELECT seq, received_at FROM feedback WHERE reader_hash = ? AND client_id = ?",
    reader.token_hash,
    submission.clientId,
  );
  if (!receipt) throw new HttpError(500, "receipt-missing");
  return json(context.storage, {
    seq: receipt.seq,
    receivedAt: receipt.received_at,
  });
}
